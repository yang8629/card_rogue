// DECKSTRIKE · boss_den.js：王房照王佈置（畫面規範「王房照王佈置」；只管畫）。makeGround 畫完那張地面後叫 paint（畫一次存著），每幀 drawRoomGround 叫 live（火、小蜘蛛、卵在動、掉土）
//   全部是佈置：畫在牆上、牆腳、靠牆的地上，不擋路、不會痛。k＝多裡面：走道 0.05～0.2、房間南邊 0.22、北牆兩端 0.64、北牆中間 1
//   左右兩面牆由南到北分四段（DenArt.sides 的 st 0～3），每段比前一段密、大；站著的東西一律站在牆邊線裡面的地上，不畫在外面的黑色裡
//   單位：畫面的格（1 格＝圖上 1 點），x＝世界 ×0.8、y＝世界 ×0.6
'use strict';
const DEN_C = { silk: ['#2d2925', '#443e38', '#625a50'], slime: ['#23281a', '#343d22', '#4c5930', '#6f7d46'], track: ['#27201a', '#221b16', '#372f27'], egg: '#7d7757', vein: '#54404f', dirt: '#5e472f', hole: '#080605', stone: '#585c67', king: '#33405a' };
const DenArt = {
  get kind() { return Run.boss; }, memo: new WeakMap(),   // kind：這層是哪隻王
  // 一間王房：北牆腳、兩側、南邊、牆角的位置，和每個位置的 k
  plan(room) {
    if (this.memo.has(room)) return this.memo.get(room);
    const o = roomOrg(room), d = Object.keys(room.doors)[0], dp = doorAt(d), core = { x: o.x + A.w / 2, y: o.y + 40 }, T = terrain(), op = (i, j) => tileOpen(i, j);
    const H = A.h * 0.6, HW = A.w * 0.4, inR = (x, y) => x > o.x - 1 && x < o.x + A.w + 1 && y > o.y - 1 && y < o.y + A.h + 1, K = (px, py) => { const x = px / 0.8, y = py / 0.6; if (!inR(x, y)) return clamp(0.21 - 0.16 * Math.hypot(x - o.x - dp.x, y - o.y - dp.y) / (RN.hall + 80), 0.05, 0.21); const v = clamp(1 - (y - core.y) / (A.h - 80), 0, 1), u = clamp(1 - Math.abs(x - core.x) / 760, 0, 1); return 0.22 + 0.42 * v + 0.36 * u * v * v; }, P = { N: [], W: [], E: [], S: [], C: [], K, core, d, dp, o, room };
    const mine = (i, j) => { const a = i - T.ox, b = j - T.oy; if (a < 0 || b < 0 || a >= T.W || b >= T.H) return false; const p = T.pas[b * T.W + a]; return p >= 0 ? T.ps[p].a === room.id || T.ps[p].b === room.id : i * MT >= o.x && i * MT < o.x + A.w && j * MT >= o.y && j * MT < o.y + A.h; };
    const i0 = Math.floor((o.x - RN.hall) / MT), j0 = Math.floor((o.y - RN.hall) / MT), i1 = Math.ceil((o.x + A.w + RN.hall) / MT), j1 = Math.ceil((o.y + A.h + RN.hall) / MT);
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { if (!op(i, j) || !mine(i, j)) continue; const x = i * 32, y = j * 24, n = !op(i, j - 1), w = !op(i - 1, j), e = !op(i + 1, j), s = !op(i, j + 1), h = q => hash2(i, j, q);
      const add = (L, X, Y, m) => L.push(Object.assign({ x: X, y: Y, k: K(X, Y), h, i, j, cor: !inR(X / 0.8, Y / 0.6) }, m)); if (n) add(P.N, x + 16, y); if (w) add(P.W, x, y + 12); if (e) add(P.E, x + 32, y + 12); if (s) add(P.S, x + 16, y + 24);
      if (n && w) add(P.C, x, y, { c: 0 }); if (n && e) add(P.C, x + 32, y, { c: 1 }); if (s && w) add(P.C, x, y + 24, { c: 2 }); if (s && e) add(P.C, x + 32, y + 24, { c: 3 }); }
    P.foot = (P.N.filter(q => Math.abs(q.x - core.x * 0.8) <= 20).sort((a, b) => a.y - b.y)[0] || { y: core.y * 0.6 }).y; P.cx = Math.round(core.x * 0.8);   // 最裡面那件放這裡
    const F = firesOf(room).map(([x, y]) => [(o.x + x) * 0.8, (o.y + y) * 0.6]); P.N0 = P.N; for (const k of ['N', 'W', 'E', 'S']) P[k] = P[k].filter(q => F.every(([x, y]) => Math.abs(x - q.x) > 38 || Math.abs(y - q.y) > 60));   // 火盆旁邊不放
    P.X = (o.x + A.w / 2) * 0.8; P.top = o.y * 0.6 + 24; P.len = A.h * 0.6 - 48; P.mouth = { x: (o.x + dp.x) * 0.8, y: (o.y + dp.y) * 0.6 };
    this.memo.set(room, P); return P;
  },
  // 左右兩面牆：由南到北四段，gap[st]＝那一段隔幾格放一個。f(q, st, s)：s＝-1 西、1 東，往房間裡是 -s
  sides(P, gap, seed, f) { const L = []; for (const s of [-1, 1]) { const E = (s < 0 ? P.W : P.E).filter(q => !q.cor && Math.abs(q.x - P.X) > 440); let y = P.top + P.len - 10, n = 0; while (y > P.top + 26) { const st = clamp(Math.floor((1 - (y - P.top) / P.len) * 4), 0, 3), q = [...E].sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0]; if (q && Math.abs(q.y - y) < 14) L.push([Object.assign({}, q, { y: y + (hash2(n, seed, s + 3) - 0.5) * 8, n, h: (m => k => hash2(m * 13 + seed * 5, k * 7 + m, s * 31 + 77))(n) }), st, s, n]); y -= gap[st] * (0.85 + 0.3 * hash2(n++, seed, s + 9)); } }
    L.sort((a, b) => a[0].y - b[0].y).forEach(a => f(...a)); },
  // 靠牆的地上零星的小東西：每段 [2, 6, 11, 18] 個，越裡面離牆越遠；門口、火盆旁邊不放
  litter(p, P, f) { for (const s of [-1, 1]) for (let st = 0; st < 4; st++) for (let i = 0; i < [2, 6, 11, 18][st]; i++) { const h = k => hash2(i * 11 + st * 473, k * 17 + i, s * 29 + 71), y = P.top + P.len * (1 - (st + h(1)) / 4), E = (s < 0 ? P.W : P.E).filter(q => !q.cor && Math.abs(q.x - P.X) > 440 && Math.abs(q.y - y) < 13)[0]; if (!E) continue; const x = E.x - s * (8 + h(2) * h(3) * (30 + 34 * st)); if (y > P.top + 6 && denOpen(x, y) && denOpen(x - 6, y - 5) && denOpen(x + 6, y + 5)) f(x, y, st, h, i); } },
  // 走道兩邊、房間南邊那面牆：f(q, dx, dy)，(dx, dy)＝往地板裡面的方向
  rest(P, gap, rate, f) { this.each(P.W.filter(q => q.cor).concat(P.E.filter(q => q.cor), P.S), gap, rate, q => { const w = P.W.includes(q), e = P.E.includes(q); f(q, w ? 1 : e ? -1 : 0, w || e ? 0 : -1); }); },
  // 每隔 gap 格放一個、照 k 決定放不放
  each(L, gap, rate, f) { const got = []; for (const q of [...L].sort((a, b) => a.h(91) - b.h(91))) { if (q.h(92) > rate(q.k)) continue; if (got.some(p => Math.abs(p.x - q.x) + Math.abs(p.y - q.y) < gap)) continue; got.push(q); } got.sort((a, b) => a.y - b.y || a.x - b.x).forEach(f); return got; },
  paint(ctx, i0, j0, i1, j1) {
    for (const room of Run.rooms) { if (room.kind !== 'boss' || !DEN[this.kind]) continue; const o = roomOrg(room); if (o.x - RN.hall > i1 * MT || o.x + A.w + RN.hall < i0 * MT || o.y - RN.hall > j1 * MT || o.y + A.h + RN.hall < j0 * MT) continue;
      ctx.save(); ctx.setTransform(1, 0, 0, 1, -i0 * 32, -j0 * 24); ctx.imageSmoothingEnabled = false; DEN[this.kind].paint(new DenPen(ctx), this.plan(room)); ctx.restore(); }
  },
  live(ctx, room) { if (room.kind !== 'boss' || !DEN[this.kind] || !DEN[this.kind].live) return; const P = this.plan(room), o = roomOrg(room); ctx.save(); ctx.translate(-o.x, -o.y); ctx.scale(1 / 0.8, 1 / 0.6); DEN[this.kind].live(ctx, P, W.t); ctx.restore(); },
};
class DenPen {
  constructor(g) { this.g = g; }
  R(x, y, w, h, c) { this.g.fillStyle = c; this.g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
  // 一條 1 格粗的線（sag 往下垂）
  line(x0, y0, x1, y1, c, sag = 0, w = 1) { const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0) + Math.abs(sag)))); this.g.fillStyle = c; let X0 = 1e9, Y0; for (let i = 0; i <= n; i++) { const u = i / n, X = Math.round(lerp(x0, x1, u)), Y = Math.round(lerp(y0, y1, u) + 4 * u * (1 - u) * sag); if (X !== X0 || Y !== Y0) this.g.fillRect(X, Y, w, w); X0 = X; Y0 = Y; } }
  // 貼一張圖：腳底中間在 (x, y)
  put(s, x, y, flip) { const g = this.g; g.save(); g.translate(Math.round(x), Math.round(y)); g.scale(flip ? -1 : 1, 1); g.drawImage(s.cv, -s.ax, -s.ay); g.restore(); }
  ball(x, y, r, c, hi) { for (let j = -r; j <= r; j++) { const q = Math.round(Math.sqrt((r + 0.3) ** 2 - j * j)); this.R(x - q - 1, y + j, q * 2 + 2, 1, '#120c0a'); } this.R(x - r + 1, y - r - 1, r * 2 - 2, 1, '#120c0a'); this.R(x - r + 1, y + r + 1, r * 2 - 2, 1, '#120c0a'); for (let j = -r; j <= r; j++) { const q = Math.round(Math.sqrt((r + 0.3) ** 2 - j * j)); this.R(x - q, y + j, q * 2, 1, j < -r * 0.3 ? hi : c); } }
  bone(x, y, h) { const n = 4 + Math.floor(h(6) * 4); this.R(x - 2, y - 2, n + 4, 5, '#120c0a'); this.R(x - 1, y - 1, 2, 3, '#80745f'); this.R(x + n - 1, y - 1, 2, 3, '#80745f'); this.R(x, y, n, 1, '#94866e'); }
  // 一張舊蜘蛛網：從 (x, y) 往 a0～a1 張開。舊的＝灰褐、破、只掛在牆上（戰鬥的網是骨白、整圈、在地板上）
  web(x, y, r, a0, a1, seed, ky = 0.8, lit = 1) {
    const C = DEN_C.silk, full = a1 - a0 > 6, n = Math.max(3, Math.round((a1 - a0) / (full ? 0.72 : 0.42))), P = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * (i + (i && i < n && !full ? (hash2(i, seed, 1) - 0.5) * 0.4 : 0)) / n; P.push([Math.cos(a), Math.sin(a) * ky, r * (0.8 + 0.28 * hash2(full && i === n ? 0 : i, seed, 2))]); }
    const at = (i, f) => [x + P[i][0] * P[i][2] * f, y + P[i][1] * P[i][2] * f], m = Math.max(3, Math.round(r / 9));
    for (let k = m; k >= 1; k--) for (let i = 0; i < n; i++) { if (hash2(i * 9 + k, seed, 3) < 0.14) continue; const f = (k / m) ** 0.85 * 0.94, [ax, ay] = at(i, f), [bx, by] = at(i + 1, f), mx = (ax + bx) / 2, my = (ay + by) / 2, q = 0.16, qx = lerp(mx, x, q), qy = lerp(my, y, q); this.line(ax, ay, qx, qy, C[lit]); this.line(qx, qy, bx, by, C[lit]); }
    for (let i = 0; i <= (full ? n - 1 : n); i++) { const [ex, ey] = at(i, 1); this.line(x, y, ex, ey, C[Math.min(2, lit + 1)]); }
  }
}
const denOpen = (x, y) => tileOpen(Math.floor(x / 32), Math.floor(y / 24));   // 格子座標（畫面的格）是不是地板
const denSpr = (k, w, h, f, opt) => spriteOf('den|' + k + '|' + (Run.floor || 0), Math.max(w, h) / 1.5, g => { const q = new Pix(w, h, 24), pen = obsPen(g, objLook()); f(q, pen, g, objLook()); q.to(g); }, opt);
// 一塊不規則的地面（貼地、沒有黑邊）：f(d) 回傳顏色，d＝離中心幾成
const denBlob = (p, x, y, rx, ry, seed, f, open) => { for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) { const a = Math.atan2(j / ry, i / rx), d = Math.hypot(i / rx, j / ry) / (0.76 + 0.24 * noise2(Math.cos(a) * 2.2 + 9, Math.sin(a) * 2.2 + 9, seed)); if (d < 1 && (!open || denOpen(x + i, y + j))) { const c = f(d, i, j); if (c) p.R(x + i, y + j, 1, 1, c); } } };
const denCrack = (p, x, y, a, len, w, seed, L) => { let ang = a; const n = Math.ceil(len / 7); for (let i = 0; i < n; i++) { ang = a + (hash2(i, seed, 1) - 0.5) * 1.9; const nx = x + Math.cos(ang) * 7, ny = y + Math.sin(ang) * 5, ww = Math.max(1, Math.round(w * (1 - i / n))); p.line(x, y + ww, nx, ny + ww, L.floorHi); p.line(x, y, nx, ny, '#0e0a08', 0, ww); if (len > 26 && hash2(i, seed, 2) < 0.24) denCrack(p, x, y, a + (hash2(i, seed, 3) < 0.5 ? 1 : -1) * (0.7 + 0.5 * hash2(i, seed, 4)), len * 0.45, Math.max(1, w - 1), seed + i * 17 + 3, L); x = nx; y = ny; } };

