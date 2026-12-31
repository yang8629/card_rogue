// DECKSTRIKE · fx_pen.js：像素特效筆（畫面規範「特效」）。刀光、直條、圈、範圍提示、碎片、電、地裂都用它：一格一格算、暗→亮一條漸層、深淺和散掉用 4×4 點陣
//   三條規則：頭亮尾巴暗（尾巴散成點）、芯用骨白而且只佔一點點、招式顏色只當中間和邊。外緣永遠＝打得到的邊
//   只是畫面。每個效果給一個代號 o.k：小圖存著、一秒最多重算 30 次（PXC），中間那幾幀直接貼
'use strict';

// ---------- 顏色：5 階 [最暗, 暗, 中（招式色）, 亮, 芯骨白]；第 1、2 階半透明 ----------
const FX_RAMP = {
  steel: ['#2a2420', '#5a5048', '#a89c8a', '#dccfb8', '#F3E6CC'],      // 沒有狀態的刀、箭、突刺
  heavy: ['#3a1206', '#8a3a14', '#d8742a', '#f4be78', '#F3E6CC'],      // 重擊
  ash: ['#1c150f', '#3a2e24', '#6e6052', '#a89a84', '#d8ccb4'],        // 灰塵、被擋住
  danger: ['#3a0810', '#7a1426', '#c8283f', '#ff6a78', '#ffd8c8'],     // 怪打人
  soil: ['#1e1610', '#40301f', '#6b5236', '#94754e', '#c8a880'],
  weak: ['#101a30', '#22386a', '#4a6cb0', '#7aa8ff', '#d4e2ff'],
  guardline: ['#1c2430', '#3a4a60', '#7a90ac', '#b8cce4', '#F3E6CC'],  // 架勢
  holy: ['#3a2e14', '#6e5824', '#b0924a', '#e0c884', '#F3E6CC'],       // 聖域
  lich: ['#1c1030', '#38205e', '#6a40a8', '#a878e8', '#dcc4ff'],       // 屍巫
  finR: ['#2e0c0e', '#6e1c20', '#c03a3e', '#ee9a86', '#F3E6CC'], finB: ['#0c1a30', '#1e4070', '#3f80c8', '#9ac4ee', '#F3E6CC'], finY: ['#2e2208', '#6e5214', '#c49a30', '#eed488', '#F3E6CC'],
  bell: ['#0e2624', '#1e524a', '#4aa694', '#8fdcc8', '#e8f4e6'],       // 骨鈴（跟毒的黃綠、冰的藍分開）
  acid: ['#20260a', '#4c5a14', '#93a82a', '#d4e45a', '#f6f8c8'],       // 地上的酸（比毒黃）
  plate: ['#141c2a', '#40597f', '#6f93c4', '#8fb4e6', '#e8f1ff'],      // 甲
  umbra: ['#05060a', '#090b13', '#10131f', '#1b2138', '#39457a'],      // 墓王的影子
  soul: ['#1c1f27', '#3e4452', '#7c8698', '#c4cad4', '#ffffff'],       // 魂火、提燈人（骨白帶灰）
  slate: ['#0b0c10', '#0b0c10', '#0b0c10', '#5f646f', '#9a9eaa'],      // 王陵的石板裂開
  rift: ['#120c0a', '#120c0a', '#0a0705', '#6b5236', '#94754e'],        // 地裂：黑溝、翻起來的邊（只用後三階，不透明）
};
for (const k of ['poison', 'chill', 'shock', 'vuln', 'quake', 'light']) FX_RAMP[k] = PFX_PAL[k].slice(1, 6);
const FXR = {};   // 算好的漸層：名字 → 5 個 ABGR
const hexRGB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function fxRamp(c) {   // 名字（FX_RAMP）、#rrggbb、'r,g,b' 都可以；表裡沒有的自動做
  if (FXR[c]) return FXR[c];
  let L = FX_RAMP[c];
  if (L) L = L.map(hexRGB);
  else { const q = c[0] === '#' ? hexRGB(c) : c.match(/[\d.]+/g).slice(0, 3).map(Number), mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k); L = [q.map(v => v * 0.28), q.map(v => v * 0.55), q.map(v => v * 0.86), mix(q, [243, 230, 204], 0.45), [243, 230, 204]]; }
  return (FXR[c] = L.map((q, i) => ((Math.round([0.4, 0.62, 0.85, 0.95, 1][i] * 255) << 24) | (q[2] << 16) | (q[1] << 8) | q[0]) >>> 0));
}
const FXS = {};
const fxStep = (c, i) => { const L = FXS[c] || (FXS[c] = fxRamp(c).map(C => `rgb(${C & 255},${C >> 8 & 255},${C >> 16 & 255})`)); return L[i]; };   // 第幾階的顏色（畫小方塊用）
// 這一招用哪條：狀態 → 重擊 → 鋼
const rampOf = def => (def.quake ? 'quake' : def.vuln ? 'vuln' : def.poison ? 'poison' : def.chill ? 'chill' : def.shock ? 'shock' : def.weak ? 'weak' : def.heavy ? 'heavy' : 'steel');

