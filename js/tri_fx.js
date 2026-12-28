// DECKSTRIKE · tri_fx.js：三色大招的畫面（畫面規範「三色大招」）：同一輪連著放完紅、藍、黃三串，第三個收尾把三串一起算
//   七個角色共用：原本的收尾照演，這裡只加「三色的份量」。顏色一律照打的順序（cs＝'RBY' 這種，最後一個字＝這個收尾的顏色）
//   規則要給的：p.finTri 這一輪這組已經真的放完幾個（0、1、2；第三個放出去、停手、倒地、換一輪都歸 0）；
//   事件 fintri { s, cs, x, y 要打的地方（finAim） }：第三個收尾要放了（在前一色的動作 finduo 之前發，每台電腦都收得到）
'use strict';

const triWord = (c, ch) => '三色' + finName(c, ch);   // 三色砸、三色衝、三色掃…：三個字各一個顏色
const triSet = (L, R = rowRule(Net.mySlot)) => { const S = triRow(L, R); return S && Object.assign(S, { cs: S.P.map(q => q.c).join('') + S.r.c }); };   // 這副牌排的那一組：r 第三串、P 前兩串、cs 三個顏色
const triChip = (cs, ch, cls = '') => `<em class="trichip${cls}">${[...triWord(cs[2], ch)].map((t, i) => `<i style="background:${FIN_COLS[cs[i]].col}">${t}</i>`).join('')}</em>`;

