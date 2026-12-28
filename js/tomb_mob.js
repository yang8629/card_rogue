// DECKSTRIKE · tomb_mob.js：第 3 層王陵的小怪（拖鏈屍、提燈人、擲矛俑、魂火、矛）和精英活棺。寫法同 tomb_art.js：一隻一張姿勢表，單位是「格」，(0,0) 在腳底
'use strict';
const MOB_C = { corpse: '#87806e', rag: '#5c4b40', cage: '#5e6068', robe: '#443a3e', robeIn: '#2a2226', brass: '#a87c34', clay: '#96684a', clayLo: '#6c4a38', plate: '#7c5a44', slab: '#6a6e78', wood: '#5a4030' };
const SOUL_FIRE = ['#3e4452', '#7c8698', '#b8c0cc', '#e6e8ea', '#ffffff'];   // 魂火：骨白帶灰。不用黃綠（酸、毒）、紫（屍巫）、藍（冰）、橘（一般的火）
const tombFeet = (q, F, y, w, C1, C2, lf) => F.forEach((fx, i) => { const h = i ? 3.4 : -3.4, l = lf ? lf[i] : 0; q.limb([[h, y - 14, w], [(h + fx) / 2 + 1.5, (y - 14) / 2 - 2 + l * 0.6, w * 0.86], [fx, l - 3, w * 0.76]], C1); q.poly([[fx - 2, l - 4], [fx + 2.4, l - 4], [fx + 4.6, l], [fx - 2, l]], C2); });
const mobWk = d => tombWk(d * 1.6);   // 走路第幾步：腿比王短，步子小、換腳快

