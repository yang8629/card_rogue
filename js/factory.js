// 機關盡出 · factory.js：工廠＝升級（規則部分，不碰畫面和網路）
//   每次回母艦三選一拿卡片：型升級（PLAY_TYPES）、條件加成（BONUSES）、招式加工（MODS），見 types.js。
//   拿了就一直在（不替換、沒有格數上限）；開局第一張一定是起始的型。
//   也管航線：每次進工廠選下一間房（Fac.next），走過的房間記在 Fac.rooms；全隊共用的零件（商店、事件、重抽）。
//   房主（或單人）是正本：隊友的操作送 facOp 給房主，房主改完用 Fac.onChange 廣播。
'use strict';

const FC = CFG.FAC;

const Fac = {
  order: [], chars: {}, build: {}, offers: {}, left: {}, ready: {}, first: {}, visits: 0, rooms: [], next: null, nextSel: 0,
  ch: 0, chStart: 0, parts: 0, shop: null, event: null, more: 1, extra: 0,
  onChange: null,
  changed() { if (this.onChange) this.onChange(); },

  init(roster) {
    this.order = roster.map(r => r.slot);
    this.chars = {}; this.build = {};
    for (const r of roster) { this.chars[r.slot] = CHARS[r.char] ? r.char : 'blade'; this.build[r.slot] = { lv: {}, bonus: [], mods: {} }; }
    this.offers = {}; this.left = {}; this.ready = {}; this.first = {}; this.visits = 0;
    this.rooms = []; this.next = null; this.nextSel = 0;
    this.ch = 0; this.chStart = 0; this.parts = 0; this.shop = null; this.event = null; this.more = 1; this.extra = 0;
  },
  // 每次進工廠：每人選 picks 張卡（每次 FC.offer＋extra 選一），排好下一間房的選項；shop／event：商店、事件
  visit(roster, picks, extra, shop, event) {
    this.visits++;
    this.ready = {}; this.extra = extra || 0;
    this.shop = shop ? makeShop() : null;
    this.event = event ? { id: pick(Object.keys(EVENTS)), done: -1 } : null;
    for (const r of roster) {
      if (!this.build[r.slot]) continue;
      this.left[r.slot] = picks;
      this.offers[r.slot] = picks > 0 ? makeOffer(r.slot) : null;
    }
    this.next = makeChoices(this.ch, this.rooms.length - this.chStart, this.rooms.length); this.nextSel = 0;
    this.changed();
  },

  pack() { return { order: this.order, chars: this.chars, build: this.build, offers: this.offers, left: this.left, ready: this.ready, first: this.first, visits: this.visits, rooms: this.rooms, next: this.next, nextSel: this.nextSel, ch: this.ch, chStart: this.chStart, parts: this.parts, shop: this.shop, event: this.event, more: this.more, extra: this.extra }; },
  unpack(f) { Object.assign(this, f); },
};

