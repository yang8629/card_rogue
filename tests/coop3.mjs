// 三個 Chrome 分頁真的連線（PeerJS 公用伺服器，要有網路）：3 人開局、子機同步（隊友用右鍵時觸發別人的子機）、
//   事件全隊同步、三人都準備才出發、兩個隊友都打得到怪、王的血量照人數、兩章打完三邊都看到結算
//   node coop3.mjs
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
const host = await open('毒師'), m2 = await open('劍士'), m3 = await open('守衛');
const all = [host, m2, m3];
await host.click('#hostBtn'); await host.click('[data-char="alch"]');
let code = '';
for (let i = 0; i < 40 && !code; i++) { await wait(250); code = await host.evaluate(() => Net.peer && Net.peer.open ? Net.code : ''); }
check(!!code, '房主開房（房號 ' + code + '）');
for (const [pg, ch] of [[m2, 'blade'], [m3, 'guard']]) {
  await pg.type('#code', code); await pg.click('#joinBtn');
  for (let i = 0; i < 60; i++) { await wait(250); if (await pg.evaluate(() => Net.mySlot > 1 && document.querySelector('[data-char]') != null)) break; }
  await wait(500); await pg.click(`[data-char="${ch}"]`); await pg.click('#go'); await wait(600);
}
let n = 0;
for (let i = 0; i < 40 && n < 3; i++) { await wait(250); n = await host.evaluate(() => Lobby.list.filter(e => e.ready || e.slot === 1).length); }
check(n === 3, '三人都在大廳、準備好');
await host.click('#go'); await wait(1500);
const st = await Promise.all(all.map(pg => pg.evaluate(() => ({ screen: App.screen, n: W.players.length, mode: W.mode, slot: Net.mySlot }))));
check(st.every(s => s.screen === 'fight' && s.n === 3 && s.mode === 'factory'), '三邊都進工廠：' + JSON.stringify(st));

// 子機同步：3P 用自己的畫面組一台「隊友用右鍵時 → 毒」的子機，三邊都看到
await host.evaluate(() => { Fac.hands[3].push({ k: 'body', id: 'orbit', v: Fac.visits }, { k: 'sens', id: 'ally', v: Fac.visits }, { k: 'pay', id: 'poison', v: Fac.visits }, { k: 'pay', id: 'poison', v: Fac.visits }); Fac.changed(); });
await wait(600);
const hn = await m3.evaluate(() => Fac.hands[3].length);
for (let i = 0; i < 4; i++) { await m3.evaluate(n => facDo({ k: 'install', h: n, d: 0 }), hn - 4); await wait(400); }
const dr = await Promise.all(all.map(pg => pg.evaluate(() => (Fac.drones[3] || []).map(droneText).join('｜'))));
check(dr.every(x => x && x === dr[0] && x.includes('隊友用右鍵時')), '3P 組的子機三邊都看到：' + dr[0]);
await m3.screenshot({ path: path.join(OUT, 'coop3_工廠.png') });

// 事件：3P 選，三邊都看到
await host.evaluate(() => { Fac.event = { id: 'chip', done: -1 }; Fac.changed(); });
await wait(600);
await m3.click('[data-ev="1"]'); await wait(800);
const ev = await Promise.all(all.map(pg => pg.evaluate(() => Fac.event && Fac.event.done)));
check(ev.every(x => x === 1), '3P 選了事件，三邊都看到：' + ev.join(','));
const parts = await host.evaluate(() => Fac.parts);
check(parts >= 6, '事件的零件加上去了：' + parts);

// 三人都準備才出發
await host.evaluate(() => { for (const s of Fac.order) { Fac.hands[s] = []; Fac.offers[s] = null; Fac.left[s] = 0; } Fac.changed(); });
await wait(500);
for (const pg of [m2, m3]) await pg.evaluate(() => document.getElementById('facGo').click()); await wait(800);
check(await host.evaluate(() => W.mode === 'factory'), '兩個隊友準備好、房主還沒：還在工廠');
await host.evaluate(() => document.getElementById('facGo').click()); await wait(1000);
check((await Promise.all(all.map(pg => pg.evaluate(() => W.mode)))).every(m => m === 'fight'), '三人都準備 → 三邊都出發');

