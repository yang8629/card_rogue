// DECKSTRIKE · tomb_fx.js：第 3 層的招式特效（斷頭將軍、墓王）。寫法同 elite_fx.js：零件只吃位置、範圍、進度；top＝站著的東西上面那層
//   o：x、y、r、a 方向、k 進度 0～1、left 還剩幾秒、id；L 長、w 半寬、from 從離中心多遠開始
'use strict';
const TOMB_TELE = {
  cut: (ctx, o, top) => EFX_TELE.cut(ctx, o, top), circle: (ctx, o, top) => EFX_TELE.circle(ctx, o, top),
  // 一條長方形：直衝、突刺、瞪、劍氣
  lane(ctx, o, top) { if (top) return; ctx.save(); ctx.translate(o.x + Math.cos(o.a) * (o.from || 0), o.y + Math.sin(o.a) * (o.from || 0)); ctx.rotate(o.a); tele(ctx, o.k, o.left, teleRect(ctx, o.L, o.w)); ctx.restore(); },
  // 落碑：圈＋影子越來越大，後半段看得到碑和三條速度線
  stele(ctx, o, top) {
    if (!top) { EFX_TELE.circle(ctx, o); return pxShadow(ctx, o.x, o.y, 8 + 18 * o.k, 5 + 9 * o.k, 0.5); }
    if (o.k < 0.5) return; const u = (1 - o.k) / 0.5, h = 190 * u * u + 26 * u, G = efxG(); ctx.save(); upright(ctx, o.x, o.y); ctx.fillStyle = '#a8aeba'; ctx.globalAlpha = 0.5; for (const [dx, a, b] of [[-12, 84, 120], [2, 92, 140], [13, 84, 112]]) ctx.fillRect(o.x + dx, o.y - h - b, G, b - a); ctx.globalAlpha = 1; blit(ctx, steleSprite(0), o.x, o.y - h); ctx.restore();
  },
  // 處刑：圈跟著那個人；頭上一把往下的劍，越來越低，停住時變白
  doom(ctx, o, top) {
    if (!top) { EFX_TELE.circle(ctx, o); return pxDots(ctx, o.x, o.y, o.r * 0.42, 'danger', 0.75, 9, 5, { k: 'dm' + o.id }); }
    const h = 86 - 16 * o.k + (o.lock ? 0 : Math.sin(W.t * 6) * 2); ctx.save(); upright(ctx, o.x, o.y); blit(ctx, spriteOf(`doom|${o.lock ? 1 : 0}`, 26, g => { const q = new Pix(16, 30, 18), c = o.lock ? '#fff0e8' : '#ff3c5a', d = o.lock ? '#ff8a9a' : '#a81c38'; q.px(-2, -13, 4, 3, c).px(-1, -10, 2, 6, d).px(-7, -4, 14, 3, c); for (let i = 0; i < 14; i++) { const w = i < 9 ? 3 : Math.max(0, 3 - Math.ceil((i - 8) / 2)); if (w) q.px(-w, -1 + i, w * 2, 1, i % 14 < 9 ? c : c).px(0, -1 + i, w, 1, d); } q.to(g); }), o.x, o.y - h); ctx.restore();
  },
  // 擲頭：圈＋影子，頭沿弧線飛過來（fx、fy 從哪丟）
  head(ctx, o, top) { if (!top) { EFX_TELE.circle(ctx, o); return pxShadow(ctx, lerp(o.fx, o.x, o.k), lerp(o.fy, o.y, o.k), 11, 7, 0.45); } const x = lerp(o.fx, o.x, o.k), y = lerp(o.fy, o.y, o.k), h = 46 * (1 - o.k) + Math.sin(o.k * Math.PI) * 70; for (const [d, a] of [[0.14, 0.25], [0.07, 0.45]]) if (o.k > d) { const u = o.k - d; ctx.globalAlpha = a; genHeadAt(ctx, lerp(o.fx, o.x, u), lerp(o.fy, o.y, u), 46 * (1 - u) + Math.sin(u * Math.PI) * 70, -u * 9, false); } ctx.globalAlpha = 1; genHeadAt(ctx, x, y, h, -o.k * 9, false); },
};
// 頭：h 離地幾格、rot 轉（丟出去的時候，8 個方向）、mad 瞪人的時候
function genHeadAt(ctx, x, y, h, rot, mad, face = 1) { ctx.save(); upright(ctx, x, y); ctx.translate(x, y - h / CFG.VIEW.worldPx); ctx.scale(face, 1); if (rot) { ctx.translate(0, -12); ctx.rotate(Math.round(rot / (TAU / 8)) * TAU / 8); ctx.translate(0, 12); } blit(ctx, genHeadSprite(false, mad, kingFr(W.t)), 0, 0); ctx.restore(); }
// 一道直的光：兩邊紅、中間亮，外緣＝打得到的寬。rise 越往前越亮（衝過去）、fall 尾端淡掉幾成（射出去）
function tombBeam(ctx, x, y, a, L, w, ramp, f, o) {
  const c = Math.cos(a), s = Math.sin(a), G = efxG(); pxFx(ctx, x + c * L / 2, y + s * L / 2, Math.abs(c) * L / 2 + w + 3, Math.abs(s) * L / 2 + w + 3, ramp, (dx, dy) => { const u = (dx * c + dy * s) / L + 0.5, v = Math.abs(-dx * s + dy * c); if (u < 0 || u > 1 || v > w) return 0; const m = v / w, j = 0.14 * hash2(Math.floor(u * L / 14), dy * c - dx * s > 0 ? 1 : 2, 7); if (o.rise && w - v < 1.2 * G) return 0.5 * f; if (m > 0.86 - j && !(w - v < 1.5 * G)) return 0.2 * f; return (m < 0.2 ? 1 : 0.86 - 0.5 * m) * f * (o.rise ? Math.pow(u, o.rise) * 0.95 : 1 - (o.fall || 0) * u); }, o);
}
const TOMB_HIT = {
  // 大劍砍一圈扇形：厚刀光＋裡面一道淡的；shade＝影子砍的：刀光是黑藍的，外緣一樣留危險紅
  slash(ctx, o, top) {
    const t = Math.min(1, o.k / 0.42), f = clamp((1 - o.k) / 0.5, 0, 1), sw = { start: o.a - o.arc / 2, cur: o.a - o.arc / 2 + o.arc * (1 - (1 - t) ** 2), fade: f }; if (o.dir < 0) { sw.start = o.a + o.arc / 2; sw.cur = o.a + o.arc / 2 - o.arc * (1 - (1 - t) ** 2); }
    if (top) return o.dirt && efxBits(ctx, o.x + Math.cos(o.a) * o.r * 0.55, o.y + Math.sin(o.a) * o.r * 0.55, o.r * 0.5, o.k, EFX_C.stone, 10, 26, o.id);
    if (o.shade) { pxSwing(ctx, o.x, o.y, o.r - 7, sw, o.r * 0.4, 'umbra', { k: 'ku' + o.id }); return pxSwing(ctx, o.x, o.y, o.r, sw, 13, 'danger', { k: 'kd' + o.id }); }
    pxSwing(ctx, o.x, o.y, o.r, sw, o.r * 0.34, 'danger', { echo: 1, k: 'ks' + o.id });
  },
  // 第三下劈到地上：同一個扇形，中間裂開一道、石磚翻起來
  smash(ctx, o, top) {
    TOMB_HIT.slash(ctx, Object.assign({}, o, { dirt: 1 }), top); if (top) return; const x = o.x + Math.cos(o.a) * o.r * 0.56, y = o.y + Math.sin(o.a) * o.r * 0.56;
    pxSplit(ctx, x, y, o.r * 0.5, o.k * 0.6, 'slate', 9, { k: 'sm' + o.id }); pxRing(ctx, x, y, o.r * (0.2 + 0.26 * efxOut(o.k)), 1 - o.k, 'ash', 4, 4, { k: 'sr' + o.id });
  },
  // 直衝、突刺：整條路上的殘光，頭亮尾巴暗，兩邊細紅線＝打得到的寬。ghost 淡的那兩個。衝的途中每幀叫、L＝已經衝了多遠，到了再 hit 播散掉（tomb_view.js 的 runs）
  rush(ctx, o, top) {
    if (top) return; const f = 1 - o.k; for (const [u, al] of [[0.42, 0.22], [0.7, 0.42]]) if (o.ghost) { const gx = o.x + Math.cos(o.a) * o.L * u, gy = o.y + Math.sin(o.a) * o.L * u; ctx.save(); upright(ctx, gx, gy); ctx.translate(gx, gy); ctx.scale(Math.cos(o.a) < 0 ? -1 : 1, 1); ctx.globalAlpha = al * f; blit(ctx, o.ghost(), 0, 0); ctx.restore(); }
    tombBeam(ctx, o.x, o.y, o.a, o.L, o.w, 'danger', f, { rise: 1.6, k: 'rs' + o.id });
  },
  // 落碑砸地：紅邊＝打得到的範圍、石粉一圈
  stele(ctx, o, top) { if (top) return efxBits(ctx, o.x, o.y + 3, o.r * 0.95, o.k, EFX_C.stone, 12, 30, o.id); efxLand(ctx, o, o.k); },
  // 碑碎：大塊石頭噴開（同打破障礙物）
  crumble(ctx, o, top) { if (!top) { pxRing(ctx, o.x, o.y, 34 + 40 * efxOut(o.k), 1 - o.k, 'ash', 5, 4, { k: 'cr' + o.id }); return; } for (let i = 0; i < 20; i++) { const a = (i + hash2(i, o.id, 2)) / 20 * TAU, d = (24 + 80 * hash2(i, o.id, 3)) * efxOut(o.k); bluntBit(ctx, o.x + Math.cos(a) * d, o.y + Math.sin(a) * d, Math.sin(Math.PI * Math.min(1, o.k * 1.2 + 0.1)) * (24 + 40 * hash2(i, o.id, 4)), Math.max(2, Math.round((6 + 4 * hash2(i, o.id, 5)) * (o.k > 0.8 ? 0.5 : 1))), ['#70747e', '#4c4f58', '#8a8e98'][i % 3], 1); } },
  // 劍氣：一道寬 w*2 的月牙往前飛，後面拖幾條光
  wave(ctx, o, top) {
    if (top) return; const c = Math.cos(o.a), s = Math.sin(o.a), G = efxG(), W1 = o.w;
    pxFx(ctx, o.x, o.y, W1 * 1.9, W1 * 1.9, 'danger', (dx, dy) => { const u = dx * c + dy * s, v = -dx * s + dy * c, n = Math.abs(v) / W1; if (n >= 1) return 0; const b = W1 * 0.62 * Math.sqrt(1 - n * n) - W1 * 0.2 - u, th = 15 * G * Math.pow(1 - n * n, 0.6); if (b < 0) return 0; if (b < th) return 1.08 - 0.62 * b / th; const tl = W1 * 1.5 * (0.9 - n) * (0.6 + 0.4 * hash2(Math.floor(v / 3 / G), o.id, 3)); return b < th + tl ? 0.34 * (1 - (b - th) / tl) : 0; }, { k: 'wm' + o.id });
  },
  // 處刑劈下來
  chop(ctx, o, top) { if (top) return efxBits(ctx, o.x, o.y + 4, o.r, o.k, EFX_C.stone, 18, 44, o.id); efxLand(ctx, o, o.k); pxBlast(ctx, o.x, o.y, o.r, 1 - o.k, 'danger', { k: 'cb' + o.id }); },
  // 瞪：眼睛射出一道直的紅光
  gaze(ctx, o, top) { if (!top) tombBeam(ctx, o.x, o.y, o.a, o.L, o.w, 'danger', 1 - o.k * 0.8, { fall: 0.5, k: 'gz' + o.id }); },
  // 頭碎掉：頭盔片、骨頭、盔纓
  headpop(ctx, o, top) { if (!top) return pxRing(ctx, o.x, o.y, 20 + 26 * efxOut(o.k), 1 - o.k, 'steel', 4, 4, { k: 'hp' + o.id }); efxBits(ctx, o.x, o.y, 62, o.k, ['#8a7c62', '#cdbd9a', '#6e3a26', '#b8903c', '#7a1c1c'], 18, 44, o.id); },
  // 影子站起來：地上一灘黑往上冒煙
  rise(ctx, o, top) { if (top) return; const r = 30 + 22 * o.k; pxFx(ctx, o.x, o.y, r + 2, r * 0.8, 'umbra', (dx, dy) => { const d = rad(dx, dy * 1.3) / r, n = noise2(dx / 9 + 40, dy / 7 + 40 + W.t * 2, 4) * 0.35; return d + n > 1 ? 0 : d + n > 0.86 ? 0.5 : 0.24; }, { k: 'ri' + o.id }); },
};
// ---------- 自己播完的：TombFx.hit('slash', { x, y, a, r, arc }) 丟一次就好；預兆每幀叫 TombFx.tele ----------
const TOMB_T = { slash: 0.32, smash: 0.5, rush: 0.4, stele: 0.5, crumble: 0.6, chop: 0.55, gaze: 0.35, headpop: 0.6, rise: 0.5 };   // 播幾秒；第 0 秒＝扣血那一刻。wave（劍氣）會飛，每幀照位置叫 TOMB_HIT.wave
const TOMB_SHAKE = { smash: 7, stele: 4, crumble: 11, chop: 9, headpop: 9 };   // 碑碎、頭破跟打破障礙物一樣重（頓幀照打破障礙物那套）
const TombFx = {
  list: [], n: 0, reset() { this.list = []; },
  hit(kind, o) { this.list.push(Object.assign({ a: 0 }, o, { kind, t: 0, k: 0, id: ++this.n + 2e5 })); Fx.shake = Math.max(Fx.shake, TOMB_SHAKE[kind] || 0); },
  update(dt) { for (const o of this.list) { o.t += dt; o.k = o.t / TOMB_T[o.kind]; } this.list = this.list.filter(o => o.k < 1); },
  tele(ctx, kind, o, top) { TOMB_TELE[kind](ctx, o, top); },
  // shade：影子的刀光疊在王的紅色預兆上面（不然會染成粉紫色），還是在人和怪下面
  draw(ctx, top, shade) { for (const o of this.list) if (top || !o.shade === !shade) safe(ctx, () => TOMB_HIT[o.kind](ctx, o, top)); },
};
