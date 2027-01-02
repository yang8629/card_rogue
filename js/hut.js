// DECKSTRIKE · hut.js：一局之前的小屋（規則）：一間沒有怪的房間，走近東西按 E 用，全隊站到大門前就開始。畫面、按鍵在 hut_ui.js
//   Run.hut＝{ grade 選第幾難度, top 最高能選幾, look 房主的東西長怎樣（變強幾級、解鎖什麼…，只給畫面用） }，不在小屋就是 null；W.hutT＝全隊站在門口幾秒了
//   變強、換角色、帶遺物改的是自己電腦的存檔（save.js），改完重新報給房主（Lobby.sendMine）→ 房主 hutSync(名單) → 送給全隊各自 hutSync
'use strict';

// 東西在哪（房間座標；樣子在 hut_art.js）、r 站多近才算。o＝北牆牆腳正中間
const HUT = {
  o: [800, 240], box: [270, 20, 1330, 730],   // 鏡頭最多看到哪：牆的外緣
  spawn: [800, 490], gate: { x: 800, y: 240, r: 72 },
  things: [
    { k: 'gate', x: 800, y: 240, r: 72 }, { k: 'lever', x: 920, y: 355, r: 50 }, { k: 'mirror', x: 1020, y: 473, r: 80 },
    { k: 'hp', x: 532, y: 240, r: 90 }, { k: 'dmg', x: 380, y: 420, r: 75 }, { k: 'pot', x: 347, y: 583, r: 75 },
    { k: 'dummy', x: 1215, y: 567, r: 80 }, { k: 'book', x: 367, y: 240, r: 75 },
    { k: 'crypt', x: 800, y: 650, r: 70 },   // 地窖的木門：紅毯尾端，平的、不擋路
  ],
  shelf: { cx: 252, r: 48, n: 8, x: i => 1001 + (i % HUT.shelf.n) * 32.5, y: i => 348 - Math.floor(i / HUT.shelf.n) * 32 },   // 遺物架 3 排 8 格（cx：架子中間離大門幾格）：左右走換哪一格，貼著架子是最下面那排、退後一步是上面那排
  stage: [5, 24],   // 屋子變亮變滿：變強幾級＋各角色練了幾級加起來到多少
  // 擺設：from 第幾階段開始有
  decor: [
    { k: 'bed', x: 532, y: 657 }, { k: 'coffin', x: 1020, y: 667 },
    { k: 'barrel', x: 442, y: 297, from: 1 }, { k: 'lamp', x: 1258, y: 370, from: 1 }, { k: 'table', x: 612, y: 463, from: 1 }, { k: 'stool', x: 553, y: 483, from: 1 }, { k: 'crate', x: 305, y: 687, from: 1 },
    { k: 'stand', x: 737, y: 333, from: 1 }, { k: 'stand', x: 863, y: 333, from: 1 },
    { k: 'stand', x: 737, y: 447, from: 2 }, { k: 'stand', x: 863, y: 447, from: 2 }, { k: 'stand', x: 737, y: 560, from: 2 }, { k: 'stand', x: 863, y: 560, from: 2 },
    { k: 'stool', x: 672, y: 487, from: 2 }, { k: 'lamp', x: 442, y: 677, from: 2 }, { k: 'barrel', x: 305, y: 390, from: 2 }, { k: 'crate', x: 1295, y: 677, from: 2 }, { k: 'barrel', x: 1262, y: 690, from: 2 },
  ],
  // 擋路：左右各多寬、圓多大（沿底邊排一排圓）。紅毯（x 757～843）從出生點到大門一路不能有東西
  solid: { shelf: [144, 12], bed: [56, 12], coffin: [48, 12], table: [36, 10], stool: [10, 9], barrel: [14, 14], crate: [16, 13], lamp: [7, 7], stand: [7, 7], dmg: [44, 11], pot: [26, 11], mirror: [26, 10], lever: [11, 11] },
};
// 第幾階段（房主的）：0 又暗又空、1 補好了、2 整間亮
const hutStage = () => { const L = (Run.hut || {}).look || {}, n = Object.values(L.up || {}).reduce((a, b) => a + b, 0) + (L.lv || 0); return HUT.stage.filter(x => n >= x).length; };
const hutDecor = () => { const st = hutStage(); return HUT.decor.filter(d => (d.from || 0) <= st); };
// 擋路的圓（世界座標，跟障礙物同一種）；遺物架前面留一步：站在最下面那排，頭才不會蓋到格子
const hutSolid = () => [{ k: 'shelf', x: HUT.o[0] + HUT.shelf.cx / CFG.VIEW.worldPx, y: 263 }, ...HUT.things, ...hutDecor()].filter(t => HUT.solid[t.k]).flatMap((t, i) => { const [w, r] = HUT.solid[t.k], n = Math.max(1, Math.ceil((w - r) / r) + 1), q = inRoom(Run.rooms[0], t.x, t.y - r * 0.7); return Array.from({ length: n }, (_, k) => [q.x + (n > 1 ? -(w - r) + 2 * (w - r) * k / (n - 1) : 0), q.y, r, i]); });
const HUT_ROOM = () => ({ id: 0, gx: 0, gy: 0, kind: 'hut', shape: 'hut', fx: 0, fy: 0, seed: 7, depth: 0, doors: {}, used: {}, cleared: 1, seen: 1, known: 1 });
const hutThings = () => [...HUT.things, ...HUT_POWER.map(([id, X, Y]) => ({ k: 'power', id, x: HUT.o[0] + X / CFG.VIEW.worldPx, y: Y < -50 ? 300 : 258, r: 46 })), ...SHELF_IDS.map((id, i) => ({ k: 'relic', id, x: HUT.shelf.x(i), y: HUT.shelf.y(i), r: HUT.shelf.r }))];
// 站在哪樣東西旁邊：最近的那個；沒有 null
function hutNear(p) {
  if (!Run.hut || !p) return null; let best = null, bd = 1e9;
  for (const t of hutThings()) { const q = inRoom(Run.rooms[0], t.x, t.y), d = Math.hypot(p.x - q.x, p.y - q.y); if (d < t.r && d < bd) { bd = d; best = t; } }
  return best;
}
const hutLook = (roster, look) => { const top = Math.max(0, ...Object.values(Run.meta).map(m => m.top)); return { grade: int(roster[0] && roster[0].grade, 0, top), top, look: look || {} }; };
function hutStart(roster, look) { worldStart(roster, { hut: 1, look }); }
// worldStart 最後叫：不蓋一層，只放一間小屋
function hutRoom(roster, look) {
  Run.hut = hutLook(roster, look); Run.floor = 0; Run.rooms = [HUT_ROOM()]; W.room = null; W.hutT = 0;
  W.players.forEach((p, i) => { p.go = null; enterRoom(p, 0, null); hutPlace(p, i); });
  for (const s of Run.order) hutDeck(s);
  const d = makeDummy(Run.rooms[0]), t = HUT.things.find(x => x.k === 'dummy'), q = inRoom(Run.rooms[0], t.x, t.y); W.dummies = [Object.assign(d, { x: q.x, y: q.y, hx: q.x, hy: q.y })];
}
// door：中途加入的站門邊
function hutPlace(p, i, door) { const n = W.players.length, q = inRoom(Run.rooms[0], HUT.spawn[0] + (i - (n - 1) / 2) * 52, (door ? HUT.gate.y + 130 : HUT.spawn[1]) + (i % 2) * 24); p.x = q.x; p.y = q.y; p.aim = -Math.PI / 2; }
// 開局的牌（木樁打得到的就是進去會有的）：基本牌、第二種開局、帶的遺物
function hutDeck(slot) {
  const m = metaOf(slot); Run.offers[slot] = []; Run.ups[slot] = []; Run.relics[slot] = []; Run.rows[slot] = startRows(Run.chars[slot]);
  if (m.s2) Run.rows[slot].left.push(...CHAR_META[Run.chars[slot]].start.map(makeCard));
  syncDeck(slot); if (m.relic) gainRelic(slot, m.relic);
  const p = playerBySlot(slot); if (p) { p.pile = []; p.later = []; p.maxhp = 0; p.hp = 0; syncMaxHp(p); }
}
// 名單變了（有人加入、離開、換角色、變強、換帶的東西）：沒變的人留在原地繼續走；換角色的當場變；新來的站在門邊
function hutSync(roster, look) {
  const old = Run.meta, was = new Map(W.players.map(p => [p.slot, p])), key = m => JSON.stringify([m.hp, m.dmg, m.pot, m.s2, m.relic, m.lv, m.alt]), n = roster.length;
  Run.meta = teamMeta(roster); Run.order = roster.map(r => r.slot);
  W.players = roster.map((r, i) => {
    const o = was.get(r.slot), ch = CHARS[r.char] ? r.char : 'blade'; if (o && !o.gone && o.char === ch) { o.name = r.name; return o; }
    const p = newPlayer(r, i, n); Run.seat(r); W.stats[r.slot] = newStats(); for (const d of W.dummies) if (d.held && d.held.by === r.slot) d.held = null;
    p.room = 0; if (o) { p.x = o.x; p.y = o.y; p.aim = o.aim; } else p.late = 1;
    p.fresh = 1; return p;
  });
  W.players.forEach((p, i) => { if (p.late) { delete p.late; hutPlace(p, i, 1); } });
  for (const p of W.players) if (p.fresh || !old[p.slot] || key(old[p.slot]) !== key(Run.meta[p.slot])) { delete p.fresh; hutDeck(p.slot); }
  Run.hut = hutLook(roster, look || (Run.hut || {}).look);
  Run.changed();
}
// 每一步（房主）：全隊都站在門口就倒數，到了開始（W.onDepart）
const hutReady = () => W.players.filter(p => !p.gone && (q => Math.hypot(p.x - q.x, p.y - q.y) < HUT.gate.r)(inRoom(Run.rooms[0], HUT.gate.x, HUT.gate.y)));
const hutWait = () => (W.players.length > 1 ? CFG.RUN.doorWait : CFG.RUN.soloWait);
function hutStep(dt) {
  const n = W.players.filter(p => !p.gone).length; W.hutT = n && hutReady().length === n ? W.hutT + dt : 0;
  if (W.hutT >= hutWait()) { W.hutT = 0; if (W.onDepart) W.onDepart(); }
}
