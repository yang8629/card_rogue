// 試玩回饋的畫面錯，兩個 Chrome 分頁真的連線（要網路）：打開密室後房主、單人、隊友的地面都換成通路、都跳「牆裂開了！」；上方提示不蓋左上、右上；訓練場強化不疊；回單人沒有「把房號給朋友」
//   node playtest_coop.mjs　→ tests/out/pt_*.png
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { pickFirst, be, depart } from './first.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), GAME = pathToFileURL(path.join(here, '..', 'index.html')).href, OUT = n => path.join(here, 'out', `pt_${n}.png`);
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), fails = [], errors = [], check = (ok, what) => { console.log((ok ? '✓ ' : '✗ ') + what); if (!ok) fails.push(what); };
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
async function open(name) {
  const page = await (await browser.createBrowserContext()).newPage(); await page.setViewport({ width: 1280, height: 800 }); page.on('pageerror', e => errors.push(name + ': ' + (e.stack || e)));
  await page.goto(GAME); await wait(500); await page.click('#title'); await wait(100);
  await page.evaluate(n => { for (const h of HINTS) Hint.seen.add(h.id); const el = document.getElementById('name'); el.value = n; el.dispatchEvent(new Event('input')); }, name); return page;
}
// ---------- 密室：全隊站在裂牆前，先畫過一次，房主打開 ----------
//   地面圖裡通路那一格：沒打開＝石頭頂的顏色，打開＝地板
const gate = pg => pg.evaluate(() => { const r = Run.rooms.find(x => x.hidden), T = terrain(), q = T.ps.findIndex(p => p.gate === r.id), L = []; for (let i = 0; i < T.g.length; i++) if (T.g[i] && T.pas[i] === q) L.push(i);
  const c = crackPos(r), far = i => Math.hypot((T.ox + i % T.W + 0.5) * MT - c.x, (T.oy + Math.floor(i / T.W) + 0.5) * MT - c.y), i = L.sort((a, b) => far(a) - far(b))[0], x = (T.ox + i % T.W + 0.5) * MT, y = (T.oy + Math.floor(i / T.W) + 0.5) * MT, me = playerBySlot(Net.mySlot), G = groundOf(roomOf(me)), k = G.cv.width / G.w, d = G.cv.getContext('2d').getImageData(Math.round((x - G.x) * k) - 2, Math.round((y - G.y) * (G.cv.height / G.h)) - 2, 4, 4).data; let s = 0; for (let j = 0; j < d.length; j += 4) s += d[j] + d[j + 1] + d[j + 2]; return [Math.round(s / 48), L.length]; });
