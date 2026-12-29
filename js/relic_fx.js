// DECKSTRIKE · relic_fx.js：地窖解鎖的新遺物在戰鬥裡的畫面（畫法 docs/畫面規範.md「地窖的新遺物」）
//   蟲卵：看狀態 W.grubs（id、s 誰的、x、y、a、t 活了幾秒、bt 離上次咬幾秒）；前 hatch 秒是蛋，之後是小蟲
//   巨蟲牙：事件 fang（s、x、y、a、n 幾根：碰到牆會少）衝刺停下的地方往前三根
//   招魂鈴：事件 soulbell（bell 是怪的搖鈴；s、x、y、t 無敵幾秒）本來要倒下那一下；無敵的圈畫面自己數
//   只畫，不改位置和傷害；隊友的一樣大一樣亮，只有震動不給
'use strict';
const GRUB = { hatch: 0.55, bite: 0.22, warn: 2 }, FANG = { at: [40, 80, 120], gap: 0.06, up: 0.08, hold: 0.32, down: 0.16, h: [32, 40, 48] }, BELL = { show: 1.15, swing: [0, 5, 0, -5, 0, 4, 0, -4, 0, 2, 0] };
// 蛋 18×17：E 亮 B 面 b 暗
const EGG_PIX = Array.from({ length: 17 }, (_, j) => { const v = (j + 0.5) / 17, w = 8.2 * Math.sqrt(Math.max(0, 1 - ((v - 0.56) / 0.57) ** 2)) * (v < 0.56 ? 0.9 + 0.18 * v : 1); return Array.from({ length: 18 }, (_, i) => (Math.abs(i - 8.5) > w ? '.' : i > 11 + (v < 0.3 ? 1 : 0) || v > 0.86 ? 'b' : i < 6 && v > 0.2 && v < 0.45 ? 'E' : 'B')).join(''); });
const EGG_PAL = { E: '#fffaf0', B: '#f3e6cc', b: '#b8a88c' };
// 冒出來 → 搖兩下、裂縫透自己的顏色 → 上半掀開
function drawEgg(ctx, x, y, t, col) {
  const G = 1 / CFG.VIEW.worldPx, up = Math.round(17 * clamp(t / 0.12, 0, 1)), sh = t > 0.15 && t < 0.42 ? [0, 2, 0, -2][Math.floor(t * 28) % 4] : 0, op = Math.round(4 * clamp((t - 0.42) / 0.13, 0, 1)), cr = t > 0.28;
  pxShadow(ctx, x + 2, y, 15, 6); ctx.save(); upright(ctx, x, y);
  if (op < 4) blit(ctx, spriteOf(`egg|${up}|${cr ? 1 : 0}|${op}|${col}`, 34, g => { const { R } = obsPen(g, objLook()); EGG_PIX.slice(0, up).forEach((r, j) => [...r].forEach((c, i) => { const f = EGG_PAL[c]; if (!f) return; const cut = 8 + [1, 0, -1, 0][i % 4], top = j < cut; if (op > 2 && !top && j < 9) return; R(i - 9 + (top ? op * 2 : 0), j - up + 1 - (top ? op * 3 : 0), 1, 1, cr && j === cut ? col : f); })); }), x + sh * G, y);
  ctx.restore();
}
// 小蟲：身體是主人的顏色、臉是骨白小頭骨（怪的屍蟲是白身體紅眼）；bite 0～1 撲出去再縮回來
function drawGrub(ctx, x, y, a, t, bite, col) {
  const G = 1 / CFG.VIEW.worldPx, face = Math.cos(a) < 0 ? -1 : 1, b = bite > 0.3, fr = Math.floor(t * 9) % 4, X0 = x + Math.cos(a) * 14 * bite, Y0 = y + Math.sin(a) * 14 * bite, c = mixHex(col, '#d8ccb4', 0.12), h = mixHex(col, '#ffffff', 0.45), l = mixHex(col, '#120c0a', 0.45);
  pxShadow(ctx, X0 + 2, Y0 + 1, 22, 7); glow(ctx, X0, Y0 - 5, col, 32, 0.16);
  ctx.save(); upright(ctx, X0, Y0); if (face < 0) { ctx.translate(X0, 0); ctx.scale(-1, 1); ctx.translate(-X0, 0); }
  blit(ctx, spriteOf(`grub|${col}|${b ? 'b' : fr}`, 36, g => { const { R } = obsPen(g, objLook()), w = [0, 1, 3, 1], q = fr === 2 && !b ? 1 : 0;
    (b ? [-20, -13, -6, 1] : [-17 + 3 * q, -11 + 2 * q, -5 + q, 1]).forEach((X, i) => { const H = [8, 11, 13, 13][i], Y = -H - (b ? 0 : w[(fr + i) % 4]); R(X + 1, Y, 6, 1, h); R(X, Y + 1, 8, H - 2, c); R(X + 1, Y + 1, 3, 3, h); R(X, Y + H - 4, 8, 3, l); R(X + 1, Y + H - 1, 6, 1, l); R(X, Y + 2, 1, H - 5, l); });
    const X = b ? 10 : 7, Y = -15; R(X + 1, Y, 9, 1, '#fff6e2'); R(X, Y + 1, 12, 9, '#f3e6cc'); R(X, Y + 1, 2, 9, '#b8a88c'); R(X + 1, Y + 10, 9, 1, '#b8a88c'); R(X + 3, Y + 3, 3, 4, '#0a0705'); R(X + 8, Y + 3, 3, 4, '#0a0705');
    if (b) { R(X + 9, Y + 8, 5, 5, '#0a0705'); R(X + 11, Y + 7, 3, 2, '#fff6e2'); R(X + 9, Y + 12, 5, 2, '#fff6e2'); R(X + 13, Y + 10, 1, 2, '#fff6e2'); } else { R(X + 7, Y + 8, 1, 3, '#0a0705'); R(X + 4, Y + 11, 6, 2, '#d8ccb4'); } }), X0, Y0);
  ctx.restore();
}
// 一根牙：f 往哪邊歪（-1、0、1）、k 冒出來幾成
const fangSpr = (H, k, f) => spriteOf(`fang|${H}|${k}|${f}`, 76, g => { const { R } = obsPen(g, objLook()), n = Math.round(H * k);
  for (let j = 0; j < n; j++) { const v = j / H, w = Math.max(1, Math.round(7.5 * Math.pow(Math.min(1, v + 0.04), 0.62))), cx = Math.round(f * (1 - v) ** 2 * 11), y = j - n, root = j > H - 8, s = Math.max(1, Math.round(w * 0.6)); R(cx - w, y, 2 * w, 1, root ? '#8a6642' : '#f3e6cc'); R(cx - w, y, Math.max(1, w >> 1), 1, root ? '#b08a5c' : '#fffaf0'); R(cx + w - s, y, s, 1, root ? '#5a4430' : '#b8a88c'); if (!root && j % 7 === 5 && w > 3) R(cx - 1, y, 3, 1, '#d8ccb4'); } });
