// 人物的圖（玩家、武器、怪、王；畫面規範「人物怎麼畫」）：跟地圖物件同一套：一格一格畫、每塊 5 階明暗（上面亮、下面暗、右邊暗一點）、塊跟塊之間 1 格暗線；外面那圈 1 格黑邊照舊由 spriteOf 描
//   只管圖：打得到的範圍、動作的時間在 config.js／chars.js／enemies.js，這裡不准改。眼睛只亮 2 格＋旁邊一點點光，不再是一顆燈
const cMix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), cPack = q => ((255 << 24) | (Math.round(q[2]) << 16) | (Math.round(q[1]) << 8) | Math.round(q[0])) >>> 0, C_D = [20, 13, 12], C_L = [243, 230, 204], CTONE = {};
// 一個顏色 → 5 階（最暗、暗、本色、亮、最亮）；fl 被打中閃白
const tone = (h, fl) => CTONE[h + (fl ? 1 : 0)] || (CTONE[h + (fl ? 1 : 0)] = fl ? ['#b8ab98', '#d8ccb8', '#f3e6cc', '#fff8ea', '#ffffff'].map(c => cPack(hexRGB(c))) : (q => [cMix(q, C_D, 0.72), cMix(q, C_D, 0.42), q, cMix(q, C_L, 0.2), cMix(q, C_L, 0.42)].map(cPack))(hexRGB(h)));
const cHexC = {}, cHex = h => cHexC[h] || (cHexC[h] = cPack(hexRGB(h))), cIdx = l => (l < 0.2 ? 0 : l < 0.46 ? 1 : l < 0.76 ? 2 : l < 0.94 ? 3 : 4);
// 表面的粗糙：先算好一張 128×128，畫的時候查（每點現算 noise2 慢好幾倍）
const C_NZ = new Float32Array(16384); for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) C_NZ[j * 128 + i] = noise2(i / 2.2 + 30, j / 2.2 + 90, 5) - 0.5;
const rough = (X, Y, o) => C_NZ[((Math.floor(Y) + o) & 127) * 128 + ((Math.floor(X) + o) & 127)];
// 畫布：座標是「格」，(0,0) 在腳底，往上是負的
class Pix {
  constructor(w, u, d) { this.w = w * 2; this.h = u + d; this.ox = w; this.oy = u; this.b = new Uint32Array(this.w * this.h); this.m = new Uint32Array(this.w * this.h); this.dx = 0; this.dy = 0; this.s = 1; }   // s：整隻放大幾倍（畫的時候座標除回去，格子大小不變）
  // f(X, Y) 回傳顏色（0＝沒有）；sep：蓋到別塊時在交界壓一條暗線
  shape(x0, y0, x1, y1, f, sep = 1) {
    const { w, h, ox, oy, b, m, dx, dy, s } = this, X0 = Math.max(1, Math.floor((x0 + dx) * s) + ox - 1), X1 = Math.min(w - 2, Math.ceil((x1 + dx) * s) + ox + 1), Y0 = Math.max(1, Math.floor((y0 + dy) * s) + oy - 1), Y1 = Math.min(h - 2, Math.ceil((y1 + dy) * s) + oy + 1); if (X1 < X0) return this;
    for (let j = Y0; j <= Y1; j++) for (let i = X0; i <= X1; i++) m[j * w + i] = f((i - ox + 0.5) / s - dx, (j - oy + 0.5) / s - dy);
    if (sep) for (let j = Y0; j <= Y1; j++) for (let i = X0; i <= X1; i++) { const q = j * w + i; if (!m[q] && b[q] && ((i > X0 && m[q - 1]) || (i < X1 && m[q + 1]) || (j > Y0 && m[q - w]) || (j < Y1 && m[q + w]))) { const c = b[q]; b[q] = ((255 << 24) | (((c >> 16 & 255) * 0.36) << 16) | (((c >> 8 & 255) * 0.36) << 8) | ((c & 255) * 0.36)) >>> 0; } }
    for (let j = Y0; j <= Y1; j++) for (let i = X0; i <= X1; i++) { const q = j * w + i; if (m[q]) b[q] = m[q]; }
    return this;
  }
  // 橢圓的一塊。o：n 表面多粗糙、tex(nx,ny,X,Y) 明暗加減、paint 直接給顏色、rot 轉、sep
  ell(cx, cy, rx, ry, C, o = {}) {
    const c = Math.cos(o.rot || 0), s = Math.sin(o.rot || 0), R = Math.max(rx, ry), n = o.n == null ? 0.14 : o.n;
    return this.shape(cx - R, cy - R, cx + R, cy + R, (X, Y) => { const a = X - cx, b = Y - cy, u = (a * c + b * s) / rx, v = (-a * s + b * c) / ry, d = u * u + v * v; if (d > 1) return 0; const gx = u * c - v * s, gy = u * s + v * c;
      const p = o.paint && o.paint(u, v, X, Y); if (p) return p; return C[cIdx(0.44 - 0.46 * gy - 0.12 * gx + 0.2 * Math.sqrt(1 - d) + rough(X, Y, 0) * n * 2 + ((o.tex && o.tex(u, v, X, Y)) || 0))]; }, o.sep == null ? 1 : o.sep);
  }
  // 多邊形的一塊（布、甲）：中間偏左亮、兩邊暗
  poly(P, C, o = {}) {
    const xs = P.map(p => p[0]), ys = P.map(p => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys), n = o.n == null ? 0.12 : o.n;
    return this.shape(Math.min(...xs), y0, Math.max(...xs), y1, (X, Y) => { const H = []; for (let i = 0; i < P.length; i++) { const [ax, ay] = P[i], [bx, by] = P[(i + 1) % P.length]; if ((ay > Y) !== (by > Y)) H.push(ax + (Y - ay) / (by - ay) * (bx - ax)); } H.sort((a, b) => a - b);
      for (let i = 0; i + 1 < H.length; i += 2) if (X >= H[i] && X <= H[i + 1]) { const u = (X - H[i]) / Math.max(1, H[i + 1] - H[i]) * 2 - 1, v = (Y - y0) / Math.max(1, y1 - y0), p = o.paint && o.paint(u, v, X, Y); if (p) return p; return C[cIdx(0.74 - 0.34 * Math.pow(Math.abs(u + 0.2), 1.5) - 0.16 * v + rough(X, Y, 50) * n * 2 + ((o.tex && o.tex(u, v, X, Y)) || 0))]; } return 0; }, o.sep == null ? 1 : o.sep);
  }
  // 一節一節的肢（腳、手、角）：[[x, y, 半寬]…]
  limb(P, C, o = {}) {
    const W0 = Math.max(...P.map(p => p[2])), xs = P.map(p => p[0]), ys = P.map(p => p[1]);
    return this.shape(Math.min(...xs) - W0, Math.min(...ys) - W0, Math.max(...xs) + W0, Math.max(...ys) + W0, (X, Y) => { let best = 9, l = 0; for (let i = 0; i + 1 < P.length; i++) { const [ax, ay, aw] = P[i], [bx, by, bw] = P[i + 1], ex = bx - ax, ey = by - ay, t = clamp(((X - ax) * ex + (Y - ay) * ey) / (ex * ex + ey * ey || 1), 0, 1), w = aw + (bw - aw) * t, qx = X - ax - ex * t, qy = Y - ay - ey * t, d = Math.sqrt(qx * qx + qy * qy) / Math.max(0.5, w); if (d < best) { best = d; l = 0.62 - 0.3 * qy / w - 0.22 * qx / w; } } return best > 1 ? 0 : C[cIdx(l + (o.l || 0))]; }, o.sep == null ? 1 : o.sep);
  }
  px(x, y, w, h, c) { const v = typeof c === 'string' ? cHex(c) : c; return this.shape(x, y, x + w - 1, y + h - 1, (X, Y) => (X > x && X < x + w && Y > y && Y < y + h ? v : 0), 0); }
  // 眼睛：n×n 格亮的＋旁邊暗一階
  eye(x, y, c, n = 2, off) { if (off) return this.px(x, y, n, n, '#4a3e36'); const q = hexRGB(c); this.px(x - 1, y, n + 2, n, cPack(cMix(q, C_D, 0.6))).px(x, y - 1, n, n + 2, cPack(cMix(q, C_D, 0.6))).px(x, y, n, n, c); return n > 1 ? this.px(x, y, 1, 1, cPack(cMix(q, [255, 255, 240], 0.65))) : this; }
  // 貼到 spriteOf 的畫布上
  to(g, flat) { const P = CFG.VIEW.worldPx, cv = newCv(this.w, this.h); cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(this.b.buffer), this.w, this.h), 0, 0); g.save(); g.scale(1 / P, 1 / P / (flat ? CFG.VIEW.tilt : 1)); g.imageSmoothingEnabled = false; g.drawImage(cv, -this.ox, -this.oy); g.restore(); }
}
const stripes = (v, n, w = 0.3, d = -0.3) => (mod(v * n, 1) < w ? d : 0);

