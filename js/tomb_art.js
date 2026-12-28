// DECKSTRIKE · tomb_art.js：第 3 層王陵的角色（墓王＋牠的影子、斷頭將軍＋牠的頭、墓碑）。單位是「格」，(0,0) 在腳底
//   一隻一張姿勢表：身體移幾格、手在哪、刀朝哪；身體只畫一套，姿勢帶著走。手肘自己算
'use strict';
const TOMB_C = { iron: '#5a5c66', gold: '#b8903c', bone: '#cdbd9a', cloak: '#33405a', cloakIn: '#1e2638', bronze: '#6e6250', cloth: '#3c3436', lace: '#a8843c', hair: '#6e3a26', skin: '#8e937c' };
// 一把刀：手在 (x, y)、a 朝哪（畫面上的角度）。greatsword 直的雙刃＋金護手；dao 單刃、往刀背彎
const tombBlade = (q, x, y, a, o) => {
  const c = Math.cos(a), s = Math.sin(a), L = o.len, W0 = o.w, fl = o.fl, S = tone(o.col || '#8e9098', fl), G = tone(TOMB_C.gold, fl), H = tone('#4a3324', fl), hot = o.hot && !fl;
  return q.shape(x - L - 6, y - L - 6, x + L + 6, y + L + 6, (X, Y) => {
    if (o.floor != null && Y > o.floor) return 0;   // 插在地上：地面以下不畫
    const u = (X - x) * c + (Y - y) * s, bend = o.bend ? o.bend * Math.pow(Math.max(0, u) / L, 2) * L : 0, v = -(X - x) * s + (Y - y) * c + bend * (o.flip ? -1 : 1), av = Math.abs(v), up = (v < 0 ? 1 : -1) * (c >= 0 ? 1 : -1);
    if (u < 3) { if (u < -o.grip - 4) return 0; if (u < -o.grip) return Math.hypot(u + o.grip + 1.5, v) < 2.7 ? G[up > 0 ? 3 : 1] : 0; if (u < 0) return av < 1.5 ? H[mod(Math.floor(u), 3) === 0 ? 1 : 2] : 0; return av < o.guard ? G[av > o.guard - 2 ? 4 : up > 0 ? 3 : 1] : 0; }
    if (u > L) return 0; const tip = o.bend ? (L - u) / 9 : (L - u) / 11, w = W0 * Math.min(1, tip) * (o.bend ? 0.8 + 0.35 * u / L : 1); if (av > w) return 0;
    if (hash2(Math.floor(u / 3), v < 0 ? 1 : 2, 5) > 0.86 && av > w - 1.4 && tip > 1) return 0;                                       // 缺口
    if (hot && (av > w - 1.5 || Math.abs(v) < 0.8)) return cHex(av < 1 ? '#ffe0a0' : hash2(Math.floor(u / 2), Math.floor(o.t * 8), 3) > 0.4 ? '#ff9a4a' : '#d8502a');
    if (o.bend) return S[v * (o.flip ? -1 : 1) > w - 1.8 ? 4 : v * (o.flip ? -1 : 1) < -w + 1.6 ? 0 : 2];
    return av < 0.9 ? S[0] : av > w - 1.3 ? (up > 0 ? cHex(fl ? '#ffffff' : '#f3e6cc') : S[3]) : S[up > 0 ? 3 : 1];
  });
};
// 手：肩膀 → 手肘 → 手；bend 手肘往哪邊凸幾格
const tombArm = (q, sx, sy, hx, hy, bend, w, C1, C2) => { const mx = (sx + hx) / 2, my = (sy + hy) / 2, L = Math.hypot(hx - sx, hy - sy) || 1, ex = mx - (hy - sy) / L * bend, ey = my + (hx - sx) / L * bend; q.limb([[sx, sy, w], [ex, ey, w * 0.82]], C1); return q.limb([[ex, ey, w * 0.86], [hx, hy, w * 0.66]], C2); };

