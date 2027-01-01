// 12-30 試玩報告改的畫面：王出場鏡頭、商店賣掉的格子、休息數字鍵、收尾算進強化、建議插（out/report_*.png）
//   node report_shot.mjs
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { pickFirst } from './first.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), errs = [], fails = [], check = (ok, what) => { console.log((ok ? '✓ ' : '✗ ') + what); if (!ok) fails.push(what); };
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'] }), p = await b.newPage();
p.on('pageerror', e => errs.push(e.stack || String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.setViewport({ width: 1440, height: 900 }); await p.goto(pathToFileURL(path.join(here, '..', 'index.html')).href); await wait(500);
const ev = (f, ...a) => p.evaluate(f, ...a), shot = n => p.screenshot({ path: path.join(OUT, `report_${n}.png`) });
await p.click('#title'); await wait(100); await ev(() => { for (const h of HINTS) Hint.seen.add(h.id); App.startHost(); }); await wait(1000);
await pickFirst(p); await wait(300);
await ev(() => { const me = playerBySlot(1), r = Run.rooms.find(x => !x.secret && x.kind !== 'boss' && !ROOM_KINDS[x.kind].fight); window.room = r; me.act = null; }); await p.keyboard.press('e'); await wait(150); check(await ev(() => !RoomUI.on), '附近沒東西：按 E 不會打開牌組');
// 收尾算進插著的強化
await ev(() => { const T = Run.rows[1], C = CHARS[Run.chars[1]].pool.filter(id => CARD_COL[id] === 'R').slice(0, 2).map(id => makeCard(id)); T.left = [C[0], C[1], makeBoost('again', 1)]; T.bag = []; T.right = []; Run.changed(); Run.offers[1] = [{ k: 'boost', list: ['vuln', 'big', 'fly'].map(id => makeBoost(id, 1)) }]; RoomUI.open(null); }); await wait(400);
const box = await ev(() => document.querySelector('#panel .finbox').innerText.replace(/\s+/g, ' ')), tag = await ev(() => document.querySelector('#panel .otag').innerText); check(/多打 (\d+)＋(\d+)/.test(box), '收尾寫得出再一次多的那下：' + box); const fit = await ev(() => [...document.querySelectorAll('#panel .otag')].every(e => e.scrollHeight <= e.clientHeight + 1 && e.scrollWidth <= e.clientWidth + 1)); check(/收尾也有效/.test(tag) && fit, '建議插串尾，字在框裡：' + tag.replace(/\n/g, ' ')); await shot('強化'); await ev(() => { Run.offers[1] = []; RoomUI.close(); });
// 商店：買掉一件，旁邊的不動
await ev(() => { const r = Run.rooms.find(x => x.kind === 'shop') || Run.rooms.find(x => !ROOM_KINDS[x.kind].fight && x.kind !== 'start'); r.kind = 'shop'; Run.gold[1] = 999; enterRoom(playerBySlot(1), r.id, null); Run.shops[r.id] = makeShop(); RoomUI.obj = 'shop'; RoomUI.on = false; }); await wait(300); await ev(() => RoomUI.open('shop')); await wait(300);
const rects = () => ev(() => [...document.querySelectorAll('#panel .ware')].map(e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); })), r0 = await rects(); await shot('商店_前');
await ev(() => { const S = Run.shops[myRoom().id]; S.cards[1][0] = null; S.goods[1][1] = null; S.wares[0] = null; S.wares[1] = null; S.who = { 1: 2 }; W.players.push(Object.assign({}, W.players[0], { slot: 2, name: '葬劍士', color: '#e0a050', gone: true })); RoomUI.refresh(); W.players.pop(); }); await wait(150); const sold = await ev(() => document.querySelector('#panel .wares').innerText.replace(/\s+/g, ' ')); check(/賣掉了/.test(sold) && /葬劍士 ?買走了/.test(sold) && !/\$\{/.test(sold), '共用的貨寫誰買走：' + sold); const r1 = await rects(); await shot('商店_後'); check(JSON.stringify(r0) === JSON.stringify(r1), '賣掉的格子一樣大、別的不動 ' + (JSON.stringify(r0) === JSON.stringify(r1) ? '' : JSON.stringify([r0, r1])));
// 休息：數字鍵
await ev(() => { RoomUI.close(); const r = Run.rooms.find(x => x.kind === 'rest') || myRoom(); r.kind = 'rest'; r.used = {}; const me = playerBySlot(1); enterRoom(me, r.id, null); me.hp = 20; }); await wait(300); await ev(() => RoomUI.open('rest')); await wait(300); await shot('休息'); await p.keyboard.press('1'); await wait(200); check(await ev(() => playerBySlot(1).hp > 20), '休息按 1 回血'); await ev(() => RoomUI.close());
// 王出場：看得到王，鏡頭再回來；移過去時瞄準不變
await ev(() => { const r = Run.rooms.find(x => x.kind === 'boss'), me = playerBySlot(1); enterRoom(me, r.id, null); const c = roomMid(r); me.inv = 999; me.x = c.x; me.y = c.y + 330; R.cam = null; window.want0 = BossCam.want; BossCam.want = () => [0, 0]; }); const seen = [], t0 = Date.now(); let aim = [];
await p.mouse.move(900, 450); while (Date.now() - t0 < 6000) { const q = await ev(() => (W.boss ? { y: R.toScreen(W.boss.x, W.boss.y).y, me: R.toScreen(playerBySlot(1).x, playerBySlot(1).y).y, aim: playerBySlot(1).aim, m: W.boss.m ? 1 : 0 } : null)); if (q) { seen.push(q); if (seen.length === 12) await shot('王出場'); } await wait(50); if (q && q.m) break; }
check(seen[0].y < 0 || seen[0].y < 120, '一開始王在畫面外 ' + Math.round(seen[0].y)); check(seen.some(q => q.y > 250 && q.y < 650), '鏡頭移過去看得到王'); { const mid = await ev(() => (innerHeight - HUD_H()) / 2), L = seen.slice(-4).map(q => Math.round(q.me - mid)); check(L.every(d => Math.abs(d) < 10), '第一招之前鏡頭回到自己身上（離平常的位置多少）' + L.join() + '，一開始 ' + Math.round(seen[0].me - mid)); } check(Math.max(...seen.map(q => q.aim)) - Math.min(...seen.map(q => q.aim)) < 0.15, '瞄準沒有跟著鏡頭歪 ' + (Math.max(...seen.map(q => q.aim)) - Math.min(...seen.map(q => q.aim))).toFixed(2));
// 打王的鏡頭（上面先關掉，只量出場那一下）：王在畫面外 → 挪到看得到整隻，自己還在畫面裡
await ev(() => { BossCam.want = want0; const b = W.boss; b.m = null; b.cd = 99; ENEMIES.mite.dmg = 0; }); await wait(1800); const cam = await ev(() => { const b = W.boss, me = playerBySlot(1), T = CFG.VIEW.tilt; b.cd = 99; return [R.toScreen(b.x, b.y - bossTop(b) / T).y, R.toScreen(b.x, b.y).y, R.toScreen(me.x, me.y).y, innerHeight - HUD_H()].map(Math.round); }); check(cam[0] > 40 && cam[2] > cam[1] && cam[2] < cam[3], '打王的鏡頭：看得到整隻王、自己也在畫面裡 ' + cam); await shot('王鏡頭');
// 畫布剛好空掉時讀到空的怪圖：不出錯、不留著，圖回來以後電光照樣有
const el = await ev(async () => {
  const me = playerBySlot(1); me.inv = 999; W.pending = []; W.enemies = []; const e = spawnEnemy('mite', me.x + 60, me.y); Object.assign(e, { spawnT: 0, hp: 999, maxhp: 999, stun: 9 });
  const m0 = monSprite; PFX.actors.clear(); monSprite = (...a) => { const s = m0(...a), cv = document.createElement('canvas'); cv.width = s.cv.width; cv.height = s.cv.height; return Object.assign({}, s, { cv }); }; e.shock = 9; await new Promise(f => setTimeout(f, 300)); const a = PFX.list.filter(q => q.kind === 'shock').length;
  monSprite = m0; await new Promise(f => setTimeout(f, 300)); const b = PFX.list.filter(q => q.kind === 'shock' && !q.bad).length; W.enemies = []; return [a, b].join();
}); check(el === '0,1', '怪圖剛好是空的：不出錯，圖回來電光照樣有 ' + el);
await b.close(); check(!errs.length, '沒有頁面錯誤 ' + [...new Set(errs)].slice(0, 3).join('｜').slice(0, 900)); console.log(fails.length ? '沒過' : '全部通過'); process.exit(fails.length ? 1 : 0);
