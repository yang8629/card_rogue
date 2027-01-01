// 兩個 Chrome 分頁真的連線（PeerJS 公用伺服器，要有網路）：
//   選角色 → 兩邊同一張地圖 → 隊友走進門、全隊倒數一起過去 → 隊友翻牌出招（房主算傷害、易傷算誰的）→ 飛出去的刀光也算 →
//   守墓騎士衝撞（戰吼升級）只給自己力量 → 吃隊友的易傷算「幫隊友多打」→ 清完兩邊都拿金幣 → 隊友按 E 開寶箱、在自己面板選牌，房主那邊牌組跟著變 →
//   隊友在加格台加一格 → 隊友對裂牆揮刀打開密室 → 王 → 隊友跳進洞、兩邊到第 2 層 → 結算 → 再打一次
//   node coop.mjs
import puppeteer from 'puppeteer-core';
import { be } from './first.mjs';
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
  page.on('pageerror', e => errors.push(name + ': ' + (e.stack || e)));
  await page.goto(GAME); await wait(500); await page.click('#title'); await wait(100);
  await page.evaluate(n => { const el = document.getElementById('name'); el.value = n; el.dispatchEvent(new Event('input')); }, name);
  return page;
}
const host = await open('守墓騎士'), mate = await open('竊影者');
await host.click('#hostBtn'); await be(host, 'guard');
let code = '';
for (let i = 0; i < 40 && !code; i++) { await wait(250); code = await host.evaluate(() => Net.peer && Net.peer.open ? Net.code : ''); }
check(!!code, '房主開房（房號 ' + code + '）');
await mate.type('#code', code); await mate.click('#joinBtn');
let n = 0;
for (let i = 0; i < 60 && n < 2; i++) { await wait(250); n = await host.evaluate(() => Lobby.list.length); }
check(n === 2, '隊友加入，大廳有 2 人');
// 小屋：隊友出現在門邊；隊友換角色，兩邊都當場變；隊友變強只花自己的；兩邊看到同一支拉桿；一個人站門口不會走，兩個都到才倒數
const hut = pg => pg.evaluate(() => ({ hut: !!Run.hut, room: myRoom().kind, who: W.players.map(p => p.char).join(), n: W.players.length, hp: W.players.map(p => p.maxhp).join(), grade: Run.hut && Run.hut.grade, y: Math.round(playerBySlot(2).y) }));
await wait(800); let H = [await hut(host), await hut(mate)]; check(H.every(q => q.hut && q.room === 'hut' && q.n === 2) && H[1].y < 420, '兩邊都站在小屋裡，隊友在門邊：' + JSON.stringify(H));
await be(mate, 'great'); await wait(500); H = [await hut(host), await hut(mate)]; check(H.every(q => q.who === 'guard,great'), '隊友換角色，兩邊當場都變：' + H.map(q => q.who).join('／'));
await mate.evaluate(() => { Save.d.souls = 350; Save.buy('hp'); Save.buy('hp'); Lobby.sendMine(); }); await be(mate, 'blade'); await wait(500); H = [await hut(host), await hut(mate)];
const hp0 = await host.evaluate(() => [Math.round(CHARS.guard.hp * 1.1), Math.round(CHARS.blade.hp * 1.2)].join()); check(H.every(q => q.hp === hp0) && await host.evaluate(() => Save.d.souls === 0 && !Save.d.up.hp), `隊友血變強 2 級，房主補到一半（1 級），花的是隊友自己的魂：${H.map(q => q.hp).join('／')}`);
await host.evaluate(() => { Save.d.top = 2; Lobby.sendMine(); HutUI.use({ k: 'lever' }); }); await mate.evaluate(() => HutUI.use({ k: 'lever' })); await wait(400); H = [await hut(host), await hut(mate)]; check(H.every(q => q.grade === 1), '難度房主拉、兩邊一樣，隊友拉不動：' + H.map(q => q.grade).join('／'));
await host.evaluate(() => { HutUI.use({ k: 'lever' }); HutUI.use({ k: 'lever' }); });
const toGate = pg => pg.evaluate(() => { const q = inRoom(Run.rooms[0], HUT.gate.x, HUT.gate.y + 20), p = playerBySlot(Net.mySlot); p.x = q.x; p.y = q.y; });
await toGate(mate); await wait(3000); check((await hut(host)).hut, '只有隊友在門口：不會開始');
await toGate(host); await wait(1000); const go = await mate.evaluate(() => W.hutT); check((await hut(host)).hut && go > 0.3, `兩個都到門口：倒數，隊友也看得到（${go}）`); await wait(3000);
const st = await mate.evaluate(() => ({ screen: App.screen, chars: W.players.map(p => p.char), slot: Net.mySlot, mode: W.mode }));
check(st.screen === 'fight' && st.chars.join() === 'guard,blade' && st.slot === 2 && st.mode === 'fight', '隊友進入遊戲：' + JSON.stringify(st));
// 開局三選一：兩邊各自跳出來、各選各的（用按的），選了排在基本牌後面
const firstOf = pg => pg.evaluate(() => ({ on: RoomUI.on, ids: (Run.offers[Net.mySlot][0] || { list: [] }).list.map(c => c.id), t: document.getElementById('panel').innerText.includes('先湊這個顏色'), no: !!document.querySelector('#panel [data-pick="0,-1"]') }));
const f1 = await firstOf(host), f2 = await firstOf(mate); check(f1.on && f2.on && f1.t && f2.t && !f1.no && !f2.no && f1.ids.length === 3 && f2.ids.length === 3, '開局：兩邊自己跳出紅藍黃三選一、沒有「都不要」：' + JSON.stringify([f1, f2]));
await host.keyboard.press('1'); await mate.keyboard.press('2'); await wait(500);
const decks = pg => pg.evaluate(() => [1, 2].map(s => deckOf(s).map(c => c.id).join()).join('／')), want = `bash,${f1.ids[0]}／dagger,${f2.ids[1]}`;
check(await decks(host) === want && await decks(mate) === want, `開局：各選各的，兩邊看到一樣的牌組 ${want}`);
for (const pg of [host, mate]) await pg.evaluate(() => { Run.rows[1].left[1].id = 'shove'; Run.rows[2].left[1].id = 'zap'; for (const s of [1, 2]) { const c = Run.rows[s].left[1]; c.tr = CARDS[c.id].tr.slice(); syncDeck(s); } RoomUI.close(); });   // 後面照固定的牌組測
const mapOf = pg => pg.evaluate(() => JSON.stringify(Run.rooms.map(r => [r.kind, r.gx, r.gy])) + '@' + myRoom().id);
check(await mapOf(host) === await mapOf(mate), '兩邊是同一張地圖、在同一間房');
// 起點的練習木樁：隊友那邊收得到；隊友打它，房主算傷害（每人分開）、不算進統計，隊友那邊的牌照快照顯示自己的
{
  await mate.evaluate(() => { const d = W.dummies[0], me = playerBySlot(Net.mySlot); if (d) { me.x = d.x - 60; me.y = d.y; } }); await wait(500);   // 等鏡頭跟過去再算螢幕座標
  const d = await mate.evaluate(() => { const d = W.dummies[0]; if (!d) return null; const s = R.toScreen(d.x, d.y); return { x: s.x, y: s.y - 20 }; });
  check(!!d, '隊友那邊收得到起點的練習木樁');
  if (d) {
    await mate.mouse.move(d.x, d.y); await mate.mouse.down(); await wait(1500); await mate.mouse.up(); await wait(300);
    const h = await host.evaluate(() => ({ dps: W.dummies[0].dps, dmg: W.stats[2].dmg })), m = await mate.evaluate(() => W.dummies[0].dps[2] || 0);
    check(h.dps[2] > 0 && !h.dps[1] && !h.dmg && m > 0, `隊友打木樁：房主算到隊友的每秒傷害、不算進統計，隊友那邊看得到：${JSON.stringify(h)}／${m}`);
  }
}

