// 熄燈祭司，兩個 Chrome 分頁真的連線（要網路）：隊友看到的燈、天黑剩幾秒跟房主一樣；隊友真的按左鍵打得亮燈；光圈裡沒事、外面會痛；亮到 3 盞兩邊都看到翻倒
//   node priest_coop.mjs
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
  await page.evaluate((n, b) => { const el = document.getElementById('name'); el.value = n; el.dispatchEvent(new Event('input')); if (b) { Save.d = Save.clean({ v: 1, beat: { king: 1 } }); Save.put(); } }, name, beat); return page;
}
const host = await open('房主', false), mate = await open('隊友', true); await host.click('#hostBtn'); await be(host, 'guard');
let code = ''; for (let i = 0; i < 40 && !code; i++) { await wait(250); code = await host.evaluate(() => Net.peer && Net.peer.open ? Net.code : ''); }
await mate.type('#code', code); await mate.click('#joinBtn'); for (let i = 0; i < 60; i++) { await wait(250); if (await mate.evaluate(() => Net.mySlot > 1 && !!Run.hut)) break; }
await wait(500); await be(mate, 'blade'); await wait(600); await depart(host); await wait(1500);
check(await host.evaluate(() => { const S = new Set(); for (let i = 0; i < 40; i++) S.add(pickBoss(2)); return S.size === 2; }), '隊友打倒過第 3 層的王：墓王、祭司都會出現');
await pickFirst(host); await wait(300); await pickFirst(mate); await wait(800);
await host.evaluate(() => { startFloor(2); Run.boss = 'priest'; const r = Run.rooms.find(x => x.kind === 'boss'); for (const p of W.players) enterRoom(p, r.id, null); Run.changed(); }); await wait(600);
await host.evaluate(() => { const r = fightRoom(); r.step = ROOM_FLOW.boss.indexOf('boss'); W.stepOn = true; W.stepT = -1e9; if (!W.boss) spawnBoss('priest'); const c = roomMid(r); Object.assign(W.boss, { x: c.x, y: c.y - 60, cd: 999, m: null, hp: 20000, maxhp: 20000 }); for (const p of W.players) p.inv = 999; }); await wait(800);
const at = (pg, x, y) => pg.evaluate((x, y) => { const c = roomMid(myRoom()); Object.assign(playerBySlot(Net.mySlot), { x: c.x + x, y: c.y + y }); }, x, y), shot = (pg, n) => pg.screenshot({ path: path.join(here, 'out', `priest_coop_${n}.png`) });
const see = pg => pg.evaluate(() => JSON.stringify(W.boss.lamps.map(q => [Math.round(q.x), Math.round(q.y), q.on ? 1 : 0]))), left = pg => pg.evaluate(() => (darkOn(W.boss) ? darkLeft(W.boss) : -1)), go = id => host.evaluate(id => { W.boss.m = Object.assign({ id }, BOSSES.priest.moves[id].start(W.boss, playerBySlot(2))); W.boss.cd = 999; }, id);
await at(host, -60, 200); await at(mate, 60, 200); await wait(300); { const [a, b] = await Promise.all([see(host), see(mate)]); check(a === b && JSON.parse(b).length === 4 && JSON.parse(b).every(q => q[2]), '一開始四盞都亮，兩邊一樣 ' + b); } await shot(mate, '四盞');
await go('dark'); await host.evaluate(() => { BOSSES.priest.moves.dark.wait = 8; }); await mate.evaluate(() => { BOSSES.priest.moves.dark.wait = 8; }); await wait(700);
{ const [a, b, la, lb] = await Promise.all([see(host), see(mate), left(host), left(mate)]), on = JSON.parse(b).filter(q => q[2]).length; check(a === b && on === 1 && la > 0 && Math.abs(la - lb) < 0.25, `天黑：兩邊都剩同一盞亮的、剩的秒數差 ${Math.abs(la - lb).toFixed(2)}`); } await shot(mate, '天黑');
// 隊友真的按左鍵打一盞熄掉的燈
const hit = async () => { await mate.evaluate(() => { const q = W.boss.lamps.find(o => !o.on), p = playerBySlot(2); window.LQ = q.i; Object.assign(p, { x: q.x - 55, y: q.y }); }); await wait(250); await mate.bringToFront(); const c = await mate.evaluate(() => { const q = W.boss.lamps[LQ]; const s = R.toScreen ? R.toScreen(q.x, q.y) : null; return s ? [s.x, s.y] : [innerWidth - 200, innerHeight / 2]; }); await mate.mouse.move(c[0], c[1]); await mate.mouse.down(); await wait(500); await mate.mouse.up(); await wait(250); return mate.evaluate(() => LQ); };
{ const i = await hit(), [a, b] = await Promise.all([see(host), see(mate)]); check(a === b && JSON.parse(a)[i][2] === 1 && JSON.parse(a).filter(q => q[2]).length === 2, '隊友按左鍵打亮一盞：房主也亮 ' + a); } await shot(mate, '打亮');
await hit(); await wait(150); { const [a, b] = await Promise.all([host, mate].map(pg => pg.evaluate(() => [W.boss.m && W.boss.m.id, Math.round(W.boss.dz / W.boss.dzMax * 100)]))); check(a[0] === 'drop' && b[0] === 'drop' && b[1] >= 20, '亮到 3 盞：天黑取消，兩邊都看到翻倒、暈條漲 ' + JSON.stringify([a, b])); } await shot(mate, '翻倒');
// 光圈裡、外面
await wait(1200); await host.evaluate(() => { BOSSES.priest.moves.dark.wait = 2; for (const p of W.players) { p.inv = 0; p.hp = p.maxhp; } W.boss.m = null; }); await mate.evaluate(() => { BOSSES.priest.moves.dark.wait = 2; }); await go('dark');
await host.evaluate(() => { const q = W.boss.lamps.find(o => o.on), c = roomMid(myRoom()); Object.assign(playerBySlot(1), { x: c.x, y: c.y + 210 }); window.Q = [q.x, q.y]; }); const q = await host.evaluate(() => Q); await mate.evaluate(q => Object.assign(playerBySlot(2), { x: q[0] + 40, y: q[1] + 20 }), q); await host.evaluate(() => { window.H = W.players.map(p => p.hp); }); await wait(2300);
{ const d = await host.evaluate(() => W.players.map((p, i) => Math.round(H[i] - p.hp))); check(d[0] > 0 && d[1] === 0, '天黑打下來：外面的房主痛、光圈裡的隊友沒事 ' + JSON.stringify(d)); }
await host.evaluate(() => { for (const p of W.players) p.inv = 999; for (const q of W.boss.lamps) q.on = 1; }); await at(mate, 300, 0); await go('fire'); await wait(1000); check(await mate.evaluate(() => W.eb.length > 0 && W.eb.every(e => e.by === 'priest')), '黑火：隊友看到的是祭司的火'); await shot(mate, '黑火');
await go('cross'); await wait(950); { const [a, b] = await Promise.all([see(host), see(mate)]), n = await mate.evaluate(() => WARN.boss(W.boss).length); check(a === b && n === 4, '十字火：隊友看到第二次的四條預兆 ' + n); } await shot(mate, '十字火');
check(!errors.length, '沒有頁面錯誤 ' + errors.slice(0, 3).join('｜').slice(0, 600)); await browser.close(); console.log(fails.length ? '沒過 ' + fails.length : '全部通過'); process.exit(fails.length ? 1 : 0);