// ================= 拖鏈屍：頭套鐵籠、脖子一圈鐵、兩手抓著鏈子；發狂＝籠子裂開、鏈子斷在手上甩 =================
const HAUL_POSE = {
  idle: { R: [10, -17], L: [-9, -16] }, walk: { R: [10, -18], L: [-8, -17], f: [-7, 7], x: 1 },
  grip: { x: -4, y: 3, f: [-10, 7], R: [7, -22], L: [2, -19], h: [2, 1] }, pull: { x: 5, y: 3, f: [-12, 8], R: [-4, -23], L: [-8, -19], h: [2, 1] },
  rage: { x: 5, y: 4, f: [-10, 9], R: [19, -27], L: [13, -22], h: [3, 2] }, daze: { x: 2, y: 5, R: [9, -9], L: [-7, -9], h: [3, 4] },
};
function haulBody(q, act, fl, t, rage, wk) {
  const A0 = HAUL_POSE[act] || HAUL_POSE.idle, A = wk == null ? A0 : stepPose(A0, wk, 6, 3), C = h => tone(h, fl), sk = C(MOB_C.corpse), rg = C(MOB_C.rag), ir = C(MOB_C.cage), x = A.x || 0, y = A.y || 0, R = [A.R[0] + x, A.R[1] + y], L = [A.L[0] + x, A.L[1] + y];
  tombArm(q, -6 + x, -27 + y, ...L, 3, 2.7, sk, sk); tombFeet(q, A.f || [-5, 5], y, 3, rg, sk, A.lf);
  q.dx = x; q.dy = y; q.poly([[-7.5, -31], [7.5, -31], [8, -20], [9.5, -9], [5, -12], [2, -7], [-3, -11], [-8, -8], [-8, -20]], rg, { n: 0.24, tex: (u, v) => (v > 0.88 ? -0.2 : 0) });
  q.poly([[-4, -31], [6, -31], [4, -22], [0, -19], [-4, -23]], sk, { n: 0.2, tex: (u, v) => stripes(v, 3, 0.28, -0.34) });   // 胸口：肋骨一條一條
  q.limb([[-7, -30, 1.7], [0, -28.5, 1.9], [8, -30, 1.7]], ir, { n: 0.05 });   // 脖子上的鐵圈
  q.dx = x + (A.h ? A.h[0] : 0); q.dy = y + (A.h ? A.h[1] : 0); q.ell(1, -36.5, 6.2, 6.6, sk, { n: 0.14 }); q.px(2, -33, 4, rage ? 3 : 1, '#1e1210');
  const bar = ir[3], lo = ir[1];                                                              // 鐵籠：上下兩圈、四根直的
  q.poly([[-7, -44], [8, -44], [9, -41], [-7, -41]], ir, { n: 0.05 }); q.px(-1, -46, 4, 2, ir[2]); q.px(-7, -32, 15, 2, bar).px(-7, -30, 15, 1, lo);
  for (const bx of rage ? [-7, 7] : [-7, -3, 7]) q.px(bx, -41, 1, 9, bar).px(bx + 1, -41, 1, 9, lo); if (rage) { q.limb([[-3, -41, 0.8], [-5, -36, 0.7]], ir); }
  const ec = rage ? '#ff7a3a' : '#ffcf4a'; q.px(0, -38, 7, 3, '#1e1612'); q.eye(4, -38, ec, 2, act === 'daze'); q.eye(0, -38, ec, 2, act === 'daze'); q.dx = q.dy = 0;
  tombArm(q, 6 + x, -27 + y, ...R, -3, 2.8, sk, sk); for (const P of [L, R]) q.ell(P[0], P[1], 2.2, 2.1, sk, { n: 0.06 }).limb([[P[0] - 2, P[1] - 2.4, 1], [P[0] + 1.6, P[1] - 2.8, 1]], ir);
  if (rage) for (const [P, k] of [[R, 0], [L, 2]]) for (let i = 0; i < 4; i++) { const a = 1.9 + 0.5 * Math.sin(t * 9 + k), hx = P[0] + Math.cos(a) * i * 3.2 - 1, hy = P[1] + 3 + Math.sin(a) * i * 3.2; q.px(hx, hy, i % 2 ? 2 : 3, i % 2 ? 3 : 2, ir[i % 2 ? 1 : 3]); }
}
// ================= 提燈人：駝背、大斗篷只看到下巴，一根彎頭長杖吊著銅燈，燈裡是白火 =================
const LAMP_POSE = {
  idle: { P: [12, -20], top: [16, -52], L: [-7, -18] }, walk: { P: [12, -21], top: [18, -51], L: [-7, -18], x: 1, sw: 3 },
  cast: { x: 2, y: -1, P: [15, -30], top: [21, -60], L: [18, -20], sw: 4, lit: 1 }, daze: { x: -1, y: 5, P: [13, -14], top: [23, -40], L: [-7, -10] },
};
const lampAt = (act, fr) => { const A = LAMP_POSE[act] || LAMP_POSE.idle; return [A.top[0] + (A.x || 0) + 8 + Math.sin(fr / 6 * Math.PI) * (A.sw || 1.2) * 0.5, A.top[1] + (A.y || 0) + 12]; };   // 燈在哪（格，離腳底、朝右）：連魂火的白線從這裡出來
function lampBody(q, act, fl, t, wk) {   // 走路看不到腳：斗篷一沉一沉、燈跟著晃
  const A0 = LAMP_POSE[act] || LAMP_POSE.idle, A = wk == null ? A0 : Object.assign({}, A0, { y: (A0.y || 0) + (wk % 4 < 2 ? 1 : 0) }), C = h => tone(h, fl), rb = C(MOB_C.robe), inn = C(MOB_C.robeIn), bs = C(MOB_C.brass), wd = C(MOB_C.wood), bone = C('#c4b592'), x = A.x || 0, y = A.y || 0, P = [A.P[0] + x, A.P[1] + y], T = [A.top[0] + x, A.top[1] + y], k = 2 * P[0] - T[0], dx = (T[0] - P[0]) / (T[1] - P[1]);
  const foot = [P[0] + dx * (-1 - P[1]), -1]; q.limb([[...foot, 1.3], [...T, 1.3]], wd); q.limb([[...T, 1.3], [T[0] + 4, T[1] - 3, 1.3], [T[0] + 8, T[1] + 1, 1]], wd);
  q.shape(-14, -36, 14, 0, (X, Y) => { const v = (Y + 34 - y) / (33 - y); if (v < 0 || v > 1) return 0; const cx = x * (1 - v), w = 6 + 6 * Math.pow(v, 0.8), u = (X - cx) / w; if (Math.abs(u) > 1 || v > 1 - 0.1 * (mod(Math.floor(X / 2) * 3, 5) / 4)) return 0; return rb[cIdx(0.5 + 0.24 * Math.sin(u * 7 + v * 2 + Math.sin(t * Math.PI) * 0.4) - 0.22 * Math.abs(u) - 0.12 * v)]; });
  q.dx = x; q.dy = y; q.limb([[-3, -20, 1], [3, -19, 1.1], [8, -21, 1]], bs);                                   // 腰帶
  tombArm(q, -5, -26, A.L[0], A.L[1], 2, 2.6, rb, rb); q.ell(...A.L, 1.8, 1.8, bone, { n: 0.05 });
  // 兜帽：往前勾一個尖，裡面全黑，只有下巴和兩顆眼
  q.poly([[-9, -26], [-9, -36], [-4, -44], [4, -45], [10, -39], [10, -32], [7, -26]], rb, { n: 0.16, tex: (u, v) => (v > 0.86 ? 0.2 : 0) }); q.ell(4.5, -34, 5, 6, inn, { n: 0.05, sep: 0 }); q.ell(4.5, -34, 3.8, 4.8, ['#0e0b0c', '#0e0b0c', '#120e10', '#16110f', '#1a1412'].map(cHex), { n: 0.02, sep: 0 });
  q.poly([[2, -32], [7, -32], [6, -28], [3, -28]], bone, { n: 0.05 }); q.px(3, -30, 1, 1, '#3a3026').px(5, -30, 1, 1, '#3a3026'); const ec = '#e8eeff'; q.eye(6, -36, ec, act === 'daze' ? 1 : 2, act === 'daze'); q.px(2, -36, 2, 2, act === 'daze' ? '#4a3e36' : ec);
  q.dx = q.dy = 0; tombArm(q, 5 + x, -26 + y, ...P, -2, 2.8, rb, rb); q.ell(...P, 2.1, 2, bone, { n: 0.05 });
  // 銅燈
  const lx = T[0] + 8 + Math.sin(t * Math.PI) * (A.sw || 1.2) * 0.5, ly = T[1] + 9; q.limb([[T[0] + 8, T[1] + 1, 0.6], [lx, ly - 5, 0.6]], bs); q.poly([[lx - 2, ly - 6], [lx + 2, ly - 6], [lx + 5, ly - 2], [lx - 5, ly - 2]], bs, { n: 0.05 });
  const f = Math.floor(t * 6) % 3, S = SOUL_FIRE; q.px(lx - 4, ly - 2, 8, 9, S[1]); q.px(lx - 3, ly + 1 - f, 6, 6 + f, S[2]); q.px(lx - 2, ly + 2 - (f === 1 ? 2 : 0), 4, 5, S[4]); q.px(lx - 5, ly - 2, 1, 9, bs[3]).px(lx - 1, ly - 2, 1, 9, bs[1]).px(lx + 4, ly - 2, 1, 9, bs[1]); q.poly([[lx - 5, ly + 7], [lx + 5, ly + 7], [lx + 3, ly + 10], [lx - 3, ly + 10]], bs, { n: 0.05 });
}
// ================= 擲矛俑：陶土燒的兵，髮髻、一片片的甲、裂縫；沒有眼珠，兩個洞裡一點光 =================
const JAV_POSE = {
  idle: { R: [13, -22], L: [-9, -17], sp: -Math.PI / 2 }, walk: { R: [13, -23], L: [-9, -18], f: [-7, 7], sp: -Math.PI / 2 },
  aim: { x: -3, y: 2, f: [-10, 8], R: [-9, -37], L: [15, -30], sp: 0, sb: 1 }, toss: { x: 5, y: 2, f: [-11, 10], R: [19, -28], L: [-8, -22], h: [1, 0] },
  call: { x: -1, f: [-7, 7], R: [17, -33], L: [-8, -18], open: 1 }, daze: { x: 2, y: 8, f: [-8, 8], R: [10, -9], L: [-9, -9], h: [2, 3], crack: 1 },
};
const tombSpear = (q, x, y, a, fl, floor, len = 58) => {   // (x, y)＝手握的地方（中間偏後）
  const c = Math.cos(a), s = Math.sin(a), W = tone(MOB_C.wood, fl), S = tone('#9a9ca2', fl), R = tone('#8a3a2c', fl), A = -len * 0.42, B = len * 0.58;
  return q.shape(x - len, y - len, x + len, y + len, (X, Y) => { if (floor != null && Y > floor) return 0; const u = (X - x) * c + (Y - y) * s, v = -(X - x) * s + (Y - y) * c, av = Math.abs(v); if (u < A || u > B) return 0; if (u > B - 13) { const w = u > B - 9 ? 3.6 * (B - u) / 9 : 3.6 * (u - B + 13) / 4; return av < Math.max(0.6, w) ? S[av < 0.7 ? 1 : v < 0 ? 4 : 2] : 0; } if (u > B - 18 && u < B - 13) return av < 2.1 ? R[v < 0 ? 3 : 2] : 0; return av < 1.15 ? W[v < 0 ? 3 : 1] : 0; });
};
function javBody(q, act, fl, bare, wk) {   // bare 手上沒有矛
  const A0 = JAV_POSE[act] || JAV_POSE.idle, A = wk == null ? A0 : stepPose(A0, wk, 6, 3), C = h => tone(h, fl), cy = C(MOB_C.clay), lo = C(MOB_C.clayLo), pl = C(MOB_C.plate), x = A.x || 0, y = A.y || 0, R = [A.R[0] + x, A.R[1] + y], L = [A.L[0] + x, A.L[1] + y], sp = () => A.sp != null && !bare && tombSpear(q, ...R, A.sp, fl), armR = () => { tombArm(q, 7 + x, -30 + y, ...R, A.sb ? 4 : -3, 3.1, cy, cy); q.ell(...R, 2.4, 2.3, cy, { n: 0.05 }); };
  const seam = (u, v, X, Y) => (mod(Math.floor(Y), 4) === 3 ? -0.32 : mod(Math.floor(X + (mod(Math.floor(Y / 4), 2) ? 2 : 0)), 4) === 0 ? -0.14 : 0.06);
  if (A.sb) { sp(); armR(); }
  tombArm(q, -7 + x, -30 + y, ...L, 3, 3.1, cy, cy); q.ell(...L, 2.3, 2.2, cy, { n: 0.05 }); tombFeet(q, A.f || [-5, 5], y, 3.4, cy, lo, A.lf);
  q.dx = x; q.dy = y; q.poly([[-7, -18], [7, -18], [10, -8 - y * 0.4], [-10, -8 - y * 0.4]], lo, { n: 0.12, tex: (u, v) => stripes(u + 1, 5, 0.2, -0.3) });
  q.poly([[-9, -33], [9, -33], [8.5, -16], [-8.5, -16]], pl, { n: 0.12, tex: seam }); for (const s of [-1, 1]) q.poly([[s * 6, -34], [s * 12, -32], [s * 12.5, -25], [s * 7, -26]], pl, { tex: seam }); q.poly([[-5, -36], [6, -36], [5, -32], [-4, -32]], cy, { n: 0.08 });
  q.dx = x + (A.h ? A.h[0] : 0); q.dy = y + (A.h ? A.h[1] : 0); q.poly([[-5, -47], [6, -47], [7, -40], [5, -35], [-3, -35], [-6, -40]], cy, { n: 0.1 }); q.poly([[-6, -44], [-6, -48], [-1, -51], [5, -50], [7, -46], [3, -47]], lo, { n: 0.1 }); q.ell(-3, -52.5, 3, 2.8, lo, { n: 0.08 }); q.px(-6, -51, 7, 1, C('#8a3a2c')[2]);   // 髮髻、紅繩
  q.px(-1, -43, 3, 2, '#2a1a14').px(4, -43, 2, 2, '#2a1a14'); if (act !== 'daze') q.px(0, -43, 2, 1, '#ffcf4a').px(4, -43, 1, 1, '#ffcf4a'); q.px(1, -38, 4, 1, lo[0]).px(-1, -45, 3, 1, lo[1]).px(4, -45, 2, 1, lo[1]);
  for (const [a, b, h] of A.crack ? [[-3, -40, 5], [-2, -36, 3], [3, -47, 4], [0, -30, 6], [1, -25, 6], [-4, -28, 4]] : [[-3, -40, 4], [-2, -37, 2]]) q.px(a, b, 1, h, '#2a1a14');   // 燒裂的縫
  q.dx = q.dy = 0; if (!A.sb) { sp(); armR(); if (A.open) for (const d of [-2, 0, 2]) q.limb([[R[0] + 1, R[1] + d * 0.6, 0.9], [R[0] + 5, R[1] + d * 1.3, 0.6]], cy); }
}
const mobPix = (id, w, u, d, s, f) => { const q = { v: null }; return spriteOf(id, (Math.max(w, u) + 6) / CFG.VIEW.worldPx, g => { if (!q.v) { q.v = new Pix(w, u, d); q.v.s = s; f(q.v); } q.v.to(g); }); };
const haulSprite = (act, fl, fr, rage, wk) => mobPix(`TH|${act}|${fl ? 1 : 0}|${wk != null ? 'w' + wk : rage ? fr % 6 : 0}|${rage ? 1 : 0}`, 34, 56, 12, 1.05, q => haulBody(q, act, fl, (wk != null ? wk * 0.75 : fr) / 6, rage, wk));
const lampSprite = (act, fl, fr, wk) => mobPix(`TL|${act}|${fl ? 1 : 0}|${wk != null ? 'w' + wk : fr}`, 42, 80, 10, 1.05, q => lampBody(q, act, fl, wk != null ? wk / 4 : fr / 6, wk));
const javSprite = (act, fl, fr, bare, wk) => mobPix(`TJ|${act}|${fl ? 1 : 0}|${bare ? 1 : 0}|${wk != null ? 'w' + wk : ''}`, 54, 74, 14, 1.05, q => javBody(q, act, fl, bare, wk));
// 單獨的矛：n 朝哪（16 個方向）；stuck 插在地上（斜的，只露上面）、snap 斷成兩截
const spearSprite = n => mobPix(`TS|${n}`, 40, 40, 40, 1, q => tombSpear(q, -4 * Math.cos(n / 16 * TAU), -4 * Math.sin(n / 16 * TAU), n / 16 * TAU, false));
const spearStuck = snap => mobPix(`TSS|${snap ? 1 : 0}`, 40, 50, 12, 1, q => { if (!snap) { tombSpear(q, -13, -23, 1.05, false, 1, 58); q.poly([[-7, 1], [-4, -3], [2, -3], [6, 1]], tone('#4c4f58'), { n: 0.3 }); } else { tombSpear(q, -2, -6, 1.05, false, 1, 30); q.poly([[-3, 1], [0, -3], [6, -3], [10, 1]], tone('#4c4f58'), { n: 0.3 }); q.limb([[-24, 0, 1.2], [-9, 3, 1.2]], tone(MOB_C.wood)); } });

