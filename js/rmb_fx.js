// DECKSTRIKE · rmb_fx.js：右鍵帶上收尾的顏色（畫面規範「右鍵帶顏色」）：圓鈕的樣子、下一招旁邊的小滑鼠、用掉時多出來的那一下
//   三色靠形狀分得出來，不靠顏色：紅＝往下的尖角（多砸一下）、藍＝往右的箭頭（冷卻減半）、黃＝往外一圈的尖角（範圍變大）
//   看 p.rmbC（rmbColOf）右鍵現在帶的顏色；事件（房主發給每台電腦；rmbuse 自己的馬上演，房主轉回來的不再演）：
//   rmbuse { s, c, x, y, w, t } 按下右鍵、用掉顏色（黃的直線類（突進斬、衝撞）才有 w 多寬、t 衝幾秒）；rmbwide { s, x, y, r } 黃的圓圈類炸開；rmbsmash { s, x, y, r, t 幾秒後砸到, pois } 紅的多砸一下；rmbsmashhit { s, x, y, ids } 砸到誰（只有自己用）
'use strict';

const RMB_COL = { R: { w: '多砸一下', s: '＋砸' }, B: { w: '冷卻減半', s: '快一半' }, Y: { w: '範圍變大', s: '變大' } }, RMB_SLOWER = { w: '冷卻少四分之一', s: '快一點' };   // 藍減得少的角色（CFG.FINISH.rmb.cdBy）
const rmbWord = (c, ch) => (c === 'B' && CFG.FINISH.rmb.cdBy[ch] ? RMB_SLOWER : RMB_COL[c]);
const rmbColOf = p => (p && p.rmbC ? p.rmbC.c : '');
// 圓鈕亮哪一色：竊影者還能「衝回去」、正在衝回去的時候用不到顏色，先不亮
const rmbLit = p => (p && ((p.recast && p.recast.x != null) || (p.act && p.act.kind === 'dashslash' && p.act.back)) ? '' : rmbColOf(p));
const RmbFx = {
  list: [], col: '', old: '', t: 9, used: null, cut: 0,   // col 圓鈕現在畫的顏色、old 換掉的那色、t 換上多久；used 剛用掉的 { c, t }；cut 這次冷卻被砍掉幾成
  reset() { this.list = []; this.col = this.old = ''; this.t = 9; this.used = null; this.cut = 0; },
  add(ev) {
    if (ev.k === 'rmbuse') { if (ev.s === Net.mySlot) { this.used = { c: ev.c, t: 0 }; this.cut = ev.c === 'B' ? 1 - rmbBlue((playerBySlot(ev.s) || {}).char) : 0; } if (ev.w) this.list.push({ k: 'line', n: this.id = (this.id || 0) + 1, s: ev.s, x: ev.x, y: ev.y, x1: ev.x, y1: ev.y, w: ev.w, T: ev.t, age: 0 }); }
    if (ev.k === 'rmbwide') { this.list.push({ k: 'ring', n: this.id = (this.id || 0) + 1, s: ev.s, x: ev.x, y: ev.y, r: ev.r, T: 0.12, age: 0 }); FinFx.drops(ev, 8, [FIN_COLS.Y.col, '#6e5214']); }
    if (ev.k === 'rmbsmash') this.list.push({ k: 'smash', n: this.id = (this.id || 0) + 1, s: ev.s, x: ev.x, y: ev.y, r: ev.r, t: ev.t, T: ev.t, pois: ev.pois, age: 0 });
    if (ev.k === 'rmbsmashhit' && ev.s === Net.mySlot) { FinFx.jolt(6, 'd'); for (const id of ev.ids || []) { const e = enemyById(id); if (!e) continue; const v = viewPos(e); Feel.hit(e, angTo(ev, v), 0); PFX.hitAt.set(e.id, PFX.t); PFX.add('hit', v.x, v.y, { aim: -Math.PI / 2, height: PFX.heightOf(e) }); } }
  },
  update(dt) {
    const me = playerBySlot(Net.mySlot), c = rmbLit(me); this.t += dt;
    if (c !== this.col) { this.old = c ? this.col : ''; this.col = c; if (c) { this.t = 0; } }
    if (this.used && (this.used.t += dt) > 0.9) this.used = null; if (me && me.cd <= 0 && !this.used) this.cut = 0;
    for (const q of this.list) {
      q.age += dt; const p = playerBySlot(q.s); if (q.k === 'line' && p && q.age <= q.T + dt) { const v = FinFx.at(p); q.x1 = v.x; q.y1 = v.y; }
      if (q.k === 'smash' && q.age >= q.T && !q.hit) { q.hit = 1; FinFx.drops(q, 9, q.pois ? [STATUS_C.poison, '#4a9a2a'] : ['#6e1c20', '#c03a3e', '#6e6052']); if (q.pois) PFX.add('die', q.x, q.y, { pal: 'poison', mate: q.s !== Net.mySlot }); }
    }
    this.list = this.list.filter(q => q.age < q.T + 0.4);
  },
  // ---------- 世界裡 ----------
  draw(ctx, ground) {
    const G = 1 / CFG.VIEW.worldPx;
    for (const q of this.list) { const id = 'rm' + q.n, out = (q.age - q.T) / 0.3; ctx.save(); ctx.globalAlpha = q.s === Net.mySlot ? 1 : 0.6;
      if (q.k === 'smash') {   // 跟雙色「再砸」同一道；落地時地上一塊紅亮一下、粗圈推到真的打得到的半徑（右鍵自己的光很多，細的看不到）
        DuoFx.R(ctx, q, ground, G, id); const o = (q.age - q.T) / 0.34;
        if (ground && o >= 0 && o < 1) { const k = 1 - (1 - Math.min(1, o * 2.5)) ** 2, f = o < 0.5 ? 1 : 2 - 2 * o; if (o < 0.45) pxRing(ctx, q.x, q.y, q.r * 0.5 * k, 0.75, q.pois ? 'poison' : 'finR', q.r * 0.5 * G * 0.8, 3, { k: id + 'f' }); pxRing(ctx, q.x, q.y, q.r * (0.45 + 0.55 * k), f, q.pois ? 'poison' : 'finR', 8, 7, { k: id + 'o' }); }
      }
      else if (ground && q.k === 'ring' && out < 1) { const k = Math.min(1, q.age / q.T), f = out > 0 ? 1 - out : 1; pxDots(ctx, q.x, q.y, q.r, 'finY', 0.9 * f, 6, 4, { k: id + 'd' }); pxRing(ctx, q.x, q.y, q.r * (0.62 + 0.38 * k), f, 'finY', 5, 5, { k: id + 'r' }); }   // 平常的邊（六成）往外推到新的邊
      else if (ground && q.k === 'line' && out < 1) {   // 突進斬那種：真的打得到的寬度，兩條邊從中間往外張開
        const f = out > 0 ? 1 - out * out : 1, k = Math.min(1, q.age / 0.08), lit = out > 0 && out < 0.5, dx = q.x1 - q.x, dy = q.y1 - q.y, L = Math.hypot(dx, dy), a = Math.atan2(dy, dx); if (L > 8) { pxStreak(ctx, q.x, q.y, a, 0, L + 10, q.w / 2, 'finY', f, { k: id + 'm', al: lit ? 0.8 : 0.5 });   // 砍下去那一刻整塊亮一下
          for (const s of [-1, 1]) { const o = s * q.w / 2 * (0.62 + 0.38 * k); pxStreak(ctx, q.x - Math.sin(a) * o, q.y + Math.cos(a) * o, a, 0, L + 4, (lit ? 6 : 4) * G, 'finY', f, { k: id + 'e' + s }); } }
      }
      ctx.restore(); }
  },
  // 下一招旁邊一隻小滑鼠：右鍵好了、又帶著顏色才畫；不動、不閃（render.js drawNextCards 已經 upright，x＝最後一張小圖的右邊）
  pip(ctx, me, x, y) {
    const col = rmbLit(me); if (!col || me.cd > 0) return; const u = 1.25, F = FIN_COLS[col].col, B = (X, Y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x + X * u, y + Y * u, w * u, h * u); };
    B(1, 0, 10, 15, INK); B(0, 1, 12, 13, INK); B(1, 1, 10, 13, '#cbbeb3'); B(6, 1, 5, 5, F); B(5, 1, 1, 5, INK); B(1, 6, 10, 1, INK);   // 滑鼠，右鍵那半塊是顏色
    ctx.save(); ctx.translate(x + 23 * u, y + 7.5 * u); ctx.scale(u * 0.36, u * 0.36); this.shape(ctx, col, 7, 1); ctx.restore();
  },
  // ---------- 圓鈕 ----------
  // 外圈的尖角：r 圓鈕半徑
  shape(ctx, c, r, big = 0) {
    const tri = (x, y, a, w, h) => { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(w / 2, 0); ctx.lineTo(0, h); ctx.closePath(); ctx.lineWidth = big ? 6 : 4; ctx.strokeStyle = INK; ctx.lineJoin = 'miter'; ctx.stroke(); ctx.fillStyle = FIN_COLS[c].col; ctx.fill(); ctx.restore(); };
    if (c === 'R') { if (big) return tri(0, -10, 0, 26, 22); for (const [a, w, h] of [[0.62, 14, 10], [-0.62, 14, 10], [0, 24, 17]]) tri(-Math.sin(a) * (r - 1), Math.cos(a) * (r - 1), 0, w, h); }   // 都朝下
    if (c === 'B') for (const [x, s] of big ? [[-12, 1], [2, 1]] : [[r, 1], [r + 7, 0.75]]) { ctx.beginPath(); const h = 12 * s, w = big ? 9 : 7; ctx.moveTo(x, -h); ctx.lineTo(x + w, 0); ctx.lineTo(x, h); ctx.lineWidth = big ? 9 : 7; ctx.strokeStyle = INK; ctx.lineJoin = 'miter'; ctx.stroke(); ctx.lineWidth = big ? 5 : 4; ctx.strokeStyle = FIN_COLS.B.col; ctx.stroke(); }   // 兩道往右
    if (c === 'Y') { if (big) { for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; tri(-Math.sin(a) * 6, Math.cos(a) * 6, a, 12, 11); } return; } for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4; tri(-Math.sin(a) * (r + 1), Math.cos(a) * (r + 1), a, 13, 9); } }   // 往外一圈
  },
  // 一整套：外圈＋尖角＋左上角的收尾圖示；k 放大幾倍、al 透明度
  frame(ctx, x, y, r, c, k = 1, al = 1, icon = 1) {
    const F = FIN_COLS[c]; ctx.save(); ctx.globalAlpha = al; ctx.translate(x, y); ctx.scale(k, k);
    this.shape(ctx, c, r); ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.stroke(); ctx.lineWidth = 4; ctx.strokeStyle = F.col; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.stroke();
    if (icon) { const s = 22, ix = -r - 5, iy = -r - 3; ctx.fillStyle = INK; ctx.fillRect(ix - 2, iy - 2, s + 4, s + 4); ctx.fillStyle = F.col; ctx.fillRect(ix, iy, s, s); ctx.fillStyle = INK; F.icon.forEach((q, j) => [...q].forEach((ch, i) => { if (ch === 'W') ctx.fillRect(ix + 2 + i * 2, iy + 2 + Math.floor((9 - F.icon.length) / 2) * 2 + j * 2, 2, 2); })); }
    ctx.restore();
  },
  // 字的下面：底色換成牌身那種暗色；藍用掉的時候，砍掉的那一段 0.4 秒內收乾淨
  under(ctx, x, y, r) {
    if (this.col) { ctx.fillStyle = FIN_COLS[this.col].body; ctx.beginPath(); ctx.arc(x, y, r - 3, 0, 7); ctx.fill(); }
    const u = this.cut && this.used ? Math.min(1, this.used.t / 0.4) : 1, a0 = -Math.PI / 2; if (u < 1) { ctx.fillStyle = 'rgba(79,163,255,0.75)'; ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r - 3, a0 + TAU * (1 - this.cut), a0 + TAU * (1 - this.cut * u * u)); ctx.closePath(); ctx.fill(); }
  },
  over(ctx, x, y, r, me, max) {
    const c = this.col, k = Math.min(1, this.t / 0.35), e = (1 - k) ** 2, U = this.used;
    // 藍：砍掉的那一段外圈一直是藍的虛線，看得出少轉了多少（還能再按一次時外圈是倒數，不畫）
    if (this.cut && me.cd > 0) {
      const a0 = -Math.PI / 2, F = FIN_COLS.B.col; ctx.save();
      if (!me.recast) { ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(x, y, r + 2, a0 + TAU * (1 - this.cut), a0 + TAU); ctx.stroke(); ctx.lineWidth = 3; ctx.strokeStyle = F; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.arc(x, y, r + 2, a0 + TAU * (1 - this.cut), a0 + TAU); ctx.stroke(); } ctx.restore();
      if (U) { ctx.save(); ctx.globalAlpha = U.t < 0.6 ? 1 : (0.9 - U.t) / 0.3; ctx.font = '900 14px ' + GAME_FONT; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.strokeText(rmbWord('B', me.char).w, x, y - r - 14 - 6 * Math.min(1, U.t * 4)); ctx.fillStyle = F; ctx.fillText(rmbWord('B', me.char).w, x, y - r - 14 - 6 * Math.min(1, U.t * 4)); ctx.restore(); }
    }
    if (U && U.t < 0.25) this.frame(ctx, x, y, r, U.c, 1 + U.t * 1.6, 1 - U.t / 0.25, 0);   // 用掉：整圈往外散
    if (!c) return;
    if (this.old && k < 1) this.frame(ctx, x, y, r, this.old, 1 + k * 0.35, 1 - k, 0);   // 被蓋掉的那色往外散
    if (k < 1) { ctx.save(); ctx.globalAlpha = 1 - k; ctx.lineWidth = 5; ctx.strokeStyle = FIN_COLS[c].col; ctx.beginPath(); ctx.arc(x, y, r + 34 * e, 0, 7); ctx.stroke(); if (this.t < 0.1) { ctx.globalAlpha = 0.7; ctx.fillStyle = '#fff6e6'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); } ctx.restore(); }   // 換上：一圈往裡收、閃一下
    this.frame(ctx, x, y, r, c, 1 + 0.3 * e);
    if (!(me.cd > 0) && !me.recast) { ctx.font = '900 11px ' + GAME_FONT; ctx.textAlign = 'center'; ctx.fillStyle = FIN_COLS[c].col; ctx.fillText(rmbWord(c, me.char).s, x, y + 14); }
  },
};
