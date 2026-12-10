// DECKSTRIKE · card_art.js：牌的圖（畫面層）
//   一張牌畫成一張小圖：角色在下方朝上，畫出這一刀打到的範圍（形狀），每個特性在圖上畫成看得到的動作（飛出去的刀光、往後跳的箭頭…）。
//   卡片（room_ui.js）、HUD 的左鍵、角色旁邊的下一刀都用這一套，玩家在哪裡看到的同一張牌長得都一樣。
//   特性的小圖示也在這裡（TRAIT_ART[t].icon），卡片上的徽章用。
'use strict';

// 一刀的幾何：圖上角色在哪、這一刀打到多遠（給特性畫在對的位置）
//   x, y 角色；tip 這一刀最遠的那一點（朝上）；R 範圍的大小
//   ART_GEOM：角色站多高（y）、範圍多大（R），照圖的高度算；一圈的角色站中間
const ART_GEOM = { ring: { y: 0.56, R: 0.3, ring: true }, lob: { R: 0.58 }, line: { R: 0.62 }, circle: { R: 0.6 } };
function artGeom(d, w, h) {
  const G = Object.assign({ y: 0.8, R: 0.52, ring: false }, ART_GEOM[d.shape]);
  const x = w / 2, y = h * G.y, R = h * G.R;
  return { x, y, R, tipX: x, tipY: y - R, w, h, ring: G.ring };
}

// 每個形狀怎麼畫打到的範圍（col＝形狀的顏色）
const SHAPE_ART = {
  // 照抄：兩張小牌，箭頭從被抄的那邊指過來（倒影的箭頭轉回來）
  copy(ctx, g, d, col) {
    const y = g.y - g.R * 0.55, dx = g.R * 0.42, from = d.copy < 0 ? -1 : 1;
    miniCard(ctx, g.x + from * dx, y, col, 0.55, 22, 30); miniCard(ctx, g.x - from * dx, y, col, 1, 22, 30);
    ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(g.x + from * dx * 0.45, y); ctx.lineTo(g.x - from * dx * 0.45, y);
    ctx.lineTo(g.x - from * dx * 0.2, y - 6); ctx.moveTo(g.x - from * dx * 0.45, y); ctx.lineTo(g.x - from * dx * 0.2, y + 6); ctx.stroke();
    if (d.back) { ctx.beginPath(); ctx.arc(g.x, g.y + 2, 16, -0.3, Math.PI + 0.3, true); ctx.stroke(); }
  },
  fan(ctx, g, d, col) {
    const a = Math.min(d.arc || 2, 2.6);
    ctx.beginPath(); ctx.moveTo(g.x, g.y); ctx.arc(g.x, g.y, g.R, -Math.PI / 2 - a / 2, -Math.PI / 2 + a / 2); ctx.closePath();
    fillArea(ctx, g, col);
  },
  line(ctx, g, d, col) {
    const wd = Math.max(8, g.w * 0.09);
    ctx.beginPath(); ctx.moveTo(g.x - wd / 2, g.y - 6); ctx.lineTo(g.x - wd / 2, g.tipY + 10); ctx.lineTo(g.x, g.tipY - 4); ctx.lineTo(g.x + wd / 2, g.tipY + 10); ctx.lineTo(g.x + wd / 2, g.y - 6); ctx.closePath();
    fillArea(ctx, g, col);
  },
  ring(ctx, g, d, col) {
    ctx.beginPath(); ctx.arc(g.x, g.y, g.R, 0, Math.PI * 2); ctx.arc(g.x, g.y, g.R * 0.32, 0, Math.PI * 2, true);
    fillArea(ctx, g, col);
  },
  // 前方圓圈：角色前面一段距離的一個實心圓（中間不打空）
  circle(ctx, g, d, col) {
    const r = g.h * 0.2, cy = g.tipY + r;
    ctx.save(); ctx.setLineDash([3, 4]); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.globalAlpha = 0.6;
    ctx.beginPath(); ctx.moveTo(g.x, g.y - 6); ctx.lineTo(g.x, cy + r); ctx.stroke(); ctx.restore();
    ctx.beginPath(); ctx.arc(g.x, cy, r, 0, Math.PI * 2);
    fillArea(ctx, g, col);
  },
  lob(ctx, g, d, col) {
    const tx = g.x + g.w * 0.12, ty = g.tipY + g.h * 0.12, r = g.h * 0.16;
    ctx.save(); ctx.setLineDash([5, 5]); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.globalAlpha = 0.8;
    ctx.beginPath(); ctx.moveTo(g.x, g.y - 6); ctx.quadraticCurveTo(g.x - g.w * 0.12, ty - r * 1.6, tx, ty); ctx.stroke(); ctx.restore();
    ctx.beginPath(); ctx.arc(tx, ty, r, 0, Math.PI * 2);
    fillArea(ctx, g, col);
    g.tipX = tx; g.tipY = ty - r;
  },
};
function fillArea(ctx, g, col) {
  const gr = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, g.R * 1.1);
  gr.addColorStop(0, col + '10'); gr.addColorStop(1, col + '70');
  ctx.fillStyle = gr; ctx.fill('evenodd');
  ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.stroke();
}