// 隊友自己走進門（往戰鬥房）：只有隊友過去，房主留在起點；房主再走同一個門進去幫忙
const doorTo = (pg, kind) => pg.evaluate(k => openDoors(myRoom()).find(d => Run.rooms[myRoom().doors[d]].kind === k) || null, kind);
async function mateWalk(d) {
  await mate.evaluate(d => { const p = playerBySlot(Net.mySlot), dp = doorEnd(myRoom(), d); p.x = dp.x; p.y = dp.y; }, d);
}
await wait(800);
const d1 = await doorTo(mate, 'fight');
await mateWalk(d1); await wait(300);
await wait(1200);
const split = await Promise.all([host, mate].map(pg => pg.evaluate(() => W.players.map(p => Run.rooms[p.room].kind).join())));
const matePos = await mate.evaluate(d => { const p = playerBySlot(Net.mySlot), dp = doorPos(myRoom(), { n: 's', s: 'n', w: 'e', e: 'w' }[d]); return Math.round(Math.hypot(p.x - dp.x, p.y - dp.y)); }, d1);
check(split.every(x => x === 'start,fight'), '隊友走進門 → 只有隊友到戰鬥房、房主還在起點（兩邊看到的一樣）：' + split.join('／'));
check(matePos < 200, `隊友在自己的畫面站在進來的門口（離門 ${matePos}）`);
await wait(1200);
check(await host.evaluate(() => W.room != null && W.enemies.length > 0 && Run.rooms[W.room].kind === 'fight'), '隊友一個人開打：怪出來了');
await host.screenshot({ path: path.join(OUT, 'coop_先進去打_房主在起點.png') });
await mate.screenshot({ path: path.join(OUT, 'coop_先進去打_隊友在打.png') });
await host.evaluate(d => { const p = playerBySlot(1), dp = doorEnd(myRoom(), d); p.x = dp.x; p.y = dp.y; }, d1);
await wait(1200);
check(await mate.evaluate(() => W.players.every(p => p.room === W.room)), '房主走同一個門進來幫忙 → 兩人在同一間');

