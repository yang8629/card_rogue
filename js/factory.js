// 機關盡出 · factory.js：工廠＝升級系統（規則部分，不碰畫面和網路）
//   子機產線：每次回母艦拿模組（機體、感應器、酬載，見 drones.js），組成跟著自己的子機。
//   一台子機要有機體＋至少一個感應器＋至少一個酬載才會動；模組只會越裝越多（不用替換），想重組可以花零件拆下。
//   每章每人最多幾台子機見 CFG.CHAPTERS.drones。
//   也管航線：每次進工廠選下一間房（Fac.next），走過的房間記在 Fac.rooms；全隊共用的零件（商店、事件、拆模組）。
//   房主（或單人）是正本：隊友的操作送 facOp 給房主，房主改完用 Fac.onChange 廣播。
'use strict';

const FC = CFG.FAC;

const Fac = {
  order: [], chars: {}, drones: {}, hands: {}, offers: {}, left: {}, ready: {}, visits: 0, rooms: [], next: null, nextSel: 0,
  ch: 0, chStart: 0, parts: 0, shop: null, event: null, more: 1, extra: 0, firstPick: {},
  onChange: null,
  changed() { if (this.onChange) this.onChange(); },

  init(roster) {
    this.order = roster.map(r => r.slot);
    this.chars = {}; this.drones = {}; this.hands = {};
    for (const r of roster) { this.chars[r.slot] = CHARS[r.char] ? r.char : 'blade'; this.drones[r.slot] = []; this.hands[r.slot] = []; }
    this.offers = {}; this.left = {}; this.ready = {}; this.visits = 0;
    this.rooms = []; this.next = null; this.nextSel = 0;
    this.ch = 0; this.chStart = 0; this.parts = 0; this.shop = null; this.event = null; this.more = 1; this.extra = 0; this.firstPick = {};
  },
  // 每次進工廠：每人選 picks 個模組（每次 FC.offer＋extra 選一），排好下一間房的選項；shop／event：商店、事件
  visit(roster, picks, extra, shop, event) {
    this.visits++;
    this.ready = {}; this.extra = extra || 0;
    this.shop = shop ? makeShop() : null;
    this.event = event ? { id: pick(Object.keys(EVENTS)), done: -1 } : null;
    for (const r of roster) {
      if (!this.hands[r.slot]) continue;
      this.left[r.slot] = picks;
      this.offers[r.slot] = picks > 0 ? makeOffer(r.slot) : null;
    }
    this.next = makeChoices(this.ch, this.rooms.length - this.chStart, this.rooms.length); this.nextSel = 0;
    this.changed();
  },
  maxDrones() { return CFG.CHAPTERS[this.ch].drones; },

  pack() { return { order: this.order, chars: this.chars, drones: this.drones, hands: this.hands, offers: this.offers, left: this.left, ready: this.ready, visits: this.visits, rooms: this.rooms, next: this.next, nextSel: this.nextSel, ch: this.ch, chStart: this.chStart, parts: this.parts, shop: this.shop, event: this.event, more: this.more, extra: this.extra, firstPick: this.firstPick }; },
  unpack(f) { Object.assign(this, f); },
};

// ---------- 模組 ----------
// 模組 = { k: 'body'|'sens'|'pay', id }。酬載比較常是角色的主色
function makeMod(slot, k) {
  if (k === 'body') return { k, id: pick(Object.keys(BODIES)) };
  if (k === 'sens') return { k, id: pick(Object.keys(SENSORS)) };
  const main = (CHARS[Fac.chars[slot]] || {}).colors || [];
  return { k, id: main.length && Math.random() < FC.affinity ? pick(main) : pick(Object.keys(PAYLOADS)) };
}
// 還能不能多一台子機（手上已經有機體就不再給）
const wantBody = slot => (Fac.drones[slot] || []).length < Fac.maxDrones() && !(Fac.hands[slot] || []).some(m => m.k === 'body');
function randKind(slot) {
  const w = Object.assign({}, FC.weight);
  if (!wantBody(slot)) w.body = 0;
  let r = Math.random() * (w.body + w.sens + w.pay);
  for (const k of ['body', 'sens', 'pay']) { r -= w[k]; if (r <= 0) return k; }
  return 'pay';
}
// 獎勵：幾選一，不重複。第一次進工廠（和新的一章能多一台時）先給機體，再給感應器、酬載
function makeOffer(slot) {
  const n = FC.offer + (Fac.extra || 0), out = [], seen = {};
  const step = Fac.firstPick[slot];
  const forced = step != null ? ['body', 'sens', 'pay'][step] : null;
  for (let tries = 0; out.length < n && tries < 60; tries++) {
    const m = makeMod(slot, forced || randKind(slot)), key = m.k + m.id;
    if (seen[key] && tries < 40) continue;
    seen[key] = 1; out.push(m);
  }
  return out;
}

