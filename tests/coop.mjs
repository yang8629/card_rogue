// 兩個 Chrome 分頁真的連線（PeerJS 公用伺服器，要有網路）：選角色、工廠（隊友組子機、兩邊同步）、開打、隊友出招打中、共用狀態互相加成、結算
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
check(await host.evaluate(() => Fac.hands[2].length === 1 && Fac.hands[2][0].k === 'body' && Fac.left[2] === CFG.FAC.firstPicks - 1), '隊友選的機體進了自己手上（房主那邊看到）');
await mate.evaluate(() => facDo({ k: 'toss', h: 0 })); await wait(500);
check(await host.evaluate(() => Fac.hands[2].length === 0), '隊友丟掉模組');
// 隊友選完剩下的獎勵，用滑鼠點手上的模組、再點組裝台：組出一台子機，房主那邊看到
await host.evaluate(() => { Fac.hands[2].push({ k: 'body', id: 'orbit', v: Fac.visits }); Fac.changed(); }); await wait(500);
while (await mate.evaluate(() => !!Fac.offers[2])) { await mate.click('[data-pick="0"]'); await wait(500); }
for (let i = 0; i < 3; i++) {
  await mate.evaluate(() => document.querySelector('[data-hand="0"]').click()); await wait(150);
  const c = await mate.evaluate(() => { const r = FacUI.geo.bays[0]; return { x: r.x + r.w / 2, y: r.y + 60 }; });
  await mate.mouse.click(c.x, c.y); await wait(500);
}
const built = await host.evaluate(() => ({ ok: (Fac.drones[2] || []).length === 1 && droneReady(Fac.drones[2][0]), text: Fac.drones[2] && Fac.drones[2][0] && droneText(Fac.drones[2][0]) }));
check(built.ok, '隊友組出一台子機，房主那邊看到：' + built.text);
check(await host.evaluate(() => FacUI.refresh() || document.getElementById('factory').innerHTML.includes('的子機')), '房主的工廠面板列出隊友的子機');
// 為了測得準：把隊友的子機換成「左鍵打中時 → 毒」
await host.evaluate(() => { Fac.drones[2][0].sens = [{ k: 'sens', id: 'hit', v: 0 }]; Fac.drones[2][0].pay = [{ k: 'pay', id: 'poison', v: 0 }, { k: 'pay', id: 'poison', v: 0 }]; Fac.changed(); });
await wait(400);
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
check(e1.poison > 0, `隊友的子機（左鍵打中時 → 毒）在房主那邊生效（中毒 ${e1.poison} 層）`);
const seen = await mate.evaluate(() => W.drones.filter(d => d.slot === 2).length);
check(seen === 1, `隊友畫面上看得到自己的子機（快照裡 ${seen} 台）`);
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
// 第 1 章的王：隊友按 Q 機關盡出 → 房主那邊記下來、王掉血
await host.evaluate(() => { jumpToBoss(); for (const p of W.players) { p.hp = p.maxhp; p.inv = 5; } });
await wait(1500);
await host.evaluate(() => { const m = playerBySlot(2); W.boss.x = m.x + 120; W.boss.y = m.y; W.boss.cd = 99; W.boss.m = null; });
await wait(400);
const bhp = await host.evaluate(() => W.boss.hp);
await mate.keyboard.press('q'); await wait(800);
const ao = await host.evaluate(() => ({ spent: !!W.spent[2], hp: W.boss.hp }));
const aoM = await mate.evaluate(() => !!W.spent[2]);
check(ao.spent && aoM && ao.hp < bhp, `隊友機關盡出：房主記下、隊友也看到用掉了（王 ${Math.round(bhp)}→${Math.round(ao.hp)}）`);
// 打倒蟲母 → 兩邊都進第 2 章的工廠（子機最多 3 台）
await host.evaluate(() => { W.boss.hp = 0; });
await wait(3500);
const ch2 = await mate.evaluate(() => ({ mode: W.mode, ch: Fac.ch, max: Fac.maxDrones(), ui: FacUI.on, parts: Fac.parts }));
check(ch2.mode === 'factory' && ch2.ch === 1 && ch2.max === 3 && ch2.ui && ch2.parts > 0, '打倒蟲母 → 隊友也進第 2 章工廠：' + JSON.stringify(ch2));
// 商店：隊友買東西，房主扣零件
await host.evaluate(() => { Fac.parts = 20; Fac.shop = makeShop(); Fac.changed(); });
await wait(600);
await mate.click('[data-buy="0"]'); await wait(700);
const buy = await host.evaluate(() => ({ parts: Fac.parts, hand: Fac.hands[2].length, sold: !Fac.shop[0] }));
check(buy.parts < 20 && buy.sold && buy.hand >= 1, '隊友在商店買模組：' + JSON.stringify(buy));
// 最後的王（鑽地巨蟲）：打死，兩邊都看到結算
await host.evaluate(() => { jumpToBoss(); });
await wait(1000);
const k2 = await mate.evaluate(() => W.boss && W.boss.kind);
check(k2 === 'worm', '隊友看到第 2 章的王：' + k2);
await host.evaluate(() => { W.boss.hp = 0; });
await wait(2800);
const endM = await mate.evaluate(() => ({ screen: App.screen, title: document.getElementById('resTitle').textContent, table: document.getElementById('resTable').textContent }));
check(endM.screen === 'result' && endM.title.includes('通關'), '隊友看到結算：' + endM.title);
await mate.screenshot({ path: path.join(OUT, 'coop_結算.png') });
await host.click('#again'); await wait(800);
check(await mate.evaluate(() => App.screen) === 'lobby', '房主按再打一次，隊友回到大廳');
console.log(errors.length ? '頁面錯誤：\n' + errors.join('\n') : '沒有頁面錯誤');
console.log(fails.length ? `沒過 ${fails.length} 項` : '全部通過');
await browser.close();
process.exit(fails.length || errors.length ? 1 : 0);