// 房主：不要自動生怪，在隊友前面放一隻很硬的測試怪
await host.evaluate(() => { { const r = fightRoom(); r.step = ROOM_FLOW[r.kind].indexOf('intro'); W.stepOn = true; W.stepT = -1e9; } W.enemies = []; W.pending = []; ENEMIES.mite.speed = 0; ENEMIES.mite.dmg = 0; for (const p of W.players) p.inv = 99; });
await mate.evaluate(() => { Object.assign(playerBySlot(2), inRoom(myRoom(), 800, 600)); });
await wait(400);
await host.evaluate(() => { Object.assign(playerBySlot(1), inRoom(fightRoom(), 760, 600)); const at = inRoom(fightRoom(), 860, 600), e = spawnEnemy('mite', at.x, at.y); e.hp = e.maxhp = 3000; e.spawnT = 0; e.id = 777; });
await wait(600);
// toScreen：整張地圖的位置；roomScreen：打架那間裡面的位置
const toScreen = (pg, x, y) => pg.evaluate((x, y) => R.toScreen(x, y), x, y);
const roomScreen = (pg, x, y) => pg.evaluate((x, y) => { const at = inRoom(fightRoom(), x, y); return R.toScreen(at.x, at.y); }, x, y);
// 衝刺：隊友按空白鍵衝，房主那邊看得到（揚塵、速度線、傾）；只算一次、起點終點跟隊友自己的一樣；換房主衝也一樣
for (const [who, me, see, slot] of [['隊友', mate, host, 2], ['房主', host, mate, 1]]) {
  await see.evaluate(slot => { const f = Dash.draw, L = window.__dash = []; Dash.draw = function (c, p, e, mine, dt) { f.call(this, c, p, e, mine, dt); if (p.slot !== slot) return; const D = this.m.get(slot); if (D.out < 0.3) { L.push({ n: D.n, out: D.out, x0: D.x0, x: D.x, y: D.y, lean: this.lean(p, null) }); if (D.on && D.T > 0.1 && !window.__shot) { window.__shot = 1; window.__need = 1; } } }; }, slot);
  const from = await me.evaluate(s => { const p = playerBySlot(s); const r = fightRoom(), at = [700, 600, 500, 400, 800, 300].map(y => inRoom(r, 600, y)).find(q => clearLine(q, r, q.x + 320, q.y, p.r + 4)) || inRoom(r, 600, 700); Object.assign(p, at); p.dashCd = 0; return Math.round(p.x); }, slot); await wait(500);
  await see.evaluate(() => { window.__dash.length = 0; });
  await me.keyboard.down('d'); await me.keyboard.press('Space', { delay: 50 }); await wait(120); await see.screenshot({ path: path.join(OUT, `coop_衝刺_${who}.png`) }); await me.keyboard.up('d'); await wait(700);
  const L = await see.evaluate(() => window.__dash), last = L[L.length - 1];
  check(L.length > 5 && new Set(L.map(d => d.n)).size === 1 && L.some(d => d.lean > 0) && Math.abs(last.x0 - from) < 40 && last.x - last.x0 > 90, `${who}衝刺，另一台看得到、只算一次：${L.length} 格、從 ${last && Math.round(last.x0 - from)} 到 ${last && Math.round(last.x - from)}`);
}
await mate.evaluate(() => { Object.assign(playerBySlot(2), inRoom(myRoom(), 800, 600)); }); await host.evaluate(() => { Object.assign(playerBySlot(1), inRoom(fightRoom(), 760, 600)); }); await wait(500);
// 隊友的牌組換成重斬（葬劍士的，上易傷）：翻牌出招、上易傷
await host.evaluate(() => { Run.decks[2] = [makeCard('heavy'), makeCard('heavy')]; Run.changed(); });
// pixelfx 特效：記兩邊觸發了哪些（隊友的打中在房主那邊算隊友的、畫淡；上易傷兩邊都閃）
const pfxSpy = pg => pg.evaluate(() => { const add = PFX.add, seen = window.__pfx = {}; PFX.add = function (k, x, y, o = {}) { const n = k + (o.mate ? '(隊友)' : ''); seen[n] = (seen[n] || 0) + 1; return add.call(this, k, x, y, o); }; const wa = WpnHits.add; WpnHits.add = function (...a) { const n = a[3] + (a[6] ? '(隊友)' : ''); seen[n] = (seen[n] || 0) + 1; return wa.apply(this, a); }; });   // 打中的樣子照武器（weapon_fx.js）
await pfxSpy(host); await pfxSpy(mate);
await wait(500);
let s = await roomScreen(mate, 860, 600);
await mate.mouse.move(s.x, s.y); await mate.mouse.down();
for (let i = 0; i < 8; i++) { await host.evaluate(() => { const e = Object.assign(enemyById(777), inRoom(fightRoom(), 860, 600)); e.kx = e.ky = 0; }); await wait(140); }
await mate.mouse.up(); await wait(400);
const e1 = await host.evaluate(() => { const e = enemyById(777); return { hp: Math.round(e.hp), vuln: +e.vuln.toFixed(1), vulnBy: e.vulnBy, played: W.stats[2].played }; });
check(e1.hp < 3000, `隊友在自己電腦翻牌出招，房主那邊的怪掉血（剩 ${e1.hp}）`);
check(e1.vulnBy === 2 && (e1.played.heavy || 0) > 0, `隊友的重斬：易傷算隊友上的、房主記到翻了幾張：${JSON.stringify(e1.played)}`);
{ const fh = await host.evaluate(() => window.__pfx), fm = await mate.evaluate(() => window.__pfx);
  check(fh['dagger(隊友)'] > 0 && fh.vuln > 0 && fm.dagger > 0 && !fm['dagger(隊友)'] && fm.vuln > 0, `隊友打中：房主畫隊友的打中火花（淡）、兩邊都閃易傷；隊友自己的火花不重複：${JSON.stringify(fh)}／${JSON.stringify(fm)}`); }
// 隊友走路的速度、要出重招：房主那邊收得到（怪的預判、往後跳用）；刺甲蟲的骨刺：隊友那邊認得出來
{ await mate.keyboard.down('a'); await wait(300); const v = await host.evaluate(() => (playerBySlot(2).mv || [])[0]); await mate.keyboard.up('a'); await wait(200);
  const s = await host.evaluate(() => { const q = playerBySlot(2), e = { x: q.x - 300, y: q.y - 200, r: 24, id: 780, type: 'spike' }; enemyShoot(e, -1.5, 5, 0, 6); Object.assign(W.eb[W.eb.length - 1], { x: q.x, y: q.y - 120, dmg: 0 }); return playerBySlot(2).mv; });
  let q = false; for (let i = 0; i < 20 && !q; i++) { await wait(50); q = await mate.evaluate(() => W.eb.some(x => x.by === 'spike')); }   // 位置剛好有石頭會很快消失：一收到就算
  await mate.evaluate(() => { window.__brew = brewing; brewing = p => { p.brew = 7; }; }); await wait(200); const b = await host.evaluate(() => playerBySlot(2).brew); await mate.evaluate(() => { brewing = window.__brew; });
  await host.evaluate(() => { W.eb = []; });
  check(v < -50 && Math.abs(s[0]) < 1 && b === 7 && q, `隊友走多快、要出重招，房主收得到；骨刺隊友認得：${v} ${s} ${b} ${q}`); }
// 小怪往後跳：隊友那邊也看得到牠離地
{ await mate.evaluate(() => { CFG.AI.hop.t = 1; }); await host.evaluate(() => { const at = inRoom(fightRoom(), 860, 450), e = spawnEnemy('mite', at.x, at.y); Object.assign(e, { hp: 1e5, maxhp: 1e5, spawnT: 0, id: 781 }); window.__hop = CFG.AI.hop.t; CFG.AI.hop.t = 1; Object.assign(e, { hopT: 1, hopA: 0 }); });
  await wait(350); const up = await mate.evaluate(() => hopUp(enemyById(781))); await wait(1000); const down = await mate.evaluate(() => hopUp(enemyById(781)));
  await host.evaluate(() => { CFG.AI.hop.t = window.__hop; W.enemies = W.enemies.filter(e => e.id !== 781); }); await mate.evaluate(() => { CFG.AI.hop.t = 0.25; }); check(up > 5 && down === 0, `小怪往後跳：隊友那邊看得到離地、會落地：${up.toFixed(1)} → ${down}`); }
// 站穩：精英被打暈過，隊友的快照帶著站穩；醒來後再被暈的招打到，隊友那邊收到、記號閃
{ await host.evaluate(() => { const at = inRoom(fightRoom(), 860, 450), e = spawnEnemy('butcher', at.x, at.y); Object.assign(e, { hp: 1e5, maxhp: 1e5, spawnT: 0, id: 778, hk: 99 }); ENEMIES.butcher.speed = 0; ENEMIES.butcher.dmg = 0; hitEnemy(e, 1, 2, { stun: 0.4, ignoreShield: 1 }); });
  await mate.evaluate(() => { const set = steadyHit.set; window.__firm = 0; steadyHit.set = function (id, t) { if (id === 778) window.__firm++; return set.call(this, id, t); }; });
  await wait(900); const f0 = await mate.evaluate(() => { const e = enemyById(778); return { firm: e.firm, stun: e.stun, seen: steadySeen.has(778), hit: window.__firm }; });
  await host.evaluate(() => hitEnemy(enemyById(778), 1, 2, { stun: 0.9, ignoreShield: 1 })); await wait(300);
  const f1 = await mate.evaluate(() => ({ stun: enemyById(778).stun, hit: window.__firm }));
  check(f0.firm > 0 && !(f0.stun > 0) && f0.seen && f0.hit === 0 && !(f1.stun > 0) && f1.hit === 1, `站穩：隊友那邊也畫記號、擋掉暈那一下也閃：${JSON.stringify(f0)}／${JSON.stringify(f1)}`);
  await host.evaluate(() => { W.enemies = W.enemies.filter(e => e.id !== 778); }); await wait(200); }
