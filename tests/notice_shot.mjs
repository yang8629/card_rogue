// 「讓人看懂」的畫面截圖（tests/out/notice_*.png）：收尾牌子的說明、盾兵、自己被打、爆屍炸開、結算、地圖、左邊東西浮在上方的說明
//   node notice_shot.mjs
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { pickFirst, quickStart } from './first.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), errors = [], bad = [];
const ok = (n, c, info = '') => { console.log(`${c ? '✓' : '✗'} ${n}${info !== '' ? '　' + info : ''}`); if (!c) bad.push(n); };
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'], defaultViewport: { width: 1280, height: 720, deviceScaleFactor: 1 } });
const p = await browser.newPage(); p.on('pageerror', e => errors.push(String(e.stack || e)));
await p.goto(pathToFileURL(path.join(here, '..', 'index.html')).href); await wait(700);
await quickStart(p, 'blade'); await pickFirst(p);
await wait(800);
const shot = (n, clip) => p.screenshot({ path: path.join(OUT, `notice_${n}.png`), clip });
const text = s => p.evaluate(s => [...document.querySelectorAll(s)].map(e => e.innerText.replace(/\s+/g, ' ').trim()).join('｜'), s);
const rect = (s, i = 0) => p.evaluate((s, i) => { const r = document.querySelectorAll(s)[i].getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, b: r.bottom }; }, s, i);
const over = async (s, i = 0) => { await p.mouse.move(2, 2); await p.evaluate((s, i) => document.querySelectorAll(s)[i].scrollIntoView({ block: 'nearest' }), s, i); await wait(150); const r = await rect(s, i); await p.mouse.move(r.x + r.w / 2, r.y + r.h / 2); await wait(120); return r; };

