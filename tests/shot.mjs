// 用真的 Chrome 開遊戲、跑一段單人並截圖（存到 tests/out/）：
//   起點（小地圖、門）→ 走進門 → 戰鬥房（下一刀的小圖示、翻牌出招）→ 清完拿獎勵（Tab 面板）→ 各種形狀和特性的刀光
//   → 融合台（選主牌副牌、預覽、融合）→ 休息 → 商店 → 裂牆打開密室 → 王 → 往下一層 → 第 2 層的王 → 結算
//   node shot.mjs [角色 blade|alch|guard]
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const GAME = pathToFileURL(path.join(here, '..', 'index.html')).href;
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const CH = process.argv[2] || 'blade';
const wait = ms => new Promise(r => setTimeout(r, ms));
const log = [];
const note = (k, v) => { if (process.env.SHOT_LOG) console.log(k, v); log.push(`${k}：${typeof v === 'string' ? v : JSON.stringify(v)}`); };

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'], defaultViewport: { width: 1440, height: 900 } });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
const shot = name => page.screenshot({ path: path.join(OUT, name + '.png') });
await page.goto(GAME); await wait(600);
await shot('1_選單');
await page.click('#solo');
await page.click(`[data-char="${CH}"]`); await wait(300);
// 選角色同一個畫面：下面是選中角色的說明和照流派分的牌池；網頁不能捲、出發固定在最下面
const lobby = await page.evaluate(() => { const L = document.getElementById('lobby'), go = document.getElementById('go').getBoundingClientRect();
  return { name: document.querySelector('.cd-name').textContent, pool: document.querySelectorAll('.cd-main .pool .card').length, deckDmg: [...document.querySelectorAll('.cd-deck .c-dmg')].map(b => b.textContent).join(','), scroll: L.scrollHeight > L.clientHeight + 1, goInView: go.bottom <= innerHeight }; });
note('選角色', lobby);
if (lobby.scroll || !lobby.goInView) note('錯誤', '選角色畫面會捲動，或出發按鈕在畫面外');
await shot('2_選角色');
await page.click('#go'); await wait(1200);
await shot('3_起點');
note('起點', await page.evaluate(() => ({ room: myRoom().kind, doors: openDoors(myRoom()), deck: deckOf(1).map(cardName).join('、') })));

