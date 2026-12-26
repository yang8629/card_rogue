// 爆殼的截圖（tests/out/unite_<王>.png，每隻王拼一張）：裂縫、爆開、破口、站起來合上、王朝左、第 2 和 3 段血、三人、自己先打中、爆殼打死王；隊友電腦那張在 coop.mjs
//   規則真的跑（applyAct 收尾 → finUnite 發事件），順便查裂縫、爆開、數字有沒有出來、站起來有沒有收乾淨
//   node unite_shot.mjs [mother,worm]
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { pickFirst } from './first.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), errors = [], bad = [], KINDS = (process.argv[2] || 'mother,worm').split(',');
const ok = (n, c, info = '') => { console.log(`${c ? '✓' : '✗'} ${n}${info !== '' ? '　' + info : ''}`); if (!c) bad.push(n); };
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'], defaultViewport: { width: 1440, height: 900, deviceScaleFactor: 1 } });
const p = await browser.newPage(); p.on('pageerror', e => errors.push(String(e.stack || e))); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await p.goto(pathToFileURL(path.join(here, '..', 'index.html')).href); await wait(700);
for (const s of ['#title', '#solo', '[data-char="blade"]', '#go']) { await p.evaluate(s => document.querySelector(s).click(), s); await wait(300); } await pickFirst(p);
await wait(300);
await p.evaluate(() => {
  window.frame = () => {}; let T = App.last; performance.now = () => T; for (const h of HINTS) Hint.seen.add(h.id); Hint.cur = null;
  const me = playerBySlot(1), r = Run.rooms.find(x => x.kind === 'fight'); enterRoom(me, r.id, null);
  const tick = () => { T += 1000 / 60; pump(T, true); }; for (let i = 0; i < 200; i++) tick();
  terrain().obs[r.id] = []; W.pending = []; W.stepOn = true; W.stepT = -1e9; W.enemies = []; const c = (m => ({ x: m.x - 60, y: m.y + 60 }))(roomMid(r));
  Object.assign(spawnEnemy('egg', c.x - 900, c.y + 500), { spawnT: 0, hp: 9e9, maxhp: 9e9 });   // 留一隻卵（不讓牠孵，hold）：不然會當成清完房間
  const mates = [['great', 2], ['guard', 3]].map(([ch, s]) => Object.assign({}, me, { slot: s, name: s === 2 ? '隊友' : '隊友二', char: ch, color: CFG.COLORS[s - 1], act: null }));
  for (const q of mates) { W.stats[q.slot] = JSON.parse(JSON.stringify(W.stats[1])); Run.chars[q.slot] = q.char; for (const k of ['relics', 'ups', 'offers']) Run[k][q.slot] = []; Run.rows[q.slot] = { left: [], right: [], bag: [], cap: 3 }; }
  const DECK = { 1: ['zap', 'storm'], 2: ['heavy', 'bigcharge'], 3: ['shieldslam', 'crush'] };
  // 擺一隻倒下的王；left 朝左、ph 第幾段血、n 幾個人
  window.setup = (kind, { left = 0, ph = 1, n = 2, far = 0 } = {}) => {
    W.players = [me, ...mates.slice(0, n - 1)]; for (const q of W.players) { Run.rows[q.slot].left = DECK[q.slot].map(x => makeCard(x)); syncDeck(q.slot); q.finS = { 91: { sum: 300 } }; }
    const B = BOSSES[kind], hp = 9000, e = W.boss = newEnemy({ type: 'boss', kind, x: c.x, y: c.y - 40, r: B.r, hp: hp * [0.9, 0.55, 0.2][ph - 1], maxhp: hp, phase: ph, m: null, cd: 99, last: null, spawnT: 0, under: false, dz: 0, dzMax: 300 });
    wormTrail.length = 0; for (let i = 0; i < 60; i++) wormTrail.push({ x: e.x + (left ? 1 : -1) * i * 6.5, y: e.y });
    Fx.reset(); R.ease.clear(); R.cam = null; const at = [far ? [far, 215] : [22, 44], [-125, 20], [120, 40]];   // far：自己站遠，王就在畫面的上面角落
    window.SH = { e, ev: [], hold: () => { for (const m of W.enemies) m.t = 0; W.players.forEach((q, i) => Object.assign(q, { x: c.x + (left ? -1 : 1) * at[i][0], y: c.y + at[i][1], hp: q.maxhp, dInv: 9, inv: 0, vx: 0, vy: 0, aim: Math.atan2(e.y - c.y - at[i][1], e.x - c.x - (left ? -1 : 1) * at[i][0]) })); if (e.hp > 0) Object.assign(e, { x: c.x, y: c.y - 40, a: left ? Math.PI : 0, cd: 99, m: null }); } };
    const o = window.__fx = window.__fx || W.onFx; W.onFx = ev => { SH.ev.push(ev); o(ev); }; step(20); bossDaze(e, 300, 1, 'c'); step(40);
  };
  window.step = n => { for (let i = 0; i < n; i++) { SH.hold(); tick(); } };
  window.fin = s => { const L = Run.rows[s].left, q = playerBySlot(s); Object.assign(q, { x: SH.e.x - 60, y: SH.e.y + 30 }); applyAct(q, { k: 'hit', key: `f${L[L.length - 1].u}@91`, ids: [SH.e.id], a: 0 }); };
  window.look = () => ({ left: !!UniteFx.u && !!UniteFx.u.at && UniteFx.u.at[0] < UniteFx.u.x, mark: !!UniteFx.mk, u: !!UniteFx.u, hole: !!UniteFx.hole, ev: SH.ev.filter(x => x.k === 'mark' || x.k === 'unite').map(x => x.k + (x.v || '')).join(), after: SH.ev.findIndex(x => x.k === 'unite') > SH.ev.map(x => x.k).lastIndexOf('num') });
  window.shot = () => { const cv = document.getElementById('cv'), k = cv.width / R.w, m = document.createElement('canvas'); m.width = 960; m.height = 540; const o = R.toScreen(c.x, c.y - 40), x = clamp(o.x - 480, 0, R.w - 960), y = Math.max(0, o.y - 330); m.getContext('2d').drawImage(cv, x * k, y * k, 960 * k, 540 * k, 0, 0, 960, 540); return m.toDataURL(); };
});
for (const kind of KINDS) {
  const cells = [], snap = async t => cells.push([t, await p.evaluate(() => shot())]), run = f => p.evaluate(f), set = o => p.evaluate((k, o) => setup(k, o), kind, o);
  const crack = async (t, o, a, b, n = 10) => { await set(o); await p.evaluate(s => { fin(s); step(20); }, a); await snap(t + '：裂縫'); const l = await run(() => look()); await p.evaluate((s, n) => { fin(s); step(n); }, b, n); await snap(t + '：爆開'); return [l, await run(() => look())]; };
  let q = await crack('朝右', {}, 2, 1); ok(`${kind}：第一個人打中有裂縫和圓印，第二個人打中爆開（事件排在那一下的數字後面；王在中間時數字在頭的另一側）`, q[0].mark && !q[0].u && !q[1].mark && q[1].u && q[1].hole && q[1].after && q[1].left, JSON.stringify(q));
  await run(() => step(40)); await snap('朝右：破口'); const h = await run(() => { const a = look().hole; while (SH.e.stun > 0) step(1); step(90); return [a, look()]; }); ok(`${kind}：破口留著，站起來就合上、清乾淨`, h[0] && !h[1].hole && !h[1].u, JSON.stringify(h)); await snap('站起來');
  await crack('朝左', { left: 1 }, 2, 1); await crack('第 2 段血', { ph: 2 }, 2, 1); await crack('第 3 段血', { ph: 3, left: 1 }, 2, 1);
  q = await crack('三人', { n: 3 }, 3, 2); ok(`${kind}：三人，後面兩個人也接得出來`, q[1].u, JSON.stringify(q[1]));
  // 王在左上角、右上角：圓印和數字不碰 HUD
  for (const [t, o] of [['左上角', { far: 420 }], ['右上角', { far: 420, left: 1 }]]) { await crack(t, o, 2, 1);
    const hit = await run(() => { const u = UniteFx.u, G = 1 / CFG.VIEW.worldPx, c = R.toScreen(u.at[0], u.at[1]), k = R.Z * G, w = (Math.max(30, 18 * String(u.v).length) + 14) * k, SX = safeX(), SY = safeY(); return [c.x - w < SX + 320 && c.y - 68 * k < SY + 96 || c.x - w < SX + HudL.w && c.y - 68 * k < SY + 176, c.x + w > R.w - SX - 222 && c.y - 68 * k < SY + 222, c.y - 68 * k < SY + 62 && Math.abs(c.x - R.w / 2) < 340 + w || c.y - 68 * k < 0 || c.x - w < 0 || c.x + w > R.w, Fx.nums.filter(n => typeof n.v !== 'string').length]; }); ok(`${kind}：王在${t}，數字不碰血條、左上角那塊、小地圖，也不出畫面；身上只剩這一下的數字`, !hit[0] && !hit[1] && !hit[2] && hit[3] === 1, JSON.stringify(hit)); }
  await set({}); await run(() => { fin(1); step(20); }); await snap('自己先：換隊友收尾');
  q = await run(() => { while (SH.e.stun > 0) step(1); step(2); return look(); }); ok(`${kind}：沒接到，站起來裂縫合上`, !q.mark && !q.u);
  await set({}); await run(() => { fin(2); step(5); SH.e.hp = 320; fin(1); step(10); }); await snap('爆殼打死王'); q = await run(() => look()); ok(`${kind}：爆殼打死王照樣爆開`, q.u, JSON.stringify(q));
  // 隊友電腦：王死的那個快照先到、王已經不在了，才收到 unite
  q = await run(() => { setup(SH.e.kind); fin(2); step(5); const ev = { k: 'unite', id: SH.e.id, x: Math.round(SH.e.x), y: Math.round(SH.e.y), a: 2, b: 1, ca: 'R', cb: 'R', v: 500 }, b = W.boss; UniteFx.reset(); UniteFx.was = { kind: b.kind, ph: 1 }; W.boss = null; UniteFx.add(ev); const o = [!!UniteFx.u]; renderFight(1 / 60); o.push(!!UniteFx.u); W.boss = b; return o; }); ok(`${kind}：收到爆殼時王已經不在了，照樣爆、不出錯`, q[0] && q[1]);
  const pg = await browser.newPage(); await pg.setViewport({ width: 1932, height: 100 });
  await pg.setContent('<body style="margin:0;background:#1a1512;color:#eee;font:14px sans-serif;display:grid;grid-template-columns:repeat(4,480px);gap:4px">' + cells.map(([t, b]) => `<div>${t}<br><img width=480 src="${b}"></div>`).join('') + '</body>'); await wait(300);
  await pg.screenshot({ path: path.join(OUT, `unite_${kind}.png`), fullPage: true }); await pg.close();
}
ok('沒有錯誤', !errors.length, errors.slice(0, 3).join('\n').slice(0, 900));
await browser.close(); console.log(bad.length ? `沒過 ${bad.length} 項` : '全部通過'); process.exit(bad.length ? 1 : 0);
