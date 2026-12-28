// 精英新招的截圖（要網路）：真的連線，隊友那台電腦看到的甩鏈、拋酸球；房主這邊混戰裡的跺地 → out/elite_*.png
//   node elite_shot.mjs [mate,melee]
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const GAME = pathToFileURL(path.join(here, '..', 'index.html')).href, ONLY = (process.argv[2] || 'mate,melee').split(',');
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), fails = [], check = (ok, s) => { console.log((ok ? '✓ ' : '✗ ') + s); if (!ok) fails.push(s); };
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] }), errors = [];
async function open(name) {
  const page = await (await browser.createBrowserContext()).newPage(); await page.setViewport({ width: 1280, height: 800 });
  page.on('pageerror', e => errors.push(name + ': ' + e)); page.on('console', m => { if (m.type() === 'error') errors.push(name + ': ' + m.text().slice(0, 200)); });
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
// 兩個人都進戰鬥房，停在出怪前，怪自己放
await host.evaluate(() => { const r = Run.rooms.find(x => x.kind === 'fight'); for (const q of W.players) enterRoom(q, r.id, null); }); await wait(800);
await host.evaluate(() => { const r = fightRoom(); r.step = ROOM_FLOW[r.kind].indexOf('intro'); W.stepOn = true; W.stepT = -1e9; W.enemies = []; W.pending = []; }); await wait(300);
check(await mate.evaluate(() => myRoom().kind === 'fight'), '兩個人都在戰鬥房');
// 站好位置：P＝[房主, 隊友] 離房間中間多遠；自己的位置在自己電腦算
const stand = async P => { for (const [pg, i] of [[host, 0], [mate, 1]]) await pg.evaluate((q, i) => { const c = roomMid(fightRoom()), p = playerBySlot(i + 1); p.x = c.x + q[0]; p.y = c.y + q[1]; }, P[i], i); await wait(700); };
// 在那一頁等到狀態、秒數都到了，當下那一格畫布直接存（不用 screenshot，會慢好幾格）
const snap = (pg, name, st, t) => pg.evaluate((st, t) => new Promise((ok, no) => { const t0 = performance.now(), f = () => { const e = W.enemies.find(x => ENEMIES[x.type].elite); if (e && e.st === st && e.t >= t) return ok({ url: document.getElementById('cv').toDataURL(), st: e.st, t: e.t, tele: W.tele.map(c => c.look) }); if (performance.now() - t0 > 6000) return no(new Error('沒等到 ' + st + '，現在 ' + (e && e.st))); requestAnimationFrame(f); }; requestAnimationFrame(f); }), st, t)
  .then(o => { fs.writeFileSync(path.join(OUT, `elite_${name}.png`), Buffer.from(o.url.split(',')[1], 'base64')); check(true, `${name}：${o.st} ${o.t.toFixed(2)} 秒 ${o.tele.join()}`); }).catch(e => check(false, name + '：' + e.message));
const foe = (type, st, more) => host.evaluate((type, st, more) => { const c = roomMid(fightRoom()); W.enemies = []; W.tele = []; W.acids = []; const T = ENEMIES[type], e = spawnEnemy(type, c.x, c.y); Object.assign(e, { spawnT: 0, a: 0, cd: 99, nx: 99, hk: 99, lay: 99 });
  for (const [k, x, y] of more || []) Object.assign(spawnEnemy(k, c.x + x, c.y + y), { spawnT: 0 });
  goSt(e, st); if (st === 'toss') for (const q of fighters()) dropTele(e, q.x, q.y, T.ballR, T.ballT, T.ball, 'ball', { acid: { r: T.ballR, life: T.ballLife, dmg: T.acid } }); }, type, st, more);
if (ONLY.includes('mate')) {
  await stand([[70, 20], [200, 60]]); let s = [snap(mate, '隊友_甩鏈_預兆', 'chain', 0.7), snap(mate, '隊友_甩鏈_打出來', 'pant', 0.12)]; await foe('butcher', 'chain'); await Promise.all(s); await wait(600);
  await stand([[-180, 60], [190, -40]]); s = [snap(mate, '隊友_拋酸球_飛', 'toss', 0.6), snap(mate, '隊友_拋酸球_落地', 'pant', 0.12)]; await foe('brood', 'toss'); await Promise.all(s); await wait(600);
}
if (ONLY.includes('melee')) {
  await stand([[90, 30], [60, -110]]); for (const pg of [host, mate]) { await pg.mouse.move(640, 400); await pg.mouse.down(); } await wait(400);
  const s = [snap(host, '混戰_跺地_預兆', 'stomp', 0.6), snap(host, '混戰_跺地_打出來', 'pant', 0.15)]; await foe('horn', 'stomp', [['mite', 150, 60], ['mite', 120, -60], ['mite', 40, 90], ['mite', -120, 100], ['mite', -90, -110], ['spitter', 300, -120], ['charger', -260, 60], ['shield', 180, 130]]); await Promise.all(s);
  for (const pg of [host, mate]) await pg.mouse.up();
}
check(!errors.length, '沒有頁面錯誤' + errors.slice(0, 4).join('｜')); await browser.close(); console.log(fails.length ? `沒過 ${fails.length} 項` : '全部通過'); process.exit(fails.length ? 1 : 0);
