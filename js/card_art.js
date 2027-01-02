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
  if (!artOwner) { artOwner = {}; for (const ch of CHAR_IDS) for (const k of CHARS[ch].pool.concat(CHARS[ch].basic)) artOwner[k] = artOwner[k] || ch; }
  const hex = ART_HERO[artOwner[id]]; if (!hex) return '#8c7a68';
  const n = parseInt(hex.slice(1), 16), m = (v, b) => Math.round(v * 0.55 + b * 0.45);
  return `rgb(${m(n >> 16, 0x2c)},${m((n >> 8) & 255, 0x25)},${m(n & 255, 0x1f)})`;
}
// 特性的動作（T 圖層、O 角色、R 範圍大小、tip 這一刀最遠的一點）
const ART_TRAIT = {
  // 躍斬、迴身斬（牌的 art 欄位，不是特性）
  leap: (set, c, O, R, tip) => {
    const r = R * 0.38;
    for (let y = O[1] - 7; y > tip[1] + r + 1; y -= 3) { set(O[0], y, c); set(O[0], y - 1, c); }   // 從人到圈一條虛線（跳過去）
    for (let k = 0; k < 4; k++) for (const s of [-1, 1]) { set(tip[0] + s * (4 - k), tip[1] - 3 + k, c); set(tip[0] + s * (4 - k), tip[1] - 2 + k, c); }   // 圈裡一個往下的 V（劈下）
    for (let y = tip[1] - 8; y <= tip[1] - 3; y++) set(tip[0], y, c);
  },
  turn: (set, c, O, R) => {
    const r = R + 3; for (let a = -2.5; a <= 1.7; a += 0.03) for (const k of [0, 1]) set(O[0] + Math.sin(a) * (r + k), O[1] - Math.cos(a) * (r + k), c);
    const a = 1.95, x = O[0] + Math.sin(a) * (r + 0.5), y = O[1] - Math.cos(a) * (r + 0.5), tx = Math.cos(a), ty = Math.sin(a), nx = Math.sin(a), ny = -Math.cos(a);   // 順著轉的方向一個三角
    for (let k = 0; k < 4; k++) for (let w = -3 + k; w <= 3 - k; w++) set(x + tx * k + nx * w * 0.8 - tx * 2, y + ty * k + ny * w * 0.8 - ty * 2, c);
  },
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
// 每種形狀在牌圖裡的擺法：角色站哪（o）、範圍多大（r）、元素點離角色多遠（el）
const ART_LAYOUT = { ring: { o: [27, 19], r: 14, el: 13 }, fan: { r: 22 }, burst: { o: [27, 19], r: 17 } }, ART_LAYOUT_BASE = { o: [27, 30], r: 27, el: 21 };
// 每種形狀的範圍怎麼塗（回傳那一格的顏色，不塗回 0）；沒列的形狀照扇形畫（範圍＋白刀光），新牌只改 CARDS 也不會空白
const ART_AREA = {
  fan(u, v, dd, R, C) { const a = Math.atan2(u, -v), th = 1.2 + 2.6 * (1 - Math.abs(a) / 0.9); return dd <= R && Math.abs(a) <= 0.9 && v < 0 ? (dd > R - th ? C.rim : dd > R - th - 1.2 ? C.rim2 : C.lit) : 0; },
  ring(u, v, dd, R, C) { const th = 1.4 + 1.4 * (0.5 + 0.5 * Math.sin(Math.atan2(u, -v) + 0.6)); return dd <= R ? (dd > R - th ? C.rim : dd > R - th - 1.2 ? C.rim2 : C.lit) : 0; },
  line(u, v, dd, R, C) { return v <= 0 && v >= -R && Math.abs(u) <= 2.2 - (v < -R + 3 ? (-R + 3 - v) * 0.7 : 0) ? (Math.abs(u) < 0.9 ? C.line : C.rim2) : 0; },
  circle(u, v, dd, R, C, tint) { const r = R * 0.38, e = Math.hypot(u, v + R - r); return e <= r ? (e > r - 1.3 ? (tint ? tint[1] : C.rim) : (tint ? tint[0] : C.lit)) : 0; },   // 砸在前面的圈
};
ART_AREA.fly = ART_AREA.fan; ART_AREA.lob = ART_AREA.circle;   // 刀光同扇形；丟＝落點的圈
// 牌的 pic 欄位：這張自己的圖（只管樣子）
const ART_PIC = {
  // 濃毒瓶：圈裡一灘滿的毒漿＋一隻深色小瓶
  thick(on, top, O, R, tip) {
    const r = R * 0.38; for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const e = Math.hypot(x, y); if (e < r - 1.6) on(tip[0] + x, tip[1] + y, e > r - 3.4 ? '#4a9a2a' : '#2a5a1a'); }
    ['..WWW..', '..GGG..', '.DDDDD.', 'DGDDDLD', 'DGDDDDD', 'DDDGDDD', '.DDDDD.'].forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') top(tip[0] - 3 + i, tip[1] - 4 + j, { W: '#94702f', G: '#8cff5a', D: '#16300f', L: '#9ac8a8' }[ch]); }));
  },
  // 聖光彈：一顆光彈拖著金色尾巴、前面十字閃光，旁邊掉一顆光球
  bolt(on, top, O, R, tip) {
    for (let y = -4; y < 26; y++) for (let x = -3; x <= 3; x++) on(tip[0] + x, tip[1] + y, ART_C.floor);
    const cy = tip[1] + 5;
    for (let y = 4; y < 18; y++) { on(tip[0], cy + y, y < 10 ? '#fff0a0' : '#d0a650'); if (y < 11) for (const x of [-1, 1]) on(tip[0] + x, cy + y, y < 7 ? '#ffe08a' : '#94702f'); }
    for (let i = 4; i < 9; i++) for (const [x, y] of [[i, 0], [-i, 0], [0, -i]]) on(tip[0] + x, cy + y, i < 6 ? '#fff0a0' : '#d0a650');
    ['.LLL.', 'LWWWL', 'LWWWL', 'LWWLL', '.GGG.'].forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') top(tip[0] - 2 + i, cy - 2 + j, { L: '#ffe08a', W: '#fff8e0', G: '#d0a650' }[ch]); }));
    ['.LL.', 'LWLG', 'LLLG', '.GG.'].forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') top(tip[0] + 9 + i, cy + 8 + j, { L: '#ffe08a', W: '#fff8e0', G: '#d0a650' }[ch]); }));
  },
  // 毒鏢：線的盡頭一支朝上的鏢，兩邊滴毒
  dart(on, top, O, R, tip, d) {
    if (d.dirs) {   // 三毒鏢：三支張開
      for (let y = 0; y < O[1] - 5; y++) for (let x = 0; x < ART_W; x++) if (Math.abs(x - O[0]) < 18 && (y > 1 || x % 9)) on(x, y, ART_C.floor);
      for (const q of [-0.62, 0, 0.62]) { const s = Math.sin(q), c = -Math.cos(q), P = (f, u, v, col) => f(O[0] + s * u - c * v, O[1] + c * u + s * v, col); for (let u = 8; u < 17; u += 0.7) P(on, u, 0, u < 12 ? '#4a9a2a' : '#8cf06a'); for (let u = 16; u < 26; u += 0.6) { P(top, u, 0, u > 22 ? '#f3e6cc' : '#a8977f'); if (u < 19 || u > 22.4 && u < 24.4) for (const v of [-1, 1]) P(top, u, v, u < 19 ? '#8cf06a' : '#dccfb8'); } }
      return;
    }
    for (let y = -4; y < 26; y++) for (let x = -3; x <= 3; x++) on(tip[0] + x, tip[1] + y, ART_C.floor);   // 先蓋掉直線那道白線，換成鏢＋毒綠的尾巴
    for (let y = 13; y < 24; y++) { on(tip[0], tip[1] + y, y < 18 ? '#c8ff9a' : '#8cf06a'); if (y < 19) for (const x of [-1, 1]) on(tip[0] + x, tip[1] + y, '#4a9a2a'); }
    ['...S...', '..SSS..', '..SGS..', '..SGS..', '...W...', '...W...', '...W...', '...W...', '.G.W.G.', '.GGWGG.', '.GG.GG.', '.G...G.'].forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') top(tip[0] - 3 + i, tip[1] - 1 + j, { S: '#f3e6cc', G: '#8cf06a', W: '#a8977f' }[ch]); }));
    for (const [x, y] of [[-5, 13], [5, 16], [-5, 20]]) { on(tip[0] + x, tip[1] + y, '#8cf06a'); on(tip[0] + x, tip[1] + y + 1, '#4a9a2a'); }
  },
  // 破墓斬：一條鋸齒的黑裂縫往前開，兩邊翹起石刺
  crack(on, top, O, R) {
    for (let y = 1; y < O[1] - 5; y++) { const z = [0, 1, 2, 1, 0, -1, -2, -1][(y >> 1) % 8], x = O[0] + z, w = y < 5 ? 0 : 1; for (let i = -9; i <= 9; i++) if ((i + y * 3) % 5 && Math.abs(i) < 9 - (y < 4 ? 4 - y : 0)) on(O[0] + i, y, ART_C.lit); for (let i = -w - 1; i <= w + 1; i++) on(x + i, y, Math.abs(i) > w ? '#f4be78' : ART_C.ink); }
    for (const [x, y, g] of [[-7, 9, -1], [7, 13, 1], [-7, 19, -1], [8, 22, 1], [-6, 1, -1], [6, 4, 1]]) for (let j = 0; j < 6; j++) for (let i = 0; i <= (5 - j) >> 1; i++) top(O[0] + x + g * ((j >> 1) - i), y + 3 - j, j > 3 ? '#f3e6cc' : i ? '#8f8a82' : '#c9c4ba');
  },
  // 勾劍、勾鏟：範圍裡一圈往自己收的箭頭（一面三個、一圈六個），後面拖一條痕
  hook(on, top, O, R, tip, d) {
    const V = (x, y, a, b, len) => { for (let k = 0; k < 4; k++) for (const w of [-1, 1]) for (const g of [0, 1]) top(x - a * (k + g) + b * k * w, y - b * (k + g) + a * k * w, '#f3e6cc'); for (let u = 2; u < len; u++) top(x - a * u, y - b * u, u < 5 ? '#f3e6cc' : '#a8977f'); };   // (a, b) 箭頭朝哪
    if (d.arc < 6) { V(O[0], O[1] - 7, 0, 1, 10); V(O[0] - 11, O[1] - 9, 0, 1, 8); V(O[0] + 11, O[1] - 9, 0, 1, 8); }
    else for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) V(O[0] - a * 6, O[1] - b * (b > 0 ? 7 : 6), a, b, 7);
  },
  // 劍風：刀光前面再飛出去一道彎月，後面三條風
  wind(on, top, O, R) { for (let x = -10; x <= 10; x++) { const y = 1 + Math.round(x * x / 26); top(O[0] + x, y, '#d4f0ff'); if (Math.abs(x) < 8) top(O[0] + x, y + 1, '#9fdcff'); } for (const [x, y, h] of [[-6, 5, 2], [0, 4, 3], [6, 5, 2]]) for (let i = 0; i < h; i++) top(O[0] + x, y + i, '#5f94b8'); },
  // 光柱：一整道亮光，中間骨白、兩邊金
  ray(on, top, O, R) { for (let y = 0; y < O[1] - 5; y++) for (let i = -7; i <= 7; i++) { const q = Math.abs(i); if (y > O[1] - 9 && q > (O[1] - 5 - y) * 2 - 1) continue; on(O[0] + i, y, q < 3 ? '#fff8e0' : q < 5 ? '#ffe08a' : q < 7 ? '#d0a650' : (y % 3 ? '#6e5824' : '#b0924a')); } for (const [x, y] of [[-12, 6], [12, 11], [-11, 18], [11, 2]]) for (const [i, j] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) on(O[0] + x + i, y + j, i || j ? '#d0a650' : '#fff8e0'); },
  // 聖環：金色的細雙圈＋往外的光芒，圈上兩顆光球
  halo(on, top, O, R) {
    for (let y = -R - 5; y <= R + 5; y++) for (let x = -R - 5; x <= R + 5; x++) { const e = Math.hypot(x, y), q = Math.abs((((Math.atan2(y, x) / 6.2832 * 12 + 12.5) % 1) - 0.5)) / 12 * 6.2832 * e; if (e <= R + 0.5) on(O[0] + x, O[1] + y, e > R - 1 ? '#fff0a0' : e > R - 3.4 ? ART_C.lit : e > R - 4.6 ? '#d0a650' : ART_C.lit); else if (e < R + 4.5 && q < 0.7) on(O[0] + x, O[1] + y, e < R + 3 ? '#ffe08a' : '#94702f'); }
    for (const X of [-R - 7, R + 4]) ['.LL.', 'LWLG', 'LLLG', '.GG.'].forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') top(O[0] + X + i, O[1] + 4 + j, { L: '#ffe08a', W: '#fff8e0', G: '#d0a650' }[ch]); }));
  },
  // 震開瓶：站在毒圈中間，四面往外推的箭頭
  burst(on, top, O, R) {
    const r = 11; for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const e = Math.hypot(x, y); if (e <= R + 1) on(O[0] + x, O[1] + y, e < r ? (e > r - 1.4 ? '#8cf06a' : '#33402a') : ART_C.floor); }
