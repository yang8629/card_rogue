// 機關盡出 · factory.js：工廠＝升級系統（規則部分，不碰畫面和網路）
//   多米諾王國式：每人一塊自己的工廠（第 1 章中間 5×5，第 2 章開到 7×7），中間是機兵核心。板塊是兩格的骨牌，每格一個顏色（＝共用狀態），有些格子帶星星。
//   每種顏色只算「碰到你工廠的最大同色區塊」：格數 × 你自己工廠裡的星星數＝分數，分數換成打中時的效果。
//   區塊滿 FC.unlock 格解鎖角色的招式變化（UNLOCKS）。
//   多人：工廠並排（3 人以上圍成一圈），跨邊界相連的同色區塊格數兩邊都算，星星各算各的。
//   也管航線：每次進工廠選下一間房（Fac.next），走過的房間記在 Fac.rooms；全隊共用的零件（商店、事件、拆板塊）；王戰的機關盡出。
//   房主（或單人）是正本：隊友的操作送 facOp 給房主，房主改完用 Fac.onChange 廣播。
'use strict';

const FC = CFG.FAC;
const FN = FC.size, CORE = Math.floor(FN * FN / 2), FC0 = (FN - 1) / 2;   // FC0：核心在第幾行／列
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];   // 板塊第二格在第一格的：0 右、1 下、2 左、3 上

// 顏色表：顏色＝共用狀態。v(分數) 換成效果數值，text(v) 是說明
const COLORS = {
  poison: { name: '綠', st: '中毒', col: '#8cff5a', v: s => Math.min(FC.max.poison, Math.floor(s / FC.per.poison)), text: v => `打中的敵人中毒 +${v} 層`, step: FC.per.poison },
  vuln: { name: '橘', st: '易傷', col: '#ffb14a', v: s => Math.min(FC.max.vuln, +(s * FC.per.vuln).toFixed(1)), text: v => `打中的敵人易傷 ${v} 秒` },
  weak: { name: '藍', st: '虛弱', col: '#7aa8ff', v: s => Math.min(FC.max.weak, +(s * FC.per.weak).toFixed(1)), text: v => `打中的敵人虛弱 ${v} 秒` },
  str: { name: '紅', st: '力量', col: '#ff5a5a', v: s => Math.min(FC.max.str, Math.floor(s / FC.per.str)), text: v => `打中時，自己和 ${FC.buffR} 內的隊友力量 +${v}（${FC.buffCd} 秒一次）`, step: FC.per.str },
  armor: { name: '白', st: '護甲', col: '#e8eeff', v: s => Math.min(FC.max.armor, Math.round(s * FC.per.armor)), text: v => `打中時，自己和 ${FC.buffR} 內的隊友護甲 +${v}（${FC.buffCd} 秒一次）` },
};
const COLOR_KEYS = Object.keys(COLORS);
const DEBUFFS = ['poison', 'vuln', 'weak'];
// 分數怎麼換：給畫面說明用（從數字產生）
const colorRule = k => ({
  poison: `每 ${FC.per.poison} 分 1 層`, vuln: `每分 ${FC.per.vuln} 秒`, weak: `每分 ${FC.per.weak} 秒`,
  str: `每 ${FC.per.str} 分 1 層`, armor: `每分 ${FC.per.armor} 點`,
}[k] + `，最多 ${FC.max[k]}`);

