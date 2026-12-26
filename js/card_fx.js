// DECKSTRIKE · card_fx.js：自己有一種打出來的樣子的牌（牌的 pic 欄位；畫面規範「新牌 9 張」）。沒列的照形狀畫（render.js SHAPE_DRAW）
//   draw(ctx, e, e0, anim, def, ground)：e 身體高度、e0 腳底；貼地和身上兩層各叫一次。外緣＝打得到的邊。pose：武器怎麼動
//   只是畫面，每台電腦照同一個 act 事件自己畫
'use strict';
const cfHit = (anim, def) => { const end = (def.hitAt || 0) + 0.03; return { end, k: clamp(anim.t / end, 0, 1), late: anim.t - end }; };
// 舉過頭往下劈：前半往後舉，打中前劈到瞄準的方向，停到收招
const cfChop = back => (anim, def) => {
  const a = viewAng(anim.a), f = Math.cos(a) < 0 ? -1 : 1, up = -Math.PI / 2 - f * back, to = f < 0 && a > 0 ? a - TAU : a, H = def.hitAt || 0.1, r = clamp(anim.t / H / 0.5, 0, 1), d = clamp((anim.t / H - 0.6) / 0.35, 0, 1);
  return { a: d > 0 ? lerp(up, to, d * d) : lerp(to, up, 1 - (1 - r) * (1 - r)), push: 0 };
};
// 往內收的一道：先一條細線亮在外緣，打中後整道帶著尖齒往自己收，後面留拖痕（扇形、一圈同一套）
function cfHook(ctx, x, y, anim, def, ramp, id) {
  const { k, late } = cfHit(anim, def), G = 1 / CFG.VIEW.worldPx, R1 = def.range, all = def.arc >= 6, A = Math.min(TAU, def.arc), n = Math.max(3, Math.round(A * R1 / 46)), u = clamp(late / 0.2, 0, 1), f = clamp((late - 0.12) / 0.16, 0, 1), dir = anim.dir || 1, dim = all ? 0.62 : 1; if (f >= 1) return;   // dim：一圈的壓暗，不比收尾亮
  const r0 = lerp(R1, R1 * 0.34, u * u * (3 - 2 * u)), th = (late > 0 ? 7 : 3) * G;
  pxFx(ctx, x, y, R1 + 2, R1 + 2, ramp, (dx, dy) => {
    const r = rad(dx, dy); if (r > R1) return 0; let q = mod(Math.atan2(dy, dx) - anim.a + A / 2, TAU) / A; if (q > 1) return 0; if (dir < 0) q = 1 - q;
    if (late <= 0) return q > k ? 0 : R1 - r < th ? 0.35 + 0.6 * q / Math.max(k, 0.01) : 0;
    const s = q * n, c = Math.abs(s - Math.floor(s) - 0.5) * 2, edge = all ? 1 : Math.min(1, Math.min(q, 1 - q) * 8);   // c 0＝齒尖正中、1＝兩齒中間
    const tooth = r0 - (1 - c) * 20 * G * edge, b = r - tooth;   // 齒尖朝自己
    if (b >= 0 && r < r0 + th * edge) return (1.05 - 0.5 * b / (r0 + th - tooth)) * (1 - f) * dim;
    if (r > r0 && c < 0.16) return 0.55 * (1 - (r - r0) / Math.max(1, R1 - r0)) * (1 - f) + 0.12;   // 每一齒後面一條拖痕
    return R1 - r < G * 1.2 ? 0.5 * (1 - f) : 0;   // 打得到的邊留一條淡的
  }, { k: id, r0: Math.max(0, R1 * 0.34 - 22 * G) });
}
const CARD_LOOK = {
  // 破墓斬：劍從頭上劈下來 → 一條黑裂縫往前衝到底，兩邊冒出石刺，再沉回地裡
  crack: { pose: cfChop(0.7), draw(ctx, e, e0, anim, def, ground) {
    const { end, k, late } = cfHit(anim, def), G = 1 / CFG.VIEW.worldPx, go = clamp((anim.t / end - 0.68) / 0.32, 0, 1), f = clamp((late - 0.1) / 0.32, 0, 1), W1 = def.width, sd = (e0.x * 0.13 + e0.y * 0.07) % 97;
    if (!ground) {
      const w = clamp((anim.t / (def.hitAt || 0.1) - 0.6) / 0.35, 0, 1) ** 2, fade = 1 - clamp(late / 0.16, 0, 1); if (w <= 0 || fade <= 0) return;
      const a = viewAng(anim.a), s = Math.cos(a) < 0 ? -1 : 1, to = s < 0 && a > 0 ? a - TAU : a, st = -Math.PI / 2 - s * 0.5; ctx.save(); upright(ctx, e.x, e.y); pxSwing(ctx, e.x, e.y, 74, { start: st, cur: lerp(st, to, w), fade }, 24, 'steel', { up: 1, k: anim.px + 'c' }); ctx.restore(); return;
    }
    if (go <= 0 || f >= 1) return;
    (def.dirs || [0]).forEach((off, j) => {
      const a = anim.a + off, c = Math.cos(a), s = Math.sin(a), L = animLen(anim, def, a), H = 16 + (L - 16) * go, m = L / 2;
      pxFx(ctx, e0.x, e0.y, Math.abs(c) * m + W1 + 4, Math.abs(s) * m + W1 + 4, 'soil', (dx, dy) => {   // 縫：鋸齒的亮邊；外面一圈往下陷的土到打得到的寬
        const u = dx * c + dy * s + m, v = -dx * s + dy * c; if (u < 10 || u > H || Math.abs(v) > W1) return 0; const z = (noise2(u / 13, sd, 1) - 0.5) * 22, w = (7 - 4 * u / L) * (1 - 0.6 * f), q = Math.abs(v - z);
        if (q < w * 0.55) return 0; if (q < w) return (1 - f) * (u > H - 26 ? 1.05 : 0.8);
        const r = Math.abs(mod(u / 15 + Math.abs(v) / 22, 1) - 0.5) * 15; if (r < G * 0.8 && Math.abs(v) < W1 * 0.8) return 0.3 * (1 - f);
        return Math.abs(v) > W1 - 1.4 * G && hash2(Math.floor(u / 9), v > 0 ? 1 : 2, 3) < 0.6 ? 0.5 * (1 - f) : 0.1 * (1 - f);
      }, { ox: c * m, oy: s * m, k: go < 1 ? null : anim.px + 'g' + j });   // 往前衝的時候每幀重算，才跟黑縫對得上
      ctx.save(); ctx.globalAlpha *= 1 - f; ctx.fillStyle = '#0A0705'; for (let u = 12; u < H; u += 2 * G) { const z = (noise2(u / 13, sd, 1) - 0.5) * 22, w = (7 - 4 * u / L) * (1 - 0.6 * f) * 0.6; ctx.fillRect(e0.x + c * u - s * z - (Math.abs(s) * w + G), e0.y + s * u + c * z - (Math.abs(c) * w + G), (Math.abs(s) * w + G) * 2, (Math.abs(c) * w + G) * 2); } ctx.restore();
      const N = Math.floor(L / 21), S = [];   // 石刺：左右輪流，衝到才冒出來；後面的先畫
      for (let i = 0; i < N; i++) for (const g of [-1, 1]) { const u = 26 + (L - 34) * (i + (g > 0 ? 0.5 : 0)) / N, age = (go * L - u) / L * end + Math.max(0, late), h = hash2(i, g + 3, sd | 0); if (age > 0) S.push([e0.x + c * u - s * g * (W1 * (0.42 + 0.34 * h)), e0.y + s * u + c * g * (W1 * (0.42 + 0.34 * h)), clamp(age / 0.05, 0, 1) * (1 - f * f), Math.round(9 + 8 * h), (c * 0.5 - s * g) > 0 ? 1 : -1, i % 3]); }
      S.sort((p, q) => p[1] - q[1]).forEach(q => cfSpike(ctx, ...q));
    });
  } },
  // 勾劍（一面）、勾鏟（一圈）：往內收的尖齒。盾、鏟這種鈍的貼地、土色加土塊
  hook: { draw(ctx, e, e0, anim, def, ground, K) {
    if (!!K !== ground) return; const o = K ? e0 : e; cfHook(ctx, o.x, o.y, anim, def, K ? 'soil' : rampOf(def), anim.px);
    const { late } = cfHit(anim, def), u = clamp(late / 0.26, 0, 1); if (K && u > 0 && u < 1) for (let i = 0; i < 14; i++) { const h = hash2(i, 2, 5), q = i / 14 * TAU + h * 0.3, r = def.range * lerp(0.97, 0.36 + 0.2 * h, u); bluntBit(ctx, o.x + Math.cos(q) * r, o.y + Math.sin(q) * r, Math.sin(Math.PI * u) * (6 + 6 * h), 2 + (i % 3), K.bits[i % 3], 1); } ctx.globalAlpha = 1;
  } },
  // 光柱：杖頭先聚光，再一整道光穿到底；中間骨白、往外變金，收的時候從兩邊變細
  ray: { draw(ctx, e, e0, anim, def, ground) {
    const hit = def.hitAt || 0, t = anim.t, W1 = def.width, id = anim.px;
    (def.dirs || [0]).forEach((off, j) => {
      const a = anim.a + off, c = Math.cos(a), s = Math.sin(a), L = animLen(anim, def, a), x0 = 34, tip = [e.x + c * x0, e.y + s * x0];
      if (t < hit * 0.75) { if (ground) return; const k = t / (hit * 0.75); pxRing(ctx, ...tip, 22 * (1 - k) + 5, 0.4 + 0.6 * k, 'light', 2, 4, { k: id + 'r' + j }); pxStreak(ctx, e.x, e.y, a, x0, x0 + (L - x0) * k, 1.6, 'light', 0.7, { k: id + 'l' + j }); return; }
      const on = clamp((t - hit * 0.75) / (hit * 0.25), 0, 1), f = clamp((t - hit - 0.08) / 0.24, 0, 1); if (f >= 1) return; const o = ground ? e0 : e, H = x0 + (L - x0) * on, w = (ground ? W1 : W1 * 0.62) * (1 - f * 0.85), m = (x0 + L) / 2;
      pxFx(ctx, o.x, o.y, Math.abs(c) * m + W1 + 4, Math.abs(s) * m + W1 + 4, 'light', (dx, dy) => {
        const u = dx * c + dy * s + m, v = Math.abs(-dx * s + dy * c); if (u < x0 - w * 0.3 || u > H || v > w) return 0; const q = v / w, end = Math.min(1, (H - u) / 10, (u - x0 + w * 0.3) / 12); if (q > 0.55 + 0.45 * end) return 0;
        if (ground) return (v > w - 1.6 ? 0.55 : 0.12 + 0.1 * noise2(u / 16 - t * 9, v / 5, 2)) * (1 - f);   // 地上：打得到的寬
        return (q < 0.2 ? 0.85 : q < 0.5 ? 0.5 : 0.3 * (1.4 - q) + 0.18 * noise2(u / 22 - t * 14, v / 3, 1)) * (1 - 0.5 * f);
      }, { ox: c * m, oy: s * m, k: id + (ground ? 'g' : 'b') + j });
      if (!ground) for (let i = 0; i < 9; i++) { const z = t - hit - i * 0.015; if (z < 0 || z > 0.3) continue; cfMote(ctx, e.x + c * (x0 + (L - x0) * (i + 0.5) / 9) - s * W1 * (hash2(i, 1, 4) - 0.5) * 1.4, e.y + s * (x0 + (L - x0) * (i + 0.5) / 9) + c * W1 * (hash2(i, 1, 4) - 0.5) * 1.4, z); }
    }); ctx.globalAlpha = 1;
  } },
  // 聖環：細細兩圈光，中間十六道光芒，圈上八顆十字星，光屑往上飄（聖光波是一塊一塊的厚圈）
  halo: { draw(ctx, e, e0, anim, def, ground) {
    const { k, late } = cfHit(anim, def), G = 1 / CFG.VIEW.worldPx, R1 = def.range * (1 - (1 - k) ** 3 * 0.6), f = clamp((late - 0.1) / 0.25, 0, 1), N = 16; if (f >= 1) return;
    if (ground) { pxFx(ctx, e0.x, e0.y, R1 + 2, R1 + 2, 'light', (dx, dy) => { const r = rad(dx, dy), b = R1 - r; if (b < 2.4 * G) return 1 - 0.7 * f; const r2 = R1 * 0.8; if (Math.abs(r - r2) < G * 0.8) return 0.75 * (1 - f); if (r > r2) return 0.12 * (1 - f); const q = Math.abs(mod(Math.atan2(dy, dx) / TAU * N + 0.5, 1) - 0.5) / N * TAU * r; return r > R1 * 0.5 && q < 2.4 * G * (r - R1 * 0.5) / (R1 * 0.3) ? 0.62 * (1 - f) : 0; }, { r0: R1 * 0.5, r1: R1, k: anim.px }); return; }
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU, x = e0.x + Math.cos(a) * R1 * 0.9, y = e0.y + Math.sin(a) * R1 * 0.9; if (late < 0.12) cfStar(ctx, x, y, late > 0 ? 5 : 3); cfMote(ctx, x + (hash2(i, 7, 2) - 0.5) * 16, y, late - i % 3 * 0.03); }
  } },
  // 落盾：盾舉起來往前拍到地上，地上留一個盾印（外圈照鈍器砸前面的圓）
  dent: { pose: cfChop(0.3), draw(ctx, e, e0, anim, def, ground, K) {
    if (!ground) return; bluntCircle(ctx, e0, anim, def, K || BLUNT.shield); const late = anim.t - (def.hitAt || 0), f = clamp((late - 0.14) / 0.24, 0, 1); if (late < 0 || f >= 1) return;
    const c = shapeCenter(e0, def, anim.a), G = 1 / CFG.VIEW.worldPx, H = def.range * 0.78, W2 = H * 0.6, big = 1 + 0.25 * clamp(1 - late / 0.06, 0, 1);
    pxFx(ctx, c.x, c.y, W2 * 1.4, H * 1.4, 'guardline', (dx, dy) => { const y = dy / H / big, x = Math.abs(dx) / W2 / big, w = y < 0.1 ? 1 - 0.06 * (1 - Math.abs(y + 0.4)) : 1 - ((y - 0.1) / 0.9) ** 2; if (y < -0.9 || y > 1 || x > w) return 0; const b = Math.min((w - x) * W2, (y + 0.9) * H, (1 - y) * H); return (b < 2.4 * G ? 0.5 : x * W2 < 2 * G || Math.abs(y + 0.25) * H < 1.4 * G / CFG.VIEW.tilt ? 0.8 : 0.42) * (1 - f); }, { k: anim.px + 'd' });
  } },
};
// 一根石刺（站著的）：k 冒出幾成、h 高幾格、lean 往哪邊斜、v 深淺
const SPIKE_C = [['#8f8a82', '#c9c4ba'], ['#6b5a4a', '#a89c8a'], ['#7a7068', '#b8b4ac']];
function cfSpike(ctx, x, y, k, h, lean, v) {
  const n = Math.round(h * k); if (n < 2) return; const G = 1 / CFG.VIEW.worldPx, C = SPIKE_C[v]; ctx.save(); upright(ctx, x, y); x = Math.round(x / G) * G; y = Math.round(y / G) * G;
  const row = (j, p) => { const w = Math.max(1, Math.round((1 - j / h) * h * 0.55)), o = Math.round(j * 0.35) * lean; return [x + (o - w / 2 | 0) * G - p * G, y - (j + 1) * G, (w + 2 * p) * G]; };
  ctx.fillStyle = '#0A0705'; for (let j = 0; j < n; j++) { const [X, Y, w] = row(j, 1); ctx.fillRect(X, Y - G, w, 2 * G); }
  for (let j = 0; j < n; j++) { const [X, Y, w] = row(j, 0); ctx.fillStyle = C[0]; ctx.fillRect(X, Y, w, G); ctx.fillStyle = j > n - 4 ? '#F3E6CC' : C[1]; ctx.fillRect(lean > 0 ? X : X + w - Math.max(G, w * 0.35), Y, Math.max(G, w * 0.35), G); } ctx.restore();
}
function cfStar(ctx, x, y, n) { const G = 1 / CFG.VIEW.worldPx; ctx.save(); upright(ctx, x, y); ctx.fillStyle = '#fff0a0'; ctx.fillRect(x - n * G, y, (2 * n + 1) * G, G); ctx.fillRect(x, y - n * G, G, (2 * n + 1) * G); ctx.fillStyle = '#fff8e0'; ctx.fillRect(x - G, y - G, 3 * G, 3 * G); ctx.restore(); }
function cfMote(ctx, x, y, t) { if (t < 0 || t > 0.32) return; const G = 1 / CFG.VIEW.worldPx, n = t < 0.16 ? 2 : 1; ctx.save(); upright(ctx, x, y); ctx.fillStyle = t < 0.16 ? '#fff0a0' : '#d0a650'; ctx.fillRect(x, y - Math.round(6 + t * 90) * G, n * G, n * G); ctx.restore(); }
// 震開瓶落地：八個箭頭從落點往外推，推過打得到的邊再散（Fx.bursts，splash 事件放進來）
function drawBurst(ctx, q) {
  const k = clamp(q.t / 0.3, 0, 1); if (k >= 1) return; const G = 1 / CFG.VIEW.worldPx, N = 8, r0 = q.r * lerp(0.35, 1.2, 1 - (1 - k) ** 2.2), R1 = q.r * 1.3;
  pxFx(ctx, q.x, q.y, R1, R1, 'poison', (dx, dy) => { const r = rad(dx, dy), s = mod(Math.atan2(dy, dx) / TAU * N, 1) - 0.5, v = Math.abs(s) / N * TAU * r, w = Math.min(19, r0 * 0.22); if (v > w) return 0; for (const [b, m] of [[0, 1], [-16, 0.6]]) { const d = r0 + b - v * 0.75 - r; if (d >= 0 && d < 7 * G * (1 - v / w * 0.5)) return (1.1 - 0.4 * v / w) * m * (1 - k * k); } return 0; }, { k: q, r0: 14 });
}