const DEN = {
  // ================= 墓穴蛛后：牆角、牆上的舊網、吊著的繭；最裡面整面牆是網，中間一個黑洞 =================
  queen: {
    cocoon: v => denSpr('coc' + v, 34, 70, q => { const [w, h] = [[7, 13], [9, 17], [6, 9]][v % 3], S = tone('#7d776a'), cy = -h - 1; if (v === 1) { q.limb([[5, cy + 2, 1.4], [13, cy + 9, 1.3], [15, cy + 14, 1.1]], tone('#a89a80')); q.px(14, cy + 15, 1, 3, '#a89a80').px(16, cy + 15, 1, 3, '#a89a80'); } if (v === 3) q.limb([[-3, cy - 6, 1.2], [-15, cy - 13, 1]], tone('#7a7470'));
      q.ell(0, cy, w, h, S, { n: 0.12, tex: (x, y) => (Math.abs(mod(y * 2.6 + x * 0.9, 1) - 0.5) < 0.12 ? -0.3 : 0) - 0.08 }); q.ell(0, cy - h * 0.62, w * 0.62, h * 0.3, S, { sep: 0, n: 0.1 }); if (v === 2 || v === 4) { q.ell(0, cy - h * 0.45, w * 0.55, w * 0.5, tone('#a89a80'), { n: 0.08 }); q.px(-2, cy - h * 0.45 - 1, 2, 2, '#15100d').px(1, cy - h * 0.45 - 1, 2, 2, '#15100d'); } }),
    paint(p, P) {
      const C = DEN_C.silk;
      for (const q of P.C) if (q.h(1) < 0.7 + q.k * 0.8) { const r = 14 + 17 * q.k * (0.7 + 0.5 * q.h(2)), [a0, a1] = [[-0.1, 1.67], [1.47, 3.24], [-1.67, 0.1], [3.04, 4.81]][q.c], up = q.c < 2 ? 14 : 0; p.web(q.x + (q.c % 2 ? 1 : -1), q.y - up, r, a0, a1, q.i * 7 + q.j, 0.75); }
      // 左右牆：牆邊線上往外張開的半張網，四段越來越大、越密，絲往房間裡垂一點；第三段開始有繭靠著牆
      const half = (q, s, r, v) => { const m = s[0] < 0 ? Math.PI : s[0] > 0 ? 0 : 1.57; p.web(q.x - s[0] * 3, q.y - s[1] * 3, r, m - 1.5, m + 1.5, q.i * 5 + q.j * 3 + Math.round(q.y), 0.85, v); };
      DenArt.sides(P, [80, 50, 34, 25], 3, (q, st, s) => { half(q, [s, 0], [17, 26, 35, 45][st] * (0.85 + 0.3 * q.h(1)), 1); for (let i = 0; i < st * 2; i++) { const y = q.y + (q.h(i + 20) - 0.5) * 34, l = (6 + 16 * q.h(i + 30)) * (0.5 + st * 0.3); if (denOpen(q.x - s * l, y)) p.line(q.x + s * 2, y - 6, q.x - s * l, y + 6 * q.h(i + 40), C[i % 2]); } });
      DenArt.sides(P, [60, 34, 26, 22], 5, (q, st, s) => { const l = 10 + 9 * st, o = 3 + 4 * st * q.h(4); p.line(q.x + s * 2, q.y - l, q.x + s * o, q.y, C[1]); p.line(q.x + s * o, q.y, q.x + s * 2, q.y + l, C[1]); });
      DenArt.rest(P, 50, k => 0.45 + k, (q, dx, dy) => half(q, [-dx, -dy], 11 + 26 * q.k, 0));
      DenArt.litter(p, P, (x, y, st, h) => { if (h(4) < 0.45) { p.ball(x, y, 2 + Math.round(h(5) * (0.6 + st * 0.6)), '#5c564b', '#7d776a'); } else p.bone(x, y, h); });
      // 北牆：一張一張、越靠近王越大，中間用絲連起來
      const L = DenArt.each(P.N0, 54, k => 0.4 + k, q => { const r = 14 + 40 * q.k ** 1.3; p.web(q.x, q.y - 20 - r * 0.45, r, 0, TAU, q.i * 3 + q.j, 0.8, q.k > 0.5 ? 1 : 0); });
      DenArt.each(P.N0, 20, k => k * 1.2, q => { p.line(q.x - 15 - 8 * q.h(3), q.y - 23, q.x + 16 + 8 * q.h(4), q.y - 24, C[1], 7 + 10 * q.h(5)); if (q.k > 0.5) for (let n = 0; n < 3; n++) { const x = q.x - 14 + 28 * q.h(10 + n), l = 6 + 22 * q.h(13 + n) * q.k; p.line(x, q.y - 26, x, q.y - 26 + l, C[n % 2 + 1]); } });
      // 最裡面：整面牆，中間的洞往裡收
      const X = P.cx, Y = P.foot - 34; for (const [dx, dy, r, s] of [[-188, 6, 40, 1], [182, 4, 42, 2], [-120, -8, 56, 3], [122, -6, 54, 4], [-62, 4, 50, 5], [64, 6, 48, 6]]) p.web(X + dx, Y + dy, r, 0, TAU, s * 31, 0.82, 1);
      p.web(X, Y, 86, 0, TAU, 77, 0.62, 1); denBlob(p, X, Y + 4, 48, 33, 5, (d, i, j) => (d > 0.9 ? (hash2(i, j, 4) < 0.5 ? C[0] : 0) : d > 0.76 ? '#25211e' : d > 0.62 ? '#171311' : DEN_C.hole));
      for (let i = 0; i < 44; i++) { const a = i / 44 * TAU + 0.1 * hash2(i, 3, 3), r0 = 25 + 8 * hash2(i, 3, 1), r1 = 52 + 26 * hash2(i, 3, 2); p.line(X + Math.cos(a) * r0, Y + 5 + Math.sin(a) * r0 * 0.66, X + Math.cos(a) * r1, Y + 4 + Math.sin(a) * r1 * 0.62, C[i % 3], 0); }
      for (const f of [0.82, 1.02, 1.24]) for (let i = 0; i < 22; i++) { const a = i / 22 * TAU, b = (i + 1) / 22 * TAU; if (hash2(i, 9, f * 9) < 0.2) continue; p.line(X + Math.cos(a) * 44 * f, Y + 4 + Math.sin(a) * 29 * f, X + Math.cos(b) * 44 * f, Y + 4 + Math.sin(b) * 29 * f, C[f < 1 ? 2 : 1]); }
      for (let i = 0; i < 34; i++) { const x = X - 230 + i * 14 + 8 * hash2(i, 8, 1), l = 3 + 9 * hash2(i, 8, 2) * (1 - Math.abs(x - X) / 330); p.line(x, P.foot - 10, x + (hash2(i, 8, 3) - 0.5) * 10, P.foot + l, C[i % 2]); }   // 絲垂到牆腳
      // 繭：k 0.35 以上才有，掛在牆前面
      DenArt.sides(P, [60, 74, 58, 40], 11, (q, st, s) => { if (!st || (st < 2 && q.n % 2)) return; const x = q.x - s * 9, y = q.y + 10; if (!denOpen(x, y)) return; p.line(x, y - 22, q.x + s * 10, y - 42 - 4 * st, C[2]); p.line(x, y - 18, q.x + s * 4, y - 34, C[1]); p.R(x - 9, y - 2, 18, 3, 'rgba(0,0,0,.3)'); p.put(this.cocoon(st < 2 ? 2 : Math.floor(q.h(6) * 5)), x, y, s > 0); });
      DenArt.each(P.N.filter(q => Math.abs(q.x - X) > 44 && q.k > 0.4), 44, k => (k - 0.34) * 1.7, q => { const v = Math.floor(q.h(6) * 5), y = q.y - 3 - 9 * q.h(7); p.line(q.x, y - 24, q.x + (q.h(8) - 0.5) * 6, y - 64 - 12 * q.k, C[2]); p.line(q.x + 1, y - 22, q.x + 9, y - 56, C[1]); p.put(this.cocoon(v), q.x, y, q.h(9) < 0.5); });
    },
    // 小蜘蛛在牆上的絲爬上爬下（一格一格，很暗）
    live(ctx, P, t) { const X = P.cx, F = P.foot; for (let i = 0; i < 5; i++) { const x = X + [-150, -84, 44, 108, 176][i], u = 0.5 + 0.5 * Math.sin(t * (0.35 + i * 0.06) + i * 2), y = Math.round(F - 46 + 30 * u), f = Math.floor(t * 6 + i) % 2; ctx.fillStyle = DEN_C.silk[2]; ctx.fillRect(x, F - 72, 1, y - F + 72); ctx.fillStyle = '#120c0a'; ctx.fillRect(x - 2, y - 1, 5, 4); ctx.fillRect(x - 4 + f, y - 2, 9 - 2 * f, 1); ctx.fillRect(x - 4 + (1 - f), y + 2, 7 + 2 * f, 1); ctx.fillStyle = '#8a3038'; ctx.fillRect(x, y + 2, 1, 1); } },
  },
  // ================= 蟲母：蟲卵、黏液、爬過的痕跡；最裡面一大窩卵 =================
  mother: {
    egg(q, x, y, r, v, dead) { const S = tone(DEN_C.egg), vein = cHex(DEN_C.vein); if (dead) { q.ell(x, y - r * 0.7, r, r * 0.75, tone('#6b6650'), { n: 0.2 }); q.ell(x + r * 0.1, y - r * 1.15, r * 0.75, r * 0.4, tone('#2a2320'), { sep: 0 }); for (const a of [-0.8, -0.2, 0.4, 0.9]) q.poly([[x + a * r - 2, y - r * 1.05], [x + a * r + 2, y - r * 1.05], [x + a * r * 1.2, y - r * 1.55]], S, { n: 0.1, sep: 0 }); return; }
      q.ell(x, y - r * 1.05, r, r * 1.15, S, { n: 0.14, paint: (a, b) => { const g = noise2(a * 1.9 + v * 7.3 + 40, b * 1.7 + v * 3.1 + 40, 3); return Math.abs(g - 0.5) < 0.035 && b > -0.55 ? vein : 0; } }); },
    group: v => denSpr('eggs' + v, 40, 46, q => { const E = [[[-9, 0, 5], [7, 1, 6]], [[-12, -2, 6], [11, -1, 5], [0, 2, 8]], [[-16, -3, 7], [14, -4, 8], [-4, -5, 9], [-13, 4, 6], [8, 4, 7]], [[0, 0, 7]], [[-10, 0, 7, 1], [9, 0, 6]]][v]; E.forEach(([x, y, r, d], i) => DEN.mother.egg(q, x, y, r, i + v, d)); }),
    nest: () => denSpr('nest', 200, 118, q => { const E = []; for (let row = 0; row < 6; row++) { const n = 15 - row * 2, w = 168 - row * 25; for (let i = 0; i < n; i++) { const u = n > 1 ? i / (n - 1) * 2 - 1 : 0; E.push([u * w + 10 * (hash2(i, row, 1) - 0.5), (row ? -6 : 7 - 9 * u * u) - row * 13 * (1 - 0.35 * u * u) + 6 * (hash2(i, row, 2) - 0.5), 8 + 5 * hash2(i, row, 3) * (1 - 0.4 * Math.abs(u)) + (row === 5 ? 3 : 0), i + row]); } }
      q.poly([[-184, -4], [-160, -22], [-110, -48], [-55, -78], [0, -90], [55, -78], [110, -48], [160, -22], [184, -4], [150, 3], [96, 7], [30, 9], [-40, 8], [-104, 7], [-156, 2]], tone('#322a2c'), { n: 0.25 }); E.sort((a, b) => a[1] - b[1]).forEach(([x, y, r, v]) => DEN.mother.egg(q, x, y, r, v, hash2(v, Math.round(x), 5) < 0.1));
      const M = tone('#3f4a2a'); for (let i = 0; i < 13; i++) { const x = -165 + i * 27, h = 60 * (1 - (x / 190) ** 2); q.limb([[x, -h - 8, 1.6], [x + 9, -h * 0.55, 1.1], [x + 4 + 8 * hash2(i, 4, 1), -h * 0.2, 1.9]], M, { sep: 0 }); } }),
    drip(p, x, y, n, k, h) { const C = DEN_C.slime; p.R(x - n * 3, y - 25, n * 6, 3, C[1]); p.R(x - n * 3, y - 25, n * 6, 1, C[2]); for (let i = 0; i < n; i++) { const X = x - n * 3 + i * 6 + Math.floor(3 * h(20 + i)), l = 5 + 17 * h(30 + i) * (0.5 + k); p.R(X, y - 23, 3, l, C[1]); p.R(X, y - 23, 1, l, C[2]); p.R(X - 1, y - 24 + l, 4, 3, C[2]); p.R(X, y - 24 + l, 1, 1, C[3]); } },
    paint(p, P) {
      const C = DEN_C.slime, D = DEN_C.track, dp = { x: (P.o.x + P.dp.x) * 0.8, y: (P.o.y + P.dp.y) * 0.6 }, [vx, vy] = DIRS[P.d];
      // 爬過的痕跡：從走道外面一路拖到窩
      for (const s of [0, 1]) { const E = [P.cx + (s ? 120 : -30), P.foot + 6], S = [dp.x + vx * 190 + (vy ? (s ? 18 : -14) : 0), dp.y + vy * 144 + (vx ? (s ? 14 : -10) : 0)], M = [dp.x - vx * 170 + (vy ? (s ? 210 : -60) : 0), dp.y - vy * 150 + (vx ? (s ? 60 : 0) : 0)], at = u => { const a = 1 - u; const sw = 13 * Math.sin(u * 17 + s * 2) * (vy ? 1 : 0.4); return [sw + a * a * a * S[0] + 3 * a * a * u * dp.x + 3 * a * u * u * M[0] + u * u * u * E[0], a * a * a * S[1] + 3 * a * a * u * dp.y + 3 * a * u * u * M[1] + u * u * u * E[1]]; };
        const n = 2200, w = s ? 11 : 19; for (let i = 0; i < n; i++) { const [x, y] = at(i / n), [x1, y1] = at((i + 1) / n), l = Math.hypot(x1 - x, y1 - y) || 1, nx = -(y1 - y) / l, ny = (x1 - x) / l; if (!tileOpen(Math.floor(x / 32), Math.floor(y / 24))) continue; for (let u = -w; u <= w; u++) { const e = Math.abs(u) / w, g = noise2(i / 60, u / 5 + 20, 7 + s); if (e > 0.45 + 0.65 * g || g < 0.2 + 0.5 * Math.max(0, 0.3 - i / n)) continue; const X = Math.round(x + nx * u), Y = Math.round(y + ny * u * 0.75); if (!tileOpen(Math.floor(X / 32), Math.floor(Y / 24))) continue; p.R(X, Y, 1, 1, e > 0.4 + 0.6 * g ? D[2] : noise2(i / 17, u / 9 + 50, 5) > 0.6 ? D[1] : D[0]); } if (hash2(i, s, 9) < 0.05) { const e = hash2(i, s, 10) * 1.6 - 0.8; p.R(x + nx * w * e, y + ny * w * e * 0.75, 2 + (i % 3), 1, C[hash2(i, s, 11) < 0.3 ? 3 : 2]); } } }
      // 左右牆：黏液從牆邊線往房間裡淌，卵靠著牆排，四段越來越多
      const slime = (x, y, rx, ry, sd) => denBlob(p, x, y, Math.round(rx), Math.round(ry), sd, (d, i, j) => (d > 0.78 ? C[0] : noise2(i / 5 + 30, j / 3 + 30, sd) > 0.66 ? C[2] : C[1]), true);
      DenArt.sides(P, [90, 50, 34, 24], 3, (q, st, s) => slime(q.x - s * 4, q.y, [9, 15, 23, 33][st] * (0.8 + 0.4 * q.h(1)), [7, 11, 15, 19][st], q.i + Math.round(q.y)));
      DenArt.litter(p, P, (x, y, st, h, i) => { if (h(4) < 0.5) slime(x, y, 4 + 3 * st * h(5), 3 + st * h(6), i); else { p.ball(x, y, 2 + Math.round(h(5) * 2), '#6b6649', '#8d8764'); } });
      DenArt.sides(P, [104, 52, 33, 24], 11, (q, st, s) => { const g = [[3], [0, 3, 4], [1, 0, 1], [2, 1, 2]][st], x = q.x - s * [9, 14, 18, 21 + 14 * q.h(5)][st], y = q.y + 6; if (denOpen(x, y)) p.put(this.group(g[Math.floor(q.h(6) * g.length)]), x, y, q.h(7) < 0.5); });
      DenArt.rest(P, 42, k => 0.5 + k, (q, dx, dy) => { slime(q.x + dx * 3, q.y + dy * 3, 8 + 18 * q.k, 6 + 10 * q.k, q.i + q.j * 3); if (q.h(5) < 0.25 + q.k) p.put(this.group(q.k < 0.17 ? 3 : q.h(6) < 0.5 ? 3 : 0), q.x + dx * 10, q.y + (dy ? -3 : 5)); });
      DenArt.each(P.N, 34, k => 0.12 + k * 1.1, q => this.drip(p, q.x, q.y, 2 + Math.floor(q.k * 5), q.k, q.h));
      DenArt.each(P.N, 40, k => 0.1 + k, q => { const r = 9 + 18 * q.k; denBlob(p, q.x, q.y + 4, r, 4 + 5 * q.k, q.i, (d, i, j) => (j < -3 ? 0 : d > 0.82 ? C[0] : noise2(i / 5 + 30, j / 2 + 30, q.i) > 0.66 ? C[2] : C[1])); });
      DenArt.each(P.N.concat(P.C.filter(q => q.c < 2)), 38, k => 0.25 + k, q => p.put(this.group(q.k < 0.35 ? [3, 0][Math.floor(q.h(6) * 2)] : q.k < 0.7 ? [0, 1, 4][Math.floor(q.h(6) * 3)] : [1, 2, 2][Math.floor(q.h(6) * 3)]), q.x + (q.c === 0 ? 20 : q.c === 1 ? -20 : 0), q.y + 3, q.h(7) < 0.5));
      denBlob(p, P.cx, P.foot + 9, 208, 19, 3, (d, i, j) => (d > 0.8 ? C[0] : noise2(i / 9 + 60, j / 3 + 30, 4) > 0.64 ? C[2] : C[1])); p.put(this.nest(), P.cx, P.foot + 6);
    },
    // 幾顆大卵裡面有東西在動（亮一下暗一下、位置差 1 格）
    live(ctx, P, t) { for (const [i, [x, y]] of [[-96, -30], [-34, -58], [30, -44], [88, -26], [2, -88]].entries()) { const f = Math.floor(t * 2.4 + i * 1.7) % 6; if (f > 2) continue; const X = P.cx + x + (f === 1 ? 1 : 0), Y = P.foot + 6 + y; ctx.fillStyle = '#54404f'; ctx.fillRect(X - 3, Y - 4, 6, 3); ctx.fillRect(X - 4 + f, Y - 1, 5, 2); ctx.fillStyle = '#2c1f2a'; ctx.fillRect(X - 2, Y - 3, 3, 1); } },
  },
  // ================= 鑽地巨蟲：裂痕、土堆、牆上的洞口；最裡面整面牆塌掉一大塊 =================
  worm: {
    mound: v => denSpr('mound' + v, 44, 34, q => { const S = tone(DEN_C.dirt), [w, h] = [[12, 6], [20, 11], [30, 16]][v]; q.poly([[-w, 3], [-w * 0.72, -h * 0.5], [-w * 0.25, -h], [w * 0.2, -h * 0.92], [w * 0.7, -h * 0.45], [w, 3]], S, { n: 0.4 }); for (let i = 0; i < 4 + v * 3; i++) { const u = hash2(i, v, 1) * 2 - 1, r = 1.6 + 2.2 * hash2(i, v, 2); q.ell(u * w * 0.95, 2 - (1 - Math.abs(u)) * h * hash2(i, v, 3), r + 0.6, r, S, { n: 0.3 }); } q.px(-w * 0.3, -h * 0.6, 3, 2, '#7c8088'); }),
    hole: v => denSpr('hole' + v, 60, 74, (q, pen, g, L) => { const [w, h] = [[13, 11], [20, 17], [29, 24]][v], S = tone(DEN_C.dirt), K = tone(L.rim); q.shape(-w - 6, -h * 2 - 8, w + 6, 2, (X, Y) => { const a = X / w, b = (Y + h) / h, th = Math.atan2(b, a), d = Math.hypot(a, b) / (0.9 + 0.22 * noise2(Math.cos(th) * 3 + 5, Math.sin(th) * 3 + 5, v)); if (d > 1.2) return 0; if (d > 0.98) return S[cIdx(0.55 - b * 0.35 + rough(X, Y, 1) * 0.9)]; const ring = mod(d * 4.5, 1) < 0.2; return cHex(d > 0.8 ? (ring ? '#33271a' : '#241a11') : d > 0.55 ? (ring ? '#1c140d' : '#120c08') : DEN_C.hole); });
      for (let i = 0; i < 6 + v * 3; i++) { const u = hash2(i, v, 5) * 2 - 1, r = 2 + 2.6 * hash2(i, v, 6); q.ell(u * w * 1.3, 2 - 3 * hash2(i, v, 7), r + 1, r, hash2(i, v, 8) < 0.4 ? K : S, { n: 0.3 }); } }),
    fall: () => denSpr('fall', 200, 122, (q, pen, g, L) => { const S = tone(DEN_C.dirt), K = tone(L.rim), F = tone(L.face), w = 128, h = 48;
      q.shape(-w - 34, -h * 2 - 16, w + 34, 2, (X, Y) => { const a = X / w, b = (Y + h - 2) / h, th = Math.atan2(b, a), d = Math.hypot(a, b) / (0.84 + 0.34 * noise2(Math.cos(th) * 4 + 5, Math.sin(th) * 4 + 5, 11)); if (d > 1.17) return 0; if (d > 1) return (mod(X + (Math.floor(Y / 6) % 2) * 8, 16) < 1.2 || mod(Y, 6) < 1 ? F[1] : K[cIdx(0.5 - b * 0.3 + rough(X, Y, 1) * 0.7)]); if (d > 0.9) return S[cIdx(0.42 - b * 0.3 + rough(X, Y, 1) * 0.8)]; const ring = mod(d * 6, 1) < 0.2; return cHex(d > 0.74 ? (ring ? '#3a2c1d' : '#291e13') : d > 0.52 ? (ring ? '#20170e' : '#160f09') : d > 0.34 ? '#0e0906' : DEN_C.hole); });
      for (let i = 0; i < 6; i++) { const x = -90 + i * 35, l = 9 + 12 * hash2(i, 2, 1); q.limb([[x, -h * 1.82 + 18 * (x / w) ** 2, 1.2], [x + 4, -h * 1.82 + 18 * (x / w) ** 2 + l, 0.6]], tone('#4a3a2a'), { sep: 0 }); }   // 斷掉的樹根
      q.poly([[-170, 6], [-140, -12], [-96, -20], [-40, -13], [10, -17], [60, -12], [104, -22], [146, -12], [172, 6]], S, { n: 0.42 });
      for (let i = 0; i < 30; i++) { const u = hash2(i, 4, 1) * 2 - 1, big = 4 + 9 * hash2(i, 4, 2) * (0.5 + 0.5 * Math.abs(u)), x = u * 165, y = 7 - 22 * hash2(i, 4, 3) * (1 - Math.abs(u) * 0.5); q.poly([[x - big, y], [x - big * 0.8, y - big * 0.9], [x + big * 0.3, y - big * 1.2], [x + big, y - big * 0.5], [x + big * 0.9, y]], i % 3 ? K : F, { n: 0.24 }); } }),
    paint(p, P) {
      const L = objLook(), o = P.o, T0 = [];
      // 左右牆：牆邊線上被鑽穿的缺口、靠牆的土堆、往裡裂的縫，四段越來越大越密
      const crackAt = (q, a, len, w) => denCrack(p, q.x, q.y, a + (q.h(5) - 0.5) * 1.1, len, w, q.i * 7 + q.j + Math.round(q.y), L);
      DenArt.sides(P, [70, 44, 32, 24], 3, (q, st, s) => crackAt(q, s < 0 ? 0 : 3.14, [16, 30, 48, 70][st] * (0.7 + 0.5 * q.h(6)), [1, 2, 2, 3][st]));
      DenArt.sides(P, [170, 104, 76, 58], 7, (q, st, s) => { const r = [9, 14, 20, 27][st]; denBlob(p, q.x + s * r * 0.45, q.y, r, Math.round(r * 0.8), q.i * 3 + st, d => (d > 0.86 ? '#7d6344' : d > 0.74 ? '#5e472f' : d > 0.62 ? '#2f2418' : d > 0.4 ? '#160f09' : DEN_C.hole)); p.put(this.mound(st > 2 ? 1 : 0), q.x - s * 12, q.y + r * 0.8 + 4, s > 0); });
      DenArt.sides(P, [90, 54, 40, 30], 13, (q, st, s) => { const v = [0, 0, 1, 2][st], x = q.x - s * [11, 11, 18, 26][st], y = q.y + 6; if (denOpen(x, y)) p.put(this.mound(v), x, y, q.h(8) < 0.5); });
      DenArt.litter(p, P, (x, y, st, h) => { const r = 2 + Math.round(h(5) * (1 + st * 0.8)), k = h(4) < 0.35; p.R(x - r - 1, y - r, r * 2 + 2, r + 2, '#120c0a'); p.R(x - r, y - r + 1, r * 2, r, k ? L.rim : '#5e472f'); p.R(x - r, y - r + 1, r, 1, k ? L.rimHi : '#7d6344'); });
      DenArt.rest(P, 46, k => 0.5 + k, (q, dx, dy) => { crackAt(q, dy ? -1.57 : dx > 0 ? 0 : 3.14, 10 + 40 * q.k, 1); if (q.h(4) < 0.6) p.put(this.mound(0), q.x + dx * 11, q.y + (dy ? -3 : 5), q.h(8) < 0.5); });
      DenArt.each(P.N, 40, k => 0.4 + k, q => crackAt(q, 1.57, 14 + 70 * q.k ** 1.4 * (0.6 + 0.6 * q.h(6)), q.k > 0.6 ? 3 : q.k > 0.35 ? 2 : 1));
      for (let i = 0; i < 11; i++) { const u = i / 10 * 2 - 1; denCrack(p, P.cx + u * 150, P.foot + 6, 1.57 - u * 0.7, 60 + 66 * hash2(i, 6, 1), 3, i * 41 + 5, L); }
      // 牆上的洞口、牆腳的土堆
      DenArt.each(P.N.filter(q => Math.abs(q.x - P.cx) > 190), 92, k => 0.15 + k * 1.1, q => p.put(this.hole(q.k > 0.74 ? 2 : q.k > 0.4 ? 1 : 0), q.x, q.y + 2, q.h(7) < 0.5));
      DenArt.each(P.N.filter(q => Math.abs(q.x - P.cx) > 150), 46, k => 0.14 + k, q => p.put(this.mound(q.k > 0.72 ? 2 : q.k > 0.4 ? 1 : 0), q.x + 14, q.y + 5, q.h(8) < 0.5));
      p.put(this.fall(), P.cx, P.foot + 4);
    },
    // 洞頂一直掉土
    live(ctx, P, t) { for (let i = 0; i < 12; i++) { const c = t * 0.7 + i * 0.37, u = mod(c, 1), n = Math.floor(c), x = Math.round(P.cx - 100 + 200 * hash2(i, n, 1)), top = P.foot - 84 + 22 * ((x - P.cx) / 120) ** 2, y = Math.round(top + 74 * u * u); if (y > P.foot - 8 || hash2(i, n, 2) < 0.35) continue; ctx.fillStyle = i % 3 ? '#5e472f' : '#7d6344'; ctx.fillRect(x, y, 1 + (i & 1), 2); } },
  },
  // ================= 墓王：墓碑、長明燈、跪著的石像；最裡面是王座 =================
  king: {
    tomb: v => denSpr('tomb' + v, 26, 44, q => { const S = tone(DEN_C.stone), D = tone('#3b3e47'); if (v === 1) { q.poly([[-3, -30], [3, -30], [3, -3], [-3, -3]], S, { n: 0.12 }).poly([[-9, -24], [9, -24], [9, -18], [-9, -18]], S, { n: 0.12 }); } else { const top = v === 2 ? -15 : -27; q.shape(-9, top - 2, 9, -3, (X, Y) => { const e = v === 2 ? top - 5 + (X + 8) * 0.62 + (mod(X, 4) < 2 ? 1 : 0) : top + X * X / 11; if (Math.abs(X) > 8 || Y < e) return 0; return X > 5.6 ? D[2] : S[cIdx(0.56 - 0.03 * X + rough(X, Y, 8) * 0.6 + (Y - e < 1.6 ? 0.3 : 0))]; }); if (v !== 2) q.px(-1, -22, 2, 9, '#2c2f37').px(-4, -19, 8, 2, '#2c2f37'); q.px(3, -12, 1, 5, '#2c2f37'); } q.poly([[-11, -4], [11, -4], [11, 1], [-11, 1]], D, { n: 0.12, tex: (u, w) => (w < 0.3 ? 0.35 : 0) }); }),
    // 跪著的石像：低頭、兩手撐著劍，面向王座
    kneel: v => denSpr('kneel' + v, 34, 58, q => { const S = tone('#6a6e78'), D = tone('#474b55'); q.poly([[-17, -6], [17, -6], [17, 1], [-17, 1]], D, { n: 0.1, tex: (u, w) => (w < 0.3 ? 0.4 : 0) });
      q.poly([[-13, -22], [-4, -30], [5, -28], [4, -6], [-16, -6]], S, { n: 0.14, tex: (u, w) => stripes(u + 1, 3, 0.2, -0.3) }); q.limb([[-6, -10, 4], [-14, -8, 3.4]], S); q.limb([[1, -16, 4.6], [10, -17, 4], [10, -7, 3.2]], S); q.poly([[-8, -38], [5, -39], [7, -26], [-8, -24]], S, { n: 0.14, tex: (u, w) => stripes(w, 3, 0.2, -0.25) }); q.ell(-4, -36, 5.4, 4.6, S); q.ell(5, -42, 5.2, 5.4, S, { n: 0.1 }); q.px(6, -42, 5, 2, '#24262d'); q.poly([[0, -47], [6, -52], [8, -46]], D);
      if (v !== 1) { q.limb([[14, -31, 1.3], [14, -6, 1.1]], D); q.px(10, -31, 9, 2, '#8a8e98').px(13, -35, 3, 4, '#8a8e98'); } q.limb([[-2, -34, 3], [6, -27, 2.8], [13, -30, 2.4]], S); if (v === 2) q.px(-10, -20, 2, 6, '#2c2f37').px(-9, -15, 3, 2, '#2c2f37'); }),
    lamp: () => denSpr('lamp', 26, 60, (q, pen, g, L) => OBS_ART.lamps.draw(g, L)),
    flag: v => denSpr('flag' + v, 20, 60, q => { const S = tone(DEN_C.king); q.poly([[-10, -52], [10, -52], [10, v ? -8 : -14], [4, -4], [1, -10], [-4, v ? -2 : -6], [-10, -12]], S, { n: 0.14, tex: (u, w) => stripes(u + 1, 3, 0.18, -0.2) }); q.px(-12, -54, 24, 2, '#a87c34'); for (const [x, y] of [[-6, -36], [0, -40], [5, -36]]) q.px(x, y, 2, 6, '#a87c34'); q.px(-6, -31, 13, 3, '#a87c34').px(-4, -26, 3, 3, '#cdbd9a').px(2, -26, 3, 3, '#cdbd9a'); }),
    throne: () => denSpr('throne', 100, 132, (q, pen) => { const S = tone('#6a6e78'), D = tone('#43464f'), G = tone('#a87c34'), C = tone(DEN_C.king), B = tone('#b3a88c'), step = (w, y, h) => q.poly([[-w, y - h], [w, y - h], [w, y], [-w, y]], D, { n: 0.08, tex: (u, v) => (v < 0.34 ? 0.45 : mod(u * w, 23) < 1.2 ? -0.3 : 0) });
      step(84, 5, 10); step(66, -4, 10); step(48, -13, 10);
      for (const s of [-1, 1]) { q.limb([[s * 20, -52, 4], [s * 26, -76, 3], [s * 22, -91, 1]], S); q.limb([[s * 12, -60, 3.6], [s * 13, -86, 2.4], [s * 10, -97, 0.8]], S); }
      q.poly([[-24, -74], [-14, -83], [0, -88], [14, -83], [24, -74], [25, -24], [-25, -24]], S, { n: 0.12, tex: (u, v) => stripes(v, 7, 0.12, -0.25) }); q.poly([[-15, -66], [0, -72], [15, -66], [15, -40], [-15, -40]], C, { n: 0.14, tex: (u, v) => (mod(u * 3 + 0.5, 1) < 0.1 || mod(v * 4, 1) < 0.1 ? -0.3 : 0) });
      q.ell(0, -79, 7, 6.6, B, { n: 0.08 }); q.px(-4, -80, 3, 3, '#14100e').px(1, -80, 3, 3, '#14100e').px(-2, -74, 4, 1, '#14100e'); for (const [x, h] of [[-7, 6], [-3, 8], [1, 9], [5, 6]]) q.px(x, -85 - h, 2, h, '#a87c34'); q.px(-8, -86, 16, 3, '#a87c34');
      q.poly([[-21, -42], [21, -42], [24, -32], [-24, -32]], C, { n: 0.1 }); q.poly([[-24, -32], [24, -32], [24, -22], [-24, -22]], S, { n: 0.1 }); for (const s of [-1, 1]) { q.poly([[s * 20, -54], [s * 31, -54], [s * 31, -22], [s * 20, -22]].sort((a, b) => 0), S, { n: 0.12 }); q.poly([[s * 18, -58], [s * 33, -58], [s * 33, -52], [s * 18, -52]], G, { n: 0.08 }); q.ell(s * 26, -61, 4.4, 4, B, { n: 0.06 }); q.px(s * 26 - 3, -62, 2, 2, '#14100e').px(s * 26 + 1, -62, 2, 2, '#14100e'); } }),
    spots(P) { if (P.lamps) return P.lamps; const X = P.cx, F = P.foot; P.lamps = []; P.side = []; DenArt.sides(P, [78, 56, 45, 41], 3, (q, st, s, n) => { const lamp = st > 1 && n % (st > 2 ? 2 : 3) === 1, x = q.x - s * (lamp ? 18 : st > 2 ? 20 : 14), y = q.y + 8; if (!denOpen(x, y)) return; if (lamp) P.lamps.push({ x, y, k: q.k }); else P.side.push({ x, y, flip: s > 0, art: st > 2 ? 'k' + Math.floor(q.h(4) * 3) : 't' + (st < 1 ? 2 : st < 2 ? [2, 0, 1][Math.floor(q.h(4) * 3)] : Math.floor(q.h(4) * 2)) }); }); for (const dx of [-108, 108, -204, 204, -300, 300]) { const q = P.N.filter(n => Math.abs(n.x - X - dx) <= 16)[0]; if (q) P.lamps.push({ x: X + dx, y: q.y + 3, k: q.k }); }
      DenArt.each(P.N.filter(q => Math.abs(q.x - X) > 330 && (q.cor || q.k > 0.55)), 110, k => 0.3 + k, q => P.lamps.every(l => Math.abs(l.x - q.x) > 60 || Math.abs(l.y - q.y) > 60) && P.lamps.push({ x: q.x, y: q.y + 3, k: q.k })); return P.lamps; },
    paint(p, P) {
      const X = P.cx, F = P.foot, Ls = this.spots(P), clear = q => Ls.every(l => Math.abs(l.x - q.x) + Math.abs(l.y - q.y) > 30);
      // 左右牆：靠牆站一排，由南到北 斷碑 → 墓碑 → 墓碑夾長明燈 → 石像夾長明燈，越來越密
      DenArt.litter(p, P, (x, y, st, h) => { if (h(4) < 0.35) return p.bone(x, y, h); const r = 2 + Math.round(h(5) * (1 + st * 0.6)); p.R(x - r - 1, y - r, r * 2 + 2, r + 2, '#120c0a'); p.R(x - r, y - r + 1, r * 2, r, '#4a4e58'); p.R(x - r, y - r + 1, r * 2 - 1, 1, '#70747e'); });
      for (const q of P.side) { p.R(q.x - 12, q.y - 1, 25, 4, 'rgba(0,0,0,.3)'); p.put(q.art[0] === 'k' ? this.kneel(+q.art[1]) : this.tomb(+q.art[1]), q.x, q.y, q.flip); }
      DenArt.rest(P, 40, k => 0.45 + k * 1.2, (q, dx, dy) => p.put(this.tomb(q.k < 0.24 && q.h(4) < 0.75 ? 2 : Math.floor(q.h(4) * 3)), q.x + dx * 13, q.y + (dy ? -3 : 6), q.h(6) < 0.5));
      DenArt.each(P.N.filter(q => q.k > 0.6 && Math.abs(q.x - X) > 60 && Math.abs(q.x - X) < 340), 60, () => 1, q => p.put(this.flag(q.i % 2), q.x, q.y - 22));
      DenArt.each(P.N.filter(q => (q.cor || Math.abs(q.x - X) > 340) && clear(q)), 36, k => 0.35 + k * 0.8, q => p.put(this.tomb(q.k < 0.3 ? 2 : Math.floor(q.h(4) * 3)), q.x, q.y + 3));
      for (const dx of [-252, -156, 156, 252]) { const q = P.N.filter(n => Math.abs(n.x - X - dx) <= 16)[0]; if (q) p.put(this.kneel(Math.abs(dx) > 200 ? 2 : 0), X + dx, q.y + 4, dx > 0); }
      p.put(this.throne(), X, F + 6); for (const l of Ls) { p.R(l.x - 15, l.y - 1, 30, 4, 'rgba(0,0,0,.3)'); p.put(this.lamp(), l.x, l.y); }
    },
    live(ctx, P, t) { for (const [i, l] of this.spots(P).entries()) { const f = (n) => flameSprite(3, 8, (Math.floor(t * 8) + i * 3 + n) % 8, FLAME.warm, 'warm'); glow(ctx, l.x, l.y - 34, WARM, 40, 0.2 + 0.03 * Math.sin(t * 6 + i)); for (const [n, [x, y]] of [[-12, -31], [12, -31], [0, -40]].entries()) { const s = f(n * 2); ctx.imageSmoothingEnabled = false; ctx.drawImage(s.cv, l.x + x - s.ax, l.y + y - s.ay); } } },
  },
};
// ================= 拼骨巨像：骨頭從走道零散幾根，越裡面堆越高，北牆一整面砌滿骷髏和骨頭
//   佈置的骨頭都比牠暗一階、偏褐，不發光；牠是灰白的，站在前面分得開
const GDEN = { a: '#70675a', b: '#574e43', c: '#443c33' };
DEN.priest = DEN.king;   // 先借墓王的佈置，等遊戲視覺的圖
DEN.golem = {
  // 靠牆的骨頭堆：v 0 幾根、1 小堆、2 中堆、3 高堆（上面插長骨頭）
  pile: v => denSpr('gpile' + v, 56, 74, q => { const [w, h] = [[13, 4], [21, 12], [30, 23], [37, 36]][v], A = tone(GDEN.a), B = tone(GDEN.b); if (v > 1) for (let i = 0; i < v * 2; i++) { const u = (i + 0.5) / (v * 2) * 2 - 1, l = (v > 2 ? 24 : 13) * (0.6 + 0.5 * hash2(i, v, 1)); boneSeg(q, [u * w * 0.55, -h * 0.6], [u * w * 0.8 + 4 * u, -h * 0.75 - l], 2.3, i % 2 ? A : B); } golemHeap(q, w, h, null, A, B, 11 + v, 0); }),
  // 骷髏牆：一排骷髏、一排骨頭的斷面，一層一層砌；上緣參差
  wall: (w, h, sd) => denSpr(`gwall${w}|${h}|${sd}`, w / 2 + 14, h + 30, q => { const A = tone(GDEN.a), B = tone(GDEN.b), C = tone(GDEN.c), top = x => h * (0.8 + 0.2 * Math.sin(x * 0.09 + sd) + 0.12 * hash2(Math.floor(x / 9), sd, 2)) ; q.shape(-w / 2, -h * 1.2, w / 2, 3, (X, Y) => (Math.abs(X) < w / 2 && -Y < top(X) ? C[rough(X, Y, 2) > 0.1 ? 1 : 0] : 0), 0);
    for (let y = -h * 1.1, r = 0; y < 0; r++) { const sk = r % 3 === 1, st = sk ? 11 : 6; for (let x = -w / 2 + 5 + (r % 2) * st / 2; x < w / 2 - 3; x += st) { if (-y > top(x) - 3) continue; const D = hash2(Math.floor(x), r, sd) < 0.5 ? A : B; if (sk) boneSkull(q, x, y, 5.4, D, { nojaw: 1 }); else { q.ell(x - 1.3, y, 2.4, 2.2, D, { n: 0.2 }); q.ell(x + 1.6, y + 0.4, 2, 2, D, { n: 0.2, sep: 0 }); q.px(Math.round(x), Math.round(y) - 1, 1, 2, '#221a14'); } } y += sk ? 7.5 : 5; } }),
  // 最裡面：一個拱形的龕，像牠爬出來的地方；兩隻大骨手撐在兩邊
  niche: () => denSpr('gniche', 120, 128, q => { const A = tone('#7d7465'), B = tone(GDEN.b), hole = cHex('#0b0706'); q.shape(-60, -94, 60, 4, (X, Y) => { const d = Math.hypot(X / 50, Math.min(0, Y + 42) / 44); return d < 1 && Math.abs(X) < 50 ? (d > 0.9 || Math.abs(X) > 45 ? cHex('#1c1410') : hole) : 0; }, 0);
    for (let i = 0; i <= 14; i++) { const a = Math.PI * (1 + i / 14), x = Math.cos(a) * 55, y = -42 + Math.sin(a) * 47; if (i % 2) boneSkull(q, x, y, 7.5, A, { nojaw: 1 }); else boneSeg(q, [Math.cos(a) * 48, -42 + Math.sin(a) * 42], [Math.cos(a) * 64, -42 + Math.sin(a) * 54], 3, B); } for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { if (i % 2) boneSkull(q, s * 55, -8 - i * 12, 7, B, { nojaw: 1 }); else boneSeg(q, [s * 47, -8 - i * 12], [s * 64, -9 - i * 12], 3, A); }
    for (const s of [-1, 1]) boneSeg(q, [s * 30, -2], [s * 12, 5], 2.5, B); }),
  bones(p, x, y, h, n) { for (let i = 0; i < n; i++) p.bone(x + (h(30 + i) - 0.5) * 22, y + (h(40 + i) - 0.5) * 12, k => h(k + i * 3)); },
  paint(p, P) {
    DenArt.litter(p, P, (x, y, st, h) => { if (st > 1 && h(4) < 0.3) p.put(this.pile(0), x, y, h(5) < 0.5); else p.bone(x, y, h); });
    DenArt.rest(P, 40, k => 0.55 + k, (q, dx, dy) => { const x = q.x + dx * 13, y = q.y + (dy ? -4 : 5); if (q.h(4) < 0.35 + q.k) p.put(this.pile(q.k > 0.19 && q.h(5) < 0.4 ? 1 : 0), x, y, q.h(7) < 0.5); else this.bones(p, x, y, q.h, 2); });
    // 北牆：一段一段骷髏牆，越靠中間越高
    const L = [...P.N0].sort((a, b) => a.y - b.y || a.x - b.x); DenArt.each(L.filter(q => !q.cor && q.y < P.foot + 30 && Math.abs(q.x - P.X) < 545), 58, () => 1, q => { if (Math.abs(q.x - P.cx) < 40) return; const h = Math.round((12 + 60 * q.k ** 1.25) / 6) * 6; p.put(this.wall(74, h, Math.floor(q.h(3) * 4)), q.x, q.y + 2, q.h(8) < 0.5); });
    for (const s of [-1, 1]) for (const [x, h] of [[196, 58], [140, 70], [92, 78]]) p.put(this.wall(74, h, x % 5), P.cx + s * x, P.foot + 3, s < 0); p.put(this.niche(), P.cx, P.foot + 5);
    DenArt.each(P.N.filter(q => Math.abs(q.x - P.cx) > 74), 34, k => 0.3 + k, q => p.put(this.pile(q.k < 0.5 ? 1 : q.k < 0.75 ? 2 : 3), q.x, q.y + 9 + 4 * q.h(6), q.h(7) < 0.5));
    DenArt.sides(P, [96, 58, 42, 32], 3, (q, st, s) => { const x = q.x - s * [13, 19, 27, 33][st], y = q.y + 7; if (denOpen(x, y)) p.put(this.pile(st === 0 ? 0 : st === 1 ? (q.h(6) < 0.6 ? 1 : 0) : st === 2 ? (q.h(6) < 0.6 ? 2 : 1) : q.h(6) < 0.65 ? 3 : 2), x, y, q.h(7) < 0.5); });
  },
  // 牆上幾顆骷髏的眼窩一明一暗、偶爾掉一點骨灰
  live(ctx, P, t) { for (let i = 0; i < 6; i++) { const x = P.cx + [-168, -112, -78, 84, 128, 180][i], u = mod(t * 0.25 + i * 0.37, 1); if (u < 0.3) { ctx.fillStyle = '#7d7465'; ctx.fillRect(Math.round(x + Math.sin(i * 9) * 8), Math.round(P.foot - 60 + 62 * (u / 0.3) ** 2), 1, 2); } } },
};
