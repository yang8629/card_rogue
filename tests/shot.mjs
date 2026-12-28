// 用真的 Chrome 開遊戲、跑一段單人並截圖（存到 tests/out/）：
//   起點（小地圖、門）→ 走進門 → 戰鬥房（下一刀的小圖示、翻牌出招）→ 清完拿獎勵（Tab 面板）→ 各種形狀和特性的刀光
//   → 加格台 → 休息 → 商店 → 裂牆打開密室 → 王 → 往下一層 → 第 2 層的王 → 第 3 層的王 → 結算
//   node shot.mjs [角色 blade|alch|guard]
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { pickFirst, depart } from './first.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const GAME = pathToFileURL(path.join(here, '..', 'index.html')).href;
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const CH = process.argv[2] || 'blade';
const wait = ms => new Promise(r => setTimeout(r, ms));
const log = [];
const note = (k, v) => { if (process.env.SHOT_LOG) console.log(k, v); log.push(`${k}：${typeof v === 'string' ? v : JSON.stringify(v)}`); };

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'], defaultViewport: { width: 1440, height: 900, deviceScaleFactor: +(process.env.DPR || 1) } });   // DPR=2：照高解析螢幕截
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
const shot = name => page.screenshot({ path: path.join(OUT, name + '.png') });
await page.goto(GAME); await wait(600);
await shot('0_標題');
await page.click('#title'); await wait(200);
await shot('1_選單');
// 圖鑑（小屋的書架打開）
await page.evaluate(() => Codex.open()); await wait(200);
await shot('1c_圖鑑');
note('初始畫面的圖鑑', await page.evaluate(() => ({ on: Codex.on, cards: document.querySelectorAll('#codex .card').length })));
await page.keyboard.press('Escape'); await wait(150);
if (await page.evaluate(() => Codex.on)) note('錯誤', '初始畫面的圖鑑按 Esc 關不掉');
// 設定：左上角按鈕打開；選「關」音效就關、記住；Esc 關掉
await page.click('#menuSet'); await wait(200);
await shot('1b_設定');
await page.evaluate(() => document.querySelector('#settings [data-set="0"][data-v="1"]').click());
note('設定', await page.evaluate(() => ({ mute: Sfx.mute, saved: localStorage.getItem('deckstrike.mute') })));
await page.evaluate(() => document.querySelector('#settings [data-set="0"][data-v="0"]').click());
await page.keyboard.press('Escape'); await wait(150);
note('設定關掉', await page.evaluate(() => ({ open: Settings.on, mute: Sfx.mute })));
await page.click('#solo'); await wait(300); await page.evaluate(() => HutUI.open()); await wait(150);
await page.click(`[data-char="${CH}"]`); await wait(300);
// 選角色同一個畫面：左名單、中站台、右說明（牌池只寫張數）；網頁不能捲、出發固定在最下面
const lobby = await page.evaluate(() => { const L = document.getElementById('lobby'), go = document.getElementById('go').getBoundingClientRect();
  return { name: document.querySelector('.cs-stage .nm').textContent, pool: +document.querySelector('.cs-pool b').textContent, deckDmg: [...document.querySelectorAll('.cs-hand .c-dmg')].map(b => b.textContent).join(','), scroll: L.scrollHeight > L.clientHeight + 1, goInView: go.bottom <= innerHeight }; });
