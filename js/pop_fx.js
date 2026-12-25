// DECKSTRIKE · pop_fx.js：祕術師的引爆（畫面規範「引爆」）：毒滿 10 層的字條、滿層那隻炸得比較大
//   滿幾層看右鍵的 full（chars.js）；事件 pop { id, x, y, n 幾層, full 滿了, i 再一次的第幾次, q 裂地炸開 }、popcrack { id, x, y, full, t 幾秒後炸 }；數字（num）帶 pop：1 引爆、2 滿層
'use strict';

const PopFx = {
  list: [], seen: new Map(), t: 0,   // seen：哪幾隻滿了、什麼時候滿的（只在滿的那一下跳一次）
  reset() { this.list = []; this.seen.clear(); },
  full(e) { const me = playerBySlot(Net.mySlot), f = me && !me.down && CHARS[me.char].rmb.full; return !!f && e.poison >= f; },   // 只有自己是祕術師才算
  // 一隻炸一下：沒滿的小小一圈；滿的才有裂痕、往上噴；連炸（i 第幾次）越來越小、只有圈和三道；裂地炸開（q）最大
  add(ev) {
    if (ev.k === 'popcrack') { this.list.push({ k: 'crack', id: ev.id, x: ev.x, y: ev.y, full: ev.full, t: 0, T: ev.t, n: this.id = (this.id || 0) + 1 }); return; }
    if (ev.k !== 'pop') return; const lite = ev.full && !ev.i && this.list.filter(q => q.k === 'big' && q.full && q.t < 0.03 && !q.lite).length >= 3 ? 1 : 0;   // 同一下最多三隻畫大的，其他滿的收小，混戰才看得到怪
    const r = (ev.full ? (lite ? 46 : 74) : 34) * (ev.i ? 0.72 - 0.08 * (ev.i - 1) : ev.q ? 1.12 : 1);
    this.list.push({ k: ev.full && !ev.i || ev.q ? 'big' : 'small', full: ev.full, lite, i: ev.i || 0, x: ev.x, y: ev.y, r, t: 0, T: 0, n: this.id = (this.id || 0) + 1 });
    FinFx.drops(ev, ev.full ? (ev.i || lite ? 5 : 16) : ev.i ? 2 : 5, [STATUS_C.poison, '#4a9a2a', '#c8ff9a']); Fx.shake = Math.max(Fx.shake, ev.full ? (ev.i ? 4 : 11) : 5);
  },
  update(dt) { this.t += dt; for (const q of this.list) q.t += dt; this.list = this.list.filter(q => q.t < (q.T || 0) + (q.k === 'big' ? 0.55 : q.k === 'small' ? 0.32 : 0)); for (const id of this.seen.keys()) { const e = enemyById(id); if (!e || !this.full(e)) this.seen.delete(id); } },
  // 字條：滿了＝整塊毒綠、黑字；現在按得到（go）再長一圈尖角。x 中心、top 字條底、w 寬
  chip(ctx, e, text, x, top, w, go) {
    if (!this.seen.has(e.id)) this.seen.set(e.id, this.t); const G = 1 / CFG.VIEW.worldPx, H = 16, cy = top - 6, s = popScale(this.t - this.seen.get(e.id)), T = (px, py, a, b, h) => { ctx.save(); ctx.translate(px, py); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(-b, 0); ctx.lineTo(b, 0); ctx.lineTo(0, -h); ctx.closePath(); ctx.fill(); ctx.restore(); };
    ctx.save(); ctx.translate(x, cy); ctx.scale(s, s); w /= 2; const h = H / 2 + G;
    if (go) for (const [c, k] of [[INK, 2.6 * G], ['#f3e6cc', 0]]) { ctx.fillStyle = c; for (const i of [-1, 0, 1]) { T(i * w * 0.62, -h, i * 0.35, 5 * G + k, (i ? 6 : 9) * G + k); T(i * w * 0.62, h, Math.PI - i * 0.35, 5 * G + k, 5 * G + k); } for (const i of [-1, 1]) T(i * w, 0, i * Math.PI / 2, 5 * G + k, 7 * G + k); }
    ctx.fillStyle = INK; ctx.fillRect(-w - 2 * G, -h - G, 2 * w + 4 * G, 2 * h + 2 * G); if (go) { ctx.fillStyle = '#f3e6cc'; ctx.fillRect(-w - G, -h, 2 * w + 2 * G, 2 * h); }
    ctx.fillStyle = STATUS_C.poison; ctx.fillRect(-w, -h + G, 2 * w, 2 * h - 2 * G); ctx.fillStyle = INK; ctx.font = '900 14px ' + GAME_FONT; ctx.fillText(text, 0, 0.8); ctx.restore(); ctx.font = '700 13px ' + GAME_FONT;
  },
  draw(ctx, ground) {
    const G = 1 / CFG.VIEW.worldPx; ctx.save(); if (ground && (W.tele.length || W.boss && W.boss.hp > 0)) ctx.globalAlpha = 0.45;   // 有紅圈、打王：地上的綠光淡一半，紅的才看得清楚
    for (const q of this.list) {
      const id = 'pop' + q.n, ramp = 'poison';
      if (q.k === 'crack') { const e = enemyById(q.id), v = e ? viewPos(e) : q, u = Math.min(1, q.t / q.T); if (ground) { pxSplit(ctx, v.x, v.y, (q.full ? 44 : 26) * G * (0.35 + 0.65 * u), 0.05, ramp, q.full ? 7 : 5, { k: id + 's' }); pxDots(ctx, v.x, v.y, (q.full ? 83 : 38), ramp, 0.35 + 0.5 * u, 6, 4, { k: id + 'd' }); } continue; }   // 裂地：腳下先裂開，時間到才炸；跟著怪
      const k = 1 - (1 - Math.min(1, q.t / 0.16)) ** 2, D = q.k === 'big' ? 0.55 : 0.32, f = q.t < D * 0.5 ? 1 : 1 - (q.t - D * 0.5) / (D * 0.5);
      if (ground) {
        if (q.k === 'small') { pxRing(ctx, q.x, q.y, q.r * (0.4 + 0.6 * k), f, ramp, q.full ? 5 : 3, 5 + q.i, { k: id + 'r' }); continue; }
        if (q.full && !q.lite) pxSplit(ctx, q.x, q.y, 52 * G, q.t / 0.55, ramp, 8, { k: id + 's' });
        if (q.t < 0.18 && !q.lite) pxRing(ctx, q.x, q.y, q.r * 0.5 * k, 0.8, ramp, q.r * 0.5 * CFG.VIEW.worldPx * 1.2, 3, { k: id + 'f' });
        pxRing(ctx, q.x, q.y, q.r * (0.4 + 0.6 * k), f, ramp, q.lite ? 5 : q.full ? 8 : 5, 7, { k: id + 'r' });
      } else if (q.t < 0.3 && q.full) {   // 往上噴：滿的七道、連炸三道
        ctx.save(); upright(ctx, q.x, q.y); const u = q.t / 0.3, m = q.i || q.lite ? 3 : 7, z = q.i || q.lite ? 0.6 : 1; for (let i = 0; i < m; i++) { const a = -Math.PI * (0.1 + 0.8 * i / (m - 1)), L = (i % 2 ? 58 : 84) * G * z * (1 - (1 - u) ** 3); pxStreak(ctx, q.x + Math.cos(a) * L * u * 0.7, q.y - 14 * G + Math.sin(a) * L * u * 0.7, a, 0, L * (1 - u * 0.6), (i % 2 ? 5 : 7) * G * z * (1 - u), ramp, 1, { up: 1, k: id + 'u' + i }); } ctx.restore();
      }
    }
    ctx.restore();
  },
};
