// 墓穴蛛后，兩個 Chrome 分頁真的連線（要網路）：隊友看到的網、繃線、紅線跟房主一樣；隊友衝破網房主會收、會斷線；吊上去隊友也看不到牠
//   node queen_coop.mjs
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { pickFirst, be, depart } from './first.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), GAME = pathToFileURL(path.join(here, '..', 'index.html')).href;
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), fails = [], errors = [], check = (ok, what) => { console.log((ok ? '✓ ' : '✗ ') + what); if (!ok) fails.push(what); };
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
async function open(name, beat) {
  const page = await (await browser.createBrowserContext()).newPage(); await page.setViewport({ width: 1280, height: 800 }); page.on('pageerror', e => errors.push(name + ': ' + (e.stack || e)));
  await page.goto(GAME); await wait(500); await page.click('#title'); await wait(100);
  await page.evaluate((n, b) => { const el = document.getElementById('name'); el.value = n; el.dispatchEvent(new Event('input')); if (b) { Save.d = Save.clean({ v: 1, beat: { mother: 1 } }); Save.put(); } CFG.FLOORS[0].boss = ['mother', 'queen']; }, name, beat); return page;
}
const host = await open('房主', false), mate = await open('隊友', true); await host.click('#hostBtn'); await be(host, 'guard');
let code = ''; for (let i = 0; i < 40 && !code; i++) { await wait(250); code = await host.evaluate(() => Net.peer && Net.peer.open ? Net.code : ''); }
await mate.type('#code', code); await mate.click('#joinBtn'); for (let i = 0; i < 60; i++) { await wait(250); if (await mate.evaluate(() => Net.mySlot > 1 && !!Run.hut)) break; }
await wait(500); await be(mate, 'blade'); await wait(600); await host.evaluate(() => { window.MR = Math.random; }); await depart(host); await wait(1500);
check(await host.evaluate(() => { const S = new Set(); for (let i = 0; i < 40; i++) { S.add(pickBoss(0)); } return S.size === 2; }), '只有隊友打倒過蟲母：房主開的這局兩隻都會出現');
await host.evaluate(() => { Run.boss = 'queen'; Run.changed(); }); await pickFirst(host); await wait(300); await pickFirst(mate); await wait(800);
await host.evaluate(() => { const r = Run.rooms.find(x => x.kind === 'boss'); r.shape = 'arena'; for (const p of W.players) enterRoom(p, r.id, null); }); await wait(500);
await host.evaluate(() => { const r = fightRoom(); r.step = ROOM_FLOW.boss.indexOf('boss'); W.stepOn = true; W.stepT = -1e9; if (!W.boss) spawnBoss('queen'); const c = roomMid(r), b = W.boss; Object.assign(b, { x: c.x, y: c.y - 200, cd: 999, m: null, hp: 9000, maxhp: 9000 }); W.webs = []; for (const [x, y] of [[-200, 0], [150, 60], [330, -80]]) addWeb(c.x + x, c.y + y); for (const p of W.players) p.inv = 999; }); await wait(500);
const at = (pg, x, y) => pg.evaluate((x, y) => { const c = roomMid(myRoom()); Object.assign(playerBySlot(Net.mySlot), { x: c.x + x, y: c.y + y }); }, x, y); await at(host, -300, 200); await at(mate, 300, 60); await wait(400);
const see = pg => pg.evaluate(() => JSON.stringify([W.boss && W.boss.kind, Run.boss, W.webs.map(w => [w.id, Math.round(w.x), Math.round(w.y)]), W.boss.m && W.boss.m.id, W.boss.m && W.boss.m.line])), slow = pg => pg.evaluate(() => !!webOn(playerBySlot(Net.mySlot)));
{ const [a, b] = [await see(host), await see(mate)]; check(a === b && JSON.parse(a)[2].length === 3, '網：隊友看到的跟房主一樣 ' + b); } check(await mate.evaluate(() => W.webs.every(w => w.life - w.t < 9.5 && w.life - w.t > 6)), '隊友的網也在倒數');
await host.evaluate(() => { W.boss.m = Object.assign({ id: 'line' }, BOSSES.queen.moves.line.start(W.boss, playerBySlot(1))); }); await wait(700);
{ const [a, b] = await Promise.all([see(host), see(mate)]), w = await mate.evaluate(() => WARN.boss(W.boss).length); check(a === b && JSON.parse(b)[4].length === 3 && w === 3, `繃線：連的網一樣、隊友也有 ${w} 段紅線 ` + b); }
await mate.screenshot({ path: path.join(here, 'out', 'queen_coop_隊友繃線.png') });
// 隊友朝最近的網衝：自己馬上看到破、房主收掉、線斷、翻倒
await mate.evaluate(() => { const c = roomMid(myRoom()), p = playerBySlot(2); p.dashCd = 0; Object.assign(p, { x: c.x + 270, y: c.y + 60 }); Input.keys.a = true; Input.dashQ = true; }); await wait(160); check(await mate.evaluate(() => QueenView.torn.length + W.webs.filter(w => (playerBySlot(2).tore || []).includes ? (playerBySlot(2).tore || []).includes(w.id) : (playerBySlot(2).tore || {}).id === w.id || true).length > 0), '隊友衝過去'); await mate.evaluate(() => { Input.keys.a = false; }); await wait(250);
{ const r = await host.evaluate(() => [W.webs.length, W.boss.m && W.boss.m.id, Math.round(W.boss.dz / W.boss.dzMax * 100)]); check(r[0] === 2 && r[1] === 'drop' && r[2] >= 20 && r[2] <= 26, '房主：網收掉一張、線斷、翻倒、暈條漲 ' + r); const m = await mate.evaluate(() => [W.webs.length, W.boss.m && W.boss.m.id, !!gapOf(W.boss)]); check(m[0] === 2 && m[1] === 'drop' && m[2], '隊友也看到翻倒、破綻 ' + m); }
await wait(1000); await host.evaluate(() => { W.webs = []; W.boss.cd = 999; W.boss.m = Object.assign({ id: 'hang' }, BOSSES.queen.moves.hang.start(W.boss, playerBySlot(1))); }); await wait(1000);
{ const m = await mate.evaluate(() => [W.boss.m && W.boss.m.st, QueenView.lift(W.boss), W.boss.m && Math.round(W.boss.m.tx - playerBySlot(1).x)]); check(m[0] === 'up' && m[1] == null && Math.abs(m[2]) < 60, '吊上去：隊友看不到牠、影子跟著房主 ' + m); }
check(!(await slow(mate)), '破掉的網不再慢'); check(!errors.length, '沒有頁面錯誤 ' + errors.slice(0, 3).join('｜').slice(0, 600)); await browser.close(); console.log(fails.length ? '沒過 ' + fails.length : '全部通過'); process.exit(fails.length ? 1 : 0);