const Fac = {
  order: [], chars: {}, boards: {}, hands: {}, offers: {}, left: {}, ready: {}, visits: 0, seq: 0, rooms: [], next: null, nextSel: 0,
  ch: 0, chStart: 0, open: 2, parts: 0, shop: null, event: null, more: 1,
  fx: {}, regions: [], regionAt: {},   // 由 recalc 算出來
  onChange: null,
  changed() { this.recalc(); if (this.onChange) this.onChange(); },

  init(roster) {
    this.order = roster.map(r => r.slot);
    this.chars = {}; this.boards = {}; this.hands = {};
    for (const r of roster) {
      this.chars[r.slot] = CHARS[r.char] ? r.char : 'blade';
      const b = new Array(FN * FN).fill(null);
      b[CORE] = { core: 1 };
      this.boards[r.slot] = b; this.hands[r.slot] = [];
    }
    this.offers = {}; this.left = {}; this.ready = {}; this.visits = 0; this.seq = 0;
    this.rooms = []; this.next = null; this.nextSel = 0;
    this.ch = 0; this.chStart = 0; this.open = CFG.CHAPTERS[0].open; this.parts = 0; this.shop = null; this.event = null; this.more = 1;
    this.recalc();
  },
  // 每次進工廠：每人選 picks 塊（每次 FC.offer 選一；star＝星星機率多加），排好下一間房的選項；shop／event：商店、事件
  visit(roster, picks, star, shop, event) {
    this.visits++;
    this.ready = {}; this.star = star || 0;
    this.shop = shop ? makeShop() : null;
    this.event = event ? { id: pick(Object.keys(EVENTS)), done: -1 } : null;
    for (const r of roster) {
      if (!this.boards[r.slot]) continue;
      this.left[r.slot] = picks;
      this.offers[r.slot] = picks > 0 ? makeOffer(r.slot) : null;
    }
    this.next = makeChoices(this.ch, this.rooms.length - this.chStart, this.rooms.length); this.nextSel = 0;
    this.changed();
  },

  // 這章開放的範圍：核心往外 open 格
  lo() { return FC0 - this.open; }, hi() { return FC0 + this.open; },
  isOpen(i) { const x = i % FN, y = (i - x) / FN; return x >= this.lo() && x <= this.hi() && y >= this.lo() && y <= this.hi(); },
  // 第 k 塊工廠的第 i 格的鄰居（開放範圍的左右邊界接到隔壁的工廠）
  neighbors(k, i) {
    const n = this.order.length, x = i % FN, y = (i - x) / FN, out = [], lo = this.lo(), hi = this.hi();
    for (const [dx, dy] of DIRS) {
      let kk = k, nx = x + dx;
      const ny = y + dy;
      if (ny < lo || ny > hi) continue;
      if (nx > hi) { kk = k + 1 < n ? k + 1 : n >= 3 ? 0 : -1; nx = lo; }
      else if (nx < lo) { kk = k > 0 ? k - 1 : n >= 3 ? n - 1 : -1; nx = hi; }
      if (kk < 0) continue;
      out.push([kk, ny * FN + nx]);
    }
    return out;
  },
  cellAt(k, i) { const b = this.boards[this.order[k]]; return b ? b[i] : null; },

  // 找出所有同色區塊，算每個人每種顏色的最大分數
  recalc() {
    const n = this.order.length, seen = {}, regions = [], regionAt = {};
    for (let k = 0; k < n; k++) for (let i = 0; i < FN * FN; i++) {
      const c = this.cellAt(k, i), key = k + ':' + i;
      if (!c || !c.c || seen[key]) continue;
      const R = { c: c.c, cells: [], stars: 0, starsBy: {}, slots: new Set() }, st = [[k, i]];
      seen[key] = 1;
      while (st.length) {
        const [kk, ii] = st.pop(), cc = this.cellAt(kk, ii);
        R.cells.push([kk, ii]); R.stars += cc.s || 0; R.slots.add(this.order[kk]);
        if (cc.s) R.starsBy[this.order[kk]] = (R.starsBy[this.order[kk]] || 0) + cc.s;
        regionAt[kk + ':' + ii] = regions.length;
        for (const [k2, i2] of this.neighbors(kk, ii)) {
          const c2 = this.cellAt(k2, i2), key2 = k2 + ':' + i2;
          if (c2 && c2.c === R.c && !seen[key2]) { seen[key2] = 1; st.push([k2, i2]); }
        }
      }
      regions.push(R);
    }
    this.regions = regions; this.regionAt = regionAt;
    this.fx = {};
    for (const slot of this.order) {
      const F = {};
      for (const ck of COLOR_KEYS) F[ck] = { score: 0, n: 0, stars: 0, rid: -1, v: 0, size: 0, tier: 0 };
      regions.forEach((R, rid) => {
        const f = F[R.c];
        if (!R.slots.has(slot)) return;
        const stars = R.starsBy[slot] || 0, score = R.cells.length * stars;
        if (score > f.score || (score === f.score && R.cells.length > f.n)) Object.assign(f, { score, n: R.cells.length, stars, rid });
        f.size = Math.max(f.size, R.cells.length);
      });
      for (const ck of COLOR_KEYS) { const f = F[ck]; f.v = COLORS[ck].v(f.score); f.tier = f.size >= FC.unlock[1] ? 2 : f.size >= FC.unlock[0] ? 1 : 0; }
      this.fx[slot] = F;
    }
  },

  pack() { return { order: this.order, chars: this.chars, boards: this.boards, hands: this.hands, offers: this.offers, left: this.left, ready: this.ready, visits: this.visits, seq: this.seq, star: this.star, rooms: this.rooms, next: this.next, nextSel: this.nextSel, ch: this.ch, chStart: this.chStart, open: this.open, parts: this.parts, shop: this.shop, event: this.event, more: this.more }; },
  unpack(f) { Object.assign(this, f); this.recalc(); },
};

