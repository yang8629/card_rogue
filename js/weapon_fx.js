// DECKSTRIKE · weapon_fx.js：七種武器各自怎麼揮、怎麼打中（畫面規範「武器打擊」）。武器決定形狀，屬性（電、毒、冰…）只換顏色、加碎點
//   只換一般招式：收尾、爆殼、右鍵、自己有樣子的牌（CARD_LOOK）照舊。外緣永遠＝打得到的邊（def.range、def.arc、def.width）
//   只是畫面，每台電腦照同一個 act 事件自己畫
'use strict';

const WPN = {
  key: (p, def) => (!p || !def || def.fin || def.quake || def.duo ? null : def.look === 'blade' ? 'dagger' : def.look || (HERO_LOOK[p.char] || {}).weapon || null),
  elem: def => (def.release ? def.release : def.poison ? 'poison' : def.chill ? 'chill' : def.shock ? 'shock' : def.vuln ? 'vuln' : def.weak ? 'weak' : null),
  // 這一招的揮法；沒有＝照舊（箭只管射出去的直線；弓、瓶子的扇形和一圈也算）
  swing(p, def) { const k = this.key(p, def); if (!k) return null; if (def.shot) return def.pic ? null : WPN_ARROW; if (def.width && !def.arc) return (SHAPE_DRAW[def.shape] || {}).thrust ? WPN_LINE[k] || null : null; if (def.reach && !def.arc) return WPN_CIRCLE[k] || null; return def.arc && !(SHAPE_DRAW[def.shape] || {}).thrust ? WPN_SWING[k] || null : null; },
  ramp: def => def.release || rampOf(def),   // 放掉電、毒、冰的牌也用那個屬性的色
  // 掃到哪：q 0 尾巴 → 1 頭（武器現在的位置）；回傳給 pxFx 用的取角度函式
  arc(anim, def, out = 0.16) {
    const s = swingInfo(anim, def), end = (def.hitAt || 0) + 0.03, span = s.cur - s.start, A = Math.min(TAU, Math.abs(span)), d = span < 0 ? -1 : 1, all = Math.min(TAU, def.arc);
    return { A, all, d, st: s.start, cur: s.cur, late: anim.t - end, f: clamp((anim.t - end) / out, 0, 1), k: A / all, q: (dx, dy) => mod((Math.atan2(dy, dx) - s.start) * d, TAU) / Math.max(A, 0.001) };
  },
  seed: anim => (((anim.x || 0) * 0.13 + (anim.y || 0) * 0.07) % 97) | 0,
  // 方塊碎片：黑邊；x、y 地上的位置，z 離地幾格
  bit(ctx, x, y, z, n, c) { bluntBit(ctx, x, y, z, n, c, 1); ctx.globalAlpha = 1; },
};

