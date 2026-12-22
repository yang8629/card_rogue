// 同色連成一串的畫面截圖（tests/out/fin_*.png）：真的 Chrome 打開 CFG.FINISH.on，真的用滑鼠拖牌、按左鍵出招
//   deck 牌組　drag_* 拖牌預覽（接上、斷開、強化、滿了）　offer／offerb 三選一　rest 休息　fight_* 戰鬥中（打到一半、最後一張、斷了）　fin_* 每種收尾（出手、打中）
//   每張同時檢查數字和字對不對，不對就列出來
//   node finish_shot.mjs [deck,offer,fight]
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const want = (process.argv[2] || 'deck,offer,fight').split(','), wait = ms => new Promise(r => setTimeout(r, ms)), errors = [], bad = [];
const ok = (n, c, info = '') => { console.log(`${c ? '✓' : '✗'} ${n}${info !== '' ? '　' + info : ''}`); if (!c) bad.push(n); };
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'], defaultViewport: { width: 1440, height: 900, deviceScaleFactor: 2 } });
let p;
async function open(ch = 'blade') {
  p = await browser.newPage(); p.on('pageerror', e => errors.push(String(e.stack || e)));
  await p.goto(pathToFileURL(path.join(here, '..', 'index.html')).href); await wait(700);
  await p.evaluate(() => { CFG.FINISH.on = 1; });
  for (const s of ['#title', '#solo', `[data-char="${ch}"]`, '#go']) { await p.evaluate(s => document.querySelector(s).click(), s); await wait(300); }
  await wait(800);
  await p.evaluate(() => { window.ROW = s => { const L = s.split(' ').flatMap(x => { const [id, ...b] = x.split('+'); return [Object.assign(makeCard(id), { e: ['-', '-'] }), ...b.map(q => makeBoost(q.split('@')[0], +q.split('@')[1]))]; }); Run.rows[1].left = L; syncDeck(1); resetPile(playerBySlot(1)); return L; }; });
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
  const T = await text('#panel .qfin'); ok('牌組：收尾牌子', T.length === 2 && T[0].includes('砸 55%') && T[1].includes('衝 25%'), T.join('｜'));
  ok('牌組：差一張的寫還要幾張', (await text('#panel .need')).join() === '再 1 張黃 → 掃 25%', (await text('#panel .need')).join());
  ok('牌組：沒有左右色條', await p.evaluate(() => !document.querySelector('#panel .bc .be')));
  const at = async (sel, n = 0, fx = 0.5, fy = 0.4) => p.evaluate((sel, n, fx, fy) => { const r = document.querySelectorAll(sel)[n].getBoundingClientRect(); return [r.x + r.width * fx, r.y + r.height * fy]; }, sel, n, fx, fy);
  const drag = async (from, to, name, drop) => {
    await p.mouse.move(...from); await p.mouse.down(); await p.mouse.move(from[0] + 8, from[1] + 8); await p.mouse.move(...to, { steps: 6 }); await wait(120);
    if (name) await shot('drag_' + name, clip); const say = (await text('#bghost .say'))[0];
    if (drop) { await p.mouse.up(); await wait(120); } else { await p.keyboard.press('Shift'); await p.evaluate(() => BoostUI.drop(false)); await p.mouse.up(); await wait(120); }
    return say;
  };
  const L = '#panel [data-zone="left"] .bc', G = '#panel .bbag .bc';
  let s = await drag(await at(G, 0), await at(L, 6, 0.95), 'join'); ok('拖牌：接上寫變好', s === '黃串 1→2 張・掃 0→25%', s);
  s = await drag(await at(L, 4), await at(L, 1, 0.05), 'cut'); ok('拖牌：斷開寫變差', s.includes('紅串斷成') && s.includes('砸 55%→35%'), s);
  s = await drag(await at(G, 2), await at(L, 2), 'boost'); ok('拖強化：串尾寫收尾也吃到', s === '插在 上挑・紅串最後一張：砸也吃到', s);
  s = await drag(await at(G, 2), await at(L, 0)); ok('拖強化：串中間寫收尾吃不到', s.includes('收尾吃不到'), s);
  s = await drag(await at(G, 2), await at('#panel .bbag .bcards', 0, 0.9, 0.5)); ok('拖強化：放回備用', s === '放回備用', s);
  await drag(await at(G, 2), await at(L, 2), null, true);
  const has = () => p.evaluate(() => { const r = Run.rows[1]; return finGroups(r.left).map(g => g.b.map(b => b.id + b.lv).join('+')).join(','); });
  ok('放開：強化真的插上去', (await has()) === ',vuln1,quake2+again2,,,fast1,', await has());
  await drag(await at('#panel .bchip.own', 1), await at('#panel .bbag .bcards', 0, 0.9, 0.5), null, true); ok('從牌腳那格拖走，強化回備用區', (await has()) === ',vuln1,again2,,,fast1,', await has());
  await drag(await at(G, 0), await at(L, 6, 0.95), null, true); ok('放開：招式接上黃串', (await text('#panel .qfin')).some(t => t.includes('掃 25%')), (await text('#panel .qfin')).join('｜'));
  const nb = await p.evaluate(() => Run.rows[1].bag.map(c => c.id + (c.lv || '')).join()); const q2 = await p.evaluate(() => Run.rows[1].bag.map((c, i) => [c, i]).filter(([c]) => c.id === 'quake' && c.lv === 2).map(x => x[1]));
  await drag(await at(G, q2[0]), await at(G, q2[1]), null, true); ok('同名同級疊上去：直接合成', await p.evaluate(() => Run.rows[1].bag.some(c => c.id === 'quake' && c.lv === 3)), nb);
  await p.evaluate(() => { ROW('zap storm upper flurry storm arcslash zap+again@1 whirl stepcut toss dagger'); Run.changed(); }); await wait(200); await shot('wrap', clip);
  ok('牌組：一串跨行有接續記號、牌子只有一個', await p.evaluate(() => document.querySelectorAll('#panel .qrail.wrap').length === 1 && document.querySelectorAll('#panel .qfin').length === 2));
  // 同一招連放：標籤、扣環、線穿過基本牌
  await p.evaluate(() => { ROW('zap zap zap dagger upper+quake@1 pounce pounce chasecut'); Run.rows[1].bag = [makeCard('chasecut'), makeCard('gleap'), makeCard('gspin')]; Run.changed(); }); await wait(250); await shot('aa', clip);
  const AA = await p.evaluate(() => [[...document.querySelectorAll('#panel .aatag')].map(e => e.innerText).join(), document.querySelectorAll('#panel .aaclasp').length, document.querySelectorAll('#panel .qrail.thru').length, document.querySelectorAll('#panel .qcut').length, document.querySelectorAll('#panel .qfin').length].join('｜'));
  ok('連放：標籤、扣環、線穿過基本牌、只在換色畫斷口', AA.startsWith('多一下,大招,多一下｜') && AA.endsWith('｜1｜1｜2'), AA);
  s = await drag(await at(G, 0), await at(L, 7, 0.95), 'aa'); ok('連放：拖牌寫第 2 張多一下', s.includes('追身斬 連 2 張：第 2 張多一下'), s);
  s = await drag(await at(L, 3), await at(L, 1, 0.05), 'aacut'); ok('連放：拆開寫沒有大招', s.includes('雷刃 拆開：沒有大招了'), s);
  await p.keyboard.press('Escape'); await wait(200);
}
if (want.includes('offer')) {
  await p.evaluate(() => { ROW('storm zap+vuln@1 upper+quake@2 dagger pounce chasecut+fast@1 whirl'); Run.offers[1] = [{ k: 'card', list: ['arcslash', 'parry', 'toss'].map(makeCard) }]; Run.changed(); RoomUI.open(null); }); await wait(600);
  await shot('offer', { x: 0, y: 0, width: 1440, height: 760 }); const T = await text('#panel .otag');
  ok('三選一：石板寫接上會怎樣', T[0] === '接上你的紅串 → 4 張 砸 55%→75%' && T[1] === '接上你的藍串 → 3 張 衝 25%→40%' && T[2].startsWith('跟 迴旋 連成新的一串'), T.join('｜'));
  await p.evaluate(() => { ROW('zap zap dagger pounce chasecut'); Run.rows[1].bag = []; Run.offers[1] = [{ k: 'card', list: ['dagger', 'chasecut', 'zap'].map(makeCard) }]; Run.changed(); }); await wait(400); await shot('offeraa', { x: 0, y: 0, width: 1440, height: 760 }); const T2 = await text('#panel .otag');
  ok('三選一：連放那行', T2[0].includes('跟你的 短刀 排一起 → 第 2 張多一下') && T2[1].includes('接上你的藍串') && T2[1].includes('第 2 張多一下') && T2[2].includes('第 3 張變大招'), T2.join('｜'));
  await p.evaluate(() => { Run.offers[1] = [{ k: 'boost', list: ['again', 'big', 'fly'].map(id => makeBoost(id, 1)) }]; Run.changed(); }); await wait(300); await shot('offerb', { x: 0, y: 0, width: 720, height: 760 });
  await p.evaluate(() => { Run.offers[1] = []; const r = Run.rooms.find(x => x.kind === 'rest'), s = Run.rooms.find(x => x.kind === 'shop'); if (r) enterRoom(playerBySlot(1), r.id, null); RoomUI.open('rest'); }); await wait(400); await shot('rest', { x: 0, y: 0, width: 720, height: 760 });
  await p.evaluate(() => { const s = Run.rooms.find(x => x.kind === 'shop'); if (s) { Run.shops[s.id] = Run.shops[s.id] || makeShop(); if (Run.shops[s.id].goods[1].some(x => x && x.k === 'dye')) Run.shops[s.id] = makeShop(); enterRoom(playerBySlot(1), s.id, null); Run.gold[1] = 300; RoomUI.open('shop'); } }); await wait(400); await shot('shop', { x: 0, y: 0, width: 720, height: 760 });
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
  let r = await run('fight_mid', ['storm storm upper dagger pounce', FO], 'until(p => p.strk && p.strk.next === 2 && p.act); return FinUI.state(playerBySlot(1), null)'); ok('戰鬥：打到第 2 張，第 1 顆亮、第 2 顆框起來', r.done === 1 && r.cur === 1 && r.n === 3, JSON.stringify(r));
  r = await run('fight_ready', null, 'until(p => (p.finQ || []).length); return FinUI.state(playerBySlot(1), null)'); ok('戰鬥：最後一張，全亮', r.ready === 1 && r.done === 3, JSON.stringify(r));
  r = await run('fight_break', ['storm storm upper dagger', FO], 'until(p => p.strk && p.strk.next === 2); until(p => FinUI.brk && FinUI.brk.t > 0.15, false); return FinUI.brk && FinUI.brk.why'); ok('戰鬥：停手斷了，寫停太久', r === '停太久', String(r));
  const HIT = "until(p => p.act && /^f/.test(p.act.key)); step(2);", H2 = "Input.lmb = Input.down = false; for (let i = 0; i < 40; i++) { step(1); const a = Fx.anims.find(a => /^f/.test(a.key)), d = a && moveDef(playerBySlot(1), a.key); if (a && a.t >= (d.rush ? d.dur + 0.01 : d.hitAt + 0.05)) break; } return (W.stats[1].fin || {}).n;";
  for (const [k, row, fo, dx] of [['R', 'storm storm upper dagger', FO, 40], ['B', 'pounce swat dagger', [[60, 0], [130, 8], [100, 90]], 60], ['Y', 'whirl toss whirl toss dagger', [[70, 0], [-20, 60], [60, -70]], 40]]) { await run(`${k}0`, [row, fo], HIT, dx); const n = await run(`${k}1`, null, H2, dx); ok(`收尾 ${k}：有出、有打中`, n >= 1 && await p.evaluate(k => (W.stats[1].fin[k] || 0) > 0, k), String(n)); }
  await p.close();
  for (const [ch, row] of [['guard', 'wrath crush'], ['digger', 'spade smash'], ['medic', 'smite judge'], ['gunner', 'aimshot aimshot'], ['alch', 'primer primer']]) {   // 鈍器、遠程的砸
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
        W.enemies = []; W.lobs = []; W.orbs = []; Fx.reset(); Object.assign(me, { x: c.x, y: c.y, act: null, later: [], finQ: [], strk: null, lcd: 0, cd: 0, hitStop: 0, inv: 999, vx: 0, vy: 0, idle: 0, recast: null, hold: null, armor: 20, str: 0, dashT: 0 }); resetPile(me); R.cam = null;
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