// ---------- 卡片 ----------
// 卡 = { k: 'lv', id: 型 } | { k: 'bonus', id: 加成 } | { k: 'mod', id: 加工, key: 'lmb'|'rmb' }
const cardKey = c => c.k + c.id + (c.key || '');
function cardName(c, ch) {
  if (c.k === 'lv') return `${PLAY_TYPES[c.id].name} 升級`;
  if (c.k === 'bonus') return BONUSES[c.id].name;
  return `${MODS[c.id].name}・${CHARS[ch][c.key].name}`;
}
const CARD_KIND = { lv: '型', bonus: '加成', mod: '加工' };
const cardCol = c => (c.k === 'lv' ? PLAY_TYPES[c.id].col : c.k === 'bonus' ? (BONUSES[c.id].rare ? '#ff8ad8' : '#ffd84d') : MODS[c.id].col);
// 說明（從數字產生）：型升級寫升完的倍率和條件；加工寫加工完的樣子
function cardText(c, slot) {
  const B = build(slot), ch = Fac.chars[slot];
  if (c.k === 'lv') { const lv = lvOf(B, c.id); return `${lv ? `Lv${lv} → Lv${lv + 1}，倍率 ×${lvMul(lv)} → ×${lvMul(lv + 1)}` : `開始練這一型（倍率 ×${lvMul(1)}）`}：${PLAY_TYPES[c.id].text(B)}`; }
  if (c.k === 'bonus') return bonusText(c.id);
  const M = JSON.parse(JSON.stringify(B.mods)); M[c.key] = M[c.key] || {}; M[c.key][c.id] = (M[c.key][c.id] || 0) + 1;
  return `${MODS[c.id].text(CHARS[ch][c.key].kind)} → ${moveText(ch, c.key, M)}`;
}
// 這個人能拿的某一種卡（加成拿過就不再出；跟練過的型有關的比較常出）
function cardPool(slot, k) {
  const B = build(slot), ch = Fac.chars[slot], can = CHARS[ch].types, trained = TYPE_IDS.filter(t => lvOf(B, t) > 0);
  if (k === 'lv') return can.map(id => ({ c: { k, id }, w: lvOf(B, id) ? 1.6 : 0.6 }));
  if (k === 'bonus') return Object.keys(BONUSES).filter(id => !B.bonus.includes(id) && BONUSES[id].ty.every(t => can.includes(t))).map(id => {
    const o = BONUSES[id], rel = !o.ty.length || o.ty.every(t => trained.includes(t)) ? 1.5 : o.ty.some(t => trained.includes(t)) ? 0.7 : 0.2;
    return { c: { k, id }, w: rel * (o.rare ? FC.rare : 1) };
  });
  const out = [];
  for (const key of MOVE_KEYS) for (const id of Object.keys(MODS)) if (modOk(ch, key, id)) out.push({ c: { k, id, key }, w: 1 });
  return out;
}
const pickW = L => { let r = Math.random() * L.reduce((a, x) => a + x.w, 0); for (const x of L) { r -= x.w; if (r <= 0) return x; } return L[L.length - 1]; };
function randCard(slot, kinds) {
  const w = Object.assign({}, FC.weight);
  for (const k of Object.keys(w)) if ((kinds && !kinds.includes(k)) || !cardPool(slot, k).length) w[k] = 0;
  let r = Math.random() * (w.lv + w.bonus + w.mod), k = 'lv';
  for (const x of ['lv', 'bonus', 'mod']) { r -= w[x]; if (r <= 0) { k = x; break; } }
  const L = cardPool(slot, k);
  return L.length ? pickW(L).c : { k: 'lv', id: pick(TYPE_IDS) };
}
// 獎勵：幾選一，不重複。開局第一張：起始的型（只出還沒練的型）
function makeOffer(slot) {
  const n = FC.offer + (Fac.extra || 0), out = [], seen = {};
  if (Fac.first[slot]) return shuffle(CHARS[Fac.chars[slot]].types.slice()).slice(0, n).map(id => ({ k: 'lv', id }));
  for (let tries = 0; out.length < n && tries < 60; tries++) {
    const c = randCard(slot), key = cardKey(c);
    if (seen[key]) continue;
    seen[key] = 1; out.push(c);
  }
  return out;
}
// 拿卡：直接生效
function applyCard(slot, c) {
  const B = Fac.build[slot];
  if (!B || !c) return false;
  if (c.k === 'lv' && PLAY_TYPES[c.id]) B.lv[c.id] = (B.lv[c.id] || 0) + 1;
  else if (c.k === 'bonus' && BONUSES[c.id] && !B.bonus.includes(c.id)) B.bonus.push(c.id);
  else if (c.k === 'mod' && MODS[c.id] && MOVE_KEYS.includes(c.key) && modOk(Fac.chars[slot], c.key, c.id)) { B.mods[c.key] = B.mods[c.key] || {}; B.mods[c.key][c.id] = (B.mods[c.key][c.id] || 0) + 1; }
  else return false;
  return true;
}

