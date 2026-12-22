// 「讓人看懂」的畫面截圖（tests/out/notice_*.png）：收尾牌子的說明、盾兵、自己被打、爆屍炸開、結算、地圖、左邊東西浮在上方的說明
//   node notice_shot.mjs
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), errors = [], bad = [];
const ok = (n, c, info = '') => { console.log(`${c ? '✓' : '✗'} ${n}${info !== '' ? '　' + info : ''}`); if (!c) bad.push(n); };
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'], defaultViewport: { width: 1280, height: 720, deviceScaleFactor: 1 } });
const p = await browser.newPage(); p.on('pageerror', e => errors.push(String(e.stack || e)));
await p.goto(pathToFileURL(path.join(here, '..', 'index.html')).href); await wait(700);
for (const s of ['#title', '#solo', '[data-char="blade"]', '#go']) { await p.evaluate(s => document.querySelector(s).click(), s); await wait(300); }
await wait(800);
const shot = (n, clip) => p.screenshot({ path: path.join(OUT, `notice_${n}.png`), clip });
const text = s => p.evaluate(s => [...document.querySelectorAll(s)].map(e => e.innerText.replace(/\s+/g, ' ').trim()).join('｜'), s);
const rect = (s, i = 0) => p.evaluate((s, i) => { const r = document.querySelectorAll(s)[i].getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, b: r.bottom }; }, s, i);
const over = async (s, i = 0) => { await p.mouse.move(2, 2); await p.evaluate((s, i) => document.querySelectorAll(s)[i].scrollIntoView({ block: 'nearest' }), s, i); await wait(150); const r = await rect(s, i); await p.mouse.move(r.x + r.w / 2, r.y + r.h / 2); await wait(120); return r; };

// 1. 收尾牌子
await p.evaluate(() => { const r = Run.rows[1]; r.left = ['dagger', 'pounce', 'chasecut', 'zap'].map(makeCard); r.bag = []; Run.offers[1] = []; syncDeck(1); Run.changed(); RoomUI.open(null); }); await wait(400);
await over('#panel .qfin'); let t = await text('#ltip');
ok('收尾牌子：說明寫怎麼算、約多少', t.includes('加起來 × 50%') && /現在約 \d+/.test(t), t); ok('收尾牌子：這一串 2 張亮框', await p.evaluate(() => document.querySelectorAll('.qs.chain').length) === 2);
ok('收尾牌子：矮視窗整段看得到', await p.evaluate(() => { const r = document.getElementById('ltip').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })); await shot('chain', { x: 600, y: 0, width: 680, height: 720 });
await p.evaluate(() => { const r = Run.rows[1]; r.left = ['dagger', 'pounce', 'chasecut', 'zap', 'zap', 'pounce', 'chasecut'].map(makeCard); syncDeck(1); Run.changed(); RoomUI.refresh(); }); await wait(300);
const bagX = (await rect('#panel .ov-bag')).x, clipL = await p.evaluate(() => [...document.querySelectorAll('.qfin')].map(q => q.getBoundingClientRect().left)); ok('收尾牌子：在行首也不超出面板', clipL.every(x => x >= bagX), clipL.map(Math.round).join());
await shot('chain_row', { x: 600, y: 120, width: 680, height: 420 });
await p.evaluate(() => { const r = Run.rows[1]; r.left = ['dagger', 'zap', 'zap'].map(makeCard); syncDeck(1); Run.changed(); RoomUI.refresh(); }); await over('#panel .qfin'); await shot('chain_aa', { x: 600, y: 120, width: 680, height: 420 });
ok('連放的多一下算進約幾點', await p.evaluate(() => { const L = Run.rows[1].left, d = realDmg(L[1], playerBySlot(1), false, null, 'blade', L); return finAbout([L[1].u, L[2].u], 'R', L) === Math.round((d * 2 + Math.round(d * CFG.FINISH.aa.part)) * finPct(2, 'R')); }), await text('#panel .qfin'));
const tox = await p.evaluate(() => { const L = ['zap', 'zap'].map(makeCard), us = L.map(c => c.u), id = CHAR_IDS.find(c => FIN_KIT[c] && FIN_KIT[c].R && FIN_KIT[c].R.tox), at = ch => { Run.chars[1] = ch; const s = finOf(us, 'R', L); Run.chars[1] = 'blade'; return s; }; return [at(id), at('blade')]; });
ok('祕術師紅寫毒，其他寫大概打幾點', tox[0] === '整串的毒' && /^約 \d+$/.test(tox[1]), tox.join('｜'));