// ================= 玩家：身體、頭、武器（造型和顏色照舊，加衣服的層次、靴子、皮帶、每個角色一兩樣小東西） =================
function heroBody(g, L, r, c, step, back, ck, char) {
  const q = new Pix(24, 44, 6), by = -6.5 - Math.abs(step) + Math.round(ck * 2), top = by - 15, body = tone(L.body), trim = tone(L.trim), who = L.weapon, leather = tone('#5a3c24'), gold = tone('#b8903c'), steel = tone(who === 'greatsword' ? '#5e5852' : '#8e8a86');
  for (const s of [-1, 1]) { const up = s * step > 0 ? 3 : 0, x = s * 4; q.limb([[x, by, 2.4], [x, -3 - up, 2.2]], trim); q.poly([[x - 2.6, -4 - up], [x + 2.4, -4 - up], [x + 3.6, -up], [x - 2.6, -up]], tone(who === 'shield' || who === 'greatsword' ? '#4c4744' : '#3c2a1c')); }
  const fold = (u, v, X) => (v > 0.35 && (Math.abs(X + 3.5) < 0.6 || Math.abs(X - 4.5) < 0.6) ? -0.26 : 0) + (v > 0.9 ? -0.2 : 0);
  if (!back && !L.t && ['dagger', 'greatsword'].includes(who)) q.poly([[-7, top + 2], [-4, top + 1], [-7, by + 3], [-11, by + 1]], tone(L.trim), { n: 0.2 });   // 披風後擺
  if (L.t && LOOK_UP[who]) LOOK_UP[who].cape(q, L, top, by, step, back, c);
  q.poly([[-6.5, top], [6.5, top], [9.2, by + 1], [-9.2, by + 1]], body, { tex: fold });
  if (who === 'dagger') { q.limb([[-5, top + 3, 1], [6, by - 4, 1]], leather); }
  if (who === 'greatsword') { q.poly([[-3.4, top + 3], [3.4, top + 3], [4.2, by + 3], [-4.2, by + 3]], tone('#7a302a'), { tex: (u, v) => (v > 0.88 ? -0.3 : 0) }); if (!back) q.px(-1, top + 6, 1, 6, '#c8a878').px(-3, top + 8, 5, 1, '#c8a878'); }
  if (who === 'shield') q.poly([[-5, top + 3], [5, top + 3], [6, by - 4], [-6, by - 4]], steel, { tex: (u, v) => stripes(v, 3, 0.34, -0.3) });
  if (who === 'flask') { q.limb([[-6, top + 2, 1], [3, by - 4, 1]], leather); }
  if (who === 'bow') q.limb([[6, top + 2, 1.1], [-7, by - 3, 1.1]], leather).poly([[-1.6, top + 9], [0.8, top + 9], [1.4, by + 1], [-1.6, by + 1]], tone('#4c3522'));
  if (who === 'scepter') for (const s of [-1, 1]) q.poly([[s * 3.4 - 1.2, top + 2], [s * 3.4 + 1.2, top + 2], [s * 4 + 1.4, by + 1], [s * 4 - 1.4, by + 1]], gold, { tex: (u, v) => (stripes(v, 4, 0.25, -0.35)) });
  if (who === 'shovel') q.poly([[-6.5, top + 9], [6.5, top + 9], [9, by + 1], [-9, by + 1]], tone('#4a4232'), { tex: fold });
  const yb = by - 4.5; if (who !== 'scepter') { q.px(-8, yb, 16, 2, '#33221a').px(-8, yb, 16, 1, '#5a3c24'); q.px(-1, yb - 0.5, 3, 3, '#a8843c').px(0, yb, 1, 1, '#33221a'); } else q.px(-8, yb, 16, 1, '#8a7038');
  if (who === 'flask') { q.px(-7, yb + 2, 2, 4, '#3e6a34').px(-7, yb + 2, 1, 2, '#8cc86a').px(-4, yb + 2, 2, 3, '#6a3e5a'); }
  if (who === 'shovel') { q.px(4, yb + 1, 4, 5, '#2a211a').px(5, yb + 2, 2, 3, '#ffbe5a').px(5, yb + 2, 1, 1, '#fff0c0'); }   // 腰上的小提燈
  if (who === 'dagger') q.px(5, yb + 1, 2, 5, '#2a1e18').px(5, yb, 2, 1, '#a8843c');
  if (['greatsword', 'shield'].includes(who)) for (const s of [-1, 1]) q.ell(s * 7.4, top + 3.6, 3.4, 3, steel, { n: 0.08 });
  else for (const s of [-1, 1]) q.ell(s * 7, top + 4.6, 2.4, 3.4, body, { n: 0.1 });
  // 玩家顏色：圍巾（3 階，尾巴垂在背後那邊）
  const sc = tone('#' + cMix(hexRGB(c), [30, 40, 60], 0.04).map(v => Math.round(v).toString(16).padStart(2, '0')).join('')); q.poly([[-8, top + 1], [-5, top + 1], [-6.5, top + 9], [-9.5, top + 8]], sc, { tex: () => 0.04 }); q.ell(0, top + 2, 8, 3.4, sc, { n: 0.05, tex: (u, v, X) => 0.2 + (mod(X + v * 2, 5) < 1 ? -0.3 : 0) });
  if (L.t && LOOK_UP[who]) LOOK_UP[who].body(q, L, top, by, step, back, c);
  if (L.nd && LOOK_UP[who]) LOOK_UP[who].dash(q, top, by, back);
  q.to(g);
}
function heroHead(g, L, r, step, back, ck) {
  const q = new Pix(24, 48, 6), by = -6.5 - Math.abs(step) + Math.round(ck * 2), y = by - 20.5 + Math.round(ck), hat = tone(L.hat), skin = tone(L.skin), dark = '#1c1512', H = L.head, w = L.weapon;
  if (H !== 'hood') { q.ell(0, y, 6.4, 6.2, skin, { n: 0.04, tex: (u, v) => (v < -0.1 && H !== 'helm' ? -0.3 : 0.12 + 0.34 * v) }); if (!back) { q.px(1, y - 1, 2, 3, dark).px(5, y - 1, 1, 3, dark).px(1, y - 1, 1, 1, '#f3e6cc'); if (w === 'bow') q.poly([[-3, y + 3], [6, y + 2.5], [4, y + 6.5], [-2, y + 6.5]], tone('#5a3e28'), { sep: 0 }); } else q.ell(-0.5, y - 1, 6, 5.4, tone(w === 'flask' ? '#5a4634' : w === 'scepter' ? '#8a7a5c' : '#46301f'), { sep: 0 }); }
  if (L.t && LOOK_UP[w]) LOOK_UP[w].under(q, L, y, back);
  if (H === 'hood') {
    q.poly([[-8, y + 5], [-8, y - 3], [-5.5, y - 8], [-1, y - 10.5], [4, y - 9], [7.5, y - 4], [8, y + 5], [4, y + 7], [-5, y + 7]], hat, { tex: (u, v, X, Y) => (Math.abs(X + 4.5 - v * 1.5) < 0.6 && v > 0.2 ? -0.25 : 0) + (v < 0.3 ? 0.12 : 0) });
    if (!back) { q.ell(2, y + 0.8, 5, 4.8, [dark, dark, dark, dark, dark].map(cHex), { sep: 0 }); q.shape(-4, y - 5, 8, y + 6, (X, Y) => { const d = ((X - 2) / 5.8) ** 2 + ((Y - y - 0.6) / 5.7) ** 2; return d < 1 && d > 0.76 && Y < y + 2 ? hat[Y < y - 2 ? 4 : 3] : 0; }, 0); q.px(1, y, 2, 2, '#e8dcc4').px(5, y, 2, 2, '#e8dcc4').px(2, y + 1, 1, 1, '#a89a84').px(6, y + 1, 1, 1, '#a89a84'); if (w === 'shovel') q.px(-1, y + 4, 7, 1, '#5a4634').px(0, y + 5, 5, 1, '#46301f'); }
  }
  if (H === 'helm') {
    q.ell(0, y - 0.5, 7.8, 8.2, hat, { n: 0.1, tex: (u, v) => (v > 0.62 ? -0.2 : 0) }); q.px(-1, y - 9, 2, 17, hat[1]).px(-1, y - 9, 1, 8, hat[3]);
    if (!back) { q.px(-1, y - 1, 9, 3, dark).px(-1, y - 2, 9, 1, hat[4]); q.px(3, y - 1, 1, 1, '#d8b070').px(6, y - 1, 1, 1, '#d8b070'); for (let i = 0; i < 3; i++) q.px(2 + i * 2, y + 4, 1, 2, dark); }
    q.px(-6, y + 1, 1, 1, hat[4]).px(-6, y + 5, 1, 1, hat[4]);
    if (w === 'greatsword' && !L.t) q.limb([[0, y - 9, 1.2], [-4, y - 11.5, 1.8], [-9, y - 9, 1.2], [-10, y - 5, 0.6]], tone('#7a2a26')); else if (!L.t || w !== 'greatsword') q.px(-1, y - 11, 2, 3, hat[3]).px(-1, y - 11, 1, 1, hat[4]);
  }
  if (H === 'hat') { q.poly([[-5.6, y - 3], [-3, y - 9.4], [2, y - 12.6], [6.5, y - 13.4], [4.5, y - 10.4], [5.8, y - 3]], hat, { tex: (u, v) => (Math.abs(v - 0.42) < 0.05 ? -0.3 : 0) }); q.px(-6, y - 6, 12, 2, '#6a4a2a').px(-6, y - 6, 12, 1, '#8a683c').px(1, y - 7, 3, 3, '#a8843c'); q.ell(0, y - 3, 11.4, 2.6, hat, { n: 0.08 }); }
  if (H === 'brim') { q.poly([[-6, y - 4], [-5.4, y - 10.5], [-1, y - 9.6], [5, y - 10.8], [6, y - 4]], hat, { tex: (u, v) => (v < 0.16 ? 0.12 : 0) }); q.px(-6, y - 6, 12, 2, '#2e1e14').px(-6, y - 6, 12, 1, '#46301f'); q.limb([[-6, y - 6, 1], [-9, y - 12, 0.6]], tone('#b8a888')); q.ell(0, y - 3.6, 12.6, 2.6, hat, { n: 0.1 }); }
  if (H === 'mitre') { q.poly([[-7.4, y - 2.4], [-7, y - 9], [0, y - 15.4], [7, y - 9], [7.4, y - 2.4]], hat, { tex: (u, v) => (Math.abs(u) > 0.8 ? -0.16 : 0) }); q.px(-7, y - 5, 14, 2, '#8a6a2c').px(-7, y - 5, 14, 1, '#d8ae4c'); q.px(0, y - 13, 1, 7, '#b8903c').px(-2, y - 11, 5, 1, '#b8903c'); }
  if (L.t && LOOK_UP[w]) LOOK_UP[w].head(q, L, y, back);
  q.to(g);
}
// ---------- 5 級、10 級換的外觀（L.t＝1、2；L.nd＝用新衝刺）：輪廓要不一樣，走路大小也認得出來；圍巾留玩家顏色、越高級面積越大 ----------
const LOOK_COL = {
  blade: [null, { body: '#40364e', trim: '#2a2140', hat: '#352b44' }, { body: '#2a2240', trim: '#17122a', hat: '#231b38' }],
  great: [null, { body: '#6a2a26', trim: '#4a1c1a', hat: '#6a6058' }, { body: '#33211f', trim: '#1c1110', hat: '#38343a' }],
};
const pTone = c => tone('#' + cMix(hexRGB(c), [30, 40, 60], 0.04).map(v => Math.round(v).toString(16).padStart(2, '0')).join(''));
const VIO = '#9a6cf0', VIO_HI = '#d8c0ff', GOLD_T = '#c8963a', GOLD_HI = '#f0cc7a';
const LOOK_UP = {
  dagger: {
    cape(q, L, top, by, step, back, c) {   // 5 級：到腳踝的長披風、紫邊；10 級：分三條的破披風，尾巴往後飄
      const w = step * 1.2, C = tone(L.t > 1 ? '#352a5c' : '#2e2446');
      if (L.t === 1) { q.poly([[-7, top + 1], [2, top + 1], [-3, by + 5], [-14 - w, by + 4]], C, { n: 0.16 }); q.limb([[-8, top + 4, 0.6], [-14 - w, by + 4, 0.6]], tone(VIO), { sep: 0 }).limb([[-14 - w, by + 4, 0.6], [-4, by + 5, 0.6]], tone(VIO), { sep: 0 }); }
      else { for (const [x, y, k] of [[-20 - w, by - 3, 1], [-17 - w * 0.5, by + 3, 0.8], [-11, by + 6, 0.6]]) q.poly([[-7, top], [2, top + 2], [x + 5 * k, y - 1], [x, y], [x + 1, y - 4]], C, { n: 0.18 }); q.limb([[-9, top + 5, 0.5], [-20 - w, by - 3, 0.5]], tone(VIO), { sep: 0 }).limb([[-8, top + 9, 0.5], [-17 - w * 0.5, by + 3, 0.5]], tone(VIO), { sep: 0 }); }
    },
    body(q, L, top, by, step, back, c) {
      if (L.t === 1) { if (!back) q.px(-6, by - 6, 1, 6, VIO).px(5, by - 6, 1, 6, VIO); return; }
      const sc = pTone(c); q.limb([[-6, top + 2, 2.6], [-12, top + 3 + step, 2.2], [-18, top + 1 - step, 1.4], [-22, top + 3 + step, 0.6]], sc);   // 長圍巾往後飄（玩家顏色）
      for (const d of [-1, 1]) q.poly([[d * 5, top + 2], [d * 12, top - 2], [d * 9.4, top + 6]], tone('#3a2f58'), { n: 0.06 });   // 尖的肩
      if (!back) { q.px(-3, top + 8, 1, 2, VIO_HI).px(-2, top + 10, 1, 1, VIO_HI).px(-1, top + 11, 1, 2, VIO).px(0, top + 13, 1, 1, VIO); }   // 胸口一道電紋
    },
    under(q, L, y, back) { if (L.t === 1) q.limb([[-3, y - 8, 3], [-10, y - 7, 2], [-14, y - 2, 0.8]], tone(L.hat)); else { q.poly([[-7, y + 1], [-18, y - 9], [-4, y - 8]], tone(L.hat)).poly([[-5, y - 7], [-10, y - 17], [6, y - 7]], tone(L.hat)); q.limb([[-8, y - 2, 0.5], [-17, y - 9, 0.5]], tone(VIO), { sep: 0 }); } },   // 5 級：帽尖往後垂；10 級：兩個帽尖往後掃
    head(q, L, y, back) {
      if (back) return; q.shape(-5, y - 6, 9, y + 7, (X, Y) => { const d = ((X - 2) / 6.1) ** 2 + ((Y - y - 0.6) / 6) ** 2; return d < 1.02 && d > 0.74 && Y < y + 4 ? cHex(Y < y - 2 ? VIO_HI : VIO) : 0; }, 0);
      if (L.t === 1) q.px(1, y, 2, 2, VIO_HI).px(5, y, 2, 2, VIO_HI);
      else { const B = tone('#d8ccb4'); q.poly([[-2, y - 3], [6.5, y - 3], [7, y + 1], [5, y + 4], [2.6, y + 6], [-1, y + 4]], B, { n: 0.05 }); q.px(0, y - 1, 3, 2, '#1a1026').px(4, y - 1, 3, 2, '#1a1026').px(1, y - 1, 2, 1, VIO).px(5, y - 1, 2, 1, VIO).px(3, y + 2, 1, 2, '#5a4c44'); }   // 骨面具
    },
    dash(q, top, by, back) { for (const [x, y, h] of [[-9, 0, 4], [-7, -2, 5], [6, 0, 4], [8, 1, 3], [-2, 2, 3]]) q.px(x, y - h, 2, h, '#4a3478').px(x, y - h, 1, 1, VIO); },   // 新衝刺：腳邊一圈影子的火
  },
  greatsword: {
    cape(q, L, top, by, step, back, c) {
      const w = step * 1.2; if (L.t === 1) { q.poly([[-8, top + 1], [3, top + 1], [-2, by + 5], [-15 - w, by + 4]], tone('#7a2622'), { n: 0.14 }); q.limb([[-15 - w, by + 4, 0.8], [-3, by + 5, 0.8]], tone(GOLD_T), { sep: 0 }); return; }
      const sc = pTone(c), C = tone('#2a1a1a'); for (const [x, y] of [[-21 - w, by + 1], [-16 - w, by + 5], [-10, by + 6]]) q.poly([[-9, top], [3, top + 1], [x + 7, y - 1], [x, y], [x + 1, y - 6]], C, { n: 0.16 }); q.limb([[-9, top + 2, 0.9], [-21 - w, by + 1, 0.9]], sc, { sep: 0 });
    },
    body(q, L, top, by, step, back, c) {
      const S = tone(L.t > 1 ? '#47424a' : '#8e8478'), T = tone(L.t > 1 ? '#b8ac98' : GOLD_T), z = L.t > 1 ? 1 : 0;
      if (L.t > 1) { const sc = pTone(c); q.poly([[-3.6, top + 6], [3.6, top + 6], [4.6, by + 4], [0, by + 6], [-4.6, by + 4]], sc, { tex: (u, v) => (v > 0.9 ? -0.3 : 0) }); if (!back) q.px(-1, top + 9, 2, 5, '#f3e6cc').px(-2, top + 10, 4, 1, '#f3e6cc'); }   // 前襟換成玩家顏色
      else if (!back) q.px(-4, by - 1, 8, 1, GOLD_T).px(-1, top + 6, 1, 6, GOLD_HI).px(-3, top + 8, 5, 1, GOLD_HI);
      for (const d of [-1, 1]) { q.ell(d * (8.6 + z), top + 3, 4.6 + z * 0.8, 4 + z * 0.4, S, { n: 0.07 }); q.limb([[d * (5 + z), top + 6, 0.7], [d * (12.6 + z * 1.6), top + 5, 0.7]], T, { sep: 0 }); if (z) q.poly([[d * 7, top], [d * 13, top - 7], [d * 13, top + 1]], T, { n: 0.04 }); }   // 大肩甲；10 級長骨刺
      const sk = pTone(c); q.ell(0, top + 2.4, 7.6 + z * 0.6, 3.8, sk, { n: 0.05, tex: (u, v, X) => 0.2 + (mod(X + v * 2, 5) < 1 ? -0.3 : 0) }); if (!z) q.poly([[-8, top + 3], [-4.6, top + 3], [-6, by + 1], [-10, by]], sk, { tex: () => 0.04 });   // 圍巾蓋在肩甲上面：隊友的顏色不能變少
    },
    under(q, L, y, back) {
      if (L.t === 1) { q.limb([[2, y - 9, 1.6], [-2, y - 14, 3], [-9, y - 13, 3], [-14, y - 6, 2], [-14, y + 1, 1]], tone('#b03a2e')); }   // 大盔纓
      else { for (const [a, d] of [[-1, 1], [1, 1]]) q.limb([[a * 6, y - 5, 2.4], [a * 11.5, y - 8, 2], [a * 13, y - 13, 1.5], [a * 10.5, y - 18, 0.6]], tone('#c8bca4')); }   // 兩支骨角
    },
    head(q, L, y, back) {
      if (L.t === 1) { q.px(-2, y - 9, 1, 8, GOLD_HI).px(-1, y - 9, 1, 8, GOLD_T); if (!back) q.px(-3, y - 3, 11, 1, GOLD_T).px(-3, y - 3, 11, 1, GOLD_HI); return; }
      if (!back) { q.px(-1, y - 1, 9, 3, '#120c0e').px(2, y - 1, 2, 2, '#ff9a4a').px(6, y - 1, 2, 2, '#ff9a4a').px(2, y - 1, 1, 1, '#ffe0a0').px(6, y - 1, 1, 1, '#ffe0a0'); q.px(-3, y - 4, 11, 2, '#b8ac98').px(-3, y - 4, 11, 1, '#e4d8c0'); for (let i = 0; i < 4; i++) q.px(1 + i * 2, y + 4, 1, 3, '#c8bca4'); }
      q.px(-1, y - 11, 2, 7, '#b8ac98').px(-1, y - 11, 1, 7, '#e4d8c0');
    },
    dash(q, top, by, back) { const S = tone('#a8a29a'); q.ell(9.5, top + 4, 5.4, 5, S, { n: 0.05 }); for (const [x, y, u, v] of [[12, top - 1, 17, top - 5], [14, top + 3, 21, top + 2], [12, top + 8, 18, top + 10]]) q.poly([[x - 1, y - 2], [x - 1, y + 2], [u, v]], tone('#e4d8c0'), { n: 0.02 }); },   // 新衝刺：前面那邊的肩甲長尖刺
  },
};
// 武器也跟著換：10 級的刀；用新特色時刀上帶電／大劍的裂縫透火光（fr 第幾格）
const LOOK_WPN = {
  dagger(q, p, L, fr) { if (L.t > 1) { const s = tone('#cfc4e8'); q.shape(5, -8, 24 + p, 4, (X, Y) => { const u = (X - 5) / (18 + p), m = -u * u * 5, w = 2.8 * Math.sqrt(Math.max(0, 1 - u * u)); return Math.abs(Y - m) < w ? s[Y < m - 0.6 ? 4 : Y < m + 0.6 ? 3 : 1] : 0; }).px(4, -5, 2, 9, '#6a4ab0').px(4, -5, 1, 9, VIO); }
    if (L.nt) for (const [x, y] of [[[8, -5], [10, -7], [12, -5], [14, -7], [16, -6], [18, -8]], [[9, 3], [11, 5], [13, 3], [15, 5], [17, 3], [20, 4]], [[12, -6], [14, -4], [16, -7], [19, -4], [21, -6], [23, -3]]][fr]) q.px(x, y, 2, 1, '#f3e6ff').px(x + 1, y + 1, 1, 1, '#b48cff'); },
  greatsword(q, p, L, fr) { const E = Math.min(42 + p, 44); if (L.t > 1) { const s = tone('#5a545c'), b = tone('#d8ccb4'); q.shape(8, -6, E, 5, (X, Y) => { const w = X > E - 6 ? (E - X) * 0.75 : 4.6 + (mod(X, 9) < 2 ? -1 : 0); if (X < 8 || Math.abs(Y) > w) return 0; return Math.abs(Y) > w - 1.4 ? b[Y < 0 ? 4 : 2] : s[Y < 0 ? 3 : 1]; }).poly([[4, -9], [8, -7], [8, 7], [4, 9]], b, { n: 0.04 }); }
    if (L.nt) { const H = ['#ff8a3d', '#ffd08a', '#ff8a3d'][fr]; for (const [x, y, w] of [[11, 0, 5], [15, -1, 4], [18, 0, 5], [22, 1, 5], [26, 0, 4], [29, -1, 5], [33, 0, 4]]) q.px(x, y, w, 1, H); q.px(20, -3, 1, 3, H).px(27, 1, 1, 3, H).px(15 + fr * 6, 0, 2, 1, '#fff0c0'); } },
};
// 武器：原點在手上，往 +x；多一隻戴手套的手
const glove = (q, c = '#4a3324') => q.ell(0, 0, 2.6, 2.4, tone(c), { n: 0.05 });
const wp = (f, up) => (g, r, c, push, a, pull, up2) => { const q = new Pix(56, 56, 56), P = Math.round(push * CFG.VIEW.worldPx); f(q, P, a, pull || 0, c); if (up2) { up2(q, P, a, pull || 0, c); if (up2.glove !== 0) glove(q, up2.glove); } q.to(g); };
const WEAPON_ART = {};   // idle 待機時往下垂多少（弧度，朝右時）；upright 不跟著轉；charge 蓄力的姿勢（weaponPose）
WEAPON_ART.dagger = { idle: 0.9, draw: wp((q, p) => { const s = tone('#b8b4ae'); q.px(-4, -1, 8, 2, '#33221a').px(-4, -1, 8, 1, '#5a3c24').px(-5, -1, 1, 2, '#a8843c'); q.shape(5, -3, 19 + p, 2, (X, Y) => { const w = X > 14 + p ? (18.5 + p - X) * 0.55 : 2.2; return X > 5 && Y > -w && Y < w * 0.75 ? s[Y < -1 ? 4 : Y < 0 ? 3 : 1] : 0; }); q.px(4, -4, 2, 7, '#8a6a2c').px(4, -4, 1, 7, '#c8a04a'); glove(q); }) };
WEAPON_ART.greatsword = { idle: 1.0, draw: wp((q, p) => { const s = tone('#a49e96'), L = Math.min(42 + p, 44); q.px(-6, -1, 12, 2, '#33221a'); for (let i = -5; i < 5; i += 2) q.px(i, -1, 1, 2, '#6a482c'); q.ell(-7, 0, 2, 2, tone('#8a7040')); q.shape(8, -5, L, 4, (X, Y) => { const w = X > L - 5 ? (L - X) * 0.75 : 3.6; if (X < 8 || Math.abs(Y) > w) return 0; if (Math.abs(Y) < 1 && X < L - 8) return s[Y < 0 ? 1 : 2]; const nick = hash2(Math.floor(X / 3), 4, 2) > 0.8 && Math.abs(Y) > w - 1; return nick ? 0 : s[Y < 1 - w ? 4 : Y < 0 ? 3 : Y > w - 1 ? 1 : 2]; }); q.poly([[5, -7.5], [8, -7], [8, 7], [5, 7.5]], tone('#7a6a48'), { tex: (u, v) => (v < 0.15 ? 0.2 : 0) }); glove(q, '#4c4744'); }) };
WEAPON_ART.shield = { idle: 0.3, upright: 1, charge: 'brace', draw: wp((q, p, a, pull, c) => { const d = 6.4 + p, x = Math.round(Math.cos(a) * d), y = Math.round(Math.sin(a) * d * 0.7 + 2.6), S = tone('#7e7a76'), R = tone('#a8a29a'), k = tone('#' + cMix(hexRGB(c), [40, 40, 50], 0.3).map(v => Math.round(v).toString(16).padStart(2, '0')).join('')), half = Y => { const v = Y - y; return v < -10 || v > 12 ? -1 : v < 2 ? 8 : 8 * Math.sqrt(Math.max(0, 1 - ((v - 2) / 10.4) ** 2)); };
  q.shape(x - 9, y - 11, x + 9, y + 13, (X, Y) => { const h = half(Y), e = Math.abs(X - x); if (h < 0 || e > h) return 0; const rim = e > h - 1.6 || Y - y < -8.4 || half(Y + 1.6) < e; if (rim) return R[X < x ? (Y < y ? 4 : 3) : Y < y ? 3 : 1]; if ((e < 1.5 && Y > y - 7 && Y < y + 8) || (Math.abs(Y - y + 2) < 1.5 && e < 5)) return k[X < x ? 3 : 2]; return S[cIdx(0.66 - 0.2 * (X - x) / 8 - 0.02 * (Y - y) + (noise2(X / 2 + 9, Y / 2 + 9, 4) - 0.5) * 0.4)]; }); for (const [u, v] of [[-6, -7], [5, -7], [-5, 4], [4, 4]]) q.px(x + u, y + v, 1, 1, R[4]); }) };
WEAPON_ART.flask = { idle: 0.6, draw: wp((q, p) => { const x = 9 + p, gl = tone('#3e5a40'), li = tone('#5fae3c'); q.px(x - 1, -8, 3, 4, '#4a6a4c').px(x - 1, -8, 1, 3, '#8aa88a').px(x - 2, -10, 5, 2, '#6a4a2c').px(x - 2, -10, 5, 1, '#8a683c'); q.ell(x, 0, 5, 5, gl, { n: 0, paint: (u, v, X, Y) => (v > -0.15 && u * u + v * v < 0.68 ? li[v < 0.05 ? 4 : hash2(Math.floor(X), Math.floor(Y), 3) > 0.86 ? 4 : v > 0.4 ? 1 : 2] : 0) }); q.px(x - 3, -3, 1, 3, '#d8e8d0').px(x - 2, -4, 1, 1, '#d8e8d0'); q.limb([[0, 0, 1.6], [x - 4, -1, 1.4]], tone('#e4cdb0')); }) };
WEAPON_ART.bow = { idle: 0.25, charge: 'aim', draw: wp((q, p, a, pull) => { const x = 5 - p * 0.4, sx = x - 2.5 - p - pull * 11.5, cx = x - 4, W1 = tone('#7a5230'); for (const s of [-1, 1]) { const P = []; for (let i = 0; i <= 6; i++) { const t = i / 6 * 1.1; P.push([cx + Math.cos(t) * 15, s * Math.sin(t) * 15, 1.9 - i * 0.17]); } q.limb(P, W1); const ex = cx + Math.cos(1.1) * 15, ey = s * Math.sin(1.1) * 15; q.shape(Math.min(sx, ex) - 1, Math.min(0, ey), Math.max(sx, ex) + 1, Math.max(0, ey), (X, Y) => { const t = Y / ey; return t >= 0 && t <= 1 && Math.abs(X - (sx + (ex - sx) * t)) < 0.6 ? cHex('#a89a80') : 0; }, 0); q.px(ex - 1, ey - 1, 2, 2, '#c8b890'); } q.px(cx + 13, -3, 3, 6, '#46301f').px(cx + 13, -3, 1, 6, '#8a683c'); if (p < 3) { q.px(sx, -1, 17, 1, '#b8a47c').px(sx + 17, -2, 2, 3, '#a8a49e').px(sx + 19, -1, 1, 1, '#d8d4cc').px(sx, -2, 3, 1, '#8a3a34').px(sx, 0, 3, 1, '#8a3a34'); } glove(q); }) };
WEAPON_ART.shovel = { idle: 0.8, draw: wp((q, p) => { const x = Math.min(33, 22 + p), w = tone('#6a4a2c'), s = tone('#8e8a82'); q.limb([[-5, 0, 1.2], [x, 0, 1.2]], w).px(-7, -3, 2, 6, '#8a683c'); for (let i = 2; i < x - 3; i += 6) q.px(i, 0, 2, 1, w[1]); q.shape(x - 1, -7, x + 14, 6, (X, Y) => { const u = X - x, h = u < 0 ? 0 : u < 8 ? 5.4 - u * 0.12 : 4.5 * Math.sqrt(Math.max(0, 1 - ((u - 8) / 5.5) ** 2)); if (Math.abs(Y) > h) return 0; return s[Math.abs(Y) < 0.9 && u < 7 ? 1 : u > 9 ? 4 : Y < -2.4 ? 4 : Y < 1.5 ? 3 - (noise2(X / 2, Y / 2 + 20, 3) > 0.62 ? 1 : 0) : 1]; }); q.px(x + 7, 2, 3, 2, '#5a4430').px(x + 2, -4, 2, 1, '#5a4430'); glove(q); }) };
WEAPON_ART.scepter = { idle: 0.7, draw: wp((q, p) => { const x = 25 + p, w = tone('#6e5230'), o = tone('#c89a3c'); q.limb([[-5, 0, 1.2], [x, 0, 1.2]], w); for (const i of [6, 13, 20]) q.px(i, -1, 2, 2, '#c8a04a'); q.ell(x + 1, 0, 4.6, 4.6, o, { n: 0.05, paint: (u, v) => (Math.abs(u) < 0.14 || Math.abs(v) < 0.14 ? o[1] : 0) }); q.px(x, -1, 3, 3, '#ffe8a8').px(x + 1, -7, 1, 3, '#d8ae4c').px(x + 1, 5, 1, 2, '#a8843c').px(x + 5, 0, 3, 1, '#d8ae4c'); glove(q, '#8a7a5c'); }) };

