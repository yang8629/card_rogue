// 機關盡出 · factory.js：工廠＝升級系統（規則部分，不碰畫面和網路）
//   全隊共用一座工廠（方格）。每個角色的左鍵、右鍵、衝刺各有一個起點在工廠邊緣，
//   線從起點直走（轉向帶會轉彎），經過的機器都加到那個招上；兩條線交叉的機器兩個招都吃得到。
//   房主（或單人）是正本：隊友的操作送 facOp 給房主，房主改完用 Fac.onChange 廣播。
'use strict';

const FC = CFG.FAC;
const LINE_KEYS = ['lmb', 'rmb', 'dash'];
const KEY_NAME = { lmb: '左鍵', rmb: '右鍵', dash: '衝刺' };
const OV_KEY = { lmb: 'Q', rmb: 'E', dash: 'R' };
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];   // 轉向帶：0 右、1 下、2 左、3 上
const DIR_ARROW = ['→', '↓', '←', '↑'];

// 機器表：kind = status（打中上狀態）、buff（打中時給自己和附近隊友增益）、shape（改招的樣子）、link（連動兩條線）、fuse（保險絲）
const MACHINES = {
  poison: { kind: 'status', name: '中毒機', short: '毒', color: '#8cff5a', cost: 6, poison: 2, desc: m => `打中的敵人中毒 +${m.poison} 層` },
  vuln: { kind: 'status', name: '易傷機', short: '傷', color: '#ffb14a', cost: 6, vuln: 2, desc: m => `打中的敵人易傷 ${m.vuln} 秒` },
  weak: { kind: 'status', name: '虛弱機', short: '弱', color: '#7aa8ff', cost: 6, weak: 3, desc: m => `打中的敵人虛弱 ${m.weak} 秒` },
  str: { kind: 'buff', name: '力量機', short: '力', color: '#ff5a5a', cost: 7, str: 1, desc: m => `打中時，自己和 ${FC.buffR} 內的隊友力量 +${m.str}（同一條線 ${FC.buffCd} 秒一次）` },
  armor: { kind: 'buff', name: '護甲機', short: '甲', color: '#cfd8f5', cost: 6, armor: 10, desc: m => `打中時，自己和 ${FC.buffR} 內的隊友護甲 +${m.armor}（同一條線 ${FC.buffCd} 秒一次）` },
  big: { kind: 'shape', name: '擴大機', short: '擴', color: '#4fd1ff', cost: 7, big: 0.3, desc: m => `這招的範圍 +${Math.round(m.big * 100)}%` },
  chain: { kind: 'shape', name: '連鎖機', short: '鏈', color: '#ffe14d', cost: 7, chain: 1, desc: m => `打中時跳到 ${FC.chainR} 內另外 ${m.chain} 隻敵人（傷害 ${Math.round(FC.chainMul * 100)}%，這條線的狀態也會上）` },
  ext: { kind: 'shape', name: '延長機', short: '延', color: '#d090ff', cost: 6, ext: 0.5, desc: m => `這條線上機器給的狀態 +${Math.round(m.ext * 100)}%（秒數、層數）` },
  linkStr: { kind: 'link', name: '連動・力量', short: '連力', color: '#ff7a9a', cost: 7, str: 1, desc: m => `經過這格的兩條線：一條的招打中時，另一條線的主人力量 +${m.str}（這格 ${FC.buffCd} 秒一次）` },
  linkCd: { kind: 'link', name: '連動・充能', short: '連充', color: '#6bffd8', cost: 7, cdr: 1, desc: m => `經過這格的兩條線：一條的招打中時，另一條線的招冷卻 -${m.cdr} 秒（這格 ${FC.buffCd} 秒一次）` },
  fuse: { kind: 'fuse', name: '保險絲', short: '絲', color: '#9aa4c0', cost: FC.fuseCost, desc: () => `沒有效果。超載結束時，線上有保險絲就先燒它（修理只要 ${FC.repair.fuse} 零件）` },
};
const MACHINE_POOL = Object.keys(MACHINES).filter(k => k !== 'fuse');
const lineId = (slot, key) => slot + ':' + key;
const baseKey = key => (key.startsWith('lmb') ? 'lmb' : key);

