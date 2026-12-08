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
  G.worldStart([{ slot: 1, name: 'a', char: 'blade' }]);
  const r = Run.rooms.find(x => x.kind === 'fight');
  for (const q of W.players) G.enterRoom(q, r.id, null);
  r.step = G.ROOM_FLOW.fight.indexOf('intro'); Object.assign(W, { stepOn: true, stepT: -1e9, pending: [] });   // 流程停在出怪前（自己放怪）
  const p = W.players[0]; Object.assign(p, { x: 600, y: 500, inv: 99 });
  Run.decks[1] = [G.makeCard('thrust', ['step'])];
  const e = G.vm('spawnEnemy')('mite', 760, 520); Object.assign(e, { spawnT: 0, hp: 5000, maxhp: 5000 });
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
  return { steps, r: [p.x, p.y, e.x, e.y, e.hp].map(v => v.toFixed(3)).join(',') };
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
  ok('房主（或單人）自己的角色被打：模擬層直接換牌，不靠畫面', host.force === 'parry');
  // 隊友的電腦：自己的那份角色是另一個物件，收到事件才改
  const G2 = loadGame(); G2.worldStart([{ slot: 1, name: 'a', char: 'blade' }, { slot: 2, name: 'b', char: 'blade' }]);
  G2.Run.relics[2].push('riposte');
  const me = G2.W.players[1];
  G.vm('hurtPlayer')(mate, 5, null);
  for (const ev of evs) G2.applyOwnFx(me, ev);
  ok('隊友被打：隊友的電腦收到事件、自己換牌（別人的事件不會改到他）', me.force === 'parry' && evs.filter(e => e.k === 'hurt').length === 2);
  const x0 = me.kx; G2.applyOwnFx(me, { k: 'push', s: 1, vx: 300, vy: 0 });
  const x1 = me.kx; G2.applyOwnFx(me, { k: 'push', s: 2, vx: 300, vy: 0 });
  ok('被推開：只改事件說的那個人', x1 === x0 && me.kx === x0 + 300);
}

// ---------- 3. 靜態檢查 ----------
{
  const SIM = ['config.js', 'chars.js', 'sim.js', 'cards.js', 'relics.js', 'floor.js', 'enemies.js', 'boss.js'];
  const banSim = /\b(Net|Fx|R|App|UI|RoomUI|Lobby|Input|Sfx|document|window|requestAnimationFrame|performance|Date)\b\s*[.(]/;
  const hits = [];
  for (const f of SIM) code(f).split('\n').forEach((l, i) => { const m = banSim.exec(l); if (m) hits.push(`${f}:${i + 1} ${m[0]}`); });
  ok('模擬層不碰畫面、網路、真實時間（時間一律用 W.t 和 dt）', !hits.length, hits.join('、'));

  // 畫面檔只能讀模擬狀態；要改就送 runDo／report（多人時才會到房主）
  const MUT = ['applyAct', 'runOp', 'hitEnemy', 'hurtPlayer', 'onMyHurt', 'drawCard', 'skipCard', 'fillPile', 'worldUpdate', 'stepPlayer', 'startTravel', 'enterRoom', 'startFloor', 'beginFlow', 'applyOwnFx'];
  const VIEW = ['render.js', 'ui.js', 'sfx.js', 'input.js', 'room_ui.js'];
  const vh = [];
  for (const f of VIEW) code(f).split('\n').forEach((l, i) => {
    for (const fn of MUT) if (new RegExp(`\\b${fn}\\s*\\(`).test(l) && !(f === 'room_ui.js' && /^const runDo =/.test(l.trim()))) vh.push(`${f}:${i + 1} ${fn}`);
  });
  ok('畫面檔不直接改模擬狀態（room_ui 只在 runDo 裡呼叫 runOp）', !vh.length, vh.join('、'));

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

console.log(bad ? `沒過 ${bad} 項` : '全部通過');
process.exit(bad ? 1 : 0);
