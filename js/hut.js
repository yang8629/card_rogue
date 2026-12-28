// DECKSTRIKE · hut.js：一局之前的小屋（規則）：一間沒有怪的房間，走近東西按 E 用，全隊站到大門前就開始。畫面、按鍵在 hut_ui.js
//   Run.hut＝{ grade 選第幾難度, top 最高能選幾, look 房主的東西長怎樣（變強幾級、解鎖什麼…，只給畫面用） }，不在小屋就是 null；W.hutT＝全隊站在門口幾秒了
//   變強、換角色、帶遺物改的是自己電腦的存檔（save.js），改完重新報給房主（Lobby.sendMine）→ 房主 hutSync(名單) → 送給全隊各自 hutSync
'use strict';

// 東西在哪（房間座標）、r 站多近才算
const HUT = {
  box: [200, -90, 1400, 920],   // 鏡頭最多看到哪：牆的外緣，上面多留一段給左上的血條
  spawn: [800, 480], gate: { x: 800, y: 210, r: 95 },
  things: [
    { k: 'gate', x: 800, y: 210, r: 95 }, { k: 'lever', x: 950, y: 210, r: 55 }, { k: 'mirror', x: 1290, y: 390, r: 75 },
    { k: 'hp', x: 310, y: 390, r: 70 }, { k: 'dmg', x: 310, y: 540, r: 70 }, { k: 'pot', x: 310, y: 690, r: 70 },
    { k: 'dummy', x: 1080, y: 580, r: 75 }, { k: 'book', x: 1290, y: 700, r: 75 },
  ],
  shelf: { y: 205, r: 60, x: i => (i < 9 ? 280 + i * 44 : 1010 + (i - 9) * 38) },   // 遺物架：大門左右各 9 格
};
const HUT_ROOM = () => ({ id: 0, gx: 0, gy: 0, kind: 'hut', shape: 'hut', fx: 0, fy: 0, seed: 7, depth: 0, doors: {}, used: {}, cleared: 1, seen: 1, known: 1 });
const hutThings = () => [...HUT.things, ...RELIC_IDS.map((id, i) => ({ k: 'relic', id, x: HUT.shelf.x(i), y: HUT.shelf.y, r: HUT.shelf.r }))];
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
function hutPlace(p, i, door) { const n = W.players.length, q = inRoom(Run.rooms[0], HUT.spawn[0] + (i - (n - 1) / 2) * 60, door ? HUT.gate.y + 150 : HUT.spawn[1]); p.x = q.x; p.y = q.y; p.aim = -Math.PI / 2; }
// 開局的牌（木樁打得到的就是進去會有的）：基本牌、第二種開局、帶的遺物
function hutDeck(slot) {
  const m = metaOf(slot); Run.offers[slot] = []; Run.ups[slot] = []; Run.relics[slot] = []; Run.rows[slot] = startRows(Run.chars[slot]);
  if (m.s2) Run.rows[slot].left.push(...CHAR_META[Run.chars[slot]].start.map(makeCard));
  syncDeck(slot); if (m.relic) gainRelic(slot, m.relic);
  const p = playerBySlot(slot); if (p) { p.pile = []; p.later = []; p.maxhp = 0; p.hp = 0; syncMaxHp(p); }
}
// 名單變了（有人加入、離開、換角色、變強、換帶的東西）：沒變的人留在原地繼續走；換角色的當場變；新來的站在門邊
function hutSync(roster, look) {
  const old = Run.meta, was = new Map(W.players.map(p => [p.slot, p])), key = m => JSON.stringify([m.hp, m.dmg, m.pot, m.s2, m.relic]), n = roster.length;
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