// 1. 收尾牌子
await p.evaluate(() => { const r = Run.rows[1]; r.left = ['dagger', 'pounce', 'chasecut', 'zap'].map(makeCard); r.bag = []; Run.offers[1] = []; syncDeck(1); Run.changed(); RoomUI.open(null); }); await wait(400);
await over('#panel .qfin'); let t = (await text('#ltip')) || (await text('#panel .hand-info'));   // 下面那格放得下就寫在那格，放不下才浮在上方
ok('收尾牌子：說明寫怎麼算、約多少', t.includes('加起來 × 35%') && t.includes('再多 1 招藍 → 60%'), t); ok('收尾牌子：這一串 2 張亮框', await p.evaluate(() => document.querySelectorAll('.qs.chain').length) === 2);
ok('收尾牌子：矮視窗整段看得到', await p.evaluate(() => { const r = (document.getElementById('ltip') || document.querySelector('#panel .hand-info')).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })); await shot('chain', { x: 600, y: 0, width: 680, height: 720 });
await p.evaluate(() => { const r = Run.rows[1]; r.left = ['dagger', 'pounce', 'chasecut', 'zap', 'zap', 'pounce', 'chasecut'].map(makeCard); syncDeck(1); Run.changed(); RoomUI.refresh(); }); await wait(300);
const bagX = (await rect('#panel .ov-bag')).x, clipL = await p.evaluate(() => [...document.querySelectorAll('.qfin')].map(q => q.getBoundingClientRect().left)); ok('收尾牌子：在行首也不超出面板', clipL.every(x => x >= bagX), clipL.map(Math.round).join());
await shot('chain_row', { x: 600, y: 120, width: 680, height: 420 });
await p.evaluate(() => { const r = Run.rows[1]; r.left = ['dagger', 'zap', 'zap', 'storm'].map(makeCard); syncDeck(1); Run.changed(); RoomUI.refresh(); }); await over('#panel .qfin'); await shot('chain_aa', { x: 600, y: 120, width: 680, height: 420 });
for (const [n, sel, w] of [['aa_tag', '#panel .aatag', '第 2 張多打一下，傷害 20%'], ['aa_clasp', '#panel .aaclasp', '再接 1 張同一招']]) { await over(sel); const q = (await text('#ltip')) || (await text('#panel .hand-info')); ok(`${n}：停著有說明`, q.includes('多一下') && q.includes('連放') && q.includes(w), q); await shot(n, { x: 600, y: 0, width: 680, height: 720 }); }
ok('連放的多一下算進約幾點', await p.evaluate(() => { const L = Run.rows[1].left, d = realDmg(L[1], playerBySlot(1), false, null, 'blade', L); return finAbout([L[1].u, L[2].u, L[3].u], 'R', L) === Math.round((d * 2 + Math.round(d * CFG.FINISH.aa.part) + realDmg(L[3], playerBySlot(1), false, null, 'blade', L)) * finPct(2, 'R')); }), await text('#panel .qfin'));
const tox = await p.evaluate(() => { const at = ch => { Run.chars[1] = ch; RoomUI.refresh(); const s = document.querySelector('#panel .fbc').innerText + '｜' + document.querySelector('#panel .qfin').innerText.replace(/\s+/g, ''); Run.chars[1] = 'blade'; return s; }; return [at(CHAR_IDS.find(c => FIN_KIT[c].R.tox)), at('blade')]; });
ok('祕術師紅寫毒，其他寫大概打幾點', /疊 \d+[^層]*層毒.*｜疊毒$/.test(tox[0]) && /多打 \d+.*｜砸\d+$/.test(tox[1]), tox.join('　')); await p.evaluate(() => RoomUI.refresh());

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
// 按 E 的距離：離中間 140 就打得開，160 還不行
{ const near = await p.evaluate(() => { const me = playerBySlot(1), r = myRoom(), m = roomMid(r), c = [me.x, me.y], L = [140, 160].map(d => { Object.assign(me, { x: m.x, y: m.y + d }); return !!nearObj(me); }); [me.x, me.y] = c; return L; }); ok('離東西 140 就能按 E，160 不行', near[0] && !near[1], near.join()); }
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
await p.evaluate(() => { window.E1 = FOE('shield', 90); hitEnemy(E1, 10, 1, { from: playerBySlot(1) }); }); await wait(120); ok('盾兵：背後畫箭頭', await p.evaluate(() => Notice.backs.has(E1.id))); ok('盾兵：跳「擋住」', await p.evaluate(() => Notice.shield.length === 1 && !Notice.shield[0].open)); await shot('shield_block', C); await wait(500);
await p.evaluate(() => { hitEnemy(E1, 10, 1, { from: playerBySlot(1), breakShield: 1, stun: 2 }); }); await wait(150); ok('盾兵：跳「盾開了」、沒有「破盾！」', await p.evaluate(() => Notice.shield.length === 1 && Notice.shield[0].open && !Fx.nums.some(n => n.v === '破盾！'))); await shot('shield_open', C);
await p.evaluate(() => { HINTS.forEach(h => { if (h.id !== 'shield') Hint.seen.add(h.id); }); Hint.cur = null; }); await wait(500); await shot('shield_hint', { x: 240, y: 40, width: 800, height: 90 });
await p.evaluate(() => { W.enemies = []; Notice.reset(); const me = playerBySlot(1); me.inv = 0; const e = FOE('mite', 34); hurtPlayer(me, 8, e); }); await wait(130); await shot('hurt_mite', C);
await p.evaluate(() => { const me = playerBySlot(1); W.enemies = []; Notice.reset(); me.inv = 0; me.armor = 50; hurtPlayer(me, 8, FOE('mite', 34)); me.armor = 0; }); await wait(130); await shot('hurt_armor', C);
await p.evaluate(() => { const me = playerBySlot(1); W.enemies = []; Notice.reset(); me.inv = 0; me.hp = me.maxhp; const e = FOE('bomber', 60); W.tele.push({ id: nid(), x: e.x, y: e.y, r: ENEMIES.bomber.blast, t: 0, dur: 0.05, dmg: ENEMIES.bomber.dmg, src: e.id, by: 'bomber', boom: e.id }); });
await wait(110); ok('爆屍：頭上寫名字和扣多少', await p.evaluate(() => Notice.hurts.length === 1 && Notice.hurts[0].n === ENEMIES.bomber.name && Notice.blasts.length === 1)); await shot('blast_1', C); await wait(120); await shot('blast_2', C); await wait(500); await shot('blast_3', C);

