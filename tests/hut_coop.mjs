// 小屋裡真的看得到隊友：三個 Chrome 分頁真的連線、真的按鍵（走路、衝刺、左鍵），每台都檢查另外兩個人
//   有畫出來＝同一刻畫兩次（有他、沒有他），他站的地方和頭上名字那塊真的不一樣；換角色＝畫的跟新角色一樣、跟舊的不一樣
//   中途加入、打完一局回小屋再查一次；最後三台同一刻各拍一張 → tests/out/hut_coop_1.png～3.png
//   node hut_coop.mjs
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { be, depart } from './first.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), errors = [], fails = [];
const check = (ok, what) => { console.log((ok ? '✓ ' : '✗ ') + what); if (!ok) fails.push(what); };
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
async function open(name) {
  const pg = await (await browser.createBrowserContext()).newPage(); await pg.setViewport({ width: 1280, height: 800 }); pg.on('pageerror', e => errors.push(name + ': ' + (e.stack || e)));
  await pg.goto(pathToFileURL(path.join(here, '..', 'index.html')).href); await wait(500); await pg.click('#title'); await wait(100);
  await pg.evaluate(n => { const el = document.getElementById('name'); el.value = n; el.dispatchEvent(new Event('input')); }, name);
  await pg.evaluate(() => {
    // 同一刻畫一次，拿某一塊的點：box＝[左, 上, 寬, 高]（遊戲格，從他的腳算）
    const grab = (q, box) => { renderFight(0); const e = R.eased('p' + q.slot, q.x, q.y, 0), s = R.toScreen(e.x, e.y), k = R.Z * R.dpr, c = R.cv.getContext('2d'); return c.getImageData(Math.round(s.x * R.dpr + box[0] * k), Math.round(s.y * R.dpr + box[1] * k), Math.round(box[2] * k), Math.round(box[3] * k)).data; };
    const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++; return Math.round(n / (a.length / 4) * 100); };
    const BODY = [-16, -44, 32, 46], NAME = [-34, -76, 68, 17];
    // 身體、名字各有幾成的點是他畫的；old：畫成 old 這個角色的話差幾成
    window.sees = (slot, old) => { const q = playerBySlot(slot); if (!q) return null; const a = grab(q, BODY), n = grab(q, NAME); q.gone = true; const a0 = grab(q, BODY), n0 = grab(q, NAME); q.gone = false; const o = { char: q.char, name: q.name, body: diff(a, a0), tag: diff(n, n0) };
      if (old) { const c = q.char; q.char = old; o.old = diff(a, grab(q, BODY)); q.char = c; } renderFight(0); return o; };
    // 每幀記下某個人在這台畫面上：畫在哪、有沒有衝、有沒有出招、腳有沒有在動
    window.track = slot => { const T = window.T = []; const f = () => { if (window.T !== T) return; const q = playerBySlot(slot); if (q) { const e = q.slot === Net.mySlot ? q : R.eased('p' + slot, q.x, q.y, 0); T.push({ x: e.x, y: e.y, d: q.dashing ? 1 : 0, a: Fx.anims.some(n => n.s === slot) ? 1 : 0, aim: q.aim, w: heroMoving(q, slot === Net.mySlot) ? 1 : 0 }); } requestAnimationFrame(f); }; f(); };
    window.tracked = () => { const T = window.T; window.T = null; return T; };
  });
  return pg;
}
const host = await open('房主'), m2 = await open('隊友二'), m3 = await open('隊友三'), all = [host, m2, m3], who = ['房主', '二號', '三號'];
const join = async pg => { await pg.type('#code', code); await pg.click('#joinBtn'); for (let i = 0; i < 60; i++) { await wait(250); if (await pg.evaluate(() => Net.mySlot > 1 && !!Run.hut)) break; } await wait(900); };
// 每台都看得到其他每個人
const seeAll = async (pgs, when) => { for (const [i, pg] of pgs.entries()) for (let j = 0; j < pgs.length; j++) if (i !== j) { const s = await pg.evaluate(k => sees(k), j + 1); check(s && s.body >= 25 && s.tag >= 8, `${when}：${who[i]}的畫面有${who[j]}（身體 ${s && s.body}%、名字「${s && s.name}」${s && s.tag}%）`); } };
// 一個人真的按鍵，其他人的畫面跟著動
async function moves(pgs, j, keys) {
  const me = pgs[j], oth = pgs.filter((_, i) => i !== j), rec = async f => { for (const pg of oth) await pg.evaluate(s => track(s), j + 1); await f(); await wait(700); return Promise.all(oth.map(pg => pg.evaluate(() => tracked()))); };
  const pos = () => me.evaluate(() => { const p = playerBySlot(Net.mySlot); return [p.x, p.y]; }), names = oth.map(pg => who[pgs.indexOf(pg)]);
  const [walk, dash] = keys, p0 = await pos();
  let R0 = await rec(async () => { await me.keyboard.down(walk); await wait(450); await me.keyboard.up(walk); }), p1 = await pos(), far = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  R0.forEach((T, i) => { const e = T[T.length - 1], off = Math.hypot(e.x - p1[0], e.y - p1[1]); let jump = 0, steps = 0; for (let k = 1; k < T.length; k++) { const d = Math.hypot(T[k].x - T[k - 1].x, T[k].y - T[k - 1].y); jump = Math.max(jump, d); if (d > 0.5) steps++; }
    check(far > 60 && off < 6 && steps >= 8, `${who[j]}走 ${Math.round(far)} 格 → ${names[i]}看到他一步一步走過去（分 ${steps} 幀、最後差 ${off.toFixed(1)}、一幀最多 ${Math.round(jump)}）`); const w = T.filter(q => q.w).length; check(w >= 15 && !e.w, `　　走的時候腳有在動（${w} 幀）、停下來就不動`); });
  const d0 = await pos(); R0 = await rec(async () => { await me.keyboard.down(dash); await wait(60); await me.keyboard.press(' '); await wait(120); await me.keyboard.up(dash); }); const d1 = await pos();
  R0.forEach((T, i) => { const e = T[T.length - 1]; check(T.some(q => q.d) && Math.hypot(d1[0] - d0[0], d1[1] - d0[1]) > 90 && Math.hypot(e.x - d1[0], e.y - d1[1]) < 6, `${who[j]}衝刺 → ${names[i]}看到衝刺（${T.filter(q => q.d).length} 幀）、停在同一個地方`); });
  const s = await me.evaluate(() => { const p = playerBySlot(Net.mySlot), q = R.toScreen(p.x, p.y); return [q.x, q.y]; });
  R0 = await rec(async () => { await me.mouse.move(s[0] + 120, s[1] - 20); await wait(80); await me.mouse.down(); await wait(260); await me.mouse.up(); }); const aim = await me.evaluate(() => playerBySlot(Net.mySlot).aim);
  R0.forEach((T, i) => check(T.some(q => q.a) && Math.abs(T[T.length - 1].aim - aim) < 0.05, `${who[j]}左鍵出招 → ${names[i]}看到出招（${T.filter(q => q.a).length} 幀）、面向一樣`));
}
await host.click('#hostBtn'); let code = ''; for (let i = 0; i < 40 && !code; i++) { await wait(250); code = await host.evaluate(() => Net.peer && Net.peer.open ? Net.code : ''); } check(!!code, '開房 ' + code);
await be(host, 'guard'); await join(m2); await be(m2, 'great'); await wait(600); await seeAll([host, m2], '兩個人');
await moves([host, m2], 0, ['a', 'a']); await moves([host, m2], 1, ['d', 'd']);
// 三號中途加入：前兩個人已經走開了，要看到他們現在站的地方
await join(m3); await seeAll(all, '三號中途加入');
{ const P = await Promise.all(all.map(pg => pg.evaluate(() => W.players.map(p => [Math.round(p.x), Math.round(p.y)])))); const off = Math.max(...[0, 1, 2].flatMap(j => P.map(q => Math.hypot(q[j][0] - P[j][j][0], q[j][1] - P[j][j][1])))); check(off < 6, `三台：每個人站的地方都一樣（最多差 ${off.toFixed(1)}）`); }
await moves(all, 0, ['s', 'd']); await moves(all, 1, ['s', 'a']); await moves(all, 2, ['d', 'd']);
// 換角色（在小屋的銅鏡：真的打開、點、按確定）：其他兩台畫出來的是新的樣子
for (const [j, a, b] of [[0, 'guard', 'medic'], [1, 'great', 'gunner'], [2, null, 'alch']]) {
  const from = a || await m3.evaluate(() => playerBySlot(3).char); await all[j].evaluate(() => HutUI.open()); await wait(150); await all[j].click(`[data-char="${b}"]`); await wait(150); await all[j].click('#go'); await wait(700);
  for (const [i, pg] of all.entries()) if (i !== j) { const s = await pg.evaluate((k, o) => sees(k, o), j + 1, from); check(s.char === b && s.body >= 25 && s.old >= 5, `${who[j]}換成 ${b} → ${who[i]}畫的是新的（跟舊的差 ${s.old}%）`); }
}
// 打一局、結束、回小屋：再查一次
await depart(host); await wait(1500); check((await Promise.all(all.map(pg => pg.evaluate(() => !Run.hut && myRoom().kind === 'start')))).every(Boolean), '三台一起出發');
await host.evaluate(() => { RoomUI.close(); GameMenu.open(); }); await wait(100); await host.click('[data-go="quit"]'); await wait(2500); check((await Promise.all(all.map(pg => pg.evaluate(() => App.screen)))).every(s => s === 'result'), '三台都看到結算');
await host.click('#again'); await wait(1200); check((await Promise.all(all.map(pg => pg.evaluate(() => !!Run.hut && App.screen === 'fight' && !document.querySelector('#result.on'))))).every(Boolean), '三台都回到小屋'); await seeAll(all, '打完一局回小屋');
await moves(all, 0, ['a', 'a']); await moves(all, 1, ['s', 'd']); await moves(all, 2, ['d', 'd']);
// 同一刻三台各拍一張：真的走到三個地方再拍
await wait(600); await Promise.all(all.map((pg, i) => pg.screenshot({ path: path.join(OUT, `hut_coop_${i + 1}.png`) })));
for (const [i, pg] of all.entries()) { const s = await pg.evaluate(() => W.players.map(p => { const q = R.toScreen(p.x, p.y); return [Math.round(q.x), Math.round(q.y)]; })); check(s.every(([x, y]) => x > 20 && x < 1260 && y > 60 && y < 790), `${who[i]}的畫面三個人都在裡面 ${JSON.stringify(s)}`); }
check((await Promise.all([m2, m3].map(pg => pg.evaluate(() => document.getElementById('hutBar').innerText)))).every(t => !t.includes('等房主')), '隊友在小屋裡：右上角不再寫「等房主回小屋」');
await browser.close(); if (errors.length) console.log([...new Set(errors)].join('\n')); console.log(fails.length || errors.length ? `沒過 ${fails.length} 項` : '全部通過'); process.exit(fails.length || errors.length ? 1 : 0);