// 走路：wk 第幾步 0～7（照走了多遠算，腳踩著的時候不在地上滑）；腳前後擺 st 格、往前那隻抬 up 格，踩下去身體沉一下
const TOMB_STEP = 8, tombWk = d => mod(Math.floor(d / 11), TOMB_STEP);
const stepPose = (P, wk, st, up) => { const a = wk / TOMB_STEP * TAU, F = P.f || [-9, 10], m = (F[0] + F[1]) / 2, sw = Math.round(Math.cos(a) * 2); return Object.assign({}, P, { f: [m - Math.cos(a) * st, m + Math.cos(a) * st], lf: [-Math.max(0, Math.sin(a)) * up, -Math.max(0, -Math.sin(a)) * up], y: (P.y || 0) + (Math.abs(Math.cos(a)) > 0.8 ? 1 : 0), R: [P.R[0] + sw, P.R[1]], L: P.L && [P.L[0] - sw, P.L[1]], H: P.H && [P.H[0] - sw, P.H[1]] }); };

// ================= 墓王 =================
// x、y 上半身移幾格、kn 膝蓋彎幾格、f 兩隻腳的 x、h 頭移幾格、R 握刀的手、L 另一隻手（沒寫＝兩手握刀）、s 刀朝哪、sb 刀在身體後面、cape 披風往後飄幾格、air 離地
const PI2 = Math.PI / 2, KING_POSE = {
  idle:  { R: [23, -36], L: [-21, -33], s: 0.66, cape: 0 },
  walk:  { R: [24, -38], L: [-20, -34], s: 0.5, cape: -4, f: [-12, 13] },
  w1:    { x: -6, y: 3, kn: 3, f: [-15, 11], h: [2, 1], R: [-14, -56], s: -2.55, sb: 1, cape: 3 },          // 三段斬第一下：刀扛到背後
  c1:    { x: 8, y: 5, kn: 5, f: [-17, 17], h: [3, 1], R: [33, -36], s: 0.22, cape: -13 },
  w2:    { x: 4, y: 5, kn: 4, f: [-13, 15], h: [-1, 1], R: [-10, -26], s: 2.75, sb: 1, cape: -3 },
  c2:    { x: 6, y: 1, kn: 2, f: [-15, 15], h: [2, -1], R: [31, -52], s: -0.62, cape: -10 },
  w3:    { x: -3, y: -3, f: [-13, 12], h: [-1, -1], R: [2, -90], s: -PI2 - 0.5, sb: 1, cape: 2 },           // 第三下：高高舉過頭，停久一點
  c3:    { x: 11, y: 12, kn: 9, f: [-20, 18], h: [3, 3], R: [35, -21], s: 0.42, cape: -14 },
  aim:   { x: -5, y: 9, kn: 8, f: [-20, 15], h: [4, 2], R: [-6, -40], s: -0.04, cape: 2 },                 // 直衝：壓低、刀尖對準
  dash:  { x: 13, y: 9, kn: 6, f: [-26, 14], h: [5, 1], R: [40, -42], s: 0.0, cape: -24 },
  call:  { x: 0, y: -2, h: [0, -2], R: [20, -34], L: [-24, -78], s: PI2 - 0.02, cape: 0, stuck: 1 },                  // 落碑：刀插地上、一隻手往上抓
  wave:  { x: -7, y: 5, kn: 5, f: [-18, 13], h: [3, 1], R: [-19, -31], s: 2.35, sb: 1, cape: 4 },          // 劍氣：刀拖在身後蓄
  waved: { x: 9, y: 0, kn: 2, f: [-17, 16], h: [2, -1], R: [28, -66], s: -1.05, cape: -14 },
  leap:  { x: 0, y: 2, kn: -4, f: [-16, -4], h: [2, 1], R: [-2, -88], s: -2.5, sb: 1, cape: -16, up: 1 },
  chop:  { x: 9, y: 17, kn: 13, f: [-20, 19], h: [3, 4], R: [29, -17], s: 0.62, cape: -10 },
  howl:  { x: 0, y: -2, h: [-1, -3], R: [31, -60], L: [-30, -60], s: -1.2, cape: 6, open: 1 },
  daze:  { x: 3, y: 22, kn: 20, f: [-16, 12], h: [6, 8], R: [25, -28], L: [-17, -14], s: PI2, cape: 0, limp: 1, stuck: 1 },
};
function kingBody(q, act, ph, fl, t, wk) {
  const A0 = KING_POSE[act] || KING_POSE.idle, A = wk == null ? A0 : stepPose(A0, wk, 12, 6), C = h => tone(h, fl), iron = C(TOMB_C.iron), gold = C(TOMB_C.gold), bone = C(TOMB_C.bone), cl = C(ph > 2 ? '#3a3340' : TOMB_C.cloak), x = A.x || 0, y = A.y || 0, kn = A.kn || 0, F = A.f || [-9, 10], sk = A.up ? 1 : 0, hot = ph > 2;
  const wob = v => A.cape * v * v + Math.sin(t * 3 + v * 4) * 1.6 * v, smoke = (X, Y, v) => ph > 1 && v > 0.42 && BAYER[(Math.floor(Y) & 3) * 4 + (Math.floor(X) & 3)] < (v - 0.42 + 0.12 * Math.sin(X * 0.5 + t * 4)) * 1.6;   // 第二段起：披風下半散成黑煙
  // 披風
  q.shape(-50, -64, 42, 4, (X, Y) => { const top = -61 + y, v = (Y - top) / (2 - top); if (v < 0 || v > 1) return 0; const cx = x * (1 - v) - 3 + wob(v), w = 15 + 9 * v + (A.cape < -8 ? 3 * v : 0), u = (X - cx) / w; if (Math.abs(u) > 1) return 0; const hem = 1 - 0.09 * (mod(Math.floor(X / 3) * 7, 5) / 4) - 0.03; if (v > hem || smoke(X, Y, v)) return 0;
    if (ph < 2 && v > hem - 0.07) return gold[u < 0 ? 2 : 1]; if (ph > 1 && v > 0.3 + 0.08 * Math.sin(X * 0.6)) return fl ? cl[2] : cHex(v > 0.62 ? '#0e1018' : '#171b2c'); return cl[cIdx(0.5 + 0.26 * Math.sin(u * 8 + v * 2) - 0.2 * Math.abs(u) - 0.18 * v)]; });
  const sw = () => tombBlade(q, A.R[0] + x, A.R[1] + y, A.s, { len: 74, w: 4.8, grip: 15, guard: 10, fl, hot, t, floor: A.stuck ? 5 : null });
  if (A.sb) sw();
  const Ls = [-13 + x, -56 + y], Rs = [14 + x, -56 + y], R = [A.R[0] + x, A.R[1] + y], two = !A.L, L = two ? [R[0] - Math.cos(A.s) * 9, R[1] - Math.sin(A.s) * 9] : [A.L[0] + x, A.L[1] + y];
  const hand = (hx, hy) => q.ell(hx, hy, 3.5, 3.3, bone, { n: 0.1 });
  if (A.sb) { tombArm(q, ...Rs, ...R, A.R[0] < 0 ? 5 : -6, 4.6, iron, bone); hand(...R); }
  tombArm(q, ...Ls, ...L, L[1] < Ls[1] ? -5 : 6, 4.6, iron, bone); hand(...L); if (!two && A.L[1] < -50) for (const d of [-3, 0, 3]) q.limb([[L[0] + d * 0.7, L[1] - 2, 1], [L[0] + d * 1.4, L[1] - 7, 0.7]], bone);
  // 腳：鐵靴、膝蓋
  F.forEach((fx, i) => { const hx = (i ? 6 : -6) + x * 0.5, hy = -27 + kn, lift = A.lf ? A.lf[i] : A.up ? (i ? -10 : -3) : 0, my = (hy + lift) / 2 - 1, mx = (hx + fx) / 2 + 3; q.limb([[hx, hy, 5.2], [mx, my, 4.2]], C('#3a3c46')); q.limb([[mx, my, 4.4], [fx, -5 + lift, 3.8]], iron); q.ell(mx, my, 4, 3.8, gold, { n: 0.08 }); q.poly([[fx - 4, -6 + lift], [fx + 4, -6 + lift], [fx + 8, lift], [fx - 4, lift]], iron); });
  // 下襬：一條一條的甲片＋中間一條破布
  for (const [a, w] of [[-10, 6], [10, 6]]) q.poly([[a - w + x * 0.7, -33 + y * 0.8], [a + w + x * 0.7, -33 + y * 0.8], [a * 1.25 + w + x * 0.5, -17 + kn], [a * 1.25 - w + x * 0.5, -16 + kn]], iron, { tex: (u, v) => stripes(v, 3, 0.25, -0.3) + (v > 0.86 ? 0.3 : 0) });
  q.shape(-10, -36, 14, 0, (X, Y) => { const v = (Y + 34 - y * 0.8) / 27; if (v < 0) return 0; const cx = 1 + x * (0.7 - 0.3 * v) + A.cape * 0.25 * v, u = (X - cx) / (5.5 + v); if (Math.abs(u) > 1 || v > 1 - 0.14 * (mod(Math.floor(X) * 3, 5) / 4)) return 0; return Math.abs(u) > 0.76 ? gold[2] : cl[cIdx(0.66 - 0.2 * v - 0.2 * u)]; });
  // 胸甲：腰那段空的，看得到肋骨、脊椎
  q.dx = x; q.dy = y; q.limb([[0, -44, 2.2], [0, -32, 2.2]], bone); for (const i of [0, 1]) q.limb([[-9 + i * 2, -44 + i * 4, 1.2], [0, -42 + i * 4, 1.4], [9 - i * 2, -44 + i * 4, 1.2]], bone); q.poly([[-11, -36], [11, -36], [12, -31], [-12, -31]], gold, { n: 0.08, tex: (u, v) => (Math.abs(u) < 0.16 ? 0.35 : 0) + stripes(u + 1, 4, 0.16, -0.3) });
  q.poly([[-15, -61], [15, -61], [13, -49], [7, -43], [0, -41], [-7, -43], [-13, -49]], iron, { n: 0.16, tex: (u, v) => (Math.abs(u) < 0.05 ? 0.3 : 0) + (v > 0.55 && Math.abs(u) > 0.35 ? -0.12 : 0), paint: (u, v, X, Y) => {
    if (hot && !fl) for (const [a, b, m] of [[-0.35, 0.5, 0], [0.4, -0.7, 2]]) { const d = Math.abs(u - a - b * (v - 0.5) - 0.1 * Math.sin(v * 10 + m)); if (d < 0.13) return ripAt(d, 0.07, t); } const e = Math.hypot(X, Y + 52); return Math.abs(e - 4.6) < 0.8 ? gold[Y < -52 ? 4 : 2] : 0; } });
  for (const s of [-1, 1]) if (!(s > 0 && A.sb)) { q.ell(s * 15.5, -58, 8.2, 6.6, iron, { n: 0.14, tex: (u, v) => stripes(v + 1, 2, 0.2, -0.3) }); q.limb([[s * 9, -62, 1.1], [s * 15, -65, 1.2], [s * 22, -60, 1]], gold); q.limb([[s * 17, -64, 1.6], [s * 21, -72, 0.6]], bone); }
  if (A.sb) { q.ell(15.5, -58, 8.2, 6.6, iron, { n: 0.14, tex: (u, v) => stripes(v + 1, 2, 0.2, -0.3) }); q.limb([[9, -62, 1.1], [15, -65, 1.2], [22, -60, 1]], gold); }
  q.shape(-14, -68, 14, -57, (X, Y) => { const u = X / 13, e = (Y + 62) / 5; return u * u + e * e > 1 - 0.3 * hash2(Math.floor(X / 2), 3, 7) ? 0 : C('#8a8378')[cIdx(0.7 - 0.4 * e + rough(X, Y, 4) * 1.2)]; });   // 毛領
  // 頭＋王冠
  q.dx = x + (A.h ? A.h[0] : 0); q.dy = y + (A.h ? A.h[1] : 0); const e = skull(q, h => tone(h, fl), 3, -73, 8.8, { fl }, 0, { body: '#d2c29e' }); if (A.open) q.px(2, -66, 7, 5, '#1e1612');
  const gb = -79; q.poly([[-7, gb - 3], [12, gb - 3], [11, gb + 2], [-6, gb + 2]], gold, { n: 0.06, tex: (u, v) => (v > 0.7 ? -0.3 : 0) }); [[-6, 6], [-1, 9], [4, 7], [8, 10], [12, 6]].forEach(([a, h], i) => { if (ph > 2 && (i === 1 || i === 4)) h = 2; q.limb([[a, gb - 2, 1.7], [a + (i - 2) * 0.5, gb - 2 - h, 0.7]], gold, { l: i % 2 ? 0.2 : 0 }); }); q.px(3, gb - 2, 3, 3, fl ? '#ffffff' : '#3a5a86').px(3, gb - 2, 1, 1, '#c8d8f0');
  const ec = ['#ffb04a', '#cfdcff', '#ff7a3a'][ph - 1], ex = e[0], ey = e[1]; q.eye(ex, ey, ec, ph > 2 ? 3 : 2, A.limp); q.eye(ex - 7, ey, ec, ph > 2 ? 3 : 2, A.limp);
  const head = [q.dx + 3, q.dy - 78]; q.dx = q.dy = 0;
  if (!A.sb) { sw(); tombArm(q, ...Rs, ...R, R[1] < Rs[1] ? 5 : -5, 4.6, iron, bone); q.dx = x; q.dy = y; q.ell(15.5, -58, 8.2, 6.6, iron, { n: 0.14, tex: (u, v) => stripes(v + 1, 2, 0.2, -0.3) }); q.limb([[9, -62, 1.1], [15, -65, 1.2], [22, -60, 1]], gold); q.dx = q.dy = 0; if (two) hand(...L); hand(...R); }
  return head;
}
const KING_PIX = () => new Pix(130, 176, 60), kingFr = t => mod(Math.floor(t * 6), 12);
const kingSprite = (act, ph, fl, fr, wk) => spriteOf(`K|${act}|${ph}|${fl ? 1 : 0}|${wk == null ? fr : 'w' + wk}`, 90 / CFG.VIEW.worldPx, (q => g => { if (!q) { q = KING_PIX(); kingBody(q, act, ph, fl, (wk == null ? fr / 6 : wk / TOMB_STEP * TAU / 3), wk); } q.to(g); })(null));
// 影子：同一個姿勢的剪影。全黑、裡面看不到甲和骨頭，只有一圈冷藍的邊和兩顆白眼；腳散成煙，沒有白邊、沒有血條
const SHADE_C = ['#0a0b14', '#12141f', '#1b2033'], shadeSprite = (act, fr, k = 1) => spriteOf(`KS|${act}|${fr}|${k}`, 90 / CFG.VIEW.worldPx, (q => g => {
  if (!q) { const s = KING_PIX(); kingBody(s, act, 1, false, fr / 6); q = KING_PIX(); const { w, h, b, oy } = s, on = i => b[i] >>> 24, lum = i => (b[i] & 255) + (b[i] >> 8 & 255) + (b[i] >> 16 & 255), rim = cHex('#7f92cc'), rim2 = cHex('#3c4870'), C = SHADE_C.map(cHex);
    for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const p = j * w + i; if (!on(p)) continue; const Y = j - oy, d = clamp((Y + 26) / 26, 0, 1), wave = d + 0.25 * Math.sin(i * 0.5 + fr); if (Y > -26 && BAYER[(j & 3) * 4 + (i & 3)] < wave * 0.95 - 0.12) continue; if (k < 1 && BAYER[(j & 3) * 4 + (i & 3)] > k) continue;
      const edge = !on(p - 1) || !on(p + 1) || !on(p - w) || !on(p + w); q.b[p] = edge ? (Y > -22 || (on(p - w) && on(p - 1)) ? rim2 : rim) : lum(p) < 60 ? C[0] : C[lum(p) > 360 ? 2 : 1]; }
    const A = KING_POSE[act] || KING_POSE.idle, x = (A.x || 0) + (A.h ? A.h[0] : 0), y = (A.y || 0) + (A.h ? A.h[1] : 0); q.dx = x; q.dy = y; q.px(-2, -74, 4, 2, '#e8eeff').px(5, -74, 4, 2, '#e8eeff').px(-3, -75, 3, 1, '#e8eeff').px(8, -75, 3, 1, '#e8eeff'); q.dx = q.dy = 0; } q.to(g);
})(null));
// 墓碑（落碑）：高的一塊，刻著冠；st 0 好的、1 剩底座
const steleSprite = st => spriteOf(`stele|${st}`, 60 / CFG.VIEW.worldPx, g => { const q = new Pix(40, 90, 20), S = tone('#70747e'), D = tone('#4c4f58'); if (!st) q.shape(-16, -66, 16, 2, (X, Y) => { const top = -60 + (X * X) / 26 - 5; if (Y < top || Y > 0 || Math.abs(X) > 14.5) return 0; if (X > 11) return D[2]; const e = Y - top; let l = 0.6 - 0.02 * X + rough(X, Y, 8) * 0.7 - (Y + 60) * 0.003; if (e < 2.5) l += 0.35; if (Math.abs(X + 1) < 9.5 && Math.abs(Math.abs(X + 1) - 8.5) < 0.8 && Y > -50 && Y < -12) l -= 0.35; return S[cIdx(l)]; });
  if (!st) { const c = '#33353d'; for (const [a, b, w, h] of [[-6, -38, 11, 3], [-6, -43, 2, 5], [-2, -45, 3, 7], [3, -43, 2, 5], [-5, -30, 9, 1], [-5, -26, 9, 1], [-5, -22, 6, 1]]) q.px(a, b, w, h, c); }
  q.poly([[-19, -8], [19, -8], [21, 2], [-21, 2]], D, { n: 0.2, tex: (u, v) => (v < 0.25 ? 0.4 : 0) }); if (st) q.poly([[-14, -13], [-6, -17], [-1, -12], [6, -15], [12, -10], [12, -7], [-14, -7]], S, { n: 0.3 }); q.to(g); });

