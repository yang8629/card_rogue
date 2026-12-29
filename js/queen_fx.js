// 墓穴蛛后的網和招式。全部只看狀態畫，不改規則：
//   網 w：{ id, x, y, t 落地幾秒, left 還剩幾秒, tear: { a 往哪衝, t } 被衝破, pull 正在繃線, sac 鼓包長到幾成 }
//   顏色：網＝骨白的絲（FX_RAMP.silk），線細、中間透得到地板、不發光；危險紅只給預兆；毒路是整片黃綠
'use strict';
FX_RAMP.silk = ['#2c2a2c', '#5e5a58', '#9a958c', '#cbc5b8', '#f0eadc'];
FX_RAMP.shade = ['#050406', '#050406', '#050406', '#0c090e', '#141018'];
const QWEB = { r: 70, spoke: 9, ring: [0.2, 0.42, 0.64, 0.84, 1], sag: 0.13, v: 0.5, fade: 2, tear: 0.5, line: 15 };   // fade 最後幾秒開始掉絲、tear 破掉幾秒收完、line 繃線半寬
// 一張網在 (dx, dy) 有多亮：放射線＋往裡垂的圈
function qwebAt(dx, dy, r, seed) {
  const N = QWEB.spoke, d = rad(dx, dy), a = mod(Math.atan2(dy, dx) + seed, TAU) / TAU * N, i = Math.floor(a), j0 = (hash2(i, seed * 9, 1) - 0.5) * 0.34, j1 = (hash2((i + 1) % N, seed * 9, 1) - 0.5) * 0.34, G = 1 / CFG.VIEW.worldPx;
  const c = d ? dx / d : 1, s = d ? dy / d : 0, wr = Math.hypot(c, s / CFG.VIEW.tilt) * G * 0.56, wa = Math.hypot(s, c / CFG.VIEW.tilt) * G * 0.56;   // 線橫的直的都剛好 1 格
  const q = (a - i - j0) / (1 + j1 - j0), k = q < 0 ? q + 1 : q > 1 ? q - 1 : q, L = r * (0.93 + 0.07 * hash2(i, seed * 5, 2)), near = Math.min(Math.abs(q), Math.abs(1 - q)) * d * TAU / N;
  if (near < wa * (d > r * 0.9 ? 0.8 : 1.15) && d < L * 1.04) return { v: 1.15 - 0.25 * d / r, id: i + (q > 0.5 ? 1 : 0), m: 0 };
  for (let n = 0; n < QWEB.ring.length; n++) { const R0 = L * QWEB.ring[n] * (1 - QWEB.sag * 4 * k * (1 - k)); if (Math.abs(d - R0) < wr) return { v: n === 4 ? 0.95 : 0.8, id: i * 7 + n + 20, m: 1 }; }
  return d < L * (1 - QWEB.sag * 4 * k * (1 - k)) ? { v: 0, id: 0, m: 2 } : null;
}
const QueenFx = {
  bits: [], ends: [],
  // 地上的網：feet＝踩在上面的人（絲往腳邊被拉過去）
  web(ctx, w, feet) {
    const r = w.r || QWEB.r, seed = (w.id * 0.37) % 6, T = w.tear, open = 0.8 + 0.2 * clamp(w.t / 0.1, 0, 1), old = clamp(w.left / QWEB.fade, 0, 1), F = (feet || []).map(p => [p.x - w.x, p.y - w.y]).filter(([x, y]) => rad(x, y) < r + 8), G = 1 / CFG.VIEW.worldPx, hot = w.t < 0.18 ? 0.5 : w.pull ? 0.34 : 0, tk = T ? clamp(T.t / QWEB.tear, 0, 1) : 0, ca = T && Math.cos(T.a), sa = T && Math.sin(T.a), gap = T ? 46 * Math.sqrt(tk) : 0, wob = w.t < 0.4 && !T ? Math.sin(w.t * 50) * (0.4 - w.t) * 8 : 0;
    pxFx(ctx, w.x, w.y, r + 40, r + 40, 'silk', (dx, dy) => {
      if (T) { const v = -dx * sa + dy * ca, s = v < 0 ? -1 : 1, u = dx * ca + dy * sa, g = gap * (1 - 0.35 * (u / r) ** 2); if (Math.abs(v) < g) return 0; const n = v - s * g; dx = u * ca - n * sa; dy = u * sa + n * ca; }
      for (const [x, y] of F) { const ex = dx - x, ey = dy - y, d = rad(ex, ey); if (d < 34) { const f = 1 + 1.5 * (1 - d / 34) ** 2; dx = x + ex * f; dy = y + ey * f; } }
      const d = rad(dx, dy); if (d > r * 1.05) return 0; const q = qwebAt(dx / (0.35 + 0.65 * open), dy / (0.35 + 0.65 * open) + wob * (1 - d / r), r, seed); if (!q) return 0;
      if (old < 1 && hash2(q.id, w.id, 7) > old * 1.15) return 0;
      let v = q.m === 2 ? 0.075 : q.v * QWEB.v + hot * (q.m ? 0.5 : 0.8); if (old < 1 && q.m !== 2) v *= 0.55 + 0.45 * Math.ceil(old * 3) / 3; if (T) v *= 1 - tk * tk; if (T && q.m === 2) return 0;
      for (const [x, y] of F) { const z = rad(dx - x, dy - y); if (z < 40 && q.m !== 2) v += 0.4 * (1 - z / 40); }
      return v; }, { k: 'web' + w.id, r1: r + 40 });
    if (!T && old >= 0.5) for (let i = 0; i < 3; i++) { const a = i * 2.2 + seed, d = r * (0.36 + 0.4 * hash2(i, w.id, 4)), x = w.x + Math.cos(a) * d, y = w.y + Math.sin(a) * d, H = 1 / (CFG.VIEW.worldPx * CFG.VIEW.tilt); ctx.fillStyle = fxStep('silk', 1); ctx.fillRect(x - 2 * G, y - H, 4 * G, 3 * H); ctx.fillStyle = fxStep('silk', 3); ctx.fillRect(x - G, y - H, 2 * G, H); }   // 絲上幾小團
  },
  // 踩著：腳包了一圈絲，四根絲從地上黏到小腿（畫在人前面；外面不用 upright）
  stuck(ctx, p, t) {
    const G = 1 / CFG.VIEW.worldPx; ctx.save(); upright(ctx, p.x, p.y);
    for (const [x, y, h] of [[-19, 5, 8], [-11, 10, 5], [12, 10, 5], [20, 4, 8]]) { const n = 9, sg = Math.sign(x), lx = sg * 4; for (let i = 0; i <= n; i++) { const u = i / n, X = lerp(x, lx, u), Y = lerp(y, -h, u) + Math.sin(u * Math.PI) * 2 + (i > 2 && i < 7 ? Math.sin(t * 9 + x) * 0.5 : 0); ctx.fillStyle = i < 2 ? '#8a857c' : '#d8d2c4'; ctx.fillRect(p.x + Math.round(X) * G, p.y + Math.round(Y) * G, G * 1.05, G * 1.05); } }
    for (const [x, y, w, c] of [[-6, -4, 5, '#cbc5b8'], [-7, -2, 6, '#f0eadc'], [-6, 0, 5, '#9a958c'], [2, -4, 5, '#cbc5b8'], [2, -2, 6, '#f0eadc'], [2, 0, 5, '#9a958c']]) { ctx.fillStyle = c; ctx.fillRect(p.x + x * G, p.y + y * G, w * G, G * (y === 0 ? 1 : 2)); }
    ctx.restore();
  },
  // 正在掉下來的網（吐出來那團、天上掉的）：h 多高（格）、k 張開幾成
  falling(ctx, x, y, h, k, id, dim = 1) {
    const r = 16 + (QWEB.r - 16) * k, seed = (id * 0.37) % 6, o = h / (CFG.VIEW.worldPx * CFG.VIEW.tilt);
    if (k <= 0.02) { const f = Math.floor(W.t * 14 + id) % 4; ctx.save(); upright(ctx, x, y - o);
      blit(ctx, spriteOf('qball|' + f, 24, g => { const q = new Pix(14, 34, 10), S = tone('#cbc5b8'); for (const [a, l] of [[-3, 20], [3, 25]]) q.limb([[a, -4, 1], [a + [1, 0, -1, 0][f], -l * 0.6, 0.8], [a - [1, 0, -1, 0][f] * 1.5, -l, 0.5]], S, { sep: 0 }); q.ell(0, 0, 7.4, 7, S, { n: 0.06, tex: (u, v) => (Math.abs(mod(u * 1.5 + v * 1.1 + f / 4, 0.62) - 0.31) < 0.07 ? -0.34 : 0) }); q.to(g); }), x, y - o); ctx.restore(); return; }
    pxFx(ctx, x, y - o, r + 3, r + 3, 'silk', (dx, dy) => { const f = QWEB.r / r, q = qwebAt(dx * f, dy * f, QWEB.r, seed); return q ? (q.m === 2 ? 0.12 : q.v * 0.85 * dim) : 0; }, { k: 'wf' + id, r1: r + 3 });
  },
  // 一條絲：兩點（世界座標＋離地幾格），sag 往下垂幾格、col、wd 幾格粗、shake 抖幾格
  thread(ctx, a, b, o = {}) {
    const P = CFG.VIEW.worldPx, PY = P * CFG.VIEW.tilt, x0 = a.x * P, y0 = a.y * PY - (a.h || 0), x1 = b.x * P, y1 = b.y * PY - (b.h || 0), n = Math.max(2, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))), k0 = o.k0 || 0, k1 = o.k1 == null ? 1 : o.k1, w = o.wd || 1, at = i => { const u = i / n, s = Math.sin(u * Math.PI); return [Math.round(lerp(x0, x1, u)), Math.round(lerp(y0, y1, u) + s * (o.sag || 0) + s * Math.sin(W.t * 70 + i * 0.2) * (o.shake || 0))]; };
    for (const [c, e] of o.ink === false ? [[o.col || '#e4decf', 0]] : [[INK, 1], [o.col || '#e4decf', 0]]) { ctx.fillStyle = c; for (let i = Math.ceil(n * k0); i <= n * k1; i++) { const [X, Y] = at(i); ctx.fillRect((X - (w >> 1) - e) / P, (Y - (w >> 1) - e) / PY, (w + 2 * e) / P, (w + 2 * e) / PY); } }
  },
  // 繃線的紅：每段一條 30 寬的長條，照蓄力長出來；k 0～1、left 還剩幾秒
  lanes(ctx, L, k, left) { for (const [a, b] of L) { const d = Math.hypot(b.x - a.x, b.y - a.y); ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x)); tele(ctx, k, left, s => { ctx.beginPath(); ctx.rect(0, -QWEB.line * s, d, QWEB.line * 2 * s); }); ctx.restore(); } },
  slice(ctx, L, t) { const f = 1 - t / 0.22; if (f <= 0) return; L.forEach(([a, b], i) => { const d = Math.hypot(b.x - a.x, b.y - a.y), q = Math.atan2(b.y - a.y, b.x - a.x), c = Math.cos(q), s = Math.sin(q); pxFx(ctx, (a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(c) * d / 2 + 18, Math.abs(s) * d / 2 + 18, 'danger', (dx, dy) => { const v = Math.abs(-dx * s + dy * c) / QWEB.line, u = Math.abs(dx * c + dy * s) / (d / 2); return v > 1 || u > 1 ? 0 : v < 0.16 ? 1.1 * f : v > 0.86 ? 0.6 * f : (0.75 - 0.6 * v) * f * (0.7 + 0.5 * hash2(Math.floor((dx * c + dy * s) / 9), Math.floor(v * 4), i)); }, { k: 'slice' + i }); }); },
  // 連刺：腳從肩膀跨過膝蓋戳到地上。a 方向、d 腳尖離中心多遠、k 伸出去幾成
  leg(ctx, v, face, a, d, k, far) {
    const P = CFG.VIEW.worldPx, PY = P * CFG.VIEW.tilt, sx = Math.round(v.x * P) + face * (far ? 32 : 18), sy = Math.round(v.y * PY) - (far ? 50 : 36), ex = v.x * P + Math.cos(a) * d * P, ey = v.y * PY + Math.sin(a) * d * PY, tx = lerp(sx + face * 26, ex, k), ty = lerp(sy - 30, ey, k), kx = lerp(sx, tx, 0.42), ky = Math.min(sy, ty) - (far ? 44 : 22) + 10 * k;
    const S = [[sx, sy, 7], [kx, ky, 6], [lerp(kx, tx, 0.5), lerp(ky, ty, 0.5) - 3, 5], [tx, ty, 2]], pts = []; for (let i = 0; i < 3; i++) { const [ax, ay, aw] = S[i], [bx, by, bw] = S[i + 1], n = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)))); for (let j = 0; j <= n; j++) pts.push([lerp(ax, bx, j / n), lerp(ay, by, j / n), lerp(aw, bw, j / n), i]); }
    const box = (c, X, Y, w, h) => { ctx.fillStyle = c; ctx.fillRect(Math.round(X) / P, Math.round(Y) / PY, w / P, h / PY); };
    for (const [x, y, w] of pts) box(INK, x - w / 2 - 1, y - w / 2 - 1, Math.round(w) + 2, Math.round(w) + 2);
    for (const [x, y, w, i] of pts) box(i > 1 ? '#a0957c' : '#343950', x - w / 2, y - w / 2, Math.round(w), Math.round(w)); for (const [x, y, w, i] of pts) box(i > 1 ? '#cfc3a6' : '#4a506a', x - w / 2, y - w / 2, Math.round(w), Math.max(1, Math.round(w * 0.65))); for (const [x, y, w, i] of pts) box(i > 1 ? '#efe6cc' : '#7f86a0', x - w / 2 + 1, y - w / 2, Math.max(1, Math.round(w * 0.3)), 1);
    for (const [x, y] of S.slice(1, 2)) { box(INK, x - 5, y - 5, 10, 9); box('#cfc3a6', x - 4, y - 4, 8, 7); box('#efe6cc', x - 3, y - 4, 4, 2); }
  },
  // 牠在天上：地上一團蜘蛛形的影子，越低越大越黑（k 0～1）
  shade(ctx, x, y, k, face) {
    const s = 0.75 + 0.35 * k; pxFx(ctx, x, y, 96 * s, 96 * s, 'shade', (dx, dy) => { dx = dx / s * face; dy /= s; const b = (dx + 26) ** 2 / 900 + dy * dy / 900, c = (dx - 8) ** 2 / 380 + dy * dy / 300; if (b < 1 || c < 1) return 0.5 + 0.35 * k;
      for (let i = 0; i < 4; i++) { const q = Math.abs(dy), X0 = 4 + i * 5, X1 = -52 + i * 44, X2 = -72 + i * 50, near = (ax, ay, bx, by) => { const ex = bx - ax, ey = by - ay, t = clamp(((dx - ax) * ex + (q - ay) * ey) / (ex * ex + ey * ey), 0, 1); return Math.hypot(dx - ax - ex * t, q - ay - ey * t); }; if (Math.min(near(X0, 8, X1, 48), near(X1, 48, X2, 78)) < 3.4) return 0.4 + 0.35 * k; } return 0; }, { k: 'qshade' });
  },
  // 網鼓起來：k 0～1（裡面有腳在頂），pop 破了
  sac(ctx, w, k, t) {
    const step = Math.min(4, Math.floor(k * 5)), wig = Math.floor(t * 9) % 4, L = [[7, 5], [10, 8], [13, 12], [15, 15], [16, 17]][step], spr = spriteOf(`qsac|${step}|${wig}`, 40, g => { const q = new Pix(30, 46, 10), S = tone('#b8b2a6'), [rx, ry] = L;
      for (const [x, y] of [[-26, 3], [-18, 7], [20, 6], [27, 1], [-10, 8], [11, 8]]) q.limb([[x, y, 0.6], [x * 0.35, -ry * 1.2, 0.9]], S, { sep: 0 });
      q.ell(0, -ry * 0.9, rx, ry, S, { n: 0.2, tex: (u, v) => (Math.abs(mod(u * 2.4 + v * 1.3, 1) - 0.5) < 0.08 || Math.abs(mod(v * 2.6 - u, 1) - 0.5) < 0.07 ? -0.24 : 0) });
      if (step > 0) for (const [i, a] of [[0, -2.6], [1, -0.5], [2, 0.5], [3, 2.7]]) { const e = i === wig || i === (wig + 2) % 4 ? 5 : 2, x = Math.cos(a) * rx, y = -ry * 0.9 + Math.sin(a) * ry * 0.8; q.limb([[x * 0.8, y, 1.8], [x + Math.cos(a) * e, y - e * 0.6, 1.1]], tone('#d8d2c4')); }   // 裡面的腳頂出來
      if (step > 1) { q.ell(1, -ry * 0.85, rx * 0.5, ry * 0.5, tone('#54404f'), { sep: 0, n: 0.2 }); q.px(0, -ry, 2, 2, '#d83a4c').px(4, -ry + 1, 1, 1, '#d83a4c'); }
      if (step > 3) q.limb([[-3, -ry * 1.7, 0.8], [1, -ry * 1.3, 1], [-2, -ry * 0.9, 0.8]], ['#1a0c0c', '#1a0c0c', '#2a0c10', '#4c1414', '#6a1c1c'].map(cHex)); q.to(g); });
    pxShadow(ctx, w.x, w.y + 2, L[0] * 1.5, L[0] * 0.7); ctx.save(); upright(ctx, w.x, w.y); blit(ctx, spr, w.x + (wig % 2 && step > 2 ? 1.25 : 0), w.y); ctx.restore();
  },
  // 碎絲：衝破、破繭、線斷。a 往哪（null 四面）
  scraps(x, y, n, a, sp = 150, h = 10) { for (let i = 0; i < n; i++) this.bits.push({ x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.5) * 24, h: h * (0.4 + Math.random()), a: a == null ? Math.random() * 7 : a + (Math.random() - 0.5) * 1.6, sp: sp * (0.3 + Math.random()), up: 40 + Math.random() * 70, len: 2 + Math.floor(Math.random() * 5), rot: Math.random() * 7, t: 0, dur: 0.5 + Math.random() * 0.4 }); },
  step(dt) { this.bits = this.bits.filter(b => { b.t += dt; const f = Math.exp(-3 * dt); b.x += Math.cos(b.a) * b.sp * dt; b.y += Math.sin(b.a) * b.sp * dt; b.sp *= f; b.up -= 190 * dt; b.h = Math.max(0, b.h + b.up * dt); b.rot += dt * 6 * (b.h > 0); return b.t < b.dur; }); },
  drawBits(ctx) { const P = CFG.VIEW.worldPx, PY = P * CFG.VIEW.tilt; for (const b of this.bits) { const c = Math.cos(b.rot), s = Math.sin(b.rot) * 0.6, n = b.t > b.dur * 0.7 ? b.len >> 1 : b.len; for (let i = 0; i < n; i++) { ctx.fillStyle = i & 1 ? '#cbc5b8' : '#f0eadc'; ctx.fillRect((Math.round(b.x * P + c * i)) / P, Math.round(b.y * PY - b.h + s * i) / PY, 1.05 / P, 1.05 / PY); } } },
};
