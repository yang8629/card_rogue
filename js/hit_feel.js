// DECKSTRIKE · hit_feel.js：怪被打、被暈的動畫（docs/畫面規範.md「被打、被暈的動畫」）
//   只動畫面：每台電腦照自己看到的事件和快照欄位各自演，狀態記在這裡（Feel.st），不寫回怪身上
'use strict';

const FEEL = {
  cut: [0.4, 0.7],                                              // 從腳底往上：下段到幾成、中段到幾成
  hit: [[2, 1], [1, 0]], heavy: [[3, 2], [2, 1], [1, 0]], tiny: [[1, 0]], step: 0.06,   // 被打中 [上段, 中段] 幾格、每格幾秒
  daze: [3, 2], dazeT: 0.1, dazeDust: 4, dazeMin: 0.3,          // dazeMin：這次暈不到幾秒的整段不演，只演被打的歪
  sway: [-2, -1, 0, 1, 2, 1, 0, -1], swayT: 1.2, sink: 1,
  wake: [-2, 2, -1, 1, 0], wakeStep: 0.03, wakeEye: 1.8, wakeEyeT: 0.12,
  bits: { n: 3, heavy: 6, boss: 2, again: 0.08, size: [2, 3], spread: 50 / 180 * Math.PI, hop: [5, 12], far: [28, 52], life: 0.35 },
  ghost: { col: '#F3E6CC', a: [0.35, 0.15], gap: 0.03 },
  dust: { col: '#9A8C78', every: 20, n: 3, size: 2, up: 4, life: 0.25 },
  boss: { drop: 3, dropT: 0.08, rest: 1, breath: 0.8, dust: 8, eye: 2, eyeT: 0.15, shake: 3 },
  bossBits: { mother: ['#d8c8b4', '#4a2a3e'], worm: ['#c4b294', '#6e5a44'] },   // 王沒有 MON_LOOK：取牠圖上的顏色
  push: 0.06, pushMin: 0.045,                                   // 畫面推 1 格幾秒、hitStop 多少以上才推
};
const NO_POSE = { up: 0, mid: 0, sink: 0, eye: 1 };