// 裝得上嗎：機體＝開一台新的子機（不能超過這章的上限）；感應器、酬載＝裝到已經有的子機上（有上限）
function canInstall(slot, m, d) {
  const D = Fac.drones[slot];
  if (!D || !m) return false;
  if (m.k === 'body') return d === D.length && D.length < Fac.maxDrones();
  const dr = D[d];
  if (!dr) return false;
  return m.k === 'sens' ? dr.sens.length < DR.sens && !dr.sens.some(x => x.id === m.id) : dr.pay.length < DR.pay;
}
const canInstallAny = (slot, m) => { const D = Fac.drones[slot] || []; for (let d = 0; d <= D.length; d++) if (canInstall(slot, m, d)) return true; return false; };

// ---------- 商店（全隊共用零件） ----------
function makeShop() {
  const S0 = FC.shop, items = [];
  for (let i = 0; i < S0.items; i++) { const m = makeMod(pick(Fac.order), pick(['body', 'sens', 'pay', 'pay'])); items.push({ kind: 'mod', m, cost: S0.price[m.k] }); }
  items.push({ kind: 'heal', cost: S0.heal });
  return items;
}
const shopText = it => (it.kind === 'heal' ? `全隊回 ${Math.round(FC.shop.healPct * 100)}% 血` : modName(it.m));

// ---------- 事件（全隊一起選一個） ----------
//   opts：text 說明、cost 要幾個零件、run() 房主算
const giveAll = f => { for (const slot of Fac.order) if (Fac.hands[slot]) f(slot); };
const EVENTS = {
  pod: { name: '墜毀的補給艙', text: '艙門卡住了，裡面好像有好東西。', opts: [
    { text: '硬撬開：每人多 2 個隨機模組，每人受 15 傷害', run() { giveAll(s => { for (let i = 0; i < 2; i++) Fac.hands[s].push(makeMod(s, randKind(s))); }); for (const p of W.players) if (!p.gone) p.hp = Math.max(1, p.hp - 15); } },
    { text: '拆零件：零件 +8', run() { Fac.parts += 8; } } ] },
  nest: { name: '蟲巢裂縫', text: '裂縫深處有一堆零件，但會吵醒蟲群。', opts: [
    { text: '挖下去：零件 +14，下一間房的蟲多 50%', run() { Fac.parts += 14; Fac.more = 1.5; } },
    { text: '繞過去：什麼都不做', run() {} } ] },
  medic: { name: '受損的維修機', text: '還能動，修好就能幫大家整修。', opts: [
    { text: '修好它（6 零件）：全隊回滿血', cost: 6, run() { for (const p of W.players) if (!p.gone) p.hp = p.maxhp; } },
    { text: '拆了它：零件 +5', run() { Fac.parts += 5; } } ] },
  lab: { name: '廢棄的研究室', text: '架上還有幾個沒做完的試作品。', opts: [
    { text: '每人拿 2 個自己主色的酬載', run() { giveAll(s => { for (const id of CHARS[Fac.chars[s]].colors) Fac.hands[s].push({ k: 'pay', id }); }); } },
    { text: '每人拿 1 個隨機感應器、1 個炸藥', run() { giveAll(s => { Fac.hands[s].push(makeMod(s, 'sens'), { k: 'pay', id: 'boom' }); }); } } ] },
  chip: { name: '來路不明的晶片', text: '看起來很值錢，也可能是陷阱。', opts: [
    { text: '賭一把：每人隨機拿 1～3 個模組', run() { giveAll(s => { const n = 1 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) Fac.hands[s].push(makeMod(s, randKind(s))); }); } },
    { text: '賣掉：零件 +6', run() { Fac.parts += 6; } } ] },
};

