// DECKSTRIKE · unite_fx.js：爆殼（雙人合體收尾，畫面規範「爆殼」）：第一個人把倒下的王的殼打裂（裂縫透出他的顏色＋圓印倒數），第二個人打在裂縫上，整塊殼爆開
//   事件 mark { id 王, slot 誰, t 還剩幾秒 }、unite { id, x, y 王在哪, a, b 先後兩人, v }（sim.js finUnite）；裂縫固定在每隻王最看得清楚的那一塊，不看打中哪裡
'use strict';
const mixHex = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
const UNITE_AT = { worm: 0.42, mother: [-46, -34], king: [3, -24], queen: [-30, -12], golem: [0, -30], priest: [-10, -16] };   // 裂在哪：巨蟲＝從土裡數起第幾成的那一節；蟲母、墓王、蛛后＝離中心幾格（朝右、倒下時）
const UNITE_FIT = { king: { z: 0.7, top: -33 } };   // 裂縫縮多小、離腳幾格以上不畫（墓王：只裂在胸甲和腰，臉要看得到）
const UNITE_SHELL = { worm: [['#d8c8a4', '#a48c68', '#5f4a34'], ['#d8c8a4', '#a48c68', '#5f4a34'], ['#c08a68', '#86543c', '#4a2a20']], mother: [['#e0d4b4', '#b4a488', '#74644e'], ['#d08c80', '#a8645c', '#643834'], ['#94484a', '#5e2428', '#381418']], queen: [['#cfc3a6', '#565c78', '#343950'], ['#cfc3a6', '#62506e', '#3a2c44'], ['#b8a68c', '#40303e', '#201820']] };   // 碎殼的顏色：三段血各一組（亮、本色、暗）
UNITE_SHELL.priest = [['#cfc8b4', '#948c7c', '#5a5448'], ['#bfb8a6', '#847c6e', '#4e483e'], ['#aaa290', '#746c60', '#443e36']];
UNITE_SHELL.golem = [['#c4bdac', '#8b8475', '#4a433a'], ['#b8ac9c', '#7a7164', '#3f362f'], ['#a89a88', '#665c50', '#3a2a20']];
UNITE_SHELL.king = ['#8f929e', '#5a5c66', '#33353d'].reduce((o, c) => o.map(q => [...q, c]), [[], [], []]);   // 墓王：跪著的胸甲，鐵的顏色
// 墓王的破洞：空的胸腔，看得到脊椎和肋骨（i、j 離洞中心幾格）
const ribHole = (i, j) => { const a = Math.abs(i), q = mod(j - Math.round(a * a / 22) + 1, 5); return a < 2 ? (q === 3 ? '#6f6352' : '#b8a88f') : q < 2 && a < 10 ? (q ? '#6f6352' : a > 6 ? '#9c8d76' : '#cdbd9a') : '#1a1a24'; };
const UniteFx = {
  mk: null, u: null, hole: null, P: null, was: null, R: 20,   // was：上次看到的王 { kind, ph }（爆殼打死王，隊友電腦收到事件時王已經不在了）
  reset() { this.mk = this.u = this.hole = this.P = this.was = null; },
  add(ev) {
    if (ev.k === 'mark') this.mk = { ...ev, max: Math.max(ev.t, 0.1), max0: CFG.DAZE.down, age: 0 };
    if (ev.k === 'unite') {
      const b = W.boss && W.boss.id === ev.id ? W.boss : null, G = 1 / CFG.VIEW.worldPx, w = b ? { kind: b.kind, ph: clamp(b.phase, 1, 3) } : this.was; this.mk = null; if (!w) return;
      const P = (b ? this.spot0(b) : this.P) || [ev.x, ev.y - 40 * G, 1, ev.x, ev.y];
      this.u = { ...ev, t: 0, P, gy: P[4], kind: w.kind, ph: w.ph }; this.hole = { id: ev.id, a: ev.a, b: ev.b, t: 0 }; Fx.shake = Math.max(Fx.shake, 12);
    }
  },
  cracked(b) { return !!(this.mk && this.mk.id === b.id || this.hole && this.hole.id === b.id); },   // 殼上有裂縫或破口
  update(dt) { if (W.boss) this.was = { kind: W.boss.kind, ph: clamp(W.boss.phase, 1, 3) }; const m = this.mk; if (m) { m.t -= dt; m.age += dt; const b = W.boss; if (m.t <= 0 || !b || b.hp <= 0 || !(b.stun > 0)) this.mk = null; } if (this.u && (this.u.t += dt) > 1.5) this.u = null; if (this.hole && ((this.hole.t += dt), !W.boss || !(W.boss.stun > 0))) this.hole = null; },
  // 爆殼時，同一下的收尾數字從第一格就是一般爆擊的大小（24 格）、不跳大（每次畫數字之前叫；後面幾段加進來也一樣），最大的只有爆殼的數字
  shrink() { const u = this.u; if (!u || u.t >= 0.6) return; const near = n => typeof n.v !== 'string' && Math.hypot(n.x - u.x, n.y - u.y) < 160;
    Fx.nums = Fx.nums.filter(n => { const age = n.max - n.life; return !near(n) || n.uni || age < u.t - 0.001 || (n.fin && age < u.t + 0.02); });   // 爆開那一刻只留這一下的收尾數字，之前的（前一個收尾的也是）都收掉；之後新打的照跳
    for (const n of Fx.nums) if (near(n) && (n.fin || n.uni)) { Object.assign(n, { uni: 1, mate: false, fin: 0, pop: 0, big: 0, cr: 1, fl: 0, tri: null, top: null, lay: null }); n.life = Math.min(n.life, n.max - NUM_ANIM.pop); } },
  // 印、數字放哪：王的上面；上面放不下（會碰到王的血條）就放旁邊，離開頭的那一側；那一側會碰到左上角（自己的血條框、狀態圖示、隊友列）或小地圖就換另一側，兩側都碰到才往下移
  //   up 離身體中心幾格、dx 往旁邊幾格、side 放旁邊時離多遠；box＝[左右半寬, 往上, 往下] 佔幾格；o.side 記住放哪一側（鏡頭在動也不會跳來跳去）
  spot(o, id, x, y, up, side, dx, box) {
    const G = 1 / CFG.VIEW.worldPx, T = CFG.VIEW.tilt, H = GapFx.head.get(id) || [x, y], s = o.side || -Math.sign(H[0] - x || 1), K = R.Z * G, at = (X, Y) => { const c = R.toScreen(X, Y); return [c.x - box[0] * K, c.y - box[1] * K, c.x + box[0] * K, c.y + box[2] * K]; };
    const SX = safeX(), SY = safeY(), mates = W.players.length - 1, map = MINI.size + 12, bar = topBarW(R.w, 680, 0.55), hud = [[SX, SY, SX + 320, SY + MY_PANEL_H], [SX, SY, SX + HudL.w, SY + MY_PANEL_H + 8 + STATUS_S + 12 + mates * 36], [(R.w - bar) / 2, SY, (R.w + bar) / 2, SY + 62], [R.w - SX - map, SY, R.w - SX, SY + map]], free = b => b[0] > 8 && b[1] > 8 && b[2] < R.w - 8 && !hud.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
    const top = [x + s * dx * G, y - up * G / T], b0 = at(...top); if (!o.side && b0[1] > SY + 62 && free(b0)) return top;
    const Y = y - (side < 150 ? 84 : 22) * G / T, put = (k, d = 0) => [x + k * side * G, Y + d];
    for (const k of [s, -s]) if (free(at(...put(k)))) { o.side = k; return put(k); }
    for (let d = 8; d < 500; d += 8) for (const k of [s, -s]) if (free(at(...put(k, d)))) { o.side = k; return put(k, d); }
    return put(s);
  },
  at(b) { const v = viewPos(b); return this.spot(this.mk, b.id, v.x, v.y, 150, 124, 30, [46, 28, 28]); },
  half(ctx, x, y, side, p, G) {   // 半個印：那個人的顏色＋他的頭
    const R = this.R; ctx.fillStyle = mixHex(p.color, '#fff6e6', 0.45); for (let j = -R; j <= R; j++) { const w = Math.floor(Math.sqrt(R * R - j * j)); ctx.fillRect(x + (side < 0 ? -w : 1) * G, y + j * G, w * G, G); }
    ctx.save(); ctx.beginPath(); for (let j = -R; j <= R; j++) { const w = Math.floor(Math.sqrt(R * R - j * j)); ctx.rect(x + (side < 0 ? -w : 1) * G, y + j * G, w * G, G); } ctx.clip(); drawHero(ctx, { ...p, bare: 1, vx: 0, vy: 0, aim: side < 0 ? 0 : Math.PI }, x + side * 10 * G, y + 28 * G, false, null); ctx.restore();
    ctx.fillStyle = p.color; for (let j = -R; j <= R; j++) { const w = Math.floor(Math.sqrt(R * R - j * j)), n = Math.max(2, w - Math.floor(Math.sqrt(Math.max(0, R * R - (Math.abs(j) + 1) ** 2)))); ctx.fillRect(x + (side < 0 ? -w : w - n + 1) * G, y + j * G, n * G, G); }
  },
  disc(ctx, x, y, r, c, G) { ctx.fillStyle = c; for (let j = -r; j <= r; j++) { const w = Math.floor(Math.sqrt(r * r - j * j)); ctx.fillRect(x - w * G, y + j * G, (2 * w + 1) * G, G); } },
  mark(ctx) {
    const m = this.mk, b = W.boss, p = m && playerBySlot(m.slot); if (!m || !b || !p) return; const G = 1 / CFG.VIEW.worldPx, [X, Y] = this.at(b), R = this.R, k = clamp(m.t / m.max0, 0, 1), hot = m.t < 0.8, on = Math.floor(m.age * (hot ? 10 : 4)) % 2, s = popScale(m.age, 1.4);
    ctx.save(); upright(ctx, X, Y); ctx.translate(X, Y); ctx.scale(s, s); this.disc(ctx, 0, 0, R + 7, INK, G); this.disc(ctx, 0, 0, R + 1, '#16100c', G);
    this.half(ctx, 0, 0, -1, p, G);
    for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (i + 0.5) / 9 * Math.PI; if ((i % 2) === 0) { ctx.fillStyle = on ? '#f3e6cc' : '#7a6a58'; for (let q = -0.1; q <= 0.1; q += 0.05) ctx.fillRect(Math.round(Math.cos(a + q) * (R - 1)) * G, Math.round(Math.sin(a + q) * (R - 1)) * G, 2 * G, 2 * G); } }   // 空的那半：虛線一亮一暗
    ctx.fillStyle = on ? '#f3e6cc' : '#9c8d76'; ctx.fillRect(7 * G, -1 * G, 9 * G, 3 * G); ctx.fillRect(10 * G, -4 * G, 3 * G, 9 * G);
    ctx.fillStyle = INK; ctx.fillRect(-G, -R * G, 2 * G, 2 * R * G);
    pxFx(ctx, 0, 0, (R + 6) * G, (R + 6) * G, hot ? 'danger' : 'steel', (dx, dy) => (mod(Math.atan2(dy, dx) + Math.PI / 2, TAU) / TAU < k ? (hot && !on ? 0.72 : 1) : 0.12), { up: 1, r0: (R + 3) * G, r1: (R + 6) * G, k: null });
    const me = Net.mySlot === m.slot, t = me ? '換隊友收尾' : '換你收尾'; ctx.font = `900 ${14 * G}px ${GAME_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = 4 * G; ctx.strokeStyle = INK; ctx.strokeText(t, 0, (R + 17) * G); ctx.fillStyle = me ? '#cbbeb3' : '#f3e6cc'; ctx.fillText(t, 0, (R + 17) * G); ctx.restore(); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  },
  // ---- 殼上的裂縫、破口：畫在王那張小圖上（drawOutlined 的 g，source-atop：只畫在身體上，前面的人照樣擋得住） ----
  CRACK: [[[-20, -21], [-11, -12], [-14, -5], [-3, 0], [2, 8], [10, 11], [13, 20], [20, 25]], [[-11, -12], [-1, -16], [5, -25]], [[-3, 0], [-13, 7], [-17, 16]], [[2, 8], [13, 3], [23, -3]]],   // 主要那條、三條分岔（格）
  // 裂在哪：巨蟲＝身體中段那一節、蟲母＝背後的卵袋（upright 過的座標）
  spot0(b) {
    const G = 1 / CFG.VIEW.worldPx, v = viewPos(b), L = Worm.spots; let p, f;
    if (b.kind === 'worm') { const q = L[Math.min(L.length - 1, Math.round(L.length * UNITE_AT.worm))]; if (!q) return this.P; p = [q[0][0], q[0][1] - q[1] * G]; f = Math.cos(Worm.a) < 0 ? -1 : 1; }
    else { f = Math.cos(b.a) < 0 ? -1 : 1; p = [v.x + f * UNITE_AT[b.kind][0] * G, v.y + UNITE_AT[b.kind][1] * G]; }
    return (this.P = [Math.round(p[0] / G) * G, Math.round(p[1] / G) * G, f, v.x, v.y]);
  },
  line(ctx, P, L, k, sc, w, col, G) {   // 一條折線：從頭畫到 k 成，越後面越細
    let n = 0; const all = L.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - L[i][0], q[1] - L[i][1]), 0); ctx.fillStyle = col;
    for (let i = 1; i < L.length; i++) { const [a, b] = [L[i - 1], L[i]], d = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let q = 0; q < d; q++, n++) { const u = n / all; if (u > k) return; const e = Math.max(1, Math.round(w * Math.min(1, 2.4 * Math.min(u + 0.1, 1.08 - u)) * sc)), x = Math.round((a[0] + (b[0] - a[0]) * q / d) * P[2] - e / 2), y = Math.round(a[1] + (b[1] - a[1]) * q / d - e / 2); ctx.fillRect(P[0] + x * G, P[1] + y * G, e * G, e * G); } }
  },
  shell(ctx, b) {
    const m = this.mk && this.mk.id === b.id ? this.mk : null, h = this.hole && this.hole.id === b.id ? this.hole : null; if (!m && !h || !(b.stun > 0)) return;
    const P = this.spot0(b), G = 1 / CFG.VIEW.worldPx, sc = clamp((b.stun - 0.08) / 0.42, 0, 1); if (!P || sc <= 0) return; const Z = UNITE_FIT[b.kind], z = Z ? Z.z : 1, CR = Z ? this.CRACK.map(L => L.map(q => q.map(v => v * z))) : this.CRACK; ctx.save(); if (Z) { ctx.beginPath(); ctx.rect(P[3] - 200, P[4] + Z.top * G, 400, 200); ctx.clip(); } ctx.globalCompositeOperation = 'source-atop'; ctx.globalAlpha = 1;
    if (m) {
      const p = playerBySlot(m.slot), k = clamp(m.age / 0.14, 0, 1), on = Math.floor(m.age * 6) % 2;
      for (const [w, c] of [[10, INK], [7, p.color], [2.4, on ? '#ffffff' : mixHex(p.color, '#ffffff', 0.5)]]) CR.forEach((L, i) => this.line(ctx, P, L, k, sc, (i ? w * 0.7 : w) * z, c, G));
    } else {
      const A = playerBySlot(h.a), B = playerBySlot(h.b), g = clamp(1 - h.t / 0.7, 0, 1); CR.forEach((L, i) => this.line(ctx, P, L, 1, sc, i ? 3 : 4, INK, G));
      const RIM = Z ? '#7c7e8a' : '#6a543c', R = a => (15 + 5 * hash2(Math.round((a + 7) * 2.6), 3, 11)) * sc * z, blob = (add, col) => { for (let j = -24; j <= 24; j++) for (let i = -26; i <= 26; i++) { const d = Math.hypot(i / 1.15, j), a = Math.atan2(j, i); if (d < R(a) + add) { ctx.fillStyle = typeof col === 'string' ? col : col(i, j, d, a); ctx.fillRect(P[0] + i * G, P[1] + j * G, G, G); } } };
      blob(4, INK); blob(2.6, i => (g > 0 ? mixHex(i * P[2] < 0 === P[2] > 0 ? A.color : B.color, RIM, 1 - g * 0.9) : RIM)); if (Z) { blob(0, '#0e0e14'); blob(-1, ribHole); } else { blob(0, '#1c090b'); blob(-3, (i, j) => (q => (q > 0.62 ? '#8a3434' : q > 0.4 ? '#5e1e22' : '#3c1216'))(noise2(i / 5 + 40, j / 4 + 40, 5) + j / 60)); }
    }
    ctx.restore();
  },
  // 碎殼：幾種小片，黑邊、上亮下暗，剛飛出來時一邊還亮著那個人的顏色
  BITS: [['.XXX..', 'XXXXX.', 'XXXXXX', '.XXXXX', '..XX..'], ['XXXX', '.XXXX', '.XXX.', '..X..'], ['..XX', '.XXX', 'XXXX', 'XXX.'], ['XXX', 'XXX', '.X.']],
  bits(ctx, u, A, B, G) {
    const P = u.P, gy = u.gy; for (let i = 0; i < 18; i++) {
      const s = i % 2 ? 1 : -1, h = q => hash2(i, q, 7), T0 = 0.42 + 0.2 * h(1), t = Math.min(u.t, T0), z = Math.min(1, u.t / T0), out = s * (34 + 120 * h(2)), H = 40 + 60 * h(3), y1 = gy + (h(4) * 46 - 14) * G, x = P[0] + out * z * G, y = P[1] + (y1 - P[1]) * z * z - 4 * H * z * (1 - z) * G, al = clamp((1.15 - u.t) / 0.25, 0, 1); if (al <= 0) continue;
      const M = this.BITS[i % 4], r = z < 1 ? Math.floor(t * (9 + 6 * h(5))) % 4 : i % 4, w = i < 7 ? 2 : 1.4, C = UNITE_SHELL[u.kind][u.ph - 1], n = M.length, cells = []; M.forEach((row, j) => [...row].forEach((q, k) => { if (q === 'X') { let a = k - row.length / 2, b = j - n / 2; for (let e = 0; e < r; e++) [a, b] = [-b, a]; cells.push([a, b]); } }));
      ctx.globalAlpha = al; ctx.fillStyle = INK; for (const [a, b] of cells) ctx.fillRect(x + (a * w - 1) * G, y + (b * w - 1) * G, (w + 2) * G, (w + 2) * G);
      const lo = Math.min(...cells.map(c => c[1])), hi = Math.max(...cells.map(c => c[1])), lit = u.t < 0.34; for (const [a, b] of cells) { ctx.fillStyle = b < lo + 1 ? (lit ? (s < 0 ? A : B).color : C[0]) : b > hi - 1 ? C[2] : C[1]; ctx.fillRect(x + a * w * G, y + b * w * G, w * G, w * G); }
    } ctx.globalAlpha = 1;
  },
  dark(ctx) { const u = this.u; if (!u || u.t > 0.5) return; const a = u.t < 0.2 ? 1 : 1 - (u.t - 0.2) / 0.3; ctx.fillStyle = `rgba(6,4,3,${0.6 * a})`; ctx.fillRect(u.x - 1400, u.y - 1400, 2800, 2800); },
  draw(ctx, ground) {
    const u = this.u, G = 1 / CFG.VIEW.worldPx; if (!u) return; const A = playerBySlot(u.a), B = playerBySlot(u.b), t = u.t; if (!A || !B) return;
    if (ground) {   // 全部畫在王和人的下面：不蓋住任何人
      this.dark(ctx);
      if (t < 0.75) pxSplit(ctx, u.x, u.y, 170 * G, t / 0.75, 'heavy', 12, { k: 'uns' });
      for (const [i, w] of [[0, 8]]) { const q = (t - i) / 0.5; if (q > 0 && q < 1) for (const [s, p] of [[Math.PI, A], [0, B]]) pxFront(ctx, u.x, u.y, (60 + 190 * (1 - (1 - q) ** 2.4)) * G, s, Math.PI / 2, w, p.color, 1 - q * q, { k: 'unr' + i + s }); }
      return;
    }
    const [x, y] = u.P; ctx.save(); upright(ctx, u.P[3], u.P[4]);
    // 光從裂縫往外噴：左邊第一個人的、右邊第二個人的
    const f = clamp(1 - t / 0.3, 0, 1); if (f > 0) [[-168, 92, 8], [-144, 128, 11], [-120, 150, 13], [-100, 112, 8], [-80, 118, 8], [-58, 150, 13], [-34, 126, 11], [-10, 92, 8]].forEach(([a, L, w], i) => pxStreak(ctx, x, y, a / 180 * Math.PI, 10 * G, L * (0.45 + 0.55 * Math.min(1, t / 0.08)) * G, w * G, (i < 4 ? A : B).color, f, { up: 1, k: 'unl' + i }));
    if (t < 0.12) { const n = Math.round(46 * (1 - t / 0.16)); for (const [c, m] of [['#0a0705', 4], ['#fff6e6', 2]]) { ctx.fillStyle = c; for (let i = -n; i <= n; i++) { const w = Math.round(m * 2.2 * (1 - Math.abs(i) / n) ** 1.6) + (m > 2 ? 1 : 0); ctx.fillRect(x - w * G, y + i * G, (2 * w + 1) * G, G); ctx.fillRect(x + i * 1.5 * G, y - w * G, 2 * G, (2 * w + 1) * G); } } }
    this.bits(ctx, u, A, B, G); ctx.restore();
  },
  num(ctx) {   // 「爆殼」＋數字：王的上面；白字黑邊，外圈左半第一個人的顏色、右半第二個人的
    const u = this.u; if (!u) return; const A = playerBySlot(u.a), B = playerBySlot(u.b), G = 1 / CFG.VIEW.worldPx, t = u.t; if (!A || !B) return; const h = 62 * G, s = 1 + 0.3 * Math.max(0, 1 - t / 0.16)   /* 第一格就是最大的，再縮回來 */, al = t < 1.05 ? 1 : 1 - (t - 1.05) / 0.35; if (al <= 0) return; if (!u.at) u.at = this.spot(u, u.id, u.x, u.y, 160, 190, 0, [Math.max(30, 18 * String(u.v).length) + 14, 68, 46]); const x = u.at[0], y = u.at[1] - 16 * clamp(t, 0, 1) * G;
    ctx.save(); ctx.globalAlpha = al; upright(ctx, x, y); ctx.translate(x, y); ctx.scale(s, s); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.font = `900 ${h}px ${GAME_FONT}`;
    const g = ctx.createLinearGradient(-1, 0, 1, 0); for (const [o, c] of [[0, A.color], [0.5, A.color], [0.5, B.color], [1, B.color]]) g.addColorStop(o, c); ctx.lineWidth = h / 4 + 8 * G; ctx.strokeStyle = g; ctx.strokeText(u.v, 0, 0); ctx.lineWidth = h / 4; ctx.strokeStyle = '#0a0705'; ctx.strokeText(u.v, 0, 0); ctx.fillStyle = '#ffffff'; ctx.fillText(u.v, 0, 0);
    ctx.font = `900 ${25 * G}px ${SERIF_FONT}`; for (const [c, X, q] of [['爆', -14, A], ['殼', 14, B]]) { ctx.lineWidth = 6 * G; ctx.strokeStyle = '#0a0705'; ctx.strokeText(c, X * G, -49 * G); ctx.fillStyle = q.color; ctx.fillText(c, X * G, -49 * G); }
    ctx.restore(); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  },
};