// 2. 左邊的說明浮在正上方
const tip = async (n, sel, i, clip) => { const r = await over(sel, i), q = await p.evaluate(() => { const d = document.getElementById('ltip'); if (!d) return null; const r = d.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom, w: r.width, under: d.classList.contains('under') }; });
  ok(`說明 ${n}：浮在旁邊、沒蓋到自己、沒超出畫面`, q && (q.under ? q.y >= r.b : q.b <= r.y + 1) && q.x >= 0 && q.y >= 0 && q.b <= 720 && q.r <= 1280, JSON.stringify(q)); ok(`說明 ${n}：右下那格不寫`, (await text('#panel .hand-info')).includes('滑鼠移到牌組上看說明')); await shot(n); };
await p.evaluate(() => { const r = Run.rows[1]; r.left = ['dagger', 'pounce'].map(makeCard); syncDeck(1); Run.offers[1] = [{ k: 'card', list: ['zap', 'chasecut', 'whirl'].map(makeCard) }]; Run.changed(); RoomUI.open(null); }); await wait(500);
await tip('tip_offer', '#panel .ov-stage .pick [data-info]', 1);
ok('說明：面板重畫就收掉', await p.evaluate(() => { RoomUI.refresh(); return !document.getElementById('ltip'); }));   // 同一步看：滑鼠還停在那張上，瀏覽器馬上又會叫它出來
await over('#panel .ov-stage .pick [data-info]', 0); await p.evaluate(() => RoomUI.close()); ok('說明：關面板就收掉', await p.evaluate(() => !document.getElementById('ltip')));
await p.evaluate(() => { Run.offers[1] = []; const r = Run.rooms.find(x => x.kind === 'shop'); Run.gold[1] = 300; enterRoom(playerBySlot(1), r.id, null); RoomUI.open('shop'); }); await wait(600);
await p.evaluate(() => { Run.shops[myRoom().id].wares.push({ k: 'relic', id: 'riposte', cost: 45 }); RoomUI.refresh(); }); const n = await p.evaluate(() => document.querySelectorAll('#panel .ov-stage [data-info]').length); await tip('tip_shop_top', '#panel .ov-stage [data-info]', 0); await tip('tip_shop_low', '#panel .ov-stage [data-info]', n - 1);

// 用完的加格台、休息：左邊不空白
for (const k of ['cell', 'rest']) { await p.evaluate(k => { RoomUI.close(); const r = Run.rooms.find(x => x.kind === k) || Object.assign(Run.rooms.find(x => x.kind === 'shop'), { kind: k }); r.used[1] = k === 'cell' ? 9 : 1; enterRoom(playerBySlot(1), r.id, null); RoomUI.open(k); }, k); await wait(400); await p.mouse.move(2, 2);
  ok(`${k} 用完：寫用過了、不能點`, await p.evaluate(() => !!document.querySelector('#panel .choice.used') && !document.querySelector('#panel .choice[data-cell], #panel .choice[data-rest]')), await text('#panel .choice')); await shot('used_' + k); }
await p.evaluate(() => { Run.rows[1].left = ['dagger', 'pounce', 'chasecut', 'zap'].map(makeCard); syncDeck(1); Run.changed(); RoomUI.refresh(); }); await over('#panel .ov-bag .bc', 2); await shot('bag_card');