for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) for (let k = 0; k < 4; k++) for (const w of [-1, 1]) for (const g of [0, 1, 2]) if (g < 2 || !k) top(O[0] + a * (17 - k - g) + b * k * w, O[1] + b * (17 - k - g) + a * k * w, '#c8ff9a');
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (let k = 0; k < 4; k++) { top(O[0] + x * 12, O[1] + y * (12 - k), '#c8ff9a'); top(O[0] + x * (12 - k), O[1] + y * 12, '#c8ff9a'); }
  },
  // 落盾：圈裡蓋一個盾
  dent(on, top, O, R, tip) { ['WWWWWWWWW', 'WBBBSBBBW', 'WBBSSSBBW', 'WBBBSBBBW', 'WBBBSBBBW', '.WBBSBBW.', '..WBBBW..', '...WWW...'].forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') top(tip[0] - 4 + i, tip[1] - 4 + j, { W: '#f3e6cc', B: '#6b7f94', S: '#e6b450' }[ch]); })); },
};
const ART_OWN = { hook: 'pull', wind: 'fly', burst: 'knock' };   // 自己的圖已經畫了這個特性，不再疊小箭頭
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
  const lay = { ...ART_LAYOUT_BASE, ...ART_LAYOUT[d.shape], ...ART_LAYOUT[CARDS[c.id].pic] }, O = lay.o, R0 = lay.r;
  let g = { tip: [27, 10], ox: 27, oy: 30, R: 20, rot: 0 };
  for (const r of d.dirs || [0]) g = area(d.shape, O[0], O[1], R0, r);
  const trs = c.tr.concat(CARDS[c.id].art || []);
  if (elem) for (const a of [-0.7, -0.2, 0.35, 0.8]) { const x = O[0] + Math.sin(a) * lay.el, y = O[1] - Math.cos(a) * lay.el; top(x, y, ART_ELEM[elem]); top(x + 1, y - 1, ART_ELEM[elem]); }
  if (ART_PIC[CARDS[c.id].pic]) ART_PIC[CARDS[c.id].pic](put.bind(null, px), top, O, R0, g.tip, d);
  // 角色：朝上，看到頭頂（帽兜＋身上一塊職業色）＋腳下平的影子
  for (let i = -3; i <= 3; i++) for (const j of [3, 4]) if (Math.abs(i) < (j === 4 ? 3 : 4)) put(px, O[0] + i, O[1] + j - 1, C.shade);
  const body = artBodyCol(c.id), SPR = ['..KKK..', '.KHHHK.', 'KHHHHHK', 'KHHHHHK', 'KBBBBBK', 'KBBBBBK', '.KBBBK.', '..K.K..'];
  SPR.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') top(O[0] - 3 + i, O[1] - 5 + j, ch === 'K' ? C.ink : ch === 'H' ? C.hood : body); }));
  for (const t of trs) if (ART_TRAIT[t] && ART_OWN[CARDS[c.id].pic] !== t) ART_TRAIT[t](top, TRAITS[t] ? TRAITS[t].col : C.rim, O, R0, g.tip);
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
  const k = `${c.id}|${c.tr.join(',')}`;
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
const RELIC_PAL = { K: '#0a0705', B: '#f3e6cc', b: '#b8a88c', W: '#8a6a48', L: '#b08a5c', D: '#5a4430', C: '#3a2a1c', Y: '#ffb02e', O: '#ff6a1a', S: '#8fd8ff', s: '#4f86a8', R: '#e5484d', r: '#8c2a28', H: '#9a9ea8', h: '#5e626c', G: '#d8a040', g: '#8f6224', A: '#4fa3ff', N: '#c8cbd0', V: '#8a78a8', P: '#5e4f7c' };
// 每格的邊對到整數像素（圖常常縮放，6.25 一格會留下一條一條的細線）
const relicPix = (g, rows) => { const k = g.getTransform().a, q = v => Math.round(v * k) / k, e = i => q(6.25 * (i + 1)); rows.forEach((r, y) => [...r].forEach((ch, x) => { if (RELIC_PAL[ch]) { g.fillStyle = RELIC_PAL[ch]; g.fillRect(e(x), e(y), e(x + 1) - e(x), e(y + 1) - e(y)); } })); };
const BELL_PIX = ['.....KKKK.....', '....KBKKBK....', '....KbKKbK....', '.....KbbK.....', '....KGGGgK....', '...KGYGGGgK...', '...KGYGGGgK...', '..KGGYGGGGgK..', '..KGYGGGGGgK..', '..KGYGGGGGgK..', '.KGGGGGGGGGgK.', '.KggggggggggK.', '..KKKKAAKKKK..', '.....KSAK.....'];   // 招魂鈴：遺物圖、戰鬥裡頭上那個大的都用
// 有代價的第二批（戰鬥裡也畫：price_fx.js）
const RELIC_PIX = {
  blind: ['...KKKKKK.....', '..KBBBBBbK....', '.KBBBBBBBbK...', '.KBBBBBBBbKKK.', 'KVVVVVVVVVKVVK', 'KVVVVVVVVVVVK.', 'KPPPPPPPPPKKVK', '.KKBBBBBbKPPK.', '.KBBBKBBbKKPPK', '..KKBBBbK..KK.', '..KBBBBbK.....', '..KBKBKBK.....', '..KBKBKBK.....', '...KKKKK......'],
  cup: ['....R...R.....', '.KKKKRKKKKKKK.', 'KRRRRRRRRRRRrK', 'KGRRRRRRRRRrgK', 'KGRYGRGYGGRggK', 'KGRYGRGGGGGggK', 'KGGYGRGGGGGggK', '.KGGGGGGGGggK.', '..KGGGGGGggK..', '...KKGGggKK...', '.....KGgK.....', '.....KGgK.....', '...KKGGggKK...', '...KKKKKKKK...'],
  stone: ['....KKKKKK....', '...KHHHHHhK...', '..KHKKKKKKhK..', '..KHKKKKKKhK..', '.KKHHKKKKhhKK.', 'KHHHHHKKhhhhhK', 'KHHKHHHHHhhKhK', 'KHHHKHHHKhhhhK', 'KHHKHHHKHhKhhK', 'KKKKHHKHHhKKKK', '..KHHHHKHhhK..', '..KHHKHHHhhK..', '.KHHHHHHHhhhK.', 'KKKKKKKKKKKKKK'],
  offer: ['.....KKKK.....', '.....KWDK.....', '.....KWDK.....', '..KKKKGgKKKK..', '.KYGGGGGGGGgK.', '..KKKKNHKKKK..', '.KRRKKNHKKRRK.', 'KRYRRKNHKRRrrK', 'KRRRRKNHKRRrrK', '.KRRRKNHKRrrK.', '..KRRKNHKrrK..', '...KKKNHKKK...', '..R..KNHK..R..', '......KK......'],
  candle: ['......Y.......', '......YY......', '.....YYYO.....', '.....YBYO.....', '.....YBBO.....', '......KO......', '...KKKKKKKK...', '...KRRrSAAK...', '...KRRrAAsK...', '...KRRrAAsK...', '...KRrrAAsK...', '.KKKRRrAssKKK.', 'KGYGGGGGGGGGgK', '.KKKKKKKKKKKK.'],
  dice: ['..KKKKKKK.....', '.KBBBBBBbK....', '.KBKBBBKbK....', '.KBBBBBBbK....', '.KBBBKBBbK....', '.KBBBKKKKKKKK.', '.KBKBKRRRRRRrK', '.KBBBKRBRRBRrK', '..KKKKRRRRRRrK', '.....KRRRRRRrK', '.....KRBRRBRrK', '.....KRRRRRRrK', '.....KrrrrrrrK', '......KKKKKKK.'],
};
const RELIC_ART = {
  ...Object.fromEntries(Object.keys(RELIC_PIX).map(k => [k, ctx => relicPix(ctx, RELIC_PIX[k])])),
  // 地窖的五個
  egg: ctx => relicPix(ctx, ['.....KKKK.....', '....KBBBbK....', '...KBBBBBbK...', '..KBBKBBKBbK..', '..KBKRKKRKbK..', '.KBBBKRRKBBbK.', '.KBBKRYRRKBbK.', '.KBBBKRRKBBbK.', '.KBBBBKKBBbbK.', '.KBBBBBBBbbbK.', '..KBBBBBbbbK..', '.KKKbBBbbbKKK.', 'KDWDKKKKKKDWDK', '.KKKKKKKKKKKK.']),
  fang: ctx => relicPix(ctx, ['..........KKK.', '........KKBBK.', '......KKBBbK..', '.....KBBBbK...', '....KBBBBbK...', '...KBBBBbK....', '...KBBBBbK....', '..KBBBBbbK....', '..KBBBBbK.....', '..KBBBBbK.....', '.KRRBBRrrK....', '.KRRRRRrrK....', '..KrrrrrK.....', '...KKKKK......']),
  crown: ctx => relicPix(ctx, ['......KK......', '.KK..KYYK..KK.', 'KYYK.KGGK.KYYK', '.KGK.KGGK.KGK.', '.KGGKGGGGKGGK.', '.KYGGGGGGGGgK.', '.KYGGKRRKGGgK.', '.KYGGRYRRGGgK.', '.KYGGKrrKGGgK.', '.KGGGGGGGGGgK.', '.KggggggggggK.', '.KBbBbBbBbBbK.', '..KKKKKKKKKK..', '..............']),
  eye: ctx => relicPix(ctx, ['...KKKKKKKK...', '..KBBBBBBBbK..', '.KBBBBBBBBBbK.', '.KBBKKKKKBBbK.', '.KBKOYYYOKBbK.', '.KBKYYKYYKBbK.', '.KBKOYYYOKBbK.', '.KBBKKKKKBBbK.', '.KBBBBBBBBbbK.', '..KKBBKBBbKK..', '...KBBKBBbK...', '...KBKBKBbK...', '...KBKBKBbK...', '....KKKKKK....']),
  bell: ctx => relicPix(ctx, BELL_PIX),
  // 房間（地窖的格子、解鎖那行）
  _table: ctx => relicPix(ctx, ['..............', '....KKKKKK....', '...KBBBBBbK...', '..KBBBBBBBbK..', '..KBKKBKKBbK..', '..KBKKBKKBbK..', '..KBBBKBBBbK..', '...KBBBBBbK...', '...KBKBKBbK...', '..KKKKKKKKKK..', '.....KSSK.....', '....KSBAAK....', '....KAAAsK....', '.....KKKK.....']),
  _altar: ctx => relicPix(ctx, ['......YY......', '.....YOY......', '.....YYOY.....', '....YOYYO.....', '....OYBYYO....', '....OYBBYO....', '.....OYYO.....', '.KKKKKKKKKKKK.', 'KHHHHHHHHHHHhK', 'KhhhhhhhhhhhhK', '.KKHHHHHHHhKK.', '..KHHRRHHHhK..', '..KHHRRHHHhK..', '..KKKKKKKKKK..']),
  // 要解鎖的九個：14×14 的實物
  quick: ctx => relicPix(ctx, ['.........Y....', '.....O...Y...O', '......Y.YBY.Y.', 'SSSS...YBBBY..', '......YBBBBBY.', 'SSSSSYYBBBBBYY', '......YBBBBBY.', '.sss...YBBBY..', '......Y.YBY.Y.', '.SSS.O...Y...O', '.........Y....', '...sss........', '..............', '..............']),
  cloth: ctx => relicPix(ctx, ['..KKKKKKKKKK..', '.KBBBBBBBBBBK.', '.KBBBRRBBBbBK.', '.KBBRRRRBBbBK.', '.KBRRRRRRBbBK.', '.KBRRrRRRbbBK.', '.KBBRRrRBBbBK.', '.KBBBRRBRbBBK.', '.KBBBRBBRbBBK.', '.KBBBRBBBbBBK.', '.KBBKRKBBKBBK.', '..KK.R.KK.KK..', '.....r........', '..............']),
  loop: ctx => relicPix(ctx, ['....KKKKKK....', '..KKGGgGGgKK..', '.KGGgGGgGGgGK.', '.KgGKKKKKKGGK.', 'KGGK......KgGK', 'KGgK......KGGK', 'KgGK......KGgK', 'KGGK......KKGK', 'KGgKKKKKK..KgK', 'KgGGGGGGGK.KGK', '.KGgGGKYGGKKgK', '.KGGgGGGGBRRgK', '..KKGGGGGGKBK.', '....KKKKKKKK..']),
  both: ctx => relicPix(ctx, ['R............A', '.R...KKKK...A.', '..R.KRRAAK.A..', 'RRRKRRKKAAKAAA', '...KRRKKAAK...', '...KRRKKAAK...', '...KKKKKKKK...', '...KBBBBBbK...', '...KBBBBBbK...', '...KBBBBBbK...', '...KBBBBbbK...', '....KBBbbK....', '.....KKKK.....', '..............']),
  bones: ctx => relicPix(ctx, ['.KK.KK..KK.KK.', 'KBBKBBKKBBKBBK', 'KBBBBbKKBBBBbK', '.KBBbK..KBBbK.', '.KBbK....KBbK.', '.KBbK....KBbK.', '.KBbK....KBbK.', '.KBbK....KBbK.', '.KBbK....KBbK.', '.KBBbK..KBBbK.', 'KBBBBbKKBBBBbK', 'KBBKBbKKBBKBbK', '.KK.KK..KK.KK.', '..............']),
  joint: ctx => relicPix(ctx, ['..KKK....KKK..', '.KHHHK..KHHHK.', 'KHHHHhKKHHHHhK', 'KHHAHhKKHHOHhK', 'KHAAAhKKHOOOhK', 'KHHAHhKKHHOHhK', 'KHHAHhKKHHOHhK', 'KHHHHhKKHHHHhK', 'KHHHHhKKHHHHhK', 'KHHHHhKKHHHHhK', 'KKKKKKKKKKKKKK', 'KWWWWWWWWWWWDK', 'KDDDDDDDDDDDDK', '.KKKKKKKKKKKK.']),
  seal: ctx => relicPix(ctx, ['....KKKKKK....', '...KLLLLLLK...', '..NNWWWWWWNN..', '.KLNNWWWWNNDK.', '.KLWNNWWNNWDK.', '.KLWWNKKNWWDK.', '.KLWWKYYKWWDK.', '..KLKYYYYKDK..', '..KLKYKKYKDK..', '..KLKYYYYKDK..', '...KNNKKNNK...', '..NNWWWWDKNN..', '...KDDDDDDK...', '....KKKKKK....']),
  thick: ctx => relicPix(ctx, ['......YY......', '.....KYYK.....', '....KHHHhK....', '...KHHHHHhK...', '..KHHHHHHHhK..', '.KYYYYYYYYYYK.', '.KKHhKKKKHhKK.', '..KHhKKKKHhK..', '..KHhKDDKHhK..', '..KHhKDDKHhK..', '.KKHhKDDKHhKK.', '.KHHHHHHHHHhK.', 'KHHHHHHHHHHHhK', 'KKKKKKKKKKKKKK']),
  light: ctx => relicPix(ctx, ['..........KKK.', '........KKBBBK', '......KKBBBBSK', '.....KBBBBBSBK', '....KBBBBBSBK.', '...KBBBBBSBBK.', '...KBBBBSBBK..', '..KBBBBSBBBK..', '..KBBBSBBKK...', '..KBBSBBK.....', '..KBSKKK......', '.KLKK.........', '.KLK..........', 'KLK...........']),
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
  coffin(ctx) { relicPix(ctx, ['....KKKKKK....', '...KLLLLLLK...', '..KLWWBBWWDK..', '.KLWWWBBWWWDK.', '.KLWBBBBBBWDK.', '.KLWBBBBBBWDK.', '.KLWWWBBWWWDK.', '..KLWWBBWWDK..', '..KLWWBBWWDK..', '..KLWWBBWWDK..', '...KLWBBWDK...', '...KLWWWWDK...', '...KDDDDDDK...', '....KKKKKK....']); },
  bonemail(ctx) { relicPix(ctx, ['......BB......', '.BBB..BB..BBB.', '.B.BBBBBBBB.b.', '.B....BB....b.', '..BBB.BB.BBb..', '.BB.BBBBBB.bb.', '.B....BB....b.', '..BBB.BB.BBb..', '.BB.BBBBBB.bb.', '.B....BB....b.', '...BB.BB.Bb...', '..BB.BBBB.bb..', '......BB......', '......bb......']); },
  boots(ctx) { relicPix(ctx, ['.....KKKKKK...', '.....KLLWDK...', '.....KBBBbK...', '.....KLLWDK...', 'SSSS.KLLWDK...', '.....KLLWDK...', '.sss.KLLWDKK..', '.....KLLWWDDKK', 'SSSS.KLLWWWWDK', '.....KWWWWWWDK', '.....KKKKKKKKK', '.....bbb.bbbbb', '..............', '..............']); },
  gale(ctx) { relicPix(ctx, ['..............', '......SSSS....', '.....S....S...', '..........S...', '.SSSSSSSSS....', '..............', 'BBBBBBBBBBBB..', '............B.', '............B.', '.ssssss..BBB..', '.......s......', '.......s......', '.....ss.......', '..............']); },
  _pas(ctx) { relicPix(ctx, ['......Y.......', '......YY......', '.....YYY......', '....YYBYY.....', '....OYBYO.....', '....OYYYO.....', '.....OOO......', '......K.......', '....BBBBBb....', '....BBBbBb....', '....BBBBBb....', '....BbBBBb....', '..WWWWWWWWWD..', '...DDDDDDDD...']); },
  _potion(ctx) { drawFlask(ctx, 50, 52, 5, true); },
  _up(ctx, col) { ctx.save(); ctx.translate(44, 54); ctx.scale(1.9, 1.9); mouseIcon(ctx, 0, 0, col); ctx.restore(); arrow(ctx, 80, 74, 80, 26, col, 4); },
};
const relicArtCache = new Map();
function relicArtURL(id, s = 100) {
  const k = id + s;
  if (relicArtCache.has(k)) return relicArtCache.get(k);
  const col = id === '_up' ? UP_COL : id === '_potion' ? POTION_COL : id === '_pas' ? '#ffb14a' : (RELICS[id] || {}).col, c = 14;
  const cv = pixelize(s, s, ctx => { ctx.scale(s / 100, s / 100); relicArt(ctx, id, col, c); });
  const url = cv.toDataURL();
  relicArtCache.set(k, url);
  return url;
}
function relicArt(ctx, id, col, c) {
  // 切角的小牌：暗色凹槽平塗
  ctx.beginPath(); ctx.moveTo(c, 1); ctx.lineTo(99, 1); ctx.lineTo(99, 100 - c); ctx.lineTo(100 - c, 99); ctx.lineTo(1, 99); ctx.lineTo(1, c); ctx.closePath();
  const PR = (RELICS[id] || {}).king;   // 有代價的：格子底是暗血色、下緣右緣血紅
  ctx.fillStyle = PR ? '#421619' : '#211b16'; ctx.fill(); ctx.save(); ctx.clip();   // 暗色凹槽底，圖示自己帶顏色、不發光
  (RELIC_ART[id] || ((g, cl) => { g.fillStyle = cl; g.font = '900 44px sans-serif'; g.textAlign = 'center'; g.fillText(RELICS[id].name[0], 50, 66); }))(ctx, col);
  ctx.restore();
  ctx.lineWidth = 3;   // 凹下去：上左暗、下右亮
  ctx.strokeStyle = '#16100c'; ctx.beginPath(); ctx.moveTo(1, 99); ctx.lineTo(1, c); ctx.lineTo(c, 1); ctx.lineTo(99, 1); ctx.stroke();
  if (PR) ctx.lineWidth = 5;
  ctx.strokeStyle = PR ? '#c8303a' : '#4a3e32'; ctx.beginPath(); ctx.moveTo(99, 1); ctx.lineTo(99, 100 - c); ctx.lineTo(100 - c, 99); ctx.lineTo(1, 99); ctx.stroke();
}

