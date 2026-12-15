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
// 初始畫面也開得到圖鑑
await page.click('#codexBtn'); await wait(200);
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
await page.click('#solo');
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
await page.click('#go'); await wait(1200);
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
{ const b = await page.evaluate(() => { const r = document.querySelector('#panel .hand-row .card').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await page.mouse.move(b[0], b[1]); await new Promise(r => setTimeout(r, 200)); await shot('5b_牌組說明框'); await page.mouse.move(5, 5); }
note('獎勵', await page.evaluate(() => Run.offers[1].map(o => o.k + ':' + (o.list || []).map(c => o.k === 'relic' ? RELICS[c].name : o.k === 'lvl' ? c.t : c.up ? RMB_UPS[c.up].name : c.id ? cardName(c) : c).join('／'))));
// 升級先選長哪裡：這裡選「牌」（沒有就把牌補進去），再從三張牌選第一張
await page.evaluate(() => { const o = Run.offers[1][0]; if (o && o.k === 'lvl') { if (!o.list.some(c => c.t === 'card')) o.list[0] = { t: 'card' }; RoomUI.refresh(); document.querySelector(`[data-pick="0,${o.list.findIndex(c => c.t === 'card')}"]`).click(); } }); await wait(300);
await shot('5c_升級選牌_再三選一');
await page.evaluate(() => document.querySelector('[data-pick="0,0"]').click()); await wait(300);
// 拖曳排順序：用滑鼠把剛拿到的（最後一張）拖到第一張前面；拖到一半截一張（牌浮起來、原位留空位）
{
  const before = await page.evaluate(() => deckOf(1).map(c => cardName(c)).join('→'));
  const [from, to] = await page.evaluate(() => { const S = [...document.querySelectorAll('.slotw.drag')], c = x => { const r = x.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.left]; }; return [c(S[S.length - 1]), c(S[0])]; });
  await page.mouse.move(from[0], from[1]); await page.mouse.down();
  for (let i = 1; i <= 12; i++) { await page.mouse.move(from[0] + (to[2] + 8 - from[0]) * i / 12, from[1] - 30 * Math.sin(Math.PI * i / 12)); await wait(16); }
  await wait(250);
  await shot('5c_拖曳中');
  await page.mouse.up(); await wait(300);
  await shot('5b_拖曳排順序');
  const after = await page.evaluate(() => deckOf(1).map(c => cardName(c)).join('→'));
  note('排順序', { before, after, next: await page.evaluate(() => cardName(peekCards(playerBySlot(1), 1)[0].card)) });
  if (after === before) note('錯誤', '拖曳之後順序沒變');
}
// 共用牌（照抄別張）：插進牌組看牌面；關掉面板後看腳下「下一張」寫抄的是誰；最前面的突刺→迴旋→連刺顏色接上（紅、藍色塊）
await page.evaluate(() => { const D = Run.decks[1]; D.unshift(makeCard('mirror')); D.unshift(makeCard('thrust'), makeCard('whirl'), makeCard('double')); D.splice(3, 0, makeCard('echo')); D.push(makeCard('backecho')); Run.changed(); });
await wait(400);
await shot('5d_共用牌_照抄');
note('共用牌', await page.evaluate(() => deckOf(1).map(c => cardName(c)).join('→') + '｜下一張：' + (p => { const n = peekCards(p, 1)[0]; return (n.via ? cardName(n.via) + '・' : '') + cardName(n.card); })(playerBySlot(1))));
{ // 翻面：點迴旋上面的 ⇄，突刺接不上迴旋（迴旋接連刺變成開頭）；再點一次翻回來。前三條接縫：突刺紅迴旋、迴旋藍連刺、連刺紅回音（RBR）
  const lk = () => page.evaluate(() => deckLinks(1).slice(0, 3).map(x => x || '-').join(''));
  const before = await lk(), u = await page.evaluate(() => deckOf(1)[1].u);
  await page.evaluate(u => document.querySelector(`[data-flip="${u}"]`).click(), u); await wait(300);
  const flipped = await lk(); await shot('5d2_翻面');
  await page.evaluate(u => document.querySelector(`[data-flip="${u}"]`).click(), u); await wait(300);
  note('翻面', { before, flipped, back: await lk() });
  if (before !== 'RBR' || flipped === before || await lk() !== before) note('錯誤', '翻面之後接法沒變');
}
{ // 拖曳預告：把連刺拖到突刺前面還沒放下（連刺接不上突刺、突刺還接迴旋），接縫照新位置先亮；拖回原位放下，順序不變
  const lk = () => page.evaluate(() => deckLinks(1).slice(0, 3).map(x => x || '-').join(''));
  const pos = i => page.evaluate(i => { const r = document.querySelectorAll('.slotw.drag')[i].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.left]; }, i);
  const [from, to] = [await pos(2), await pos(0)];
  await page.mouse.move(from[0], from[1]); await page.mouse.down();
  for (let i = 1; i <= 10; i++) { await page.mouse.move(from[0] + (to[2] + 8 - from[0]) * i / 10, from[1] - 20 * Math.sin(Math.PI * i / 10)); await wait(16); }
  await wait(300);
  const pre = await page.evaluate(() => [...document.querySelectorAll('#panel .slotw')].slice(0, 3).map(x => { const j = x.querySelector('.cj.pre'); return j && getComputedStyle(j).display !== 'none' ? 'x' : '-'; }).join(''));
  await shot('5d3_拖曳預告');
  for (let i = 1; i <= 10; i++) { await page.mouse.move(to[2] + 8 + (from[0] + 12 - to[2] - 8) * i / 10, from[1]); await wait(16); }   // 停在原位置中間偏右（正中間會碰到欄寬的小數點，左右半邊判斷不穩）
  await wait(250); await page.mouse.up(); await wait(300);
  note('拖曳預告', { pre, after: await lk(), order: await page.evaluate(() => deckOf(1).slice(0, 4).map(c => cardName(c)).join('→')) });
  if (pre !== '-x-' || await lk() !== 'RBR') note('錯誤', '拖曳中的接縫沒有照新位置預告');
}
{ // 兩端的變化：踏步斬接左端白的迴旋（黃）；連刺右端白，接連閃左黃（黃）；後面的突刺右端白，接融好的突刺左藍（藍）。暫時換一副牌看，看完換回來
  const got = await page.evaluate(() => {
    const D = Run.decks[1], mk = (id, e, v) => Object.assign(makeCard(id), e ? { e, v } : {});
    window._keep = D.slice(); D.length = 0; D.push(mk('stepcut'), mk('whirl', ['W', 'B'], 'white'), mk('upper', ['R', 'R']), mk('double', ['B', 'W'], 'white'), mk('flurry'), mk('thrust', ['B', 'W'], 'white'), (c => Object.assign(c, (r => ({ fu: r.fu, e: r.e }))(fuseResult(c, [makeCard('whirl')], 'R'))))(mk('thrust')));
    Run.changed(); RoomUI.refresh();
    return { lk: deckLinks(1).map(x => x || '-').join('') };
  });
  await wait(300); await shot('5d4_兩端變化');
  await page.evaluate(() => { const D = Run.decks[1]; D.length = 0; D.push(...window._keep); Run.changed(); RoomUI.refresh(); }); await wait(300);
  note('兩端變化', got.lk);
  if (got.lk !== 'Y--Y-B-') note('錯誤', '變化的兩端沒照規則接');
}
// 嵌寶石：正常拖進孔、放開後手還在動，畫面上不能留下拿著的寶石圖（關掉面板也是）
{
  const keep = await page.evaluate(() => { const k = JSON.stringify({ g: Run.decks[1].map(c => c.g || null), b: Run.gems[1] }); Run.gems[1] = ['hp', 'dash', 'regen']; Run.changed(); RoomUI.refresh(); return k; });
  await wait(200);
  let n = 0;
  for (let k = 0; k < 3; k++) {
    const a = await (await page.$('#panel .gem32[data-bag]'))?.boundingBox(), b = await (await page.$('#panel .sock[data-sock]:not(.has)'))?.boundingBox();
    if (!a || !b) break;
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 });
    await page.mouse.up(); await page.mouse.move(b.x + b.width / 2 + 30, b.y + b.height / 2 + 30, { steps: 3 }); await wait(300); n++;
  }
  const left = await page.evaluate(() => document.querySelectorAll('.gem-ghost, .gem-fly').length);
  note('嵌寶石', `嵌 ${n} 次，畫面上留下 ${left} 顆`);
  if (!n || left) note('錯誤', '嵌寶石後畫面上留下拿著的寶石圖（或孔找不到）');
  await page.evaluate(k => { const K = JSON.parse(k); Run.decks[1].forEach((c, i) => { c.g = K.g[i]; }); Run.gems[1] = K.b; Run.changed(); RoomUI.refresh(); }, keep); await wait(200);
}
await page.keyboard.press('Tab'); await wait(300);
if (await page.evaluate(() => document.querySelectorAll('.gem-ghost').length)) note('錯誤', '關掉面板後還留著拿著的寶石圖');
await shot('5e_下一張_照抄');

