// 王的力量，兩個 Chrome 分頁真的連線（要網路）：隊友按 F，兩邊都有、秒數一樣；隊友的衝刺也變快；同時按只算一次；換層才能再用
//   node power_coop.mjs
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { pickFirst, be, depart } from './first.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), GAME = pathToFileURL(path.join(here, '..', 'index.html')).href, OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), fails = [], errors = [], check = (ok, what) => { console.log((ok ? '✓ ' : '✗ ') + what); if (!ok) fails.push(what); };
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
async function open(name, save) {
  const page = await (await browser.createBrowserContext()).newPage(); await page.setViewport({ width: 1440, height: 900 }); page.on('pageerror', e => errors.push(name + ': ' + (e.stack || e)));
  await page.goto(GAME); await wait(500); await page.click('#title'); await wait(100);
  await page.evaluate((n, s) => { const el = document.getElementById('name'); el.value = n; el.dispatchEvent(new Event('input')); Save.d = Save.clean(s); Save.put(); for (const h of HINTS) Hint.seen.add(h.id); }, name, save); return page;
}
const host = await open('房主', { v: 1, beat: { king: 1 }, power: 'king' }), mate = await open('隊友', { v: 1, beat: { mother: 1, worm: 4 }, power: 'worm' }); await host.click('#hostBtn'); await be(host, 'guard');
let code = ''; for (let i = 0; i < 40 && !code; i++) { await wait(250); code = await host.evaluate(() => Net.peer && Net.peer.open ? Net.code : ''); }
await mate.type('#code', code); await mate.click('#joinBtn'); for (let i = 0; i < 60; i++) { await wait(250); if (await mate.evaluate(() => Net.mySlot > 1 && !!Run.hut)) break; }
await wait(500); await be(mate, 'blade'); await wait(600);
const who = pg => pg.evaluate(() => JSON.stringify(W.players.map(p => [powOf(p), metaOf(p.slot).powLv]))); check(await who(host) === '[["king",1],["worm",2]]' && await who(mate) === await who(host), '小屋：兩邊都知道誰帶哪隻、幾級 ' + await who(mate));
// 在小屋換一隻：房主馬上知道
const swap = async id => { await mate.evaluate(id => { const t = hutThings().find(t => t.k === 'power' && t.id === id), q = inRoom(Run.rooms[0], t.x, t.y + 15); Object.assign(playerBySlot(2), { x: q.x, y: q.y }); }, id); await wait(250); await mate.bringToFront(); await mate.keyboard.down('e'); await wait(60); await mate.keyboard.up('e'); await wait(600); };
await swap('mother'); check((await who(host)).includes('"mother",1'), '隊友換帶蟲母，房主看得到 ' + await who(host)); await swap('worm');
await depart(host); await wait(1500); await pickFirst(host); await wait(300); await pickFirst(mate); await wait(800);
const boss = async () => { await host.evaluate(() => { Run.boss = 'mother'; Run.changed(); const r = Run.rooms.find(x => x.kind === 'boss'); r.shape = 'arena'; for (const p of W.players) enterRoom(p, r.id, null); }); await wait(500);
  await host.evaluate(() => { const r = fightRoom(); r.step = ROOM_FLOW.boss.indexOf('boss'); W.stepOn = true; W.stepT = -1e9; if (!W.boss) spawnBoss('mother'); const c = roomMid(r); Object.assign(W.boss, { x: c.x, y: c.y - 200, cd: 999, m: null, hp: 9000, maxhp: 20000 }); for (const p of W.players) p.inv = 999; Run.changed(); }); await wait(600);
  for (const [pg, x, y] of [[host, -120, 60], [mate, 110, 90]]) await pg.evaluate((x, y) => { const c = roomMid(myRoom()); Object.assign(playerBySlot(Net.mySlot), { x: c.x + x, y: c.y + y }); R.cam = null; }, x, y); await wait(2500); };
const st = pg => pg.evaluate(() => W.pow ? [W.pow.k, W.pow.by, W.pow.dur, W.pow.t, W.powUsed] : [0, 0, 0, 0, W.powUsed]), keyF = pg => pg.evaluate(() => { Input.powQ = true; });
await boss(); await keyF(mate); await wait(280); await host.screenshot({ path: path.join(OUT, 'power_coop_隊友按的那一刻.png') });
{ const [a, b] = await Promise.all([st(host), st(mate)]); check(a[0] === 'worm' && a[1] === 2 && a[2] === 6 && a.slice(0, 3).join() === b.slice(0, 3).join(), '隊友按 F：兩邊都是巨蟲、隊友按的、6 秒 ' + b); check(Math.abs(a[3] - b[3]) < 0.25, `剩的秒數一樣：房主 ${a[3].toFixed(2)}、隊友 ${b[3].toFixed(2)}`); }
check(await host.evaluate(() => PowerFx.casts.some(c => c.slot === 2 || c.s === 2) || PowerFx.casts.length === 1), '房主看到隊友按下去的特效');
for (const [pg, n] of [[mate, '隊友'], [host, '房主']]) { const v = await pg.evaluate(async () => { const p = playerBySlot(Net.mySlot); p.dashCd = 0; Input.dashQ = true; await new Promise(r => setTimeout(r, 120)); const c = p.dashCd; await new Promise(r => setTimeout(r, 1550)); return [c, p.dashCd]; }); check(v[0] > 1 && v[0] <= 1.5 && v[1] <= 0, `${n}衝刺 1.5 秒就能再衝 ` + v.map(x => x.toFixed(2))); }
await wait(6500); { const [a, b] = await Promise.all([st(host), st(mate)]); check(!a[0] && !b[0] && a[4] === 1 && b[4] === 1, '兩邊都結束、都顯示用過了'); } await keyF(host); await keyF(mate); await wait(400); check(!(await st(host))[0] && !(await st(mate))[0], '這層誰都不能再按');
await host.evaluate(() => { startFloor(1); Run.changed(); }); await wait(700); check(!(await st(mate))[4], '換層：隊友的也恢復'); await boss();
await Promise.all([keyF(host), keyF(mate)]); await wait(400); { const [a, b] = await Promise.all([st(host), st(mate)]); check(!!a[0] && a[0] === b[0] && a[1] === b[1] && a[4] === 1, '兩個人同時按：兩邊看到同一隻 ' + b.slice(0, 3)); }
check(!errors.length, '沒有頁面錯誤 ' + errors.slice(0, 3).join('｜').slice(0, 600)); await browser.close(); console.log(fails.length ? '沒過 ' + fails.length : '全部通過'); process.exit(fails.length ? 1 : 0);
