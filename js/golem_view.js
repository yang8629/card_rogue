// DECKSTRIKE · golem_view.js：拼骨巨像什麼時候畫什麼（規則 golem.js；圖 golem_art.js；手和招式的畫法 golem_fx.js；畫面規範「拼骨巨像」）
//   只看快照有的東西（b.hands、b.m、W.tele 的 look、W.eb）和事件（handslam 砸到地、handclap 夾、handsweep 開始掃、handbreak 碎、handgrow 長回來、eboom 石頭落地），隊友看到的一樣
'use strict';
const isGolem = b => !!b && b.kind === 'golem', GOLEM_AT = { side: 118, dy: 34, up: 118, fist: 74 };   // 平常手畫在身體旁邊多遠（規則的 84 會蓋到身體，那時候打不到，只管畫）、舉多高
const GolemView = {
  H: new Map(), marks: [], P: { a: 'rest', b: 'rest', t: 9, d: 0.15 }, rub: null, n: 0, fell: false,
  reset() { this.H.clear(); this.marks = []; this.P = { a: 'rest', b: 'rest', t: 9, d: 0.15 }; this.rub = null; this.fell = false; GolemFx.bits = []; },
  crack(x, y, r) { this.marks.push({ id: ++this.n % 97, x, y, r, t: 0, dur: 3.2 }); },
  boom(x, y, r, sh) { Fx.shake = Math.max(Fx.shake, sh); for (const k of [0.4, 0.7, 1]) Feel.puff(x, y, 14, r * k); this.crack(x, y, r); },
  // 回傳 true＝這裡畫了，不用通用的
  on(ev) {
    const { x, y } = ev;
    if (ev.k === 'handslam') { this.boom(x, y, 88, ev.big ? 13 : 9); return true; }
    if (ev.k === 'handclap') { this.boom(x, y, 70, 9); for (const s of [-1, 1]) Feel.puff(x, y + s * 24, 12, 30); return true; }
    if (ev.k === 'handsweep') { this.rub = { rub: 1, x, x1: x, y, a: ev.a, t: 0, dur: 3, n: 0 }; this.marks.push(this.rub); return true; }
    if (ev.k === 'handbreak') { Fx.shake = Math.max(Fx.shake, 11); Feel.puff(x, y, 22, 50); GolemFx.shards(x, y, 34, 46, 170, 1); return true; }
    if (ev.k === 'handgrow') { Feel.puff(x, y, 16, 60); GolemFx.shards(x, y, 14, 30, 110); return true; }
    if (ev.k !== 'eboom' || ev.by !== 'golem') return false;
    if (ev.look === 'grock') { Fx.shake = Math.max(Fx.shake, 5); Feel.puff(x, y, 10, 26); GolemFx.shards(x, y, 7, 14, 90, 1); } return true;   // 拍下去的紅圈由 handslam 畫
  },
  // ---------- 身體現在什麼姿勢：[名字, 幾秒換過去] ----------
  want(b) {
    const m = b.m, V = BOSSES.golem.moves, rest = b.phase > 2 ? 'rage' : 'rest', dn = BossDaze.fallT(b); if (dn >= 0) return dn < 0.18 ? ['reel', 0.12] : b.stun > 0.42 ? ['heap', 0.2] : [rest, 0.4];
    const side = i => (i ? 'R' : ''), gone = handsOf(b, 'gone'); if (m) {
      if (m.id === 'slap' || m.id === 'flurry') { if (m.st === 'rec') return ['drop2', 0.1]; const L = m.L || [], two = L.length > 1, i = L[0] ? L[0].h : 0; return m.st === 'fall' && m.t > V[m.id].hold - 0.1 ? [two ? 'drop2' : 'drop' + side(i), 0.1] : [two ? 'lift2' : 'lift' + side(i), 0.25]; }
      if (m.id === 'sweep') return m.st === 'wind' ? ['lift' + side(m.h), 0.3] : ['drop' + side(m.h), 0.15];
      if (m.id === 'clap' || m.id === 'hammer') return m.st === 'wind' && m.t < V[m.id].wind - 0.1 ? ['lift2', 0.3] : ['drop2', 0.1];
      if (m.id === 'bones') return m.st === 'wind' ? ['suck', 0.25] : m.t < 0.45 ? ['blow', 0.07] : [rest, 0.3];
    }
    return handsOf(b, 'stuck').length ? ['drop' + (handsOf(b, 'stuck').length > 1 ? '2' : side(handsOf(b, 'stuck')[0].i)), 0.2] : gone.length === 1 ? ['pull' + side(gone[0].i), 0.3] : [rest, 0.3];
  },
  pose() { const P = this.P, k = P.t / P.d; return k >= 1 || P.a === P.b ? P.b : [P.a, P.b, k]; },
  // ---------- 一隻手現在該在哪：x y 地上、h 離地幾格、pose、s 朝哪、sh 影子多黑、snap＝不慢慢跟（跟著規則的位置） ----------
  target(b, h, q) {
    const m = b.m, V = BOSSES.golem.moves, s = h.i ? 1 : -1, A = GOLEM_AT, idle = { x: b.x + s * A.side, y: b.y + A.dy, h: 9 + 3 * Math.sin(W.t * 2.2 + s), pose: 'hang', s, rate: 8 };
    if (h.st === 'stuck') { if (m) q.stick = { slap: 'flat', flurry: 'flat', sweep: 'wipe', clap: 'clap', hammer: 'fist' }[m.id] || q.stick; const k = q.stick || 'flat'; return { x: h.x + s * ({ clap: -15, fist: 10 }[k] || 0), y: h.y, h: 0, pose: k, s: k === 'wipe' ? q.s : s, snap: 1 }; }
    q.stick = null; if (h.st !== 'move' || !m) return idle;
    if (m.id === 'slap' || m.id === 'flurry') { const L = (m.L || []).find(z => z.h === h.i), U = V[m.id]; if (!L) return idle; if (m.st === 'aim') { const k = clamp(m.t / U.follow, 0, 1); return { x: L.tx, y: L.ty, h: A.up, pose: 'over', s, rate: 12, sh: 0.15 + 0.35 * k, dots: k > 0.3 ? { x: L.tx, y: L.ty, r: U.r } : null }; } const u = clamp((m.t - U.hold + 0.1) / 0.1, 0, 1); return { x: L.tx, y: L.ty, h: u > 0 ? (A.up + 14) * (1 - u * u) : A.up + 14 * m.t / U.hold, pose: u > 0 ? 'flat' : 'over', s, snap: 1, sh: 0.5 + 0.5 * clamp(m.t / U.hold, 0, 1), d: 0.1 }; }
    if (m.id === 'sweep') { const d = Math.cos(m.a) < 0 ? -1 : 1; if (m.st === 'wind') return { x: m.x + d * 30, y: m.y, h: 4, pose: 'wipe', s: d, rate: 9, arc: 1 }; const g = golemSweep(m); return { x: g.x, y: m.y, h: 0, pose: 'wipe', s: d, snap: 1 }; }
    if (m.id === 'clap') { const u = clamp((m.t - V.clap.wind + 0.1) / 0.1, 0, 1); return { x: m.x + s * lerp(V.clap.gap + 14 * clamp((m.t - 0.5) * 6, 0, 1), 21, u * u), y: m.y + 4, h: 3, pose: 'clap', s, snap: m.t > 0.45, rate: 11 }; }
    if (m.id === 'hammer') { const u = clamp((m.t - V.hammer.wind + 0.1) / 0.1, 0, 1); return { x: m.x + s * 50, y: m.y, h: A.fist * (1 - u * u), pose: 'fist', s, snap: u > 0, rate: 9, sh: 0.2 + 0.6 * clamp(m.t / V.hammer.wind, 0, 1), fist: 1 }; }
    return idle;
  },
  update(dt) {
    GolemFx.step(dt); for (const c of this.marks) c.t += dt; this.marks = this.marks.filter(c => c.t < c.dur); const b = W.boss; if (!isGolem(b) || !(b.hp > 0) || !b.hands) { this.H.clear(); return; }
    const [to, d] = this.want(b), P = this.P; P.t += dt; if (P.b !== to) { const k = P.t / P.d; Object.assign(P, { a: k > 0.5 ? P.b : P.a, b: to, t: 0, d }); if (to === 'reel') this.fell = false; }
    if (to === 'heap' && !this.fell) { this.fell = true; Fx.shake = Math.max(Fx.shake, 14); for (const k of [0.8, 1.2, 1.7]) Feel.puff(b.x, b.y, 22, 60 * k); GolemFx.shards(b.x, b.y, 40, 60, 200, 1); }
    const ids = new Set(); for (const h of b.hands) {
      if (h.st === 'gone' || h.st === 'down') continue; ids.add(h.id); let q = this.H.get(h.id); if (!q) this.H.set(h.id, (q = { i: h.i, x: b.x, y: b.y + 20, h: 30, pose: 'hang', from: 'hang', pt: 1, pd: 0.2, s: h.i ? 1 : -1, dmg: h.dmg, hit: 9 }));
      const T = this.target(b, h, q), k = T.snap ? 1 : 1 - Math.exp(-dt * T.rate); q.x = lerp(q.x, T.x, k); q.y = lerp(q.y, T.y, k); q.h = lerp(q.h, T.h, k); q.s = T.s; q.sh = T.sh || 0; q.fist = T.fist; q.dots = T.dots; q.hit += dt; if (h.dmg > q.dmg) { q.hit = 0; GolemFx.shards(h.x, h.y, 4, 30, 70); } q.dmg = h.dmg;
      q.hp = clamp(1 - h.dmg / (b.maxhp * HAND.part), 0, 1); q.hurt = q.hp < 0.35 ? 2 : q.hp < 0.7 ? 1 : 0; q.stuck = h.st === 'stuck' ? h.t : null; q.left = HAND.stuck - h.t; if (q.pose !== T.pose) { q.from = q.pt > 0.5 ? q.pose : q.from; q.pose = T.pose; q.pt = q.stuck != null ? 1 : 0; q.pd = T.d || 0.22; } else q.pt = Math.min(1, q.pt + dt / q.pd);
    }
    for (const id of this.H.keys()) if (!ids.has(id)) this.H.delete(id);
    const m = b.m, r = this.rub; if (r && m && m.id === 'sweep' && m.st === 'go') { const g = golemSweep(m), d = Math.cos(m.a) < 0 ? -1 : 1; r.x1 = g.x; Fx.shake = Math.max(Fx.shake, 2.5); if (r.n++ % 2 === 0) for (const o of [-36, 0, 36]) Feel.puff(g.x + d * 26, r.y + o, 5, 16); } else if (r && (!m || m.id !== 'sweep' || m.st === 'rec')) { this.rub = null; if (m && m.st === 'rec') this.boom(r.x1, r.y, 60, 7); }
  },
  // ---------- 地上（紅圈下面）：裂痕、刮出來的溝 ----------
  ground(ctx) { for (const c of this.marks) { ctx.save(); if (c.rub) GolemFx.rub(ctx, c.x, c.x1, c.y, clamp((c.dur - c.t) / 1.5, 0, 1)); else { ctx.globalAlpha *= clamp((c.dur - c.t) / 0.5, 0, 1); GolemFx.cracks(ctx, c.x, c.y, c.r, c.id, Math.min(1, 0.4 + c.t * 8)); } ctx.restore(); } },
  // ---------- 站著的 ----------
  stand(ctx, stand) {
    const b = W.boss; if (!isGolem(b) || !(b.hp > 0)) return; const v = viewPos(b);
    for (const q of this.H.values()) { const D = Object.assign({}, q, { pose: q.pt < 1 && q.from !== q.pose ? [q.from, q.pose, q.pt] : q.pose }); stand.push([q.h > 60 ? q.y + 400 : q.y + (q.stuck != null ? -4 : 0), () => GolemFx.hand(ctx, D, b.phase)]); if (q.pose === 'hang' && !(b.stun > 0)) stand.push([b.y + 1, () => GolemFx.link(ctx, b, v, q, [q.s * 44, -84])]); }
  },
  boss(ctx, b) {
    const v = viewPos(b), P = CFG.VIEW.worldPx, dn = BossDaze.fallT(b) >= 0, fl = b.flash > 0 || UltFx.white(b), p = this.pose(), still = p === 'rest' || p === 'rage', w = BossDaze.sway(b); pxShadow(ctx, v.x, v.y, 76, 30, 0.35);
    ctx.save(); ctx.translate(v.x, v.y); blitLean(ctx, golemSprite(b.phase, fl, fl && Array.isArray(p) ? p[1] : p, still ? animF(7, 8) : 0), dn ? 0 : w[0] * 0.5, dn ? 0 : w[1] * 0.5); ctx.restore(); GapFx.head.set(b.id, [v.x, v.y - (dn ? 82 : 128) / P]); if (b.phase > 2 && !dn) HardFx.rage(b, v, 1);
  },
  // ---------- 預兆（影子在紅圈下面；拍的紅圈、石頭的紅圈是 W.tele，通用的畫） ----------
  tele(ctx, b) {
    for (const q of this.H.values()) { if (q.sh) GolemFx.shade(ctx, q.x, q.y, q.s, q.sh, q.fist); if (q.dots) pxDots(ctx, q.dots.x, q.dots.y, q.dots.r, 'danger', 0.75, 6, 3, { k: 'gf' + q.i }); }
    for (const c of W.tele) if (c.look === 'grock') { const u = clamp(c.t / c.dur, 0, 1); ctx.fillStyle = `rgba(6,3,2,${0.5 * u})`; ctx.beginPath(); ctx.arc(c.x, c.y, c.r * 0.5 * (0.4 + 0.6 * u), 0, 7); ctx.fill(); }
    const m = b.m; if (!m || b.stun > 0) return; const V = BOSSES.golem.moves[m.id], d = Math.cos(m.a) < 0 ? -1 : 1;
    if (m.id === 'sweep' && m.st === 'wind') GolemFx.lane(ctx, m.x, m.x + d * m.len, m.y, V.wide, m.t, V.wind); if (m.id === 'sweep' && m.st === 'go') { const g = golemSweep(m); if (g.go > 4) GolemFx.lane(ctx, g.x, m.x + d * m.len, m.y, V.wide, 9, 9.9); }
    if (m.id === 'clap' && m.st === 'wind') GolemFx.jaws(ctx, m.x, m.y, V.reach, m.t, V.wind); if (m.id === 'hammer' && m.st === 'wind') GolemFx.ring(ctx, m.x, m.y, V.r, m.t, V.wind);
    if (m.id === 'bones' && m.st === 'wind') { const F = fighters(); ctx.save(); ctx.translate(b.x, b.y); for (const p of F) for (let i = 0; i < V.n; i++) { ctx.save(); ctx.rotate(angTo(b, p) + (i / (V.n - 1) - 0.5) * V.fan); teleLine(ctx, clamp(m.t / V.wind, 0, 1), V.wind - m.t, b.r, 0, 0, 260); ctx.restore(); } ctx.restore(); }
  },
  // ---------- 最上面：掉下來的石頭、碎骨頭 ----------
  over(ctx) { for (const c of W.tele) if (c.look === 'grock') GolemFx.rock(ctx, c); GolemFx.drawBits(ctx); },
};
