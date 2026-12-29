// 地窖：兩個 Chrome 分頁真的連線（要網路）。進度各自存、房間照任一人、賭桌各玩各的而且中不中房主算、祭壇燒完關掉面板還能選、招魂鈴和小蟲兩邊都看得到
//   node cellar_coop.mjs；截圖 tests/out/cellar_*.png
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { pickFirst, be, depart } from './first.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), GAME = pathToFileURL(path.join(here, '..', 'index.html')).href;
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), fails = [], errors = [], check = (ok, what) => { console.log((ok ? '✓ ' : '✗ ') + what); if (!ok) fails.push(what); };
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
async function open(name, save) {
  const page = await (await browser.createBrowserContext()).newPage(); await page.setViewport({ width: 1280, height: 800 }); page.on('pageerror', e => errors.push(name + ': ' + (e.stack || e)));
  await page.goto(GAME); await wait(500); await page.click('#title'); await wait(100);
  await page.evaluate((n, s) => { const el = document.getElementById('name'); el.value = n; el.dispatchEvent(new Event('input')); Save.d = Save.clean(Object.assign({ v: 1, tb: 2, ck: 1 }, s)); Save.put(); }, name, save); return page;
}
const shot = (pg, n) => pg.screenshot({ path: path.join(here, 'out', `cellar_${n}.png`) }), saved = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('deckstrike.save')));
const host = await open('竊', { task: { quick: 2 } }), mate = await open('祕', { task: { quick: 9 }, buy: ['table'], souls: 150 }); await host.click('#hostBtn'); await be(host, 'blade');
let code = ''; for (let i = 0; i < 40 && !code; i++) { await wait(250); code = await host.evaluate(() => Net.peer && Net.peer.open ? Net.code : ''); }
await mate.type('#code', code); await mate.click('#joinBtn'); for (let i = 0; i < 60; i++) { await wait(250); if (await mate.evaluate(() => Net.mySlot > 1 && !!Run.hut)) break; }
await wait(500); await be(mate, 'alch'); await wait(600); await depart(host); await wait(1500); await pickFirst(host); await wait(300); await pickFirst(mate); await wait(800);
for (const [pg, n] of [[host, '房主'], [mate, '隊友']]) check(await pg.evaluate(() => openedAny('table') && !openedAny('altar') && !opened(1, 'table') && opened(2, 'table')), n + '那台：只有隊友掀開賭桌，整隊都算、祭壇沒有');
// ---------- 進度 ----------
const N0 = await host.evaluate(() => TASKS.quick.need);
await host.evaluate(n => taskAdd('quick', n), Math.max(1, N0 - 9)); await wait(700); const a1 = await saved(host), a2 = await saved(mate);
check(a1.task.quick === Math.min(N0, 2 + Math.max(1, N0 - 9)) && a2.task.quick === N0, `任務：全隊一起算、各自接著存（要 ${N0} 次：房主 2 → ${a1.task.quick}、隊友 9 → ${a2.task.quick}）`);
for (const [pg, n] of [[host, '房主'], [mate, '隊友']]) check(await pg.evaluate(() => opened(2, 'quick') && !opened(1, 'quick')), n + '那台：隊友這局就抽得到，房主還沒');
// ---------- 賭桌 ----------
const roomAs = async (kind, dx = 0) => { await host.evaluate(k => { const r = Run.rooms[playerBySlot(1).room]; Object.assign(r, { kind: k, used: {}, bets: {}, step: 99 }); if (k === 'table') r.shape = 'hall'; terrainReset(); Run.offers = { 1: [], 2: [] }; Run.gold = { 1: 100, 2: 100 }; Run.changed(); }, kind); await wait(500);
  await mate.evaluate(() => terrainReset()); };