// ---------- 工廠的操作（房主算；隊友送 fop 過來） ----------
// op = { k: 'pick', n } | { k: 'install', h（手上第幾個）, d（第幾台；機體＝新的一台） } | { k: 'take', d, part, i } | { k: 'scrap', d, part, i }
//    | { k: 'toss', h } | { k: 'buy', n } | { k: 'event', n } | { k: 'room', n } | { k: 'ready', v }
//   每個人只能動自己的子機
function modAt(slot, d, part, i) {
  const dr = (Fac.drones[slot] || [])[d];
  if (!dr) return null;
  return part === 'body' ? dr.body : (dr[part] || [])[i];
}
// 拆下一個模組放回手上；拆機體＝整台拆掉，所有模組都回到手上
function unmount(slot, d, part, i) {
  const D = Fac.drones[slot], dr = D[d], H = Fac.hands[slot];
  if (part === 'body') { H.push({ k: 'body', id: dr.body.id }, ...dr.sens.map(m => ({ k: 'sens', id: m.id })), ...dr.pay.map(m => ({ k: 'pay', id: m.id }))); D.splice(d, 1); }
  else { const m = dr[part].splice(i, 1)[0]; H.push({ k: m.k, id: m.id }); }
}
const FAC_OPS = {
  pick(slot, op) {
    const L = Fac.offers[slot], H = Fac.hands[slot];
    if (!L || !L[op.n] || !H) return false;
    H.push({ k: L[op.n].k, id: L[op.n].id });
    Fac.left[slot] = (Fac.left[slot] || 1) - 1;
    if (Fac.firstPick[slot] != null) Fac.firstPick[slot] = Fac.firstPick[slot] < 2 ? Fac.firstPick[slot] + 1 : null;
    Fac.offers[slot] = Fac.left[slot] > 0 ? makeOffer(slot) : null;
    return true;
  },
  install(slot, op) {
    const H = Fac.hands[slot], m = H && H[op.h];
    if (!m || !canInstall(slot, m, op.d)) return false;
    const D = Fac.drones[slot], x = { k: m.k, id: m.id, v: Fac.visits };
    if (m.k === 'body') D.push({ body: x, sens: [], pay: [] });
    else D[op.d][m.k].push(x);
    H.splice(op.h, 1);
    return true;
  },
  // 這次進工廠裝的：免費拿回手上
  take(slot, op) {
    const m = modAt(slot, op.d, op.part, op.i);
    if (!m || m.v !== Fac.visits) return false;
    if (op.part === 'body' && [...Fac.drones[slot][op.d].sens, ...Fac.drones[slot][op.d].pay].some(x => x.v !== Fac.visits)) return false;
    unmount(slot, op.d, op.part, op.i);
    return true;
  },
  // 以前裝好的：花零件拆下放回手上
  scrap(slot, op) {
    const m = modAt(slot, op.d, op.part, op.i);
    if (!m || m.v === Fac.visits || Fac.parts < FC.scrap) return false;
    Fac.parts -= FC.scrap;
    unmount(slot, op.d, op.part, op.i);
    return true;
  },
  toss(slot, op) {
    const H = Fac.hands[slot];
    if (!H || !H[op.h]) return false;
    H.splice(op.h, 1);
    return true;
  },
  buy(slot, op) {
    const it = Fac.shop && Fac.shop[op.n];
    if (!it || Fac.parts < it.cost) return false;
    Fac.parts -= it.cost;
    if (it.kind === 'mod') Fac.hands[slot].push({ k: it.m.k, id: it.m.id });
    else for (const p of W.players) if (!p.gone) p.hp = Math.min(p.maxhp, p.hp + p.maxhp * FC.shop.healPct);
    Fac.shop[op.n] = null;
    return true;
  },
  event(slot, op) {
    const E = Fac.event, o = E && E.done < 0 && EVENTS[E.id].opts[op.n];
    if (!o || Fac.parts < (o.cost || 0)) return false;
    Fac.parts -= o.cost || 0;
    o.run(); E.done = op.n;
    return true;
  },
  room(slot, op) { if (!Fac.next || !Fac.next[op.n]) return false; Fac.nextSel = op.n; return true; },   // 全隊共用：誰點都算
  ready(slot, op) { Fac.ready[slot] = !!op.v; return true; },
};
function facOp(slot, op) {
  if (W.mode !== 'factory' || !op || !FAC_OPS[op.k]) return;
  if (op.k === 'room') Fac.ready = {};   // 換了下一間房：大家重新按準備
  else if (op.k !== 'ready') Fac.ready[slot] = false;   // 自己改了工廠就取消自己的準備
  if (FAC_OPS[op.k](slot, op)) Fac.changed();
  const here = W.players.filter(p => !p.gone);
  if (here.length && here.every(p => Fac.ready[p.slot])) leaveFactory();
}