const Fac = {
  G: 6, cells: [], starts: [], inv: [], parts: 0, picks: {}, shop: [], ready: {}, visits: 0,
  lines: {}, cellLines: {},   // 由 recalc 算出來：每條線經過哪些格子、每格有哪些線
  onChange: null,
  changed() { this.recalc(); if (this.onChange) this.onChange(); },

  // 開局：照人數決定格子大小和起點位置（橫的起點在左邊、直的在上面）
  init(roster) {
    const H = [], V = [];
    roster.forEach((r, k) => {
      H.push({ slot: r.slot, key: 'lmb' }); V.push({ slot: r.slot, key: 'rmb' });
      (k % 2 ? V : H).push({ slot: r.slot, key: 'dash' });
    });
    const G = this.G = Math.max(FC.sizeMin, 2 * Math.max(H.length, V.length) + 2);
    const at = (i, n) => Math.floor((i + 0.5) * G / n);
    this.starts = H.map((s, i) => Object.assign(s, { side: 'L', at: at(i, H.length) })).concat(V.map((s, i) => Object.assign(s, { side: 'T', at: at(i, V.length) })));
    this.cells = new Array(G * G).fill(null);
    this.inv = FC.startInv.map(m => ({ m, b: false }));
    this.parts = FC.startParts; this.visits = 0;
    this.picks = {}; this.shop = []; this.ready = {};
    this.recalc();
  },
  // 每次進工廠：給零件、每人三選一、商店換貨
  visit(roster) {
    if (this.visits > 0) this.parts += FC.partsPerRoom;
    this.visits++;
    this.ready = {};
    this.picks = {};
    for (const r of roster) this.picks[r.slot] = shuffle(MACHINE_POOL.slice()).slice(0, FC.pickN);
    this.shop = shuffle(MACHINE_POOL.slice()).slice(0, FC.shopN);
    this.changed();
  },

  // 線怎麼走：從起點直走，遇到轉向帶轉彎，走出格子或繞回同一格同方向就停
  trace(s) {
    const G = this.G, out = [], seen = new Set();
    let x = s.side === 'L' ? 0 : s.at, y = s.side === 'L' ? s.at : 0, d = s.side === 'L' ? 0 : 1;
    while (x >= 0 && y >= 0 && x < G && y < G) {
      const i = y * G + x, c = this.cells[i];
      if (c && c.belt != null) d = c.belt;
      if (seen.has(i * 4 + d)) break;
      seen.add(i * 4 + d); out.push(i);
      x += DIRS[d][0]; y += DIRS[d][1];
    }
    return out;
  },
  recalc() {
    this.lines = {}; this.cellLines = {};
    for (const s of this.starts) {
      const id = lineId(s.slot, s.key), cells = this.trace(s);
      this.lines[id] = { slot: s.slot, key: s.key, cells };
      for (const i of new Set(cells)) (this.cellLines[i] = this.cellLines[i] || []).push(id);
    }
    this.fxCache = {};
  },
  // 一條線上的機器（不重複算同一格）
  machinesOn(id) {
    const L = this.lines[id];
    if (!L) return [];
    return [...new Set(L.cells)].map(i => ({ i, c: this.cells[i] })).filter(o => o.c && o.c.m);
  },

  pack() { return { G: this.G, cells: this.cells, starts: this.starts, inv: this.inv, parts: this.parts, picks: this.picks, shop: this.shop, ready: this.ready, visits: this.visits }; },
  unpack(f) { Object.assign(this, f); this.recalc(); },
};
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// 一條線加起來的效果（燒壞的、保險絲不算）
function lineFx(slot, key) {
  const id = lineId(slot, baseKey(key));
  if (Fac.fxCache && Fac.fxCache[id]) return Fac.fxCache[id];
  const F = { id, n: 0, poison: 0, vuln: 0, weak: 0, str: 0, armor: 0, big: 0, chain: 0, ext: 0, links: [], list: [] };
  for (const { i, c } of Fac.machinesOn(id)) {
    F.list.push(c);
    if (c.b || c.m === 'fuse') continue;
    const M = MACHINES[c.m];
    F.n++;
    if (M.kind === 'link') { F.links.push({ i, M, others: (Fac.cellLines[i] || []).filter(x => x !== id) }); continue; }
    for (const k of ['poison', 'vuln', 'weak', 'str', 'armor', 'big', 'chain', 'ext']) if (M[k]) F[k] += M[k];
  }
  if (Fac.fxCache) Fac.fxCache[id] = F;
  return F;
}
// 範圍倍率（出招判定在自己電腦算，所以兩邊都要能算）
const lineBig = (slot, key) => { const F = lineFx(slot, key); return 1 + F.big * ovMul(slot, key); };
const ovMul = (slot, key) => (W.ov && W.ov[lineId(slot, baseKey(key))] > 0 ? FC.ov.mul : 1);

