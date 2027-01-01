// 熄燈祭司每招一張（tests/out/priest_*.png），四個人、真的鏡頭、真的規則
//   node priest_shot.mjs
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { pickFirst } from './first.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), errs = [], fails = [], check = (ok, what) => { console.log((ok ? '✓ ' : '✗ ') + what); if (!ok) fails.push(what); };
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'] }), p = await b.newPage();
p.on('pageerror', e => errs.push(e.stack || String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.setViewport({ width: 1440, height: 900 }); await p.goto(pathToFileURL(path.join(here, '..', 'index.html')).href); await wait(500);
const ev = (f, ...a) => p.evaluate(f, ...a), 
  // 拍之前先停住（截圖要零點幾秒，短的畫面會拍不到）
  shot = async n => { await ev(() => { window.F0 = frame; frame = () => {}; }); await wait(60); await p.screenshot({ path: path.join(OUT, `priest_${n}.png`) }); await ev(() => { frame = F0; requestAnimationFrame(frame); }); },
  until = (f, a) => p.waitForFunction(f, { timeout: 6000, polling: 'raf' }, a), fired = (k, t) => until(([k, t]) => PriestView.fires.some(f => f.k === k && f.t >= t), [k, t]), mt = (id, t, n = 0) => until(([id, t, n]) => W.boss.m && W.boss.m.id === id && (W.boss.m.n || 0) === n && W.boss.m.t >= t, [id, t, n]);
await p.click('#title'); await wait(100); await ev(() => { for (const h of HINTS) Hint.seen.add(h.id); App.startHost(); }); await wait(1000); await pickFirst(p); await wait(300);
await ev(() => {
  Run.floor = 2; Run.boss = 'priest'; const me = playerBySlot(1), r = Run.rooms.find(x => x.kind === 'boss'); Object.assign(r, { shape: 'throne' }); terrainReset();
  ['guard', 'medic', 'gunner'].forEach((c, i) => W.players.push(newPlayer({ slot: i + 2, name: ['阿土', '小雨', '老陳'][i], char: c }, i + 1, 4)));
  for (const q of W.players) if (!W.stats[q.slot]) W.stats[q.slot] = JSON.parse(JSON.stringify(W.stats[1]));
  for (const q of W.players) enterRoom(q, r.id, null); r.step = ROOM_FLOW.boss.indexOf('boss'); W.stepOn = true; spawnBoss('priest'); W.pending = [];
}); await wait(300); await shot('進場'); await wait(4200);
// 王和四個人站哪（離王房中間）、第幾段、燈
const set = (id, o = {}) => ev((id, o) => {
  const B = W.boss, c = roomMid(fightRoom()), ps = o.ps || [[-40, 120], [150, 60], [-190, 40], [60, 200]]; W.eb = []; W.tele = []; PriestView.fires = []; B.hp = B.maxhp * (o.ph > 1 ? 0.45 : 1); B.phase = o.ph || 1; Object.assign(B, { x: c.x + (o.at || [0, -110])[0], y: c.y + (o.at || [0, -110])[1], cd: 999, m: null, stun: 0, dz: 0, a: 1 });
  W.players.forEach((q, i) => Object.assign(q, { x: c.x + ps[i][0], y: c.y + ps[i][1], inv: 99, hp: q.maxhp, aim: -1.5 })); (o.lit || [1, 1, 1, 1]).forEach((v, i) => Object.assign(B.lamps[i], { on: v, t: 9 }));
  if (id) { B.m = Object.assign({ id }, BOSSES.priest.moves[id].start(B, W.players[0])); if (o.keep != null) { B.lamps.forEach((q, i) => { q.on = i === o.keep ? 1 : 0; q.t = 9; }); B.m.i = o.keep; } } R.cam = null;
}, id, o);
const only = process.argv.slice(2), want = n => !only.length || only.includes(n);
if (want('天黑')) {
  await set('dark', { keep: 0, ps: [[500, 300], [150, 60], [-190, 40], [60, 200]] }); await mt('dark', 0.5); await shot('天黑剛開始'); await mt('dark', 2.4); await shot('天黑快打下來');
  const ms = await ev(() => { const t = performance.now(); for (let i = 0; i < 60; i++) renderFight(0.001); return (performance.now() - t) / 60; }); check(ms < 9, `天黑的時候畫一張 ${ms.toFixed(1)} 毫秒（四個人）`); await fired('slam', 0.12); await shot('天黑打下來');
}
if (want('打下來')) { await set('dark', { keep: 2, ps: [[-120, 120], [150, 60], [-190, 140], [60, 200]] }); await fired('slam', 0.12); await shot('打下來光圈邊'); }
if (want('取消')) { await set('dark', { keep: 0, ps: [[40, 90], [150, 60], [-190, 40], [60, 200]] }); await mt('dark', 1); await ev(() => { for (const q of W.boss.lamps) lampLit(W.boss, q, 1); }); await fired('beam', 0.06); await shot('取消剛打亮'); await mt('drop', 0.35); await shot('取消倒下'); }
if (want('暈')) { await ev(() => { const B = W.boss; B.m = null; B.stun = BOSS_DAZE.down; }); await wait(900); await shot('暈條滿倒下'); await ev(() => { W.boss.stun = 0; }); }
if (want('吹燈')) { await set('blow', { at: [60, 60], ps: [[-90, -60], [150, 60], [-190, 40], [60, 200]] }); await until(() => W.boss.m && W.boss.m.st === 'blow' && W.boss.m.t > 0.6); await shot('吹燈'); }
if (want('火')) { await set('fire', { lit: [1, 0, 0, 1], ph: 2 }); await mt('fire', 0.4); await shot('黑火瞄'); await mt('fire', 0.35, 2); await ev(() => { const B = W.boss; B.m = Object.assign({ id: 'cross' }, BOSSES.priest.moves.cross.start(B)); B.m.t = 0.4; }); await mt('cross', 0.5); await shot('十字火和黑火'); await fired('burn', 0.12); await shot('十字火打出來'); await until(() => PriestView.fires.filter(f => f.k === 'burn').length > 1); await wait(100); await shot('十字火第二下'); }
if (want('殘火')) { await set('ember', { lit: [1, 0, 0, 0], ph: 2 }); await mt('ember', 0.75); await shot('殘火'); }
if (want('杖掃')) { await set('staff', { at: [0, 0], ps: [[60, 90], [150, 60], [-190, 40], [60, 200]] }); await mt('staff', 0.4); await shot('杖掃'); await fired('swept', 0.08); await shot('杖掃打出來'); await mt('staff', 0.3, 1); await shot('杖掃第二下'); await until(() => W.boss.m && W.boss.m.n === 2 && PriestView.fires.some(f => f.t < 0.15 && f.t > 0.05)); await shot('杖掃第二下打出來'); }
if (want('力量')) { await set(null); await ev(() => { W.pow = { k: 'priest', t: 5, dur: 5, by: 1 }; }); await wait(700); await shot('力量'); await ev(() => powFin(W.players[0], 'f0@3')); await until(() => W.t - PowerFx.waxT[1] > 0.16); await shot('流蠟'); await until(() => W.t - PowerFx.waxT[1] > 0.38); await shot('流蠟裂開'); }
await b.close(); check(!errs.length, '沒有頁面錯誤 ' + [...new Set(errs)].slice(0, 3).join('｜').slice(0, 900)); console.log(fails.length ? '沒過' : '全部通過'); process.exit(fails.length ? 1 : 0);