// 站到某個門外走道的另一頭（＝走過去），等自己換到隔壁
async function walkDoor(d) {
  await page.evaluate(d => { const me = playerBySlot(1), dp = doorEnd(d); me.x = dp.x; me.y = dp.y; }, d);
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
// 升級：經驗差一點，打死一隻房間的怪 → 升級的大字、左下 Lv 和經驗條；三選一排著，打完這間才跳出來
note('升級', await page.evaluate(() => {
  const e = W.enemies.find(x => !x.dead && x.xp);
  if (!e) return '場上沒有房間的怪';
  Run.xp = xpNeed(Run.lv) - 0.01; e.hp = 1; hitEnemy(e, 99, 1, { ignoreShield: 1 });
  return { lv: Run.lv, xp: +Run.xp.toFixed(2), offers: Run.offers[1].length, panel: RoomUI.on };
}));
await wait(250);
await shot('4c_升級');
// 連擊：存了 3 層、下一張是重斬（腳下的格子、下一招寫多打幾點）
await page.evaluate(() => { const me = playerBySlot(1); me.pile = []; skipCard(me); skipCard(me); me.chain = 3; me.inv = 4; });
await wait(150);
await shot('4b_連擊');
note('連擊', await page.evaluate(() => ({ chain: playerBySlot(1).chain, next: cardName(peekCards(playerBySlot(1), 1)[0].card) })));
note('戰鬥房', await page.evaluate(() => ({ room: myRoom().kind, left: W.enemies.length + W.pending.length, played: W.stats[1].played })));
await killAll(); await wait(600);
// 清完：Tab 面板（獎勵、牌組）
await page.evaluate(() => { if (!Run.offers[1].length) addCardOffer(1); Run.changed(); });
await page.mouse.move(400, 500);
await page.waitForFunction(() => RoomUI.on, { timeout: 5000 }).catch(() => {});   // 有獎勵：房間收尾演完，選牌畫面自己跳出來
note('打完自己跳出選牌', await page.evaluate(() => RoomUI.on));
await shot('5_清完_自己跳出選牌');
note('獎勵', await page.evaluate(() => Run.offers[1].map(o => o.list.map(c => o.k === 'card' ? cardName(c) : RELICS[c].name).join('／'))));
await page.evaluate(() => document.querySelector('[data-pick="0,0"]').click()); await wait(300);
// 拖曳排順序：把剛拿到的（最後一張）拖到第一張前面（送瀏覽器真的拖曳事件）
{
  const before = await page.evaluate(() => deckOf(1).map(c => cardName(c)).join('→'));
  await page.evaluate(() => {
    const S = [...document.querySelectorAll('.slotw.drag')], from = S[S.length - 1], to = S[0], dt = new DataTransfer(), r = to.getBoundingClientRect();
    const ev = (el, type) => el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.left + 4, clientY: r.top + 20 }));
    ev(from, 'dragstart'); ev(to, 'dragover'); ev(to, 'drop'); ev(from, 'dragend');
  });
  await wait(300);
  await shot('5b_拖曳排順序');
  note('排順序', { before, after: await page.evaluate(() => deckOf(1).map(c => cardName(c)).join('→')), next: await page.evaluate(() => cardName(peekCards(playerBySlot(1), 1)[0].card)) });
}
await page.keyboard.press('Tab'); await wait(200);

// 各種形狀和特性的刀光：換成一副特別的牌，放一排很硬的怪來砍
if (CH === 'blade') {
  await page.evaluate(() => {
    const D = Run.decks[1];
    D.length = 0;
    for (const [id, tr] of [['whirl', ['boomerang', 'spin']], ['thrust', ['pierce', 'twice']], ['double', ['fan3', 'twice']], ['quake', ['knock', 'fly']], ['rend', ['vuln', 'fly', 'step']]]) { const c = makeCard(id); c.tr = tr; if (tr.includes('boomerang')) c.rc = 'boomerang'; if (tr.includes('fan3')) c.rc = 'fan3'; D.push(c); }
    const me = playerBySlot(1); me.pile = []; me.inv = 9;
    const r = myRoom(); r.cleared = 0; r.step = 0; beginFlow(r); r.step = ROOM_FLOW[r.kind].indexOf('intro'); W.stepOn = true; W.stepT = -1e9;   // 這間重新開打、停在出怪前（自己放硬怪）
    for (let i = 0; i < 6; i++) { const e = spawnEnemy('shield', me.x + 120 + (i % 3) * 60, me.y - 60 + Math.floor(i / 3) * 120); e.spawnT = 0; e.stun = 30; e.hp = e.maxhp = 3000; }
    Run.changed();
  });
  await wait(300);
  await page.mouse.move(900, 450);
  const frames = ['6a_刀光_1', '6b_刀光_2', '6c_刀光_3', '6d_刀光_4', '6e_刀光_5'];
  for (const f of frames) { await page.mouse.down(); await wait(140); await page.mouse.up(); await wait(120); await shot(f); await wait(350); }
  note('特性的牌', await page.evaluate(() => deckOf(1).map(c => cardName(c) + '[' + traitNames(c).join('・') + ']').join('、')));
  note('一排硬怪受傷', await page.evaluate(() => W.enemies.map(e => Math.round(e.maxhp - e.hp)).join(',')));
  await page.evaluate(() => { for (const e of W.enemies) { e.hp = 0; e.dead = true; } { const r = myRoom(); r.cleared = 1; r.step = ROOM_FLOW[r.kind].length; W.room = null; W.enemies = []; } Run.decks[1] = []; for (const [id, n] of CHARS.blade.start) for (let i = 0; i < n; i++) Run.decks[1].push(makeCard(id)); Run.decks[1].push(makeCard('whirl'), makeCard('toss')); playerBySlot(1).pile = []; Run.changed(); });
}

