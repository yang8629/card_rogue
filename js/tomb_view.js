// DECKSTRIKE · tomb_view.js：第 3 層的怪和墓王：看規則現在在做什麼，決定用哪個姿勢、哪種預兆、哪種打出來
//   姿勢和圖在 tomb_art.js、tomb_mob.js，特效在 tomb_fx.js、tomb_mob_fx.js；這裡只接線
'use strict';
// 被打的碎屑顏色、被打中的高度：[照哪一隻的設定, 亮色, 暗色]
const TOMB_LOOK = { chained: ['bones', MOB_C.corpse, MOB_C.cage], lamp: ['bell', MOB_C.robe, MOB_C.brass], spear: ['bones', MOB_C.clay, MOB_C.clayLo], pike: ['egg', MOB_C.wood, '#9a9ca2'], casket: ['horn', MOB_C.slab, '#474a54'], general: ['butcher', TOMB_C.bronze, TOMB_C.cloth], skull: ['egg', TOMB_C.bone, TOMB_C.hair] };
for (const k in TOMB_LOOK) { const [b, body, dark] = TOMB_LOOK[k]; MON_LOOK[k] = Object.assign({}, MON_LOOK[b], { body, dark }); }
// 站著那張（外形、大小：pixel_fx.js、frames.mjs 用）
const TOMB_STAND = { general: () => genSprite('idle', false, 0, false, true), skull: () => genHeadSprite(false, false, 0), chained: () => haulSprite('idle', false, 0, false), lamp: () => lampSprite('idle', false, 0), spear: () => javSprite('idle', false, 0, false), pike: () => spearStuck(false), casket: () => mawSprite('idle', false, 0, false) };
const TOMB_BAR = { general: TOMB_TOP.gen, skull: TOMB_TOP.ghead, chained: TOMB_TOP.haul, lamp: TOMB_TOP.lamp, spear: TOMB_TOP.jav, casket: TOMB_TOP.maw };   // 血條離腳底多高
const TOMB_KEEP = 0.3, TOMB_LINK = 0.2;   // 打出來那一下的姿勢留幾秒；後面還有下一下的留短一點
const SHADE_RUN = 0.2, SHADE_SIDE = [34, 10], SHADE_NEAR = [30, 50];   // 影子衝過去幾秒；跟王疊在一起時往王背後、往上移多少（離王多近全移、多遠不移；只移畫面）
const MAW_UP = 90;   // 活棺跳多高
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
  acts: new Map(), walks: new Map(), shade: null, shot: null, rubble: [], runs: [], hauled: new Map(), stuck: new Map(), broke: -9,   // stuck：矛插在哪（飛回來的時候從那裡拉光）； runs：正在衝的那一條光（每幀照衝了多遠畫，衝到了交給 TombFx 散掉）
  reset() { this.acts.clear(); this.walks.clear(); this.shade = this.shot = null; this.rubble = []; this.runs = []; this.hauled.clear(); this.stuck.clear(); this.broke = -9; },
  act(id, pose, dur) { this.acts.set(id, { pose, t: W.t, dur }); },
  pose(id) { const q = this.acts.get(id); return q && W.t >= q.t && W.t - q.t < q.dur ? q.pose : ''; },
  // 走路第幾步：照畫面上走了多遠；停下來 0.12 秒就站好
  step(id, v, f = tombWk) { let q = this.walks.get(id); if (!q) this.walks.set(id, q = { x: v.x, y: v.y, d: 0, at: -9 }); const s = Math.hypot(v.x - q.x, v.y - q.y); if (s > 0.15) { if (s < 40) { q.d += s; q.at = W.t; } q.x = v.x; q.y = v.y; } return W.t - q.at < 0.12 ? f(q.d) : null; },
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
    if (!(e.spawnT > 0)) this.mob[e.type](ctx, e, ENEMIES[e.type], viewPos(e), top, warnOf(e)[0]);
  },
  // 小怪、活棺：各自的預兆（s＝規則現在的形狀，沒有就是沒在出招）
  mob: {
    // 平常一條鏈子；變紅；掃的時候 runs 畫
    chained(ctx, e, T, v, top, s) {
      const m = e.mate && enemyById(e.mate); if (!m || m.dead || e.id > m.id || m.spawnT > 0 || TombView.runs.some(q => q.from === e.id) || W.t - TombView.hauled.get(e.id) < TOMB_T.haul * 0.6) return; const u = viewPos(m), o = { ax: v.x, ay: v.y, bx: u.x, by: u.y, id: e.id };
      if (s && e.st === 'wind') TombFx.tele(ctx, 'haul', Object.assign(o, { a: e.a, L: T.drag, k: clamp(1 - s.left / s.dur, 0, 1), left: s.left }), top); else TombFx.tele(ctx, 'chain', o, top);
    },
    lamp(ctx, e, T, v, top) {
      if (e.st !== 'chant' || e.stun > 0) return; const [gx, gy] = lampAt('cast', kingFr(W.t + e.id * 0.3)), P = CFG.VIEW.worldPx;
      TombFx.tele(ctx, 'tether', { x: e.tx, y: e.ty, id: e.id, lx: v.x + FACE(e.tx - v.x < 0 ? Math.PI : 0) * gx / P, ly: v.y, lz: -gy / P }, top);
    },
    spear(ctx, e, T, v, top, s) {
      if (e.st === 'empty') TombView.stuck.set(e.id, { x: e.tx, y: e.ty });
      if (e.st === 'throw' || e.st === 'back') {   // 矛在飛
        const back = e.st === 'back', o = back ? TombView.stuck.get(e.id) || { x: e.tx, y: e.ty } : v; if (!e.tx) return;
        return TOMB_HIT.spear(ctx, { x: o.x, y: o.y, a: back ? Math.atan2(v.y - o.y, v.x - o.x) : e.a, at: Math.hypot(e.tx - o.x, e.ty - o.y), back, id: e.id }, top);
      }
      if (s) TombView.sign(ctx, s, e.id * 10, top);
    },
    casket(ctx, e, T, v, top, s) {
      if (!s) return; const o = { x: v.x, y: v.y, r: s.r, a: s.a || 0, k: clamp(1 - s.left / s.dur, 0, 1), left: s.left, id: e.id };
      if (e.st === 'open') TombFx.tele(ctx, 'circle', o, top);   // 開蓋還沒開始吸：只有紅圈
      else if (e.st === 'suck') TombFx.tele(ctx, 'suck', Object.assign(o, { R: T.suckR }), top);
      else if (e.st === 'up' || e.st === 'hang') TombFx.tele(ctx, 'press', o, top);
      else if (e.st === 'aim') TombFx.tele(ctx, 'lane', Object.assign(o, { L: T.rollLen, w: T.rollW / 2 }), top);
    },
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
    if (!top) {
      for (const e of W.enemies) if (!e.dead) { const T = ENEMIES[e.type]; if (e.type === 'casket') this.spot(e, 'roll', 'roll', T.rollSpeed, T.rollLen, 0, T.rollW / 2); if (e.type === 'chained' && e.mate && e.id < e.mate) { const m = enemyById(e.mate); if (m) this.spot(e, 'haul', 'act', T.drag / T.dragT, T.drag, 0, 0, m); } }
      for (const q of this.runs) safe(ctx, () => this.run(ctx, q)); this.runs = this.runs.filter(q => !q.done); for (const o of W.moons) safe(ctx, () => TOMB_HIT.wave(ctx, { x: o.x, y: o.y, a: o.a, w: o.half, id: o.id }, false)); return; }
    this.souls(ctx, true); for (const q of this.runs) if (q.top) safe(ctx, () => TOMB_HIT.roll(ctx, q.top, true));
    for (const c of W.tele) safe(ctx, () => this.ring(ctx, c, true));
    for (const e of W.enemies) if ((WARN[e.type] || e.type === 'lamp') && !e.dead) safe(ctx, () => this.foe(ctx, e, true));
    if (W.boss && W.boss.kind === 'king' && W.boss.hp > 0) safe(ctx, () => this.king(ctx, W.boss, true));
  },
  // 衝：far 最遠到哪、gone() 身體衝了多遠、end() 衝完了沒；r 光的頭比腳往前多少
  run(ctx, q) {
    const kind = q.kind || 'rush', o = Object.assign({ x: q.x, y: q.y, a: q.a, L: clamp(q.gone() + q.r, 1, q.far), w: q.w, ghost: q.ghost, k: 0, id: q.id }, q.ends);
    if (W.t < q.t || W.t - q.t > 1.5 || W.t - q.t > 0.06 && q.end()) { q.done = 1; delete o.id; if (kind === 'haul') { const e = enemyById(q.from); if (e) o.L = clamp(Math.hypot(e.x - q.x, e.y - q.y), 1, q.far); this.hauled.set(q.from, W.t); } TombFx.hit(kind, o); } else { TOMB_HIT[kind](ctx, o, false); if (kind === 'roll') q.top = o; }
  },
  // 活棺滾、鏈子掃：規則沒有「開始」的事件，看到牠在滾、在掃就記一條
  spot(e, kind, st, sp, far, r, w, m) {
    if (e.st !== st || this.runs.some(q => q.from === e.id)) return; const v = viewPos(e), c = Math.cos(e.a), s = Math.sin(e.a), d = e.t * sp, x = v.x - c * d, y = v.y - s * d, u = m && viewPos(m);
    this.runs.push({ kind, from: e.id, x, y, a: e.a, far, r, w, t: W.t, id: e.id, ends: m && { ax: x, ay: y, bx: u.x - c * d, by: u.y - s * d }, gone: () => { const p = viewPos(e); return Math.hypot(p.x - x, p.y - y); }, end: () => e.dead || !W.enemies.some(o => o.id === e.id && o.st === st) });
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
    for (const r of this.rubble) L.push([r.y, () => (r.spear ? this.half(ctx, r) : this.stele(ctx, r, 1))]);
    const q = this.shade; if (q) L.push([q.y - 1, () => { ctx.save(); upright(ctx, q.x, q.y); drawTomb(ctx, 'shade', q.x, q.y, { act: q.act, a: q.a, id: 7, k: s ? clamp((W.t - q.born) / 0.25, 0.25, 1) : clamp(1 - (W.t - q.seen) / 0.2, 0.25, 1) }); ctx.restore(); }]);
  },
  half(ctx, r) { const o = { x: r.x, y: r.y, flip: r.flip, snap: 1 }; TombFx.tele(ctx, 'stuck', o, false); TombFx.tele(ctx, 'stuck', o, true); },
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
      if (ev.by === 'casket') { const e = EliteFx.near(ev, ['casket']); if (e) this.act(e.id, 'land', TOMB_KEEP); TombFx.hit('press', { x, y, r: ev.r }); return true; }
      return false;
    }
    if (ev.k === 'bite') { this.act(ev.id, 'bite', TOMB_KEEP); TombFx.hit('bite', { x, y, r: ev.r }); }
    if (ev.k === 'soulout') TombFx.hit('snuff', { x, y }); if (ev.k === 'raise') TombFx.hit('raise', { x, y }); if (ev.k === 'pour') TombFx.hit('pour', { x, y });
    if (ev.k === 'lunge') { const ph = W.boss ? W.boss.phase : 1, me = king ? W.boss : W.enemies.find(e => e.id === ev.id); this.runs.push({ x, y, a, far: ev.len, r: king ? BOSSES.king.r : ENEMIES.general.r, w: ev.w / 2, t: W.t, id: ev.id, gone: () => (me ? Math.hypot(viewPos(me).x - x, viewPos(me).y - y) : ev.len), end: () => (king ? !me || !me.m || me.m.st !== 'dash' : !me || me.dead || me.st !== 'lunge'), ghost: king ? () => kingSprite('dash', ph, false, 0) : () => genSprite('lunge', false, 0, false, false) }); }
    if (ev.k === 'gaze') { for (const e of W.enemies) if (e.type === 'skull' && !e.dead && dist(e, ev) < 40) this.act(e.id, 'mad', TOMB_T.gaze); }
    if (ev.k === 'gaze') TombFx.hit('gaze', { x, y, a, L: ev.len, w: ev.w / 2 });
    if (ev.k === 'phase' && W.boss && W.boss.kind === 'king') { this.act(W.boss.id, 'howl', 0.7); EliteFx.hit('howl', { x: W.boss.x, y: W.boss.y }); Fx.shake = Math.max(Fx.shake, 4); }
    if (ev.k === 'echohit') this.echo(ev);
    if (ev.k === 'crush') {
      if (ev.what === 'skull') { this.broke = W.t; TombFx.hit('headpop', { x, y }); } else if (ev.what === 'stone') { this.rubble.push({ x, y, t: W.t }); TombFx.hit('crumble', { x, y }); } else { this.rubble.push({ x, y, t: W.t, spear: 1, flip: ev.flip }); TombFx.hit('snap', { x, y }); }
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
  // 魂火：剩幾成、被唸幾成、被踩熄幾成
  souls(ctx, top) {
    const T = ENEMIES.lamp; for (const s of W.souls || []) { const c = W.enemies.find(e => e.type === 'lamp' && !e.dead && e.st === 'chant' && Math.hypot(e.tx - s.x, e.ty - s.y) < 3); safe(ctx, () => TombFx.tele(ctx, 'soul', { x: s.x, y: s.y, id: s.id, life: clamp(1 - s.t / s.life, 0, 1), k: c ? clamp(c.t / T.chant, 0, 1) : 0, out: clamp((s.step || 0) / T.stamp, 0, 1) }, !!top)); }
  },
  // 活棺跳起來離地多高（世界單位）：蹲一下、升上去、最後 0.12 秒砸下來
  lift(e) { if (e.type !== 'casket' || !aloft(e)) return 0; const T = ENEMIES.casket; return MAW_UP * (e.st === 'up' ? clamp((e.t - 0.12) / 0.4, 0, 1) ** 0.6 : clamp((T.hangT - e.t) / 0.12, 0, 1)); },
};

