// 開發規定的檢查（docs/開發規定.md）：違反了這裡會失敗
//   1. 固定步長：同樣的操作，畫面 30／60／144Hz、掉幀，算出來一樣
//   2. 改到別台電腦在算的玩家：房主那份直接改、本人的電腦收到事件照 OWN_FX 改；不靠畫面
//   3. 靜態檢查：模擬層不碰畫面、網路、真實時間；畫面檔不改模擬狀態；main.js 的模擬只在 runSteps 裡跑；net.js 不直接改自己的角色
//   4. 各檔案最外層的名稱不重複（共用全域範圍，同名會互相蓋掉）
//   node rules.js
'use strict';
const fs = require('fs');
const path = require('path');
const { loadGame } = require('./load');
let bad = 0;
const ok = (name, cond, info = '') => { if (!cond) bad++; console.log(`${cond ? '✓' : '✗'} ${name}${info ? '　' + info : ''}`); };
const src = f => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
// 拿掉註解和字串，避免說明文字裡提到函式名就誤判
const code = f => src(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/`(?:\\.|[^`\\])*`|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g, '""');

// ---------- 1. 固定步長 ----------
// 一段固定的操作：往右走、按住左鍵、中途衝刺；照「模擬時間」給輸入（不是照幀）
function scenario(frames, rawDt = false) {
  const G = loadGame(), { W, Run } = G;
  let sd = 7; G.vm('Math').random = () => (sd = (sd * 16807) % 2147483647) / 2147483647;   // 四次比對用同一張地圖（各抽各的，剛好有障礙就會被推開幾格）
  G.worldStart([{ slot: 1, name: 'a', char: 'blade' }]);
  const r = Run.rooms.find(x => x.kind === 'fight');
  for (const q of W.players) G.enterRoom(q, r.id, null);
  r.step = G.ROOM_FLOW.fight.indexOf('intro'); Object.assign(W, { stepOn: true, stepT: -1e9, pending: [] });   // 流程停在出怪前（自己放怪）
  const o = G.vm('roomOrg')(r), p = W.players[0]; Object.assign(p, { x: o.x + 600, y: o.y + 500, inv: 99 });   // 每局地圖不一樣：位置照這間算
  Run.decks[1] = [G.makeCard('thrust', ['knock'])];
  const e = G.vm('spawnEnemy')('mite', o.x + 760, o.y + 520); Object.assign(e, { spawnT: 0, hp: 5000, maxhp: 5000 });
  const clock = { acc: 0 };
  let steps = 0, t = 0;
  for (const real of frames) {
    const run = rawDt ? (c, r, l, fn) => { fn(r); return 1; } : G.runSteps;
    steps += run(clock, real, G.CFG.SIM.maxLag, dt => {
      const lmb = t >= 0.3 && t < 1.6, at = x => t >= x && t - dt < x - 1e-9 || Math.abs(t - x) < 1e-6;
      G.stepPlayer(p, { mx: t < 0.3 ? 1 : 0, my: 0, lmb, lmbP: at(0.3), dash: at(1), aim: G.angTo(p, e), ax: e.x, ay: e.y }, dt);
      G.worldUpdate(dt); t = Math.round((t + dt) * 1e6) / 1e6;
    });
  }
  return { steps, r: [p.x - o.x, p.y - o.y, e.x - o.x, e.y - o.y, e.hp].map(v => v.toFixed(3)).join(',') };
}
{
  const sec = 2.5, hz = n => Array(Math.round(sec * n)).fill(1 / n);
  let s = 0; const jitter = []; while (s < sec - 1e-9) { const f = Math.min([0.004, 0.011, 0.033, 0.019, 0.007][jitter.length % 5], sec - s); jitter.push(f); s += f; }
  const R = { 60: scenario(hz(60)), 30: scenario(hz(30)), 144: scenario(hz(144)), 抖動: scenario(jitter) };
  ok('固定步長：2.5 秒都跑了 150 步', Object.values(R).every(x => x.steps === 150), Object.entries(R).map(([k, v]) => `${k}:${v.steps}`).join(' '));
  ok('固定步長：30／60／144Hz、掉幀，玩家和怪的位置、怪的血一樣', Object.values(R).every(x => x.r === R[60].r), Object.entries(R).map(([k, v]) => `${k} ${v.r}`).join('｜'));
  ok('固定步長：打到了（不然上面的比對沒意義）', +R[60].r.split(',')[4] < 5000);
  // 反證：不切固定步長、每幀直接拿 dt 算，144Hz 和 30Hz 會不一樣（這條過不了表示上面的比對測不出東西）
  const raw = n => scenario.call(null, hz(n), true);
  ok('反證：不用固定步長，144Hz 和 30Hz 算出來不一樣', raw(144).r !== raw(30).r, `144 ${raw(144).r}｜30 ${raw(30).r}`);
  const G = loadGame(), c = { acc: 0 };
  ok('一幀卡很久：最多補 maxLag 秒，不會一次跑幾千步', G.runSteps(c, 30, G.CFG.SIM.maxLag, () => {}) === Math.round(G.CFG.SIM.maxLag / G.CFG.SIM.step));
}

// ---------- 2. 改到別台電腦在算的玩家 ----------
{
  const G = loadGame(), { W, Run } = G;
  G.worldStart([{ slot: 1, name: 'a', char: 'blade' }, { slot: 2, name: 'b', char: 'blade' }]);
  for (const s of [1, 2]) Run.relics[s].push('riposte');
  const [host, mate] = W.players; host.inv = mate.inv = 0;
  const evs = []; W.onFx = ev => evs.push(ev);
  G.vm('hurtPlayer')(host, 5, null);
  ok('房主（或單人）自己的角色被打：模擬層直接記下一張格擋，不靠畫面', host.guardNext === 1);
  // 隊友的電腦：自己的那份角色是另一個物件，收到事件才改
  const G2 = loadGame(); G2.worldStart([{ slot: 1, name: 'a', char: 'blade' }, { slot: 2, name: 'b', char: 'blade' }]);
  G2.Run.relics[2].push('riposte');
  const me = G2.W.players[1];
  G.vm('hurtPlayer')(mate, 5, null);
  for (const ev of evs) G2.applyOwnFx(me, ev);
  ok('隊友被打：隊友的電腦收到事件、自己記下一張格擋（別人的事件不會改到他）', me.guardNext === 1 && evs.filter(e => e.k === 'hurt').length === 2);
  const x0 = me.kx; G2.applyOwnFx(me, { k: 'push', s: 1, vx: 300, vy: 0 });
  const x1 = me.kx; G2.applyOwnFx(me, { k: 'push', s: 2, vx: 300, vy: 0 });
  ok('被推開：只改事件說的那個人', x1 === x0 && me.kx === x0 + 300);
}

// ---------- 3. 靜態檢查 ----------
{
  const SIM = ['config.js', 'chars.js', 'sim.js', 'cards.js', 'relics.js', 'floor.js', 'table.js', 'enemies.js', 'boss.js'];
  const banSim = /\b(Net|Fx|R|App|UI|RoomUI|Lobby|Input|Sfx|document|window|requestAnimationFrame|performance|Date)\b\s*[.(]/;
  const hits = [];
  for (const f of SIM) code(f).split('\n').forEach((l, i) => { const m = banSim.exec(l); if (m) hits.push(`${f}:${i + 1} ${m[0]}`); });
  ok('模擬層不碰畫面、網路、真實時間（時間一律用 W.t 和 dt）', !hits.length, hits.join('、'));

  // 同一個 switch 寫了兩個一樣的 case：後面那個永遠跑不到
  { const two = []; let n = 0; for (const f of fs.readdirSync(path.join(__dirname, '..', 'js')).filter(f => f.endsWith('.js'))) { const L = src(f).split('\n'); L.forEach((l, i) => { const m = /^(\s*).*\bswitch \(.*\{\s*(\/\/.*)?$/.exec(l); if (!m) return; n++; const seen = new Set(); let pad = null; for (let j = i + 1; j < L.length && !L[j].startsWith(m[1] + '}'); j++) { const c = /^(\s*)((?:case '[^']+':\s*)+)/.exec(L[j]); if (!c) continue; if (pad == null) pad = c[1]; if (c[1] === pad) for (const q of c[2].match(/'[^']+'/g)) { if (seen.has(q)) two.push(`${f}:${j + 1} ${q}`); seen.add(q); } } }); } ok('同一個 switch 沒有重複的 case', n > 0 && !two.length, two.join('、')); }
  // 畫面檔只能讀模擬狀態；要改就送 runDo／report（多人時才會到房主）
  const MUT = ['applyAct', 'runOp', 'hitEnemy', 'hurtPlayer', 'onMyHurt', 'drawCard', 'skipCard', 'fillPile', 'worldUpdate', 'stepPlayer', 'startTravel', 'enterRoom', 'startFloor', 'beginFlow', 'applyOwnFx'];
  const VIEW = ['render.js', 'room_art.js', 'fx_pen.js', 'dash_fx.js', 'char_art.js', 'pixel_fx.js', 'hit_feel.js', 'finish_ui.js', 'finish_fx.js', 'mate_fx.js', 'duo_fx.js', 'tri_fx.js', 'rmb_fx.js', 'pop_fx.js', 'soul_fx.js', 'unite_fx.js', 'ult_fx.js', 'alt_fx.js', 'relic_fx.js', 'price_fx.js', 'cellar_rooms.js', 'card_fx.js', 'weapon_fx.js', 'gap_fx.js', 'elite_fx.js', 'tomb_art.js', 'tomb_fx.js', 'tomb_mob.js', 'tomb_mob_fx.js', 'tomb_view.js', 'queen_art.js', 'queen_fx.js', 'queen_view.js', 'priest_art.js', 'priest_fx.js', 'priest_view.js', 'boss_den.js', 'trophy_art.js', 'power_art.js', 'golem_art.js', 'golem_fx.js', 'golem_view.js', 'boss_daze.js', 'worm_art.js', 'meta_ui.js', 'hut_ui.js', 'crypt_ui.js', 'save.js', 'notice_fx.js', 'ui.js', 'sfx.js', 'input.js', 'room_ui.js'];
  const vh = [];
  for (const f of VIEW) code(f).split('\n').forEach((l, i) => {
    for (const fn of MUT) if (new RegExp(`\\b${fn}\\s*\\(`).test(l) && !(f === 'room_ui.js' && /^const runDo =/.test(l.trim()))) vh.push(`${f}:${i + 1} ${fn}`);
  });
  ok('畫面檔不直接改模擬狀態（room_ui 只在 runDo 裡呼叫 runOp）', !vh.length, vh.join('、'));

  // 換圖不能順便改數值：打得到的範圍、動作時間、血量在這幾張表，畫面檔只能讀
  const wh = []; for (const f of VIEW) code(f).split('\n').forEach((l, i) => { if (/\b(ENEMIES|BOSSES|CHARS|CARDS|CFG)(\.\w+|\[[^\]]*\])*\s*([-+*/]|\*\*)?=(?![=>])/.test(l.replace(/\b(const|let)\s+[^=]*=/g, '')) || /Object\.assign\((ENEMIES|BOSSES|CHARS|CARDS|CFG)\b/.test(l)) wh.push(`${f}:${i + 1}`); });
  ok('畫面檔不改數值表（ENEMIES／BOSSES／CHARS／CARDS／CFG）', !wh.length, wh.join('、'));

  // main.js：模擬只在 runSteps 的那一段裡跑
  const M = code('main.js'), a = M.indexOf('runSteps('), b = a >= 0 ? M.indexOf('\n    });', a) : -1, mh = [];
  // stepPlayer 只能在 localControl 裡（localControl 本身要在 runSteps 裡）
  const lc = M.indexOf('function localControl'), lcEnd = M.indexOf('\n}', lc);
  for (const m of M.matchAll(/\bstepPlayer\s*\(/g)) if (m.index < lc || m.index > lcEnd) mh.push('stepPlayer（在 localControl 外面）');
  for (const fn of ['worldUpdate', 'clientExtrapolate', 'localControl']) {
    const re = new RegExp(`\\b${fn}\\s*\\(`, 'g'); let m;
    while ((m = re.exec(M))) { const def = /function\s+$/.test(M.slice(Math.max(0, m.index - 9), m.index)); if (!def && (m.index < a || m.index > b)) mh.push(fn); }
  }
  ok('main.js 的模擬只在 runSteps 裡跑（不用每幀的 dt 直接算）', a >= 0 && b > a && !mh.length, mh.join('、'));

  // net.js 不直接改自己的角色：一律走 applyOwnFx（規則寫在模擬層，單人和房主也看得到）
  const nh = [];
  code('net.js').split('\n').forEach((l, i) => { if (/\bme\.\w+\s*(?:[+\-*]?=)(?!=)/.test(l)) nh.push(`net.js:${i + 1}`); });
  ok('net.js 不直接改自己的角色（走 applyOwnFx）', !nh.length, nh.join('、'));
}

// ---------- 4. 全域名稱不重複 ----------
// 所有 js 共用一個全域範圍：兩個檔案各寫一個同名函式，後載入的會蓋掉前面的，不會報錯（render.js 的月牙刀光被 card_art.js 的 crescent 蓋掉過）
{
  const seen = new Map(), dup = [];
  for (const f of fs.readdirSync(path.join(__dirname, '..', 'js')).filter(x => x.endsWith('.js'))) {
    for (const m of code(f).matchAll(/^(?:function\s+(\w+)|(?:const|let|var|class)\s+(\w+))/gm)) {
      const n = m[1] || m[2];
      if (seen.has(n) && seen.get(n) !== f) dup.push(`${n}（${seen.get(n)}、${f}）`); else seen.set(n, f);
    }
  }
  ok('各檔案最外層的函式、變數名稱不重複（同名會互相蓋掉）', !dup.length, dup.join('、'));
}

// 註解後面不能在同一行又接程式：那段不會跑，也不會報錯
{
  const plain = s => s.replace(/`(?:\\.|[^`\\])*`|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g, m => '"' + '_'.repeat(m.length - 2) + '"').replace(/https?:\/\//g, '');
  const eaten = l => { const s = plain(l), k = s.indexOf('//'); return k >= 0 && /(^|\s)((if|for|while) ?\(.*|(return|const|let|var)\b.*)[;}]\s*$/.test(s.slice(k + 2)); };
  const hits = []; for (const f of fs.readdirSync(path.join(__dirname, '..', 'js')).filter(f => f.endsWith('.js'))) src(f).split('\n').forEach((l, i) => { if (eaten(l)) hits.push(`${f}:${i + 1}`); });
  ok('註解後面同一行沒有接程式', !hits.length && eaten("  const a = 1;   // 說明 if (!a) return null;") && !eaten("  const a = 1;   // 說明，return 之後才算"), hits.join('、'));
}

// ---------- 5. 牌的底層 ----------
//   流程只跑時間點上的效果（CARD_FX），不認得哪張牌：效果的名字（特性、出招方式、牌自己的效果）只准在那些表裡讀
{
  const G = loadGame(), { CARDS, CARD_FX } = G, TRAITS = G.vm('TRAITS'), MODES = G.vm('MODES'), OWN = G.vm('CARD_OWN'), SHAPES = G.vm('SHAPES');
  // 底層的欄位（傷害包、形狀的數字、收手站著不動 stiff）跟特性同名的不算：特性只是改它的數字
  const BASE = new Set(['stun', 'vuln', 'weak', 'poison', 'chill', 'shock', 'kb', 'fly', 'stiff', 'heavy', 'back']);
  const names = [...new Set([...Object.keys(CARD_FX), ...Object.keys(TRAITS), ...Object.keys(MODES), ...Object.keys(OWN)])].filter(n => !BASE.has(n));
  // 表的本體拿掉（從 const 名字 = { 數大括號到對應的結尾）
  const TABLES = ['CARD_FX', 'TRAITS', 'MODES', 'CARD_OWN', 'SHAPE_SIM', 'EVERY_FX'];
  const cut = t => { for (const n of TABLES) { const i = t.indexOf(`const ${n} = `); if (i < 0) continue; let j = t.indexOf('{', i) + 1 === 0 ? -1 : t.indexOf(t.slice(i).match(/[{[]/)[0], i), dep = 0;
    for (let k = j; k < t.length; k++) { if ('{['.includes(t[k])) dep++; else if ('}]'.includes(t[k]) && --dep === 0) { t = t.slice(0, i) + t.slice(k + 1); break; } } } return t; };
  const re = new RegExp(`\\b(?:def|d|nd|out|dd|ev\\.def|act\\.def|l\\.def|n\\.def)\\.(${names.join('|')})\\b`, 'g');
  const hits = [];
  for (const f of fs.readdirSync(path.join(__dirname, '..', 'js')).filter(x => x.endsWith('.js'))) for (const m of cut(code(f)).matchAll(re)) hits.push(`${f}:${m[0]}`);
  ok('流程不直接讀特性／出招方式／牌自己的效果（走 CARD_FX 的時間點，或 hasFx）', !hits.length, hits.slice(0, 12).join(' '));
  // 每張牌都有底層的欄位；效果名字都查得到；形狀都在模擬層和畫面的表裡
  const SIM = G.vm('SHAPE_SIM'), need = ['shape', 'dmg', 'dur', 'hitAt', 'cancel', 'tr'];
  const miss = [];
  for (const [id, c] of Object.entries(CARDS)) {
    for (const k of need) if (c[k] == null) miss.push(`${id}.${k}`);
    if (!SHAPES[c.shape] || !SIM[c.shape]) miss.push(`${id} 形狀 ${c.shape}`);
    for (const f of c.fx || []) if (!OWN[f]) miss.push(`${id} 效果 ${f}`);
    for (const t of c.tr) if (!TRAITS[t]) miss.push(`${id} 特性 ${t}`);
    if (c.mode && !MODES[c.mode]) miss.push(`${id} 出招方式 ${c.mode}`);
  }
  ok('每張牌有底層欄位（形狀、傷害、時間），效果名字都有對應的表', !miss.length, miss.slice(0, 12).join(' '));
  // 形狀也一樣：流程不寫「是哪個形狀就怎樣」，差別寫在形狀表（SHAPE_SIM、SHAPES、SHAPE_DRAW）
  const shp = [];
  for (const f of fs.readdirSync(path.join(__dirname, '..', 'js')).filter(x => x.endsWith('.js'))) for (const m of code(f).matchAll(/\.shape\s*[!=]==?\s*""/g)) shp.push(f);
  ok('流程不照形狀名字分支（查形狀表）', !shp.length, shp.join(' '));
  // 刀光（fly）只會是後面那幾段，不用打到的地方（試演擺木樁用）
  ok('每個形狀模擬層都有打到誰、打到的地方', Object.entries(SIM).every(([n, S]) => S.cast || (S.hits && S.inside)) && Object.keys(SIM).filter(n => n !== 'fly').every(n => SIM[n].land));
  // 每個效果只用規定的時間點（打錯字就永遠不會跑）
  const T = new Set(['prep', 'start', 'play', 'cast', 'hit', 'bonus', 'host', 'show', 'played', 'apply']);
  const odd = Object.entries(CARD_FX).flatMap(([n, F]) => Object.keys(F).filter(k => !T.has(k)).map(k => `${n}.${k}`));
  ok('效果只掛在規定的時間點', !odd.length, odd.join(' '));
}
// ---------- 6. 畫面：描邊、圖的框、解析度（docs/開發規定.md 第六節）----------
{
  const r = code('render.js'), body = name => { const a = r.indexOf('function ' + name + '('), b = r.indexOf('\n}', a); return a < 0 ? '' : r.slice(a, b); };
  const st = body('drawStanding').split('\n'), pl = body('drawPlayer').split('\n');
  const raw = st.filter(l => /draw(Enemy|Boss)\(/.test(l) && !/drawOutlined\(/.test(l));
  ok('怪和王經過 drawOutlined 畫（有黑邊、白邊）', st.length > 1 && !raw.length, raw.join(' | ').slice(0, 120));
  const hero = pl.filter(l => /drawHero\(/.test(l) && !/drawOutlined\(/.test(l) && !/globalAlpha/.test(l));
  ok('玩家的角色本體經過 drawOutlined 畫（半透明的殘影除外）', pl.length > 1 && pl.some(l => /drawOutlined\(/.test(l)) && !hero.length, hero.join(' | ').slice(0, 120));
  // 世界不能畫在小畫布再放大：那樣位置只能停在整格，走路一格一格跳
  ok('世界畫在螢幕解析度（R.lo 跟畫面一樣大，貼上不縮放）', /R\.lo\.width = main\.canvas\.width/.test(r) && !/drawImage\(R\.lo(\s*,[^,)]+){3,}\)/.test(r));
}

// 量測腳本包住的規則函式多了參數、它沒跟著改：smoke 一開跑就停，提交前先擋下來
{ let e = ''; try { require('./bot_stats').attach(loadGame()); } catch (x) { e = x.message; } ok('量測（bot_stats.js）包住的函式參數跟規則一樣', !e, e); }

console.log(bad ? `沒過 ${bad} 項` : '全部通過');
process.exit(bad ? 1 : 0);