// 被不同的怪打：一行一行往上疊；同種怪合成一行，最多 2 行
await p.evaluate(() => { const me = playerBySlot(1); W.enemies = []; Notice.reset(); me.hp = me.maxhp; me.inv = 0; hurtPlayer(me, 6, FOE('mite', 40)); }); await wait(500); ok('只有一隻小怪在旁邊：不描自己', await p.evaluate(() => Notice.selfT < 0));
await p.evaluate(() => { const me = playerBySlot(1); me.inv = 0; hurtPlayer(me, 16, FOE('charger', -46)); }); await wait(200); await shot('hurt_two', C); ok('被兩隻打：分兩行', await p.evaluate(() => Notice.hurts.length === 2 && Notice.hurts[0].row === 1 && Notice.hurts[1].row === 0));
await p.evaluate(() => { const me = playerBySlot(1); for (let i = 0; i < 3; i++) { me.inv = 0; hurtPlayer(me, 3, W.enemies[0]); } }); await wait(60); { const H = await p.evaluate(() => Notice.hurts.map(h => [h.n, h.v, h.no, +h.row.toFixed(2), +h.t.toFixed(2)])); ok('被打：最多 2 行', H.length === 2 && H[1][1] >= 15 && H[1][1] <= 20 && H[1][3] === 0, JSON.stringify(H)); }

// 收尾打中、一輪打完停一下：真的按左鍵
const fin = async (n, row) => { await p.evaluate(row => { const me = playerBySlot(1); Notice.reset(); Fx.nums = []; W.enemies = []; Run.rows[1].left = row.map(makeCard); syncDeck(1); resetPile(me); Object.assign(me, { inv: 99, act: null, lcd: 0, owe: 0, hp: me.maxhp }); Hint.seen.delete('lap'); Hint.cur = null; for (const dx of [50, 80]) { const e = FOE('charger', dx); e.hp = e.maxhp = 900; e.stun = 9; } }, row);
  await p.mouse.move(800, 300); await p.mouse.down(); const hit = await p.waitForFunction(() => Fx.nums.some(n => n.fin), { timeout: 6000, polling: 'raf' }).then(() => 1, () => 0); await p.mouse.up(); await wait(70); await shot(n, C); ok(`${n}：收尾的數字帶串色`, hit, await p.evaluate(() => Fx.nums.filter(n => n.fin).map(n => n.fin + n.v + (n.fl ? '大' : '')).join())); };
await fin('fin_R', ['zap', 'storm']); await fin('fin_B', ['chasecut', 'swat']); await fin('fin_Y', ['whirl', 'toss']);
await p.evaluate(() => { const me = playerBySlot(1); Run.rows[1].left = ['dagger', 'dagger'].map(makeCard); syncDeck(1); resetPile(me); me.act = null; me.lcd = 0; W.enemies = []; Hint.seen.add('shield'); Hint.seen.delete('lap'); Hint.cur = null; }); await p.mouse.down(); const lap = await p.waitForFunction(() => playerBySlot(1).lcdWhy === 'lap' && playerBySlot(1).lcd > 0.1 && !playerBySlot(1).act, { timeout: 5000, polling: 'raf' }).then(() => 1, () => 0); await p.mouse.up(); await wait(60);
ok('打完一輪：記得為什麼停', lap); await shot('lap', { x: 400, y: 540, width: 480, height: 180 }); await wait(400); ok('打完一輪：上方教一次', await p.evaluate(() => !!Hint.cur && Hint.cur.id === 'lap')); await shot('lap_hint', { x: 340, y: 40, width: 600, height: 90 });