const at = (pg, f, ...a) => pg.evaluate(f, ...a);
await roomAs('table'); const stand = (pg, dx = 0) => pg.evaluate(dx => { const r = myRoom(), v = tblSpot(r, Net.mySlot); Object.assign(playerBySlot(Net.mySlot), { x: v.x + dx, y: v.y + 44 }); }, dx);
await stand(host, -40); await stand(mate, 40); await wait(500); await shot(mate, '賭桌_還沒押'); const hp0 = await host.evaluate(() => playerBySlot(2).hp);
await host.keyboard.press('e'); await mate.keyboard.press('e'); await wait(600); await shot(mate, '賭桌_看寶石');
{ const s = pg => pg.evaluate(() => JSON.stringify([1, 2].map(i => { const b = myRoom().bets[i]; return b && [b.bet, b.gem, b.seq]; }))), h = await s(host), m = await s(mate), v = await host.evaluate(() => [Run.gold[1], Run.gold[2], playerBySlot(2).hp / playerBySlot(2).maxhp]); check(h === m && /gold/.test(h) && /blood/.test(h) && v[0] === 70 && v[1] === 100 && Math.abs(v[2] - 0.8) < 0.02, `賭桌：房主押金幣、隊友押血，兩邊看到一樣（${v}，原本 ${hp0}）`); }
await mate.evaluate(() => { const b = myRoom().bets[2]; b.gem = (b.gem + 1) % 3; }); // 隊友那台自己改，不算數
await wait(3800); const right = await host.evaluate(() => tblEnd(myRoom().bets[2])), wrong = await host.evaluate(() => (tblEnd(myRoom().bets[1]) + 1) % 3);
await at(mate, i => { const r = myRoom(), v = tblSpot(r, 2); Object.assign(playerBySlot(2), { x: v.x + (i - 1) * TBL.side / CFG.VIEW.worldPx, y: v.y + 44 }); }, right); await at(host, i => { const r = myRoom(), v = tblSpot(r, 1); Object.assign(playerBySlot(1), { x: v.x + (i - 1) * TBL.side / CFG.VIEW.worldPx, y: v.y + 44 }); }, wrong); await wait(400);
await mate.keyboard.press('e'); await host.keyboard.press('e'); await wait(500); await shot(mate, '賭桌_猜中'); await wait(1600); await shot(mate, '賭桌_三選一');
check(await mate.evaluate(() => RoomUI.on && Run.offers[2].length === 1 && Run.offers[2][0].k === 'relic' && !Run.offers[1].length), '賭桌：隊友猜中，三選一自己跳出來；房主猜錯沒有'); check(await host.evaluate(() => !RoomUI.on), '賭桌：房主那邊沒有跳面板');
await mate.keyboard.press('1'); await wait(500); check(await host.evaluate(() => !Run.offers[2].length && Run.relics[2].length === 1), '賭桌：隊友選了遺物，房主那邊拿到');
// ---------- 祭壇 ----------
await roomAs('altar'); for (const pg of [host, mate]) await pg.evaluate(() => { const L = CHARS.alch.pool.filter(k => CARD_COL[k]).slice(0, 4); Run.rows[2].left = L.map((id, i) => ({ u: 9000 + i, id, tr: CARDS[id].tr })); Run.rows[2].bag = []; syncDeck(2); const c = roomMid(myRoom()); Object.assign(playerBySlot(Net.mySlot), { x: c.x + (Net.mySlot === 1 ? -120 : 0), y: c.y + 62 }); }); await wait(500);
await mate.keyboard.press('e'); await wait(400); await mate.evaluate(() => { document.querySelector('#panel .bc.m[data-bu], #panel .finrow .bc.m, #panel .brow[data-zone="left"] .bc.m').click(); }); await wait(200); await shot(mate, '祭壇_挑一張');
const col = await mate.evaluate(() => { const u = AltarUI.u, c = Run.rows[2].left.find(c => c.u === u); return c && CARD_COL[c.id]; }); await mate.click('#panel [data-altar]'); await wait(350); await shot(host, '祭壇_燒_房主看'); await wait(1500);
check(col && await mate.evaluate(col => { const o = Run.offers[2][0]; return RoomUI.on && o && o.altar && o.list.length === 3 && o.bo.length === 3 && o.list.every(c => CARD_COL[c.id] !== col) && Run.rows[2].left.length === 3; }, col), '祭壇：隊友燒一張，另外兩色的三選一自己跳出來'); await shot(mate, '祭壇_三選一');
await mate.keyboard.press('Escape'); await wait(300); check(await mate.evaluate(() => Run.offers[2].length === 1 && owesPick(2)) && await host.evaluate(() => owesPick(2)), '祭壇：關掉面板還欠著、走不了');
// 隊友那台的狀態全部清掉、靠房主的整包拿回來（跟斷線重收一樣）
await mate.evaluate(() => { Run.offers = { 1: [], 2: [] }; Run.late = []; }); await host.evaluate(() => Run.changed()); await wait(500); await mate.keyboard.press('e'); await wait(400); await mate.keyboard.press('2'); await wait(600);
check(await host.evaluate(() => !owesPick(2) && Run.rows[2].left.length === 5 && Run.rows[2].left[4].k === 'b'), '祭壇：狀態重收之後還選得到，牌和強化排進左鍵排');
// ---------- 小蟲、招魂鈴 ----------
await roomAs('chest'); await host.evaluate(() => { const r = Run.rooms[playerBySlot(1).room]; r.kind = 'fight'; r.step = ROOM_FLOW.fight.indexOf('intro'); Object.assign(W, { room: r.id, stepOn: true, stepT: -1e9, pending: [], enemies: [] }); Run.relics[2] = ['egg', 'bell']; Run.changed(); ENEMIES.mite.dmg = 0; const c = roomMid(r); W.enemies.push(Object.assign(spawnEnemy('mite', c.x + 200, c.y), { spawnT: 0, hp: 9000, maxhp: 9000, stun: 999 }));
  for (let i = 0; i < 8; i++) { const e = spawnEnemy('mite', c.x + 60, c.y - 40); Object.assign(e, { spawnT: 0, hp: 1 }); if (!W.enemies.includes(e)) W.enemies.push(e); hitEnemy(e, 5, 2); } }); await wait(900); await shot(host, '小蟲_房主看'); await shot(mate, '小蟲_隊友看');