// ---------- 揮：fn(ctx, e, e0, anim, def, id)；e 身體高度、e0 腳底 ----------
FX_RAMP.plank = ['#1c1a18', '#48443f', '#8f8a82', '#c9c4ba', '#F3E6CC'];   // 盾：石頭灰
FX_RAMP.clod = ['#4a3626', '#7a5532', '#b98a56', '#e0b884', '#F0DCC0'];   // 鏟：翻起來的土，最亮＝原本那條淺邊
const CLOD_C = ['#d8a870', '#b98a56', '#8a6238'];   // 鏟起來的土塊：比地板亮兩階
const WPN_SWING = {
  // 短刀：三道細線一前一後，後半斷成一截一截，收得最快
  dagger(ctx, e, e0, anim, def, id) {
    const S = WPN.arc(anim, def, 0.1), G = 1 / CFG.VIEW.worldPx, R1 = def.range, ring = def.arc >= 6, hv = ring ? 0.55 : def.heavy ? 1.4 : 1; if (S.A < 0.05 || S.f >= 1) return;
    pxFx(ctx, e.x, e.y, R1 + 2, R1 + 2, WPN.ramp(def), (dx, dy) => {
      const r = rad(dx, dy), q = S.q(dx, dy); if (q > 1) return 0;
      for (let i = 0; i < 3; i++) {
        const u = (q - i * 0.09) / (1 - i * 0.17); if (u <= 0 || u >= 1) continue; const g = (u - S.f * 0.8) / (1 - S.f * 0.8); if (g <= 0) continue;
        const w = [5, 3.8, 2.8][i] * hv * G * Math.min(1, g * 1.5, (1 - u) * 7), b = R1 * (1 - i * 0.17 - 0.07 * i * (1 - u)) - r; if (b < 0 || b > Math.max(w, G * 0.8)) continue;
        if (g < 0.55 && mod(g * (13 - i * 2) + i * 0.4, 1) > 0.35 + g) return 0;
        return (0.35 + 0.75 * g) * [1, 0.85, 0.7][i] * (ring ? 0.8 : 1);   // 一圈的壓暗：不比收尾亮
      } return 0;
    }, { k: id, r0: R1 * 0.48, r1: R1 });
  },
  // 大劍：一整片寬的暗鋼色，裡面有拖出來的紋，只有外緣亮；頭上是整支劍的直邊。收得最慢，地上揚一排塵
  greatsword(ctx, e, e0, anim, def, id) {
    const S = WPN.arc(anim, def, 0.2), G = 1 / CFG.VIEW.worldPx, R1 = def.range, hv = def.heavy || def.big, ring = def.arc >= 6, W1 = ring ? Math.min(44, R1 * 0.4) : R1 * (hv ? 0.58 : 0.46), dim = ring ? 0.62 : 1, sd = WPN.seed(anim); if (S.A < 0.05 || S.f >= 1) return;
    const rim = (ring ? 3.4 : hv ? 6 : 4.6) * G, col = WPN.ramp(def);
    if (col !== 'steel') pxFx(ctx, e.x, e.y, R1 + 2, R1 + 2, col, (dx, dy) => { const b = R1 - rad(dx, dy), q = S.q(dx, dy), g = (q - S.f * 0.75) / (1 - S.f * 0.75); return q > 1 || g <= 0 || b < 0 || b > rim * 1.5 * Math.min(1, g * 2) ? 0 : (0.35 + 0.6 * g - (b > rim ? 0.3 : 0)) * (ring ? 0.8 : 1); }, { k: id + 'r', r0: R1 - rim * 2, r1: R1 });   // 屬性、重擊的顏色只在外緣，劍身和拖影一律鋼色
    pxFx(ctx, e.x, e.y, R1 + 2, R1 + 2, 'steel', (dx, dy) => {
      const r = rad(dx, dy), q = S.q(dx, dy), b = R1 - r; if (q > 1 || b < 0) return 0; const g = (q - S.f * 0.75) / (1 - S.f * 0.75); if (g <= 0) return 0; if (col !== 'steel' && b < rim * 1.5 * Math.min(1, g * 2)) return 0;
      if ((1 - q) * S.A * r < 3.2 * G && r > R1 * 0.28 && S.f < 0.4) return 0.95;   // 劍身
      const w = W1 * Math.min(1, 0.25 + g * 1.1); if (b > w) return 0; if (b < rim * Math.min(1, g * 2)) return 0.4 + 0.62 * g;   // 外緣
      const n = noise2(r / (3.2 * G), q * 2.2 + 7, sd); return (0.3 + 0.42 * g) * (0.62 + 0.7 * n) * (1 - 0.6 * b / w) * (1 - 0.6 * S.f) * dim;
    }, { k: id, r0: Math.min(R1 * 0.28, R1 - W1), r1: R1 });
    for (let i = 0; i < (hv ? 12 : 8); i++) { const s = (i + 0.5) / (hv ? 12 : 8), u = clamp((S.k - s) * 0.5 + S.f * 0.8, 0, 1); if (u <= 0 || u >= 1) continue; const a = S.st + S.d * S.all * s, h = hash2(i, 3, sd), r = R1 * (0.72 + 0.2 * h); ctx.fillStyle = fxStep('ash', u < 0.5 ? 2 : 1); const n = u < 0.6 ? 3 : 2; ctx.fillRect(e0.x + Math.cos(a) * r, e0.y + Math.sin(a) * r - (3 + 5 * h) * Math.sin(Math.PI * u) * G, n * G, n * G); }
  },
  // 盾：平的一面牆（一段一段直邊，不是弧）往前推到外緣，後面跟幾條直的風線。一圈＝往四面推
  shield(ctx, e, e0, anim, def, id) {
    const { k, f } = bluntT(anim, def, 0.2), G = 1 / CFG.VIEW.worldPx, R1 = def.range, hv = def.heavy || def.big, A = Math.min(TAU, def.arc), ring = A >= 6, col = WPN.elem(def); if (k <= 0 || f >= 1) return;
    const N = Math.max(4, Math.round(A * R1 / 42)), o = ring ? e0 : e, rr = R1 * (0.4 + 0.6 * k), H = (hv ? 17 : 12) * G * (1 - 0.6 * f), half = A / N / 2, sd = WPN.seed(anim);
    pxFx(ctx, o.x, o.y, R1 + 2, R1 + 2, col || 'plank', (dx, dy) => {
      const q = mod(Math.atan2(dy, dx) - anim.a + A / 2, TAU) / A; if (q > 1) return 0; const s = q * N, i = Math.floor(s), c = (s - i - 0.5) * 2 * half, R0 = rad(dx, dy), d = R0 * Math.cos(c), v = R0 * Math.sin(c), L = rr * Math.cos(half), wide = rr * Math.sin(half), b = L - d, edge = wide - Math.abs(v) - (0.5 + 4 * f) * G; if (b < 0 || edge < 0) return 0;
      if (b < 3 * G) return 0.95 * (1 - f * f); if (b < H) return (0.62 - 0.42 * b / H) * (1 - f);   // 前緣一道亮邊，往後暗下去
      const t = (b - H * 0.5) / (R1 * 0.4); return k > 0.3 && t < 1 && Math.abs(mod(v / (8 * G) + hash2(i, 2, sd), 1) - 0.5) < 0.1 ? 0.6 * (1 - t) * (1 - f) : 0;
    }, { k: id, r0: R1 * 0.12, r1: R1 });
  },
  // 鏟：刨出一道溝，土從溝裡往外潑到打得到的邊；沒有亮邊
  shovel(ctx, e, e0, anim, def, id) {
    const S = WPN.arc(anim, def, 0.24), G = 1 / CFG.VIEW.worldPx, R1 = def.range, hv = def.heavy || def.big, sd = WPN.seed(anim), ring = def.arc >= 6, o = ring ? e0 : e, col = WPN.elem(def); if (S.A < 0.05 || S.f >= 1) return;
    pxFx(ctx, o.x, o.y, R1 + 2, R1 + 2, 'clod', (dx, dy) => {
      const r = rad(dx, dy), q = S.q(dx, dy); if (q > 1 || r > R1) return 0; const g = (q - S.f * 0.4) / (1 - S.f * 0.4); if (g <= 0) return 0; const r0 = R1 * 0.6, t = (r - r0) / (R1 - r0);
      if (Math.abs(t) < (hv ? 0.12 : 0.09)) return t < -0.03 ? 0.14 * (1 - S.f) : (ring ? 0.42 : 0.55 + 0.35 * g) * (1 - S.f);   // 溝：裡面暗、外唇亮
      if (R1 - r < (ring ? 1.7 : hv ? 3 : 2.2) * G * Math.min(1, g * 2)) return (0.6 + 0.5 * g) * (ring ? 0.85 : 1) * (1 - S.f);   // 打得到的邊：一道亮的
      if (t <= 0) return 0; const front = Math.min(1, (1 - q) * 3 + 0.25 + S.f * 2); if (t > front) return 0;   // 土剛離開鏟子還沒飛到外面
      const c = noise2(Math.cos(q * S.A) * r / (4.5 * G), Math.sin(q * S.A) * r / (4.5 * G), sd + 3), den = (ring ? 0.5 : 0.62) - 0.16 * t - 0.5 * S.f; return c > 1 - den ? (ring ? 0.38 : 0.56) * (0.7 + 0.8 * (c - 0.4)) * (0.75 + 0.35 * g) : 0;
    }, { k: id, r0: R1 * 0.5, r1: R1 });
    const N = Math.round((hv ? 13 : 8) * (ring ? 1.6 : 1)); for (let i = 0; i < N; i++) { const h = hash2(i, 5, sd), s = (i + 0.3 + 0.5 * h) / N, u = clamp((S.k - s) * 0.6 + S.f * 0.75, 0, 1); if (u <= 0 || u >= 1) continue; const a = S.st + S.d * S.all * s, z = Math.sin(Math.PI * u) * (7 + 7 * h) * (hv ? 1.3 : 1), r = Math.min(lerp(R1 * 0.6, R1 * 0.95, u), R1 - (3 + z * Math.max(0, -Math.sin(a)) / CFG.VIEW.tilt) * G); WPN.bit(ctx, o.x + Math.cos(a) * r, o.y + Math.sin(a) * r, z, 2 + (i % 3) + (hv ? 1 : 0), i % 4 === 3 && col ? fxStep(col, 3) : CLOD_C[i % 3]); }
  },
  // 杖：兩道細的金線中間一格一格的光芒（像彩繪玻璃的光環），杖頭經過的地方留下小十字星
  scepter(ctx, e, e0, anim, def, id) {
    const S = WPN.arc(anim, def, 0.2), G = 1 / CFG.VIEW.worldPx, R1 = def.range, hv = def.heavy || def.big, ring = def.arc >= 6, o = ring ? e0 : e, r2 = R1 * (hv ? 0.66 : 0.74), n = Math.max(4, Math.round(S.all * R1 / 17)), col = WPN.elem(def); if (S.A < 0.05 || S.f >= 1) return;
    pxFx(ctx, o.x, o.y, R1 + 2, R1 + 2, 'light', (dx, dy) => {
      const r = rad(dx, dy), q = S.q(dx, dy); if (q > 1) return 0; const g = (q - S.f * 0.7) / (1 - S.f * 0.7); if (g <= 0) return 0; const b = R1 - r;
      if (b < (hv ? 3.4 : 2.2) * G) return (0.35 + 0.5 * g) * (1 - 0.6 * S.f); if (Math.abs(r - r2) < G * 0.8) return 0.55 * g * (1 - S.f); if (r < r2) return 0;
      const c = Math.abs(mod(q * S.A / S.all * n, 1) - 0.5) / n * S.all * r; return c < 1.7 * G * (r - r2) / (R1 - r2) + 0.4 * G ? 0.6 * g * (1 - S.f) : 0.09 * g * (1 - S.f);
    }, { k: id, r0: r2 - 2 * G, r1: R1 });
    const N = Math.max(3, Math.round(S.all * 2)); for (let i = 0; i < N; i++) { const s = (i + 0.6) / N, age = (S.k - s) * 0.12 + Math.max(0, S.late); if (S.k < s || age > 0.26) continue; const a = S.st + S.d * S.all * s, r = R1 - 7 * G, c = age < 0.05 ? 2 : age < 0.14 ? (hv ? 4 : 3) : 1, x = o.x + Math.cos(a) * r, y = o.y + Math.sin(a) * r; ctx.save(); upright(ctx, x, y); ctx.fillStyle = col ? fxStep(col, 3) : '#ffe08a'; ctx.fillRect(x - c * G, y, (2 * c + 1) * G, G); ctx.fillRect(x, y - c * G, G, (2 * c + 1) * G); ctx.fillStyle = '#fff8e0'; ctx.fillRect(x, y, G, G); ctx.restore(); }
  },
  // 瓶子揮近身的：手上的小刀，畫法同短刀
  flask(...a) { WPN_SWING[a[4].arc >= 6 ? 'cloud' : 'dagger'](...a); },
  // 弓的一圈：踩下去往外的冰霜／塵；瓶子的一圈：從腳邊滾出去的霧
  bow(...a) { WPN_SWING.cloud(...a); },
  cloud(ctx, e, e0, anim, def, id) { const { k, f } = bluntT(anim, def, 0.3); if (k > 0 && f < 1) (def.chill ? iceRing : mistRing)(ctx, e0.x, e0.y, def.range, 0.3 + 0.7 * k, f, id, WPN.seed(anim), WPN.ramp(def)); },
};
// 冰的一圈：一根一根朝外的冰尖＋打得到的邊（踏霜、冰雨、碎冰共用）；g 長到幾成、f 散掉幾成
function iceRing(ctx, x, y, R1, g, f, id, sd) {
  const G = 1 / CFG.VIEW.worldPx, r1 = R1 * g, n = Math.max(10, Math.round(R1 / 6));
  pxFx(ctx, x, y, R1 + 2, R1 + 2, 'chill', (dx, dy) => { const r = rad(dx, dy), a = mod(Math.atan2(dy, dx), TAU) / TAU * n, i = Math.floor(a), c = Math.abs(a - i - 0.5) * 2, b = r1 - r; if (b < 0) return 0; if (b < G * 1.2 && g > 0.9) return 0.5 * (1 - f); const L = r1 * (0.2 + 0.2 * hash2(i, 3, sd)), v = c / n * Math.PI * r, w = 4.5 * G * (1 - b / L); return b < L && v < w ? (v < w * 0.4 ? 0.95 : 0.55) * (1 - f) : 0; }, { k: id, r0: r1 * 0.5, r1: R1 });
}
// 毒的一圈：一團一團往外滾的霧（毒霧、毒擴散共用）
function mistRing(ctx, x, y, R1, g, f, id, sd, ramp = 'poison') {
  const G = 1 / CFG.VIEW.worldPx, r1 = R1 * g, n = Math.max(10, Math.round(R1 / 6));
  pxFx(ctx, x, y, R1 + 2, R1 + 2, ramp, (dx, dy) => { const r = rad(dx, dy), a = mod(Math.atan2(dy, dx), TAU) / TAU * n, i = Math.floor(a), c = Math.abs(a - i - 0.5) * 2, b = r1 - r; if (b < 0) return 0; if (b < G * 1.2 && g > 0.9) return 0.5 * (1 - f); const L = r1 * (0.24 + 0.1 * hash2(i, 3, sd)) * (1 - 0.3 * f), p = noise2(dx / (7 * G), dy / (7 * G), sd); return b < L * (1 - c * c * 0.5) && p > 0.3 + 0.5 * f ? (0.25 + 0.5 * p) * (1 - b / L * 0.6) * (1 - 0.7 * f) : 0; }, { k: id, r0: r1 * 0.5, r1: R1 });
}
// 砸在前面的一個圓（鏟、盾照舊：鈍器的裂地圓）。打中前：慢慢收到打得到的邊的虛線
const cMark = (ctx, c, anim, def, col, id) => { const k = anim.t / Math.max(def.hitAt || 0, 0.01); pxDots(ctx, c.x, c.y, def.range * (1.4 - 0.4 * k), col, 0.3 + 0.5 * k, 6, 2, { k: id }); };
const WPN_CIRCLE = {
  // 大劍（躍斬）：地面被劈開——中間一道黑裂口、往外幾條細裂，外緣一圈亮邊；沒有白光
  greatsword(ctx, e, e0, anim, def, id) {
    const c = shapeCenter(e0, def, anim.a), G = 1 / CFG.VIEW.worldPx, R1 = def.range, sd = WPN.seed(anim), late = anim.t - (def.hitAt || 0); if (late < 0) { cMark(ctx, c, anim, def, 'steel', id); return; } const f = clamp((late - 0.12) / 0.26, 0, 1), k = 1 - (1 - Math.min(1, late / 0.07)) ** 2; if (f >= 1) return;
    pxFx(ctx, c.x, c.y, R1 + 2, R1 + 2, 'ash', (dx, dy) => { const r = rad(dx, dy), b = R1 - r; if (b < 0) return 0; if (b < 2.6 * G) return 0.95 * (1 - f);
      const u = dx * Math.cos(anim.a) + dy * Math.sin(anim.a), v = -dx * Math.sin(anim.a) + dy * Math.cos(anim.a), z = (noise2(u / 9, sd, 1) - 0.5) * 9, w = 7 * (1 - Math.abs(u) / R1) * k, q = Math.abs(v - z); if (q < w * 0.6) return 0; if (q < w) return 0.9 * (1 - f);
      const a = mod(Math.atan2(dy, dx) / TAU * 9 + (noise2(r / 8, sd, 2) - 0.5) * 0.5, 1), off = Math.abs(a - 0.5) / 9 * TAU * r; return off < 1.6 * G * (1 - r / R1) + 0.3 * G && r < R1 * 0.85 * k ? 0.6 * (1 - f) : 0.13 * (1 - f); }, { k: id + 'c' });
    for (let i = 0; i < 10; i++) { const h = hash2(i, 5, sd), u = late / (0.24 + 0.12 * h); if (u >= 1) continue; const a = i / 10 * TAU + h, r = R1 * (0.2 + 0.6 * h * u + 0.15 * u); WPN.bit(ctx, c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, Math.sin(Math.PI * u) * (10 + 9 * h), 3 + i % 2, ['#8a7a66', '#6e6052', '#dccfb8'][i % 3]); }
  },
  // 杖（聖錘、聖域）：落下來的彩繪玻璃圓窗，跟揮的光環同一套
  scepter(ctx, e, e0, anim, def, id) {
    const c = shapeCenter(e0, def, anim.a), G = 1 / CFG.VIEW.worldPx, R1 = def.range, late = anim.t - (def.hitAt || 0), hv = def.heavy; if (late < 0) { cMark(ctx, c, anim, def, 'light', id); return; } const f = clamp((late - 0.1) / 0.28, 0, 1), n = 16, r2 = R1 * 0.72, r3 = R1 * 0.3; if (f >= 1) return;
    pxFx(ctx, c.x, c.y, R1 + 2, R1 + 2, 'light', (dx, dy) => { const r = rad(dx, dy), b = R1 - r; if (b < 0) return 0; if (b < (hv ? 3 : 2.2) * G) return 0.72 * (1 - 0.8 * f); if (Math.abs(r - r2) < G || Math.abs(r - r3) < G) return 0.45 * (1 - f);
      const m = r > r2 ? n : n / 2, q = Math.abs(mod(Math.atan2(dy, dx) / TAU * m, 1) - 0.5) / m * TAU * r; if (r > r3 && q < G) return 0.4 * (1 - f); if (r < r3 && (Math.abs(dx) < 1.6 * G || Math.abs(dy) < 1.6 * G)) return 0.8 * (1 - f); return (r > r2 ? 0.08 : 0.15) * (1 - f); }, { k: id + 'c' });
    const col = WPN.elem(def); for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU, x = c.x + Math.cos(a) * R1 * 0.86, y = c.y + Math.sin(a) * R1 * 0.86, m = late < 0.08 ? 3 : late < 0.2 ? 2 : 1; ctx.save(); upright(ctx, x, y); ctx.fillStyle = col ? fxStep(col, 3) : '#ffe08a'; const h = Math.round(late * 60) * G; ctx.fillRect(x - m * G, y - h, (2 * m + 1) * G, G); ctx.fillRect(x, y - m * G - h, G, (2 * m + 1) * G); ctx.restore(); }
  },
  // 弓（冰雨）：冰錐從上面掉下來插在圈裡，地上一圈冰尖
  bow(ctx, e, e0, anim, def, id) {
    const c = shapeCenter(e0, def, anim.a), G = 1 / CFG.VIEW.worldPx, hit = def.hitAt || 0, R1 = def.range, late = anim.t - hit, sd = WPN.seed(anim); if (late < 0) cMark(ctx, c, anim, def, WPN.ramp(def), id); const f = clamp((late - 0.12) / 0.3, 0, 1); if (f >= 1) return;
    if (late >= 0) iceRing(ctx, c.x, c.y, R1, 0.5 + 0.5 * Math.min(1, late / 0.06), f, id + 'c', sd);
    for (let i = 0; i < 9; i++) { const h = hash2(i, 5, sd), a = i * 2.4 + h, d = R1 * 0.66 * Math.sqrt((i + 0.5) / 9), z = Math.max(0, -late - 0.012 * (i % 4)) * 900; if (z > 90) continue; ctx.globalAlpha = 1 - f; icicle(ctx, c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, z, 11 + Math.round(6 * h), late >= 0); ctx.globalAlpha = 1; }
  },
};
WPN_CIRCLE.greatsword.ground = WPN_CIRCLE.scepter.ground = 1;
// 一根冰錐：掉下來尖朝下，插住以後尖朝上（跟怪腳邊的冰同一種）；n 幾格高
function icicle(ctx, x, y, z, n, up) {
  const G = 1 / CFG.VIEW.worldPx; ctx.save(); upright(ctx, x, y); x = Math.round(x / G) * G; y = Math.round(y / G) * G - Math.round(z) * G;
  for (const [m, c] of [[1, INK], [0, '#5fb4dc']]) { ctx.fillStyle = c; for (let j = 0; j < n; j++) { const w = Math.max(1, Math.round((up ? 1 - j / n : j / n) * n * 0.45)); ctx.fillRect(x + (-(w >> 1) - m) * G, y - (j + 1 + m) * G, (w + 2 * m) * G, (1 + 2 * m) * G); } }
  ctx.fillStyle = '#e8f8ff'; for (let j = 1; j < n - 1; j++) { const w = Math.round((up ? 1 - j / n : j / n) * n * 0.45); if (w > 1) ctx.fillRect(x - (w >> 1) * G, y - (j + 1) * G, G * (w > 3 ? 2 : 1), G); } ctx.restore();
}
// 怪身上的冰冷：腳邊長出冰錐，一層多一根（凍住＝整塊冰，照舊）。電＝身上竄電、毒＝冒毒煙，本來就有
function drawChill(ctx, v, r, n) { for (let i = 0; i < Math.min(5, n + 1); i++) { const a = [0.9, 2.3, 1.55, 0.35, 2.85][i]; icicle(ctx, v.x + Math.cos(a) * r * 1.05, v.y + Math.sin(a) * r * 0.75, 0, [9, 8, 6, 7, 6][i], true); } }
// 直線（突刺、連刺）：一長兩短三道細線，跟短刀揮的同一套；大劍那種重的照舊
const WPN_LINE = { dagger(ctx, e, e0, anim, def, id) {
  const end = (def.hitAt || 0) + 0.03, k = clamp(anim.t / end, 0, 1), f = clamp((anim.t - end) / 0.12, 0, 1), G = 1 / CFG.VIEW.worldPx; if (f >= 1) return;
  (def.dirs || [0]).forEach((off, i) => { const a = anim.a + off, L = animLen(anim, def, a) * k; [[0, 1, 0.1, 5], [-5, 0.8, 0.25, 3], [5, 0.7, 0.3, 3]].forEach(([v, m, s, w], j) => { const x0 = Math.max(20, L * lerp(s, m * 0.75, f)); if (L * m > x0 + 4) pxStreak(ctx, e.x - Math.sin(a) * v * G, e.y + Math.cos(a) * v * G, a, x0, L * m, w, WPN.ramp(def), 1 - f * f, { k: id + i + j }); }); });
} };
// 箭：真的一支箭（羽毛、箭桿、箭頭）飛過去，後面一條很細的風線。重箭大一號
const ARROW = ['FFF...........K....', '.FFF..........HK...', '..FFFKKKKKKKKKHHK..', '..KWWWWWWWWWWWWHHHK', '..FFFKKKKKKKKKHHK..', '.FFF..........HK...', 'FFF...........K....'], ARROW_C = { K: INK, W: '#c89a62' };
function arrowPic(big, ramp, a) {   // 照 32 個方向各做一張
  const q = Math.round(a / (Math.PI / 16)); return spriteOf(`arw|${q}|${big}|${ramp || ''}`, 24, g => {
    const G = 1 / CFG.VIEW.worldPx, c = Math.cos(q * Math.PI / 16), n = Math.sin(q * Math.PI / 16), M = Math.ceil(13 * big);
    for (let j = -M; j <= M; j++) for (let i = -M; i <= M; i++) { const u = Math.round((i * c + j * n) / big + 9), v = Math.round((-i * n + j * c) / big + 3), ch = ARROW[v] && ARROW[v][u]; if (ch && ch !== '.') { g.fillStyle = ARROW_C[ch] || (ch === 'H' ? (ramp ? fxStep(ramp, 3) : '#F3E6CC') : ramp ? fxStep(ramp, 2)  : '#F3E6CC'); g.fillRect(i * G, j * G, G, G); } }
  }, { raw: true });
}
function WPN_ARROW(ctx, e, e0, anim, def, id) {
  const G = 1 / CFG.VIEW.worldPx, end = (def.hitAt || 0) + 0.03, k = clamp(anim.t / end, 0, 1), late = anim.t - end, f = clamp(1 - late / 0.12, 0, 1), col = WPN.elem(def), big = def.heavy || def.aa === 2 ? 1.45 : def.twin ? 0.8 : 1.15; if (f <= 0) return;
  (def.dirs || [0]).forEach((off, i) => {
    const a = anim.a + off, L = animLen(anim, def, a), h = Math.max(Math.min(14, L), L * k), x = e.x + Math.cos(a) * h, y = e.y + Math.sin(a) * h;
    pxStreak(ctx, e.x, e.y, a, Math.max(8, h - (big > 1.3 ? 150 : 100)), h - 8 * big, 2 * big, WPN.ramp(def), f * 0.8, { k: id + i }); if (late > 0.03) return;
    ctx.save(); upright(ctx, x, y); const s = arrowPic(big, col, viewAng(a)); blit(ctx, s, x - Math.cos(viewAng(a)) * 8 * big * G, y - Math.sin(viewAng(a)) * 8 * big * G); ctx.restore();
  });
}

