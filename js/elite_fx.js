// DECKSTRIKE · elite_fx.js：精英新招的樣子（畫面規範「精英新招」）。只畫：零件只吃位置、範圍、進度，數字從 ENEMIES 拿
//   EFX_TELE：預兆，每一幀照進度畫；EFX_HIT：打出來，EliteFx.hit 丟一次就自己播完（HIT_T 秒）。規則 → 哪一種，在最下面的 EFX_ST、EliteFx.on
//   都分兩層：top 沒給＝地上（怪和人的下面），top＝站著的東西上面；沒有那一層的什麼都不畫
//   o：x、y 中心、r 半徑、a 方向（弧度）、k 進度 0～1、left 還剩幾秒出手（最後 0.15 秒閃白邊）、id 每個不一樣就好；其他看各自的註解
//   危險＝危險紅；圈裡的東西照那隻的顏色：屍巫紫火 lich、母蟲酸 acid、甲蟲和屠夫土石 soil
'use strict';
const EFX_C = { soil: ['#6b5236', '#94754e', '#40301f'], stone: ['#8a7a68', '#5a4e42', '#7a6e60'], acid: ['#d4e45a', '#93a82a', '#f6f8c8'], shell: ['#d8d49a', '#9a9860', '#e8e6b4'], fire: ['#ff8a4a', '#ffe0a0', '#d8502a'], lich: ['#a878e8', '#f0e4ff', '#6a40a8'] };

