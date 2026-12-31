// 同色連成一串的畫面截圖（tests/out/fin_*.png）：真的 Chrome，真的用滑鼠拖牌、按左鍵出招
//   deck 牌組　drag_* 拖牌預覽（接上、斷開、強化、滿了）　offer／offerb 三選一　rest 休息　fight_* 戰鬥中（打到一半、最後一張、斷了）　fin_* 每種收尾（出手、打中）
//   每張同時檢查數字和字對不對，不對就列出來
//   node finish_shot.mjs [deck,offer,fight]；result：結算；duo 或 duo=blade,great：雙色收尾六種接法各拍 8 格（out/fin_duo_<角色>.png）
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { pickFirst, quickStart } from './first.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const want = (process.argv[2] || 'deck,offer,fight').split(','), wait = ms => new Promise(r => setTimeout(r, ms)), errors = [], bad = [];
const ok = (n, c, info = '') => { console.log(`${c ? '✓' : '✗'} ${n}${info !== '' ? '　' + info : ''}`); if (!c) bad.push(n); };
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'], defaultViewport: { width: 1440, height: 900, deviceScaleFactor: 2 } });
let p;
async function open(ch = 'blade') {
  p = await browser.newPage(); p.on('pageerror', e => errors.push(String(e.stack || e)));
  await p.goto(pathToFileURL(path.join(here, '..', 'index.html')).href); await wait(700);
  await quickStart(p, ch); await pickFirst(p);
  await wait(800);
  await p.evaluate(() => { window.ROW = s => { const L = s.split(' ').flatMap(x => { const [id, ...b] = x.split('+'); return [makeCard(id), ...b.map(q => makeBoost(q.split('@')[0], +q.split('@')[1]))]; }); Run.rows[1].left = L; syncDeck(1); resetPile(playerBySlot(1)); return L; }; });
}
const shot = (name, clip) => p.screenshot({ path: path.join(OUT, `fin_${name}.png`), clip });
const box = s => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }, s);
const text = s => p.evaluate(s => [...document.querySelectorAll(s)].map(e => e.innerText.replace(/\s+/g, ' ').trim()), s);

