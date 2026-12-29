// DECKSTRIKE · cellar_rooms.js：賭桌房、祭壇房的畫面（畫法 docs/畫面規範.md「賭桌和祭壇」；位置和時間 table.js）
//   賭桌：看 room.bets；自己的桌子亮、別人的暗一階。祭壇：事件 burn（s 誰、id 招式）演牌燒掉；牌燒了之後的三選一走 Run.offers（room_ui.js rewardStage）
'use strict';
const SKULL22 = ['......KKKKKKKKKK......', '....KKBBBBBBBBBBKK....', '...KBBBBBBBBBBBBBbK...', '..KBBBBBBBBBBBBBBbbK..', '.KBBBBBBBBBBBBBBBBbbK.', '.KBBBBBBBBBBBBBBBBbbK.', 'KBBBBBBBBBBBBBBBBBbbbK', 'KBBBKKKKBBBBKKKKBBbbbK', 'KBBKKKKKKBBKKKKKKBbbbK', 'KBBKKKKKKBBKKKKKKBbbbK', 'KBBKKKKKKBBKKKKKKBbbbK', 'KBBBKKKKBKKBKKKKBBbbbK', '.KBBBBBBBKKBBBBBBbbbK.', '.KbBBBBBKKKKBBBBBbbbK.', '..KKBBBBBBBBBBBBBbbKK..', '...KBBKBBKBBKBBKbbK...', '...KBBKBBKBBKBBKbbK...', '...KbBKbBKbBKbBKbbK...', '....KKKKKKKKKKKKKK....'].map(r => r.slice(0, 22));
const GEM13 = ['...KKKKKKK...', '..KBSSSAAAK..', '.KSBSSAAAAsK.', 'KSSSBSAAAAssK', 'KKKKKKKKKKKKK', 'KSSAAAAAAsssK', '.KSSAAAAsssK.', '..KSAAAAssK..', '...KAAAssK...', '....KAAsK....', '.....KsK.....', '......K......'];
const dimPen = (R, k) => (k ? (x, y, w, h, c) => R(x, y, w, h, mixHex(c, '#120e0b', k)) : R);
const pixRows = (R, rows, x, y, one) => rows.forEach((r, j) => [...r].forEach((c, i) => { const f = RELIC_PAL[c]; if (f) R(x + i, y + j, 1, 1, one || f); }));
// 桌子 132 寬：桌面、垂下來的桌布（主人的顏色＋金邊）、桌腳。原點＝前緣貼地的中間
function tblArt(R0, col, dim) {
  const R = dimPen(R0, dim), c = mixHex(col, '#241812', 0.62), h = mixHex(col, '#3a2a1c', 0.42), l = mixHex(col, '#120c0a', 0.78), W2 = OBJ_WOOD, B = OBJ_BRASS, H = 66;
  for (const x of [-H + 5, H - 11]) { R(x, -22, 6, 22, W2.mid); R(x, -22, 1, 22, W2.hi); R(x - 1, -3, 8, 3, W2.lo); }
  R(-H, -60, 2 * H, 40, W2.mid); R(-H, -60, 2 * H, 1, W2.edge); R(-H, -23, 2 * H, 4, W2.hi); R(-H, -20, 2 * H, 2, W2.lo); R(-H, -60, 1, 40, W2.hi);
  R(-H + 5, -57, 2 * H - 10, 33, c); R(-H + 5, -57, 2 * H - 10, 1, h); for (const [x, y, w, q] of [[-H + 8, -54, 2 * H - 16, 1], [-H + 8, -28, 2 * H - 16, 1], [-H + 8, -54, 1, 27], [H - 9, -54, 1, 27]]) R(x, y, w, q, B.mid);
  for (let x = -52; x < 52; x++) { const y = -14 + Math.round(3 * Math.abs(Math.sin((x + 52) / 104 * Math.PI * 4))), v = Math.sin(x * 0.5); R(x, -24, 1, y + 24, v > 0.35 ? h : v < -0.6 ? l : c); R(x, y, 1, 1, B.mid); if (x % 5 === 0) R(x, y + 1, 1, 2, B.hi); }
}
// 押的東西：桌上大的（還沒押）、押了之後放右下角的小的
const BET_ART = {
  gold: R => { for (const [a, b] of [[-8, 0], [0, 1], [8, 0], [-4, -3], [4, -3], [0, -6]]) { R(a - 4, b - 4, 9, 5, '#0a0705'); R(a - 3, b - 3, 7, 3, '#94702f'); R(a - 3, b - 3, 7, 1, '#ffd84d'); R(a - 2, b - 2, 3, 1, '#ffc764'); } },
  blood: R => { R(-7, -13, 15, 10, '#0a0705'); R(-5, -3, 11, 5, '#0a0705'); R(-6, -12, 13, 8, '#94702f'); R(-6, -12, 2, 8, '#d0a650'); R(-6, -12, 13, 3, '#8c2a28'); R(-5, -12, 9, 1, '#e5484d'); R(-1, -4, 3, 4, '#94702f'); R(-4, 0, 9, 1, '#d0a650'); },
  goldS: R => { for (const [a, b] of [[-5, 0], [0, 0], [-3, -2]]) { R(a, b, 6, 3, '#0a0705'); R(a + 1, b, 4, 2, '#ffd84d'); } },
  bloodS: R => { R(-3, -4, 7, 6, '#0a0705'); R(-2, -3, 5, 4, '#8c2a28'); R(-2, -3, 5, 1, '#e5484d'); },
};
const tblCol = slot => CFG.COLORS[(slot - 1) % CFG.COLORS.length];
function drawTable(ctx, x, y, b, col, me, sel) {
  const P = CFG.VIEW.worldPx, G = 1 / P, u = b && b.pick != null ? W.t - b.end : -1, win = u >= 0 && b.pick === tblEnd(b), over = u > 2.2, D = over ? 0.5 : me ? 0 : 0.42, S = tblSkulls(b), lit = win && !over;
  pxShadow(ctx, x + 5, y - 7, 90, 26); if (!over) glow(ctx, x, y - 34, lit ? '#8fd8ff' : WARM, lit ? 110 : 84, me ? 0.24 : 0.12);
  ctx.save(); upright(ctx, x, y); const at = (X, Y) => [x + Math.round(X) * G, y + Math.round(Y) * G], put = (key, r, f, X = 0, Y = 0, raw) => blit(ctx, spriteOf(key, r, g => f(raw ? (a, q, w, h, c) => { g.fillStyle = c; g.fillRect(a * G, q * G, w * G, h * G); } : obsPen(g, objLook()).R), raw ? { raw: true } : undefined), ...at(X, Y));
  put(`tbl|${col}|${D}|${Run.floor}`, 106, R => tblArt(R, col, D));
  if (!b) TBL.bets.forEach((k, i) => { const X = i ? 32 : -32; if (sel === i) put('betsel', 32, R => { for (const [a, q, w, h] of [[-15, -13, 30, 1], [-15, 6, 30, 1], [-15, -13, 1, 20], [14, -13, 1, 20]]) R(a, q, w, h, '#ffd84d'); }, X, -31); put(`bet|${k}|${D}`, 30, R => BET_ART[k](dimPen(R, D)), X, -27); });
  else if (u < 0 || (!win && u < 0.6)) put(`bets|${b.bet}|${D}`, 30, R => BET_ART[b.bet + 'S'](dimPen(R, D)), 57, -27);
  const gm = b && S[b.gem]; if (gm && gm.up > 0 && !win) put(`gem|${D}`, 22, R => pixRows(dimPen(R, D), GEM13, -6, -11), gm.x, -31 + gm.y);
  for (const s of [...S].sort((a, c) => a.y - c.y)) {
    const X = s.x, Y = -31 + s.y, on = b && sel >= 0 && Math.round(X / TBL.side) + 1 === sel && u < 0, q = !b && !D ? 0.25 : D, sk = (Yy, X1 = X) => put(`sk|${q}`, 28, R => pixRows(dimPen(R, q), SKULL22, -11, -19), X1, Yy);
    put('skshd', 28, R => { R(-9, 0, 19, 1, 'rgba(0,0,0,.4)'); R(-10, -2, 21, 2, 'rgba(0,0,0,.4)'); }, X, Y + 1, true);
    if (s.go) { for (const k of [1, 2]) { ctx.globalAlpha = 0.18 / k; sk(Y, X - s.go * k * 5); } ctx.globalAlpha = 1; }
    if (on) for (const [a, c] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [1, -1], [-1, 1], [1, 1]]) put('skY', 28, R => pixRows(R, SKULL22, -11, -19, '#ffd84d'), X + a, Y - 2 + c, true);
    sk(on ? Y - 2 : Y - s.up);
  }
  if (lit) {   // 寶石飛起來、放大一倍、光一格一格轉（下面不畫，不蓋到骷髏頭）
    const gy = -58 - Math.round(30 * (1 - (1 - clamp(u / 0.35, 0, 1)) ** 2)), fr = animF(8, 8);
    put(`ray|${fr}`, 52, R => { for (let i = 0; i < 8; i++) { const a = (i + fr / 8) * TAU / 8; if (Math.sin(a) > 0.3) continue; for (let r = 17; r < (i % 2 ? 26 : 34); r += 2) R(Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r), 2, 2, r < 21 ? '#dff0ff' : '#4fa3ff'); } }, gm.x, gy);
    put('gem2', 32, R => GEM13.forEach((r, j) => [...r].forEach((c, i) => { const f = RELIC_PAL[c]; if (f) R(i * 2 - 13, j * 2 - 12, 2, 2, f); })), gm.x, gy);
  }
  if (u >= 0 && u < 0.6 && !win) { const c = (b.pick - 1) * TBL.side; for (let i = 0; i < 7; i++) { const a = Math.PI * (1 + i / 6), r = 6 + 14 * u / 0.6; put('tdust', 8, R => R(-1, -1, 3, 3, '#7a6a58'), c + Math.cos(a) * r, -32 + Math.sin(a) * r * 0.4); } }
  ctx.restore();
  // 字：猜中放寶石旁邊（往桌子中間那側）、猜錯放骷髏頭上面一點；再高會被上面的房名、教學蓋住。隊友的放正上方（放旁邊會疊到自己的下一招）
  if (u > (win ? 0 : 0.2) && !over) onTop(c => { const s = !win || !me ? 0 : gm.x > 1 ? -1 : 1, X = x + (s ? gm.x + s * 38 : 0) * G, Y = y - (!me ? (win ? 128 : 94) : win ? 84 : 79) * G, T = win ? '猜中了' : '猜錯了'; c.save(); upright(c, x, y); c.font = `900 ${me ? 24 : 17}px ${GAME_FONT}`; c.textAlign = s > 0 ? 'left' : s < 0 ? 'right' : 'center'; c.lineWidth = 5; c.strokeStyle = '#0a0705'; c.strokeText(T, X, Y); c.fillStyle = win ? '#ffd84d' : '#c8b898'; c.fillText(T, X, Y); c.restore(); });
}
// 祭壇：石台、暗紅長布、兩邊壁龕的小頭骨、台上的火。burn 0～1：火竄高、牌掉進去從下往上燒掉、灰往上飄
function drawAltar(ctx, cx, cy, used, q) {
  const G = 1 / CFG.VIEW.worldPx, y = cy + 16, burn = q ? clamp((q.t - 0.15) / 1, 0, 1) : 0, hot = Math.sin(Math.PI * burn); drawDais(ctx, cx, cy + 12); pxShadow(ctx, cx + 5, y, 56, 12); glow(ctx, cx, y - 40, used && !q ? WARM : '#ff6a3a', 90 + 50 * hot, 0.26 + 0.2 * hot);
  ctx.save(); upright(ctx, cx, y);
  blit(ctx, spriteOf(`altar|${Run.floor}`, 60, g => { const { R } = obsPen(g, objLook()), L = objLook(); stoneBlock(R, L, -40, -5, 80, 5, 3); stoneBlock(R, L, -30, -25, 60, 18, 0); stoneBlock(R, L, -36, -30, 72, 6, 5);
    for (const x of [-27, 19]) { R(x, -22, 8, 12, L.faceLine); R(x + 1, -21, 6, 11, '#120c0a'); R(x + 2, -17, 4, 4, '#b8a88c'); R(x + 2, -16, 1, 1, '#0a0705'); R(x + 4, -16, 1, 1, '#0a0705'); R(x + 3, -13, 2, 1, '#8a7c66'); }
    R(-13, -35, 26, 27, '#6a1c22'); R(-13, -35, 26, 1, '#9c2a30'); R(-13, -35, 2, 27, '#8a262c'); R(-13, -30, 26, 1, '#4a1218'); for (let x = -13; x < 13; x += 3) R(x, -8, 2, 2, '#94702f'); R(-13, -9, 26, 1, '#94702f'); R(-1, -26, 2, 12, '#94702f'); R(-4, -23, 8, 2, '#94702f');
    R(-19, -40, 38, 3, OBJ_IRON.hi); R(-19, -37, 38, 2, OBJ_IRON.mid); R(-15, -35, 30, 2, OBJ_IRON.lo); R(-16, -41, 32, 1, '#5a1a0c'); }), cx, y);
  blit(ctx, flameSprite(Math.round(14 + 3 * hot), Math.round((used && !q ? 12 : 26) + 26 * hot), animF(8, 8), FLAME.boss, 'boss'), cx, y - 40 * G);
  if (q) {
    const k = clamp(q.t / 0.2, 0, 1), up = clamp((q.t - 0.15) / 0.5, 0, 1), w = 30, h = 38, x0 = cx - w / 2 * G, y0 = y - (120 - 44 * k * k) * G, F = FIN_COLS[CARD_COL[q.id]] || { col: '#9f7f63' };
    if (up < 1) { ctx.save(); ctx.beginPath(); for (let i = 0; i < w; i += 2) ctx.rect(x0 + i * G, y0 - G, 2 * G, Math.max(0, h * (1 - up * 1.3) + 9 * up * hash2(i, 2, 2)) * G); ctx.clip(); const r = (a, b, c, d, f) => { ctx.fillStyle = f; ctx.fillRect(x0 + a * G, y0 + b * G, c * G, d * G); }; r(0, 0, w, h, '#0a0705'); r(1, 1, w - 2, h - 2, F.col); r(2, 2, w - 4, h - 4, mixHex(F.col, '#1c150f', 0.6)); const im = cardArtImage({ id: q.id, tr: CARDS[q.id].tr }); if (im.complete && im.naturalWidth) { ctx.imageSmoothingEnabled = false; ctx.drawImage(im, x0 + 3 * G, y0 + 6 * G, 24 * G, 16 * G); } r(7, 27, 16, 2, '#f3e6cc'); ctx.restore(); }
    for (let i = 0; i < 16; i++) { const v = clamp(burn * 1.5 - i * 0.03, 0, 1); if (v <= 0 || v >= 1) continue; ctx.globalAlpha = 1 - v; ctx.fillStyle = i % 3 ? '#ff8a3d' : '#9c8d76'; const s = (i % 3 ? 2 : 3) * G; ctx.fillRect(cx + Math.sin(i * 2.4 + v * 4) * (10 + 16 * v) * G, y - (44 + 90 * v + hash2(i, 1, 1) * 14) * G, s, s); }
  }
  ctx.restore();
}
const CellarRooms = {
  burns: [], last: '',
  reset() { this.burns = []; },
  add(ev) { if (ev.k !== 'burn') return; const p = playerBySlot(ev.s); if (p) this.burns.push({ s: ev.s, id: ev.id, room: p.room, t: 0 }); if (ev.s === Net.mySlot) FinFx.jolt(3, 'd'); },
  update(dt) { for (const q of this.burns) q.t += dt; this.burns = this.burns.filter(q => q.t < 1.15); },
  altar(ctx, room, cx, cy, used) { drawAltar(ctx, cx, cy, used, this.burns.find(q => q.room === room.id)); },
  // 桌子跟人排前後
  stand(ctx, near, list, me) {
    for (const r of near) if (ROOM_KINDS[r.kind].obj === 'table') for (const s of Run.order) { const v = tblSpot(r, s), own = s === Net.mySlot; list.push([v.y, () => drawTable(ctx, v.x, v.y, tblBet(r, s), tblCol(s), own, own && me && !me.down ? tblSel(me, r) : -1)]); for (const q of [-1, 1]) list.push([v.y - 34, () => drawCandleAt(ctx, v.x + q * 98, v.y - 34, q > 0 ? 1 : 0)]); }
  },
  // 按 E：押、指。回傳有沒有接走這一下
  use(p) { const r = myRoom(), b = tblBet(r, p.slot), i = tblSel(p, r); if (i < 0) return; if (!b) { if (!this.no(p, i)) runDo({ k: 'table', bet: TBL.bets[i] }); } else runDo({ k: 'table', pick: i }); },
  no(p, i) { const g = Run.gold[p.slot] || 0, need = CFG.CELLAR && CFG.CELLAR.bet || { gold: 30, blood: 0.2 }; return i ? (p.hp <= Math.ceil(p.maxhp * need.blood) ? '血不夠押' : '') : g < need.gold ? `金幣不夠（${g}）` : ''; },
  // 走近了頭上的說明（跟小屋的說明框同一種）
  tip(me) {
    if (!me || RoomUI.on || me.down) return null; const room = myRoom(), obj = room && ROOM_KINDS[room.kind].obj, near = nearObj(me), box = (n, l, k, dim) => `<b${dim ? ' class="dk"' : ''}>${n}</b>${l ? `<p>${l}</p>` : ''}${k ? `<div>${nk('E', k)}</div>` : ''}`;
    if (obj === 'table' && near) { const v = tblSpot(room, me.slot), b = tblBet(room, me.slot), i = tblSel(me, room); if (i < 0) return null; const no = !b && this.no(me, i); return { x: me.x, y: v.y - (b ? 104 : 122), html: b ? `<div style="margin:0">${nk('E', '指這個')}</div>` : box(i ? '押兩成血' : '押 30 金幣', no || '猜中，遺物三選一', no ? '' : '押下去', no) }; }
    if (obj === 'altar' && near && !this.burns.some(q => q.s === me.slot)) { const c = roomMid(room), left = (Run.offers[me.slot] || []).length, used = objLeft(room, me.slot) <= 0; return { x: c.x, y: c.y - 100, html: left ? box('祭壇', '還沒選完', '選一張招式') : used ? box('祭壇', '你用過了', '', 1) : box('祭壇', '獻掉一張招式，換一張別色的', '打開') }; }
    return null;
  },
  sync() {
    const me = App.screen === 'fight' && W.mode === 'fight' && !Run.hut ? playerBySlot(Net.mySlot) : null, T = this.tip(me), d = $('roomTip'), h = T ? T.html : ''; if (h !== this.last) { this.last = h; d.innerHTML = h; d.style.display = h ? '' : 'none'; }
    if (T) { const s = R.toScreen(T.x, T.y); d.style.left = `${Math.round(clamp(s.x - d.offsetWidth / 2, 16, innerWidth - d.offsetWidth - 16))}px`; d.style.top = `${Math.round(Math.max(16, s.y - d.offsetHeight))}px`; }
  },
};
const nk = (k, t) => `<span class="nk"><kbd>${k}</kbd>${t}</span>`;
// 祭壇的面板：左邊挑一張（點右邊左鍵排的），確定才燒
const AltarUI = {
  u: null, tagArt: null,
  can: c => !!c && !isBoost(c) && !!CARD_COL[c.id],
  stage(me, room) {
    if (objLeft(room, me) <= 0) return ['祭壇', '這個祭壇你用過了', '', `<div class="alt-w"><div class="alt-slot">${this.fire()}用過了</div></div>`];
    const rw = Run.rows[me], c = [...rw.left, ...rw.bag].find(c => c.u === this.u && this.can(c)), one = rw.left.filter(x => !isBoost(x)).length < 2 && c && rw.left.includes(c);
    return ['祭壇', '每人一次', '', `<div class="alt-w">${c ? cardHTML(c, 'l', '', '', '', { ch: Run.chars[me] }) : `<div class="alt-slot">${this.fire()}點右邊左鍵排的一張招式</div>`}<div class="alt-t"><b>獻掉一張招式</b>從另外兩個顏色的招式裡選一張拿走，上面已經插好一張 1 級強化。<br><button class="btn${c && !one ? ' burn' : ' dis'}"${c && !one ? ` data-altar="${c.u}"` : ''}>${one ? '左鍵至少留 1 招' : c ? `把「${esc(CARDS[c.id].name)}」丟進火裡` : '先選一張'}</button></div></div>`];
  },
  fire() { if (!this.art) { const cv = newCv(40, 40), g = cv.getContext('2d'), R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); }; pxFlame(R, 20, 33, 11, 24, 2, FLAME.boss); R(5, 33, 30, 2, OBJ_IRON.hi); R(7, 35, 26, 2, OBJ_IRON.mid); R(11, 37, 18, 1, OBJ_IRON.lo); this.art = cv.toDataURL(); } return `<img src="${this.art}" alt="">`; },
  // 三選一的牌腳：已經插好的那張強化
  tag: b => (b ? `<div class="alt-b"><img src="${boostIconURL(b.id)}" alt="">${BOOSTS[b.id].name}<small>${b.lv} 級</small></div>` : ''),
};
