// 衝刺的畫面（畫面規範「衝刺」）：揚塵（起步往後噴一團、沿路腳下一串）＋速度線（身後 5 道）＋圍巾拖尾（玩家的顏色）＋人往衝的方向傾；不留人形
//   衝刺、衝過去的右鍵：Dash 照 p.dashing 記每個人從哪衝到哪（隊友的由快照帶過來）；藍色收尾自己叫 pxDash（finish_fx.js）
const DASH_LEAN = 0.38, DASH_OUT = 0.36;   // 傾多少（每高 1 格往前幾格）；衝完畫面還留幾秒
const DASH_LINES = [[-15, 4, 46], [-8, 10, 66], [0, 8, 40], [7, 13, 74], [14, 6, 34]];   // [偏上下幾格（朝右衝時）, 離身體中心幾格, 多長]
// (x0,y0) 起步、(x1,y1) 現在（世界座標）；t 起步幾秒、T 衝多久、out 停下幾秒（還在衝 <0）
//   o：{ id 快取代號, ramp 速度線顏色（預設骨白灰）, col 圍巾顏色（沒有不畫）, hop 跳多高（格）：速度線改成一道沿弧線的拖尾, lines: 0 不畫速度線 }
function pxDash(ctx, x0, y0, x1, y1, t, T, out, o = {}) {
  const G = 1 / CFG.VIEW.worldPx, dx = x1 - x0, dy = (y1 - y0) * CFG.VIEW.tilt, L = Math.hypot(dx, dy); if (L < 4 || out > DASH_OUT) return;
  const c = dx / L, s = dy / L, sp = L / Math.min(t, T), hx = Math.abs(dx) / 2, hy = Math.abs(dy) / 2, U = (k, ox, oy) => ({ up: 1, k: o.id + k, ox, oy }), ease = u => 1 - (1 - u) * (1 - u);
  ctx.save(); upright(ctx, x0, y0);
  // 揚塵：一團＝[x, y, 半徑, 濃度]
  const P = [], puff = (x, y, r, v) => P.push([x * G, y * G, r * G, v]);
  if (t < 0.45) for (let i = 0; i < 10; i++) { const h = hash2(i, 3, 1), a = t / (0.24 + 0.2 * h), d = ease(Math.min(1, a)) * (6 + 34 * h), w = (hash2(i, 5, 4) - 0.5) * 12; if (a < 1) puff(-c * d - s * w, -s * d + Math.abs(c) * w * 0.45 - 2 - (3 + 9 * hash2(i, 9, 2)) * a, (2.5 + 5 * hash2(i, 1, 8)) * (0.6 + 0.7 * a), 1 - a); }   // 起步：往後噴，貼著地
  if (!o.hop) for (let q = 12, i = 0; q * G < L - 4 * G; q += 6 + 9 * hash2(i, 2, 6), i++) { const h = hash2(i, 7, 2), a = (t - q * G / sp) / (0.16 + 0.2 * h), w = (hash2(i, 4, 9) - 0.5) * 9; if (a >= 0 && a < 1) puff(c * q - s * w - c * 8 * a, s * q + Math.abs(c) * w * 0.5 - s * 8 * a - 1 - 7 * a * h, (1.6 + 4 * h) * (0.6 + 0.8 * ease(a)), 0.8 * (1 - a)); }   // 沿路：大小、間隔都不一樣
  if (o.hop && out >= 0) for (let i = 0; i < 8; i++) { const a = out / 0.28, k = i / 8 * TAU; if (a < 1) puff(dx / G + Math.cos(k) * (6 + 16 * ease(a)), dy / G + Math.sin(k) * (3 + 7 * ease(a)) - 2 - 4 * a, 3 + 4 * a, 1 - a); }
  if (P.length) pxFx(ctx, x0, y0, hx + 34 * G, hy + 26 * G, 'ash', (px, py) => {
    const X = px + dx / 2, Y = py + dy / 2, N = noise2(X / 5 / G + 40, Y / 4 / G + 40 + t * 6, 2); let v = 0;
    for (const [a, b, r, k] of P) { const ex = X - a, ey = Y - b, d = (ex * ex + ey * ey * 1.5) / (r * r) + N * 0.55; if (d < 1) v = Math.max(v, (0.35 + 0.65 * k) * (0.95 - 0.42 * d - 0.3 * ey / r)); }
    return v; }, U('d', dx / 2, dy / 2));
  const fade = out > 0 ? 1 - out / 0.14 : 1, mx = dx / 2, my = dy / 2 - 17 * G, Lb = Math.min(L, 92 * G), bx = -c * Lb / 2, by = -s * Lb / 2 - 17 * G, R1 = Math.abs(c) * Lb / 2 + 30 * G, R2 = Math.abs(s) * Lb / 2 + 30 * G, X1 = x0 + dx, Y1 = y0 + dy;   // 速度線、圍巾貼在人現在的位置（圖一秒只重算 30 次，貼在起點會慢一幀、跟人脫開）；框只框身後 92 格
  if (fade > 0 && o.hop) pxFx(ctx, x0, y0, hx + 12 * G, hy + (o.hop + 12) * G, o.ramp || 'steel', (px, py) => {   // 跳的：一道沿弧線的拖尾，頭粗尾細
    const X = px + dx / 2, Y = py + my, u = Math.abs(dx) > Math.abs(dy) ? X / dx : Y / dy; if (u < 0 || u > 1) return 0;
    const q = (u - (1 - fade)) / fade, k = o.now == null ? 1 : o.now; if (q <= 0) return 0;
    const b = Math.abs(Y - (dy * u - Math.sin(u * k * Math.PI) * o.hop * G - 15 * G)), w = Math.max(0.6 * G, 7 * G * Math.pow(q, 1.4)); return b > w ? 0 : (0.1 + 0.75 * q) * (1.05 - 0.6 * b / w);
  }, U('h', mx, my));
  else if (fade > 0 && o.lines !== 0) pxFx(ctx, X1, Y1, R1, R2, o.ramp || 'steel', (px, py) => {
    const X = px + bx, Y = py + by + 17 * G, a = X * c + Y * s, b = (-X * s + Y * c) / G; let v = 0;   // a：離身體多遠（負＝後面）
    for (const [off, gap, len] of DASH_LINES) { const e = Math.abs(b - off * (Math.abs(c) > 0.5 ? 1 : 0.75)); if (e > 1) continue; const l = Math.min(len * G, L - gap * G), q = 1 + (a + gap * G) / l; if (l <= 0 || q > 1 || q < 1 - fade) continue; v = Math.max(v, e > 0.5 && q < 0.6 ? 0 : 0.14 + 0.62 * q); }
    return v * (0.5 + 0.5 * fade); }, U('l', bx, by));
  if (fade > 0 && o.col) { const l = Math.min(58 * G, L); pxFx(ctx, X1, Y1, R1, R2, o.col, (px, py) => {   // 圍巾：從脖子往後飄，越後面越細、上下飄
    const X = px + bx - c * 3 * G, Y = py + by + 24 * G, a = -(X * c + Y * s), q = a / l; if (q < 0 || q > fade) return 0;
    const b = -X * s + Y * c - Math.sin(q * 7 - t * 38) * 3 * G * q, w = (2.6 - 1.8 * q) * G; return Math.abs(b) > w ? 0 : 0.72 - 0.5 * q; }, U('s', bx, by)); }
  ctx.restore();
}
const Dash = {
  m: new Map(),   // 每個人：{ x0, y0 起步, x, y 現在, t 起步幾秒, T 衝了多久, out 停下幾秒（還在衝 -1）, n 第幾次 }
  reset() { this.m.clear(); },
  draw(ctx, p, e, mine, dt) {
    let D = this.m.get(p.slot);
    if (!D || Math.hypot(e.x - D.px, e.y - D.py) > 80) this.m.set(p.slot, D = { px: e.x, py: e.y, out: 9, n: D ? D.n + 1 : 0 });   // 換房間、傳送：不拉線
    if (p.dashing && !D.on) Object.assign(D, { x0: D.px, y0: D.py, t: 0, T: 0, out: -1, n: D.n + 1 });
    D.t += dt;
    if (p.dashing) Object.assign(D, { x: e.x, y: e.y, T: D.t }); else if (D.on) D.out = 0; else D.out += dt;
    if (!mine && D.out >= 0 && D.out < 0.14) { D.x = e.x; D.y = e.y; }   // 隊友的位置是慢慢補上的：旗標先到，人還會再滑一小段
    D.on = !!p.dashing; D.px = e.x; D.py = e.y;
    if (D.out <= DASH_OUT) pxDash(ctx, D.x0, D.y0, D.x, D.y, D.t, D.T, D.out, { id: 'dash' + p.slot + (D.n % 2), col: p.color });
  },
  // 往哪邊傾（每高 1 格往右幾格）：正上、正下不傾；藍色收尾衝的時候也傾，跳回來時往回傾
  lean(p, anim) {
    if (p.down) return 0;
    const D = this.m.get(p.slot), d = anim && !anim.part && (anim.def || moveDef(p, anim.key)); let r = DuoFx.lean(p) || (D && D.on ? D.x - D.x0 : 0);
    if (d && d.fin && d.rush && !d.leap && !d.flip) r = Math.cos(anim.a) * (anim.t < d.dur ? 40 : d.ret && anim.t < d.dur + CFG.FINISH.kit.ret ? -40 : 0);
    return Math.abs(r) < 6 ? 0 : Math.sign(r) * DASH_LEAN;
  },
};
