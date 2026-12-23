// DECKSTRIKE · train.js：訓練場（單人、不連線）的規則：一間空房、打不死的假人、隨時換角色拿牌、傷害統計。畫面不在這裡
//   開始：trainStart(角色)。Run.train＝{ set 假人擺法, walk 會不會走 }，不是訓練場就是 null；W.train＝傷害統計
//   面板的操作都走 runOp(slot, { k: 'train', v: …})，做什麼查 TRAIN_OPS；排牌照用 place／swap／merge
//   規則不一樣的只有三處：假人血打完直接補滿、狀態留著（sim.js checkDeath）；玩家血最少 1（hurtPlayer）；假人走動（updateDummies）
'use strict';

const TRAIN_ROOM = () => ({ id: 0, gx: 0, gy: 0, kind: 'train', shape: 'train', fx: 0, fy: 0, seed: 1, depth: 0, doors: {}, used: {}, cleared: 1, seen: 1, known: 1 });
function trainStart(ch, opt) { worldStart([{ slot: 1, name: '', char: ch }], Object.assign({ set: 'one', walk: false }, opt)); }
// worldStart 最後叫：不蓋一層，只放一間空房
function trainRoom(opt) {
  Run.train = opt; Run.floor = 0; Run.rooms = [TRAIN_ROOM()]; W.room = null;
  Run.rows[1].cap = CFG.TRAIN.cap;
  for (const p of W.players) { p.go = null; enterRoom(p, 0, null); }
  trainDummies(); trainZero();
}
function trainDummies() {
  for (const p of W.players) p.hold = null;
  const m = roomMid(Run.rooms[0]);
  W.dummies = CFG.TRAIN.sets[Run.train.set].map(([x, y]) => { const e = makeDummy(Run.rooms[0]); return Object.assign(e, { x: m.x + x, y: m.y + y, hx: m.x + x, hy: m.y + y, ox: m.x + x, oy: m.y + y }); });
}
// 會走動：整群一起慢慢繞圈（原位跟著走，被推開照樣彈回去）
function trainWalk(e) {
  const K = CFG.TRAIN, a = W.t / K.walkT * Math.PI * 2, on = Run.train.walk ? 1 : 0;
  e.hx = e.ox + Math.cos(a) * K.walkR * on; e.hy = e.oy + Math.sin(a) * K.walkR * on;
}
// ---------- 傷害統計：dmg 總共、fin 其中收尾、poison 其中毒 ----------
function trainZero() { W.train = { dmg: 0, fin: 0, poison: 0, log: [] }; }
function trainHit(dmg, kind) {
  const T = W.train; T.dmg += dmg; if (kind) T[kind] += dmg;
  T.log.push([W.t, dmg]); while (W.t - T.log[0][0] >= CFG.DUMMY.win) T.log.shift();
}
// 最近 CFG.DUMMY.win 秒的每秒傷害（剛開打照實際打了幾秒算，最少 1 秒）
function trainDps() {
  const L = W.train.log.filter(x => W.t - x[0] < CFG.DUMMY.win);
  return L.length ? L.reduce((a, x) => a + x[1], 0) / clamp(W.t - L[0][0], 1, CFG.DUMMY.win) : 0;
}
// ---------- 面板的操作 ----------
const trainCards = ch => [...new Set(CHARS[ch].start.concat(CHARS[ch].pool))];   // 這個角色全部的招式（多人才有的也給）
const trainUps = ch => Object.keys(RMB_UPS).filter(id => RMB_UPS[id].ch === ch);
// 拿到的牌直接放左鍵排最後面；放不下（強化格滿、那張招式插滿、還沒有招式）就留在備用區
function trainPut(slot, c) { gainCard(slot, c); rowOp(slot, 'place', { u: c.u, z: 'left' }); return true; }
const TRAIN_OPS = {
  char(slot, op) { if (!CHARS[op.ch]) return false; trainStart(op.ch, Run.train); return true; },   // 換角色：牌組回開局，假人擺法照舊
  card(slot, op) { return trainCards(Run.chars[slot]).includes(op.id) && trainPut(slot, makeCard(op.id)); },
  boost(slot, op) { return !!BOOSTS[op.id] && [1, 2, 3].includes(op.lv || 1) && trainPut(slot, makeBoost(op.id, op.lv || 1)); },
  up(slot, op) {   // 右鍵升級：沒有就拿、有就拿掉
    if (!trainUps(Run.chars[slot]).includes(op.id)) return false;
    const L = Run.ups[slot], i = L.indexOf(op.id); if (i < 0) L.push(op.id); else L.splice(i, 1); return true;
  },
  clear(slot) { Object.assign(Run.rows[slot], { left: [], right: [], bag: [] }); Run.ups[slot] = []; trainDeck(slot); return true; },
  reset(slot) { Run.rows[slot] = Object.assign(startRows(Run.chars[slot]), { cap: CFG.TRAIN.cap }); Run.ups[slot] = []; trainDeck(slot); return true; },
  set(slot, op) { if (!CFG.TRAIN.sets[op.set]) return false; Run.train.set = op.set; trainDummies(); return true; },
  walk() { Run.train.walk = !Run.train.walk; return true; },
  zero() { trainZero(); return true; },
};
function trainDeck(slot) { syncDeck(slot); const p = playerBySlot(slot); p.pile = []; p.later = []; }
RUN_OPS.train = (slot, op) => !!Run.train && Object.hasOwn(TRAIN_OPS, op.v) && TRAIN_OPS[op.v](slot, op);