// ---------- 介面的小像素圖（畫成 canvas 存成圖，照參數快取）----------
function gemPix(g, rows, x, y, s, col) { rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch === 'X') { g.fillStyle = col; g.fillRect(x + i * s, y + j * s, s, s); } })); }
// 強化圖示（火光橘、往上的箭頭；密室的強化台座上浮的那個）
const PX_UP2 = ['.....XX.....', '....XXXX....', '...XXXXXX...', '..XXX..XXX..', '.XXX....XXX.', '.XX..XX..XX.', '....XXXX....', '...XXXXXX...', '..XXX..XXX..', '.XXX....XXX.', '.XX......XX.', '............'];
const UPG_COL = '#FF8A3D';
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
// 卡、格子上只寫一句短的（遊戲視覺 12-11）：拿掉括號裡的算法；還是太長就只留第一句。完整的在說明框
const shortLine = s => { s = String(s).replace(/（[^）]*）/g, '').replace(/\([^)]*\)/g, '').trim(); return s.length > 16 ? s.split(/[，；。]/)[0] : s; };

// 強化牌組的像素圖示（boost_ui.js）：PX_BOOST[id] 12×12，X 火光、W 骨白；pxCanvas 外面自動加 1 格黑邊，CSS 放大整數倍
const PX_PAL = { X: '#FF8A3D', W: '#F3E6CC', D: '#2A2017', O: '#D8C8B8', R: '#E5484D', B: '#4FA3FF', Y: '#FFC93D', S: '#4A3E32', K: '#0A0705' };
const PX_BOOST = {
  exec: [   // 補刀：刀往下插，下面一條快空的血
    '.....XX.....',
    '.....XX.....',
    '...XXXXXX...',
    '....WWWW....',
    '....WWWW....',
    '....WWWW....',
    '.....WW.....',
    '.....WW.....',
    '............',
    'WWWWWWWWWWWW',
    'WXXXKKKKKKKW',
    'WWWWWWWWWWWW'],
  drain: [   // 汲取：心裡一個加號
    '............',
    '.XXX....XXX.',
    'XXXXX..XXXXX',
    'XXXXXWWXXXXX',
    'XXXXXWWXXXXX',
    'XXXWWWWWWXXX',
    '.XXWWWWWWXX.',
    '..XXXWWXXX..',
    '...XXWWXX...',
    '....XXXX....',
    '.....XX.....',
    '............'],
  trip: [   // 絆腳：腳踝套著鐵環
    '....XXXX....',
    '....XXXX....',
    '....XXXX....',
    '....XXXX....',
    '..WWWWWWWW..',
    '..W.XXXX.W..',
    '..WWWWWWWW..',
    '....XXXXXX..',
    '....XXXXXXXX',
    '....XXXXXXXX',
    '............',
    'WW.WW.WW.WW.'],
  flow: [   // 順手：打完一張，推著下一張
    '............',
    '.WWWWW......',
    '.W...W..X...',
    '.W...W..XX..',
    '.W...WXXXXX.',
    '.W...WXXXXXX',
    '.W...WXXXXXX',
    '.W...WXXXXX.',
    '.W...W..XX..',
    '.W...W..X...',
    '.WWWWW......',
    '............'],
  again: [   // 再一次：繞一圈的箭頭（再打一次）
    '....XXXXX...',
    '..XXX...XX..',
    '.XX......XX.',
    '.X......XXXX',
    'XX.......XX.',
    'XX..........',
    'XX..........',
    'XX.......XX.',
    '.X.......X..',
    '.XX.....XX..',
    '..XXX.XXX...',
    '....XXX.....'],
  big: [     // 變大：四個角往外的箭頭
    'XXXX....XXXX',
    'XXX......XXX',
    'XXXX....XXXX',
    'X..XX..XX..X',
    '....X..X....',
    '.....WW.....',
    '.....WW.....',
    '....X..X....',
    'X..XX..XX..X',
    'XXXX....XXXX',
    'XXX......XXX',
    'XXXX....XXXX'],
  quake: [   // 裂地：地上一道裂縫，上面炸開
    '.X...X...X..',
    '..X..X..X...',
    '...X.X.X....',
    '.....W......',
    'XXX.XWX.XXX.',
    '.....W......',
    '...X...X....',
    '............',
    'XXXXX.XXXXXX',
    'XXXXXX.XXXXX',
    'XXXXX.XXXXXX',
    '............'],
  pull: [    // 吸引：磁鐵（尖端骨白）
    '.WWW....WWW.',
    '.WWW....WWW.',
    '.XXX....XXX.',
    '.XXX....XXX.',
    '.XXX....XXX.',
    '.XXX....XXX.',
    '.XXX....XXX.',
    '.XXXX..XXXX.',
    '..XXXXXXXX..',
    '..XXXXXXXX..',
    '...XXXXXX...',
    '............'],
  fly: [     // 擊飛：一顆球往右上飛、後面兩道速度線
    '.......XXXX.',
    '......XWWXXX',
    '......XWXXXX',
    '......XXXXXX',
    '...X...XXXX.',
    '..X..X......',
    '.X..X..X....',
    '...X..X.....',
    '..X..X......',
    '.X..X.......',
    '...X........',
    '............'],
  fast: [    // 快手：兩個往右的箭頭 »
    'XX....XX....',
    'XXX...XXX...',
    '.XXX...XXX..',
    '..XXX...XXX.',
    '...XXX...XXX',
    '....XX....XX',
    '...XXX...XXX',
    '..XXX...XXX.',
    '.XXX...XXX..',
    'XXX...XXX...',
    'XX....XX....',
    '............'],
  vuln: [    // 破甲：裂開的盾
    'XXXXXX.XXXXX',
    'XXXXX.XXXXXX',
    'XXXXXX.XXXXX',
    'XXXXX..XXXXX',
    'XXXXXX.XXXXX',
    '.XXXX.XXXXX.',
    '.XXXXX.XXXX.',
    '..XXX.XXXX..',
    '..XXXX.XXX..',
    '...XX.XXX...',
    '....XX.X....',
    '.....X......'],
  guard: [   // 護身：完整的盾、左上骨白反光
    'XXXXXXXXXXXX',
    'XWWXXXXXXXXX',
    'XWXXXXXXXXXX',
    'XXXXXXXXXXXX',
    'XXXXXXXXXXXX',
    '.XXXXXXXXXX.',
    '.XXXXXXXXXX.',
    '..XXXXXXXX..',
    '..XXXXXXXX..',
    '...XXXXXX...',
    '....XXXX....',
    '.....XX.....'],
};
// 右鍵卡：滑鼠、右鍵塗滿骨白（O 外框、D 身體、W 右鍵）
const PX_RMB = [
  '...OOOOOO...',
  '..ODDDOWWO..',
  '.ODDDDOWWWO.',
  '.ODDDDOWWWO.',
  '.OOOOOOOOOO.',
  '.ODDDDDDDDO.',
  '.ODDDDDDDDO.',
  '.ODDDDDDDDO.',
  '.ODDDDDDDDO.',
  '..ODDDDDDO..',
  '...OOOOOO...',
  '............'];