check(await host.evaluate(() => W.grubs.length === 1) && await mate.evaluate(() => (W.grubs || []).length === 1), '蟲卵：隊友打死 8 隻孵一隻，兩邊都看得到');
await host.evaluate(() => { const o = W.onFx; window.SEEN = 0; W.onFx = e => { if (e.k === 'soulbell') SEEN++; return o && o(e); }; const p = playerBySlot(2); p.inv = p.dInv = 0; hurtPlayer(p, 9999, null); }); await wait(250); await shot(host, '招魂鈴_房主看'); await wait(400);
check(await host.evaluate(() => SEEN === 1 && !playerBySlot(2).down && playerBySlot(2).hp >= 1) && await mate.evaluate(() => !playerBySlot(2).down && playerBySlot(2).hp > 0 && playerBySlot(2).hp < 5), '招魂鈴：隊友留 1 血，兩邊都沒倒地');
// ---------- 結束 ----------
await host.evaluate(() => endFight(false)); await wait(2500); const e1 = await saved(host), e2 = await saved(mate);
check(e1.multi === 1 && e2.multi === 1 && e1.task.quick === a1.task.quick && e2.task.quick === a2.task.quick && e2.buy.includes('table') && !e1.buy.length, '打完：各自的進度都在，隊友花魂掀的沒有跑到房主那邊'); await shot(mate, '結算');
check(!errors.length, '沒有頁面錯誤 ' + errors.slice(0, 3).join('｜')); await browser.close(); console.log(fails.length ? '沒過 ' + fails.length : '全部通過'); process.exit(fails.length ? 1 : 0);