// 甲、骨鈴的圈、地上的酸：隊友那邊看得到；隊友站在酸上：扣血、不給無敵
{ await host.evaluate(() => { const at = inRoom(fightRoom(), 860, 450), e = spawnEnemy('charger', at.x, at.y), q = playerBySlot(2); Object.assign(e, { hp: 1e5, maxhp: 1e5, spawnT: 0, id: 779, armor: 500, ward: 9, stun: 9 }); window.__hp2 = q.hp; q.inv = 0; W.acids.push({ id: nid(), x: q.x, y: q.y, r: 22, t: 0, life: 4, dmg: 4, src: 779, by: 'slug' }); });
  await wait(300); const f = await mate.evaluate(() => { const e = enemyById(779); return { armor: e.armor, ward: e.ward > 0, acid: W.acids.length }; }), h = await host.evaluate(() => ({ lost: window.__hp2 - playerBySlot(2).hp, inv: playerBySlot(2).inv }));
  check(f.armor === 500 && f.ward && f.acid === 1 && h.lost > 0 && !(h.inv > 0), `甲、骨鈴的圈、酸：隊友那邊都有，踩到酸扣血：${JSON.stringify(f)}／${JSON.stringify(h)}`);
  await host.evaluate(() => { W.enemies = W.enemies.filter(e => e.id !== 779); W.acids = []; playerBySlot(2).hp = window.__hp2; playerBySlot(2).inv = 99; }); await wait(200); }
// 鈍器：房主（盾）打重擊，隊友那邊畫得出盾的揮擊、鈍器的打中和怪腳下的地裂（都算隊友的、畫淡）；怪離房主近，才會算成房主的武器
{
  const keep = await host.evaluate(() => { const d = Run.decks[1]; Run.decks[1] = [makeCard('shove')]; Run.changed(); const e = Object.assign(enemyById(777), inRoom(fightRoom(), 860, 600)); e.hp = 3000; Object.assign(playerBySlot(1), inRoom(fightRoom(), 800, 600)); window.__deck1 = d; return d.length; });
  await mate.evaluate(() => { Object.assign(playerBySlot(2), inRoom(fightRoom(), 700, 660)); window.__pfx = window.__pfx || {}; for (const k in window.__pfx) delete window.__pfx[k]; const c = Fx.crackAt; window.__crack = 0; Fx.crackAt = function (...a) { window.__crack++; return c.apply(this, a); }; });
  await wait(500);
  let h = await roomScreen(host, 860, 600); await host.mouse.move(h.x, h.y); await host.mouse.down();
  let shot = false, swing = false;
  for (let i = 0; i < 60; i++) {
    await host.evaluate(() => { const e = Object.assign(enemyById(777), inRoom(fightRoom(), 860, 600)); e.kx = e.ky = 0; });
    const r = await mate.evaluate(() => { const an = Fx.anims.find(a => a.s === 1), def = an && moveDef(playerBySlot(1), an.key); return { sw: !!def && bluntOf(playerBySlot(1), def) === BLUNT.shield, pfx: Fx.whits.some(q => q.w === 'shield' && q.al < 1 && q.t < 0.15) }; });
    swing = swing || r.sw;
    if (r.pfx && !shot) { shot = true; const c = await roomScreen(mate, 830, 590); await mate.screenshot({ path: path.join(OUT, 'blunt_連線隊友.png'), clip: { x: c.x - 130, y: c.y - 110, width: 260, height: 190 }, captureBeyondViewport: false }); }
    if (shot && i > 20) break;
    await wait(40);
  }
  await host.mouse.up(); await wait(300);
  const m = await mate.evaluate(() => ({ pfx: window.__pfx, crack: window.__crack }));
  check(keep > 0 && swing && shot && m.pfx['shield(隊友)'] > 0 && !m.pfx.shield && !m.pfx['hit(隊友)'] && m.crack > 0, `房主的盾打重擊：隊友那邊看得到揮擊、鈍器的打中和地裂：揮 ${swing}、${JSON.stringify(m)}`);
  await host.evaluate(() => { Run.decks[1] = window.__deck1; Run.changed(); Object.assign(playerBySlot(1), inRoom(fightRoom(), 760, 600)); });
  await mate.evaluate(() => { Object.assign(playerBySlot(2), inRoom(fightRoom(), 800, 600)); });
}
// 飛出去的刀光：怪放在 250 外，只有刀光打得到；房主那邊也畫得出隊友的刀光
// 每局房間形狀不一樣（怪放在牆裡會被推開）：先在整間找一段沒有牆、柱子的空地
const flyAt = await host.evaluate(() => { const r = fightRoom(), open = (x, y) => { const q = inRoom(r, x, y); return !tileHit(q.x, q.y, 24) && !pillarAt(q.x, q.y, 24); };
  for (const y of [600, 500, 700, 400, 800, 300, 900, 200, 1000]) for (let x = 200; x < A.w - 500; x += 40) { let ok = true; for (let d = -20; d <= 290; d += 20) if (!open(x + d, y)) { ok = false; break; } if (ok) return [x, y]; } return null; });