// ================= 怪 =================
//   每隻：f(q, C, k, L) 畫、回傳眼睛在哪（格）；C(顏色) 會自己處理閃白
const skull = (q, C, x, y, s, k, eye, L) => {   // 骷髏頭：s 半寬
  const b = C(L.body); q.ell(x, y, s, s * 0.94, b, { n: 0.12, tex: (u, v) => (v > 0.5 ? -0.12 : 0.04) }); q.poly([[x - s * 0.35, y + s * 0.6], [x + s * 0.95, y + s * 0.6], [x + s * 0.8, y + s * 1.35], [x - s * 0.2, y + s * 1.35]], b, { n: 0.05 }); const d = k.fl ? '#a89a88' : '#1e1612', w = Math.max(2, Math.round(s * 0.46));
  q.px(Math.round(x + s * 0.2), Math.round(y - s * 0.12), w, w, d).px(Math.round(x - s * 0.5), Math.round(y - s * 0.12), w - (s < 4.5 ? 1 : 0), w, d).px(Math.round(x + s * 0.12), Math.round(y + s * 0.52), 1, 1, d); for (let i = 0; i < 3; i++) q.px(Math.round(x - s * 0.1 + i * 2), Math.round(y + s * 0.95), 1, 1, d);
  return [Math.round(x + s * 0.2) + (w > 2 ? 1 : 0), Math.round(y - s * 0.12) + (w > 2 ? 1 : 0)];
};
// 出招的動作（畫面規範「其他怪的出招動作」）：站著走路不變。brace 蓄力（身體往後縮、頭壓低、後腳刨地）、dash 衝（壓低、腳往後掃）；coil 壓低、launch 蹬、air 空中縮腳、dive 前腳往下伸、land 砸地
const SPIKE_ROT = n => Math.floor(n) % 8;   // 刺球轉到第幾格：瞄的時候原地越轉越快，滾的時候一直轉
const pantAct = e => ((e.st === 'rec' || e.st === 'pant') && panting(e) >= 0 ? 'pant' + pantF(e.t) : '');   // 喘：pant0 頭垂到最低、pant1 身體起來一點
const MOB_ACT = {
  charger: e => (e.st === 'wind' ? 'brace' : e.st === 'act' ? 'dash' : pantAct(e)),
  horn: e => (e.st === 'wind' ? (e.sham ? 'feint' : 'brace') : e.st === 'fake' ? 'feint' : e.st === 'act' ? 'dash' : pantAct(e)),
  butcher: pantAct, lich: pantAct, brood: pantAct,
  // 骨鈴祭司 lift 舉起來、toll 鈴左右甩；刺甲蟲 claw 舉鐮刀腳、swipe 揮下去、tuck 縮、spin0～7 刺球轉到哪、poke 刺球被打（刺伸長）、burst 炸開、open 翻肚子
  bell: (e, T) => (e.st === 'wind' ? (e.t < 0.12 ? 'lift0' : 'lift') : HardFx.tolled(e) < 0.48 ? 'toll' + Math.floor(HardFx.tolled(e) / 0.08) : ''),
  spike: (e, T) => (e.st === 'claw' ? (e.t < 0.1 ? 'claw0' : e.t > T.clawWind - 0.08 ? 'claw2' : 'claw') : e.st === 'swipe' ? (e.t < 0.05 ? 'swipe0' : 'swipe') : e.st === 'wind' ? (e.t < 0.1 ? 'tuck0' : 'tuck')
    : e.st === 'act' ? (HardFx.poked(e) ? 'poke' : 'spin' + SPIKE_ROT(e.t * e.t * 10)) : e.st === 'roll' ? (HardFx.poked(e) ? 'poke' : 'spin' + SPIKE_ROT(e.t * 22)) : e.st === 'rec' ? (e.t < 0.1 ? 'burst' : 'open' + pantF(e.t)) : ''),
  slug: () => '',   // 沒有出招動作，只是身體長，要寬的框（monFrame）
  leaper: (e, T) => (e.st === 'wind' ? (e.t > 0.12 ? 'coil' : '') : e.st === 'act' ? (e.t < 0.09 ? 'launch' : e.t < T.air * 0.62 ? 'air' : 'dive') : e.st === 'rec' && e.t < 0.2 ? 'land' : pantAct(e)),
};
// 甲蟲的腳：sw 腳尖往後掃幾格、up 離地幾格、cy 身體往下幾格
const bugLegs = (q, C, col, xs, y, len, k, back, P = {}) => xs.forEach((x, i) => { const s = Math.round(k.walk * (i % 2 ? 2 : -2)), o = (i - (xs.length - 1) / 2) * len * 0.35, h = back ? -1 : 0, sw = P.sw || 0, up = (P.up || 0) * (i % 2 ? 1 : 0.3), cy = P.cy || 0, dg = P.dig && !i ? P.dig : 0; q.limb([[x + (P.cx || 0), y + cy, 1.4], [x + o + s * 0.5 + (o < 0 ? -1.5 : 1.5) - sw * 0.4, y + h - len * 0.18 + cy * 0.5, 1.3], [x + o * 1.5 + s - sw - dg, h - up, 0.7]], C(col), { l: back ? -0.25 : 0 }); });
// 身體怎麼擺：cx、cy 整個身體，hx、hy 頭和角再多移的
//   feint 假衝：頭抬著往後仰、不刨地
//   pant 喘：身體趴低一起一伏、頭和角垂到地上
// 巨角甲蟲的新招：gore 低頭、toss 往上頂、rear 抬前腳、stamp 跺下去、howl 換兇時吼
const HORN_POSE = { gore: { cx: -3, cy: 2, hx: -1, hy: 5, sw: -2 }, toss: { cx: 4, cy: -1, hx: 4, hy: -7, sw: 4 }, rear: { cx: -5, cy: -5, hx: -2, hy: -7, sw: 0 }, stamp: { cx: 2, cy: 4, hx: 2, hy: 4, sw: 0 }, howl: { cx: -2, cy: -2, hx: 1, hy: -6, sw: 0 } };
const HORN_TIP = { gore: [[20, -10, 3], [28, -5, 2.6], [36, -5, 2], [42, -9, 0.7]], toss: [[19, -13, 3], [25, -21, 2.6], [25, -30, 2], [20, -38, 0.7]], stamp: [[20, -12, 3], [28, -12, 2.6], [34, -15, 2], [36, -22, 0.7]] };
const BUG_POSE = (k, z) => k.act === 'pant0' ? { cx: 0, cy: 2.6 * z, hx: 1 * z, hy: 2.4 * z } : k.act === 'pant1' ? { cx: 0, cy: 0.6 * z, hx: 1 * z, hy: 3 * z } : k.act === 'feint' ? { cx: -1.5 * z, cy: -0.5 * z, hx: -1.5 * z, hy: -1.5 * z } : k.act === 'brace' ? { cx: -2 * z, cy: 1.6 * z, hx: -0.5 * z, hy: 2 * z, sw: -1.5 * z, dig: (Math.floor(k.t * 8) % 2 ? 4 : -1) * z } : k.act === 'dash' ? { cx: 2 * z, cy: 1.4 * z, hx: 1.5 * z, hy: 2 * z, sw: (Math.floor(k.t * 8) % 2 ? 8 : 4) * z, up: 2 * z } : { cx: 0, cy: 0, hx: 0, hy: 0 };
// 一塊形狀轉 a 弧度、移到 (x, y)（鈴）
const rotP = (P, x, y, a) => P.map(([u, v, w]) => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a), w]);
// 精英新招：e.st → 姿勢（elite_fx.js 的特效配的）；表裡沒有的照原本。姿勢後面加「!」＝換兇的樣子（drawEnemy 看 e.rage 加的）
const ELITE_POSE = {
  butcher: { sweep: 'raise', stuck: 'haul', pull: 'haul', chain: 'whirl', roar: 'howl' },
  lich: { volley: 'cast', flame: 'cast', roar: 'howl' },
  brood: { spray: 'puff', toss: 'lob', scream: 'howl', roar: 'howl' },
  horn: { again: 'brace', gore: 'gore', stomp: 'rear', roar: 'howl' },
};
for (const k in ELITE_POSE) { const f = MOB_ACT[k]; MOB_ACT[k] = (e, T) => EliteFx.pose(e) || ELITE_POSE[k][e.st] || f(e, T); }   // 剛打出來那一下（EliteFx.pose）先
const isPant = k => k.act === 'pant0' || k.act === 'pant1';
// 換兇的裂痕：中間最亮、一明一暗（跟蟲母第三段卵袋裂開同一套火色）
// 屠夫的新招：r 右手（菜刀手）、k 菜刀、g 刀柄、l 左手（鉤子手）、free 鉤子不在手上、x／y 上半身移幾格、leg 腳移幾格
const BUTCH_POSE = {
  cut: { x: 3, leg: -2, r: [[14, -33, 5.4], [25, -28, 4.6], [33, -25, 3.6]], g: [[32, -25, 1.4], [36, -25, 1.4]], k: [[35, -31], [46, -31], [46, -18], [35, -21]], edge: (X, Y) => Y > -21 },
  whirl: { free: 1, l: [[-13, -36, 5], [-15, -50, 4], [-7, -60, 3.2]] },
  whirl2: { free: 1, x: 2, l: [[-13, -36, 5], [2, -44, 4], [15, -46, 3.2]] },
  haul: { free: 1, x: 7, leg: -5, y: 2, l: [[-11, -35, 5], [6, -32, 4], [23, -31, 3.2]] },
  slam: { x: 5, y: 7, leg: 0, l: [[-13, -34, 5], [-21, -24, 4], [-20, -14, 3.4]], r: [[14, -33, 5.4], [24, -26, 4.6], [28, -17, 3.6]], g: [[28, -17, 1.4], [30, -14, 1.4]], k: [[24, -15], [38, -15], [38, -6], [24, -6]], edge: (X, Y) => Y > -8, free: 1 },
  howl: { y: -2, mouth: 1, l: [[-13, -36, 5], [-26, -40, 4], [-31, -52, 3.4]], r: [[14, -36, 5.4], [26, -40, 4.6], [30, -51, 3.6]], g: [[30, -52, 1.4], [31, -57, 1.4]], k: [[27, -74], [38, -73], [37, -57], [27, -57]], edge: X => X > 36 },
};
const RIP_C = ['#2a0c10', '#d8502a', '#ff9a4a', '#ffe0a0'], ripAt = (d, w, t) => d > w * 1.9 ? 0 : cHex(RIP_C[d > w ? 0 : d > w * 0.5 ? 1 : mod(t, 1) > 0.5 ? 3 : 2]);
const hornRip = (u, v, t) => { let d = 9; for (const [a, b, m] of [[-0.5, 0.5, 0], [0.05, -0.35, 1.7], [0.52, 0.4, 3]]) d = Math.min(d, Math.abs(u - a - b * 0.5 * v - 0.09 * Math.sin(v * 9 + m))); return v < -0.78 || v > 0.55 ? 0 : ripAt(d, 0.05 * (1 - v * v), t); };
const PIX_MON = {
  mite(q, C, k) {   // 屍蟲：一節一節的白蛆，前三對小腳，頭是硬殼
    const b = C('#cbbd9e'), wv = i => Math.sin(k.t * 14 - i * 1.1) * 1.3; for (let i = 0; i < 3; i++) q.px(1 + i * 4, -2, 1, 2, k.fl ? '#d8ccb8' : '#6a4e38');
    for (let i = 5; i >= 0; i--) { const s = 1 - Math.max(0, i - 2) * 0.12; q.ell(6 - i * 4.7, -5.2 * s + Math.min(0, wv(i)), 4.4 * s, 5 * s, b, { n: 0.1, tex: (u, v) => (v > 0.45 ? -0.12 : 0) + (u > 0.55 ? -0.18 : 0) }); if (i % 2) q.px(6 - i * 4.7, -3, 1, 1, k.fl ? '#d8ccb8' : '#8a5a4a'); }
    q.ell(10.5, -5.4, 4, 4, C('#6a4a34')); q.px(13, -3, 2, 1, '#d8c4a0').px(13, -5 + (k.wind ? -1 : 0), 2, 1, '#d8c4a0'); return [11, -7, 2];
  },
  charger(q, C, k) {   // 屍甲蟲：硬殼有縫和斑、側面一排邊、往上的角
    const P = BUG_POSE(k, 1); bugLegs(q, C, '#4a3424', [-9, -1, 7], -6, 9, k, 1, P); bugLegs(q, C, '#6a4a30', [-7, 1, 8], -5, 9, k, 0, P); q.dx = P.cx; q.dy = P.cy;
    q.ell(-1, -4.4, 12.6, 3, C('#5a4636')); q.ell(-2, -8.6, 13.6, 7.2, C('#7a5030'), { n: 0.12, tex: (u, v) => (Math.abs(v + 0.18 - u * u * 0.3) < 0.09 ? -0.36 : 0) + (v < -0.2 && Math.abs(u + 0.15) < 0.4 && v > -0.62 ? 0.16 : 0) + (v > 0 && stripes(u, 4.2, 0.18, -0.25)) }); q.dx += P.hx; q.dy += P.hy * 0.5; q.ell(8, -8, 4.6, 5.2, C('#5c3c26'));
    q.dy = P.cy + P.hy * 0.8; q.ell(12.4, -6, 4.2, 4, C('#46342a')); q.limb(isPant(k) ? [[13.5, -6, 1.8], [18.5, -4.5, 1.4], [23.5, -5, 0.6]] : k.act ? [[13.5, -7, 1.8], [19, -8, 1.4], [24, -10.5, 0.6]] : [[13.5, -8, 1.8], [18, -11, 1.4], [20.5, -16, 0.6]], C('#c8b48e')); q.limb([[15.5, -4, 0.9], [18.5, -3, 0.6]], C('#c8b48e')); return [14, -7, 2];   // 角壓平，對著要撞的方向
  },
  bones(q, C, k, L) { return skel(q, C, k, L, 1.16); },
  shield(q, C, k, L) { return skel(q, C, k, L, 1.66); },
  spitter(q, C, k) {   // 吐酸蟲：立起來的幼蟲，肚子一節一節，背上一包酸
    const b = C('#76824a'), p = k.wind ? 1.18 + 0.08 * Math.sin(k.t * 30) : 1, ac = C('#8fb23a'); for (let i = 0; i < 4; i++) q.px(-12 + i * 5, -2, 2, 2, k.fl ? '#d8ccb8' : '#3e4626');
    for (let i = 3; i >= 0; i--) q.ell(-15 + (3 - i) * 5.4, -6 - (3 - i) * 0.7, 5.6 - i * 0.5, 5.6 - i * 0.5, b, { tex: (u, v) => (v > 0.35 ? 0.14 : 0) + (u > 0.6 ? -0.2 : 0) });
    q.ell(-7.5, -15, 6.2 * p, 5.8 * p, ac, { n: 0.05, paint: (u, v, X, Y) => (k.fl ? 0 : hash2(Math.floor(X / 2), Math.floor(Y / 2 - k.t * 3), 7) > 0.87 && v > -0.3 ? cHex('#d8ec8a') : 0) }); q.px(-11, -18, 2, 1, '#eef8c0').px(-12, -17, 1, 2, '#eef8c0');
    q.ell(0, -11, 5.8, 6, b, { tex: (u, v) => (stripes(v + 1, 2, 0.24, -0.24)) }); q.ell(3, -15.5, 5, 4.6, b); q.ell(6, -19.4, 6, 5.4, C('#4c5630'), { tex: (u, v) => (v < -0.4 ? 0.12 : 0) }); q.limb([[10, -18, 2.2], [13.5, -17, 2]], C('#5e4a34')); q.px(13, -18, 2, 3, k.wind ? '#d8ec8a' : '#1e1612'); q.px(3, -26, 1, 3, k.fl ? '#ffffff' : '#4c5630').px(7, -26, 1, 3, k.fl ? '#ffffff' : '#4c5630'); return [7, -21, 2];
  },
  bomber(q, C, k) {   // 爆屍：泡脹的屍體，破褲子，皮上裂口透出綠光，快炸時整隻閃
    const on = k.wind && Math.sin(k.t * 40) > 0, p = k.wind ? 1.14 : 1, sk = tone('#7c8468', k.fl || on), pus = k.wind ? '#ff9a4a' : '#8fb23a', s = Math.round(k.walk * 2); for (const [x, d] of [[-5, -s], [5, s]]) q.limb([[x, -9, 3.2], [x + d * 0.5, -4, 2.8]], C('#3e3a30')).poly([[x + d - 2.6, -4], [x + d + 2.6, -4], [x + d + 3.6, 0], [x + d - 2.6, 0]], C('#5c6048'));
    q.limb([[-10 * p, -20, 2.6], [-13.5 * p, -13, 2.2], [-12 * p, -8, 1.8]], sk, { l: -0.15 });
    q.ell(0, -16, 12.4 * p, 11.4 * p, sk, { n: 0.2, tex: (u, v) => (v > 0.55 ? -0.1 : 0) }); q.poly([[-9 * p, -9.5], [9 * p, -9.5], [7, -5], [-7, -5]], C('#4a4436'), { tex: (u, v, X) => (mod(X, 5) < 1 ? -0.3 : 0) });
    for (const [x, y, r] of [[4, -19, 3.2], [-5, -14.5, 2.5], [1, -12.5, 1.8]]) { q.ell(x * p, y, r * p, r * p * 0.9, C(pus), { n: 0 }); q.px(x * p - 1, y - 1, 1, 1, '#f0f4c0'); } q.px(-7, -23, 5, 1, '#3e4432').px(-6, -24, 1, 3, '#3e4432').px(-4, -24, 1, 3, '#3e4432');
    q.limb([[9.5 * p, -20, 2.6], [13 * p, -15, 2.2], [15 * p, -11 + s * 0.5, 1.8]], sk); q.ell(2, -29.5, 5.4, 5, sk, { tex: (u, v) => (v < -0.5 ? -0.1 : 0) }); q.px(-3, -34, 3, 2, '#3a3428').px(-4, -33, 2, 3, '#3a3428'); q.px(3, -27, 4, 2, '#1e1612').px(4, -27, 1, 1, '#c8bc98'); q.px(0, -31, 2, 2, '#2a2620'); return [4, -31, 2];
  },
  leaper(q, C, k) {   // 墓穴蜘蛛：八隻有關節的腳、毛肚子上紅色沙漏
    // 蜘蛛的腳：[身體往下, 膝蓋 x 倍、y, 腳尖 x 倍、x 移、y（前兩隻、後兩隻）]
    const G = { '': [0, 5.4, -16, 8.6, 0, 0, 0], coil: [4, 7.2, -18, 9.6, 0, 0, 0], launch: [-2, 3.6, -7, 4.6, -7, 5, 3], air: [-1, 5.8, -16, 3.6, 0, -4, -4], dive: [1, 6.4, -15, 7, 4, 2, -7], land: [4.5, 7.4, -13, 11, 0, 0, 0], pant0: [5.5, 7.8, -11, 11.4, 0, 0, 0], pant1: [3, 7, -13.5, 11, 0, 0, 0] }[k.act || ''], [by, kx, ky, fx, sx, fy, hy] = G;
    const legs = (col, o, y0) => { for (let i = 0; i < 4; i++) { const p = i - 1.5, s = k.act ? 0 : Math.round(k.walk * (i % 2 ? 2 : -2)), x = p * 2.6 + 2 + o, X = x + p * kx + sx * 0.3, Y = ky + Math.abs(p) * 1.4 + y0; q.limb([[x, -8 + by, 1.3], [X, Y, 1.3], [x + p * fx + s + sx, y0 + (i > 1 ? fy : hy), 0.6]], C(col)); q.px(X - 1, Y - 1, 2, 1, k.fl ? '#ffffff' : '#8a7086'); } };
    const tail = k.act === 'launch' ? 2 : k.act === 'dive' ? -3 : k.act === 'pant1' ? -1.5 : 0; legs('#2e222e', -2, -2); q.dy = by + tail; q.ell(-7, -10.5, 8.6, 7.4, C('#54404f'), { n: 0.3, tex: (u, v) => (v < -0.6 ? 0.1 : 0) }); const m = k.fl ? '#ffffff' : '#b02c3c'; q.px(-12, -14, 5, 1, m).px(-11, -13, 3, 1, m).px(-10, -12, 1, 2, m).px(-11, -10, 3, 1, m).px(-12, -9, 5, 1, m);
    q.dy = by + (isPant(k) ? 2 : 0); q.ell(4, -8.6, 5.4, 4.8, C('#42323f'), { n: 0.2 }); q.dy = 0; legs('#5e485a', 1, 0); q.dy = by + (isPant(k) ? 2 : 0); const f = k.act && k.act !== 'land' && !isPant(k) ? 2 : 0; q.px(8, -5, 1, 3 + f, '#c8b48e').px(6, -5, 1, 2 + f, '#c8b48e'); q.px(3, -11, 1, 1, '#d83a4c').px(5, -12, 1, 1, '#d83a4c'); return [7, -10, 2];
  },
  bell(q, C, k, L) {   // 瘦高的骷髏：頭上一圈指骨冠、破屍布披肩、長袍；手上彎頭杖掛一口大銅鈴
    const act = k.act || '', up = act === 'lift' ? 6 : act === 'lift0' ? 3 : act.startsWith('toll') ? 4 : 0, n = act.startsWith('toll') ? +act[4] : -1, s = Math.round(k.walk * 1.5), b = C('#c8bb9c'), robe = C('#4a3c34'), wrap = C('#988868'), bz = C('#b0843c'), lean = up ? -1 : 0;
    const swing = n >= 0 ? [0.75, -0.7, 0.6, -0.5, 0.35, -0.2][n] : act === 'lift' ? -0.35 : Math.sin(k.t * 3.14) * 0.1;
    for (const [x, d] of [[-3, -s], [2, s]]) q.limb([[x, -8, 1.3], [x + d, -1, 1.1]], b).px(x + d - 1, -1, 4, 1, b[2]);
    q.shape(-10, -26, 10, 0, (X, Y) => { const v = (Y + 25) / 23, w = 4.6 + v * 3.6, h = -2 - mod(Math.floor(X) * 5, 4) + Math.sin(X * 0.7 + k.t * 3) * 0.8; if (v < 0 || Math.abs(X + v * 1.2) > w || Y > h) return 0; const u = (X + v * 1.2) / w; return robe[cIdx(0.62 + 0.24 * Math.sin(u * 7 + 1) - 0.2 * u - 0.16 * v)]; });
    q.poly([[-1.5, -24], [2.6, -24], [3.4, -8], [1.6, -5.5], [-1, -8]], wrap, { tex: (u, v) => stripes(v, 6, 0.22, -0.3) });   // 胸前垂一條屍布
    q.limb([[-5, -23, 1.6], [-7.4, -17, 1.3], [-4.4, -13, 1]], b, { l: -0.2 });
    q.poly([[-6.6 + lean, -26], [6 + lean, -26], [8.4, -20.5], [4, -21.5], [1, -18.5], [-3, -21], [-6, -18], [-9, -20]], wrap, { n: 0.24 });
    const hy = -31.4, hx = 0.6 + lean; for (const [a, l] of [[-0.95, 6], [-0.5, 8], [0, 9.4], [0.5, 8], [0.95, 6]]) { const c = Math.sin(a), d = -Math.cos(a); q.limb([[hx + c * 4, hy + d * 4, 1], [hx + c * (4 + l * 0.55), hy + d * (4 + l * 0.55) , 1.1], [hx + c * (3 + l) + (a ? Math.sign(a) * -0.6 : 0), hy + d * (4 + l), 0.6]], b, { l: a < 0 ? 0.05 : -0.12 }); }
    const e = skull(q, C, hx, hy, 5, k, 0, { body: '#c8bb9c' }); q.px(hx - 4, hy - 4, 9, 1, k.fl ? '#ffffff' : '#8a6e34').px(hx - 4, hy - 4, 4, 1, k.fl ? '#ffffff' : '#c8a04a');
    // 杖：頭往前彎，下面掛鈴
    const x = 11, y = -34 - up, w = C('#5a4030'); q.limb([[x - (up ? 1 : 0), up ? -5 : -0.6, 1.1], [x, y, 1.1], [x + 1.6, y - 4.4, 1.1], [x + 5.4, y - 5.8, 1.1], [x + 8.6, y - 3.6, 0.9]], w); q.px(x - 1, y + 6, 3, 1, '#8a6e34').px(x - 1, y + 14, 3, 1, '#8a6e34');
    const bx = x + 8.6, by = y - 2.4, P = rotP([[-1.6, 0], [1.6, 0], [3.4, 2.6], [4, 7], [6, 10], [-6, 10], [-4, 7], [-3.4, 2.6]], bx, by, swing), cl = rotP([[0, 11, 0]], bx, by, swing * 1.5)[0];
    q.ell(cl[0], cl[1], 1.6, 1.5, C('#6a4a24')); q.poly(P, bz, { n: 0.1, tex: (u, v) => (v > 0.68 && v < 0.78 ? -0.34 : v > 0.9 ? 0.16 : 0) + (Math.abs(u + 0.4) < 0.16 && v > 0.15 && v < 0.62 ? 0.34 : 0) });
    q.limb([[4.6, -23.5, 1.8], [8.4, -21.5 - up * 0.6, 1.4], [x, y + 11, 1.2]], b); q.px(x - 1, y + 9, 4, 3, b[3]).px(x - 1, y + 11, 4, 1, b[1]);
    return [e[0], e[1], 2];
  },
  slug(q, C, k) {   // 大蛞蝓：貼地一片腹足、尾巴拖著腐液，背上爛開的大洞（黃綠腐液、泡），黏著半顆頭骨；前面抬起來兩根眼柄
    const p = k.t * Math.PI, w = Math.sin(p) * 1.2, b = C('#94705e'), b2 = C('#7a5648'), red = k.fl ? '#ffffff' : '#a8bc34', h = Math.sin(p) * 0.7;
    q.ell(-4, -1.6, 23 + w, 2.6, C('#5a6420'), { n: 0.4 });
    q.ell(-3, -2.6, 21.4 + w, 3.2, b2, { tex: (u) => stripes(u + 1 + k.t * 0.25, 7, 0.24, -0.26) });
    q.ell(-17 - w, -5, 9, 4.2, b, { rot: -0.18 }); q.ell(-5, -9 - h * 0.6, 15.4, 9 + h * 0.6, b, { n: 0.2, tex: (u, v) => (rough(u * 20, v * 14, 11) > 0.28 ? -0.2 : 0) + (v > 0.5 ? -0.1 : 0) });
    q.ell(-7, -14 - h, 11.4, 5.4, C('#4e5222'), { n: 0.26, paint: (u, v, X, Y) => { if (k.fl) return 0; const d = u * u + v * v; if (d > 0.74 + 0.16 * Math.sin(X * 1.3)) return 0; const f = hash2(Math.floor(X / 3), Math.floor((Y + k.t * 2) / 2), 3); return cHex(f > 0.86 ? '#e4f08a' : f > 0.5 ? '#a8bc34' : '#5e7018'); } });
    { const sx = -13, sy = -20.4 - h; q.ell(sx, sy, 5, 4.6, C('#c8bb9c'), { n: 0.12 }); q.px(sx + 1, sy - 1, 2, 2, '#1e1612').px(sx - 3, sy - 1, 2, 2, '#1e1612').px(sx, sy + 2, 1, 1, '#1e1612').px(sx - 5, sy + 3, 10, 2, red).px(sx - 2, sy + 2, 1, 1, red).px(sx + 3, sy + 2, 2, 1, red); }   // 黏在背上的頭骨，下巴陷在腐液裡
    for (const [x, l] of [[-15, 5], [-9, 7], [-1, 6]]) q.px(x, -11 - h, 2, l + Math.round(w), red).px(x, -11 - h, 1, l + Math.round(w) - 1, k.fl ? '#ffffff' : '#e4f08a');   // 流下來
    q.px(-9, -19 - h, 4, 1, '#f6f8c8').px(1, -15 - h, 2, 1, '#f6f8c8');
    const hx = 15 + w * 0.7, hy = -14 + h; q.limb([[6, -7, 7], [12 + w * 0.4, -10, 6.2], [hx, hy, 5.2]], b, { n: 0.16 }); q.limb([[10, -3.4, 2.6], [14 + w * 0.4, -5.8, 2.6], [hx + 2, hy + 4, 2]], C('#b8927a'), { sep: 0 });
    q.px(hx + 1, hy + 2, 5, 2, '#2c3010').px(hx + 3, hy + 4, 1, 2 + (h > 0 ? 1 : 0), red);
    q.limb([[hx - 1.6, hy - 3, 1.2], [hx - 2.6 + h, hy - 9, 1], [hx - 1.4 + h, hy - 11, 1.6]], b2); q.limb([[hx + 2, hy - 3, 1.3], [hx + 3.6 + h, hy - 8, 1.1], [hx + 5.6 + h, hy - 9.6, 1.9]], b); q.px(Math.round(hx - 2 + h), hy - 12, 2, 2, k.fl ? '#ffffff' : '#ffb08a');
    return [Math.round(hx + 5 + h), Math.round(hy - 11), 2];
  },
  spike(q, C, k) {   // 刺甲蟲（精英）：圓拱的灰綠殼一節一節，背上兩排骨刺，前面一對鐮刀腳；縮起來＝一顆會轉的刺球；張開＝翻過來露軟肚子
    const act = k.act || '', sh = C('#56605a'), dk = C('#3a423e'), bn = C('#d0c4a4'), leg = C('#5a4e40');
    const thorn = (x, y, a, l, w = 3) => { const c = Math.cos(a), s = Math.sin(a), b = -s * 0.12; q.limb([[x - c * 2, y - s * 2, w], [x + c * l * 0.5 - b * l, y + s * l * 0.5 - Math.abs(c) * 0.5, w * 0.62], [x + c * l, y + s * l, 0.5]], bn); };
    const rows = (u, v) => (mod(u * 2.7 + v * v * 0.6 + 3, 1) < 0.13 ? -0.44 : mod(u * 2.7 + v * v * 0.6 + 3, 1) < 0.24 ? 0.12 : 0) + (v > 0.6 ? -0.18 : 0);
    if (act.startsWith('spin') || act === 'poke' || act === 'tuck') {
      const poke = act === 'poke', tuck = act === 'tuck', o = act.startsWith('spin') ? +act[4] / 8 * TAU : 0, R1 = tuck ? 18.4 : 17.4, y = -20, l = poke ? 15 : tuck ? 7 : 10.5, N = 14;
      for (let i = 0; i < N; i++) thorn(Math.cos(i / N * TAU + o) * R1, y + Math.sin(i / N * TAU + o) * R1, i / N * TAU + o, l * (i % 2 ? 1 : 0.8), 3);
      q.ell(0, y, R1, R1, sh, { n: 0.14, tex: (u, v) => { const r = Math.hypot(u, v), t = (Math.atan2(v, u) - o) / TAU; return (mod(t * 6 + r * 0.9, 1) < 0.14 ? -0.46 : 0) + (r < 0.24 ? -0.34 : 0) + (r > 0.52 && r < 0.6 ? -0.14 : 0); } });
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + o + 0.4, c = Math.cos(a), s = Math.sin(a), h = poke ? 1.95 : 1.62; q.limb([[c * 9.4, y + s * 9.4, 2.7], [c * 9.4 * (1 + h) / 2, y + s * 9.4 * (1 + h) / 2, 1.7], [c * 9.4 * h, y + s * 9.4 * h, 0.5]], bn); }
      if (tuck) { q.limb([[13, -8, 2.2], [18, -5, 1.6], [15, -2, 0.7]], leg); q.px(11, -13, 3, 3, '#1e1612'); }
      return null;
    }
    if (act.startsWith('open') || act === 'burst') {   // 翻肚子：殼在下面當碗，腳朝天亂踢；剛炸開那一下肚子整個張到最大
      const b = act === 'burst', br = act === 'open1' ? 1 : 0, f = b ? (Math.floor(k.t * 8) % 2 ? 1 : -1) : br ? 0.5 : -0.5; for (const a of [2.35, 2.75, 3.12, 0.02, 0.4, 0.8]) thorn(Math.cos(a) * 21, -9 + Math.sin(a) * 9, a, b ? 3 : 7, 3);
      q.ell(0, -10, 24, 10.4, sh, { n: 0.14, tex: rows }); q.ell(0, -15.4 - br * 1.6, 20.4, 7.6 + br * 2.2, C('#c0746a'), { n: 0.1, tex: (u, v) => stripes(u + 1, 4.4, 0.2, -0.26) + (Math.abs(v) < 0.1 ? -0.1 : 0) });
      [-13, -5.5, 2.5, 10].forEach((x, i) => { const s = (i % 2 ? f : -f) * 2.6, w = b ? 1.5 : 1; q.limb([[x, -18, 2.4], [x * (b ? 1.25 : 1.4) * w + s, b ? -28 : -27 - br * 2, 1.9], [x * (b ? 1.05 : 1.75) * w + s * 2, b ? -34 : -24 - br * 3, 0.8]], leg); });
      q.limb([[17, -17, 2.8], [26, -27 + f, 2.4], [33, -24 + f * 2, 1.6], [34, -17 + f * 2, 0.6]], bn);
      q.dy = b ? 0 : 4 - br * 2; q.ell(23, -12, 7, 6.4, dk, { n: 0.1 }); q.limb([[27, -9, 1.4], [33, -11, 0.7]], bn); q.limb([[27, -14, 1.4], [32, -17, 0.7]], bn); { const y = q.dy; q.dy = 0; return [24, -13 + y, 3]; }
    }
    // 站著、走、爪擊
    const t0 = act === 'tuck0', up = act.startsWith('claw'), hi = act === 'claw2', lo = act === 'claw0', cut = act === 'swipe', mid = act === 'swipe0', cx = up ? (hi ? -5 : lo ? -1 : -3) : cut || mid ? 5 : 0, cy = t0 ? 3 : up ? -1 : cut ? 2 : 0;
    // 遠側的鐮刀腳
    const sickle = (P, far) => { const m = far ? C('#a89c80') : bn, L = far ? C('#463c32') : leg; q.limb([[P[0], P[1], 3], [P[2], P[3], 2.5]], L); q.ell(P[2], P[3], 2.8, 2.8, L); q.limb([[P[2], P[3], 2.8], [P[4], P[5], 2.6], [P[6], P[7], 1.6], [P[8], P[9], 0.5]], m); };
    const arm = up ? (hi ? [11, -13, 10, -33, 18, -43, 28, -45, 36, -39] : lo ? [13, -11, 20, -25, 28, -30, 34, -27, 36, -20] : [12, -13, 13, -31, 22, -39, 31, -39, 37, -32]) : mid ? [18, -14, 31, -24, 40, -22, 46, -13, 47, -5] : cut ? [15, -5, 29, -5, 39, -6, 46, -1, 43, 4] : [12, -11, 17, -25, 26, -30, 35, -23, 36, -12];
    if (!t0) { sickle(arm.map((v, i) => v + (i % 2 ? (up ? 3 : -3) : up ? 6 : 4)), 1); bugLegs(q, C, '#332c26', [-15, -4, 8], -10, 15, k, 1); }
    q.dx = cx; q.dy = cy;
    for (const [a, l] of [[-2.95, 8], [-2.62, 10], [-2.24, 12], [-1.86, 12.5], [-1.48, 12], [-1.08, 10.5]]) thorn(-3 + Math.cos(a) * 20, -14 + Math.sin(a) * 13, a, t0 ? l * 1.1 : l, 3.2);
    q.ell(-2, -7, 19, 5, C('#4a4238')); q.ell(-3, -14.4, 21.6, 13.4, sh, { n: 0.14, tex: rows });
    if (!t0) { q.dx = q.dy = 0; bugLegs(q, C, '#6a5c4a', [-14, -2, 9], -9, 15, k, 0); q.dx = cx; q.dy = cy; }
    for (const [x, y, l] of [[-15, -15, 7], [-8.6, -18.4, 9], [-1.4, -19.4, 9.6], [5.8, -17.8, 8.6]]) q.limb([[x, y, 3], [x - 1.6, y - l * 0.55, 1.9], [x - 3.4, y - l, 0.5]], bn);
    const hx = t0 ? 15 : 19, hy = t0 ? -7 : up ? -13 : -10; q.ell(hx, hy, 7.6, 7, dk, { n: 0.1, tex: (u, v) => (v < -0.35 ? 0.1 : 0) + (Math.abs(u + 0.3) < 0.08 ? -0.3 : 0) });
    q.limb([[hx - 1, hy - 5, 2], [hx + 3, hy - 9, 1.2], [hx + 8, hy - 11, 0.5]], bn); for (const s of [0, 1]) q.limb([[hx + 4, hy + 2 + s * 2.4, 1.7], [hx + 9 - s, hy + (up ? 0 : 2) + s * 4, 1.1], [hx + 11 - s * 3, hy + 3 + s * 3, 0.5]], bn);
    if (!t0) { q.dy = 0; sickle(arm.map((v, i) => (i % 2 ? v : v - cx * 0.3)), 0); q.dy = cy; } const e = [hx + 2 + cx, hy - 2 + cy, 3]; q.dx = q.dy = 0; return e;
  },
  egg(q, C, k) {   // 蟲卵：黏在地上，半透明看得到裡面的蟲越來越大
    const near = clamp(k.age / ENEMIES.egg.hatch, 0, 1), w = near > 0.6 ? Math.round(Math.sin(k.t * (10 + near * 30)) * near * 1.6) : 0; q.ell(0, -1.8, 11, 2.8, C('#6a6440'), { n: 0.5 });
    q.ell(w, -10, 7.6, 9.8, C('#b4b07c'), { n: 0.08, paint: (u, v, X, Y) => { if (k.fl) return 0; const d = Math.hypot(u * 1.5 + 0.1, v * 1.1 - 0.1); return d < 0.62 * near + 0.12 ? cHex(d < 0.3 ? '#4a4028' : '#6c6440') : 0; }, tex: (u, v) => (Math.abs(u + 0.5 - 0.5 * Math.sin(v * 3)) < 0.07 || Math.abs(u - 0.55 + 0.3 * v * v) < 0.07 ? -0.3 : 0) }); q.px(w - 4, -16, 2, 1, '#eee8c0').px(w - 5, -15, 1, 3, '#eee8c0'); q.shape(-9, -4, 9, 0, (X, Y) => (Y > -3.2 + Math.abs(X) * 0.12 + noise2(X / 2, 3, 2) * 1.6 && Math.abs(X) < 9 ? C('#7c764a')[Y < -2 ? 3 : 2] : 0), 0); return null;
  },
  // ---------- 精英 ----------
  lich(q, C, k, L) {   // 屍巫：破袍子一條一條、金邊、骷髏臉、骨頭手握法杖；飄在地上
    const R = k.rage, pt = isPant(k), up = !pt && (k.wind || k.act) ? 6 : 0, y = Math.round(Math.sin(k.t * 3) * 1.6) - 5, ro = C('#3c2c4e'), hem = X => mod(Math.floor(X) * 7, 5) - 1 + Math.sin(X + k.t * 3) * 1; q.dy = y;
    const burn = (x0, x1, y0, hi, sd, f) => { const fc = ['#38205e', '#6a40a8', '#a878e8', '#dcc4ff', '#f0e4ff'].map(cHex), n = Math.floor(k.t * 8); q.shape(x0, y0 - hi, x1, y0, (X, Y) => { const u = (X - (x0 + x1) / 2) / ((x1 - x0) / 2), hh = f(u) * hi * (0.4 + 0.65 * hash2(Math.floor(X) >> 1, n, sd)), v = (y0 - Y) / Math.max(1, hh); return hh < 1.5 || v > 1 || Y > y0 - 6 * Math.abs(Math.sin(X * 0.55 + n)) * (y0 > 0 ? 1 : 0) || v < 0 ? 0 : fc[clamp(Math.floor((1 - v) * 3.6 + 0.5), 0, 3)]; }, 0); }; if (R) burn(-11, 13, -46, 21, 5, u => 1 - u * u);   // 換兇：兜帽、袍邊燒紫火
    q.poly([[-8, -38], [-12, -20], [-17, -1], [-6, -4], [-4, -36]], C('#2a1e38'), { n: 0.2 });
    q.shape(-16, -40, 17, 5, (X, Y) => { const v = (Y + 38) / 38, w = 8 + v * v * 7.5; if (Y < -38 || Math.abs(X) > w || Y > hem(X)) return 0; const f = Math.sin((X / w) * 8 + 0.6), u = X / w; if (Math.abs(X - 1 - v * 2) < 0.8 && v > 0.12) return C('#8a6e34')[2]; return ro[cIdx(0.6 + 0.22 * f - 0.24 * Math.abs(u) - 0.18 * v)]; });
    q.px(-9, -20, 18, 2, k.fl ? '#ffffff' : '#6a5228').px(-9, -20, 18, 1, k.fl ? '#ffffff' : '#a8843c').px(-2, -21, 4, 4, '#8a5ac0').px(-1, -20, 1, 1, '#e0c8ff');
    if (pt) { q.dx = 3; q.dy = y + (k.act === 'pant0' ? 7 : 4); } q.ell(0, -44, 9.6, 10, ro, { tex: (u, v) => (Math.abs(u + 0.55) < 0.08 && v > -0.4 ? -0.25 : 0) }); q.ell(2.6, -43, 6.6, 7.4, ['#140e18', '#140e18', '#140e18', '#140e18', '#140e18'].map(cHex)); const e = skull(q, C, 3, -43.5, 5.2, k, 0, { body: '#c4b698' });
    const hx = pt ? 3 : 0, hy = pt ? q.dy - y : 0; q.dx = 0; q.dy = y; if (k.act === 'howl') { q.limb([[-7, -34, 3.4], [-17, -38, 3], [-22, -47, 2.4]], ro); q.px(-24, -51, 5, 3, k.fl ? '#ffffff' : '#c4b698').px(-25, -53, 1, 2, '#c4b698').px(-22, -54, 1, 3, '#c4b698').px(-20, -53, 1, 2, '#c4b698'); } else { q.limb([[-7, -34, 3.4], [-10, -27, 3], [-6, -22, 2.6]], ro); q.px(-5, -23, 4, 2, k.fl ? '#ffffff' : '#c4b698'); }
    const sx = 14, sy = -30 - up; q.limb([[sx, sy + 32 - (up ? 2 : 0), 1.2], [sx, sy - 8, 1.2]], C('#5a4030')); for (const s of [-1, 1]) q.limb([[sx, sy - 8, 1.4], [sx + s * 5, sy - 12, 1.2], [sx + s * 3.6, sy - 18, 0.6]], C('#7a6248')); q.poly([[sx - 2.6, sy - 13], [sx, sy - 18], [sx + 2.8, sy - 13], [sx, sy - 9]], C(up ? '#c8a0ff' : '#8a5ac0'), { n: 0 }); q.px(sx - 1, sy - 15, 1, 3, '#ecdcff');
    q.limb([[6, -34, 3.4], [11, -29 - up * 0.5, 3], [13, sy + 4, 2.2]], ro); q.px(12, sy + 1, 5, 2, k.fl ? '#ffffff' : '#c4b698').px(12, sy + 4, 4, 1, k.fl ? '#ffffff' : '#9c8d76'); if (R) burn(-18, 18, 4, 15, 9, u => Math.max(0, Math.abs(u) * 1.25 - 0.3)); q.dy = 0; return [e[0] + hx, e[1] + y + hy, R ? 3 : 2];
  },
  butcher(q, C, k) {   // 縫屍屠夫：兩種膚色縫起來、皮圍裙、褲子靴子、頭套麻袋
    const s = Math.round(k.walk * 2), sk = C('#a07866'), sk2 = C('#7e8068'), A = BUTCH_POSE[k.act], noHook = k.hook || A && A.free, R = k.rage; if (A) q.dx = A.leg || 0; for (const [x, d] of [[-6, -s], [7, s]]) q.limb([[x, -14, 5], [x + d * 0.5, -5, 4]], C('#463a30')).poly([[x + d - 4, -6], [x + d + 4, -6], [x + d + 6, 0], [x + d - 4, 0]], C('#33261c'));
    // 喘：彎腰、頭垂到胸前，菜刀尖撐在地上，兩隻手掛著；p 1＝身體往下
    const pt = isPant(k), pd = pt ? (k.act === 'pant0' ? 4 : 1.5) : 0; q.dy = pd; if (A) { q.dx = A.x || 0; q.dy = A.y || 0; }
    if (!noHook) { const hx = -22, st = C('#8e8a84'); q.limb([[hx, -36, 1.4], [hx, -26, 1.4], [hx - 1.5, -21, 1.4], [hx - 6, -19, 1.4], [hx - 10, -21, 1.2], [hx - 11, -26, 0.5]], st).px(hx - 1, -42, 3, 8, '#5a3a22').px(hx - 1, -42, 1, 8, '#8a5e3a'); }
    q.limb(A && A.l ? A.l : pt ? [[-13, -34, 5], [-18, -26, 4], [-15, -17, 3.4]] : [[-13, -34, 5], [-19, -27, 4], [k.hook ? -17 : -22, k.hook ? -19 : -33, 3.2]], sk2); if (!noHook && !pt && !(A && A.l)) q.ell(-22, -35, 3.2, 3, sk2); if (A && A.l) q.ell(A.l[2][0], A.l[2][1], 3.4, 3.2, sk2); if (R) { const L = A && A.l ? A.l : [[-13, -34], [-19, -27], [-22, -33]]; for (const t of [0.35, 0.6, 0.85]) q.px(Math.round(L[1][0] + (L[2][0] - L[1][0]) * t) - 4, Math.round(L[1][1] + (L[2][1] - L[1][1]) * t), 8, 2, k.fl ? '#ffffff' : '#8e8a84').px(Math.round(L[1][0] + (L[2][0] - L[1][0]) * t) - 4, Math.round(L[1][1] + (L[2][1] - L[1][1]) * t), 3, 1, '#d0ccc4'); }
    q.ell(0, -26, 17.6, 15.6, sk, { n: 0.16, paint: (u, v, X, Y) => { const d = X + 6 + (Y + 26) * 0.25 + Math.sin(Y) * 0.4; if (k.fl) return 0; if (R && Math.abs(d) < 3.4 * (1 - v * v)) return ripAt(Math.abs(d), 1.7 * (1 - v * v), k.t); if (Math.abs(d) < 0.6) return cHex('#3a2018'); if (Math.abs(d) < 2.6 && mod(Math.floor(Y), 4) === 0) return cHex('#3a2018'); return d < 0 ? sk2[cIdx(0.44 - 0.46 * v - 0.1 * u + 0.2 * Math.sqrt(Math.max(0, 1 - u * u - v * v)))] : 0; } });
    q.poly([[1, -36], [14, -33], [16, -10], [-1, -9]], C('#6a5640'), { n: 0.2, tex: (u, v) => (v > 0.92 || Math.abs(u) > 0.86 ? -0.25 : 0), paint: (u, v, X, Y) => (k.fl ? 0 : rough(X * 0.6, Y * 0.6, 20) > 0.16 && v > 0.2 ? cHex(rough(X, Y, 9) > 0 ? '#6a1c1c' : '#4c1414') : 0) }); q.limb([[1, -36, 0.8], [-3, -41, 0.8]], C('#4a3626')).px(-14, -14, 28, 2, '#33221a').px(5, -15, 4, 4, '#8a7040');
    if (pt) { q.dx = 0; q.dy = pd; const st = C('#a09a92'), y = -16; q.limb([[14, -35, 5.4], [21, -27, 4.6], [22, y - 2, 3.6]], sk); q.dy = 0; q.px(21, y + 2, 3, 6, '#5a4030').poly([[17, -9], [28, -9], [28, 0], [17, 0]], st, { paint: (u, v, X, Y) => (k.fl ? 0 : Y > -2 ? st[4] : rough(X, Y, 33) > 0.27 ? cHex('#6a1c1c') : 0) }); }
    if (pt) { q.dx = 8; q.dy = pd + 8; }
    q.ell(4, -43, 7, 6.6, C('#8c7a5a'), { n: 0.24, tex: (u, v, X) => (mod(X + v * 2, 4) < 0.8 ? -0.16 : 0) }); q.px(0, -38, 9, 1, '#5a4a30').px(5, -40, 5, 1, '#2a1c14').px(6, -41, 1, 3, '#2a1c14').px(8, -41, 1, 3, '#2a1c14').px(1, -45, 3, 2, '#1e1612').px(6, -45, 3, 2, '#1e1612');
    if (R) { q.poly([[-3, -44], [2, -50], [5, -47], [10, -48], [11, -43], [6, -41], [2, -43]], C('#7e4a40'), { n: 0.3 }); q.px(1, -45, 3, 2, '#1e1612'); }
    if (A && A.mouth) q.px(3, -41, 7, 5, '#2a0c10').px(4, -41, 1, 1, '#e8dcc0').px(6, -41, 1, 1, '#e8dcc0').px(8, -41, 1, 1, '#e8dcc0').px(5, -37, 1, 1, '#e8dcc0').px(7, -37, 1, 1, '#e8dcc0');
    if (pt) { q.dx = q.dy = 0; return [15, -37 + Math.round(pd), 2]; }
    if (A && A.r) { const st = C('#a09a92'); q.limb(A.r, sk); q.poly(A.k, st, { n: 0.14, paint: (u, v, X, Y) => (k.fl ? 0 : A.edge(X, Y) ? st[4] : rough(X, Y, 33) > 0.27 ? cHex('#6a1c1c') : 0) }); q.limb(A.g, C('#7a5638')); const e = [7 + (A.x || 0), -45 + (A.y || 0), R ? 3 : 2]; q.dx = q.dy = 0; return e; }
    { const up = k.slash, bx = up ? 18 : 21, y = up ? -42 : -26; q.limb([[14, -35, 5.4], [up ? 20 : 21, up ? -36 : -29, 4.6], [bx, y, 3.6]], sk); const st = C('#a09a92'); if (up) q.px(bx - 1, y - 6, 3, 6, '#5a4030').poly([[bx - 4, y - 24], [bx + 8, y - 24], [bx + 8, y - 6], [bx - 4, y - 6]], st, { paint: (u, v, X) => (k.fl ? 0 : X > bx + 6 ? st[4] : 0) }).px(bx - 2, y - 22, 2, 2, '#1e1612'); else q.limb([[bx, y + 2, 1.4], [bx + 6, y - 3, 1.4]], C('#7a5638')).poly([[bx + 3, y - 6], [bx + 8, y - 16], [bx + 17, y - 12], [bx + 12, y - 1]], st, { n: 0.16, paint: (u, v, X, Y) => (k.fl ? 0 : u > 0.72 ? st[4] : rough(X, Y, 33) > 0.27 ? cHex('#6a1c1c') : 0) }); }
    const e = [7 + q.dx, -45 + q.dy, R ? 3 : 2]; q.dx = q.dy = 0; return e;
  },
  brood(q, C, k) {   // 孵化母蟲：大卵袋半透明，裡面一顆一顆卵
    const A = { puff: { p: 1.32, h: [2, 1] }, spew: { p: 0.8, h: [0, 0] }, lob: { p: 0.92, h: [-2, -9], open: 1 }, howl: { p: 1.05, h: [-1, -10], open: 1 }, pant0: { p: 0.92, h: [1, 4] }, pant1: { p: 1.02, h: [1, 2] } }[k.act], hd = A ? A.h : [0, 0], p = A ? A.p : k.wind ? 1.12 + 0.05 * Math.sin(k.t * 30) : 1 + 0.03 * Math.sin(k.t * 3); q.dx = 4; bugLegs(q, C, '#3a3220', [-4, 5, 13, 20], -9, 13, k, 1); q.ell(-15, -16.5 * p, 24 * p, 15.6 * p, C('#a29a68'), { n: 0.1, tex: (u, v) => (Math.abs(mod(u * 2.6 + v * v * 0.35, 1) - 0.5) < 0.07 ? -0.34 : 0), paint: (u, v, X, Y) => { if (k.fl) return 0; if (k.rage) { for (const [o, m] of [[-0.45, 0], [0.12, 2], [0.6, 4]]) { const d = Math.abs(u - o - 0.1 * Math.sin(v * 7 + m)); if (v > -0.8 && v < 0.6 && d < 0.13 * (1 - v * v)) return ripAt(d, 0.068 * (1 - v * v), k.t); } } if (k.act === 'puff' && v > -0.75 && rough(X, Y, 11) > 0.14) return cHex(rough(X, Y, 11) > 0.24 ? '#d4e45a' : '#93a82a'); const i = Math.floor(X / 8), j = Math.floor((Y + (i & 1) * 4) / 8), a = mod(X, 8) - 4, b = mod(Y + (i & 1) * 4, 8) - 4, d = Math.hypot(a, b * 0.85); if (u * u + v * v > 0.62 || v < -0.5 || hash2(i, j, 5) < 0.3) return 0; return d < 1.4 ? cHex(k.wind ? '#e8a04a' : '#c8b45a') : d < 2.8 ? cHex('#5e5a34') : 0; } });
    q.px(-28, -27, 5, 1, '#e8e2b8').px(-31, -25, 3, 1, '#e8e2b8'); bugLegs(q, C, '#5c5030', [-2, 7, 14, 21], -8, 13, k);
    q.dy = hd[1] * 0.4; q.ell(9, -15, 11.4, 10.4, C('#7c7048'), { n: 0.16, tex: (u, v) => stripes(u + 1, 2.2, 0.2, -0.3) }); q.dx += hd[0]; q.dy = hd[1]; q.ell(19.5, -12.5, 7.4, 6.8, C('#4e4428')); if (A && A.open) q.ell(25, -13, 4, 4.4, ['#1a0c0c', '#2a0c10', '#4c1414', '#6a1c1c', '#6a1c1c'].map(cHex), { n: 0 }); for (const s of [0, 1]) q.limb(A && A.open ? [[24, s ? -8 : -17, 1.4], [31, s ? -6 : -21, 1.2], [34, s ? -9 : -18, 0.5]] : [[25, -10 + s * 2, 1.4], [30, -11 + s * 5 - (k.wind ? 2 - s * 4 : 0), 1.2], [32, -8.5 + s, 0.5]], C('#c8b48e')); q.px(18, -17, 1, 1, '#ff8a4a').px(20, -18, 1, 1, '#ff8a4a'); q.dx = q.dy = 0; return [25 + hd[0], -17 + hd[1] + 2 - (A && A.open ? 3 : 0), k.rage ? 3 : 2];
  },
  horn(q, C, k) {   // 巨角甲蟲：厚殼一片一片、脊背有稜、大彎角；打開時露出軟肉
    const R = k.rage, P = HORN_POSE[k.act] || BUG_POSE(k, 1.5), rear = k.act === 'rear', fr = rear ? [-14, -4] : [-14, -2, 9], sh = C(R ? '#5a2c22' : '#62402a'); bugLegs(q, C, '#3a2a1e', fr, -9, 14, k, 1, P); if (rear) q.limb([[7, -14, 1.6], [18, -20, 1.4], [23, -11, 0.8]], C('#3a2a1e')); q.dx = P.cx; q.dy = P.cy; q.ell(-1, -7, 20, 5, C('#4a382a'));
    if (k.open) { q.ell(-2, -14, 19.4, 9.6, C('#b8685c'), { n: 0.3, tex: (u) => stripes(u + 1, 3.6, 0.26, -0.26) }); for (const s of [-1, 1]) q.ell(-2 + s * 13, -26, 6.6, 12.4, sh, { rot: s * 0.75, tex: (u) => (Math.abs(u) < 0.1 ? -0.3 : 0) }); }
    else q.ell(-3, -14.5, 21.6, 12.4, sh, { n: 0.14, tex: (u, v) => (Math.abs(v + 0.12 - u * u * 0.34) < 0.07 ? -0.4 : 0) + (v < -0.12 ? stripes(u + 1 + v * 0.2, 4, 0.14, -0.2) : 0) + (v < -0.4 && v > -0.62 && Math.abs(u + 0.1) < 0.5 ? 0.2 : 0) + (v > 0.35 ? stripes(u + 1, 5, 0.2, -0.24) : 0), paint: R && !k.fl ? (u, v) => hornRip(u, v, k.t) : null });
    q.dx = q.dy = 0; bugLegs(q, C, '#5c4028', rear ? [-12, -1] : [-12, 1, 11], -8, 14, k, 0, P); if (rear) q.limb([[10, -12, 2], [24, -17, 1.8], [31, -5, 1]], C('#5c4028')).px(29, -5, 4, 2, k.fl ? '#ffffff' : '#c8b48e'); q.dx = P.cx + P.hx; q.dy = P.cy + P.hy * 0.5; q.ell(12, -13, 7, 9.4, C('#4c3222'), { tex: (u) => (u > 0.4 ? -0.15 : 0.05) }); q.dy = P.cy + P.hy; q.ell(18.5, -10.5, 7.2, 6.6, C('#3e2c20'));
    q.limb(HORN_TIP[k.act] ? HORN_TIP[k.act] : isPant(k) ? [[20, -11, 3], [28, -8, 2.6], [34, -8.5, 2], [39, -14, 0.7]] : k.act && !HORN_POSE[k.act] && k.act !== 'feint' ? [[20, -13, 3], [28, -11.5, 2.6], [34, -14, 2], [38.5, -21, 0.7]] : [[20, -14, 3], [28, -16, 2.6], [32, -22, 2], [31.5, -31, 0.7]], C('#b8a27c')); q.limb([[14, -20, 2.2], [19, -26, 0.6]], C('#b8a27c')); q.limb([[24, -8, 1.4], [28.5, -6, 0.7]], C('#b8a27c')); return [21, -12, 2 + (R ? 1 : 0)];
  },
};
// 骷髏：S＝1 骷髏兵（空手伸爪）、1.42 盾兵（木圓盾、破披肩）
function skel(q, C, k, L, S) {
  const b = C(L.body = '#c8bb9c'), s = Math.round(k.walk * 2), big = S > 1.4, u = n => n * S, hip = -u(9), sh = -u(17.5);
  for (const [x, d, l] of [[-u(1.8), -s, -0.2], [u(2), s, 0]]) { q.limb([[x, hip, 1.5], [x + d * 0.6 + 0.5, hip / 2, 1], [x + d, -1, 1.1]], b, { l }); q.ell(x + d * 0.6 + 0.5, hip / 2, 1.7, 1.6, b, { sep: 0 }); q.px(x + d - 1, -1, 4, 1, b[l ? 1 : 3]); }
  q.limb([[-u(3), sh + 2, 1.2], [-u(5), sh + u(4), 1], [-u(3.4), hip, 0.9]], b, { l: -0.2 });
  q.limb([[0, sh, 1.3], [0, hip, 1.3]], b); q.ell(0, hip, u(3.2), u(1.7), b); for (let i = 0; i < 3; i++) { const y = Math.round(sh + 1 + i * u(2.1)), w = u(4.2 - i * 0.6); q.shape(-w, y, w, y + 1, (X, Y) => (Math.abs(X) < w && Y > y && Y < y + (big ? 2 : 1.2) ? b[X < -w * 0.4 ? 3 : X > w * 0.5 ? 1 : 2] : 0)); } q.px(-1, sh, 2, u(7), b[1]);
  if (big) q.poly([[-6.5, sh - 2], [6, sh - 2], [8, sh + 4], [3, sh + 3], [0, sh + 6], [-4, sh + 4], [-9, sh + 8]], C('#4a3a34'), { n: 0.2 });
  const e = skull(q, C, 1, sh - u(4.6), u(3.9), k, 0, L);
  if (!big) { q.limb([[3, sh + 2, 1.1], [7, sh + 4 + s, 1], [11, sh + 1 + s, 0.9]], b); for (const o of [-1, 1]) q.px(12, sh + 1 + s + o, 2, 1, b[3]); }
  else { const st = k.stun ? 8 : 0, x = 12, y = sh + 10 + st, w = C('#6a4a2e'), r = C('#8a8276'); q.limb([[5, sh + 2, 1.6], [x, y, 1.4]], b); q.ell(x, y, k.stun ? 8 : 6.6, k.stun ? 10 : 13.4, w, { n: 0.2, rot: k.stun ? 0.6 : 0, paint: (a, c, X, Y) => { const d = a * a + c * c; if (d > 0.72) return r[c < -0.3 ? 4 : c < 0.4 ? 2 : 1]; if (d < 0.09) return r[c < 0 ? 4 : 2]; return mod(Math.floor(X), 3) === 0 ? w[0] : 0; } }); }
  return [e[0], e[1], big ? 2 : 1];
}
// 圖是照這個 size 畫的；MON_LOOK.size 改了就照比例放大縮小
const PIX_SIZE = { mite: 1.44, charger: 1, shield: 1.14, spitter: 1.33, bell: 1.1, slug: 1.1, spike: 1, bomber: 1.6, leaper: 1, bones: 1.35, egg: 1.4, lich: 1.55, butcher: 1.21, brood: 1.06, horn: 1 };
// 怪的一張圖（kq：動作）；key 不給＝站著那張（pixel_fx.js 拿來當外形）
function monSprite(type, r, kq, key = `m|${type}|${r}|000000|0|0|0|0`, still = false) {
  if (TOMB_STAND[type]) return TOMB_STAND[type]();
  const ey = type === 'bones' && floorLook().boneEye, L = ey ? Object.assign({}, MON_LOOK[type], { eye: ey }) : MON_LOOK[type], big = ENEMIES[type].elite; let q = null, eye = null; if (ey) key += '|' + ey;   // 王陵的骷髏兵不是屍巫叫的：眼睛黃
  return spriteOf(key, r * L.size * 2.2, g => {
    if (!q) { q = new Pix(big ? 50 : 30, big ? 92 : 48, 8); q.s = L.size / PIX_SIZE[type]; const kr = Object.assign({}, kq, { act: (kq.act || '').replace('!', ''), rage: /!$/.test(kq.act || '') }); if (kr.act === 'raise') { kr.slash = true; kr.act = ''; } eye = PIX_MON[type](q, h => tone(h, kq.fl), kr, L); if (eye) q.eye(eye[0], eye[1], L.eye, eye[2], still); }
    q.to(g); const K = CFG.VIEW.worldPx * L.size / q.s; return eye ? [(eye[0] + eye[2] / 2) / K, (eye[1] + eye[2] / 2) / K] : null;
  }, { frame: frameBox(monFrame(type)) });
}

