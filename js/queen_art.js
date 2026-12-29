// 墓穴蛛后的圖：一格一格畫，跟 char_art.js 同一套 Pix、tone、spriteOf
//   一眼認得出：八隻細長的腳、膝蓋比頭高；肚子翹在背後、上面一顆骨白的骷髏；頭上金的陪葬冠、披一條破的絲紗
//   蟲母＝矮、土黃的大卵袋、甲蟲腳；小怪「墓穴蜘蛛」＝紫褐色一小團、紅沙漏。王的眼睛：第一段淡紫、第二段紅、第三段白亮
'use strict';
// 姿勢（單位：格，朝右）：c 胸、h 頭（再加）、ab 肚子 [x, y, 轉]、j 牙開幾格、kh 膝蓋高幾格、sp 腳往外幾倍、up 腳縮起來 0～1、n／f 近、遠側前腳（肘、中、尖，從腳根算；null＝不畫，另外畫伸出去那隻）
const QUEEN_POSE = {
  rest:   { c: [0, 0],    h: [0, 0],   ab: [0, 0, 0],       j: 0, kh: 0,   sp: 1,    up: 0, n: [[8, 15], [25, 7], [33, 25]],     f: [[14, -20], [25, -9], [22, 9]] },
  rage:   { c: [2, -4],   h: [3, 0],   ab: [0, -4, 0.12],   j: 4, kh: 5,   sp: 1.06, up: 0, n: [[10, 13], [32, -3], [50, -22]],    f: [[14, -26], [30, -36], [46, -24]] },
  // 吐網：頭往後仰、嘴邊一團絲 → 往前甩出去
  gather: { c: [-5, -2],  h: [-5, -5], ab: [3, 5, -0.1],    j: 5, kh: 0,   sp: 1,    up: 0, n: [[6, 16], [22, 12], [28, 28]],     f: [[15, -14], [25, -14], [23, -2]] },
  spit:   { c: [6, 2],    h: [8, 1],   ab: [2, -5, 0.14],   j: 9, kh: -2,  sp: 1.02, up: 0, n: [[8, -10], [10, 4], [2, 16]],        f: [[10, -10], [14, 4], [8, 14]] },
  // 繃線：吊在線上往後扯
  pull:   { c: [-10, -4], h: [-3, -5], ab: [-1, 10, -0.24], j: 6, kh: 6,   sp: 0.94, up: 0, n: [[14, 10], [34, -4], [48, -20]],    f: [[16, -16], [32, -20], [46, -24]] },
  pull2:  { c: [-12, -3], h: [-3, -6], ab: [-1, 12, -0.27], j: 7, kh: 5,   sp: 0.95, up: 0, n: [[13, 9], [32, -6], [45, -23]],     f: [[15, -16], [31, -21], [44, -25]] },
  cut:    { c: [6, 3],    h: [5, 4],   ab: [2, -4, 0.16],   j: 3, kh: -4,  sp: 1.06, up: 0, n: [[2, 8], [-4, 24], [-16, 32]],       f: [[10, 4], [6, 20], [-4, 30]] },
  // 前腳連刺
  rear:   { c: [-6, -9],  h: [-2, -3], ab: [2, 11, -0.22],  j: 6, kh: 6,   sp: 1,    up: 0, n: [[2, -28], [18, -50], [38, -56]],    f: [[14, -28], [32, -46], [50, -46]] },
  hitN:   { c: [6, 2],    h: [4, 3],   ab: [0, -4, 0.12],   j: 3, kh: -2,  sp: 1.04, up: 0, n: null,                               f: [[12, -28], [30, -46], [48, -46]] },
  hitF:   { c: [6, 2],    h: [4, 3],   ab: [0, -4, 0.12],   j: 3, kh: -2,  sp: 1.04, up: 0, n: [[2, -28], [18, -50], [38, -56]],    f: null },
  hitB:   { c: [10, 6],   h: [5, 6],   ab: [0, -8, 0.2],    j: 5, kh: -6,  sp: 1.08, up: 0, n: null,                               f: null },
  // 吊上去：蹲 → 收腳往上 → 砸下來
  coil:   { c: [0, 14],   h: [0, 2],   ab: [0, 9, -0.1],    j: 0, kh: 10,  sp: 1.12, up: 0, n: [[12, -8], [22, 0], [22, 14]],       f: [[14, -8], [25, 0], [24, 12]] },
  hang:   { c: [0, -6],   h: [2, 5],   ab: [6, -10, 0.5],   j: 4, kh: 0,   sp: 1,    up: 0.75, n: [[14, -4], [20, 12], [10, 22]],   f: [[16, -4], [22, 10], [14, 20]] },
  slam:   { c: [2, 17],   h: [3, 5],   ab: [0, 14, 0.05],   j: 5, kh: 14,  sp: 1.2,  up: 0, n: [[16, -8], [30, 0], [38, 10]],       f: [[16, -10], [32, -4], [42, 4]] },
  // 孵小蜘蛛：抬頭叫、前腳往兩邊張
  call:   { c: [-3, -7],  h: [-2, -8], ab: [0, 5, -0.12],   j: 9, kh: 4,   sp: 1,    up: 0, n: [[-10, -26], [-8, -46], [4, -62]],   f: [[16, -24], [32, -38], [48, -52]] },
  // 滿地網：肚子翹到頭上往天上噴
  tail:   { c: [4, 9],    h: [3, 4],   ab: [12, -20, 0.8],  j: 2, kh: 4,   sp: 1.1,  up: 0, n: [[12, -4], [20, 6], [20, 18]],       f: [[14, -4], [24, 5], [24, 16]] },
  tail2:  { c: [4, 11],   h: [3, 5],   ab: [12, -17, 0.76], j: 2, kh: 3,   sp: 1.11, up: 0, n: [[12, -4], [20, 6], [20, 17]],       f: [[14, -4], [24, 5], [24, 15]] },
  // 喘：頭垂到地上、肚子也垂下來
  pant:   { c: [1, 13],   h: [2, 13],  ab: [-2, 18, -0.1],  j: 5, kh: 5,   sp: 1.1,  up: 0, n: [[13, -4], [22, 6], [24, 18]],       f: [[15, -4], [25, 5], [27, 15]] },
  gasp:   { c: [1, 8],    h: [2, 9],   ab: [-2, 9, -0.06],  j: 3, kh: 4,   sp: 1.08, up: 0, n: [[13, -7], [22, 3], [23, 19]],       f: [[15, -7], [25, 3], [26, 16]] },
  // 倒下（線斷摔下來、暈條滿、死）：往後翻，八隻腳朝天縮起來
  reel:   { c: [-6, -8],  h: [-7, -7], ab: [-2, 6, -0.3],   j: 8, kh: 4,   sp: 0.95, up: 0.3, n: [[-6, -24], [-2, -44], [14, -56]], f: [[14, -22], [26, -38], [44, -44]] },
  flop:   { c: [2, 25],   h: [6, 15],  ab: [-4, 36, 0.1],   j: 8, kh: 0,   sp: 1,    up: 1, n: [[10, -26], [22, -30], [16, -16]],   f: [[16, -22], [28, -24], [24, -10]] },
  flop2:  { c: [2, 23],   h: [6, 13],  ab: [-4, 34, 0.1],   j: 5, kh: 0,   sp: 1,    up: 1, n: [[10, -28], [24, -34], [20, -18]],   f: [[16, -24], [31, -28], [28, -13]] },
};
// 每招每一段：[第幾秒, 姿勢]，中間照比例帶過去（跟 BROOD_ACT 同一種寫法）
const QUEEN_ACT = {
  spit:   { wind: [[0, 'rest'], [0.2, 'gather'], [0.42, 'gather'], [0.5, 'spit'], [0.68, 'spit'], [0.8, 'rest']] },
  line:   { wind: [[0, 'rest'], [0.15, 'gather'], [0.3, 'pull'], [0.45, 'pull2'], [0.6, 'pull'], [0.75, 'pull2'], [0.9, 'pull'], [1.05, 'pull2'], [1.2, 'pull'], [1.35, 'pull2'], [1.5, 'pull']], rec: [[0, 'cut'], [0.12, 'cut'], [0.26, 'pant'], [0.44, 'gasp'], [0.6, 'pant'], [0.74, 'gasp'], [0.8, 'rest']] },
  stab:   { wind: [[0, 'rest'], [0.2, 'rear'], [0.45, 'rear']], s0: [[0, 'hitN'], [0.14, 'hitN'], [0.24, 'rear'], [0.35, 'rear']], s1: [[0, 'hitF'], [0.14, 'hitF'], [0.24, 'rear'], [0.35, 'rear']], rec: [[0, 'hitB'], [0.2, 'hitB'], [0.34, 'pant'], [0.5, 'gasp'], [0.6, 'rest']] },
  hang:   { wind: [[0, 'rest'], [0.16, 'coil'], [0.28, 'coil'], [0.34, 'hang'], [0.7, 'hang']], fall: [[0, 'hang']], rec: [[0, 'slam'], [0.18, 'slam'], [0.34, 'pant'], [0.52, 'gasp'], [0.6, 'rest']] },
  hatch:  { wind: [[0, 'rest'], [0.22, 'call'], [0.9, 'call'], [1.1, 'rest']] },
  rain:   { wind: [[0, 'rest'], [0.2, 'tail'], [0.27, 'tail2'], [0.34, 'tail'], [0.41, 'tail2'], [0.48, 'tail'], [0.55, 'tail2'], [0.62, 'tail'], [0.86, 'tail'], [1, 'rest']] },
  drop:   { rec: [[0, 'reel'], [0.12, 'reel'], [0.26, 'flop'], [0.34, 'flop2'], [0.42, 'flop'], [0.62, 'flop2'], [0.8, 'coil'], [0.95, 'rest']] },
  down:   { down: [[0, 'rest'], [0.1, 'reel'], [0.17, 'reel'], [0.32, 'flop'], [0.4, 'flop2'], [0.48, 'flop'], [0.9, 'flop'], [1.2, 'flop2'], [1.6, 'flop'], [1.95, 'flop'], [2.2, 'coil'], [2.33, 'coil'], [2.5, 'rest']] },
};
const QUEEN_FPS = 15, QUEEN_STEP = 60;   // 走一輪（8 張）往前多少
const queenMix = (A, B, q) => { const mx = (a, b) => (a == null || b == null ? (q < 0.5 ? a : b) : Array.isArray(a) ? a.map((v, j) => mx(v, b[j])) : a + (b - a) * q), o = {}; for (const k in A) o[k] = mx(A[k], B[k]); return o; };
function queenPose(id, st, k, rage) {
  const R0 = n => QUEEN_POSE[n === 'rest' && rage ? 'rage' : n], L = QUEEN_ACT[id] && QUEEN_ACT[id][st]; if (!L) return R0('rest');
  const t = k / QUEEN_FPS; let i = 0; while (i + 1 < L.length && L[i + 1][0] <= t + 1e-6) i++;
  return L[i + 1] ? queenMix(R0(L[i][1]), R0(L[i + 1][1]), (t - L[i][0]) / (L[i + 1][0] - L[i][0])) : R0(L[i][1]);
}
// 顏色：三段各一組
const QUEEN_COL = [
  { sac: '#565c78', body: '#444a62', head: '#3a3e54', leg: '#4a506a', eye: '#d6a8ff' },
  { sac: '#62506e', body: '#4c405a', head: '#40364c', leg: '#4c4a62', eye: '#ff5a6a' },
  { sac: '#40303e', body: '#36283a', head: '#2c2030', leg: '#443e54', eye: '#fff0c8' },
];
// 撐地的六隻腳：[腳根, 膝蓋, 腳尖, 走路差幾拍, 遠側]
const QUEEN_LEG = [
  [[2, -44], [-46, -82], [-70, -8], 0.5, 1], [[8, -46], [22, -90], [26, -14], 0, 1], [[14, -46], [52, -84], [72, -10], 0.5, 1],
  [[0, -34], [-50, -50], [-68, 6], 0, 0], [[8, -36], [6, -74], [4, 12], 0.5, 0], [[14, -38], [40, -76], [50, 7], 0, 0],
];
const QUEEN_BONE = '#cfc3a6', QUEEN_GOLD = '#c89a3c', QUEEN_SILK = '#b4b0a8';
// 肚子上的骷髏：u、v 是肚子的比例座標。回傳 0 沒有、1 骨頭、2 洞
const queenSkull = (u, v) => { const x = (u + 0.08) / 0.62, y = (v + 0.12) / 0.62, d = x * x + (y + 0.1) * (y + 0.1) * 1.1;
  const jaw = Math.abs(x) < 0.52 && y > 0.4 && y < 1.12; if (d > 1 && !jaw) return 0;
  if ((Math.abs(x) - 0.42) ** 2 / 0.085 + (y - 0.06) ** 2 / 0.1 < 1) return 2; if (Math.abs(x) < 0.13 - (0.62 - y) * 0.3 && y > 0.36 && y < 0.62) return 2;
  if (jaw && y > 0.76 && mod(x * 3.2 + 0.5, 1) < 0.24) return 2; return 1; };