const fangK = q => (q < 0 ? 0 : q < FANG.up ? clamp(q / FANG.up, 0.3, 1) : q < FANG.up + FANG.hold ? 1 : clamp(1 - (q - FANG.up - FANG.hold) / FANG.down, 0, 1));
function drawFang(ctx, x, y, i, q, f) {
  const G = 1 / CFG.VIEW.worldPx, k = Math.ceil(fangK(q) * 5) / 5; if (!k) return; ctx.save(); upright(ctx, x, y); blit(ctx, fangSpr(FANG.h[i], k, f), x, y + 2 * G);
  blit(ctx, spriteOf('fdirt', 20, g => { const { R } = obsPen(g, objLook()); for (const [a, b, w, h] of [[-11, -4, 6, 5], [-7, -2, 6, 4], [4, -4, 7, 5], [1, -2, 5, 4], [-3, -1, 6, 3]]) { R(a, b, w, h, DIRT[1]); R(a, b, w, 1, DIRT[3]); } }), x, y + 3 * G);   // 牙根翻起來的土
  if (q < 0.35) for (let j = 0; j < 7; j++) { const u = q / 0.35; ctx.fillStyle = DIRT[j % 2 ? 3 : 2]; ctx.fillRect(x + (j - 3) * 9 * u * G, y - Math.sin(u * Math.PI) * (16 + 9 * hash2(j, i, 4)) * G, 3 * G, 3 * G); }
  ctx.restore();
}
const RELIC_FX = {
  fang: {
    life: () => FANG.gap * 2 + FANG.up + FANG.hold + FANG.down + 0.05,
    ground(ctx, q) { q.P.forEach((v, i) => { const t = q.t - i * FANG.gap; if (t <= 0) return; const r = 30 * clamp(t / 0.14, 0, 1), f = t < 0.4 ? 1 : 1 - (t - 0.4) / 0.2; if (f > 0) pxCracks(ctx, v.x, v.y, 30, (dx, dy) => r - rad(dx, dy), 'ash', f * 0.6, { k: q.id + i, a: 0, arc: TAU }); if (fangK(t)) pxShadow(ctx, v.x + 4, v.y + 1, 13, 6); }); },
    stand(ctx, q, list) { q.P.forEach((v, i) => { const t = q.t - i * FANG.gap; if (t > 0) list.push([v.y, () => drawFang(ctx, v.x, v.y, i, t, q.f)]); }); },
  },
  // 魂往身上收 → 兩圈藍波推出去；頭上的鈴左右盪，寫「招魂鈴」
  bell: {
    life: () => BELL.show,
    ground(ctx, q) { const { x, y } = altSeen(q.p);
      for (const at of [0.1, 0.38]) { const k = (q.t - at) / 0.5; if (k > 0 && k < 1) { const r = 20 + 130 * (1 - (1 - k) ** 2); pxRing(ctx, x, y, r, 1 - k, '#4fa3ff', 5, at * 10, { k: q.id + at }); pxRing(ctx, x, y, r * 0.72, (1 - k) * 0.7, '#8fd8ff', 2, 3, { k: q.id + at + 'b' }); } }
      glow(ctx, x, y - 20, '#4fa3ff', 90, 0.2 * (1 - q.t / BELL.show));
      for (let i = 0; i < 12; i++) { const k = clamp((q.t - 0.02 - (i % 4) * 0.03) / 0.34, 0, 1), a = i / 12 * TAU, r = 70 * (1 - k * k); if (k > 0 && k < 1) pxStreak(ctx, x + Math.cos(a) * r, y - 14 + Math.sin(a) * r, a, 0, 16, 3, '#8fd8ff', 1); } },
    top(ctx, q, G) { const { x, y } = altSeen(q.p), t = q.t, a = Math.ceil(4 * clamp(t / 0.06, 0, 1) * clamp((BELL.show - t) / 0.2, 0, 1)) / 4, n = Math.floor(t * 16), sw = BELL.swing[n] || 0, y0 = y - (92 + (t < 0.06 ? 8 : 0)) * G; ctx.save(); upright(ctx, x, y); ctx.globalAlpha = a;
      blit(ctx, spriteOf(`bigbell|${sw}`, 40, g => BELL_PIX.forEach((r, j) => { const o = Math.round(sw * (j - 1) / 11); [...r].forEach((c, i) => { const f = RELIC_PAL[c]; if (f) { g.fillStyle = f; g.fillRect((i * 2 - 14 + (j > 11 ? Math.round(-o / 2) : o)) * G, j * 2 * G, 2 * G, 2 * G); } }); }), { raw: true }), x, y0);
      if (t > 0.1 && t < 0.8) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { ctx.fillStyle = i ? '#4fa3ff' : '#dff0ff'; ctx.fillRect(x + (s * (22 + i * 5 + n % 3 * 3) - 1) * G, y0 + (10 + i * 2) * G, 2 * G, (12 - i * 3) * G); }
      if (t > 0.12) { ctx.font = '900 22px ' + GAME_FONT; ctx.textAlign = 'center'; ctx.lineWidth = 5; ctx.strokeStyle = '#0a0705'; ctx.strokeText('招魂鈴', x, y0 - 8 * G); ctx.fillStyle = '#8fd8ff'; ctx.fillText('招魂鈴', x, y0 - 8 * G); } ctx.restore(); },
  },
  // 無敵：腳下的圈剩多長＝還剩多久，三團魂火繞著（跟人排前後）；最後 0.4 秒閃
  guard: {
    life: q => q.T, off: q => q.p.down || q.p.gone || (q.T - q.t < 0.4 && Math.floor((q.T - q.t) * 14) % 2 === 1),
    ground(ctx, q) { if (this.off(q)) return; const { x, y } = altSeen(q.p); pxGauge(ctx, x, y, 34, 1 - q.t / q.T, '#4fa3ff', 3, { k: q.id }); glow(ctx, x, y - 14, '#4fa3ff', 46, 0.14); },
    stand(ctx, q, list) { if (this.off(q)) return; const v = altSeen(q.p), P = CFG.VIEW.worldPx; for (let i = 0; i < 3; i++) { const a = q.t * 3.4 + i * TAU / 3, x = v.x + Math.cos(a) * 32, y = v.y + Math.sin(a) * 32; list.push([y, () => { ctx.save(); upright(ctx, x, y); blit(ctx, flameSprite(4, 10, animF(8, 8, i), BELL_FIRE, 'bell'), x, y - 14 / P); ctx.restore(); }]); } },
  },
  // 咬到的那一下、蛋裂開、時間到散掉
  bite: { life: () => 0.2, top(ctx, q) { const k = q.t / 0.2; for (const s of [-1, 1]) pxStreak(ctx, q.x + Math.cos(q.a + s * 1.57) * 9 * (1 - k), q.y + Math.sin(q.a + s * 1.57) * 9 * (1 - k), q.a, -9, 9, 3, '#d8ccb4', 1 - k * 0.6); pxRing(ctx, q.x, q.y, 6 + 14 * k, 1 - k, q.col, 2, 1, { k: q.id }); } },
  pop: { life: () => 0.3, ground(ctx, q) { const k = q.t / 0.3; pxRing(ctx, q.x, q.y - 4, 10 + 26 * k, 1 - k, q.col, 2, 1, { k: q.id }); } },
};
const BELL_FIRE = ['#1d3f66', '#2f6ea8', '#4fa3ff', '#8fd8ff', '#f2fbff'];
const RelicFx = {
  on: [], n: 0, gr: new Map(),   // gr：小蟲 id → 畫面上的位置、演過什麼
  reset() { this.on = []; this.gr.clear(); },
  put(k, o) { this.on.push(Object.assign({ k, t: 0, id: 'rel' + ++this.n }, o)); },
  add(ev) {
    if (ev.k !== 'fang' && ev.k !== 'soulbell') return; const p = playerBySlot(ev.s), own = ev.s === Net.mySlot; if (!p || !roomHere(p.room)) return;
    if (ev.k === 'fang') { const c = Math.cos(ev.a), s = Math.sin(ev.a); this.put('fang', { f: Math.abs(c) < 0.2 ? 0 : Math.sign(c), P: FANG.at.slice(0, ev.n || 3).map(d => ({ x: ev.x + c * d, y: ev.y + s * d })) }); if (own) FinFx.jolt(4, 'a', ev.a); }
    if (ev.k === 'soulbell') { this.on = this.on.filter(q => q.p !== p); this.put('bell', { p }); this.put('guard', { p, T: ev.t }); if (own) FinFx.jolt(8, 'd'); }
  },
  update(dt) {
    for (const q of this.on) q.t += dt; this.on = this.on.filter(q => q.t < RELIC_FX[q.k].life(q));
    const live = new Set(); for (const m of W.grubs || []) {
      const p = playerBySlot(m.s); if (!p) continue; live.add(m.id); let q = this.gr.get(m.id); if (!q) this.gr.set(m.id, q = { t: m.t, bt: m.bt });
      const v = R.eased('g' + m.id, m.x, m.y, dt), far = Math.hypot(v.x - (q.x ?? v.x), v.y - (q.y ?? v.y)); if (far > 0.2) q.w = (q.w || 0) + dt; Object.assign(q, { x: v.x, y: v.y, a: m.a, col: p.color, m, show: roomHere(p.room) });
      if (q.show && q.t < GRUB.hatch && m.t >= GRUB.hatch) this.put('pop', { x: v.x, y: v.y, col: p.color });
      if (q.show && m.t >= GRUB.hatch && m.bt < q.bt) this.put('bite', { x: v.x + Math.cos(m.a) * 28, y: v.y + Math.sin(m.a) * 28 - 12, a: m.a, col: p.color });
      q.t = m.t; q.bt = m.bt;
    }
    for (const [k, q] of this.gr) if (!live.has(k)) { if (q.show) this.put('pop', q); this.gr.delete(k); }
  },
  draw(ctx, ground) { const G = 1 / CFG.VIEW.worldPx; for (const q of this.on) { const S = RELIC_FX[q.k]; if (S[ground ? 'ground' : 'top']) { ctx.save(); S[ground ? 'ground' : 'top'](ctx, q, G); ctx.restore(); } } },
  stand(ctx, list) {
    for (const q of this.on) if (RELIC_FX[q.k].stand) RELIC_FX[q.k].stand(ctx, q, list);
    for (const q of this.gr.values()) if (q.show) { const { x, y, m } = q, left = m.life ? m.life - m.t : 9; if (left < GRUB.warn && Math.floor(left * 8) % 2) continue;
      list.push([y, () => (m.t < GRUB.hatch ? drawEgg(ctx, x, y, m.t, q.col) : drawGrub(ctx, x, y, q.a, q.w || 0, m.bt < GRUB.bite ? Math.sin(Math.PI * m.bt / GRUB.bite) : 0, q.col))]); }
  },
};
