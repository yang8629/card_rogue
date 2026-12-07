// 機關盡出 · factory.js：工廠＝升級系統（規則部分，不碰畫面和網路）
//   多米諾王國式：每人一塊自己的 5×5 工廠，中間是機兵核心。板塊是兩格的骨牌，每格一個顏色（＝共用狀態），有些格子帶星星。
//   每種顏色只算「碰到你工廠的最大同色區塊」：格數 × 星星數＝分數，分數換成打中時的效果。
//   多人：工廠並排（3 人以上圍成一圈），跨邊界相連的同色區塊兩邊都算整塊。
//   房主（或單人）是正本：隊友的操作送 facOp 給房主，房主改完用 Fac.onChange 廣播。
'use strict';

const FC = CFG.FAC;
const FN = FC.size, CORE = Math.floor(FN * FN / 2);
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
  order: [], chars: {}, boards: {}, hands: {}, offers: {}, left: {}, ready: {}, visits: 0, seq: 0,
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
    this.recalc();
  },
  // 每次進工廠：每人選 FC.picks 塊（第一次 FC.firstPicks 塊；每次 FC.offer 選一）
  visit(roster) {
    this.visits++;
    this.ready = {};
    for (const r of roster) {
      if (!this.boards[r.slot]) continue;
      this.left[r.slot] = this.visits === 1 ? FC.firstPicks : FC.picks;
      this.offers[r.slot] = makeOffer(r.slot);
    }
    this.changed();
  },

  // 第 k 塊工廠的第 i 格的鄰居（左右邊界接到隔壁的工廠）
  neighbors(k, i) {
    const n = this.order.length, x = i % FN, y = (i - x) / FN, out = [];
    for (const [dx, dy] of DIRS) {
      let kk = k, nx = x + dx;
      const ny = y + dy;
      if (ny < 0 || ny >= FN) continue;
      if (nx >= FN) { kk = k + 1 < n ? k + 1 : n >= 3 ? 0 : -1; nx = 0; }
      else if (nx < 0) { kk = k > 0 ? k - 1 : n >= 3 ? n - 1 : -1; nx = FN - 1; }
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
      const R = { c: c.c, cells: [], stars: 0, slots: new Set() }, st = [[k, i]];
      seen[key] = 1;
      while (st.length) {
        const [kk, ii] = st.pop(), cc = this.cellAt(kk, ii);
        R.cells.push([kk, ii]); R.stars += cc.s || 0; R.slots.add(this.order[kk]);
        regionAt[kk + ':' + ii] = regions.length;
        for (const [k2, i2] of this.neighbors(kk, ii)) {
          const c2 = this.cellAt(k2, i2), key2 = k2 + ':' + i2;
          if (c2 && c2.c === R.c && !seen[key2]) { seen[key2] = 1; st.push([k2, i2]); }
        }
      }
      R.score = R.cells.length * R.stars;
      regions.push(R);
    }
    this.regions = regions; this.regionAt = regionAt;
    this.fx = {};
    for (const slot of this.order) {
      const F = {};
      for (const ck of COLOR_KEYS) F[ck] = { score: 0, n: 0, stars: 0, rid: -1, v: 0 };
      regions.forEach((R, rid) => {
        const f = F[R.c];
        if (R.slots.has(slot) && (R.score > f.score || (R.score === f.score && R.cells.length > f.n))) Object.assign(f, { score: R.score, n: R.cells.length, stars: R.stars, rid });
      });
      for (const ck of COLOR_KEYS) F[ck].v = COLORS[ck].v(F[ck].score);
      this.fx[slot] = F;
    }
  },

  pack() { return { order: this.order, chars: this.chars, boards: this.boards, hands: this.hands, offers: this.offers, left: this.left, ready: this.ready, visits: this.visits, seq: this.seq }; },
  unpack(f) { Object.assign(this, f); this.recalc(); },
};
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ---------- 板塊 ----------
// 板塊 = { c: [顏色, 顏色], s: [星, 星] }。角色的主色比較常出現；兩格都有星的板塊一定是兩種顏色
function makeTile(char) {
  const main = (CHARS[char] && CHARS[char].colors) || [];
  const col = () => (main.length && Math.random() < FC.affinity ? pick(main) : pick(COLOR_KEYS));
  const a = col();
  let b = Math.random() < FC.same ? a : col();
  const s = [0, 0], r = Math.random();
  if (r < FC.star2) { s[0] = s[1] = 1; if (b === a) b = pick(COLOR_KEYS.filter(k => k !== a)); }
  else if (r < FC.star2 + FC.star1) s[Math.random() < 0.5 ? 0 : 1] = 1;
  return { c: [a, b], s };
}
const makeOffer = slot => Array.from({ length: FC.offer }, () => makeTile(Fac.chars[slot]));

