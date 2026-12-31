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
  const b = W.boss, worm = b && b.kind === 'worm'; if (!b || (worm ? !Worm.mouth || !(W.t - Worm.ringT < 0.4) : !b.m || b.m.id !== 'spit')) return e;   // 巨蟲最後一圈剛吐完那招就結束：多留 0.4 秒，彈才不會跳到腳邊
  const v = viewPos(b), d = Math.hypot(e.x - v.x, e.y - v.y) - b.r; if (d > MOUTH_FALL) return e;
  const q = Math.atan2(e.vy, e.vx), k = 1 - clamp(d / MOUTH_FALL, 0, 1), P = CFG.VIEW.worldPx, M = worm ? Worm.mouth.map(v => v * P) : broodMouth(broodAct0(b)), f = worm ? 1 : Math.cos(b.m.a != null ? b.m.a : b.a) < 0 ? -1 : 1;
  return Object.assign({}, e, { x: e.x + (v.x + f * M[0] / P - v.x - Math.cos(q) * b.r) * k, y: e.y - Math.sin(q) * b.r * k + M[1] / P / CFG.VIEW.tilt * k * (2 - k) });
}
// 甲蟲衝、蜘蛛跳：塵和殘影（記在 Feel.of(e)，怪沒了跟著清）。leapUp 蜘蛛跳多高（畫面，像素圖外框 JUMP 要夠大）
const MOB_FX = { leapUp: 62, col: '#3a2c30', still: { lich: 1, brood: 1 } };   // still：沒有衝、跳，蓄力不刨地
// 小怪往後跳（躲重招）：離地一小段弧線、身體往前傾（腳先往後蹬），起跳和落地各揚一點土。只看 e.hopT（還剩幾秒）
const HOP = { up: 20, lean: 3 };
const hopUp = e => (e.hopT > 0 ? Math.sin(clamp(e.hopT / CFG.AI.hop.t, 0, 1) * Math.PI) * HOP.up : 0);
const hopLean = e => (e.hopT > 0 && e.hopT > CFG.AI.hop.t * 0.3 ? HOP.lean : 0);
function hopFx(e, v) { const o = Feel.of(e), on = e.hopT > 0; if (on !== !!o.hop) Feel.puff(v.x, v.y, on ? 6 : 9, e.r * (on ? 0.8 : 1.2)); o.hop = on; }
function mobFx(e, v, spr, face, lift, dt) {   // 換段落的那一刻放一次；衝的時候一路放
  if (!MOB_ACT[e.type] || MOB_FX.still[e.type]) return;
  const roll = e.type === 'spike', WD = roll ? 'act' : 'wind', GO = roll ? 'roll' : 'act';   // 刺甲蟲：縮著瞄＝蓄力、滾＝衝
  const o = Feel.of(e), big = !!ENEMIES[e.type].elite, was = o.act, bx = v.x - Math.cos(e.a) * e.r, by = v.y - Math.sin(e.a) * e.r; o.act = e.st; o.actK = (o.actK || 0) - dt;
  if (roll && e.st === 'rec' && was && was !== 'rec') { for (const k of [0.8, 1.4]) Feel.puff(v.x, v.y, 12, e.r * k); for (let i = 0; i < 14; i++) Feel.bits.push({ x: v.x, y: v.y, a: i / 14 * TAU + rand(-0.2, 0.2), far: rand(20, 56), h: rand(10, 28), hop: rand(12, 26), n: i % 3 ? 2 : 4, c: ['#d0c4a4', '#56605a', '#8a7a5c'][i % 3], t: 0 }); }
  if (e.st === WD && e.t > 0.12 && o.actK <= 0) { o.actK = big ? 0.06 : 0.09; Feel.puff(bx, by + 2, big ? 4 : 2, big ? 9 : 5); }
  if (e.st === GO && was === WD) { if (big) PFX.add('kick', bx, by); for (const k of [0.6, 1.2]) Feel.puff(bx, by, big ? 14 : 8, e.r * k); }
  if ((e.st === GO || e.st === 'pull') && e.type !== 'leaper' && o.actK <= 0) { o.actK = 0.03; Feel.puff(bx, by, big ? 6 : 3, e.r * 0.5); }
  if (e.type === 'leaper' && e.st === 'rec' && was === 'act') for (const k of [0.9, 1.5]) Feel.puff(v.x, v.y, 10, e.r * k);
  const L = o.leap = (o.leap || []).filter(q => W.t >= q.t && W.t - q.t < LEAP.gap * (LEAP.a.length + 1)), l = L[L.length - 1];
  if (e.st === GO && (!l || W.t - l.t >= LEAP.gap - 1e-6)) L.push({ x: v.x, y: v.y, up: lift, spr, face, t: W.t });
}
// ================= 敵人加難：骨鈴的光、酸液灘、刺球反彈、甲、假衝、王第三段的火星 =================
const PLATE = { rim: '#8fb4e6', w: 2, a: 0.95, bits: ['#8fb4e6', '#40597f', '#e8f1ff'], bar: '#8fb4e6', barBg: '#161d29' };   // 甲＝鋼藍（跟「上甲」的牌同一個藍），黃的留給王的暈條
// 護甲條：n 塊甲片，從右邊一塊一塊掉；gap 塊跟塊之間空多少
function plateBar(ctx, x, y, w, h, k, n, gap) { k = clamp(k, 0, 1) * n; const s = (w + gap) / n; ctx.fillStyle = PLATE.bar; for (let i = 0; i < n && i < k; i++) ctx.fillRect(x + i * s, y, (s - gap) * Math.min(1, k - i), h); }
const HardFx = {
  rings: [], thorns: [], cracks: [], poke: new Map(), rang: new Map(),
  since(m, e) { return m.has(e.id) ? W.t - m.get(e.id) : 9; },
  poked(e) { return this.since(this.poke, e) < 0.12; }, tolled(e) { return this.since(this.rang, e); },
  bell(ev) { this.rings.push({ x: ev.x, y: ev.y, r: ev.r, t: 0 }); const e = W.enemies.filter(q => q.type === 'bell').sort((a, b) => dist(a, ev) - dist(b, ev))[0]; if (e) this.rang.set(e.id, W.t); },
  // 刺球反彈：看扣血的事件（dot＋是刺甲蟲），隊友那邊畫的一樣
  thorn(ev) { const e = ev.dot && W.enemies.find(q => q.id === ev.e), p = playerBySlot(ev.s); if (!e || !p || e.type !== 'spike') return; this.poke.set(e.id, W.t); this.thorns.push({ x: e.x, y: e.y, a: angTo(e, p), d: Math.min(dist(e, p), 150), r: e.r, t: 0, id: e.id }); },
  crack(ev) {   // 甲破：黃片往四面噴、黃圈
    const e = W.enemies.find(q => q.id === ev.id) || W.boss, r = e ? e.r : 14; this.cracks.push({ x: ev.x, y: ev.y, r, t: 0 });
    for (let i = 0; i < 16; i++) Feel.bits.push({ x: ev.x + rand(-0.6, 0.6) * r, y: ev.y + rand(-0.3, 0.3) * r, a: i / 16 * TAU + rand(-0.2, 0.2), far: rand(12, 48) + r, h: rand(8, 26), hop: rand(12, 26), n: i % 3 ? 3 : 5, c: PLATE.bits[i % 3], t: 0 });
  },
  tick(dt) { for (const k of ['rings', 'thorns', 'cracks']) { for (const q of this[k]) q.t += dt; this[k] = this[k].filter(q => q.t < 0.5); } if (this.poke.size + this.rang.size > 200) { this.poke.clear(); this.rang.clear(); } },
  // 假衝的線：只有兩條、不填滿、比較短；停住那一下變灰消失（off 0→1）
  sham(ctx, e, v, off) { if (off >= 1) return; ctx.save(); ctx.translate(v.x, v.y); ctx.rotate(e.a); ctx.globalAlpha = 1 - off; ctx.strokeStyle = off ? '#9e9287' : `rgb(${TELE_RGB})`; ctx.lineWidth = 1 / CFG.VIEW.worldPx; ctx.beginPath(); for (const s of [-1, 1]) { ctx.moveTo(e.r, s * e.r); ctx.lineTo(190, s * e.r); } ctx.stroke(); ctx.restore(); },
  // 王第三段：身上一直往上冒火星
  rage(b, v, face) { if (Math.random() > 0.4) return; const worm = b.kind === 'worm', q = worm && Worm.spots.length ? pick(Worm.spots) : null, x = q ? q[0][0] : v.x - face * b.r * rand(0, 1.3), y = v.y; Feel.bits.push({ x: x + rand(-10, 10), y, a: rand(0, TAU), far: rand(4, 26), h: q ? q[1] : rand(30, 64), hop: rand(22, 46), n: Math.random() < 0.3 ? 3 : 2, c: pick(['#ff8a4a', '#ffe0a0', '#d8502a']), t: 0 }); },
  // 地上：酸液灘 → 鈴的範圍 → 被罩到的怪腳下一圈
  ground(ctx, dt) {
    this.tick(dt); drawAcids(ctx, W.acids || []);
    for (const q of this.rings) { const k = clamp(q.t / 0.32, 0, 1), f = 1 - clamp((q.t - 0.2) / 0.3, 0, 1); pxRing(ctx, q.x, q.y, q.r * (0.15 + 0.85 * k * (2 - k)), f, 'bell', 3, 7, { k: q }); if (q.t > 0.1) pxRing(ctx, q.x, q.y, q.r * 0.75 * clamp((q.t - 0.1) / 0.3, 0, 1), f * 0.6, 'bell', 2, 9, { k: q.x + 'r2' + q.y }); }
    for (const e of W.enemies) {
      const v = R.ease.get('e' + e.id) || e, T = ENEMIES[e.type];
      if (e.type === 'bell' && e.st === 'wind' && !(e.stun > 0)) {
        const k = clamp(e.t / T.wind, 0, 1); pxDots(ctx, v.x, v.y, T.ring, 'bell', 0.4 + 0.4 * k, 7, 4, { k: 'bw' + e.id }); pxDots(ctx, v.x, v.y, T.ring * (1 - k) + 14, 'bell', 0.3 + 0.4 * k, 6, 3, { k: 'bi' + e.id });
        for (const o of W.enemies) if (o !== e && !(o.ward > 0) && dist(o, e) < T.ring) { const u = R.ease.get('e' + o.id) || o; pxDots(ctx, u.x, u.y, o.r + 9, 'bell', 0.3 + 0.4 * k, 6, 3, { k: 'bt' + o.id }); }   // 等一下會被罩到的
      }
      if (e.ward > 0) pxGauge(ctx, v.x, v.y, (e.r + 9) * 1.05, clamp(e.ward / ENEMIES.bell.ward, 0, 1), 'bell', 2.4, { k: 'wd' + e.id });   // 剩多久
    }
  },
  // 站著的那層：磷火往上飄、反彈的骨刺、甲破那一圈
  over(ctx) {
    const G = 1 / CFG.VIEW.worldPx;
    for (const e of W.enemies) if (e.ward > 0) {
      const v = R.ease.get('e' + e.id) || e, h = Math.max(20, monSprite(e.type, e.r, MON_STAND).ay * G); ctx.save(); upright(ctx, v.x, v.y); ctx.globalAlpha = clamp(e.ward / 0.3, 0, 1);
      for (let i = 0; i < 6; i++) { const u = mod(W.t * 0.7 + i / 6 + e.id * 0.13, 1), a = i * 2.4 + W.t * 1.2, x = v.x + Math.round(Math.cos(a) * (e.r + 7) / G) * G, y = v.y + Math.round((Math.sin(a) * (e.r + 7) * CFG.VIEW.tilt - u * h) / G) * G, n = u > 0.7 ? 1 : 2; ctx.fillStyle = '#0e2624'; ctx.fillRect(x - G, y - G, (n + 2) * G, (n + 3) * G); ctx.fillStyle = u < 0.35 ? '#e8f4e6' : '#8fdcc8'; ctx.fillRect(x, y, n * G, (n + 1) * G); }
      ctx.restore();
    }
    for (const q of this.thorns) { const f = clamp(1 - q.t / 0.2, 0, 1); if (f <= 0) continue; const go = clamp(q.t / 0.07, 0, 1); for (const o of [-0.2, 0, 0.2]) { const d1 = q.r + (q.d - q.r) * go * (o ? 0.8 : 1); ctx.save(); ctx.translate(0, -24); pxStreak(ctx, q.x, q.y, q.a + o, Math.max(q.r, d1 - 46), d1, o ? 3 : 4.4, 'danger', f, { k: q.id + 'th' + o }); pxStreak(ctx, q.x, q.y, q.a + o, Math.max(q.r, d1 - 15), d1 + 4, o ? 3 : 4, 'steel', f, { k: q.id + 'tb' + o }); ctx.restore(); } }
    for (const q of this.cracks) { const f = clamp(1 - q.t / 0.34, 0, 1), k = clamp(q.t / 0.16, 0, 1); if (f > 0) { pxRing(ctx, q.x, q.y, q.r * (1.1 + 2 * k * (2 - k)), f, 'plate', 4, 3, { k: q }); } }
  },
};
// 酸液灘：好幾灘連成一片（重疊的地方不加深），整片外緣一道亮邊＝踩到就痛的邊；裡面暗、冒泡（黃綠＝酸；危險紅只給快打過來的）；最後 0.5 秒散成點
function drawAcids(ctx, L) {
  const G = 1 / CFG.VIEW.worldPx, D = L.map(z => ({ x: z.x, y: z.y, R: z.r * clamp(0.4 + z.t / 0.15 * 0.6, 0, 1), f: clamp((z.life - z.t) / 0.5, 0, 1), id: z.id }));
  D.forEach((z, i) => { const N = D.map((q, j) => ({ q, j, dx: q.x - z.x, dy: q.y - z.y })).filter(o => o.j !== i && Math.hypot(o.dx, o.dy) < z.R + o.q.R), bt = Math.floor(W.t * 6);
    pxFx(ctx, z.x, z.y, z.R + 2, z.R + 2, 'acid', (dx, dy) => { let b = z.R - rad(dx, dy); if (b < 0) return 0; for (const o of N) { const c = o.q.R - rad(dx - o.dx, dy - o.dy); if (c >= 0) { if (o.j < i && o.q.f >= 1) return 0; if (c > b) b = c; } }
      if (b < 1.8 * G) return 0.66 * z.f; const X = Math.floor((z.x + dx) / G), Y = Math.floor((z.y + dy) * CFG.VIEW.tilt / G), hx = Math.floor(X / 6), hy = Math.floor(Y / 5), h = hash2(hx, hy, 4), ph = mod(bt + Math.floor(h * 40), 18), px = mod(X, 6), py = mod(Y, 5);
      if (h > 0.55 && ph < 5 && b > 5 * G) { if (ph < 3 ? px > 0 && px < 4 && py > 0 && py < 4 && !(ph === 2 && px === 2 && py === 2) : (px === 0 || px === 4) && py === 2) return (px === 1 && py === 1 ? 1 : 0.72) * z.f; }
      return (0.36 + (noise2(X / 9 + W.t * 0.5, Y / 5, 6) - 0.5) * 0.36 + (b < 4 * G ? -0.1 : 0)) * z.f; }, { k: 'sl' + z.id }); });
}