// ---------- 板塊 ----------
// 板塊 = { c: [顏色, 顏色], s: [星, 星] }。角色的主色比較常出現；兩格都有星的板塊一定是兩種顏色
function makeTile(char, star = 0) {
  const main = (CHARS[char] && CHARS[char].colors) || [];
  const col = () => (main.length && Math.random() < FC.affinity ? pick(main) : pick(COLOR_KEYS));
  const a = col();
  let b = Math.random() < FC.same ? a : col();
  const s = [0, 0], r = Math.random();
  if (r < FC.star2) { s[0] = s[1] = 1; if (b === a) b = pick(COLOR_KEYS.filter(k => k !== a)); }
  else if (r < FC.star2 + FC.star1 + star) s[Math.random() < 0.5 ? 0 : 1] = 1;
  return { c: [a, b], s };
}
const makeOffer = slot => Array.from({ length: FC.offer }, () => makeTile(Fac.chars[slot], Fac.star));

// 板塊第一格放在 i、第二格往 d 方向：第二格的位置（出界、還沒開放回 -1）
function tileSecond(i, d) {
  const x = (i % FN) + DIRS[d][0], y = Math.floor(i / FN) + DIRS[d][1];
  return x < 0 || y < 0 || x >= FN || y >= FN || !Fac.isOpen(y * FN + x) ? -1 : y * FN + x;
}
// 放的規則：兩格都要是空的；至少一格貼著核心，或貼著同色的格子（隔壁工廠的邊也算）
function canPlace(slot, t, i, d) {
  const b = Fac.boards[slot], k = Fac.order.indexOf(slot);
  if (!b || !t || i == null || i < 0 || i >= FN * FN || d < 0 || d > 3 || !Fac.isOpen(i)) return false;
  const j = tileSecond(i, d);
  if (j < 0 || b[i] || b[j]) return false;
  const halves = [[i, t.c[0]], [j, t.c[1]]];
  for (const [ci, col] of halves) for (const [k2, i2] of Fac.neighbors(k, ci)) {
    if (k2 === k && (i2 === i || i2 === j)) continue;
    const c = Fac.cellAt(k2, i2);
    if (c && (c.core || c.c === col)) return true;
  }
  return false;
}
function canPlaceAny(slot, t) {
  for (let i = 0; i < FN * FN; i++) for (let d = 0; d < 4; d++) if (canPlace(slot, t, i, d)) return true;
  return false;
}

