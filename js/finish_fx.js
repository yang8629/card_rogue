// DECKSTRIKE · finish_fx.js：收尾、連放、葬劍士兩張新牌的動作和打擊感（畫面規範「各角色的收尾招牌」「收尾的打擊感」「同一招連放（AA）」「新牌的打擊感」）
//   只是畫面：停頓、擊退在 finish.js（FIN_FEEL）；自己打中的反應 FinFx.hit（main.js 的 onLocalHit）；落地的那一下 FIN_LAND（每台電腦照出招動畫的時間自己放）；形狀 FIN_DRAW
'use strict';

const BONE = '#f3e6cc';
// 打中一隻時跳的狀態字（自己打的才跳）：[字, 顏色]
const FIN_WORD = {
  great: { Y: () => ['易', STATUS_C.vuln] },
  alch: { R: d => (d.poison ? [`毒 +${d.poison}`, STATUS_C.poison] : null) },
  gunner: { Y: d => [`冰 +${CFG.FINISH.kit.chill}`, STATUS_C.chill] },
  medic: { Y: () => ['弱', STATUS_C.weak] },
};
// 落地那一刻：v 落在哪（砸、掃＝打的地方；衝＝人現在的位置）、o 給 pixelfx 的 { mate }、G 一格
const FIN_LAND = {
  great: { R: (v, d, o) => FinFx.quake(v, d.range, o), B: (v, d, o) => { FinFx.quake(v, d.range, o); } },
  alch: {
    R: (v, d, o) => { PFX.add('die', v.x, v.y, Object.assign({ pal: 'poison' }, o)); FinFx.drops(v, 9, [STATUS_C.poison, '#4a9a2a']); },
    B: (v, d, o, an) => PFX.add('die', an.sx ?? v.x, an.sy ?? v.y, Object.assign({ pal: 'poison' }, o)),   // 瓶子炸開
    Y: (v, d, o) => { PFX.add('die', v.x, v.y, Object.assign({ pal: 'poison' }, o)); if (!o.mate) FinFx.word(v, '毒 ½', STATUS_C.poison); },
  },
  gunner: { Y: (v, d, o) => PFX.add('shatter', v.x, v.y, o) },
  guard: { R: v => FinFx.drops(v, 5, [STATUS_C.armor || '#ece1d8', '#b8b4ac']) },
  medic: { R: (v, d, o) => FinFx.quake(v, d.range, o), Y: (v, d, o) => FinFx.quake(v, d.range, Object.assign({ pal: 'vuln' }, o)) },
  digger: { R: (v, d, o) => FinFx.quake(v, d.range, o), B: (v, d, o) => { PFX.add('blunt', v.x, v.y, Object.assign({ height: 4 }, o)); FinFx.drops(v, 6, BLUNT.shovel.bits); } },
};

