// 三個 Chrome 分頁真的連線（PeerJS 公用伺服器，要有網路）：3 人開局、房主走門三人一起過去、兩個隊友都打得到怪、
//   寶箱各開各的（一人選了不影響別人）、王的血量照人數、三層打完三邊都看到結算
//   node coop3.mjs
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { pickFirst, be, depart } from './first.mjs';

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
  page.on('pageerror', e => errors.push(name + ': ' + (e.stack || e)));
  await page.goto(GAME); await wait(500); await page.click('#title'); await wait(100);
  await page.evaluate(n => { const el = document.getElementById('name'); el.value = n; el.dispatchEvent(new Event('input')); }, name);
  return page;
}
const host = await open('祕術師'), m2 = await open('竊影者A'), m3 = await open('竊影者B');
const all = [host, m2, m3];
await host.click('#hostBtn'); await be(host, 'alch');
let code = '';
for (let i = 0; i < 40 && !code; i++) { await wait(250); code = await host.evaluate(() => Net.peer && Net.peer.open ? Net.code : ''); }
check(!!code, '房主開房（房號 ' + code + '）');
for (const pg of [m2, m3]) {
  await pg.type('#code', code); await pg.click('#joinBtn');
  for (let i = 0; i < 60; i++) { await wait(250); if (await pg.evaluate(() => Net.mySlot > 1 && !!Run.hut)) break; }
  await wait(500); await be(pg, 'blade'); await wait(600);
}
let n = 0;
for (let i = 0; i < 40 && n < 3; i++) { await wait(250); n = await host.evaluate(() => W.players.length); }
check(n === 3, '三人都在小屋');
{ await wait(500); const g = await Promise.all(all.map(pg => pg.evaluate(() => [1, 3, 5].map(x => (gradeLines(x).join().match(/\+(\d+)%/) || [])[1]).join()))); const want = await all[0].evaluate(() => [1, 3, 5].map(x => Math.round((CFG.META.grade.foe[2][x] - 1) * 100)).join()); check(g.every(x => x === want), '小屋寫的怪強幾成照三個人：' + g.join('｜')); }
await depart(host); await wait(1500); await pickFirst(host); await wait(300); for (const pg of [m2, m3]) await pickFirst(pg);
const st = await Promise.all(all.map(pg => pg.evaluate(() => ({ screen: App.screen, n: W.players.length, room: myRoom().kind, slot: Net.mySlot }))));
check(st.every(s => s.screen === 'fight' && s.n === 3 && s.room === 'start'), '三邊都在起點：' + JSON.stringify(st));

// 三個人各自走進同一個門（每個人只帶自己過去）
await wait(800);
const d1 = await host.evaluate(() => openDoors(myRoom()).find(d => Run.rooms[myRoom().doors[d]].kind === 'fight'));
for (const pg of all) await pg.evaluate(d => { const p = playerBySlot(Net.mySlot), dp = doorEnd(myRoom(), d); p.x = dp.x; p.y = dp.y; }, d1);
await wait(1500);
const rm = await Promise.all(all.map(pg => pg.evaluate(() => myRoom().kind + ':' + myRoom().id)));
check(rm.every(x => x === rm[0] && x.startsWith('fight')), '三人走進門 → 三邊都到戰鬥房：' + rm.join(','));

// 兩個隊友都打得到怪（隊友自己移到定點，房主在旁邊放一隻不會動的硬怪）
await host.evaluate(() => { { const r = fightRoom(); r.step = ROOM_FLOW[r.kind].indexOf('intro'); W.stepOn = true; W.stepT = -1e9; } W.enemies = []; W.pending = []; ENEMIES.mite.speed = 0; ENEMIES.mite.dmg = 0; for (const p of W.players) p.inv = 99; });
// 站在房間正中間（每種房型中間都沒有障礙物），一個一個輪流
for (const [pg, slot] of [[m2, 2], [m3, 3]]) {
  await pg.evaluate(() => { const c = roomMid(myRoom()); Object.assign(playerBySlot(Net.mySlot), { x: c.x - 30, y: c.y }); });
  await wait(400);
  await host.evaluate(slot => { W.enemies = []; const c = roomMid(fightRoom()), at = { x: c.x + 30, y: c.y }, e = spawnEnemy('mite', at.x, at.y); e.hp = e.maxhp = 3000; e.spawnT = 0; e.id = 700 + slot; }, slot);
  await wait(600);
  const sc = await pg.evaluate(() => { const c = roomMid(fightRoom()); return R.toScreen(c.x + 30, c.y); });
  await pg.mouse.move(sc.x, sc.y); await pg.mouse.down(); await wait(1100); await pg.mouse.up(); await wait(500);
  const hp = await host.evaluate(slot => { const e = enemyById(700 + slot); return e ? Math.round(e.hp) : -1; }, slot);
  check(hp >= 0 && hp < 3000, `${slot}P 在自己畫面翻牌出招，房主那邊的怪掉血（剩 ${hp}）`);
}
await host.evaluate(() => { for (const e of W.enemies) { e.hp = 0; e.dead = true; } W.pending = []; { const r = fightRoom(); if (r) { r.step = ROOM_FLOW[r.kind].indexOf('waves'); W.stepOn = true; } } });
await wait(800 + 1000 * 2.2);

