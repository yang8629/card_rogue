// 有代價的遺物，兩個 Chrome 分頁真的連線（要網路）：隊友（2 號）帶著打，房主那台看到的變強變弱、血飛回來跟隊友自己看到的一樣；鎖住的水瓶、蒙眼布、骰子（一般和窄視窗）
//   node price_coop.mjs　→ tests/out/price_*.png
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { pickFirst, be, depart } from './first.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), GAME = pathToFileURL(path.join(here, '..', 'index.html')).href, OUT = n => path.join(here, 'out', `price_${n}.png`);
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), fails = [], errors = [], J = JSON.stringify, check = (ok, what) => { console.log((ok ? '✓ ' : '✗ ') + what); if (!ok) fails.push(what); };
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
async function open(name) {
  const page = await (await browser.createBrowserContext()).newPage(); await page.setViewport({ width: 1280, height: 800 }); page.on('pageerror', e => errors.push(name + ': ' + (e.stack || e)));
  await page.goto(GAME); await wait(500); await page.click('#title'); await wait(100);
  await page.evaluate(n => { for (const h of HINTS) Hint.seen.add(h.id); const el = document.getElementById('name'); el.value = n; el.dispatchEvent(new Event('input')); }, name); return page;
}
const host = await open('房主'), mate = await open('隊友'), both = [host, mate]; await host.click('#hostBtn'); await be(host, 'guard');
let code = ''; for (let i = 0; i < 40 && !code; i++) { await wait(250); code = await host.evaluate(() => Net.peer && Net.peer.open ? Net.code : ''); }
await mate.type('#code', code); await mate.click('#joinBtn'); for (let i = 0; i < 60; i++) { await wait(250); if (await mate.evaluate(() => Net.mySlot > 1 && !!Run.hut)) break; }
await wait(500); await be(mate, 'great'); await wait(600); await depart(host); await wait(1500); await pickFirst(host); await wait(300); await pickFirst(mate); await wait(800);
await host.evaluate(() => { const r = Run.rooms.find(x => x.kind === 'fight'); terrain().obs[r.id] = []; for (const p of W.players) enterRoom(p, r.id, null); r.step = ROOM_FLOW.fight.indexOf('intro'); Object.assign(W, { stepOn: true, stepT: -1e9, pending: [], enemies: [] }); Run.changed(); }); await wait(900);
const relic = async L => { await host.evaluate(L => { Run.relics[2] = L; for (const p of W.players) { p.inv = 999; p.candC = null; } Run.changed(); }, L); await wait(350); };
// 人、怪放好；怪是 777，不會死、不會動
const C = await host.evaluate(() => { const c = roomMid(fightRoom()); return [c.x, c.y]; });
const place = async () => { await host.evaluate(([x, y]) => { Object.assign(playerBySlot(1), { x: x - 190, y: y - 40 }); W.enemies = []; const e = spawnEnemy('mite', x + 60, y); Object.assign(e, { id: 777, hp: 1e6, maxhp: 1e6, spawnT: 0, stun: 999 }); }, C); await mate.evaluate(([x, y]) => Object.assign(playerBySlot(2), { x, y }), C); await wait(450); };
await place();
// 兩邊都記：誰的收尾、哪一色、變強變弱；落地後 0.13 秒拍那一塊
await Promise.all(both.map(pg => pg.evaluate(() => { window.LOG = []; window.PIC = {}; const add = PriceFx.add, land = PriceFx.land, grab = k => { const s = R.toScreen(playerBySlot(2).x + 30, playerBySlot(2).y), cv = document.getElementById('cv'), z = cv.width / R.w, q = document.createElement('canvas'); q.width = 420; q.height = 300; q.getContext('2d').drawImage(cv, (s.x - 210) * z, (s.y - 160) * z, 420 * z, 300 * z, 0, 0, 420, 300); PIC[k] = q.toDataURL(); }; window.grab = grab;
  PriceFx.add = function (ev) { add.call(this, ev); const m = ev.k === 'act' && !/\.[pq]/.test(ev.key) && /^f(\d+)@(\d+)/.exec(String(ev.key)); if (m && ev.s === 2 && !(LOG.length && LOG[LOG.length - 1][0] === m[2])) LOG.push([m[2], finSpot(2, +m[1]).run.c, this.now[2]]); };
  PriceFx.land = function (v, r, cd, s) { land.call(this, v, r, cd, s); if (cd) setTimeout(() => grab(cd > 0 ? '變強' : '變弱'), 130); }; })));