const queenRip = (d, w, beat) => (d > w ? 0 : cHex(d > w * 0.62 ? '#2a0c10' : d > w * 0.28 ? '#d8502a' : beat > 0.5 ? '#ffe0a0' : '#ff9a4a'));
function queenBody(phase, fl, act, down) {
  const [id, st, n] = act.split('/'), k = +(n == null ? st : n), move = id === 'walk', idle = id === 'idle', t = k / 8, p2 = phase > 1, p3 = phase > 2, P = n == null ? QUEEN_POSE[p3 ? 'rage' : 'rest'] : queenPose(id, st, k, p3), L = QUEEN_COL[phase - 1];
  const q = new Pix(100, 178, 18), C = h => tone(h, fl), bob = move ? (k % 4 < 2 ? 0 : -1) : idle ? Math.round(Math.sin(t * Math.PI) * 1.1) : 0, beat = 0.5 + 0.5 * Math.sin((idle ? t : k / 7.5) * Math.PI * (p3 ? 6 : 2));
  const cx = Math.round(P.c[0]), cy = Math.round(P.c[1]) + bob, dark = fl ? C('#1a120f')[0] : cHex('#120e14');
  // 一節腳：黑邊只描在身體上面，靠上一條亮
  const stick = (A, c) => { const [x0, y0] = A[0], [x1, y1] = A[A.length - 1], l = Math.hypot(x1 - x0, y1 - y0) || 1, s = (y0 - y1) * 0.6 + (x1 - x0) > 0 ? 1 : -1, nx = s * (y1 - y0) / l, ny = -s * (x1 - x0) / l, b0 = q.b.slice();
    for (const [col, w, o, add] of [[dark, 1, 0, 1], [c[1], 1, 0, 0], [c[2], 0.8, 0.2, 0], [c[4], 0.28, 0.55, 0]]) { q.limb(A.map(([x, y, r]) => [x + nx * r * o, y + ny * r * o, r * w + add]), [col, col, col, col, col], { sep: 0 }); if (add) q.b.forEach((v, i) => { if (!b0[i]) q.b[i] = 0; }); } };
  const leg = ([h, kn, ft, ph, back], i) => {
    const c = C(back ? '#2e3044' : L.leg), b = C(back ? '#8a806c' : QUEEN_BONE), a = [h[0] + cx, h[1] + cy], dir = Math.sign(kn[0] - h[0]) || 1; let F = [8 + (ft[0] - 8) * P.sp, ft[1]], K0 = [kn[0] + cx * 0.5, kn[1] + cy * 0.45 - P.kh];
    if (move) { const p = (k / 8 + ph) % 1, sw = p >= 0.5, A0 = 15; F[0] += sw ? lerp(-A0, A0, (p - 0.5) * 2) : lerp(A0, -A0, p * 2); if (sw) F[1] -= Math.sin((p - 0.5) * 2 * Math.PI) * 9; K0[0] += (F[0] - ft[0]) * 0.4; K0[1] -= sw ? 4 : 0; }
    // 縮起來：膝蓋往外、腳尖往上收到肚子上
    const w = down ? 0 : Math.sin(k * 1.3 + i * 2) * (id === 'drop' || id === 'down' ? 3 : 0), U = [a[0] + dir * (24 + (i % 3) * 5), a[1] - 26 - (i % 3) * 4 + w], V = [a[0] + dir * (5 + (i % 3) * 3), a[1] - 46 + (i % 2) * 6 + w];
    K0 = [lerp(K0[0], U[0], P.up), lerp(K0[1], U[1], P.up)]; F = [lerp(F[0], V[0], P.up), lerp(F[1], V[1], P.up)];
    const m = [lerp(K0[0], F[0], 0.5) + dir * 3 * (1 - P.up), lerp(K0[1], F[1], 0.5)];
    stick([[...a, 3.6], [...K0, 2.7]], c); stick([[...K0, 2.9], [...m, 2.3], [...F, 0.7]], c);
    q.ell(K0[0], K0[1], 3.1, 2.8, b, { n: 0 }); const e = [lerp(m[0], F[0], 0.55), lerp(m[1], F[1], 0.55)]; q.limb([[...e, 1.5], [...F, 0.6]], b, { sep: 0 });
    if (!back) for (const z of [0.3, 0.62]) q.px(Math.round(lerp(a[0], K0[0], z)) - 1, Math.round(lerp(a[1], K0[1], z)) - 1, 2, 2, c[4]); };
  const arm = back => { const Q = back ? P.f : P.n; if (!Q) return; const c = C(back ? '#343650' : L.leg), b = C(back ? '#a0957c' : QUEEN_BONE), a = [(back ? 24 : 18) + cx, (back ? -46 : -38) + cy], [e, m, z] = Q.map(([x, y]) => [a[0] + x, a[1] + y]);
    stick([[...a, 4], [...e, 3.2]], c); stick([[...e, 3.2], [...m, 2.6]], c); stick([[...m, 2.6], [...z, 0.8]], b); q.ell(e[0], e[1], 3.4, 3, b, { n: 0 }); };
  QUEEN_LEG.forEach((l, i) => { if (l[4]) leg(l, i); }); arm(1);
  // 肚子：翹在背後，骨白的骷髏；第二段背上爬小蜘蛛；第三段裂開透火光
  const ax = -28 + cx + P.ab[0], ay = -72 + cy + P.ab[1] + (idle ? Math.round(Math.sin(t * Math.PI + 1)) : 0), rot = 0.32 + P.ab[2], sac = C(L.sac), bone = C(p3 ? '#b8a68c' : QUEEN_BONE), RX = 30, RY = 25;
  q.limb([[cx + 4, cy - 42, 6], [ax + 14, ay + 8, 6]], C(L.body));
  q.limb([[ax - 26 * Math.cos(rot), ay - 26 * Math.sin(rot), 5], [ax - 35 * Math.cos(rot), ay - 35 * Math.sin(rot) , 2]], C(L.body));
  q.ell(ax, ay, RX, RY, sac, { rot, n: 0.14, tex: (u, v) => (Math.abs(Math.sin(u * 5.2 + v * v * 1.4)) < 0.1 ? -0.2 : 0), paint: (u, v, X, Y) => { if (fl) return 0;
    if (p3) { const d = Math.abs(u + 0.08 + 0.16 * Math.sin(v * 7) + 0.06 * Math.sin(v * 19)), e = Math.abs(v - 0.34 + 0.14 * Math.sin(u * 8)), r = queenRip(d, 0.15 * (1 - v * v), beat) || (u > -0.05 && u < 0.8 ? queenRip(e, 0.1 * (0.85 - u), beat) : 0) || (u < -0.05 && u > -0.8 ? queenRip(Math.abs(v + 0.12 - 0.12 * Math.sin(u * 9)), 0.1 * (0.85 + u), beat) : 0); if (r) return r; }
    const s = queenSkull(u, v); if (s === 2) return p2 && !p3 ? cHex(beat > 0.5 ? '#a83040' : '#6a1c2a') : cHex(p3 ? '#5a1a18' : '#1c1a28'); if (s) return bone[cIdx(0.62 - 0.4 * v - 0.16 * u + rough(X, Y, 4) * 0.3)]; return 0; } });
  if (p2) for (let i = 0; i < 5; i++) { const a = -2.5 + i * 0.42 + Math.sin((idle ? t * Math.PI / 2 : k * 0.4) + i * 2) * 0.1, x = Math.round(ax + Math.cos(a) * (RX - 1)), y = Math.round(ay + Math.sin(a) * (RY - 1)) - 2, c = C('#6a4a5c'); q.px(x - 4, y + 1, 9, 1, c[1]).px(x - 3, y - 2, 1, 6, c[1]).px(x + 3, y - 2, 1, 6, c[1]); q.ell(x, y, 3, 2.6, c); q.px(x + 1, y - 1, 1, 1, fl ? '#ffffff' : '#ff5a6a'); }
  // 胸、絲紗
  q.ell(8 + cx, -42 + cy, 19, 14, C(L.body), { n: 0.18, tex: (u, v) => (Math.abs(mod(u * 2.2 + v * v * 0.4, 1) - 0.5) < 0.08 ? -0.3 : 0), paint: p3 && !fl ? (u, v) => queenRip(Math.abs(v - 0.1 + 0.2 * Math.sin(u * 6)), 0.13 * (1 - u * u), beat) : null });
  const hx = 28 + cx + Math.round(P.h[0]), hy = -48 + cy + Math.round(P.h[1]), silk = C(QUEEN_SILK), sway = Math.sin((idle ? t : k / 4) * Math.PI) * 1.2;
  const vb = X => cy - 34 + (p2 ? 0 : 6) - mod(Math.floor(X / 2) * 7, 9) + sway + (X - cx) * -0.1;   // 紗的下緣：破成一條一條
  q.shape(cx - 26, hy - 16, hx + 2, cy - 18, (X, Y) => { const u = (X - (cx - 26)) / (hx + 2 - cx + 26), top = lerp(cy - 52, hy - 13, Math.pow(clamp(u, 0, 1), 0.8)) - Math.sin(u * Math.PI) * 5; if (u < 0 || u > 1 || Y < top || Y > vb(X)) return 0; if ((p2 ? hash2(Math.floor(X / 4), Math.floor(Y / 5), 8) > 0.78 : hash2(Math.floor(X / 4), Math.floor(Y / 5), 8) > 0.93)) return 0;
    const s = mod(X * 0.32 + Y * 0.1, 1) < 0.3 ? -0.26 : 0; return silk[cIdx(0.72 - (Y - top) / 60 + s)]; });
  QUEEN_LEG.forEach((l, i) => { if (!l[4]) leg(l, i); });
  // 頭：牙、八隻眼、金冠
  const jaw = Math.round(P.j * 0.7 + (idle ? Math.sin(t * Math.PI * 2) * 0.7 : 0)), fang = C(QUEEN_BONE), hc = C(L.head);
  q.limb([[hx + 7, hy + 5, 3.6], [hx + 14 + jaw * 0.4, hy + 9 + jaw * 0.3, 3.2], [hx + 12 + jaw, hy + 20, 0.8]], C('#9a8c74')); q.ell(hx, hy, 13, 11.5, hc, { n: 0.14 });
  q.limb([[hx + 3, hy + 7, 4], [hx + 8 - jaw * 0.3, hy + 12, 3.4], [hx + 5 - jaw * 0.5, hy + 24, 0.8]], fang); if (P.j > 4) q.ell(hx + 9, hy + 10, 3, 2 + jaw * 0.4, ['#1a0c0c', '#2a0c10', '#4c1414', '#6a1c1c', '#6a1c1c'].map(cHex), { n: 0 });
  const gold = C(QUEEN_GOLD), G = [[-11, 7, 0], [-6, 11, 0], [0, 15, 1], [6, 11, 0], [11, 7, 0]];   // 冠：一圈金箍、五根尖；第三段斷掉前面兩根
  G.forEach(([x, l, gem], i) => { const w = p3 && i > 2 ? 4 : l; q.limb([[hx + x * 0.9, hy - 9, 2.6], [hx + x * 1.15 - 1, hy - 10 - w, p3 && i > 2 ? 1.8 : 0.6]], gold, { l: i < 2 ? 0.06 : -0.1 }); });
  q.poly([[hx - 12, hy - 11], [hx + 11, hy - 11], [hx + 12, hy - 6], [hx - 13, hy - 6]], gold, { n: 0.06, tex: (u, v) => (v > 0.75 ? -0.3 : 0) }); q.px(hx - 1, hy - 10, 3, 3, fl ? '#ffffff' : p3 ? '#ff9a4a' : '#8a3a9a').px(hx - 1, hy - 10, 1, 1, '#f0d8ff');
  const ec = L.eye; for (const [x, y, z] of [[3, -3, 3], [9, -2, 3], [-3, -2, 2], [0, 2, 2], [6, 3, 1], [-6, 1, 1]]) q.eye(hx + x, hy + y, ec, z, down);
  arm(0); return q;
}
const QUEEN_FRAME = 200, queenSprite = (r, phase, fl, act, down, q) => spriteOf(`Q|${phase}|${fl ? 1 : 0}${down ? 1 : 0}|${act}`, r * 2.2, g => { (q = q || queenBody(phase, fl, act, down)).to(g); }, { frame: frameBox(QUEEN_FRAME).map((v, i) => v + (i === 3 ? 1 : 0)) });   // spriteOf 會叫兩次，圖只算一次；翻過來時肚子比腳低 1 格
// 嘴巴、尾巴、兩隻前腳尖在哪（格，朝右）：絲從這裡出來
const queenAt = (act, phase) => { const [id, st, n] = act.split('/'), P = n == null ? QUEEN_POSE[phase > 2 ? 'rage' : 'rest'] : queenPose(id, st, +n, phase > 2), [cx, cy] = P.c, rot = 0.32 + P.ab[2];
  return { mouth: [40 + cx + P.h[0], -34 + cy + P.h[1]], tail: [-28 + cx + P.ab[0] - 36 * Math.cos(rot), -72 + cy + P.ab[1] - 36 * Math.sin(rot)], head: [28 + cx + P.h[0], -48 + cy + P.h[1]], hand: P.n ? [18 + cx + P.n[2][0], -38 + cy + P.n[2][1]] : [40, -40] }; };
const queenFrame = (id, st, t) => { const L = QUEEN_ACT[id][st]; return `${id}/${st}/${Math.max(0, Math.min(Math.floor(t * QUEEN_FPS + 1e-6), Math.ceil(L[L.length - 1][0] * QUEEN_FPS)))}`; };