// ================= 斷頭將軍 =================
// 同墓王的寫法。H 拿頭的那隻手（沒寫頭在手上就 no: 1）；頭 = 'hand' 時畫在 H 下面
const GEN_POSE = {
  idle: { R: [17, -21], H: [-17, -24], s: 0.95 }, walk: { R: [18, -22], H: [-17, -25], s: 0.8, f: [-9, 10] },
  w1: { x: -4, y: 2, f: [-11, 9], R: [-12, -37], H: [-19, -21], s: -2.7, sb: 1 }, c1: { x: 5, y: 3, f: [-13, 13], R: [24, -23], H: [-16, -28], s: 0.15 },
  w3: { x: -3, y: -1, f: [-10, 10], R: [4, -57], H: [-20, -24], s: -2.2, sb: 1 }, c3: { x: 7, y: 8, f: [-15, 14], R: [25, -13], H: [-17, -31], s: 0.45 },
  wind: { x: -4, y: 1, f: [-11, 8], R: [15, -20], H: [-17, -56], s: 1.0 }, toss: { x: 6, y: 3, f: [-12, 13], R: [-14, -22], H: [24, -37], s: 2.5, sb: 1, no: 1 },
  grope: { x: 3, y: 2, f: [-8, 11], R: [-13, -18], H: [24, -30], s: 2.5, no: 1, sb: 1 }, reel: { x: -3, y: 1, f: [-11, 9], R: [-15, -38], H: [18, -34], s: -2.6, no: 1, sb: 1 }, flail: { x: 4, y: 3, f: [-13, 12], R: [22, -28], H: [-20, -34], s: -0.1, no: 1 },
  aim: { x: -5, y: 6, f: [-15, 10], R: [-9, -26], H: [-18, -20], s: 0.02, sb: 0 }, lunge: { x: 9, y: 6, f: [-18, 12], R: [28, -26], H: [-14, -30], s: 0.0 },
  howl: { x: 0, y: -1, R: [24, -40], H: [-19, -52], s: -1.1 }, daze: { x: 3, y: 13, f: [-10, 11], R: [17, -11], H: [-17, -9], s: 0.5, no: 1 },
};
// 將軍的頭：頭盔、紅棕盔纓、鬍子；x、y 頭的中心
function genHead(q, x, y, fl, mad, t, up) {
  const C = h => tone(h, fl), br = C(TOMB_C.bronze), hair = C(TOMB_C.hair), dx = q.dx, dy = q.dy; q.dx = dx + x; q.dy = dy + y;
  q.limb([[-2, -9, 1.8], [-8, -13, 2.6], [-14, -10 + (mad ? Math.sin(t * 8) * 1.5 : 0), 1.8], [-17, -5, 0.8]], hair); q.ell(0, 0, 7.4, 7.6, C(mad ? '#7e8474' : TOMB_C.skin), { n: 0.14 });
  q.poly([[-3, 4], [6, 4], [5, 9], [1, 13], [-3, 9]], C('#4a4038'), { n: 0.3 }); q.px(2, 4, 5, mad ? 3 : 1, '#1e1210');
  q.poly([[-8, -1], [-7, -7], [-2, -11], [4, -10], [8, -5], [8, -2]], br, { n: 0.14, tex: (u, v) => (v > 0.8 ? 0.3 : 0) + (Math.abs(u) < 0.08 ? 0.3 : 0) }); q.poly([[-8, -2], [-4, -2], [-4, 6], [-9, 7]], br, { tex: (u, v) => stripes(v, 3, 0.3, -0.35) }); q.px(-1, -13, 3, 3, fl ? '#ffffff' : TOMB_C.gold);
  q.px(1, -1, 7, 2, '#1e1612'); q.eye(5, -1, mad ? '#ff7a3a' : '#ffcf4a', 2); q.px(1, -1, 2, 2, mad ? '#ff7a3a' : '#ffcf4a'); if (!up) q.px(-3, 9, 7, 1, '#5a1a1a'); q.dx = dx; q.dy = dy;
}
function genBody(q, act, fl, t, rage, head, wk) {
  const A0 = GEN_POSE[act] || GEN_POSE.idle, A = wk == null ? A0 : stepPose(A0, wk, 9, 4), C = h => tone(h, fl), br = C(rage ? '#7a5038' : TOMB_C.bronze), cl = C(TOMB_C.cloth), ir = C('#5e5c5c'), x = A.x || 0, y = A.y || 0, F = A.f || [-6, 7], R = [A.R[0] + x, A.R[1] + y], H = [A.H[0] + x, A.H[1] + y];
  const scale = (u, v, X, Y) => { const r = mod(Math.floor(Y), 4); return (r === 3 ? -0.34 : r === 0 ? 0.2 : 0) + (r < 3 && mod(Math.floor(X), 3) === 0 ? -0.1 : 0); }, sw = () => tombBlade(q, ...R, A.s, { len: 40, w: 3.4, grip: 9, guard: 4.4, bend: 0.13, fl, col: '#8a8c90', flip: 0, t });
  q.poly([[-9 + x, -42 + y], [5 + x, -43 + y], [2, -6], [-17 - x * 0.6, -4], [-14, -14]], C('#4c4648'), { n: 0.2, tex: (u, v) => (v > 0.93 ? -0.3 : 0) + 0.12 * Math.sin(u * 7) });   // 破披風
  if (A.sb) { sw(); tombArm(q, 8 + x, -40 + y, ...R, A.R[0] < 0 ? 3 : -4, 3.4, br, C('#5e6050')); q.ell(...R, 2.5, 2.4, C(TOMB_C.skin)); }
  const near = A.H[0] > 0; const left = () => { tombArm(q, -8 + x, -40 + y, ...H, H[1] < -44 ? -3 : 4, 3.4, br, C('#5e6050')); q.ell(...H, 2.6, 2.5, C(TOMB_C.skin)); if (near && A.no) for (const d of [-2, 0, 2]) q.px(H[0] + 2, H[1] + d - 1, 3, 1, C(TOMB_C.skin)[3]); }; if (!near) left();
  F.forEach((fx, i) => { const hx = (i ? 4 : -4) + x * 0.5, l = A.lf ? A.lf[i] : 0; q.limb([[hx, -18 + y * 0.6, 3.8], [(hx + fx) / 2 + 2, -10 + y * 0.3 + l * 0.6, 3.2], [fx, -4 + l, 2.8]], cl); q.poly([[fx - 3, -8 + l], [fx + 3, -8 + l], [fx + 6, l], [fx - 3, l]], ir); });
  q.dx = x; q.dy = y; for (const a of [-7, 0, 7]) q.poly([[a - 4, -25], [a + 4, -25], [a * 1.2 + 4.6, -11 + Math.abs(a) * 0.1], [a * 1.2 - 4.6, -11 + Math.abs(a) * 0.1]], br, { tex: scale });
  q.poly([[-9, -44], [9, -44], [10, -34], [8, -24], [-8, -24], [-10, -34]], br, { n: 0.14, tex: scale, paint: rage && !fl ? (u, v) => { for (const [a, b, m] of [[-0.3, 0.6, 0], [0.45, -0.5, 2]]) { const d = Math.abs(u - a - b * (v - 0.5) - 0.1 * Math.sin(v * 9 + m)); if (d < 0.16) return ripAt(d, 0.085, t); } return 0; } : null });
  q.poly([[-9, -28], [9, -28], [9, -24], [-9, -24]], C(TOMB_C.lace), { n: 0.1 }); q.limb([[4, -26, 1.4], [6, -18, 1.8], [5, -13, 1]], C(TOMB_C.lace)); q.ell(0, -36, 3.6, 3.6, ir, { n: 0.06 });
  for (const s of [-1, 1]) { q.ell(s * 10, -41, 6, 5, br, { tex: scale }); q.limb([[s * 5, -45, 0.9], [s * 10, -46, 1], [s * 15, -42, 0.8]], C(TOMB_C.gold)); }
  // 脖子：斷口，一圈領甲＋露出來的骨頭
  q.ell(0, -45.5, 6, 3, ir, { n: 0.08 }); q.ell(0, -46.5, 4, 2, ['#2a0c10', '#4c1414', '#6a1c1c', '#7e2a26', '#8e3a30'].map(cHex), { n: 0.2 }); q.px(-1, -49, 3, 2, C(TOMB_C.bone)[2]).px(-1, -49, 2, 1, C(TOMB_C.bone)[4]).px(-4, -46, 2, 1, '#a84a3a').px(3, -45, 1, 3, '#5a1a1a'); q.dx = q.dy = 0;
  if (!A.sb) { sw(); tombArm(q, 8 + x, -40 + y, ...R, -4, 3.4, br, C('#5e6050')); q.ell(...R, 2.5, 2.4, C(TOMB_C.skin)); } if (near) left();
  if (!A.no && head) { const up = H[1] < -48; q.limb([[H[0], H[1], 1.2], [H[0], H[1] + (up ? 5 : 6), 1.4]], C(TOMB_C.hair)); genHead(q, H[0], H[1] + (up ? 15 : 14), fl, false, t, 0); }
  return null;
}
const genSprite = (act, fl, fr, rage, head, wk) => spriteOf(`G|${act}|${fl ? 1 : 0}|${wk != null ? 'w' + wk : rage ? fr % 6 : 0}|${rage ? 1 : 0}${head ? 1 : 0}`, 60 / CFG.VIEW.worldPx, (q => g => { if (!q) { q = new Pix(80, 112, 20); q.s = 1.15; genBody(q, act, fl, fr / 6, rage, head, wk); } q.to(g); })(null));
const genHeadSprite = (fl, mad, fr, face) => spriteOf(`GH|${fl ? 1 : 0}|${mad ? 1 : 0}|${mad ? fr % 6 : 0}`, 24 / CFG.VIEW.worldPx, (q => g => { if (!q) { q = new Pix(30, 36, 16); q.s = 1.3; genHead(q, 0, -12, fl, mad, fr / 6, 0); } q.to(g); })(null));