// ---------- 商店（全隊共用零件） ----------
function makeShop() {
  const S0 = FC.shop, items = [];
  for (let i = 0; i < S0.items; i++) { const c = randCard(pick(Fac.order)); items.push({ kind: 'card', c, cost: S0.price[c.k] }); }
  items.push({ kind: 'heal', cost: S0.heal });
  return items;
}

// ---------- 事件（全隊一起選一個） ----------
//   opts：text 說明、cost 要幾個零件、run() 房主算
const giveAll = f => { for (const slot of Fac.order) if (Fac.build[slot]) f(slot); };
const EVENTS = {
  pod: { name: '墜毀的補給艙', text: '艙門卡住了，裡面好像有好東西。', opts: [
    { text: '硬撬開：每人多拿 2 張隨機卡，每人受 15 傷害', run() { giveAll(s => { for (let i = 0; i < 2; i++) applyCard(s, randCard(s)); }); for (const p of W.players) if (!p.gone) p.hp = Math.max(1, p.hp - 15); } },
    { text: '拆零件：零件 +8', run() { Fac.parts += 8; } } ] },
  nest: { name: '蟲巢裂縫', text: '裂縫深處有一堆零件，但會吵醒蟲群。', opts: [
    { text: '挖下去：零件 +14，下一間房的蟲多 50%', run() { Fac.parts += 14; Fac.more = 1.5; } },
    { text: '繞過去：什麼都不做', run() {} } ] },
  medic: { name: '受損的維修機', text: '還能動，修好就能幫大家整修。', opts: [
    { text: '修好它（6 零件）：全隊回滿血', cost: 6, run() { for (const p of W.players) if (!p.gone) p.hp = p.maxhp; } },
    { text: '拆了它：零件 +5', run() { Fac.parts += 5; } } ] },
  lab: { name: '廢棄的訓練場', text: '還留著幾台會動的靶機。', opts: [
    { text: '練最熟的型：每人最高等的型再 +1 級', run() { giveAll(s => { const B = Fac.build[s], t = TYPE_IDS.reduce((a, x) => (lvOf(B, x) > lvOf(B, a) ? x : a), TYPE_IDS[0]); applyCard(s, { k: 'lv', id: t }); }); } },
    { text: '學新東西：每人拿 1 張隨機的條件加成', run() { giveAll(s => applyCard(s, randCard(s, ['bonus']))); } } ] },
  chip: { name: '來路不明的晶片', text: '看起來很值錢，也可能是陷阱。', opts: [
    { text: '賭一把：每人隨機拿 1～3 張卡', run() { giveAll(s => { const n = 1 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) applyCard(s, randCard(s)); }); } },
    { text: '賣掉：零件 +6', run() { Fac.parts += 6; } } ] },
};