// ---------- 招式變化：同色區塊滿 FC.unlock 格解鎖（每個角色、每種顏色不一樣） ----------
//   keys：哪一招打中時觸發；vals：第 1、2 級的數值；cd：每人幾秒一次；always：沒打中也觸發（戰吼）
//   run(p, es, v, U)：房主算。es＝這招打中的敵人
const NOHIT = { ignoreShield: 1, noStr: 1 };
const nearE = (c, r) => allEnemies().filter(e => Math.hypot(e.x - c.x, e.y - c.y) <= r + e.r);
const nearP = (c, r) => alivePlayers().filter(q => dist(q, c) <= r);
const addArmor = (q, v) => { q.armor = Math.min(S.armor.max, q.armor + v); };
const uring = (c, r, col) => emitFx({ k: 'uring', x: Math.round(c.x), y: Math.round(c.y), r: Math.round(r), c: COLORS[col].col });
const UNLOCKS = {
  blade: {
    poison: { name: '毒刃', keys: ['lmb2'], vals: [3, 5], r: 130, text: (v, U) => `第三刀打中時，周圍 ${U.r} 內的敵人中毒 +${v}`,
      run(p, es, v, U) { uring(es[0], U.r, 'poison'); for (const e of nearE(es[0], U.r)) hitEnemy(e, 0, p.slot, Object.assign({ poison: v }, NOHIT)); } },
    vuln: { name: '破綻', keys: ['lmb2'], vals: [140, 220], text: v => `第三刀的易傷傳到周圍 ${v} 內的其他敵人`,
      run(p, es, v) { const sec = CHARS.blade.lmb.steps[2].vuln; uring(es[0], v, 'vuln'); for (const e of nearE(es[0], v)) if (!es.includes(e)) hitEnemy(e, 0, p.slot, Object.assign({ vuln: sec }, NOHIT)); } },
    weak: { name: '震地', keys: ['rmb'], vals: [3, 5], text: v => `突進斬沿路的敵人虛弱 ${v} 秒、暈 0.5 秒`,
      run(p, es, v) { for (const e of es) hitEnemy(e, 0, p.slot, Object.assign({ weak: v, stun: 0.5 }, NOHIT)); } },
    str: { name: '戰意', keys: ['lmb2'], vals: [1, 2], cd: 3, text: (v, U) => `第三刀打中時，自己力量 +${v}（${U.cd} 秒一次）`,
      run(p, es, v) { giveStr(p, v, p.slot); uring(p, 60, 'str'); } },
    armor: { name: '鐵壁衝鋒', keys: ['rmb'], vals: [12, 20], text: v => `突進斬打中時，自己護甲 +${v}`,
      run(p, es, v) { addArmor(p, v); uring(p, 60, 'armor'); } },
  },
  alch: {
    poison: { name: '殘毒', keys: ['rmb'], vals: [40, 70], text: v => `引爆後，每隻敵人留下 ${v}% 的毒`,
      run(p, es, v) { for (const e of es) if (e.popped && !e.dead) { e.poison += Math.round(e.popped * v / 100); e.poisonBy = p.slot; } } },
    vuln: { name: '蝕骨', keys: ['lmb'], vals: [1.5, 3], need: 6, text: (v, U) => `毒瓶砸中中毒 ${U.need} 層以上的敵人時，易傷 ${v} 秒`,
      run(p, es, v, U) { for (const e of es) if (e.poison >= U.need) hitEnemy(e, 0, p.slot, Object.assign({ vuln: v }, NOHIT)); } },
    weak: { name: '麻痺', keys: ['rmb'], vals: [3, 5], text: v => `引爆炸到的敵人虛弱 ${v} 秒`,
      run(p, es, v) { for (const e of es) hitEnemy(e, 0, p.slot, Object.assign({ weak: v }, NOHIT)); } },
    str: { name: '亢奮', keys: ['rmb'], vals: [2, 4], text: v => `引爆每炸到一隻，自己和 ${FC.buffR} 內的隊友力量 +1（最多 +${v}）`,
      run(p, es, v) { const n = Math.min(v, es.length); for (const q of nearP(p, FC.buffR)) giveStr(q, n, p.slot); uring(p, FC.buffR, 'str'); } },
    armor: { name: '甲殼', keys: ['rmb'], vals: [4, 7], text: v => `引爆每炸到一隻，自己護甲 +${v}`,
      run(p, es, v) { addArmor(p, v * es.length); uring(p, 60, 'armor'); } },
  },
  guard: {
    poison: { name: '毒吼', keys: ['rmb'], vals: [4, 7], text: v => `戰吼讓附近的敵人中毒 +${v}`,
      run(p, es, v) { for (const e of es) hitEnemy(e, 0, p.slot, Object.assign({ poison: v }, NOHIT)); } },
    vuln: { name: '破甲', keys: ['lmb'], vals: [1.5, 3], text: v => `盾擊打中的敵人易傷 ${v} 秒`,
      run(p, es, v) { for (const e of es) hitEnemy(e, 0, p.slot, Object.assign({ vuln: v }, NOHIT)); } },
    weak: { name: '震波', keys: ['lmb'], vals: [120, 180], text: v => `盾擊打中時，周圍 ${v} 內的敵人也虛弱、被推開`,
      run(p, es, v) { uring(es[0], v, 'weak'); for (const e of nearE(es[0], v)) if (!es.includes(e)) hitEnemy(e, 0, p.slot, Object.assign({ weak: CHARS.guard.lmb.weak, kb: 220, from: p }, NOHIT)); } },
    str: { name: '號令', keys: ['rmb'], vals: [1, 2], always: 1, text: v => `戰吼給的力量再 +${v}`,
      run(p, es, v) { for (const q of nearP(p, CHARS.guard.rmb.r)) giveStr(q, v, p.slot); } },
    armor: { name: '堡壘', keys: ['lmb'], vals: [4, 8], cd: 2, text: (v, U) => `盾擊打中時，自己護甲 +${v}（${U.cd} 秒一次）`,
      run(p, es, v) { addArmor(p, v); } },
  },
};
// 一個人的招式變化：[{ c, U, tier, size }]
function unlockList(slot) {
  const F = Fac.fx[slot], U = UNLOCKS[Fac.chars[slot]] || {};
  return COLOR_KEYS.filter(c => U[c]).map(c => ({ c, U: U[c], tier: F ? F[c].tier : 0, size: F ? F[c].size : 0 }));
}
const unlockText = (U, tier) => U.text(U.vals[Math.max(0, tier - 1)], U);