// ---------- 零件 ----------
const efxG = () => 1 / CFG.VIEW.worldPx, efxOut = t => 1 - (1 - t) * (1 - t);
// 鐵鍊：一節橫一節直，1 格黑邊；P 是一串 [x, y, 離地]
function efxChain(ctx, P) {
  const G = efxG(), T = CFG.VIEW.tilt, pts = []; let left = 0;
  for (let i = 0; i + 1 < P.length; i++) { const ay = P[i][1] - P[i][2] / T, by = P[i + 1][1] - P[i + 1][2] / T, L = Math.hypot(P[i + 1][0] - P[i][0], (by - ay) * T); let d = left; for (; d < L; d += 5 * G) pts.push([lerp(P[i][0], P[i + 1][0], d / L), lerp(ay, by, d / L)]); left = d - L; }
  const box = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x / G - w / 2) * G, Math.round(y * T / G - h / 2) * G / T, w * G, h * G / T); };
  pts.forEach(([x, y], i) => box(x, y, i % 2 ? 5 : 7, i % 2 ? 5 : 6, INK));
  pts.forEach(([x, y], i) => { if (i % 2) box(x, y, 3, 3, '#6e6a64'); else { box(x, y, 5, 4, '#a8a49c'); box(x, y, 3, 2, '#3a3632'); box(x, y - 1.5 * G / T, 5, 1, '#e0dcd2'); } });
}
// 肉鉤：a 尖頭朝哪（畫面上的角度，16 個方向一張圖）；stuck 插在地上，只露上半
function efxHook(ctx, x, y, h, a, stuck) {
  const n = mod(Math.round(a / TAU * 16), 16), A = n / 16 * TAU, c = Math.cos(A), s = Math.sin(A);
  ctx.save(); upright(ctx, x, y); blit(ctx, spriteOf(`ehook|${stuck ? 's' : n}`, 22, g => {
    const q = new Pix(18, 20, 14); q.limb(stuck ? [[-7, -13, 2], [-2, -11, 2.2], [3, -6, 2.4], [2, 0, 2.2]] : [[-9, 0, 2], [-1, 0, 2.2], [6, -2, 2.4], [9, -8, 2.2], [5, -13, 1.8], [0, -12, 0.6]].map(([u, v, w]) => [u * c - v * s, u * s + v * c - 2, w]), tone('#a8a49c')); q.to(g);
  }), x, y - h); ctx.restore();
}
// 噴起來的碎塊：t 0→1 往外飛、跳起來再落地，最後變小不見
function efxBits(ctx, x, y, r, t, cs, n = 12, hop = 26, seed = 1) {
  if (t >= 1) return; const m = t > 0.85 ? 1 : t > 0.65 ? 2 : 0;
  for (let i = 0; i < n; i++) { const a = i / n * TAU + hash2(i, seed, 2) * 0.5, d = r * (0.4 + 0.6 * hash2(i, seed, 3)) * (0.3 + 0.7 * efxOut(t)); bluntBit(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.05)) * hop * (0.5 + 0.7 * hash2(i, seed, 4)), m || (i % 3 ? 3 : 4), cs[i % cs.length], 1); }
  ctx.globalAlpha = 1;
}
const EFX_FIRE = ['#38205e', '#6a40a8', '#a878e8', '#dcc4ff', '#ffffff'];
function efxFlame(ctx, x, y, w, h, n = 0) { if (h < 3) return; ctx.save(); upright(ctx, x, y); blit(ctx, flameSprite(w, h, (Math.floor(W.t * 8) + n * 3) % 8, EFX_FIRE, 'lich'), x, y); ctx.restore(); }
function efxBall(ctx, x, y, h, s = 1) {
  if (s === 1) glow(ctx, x, y - h / CFG.VIEW.tilt, '#93a82a', 12, 0.4);
  ctx.save(); upright(ctx, x, y); blit(ctx, spriteOf(`eball|${s}`, 14, g => { const q = new Pix(12, 12, 12); q.ell(0, 0, 6.4 * s, 6 * s, ['#4c5a14', '#6e7e1c', '#93a82a', '#d4e45a', '#f6f8c8'].map(cHex), { n: 0.1 }); q.px(-3, -4, 2, 2, '#ffffff'); q.to(g); }), x, y - h); ctx.restore();
}
function efxRock(ctx, x, y, h) {
  ctx.save(); upright(ctx, x, y); blit(ctx, spriteOf('erock', 30, g => { const q = new Pix(26, 40, 8); q.poly([[-15, -9], [-12, -22], [-3, -29], [8, -27], [15, -15], [13, -4], [3, 1], [-9, 0]], tone('#7a6e60'), { n: 0.3, tex: (u, v) => (v < 0.24 ? 0.24 : v > 0.7 ? -0.3 : 0) + (Math.abs(u - 0.2 + v * 0.6) < 0.07 ? -0.4 : 0) }); q.to(g); }), x, y - h); ctx.restore();
}
const efxCircle = (ctx, o) => tele(ctx, o.k, o.left, s => { ctx.beginPath(); ctx.arc(o.x, o.y, o.r * s, 0, 7); });
// 砸在地上：地面裂開＋土一圈＋危險紅的邊＝打得到的範圍
function efxLand(ctx, o, k) { pxSplit(ctx, o.x, o.y, o.r * 0.97, k, 'soil', 9, { k: 'ls' + o.id }); pxRing(ctx, o.x, o.y, o.r * (0.6 + 0.3 * efxOut(k)), 1 - k, 'soil', 4, 4, { k: 'ld' + o.id }); pxRing(ctx, o.x, o.y, o.r, 1 - k * 1.3, 'danger', 4, 5, { k: 'lr' + o.id }); }

