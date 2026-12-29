// DECKSTRIKE · golem_art.js：拼骨巨像的圖（畫面規範「拼骨巨像」）：一格一格畫，跟 char_art.js 同一套 Pix、tone、spriteOf。本體、手分開兩種圖
//   一眼認得出：沒有腳，從一堆骨頭裡長出上半身；胸口是空的（肋骨像籠子，裡面塞骷髏）；肩膀插著一把長骨頭；兩隻大手不連在身上
//   巨蟲＝土褐一長條；墓王＝鐵灰、有腳有斗篷。巨像＝灰白的骨頭、最寬
'use strict';
const GOLEM_COL = [
  { bone: '#b3ac9c', old: '#8b8475', rag: '#5c3a30', in: '#17110e', eye: '#d6a8ff' },
  { bone: '#a59b8c', old: '#7a7164', rag: '#6a302a', in: '#1c0e0e', eye: '#ff5a6a' },
  { bone: '#978a7a', old: '#665c50', rag: '#5a2a22', in: '#5a1c10', eye: '#fff0c8' },
];
const golemFire = beat => (beat > 0.5 ? '#ffb45a' : '#ff8a3a');
// 一根長骨頭：中間細、兩頭鼓
const boneSeg = (q, a, b, w, C, o = {}) => { const m = (u, r) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), r]; q.limb([m(0, w * 1.25), m(0.16, w * 0.85), m(0.5, w * 0.72), m(0.84, w * 0.85), m(1, w * 1.2)], C, { n: 0.1, ...o }); };
// 一顆骷髏（正面）。r 半寬；lit＝眼睛的顏色（沒有＝黑洞）；jaw 下巴開幾格；tilt 往哪歪
const boneSkull = (q, x, y, r, C, o = {}) => {
  const f = o.face || 0, hole = cHex(o.hole || '#14100e'), j = o.jaw || 0; if (!o.nojaw) { q.poly([[x - r * 0.52 + f, y + r * 0.6 + j], [x + r * 0.52 + f, y + r * 0.6 + j], [x + r * 0.4 + f, y + r * 1.12 + j], [x - r * 0.4 + f, y + r * 1.12 + j]], C, { n: 0.1 }); if (j > 1) q.poly([[x - r * 0.44 + f, y + r * 0.5], [x + r * 0.44 + f, y + r * 0.5], [x + r * 0.4 + f, y + r * 0.66 + j], [x - r * 0.4 + f, y + r * 0.66 + j]], C, { sep: 0, paint: () => hole }); }
  q.ell(x, y, r, r * 0.86, C, { n: 0.12 }); q.poly([[x - r * 0.6 + f, y + r * 0.3], [x + r * 0.6 + f, y + r * 0.3], [x + r * 0.5 + f, y + r * 0.92], [x - r * 0.5 + f, y + r * 0.92]], C, { sep: 0, n: 0.1 });
  for (const s of [-1, 1]) q.ell(x + f * 1.3 + s * r * 0.4, y + r * 0.18, r * 0.27, r * 0.3, C, { sep: 0, paint: () => hole }); q.poly([[x + f * 1.5, y + r * 0.38], [x + f * 1.5 + r * 0.14, y + r * 0.64], [x + f * 1.5 - r * 0.14, y + r * 0.64]], C, { sep: 0, paint: () => hole });
  if (r > 6) for (let i = -2; i <= 2; i++) q.px(Math.round(x + f + i * r * 0.2), Math.round(y + r * 0.76), 1, Math.max(2, Math.round(r * 0.2)), hole);
  if (o.lit) { const n = r > 12 ? 3 : r > 7 ? 2 : 1; for (const s of [-1, 1]) q.px(Math.round(x + f * 1.3 + s * r * 0.4 - n / 2), Math.round(y + r * 0.18 - n / 2), n, n, o.lit); }
};
// 姿勢：b 上半身 [x, y]、h 頭（再加）、j 下巴、o 肋骨張開 0～1、s 肩膀 [左, 右] 抬幾格、k 垮掉 0～1
const GOLEM_POSE = {
  rest: { b: [0, 0], h: [0, 0], j: 0, o: 0, s: [0, 0], k: 0 }, rage: { b: [0, -2], h: [2, 1], j: 5, o: 0.25, s: [-3, -3], k: 0 },
  lift: { b: [-3, -4], h: [-2, -4], j: 3, o: 0, s: [-10, 0], k: 0 }, drop: { b: [4, 6], h: [4, 5], j: 6, o: 0, s: [10, 2], k: 0 },
  lift2: { b: [0, -7], h: [0, -6], j: 6, o: 0.1, s: [-13, -13], k: 0 }, drop2: { b: [0, 8], h: [0, 8], j: 8, o: 0, s: [10, 10], k: 0 },
  suck: { b: [0, -5], h: [-2, -6], j: 2, o: 0.5, s: [-5, -5], k: 0 }, blow: { b: [3, 3], h: [4, 2], j: 9, o: 1, s: [4, 4], k: 0 },
  pull: { b: [-2, 4], h: [0, 5], j: 3, o: 0, s: [6, 6], k: 0 }, reel: { b: [-4, 2], h: [-7, -3], j: 9, o: 0.4, s: [6, 8], k: 0.25 }, heap: { b: [0, 0], h: [0, 0], j: 3, o: 0.3, s: [0, 0], k: 1 }, heap2: { b: [0, 0], h: [0, 1], j: 2, o: 0.3, s: [0, 0], k: 0.97 },
};
for (const k of ['lift', 'drop', 'pull']) { const q = GOLEM_POSE[k]; GOLEM_POSE[k + 'R'] = Object.assign({}, q, { b: [-q.b[0], q.b[1]], s: [q.s[1], q.s[0]] }); }   // 右手那邊
const golemMix = (A, B, q) => { const m = (a, b) => (Array.isArray(a) ? a.map((v, i) => m(v, b[i])) : a + (b - a) * q), o = {}; for (const k in A) o[k] = m(A[k], B[k]); return o; };
const golemPose = p => (Array.isArray(p) ? golemMix(golemPose(p[0]), golemPose(p[1]), p[2]) : typeof p === 'string' ? GOLEM_POSE[p] : p);
// 骨頭堆：w 半寬、h 高。一根一根長骨頭＋幾顆骷髏，前面的蓋後面的
const golemHeap = (q, w, h, L, C, O, seed, lit) => {
  q.poly([[-w, 4], [-w * 0.8, -h * 0.4], [-w * 0.4, -h * 0.86], [0, -h], [w * 0.4, -h * 0.86], [w * 0.8, -h * 0.4], [w, 4], [w * 0.5, 9], [-w * 0.5, 9]], tone('#3a322a'), { n: 0.4 });
  const N = Math.round(w * 0.62), E = []; for (let i = 0; i < N; i++) { const u = hash2(i, seed, 1) * 2 - 1, v = hash2(i, seed, 2), y = 7 - v * (h + 4) * (1 - Math.abs(u) ** 1.7) - 3 * Math.abs(u); E.push([u * w * 0.94, y, i]); } E.sort((a, b) => a[1] - b[1]);
  for (const [x, y, i] of E) { const a = (hash2(i, seed, 3) - 0.5) * 1.7, l = 6 + 6 * hash2(i, seed, 4), D = hash2(i, seed, 5) < 0.5 ? O : C; if (i % 6 === 1) boneSkull(q, x, y - 3, 5.5 + 2 * hash2(i, seed, 6), D, { nojaw: i % 4 === 1, lit: lit && i % 12 === 1 ? lit : 0 }); else boneSeg(q, [x - Math.cos(a) * l, y - Math.sin(a) * l * 0.7], [x + Math.cos(a) * l, y + Math.sin(a) * l * 0.7], 1.9, D); }
};
function golemBody(phase, fl, pose, fr = 0) {
  const q = new Pix(100, 190, 20), P = golemPose(pose), L = GOLEM_COL[phase - 1], T = h => tone(h, fl), C = T(L.bone), O = T(L.old), G = T(L.rag), k = P.k, p3 = phase > 2, t = fr / 8, beat = 0.5 + 0.5 * Math.sin(t * TAU), hole = fl ? '#d8ccb8' : '#14100e', lit = fl ? 0 : L.eye, down = k > 0.6;
  const br = Math.sin(t * TAU) * (down ? 0.6 : 1.2), bx = P.b[0], by = P.b[1] + br + k * 46, inner = fl ? 0 : cHex(p3 ? (beat > 0.5 ? '#7a2814' : '#5a1c10') : L.in);
  if (k < 0.9) golemHeap(q, 44, 30, L, O, O, 3);   // 後面那半堆
  // 背上插的長骨頭（輪廓）：左右各四根，越外面越斜
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const y0 = -78 + by + P.s[s < 0 ? 0 : 1] * 0.7, x0 = bx + s * (24 + i * 7), a = 0.12 + i * 0.27 + k * 0.5, l = [36, 40, 32, 22][i] * (1 - 0.45 * k) * (s > 0 && i === 1 ? 0.55 : 1); boneSeg(q, [x0, y0], [x0 + s * Math.sin(a) * l, y0 - Math.cos(a) * l], 2.7, i % 2 ? O : C); }
  // 脊椎
  for (let i = 0; i < 5; i++) q.ell(bx * i / 5, -18 - i * 6 + by * (i / 5), 7.5, 4.2, i % 2 ? O : C, { n: 0.12 });
  // 胸：黑的洞、裡面塞的骷髏、肋骨
  const X = bx, Y = -60 + by, o = P.o, RX = 37 + 3 * o, RY = 28; q.ell(X, Y, RX, RY, O, { n: 0, paint: (u, v) => (fl ? 0 : v > 0.7 || Math.abs(u) > 0.93 ? 0 : inner) });
  for (const [x, y, r, i] of [[-13, 5, 8.5, 0], [12, 7, 8, 1], [1, -6, 9, 2], [-18, -10, 6.5, 3], [19, -8, 6.5, 4], [0, 14, 7, 5]]) boneSkull(q, X + x, Y + y, r, T(p3 ? '#6e4a3a' : '#5e564b'), { hole: p3 ? '#ff9a4a' : hole, lit: phase === 2 && lit, nojaw: 1 });
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const y = Y - 19 + i * 9.6, w = [31, 38, 40, 36, 27][i], g = 4 + o * (6 + 9 * (1 - Math.abs(i - 2) / 2.4)), dy = o * (i - 2) * 1.6; q.limb([[X + s * g, y + 5 + dy, 2.2], [X + s * w * 0.55, y + 5.5 + dy, 2.8], [X + s * w * 0.92, y + dy, 2.9], [X + s * w, y - 6 + dy, 2.4]], i % 2 ? C : i === 4 ? O : C, { n: 0.12 }); }
  if (o < 0.3) { q.poly([[X - 4, Y - 20], [X + 4, Y - 20], [X + 3, Y + 20], [X, Y + 25], [X - 3, Y + 20]], C, { n: 0.14, tex: (u, v) => stripes(v, 5, 0.18, -0.3) }); } else q.poly([[X - 4, Y - 22], [X + 4, Y - 22], [X + 2, Y - 13], [X - 2, Y - 13]], C);
  // 鎖骨、肩膀：一堆骷髏用破布綁起來（左右不一樣：拼的）
  for (const s of [-1, 1]) { const sy = Y - 23 + P.s[s < 0 ? 0 : 1], sx = X + s * 43; boneSeg(q, [X + s * 5, Y - 24], [sx, sy], 3.8, C); if (s < 0) { boneSkull(q, sx - 6, sy + 5, 8, O, { nojaw: 1, lit: phase > 1 && lit }); q.ell(sx, sy - 2, 14, 10.5, C, { n: 0.2 }); boneSkull(q, sx + 2, sy - 2, 9.5, C, { face: -1, nojaw: 1, lit: phase > 1 && lit }); } else { q.ell(sx + 1, sy, 15, 11.5, C, { n: 0.2 }); q.ell(sx + 3, sy - 1, 8, 5.5, C, { sep: 0, paint: (u, v) => (u * u + v * v < 0.62 ? cHex(hole) : 0) }); for (let i = 0; i < 3; i++) q.limb([[sx + 6 + i * 4, sy + 6 - i * 2, 2], [sx + 9 + i * 5, sy + 13 - i * 2, 0.7]], O); }
    q.poly([[sx - s * 9 - 3, sy - 8], [sx - s * 9 + 3, sy - 9], [sx - s * 7 + 3, sy + 9], [sx - s * 7 - 3, sy + 10]], G, { n: 0.2 }); for (let i = 0; i < 2; i++) q.poly([[sx - s * 8 - 2 + i * 3, sy + 8], [sx - s * 8 + 1 + i * 3, sy + 8], [sx - s * 8 + i * 4 - 1, sy + 17 + i * 4 + br]], G, { sep: 0 }); }
  // 骨頭堆（蓋住下半身）；垮掉時變高，全身塌在裡面
  golemHeap(q, 52 + 10 * k, 26 + 20 * k, L, C, O, 7, phase > 1 && !down ? lit : 0);
  // 頭：低低卡在兩個肩膀中間，少一塊頭蓋骨，兩根斷掉的長獠牙
  const hx = X + 4 * (1 - k) + P.h[0], hy = lerp(Y - 34, -44, k * k) + P.h[1], hc = T(phase === 1 ? '#c4bdac' : phase === 2 ? '#b8ac9c' : '#a89a88'); q.ell(hx - 1, hy + 17, 8, 5, O);
  for (const s of [-1, 1]) q.limb([[hx + 3 + s * 9, hy + 11, 3], [hx + 4 + s * 15, hy + 16 + P.j * 0.4, 2.4], [hx + 4 + s * (s < 0 ? 16 : 14), hy + (s < 0 ? 7 : 13) + P.j * 0.4, s < 0 ? 0.8 : 1.6]], C);
  boneSkull(q, hx, hy, 18, hc, { face: 3 - 2 * k, jaw: P.j * 0.75, lit: down ? 0 : lit, hole: fl ? hole : '#0f0a09' });
  q.poly([[hx - 15, hy - 10], [hx - 8, hy - 17], [hx - 5, hy - 11], [hx - 9, hy - 8], [hx - 11, hy - 5]], C, { sep: 0, paint: () => cHex(hole) }); q.limb([[hx - 5, hy - 11, 0.7], [hx - 1, hy - 7, 0.6], [hx - 2, hy - 3, 0.5]], ['#4a4038', '#4a4038', '#4a4038', '#4a4038', '#4a4038'].map(cHex), { sep: 0 });
  if (p3 && !fl) { const f = cHex(golemFire(beat)); for (const [x, y, w, h] of [[-6, -10, 2, 4], [-4, -7, 2, 4], [-3, -4, 3, 2], [-9, -13, 3, 3], [8, -13, 2, 5], [9, -9, 2, 3]]) q.px(hx + x, hy + y, w, h, f); }
  return q;
}
// ---------- 手 ----------
// 姿勢都畫右手，左手翻面。每根手指：[根, 關節, 關節, 尖]；palm 手掌橢圓；arm 斷掉的前臂往哪
const GOLEM_HAND = {
  // 飄在身體旁邊：手背朝人、手指垂著
  hang: { palm: [0, -40, 19, 16], F: [[[-13, -32], [-19, -20], [-17, -9], [-13, -2]], [[-5, -28], [-8, -13], [-6, -2], [-2, 5]], [[5, -28], [5, -12], [6, -1], [8, 5]], [[13, -31], [16, -18], [16, -8], [16, -1]]], thumb: [[-17, -44], [-28, -36], [-29, -25], [-24, -18]], arm: [[4, -54], [9, -78]] },
  // 張開在頭上、砸下去、卡在地上：從斜上方看，手指往前張開
  over: { palm: [0, -22, 24, 15], F: [[[-17, -17], [-34, -18], [-45, -10], [-49, 0]], [[-7, -11], [-18, -3], [-25, 6], [-28, 14]], [[6, -10], [7, 1], [7, 11], [7, 20]], [[17, -14], [31, -6], [38, 4], [40, 13]]], thumb: [[21, -27], [36, -32], [45, -27], [50, -18]], arm: [[2, -34], [7, -64]] },
  flat: { palm: [0, -15, 25, 14], F: [[[-17, -11], [-36, -14], [-49, -5], [-54, 1]], [[-7, -5], [-20, 1], [-29, 10], [-32, 16]], [[6, -4], [8, 6], [8, 16], [8, 21]], [[17, -8], [33, -2], [42, 8], [45, 14]]], thumb: [[21, -20], [38, -27], [49, -21], [54, -14]], arm: [[2, -27], [8, -58]] },
  // 貼著地往右掃：手刀朝前、手指往後拖
  wipe: { palm: [4, -22, 18, 20], F: [[[4, -36], [-10, -45], [-23, -43], [-33, -37]], [[0, -26], [-16, -31], [-30, -28], [-40, -22]], [[2, -15], [-14, -16], [-28, -12], [-38, -7]], [[6, -6], [-8, -3], [-20, 2], [-29, 6]]], thumb: [[14, -10], [20, 0], [12, 7], [3, 9]], arm: [[12, -36], [30, -60]] },
  // 合掌：豎起來、手心朝左（右手），手指往上微微彎
  clap: { palm: [2, -30, 15, 21], F: [[[10, -44], [15, -58], [13, -72], [6, -81]], [[4, -48], [7, -65], [4, -81], [-3, -91]], [[-3, -47], [-2, -64], [-6, -79], [-12, -88]], [[-9, -42], [-10, -56], [-14, -68], [-19, -75]]], thumb: [[-9, -26], [-20, -32], [-23, -42], [-20, -49]], arm: [[8, -14], [26, -6]] },
  // 拳頭：槌地
  fist: { palm: [0, -21, 23, 18], F: [[[-15, -22], [-21, -10], [-15, 0], [-9, -4]], [[-6, -20], [-8, -5], [-5, 4], [0, -1]], [[5, -20], [6, -5], [7, 4], [9, -1]], [[14, -22], [19, -9], [17, 0], [15, -4]]], thumb: [[19, -26], [25, -13], [14, -8], [4, -10]], arm: [[2, -36], [6, -68]] },
};
const handMix = (A, B, k) => { const m = (a, b) => (Array.isArray(a) ? a.map((v, i) => m(v, b[i])) : a + (b - a) * k), o = {}; for (const i in A) o[i] = m(A[i], B[i]); return o; };
// hurt 0 好的、1 裂了、2 快碎（斷兩根手指）；stuck＝指尖插在地裡（不畫最後一點，外面再蓋土）
function golemHand(phase, fl, pose, hurt = 0, stuck = 0, fr = 0) {
  const q = new Pix(100, 120, 40), H = Array.isArray(pose) ? handMix(GOLEM_HAND[pose[0]], GOLEM_HAND[pose[1]], pose[2]) : GOLEM_HAND[pose], L = GOLEM_COL[phase - 1], T = h => tone(h, fl), C = T(L.bone), O = T(L.old), G = T(L.rag), hole = cHex(fl ? '#d8ccb8' : '#14100e'), p3 = phase > 2, wob = i => (stuck ? 0 : Math.sin(fr / 8 * TAU + i) * 1.1);
  const [ax, ay] = H.arm[0], [bx, by] = H.arm[1], l = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / l * 4.6, ny = (bx - ax) / l * 4.6; boneSeg(q, [ax + nx, ay + ny], [bx + nx, by + ny], 3.8, O); boneSeg(q, [ax - nx, ay - ny], [lerp(ax, bx, 0.78) - nx, lerp(ay, by, 0.78) - ny], 4.2, C);
  for (const u of [0.3, 0.46]) q.limb([[lerp(ax, bx, u) - nx * 1.9, lerp(ay, by, u) - ny * 1.9, 1.7], [lerp(ax, bx, u + 0.06) + nx * 1.9, lerp(ay, by, u + 0.06) + ny * 1.9, 1.7]], G);
  const finger = (F, i, w) => { const cut = hurt > 1 && (i === 1 || i === 3), P = F.map(([x, y], j) => [x + (j ? wob(i + j) * j * 0.4 : 0), y + (j ? wob(i + j + 1) * j * 0.4 : 0)]), n = cut ? 1 : 3; for (let j = 0; j < n; j++) { const e = P[j + 1], s = P[j]; if (j < 2) boneSeg(q, s, cut ? [lerp(s[0], e[0], 0.75), lerp(s[1], e[1], 0.75)] : e, w - j * 0.6, j === 1 ? O : C); else q.limb([[...s, w - 0.7], [lerp(s[0], e[0], 0.5), lerp(s[1], e[1], 0.5), w - 1.4], [...e, 0.6]], C); }
    for (let j = 1; j <= (cut ? 0 : 2); j++) q.ell(P[j][0], P[j][1] - 0.5, w + 0.5, w * 0.9, C, { n: 0.1 }); if (cut) q.ell(lerp(P[0][0], P[1][0], 0.8), lerp(P[0][1], P[1][1], 0.8), w * 0.7, w * 0.6, C, { sep: 0, paint: () => hole }); };
  const [px, py, rx, ry] = H.palm, back = H === GOLEM_HAND.clap || pose === 'wipe'; if (back) finger(H.thumb, 9, 4.6);
  H.F.forEach((F, i) => finger(F, i, 4.4)); if (!back) finger(H.thumb, 9, 4.8);
  // 手掌：一塊一塊掌骨拼的，手背上卡一顆骷髏
  q.ell(px, py, rx, ry, O, { n: 0.16 }); H.F.forEach((F, i) => boneSeg(q, [lerp(px, F[0][0], 0.1) + (F[0][0] - px) * 0.25, lerp(py, F[0][1], -0.35)], F[0], 4, i % 2 ? C : O)); boneSkull(q, px + (pose === 'wipe' ? 3 : 0), py - ry * 0.12, Math.min(rx, ry) * 0.62, C, { nojaw: 1, lit: phase > 1 && !fl ? L.eye : 0 });
  q.limb([[ax - nx * 1.8, ay - ny * 1.8 + 1, 2.4], [ax + nx * 1.8, ay + ny * 1.8 + 1, 2.4]], G);
  if (hurt || p3) { const n = hurt > 1 ? 11 : hurt ? 9 : 3, W = q.w, dk = cHex('#1a1310'), hot = cHex('#ff8a3a'), on = (X, Y) => { const k = (Math.round(Y) + q.oy) * W + Math.round(X) + q.ox; return k > 0 && q.b[k] >>> 24 ? k : -1; };
    for (let i = 0; i < n; i++) { let x = px + (hash2(i, 3, 1) - 0.5) * rx * 2.2, y = py + (hash2(i, 3, 2) - 0.5) * ry * 1.9, a = hash2(i, 3, 3) * TAU; for (let s = 0; s < (hurt > 1 ? 17 : hurt ? 15 : 10); s++) { a += (hash2(i, s, 4) - 0.5) * 1.5; x += Math.cos(a) * 1.5; y += Math.sin(a) * 1.2; for (const [u, v] of hurt ? [[0, 0], [1, 0], [0, 1]] : [[0, 0]]) { const k = on(x + u, y + v); if (k > 0) q.b[k] = p3 && !fl && !u && !v ? hot : dk; } } } }
  return q;
}
const golemKey = p => (Array.isArray(p) ? `${golemKey(p[0])}>${golemKey(p[1])}>${Math.round(p[2] * 4)}` : p), golemSnap = p => (Array.isArray(p) ? [p[0], p[1], Math.round(p[2] * 4) / 4] : p);
const golemSprite = (ph, fl, pose, fr = 0, q) => spriteOf(`G|${ph}|${fl ? 1 : 0}|${golemKey(pose)}|${fr}`, 120, g => { (q = q || golemBody(ph, fl, golemSnap(pose), fr)).to(g); }, { frame: [100, 100, 190, 20] });
const golemHandSprite = (ph, fl, pose, hurt = 0, stuck = 0, fr = 0, q) => spriteOf(`GH|${ph}|${fl ? 1 : 0}|${golemKey(pose)}|${hurt}|${stuck ? 1 : 0}|${fr}`, 100, g => { (q = q || golemHand(ph, fl, golemSnap(pose), hurt, stuck, fr)).to(g); }, { frame: [100, 100, 120, 40] });
// 開打前先做好的圖（Warm）：每個姿勢、每段、閃白，和姿勢之間的過渡（4 格）
const GOLEM_TWEEN = [['rest', 'lift'], ['rest', 'liftR'], ['rest', 'lift2'], ['lift', 'drop'], ['liftR', 'dropR'], ['lift2', 'drop2'], ['rest', 'suck'], ['suck', 'blow'], ['drop', 'rest'], ['dropR', 'rest'], ['drop2', 'rest'], ['blow', 'rest']], HAND_TWEEN = [['hang', 'over'], ['over', 'flat'], ['hang', 'wipe'], ['hang', 'clap'], ['hang', 'fist'], ['flat', 'hang'], ['wipe', 'hang'], ['clap', 'hang'], ['fist', 'hang']];
function golemWarm() {
  const L = [], B = Object.keys(GOLEM_POSE).filter(k => !['rest', 'rage', 'heap2'].includes(k)); for (const ph of [1, 2, 3]) for (const fl of [false, true]) { for (const k of B) L.push(() => golemSprite(ph, fl, k, 0)); for (let f = 0; f < 8; f++) L.push(() => golemSprite(ph, fl, ph > 2 ? 'rage' : 'rest', f)); }
  for (const ph of [1, 2, 3]) { for (const [a, b] of GOLEM_TWEEN) for (const k of [0.25, 0.5, 0.75]) L.push(() => golemSprite(ph, false, [a === 'rest' && ph > 2 ? 'rage' : a, b === 'rest' && ph > 2 ? 'rage' : b, k], 0)); for (const u of [0, 1, 2]) { for (let f = 0; f < 8; f++) L.push(() => golemHandSprite(ph, false, 'hang', u, 0, f)); for (const k in GOLEM_HAND) for (const st of k === 'hang' || k === 'over' ? [0] : [0, 1]) L.push(() => golemHandSprite(ph, false, k, u, st, 0)); for (const k of ['flat', 'wipe', 'clap', 'fist']) L.push(() => golemHandSprite(ph, true, k, u, 1, 0)); for (const [a, b] of HAND_TWEEN) for (const k of [0.25, 0.5, 0.75]) L.push(() => golemHandSprite(ph, false, [a, b, k], u, 0, 0)); } }
  return L;
}