// ---------- 打中時套用工廠的效果（房主算） ----------
// es：這招打中的敵人；key：哪一招（lmb0/lmb1/lmb2/lmb/rmb）
function applyFac(p, es, key) {
  if (!p) return;
  const F = Fac.fx[p.slot];
  if (!F || W.spent[p.slot]) return;
  es = es || [];
  if (es.length) {
    const mods = Object.assign({ vuln: F.vuln.v, weak: F.weak.v, poison: F.poison.v }, NOHIT);
    if (mods.vuln || mods.weak || mods.poison) for (const e of es) hitEnemy(e, 0, p.slot, mods);
    // 力量、護甲：打中時給自己和附近隊友，每人幾秒一次
    if ((F.str.v || F.armor.v) && !(W.facCd[p.slot] > 0)) {
      W.facCd[p.slot] = FC.buffCd;
      for (const q of nearP(p, FC.buffR)) {
        if (F.str.v) giveStr(q, F.str.v, p.slot);
        if (F.armor.v) addArmor(q, F.armor.v);
      }
      emitFx({ k: 'buff', s: p.slot, x: Math.round(p.x), y: Math.round(p.y), r: FC.buffR });
    }
  }
  // 招式變化
  const U = UNLOCKS[p.char] || {};
  for (const c of COLOR_KEYS) {
    const u = U[c], tier = F[c].tier;
    if (!u || !tier || !u.keys.includes(key) || (!es.length && !u.always)) continue;
    const ck = p.slot + c;
    if (u.cd) { if (W.unCd[ck] > 0) continue; W.unCd[ck] = u.cd; }
    u.run(p, es, u.vals[tier - 1], u);
  }
}
// 一個人的工廠效果（畫面用）：[{ k, f, text }]，只列有分數的
function facDesc(slot) {
  const F = Fac.fx[slot];
  if (!F) return [];
  return COLOR_KEYS.filter(k => F[k].score > 0).map(k => ({ k, f: F[k], text: F[k].v ? COLORS[k].text(F[k].v) : '還沒有效果' }));
}

