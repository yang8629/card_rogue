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
  great: { R: (v, d, o) => PFX.add('quake', v.x, v.y, quakeOf(d.range, o)), B: (v, d, o) => { PFX.add('quake', v.x, v.y, quakeOf(d.range, o)); } },
  alch: {
    R: (v, d, o) => { PFX.add('die', v.x, v.y, Object.assign({ pal: 'poison' }, o)); FinFx.drops(v, 9, [STATUS_C.poison, '#4a9a2a']); },
    Y: (v, d, o) => { PFX.add('die', v.x, v.y, Object.assign({ pal: 'poison' }, o)); if (!o.mate) FinFx.word(v, '毒 ½', STATUS_C.poison); },
  },
  gunner: { Y: (v, d, o) => PFX.add('shatter', v.x, v.y, o) },
  guard: { R: v => FinFx.drops(v, 5, [STATUS_C.armor || '#ece1d8', '#b8b4ac']) },
  medic: { R: (v, d, o) => PFX.add('quake', v.x, v.y, quakeOf(d.range, o)), Y: (v, d, o) => PFX.add('quake', v.x, v.y, Object.assign({ pal: 'vuln' }, quakeOf(d.range, o))) },
  digger: { R: (v, d, o) => PFX.add('quake', v.x, v.y, quakeOf(d.range, o)), B: (v, d, o) => { PFX.add('blunt', v.x, v.y, Object.assign({ height: 4 }, o)); FinFx.drops(v, 6, BLUNT.shovel.bits); } },
};
const quakeOf = (r, o) => Object.assign({ reach: r * CFG.VIEW.worldPx, light: 0.25 }, o);   // 光弱一點：圈小，光會被圈的左右切成直邊