// 一條線的效果說明（工廠、HUD 用）
function lineDesc(slot, key) {
  const F = lineFx(slot, key), ext = 1 + F.ext, out = [];
  if (F.poison) out.push(`中毒 +${Math.round(F.poison * ext)}`);
  if (F.vuln) out.push(`易傷 ${+(F.vuln * ext).toFixed(1)} 秒`);
  if (F.weak) out.push(`虛弱 ${+(F.weak * ext).toFixed(1)} 秒`);
  if (F.str) out.push(`給力量 +${F.str}`);
  if (F.armor) out.push(`給護甲 +${F.armor}`);
  if (F.big) out.push(`範圍 +${Math.round(F.big * 100)}%`);
  if (F.chain) out.push(`連鎖 ${F.chain} 隻`);
  for (const L of F.links) for (const o of L.others) { const l = Fac.lines[o], p = playerBySlot(l.slot); out.push(`${L.M.name}→${p ? p.name : l.slot + 'P'}的${KEY_NAME[l.key]}`); }
  const burnt = F.list.filter(c => c.b).length, fuses = F.list.filter(c => c.m === 'fuse' && !c.b).length;
  if (fuses) out.push(`保險絲 ×${fuses}`);
  if (burnt) out.push(`燒壞 ${burnt} 台`);
  return out.length ? out.join('、') : '（沒有機器）';
}