// 房間中間的東西：直接進那間房，站到中間按 E
async function visit(kind, name, act) {
  const id = await page.evaluate(k => { const r = Run.rooms.find(x => x.kind === k); if (!r) return -1; Run.offers[1] = []; for (const q of W.players) enterRoom(q, r.id, null); const me = playerBySlot(1); me.x = A.w / 2; me.y = A.h / 2 + 60; return r.id; }, kind);
  if (id < 0) return note(name, '這層沒有');
  await wait(400);
  await page.keyboard.press('e'); await wait(300);
  await shot(name);
  if (act) await act();
  await page.keyboard.press('Escape'); await wait(200);
}
await visit('fusion', '7_融合台', async () => {
  // 主牌選第一張有特性的、副牌選第二張不同特性的（竊影者：迴旋＋投擲＝迴旋鏢）
  const pickU = await page.evaluate(() => { const D = deckOf(1), w = D.find(c => c.id === 'whirl') || D.find(c => c.tr.length) || D[0], t = D.find(c => c.id === 'toss') || D.find(c => c !== w && c.tr.some(x => !w.tr.includes(x))) || D.find(c => c !== w); return [w.u, t.u]; });
  // 融合台：一打開就是選牌融合（不用再點「融合」）
  for (const u of pickU) { await page.evaluate(u => document.querySelector(`[data-card="${u}"]`).click(), u); await wait(100); }
  await shot('7b_融合預覽');
  const can = await page.evaluate(() => !!document.querySelector('[data-fuse]'));
  if (can) await page.evaluate(() => document.querySelector('[data-fuse]').click());
  await wait(200);
  note('融合', await page.evaluate(() => ({ deck: deckOf(1).map(c => cardName(c) + (c.tr.length ? '[' + traitNames(c).join('・') + ']' : '')).join('、'), used: !!myRoom().used[1] })));
});
await visit('rest', '8_休息', async () => {
  const n0 = await page.evaluate(() => deckOf(1).length);
  await page.evaluate(() => document.querySelector('[data-mode="rest"]').click()); await wait(100);
  await page.evaluate(() => document.querySelector('[data-card]').click()); await wait(100);
  await shot('8b_刪牌確認');
  await page.evaluate(() => document.querySelector('[data-card]').click()); await wait(200);   // 刪牌要點兩下
  note('休息刪牌', await page.evaluate(n0 => `${n0} → ${deckOf(1).length} 張`, n0));
});
await page.evaluate(() => { Run.gold[1] = 100; Run.changed(); });
await visit('shop', '9_商店', async () => {
  await page.evaluate(() => document.querySelector('[data-buy="0"]').click()); await wait(200);
  note('商店買牌', await page.evaluate(() => ({ gold: Run.gold[1], deck: deckOf(1).length })));
  note('商店沒有融合', await page.evaluate(() => !document.querySelector('[data-mode="fuse"]')));
  // 錢不夠：按不了的寫還差多少
  await page.evaluate(() => { Run.gold[1] = 5; Run.changed(); RoomUI.refresh(); }); await wait(150);
  note('商店錢不夠', await page.evaluate(() => [...document.querySelectorAll('.choice .why')].map(x => x.textContent).join('／')));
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
  const me = playerBySlot(1), dp = doorPos(r.hidden); me.x = clamp(dp.x, 60, A.w - 60); me.y = clamp(dp.y, 60, A.h - 60);
  if (W.room === r.id) { r.step = ROOM_FLOW[r.kind].length; r.cleared = 1; W.room = null; } W.pending = []; W.enemies = [];   // 裂牆那間如果是戰鬥房：當作打完了
  return {};
});
if (cracked) {
  await wait(500);
  // 鏡頭移過去之後才算裂縫在螢幕上的位置
  const cp = await page.evaluate(() => { const r = myRoom(), dp = doorPos(r.hidden); return R.toScreen(dp.x, dp.y); });
  cracked.x = clamp0(cp.x, 1440); cracked.y = clamp0(cp.y, 900);
  await shot('11a_裂牆');
  await page.mouse.move(cracked.x, cracked.y); await page.mouse.down(); await wait(300); await page.mouse.up(); await wait(400);
  await shot('11b_牆打開');
  note('密室', await page.evaluate(() => { const r = Run.rooms.find(x => x.hidden); return { revealed: !!r.revealed, doors: openDoors(r) }; }));
  await visit('secret', '11c_密室遺物', async () => { await page.evaluate(() => document.querySelector('[data-pick="0,0"]').click()); await wait(200); note('遺物', await page.evaluate(() => relicsOf(1).map(id => RELICS[id].name))); });
}
// 小地圖（全部打開來看）
await page.evaluate(() => { for (const r of Run.rooms) { r.known = 1; } });
await wait(200);
await shot('12_小地圖');
// 地圖（M）：點走過的房間瞬移過去
{
  const cur0 = await page.evaluate(() => myRoom().id);
  await page.keyboard.press('m'); await wait(300);
  await shot('12b_地圖');
  const to = await page.evaluate(() => { const b = document.querySelector('[data-warp]'); if (!b) return null; const id = +b.dataset.warp; b.click(); return id; });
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
// 先站開：洞開在房間中間，站在那裡會直接掉下去、拍不到王房
await page.evaluate(() => { const me = playerBySlot(1); me.x = A.w / 2 - 300; me.y = A.h / 2 + 150; W.boss.hp = 0; });
await wait(1200);
await shot('15_王倒下_洞');
note('王倒下', await page.evaluate(() => ({ floor: Run.floor, stairs: !!myRoom().stairs })));
// 遺物還沒選就踩洞：不會掉下去，選牌畫面直接跳出來；選了再踩才往下
await page.evaluate(() => { const me = playerBySlot(1); me.x = A.w / 2; me.y = A.h / 2; });
await wait(700);
note('沒選遺物踩洞', await page.evaluate(() => ({ floor: Run.floor, panel: RoomUI.on, offers: Run.offers[1].length })));
await shot('15b_沒選遺物踩洞');
while (await page.evaluate(() => Run.offers[1].length)) { await page.evaluate(() => document.querySelector('[data-pick="0,0"]').click()); await wait(250); }
await page.keyboard.press('Escape'); await wait(300);
await page.evaluate(() => { const me = playerBySlot(1); me.x = A.w / 2; me.y = A.h / 2; me.askT = 0; });
await wait(1200);
await shot('16_第2層');
note('第 2 層', await page.evaluate(() => ({ floor: Run.floor, room: myRoom().kind, rooms: Run.rooms.length })));
await page.evaluate(() => { const r = Run.rooms.find(x => x.kind === 'boss'); for (const q of W.players) enterRoom(q, r.id, null); playerBySlot(1).inv = 5; });
await wait(1600);
await page.evaluate(() => { W.boss.cd = 99; W.boss.x = playerBySlot(1).x + 60; W.boss.y = playerBySlot(1).y - 260; });
await wait(800);
await shot('17_鑽地巨蟲');
await page.evaluate(() => { W.boss.hp = 0; });
await wait(2600);
await shot('18_結算');
note('結算', await page.evaluate(() => ({ screen: App.screen, title: document.getElementById('resTitle').textContent })));
console.log(log.join('\n'));
console.log(errors.length ? '錯誤：\n' + errors.join('\n') : '沒有錯誤');
await browser.close();
process.exit(errors.length ? 1 : 0);
