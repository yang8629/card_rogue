// 專屬大招，兩個 Chrome 分頁真的連線（要網路）：隊友按 R 打得到、格數兩邊一樣、房主插盾擋得住隊友的傷害、倒地的隊友被救起來能動
//   node ult_coop.mjs
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { pickFirst, be, depart } from './first.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), GAME = pathToFileURL(path.join(here, '..', 'index.html')).href;
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), fails = [], errors = [], check = (ok, what) => { console.log((ok ? '✓ ' : '✗ ') + what); if (!ok) fails.push(what); };
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
async function open(name) {
  const page = await (await browser.createBrowserContext()).newPage(); await page.setViewport({ width: 1280, height: 800 }); page.on('pageerror', e => errors.push(name + ': ' + (e.stack || e)));
  await page.goto(GAME); await wait(500); await page.click('#title'); await wait(100);
  await page.evaluate(n => { const el = document.getElementById('name'); el.value = n; el.dispatchEvent(new Event('input')); Save.d = Save.clean({ v: 1, xp: { guard: 200, great: 200 } }); Save.put(); }, name); return page;
}
// 單人（訓練場）：按 R 就能放；打中那一下整個世界停 0.12 秒，那時候按的衝刺停完才衝
{ const s = await open('單人'); await s.evaluate(() => { App.toHut(); Lobby.myChar = 'great'; App.startTrain(); }); await wait(400);
  const r = await s.evaluate(async () => { const p = playerBySlot(1), d = W.dummies[0]; Object.assign(p, { x: d.hx - 100, y: d.hy }); Input.ultQ = true; const L = []; let gap = 0, t0 = 0, dash = 0, was = 0;
    await new Promise(done => { const s0 = performance.now(), f = () => { const n = performance.now(), c = R.toScreen(d.x, d.y); Input.mx = c.x; Input.my = c.y; if (p.halt > 0 && !t0) { t0 = n; was = W.t; Input.keys.w = true; Input.dashQ = true; } if (t0 && !gap && W.t > was + 1 / 120) gap = n - t0; if (gap && p.dashT > 0) dash = 1; if (n - s0 < 2500) requestAnimationFrame(f); else done(); }; f(); }); Input.keys.w = false; return [Math.round(gap), dash, Math.round(W.train.dmg)]; });
  check(r[0] >= 85 && r[0] <= 220 && r[2] > 0, `單人（訓練場）：斷墓打中世界停 ${r[0]} 毫秒、傷害 ${r[2]}`); check(r[1] === 1, '停的時候按衝刺，停完照樣衝'); await s.close(); }