// 祕術師：怪圍住自己、小圖底下的字、引爆好了圈裡有毒的怪、藍收尾留瓶／炸開／收攏
await p.evaluate(() => { const me = playerBySlot(1); window.ALCH = row => { Run.chars[1] = me.char = 'alch'; Notice.reset(); Fx.nums = []; Fx.anims = []; W.enemies = []; W.dummies = []; Run.rows[1].left = row.map(makeCard); syncDeck(1); resetPile(me); Object.assign(me, { inv: 0, act: null, lcd: 0, owe: 0, cd: 0, finQ: [], strk: null }); Hint.cur = null; for (const h of ['alch', 'lap']) Hint.seen.add(h); }; ALCH(['knife', 'chaseknife', 'knife']); });
await wait(200); await shot('pip_3', C); await p.mouse.move(800, 300); await p.evaluate(() => { const me = playerBySlot(1); const q = me.pile.slice(); finCard(me, q[0].card ? q[0].card.u : q[0].u); finCard(me, q[1].card ? q[1].card.u : q[1].u); me.pile.splice(0, 2); }); await wait(120); ok('小圖：最後一張', await p.evaluate(() => { const m = playerBySlot(1), s = FinUI.state(m, peekCards(m, 1)[0].card); return !!s && s.last; })); await shot('pip_1', C);
await p.evaluate(() => { ALCH(['vial']); for (const [t, x, y, q] of [['mite', -26, 6, 3], ['mite', 24, 10, 4], ['charger', 8, 26, 2], ['mite', -4, -22, 5], ['charger', 150, 30, 3], ['charger', 150, -60, 0]]) { const e = FOE(t, x); Object.assign(e, { y: e.y + y, poison: q, stun: 9, hp: 900, maxhp: 900 }); } }); await wait(150); await shot('crowd', C); ok('怪圍住：描自己', await p.evaluate(() => Notice.selfT > 0)); await p.evaluate(() => { W.enemies.splice(0, 4); }); await wait(80); await shot('det_ring', C);
await p.evaluate(() => { ALCH(['knife', 'chaseknife']); for (const [x, y] of [[50, 0], [130, 45], [120, -60]]) { const e = FOE('charger', x); Object.assign(e, { y: e.y + y, stun: 9, hp: 900, maxhp: 900 }); } window.VT = -1; const f = () => { const a = Fx.anims.find(a => a.sx != null); VT = a ? a.t : VT; if (!window.VEND) requestAnimationFrame(f); }; f(); }); await p.mouse.move(800, 330); await p.mouse.down(); const W2 = { x: 420, y: 170, width: 640, height: 330 };
for (const [n, t] of [['vial_1', 0.02], ['vial_2', 0.2], ['vial_3', 0.38], ['vial_4', 0.65]]) { const hit = await p.waitForFunction(t => VT >= t, { polling: 'raf', timeout: 6000 }, t).then(() => 1, () => 0); if (n === 'vial_1') await p.mouse.up(); ok(`祕術師藍 ${n}`, hit, String(await p.evaluate(() => VT))); await p.screenshot({ path: path.join(OUT, `notice_${n}.png`), clip: W2 }); }
await p.evaluate(() => { window.VEND = 1; const me = playerBySlot(1); Run.chars[1] = me.char = 'blade'; W.enemies = []; Notice.reset(); }); await wait(300);

// 打完房間按 Tab 拿獎勵：門還沒開就按、剛好自己跳出來時按，選牌畫面都要開著
for (const when of ['門還沒開就按', '自己跳出來的同一瞬間按']) {   // 開新的一局，房間流程才是真的
  const q = await browser.newPage(); q.on('pageerror', e => errors.push(String(e.stack || e))); await q.goto(pathToFileURL(path.join(here, '..', 'index.html')).href); await wait(700);
  await quickStart(q, 'alch'); await wait(600); await pickFirst(q);
  await q.evaluate(() => { const me = playerBySlot(1); enterRoom(me, Run.rooms.find(x => x.kind === 'fight').id, null); setInterval(() => { me.inv = 9; W.pending = []; for (const e of W.enemies) if (!e.dead) { e.hp = 0; checkDeath(e); } }, 50); });
  await q.waitForFunction(auto => { const r = myRoom(); return auto ? RoomUI.on : r && ROOM_FLOW[r.kind] && ROOM_FLOW[r.kind][r.step] === 'after'; }, { polling: 'raf', timeout: 20000 }, when[0] === '自'); await q.keyboard.press('Tab'); await wait(2500);
  ok(`拿獎勵按 Tab：${when}，選牌畫面開著`, await q.evaluate(() => RoomUI.on && Run.offers[1].length > 0)); await q.close(); }
await p.bringToFront();

// 王衝很快：白邊的小圖要跟著這一幀的位置（不然頭被切掉）
for (const kind of ['mother', 'worm']) { const d = await p.evaluate(kind => { const me = playerBySlot(1); W.enemies = []; spawnBoss(kind); const B = W.boss, D0 = drawOutlined; Object.assign(B, { x: me.x + 60, y: me.y - 40 }); renderFight(1 / 60); let at = null; drawOutlined = function (c, k, v, ...a) { if (k === 'boss') at = { x: v.x, y: v.y }; return D0(c, k, v, ...a); }; B.x += 60; renderFight(1 / 60); drawOutlined = D0; const v = viewPos(B), r = at && Math.hypot(at.x - v.x, at.y - v.y); W.boss = null; return r; }, kind); ok(`王的白邊跟得上：${kind}`, d != null && d < 0.01, String(d)); }