// ---------- 工廠的操作（房主算；隊友送 fop 過來） ----------
// op = { k: 'pick', n } | { k: 'reroll' } | { k: 'buy', n } | { k: 'event', n } | { k: 'room', n } | { k: 'ready', v }
const FAC_OPS = {
  pick(slot, op) {
    const L = Fac.offers[slot];
    if (!L || !L[op.n] || !applyCard(slot, L[op.n])) return false;
    Fac.first[slot] = false;
    Fac.left[slot] = (Fac.left[slot] || 1) - 1;
    Fac.offers[slot] = Fac.left[slot] > 0 ? makeOffer(slot) : null;
    return true;
  },
  // 重抽：花零件換一組新的選項（開局選起始的型不能重抽）
  reroll(slot) {
    if (!Fac.offers[slot] || Fac.first[slot] || Fac.parts < FC.reroll) return false;
    Fac.parts -= FC.reroll;
    Fac.offers[slot] = makeOffer(slot);
    return true;
  },
  buy(slot, op) {
    const it = Fac.shop && Fac.shop[op.n];
    if (!it || Fac.parts < it.cost) return false;
    if (it.kind === 'card' && !applyCard(slot, it.c)) return false;
    Fac.parts -= it.cost;
    if (it.kind === 'heal') for (const p of W.players) if (!p.gone) p.hp = Math.min(p.maxhp, p.hp + p.maxhp * FC.shop.healPct);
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
// 打完一間房（或開局、整修、商店、事件）：回血、拿零件、選卡、選下一間房；打完王就進下一章
function enterFactory() {
  const room = curRoom(), T = room && ROOM_TYPES[room.type], n = W.players.filter(p => !p.gone).length;
  W.mode = 'factory';
  W.eb = []; W.lobs = []; W.tele = []; W.pending = []; W.boss = null;
  for (const p of W.players) {
    if (p.gone) continue;
    if (p.down) { p.down = false; p.rev = 0; p.hp = 0; }
    p.hp = Math.min(p.maxhp, p.hp + p.maxhp * (FC.heal + (T && T.heal || 0)));
    p.str = 0; p.strT = 0; p.armor = 0; p.act = null; p.combo = 1; p.cLast = null; p.cT = 0; p.recent = [];
  }
  if (T && FC.parts[room.type]) Fac.parts += Math.round(FC.parts[room.type] * (1 + FC.partsPer * (n - 1)));
  if (T && !T.rest) Fac.more = 1;   // 「蟲多 50%」只算一間
  if (!T) for (const s of Fac.order) Fac.first[s] = true;   // 開局：第一張選起始的型
  if (T && T.boss) { Fac.ch++; Fac.chStart = Fac.rooms.length; emitFx({ k: 'chapter', n: Fac.ch }); }
  Fac.visit(W.players.filter(p => !p.gone).map(p => ({ slot: p.slot })), T ? T.picks : FC.firstPicks, T && T.offer || 0, T && T.shop, T && T.event);
  emitFx({ k: 'factory' });
}
// 出發：走進選好的房間（整修、商店、事件不打仗，直接回工廠）
function leaveFactory() {
  const room = (Fac.next && Fac.next[Fac.nextSel]) || bossRoom(Fac.ch, Fac.rooms.length);
  if (Fac.more > 1) room.more = Fac.more;
  Fac.rooms.push(room);
  W.wave = Fac.rooms.length - 1;
  if (ROOM_TYPES[room.type].rest) { emitFx({ k: 'rest', type: room.type }); enterFactory(); return; }
  W.mode = 'fight';
  W.started = false; W.waveT = 1.2; W.pending = [];
  W.players.forEach((p, i) => { p.x = A.w / 2 + (i - (W.players.length - 1) / 2) * 70; p.y = A.h / 2 + 120; p.inv = 1; });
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

// 電腦玩家用：挑卡（練過的型優先升級、跟練過的型有關的加成、劍士照型挑加工），商店有錢就買，事件隨便選
function cardScore(slot, c) {
  const B = build(slot), trained = TYPE_IDS.filter(t => lvOf(B, t) > 0);
  if (c.k === 'lv') return lvOf(B, c.id) ? 3 - 0.3 * lvOf(B, c.id) : trained.length < 3 ? 2.6 : 0.5;
  if (c.k === 'bonus') { const o = BONUSES[c.id]; return !o.ty.length ? 2.2 : o.ty.every(t => trained.includes(t)) ? 2.8 : 0.6; }
  if (c.id === 'cut') return lvOf(B, 'chase') ? 2.7 : 1.2;
  if (c.id === 'rotate') return lvOf(B, 'sweep') ? 2.7 : 1.2;
  return 1.8;
}
function facAuto(slot) {
  while (Fac.offers[slot]) { const v = Fac.offers[slot].map(c => cardScore(slot, c) + Math.random() * 0.3); FAC_OPS.pick(slot, { n: v.indexOf(Math.max(...v)) }); }
  if (Fac.event && Fac.event.done < 0) FAC_OPS.event(slot, { n: Math.floor(Math.random() * EVENTS[Fac.event.id].opts.length) });
  if (Fac.shop) Fac.shop.forEach((it, n) => { if (it && it.kind === 'card' && Fac.parts >= it.cost + 3 && cardScore(slot, it.c) > 2) FAC_OPS.buy(slot, { n }); });
}
