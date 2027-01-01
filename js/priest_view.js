// DECKSTRIKE · priest_view.js：熄燈祭司和四盞燈什麼時候畫什麼（規則 priest.js；圖 priest_art.js；燈、天黑、招式的畫法 priest_fx.js；畫面規範「熄燈祭司」）
//   只看快照有的東西（b.lamps、b.m、W.eb）和事件（lampoff 熄、darkhit 天黑打下來、darkstop 取消、crossfire 十字火打出來、eswing 杖掃），隊友看到的一樣
'use strict';
const isPriest = b => !!b && b.kind === 'priest', PRIEST_BOX = [104, 104, 180, 37], PRIEST_ACTS = ['idle', 'raise', 'throw', 'blow', 'wind1', 'hit1', 'wind2', 'hit2', 'cross'];   // 框：杖掃、倒下時杖伸很長；下面多留影子
const PRIEST_FIRE = { beam: 0.3, slam: 0.42, burn: 1, swept: 0.32 };   // 每種打出來的畫面留幾秒
const PriestView = {
  fires: [], keep: null, face: 1,
  reset() { this.fires = []; this.keep = null; this.face = 1; PriestFx.fl = null; },
  // 回傳 true＝這裡畫了，不用通用的
  on(ev) {
    const { x, y } = ev, add = (k, o) => { this.fires.push(Object.assign({ k, x, y, t: 0 }, o)); return true; }, L = () => this.lamps().filter(l => l.lit);
    if (ev.k === 'lampon') return true;   // 亮起來、晃一下看 b.lamps 的 t
    if (ev.k === 'lampoff') { Feel.puff(x, y, 8, 18); return true; }
    if (ev.k === 'darkstop') { Fx.shake = Math.max(Fx.shake, 9); for (const k of [0.8, 1.3]) Feel.puff(x, y, 20, 50 * k); return add('beam', { L: L() }); }
    if (ev.k === 'darkhit') { Fx.shake = Math.max(Fx.shake, 13); return add('slam', { L: L() }); }
    if (ev.k === 'crossfire') { Fx.shake = Math.max(Fx.shake, 6); return add('burn', { a: ev.n * Math.PI / 4, Ls: ev.L }); }
    if (ev.k === 'eswing' && ev.by === 'priest') { Fx.shake = Math.max(Fx.shake, 4); return add('swept', { a: ev.a, d: (ev.n ? -1 : 1) * (Math.cos(ev.a) < 0 ? -1 : 1) }); }
    return false;
  },
  update(dt) {
    for (const f of this.fires) f.t += dt; this.fires = this.fires.filter(f => f.t < PRIEST_FIRE[f.k]); const b = W.boss; if (!isPriest(b)) return;
    if (b.lamps) this.keep = b.lamps; const a = Math.cos(b.m && b.m.a != null ? b.m.a : b.a); if (Math.abs(a) > 0.15 && this.act(b).slice(0, 4) !== 'down') this.face = a < 0 ? -1 : 1;
  },
  room: () => (Run.boss === 'priest' && !Run.hut ? Run.rooms.find(r => r.kind === 'boss') : null),
  // 每盞燈現在的樣子。牠還沒出來＝四盞都亮；牠死了＝留著最後的樣子
  lamps() {
    const r = this.room(); if (!r) return []; const b = W.boss, m = isPriest(b) && b.hp > 0 && !(b.stun > 0) ? b.m : null, V = BOSSES.priest.moves.blow;
    return ((isPriest(b) && b.lamps) || this.keep || LAMP.at.map(([x, y], i) => Object.assign({ i, on: 1, t: 9 }, inRoom(r, x, y)))).map(q => ({ i: q.i, x: q.x, y: q.y, lit: q.on ? 1 : 0, part: q.on && m && m.id === 'blow' && m.st === 'blow' && m.i === q.i ? clamp(1 - m.t / V.blow, 0, 1) : 1, sway: q.on && q.t < 0.5 ? Math.round(5 * Math.sin(q.t * 26) * (1 - q.t / 0.5)) : 0 }));
  },
  me() { const p = playerBySlot(Net.mySlot); return p && !p.down && !p.gone && p.room === W.room ? p : null; },
  // ---------- 地上刻的圈 ----------
  ground(ctx) { const dk = darkOn(W.boss); for (const l of this.lamps()) if (!dk || !l.lit) PriestFx.ring(ctx, l.x, l.y, l.lit, 0, l.i, l.part); },
  // ---------- 站著的：燈、鼓起來的黑火、竄上來的黑火 ----------
  stand(ctx, stand) {
    const L = this.lamps(), b = W.boss, m = isPriest(b) && b.hp > 0 && !(b.stun > 0) ? b.m : null, r = this.room(); if (!r) return;
    for (const l of L) stand.push([l.y, () => PriestFx.lamp(ctx, l)]);
    if (m && m.id === 'ember' && m.st === 'wind') for (const i of m.L || []) stand.push([L[i].y + 0.5, () => PriestFx.swell(ctx, L[i], clamp(m.t / BOSSES.priest.moves.ember.wind, 0, 1))]);
    for (const f of this.fires) { const k = f.t / PRIEST_FIRE[f.k]; if (f.k === 'burn') PriestFx.burn(stand, ctx, r, f.x, f.y, f.a, k, f.Ls); if (f.k === 'slam') PriestFx.slam(stand, ctx, r, f.L, k); }
  },
  // ---------- 牠 ----------
  act(b) {
    const V = BOSSES.priest.moves, m = b.m, dn = BossDaze.fallT(b), down = (t, left) => 'down' + Math.round(clamp(Math.min(t, left) / 0.2, 0, 1) * 4) / 4;
    if (dn >= 0) return down(dn, b.stun); if (!m) return 'idle'; if (m.id === 'drop') return down(m.t, V.drop.rec - m.t);
    if (m.id === 'dark') return 'raise'; if (m.id === 'cross') return 'cross'; if (m.id === 'blow') return m.st === 'blow' ? 'blow' : 'idle';
    if (m.id === 'staff') return m.st === 'rec' ? 'hit2' : !m.n ? 'wind1' : m.t < 0.14 ? 'hit1' : 'wind2';
    return m.st === 'wind' || m.t < 0.25 ? 'throw' : 'idle';
  },
  // 閃白的只做三張（一閃就過，看不出少幾格）
  sprite(act, fl) { const n = act.startsWith('down') && act !== 'down1' ? 0 : mod(Math.floor(W.t * 6), 12); return priestSprite(act, fl, fl ? n - n % 4 : n); },
  warm() {
    const L = []; for (const a of PRIEST_ACTS.concat('down1')) for (let n = 0; n < 12; n++) { L.push(() => priestSprite(a, false, n)); if (n % 4 === 0) L.push(() => priestSprite(a, true, n)); } for (const k of [0, 0.25, 0.5, 0.75]) for (const fl of [false, true]) L.push(() => priestSprite('down' + k, fl, 0));
    for (let n = 0; n < 8; n++) for (const s of [1, 0.8, 0.55, 0.35]) L.push(() => lantSprite(s, n, 'body')); return L;
  },
  boss(ctx, b) {
    const v = viewPos(b), P = CFG.VIEW.worldPx, act = this.act(b), dn = act.startsWith('down'), s = this.face, w = BossDaze.sway(b); pxShadow(ctx, v.x, v.y, 40, 17, 0.4);
    ctx.save(); ctx.translate(v.x, v.y); ctx.scale(s, 1); blitLean(ctx, this.sprite(act, b.flash > 0 || UltFx.white(b)), dn ? 0 : w[0] * 0.5, dn ? 0 : w[1] * 0.5); ctx.restore();
    GapFx.head.set(b.id, dn ? [v.x - 28 * s / P, v.y - 92 / P] : [v.x, v.y - PRIEST_TOP / P]); if (b.phase > 2 && !dn) HardFx.rage(b, v, 1);
  },
  // ---------- 預兆（紅圈那層） ----------
  tele(ctx, b) {
    const L = this.lamps(), r = this.room(), V = BOSSES.priest.moves, m = b.m; if (!r) return;
    for (const f of this.fires) if (f.k === 'beam') PriestFx.beams(ctx, f.L, f.x, f.y - 20, 1 - f.t / PRIEST_FIRE.beam);
    if (b.stun > 0 || !m || m.st !== 'wind') return; const aim = (x, y, a, D) => PriestFx.aim(ctx, x, y, { x: x + Math.cos(a) * 100, y: y + Math.sin(a) * 100 }, clamp(m.t / D.wind, 0, 1), D.wind - m.t);
    if (m.id === 'dark') { PriestFx.dark(ctx, r, L, m.t, V.dark.wait); const me = this.me(), g = me && PriestFx.goal(me, L, darkLeft(b), CHARS[me.char].speed * (1 + relicStats(me.slot).speed)); if (g) PriestFx.path(ctx, me, g); }
    if (m.id === 'fire') for (const a of m.as || []) aim(b.x, b.y, a, V.fire);
    if (m.id === 'ember') for (const i of m.L || []) aim(L[i].x, L[i].y, m.as[i], V.ember);
    if (m.id === 'staff' && V.staff.winds[m.n || 0]) { const w = V.staff.winds[m.n || 0]; PriestFx.sweep(ctx, b.x, b.y, m.a, clamp(m.t / w, 0, 1), w - m.t); }
    if (m.id === 'cross') { const C = crossShapes(b, m); PriestFx.cross(ctx, r, b.x, b.y, C[0].a, m.t, C[0].dur, C.map(c => c.len)); }
  },
  // 杖掃打出來：刀光（站著的東西底下）
  draw(ctx) { for (const f of this.fires) if (f.k === 'swept') PriestFx.swept(ctx, f.x, f.y, f.a, f.t / PRIEST_FIRE.swept, f.d); },
  shot(ctx, e, i) { PriestFx.shot(ctx, Object.assign({}, e, { id: i })); },
  // 天黑：看不到的亮燈在畫面邊多一盞小燈（血條、牌的底下）
  hud(ctx) { const b = W.boss; if (darkOn(b) && this.me()) PriestFx.edge(ctx, this.lamps()); },
};