const TriFx = {
  on: {}, hits: [], dark: 0,   // on 每個人準備要放的 { cs, t }；hits 打出去的
  reset() { this.on = {}; this.hits = []; this.dark = 0; },
  add(ev) { if (ev.k === 'fintri') this.on[ev.s] = { cs: ev.cs, x: ev.x, y: ev.y, t: 0 }; if (ev.k === 'finbreak') delete this.on[ev.s]; },
  update(dt) {
    for (const s in this.on) { const q = this.on[s], p = playerBySlot(+s); q.t += dt; if (!p || p.down || p.gone || q.t > 3) delete this.on[s]; }
    for (const h of this.hits) h.t += dt; this.hits = this.hits.filter(h => h.t < 0.5);
  },
  // 收尾打中那一刻（FinFx.step，每台電腦照動畫的時間）
  land(p, an, d, v) {
    const q = this.on[an.s]; if (!q || d.fin !== q.cs[2]) return; delete this.on[an.s];
    const u = d.spot && an.sx != null ? { x: an.sx, y: an.sy } : an.aim && an.aim.v ? an.aim.v : d.flip && q.x != null ? q : v, run = d.rush && !d.leap && !d.flip && dist(an, v) > 20;
    this.hits.push({ s: an.s, n: (this.id = (this.id || 0) + 1), cs: q.cs, g: q.g, x: u.x, y: u.y, x0: an.x, y0: an.y, k: run ? 'lane' : d.fin === 'Y' && d.arc === RING && d.range >= 80 ? 'spin' : 'drop', r: Math.max(50, Math.min(170, d.arc === RING ? d.range : 60)), t: 0 });
    FinFx.drops(u, 15, [...q.cs].map(c => FIN_COLS[c].col));
  },
  // 收尾的數字：三色打出來的（Fx.num 叫；tg＝同一下的；drawNums 挑最痛的那隻寫大一級、外圈三色）
  tag(n) { if (n.fin && typeof n.v !== 'string') { const h = this.hits.find(h => h.t < 0.45 && h.cs[2] === n.fin && dist(h, n) < h.r + 120); const w = h || Object.values(this.on).find(q => q.cs[2] === n.fin); if (w) { n.tri = w.cs; n.tg = w.g = w.g || {}; } } return n; },
  // 地板暗一下：在紅圈下面，紅圈、人、怪都照原來那麼亮
  drawDark(ctx) {
    const h = this.hits.find(h => h.s === Net.mySlot); if (!h) return; const a = h.t < 0.12 ? 1 : 1 - (h.t - 0.12) / 0.38, r = 620, g = ctx.createRadialGradient(h.x, h.y, 60, h.x, h.y, r);
    g.addColorStop(0, `rgba(6,4,3,${0.25 * a})`); g.addColorStop(0.35, `rgba(6,4,3,${0.62 * a})`); g.addColorStop(1, `rgba(6,4,3,${0.62 * a})`); ctx.fillStyle = g; ctx.fillRect(h.x - 1200, h.y - 1200, 2400, 2400);
  },
  gem(ctx, x, y, c, on, al = 1) {   // 一顆菱形：亮的有光邊，還沒放的只有空框
    const G = (on ? 1.5 : 1.1) / CFG.VIEW.worldPx, F = FIN_COLS[c].col, B = (X, Y, w, h, q) => { ctx.fillStyle = q; ctx.fillRect(x + X * G, y + Y * G, w * G, h * G); }; ctx.save(); ctx.globalAlpha *= al; upright(ctx, x, y);
    for (const [i, w] of [[-4, 1], [-3, 3], [-2, 5], [-1, 7], [0, 9], [1, 7], [2, 5], [3, 3], [4, 1]]) B(-w / 2, i - 0.5, w, 1, INK);
    for (const [i, w] of [[-3, 1], [-2, 3], [-1, 5], [0, 7], [1, 5], [2, 3], [3, 1]]) B(-w / 2, i - 0.5, w, 1, F);
    if (on) { B(-1.5, -1.5, 2, 2, '#fff6e6'); } else for (const [i, w] of [[-1, 1], [0, 3], [1, 1]]) B(-w / 2 - (w > 1 ? 1 : 0), i - 0.5, w + (w > 1 ? 2 : 0), 1, INK);
    ctx.restore();
  },
  // 腳邊三顆：放完一個亮一顆；兩顆亮＝下一個就是大招（轉快、腳下一圈第三色的點）
  feet(ctx) {
    const G = 1 / CFG.VIEW.worldPx, me = playerBySlot(Net.mySlot), S = me && !me.down && me.finTri > 0 && !this.on[me.slot] && triSet(deckOf(me.slot));
    if (S) {
      const n = me.finTri, r = 30 * G, a0 = FinFx.t * (n > 1 ? 3.2 : 1.1);
      if (n > 1) pxDots(ctx, me.x, me.y, r, 'fin' + S.cs[2], 0.55 + 0.35 * Math.sin(FinFx.t * 9), 6, 3, { k: 'trd' });
      [...S.cs].forEach((c, i) => { const a = a0 + i / 3 * TAU; this.gem(ctx, me.x + Math.cos(a) * r, me.y + Math.sin(a) * r, c, i < n); });
    }
    // 要放了：三圈往身上收、三顆飛到手上；集氣時留在手邊轉
    for (const s in this.on) { const q = this.on[s], p = playerBySlot(+s), v = p && FinFx.at(p), k = Math.min(1, q.t / 0.14); if (!v || p.room !== (myRoom() || {}).id) continue; const al = +s === Net.mySlot ? 1 : 0.6; if (k < 1) [...q.cs].forEach((c, i) => pxRing(ctx, v.x, v.y, (52 - 12 * i) * G * (1 - 0.7 * k), al, 'fin' + c, 2, 3 + i, { k: 'trg' + s + i })); }
  },
  hands(ctx) {
    const G = 1 / CFG.VIEW.worldPx;
    for (const s in this.on) { const q = this.on[s], p = playerBySlot(+s), v = p && FinFx.at(p), k = Math.min(1, q.t / 0.14); if (!v || p.room !== (myRoom() || {}).id) continue;
      const an = Fx.anims.find(a => a.s === +s && /^f/.test(a.key) && !a.land && !/\.[pq]/.test(a.key)), d = an && moveDef(p, an.key); if (d && d.fin === q.cs[2] && d.rush && !d.leap && !d.flip) { ctx.save(); this.lane(ctx, { x0: an.x, y0: an.y, x: v.x, y: v.y, cs: q.cs }, 0, G, 'tro' + s); ctx.restore(); }   // 衝的路上：三道跟著人
      const r = lerp(30, 17, k) * G, hx = Math.cos(p.aim) * 16 * G * k, hy = Math.sin(p.aim) * 12 * G * k; [...q.cs].forEach((c, i) => { const a = FinFx.t * 9 + i / 3 * TAU; this.gem(ctx, v.x + hx + Math.cos(a) * r, v.y + hy - 14 * G * k + Math.sin(a) * r * 0.8, c, 1, +s === Net.mySlot ? 1 : 0.6); }); }
  },
  draw(ctx, ground) {
    const G = 1 / CFG.VIEW.worldPx;
    for (const h of this.hits) {
      const id = 'tri' + h.n, t = h.t; ctx.save(); ctx.globalAlpha = h.s === Net.mySlot ? 1 : 0.6;
      if (ground) {
        const k = t / 0.45; if (k < 1) pxSplit(ctx, h.x, h.y, 80 * G, k, 'fin' + h.cs[2], 9, { k: id + 's' });
        // 三圈一個接一個往外：先打的在最外面。細的、很快散掉，不會看成打得到的範圍
        [...h.cs].forEach((c, i) => { const u = (t - i * 0.05) / 0.4; if (u > 0 && u < 1) pxRing(ctx, h.x, h.y, (30 * G + (Math.min(h.r * 1.5, Math.max(h.r, 130)) - 30 * G) * (1 - (1 - u) ** 2)), 1 - u, 'fin' + c, 4, 4 + i, { k: id + 'r' + i }); });
      } else this[h.k](ctx, h, t, G, id);
      ctx.restore();
    }
  },
  // 砸（和打在那隻身上的）：三道從三個方向落在同一點，前兩色先到
  drop(ctx, h, t, G, id) {
    upright(ctx, h.x, h.y); [...h.cs].forEach((c, i) => { const f = 1 - (t - i * 0.02) / 0.28, a = [Math.PI / 2 - 0.62, Math.PI / 2 + 0.62, Math.PI / 2][i]; if (f > 0) pxStreak(ctx, h.x, h.y, a, (i > 1 ? -170 : -140) * G, 0, (i > 1 ? 19 : 13) * G, 'fin' + c, f, { up: 1, k: id + 'd' + i }); });
  },
  // 衝：同一條路三道並排，前兩色在兩邊
  lane(ctx, h, t, G, id) {
    const V = finAlong(h.x - h.x0, h.y - h.y0), nx = -Math.sin(V.a), ny = Math.cos(V.a); upright(ctx, h.x0, h.y0);
    [...h.cs].forEach((c, i) => { const f = 1 - t / (i > 1 ? 0.3 : 0.24), o = [-13, 13, 0][i] * G; if (f > 0) pxStreak(ctx, h.x0 + nx * o, h.y0 - 12 * G + ny * o, V.a, 0, V.L + (i > 1 ? 26 : 8) * G, (i > 1 ? 9 : 6) * G, 'fin' + c, f, { up: 1, k: id + 'l' + i }); });
  },
  // 掃：同一圈裡三道刀光追著跑，第三色在最外面
  spin(ctx, h, t, G, id) {
    const u = Math.min(1, t / 0.16), f = t < 0.1 ? 1 : 1 - (t - 0.1) / 0.22; if (f <= 0) return;
    [...h.cs].forEach((c, i) => { const s = -1.2 + i / 3 * TAU; pxSwing(ctx, h.x, h.y, h.r * [0.62, 0.8, 0.97][i], { start: s, cur: s + 1.4 + 3 * u, fade: f }, 11 * G, 'fin' + c, { k: id + 'w' + i }); });
  },
};