const FinFx = {
  kick: null, stars: [], glows: [], hold: null, carry: new Map(), flat: new Map(), t: 0,
  reset() { this.kick = null; this.stars = []; this.glows = []; this.hold = null; this.carry.clear(); this.flat.clear(); },
  // ---------- 畫面怎麼震 ----------
  //   往一個方向：先往那邊、彈回來兩下，0.15 秒收掉
  jolt(n, to, a) {
    if (!n) return;
    if (to === 'a' && n <= 3) { Feel.shove(a, n); return; }
    if (!to) { Fx.shake = Math.max(Fx.shake, n); return; }
    const D = { d: [0, 1], u: [0, -1], a: [Math.cos(a), Math.sin(a)] }[to]; this.kick = { x: D[0] * n, y: D[1] * n, t: 0 };
  },
  kickAt() { const K = this.kick; if (!K) return { x: 0, y: 0 }; const u = K.t / 0.15, s = (1 - u) * Math.cos(u * Math.PI * 3); return { x: K.x * s, y: K.y * s }; },
  word(v, t, c) { Fx.num({ x: v.x, y: v.y - 50, v: t, c, life: 0.8 }); },
  drops(v, n, cols) { for (let i = 0; i < n; i++) { const a = i / n * 6.28 + 0.4; Fx.chunks.push({ x: v.x, y: v.y, vx: Math.cos(a) * 110, vy: Math.sin(a) * 80, z: 8, vz: RUBBLE.fly.g * 0.18, t: 0, n: 2 + i % 2, color: cols[i % cols.length] }); } },
  // 裂地：碎石火花用 pixelfx，光另外畫（pixelfx 的光會被畫布切成直邊）
  quake(v, r, o) { PFX.add('quake', v.x, v.y, Object.assign({ reach: r * CFG.VIEW.worldPx, light: 0 }, o)); this.glows.push({ x: v.x, y: v.y, r: Math.max(60, r * 1.3), t: 0 }); },
  drawGlows(ctx) { for (const g of this.glows) { glow(ctx, g.x, g.y, '#ff9a4d', g.r, 0.18 * (1 - g.t / 0.35)); } ctx.globalAlpha = 1; },
  star(e, life) { this.stars = this.stars.filter(s => s.id !== e.id); this.stars.push({ id: e.id, t: 0, life }); },

  // ---------- 自己打中 ----------
  //   回傳 true＝這裡處理完了（一般的火花、推鏡頭不用再做）
  hit(p, ids, act, blocked) {
    const d = act.def, ch = cardOwner(p), es = midFirst(ids.map(enemyById).filter(Boolean), viewPos);
    if (!d.fin && !d.aa && !d.twin && !d.art) return false;
    const an = Fx.anims.filter(x => x.s === p.slot && !x.part).pop(), T = d.rush ? d.dur : d.hitAt || 0; if (an && !act.pass && !act.wall && an.t < T && T - an.t < 0.05) an.t = T;   // 停頓會把動畫也停住：先走到打中那一刻，特效才跟傷害同一格
    const F = d.fin ? finFeel(ch, d.fin) : null, K = bluntOf(p, d.shot ? d : Object.assign({}, d, { shape: 'fan' })), blockedBy = e => !d.ignoreShield && shieldBlocks(e, p);
    if (act.wall) { this.wall(p, es, act.a, F); return true; }
    const seen = act.cut || [], end = d.fin === 'B' && act.cut && !act.pass ? ids[ids.length - 1] : null, lean = F ? F.lean : d.twin ? -1 : d.aa === 2 || d.art === 'leap' ? 2 : 1;
    for (const e of es) {
      const hv = lean === 2 || e.id === end; if (seen.includes(e.id) && !act.pass && e.id !== end) continue;   // 衝的最後一隻（最遠的）：路上砍過了，衝完再重擊一下
      const v = viewPos(e), a = d.fin === 'B' ? act.a : angTo(p, v);
      if (blockedBy(e)) { Fx.hitSpark(v, act.a, false, true, e, K); continue; }
      if (lean) Feel.hit(e, a, hv ? 1 : lean < 0 ? -1 : 0);
      this.sparkOn(e, v, a, d, ch, K, hv);
      const w = d.fin && FIN_WORD[ch] && FIN_WORD[ch][d.fin], W1 = w && w(d); if (W1) this.word(v, ...W1);
      if (d.aa === 2 || (d.fin === 'B' && d.leap)) this.star(e, 0.3);
    }
    if (act.pass || blocked) return true;
    if (F) this.jolt(F.fullShake && /~4/.test(p.act ? p.act.key : '') ? F.fullShake : byLen(F.shake, d.len), F.to, act.a);
    else if (d.aa === 2) this.jolt(6); else if (d.art === 'leap') this.jolt(5, 'd'); else if (d.art === 'turn') this.jolt(4); else if (!d.twin) { Feel.nudge(act.a, d); if (d.heavy) this.jolt(3); }
    return true;
  },
  sparkOn(e, v, a, d, ch, K, heavy) {
    PFX.hitAt.set(e.id, PFX.t); const h = PFX.heightOf(e);
    if (d.fin === 'R' && ch === 'alch') return;   // 大毒瓶：落地那團就是
    if (K) { PFX.spark(v, a, h, K, heavy); return; }
    const vial = d.fin === 'B' && ch === 'alch';   // 瓶子炸開：不用 crit，大斜光會蓋掉收攏的圈
    if (heavy && !vial) PFX.add('crit', v.x, v.y, { height: h }); else PFX.add('hit', v.x, v.y, { aim: viewAng(a), height: h, pal: vial ? 'poison' : PIC_PAL[d.pic] });
    if (d.pic === 'bolt') Fx.flares.push({ x: v.x, y: v.y, h, t: 0 });
    if (d.fin === 'R' && ch === 'blade') PFX.add('zap', v.x, v.y);
    if (d.fin === 'B' && ch === 'medic') PFX.add('vuln', v.x, v.y, { on: 'e' + e.id, actor: PFX.actorOf(e), pal: 'hit' });
  },
  // 頂著怪撞到牆：碎石、星星、暈 1 秒
  wall(p, es, a, F) {
    const v = { x: p.x + Math.cos(a) * p.r * 2, y: p.y + Math.sin(a) * p.r * 2 };
    this.quake(v, 50); this.drops(v, 6, ['#9a8c78', '#6e6052']); this.jolt(F.wallShake, 'a', a);
    for (const e of es) { Feel.hit(e, a, 1); this.star(e, 1); }
    if (es[0]) { const q = viewPos(es[0]); Fx.num({ x: q.x, y: q.y - 62 + 12 / CFG.VIEW.worldPx / CFG.VIEW.tilt, v: '暈 1 秒', c: '#ffd84d', life: 0.9, up: NUM_ANIM.riseBig }); }   // 跟「撞牆！」一起飛，在它下面 12 格
  },
  add(ev) {
    const me = ev.s === Net.mySlot, p = playerBySlot(ev.s);
    if (ev.k === 'finparry') { PFX.add('crit', ev.x, ev.y, { pal: 'blunt', height: 22, mate: !me }); if (me) this.jolt(finFeel('guard', 'Y').parryShake); }
    if (ev.k === 'finfull' && me) this.jolt(2);
    if (ev.k === 'finarm' && me) this.word(ev, `甲 −${ev.n}`, STATUS_C.armor || '#ece1d8');
    if (ev.k === 'finbreak' && ev.why === '被打斷' && p) this.drops(p, 6, ['#6e6052']);
  },

  // ---------- 每一幀 ----------
  update(dt) {
    this.t += dt;
    if (this.kick && (this.kick.t += dt) > 0.15) this.kick = null;
    for (const s of this.stars) s.t += dt; this.stars = this.stars.filter(s => s.t < s.life);
    for (const g of this.glows) g.t += dt; this.glows = this.glows.filter(g => g.t < 0.35);
    for (const [k, v] of this.flat) if (v < this.t) this.flat.delete(k);
    this.carry.clear();
    for (const an of Fx.anims) this.step(an);
    // 集氣：手上一團火光，跟著人走，放開就收
    const on = W.players.find(p => { const pr = !p.gone && !p.down && prepOf(p, p.slot === Net.mySlot); return pr && pr.fin && pr.m === 'hold'; });
    if (on) { const v = this.at(on); if (!this.hold) this.hold = PFX.add('grip', v.x, v.y, { mate: on.slot !== Net.mySlot }); if (this.hold) { const l = Math.cos(on.aim) < 0; this.hold.fx.options.flip = l; Object.assign(this.hold, { hx: 24, x: v.x, y: v.y }); } } else if (this.hold) { this.hold.off = 1; this.hold.fx.stop(); this.hold = null; }
  },
  at: p => (p.slot !== Net.mySlot && R.ease.get('p' + p.slot)) || p,
  // 出招動畫走到打中那一刻：放落地的特效（只放一次）
  step(an) {
    const p = playerBySlot(an.s); if (!p || an.part && !/^f/.test(an.key)) return;
    const d = moveDef(p, an.key); if (!d || (!d.fin && !d.art)) return;
    const o = { mate: an.s !== Net.mySlot }, ch = cardOwner(p), T = d.rush ? d.dur : d.hitAt || 0;
    if (d.fin === 'R' && ch === 'digger' && !/\.[pq]/.test(an.key) && an.t < T) this.lift(p, an, d, T);
    if (an.t >= T && !an.land) {
      an.land = 1; const v = d.rush ? { x: this.at(p).x, y: this.at(p).y } : d.reach ? shapeCenter(an, d, an.a) : an;
      if (d.art === 'leap') FinFx.quake(v, d.range, o);
      const f = d.fin && !/\.[pq]/.test(an.key) && FIN_LAND[ch] && FIN_LAND[ch][d.fin]; if (f) f(v, d, o, an);
      if (an.up) this.flat.set(an.up, this.t + 0.1);
    }
    if (d.ret && !an.back && an.t >= d.dur + CFG.FINISH.kit.ret) { an.back = 1; Feel.puff(an.x, an.y, 14, 16); }
  },
  // 掄怪：鏟子上那隻沿過頭的弧砸到前面
  lift(p, an, d, T) {
    if (an.up == null) { const e = W.enemies.find(x => x.held && !x.held.pin && x.held.by === p.slot); an.up = e ? e.id : 0; }
    if (!an.up) return;
    const c = shapeCenter(an, d, an.a), k = clamp(an.t / T, 0, 1); this.carry.set(an.up, { x: lerp(an.x, c.x, k), y: lerp(an.y, c.y, k) - (24 * (1 - k) + Math.sin(k * Math.PI) * 44) / CFG.VIEW.worldPx });
  },
  carried(e) { return this.carry.get(e.id); },
  // 人跳起來多高：收尾的跳劈、躍斬（先蹲一下）
  liftOf(p, an) {
    const G = 1 / CFG.VIEW.worldPx, d = an && (an.def || moveDef(p, an.key)), hop = DuoFx.lift(p); if (hop) return hop; if (!d) return 0;
    if (d.fin === 'B' && d.leap && an.t < d.dur) return Math.sin(Math.PI * an.t / d.dur) * 24 * G;
    if (d.art !== 'leap') return 0;
    const t = an.t - (d.wind || 0), H = d.hitAt - (d.wind || 0); if (t < 0 || t > H) return 0;
    return t < 0.06 ? -G : Math.sin(Math.PI * (t - 0.06) / (H - 0.06)) * 20 * G;
  },

  // 連放第 3 張出手前：腳下一圈骨白往身上收
  drawWind(ctx, p, e, anims) {
    const G = 1 / CFG.VIEW.worldPx;
    for (const an of anims) { const d = !an.part && an.t < 0.1 && moveDef(p, an.key); if (d && d.wind && an.t < d.wind) { const k = an.t / d.wind; pxDots(ctx, e.x, e.y, 24 * G, 'steel', 0.45, 6, 3, { k: 'wd' + p.slot }); pxRing(ctx, e.x, e.y, (24 - 14 * k) * G, 1, 'steel', 1, 2, { k: 'wr' + p.slot }); } }
  },

  // ---------- 準備中：集氣、舉盾 ----------
  drawPrep(ctx, p, e, pr) {
    const G = 1 / CFG.VIEW.worldPx, K = CFG.FINISH.kit, ramp = 'fin' + pr.fin;
    if (pr.m !== 'hold') { pxFront(ctx, e.x, e.y, 22 * G, p.aim, 1.6, 4, ramp, 1, { k: 'fp' + p.slot }); pxDots(ctx, e.x, e.y, 22 * G, ramp, 0.5, 6, 4, { k: 'fq' + p.slot }); return; }
    const k = clamp(pr.t / K.hold, 0, 1), n = Math.min(4, Math.floor(k * 4 + 1e-6)); pxDots(ctx, e.x, e.y, 26 * G, ramp, 0.4, 6, 3, { k: 'fp' + p.slot }); pxRing(ctx, e.x, e.y, (26 - 16 * k) * G, 1, ramp, 2, 4, { k: 'fq' + p.slot });
    const t = `×${(1 + (K.holdMul - 1) * n / 4).toFixed(1)}`, x = e.x, y = e.y;
    onTop(c => { c.save(); upright(c, x, y); c.font = `900 ${9 * G}px ${GAME_FONT}`; c.textAlign = 'center'; c.lineWidth = 2 * G; c.strokeStyle = INK; c.strokeText(t, x, y - 46 * G); c.fillStyle = BONE; c.fillText(t, x, y - 46 * G); c.restore(); });
  },
  // 頭上三顆燭光金星
  drawStars(ctx) {
    const G = 1 / CFG.VIEW.worldPx, px = ['..X..', '.XXX.', 'XXXXX', '.XXX.', '..X..'];
    for (const s of this.stars) {
      const e = enemyById(s.id); if (!e || e.dead) continue; const v = viewPos(e), y = v.y - (PFX.heightOf(e) * 2 + 8) * G;
      ctx.save(); upright(ctx, v.x, v.y);
      for (let i = 0; i < 3; i++) for (const [m, c] of [[1, INK], [0, '#ffd84d']]) { const X = v.x + ((i - 1) * 8 + Math.round(Math.sin(this.t * 10 + i * 2))) * G, Y = y - (i === 1 ? 3 : 0) * G; ctx.fillStyle = c; px.forEach((r, j) => [...r].forEach((q, u) => { if (q === 'X') ctx.fillRect(X + (u - 2.5 - m) * G, Y + (j - 2.5 - m) * G, (1 + 2 * m) * G, (1 + 2 * m) * G); })); }
      ctx.restore();
    }
  },
};
// 連放：畫的時候怎麼改——第 2 張多的那下反手、小一點；第 3 張先蓄 wind 秒再揮、用重擊的畫法
function aaShow(an, d) {
  if (d.twin) return [Object.assign({}, an, { dir: -(an.dir || 1) }), Object.assign({}, d, { range: d.range * 0.85 }, d.width ? { width: d.width * 0.85 } : null)];
  if (d.wind) return [Object.assign({}, an, { t: an.t - d.wind }), Object.assign({}, d, { hitAt: d.hitAt - d.wind, heavy: 1 })];
  return [an, d];
}