// ================= 活棺：一口石棺，棺蓋刻著人像；底下伸出四隻骨手撐著走。開蓋＝裡面全黑、兩排牙、兩顆眼 =================
// lean 往前倒幾格（頂端）、up 棺材離地幾格、lid 蓋子往後（左）滑幾格（0 關著），嘴朝著人、F 四隻手的 x、reach 裡面伸手出來抓、squash 蹲
const MAW_POSE = {
  idle: { lift: 9, F: [-22, -9, 10, 23] }, walk: { lift: 10, lean: 4, F: [-26, -6, 7, 27] }, open: { lift: 8, lean: -3, lid: 13, F: [-24, -10, 11, 25] }, suck: { lift: 7, lean: 5, lid: 35, reach: 1, F: [-27, -11, 12, 28] },
  bite: { lift: 5, lean: 8, lid: 3, teeth: 1, F: [-28, -12, 13, 29] }, crouch: { lift: 3, F: [-29, -13, 14, 30] }, air: { lift: 6, lean: -2, F: [-14, -6, 7, 15], hang: 1 }, land: { lift: 0, F: [-33, -20, 21, 34], flat: 1 },
  pour: { lift: 11, lean: 21, lid: 31, F: [-20, -7, 14, 28] }, howl: { lift: 13, lean: -5, lid: 9, F: [-26, -11, 12, 27] }, daze: { lift: 1, lean: -9, lid: 11, F: [-32, -19, 20, 33], flat: 1, dead: 1 }, brace: { lift: 4, lean: -12, F: [-26, -12, 9, 22] },
};
const MAW_OUT = [[-14, -80], [14, -80], [25, -58], [17, 0], [-17, 0], [-25, -58]];
function mawBody(q, act, fl, t, rage, wk) {   // 走路：四隻手兩隻兩隻輪流往前爬
  const A0 = MAW_POSE[act] || MAW_POSE.idle, ph = (i, k) => Math[k]((wk / TOMB_STEP + (i % 2) / 2) * TAU), A = wk == null ? A0 : Object.assign({}, A0, { F: A0.F.map((x, i) => x - ph(i, 'cos') * 5), up: A0.F.map((_, i) => Math.max(0, ph(i, 'sin')) * 5), lift: A0.lift - (wk % 4 === 0 ? 1 : 0) }), C = h => tone(h, fl), st = C(MOB_C.slab), dk = C('#474a54'), bs = C(MOB_C.brass), bone = C('#cdbd9a'), Y0 = -A.lift, ln = A.lean || 0, at = (x, y) => [x + ln * (-y / 80), y + Y0], S = (P, m = 1, ox = 0, oy = 0) => P.map(([x, y]) => at(x * m + ox, (y + 40) * m - 40 + oy)), lid = A.lid || 0;
  const arm = (fx, i) => { const back = i === 1 || i === 2, sx = Math.sign(fx) * (back ? 9 : 16), a = at(sx, -8), ey = A.flat ? -5 : -16, gy = (A.hang ? -A.lift + 8 : back ? -4 : 0) - (A.up ? A.up[i] : 0); q.limb([[a[0], a[1], 2.6], [fx * (A.hang ? 1.2 : 1.16), Y0 + ey * 0.55 - 2, 2.2], [fx, gy - 2, 1.8]], bone); for (const d of [-3, 0, 3]) q.limb([[fx, gy - 2, 1.3], [fx + d + Math.sign(fx) * 1.5, gy + (d ? 0 : 1), 0.8]], bone); };
  arm(A.F[1], 1); arm(A.F[2], 2);
  q.poly(S([[14, -80], [21, -84], [32, -61], [25, -58]], 1), dk, { n: 0.16 }); q.poly(S([[25, -58], [32, -61], [24, -4], [17, 0]], 1), dk, { n: 0.2, tex: (u, v) => (v > 0.94 ? -0.3 : 0) }); q.poly(S([[-14, -80], [-7, -84], [21, -84], [14, -80]], 1), st, { n: 0.1, l: 0.2 });   // 右邊和頂的厚度
  q.poly(S(MAW_OUT), st, { n: 0.2, tex: (u, v) => (v < 0.03 ? 0.3 : 0) });
  let reach = () => {}; if (lid) {
    q.poly(S(MAW_OUT, 0.88), ['#07060a', '#07060a', '#0b090e', '#0e0c12', '#121016'].map(cHex), { n: 0.02, sep: 0 });
    // 兩排牙：左右兩邊往中間長
    for (const s of [-1, 1]) for (let i = 0; i < 8; i++) { const y = -70 + i * 8.6, w = (y < -58 ? lerp(12.3, 22, (y + 80) / 22) : lerp(22, 15, (y + 58) / 58)) * 0.94, p = at(s * w, y), L = 6 + 2.4 * Math.sin(i * 2.1 + (s > 0 ? 1 : 0)); q.poly([[p[0], p[1] - 3], [p[0] - s * L, p[1] + 0.5], [p[0], p[1] + 3]], bone, { n: 0.05 }); }
    const e = at(lid > 20 ? 0 : 11, -55), o = A.dead; for (const d of lid > 20 ? [0, 10] : [0]) q.eye(Math.round(e[0] + d), Math.round(e[1]), rage ? '#ff7a3a' : '#ffcf4a', 3, o);
    reach = () => { if (A.reach) for (const [y, l, m] of [[-42, 34, 0], [-27, 40, 2]]) { const a = at(4, y), h = [a[0] + l + 2 * Math.sin(t * 8 + m), a[1] + 5 - m * 2]; q.limb([[a[0], a[1], 2], [(a[0] + h[0]) / 2, a[1] - 5, 1.8], [h[0], h[1], 1.6]], bone); for (const d of [-2.5, 0, 2.5]) q.limb([[h[0], h[1], 1.1], [h[0] + 6, h[1] + d * 1.5, 0.6]], bone); } };
  }
  // 蓋子：刻一個躺著的人（臉、交叉的手、長袍），銅箍兩條；開著就往右滑、後面那邊壓暗
  const ox = -lid, oy = lid ? 2 : 0, LP = S(MAW_OUT, 0.9, ox, oy); if (lid) q.poly(S(MAW_OUT, 0.9, ox - 3, oy + 1), dk, { n: 0.1 });
  q.poly(LP, st, { n: 0.18, tex: (u, v) => (Math.abs(u) > 0.88 ? 0.16 : 0) + (v < 0.03 ? 0.25 : 0), paint: rage && !fl ? (u, v) => { for (const [a, b, m] of [[-0.45, 0.7, 0], [0.5, -0.6, 2]]) { const d = Math.abs(u - a - b * (v - 0.5) - 0.12 * Math.sin(v * 11 + m)); if (d < 0.1) return ripAt(d, 0.05, t); } return 0; } : null });
  const c0 = (x, y) => at(x + ox, y + oy), poly = (P, K, o) => q.poly(P.map(p => c0(...p)), K, o), hi = C('#8a8e98');
  poly([[-9, -44], [9, -44], [8, -8], [-8, -8]], hi, { n: 0.08, tex: (u, v) => stripes(u + 1, 4, 0.22, -0.34) - v * 0.2 }); q.ell(...c0(0, -61), 8, 8.6, hi, { n: 0.08 }); poly([[-9, -64], [-7, -71], [0, -73], [7, -71], [9, -64], [5, -67], [-5, -67]], st, { n: 0.1 });
  const F = c0(0, -61), fx = Math.round(F[0]), fy = Math.round(F[1]), ey = rage ? '#ff7a3a' : '#33353d'; q.px(fx - 5, fy - 1, 4, rage ? 2 : 1, ey).px(fx + 1, fy - 1, 4, rage ? 2 : 1, ey).px(fx - 1, fy + 1, 2, 2, '#565a64').px(fx - 2, fy + 5, 5, 1, '#33353d');
  q.limb([c0(-10, -45), c0(1, -38), c0(6, -40)].map((p, i) => [...p, 2.4 - i * 0.3]), hi); q.limb([c0(10, -45), c0(-1, -36), c0(-6, -38)].map((p, i) => [...p, 2.4 - i * 0.3]), hi);
  for (const [y, w] of [[-52, 20.4], [-14, 16.6]]) q.poly([c0(-w, y), c0(w, y), c0(w - 0.4, y + 4), c0(-w + 0.4, y + 4)], bs, { n: 0.06, tex: (u, v) => (Math.abs(Math.abs(u) - 0.86) < 0.08 ? 0.4 : 0) });
  if (lid) reach(); if (A.teeth) for (let i = 0; i < 7; i++) { const p = at(21 - (i > 2 ? (i - 2) * 1.3 : 0) - (i < 2 ? 3 : 0), -66 + i * 9); q.poly([[p[0] - 3, p[1] - 3], [p[0] + 5, p[1] + 1], [p[0] - 3, p[1] + 3]], bone, { n: 0.05 }); }   // 咬住：牙從縫裡穿出來
  arm(A.F[0], 0); arm(A.F[3], 3);
}
// 橫滾：整口躺下，像一根柱子；(0, 0) 在地上那塊的正中間。左右滾：長的那邊朝畫面裡面，看到棺底
function mawRoll(q, fr, fl, rage) {
  const C = h => tone(h, fl), st = C(MOB_C.slab), dk = C('#474a54'), bs = C(MOB_C.brass), hi = C('#8a8e98'), n = mod(fr, 6), L = 78; q.dy = L / 2;
  q.shape(-26, -46 - L, 26, 4, (X, Y) => { const v = Math.sqrt(Math.max(0, 1 - (X / 23) ** 2)) * 21, y0 = -22 - v; if (Math.abs(X) > 23 || Y < y0 - L || Y > -22 - v * 0.4) return 0; const a = Math.acos(clamp(X / 23, -1, 1)) / Math.PI * 6 + n / 3, e = mod(a, 1), d = (y0 - Y) / L, band = d > 0.12 && d < 0.19 || d > 0.78 && d < 0.85; if (band) return bs[cIdx(0.62 - 0.3 * Math.abs(X / 23 + 0.2))]; const face = Math.floor(a) % 3 === 0; return (face ? hi : st)[cIdx(0.62 - 0.36 * (X / 23 + 0.25) + (e < 0.1 ? -0.4 : 0) + (d > 0.97 ? 0.3 : 0) + (face && d > 0.3 && d < 0.7 && Math.abs(e - 0.5) < 0.1 ? -0.3 : 0) + rough(X, Y, 3) * 0.5)]; });
  const P = [0, 1, 2, 3, 4, 5].map(i => { const a = i / 6 * TAU + n / 6 * TAU / 6 * 1; return [Math.cos(a) * 24, -22 + Math.sin(a) * 21]; }); q.poly(P, dk, { n: 0.2 }); q.poly(P.map(([x, y]) => [x * 0.72, (y + 22) * 0.72 - 22]), st, { n: 0.16 });
  const a = n / 6 * TAU / 6; for (let i = 0; i < 4; i++) { const b = a + i * TAU / 4; q.limb([[Math.cos(b) * 5, -22 + Math.sin(b) * 5, 1.6], [Math.cos(b) * 20, -22 + Math.sin(b) * 18, 1.4]], tone('#cdbd9a', fl)); } q.ell(0, -22, 5, 5, bs, { n: 0.05 }); if (rage) q.eye(0, -23, '#ff7a3a', 2);
}
// 上下滾（up 往畫面裡面滾）：長的那邊橫著，花紋往滾的方向捲
function mawRollV(q, fr, fl, rage, up) {
  const C = h => tone(h, fl), st = C(MOB_C.slab), dk = C('#474a54'), bs = C(MOB_C.brass), hi = C('#8a8e98'), n = mod(fr, 6), H = 48;
  q.shape(-H, -44, H, 2, (X, Y) => { const v = (Y + 21) / 21, u = X / H; if (Math.abs(v) > 1) return 0; const e = Math.abs(u); if (e > 0.98 - 0.05 * v * v) return dk[1]; const a = Math.acos(clamp(v, -1, 1)) / Math.PI * 6 + (up ? n : -n) / 3 + 6, g = mod(a, 1), lit = 0.6 - 0.34 * v; if (e > 0.72 && e < 0.79) return bs[cIdx(lit)]; const face = Math.floor(a) % 3 === 0; return (face ? hi : st)[cIdx(lit + (g < 0.12 ? -0.4 : 0) + (e > 0.92 ? 0.14 : 0) + (face && e < 0.45 && Math.abs(g - 0.5) < 0.1 ? -0.3 : 0) + rough(X, Y, 3) * 0.5)]; });
  if (rage) for (const x of [-20, 14]) q.px(x, -22 + (n % 3), 6, 2, '#ff7a3a');
}
// dir（只有 roll 用）：0 左右滾、1 往畫面外（下）、-1 往裡面（上）
const mawSprite = (act, fl, fr, rage, wk, dir = 0) => act !== 'roll' ? mobPix(`TM|${act}|${fl ? 1 : 0}|${wk != null ? 'w' + wk : act === 'suck' || rage ? fr : 0}|${rage ? 1 : 0}`, 66, 104, 16, 1, q => mawBody(q, act, fl, fr / 6, rage, wk))
  : dir ? mobPix(`TMv|${mod(fr, 6)}|${fl ? 1 : 0}|${rage ? 1 : 0}|${dir}`, 54, 50, 8, 1, q => mawRollV(q, fr, fl, rage, dir < 0)) : mobPix(`TMr|${mod(fr, 6)}|${fl ? 1 : 0}|${rage ? 1 : 0}`, 34, 92, 48, 1, q => mawRoll(q, fr, fl, rage));