// ---------- 小圖存起來 ----------
const PXC = {
  map: new Map(), pool: [], buf: new ArrayBuffer(1 << 20), used: 0, made: 0, clock: 0,   // used 這一幀貼幾張、made 重算幾張（tests 看）
  // 每一幀開頭：半秒沒用到的收起來，畫布留著重複用
  frame() { this.clock = performance.now(); this.used = this.made = 0; for (const [k, c] of this.map) if (Math.abs(this.clock - c.seen) > 500) { this.map.delete(k); if (this.pool.length < 40) this.pool.push(c); } },
  // 這張要不要重算；回傳 [那張, 要不要]。沒給代號的用一張共用的、每次重算
  take(k) {
    let c = this.map.get(k), fresh = false; this.used++;
    if (!c) { c = this.pool.pop() || { cv: newCv(64, 64) }; if (!c.g) c.g = c.cv.getContext('2d'); fresh = true; this.map.set(k, c); }
    c.seen = this.clock; const d = this.clock - c.at; if (k !== '' && !fresh && d >= 0 && d < 32) return [c, false];
    c.at = this.clock; this.made++; return [c, true];
  },
  size(c, w, h) { if (c.cv.width < w) c.cv.width = Math.ceil(w / 32) * 32; if (c.cv.height < h) c.cv.height = Math.ceil(h / 32) * 32; c.w = w; c.h = h; },
};
const pxPaste = (ctx, c, x, y, P, PY, al) => {
  const sm = ctx.imageSmoothingEnabled, op = ctx.globalCompositeOperation, a0 = ctx.globalAlpha; ctx.imageSmoothingEnabled = false; ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = al * a0;   // 外面設的透明度也算（隊友的淡一點）
  ctx.drawImage(c.cv, 0, 0, c.w, c.h, x + c.ox - c.w / 2 / P, y + c.oy - c.h / 2 / PY, c.w / P, c.h / PY); ctx.imageSmoothingEnabled = sm; ctx.globalCompositeOperation = op; ctx.globalAlpha = a0;
};
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
// 一塊像素特效：錨點 (x,y)、半徑 rx、ry（世界單位）；f(dx, dy, i, j) 回傳 0～1 的亮度（dx、dy 從中心算），≤0 不畫
//   o：k 代號、up 站著的（不壓扁，外面已經 upright；沒有＝貼地）、al 整塊透明度、ox、oy 中心離錨點多遠、r0、r1 只算離中心這段距離的點（省時間）
function pxFx(ctx, x, y, rx, ry, ramp, f, o = {}) {
  const P = CFG.VIEW.worldPx, PY = o.up ? P : P * CFG.VIEW.tilt, [c, fresh] = PXC.take(o.k == null ? '' : o.k);
  if (fresh) {
    const W0 = Math.ceil(rx * P) + 2, H0 = Math.ceil(ry * PY) + 2, w = W0 * 2, h = H0 * 2, C = fxRamp(ramp), lo = (o.r0 || 0) ** 2, hi = o.r1 ? o.r1 ** 2 : Infinity;
    if (PXC.buf.byteLength < w * h * 4) PXC.buf = new ArrayBuffer(w * h * 8);
    const u = new Uint32Array(PXC.buf, 0, w * h); u.fill(0);
    for (let j = 0; j < h; j++) {
      const dy = (j - H0 + 0.5) / PY, y2 = dy * dy, row = (j & 3) * 4; if (y2 > hi) continue;
      for (let i = 0; i < w; i++) {
        const dx = (i - W0 + 0.5) / P, d2 = dx * dx + y2; if (d2 < lo || d2 > hi) continue;
        const v = f(dx, dy, i - W0, j - H0); if (!(v > 0)) continue;
        const q = Math.floor(v * 5.5 + BAYER[row + (i & 3)]) - 1; if (q >= 0) u[j * w + i] = C[q > 4 ? 4 : q];
      }
    }
    PXC.size(c, w, h); c.ox = o.ox || 0; c.oy = o.oy || 0;
    c.g.putImageData(new ImageData(new Uint8ClampedArray(PXC.buf, 0, w * h * 4), w, h), 0, 0);
  }
  pxPaste(ctx, c, x, y, P, PY, o.al == null ? 1 : o.al);
}
// 平滑畫的東西過一次像素格（鈍器、衝擊波）：用一張 1 格＝1 點的小圖畫，半透明分 4 階，再貼回去
function pxWrap(ctx, x, y, r, up, k, fn) {
  const P = CFG.VIEW.worldPx, PY = up ? P : P * CFG.VIEW.tilt, [c, fresh] = PXC.take(k);
  if (fresh) {
    if (!c.soft) { c.cv = newCv(64, 64); c.g = c.cv.getContext('2d', { willReadFrequently: true }); c.soft = 1; }
    const W0 = Math.ceil(r * P) + 2, H0 = Math.ceil(r * PY) + 14, w = W0 * 2, h = H0 * 2, g = c.g; PXC.size(c, w, h); c.ox = c.oy = 0;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.cv.width, c.cv.height); g.save(); g.translate(W0, H0); g.scale(P, PY); g.translate(-x, -y); fn(g); g.restore();
    const im = g.getImageData(0, 0, w, h), d = im.data;
    for (let j = 0, i = 3; j < h; j++) for (let q = 0; q < w; q++, i += 4) if (d[i]) d[i] = clamp(Math.round(d[i] / 85 + BAYER[(j & 3) * 4 + (q & 3)] - 0.5), 0, 3) * 85;
    g.putImageData(im, 0, 0);
  }
  pxPaste(ctx, c, x, y, P, PY, 1);
}

