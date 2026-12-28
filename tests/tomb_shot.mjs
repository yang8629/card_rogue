// 第 3 層的截圖（要網路）：真的連線，隊友那台電腦看到的怪、墓王、影子 → out/tomb_*.png；沒有頁面錯誤
//   node tomb_shot.mjs
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const GAME = pathToFileURL(path.join(here, '..', 'index.html')).href;
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), fails = [], check = (ok, s) => { console.log((ok ? '✓ ' : '✗ ') + s); if (!ok) fails.push(s); };
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] }), errors = [];
async function open(name) {
  const page = await (await browser.createBrowserContext()).newPage(); await page.setViewport({ width: 1280, height: 800 });
  page.on('pageerror', e => errors.push(name + ': ' + (e.stack || e))); page.on('console', m => { if (m.type() === 'error') errors.push(name + ': ' + m.text().slice(0, 200)); });
  await page.goto(GAME); await wait(500); await page.click('#title'); await wait(100); return page;
}
const host = await open('房主'), mate = await open('隊友');
await host.click('#hostBtn'); await host.click('[data-char="guard"]'); let code = '';
for (let i = 0; i < 40 && !code; i++) { await wait(250); code = await host.evaluate(() => Net.peer && Net.peer.open ? Net.code : ''); }
await mate.type('#code', code); await mate.click('#joinBtn');
for (let i = 0; i < 60 && await host.evaluate(() => Lobby.list.length) < 2; i++) await wait(250);
await mate.click('[data-char="blade"]'); await mate.click('#go'); await wait(800); await host.click('#go'); await wait(1500);
await host.keyboard.press('1'); await mate.keyboard.press('1'); await wait(500);
for (const pg of [host, mate]) await pg.evaluate(() => { RoomUI.close(); for (const h of HINTS) Hint.seen.add(h.id); Hint.cur = null; });
// 直接到第 3 層的王房；王先不出招，要什麼自己放
await host.evaluate(() => { startFloor(2); const r = Run.rooms.find(x => x.kind === 'boss'); for (const q of W.players) enterRoom(q, r.id, null); }); await wait(2500);
check(await mate.evaluate(() => Run.floor === 2 && myRoom().kind === 'boss' && W.boss && W.boss.kind === 'king'), '兩個人都在墓王的房間');
const stand = async P => { for (const [pg, i] of [[host, 0], [mate, 1]]) await pg.evaluate((q, i) => { const c = roomMid(fightRoom()), p = playerBySlot(i + 1); p.x = c.x + q[0]; p.y = c.y + q[1]; }, P[i], i); await wait(300); };
const shot = async (pg, name) => { fs.writeFileSync(path.join(OUT, `tomb_${name}.png`), Buffer.from((await pg.evaluate(() => new Promise(ok => requestAnimationFrame(() => ok(document.getElementById('cv').toDataURL('image/png')))))).split(',')[1], 'base64')); };
const see = async (name, f, t, test) => { await host.evaluate(f); await wait(t); check(await mate.evaluate(test), name + '：隊友看得到'); await shot(mate, name); };
await host.evaluate(() => { for (const p of W.players) { p.maxhp = p.hp = 9999; } setInterval(() => { for (const p of W.players) p.hp = 9999; }, 200); W.boss.cd = 1e9; });
const clean = () => host.evaluate(() => { W.enemies = []; W.souls = []; const c = roomMid(fightRoom()); Object.assign(W.boss, { x: c.x, y: c.y - 330, m: null, cd: 1e9 }); });
await stand([[-60, 40], [60, 40]]); await clean();
await see('拖鏈屍', () => { const c = roomMid(fightRoom()); for (const k of [-60, 60]) Object.assign(spawnEnemy('chained', c.x - 260, c.y + k), { spawnT: 0, cd: 0 }); }, 1500, () => W.enemies.length === 2 && !!W.enemies[0].mate); await clean();
await see('提燈人', () => { const c = roomMid(fightRoom()), l = Object.assign(spawnEnemy('lamp', c.x - 260, c.y), { spawnT: 0, cd: 0 }), b = Object.assign(spawnEnemy('shield', c.x - 200, c.y + 90), { spawnT: 0, pack: 'honor' }); b.hp = 0; checkDeath(b); }, 700, () => W.souls.length === 1 && W.enemies.some(e => e.type === 'lamp' && e.st === 'chant')); await clean();
await see('擲矛俑', () => { const c = roomMid(fightRoom()); Object.assign(spawnEnemy('spear', c.x - 280, c.y + 40), { spawnT: 0, cd: 0 }); }, 1700, () => W.enemies.some(e => e.type === 'pike')); await clean();
await see('將軍的頭', () => { const c = roomMid(fightRoom()), e = Object.assign(spawnEnemy('general', c.x - 160, c.y), { spawnT: 0, nx: 0, tc: 0, last: 'cut' }); goSt(e, 'toss', { tx: c.x + 100, ty: c.y - 60 }); }, 1500, () => W.enemies.some(e => e.type === 'skull')); await clean();
await see('活棺', () => { const c = roomMid(fightRoom()), e = Object.assign(spawnEnemy('casket', c.x - 200, c.y), { spawnT: 0, nx: 99 }); goSt(e, 'open', { pl: 0 }); }, 1000, () => W.enemies.some(e => e.type === 'casket' && e.st === 'suck')); await clean();
for (const [name, id, t, test] of [['三段斬', 'slash', 400, () => W.boss.m && W.boss.m.id === 'slash'], ['影子', 'dash', 1400, () => W.echo && W.echo.L.length > 0], ['落碑', 'graves', 1300, () => W.stones.length === 2], ['劍氣', 'wave', 1150, () => W.moons.length === 2], ['處刑', 'doom', 700, () => W.boss.m && W.boss.m.id === 'doom']]) {
  await host.evaluate(id => { const b = W.boss, c = roomMid(fightRoom()); Object.assign(b, { x: c.x, y: c.y - 200, phase: 2, hp: b.maxhp * 0.45, m: null }); W.echo = null; b.m = Object.assign({ id }, BOSSES.king.moves[id].start(b, W.players[0])); }, id);
  await wait(t); const ok = await mate.waitForFunction(test, { timeout: 4000, polling: 50 }).then(() => true, () => false);   // 電腦忙的時候模擬會慢，等到看得到為止
  check(ok, name + '：隊友看得到'); await shot(mate, name); await wait(1500);
}
check(!errors.length, '沒有頁面錯誤' + errors.slice(0, 4).join('｜')); await browser.close(); console.log(fails.length ? `沒過 ${fails.length} 項` : '全部通過'); process.exit(fails.length ? 1 : 0);