const rollDir = a => (Math.abs(Math.sin(a)) > 0.75 ? Math.sign(Math.sin(a)) : 0), rollFr = d => Math.floor(d / 9);   // 滾了多遠 → 轉到第幾格

// ---------- 交給 drawTomb 畫 ----------
//   haul：rage 發狂；jav：bare 手上沒有矛（丟出去、還沒長回來）；maw：rage 換兇了、roll 滾了多遠、up 跳多高；wk：mobWk(走了多遠)
Object.assign(TOMB_TOP, { haul: 74, lamp: 76, jav: 86, maw: 140 });
Object.assign(TOMB_SHADOW, { haul: [15, 7, 0.35], lamp: [15, 7, 0.35], jav: [15, 7, 0.35], maw: [40, 17, 0.35] });
Object.assign(TOMB_ART, {
  haul: (o, fr) => haulSprite(o.act, o.fl, fr, o.rage, o.wk), lamp: (o, fr) => lampSprite(o.act, o.fl, fr, o.wk), jav: o => javSprite(o.act, o.fl, 0, o.bare, o.wk),
  maw: (o, fr) => mawSprite(o.act, o.fl, o.act === 'roll' ? rollFr(o.roll || 0) : fr, o.rage, o.wk, rollDir(o.a || 0)),
});