// 3. 地圖
await p.evaluate(() => { RoomUI.close(); const me = playerBySlot(1); enterRoom(me, 0, null); const near = Object.values(Run.rooms[0].doors).map(i => Run.rooms[i]); near.forEach(r => { r.known = 1; }); Object.assign(near[0], { seen: 1, cleared: 1 }); Object.values(near[0].doors).forEach(i => { Run.rooms[i].known = 1; }); window.VIS = near[0].id; RoomUI.open('map'); }); await wait(500);
const mapAt = async id => { const q = await p.evaluate(id => { const V = RoomUI.mapView, b = document.querySelector('.map-cv').getBoundingClientRect(), m = roomMid(Run.rooms[id]); return { x: b.x + (m.x / MT - V.i0) * V.k, y: b.y + (m.y / MT - V.j0) * V.k }; }, id); await p.mouse.move(q.x, q.y); await wait(150); };
await mapAt(await p.evaluate(() => VIS)); await shot('map_go'); ok('地圖：去過的能點', await p.evaluate(() => RoomUI.mapView.go.includes(RoomUI.mapView.hover)));
await mapAt(await p.evaluate(() => mapRooms().find(r => !r.seen).id)); await shot('map_no'); ok('地圖：沒去過的滑過去有原因、不能點', await p.evaluate(() => RoomUI.mapView.hover != null && !RoomUI.mapView.go.includes(RoomUI.mapView.hover)));

// 4. 戰鬥：自己放怪，一段一段拍，拼成一張
await p.evaluate(() => { RoomUI.close(); const me = playerBySlot(1), r = Run.rooms.find(x => x.kind === 'fight'); enterRoom(me, r.id, null); r.step = ROOM_FLOW[r.kind].indexOf('intro'); W.stepOn = true; W.stepT = -1e9; W.enemies = []; W.pending = []; const o = roomOrg(r); Object.assign(me, { x: o.x + A.w / 2, y: o.y + A.h / 2, inv: 0, dInv: 0 }); R.cam = null; Fx.banners = [];
  window.FOE = (type, dx) => { spawnEnemy(type, me.x + dx, me.y, 1); const e = W.enemies.at(-1); Object.assign(e, { spawnT: 0, a: dx > 0 ? Math.PI : 0, cd: 9, x: me.x + dx, y: me.y }); return e; }; }); await wait(1500);
const C = { x: 430, y: 170, width: 420, height: 330 };
await p.evaluate(() => { window.E1 = FOE('shield', 90); hitEnemy(E1, 10, 1, { from: playerBySlot(1) }); }); await wait(120); ok('盾兵：跳「擋住」', await p.evaluate(() => Notice.shield.length === 1 && !Notice.shield[0].open)); await shot('shield_block', C); await wait(500);
await p.evaluate(() => { hitEnemy(E1, 10, 1, { from: playerBySlot(1), breakShield: 1, stun: 2 }); }); await wait(150); ok('盾兵：跳「盾開了」、沒有「破盾！」', await p.evaluate(() => Notice.shield.length === 1 && Notice.shield[0].open && !Fx.nums.some(n => n.v === '破盾！'))); await shot('shield_open', C);
await p.evaluate(() => { HINTS.forEach(h => { if (h.id !== 'shield') Hint.seen.add(h.id); }); Hint.cur = null; }); await wait(500); await shot('shield_hint', { x: 240, y: 40, width: 800, height: 90 });
await p.evaluate(() => { W.enemies = []; Notice.reset(); const me = playerBySlot(1); me.inv = 0; const e = FOE('mite', 34); hurtPlayer(me, 8, e); }); await wait(130); await shot('hurt_mite', C);
await p.evaluate(() => { const me = playerBySlot(1); W.enemies = []; Notice.reset(); me.inv = 0; me.armor = 50; hurtPlayer(me, 8, FOE('mite', 34)); me.armor = 0; }); await wait(130); await shot('hurt_armor', C);
await p.evaluate(() => { const me = playerBySlot(1); W.enemies = []; Notice.reset(); me.inv = 0; me.hp = me.maxhp; const e = FOE('bomber', 60); W.tele.push({ id: nid(), x: e.x, y: e.y, r: ENEMIES.bomber.blast, t: 0, dur: 0.05, dmg: ENEMIES.bomber.dmg, src: e.id, by: 'bomber', boom: e.id }); });
await wait(110); ok('爆屍：頭上寫名字和扣多少', await p.evaluate(() => Notice.hurts.length === 1 && Notice.hurts[0].n === ENEMIES.bomber.name && Notice.blasts.length === 1)); await shot('blast_1', C); await wait(120); await shot('blast_2', C); await wait(500); await shot('blast_3', C);

