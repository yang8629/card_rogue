// DECKSTRIKE · tomb_view.js：第 3 層的怪和墓王：看規則現在在做什麼，決定用哪個姿勢、哪種預兆、哪種打出來
//   姿勢和圖在 tomb_art.js、特效在 tomb_fx.js；這裡只接線。拖鏈屍、提燈人、擲矛俑、活棺的稿還沒定：身體先借別隻的圖（BORROW）、預兆照規則的形狀直接畫紅色（flat）
'use strict';
const BORROW = { chained: 'bones', lamp: 'bell', spear: 'bones', pike: 'egg', general: 'butcher', skull: 'egg', casket: 'horn' };   // 將軍和頭只借顏色（被打的碎屑）
for (const k in BORROW) { const b = BORROW[k]; MON_LOOK[k] = Object.assign({}, MON_LOOK[b]); if (k !== 'general' && k !== 'skull') { PIX_MON[k] = PIX_MON[b]; PIX_SIZE[k] = PIX_SIZE[b]; } }
MON_LOOK.general.body = TOMB_C.bronze; MON_LOOK.general.dark = TOMB_C.cloth; MON_LOOK.skull.body = TOMB_C.bone; MON_LOOK.skull.dark = TOMB_C.hair;
// 站著那張（外形、大小：pixel_fx.js、frames.mjs 用）
const TOMB_STAND = { general: () => genSprite('idle', false, 0, false, true), skull: () => genHeadSprite(false, false, 0) };
const TOMB_BAR = { general: TOMB_TOP.gen, skull: TOMB_TOP.ghead };   // 血條離腳底多高
const TOMB_KEEP = 0.3, TOMB_LINK = 0.2;   // 打出來那一下的姿勢留幾秒；後面還有下一下的留短一點
const SHADE_RUN = 0.2, SHADE_SIDE = [34, 10], SHADE_NEAR = [30, 50];   // 影子衝過去幾秒；跟王疊在一起時往王背後、往上移多少（離王多近全移、多遠不移；只移畫面）
const TOSS_AT = 0.35;   // 擲頭：預兆的前幾成還舉在手上，之後才飛出去
const FACE = a => (Math.cos(a) < 0 ? -1 : 1);

// 墓王這一刻的姿勢（只看規則，隊友電腦也一樣）
const KING_ACT = {
  slash: m => (m.st === 'wind' ? (m.n > 0 && m.t < TOMB_LINK ? 'c' + m.n : 'w' + ((m.n || 0) + 1)) : m.t < TOMB_KEEP ? 'c3' : ''),
  dash: m => ({ wind: 'aim', dash: 'dash' }[m.st] || (m.t < 0.1 ? 'dash' : '')),
  graves: m => (m.t < BOSSES.king.moves.graves.wait ? 'call' : ''),
  wave: m => (m.st === 'wind' ? 'wave' : m.t < TOMB_KEEP ? 'waved' : ''),
  doom: m => ({ mark: 'w3', air: 'leap' }[m.st] || (m.t < 0.4 ? 'chop' : '')),
};
// 影子：預兆的姿勢、打出來的姿勢
const SHADE_ACT = { slash: ['w1', 'w2', 'w3'], dash: ['aim'], graves: ['call'], wave: ['wave'], doom: ['w3'] }, SHADE_HIT = { slash: ['c1', 'c2', 'c3'], dash: ['dash'], graves: ['call'], wave: ['waved'], doom: ['chop'] };
const kingWarm = () => { const L = []; for (const fl of [false, true]) for (const ph of [1, 2, 3]) for (const act in KING_POSE) for (let fr = 0; fr < 12; fr++) L.push(() => kingSprite(act, ph, fl, fr)); for (const ph of [1, 2, 3]) for (let i = 0; i < TOMB_STEP; i++) L.push(() => kingSprite('walk', ph, false, 0, i)); for (const act in KING_POSE) for (let fr = 0; fr < 12; fr++) L.push(() => shadeSprite(act, fr, 1)); return L; };

