// DECKSTRIKE · ult_fx.js：角色大招的畫面（規則 ult.js；畫法 docs/畫面規範.md「角色大招」）
//   收事件：ult 放了 → 照自己的時鐘演；ultcut 千刃每一刀；ultstop／ultend 最重的那一下到了（畫面等它，不會自己先演）；ultblock 不動擋到
//   定格：放的人的大招停 CFG.ULT.stop 秒（u.hold）；多人被打中的怪畫在原地、發白，再 back 秒補回真的位置（held）。單人整個世界停在 main.js
//   只改畫面：位置、出招、紅色預兆、隊友、子彈照常走；出招判定用沒定住的位置（main.js 的 W.viewPos）
'use strict';

// 半徑、秒數從 chars.js 的 ult 來，這裡只加畫面自己的
const ULT = (() => { const U = c => CHARS[c].ult, b = U('blade'), g = U('great'), a = U('alch'), k = U('guard'), n = U('gunner'), m = U('medic'), d = U('digger'); return {
  blade: { r: b.r, cuts: b.n, end: b.at + b.t / b.n * (b.n - 1) },
  great: { L: g.len, w: g.width, wind: g.at - 0.1, fall: 0.1, up: 128 },   // fall 最後 0.1 秒劈下來；up 舉起來幾格長（不超出畫面）
  alch: { r: a.r, wind: a.at, grow: 0.35 },
  guard: { r: k.r, wind: k.at, hold: k.wall },
  gunner: { r: n.r, wind: n.at, rain: n.t, ticks: n.n },
  medic: { r: m.r, wind: m.at, rise: m.rise },
  digger: { r: d.r, wind: d.at, open: 0.15, shut: 0.45, bury: d.bury },
}; })();
const UltFx = {
  held: new Map(),   // 怪的畫面代號（viewKey）→ { x, y, t 過了幾秒 }
  on: [], id: 0,
  reset() { this.held.clear(); this.on = []; UltMeter.reset(); },
  of(s) { for (let i = this.on.length; i--;) if (this.on[i].s === s) return this.on[i]; return null; },
  add(ev) {
    if (ev.k === 'ult') {
      const p = playerBySlot(ev.s); if (!p) return; const self = ['alch', 'guard', 'medic'].includes(p.char); Fx.banners = Fx.banners.filter(b => b.who !== ev.s);   // 倒地自己放復甦：收掉「倒地」那條
      this.on = this.on.filter(u => u.s !== ev.s); this.on.push({ U: ultOf(p), t: 0, late: 0, done: {}, ids: [], cuts: [], bl: [], id: ++this.id, s: ev.s, ch: p.char, col: p.color, x0: ev.x, y0: ev.y, x: self ? ev.x : ev.tx, y: self ? ev.y : ev.ty, a: Math.atan2(ev.ty - ev.y, ev.tx - ev.x), up: p.char === 'medic' ? W.players.filter(q => q.down && !q.gone).map(q => q.slot) : [] }); return;
    }
    const u = this.of(ev.s); if (!u && ev.k !== 'ultstop') return;
    if (ev.k === 'ultcut') u.cuts[ev.i] = { id: ev.id, x: ev.x, y: ev.y, at: u.t };
    if (ev.k === 'ultblock') this.block(u, ev);
    if (ev.k === 'ultend' && u.ch !== 'gunner') this.go(u);   // 箭雨的 ultend 是開始下的時候
    if (ev.k === 'ultstop') {
      if (u) { u.ids = ev.ids || []; this.go(u); u.hold = CFG.ULT.stop; }
      if (Net.active()) for (const id of ev.ids || []) { const e = enemyById(id), k = e && viewKey(e); if (e && !this.held.has(k)) { const v = viewPos(e); this.held.set(k, { x: v.x, y: v.y, t: 0 }); } }   // 已經定住的不加長（兩個人同時放）
    }
  },
  v: (u, k) => { const f = ULT_FX[u.ch][k]; return typeof f === 'function' ? f(u) : f; },   // wait、life：10 級會變長的寫成 u => …
  // 最重的那一下到了：畫面跳到剛打到的樣子
  go(u) { const w = this.v(u, 'wait'); if (u.go) return; u.go = 1; if (u.t < w + 0.02) u.t = w + 0.02; },
  // 擋到一下：從哪邊來的事件沒說，看離那個人最近的子彈、怪在哪邊
  block(u, ev) {
    const v = ultV(u), near = [...W.eb, ...W.enemies.filter(e => !e.dead), ...(W.boss && W.boss.hp > 0 ? [W.boss] : [])].sort((a, b) => dist(a, ev) - dist(b, ev))[0], q = near && dist(near, v) > 20 ? near : ev; ULT_FX.guard.block(u, Math.atan2(q.y - v.y, q.x - v.x) || 0);
  },
  update(dt) {
    const K = CFG.ULT; for (const [k, h] of this.held) if ((h.t += dt) >= K.stop + K.back) this.held.delete(k);
    for (const u of this.on) {
      const S = ULT_FX[u.ch], p = playerBySlot(u.s); if (!p || p.gone || (u.ch === 'guard' && p.down)) { u.t = 99; continue; }
      if (u.ch === 'great' && u.t < ULT.great.wind) u.a = p.aim;   // 舉劍的時候還可以轉
      if (u.hold > 0) { u.hold -= dt; S.step(u); continue; }
      if (!u.go && u.t + dt > this.v(u, 'wait') && (u.late += dt) < 0.6) u.t = this.v(u, 'wait'); else u.t += dt;   // 隊友那台事件晚到：等一下；等不到就照演
      S.step(u);
    }
    this.on = this.on.filter(u => u.t < this.v(u, 'life')); UltMeter.update();
  },
  at(key, v) {
    const h = this.held.get(key), K = CFG.ULT; if (!h) return v;
    const k = clamp((h.t - K.stop) / K.back, 0, 1); return { x: h.x + (v.x - h.x) * k, y: h.y + (v.y - h.y) * k, sp: v.sp };
  },
  white(e) { const h = this.held.get(viewKey(e)); return !!h && h.t < CFG.ULT.stop; },
  once(u, k) { if (u.done[k]) return false; return (u.done[k] = true); },
  jolt(u, n, to, a) { FinFx.jolt(u.s === Net.mySlot ? n : n * 0.3, to, a); },   // 震動：放的人全部，隊友三成
  al: u => (u.s === Net.mySlot ? 1 : 0.6),   // 隊友的淡一點
  busy(s) { const u = this.of(s); return !!u && u.t < ULT_FX[u.ch].busy; },   // 大招中：不畫下一張牌
  merge(id) { return this.on.some(u => u.ch === 'blade' && u.cuts.some(c => c && c.id === id)) ? 0.35 : CFG.VIEW.numMerge; },   // 同一隻怪挨的好幾刀加進同一個數字
  hidden(p) { return this.on.some(u => { const S = ULT_FX[u.ch]; return (u.s === p.slot && S.hide && S.hide(u)) || (S.hides && S.hides(u, p)); }); },
  pose(p) { const u = this.of(p.slot); return u && ULT_FX[u.ch].pose ? ULT_FX[u.ch].pose(u) : null; },
  sink(e) { let k = 0; if (e.buried > 0) for (const u of this.on) if (u.ch === 'digger') k = Math.max(k, ULT_FX.digger.sink(u, e)); return k; },   // 掉進大墳多深 0～1（1＝看不到了）
  stand(ctx, list) { for (const u of this.on) if (ULT_FX[u.ch].stand) ULT_FX[u.ch].stand(u, { push: ([y, f]) => list.push([y, () => f(ctx)]) }); },
  pit(v) { return this.on.some(u => u.ch === 'digger' && dist(u, v) < ULT.digger.r + 40); },   // 在大墳裡：不用每隻都寫「埋住」
  // 地板暗下來：只有放的人那台；畫在紅圈下面，紅圈照原來那麼亮
  drawDark(ctx) {
    const u = this.of(Net.mySlot), a = u ? ULT_FX[u.ch].dark(u) : 0; if (!(a > 0)) return; const v = ULT_FX[u.ch].at(u), g = ctx.createRadialGradient(v.x, v.y, 80, v.x, v.y, 760); g.addColorStop(0, `rgba(6,4,6,${0.25 * a})`); g.addColorStop(0.45, `rgba(6,4,6,${0.5 * a})`); g.addColorStop(1, `rgba(6,4,6,${0.62 * a})`); ctx.fillStyle = g; ctx.fillRect(v.x - 1400, v.y - 1400, 2800, 2800);
  },
  draw(ctx, ground) {
    for (const u of this.on) { ctx.save(); ctx.globalAlpha = this.al(u); ULT_FX[u.ch][ground ? 'ground' : 'top'](ctx, u, 1 / CFG.VIEW.worldPx, 'ult' + u.id); ctx.restore(); }
    if (ground) return;
    // 紅圈的邊再描一次，蓋在大招上面：不管多亮都看得到要躲哪裡
    if (this.on.some(u => u.t < ULT_FX[u.ch].busy)) for (const c of W.tele) if (c.r > 4) pxFx(ctx, c.x, c.y, c.r + 2, c.r + 2, 'danger', (dx, dy) => (c.r - rad(dx, dy) < 2.4 / CFG.VIEW.worldPx ? 0.78 : 0), { r0: c.r - 4, r1: c.r, k: 'ut' + Math.round(c.x) + '|' + Math.round(c.y) });
    for (const u of this.on) { const [x, y, t, up] = ULT_FX[u.ch].word(u); ctx.save(); upright(ctx, x, y); ctx.globalAlpha = this.al(u); this.word(ctx, u, x, y, t, up); ctx.restore(); }
    UltMeter.cap(ctx, playerBySlot(Net.mySlot));
  },
  // 名字：頭上，比收尾的字大一倍；兩個字先後蓋下來
  word(ctx, u, x, y, t, up = 84) {
    if (t < 0 || t > 1.1) return; const G = 1 / CFG.VIEW.worldPx, H = 34 * G; ctx.save(); ctx.lineJoin = 'round'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.globalAlpha *= clamp((1.1 - t) / 0.25, 0, 1);
    [...CHARS[u.ch].ult.name].forEach((c, i) => { const k = t - i * 0.07; if (k < 0) return; const s = k < 0.08 ? 1.7 - 0.7 * k / 0.08 : 1; ctx.font = `900 ${H * s}px ${SERIF_FONT}`; const X = x + (i - 0.5) * H * 1.08, Y = y - up * G; ctx.lineWidth = H * 0.26; ctx.strokeStyle = INK; ctx.strokeText(c, X, Y); ctx.fillStyle = '#f3e6cc'; ctx.fillText(c, X, Y); });
    const w = H * 2.6 * clamp((t - 0.12) / 0.12, 0, 1); ctx.fillStyle = INK; ctx.fillRect(x - w / 2 - G, y - (up - 21) * G - G, w + 2 * G, 4 * G); ctx.fillStyle = u.col || '#f3e6cc'; if (w > 0) ctx.fillRect(x - w / 2, y - (up - 21) * G, w, 2 * G); ctx.restore();
  },
};
const fade01 = (t, a, b) => clamp(1 - (t - a) / (b - a), 0, 1), darkOf = end => u => (u.t < 0.15 ? u.t / 0.15 : u.t < end ? 1 : Math.max(0, 1 - (u.t - end) / 0.5));
const ultV = u => { const p = playerBySlot(u.s); return p ? (u.s !== Net.mySlot && R.ease.get('p' + p.slot)) || p : { x: u.x0, y: u.y0 }; };
// 光柱：上面散、下面實，兩邊一條亮線
function ultBeam(ctx, x, y, w, h, v, ramp, k) {
  const G = 1 / CFG.VIEW.worldPx; if (v <= 0) return; pxFx(ctx, x, y - h / 2, w + 4, h / 2 + 4, ramp, (dx, dy) => { const b = Math.abs(dx), q = (dy + h / 2) / h; if (q < 0 || q > 1 || b > w || h / 2 - dy < 9 * G * (1 - Math.sqrt(1 - (b / w) ** 2))) return 0; const e = w - b, top = Math.min(1, q * 1.6);
    return (e < 1.6 * G ? 0.8 : 0.24 + 0.3 * (1 - b / w) + (hash2(Math.floor(dx / 5 / G), 3, 7) > 0.72 ? 0.22 : 0)) * v * top; }, { up: 1, k });
}
// 一張點陣圖放大畫：rows 一個字一格、size 一格幾像素、k 剩多少（用雜點散掉）
function ultGlyph(ctx, x, y, rows, size, ramp, k, id, v = 1) {
  const G = 1 / CFG.VIEW.worldPx, w = rows[0].length * size * G / 2, h = rows.length * size * G / 2; pxFx(ctx, x, y, w + 2, h + 2, ramp, (dx, dy) => { const i = Math.floor((dx + w) / size / G), j = Math.floor((dy + h) / size / G), c = rows[j] && rows[j][i]; if (!c || c === '.') return 0; if (k < 1 && noise2(dx / 9 + 40, dy / 9 + (1 - k) * 3, 5) > k * 1.25 - 0.1) return 0; return (+c - 0.5) / 5.5 * v + 0.05; }, { up: 1, k: id });
}
const ULT_SKULL = ['....33344433....', '..344455555443..', '.34455555555433.', '.34455555554433.', '3445555555444332', '3445555554444332', '3441113443111332', '3411111441111132', '3411111441111132', '3441113443111332', '2344443113443322', '.23344311344322.', '.22334444433322.', '..223333333222..', '...2414141412...', '...2414141412...', '...2313131312...', '....22222222....'];
const ULT_CROSS = ['......44......', '.....4554.....', '......55......', '......55......', '.....4554.....', '.4..445544..4.', '45555555555554', '45555555555554', '.4..445544..4.', '.....4554.....', '......55......', '......55......', '......55......', '......55......', '......55......', '......55......', '.....4554.....', '......44......'];