// ---------- 商店（全隊共用零件） ----------
// 商品：板塊（星星越多越貴）、全隊回血
function makeShop() {
  const S0 = FC.shop, items = [];
  for (let i = 0; i < S0.tiles; i++) { const t = makeTile(Fac.chars[pick(Fac.order)], 0.15); items.push({ kind: 'tile', t, cost: S0.price[t.s[0] + t.s[1]] }); }
  items.push({ kind: 'heal', cost: S0.heal });
  return items;
}
const shopText = it => (it.kind === 'heal' ? `全隊回 ${Math.round(FC.shop.healPct * 100)}% 血` : '板塊');

// ---------- 事件（全隊一起選一個） ----------
//   opts：text 說明、cost 要幾個零件、run() 房主算
const giveAll = f => { for (const slot of Fac.order) if (Fac.hands[slot]) f(slot); };
const EVENTS = {
  pod: { name: '墜毀的補給艙', text: '艙門卡住了，裡面好像有好東西。', opts: [
    { text: '硬撬開：每人手上多一塊兩格都有★的板塊，每人受 15 傷害', run() { giveAll(s => { const t = makeTile(Fac.chars[s]); if (t.c[0] === t.c[1]) t.c[1] = pick(COLOR_KEYS.filter(k => k !== t.c[0])); t.s = [1, 1]; Fac.hands[s].push(t); }); for (const p of W.players) if (!p.gone) p.hp = Math.max(1, p.hp - 15); } },
    { text: '拆零件：零件 +8', run() { Fac.parts += 8; } } ] },
  nest: { name: '蟲巢裂縫', text: '裂縫深處有一堆零件，但會吵醒蟲群。', opts: [
    { text: '挖下去：零件 +14，下一間房的蟲多 50%', run() { Fac.parts += 14; Fac.more = 1.5; } },
    { text: '繞過去：什麼都不做', run() {} } ] },
  medic: { name: '受損的維修機', text: '還能動，修好就能幫大家整修。', opts: [
    { text: '修好它（6 零件）：全隊回滿血', cost: 6, run() { for (const p of W.players) if (!p.gone) p.hp = p.maxhp; } },
    { text: '拆了它：零件 +5', run() { Fac.parts += 5; } } ] },
  paint: { name: '噴漆站', text: '可以把板塊噴成想要的顏色。', opts: [
    { text: '每人手上的板塊全部噴成自己的第一個主色', run() { giveAll(s => { const c = CHARS[Fac.chars[s]].colors[0]; for (const t of Fac.hands[s]) t.c = [c, c]; }); } },
    { text: '每人多一塊自己主色的板塊（一顆★）', run() { giveAll(s => { const c = CHARS[Fac.chars[s]].colors; Fac.hands[s].push({ c: [c[0], c[1]], s: [1, 0] }); }); } } ] },
  chip: { name: '來路不明的晶片', text: '看起來很值錢，也可能是陷阱。', opts: [
    { text: '賭一把：每人隨機拿 1～3 塊板塊', run() { giveAll(s => { const n = 1 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) Fac.hands[s].push(makeTile(Fac.chars[s], 0.2)); }); } },
    { text: '賣掉：零件 +6', run() { Fac.parts += 6; } } ] },
};