if (want.includes('deck') || want.includes('offer')) {
  await open();
  await p.evaluate(() => { ROW('storm zap+vuln@1 upper+quake@2 dagger pounce chasecut+fast@1 whirl'); Run.rows[1].cap = 5; Run.rows[1].bag = [makeCard('toss'), makeBoost('quake', 1), makeBoost('again', 2), makeBoost('quake', 2)]; Run.changed(); });
}
if (want.includes('deck')) {
  await p.keyboard.press('Tab'); await wait(500);
  const B = await box('#panel .ov-bag'), clip = { x: B.x, y: B.y, width: Math.min(B.width, 1440 - B.x), height: Math.min(B.height, 620) };
  await shot('deck', clip);
  // 「多打 N」跟打出來的一樣：每個角色每一色，把牌上的數字加起來交給 finDef 算一次
  const say = await p.evaluate(() => { const bad = [], me = playerBySlot(1), L0 = Run.rows[1].left, c0 = me.char; for (const ch of CHAR_IDS) { me.char = Run.chars[1] = ch; for (const c of ['R', 'B', 'Y']) { if (FIN_KIT[ch][c].tox) continue; Run.rows[1].left = CHARS[ch].pool.filter(i => CARD_COL[i] === c).slice(0, 2).map(makeCard); syncDeck(1); const L = Run.rows[1].left, us = L.map(x => x.u), a = finAbout(us, c, L), b = finDef(1, ch, us[1], L.reduce((t, x) => t + realDmg(x, me, false, null, ch, L), 0)).dmg; if (Math.abs(a - b) > 1 || a < Math.round(baseHit(me))) bad.push(`${ch}${c} 寫 ${a}、打 ${b}、基本 ${baseHit(me)}`); } } me.char = Run.chars[1] = c0; Run.rows[1].left = L0; syncDeck(1); return bad; }); ok('牌組寫的「多打 N」跟打出來一樣、不比基本牌少', !say.length, say.join('　'));
  const T = await text('#panel .qfin'); ok('牌組：收尾牌子', T.length === 2 && /^砸 ?\d+$/.test(T[0]) && /^衝 ?\d+ ?再砸$/.test(T[1]), T.join('｜'));
  const FB = () => text('#panel .fbc'), F1 = await FB(); ok('串框：每一串幾招、約幾點，只有 1 招的不寫', F1.length === 2 && /^紅串 3 招 → 砸 多打 \d+(＋炸 \d+)? ?＋$/.test(F1[0]) && /^藍串 2 招 → 衝 多打 \d+(＋炸 \d+)? ?＋ ?紅接藍：衝完再砸一記，多打 \d+$/.test(F1[1]), F1.join('｜'));
  await p.hover('#panel .fbc'); await wait(80); ok('串框：停在那格，整串的牌亮框', await p.evaluate(() => document.querySelectorAll('.qs.chain').length) === 3); await p.mouse.move(5, 5);
  ok('牌組：沒有左右色條', await p.evaluate(() => !document.querySelector('#panel .bc .be')));
  const at = async (sel, n = 0, fx = 0.5, fy = 0.4) => p.evaluate((sel, n, fx, fy) => { const r = document.querySelectorAll(sel)[n].getBoundingClientRect(); return [r.x + r.width * fx, r.y + r.height * fy]; }, sel, n, fx, fy);
  const drag = async (from, to, name, drop) => {
    await p.mouse.move(...from); await p.mouse.down(); await p.mouse.move(from[0] + 8, from[1] + 8); await p.mouse.move(...to, { steps: 6 }); await wait(120);
    if (name) await shot('drag_' + name, clip); const say = [...await text('#panel .triline:not(.hint), #panel .fbc'), (await text('#bghost .say'))[0]].join('｜');
    if (drop) { await p.mouse.up(); await wait(120); } else { await p.keyboard.press('Shift'); await p.evaluate(() => BoostUI.drop(false)); await p.mouse.up(); await wait(120); }
    return say;
  };
  const L = '#panel [data-zone="left"] .bc', G = '#panel .bbag .bc';
  let s = await drag(await at(G, 0), await at(L, 6, 0.95), 'join'); ok('拖牌：接上寫變好', /^三\s*色\s*掃\s*紅藍黃\s*三串加起來\s*多打 \d+[^｜]*先衝過去再掃｜/.test(s), s);
  s = await drag(await at(L, 4), await at(L, 1, 0.05), 'cut'); ok('拖牌：斷開寫變差', /紅串 3→2 招 砸 多打 \d+→\d+/.test(s) && !/undefined|NaN/.test(s), s);
  s = await drag(await at(G, 2), await at(L, 2), 'boost'); ok('拖強化：串尾寫收尾也吃到', /^紅串 3 招 砸 多打 \d+→\d+ ?＋/.test(s) && await p.evaluate(() => 1), s);
  s = await drag(await at(G, 2), await at(L, 0)); ok('拖強化：插在串中間，框裡沒變', /^紅串 3 招 → 砸/.test(s), s);
  s = await drag(await at(G, 2), await at('#panel .bbag .bcards', 0, 0.9, 0.5)); ok('拖強化：放回備用，旁邊不寫字', s.endsWith('｜'), s);
  await drag(await at(G, 2), await at(L, 2), null, true);
  const has = () => p.evaluate(() => { const r = Run.rows[1]; return finGroups(r.left).map(g => g.b.map(b => b.id + b.lv).join('+')).join(','); });
  ok('放開：強化真的插上去', (await has()) === ',vuln1,quake2+again2,,,fast1,', await has());
  await drag(await at('#panel .bchip.own', 1), await at('#panel .bbag .bcards', 0, 0.9, 0.5), null, true); ok('從牌腳那格拖走，強化回備用區', (await has()) === ',vuln1,again2,,,fast1,', await has());
  await drag(await at(G, 0), await at(L, 6, 0.95), null, true); ok('放開：招式接上黃串', (await text('#panel .qfin')).some(t => /^先衝\s*三\s*色\s*掃\s*\d+$/.test(t)), (await text('#panel .qfin')).join('｜'));
  // 點一下備用的牌：招式裝到左鍵排最後面、強化插到建議的那張；放不了寫原因；拖出去再拖回來、移開一點點才放都不算錯
  { const set = (row, bag, cap = 5) => p.evaluate((row, bag, cap) => { window.R0 = window.R0 || { left: Run.rows[1].left, bag: Run.rows[1].bag, cap: Run.rows[1].cap }; ROW(row); Run.rows[1].cap = cap; Run.rows[1].bag = bag.split(' ').map(x => { const [id, lv] = x.split('@'); return lv ? makeBoost(id, +lv) : makeCard(id); }); syncDeck(1); Run.changed(); RoomUI.refresh(); }, row, bag, cap);
    const now = () => p.evaluate(() => Run.rows[1].left.map(c => c.id).join() + '｜' + Run.rows[1].bag.map(c => c.id).join()), tip = () => p.evaluate(() => { const G = document.getElementById('bghost'); return getComputedStyle(G).display === 'none' ? '' : G.innerText.trim(); });
    const tap = async (n, dx = 0, back = 0) => { const [x, y] = await at(G, n); await p.mouse.move(x, y); await p.mouse.down(); if (back) await p.mouse.move(x + back, y - back, { steps: 4 }); await p.mouse.move(x + dx, y); await p.mouse.up(); await wait(120); };
    await set('dagger zap upper', 'toss vuln@1'); await tap(0, 0, 40); const b0 = await now(); await set('dagger zap upper', 'toss vuln@1'); await tap(0, 3); const b1 = await now(); await tap(0); const b2 = await now();
    ok('點一下：拖出去又拖回原位不算點', b0.startsWith('dagger,zap,upper｜'), b0); ok('點一下招式（手抖 3 格也算）：裝到左鍵排最後面', b1 === 'dagger,zap,upper,toss｜vuln', b1); ok('點一下強化：插到紅串最後一張', b2 === 'dagger,zap,upper,vuln,toss｜', b2);
    await set('dagger zap toss', 'vuln@1'); await tap(0); const c1 = await now(), t1 = await tip(); await shot('tap_why', clip); ok('點一下強化、還沒有串：不動、寫拖到招式上', c1 === 'dagger,zap,toss｜vuln' && t1 === '拖到招式上', `${c1} ${t1}`); await wait(1300); ok('原因 1.2 秒後收掉', (await tip()) === '');
    await set('dagger zap+fast@1 upper', 'vuln@1', 1); await tap(0); const t2 = await tip(); await set('dagger zap upper+fast@1+vuln@1+big@1', 'vuln@1', 9); await tap(0); const t3 = await tip(); ok('點一下強化、格子滿了：寫原因', t2 === '強化格滿了' && t3 === '這張插滿了', `${t2} ${t3}`);
    await set('dagger zap upper', 'vuln@1'); await p.evaluate(() => { RoomUI.pickMode = 'sell'; RoomUI.refresh(); }); await tap(0); const d1 = await now(); await p.evaluate(() => { RoomUI.pickMode = null; BoostUI.sellU = null; RoomUI.refresh(); }); ok('賣強化的時候點一下不會裝上去', d1 === 'dagger,zap,upper｜vuln', d1);
    await p.evaluate(() => { Object.assign(Run.rows[1], R0); syncDeck(1); Run.changed(); RoomUI.refresh(); }); await wait(120); }
  const nb = await p.evaluate(() => Run.rows[1].bag.map(c => c.id + (c.lv || '')).join()); const q2 = await p.evaluate(() => Run.rows[1].bag.map((c, i) => [c, i]).filter(([c]) => c.id === 'quake' && c.lv === 2).map(x => x[1]));
  await drag(await at(G, q2[0]), await at(G, q2[1]), null, true); ok('同名同級疊上去：直接合成', await p.evaluate(() => Run.rows[1].bag.some(c => c.id === 'quake' && c.lv === 3)), nb);
  await p.evaluate(() => { ROW('zap storm upper flurry storm arcslash zap+again@1 whirl stepcut toss dagger'); Run.changed(); }); await wait(200); await shot('wrap', clip);
  ok('牌組：一串跨行有接續記號、牌子只有一個', await p.evaluate(() => document.querySelectorAll('#panel .qrail.wrap').length === 1 && document.querySelectorAll('#panel .qfin').length === 2));
  // 同一招連放：標籤、扣環、線穿過基本牌
  await p.evaluate(() => { ROW('zap zap dagger upper+quake@1 pounce pounce pounce chasecut'); Run.rows[1].bag = [makeCard('chasecut'), makeCard('gleap'), makeCard('gspin')]; Run.changed(); }); await wait(250); await shot('aa', clip);
  const AA = await p.evaluate(() => [[...document.querySelectorAll('#panel .aatag')].map(e => e.innerText).join(), document.querySelectorAll('#panel .aaclasp').length, document.querySelectorAll('#panel .qrail.thru').length, document.querySelectorAll('#panel .qcut').length, document.querySelectorAll('#panel .qduo').length, document.querySelectorAll('#panel .qfin').length].join('｜'));
  ok('連放：標籤、扣環、線穿過基本牌、兩串接得上就畫箭頭不畫斷口', AA.startsWith('多一下,多一下,大招｜') && AA.endsWith('｜1｜0｜1｜2'), AA);
  s = await drag(await at(G, 0), await at(L, 7, 0.95), 'aa'); ok('連放：拖一樣的招，招數不變、變痛', /藍串 2 招 衝 多打 \d+→\d+/.test(s), s);
  s = await drag(await at(L, 3), await at(L, 1, 0.05), 'aacut'); ok('連放：拆開，框裡照樣寫得出來', /紅串/.test(s) && !/undefined|NaN/.test(s), s);
  // 牌多排成兩行、1280×720
  for (const [w, h] of [[1280, 720], [1440, 900]]) { await p.setViewport({ width: w, height: h, deviceScaleFactor: 2 }); await p.evaluate(() => { ROW('whirl toss pounce chasecut storm zap'); Run.changed(); }); await wait(250); const tops = await p.evaluate(() => [...document.querySelectorAll('#panel .finrow .qs')].map(q => Math.round(q.getBoundingClientRect().top))); ok(`寬 ${w}：6 張同一排`, tops.length === 6 && new Set(tops).size === 1, tops.join()); }
  const LONG = 'dagger zap storm zap upper pounce pounce chasecut whirl whirl'; await p.evaluate(s => { ROW(s); Run.rows[1].bag = [makeCard('toss')]; Run.changed(); }, LONG); await wait(250); await shot('box_two', clip);
  ok('重複的那張線變細', await p.evaluate(() => document.querySelectorAll('#panel .qrail.rep').length === 2 && document.querySelectorAll('#panel .qrail.one').length === 2));
  await p.setViewport({ width: 1280, height: 720, deviceScaleFactor: 2 }); await p.evaluate(() => RoomUI.refresh()); await wait(250); await p.screenshot({ path: path.join(OUT, 'fin_box_small.png') });
  const ten = await p.evaluate(() => Math.max(...['.rb-line', '.relic-bar'].map(q => document.querySelector('#panel ' + q).getBoundingClientRect().bottom))); ok('1280×720、10 招：右鍵、備用、遺物列都看得到', ten <= 720, String(ten));
  await p.evaluate(() => { ROW('dagger zap storm zap upper pounce pounce chasecut whirl whirl toss stepcut zap storm'); Run.changed(); }); await wait(250); await p.screenshot({ path: path.join(OUT, 'fin_box_small14.png') });
  ok('1280×720、14 招：縮小後扣環沒跑到行首、放不下能捲', await p.evaluate(() => { const b = document.querySelector('#panel .ov-bag'), z = document.querySelector('.finrow').getBoundingClientRect().left; b.scrollTop = 1e4; const r = document.querySelector('#panel .relic-bar').getBoundingClientRect(); b.scrollTop = 0; return r.bottom <= innerHeight && [...document.querySelectorAll('.aaclasp')].every(e => e.getBoundingClientRect().left > z + 20); }));
  for (const k of ['shop', 'cell', 'rest']) { await p.evaluate(k => { RoomUI.close(); ROW('dagger zap storm upper pounce chasecut whirl+big@1'); const r = Run.rooms.find(x => x.kind === k) || Object.assign(Run.rooms.find(x => x.kind === 'fight'), { kind: k }); if (k === 'shop') Run.shops[r.id] = Run.shops[r.id] || makeShop(); Run.gold[1] = 300; r.cleared = 1; enterRoom(playerBySlot(1), r.id, null); RoomUI.open(k); }, k); await wait(400); await p.screenshot({ path: path.join(OUT, `fin_small_${k}.png`) }); }
  await p.evaluate(() => { RoomUI.close(); App.startTrain(); }); await wait(500); await p.evaluate(() => { ROW('dagger zap storm upper pounce chasecut whirl+big@1'); RoomUI.open(null); }); await wait(300); await p.screenshot({ path: path.join(OUT, 'fin_small_train.png') }); await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
  await p.keyboard.press('Escape'); await wait(200);
}
if (want.includes('offer')) {
  await p.evaluate(() => { ROW('storm zap+vuln@1 upper+quake@2 dagger pounce chasecut+fast@1 whirl'); Run.offers[1] = [{ k: 'card', list: ['arcslash', 'parry', 'toss'].map(makeCard) }]; Run.changed(); RoomUI.open(null); }); await wait(600);
  await shot('offer', { x: 0, y: 0, width: 1440, height: 760 }); const T = await text('#panel .otag');
  ok('三選一：石板寫接上會怎樣', T.join() === '紅串 +1 招,藍串 +1 招,連成黃串', T.join('｜'));
  await p.evaluate(() => { ROW('zap zap dagger pounce chasecut'); Run.rows[1].bag = []; Run.offers[1] = [{ k: 'card', list: ['dagger', 'chasecut', 'zap'].map(makeCard) }]; Run.changed(); }); await wait(400); await shot('offeraa', { x: 0, y: 0, width: 1440, height: 760 }); const T2 = await text('#panel .otag');
  ok('三選一：已經有的招寫已有，沒有顏色的不寫', T2.join() === '藍串已有,已經有這招', T2.join('｜'));
  await p.evaluate(() => { Run.offers[1] = [{ k: 'boost', list: ['again', 'big', 'fly'].map(id => makeBoost(id, 1)) }]; Run.changed(); }); await wait(300); await shot('offerb', { x: 0, y: 0, width: 720, height: 760 });
  await p.evaluate(() => { Run.offers[1] = []; const r = Run.rooms.find(x => x.kind === 'rest'), s = Run.rooms.find(x => x.kind === 'shop'); if (r) enterRoom(playerBySlot(1), r.id, null); RoomUI.open('rest'); }); await wait(400); await shot('rest', { x: 0, y: 0, width: 720, height: 760 });
  await p.evaluate(() => { const s = Run.rooms.find(x => x.kind === 'shop'); if (s) { Run.shops[s.id] = Run.shops[s.id] || makeShop(); enterRoom(playerBySlot(1), s.id, null); Run.gold[1] = 300; RoomUI.open('shop'); } }); await wait(400); await shot('shop', { x: 0, y: 0, width: 720, height: 760 });
}
if (want.includes('fight')) {
  const prep = async ch => { await open(ch); await p.evaluate(() => {
    window.frame = () => {}; let T = App.last; performance.now = () => T;
    window.step = (n = 1) => { for (let i = 0; i < n; i++) { T += 1000 / 60; Fx.shake = 0; pump(T, true); } };
    const me = playerBySlot(1), r = Run.rooms.find(x => x.kind === 'fight'); enterRoom(me, r.id, null); step(200); terrain().obs[r.id] = []; W.pending = []; W.stepOn = true; W.stepT = -1e9; const c = roomMid(r);
    window.setup = (row, foes) => { ROW(row); W.enemies = []; W.lobs = []; Fx.reset(); Object.assign(me, { x: c.x, y: c.y, act: null, later: [], finQ: [], strk: null, lcd: 0, cd: 0, hitStop: 0, inv: 999, vx: 0, vy: 0, idle: 0 }); R.cam = null; me.char && (window.__es = foes.map(([x, y]) => Object.assign(spawnEnemy('mite', c.x + x, c.y + y), { maxhp: 1e6, hp: 1e6, spawnT: 0, stun: 99 }))); step(2); };
    window.go = (on, dx = 200) => { const s = R.toScreen(me.x + dx, me.y); Input.mx = s.x; Input.my = s.y; Input.lmb = Input.down = on; if (on && !me.act && !(me.lcd > 0) && me.dashT <= 0 && !(me.finQ || []).length) startCard(me); step(1); };
    window.until = (f, on = true, dx) => { for (let i = 0; i < 400; i++) { go(on, dx); if (f(me)) return i; } return -1; };
  }); };
  await prep();
  // 畫完當下就從畫布取圖（等到截圖時畫布已經清掉了）
  const run = async (name, setup, f, dx = 40) => {
    if (setup) await p.evaluate(async s => { window.setup(...s); await Promise.all(deckOf(1).map(c => cardArtImage(c).decode())); }, setup);
    const o = await p.evaluate(({ f, dx }) => {
      const v = new Function(f)(), me = playerBySlot(1), s = R.toScreen(me.x, me.y), k = document.getElementById('cv').width / R.w, c = document.createElement('canvas'); c.width = 560 * 2; c.height = 340 * 2;
      c.getContext('2d').drawImage(document.getElementById('cv'), s.x * k - 280 * k * 1.1 + dx * k, s.y * k - 190 * k * 1.1, 560 * k * 1.1, 340 * k * 1.1, 0, 0, c.width, c.height); return { v, img: c.toDataURL('image/png') };
    }, { f, dx });
    fs.writeFileSync(path.join(OUT, `fin_${name}.png`), Buffer.from(o.img.split(',')[1], 'base64')); return o.v;
  };
  const FO = [[70, 0], [150, 30]];
  let r = await run('fight_mid', ['storm storm upper dagger pounce', FO], 'until(p => p.strk && p.strk.next === 2 && p.act); const m = playerBySlot(1); return FinUI.state(m, peekCards(m, 1)[0].card)'); ok('戰鬥：打到第 2 張，小圖寫「這張打完 放砸」', r && r.left === 1 && r.last, JSON.stringify(r));
  r = await run('fight_ready', ['dagger storm storm upper', FO], 'until(p => p.strk && p.strk.next === 1 && p.act); const m = playerBySlot(1); return FinUI.state(m, peekCards(m, 1)[0].card)'); ok('戰鬥：打完第 1 張，寫再 2 張', r && r.left === 2 && !r.last, JSON.stringify(r));
  r = await run('fight_break', ['storm storm upper dagger', FO], 'until(p => p.strk && p.strk.next === 2); { const m = playerBySlot(1); resetPile(m, "歸位"); } until(p => FinUI.brk && FinUI.brk.t > 0.15, false); return FinUI.brk && FinUI.brk.why'); ok('戰鬥：斷了寫原因', r === '歸位', String(r));
  const HIT = "until(p => p.act && /^f/.test(p.act.key)); step(2);", H2 = "Input.lmb = Input.down = false; for (let i = 0; i < 40; i++) { step(1); const a = Fx.anims.find(a => /^f/.test(a.key)), d = a && moveDef(playerBySlot(1), a.key); if (a && a.t >= (d.rush ? d.dur + 0.01 : d.hitAt + 0.05)) break; } return (W.stats[1].fin || {}).n;";
  for (const [k, row, fo, dx] of [['R', 'storm storm upper dagger', FO, 40], ['B', 'pounce swat dagger', [[60, 0], [130, 8], [100, 90]], 60], ['Y', 'whirl toss whirl toss dagger', [[70, 0], [-20, 60], [60, -70]], 40]]) { await run(`${k}0`, [row, fo], HIT, dx); const n = await run(`${k}1`, null, H2, dx); ok(`收尾 ${k}：有出、有打中`, n >= 1 && await p.evaluate(k => (W.stats[1].fin[k] || 0) > 0, k), String(n)); }
  await p.close();
  for (const [ch, row] of [['guard', 'wrath crush'], ['digger', 'spade smash'], ['medic', 'smite judge'], ['gunner', 'volley aimshot'], ['alch', 'signal primer']]) {   // 鈍器、遠程的砸
    await prep(ch); const rr = await p.evaluate(r => `${r} ${CHARS[playerBySlot(1).char].basic}`, row), far = ch === 'gunner' || ch === 'alch';
    await run(`${ch}_a`, [rr, [[far ? 170 : 70, 0]]], HIT.replace('step(2)', 'step(5)'), far ? 90 : 40); const n = await run(`${ch}_b`, null, H2.replace('0.05)', '0.03)'), far ? 90 : 40); ok(`${ch} 的砸：有出`, n >= 1, String(n)); await p.close();
  }
  for (const ch of ['guard', 'alch', 'gunner', 'medic', 'great', 'digger']) {   // 每個角色每種顏色真的打一次，畫面不能出錯
    await open(ch); const out = await p.evaluate(() => {
      window.frame = () => {}; let T = App.last; performance.now = () => T; const step = n => { for (let i = 0; i < n; i++) { T += 1000 / 60; pump(T, true); } }, me = playerBySlot(1), r = Run.rooms.find(x => x.kind === 'fight'); enterRoom(me, r.id, null); step(200); W.pending = []; W.stepOn = true; W.stepT = -1e9; const c = roomMid(r), o = {};
      for (const k in FIN_COLS) { const ids = CHARS[me.char].pool.filter(i => CARD_COL[i] === k); ROW(`${ids[0]} ${ids[1 % ids.length]}+again@1+quake@1`); W.enemies = []; Object.assign(me, { x: c.x, y: c.y, act: null, later: [], lcd: 0, cd: 0, inv: 999 }); Object.assign(spawnEnemy('mite', c.x + 60, c.y), { hp: 1e6, maxhp: 1e6, spawnT: 0, stun: 99 }); const n0 = (W.stats[1].fin || { n: 0 }).n; for (let i = 0; i < 260; i++) { const s = R.toScreen(me.x + 60, me.y); Input.mx = s.x; Input.my = s.y; if (!me.act && !(me.lcd > 0) && me.dashT <= 0 && !(me.finQ || []).length) startCard(me); step(1); if (me.act && me.act.due && me.act.kind === 'stance') me.act.hit = 1; } o[k] = (W.stats[1].fin || { n: 0 }).n - n0; } return o; });
    ok(`${ch}：每種收尾都放得出來`, Object.values(out).every(v => v > 0), JSON.stringify(out)); await p.close();
  }
}
// 雙色收尾：真的打出兩串，從多的那個動作開始拍，鏡頭不動，每 2 步（前紅 4 步）一格（橫：時間；直：紅藍、紅黃、藍紅、藍黃、黃紅、黃藍）
const duoArg = want.find(w => w.startsWith('duo'));
if (duoArg) {
  const only = (process.argv[2].split('duo=')[1] || '').split(',').filter(Boolean);
  const rows = { blade: { R: 'zap upper', B: 'swat pounce', Y: 'toss whirl' }, great: { R: 'allin heavy', B: 'gload gchase', Y: 'gspin maul' }, alch: { R: 'primer signal', B: 'chaseknife knife', Y: 'fog bigvial' }, guard: { R: 'wall crush', B: 'shove charge', Y: 'maul call' }, gunner: { R: 'aimshot volley', B: 'backshot pinshot', Y: 'scatter icicle' }, medic: { R: 'smite judge', B: 'loadstaff clamp', Y: 'scan sanct' }, digger: { R: 'spade dspade', B: 'dirt trench', Y: 'stomp pitline' } };
  for (const ch of Object.keys(rows).filter(c => !only.length || only.includes(c))) {
    await open(ch); const o = await p.evaluate(async C => {
      window.frame = () => {}; let T = App.last; performance.now = () => T; const me = playerBySlot(1), far = CHARS[me.char].group === 'ranged', step = () => { T += 1000 / 60; pump(T, true); }, W1 = 250, H1 = 160, cv = document.getElementById('cv'), out = document.createElement('canvas'), log = {};
      out.width = W1 * 8; out.height = H1 * 6; const x = out.getContext('2d'), r = Run.rooms.find(q => q.kind === 'fight'); enterRoom(me, r.id, null); for (let i = 0; i < 200; i++) step(); terrain().obs[r.id] = []; W.pending = []; W.stepOn = true; W.stepT = -1e9; const c = roomMid(r);
      const evs = [], add = Fx.play; Fx.play = function (ev) { if (/^finduo/.test(ev.k)) evs.push(ev); return add.call(this, ev); };
      let row = 0; for (const ab of ['RB', 'RY', 'BR', 'BY', 'YR', 'YB']) {
        ROW(`${C[ab[0]]} ${C[ab[1]]}`); W.enemies = []; W.lobs = []; Fx.reset(); evs.length = 0; Object.assign(me, { x: c.x, y: c.y, act: null, later: [], finQ: [], strk: null, lcd: 0, cd: 0, inv: 999, hold: null, recast: null }); R.cam = null;
        await Promise.all(deckOf(1).map(q => cardArtImage(q).decode())); const near = far && !(me.char === 'alch' && ab[1] === 'B') ? 150 : 52, es = [0, 1, 2].map(() => Object.assign(spawnEnemy('mite', c.x + near, c.y), { hp: 1e6, maxhp: 1e6, spawnT: 0, stun: 99 }));
        let n = 0, wait = 0, at = null, t1 = 0, eye = null; const n0 = (W.stats[1].fin || { n: 0 }).n;
        for (let i = 0; i < 900 && (n < 8 || (ab[0] === 'R' && t1 < 90 && !evs.some(e => e.k === 'finduohit'))); i++) { if (at) t1++;
          const fin = (W.stats[1].fin || { n: 0 }).n - n0, isFin = me.act && /^f/.test(me.act.key || ''), away = ab[0] === 'B' && !far && fin === 1 && (me.finQ || []).some(q => q.t != null) ? (me.char === 'digger' ? 110 : 170) : near; me.inv = 999; if (evs.some(e => e.k === 'finduo') && !at) at = 1;
          if (!at && fin < 2 && !isFin) es.forEach((e, j) => { if (!e.held) Object.assign(e, { x: me.x + away + [0, 35, 20][j], y: me.y + [0, 80, -85][j], kx: 0, ky: 0, stun: 99 }); });
          const tg = es.find(e => !e.held) || es[0], s = R.toScreen(tg.x, tg.y); Input.mx = s.x; Input.my = s.y; Input.lmb = Input.down = !at && fin < 2; step();
          if ((at || fin >= 2) && n < 8 && wait++ % (ab[0] === 'R' ? 4 : 2) === 0) { eye = eye || { x: me.x + (ab[0] === 'B' ? 80 : 40), y: me.y }; const s2 = R.toScreen(eye.x, eye.y), k = cv.width / R.w; x.drawImage(cv, (s2.x - 170) * k, (s2.y - 130) * k, 340 * k, 218 * k, n * W1, row * H1, W1, H1); n++; }
        }
        log[ab] = evs.map(e => (e.k === 'finduohit' ? '中' : e.c)).join(''); row++;
      }
      return { img: out.toDataURL('image/png'), log };
    }, rows[ch]);
    fs.writeFileSync(path.join(OUT, `fin_duo_${ch}.png`), Buffer.from(o.img.split(',')[1], 'base64')); const L = o.log; ok(`雙色 ${ch}：六種接法都有演`, /^R中$/.test(L.RB) && /^R中$/.test(L.RY) && L.BR === 'B' && L.BY === 'B' && L.YR === 'Y' && L.YB === 'Y', JSON.stringify(L)); await p.close();
  }
}
// 結算：真的打幾輪、倒下，看最強的收尾（out/fin_result.png）
if (want.includes('result')) {
  await open('blade'); const o = await p.evaluate(async () => {
    const run = window.frame; window.frame = () => {}; let T = App.last; performance.now = () => T; const me = playerBySlot(1), step = () => { T += 1000 / 60; pump(T, true); }, r = Run.rooms.find(q => q.kind === 'fight'); enterRoom(me, r.id, null); for (let i = 0; i < 200; i++) step(); terrain().obs[r.id] = []; W.pending = []; W.stepOn = true; W.stepT = -1e9;
    const c = roomMid(r); Object.assign(me, { x: c.x, y: c.y }); ROW('zap+again@1 upper dagger swat pounce+quake@1 storm'); Run.rows[1].bag = [makeCard('whirl')]; W.enemies = []; const e = Object.assign(spawnEnemy('mite', me.x + 50, me.y), { hp: 1e6, maxhp: 1e6, spawnT: 0, stun: 99 });
    for (let i = 0; i < 900; i++) { e.stun = 99; if (!(me.act && /^f/.test(me.act.key || ''))) { if (!me.act && !(me.finQ || []).length && !me.later.length) Object.assign(me, { x: c.x, y: c.y }); Object.assign(e, { x: me.x + 50, y: me.y, kx: 0, ky: 0 }); } const s = R.toScreen(e.x, e.y); Input.mx = s.x; Input.my = s.y; Input.lmb = Input.down = true; step(); }
    const best = JSON.parse(JSON.stringify(W.stats[1].best)); e.stun = 0; me.inv = me.dInv = 0; for (let i = 0; i < 600 && W.mode === 'fight'; i++) { me.inv = me.dInv = 0; hurtPlayer(me, 50, e); step(); } for (let i = 0; i < 300; i++) step();
    return { best, mode: W.mode, screen: App.screen };
  }); await wait(300); await p.screenshot({ path: path.join(OUT, 'fin_result.png') });
  const T = (await text('#resTable .ln')).join('｜'); ok('結算：最強的收尾是真的打出來的那次，沒有牌序、複製、提示', o.best && o.best.v > 0 && new RegExp(`最強的收尾\\s*\\S+ ${Math.round(o.best.v)}(｜|$)`).test(T) && await p.evaluate(() => !document.querySelector('#resTable .copy, #resTable .rb, #resTip')), `${T} ${JSON.stringify(o)}`);
  await p.close();
}
// 每個收尾、連放、新牌各拍幾格，拼成一張長條：out/fin_fx_<角色>_<哪種>.png（只給人看，跑 finish_shot.mjs fx 或 fx=blade,great）
const fxArg = want.find(w => w.startsWith('fx'));
if (fxArg) {
  const only = (process.argv[2].split('fx=')[1] || '').split(',').filter(Boolean), W1 = 420, H1 = 260;
  for (const ch of only.length ? only : ['blade', 'great', 'alch', 'guard', 'gunner', 'medic', 'digger']) {
    await open(ch);
    const got = await p.evaluate(async ({ W1, H1 }) => {
      window.frame = () => {}; let T = App.last; performance.now = () => T; const step = () => { T += 1000 / 60; pump(T, true); }, me = playerBySlot(1), r = Run.rooms.find(x => x.kind === 'fight'); enterRoom(me, r.id, null); for (let i = 0; i < 200; i++) step(); terrain().obs[r.id] = []; W.pending = []; W.stepOn = true; W.stepT = -1e9;
      const c = roomMid(r), C = CHARS[ch0()], out = {}; function ch0() { return me.char; }
      const pick = k => C.pool.filter(i => CARD_COL[i] === k && !(CARDS[i].mode && CARDS[i].mode !== 'lunge')), far = ['gunner', 'alch'].includes(me.char) ? 130 : 66;
      const jobs = { R: `${pick('R')[0]} ${pick('R')[1 % pick('R').length]} ${C.basic}`, B: `${pick('B')[0]} ${pick('B')[1 % pick('B').length]} ${C.basic}`, Y: `${pick('Y')[0]} ${pick('Y')[1 % pick('Y').length]} ${C.basic}`, AA: `${C.basic} ${C.basic} ${C.basic}` }; if (me.char === 'guard') Object.assign(jobs, { Yhit: jobs.Y, Bwall: jobs.B }); if (me.char === 'digger') jobs.Rheld = jobs.R; if (me.char === 'great') Object.assign(jobs, { leap: 'gleap great', turn: 'gspin great' });
      for (const [name, row] of Object.entries(jobs)) {
        ROW(row.replace(' great', ' ' + C.basic)); await Promise.all(deckOf(1).map(q => cardArtImage(q).decode()));
        W.enemies = []; W.lobs = []; W.orbs = []; Fx.reset(); Object.assign(me, { x: c.x, y: c.y, act: null, later: [], finQ: [], strk: null, lcd: 0, cd: 0, hitStop: 0, inv: 999, vx: 0, vy: 0, recast: null, hold: null, armor: me.char === 'guard' ? 20 : 0, str: 0, dashT: 0 }); resetPile(me); R.cam = null;
        for (const [x, y] of [[far, 0], [far + 60, 26], [far - 20, -52]]) Object.assign(spawnEnemy('mite', c.x + x, c.y + y), { maxhp: 1e6, hp: 1e6, spawnT: 0, stun: 99 });
        const es = W.enemies.slice(), at = es.map(e => [e.x, e.y]), shots = []; let on = -1; const isFin = /^[RBY]/.test(name);
        if (name === 'Rheld') { ROW(row); }
        if (name === 'Bwall') { const wx = roomOrg(r).x + A.w - 190; me.x = wx; es.forEach((e, j) => { at[j] = [wx + [66, 90, 40][j], me.y + [0, 26, -52][j]]; }); }
        const mx = me.x + 50, my = me.y;
        for (let i = 0; i < 700 && shots.length < 12; i++) {
          const s = R.toScreen(me.x + 200, me.y); Input.mx = s.x; Input.my = s.y; const go = on < 0; Input.lmb = Input.down = go || !!(me.act && me.act.kind === 'hold');
          if (on < 0) es.forEach((e, j) => { [e.x, e.y] = at[j]; e.kx = e.ky = 0; }); step(); Fx.shake = 0; if (name === 'Yhit' && me.act && me.act.kind === 'stance' && me.act.t > 0.1) me.act.hit = 1; if (name === 'Rheld' && on < 0 && (me.finQ || []).length && !es[0].held) grabFoe(me, rmbDef(me), es[0], 'rmb'); if (go && !me.act && !(me.lcd > 0) && me.dashT <= 0 && !(me.finQ || []).length) startCard(me);
          const A0 = me.act, trig = isFin ? A0 && (/^f/.test(A0.key) || A0.due) : name === 'AA' ? A0 && A0.def.aa === 2 : A0 && A0.def.art; if (trig && on < 0) { on = 0; if (name === 'Rheld') { Fx.nums = []; Fx.parts = []; PFX.reset(); continue; } } if (on < 0) continue;
          const orb = name === 'B' && me.char === 'medic'; if (orb && W.orbs.length) Fx.nums = [];   // 光球在怪腳下，會被數字蓋住：這張不留數字
          const every = A0 && A0.pf ? 14 : 3; if (on++ % every) continue;
          const k = document.getElementById('cv').width / R.w, q = document.createElement('canvas'); q.width = W1; q.height = H1; const o = R.toScreen(mx, my); q.getContext('2d').drawImage(document.getElementById('cv'), (o.x - W1 / 2) * k, (o.y - H1 * 0.6) * k, W1 * k, H1 * k, 0, 0, W1, H1); shots.push(q);
        }
        const m = document.createElement('canvas'); m.width = W1 * 4; m.height = H1 * 3; shots.forEach((q, i) => m.getContext('2d').drawImage(q, (i % 4) * W1, Math.floor(i / 4) * H1)); out[name] = { n: shots.length, img: m.toDataURL('image/png') };
      }
      return out;
    }, { W1, H1 });
    for (const [k, v] of Object.entries(got)) { fs.writeFileSync(path.join(OUT, `fin_fx_${ch}_${k}.png`), Buffer.from(v.img.split(',')[1], 'base64')); ok(`${ch} ${k}：拍到`, v.n >= 6, String(v.n)); }
    await p.close();
  }
}
ok('沒有頁面錯誤', !errors.length, errors.slice(0, 4).join('\n'));
await browser.close(); console.log(bad.length ? `沒過 ${bad.length} 項` : '全部通過'); process.exit(bad.length ? 1 : 0);