check(!!flyAt, '這間找得到一段空地放遠處的怪'); const [fx, fy] = flyAt || [800, 600];
await mate.evaluate((x, y) => { Object.assign(playerBySlot(2), inRoom(fightRoom(), x, y)); }, fx, fy);
await host.evaluate((x, y) => { const c = makeCard('toss'); Run.decks[2] = [c]; Run.changed(); const e = Object.assign(enemyById(777), inRoom(fightRoom(), x + 260, y)); e.hp = 3000; }, fx, fy);
await wait(600);
s = await roomScreen(mate, fx + 260, fy);
await mate.mouse.move(s.x, s.y); await mate.mouse.down(); await wait(250);
const seenFly = await host.evaluate(() => Fx.anims.some(an => an.s === 2 && an.part));
await mate.mouse.up(); await wait(500);
const flyHp = await host.evaluate(() => Math.round(enemyById(777).hp));
check(flyHp < 3000, `隊友的投擲：飛出去的刀光打到 250 外的怪（剩 ${flyHp}；隊友站在 ${flyAt}）`);
check(seenFly, '房主的畫面看得到隊友飛出去的刀光');
await mate.screenshot({ path: path.join(OUT, 'coop_隊友畫面.png') });
// 雙色收尾：隊友紅串接黃串，再砸的那一記房主算得到、兩邊都看得到，自己那邊只演一次（房主轉回來的不再演）
{
  const old = await host.evaluate((x, y) => { const d = Run.decks[2]; Run.decks[2] = ['zap', 'upper', 'toss', 'whirl'].map(makeCard); Run.changed(); Object.assign(enemyById(777), inRoom(fightRoom(), x + 55, y), { hp: 9e5, maxhp: 9e5, stun: 99 }); window.__fin0 = JSON.parse(JSON.stringify(W.stats[2].fin || {})); return d.map(c => c.id); }, fx, fy);
  for (const q of [host, mate]) await q.evaluate(() => { window.__duo = []; const add = DuoFx.add; DuoFx.add = function (ev) { if (ev.k === 'finduo' && ev.s === 2) window.__duo.push(ev.c); return add.call(this, ev); }; window.__duoOff = () => { DuoFx.add = add; }; });
  await wait(400); s = await roomScreen(mate, fx + 55, fy); await mate.mouse.move(s.x, s.y); await mate.mouse.down();
  for (let i = 0; i < 100; i++) { await mate.evaluate((x, y) => { const p = playerBySlot(2); if (!p.act) Object.assign(p, inRoom(fightRoom(), x, y)); }, fx, fy); await host.evaluate((x, y) => { const e = Object.assign(enemyById(777), inRoom(fightRoom(), x + 55, y)); e.stun = 99; e.kx = e.ky = 0; }, fx, fy); if (i > 40 && await host.evaluate(() => window.__duo.length) >= 2) break; await wait(50); }
  await mate.mouse.up(); await wait(600);
  const H = await host.evaluate(() => { window.__duoOff(); const F = W.stats[2].fin || {}; return { seen: window.__duo.join(''), duos: F.duos, duo: Math.round(F.duo || 0) }; }), M = await mate.evaluate(() => { window.__duoOff(); return window.__duo.join(''); });
  check(/^R+$/.test(H.seen) && H.seen === M && H.duos && H.duos.RY && H.duos.RY[1] === M.length && H.duo > 0, `雙色收尾：隊友紅接黃，房主看得到再砸、算得到傷害，自己不重複演：${JSON.stringify(H)} 自己 ${M}`);
  await host.evaluate((L, x, y) => { Run.decks[2] = L.map(makeCard); Run.changed(); Object.assign(enemyById(777), inRoom(fightRoom(), x + 260, y), { hp: 3000, maxhp: 3000 }); }, old, fx, fy); await wait(300);
}
// 光球（驅魔神官的特性）：房主那邊掉在隊友旁邊 → 隊友畫面看得到；受傷的隊友走過去撿，房主算回血、兩邊都不見
await host.evaluate(() => { const q = playerBySlot(2); q.hp = 50; W.orbs.push({ id: 7001, slot: 1, rm: q.room, x: q.x + 200, y: q.y, t: 0 }); });
await wait(500);
const orbSeen = await mate.evaluate(() => W.orbs.some(o => o.id === 7001));
await mate.keyboard.down('d'); await wait(900); await mate.keyboard.up('d'); await wait(500);
const orbGot = await host.evaluate(() => ({ hp: Math.round(playerBySlot(2).hp), left: W.orbs.length }));
const orbGone = await mate.evaluate(() => W.orbs.length);
await mate.keyboard.down('a'); await wait(900); await mate.keyboard.up('a'); await wait(300);   // 走回去
check(orbSeen && orbGot.hp > 50 && orbGot.left === 0 && orbGone === 0, `光球：隊友看得到、走過去撿到回血（${JSON.stringify(orbGot)}，隊友那邊剩 ${orbGone}）`);
// 墓碑：房主那邊放的，隊友看得到；隊友在自己電腦走路會被擋住
const sq = await host.evaluate(() => { const q = playerBySlot(2); W.stones.push({ id: 7100, slot: 1, rm: q.room, x: q.x + 80, y: q.y, r: CFG.CARD.stoneR, t: 0, life: 9 }); return { x: q.x + 80, y: q.y }; });
await wait(400);
await mate.keyboard.down('d'); await wait(600); await mate.keyboard.up('d'); await wait(200);
const sb = await mate.evaluate(s => { const p = playerBySlot(Net.mySlot); return { seen: W.stones.some(x => x.id === 7100), d: Math.round(Math.hypot(p.x - s.x, p.y - s.y)), need: CFG.CARD.stoneR + p.r - 2 }; }, sq);
check(sb.seen && sb.d >= sb.need, `墓碑：隊友看得到、往前走被擋住（離墓碑 ${sb.d}）`);
await host.evaluate(() => { W.stones = []; });
await mate.keyboard.down('a'); await wait(300); await mate.keyboard.up('a'); await wait(200);
// 房主（守墓騎士）拿了右鍵升級「戰吼」，朝隊友衝撞，停下來時吼：自己拿到力量，隊友沒有
// 從隊友後面 200 衝過去：停在隊友前面 100，吼得到隊友、撞不到右邊的測試怪
const was0 = await host.evaluate(() => { const q = playerBySlot(2); return [q.str, q.armor]; });
const mp = await host.evaluate(() => { Run.ups[1].push('roar'); Run.changed(); const q = playerBySlot(2), p = playerBySlot(1), rm = roomOf(q);
  const at = [[-200, 0], [0, -200], [0, 200], [200, 0]].map(([x, y]) => ({ x: q.x + x, y: q.y + y, r: p.r })).find(o => { const k = keepOnFloor(rm, { x: o.x, y: o.y }, p.r); return Math.hypot(k.x - o.x, k.y - o.y) < 1 && clearLine(o, rm, q.x, q.y, p.r); }) || { x: q.x - 200, y: q.y };   // 地圖每局不同：挑沒石頭、中間沒擋的那邊
  p.x = at.x; p.y = at.y; return { x: q.x, y: q.y }; });
{ let a = null; for (let i = 0; i < 40; i++) { await wait(100); s = await toScreen(host, mp.x, mp.y); if (a && Math.hypot(s.x - a.x, s.y - a.y) < 0.5) break; a = s; } }   // 瞬移後鏡頭還在追：停了才瞄
await host.mouse.move(s.x, s.y);
await host.mouse.down({ button: 'right' }); await host.mouse.up({ button: 'right' }); await wait(500);
const str = await mate.evaluate(() => [playerBySlot(1).str, playerBySlot(2).str, playerBySlot(2).armor]);
check(str[0] >= 2 && str[1] <= was0[0] && str[2] <= was0[1], `守墓騎士衝撞＋戰吼升級 → 隊友那邊看到：騎士有力量，自己的力量、護甲不變 ${str}（之前 ${was0}）`);
// 房主盾擊吃到隊友上的易傷 → 隊友的「幫隊友多打」增加
const ep = await host.evaluate(() => { const e = enemyById(777); e.vuln = 3; e.vulnBy = 2; const p = playerBySlot(1); p.x = e.x - 40; p.y = e.y; return { x: e.x, y: e.y }; });
await wait(100);
s = await toScreen(host, ep.x, ep.y); await host.mouse.move(s.x, s.y);
await host.mouse.down(); await wait(700); await host.mouse.up(); await wait(300);
const assist = await host.evaluate(() => Math.round(W.stats[2].assist));
check(assist > 0, `守墓騎士打中竊影者上過易傷的怪 → 竊影者「幫隊友多打」${assist}`);
await host.screenshot({ path: path.join(OUT, 'coop_房主畫面.png') });
// 經驗：房主那邊打死一隻房間的怪剛好升級 → 隊友看到等級、經驗條、自己也排到一個拿牌
const xp0 = await host.evaluate(() => { const e = W.enemies.find(x => !x.dead); if (!e) return null; e.xp = 1; Run.xp = xpNeed(Run.lv) - 0.01; e.hp = 1; hitEnemy(e, 99, 1, { ignoreShield: 1 }); return Run.lv; });
await wait(700);
const xpM = await mate.evaluate(() => [Run.lv, +Run.xp.toFixed(2), Run.offers[2].filter(o => o.k === 'boost' || o.k === 'card').length]);
check(xp0 === 1 && xpM[0] === 1 && xpM[2] === 1, '打怪升級 → 隊友那邊看到 Lv、經驗，自己也有一個拿牌：' + JSON.stringify(xpM));
// 清完：兩邊都拿金幣
await host.evaluate(() => { for (const e of W.enemies) { e.hp = 0; e.dead = true; } W.pending = []; { const r = fightRoom(); if (r) { r.step = ROOM_FLOW[r.kind].indexOf('waves'); W.stepOn = true; } } });
await wait(800 + 1000 * 2.2);
const gold = await mate.evaluate(() => [Run.gold[1], Run.gold[2], myRoom().cleared]);
check(gold[0] > 0 && gold[1] > 0 && gold[2], '清完 → 隊友那邊看到兩人都拿金幣、門開了：' + gold.join(','));