const TAU = Math.PI * 2, mod = (a, b) => ((a % b) + b) % b;
const rad = (dx, dy) => Math.sqrt(dx * dx + dy * dy);
// ---------- 刀光：頭（刀現在的位置）亮、往尾巴散成點；收招時從尾巴先消失 ----------
//   sw：{ start, cur, fade }；w 最粗（世界單位）；echo 裡面一道淡的殘影
function pxSwing(ctx, x, y, R1, sw, w, ramp, o = {}) {
  const span = sw.cur - sw.start, A = Math.min(TAU, Math.abs(span)), s = span < 0 ? -1 : 1, G = 1 / CFG.VIEW.worldPx, gone = (1 - sw.fade) * 0.7; if (A < 0.02) return;
  pxFx(ctx, x, y, R1 + 2, R1 + 2, ramp, (dx, dy) => {
    const r = rad(dx, dy), b = R1 - r;
    let q = mod((Math.atan2(dy, dx) - sw.start) * s, TAU) / A; if (q > 1) return 0;
    const tip = q > 0.93 ? (1 - q) / 0.07 : 1;
    if (o.echo && Math.abs(r - R1 * 0.64) < G * 0.7) return q > 0.35 ? 0.42 * (q - 0.35) * sw.fade : 0;
    q = (q - gone) / (1 - gone); if (q <= 0) return 0;
    const th = w * Math.pow(q, 0.75) * (0.35 + 0.65 * tip), v = b / Math.max(th, G); if (v > 1) return 0;
    return (0.26 + 0.86 * Math.pow(q, 0.8)) * (1.2 - 0.8 * Math.abs(v - 0.22) - (v < 0.12 ? 0.18 : 0)) * (0.35 + 0.65 * sw.fade);
  }, Object.assign({ r0: Math.max(0, Math.min(R1 - w - G, o.echo ? R1 * 0.64 - G : R1)), r1: R1 }, o));
}
// ---------- 直條（突刺、箭、衝）：頭粗尾細、尾巴散成點、芯骨白只在前半 ----------
//   從 (x,y) 往角度 a，尾巴在 d0、頭在 d1；w 頭的半寬；fade 收掉（從尾巴往前）
function pxStreak(ctx, x, y, a, d0, d1, w, ramp, fade = 1, o = {}) {
  const L = d1 - d0; if (L < 2 || fade <= 0) return; const c = Math.cos(a), s = Math.sin(a), G = 1 / CFG.VIEW.worldPx, m = (d0 + d1) / 2, nose = Math.min(L * 0.3, w * 2.2);
  pxFx(ctx, x, y, Math.abs(c) * L / 2 + w + 4, Math.abs(s) * L / 2 + w + 4, ramp, (dx, dy) => {
    const v = Math.abs(-dx * s + dy * c); if (v > w && v > G) return 0;
    const u = (dx * c + dy * s) / L + 0.5; if (u < 0 || u > 1) return 0;
    const q = (u - (1 - fade) * 0.9) / (0.1 + 0.9 * fade); if (q <= 0) return 0;
    const th = Math.max(G * 0.6, w * Math.pow(q, 1.3) * Math.min(1, (1 - u) * L / nose)); if (v > th) return 0;
    return (0.12 + 0.88 * Math.pow(q, 1.2)) * (1.1 - 0.62 * v / th) * (q > 0.55 || v > G ? 1 : 0.85);
  }, Object.assign({ ox: c * m, oy: s * m }, o));
}
// 兩頭尖的一道（×、刀痕）：中間亮、兩頭收尖散掉
function pxCut(ctx, x, y, a, len, w, ramp, life = 1, o = {}) {
  const c = Math.cos(a), s = Math.sin(a), H = len / 2;
  pxFx(ctx, x, y, Math.abs(c) * H + w + 2, Math.abs(s) * H + w + 2, ramp, (dx, dy) => { const u = Math.abs(dx * c + dy * s) / H, v = Math.abs(-dx * s + dy * c), th = Math.max(0.6 / CFG.VIEW.worldPx, w * (1 - u * u)); return u > 1 || v > th ? 0 : (1.1 - 0.55 * v / th - 0.45 * u * u) * (0.3 + 0.7 * life); }, o);
}
// 小彎月（飛出去的刀光、盾前面那道）：往 a 飛，W1 半寬，後面拖一片越來越散的影子
function pxMoon(ctx, x, y, a, W1, ramp, fade = 1, o = {}) {
  const c = Math.cos(a), s = Math.sin(a), G = 1 / CFG.VIEW.worldPx;
  pxFx(ctx, x, y, W1 * 2, W1 * 2, ramp, (dx, dy) => {
    const u = dx * c + dy * s, v = -dx * s + dy * c, n = v / W1; if (n >= 1 || n <= -1) return 0;
    const b = W1 * 0.55 * Math.sqrt(1 - n * n) - W1 * 0.3 - u, th = 5.5 * G * (1 - n * n); if (b < 0) return 0;
    if (b < th) return (1.1 - 0.55 * b / th) * fade; const tl = W1 * 1.1 * (0.75 - Math.abs(n)); return tl > 0 && b > th + G ? 0.26 * (1 - (b - th) / tl) * fade : 0;
  }, o);
}
// ---------- 圈：一段一段斷開的亮邊、往裡面散成點；散掉時碎開 ----------
//   life 1→0 還剩多少；wd 幾格粗；seed 斷口的位置
function pxRing(ctx, x, y, r, life, ramp, wd = 3, seed = 1, o = {}) {
  if (life <= 0 || r <= 0) return; const G = 1 / CFG.VIEW.worldPx, w = wd * G, N = Math.max(10, Math.round(r / 5));
  pxFx(ctx, x, y, r + 2, r + 2, ramp, (dx, dy) => {
    const b = r - rad(dx, dy), h = hash2(Math.floor((Math.atan2(dy, dx) + Math.PI) / TAU * N), seed, 3); if (h > 0.45 + life * 0.7) return 0;
    return (b < w ? 1 - 0.3 * b / w : 0.42 * (1 - (b - w) / (w * 2))) * (0.25 + 0.75 * life) * (0.75 + 0.35 * h);
  }, Object.assign({ r0: Math.max(0, r - w * 3), r1: r }, o));
}
// 範圍的提示（不是打中的，一直在的）：一格一格的點，間隔固定、暗
function pxDots(ctx, x, y, r, ramp, v = 0.5, gap = 5, len = 2, o = {}) {
  if (r <= 2) return; const G = 1 / CFG.VIEW.worldPx, N = Math.round(TAU * r / G / gap);
  pxFx(ctx, x, y, r + 2, r + 2, ramp, (dx, dy) => (mod((Math.atan2(dy, dx) / TAU + 1) * N, 1) * gap < len ? v : 0), Object.assign({ r0: Math.max(0, r - G * 1.1), r1: r }, o));
}
// 進度圈：從正上方順時針亮到 k，剩下的暗
function pxGauge(ctx, x, y, r, k, ramp, wd = 3, o = {}) {
  const w = wd / CFG.VIEW.worldPx; pxFx(ctx, x, y, r + 2, r + 2, ramp, (dx, dy) => (mod(Math.atan2(dy, dx) + Math.PI / 2, TAU) / TAU < k ? 0.72 : 0.22), Object.assign({ r0: r - w, r1: r }, o));
}
// 往外炸開的放射（打前面一塊）：外緣固定亮在打得到的邊，f 1→0 散掉
function pxBlast(ctx, x, y, R1, f, ramp, o = {}) {
  const G = 1 / CFG.VIEW.worldPx, N = 16;
  pxFx(ctx, x, y, R1 + 2, R1 + 2, ramp, (dx, dy) => {
    const r = rad(dx, dy), a = Math.atan2(dy, dx); if (R1 - r < 2.2 * G) return hash2(Math.floor((a + 4) * 7), 2, 8) < 0.3 + f * 0.7 ? 0.35 + 0.6 * f : 0;
    const s = (a / TAU + 1) * N, i = Math.floor(s), ray = 0.55 + 0.42 * hash2(i, 1, 8), off = Math.abs(s - i - 0.5) / N * TAU * r, th = 5 * G * (1 - r / R1 / ray) * (r < R1 * 0.12 ? r / R1 / 0.12 : 1);
    return (r < R1 * ray && off < th ? 1 - 0.5 * off / th : 0.24 * (1 - 0.5 * r / R1)) * (0.25 + 0.75 * f) * (r < R1 * (0.8 - f) ? 0.5 : 1);
  }, Object.assign({ r1: R1 }, o));
}
// 面前一道彎的光，兩頭尖（架勢、盾兵擋得住的那面）：半角 A0、粗 th 格、v 多亮
function pxFront(ctx, x, y, R1, a0, A0, thick, ramp, v, o = {}) {
  const G = 1 / CFG.VIEW.worldPx;
  pxFx(ctx, x, y, R1 + 3, R1 + 3, ramp, (dx, dy) => { const q = Math.abs(mod(Math.atan2(dy, dx) - a0 + Math.PI, TAU) - Math.PI) / A0; if (q > 1) return 0; const b = R1 - rad(dx, dy), th = thick * G * Math.sqrt(1 - q * q); return (b < th ? 0.95 - 0.5 * b / th : b < th * 4 ? 0.36 * (1 - (b - th) / (th * 3)) * (1 - q) : 0) * v; }, Object.assign({ r0: Math.max(0, R1 - thick * G * 4), r1: R1 }, o));
}
// 護甲：腳邊 8 片骨灰小甲片
function pxArmor(ctx, x, y, r, o = {}) { const G = 1 / CFG.VIEW.worldPx, R1 = r + 9, N = 8; pxFx(ctx, x, y, R1 + 2, R1 + 2, 'ash', (dx, dy) => { const b = R1 - rad(dx, dy), q = mod((Math.atan2(dy, dx) / TAU + 1) * N, 1); return q < 0.2 || q > 0.86 ? 0 : b < G ? 0.95 : 0.62; }, Object.assign({ r0: R1 - 3 * G, r1: R1 }, o)); }
// 一段折線的電
function pxBolt(ctx, b) {
  const k = b.life / b.max, G = 1 / CFG.VIEW.worldPx, seed = Math.floor(b.life * 25), L = Math.max(1, rad(b.x1 - b.x0, b.y1 - b.y0)), c = (b.x1 - b.x0) / L, s = (b.y1 - b.y0) / L, n = Math.max(3, Math.round(L / 16)), at = i => (i <= 0 || i >= n ? 0 : (hash2(i, seed, 4) - 0.5) * 22);
  pxFx(ctx, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, Math.abs(c) * L / 2 + 16, Math.abs(s) * L / 2 + 16, !b.c || b.c === STATUS_C.shock ? 'shock' : b.c, (dx, dy) => {
    const v = -dx * s + dy * c; if (v > 16 || v < -16) return 0; const u = dx * c + dy * s + L / 2; if (u < 0 || u > L) return 0;
    const q = u / L * n, i = Math.floor(q), y0 = at(i), y1 = at(i + 1), d = Math.abs(v - lerp(y0, y1, q - i)) / Math.sqrt(1 + ((y1 - y0) / (L / n)) ** 2);
    return d < 0.7 * G ? 0.45 + 0.6 * k : d < 2 * G ? 0.5 * k : d < 4 * G ? 0.2 * k : 0;
  }, { k: b });
}