const Feel = {
  t: 0, st: new Map(), bits: [], dust: [], push: null,
  reset() { this.st.clear(); this.bits = []; this.dust = []; this.push = null; },
  of(e) {
    const k = (e.type === 'boss' ? 'b' : 'e') + e.id;
    let s = this.st.get(k);
    if (!s) this.st.set(k, s = { hitAt: -9, hv: 0, a: 0, bitAt: -9, dazeAt: -9, wakeAt: -9, stun: e.stun > 0, left: e.stun || 0, short: e.stun > 0 && e.stun < FEEL.dazeMin, still: false, fast: false, gone: 0, ghosts: [], down: false, downAt: -9, downEnd: -9, upAt: -9, raw: null });
    return s;
  },
  // a：離開打的人的方向（地上的角度）；heavy：重擊，-1＝只歪一點點（連放多打的那下）
  hit(e, a, heavy) {
    if (!e || e.dummy) return;   // 木樁自己會晃（drawDummy）
    const s = this.of(e), B = FEEL.bits;
    s.hitAt = this.t; s.a = a; s.hv = heavy < 0 ? -1 : heavy ? 1 : 0;
    if (this.t - s.bitAt >= B.again) { s.bitAt = this.t; this.spray(e, a, heavy > 0 ? B.heavy : B.n); }
  },
  // 爆擊跟著傷害數字來（隊友電腦晚一點）：同一下改成重的，碎屑補到重擊的顆數
  crit(e) {
    if (!e || e.dummy) return;
    const s = this.of(e); if (s.hv > 0) return;
    s.hv = 1; this.spray(e, s.a, FEEL.bits.heavy - FEEL.bits.n);
  },
  spray(e, a, n) {
    const B = FEEL.bits, v = viewPos(e), boss = e.type === 'boss', L = MON_LOOK[e.type], cols = e.armor > 0 ? PLATE.bits : boss ? FEEL.bossBits[e.kind] || FEEL.bossBits.mother : [L.body, L.dark];
    const h = boss && e.kind === 'worm' ? 10 : PFX.heightOf(e);
    for (let i = 0; i < n * (boss ? B.boss : 1); i++) this.bits.push({ x: v.x + rand(-0.5, 0.5) * e.r, y: v.y + rand(-0.3, 0.3) * e.r, a: a + rand(-B.spread, B.spread), far: rand(...B.far), h, hop: rand(...B.hop), n: Math.round(rand(...B.size)), c: cols[i % 2], t: 0 });
    if (this.bits.length > 300) this.bits.splice(0, this.bits.length - 300);
  },
  puff(x, y, n, r) {
    for (let i = 0; i < n; i++) { const q = (i + Math.random() * 0.6) / n * Math.PI * 2; this.dust.push({ x: x + Math.cos(q) * r, y: y + Math.sin(q) * r * 0.6, t: 0 }); }
    if (this.dust.length > 300) this.dust.splice(0, this.dust.length - 300);
  },
  // 王被撬翻（'stop' 事件）：快照沒有 stopT，隊友電腦照 flipT 自己數
  flip(ev) {
    const b = W.boss; if (!b || b.kind === 'worm' || Math.hypot(b.x - ev.x, b.y - ev.y) > b.r) return;
    const s = this.of(b); Object.assign(s, { down: true, downAt: this.t, downEnd: this.t + CFG.BOOST.flipT });
    this.puff(b.x, b.y, FEEL.boss.dust, b.r * 1.3);
  },
  // 自己打中：往打的方向推 1 格（八個方向，整數格）；連續打重新算，不疊
  nudge(a, def) { if ((def.hitStop || 0) >= FEEL.pushMin) this.shove(a, 1); },
  shove(a, n) { this.push = { x: Math.round(Math.cos(a)) * n, y: Math.round(Math.sin(a)) * n, t: 0 }; },   // 往 a 推 n 格
  // 被推多快：房主有 kx、ky；隊友電腦的快照沒有，用位置變化算，扣掉牠自己走路的速度，只在暈著或剛被打時算
  knockV(e, s) {
    if (e.kx != null) return Math.hypot(e.kx, e.ky);
    const r = s.raw;
    if (!r) { s.raw = { x: e.x, y: e.y, t: this.t, v: 0 }; return 0; }
    if (r.x !== e.x || r.y !== e.y) { const d = Math.max(0.001, this.t - r.t); s.raw = { x: e.x, y: e.y, t: this.t, v: Math.hypot(e.x - r.x, e.y - r.y) / d }; } else if (this.t - r.t > 0.1) r.v = 0;
    if (e.st !== 'move' || !(e.stun > 0 || this.t - s.hitAt < 0.35)) return 0;
    return s.raw.v - (e.stun > 0 ? 0 : ENEMIES[e.type].speed);
  },
  still: e => e.frozen > 0 || !!e.held || e.buried > 0 || e.spawnT > 0,   // 凍住、鏟起來、埋著、還在冒出來：身體不歪
  update(dt) {
    this.t += dt;
    const seen = new Set(), D = FEEL.dust, limit = CFG.CARD.slamV / 2;
    for (const e of W.enemies) {
      if (e.dead) continue;
      const s = this.of(e), v = viewPos(e), stun = e.stun > 0; seen.add(s);
      const still = this.still(e), up = stun && e.stun > (s.stun ? s.left : 0) + 0.02, long = e.stun >= FEEL.dazeMin;   // up：剛被弄暈，或短的暈著時又被弄暈得更久
      if (up && long && !still && !s.still && (!s.stun || s.short)) { s.dazeAt = this.t; if (this.t - s.hitAt > 0.2) s.a = Math.cos(e.a) < 0 ? 0 : Math.PI; this.puff(v.x, v.y, FEEL.dazeDust, e.r * 0.8); }   // 不是被打暈的（撞牆）：往後仰
      if (!stun && s.stun && !s.short) s.wakeAt = this.t;
      if (up) { if (long) s.short = false; else if (!s.stun) s.short = true; }
      Object.assign(s, { stun, left: e.stun || 0, still });
      s.fast = !e.held && !(e.buried > 0) && this.knockV(e, s) >= limit;
      if (s.at && s.fast) { s.gone += Math.hypot(v.x - s.at.x, v.y - s.at.y); if (s.gone >= D.every) { s.gone %= D.every; const q = Math.atan2(v.y - s.at.y, v.x - s.at.x); this.puff(v.x - Math.cos(q) * e.r, v.y - Math.sin(q) * e.r, D.n, e.r * 0.4); } } else s.gone = 0;
      s.at = { x: v.x, y: v.y };
      s.ghosts = s.ghosts.filter(g => this.t - g.t < FEEL.ghost.gap * 3);
    }
    const b = W.boss;
    if (b) {
      const s = this.of(b); seen.add(s);
      if (s.down && !(b.stopT != null ? b.stopT > 0 : this.t < s.downEnd)) { s.down = false; if (b.hp > 0) { s.upAt = this.t; Fx.shake = Math.max(Fx.shake, FEEL.boss.shake); } }
    }
    for (const [k, s] of this.st) if (!seen.has(s)) this.st.delete(k);
    for (const q of this.bits) q.t += dt; this.bits = this.bits.filter(q => q.t < FEEL.bits.life);
    for (const q of this.dust) q.t += dt; this.dust = this.dust.filter(q => q.t < D.life);
    if (this.push && (this.push.t += dt) > FEEL.push) this.push = null;
  },
  // 這一幀怎麼站：上段、中段往右幾格、整隻往下幾格、眼睛的光幾倍
  pose(e) {
    const s = this.of(e), t = this.t; if (this.still(e)) return NO_POSE;
    const dir = Math.cos(s.a) < 0 ? -1 : 1, stun = e.stun > 0 && !s.short, P = { up: 0, mid: 0, sink: stun ? FEEL.sink : 0, eye: 1 }, W0 = t - s.wakeAt;
    if (!stun && W0 < FEEL.wakeEyeT) P.eye = lerp(FEEL.wakeEye, 1, W0 / FEEL.wakeEyeT);
    const hit = (s.hv < 0 ? FEEL.tiny : s.hv ? FEEL.heavy : FEEL.hit)[Math.floor((t - s.hitAt) / FEEL.step + 1e-6)];
    if (stun && t - s.dazeAt < FEEL.dazeT) { P.up = FEEL.daze[0] * dir; P.mid = FEEL.daze[1] * dir; }
    else if (hit) { P.up = hit[0] * dir; P.mid = hit[1] * dir; }
    else if (stun) { const S = FEEL.sway; P.up = S[(Math.floor(t / (FEEL.swayT / S.length)) + e.id * 3) % S.length]; P.mid = Math.trunc(P.up / 2); }
    else P.up = FEEL.wake[Math.floor(W0 / FEEL.wakeStep + 1e-6)] || 0;
    return P;
  },
  bossPose(b) {
    const s = this.of(b), K = FEEL.boss, out = b.stun > 0 && BossDaze.fallT(b) < BOSS_DAZE.up + 0.25; if (!out) s.outAt = null; else if (s.outAt == null) s.outAt = this.t;   // out：暈條滿了倒下（姿勢在 char_art.js，這裡只管閉眼）
    const d = this.t - (s.down ? s.downAt : s.outAt);
    if (!s.down && !out) return { down: false, sink: 0, eye: this.t - s.upAt < K.eyeT ? K.eye : 1 };
    if (!s.down) return { down: true, sink: 0, eye: 0 };
    return { down: true, sink: d < K.dropT ? K.drop : K.rest + ((d - K.dropT) % K.breath >= K.breath / 2 ? 1 : 0), eye: 0 };
  },
  // 怪畫完記一張：被推得快時每 gap 秒留一個殘影
  saw(e, v, spr, face) {
    const s = this.of(e), g = s.ghosts[s.ghosts.length - 1];
    if (s.fast && (!g || this.t - g.t >= FEEL.ghost.gap - 1e-6)) s.ghosts.push({ x: v.x, y: v.y, spr, face, t: this.t });
  },
  drawGhosts(ctx, e) {
    const K = FEEL.ghost;
    for (const q of this.of(e).leap || []) { const a = LEAP.a[Math.floor((W.t - q.t) / LEAP.gap + 1e-6) - 1]; if (!a) continue; ctx.save(); upright(ctx, q.x, q.y); ctx.translate(q.x, q.y - q.up); ctx.scale(q.face, 1); ctx.globalAlpha = a; blitLean(ctx, q.spr, 0, 0, MOB_FX.col); ctx.restore(); }   // 衝、跳的殘影
    for (const g of this.of(e).ghosts) {
      const a = K.a[Math.floor((this.t - g.t) / K.gap + 1e-6) - 1]; if (!a) continue;   // 剛留下的還疊在身上，不畫
      ctx.save(); upright(ctx, g.x, g.y); ctx.translate(g.x, g.y); ctx.scale(g.face, 1); ctx.globalAlpha = a; blitLean(ctx, g.spr, 0, 0, K.col); ctx.restore();
    }
  },
  // 貼地：畫在站著的東西下面
  drawDust(ctx) {
    const D = FEEL.dust, PX = CFG.VIEW.worldPx, PY = PX * CFG.VIEW.tilt; ctx.save(); ctx.fillStyle = D.col;
    for (const q of this.dust) { const u = q.t / D.life; ctx.globalAlpha = u < 0.5 ? 1 : 2 * (1 - u); ctx.fillRect(q.x - D.size / 2 / PX, q.y - (D.size / 2 + D.up * u) / PY, D.size / PX, D.size / PY); }
    ctx.restore();
  },
  drawBits(ctx) {
    ctx.save();
    for (const q of this.bits) { const u = q.t / FEEL.bits.life, d = q.far * (1 - (1 - u) * (1 - u)), n = Math.max(1, Math.round(q.n * (u > 0.75 ? (1 - u) / 0.25 : 1))); bluntBit(ctx, q.x + Math.cos(q.a) * d, q.y + Math.sin(q.a) * d, q.h * (1 - u) + Math.sin(Math.PI * u) * q.hop, n, q.c, 1); }
    ctx.restore();
  },
};