// ---------- 進出工廠（房主算） ----------
// 打完一間房（或開局、整修、商店、事件）：回血、拿零件、選模組、選下一間房；打完王就進下一章（子機上限 +1）
function enterFactory() {
  const room = curRoom(), T = room && ROOM_TYPES[room.type], n = W.players.filter(p => !p.gone).length;
  W.mode = 'factory';
  W.eb = []; W.lobs = []; W.tele = []; W.pending = []; W.spent = {}; W.boss = null; W.drones = [];
  for (const p of W.players) {
    if (p.gone) continue;
    if (p.down) { p.down = false; p.rev = 0; p.hp = 0; }
    p.hp = Math.min(p.maxhp, p.hp + p.maxhp * (FC.heal + (T && T.heal || 0)));
    p.str = 0; p.strT = 0; p.armor = 0; p.act = null;
  }
  if (T && FC.parts[room.type]) Fac.parts += Math.round(FC.parts[room.type] * (1 + FC.partsPer * (n - 1)));
  if (T && !T.rest) Fac.more = 1;   // 「蟲多 50%」只算一間
  if (!T) for (const s of Fac.order) Fac.firstPick[s] = 0;   // 開局：先給機體、感應器、酬載各選一
  if (T && T.boss) { Fac.ch++; Fac.chStart = Fac.rooms.length; emitFx({ k: 'chapter', n: Fac.ch }); for (const s of Fac.order) if (wantBody(s)) Fac.firstPick[s] = 0; }
  Fac.visit(W.players.filter(p => !p.gone).map(p => ({ slot: p.slot })), T ? T.picks : FC.firstPicks, T && T.offer || 0, T && T.shop, T && T.event);
  emitFx({ k: 'factory' });
}
// 出發：走進選好的房間（整修、商店、事件不打仗，直接回工廠）
function leaveFactory() {
  const room = (Fac.next && Fac.next[Fac.nextSel]) || bossRoom(Fac.ch, Fac.rooms.length);
  if (Fac.more > 1) room.more = Fac.more;
  Fac.rooms.push(room);
  W.wave = Fac.rooms.length - 1;
  for (const s of Fac.order) if (Fac.firstPick[s] != null && !Fac.offers[s]) Fac.firstPick[s] = null;
  if (ROOM_TYPES[room.type].rest) { emitFx({ k: 'rest', type: room.type }); enterFactory(); return; }
  W.mode = 'fight';
  W.started = false; W.waveT = 1.2; W.pending = []; W.spent = {};
  W.players.forEach((p, i) => { p.x = A.w / 2 + (i - (W.players.length - 1) / 2) * 70; p.y = A.h / 2 + 120; p.inv = 1; });
  spawnDrones();
  Fac.changed();
  emitFx({ k: 'leaveFactory' });
}
const isLastChapter = () => Fac.ch >= CFG.CHAPTERS.length - 1;
// 測試用：直接走到這章的王房
function jumpToBoss() {
  while (Fac.rooms.length - Fac.chStart < CFG.CHAPTERS[Fac.ch].rooms) Fac.rooms.push(makeRoom('fight', Fac.rooms.length));
  Fac.next = [bossRoom(Fac.ch, Fac.rooms.length)]; Fac.nextSel = 0;
  W.enemies = []; W.pending = [];
  leaveFactory();
  W.waveT = 0.1;
}

// 電腦玩家用：選模組（先湊齊能動的子機，再多裝酬載），能裝就裝，裝不下就丟掉
function facAuto(slot) {
  const main = (CHARS[Fac.chars[slot]] || {}).colors || [];
  const D = () => Fac.drones[slot];
  const score = m => {
    if (m.k === 'body') return wantBody(slot) ? 5 : -1;
    if (m.k === 'sens') return D().some(dr => dr.sens.length === 0) ? 4 : D().some(dr => dr.sens.length < DR.sens) ? 1.2 : -1;
    return (D().some(dr => dr.pay.length === 0) ? 3 : 1.5) + (main.includes(m.id) ? 0.8 : 0) + (m.id === 'boom' ? 0.3 : 0);
  };
  while (Fac.offers[slot]) { const v = Fac.offers[slot].map(m => score(m) + Math.random() * 0.1); FAC_OPS.pick(slot, { n: v.indexOf(Math.max(...v)) }); }
  if (Fac.event && Fac.event.done < 0) FAC_OPS.event(slot, { n: Math.floor(Math.random() * EVENTS[Fac.event.id].opts.length) });
  if (Fac.shop) Fac.shop.forEach((it, n) => { if (it && it.kind === 'mod' && Fac.parts >= it.cost + 4 && score(it.m) > 1) FAC_OPS.buy(slot, { n }); });
  const H = Fac.hands[slot];
  H.sort((a, b) => ['body', 'sens', 'pay'].indexOf(a.k) - ['body', 'sens', 'pay'].indexOf(b.k));
  while (H.length) {
    const m = H[0], dr = D();
    // 裝到最缺的那台（感應器、酬載最少的）
    let best = -1, bv = 1e9;
    for (let d = 0; d <= dr.length; d++) if (canInstall(slot, m, d)) { const v = m.k === 'body' ? 0 : dr[d][m.k].length * 10 + (dr[d].pay[0] && dr[d].pay[0].id === m.id ? -5 : 0); if (v < bv) { bv = v; best = d; } }
    if (best >= 0) FAC_OPS.install(slot, { h: 0, d: best }); else FAC_OPS.toss(slot, { h: 0 });
  }
}