// ---------- 一塊地：離邊多遠（世界單位，<0 在外面） ----------
const inCone = (a, R1, arc) => (dx, dy) => { const r = rad(dx, dy); if (arc >= 6) return R1 - r; const q = Math.abs(mod(Math.atan2(dy, dx) - a + Math.PI, TAU) - Math.PI); return Math.min(R1 - r, q > arc / 2 ? -1 : r * Math.sin(Math.min(Math.PI / 2, arc / 2 - q))); };
const inSeg = (a, L, w) => (dx, dy) => { const u = dx * Math.cos(a) + dy * Math.sin(a), v = -dx * Math.sin(a) + dy * Math.cos(a); return Math.min(u, L - u, w - Math.abs(v)); };
// 裂地炸之前：裂縫從腳下往外長、越來越亮（k 0→1）；邊緣一格的斷線看得到範圍
//   o：{ a, arc } 扇形（往外叉開幾條）；{ a, L } 直線（中間一條主縫＋兩邊短的岔）
function pxCracks(ctx, x, y, R1, edge, ramp, k, o = {}) {
  const G = 1 / CFG.VIEW.worldPx, n = o.L ? 0 : Math.max(5, Math.round(o.arc / 0.38)), z = (x * 7 + y * 3) % 50, c = Math.cos(o.a), s = Math.sin(o.a);
  pxFx(ctx, x, y, R1 + 3, R1 + 3, ramp, (dx, dy) => {
    const d = edge(dx, dy); if (d < 0) return 0;
    let q, r, fork;
    if (o.L) { r = (dx * c + dy * s) / o.L; const v = -dx * s + dy * c; q = Math.abs(v - (noise2(r * 7, z, 1) - 0.5) * 12); fork = Math.abs(mod(r * 6 + Math.abs(v) / 26, 1) - 0.5) / 6 * o.L; if (Math.abs(v) < 3) fork = 99; }
    else { const R = rad(dx, dy); r = R / R1; const a = mod(Math.atan2(dy, dx) - o.a + o.arc / 2, TAU) / o.arc * n + (noise2(R / 11, z, 1) - 0.5) * 0.9, i = Math.floor(a); q = Math.abs(a - i - 0.5) / n * o.arc * R; const a2 = a * 2 + (noise2(R / 7, z + 9, 2) - 0.5); fork = r > 0.5 ? Math.abs(mod(a2, 1) - 0.5) / n / 2 * o.arc * R : 99; }
    if (r > 0.25 + k * 1.2) return 0;
    const w = G * (0.8 + 1.5 * k * (1 - r)); if (q < w) return 0.36 + 0.4 * k - 0.25 * r; if (fork < G * 0.7) return 0.2 + 0.3 * k;
    if (d < G * 1.1) return hash2(Math.floor((dx + dy * 2 + 999) / 7), 1, 2) < 0.5 ? 0.24 + 0.3 * k : 0;
    return q < w + 4 * G ? 0.2 * k : 0.07 * k;
  }, { k: o.k, r1: R1 + 2 });
}
// 砸下去那一下的地裂（收尾）：深色的溝、縫裡一點串色；k 0→1 散掉
function pxSplit(ctx, x, y, R1, k, ramp, N = 7, o = {}) {
  const G = 1 / CFG.VIEW.worldPx;
  pxFx(ctx, x, y, R1 + 8, R1 + 8, ramp, (dx, dy) => { const r = rad(dx, dy), a = Math.atan2(dy, dx) + (noise2(r / 9, 3, 1) - 0.5) * 0.9, q = Math.abs(mod(a / TAU * N, 1) - 0.5) / N * TAU * r, w = 2.2 * G * (1 - r / R1); return q < w ? (0.75 - 0.5 * r / R1) * (1 - k * 0.8) : r < 14 * G ? 0.3 * (1 - k) : 0; }, Object.assign({ r1: R1 }, o));
}
// 一條點線弧（畫面座標；拋、跳回去、連線）：3 格一點，照 k 畫到哪；h 弧多高
function pxTrail(ctx, x0, y0, x1, y1, h, c, k = 1) {
  const G = 1 / CFG.VIEW.worldPx, n = Math.max(2, Math.round((rad(x1 - x0, y1 - y0) + h) / G / 4)); ctx.fillStyle = c;
  for (let i = 0; i <= n * k; i++) { const u = i / n; ctx.fillRect(x0 + Math.round((lerp(0, x1 - x0, u)) / G) * G - G, y0 + Math.round((lerp(0, y1 - y0, u) - Math.sin(u * Math.PI) * h) / G) * G - G, 2 * G, 2 * G); }
}
