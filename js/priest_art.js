// DECKSTRIKE · priest_art.js：熄燈祭司＋能打的吊燈。單位是「格」，(0,0) 在腳底，朝右
//   祭司：滴蠟的白袍、鐵滅燭罩蓋住臉（只看到下巴）、長杖頭掛一個小滅燭罩，罩子底下漏黑火；沒有腳，飄著
'use strict';
const PRIEST_C = { wax: '#c9bd9f', stole: '#2b2733', iron: '#565a66', brass: '#a07c3c', bone: '#cdbd9a', char: '#2a2630' };
// 黑火：裡面全黑，外面一圈亮的。hurt＝會痛（危險紅邊）；沒有＝牠身上的（冷灰白邊）
const BF = { hurt: ['#ffd8c8', '#ff3c5a', '#8a1426'], cold: ['#c4cad4', '#7c8698', '#3e4452'], core: ['#050308', '#0d0912', '#17101e'] };
// 一團黑火：(x, y) 底部中心、w 半寬、h 高、n 第幾格
function blackFlame(q, x, y, w, h, n, kind = 'cold', seed = 0) {
  const E = BF[kind].map(cHex), K = BF.core.map(cHex), F = [[0, 1, 0.62], [-0.52, 0.56 + 0.16 * hash2(n, 1, seed), 0.5], [0.5, 0.64 + 0.16 * hash2(n, 2, seed), 0.48]], inn = (X, Y) => { const k = (y - Y) / h; if (k < -0.14) return 0; for (const [ox, hh, ww] of F) { const v = k / hh; if (v > 1) continue; const u = X - x - ox * w * (1 + 0.25 * k) - Math.sin(v * 4.5 + n * 1.57 + seed + ox) * Math.max(0, v) * w * 0.3, hw = w * ww * (v < 0.22 ? Math.sqrt(Math.max(0, 1 - Math.pow((0.22 - v) / 0.42, 2))) : Math.pow((1 - v) / 0.78, 0.85)); if (Math.abs(u) <= hw) return 1; } return 0; };
  const H = Math.abs(h) * 1.1 + 4; return q.shape(x - w - 5, h > 0 ? y - H : y - 6, x + w + 5, h > 0 ? y + h * 0.16 + 3 : y + H, (X, Y) => { if (!inn(X, Y)) return 0; const o = !inn(X - 1, Y) || !inn(X + 1, Y) || !inn(X, Y - 1) || !inn(X, Y + 1); if (o) return E[0]; const o2 = !inn(X - 2.2, Y) || !inn(X + 2.2, Y) || !inn(X, Y - 2.4) || !inn(X, Y + 2.2); if (o2) return E[1]; if (kind === 'hurt' && (!inn(X - 3.4, Y) || !inn(X + 3.4, Y))) return E[2]; return K[hash2(Math.floor(X / 2), Math.floor(Y / 2) + n, 7) > 0.8 ? 2 : hash2(Math.floor(X / 2), Math.floor(Y / 3) + n, 9) > 0.6 ? 1 : 0]; }, 0);
}
// 滅燭罩：鐵鐘，(x, y) 罩口中心、w 罩口半寬、h 高
function snuffer(q0, x, y, w, h, fl, rot = 0) {
  const rc = Math.cos(rot), rs = Math.sin(rot), RR = w + h * 1.3, q = !rot ? q0 : { shape(a, b, c, d, f) { q0.shape(x - RR, y - RR, x + RR, y + RR, (X, Y) => { const u = X - x, v = Y - y, U = x + u * rc + v * rs, V = y - u * rs + v * rc; return U < a || U > c || V < b || V > d ? 0 : f(U, V); }); return this; } };
  const I = tone(PRIEST_C.iron, fl), B = tone(PRIEST_C.brass, fl), hw = v => w * (v < 0.1 ? 1 : v < 0.62 ? 0.9 - 0.2 * (v - 0.1) / 0.52 : 0.7 * Math.sqrt(Math.max(0, 1 - Math.pow((v - 0.62) / 0.38, 2))));
  q.shape(x - w - 1, y - h - 1, x + w + 1, y + 1, (X, Y) => { const v = (y - Y) / h; if (v < 0 || v > 1) return 0; const r = hw(v), u = (X - x) / r; if (Math.abs(u) > 1) return 0; let l = 0.66 - 0.3 * (u + 0.25) * (u + 0.25) - 0.16 * u + rough(X, Y, 2) * 0.24; if (v > 0.3 && v < 0.34) l -= 0.3; if (v > 0.62 && v < 0.66) l -= 0.26; if (Math.abs(u + 0.42) < 0.1 && v > 0.12) l += 0.26; return I[cIdx(l)]; });
  q.shape(x - w - 2, y - h * 0.13, x + w + 2, y + 1, (X, Y) => { const u = (X - x) / (w + 1); return Math.abs(u) > 1 ? 0 : B[Y < y - h * 0.08 ? 3 : 1]; });
  const R = Math.max(2.4, w * 0.3), yy = y - h - R * 0.7; q.shape(x - R, yy - R, x + R, yy + R, (X, Y) => { const d = Math.hypot(X - x, Y - yy); return d > R || d < R * 0.5 ? 0 : B[Y < yy ? 3 : 1]; }); return q;
}
// x、y 上半身移幾格；T 杖頭、P 握杖的手、L 另一隻手；head 頭移幾格；fire 杖頭的黑火多高；palm 手上的黑火
const PRIEST_POSE = {
  idle:  { T: [31, -112], P: [25, -55], L: [-20, -42], fire: 13 },
  raise: { y: -4, T: [21, -142], P: [18, -84], L: [-30, -94], head: [-2, -2], fire: 24, palm: 15 },            // 天黑：杖高高舉起、另一隻手張開
  throw: { x: 3, T: [-24, -112], P: [-17, -56], L: [37, -66], head: [3, 1], fire: 9, palm: 17 },              // 黑火：手往前送
  blow:  { x: 9, y: 2, land: 1, T: [40, -108], P: [30, -60], L: [-15, -46], head: [9, 5], tilt: 0.3, fire: 34 },   // 吹燈：落地站著（袍子攤在地上），杖伸到燈上面、黑火往下倒
  wind1: { x: -5, T: [-56, -88], P: [-20, -58], L: [22, -60], head: [-2, 0], fire: 22 },                          // 左掃：杖拉到背後
  hit1:  { x: 7, T: [64, -66], P: [30, -54], L: [-22, -56], head: [5, 2], tilt: 0.12, fire: 26 },
  wind2: { x: 5, y: -3, T: [48, -128], P: [26, -74], L: [-24, -60], head: [2, 0], fire: 22 },                     // 右掃：杖舉在前面
  hit2:  { x: 3, T: [-62, -60], P: [-24, -50], L: [26, -52], head: [3, 3], tilt: -0.08, fire: 26 },
  cross: { y: -2, T: [0, -146], P: [8, -62], L: [-8, -58], fire: 26, mid: 1 },                                  // 十字火：杖立在正中間，兩手握
};
function priestBody(q, act, fl, t) {
  const A = PRIEST_POSE[act] || PRIEST_POSE.idle, C = h => tone(h, fl), wx = C(PRIEST_C.wax), st = C(PRIEST_C.stole), br = C(PRIEST_C.brass), bo = C(PRIEST_C.bone), ch = C(PRIEST_C.char), ld = A.land || 0, bob = ld ? 0 : Math.round(Math.sin(t * Math.PI) * 1.4) - 8, x = A.x || 0, y = (A.y || 0) + bob, hd = A.head || [0, 0], n = mod(Math.floor(t * 6), 12), P = [A.P[0] + x, A.P[1] + y], L = [A.L[0] + x, A.L[1] + y], Tp = [A.T[0] + x, A.T[1] + y];
  // 袍底下：黑煙散掉，沒有腳
  if (!ld) q.shape(-30, -24, 30, 8, (X, Y) => { const v = (Y + 22) / 28, w = 24 + 3 * Math.sin(n * 0.52 + v * 3) - v * 8; if (v < 0 || Math.abs(X - 2 * Math.sin(v * 4 + n * 0.52)) > w || BAYER[(Math.floor(Y) & 3) * 4 + (Math.floor(X) & 3)] < (v - 0.55) * 2.1) return 0; return ch[v < 0.5 ? 1 : 0]; }, 0);
  const pole = () => { const wd = C('#3b3640'), dx = Tp[0] - P[0], dy = Tp[1] - P[1], f = (P[1] + 50) / -dy, foot = [P[0] - dx * 0.9, P[1] - dy * 0.9]; q.limb([[foot[0], Math.min(-6, foot[1]), 1.5], [...Tp, 1.5]], wd); for (const k of [0.35, 0.8]) q.ell(P[0] + dx * k, P[1] + dy * k, 2.3, 1.5, br, { n: 0.04 }); const s = A.mid ? 0 : Math.sign(Tp[0]) || 1, hx = Tp[0] + s * 11, hy = Tp[1] + 9 + (A.mid ? -12 : 0);
    if (!A.mid) q.limb([[...Tp, 1.5], [Tp[0] + s * 4, Tp[1] - 6, 1.4], [Tp[0] + s * 10, Tp[1] - 5, 1.3], [hx, hy - 9, 1]], wd); blackFlame(q, hx, hy + 4, 6.6, -A.fire, n, 'cold', 2); snuffer(q, hx, hy + 3, 7, 15, fl); };
  const hand = (X, Y, up) => { q.ell(X, Y, 3, 2.8, bo, { n: 0.06 }); for (const d of [-2.4, 0, 2.4]) q.limb(up ? [[X + d * 0.8, Y - 2, 1], [X + d * 1.5, Y - 7, 0.7]] : [[X + 1, Y + d * 0.5, 1], [X + 5, Y + d, 0.7]], ch); };
  const sleeve = (sx, sy, hx, hy) => { const L0 = Math.hypot(hx - sx, hy - sy) || 1, ux = (hx - sx) / L0, uy = (hy - sy) / L0, nx = -uy, ny = ux, s = nx * 0 + ny > 0 ? 1 : -1, D = hx > sx ? 1 : -1; q.poly([[sx - nx * 5 * D, sy - ny * 5 * D], [hx - nx * 4 * D, hy - ny * 4 * D], [hx + nx * 9 * D + ux * 1, hy + ny * 9 * D + 7], [hx + nx * 7 * D - ux * 6, hy + ny * 7 * D + 11], [sx + nx * 8 * D, sy + ny * 8 * D]], wx, { n: 0.1, tex: (u, v) => stripes(u + 1, 3, 0.16, -0.2) }); q.limb([[hx - ux, hy - uy - 2, 2], [hx - ux * 1, hy + 9, 2.2]], st); };
  const back = A.P[0] < 0; if (back) { pole(); sleeve(-11 + x, -72 + y, P[0], P[1]); hand(...P); }
  // 袍子：窄肩、往下散開；下襬一條一條的蠟往下滴
  const drip = X => { const i = Math.floor((X + 60) / 4), h = hash2(i, 3, 5), u = mod(X + 60, 4) / 4 * 2 - 1; return -7 + (h > 0.45 ? 9 * h * (1 - u * u * 0.9) : 1.5); };
  q.shape(-44, -84 + y, 44, 8, (X, Y) => { const v = (Y - (-80 + y)) / (74 - y); if (v < 0) return 0; const cx = x * (1 - Math.min(1, v)) + Math.sin(t * Math.PI * 0.5 + v * 2) * v * 1.6, w = 12 + 15 * Math.pow(Math.min(1, v), 1.25) + (v > 0.9 ? 1.5 : 0) + ld * 13 * Math.pow(Math.max(0, v - 0.6) / 0.4, 2), u = (X - cx) / w; if (Math.abs(u) > 1 || Y > drip(X - cx) + bob * 0.6 + 3) return 0; let l = 0.58 + 0.2 * Math.sin(u * 8.5 + v * 1.4) * Math.min(1, v * 1.8) - 0.3 * u * u - 0.13 * u + rough(X, Y, 1) * 0.16 - v * 0.12; return wx[cIdx(l)]; });
  // 聖帶：兩條黑布垂到膝蓋，底下繡一支倒過來的火
  for (const s of [-1, 1]) q.poly([[s * 3.2 + x - 2.6, -78 + y], [s * 3.2 + x + 2.6, -78 + y], [s * 7 + x * 0.3 + 4, -21 + y * 0.5], [s * 7 + x * 0.3 - 4, -21 + y * 0.5]], st, { n: 0.08, paint: (u, v) => { if (Math.abs(u) > 0.74 || v > 0.965) return br[2]; if (v > 0.76 && v < 0.93) { const k = (v - 0.76) / 0.17; return Math.abs(u) < 0.5 * (1 - k) + 0.06 ? br[3] : 0; } return v > 0.69 && v < 0.72 ? br[2] : 0; } });
  // 披肩＋燒完的蠟燭：左右各兩支，燭芯黑的、沒有火
  q.shape(-20 + x, -86 + y, 20 + x, -62 + y, (X, Y) => { const u = (X - x) / 18, v = (Y + 84 - y) / 20, top = 0.5 * u * u; if (Math.abs(u) > 1 || v < top || v > 0.78 + 0.2 * Math.cos(u * 3) + 0.1 * (mod(Math.floor(X), 4) < 2 ? 1 : 0)) return 0; return st[cIdx(0.6 - 0.25 * v - 0.14 * u + (v > 0.7 ? 0.16 : 0))]; });
  for (const [cx, h, k] of [[-17, 9, 0], [-12, 13, 1], [12, 11, 2], [17, 7, 3]]) { const X = cx + x, Y = -77 + y + Math.abs(cx) * 0.22; q.poly([[X - 2.2, Y - h], [X + 2.2, Y - h], [X + 2.8, Y + 2], [X - 2.8, Y + 2]], wx, { n: 0.08 }); q.px(X + (k % 2 ? -3 : 2), Y - h + 2, 2, 5, wx[3]); q.px(X - 0.5, Y - h - 3, 1, 3, '#16100c'); }
  if (A.mid) pole();
  // 頭：罩口下面全黑，只露出下巴和一排牙
  q.dx = x + hd[0]; q.dy = y + hd[1]; q.ell(1, -86, 9.4, 7, ['#07060a', '#07060a', '#0b090f', '#0b090f', '#0f0c14'].map(cHex), { n: 0.02 }); q.poly([[-3.4, -86], [8, -86], [7, -79], [4, -76.6], [-1, -77], [-3, -81]], bo, { n: 0.06 }); q.px(-2, -84, 9, 1, '#1a1418'); for (const a of [-1, 1, 3, 5]) q.px(a, -86, 1, 5, '#3a3026');
  snuffer(q, 0, -86, 14, 32, fl, A.tilt); q.dx = q.dy = 0;
  if (!back) { if (A.mid) { sleeve(-12 + x, -72 + y, ...L); hand(...L); sleeve(12 + x, -72 + y, ...P); hand(...P); } else { sleeve(-12 + x, -72 + y, ...L); hand(...L, A.palm); pole(); sleeve(12 + x, -72 + y, ...P); hand(...P); } } else { sleeve(12 + x, -72 + y, ...L); hand(...L); }
  if (A.palm) blackFlame(q, L[0] + (back ? 7 : 0), L[1] - (back ? 2 : 8), A.palm * 0.5, A.palm * 1.25, n, 'cold', 5);
}
// 翻倒：往後坐倒、袍子攤一地，罩子歪掉露出嘴，杖掉在旁邊、黑火滅了。k 0～1 倒下去幾成
function priestDown(q, fl, k, t) {
  const C = h => tone(h, fl), wx = C(PRIEST_C.wax), st = C(PRIEST_C.stole), br = C(PRIEST_C.brass), bo = C(PRIEST_C.bone), ch = C(PRIEST_C.char), wd = C('#3b3640'), br0 = Math.sin(t * Math.PI) * 1.2, hx = lerp(0, -27, k), hy = lerp(-86, -52, k) + br0;
  q.limb([[16, -3, 1.6], [78, -5, 1.5]], wd); for (const x of [30, 58]) q.ell(x, -4, 1.6, 2.4, br, { n: 0.04 }); snuffer(q, 80, -7, 7, 15, fl, 1.5);
  q.limb([[hx + 8, hy + 16, 5], [-44, -12, 4.5], [-50, -5, 4]], wx); q.ell(-52, -3, 3.4, 2.6, bo, { n: 0.06 }); for (const d of [-3, 0, 3]) q.limb([[-54, -3 + d * 0.4, 1], [-59, -1 + d * 0.5, 0.7]], ch);
  const drip = X => { const i = Math.floor((X + 60) / 4), h = hash2(i, 3, 5), u = mod(X + 60, 4) / 4 * 2 - 1; return 1 + (h > 0.45 ? 5 * h * (1 - u * u * 0.9) : 1); };
  q.shape(-46, hy + 6, 46, 9, (X, Y) => { const v = (Y - hy - 8) / (-hy - 8); if (v < 0) return 0; const cx = lerp(hx + 4, 4, Math.min(1, v * 1.15)), w = 13 + 23 * Math.pow(Math.min(1, v), 1.5), u = (X - cx) / w; if (Math.abs(u) > 1 || Y > drip(X - cx)) return 0; return wx[cIdx(0.58 + 0.2 * Math.sin(u * 9 + v * 3) * Math.min(1, v * 1.6) - 0.3 * u * u - 0.12 * u + rough(X, Y, 1) * 0.16 - v * 0.1)]; });
  for (const s of [-1, 1]) q.poly([[hx + 6 + s * 3 - 2.6, hy + 12], [hx + 6 + s * 3 + 2.6, hy + 12], [14 + s * 8 + 5, -2], [14 + s * 8 - 4, 0]], st, { n: 0.08, paint: (u, v) => (Math.abs(u) > 0.74 || v > 0.95 ? br[2] : v > 0.7 && v < 0.74 ? br[2] : 0) });
  q.shape(hx - 18, hy, hx + 22, hy + 24, (X, Y) => { const u = (X - hx - 3) / 18, v = (Y - hy - 2) / 20; return Math.abs(u) > 1 || v < 0.5 * u * u || v > 0.8 + 0.2 * Math.cos(u * 3) ? 0 : st[cIdx(0.6 - 0.25 * v - 0.14 * u + (v > 0.7 ? 0.16 : 0))]; });
  q.limb([[hx + 15, hy + 12, 5], [20, -18, 5], [25, -9, 4.4]], wx); q.ell(28, -6, 3.2, 2.6, bo, { n: 0.06 });
  q.ell(hx + 3, hy + 1, 9.4, 7.5, ['#07060a', '#07060a', '#0b090f', '#0b090f', '#0f0c14'].map(cHex), { n: 0.02 }); q.poly([[hx - 1, hy + 1], [hx + 11, hy - 1], [hx + 11, hy + 8], [hx + 8, hy + 11], [hx + 2, hy + 10]], bo, { n: 0.06 }); q.px(hx + 2, hy + 3, 8, 4, '#14100e'); for (const a of [3, 5, 7]) { q.px(hx + a, hy + 3, 1, 1, bo[3]); q.px(hx + a, hy + 6, 1, 1, bo[3]); }
  snuffer(q, hx - 1, hy, 14, 32, fl, lerp(0, -0.72, k));
}
const priestSprite = (act, fl, fr) => spriteOf(`PR|${act}|${fl ? 1 : 0}|${fr}`, 120 / CFG.VIEW.worldPx, (q => g => { if (!q) { q = new Pix(104, 180, 20); if (act.startsWith('down')) priestDown(q, fl, +act.slice(4) || 0, fr / 6); else priestBody(q, act, fl, fr / 6); } q.to(g); })(null));
const PRIEST_TOP = 134;