const host = await open('騎'), mate = await open('葬'); await host.click('#hostBtn'); await be(host, 'guard');
let code = ''; for (let i = 0; i < 40 && !code; i++) { await wait(250); code = await host.evaluate(() => Net.peer && Net.peer.open ? Net.code : ''); }
await mate.type('#code', code); await mate.click('#joinBtn'); for (let i = 0; i < 60; i++) { await wait(250); if (await mate.evaluate(() => Net.mySlot > 1 && !!Run.hut)) break; }
await wait(500); await be(mate, 'great'); await wait(600);
await depart(host); await wait(1500); await pickFirst(host); await wait(300); await pickFirst(mate); await wait(800);
check(await host.evaluate(() => metaOf(1).lv === 5 && metaOf(2).lv === 5), '兩個人都是 5 級');
const d = await host.evaluate(() => openDoors(myRoom()).find(d => Run.rooms[myRoom().doors[d]].kind === 'fight'));
for (const pg of [host, mate]) await pg.evaluate(d => { const p = playerBySlot(Net.mySlot), q = doorEnd(myRoom(), d); p.x = q.x; p.y = q.y; }, d); await wait(1500);
await host.evaluate(() => { const r = fightRoom(); r.step = ROOM_FLOW[r.kind].indexOf('intro'); W.stepOn = true; W.stepT = -1e9; W.enemies = []; W.pending = []; ENEMIES.mite.speed = 0; ENEMIES.mite.dmg = 0; const c = roomMid(r); window.F = Object.assign(spawnEnemy('mite', c.x + 90, c.y), { spawnT: 0, hp: 9000, maxhp: 9000, stun: 999, cd: 999 }); for (const p of W.players) p.inv = 0; });
for (const [pg, dx] of [[host, -70], [mate, -40]]) await pg.evaluate(dx => { const c = roomMid(myRoom()); Object.assign(playerBySlot(Net.mySlot), { x: c.x + dx, y: c.y }); }, dx);
// 隊友集滿、按 R
await host.evaluate(() => { Object.assign(playerBySlot(2), { ult: 6, ultX: 100 }); }); await wait(500); check(await mate.evaluate(() => playerBySlot(2).ult === 6 && !ultFull(playerBySlot(2))), '隊友那台看得到自己集了 6 格');
await host.evaluate(() => ultGain(playerBySlot(2), 'f1@1')); await wait(400); check(await mate.evaluate(() => ultFull(playerBySlot(2))) && await mate.evaluate(() => (playerBySlot(1).ult || 0) === 0), '第 7 格滿了');
const at = await mate.evaluate(() => { const c = R.toScreen ? R.toScreen(W.enemies[0].x, W.enemies[0].y) : null; return c ? [c.x, c.y] : null; });
if (at) await mate.mouse.move(at[0], at[1]); else await mate.mouse.move(1000, 400);
await wait(100); await mate.keyboard.press('r'); await wait(150); const mid = await mate.evaluate(() => { const p = playerBySlot(2); return [p.act && p.act.kind, p.dInv > 0]; }); check(mid[0] === 'ult' && mid[1], '隊友按 R：馬上舉劍、無敵 ' + mid);
await wait(1400); const lost = await host.evaluate(() => Math.round(F.maxhp - F.hp)); const cut = await host.evaluate(() => Math.round(100 * CHARS.great.ult.k)); check(lost === cut, '房主算到隊友的斷墓 ' + lost); check(await mate.evaluate(() => playerBySlot(2).ult === 0) && await host.evaluate(() => playerBySlot(2).ult === 0 && W.stats[2].ult.n === 1), '兩邊都歸零、只放一次');
// 房主插盾：隊友站在圈裡不受傷
await host.evaluate(() => { Object.assign(playerBySlot(1), { ult: CHARS.guard.ult.need, ultX: 100 }); }); await host.keyboard.press('r'); await wait(600);
const hp = await host.evaluate(() => { const q = playerBySlot(2), h = q.hp; q.inv = q.dInv = 0; hurtPlayer(q, 20, F); return [h, q.hp, playerBySlot(1).wall && playerBySlot(1).wall.n]; }); check(hp[0] === hp[1] && hp[2] === 1, '插盾：隊友站在圈裡不受傷 ' + hp);
check(await mate.evaluate(() => !!playerBySlot(1).wall), '隊友那台看得到盾還插著'); await wait(3200); check(await host.evaluate(() => Math.round(F.maxhp - F.hp)) === cut + 175 && await mate.evaluate(() => !playerBySlot(1).wall), '結束炸一圈 1.75 倍、盾收掉');
// 定格：多人不停任何人。隊友一直走，房主放大招（盾炸開＝定格那一刻）前後各走 0.6 秒，走的距離一樣；隊友那台的怪定住再補回
const walk = () => mate.evaluate(async () => { const p = playerBySlot(2), c = roomMid(myRoom()); Object.assign(p, { x: c.x - 40, y: c.y, dashT: 0 }); let n = 0, d = 0, held = 0; await new Promise(done => { const t0 = performance.now(), y0 = p.y; Input.keys.w = true; const f = () => { held = Math.max(held, UltFx.held.size); if (performance.now() - t0 < 600) requestAnimationFrame(f); else { Input.keys.w = false; d = y0 - p.y; n = performance.now() - t0; done(); } }; f(); }); return [d / n * 600, held]; });
let calm, hit; for (let n = 0; n < 3; n++) {   // 電腦忙的時候一次會差一點：最多量三次
  calm = await walk(); await host.evaluate(() => { Object.assign(F, { hp: 9000 }); const p = playerBySlot(1); p.wall = { t: 0.25, n: 0, X: 100 }; window.T0 = W.t; window.R0 = performance.now(); }); hit = await walk(); if (Math.abs(hit[0] / calm[0] - 1) < 0.06) break; await wait(800); }
const wt = await host.evaluate(() => (W.t - T0) / ((performance.now() - R0) / 1000)); check(Math.abs(hit[0] / calm[0] - 1) < 0.06 && calm[0] > 60, `放大招那一刻隊友走的距離一樣：平常 ${calm[0].toFixed(0)}、那一刻 ${hit[0].toFixed(0)}`);
check(calm[1] === 0 && hit[1] === 1, '隊友那台：被打中的怪畫面上定住一下 ' + hit[1]); check(wt > 0.94, '房主的世界沒有停：時間走 ' + wt.toFixed(2) + ' 倍'); await wait(300); check(await mate.evaluate(() => UltFx.held.size === 0), '定住的怪放開了');
// 復甦：倒地的隊友站起來、自己走得動
await host.evaluate(() => { const q = playerBySlot(2); q.down = true; q.hp = 0; playerBySlot(1).x = roomMid(myRoom()).x - 400; }); await wait(500); check(await mate.evaluate(() => playerBySlot(2).down), '隊友倒地');
await host.evaluate(() => { const p = playerBySlot(1); p.char = 'medic'; Object.assign(p, { ult: ultOf(p).need, ultX: 100 }); ultApply(p, { x: p.x, y: p.y }); }); await wait(1300);
const x0 = await mate.evaluate(() => playerBySlot(2).x); await mate.keyboard.down('a'); await wait(500); await mate.keyboard.up('a'); const up = await mate.evaluate(x0 => { const p = playerBySlot(2); return [p.down, Math.round(p.hp), Math.round(x0 - p.x)]; }, x0); check(!up[0] && up[1] > 50 && up[2] > 40, '救起來：一半血、走得動 ' + up);
check(!errors.length, '沒有頁面錯誤 ' + errors.slice(0, 3).join('｜')); await browser.close(); console.log(fails.length ? '沒過 ' + fails.length : '全部通過'); process.exit(fails.length ? 1 : 0);