// 小工具：箭頭、刀光
function arrow(ctx, x1, y1, x2, y2, col, wd = 3) {
  const a = Math.atan2(y2 - y1, x2 - x1), hd = wd * 2.6;
  ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = wd; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2 - Math.cos(a) * hd * 0.6, y2 - Math.sin(a) * hd * 0.6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x2 - Math.cos(a - 0.5) * hd, y2 - Math.sin(a - 0.5) * hd); ctx.lineTo(x2 - Math.cos(a + 0.5) * hd, y2 - Math.sin(a + 0.5) * hd); ctx.closePath(); ctx.fill();
}
function crescent(ctx, x, y, a, s, col) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, s, -1.3, 1.3); ctx.arc(-s * 0.45, 0, s * 0.85, 1.15, -1.15, true); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function star(ctx, x, y, s, col) {
  ctx.fillStyle = col; ctx.beginPath();
  for (let i = 0; i < 8; i++) { const r = i % 2 ? s * 0.4 : s, a = i * Math.PI / 4 - Math.PI / 2; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  ctx.closePath(); ctx.fill();
}

// 每個特性：over＝畫在牌圖上（g＝這一刀的幾何），icon＝徽章的小圖示（畫在 s×s 的方格裡）
const TRAIT_ART = {
  orb: {
    over(ctx, g, col) { for (const [dx, dy, r] of [[22, -26, 6], [34, -10, 4.5], [12, -40, 4]]) { ctx.fillStyle = col; ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.arc(g.x + dx, g.y + dy, r * 1.8, 0, 7); ctx.fill(); ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(g.x + dx, g.y + dy, r, 0, 7); ctx.fill(); } },
    icon(ctx, s, col) { ctx.fillStyle = col; ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.45, 0, 7); ctx.fill(); ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.26, 0, 7); ctx.fill(); },
  },
  // 接力：往旁邊遞出去的箭頭
  rally: {
    over(ctx, g, col) { arrow(ctx, g.x + 10, g.y - 10, g.x + 38, g.y - 22, col); arrow(ctx, g.x - 10, g.y - 10, g.x - 38, g.y - 22, col); },
    icon(ctx, s, col) { arrow(ctx, s * 0.5, s * 0.75, s * 0.9, s * 0.35, col, s * 0.1); arrow(ctx, s * 0.5, s * 0.75, s * 0.1, s * 0.35, col, s * 0.1); },
  },
  // 充能：閃電
  charge: {
    over(ctx, g, col) { const x = g.x + 26, y = g.y - 30; ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x + 4, y - 12); ctx.lineTo(x - 6, y + 2); ctx.lineTo(x, y + 2); ctx.lineTo(x - 4, y + 14); ctx.lineTo(x + 8, y - 2); ctx.lineTo(x + 2, y - 2); ctx.closePath(); ctx.fill(); },
    icon(ctx, s, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(s * 0.62, s * 0.05); ctx.lineTo(s * 0.2, s * 0.55); ctx.lineTo(s * 0.48, s * 0.55); ctx.lineTo(s * 0.36, s * 0.95); ctx.lineTo(s * 0.82, s * 0.4); ctx.lineTo(s * 0.54, s * 0.4); ctx.closePath(); ctx.fill(); },
  },
  // 蓄爆：一顆冒泡的毒
  prime: {
    over(ctx, g, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(g.tipX, g.tipY + 8, 8, 0, 7); ctx.fill(); ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.arc(g.tipX + 10, g.tipY - 4, 4, 0, 7); ctx.arc(g.tipX - 9, g.tipY - 2, 3, 0, 7); ctx.fill(); ctx.globalAlpha = 1; },
    icon(ctx, s, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(s * 0.45, s * 0.6, s * 0.3, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(s * 0.78, s * 0.25, s * 0.12, 0, 7); ctx.fill(); },
  },
  // 上甲：盾牌加一個加號
  plate: {
    over(ctx, g, col) { const x = g.x - 26, y = g.y - 26; ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y - 10); ctx.lineTo(x + 9, y - 6); ctx.quadraticCurveTo(x + 9, y + 6, x, y + 12); ctx.quadraticCurveTo(x - 9, y + 6, x - 9, y - 6); ctx.closePath(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x - 4, y); ctx.lineTo(x + 4, y); ctx.moveTo(x, y - 4); ctx.lineTo(x, y + 4); ctx.stroke(); },
    icon(ctx, s, col) { ctx.strokeStyle = col; ctx.lineWidth = s * 0.1; ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.08); ctx.lineTo(s * 0.86, s * 0.22); ctx.quadraticCurveTo(s * 0.84, s * 0.72, s * 0.5, s * 0.94); ctx.quadraticCurveTo(s * 0.16, s * 0.72, s * 0.14, s * 0.22); ctx.closePath(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(s * 0.32, s * 0.5); ctx.lineTo(s * 0.68, s * 0.5); ctx.moveTo(s * 0.5, s * 0.32); ctx.lineTo(s * 0.5, s * 0.68); ctx.stroke(); },
  },
  // 甲擊：盾牌往前砸出去
  slam: {
    over(ctx, g, col) { arrow(ctx, g.x, g.y - 8, g.tipX, g.tipY + 14, col); },
    icon(ctx, s, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(s * 0.3, s * 0.08); ctx.lineTo(s * 0.6, s * 0.2); ctx.quadraticCurveTo(s * 0.58, s * 0.7, s * 0.3, s * 0.92); ctx.quadraticCurveTo(s * 0.02, s * 0.7, s * 0.02, s * 0.2); ctx.closePath(); ctx.fill(); arrow(ctx, s * 0.55, s * 0.5, s * 0.98, s * 0.5, col, s * 0.1); },
  },
  // 連擊：三個往上疊的箭頭（一層一層存起來）
  chain: {
    over(ctx, g, col) { ctx.strokeStyle = col; ctx.lineWidth = 3; for (let i = 0; i < 3; i++) { const y = g.y - 14 - i * 9; ctx.globalAlpha = 1 - i * 0.25; ctx.beginPath(); ctx.moveTo(g.x - 10, y + 5); ctx.lineTo(g.x, y - 3); ctx.lineTo(g.x + 10, y + 5); ctx.stroke(); } ctx.globalAlpha = 1; },
    icon(ctx, s, col) { ctx.strokeStyle = col; ctx.lineWidth = s * 0.12; for (let i = 0; i < 3; i++) { const y = s * (0.78 - i * 0.26); ctx.beginPath(); ctx.moveTo(s * 0.18, y + s * 0.12); ctx.lineTo(s * 0.5, y - s * 0.1); ctx.lineTo(s * 0.82, y + s * 0.12); ctx.stroke(); } },
  },
  knock: {
    over(ctx, g, col) { for (const dx of [-0.35, 0, 0.35]) { const x = g.tipX + dx * g.R * 0.9, y = g.tipY + Math.abs(dx) * g.R * 0.5; arrow(ctx, x, y + 2, x + dx * 18, y - 16, col); } },
    icon(ctx, s, col) { arrow(ctx, s * 0.15, s * 0.5, s * 0.85, s * 0.5, col, s * 0.12); ctx.fillRect(s * 0.1, s * 0.2, s * 0.08, s * 0.6); },
  },
  pierce: {
    over(ctx, g, col) {
      ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(g.tipX, g.tipY + 10, 14, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      arrow(ctx, g.tipX, g.tipY + 18, g.tipX, Math.max(6, g.tipY - 20), col);
    },
    icon(ctx, s, col) { ctx.strokeStyle = col; ctx.lineWidth = s * 0.1; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.6, s * 0.32, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); arrow(ctx, s * 0.5, s * 0.95, s * 0.5, s * 0.08, col, s * 0.1); },
  },
  spin: {
    over(ctx, g, col) {
      const r = g.ring ? g.R * 1.15 : g.R * 0.62;
      ctx.save(); ctx.setLineDash([6, 4]); ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(g.x, g.y, r, -2.6, 2.2); ctx.stroke(); ctx.restore();
      arrow(ctx, g.x + Math.cos(2.0) * r, g.y + Math.sin(2.0) * r, g.x + Math.cos(2.4) * r, g.y + Math.sin(2.4) * r, col);
    },
    icon(ctx, s, col) { ctx.strokeStyle = col; ctx.lineWidth = s * 0.1; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.32, -2.4, 2.0); ctx.stroke(); arrow(ctx, s * 0.5 + Math.cos(1.6) * s * 0.32, s * 0.5 + Math.sin(1.6) * s * 0.32, s * 0.5 + Math.cos(2.2) * s * 0.32, s * 0.5 + Math.sin(2.2) * s * 0.32, col, s * 0.1); },
  },
  fly: {
    over(ctx, g, col) {
      if (g.ring) { for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 - Math.PI / 2; crescent(ctx, g.x + Math.cos(a) * g.R * 1.35, g.y + Math.sin(a) * g.R * 1.35, a, 8, col); } return; }
      crescent(ctx, g.tipX, Math.max(12, g.tipY - 14), -Math.PI / 2, 12, col);
      ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.globalAlpha = 0.6; for (const dx of [-6, 0, 6]) { ctx.beginPath(); ctx.moveTo(g.tipX + dx, g.tipY - 2); ctx.lineTo(g.tipX + dx, g.tipY + 10); ctx.stroke(); } ctx.globalAlpha = 1;
    },
    icon(ctx, s, col) { crescent(ctx, s * 0.6, s * 0.5, 0, s * 0.32, col); ctx.fillRect(s * 0.05, s * 0.35, s * 0.25, s * 0.07); ctx.fillRect(s * 0.05, s * 0.58, s * 0.25, s * 0.07); },
  },
  stun: {
    over(ctx, g, col) { star(ctx, g.tipX - 14, g.tipY + 8, 7, col); star(ctx, g.tipX + 12, g.tipY + 2, 5, col); star(ctx, g.tipX + 2, g.tipY - 8, 4, col); },
    icon(ctx, s, col) { star(ctx, s * 0.4, s * 0.55, s * 0.36, col); star(ctx, s * 0.78, s * 0.25, s * 0.18, col); },
  },
  step: {
    over(ctx, g, col) { for (let i = 0; i < 3; i++) { const y = g.y + 18 - i * 9; ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.globalAlpha = 0.45 + i * 0.25; ctx.beginPath(); ctx.moveTo(g.x - 9, y + 5); ctx.lineTo(g.x, y - 2); ctx.lineTo(g.x + 9, y + 5); ctx.stroke(); } ctx.globalAlpha = 1; },
    icon(ctx, s, col) { ctx.strokeStyle = col; ctx.lineWidth = s * 0.12; for (const y of [0.35, 0.7]) { ctx.beginPath(); ctx.moveTo(s * 0.2, s * (y + 0.12)); ctx.lineTo(s * 0.5, s * (y - 0.15)); ctx.lineTo(s * 0.8, s * (y + 0.12)); ctx.stroke(); } },
  },
  hop: {
    over(ctx, g, col) { arrow(ctx, g.x + 16, g.y + 4, g.x + 16, Math.min(g.h - 4, g.y + 26), col); arrow(ctx, g.x - 16, g.y + 4, g.x - 16, Math.min(g.h - 4, g.y + 26), col); },
    icon(ctx, s, col) { arrow(ctx, s * 0.5, s * 0.1, s * 0.5, s * 0.9, col, s * 0.12); },
  },
  twice: {
    over(ctx, g, col) { ctx.font = `900 ${Math.round(g.h * 0.17)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 4; ctx.strokeStyle = '#0d0a07'; ctx.strokeText('×2', g.x + g.w * 0.3, g.tipY + g.R * 0.35); ctx.fillStyle = col; ctx.fillText('×2', g.x + g.w * 0.3, g.tipY + g.R * 0.35); },
    icon(ctx, s, col) { ctx.font = `900 ${Math.round(s * 0.62)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = col; ctx.fillText('×2', s * 0.5, s * 0.55); },
  },
  parry: {
    over(ctx, g, col) { ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(g.x, g.y, 20, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke(); ctx.lineWidth = 2; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.arc(g.x, g.y, 27, Math.PI * 1.25, Math.PI * 1.75); ctx.stroke(); ctx.globalAlpha = 1; },
    icon(ctx, s, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.08); ctx.lineTo(s * 0.86, s * 0.22); ctx.quadraticCurveTo(s * 0.84, s * 0.72, s * 0.5, s * 0.94); ctx.quadraticCurveTo(s * 0.16, s * 0.72, s * 0.14, s * 0.22); ctx.closePath(); ctx.fill(); },
  },
  vuln: {
    over(ctx, g, col) { const x = g.tipX + g.R * 0.25, y = g.tipY + g.R * 0.3; ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - 9, y - 9); ctx.lineTo(x - 2, y - 1); ctx.lineTo(x - 7, y + 4); ctx.lineTo(x + 3, y + 11); ctx.moveTo(x - 2, y - 1); ctx.lineTo(x + 8, y - 5); ctx.stroke(); },
    icon(ctx, s, col) { ctx.strokeStyle = col; ctx.lineWidth = s * 0.12; ctx.beginPath(); ctx.moveTo(s * 0.2, s * 0.1); ctx.lineTo(s * 0.45, s * 0.45); ctx.lineTo(s * 0.25, s * 0.6); ctx.lineTo(s * 0.55, s * 0.92); ctx.moveTo(s * 0.45, s * 0.45); ctx.lineTo(s * 0.85, s * 0.3); ctx.stroke(); },
  },
  boomerang: {
    over(ctx, g, col) {
      const y = Math.max(14, g.tipY - 16);
      crescent(ctx, g.tipX, y, -Math.PI / 2, 12, col);
      ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(g.tipX + 12, y + 6); ctx.quadraticCurveTo(g.x + g.w * 0.34, (y + g.y) / 2, g.x + 14, g.y - 8); ctx.stroke(); ctx.setLineDash([]);
      arrow(ctx, g.x + 26, g.y - 18, g.x + 12, g.y - 6, col);
    },
    icon(ctx, s, col) { crescent(ctx, s * 0.5, s * 0.3, -Math.PI / 2, s * 0.26, col); ctx.strokeStyle = col; ctx.lineWidth = s * 0.09; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.55, s * 0.32, -0.2, 2.2); ctx.stroke(); },
  },
  // 重箭：一支粗箭（一輪的最後一張）
  heavyshot: {
    over(ctx, g, col) { arrow(ctx, g.x + 6, g.y - 14, g.tipX, g.tipY + 10, col, 5); },
    icon(ctx, s, col) { arrow(ctx, s * 0.1, s * 0.9, s * 0.9, s * 0.1, col, s * 0.16); },
  },
  // 硬直：兩條暫停的直槓
  stiff: {
    over(ctx, g, col) { ctx.fillStyle = col; ctx.fillRect(g.x - 34, g.y - 30, 6, 20); ctx.fillRect(g.x - 24, g.y - 30, 6, 20); },
    icon(ctx, s, col) { ctx.fillStyle = col; ctx.fillRect(s * 0.2, s * 0.15, s * 0.2, s * 0.7); ctx.fillRect(s * 0.6, s * 0.15, s * 0.2, s * 0.7); },
  },
  // 破綻：裂開的盾
  expose: {
    over(ctx, g, col) { ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(g.x - 30, g.y - 32); ctx.lineTo(g.x - 24, g.y - 22); ctx.lineTo(g.x - 32, g.y - 16); ctx.lineTo(g.x - 26, g.y - 6); ctx.stroke(); },
    icon(ctx, s, col) { ctx.strokeStyle = col; ctx.lineWidth = s * 0.1; ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.08); ctx.lineTo(s * 0.86, s * 0.22); ctx.quadraticCurveTo(s * 0.84, s * 0.72, s * 0.5, s * 0.94); ctx.quadraticCurveTo(s * 0.16, s * 0.72, s * 0.14, s * 0.22); ctx.closePath(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.2); ctx.lineTo(s * 0.4, s * 0.45); ctx.lineTo(s * 0.58, s * 0.58); ctx.lineTo(s * 0.48, s * 0.85); ctx.stroke(); },
  },
  // 清空：疊起來的連擊打一個叉
  purge: {
    over(ctx, g, col) { ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(g.x - 10, g.y - 34); ctx.lineTo(g.x + 10, g.y - 14); ctx.moveTo(g.x + 10, g.y - 34); ctx.lineTo(g.x - 10, g.y - 14); ctx.stroke(); },
    icon(ctx, s, col) { ctx.strokeStyle = col; ctx.lineWidth = s * 0.1; for (let i = 0; i < 2; i++) { const y = s * (0.7 - i * 0.28); ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.moveTo(s * 0.2, y + s * 0.1); ctx.lineTo(s * 0.5, y - s * 0.1); ctx.lineTo(s * 0.8, y + s * 0.1); ctx.stroke(); } ctx.globalAlpha = 1; ctx.lineWidth = s * 0.13; ctx.beginPath(); ctx.moveTo(s * 0.15, s * 0.15); ctx.lineTo(s * 0.85, s * 0.85); ctx.moveTo(s * 0.85, s * 0.15); ctx.lineTo(s * 0.15, s * 0.85); ctx.stroke(); },
  },
  // 先手：往前衝的兩個箭頭（一輪的第一張）
  // 回氣：繞一圈回來的箭頭；蓄右鍵：滑鼠＋往上疊的三格；追身：往前衝的速度線＋刀光
  breath: {
    over(ctx, g, col) { ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(g.x + 34, g.y - 26, 12, -0.3, Math.PI * 1.5); ctx.stroke(); ctx.restore(); arrow(ctx, g.x + 34, g.y - 38, g.x + 46, g.y - 30, col, 2.5); },
    icon(ctx, s, col) { ctx.strokeStyle = col; ctx.lineWidth = s * 0.11; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.52, s * 0.32, -0.3, Math.PI * 1.5); ctx.stroke(); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.02); ctx.lineTo(s * 0.86, s * 0.2); ctx.lineTo(s * 0.5, s * 0.38); ctx.closePath(); ctx.fill(); },
  },
  load: {
    over(ctx, g, col) { ctx.fillStyle = col; for (let i = 0; i < 3; i++) { const x = g.x + 34, y = g.y - 12 - i * 12; ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x + 6, y); ctx.lineTo(x, y + 5); ctx.lineTo(x - 6, y); ctx.closePath(); ctx.fill(); } },
    icon(ctx, s, col) { ctx.fillStyle = col; for (let i = 0; i < 3; i++) { const x = s * 0.5, y = s * (0.8 - i * 0.3); ctx.beginPath(); ctx.moveTo(x, y - s * 0.14); ctx.lineTo(x + s * 0.2, y); ctx.lineTo(x, y + s * 0.14); ctx.lineTo(x - s * 0.2, y); ctx.closePath(); ctx.fill(); } },
  },
  chase: {
    over(ctx, g, col) { ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; for (const [dy, l] of [[-6, 26], [4, 34], [14, 22]]) { ctx.beginPath(); ctx.moveTo(g.x - 30 - l, g.y + dy); ctx.lineTo(g.x - 30, g.y + dy); ctx.stroke(); } },
    icon(ctx, s, col) { ctx.strokeStyle = col; ctx.lineWidth = s * 0.1; ctx.lineCap = 'round'; for (const [y, l] of [[0.28, 0.5], [0.5, 0.75], [0.72, 0.45]]) { ctx.beginPath(); ctx.moveTo(s * (0.9 - l), s * y); ctx.lineTo(s * 0.9, s * y); ctx.stroke(); } },
  },
  // 搭箭：弓上搭著的三支箭；齊射：散開的三支；聖域：地上一圈光
  nock: {
    over(ctx, g, col) { for (const dx of [-8, 0, 8]) arrow(ctx, g.x + 30 + dx, g.y - 6, g.x + 30 + dx, g.y - 34, col, 2); },
    icon(ctx, s, col) { for (const x of [0.25, 0.5, 0.75]) arrow(ctx, s * x, s * 0.92, s * x, s * 0.1, col, s * 0.08); },
  },
  volley: {
    over(ctx, g, col) { for (const a of [-0.45, 0, 0.45]) arrow(ctx, g.x, g.y - 10, g.x + Math.sin(a) * 50, g.y - 10 - Math.cos(a) * 50, col, 2.5); },
    icon(ctx, s, col) { for (const a of [-0.6, 0, 0.6]) arrow(ctx, s * 0.5, s * 0.92, s * 0.5 + Math.sin(a) * s * 0.75, s * 0.92 - Math.cos(a) * s * 0.8, col, s * 0.08); },
  },
  sanctum: {
    over(ctx, g, col) { ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.globalAlpha = 0.8; ctx.beginPath(); ctx.ellipse(g.x, g.y - 4, 44, 14, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); star(ctx, g.x + 34, g.y - 22, 7, col); },
    icon(ctx, s, col) { ctx.strokeStyle = col; ctx.lineWidth = s * 0.09; ctx.beginPath(); ctx.ellipse(s * 0.5, s * 0.7, s * 0.42, s * 0.18, 0, 0, Math.PI * 2); ctx.stroke(); star(ctx, s * 0.5, s * 0.32, s * 0.26, col); },
  },  // 放掉弱化：放電＝折線閃電、擴散＝往外的三個點、碎冰＝裂開的冰晶；打帶跑＝往後再往前的箭頭
  hitrun: {
    over(ctx, g, col) { const x = g.x + 28, y = g.y - 30; ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x + 12, y - 7); ctx.lineTo(x - 10, y - 7); ctx.lineTo(x - 4, y - 13); ctx.moveTo(x - 12, y + 7); ctx.lineTo(x + 10, y + 7); ctx.lineTo(x + 4, y + 13); ctx.stroke(); },
    icon(ctx, s, col) { ctx.strokeStyle = col; ctx.lineWidth = s * 0.1; ctx.beginPath(); ctx.moveTo(s * 0.85, s * 0.3); ctx.lineTo(s * 0.15, s * 0.3); ctx.lineTo(s * 0.32, s * 0.14); ctx.moveTo(s * 0.15, s * 0.7); ctx.lineTo(s * 0.85, s * 0.7); ctx.lineTo(s * 0.68, s * 0.86); ctx.stroke(); },
  },
  discharge: {
    over(ctx, g, col) { const x = g.tipX + g.R * 0.25, y = g.tipY + g.R * 0.25; ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - 4, y - 12); ctx.lineTo(x + 4, y - 2); ctx.lineTo(x - 3, y + 2); ctx.lineTo(x + 6, y + 13); ctx.stroke(); },
    icon(ctx, s, col) { ctx.strokeStyle = col; ctx.lineWidth = s * 0.12; ctx.beginPath(); ctx.moveTo(s * 0.4, s * 0.08); ctx.lineTo(s * 0.62, s * 0.42); ctx.lineTo(s * 0.38, s * 0.56); ctx.lineTo(s * 0.62, s * 0.92); ctx.stroke(); },
  },
  spread: {
    over(ctx, g, col) { ctx.fillStyle = col; for (const [dx, dy] of [[24, -24], [36, -6], [16, -40]]) { ctx.beginPath(); ctx.arc(g.x + dx, g.y + dy, 4, 0, 7); ctx.fill(); } },
    icon(ctx, s, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.14, 0, 7); ctx.fill(); for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * 2.09; ctx.beginPath(); ctx.arc(s * 0.5 + Math.cos(a) * s * 0.34, s * 0.5 + Math.sin(a) * s * 0.34, s * 0.09, 0, 7); ctx.fill(); } },
  },
  shatter: {
    over(ctx, g, col) { const x = g.tipX + g.R * 0.25, y = g.tipY + g.R * 0.25; ctx.strokeStyle = col; ctx.lineWidth = 2.5; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * 4, y + Math.sin(a) * 4); ctx.lineTo(x + Math.cos(a) * 12, y + Math.sin(a) * 12); ctx.stroke(); } },
    icon(ctx, s, col) { ctx.strokeStyle = col; ctx.lineWidth = s * 0.09; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; ctx.beginPath(); ctx.moveTo(s * 0.5 + Math.cos(a) * s * 0.1, s * 0.5 + Math.sin(a) * s * 0.1); ctx.lineTo(s * 0.5 + Math.cos(a) * s * 0.42, s * 0.5 + Math.sin(a) * s * 0.42); ctx.stroke(); } },
  },

  lead: {
    over(ctx, g, col) { arrow(ctx, g.x - 40, g.y - 24, g.x - 16, g.y - 24, col); arrow(ctx, g.x - 40, g.y - 14, g.x - 16, g.y - 14, col); },
    icon(ctx, s, col) { ctx.fillStyle = col; for (const x of [0.12, 0.48]) { ctx.beginPath(); ctx.moveTo(s * x, s * 0.18); ctx.lineTo(s * (x + 0.4), s * 0.5); ctx.lineTo(s * x, s * 0.82); ctx.closePath(); ctx.fill(); } },
  },
  // 斬彈：一顆子彈被斜斜砍開
  deflect: {
    over(ctx, g, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(g.tipX, g.tipY + 16, 5, 0, 7); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(g.tipX - 12, g.tipY + 26); ctx.lineTo(g.tipX + 12, g.tipY + 6); ctx.stroke(); },
    icon(ctx, s, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.2, 0, 7); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = s * 0.08; ctx.beginPath(); ctx.moveTo(s * 0.1, s * 0.9); ctx.lineTo(s * 0.9, s * 0.1); ctx.stroke(); },
  },
  // 拉近：三個往中間的箭頭
  pull: {
    over(ctx, g, col) { for (const dx of [-0.35, 0, 0.35]) { const x = g.tipX + dx * g.R * 0.9, y = g.tipY + Math.abs(dx) * g.R * 0.5; arrow(ctx, x + dx * 18, y - 16, x, y + 2, col); } },
    icon(ctx, s, col) { arrow(ctx, s * 0.05, s * 0.5, s * 0.42, s * 0.5, col, s * 0.1); arrow(ctx, s * 0.95, s * 0.5, s * 0.58, s * 0.5, col, s * 0.1); },
  },
  fan3: {
    over(ctx, g, col) { for (const a of [-0.45, 0, 0.45]) { const r = g.R + 12; crescent(ctx, g.x + Math.sin(a) * r, Math.max(12, g.y - Math.cos(a) * r), a - Math.PI / 2, 10, col); } },
    icon(ctx, s, col) { for (const [x, y, a] of [[0.25, 0.55, -2.2], [0.5, 0.3, -1.57], [0.75, 0.55, -0.9]]) crescent(ctx, s * x, s * y, a, s * 0.2, col); },
  },
};