// ================= 能打的燈：鐵鍊從天花板吊下來的大燈籠。沒有底座＝看得出不擋路；地上刻一圈＝點亮會照多大 =================
const LANT = { h: 20, r: LAMP.light };   // h 燈底離地幾格
function lantBody(q, lit, n, part) {
  const I = tone(lit ? '#6a5a44' : '#4a4e58'), B = tone(lit ? '#c0924a' : '#5c5448'), y0 = -LANT.h;
  if (part === 'chain') q.shape(-3, y0 - 150, 3, y0 - 44, (X, Y) => { const k = (Y - (y0 - 150)) / 106, m = mod(Math.floor(Y), 8), on = m < 5 ? Math.abs(Math.abs(X) - 1.5) < 0.9 || m === 0 || m === 4 : Math.abs(X) < 1; return !on || BAYER[(Math.floor(Y) & 3) * 4 + (Math.floor(X) & 3)] > k * 1.5 ? 0 : I[m < 2 ? 3 : 2]; }, 0);
  if (part === 'chain') return;
  q.ell(0, y0 - 43, 3, 3, B, { n: 0.04 }); q.poly([[-4, y0 - 42], [4, y0 - 42], [15, y0 - 31], [-15, y0 - 31]], I, { n: 0.1, tex: (u, v) => stripes(u + 1, 3, 0.16, -0.24) }); q.poly([[-17, y0 - 32], [17, y0 - 32], [17, y0 - 28], [-17, y0 - 28]], B, { n: 0.05 });
  // 玻璃：亮＝整塊金黃＋一團大火；熄＝發黑、裡面看得到燒焦的燭芯
  const off = ['#0a0a10', '#101119', '#181a24', '#232632', '#2f3342'], gl = (lit ? ['#b0561c', '#e08a2c', '#ffc054', '#ffe08a', '#fff4c8'].map((c, i) => (i > 2 ? cHex(c) : cPack(cMix(hexRGB(c), hexRGB(off[i]), (1 - lit) * 0.85)))) : off.map(cHex));
  q.shape(-13, y0 - 28, 13, y0 - 3, (X, Y) => { const v = (Y - y0 + 28) / 25, w = 12.5 - 2.5 * v, u = X / w; if (Math.abs(u) > 1 || v < 0 || v > 1) return 0; if (lit) { const fx = X - Math.sin(n * 1.57 + v * 4) * 1.4 * (1 - v), hw = 7 * lit * Math.pow(clamp((v - 1 + lit) / lit * 1.05, 0, 1), 0.8) * (v > 0.85 ? 0.8 : 1), d = Math.abs(fx) / Math.max(0.5, hw); return gl[d < 0.5 && v > 0.3 ? 4 : d < 1 ? 3 : Math.abs(u) > 0.72 ? 1 : 2]; } return gl[Math.abs(u + 0.5 - v * 0.3) < 0.12 ? 4 : Math.abs(u) > 0.7 ? 0 : hash2(Math.floor(X / 3), Math.floor(Y / 3), 4) > 0.7 ? 2 : 1]; });
  if (!lit) q.px(-3, y0 - 9, 6, 6, '#5a5448').px(-3, y0 - 9, 2, 6, '#7a7264').px(0, y0 - 13, 1, 4, '#000000');
  for (const x of [-12, -4, 4, 11]) q.px(x * 0.94, y0 - 28, 2, 25, I[x < 0 ? 3 : 1]);
  q.poly([[-13, y0 - 4], [13, y0 - 4], [9, y0 + 1], [-9, y0 + 1]], B, { n: 0.06 }); q.ell(0, y0 + 3, 2.4, 2.8, B, { n: 0.05 });
}
const lantSprite = (lit, n, part) => spriteOf(`LAN|${part || ''}|${lit}|${lit ? n : 0}`, 100 / CFG.VIEW.worldPx, (q => g => { if (!q) { q = new Pix(26, 174, 8); lantBody(q, lit, n, part); } q.to(g); })(null));