// ---------- 畫一隻（render.js 的 drawEnemy、drawBoss 先查這張表） ----------
// 小怪、活棺：沒給 wk 就是站著；o 是 TOMB_ART 要的
function tombMob(ctx, e, type, act, o = {}, puff) {
  const v0 = viewPos(e), v = e.held && !e.held.pin ? { x: v0.x, y: v0.y - e.r * 0.6 } : v0, a = o.a != null ? o.a : e.a, face = FACE(a), P = CFG.VIEW.worldPx, F = Feel.pose(e), daze = e.stun > 0; if (e.spawnT > 0) ctx.globalAlpha = (1 - e.spawnT / 0.8) * 0.6;
  let wk = o.wk; if (!act || wk === true) { const d = daze || e.frozen > 0 ? null : TombView.step(e.id, v, mobWk); wk = d == null ? undefined : d; act = act || (wk != null ? 'walk' : 'idle'); }
  const up = o.up || 0, q = Object.assign({}, o, { act: daze ? 'daze' : act, a, fl: (e.flash > 0 || UltFx.white(e)), wk: daze ? undefined : wk }), spr = TOMB_ART[type](q, kingFr(W.t + e.id * 0.3)); Feel.saw(e, { x: v.x, y: v.y - up }, spr, face);
  TombView.put(ctx, type, spr, v, face, up, [F.up * face, F.mid * face], F.sink);
  if (puff && panting(e) >= 0) { ctx.save(); ctx.translate(v.x, v.y); ctx.scale(face, 1); GapFx.puff(ctx, panting(e), puff[0] / P, puff[1] / P, 1.4); ctx.restore(); }
  ctx.globalAlpha = 1;
}
const TOMB_DRAW = {
  chained(ctx, e) { const pull = e.st === 'act' || e.st === 'rec' && e.t < TOMB_KEEP; tombMob(ctx, e, 'haul', e.mad ? 'rage' : e.st === 'wind' ? 'grip' : pull ? 'pull' : '', { rage: e.mad ? 1 : 0, wk: e.mad ? true : undefined }); },
  lamp(ctx, e) { const c = e.st === 'chant'; tombMob(ctx, e, 'lamp', c ? 'cast' : '', { a: c ? (e.tx < e.x ? Math.PI : 0) : e.a }); },
  spear(ctx, e) {
    const T = ENEMIES.spear, out = e.st === 'throw' || e.st === 'empty' || e.st === 'back', call = e.st === 'back' || e.st === 'empty' && e.t >= T.stuck - T.backWarn;
    tombMob(ctx, e, 'jav', e.st === 'wind' ? 'aim' : e.st === 'throw' && e.t < TOMB_KEEP ? 'toss' : call ? 'call' : '', { bare: out || e.bare ? 1 : 0 });
  },
  pike(ctx, e) { const v = viewPos(e), o = W.enemies.find(q => q.type === 'spear' && !q.dead && q.st === 'empty' && Math.hypot(q.tx - e.x, q.ty - e.y) < 3), K = ENEMIES.spear, sh = o && o.t >= K.stuck - K.backWarn; pxShadow(ctx, v.x + 2, v.y, 9, 5, 0.4); ctx.save(); ctx.translate(v.x + (sh ? Math.sin(W.t * 70) * 1.6 : 0), v.y); ctx.scale(FACE(e.a), 1); blit(ctx, spearStuck(false), 0, 0); ctx.restore(); },
  casket(ctx, e) {
    const T = ENEMIES.casket, up = TombView.lift(e), act = { open: 'open', suck: 'suck', up: e.t < 0.12 ? 'crouch' : 'air', hang: 'air', aim: 'brace', roll: 'roll', pour: 'pour', roar: 'howl' }[e.st] || TombView.pose(e.id);
    tombMob(ctx, e, 'maw', act, { rage: e.rage ? 1 : 0, up, roll: e.st === 'roll' ? e.t * T.rollSpeed : 0 }, [28, -48]);
  },
  king(ctx, b) {
    const v = viewPos(b), m = b.m, a = m && m.a != null ? m.a : b.a, face = FACE(a), fl = (b.flash > 0 || UltFx.white(b)), F = Feel.bossPose(b), P = CFG.VIEW.worldPx, wk = TombView.step(b.id, v);
    const act = F.down ? 'daze' : (m && KING_ACT[m.id] && KING_ACT[m.id](m)) || TombView.pose(b.id) || (wk != null ? 'walk' : 'idle'), D = KING_POSE[act], up = act === 'leap' ? Math.sin(clamp(m.t / BOSSES.king.moves.doom.air, 0, 1) * Math.PI) * 70 : 0;
    TombView.put(ctx, 'king', kingSprite(act, clamp(b.phase || 1, 1, 3), fl, kingFr(W.t + b.id * 0.3), act === 'walk' ? wk : undefined), v, face, up, BossDaze.sway(b));
    const hx = (D.x || 0) + (D.h ? D.h[0] : 0) + 3, hy = (D.y || 0) + (D.h ? D.h[1] : 0) - 73; GapFx.head.set(b.id, [v.x + face * hx / P, v.y - up + (hy - 16) / P]);
    if (m && panting(b) >= 0) { ctx.save(); ctx.translate(v.x, v.y); ctx.scale(face, 1); GapFx.puff(ctx, panting(b), (hx + 9) / P, (hy + 6) / P, 2); ctx.restore(); }
  },
  general(ctx, e) {
    const v0 = viewPos(e), v = e.held && !e.held.pin ? { x: v0.x, y: v0.y - e.r * 0.6 } : v0, T = ENEMIES.general, face = FACE(e.a), P = CFG.VIEW.worldPx, F = Feel.pose(e), stun = e.stun > 0 || e.frozen > 0, wk = stun ? null : TombView.step(e.id, v), fl = (e.flash > 0 || UltFx.white(e)), fr = kingFr(W.t + e.id * 0.3);
    const act = (e.stun > 0 ? 'daze' : '') || TombView.pose(e.id) || { cut: e.n === 2 ? 'w3' : 'w1', toss: e.t < T.tossT * TOSS_AT ? 'wind' : 'toss', blind: 'grope', flail: 'reel', thrust: 'aim', lunge: 'lunge', roar: 'howl' }[e.st] || (wk != null ? 'walk' : 'idle');
    const out = W.enemies.some(o => o.type === 'skull' && !o.dead), held = !e.rage && !out && act !== 'toss'; if (e.spawnT > 0) ctx.globalAlpha = (1 - e.spawnT / 0.8) * 0.6;
    const spr = genSprite(act, fl, fr, e.rage ? 1 : 0, held, act === 'walk' || act === 'grope' && wk != null ? wk : undefined); Feel.saw(e, v, spr, face);
    TombView.put(ctx, 'gen', spr, v, face, 0, [F.up * face, F.mid * face], F.sink);
    if (panting(e) >= 0) { ctx.save(); ctx.translate(v.x, v.y); ctx.scale(face, 1); GapFx.puff(ctx, panting(e), 8 / P, -52 / P, 1.4); ctx.restore(); }
    if (held && e.stun > 0 && W.t - TombView.broke > T.headStun + 0.2) drawTomb(ctx, 'ghead', v.x - face * 26 / P, v.y + 3, { a: e.a, id: e.id, fl });   // 頭還在卻暈倒：頭放在旁邊（daze 那張手上沒有頭）
    if (e.rage) { const mad = e.gt != null; drawTomb(ctx, 'ghead', v.x + T.floatX, v.y, { a: mad ? e.ga : e.a, id: e.id, fl, mad: 1, up: 24 + Math.sin(W.t * 3) * 2 }); }
    ctx.globalAlpha = 1;
  },
  skull(ctx, e) { const F = Feel.pose(e), face = FACE(e.a), spr = genHeadSprite((e.flash > 0 || UltFx.white(e)), e.st === 'gaze' || TombView.pose(e.id) === 'mad', kingFr(W.t + e.id * 0.3)); Feel.saw(e, viewPos(e), spr, face); TombView.put(ctx, 'ghead', spr, viewPos(e), face, 0, [F.up * face, F.mid * face]); },
};