// ---------- 打中：Fx.whits 的 { x, y, h 離地幾格, a 打的方向（畫面上的角度）, w 哪種武器, hv, el 屬性, al, t } ----------
const WPN_HIT = {
  life: { dagger: 0.2, greatsword: 0.34, shield: 0.3, shovel: 0.36, scepter: 0.42, bow: 0.42, flask: 0.34 },
  // 短刀：兩道很短的細痕一前一後
  dagger(ctx, q, B, G) { [[0, -0.7, 26], [0.045, 0.75, 21]].forEach(([d, o, L], i) => { const t = q.t - d; if (t > 0 && t < 0.14) pxCut(ctx, 0, (i ? 3 : -3) * G, o, L * 2 * q.z * G, 2.8 * G, q.el || 'steel', 1 - (t / 0.14) ** 2, { up: 1, k: q.id + i }); }); for (let i = 0; i < 4; i++) B(i, 20, 2, q.el ? fxStep(q.el, 3) : '#dccfb8', 0.18, 1); },
  // 大劍：一道斜的大裂口，先亮再暗下來；大塊碎屑往後飛
  greatsword(ctx, q, B, G) { const u = q.t / 0.26, s = Math.cos(q.a) < 0 ? -1 : 1; if (u < 1) { pxCut(ctx, 0, 0, s * 0.62, 76 * Math.min(1.2, q.z) * G, (11 - 7 * u) * Math.min(1.2, q.z) * G, u < 0.25 ? q.el || 'steel' : q.el || 'ash', 1 - u * u, { up: 1, k: q.id }); ctx.fillStyle = INK; if (u < 0.7) for (let i = -26; i <= 26; i++) { const w = Math.round(3 * (1 - Math.abs(i) / 27)); ctx.fillRect(Math.round(Math.cos(s * 0.62) * i * q.z - w / 2) * G, Math.round(Math.sin(s * 0.62) * i * q.z - w / 2) * G, w * G, w * G); } } for (let i = 0; i < 6; i++) B(i, 34, 4, ['#8a7a66', '#6e6052', '#dccfb8'][i % 3], 0.34, 1.3); },
  // 盾：一圈扁扁的震波從打中的地方彈開，四角短線；石屑
  shield(ctx, q, B, G) { const u = q.t / 0.2; if (u < 1) { const r = (10 + 22 * (1 - (1 - u) ** 2)) * q.z * G; pxFx(ctx, 0, 0, r + 9 * G, r + 9 * G, q.el || 'plank', (dx, dy) => { const d = rad(dx, dy), a = mod(Math.atan2(dy, dx) / TAU * 8, 1), c = Math.abs(a - 0.5); if (d < r && d > r - (6 - 4 * u) * G) return (1 - u) * 1.05; return d > r + 2 * G && d < r + 8 * G * (1 - u * 0.5) && c < 0.09 ? 0.8 * (1 - u) : 0; }, { up: 1, k: q.id }); } for (let i = 0; i < 5; i++) B(i, 22, 3, BLUNT.shield.bits[i % 3], 0.3, 1); },
  // 鏟：一捧土往後上方潑開
  shovel(ctx, q, B, G) { const u = q.t / 0.3, s = Math.cos(q.a) < 0 ? -1 : 1; if (u < 1) { const r = (12 + 12 * u) * q.z * G; pxFx(ctx, s * 7 * G, -4 * G, r, r, 'clod', (dx, dy) => { const n = noise2(dx / (4 * G) + 9, dy / (4 * G) + 9, q.n); return rad(dx, dy) < r * (0.55 + 0.45 * n) && n > 0.2 + 0.7 * u ? 0.45 + 0.55 * n : 0; }, { up: 1, k: q.id }); } for (let i = 0; i < 9; i++) B(i, 30, 3 + i % 2, i % 4 === 3 && q.el ? fxStep(q.el, 3) : CLOD_C[i % 3], 0.36, 1.5); },
  // 杖：一個小十字光，光屑往上飄（跟聖光彈的十字同一種，小一號、不發光暈）
  scepter(ctx, q, B, G) { const k = clamp(1 - (q.t - 0.04) / 0.14, 0, 1), V = Math.round(27 * q.z * k), H = Math.round(17 * q.z * k); if (k > 0) for (const [c, m, L] of [[q.el ? fxStep(q.el, 2) : '#d0a650', 2.6, 1], ['#fff0a0', 1, 0.8]]) { ctx.fillStyle = c; for (let i = -V; i <= V * 0.6; i++) if (Math.abs(i) <= V * L) { const n = Math.round(m * (1 - Math.abs(i) / (V + 1))); ctx.fillRect(-n * G, i * G, (2 * n + 1) * G, G); } for (let i = -H; i <= H; i++) if (Math.abs(i) <= H * L) { const n = Math.round(m * (1 - Math.abs(i) / (H + 1))); ctx.fillRect(i * G, -n * G, G, (2 * n + 1) * G); } } for (let i = 0; i < 5; i++) { const s = q.t - 0.03 - i * 0.02; if (s < 0 || s > 0.36) continue; ctx.fillStyle = q.el && i % 2 ? fxStep(q.el, 3) : s < 0.18 ? '#fff0a0' : '#d0a650'; const n = s < 0.18 ? 2 : 1; ctx.fillRect(Math.round((hash2(i, 3, q.n) - 0.5) * 28) * G, (8 - Math.round(s * 62 + 10 * hash2(i, 5, q.n))) * G, n * G, n * G); } },
  // 箭：插在身上抖兩下，另一邊噴出幾條細木屑
  bow(ctx, q, B, G) { const c = Math.cos(q.a), s = Math.sin(q.a), w = q.t < 0.16 ? Math.sin(q.t * 90) * 0.12 * (1 - q.t / 0.16) : 0; ctx.save(); ctx.globalAlpha *= clamp((0.42 - q.t) / 0.1, 0, 1); blit(ctx, arrowPic(q.z > 1.1 ? 1.45 : 1.15, q.el, q.a + w), -c * 17 * G, -s * 17 * G); ctx.restore(); if (q.t < 0.12) pxStreak(ctx, 0, 0, q.a, 4 * G, (16 + 200 * q.t) * q.z * G, 3 * G, q.el || 'steel', 1 - q.t / 0.12, { up: 1, k: q.id }); for (let i = 0; i < 4; i++) B(i, 24, 2, i % 2 ? '#a8784a' : q.el ? fxStep(q.el, 3) : '#dccfb8', 0.24, 0.8); },
  // 瓶子：碎玻璃一片一片、毒漿滴下來
  flask(ctx, q, B, G) { for (let i = 0; i < 6; i++) { const s = q.t - i * 0.015; if (s < 0 || s > 0.3) continue; const x = Math.round((i - 2.5) * 6 + (hash2(i, 3, q.n) - 0.5) * 6), y = Math.round(-9 + 8 * hash2(i, 7, q.n) + 260 * s * s), L = 2 + Math.round(Math.min(4, s * 34)); ctx.fillStyle = fxStep(q.el || 'poison', s < 0.12 ? 3 : 2); ctx.fillRect(x * G, (y - L) * G, 2 * G, L * G); ctx.fillStyle = fxStep(q.el || 'poison', 1); ctx.fillRect(x * G, y * G, 2 * G, G); } },
};
// 屬性的碎點：不管哪把武器、放掉的那一下都一樣。電＝短折線、毒＝往下滴、冰＝小冰片
const ELEM_BIT = {
  shock(ctx, q, G) { if (q.t > 0.2) return; const s = Math.floor(q.t * 25); for (let i = 0; i < 4; i++) { let x = 0, y = 0, a = i * 1.57 + hash2(i, s, q.n) * 1.2; x = Math.cos(a) * 9; y = Math.sin(a) * 7; for (let j = 0; j < 3; j++) { a += (j % 2 ? 1 : -1) * 0.9; for (let m = 0; m < 5; m++) { x += Math.cos(a); y += Math.sin(a); ctx.fillStyle = q.t < 0.08 ? '#f0e8ff' : '#b48ae0'; ctx.fillRect(Math.round(x) * G, Math.round(y) * G, G * (j ? 1 : 2), G); } } } },
  poison(ctx, q, G) { WPN_HIT.flask(ctx, q, null, G); },
  chill(ctx, q, G) { const u = q.t / 0.3; if (u >= 1) return; for (let i = 0; i < 6; i++) { const a = i * 1.05 + hash2(i, 2, q.n), d = 8 + 20 * (1 - (1 - u) ** 2) * (0.6 + 0.4 * hash2(i, 4, q.n)), x = Math.round(Math.cos(a) * d), y = Math.round(Math.sin(a) * d * 0.7 + 14 * u * u), n = u < 0.6 ? 2 : 1; ctx.fillStyle = '#5fb4dc'; ctx.fillRect((x - n) * G, y * G, (2 * n + 1) * G, G); ctx.fillRect(x * G, (y - n) * G, G, (2 * n + 1) * G); ctx.fillStyle = '#e8f8ff'; ctx.fillRect(x * G, y * G, G, G); } },
};
const WpnHits = {
  // v 打中誰的位置；a 地上的角度；z 大小
  add(v, a, h, w, def, heavy, mate) { if (Fx.whits.length > 40) Fx.whits.shift(); this.n = (this.n || 0) + 1; Fx.whits.push({ x: v.x, y: v.y, h, a: viewAng(a), w, z: heavy > 0 ? 1.4 : def.twin ? 0.8 : 1, hv: heavy > 0, el: WPN.elem(def), al: mate ? 0.6 : 1, t: 0, n: this.n % 97, id: 'wh' + this.n }); },
  draw(ctx) {
    const G = 1 / CFG.VIEW.worldPx;
    for (const q of Fx.whits) { const D = WPN_HIT[q.w]; if (!D || q.t > WPN_HIT.life[q.w]) continue; ctx.save(); upright(ctx, q.x, q.y); ctx.translate(q.x, q.y - q.h * G); ctx.globalAlpha = q.al;
      if (ELEM_BIT[q.el]) ELEM_BIT[q.el](ctx, q, G);
      // 碎屑：往打的方向 ±50° 飛、跳起來掉下去；far 幾格遠、n 幾格大
      D(ctx, q, (i, far, n, c, life, hop) => { const u = q.t / life; if (u >= 1) return; const h = hash2(i, 9, q.n), b = q.a + (hash2(i, 4, q.n) - 0.5) * 1.8, d = far * q.z * (0.5 + 0.6 * h) * (1 - (1 - u) ** 2), m = Math.max(1, Math.round(n * q.z * (u > 0.75 ? 0.6 : 1))), x = Math.round(Math.cos(b) * d), y = Math.round(Math.sin(b) * d * 0.6 - Math.sin(Math.PI * u) * 12 * hop * (0.6 + 0.5 * h) + u * q.h * 0.7); ctx.fillStyle = INK; ctx.fillRect((x - 1) * G, (y - 1) * G, (m + 2) * G, (m + 2) * G); ctx.fillStyle = c; ctx.fillRect(x * G, y * G, m * G, m * G); }, G); ctx.restore(); }
  },
};
// 瓶子落地：碎玻璃＋一灘濺開的毒漿（邊到打得到的範圍），換掉原本那圈光和圓點。q：{ x, y, r, t }，放 Fx.spills
function drawSpill(ctx, q) {
  if (q.k) { const g = 1 - (1 - Math.min(1, q.t / 0.16)) ** 3, f = clamp((q.t - 0.14) / 0.34, 0, 1); if (f < 1) (q.k === 'ice' ? iceRing : mistRing)(ctx, q.x, q.y, q.r, 0.25 + 0.75 * g, f, q, q.n); return; }   // 放掉：碎冰、毒擴散
  const u = q.t / 0.5; if (u >= 1) return; const G = 1 / CFG.VIEW.worldPx, k = 1 - (1 - Math.min(1, q.t / 0.09)) ** 2, f = clamp((q.t - 0.18) / 0.32, 0, 1), R1 = q.r;
  pxFx(ctx, q.x, q.y, R1 + 2, R1 + 2, 'poison', (dx, dy) => {
    const r = rad(dx, dy), t = r / (R1 * k); if (t > 1) return 0; if (R1 * k - r < 2 * G) return 0.8 * (1 - f);   // 打得到的邊：亮
    const hole = clamp((t - 0.38) / 0.22, 0, 1), v = 0.42 + noise2(dx / 11 + 40, dy / 11 + 40, q.n) * 0.62 - t;   // 中間空出來看得到怪
    if (v > 0) return (v < 0.08 ? 0.5 : (q.thick ? 0.3 : 0.17) + 0.1 * noise2(dx / 6, dy / 6, q.n)) * hole * (1 - f);
    return t > 0.5 && noise2(dx / 4 + 9, dy / 4 + 9, q.n + 5) > 0.83 ? 0.5 * (1 - f) : 0;   // 外面幾滴
  }, { k: q });
  for (let i = 0; i < 9; i++) { const h = hash2(i, 6, q.n), t = q.t / (0.26 + 0.14 * h); if (t >= 1) continue; const a = (i + h) / 9 * TAU, d = R1 * (0.35 + 0.55 * h) * t, z = Math.sin(Math.PI * t) * (12 + 12 * h) + 4 * (1 - t), x = q.x + Math.cos(a) * d, y = q.y + Math.sin(a) * d; ctx.save(); upright(ctx, x, y); const s = i % 2 ? 1 : -1, y0 = y - z * G; for (const [m, c] of [[1, INK], [0, i % 3 ? '#9ac8a8' : '#5a7a6a']]) { ctx.fillStyle = c; for (let j = 0; j < 4; j++) ctx.fillRect(x + (s * j * 0.5 - (4 - j) / 2 - m) * G, y0 + (j - m) * G, (4 - j + 2 * m) * G, (1 + 2 * m) * G); } ctx.fillStyle = '#d8f0e0'; ctx.fillRect(x - G, y0, G, G); ctx.restore(); }
}