// ---------- 收尾的動作（像素特效筆 fx_pen.js） ----------
//   e 畫在哪（砸、掃＝打中的地方；衝＝人現在的位置）；ground：貼地的那一層。外緣＝打得到的邊；ramp＝那色的漸層（finR／finB／finY）；id 小圖的代號
// 站在 o、朝地上的 (dx, dy) 畫：回傳畫面上的長度（世界單位）和角度
const finAlong = (dx, dy) => ({ L: rad(dx, dy * CFG.VIEW.tilt), a: Math.atan2(dy * CFG.VIEW.tilt, dx) });
const UP = k => ({ up: 1, k });
// 箭：直條＋骨白箭頭（站著的座標，(x,y) 起點、頭在 d1、最長 len）
const finArrow = (ctx, x, y, a, d1, len, w, ramp, fade, k) => { pxStreak(ctx, x, y, a, Math.max(0, d1 - len), d1, w, ramp, fade, UP(k)); if (fade > 0.5) pxStreak(ctx, x, y, a, d1 - 9, d1 + 4, w, 'steel', 1, UP(k + 'h')); };
// ---------- 祕術師 藍收尾：在這串最後一下打中的地方留一瓶、自己往後跳；落地那一下（t＝T0）炸開把怪拉進來 ----------
//   貼地 ground 先畫。R＝def.range；T0＝往後跳的時間 def.dur
function drawPullVial(ctx, x, y, R, t, T0, ground, id = 0) {
  const G = 1 / CFG.VIEW.worldPx, u = t - T0;
  if (ground) {
    if (u < 0) { pxDots(ctx, x, y, R, 'finB', 0.8, 7, 4, { k: 'pvd' + id }); return; }
    if (u < 0.9) { const al = u < 0.5 ? 1 : 1 - (u - 0.5) / 0.4; pxFx(ctx, x, y, R * 0.42, R * 0.42, 'poison', (dx, dy) => { const q = rad(dx, dy) / (R * 0.42), a = Math.floor((Math.atan2(dy, dx) + Math.PI) * 2.6); return q < 0.7 + 0.3 * hash2(a, 1, id) ? 0.34 * al : 0; }, { k: 'pvp' + id }); }   // 地上一灘
    if (u < 0.3) { const k = u / 0.3, r = R * (1 - 0.75 * k * k); pxRing(ctx, x, y, r, 1 - k * 0.5, 'finB', 3, 5, { k: 'pvr' + id });   // 串色的圈由外往內收
      for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + 0.2, d = Math.max(R * 0.2, R * (1 - k * k) * (0.75 + 0.25 * hash2(i, 3, id))), L = R * 0.26 * (1 - k * 0.5); pxTrail(ctx, x + Math.cos(a) * (d + L), y + Math.sin(a) * (d + L), x + Math.cos(a) * d, y + Math.sin(a) * d, 0, fxStep('poison', k < 0.5 ? 4 : 3)); } }
    return;
  }
  if (u < 0) { const h = t < 0.06 ? 3 * G : 0, b = Math.floor(t * 30) % 2; ctx.save(); upright(ctx, x, y); const B = (X, Y, w, q, c) => { ctx.fillStyle = c; ctx.fillRect(x + X * G, y - h + Y * G, w * G, q * G); };   // 大毒瓶立在地上，快炸時一亮一暗
    const V = ['....KKKK....', '....KccK....', '...KKKKKK...', '....KnnK....', '...KnnnnK...', '..KggggggK..', '.KgwgggggdK.', 'KgwwggggggdK', 'KgwggggggddK', 'KggggggggddK', '.KggggggddK.', '..KddddddK..', '...KKKKKK...'], C = { K: INK, c: '#8a5a34', n: '#cbbeb3', g: fxStep('poison', b ? 4 : 3), d: fxStep('poison', 2), w: '#f3e6cc' };
    V.forEach((r, j) => [...r].forEach((q, i) => { if (C[q]) B((i - 6) * 1.5, (j - 13) * 1.5, 1.6, 1.6, C[q]); })); ctx.restore(); }
}
const FIN_DRAW = {
  // 從頭頂往前劈到牠身上；打中：地裂、斷開的圈、碎屑
  smash(ctx, p, e, anim, def, ramp, ground, G) {
    const ch = cardOwner(p), id = 'f' + anim.px, H = def.hitAt || 0, side = Math.cos(anim.a) < 0 ? -1 : 1, K = bluntOf(p, { shape: 'fan' }), T = CFG.VIEW.tilt, c = def.reach ? shapeCenter(anim, def, anim.a) : e, k = (anim.t - H) / 0.35;
    if (ch === 'gunner') return this.arrows(ctx, p, anim, def, ramp, ground, G);
    if (ground) {
      if (k < 0 || k > 1) return;
      if (ch !== 'alch') pxSplit(ctx, c.x, c.y, 38 * G, k, ramp, 7, { k: id + 's' });
      pxRing(ctx, c.x, c.y, def.range * Math.min(1, 0.5 + k * 3), 1 - k, ramp, 2, 5, { k: id + 'r' });
      if (K) bluntBits(ctx, c.x, c.y, 0, TAU, 40 * G, K, 7, 1, () => 0.15 + 0.85 * k);
      return;
    }
    const v = FinFx.at(p), px = v.x - c.x, py = (v.y - c.y) * T, u = clamp(anim.t / Math.max(H, 0.01), 0, 1), out = clamp((anim.t - H) / 0.16, 0, 1);
    ctx.save(); upright(ctx, c.x, c.y); ctx.translate(c.x, c.y);
    if (ch === 'alch') {   // 大毒瓶：丟過去砸碎（一次轉四分之一圈，格子才不會歪）
      if (anim.t < H) { ctx.translate(Math.round(lerp(px, 0, u) / G) * G, Math.round((lerp(py - 20 * G, 0, u) - Math.sin(u * Math.PI) * 44 * G) / G) * G); ctx.rotate(Math.floor(u * 4.5) * Math.PI / 2 * side); const R1 = (x, y, w, h, q) => { ctx.fillStyle = q; ctx.fillRect(x * G, y * G, w * G, h * G); }; R1(-6, -6, 12, 13, INK); R1(-5, -5, 10, 11, '#38544a'); R1(-5, -1, 10, 7, '#4a9a2a'); R1(-4, -1, 8, 1, STATUS_C.poison); R1(-4, -4, 2, 5, '#9ac8a8'); R1(-3, -10, 6, 5, INK); R1(-2, -9, 4, 4, '#66492f'); }
      ctx.restore(); return;
    }
    if (ch === 'guard' && def.armOut && anim.t < H) for (let i = 0; i < 5; i++) { const w = clamp(u * 1.6 - i * 0.12, 0, 1); if (w <= 0 || w >= 1) continue; const x = Math.round(lerp(px, 0, w) / G) * G, y = Math.round((lerp(py - 16 * G, -40 * G, w) - Math.sin(w * Math.PI) * 14 * G) / G) * G; ctx.fillStyle = INK; ctx.fillRect(x - 2 * G, y - 2 * G, 5 * G, 5 * G); ctx.fillStyle = '#c9c4ba'; ctx.fillRect(x - G, y - G, 3 * G, 3 * G); }
    if (ch === 'digger' && anim.up) { if (anim.t < H + 0.1) pxTrail(ctx, px, py - 24 * G, 0, 0, 44 * G, BONE, u); ctx.restore(); return; }   // 掄怪：沿著怪飛的弧
    if (anim.t > H + 0.16) { ctx.restore(); return; }
    if (K) {   // 盾、杖、鏟：那把武器的厚帶子立起來、外緣朝下，從上往下砸；打中裂成 5 塊（同「推」）
      const f = out, A = 1.5, n = f > 0 ? 5 : 1, s = A / n, M = ch === 'medic' ? 1.4 : 1.3, r = 40 * G * M, w = 13 * G * M * (1 - 0.7 * f), Y = -r - (k < 0 ? 58 * (1 - (anim.t / H) ** 2) : 0) * G, gap = f * 0.3 * s, al = 1 - f * f, KC = Object.assign({}, K, { edge: fxStep(ramp, 3) });
      pxWrap(ctx, 0, Y + r - 20 * G, 60 * G, true, id, g => {
        if (k < 0) for (const [d, a] of [[16, 0.25], [8, 0.5]]) { g.globalAlpha = a; g.fillStyle = K.body; bluntSlab(g, 0, Y - d * G, Math.PI / 2 - A * 0.42, Math.PI / 2 + A * 0.42, r - w, 4 * G, 0, 0); g.fill(); }   // 後面拖兩段
        for (let i = 0; i < n; i++) bluntPiece(g, 0, Y, Math.PI / 2 - A / 2 + s * i + gap / 2, Math.PI / 2 - A / 2 + s * (i + 1) - gap / 2, r, w, KC, 7 + i, al, 1, null);
      });
    } else {   // 刀：集氣越滿月牙越大
      const hold = /~(\d)/.exec(anim.key), Z = hold ? 1.05 + 0.25 * hold[1] / 4 : 1, x = 1 - u, q = 1 - x * x * x; ctx.scale(side, 1);
      pxSwing(ctx, -34 * G * Z, -10 * G, 46 * G * Z, { start: -2.5, cur: -2.5 + 2.75 * q, fade: 1 - out }, 13 * G * Z, ramp, UP(id));
    }
    ctx.restore();
  },
  // 重箭（搭著的細箭並排）平射；打中的那隻：直條往下砸＋地裂
  arrows(ctx, p, anim, def, ramp, ground, G) {
    const id = 'f' + anim.px, H = def.hitAt || 0, out = anim.t - H, at = { x: anim.x, y: anim.y, room: p.room };
    if (!anim.aim) { const L = lenOf(at, def, anim.a), v = finSeen(p, anim, anim.a, L, def.width)[0]; anim.aim = { L: v ? dist(v, anim) : L, v }; }
    const A = anim.aim, u = clamp(anim.t / Math.max(H, 0.01), 0, 1), fade = out > 0 ? 1 - out / 0.2 : 1, V = finAlong(Math.cos(anim.a) * A.L * u, Math.sin(anim.a) * A.L * u);
    if (ground) { const k = out / 0.35; if (A.v && k >= 0 && k <= 1) { pxSplit(ctx, A.v.x, A.v.y, 24 * G, k, ramp, 6, { k: id + 's' }); pxRing(ctx, A.v.x, A.v.y, 20 * G, 1 - k, ramp, 1, 5, { k: id + 'r' }); } return; }
    if (fade <= 0) return;
    const thin = Math.min(4, +((/#(\d)/.exec(anim.key) || [])[1] || 0)), nx = -Math.sin(V.a), ny = Math.cos(V.a);
    ctx.save(); upright(ctx, anim.x, anim.y); ctx.translate(anim.x, anim.y - 14 * G);
    for (let i = 0; i < thin; i++) { const y = (i % 2 ? 1 : -1) * (7 + 5 * (i >> 1)) * G; finArrow(ctx, nx * y, ny * y, V.a, V.L, 50 * G, 1.6 * G, 'steel', fade, id + 't' + i); }
    finArrow(ctx, 0, 0, V.a, V.L, 150 * G, 6 * G, ramp, fade, id); ctx.restore();
    if (A.v && out > -0.06) { const q = clamp((out + 0.06) / 0.08, 0, 1); ctx.save(); upright(ctx, A.v.x, A.v.y); pxStreak(ctx, A.v.x, A.v.y - 70 * (1 - q * q) * G, Math.PI / 2, -52 * G, 0, 6 * G, ramp, fade, UP(id + 'd')); ctx.restore(); }
  },
  // 一路一道直條＋身後三個散點殘影、砍到的一個 ×；跳劈沿弧線、落地劈；往後翻的回頭射一箭
  rush(ctx, p, e, anim, def, ramp, ground, G) {
    const T = CFG.VIEW.tilt, id = 'f' + anim.px, ch = cardOwner(p), out = anim.t - def.dur, o = { x: anim.x, y: anim.y };
    if (out >= 0 && !anim.end) {
      anim.end = { x: e.x, y: e.y, a: p.slot === Net.mySlot && p.aimX != null ? Math.atan2(p.aimY - p.y, p.aimX - p.x) : p.aim || 0 };
      anim.cut = def.leap || def.flip || ch === 'guard' ? [] : finSeen(p, o, Math.atan2(e.y - o.y, e.x - o.x), dist(o, e), def.width);
      if (def.flip && !def.spot) { const at = anim.end, L = lenOf({ x: at.x, y: at.y, room: p.room }, def, at.a), v = finSeen(p, at, at.a, L, def.width).pop(); at.L = v ? dist(v, at) : L; }   // 箭頭停在打中的最後一隻身上
    }
    if (def.spot && anim.sx != null) { const V = c => drawPullVial(c, anim.sx, anim.sy, def.range, anim.t, def.dur, ground, anim.px); if (ground) V(ctx); else onTop(V); if (out > 0.2) return; }
    const at = anim.end || e, fade = out > 0 ? 1 - out / 0.2 : 1, dx = at.x - o.x, dy = (at.y - o.y) * T;
    if (ground) {
      if (def.leap && out >= 0 && out < 0.35) pxRing(ctx, at.x, at.y, def.range * Math.min(1, 0.6 + out * 4), 1 - out / 0.35, ramp, 2, 6, { k: id + 'r' });
      return;
    }
    if (def.ret && out > 0 && out < CFG.FINISH.kit.ret + 0.2) { ctx.save(); upright(ctx, o.x, o.y); ctx.globalAlpha = clamp(1 - (out - CFG.FINISH.kit.ret) / 0.2, 0, 1); pxTrail(ctx, o.x + dx, o.y + dy - 12 * G, o.x, o.y - 12 * G, 30 * G, BONE, Math.min(1, out / CFG.FINISH.kit.ret)); ctx.restore(); }
    pxDash(ctx, o.x, o.y, at.x, at.y, anim.t, def.dur, out, { id: id + 'd', ramp, hop: def.leap ? 24 : def.flip ? 12 : 0, now: Math.min(1, anim.t / def.dur) });   // 揚塵＋速度線；跳的是弧線拖尾
    if (fade <= 0) return;
    ctx.save(); upright(ctx, o.x, o.y); ctx.translate(o.x, o.y);
    const way = finAlong(dx, at.y - o.y);
    if (!def.leap && !def.flip) {
      pxStreak(ctx, 0, -12 * G, way.a, 0, way.L + 6 * G, 6 * G, ramp, fade, UP(id));
      if (ch === 'guard' && out < 0) { const f = finAlong(Math.cos(anim.a), Math.sin(anim.a)); pxMoon(ctx, dx + Math.cos(f.a) * 14 * G, dy - 10 * G + Math.sin(f.a) * 14 * G, f.a, 20 * G, ramp, 1, UP(id + 'm')); }   // 盾前一道弧
    }
    if (def.leap && out >= 0) { ctx.save(); ctx.translate(dx, dy); ctx.scale(Math.cos(anim.a) < 0 ? -1 : 1, 1); pxSwing(ctx, -34 * G, -12 * G, 54 * G, { start: -2.5, cur: 0.25, fade }, 16 * G, ramp, UP(id + 'l')); ctx.restore(); }
    ctx.restore();
    if (def.flip && !def.spot && out >= 0) { const H = finAlong(Math.cos(at.a) * at.L, Math.sin(at.a) * at.L); ctx.save(); upright(ctx, at.x, at.y); finArrow(ctx, at.x, at.y - 14 * G, H.a, H.L, 150 * G, 5 * G, ramp, fade, id + 'a'); ctx.restore(); }   // 落地回頭射：打中那一格箭頭就在怪身上
    (anim.cut || []).forEach((v, i) => { ctx.save(); upright(ctx, v.x, v.y); [0.9, Math.PI - 0.9].forEach((a, j) => pxCut(ctx, v.x, v.y - 14 * G, a, 30 * G, 2.6 * G, ramp, fade, UP(id + 'x' + i + j))); ctx.restore(); });
  },
  // 掃：照角色換一種（FIN_SPIN）；沒寫的是刀光轉一圈，尾巴拖 260°
  spin(ctx, p, e, anim, def, ramp, ground, G) {
    const S = FIN_SPIN[cardOwner(p)], id = 'f' + anim.px, H = def.hitAt || 0;
    if (S) { S(ctx, p, e, anim, def, ramp, ground, G, H, id); return; }
    if (ground) return;
    const T = H + 0.1, k = Math.min(1, anim.t / T), out = (anim.t - T) / 0.18; if (out > 1) return;
    const y = e.y - 8, fade = out > 0 ? 1 - out : 1, a0 = anim.a - Math.PI;
    pxSwing(ctx, e.x, y, def.range, { start: a0 + Math.max(0, k * TAU - 4.6), cur: a0 + k * TAU, fade }, 36, ramp, { k: id });   // 大劍：帶子 1.5 倍寬
    if (k >= 1) pxRing(ctx, e.x, y, def.range, fade * 0.7, ramp, 1, 3, { k: id + 'r' });
  },
};
// 從 o 往 a 畫 L 長碰到哪幾隻（畫面上的位置，近的在前）
const finSeen = (p, o, a, L, w) => segmentHits(foesOf(p), o.x, o.y, o.x + Math.cos(a) * L, o.y + Math.sin(a) * L, w).map(id => W.viewPos(enemyById(id))).map(v => ({ x: v.x, y: v.y })).sort((q, r) => dist(q, o) - dist(r, o));
const bluntSpin = (ctx, p, e, anim, def, ramp, ground, G, H, id) => {   // 盾、鏟：那把武器的厚帶子推一圈，外緣串色
  if (!ground) return; const K = bluntOf(p, { shape: 'ring' }); if (K) pxWrap(ctx, e.x, e.y, def.range + 24, false, id, g => bluntRing(g, e, anim, Object.assign({}, def, { heavy: 1 }), Object.assign({}, K, { edge: fxStep(ramp, 3) })));
};
const FIN_SPIN = {
  guard: bluntSpin, digger: bluntSpin,
  // 8 道小月牙往外飛到 kit.wave，範圍提示畫在一般掃的範圍
  blade(ctx, p, e, anim, def, ramp, ground, G, H, id) {
    const T = H + 0.18, k = clamp(anim.t / T, 0, 1), fade = clamp((1 - k) / 0.25, 0, 1); if (anim.t > T + 0.05) return;
    if (ground) { pxDots(ctx, e.x, e.y, CFG.FINISH.spinR, ramp, 0.6 * (1 - k), 8, 4, { k: id + 'r' }); return; }
    for (let i = 0; i < 8; i++) { const a = anim.a + i / 8 * TAU, d = def.range * (1 - (1 - k) ** 2); pxMoon(ctx, e.x + Math.cos(a) * d, e.y - 8 + Math.sin(a) * d, a, 15 * G, ramp, fade, { k: id + i }); }
  },
  // 毒從那隻往外擴，被分到的各拉一條點線
  alch(ctx, p, e, anim, def, ramp, ground, G, H, id) {
    const u = (anim.t - H) / 0.35; if (!ground || u < 0 || u > 1) return; const k = 1 - (1 - u) ** 2, a = 1 - u * u;
    if (!anim.near) anim.near = foesOf(p).map(q => W.viewPos(q)).filter(v => { const d = dist(v, e); return d > 8 && d <= def.range + 12; }).map(v => ({ x: v.x, y: v.y }));
    pxDots(ctx, e.x, e.y, def.range, ramp, 0.6 * a, 7, 4, { k: id + 'd' }); pxRing(ctx, e.x, e.y, def.range * k, a, 'poison', 3, 4, { k: id + 'r' });
    for (const v of anim.near) if (dist(v, e) <= def.range * k + 12) pxTrail(ctx, e.x, e.y, v.x, v.y, 0, fxStep('poison', a > 0.5 ? 3 : 2));
  },
  // 一箭射到落點，一圈冰
  gunner(ctx, p, e, anim, def, ramp, ground, G, H, id) {
    const u = (anim.t - H) / 0.4;
    if (ground) { if (u < 0 || u > 1) return; pxRing(ctx, e.x, e.y, def.range, 1 - u * u, ramp, 2, 4, { k: id + 'r' }); pxFx(ctx, e.x, e.y, def.range, def.range, 'chill', (dx, dy) => 0.16 * (1 - u) * (0.6 + 0.6 * hash2(Math.floor(dx / 9), Math.floor(dy / 9), 5)), { k: id + 'f', r1: def.range }); return; }
    if (u < 0) { const v = FinFx.at(p), k = clamp(anim.t / H, 0, 1), V = finAlong((e.x - v.x) * k, (e.y - v.y) * k); ctx.save(); upright(ctx, v.x, v.y); finArrow(ctx, v.x, v.y - 14 * G, V.a, V.L, 60 * G, 4 * G, 'chill', 1, id); ctx.restore(); return; }
    if (u > 1) return;
    for (let i = 0; i < 9; i++) {   // 冰刺：一列一列、左亮右暗、1 格黑邊
      const a = i / 9 * TAU + 0.2, r = def.range * (i % 2 ? 0.88 : 0.6), x = e.x + Math.cos(a) * r, y = e.y + Math.sin(a) * r, h = Math.round(16 * Math.min(1, u * 6) * (u > 0.7 ? (1 - u) / 0.3 : 1)); if (h < 2) continue;
      ctx.save(); upright(ctx, x, y); ctx.globalAlpha = 1; const R1 = (X, Y, w, q, c) => { ctx.fillStyle = c; ctx.fillRect(x + X * G, y + Y * G, w * G, q * G); };
      for (let j = 0; j < h; j++) { const q = Math.ceil(3 * (j + 1) / h); R1(-q - 1, j - h - 1, 2 * q + 2, 3, INK); } for (let j = 0; j < h; j++) { const q = Math.ceil(3 * (j + 1) / h); R1(-q, j - h, q, 1, fxStep('chill', 3)); R1(0, j - h, q, 1, fxStep('chill', 2)); } ctx.restore();
    }
  },
  // 聖光往外擴：散點的底＋串色邊＋一圈光屑
  medic(ctx, p, e, anim, def, ramp, ground, G, H, id) {
    if (!ground) return; const T = H + 0.05, k = 1 - (1 - clamp(anim.t / T, 0, 1)) ** 2, f = clamp((anim.t - T) / 0.25, 0, 1), r = def.range * k; if (f >= 1 || r < 4) return;
    pxFx(ctx, e.x, e.y, r + 2, r + 2, 'holy', (dx, dy) => { const q = rad(dx, dy) / r; return (0.1 + 0.3 * q ** 4 + (Math.abs(q - 0.75) * r < G ? 0.4 : 0)) * (1 - f); }, { k: id, r1: r }); pxRing(ctx, e.x, e.y, r, 1 - f, ramp, 2, 4, { k: id + 'r' });
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + 0.2; bluntBit(ctx, e.x + Math.cos(a) * r * 0.88, e.y + Math.sin(a) * r * 0.88, 3 + 5 * f, f > 0.6 ? 1 : 2, i % 2 ? '#f3e6cc' : '#e0c884', 1); }
  },
};
function drawFinish(ctx, p, e, anim, def, ground) { FIN_DRAW[FIN_COLS[def.fin].act](ctx, p, e, anim, def, 'fin' + def.fin, ground, 1 / CFG.VIEW.worldPx); ctx.globalAlpha = 1; }