// ---------- 打中時套用線上的機器（房主算） ----------
// es：這招真的打中的敵人；dmg：這招的基礎傷害（連鎖用）
function applyLine(p, key, es, dmg) {
  if (!es.length || !p) return;
  const F = lineFx(p.slot, key), ov = ovMul(p.slot, key);
  if (!F.n) return;
  const ext = 1 + F.ext;
  const mods = { vuln: F.vuln * ext * ov, weak: F.weak * ext * ov, poison: Math.round(F.poison * ext * ov), ignoreShield: 1, noStr: 1 };
  const any = mods.vuln || mods.weak || mods.poison;
  if (any) for (const e of es) hitEnemy(e, 0, p.slot, mods);
  // 連鎖：從第一隻打中的跳到附近沒被打到的
  if (F.chain) {
    let from = es[0];
    const hit = new Set(es.map(e => e.id));
    for (let j = 0; j < F.chain * ov; j++) {
      let best = null, bd = FC.chainR;
      for (const e of allEnemies()) { if (hit.has(e.id)) continue; const d = dist(e, from); if (d < bd) { bd = d; best = e; } }
      if (!best) break;
      hit.add(best.id);
      emitFx({ k: 'chain', x0: Math.round(from.x), y0: Math.round(from.y), x1: Math.round(best.x), y1: Math.round(best.y) });
      hitEnemy(best, dmg * FC.chainMul, p.slot, mods);
      from = best;
    }
  }
  // 增益：同一條線幾秒一次
  if ((F.str || F.armor) && !(W.lineCd[F.id] > 0)) {
    W.lineCd[F.id] = FC.buffCd;
    for (const q of alivePlayers()) if (dist(q, p) <= FC.buffR) {
      if (F.str) giveStr(q, F.str * ov, p.slot);
      if (F.armor) q.armor = Math.min(S.armor.max, q.armor + F.armor * ov);
    }
    emitFx({ k: 'buff', s: p.slot, x: Math.round(p.x), y: Math.round(p.y), r: FC.buffR });
  }
  // 連動：另一條線的主人得到效果
  for (const L of F.links) {
    const cdKey = 'c' + L.i;
    if (W.lineCd[cdKey] > 0 || !L.others.length) continue;
    W.lineCd[cdKey] = FC.buffCd;
    for (const o of L.others) {
      const l = Fac.lines[o], q = playerBySlot(l.slot);
      if (!q || q.down || q.gone) continue;
      if (L.M.str) giveStr(q, L.M.str * ov, p.slot);
      if (L.M.cdr) reduceCd(q, l.key, L.M.cdr * ov);
      emitFx({ k: 'link', s: p.slot, to: q.slot, x0: Math.round(p.x), y0: Math.round(p.y), x1: Math.round(q.x), y1: Math.round(q.y), m: L.M.short });
    }
  }
}
// 冷卻在每個人自己的電腦算：房主這邊直接改，隊友那邊收到 cdr 事件自己改
function reduceCd(q, key, v) { reduceCdLocal(q, key, v); emitFx({ k: 'cdr', s: q.slot, key, v }); }
function reduceCdLocal(q, key, v) {
  if (key === 'rmb') q.cd = Math.max(0, q.cd - v);
  else if (key === 'dash') q.dashCd = Math.max(0, q.dashCd - v);
  else q.lmbCd = Math.max(0, q.lmbCd - v);
}

// ---------- 超載（王戰：Q／E／R） ----------
function canOverload(slot, key) {
  const F = lineFx(slot, key);
  return W.boss && W.boss.hp > 0 && F.n > 0 && !(W.ov[F.id] > 0);
}
function startOverload(p, key) {
  if (!canOverload(p.slot, key)) return;
  const id = lineId(p.slot, key);
  W.ov[id] = FC.ov.time;
  Fac.fxCache = {};
  emitFx({ k: 'ov', s: p.slot, key, x: Math.round(p.x), y: Math.round(p.y) });
}
function updateOverload(dt) {
  for (const id in W.lineCd) W.lineCd[id] -= dt;
  for (const id in W.ov) {
    if (!(W.ov[id] > 0)) continue;
    W.ov[id] -= dt;
    if (W.ov[id] <= 0) { W.ov[id] = 0; Fac.fxCache = {}; burnOne(id); }
  }
}
// 超載結束：燒掉線上一台（有保險絲先燒保險絲，不然隨機）
function burnOne(id) {
  const ok = Fac.machinesOn(id).filter(o => !o.c.b);
  if (!ok.length) return;
  const fuses = ok.filter(o => o.c.m === 'fuse'), o = fuses.length ? pick(fuses) : pick(ok);
  o.c.b = true;
  const l = Fac.lines[id], shared = (Fac.cellLines[o.i] || []).filter(x => x !== id).map(x => Fac.lines[x].slot).filter(s => s !== l.slot);
  emitFx({ k: 'burn', s: l.slot, key: l.key, m: o.c.m, shared: [...new Set(shared)] });
  Fac.changed();
}