const TombView = {
  acts: new Map(), walks: new Map(), shade: null, shot: null, rubble: [], runs: [], broke: -9,   // runs：正在衝的那一條光（每幀照衝了多遠畫，衝到了交給 TombFx 散掉）
  reset() { this.acts.clear(); this.walks.clear(); this.shade = this.shot = null; this.rubble = []; this.runs = []; this.broke = -9; },
  act(id, pose, dur) { this.acts.set(id, { pose, t: W.t, dur }); },
  pose(id) { const q = this.acts.get(id); return q && W.t >= q.t && W.t - q.t < q.dur ? q.pose : ''; },
  // 走路第幾步：照畫面上走了多遠；停下來 0.12 秒就站好
  step(id, v) { let q = this.walks.get(id); if (!q) this.walks.set(id, q = { x: v.x, y: v.y, d: 0, at: -9 }); const s = Math.hypot(v.x - q.x, v.y - q.y); if (s > 0.15) { if (s < 40) { q.d += s; q.at = W.t; } q.x = v.x; q.y = v.y; } return W.t - q.at < 0.12 ? tombWk(q.d) : null; },
  // 貼一隻：影子＋身體（被打會歪）
  put(ctx, type, spr, v, face, up = 0, lean = [0, 0], sink = 0) {
    const S = TOMB_SHADOW[type], G = 1 / CFG.VIEW.worldPx; if (S) pxShadow(ctx, v.x, v.y, S[0] - up * 0.15, S[1] - up * 0.07, S[2]);
    ctx.save(); ctx.translate(v.x, v.y - up + sink * G); ctx.scale(face, 1); blitLean(ctx, spr, lean[0], lean[1]); ctx.restore();
  },
  // ---------- 預兆 ----------
  // 規則的一個形狀 → 遊戲視覺的預兆；d：身體畫的位置跟規則差多少（形狀跟著身體走）
  sign(ctx, s, id, top, kind, d = { x: 0, y: 0 }) {
    const o = { x: s.x + d.x, y: s.y + d.y, a: s.a || 0, k: clamp(1 - s.left / s.dur, 0, 1), left: s.left, id };
    if (s.k === 'f') return TombFx.tele(ctx, 'cut', Object.assign(o, { r: s.r + 16, arc: s.arc }), top);
    if (s.k === 'c') return TombFx.tele(ctx, kind || 'circle', Object.assign(o, { r: s.r, lock: !s.soft }), top);
    TombFx.tele(ctx, 'lane', Object.assign(o, s.k === 'l' ? { L: s.len, w: s.w / 2 } : { L: s.go, w: s.half }), top);
  },
  signs(ctx, L, id, top, kind, d) { L.forEach((s, i) => this.sign(ctx, s, id * 10 + i, top, kind, d)); },
  king(ctx, b, top) {
    const v = viewPos(b), doom = b.m && b.m.id === 'doom';
    if (!(b.stun > 0)) this.signs(ctx, WARN.boss(b), b.id, top, doom ? 'doom' : '', doom ? undefined : { x: v.x - b.x, y: v.y - b.y });
    this.signs(ctx, echoWarn(), b.id + 5e4, top);
  },
  foe(ctx, e, top) {
    if (e.type === 'general' || e.type === 'skull') { if (e.spawnT > 0 || e.stun > 0 || e.frozen > 0) return; const v = viewPos(e); return this.signs(ctx, warnOf(e), e.id, top, '', { x: v.x - e.x, y: v.y - e.y }); }
    if (!top) this.old(ctx, e);
  },
  // 丟在地上的圈（W.tele）：落碑、飛過來的頭
  ring(ctx, c, top) {
    if (c.look !== 'grave' && c.look !== 'head') return false;
    const o = { x: c.x, y: c.y, r: c.r, k: clamp(c.t / c.dur, 0, 1), left: Math.max(0, c.dur - c.t), id: c.id, a: 0 }, g = c.look === 'head' && W.enemies.find(e => e.type === 'general' && !e.dead);
    if (g) { const v = viewPos(g); o.fx = v.x - FACE(g.a) * 17 / CFG.VIEW.worldPx; o.fy = v.y; } else { o.fx = c.x; o.fy = c.y; }
    if (c.look === 'grave') { TombFx.tele(ctx, 'stele', o, top); return true; }
    const k = (o.k - TOSS_AT) / (1 - TOSS_AT); if (!top) { TombFx.tele(ctx, 'circle', o); if (k > 0) pxShadow(ctx, lerp(o.fx, o.x, k), lerp(o.fy, o.y, k), 11, 7, 0.45); } else if (k > 0) TombFx.tele(ctx, 'head', Object.assign(o, { k }), true);
    return true;
  },
  draw(ctx, top) {
    if (!fightRoom()) return;
    if (!top) { for (const q of this.runs) safe(ctx, () => this.run(ctx, q)); this.runs = this.runs.filter(q => !q.done); for (const o of W.moons) safe(ctx, () => TOMB_HIT.wave(ctx, { x: o.x, y: o.y, a: o.a, w: o.half, id: o.id }, false)); return; }
    for (const c of W.tele) safe(ctx, () => this.ring(ctx, c, true));
    for (const e of W.enemies) if (WARN[e.type] && !e.dead) safe(ctx, () => this.foe(ctx, e, true));
    if (W.boss && W.boss.kind === 'king' && W.boss.hp > 0) safe(ctx, () => this.king(ctx, W.boss, true));
  },
  // 衝：far 最遠到哪、gone() 身體衝了多遠、end() 衝完了沒；r 光的頭比腳往前多少
  run(ctx, q) {
    const o = { x: q.x, y: q.y, a: q.a, L: clamp(q.gone() + q.r, 1, q.far), w: q.w, ghost: q.ghost, k: 0, id: q.id };
    if (W.t < q.t || W.t - q.t > 0.6 || W.t - q.t > 0.06 && q.end()) { q.done = 1; TombFx.hit('rush', { x: o.x, y: o.y, a: o.a, L: o.L, w: o.w, ghost: o.ghost }); } else TOMB_HIT.rush(ctx, o, false);
  },
  shadeGone: h => clamp((W.t - h.t) / SHADE_RUN, 0, 1) * Math.max(0, h.len - BOSSES.king.r),   // 影子直衝：身體衝到哪
  // ---------- 站著的：影子、碎掉的碑 ----------
  // 影子現在在哪、什麼姿勢：剛打完的留 TOMB_KEEP 秒，再來是下一下
  now() {
    const b = W.boss, q = W.echo && W.echo.L[0], h = this.shot; if (!b || b.kind !== 'king' || b.hp <= 0 || b.stun > 0) return null;
    if (h && W.t >= h.t && W.t - h.t < (h.mv === 'dash' ? SHADE_RUN + TOMB_KEEP : q ? TOMB_LINK : TOMB_KEEP)) { const d = h.mv === 'dash' ? this.shadeGone(h) : 0; return this.aside(b, { x: h.x + Math.cos(h.a) * d, y: h.y + Math.sin(h.a) * d, a: h.a, act: SHADE_HIT[h.mv][h.n || 0] }); }
    return q ? this.aside(b, { x: q.x, y: q.y, a: q.a, act: q.left <= q.dur ? SHADE_ACT[q.mv][q.n || 0] : 'idle' }) : null;
  },
  aside(b, s) { const v = viewPos(b), k = clamp((SHADE_NEAR[1] - Math.hypot(s.x - v.x, s.y - v.y)) / (SHADE_NEAR[1] - SHADE_NEAR[0]), 0, 1); s.x -= FACE(b.m && b.m.a != null ? b.m.a : b.a) * SHADE_SIDE[0] * k; s.y -= SHADE_SIDE[1] * k; return s; },
  stand(ctx, L, fightOn) {
    this.rubble = this.rubble.filter(r => W.t >= r.t && W.t - r.t < 2.5);
    const s = fightOn && this.now();
    if (s) { if (!this.shade) TombFx.hit('rise', { x: s.x, y: s.y }); this.shade = Object.assign(s, { born: this.shade ? this.shade.born : W.t, seen: W.t }); }
    else if (this.shade && !(W.t >= this.shade.seen && W.t - this.shade.seen < 0.2)) this.shade = null;
    for (const r of this.rubble) L.push([r.y, () => this.stele(ctx, r, 1)]);
    const q = this.shade; if (q) L.push([q.y - 1, () => { ctx.save(); upright(ctx, q.x, q.y); drawTomb(ctx, 'shade', q.x, q.y, { act: q.act, a: q.a, id: 7, k: s ? clamp((W.t - q.born) / 0.25, 0.25, 1) : clamp(1 - (W.t - q.seen) / 0.2, 0.25, 1) }); ctx.restore(); }]);
  },
  stele(ctx, s, broke) { const left = broke ? 1 : s.life - s.t, x = s.x + (left < 1 ? Math.round(Math.sin(W.t * 40)) / CFG.VIEW.worldPx : 0); ctx.save(); upright(ctx, x, s.y); ctx.globalAlpha = left < 1 ? 0.35 + 0.65 * Math.max(0, left) : 1; drawTomb(ctx, 'stele', x, s.y, { broke }); ctx.restore(); },
  // ---------- 打出來 ----------   回傳 true＝這裡畫了，原本的不畫
  on(ev) {
    const { x, y, a } = ev, gen = ev.by === 'general', king = ev.by === 'king';
    if (ev.k === 'eswing') {
      if (!gen && !king) return false;
      const all = ev.arc > 6, last = ev.n === 2; if (gen) this.act(ev.id, all ? 'flail' : last ? 'c3' : 'c1', last || all ? TOMB_KEEP : TOMB_LINK);
      TombFx.hit(last ? 'smash' : 'slash', { x, y, a, r: ev.r + (all ? 0 : 16), arc: ev.arc, dir: ev.n === 1 ? -1 : 1 }); return true;
    }
    if (ev.k === 'eboom') {
      if (ev.look === 'grave' || ev.look === 'head') { if (ev.look === 'head') { const g = W.enemies.find(e => e.type === 'general' && !e.dead); if (g) this.act(g.id, 'toss', TOMB_KEEP); } TombFx.hit('stele', { x, y, r: ev.r }); return true; }
      if (king) { TombFx.hit('chop', { x, y, r: ev.r }); return true; }
      return false;
    }
    if (ev.k === 'lunge') { const ph = W.boss ? W.boss.phase : 1, me = king ? W.boss : W.enemies.find(e => e.id === ev.id); this.runs.push({ x, y, a, far: ev.len, r: king ? BOSSES.king.r : ENEMIES.general.r, w: ev.w / 2, t: W.t, id: ev.id, gone: () => (me ? Math.hypot(viewPos(me).x - x, viewPos(me).y - y) : ev.len), end: () => (king ? !me || !me.m || me.m.st !== 'dash' : !me || me.dead || me.st !== 'lunge'), ghost: king ? () => kingSprite('dash', ph, false, 0) : () => genSprite('lunge', false, 0, false, false) }); }
    if (ev.k === 'gaze') { for (const e of W.enemies) if (e.type === 'skull' && !e.dead && dist(e, ev) < 40) this.act(e.id, 'mad', TOMB_T.gaze); }
    if (ev.k === 'gaze') TombFx.hit('gaze', { x, y, a, L: ev.len, w: ev.w / 2 });
    if (ev.k === 'phase' && W.boss && W.boss.kind === 'king') { this.act(W.boss.id, 'howl', 0.7); EliteFx.hit('howl', { x: W.boss.x, y: W.boss.y }); Fx.shake = Math.max(Fx.shake, 4); }
    if (ev.k === 'echohit') this.echo(ev);
    if (ev.k === 'crush') {
      if (ev.what === 'skull') { this.broke = W.t; TombFx.hit('headpop', { x, y }); } else if (ev.what === 'stone') { this.rubble.push({ x, y, t: W.t }); TombFx.hit('crumble', { x, y }); } else this.crush(ev);
    }
    return true;
  },
  // 影子打的那一下
  echo(ev) {
    const { x, y, a, mv, n } = ev, V = BOSSES.king.moves; this.shot = { x, y, a, mv, n, len: ev.len, t: W.t }; const h = this.shot;
    if (mv === 'slash') TombFx.hit(n === 2 ? 'smash' : 'slash', { x, y, a, r: V.slash.r + 16, arc: V.slash.arc, dir: n === 1 ? -1 : 1, shade: 1 });
    if (mv === 'dash') this.runs.push({ x, y, a, far: ev.len, r: BOSSES.king.r, w: V.dash.wide / 2, t: W.t, id: 7, gone: () => this.shadeGone(h), end: () => W.t - h.t >= SHADE_RUN, ghost: () => shadeSprite('dash', 0, 1) });
    if (mv === 'doom') TombFx.hit('chop', { x, y, r: V.doom.r });
    if (mv === 'graves') for (const [X, Y] of ev.at) TombFx.hit('stele', { x: X, y: Y, r: V.graves.r });
  },
  // ---------- 稿還沒定的先這樣 ----------
  old(ctx, e) {
    this.flat(ctx, warnOf(e));
    if (e.type === 'chained') { const m = e.mate && enemyById(e.mate); if (m && e.id < m.id) { const a = viewPos(e), b = viewPos(m), hot = e.st === 'wind' || e.st === 'act'; this.line(ctx, a, b, hot ? '#ff3c5a' : '#8a8a8a', 14); } }
    if (e.type === 'lamp' && e.st === 'chant') this.line(ctx, viewPos(e), { x: e.tx, y: e.ty }, '#8fdcc8', 16);
    if (e.type === 'spear' && (e.st === 'throw' || e.st === 'back')) { const a = e.st === 'throw' ? e.a : Math.atan2(e.y - e.ty, e.x - e.tx); this.line(ctx, { x: e.tx, y: e.ty }, { x: e.tx - Math.cos(a) * 34, y: e.ty - Math.sin(a) * 34 }, '#e8dcc0', 12); }
  },
  flat(ctx, L) {
    for (const s of L) {
      const k = clamp(1 - s.left / s.dur, 0, 1);
      if (s.k === 'c') tele(ctx, k, s.left, z => { ctx.beginPath(); ctx.arc(s.x, s.y, s.r * z, 0, 7); });
      else if (s.k === 'f') tele(ctx, k, s.left, z => wedge(ctx, s.x, s.y, s.a, s.r * z, s.arc));
      else if (s.k === 'l') { ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.a); tele(ctx, k, s.left, teleRect(ctx, s.len, s.w / 2)); ctx.restore(); }
      else { ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.a); tele(ctx, k, s.left, z => { ctx.beginPath(); ctx.rect(0, -s.half, s.go * z, s.half * 2); }); ctx.restore(); }
    }
  },
  line(ctx, a, b, c, up) { const h = up / CFG.VIEW.tilt; ctx.strokeStyle = INK; for (const w of [6, 3]) { ctx.lineWidth = w / CFG.VIEW.worldPx; ctx.beginPath(); ctx.moveTo(a.x, a.y - h); ctx.lineTo(b.x, b.y - h); ctx.stroke(); ctx.strokeStyle = c; } },
  // 魂火：剩越少越小，踩著的時候一圈往內縮
  souls(ctx) {
    for (const s of W.souls || []) { const T = ENEMIES.lamp; pxRing(ctx, s.x, s.y, T.fireR, 0.7, 'lich', 2, s.id, { k: 'so' + s.id }); efxFlame(ctx, s.x, s.y, 14, 12 + 16 * (1 - s.t / s.life), s.id); if (s.step > 0) pxRing(ctx, s.x, s.y, T.fireR * (1 - s.step / T.stamp) + 4, 1, 'ash', 3, s.id, { k: 'sp' + s.id }); }
  },
  // 矛斷：跟撞碎障礙物一樣重
  crush(ev) {
    const F = RUBBLE.fly, L = FLOOR_LOOK[Run.floor % FLOOR_LOOK.length];
    for (let i = 0; i < F.n; i++) { const a = rand(0, 7), v = rand(F.sp * 0.3, F.sp); Fx.chunks.push({ x: ev.x, y: ev.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, z: 10, vz: F.g * F.up, t: 0, n: 3 + i % 3, color: i % 2 ? L.face : L.rim }); }
    Fx.ring(ev.x, ev.y, 14, 40, 0.35, '#cdbb9c', 5); Fx.shake = Math.max(Fx.shake, 5);
  },
};

