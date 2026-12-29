// DECKSTRIKE · queen_view.js：墓穴蛛后和網的畫面（規則 queen.js；圖 queen_art.js；網、絲、腳的畫法 queen_fx.js；畫面規範「墓穴蛛后和網」）
//   只看快照有的東西（W.webs、W.tele 的 look、b.m）和事件（webtear 衝破、websnap 線斷、webcut 割下去、qstab 刺、webpop 爬出來、eboom 落地），隊友看到的一樣
'use strict';

const QUEEN_ACTS = [...Array(16).keys()].map(i => 'idle/' + i).concat([...Array(8).keys()].map(i => 'walk/' + i), Object.entries(QUEEN_ACT).flatMap(([id, S]) => Object.entries(S).flatMap(([st, L]) => Array.from({ length: Math.ceil(L[L.length - 1][0] * QUEEN_FPS) + 1 }, (_, i) => `${id}/${st}/${i}`))));   // 會用到的每一張（先做好，char_art.js Warm）
const queenDown = t => queenFrame('down', 'down', t), isQueen = b => !!b && b.kind === 'queen';
const QueenView = {
  gait: { x: null, y: 0, go: 0, still: 9 }, torn: [], cuts: [], snaps: [], stabs: [], key: '', UP: null,
  reset() { this.torn = []; this.cuts = []; this.snaps = []; this.stabs = []; this.key = ''; this.gait = { x: null, y: 0, go: 0, still: 9 }; QueenFx.bits = []; },
  // 回傳 true＝這裡畫了，不用通用的
  on(ev) {
    const seg = L => L.map(([x0, y0, x1, y1]) => [{ x: x0, y: y0 }, { x: x1, y: y1 }]);
    if (ev.k === 'webtear') { const w = W.webs.find(q => q.id === ev.id); this.torn.push({ id: ev.id, x: ev.x, y: ev.y, t: w ? w.t : 1, left: 9, tear: { a: ev.a, t: 0 } }); QueenFx.scraps(ev.x, ev.y, 26, ev.a, 260); return true; }
    if (ev.k === 'webcut') { const L = seg(ev.L); this.cuts.push({ L, t: 0 }); Fx.shake = Math.max(Fx.shake, 8); for (const [, c] of L) QueenFx.scraps(c.x, c.y, 14, null, 200); return true; }
    if (ev.k === 'websnap') { this.snaps.push({ L: seg(ev.L), t: 0 }); return true; }
    if (ev.k === 'webpop') { QueenFx.scraps(ev.x, ev.y, 22, null, 170, 16); return true; }
    if (ev.k === 'qstab') {
      const n = ev.n; if (n) this.stabs.push({ id: 7, a: ev.a - (n > 1 ? 0.07 : 0), len: ev.len, t: 0, far: 1 }); if (n !== 1) this.stabs.push({ id: n, a: ev.a + (n > 1 ? 0.07 : 0), len: ev.len, t: 0 });
      Fx.shake = Math.max(Fx.shake, n > 1 ? 8 : 4); const x = ev.x + Math.cos(ev.a) * ev.len, y = ev.y + Math.sin(ev.a) * ev.len; Feel.puff(x, y, 14, 16); Feel.puff(x, y, 10, 30); return true;
    }
    if (ev.k !== 'eboom' || ev.by !== 'queen') return false;
    if (ev.look) { QueenFx.scraps(ev.x, ev.y, 8, null, 120, 4); Feel.puff(ev.x, ev.y, 10, QWEB.r * 0.8); return true; }   // 一張網落地
    Fx.shake = Math.max(Fx.shake, 13); Fx.ring(ev.x, ev.y, 20, ev.r, 0.35, '#ff3b5c', 6); for (const k of [0.9, 1.4, 2]) Feel.puff(ev.x, ev.y, 22, 46 * k); return true;
  },
  update(dt) {
    for (const k of ['torn', 'cuts', 'snaps', 'stabs']) for (const o of this[k]) if (o.tear) o.tear.t += dt; else o.t += dt;
    this.torn = this.torn.filter(o => o.tear.t < QWEB.tear); this.cuts = this.cuts.filter(o => o.t < 0.22); this.snaps = this.snaps.filter(o => o.t < 0.3); this.stabs = this.stabs.filter(o => o.t < 0.3); QueenFx.step(dt);
    const b = W.boss, m = isQueen(b) && b.m, key = m ? m.id + m.st + (m.id === 'drop' && m.t > 0.2 || m.id === 'hang' && m.st === 'wind' && m.t > 0.3 ? 1 : 0) : ''; if (key === this.key) return; this.key = key;
    if (key === 'droprec1') { Fx.shake = Math.max(Fx.shake, 9); for (const k of [0.9, 1.4]) Feel.puff(b.x, b.y, 22, b.r * k); QueenFx.scraps(b.x, b.y, 14, null, 160, 40); }
    if (key === 'hangwind1') for (const k of [0.6, 1]) Feel.puff(b.x, b.y, 14, b.r * k);
  },
  // ---------- 牠自己 ----------
  // 離地幾格；null＝在天上看不到
  lift(b) {
    const m = b.m, V = BOSSES.queen.moves; if (!m || b.stun > 0) return 0;
    if (m.id === 'line') return m.st === 'wind' ? 26 * clamp(m.t / V.line.pull, 0, 1) : Math.max(0, 26 * (1 - m.t / 0.1));
    if (m.id === 'drop') return 26 * Math.max(0, 1 - (m.t / 0.2) ** 2);
    if (m.id !== 'hang' || m.st === 'rec') return 0;
    if (m.st === 'wind') return 560 * clamp((m.t - V.hang.rise + 0.35) / 0.35, 0, 1) ** 2;
    const k = m.st === 'fall' ? m.t / V.hang.hold : 0; return k > 0.72 ? 520 * (1 - clamp((k - 0.72) / 0.28, 0, 1) ** 1.5) : null;
  },
  silk: b => !!b.m && !(b.stun > 0) && ((b.m.id === 'line' && b.m.st === 'wind') || (b.m.id === 'hang' && (b.m.st === 'fall' || (b.m.st === 'wind' && b.m.t > 0.3)))),
  frame(b) {
    const m = b.m, G = this.gait, dn = BossDaze.fallT(b); if (dn >= 0) return queenDown(dn);
    if (m && QUEEN_ACT[m.id] && QUEEN_ACT[m.id][m.st]) return queenFrame(m.id, m.st, m.id === 'spit' && m.t >= BOSSES.queen.moves.spit.again ? m.t - BOSSES.queen.moves.spit.again : m.t); return G.still < 0.12 ? 'walk/' + Math.floor(G.go / QUEEN_STEP * 8) % 8 : 'idle/' + animF(8, 16);
  },
  face: b => (Math.cos(b.m && b.m.a != null ? b.m.a : b.a) < 0 ? -1 : 1),
  at(b, k) { const v = viewPos(b), h = queenAt(this.frame(b), b.phase)[k], P = CFG.VIEW.worldPx; return { x: v.x + this.face(b) * h[0] / P, y: v.y, h: (this.lift(b) || 0) - h[1] }; },   // 嘴巴、尾巴、手（世界座標＋離地幾格）
  box(b) { if (!(this.lift(b) > 20)) return BOSS_BOX; const B = this.UP || (this.UP = BOSS_BOX.slice()); B[2] = 700; return B; },   // 在半空中：框加高才不會被切掉
  boss(ctx, b, dt) {
    const v = viewPos(b), G = this.gait, far = G.x == null ? 0 : Math.hypot(v.x - G.x, v.y - G.y); G.x = v.x; G.y = v.y; if (far < 60) G.go += far; G.still = far > 0.2 ? 0 : G.still + dt;
    const lift = this.lift(b); if (lift == null) return; const face = this.face(b), P = CFG.VIEW.worldPx, act = this.frame(b), dn = act.startsWith('d'), low = clamp(1 - lift / 420, 0, 1), at = queenAt(act, b.phase);
    pxShadow(ctx, v.x, v.y, 62 * (0.4 + 0.6 * low), 26 * (0.4 + 0.6 * low), 0.35);
    if (this.silk(b)) { const x = v.x + face * at.tail[0] / P, y = v.y + (at.tail[1] - lift) / P; ctx.fillStyle = INK; ctx.fillRect(x - 1.5 / P, y - 900, 3 / P, 900); ctx.fillStyle = '#d8d2c4'; ctx.fillRect(x - 0.5 / P, y - 900, 1 / P, 900); }
    const spr = queenSprite(b.r, b.phase, b.flash > 0 || UltFx.white(b), act, dn), w = BossDaze.sway(b), p = panting(b); ctx.save(); ctx.translate(v.x, v.y - lift / P); ctx.scale(face, 1); blitLean(ctx, spr, w[0], w[1]);
    if (b.m && !dn && p >= 0.2) GapFx.puff(ctx, p - 0.2, at.mouth[0] / P, at.mouth[1] / P, 2); ctx.restore();
    const up = dn ? queenPose(...act.split('/').slice(0, 2), +act.split('/')[2]).up : 0; GapFx.head.set(b.id, [v.x + face * lerp(at.head[0], 10, up) / P, v.y + (lerp(at.head[1] - 26, -78, up) - lift) / P]);   // 腳朝天會擋住頭：星星移到腳上面
    if (b.phase > 2 && !dn && lift < 20) HardFx.rage(b, v, face);
  },
  // ---------- 預兆 ----------
  tele(ctx, b) {
    const m = b.m, V = BOSSES.queen.moves; if (!m || b.stun > 0) return;
    if (m.id === 'line' && m.st === 'wind' && m.t >= V.line.pull) { const k = m.t - V.line.pull, P = linePts(b, m); QueenFx.lanes(ctx, P.slice(1).map((q, i) => [P[i], q]), clamp(k / V.line.wait, 0, 1), V.line.wait - k); }
    if (m.id === 'stab' && m.st !== 'rec') { const v = viewPos(b), s = stabShape(b, m); ctx.save(); ctx.translate(v.x, v.y); ctx.rotate(s.a); ctx.translate(b.r * 0.6, 0); tele(ctx, clamp(m.t / V.stab.gap, 0, 1), s.left, teleRect(ctx, s.len - b.r * 0.6, s.w / 2)); ctx.restore(); }
    if (m.id === 'hang' && (m.st === 'up' || (m.st === 'fall' && m.t < V.hang.hold))) { const up = m.st === 'up'; QueenFx.shade(ctx, m.tx, m.ty, up ? 0.2 + 0.4 * clamp(m.t / V.hang.follow, 0, 1) : 0.6 + 0.4 * clamp(m.t / V.hang.hold, 0, 1), 1); if (up) pxDots(ctx, m.tx, m.ty, V.hang.r, 'danger', 0.62, 7, 3, { k: 'qsh' }); }
  },
  // ---------- 地上（紅圈下面） ----------
  ground(ctx) {
    const b = W.boss, line = (isQueen(b) && b.m && b.m.line) || [], feet = W.webs.length ? W.players.filter(p => !p.gone && webOn(p)) : [];
    for (const w of W.webs) if (!this.torn.some(q => q.id === w.id)) safe(ctx, () => QueenFx.web(ctx, { id: w.id, x: w.x, y: w.y, t: w.t, left: w.life - w.t, pull: line.includes(w.id) }, feet));
    for (const w of this.torn) safe(ctx, () => QueenFx.web(ctx, w)); for (const c of this.cuts) safe(ctx, () => QueenFx.slice(ctx, c.L, c.t));
    if (isQueen(b)) for (const s of this.stabs) if (s.t < 0.22) { const v = viewPos(b); safe(ctx, () => pxStreak(ctx, v.x, v.y, s.a, b.r * 0.6, s.len, BOSSES.queen.moves.stab.wide / 2, 'danger', 1 - s.t / 0.22, { k: 'qst' + s.id })); }
  },
  // ---------- 站著的東西照前後排：繭、腳上的絲、戳出去的腳、拉著的線 ----------
  stand(ctx, stand) {
    for (const w of W.webs) if (w.sac >= 0) stand.push([w.y, () => QueenFx.sac(ctx, w, clamp(w.sac / WEB.hatch, 0, 0.999), W.t)]);
    if (W.webs.length) for (const p of W.players) if (!p.gone && webOn(p) && !(p.dashT > 0 || p.dashing)) stand.push([p.y + 0.5, () => { const v = p.slot === Net.mySlot ? p : R.ease.get('p' + p.slot) || p; QueenFx.stuck(ctx, v, W.t); }]);
    for (const { L, t } of this.snaps) { const k = t / 0.3; for (const [a, c] of L) stand.push([Math.min(a.y, c.y) - 1, () => { for (const [p, q] of [[a, c], [c, a]]) QueenFx.thread(ctx, { x: p.x, y: p.y, h: 5 }, { x: q.x, y: q.y, h: 5 }, { k1: 0.45 * (1 - k), sag: 26 * k, shake: 5 }); }]); }
    const b = W.boss; if (!isQueen(b) || b.hp <= 0) return; const m = b.m, V = BOSSES.queen.moves.line;
    for (const s of this.stabs) stand.push([Math.max(b.y, b.y + Math.sin(s.a) * s.len) + 1, () => QueenFx.leg(ctx, viewPos(b), this.face(b), s.a, s.len, s.t < 0.05 ? s.t / 0.05 : s.t < 0.2 ? 1 : 1 - (s.t - 0.2) / 0.1, s.far)]);
    if (!m || m.id !== 'line' || m.st !== 'wind' || b.stun > 0) return;
    const P = linePts(b, m), n = P.length - 1, left = V.pull + V.wait - m.t, red = m.t >= V.pull;
    for (let i = 0; i < n; i++) { const k = clamp(m.t / V.pull * n - i, 0, 1), c = P[i + 1]; if (k > 0) stand.push([Math.min(P[i].y, c.y) - 1, () => QueenFx.thread(ctx, i ? { x: P[i].x, y: P[i].y, h: 5 } : this.at(b, 'hand'), { x: c.x, y: c.y, h: 5 }, { k1: k, col: red ? (left < TELE_FLASH ? '#ffffff' : '#ff8a96') : '#e4decf', wd: red ? 2 : 1, sag: red ? 0 : 6 * (1 - k * 0.5), shake: red ? 1.4 : 0 })]); }
  },
  // ---------- 最上面：掉下來的絲球、尾巴噴的絲、碎絲 ----------
  over(ctx) {
    const b = W.boss, q = isQueen(b) && b.hp > 0 ? b : null;
    for (const c of W.tele) {
      const u = clamp(c.t / c.dur, 0, 1);
      if (c.look === 'webspit' && q) { const wait = 0.45; if (c.t < wait) continue; const f = this.at(q, 'mouth'), k = clamp((c.t - wait) / (c.dur - wait), 0, 1); QueenFx.falling(ctx, lerp(f.x, c.x, k), lerp(f.y, c.y, k), lerp(f.h, 0, k * k) + Math.sin(k * Math.PI) * 46, clamp((k - 0.45) / 0.5, 0, 1), c.id); }
      if (c.look === 'webrain' && u > 0.25) { const k = (u - 0.25) / 0.75; QueenFx.falling(ctx, c.x, c.y, 300 * (1 - k * k), clamp((k - 0.8) / 0.2, 0, 1), c.id); }
    }
    if (q && q.m && q.m.id === 'rain' && !(q.stun > 0) && q.m.t > 0.2 && q.m.t < 0.8) { const a = this.at(q, 'tail'), P = CFG.VIEW.worldPx, PY = P * CFG.VIEW.tilt; for (let i = 0; i < 26; i++) { const u = mod(W.t * 2.6 + i / 26, 1), X = a.x * P + Math.sin(i * 4 + u * 5) * u * 26, Y = a.y * PY - a.h - u * 260; ctx.fillStyle = i % 3 ? '#cbc5b8' : '#f0eadc'; ctx.fillRect(Math.round(X) / P, Math.round(Y) / PY, 1 / P, (5 + i % 5) / PY); } }
    QueenFx.drawBits(ctx);
  },
};