async function secret(host, all) {   // all：[分頁, 名字][]
  await host.evaluate(() => { for (const s of Run.order) Run.offers[s] = []; const r = Run.rooms.find(x => x.hidden), c = crackPos(r), [dx, dy] = DIRS[r.hidden]; r.step = 99; r.cleared = 1; W.enemies = []; W.pending = []; W.room = null; W.players.forEach((p, i) => enterRoom(p, r.id, null)); Run.changed(); }); await wait(900);
  for (const [pg] of all) await pg.evaluate(() => { RoomUI.close(); const r = Run.rooms.find(x => x.hidden), c = crackPos(r), [dx, dy] = DIRS[r.hidden], p = playerBySlot(Net.mySlot), q = clampTo(r, c.x - dx * 90 + (dx ? 0 : (Net.mySlot - 1) * 50), c.y - dy * 90 + (dy ? 0 : (Net.mySlot - 1) * 50), p.r); Object.assign(p, { x: q.x, y: q.y }); window.BN = []; const f = Fx.banner; Fx.banner = function (t, ...a) { BN.push(t); return f.call(this, t, ...a); }; });
  await wait(900); const a = []; for (const [pg] of all) a.push(await gate(pg));
  await host.evaluate(() => openCrack(Run.rooms.find(x => x.hidden))); await wait(700);
  for (const [i, [pg, n]] of all.entries()) { const b = await gate(pg), bn = await pg.evaluate(() => BN); await pg.screenshot({ path: OUT('密室_' + n) }); check(a[i][1] > 4 && a[i][0] !== b[0], `密室打開（${n}）：地面從牆換成通路，亮度 ${a[i][0]} → ${b[0]}`); check(bn.includes('牆裂開了！'), `密室打開（${n}）：跳「牆裂開了！」`); }
}
const host = await open('房主'), mate = await open('隊友'); await host.click('#hostBtn'); await be(host, 'guard');
let code = ''; for (let i = 0; i < 40 && !code; i++) { await wait(250); code = await host.evaluate(() => Net.peer && Net.peer.open ? Net.code : ''); }
await mate.type('#code', code); await mate.click('#joinBtn'); for (let i = 0; i < 60; i++) { await wait(250); if (await mate.evaluate(() => Net.mySlot > 1 && !!Run.hut)) break; }
await wait(500); await be(mate, 'blade'); await wait(600); await depart(host); await wait(1500); await pickFirst(host); await wait(300); await pickFirst(mate); await wait(800);
await secret(host, [[host, '房主'], [mate, '隊友']]); await mate.close();
// ---------- 房主回主選單再玩單人 ----------
const was = await host.evaluate(() => { Net.status('把房號給朋友'); return document.getElementById('netStatus').textContent; }); await host.evaluate(() => { Net.leave(); UI.menu(); }); await wait(300); await host.evaluate(() => document.getElementById('solo').click()); await wait(700);
check(was === '把房號給朋友' && await host.evaluate(() => document.getElementById('netStatus').textContent === '' && document.getElementById('roomCode').textContent === ''), '當過房主再玩單人：右上沒有「把房號給朋友」');
await be(host, 'guard'); await depart(host); await wait(1500); await pickFirst(host); await wait(500); await secret(host, [[host, '單人']]);
// ---------- 休息寫的幾選一＝真的給幾張 ----------
for (const [n, rel, own] of [['平常', [], []], ['掀開新強化', [], ['exec']], ['獨眼骷髏', ['eye'], ['exec']], ['骰子', ['dice'], ['exec']]]) {
  const q = await host.evaluate((rel, own) => { Run.relics[1] = rel; metaOf(1).open = own; const t = BoostUI.restStage(1, false)[3]; Run.offers[1] = []; addBoostOffer(1); return [(/強化(.)選一|拿(.)張強化/.exec(t) || []).slice(1).find(Boolean), Run.offers[1][0].list.length]; }, rel, own); check('零一兩三四五六'.indexOf(q[0] === '二' ? '兩' : q[0]) === q[1], `休息（${n}）：寫「${q[0]}」，真的給 ${q[1]} 張`);
}
// ---------- 上方提示：每一句、三種寬度都不碰左上面板和右上小地圖 ----------
await host.evaluate(() => { Run.offers[1] = []; Run.relics[1] = []; RoomUI.close(); });
for (const [w, h] of [[1024, 768], [1280, 800], [1440, 900]]) {
  await host.setViewport({ width: w, height: h }); await wait(300); const ids = await host.evaluate(() => HINTS.map(x => x.id)), bad = []; let two = 0;
  for (const id of ids) { const q = await host.evaluate(async id => { const H = HINTS.find(x => x.id === id); Hint.box = null; Hint.cur = H; Hint.s = { t: 0.5, moved: 0 }; try { H.keys(playerBySlot(1)); } catch (e) { return 'skip'; } const d = H.done; H.done = null; const k = H.dur; H.dur = 9; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const b = Hint.box; H.done = d; H.dur = k; return b && [b, safeX() + 320, R.w - safeX() - MINI.size - 12]; }, id); if (q === 'skip') continue; if (!q) { bad.push(id + ' 沒畫'); continue; } const [b, l, r] = q; if (b[3] > 40) two++; if (b[0] < l || b[0] + b[2] > r) bad.push(`${id} ${Math.round(b[0])}～${Math.round(b[0] + b[2])}（${l}～${r}）`); }
  await host.evaluate(() => { const H = HINTS.find(x => x.id === 'rmbcol'); H.done = null; Hint.cur = H; Hint.s = { t: 1, moved: 0 }; Fx.banners = []; }); await wait(120); await host.screenshot({ path: OUT('提示_' + w), clip: { x: 0, y: 0, width: w, height: 300 } });
  check(!bad.length, `上方提示 ${w}：都在左上面板和小地圖中間，${two} 句兩行以上 ${bad.join('、')}`);
}
// ---------- 訓練場：強化一張一張排開、圖和名字都看得到 ----------
for (const [w, h] of [[1024, 768], [1280, 800], [1440, 900]]) {
  await host.setViewport({ width: w, height: h }); await host.evaluate(() => App.startTrain()); await wait(500); await host.evaluate(() => RoomUI.open(null)); await wait(500);
  const q = await host.evaluate(() => { const L = [...document.querySelectorAll('#panel .tr-row .bc.b')].map(e => [e.getBoundingClientRect(), e.querySelector('.nm')]), S = document.querySelector('#panel .ov-stage').getBoundingClientRect(), bad = []; L.forEach(([a, n], i) => { if (n.scrollWidth > n.clientWidth || n.getBoundingClientRect().bottom > a.bottom - 3) bad.push(n.textContent + ' 字被切'); if (a.right > S.right || a.bottom > innerHeight) bad.push(n.textContent + ' 超出'); for (const [b] of L.slice(i + 1)) if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) bad.push(n.textContent + ' 疊到'); }); const U = document.querySelector('#panel .tr-ups').getBoundingClientRect(), M = document.querySelector('#panel .tr-moves').getBoundingClientRect(), V = [...document.querySelectorAll('#panel .tr-moves .bc')].map(e => M.bottom - e.getBoundingClientRect().top).filter(v => v > 0); return { peek: Math.round(Math.min(...V)), n: L.length, bad, ups: Math.round(U.bottom), moves: Math.round(M.height) }; });
  await host.screenshot({ path: OUT('訓練場_' + w) }); check(q.n > 8 && !q.bad.length && q.ups <= h && q.peek >= 24, `訓練場 ${w}×${h}：強化沒疊在一起 ` + JSON.stringify(q));
}
check(!errors.length, '沒有頁面錯誤 ' + errors.slice(0, 3).join('｜').slice(0, 600)); await browser.close(); console.log(fails.length ? '沒過 ' + fails.length : '全部通過'); process.exit(fails.length ? 1 : 0);