// ---------- 畫一隻（render.js 的 drawEnemy、drawBoss 先查這張表） ----------
const TOMB_DRAW = {
  king(ctx, b) {
    const v = viewPos(b), m = b.m, a = m && m.a != null ? m.a : b.a, face = FACE(a), fl = b.flash > 0, F = Feel.bossPose(b), P = CFG.VIEW.worldPx, wk = TombView.step(b.id, v);
    const act = F.down ? 'daze' : (m && KING_ACT[m.id] && KING_ACT[m.id](m)) || TombView.pose(b.id) || (wk != null ? 'walk' : 'idle'), D = KING_POSE[act], up = act === 'leap' ? Math.sin(clamp(m.t / BOSSES.king.moves.doom.air, 0, 1) * Math.PI) * 70 : 0;
    TombView.put(ctx, 'king', kingSprite(act, clamp(b.phase || 1, 1, 3), fl, kingFr(W.t + b.id * 0.3), act === 'walk' ? wk : undefined), v, face, up, BossDaze.sway(b));
    const hx = (D.x || 0) + (D.h ? D.h[0] : 0) + 3, hy = (D.y || 0) + (D.h ? D.h[1] : 0) - 73; GapFx.head.set(b.id, [v.x + face * hx / P, v.y - up + (hy - 16) / P]);
    if (m && panting(b) >= 0) { ctx.save(); ctx.translate(v.x, v.y); ctx.scale(face, 1); GapFx.puff(ctx, panting(b), (hx + 9) / P, (hy + 6) / P, 2); ctx.restore(); }
  },
  general(ctx, e) {
    const v0 = viewPos(e), v = e.held && !e.held.pin ? { x: v0.x, y: v0.y - e.r * 0.6 } : v0, T = ENEMIES.general, face = FACE(e.a), P = CFG.VIEW.worldPx, F = Feel.pose(e), stun = e.stun > 0 || e.frozen > 0, wk = stun ? null : TombView.step(e.id, v), fl = e.flash > 0, fr = kingFr(W.t + e.id * 0.3);
    const act = (e.stun > 0 ? 'daze' : '') || TombView.pose(e.id) || { cut: e.n === 2 ? 'w3' : 'w1', toss: e.t < T.tossT * TOSS_AT ? 'wind' : 'toss', blind: 'grope', flail: 'reel', thrust: 'aim', lunge: 'lunge', roar: 'howl' }[e.st] || (wk != null ? 'walk' : 'idle');
    const out = W.enemies.some(o => o.type === 'skull' && !o.dead), held = !e.rage && !out && act !== 'toss'; if (e.spawnT > 0) ctx.globalAlpha = (1 - e.spawnT / 0.8) * 0.6;
    const spr = genSprite(act, fl, fr, e.rage ? 1 : 0, held, act === 'walk' || act === 'grope' && wk != null ? wk : undefined); Feel.saw(e, v, spr, face);
    TombView.put(ctx, 'gen', spr, v, face, 0, [F.up * face, F.mid * face], F.sink);
    if (panting(e) >= 0) { ctx.save(); ctx.translate(v.x, v.y); ctx.scale(face, 1); GapFx.puff(ctx, panting(e), 8 / P, -52 / P, 1.4); ctx.restore(); }
    if (held && e.stun > 0 && W.t - TombView.broke > T.headStun + 0.2) drawTomb(ctx, 'ghead', v.x - face * 26 / P, v.y + 3, { a: e.a, id: e.id, fl });   // 頭還在卻暈倒：頭放在旁邊（daze 那張手上沒有頭）
    if (e.rage) { const mad = e.gt != null; drawTomb(ctx, 'ghead', v.x + T.floatX, v.y, { a: mad ? e.ga : e.a, id: e.id, fl, mad: 1, up: 24 + Math.sin(W.t * 3) * 2 }); }
    ctx.globalAlpha = 1;
  },
  skull(ctx, e) { const F = Feel.pose(e), face = FACE(e.a), spr = genHeadSprite(e.flash > 0, e.st === 'gaze' || TombView.pose(e.id) === 'mad', kingFr(W.t + e.id * 0.3)); Feel.saw(e, viewPos(e), spr, face); TombView.put(ctx, 'ghead', spr, viewPos(e), face, 0, [F.up * face, F.mid * face]); },
};