note('選角色', lobby);
if (lobby.scroll || !lobby.goInView) note('錯誤', '選角色畫面會捲動，或出發按鈕在畫面外');
await shot('2_選角色');
{ // 起始牌組：牌組面板那一排（接縫、一招底線），滑鼠停著下面寫說明；只截右欄
  const r = await page.evaluate(() => { const c = document.querySelector('.cs-hand .card'), b = document.querySelector('.cs-info').getBoundingClientRect(), q = c.getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2, clip: { x: b.x, y: b.y, width: b.width, height: b.height } }; });
  await page.mouse.move(r.x, r.y); await wait(150);
  await page.screenshot({ path: path.join(OUT, '2b_選角_起始牌組.png'), clip: r.clip });
  const d = await page.evaluate(() => ({ cards: document.querySelectorAll('.cs-hand .slotw').length, info: !!document.querySelector('.cs-info .hand-info .hi-head'), flip: document.querySelectorAll('.cs-hand .flip').length }));
  note('選角起始牌組', d); if (!d.cards || !d.info || d.flip) note('錯誤', '選角的起始牌組沒畫出來、滑過沒有說明，或出現翻面鈕');
  await page.mouse.move(10, 10);
}
await page.click('#go'); await wait(200); await depart(page); await wait(1200); await pickFirst(page);
await shot('3_起點');
// 地面圖集（每層一張）：之後換手繪圖的範本
for (const [k, url] of await page.evaluate(() => FLOOR_LOOK.map((L, k) => [k + 1, tileSet(L).cv.toDataURL()]))) fs.writeFileSync(path.join(OUT, `tileset_${k}.png`), Buffer.from(url.split(',')[1], 'base64'));
note('起點', await page.evaluate(() => ({ room: myRoom().kind, doors: openDoors(myRoom()), deck: deckOf(1).map(cardName).join('、') })));
// 練習木樁：沒在打（每秒傷害灰 0）、正在打（數字、晃、腳下的牌）；只截木樁那塊。晃的每一格另存一張圖集
{
  const at = () => page.evaluate(() => { const d = W.dummies[0], s = R.toScreen(d.x, d.y), k = R.Z; return { x: s.x, y: s.y, clip: { x: s.x - 110 * k, y: s.y - 120 * k, width: 220 * k, height: 160 * k } }; });
  await page.evaluate(() => { const me = playerBySlot(1), d = W.dummies[0]; me.x = d.x - 75; me.y = d.y + 15; });
  await wait(300); let a = await at();
  await page.screenshot({ path: path.join(OUT, '3d_木樁_沒在打.png'), clip: a.clip });
  const dmg0 = await page.evaluate(() => W.stats[1].dmg);
  await page.mouse.move(a.x, a.y - 20); await page.mouse.down();
  await wait(1800); a = await at();
  await page.screenshot({ path: path.join(OUT, '3e_木樁_正在打.png'), clip: a.clip });
  await page.mouse.up();
  const d = await page.evaluate(dmg0 => { const d = W.dummies[0]; return { dps: d.dps[1] || 0, hp: Math.round(d.hp), statDmg: W.stats[1].dmg - dmg0, lean: [...SPR.keys()].filter(k => k.startsWith('dummy|')) }; }, dmg0);
  note('練習木樁', d);
  if (!(d.dps > 0) || d.statDmg) note('錯誤', '打木樁沒有每秒傷害，或算進了傷害統計');
  const url = await page.evaluate(() => spriteSheet('dummy|').toDataURL());
  fs.writeFileSync(path.join(OUT, 'sprites_dummy.png'), Buffer.from(url.split(',')[1], 'base64'));
}

