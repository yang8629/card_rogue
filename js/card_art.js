// DECKSTRIKE · card_art.js：牌的圖（畫面層）
//   一張牌畫成一張小圖：角色在下方朝上，畫出這一刀打到的範圍（形狀），每個特性在圖上畫成看得到的動作（飛出去的刀光、往後跳的箭頭…）。
//   卡片（room_ui.js）、HUD 的左鍵、角色旁邊的下一刀都用這一套，玩家在哪裡看到的同一張牌長得都一樣。
//   特性的小圖示也在這裡（TRAIT_ART[t].icon），卡片上的徽章用。
'use strict';

// 一刀的幾何：圖上角色在哪、這一刀打到多遠（給特性畫在對的位置）
//   x, y 角色；tip 這一刀最遠的那一點（朝上）；R 範圍的大小
function artGeom(d, w, h) {
  const ring = d.shape === 'ring';
  const x = w / 2, y = ring ? h * 0.56 : h * 0.8;
  const R = ring ? h * 0.3 : d.shape === 'lob' ? h * 0.58 : d.shape === 'line' ? h * 0.62 : h * 0.52;
  return { x, y, R, tipX: x, tipY: y - R, w, h, ring };
}

// 每個形狀怎麼畫打到的範圍（col＝形狀的顏色）
const SHAPE_ART = {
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
  const d = cardDef(c), S = SHAPES[d.shape], col = S.col, g = artGeom(d, w, h);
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
}

// 做成圖片網址（卡片用）：同一張牌只畫一次
const artCache = new Map();
function cardArtURL(c, w = 140, h = 96) {
  const k = `${c.id}|${c.tr.join(',')}|${w}x${h}`;
  if (artCache.has(k)) return artCache.get(k);
  const cv = document.createElement('canvas'), z = 2;
  cv.width = w * z; cv.height = h * z;
  const ctx = cv.getContext('2d'); ctx.scale(z, z);
  drawCardArt(ctx, c, w, h);
  const url = cv.toDataURL();
  artCache.set(k, url);
  return url;
}
const iconCache = new Map();
function traitIconURL(t, s = 18) {
  const k = t + s;
  if (iconCache.has(k)) return iconCache.get(k);
  const cv = document.createElement('canvas'), z = 2;
  cv.width = cv.height = s * z;
  const ctx = cv.getContext('2d'); ctx.scale(z, z);
  if (TRAIT_ART[t]) TRAIT_ART[t].icon(ctx, s, TRAITS[t].col);
  const url = cv.toDataURL();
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