// ---------- 預兆 ----------
const EFX_TELE = {
  // 掃刀、甩角：前面的扇形。r 要含人的半徑（現在的大砍一樣是 +16）；arc 張多大
  cut(ctx, o, top) { if (!top) tele(ctx, o.k, o.left, s => wedge(ctx, o.x, o.y, o.a, o.r * s, o.arc)); },
  // 圓圈（噴酸，其他沒有自己樣子的也用這個）
  circle(ctx, o, top) { if (!top) efxCircle(ctx, o); },
  // 鉤空：x、y 鉤子插在哪（圈的中心），fx、fy 屠夫站哪；上面拉直的鏈子、插在地上的鉤子
  hook(ctx, o, top) {
    if (!top) return efxCircle(ctx, o); const f = o.x < o.fx ? -1 : 1, x0 = o.fx + f * 37, shake = o.k > 0.6 ? Math.sin(W.t * 60) * 1.5 : 0;
    efxChain(ctx, [[x0, o.fy + 1, 40], [(x0 + o.x) / 2, (o.fy + o.y) / 2 + 1, 24 + 6 * o.k + shake], [o.x - f * 6, o.y + 1, 13]]); efxHook(ctx, o.x, o.y + 1, 0, 0, true);
  },
  // 甩鏈：r0～r 的一圈；r0 以內沒事，不塗。頭上甩著的短鏈子越轉越快
  whirl(ctx, o, top) {
    const { x, y, r0, r, k } = o;
    if (top) { const f = Math.cos(o.a || 0) < 0 ? -1 : 1, hx = x - f * 9, q0 = -2.2 + k * k * 22, P = [[hx, y, 74]]; for (let i = 1; i <= 7; i++) { const u = i / 7, q = q0 - 0.5 * u; P.push([hx + Math.cos(q) * 62 * u, y + Math.sin(q) * 34 * u, 74 + 8 * u]); } efxChain(ctx, P); return efxHook(ctx, ...P[7], q0 + 0.6); }
    const band = (a, b) => { ctx.beginPath(); ctx.arc(x, y, b, 0, TAU); ctx.closePath(); ctx.moveTo(x + a, y); ctx.arc(x, y, a, 0, TAU); ctx.closePath(); };
    ctx.fillStyle = `rgba(${TELE_RGB},${0.1 + 0.2 * k})`; band(r0, r); ctx.fill('evenodd'); ctx.fillStyle = `rgba(${TELE_RGB},0.3)`; band(r0, r0 + (r - r0) * k); ctx.fill('evenodd');
    ctx.strokeStyle = o.left < TELE_FLASH ? '#fff' : `rgb(${TELE_RGB})`; ctx.lineWidth = efxG(); for (const q of [r0, r]) { ctx.beginPath(); ctx.arc(x, y, q, 0, TAU); ctx.stroke(); }
  },
  // 屍巫第二波：as 每一發的方向、L 線多長
  volley(ctx, o, top) { if (!top) for (const a of o.as) teleLine(ctx, o.k, o.left, o.x, o.y, a, o.L); },
  // 留火、追火：紅圈＋中間一團紫火越燒越大（召喚骷髏的是紫邊＋五芒星，不會搞混）
  fire(ctx, o, top) {
    if (top) return efxFlame(ctx, o.x, o.y, Math.round(4 + 5 * o.k), Math.round(12 + 16 * o.k), o.id);
    efxCircle(ctx, o); pxFx(ctx, o.x, o.y, o.r * 0.5, o.r * 0.5, 'lich', (dx, dy) => 0.62 * (1 - rad(dx, dy) / (o.r * 0.5)) * (0.5 + 0.5 * o.k), { k: 'fm' + o.id, r1: o.r * 0.5 });
  },
  // 拋酸球：x、y 落點，fx、fy 母蟲嘴巴的地面位置；球＋後面兩顆小的
  ball(ctx, o, top) {
    if (!top) { pxShadow(ctx, o.x, o.y, 5 + 5 * o.k, 3 + 3 * o.k); return efxCircle(ctx, o); }
    for (const [d, s] of [[0.12, 0.5], [0.06, 0.7], [0, 1]]) { const u = o.k - d; if (u > 0) efxBall(ctx, lerp(o.fx, o.x, u), lerp(o.fy, o.y, u), 26 * (1 - u) + Math.sin(u * Math.PI) * 78, s); }
  },
  // 尖叫時會孵的卵：一圈綠的往卵收
  egg(ctx, o, top) { if (top) return; pxRing(ctx, o.x, o.y, 20 + 34 * (1 - o.k), 1, 'acid', 3, 5, { k: 'eg' + o.id }); pxFx(ctx, o.x, o.y, 24, 24, 'acid', (dx, dy) => (0.35 + 0.4 * o.k) * (1 - rad(dx, dy) / 24), { k: 'ei' + o.id, r1: 24 }); },
  // 跺地：as 每一道的方向、L 多長、w 半寬
  rift(ctx, o, top) { if (!top) for (const a of o.as) { ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(a); tele(ctx, o.k, o.left, teleRect(ctx, o.L, o.w)); ctx.restore(); } },
  // 落石：影子越來越大，最後三分之一看得到石頭掉下來
  rock(ctx, o, top) {
    if (!top) { efxCircle(ctx, o); return pxShadow(ctx, o.x, o.y, 6 + 15 * o.k, 4 + 11 * o.k, 0.5); }
    const h = (1 - o.k) * 420; if (h > 170) return; const G = efxG(), T = CFG.VIEW.tilt; ctx.fillStyle = 'rgba(203,190,179,0.55)'; for (const [d, a, b] of [[-11, 40, 86], [0, 46, 112], [11, 40, 78]]) ctx.fillRect(o.x + d, o.y - (h + b) / T, G, (b - a) / T); efxRock(ctx, o.x, o.y, h);
  },
};