// 被兩隻、四隻打：一行一行往上疊，最多 3 行
await p.evaluate(() => { const me = playerBySlot(1); W.enemies = []; Notice.reset(); me.hp = me.maxhp; me.inv = 0; hurtPlayer(me, 6, FOE('mite', 40)); }); await wait(500);
await p.evaluate(() => { const me = playerBySlot(1); me.inv = 0; hurtPlayer(me, 16, FOE('charger', -46)); }); await wait(200); await shot('hurt_two', C); ok('被兩隻打：分兩行', await p.evaluate(() => Notice.hurts.length === 2 && Notice.hurts[0].row === 1 && Notice.hurts[1].row === 0));
await p.evaluate(() => { const me = playerBySlot(1); for (let i = 0; i < 3; i++) { me.inv = 0; hurtPlayer(me, 3, W.enemies[0]); } }); await wait(60); ok('被打：最多 3 行', await p.evaluate(() => Notice.hurts.length <= 3));

// 收尾打中、一輪打完停一下：真的按左鍵
const fin = async (n, row) => { await p.evaluate(row => { const me = playerBySlot(1); Notice.reset(); Fx.nums = []; W.enemies = []; Run.rows[1].left = row.map(makeCard); syncDeck(1); resetPile(me); Object.assign(me, { inv: 99, act: null, lcd: 0, owe: 0, hp: me.maxhp }); Hint.seen.delete('lap'); Hint.cur = null; for (const dx of [50, 80]) { const e = FOE('charger', dx); e.hp = e.maxhp = 900; e.stun = 9; } }, row);
  await p.mouse.move(800, 300); await p.mouse.down(); const hit = await p.waitForFunction(() => Fx.nums.some(n => n.fin), { timeout: 6000, polling: 'raf' }).then(() => 1, () => 0); await p.mouse.up(); await wait(70); await shot(n, C); ok(`${n}：收尾的數字帶串色`, hit, await p.evaluate(() => Fx.nums.filter(n => n.fin).map(n => n.fin + n.v + (n.fl ? '大' : '')).join())); };
await fin('fin_R', ['zap', 'zap']); await fin('fin_B', ['chasecut', 'chasecut']); await fin('fin_Y', ['whirl', 'whirl']);
await p.evaluate(() => { const me = playerBySlot(1); Run.rows[1].left = ['dagger', 'dagger'].map(makeCard); syncDeck(1); resetPile(me); me.act = null; me.lcd = 0; W.enemies = []; Hint.seen.add('shield'); Hint.seen.delete('lap'); Hint.cur = null; }); await p.mouse.down(); const lap = await p.waitForFunction(() => playerBySlot(1).lcdWhy === 'lap' && playerBySlot(1).lcd > 0.1 && !playerBySlot(1).act, { timeout: 5000, polling: 'raf' }).then(() => 1, () => 0); await p.mouse.up(); await wait(60);
ok('打完一輪：記得為什麼停', lap); await shot('lap', { x: 400, y: 540, width: 480, height: 180 }); await wait(400); ok('打完一輪：上方教一次', await p.evaluate(() => !!Hint.cur && Hint.cur.id === 'lap')); await shot('lap_hint', { x: 340, y: 40, width: 600, height: 90 });

// 5. 結算
await p.evaluate(() => { const me = playerBySlot(1); me.inv = 0; me.dInv = 0; hurtPlayer(me, 9999, FOE('charger', 40)); }); await wait(4500);
t = await p.evaluate(() => document.body.innerText); ok('結算：打倒你的', /打倒你的\s*\S+/.test(t), (t.match(/打倒你的\s*\S+/) || [''])[0].replace(/\s+/, ' ')); await shot('end');
ok('沒有頁面錯誤', !errors.length, errors.join('\n')); console.log(bad.length ? `沒過 ${bad.length} 項` : '全部通過'); await browser.close(); process.exit(bad.length ? 1 : 0);