// ================= 王 =================
// 蟲母：前腳平常收在胸前、出招才舉起來揮；中腳、後腳撐地，走路照走了多遠換腳（腳踩著的時候不在地上滑）
// 姿勢：c 胸口（連頭、前腳）移幾格，h 頭再移幾格，s 卵袋往下幾格，j 大顎多開幾格，n／f 近側／遠側前腳的肘、中間、尖（從腳根算，身體半徑的幾倍），air 腳離地收起來 0～1
const BROOD_POSE = {
  rest:   { c: [0, 0],   h: [0, 0],   s: 0,  j: 0,  air: 0, n: [[0.4, -0.26], [0.47, 0.06], [0.3, 0.36]],       f: [[0.36, -0.22], [0.44, 0.06], [0.3, 0.34]] },
  rage:   { c: [2, 3],   h: [3, -1],  s: 3,  j: 8,  air: 0, n: [[0.2, -0.56], [0.66, -0.92], [1.1, -0.72]],     f: [[0.36, -0.5], [0.76, -0.8], [1.16, -0.52]] },   // 第三段的待機、走路：前腳一直舉著、大顎張開
  raise:  { c: [-4, -7], h: [-1, -2], s: 1,  j: 7,  air: 0, n: [[-0.34, -0.6], [-0.26, -1.14], [0.2, -1.56]],  f: [[0.46, -0.6], [0.66, -1.08], [1.08, -1.34]] },
  cock:   { c: [-8, -8], h: [-2, -2], s: 2,  j: 9,  air: 0, n: [[-0.48, -0.5], [-0.56, -1.08], [-0.2, -1.6]],   f: [[0.3, -0.66], [0.36, -1.2], [0.76, -1.56]] },   // 揮下去前再往後拉一下
  slash1: { c: [5, -1],  h: [4, 1],   s: 0,  j: 3,  air: 0, n: [[0.5, -0.42], [0.98, -0.44], [1.34, -0.1]],   f: [[0.46, -0.24], [0.88, -0.16], [1.14, 0.2]] },
  slash2: { c: [6, 4],   h: [4, 3],   s: 1,  j: 2,  air: 0, n: [[0.56, -0.08], [0.86, 0.26], [0.84, 0.76]],    f: [[0.46, -0.04], [0.76, 0.28], [0.78, 0.66]] },
  crouch: { c: [-3, 9],  h: [1, 2],   s: 4,  j: 6,  air: 0, n: [[0.46, -0.08], [0.76, -0.24], [1.06, 0]],      f: [[0.4, -0.06], [0.68, -0.18], [0.94, 0.08]] },
  // 撲擊：壓低 → 蹬出去（身體拉長、後腳往後蹬直）→ 空中（腳收起來、前腳舉高）→ 往下撲（頭低尾高、前腳伸向落點）→ 砸地
  coil:   { c: [-8, 12], h: [-1, 3],  s: 6,  j: 3,  air: 0, n: [[0.4, -0.16], [0.62, -0.4], [0.92, -0.3]],      f: [[0.36, -0.12], [0.58, -0.32], [0.84, -0.2]] },
  launch: { c: [7, -11], h: [5, -4],  s: 5,  j: 8,  air: 1, n: [[0.44, -0.4], [0.86, -0.62], [1.2, -0.5]],      f: [[0.4, -0.3], [0.78, -0.46], [1.06, -0.32]], ft: [[-1.3, 0.12], [-0.08, 0.22], [0.36, 0]] },
  fly:    { c: [3, -6],  h: [3, 0],   s: -3, j: 9,  air: 1, n: [[0.02, -0.68], [0.24, -1.2], [0.72, -1.46]],    f: [[0.46, -0.6], [0.7, -1.04], [1.12, -1.2]],  ft: [[-1.3, -0.44], [0.16, -0.24], [0.5, -0.5]] },
  dive:   { c: [6, 6],   h: [5, 5],   s: -9, j: 9,  air: 1, n: [[0.56, -0.2], [1, -0.06], [1.24, 0.32]],        f: [[0.48, -0.12], [0.88, 0.04], [1.08, 0.38]], ft: [[-1.42, -0.8], [0, -0.34], [0.36, -0.56]] },
  slam:   { c: [5, 12],  h: [4, 5],   s: 5,  j: 2,  air: 0, n: [[0.6, -0.04], [0.92, 0.16], [0.9, 0.56]],       f: [[0.5, -0.02], [0.8, 0.16], [0.82, 0.48]] },
  low:    { c: [4, 7],   h: [3, 1],   s: 3,  j: 5,  air: 0, n: [[0.36, -0.3], [0.7, -0.22], [0.98, 0.02]],      f: [[0.36, -0.2], [0.66, -0.1], [0.88, 0.12]] },
  back:   { c: [-4, -3], h: [-4, -4], s: 0,  j: 3,  air: 0, n: [[0.34, -0.3], [0.46, 0], [0.34, 0.32]],         f: [[0.32, -0.26], [0.44, 0], [0.32, 0.3]] },
  spit:   { c: [3, 1],   h: [5, 2],   s: 0,  j: 12, air: 0, n: [[0.3, -0.34], [0.3, 0.02], [0.08, 0.28]],       f: [[0.3, -0.3], [0.32, 0.04], [0.12, 0.28]] },
  // 酸液長噴：吸氣（胸口往後、頭仰、大顎越張越開、卵袋鼓起）→ 往前甩頭噴（兩張輪流抖）→ 垂頭喘
  inhale: { c: [-6, -4], h: [-5, -5], s: 1,  j: 9,  air: 0, n: [[0.34, -0.3], [0.5, 0.02], [0.4, 0.36]],        f: [[0.32, -0.26], [0.48, 0.02], [0.38, 0.34]] },
  full:   { c: [-10, -6], h: [-7, -6], s: 3, j: 14, air: 0, n: [[0.36, -0.26], [0.62, -0.02], [0.6, 0.34]],     f: [[0.34, -0.22], [0.6, 0], [0.58, 0.34]] },
  spew:   { c: [7, 3],   h: [7, 5],   s: -2, j: 15, air: 0, n: [[0.2, -0.36], [0.06, 0.04], [-0.12, 0.36]],     f: [[0.24, -0.32], [0.14, 0.06], [-0.02, 0.36]] },
  spew2:  { c: [5, 2],   h: [6, 4],   s: -1, j: 13, air: 0, n: [[0.2, -0.36], [0.06, 0.04], [-0.12, 0.36]],     f: [[0.24, -0.32], [0.14, 0.06], [-0.02, 0.36]] },
  pant:   { c: [3, 10],  h: [3, 17],  s: 5,  j: 9,  air: 0, n: [[0.36, -0.12], [0.44, 0.24], [0.34, 0.6]],      f: [[0.34, -0.1], [0.42, 0.24], [0.34, 0.58]] },
  // 暈條滿了：往後一仰 → 摔在地上（腳往外滑開、頭貼地、大顎張著）→ 撐起來
  reel:   { c: [-9, -9], h: [-7, -5], s: 1,  j: 12, air: 0.25, n: [[-0.2, -0.6], [0, -1.1], [0.5, -1.4]],     f: [[0.4, -0.6], [0.6, -1.1], [1, -1.3]] },
  flop:   { c: [7, 17],  h: [9, 33],  s: 5,  j: 14, air: 1, n: [[0.5, 0.06], [0.98, 0.34], [1.5, 0.46]],       f: [[0.5, -0.1], [0.94, 0.08], [1.4, 0.14]], ft: [[-1.72, 0.1], [0.98, 0.2], [1.12, -0.12]] },
  flop2:  { c: [7, 14],  h: [9, 30],  s: 2,  j: 11, air: 1, n: [[0.5, 0.02], [0.98, 0.36], [1.5, 0.52]],       f: [[0.5, -0.14], [0.94, 0.1], [1.4, 0.2]],  ft: [[-1.72, 0.1], [0.98, 0.2], [1.12, -0.12]] },
  gasp:   { c: [2, 5],   h: [3, 15],  s: 0,  j: 4,  air: 0, n: [[0.36, -0.12], [0.44, 0.24], [0.34, 0.6]],      f: [[0.34, -0.1], [0.42, 0.24], [0.34, 0.58]] },   // 喘的吸氣：身體起來一點，頭還是低的
  up:     { c: [-5, -6], h: [-5, -5], s: 1,  j: 12, air: 0, n: [[0.32, -0.36], [0.6, -0.14], [0.56, 0.22]],     f: [[0.34, -0.34], [0.6, -0.12], [0.58, 0.22]] },
};
for (const k in BROOD_POSE) BROOD_POSE[k].ft = BROOD_POSE[k].ft || [[-1.34, -0.42], [0.18, -0.22], [0.5, -0.54]];   // 離地時後腳、中腳、遠側中腳的腳尖
// 每招每一段（跟 BOSSES.mother.moves 的 m.st 對）：[第幾秒, 姿勢]…，中間照比例帶過去
const BROOD_ACT = {
  sweep:  { wind: [[0, 'rest'], [0.22, 'raise'], [0.6, 'raise'], [0.72, 'cock']], rec: [[0, 'slash1'], [0.09, 'slash2'], [0.2, 'slash2'], [0.32, 'pant'], [0.48, 'pant'], [0.55, 'rest']] },
  pounce: { wind: [[0, 'rest'], [0.14, 'crouch'], [0.32, 'coil']], air: [[0, 'launch'], [0.1, 'launch'], [0.2, 'fly'], [0.34, 'fly'], [0.44, 'dive']], rec: [[0, 'slam'], [0.18, 'slam'], [0.32, 'pant'], [0.52, 'pant'], [0.6, 'rest']] },
  charge: { wind: [[0, 'rest'], [0.2, 'crouch'], [0.5, 'crouch'], [0.6, 'low']], dash: [[0, 'low']], rec: [[0, 'low'], [0.14, 'pant'], [0.34, 'pant'], [0.6, 'gasp'], [0.94, 'pant'], [1.14, 'gasp'], [1.34, 'pant']] },
  spit:   { fire: [[0, 'rest'], [0.22, 'back'], [0.31, 'spit'], [0.45, 'spit'], [0.62, 'back'], [0.73, 'spit'], [0.87, 'spit'], [1.04, 'back'], [1.15, 'spit'], [1.3, 'spit'], [1.5, 'rest']], rec: [[0, 'rest'], [0.14, 'pant'], [0.36, 'pant'], [0.54, 'gasp'], [0.7, 'pant'], [0.8, 'rest']] },
  jet:    { wind: [[0, 'rest'], [0.3, 'inhale'], [0.6, 'inhale'], [0.9, 'full'], [1, 'full']], rec: [[0, 'spew'], [0.07, 'spew2'], [0.14, 'spew'], [0.21, 'spew2'], [0.28, 'spew'], [0.42, 'pant'], [0.66, 'pant'], [0.8, 'rest']] },
  brood:  { wind: [[0, 'rest'], [0.25, 'up']] },
  down:   { down: [[0, 'low'], [0.1, 'reel'], [0.17, 'reel'], [0.32, 'flop'], [0.4, 'flop2'], [0.48, 'flop'], [0.9, 'flop'], [1.2, 'flop2'], [1.6, 'flop'], [1.95, 'flop'], [2.2, 'crouch'], [2.33, 'crouch'], [2.5, 'rest']] },
  rain:   { cast: [[0, 'rest'], [0.2, 'up'], [0.8, 'up'], [1, 'rest']] },
};
const BROOD_FPS = 15, BROOD_STEP = 47.5;   // 出招一秒幾張；走一輪（8 張）往前多少：腳踩著的那段剛好等於身體走的
function broodPose(id, st, k) {
  const L = BROOD_ACT[id] && BROOD_ACT[id][st]; if (!L) return BROOD_POSE.rest;
  const t = k / BROOD_FPS; let i = 0; while (i + 1 < L.length && L[i + 1][0] <= t + 1e-6) i++;
  const A = BROOD_POSE[L[i][1]], N = L[i + 1]; if (!N) return A;
  const B = BROOD_POSE[N[1]], q = (t - L[i][0]) / (N[0] - L[i][0]), mx = (a, b) => (Array.isArray(a) ? a.map((v, j) => mx(v, b[j])) : a + (b - a) * q), o = {}; for (const key in A) o[key] = mx(A[key], B[key]); return o;
}
// act：idle/第幾張（0～15）、walk/第幾拍（0～7）、招式/段落/第幾張（dash 是第幾拍）
// 第三段：卵袋每節裂開一道，裡面透出火光（中間最亮，跟著心跳一明一暗）
const broodRip = (a, b, i, beat) => { const c = Math.abs(a + 0.42 + 0.14 * Math.sin(b * 9 + i * 2) + 0.05 * Math.sin(b * 23)), w = 0.13 * (1 - b * b) * (0.8 + 0.3 * beat); return b < -0.72 || b > 0.66 || c > w * 1.9 ? 0 : cHex(c > w ? '#2a0c10' : c > w * 0.5 ? '#d8502a' : beat > 0.5 ? '#ffe0a0' : '#ff9a4a'); };
function broodBody(g, r, phase, fl, act, down) {
  const [id, st, n] = act.split('/'), k = +(n == null ? st : n), move = id === 'walk' || st === 'dash', t = k / 8, idle = id === 'idle', P0 = n == null ? phase > 2 ? BROOD_POSE.rage : BROOD_POSE.rest : broodPose(id, st, st === 'dash' ? 0 : k), R0 = a => a.map(Math.round);
  const q = new Pix(100, 150, 14), S = r * CFG.VIEW.worldPx, C = h => tone(h, fl), u = v => v * S, bob = move ? (k % 4 < 2 ? 0 : -1) : idle ? Math.round(Math.sin(t * Math.PI) * 0.8) : 0;
  const K = { ...P0, c: R0([P0.c[0], P0.c[1] + bob]), h: R0(P0.h), s: Math.round(P0.s) }, p3 = phase > 2, p2 = phase > 1, sac = C(p3 ? '#5e2428' : p2 ? '#a8645c' : '#b4a488'), beat = 0.5 + 0.5 * Math.sin(t * Math.PI * (p3 ? 6 : p2 ? 4 : 1)); q.dx = 5;   // 待機的動作都用 π 的整數倍，16 張接得回去
  // 一節腳：六隻都同一個畫法（黑邊，只描在身體上面，外圈由 spriteOf 描 → 暗 → 本色 → 靠上或靠左一條亮），不管朝哪邊、後面是肚子還是地，看起來都是同一個顏色
  const stick = (P, c) => { const [x0, y0] = P[0], [x1, y1] = P[P.length - 1], l = Math.hypot(x1 - x0, y1 - y0), k = (y0 - y1) * 0.6 + (x1 - x0) > 0 ? 1 : -1, nx = k * (y1 - y0) / l, ny = -k * (x1 - x0) / l;
    const b0 = q.b.slice(); for (const [col, w, o, add] of [[fl ? c[0] : cHex('#1a120f'), 1, 0, 1], [c[1], 1, 0, 0], [c[2], 0.82, 0.18, 0], [c[3], 0.3, 0.5, 0]]) q.limb(P.map(([x, y, r]) => [x + nx * r * o, y + ny * r * o, r * w + add]), [col, col, col, col, col], { sep: 0 }), add && q.b.forEach((v, i) => { if (!b0[i]) q.b[i] = 0; }); };
  // 撐地的腳：腳根跟著胸口動、腳尖踩在地上，膝蓋照兩節的長度算（取上面那個＝整隻最高點）。[腳根, 腳尖, 大腿長, 小腿長, 走路差幾拍, 粗]；遠側後腳整隻被卵袋擋住，不畫
  const HIND = [[-0.02, -0.66], [-0.72, -1.24], [-0.92, -0.6], [-1.04, 0.02]], LEG = { hind: [HIND[0], HIND[3], 0.91, 1.3, 0.5, 4.2], mid: [[0.3, -0.7], [0.42, 0.12], 0.385, 1.17, 0, 3.8], far: [[0.6, -0.86], [0.8, -0.2], 0.4, 1, 0.5, 3.6] };
  const KNEE = 5;   // 中腳膝蓋最多比腳根前面幾格（站著時就是這個）
  const foot = (x, y, ph) => { if (move) { const p = (k / 8 + ph) % 1, a = 0.22, sw = p >= 0.5; x += sw ? lerp(-a, a, (p - 0.5) * 2) : lerp(a, -a, p * 2); if (sw) y -= Math.sin((p - 0.5) * 2 * Math.PI) * 0.2; } return [x, y]; };
  const leg = key => { const back = key === 'far', [h, f, L1, L2, ph, w] = LEG[key], c = C(back ? '#43332a' : '#5a4438'), a = [u(h[0]) + K.c[0], u(h[1]) + K.c[1]], F = foot(...f, ph), T = K.ft[key === 'hind' ? 0 : back ? 2 : 1], e = [u(lerp(F[0], T[0], K.air)), u(lerp(F[1], T[1], K.air))];
    const l1 = u(L1), l2 = u(L2), dx = e[0] - a[0], dy = e[1] - a[1], d0 = Math.hypot(dx, dy), d = clamp(d0, Math.abs(l2 - l1) + 0.5, l1 + l2 - 0.5), m = (d * d + l1 * l1 - l2 * l2) / (2 * d), v = Math.sqrt(Math.max(0, l1 * l1 - m * m)), ux = dx / d0, uy = dy / d0, pick = [1, -1].map(z => [a[0] + ux * m + z * uy * v, a[1] + uy * m - z * ux * v]), b = pick[0][1] < pick[1][1] ? pick[0] : pick[1];
    if (key === 'mid' && !move && b[0] > a[0] + KNEE) { b[0] = a[0] + KNEE; b[1] = a[1] - Math.sqrt(l1 * l1 - KNEE * KNEE); }   // 身體抬高時膝蓋不能往前滑：會蓋住前腳根，小腿拉長一點沒關係
    const at = z => [a[0] + (b[0] - a[0]) / l1 * z, a[1] + (b[1] - a[1]) / l1 * z], X = (p, z) => [p[0], p[1], z], j = [lerp(b[0], e[0], 0.48) + (key === 'hind' ? -2 : 1.5), lerp(b[1], e[1], 0.48)];
    if (!back) stick([X(a, 5), X(at(6), 4.3)], C('#55364a')); stick([X(back ? a : at(6), 3.4), X(b, w)], c); stick([X(b, w - 0.3), X(j, 3.1), X(e, 1.3)], c);
    if (!back) for (let i = 0; i < 3; i++) { const z = 0.15 + i * 0.28; q.px(Math.round(lerp(j[0], e[0], z) + (key === 'hind' ? -4 : 2)), Math.round(lerp(j[1], e[1], z)), 2, 1, C('#8a6e58')[3]); } };
  // 前腳：腳根接在胸甲上、看得到，只有左邊一點被中腳壓著（中腳的膝蓋不能再往前，會整個蓋住），手臂畫在頭前面；遠側那隻在身體後面、暗一階
  const arm = (back, root) => { const h = back ? [0.8, -0.93] : [0.69, -0.86], a = [u(h[0]) + K.c[0], u(h[1]) + K.c[1]], [b, m, e] = (back ? K.f : K.n).map(([x, y]) => [a[0] + u(x), a[1] + u(y)]), c = C(back ? '#43332a' : '#5a4438'), L = Math.hypot(b[0] - a[0], b[1] - a[1]), at = z => [a[0] + (b[0] - a[0]) / L * z, a[1] + (b[1] - a[1]) / L * z], X = (p, z) => [p[0], p[1], z];
    if (root) return stick([X(a, 4.6), X(at(6), 3.9)], C('#55364a')); stick([X(back ? a : at(5), 2.8), X(b, 3.6)], c); stick([X(b, 3.4), X(m, 2.9), X(e, 0.8)], c);
    if (!back) for (let i = 0; i < 3; i++) { const z = 0.1 + i * 0.28; q.px(Math.round(lerp(m[0], e[0], z) - 3), Math.round(lerp(m[1], e[1], z)), 2, 1, C('#8a6e58')[3]); } };
  arm(1); leg('far');
  // 卵袋：五節，從尾巴往前疊
  q.dy = K.s;
  const seg = (i, z = 1) => { const k = i / 4; return { x: u(-0.18 - k * 1.32), y: u(-0.76) + (i > 2 ? (i - 2) * 3 : 0), w: u(0.52 - 0.1 * k), h: u(0.76 - 0.36 * Math.pow(k, 1.8)) * (1 + 0.02 * z * Math.sin(t * Math.PI - i) * (move ? 0 : 1)) }; };
  for (let i = 4; i >= 0; i--) { const e = seg(i); q.ell(e.x, e.y, e.w, e.h, sac, { n: 0.16, paint: p3 && !fl ? (a, b) => broodRip(a, b, i, beat) : null, tex: (a, b) => (a > 0.55 ? -0.16 : 0) + (Math.abs(Math.sin(b * 7 + a * 3 + i)) < 0.08 ? -0.14 : 0) }); }
  // 卵：每節疊完才畫，放在那節露出來的那一條正中間（左緣到前一節左緣），一顆一顆完整（位置不跟著呼吸動，才不會一下有一下沒有）；露出來不夠寬、會碰到上下邊或胸甲的不放
  const lx = (e, Y) => { const v = (Y - e.y) / e.h; return Math.abs(v) < 1 ? e.x - e.w * Math.sqrt(1 - v * v) : null; };
  const legD = (X, Y) => { let d = 1e9; for (let k = 0; k < 3; k++) { const [ax, ay] = HIND[k], [bx, by] = HIND[k + 1], vx = bx - ax, vy = by - ay, h = clamp(((X / S - ax) * vx + (Y / S - ay) * vy) / (vx * vx + vy * vy), 0, 1); d = Math.min(d, Math.hypot(X - u(ax + vx * h), Y - u(ay + vy * h))); } return d; };   // 離近側後腳（站著時）多遠：會被腳壓到的卵往旁邊挪，挪不開就不放
  if (!fl) for (let i = 4; i >= 0; i--) { const e = seg(i, 0), f = i ? seg(i - 1, 0) : { x: u(0.25), y: u(-1.05), w: u(0.56), h: u(0.64) }, n = i > 2 ? 3 : 4;
    for (let j = 0; j < n; j++) { const Y = e.y + e.h * (-0.52 + (j + 0.5 * (i & 1)) * 1.24 / (n - 0.5)), A0 = lx(e, Y), B0 = lx(f, Y), R1 = hash2(i, j, 11) > 0.45 ? 4.4 : 3.2; if (A0 == null) continue;
      const lo = Math.max(A0, lx(e, Y - R1) ?? 1e9, lx(e, Y + R1) ?? 1e9), hi = Math.min(B0 ?? 1e9, lx(f, Y - R1) ?? 1e9, lx(f, Y + R1) ?? 1e9, u(i ? -0.36 : -0.12)); if (hi - lo < R1 * 2 + 2) continue;
      const mid = (lo + hi) / 2, X0 = [0, -2, 2, -4, 4, -6, 6].map(o => Math.round(mid + o)).find(x => x - R1 >= lo + 1 && x + R1 <= hi - 1 && legD(x, Y) > R1 + 7); if (X0 == null) continue;
      const Y0 = Math.round(Y), lit = hash2(i, j, 5) > 0.55 ? beat : 0.15, K = [p2 ? '#5a2228' : '#5e5a3c', p2 ? '#8a2e30' : '#7a7a40', lit > 0.5 ? (p2 ? '#ff8a6a' : '#e8e08a') : p2 ? '#c8504a' : '#a8a45a'].map(cHex);
      q.shape(X0 - R1, Y0 - R1 * 1.2, X0 + R1, Y0 + R1 * 1.2, (X, Y) => { const d = Math.hypot(X - X0, (Y - Y0) * 0.84) / R1; return d > 1 ? 0 : K[d > 0.74 ? 0 : d > 0.42 ? 1 : 2]; }, 0); } }
  q.px(u(-1.1), u(-1.32), 9, 1, '#efe4cc').px(u(-1.22), u(-1.28), 5, 1, '#efe4cc').px(u(-0.55), u(-1.42), 8, 1, '#efe4cc');
  q.dy = K.c[1]; q.dx = 5 + K.c[0];
  // 胸：三片甲、背刺
  for (const [x, y, l] of [[-0.02, -1.62, 9], [0.22, -1.74, 11], [0.46, -1.78, 9]]) q.limb([[u(x), u(y) + 6, 3], [u(x) - 4, u(y) - l + 3, 0.8]], C('#6e4a5c'));
  q.ell(u(0.25), u(-1.05), u(0.56), u(0.64), C(p3 ? '#34161e' : '#4a2c3e'), { n: 0.18, paint: p3 && !fl ? (a, b) => (mod(b * 2.4 + a * a * 0.5 + 0.2, 1) < 0.11 ? cHex(beat > 0.5 ? '#ff8a4a' : '#c8402a') : 0) : null, tex: (a, b) => (mod(b * 2.4 + a * a * 0.5 + 0.2, 1) < 0.13 ? -0.42 : 0) + (mod(b * 2.4 + a * a * 0.5 + 0.2, 1) > 0.82 ? 0.14 : 0) });
  q.dy = 0; q.dx = 5; arm(0, 1); leg('mid'); leg('hind');
  q.dy = K.c[1]; q.dx = 5 + K.c[0];
  // 頭、大顎（蓄力時張開）
  const jaw = Math.round(4 + (move ? 0 : Math.sin(t * Math.PI * 3) * 1.4) + K.j), hx = u(0.8) + K.h[0], hy = u(-1.55) + K.h[1], bone = C('#c8b090');
  q.limb([[hx + u(0.2), hy - 4, 4], [hx + u(0.56), hy - 7 - jaw, 3.6], [hx + u(0.86), hy - 1 - jaw * 0.5, 1]], bone, { l: -0.15 });
  q.ell(hx, hy, u(0.44), u(0.4), C(p3 ? '#2a121a' : '#36202e'), { n: 0.16, tex: (a, b) => (b < -0.35 && Math.abs(a) < 0.1 ? -0.3 : 0) }); q.limb([[hx - 6, hy - u(0.32), 2.2], [hx - 14, hy - u(0.46), 1.6], [hx - 26, hy - u(0.44), 0.7]], C('#5a3a4a')).limb([[hx + 4, hy - u(0.34), 2.2], [hx + 1, hy - u(0.5), 1.6], [hx - 10, hy - u(0.54), 0.7]], C('#5a3a4a'));
  q.limb([[hx + u(0.26), hy + 9, 4.4], [hx + u(0.6), hy + 13 + jaw, 3.8], [hx + u(0.88), hy + 5 + jaw * 0.5, 1]], bone); for (let i = 0; i < 3; i++) q.px(hx + u(0.46) + i * 4, hy + 8 + jaw * 0.7 - i, 2, 2, bone[4]);
  const ec = p3 ? '#fff0c8' : p2 ? '#ff5a4a' : '#ffd84d'; for (const [x, y, n] of [[4, -7, 3], [10, -6, 3], [15, -3, 2], [7, -1, 2], [1, -1, 2]]) q.eye(Math.round(hx + x), Math.round(hy + y), ec, n, down);
  q.dy = 0; q.dx = 5; arm(0, 0); q.to(g);
}
const bossSprite = (r, phase, fl, act, down) => spriteOf(`B|${r}|${phase}|${fl ? 1 : 0}${down ? 1 : 0}|${act}`, r * 2.2, g => broodBody(g, r, phase, fl, act, down), { frame: frameBox(FRAME.boss) });
// 現在該畫哪一張。走路的拍子照畫面上走了多遠算（s.go），停下來就回待機
const BroodGait = { x: null, y: 0, go: 0, still: 9 };
const broodDown = t => 'down/down/' + Math.min(Math.floor(t * BROOD_FPS + 1e-6), 37);   // 倒下 t 秒時哪一張
function broodAct(b, v, dt, down) {
  const G = BroodGait, far = G.x == null ? 0 : Math.hypot(v.x - G.x, v.y - G.y); G.x = v.x; G.y = v.y; if (far < 60) G.go += far; G.still = far > 0.2 ? 0 : G.still + dt;
  const beat = Math.floor(G.go / BROOD_STEP * 8) % 8, m = b.m, dn = BossDaze.fallT(b); if (dn >= 0) return broodDown(dn); if (down) return 'idle/0';
  if (m && BROOD_ACT[m.id] && BROOD_ACT[m.id][m.st]) { const L = BROOD_ACT[m.id][m.st]; return `${m.id}/${m.st}/${m.st === 'dash' ? Math.floor(m.t * 24) % 8 : Math.min(Math.floor(m.t * BROOD_FPS + 1e-6), Math.ceil(L[L.length - 1][0] * BROOD_FPS))}`; }
  return G.still < 0.12 ? 'walk/' + beat : 'idle/' + animF(8, 16);
}
// 集氣的光：在嘴巴（兩片大顎中間），跟著頭動
const broodMouth = act => { const [id, st, n] = act.split('/'), P = n == null ? BROOD_POSE.rest : broodPose(id, st, +n), S = 54 * CFG.VIEW.worldPx; return [Math.round(1.45 * S + 5 + P.c[0] + P.h[0]), Math.round(-1.38 * S + P.c[1] + P.h[1])]; };
const broodAct0 = b => b.m.id + '/' + b.m.st + '/' + Math.min(Math.floor(b.m.t * BROOD_FPS + 1e-6), b.m.id === 'jet' ? 12 : 22);
// 蟲母會用到的每一張：待機 16、走路 8、每招每一段（broodAct 編的號碼）
const BROOD_ACTS = [...Array(16).keys()].map(i => 'idle/' + i).concat([...Array(8).keys()].map(i => 'walk/' + i), Object.entries(BROOD_ACT).flatMap(([id, S]) => Object.entries(S).flatMap(([st, L]) => Array.from({ length: st === 'dash' ? 8 : Math.ceil(L[L.length - 1][0] * BROOD_FPS) + 1 }, (_, i) => `${id}/${st}/${i}`))));
const wormTrail = [];   // 頭走過的路，身體一節一節跟著
// 王的圖一張要 2～9 毫秒：這層開始、還沒開打的時候一幀做一張先放著，王出場才不會頓
const Warm = {
  kind: null, list: [],
  step() {
    if (W.boss || W.enemies.length || !BOSSES[Run.boss]) return;
    const kind = Run.boss, r = BOSSES[kind].r;
    if (kind !== this.kind) {
      this.kind = kind; this.list = [];
      if (kind === 'worm') this.list = wormWarm();
      else if (kind === 'king') this.list = kingWarm();
      else if (kind === 'golem') this.list = golemWarm();
      else if (kind === 'priest') { for (const fl of [false, true]) for (const p of [1, 2, 3]) for (const a of ['rest', 'blow', 'fall']) this.list.push(() => priestSprite(p, fl, a)); }
      else if (kind === 'queen') { for (const fl of [false, true]) for (const p of [1, 2, 3]) for (const a of QUEEN_ACTS) this.list.push(() => queenSprite(r, p, fl, a, a.startsWith('d'))); }
      else for (const fl of [false, true]) for (const p of [1, 2, 3]) for (const a of BROOD_ACTS) this.list.push(() => bossSprite(r, p, fl, a, false));   // 被打閃白的也先做：打的時候才做會頓
    }
    if (this.list.length) this.list.shift()();
  },
};
// ---------- 另外五個角色的 5 級、10 級外觀（接在 LOOK_UP、LOOK_WPN 後面） ----------
Object.assign(LOOK_COL, {
  alch: [null, { body: '#2c5a3e', trim: '#183424', hat: '#1f4a30' }, { body: '#22301f', trim: '#131c12', hat: '#1c2a1a' }],
  guard: [null, { body: '#8e8a90', trim: '#3e4658', hat: '#ccc8c4' }, { body: '#5c626e', trim: '#262c3a', hat: '#6e7684' }],
  gunner: [null, { body: '#4e5a66', trim: '#2c3640', hat: '#4a3a2e' }, { body: '#2e4458', trim: '#1a2836', hat: '#26384a' }],
  medic: [null, { body: '#ece4d0', trim: '#a88a48', hat: '#f6eeda' }, { body: '#f3ecdc', trim: '#c89a3c', hat: '#fbf4e2' }],
  digger: [null, { body: '#6a5a38', trim: '#3a3020', hat: '#80683a' }, { body: '#3c362c', trim: '#221e18', hat: '#4a4234' }],
});
const LK_TOX = '#7ed04a', LK_TOX_HI = '#d8f59a', LK_ICE = '#8fd0f0', LK_ICE_HI = '#e4f8ff', LK_BONE = '#d8ccb4', LK_SOULB = '#9ac4e8', LK_SOULB_HI = '#e8f4ff';
const iceShard = (q, x, y, u, v, w = 2.4) => { const dx = u - x, dy = v - y, l = Math.hypot(dx, dy) || 1, nx = -dy / l * w, ny = dx / l * w; q.poly([[x + nx, y + ny], [x + dx * 0.6 + nx * 0.7, y + dy * 0.6 + ny * 0.7], [u, v], [x - nx, y - ny]], tone(LK_ICE), { n: 0.02, tex: a => (a < 0 ? 0.24 : -0.1) }); };
Object.assign(LOOK_UP, {
  // 祕術師：5 級背一個大毒瓶、尖帽拉高掛綠邊；10 級鳥嘴面具、破帽、兩支冒綠光的管子
  flask: {
    cape(q, L, top, by, step, back, c) {
      const w = step * 1.2;
      if (L.t === 1) { q.poly([[-7, top + 6], [2, top + 6], [0, by + 5], [-12 - w, by + 5]], tone('#1f4230'), { n: 0.14 }).limb([[-12 - w, by + 5, 0.7], [0, by + 5, 0.7]], tone(LK_TOX), { sep: 0 }); }
      else for (const [x, y] of [[-17 - w, by + 2], [-12 - w * 0.5, by + 6], [-5, by + 6]]) q.poly([[-8, top + 4], [3, top + 6], [x + 7, y - 2], [x, y], [x + 1, y - 5]], tone('#1a2618'), { n: 0.16 });
      const jar = (x, y, r, h) => { const g = tone('#3e5a40'), li = tone('#5fae3c'); q.poly([[x - r, y - h], [x + r, y - h], [x + r, y + h], [x - r, y + h]], g, { n: 0, paint: (u, v, X, Y) => (v > 0.24 && Math.abs(u) < 0.72 ? li[v < 0.34 ? 4 : hash2(Math.floor(X), Math.floor(Y), 3) > 0.84 ? 4 : v > 0.8 ? 1 : 2] : 0) }).px(x - r, y - h - 2, r * 2, 2, '#6a4a2c').px(x - r, y - h - 2, r * 2, 1, '#a8803c').px(x - r + 1, y - h + 1, 1, 4, '#d8e8d0'); };
      if (L.t === 1) jar(-12, top + 6, 4, 7); else { jar(-17, top + 5, 3, 8); jar(-10.5, top + 2, 3, 9); }
    },
    body(q, L, top, by, step, back, c) {
      if (L.t === 1) { if (!back) for (const x of [-4, 0, 4]) q.px(x, top + 7, 2, 1, LK_TOX).px(x, top + 11, 2, 1, '#4a8a34'); return; }
      const sc = pTone(c); q.poly([[-9, top + 1], [9, top + 1], [11, top + 8], [5, top + 7], [2, top + 11], [-3, top + 8], [-8, top + 12], [-11, top + 7]], sc, { n: 0.05, tex: (u, v) => 0.12 - 0.3 * (v > 0.8) });   // 破披肩＝玩家顏色
      if (!back) q.px(-1, top + 2, 3, 3, '#a8843c').px(0, top + 3, 1, 1, LK_TOX_HI);
    },
    under(q, L, y, back) {},
    head(q, L, y, back) {
      const H = tone(L.hat);
      if (L.t === 1) { q.poly([[-6, y - 4], [-4, y - 11], [-1, y - 16], [-8, y - 20], [3, y - 19], [6, y - 11], [6, y - 4]], H, { n: 0.08 }); q.px(-6, y - 7, 12, 2, '#3f7a2c').px(-6, y - 7, 12, 1, LK_TOX); q.ell(0, y - 3.4, 13, 2.8, H, { n: 0.08 }); if (!back) { q.px(0, y - 1, 3, 3, '#8a683c').px(4, y - 1, 3, 3, '#8a683c').px(1, y, 1, 1, LK_TOX_HI).px(5, y, 1, 1, LK_TOX_HI).px(1, y - 1, 2, 1, LK_TOX).px(5, y - 1, 2, 1, LK_TOX); } }
      else {
        q.poly([[-6, y - 4], [-5, y - 12], [-10, y - 17], [-17, y - 14], [-13, y - 20], [-4, y - 21], [5, y - 13], [6, y - 4]], H, { n: 0.14 }); q.px(-6, y - 7, 12, 2, '#5a4c34').px(-6, y - 7, 12, 1, '#a8843c').px(1, y - 8, 3, 3, LK_TOX).px(1, y - 8, 1, 1, LK_TOX_HI); q.poly([[-15, y - 2], [-12, y - 5], [12, y - 5], [15, y - 1], [9, y - 2], [4, y - 1], [-4, y - 2], [-9, y]], H, { n: 0.12 });
        if (!back) { const B = tone(LK_BONE); q.ell(1, y + 1, 5.8, 4.8, B, { n: 0.05 }).poly([[2, y - 1], [8, y], [14, y + 4], [16, y + 8], [10, y + 6], [3, y + 5]], B, { n: 0.05 }); q.px(1, y - 1, 4, 4, '#2a2418').px(2, y, 2, 2, LK_TOX).px(2, y, 1, 1, LK_TOX_HI).px(9, y + 3, 3, 1, '#6a5c48'); }   // 鳥嘴
      }
    },
    dash(q, top, by, back) { for (const s of [-1, 1]) q.poly([[s * 4 - 3, -5], [s * 4 + 3, -5], [s * 4 + 4, 0], [s * 4 - 3, 0]], tone('#5fae3c'), { n: 0.1 }); for (const [x, y, h] of [[-10, 2, 3], [-7, 4, 2], [-13, 4, 2], [1, 3, 2], [9, 3, 2]]) q.px(x, y - h, 3, h, LK_TOX).px(x, y - h, 1, 1, LK_TOX_HI); },   // 靴子泡著毒、後面滴
  },
  // 守墓騎士：5 級盔上兩片鐵翼、藍披風；10 級背後一塊墓碑、王冠一樣的盔、藍白魂光
  shield: {
    cape(q, L, top, by, step, back, c) {
      const w = step * 1.2;
      if (L.t === 1) { q.poly([[-8, top + 1], [3, top + 1], [0, by + 5], [-14 - w, by + 5]], tone('#3a4c78'), { n: 0.12 }).limb([[-14 - w, by + 5, 0.8], [0, by + 5, 0.8]], tone('#c8c4be'), { sep: 0 }); return; }
      q.poly([[-7, top + 3], [4, top + 3], [1, by + 5], [-16 - w, by + 5]], pTone(c), { n: 0.08, tex: (u, v) => (v > 0.88 ? -0.3 : 0.04) });   // 整片披風＝玩家顏色
      const S = tone('#6a6e78'); q.poly([[-17, top + 9], [-17, top - 10], [-14, top - 16], [-8, top - 18], [-3, top - 14], [-3, top + 9]], S, { n: 0.22 }); q.px(-13, top - 10, 5, 1, LK_SOULB).px(-11, top - 12, 1, 9, LK_SOULB).px(-11, top - 12, 1, 3, LK_SOULB_HI).px(-13, top + 2, 5, 1, LK_SOULB).px(-13, top + 5, 4, 1, '#5f86ac');   // 背一塊墓碑
    },
    body(q, L, top, by, step, back, c) {
      const S = tone(L.t > 1 ? '#7a828e' : '#b4b0ac'), z = L.t > 1 ? 1 : 0;
      for (const d of [-1, 1]) { q.ell(d * (8.6 + z), top + 3, 4.6 + z, 4 + z * 0.6, S, { n: z ? 0.18 : 0.06 }); q.limb([[d * (5 + z), top + 6, 0.7], [d * (12.4 + z), top + 5, 0.7]], tone(z ? LK_SOULB : GOLD_T), { sep: 0 }); }
      const sk = pTone(c); q.ell(0, top + 2.4, 7.6 + z * 0.6, 3.8, sk, { n: 0.05, tex: (u, v, X) => 0.2 + (mod(X + v * 2, 5) < 1 ? -0.3 : 0) }); if (!z) q.poly([[-8, top + 3], [-4.6, top + 3], [-6, by + 1], [-10, by]], sk, { tex: () => 0.04 });
    },
    under(q, L, y, back) {
      if (L.t === 1) for (const d of [-1, 1]) for (const [i, u, v] of [[0, 15, -13], [1, 15.5, -8], [2, 13.5, -4]]) q.poly([[d * 6, y - 5 + i * 2], [d * u, y + v], [d * (u - 3), y + v + 5], [d * 6, y - 1 + i * 2]], tone('#dcd8d0'), { n: 0.04 });   // 鐵翼
    },
    head(q, L, y, back) {
      if (L.t === 1) { q.px(-1, y - 9, 2, 8, GOLD_T).px(-1, y - 9, 1, 8, GOLD_HI); if (!back) q.px(-3, y - 3, 11, 1, GOLD_HI); return; }
      const S = tone('#8a92a0'); for (const [x, h] of [[-7, 6], [-3.5, 9], [0.5, 12], [4.5, 9], [7.5, 6]]) q.poly([[x - 2, y - 5], [x, y - 7 - h], [x + 2, y - 5]], S, { n: 0.06 }); q.px(-8, y - 6, 17, 3, '#5a6270').px(-8, y - 6, 17, 1, '#c4cad4').px(0, y - 6, 3, 3, LK_SOULB).px(0, y - 6, 1, 1, LK_SOULB_HI);   // 尖冠
      if (!back) q.px(-1, y - 1, 9, 3, '#0c1018').px(2, y - 1, 2, 2, LK_SOULB).px(6, y - 1, 2, 2, LK_SOULB).px(2, y - 1, 1, 1, LK_SOULB_HI).px(6, y - 1, 1, 1, LK_SOULB_HI);
    },
    dash(q, top, by, back) { const S = tone('#a8a29a'), x = -13, y = top + 9; q.shape(x - 6, y - 8, x + 6, y + 9, (X, Y) => { const v = Y - y, h = v < 1 ? 5.6 : 5.6 * Math.sqrt(Math.max(0, 1 - ((v - 1) / 8) ** 2)), e = Math.abs(X - x); if (v < -7 || e > h) return 0; return e > h - 1.4 || v < -5.6 ? S[4] : Math.abs(X - x) < 1.1 || Math.abs(v + 1) < 1 ? cHex('#5a7aa0') : S[2]; }); },   // 背後多一面小盾
  },
  // 盜墓遊俠：5 級毛領披肩、帽上長羽、背後一把箭；10 級整頂帽結冰、冰柱、發光的眼
  bow: {
    cape(q, L, top, by, step, back, c) {
      const w = step * 1.2, C = tone(L.t > 1 ? '#22384c' : '#3a4854');
      q.poly([[-7, top + 2], [2, top + 2], [-2, by + 4], [-13 - w, by + 2]], C, { n: 0.14 }); if (L.t > 1) for (const [x, y] of [[-12 - w, by + 1], [-8 - w * 0.6, by + 3], [-4, by + 3]]) iceShard(q, x, y - 2, x - 1, y + 4, 1.6);
      q.poly([[-13, top - 3], [-7, top - 5], [-4, top + 9], [-10, top + 11]], tone('#5a3e28'), { n: 0.08 }); for (const [x, y] of [[-15, -11], [-12, -13], [-9, -12]]) { q.limb([[x + 3, top - 3, 0.6], [x, top + y + 2, 0.6]], tone('#b8a47c'), { sep: 0 }); if (L.t > 1) iceShard(q, x + 0.6, top + y + 3, x - 0.6, top + y - 3, 1.8); else q.px(x - 1, top + y, 3, 3, LK_ICE).px(x - 1, top + y, 1, 2, LK_ICE_HI); }
    },
    body(q, L, top, by, step, back, c) {
      if (L.t === 1) { for (let i = 0; i < 6; i++) q.ell(-7.5 + i * 3, top + 5.4 + (i % 2), 2.4, 2, tone('#cfd8dc'), { n: 0.2 }); }
      else for (const d of [-1, 1]) { iceShard(q, d * 7, top + 5, d * 14, top - 5, 2.6); iceShard(q, d * 8, top + 6, d * 16, top + 1, 2.2); }
      const sk = pTone(c); q.ell(0, top + 2, 8, 3.4, sk, { n: 0.05, tex: (u, v, X) => 0.2 + (mod(X + v * 2, 5) < 1 ? -0.3 : 0) }); if (L.t > 1) q.limb([[-6, top + 2, 2.4], [-13, top + 5 + step, 2.2], [-19, top + 4 - step, 1.5], [-22, top + 7 + step, 0.7]], sk);
    },
    under(q, L, y, back) { if (L.t === 1) q.limb([[-4, y - 7, 1.4], [-10, y - 14, 2.2], [-16, y - 15, 1.8], [-20, y - 11, 0.7]], tone('#dfe8ea')); },
    head(q, L, y, back) {
      const H = tone(L.hat); if (L.t === 1) { q.ell(0, y - 3.6, 14, 2.8, H, { n: 0.1 }); q.px(-6, y - 7, 12, 2, '#4a86a4').px(-6, y - 7, 12, 1, LK_ICE); return; }
      for (const [x, u, h] of [[-4, -6, 10], [1, 1, 13], [5, 8, 9]]) iceShard(q, x, y - 8, u, y - 9 - h, 2.6); q.ell(0, y - 3.6, 15, 3, H, { n: 0.1 }); q.px(-14, y - 5, 28, 1, LK_ICE).px(-6, y - 7, 12, 2, '#6ab4dc').px(-6, y - 7, 12, 1, LK_ICE_HI); for (const [x, h] of [[-13, 5], [-9, 3], [10, 4], [13, 5]]) iceShard(q, x, y - 2, x, y - 1 + h, 1.4);
      if (!back) q.poly([[-4, y + 1], [6.6, y + 0.6], [4, y + 6.5], [-2, y + 6.5]], tone('#22384c'), { n: 0.04 }).px(1, y - 1, 2, 2, LK_ICE_HI).px(5, y - 1, 2, 2, LK_ICE_HI).px(0, y, 4, 1, LK_ICE).px(4, y, 3, 1, LK_ICE);
    },
    dash(q, top, by, back) { for (const [x, y, u, v] of [[-9, 8, -20, 4], [-9, 11, -21, 11], [-8, 14, -19, 18]]) { q.limb([[x, top + y, 0.6], [u + 3, top + v, 0.6]], tone('#b8a47c'), { sep: 0 }); iceShard(q, u + 4, top + v, u - 1, top + v, 1.6); } },   // 腰後三支朝後的冰箭
  },
  // 驅魔神官：5 級高冠金邊、寬金帶；10 級頭後一圈大光輪、金肩、長袍拖地
  scepter: {
    cape(q, L, top, by, step, back, c) {
      const w = step * 1.2; q.poly([[-7, top + 1], [3, top + 1], [1, by + 5], [-12 - w - (L.t > 1 ? 3 : 0), by + 5]], tone(L.t > 1 ? '#e8dcc0' : '#cfc4a8'), { n: 0.08 }).limb([[-12 - w - (L.t > 1 ? 3 : 0), by + 5, 0.9], [1, by + 5, 0.9]], tone(GOLD_T), { sep: 0 });
      q.poly([[-6.5, by - 4], [6.5, by - 4], [9, by + 5], [-8, by + 5]], tone(L.body), { n: 0.06 }).limb([[-8, by + 5, 0.7], [9, by + 5, 0.7]], tone(GOLD_T), { sep: 0 });   // 袍子到腳踝
    },
    body(q, L, top, by, step, back, c) {
      const sk = pTone(c), G = tone(GOLD_T);
      if (L.t === 1) { if (!back) q.px(-8, top + 6, 16, 2, GOLD_T).px(-8, top + 6, 16, 1, GOLD_HI); for (const d of [-1, 1]) q.ell(d * 7.6, top + 4, 3.2, 3, G, { n: 0.04 }); }
      else for (const d of [-1, 1]) { q.poly([[d * 4, top + 1], [d * 14, top - 2], [d * 15, top + 3], [d * 7, top + 8]], G, { n: 0.05 }); q.px(d * 10 - 1, top + 1, 2, 2, '#fff0c0'); }
      q.ell(0, top + 2, 8, 3.4, sk, { n: 0.05, tex: (u, v, X) => 0.2 + (mod(X + v * 2, 5) < 1 ? -0.3 : 0) });
      if (L.t > 1) { q.poly([[-3.4, top + 4], [3.4, top + 4], [3.8, by + 4], [0, by + 2], [-3.8, by + 4]], sk, { n: 0.05 }); if (!back) q.px(0, top + 7, 1, 7, '#fff0c0').px(-2, top + 9, 5, 1, '#fff0c0'); }   // 聖帶＝玩家顏色
      else q.poly([[-8, top + 2], [-5, top + 2], [-6, by + 2], [-10, by + 1]], sk, { tex: () => 0.04 });
    },
    under(q, L, y, back) {
      // 5 級：帽子後面兩條垂帶；10 級：光輪
      if (L.t < 2) { for (const [u, v] of [[-13, 3], [-17, -3]]) q.limb([[-6, y - 6, 1.8], [u + 3, y + v - 4, 2], [u, y + v + 5, 1.6]], tone('#efe4c8'), { n: 0.04 }).px(u - 2, y + v + 4, 4, 2, GOLD_HI); return; } const G = tone('#e0b050'); q.shape(-18, y - 20, 18, y + 16, (X, Y) => { const d = Math.hypot(X, Y - y + 3), a = Math.atan2(Y - y + 3, X), k = mod(a / TAU * 12, 1); return d < 14.4 && d > 11.8 ? G[Y < y - 6 ? 4 : 3] : d < 17.6 && d >= 14.4 && Math.abs(k - 0.5) < 0.17 * (17.8 - d) / 2 ? G[3] : 0; });   // 光輪
    },
    head(q, L, y, back) {
      const H = tone(L.hat), z = L.t > 1 ? 2 : 0; q.poly([[-7.4, y - 2.4], [-8, y - 11], [-3 , y - 18 - z], [0, y - 19 - z], [3, y - 18 - z], [8, y - 11], [7.4, y - 2.4]], H, { n: 0.05 }); q.px(-8, y - 5, 16, 3, '#a87e30').px(-8, y - 5, 16, 1, GOLD_HI).limb([[-7.6, y - 11, 0.6], [0, y - 19 - z, 0.6], [7.6, y - 11, 0.6]], tone('#d8ae4c'), { sep: 0 }); q.px(0, y - 16 - z, 1, 10 + z, '#c8963a').px(-3, y - 13, 7, 1, '#c8963a'); if (z) q.px(-1, y - 14, 3, 3, '#fff0c0');
      if (z && !back) q.px(0, y - 1, 3, 2, '#7a5a20').px(4, y - 1, 3, 2, '#7a5a20').px(1, y - 1, 2, 1, '#ffe8a0').px(5, y - 1, 2, 1, '#ffe8a0');
    },
    dash(q, top, by, back) { for (const s of [-1, 1]) q.poly([[s * 4 - 3, -5], [s * 4 + 3, -5], [s * 4 + 4, 0], [s * 4 - 3, 0]], tone('#e8c878'), { n: 0.03 }); for (const [x, y] of [[-12, -3], [-15, -9], [-10, -13], [11, -4], [14, -10]]) q.px(x, y - 1, 1, 3, '#fff6dc').px(x - 1, y, 3, 1, '#fff6dc'); },   // 靴子發光、旁邊飄光點
  },
  // 掘墓人：5 級頭燈＋一大包工具；10 級戴野獸頭骨、背一具小棺材
  shovel: {
    cape(q, L, top, by, step, back, c) {
      if (L.t === 1) { q.limb([[-17, top - 9, 1], [-7, by - 2, 1]], tone('#6a4a2c')).poly([[-23, top - 5], [-17, top - 12], [-9, top - 11], [-16, top - 8]], tone('#8e8a82'), { n: 0.05 }); q.ell(-10, top + 7, 6.4, 7.6, tone('#7a5a34'), { n: 0.12 }); q.ell(-10, top - 1, 6, 2.6, tone('#b09a6c'), { n: 0.1, tex: (u, v, X) => stripes(X, 0.4, 0.3, -0.2) }); q.px(-14, top + 6, 8, 2, '#33221a'); return; }   // 十字鎬＋背包
      const W = tone('#5e4028'); q.poly([[-19, top - 6], [-15, top - 16], [-7, top - 16], [-3, top - 6], [-6, by + 3], [-16, by + 3]], W, { n: 0.12, tex: u => (Math.abs(Math.abs(u) - 0.45) < 0.07 ? -0.35 : 0) }); q.px(-12, top - 11, 2, 11, '#c8bca4').px(-15, top - 8, 8, 2, '#c8bca4'); for (const y of [-2, 11]) q.limb([[-18, top + y, 0.7], [-4, top + y, 0.7]], tone('#8e8a82'), { sep: 0 });   // 棺材
    },
    body(q, L, top, by, step, back, c) {
      const sk = pTone(c);
      if (L.t === 1) { if (!back) q.limb([[7, top + 3, 1.1], [-6, by - 4, 1.1]], tone('#4a3020')); q.px(-6, top + 8, 3, 2, '#a8843c'); }
      else { for (const d of [-1, 1]) { q.ell(d * 9, top + 4, 4.4, 4, tone('#6a5c48'), { n: 0.24 }); q.poly([[d * 8, top + 1], [d * 14, top - 5], [d * 12, top + 4]], tone(LK_BONE), { n: 0.03 }); } q.poly([[-4.6, top + 8], [4.6, top + 8], [6, by + 3], [0, by + 5], [-6, by + 3]], sk, { n: 0.05, tex: (u, v) => (v > 0.9 ? -0.3 : 0.04) }); }   // 圍裙＝玩家顏色
      q.ell(0, top + 2, 8, 3.6, sk, { n: 0.05, tex: (u, v, X) => 0.2 + (mod(X + v * 2, 5) < 1 ? -0.3 : 0) });
    },
    under(q, L, y, back) { if (L.t > 1) for (const d of [-1, 1]) q.limb([[d * 5, y - 8, 2.2], [d * 12, y - 12, 1.8], [d * 17, y - 9, 1.2], [d * 18, y - 5, 0.6]], tone('#b8a888')); },
    head(q, L, y, back) {
      if (L.t === 1) { q.px(-8, y - 6, 16, 3, '#4a3020').px(-8, y - 6, 16, 1, '#6a4a2c'); if (!back) q.ell(4.5, y - 6, 3.8, 3.6, tone('#a8843c'), { n: 0.02 }).px(3, y - 8, 4, 4, '#ffd070').px(3, y - 8, 2, 2, '#fff6dc'); return; }   // 頭燈
      const B = tone(LK_BONE); q.poly([[-7.6, y - 2], [-7, y - 9], [-1, y - 12], [6, y - 10], [9, y - 5], [13, y - 1], [12, y + 2], [6, y + 1], [3, y - 1], [-3, y - 1]], B, { n: 0.12 }); if (!back) { q.px(3, y - 7, 4, 3, '#1c1512').px(11, y - 2, 2, 2, '#1c1512').px(4, y - 6, 1, 1, '#ffbe5a'); for (const x of [6, 8, 10]) q.px(x, y + 1, 1, 3, '#f3e6cc'); q.px(1, y + 1, 2, 2, '#ffbe5a').px(5, y + 2, 2, 1, '#ffbe5a'); } else q.px(-1, y - 11, 1, 9, '#8a7c66');   // 獸骨
    },
    dash(q, top, by, back) { for (const s of [-1, 1]) { q.poly([[s * 4 - 3, -6], [s * 4 + 3, -6], [s * 4 + 4, -2], [s * 4 - 3, -2]], tone('#8e8a82'), { n: 0.08 }); for (const i of [-1, 1]) q.poly([[s * 4 + i * 2 - 1, -3], [s * 4 + i * 2 + 2, -3], [s * 4 + i * 2 + 3, 4]], tone(LK_BONE), { n: 0 }); } for (const [x, y, w] of [[-14, 1, 4], [-11, 3, 3], [10, 2, 4]]) q.px(x, y, w, 2, '#7a5c3a').px(x, y, w, 1, '#b08a5c'); },   // 靴子套鐵爪、旁邊翻起土
  },
});
Object.assign(LOOK_WPN, {
  flask(q, p, L, fr) { const x = 9 + p; if (L.t > 1) { q.px(x - 5, -1, 1, 3, '#a8843c').px(x + 4, -1, 1, 3, '#a8843c').px(x - 2, -10, 5, 2, LK_BONE).px(x - 1, -12, 3, 2, LK_BONE); } if (L.nt) for (const [u, v] of [[[0, -13], [3, -16], [-2, -18]], [[1, -14], [-2, -16], [2, -20]], [[-1, -13], [2, -18], [-3, -21]]][fr]) q.px(x + u, v, 2, 2, LK_TOX).px(x + u, v, 1, 1, LK_TOX_HI); },
  shield(q, p, L, fr, a, pull, c) {
    const d = 6.4 + p, x = Math.round(Math.cos(a) * d), y = Math.round(Math.sin(a) * d * 0.7 + 2.6);
    if (L.t === 1) q.px(x - 8, y - 10, 16, 1, GOLD_HI).px(x - 8, y - 9, 1, 11, GOLD_T).px(x + 7, y - 9, 1, 11, GOLD_T);
    if (L.t > 1) { const S = tone('#6a6e78'); q.poly([[x - 9, y + 13], [x - 9, y - 9], [x - 6, y - 14], [x, y - 16], [x + 6, y - 14], [x + 9, y - 9], [x + 9, y + 13]], S, { n: 0.24 }); q.px(x - 1, y - 11, 2, 14, LK_SOULB).px(x - 4, y - 7, 8, 2, LK_SOULB).px(x - 1, y - 11, 1, 5, LK_SOULB_HI).px(x - 5, y + 6, 10, 1, '#5f86ac').px(x - 4, y + 9, 8, 1, '#5f86ac'); }   // 盾＝墓碑
    if (L.nt) { const H = ['#ffffff', '#cfe4f6', '#9ac4e8'][fr]; for (const [u, v, w, h] of [[-6, -6, 1, 3], [-5, -3, 1, 3], [-4, 0, 2, 1], [-3, 1, 1, 4], [3, 1, 1, 3], [4, -2, 1, 3], [5, -5, 1, 3], [2, 4, 1, 4]]) q.px(x + u, y + v, w, h, H); }   // 裂紋發白光＝存著的傷害
  },
  bow(q, p, L, fr, a, pull) { const x = 5 - p * 0.4, cx = x - 4; if (L.t > 1) { for (const s of [-1, 1]) for (const [t, l] of [[0.35, 5], [0.7, 6], [1.05, 7]]) iceShard(q, cx + Math.cos(t) * 15, s * Math.sin(t) * 15, cx + Math.cos(t) * (15 + l), s * Math.sin(t) * (15 + l) + s * 2, 1.8); }
    if (L.nt) { const sx = x - 2.5 - p - pull * 11.5; q.px(sx + 6 + fr * 3, -1, 6, 1, LK_ICE_HI).px(sx + 16, -3, 5, 5, LK_ICE).px(sx + 17, -2, 3, 3, LK_ICE_HI).px(sx + 21, -1, 2 + fr, 1, LK_ICE_HI); } },
  shovel(q, p, L, fr) { const x = Math.min(33, 22 + p); if (L.t > 1) { const B = tone(LK_BONE); q.poly([[x - 1, -8], [x + 9, -7], [x + 18, 0], [x + 9, 7], [x - 1, 8]], tone('#5a544c'), { n: 0.08 }); q.poly([[x + 8, -8], [x + 18, 0], [x + 8, 8], [x + 12, 0]], B, { n: 0.03 }); q.px(x - 2, -9, 3, 18, B[3]); }
    if (L.nt) { q.poly([[x + 1, -5], [x + 8, -9], [x + 13, -5], [x + 11, 0], [x + 2, 0]], tone('#7a5c3a'), { n: 0.3 }); q.px(x + 5, -9, 2, 5, '#e8dcc4').px(x + 8, -10, 2, 5, '#e8dcc4').px(x + 11, -8, 2, 4, '#e8dcc4'); } },   // 鏟面一坨土伸出一隻手骨
  scepter(q, p, L, fr) { const x = 25 + p; if (L.t > 1) { const G = tone('#e0b050'); q.px(x - 1, -11, 4, 22, G[2]).px(x - 1, -11, 1, 22, G[4]).px(x + 3, -2, 8, 4, G[3]).px(x - 3, -12, 8, 2, G[3]).px(x - 3, 10, 8, 2, G[2]).px(x + 10, -4, 2, 8, G[4]); q.ell(x + 1, 0, 3.4, 3.4, tone('#fff0c0'), { n: 0 }); }
    if (L.nt) { const k = [0, 2, -1][fr]; for (const [v, l, w] of [[-5, 10 - k, 3], [0, 15 + k, 4], [5, 9 + k, 3]]) q.poly([[x - 3, v - w], [x + 3, v - w], [x + l, v + k * 0.6], [x + 3, v + w], [x - 3, v + w]], tone('#eaa83c'), { n: 0.06, sep: 0 }); for (const [v, l] of [[-3, 5], [1, 9 + k], [4, 5]]) q.poly([[x - 1, v - 2], [x + l, v], [x - 1, v + 2]], tone('#fff0c0'), { n: 0, sep: 0 }); } },   // 杖頭燒著聖火
});