const FinFx = {
  kick: null, stars: [], hold: null, carry: new Map(), flat: new Map(), t: 0,
  reset() { this.kick = null; this.stars = []; this.hold = null; this.carry.clear(); this.flat.clear(); },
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
  star(e, life) { this.stars = this.stars.filter(s => s.id !== e.id); this.stars.push({ id: e.id, t: 0, life }); },

  // ---------- 自己打中 ----------
  //   回傳 true＝這裡處理完了（一般的火花、推鏡頭不用再做）
  hit(p, ids, act, blocked) {
    const d = act.def, ch = cardOwner(p), es = ids.map(enemyById).filter(Boolean);
    if (!d.fin && !d.aa && !d.twin && !d.art) return false;
    const F = d.fin ? finFeel(ch, d.fin) : null, K = bluntOf(p, d.shot ? d : Object.assign({}, d, { shape: 'fan' })), blockedBy = e => !d.ignoreShield && shieldBlocks(e, p);
    if (act.wall) { this.wall(p, es, act.a, F); return true; }
    const seen = act.cut || [], lean = F ? F.lean : d.twin ? -1 : d.aa === 2 || d.art === 'leap' ? 2 : 1;
    for (const e of es) {
      if (seen.includes(e.id) && !act.pass) continue;
      const v = viewPos(e), a = d.fin === 'B' ? act.a : angTo(p, v);
      if (blockedBy(e)) { Fx.hitSpark(v, act.a, false, true, e, K); continue; }
      if (lean) Feel.hit(e, a, lean === 2 ? 1 : lean < 0 ? -1 : 0);
      this.sparkOn(e, v, a, d, ch, K, lean === 2);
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
    if (heavy) PFX.add('crit', v.x, v.y, { height: h }); else PFX.add('hit', v.x, v.y, { aim: viewAng(a), height: h, pal: d.fin === 'B' && ch === 'alch' ? 'poison' : undefined });
    if (d.fin === 'R' && ch === 'blade') PFX.add('zap', v.x, v.y);
    if (d.fin === 'B' && ch === 'medic') PFX.add('vuln', v.x, v.y, { on: 'e' + e.id, actor: PFX.actorOf(e), pal: 'hit' });
  },
  // 頂著怪撞到牆：碎石、星星、暈 1 秒
  wall(p, es, a, F) {
    const v = { x: p.x + Math.cos(a) * p.r * 2, y: p.y + Math.sin(a) * p.r * 2 };
    PFX.add('quake', v.x, v.y, { reach: 40, light: 0.25 }); this.drops(v, 6, ['#9a8c78', '#6e6052']); this.jolt(F.wallShake, 'a', a);
    for (const e of es) { Feel.hit(e, a, 1); this.star(e, 1); }
    if (es[0]) this.word(viewPos(es[0]), '暈 1 秒', '#ffd84d');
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
    for (const [k, v] of this.flat) if (v < this.t) this.flat.delete(k);
    this.carry.clear();
    if (!finOn()) return;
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
      if (d.art === 'leap') PFX.add('quake', v.x, v.y, quakeOf(d.range, o));
      const f = d.fin && !/\.[pq]/.test(an.key) && FIN_LAND[ch] && FIN_LAND[ch][d.fin]; if (f) f(v, d, o);
      if (an.up) this.flat.set(an.up, this.t + 0.1);
    }
    if (d.ret && !an.back && an.t >= d.dur + CFG.FINISH.kit.ret) { an.back = 1; PFX.add('die', an.x, an.y, o); }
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
    const G = 1 / CFG.VIEW.worldPx, d = an && (an.def || moveDef(p, an.key)); if (!d) return 0;
    if (d.fin === 'B' && d.leap && an.t < d.dur) return Math.sin(Math.PI * an.t / d.dur) * 24 * G;
    if (d.art !== 'leap') return 0;
    const t = an.t - (d.wind || 0), H = d.hitAt - (d.wind || 0); if (t < 0 || t > H) return 0;
    return t < 0.06 ? -G : Math.sin(Math.PI * (t - 0.06) / (H - 0.06)) * 20 * G;
  },

  // 連放第 3 張出手前：腳下一圈骨白往身上收
  drawWind(ctx, p, e, anims) {
    const G = 1 / CFG.VIEW.worldPx;
    for (const an of anims) { const d = !an.part && an.t < 0.1 && moveDef(p, an.key); if (d && d.wind && an.t < d.wind) { const k = an.t / d.wind; finRing(ctx, e.x, e.y, 24 * G, BONE, G, 0.35); finRing(ctx, e.x, e.y, (24 - 14 * k) * G, BONE, 1.5 * G, 1); ctx.globalAlpha = 1; } }
  },

  // ---------- 準備中：集氣、舉盾 ----------
  drawPrep(ctx, p, e, pr) {
    const G = 1 / CFG.VIEW.worldPx, K = CFG.FINISH.kit, col = FIN_COLS[pr.fin].col; ctx.save();
    const ring = (r, a, w, dash) => { ctx.globalAlpha = a; ctx.lineWidth = w * G; ctx.setLineDash(dash || []); ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(e.x, e.y, r * G, 0, 7); ctx.stroke(); };
    if (pr.m === 'hold') {
      const k = clamp(pr.t / K.hold, 0, 1), n = Math.min(4, Math.floor(k * 4 + 1e-6)); ring(26, 0.3, 1, [3 * G, 3 * G]); ring(26 - 16 * k, 0.9, 1.5);
      ctx.setLineDash([]); ctx.globalAlpha = 1; const t = `×${(1 + (K.holdMul - 1) * n / 4).toFixed(1)}`, x = e.x, y = e.y;
      onTop(c => { c.save(); upright(c, x, y); c.font = `900 ${9 * G}px ${GAME_FONT}`; c.textAlign = 'center'; c.lineWidth = 2 * G; c.strokeStyle = INK; c.strokeText(t, x, y - 46 * G); c.fillStyle = BONE; c.fillText(t, x, y - 46 * G); c.restore(); });
    } else { ctx.globalAlpha = 0.25; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(e.x, e.y, 20 * G, 0, 7); ctx.fill(); ring(20, 1, 1.5); }
    ctx.restore();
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

// ---------- 收尾的動作 ----------
//   e 畫在哪（砸、掃＝打中的地方；衝＝人現在的位置）；ground：貼地的那一層。外緣＝打得到的邊
// 一道往前的光：頭粗尾細、尾巴透明、後半骨白芯（L、h 幾格；原點在尾巴、朝 +x）
function finStreak(ctx, L, h, col, G, al) {
  const n = Math.max(1, Math.round(L));
  for (let x = 0; x < n; x++) {
    const t = x / n, tip = t > 0.92 ? (1 - t) / 0.08 : 1, w = Math.max(1, Math.round((h / 12 + t * h * 5 / 12) * tip)); ctx.globalAlpha = Math.min(1, t * 1.6) * 0.75 * al; ctx.fillStyle = col; ctx.fillRect(x * G, -w * G, G + 0.02, 2 * w * G);
    if (t > 0.45 && tip === 1) { const c = Math.max(1, 2 * w - Math.round(h * 2 / 3)); ctx.globalAlpha = (t - 0.45) / 0.55 * 0.9 * al; ctx.fillStyle = BONE; ctx.fillRect(x * G, -c / 2 * G, G + 0.02, c * G); }
  }
}
// 站在 o、朝地上的 (dx, dy) 畫：回傳畫面上的長度（格）和角度
const finAlong = (dx, dy, G) => ({ L: Math.hypot(dx, dy * CFG.VIEW.tilt) / G, a: Math.atan2(dy * CFG.VIEW.tilt, dx) });
const finArcLine = (ctx, x0, y0, x1, y1, h, G, col, k = 1) => {   // 虛線弧（畫面座標）
  ctx.strokeStyle = col; ctx.lineWidth = 1.5 * G; ctx.setLineDash([3 * G, 3 * G]); ctx.beginPath();
  for (let i = 0; i <= 20 * k; i++) { const u = i / 20; ctx.lineTo(lerp(x0, x1, u), lerp(y0, y1, u) - Math.sin(u * Math.PI) * h * G); } ctx.stroke(); ctx.setLineDash([]);
};
const FIN_DRAW = {
  // 舉起來從上往前一記直劈；打中：地裂、一圈細圈、碎屑
  smash(ctx, p, e, anim, def, col, ground, G) {
    const ch = cardOwner(p), H = def.hitAt || 0, side = Math.cos(anim.a) < 0 ? -1 : 1, K = bluntOf(p, { shape: 'fan' }), T = CFG.VIEW.tilt, c = def.reach ? shapeCenter(anim, def, anim.a) : e, k = (anim.t - H) / 0.35;
    if (ch === 'gunner') return this.arrows(ctx, p, anim, def, col, ground, G);
    if (ground) {
      if (k < 0 || k > 1) return;
      ctx.save(); ctx.translate(c.x, c.y); ctx.globalAlpha = 1 - k * k; ctx.lineWidth = 2 * G; ctx.strokeStyle = '#5a1a1c';
      if (ch !== 'alch') for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + 0.3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 26 * G, Math.sin(a) * 26 * G); ctx.lineTo(Math.cos(a + 0.25) * 38 * G, Math.sin(a + 0.25) * 38 * G); ctx.stroke(); }
      ctx.lineWidth = G; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(0, 0, def.range * Math.min(1, 0.5 + k * 3), 0, 7); ctx.stroke(); ctx.restore();
      if (K) bluntBits(ctx, c.x, c.y, 0, Math.PI * 2, 40 * G, K, 7, 1, () => 0.15 + 0.85 * k);
      return;
    }
    const v = FinFx.at(p), px = (v.x - c.x), py = (v.y - c.y) * T, u = clamp(anim.t / H, 0, 1);
    ctx.save(); upright(ctx, c.x, c.y); ctx.translate(c.x, c.y);
    if (ch === 'alch') {   // 大毒瓶：丟過去砸碎
      if (anim.t < H) { ctx.save(); ctx.translate(lerp(px, 0, u), lerp(py - 20 * G, 0, u) - Math.sin(u * Math.PI) * 44 * G); ctx.rotate(u * 7 * side); const R1 = (x, y, w, h, q) => { ctx.fillStyle = q; ctx.fillRect(x * G, y * G, w * G, h * G); }; R1(-6, -6, 12, 13, INK); R1(-5, -5, 10, 11, STATUS_C.poison); R1(-4, -4, 3, 5, '#efffd8'); R1(-3, -10, 6, 5, INK); R1(-2, -9, 4, 4, '#c9b9a0'); ctx.restore(); }
      ctx.restore(); return;
    }
    if (ch === 'guard' && def.armHalf && anim.t < H) for (let i = 0; i < 5; i++) { const w = clamp(u * 1.6 - i * 0.12, 0, 1); if (w <= 0 || w >= 1) continue; const x = lerp(px, 0, w), y = lerp(py - 16 * G, -40 * G, w) - Math.sin(w * Math.PI) * 14 * G; ctx.fillStyle = INK; ctx.fillRect(x - 2.5 * G, y - 2.5 * G, 5 * G, 5 * G); ctx.fillStyle = '#ece1d8'; ctx.fillRect(x - 1.5 * G, y - 1.5 * G, 3 * G, 3 * G); }
    if (ch === 'digger' && anim.up && anim.t < H + 0.1) { ctx.globalAlpha = 0.8; finArcLine(ctx, px, py - 24 * G, 0, 0, 44, G, BONE, u); }
    if (anim.t > H + 0.16) { ctx.restore(); return; }
    ctx.scale(side, 1); ctx.globalAlpha = k < 0 ? 1 : 1 - (anim.t - H) / 0.16;
    if (ch === 'digger' && anim.up) { ctx.restore(); return; }
    if (K) {   // 盾、杖、鏟：那把武器的厚帶子立起來、外緣朝下，從上往下砸；打中裂成 5 塊（同「推」）
      const f = k < 0 ? 0 : Math.min(1, (anim.t - H) / 0.16), A = 1.5, n = f > 0 ? 5 : 1, s = A / n, M = ch === 'medic' ? 1.4 : 1.3, r = 40 * G * M, w = 13 * G * M * (1 - 0.7 * f), Y = -r - (k < 0 ? 58 * (1 - (anim.t / H) ** 2) : 0) * G, gap = f * 0.3 * s, al = 1 - f * f, KC = Object.assign({}, K, { edge: col });
      if (k < 0) for (const [d, a] of [[16, 0.25], [8, 0.5]]) { ctx.globalAlpha = a; ctx.fillStyle = K.body; bluntSlab(ctx, 0, Y - d * G, Math.PI / 2 - A * 0.42, Math.PI / 2 + A * 0.42, r - w, 4 * G, 0, 0); ctx.fill(); }   // 後面拖兩段
      for (let i = 0; i < n; i++) bluntPiece(ctx, 0, Y, Math.PI / 2 - A / 2 + s * i + gap / 2, Math.PI / 2 - A / 2 + s * (i + 1) - gap / 2, r, w, KC, 7 + i, al, 1, null);
    } else {
      const hold = /~(\d)/.exec(anim.key), Z = hold ? 1.3 + 0.3 * hold[1] / 4 : 1.3;   // 集氣越滿月牙越大
      if (k < 0) { ctx.translate(-10 * G, -34 * G); ctx.rotate(-0.5); ctx.scale(Z, Z); } else { ctx.translate(0, -16 * G); ctx.rotate(Math.PI / 2 - 0.25); ctx.scale(Z * 1.15, Z * 0.92); }
      moonPath(ctx, 46 * G, 9 * G); ctx.fillStyle = col; ctx.fill(); ctx.scale(0.82, 0.7); moonPath(ctx, 46 * G, 9 * G); ctx.fillStyle = '#ffffff'; ctx.fill();
    }
    ctx.restore();
  },
  // 重箭（搭著的細箭並排）平射；打中的那隻：直條往下砸＋地裂
  arrows(ctx, p, anim, def, col, ground, G) {
    const H = def.hitAt || 0, out = anim.t - H, at = { x: anim.x, y: anim.y, room: p.room };
    if (!anim.aim) { const L = lenOf(at, def, anim.a), ids = segmentHits(foesOf(p), anim.x, anim.y, anim.x + Math.cos(anim.a) * L, anim.y + Math.sin(anim.a) * L, def.width).map(id => W.viewPos(enemyById(id))).sort((a, b) => dist(a, anim) - dist(b, anim)); anim.aim = { L: ids[0] ? dist(ids[0], anim) : L, v: ids[0] && { x: ids[0].x, y: ids[0].y } }; }
    const A = anim.aim, u = clamp(anim.t / Math.max(H, 0.01), 0, 1), fade = out > 0 ? 1 - out / 0.2 : 1, V = finAlong(Math.cos(anim.a) * A.L * u, Math.sin(anim.a) * A.L * u, G);
    if (ground) { const k = out / 0.35; if (A.v && k >= 0 && k <= 1) { ctx.save(); ctx.translate(A.v.x, A.v.y); ctx.globalAlpha = 1 - k * k; ctx.lineWidth = 2 * G; ctx.strokeStyle = '#5a1a1c'; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + 0.3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 24 * G, Math.sin(a) * 24 * G); ctx.stroke(); } ctx.lineWidth = G; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(0, 0, 20 * G, 0, 7); ctx.stroke(); ctx.restore(); } return; }
    if (fade <= 0) return;
    const thin = Math.min(4, +((/#(\d)/.exec(anim.key) || [])[1] || 0));
    ctx.save(); upright(ctx, anim.x, anim.y); ctx.translate(anim.x, anim.y - 14 * G); ctx.rotate(V.a);
    for (let i = 0; i < thin; i++) { const y = (i % 2 ? 1 : -1) * (6 + 5 * (i >> 1)) * G; ctx.globalAlpha = 0.8 * fade; ctx.fillStyle = '#c9b9a0'; ctx.fillRect(Math.max(0, V.L - 50) * G, y, Math.min(50, V.L) * G, G); ctx.fillStyle = BONE; ctx.fillRect((V.L - 3) * G, y - G, 3 * G, 3 * G); }
    finStreak(ctx, V.L, 6, col, G, fade); ctx.globalAlpha = fade; ctx.fillStyle = BONE; ctx.beginPath(); ctx.moveTo((V.L - 4) * G, -5 * G); ctx.lineTo((V.L + 6) * G, 0); ctx.lineTo((V.L - 4) * G, 5 * G); ctx.closePath(); ctx.fill(); ctx.restore();
    if (A.v && out > -0.06) { const q = clamp((out + 0.06) / 0.08, 0, 1), Y = -70 * (1 - q * q) * G; ctx.save(); upright(ctx, A.v.x, A.v.y); ctx.translate(A.v.x, A.v.y + Y); ctx.rotate(Math.PI / 2); ctx.translate(-44 * G, 0); finStreak(ctx, 44, 8, col, G, fade); ctx.restore(); }
  },
  // 一路一道直刀光＋身後三個剪影；跳劈沿弧線、落地劈；往後翻的回頭射一箭
  rush(ctx, p, e, anim, def, col, ground, G) {
    const T = CFG.VIEW.tilt, ch = cardOwner(p), out = anim.t - def.dur, o = { x: anim.x, y: anim.y };
    if (out >= 0 && !anim.end) anim.end = { x: e.x, y: e.y, a: p.slot === Net.mySlot && p.aimX != null ? Math.atan2(p.aimY - p.y, p.aimX - p.x) : p.aim || 0 };
    const at = anim.end || e, fade = out > 0 ? 1 - out / 0.2 : 1, dx = at.x - o.x, dy = (at.y - o.y) * T, V = finAlong(dx, at.y - o.y, G);
    if (ground) {
      if (def.leap && out >= 0 && out < 0.35) { ctx.globalAlpha = 1 - out / 0.35; ctx.lineWidth = 1.5 * G; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(at.x, at.y, def.range * Math.min(1, 0.6 + out * 4), 0, 7); ctx.stroke(); }
      if (ch === 'alch' && out < 0.5) for (let i = 0; i < 8; i++) { const u = i / 8, x = lerp(o.x, at.x, u), y = lerp(o.y, at.y, u) + (i % 2 ? 4 : -4) * G; ctx.globalAlpha = 1 - clamp(out / 0.5, 0, 1); ctx.fillStyle = INK; ctx.fillRect(x - 2 * G, y - 2 * G / T, 4 * G, 4 * G / T); ctx.fillStyle = STATUS_C.poison; ctx.fillRect(x - G, y - G / T, 2 * G, 2 * G / T); }
      return;
    }
    if (def.ret && out > 0 && out < CFG.FINISH.kit.ret + 0.2) { ctx.save(); upright(ctx, o.x, o.y); ctx.translate(o.x, o.y); ctx.globalAlpha = clamp(1 - (out - CFG.FINISH.kit.ret) / 0.2, 0, 1); finArcLine(ctx, dx, dy - 12 * G, 0, -12 * G, 30, G, BONE, Math.min(1, out / CFG.FINISH.kit.ret)); ctx.restore(); }
    if (fade <= 0) return;
    ctx.save(); upright(ctx, o.x, o.y); ctx.translate(o.x, o.y);
    const hop = def.leap ? 24 : def.flip ? 12 : 0;
    for (let i = 1; i <= 3; i++) {
      const u = i / 4; ctx.save(); ctx.globalAlpha = 0.2 * i * fade; ctx.fillStyle = col; ctx.translate(dx * u, dy * u - Math.sin(u * Math.PI) * hop * G - 14 * G); if (def.flip) ctx.rotate(-i * 1.4 * (dx < 0 ? -1 : 1));
      RUSH_SIL.forEach((r, j) => [...r].forEach((c, q) => { if (c === 'X') ctx.fillRect((q - 6) * 2 * G, (j - 7) * 2 * G, 2 * G, 2 * G); })); ctx.restore();
    }
    if (!def.leap && !def.flip) {
      ctx.save(); ctx.translate(0, -12 * G); ctx.rotate(finAlong(Math.cos(anim.a), Math.sin(anim.a), G).a); finStreak(ctx, V.L, 8, col, G, fade);
      if (ch === 'guard' && out < 0) { ctx.globalAlpha = 1; ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse((V.L + 12) * G, 4 * G, 7 * G, 18 * G, 0, -1.4, 1.4); ctx.ellipse((V.L + 9) * G, 4 * G, 6 * G, 17 * G, 0, 1.4, -1.4, true); ctx.fill(); }   // 盾前一道弧
      ctx.restore();
    }
    if (def.leap && out >= 0) { const s = Math.cos(anim.a) < 0 ? -1 : 1; ctx.translate(dx, dy - 16 * G); ctx.scale(s, 1); ctx.rotate(Math.PI / 2 - 0.25); ctx.scale(1.5, 1.2); ctx.globalAlpha = fade; moonPath(ctx, 46 * G, 9 * G); ctx.fillStyle = col; ctx.fill(); ctx.scale(0.82, 0.7); moonPath(ctx, 46 * G, 9 * G); ctx.fillStyle = '#ffffff'; ctx.fill(); }
    ctx.restore();
    if (def.flip && out >= 0) {   // 落地回頭射
      const L = lenOf({ x: at.x, y: at.y, room: p.room }, def, at.a), k = Math.min(1, out / 0.16), H = finAlong(Math.cos(at.a) * L * k, Math.sin(at.a) * L * k, G), n = Math.min(90, H.L);
      ctx.save(); upright(ctx, at.x, at.y); ctx.translate(at.x, at.y - 14 * G); ctx.rotate(H.a); ctx.translate((H.L - n) * G, 0); finStreak(ctx, n, 6, col, G, fade); ctx.restore();
    }
  },
  // 掃：照角色換一種（FIN_SPIN）；沒寫的是刀光帶子轉一圈
  spin(ctx, p, e, anim, def, col, ground, G) {
    const S = FIN_SPIN[cardOwner(p)], H = def.hitAt || 0;
    if (S) { S(ctx, p, e, anim, def, col, ground, G, H); return; }
    if (ground) return;
    const T = H + 0.1, k = Math.min(1, anim.t / T), out = (anim.t - T) / 0.18; if (out > 1) return;
    const r = def.range, a = anim.a - Math.PI + k * Math.PI * 2, y = e.y - 8, fade = out > 0 ? 1 - out : 1, ring = k * Math.PI * 2;
    const band = (w, a0, a1, al) => {
      a0 = Math.max(a0, a - ring); if (a1 <= a0) return; ctx.globalAlpha = al * fade;
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(e.x, y, r, a0, a1); ctx.arc(e.x, y, r - w, a1, a0, true); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(e.x, y, r - w * 0.25, a0, a1); ctx.arc(e.x, y, r - w * 0.8, a1, a0, true); ctx.closePath(); ctx.fill();
    };
    ctx.save(); band(18, a - 3.4, a - 2.6, 0.2); band(27, a - 2.6, a - 1.6, 0.45); band(39, a - 1.6, a, 1);   // 大劍：帶子 1.5 倍寬
    if (k >= 1) finRing(ctx, e.x, y, r, col, 1.5 * G, fade);
    ctx.restore();
  },
};
const finRing = (ctx, x, y, r, col, w, a) => { ctx.globalAlpha = a; ctx.lineWidth = w; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke(); };
const bluntSpin = (ctx, p, e, anim, def, col, ground, G) => {   // 盾、鏟：那把武器的厚帶子推一圈，外緣串色
  if (!ground) return; const K = bluntOf(p, { shape: 'ring' }); if (K) bluntRing(ctx, e, anim, Object.assign({}, def, { heavy: 1 }), Object.assign({}, K, { edge: col }));
};
const FIN_SPIN = {
  guard: bluntSpin, digger: bluntSpin,
  // 8 道小月牙往外飛到 kit.wave，範圍圈畫在一般掃的範圍
  blade(ctx, p, e, anim, def, col, ground, G, H) {
    const T = H + 0.18, k = clamp(anim.t / T, 0, 1), fade = clamp((1 - k) / 0.25, 0, 1); if (anim.t > T + 0.05) return;
    if (ground) { ctx.setLineDash([4 * G, 4 * G]); finRing(ctx, e.x, e.y, CFG.FINISH.spinR, col, G, 0.6 * (1 - k)); ctx.setLineDash([]); return; }
    for (let i = 0; i < 8; i++) {
      const a = anim.a + i / 8 * Math.PI * 2, d = def.range * (1 - (1 - k) ** 2); ctx.save(); ctx.translate(e.x + Math.cos(a) * d, e.y - 8 + Math.sin(a) * d); ctx.rotate(a); ctx.globalAlpha = fade;
      for (const [s, c] of [[1, col], [0.72, '#ffffff']]) { const r = 13 * G * s; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(-4 * G, 0, r, -1.25, 1.25); ctx.arc(-10 * G, 0, r * 0.95, 1.05, -1.05, true); ctx.closePath(); ctx.fill(); }
      ctx.restore();
    }
  },
  // 毒從那隻往外擴，被分到的各拉一條虛線
  alch(ctx, p, e, anim, def, col, ground, G, H) {
    const u = (anim.t - H) / 0.35; if (!ground || u < 0 || u > 1) return; const k = 1 - (1 - u) ** 2, a = 1 - u * u;
    if (!anim.near) anim.near = foesOf(p).map(q => W.viewPos(q)).filter(v => { const d = dist(v, e); return d > 8 && d <= def.range + 12; }).map(v => ({ x: v.x, y: v.y }));
    finRing(ctx, e.x, e.y, def.range, col, G, a); finRing(ctx, e.x, e.y, def.range * k, STATUS_C.poison, 2 * G, a);
    ctx.setLineDash([4 * G, 4 * G]); ctx.lineWidth = 1.5 * G; for (const v of anim.near) if (dist(v, e) <= def.range * k + 12) { ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(v.x, v.y); ctx.stroke(); } ctx.setLineDash([]);
  },
  // 一箭射到落點，一圈冰
  gunner(ctx, p, e, anim, def, col, ground, G, H) {
    const u = (anim.t - H) / 0.4;
    if (ground) { if (u < 0 || u > 1) return; ctx.globalAlpha = 0.18 * (1 - u); ctx.fillStyle = STATUS_C.chill; ctx.beginPath(); ctx.arc(e.x, e.y, def.range, 0, 7); ctx.fill(); finRing(ctx, e.x, e.y, def.range, col, 1.5 * G, 1 - u * u); return; }
    if (u < 0) { const v = FinFx.at(p), k = clamp(anim.t / H, 0, 1), V = finAlong((e.x - v.x) * k, (e.y - v.y) * k, G), n = Math.min(40, V.L); ctx.save(); upright(ctx, v.x, v.y); ctx.translate(v.x, v.y - 14 * G); ctx.rotate(V.a); ctx.translate((V.L - n) * G, 0); finStreak(ctx, n, 4, STATUS_C.chill, G, 1); ctx.restore(); return; }
    if (u > 1) return;
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28 + 0.2, r = def.range * (i % 2 ? 0.88 : 0.6), x = e.x + Math.cos(a) * r, y = e.y + Math.sin(a) * r, h = Math.round(16 * Math.min(1, u * 6) * (u > 0.7 ? (1 - u) / 0.3 : 1)); if (h < 1) continue; ctx.save(); upright(ctx, x, y); ctx.globalAlpha = 1; for (const [m, c] of [[1, INK], [0, STATUS_C.chill]]) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x - (3 + m) * G, y + m * G); ctx.lineTo(x, y - (h + m * 2) * G); ctx.lineTo(x + (3 + m) * G, y + m * G); ctx.fill(); } ctx.restore(); }
  },
  // 聖光往外擴：淡金底＋串色邊＋一圈光屑
  medic(ctx, p, e, anim, def, col, ground, G, H) {
    if (!ground) return; const T = H + 0.05, k = 1 - (1 - clamp(anim.t / T, 0, 1)) ** 2, f = clamp((anim.t - T) / 0.25, 0, 1), r = def.range * k; if (f >= 1) return;
    ctx.globalAlpha = 0.12 * (1 - f); ctx.fillStyle = '#fff4c8'; ctx.beginPath(); ctx.arc(e.x, e.y, r, 0, 7); ctx.fill(); finRing(ctx, e.x, e.y, r, col, 2 * G, 1 - f); finRing(ctx, e.x, e.y, r * 0.75, '#ffe08a', G, 0.6 * (1 - f));
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28 + 0.2; bluntBit(ctx, e.x + Math.cos(a) * r * 0.88, e.y + Math.sin(a) * r * 0.88, 3 + 5 * f, 2, i % 2 ? '#fff4c8' : '#ffe08a', 1 - f); }
  },
};
const RUSH_SIL = ['....XXXX....', '...XXXXXX...', '..XXXXXXXX..', '..XXXXXXXX..', '..XXXXXXXX..', '...XXXXXX...', '..XXXXXXXX..', '.XXXXXXXXXX.', '.XXXXXXXXXX.', '.XXXXXXXXXX.', '.XXXXXXXXXX.', '..XXXXXXXX..', '..XXX..XXX..', '..XXX..XXX..'];
function drawFinish(ctx, p, e, anim, def, ground) { const F = FIN_COLS[def.fin]; FIN_DRAW[F.act](ctx, p, e, anim, def, F.col, ground, 1 / CFG.VIEW.worldPx); ctx.globalAlpha = 1; }