// 加格台：三格刻進去的格子＋一格新的（火光＋號）
const PX_CELL = [
  'SSSSS.SSSSS.SSSSS.KKKKK',
  'SKKKS.SKKKS.SKKKS.KXXXK',
  'SKKKS.SKKKS.SKKKS.KXXXK',
  'SKKKS.SKKKS.SKKKS.KXXXK',
  'SSSSS.SSSSS.SSSSS.KKKKK'];
// 升級一張強化：暗的一張 → 火光的一張（同一個十字，變大變亮）
const PX_UP = [
  '..............WWWWWWW',
  'SSSSSSS.......WKKXKKW',
  'SKKKKKS...X...WKKXKKW',
  'SKKSKKS...XX..WKKXKKW',
  'SKSSSKSXXXXXX.WXXXXXW',
  'SKKSKKSXXXXXX.WXXXXXW',
  'SKKKKKS...XX..WKKXKKW',
  'SKKKKKS...X...WKKXKKW',
  'SSSSSSS.......WKKXKKW',
  '..............WWWWWWW'];
// 強化三選一：三張並排，中間那張高 2 格、骨白框＝選中，牌面一個火光十字
const PX_PICK3 = [
  '.......WWWWW.......',
  '.......WKKKW.......',
  'SSSSS..WKXKW..SSSSS',
  'SKKKS..WXXXW..SKKKS',
  'SKXKS..WKXKW..SKXKS',
  'SXXXS..WKKKW..SXXXS',
  'SKXKS..WWWWW..SKXKS',
  'SKKKS.........SKKKS',
  'SSSSS.........SSSSS'];
