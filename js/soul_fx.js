// DECKSTRIKE · soul_fx.js：屍巫連著骷髏兵（畫面規範「屍巫連著骷髏兵」）：胸口一朵紫魂火；被打死時飛回屍巫，火到了屍巫才閃紫、歪一下、頭上跳紫數字
//   事件 soul { x, y 骷髏兵死在哪, id 屍巫, v 扣多少 }（sim.js kinHurt；這次扣血不發 num、不閃白）
'use strict';
const SOUL_ART = [['...L...', '..LL...', '..LML..', '.LMML..', '.LMWML.', '.LMWML.', '..LWL..'], ['...L...', '...LL..', '..LML..', '..LMML.', '.LMWML.', '.LMWML.', '..LWL..']], SOUL_C = { L: '#6a40a8', M: '#a878e8', W: '#f0e4ff' };
const SoulFx = {
  list: [], nums: new Map(), at: new Map(), tints: new Map(), FLY: 0.2,   // at：每隻屍巫最後畫在哪（被這朵火打死的那一下，火還沒到牠就不見了）
  reset() { this.list = []; this.nums.clear(); this.at.clear(); },
  art(ctx, x, y, k = 1, f = 0) { const G = k / CFG.VIEW.worldPx; ctx.fillStyle = '#0a0705'; const A = SOUL_ART[f]; for (let p = 0; p < 2; p++) A.forEach((row, j) => [...row].forEach((c, i) => { if (c === '.') return; if (!p) ctx.fillRect(x + (i - 4.5) * G, y + (j - 4.5) * G, 3 * G, 3 * G); else { ctx.fillStyle = SOUL_C[c]; ctx.fillRect(x + (i - 3.5) * G, y + (j - 3.5) * G, G, G); } })); },
  // 骷髏兵只有屍巫叫得出來：不用看 from（隊友電腦的快照沒有）
  onBones(ctx, e, v) { if (e.type !== 'bones' || e.spawnT > 0 || floorLook().boneEye) return; const s = monSprite(e.type, e.r, MON_STAND), G = 1 / CFG.VIEW.worldPx; this.art(ctx, v.x + (Math.cos(e.a) < 0 ? -1 : 1) * G, v.y - s.ay * 0.44 * G, 1, Math.floor(W.t * 5 + e.id) % 2); },
  add(ev) { if (ev.k === 'soul') this.list.push({ x: ev.x, y: ev.y, id: ev.id, v: ev.v, t: 0 }); },
  chest(id) { return this.at.get(id); },   // [x, 胸口 y, 頭頂 y]
  update(dt) {
    for (const e of W.enemies) if (e.type === 'lich') { const v = viewPos(e), h = monSprite(e.type, e.r, MON_STAND).ay / CFG.VIEW.worldPx / CFG.VIEW.tilt; this.at.set(e.id, [v.x, v.y - h * 0.5, v.y - h]); }
    for (const q of this.list) { const a = q.t; q.t += dt; const e = enemyById(q.id); if (a < this.FLY && q.t >= this.FLY) { if (e) Feel.hit(e, Math.atan2(e.y - q.y, e.x - q.x), 0); const n = this.nums.get(q.id); if (n && n.t < 0.6) { n.v += q.v; n.t = 0; } else this.nums.set(q.id, { v: q.v, t: 0 }); } }
    this.list = this.list.filter(q => q.t < 0.6); for (const [k, n] of this.nums) if ((n.t += dt) > 1) this.nums.delete(k);
  },
  // 火到的那 0.12 秒：整隻蓋一層紫
  tint(e, s) {
    if (!this.list.some(q => q.id === e.id && q.t >= this.FLY && q.t < this.FLY + 0.12)) return s;
    if (!this.tints.has(s)) { if (this.tints.size > 60) this.tints.clear(); const cv = newCv(s.cv.width, s.cv.height), g = cv.getContext('2d'); g.drawImage(s.cv, 0, 0); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.42; g.fillStyle = '#b890ff'; g.fillRect(0, 0, cv.width, cv.height); this.tints.set(s, Object.assign({}, s, { cv })); }
    return this.tints.get(s);
  },
  draw(ctx) {
    const G = 1 / CFG.VIEW.worldPx;
    for (const q of this.list) { const c = this.chest(q.id); if (!c) continue; const [X, Y] = c, x0 = q.x, y0 = q.y - 24, k = clamp(q.t / this.FLY, 0, 1), L = Math.hypot(X - x0, Y - y0), a = Math.atan2(Y - y0, X - x0), late = q.t - this.FLY;
      if (late < 0.2) pxStreak(ctx, x0, y0, a, 0, L * k, 4.2, 'lich', clamp(1 - late / 0.2, 0, 1) * 0.6 + 0.4);   // 魂火拖的尾巴
      if (late < 0) { const x = x0 + (X - x0) * k, y = y0 + (Y - y0) * k; ctx.save(); upright(ctx, x, y); this.art(ctx, x, y, 1.3, 0); ctx.restore(); continue; }
      const u = clamp(late / 0.3, 0, 1); if (u >= 1) continue; ctx.save(); upright(ctx, X, Y); pxRing(ctx, X, Y, 10 + 20 * Math.sqrt(u), 1 - u, 'lich', 2, 3, { up: 1 }); for (let i = 0; i < 8; i++) { const b = i * TAU / 8 + 0.3, r = 8 + 30 * (1 - (1 - u) ** 2), n = u < 0.5 ? 3 : 2; ctx.fillStyle = i % 2 ? '#a878e8' : '#f0e4ff'; ctx.fillRect(X + Math.cos(b) * r, Y + Math.sin(b) * r * 0.8 - 10 * u, n * G, n * G); } ctx.restore(); }
  },
  drawNum(ctx) {   // 紫數字：頭上，前面一朵小魂火；15 格高、直接打的照舊是白的
    const G = 1 / CFG.VIEW.worldPx; for (const [id, n] of this.nums) { const c = this.chest(id); if (!c) continue; const [X, , top] = c, s = popScale(n.t, 1.45), al = n.t < 0.7 ? 1 : 1 - (n.t - 0.7) / 0.3, y = top - 26 - 14 * (1 - (1 - clamp(n.t, 0, 1)) ** 2), h = 17 * G;
      ctx.save(); ctx.globalAlpha = al; upright(ctx, X, y); ctx.translate(X, y); ctx.scale(s, s); ctx.font = `900 ${h}px ${GAME_FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; const w = ctx.measureText(n.v).width, x0 = -(w + 9 * G) / 2; this.art(ctx, x0 + 2 * G, 0, 1.2, 0); ctx.lineJoin = 'round'; ctx.lineWidth = h / 4; ctx.strokeStyle = '#0a0705'; ctx.strokeText(n.v, x0 + 9 * G, 0); ctx.fillStyle = '#c79bff'; ctx.fillText(n.v, x0 + 9 * G, 0); ctx.restore(); }
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  },
};
