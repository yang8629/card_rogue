// DECKSTRIKE · tomb_fx.js：第 3 層「王陵」的怪和墓王的樣子
//   現在是先代替的：身體借別隻的圖（BORROW），預兆照規則的形狀（tomb_foes.js 的 warnOf）直接畫紅色。等遊戲視覺的稿定了，換掉這個檔的畫法就好，規則不用動
'use strict';
// 新的怪 → 先借誰的圖
const BORROW = { chained: 'bones', lamp: 'bell', spear: 'bones', pike: 'egg', general: 'butcher', skull: 'egg', casket: 'horn' };
for (const k in BORROW) { const b = BORROW[k]; MON_LOOK[k] = Object.assign({}, MON_LOOK[b]); PIX_MON[k] = PIX_MON[b]; PIX_SIZE[k] = PIX_SIZE[b]; }

const TombFx = {
  // 規則的形狀 → 紅色預兆（畫在地上）
  warn(ctx, L) {
    for (const s of L) {
      const k = clamp(1 - s.left / s.dur, 0, 1);
      if (s.k === 'c') tele(ctx, k, s.left, z => { ctx.beginPath(); ctx.arc(s.x, s.y, s.r * z, 0, 7); });
      else if (s.k === 'f') tele(ctx, k, s.left, z => wedge(ctx, s.x, s.y, s.a, s.r * z, s.arc));
      else if (s.k === 'l') { ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.a); tele(ctx, k, s.left, teleRect(ctx, s.len, s.w / 2)); ctx.restore(); }
      else { ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.a); tele(ctx, k, s.left, z => { ctx.beginPath(); ctx.rect(0, -s.half, s.go * z, s.half * 2); }); ctx.restore(); }
    }
  },
  foe(ctx, e) {
    this.warn(ctx, warnOf(e));
    if (e.type === 'chained') { const m = e.mate && enemyById(e.mate); if (m && e.id < m.id) { const a = viewPos(e), b = viewPos(m), hot = e.st === 'wind' || e.st === 'act'; this.line(ctx, a, b, hot ? '#ff3c5a' : '#8a8a8a', 14); } }
    if (e.type === 'lamp' && e.st === 'chant') this.line(ctx, viewPos(e), { x: e.tx, y: e.ty }, '#8fdcc8', 16);
    if (e.type === 'spear' && (e.st === 'throw' || e.st === 'back')) { const a = e.st === 'throw' ? e.a : Math.atan2(e.y - e.ty, e.x - e.tx); this.line(ctx, { x: e.tx, y: e.ty }, { x: e.tx - Math.cos(a) * 34, y: e.ty - Math.sin(a) * 34 }, '#e8dcc0', 12); }
  },
  line(ctx, a, b, c, up) { const h = up / CFG.VIEW.tilt; ctx.lineWidth = 4 / CFG.VIEW.worldPx; ctx.strokeStyle = INK; for (const w of [6, 3]) { ctx.lineWidth = w / CFG.VIEW.worldPx; ctx.beginPath(); ctx.moveTo(a.x, a.y - h); ctx.lineTo(b.x, b.y - h); ctx.stroke(); ctx.strokeStyle = c; } },
  // 墓王：這招的預兆＋影子（先畫一個暗藍的人形圈）＋月牙
  king(ctx, b) {
    if (!(b.stun > 0)) this.warn(ctx, WARN.boss(b)); this.warn(ctx, echoWarn());
    if (W.echo && W.echo.L[0]) { const q = W.echo.L[0]; ctx.globalAlpha = 0.6; ctx.fillStyle = '#20264a'; ctx.beginPath(); ctx.ellipse(q.x, q.y - 60, 30, 74, 0, 0, 7); ctx.fill(); ctx.strokeStyle = '#8fa0f0'; ctx.lineWidth = 3 / CFG.VIEW.worldPx; ctx.stroke(); ctx.globalAlpha = 1; }
    for (const o of W.moons || []) { ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.a); ctx.strokeStyle = '#ff3c5a'; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(-o.half * 0.8, 0, o.half * 1.28, -0.88, 0.88); ctx.stroke(); ctx.strokeStyle = '#ffd8dc'; ctx.lineWidth = 4; ctx.stroke(); ctx.restore(); }
  },
  // 魂火：剩越少越小，踩著的時候一圈往內縮
  souls(ctx) {
    for (const s of W.souls || []) { const T = ENEMIES.lamp; pxRing(ctx, s.x, s.y, T.fireR, 0.7, 'lich', 2, s.id, { k: 'so' + s.id }); efxFlame(ctx, s.x, s.y, 14, 12 + 16 * (1 - s.t / s.life), s.id); if (s.step > 0) pxRing(ctx, s.x, s.y, T.fireR * (1 - s.step / T.stamp) + 4, 1, 'ash', 3, s.id, { k: 'sp' + s.id }); }
  },
  // 矛斷、頭破、碑碎：跟撞碎障礙物一樣重
  crush(ev) {
    const F = RUBBLE.fly, L = FLOOR_LOOK[Run.floor % FLOOR_LOOK.length];
    for (let i = 0; i < F.n; i++) { const a = rand(0, 7), v = rand(F.sp * 0.3, F.sp); Fx.chunks.push({ x: ev.x, y: ev.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, z: 10, vz: F.g * F.up, t: 0, n: 3 + i % 3, color: i % 2 ? L.face : L.rim }); }
    Fx.ring(ev.x, ev.y, 14, 40, 0.35, '#cdbb9c', 5); Fx.shake = Math.max(Fx.shake, 5);
  },
};
