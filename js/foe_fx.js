// DECKSTRIKE · foe_fx.js：王和怪出招動作的特效（只管畫）：蟲母撲擊和衝撞的塵土、殘影，酸液長噴的水，吐酸的酸彈從嘴巴出來；甲蟲衝、蜘蛛跳的塵土和殘影。圖和姿勢在 char_art.js、怎麼打在 boss.js、enemies.js
//   樣子照 docs/畫面規範.md「蟲母的腳和動作」；只看快照有的欄位（b.m 的 id、st、t、a、as），隊友那邊畫的一樣
'use strict';

// 跳多高、影子、蹬地和落地的土、空中的殘影：只管畫面，秒數照 boss.js 的 0.4／0.55／0.6
const LEAP = { up: 84, air: 0.55, shadow: 0.4, gap: 0.045, a: [0.34, 0.24, 0.14, 0.06], col: '#4a2c3e', trail: [], st: '', kick: 0 };
const leapUp = b => (b.m && b.m.id === 'pounce' && b.m.st === 'air' ? Math.sin(clamp(b.m.t / LEAP.air, 0, 1) * Math.PI) : 0);
function leapFx(b, v, spr, face, dt) {
  const L = LEAP, m = b.m, id = m && m.id, st = id === 'pounce' || id === 'charge' ? id + '/' + m.st : '', was = L.st; L.st = st; L.trail = L.trail.filter(q => W.t - q.t < L.gap * (L.a.length + 1) && W.t >= q.t);
  const wind = m && m.st === 'wind', fly = st.startsWith('pounce/air'), run = st.startsWith('charge/dash'), hx = v.x - face * b.r * 0.9;
  if (st && wind && m.t > 0.12 && (L.kick -= dt) <= 0) { L.kick = 0.07; Feel.puff(hx, v.y + 4, 4, 12); }   // 後腳刨地
  if (st !== was && (fly || run)) { PFX.add('kick', hx, v.y); for (const k of [0.5, 0.9, 1.3]) Feel.puff(hx, v.y, 14, b.r * k); }   // 蹬地
  if (run && (L.kick -= dt) <= 0) { L.kick = 0.03; Feel.puff(v.x - face * b.r * 0.6, v.y, 7, b.r * 0.6); }   // 一路揚塵
  if (st !== was && st.startsWith('pounce/rec')) for (const k of [0.9, 1.3, 1.7]) Feel.puff(v.x, v.y, 18, b.r * k);   // 落地
  if ((fly || run) && (!L.trail.length || W.t - L.trail[L.trail.length - 1].t >= L.gap - 1e-6)) L.trail.push({ x: v.x, y: v.y, up: leapUp(b) * L.up, spr, face, t: W.t });
  if (id === 'rain' && m.t > 0.35 && m.t < 0.85) { const P = broodMouth('rain/cast/6'); for (let i = 0; i < 3; i++) Feel.bits.push({ x: v.x + face * P[0] / CFG.VIEW.worldPx, y: v.y, h: -P[1] / CFG.VIEW.worldPx, a: Math.random() * 7, far: 10 + Math.random() * 50, hop: 60 + Math.random() * 50, n: 2 + (i > 1), c: ['#c8504a', '#ff8a6a', '#8a2e30'][i], t: 0 }); }   // 酸往上噴
}
function drawLeapTrail(ctx) {   // 畫在本體後面、不描白邊（跟 Feel.drawGhosts 同一個位置）
  const L = LEAP; for (const q of L.trail) { const a = L.a[Math.floor((W.t - q.t) / L.gap + 1e-6) - 1]; if (!a) continue; ctx.save(); upright(ctx, q.x, q.y); ctx.translate(q.x, q.y - q.up); ctx.scale(q.face, 1); ctx.globalAlpha = a; blitLean(ctx, q.spr, 0, 0, L.col); ctx.restore(); }
}
// 酸液長噴：m.as＝每一道的方向（多人各瞄一個），第一道是牠面向的。打得到的範圍＝離中心 b.r 開始、長 420、寬 50 的長條
const JET = { len: BOSSES.mother.moves.jet.len, w: BOSSES.mother.moves.jet.wide / 2, land: 150, reach: 0.06, hold: 0.24, out: 0.4 };   // reach 幾秒到底、hold 之後從嘴巴那頭開始斷、out 全部不見（不留在地上，不要讓人以為還會痛）
// 地上那段（ground：畫在人腳下）：前 land 是濺開的淡水花，水柱落地之後才是亮的一道；外緣＝打得到的邊
function drawJetGround(ctx, b, v) {
  const m = b.m; if (!m || m.id !== 'jet' || m.st !== 'rec' || m.t > JET.out) return; const t = m.t, L = JET.len, u1 = L * clamp((t + 0.03) / JET.reach, 0, 1), u0 = L * clamp((t - JET.hold) / (JET.out - JET.hold), 0, 1);
  m.as.forEach((a, i) => { const ca = Math.cos(a), sa = Math.sin(a), cx = v.x + ca * (b.r + L / 2), cy = v.y + sa * (b.r + L / 2), rx = Math.abs(ca) * L / 2 + Math.abs(sa) * JET.w + 2, ry = Math.abs(sa) * L / 2 + Math.abs(ca) * JET.w + 2;
    pxFx(ctx, cx, cy, rx, ry, 'danger', (dx, dy) => { const u = dx * ca + dy * sa + L / 2, e = Math.abs(dy * ca - dx * sa) / JET.w; if (e > 1 || u < 0 || u > u1) return 0;
      const n = noise2((u - t * 900) / 16 + 200, (dy * ca - dx * sa) / JET.w * 5 + 40, 3), tip = Math.max(0, 1 - Math.min(u, L - u) / 24); if (u0 && (u - u0) / 60 < n || tip * tip + e * e > 1.05 + n * 0.3) return 0;
      const wet = clamp((u - JET.land + 50) / 60, 0, 1); return e > 0.9 ? 0.42 : lerp(0.2 + n * 0.3, 0.5 + (0.62 - e) * 0.75 + (n - 0.5) * 0.6, wet); }, { k: 'jet' + i }); });
}
// 嘴巴到地上那段：同一種水紋，越往下越粗，接進地上那道。back：往畫面上方噴、或噴向背後的，畫在王後面；其他畫在前面
function drawJetSpout(ctx, b, v, back) {
  const m = b.m; if (!m || m.id !== 'jet' || m.st !== 'rec' || m.t > JET.hold + 0.05) return; const t = m.t, face = Math.cos(m.as[0]) < 0 ? -1 : 1, G = 1 / CFG.VIEW.worldPx, M = broodMouth(broodAct0(b));
  m.as.forEach((a, i) => { const ca = Math.cos(a), sa = Math.sin(a); if ((sa < -0.35 || ca * face < -0.1) !== back) return;
    const x0 = face * (M[0] - 3) * G, y0 = M[1] * G, d = b.r + JET.land, x2 = ca * d, y2 = sa * d * CFG.VIEW.tilt, X = x2 - x0, Y = y2 - y0, N = Math.hypot(X, Y) || 1, nx = -Y / N, ny = X / N, s = ny > 0 ? -1 : 1, bow = 10 * Math.abs(X) / N, cut = t > JET.hold ? (t - JET.hold) / 0.05 : 0, go = clamp((t + 0.02) / 0.04, 0, 1);
    ctx.save(); upright(ctx, v.x, v.y); pxFx(ctx, v.x + (x0 + x2) / 2, v.y + (y0 + y2) / 2, Math.abs(X) / 2 + 26, Math.abs(Y) / 2 + 26, 'danger', (dx, dy) => { const px = dx + X / 2, py = dy + Y / 2, q = (px * X + py * Y) / N / N; if (q < cut || q > go || q > 1) return 0;
      const w = (px * nx + py * ny) - s * bow * Math.sin(Math.PI * q), R1 = 6 + 13 * q, e = Math.abs(w) / R1, n = noise2((q * N - t * 900) / 16 + 90, w / 5 + 40, 3); if (e > 0.86 + n * 0.28) return 0; if (q > 0.86 && (q - 0.86) / 0.14 + e * 0.5 > 0.7 + n * 0.6) return 0; return 0.5 + (0.66 - e) * 0.8 + (n - 0.5) * 0.5; }, { k: 'jsp' + i, up: true }); ctx.restore();
  });
}
function jetFx(b, v) {   // 蓄力：酸滴從大顎滴下來；噴的時候：沿路濺起來
  const m = b.m; if (!m || m.id !== 'jet') return; const f = Math.cos(m.as[0]) < 0 ? -1 : 1, C = ['#c8504a', '#ff8a6a', '#8a2e30'], drop = (x, y, h, far, hop, i) => Feel.bits.push({ x, y, h, a: Math.random() * 7, far, hop, n: 1 + (i % 2), c: C[i % 3], t: 0 });
  if (m.st === 'wind' && m.t > 0.35 && Math.random() < 0.5) { const P = broodMouth(broodAct0(b)); drop(v.x + f * P[0] / CFG.VIEW.worldPx, v.y, -P[1] / CFG.VIEW.worldPx, 6, 2, Math.floor(Math.random() * 3)); }
  if (m.st === 'rec' && m.t < JET.hold) for (const a of m.as) for (let i = 0; i < 5; i++) { const d = b.r + 60 + Math.random() * (JET.len - 60), s = (Math.random() < 0.5 ? -1 : 1) * JET.w * 0.8; drop(v.x + Math.cos(a) * d - Math.sin(a) * s, v.y + Math.sin(a) * d + Math.cos(a) * s, 2, 10 + Math.random() * 14, 14 + Math.random() * 16, i); }
}
// 吐酸的酸彈：打得到的位置照舊（從身體邊緣往外飛），只有畫的位置從嘴巴出來，飛 MOUTH_FALL 遠時剛好落到真的位置。只看離王多遠，隊友那邊不用多傳東西
const MOUTH_FALL = 110;
function shotDraw(e) {
  const b = W.boss; if (!b || b.kind !== 'mother' || !b.m || b.m.id !== 'spit') return e;
  const v = viewPos(b), d = Math.hypot(e.x - v.x, e.y - v.y) - b.r; if (d > MOUTH_FALL) return e;
  const q = Math.atan2(e.vy, e.vx), k = 1 - clamp(d / MOUTH_FALL, 0, 1), P = CFG.VIEW.worldPx, M = broodMouth(broodAct0(b)), f = Math.cos(b.m.a != null ? b.m.a : b.a) < 0 ? -1 : 1;
  return Object.assign({}, e, { x: e.x + (v.x + f * M[0] / P - v.x - Math.cos(q) * b.r) * k, y: e.y - Math.sin(q) * b.r * k + M[1] / P / CFG.VIEW.tilt * k * (2 - k) });
}
// 甲蟲衝、蜘蛛跳：塵和殘影（記在 Feel.of(e)，怪沒了跟著清）。leapUp 蜘蛛跳多高（畫面，像素圖外框 JUMP 要夠大）
const MOB_FX = { leapUp: 62, col: '#3a2c30' };
function mobFx(e, v, spr, face, lift, dt) {   // 換段落的那一刻放一次；衝的時候一路放
  if (!MOB_ACT[e.type] || ENEMIES[e.type].curlMul) return;   // 縮成球的不是衝，沒有塵土、殘影
  const o = Feel.of(e), big = !!ENEMIES[e.type].elite, was = o.act, bx = v.x - Math.cos(e.a) * e.r, by = v.y - Math.sin(e.a) * e.r; o.act = e.st; o.actK = (o.actK || 0) - dt;
  if (e.st === 'wind' && e.t > 0.12 && o.actK <= 0) { o.actK = big ? 0.06 : 0.09; Feel.puff(bx, by + 2, big ? 4 : 2, big ? 9 : 5); }
  if (e.st === 'act' && was === 'wind') { if (big) PFX.add('kick', bx, by); for (const k of [0.6, 1.2]) Feel.puff(bx, by, big ? 14 : 8, e.r * k); }
  if (e.st === 'act' && e.type !== 'leaper' && o.actK <= 0) { o.actK = 0.03; Feel.puff(bx, by, big ? 6 : 3, e.r * 0.5); }
  if (e.type === 'leaper' && e.st === 'rec' && was === 'act') for (const k of [0.9, 1.5]) Feel.puff(v.x, v.y, 10, e.r * k);
  const L = o.leap = (o.leap || []).filter(q => W.t >= q.t && W.t - q.t < LEAP.gap * (LEAP.a.length + 1)), l = L[L.length - 1];
  if (e.st === 'act' && (!l || W.t - l.t >= LEAP.gap - 1e-6)) L.push({ x: v.x, y: v.y, up: lift, spr, face, t: W.t });
}
