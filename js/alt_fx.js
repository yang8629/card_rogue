// DECKSTRIKE · alt_fx.js：角色 3／7／9 級新打法的畫面、10 級大招多出來的那一段（規則 alt.js、ult.js；畫法 docs/畫面規範.md「角色等級」）
//   分得開：毒＝綠、邊歪、冒泡；神官的光＝米白金、直邊或正圓、小十字；盾＝骨藍灰；冰＝淡藍；土＝棕
//   收事件：altecho 影子（衝刺的補刀、收尾的第二次）、altjump 電跳過去、altpull 聚怪、altbump 撞飛、altspread 毒傳開、altarm 給護甲、alttrack 回射、altbounce 彈射、altfire 聖火、altbonk 撞到埋住、altdent 留坑、altshot 站定的那一箭；ultstop 之後 10 級的千刃（電跳更遠）、斷墓（裂縫再炸，等 ultafter）
//   看狀態：W.marks 留在地上的（MARK_FX）；p.dashing 衝撞、鑽地；p.grudge 記恨；站了幾秒 p.stillT（隊友的自己數）。只畫，不改位置和傷害。比大招小很多：貼地的畫在紅圈下面，站著的跟人和怪排前後
'use strict';

// 畫面自己的秒數、大小；其他從 ALT、CHARS 的 ult 來
const ALT_LOOK = { out: 0.25, away: 46, fly: 0.45, pull: 0.44, wide: 0.55, burn: 0.7, jump: 0.24, back: 0.24, arrow: 1300 };   // arrow：彈過去的箭一秒多遠
const roomHere = rm => { const me = playerBySlot(Net.mySlot); return !me || me.room === rm; };
const altSeen = p => (p.slot !== Net.mySlot && R.ease.get('p' + p.slot) ? Object.assign({ slot: p.slot }, R.ease.get('p' + p.slot)) : p);   // 畫面上的位置（隊友是慢慢補上的）
const AltFx = {
  on: [], n: 0, cr: new Map(), gr: new Map(), fin: new Map(),   // cr：W.marks 的 id → 畫的時候要用的；gr 每個人記恨存了多少；fin 每個人上一個收尾打在哪
  reset() { this.on = []; this.cr.clear(); this.gr.clear(); this.fin.clear(); },
  hidden(p) { return this.on.some(q => q.k === 'mole' && q.p === p && q.out == null); },   // 鑽在地裡：不畫人
  put(k, o) { this.on.push(Object.assign({ k, t: 0, id: 'alt' + ++this.n, seed: this.n }, o)); return this.on[this.on.length - 1]; },
  once(q, k) { q.did = q.did || {}; if (q.did[k]) return false; return (q.did[k] = true); },
  add(ev) {
    if (ev.k === 'block') { for (const q of this.cr.values()) if (q.k === 'wall') { const L = [-1, 0, 1].map(i => [i, dist(ALT_FX.wall.spot(q, i), ev)]).sort((a, b) => a[1] - b[1])[0]; if (L[1] < 46) { q.H.push({ i: L[0], t: q.t }); Fx.num({ x: ev.x, y: ev.y - 40, v: '擋', c: '#b8cce4', life: 0.6 }); break; } } return; }
    const p = playerBySlot(ev.s); if (!p) return; const own = ev.s === Net.mySlot;
    if (ev.k === 'act') { const d = moveDef(p, ev.key); if (d && d.fin) this.fin.set(ev.s, Object.assign({ at: performance.now() }, d.reach ? shapeCenter(ev, d, ev.a) : { x: ev.x, y: ev.y })); }
    if (ev.k === 'altshot') { const d = moveDef(p, ev.key), o = { x: ev.x, y: ev.y, room: p.room }; if (d) { const L = lenOf(o, d, ev.a); this.put('pierce', { x: ev.x, y: ev.y, a: ev.a, L, T: finSeen(p, o, ev.a, L, d.width) }); const q = this.on.find(q => q.k === 'still' && q.p === p); if (q) q.t = 0; if (own) FinFx.jolt(5, 'a', ev.a); } }
    if (ev.k === 'altspread') this.put('jump', { x: ev.x, y: ev.y, r: ev.r, T: this.foes(ev.ids).map(m => ({ x: m.x0, y: m.y0 })) });
    if (ev.k === 'altarm') this.put('cheer', { x: ev.x, y: ev.y, r: ev.r, P: ev.to.map(playerBySlot).filter(Boolean) });
    if (ev.k === 'alttrack') { const o = { x: ev.x, y: ev.y, room: p.room }, B = cardDef({ id: CHARS[p.char].basic, tr: [] }, p.char); this.put('back', { x: ev.x, y: ev.y, a: ev.a, n: ev.n, sp: ev.sp, L: ev.len, T: ALT_LOOK.back, stop: Array.from({ length: ev.n }, (_, i) => lenOf(o, B, ev.a + (i - (ev.n - 1) / 2) * ev.sp)) }); }
    if (ev.k === 'altbounce') { const v = { x: ev.x1, y: ev.y1 }, L = dist(ev, v); this.put('bounce', { x: ev.x, y: ev.y, a: angTo(ev, v), L, end: L / ALT_LOOK.arrow, own }); }
    if (ev.k === 'altfire') { const q = this.on.find(q => q.k === 'fire' && dist(q, ev) < 30 && q.t < 0.45); if (!q) this.put('fire', { x: ev.x, y: ev.y, r: ev.r }); }   // 光路半秒補一次：同一個人身上不疊兩圈
    if (ev.k === 'altbonk') this.put('bonk', { x: ev.x, y: ev.y, a: ev.a, r: ev.r || 38, own });
    if (ev.k === 'altdent') this.put('dent', { x: ev.x, y: ev.y, r: ev.r });
    if (ev.k === 'altecho') {
      const fin = ev.key[1] === 'f', d = moveDef(p, fin ? ev.key.slice(1) : ev.key); if (!d) return; const look = lookOf(p), o = { x: ev.x, y: ev.y, a: ev.a, at: ev.t, def: d, p, look: { t: look.t || 0 } };
      if (!fin) { this.put('shade', o); return; }
      const run = d.rush && !d.leap && !d.flip; if (!run) Object.assign(o, { gx: ev.x - Math.cos(ev.a) * ALT_LOOK.away, gy: ev.y - Math.sin(ev.a) * ALT_LOOK.away });   // 影子站在怪的另一邊；衝的從那頭衝回來
      this.put('twin', Object.assign(o, { run, H: run ? d.dur : d.hitAt || 0 }));
    }
    if (ev.k === 'altjump') { const e = enemyById(ev.id), v = e ? viewPos(e) : { x: ev.x1, y: ev.y1 }; this.put('chain', { L: [{ x: ev.x, y: ev.y }, { x: v.x, y: v.y }], first: ev.n === 1 }); if (own) FinFx.jolt(3, 'a', angTo(ev, v)); }
    if (ev.k === 'altpull') this.put('pull', { x: ev.x, y: ev.y, r: ev.r, T: ev.t, L: this.foes(ev.ids) });
    if (ev.k === 'altbump') { for (const m of this.foes(ev.ids)) this.put('fly', m); }
    if (ev.k === 'ultstop') { const u = UltFx.of(ev.s); if (!u) return;
      if (u.ch === 'blade' && u.U.r2) { const L = this.foes(ev.ids).map(m => m.e), r = e => dist(viewPos(e), u), near = L.filter(e => r(e) <= u.U.r + e.r), far = L.filter(e => !near.includes(e)), c = { x: u.x, y: u.y }; this.put('wide', { x: u.x, y: u.y, r0: u.U.r, r: u.U.r2, L: far.map(e => { const v = viewPos(e), n = near.map(viewPos).sort((a, b) => dist(a, v) - dist(b, v))[0] || c; return [{ x: n.x, y: n.y }, { x: v.x, y: v.y }]; }) }); }
      if (u.ch === 'great' && u.U.after) this.put('again', { s: ev.s, x: u.x0, y: u.y0, a: u.a, uid: u.id, at: u.U.after, L: u.U.len, w: u.U.width, late: 0 });
      if (u.ch === 'digger' && u.U.fly) for (const m of this.foes(ev.ids)) if (m.e !== W.boss && !isElite(m.e)) this.put('fly', Object.assign(m, { ramp: 'soil' }));
    }
    if (ev.k === 'ultafter') { const q = this.on.find(q => q.k === 'again' && q.s === ev.s && !q.go); if (q) { q.go = 1; q.t = Math.max(q.t, q.at); } }
  },
  foes: ids => (ids || []).map(enemyById).filter(Boolean).map(e => { const v = viewPos(e); return { e, x0: v.x, y0: v.y }; }),
  update(dt) {
    for (const p of W.players) {
      const A = p.dashing && !p.gone && !p.down && altOf(p, 'dash'), of = k => this.on.find(q => q.k === k && q.p === p), T = altOf(p, 'trait'), v = altSeen(p);
      if (A && A.speed && !this.hidden(p)) this.put('mole', { p, x: v.x, y: v.y, L: 0, a: p.dashA || 0, r: A.r });
      if (T && T.wait) { const q = of('still') || this.put('still', { p, need: T.wait }), go = Math.hypot(v.x - (q.vx ?? v.x), v.y - (q.vy ?? v.y)) > 0.4; q.vx = v.x; q.vy = v.y; if (p.slot === Net.mySlot) q.t = (p.stillT || 0) - dt; else if (go || p.down) q.t = -dt; q.show = !p.gone && !p.down && q.t > 0.12 && foesOf(p).length > 0; }
      if (T && T.max && T.text && p.char === 'guard') { const g = p.grudge || 0, w = this.gr.get(p.slot) || 0; this.gr.set(p.slot, g);
        if (g > w + 0.5) { const n = [...W.enemies, ...(W.boss ? [W.boss] : []), ...W.eb].filter(e => !e.dead).sort((a, b) => dist(a, p) - dist(b, p))[0]; this.put('soak', { p, a: n ? viewAng(angTo(p, n)) : 0 }); if (p.slot === Net.mySlot) Fx.num({ x: p.x - 34, y: p.y - 74, v: `存 ${Math.round(g)}`, c: '#9ac4e8', life: 0.5 }); }
        else if (w > 0.5 && g < 0.5) { const f = this.fin.get(p.slot); if (f && performance.now() - f.at < 1200) { this.put('repay', { x: f.x, y: f.y }); if (p.slot === Net.mySlot) FinFx.jolt(6, 'd'); } } }
      const q = of('ram'); if (A && A.fly && !q) this.put('ram', { p, px: p.x, py: p.y, a: p.slot === Net.mySlot ? p.dashA : null });
    }
    this.on = this.on.filter(q => q.k !== 'still' || (W.players.includes(q.p) && !q.p.gone && (T => T && T.wait)(altOf(q.p, 'trait'))));
    for (const q of this.on) { if (q.k === 'again' && !q.go && q.t + dt > q.at && (q.late += dt) < 0.5) q.t = q.at - 0.001; else q.t += dt; const S = ALT_FX[q.k]; if (S.step) S.step(q); }   // 再炸一次等房主說炸了
    this.on = this.on.filter(q => q.t < ALT_FX[q.k].life(q));
    const live = new Set(); for (const m of W.marks) {
      const k = MARK_FX[m.k]; if (!k) continue; live.add(m.id); let q = this.cr.get(m.id); if (!q) { const own = m.slot === Net.mySlot, L = Math.hypot(m.x1 - m.x, m.y1 - m.y), a = Math.atan2(m.y1 - m.y, m.x1 - m.x); this.cr.set(m.id, q = Object.assign({ k, id: 'mk' + m.id, seed: m.id % 97, own, life: m.life, r: m.r, w: m.r * 2 }, k === 'wall' ? { x: (m.x + m.x1) / 2, y: (m.y + m.y1) / 2, a: a - Math.PI / 2, H: [] } : { x: m.x, y: m.y, a, L })); if (own && k === 'crack') FinFx.jolt(6, 'd'); }
      q.t = m.t; q.show = roomHere(m.rm); if (q.show && ALT_FX[k].step) ALT_FX[k].step(q);
    }
    for (const k of this.cr.keys()) if (!live.has(k)) this.cr.delete(k);
  },
  draw(ctx, ground) {
    const G = 1 / CFG.VIEW.worldPx, go = (f, S, q) => { if (f) { ctx.save(); f.call(S, ctx, q, G); ctx.restore(); } };
    for (const q of this.cr.values()) if (q.show) go(ALT_FX[q.k][ground ? 'ground' : 'top'], ALT_FX[q.k], q);
    for (const q of this.on) go(ALT_FX[q.k][ground ? 'ground' : 'top'], ALT_FX[q.k], q);
  },
  stand(ctx, list) { const G = 1 / CFG.VIEW.worldPx; for (const q of [...this.cr.values(), ...this.on]) if (ALT_FX[q.k].stand && q.show !== false) ALT_FX[q.k].stand(ctx, q, G, list); },
};
// 影子：整個人塗成暗紫、眼睛留亮的、沒有白邊（跟真的人分得開）
function altShade(ctx, q, x, y, a, al, pose) {   // pose：0 站著、1 刀舉到背後、2 砍出去
  const L = Math.cos(a) < 0; ctx.save(); upright(ctx, x, y); ctx.globalAlpha *= al;
  blit(ctx, spriteOf(`alts|${q.look ? q.look.t || 0 : 0}|${L ? 1 : 0}|${pose || 0}`, 90, g => { drawHero(g, { char: 'blade', color: '#6a4ab0', r: 16, aim: L ? Math.PI - 0.4 : 0.4, wa: pose === 1 ? (L ? -0.9 : Math.PI + 0.9) : pose === 2 ? (L ? Math.PI - 0.1 : 0.1) : null, look: q.look }, 0, 0, true, null); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(58,36,104,0.72)'; g.fillRect(-110, -110, 220, 220); }), x, y); ctx.restore();
}
const altBox = (q, L, H) => { const c = Math.cos(q.a), s = Math.sin(q.a), m = L / 2; return { x: q.x + c * m, y: q.y + s * m, bx: Math.abs(c) * m + Math.abs(s) * H + 6, by: Math.abs(s) * m + Math.abs(c) * H + 6, uv: (dx, dy) => [dx * c + dy * s + m, -dx * s + dy * c] }; };
// 毒的一塊：b 離邊多遠（>0 在裡面）；邊一條亮、裡面暗的、氣泡一顆一顆冒
const altTox = (b, X, Y, t, f) => { if (b < 0) return 0; if (b < 2) return 0.82 * f; if (b < 4.5) return 0.2 * f; const i = Math.floor(X / 13), j = Math.floor(Y / 13), h = hash2(i, j, 5), p = mod(t * 0.9 + h * 7, 1), d = rad(X - (i + 0.5 + (h - 0.5) * 0.4) * 13, Y - (j + 0.5 + (hash2(i, j, 6) - 0.5) * 0.4) * 13), r = 4.6 * p; return (h > 0.45 && d < r ? (d > r - 1.7 ? 0.9 : p > 0.82 ? 0 : 0.5) : 0.3 + 0.16 * noise2(X / 11 + t * 0.6, Y / 9, 3)) * f; };
const altUp = (ctx, x, y, f) => { ctx.save(); upright(ctx, x, y); f(); ctx.restore(); };
const altCross = (u, v, r = 5) => (Math.abs(u) < 1.2 && v > -r && v < r * 1.2) || (Math.abs(v + r * 0.25) < 1.2 && Math.abs(u) < r * 0.75);
const altPlate = hot => spriteOf('altplate' + hot, 60, g => { const q = new Pix(20, 48, 6), S = tone(hot ? '#cfe0f0' : '#8b9099'), R = tone(hot ? '#ffffff' : '#c2c4c8'); q.shape(-11, -27, 11, 3, (X, Y) => { const v = Y + 27, h = v < 5 ? 7 + v * 0.8 : v < 21 ? 11 : 11 * Math.sqrt(Math.max(0, 1 - ((v - 21) / 12) ** 2)), e = Math.abs(X); if (v < 0 || e > h) return 0; if (e > h - 2 || v < 2) return R[X < 0 ? 4 : 2]; return Math.abs(X) < 1.6 && v > 5 && v < 21 || Math.abs(v - 10) < 1.6 && e < 6 ? cHex(hot ? '#5f86ac' : '#5a86b4') : S[cIdx(0.62 - 0.02 * X + (noise2(X / 2 + 9, Y / 2 + 50, 4) - 0.5) * 0.5)]; }); for (const x of [-9, -3, 4, 9]) q.px(x, 0, 4, 3, '#59432c').px(x, 0, 4, 1, '#94754e'); q.to(g); }, { raw: true });
const altArrow = (ctx, x, y, a, big, col) => altUp(ctx, x, y, () => { const s = arrowPic(big, col, viewAng(a)), G = 1 / CFG.VIEW.worldPx; blit(ctx, s, x - Math.cos(viewAng(a)) * 8 * big * G, y - 10 * G - Math.sin(viewAng(a)) * 8 * big * G); });
const altFlame = (ctx, x, y, h, w, k, seed, t) => { const G = 1 / CFG.VIEW.worldPx; pxFx(ctx, x, y - h * G / 2, (w + 2) * G, h * G / 2 + 2, 'holy', (dx, dy) => { const u = 0.5 - dy / (h * G), j = (noise2(seed * 9 + u * 5, t * 12, 4) - 0.5) * 6 * G; if (u < 0 || u > 1) return 0; const e = Math.abs(dx - j) / (w * G * (1 - u * 0.8)); return e < 1 ? 1.2 - 0.55 * e - 0.45 * u : 0; }, { up: 1, k }); };
const MARK_FX = { crack: 'crack', tox: 'toxway', tox0: 'pool', shield: 'wall', light: 'light', halo: 'halo' };   // W.marks 的哪一種 → 怎麼畫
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
    at: q => altSeen(q.p),
    ground(ctx, q, G) { if (q.a == null) return; const v = this.at(q), c = Math.cos(q.a), s = Math.sin(q.a); pxFront(ctx, v.x + c * 4, v.y + s * 4, 34 * G, q.a, 1.15, 9, 'heavy', 1.1, { k: q.id + 'f' }); pxFront(ctx, v.x + c * 10, v.y + s * 10, 40 * G, q.a, 0.8, 3, 'steel', 0.9, { k: q.id + 'g' }); },
  },
  fly: {
    life: () => ALT_LOOK.fly,
    ground(ctx, q, G) { const v = viewPos(q.e), f = 1 - Math.max(0, q.t - 0.25) / (ALT_LOOK.fly - 0.25), d = rad(v.x - q.x0, v.y - q.y0); if (d > 10 && d < 260 && f > 0) pxStreak(ctx, q.x0, q.y0, Math.atan2(v.y - q.y0, v.x - q.x0), 0, d, 9 * G, q.ramp || 'ash', f, { k: q.id + 's' }); },
  },
  // ---------- 葬 7 級 裂縫：地上一道冒火光的黑溝，踩著的怪每 0.5 秒亮一下、扣一次；最後 0.4 秒冷掉 ----------
  crack: {
    geo(q) { const S = q, c = Math.cos(q.a), s = Math.sin(q.a), m = S.L / 2, H = S.w / 2; return { c, s, m, H, x: q.x + c * m, y: q.y + s * m, bx: Math.abs(c) * m + Math.abs(s) * H + 5, by: Math.abs(s) * m + Math.abs(c) * H + 5, uv: (dx, dy) => [dx * c + dy * s + m, -dx * s + dy * c], mid: p => (noise2(p / 22, q.seed * 7, 1) - 0.5) * 18 + (noise2(p / 7, q.seed * 7, 2) - 0.5) * 6, half: p => 7.5 * (0.55 + 0.8 * noise2(p / 10, q.seed * 7, 3)) * Math.min(1, (S.L - p) / 34) * Math.min(1, p / 12) }; },
    step(q) { const S = q; if (q.t < S.life - 0.45 && Math.random() < 0.3) { const g = this.geo(q), p = 14 + Math.random() * (S.L - 28); Fx.chunks.push({ x: q.x + g.c * p - g.s * g.mid(p), y: q.y + g.s * p + g.c * g.mid(p), vx: 0, vy: 0, z: 2, vz: RUBBLE.fly.g * 0.13, t: 0, n: 1.4, color: Math.random() < 0.5 ? '#f4be78' : '#d8742a' }); } },
    ground(ctx, q, G) {
      const S = q, g = this.geo(q), L = S.L * Math.min(1, q.t / 0.08), cool = clamp((S.life - q.t) / 0.45, 0, 1), beat = 1 - clamp(mod(q.t, MARK.every) / 0.18, 0, 1); ctx.globalAlpha *= Math.min(1, cool * 1.6);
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
  // ================= 祕術師 =================
  // 3 級 毒路（W.marks 的 tox）
  toxway: {
    ground(ctx, q, G) { const L = q.L * Math.min(1, 0.3 + q.t / 0.1), H = q.r, g = altBox(q, L, H), f = clamp((q.life - q.t) / 0.45, 0, 1), id = q.seed; pxFx(ctx, g.x, g.y, g.bx + 12, g.by + 6, 'poison', (dx, dy) => { const [p, v] = g.uv(dx, dy), z = Math.max(0, -p, p - L) / 14, w = H * (0.62 + 0.62 * noise2(p / 12, v > 0 ? 3 : 9, id)) * (0.6 + 0.4 * f) * Math.sqrt(Math.max(0, 1 - z * z)); return altTox(w - Math.abs(v), p, v, q.t, Math.max(0.35, f)) * (f < 1 && hash2(Math.floor(p / 4), Math.floor(v / 4), 2) > f ? 0 : 1); }, { k: q.id }); },
  },
  // 7 級 遺毒：死掉的地方攤開一灘
  pool: {
    step(q) { if (AltFx.once(q, 'in')) FinFx.drops(q, 8, ['#93b82a', '#5f7a1e', '#d8f05a']); },
    ground(ctx, q, G) { const u = Math.min(1, q.t / 0.2), R0 = q.r * (1 - (1 - u) ** 2), f = clamp((q.life - q.t) / 0.5, 0, 1); pxFx(ctx, q.x, q.y, R0 + 8, R0 + 8, 'poison', (dx, dy) => { const a = Math.atan2(dy, dx), r = R0 * (0.9 + 0.2 * (noise2(Math.cos(a) * 2 + 9, Math.sin(a) * 2 + q.seed * 5, 1) - 0.5) * 2) * (0.7 + 0.3 * f); return altTox(r - rad(dx, dy), dx + 200, dy + 200, q.t + q.seed, Math.max(0.35, f)) * (f < 1 && hash2(Math.floor(dx / 4), Math.floor(dy / 4), 2) > f ? 0 : 1); }, { k: q.id }); },
    top(ctx, q, G) { const k = q.t / 0.45; if (k < 1) altUp(ctx, q.x, q.y, () => ultGlyph(ctx, q.x, q.y - (26 + 26 * k) * G, ULT_SKULL, 2, 'poison', k < 0.4 ? 1 : 1 - (k - 0.4) / 0.6, q.id + 's', 0.85)); },
  },
  // 9 級 傳染：從打中的那隻噴出一滴一滴，落到旁邊的怪身上
  jump: {
    life: () => 0.75,
    ground(ctx, q, G) { const k = q.t / 0.35; if (k < 1) { pxRing(ctx, q.x, q.y, q.r * (0.3 + 0.7 * k), 1 - k, 'poison', 3, 4, { k: q.id + 'r' }); } pxDots(ctx, q.x, q.y, q.r, 'poison', 0.6 * (1 - q.t / 0.75), 8, 4, { k: q.id + 'd' }); for (const [i, e] of q.T.entries()) { const t = (q.t - ALT_LOOK.jump) / 0.35; if (t > 0 && t < 1) { pxRing(ctx, e.x, e.y, (14 + 22 * t) * G, 1 - t, 'poison', 4, i, { k: q.id + 'h' + i }); } } },
    top(ctx, q, G) { q.T.forEach((e, i) => { altUp(ctx, q.x, q.y, () => { const Y = q.y + (e.y - q.y) * CFG.VIEW.tilt; for (let j = 0; j < 5; j++) { const u = (q.t - j * 0.022) / ALT_LOOK.jump; if (u < 0 || u > 1) continue; const s = [6, 5, 4, 3, 2][j] * G, x = lerp(q.x, e.x, u), y = lerp(q.y, Y, u) - (14 + Math.sin(u * Math.PI) * 34) * G; ctx.fillStyle = INK; ctx.fillRect(x - s / 2 - G, y - s / 2 - G, s + 2 * G, s + 2 * G); ctx.fillStyle = j ? '#93b82a' : '#d8f05a'; ctx.fillRect(x - s / 2, y - s / 2, s, s); } }); }); },
  },
  // ================= 守墓騎士 =================
  // 3 級 立盾：三片石盾插成一排，面向 a；q.H 被打到的 {i 第幾片, t}
  wall: {
    spot: (q, i) => ({ x: q.x - Math.sin(q.a) * i * 25 - Math.cos(q.a) * Math.abs(i) * 11, y: q.y + Math.cos(q.a) * i * 25 - Math.sin(q.a) * Math.abs(i) * 11 }),
    step(q) { if (AltFx.once(q, 'in')) { if (q.own) FinFx.jolt(4, 'd'); for (const i of [-1, 0, 1]) FinFx.drops(this.spot(q, i), 4, ['#6b5236', '#94754e', '#8b9099']); } if (q.t > q.life - 0.03 && AltFx.once(q, 'out')) for (const i of [-1, 0, 1]) FinFx.drops(this.spot(q, i), 6, ['#8b9099', '#c2c4c8', '#5f646c']); },
    ground(ctx, q, G) { const p = q.t / 0.3; if (p < 1) pxStreak(ctx, q.x + Math.sin(q.a) * 40, q.y - Math.cos(q.a) * 40, q.a + Math.PI / 2, 0, 80, 9 * G, 'ash', 1 - p, { k: q.id + 'd' }); pxFront(ctx, q.x - Math.cos(q.a) * 40, q.y - Math.sin(q.a) * 40, 58, q.a, 0.72, 4, 'guardline', 0.55, { k: q.id + 'f' }); },
    stand(ctx, q, G, list) { for (const i of [-1, 0, 1]) { const v = this.spot(q, i), up = Math.min(1, (q.t - Math.abs(i) * 0.03) / 0.09), h = q.H.find(h => h.i === i && q.t - h.t < 0.14), low = q.life - q.t < 0.35 && Math.floor(q.t * 22) % 2; if (up <= 0) continue; list.push([v.y, () => altUp(ctx, v.x, v.y, () => { if (low) ctx.globalAlpha *= 0.55; blit(ctx, altPlate(h ? 1 : 0), v.x - (h ? 2 * G * Math.cos(q.a) : 0), v.y - (1 - up) * 26 * G); })]); } },
  },
  // 7 級 記恨：被打的那一下變成白光收進盾；頭上寫存了多少
  soak: {
    life: () => 0.55,
    top(ctx, q, G) { const p = altSeen(q.p); altUp(ctx, p.x, p.y, () => { for (let i = 0; i < 16; i++) { const u = (q.t - i * 0.012) / 0.3; if (u < 0 || u > 1) continue; const a = q.a + (hash2(i, q.seed, 1) - 0.5) * 2, r = 70 * (1 - u * u) * G, x = p.x + 8 * G + Math.cos(a) * r, y = p.y - 12 * G + Math.sin(a) * r * 0.75, s = (i % 3 ? 3 : 5) * G; ctx.fillStyle = INK; ctx.fillRect(x - G, y - G, s + 2 * G, s + 2 * G); ctx.fillStyle = i % 3 ? '#9ac4e8' : '#ffffff'; ctx.fillRect(x, y, s, s); } if (q.t > 0.24) glow(ctx, p.x + 8 * G, p.y - 10 * G, '#cfe4f6', 22 * G * (1 - (q.t - 0.24) / 0.31), 0.6); }); },
  },
  repay: {
    life: () => 0.55,
    ground(ctx, q, G) { const k = q.t / 0.45; if (k < 1) { pxSplit(ctx, q.x, q.y, 88 * G, k, 'guardline', 9, { k: q.id + 's' }); pxRing(ctx, q.x, q.y, (30 + 62 * (1 - (1 - k) ** 2)) * G, 1 - k, 'guardline', 6, 4, { k: q.id + 'r' }); } },
    top(ctx, q, G) { const k = q.t / 0.3; if (k < 1) altUp(ctx, q.x, q.y, () => { for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * 0.42; pxStreak(ctx, q.x, q.y - 8 * G, a, (14 + 40 * k) * G, (34 + 58 * k) * G, 4.5 * G, 'guardline', 1 - k, { up: 1, k: q.id + 'x' + i }); } }); },
  },
  // 9 級 鼓舞：一圈往外，圈到的人腳邊多甲片、頭上一面小盾
  cheer: {
    life: () => 0.9,
    ground(ctx, q, G) { const k = q.t / 0.4; if (k < 1) pxRing(ctx, q.x, q.y, q.r * (1 - (1 - k) ** 2), 1 - 0.8 * k, 'guardline', 4, 6, { k: q.id + 'r' }); pxDots(ctx, q.x, q.y, q.r, 'guardline', 0.6 * (1 - q.t / 0.9), 9, 4, { k: q.id + 'd' }); for (const p of q.P.map(altSeen)) { const t = (q.t - dist(p, q) / q.r * 0.3) / 0.35; if (t > 0 && t < 1) pxRing(ctx, p.x, p.y, (30 - 12 * t) * G, 1 - 0.7 * t, 'guardline', 4, 3, { k: q.id + 'p' + p.slot }); } },
    top(ctx, q, G) { for (const p of q.P.map(altSeen)) { const t = q.t - dist(p, q) / q.r * 0.3; if (t < 0 || t > 0.6) continue; altUp(ctx, p.x, p.y, () => ULT_FX.guard.shield(ctx, p.x, p.y - (54 + 12 * Math.min(1, t / 0.12)) * G, 8 * G, 20 * G, 1 - Math.max(0, t - 0.35) / 0.25, Math.max(0, 1 - t / 0.2), q.id + 's' + p.slot)); } },
  },
  // ================= 盜墓遊俠 =================
  // 3 級 回射：停下來回頭，一排 5 支冰箭射回出發的地方
  back: {
    life: () => 0.6,
    ground(ctx, q, G) { const S = q, u = Math.min(1, q.t / S.T), f = 1 - Math.max(0, q.t - S.T) / 0.36; for (let i = 0; i < S.n; i++) { const a = q.a + (i - (S.n - 1) / 2) * S.sp, L = q.stop[i], d = Math.max(12, Math.min(L, S.L * u)); pxStreak(ctx, q.x, q.y, a, Math.max(8, d - 90), d, 4 * G, 'chill', Math.max(0.01, f), { k: q.id + 's' + i }); if (S.L * u >= L) { const k = (q.t - S.T * L / S.L) / 0.3; if (k > 0 && k < 1) pxRing(ctx, q.x + Math.cos(a) * L, q.y + Math.sin(a) * L, (10 + 18 * k) * G, 1 - k, 'chill', 3, i, { k: q.id + 'h' + i }); } } },
    top(ctx, q, G) { const S = q, u = q.t / S.T; if (u > 1) return; for (let i = 0; i < S.n; i++) { const a = q.a + (i - (S.n - 1) / 2) * S.sp, L = q.stop[i], d = S.L * u; if (d < L) altArrow(ctx, q.x + Math.cos(a) * d, q.y + Math.sin(a) * d, a, 1, 'chill'); } },
  },
  // 7 級 站定：站著不動，一圈往腳下收，滿了弓上一點亮光；下一箭是一條長光穿過所有怪
  still: {
    life: () => 1e9,
    ground(ctx, q, G) { if (!q.show) return; const p = altSeen(q.p), k = Math.min(1, q.t / q.need); if (k < 1) { pxGauge(ctx, p.x, p.y, 27 * G, k, 'chill', 3, { k: q.id + 'g' }); pxDots(ctx, p.x, p.y, (74 - 46 * k) * G, 'chill', 0.7, 7, 4, { k: q.id + 'd' }); } else { const b = 0.5 + 0.5 * Math.sin(q.t * 9); pxRing(ctx, p.x, p.y, (28 + b) * G, 1, 'chill', 3, 5, { k: q.id + 'r' }); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; pxCut(ctx, p.x + Math.cos(a) * 34 * G, p.y + Math.sin(a) * 34 * G, a, 14 * G, 3 * G, 'chill', 1, { k: q.id + 'c' + i }); } } },
  },
  pierce: {
    life: () => 0.6,
    ground(ctx, q, G) { const S = q, u = Math.min(1, q.t / 0.12), f = 1 - Math.max(0, q.t - 0.12) / 0.4; if (f > 0) { const L = S.L * u, g = altBox(q, L, 9 * G); pxFx(ctx, g.x, g.y, g.bx, g.by, 'chill', (dx, dy) => { const [p, v] = g.uv(dx, dy), d = Math.abs(v) / G, k = p / L; if (p < 22 || p > L || k < (1 - f) * 0.9) return 0; return d < 1.6 ? 1.1 : d < 3.4 ? 0.7 * (0.5 + 0.5 * f) : d < 8 * f ? 0.3 * f : 0; }, { k: q.id + 'a' }); } q.T.forEach((e, i) => { const k = (q.t - 0.12 * dist(e, q) / S.L) / 0.32; if (k > 0 && k < 1) { pxFront(ctx, e.x - Math.cos(q.a) * 10, e.y - Math.sin(q.a) * 10, (20 + 30 * k) * G, q.a, 1.25, 7, 'chill', 1 - k, { k: q.id + 'f' + i }); } }); },
    top(ctx, q, G) { const u = q.t / 0.12; if (u < 1) altArrow(ctx, q.x + Math.cos(q.a) * q.L * u, q.y + Math.sin(q.a) * q.L * u, q.a, 1.7, 'chill'); },
  },
  // 9 級 彈射：箭從牆邊（或最後打中的那隻）折一條線到下一隻
  bounce: {
    life: q => q.end + 0.35,
    step(q) { if (AltFx.once(q, 'w')) { FinFx.drops(q, 8, ['#9a8c78', '#c8f0ff', '#6e6052']); if (q.own) FinFx.jolt(4, 'a', q.a); } },
    ground(ctx, q, G) {
      const l = Math.min(q.L, q.t * ALT_LOOK.arrow), f = 1 - Math.max(0, q.t - q.end) / 0.35, k = q.t / 0.3, z = (q.t - q.end) / 0.3; if (l > 4 && f > 0) pxStreak(ctx, q.x, q.y, q.a, 0, l, 6 * G, 'chill', f, { k: q.id }); if (k < 1) pxRing(ctx, q.x, q.y, (10 + 26 * k) * G, 1 - k, 'chill', 4, 3, { k: q.id + 'w' });
      if (z > 0 && z < 1) pxFront(ctx, q.x + Math.cos(q.a) * q.L, q.y + Math.sin(q.a) * q.L, (14 + 26 * z) * G, q.a, 1.3, 6, 'chill', 1 - z, { k: q.id + 'e' });
    },
    top(ctx, q, G) { const l = q.t * ALT_LOOK.arrow, k = q.t / 0.12; if (l < q.L) altArrow(ctx, q.x + Math.cos(q.a) * l, q.y + Math.sin(q.a) * l, q.a, 1.45, 'chill'); if (k < 1) altUp(ctx, q.x, q.y, () => { for (let i = 0; i < 5; i++) pxStreak(ctx, q.x, q.y - 12 * G, viewAng(q.a) + (i - 2) * 0.5, 6 * G, (12 + 26 * k) * G, 3 * G, 'chill', 1 - k * 0.6, { up: 1, k: q.id + 'k' + i }); }); },
  },
  // ================= 驅魔神官 =================
  // 3 級 光路：兩條直直的邊、中間一排小十字，光點往上飄。跟毒路不一樣：顏色米白金、邊是直的、沒有泡
  light: {
    ground(ctx, q, G) { const L = q.L * Math.min(1, 0.3 + q.t / 0.1), H = q.r, g = altBox(q, L, H), f = clamp((q.life - q.t) / 0.45, 0, 1), run = mod(q.t * 1.1, 1) * (L + 40) - 20; ctx.save(); ctx.globalAlpha *= f; pxFx(ctx, g.x, g.y, g.bx, g.by, 'holy', (dx, dy) => { const [p, v] = g.uv(dx, dy), e = H - Math.abs(v); if (p < 0 || p > L || e < 0) return 0; if (e < 1.8 || p < 1.8 || p > L - 1.8) return 0.86; if (e < 5 && e > 3.4) return 0.45; const u = mod(p, 28) - 14; if (Math.abs(v) < 6.5 && Math.abs(u) < 6.5 && (Math.abs(v) < 1.4 || Math.abs(u) < 1.4)) return 1; return 0.28 + 0.14 * (1 - Math.abs(v) / H) + (Math.abs(p - run) < 9 ? 0.22 : 0); }, { k: q.id }); ctx.restore(); },
    top(ctx, q, G) { const f = clamp((q.life - q.t) / 0.45, 0, 1); for (let i = 0; i < 9; i++) { const u = mod(q.t * 0.9 + i / 9, 1), p = q.L * hash2(i, q.seed, 1), v = (hash2(i, q.seed, 2) - 0.5) * 40, x = q.x + Math.cos(q.a) * p - Math.sin(q.a) * v, y = q.y + Math.sin(q.a) * p + Math.cos(q.a) * v; altUp(ctx, x, y, () => { ctx.globalAlpha *= f * (1 - u); ctx.fillStyle = i % 2 ? '#F3E6CC' : '#e0c884'; ctx.fillRect(x, y - 34 * u * G, G * 2, G * 4); }); } },
  },
  // 7 級 聖火：被補的人身邊一圈白金色的火往外燒
  fire: {
    life: () => 0.6,
    ground(ctx, q, G) { const k = Math.min(1, q.t / 0.28), r = q.r * (0.25 + 0.75 * (1 - (1 - k) ** 2)), f = 1 - Math.max(0, q.t - 0.28) / 0.32; pxRing(ctx, q.x, q.y, r, f, 'holy', 5, 4, { k: q.id + 'r' }); pxDots(ctx, q.x, q.y, q.r, 'holy', 0.7 * f, 8, 4, { k: q.id + 'd' }); },
    stand(ctx, q, G, list) { const k = Math.min(1, q.t / 0.28), r = q.r * (0.25 + 0.75 * (1 - (1 - k) ** 2)) - 4, f = 1 - Math.max(0, q.t - 0.24) / 0.3; if (f <= 0) return; for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, x = q.x + Math.cos(a) * r, y = q.y + Math.sin(a) * r, h = (20 + 14 * hash2(i, q.seed, 2)) * f * (0.5 + 0.5 * k); if (h > 4) list.push([y, () => altUp(ctx, x, y, () => altFlame(ctx, x, y, h, 5, q.id + i, i, q.t))]); } },
  },
  // 9 級 聖環：正圓雙線、四個十字慢慢轉、六支蠟燭站在邊上
  halo: {
    ground(ctx, q, G) { const S = q, g = 1 - (1 - Math.min(1, q.t / 0.18)) ** 2, r = S.r * g, f = clamp((S.life - q.t) / 0.4, 0, 1), rot = q.t * 0.35; ctx.save(); ctx.globalAlpha *= f; pxFx(ctx, q.x, q.y, r + 2, r + 2, 'holy', (dx, dy) => { const d = rad(dx, dy), b = r - d; if (b < 0) return 0; if (b < 2) return 0.9; if (b > 6 && b < 7.6) return 0.5; const a = mod((Math.atan2(dy, dx) - rot) / TAU * 4, 1) - 0.5, R1 = r * 0.6; if (altCross(a / 4 * TAU * d, R1 - d, 8)) return 0.8; return 0.14 + 0.12 * d / r; }, { k: q.id }); ctx.restore(); },
    stand(ctx, q, G, list) { const S = q; if (q.t < 0.12) return; const f = clamp((S.life - q.t) / 0.4, 0, 1); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3, x = q.x + Math.cos(a) * S.r, y = q.y + Math.sin(a) * S.r; list.push([y, () => altUp(ctx, x, y, () => { ctx.globalAlpha *= f; const w = (c, X, Y, W, H) => { ctx.fillStyle = c; ctx.fillRect(x + X * G, y + Y * G, W * G, H * G); }; w(INK, -3, -11, 6, 12); w('#e8dcc4', -2, -10, 4, 10); w('#b0a48c', 1, -10, 1, 10); altFlame(ctx, x, y - 10 * G, 11 + 2 * Math.sin(q.t * 14 + i * 2), 3.4, q.id + 'c' + i, i, q.t); })]); } },
  },
  // ================= 掘墓人 =================
  // 3 級 鑽地：地上一個土包跑過去，後面一條翻開的土；衝完（p.dashing 沒了）冒出來。人不畫（AltFx.hidden）
  mole: {
    life: q => (q.out == null ? 9 : q.out + 0.9),
    step(q) {
      const v = altSeen(q.p), go = q.p.dashing && !q.p.gone && !q.p.down, at = () => ({ x: q.x + Math.cos(q.a) * q.L, y: q.y + Math.sin(q.a) * q.L }); if (AltFx.once(q, 'in')) FinFx.drops(q, 10, ['#6b5236', '#94754e', '#40301f']);
      if (q.out == null || q.t - q.out < 0.12) { q.L = dist(v, q); if (q.L > 4) q.a = angTo(q, v); }   // 隊友的位置晚一點才補到
      if (q.out == null) { if (Math.random() < 0.6) FinFx.drops(at(), 1, ['#6b5236', '#94754e']); if (!go) { q.out = q.t; if (q.p.slot === Net.mySlot) FinFx.jolt(8, 'u'); FinFx.drops(v, 20, ['#6b5236', '#94754e', '#40301f', '#c8a880']); } }
    },
    ground(ctx, q, G) {
      const b = q.out == null ? -1 : q.t - q.out, g = altBox(q, q.L, 14), f = 1 - Math.max(0, b - 0.3) / 0.6, e = { x: q.x + Math.cos(q.a) * q.L, y: q.y + Math.sin(q.a) * q.L }; if (f <= 0) return;
      if (q.L > 6) pxFx(ctx, g.x, g.y, g.bx, g.by, 'soil', (dx, dy) => { const [p, v] = g.uv(dx, dy), w = 9 + 4 * noise2(p / 8, 3, q.seed), d = Math.abs(v - (noise2(p / 16, 7, q.seed) - 0.5) * 8); if (p < 0 || p > q.L || d > w) return 0; return (d > w - 4 ? 0.72 : 0.22) * (hash2(Math.floor(p / 3), Math.floor(v / 3), 4) > 1 - f ? 1 : 0); }, { k: q.id + 'a' });
      const s = q.t / 0.3; if (s < 1) pxSplit(ctx, q.x, q.y, 30 * G, s, 'soil', 7, { k: q.id + 's' });
      const k = b / 0.4; if (k > 0 && k < 1) { pxBlast(ctx, e.x, e.y, q.r, 1 - k, 'soil', { k: q.id + 'b' }); pxRing(ctx, e.x, e.y, q.r * (0.5 + 0.5 * Math.min(1, k * 2.5)), 1 - k, 'soil', 4, 3, { k: q.id + 'r' }); }
    },
    stand(ctx, q, G, list) { if (q.out != null) return; const x = q.x + Math.cos(q.a) * q.L, y = q.y + Math.sin(q.a) * q.L; list.push([y, () => drawMound(ctx, { x, y: y + Math.sin(q.t * 60) }, 19)]); },
    top(ctx, q, G) { const t = q.out == null ? -1 : q.t - q.out; if (t < 0 || t > 0.26) return; const x = q.x + Math.cos(q.a) * q.L, y = q.y + Math.sin(q.a) * q.L; altUp(ctx, x, y, () => { for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * 0.36, k = t / 0.26; pxStreak(ctx, x, y, a, (10 + 46 * k) * G, (26 + 62 * k) * G, 6 * G, 'soil', 1 - k, { up: 1, k: q.id + 'j' + i }); } }); },
  },
  // 7 級 連埋：拋出去的撞到或落地，一圈土往外翻、圈裡的小怪一起埋
  bonk: {
    life: () => 0.5,
    step(q) { if (AltFx.once(q, 'in')) { if (q.own) FinFx.jolt(5, 'a', q.a); FinFx.drops(q, 9, ['#6b5236', '#94754e', '#40301f']); } },
    // 一圈土從落地的地方翻出去：0.12 秒推到 r（埋到多遠就到多遠），停一下再散；邊上一圈翻起來的土塊
    ground(ctx, q, G) {
      const k = clamp(q.t / 0.12, 0, 1), r = q.r * (0.35 + 0.65 * (1 - (1 - k) ** 2)), f = 1 - clamp((q.t - 0.2) / 0.28, 0, 1), z = q.id + 'r'; if (f <= 0) return;
      pxRing(ctx, q.x, q.y, r, f, 'soil', 6, 3, { k: z }); if (k < 1) pxRing(ctx, q.x, q.y, r * 0.8, 1 - k * 0.6, 'soil', 9, 5, { k: z + '2' });
      const n = Math.round(q.r / 5), up = Math.sin(Math.PI * clamp(q.t / 0.34, 0, 1)) * 13;
      for (let i = 0; i < n; i++) { const a = (i + 0.6 * hash2(i, 1, 7)) / n * TAU, d = (r - 7) * (0.86 + 0.14 * hash2(i, 2, 7)), w = 4 + Math.floor(4 * hash2(i, 3, 7)), x = q.x + Math.cos(a) * d, y = q.y + Math.sin(a) * d - up * (0.5 + hash2(i, 4, 7)) * G; if (f < 1 && hash2(i, 5, 7) > f) continue; ctx.fillStyle = '#40301f'; ctx.fillRect(x - G, y - G, (w + 2) * G, 7 * G); ctx.fillStyle = i % 3 ? '#94754e' : '#b8956a'; ctx.fillRect(x, y, w * G, 5 * G); }
    },
  },
  // 9 級 留坑：打的地方往下塌，坑本身照遊戲原本的坑
  dent: {
    life: () => 0.6,
    step(q) { if (AltFx.once(q, 'in')) FinFx.drops(q, 18, ['#6b5236', '#94754e', '#40301f', '#c8a880']); },
    ground(ctx, q, G) { const k = q.t / 0.45; if (k < 1) { pxRing(ctx, q.x, q.y, q.r * (1.25 - 0.25 * k), 1 - 0.8 * k, 'soil', 6, 3, { k: q.id + 'r' }); pxSplit(ctx, q.x, q.y, q.r * 1.5, k, 'soil', 9, { k: q.id + 's' }); } },
  },
};