// 房主切到背景：瀏覽器停掉 requestAnimationFrame（這裡手動停掉＋假裝 document.hidden），世界要靠計時器繼續跑、隊友繼續收到快照
await host.evaluate(() => { window.__raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); window.__t0 = W.t; });
await mate.evaluate(() => { const orig = applySnap; window.__snapN = 0; window.applySnap = (...a) => { window.__snapN++; return orig(...a); }; });
const bgT0 = await host.evaluate(() => W.t);
await wait(1500);
const bg = await host.evaluate(t0 => +(W.t - t0).toFixed(2), bgT0), snapN = await mate.evaluate(() => window.__snapN);
check(bg > 1 && snapN > 30, `房主切到背景 1.5 秒：房主的世界繼續跑（前進 ${bg} 秒）、隊友收到 ${snapN} 次快照`);
await host.evaluate(() => { delete document.hidden; window.requestAnimationFrame = window.__raf; requestAnimationFrame(t => { App.last = t; frame(t); }); });
await wait(300);

// 寶箱：隊友站到中間按 E，在自己的面板選第一張 → 房主那邊隊友的備用區多一張（拿到的牌先放備用區）
await host.evaluate(() => { const r = Run.rooms.find(x => x.kind === 'chest'); for (const s of Run.order) Run.offers[s] = []; for (const q of W.players) enterRoom(q, r.id, null); });
await wait(800);
await mate.evaluate(() => { const p = playerBySlot(2), c = roomMid(myRoom()); p.x = c.x; p.y = c.y + 50; });
await wait(300);
const n0 = await host.evaluate(() => Run.rows[2].bag.length);
await mate.keyboard.press('e'); await wait(700);
check(await mate.evaluate(() => RoomUI.on && Run.offers[2].length === 1) && await host.evaluate(() => !Run.offers[1].length), '隊友按 E 開寶箱：只有隊友拿到三選一');
await mate.screenshot({ path: path.join(OUT, 'coop_隊友開寶箱.png') });
await mate.evaluate(() => document.querySelector('[data-pick="0,0"]').click()); await wait(700);
check(await host.evaluate(n0 => Run.rows[2].bag.length === n0 + 1 && !Run.offers[2].length, n0) && await mate.evaluate(n0 => Run.rows[2].bag.length === n0 + 1, n0), '隊友選牌 → 房主和隊友那邊隊友的備用區都多一張');
// 隊友點一下備用的招式：走房主那條，兩邊都裝到左鍵排最後面（測完放回去）
{ if (!await mate.evaluate(() => RoomUI.on)) { await mate.keyboard.press('Tab'); await wait(400); }
  const q = await mate.evaluate(() => { const c = Run.rows[2].bag.find(x => !isBoost(x)), r = c && document.querySelector(`#panel .bbag .bc[data-bu="${c.u}"]`).getBoundingClientRect(); return c && { u: c.u, x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  if (q) { await mate.mouse.click(q.x, q.y); await wait(500); }
  const end = pg => pg.evaluate(() => Run.rows[2].left.filter(c => !isBoost(c)).pop().u); check(!!q && await end(host) === q.u && await end(mate) === q.u, '隊友點一下備用的招式 → 房主和隊友那邊都裝到左鍵排最後面', JSON.stringify(q));
  if (q) await host.evaluate(u => { rowOp(2, 'place', { u, z: 'bag' }); Run.changed(); }, q.u); await wait(300); }
if (await mate.evaluate(() => RoomUI.on)) await mate.keyboard.press('Escape');

// 加格台：隊友在自己的面板加一格，房主那邊跟著變
await host.evaluate(() => { const r = Run.rooms.find(x => x.kind === 'cell'); for (const q of W.players) enterRoom(q, r.id, null); });
await wait(800);
await mate.evaluate(() => { const p = playerBySlot(2), c = roomMid(myRoom()); p.x = c.x; p.y = c.y + 50; });
await wait(300);
await mate.keyboard.press('e'); await wait(400);
const cap0 = await host.evaluate(() => Run.rows[2].cap);
await mate.evaluate(() => document.querySelector('[data-cell]').click()); await wait(700);
check(await host.evaluate(c0 => Run.rows[2].cap === c0 + 1, cap0), '隊友在加格台加一格 → 房主那邊看到強化格 +1');
if (await mate.evaluate(() => RoomUI.on)) await mate.keyboard.press('Escape');

// 密室：打架中隊友（暫時換成盜墓遊俠）從 200 外射箭射中裂縫 → 兩邊都開了、隊友看得到牆裂開、柵欄擋著
if (await host.evaluate(() => { const r = Run.rooms.find(x => x.hidden); if (!r) return false; r.kind = 'fight'; r.cleared = 0; r.step = 0; W.room = null; for (const q of W.players) { q.inv = 99; enterRoom(q, r.id, null); } W.stepOn = true; W.stepT = -1e9; W.pending = []; W.enemies = []; Run.changed(); return true; })) {
  await wait(900); const was = await host.evaluate(() => JSON.stringify(Run.rows[2])), be = (ch, row) => Promise.all([host, mate].map(pg => pg.evaluate((ch, row) => { const p = playerBySlot(2); p.char = Run.chars[2] = ch; Run.rows[2] = JSON.parse(row); syncDeck(2); resetPile(p); Object.assign(p, { act: null, lcd: 0, owe: 0 }); }, ch, row)));
  await be('gunner', await host.evaluate(() => JSON.stringify(Object.assign({}, Run.rows[2], { left: [makeCard('shot')], right: [] }))));
  const rc = await mate.evaluate(() => { const r = myRoom(), c = crackPos(r), D = DIRS[r.hidden], p = playerBySlot(2); terrain().pil[r.id] = []; Object.assign(p, clampTo(r, c.x - D[0] * 200, c.y - D[1] * 200, 16)); window.__ck = 0; const f = Fx.add; Fx.add = function (ev) { if (ev.k === 'crack' && ev.rm === r.id) window.__ck++; return f.apply(this, arguments); }; return { x: p.x + D[0] * 60, y: p.y + D[1] * 60 }; }); await host.evaluate(() => { terrain().pil[Run.rooms.find(x => x.hidden).id] = []; });
  await wait(600); s = await toScreen(mate, rc.x, rc.y); await mate.mouse.move(s.x, s.y); await wait(100); await mate.mouse.down(); await wait(250); await mate.mouse.up(); await wait(600);
  const see = pg => pg.evaluate(() => { const r = Run.rooms.find(x => x.hidden), p = playerBySlot(Net.mySlot); return [!!r.revealed, roomCalm(r), openDoors(r).includes(r.hidden), walkBoxes(p).length, fenceK(r) > 0].join(); }), hs = await see(host), ms = await see(mate), ck = await mate.evaluate(() => window.__ck);
  check(hs === 'true,false,true,1,true' && ms === hs && ck === 1, '打架中隊友射箭射開裂牆 → 兩邊都開了、柵欄擋著：' + hs + '｜' + ms + '｜' + ck);
  await mate.screenshot({ path: path.join(OUT, 'coop_裂牆_柵欄.png') });
  await be('blade', was); await host.evaluate(() => { Run.rooms.find(x => x.hidden).revealed = 0; terrainReset(); Run.changed(); }); await mate.evaluate(() => terrainReset()); await wait(300);
}
// 密室：隊友對著裂牆揮刀 → 房主那邊牆打開
const hasHidden = await host.evaluate(() => { const r = Run.rooms.find(x => x.hidden); if (!r) return false; for (const q of W.players) enterRoom(q, r.id, null); if (W.room === r.id) { r.step = ROOM_FLOW[r.kind].length; r.cleared = 1; W.room = null; W.enemies = []; } Run.changed(); return true; });
if (hasHidden) {
  await wait(900);
  const cp = await mate.evaluate(() => { const r = myRoom(), dp = crackPos(r), p = playerBySlot(2); Object.assign(p, clampTo(r, dp.x, dp.y, 60)); return dp; });
  await wait(400);
  s = await toScreen(mate, cp.x, cp.y);
  await mate.mouse.move(Math.max(10, Math.min(1270, s.x)), Math.max(10, Math.min(790, s.y))); await mate.mouse.down(); await wait(400); await mate.mouse.up(); await wait(600);
  check(await host.evaluate(() => !!Run.rooms.find(x => x.hidden).revealed), '隊友對裂牆揮刀 → 房主那邊密室的牆打開');
}

// 王 → 隊友跳進洞 → 兩邊都到第 2 層
await host.evaluate(() => { const r = Run.rooms.find(x => x.kind === 'boss'); for (const q of W.players) enterRoom(q, r.id, null); for (const p of W.players) { p.hp = p.maxhp; p.inv = 9; } });
await wait(2200);
check(await mate.evaluate(() => W.boss && W.boss.kind === 'mother'), '隊友看到蟲母');
await host.evaluate(() => { W.boss.hp = 0; });
await wait(800);
check(await mate.evaluate(() => !!myRoom().stairs && Run.offers[2].some(o => o.k === 'relic')), '打倒蟲母 → 隊友看到中間的洞、拿到遺物三選一');
// 遺物還沒選就踩洞：不會掉下去，隊友自己的選牌畫面跳出來；選了再踩才往下
await mate.evaluate(() => { Object.assign(playerBySlot(2), roomMid(myRoom())); });
await wait(1200);
const owe = await Promise.all([host.evaluate(() => [Run.floor, !!playerBySlot(2).go]), mate.evaluate(() => RoomUI.on)]);
check(owe[0][0] === 0 && !owe[0][1] && owe[1], '隊友沒選遺物就踩洞 → 不會往下、隊友的選牌畫面跳出來：' + JSON.stringify(owe));
await mate.evaluate(() => document.querySelector('[data-pick="0,0"]').click()); await wait(700);
// 王還給強化三選一：隊友選第一張，房主那邊備用區多一張
const bag0 = await host.evaluate(() => Run.rows[2].bag.length);
await mate.evaluate(() => { const b = document.querySelector('[data-pick="0,0"]'); if (b) b.click(); }); await wait(700);
const upd = await host.evaluate(() => [Run.rows[2].bag.length, Run.offers[2].length]);
check(upd[0] === bag0 + 1 && upd[1] === 0, '王的強化：隊友選一張 → 房主那邊備用區多一張、獎勵選完：' + JSON.stringify([bag0, upd]));
await mate.evaluate(() => { RoomUI.close(); const p = Object.assign(playerBySlot(2), roomMid(myRoom())); p.askT = 0; });
await wait(3600);
const fl = await Promise.all([host, mate].map(pg => pg.evaluate(() => Run.floor + ':' + myRoom().kind)));
check(fl.every(x => x === '1:start'), '隊友跳進洞 → 兩邊都到第 2 層：' + fl.join(','));
check(await mapOf(host) === await mapOf(mate), '第 2 層兩邊也是同一張地圖');
// 第 2 層的王（鑽地巨蟲）
await host.evaluate(() => { const r = Run.rooms.find(x => x.kind === 'boss'); for (const q of W.players) enterRoom(q, r.id, null); });
await wait(2000);
check(await mate.evaluate(() => W.boss && W.boss.kind) === 'worm', '隊友看到第 2 層的王：鑽地巨蟲');
// 爆殼：王倒著，房主的收尾先中、隊友的收尾（隊友那台真的送出去）再中 → 兩邊都收到記號和爆殼
await host.evaluate(() => { [['bash', 'shieldslam', 'crush'], ['dagger', 'pounce', 'parry']].forEach((L, i) => { Run.rows[i + 1].left = L.map(x => makeCard(x)); syncDeck(i + 1); playerBySlot(i + 1).finS = { 91: { sum: 100 } }; }); Run.changed(); }); await wait(500);
for (const pg of [host, mate]) await pg.evaluate(() => { window.__uni = []; const o = Fx.add; Fx.add = function (ev) { if (ev.k === 'mark' || ev.k === 'unite') window.__uni.push(ev); return o.call(this, ev); }; });
for (const pg of [host, mate]) await pg.evaluate(() => { const b = W.boss, me = playerBySlot(Net.mySlot); if (Net.role === 'host') { Object.assign(b, { under: false, cd: 99, m: null }); } Object.assign(me, { x: b.x + (Net.mySlot === 1 ? -110 : 40), y: b.y + 90, inv: 9 }); Fx.banners = []; Hint.cur = null; }); await wait(1500);   // 站好、鏡頭跟上再拍
const lastFin = `(s => { const L = deckOf(s); return 'f' + L[L.length - 1].u + '@91'; })`;
await host.evaluate(f => { const b = W.boss, p = playerBySlot(1); b.hp = b.maxhp; b.under = false; b.stun = 0; bossDaze(b, b.dzMax, 1, 'c'); for (const q of W.players) q.inv = 9; report(p, { k: 'hit', key: eval(f)(1), ids: [b.id], a: 0 }); }, lastFin); await wait(400);
await mate.screenshot({ path: path.join(OUT, 'coop_爆殼_隊友_裂縫.png') });
await mate.evaluate(f => { const p = playerBySlot(2), b = W.boss; report(p, { k: 'hit', key: eval(f)(2), ids: [b.id], a: 0 }); }, lastFin); await wait(120);
await Promise.all([[host, '房主'], [mate, '隊友']].map(([pg, n]) => pg.screenshot({ path: path.join(OUT, `coop_爆殼_${n}_爆開.png`) }))); await wait(500);
const uni = await Promise.all([host, mate].map(pg => pg.evaluate(() => JSON.stringify(window.__uni)))), U1 = JSON.parse(uni[1]);
check(uni[0] === uni[1] && U1.length === 2 && U1[0].k === 'mark' && U1[0].slot === 1 && U1[0].t > 2 && U1[1].k === 'unite' && U1[1].a === 1 && U1[1].b === 2 && U1[1].ca === 'R' && U1[1].cb === 'B' && U1[1].v > 0, '爆殼：房主、隊友的收尾先後打中倒著的王 → 兩邊都收到記號和爆殼：' + uni[1]);
await host.evaluate(() => { W.boss.hp = 0; });
await wait(800);
check(await mate.evaluate(() => App.screen !== 'result' && !!myRoom().stairs), '打倒鑽地巨蟲：還沒過關，中間開洞');
// 第 3 層的王才是最後
await host.evaluate(() => { startFloor(2); const r = Run.rooms.find(x => x.kind === 'boss'); for (const q of W.players) enterRoom(q, r.id, null); });
await wait(2200);
check(await mate.evaluate(() => Run.floor + ':' + (W.boss && W.boss.kind)) === '2:king', '隊友看到第 3 層的王：墓王');
await host.evaluate(() => { W.boss.hp = 0; });
await wait(2800);
const endM = await mate.evaluate(() => ({ screen: App.screen, title: document.getElementById('resTitle').textContent }));
check(endM.screen === 'result' && endM.title.includes('通關'), '隊友看到結算：' + endM.title);
await mate.screenshot({ path: path.join(OUT, 'coop_結算.png') });
const soul = await mate.evaluate(() => [Save.d.souls, Save.d.xp.blade, Save.d.multi, Save.d.win, document.getElementById('resMeta') ? 1 : 0]); check(soul[0] > 350 && soul[1] === soul[0] - 350 && soul[2] && soul[3] && soul[4], '隊友自己的存檔：魂、竊影者的經驗、打完多人、通關都記了：' + soul);
await host.click('#again'); await wait(800);
H = [await hut(host), await hut(mate)]; check(H.every(q => q.hut && q.n === 2) && await mate.evaluate(() => App.screen === 'fight'), '房主按回小屋，隊友一起回去');
console.log(errors.length ? '頁面錯誤：\n' + errors.join('\n') : '沒有頁面錯誤');
console.log(fails.length ? `沒過 ${fails.length} 項` : '全部通過');
await browser.close();
process.exit(fails.length || errors.length ? 1 : 0);