// ---------- 畫一隻（在 upright 裡叫；(x, y) 腳底） ----------
//   o：act 姿勢、a 朝哪（只看左右）、id、fl 閃白、up 離地（世界單位）、wk 走路第幾步（tombWk(走了多遠)，沒在走不給）
//   king：ph 第幾段 1～3；shade：k 站起來多少 0～1；gen：rage 換兇了、head 頭在手上；ghead：mad 正在瞪；stele：broke 碎了只剩底座
const TOMB_TOP = { king: 118, gen: 94, ghead: 54 };   // 血條離腳底多高（headUp）；影子、墓碑沒有血條
const TOMB_SHADOW = { king: [48, 21, 0.35], gen: [27, 12, 0.35], ghead: [13, 7, 0.35], stele: [30, 14, 0.4] };   // 影子自己沒有影子：腳就散在地上
const TOMB_ART = {
  king: (o, fr) => kingSprite(o.act, o.ph || 1, o.fl, fr, o.wk), shade: (o, fr) => shadeSprite(o.act, fr, Math.ceil((o.k == null ? 1 : o.k) * 4) / 4),
  gen: (o, fr) => genSprite(o.act, o.fl, fr, o.rage, o.head, o.wk), ghead: (o, fr) => genHeadSprite(o.fl, o.mad, fr), stele: o => steleSprite(o.broke ? 1 : 0),
};
function drawTomb(ctx, type, x, y, o) {
  const S = TOMB_SHADOW[type], up = o.up || 0; if (S) pxShadow(ctx, x + (type === 'stele' ? 4 : 0), y, S[0] - up * 0.15, S[1] - up * 0.07, S[2]);
  ctx.save(); ctx.translate(x, y - up); if (type !== 'stele' && Math.cos(o.a || 0) < 0) ctx.scale(-1, 1); blit(ctx, TOMB_ART[type](o, kingFr(W.t + (o.id || 0) * 0.3)), 0, 0); ctx.restore();
}
