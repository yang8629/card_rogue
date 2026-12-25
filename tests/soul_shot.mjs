// 屍巫連著骷髏兵（tests/out/soul_*.png）：活著胸口有紫火、打死火飛到屍巫才跳紫數字、連死兩隻加進同一個、隊友電腦、屍巫在畫面外、屍巫被這一下打死
//   node soul_shot.mjs
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { pickFirst } from './first.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), errors = [], bad = [];
const ok = (n, c, info = '') => { console.log(`${c ? '✓' : '✗'} ${n}${info !== '' ? '　' + info : ''}`); if (!c) bad.push(n); };
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'], defaultViewport: { width: 1440, height: 900, deviceScaleFactor: 1 } });
const p = await browser.newPage(); p.on('pageerror', e => errors.push(String(e.stack || e))); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await p.goto(pathToFileURL(path.join(here, '..', 'index.html')).href); await wait(700);
for (const s of ['#title', '#solo', '[data-char="guard"]', '#go']) { await p.evaluate(s => document.querySelector(s).click(), s); await wait(300); } await pickFirst(p);
await wait(400); await p.evaluate(() => { window.requestAnimationFrame = () => 0; }); await wait(200);
await p.evaluate(() => {
  const f = Run.rooms.find(r => r.kind === 'elite'), me = playerBySlot(1); enterRoom(me, f.id, null); Hint.cur = null; drawHint = () => {}; terrain().obs[f.id] = []; let T = performance.now(); performance.now = () => T;
  // 擺好：玩家旁邊兩隻骷髏兵、右上一隻屍巫（far：屍巫在畫面外）；step 走幾幀，都不准亂動；mate＝隊友電腦（快照過一次）
  window.setup = far => {
    W.room = f.id; f.step = 99; W.stepOn = true; W.stepT = -1e9; W.pending = []; W.tele = []; W.eb = []; W.enemies = []; W.boss = null; const c = roomMid(f); Fx.reset(); Feel.reset(); R.ease.clear(); R.cam = null;
    Object.assign(me, { x: c.x - 120, y: c.y, hp: 100, inv: 99, act: null });
    const L = spawnEnemy('lich', c.x + (far ? 1100 : 130), c.y - 90), B = [[-62, 6], [10, 74]].map(([x, y]) => Object.assign(spawnEnemy('bones', c.x + x, c.y + y), { from: L.id }));
    for (const e of [L, ...B]) e.a = Math.PI; L.arm0 = L.armor = Math.round(L.maxhp * CFG.ARMOR.part); window.SH = { L, B, at: [L, ...B].map(e => [e, e.x, e.y]), ev: [], mate: 0 }; W.onFx = ev => { SH.ev.push(ev); SH.mate ? SH.q.push(JSON.parse(JSON.stringify(ev))) : Fx.add(ev); }; SH.q = []; step(3);
  };
  window.step = n => { for (let i = 0; i < n; i++) { T += 1000 / 60; W.t += 1 / 60; const own = W.enemies; W.enemies = SH.host || own; for (const [e, x, y] of SH.at) if (!e.dead) Object.assign(e, { x, y, spawnT: 0, st: 'rec', t: 0, kx: 0, ky: 0, stun: 0, flash: Math.max(0, e.flash - 1 / 60 || 0) }); W.enemies = W.enemies.filter(e => !e.dead);
    if (SH.mate) { SH.host = W.enemies; const s = JSON.parse(JSON.stringify(packSnap([]))); applySnap(s); for (const e of SH.q.splice(0)) Fx.add(e); }
    renderFight(1 / 60); } };
  window.kill = i => { const own = W.enemies; if (SH.host) W.enemies = SH.host; hitEnemy(SH.B[i], 999, 1, { from: me }); W.enemies = own; };
  window.info = () => ({ souls: SH.ev.filter(e => e.k === 'soul').map(e => e.v), white: SH.ev.filter(e => e.k === 'num' && e.id === SH.L.id).length, nums: [...SoulFx.nums.values()].map(n => n.v), fly: SoulFx.list.length, from: W.enemies.filter(e => e.type === 'bones').map(e => e.from), dead: !!SH.L.dead });
});
const grab = async n => { const u = await p.evaluate(() => { const cv = document.getElementById('cv'), k = cv.width / R.w, me = playerBySlot(1), o = R.toScreen(me.x + 110, me.y - 40), c = newCv(640, 420); c.getContext('2d').drawImage(cv, (o.x - 320) * k, (o.y - 210) * k, 640 * k, 420 * k, 0, 0, 640, 420); return c.toDataURL(); }); fs.writeFileSync(path.join(OUT, `soul_${n}.png`), Buffer.from(u.split(',')[1], 'base64')); };
const run = fn => p.evaluate(fn);
await run(() => { setup(); step(20); }); await grab('1活著');
let q = await run(() => { kill(0); step(6); return info(); }); ok('打死：火還在飛，數字還沒跳、也沒有白數字', q.souls.length === 1 && q.fly === 1 && !q.nums.length && !q.white, JSON.stringify(q)); await grab('2飛');
q = await run(() => { step(8); return info(); }); ok('火到了：跳紫數字＝扣的血', q.nums[0] === q.souls[0], JSON.stringify(q)); await grab('3打死');
q = await run(() => { setup(); kill(0); step(18); kill(1); step(15); return info(); }); ok('0.6 秒內連死兩隻：加進同一個數字', q.nums.length === 1 && q.nums[0] === q.souls[0] + q.souls[1], JSON.stringify(q)); await grab('4連死兩隻');
q = await run(() => { setup(); kill(0); kill(1); step(14); return info(); }); ok('同一刻死兩隻：兩朵火、一個數字', q.fly === 2 && q.nums.length === 1 && q.nums[0] === q.souls[0] + q.souls[1], JSON.stringify(q)); await grab('5同一刻');
q = await run(() => { setup(); SH.mate = 1; step(5); return info(); }); ok('隊友電腦：骷髏兵沒有 from 也有紫火', q.from.length === 2 && q.from.every(x => x == null), JSON.stringify(q)); await grab('6隊友活著');
q = await run(() => { kill(0); step(14); return info(); }); ok('隊友電腦：打死一樣飛火、跳數字', q.nums[0] === q.souls[0] && !q.white, JSON.stringify(q)); await grab('7隊友打死');
q = await run(() => { setup(1); kill(0); step(8); return info(); }); await grab('8屍巫在畫面外'); q = await run(() => { step(8); return info(); }); ok('屍巫在畫面外：照樣飛過去、沒有錯', q.nums[0] === q.souls[0], JSON.stringify(q));
q = await run(() => { setup(); SH.L.armor = 0; SH.L.hp = 5; kill(0); step(14); return info(); }); ok('屍巫被這一下打死：火照飛、數字照跳', q.dead && q.nums[0] === q.souls[0], JSON.stringify(q)); await grab('9屍巫死');
q = await run(() => { step(80); return info(); }); ok('演完清乾淨', !q.fly && !q.nums.length, JSON.stringify(q));
ok('沒有錯誤', !errors.length, errors.slice(0, 3).join('\n').slice(0, 800));
await browser.close(); console.log(bad.length ? `沒過 ${bad.length} 項` : '全部通過'); process.exit(bad.length ? 1 : 0);