// 兩個隊友都打得到怪（mate 自己移到定點，房主在旁邊放一隻不會動的硬怪）
await host.evaluate(() => { W.waveT = 999; W.started = false; W.enemies = []; W.pending = []; ENEMIES.mite.speed = 0; ENEMIES.mite.dmg = 0; for (const p of W.players) p.inv = 99; });
const toScreen = (pg, x, y) => pg.evaluate((x, y) => ({ x: (x - R.camX) * R.Z + R.w / 2, y: (y - R.camY) * R.Z + R.h / 2 }), x, y);
for (const [pg, slot, y] of [[m2, 2, 400], [m3, 3, 800]]) {
  await pg.evaluate(y => { const p = playerBySlot(Net.mySlot); p.x = 800; p.y = y; }, y);
  await wait(400);
  await host.evaluate((slot, y) => { const e = spawnEnemy('mite', 860, y); e.hp = e.maxhp = 3000; e.spawnT = 0; e.id = 700 + slot; }, slot, y);
  await wait(600);
  const sc = await toScreen(pg, 860, y);
  await pg.mouse.move(sc.x, sc.y); await pg.mouse.down(); await wait(1100); await pg.mouse.up(); await wait(500);
  const hp = await host.evaluate(slot => { const e = enemyById(700 + slot); return e ? Math.round(e.hp) : -1; }, slot);
  check(hp >= 0 && hp < 3000, `${slot}P 在自己畫面出招，房主那邊的怪掉血（剩 ${hp}）`);
}
// 3P 的「隊友用右鍵時」子機：2P 出右鍵 → 3P 的子機放毒
await m3.evaluate(() => { const p = playerBySlot(3); p.x = 820; p.y = 440; });
await host.evaluate(() => { const e = enemyById(702); e.poison = 0; e.x = 860; e.y = 400; });
await wait(500);
{ const sc = await toScreen(m2, 860, 400); await m2.mouse.move(sc.x, sc.y); await m2.mouse.down({ button: 'right' }); await m2.mouse.up({ button: 'right' }); await wait(900); }
const allyPo = await host.evaluate(() => enemyById(702).poison);
check(allyPo > 0, `2P 出右鍵 → 3P 的子機出手（怪中毒 ${allyPo} 層）`);
await host.evaluate(() => { W.enemies = []; });

// 王的血量照人數；兩章打完三邊都看到結算
await host.evaluate(() => { jumpToBoss(); });
await wait(1500);
const bh = await m2.evaluate(() => ({ hp: W.boss && W.boss.maxhp, want: BOSSES.mother.hpBase + BOSSES.mother.hpPer * 3 }));
check(bh.hp === bh.want, '3 人時蟲母的血量：' + JSON.stringify(bh));
await host.evaluate(() => { W.boss.hp = 0; });
await wait(3500);
const c2 = await Promise.all(all.map(pg => pg.evaluate(() => W.mode + ':' + Fac.ch)));
check(c2.every(x => x === 'factory:1'), '打倒蟲母 → 三邊都進第 2 章工廠：' + c2.join(','));
await host.evaluate(() => { jumpToBoss(); });
await wait(1500);
await host.evaluate(() => { W.boss.hp = 0; });
await wait(3000);
const ends = await Promise.all(all.map(pg => pg.evaluate(() => App.screen + ':' + document.getElementById('resTitle').textContent)));
check(ends.every(x => x.startsWith('result:') && x.includes('通關')), '打倒鑽地巨蟲 → 三邊都看到結算：' + ends.join('／'));
await m3.screenshot({ path: path.join(OUT, 'coop3_結算.png') });
console.log(errors.length ? '頁面錯誤：\n' + errors.join('\n') : '沒有頁面錯誤');
console.log(fails.length ? `沒過 ${fails.length} 項` : '全部通過');
await browser.close();
process.exit(fails.length || errors.length ? 1 : 0);