// 站到某個門外走道的另一頭（＝走過去），等自己換到隔壁
async function walkDoor(d) {
  await page.evaluate(d => { const me = playerBySlot(1), dp = doorEnd(myRoom(), d); me.x = dp.x; me.y = dp.y; }, d);
  await wait(900);
}
// 朝最近的敵人打：每 0.12 秒對準一次，按住左鍵；偶爾右鍵
const nearest = () => page.evaluate(() => { const me = playerBySlot(1); let b = null, bd = 1e9; for (const e of allEnemies()) { const d = dist(e, me); if (d < bd) { bd = d; b = e; } } if (!b) return null; return Object.assign(R.toScreen(b.x, b.y), { d: bd }); });
async function fight(ms) {
  const end = Date.now() + ms;
  // 先把滑鼠移到畫面裡（在畫面外按下，畫布收不到）
  const t0 = await nearest();
  await page.mouse.move(t0 ? clamp0(t0.x, 1440) : 720, t0 ? clamp0(t0.y, 900) : 450);
  await page.mouse.down();
  while (Date.now() < end) {
    const t = await nearest();
    if (t) {
      await page.mouse.move(clamp0(t.x, 1440), clamp0(t.y, 900));
      const far = t.d > (CH === 'alch' ? 300 : 90), near = t.d < (CH === 'alch' ? 200 : 40);
      const sx = t.x - 720, sy = t.y - 450, k = far ? 1 : near ? -1 : 0;
      for (const [key, on] of [['d', sx * k > 20], ['a', sx * k < -20], ['s', sy * k > 20], ['w', sy * k < -20]]) await (on ? page.keyboard.down(key) : page.keyboard.up(key));
      if (Math.random() < 0.06) { await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' }); }
    }
    await wait(120);
  }
  for (const k of 'wasd') await page.keyboard.up(k);
  await page.mouse.up();
}
const clamp0 = (v, max) => Math.max(10, Math.min(max - 10, v));
const killAll = () => page.evaluate(() => { for (const e of W.enemies) { e.hp = 0; e.dead = true; } W.pending = []; });

// 第一間：起點隔壁的戰鬥房
const d1 = await page.evaluate(() => openDoors(myRoom()).find(d => Run.rooms[myRoom().doors[d]].kind === 'fight'));
await walkDoor(d1);
await page.evaluate(() => { playerBySlot(1).inv = 4; });
await wait(1500);
await fight(2500);
await shot('4_戰鬥_翻牌');
{ // 狀態列：身上掛滿加成、弱化（只改畫面看的欄位，截完還原；沒有的欄位記成 0，undefined 傳不回來）
  const keep = await page.evaluate(() => { const p = playerBySlot(Net.mySlot), k = ['str', 'strT', 'armor', 'vuln', 'weak', 'poison', 'chill', 'shock'], o = Object.fromEntries(k.map(x => [x, p[x] || 0])); Object.assign(p, { str: 2, strT: 6, armor: 30, vuln: 2, weak: 3, poison: 4, chill: 2, shock: 1.5 }); return o; });
  await wait(120); await shot('4g_狀態列');
  await page.evaluate(o => Object.assign(playerBySlot(Net.mySlot), o), keep);
}
// 角色和怪做過的圖（身體、武器、怪）：之後換手繪圖的範本
for (const [name, url] of await page.evaluate(() => [['hero', 'hb|'], ['head', 'hh|'], ['weapon', 'hw|'], ['monster', 'm|']].map(([n, p]) => [n, spriteSheet(p).toDataURL()]))) fs.writeFileSync(path.join(OUT, `sprites_${name}.png`), Buffer.from(url.split(',')[1], 'base64'));
// 升級：經驗差一點，打死一隻房間的怪 → 升級的大字、左下 Lv 和經驗條；三選一排著，打完這間才跳出來
note('升級', await page.evaluate(() => {
  const e = W.enemies.find(x => !x.dead && x.xp);
  if (!e) return '場上沒有房間的怪';
  Run.xp = xpNeed(Run.lv) - 0.01; e.hp = 1; hitEnemy(e, 99, 1, { ignoreShield: 1 });
  return { lv: Run.lv, xp: +Run.xp.toFixed(2), offers: Run.offers[1].length, panel: RoomUI.on };
}));
await wait(250);
await shot('4c_升級');
// 連擊：存了 3 層、下一張是重斬（下方左鍵牌上面的格子、下一招寫多打幾點）；蓄右鍵 2 層畫在右鍵上面
await page.evaluate(() => { const me = playerBySlot(1); me.pile = []; skipCard(me); skipCard(me); me.chain = 3; me.load = CHARS[me.char].rmb.grow ? 2 : 0; me.inv = 4; });
await wait(150);
await shot('4b_連擊');
note('連擊', await page.evaluate(() => ({ chain: playerBySlot(1).chain, next: cardName(peekCards(playerBySlot(1), 1)[0].card) })));
// Esc 選單：單人時遊戲停住（W.t 不動），再按 Esc 繼續
await page.keyboard.press('Escape'); await wait(150);
const t0 = await page.evaluate(() => W.t); await wait(400);
note('Esc 暫停', await page.evaluate(t0 => ({ menu: GameMenu.on, stopped: W.t === t0 }), t0));
await shot('4d_Esc選單');
// 圖鑑：先開自己的角色，再切到遺物；Esc 回到選單
await page.evaluate(() => document.querySelector('#pause [data-go="codex"]').click()); await wait(200);
await shot('4e_圖鑑_角色');
{ const b = await page.evaluate(() => { const r = document.querySelector('#codex .cx-cards .card').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await page.mouse.move(b[0], b[1]); await wait(150); await shot('4e2_圖鑑_說明'); await page.mouse.move(5, 5); await wait(200); }
await page.evaluate(() => document.querySelector('#codex [data-tab="relics"]').click()); await wait(200);
await shot('4f_圖鑑_遺物');
note('圖鑑', await page.evaluate(() => ({ tabs: [...document.querySelectorAll('#codex [data-tab]')].map(b => b.textContent).join('、'), relics: document.querySelectorAll('#codex .relic').length })));
await page.keyboard.press('Escape'); await wait(150);
if (!(await page.evaluate(() => !Codex.on && GameMenu.on))) note('錯誤', '圖鑑按 Esc 沒有回到選單');
if (!(await page.evaluate(t0 => GameMenu.on && W.t === t0, t0))) note('錯誤', 'Esc 沒有暫停');
await page.keyboard.press('Escape'); await wait(300);
if (await page.evaluate(t0 => GameMenu.on || W.t === t0, t0)) note('錯誤', '再按 Esc 沒有繼續');
note('戰鬥房', await page.evaluate(() => ({ room: myRoom().kind, left: W.enemies.length + W.pending.length, played: W.stats[1].played })));
await killAll(); await wait(600);
// 清完：Tab 面板（獎勵、牌組）
await page.evaluate(() => { if (!Run.offers[1].length) addCardOffer(1); Run.changed(); });
await page.mouse.move(400, 500);
await page.waitForFunction(() => RoomUI.on, { timeout: 5000 }).catch(() => {});   // 有獎勵：房間收尾演完，選牌畫面自己跳出來
note('打完自己跳出選牌', await page.evaluate(() => RoomUI.on));
await shot('5_清完_自己跳出選牌');
{ const b = await page.evaluate(() => { const r = document.querySelector('#panel .brow .bc').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await page.mouse.move(b[0], b[1]); await new Promise(r => setTimeout(r, 200)); await shot('5b_牌組說明框'); await page.mouse.move(5, 5); }
note('獎勵', await page.evaluate(() => Run.offers[1].map(o => o.k + ':' + (o.list || []).map(c => o.k === 'relic' ? RELICS[c].name : o.k === 'boost' ? BOOSTS[c.id].name + c.lv : c.up ? RMB_UPS[c.up].name : c.id ? cardName(c) : c).join('／'))));
await page.evaluate(() => document.querySelector('[data-pick="0,0"]').click()); await wait(300);

// 各種形狀和特性的刀光：換成一副特別的牌，放一排很硬的怪來砍（null＝照牌本來的特性）
const SLASH_DECKS = {
  blade: [['whirl', null], ['thrust', ['pierce', 'twice']], ['storm', null], ['zap', null], ['arcslash', null]],   // 雷舞讓一排帶電，雷刃打一隻、旁邊的分到，放電斬把電放掉
  great: [['slash', null], ['heavy', null], ['quake', null]],   // 大劍：範圍大；重斬、震地破甲上易傷
  gunner: [['nockcard', null], ['nockcard', null], ['volley', null], ['frost', null], ['icebreak', null]],   // 搭兩支再齊射；寒霜箭上冰、碎冰箭打碎
  medic: [['scan', null], ['bind', null], ['sanct', null]],   // 聖光波、束縛上虛弱，聖域留在地上
  alch: [['vial', null], ['plague', null], ['vial', null]],   // 毒瓶疊毒、擴散瓶分給旁邊
  guard: [['bash', null], ['spinshield', null], ['crush', null]],   // 盾：推、轉一圈、砸
  digger: [['swing', null], ['pitline', null], ['smash', null]],   // 先鏟起一隻：掄一圈、挖坑、砸下去
};
if (SLASH_DECKS[CH]) {
  await page.evaluate(list => {
    const D = Run.decks[1];
    D.length = 0;
    for (const [id, tr] of list) { const c = makeCard(id); if (tr) c.tr = tr; D.push(c); }
    const me = playerBySlot(1); me.pile = []; me.inv = 9;
    // 地圖每次隨機，走到這裡時可能站在沒有戰鬥流程的房間（起點、休息…）：（或走道上）：先移到一間戰鬥房
    const r0 = myRoom() || {}, r = ROOM_FLOW[r0.kind] ? r0 : Run.rooms.find(x => x.kind === 'fight');
    if (r !== r0) { const m = roomMid(r); me.x = m.x; me.y = m.y; r.seen = r.known = true; window.__movedFrom = r0.kind || '走道'; }
    r.cleared = 0; r.step = 0; beginFlow(r); r.step = ROOM_FLOW[r.kind].indexOf('intro'); W.stepOn = true; W.stepT = -1e9;   // 這間重新開打、停在出怪前（自己放硬怪）
    for (let i = 0; i < 6; i++) { const e = spawnEnemy('shield', me.x + 120 + (i % 3) * 60, me.y - 60 + Math.floor(i / 3) * 120); e.spawnT = 0; e.stun = 30; e.hp = e.maxhp = 3000; }
    Run.changed();
  }, SLASH_DECKS[CH]);
  await wait(300);
  { const k = await page.evaluate(() => window.__movedFrom); if (k) note('刀光', `原本站在 ${k} 房，移到戰鬥房再截`); }
  await page.mouse.move(900, 450);
  if (CH === 'blade' || CH === 'guard') await page.evaluate(ch => { const me = playerBySlot(1); W.enemies.forEach((e, i) => { e.x = me.x + 50 + (i % 3) * 42; e.y = me.y - 30 + Math.floor(i / 3) * 60; e.a = 0; if (ch === 'blade') e.shock = 9; }); }, CH);   // 短刀、盾範圍小：擠在身邊、盾朝另一邊（打不穿盾）
  if (CH === 'digger') {
    await page.evaluate(() => { const me = playerBySlot(1), e = W.enemies[0]; me.cd = 0; e.x = me.x + Math.cos(me.aim) * 55; e.y = me.y + Math.sin(me.aim) * 55; });
    await wait(100);
    await page.mouse.down({ button: 'right' }); await wait(60); await page.mouse.up({ button: 'right' }); await wait(250);
    await shot('6z_鏟起');
    note('鏟起', await page.evaluate(() => W.enemies.filter(e => e.held).map(e => e.type + (e.held.pin ? '插' : '舉')).join(',') || '沒鏟到'));
  }
  const frames = SLASH_DECKS[CH].map((_, i) => `6${'abcde'[i]}_刀光_${i + 1}`);
  for (const f of frames) { await page.mouse.down(); await wait(140); await page.mouse.up(); await wait(120); await shot(f); await wait(350); }
  {   // 蓄力動畫（姿勢照武器）：蓄一半、快滿、放開（數字跳出）；不是葬劍士的拿基本牌加蓄力
    await page.evaluate(ch => { if (ch !== 'great') CARDS.shotHold = Object.assign({}, CARDS[CHARS[ch].basic], { mode: 'hold' }); Run.decks[1] = [makeCard(ch === 'great' ? 'bigcharge' : 'shotHold')]; const me = playerBySlot(1); me.pile = []; drawCard(me); me.cd = 0; me.y += 130; const e = W.enemies.find(x => !x.dead); if (e) { e.x = me.x + Math.cos(me.aim) * 90; e.y = me.y + Math.sin(me.aim) * 90; e.a = Math.PI + me.aim; e.hp = e.maxhp = 9999; } }, CH);   // 走出柱子後面、面前擺一隻（盾朝這邊也會被蓄力斬打穿）
    await wait(500);
    await page.mouse.down(); await wait(450); await shot('6h_蓄力_一半'); await wait(280); await shot('6i_蓄力_快滿'); await page.mouse.up(); await wait(90); await shot('6j_放開_數字跳出'); await wait(300); await shot('6k_數字往上淡出');
    await page.evaluate(() => { const me = playerBySlot(1); Run.relics[1].push('riposte'); me.inv = 0; me.dInv = 0; hurtPlayer(me, 1, null); me.inv = 9; }); await wait(150); await shot('6l_反擊架式_下一張格擋');   // 遺物：被打中後下一張加格擋（HUD 小卡上標）
  }
  if (CH === 'alch') { await wait(500); await shot('6d_凍住'); note('凍住', await page.evaluate(() => W.enemies.filter(e => e.frozen > 0).length + ' 隻')); }
  note('特性的牌', await page.evaluate(() => deckOf(1).map(c => cardName(c) + '[' + traitNames(c).join('・') + ']').join('、')));
  note('一排硬怪受傷', await page.evaluate(() => W.enemies.map(e => Math.round(e.maxhp - e.hp)).join(',')));
  await page.evaluate(ch => { for (const e of W.enemies) { e.hp = 0; e.dead = true; } { const r = myRoom(); r.cleared = 1; r.step = ROOM_FLOW[r.kind].length; W.room = null; W.enemies = []; } Run.decks[1] = []; for (const id of CHARS[ch].start) Run.decks[1].push(makeCard(id)); if (ch === 'blade') Run.decks[1].push(makeCard('whirl'), makeCard('toss')); playerBySlot(1).pile = []; Run.changed(); }, CH);
}

// 房間中間的東西：直接進那間房，站到中間按 E
async function visit(kind, name, act) {
  const id = await page.evaluate(k => { const r = Run.rooms.find(x => x.kind === k); if (!r) return -1; Run.offers[1] = []; for (const q of W.players) enterRoom(q, r.id, null); const me = playerBySlot(1), c = roomMid(r); me.x = c.x; me.y = c.y + 60; return r.id; }, kind);
  if (id < 0) return note(name, '這層沒有');
  await wait(400);
  await page.keyboard.press('e'); await wait(300);
  await shot(name);
  if (act) await act();
  if (await page.evaluate(() => RoomUI.on)) await page.keyboard.press('Escape'); await wait(200);
}
await visit('cell', '7_加格台', async () => {
  const c0 = await page.evaluate(() => Run.rows[1].cap);
  await page.evaluate(() => document.querySelector('[data-cell]').click()); await wait(200);
  note('加格台', await page.evaluate(c0 => `${c0} → ${Run.rows[1].cap} 格`, c0));
});
await visit('rest', '8_休息', async () => {
  const h0 = await page.evaluate(() => { const p = playerBySlot(1); p.hp = Math.round(p.maxhp / 2); RoomUI.refresh(); return p.hp; }); await wait(100);
  await shot('8b_休息回血前');
  await page.evaluate(() => document.querySelector('[data-rest="heal"]').click()); await wait(200);
  note('休息回血', await page.evaluate(h0 => `${h0} → ${playerBySlot(1).hp}`, h0));
});
await page.evaluate(() => { Run.gold[1] = 100; Run.changed(); });
await visit('shop', '9_商店', async () => {
  await page.evaluate(() => document.querySelector('[data-buy="0"]').click()); await wait(200);
  note('商店買招式', await page.evaluate(() => ({ gold: Run.gold[1], bag: Run.rows[1].bag.length })));
  // 錢不夠：按不了的寫還差多少
  await page.evaluate(() => { Run.gold[1] = 5; Run.changed(); RoomUI.refresh(); }); await wait(150);
  note('商店錢不夠', await page.evaluate(() => [...document.querySelectorAll('.shop-ops .why, .ware .why')].map(x => x.textContent).join('／')));
  await shot('9b_商店錢不夠');
});
await visit('chest', '10_寶箱', async () => {
  note('寶箱', await page.evaluate(() => (Run.offers[1][0] || { list: [] }).list.map(cardName).join('／')));
  await page.evaluate(() => document.querySelector('[data-pick="0,1"]').click()); await wait(200);
});
// 裂牆：站到裂縫旁邊揮刀
let cracked = await page.evaluate(() => {
  const r = Run.rooms.find(x => x.hidden);
  if (!r) return null;
  for (const q of W.players) enterRoom(q, r.id, null);
  const me = playerBySlot(1), dp = crackPos(r); Object.assign(me, clampTo(r, dp.x, dp.y, 60));
  if (W.room === r.id) { r.step = ROOM_FLOW[r.kind].length; r.cleared = 1; W.room = null; } W.pending = []; W.enemies = [];   // 裂牆那間如果是戰鬥房：當作打完了
  return {};
});
if (cracked) {
  await wait(500);
  // 鏡頭移過去之後才算裂縫在螢幕上的位置
  const cp = await page.evaluate(() => { const r = myRoom(), dp = crackPos(r); return R.toScreen(dp.x, dp.y); });
  cracked.x = clamp0(cp.x, 1440); cracked.y = clamp0(cp.y, 900);
  await shot('11a_裂牆');
  await page.mouse.move(cracked.x, cracked.y); await page.mouse.down(); await wait(300); await page.mouse.up(); await wait(400);
  await shot('11b_牆打開');
  note('密室', await page.evaluate(() => { const r = Run.rooms.find(x => x.hidden); return { revealed: !!r.revealed, doors: openDoors(r) }; }));
  await page.evaluate(() => { for (const x of Run.rooms) if (x.kind === 'secret') x.prize = 'relic'; });   // 密室獎勵是抽的：這裡要截遺物示範，固定遺物（另外三種在 s1 截圖腳本）
  await visit('secret', '11c_密室遺物', async () => {   // 滑過遺物：說明框寫名字和效果
    for (const [id, x, y] of await page.evaluate(() => [...document.querySelectorAll('[data-relic]')].map(e => { const r = e.getBoundingClientRect(); return [e.dataset.relic, r.x + r.width / 2, r.y + r.height / 2]; }))) {
      await page.mouse.move(x, y); await wait(150); await shot(`11d_遺物示範_${id}`);
    }
    await page.mouse.move(5, 5); await wait(300);
    await page.evaluate(() => document.querySelector('[data-pick="0,0"]').click()); await wait(200); note('遺物', await page.evaluate(() => relicsOf(1).map(id => RELICS[id].name))); });
}
// 小地圖（全部打開來看）
await page.evaluate(() => { for (const r of Run.rooms) { r.known = 1; } });
await wait(200);
await shot('12_小地圖');
// 站在門口往隔壁看：隔壁是什麼看那間的樣子（地上不寫字）
for (const [kind, name] of [['chest', '12c_門口看寶箱'], ['shop', '12d_門口看商店'], ['rest', '12e_門口看休息'], ['elite', '12f_門口看精英']]) {
  const ok = await page.evaluate(k => {
    const t = Run.rooms.find(r => r.kind === k && !r.hidden); if (!t) return false;
    const d = Object.keys(t.doors).find(d => !['boss', 'secret'].includes(Run.rooms[t.doors[d]].kind)); if (!d) return false;
    const r = Run.rooms[t.doors[d]], back = OPP[d];
    r.cleared = 1; r.step = flowOf(r).length; r.used = {}; t.used = {};
    for (const q of W.players) enterRoom(q, r.id, null);
    const me = playerBySlot(1), o = roomOrg(r), dp = doorAt(back), [dx, dy] = DIRS[back];
    me.x = o.x + dp.x - dx * 120; me.y = o.y + dp.y - dy * 120; return true;
  }, kind);
  await wait(500);
  if (ok) await shot(name); else note(name, '這層沒有');
}
// 地圖（M）：點走過的房間瞬移過去
{
  const cur0 = await page.evaluate(() => myRoom().id);
  await page.keyboard.press('m'); await wait(300);
  await shot('12b_地圖');
  // 整層全開（只是看生成出來的地圖連不連得起來；截完還原）
  await page.evaluate(() => { window.__seen = Run.rooms.map(r => r.seen); for (const r of Run.rooms) r.seen = 1; RoomUI.refresh(); });
  await wait(200); await shot('12b3_地圖全開');
  await page.evaluate(() => { Run.rooms.forEach((r, i) => { r.seen = window.__seen[i]; }); RoomUI.refresh(); });
  // 滑鼠指到能去的房間（那間發亮）再點
  const pt = await page.evaluate(() => { const V = RoomUI.mapView, cv = document.querySelector('#panel .map-cv'); if (!V || !V.go.length) return null; const r = Run.rooms[V.go[0]], m = roomMid(r), b = cv.getBoundingClientRect(); return { id: r.id, x: b.left + (m.x / MT - V.i0) * V.k, y: b.top + (m.y / MT - V.j0) * V.k }; });
  let to = null;
  if (pt) { await page.mouse.move(pt.x, pt.y); await wait(200); await shot('12b2_地圖指到房間'); await page.mouse.click(pt.x, pt.y); to = pt.id; }
  await wait(900);
  note('地圖瞬移', await page.evaluate((a) => ({ from: a.cur0, to: a.to, now: myRoom().id, panel: RoomUI.on }), { cur0, to }));
}
// 王房
await page.evaluate(() => { const r = Run.rooms.find(x => x.kind === 'boss'); for (const q of W.players) enterRoom(q, r.id, null); const me = playerBySlot(1); me.hp = me.maxhp; me.inv = 4; });
await wait(1800);
await shot('13_王出現');
await fight(3000);
await shot('14_王戰');
note('王戰', await page.evaluate(() => ({ boss: W.boss && Math.round(W.boss.hp), hp: Math.round(playerBySlot(1).hp) })));
{ // 大光暈最多 3 團：王＋6 顆光球登記了 7 團，只有 3 團照原大小畫，其他降成小光暈
  await page.evaluate(() => { const me = playerBySlot(1); for (let i = 0; i < 6; i++) W.orbs.push({ id: 90000 + i, slot: 1, rm: me.room, t: 0, x: me.x - 150 + i * 60, y: me.y + 110 }); BIG.most = 0; });
  await wait(300); await shot('14b_光暈上限');
  const g = await page.evaluate(() => ({ registered: BIG.prev.size, most: BIG.most, max: GLOW_MAX }));
  note('光暈上限', g);
  if (g.most > g.max || g.registered <= g.max) note('錯誤', '大光暈同一幀超過上限，或沒有登記到超過上限的情況');
  await page.evaluate(() => { W.orbs = W.orbs.filter(o => o.id < 90000); });
}
{ // 王的衝撞撞碎大柱：碎的那一下（碎塊在空中）、落地後剩下的底座（只截那一塊）
  const ok = await page.evaluate(() => { const me = playerBySlot(1), rm = fightRoom(), O = terrain().obs[rm.id], i = O.reduce((b, o, k) => (Math.hypot(o.x - me.x, o.y - me.y) < Math.hypot(O[b].x - me.x, O[b].y - me.y) ? k : b), 0), o = O[i];
    W.enemies = []; W.boss.cd = 99; W.boss.m = null; const c = roomMid(rm); Object.assign(W.boss, { x: 2 * c.x - o.x, y: 2 * c.y - o.y });   // 王站到對角，不擋到要截的那塊
    Object.assign(me, { x: o.x - 90, y: o.y + 40, inv: 9 }); window.__smash = i; return !!o; });
  const clip = { x: 520, y: 250, width: 400, height: 300 };
  await wait(700); await page.screenshot({ path: path.join(OUT, '14c_大柱_碎之前.png'), clip });
  await page.evaluate(() => smashObstacle(window.__smash)); await wait(150);
  await page.screenshot({ path: path.join(OUT, '14c_大柱_碎的那一下.png'), clip });
  await wait(1400); await page.screenshot({ path: path.join(OUT, '14c_大柱_碎掉剩下.png'), clip });
  note('大柱撞碎', await page.evaluate(() => ({ broke: fightRoom().broke, blocking: pillarsIn(fightRoom()).length, chunks: Fx.chunks.length })));
  if (!ok) note('錯誤', '王房找不到大柱');
}
if (CH === 'digger') {
  await page.evaluate(() => { const me = playerBySlot(1), b = W.boss; me.inv = 4; me.cd = 0; W.enemies = []; b.cd = 99; b.x = me.x + b.r + 45; b.y = me.y; b.under = 0; });
  await page.mouse.move(1100, 450); await wait(100);
  await page.mouse.down({ button: 'right' }); await wait(60); await page.mouse.up({ button: 'right' }); await wait(300);
  await shot('14b_鏟子插王');
  note('鏟子插王', await page.evaluate(() => ({ pin: !!(W.boss.held && W.boss.held.pin), cd: +playerBySlot(1).cd.toFixed(1) })));
}
// 先站開：洞開在房間中間，站在那裡會直接掉下去、拍不到王房
await page.evaluate(() => { const me = playerBySlot(1), c = roomMid(myRoom()); me.x = c.x - 300; me.y = c.y + 150; W.boss.hp = 0; });
await wait(1200);
await shot('15_王倒下_洞');
note('王倒下', await page.evaluate(() => ({ floor: Run.floor, stairs: !!myRoom().stairs })));
// 遺物還沒選就踩洞：不會掉下去，選牌畫面直接跳出來；選了再踩才往下
await page.evaluate(() => { Object.assign(playerBySlot(1), roomMid(myRoom())); });
await wait(700);
note('沒選遺物踩洞', await page.evaluate(() => ({ floor: Run.floor, panel: RoomUI.on, offers: Run.offers[1].length })));
await shot('15b_沒選遺物踩洞');
for (let k = 0; k < 8 && await page.evaluate(() => Run.offers[1].length); k++) {   // 王：遺物三選一，接著強化三選一
  await page.evaluate(() => document.querySelector('[data-pick="0,0"]').click());
  await wait(250);
}
if (await page.evaluate(() => RoomUI.on)) await page.keyboard.press('Escape'); await wait(300);
await page.evaluate(() => { const me = Object.assign(playerBySlot(1), roomMid(myRoom())); me.askT = 0; });
await wait(1200);
await shot('16_第2層');
note('第 2 層', await page.evaluate(() => ({ floor: Run.floor, room: myRoom().kind, rooms: Run.rooms.length })));
await page.evaluate(() => { const r = Run.rooms.find(x => x.kind === 'boss'); for (const q of W.players) enterRoom(q, r.id, null); playerBySlot(1).inv = 5; });
await wait(1600);
await page.evaluate(() => { W.boss.cd = 99; W.boss.x = playerBySlot(1).x + 60; W.boss.y = playerBySlot(1).y - 260; });
await wait(800);
await shot('17_鑽地巨蟲');
await page.evaluate(() => { startFloor(2); const r = Run.rooms.find(x => x.kind === 'boss'); for (const q of W.players) enterRoom(q, r.id, null); playerBySlot(1).inv = 5; });   // 第 3 層的王才是最後
await wait(2200);
await shot('17b_墓王');
await page.evaluate(() => { W.boss.hp = 0; });
await wait(2600);
await shot('18_結算');
note('結算', await page.evaluate(() => ({ screen: App.screen, title: document.getElementById('resTitle').textContent })));
console.log(log.join('\n'));
console.log(errors.length ? '錯誤：\n' + errors.join('\n') : '沒有錯誤');
await browser.close();
process.exit(errors.length ? 1 : 0);