// 右鍵記顏色的說明：打架中不跳，那間清完才跳（顏色清完就沒了也看滿 9 秒）；竊影者還能「衝回去」的時候圓鈕不亮顏色。開新的一局，房間流程才是真的
{ const q = await browser.newPage(); q.on('pageerror', e => errors.push(String(e.stack || e))); await q.goto(pathToFileURL(path.join(here, '..', 'index.html')).href); await wait(700); await quickStart(q, 'blade'); await wait(600); await pickFirst(q);
  const see = () => q.evaluate(() => [Hint.cur && Hint.cur.id, RmbFx.col, rmbColOf(playerBySlot(1)), roomCalm(myRoom())]), snap = (n, clip) => q.screenshot({ path: path.join(OUT, `notice_${n}.png`), clip }), B = { x: 560, y: 560, width: 300, height: 160 };
  await q.evaluate(() => { const me = playerBySlot(1); HINTS.forEach(h => { if (h.id !== 'rmbcol') Hint.seen.add(h.id); }); Hint.seen.delete('rmbcol'); Hint.cur = null; enterRoom(me, Run.rooms.find(x => x.kind === 'fight').id, null); setInterval(() => { me.inv = 9; W.pending = window.DIE ? [] : W.pending; for (const e of W.enemies) if (window.DIE && !e.dead) { e.hp = 0; checkDeath(e); } }, 50); });
  await q.waitForFunction(() => W.enemies.length > 0, { polling: 'raf', timeout: 20000 });
  await q.evaluate(() => { Object.assign(playerBySlot(1), { cd: 0, recast: null, rmbC: { c: 'R', id: 1 } }); }); await wait(300); const a = await see(); await snap('rmb_lit', B);
  await q.evaluate(() => { const me = playerBySlot(1); me.recast = { t: 3, x: me.x - 60, y: me.y, rm: me.room }; }); await wait(200); const b = await see(); await snap('rmb_back', B);
  await q.evaluate(() => { playerBySlot(1).recast = null; }); await wait(200); const c = await see();
  ok('右鍵顏色的說明：打架中不跳', !a[0] && a[2] === 'R' && !a[3] && !c[0], JSON.stringify(a)); ok('「衝回去」的時候圓鈕不亮顏色，回到突進斬再亮', a[1] === 'R' && b[1] === '' && b[2] === 'R' && c[1] === 'R', [a[1], b[1], c[1]].join());
  await q.evaluate(() => { window.DIE = 1; }); await q.waitForFunction(() => roomCalm(myRoom()), { polling: 'raf', timeout: 20000 }); await q.evaluate(() => { Run.offers[1] = []; RoomUI.auto = false; RoomUI.close(); }); await wait(500); const d = await see(); await snap('rmbcol_hint', { x: 140, y: 40, width: 1000, height: 90 }); await wait(6500); const e = await see(); await wait(3000); const f = await see();
  ok('右鍵顏色的說明：那間清完才跳，顏色沒了也看滿 9 秒', d[0] === 'rmbcol' && !d[2] && e[0] === 'rmbcol' && f[0] !== 'rmbcol', JSON.stringify([d, e, f])); await q.close(); await p.bringToFront(); }

