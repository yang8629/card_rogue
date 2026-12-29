// DECKSTRIKE · alt_fx.js：角色 3／7／9 級新打法的畫面、10 級大招多出來的那一段（規則 alt.js、ult.js；畫法 docs/畫面規範.md「角色等級」）
//   收事件：altecho 影子（衝刺的補刀、收尾的第二次）、altjump 電跳過去、altpull 聚怪、altbump 撞飛；ultstop 之後 10 級的千刃（電跳更遠）、斷墓（裂縫再炸，等 ultafter）
//   看狀態：W.marks 的裂縫；衝撞的人 p.dashing。只畫，不改位置和傷害。比大招小很多：貼地的畫在紅圈下面，站著的跟人和怪排前後
'use strict';

// 畫面自己的秒數、大小；其他從 ALT、CHARS 的 ult 來
const ALT_LOOK = { out: 0.25, away: 46, fly: 0.45, pull: 0.44, wide: 0.55, burn: 0.7 };
const roomHere = rm => { const me = playerBySlot(Net.mySlot); return !me || me.room === rm; };
const AltFx = {
  on: [], n: 0, cr: new Map(),   // cr：裂縫 id → 畫的時候要用的
  reset() { this.on = []; this.cr.clear(); },
  put(k, o) { this.on.push(Object.assign({ k, t: 0, id: 'alt' + ++this.n, seed: this.n }, o)); return this.on[this.on.length - 1]; },
  once(q, k) { q.did = q.did || {}; if (q.did[k]) return false; return (q.did[k] = true); },
  add(ev) {
    const p = playerBySlot(ev.s); if (!p) return;
    if (ev.k === 'altecho') {
      const fin = ev.key[1] === 'f', d = moveDef(p, fin ? ev.key.slice(1) : ev.key); if (!d) return; const look = lookOf(p), o = { x: ev.x, y: ev.y, a: ev.a, at: ev.t, def: d, p, look: { t: look.t || 0 } };
      if (!fin) { this.put('shade', o); return; }
      const run = d.rush && !d.leap && !d.flip; if (!run) Object.assign(o, { gx: ev.x - Math.cos(ev.a) * ALT_LOOK.away, gy: ev.y - Math.sin(ev.a) * ALT_LOOK.away });   // 影子站在怪的另一邊；衝的從那頭衝回來
      this.put('twin', Object.assign(o, { run, H: run ? d.dur : d.hitAt || 0 }));
    }
    if (ev.k === 'altjump') { const e = enemyById(ev.id), v = e ? viewPos(e) : { x: ev.x1, y: ev.y1 }; this.put('chain', { L: [{ x: ev.x, y: ev.y }, { x: v.x, y: v.y }], first: ev.n === 1 }); if (ev.s === Net.mySlot) FinFx.jolt(3, 'a', angTo(ev, v)); }
    if (ev.k === 'altpull') this.put('pull', { x: ev.x, y: ev.y, r: ev.r, T: ev.t, L: this.foes(ev.ids) });
    if (ev.k === 'altbump') { for (const m of this.foes(ev.ids)) this.put('fly', m); }
    if (ev.k === 'ultstop') { const u = UltFx.of(ev.s); if (!u) return;
      if (u.ch === 'blade' && u.U.r2) { const L = this.foes(ev.ids).map(m => m.e), r = e => dist(viewPos(e), u), near = L.filter(e => r(e) <= u.U.r + e.r), far = L.filter(e => !near.includes(e)), c = { x: u.x, y: u.y }; this.put('wide', { x: u.x, y: u.y, r0: u.U.r, r: u.U.r2, L: far.map(e => { const v = viewPos(e), n = near.map(viewPos).sort((a, b) => dist(a, v) - dist(b, v))[0] || c; return [{ x: n.x, y: n.y }, { x: v.x, y: v.y }]; }) }); }
      if (u.ch === 'great' && u.U.after) this.put('again', { s: ev.s, x: u.x0, y: u.y0, a: u.a, uid: u.id, at: u.U.after, L: u.U.len, w: u.U.width, late: 0 });
    }
    if (ev.k === 'ultafter') { const q = this.on.find(q => q.k === 'again' && q.s === ev.s && !q.go); if (q) { q.go = 1; q.t = Math.max(q.t, q.at); } }
  },
  foes: ids => (ids || []).map(enemyById).filter(Boolean).map(e => { const v = viewPos(e); return { e, x0: v.x, y0: v.y }; }),
  update(dt) {
    for (const p of W.players) { const A = p.dashing && !p.gone && !p.down && altOf(p, 'dash'), q = this.on.find(q => q.k === 'ram' && q.p === p); if (A && A.fly && !q) this.put('ram', { p, px: p.x, py: p.y, a: p.slot === Net.mySlot ? p.dashA : null }); }
    for (const q of this.on) { if (q.k === 'again' && !q.go && q.t + dt > q.at && (q.late += dt) < 0.5) q.t = q.at - 0.001; else q.t += dt; const S = ALT_FX[q.k]; if (S.step) S.step(q); }   // 再炸一次等房主說炸了
    this.on = this.on.filter(q => q.t < ALT_FX[q.k].life(q));
    const live = new Set(); for (const m of W.marks) if (m.k === 'crack') { live.add(m.id); if (!this.cr.has(m.id)) { this.cr.set(m.id, { id: 'crk' + m.id, seed: m.id % 97, x: m.x, y: m.y, a: Math.atan2(m.y1 - m.y, m.x1 - m.x), L: Math.hypot(m.x1 - m.x, m.y1 - m.y), w: m.r * 2, life: m.life }); if (m.slot === Net.mySlot) FinFx.jolt(6, 'd'); } const q = this.cr.get(m.id); q.t = m.t; q.rm = m.rm; ALT_FX.crack.step(q); }
    for (const k of this.cr.keys()) if (!live.has(k)) this.cr.delete(k);
  },
  draw(ctx, ground) {
    const G = 1 / CFG.VIEW.worldPx, go = (f, S, q) => { if (f) { ctx.save(); f.call(S, ctx, q, G); ctx.restore(); } };
    if (ground) for (const q of this.cr.values()) go(ALT_FX.crack.ground, ALT_FX.crack, q);
    for (const q of this.on) go(ALT_FX[q.k][ground ? 'ground' : 'top'], ALT_FX[q.k], q);
  },
  stand(ctx, list) { const G = 1 / CFG.VIEW.worldPx; for (const q of this.on) if (ALT_FX[q.k].stand) ALT_FX[q.k].stand(ctx, q, G, list); },
};
// 影子：整個人塗成暗紫、眼睛留亮的、沒有白邊（跟真的人分得開）
function altShade(ctx, q, x, y, a, al, pose) {   // pose：0 站著、1 刀舉到背後、2 砍出去
  const L = Math.cos(a) < 0; ctx.save(); upright(ctx, x, y); ctx.globalAlpha *= al;
  blit(ctx, spriteOf(`alts|${q.look ? q.look.t || 0 : 0}|${L ? 1 : 0}|${pose || 0}`, 90, g => { drawHero(g, { char: 'blade', color: '#6a4ab0', r: 16, aim: L ? Math.PI - 0.4 : 0.4, wa: pose === 1 ? (L ? -0.9 : Math.PI + 0.9) : pose === 2 ? (L ? Math.PI - 0.1 : 0.1) : null, look: q.look }, 0, 0, true, null); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(58,36,104,0.72)'; g.fillRect(-110, -110, 220, 220); }), x, y); ctx.restore();
}
const ALT_FX = {   // life 演多久、step 每幀、ground 貼地、top 最上面、stand 跟人和怪排前後
  // ---------- 竊 3 級 留影：影子留在起步的地方，0.35 秒後往滑鼠砍一下就散掉 ----------
  shade: {
    life: q => q.at + ALT_LOOK.out + 0.12,
    step(q) { if (q.t > q.at + ALT_LOOK.out && AltFx.once(q, 'out')) Fx.burst(q.x, q.y - 14, 10, '#4a3478', 90, 0.35, 3); },
    ground(ctx, q, G) { const k = q.t / q.at; if (k < 1) { pxDots(ctx, q.x, q.y, 20 * G, 'shock', 0.75, 6, 3, { k: q.id + 'd' }); pxRing(ctx, q.x, q.y, (34 - 16 * k) * G, 0.4 + 0.5 * k, 'lich', 2, 3, { k: q.id + 'r' }); } },
    stand(ctx, q, G, list) { const t = q.t - q.at, O = ALT_LOOK.out; if (t > O) return; list.push([q.y, () => altShade(ctx, q, q.x, q.y, q.a, t < 0.1 ? 0.92 : 0.92 * (1 - Math.floor((t - 0.1) / (O - 0.1) * 4) / 4), t < -0.16 ? 0 : t < 0 ? 1 : 2)]); },
    // 砍的形狀照補砍的那張牌：直線、刀光一道（好幾道就每道都畫），其他的刀光揮過去
    top(ctx, q, G) {
      const t = q.t - q.at, d = q.def; if (t < 0 || t > 0.26) return; const k = 1 - (1 - Math.min(1, t / 0.09)) ** 3, f = t < 0.09 ? 1 : 1 - (t - 0.09) / 0.17, c = d.reach ? { x: q.x + Math.cos(q.a) * d.reach, y: q.y + Math.sin(q.a) * d.reach } : q, arc = d.arc || TAU; ctx.save(); ctx.translate(0, -14 * G);
      if (d.width && !d.arc) for (const [i, o] of (d.dirs || [0]).entries()) pxStreak(ctx, q.x, q.y, q.a + o, 10 * G, lenOf({ x: q.x, y: q.y, room: q.p.room }, d, q.a + o) * k, 6 * G, 'lich', f, { k: q.id + 's' + i });
      else pxSwing(ctx, c.x, c.y, d.range, { start: q.a - arc / 2, cur: q.a - arc / 2 + arc * k, fade: f }, 11 * G, 'lich', { k: q.id + 's', echo: 1 }); ctx.restore();
    },
  },
  // ---------- 竊 7 級 連鎖：帶電的死掉，電從牠身上跳到旁邊那隻；路留 0.4 秒看得出誰傳給誰 ----------
  chain: {
    life: () => 0.4,
    ground(ctx, q, G) { const [a, b] = q.L, k = q.t / 0.28; if (k > 0 && k < 1) pxRing(ctx, b.x, b.y, (12 + 16 * k) * G, 1 - k, 'shock', 3, 1, { k: q.id + 'r' }); if (q.first && k < 1) pxSplit(ctx, a.x, a.y, 26 * G, k, 'shock', 6, { k: q.id + 'x' }); },
    top(ctx, q, G) {
      const [a, b] = q.L, X = b.x, Y = a.y + (b.y - a.y) * CFG.VIEW.tilt, H = 12 * G, left = 1 - q.t / 0.4; ctx.save(); upright(ctx, a.x, a.y); if (rad(X - a.x, Y - a.y) > 6) pxBolt(ctx, { x0: a.x, y0: a.y - H, x1: X, y1: Y - H, life: 0.3 * left, max: 0.3, id: 1 });
      if (q.t < 0.09) pxFx(ctx, X, Y - H, 7 * G, 7 * G, 'shock', (dx, dy) => 1.1 - (Math.abs(dx) + Math.abs(dy)) / (7 * G), { up: 1, k: q.id + 'b' }); ctx.restore();
    },
  },
  // ---------- 竊 9 級 雙影：本體放完 0.25 秒，影子從對面跳出來再放一次小的（同一套動作、暗紫色） ----------
  twin: {
    life: q => q.at + 0.6,
    spot(q) { if (!q.run) return { x: q.gx, y: q.gy }; const k = clamp((q.t - q.at + q.H) / q.H, 0, 1), L = lenOf({ x: q.x, y: q.y, room: q.p.room }, q.def, q.a) * k; return { x: q.x + Math.cos(q.a) * L, y: q.y + Math.sin(q.a) * L }; },
    step(q) { const v = this.spot(q); if (q.t > q.at - q.H - 0.06 && AltFx.once(q, 'in')) Fx.burst(v.x, v.y - 14, 8, '#4a3478', 80, 0.3, 3); if (q.t > q.at && AltFx.once(q, 'hit') && q.p.slot === Net.mySlot) FinFx.jolt(4, 'a', q.a); },
    draw(ctx, q, ground, G) {
      const t = q.t - q.at + q.H; if (t < 0) return; const v = this.spot(q), g = q.g || (q.g = Object.assign({}, q.p, { slot: q.p.slot, color: '#6a4ab0', aim: q.a, aimX: null })), an = q.an || (q.an = { s: q.p.slot, key: q.def.key, a: q.a, x: q.x, y: q.y, t: 0, dir: 1, px: q.id }); Object.assign(g, v); an.t = t; ctx.globalAlpha *= 0.9; FIN_DRAW[FIN_COLS[q.def.fin].act](ctx, g, q.run ? v : q, an, q.def, 'lich', ground, G);
    },
    ground(ctx, q, G) { this.draw(ctx, q, true, G); }, top(ctx, q, G) { this.draw(ctx, q, false, G); },
    stand(ctx, q, G, list) { const t = q.t - q.at; if (t < -q.H - 0.06 || t > 0.45) return; const v = this.spot(q); list.push([v.y, () => altShade(ctx, q, v.x, v.y, q.a, t < -q.H ? 0.45 : t < 0.25 ? 0.92 : 0.92 * (1 - Math.floor((t - 0.25) / 0.2 * 4) / 4), t < 0 && !q.run ? 1 : 2)]); },
  },
  // ---------- 竊 10 級 千刃：最後一刀的電跳得更遠（260 → 400） ----------
  wide: {
    life: () => ALT_LOOK.wide,
    ground(ctx, q, G) { const k = Math.min(1, q.t / 0.22), f = 1 - q.t / ALT_LOOK.wide; pxRing(ctx, q.x, q.y, q.r0 + (q.r - q.r0) * (1 - (1 - k) ** 2), f, 'shock', 3, 5, { k: q.id + 'r' }); pxDots(ctx, q.x, q.y, q.r, 'shock', 0.6 * f, 9, 4, { k: q.id + 'd' }); },
    top(ctx, q, G) { q.L.forEach(([a, b], i) => { const t = q.t - 0.05 - (i % 3) * 0.04; if (t < 0 || t > 0.36) return; ctx.save(); upright(ctx, a.x, a.y); const T = CFG.VIEW.tilt; pxBolt(ctx, { x0: a.x, y0: a.y - 14 * G, x1: b.x, y1: a.y + (b.y - a.y) * T - 14 * G, life: 0.36 - t, max: 0.36 }); ctx.restore(); }); },
  },
  // ---------- 葬 3 級 衝撞：前面頂著一道彎的衝擊，撞到的飛出去拖一條灰，撞牆石頭裂開 ----------
  ram: {
    life: () => 9,
    step(q) { const v = this.at(q); if (q.p.slot !== Net.mySlot && Math.hypot(v.x - q.px, v.y - q.py) > 6) q.a = angTo({ x: q.px, y: q.py }, v); if (!q.p.dashing || q.p.gone || q.p.down) q.t = 99; },
    at: q => (q.p.slot !== Net.mySlot && R.ease.get('p' + q.p.slot)) || q.p,
    ground(ctx, q, G) { if (q.a == null) return; const v = this.at(q), c = Math.cos(q.a), s = Math.sin(q.a); pxFront(ctx, v.x + c * 4, v.y + s * 4, 34 * G, q.a, 1.15, 9, 'heavy', 1.1, { k: q.id + 'f' }); pxFront(ctx, v.x + c * 10, v.y + s * 10, 40 * G, q.a, 0.8, 3, 'steel', 0.9, { k: q.id + 'g' }); },
  },
  fly: {
    life: () => ALT_LOOK.fly,
    ground(ctx, q, G) { const v = viewPos(q.e), f = 1 - Math.max(0, q.t - 0.25) / (ALT_LOOK.fly - 0.25), d = rad(v.x - q.x0, v.y - q.y0); if (d > 10 && d < 260 && f > 0) pxStreak(ctx, q.x0, q.y0, Math.atan2(v.y - q.y0, v.x - q.x0), 0, d, 9 * G, 'ash', f, { k: q.id + 's' }); },
  },
  // ---------- 葬 7 級 裂縫：地上一道冒火光的黑溝，踩著的怪每 0.5 秒亮一下、扣一次；最後 0.4 秒冷掉 ----------
  crack: {
    geo(q) { const S = q, c = Math.cos(q.a), s = Math.sin(q.a), m = S.L / 2, H = S.w / 2; return { c, s, m, H, x: q.x + c * m, y: q.y + s * m, bx: Math.abs(c) * m + Math.abs(s) * H + 5, by: Math.abs(s) * m + Math.abs(c) * H + 5, uv: (dx, dy) => [dx * c + dy * s + m, -dx * s + dy * c], mid: p => (noise2(p / 22, q.seed * 7, 1) - 0.5) * 18 + (noise2(p / 7, q.seed * 7, 2) - 0.5) * 6, half: p => 7.5 * (0.55 + 0.8 * noise2(p / 10, q.seed * 7, 3)) * Math.min(1, (S.L - p) / 34) * Math.min(1, p / 12) }; },
    step(q) { const S = q; if (roomHere(q.rm) && q.t < S.life - 0.45 && Math.random() < 0.3) { const g = this.geo(q), p = 14 + Math.random() * (S.L - 28); Fx.chunks.push({ x: q.x + g.c * p - g.s * g.mid(p), y: q.y + g.s * p + g.c * g.mid(p), vx: 0, vy: 0, z: 2, vz: RUBBLE.fly.g * 0.13, t: 0, n: 1.4, color: Math.random() < 0.5 ? '#f4be78' : '#d8742a' }); } },
    ground(ctx, q, G) {
      if (!roomHere(q.rm)) return; const S = q, g = this.geo(q), L = S.L * Math.min(1, q.t / 0.08), cool = clamp((S.life - q.t) / 0.45, 0, 1), beat = 1 - clamp(mod(q.t, MARK.every) / 0.18, 0, 1); ctx.globalAlpha *= Math.min(1, cool * 1.6);
      pxFx(ctx, g.x, g.y, g.bx, g.by, 'soil', (dx, dy) => { const [p, v] = g.uv(dx, dy); if (p < 3 || p > L || Math.abs(v) > g.H) return 0; const w = g.half(p), d = Math.abs(v - g.mid(p)); if (d < w + 3.5) return 0.85; return g.H - Math.abs(v) < 1.3 * G ? (mod((p + v) / G, 8) < 4 ? 0.5 : 0) : hash2(Math.floor(p / 13), Math.floor(v / 9), q.seed) > 0.72 ? 0.3 : 0; }, { k: q.id + 'a' });
      pxFx(ctx, g.x, g.y, g.bx, g.by, 'rift', (dx, dy) => { const [p, v] = g.uv(dx, dy); return p < 3 || p > L ? 0 : Math.abs(v - g.mid(p)) < g.half(p) ? 0.5 : 0; }, { k: q.id + 'b' });
      pxFx(ctx, g.x, g.y, g.bx, g.by, 'heavy', (dx, dy) => { const [p, v] = g.uv(dx, dy); if (p < 3 || p > L) return 0; const w = g.half(p), d = Math.abs(v - g.mid(p)); return d < w * 0.55 ? (0.72 + 0.35 * beat - 0.5 * d / w) * cool : d > w && d < w + 1.5 * G ? (0.45 + 0.45 * beat) * cool : 0; }, { k: q.id + 'c' });
    },
  },
  // ---------- 葬 9 級 聚怪：打下去之前一圈往裡收，旁邊的怪被拖過來，地上拖出土痕 ----------
  pull: {
    life: q => q.T + ALT_LOOK.pull,
    ground(ctx, q, G) {
      const T = q.T, k = Math.min(1, q.t / T), f = 1 - Math.max(0, q.t - T) / ALT_LOOK.pull; if (q.t < T + 0.06) { pxRing(ctx, q.x, q.y, q.r * (1 - 0.62 * k * k), 1, 'heavy', 4, 5, { k: q.id + 'r' }); pxDots(ctx, q.x, q.y, q.r, 'heavy', 0.7, 8, 4, { k: q.id + 'd' }); }
      for (const m of q.L) { if (q.t < T + 0.1) { const v = viewPos(m.e); m.x = v.x; m.y = v.y; } const d = rad(m.x - m.x0, m.y - m.y0); if (d > 6) pxStreak(ctx, m.x0, m.y0, Math.atan2(m.y - m.y0, m.x - m.x0), 0, d, 8 * G, 'soil', Math.max(0.01, f), { k: q.id + 't' + m.e.id }); }
    },
  },
  // ---------- 葬 10 級 斷墓：裂縫慢慢燒亮，1 秒後整條再炸一次 ----------
  again: {
    life: q => q.at + ALT_LOOK.burn,
    line(q) { const S = q, c = Math.cos(q.a), s = Math.sin(q.a), m = S.L / 2, H = S.w / 2; return { c, s, x: q.x + c * m, y: q.y + s * m, bx: Math.abs(c) * m + Math.abs(s) * H + 5, by: Math.abs(s) * m + Math.abs(c) * H + 5, uv: (dx, dy) => [dx * c + dy * s + m, -dx * s + dy * c], mid: p => (noise2(p / 34, q.uid, 1) - 0.5) * 26 + (noise2(p / 9, q.uid, 2) - 0.5) * 8 }; },
    step(q) {
      const S = q; if (q.t < S.at || !AltFx.once(q, 'boom')) return; FinFx.jolt(11, 'u'); for (let i = 0; i < 26; i++) { const p = 24 + i * 15, sd = i % 2 ? 1 : -1; Fx.chunks.push({ x: q.x + Math.cos(q.a) * p, y: q.y + Math.sin(q.a) * p, vx: -Math.sin(q.a) * sd * (30 + 80 * hash2(i, 1, 2)), vy: Math.cos(q.a) * sd * (30 + 80 * hash2(i, 1, 2)), z: 8, vz: RUBBLE.fly.g * (0.22 + 0.1 * hash2(i, 3, 4)), t: 0, n: 2 + i % 4, color: ['#6e6052', '#d8742a', '#4c4036', '#a89a84'][i % 4] }); }
    },
    ground(ctx, q, G) {
      const S = q, g = this.line(q), u = q.t / S.at, id = q.id;
      if (u < 1) { if (u < 0.35) return; const k = (u - 0.35) / 0.65, fl = k > 0.75 && Math.floor(q.t * 20) % 2 ? 0.25 : 0; pxFx(ctx, g.x, g.y, g.bx, g.by, 'heavy', (dx, dy) => { const [p, v] = g.uv(dx, dy); if (p < 8 || p > S.L * Math.min(1, k * 1.6)) return 0; const d = Math.abs(v - g.mid(p)), w = 5 + 9 * k; return d < w ? 0.35 + 0.75 * k * (1 - d / w) + fl : 0; }, { k: id + 'g' }); return; }
      const f = 1 - (q.t - S.at) / 0.6; if (f <= 0) return; pxFx(ctx, g.x, g.y, g.bx, g.by, 'heavy', (dx, dy) => { const [p, v] = g.uv(dx, dy); if (p < 6 || p > S.L || Math.abs(v) > S.w / 2) return 0; const d = Math.abs(v - g.mid(p)) / (S.w / 2), n = hash2(Math.floor(p / 9), v > 0 ? 1 : 2, 6); return d < 0.3 + 0.7 * n ? (1 - 0.85 * d) * f * Math.min(1, (S.L - p) / 40) : 0; }, { k: id + 'g' });
    },
    // 一排火柱：從握把往外一根一根竄起來，細的，看得到後面的怪
    stand(ctx, q, G, list) {
      const S = q, g = this.line(q); for (let i = 0; i < 11; i++) { const t = q.t - S.at - i * 0.012; if (t < 0 || t > 0.34) continue; const p = 26 + i * 37, v = g.mid(p), x = q.x + g.c * p - g.s * v, y = q.y + g.s * p + g.c * v, h = (44 + 26 * hash2(i, 2, 3)) * Math.min(1, t / 0.05) * (t < 0.12 ? 1 : 1 - (t - 0.12) / 0.3), f = 1 - t / 0.36, w = 8 * (0.5 + 0.5 * f);
        list.push([y, () => { ctx.save(); upright(ctx, x, y); pxFx(ctx, x, y - h * G / 2, (w + 2) * G, h * G / 2 + 2, 'heavy', (dx, dy) => { const u = 0.5 - dy / (h * G), j = (noise2(i * 9 + u * 6, q.t * 14, 4) - 0.5) * 7 * G; if (u < 0 || u > 1) return 0; const e = Math.abs(dx - j) / (w * G * (1 - u * 0.75)); return e < 1 ? (1.15 - 0.6 * e - 0.55 * u) * (0.4 + 0.6 * f) : 0; }, { up: 1, k: q.id + 'p' + i }); ctx.restore(); }]); }
    },
  },
};