// 寶箱：2P 開了選牌，3P 還沒開、自己的寶箱還在
await host.evaluate(() => { const r = Run.rooms.find(x => x.kind === 'chest'); for (const s of Run.order) Run.offers[s] = []; for (const q of W.players) enterRoom(q, r.id, null); });
await wait(900);
await m2.evaluate(() => { const p = playerBySlot(2), c = roomMid(myRoom()); p.x = c.x; p.y = c.y + 50; });
await wait(300);
await m2.keyboard.press('e'); await wait(700);
await m2.evaluate(() => document.querySelector('[data-pick="0,0"]').click()); await wait(700);
const ch = await m3.evaluate(() => ({ used2: !!myRoom().used[2], used3: !!myRoom().used[3], bag2: Run.rows[2].bag.length, offers3: Run.offers[3].length }));
check(ch.used2 && !ch.used3 && ch.bag2 === 1 && ch.offers3 === 0, '2P 開寶箱選了牌，3P 那邊看到 2P 備用區多一張、自己的寶箱還沒開：' + JSON.stringify(ch));
if (await m2.evaluate(() => RoomUI.on)) await m2.keyboard.press('Escape'); await wait(300);

// 牌組（Tab）：看得到隊友，但沒有送牌
await m2.keyboard.press('Tab'); await wait(400);
check(await m2.evaluate(() => document.querySelectorAll('.mate-card').length === 2 && !document.querySelector('[data-mode="give"],[data-give]')), '2P 的牌組畫面看得到兩個隊友、沒有送牌按鈕');
if (await m2.evaluate(() => RoomUI.on)) await m2.keyboard.press('Escape');

// 王的血量照人數；三層打完三邊都看到結算
await host.evaluate(() => { const r = Run.rooms.find(x => x.kind === 'boss'); for (const q of W.players) enterRoom(q, r.id, null); });
await wait(2200);
const bh = await m2.evaluate(() => ({ hp: W.boss && W.boss.maxhp, want: Math.round((BOSSES.mother.hp[2]) * CFG.WAVES.hp) }));
check(bh.hp === bh.want, '3 人時蟲母的血量：' + JSON.stringify(bh));
await host.evaluate(() => { W.boss.hp = 0; });
await wait(800);
// 跳洞的人要先把遺物選完（沒選踩洞會跳出選牌畫面）；2P、3P 沒選的跟著到下一層。王：遺物、強化
await host.evaluate(() => { for (let k = 0; k < 9 && Run.offers[1].length; k++) { runOp(1, { k: 'pick', n: 0, c: 0 }); } RoomUI.close(); Object.assign(playerBySlot(1), roomMid(myRoom())); });
await wait(3600);
const fl = await Promise.all(all.map(pg => pg.evaluate(() => Run.floor + ':' + myRoom().kind)));
check(fl.every(x => x === '1:start'), '房主跳進洞 → 三邊都到第 2 層：' + fl.join(','));
await host.evaluate(() => { const r = Run.rooms.find(x => x.kind === 'boss'); for (const q of W.players) enterRoom(q, r.id, null); });
await wait(2200);
await host.evaluate(() => { startFloor(2); const r = Run.rooms.find(x => x.kind === 'boss'); for (const q of W.players) enterRoom(q, r.id, null); });
await wait(2200);
await host.evaluate(() => { W.boss.hp = 0; });
await wait(3000);
const ends = await Promise.all(all.map(pg => pg.evaluate(() => App.screen + ':' + document.getElementById('resTitle').textContent)));
check(ends.every(x => x.startsWith('result:') && x.includes('通關')), '打倒墓王 → 三邊都看到結算：' + ends.join('／'));
await m3.screenshot({ path: path.join(OUT, 'coop3_結算.png') });
console.log(errors.length ? '頁面錯誤：\n' + errors.join('\n') : '沒有頁面錯誤');
console.log(fails.length ? `沒過 ${fails.length} 項` : '全部通過');
await browser.close();
process.exit(fails.length || errors.length ? 1 : 0);