// 新手試玩：開局「出發」、強化格、東西被框蓋住挪鏡頭、怪在框底下變淡。開新的一局
{ const q = await browser.newPage(); q.on('pageerror', e => errors.push(String(e.stack || e))); await q.goto(pathToFileURL(path.join(here, '..', 'index.html')).href); await wait(700); await quickStart(q, 'blade'); await wait(900);
  const snap = (n, clip) => q.screenshot({ path: path.join(OUT, `notice_${n}.png`), clip }), go = () => q.evaluate(() => [RoomUI.on, document.querySelectorAll('#panel .go1').length].join()), cells = () => q.evaluate(() => [document.querySelectorAll('#panel .hcells i').length, document.querySelectorAll('#panel .hcells i.on').length, document.querySelectorAll('#panel .bchip').length, document.querySelectorAll('#panel .hole').length].join());
  await q.evaluate(() => { HINTS.forEach(h => Hint.seen.add(h.id)); Hint.cur = null; }); const g0 = await go(); await q.keyboard.press('1'); await wait(700); const g1 = await go(), c0 = await cells(); await snap('go1');
  await q.click('#panel .go1'); await wait(300); const g2 = await go(); await q.evaluate(() => { const r = Run.rooms.find(x => x.kind === 'fight'); r.cleared = 1; r.step = 99; enterRoom(playerBySlot(1), r.id, null); RoomUI.open(null); }); await wait(300); const g3 = await go();
  ok('開局選完第一張：一顆大的「出發」，按了關掉；別間沒有', g0 === 'true,0' && g1 === 'true,1' && g2.startsWith('false') && g3 === 'true,0', [g0, g1, g2, g3].join(' '));
  await q.evaluate(() => { Run.rows[1].left = ['dagger', 'zap', 'zap'].map(makeCard); syncDeck(1); for (const id of Object.keys(BOOSTS).slice(0, 2)) gainCard(1, makeBoost(id, 1)); const R1 = Run.rows[1]; rowOp(1, 'place', { u: R1.bag.filter(isBoost)[0].u, on: R1.left[1].u, z: 'left' }); RoomUI.refresh(); }); await wait(300); const c1 = await cells();
  const at = await q.evaluate(() => { const r = document.querySelector('#panel .bbag .bc').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); await q.mouse.move(...at); await q.mouse.down(); await q.mouse.move(at[0] - 30, at[1] - 60, { steps: 4 }); await wait(200); const c2 = await cells(); await snap('cells_drag'); await q.mouse.move(at[0], at[1], { steps: 4 }); await q.mouse.up(); await wait(200);
  ok('強化格：沒拿過不寫、牌上沒空格；插一張亮一塊；拖著強化每張（含右鍵）才多一格虛線', c0 === '0,0,0,0' && c1 === '3,1,1,0' && c2 === '3,1,1,4', [c0, c1, c2].join(' ')); await q.evaluate(() => RoomUI.close());
  // 寶箱在下面的框後面：鏡頭挪到露出來；滑鼠指的世界位置跟畫面一致；開過就放掉；人和東西的位置都沒動
  const cam = await q.evaluate(async () => { const r = myRoom(), m = playerBySlot(1), W8 = ms => new Promise(z => setTimeout(z, ms)); r.kind = 'chest'; r.used = {}; terrain().pil[r.id] = []; const o = roomMid(r), draw = renderFight; renderFight = function (...a) { m.x = o.x - 10; m.y = o.y - 440; return draw(...a); }; R.cam = null; BossCam.x = BossCam.y = 0;
    await W8(1800); const s = R.toScreen(o.x, o.y), w = R.toWorld(s.x, s.y), y = BossCam.y; const mid = { sy: s.y, top: innerHeight - HUD_H(), y, err: Math.hypot(w.x - o.x, w.y - o.y), me: [m.x - o.x, m.y - o.y].join() }; r.used[1] = 1; await W8(1800); mid.off = BossCam.y; r.used = {}; await W8(1500); window.DRAW = draw; return mid; }); await snap('cam_chest');
  ok('寶箱被下面的框蓋住：鏡頭挪到看得到，瞄準不歪，開過就放掉', cam.y > 5 && cam.sy < cam.top && cam.err < 1 && Math.abs(cam.off) < 2, JSON.stringify(cam));
  // 怪在框底下：只淡那一塊；自己站在底下不淡
  const fade = await q.evaluate(async () => { const r = myRoom(), m = playerBySlot(1), W8 = ms => new Promise(z => setTimeout(z, ms)); r.kind = 'fight'; r.cleared = 0; r.step = 1; W.room = r.id; W.stepOn = true; W.stepT = -1e9; W.pending = []; W.enemies = []; const o = roomMid(r), e = spawnEnemy('mite', o.x, o.y); e.spawnT = 0; let foe = null; m.inv = 99;
    const draw = window.DRAW; renderFight = function (...a) { m.x = o.x; m.y = o.y; e.stun = 9; const w = foe ? R.toWorld(...foe) : { x: o.x + 120, y: o.y }; e.x = w.x; e.y = w.y; return draw(...a); }; const al = async f => { foe = f; await W8(600); return ['room', 'mini', 'deck', 'card', 'rmb', 'dash', 'pot'].filter(k => FoeFade.m[k] && FoeFade.m[k].k > 0.9).join('+'); };
    const H = innerHeight, out = [await al(null), await al([innerWidth / 2, safeY() + 40]), await al([innerWidth - safeX() - 60, safeY() + 90]), await al([innerWidth / 2 + 70 , H - safeY() - 60])]; return out; }); await snap('foe_fade');
  const fn = await q.evaluate(() => { const r = myRoom(), at = (on, t) => { FENCE_ST[r.id] = { on, t }; return fenceK(r); }, a = at(true, W.t + 60), b = at(false, W.t + 60); r.step = 99; W.room = null; const c = at(false, W.t + 60), d = at(true, W.t + 60); delete FENCE_ST[r.id]; return [a, b, c, d].join(); });
  ok('柵欄：上一局留下的時間不算，打架中立著、打完沒有', fn === '1,1,0,0', fn);
  ok('怪在框底下：只淡那一塊', fade[0] === '' && fade[1] === 'room' && fade[2] === 'mini' && fade[3].includes('rmb') && !fade[3].includes('deck') && !fade[3].includes('pot'), JSON.stringify(fade)); await q.close(); await p.bringToFront(); }

// 5. 結算
await p.evaluate(() => { const me = playerBySlot(1); me.inv = 0; me.dInv = 0; hurtPlayer(me, 9999, FOE('charger', 40)); }); await wait(4500);
t = await p.evaluate(() => document.body.innerText); ok('結算：打倒你的', /打倒你的\s*\S+/.test(t), (t.match(/打倒你的\s*\S+/) || [''])[0].replace(/\s+/, ' ')); await shot('end');
// 結算：牌多、4 人、視窗矮
for (const [n, h, k, team] of [['end_3', 720, 3], ['end_10', 720, 10], ['end_4p', 720, 10, 1], ['end_low', 520, 10], ['end_low4', 520, 10, 1]]) {
  await p.setViewport({ width: 1280, height: h, deviceScaleFactor: 1 }); const q = await p.evaluate((k, team) => { const row = ['vial', 'knife', 'chaseknife', 'bigvial', 'fog', 'plague', 'toxmine', 'signal', 'primer', 'pullvial'].slice(0, k).map(makeCard), me = W.players[0]; me.char = 'alch'; W.players.length = 1;
    if (team) for (let i = 2; i <= 4; i++) { W.players.push(Object.assign({}, me, { slot: i, name: '隊友' + i, color: CFG.COLORS[i - 1] })); W.stats[i] = W.stats[1]; } for (const x of W.players) { Run.rows[x.slot] = Object.assign({}, Run.rows[1], { left: row }); syncDeck(x.slot); } UI.result(); const o = $('result'); o.scrollTop = 0;
    const box = e => e.getBoundingClientRect(), r = { top: box($('resTitle')).top, bar: box($('again')).bottom, w: o.scrollWidth <= o.clientWidth, note: getComputedStyle($('resNote')).display !== 'none', img: [...o.querySelectorAll('.arts img')].filter(i => i.offsetWidth).every(i => (i.closest('.rb') ? [30, 48].includes(i.offsetWidth) && getComputedStyle(i).objectFit === 'cover' : i.offsetWidth === 54) && box(i).right <= box(i.closest('.rp')).right) }; o.scrollTop = 1e4; r.end = box($('resTable')).bottom; r.fit = o.scrollHeight <= o.clientHeight && r.end <= box($('again')).top; o.scrollTop = 0; W.players.length = 1; return r; }, k, team);
  await wait(300); ok(`結算 ${n}：不用捲就全部看得到，按鈕不蓋牌`, q.fit && q.top >= 0 && q.bar <= h && q.end <= h && q.w && q.img && q.note === !!team, JSON.stringify(q)); await shot(n); }
ok('沒有頁面錯誤', !errors.length, errors.join('\n')); console.log(bad.length ? `沒過 ${bad.length} 項` : '全部通過'); await browser.close(); process.exit(bad.length ? 1 : 0);
