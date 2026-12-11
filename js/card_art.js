// DECKSTRIKE · card_art.js：牌的圖（畫面層）
//   一張牌畫成 54×36 格的像素圖：角色在下方朝上，畫出這一刀打到的範圍（形狀），特性畫成看得到的動作（ART_TRAIT）。
//   卡片（room_ui.js）、HUD 的左鍵、角色旁邊的下一刀都用這一套，玩家在哪裡看到的同一張牌長得都一樣。
//   特性的小圖示也在這裡（TRAIT_ART[t].icon），卡片上的徽章用。
'use strict';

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

// 每個特性的徽章小圖示（icon：畫在 s×s 的方格裡）；牌圖上的動作在 ART_TRAIT
const TRAIT_ART = {
  orb: {
    icon(ctx, s, col) { ctx.fillStyle = col; ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.45, 0, 7); ctx.fill(); ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.26, 0, 7); ctx.fill(); },
  },
  // 接力：往旁邊遞出去的箭頭
  rally: {
    icon(ctx, s, col) { arrow(ctx, s * 0.5, s * 0.75, s * 0.9, s * 0.35, col, s * 0.1); arrow(ctx, s * 0.5, s * 0.75, s * 0.1, s * 0.35, col, s * 0.1); },
  },
  // 蓄爆：一顆冒泡的毒
  prime: {
    icon(ctx, s, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(s * 0.45, s * 0.6, s * 0.3, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(s * 0.78, s * 0.25, s * 0.12, 0, 7); ctx.fill(); },
  },
  // 上甲：盾牌加一個加號
  plate: {
    icon(ctx, s, col) { ctx.strokeStyle = col; ctx.lineWidth = s * 0.1; ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.08); ctx.lineTo(s * 0.86, s * 0.22); ctx.quadraticCurveTo(s * 0.84, s * 0.72, s * 0.5, s * 0.94); ctx.quadraticCurveTo(s * 0.16, s * 0.72, s * 0.14, s * 0.22); ctx.closePath(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(s * 0.32, s * 0.5); ctx.lineTo(s * 0.68, s * 0.5); ctx.moveTo(s * 0.5, s * 0.32); ctx.lineTo(s * 0.5, s * 0.68); ctx.stroke(); },
  },
  // 甲擊：盾牌往前砸出去
  slam: {
    icon(ctx, s, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(s * 0.3, s * 0.08); ctx.lineTo(s * 0.6, s * 0.2); ctx.quadraticCurveTo(s * 0.58, s * 0.7, s * 0.3, s * 0.92); ctx.quadraticCurveTo(s * 0.02, s * 0.7, s * 0.02, s * 0.2); ctx.closePath(); ctx.fill(); arrow(ctx, s * 0.55, s * 0.5, s * 0.98, s * 0.5, col, s * 0.1); },
  },
  // 連擊：三個往上疊的箭頭（一層一層存起來）
  chain: {
    icon(ctx, s, col) { ctx.strokeStyle = col; ctx.lineWidth = s * 0.12; for (let i = 0; i < 3; i++) { const y = s * (0.78 - i * 0.26); ctx.beginPath(); ctx.moveTo(s * 0.18, y + s * 0.12); ctx.lineTo(s * 0.5, y - s * 0.1); ctx.lineTo(s * 0.82, y + s * 0.12); ctx.stroke(); } },
  },
  knock: {
    icon(ctx, s, col) { arrow(ctx, s * 0.15, s * 0.5, s * 0.85, s * 0.5, col, s * 0.12); ctx.fillRect(s * 0.1, s * 0.2, s * 0.08, s * 0.6); },
  },
  pierce: {
    icon(ctx, s, col) { ctx.strokeStyle = col; ctx.lineWidth = s * 0.1; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.6, s * 0.32, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); arrow(ctx, s * 0.5, s * 0.95, s * 0.5, s * 0.08, col, s * 0.1); },
  },
  spin: {
    icon(ctx, s, col) { ctx.strokeStyle = col; ctx.lineWidth = s * 0.1; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.32, -2.4, 2.0); ctx.stroke(); arrow(ctx, s * 0.5 + Math.cos(1.6) * s * 0.32, s * 0.5 + Math.sin(1.6) * s * 0.32, s * 0.5 + Math.cos(2.2) * s * 0.32, s * 0.5 + Math.sin(2.2) * s * 0.32, col, s * 0.1); },
  },
  fly: {
    icon(ctx, s, col) { crescent(ctx, s * 0.6, s * 0.5, 0, s * 0.32, col); ctx.fillRect(s * 0.05, s * 0.35, s * 0.25, s * 0.07); ctx.fillRect(s * 0.05, s * 0.58, s * 0.25, s * 0.07); },
  },
  stun: {
    icon(ctx, s, col) { star(ctx, s * 0.4, s * 0.55, s * 0.36, col); star(ctx, s * 0.78, s * 0.25, s * 0.18, col); },
  },
  twice: {
    icon(ctx, s, col) { ctx.font = `900 ${Math.round(s * 0.62)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = col; ctx.fillText('×2', s * 0.5, s * 0.55); },
  },
  parry: {
    icon(ctx, s, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.08); ctx.lineTo(s * 0.86, s * 0.22); ctx.quadraticCurveTo(s * 0.84, s * 0.72, s * 0.5, s * 0.94); ctx.quadraticCurveTo(s * 0.16, s * 0.72, s * 0.14, s * 0.22); ctx.closePath(); ctx.fill(); },
  },
  vuln: {
    icon(ctx, s, col) { ctx.strokeStyle = col; ctx.lineWidth = s * 0.12; ctx.beginPath(); ctx.moveTo(s * 0.2, s * 0.1); ctx.lineTo(s * 0.45, s * 0.45); ctx.lineTo(s * 0.25, s * 0.6); ctx.lineTo(s * 0.55, s * 0.92); ctx.moveTo(s * 0.45, s * 0.45); ctx.lineTo(s * 0.85, s * 0.3); ctx.stroke(); },
  },
  boomerang: {
    icon(ctx, s, col) { crescent(ctx, s * 0.5, s * 0.3, -Math.PI / 2, s * 0.26, col); ctx.strokeStyle = col; ctx.lineWidth = s * 0.09; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.55, s * 0.32, -0.2, 2.2); ctx.stroke(); },
  },
  // 重箭：一支粗箭（一輪的最後一張）
  heavyshot: {
    icon(ctx, s, col) { arrow(ctx, s * 0.1, s * 0.9, s * 0.9, s * 0.1, col, s * 0.16); },
  },
  // 硬直：兩條暫停的直槓
  stiff: {
    icon(ctx, s, col) { ctx.fillStyle = col; ctx.fillRect(s * 0.2, s * 0.15, s * 0.2, s * 0.7); ctx.fillRect(s * 0.6, s * 0.15, s * 0.2, s * 0.7); },
  },
  // 空門：裂開的盾
  expose: {
    icon(ctx, s, col) { ctx.strokeStyle = col; ctx.lineWidth = s * 0.1; ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.08); ctx.lineTo(s * 0.86, s * 0.22); ctx.quadraticCurveTo(s * 0.84, s * 0.72, s * 0.5, s * 0.94); ctx.quadraticCurveTo(s * 0.16, s * 0.72, s * 0.14, s * 0.22); ctx.closePath(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.2); ctx.lineTo(s * 0.4, s * 0.45); ctx.lineTo(s * 0.58, s * 0.58); ctx.lineTo(s * 0.48, s * 0.85); ctx.stroke(); },
  },
  // 清空：疊起來的連擊打一個叉
  purge: {
    icon(ctx, s, col) { ctx.strokeStyle = col; ctx.lineWidth = s * 0.1; for (let i = 0; i < 2; i++) { const y = s * (0.7 - i * 0.28); ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.moveTo(s * 0.2, y + s * 0.1); ctx.lineTo(s * 0.5, y - s * 0.1); ctx.lineTo(s * 0.8, y + s * 0.1); ctx.stroke(); } ctx.globalAlpha = 1; ctx.lineWidth = s * 0.13; ctx.beginPath(); ctx.moveTo(s * 0.15, s * 0.15); ctx.lineTo(s * 0.85, s * 0.85); ctx.moveTo(s * 0.85, s * 0.15); ctx.lineTo(s * 0.15, s * 0.85); ctx.stroke(); },
  },
  // 先手：往前衝的兩個箭頭（一輪的第一張）
  // 蓄右鍵：滑鼠＋往上疊的三格；追身：往前衝的速度線＋刀光
  load: {
    icon(ctx, s, col) { ctx.fillStyle = col; for (let i = 0; i < 3; i++) { const x = s * 0.5, y = s * (0.8 - i * 0.3); ctx.beginPath(); ctx.moveTo(x, y - s * 0.14); ctx.lineTo(x + s * 0.2, y); ctx.lineTo(x, y + s * 0.14); ctx.lineTo(x - s * 0.2, y); ctx.closePath(); ctx.fill(); } },
  },
  chase: {
    icon(ctx, s, col) { ctx.strokeStyle = col; ctx.lineWidth = s * 0.1; ctx.lineCap = 'round'; for (const [y, l] of [[0.28, 0.5], [0.5, 0.75], [0.72, 0.45]]) { ctx.beginPath(); ctx.moveTo(s * (0.9 - l), s * y); ctx.lineTo(s * 0.9, s * y); ctx.stroke(); } },
  },
  // 搭箭：弓上搭著的三支箭；齊射：散開的三支；聖域：地上一圈光
  nock: {
    icon(ctx, s, col) { for (const x of [0.25, 0.5, 0.75]) arrow(ctx, s * x, s * 0.92, s * x, s * 0.1, col, s * 0.08); },
  },
  volley: {
    icon(ctx, s, col) { for (const a of [-0.6, 0, 0.6]) arrow(ctx, s * 0.5, s * 0.92, s * 0.5 + Math.sin(a) * s * 0.75, s * 0.92 - Math.cos(a) * s * 0.8, col, s * 0.08); },
  },
  sanctum: {
    icon(ctx, s, col) { ctx.strokeStyle = col; ctx.lineWidth = s * 0.09; ctx.beginPath(); ctx.ellipse(s * 0.5, s * 0.7, s * 0.42, s * 0.18, 0, 0, Math.PI * 2); ctx.stroke(); star(ctx, s * 0.5, s * 0.32, s * 0.26, col); },
  },  // 放掉弱化：放電＝折線閃電、擴散＝往外的三個點、碎冰＝裂開的冰晶
  discharge: {
    icon(ctx, s, col) { ctx.strokeStyle = col; ctx.lineWidth = s * 0.12; ctx.beginPath(); ctx.moveTo(s * 0.4, s * 0.08); ctx.lineTo(s * 0.62, s * 0.42); ctx.lineTo(s * 0.38, s * 0.56); ctx.lineTo(s * 0.62, s * 0.92); ctx.stroke(); },
  },
  spread: {
    icon(ctx, s, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.14, 0, 7); ctx.fill(); for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * 2.09; ctx.beginPath(); ctx.arc(s * 0.5 + Math.cos(a) * s * 0.34, s * 0.5 + Math.sin(a) * s * 0.34, s * 0.09, 0, 7); ctx.fill(); } },
  },
  shatter: {
    icon(ctx, s, col) { ctx.strokeStyle = col; ctx.lineWidth = s * 0.09; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; ctx.beginPath(); ctx.moveTo(s * 0.5 + Math.cos(a) * s * 0.1, s * 0.5 + Math.sin(a) * s * 0.1); ctx.lineTo(s * 0.5 + Math.cos(a) * s * 0.42, s * 0.5 + Math.sin(a) * s * 0.42); ctx.stroke(); } },
  },

  lead: {
    icon(ctx, s, col) { ctx.fillStyle = col; for (const x of [0.12, 0.48]) { ctx.beginPath(); ctx.moveTo(s * x, s * 0.18); ctx.lineTo(s * (x + 0.4), s * 0.5); ctx.lineTo(s * x, s * 0.82); ctx.closePath(); ctx.fill(); } },
  },
  // 斬彈：一顆子彈被斜斜砍開
  deflect: {
    icon(ctx, s, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.2, 0, 7); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = s * 0.08; ctx.beginPath(); ctx.moveTo(s * 0.1, s * 0.9); ctx.lineTo(s * 0.9, s * 0.1); ctx.stroke(); },
  },
  // 拉近：三個往中間的箭頭
  pull: {
    icon(ctx, s, col) { arrow(ctx, s * 0.05, s * 0.5, s * 0.42, s * 0.5, col, s * 0.1); arrow(ctx, s * 0.95, s * 0.5, s * 0.58, s * 0.5, col, s * 0.1); },
  },
  fan3: {
    icon(ctx, s, col) { for (const [x, y, a] of [[0.25, 0.55, -2.2], [0.5, 0.3, -1.57], [0.75, 0.55, -0.9]]) crescent(ctx, s * x, s * y, a, s * 0.2, col); },
  },
};

// 畫一張牌的圖到 ctx 的 (0,0)～(w,h)
// ---------- 牌圖（docs/畫面規範.md 第五節）：戰鬥畫面的一小塊，54×36 格，一格一像素 ----------
//   平塗地板 → 範圍（裡面亮一階、外緣骨白刀光，不描黑邊）→ 角色頭頂＋影子 → 特性的動作（像素＋1 格黑邊）
//   卡片放大整數倍（大牌 ×3、小牌 ×2，CSS 最近點）；形狀看圖不看顏色
const ART_W = 54, ART_H = 36;
const ART_C = { floor: '#2c251f', spot: '#342c25', lit: '#3b322a', rim: '#f3e6cc', rim2: '#a8977f', ink: '#0a0705', shade: '#1f1a15', hood: '#5a4a3b', line: '#fff8ec' };
const ART_ELEM = { shock: '#fff07a', chill: '#8fd8ff' };   // 刀光上的幾顆點；毒是落點圈綠邊
const ART_POISON = ['#33402a', '#8cf06a'];
// 角色身上那塊顏色：牌在誰的牌池（代表色壓暗一半；共用牌灰褐）
const ART_HERO = { blade: '#B48CFF', great: '#FF8A3D', guard: '#A8C0D8', medic: '#FFE9A0', digger: '#D09A64', alch: '#8CF06A', gunner: '#8FD8FF' };
let artOwner = null;
function artBodyCol(id) {
  if (!artOwner) { artOwner = {}; for (const ch of CHAR_IDS) for (const k of CHARS[ch].pool.concat(CHARS[ch].start.map(s => s[0]))) artOwner[k] = artOwner[k] || ch; }
  const hex = ART_HERO[artOwner[id]]; if (!hex) return '#8c7a68';
  const n = parseInt(hex.slice(1), 16), m = (v, b) => Math.round(v * 0.55 + b * 0.45);
  return `rgb(${m(n >> 16, 0x2c)},${m((n >> 8) & 255, 0x25)},${m(n & 255, 0x1f)})`;
}
// 特性的動作（T 圖層、O 角色、R 範圍大小、tip 這一刀最遠的一點）
const ART_TRAIT = {
  hop(set, c, O) { const dn = x => { for (let i = 0; i < 4; i++) set(x, O[1] - 2 + i, c); set(x - 1, O[1], c); set(x + 1, O[1], c); }; dn(O[0] - 8); dn(O[0] + 8); },
  pull(set, c, O, R, tip) { for (const [dx, dy] of [[-5, 0], [5, 0], [0, -5]]) { set(tip[0] + dx, tip[1] + dy, c); set(tip[0] + dx * 0.6, tip[1] + dy * 0.6, c); set(tip[0] + dx * 0.6 + (dy ? 1 : 0), tip[1] + dy * 0.6 + (dx ? 1 : 0), c); } },
  charge(set, c, O, R, tip) { const x = tip[0] + 6, y = tip[1] - 5; for (const [a, b] of [[1, 0], [0, 1], [1, 1], [0, 2], [-1, 3], [0, 3], [-1, 4]]) set(x + a, y + b, c); },
  twice(set, c, O, R) { for (let a = -0.8; a <= 0.8; a += 0.05) set(O[0] + Math.sin(a) * (R - 6), O[1] - Math.cos(a) * (R - 6), c); },
  pierce(set, c, O, R) { for (let i = 0; i < 5; i++) set(O[0], O[1] - R - 5 + i, c); set(O[0] - 1, O[1] - R - 3, c); set(O[0] + 1, O[1] - R - 3, c); },
  spin(set, c, O, R) { for (let a = 0; a < 6.28; a += 0.09) if (Math.sin(a * 4) > 0) set(O[0] + Math.sin(a) * (R + 2.5), O[1] - Math.cos(a) * (R + 2.5), c); },
  fly(set, c, O, R) { for (let a = -0.5; a <= 0.5; a += 0.06) set(O[0] + Math.sin(a) * 9, O[1] - R + 1 - Math.cos(a) * 3, c); },
  stun(set, c, O, R, tip) { for (const dx of [-4, 0, 4]) { const x = tip[0] + dx, y = tip[1] - 2; set(x, y, c); set(x, y - 1, c); set(x - 1, y, c); set(x + 1, y, c); } },
  step(set, c, O) { for (let i = 0; i < 5; i++) set(O[0] - 8, O[1] - i, c); set(O[0] - 9, O[1] - 3, c); set(O[0] - 7, O[1] - 3, c); },
  knock(set, c, O, R) { for (const a of [-0.6, 0, 0.6]) { const x = O[0] + Math.sin(a) * (R + 2), y = O[1] - Math.cos(a) * (R + 2); set(x, y, c); set(x + Math.sin(a) * 1.5, y - Math.cos(a) * 1.5, c); } },
  chase(set, c, O) { for (let i = 0; i < 3; i++) { set(O[0] + 6 + i * 2, O[1] + 1, c); set(O[0] + 6 + i * 2, O[1], c); } },
  parry(set, c, O) { for (let i = -3; i <= 3; i++) set(O[0] + i, O[1] - 8, c); set(O[0] - 3, O[1] - 7, c); set(O[0] + 3, O[1] - 7, c); },
};
// 每種形狀在牌圖裡的擺法：角色站哪（o）、範圍多大（r）、元素點離角色多遠（el）；照抄畫兩個框、不畫角色（copy）
const ART_LAYOUT = { ring: { o: [27, 19], r: 14, el: 13 }, fan: { r: 22 }, copy: { copy: 1 } }, ART_LAYOUT_BASE = { o: [27, 30], r: 27, el: 21 };
const ART_FUSE = { R: 0.62, B: 0.5, Y: 1, main: 0.68 };
// 每種形狀的範圍怎麼塗（回傳那一格的顏色，不塗回 0）；沒列的形狀照扇形畫（範圍＋白刀光），新牌只改 CARDS 也不會空白
const ART_AREA = {
  fan(u, v, dd, R, C) { const a = Math.atan2(u, -v), th = 1.2 + 2.6 * (1 - Math.abs(a) / 0.9); return dd <= R && Math.abs(a) <= 0.9 && v < 0 ? (dd > R - th ? C.rim : dd > R - th - 1.2 ? C.rim2 : C.lit) : 0; },
  ring(u, v, dd, R, C) { const th = 1.4 + 1.4 * (0.5 + 0.5 * Math.sin(Math.atan2(u, -v) + 0.6)); return dd <= R ? (dd > R - th ? C.rim : dd > R - th - 1.2 ? C.rim2 : C.lit) : 0; },
  line(u, v, dd, R, C) { return v <= 0 && v >= -R && Math.abs(u) <= 2.2 - (v < -R + 3 ? (-R + 3 - v) * 0.7 : 0) ? (Math.abs(u) < 0.9 ? C.line : C.rim2) : 0; },
  circle(u, v, dd, R, C, tint) { const r = R * 0.38, e = Math.hypot(u, v + R - r); return e <= r ? (e > r - 1.3 ? (tint ? tint[1] : C.rim) : (tint ? tint[0] : C.lit)) : 0; },   // 砸在前面的圈
};
ART_AREA.fly = ART_AREA.fan; ART_AREA.lob = ART_AREA.circle;   // 刀光同扇形；丟＝落點的圈
const ART_LANDS = { circle: 1, lob: 'arc' };   // 打在前面一點的：盡頭是圈中心；丟的多一條弧線   // 融過的：紅接的小幾成、藍接的四份多小、黃疊一樣大；主牌縮多少
function drawCardArt(c) {
  const W = ART_W, H = ART_H, C = ART_C, px = new Array(W * H).fill(C.floor), ov = new Array(W * H).fill(null);
  const put = (a, x, y, col) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < H) a[y * W + x] = col; };
  const get = (a, x, y) => (x < 0 || y < 0 || x >= W || y >= H ? null : a[y * W + x]);
  const top = (x, y, col) => put(ov, x, y, col);
  let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 14; n++) { const x = rnd() * W | 0, y = rnd() * H | 0; put(px, x, y, C.spot); put(px, x + 1, y, C.spot); }
  const d = cardDef(c), elem = d.shock ? 'shock' : d.chill ? 'chill' : null, tint = d.poison ? ART_POISON : null;
  // 一個範圍：shape、出手點 (ox, oy)、大小 R、方向 rot（0＝朝上）
  function area(shape, ox, oy, R, rot = 0) {
    const cs = Math.cos(rot), sn = Math.sin(rot);
    let tip = [ox + sn * R, oy - cs * R];
    if ((ART_LAYOUT[shape] || {}).copy) return { tip, ox, oy, R, rot };
    const paint = ART_AREA[shape] || ART_AREA.fan;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const dx = x + 0.5 - ox, dy = y + 0.5 - oy, u = dx * cs + dy * sn, v = -dx * sn + dy * cs, col = paint(u, v, Math.hypot(u, v), R, C, tint);
      if (col) put(px, x, y, col);
    }
    const land = ART_LANDS[shape];
    if (land) {
      const r = R * 0.38, tx = ox + sn * (R - r), ty = oy - cs * (R - r);
      if (land === 'arc') for (let t = 0.12; t < 0.86; t += 0.13) put(px, ox + (tx - ox) * t - Math.sin(t * Math.PI) * 6 * cs, oy + (ty - oy) * t - Math.sin(t * Math.PI) * 2, C.rim2);   // 丟出去的弧線
      tip = [tx, ty];
    }
    return { tip, ox, oy, R, rot };
  }
  const lay = { ...ART_LAYOUT_BASE, ...ART_LAYOUT[d.shape] }, O = lay.o, R0 = lay.r * (c.fu && c.fu.length ? ART_FUSE.main : 1);
  if (lay.copy) {   // 照抄：前面那張（實線）再出一次（虛線）
    const box = (x0, y0, col, dash) => { for (let x = 0; x < 12; x++) for (let y = 0; y < 16; y++) { const e = x === 0 || y === 0 || x === 11 || y === 15; if (e && (!dash || (x + y) % 3)) top(x0 + x, y0 + y, col); else if (!e && !dash) put(px, x0 + x, y0 + y, C.lit); } };
    box(12, 10, C.rim, false); box(31, 10, C.rim2, true);
    for (let x = 25; x < 30; x++) top(x, 18, C.rim); for (const [x, y] of [[28, 17], [28, 19], [27, 16], [27, 20]]) top(x, y, C.rim);
  }
  let g = { tip: [27, 10], ox: 27, oy: 30, R: 20, rot: 0 };
  if (!lay.copy) for (const r of d.dirs || [0]) g = area(d.shape, O[0], O[1], R0, r);
  // 融進來的每一段照接法接下去；接上的那一點用接口顏色
  const trs = c.tr.slice();
  for (const f of c.fu || []) {
    const fd = cardDef({ id: f.id, tr: f.tr }), k = 'RBY'.split('').find(x => f.col.includes(x)) || 'Y', red = k === 'R';
    const ox = red ? g.tip[0] : g.ox, oy = red ? g.tip[1] : g.oy, r = g.R * ART_FUSE[k];
    let last; for (const i of k === 'B' ? [0, 1, 2, 3] : [0]) last = area(fd.shape, ox, oy, r, i * Math.PI / 2);
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) top(ox - 0.5 + dx, oy - 0.5 + dy, LINKS[k].fx);
    g = last; trs.push(...f.tr);
  }
  if (elem) for (const a of [-0.7, -0.2, 0.35, 0.8]) { const x = O[0] + Math.sin(a) * lay.el, y = O[1] - Math.cos(a) * lay.el; top(x, y, ART_ELEM[elem]); top(x + 1, y - 1, ART_ELEM[elem]); }
  // 角色：朝上，看到頭頂（帽兜＋身上一塊職業色）＋腳下平的影子
  if (!lay.copy) {
    for (let i = -3; i <= 3; i++) for (const j of [3, 4]) if (Math.abs(i) < (j === 4 ? 3 : 4)) put(px, O[0] + i, O[1] + j - 1, C.shade);
    const body = artBodyCol(c.id), SPR = ['..KKK..', '.KHHHK.', 'KHHHHHK', 'KHHHHHK', 'KBBBBBK', 'KBBBBBK', '.KBBBK.', '..K.K..'];
    SPR.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') top(O[0] - 3 + i, O[1] - 5 + j, ch === 'K' ? C.ink : ch === 'H' ? C.hood : body); }));
  }
  for (const t of trs) if (ART_TRAIT[t]) ART_TRAIT[t](top, TRAITS[t].col, O, R0, g.tip);
  // 疊上去的東西加 1 格黑邊（地上的範圍不加）
  const out = ov.slice();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!get(ov, x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => { const q = get(ov, x + a, y + b); return q && q !== C.ink; })) out[y * W + x] = C.ink;
  const cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), q = cv.getContext('2d');
  for (let i = 0; i < W * H; i++) { q.fillStyle = out[i] || px[i]; q.fillRect(i % W, i / W | 0, 1, 1); }
  return cv;
}

// 做成圖片網址（卡片用）：同一張牌只畫一次
const artCache = new Map();
function cardArtURL(c) {
  const k = `${c.id}|${c.tr.join(',')}|${(c.fu || []).map(f => f.id + ':' + f.tr.join('.') + ':' + f.col).join('+')}`;
  if (artCache.has(k)) return artCache.get(k);
  const url = drawCardArt(c).toDataURL();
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
function cardArtImage(c) {
  const url = cardArtURL(c);
  if (!artImg.has(url)) { const im = new Image(); im.src = url; artImg.set(url, im); }
  return artImg.get(url);
}

// ---------- 遺物的圖：畫它改了牌組的什麼規則（一排小牌＋箭頭），切角的小牌當底 ----------
//   RELIC_ART[遺物] (ctx, col)：畫在 100×100 的方格裡；_up 是右鍵升級、_potion 是紅水瓶
const POTION_COL = '#ff5a6a';
// 紅水瓶（畫面規範「血瓶」）：像素圖，(x, y) 是瓶子中間、k 是一格幾點；1 格黑邊、藥水血紅＋一格亮邊、骨白反光點；full＝false 是空瓶
//   HUD 的按鈕和商店的圖示用同一張
const FLASK = { ink: '#0a0705', cork: '#8a6a48', neck: '#c9b9a0', glass: '#3a302a', red: '#c8303a', redHi: '#e5484d', redLo: '#8e1f28', shine: '#f3e6cc' };
function drawFlask(ctx, x, y, k, full) {
  const R = (a, b, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x + (a - 8) * k), Math.round(y + (b - 9) * k), w * k, h * k); }, C = FLASK;
  R(4, -1, 8, 4, C.ink); R(5, 0, 6, 2, C.cork);
  R(3, 2, 10, 3, C.ink); R(4, 2, 8, 2, C.neck);
  R(0, 4, 16, 14, C.ink); R(1, 5, 14, 12, C.glass);
  if (full) { R(1, 9, 14, 8, C.red); R(1, 9, 14, 1, C.redHi); R(13, 10, 1, 6, C.redLo); }
  R(3, 6, 2, 2, C.shine);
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
  reverse(ctx, col) { for (const x of [28, 50, 72]) miniCard(ctx, x, 52, col); arrow(ctx, 18, 26, 82, 26, '#fff'); arrow(ctx, 82, 80, 18, 80, col); },
  twin(ctx, col) { ctx.save(); glowOn(ctx, col); miniCard(ctx, 20, 56, col); miniCard(ctx, 34, 56, col); ctx.restore(); miniCard(ctx, 60, 56, col, 0.45); miniCard(ctx, 80, 56, col, 0.45);
    ctx.fillStyle = '#fff'; ctx.font = '900 18px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('×2', 27, 32); },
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
  _potion(ctx) { drawFlask(ctx, 50, 52, 5, true); },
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
  // 切角的小牌：暗色凹槽平塗
  ctx.beginPath(); ctx.moveTo(c, 1); ctx.lineTo(99, 1); ctx.lineTo(99, 100 - c); ctx.lineTo(100 - c, 99); ctx.lineTo(1, 99); ctx.lineTo(1, c); ctx.closePath();
  ctx.fillStyle = '#211b16'; ctx.fill(); ctx.save(); ctx.clip();   // 暗色凹槽底，圖示自己帶顏色、不發光
  (RELIC_ART[id] || ((g, cl) => { g.fillStyle = cl; g.font = '900 44px sans-serif'; g.textAlign = 'center'; g.fillText(RELICS[id].name[0], 50, 66); }))(ctx, col);
  ctx.restore();
  ctx.lineWidth = 3;   // 凹下去：上左暗、下右亮
  ctx.strokeStyle = '#16100c'; ctx.beginPath(); ctx.moveTo(1, 99); ctx.lineTo(1, c); ctx.lineTo(c, 1); ctx.lineTo(99, 1); ctx.stroke();
  ctx.strokeStyle = '#4a3e32'; ctx.beginPath(); ctx.moveTo(99, 1); ctx.lineTo(99, 100 - c); ctx.lineTo(100 - c, 99); ctx.lineTo(1, 99); ctx.stroke();
}

// ---------- 寶石、孔（步驟 3；照 tests/out/設計參考/寶石/gems.js，docs/畫面規範.md 第十二節）----------
//   畫成 canvas 存成圖（照參數快取）：寶石欄 32×32、牌上的孔小牌 20 / 大牌 32
const GEM_INK = '#0a0705', GEM_PIT = '#16100c', GEM_BONE = '#f3e6cc';
const gemMix = (a, b, t) => { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); const A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
function gemPix(g, rows, x, y, s, col) { rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch === 'X') { g.fillStyle = col; g.fillRect(x + i * s, y + j * s, s, s); } })); }
// 切角方塊：一階一階切，c＝切掉幾點
function gemOct(g, x, y, s, c, col) {
  g.fillStyle = col;
  for (let k = 0; k < c; k++) g.fillRect(x + c - k, y + k, s - 2 * (c - k), 1), g.fillRect(x + c - k, y + s - 1 - k, s - 2 * (c - k), 1);
  g.fillRect(x, y + c, s, s - 2 * c);
}
// 一顆寶石：s＝外框（含 1 點黑邊）；off＝沒接上（暗：跟墓底混 62%、沒有反光點）
function drawGem(g, x, y, s, id, off) {
  const base = GEM_CATS[GEMS[id].cat].col, c = Math.round(s / 5), body = off ? gemMix(base, GEM_PIT, 0.62) : base;
  gemOct(g, x, y, s, c, GEM_INK);
  gemOct(g, x + 1, y + 1, s - 2, c - 1, gemMix(body, GEM_INK, 0.35));
  gemOct(g, x + 1, y + 1, s - 3, c - 1, gemMix(body, '#ffffff', off ? 0.05 : 0.35));
  gemOct(g, x + 2, y + 2, s - 4, c - 1, body);
  const sc = s >= 56 ? 4 : s >= 28 ? 2 : 1, o = Math.floor((s - 12 * sc) / 2);
  gemPix(g, GEMS[id].px, x + o, y + o, sc, off ? gemMix(GEM_INK, body, 0.25) : GEM_INK);
  if (!off) { g.fillStyle = '#ffffff'; g.fillRect(x + c + 1, y + 2, 2, 1); g.fillRect(x + 2, y + c + 1, 1, 2); }
}
// 孔：黑邊＋接口色框，裡面暗槽或寶石
function drawSocket(g, x, y, s, rim, id, off) {
  const c = Math.round(s / 5);
  gemOct(g, x, y, s, c, GEM_INK);
  gemOct(g, x + 1, y + 1, s - 2, c - 1, rim);
  if (id) drawGem(g, x + 2, y + 2, s - 4, id, off);
  else gemOct(g, x + 3, y + 3, s - 6, Math.max(0, c - 2), GEM_PIT);
}
const GEM_URL = {};
const gemCv = (s, f) => { const cv = document.createElement('canvas'); cv.width = cv.height = s; const g = cv.getContext('2d'); f(g); return cv.toDataURL(); };
const gemURL = (id, s = 32, off = false) => GEM_URL[`g${id}${s}${off}`] ||= gemCv(s, g => drawGem(g, 0, 0, s, id, off));
const socketURL = (rim, id, s, off) => GEM_URL[`s${rim}${id}${s}${off}`] ||= gemCv(s, g => drawSocket(g, 0, 0, s, rim, id, off));
// 敲碎台的圖示（裂開的寶石）
const PX_HAMMER = ['.....XX.....', '....X..X....', '...X..X.X...', '..X...X..X..', '.X...X....X.', 'X....XX....X', 'X.....X....X', '.X....X...X.', '..X..X...X..', '...X.X..X...', '....X..X....', '.....XX.....'];
// 鎖住的寶石（融好的牌裡面）：骨白框＋原本的寶石（永遠亮）
const lockedURL = (id, s = 16) => GEM_URL[`L${id}${s}`] ||= gemCv(s, g => drawSocket(g, 0, 0, s, GEM_BONE, id, false));
// 準備敲碎的寶石：整顆壓暗 30%、兩道從左上往右下的裂痕（1 點骨白線＋右下 1 點黑）
const crackedURL = (id, s = 32) => GEM_URL[`c${id}${s}`] ||= gemCv(s, g => {
  drawGem(g, 0, 0, s, id, false);
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, 0, s, s); g.globalCompositeOperation = 'source-over';
  for (const [x0, y0, n] of [[7, 4, 13], [15, 13, 12]]) for (let k = 0; k < n; k++) {
    const x = x0 + Math.round(k * 0.6), y = y0 + k;
    g.fillStyle = GEM_INK; g.fillRect(x + 1, y + 1, 1, 1); g.fillStyle = GEM_BONE; g.fillRect(x, y, 1, 1);
  }
});
// 兩顆合成（規範第十二節）：骨白框；同一類整顆那類的顏色、不同類左上主牌那顆／右下副牌那顆的類別色斜切；中間骨白四角星（1 點黑邊）
function drawLocked(g, x, y, s, a, b) {
  const c = Math.round(s / 5);
  gemOct(g, x, y, s, c, GEM_INK); gemOct(g, x + 1, y + 1, s - 2, c - 1, GEM_BONE);
  const A = GEM_CATS[GEMS[a].cat].col, B = GEM_CATS[GEMS[b].cat].col, n = s - 4, x0 = x + 2, y0 = y + 2;
  gemOct(g, x0, y0, n, Math.max(0, c - 1), GEM_INK); gemOct(g, x0 + 1, y0 + 1, n - 2, Math.max(0, c - 2), B);
  g.fillStyle = A;
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const inside = Math.min(i - 1, n - 2 - i) + Math.min(j - 1, n - 2 - j) >= c - 2;
    if (inside && i + j < n - 1) g.fillRect(x0 + i, y0 + j, 1, 1);
  }
  const STAR = ['...X...', '...X...', '..XXX..', 'XXXXXXX', '..XXX..', '...X...', '...X...'];
  const sx = Math.floor(x + s / 2) - 3, sy = Math.floor(y + s / 2) - 3;
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) gemPix(g, STAR, sx + dx, sy + dy, 1, GEM_INK);
  gemPix(g, STAR, sx, sy, 1, GEM_BONE);
}
const pairURL = (a, b, s = 16) => GEM_URL[`P${a}${b}${s}`] ||= gemCv(s, g => drawLocked(g, 0, 0, s, a, b));
// 強化圖示（火光橘、往上的箭頭，強化 1 次一層、2 次兩層）
const PX_UP1 = ['............', '............', '............', '............', '.....XX.....', '....XXXX....', '...XXXXXX...', '..XXX..XXX..', '.XXX....XXX.', '.XX......XX.', '............', '............'];
const PX_UP2 = ['.....XX.....', '....XXXX....', '...XXXXXX...', '..XXX..XXX..', '.XXX....XXX.', '.XX..XX..XX.', '....XXXX....', '...XXXXXX...', '..XXX..XXX..', '.XXX....XXX.', '.XX......XX.', '............'];
const UPG_COL = '#FF8A3D';
const upgURL = (n, sc = 1) => GEM_URL[`u${n}${sc}`] ||= gemCv(12 * sc, g => gemPix(g, n > 1 ? PX_UP2 : PX_UP1, 0, 0, sc, UPG_COL));
// 牌背（畫面規範第五節，跟標題畫面那張一樣）：45° 斜格紋 #3B2C1F／#2C2016、墓底黑外框、銅框 #9F7F63、裡面一圈暗邊
function drawCardBack(g, x, y, w, h) {
  const st = Math.max(2, Math.round(w / 13)), fr = Math.max(1, Math.round(w / 32));
  g.fillStyle = '#0a0705'; g.fillRect(x, y, w, h);
  g.save(); g.beginPath(); g.rect(x + 1, y + 1, w - 2, h - 2); g.clip();
  for (let k = -h; k < w + h; k += st) { g.fillStyle = (Math.round(k / st) & 1) ? '#2C2016' : '#3B2C1F'; g.beginPath(); g.moveTo(x + k, y + h); g.lineTo(x + k + st, y + h); g.lineTo(x + k + st + h, y); g.lineTo(x + k + h, y); g.fill(); }
  g.restore();
  g.fillStyle = '#9F7F63'; g.fillRect(x + 1, y + 1, w - 2, fr); g.fillRect(x + 1, y + h - 1 - fr, w - 2, fr); g.fillRect(x + 1, y + 1, fr, h - 2); g.fillRect(x + w - 1 - fr, y + 1, fr, h - 2);
  g.fillStyle = '#2a1f16'; const i = 1 + fr; g.fillRect(x + i, y + i, w - 2 * i, fr); g.fillRect(x + i, y + h - i - fr, w - 2 * i, fr); g.fillRect(x + i, y + i, fr, h - 2 * i); g.fillRect(x + w - i - fr, y + i, fr, h - 2 * i);
}
const cardBackURL = (w = 64, h = 92) => GEM_URL[`back${w}`] ||= (() => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; drawCardBack(cv.getContext('2d'), 0, 0, w, h); return cv.toDataURL(); })();
// 卡、格子上只寫一句短的（遊戲視覺 12-11）：拿掉括號裡的算法；還是太長就只留第一句。完整的在說明框
const shortLine = s => { s = String(s).replace(/（[^）]*）/g, '').replace(/\([^)]*\)/g, '').trim(); return s.length > 16 ? s.split(/[，；。]/)[0] : s; };
// 三塊接口色色條（商店的染色）
const dyeURL = () => GEM_URL.dye ||= gemCv(56, g => { ['#E5484D', '#4FA3FF', '#FFC93D'].forEach((c, i) => { g.fillStyle = '#0a0705'; g.fillRect(6 + i * 16, 6, 14, 44); g.fillStyle = c; g.fillRect(7 + i * 16, 7, 12, 42); }); });
// 金幣菱形（賣寶石）
const coinURL = () => GEM_URL.coin ||= gemCv(24, g => gemPix(g, ['.....XX.....', '....XXXX....', '...XXXXXX...', '..XXXXXXXX..', '.XXXXXXXXXX.', 'XXXXXXXXXXXX', 'XXXXXXXXXXXX', '.XXXXXXXXXX.', '..XXXXXXXX..', '...XXXXXX...', '....XXXX....', '.....XX.....'], 0, 0, 2, '#ffd84d'));
const hammerURL = () => GEM_URL.hammer ||= gemCv(24, g => gemPix(g, PX_HAMMER, 0, 0, 2, '#f3e6cc'));
