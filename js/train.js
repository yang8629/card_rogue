// DECKSTRIKE · train.js：訓練場（單人、不連線）的規則：一間空房、打不死的假人、隨時換角色拿牌、傷害統計。畫面在 train_ui.js
//   開始：trainStart(角色)。Run.train＝{ set 假人擺法, walk 會不會走, melee／shot 近戰／遠程反擊 }，不是訓練場就是 null；W.train＝傷害統計
//   面板的操作都走 runOp(slot, { k: 'train', v: …})，做什麼查 TRAIN_OPS；排牌照用 place／swap／merge
//   規則不一樣的只有三處：假人血打完直接補滿、狀態留著（sim.js checkDeath）；玩家血最少 1（hurtPlayer）；假人走動、反擊（updateDummies；子彈 updateBullets）
'use strict';

const TRAIN_ROOM = () => ({ id: 0, gx: 0, gy: 0, kind: 'train', shape: 'train', fx: 0, fy: 0, seed: 1, depth: 0, doors: {}, used: {}, cleared: 1, seen: 1, known: 1 });
function trainStart(ch, opt) { worldStart([{ slot: 1, name: '', char: ch }], Object.assign({ set: 'one', walk: false, melee: false, shot: false }, opt)); }
// worldStart 最後叫：不蓋一層，只放一間空房
function trainRoom(opt) {
  Run.train = opt; Run.floor = 0; Run.rooms = [TRAIN_ROOM()]; W.room = null;
  Run.rows[1].cap = CFG.TRAIN.cap; Run.potions[1] = 0;   // 強化格不設上限、沒有紅水瓶
  for (const p of W.players) { p.go = null; enterRoom(p, 0, null); }
  trainDummies(); trainZero();
}
function trainDummies() {
  for (const p of W.players) p.hold = null;
  const m = roomMid(Run.rooms[0]); W.eb = [];
  W.dummies = CFG.TRAIN.sets[Run.train.set].map(([x, y]) => { const e = makeDummy(Run.rooms[0]); return Object.assign(e, { x: m.x + x, y: m.y + y, hx: m.x + x, hy: m.y + y, ox: m.x + x, oy: m.y + y }); });
}
// 會走動：整群一起慢慢繞圈（原位跟著走，被推開照樣彈回去）
function trainWalk(e) {
  const K = CFG.TRAIN, a = W.t / K.walkT * Math.PI * 2, on = Run.train.walk ? 1 : 0;
  e.hx = e.ox + Math.cos(a) * K.walkR * on; e.hy = e.oy + Math.sin(a) * K.walkR * on;
}
// 反擊（CFG.TRAIN.melee／shot，各自開關）：每 every 秒一次，蓄力 wind 秒（前 lock 段跟著人轉，後面鎖住方向）再打。e.atk＝{ k 哪種, st: 'wind'／'hit', t, a }；兩個都開就輪流，被弄暈、凍住、鏟起來、埋住就斷
function trainAtk(e, dt) {
  const K = CFG.TRAIN, D = Run.train, t = W.players[0], A = e.atk, C = e.atkCd = e.atkCd || { melee: 0.8, shot: 1.4 };
  for (const k in C) C[k] = D[k] ? C[k] - dt : Math.max(C[k], 0.5);
  if (!t || e.held || e.buried > 0 || e.stun > 0 || e.frozen > 0 || (A && !D[A.k])) { e.atk = null; return; }
  if (!A) { const k = Object.keys(C).filter(k => D[k] && C[k] <= 0).sort((a, b) => C[a] - C[b])[0]; if (k) { C[k] = K[k].every; e.atk = { k, st: 'wind', t: 0, a: angTo(e, t) }; } return; }
  const T = K[A.k]; A.t += dt;
  if (A.st === 'hit') { if (A.t >= K.hitT) e.atk = null; return; }
  if (A.t < T.wind * K.lock) A.a = angTo(e, t);
  if (A.t < T.wind) return;
  A.st = 'hit'; A.t = 0;
  if (A.k === 'shot') { enemyShoot(e, A.a, T.speed, T.dmg); return; }
  if (dist(t, e) < T.r + t.r && Math.abs(angDiff(A.a, angTo(e, t))) < T.arc / 2) hurtPlayer(t, T.dmg, e);
  emitFx({ k: 'eswing', x: Math.round(e.x), y: Math.round(e.y), a: +A.a.toFixed(2), r: T.r, arc: T.arc });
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
const trainCards = ch => [...new Set([CHARS[ch].basic].concat(CHARS[ch].pool))];   // 這個角色全部的招式（多人才有的也給）
const trainUps = ch => Object.keys(RMB_UPS).filter(id => RMB_UPS[id].ch === ch);
// 拿到的牌直接放左鍵排最後面；放不下就留在備用區
function trainPut(slot, c) { gainCard(slot, c); rowOp(slot, 'place', { u: c.u, z: 'left' }); return true; }
const TRAIN_OPS = {
  char(slot, op) { if (!CHARS[op.ch]) return false; trainStart(op.ch, Run.train); return true; },   // 換角色：牌組回開局，假人擺法照舊
  card(slot, op) { return trainCards(Run.chars[slot]).includes(op.id) && trainPut(slot, makeCard(op.id)); },
  boost(slot, op) {   // 插到最後一張還有空格的招式；都滿了就留在備用區
    if (!BOOSTS[op.id] || ![1, 2, 3].includes(op.lv || 1)) return false;
    const c = makeBoost(op.id, op.lv || 1), g = finGroups(Run.rows[slot].left).filter(g => g.m && g.b.length < CFG.BOOST.eat).pop(); gainCard(slot, c); if (g) rowOp(slot, 'place', { u: c.u, on: g.m.u, z: 'left' }); return true;
  },
  up(slot, op) {   // 右鍵升級：沒有就拿、有就拿掉
    if (!trainUps(Run.chars[slot]).includes(op.id)) return false;
    const L = Run.ups[slot], i = L.indexOf(op.id); if (i < 0) L.push(op.id); else L.splice(i, 1); return true;
  },
  clear(slot) { Object.assign(Run.rows[slot], { left: [], right: [], bag: [] }); Run.ups[slot] = []; trainDeck(slot); return true; },
  reset(slot) { Run.rows[slot] = Object.assign(startRows(Run.chars[slot]), { cap: CFG.TRAIN.cap }); Run.ups[slot] = []; trainDeck(slot); return true; },
  set(slot, op) { if (!CFG.TRAIN.sets[op.set]) return false; Run.train.set = op.set; trainDummies(); return true; },
  walk() { Run.train.walk = !Run.train.walk; return true; },
  melee() { Run.train.melee = !Run.train.melee; return true; },
  shot() { Run.train.shot = !Run.train.shot; return true; },
  zero() { trainZero(); return true; },
};
function trainDeck(slot) { syncDeck(slot); const p = playerBySlot(slot); p.pile = []; p.later = []; }
RUN_OPS.train = (slot, op) => !!Run.train && Object.hasOwn(TRAIN_OPS, op.v) && TRAIN_OPS[op.v](slot, op);