// ---------- 打出來 ----------
const HIT_T = { cut: 0.3, slam: 0.5, whirl: 0.5, fire: 0.5, acid: 0.45, rock: 0.6, rift: 0.8, howl: 0.8, hatch: 0.5 };   // 播幾秒；第 0 秒＝扣血那一刻
const EFX_HIT = {
  // 掃刀、甩角：危險紅的刀光掃過扇形（跟現在怪的揮擊一樣）；dirt 帶土塊（甩角）
  cut(ctx, o, top) { if (!top) return; const k = clamp(o.k / 0.35, 0, 1), d = Math.cos(o.a) < 0 ? -1 : 1, st = o.a - d * o.arc / 2; pxSwing(ctx, o.x, o.y, o.r, { start: st, cur: st + d * o.arc * efxOut(k), fade: clamp((1 - o.k) / 0.65, 0, 1) }, o.r * 0.3, 'danger', { echo: 1, k: 'ec' + o.id }); if (o.dirt) efxBits(ctx, o.x + Math.cos(o.a) * o.r * 0.6, o.y + Math.sin(o.a) * o.r * 0.6, o.r * 0.5, o.k, EFX_C.soil, 9, 44, o.id); },
  // 屠夫落地砸一圈
  slam(ctx, o, top) { if (top) efxBits(ctx, o.x, o.y + 4, o.r * 0.98, o.k, EFX_C.soil, 16, 38, o.id); else efxLand(ctx, o, o.k); },
  // 甩鏈：0.35 秒甩完一整圈（從 a 開始順時針）再散掉。兩條邊亮、中間暗，不塗白：看得到人和怪
  whirl(ctx, o, top) {
    const { x, y, r0, r } = o, G = efxG(), turn = Math.min(1, o.k / 0.7), f = clamp((1 - o.k) / 0.3, 0, 1), now = (o.a || 0) + TAU * turn, cur = top && o.lit != null ? o.lit : now, tail = Math.max(0.05, Math.min(TAU * turn, 4.6));   // lit：紅光那張小圖最近重畫時的角度（隔幾幀才重畫），鉤子跟它走才對得齊
    if (top) { if (o.k > 0.86) return; const d = Math.cos(cur) < 0 ? -1 : 1, P = [[x + d * 21, y, 60]]; for (let i = 1; i <= 14; i++) { const u = i / 14, a = cur + 0.5 * (1 - u * u) - 0.06, q = (r - 8) * u * (o.k > 0.7 ? 0.75 : 1); P.push([x + Math.cos(a) * q, y + Math.sin(a) * q, 60 * (1 - u) ** 1.4 + 9]); } efxChain(ctx, P); return efxHook(ctx, P[14][0], P[14][1], 9, Math.atan2(Math.sin(cur) * CFG.VIEW.tilt, Math.cos(cur)) + 0.6); }
    pxFx(ctx, x, y, r + 2, r + 2, 'danger', (dx, dy) => {
      o.lit = cur; const d = rad(dx, dy), q = 1 - mod(cur - Math.atan2(dy, dx), TAU) / tail; if (q <= 0) return 0; const e = Math.min(d - r0, r - d); if (e < 2.4 * G) return (0.5 + 0.45 * q) * f;
      const line = Math.abs(mod((d - r0) / (r - r0) * 5 + 0.5, 1) - 0.5) < 0.05 + 0.05 * q ? 0.3 * q : 0; return (0.12 + 0.34 * q * q * q + line) * (0.4 + 0.6 * q) * f; }, { r0, r1: r, k: 'ew' + o.id });
  },
  // 紫火炸開
  fire(ctx, o, top) {
    if (!top) { pxBlast(ctx, o.x, o.y, o.r, 1 - o.k, 'lich', { k: 'fb' + o.id }); return pxRing(ctx, o.x, o.y, o.r, 1 - o.k * 0.8, 'lich', 4, 5, { k: 'fr' + o.id }); }
    const n = Math.round(o.r / 9), s0 = o.k < 0.12 ? 0.6 + o.k * 3.4 : 1 - ((o.k - 0.12) / 0.88) ** 2, L = [[0, 0, 1.25]]; for (let i = 0; i < n; i++) { const a = i / n * TAU + 0.3; L.push([Math.cos(a) * o.r * 0.72, Math.sin(a) * o.r * 0.72, 0.75 + 0.3 * hash2(i, 2, 7)]); }
    L.sort((a, b) => a[1] - b[1]); L.forEach(([dx, dy, s], i) => efxFlame(ctx, o.x + dx, o.y + dy, Math.max(2, Math.round(o.r / 9 * s)), Math.round(o.r / 2.6 * s * s0), i));
  },
  // 噴酸、酸球落地：噴開那一下（地上留的酸用 W.acids，js/foe_fx.js drawAcids 會畫）
  acid(ctx, o, top) { if (top) efxBits(ctx, o.x, o.y, o.r * 0.95, o.k, EFX_C.acid, Math.round(6 + o.r / 9), 36, o.id); else pxBlast(ctx, o.x, o.y, o.r, 1 - o.k, 'acid', { k: 'ea' + o.id }); },
  // 石頭砸下來：石頭停一下就碎
  rock(ctx, o, top) { if (!top) return efxLand(ctx, o, o.k); if (o.k < 0.3) efxRock(ctx, o.x, o.y, -4); efxBits(ctx, o.x, o.y, o.r * 0.95, o.k, EFX_C.stone, o.k < 0.3 ? 11 : 18, 28, o.id); },
  // 地裂：黑溝從腳下往外裂到底（頭 15%），紅邊＝打得到的寬；後面三成散掉
  rift(ctx, o, top) {
    const G = efxG(), { x, y, L, w } = o, d0 = 20, M = lerp(d0, L, efxOut(clamp(o.k / 0.15, 0, 1))), f = clamp(1 - o.k * 1.5, 0, 1), gone = clamp((o.k - 0.7) / 0.3, 0, 1);
    (o.as || []).forEach((a, i) => {
      const c = Math.cos(a), s = Math.sin(a), H = (M - d0) / 2, sd = (o.id % 90) + 11 + i * 7, cx = x + c * (d0 + H), cy = y + s * (d0 + H), at = u => { const j = Math.floor(u / (2 * G)) * 2 * G; return [(noise2(j / 26, sd, 3) - 0.5) * w * 0.9, Math.max(1.5 * G, w * 0.42 * (0.55 + 0.8 * noise2(j / 13, sd, 8)) * Math.min(1, (M - u) / 46)) * (1 - gone)]; };
      if (top) { const n = 15; for (let j = 0; j < n; j++) { const u = d0 + (M - d0) * (j + 0.5) / n, [m, h] = at(u), q = j % 2 ? 1 : -1, v = m + q * (h + 4 * G), z = Math.sin(Math.PI * Math.min(1, o.k * 2.2)) * (8 + 16 * hash2(j, sd, 3)); if (o.k < 0.85) bluntBit(ctx, x + c * u - s * v, y + s * u + c * v, z, 3 + (j % 3), j % 3 ? '#6b5236' : '#94754e', 1); } ctx.globalAlpha = 1; return; }
      const rx = Math.abs(c) * H + Math.abs(s) * w + 4, ry = Math.abs(s) * H + Math.abs(c) * w + 4;
      if (f > 0) pxFx(ctx, cx, cy, rx, ry, 'danger', (dx, dy) => { const u = dx * c + dy * s, v = Math.abs(-dx * s + dy * c); if (u < -H || u > H || v > w) return 0; return (w - v < 2.2 * G || H - u < 2 * G ? 0.72 : 0.3 * (1 - v / w) + 0.12) * f; }, { k: 'rf' + i + o.id });
      const N = Math.ceil((M - d0) / G) + 1, T = Array.from({ length: N }, (_, j) => at(d0 + j * G));
      pxFx(ctx, cx, cy, rx, ry, 'rift', (dx, dy) => { const u = dx * c + dy * s + H; if (u < 0 || u >= M - d0) return 0; const v = -dx * s + dy * c; if (v > w || v < -w) return 0; const [m, h] = T[Math.floor(u / G)], e = Math.abs(v - m) - h; if (h <= 0 || e > 3.4 * G) return 0; if (gone && hash2(Math.floor(dx / G), Math.floor(dy / G), 4) < gone) return 0; return (e < 0 ? 3.01 : e < 1.2 * G ? 4.01 : e < 2.4 * G ? 5.01 : 3.01) / 5.5; }, { k: 'rg' + i + o.id });
    });
  },
  // 換兇的吼、尖叫：一圈圈碎開的光往外推（不痛，所以不用紅）＋往上冒的火星；ramp：屍巫 lich，其他不給（火光橘）
  howl(ctx, o, top) {
    const lich = o.ramp === 'lich'; if (!top) return void [0, 0.22, 0.44].forEach((d, i) => { const u = (o.k - d) / 0.56; if (u > 0) pxRing(ctx, o.x, o.y, 30 + 160 * efxOut(Math.min(1, u)), clamp(1.15 - u, 0, 1), o.ramp || 'heavy', 4 - i, 3 + i * 4, { k: 'hw' + i + o.id }); });
    const cs = lich ? EFX_C.lich : EFX_C.fire; for (let i = 0; i < 16; i++) { const u = o.k * 1.5 - hash2(i, 3, 6) * 0.5, a = i * 2.4; if (u <= 0 || u >= 1) continue; bluntBit(ctx, o.x + Math.cos(a) * (14 + i * 2.4), o.y + Math.sin(a) * (10 + i * 1.6), 6 + u * 74, u > 0.7 ? 2 : 3, cs[i % 3], 1, u > 0.7); } ctx.globalAlpha = 1;
  },
  hatch(ctx, o, top) { if (top) efxBits(ctx, o.x, o.y, 30, o.k, EFX_C.shell, 9, 28, o.id); },   // 卵破掉（自己孵、被打破都一樣）
};