// ---------- 機關盡出（王戰：每人一次，把整座工廠一次放出去；之後這場王戰工廠不再有效果） ----------
function canAllOut(p) { return !!(p && W.mode === 'fight' && W.boss && W.boss.hp > 0 && !W.spent[p.slot] && !p.down); }
function allOut(p) {
  if (!canAllOut(p)) return;
  const F = Fac.fx[p.slot], O = FC.allout, got = allEnemies().filter(e => dist(e, p) <= O.r);
  W.spent[p.slot] = 1;
  const mods = Object.assign({}, NOHIT);
  if (F.poison.score) mods.poison = Math.min(O.maxPoison, Math.round(F.poison.score * O.poison));
  if (F.vuln.score) mods.vuln = Math.min(O.maxSec, F.vuln.score * O.sec);
  if (F.weak.score) mods.weak = Math.min(O.maxSec, F.weak.score * O.sec);
  // 直接傷害：工廠五種顏色的分數加起來越高越痛（易傷也算）
  const total = COLOR_KEYS.reduce((a, c) => a + F[c].score, 0), boom = Math.min(O.maxDmg, total * O.dmg);
  for (const e of got) hitEnemy(e, boom, p.slot, Object.assign({ heavy: 1 }, mods));
  const team = nearP(p, O.r);
  if (F.str.score) { const n = Math.min(O.maxStr, Math.ceil(F.str.score / O.str)); for (const q of team) { giveStr(q, n, p.slot); q.strT = O.strDur; } }
  if (F.armor.score) for (const q of team) addArmor(q, Math.min(O.maxArmor, F.armor.score * O.armor));
  // 解鎖的招式變化：每種用最高級的數值放 unlockMul 次
  const U = UNLOCKS[p.char] || {};
  for (const c of COLOR_KEYS) { const u = U[c], tier = F[c].tier; if (u && tier && (got.length || u.always)) for (let i = 0; i < O.unlockMul; i++) u.run(p, got.length ? got : [], u.vals[tier - 1], u); }
  emitFx({ k: 'allout', s: p.slot, x: Math.round(p.x), y: Math.round(p.y), r: O.r, cols: COLOR_KEYS.filter(c => F[c].score || F[c].tier) });
}