// 板塊第一格放在 i、第二格往 d 方向：第二格的位置（出界回 -1）
function tileSecond(i, d) {
  const x = (i % FN) + DIRS[d][0], y = Math.floor(i / FN) + DIRS[d][1];
  return x < 0 || y < 0 || x >= FN || y >= FN ? -1 : y * FN + x;
}
// 放的規則：兩格都要是空的；至少一格貼著核心，或貼著同色的格子（隔壁工廠的邊也算）
function canPlace(slot, t, i, d) {
  const b = Fac.boards[slot], k = Fac.order.indexOf(slot);
  if (!b || !t || i == null || i < 0 || i >= FN * FN || d < 0 || d > 3) return false;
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

// ---------- 打中時套用工廠的效果（房主算） ----------
// es：這招真的打中的敵人
function applyFac(p, es) {
  if (!p || !es || !es.length) return;
  const F = Fac.fx[p.slot];
  if (!F) return;
  const mods = { vuln: F.vuln.v, weak: F.weak.v, poison: F.poison.v, ignoreShield: 1, noStr: 1 };
  if (mods.vuln || mods.weak || mods.poison) for (const e of es) hitEnemy(e, 0, p.slot, mods);
  // 力量、護甲：打中時給自己和附近隊友，每人幾秒一次
  if ((F.str.v || F.armor.v) && !(W.facCd[p.slot] > 0)) {
    W.facCd[p.slot] = FC.buffCd;
    for (const q of alivePlayers()) if (dist(q, p) <= FC.buffR) {
      if (F.str.v) giveStr(q, F.str.v, p.slot);
      if (F.armor.v) q.armor = Math.min(S.armor.max, q.armor + F.armor.v);
    }
    emitFx({ k: 'buff', s: p.slot, x: Math.round(p.x), y: Math.round(p.y), r: FC.buffR });
  }
}
// 一個人的工廠效果（畫面用）：[{ k, f, text }]，只列有分數的
function facDesc(slot) {
  const F = Fac.fx[slot];
  if (!F) return [];
  return COLOR_KEYS.filter(k => F[k].score > 0).map(k => ({ k, f: F[k], text: F[k].v ? COLORS[k].text(F[k].v) : '還沒有效果' }));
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
  ready(slot, op) { Fac.ready[slot] = !!op.v; return true; },
};
function facOp(slot, op) {
  if (W.mode !== 'factory' || !op || !FAC_OPS[op.k]) return;
  if (op.k !== 'ready') Fac.ready[slot] = false;   // 自己改了工廠就取消自己的準備
  if (FAC_OPS[op.k](slot, op)) Fac.changed();
  const here = W.players.filter(p => !p.gone);
  if (here.length && here.every(p => Fac.ready[p.slot])) leaveFactory();
}

// ---------- 進出工廠（房主算） ----------
function enterFactory() {
  W.mode = 'factory';
  W.eb = []; W.lobs = []; W.tele = []; W.facCd = {};
  for (const p of W.players) {
    if (p.gone) continue;
    if (p.down) { p.down = false; p.rev = 0; p.hp = 0; }
    p.hp = Math.min(p.maxhp, p.hp + p.maxhp * FC.heal);
    p.str = 0; p.strT = 0; p.armor = 0; p.act = null;
  }
  Fac.visit(W.players.filter(p => !p.gone).map(p => ({ slot: p.slot })));
  emitFx({ k: 'factory' });
}
function leaveFactory() {
  W.mode = 'fight';
  W.waveT = 1.2;
  W.players.forEach((p, i) => { p.x = A.w / 2 + (i - (W.players.length - 1) / 2) * 70; p.y = A.h / 2 + 120; p.inv = 1; });
  emitFx({ k: 'leaveFactory' });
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
  const H = Fac.hands[slot];
  while (H.length) {
    const r = best(H[0]);
    if (r.bm) FAC_OPS.place(slot, { h: 0, i: r.bm.i, d: r.bm.d }); else FAC_OPS.toss(slot, { h: 0 });
  }
  Fac.recalc();
}