const save = async (pg, who, k) => { const u = await pg.evaluate(k => PIC[k], k); if (u) fs.writeFileSync(OUT(`${k}_${who}`), Buffer.from(u.split(',')[1], 'base64')); return !!u; };
// ---------- 雙色燭：紅紅藍藍藍紅紅＝第一個平常、藍變強、紅變強；之後只排紅＝變弱 ----------
await relic(['candle']);
const row = async (...cs) => { await host.evaluate(cs => { const P = CHARS.great.pool; Run.rows[2].left = cs.flatMap(c => P.filter(i => CARD_COL[i] === c && !CARDS[i].mode).slice(0, 2)).map(makeCard); syncDeck(2); Run.changed(); }, cs); await wait(350); };
const hitting = async sec => { await mate.bringToFront(); const s = await mate.evaluate(() => { const e = enemyById(777), v = viewPos(e), q = R.toScreen(v.x, v.y); return [q.x, q.y]; }); await mate.mouse.move(...s); await mate.mouse.down(); for (let t = 0; t < sec; t += 0.2) { await host.evaluate(([x, y]) => { const e = enemyById(777); if (e) Object.assign(e, { x: x + 60, y, kx: 0, ky: 0, stun: 999 }); }, C); await mate.evaluate(([x, y]) => { const p = playerBySlot(2); if (!p.act || p.act.kind === 'card') Object.assign(p, { x, y }); }, C); await wait(200); } await mate.mouse.up(); await wait(900); };
await row('R', 'B'); await hitting(7); await row('R'); await hitting(5);
{ const [a, b] = await Promise.all(both.map(pg => pg.evaluate(() => LOG))), want = b.map((x, i) => (i ? (b[i - 1][1] === x[1] ? -1 : 1) : 0)), k = await host.evaluate(() => Object.entries(playerBySlot(2).finH || {}).map(([id, h]) => [id, h.cand])), K = await host.evaluate(() => CFG.RELIC.candle);
  check(b.length > 3 && b.some(x => x[2] > 0) && b.some(x => x[2] < 0) && J(b.map(x => x[2])) === J(want), '雙色燭：隊友自己看到的變強變弱照順序 ' + b.map(x => x[1] + x[2]).join(' ')); check(J(a) === J(b), '雙色燭：房主看到的一樣 ' + a.map(x => x[1] + x[2]).join(' '));
  check(k.length && k.every(([id, c]) => { const x = b.find(q => q[0] === id); return !x || c === (x[2] > 0 ? K.diff : x[2] < 0 ? K.same : 1); }), '雙色燭：畫面寫的跟房主真的乘的一樣 ' + J(k)); }