// ---------- 工廠的操作（房主算；隊友送 fop 過來） ----------
// op = { k: 'pick', n } | { k: 'place', h（手上第幾塊）, i, d } | { k: 'take', i } | { k: 'toss', h } | { k: 'ready', v }
//   每個人只能動自己的工廠
const FAC_OPS = {
  pick(slot, op) {
    const L = Fac.offers[slot], H = Fac.hands[slot];
    if (!L || !L[op.n] || !H) return false;
    H.push(L[op.n]);
    Fac.left[slot] = (Fac.left[slot] || 1) - 1;
    Fac.offers[slot] = Fac.left[slot] > 0 ? makeOffer(slot) : null;
    return true;
  },
  place(slot, op) {
    const H = Fac.hands[slot], t = H && H[op.h];
    if (!t || !canPlace(slot, t, op.i, op.d)) return false;
    const b = Fac.boards[slot], j = tileSecond(op.i, op.d), id = ++Fac.seq;
    b[op.i] = { c: t.c[0], s: t.s[0], t: id, v: Fac.visits, h: 0, d: op.d };
    b[j] = { c: t.c[1], s: t.s[1], t: id, v: Fac.visits, h: 1, d: op.d };
    H.splice(op.h, 1);
    return true;
  },
  // 拿回這次進工廠放的板塊（之後放的也一起拿回來，免得留下接不上的板塊）
  take(slot, op) {
    const b = Fac.boards[slot], c = b && b[op.i];
    if (!c || c.core || c.v !== Fac.visits) return false;
    const back = {};
    b.forEach((x, i) => { if (x && !x.core && x.v === Fac.visits && x.t >= c.t) { (back[x.t] = back[x.t] || [])[x.h] = x; b[i] = null; } });
    for (const t of Object.keys(back).sort((a, z) => a - z)) { const [p, q] = back[t]; Fac.hands[slot].push({ c: [p.c, q.c], s: [p.s, q.s] }); }
    return true;
  },
  toss(slot, op) {
    const H = Fac.hands[slot];
    if (!H || !H[op.h]) return false;
    H.splice(op.h, 1);
    return true;
  },
  // 拆掉自己工廠上一塊以前放的板塊（花零件，板塊沒了）
  scrap(slot, op) {
    const b = Fac.boards[slot], c = b && b[op.i];
    if (!c || c.core || Fac.parts < FC.scrap) return false;
    Fac.parts -= FC.scrap;
    b.forEach((x, i) => { if (x && x.t === c.t) b[i] = null; });
    return true;
  },
  buy(slot, op) {
    const it = Fac.shop && Fac.shop[op.n];
    if (!it || Fac.parts < it.cost) return false;
    Fac.parts -= it.cost;
    if (it.kind === 'tile') Fac.hands[slot].push(it.t);
    else for (const p of W.players) if (!p.gone) p.hp = Math.min(p.maxhp, p.hp + p.maxhp * FC.shop.healPct);
    Fac.shop[op.n] = null;
    return true;
  },
  event(slot, op) {
    const E = Fac.event, o = E && E.done < 0 && EVENTS[E.id].opts[op.n];
    if (!o || Fac.parts < (o.cost || 0)) return false;
    Fac.parts -= o.cost || 0;
    o.run(); E.done = op.n;
    for (const s of Fac.order) if (Fac.hands[s]) Fac.hands[s] = Fac.hands[s].filter(Boolean);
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
// 打完一間房（或開局、整修、商店、事件）：回血、拿零件、選板塊、選下一間房；打完王就進下一章（工廠開大）
function enterFactory() {
  const room = curRoom(), T = room && ROOM_TYPES[room.type], n = W.players.filter(p => !p.gone).length;
  W.mode = 'factory';
  W.eb = []; W.lobs = []; W.tele = []; W.facCd = {}; W.unCd = {}; W.pending = []; W.spent = {}; W.boss = null;
  for (const p of W.players) {
    if (p.gone) continue;
    if (p.down) { p.down = false; p.rev = 0; p.hp = 0; }
    p.hp = Math.min(p.maxhp, p.hp + p.maxhp * (FC.heal + (T && T.heal || 0)));
    p.str = 0; p.strT = 0; p.armor = 0; p.act = null;
  }
  if (T && FC.parts[room.type]) Fac.parts += Math.round(FC.parts[room.type] * (1 + FC.partsPer * (n - 1)));
  if (T && !T.rest) Fac.more = 1;   // 「蟲多 50%」只算一間
  if (T && T.boss) { Fac.ch++; Fac.chStart = Fac.rooms.length; Fac.open = CFG.CHAPTERS[Fac.ch].open; emitFx({ k: 'chapter', n: Fac.ch }); }
  Fac.visit(W.players.filter(p => !p.gone).map(p => ({ slot: p.slot })), T ? T.picks : FC.firstPicks, T && T.star || 0, T && T.shop, T && T.event);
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
  W.started = false; W.waveT = 1.2; W.pending = []; W.spent = {};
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

// 電腦玩家用：挑放下去分數最高的板塊、放在最好的位置，放不下就丟掉
function facAuto(slot) {
  const main = (CHARS[Fac.chars[slot]] || {}).colors || [];
  const value = () => { const F = Fac.fx[slot]; return COLOR_KEYS.reduce((a, k) => a + F[k].score * (main.includes(k) ? 1.5 : 1), 0); };
  const best = t => {
    const b = Fac.boards[slot];
    let bv = -1, bm = null;
    for (let i = 0; i < FN * FN; i++) for (let d = 0; d < 4; d++) {
      if (!canPlace(slot, t, i, d)) continue;
      const j = tileSecond(i, d);
      b[i] = { c: t.c[0], s: t.s[0] }; b[j] = { c: t.c[1], s: t.s[1] };
      Fac.recalc();
      const v = value() + Math.random() * 0.01;
      b[i] = b[j] = null;
      if (v > bv) { bv = v; bm = { i, d }; }
    }
    Fac.recalc();
    return { bv, bm };
  };
  while (Fac.offers[slot]) {
    const vals = Fac.offers[slot].map(t => best(t).bv);
    FAC_OPS.pick(slot, { n: vals.indexOf(Math.max(...vals)) });
  }
  if (Fac.event && Fac.event.done < 0) FAC_OPS.event(slot, { n: Math.floor(Math.random() * EVENTS[Fac.event.id].opts.length) });
  if (Fac.shop) Fac.shop.forEach((it, n) => { if (it && it.kind === 'tile' && Fac.parts >= it.cost + 4 && it.t.s[0] + it.t.s[1] > 0) FAC_OPS.buy(slot, { n }); });
  const H = Fac.hands[slot];
  while (H.length) {
    const r = best(H[0]);
    if (r.bm) FAC_OPS.place(slot, { h: 0, i: r.bm.i, d: r.bm.d }); else FAC_OPS.toss(slot, { h: 0 });
  }
  Fac.recalc();
}
