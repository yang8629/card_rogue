// DECKSTRIKE · tomb_mob_fx.js：第 3 層小怪、活棺的招式特效。寫法同 tomb_fx.js
'use strict';
// 拖鏈屍中間的鐵鏈：兩隻手的高度、中間垂一點；hot 變紅（要拖了）、tight 拉直
function tombChain(ctx, x0, y0, x1, y1, o = {}) {
  const P = [], G = efxG(), T = CFG.VIEW.tilt, h = 20, n = 12; for (let i = 0; i <= n; i++) { const u = i / n; P.push([lerp(x0, x1, u) + (o.bow || 0) * Math.sin(u * Math.PI) * Math.cos(o.a || 0), lerp(y0, y1, u) + (o.bow || 0) * Math.sin(u * Math.PI) * Math.sin(o.a || 0), h - (o.tight ? 0 : 13) * Math.sin(u * Math.PI)]); }
  efxChain(ctx, P); if (!o.hot) return; ctx.save(); ctx.globalAlpha = o.hot; for (let i = 0; i < n; i++) { const [ax, ay, az] = P[i], [bx, by, bz] = P[i + 1], X0 = ax, Y0 = ay - az / T, X1 = bx, Y1 = by - bz / T, L = Math.hypot(X1 - X0, (Y1 - Y0) * T), m = Math.max(1, Math.floor(L / (2 * G))); for (let j = 0; j < m; j++) { const u = j / m; ctx.fillStyle = (i * m + j) % 5 < 2 ? '#ff6a78' : '#c8283f'; ctx.fillRect(Math.round(lerp(X0, X1, u) / G - 1) * G, Math.round(lerp(Y0, Y1, u) * T / G - 1) * G / T, 3 * G, 3 * G / T); } } ctx.restore();
}
// 魂火：地上一圈＝還剩多久（left 1→0），k 被唸了多少（火越來越高）、out 踩熄了多少（火變矮）
function tombSoul(ctx, o, top) {
  const G = efxG(), fr = (Math.floor(W.t * 8) + o.id * 3) % 8, k = o.k || 0, h = Math.round((22 + 13 * k) * (1 - 0.6 * (o.out || 0))), flame = () => { ctx.save(); upright(ctx, o.x, o.y); blit(ctx, flameSprite(Math.round(10 - 2 * (o.out || 0)), h, fr, SOUL_FIRE, 'soul'), o.x, o.y + 3); const y = o.y - 9 * G; ctx.fillStyle = '#1c1f27'; ctx.fillRect(o.x - 5 * G, y, 3 * G, 3 * G); ctx.fillRect(o.x + 2 * G, y, 3 * G, 3 * G); ctx.fillRect(o.x - 1 * G, y + 5 * G, 2 * G, 2 * G); ctx.restore(); };
  if (top) return o.out ? 0 : flame();   // 有人踩著：火在腳下，不蓋到人
  { glow(ctx, o.x, o.y, '#c4cad4', 40, 0.3); pxFx(ctx, o.x, o.y, 28, 28, 'soul', (dx, dy) => { const d = rad(dx, dy), a = mod(Math.atan2(dy, dx) + Math.PI / 2, TAU) / TAU; if (d > 26) return 0; if (d > 26 - 2.4 * G) return a < o.life ? 0.7 : 0.24; return 0.2 * (1 - d / 40); }, { k: 'so' + o.id }); if (o.out) flame(); }
  ctx.save(); upright(ctx, o.x, o.y); blit(ctx, flameSprite(Math.round(7 - 2 * (o.out || 0)), h, fr, SOUL_FIRE, 'soul'), o.x, o.y); const c = '#3e4452', y = o.y - (o.out > 0.5 ? 5 : 9) * G; ctx.fillStyle = c; ctx.fillRect(o.x - 3 * G, y, 2 * G, 2 * G); ctx.fillRect(o.x + 1 * G, y, 2 * G, 2 * G); ctx.fillRect(o.x - 1 * G, y + 4 * G, 2 * G, 1 * G); ctx.restore();
}
Object.assign(TOMB_TELE, {
  // 鏈子變紅：紅色方塊＝鏈子會掃過的地方；ax、ay、bx、by 兩隻站哪、a 往哪拖、L 拖多遠
  haul(ctx, o, top) { if (top) return; ctx.save(); ctx.translate((o.ax + o.bx) / 2, (o.ay + o.by) / 2); ctx.rotate(o.a); tele(ctx, o.k, o.left, teleRect(ctx, o.L, Math.hypot(o.ax - o.bx, o.ay - o.by) / 2)); ctx.restore(); tombChain(ctx, o.ax, o.ay, o.bx, o.by, { hot: 0.45 + 0.55 * o.k, tight: 1 }); },
  chain(ctx, o, top) { if (!top) tombChain(ctx, o.ax, o.ay, o.bx, o.by, o); },
  soul: tombSoul,
  // 提燈人唸：燈到魂火一條白點線，點往燈那邊跑；lx、ly、lz 燈在哪
  tether(ctx, o, top) { if (!top) return; const G = efxG(), T = CFG.VIEW.tilt, n = Math.max(2, Math.floor(Math.hypot(o.lx - o.x, o.ly - o.y) / 9)); for (let i = 1; i < n; i++) { const u = mod(i / n + W.t * 0.25, 1), s = i % 3 ? 2 : 3, x = lerp(o.lx, o.x, u), y = lerp(o.ly - o.lz / T, o.y - 12 / T, u) - Math.sin(u * Math.PI) * 14 / T; ctx.fillStyle = INK; ctx.fillRect(x - (s / 2 + 1) * G, y - (s / 2 + 1) * G / T, (s + 2) * G, (s + 2) * G / T); ctx.fillStyle = i % 3 ? '#c4cad4' : '#ffffff'; ctx.fillRect(x - s / 2 * G, y - s / 2 * G / T, s * G, s * G / T); } },
  // 插著的矛；shake 要飛回去之前抖
  stuck(ctx, o, top) { if (!top) return pxShadow(ctx, o.x + 2, o.y, 9, 5, 0.4); ctx.save(); upright(ctx, o.x, o.y); ctx.translate(o.x + (o.shake ? Math.sin(W.t * 70) * 1.6 : 0), o.y); ctx.scale(o.flip ? -1 : 1, 1); blit(ctx, spearStuck(o.snap), 0, 0); ctx.restore(); },
  // 吸人：紅圈＝等一下咬的範圍；外面 R 內的灰線往棺材裡收（吸不會痛，不用紅）
  suck(ctx, o, top) {
    if (top) return; const G = efxG(); pxFx(ctx, o.x, o.y, o.R, o.R, 'soul', (dx, dy) => { const d = rad(dx, dy); if (d > o.R || d < o.r * 0.42) return 0; const a = (Math.atan2(dy, dx) + d * 0.0035) / TAU * 26, i = Math.floor(a), e = Math.abs(a - i - 0.5), q = mod(d / o.R + W.t * 0.9 + hash2(i, o.id, 3), 0.62) / 0.62; if (hash2(i, o.id, 5) < 0.3) return 0; if (e > 0.1 + 0.1 * (1 - d / o.R)) return d > o.R - 2 * G && mod(a * 3, 1) < 0.5 ? 0.45 : 0; return q < 0.42 ? (0.75 - 1.1 * q) * (1.1 - 0.5 * d / o.R) : 0; }, { k: 'su' + o.id }); EFX_TELE.circle(ctx, o);
  },
  // 壓人：影子跟著人，越近越大
  press(ctx, o, top) { if (top) return; EFX_TELE.circle(ctx, o); pxShadow(ctx, o.x, o.y, 22 + 18 * o.k, 12 + 9 * o.k, 0.5); },
});
Object.assign(TOMB_HIT, {
  // 鏈子掃過去：後面拖一片散掉的紅，前緣最亮；L 已經掃了多遠（掃的時候每幀叫，掃完再 hit 散掉）
  haul(ctx, o, top) {
    const w = Math.hypot(o.ax - o.bx, o.ay - o.by) / 2, f = 1 - o.k, c = Math.cos(o.a), s = Math.sin(o.a), mx = (o.ax + o.bx) / 2, my = (o.ay + o.by) / 2, D = o.L; if (top) return;
    pxFx(ctx, mx + c * D / 2, my + s * D / 2, Math.abs(c) * D / 2 + Math.abs(s) * w + 4, Math.abs(s) * D / 2 + Math.abs(c) * w + 4, 'danger', (dx, dy) => { const u = (dx * c + dy * s) / D + 0.5, v = -dx * s + dy * c; if (u < 0 || u > 1 || Math.abs(v) > w) return 0; const G = efxG(); if (w - Math.abs(v) < 1.5 * G) return 0.5 * f; const lag = u + 0.1 * (1 - (v / w) ** 2), n = hash2(Math.floor(v / (5 * G)), o.id, 4); return clamp(Math.pow(lag, 2.2) * (0.35 + 0.65 * n), 0, 0.95) * f; }, { k: 'hl' + o.id }); tombChain(ctx, o.ax + c * D, o.ay + s * D, o.bx + c * D, o.by + s * D, { hot: f, tight: 0, bow: -16, a: o.a });
  },
  // 矛飛過去：細長的紅光＋矛；back 飛回去
  spear(ctx, o, top) { const x = o.x + Math.cos(o.a) * o.at, y = o.y + Math.sin(o.a) * o.at; if (!top) { pxStreak(ctx, o.x, o.y, o.a, Math.max(0, o.at - 170), o.at + 34, 9, 'danger', 1, { k: 'sp' + o.id }); return pxShadow(ctx, x, y, 16, 3, 0.35); } ctx.save(); upright(ctx, x, y); blit(ctx, spearSprite(mod(Math.round(Math.atan2(Math.sin(o.a) * CFG.VIEW.tilt, Math.cos(o.a)) / TAU * 16) + (o.back ? 8 : 0), 16)), x, y - 16); ctx.restore(); },
  // 矛斷掉：比打一下小怪重（同打破障礙物）
  snap(ctx, o, top) { if (!top) return pxRing(ctx, o.x, o.y, 18 + 30 * efxOut(o.k), 1 - o.k, 'steel', 5, 4, { k: 'sn' + o.id }); efxBits(ctx, o.x, o.y, 52, o.k, ['#5a4030', '#9a9ca2', '#8a3a2c', '#7e5c44'], 16, 46, o.id); },
  // 魂火踩熄：一圈灰、幾縷煙
  snuff(ctx, o, top) { if (!top) return pxRing(ctx, o.x, o.y, 14 + 22 * efxOut(o.k), 1 - o.k, 'soul', 4, 5, { k: 'sf' + o.id }); efxBits(ctx, o.x, o.y, 26, o.k, ['#7c8698', '#c4cad4', '#3e4452'], 9, 30, o.id); },
  // 站起來：一柱白火往上收
  raise(ctx, o, top) { if (!top) { pxBlast(ctx, o.x, o.y, 36, 1 - o.k, 'soul', { k: 'rz' + o.id }); return pxRing(ctx, o.x, o.y, 20 + 24 * efxOut(o.k), 1 - o.k, 'soul', 3, 3, { k: 'ry' + o.id }); } ctx.save(); upright(ctx, o.x, o.y); for (const [d, h, w] of [[-13, 22, 3], [13, 25, 3], [-7, 13, 3], [8, 12, 3]]) blit(ctx, flameSprite(w, Math.round(h * (1 - o.k * 0.6)), (Math.floor(W.t * 8) + d + 16) % 8, SOUL_FIRE, 'soul'), o.x + d, o.y + (Math.abs(d) > 9 ? -2 : 4)); ctx.restore(); },
  // 咬一圈：一整圈牙從外面往裡合
  bite(ctx, o, top) {
    if (!top) { pxBlast(ctx, o.x, o.y, o.r, 1 - o.k, 'danger', { k: 'bt' + o.id }); pxRing(ctx, o.x, o.y, o.r, 1 - o.k * 0.8, 'danger', 6, 3, { k: 'br' + o.id }); }
    const n = 18, d = o.r * (1 - 0.1 * efxOut(o.k)); for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU; if (Math.sin(a) > 0 !== !!top) continue; const x = o.x + Math.cos(a) * d, y = o.y + Math.sin(a) * d, m = mod(Math.round(Math.atan2(-Math.sin(a) * CFG.VIEW.tilt, -Math.cos(a)) / TAU * 16), 16); ctx.save(); upright(ctx, x, y); ctx.globalAlpha = clamp((1 - o.k) * 2, 0, 1); blit(ctx, spriteOf(`mtooth|${m}`, 24, g => { const q = new Pix(18, 18, 18), c = Math.cos(m / 16 * TAU), s = Math.sin(m / 16 * TAU), T = (u, v) => [u * c - v * s, u * s + v * c]; q.poly([T(-5, -6), T(15, 0), T(-5, 6), T(-3, 0)], tone('#cdbd9a'), { n: 0.08 }); q.to(g); }), x, y); ctx.restore(); }
  },
  press(ctx, o, top) { if (top) return efxBits(ctx, o.x, o.y + 4, o.r, o.k, EFX_C.stone, 18, 40, o.id); efxLand(ctx, o, o.k); pxSplit(ctx, o.x, o.y, o.r * 0.9, o.k * 0.5, 'slate', 10, { k: 'pr' + o.id }); },
  // 橫滾：壓過的路，一條一條壓痕；L 已經滾了多遠（同 rush：滾的時候每幀叫，滾完再 hit）
  roll(ctx, o, top) {
    const c = Math.cos(o.a), s = Math.sin(o.a); if (top) { for (let i = 0; i < 12; i++) { const u = o.L * (0.45 + 0.5 * hash2(i, o.id, 2)), v = (i % 2 ? 1 : -1) * o.w * (0.7 + 0.25 * hash2(i, o.id, 3)); bluntBit(ctx, o.x + c * u - s * v, o.y + s * u + c * v, 6 + 24 * hash2(i, o.id, 4), 3 + (i % 3), EFX_C.stone[i % EFX_C.stone.length], 1); } ctx.globalAlpha = 1; return; }
    pxFx(ctx, o.x + c * o.L / 2, o.y + s * o.L / 2, Math.abs(c) * o.L / 2 + Math.abs(s) * o.w + 4, Math.abs(s) * o.L / 2 + Math.abs(c) * o.w + 4, 'danger', (dx, dy) => { const G = efxG(), u = (dx * c + dy * s) / o.L + 0.5, v = Math.abs(-dx * s + dy * c); if (u < 0 || u > 1 || v > o.w) return 0; if (o.w - v < 1.6 * G) return 0.6; const bar = mod(u * o.L, 46) < 9; return u * u * (bar ? 1 : 0.42) * (1 - o.k) * (0.6 + 0.4 * hash2(Math.floor(v / (4 * G)), Math.floor(u * o.L / 23), 4)); }, { k: 'rl' + o.id });
  },
  pour(ctx, o, top) { if (!top) return pxRing(ctx, o.x, o.y, 20 + 26 * efxOut(o.k), 1 - o.k, 'ash', 4, 4, { k: 'po' + o.id }); efxBits(ctx, o.x, o.y, 44, o.k, ['#cdbd9a', '#8a8e98', '#9c8d76'], 14, 30, o.id); },
});
Object.assign(TOMB_T, { haul: 0.35, snap: 0.5, snuff: 0.4, raise: 0.6, bite: 0.4, press: 0.55, roll: 0.45, pour: 0.5 });   // spear 會飛：每幀照位置叫
Object.assign(TOMB_SHAKE, { snap: 8, bite: 5, press: 8 });   // 矛斷、活棺砸地跟打破障礙物一樣重