// 畫一張牌的圖到 ctx 的 (0,0)～(w,h)
function drawCardArt(ctx, c, w, h) {
  const d = cardDef(c), S = SHAPES[d.shape], col = S.col, g = artGeom(d, w, h), fu = c.fu || [];
  if (fu.length) { g.R *= ART_FUSE.main; g.tipY = g.y - g.R; }   // 融過的：主牌畫小一點，留位置給接在盡頭的那幾段
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#1f1811'); bg.addColorStop(1, '#31271d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(120,150,220,0.08)'; ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 12) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (let y = 0; y < h; y += 12) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  SHAPE_ART[d.shape](ctx, g, d, col);
  // 角色（朝上的小機兵）
  ctx.fillStyle = '#0d0a07'; ctx.beginPath(); ctx.arc(g.x, g.y, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#aea094'; ctx.beginPath(); ctx.arc(g.x, g.y, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = col; ctx.fillRect(g.x - 3, g.y - 7, 6, 4);
  for (const t of c.tr) if (TRAIT_ART[t]) { ctx.save(); TRAIT_ART[t].over(ctx, g, TRAITS[t].col); ctx.restore(); }
  // 融進來的每一段：照接上的顏色畫（紅：小一號畫在上一段打到的地方；藍：上一段出手的地方往四方各一份；黃：疊在上一段上面）
  let at = g;
  for (const f of fu) {
    const fd = cardDef({ id: f.id, tr: f.tr }), fc = SHAPES[fd.shape].col, ring = !!(ART_GEOM[fd.shape] || {}).ring, red = f.col.includes('R');
    const R = at.R * (red ? ART_FUSE.part : f.col.includes('B') ? ART_FUSE.four : 1), ox = red ? at.tipX : at.x, oy = red ? at.tipY : at.y;
    const geo = (x, y) => ({ x, y: y + (ring || !red ? 0 : R * 0.15), R, tipX: x, tipY: y - R * (ring ? 1 : 0.85), w: w * R / g.R, h: h * R / g.R, ring });
    const dirs = f.col.includes('B') ? [0, 1, 2, 3] : [0];
    for (const i of dirs) { ctx.save(); ctx.globalAlpha = 0.9; ctx.translate(ox, oy); ctx.rotate(i * Math.PI / 2); SHAPE_ART[fd.shape](ctx, geo(0, 0), fd, fc); ctx.restore(); }
    ctx.fillStyle = LINKS[f.col[0]].fx; ctx.beginPath(); ctx.arc(ox, oy, 3, 0, Math.PI * 2); ctx.fill();   // 接上的那一點（接上的顏色）
    at = geo(ox, oy);
  }
}
const ART_FUSE = { main: 0.7, part: 0.78, four: 0.95 };   // 融過的牌圖：主牌縮多少、紅接的一段比上一段小多少、藍接的四份多小

// 做成圖片網址（卡片用）：同一張牌只畫一次
const artCache = new Map();
function cardArtURL(c, w = 140, h = 96) {
  const k = `${c.id}|${c.tr.join(',')}|${(c.fu || []).map(f => f.id + ':' + f.tr.join('.') + ':' + f.col).join('+')}|${w}x${h}`;
  if (artCache.has(k)) return artCache.get(k);
  const url = pixelize(w, h, ctx => drawCardArt(ctx, c, w, h)).toDataURL();
  artCache.set(k, url);
  return url;
}
const iconCache = new Map();
function traitIconURL(t, s = 16) {
  const k = t + s;
  if (iconCache.has(k)) return iconCache.get(k);
  const url = pixelize(s, s, ctx => { if (TRAIT_ART[t]) TRAIT_ART[t].icon(ctx, s, TRAITS[t].col); }).toDataURL();
  iconCache.set(k, url);
  return url;
}
// 牌圖畫成畫布上的圖（HUD 用）：從快取的圖片拿
const artImg = new Map();
function cardArtImage(c, w, h) {
  const url = cardArtURL(c, w, h);
  if (!artImg.has(url)) { const im = new Image(); im.src = url; artImg.set(url, im); }
  return artImg.get(url);
}

// ---------- 遺物的圖：畫它改了牌組的什麼規則（一排小牌＋箭頭），切角的小牌當底 ----------
//   RELIC_ART[遺物] (ctx, col)：畫在 100×100 的方格裡；_up 是右鍵升級、_potion 是紅水瓶
const POTION_COL = '#ff5a6a';
// 紅水瓶：圓肚子的瓶子、瓶口木塞，裡面裝半瓶以上的紅水（HUD 也用）
function potionIcon(ctx, x, y, r, col) {
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.strokeStyle = '#f3e6da'; ctx.lineWidth = Math.max(2, r * 0.1);
  ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2 + 0.45, Math.PI * 1.5 - 0.45); ctx.lineTo(x - r * 0.32, y - r * 1.45); ctx.lineTo(x + r * 0.32, y - r * 1.45); ctx.closePath(); ctx.fill();
  ctx.save(); ctx.clip(); ctx.fillStyle = col; ctx.fillRect(x - r, y - r * 0.25, r * 2, r * 1.3); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x - r, y - r * 0.25, r * 2, r * 0.12); ctx.restore();
  ctx.stroke();
  ctx.fillStyle = '#b07a4a'; ctx.fillRect(x - r * 0.36, y - r * 1.75, r * 0.72, r * 0.36);
  ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.arc(x - r * 0.45, y + r * 0.2, r * 0.14, 0, 7); ctx.fill();
  ctx.restore();
}
function miniCard(ctx, x, y, col, k = 1, w = 18, h = 26) {
  ctx.save(); ctx.globalAlpha = k;
  ctx.fillStyle = '#2a2017'; ctx.strokeStyle = col; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 3); ctx.fill(); ctx.stroke();
  ctx.fillStyle = col + '66'; ctx.fillRect(x - w / 2 + 3, y - h / 2 + 3, w - 6, h * 0.42);
  ctx.restore();
}
function bendArrow(ctx, x1, y1, cx, cy, x2, y2, col, wd = 3) {
  ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(cx, cy, x2, y2); ctx.stroke();
  const a = Math.atan2(y2 - cy, x2 - cx), hd = wd * 2.6;
  ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x2 + Math.cos(a) * 2, y2 + Math.sin(a) * 2);
  ctx.lineTo(x2 - Math.cos(a - 0.5) * hd, y2 - Math.sin(a - 0.5) * hd); ctx.lineTo(x2 - Math.cos(a + 0.5) * hd, y2 - Math.sin(a + 0.5) * hd); ctx.closePath(); ctx.fill();
}
function glowOn(ctx, col, b = 12) { ctx.shadowColor = col; ctx.shadowBlur = b; }
// 像素化（所有圖示同一套，跟世界一樣大的像素：CFG.VIEW.res 放大到視窗的倍數）：向量畫在小一號的畫布上（光暈不畫），
//   半透明切成有／沒有、外面描一圈深色邊，再不模糊地放大。回傳的畫布是 2 倍解析度（高解析螢幕也清楚）
function pixelize(w, h, draw) {
  const px = R.pxs(), sw = Math.round(w / px), sh = Math.round(h / px), sm = document.createElement('canvas');
  sm.width = sw; sm.height = sh;
  const c = sm.getContext('2d');
  Object.defineProperty(c, 'shadowBlur', { set() {}, get() { return 0; } });
  c.scale(sw / w, sh / h); draw(c);
  const im = c.getImageData(0, 0, sw, sh), d = im.data, on = new Uint8Array(sw * sh);
  for (let q = 0; q < sw * sh; q++) on[q] = d[q * 4 + 3] >= 100 ? 1 : 0;
  for (let j = 0; j < sh; j++) for (let i = 0; i < sw; i++) {
    const q = j * sw + i;
    if (on[q]) { d[q * 4 + 3] = 255; continue; }
    if ((i > 0 && on[q - 1]) || (i < sw - 1 && on[q + 1]) || (j > 0 && on[q - sw]) || (j < sh - 1 && on[q + sw])) { d[q * 4] = 18; d[q * 4 + 1] = 12; d[q * 4 + 2] = 10; d[q * 4 + 3] = 255; }
    else d[q * 4 + 3] = 0;
  }
  c.putImageData(im, 0, 0);
  const out = document.createElement('canvas'), z = 2 * px;
  out.width = sw * z; out.height = sh * z;
  const o = out.getContext('2d'); o.imageSmoothingEnabled = false; o.drawImage(sm, 0, 0, out.width, out.height);
  return out;
}
// HUD 的紅水瓶：像素化過的圖（快取），(x, y) 是瓶肚中間
const POTION_SPR = {};
function drawPotion(ctx, x, y, r, col) {
  const k = r + col, w = r * 2.4, h = r * 2.9;
  const cv = POTION_SPR[k] || (POTION_SPR[k] = pixelize(w, h, c => potionIcon(c, w / 2, r * 1.7, r, col)));
  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(cv, x - w / 2, y - r * 1.7, w, h); ctx.restore();
}
function mouseIcon(ctx, x, y, col) {
  ctx.fillStyle = '#2a2017'; ctx.strokeStyle = '#d8c8b8'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x - 8, y - 11, 16, 22, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, y - 10); ctx.arcTo(x + 7, y - 10, x + 7, y - 3, 6); ctx.lineTo(x + 7, y - 2); ctx.lineTo(x, y - 2); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#d8c8b8'; ctx.beginPath(); ctx.moveTo(x, y - 11); ctx.lineTo(x, y - 2); ctx.moveTo(x - 8, y - 2); ctx.lineTo(x + 8, y - 2); ctx.stroke();
}
const RELIC_ART = {
  sidestep(ctx, col) { miniCard(ctx, 26, 60, col); miniCard(ctx, 50, 60, col, 0.3); miniCard(ctx, 74, 60, col); bendArrow(ctx, 26, 42, 50, 6, 72, 42, '#fff'); },
  finale(ctx, col) { miniCard(ctx, 22, 62, col, 0.6, 15, 22); miniCard(ctx, 42, 62, col, 0.6, 15, 22); ctx.save(); glowOn(ctx, col, 18); miniCard(ctx, 72, 54, col, 1, 28, 40); ctx.restore(); star(ctx, 72, 20, 9, '#fff'); },
  riposte(ctx, col) {
    ctx.fillStyle = '#cfe4ff33'; ctx.strokeStyle = '#cfe4ff'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(38, 30); ctx.lineTo(56, 36); ctx.lineTo(54, 60); ctx.quadraticCurveTo(48, 74, 38, 80); ctx.quadraticCurveTo(28, 74, 22, 60); ctx.lineTo(20, 36); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#ff5470'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(8, 18); ctx.lineTo(18, 30); ctx.lineTo(13, 32); ctx.lineTo(24, 44); ctx.stroke();
    arrow(ctx, 60, 55, 70, 55, '#fff'); ctx.save(); glowOn(ctx, col); miniCard(ctx, 82, 55, col); ctx.restore();
  },
  triple(ctx, col) { for (const x of [24, 50, 76]) { miniCard(ctx, x, 26, col, 0.8, 15, 22); arrow(ctx, x + (50 - x) * 0.1, 40, 50 + (x - 50) * 0.25, 58, '#fff', 2.2); } ctx.save(); glowOn(ctx, col, 16); miniCard(ctx, 50, 76, col, 1, 22, 30); ctx.restore(); },
  reverse(ctx, col) { for (const x of [28, 50, 72]) miniCard(ctx, x, 52, col); arrow(ctx, 18, 26, 82, 26, '#fff'); arrow(ctx, 82, 80, 18, 80, col); },
  twin(ctx, col) { ctx.save(); glowOn(ctx, col); miniCard(ctx, 20, 56, col); miniCard(ctx, 34, 56, col); ctx.restore(); miniCard(ctx, 60, 56, col, 0.45); miniCard(ctx, 80, 56, col, 0.45);
    ctx.fillStyle = '#fff'; ctx.font = '900 18px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('×2', 27, 32); },
  tireless(ctx, col) { for (const x of [28, 50, 72]) miniCard(ctx, x, 44, col); bendArrow(ctx, 74, 64, 50, 104, 28, 66, '#fff');
    ctx.strokeStyle = col; ctx.lineWidth = 2; for (const [x, y] of [[84, 20], [88, 30], [84, 40]]) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 8, y); ctx.stroke(); } },
  recall(ctx, col) { ctx.save(); glowOn(ctx, col); miniCard(ctx, 24, 48, col); ctx.restore(); miniCard(ctx, 48, 48, col, 0.5); miniCard(ctx, 72, 48, col, 0.5); bendArrow(ctx, 72, 30, 48, -2, 26, 30, '#fff'); mouseIcon(ctx, 74, 82, col); },
  dashcut(ctx, col) {
    ctx.lineCap = 'round'; for (const [y, k] of [[40, 0.5], [52, 1], [64, 0.5]]) { ctx.strokeStyle = `rgba(255,255,255,${k})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(10 + (1 - k) * 12, y); ctx.lineTo(44, y); ctx.stroke(); }
    ctx.fillStyle = '#aea094'; ctx.beginPath(); ctx.arc(50, 52, 6, 0, 7); ctx.fill();
    ctx.save(); glowOn(ctx, col); miniCard(ctx, 78, 52, col, 1, 22, 32); ctx.restore(); crescent(ctx, 78, 50, -0.4, 10, '#fff');
  },
  refuse(ctx, col) {
    ctx.save(); ctx.translate(38, 52); ctx.rotate(-0.3); miniCard(ctx, -6, 0, col); ctx.rotate(0.6); miniCard(ctx, 6, 0, col); ctx.restore();
    star(ctx, 38, 52, 8, '#fff'); ctx.fillStyle = col; ctx.font = '900 24px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('×2', 76, 61);
  },
  grow(ctx, col) { for (let i = 3; i >= 0; i--) miniCard(ctx, 26 + i * 8, 66 - i * 8, col, 1 - i * 0.18); miniCard(ctx, 78, 66, col, 0.4);
    ctx.fillStyle = '#fff'; ctx.font = '900 20px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('+', 66, 30); },
  _potion(ctx, col) { potionIcon(ctx, 50, 56, 30, col); },
  _up(ctx, col) { ctx.save(); ctx.translate(44, 54); ctx.scale(1.9, 1.9); mouseIcon(ctx, 0, 0, col); ctx.restore(); arrow(ctx, 80, 74, 80, 26, col, 4); },
};
const relicArtCache = new Map();
function relicArtURL(id, s = 100) {
  const k = id + s;
  if (relicArtCache.has(k)) return relicArtCache.get(k);
  const col = id === '_up' ? UP_COL : id === '_potion' ? POTION_COL : RELICS[id].col, c = 14;
  const cv = pixelize(s, s, ctx => { ctx.scale(s / 100, s / 100); relicArt(ctx, id, col, c); });
  const url = cv.toDataURL();
  relicArtCache.set(k, url);
  return url;
}
function relicArt(ctx, id, col, c) {
  // 切角的小牌：中間亮一點、細格子
  ctx.beginPath(); ctx.moveTo(c, 1); ctx.lineTo(99, 1); ctx.lineTo(99, 100 - c); ctx.lineTo(100 - c, 99); ctx.lineTo(1, 99); ctx.lineTo(1, c); ctx.closePath();
  const bg = ctx.createRadialGradient(50, 45, 4, 50, 50, 70); bg.addColorStop(0, col + '40'); bg.addColorStop(1, '#140f0a');
  ctx.fillStyle = bg; ctx.fill(); ctx.save(); ctx.clip();
  ctx.strokeStyle = 'rgba(255,240,220,0.05)'; ctx.lineWidth = 1;
  for (let i = 10; i < 100; i += 10) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 100); ctx.moveTo(0, i); ctx.lineTo(100, i); ctx.stroke(); }
  (RELIC_ART[id] || ((g, cl) => { g.fillStyle = cl; g.font = '900 44px sans-serif'; g.textAlign = 'center'; g.fillText(RELICS[id].name[0], 50, 66); }))(ctx, col);
  ctx.restore();
  ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(c, 1); ctx.lineTo(99, 1); ctx.lineTo(99, 100 - c); ctx.lineTo(100 - c, 99); ctx.lineTo(1, 99); ctx.lineTo(1, c); ctx.closePath(); ctx.stroke();
}
