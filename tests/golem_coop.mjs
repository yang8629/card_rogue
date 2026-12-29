// 拼骨巨像，兩個 Chrome 分頁真的連線（要網路）：隊友看到的手跟房主一樣、隊友真的按左鍵打得到卡住的手、打碎兩邊都看到、垮掉後一起長回來
//   node golem_coop.mjs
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
  await page.evaluate((n, b) => { const el = document.getElementById('name'); el.value = n; el.dispatchEvent(new Event('input')); if (b) { Save.d = Save.clean({ v: 1, beat: { worm: 1 } }); Save.put(); } }, name, beat); return page;
}
const host = await open('房主', false), mate = await open('隊友', true); await host.click('#hostBtn'); await be(host, 'guard');
let code = ''; for (let i = 0; i < 40 && !code; i++) { await wait(250); code = await host.evaluate(() => Net.peer && Net.peer.open ? Net.code : ''); }
await mate.type('#code', code); await mate.click('#joinBtn'); for (let i = 0; i < 60; i++) { await wait(250); if (await mate.evaluate(() => Net.mySlot > 1 && !!Run.hut)) break; }
await wait(500); await be(mate, 'blade'); await wait(600); await depart(host); await wait(1500);
check(await host.evaluate(() => { const S = new Set(); for (let i = 0; i < 40; i++) S.add(pickBoss(1)); return S.size === 2; }), '隊友打倒過第 2 層的王：巨蟲、巨像都會出現');
await pickFirst(host); await wait(300); await pickFirst(mate); await wait(800);
await host.evaluate(() => { Run.floor = 1; Run.boss = 'golem'; const r = Run.rooms.find(x => x.kind === 'boss'); r.shape = 'arena'; for (const p of W.players) enterRoom(p, r.id, null); Run.changed(); }); await wait(500);
await host.evaluate(() => { const r = fightRoom(); r.step = ROOM_FLOW.boss.indexOf('boss'); W.stepOn = true; W.stepT = -1e9; if (!W.boss) spawnBoss('golem'); const c = roomMid(r); Object.assign(W.boss, { x: c.x, y: c.y - 200, cd: 999, m: null, hp: 20000, maxhp: 20000 }); for (const p of W.players) p.inv = 999; }); await wait(700);
const at = (pg, x, y) => pg.evaluate((x, y) => { const c = roomMid(myRoom()); Object.assign(playerBySlot(Net.mySlot), { x: c.x + x, y: c.y + y }); }, x, y); await at(host, -260, 200); await at(mate, 260, 120); await wait(400);
const see = pg => pg.evaluate(() => W.boss.hands.map(h => [h.id, Math.round(h.x), Math.round(h.y), h.st])), same = (a, b, d) => a.every((h, i) => h[0] === b[i][0] && h[3] === b[i][3] && Math.abs(h[1] - b[i][1]) <= d && Math.abs(h[2] - b[i][2]) <= d);
const go = id => host.evaluate(id => { W.boss.m = Object.assign({ id }, BOSSES.golem.moves[id].start(W.boss, playerBySlot(2))); W.boss.cd = 999; }, id);
await go('slap'); await wait(700); { const [a, b] = await Promise.all([see(host), see(mate)]), n = await mate.evaluate(() => WARN.boss(W.boss).length); check(same(a, b, 30) && n === 2, '拍：兩隻手跟著兩個人，隊友看到兩個影子 ' + JSON.stringify(b)); } await mate.screenshot({ path: path.join(here, 'out', 'golem_coop_拍.png') });
await wait(900); { const [a, b] = await Promise.all([see(host), see(mate)]); check(a.every(h => h[3] === 'stuck') && same(a, b, 2), '砸下來卡住：兩邊的手在同一個地方 ' + JSON.stringify(b)); }
// 隊友真的按左鍵打那隻手
await host.evaluate(() => { for (const h of W.boss.hands) h.t = -99; }); const hp0 = await host.evaluate(() => W.boss.hp); await wait(200);
await mate.evaluate(() => { const h = W.boss.hands.reduce((a, q) => (dist(q, playerBySlot(2)) < dist(a, playerBySlot(2)) ? q : a)), p = playerBySlot(2); window.HX = h.i; Object.assign(p, { x: h.x - 75, y: h.y }); }); await wait(200); await mate.bringToFront();
const aim = await mate.evaluate(() => { const h = W.boss.hands[HX]; const q = R.toScreen ? R.toScreen(h.x, h.y) : null; return q ? [q.x, q.y] : null; }); if (aim) await mate.mouse.move(aim[0], aim[1]); else await mate.mouse.move(900, 450); await mate.mouse.down(); await wait(1800); await mate.mouse.up(); await wait(300);
{ const i = await mate.evaluate(() => HX), r = await host.evaluate(i => [W.boss.hp, W.boss.hands[i].dmg, W.boss.hands[1 - i].dmg], i); check(r[0] < hp0 && r[1] > 0 && !r[2] && Math.abs(hp0 - r[0] - r[1]) < 2, `隊友打手：王扣 ${Math.round(hp0 - r[0])}、那隻手記到 ${Math.round(r[1])}`); }
await mate.screenshot({ path: path.join(here, 'out', 'golem_coop_打手.png') });
await host.evaluate(i => { hitEnemy(enemyById(W.boss.hands[i].id), W.boss.maxhp * 0.06, 1, { ignoreShield: 1 }); }, await mate.evaluate(() => HX)); await wait(300); check(await mate.evaluate(() => W.boss.hands[HX].st === 'gone' && foesOf(playerBySlot(2)).length === 2), '碎一隻：隊友也看到、打不到那隻了');
await host.evaluate(() => { const h = W.boss.hands.find(q => q.st === 'stuck'); hitEnemy(enemyById(h.id), W.boss.maxhp * 0.06, 1, { ignoreShield: 1 }); }); await wait(300); check(await mate.evaluate(() => W.boss.stun > 0 && W.boss.hands.every(h => h.st === 'down')), '兩隻都碎：隊友也看到垮掉');
await wait(3000); check(await mate.evaluate(() => W.boss.hands.every(h => h.st === 'idle')), '爬起來：兩隻手長回來');
await go('sweep'); await wait(1450); { const [a, b] = await Promise.all([see(host), see(mate)]); check(same(a, b, 160) && a.some(h => h[3] === 'move'), '掃：隊友看到手在動 ' + JSON.stringify([a, b])); }
check(!errors.length, '沒有頁面錯誤 ' + errors.slice(0, 3).join('｜').slice(0, 600)); await browser.close(); console.log(fails.length ? '沒過 ' + fails.length : '全部通過'); process.exit(fails.length ? 1 : 0);