// 哪隻在哪個狀態畫哪種預兆（e.st → [種類, 參數]）；數字都從 ENEMIES 拿。圓圈形的（紫火、酸球、落石）在 W.tele，看 look（ring）
const EFX_ST = {
  sweep: (e, v, T) => ['cut', { a: e.a, r: T.sweepR + 16, arc: Math.PI, dur: T.sweepWind }],
  chain: (e, v, T) => ['whirl', { a: e.a, r0: T.chainR[0], r: T.chainR[1], dur: T.chainWind }],
  stuck: (e, v, T) => ['hook', { x: e.tx, y: e.ty, fx: v.x, fy: v.y, r: T.slamR, dur: T.stuck + dist(e, { x: e.tx, y: e.ty }) / T.pullSpeed }],
  pull: (e, v, T) => { const left = dist(e, { x: e.tx, y: e.ty }) / T.pullSpeed; return ['hook', { x: e.tx, y: e.ty, fx: v.x, fy: v.y, r: T.slamR, left, k: 1 - left / (T.stuck + e.t + left) }]; },
  volley: (e, v, T) => ['volley', { as: Array.from({ length: T.bolts2 }, (_, i) => e.a + (i - (T.bolts2 - 1) / 2) * 0.28), L: 440, dur: T.bolt2At }],
  spray: (e, v, T) => ['circle', { r: T.sprayR, dur: T.sprayWind }],
  gore: (e, v, T) => ['cut', { a: e.a, r: T.goreR + 16, arc: T.goreArc, dur: T.goreWind }],
  stomp: (e, v, T) => ['rift', { as: crackAngles(e, T), L: T.crackLen, w: T.crackW / 2, dur: T.stompWind }],
};
const EFX_POSE = { cut: 0.3, slam: 0.4, whirl2: 0.36, spew: 0.3, toss: 0.3, stamp: 0.4 };   // 打出來那一下的姿勢留幾秒（規則那時已經換狀態了）
const EliteFx = {
  list: [], acts: new Map(), n: 0,
  reset() { this.list = []; this.acts.clear(); },
  update(dt) { for (const o of this.list) { o.t += dt; o.k = o.t / HIT_T[o.kind]; } this.list = this.list.filter(o => o.k < 1); },
  hit(kind, o) { this.list.push(Object.assign({}, o, { kind, t: 0, k: 0, id: ++this.n + 1e5 })); },   // 打出來：丟一次就自己播完
  act(e, pose) { if (e) this.acts.set(e.id, { pose, t: W.t }); },
  pose(e) { const q = this.acts.get(e.id); return q && W.t - q.t < EFX_POSE[q.pose] && W.t >= q.t && !(e.stun > 0) ? q.pose : ''; },
  near(ev, types) { let b = null; for (const e of W.enemies) if (types.includes(e.type) && !e.dead && dist(e, ev) < 60 && (!b || dist(e, ev) < dist(b, ev))) b = e; return b; },   // 事件沒帶是誰：找那個位置的那隻
  // 事件 → 打出來；回傳 true＝這裡畫了，原本的不畫
  on(ev) {
    const { x, y } = ev, by = ev.id && W.enemies.find(e => e.id === ev.id);
    if (ev.k === 'eswing') {
      const e = this.near(ev, ['butcher', 'horn']); if (!e || e.type === 'butcher' && ev.arc < 3) return false;   // 屠夫原本的大砍照舊
      const horn = e.type === 'horn'; this.act(e, horn ? 'toss' : 'cut'); this.hit('cut', { x, y, a: ev.a, r: ev.r + 16, arc: ev.arc, dirt: horn }); Fx.shake = Math.max(Fx.shake, 3); return true;
    }
    if (ev.k === 'eboom') { const kind = { fire: 'fire', ball: 'acid', rock: 'rock' }[ev.look] || (ev.by === 'butcher' ? 'slam' : ''); if (!kind) return false; if (kind === 'slam') this.act(this.near(ev, ['butcher']), 'slam'); this.hit(kind, { x, y, r: ev.r }); Fx.shake = Math.max(Fx.shake, kind === 'slam' ? 7 : 3); return true; }
    if (ev.k === 'echain') { this.act(by, 'whirl2'); this.hit('whirl', { x, y, r0: ev.r0, r: ev.r, a: by ? by.a - 1 : 0 }); Fx.shake = Math.max(Fx.shake, 4); }
    if (ev.k === 'espray') { this.act(this.near(ev, ['brood']), 'spew'); this.hit('acid', { x, y, r: ev.r }); Fx.shake = Math.max(Fx.shake, 4); }
    if (ev.k === 'equake') { this.act(this.near(ev, ['horn']), 'stamp'); this.hit('rift', { x, y, as: ev.as, L: ev.len, w: ev.w / 2 }); Fx.shake = Math.max(Fx.shake, 8); }
    if (ev.k === 'roar' || ev.k === 'scream') { this.hit('howl', { x, y, ramp: by && by.type === 'lich' ? 'lich' : undefined }); Fx.shake = Math.max(Fx.shake, 4); }
    return true;
  },
  // 牠自己身上的預兆（ELITE_TELE 叫，地上那層；上面那層在 draw）
  foe(ctx, e, v, T, top) {
    if (e.stun > 0 || e.frozen > 0) return;
    if (e.st === 'scream') { for (const m of W.enemies) if (m.type === 'egg' && !m.dead && !(m.spawnT > 0)) EFX_TELE.egg(ctx, { x: m.x, y: m.y, k: clamp(e.t / T.scream, 0, 1), id: m.id }, top); return; }
    const f = EFX_ST[e.st]; if (!f) return; const [kind, o] = f(e, v, T); EFX_TELE[kind](ctx, Object.assign({ x: v.x, y: v.y, id: e.id, k: clamp(e.t / o.dur, 0, 1), left: o.dur - e.t }, o), top);
  },
  // 丟在地上的圈（W.tele 有 look 的）
  ring(ctx, c, top) { const m = c.look === 'ball' && W.enemies.find(e => e.type === 'brood' && !e.dead), f = m && Math.cos(m.a) < 0 ? -1 : 1; EFX_TELE[c.look](ctx, { x: c.x, y: c.y, r: c.r, k: clamp(c.t / c.dur, 0, 1), left: c.dur - c.t, id: c.id, fx: m ? m.x + f * 36 : c.x, fy: m ? m.y : c.y }, top); },
  draw(ctx, top) {
    if (top && fightRoom()) { for (const c of W.tele) if (EFX_TELE[c.look]) safe(ctx, () => this.ring(ctx, c, true)); for (const e of W.enemies) if (ELITE_POSE[e.type] && !(e.spawnT > 0) && !e.dead) safe(ctx, () => this.foe(ctx, e, viewPos(e), ENEMIES[e.type], true)); }
    for (const o of this.list) safe(ctx, () => EFX_HIT[o.kind](ctx, o, top));
  },
};