// 怪的圖切三段錯開再貼（up、mid：圖上往右幾格）；col：整隻塗成一個顏色（殘影）。先在小畫布拼好再貼一次，段之間才不會有縫
let leanCv = null;
function blitLean(ctx, s, up, mid, col) {
  if (!up && !mid && !col) { blit(ctx, s, 0, 0); return; }
  const w = s.cv.width, h = s.cv.height, m = 4, P = CFG.VIEW.worldPx, foot = Math.min(h, s.ay);
  const y1 = Math.round(foot * (1 - FEEL.cut[1])), y2 = Math.round(foot * (1 - FEEL.cut[0]));
  if (!leanCv) leanCv = newCv(1, 1);
  if (leanCv.width < w + m * 2 || leanCv.height < h) { leanCv.width = Math.max(leanCv.width, w + m * 2); leanCv.height = Math.max(leanCv.height, h); }
  const g = leanCv.getContext('2d'); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, leanCv.width, leanCv.height);
  for (const [a, b, d] of [[0, y1, up], [y1, y2, mid], [y2, h, 0]]) if (b > a) g.drawImage(s.cv, 0, a, w, b - a, m + d, a, w, b - a);
  if (col) { g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, leanCv.width, leanCv.height); }
  const sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
  ctx.drawImage(leanCv, 0, 0, w + m * 2, h, -(s.ax + m) / P, -s.ay / P, (w + m * 2) / P, h / P); ctx.imageSmoothingEnabled = sm;
}
// 圖上離腳 y（世界單位，往上是負的）的點跟著哪一段歪幾格
const leanAt = (s, y, up, mid) => { const k = -y * CFG.VIEW.worldPx / s.ay; return k > FEEL.cut[1] ? up : k > FEEL.cut[0] ? mid : 0; };