// 各種形狀和特性的刀光：換成一副特別的牌，放一排很硬的怪來砍（null＝照牌本來的特性）
const SLASH_DECKS = {
  blade: [['whirl', ['boomerang', 'spin']], ['thrust', ['pierce', 'twice']], ['storm', null], ['zap', null], ['arcslash', null]],   // 雷舞讓一排帶電，雷刃打一隻、旁邊的分到，放電斬把電放掉
  great: [['slash', null], ['heavy', null], ['quake', null]],   // 大劍：範圍大；重斬、震地破甲上易傷
  gunner: [['nockcard', null], ['nockcard', null], ['volley', null], ['frost', null], ['icebreak', null]],   // 搭兩支再齊射；寒霜箭上冰、碎冰箭打碎
  medic: [['scan', null], ['bind', null], ['sanct', null]],   // 聖光波、束縛上虛弱，聖域留在地上
  alch: [['vial', null], ['plague', null], ['vial', null]],   // 毒瓶疊毒、擴散瓶分給旁邊
  guard: [['bash', null], ['spinshield', null], ['crush', null]],   // 盾：推、轉一圈、砸
  digger: [['swing', null], ['pitline', null], ['smash', null]],   // 先鏟起一隻：掄一圈、挖坑、砸下去
};
// 每個角色一對兩端顏色對得上的牌（接成一串、融合都用）
const MERGE_SHOT = { blade: ['thrust', 'whirl'], great: ['allin', 'heavy'], alch: ['pullvial', 'knife'], guard: ['rift', 'spinshield'], gunner: ['frost', 'frostring'], medic: ['smite', 'scan'], digger: ['spade', 'smash'] };
if (SLASH_DECKS[CH]) {
  await page.evaluate(list => {
    const D = Run.decks[1];
    D.length = 0;
    for (const [id, tr] of list) { const c = makeCard(id); if (tr) c.tr = tr; if (c.tr.includes('boomerang')) c.rc = 'boomerang'; if (c.tr.includes('fan3')) c.rc = 'fan3'; D.push(c); }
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
  {   // 骨牌接法：兩端顏色對上的兩張接成一招；拍後一張出手的那一下（面板的色塊在 5d）
    await page.evaluate(ids => { Run.decks[1] = ids.map(id => makeCard(id)).concat([makeCard(CHARS[playerBySlot(1).char].basic)]); const me = playerBySlot(1); me.pile = []; me.act = null; me.later = []; Run.changed(); }, MERGE_SHOT[CH]);
    await wait(300);
    note('接成一串', await page.evaluate(() => { const n = peekCards(playerBySlot(1), 1)[0]; return n.links.length ? cardName(n.card) + n.links.map(l => '→' + LINKS[l.col].name + cardName(l.card)).join('') : '沒接上'; }));
    await page.mouse.down(); await wait(50); await page.mouse.up(); await wait(CH === 'alch' ? 560 : 300);
    await shot('6n_接成一串_後一張出手');
    await page.waitForFunction(() => Fx.anims.some(a => a.col), { timeout: 2000 }).catch(() => {});   // 慢的牌（捨身斬、裂地）後一張比拍照晚出
    await wait(60); await shot('6n2_接上的刀光帶色');
    const tint = await page.evaluate(() => [...new Set(Fx.anims.filter(a => a.col).map(a => a.col))].join(''));   // 接在串裡的刀光帶接上的顏色
    note('接上的刀光顏色', tint || '沒有');
    if (!tint && CH !== 'alch') note('錯誤', '接在串裡的刀光沒有帶接上的顏色');
    await wait(400);
    // 接上的那一下（第十節）：紅三張（環、2 連、追線、最後一下）、黃一組、藍的喘裡衝刺（殘影）、紅的喘裡衝刺（斷招變灰）；只截人身邊
    const clip = { x: 520, y: 250, width: 400, height: 300 }, snapC = n => page.screenshot({ path: path.join(OUT, n + '.png'), clip });
    const deckOfEnds = ends => page.evaluate(ends => { const me = playerBySlot(1), b = CHARS[me.char].basic; Run.decks[1] = ends.map(k => Object.assign(makeCard(b), { e: k.split('') })); Object.assign(me, { pile: [], act: null, later: [], combo: null, inv: 9, dashCd: 0 }); Fx.chainN = null; W.enemies.forEach((e, i) => { e.x = i ? me.x - 900 : me.x + 40; e.y = i ? me.y : me.y + 40; e.stun = 9; e.hp = e.maxhp = 9999; }); Run.changed(); }, ends);
    const press = async () => { await page.mouse.down(); await wait(30); await page.mouse.up(); };
    const until = (f, arg) => page.waitForFunction(f, { timeout: 3000 }, arg).catch(() => null);
    const seen = {};
    await deckOfEnds(['-R', 'RR', 'R-']); await wait(150); await press();
    seen.r2 = !!await until(() => Fx.chainN && Fx.chainN.n === 2); await snapC('6p_紅_2連');
    seen.fin = !!await until(() => Fx.chainN && Fx.chainN.fin); await wait(30); await snapC('6q_紅_最後一下');
    await wait(700);
    await deckOfEnds(['-Y', 'YY', 'Y-']); await wait(150); await press();
    seen.y = !!await until(() => Fx.chainN && Fx.chainN.n === 3 && Fx.chainN.fin); await wait(30); await snapC('6r_黃_一組');
    await wait(700);
    await deckOfEnds(['-B', 'BB', 'B-']); await wait(150); await press();
    await until(() => Fx.chainN && Fx.chainN.n === 2 && breathing(playerBySlot(1)) && comboBlue(playerBySlot(1)));
    await page.keyboard.press(' '); seen.b = !!await until(() => Fx.ghosts.length >= 2 && Fx.chainN && !Fx.chainN.cut); await snapC('6s_藍_衝刺殘影');
    await wait(900);
    await deckOfEnds(['-R', 'RR', 'R-']); await wait(150); await press();
    await until(() => Fx.chainN && Fx.chainN.n === 2 && breathing(playerBySlot(1)));
    await page.keyboard.press(' '); seen.cut = !!await until(() => Fx.chainN && Fx.chainN.cut); await wait(120); await snapC('6t_斷招_連段變灰');
    note('接上的那一下', seen);
    if (Object.values(seen).some(v => !v)) note('錯誤', '接上的那一下有幾種沒出現：' + Object.keys(seen).filter(k => !seen[k]).join(','));
    await wait(600);
    // 融合：同一對牌融成一張，第二段接在第一段打到的地方、同一下打；同一隻挨好幾段合成一個大數字
    await page.evaluate(ids => { const c = makeCard(ids[0]), r = fuseResult(c, [makeCard(ids[1])], 'Y'); Object.assign(c, { fu: r.fu, e: r.e }); Run.decks[1] = [c]; const me = playerBySlot(1); me.pile = []; me.act = null; me.later = []; me.cd = 0; Fx.nums = [];
      const L = moveDef(me, 'c' + c.u), t = SHAPE_SIM[L.shape].land(me, L, me.aim, me)[0];   // 擺在第一段打到的地方（瓶子是落點）
      W.enemies.filter(e => !e.dead).forEach((e, i) => { e.x = t.x + (i % 3 - 1) * 40; e.y = t.y + (Math.floor(i / 3) - 0.5) * 60; e.a = me.aim; }); Run.changed(); }, MERGE_SHOT[CH]);
    await wait(200);
    await page.mouse.down(); await wait(50); await page.mouse.up();
    await page.waitForFunction(() => Fx.nums.some(n => n.n > 1), { timeout: 2500 }).catch(() => {});
    await wait(40); await shot('6o_融合的一刀');
    const merged = await page.evaluate(() => Fx.nums.filter(n => n.n > 1).map(n => `${n.v}（${n.n} 段）`).join('、'));
    note('融合的一刀', merged || '沒有合成的數字');
    if (!merged) note('錯誤', '融合的兩段沒有同一下打中同一隻');
    await wait(500);
  }
  {   // 蓄力動畫（姿勢照武器）：蓄一半、快滿、放開（數字跳出）；不是葬劍士的拿基本牌加蓄力
    await page.evaluate(ch => { if (ch !== 'great') CARDS.shotHold = Object.assign({}, CARDS[CHARS[ch].basic], { mode: 'hold' }); Run.decks[1] = [makeCard(ch === 'great' ? 'bigcharge' : 'shotHold')]; const me = playerBySlot(1); me.pile = []; drawCard(me); me.cd = 0; me.y += 130; const e = W.enemies.find(x => !x.dead); if (e) { e.x = me.x + Math.cos(me.aim) * 90; e.y = me.y + Math.sin(me.aim) * 90; e.a = Math.PI + me.aim; e.hp = e.maxhp = 9999; } }, CH);   // 走出柱子後面、面前擺一隻（盾朝這邊也會被蓄力斬打穿）
    await wait(500);
    await page.mouse.down(); await wait(450); await shot('6h_蓄力_一半'); await wait(280); await shot('6i_蓄力_快滿'); await page.mouse.up(); await wait(90); await shot('6j_放開_數字跳出'); await wait(300); await shot('6k_數字往上淡出');
    await page.evaluate(() => { const me = playerBySlot(1); Run.relics[1].push('riposte'); me.inv = 0; me.dInv = 0; hurtPlayer(me, 1, null); me.inv = 9; }); await wait(150); await shot('6l_反擊架式_下一張格擋');   // 遺物：被打中後下一張加格擋（HUD 小卡上標）
  }
  if (CH === 'alch') { await wait(500); await shot('6d_凍住'); note('凍住', await page.evaluate(() => W.enemies.filter(e => e.frozen > 0).length + ' 隻')); }
  note('特性的牌', await page.evaluate(() => deckOf(1).map(c => cardName(c) + '[' + traitNames(c).join('・') + ']').join('、')));
  note('一排硬怪受傷', await page.evaluate(() => W.enemies.map(e => Math.round(e.maxhp - e.hp)).join(',')));
  await page.evaluate(ch => { for (const e of W.enemies) { e.hp = 0; e.dead = true; } { const r = myRoom(); r.cleared = 1; r.step = ROOM_FLOW[r.kind].length; W.room = null; W.enemies = []; } Run.decks[1] = []; for (const [id, n] of CHARS[ch].start) for (let i = 0; i < n; i++) Run.decks[1].push(makeCard(id)); if (ch === 'blade') Run.decks[1].push(makeCard('whirl'), makeCard('toss')); playerBySlot(1).pile = []; Run.changed(); }, CH);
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
await visit('fusion', '7_融合台', async () => {
  // 放一對牌，挑第一對融得了、不是特別配方的（接法自己選：選了兩張先幫忙選兩頭對上的顏色，沒對上再點黃）
  const pickU = await page.evaluate(ids => { Run.decks[1].push(...ids.map(id => makeCard(id))); Run.changed(); const D = deckOf(1); for (const a of D) for (const b of D) if (canFuse(a, [b], 'Y') && !fuseRecipe(a, [b])) return [a.u, b.u]; return [D[0].u, D[1].u]; }, MERGE_SHOT[CH]);
  await wait(300);
  // 融合台：一打開就是選牌融合（不用再點「融合」）
  for (const u of pickU) { await page.evaluate(u => document.querySelector(`[data-card="${u}"]`).click(), u); await wait(100); }
  if (await page.evaluate(() => !RoomUI.fuseCol)) { await page.evaluate(() => document.querySelector('[data-fcol="Y"]').click()); await wait(100); }
  await shot('7b_融合預覽');
  { // 融合台拖曳：主牌拖到副牌那格＝互換（拖到一半截一張）
    const pt = await page.evaluate(() => { const c = q => { const r = document.querySelector(q).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }; return { a: c('[data-aslot="0"] .card'), b: c('[data-aslot="1"] .card'), sel: RoomUI.sel.slice() }; });
    await page.mouse.move(pt.a.x, pt.a.y); await page.mouse.down(); await page.mouse.move(pt.a.x + 30, pt.a.y, { steps: 3 }); await page.mouse.move(pt.b.x, pt.b.y, { steps: 6 }); await wait(80);
    await shot('7c_融合台_拖曳中');
    await page.mouse.up(); await wait(150);
    const after = await page.evaluate(() => RoomUI.sel.slice());
    note('融合台拖曳互換', { before: pt.sel, after });
    if (after.join() !== pt.sel.slice().reverse().join()) note('錯誤', '融合台主牌拖到副牌沒有互換');
    await page.evaluate(() => { RoomUI.sel.reverse(); const [a, b] = RoomUI.sel.map(u => findCard(1, u)); RoomUI.fuseCol = fuseSuggest(a, b) || (canFuse(a, [b], 'Y') ? 'Y' : null); RoomUI.refresh(); }); await wait(100);   // 換回去，照原本的流程融
  }
  const can = await page.evaluate(() => !!document.querySelector('[data-fuse]:not(.dis)'));
  if (can) await page.evaluate(() => document.querySelector('[data-fuse]').click());
  await wait(200);
  note('融合', await page.evaluate(() => ({ deck: deckOf(1).map(c => cardName(c) + (c.tr.length ? '[' + traitNames(c).join('・') + ']' : '')).join('、'), used: !!myRoom().used[1] })));
  if (!can) note('錯誤', '融合台挑不到融得了的兩張');
});
{ // 精英的寶石：一整塊石板、全部拿走；有會亮的空孔就飛進去、那張牌上「嵌進來了」
  const st = await page.evaluate(() => { const D = deckOf(1); D[0].e = ['-', 'R']; D[0].fl = 0; D[1].e = ['R', '-']; D[1].fl = 0; for (const c of D.slice(2)) c.e = ['-', '-']; for (const c of D) delete c.g; Run.gems[1] = []; Run.offers[1] = [{ k: 'gems', list: ['str', 'hp', 'speed'] }]; Run.changed(); RoomUI.open(); return gemPlan(1, ['str', 'hp', 'speed']).map(g => g.u != null); });
  await wait(300);
  const sl = await page.evaluate(() => { const r = document.querySelector('#panel .gemslab .gs').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await page.mouse.move(sl.x, sl.y); await wait(150); await shot('9g_精英寶石');
  await page.evaluate(() => [...document.querySelectorAll('#panel [data-pick="0,0"]')].pop().click());
  await wait(120); await shot('9h_寶石飛進孔'); await wait(330); await shot('9i_嵌進來了');
  const got = await page.evaluate(() => ({ on: deckOf(1).slice(0, 2).map(c => gemsOf(c).join('|')), bag: Run.gems[1].slice(), left: Run.offers[1].length, btn: document.querySelector('#panel .btn') && document.querySelector('#panel .btn').textContent }));
  note('精英寶石全部拿', { plan: st, got });
  if (got.on.join(' ') !== '|str hp|' || got.bag.join() !== 'speed') note('錯誤', '精英寶石沒有照順序嵌進會亮的空孔');
  await wait(900); await page.keyboard.press('Escape'); await wait(200);
}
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
  await visit('secret', '11c_密室遺物', async () => {
    for (const [id, x, y] of await page.evaluate(() => [...document.querySelectorAll('[data-relic]')].map(e => { const r = e.getBoundingClientRect(); return [e.dataset.relic, r.x + r.width / 2, r.y + r.height / 2]; }))) {
      await page.mouse.move(x, y); await wait(150); await shot(`11d_遺物示範_${id}`);
    }
    await page.mouse.move(5, 5); await wait(300);
    for (const id of ['sidestep', 'recall', 'reverse', 'finale']) for (let k = 0; k < 5; k++) {   // 沒抽到的也看一次；面板重畫會洗掉，截完還在才算
      await page.evaluate(id => RoomUI.relicDemo(id), id); await shot(`11d_遺物示範_${id}`);
      if (await page.evaluate(() => !!document.querySelector('#panel .d-svg, #panel .d-tag'))) break;
    }
    await page.evaluate(() => RoomUI.relicDemo(null));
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
for (let k = 0; k < 8 && await page.evaluate(() => Run.offers[1].length); k++) {   // 王：遺物三選一，接著強化（點一張牌）
  if (await page.evaluate(() => RoomUI.pickMode === 'upg')) { await shot('15c_王_強化選牌'); await page.evaluate(() => document.querySelector('#panel .hand-row .card.pickable').click()); }
  else await page.evaluate(() => document.querySelector('[data-pick="0,0"]').click());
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
await page.evaluate(() => { W.boss.hp = 0; });
await wait(2600);
await shot('18_結算');
note('結算', await page.evaluate(() => ({ screen: App.screen, title: document.getElementById('resTitle').textContent })));
console.log(log.join('\n'));
console.log(errors.length ? '錯誤：\n' + errors.join('\n') : '沒有錯誤');
await browser.close();
process.exit(errors.length ? 1 : 0);