const wallOf = u => ({ r: u.U.r, wind: u.U.at, hold: u.U.wall }), rainOf = u => ({ r: u.U.r, wind: u.U.at, rain: u.U.t, ticks: u.U.n });
const cutsOf = u => ({ r: u.U.r, cuts: u.U.n, end: u.U.at + u.U.t / u.U.n * (u.U.n - 1) });   // 千刃：10 級多砍幾刀
const ULT_FX = {
  // ---------- 竊影者・千刃：人散成影子 → 影子在怪之間跳著砍、每刀留一道暗的刀口 → 全部刀口一起亮、裂開、放電 ----------
  blade: {
    life: 2.1, busy: 1.5, wait: u => cutsOf(u).end, at: u => u, hide: u => u.t > 0.15 && u.t < cutsOf(u).end + 0.02,
    dark: u => (u.t < 0.15 ? u.t / 0.15 : u.t < 1.25 ? 1 : Math.max(0, 1 - (u.t - 1.25) / 0.5)),
    cut(u, i) { const C = u.cuts[i]; if (!C) return null; const e = enemyById(C.id), v = e ? viewPos(e) : (u.last && u.last[i]) || C; (u.last = (u.last || []).filter(Boolean))[i] = u.last[i] && u.t > 1.3 ? u.last[i] : { x: v.x, y: v.y - (e ? Math.min(26, e.r) : 14) }; return Object.assign({ a: [-0.55, 0.62, -0.12, 1.05, -0.95, 0.3, -0.35, 0.85][i % 8] + (hash2(i, u.id, 5) - 0.5) * 0.3, L: (e && e === W.boss ? 190 : 118), at: i === u.U.n - 1 ? cutsOf(u).end : C.at }, u.last[i]); },
    step(u) {
      const B = cutsOf(u); if (u.t > 0.15 && UltFx.once(u, 'gone')) Fx.burst(u.x0, u.y0 - 14, 16, '#3a2e24', 150, 0.45, 4);
      for (let i = 0; i < B.cuts - 1; i++) { const c = this.cut(u, i); if (c && UltFx.once(u, 'c' + i)) { UltFx.jolt(u, 3, 'a', c.a); } }
      if (u.t > B.end && UltFx.once(u, 'end')) { UltFx.jolt(u, 16); }
    },
    ground(ctx, u, G, id) {
      const k = clamp(u.t / 0.15, 0, 1), f = u.t < 1.2 ? 1 : Math.max(0, 1 - (u.t - 1.2) / 0.4);
      if (k < 1) pxRing(ctx, u.x0, u.y0, 70 * G * (1 - 0.7 * k), 1, 'shock', 4, 3, { k: id + 'g' });
      if (f > 0) pxDots(ctx, u.x, u.y, ULT.blade.r * k, 'shock', 0.62 * f, 9, 4, { k: id + 'r' });
      if (u.t > 1.2 && u.t < 1.65) { const q = (u.t - 1.2) / 0.45; pxRing(ctx, u.x, u.y, ULT.blade.r * (1 - (1 - q) ** 3), 1 - q, 'shock', 5, 7, { k: id + 'w' }); }
    },
    top(ctx, u, G, id) {
      const B = cutsOf(u), now = u.t; let pv = { x: u.x0, y: u.y0 - 16 };
      for (let i = 0; i < B.cuts; i++) {
        const c = this.cut(u, i); if (!c) continue; const t = now - c.at; ctx.save(); upright(ctx, c.x, c.y); const cx = Math.cos(c.a) * c.L / 2 * G, cy = Math.sin(c.a) * c.L / 2 * G;
        // 影子從上一刀衝過來：一道暗的尾巴
        if (t > -0.05 && t < 0.13) { const d = rad(c.x - pv.x, c.y - pv.y), a = Math.atan2(c.y - pv.y, c.x - pv.x); if (d > 8) pxStreak(ctx, pv.x, pv.y, a, 0, d, 5 * G, 'lich', clamp(1 - (t - 0.02) / 0.11, 0, 1), { up: 1, k: id + 's' + i }); }
        if (t >= 0) {
          if (t < 0.1) { pxCut(ctx, c.x, c.y, c.a, c.L * 1.3 * G, 6.5 * G * (1 - t / 0.2), 'steel', 1, { up: 1, k: id + 'a' + i }); }
          else if (now < B.end) pxCut(ctx, c.x, c.y, c.a, c.L * G, 2.4 * G, 'shock', 0.6, { up: 1, k: id + 'b' + i });   // 留著的刀口
          else { const q = (now - B.end) / 0.4; if (q < 1) pxCut(ctx, c.x, c.y, c.a, c.L * (1.5 + 0.4 * q) * G, (3.4 * (1 - q) ** 1.3 + 0.8) * G, q < 0.16 ? 'steel' : 'shock', 1 - 0.5 * q, { up: 1, k: id + 'e' + i }); }
          // 砍完那一瞬間的人影：黑的、圍巾亮
          if (t < 0.12) { const s = i % 2 ? -1 : 1; ctx.save(); ctx.globalAlpha *= 1 - t / 0.12 * 0.5; this.shade(ctx, u, c.x + cx * s, c.y + cy * s + 16, c.a + (s < 0 ? Math.PI : 0)); ctx.restore(); }
        }
        pv = c; ctx.restore();
      }
      // 收尾那一下：整圈同時被切開——細的、又長又多，看得到底下的怪和紅圈
      if (now > B.end && now < B.end + 0.34) { const q = (now - B.end) / 0.34, T0 = CFG.VIEW.tilt; ctx.save(); upright(ctx, u.x, u.y); pxFx(ctx, u.x, u.y - 8, B.r, B.r * T0, 'shock', (dx, dy) => {
        const e = 1 - Math.hypot(dx / B.r, dy / (B.r * T0)); if (e < 0) return 0; let v = 0;
        for (let i = 0; i < 18; i++) { const a = hash2(i, u.id, 11) * Math.PI, o = (hash2(i, u.id, 12) - 0.5) * 1.5 * B.r, c = Math.cos(a), s = Math.sin(a), d = Math.abs(-dx * s + dy / T0 * c - o), w = (i % 4 ? 1.3 : 2.4) * G * (1 - q * 0.6), al = (dx * c + dy / T0 * s) / B.r; if (d < w && hash2(Math.floor(al * 9 + 9), i, 13) > q * 1.25 - 0.25) v = Math.max(v, (1.1 - 0.35 * d / w) * (1 - 0.55 * q)); }
        return v * Math.min(1, e * 6); }, { up: 1, k: id + 'all' }); ctx.restore(); }
      if (now > B.end && now < B.end + 0.32) { const L = (u.last || []).filter(Boolean); for (let i = 1; i < L.length; i++) if (L[i] && rad(L[i].x - L[i - 1].x, L[i].y - L[i - 1].y) > 30) pxBolt(ctx, { x0: L[i - 1].x, y0: L[i - 1].y, x1: L[i].x, y1: L[i].y, life: 0.32 - (now - B.end), max: 0.32 }); }
    },
    word: u => [u.x0, u.y0, u.t - 0.02, 84],
    shade(ctx, u, x, y, a) { const S = spriteOf(`ushade|${u.col}|${Math.cos(a) < 0 ? 1 : 0}`, 80, g => { const c = newCv(1, 1); drawHero(g, { char: 'blade', color: u.col, r: 16, aim: Math.cos(a) < 0 ? 2.6 : 0.5 }, 0, 0, true, null); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(16,10,26,0.82)'; g.fillRect(-90, -90, 180, 180); }); blit(ctx, S, x, y); },
  },
  // ---------- 葬劍士・斷墓：舉劍，劍上長出一把碑那麼大的劍 → 0.1 秒劈下來 → 整條地裂開、兩邊的石板翻起來 ----------
  great: {
    life: 2.6, busy: 1.5, wait: ULT.great.wind + ULT.great.fall, at: u => ({ x: u.x0 + Math.cos(u.a) * 170, y: u.y0 + Math.sin(u.a) * 170 }), pose: u => (u.t < ULT.great.wind ? { a: -Math.PI / 2 + 0.06 * Math.sin(u.t * 70) * (u.t > 0.5 ? 1 : 0), push: 0, crouch: 0.5 * Math.min(1, u.t / 0.3), shake: u.t > 0.5 } : u.t < ULT.great.wind + 0.1 ? { a: -Math.PI / 2 + ULT_FX.great.ang(u).d * ULT_FX.great.ang(u).q(0), push: 6 } : u.t < 1.5 ? { a: viewAng(u.a), push: 6 } : null),
    dark: u => (u.t < 0.15 ? u.t / 0.15 : u.t < 0.95 ? 1 : Math.max(0, 1 - (u.t - 0.95) / 0.6)),
    step(u) {
      const S = ULT.great, T = S.wind + S.fall; if (u.t > T && UltFx.once(u, 'hit')) { UltFx.jolt(u, 20, 'd'); for (let i = 1; i <= 9; i++) { const d = i / 9 * S.L, s = i % 2 ? 1 : -1; for (let j = 0; j < 3; j++) Fx.chunks.push({ x: u.x0 + Math.cos(u.a) * d, y: u.y0 + Math.sin(u.a) * d, vx: -Math.sin(u.a) * s * (60 + 50 * j) + (hash2(i, j, 1) - 0.5) * 60, vy: Math.cos(u.a) * s * (60 + 50 * j), z: 6, vz: RUBBLE.fly.g * (0.2 + 0.05 * j), t: 0, n: 3 + (i + j) % 4, color: ['#6e6052', '#8a7a66', '#4c4036', '#a89a84'][(i + j) % 4] }); } }
    },
    // 範圍：舉劍的時候就看得到劈哪裡（骨白的點線，不用紅）
    lane(ctx, u, v, id) { const S = ULT.great, G = 1 / CFG.VIEW.worldPx, c = Math.cos(u.a), s = Math.sin(u.a), H = S.w / 2; pxFx(ctx, u.x0 + c * S.L / 2, u.y0 + s * S.L / 2, Math.abs(c) * S.L / 2 + Math.abs(s) * H + 4, Math.abs(s) * S.L / 2 + Math.abs(c) * H + 4, 'heavy', (dx, dy) => { const p = dx * c + dy * s + S.L / 2, q = Math.abs(-dx * s + dy * c); if (p < 0 || p > S.L || q > H) return 0; const e = Math.min(H - q, S.L - p); return e < 1.6 * G ? (mod((p + q) / G, 9) < 5 ? v : 0) : e < 9 * G ? 0.16 * v : 0; }, { k: id + 'l' }); },
    ground(ctx, u, G, id) {
      const S = ULT.great, T = S.wind + S.fall, c = Math.cos(u.a), s = Math.sin(u.a);
      if (u.t < T) { this.lane(ctx, u, 0.35 + 0.5 * u.t / T, id); const k = (u.t * 2.6) % 1; pxRing(ctx, u.x0, u.y0, (78 - 56 * k) * G, 0.35 + 0.5 * k, 'heavy', 3, Math.floor(u.t * 2.6) + 2, { k: id + 'c' }); return; }
      const t = u.t - T, grow = Math.min(1, t / 0.07), f = t < 1.1 ? 1 : 1 - (t - 1.1) / 0.55; if (f <= 0) return; ctx.save(); ctx.globalAlpha *= f;
      // 裂開的地：中間黑溝（前寬後窄、鋸齒）、縫裡的火光、兩邊碎的石板
      const L = S.L * grow, m = L / 2, H = S.w / 2, hot = Math.max(0, 1 - t / 0.9);
      const box = [Math.abs(c) * m + Math.abs(s) * H + 6, Math.abs(s) * m + Math.abs(c) * H + 6], uv = (dx, dy) => [dx * c + dy * s + m, -dx * s + dy * c];
      const mid = p => (noise2(p / 34, u.id, 1) - 0.5) * 26 + (noise2(p / 9, u.id, 2) - 0.5) * 8, half = p => (15 * (1 - p / S.L * 0.55) * (0.65 + 0.7 * noise2(p / 13, u.id, 3))) * Math.min(1, (S.L - p) / 60) * Math.min(1, p / 14);
      pxFx(ctx, u.x0 + c * m, u.y0 + s * m, box[0], box[1], 'soil', (dx, dy) => { const [p, q] = uv(dx, dy); if (p < 8 || p > L || Math.abs(q) > H) return 0; const w = half(p), d = Math.abs(q - mid(p)); if (d < w + 5) return d > w ? 0.9 - 0.08 * (d - w) : 0; const cell = hash2(Math.floor((p + q * 0.35) / 22), q > 0 ? 1 + Math.floor(q / 26) : -Math.floor(-q / 26), u.id), ex = Math.abs(mod((p + q * 0.35) / 22, 1) - 0.5), out = 1 - Math.abs(q) / H; return ex > 0.44 ? 0.5 * out + 0.12 : cell > 0.42 ? 0.26 * out + 0.1 : 0; }, { k: id + 'p' });
      pxFx(ctx, u.x0 + c * m, u.y0 + s * m, box[0], box[1], 'rift', (dx, dy) => { const [p, q] = uv(dx, dy); if (p < 8 || p > L) return 0; return Math.abs(q - mid(p)) < half(p) ? 0.5 : 0; }, { k: id + 'q' });
      if (hot > 0) pxFx(ctx, u.x0 + c * m, u.y0 + s * m, box[0], box[1], 'heavy', (dx, dy) => { const [p, q] = uv(dx, dy); if (p < 8 || p > L) return 0; const w = half(p), d = Math.abs(q - mid(p)); return d < w * 0.62 ? (0.95 - 0.7 * d / w) * hot : d > w && d < w + 2.2 * G ? 0.8 * hot : 0; }, { k: id + 'h' });
      ctx.restore();
    },
    // 碑一樣大的劍：站著的，握把在手上，照角度轉；k 長到多長、f 收掉
    sword(ctx, x, y, a, len, v, id) {
      const G = 1 / CFG.VIEW.worldPx, c = Math.cos(a), s = Math.sin(a), W1 = 15 * G, m = len / 2, bx = Math.abs(c) * m + W1 * 1.8 + 4, by = Math.abs(s) * m + W1 * 1.8 + 4, uv = (dx, dy) => [dx * c + dy * s + m, -dx * s + dy * c];
      // 劍身是石頭灰（跟墓碑同一種），邊上一圈燒著的火光
      pxFx(ctx, x + c * m, y + s * m, bx, by, 'steel', (dx, dy) => {
        const [p, q] = uv(dx, dy), b = Math.abs(q); if (p < 0 || p > len) return 0;
        if (p < 9 * G) return b < W1 * 1.7 ? (p < 3 * G ? 0.364 : 0.545) : 0;   // 護手
        const w = Math.min(W1, (len - p) * 0.62); if (b > w) return 0;
        if (b < 2.2 * G && p < len - 26 * G) return 0.19;   // 血槽
        const nick = hash2(Math.floor(p / 7 / G), q > 0 ? 1 : 2, 9) > 0.86 && b > w * 0.55; return nick ? 0.364 : c * q < 0 || s * q > 0 ? 0.727 : 0.545;
      }, { up: 1, k: id, al: Math.min(1, v) });
      pxFx(ctx, x + c * m, y + s * m, bx, by, 'heavy', (dx, dy) => { const [p, q] = uv(dx, dy), b = Math.abs(q), w = Math.min(W1, (len - p) * 0.62); if (p < 9 * G || p > len || b > w) return 0; return w - b < 2.2 * G ? 1.05 * v : w - b < 4.4 * G ? 0.5 * v : 0; }, { up: 1, k: id + 'e' });
    },
    // 舉著的角度：0.8 秒前朝正上，劈下來那 0.1 秒轉到地上
    ang(u) { const S = ULT.great, va = viewAng(u.a), d = ((va + Math.PI / 2 + Math.PI) % TAU + TAU) % TAU - Math.PI, q = j => clamp((u.t - S.wind) / S.fall - j, 0, 1) ** 2; return { va, d, q }; },
    top(ctx, u, G, id) {
      const S = ULT.great, T = S.wind + S.fall, { va, d, q } = this.ang(u), full = S.up * G, VL = S.L * Math.hypot(Math.cos(u.a), Math.sin(u.a) * CFG.VIEW.tilt); ctx.save(); upright(ctx, u.x0, u.y0);
      if (u.t > 0.12 && u.t < S.wind) { const e = 1 - (1 - Math.min(1, (u.t - 0.12) / 0.4)) ** 3; this.sword(ctx, u.x0, u.y0 - 24 * G, -Math.PI / 2, 34 * G + (full - 34 * G) * e, 0.85 + (u.t > 0.62 ? 0.25 : 0), id + 'sw'); }
      else if (u.t >= S.wind && u.t < T + 0.08) for (let j = 2; j >= 0; j--) { const k = q(j * 0.16), v = (u.t < T ? 1 : 1 - (u.t - T) / 0.12) * [1, 0.45, 0.25][j]; if (j && u.t >= T) continue; this.sword(ctx, u.x0, u.y0 - (24 - 18 * k) * G, -Math.PI / 2 + d * k, full + (VL - full) * k, v, id + 'sf' + j); }
      const t = u.t - T; if (t >= 0.02 && t < 0.3) { const f = 1 - t / 0.3; pxStreak(ctx, u.x0, u.y0 - 5 * G, va, 14 * G, VL, 13 * G * f, 'heavy', f, { up: 1, k: id + 'st' }); }
      ctx.restore();
    },
    word: u => [u.x0 - (Math.cos(u.a) < 0 ? -1 : 1) * 78, u.y0, u.t - 0.1, 58],   // 放在背後那邊，不跟劍疊
    // 兩邊翻起來的石板：一塊一塊站起來再倒下（跟人、怪照前後排）
    stand(u, list) {
      const t = u.t - ULT.great.wind - ULT.great.fall; if (t < 0 || t > 1.5) return;
      for (let i = 0; i < 9; i++) for (const sd of [-1, 1]) {
        const p = 48 + i * 41, k = (t - i * 0.012) / 0.16; if (k <= 0) continue; const h = 14 + 16 * hash2(i, sd + 2, u.id), up = k < 1 ? Math.sin(k * Math.PI / 2) : t < 0.95 ? 1 : Math.max(0, 1 - (t - 0.95) / 0.35); if (up <= 0) continue;
        const o = sd * (40 + 14 * hash2(i, sd + 5, u.id)), x = u.x0 + Math.cos(u.a) * p - Math.sin(u.a) * o, y = u.y0 + Math.sin(u.a) * p + Math.cos(u.a) * o; list.push([y, c => { c.save(); upright(c, x, y); blit(c, this.slab(i * 2 + (sd > 0 ? 1 : 0), Math.max(3, Math.round(h * up)), sd), x, y); c.restore(); }]);
      }
    },
    slab: (i, h, sd) => spriteOf(`uslab|${i}|${h}|${sd}`, 40, g => { const { R } = obsPen(g, FLOOR_LOOK[0]), w = 9 + (i * 5) % 7; for (let y = 0; y < h; y++) { const o = Math.round((y / h) * 3) * sd, cut = y > h - 4 ? h - y : 9; R(-w / 2 + o, -y - 1, Math.min(w, w - (4 - Math.min(4, cut))), 1, '#5c5248'); R(-w / 2 + o, -y - 1, 2, 1, '#8a7c6c'); } R(-w / 2 + 3 * sd, -h, w - 3, 2, '#a3947e'); R(-w / 2, -Math.round(h * 0.45), w * 0.6, 1, '#332b25'); }),
  },
  // ---------- 祕術師・瘟疫：把瓶子舉起來 → 毒霧一圈往外推，碰到的怪冒一柱毒泡 → 頭上浮出一顆霧做的骷髏 ----------
  alch: {
    life: 2.4, busy: 0.9, wait: ULT.alch.wind, at: u => u, dark: darkOf(0.8), word: u => [u.x0 - 92, u.y0, u.t - 0.1, 62],
    pose: u => (u.t < 0.35 ? { a: -Math.PI / 2, push: 4, shake: u.t > 0.2 } : u.t < 0.8 ? { a: -Math.PI / 2, push: 9 } : null),
    front: u => ULT.alch.r * (1 - (1 - clamp((u.t - ULT.alch.wind) / ULT.alch.grow, 0, 1)) ** 2),
    step(u) { const S = ULT.alch; if (u.t > S.wind) { if (UltFx.once(u, 'go')) { UltFx.jolt(u, 14); Fx.burst(u.x0, u.y0 - 30, 18, '#c6e83a', 190, 0.5, 4); } for (const id of u.ids) { const e = enemyById(id); if (e && dist(e, u) < this.front(u) + e.r && UltFx.once(u, 'h' + id)) { (u.hitAt = u.hitAt || {})[id] = u.t; const v = viewPos(e); Feel.hit(e, Math.atan2(v.y - u.y, v.x - u.x), 1); Fx.num({ x: v.x, y: v.y - 44, v: `毒 ${e.poison || CHARS.alch.ult.full}`, c: STATUS_C.poison, life: 0.9 }); } } } },
    ground(ctx, u, G, id) {
      const S = ULT.alch, k = u.t / S.wind; if (k < 1) { for (let i = 0; i < 3; i++) { const q = mod(k * 1.4 + i / 3, 1); pxRing(ctx, u.x0, u.y0, (90 - 74 * q) * G, 0.3 + 0.7 * q, 'poison', 3, 3 + i, { k: id + 'c' + i }); } pxDots(ctx, u.x, u.y, S.r, 'poison', 0.35 + 0.4 * k, 9, 4, { k: id + 'r' }); return; }
      const r = this.front(u), f = fade01(u.t, 1.3, 2.2); if (f <= 0) return;
      // 地上一層薄霧：中間淡、外面濃；怪的紅圈在它上面
      pxFx(ctx, u.x, u.y, r + 3, r + 3, 'poison', (dx, dy) => { const d = rad(dx, dy), b = r - d; if (b < 0) return 0; if (b < 2 * G) return 0.75 * f; const n = noise2(dx / 46 + u.t * 0.8, dy / 34, 2) * 0.6 + noise2(dx / 15, dy / 12 + u.t * 1.5, 4) * 0.4; return b < 26 * G && u.t < S.wind + S.grow + 0.1 ? 0.55 * (1 - b / (26 * G)) + 0.12 : n > 0.5 ? (0.12 + 0.6 * (n - 0.5)) * f * (0.55 + 0.45 * d / r) : 0; }, { k: id + 'f', r1: r });
    },
    // 霧牆：一團一團往外滾，照前後排
    stand(u, list) {
      const S = ULT.alch, t = u.t - S.wind; if (t < 0 || t > 0.75) return; const r = this.front(u) - 6, G = 1 / CFG.VIEW.worldPx, f = fade01(t, 0.3, 0.75), N = 26;
      for (let i = 0; i < N; i++) { const a = (i + 0.5 * hash2(i, u.id, 3)) / N * TAU, x = u.x + Math.cos(a) * r, y = u.y + Math.sin(a) * r, s = (15 + 10 * hash2(i, u.id, 4)) * G * (0.6 + 0.4 * f), h = (0.7 + 0.7 * hash2(i, u.id, 6)); list.push([y, c => { c.save(); upright(c, x, y); pxFx(c, x, y - s * h, s, s * h * 1.2, 'poison', (dx, dy) => { const d = Math.hypot(dx / s, dy / (s * h * 1.2)) + (noise2(dx / 7 + i * 9, dy / 7 + t * 5, 1) - 0.5) * 0.7; return d > 0.95 ? 0 : (0.26 + 0.5 * (1 - d) * (dy < 0 ? 1 : 0.6)) * f; }, { al: UltFx.al(u), up: 1, k: 'ulp' + u.id + i }); c.restore(); }]); }
    },
    top(ctx, u, G, id) {
      const S = ULT.alch, t = u.t - S.wind; ctx.save(); upright(ctx, u.x0, u.y0); if (t < 0) { glow(ctx, u.x0, u.y0 - 40 * G, '#b4d82a', 26 * G * u.t / S.wind, 0.5); ctx.globalAlpha = Math.min(1, ctx.globalAlpha); }
      if (t > 0.05 && t < 1.7) { const q = clamp((t - 0.05) / 0.3, 0, 1), e = 1 - (1 - q) ** 3, f = fade01(t, 0.95, 1.65); ultGlyph(ctx, u.x0, u.y0 - (66 + 34 * e + 14 * t) * G, ULT_SKULL, 3 + 2 * e, 'poison', Math.min(q * 1.2, f), id + 'sk', 0.9); }
      ctx.restore();
      // 每隻中毒的怪：一柱毒泡往上冒
      for (const k in u.hitAt || {}) { const e = enemyById(+k), a = u.t - u.hitAt[k]; if (!e || a > 1) continue; const v = viewPos(e); ctx.save(); upright(ctx, v.x, v.y); if (a < 0.35) ultBeam(ctx, v.x, v.y + 4, e.r * 0.8, 70 * G * (1 - (1 - a / 0.35) ** 2), 1 - a / 0.35, 'poison', id + 'b' + k);
        for (let i = 0; i < 9; i++) { const q = a * 1.3 - i * 0.05; if (q < 0 || q > 1) continue; const s = (2 + (i * 7) % 4) * G, x = v.x + (hash2(i, +k, 2) - 0.5) * e.r * 2, y = v.y - (8 + 60 * q * (0.6 + 0.6 * hash2(i, +k, 3))) * G; ctx.fillStyle = INK; ctx.fillRect(x - G, y - G, s + 2 * G, s + 2 * G); ctx.fillStyle = i % 3 ? '#93b82a' : '#d8f05a'; ctx.fillRect(x, y, s, s); ctx.fillStyle = '#f6f8c8'; ctx.fillRect(x, y, G, G); } ctx.restore(); }
    },
  },
  // ---------- 守墓騎士・不動：盾往地上一插 → 一圈石盾的影子圍起來（跟著他走）→ 擋到的那面亮 → 全部往外炸 ----------
  guard: {
    life: u => u.U.at + u.U.wall + 0.95, busy: 0.7, wait: u => u.U.at + u.U.wall, at: ultV, dark: u => (u.t < 0.15 ? u.t / 0.15 : Math.max(0, 1 - (u.t - 0.4) / 0.4)), word: u => { const v = ultV(u); return [v.x, v.y, u.t - 0.15, 96]; },
    pose: u => (u.t < u.U.at ? { a: -Math.PI / 2 + 0.3, push: 6 } : u.t < u.U.at + u.U.wall ? { a: Math.PI / 2 - 0.6, push: -2, crouch: 0.6 } : u.t < u.U.at + u.U.wall + 0.35 ? { a: viewAng(u.a), push: 12 } : null),
    end: u => u.U.at + u.U.wall,
    // 擋到一下：a 從哪個方向
    block(u, a) { u.bl.push({ a, t: u.t }); const v = ultV(u), r = u.U.r, x = v.x + Math.cos(a) * r, y = v.y + Math.sin(a) * r; Fx.burst(x, y - 16, 10, '#d4e2f4', 170, 0.35, 3); Fx.num({ x, y: y - 44, v: '擋', c: '#b8cce4', life: 0.7 }); UltFx.jolt(u, 2, 'a', a + Math.PI); },
    step(u) { const v = ultV(u); if (u.t > u.U.at && UltFx.once(u, 'in')) { UltFx.jolt(u, 9, 'd'); FinFx.drops(v, 14, ['#6e6052', '#8a7a66', '#4c4036']); } if (u.t > this.end(u) && UltFx.once(u, 'end')) { UltFx.jolt(u, 20); FinFx.drops(v, 18, ['#7a90ac', '#b8cce4', '#6e6052']); } },
    ground(ctx, u, G, id) {
      const S = wallOf(u), v = ultV(u), t = u.t - S.wind, n = u.bl.length;
      if (t < 0) { pxDots(ctx, v.x, v.y, S.r, 'guardline', 0.6 * u.t / S.wind, 9, 4, { k: id + 'r' }); pxRing(ctx, v.x, v.y, (70 - 50 * u.t / S.wind) * G, 1, 'guardline', 4, 3, { k: id + 'g' }); return; }
      if (u.t < this.end(u)) { const g = Math.min(1, t / 0.18), r = S.r * g, hot = Math.min(1, n / 6), pls = 0.5 + 0.5 * Math.sin(u.t * 5);   // 擋越多下，圈裡越亮
        pxFx(ctx, v.x, v.y, r + 2, r + 2, 'guardline', (dx, dy) => { const d = rad(dx, dy), b = r - d; if (b < 0) return 0; if (b < 1.6 * G) return 0.72; if (b < 14 * G) return 0.34 * (1 - b / (14 * G)); const a = mod(Math.atan2(dy, dx) / TAU * 6, 1); return Math.abs(a - 0.5) / 6 * TAU * d < 1.1 * G && d > 30 * G ? 0.16 + 0.32 * hot : (0.05 + 0.1 * hot * pls); }, { k: id + 'z', r1: r }); if (t < 0.4) pxSplit(ctx, v.x, v.y, 62 * G, t / 0.4, 'guardline', 8, { k: id + 's' });
        for (const p of W.players) if (p.slot !== u.s && !p.gone && dist(p, v) < S.r) { const q = R.ease.get('p' + p.slot) || p; pxRing(ctx, q.x, q.y, 24 * G, 1, 'guardline', 3, 5, { k: id + 'm' + p.slot }); }   // 罩住的隊友
        return; }
      const k = (u.t - this.end(u)) / 0.5; if (k < 1) { pxBlast(ctx, v.x, v.y, S.r, 1 - k, 'guardline', { k: id + 'b' }); pxSplit(ctx, v.x, v.y, S.r * 0.8, k, 'steel', 11, { k: id + 'q' }); } if (k < 0.7) pxRing(ctx, v.x, v.y, S.r * (0.4 + 0.6 * (1 - (1 - k / 0.7) ** 2)), 1 - k / 0.7, 'guardline', 6, 4, { k: id + 'w' });
    },
    stand(u, list) {
      const S = wallOf(u), v = ultV(u), G = 1 / CFG.VIEW.worldPx, t = u.t - S.wind, N = S.r > 180 ? 18 : 14, out = u.t - this.end(u); if (t < 0 || out > 0.45) return;
      for (let i = 0; i < N; i++) {
        const a = -Math.PI / 2 + i / N * TAU, up = Math.min(1, (t - Math.abs(((i + N / 2) % N) - N / 2) * 0.012) / 0.12); if (up <= 0) continue; let hot = 0; for (const b of u.bl) { const q = Math.abs(mod(a - b.a + Math.PI, TAU) - Math.PI), l = u.t - b.t; if (q < 0.34 && l < 0.35) hot = Math.max(hot, 1 - l / 0.35); }
        const r = S.r + (out > 0 ? 95 * (1 - (1 - out / 0.45) ** 2) : -3 * hot), x = v.x + Math.cos(a) * r, y = v.y + Math.sin(a) * r, front = Math.sin(a) > 0.2, al = (front ? 0.5 : 0.85) * (out > 0 ? 1 - out / 0.45 : 1) + 0.5 * hot;
        list.push([y, c => { c.save(); upright(c, x, y); this.shield(c, x, y - (out > 0 ? 30 * out : 0) * G, 11 * G, 34 * G * up, Math.min(1, al) * UltFx.al(u), hot, 'ulg' + u.id + i); c.restore(); }]);
      }
      // 自己插在地上的那面：比人還大
      if (out < 0) { const x = v.x, y = v.y + 9; list.push([y, c => { c.save(); upright(c, x, y); const q = Math.min(1, t / 0.08); this.shield(c, x + 15 * G, y - (1 - q) * 40 * G + 3 * G, 13 * G, 38 * G, 1, Math.max(0, 1 - t / 0.25), 'ulh' + u.id); c.restore(); }]); }
    },
    // 盾：上面平、下面收尖，中間一條脊、一顆鉚釘
    shield(ctx, x, y, w, h, al, hot, k) { const G = 1 / CFG.VIEW.worldPx; pxFx(ctx, x, y - h / 2, w + 3, h / 2 + 3, 'guardline', (dx, dy) => { const q = (dy + h / 2) / h; if (q < 0 || q > 1) return 0; const W1 = w * (q < 0.55 ? 1 : 1 - ((q - 0.55) / 0.45) ** 1.7 * 0.92), b = W1 - Math.abs(dx); if (b < 0) return 0; const e = Math.min(b, dy + h / 2); if (e < 1.7 * G) return 0.82 + 0.3 * hot; if (Math.abs(dx) < 1.1 * G || Math.abs(q - 0.34) < 1.1 * G / h) return 0.66 + 0.4 * hot; return (dx < 0 ? 0.46 : 0.36) + 0.55 * hot; }, { up: 1, k, al }); },
    top() {},
  },
  // ---------- 盜墓遊俠・箭雨：往天上連射 → 2 秒箭一直掉、插滿地、地上結霜 → 最後一波一起掉，冰和箭一起碎 ----------
  gunner: {
    life: u => u.U.at + u.U.t + 0.75, busy: 0.5, wait: u => u.U.at + u.U.t, at: u => u, dark: u => (u.t < 0.15 ? u.t / 0.15 : u.t < 0.5 ? 1 : Math.max(0.35 * fade01(u.t, u.U.at + u.U.t + 0.05, u.U.at + u.U.t + 0.55), 1 - (u.t - 0.5) / 0.6)), word: u => [ultV(u).x, ultV(u).y, u.t - 0.05, 84],
    pose: u => (u.t < 0.4 ? { a: -Math.PI / 2 + 0.2, push: 0, pull: 1 - mod(u.t / 0.13, 1), crouch: 0.3 } : null),
    end: u => u.U.at + u.U.t,
    arrows(u) { if (u.ar) return u.ar; const S = rainOf(u), L = []; const n = Math.round(52 * S.rain); for (let i = 0; i < n + 24; i++) { const big = i >= n, a = hash2(i, u.id, 1) * TAU, r = Math.sqrt(hash2(i, u.id, 2)) * (S.r - 8); L.push({ ox: Math.cos(a) * r, oy: Math.sin(a) * r, x: u.x + Math.cos(a) * r, y: u.y + Math.sin(a) * r, t: big ? this.end(u) - 0.02 + hash2(i, 1, 4) * 0.04 : S.wind + 0.1 + (i / n) * (S.rain - 0.25), big }); } return (u.ar = L); },
    step(u) {
      const S = rainOf(u), q = playerBySlot(u.s), w = q && q.rain; if (w && u.U.follow) { const k = u.s === Net.mySlot || !Net.active() ? 1 : 0.35; u.x += (w.x - u.x) * k; u.y += (w.y - u.y) * k; for (const a of this.arrows(u)) if (u.t < a.t - 0.2) { a.x = u.x + a.ox; a.y = u.y + a.oy; } }   // 10 級：圈跟著滑鼠走，已經在掉的箭落在原來的地方
      for (let i = 1; i <= S.ticks; i++) if (u.t > S.wind + i * S.rain / S.ticks && UltFx.once(u, 'k' + i)) { UltFx.jolt(u, i === S.ticks ? 16 : 3, i === S.ticks ? undefined : 'd'); if (i === S.ticks) for (let j = 0; j < 40; j++) { const a = hash2(j, 3, 1) * TAU, r = Math.sqrt(hash2(j, 3, 2)) * S.r; Fx.chunks.push({ x: u.x + Math.cos(a) * r, y: u.y + Math.sin(a) * r, vx: Math.cos(a) * 90, vy: Math.sin(a) * 70, z: 5, vz: RUBBLE.fly.g * (0.14 + 0.12 * hash2(j, 3, 3)), t: 0, n: 2 + j % 4, color: ['#9ee6ff', '#e8f8ff', '#5aa8cc'][j % 3] }); } }
    },
    ground(ctx, u, G, id) {
      const S = rainOf(u), g = clamp((u.t - S.wind) / S.rain, 0, 1), f = fade01(u.t, this.end(u) + 0.05, this.end(u) + 0.6); if (u.t < S.wind + 0.1) { pxDots(ctx, u.x, u.y, S.r, 'chill', 0.8 * Math.min(1, u.t / 0.2), 9, 5, { k: id + 'r' }); return; } if (f <= 0) return;
      // 結霜：從落點長出來，越下越滿
      pxFx(ctx, u.x, u.y, S.r + 2, S.r + 2, 'chill', (dx, dy) => { const d = rad(dx, dy), b = S.r - d; if (b < 0) return 0; if (b < 1.8 * G) return 0.75 * f; const X = dx + u.x - u.x0, Y = dy + u.y - u.y0, n = noise2(X / 26 + 90, Y / 20 + 90, u.id) * 0.65 + noise2(X / 8 + 90, Y / 8 + 90, 3) * 0.35; return n > 0.86 - 0.42 * g ? (0.16 + 0.35 * (n - (0.86 - 0.42 * g))) * f + (Math.abs(n - (0.86 - 0.42 * g)) < 0.02 ? 0.3 * f : 0) : 0; }, { k: id + 'f', r1: S.r });
      for (let i = 1; i <= S.ticks; i++) { const k = (u.t - S.wind - i * S.rain / S.ticks) / 0.35; if (k > 0 && k < 1) pxRing(ctx, u.x, u.y, S.r * (0.3 + 0.7 * (1 - (1 - k) ** 2)), 1 - k, 'chill', i === S.ticks ? 7 : 3, i, { k: id + 't' + i }); }
      for (const [i, a] of this.arrows(u).entries()) { const k = (u.t - a.t) / 0.2; if (k > 0 && k < 1) pxRing(ctx, a.x, a.y, (a.big ? 26 : 13) * G * (0.4 + 0.6 * k), 1 - k, 'chill', 2, i % 7, { k: id + 'p' + i }); }
    },
    // 插在地上的箭：斜斜一根細桿，尾巴兩片羽毛往後張
    stick: big => spriteOf('ustick' + (big ? 1 : 0), 30, g => { const { R } = obsPen(g, FLOOR_LOOK[0]), h = big ? 24 : 17, X = y => Math.round(y * 0.34); for (let y = 0; y < h; y++) R(X(y), -y - 1, 1, 1, '#b89468'); for (let q = 0; q < 6; q++) { const y = h - 7 + q, o = q < 2 ? 1 : 2; R(X(y) - o, -y - 1, o, 1, q > 3 ? '#9ee6ff' : '#e8e0d0'); R(X(y) + 1, -y - 1, o, 1, q > 3 ? '#9ee6ff' : '#bfb49e'); } }),
    stand(u, list) { if (u.t > this.end(u) + 0.06) return; for (const a of this.arrows(u)) if (u.t > a.t) list.push([a.y, c => { c.save(); upright(c, a.x, a.y); blit(c, this.stick(a.big), a.x, a.y); c.restore(); }]); },
    top(ctx, u, G, id) {
      if (u.t < 0.55) for (let i = 0; i < 6; i++) { const k = (u.t - 0.04 - i * 0.06) / 0.22; if (k > 0 && k < 1) { ctx.save(); upright(ctx, u.x0, u.y0); pxStreak(ctx, u.x0 + 4 * G, u.y0 - 26 * G, -Math.PI / 2 + 0.16 - i * 0.07, Math.max(0, 340 * k - 110) * G, 340 * k * G, 6 * G, i % 2 ? 'steel' : 'chill', 1, { up: 1, k: id + 'u' + i }); ctx.restore(); } }
      for (const [i, a] of this.arrows(u).entries()) { const k = (a.t - u.t) / 0.24; if (k < 0 || k > 1) continue; ctx.save(); upright(ctx, a.x, a.y); const L = a.big ? 92 : 64, h = 330 * k * G; pxStreak(ctx, a.x + h * 0.25, a.y - h, Math.PI / 2 + 0.24, -L * G, 0, (a.big ? 6.5 : 4) * G, i % 3 ? 'steel' : 'chill', 1, { up: 1, k: id + 'a' + i }); ctx.restore(); }
    },
  },
  // ---------- 驅魔神官・復甦：權杖舉起來 → 光從天上照下來、頭上浮出十字 → 倒地的隊友被光拉起來站好 ----------
  medic: {
    life: 2.4, busy: 1, wait: ULT.medic.wind, at: u => u, dark: darkOf(1), word: u => [u.x0 - 84, u.y0, u.t - 0.1, 62], pose: u => (u.t < 0.4 ? { a: -Math.PI / 2, push: 4 * u.t / 0.4, shake: u.t > 0.25 } : u.t < 1.1 ? { a: -Math.PI / 2, push: 11 } : null),
    step(u) { const S = ULT.medic; if (u.t < S.wind + 0.1) for (const q of W.players) if (q.down && !q.gone && !u.up.includes(q.slot)) u.up.push(q.slot);   // 自己被打倒放的：倒地的消息可能晚一點到
      if (u.t > S.wind && UltFx.once(u, 'go')) { UltFx.jolt(u, 15); } if (u.t > S.wind + S.rise && UltFx.once(u, 'up')) for (const s of u.up) { const p = playerBySlot(s); if (p) { Fx.burst(p.x, p.y - 10, 16, '#e0c884', 150, 0.5, 3); } } },
    hides(u, p) { const S = ULT.medic; return u.up.includes(p.slot) && u.t > S.wind && (u.t < S.wind + S.rise || (p.down && u.t < S.wind + S.rise + 0.5)); },
    ground(ctx, u, G, id) {
      const S = ULT.medic, t = u.t - S.wind; if (t < 0) { const k = u.t / S.wind; pxDots(ctx, u.x, u.y, S.r, 'holy', 0.7 * k, 9, 4, { k: id + 'r' }); pxRing(ctx, u.x0, u.y0, (84 - 60 * k) * G, 0.4 + 0.6 * k, 'holy', 4, 3, { k: id + 'g' }); return; }
      const g = 1 - (1 - Math.min(1, t / 0.25)) ** 2, f = fade01(t, 0.8, 1.6), r = S.r * g, N = 12; if (f > 0) pxFx(ctx, u.x, u.y, r + 2, r + 2, 'holy', (dx, dy) => { const d = rad(dx, dy), b = r - d; if (b < 0) return 0; if (b < 2 * G) return 0.8 * f; if (Math.abs(b - 9 * G) < 0.8 * G) return 0.5 * f; const s = (Math.atan2(dy, dx) / TAU + 1) * N, q = Math.abs(mod(s, 1) - 0.5) / N * TAU * d, ray = Math.floor(s) % 2 ? 0.92 : 0.6; return d < r * ray && q < 7 * G * (1 - d / r / ray) ? (0.5 - 0.3 * d / r) * f : (0.05 + 0.1 * Math.max(0, 1 - t / 0.5)) * f; }, { k: id + 'z', r1: r });
      if (t < 0.4) pxRing(ctx, u.x, u.y, S.r * (1 - (1 - t / 0.4) ** 3), 1 - t / 0.4, 'holy', 7, 4, { k: id + 'w' });
    },
    stand(u, list) {
      const S = ULT.medic, t = u.t - S.wind, G = 1 / CFG.VIEW.worldPx; if (t < 0) return;
      const f = fade01(t, 0.45, 1); if (f > 0) for (const p of W.players) { if (p.gone || (p.slot !== u.s && dist(p, u) > 900)) continue; const v = p.slot === u.s ? { x: u.x0, y: u.y0 } : R.ease.get('p' + p.slot) || p, up = u.up.includes(p.slot), w = (p.slot === u.s ? 26 : up ? 24 : 11) * G;   // 光柱在人後面，人站在光裡
        list.push([v.y - 1, c => { c.save(); upright(c, v.x, v.y); ultBeam(c, v.x, v.y + 8 * G, w * (0.35 + 0.65 * Math.min(1, t / 0.08)) * (0.4 + 0.6 * f), 330 * G, (up || p.slot === u.s ? 1 : 0.6) * f * (u.s === Net.mySlot ? 1 : 0.75), 'holy', 'ulm' + u.id + p.slot); c.restore(); }]); }
      for (const s of u.up) { const p = playerBySlot(s); if (!p || !this.hides(u, p)) continue; const q = clamp((t - 0.1) / 0.34, 0, 1), e = 1 - (1 - q) ** 2, x = p.x, y = p.y; list.push([y, c => { c.save(); upright(c, x, y); c.translate(x - 22 * (1 - e), y - Math.sin(q * Math.PI) * 26 * G); c.rotate(-Math.PI / 2 * (1 - e)); drawHero(c, Object.assign({}, p, { vx: 0, vy: 0, aim: 0.5, down: false, act: null }), 0, 0, false, null); c.restore(); }]); }
    },
    top(ctx, u, G, id) {
      const S = ULT.medic, t = u.t - S.wind; if (t < 0) return; const f = fade01(t, 0.45, 1);
      for (const p of W.players) { if (p.gone || (p.slot !== u.s && dist(p, u) > 900)) continue; const v = p.slot === u.s ? { x: u.x0, y: u.y0 } : R.ease.get('p' + p.slot) || p, up = u.up.includes(p.slot), w = (p.slot === u.s ? 24 : up ? 19 : 10) * G; ctx.save(); upright(ctx, v.x, v.y);
        if (up || p.slot === u.s) for (let i = 0; i < 10; i++) { const q = mod(t * 0.9 + i / 10, 1); ctx.fillStyle = i % 2 ? '#f3e6cc' : '#e0c884'; ctx.globalAlpha = f * (1 - q); ctx.fillRect(v.x + (hash2(i, p.slot, 1) - 0.5) * w * 1.8, v.y - q * 90 * G, 2 * G, 3 * G); } ctx.restore(); }
      ctx.save(); upright(ctx, u.x0, u.y0); const q = clamp(t / 0.12, 0, 1); if (t < 1.35) { const y = u.y0 - (104 + 8 * t) * G; ultGlyph(ctx, u.x0, y, ULT_CROSS, 7 - 2 * q, 'holy', fade01(t, 0.8, 1.35), id + 'cr', 1); } ctx.restore();
    },
  },
  // ---------- 掘墓人・大墳：一鏟下去，那裡的地整塊陷下去、怪掉進去 → 土蓋回來、一塊大墓碑砸下來壓住 → 2 秒後整座墳炸開 ----------
  digger: {
    life: 3.7, busy: 1.2, wait: ULT.digger.wind + ULT.digger.bury, at: u => u, dark: u => (u.t < 0.15 ? u.t / 0.15 : u.t < 1 ? 1 : u.t < 2.2 ? Math.max(0, 1 - (u.t - 1) / 0.4) : u.t < 2.65 ? clamp((u.t - 2.2) / 0.3, 0, 1) : fade01(u.t, 2.75, 3.2)), word: u => [ultV(u).x, ultV(u).y, u.t - 0.1, 84],
    boom: ULT.digger.wind + ULT.digger.bury, stone: 0.95,
    pose: u => (u.t < 0.32 ? { a: -Math.PI / 2 - 0.5, push: 4, shake: u.t > 0.2 } : u.t < 0.75 ? { a: Math.PI / 2 - 0.5, push: 10, crouch: 0.7 } : null),
    sink(u, e) { if (dist(e, u) > ULT.digger.r + e.r) return 0; const t = u.t - ULT.digger.wind - 0.04; return u.t > this.boom ? 0 : clamp(t / 0.28, 0, 1) ** 2; },
    step(u) {
      const S = ULT.digger; if (u.t > 0.34 && UltFx.once(u, 'dig')) { UltFx.jolt(u, 8, 'd'); FinFx.drops({ x: u.x0, y: u.y0 }, 8, ['#6b5236', '#94754e', '#40301f']); }
      if (u.t > S.wind && UltFx.once(u, 'open')) { UltFx.jolt(u, 10); this.dirt(u, 30, 0.12); } if (u.t > this.stone && UltFx.once(u, 'stone')) { UltFx.jolt(u, 12, 'd'); this.dirt(u, 14, 0.1); } if (u.t > this.boom && UltFx.once(u, 'boom')) { UltFx.jolt(u, 22); this.dirt(u, 90, 0.3); }
    },
    dirt(u, n, v) { for (let j = 0; j < n; j++) { const a = hash2(j, n, 1) * TAU, r = Math.sqrt(hash2(j, n, 2)) * ULT.digger.r; Fx.chunks.push({ x: u.x + Math.cos(a) * r, y: u.y + Math.sin(a) * r, vx: Math.cos(a) * 130 * (0.4 + v * 2), vy: Math.sin(a) * 100 * (0.4 + v * 2), z: 5, vz: RUBBLE.fly.g * v * (0.5 + 0.9 * hash2(j, n, 3)), t: 0, n: 3 + j % 5, color: ['#6b5236', '#40301f', '#94754e', '#8a7a66', '#4c4036'][j % 5] }); } },
    ground(ctx, u, G, id) {
      const S = ULT.digger, r = S.r, t = u.t - S.wind, edge = a => 1 + (noise2(a * 3 + 9, u.id, 1) - 0.5) * 0.09;
      if (t < 0) { const k = u.t / S.wind; pxDots(ctx, u.x, u.y, r, 'soil', 0.95, 9, 5, { k: id + 'r' }); pxCracks(ctx, u.x, u.y, r, inCone(0, r, TAU), 'soil', k, { a: 0, arc: TAU, k: id + 'c' }); return; }
      const g = Math.min(1, t / S.open), fill = clamp((t - S.shut) / 0.14, 0, 1), after = u.t - this.boom, f = after < 0 ? 1 : fade01(after, 0.45, 1); if (f <= 0) return;
      const rr = r * (0.3 + 0.7 * g), hole = after < 0 ? 1 - fill : 0, wall = 20 * G, hot = after < 0 ? clamp((u.t - (this.boom - 0.6)) / 0.6, 0, 1) : Math.max(0, 1 - after / 0.4);
      ctx.save(); ctx.globalAlpha *= f;
      pxFx(ctx, u.x, u.y, r + 14, r + 14, 'soil', (dx, dy) => {
        const d = rad(dx, dy), a = Math.atan2(dy, dx), R1 = rr * edge(a + 4); if (d > R1 + 9 * G) return 0; if (d > R1) return hash2(Math.floor(a * 22), 3, u.id) > 0.35 ? 0.86 - 0.05 * (d - R1) : 0;   // 坑口翻出來的土
        if (hole > 0) { const wy = dy + Math.sqrt(Math.max(0, R1 * R1 - dx * dx)); return wy < wall ? (Math.floor(wy / 5 / G) % 2 ? 0.44 : 0.56) * hole : 0.12; }   // 後面那片坑壁看得到土層
        const n = noise2(dx / 22, dy / 16, 6) * 0.6 + noise2(dx / 7, dy / 6, 2) * 0.4, top = 1 - d / R1; return after > 0 ? (d < R1 * 0.75 ? 0.1 + 0.2 * n : 0.3 + 0.3 * n) : 0.3 + 0.42 * n + 0.1 * top + (dy < 0 && n > 0.6 ? 0.12 : 0); }, { k: id + 'h' });
      if (hole > 0) pxFx(ctx, u.x, u.y, r, r, 'rift', (dx, dy) => { const d = rad(dx, dy), R1 = rr * edge(Math.atan2(dy, dx) + 4), wy = dy + Math.sqrt(Math.max(0, R1 * R1 - dx * dx)); return d < R1 && wy > wall ? 0.5 : 0; }, { k: id + 'd' });
      if (hot > 0) pxCracks(ctx, u.x, u.y, r, inCone(0, r, TAU), 'heavy', hot, { a: 0.4, arc: TAU, k: id + 'l' });   // 快炸了：土縫透出火光
      if (after > 0 && after < 0.5) { pxBlast(ctx, u.x, u.y, r, 1 - after / 0.5, 'heavy', { k: id + 'b' }); }
      ctx.restore();
    },
    // 大墓碑：圓頂、刻一道十字，下面一塊座
    tomb: k => spriteOf('utomb' + k, 90, g => { const { R } = obsPen(g, FLOOR_LOOK[0]), w = 46, h = 66; R(-w / 2 - 5, -8, w + 10, 8, '#4c443c'); R(-w / 2 - 5, -8, w + 10, 2, '#7a6e60'); for (let y = 8; y < h; y++) { const q = y > h - 18 ? Math.sqrt(1 - ((y - (h - 18)) / 18) ** 2) : 1, W1 = Math.round(w * (0.35 + 0.65 * q) / 2) * 2; R(-W1 / 2, -y - 1, W1, 1, '#6a6056'); R(-W1 / 2, -y - 1, 4, 1, '#948672'); R(W1 / 2 - 5, -y - 1, 5, 1, '#4a423a'); if (y === h - 1) R(-W1 / 2, -y - 1, W1, 2, '#a3947e'); } R(-3, -54, 6, 32, '#2e2823'); R(-11, -46, 22, 6, '#2e2823'); R(-3, -54, 1, 32, '#1c1814'); for (const [x, y] of [[-14, 18], [-10, 16], [9, 26], [13, 24], [-17, 40]]) R(x, -y, 6, 1, '#3a332c'); if (k) for (const [x, y, a, b] of [[-23, 44, 12, 2], [-12, 42, 2, 9], [-11, 33, 9, 2], [-3, 24, 2, 9], [-1, 23, 12, 2], [10, 14, 2, 9]]) R(x, -y, a, b, '#f4be78'); }),
    stand(u, list) {
      const G = 1 / CFG.VIEW.worldPx, k = clamp((u.t - this.stone + 0.13) / 0.13, 0, 1); if (k <= 0 || u.t > this.boom) return; const left = this.boom - u.t, sh = left < 0.6 ? Math.round(Math.sin(u.t * 70) * 1.6) * G : 0;
      const B = W.boss, y = u.y + (B && !(B.hp <= 0) && dist(B, u) < B.r + 40 ? B.y - u.y + B.r + 44 : 0);   // 王掉不下去：墓碑立在牠前面，不壓在身上
      list.push([y + 4, c => { c.save(); upright(c, u.x, y); blit(c, this.tomb(left < 0.45 ? 1 : 0), u.x + sh, y - 260 * (1 - k * k) * G); c.restore(); }]);
    },
    top(ctx, u, G, id) {
      const t = u.t - this.stone; if (t > 0 && t < 0.3) pxRing(ctx, u.x, u.y, (40 + 60 * t / 0.3) * G, 1 - t / 0.3, 'ash', 5, 3, { k: id + 's' });
      const b = u.t - this.boom; if (b > 0 && b < 0.4) { const f = 1 - b / 0.4, h = 190 * G * (1 - (1 - Math.min(1, b / 0.12)) ** 2), w = 62 * G; ctx.save(); upright(ctx, u.x, u.y);   // 土往上噴一大柱
        pxFx(ctx, u.x, u.y - h / 2, w * 1.5, h / 2 + 6, 'soil', (dx, dy) => { const q = (h / 2 - dy) / h; if (q < 0 || q > 0.62 + 0.5 * noise2(dx / 11, 4, 8) - 0.35 * Math.abs(dx) / w / 1.4) return 0; const W1 = w * (0.55 + 0.85 * q * q) * (0.75 + 0.5 * noise2(dy / 14, u.t * 9, 1)); if (Math.abs(dx) > W1) return 0; const n = noise2(dx / 9, dy / 12 + b * 40, 5); return n > 0.32 + 0.5 * b / 0.4 ? 0.3 + 0.75 * n * f : 0; }, { up: 1, k: id + 'j' }); pxStreak(ctx, u.x, u.y, -Math.PI / 2, 0, h * 0.8, 20 * G * f, 'heavy', f, { up: 1, k: id + 'jj' }); ctx.restore(); }
    },
  },
};

// ---------- 集滿的圈：腳下一圈分成 n 段，放出一個收尾亮一段；滿了整圈變燭光金、慢慢轉、火星往上飄（還沒解鎖不畫） ----------
const UltMeter = {
  R: 25, seen: new Map(),   // R 幾格：在三色的三顆菱形（30 格）裡面；seen 每個人上次幾格、什麼時候多一格
  reset() { this.seen.clear(); },
  update() { for (const p of W.players) { const q = this.seen.get(p.slot), k = p.ult || 0; if (!q) this.seen.set(p.slot, { k, at: -9 }); else if (q.k !== k) { if (k > q.k) q.at = FinFx.t; q.k = k; } } },
  age(p) { const q = this.seen.get(p.slot); return q ? FinFx.t - q.at : 9; },   // 上一格多久以前亮的
  show: p => !!p && !p.gone && !Run.hut && ultHas(p),
  segs(k, full, t) { return (a, b, w, G) => { const n = k.n, q = mod(a / TAU + 0.25 + (full ? t * 0.05 : 0), 1) * n, i = Math.floor(q), f = q - i, gap = 1.6 * G / (TAU * b / n); return f < gap || f > 1 - gap ? -1 : i; }; },
  ring(ctx, p, mine) {
    if (!this.show(p) || p.down) return; const e = mine ? p : R.ease.get('p' + p.slot) || p, G = 1 / CFG.VIEW.worldPx, n = ultOf(p).need, k = Math.min(n, p.ult || 0), full = k >= n, R1 = this.R * G, t = W.t, seg = this.segs({ n }, full, t), pop = this.age(p), al = mine ? 1 : 0.6;
    const wd = (full ? 3.4 : 2.6) * G, ramp = full ? '#ffd84d' : p.color;
    pxFx(ctx, e.x, e.y, R1 + 5 * G, R1 + 5 * G, 'ash', (dx, dy) => { const r = rad(dx, dy), b = R1 - r; if (b < 0 || b > wd) return 0; const i = seg(Math.atan2(dy, dx), r, wd, G); return i < 0 ? 0 : full || i < k ? 0 : 0.6; }, { k: 'um' + p.slot, r0: R1 - wd, al });
    if (k > 0) pxFx(ctx, e.x, e.y, R1 + 5 * G, R1 + 5 * G, ramp, (dx, dy) => { const r = rad(dx, dy), b = R1 - r, i = seg(Math.atan2(dy, dx), r, wd, G); if (i < 0 || i >= k) return 0; const hot = !full && i === k - 1 && pop < 0.3 ? 1 - pop / 0.3 : 0; if (b < -4 * G * hot || b > wd + 5 * G) return 0; if (b > wd) return full ? 0.3 * (1 - (b - wd) / (5 * G)) : 0; return full ? 0.66 + 0.2 * Math.sin(t * 5 + i * 0.7) : 0.62 + 0.4 * hot; }, { k: 'un' + p.slot, r0: R1 - wd - 5 * G, al });
    if (full && pop < 0.45) pxRing(ctx, e.x, e.y, R1 + 46 * G * (1 - (1 - pop / 0.45) ** 2), (1 - pop / 0.45) * al, '#ffd84d', 3, 5, { k: 'up' + p.slot });
    if (full) for (let i = 0; i < 6; i++) { const u = mod(t * 0.55 + i / 6, 1), a = i * 2.39 + Math.floor(t * 0.55 + i / 6) * 1.7, x = e.x + Math.cos(a) * R1, y = e.y + Math.sin(a) * R1 - 34 * G * u / CFG.VIEW.tilt, s = (u < 0.5 ? 2 : 1) * G; ctx.globalAlpha = al * (1 - u) ** 0.5; ctx.fillStyle = u < 0.3 ? '#fff6e6' : '#ffd84d'; ctx.fillRect(x, y, s, s / CFG.VIEW.tilt); } ctx.globalAlpha = 1;
  },
  // 頭上的小鍵帽「R」：滿的那一刻跳出來，3 秒後收掉（之後看圈和下面的圓鈕）
  cap(ctx, p) {
    if (!this.show(p) || p.down || !ultFull(p)) return; const t = this.age(p); if (t > 3) return; const G = 1 / CFG.VIEW.worldPx, s = t < 0.12 ? 1.6 - 0.6 * t / 0.12 : 1, a = clamp((3 - t) / 0.3, 0, 1);
    ctx.save(); upright(ctx, p.x, p.y); ctx.translate(p.x, p.y - 66 * G); ctx.scale(s * G, s * G); ctx.globalAlpha = a; ctx.fillStyle = INK; ctx.fillRect(-11, -11, 22, 22); ctx.fillStyle = '#ffd84d'; ctx.fillRect(-9, -9, 18, 18); ctx.fillStyle = '#2b231c'; ctx.fillRect(-7, -7, 14, 14); ctx.font = '900 13px ' + GAME_FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffd84d'; ctx.fillText('R', 0, 1); ctx.restore();
  },
  // 下面那排的圓鈕（水瓶右邊）：外圈同樣的 n 段，中間寫名字；滿了金框、鍵帽 R 變金
  disc(ctx, p, x, by, ky) {
    const n = ultOf(p).need, k = Math.min(n, p.ult || 0), full = k >= n, r = 34; ctx.save();
    ctx.fillStyle = full ? '#3a2e18' : '#2b231c'; ctx.beginPath(); ctx.arc(x, by, r, 0, 7); ctx.fill(); ctx.lineWidth = 5;
    for (let i = 0; i < n; i++) { const g = 0.045, a0 = -Math.PI / 2 + i / n * TAU + g, a1 = -Math.PI / 2 + (i + 1) / n * TAU - g; ctx.strokeStyle = full ? '#ffd84d' : i < k ? p.color : '#16100c'; ctx.beginPath(); ctx.arc(x, by, r - 3, a0, a1); ctx.stroke(); }
    if (full) { const g = ctx.createRadialGradient(x, by, r * 0.6, x, by, r * 1.7); g.addColorStop(0, `rgba(255,190,90,${0.3 + 0.12 * Math.sin(W.t * 5)})`); g.addColorStop(1, 'rgba(255,190,90,0)'); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(x - 60, by - 60, 120, 120); ctx.globalCompositeOperation = 'source-over'; }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `900 16px ${SERIF_FONT}`; ctx.fillStyle = full ? '#ffd84d' : '#9e9287'; ctx.fillText(ultOf(p).name, x, by + 1);
    keyCap(ctx, x, ky, 'R'); if (full) { ctx.strokeStyle = '#ffd84d'; ctx.lineWidth = 2; ctx.strokeRect(x - 14, ky - 10, 28, 20); } ctx.restore();
  },
  // 隊友那行血條右邊的小圈；滿了變金、寫「大招」。回傳佔幾格寬
  miniW(p) { return !this.show(p) ? 0 : ultFull(p) ? 60 : 24; },
  mini(ctx, p, x, y) {
    if (!this.show(p)) return; const n = ultOf(p).need, k = Math.min(n, p.ult || 0), full = k >= n, arc = (a, c) => { ctx.strokeStyle = c; ctx.beginPath(); ctx.arc(x + 9, y, 6.5, -Math.PI / 2, -Math.PI / 2 + a); ctx.stroke(); }; ctx.save(); ctx.lineWidth = 3; arc(TAU, '#16100c'); if (k) arc(TAU * k / n, full ? '#ffd84d' : p.color);
    if (full) { ctx.font = '900 13px ' + GAME_FONT; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffd84d'; ctx.fillText('大招', x + 22, y); } ctx.restore();
  },
};