// 字串 → 畫布（ol：外面加 1 格黑邊）
function pxCanvas(rows, ol = true) {
  const w = rows[0].length, h = rows.length, o = ol ? 1 : 0, cv = Object.assign(document.createElement('canvas'), { width: w + o * 2, height: h + o * 2 }), q = cv.getContext('2d');
  const at = (x, y) => (y >= 0 && y < h && x >= 0 && x < w ? rows[y][x] : '.');
  if (ol) { q.fillStyle = PX_PAL.K; for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) if (at(x, y) === '.' && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => at(x + a, y + b) !== '.')) q.fillRect(x + o, y + o, 1, 1); }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = rows[y][x]; if (k !== '.') { q.fillStyle = PX_PAL[k]; q.fillRect(x + o, y + o, 1, 1); } }
  return cv;
}
const pxURLCache = new Map();
const pxURL = (key, rows, ol) => { if (!pxURLCache.has(key)) pxURLCache.set(key, pxCanvas(rows, ol).toDataURL()); return pxURLCache.get(key); };
const boostIconURL = id => pxURL('b:' + id, PX_BOOST[id]);
const rmbIconURL = () => pxURL('rmb', PX_RMB);

// 右鍵卡的圖窗：跟牌圖一樣 54×36 的地板（ART_C.floor＋零星斑點），正中間 PX_RMB ×2（含黑邊 28×28，左上角在 13,4），圖窗照招式牌一樣裁
function rmbArtURL() {
  return pxURLCache.get('rmbart') || (() => {
    const cv = Object.assign(document.createElement('canvas'), { width: 54, height: 36 }), q = cv.getContext('2d');
    q.fillStyle = ART_C.floor; q.fillRect(0, 0, 54, 36);
    let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    q.fillStyle = ART_C.spot; for (let n = 0; n < 14; n++) q.fillRect(rnd() * 54 | 0, rnd() * 36 | 0, 2, 1);
    q.imageSmoothingEnabled = false; q.drawImage(pxCanvas(PX_RMB), 13, 4, 28, 28);   // ×2
    const u = cv.toDataURL(); pxURLCache.set('rmbart', u); return u;
  })();
}