for (const [pg, who] of [[host, '房主看'], [mate, '隊友自己']]) for (const k of ['變強', '變弱']) check(await save(pg, who, k), `雙色燭：拍到${k}（${who}）`);
// ---------- 嗜血杯：隊友打死一隻，兩邊都看到血飛回去；按 Q 不會喝 ----------
await relic(['cup']); await host.evaluate(([x, y]) => { playerBySlot(2).hp = 40; const e = spawnEnemy('mite', x + 150, y - 20); Object.assign(e, { id: 778, hp: 1, spawnT: 0, stun: 999 }); }, C); await wait(400);
await Promise.all(both.map(pg => pg.evaluate(() => { const f = PriceFx.add; window.SIPS = 0; PriceFx.add = function (ev) { f.call(this, ev); if (ev.k === 'cupsip') { SIPS++; setTimeout(() => grab('血飛回來'), 240); } }; })));
await host.evaluate(() => hitEnemy(enemyById(778), 50, 2)); await wait(900);
{ const s = await Promise.all(both.map(pg => pg.evaluate(() => [SIPS, Math.round(playerBySlot(2).hp)]))); check(s.every(x => x[0] === 1 && x[1] === 42), '嗜血杯：打死一隻，兩邊都演一次、回 2 血 ' + J(s)); } await save(host, '房主看', '血飛回來'); await save(mate, '隊友自己', '血飛回來');
{ const n0 = await host.evaluate(() => Run.potions[2]); await mate.bringToFront(); await mate.keyboard.press('q'); await wait(120); const tug = await mate.evaluate(() => PriceFx.tug); await mate.screenshot({ path: OUT('水瓶_隊友自己'), clip: { x: 560, y: 640, width: 420, height: 160 } }); await wait(400); const n = await host.evaluate(() => [Run.potions[2], Math.round(playerBySlot(2).hp)]); check(tug > 0 && n[0] === n0 && n[1] === 42, '嗜血杯：隊友按 Q 只有鎖抖一下，瓶子和血不變 ' + J([tug, n0, n])); }
// ---------- 蒙眼布：只有拿的人看不到 ----------
await relic(['blind']); await wait(300); await mate.screenshot({ path: OUT('蒙眼布_隊友自己') }); await host.screenshot({ path: OUT('蒙眼布_房主看') });
check((await Promise.all(both.map(pg => pg.evaluate(() => hasRelic(Net.mySlot, 'blind'))))).join() === 'false,true', '蒙眼布：只有隊友的畫面蒙住');
// ---------- 骰子：隊友那台跳出來，空白鍵收下；窄視窗不能超出左半邊 ----------
await relic(['dice']); await host.evaluate(() => { const r = fightRoom(); W.enemies = []; r.cleared = true; r.step = ROOM_FLOW.fight.length; W.stepOn = false; for (const p of W.players) enterRoom(p, Run.rooms.find(x => x.kind === 'start').id, null); Run.changed(); }); await wait(900);
for (const [w, h] of [[1280, 800], [1200, 800], [1024, 768]]) for (const k of ['card', 'boost']) {
  await mate.setViewport({ width: w, height: h }); await host.evaluate(k => { Run.offers[2] = []; (k === 'card' ? addCardOffer : addBoostOffer)(2); Run.changed(); }, k); await wait(400); await mate.evaluate(() => { if (!RoomUI.on) RoomUI.open(null); }); await wait(1300);
  const q = await mate.evaluate(() => { const L = [...document.querySelectorAll('#panel .dpick, #panel .dtake, #panel .die')].map(e => e.getBoundingClientRect()), T = document.querySelector('#panel .hand-title').getBoundingClientRect(), D = [...document.querySelectorAll('#panel .dpick')].map(e => e.getBoundingClientRect()); return { n: D.length, l: Math.round(Math.min(...L.map(r => r.left))), r: Math.round(Math.max(...L.map(r => r.right))), b: Math.round(Math.max(...L.map(r => r.bottom))), t: Math.round(Math.min(...L.map(r => r.top))), side: Math.round(T.left), gap: Math.round(D[1].left - D[0].right), rr: !!document.querySelector('#panel [data-rr]') }; });
  await mate.screenshot({ path: OUT(`骰子_${k}_${w}`) }); check(q.n === 2 && q.l >= 0 && q.r <= q.side && q.b <= h && q.t >= 0 && q.gap > 0 && !q.rr, `骰子 ${k} ${w}×${h}：兩張都在左半邊、沒超出 ` + J(q));
  const n0 = await host.evaluate(() => Run.rows[2].bag.length); await mate.bringToFront(); await mate.keyboard.press(' '); await wait(500); const n = await host.evaluate(() => [Run.rows[2].bag.length, Run.offers[2].length]); check(n[0] === n0 + 2 && !n[1], `骰子 ${k}：隊友按空白鍵，房主那邊多兩張 ${n0} → ${n[0]}`);
}
check(!errors.length, '沒有頁面錯誤 ' + errors.slice(0, 3).join('｜').slice(0, 600)); await browser.close(); console.log(fails.length ? '沒過 ' + fails.length : '全部通過'); process.exit(fails.length ? 1 : 0);
