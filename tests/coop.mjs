// 兩個 Chrome 分頁真的連線（PeerJS 公用伺服器，要有網路）：選角色、工廠（隊友放機器、兩邊同步）、開打、隊友出招打中、共用狀態互相加成、結算
//   node coop.mjs
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const GAME = pathToFileURL(path.join(here, '..', 'index.html')).href;
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms));
const fails = [];
const check = (ok, what) => { console.log((ok ? '✓ ' : '✗ ') + what); if (!ok) fails.push(what); };

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const errors = [];
async function open(name) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.on('pageerror', e => errors.push(name + ': ' + e));
  await page.goto(GAME); await wait(500);
  await page.evaluate(n => { const el = document.getElementById('name'); el.value = n; el.dispatchEvent(new Event('input')); }, name);
  return page;
}
const host = await open('守衛'), mate = await open('劍士');
await host.click('#hostBtn'); await host.click('[data-char="guard"]');
let code = '';
for (let i = 0; i < 40 && !code; i++) { await wait(250); code = await host.evaluate(() => Net.peer && Net.peer.open ? Net.code : ''); }
check(!!code, '房主開房（房號 ' + code + '）');
await mate.type('#code', code); await mate.click('#joinBtn');
let n = 0;
for (let i = 0; i < 60 && n < 2; i++) { await wait(250); n = await host.evaluate(() => Lobby.list.length); }
check(n === 2, '隊友加入，大廳有 2 人');
await mate.click('[data-char="blade"]'); await mate.click('#go'); await wait(800);
check(await host.evaluate(() => !document.getElementById('go').disabled && Lobby.list.find(e => e.slot === 2).char === 'blade'), '隊友選劍士、準備好後房主可以出發');
await host.click('#go'); await wait(1200);
const st = await mate.evaluate(() => ({ screen: App.screen, chars: W.players.map(p => p.char), slot: Net.mySlot }));
check(st.screen === 'fight' && st.chars.join() === 'guard,blade' && st.slot === 2, '隊友進入遊戲：' + JSON.stringify(st));
// 工廠
check(await mate.evaluate(() => W.mode === 'factory' && FacUI.on), '開局兩邊都在工廠');
await mate.click('[data-pick="0"]'); await wait(600);
check(await host.evaluate(() => Fac.hands[2].length === 1 && Fac.left[2] === CFG.FAC.firstPicks - 1), '隊友選的板塊進了自己手上（房主那邊看到）');
await mate.evaluate(() => facDo({ k: 'toss', h: 0 })); await wait(500);
check(await host.evaluate(() => Fac.hands[2].length === 0), '隊友丟掉板塊');
// 跨邊界：房主（1P，左邊）在右邊界放綠★綠★，隊友（2P，右邊）在左邊界放綠★綠 → 同一塊綠色區塊 4 格，兩人都算；星星各算各的（房主 2★、隊友 1★）
await host.evaluate(() => { Fac.hands[1].push({ c: ['poison', 'poison'], s: [1, 1] }); Fac.hands[2].push({ c: ['poison', 'poison'], s: [1, 1] }); Fac.hands[1][Fac.hands[1].length - 1].s = [1, 0]; facOp(1, { k: 'place', h: Fac.hands[1].length - 1, i: 13, d: 0 }); });
await wait(500);
await mate.evaluate(() => facDo({ k: 'place', h: Fac.hands[2].length - 1, i: 10, d: 0 }));
await wait(700);
const md = await mate.evaluate(() => { const f = Fac.fx[2].poison, h = Fac.fx[1].poison; return { n: f.n, hn: h.n, stars: f.stars, hstars: h.stars, v: f.v, hv: h.v, both: Fac.regions[f.rid] && Fac.regions[f.rid].slots.size }; });
check(md.n === 4 && md.hn === 4 && md.stars === 2 && md.hstars === 1 && md.v === 1 && md.hv === 0 && md.both === 2, '跨邊界的綠色區塊：格數兩人都算 4，星星各算各的：' + JSON.stringify(md));
await mate.mouse.move(...(await mate.evaluate(() => { const g = FacUI.geo; return [g.xs[1] + 0.5 * g.cs, g.top + 2.5 * g.cs]; }))); await wait(200);
await mate.screenshot({ path: path.join(OUT, 'coop_工廠.png') });
await mate.click('#facGo'); await wait(400);
check(await host.evaluate(() => W.mode === 'factory' && Fac.ready[2]), '隊友按準備（還要等房主）');
await host.click('#facGo'); await wait(800);
check(await mate.evaluate(() => W.mode === 'fight' && !FacUI.on), '兩人都準備 → 出發');
// 房主：不要自動生怪，在隊友前面放一隻很硬的測試怪
await host.evaluate(() => { W.waveT = 999; W.started = false; W.enemies = []; });
await mate.evaluate(() => { const p = playerBySlot(2); p.x = 800; p.y = 600; });
await wait(400);
await host.evaluate(() => { const p = playerBySlot(1); p.x = 760; p.y = 600; const e = spawnEnemy('mite', 860, 600); e.hp = e.maxhp = 2000; e.spawnT = 0; e.id = 777; ENEMIES.mite.speed = 0; ENEMIES.mite.dmg = 0; });
await wait(600);
const toScreen = (pg, x, y) => pg.evaluate((x, y) => ({ x: (x - R.camX) * R.Z + R.w / 2, y: (y - R.camY) * R.Z + R.h / 2 }), x, y);
// 隊友（劍士）砍三下：第三下上易傷
let s = await toScreen(mate, 860, 600);
await mate.mouse.move(s.x, s.y); await mate.mouse.down(); await wait(1100); await mate.mouse.up(); await wait(400);
const e1 = await host.evaluate(() => { const e = enemyById(777); return { hp: Math.round(e.hp), vuln: e.vuln, vulnBy: e.vulnBy, poison: e.poison }; });
check(e1.hp < 2000, `隊友的刀在房主那邊打到怪（剩 ${e1.hp}）`);
check(e1.vulnBy === 2, `第三下重擊上了易傷（易傷 ${e1.vuln.toFixed(1)} 秒，誰上的：${e1.vulnBy}P）`);
check(e1.poison > 0, `隊友工廠的綠色區塊生效（中毒 ${e1.poison} 層）`);
// 房主（守衛）戰吼：隊友拿到力量
s = await toScreen(host, 860, 600); await host.mouse.move(s.x, s.y);
await host.mouse.down({ button: 'right' }); await host.mouse.up({ button: 'right' }); await wait(500);
const str = await mate.evaluate(() => playerBySlot(2).str);
check(str >= 2, `守衛戰吼 → 隊友那邊看到自己有力量 ${str}`);
// 房主再盾擊：吃到隊友上的易傷 → 隊友的「幫隊友多打」增加
// 重擊會把怪打退：照怪現在的位置站到牠旁邊
const ep = await host.evaluate(() => { const e = enemyById(777); e.vuln = 3; e.vulnBy = 2; const p = playerBySlot(1); p.x = e.x - 40; p.y = e.y; return { x: e.x, y: e.y }; });
await wait(100);
s = await toScreen(host, ep.x, ep.y); await host.mouse.move(s.x, s.y);
await host.mouse.down(); await wait(700); await host.mouse.up(); await wait(300);
const assist = await host.evaluate(() => Math.round(W.stats[2].assist));
check(assist > 0, `守衛打中劍士上過易傷的怪 → 劍士「幫隊友多打」${assist}`);
await mate.screenshot({ path: path.join(OUT, 'coop_隊友畫面.png') });
await host.screenshot({ path: path.join(OUT, 'coop_房主畫面.png') });
// 打完：生王、打死，兩邊都看到結算
await host.evaluate(() => { jumpToBoss(); });
await wait(800);
await host.evaluate(() => { W.boss.hp = 0; });
await wait(2800);
const endM = await mate.evaluate(() => ({ screen: App.screen, title: document.getElementById('resTitle').textContent, table: document.getElementById('resTable').textContent }));
check(endM.screen === 'result' && endM.title.includes('打倒'), '隊友看到結算：' + endM.title);
await mate.screenshot({ path: path.join(OUT, 'coop_結算.png') });
await host.click('#again'); await wait(800);
check(await mate.evaluate(() => App.screen) === 'lobby', '房主按再打一次，隊友回到大廳');
console.log(errors.length ? '頁面錯誤：\n' + errors.join('\n') : '沒有頁面錯誤');
console.log(fails.length ? `沒過 ${fails.length} 項` : '全部通過');
await browser.close();
process.exit(fails.length || errors.length ? 1 : 0);