// ---------- 工廠的操作（房主算；隊友送 fop 過來） ----------
// op = { k: 'place', i, n（倉庫第幾個） } | { k: 'take', i } | { k: 'belt', i } | { k: 'pick', n } | { k: 'buy', n } | { k: 'fuse' } | { k: 'repair', i } | { k: 'ready', v }
const FAC_OPS = {
  place(slot, op) {
    const c = Fac.cells[op.i], it = Fac.inv[op.n];
    if (!it || op.i == null || op.i < 0 || op.i >= Fac.cells.length || (c && (c.m || c.belt != null))) return false;
    Fac.cells[op.i] = { m: it.m, b: it.b };
    Fac.inv.splice(op.n, 1);
    return true;
  },
  take(slot, op) {
    const c = Fac.cells[op.i];
    if (!c || !c.m) return false;
    Fac.inv.push({ m: c.m, b: c.b }); Fac.cells[op.i] = null;
    return true;
  },
  belt(slot, op) {
    const c = Fac.cells[op.i];
    if (op.i == null || op.i < 0 || op.i >= Fac.cells.length || (c && c.m)) return false;
    const d = c ? c.belt : -1;
    Fac.cells[op.i] = d >= 3 ? null : { belt: d + 1 };
    return true;
  },
  pick(slot, op) {
    const L = Fac.picks[slot];
    if (!L || !L[op.n]) return false;
    Fac.inv.push({ m: L[op.n], b: false }); Fac.picks[slot] = null;
    return true;
  },
  buy(slot, op) {
    const m = Fac.shop[op.n];
    if (!m || Fac.parts < MACHINES[m].cost) return false;
    Fac.parts -= MACHINES[m].cost; Fac.inv.push({ m, b: false }); Fac.shop[op.n] = null;
    return true;
  },
  fuse() {
    if (Fac.parts < FC.fuseCost) return false;
    Fac.parts -= FC.fuseCost; Fac.inv.push({ m: 'fuse', b: false });
    return true;
  },
  repair(slot, op) {
    const it = op.i != null ? Fac.cells[op.i] : Fac.inv[op.n];
    if (!it || !it.m || !it.b) return false;
    const cost = repairCost(it.m);
    if (Fac.parts < cost) return false;
    Fac.parts -= cost; it.b = false;
    return true;
  },
  ready(slot, op) { Fac.ready[slot] = !!op.v; return true; },
};
const repairCost = m => (m === 'fuse' ? FC.repair.fuse : FC.repair.machine);
function facOp(slot, op) {
  if (W.mode !== 'factory' || !op || !FAC_OPS[op.k]) return;
  if (op.k !== 'ready') Fac.ready = {};   // 有人改了工廠，大家要重新按準備
  if (FAC_OPS[op.k](slot, op)) Fac.changed();
  const here = W.players.filter(p => !p.gone);
  if (here.length && here.every(p => Fac.ready[p.slot])) leaveFactory();
}

// ---------- 進出工廠（房主算） ----------
function enterFactory() {
  W.mode = 'factory';
  W.eb = []; W.lobs = []; W.tele = [];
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

// 電腦玩家用：拿第一個獎勵、有錢就買、把倉庫的機器放到自己的線上、按準備
function facAuto(slot) {
  if (Fac.picks[slot]) FAC_OPS.pick(slot, { n: 0 });
  if (Fac.parts >= FC.fuseCost + 6) { const n = Fac.shop.findIndex(m => m && MACHINES[m].cost <= Fac.parts); if (n >= 0) FAC_OPS.buy(slot, { n }); }
  for (let i = 0; i < Fac.cells.length; i++) { const c = Fac.cells[i]; if (c && c.b && Fac.parts >= repairCost(c.m)) FAC_OPS.repair(slot, { i }); }
  const mine = LINE_KEYS.map(k => lineId(slot, k));
  while (Fac.inv.length) {
    const id = mine[Math.floor(Math.random() * mine.length)], free = Fac.lines[id].cells.filter(i => !Fac.cells[i]);
    if (!free.length) break;
    FAC_OPS.place(slot, { i: pick(free), n: 0 }); Fac.recalc();
  }
  Fac.recalc();
}
