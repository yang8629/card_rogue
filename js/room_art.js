// DECKSTRIKE · room_art.js：地圖上的東西長什麼樣（畫面規範「房間裡其他的東西」「打架時的柵欄」）：房間中間的東西、門口佈置、火盆、洞、坑、土堆、冰、墓碑、柵欄、光球、毒瓶、裂牆
//   單位：格（obsPen 的 R），原點在底部中間、往上是負。顏色只用三種：那層的石色（FLOOR_LOOK）、木頭 OBJ_WOOD、鐵和銅；每樣東西最多一個重點色、面積小。火和光不描黑邊（raw），其他照 spriteOf 1 格黑邊
'use strict';

const OBJ_WOOD = { lo: '#2f2116', mid: '#4a3523', hi: '#66492f', edge: '#7d5c3c' }, OBJ_IRON = { lo: '#241f1c', mid: '#3d3631', hi: '#5c534b' }, OBJ_BRASS = { lo: '#5e4520', mid: '#94702f', hi: '#d0a650' };
const FLAME = { warm: ['#5a1a0c', '#b0441c', '#f08a34', '#ffc764', '#fff0b4'], boss: ['#3a0a10', '#8a1a22', '#d0342c', '#ff8a3d', '#ffdca0'] };   // 外→裡；王房的火偏血紅
const WARM = '#ffbe5a';   // 燭光色：營火、燈籠、蠟燭同一個（不用房間的綠、藍當光）
const objLook = () => FLOOR_LOOK[Run.floor % FLOOR_LOOK.length];
// 平的像素影子：一列一列（角色、怪、物件都用這個，不用平滑橢圓）。rx、ry 世界單位
function pxShadow(ctx, x, y, rx, ry, a = 0.35) {
  const P = CFG.VIEW.worldPx, w = Math.max(2, Math.round(rx * P)), h = Math.max(1, Math.round(ry * P * CFG.VIEW.tilt));
  blit(ctx, spriteOf(`shd|${w}|${h}|${a}`, Math.max(rx, 8) + 4, g => { g.fillStyle = `rgba(0,0,0,${a})`; for (let j = -h; j < h; j++) { const q = Math.round(w * Math.sqrt(1 - ((j + 0.5) / h) ** 2)); g.fillRect(-q / P, j / (P * CFG.VIEW.tilt), 2 * q / P, 1 / (P * CFG.VIEW.tilt)); } }, { flat: true, raw: true }), x, y);
}
// 一團像素火：w 半寬、h 高、fr 第幾格（0～7）；外緣參差、頂上飄一兩點火星
function pxFlame(R, x, y, w, h, fr, C) {
  for (let i = -w; i <= w; i++) {
    const q = 1 - Math.abs(i) / (w + 1), hh = Math.round(h * Math.pow(q, 0.8) * (0.72 + 0.42 * hash2(i, fr, 5)) + 1);
    for (let j = 0; j < hh; j++) { const v = q * 1.25 * (1 - j / (hh + 1)) + 0.12 * hash2(i, j + fr * 3, 9); R(x + i, y - j - 1, 1, 1, C[clamp(Math.floor(v * 5), 0, 4)]); }
  }
  for (let k = 0; k < 2; k++) { const s = (fr + k * 4) % 8, sx = Math.round((hash2(k, fr >> 2, 3) - 0.5) * w * 1.6); if (s < 6) R(x + sx, y - h - s * 2 + 2, 1, 1, C[s < 3 ? 3 : 2]); }
}
const flameSprite = (w, h, fr, C, id) => spriteOf(`flm|${w}|${h}|${fr}|${id}`, (h + 18) / (2 * CFG.VIEW.worldPx), g => pxFlame(obsPen(g, objLook()).R, 0, 0, w, h, fr, C), { raw: true });
const stoneBlock = (R, L, x, y, w, h, top) => { R(x, y - top, w, top, L.rim); R(x, y - top, w, 1, L.rimHi); R(x, y, w, h, L.face); R(x, y, 2, h, L.faceLit); R(x, y + h - 1, w, 1, L.faceLine); };
const plank = (R, x, y, w, h, C = OBJ_WOOD) => { R(x, y, w, h, C.mid); R(x, y, w, 1, C.hi); R(x, y + h - 1, w, 1, C.lo); };

// ---------- 火盆：石座、鐵柱、鐵盆、像素火 ----------
function drawBrazier(ctx, col) {
  const fr = animF(8, 8), id = col === ROOM_FIRE.boss ? 'boss' : 'warm', G = 1 / CFG.VIEW.worldPx;
  blit(ctx, spriteOf(`br2|${Run.floor}`, 30, g => {
    const { R } = obsPen(g, objLook()), L = objLook(), I = OBJ_IRON;
    stoneBlock(R, L, -8, -4, 16, 4, 3);
    R(-2, -20, 4, 14, I.mid); R(-2, -20, 1, 14, I.hi); R(-3, -14, 6, 2, I.hi);
    [[-10, 20], [-10, 20], [-9, 18], [-8, 16], [-6, 12], [-4, 8]].forEach(([x, w], j) => { R(x, -27 + j, w, 1, j ? I.mid : I.hi); R(x, -27 + j, 2, 1, I.hi); R(x + w - 2, -27 + j, 2, 1, I.lo); });
    R(-8, -28, 16, 1, '#5a1a0c');
  }), 0, 0);
  blit(ctx, flameSprite(7, 17, fr, FLAME[id], id), 0, -27 * G);
}
// ---------- 守墓騎士的墓碑：跟地上的墓碑群同一套，亮一階（自己人的東西）；冒出來是從地裡往上推，不是拉長 ----------
function drawStone(ctx, s) {
  const G = 1 / CFG.VIEW.worldPx, H = 46, w = Math.round(s.r * 1.2 / G), up = Math.ceil(clamp(s.t / 0.15, 0, 1) * 4) / 4, left = s.life - s.t, a = left < 1 ? 0.35 + 0.65 * left : 1, L = objLook();
  pxShadow(ctx, s.x + 5, s.y + 2, s.r * 1.35, s.r * 0.5);
  const x = s.x + (left < 1 ? Math.round(Math.sin(W.t * 40)) * G : 0);
  ctx.save(); upright(ctx, x, s.y); ctx.globalAlpha = a;
  blit(ctx, spriteOf(`stone2|${s.r}|${up}|${Run.floor}`, 40, g => {
    const { R } = obsPen(g, L), F = { face: L.rim, lit: L.rimHi, top: '#857564', line: L.faceLit, dark: L.face };
    g.beginPath(); g.rect(-60, -80, 120, 80); g.clip(); g.translate(0, (1 - up) * H * G);
    for (let j = 0; j < H - 5; j++) { const q = j < w ? Math.round(w * Math.sqrt(1 - (1 - (j + 0.5) / w) ** 2) * 0.5 + w * 0.5 * Math.min(1, (j + 2) / 7)) : w, cut = j > 30 && j < 34 ? 1 : 0; R(-q, -H + j, 2 * q - cut, 1, F.face); R(-q, -H + j, 3, 1, F.lit); R(q - 2 - cut, -H + j, 2, 1, F.dark); if (j < 2) R(-q, -H + j, 2 * q, 1, j ? F.lit : F.top); }
    R(-1, -H + 9, 3, 17, F.dark); R(-6, -H + 14, 13, 3, F.dark); R(2, -H + 9, 1, 17, F.lit); R(-6, -H + 17, 13, 1, F.lit);   // 刻的十字：暗槽＋一格亮邊
    for (const [a1, b1, w1, h1] of [[8, 5, 1, 4], [9, 9, 1, 3], [10, 12, 2, 1], [11, 13, 1, 4]]) R(a1, -H + b1, w1, h1, F.dark);   // 裂縫
    for (const [a1, b1, w1] of [[-15, 33, 6], [-13, 34, 9], [-9, 35, 7]]) R(a1, -H + b1, w1, 1, F.dark);
    stoneBlock(R, { rim: F.lit, rimHi: F.top, face: F.face, faceLit: F.lit, faceLine: F.dark }, -w - 3, -5, 2 * w + 6, 5, 2);
    for (const [a1, w1] of [[-w - 1, 4], [w - 6, 5]]) R(a1, -1, w1, 1, '#3d4a2c');
  }), x, s.y);
  ctx.restore();
}
// ---------- 門口的佈置（光：寶箱金、商店和休息都是燭光色、加格台紫；半徑 26、最亮 0.16） ----------
const DOOR_DECOR = {
  chest(g, s) { const { R } = obsPen(g, objLook()), B = OBJ_BRASS;   // 破掉的錢袋、散出來的幾枚
    [[3, 6], [2, 8], [1, 10], [0, 12], [0, 12], [1, 11]].forEach(([x, w], j) => { R(s * 6 - 6 + x, -8 + j, w, 1, '#4a3a2a'); R(s * 6 - 6 + x, -8 + j, 2, 1, '#66523c'); }); R(s * 6 - 3, -10, 5, 2, '#66523c'); R(s * 6 - 3, -8, 5, 1, '#8a6a3a');
    for (const [x, y] of [[-9, 1], [-5, 3], [-2, 0], [-13, 3], [2, 3], [-7, -1]]) { R(x * s - 2, y - 2, 4, 2, B.mid); R(x * s - 2, y - 2, 3, 1, B.hi); }
  },
  shop(g, s, t) { const { R } = obsPen(g, objLook()), I = OBJ_IRON, sw = Math.round(Math.sin(t * Math.PI));   // 掛燈籠的木桿、木箱
    R(-2, -42, 4, 42, OBJ_WOOD.mid); R(-2, -42, 1, 42, OBJ_WOOD.hi); R(1, -42, 1, 42, OBJ_WOOD.lo); R(s > 0 ? 2 : -11, -40, 9, 2, OBJ_WOOD.mid); R(-3, -2, 6, 2, OBJ_WOOD.lo);
    const x = 10 * s - 3 + sw; R(x + 2, -38, 2, 2, I.hi); R(x, -36, 6, 1, I.hi); R(x, -35, 6, 6, '#b0702a'); R(x + 1, -34, 4, 4, '#f0b050'); R(x + 2, -33, 2, 2, '#fff0b4'); R(x, -35, 1, 6, I.mid); R(x + 5, -35, 1, 6, I.mid); R(x, -29, 6, 1, I.mid);
    const c = -17 * s - 9; plank(R, c, -14, 18, 5); plank(R, c, -9, 18, 5); plank(R, c, -4, 18, 4); R(c, -14, 2, 14, OBJ_WOOD.hi); R(c + 16, -14, 2, 14, OBJ_WOOD.lo);
  },
  rest(g, s) { const { R } = obsPen(g, objLook());   // 一疊柴：看得到斷面的年輪
    for (const [x, y] of [[-9, 0], [0, 0], [9, 0], [-4, -6], [5, -6], [0, -12]]) { R(x - 3, y - 6, 6, 6, OBJ_WOOD.mid); R(x - 4, y - 5, 8, 4, OBJ_WOOD.mid); R(x - 2, y - 5, 4, 4, '#8a6a48'); R(x - 1, y - 4, 2, 2, OBJ_WOOD.mid); R(x - 3, y - 6, 5, 1, OBJ_WOOD.hi); R(x - 3, y - 1, 6, 1, OBJ_WOOD.lo); }
  },
  table(g, s) { const { R } = obsPen(g, objLook()), B = OBJ_BRASS, W2 = OBJ_WOOD;   // 小凳子上一個骷髏頭，地上幾枚金幣
    R(-10, -14, 20, 4, W2.mid); R(-10, -14, 20, 1, W2.hi); for (const x of [-9, 6]) { R(x, -10, 3, 10, W2.mid); R(x, -10, 1, 10, W2.hi); }
    R(-6, -26, 12, 9, '#c9bda2'); R(-5, -27, 10, 1, '#f3e6cc'); R(-6, -26, 2, 8, '#f3e6cc'); R(-4, -23, 3, 3, '#0a0705'); R(2, -23, 3, 3, '#0a0705'); R(-4, -17, 8, 3, '#b8a88c'); for (const x of [-2, 1]) R(x, -17, 1, 3, '#0a0705');
    for (const [x, y] of [[13, 0], [16, 2], [-14, 2]]) { R(x * s - 2, y - 2, 4, 2, B.mid); R(x * s - 2, y - 2, 3, 1, B.hi); }
  },
  altar(g, s, t) { const { R } = obsPen(g, objLook()), I = OBJ_IRON;   // 矮石柱上一盆小火、垂一條暗紅布
    stoneBlock(R, objLook(), -9, -16, 18, 16, 3); R(-4, -19, 8, 13, '#6a1c22'); R(-4, -19, 1, 13, '#9c2a30'); R(-4, -7, 8, 1, '#94702f'); R(-8, -23, 16, 2, I.hi); R(-7, -21, 14, 2, I.mid); pxFlame(R, 0, -23, 6, 13, Math.round(t * 4), FLAME.boss);
  },
  cell(g, s) { const { R } = obsPen(g, objLook()); R(-10, -2, 20, 2, objLook().rim); for (const [x, h, w] of [[-7, 13, 4], [6, 10, 4], [0, 22, 6]]) pxCrystal(R, x * s, -1, w, h); },
};
// 水晶：左亮右暗兩個面、尖頂一階一階
function pxCrystal(R, x, y, w, h, C = ['#33244c', '#5c4286', '#8a68b8', '#c8a6ec']) {
  const q = w >> 1; for (let j = 0; j < h; j++) { const e = Math.min(q, Math.ceil((j + 1) / 2)), low = j > h - 3 ? 1 : 0; R(x - e + low, y - h + j, e - low, 1, C[2]); R(x, y - h + j, e - low, 1, C[1]); }
  R(x - 1, y - h + 2, 1, Math.round(h * 0.5), C[3]); R(x + q - 1, y - Math.round(h * 0.5), 1, Math.round(h * 0.4), C[0]);
}
const DOOR_GLOW = { table: 0.18, altar: 0.18, chest: 0.18, shop: 0.18, rest: 0.16, cell: 0.18 };
const OBJ_LIGHT = { table: WARM, altar: '#d8542c', chest: '#d0a650', shop: WARM, rest: WARM, cell: '#8a68b8', relic: '#b0708a' };
// ---------- 房間中間的東西：腳下一塊磨平的石台（取代轉動的虛線圈），用過的是「熄了、空了」的樣子，不調透明 ----------
function drawDais(ctx, x, y) {
  const P = CFG.VIEW.worldPx, L = objLook();
  blit(ctx, spriteOf(`dais|${Run.floor}`, 62, g => {
    const pen = decalPen(g), W0 = 46, H0 = 26;
    for (let j = -H0; j < H0; j++) { const q = Math.round(W0 * Math.sqrt(1 - ((j + 0.5) / H0) ** 2)); pen(-q, j, 2 * q, 1, L.floorHi); }
    for (let k = 0; k < 220; k++) { const a = k / 220 * Math.PI * 2, i = Math.round(Math.cos(a) * W0), j = Math.round(Math.sin(a) * H0); if (hash2(k >> 2, 1, 4) < 0.2) continue; pen(i, j, 1, 1, j < 0 ? L.faceLit : L.floorLo); if (j > 6) pen(i, j + 1, 1, 1, '#1a1511'); }
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + 0.2; for (let r = 0.76; r < 0.97; r += 0.02) pen(Math.round(Math.cos(a) * W0 * r), Math.round(Math.sin(a) * H0 * r), 1, 1, L.floorLo); }
    for (let k = 0; k < 160; k++) { const a = k / 160 * Math.PI * 2; if (hash2(k >> 1, 2, 4) > 0.25) pen(Math.round(Math.cos(a) * W0 * 0.75), Math.round(Math.sin(a) * H0 * 0.75), 1, 1, L.floorLo); }
  }, { flat: true, raw: true }), x, y);
}
const OBJ_ART = {
  chest(g, col, used) { const { R } = obsPen(g, objLook()), W2 = OBJ_WOOD, B = OBJ_BRASS, I = OBJ_IRON;
    plank(R, -20, -16, 40, 6); plank(R, -20, -10, 40, 5); plank(R, -20, -5, 40, 5);
    for (const x of [-20, -8, 5, 17]) { R(x, -16, 3, 16, I.mid); R(x, -16, 1, 16, I.hi); }
    if (used) { R(-20, -20, 40, 4, '#0d0907'); R(-20, -21, 40, 1, W2.hi); [[-18, 36], [-19, 38], [-20, 40], [-20, 40], [-20, 40], [-20, 40], [-20, 40]].forEach(([x, w], j) => R(x, -30 + j, w, 1, j < 2 ? W2.mid : W2.lo)); for (const x of [-20, -8, 5, 17]) R(x, -29, 3, 8, I.lo); return; }
    [[-16, 32], [-18, 36], [-19, 38], [-20, 40], [-20, 40], [-20, 40], [-20, 40], [-20, 40], [-20, 40]].forEach(([x, w], j) => R(x, -27 + j, w, 1, j < 1 ? W2.edge : j < 3 ? W2.hi : j === 5 ? W2.lo : W2.mid));
    for (const x of [-20, -8, 5, 17]) { R(x + (x < -15 ? 1 : 0), -26, 2, 8, I.mid); R(x + (x < -15 ? 1 : 0), -26, 1, 8, I.hi); }
    R(-20, -18, 40, 2, B.mid); R(-20, -18, 40, 1, B.hi); R(-4, -20, 8, 8, B.mid); R(-4, -20, 8, 1, B.hi); R(-4, -20, 1, 8, B.hi); R(-1, -17, 2, 4, '#120c0a');
  },
  shop(g, col, used, k) { const { R } = obsPen(g, objLook()), W2 = OBJ_WOOD, I = OBJ_IRON;
    for (const x of [-31, 28]) { R(x, -56, 3, 56, W2.mid); R(x, -56, 1, 56, W2.hi); }
    R(-28, -50, 56, 26, '#15100c');   // 攤子裡面是暗的
    for (let i = 0; i < 9; i++) { const c = i % 2 ? ['#7a6c58', '#94846c', '#5e5344'] : ['#33505c', '#456874', '#263d47'], x = -36 + i * 8; R(x, -62, 8, 11, c[0]); R(x, -62, 8, 2, c[1]); R(x, -53, 8, 2, c[2]); R(x + 1, -51, 6, 2, c[0]); R(x + 2, -49, 4, 1, c[2]); }   // 褪色的布篷，下緣一瓣一瓣
    plank(R, -34, -24, 68, 4); R(-34, -24, 68, 1, W2.edge); plank(R, -32, -20, 64, 7); plank(R, -32, -13, 64, 7); plank(R, -32, -6, 64, 6); for (const x of [-32, 29]) R(x, -20, 3, 20, W2.hi);
    R(-22, -21, 18, 9, '#33505c'); R(-22, -13, 18, 1, '#263d47'); for (let i = 0; i < 6; i++) R(-22 + i * 3, -12, 2, 1, '#263d47');   // 檯布
    const B = OBJ_BRASS; for (const [x, y] of [[-24, -25], [-19, -25], [-14, -25], [-22, -27], [-17, -27]]) { R(x, y - 1, 5, 2, B.mid); R(x, y - 1, 4, 1, B.hi); }
    R(3, -27, 6, 3, '#6a1c22'); R(2, -31, 8, 5, '#9c2a30'); R(3, -31, 2, 3, '#c8565a'); R(4, -34, 4, 3, '#5c534b'); R(4, -35, 4, 1, '#7d5c3c');   // 血瓶
    R(16, -33, 8, 9, '#1c150f'); R(17, -32, 6, 7, '#5e4a38'); R(18, -31, 4, 5, '#3b2c1f'); R(19, -29, 2, 1, '#94702f');   // 一張牌
    R(-2, -49, 1, 3, I.hi); R(-4, -46, 5, 1, I.hi); R(-4, -45, 5, 5, '#b0702a'); R(-3, -44, 3, 3, '#ffc764'); R(-2, -43, 1, 1, '#fff0b4'); R(-4, -40, 5, 1, I.mid);   // 吊燈
  },
  rest(g, col, used) { const { R } = obsPen(g, objLook()), L = objLook(), W2 = OBJ_WOOD;   // 石頭圍一圈、交叉的柴；火另外畫
    for (const [x, y, w] of [[-14, -8, 6], [-5, -10, 6], [4, -10, 6], [11, -7, 6]]) { R(x, y - 3, w, 4, L.face); R(x, y - 4, w, 2, L.rim); }
    if (used) { R(-10, -5, 20, 3, '#1a1511'); R(-6, -6, 11, 1, '#3a332c'); }
    for (let i = 0; i < 24; i++) { const y = -7 + Math.round(i * 0.25); R(-12 + i, y, 1, 4, i % 7 === 3 ? W2.lo : W2.mid); R(-12 + i, y, 1, 1, used ? W2.mid : W2.hi); }
    for (let i = 0; i < 24; i++) { const y = -1 - Math.round(i * 0.25); R(-12 + i, y - 1, 1, 4, i % 6 === 2 ? W2.lo : W2.mid); R(-12 + i, y - 1, 1, 1, used ? W2.mid : W2.hi); }
    for (const [x, y, w] of [[-20, -4, 7], [-17, 2, 8], [-7, 5, 7], [2, 5, 7], [11, 2, 7], [15, -4, 6]]) { R(x, y - 3, w, 4, L.face); R(x, y - 4, w, 2, L.rim); R(x, y - 4, w, 1, L.rimHi); }
  },
  cell(g, col, used, k) { const { R } = obsPen(g, objLook()), L = objLook(), b = Math.round(k * 2);   // 石祭台：正面三個嵌水晶的格子
    stoneBlock(R, L, -30, -5, 60, 5, 3); stoneBlock(R, L, -24, -19, 48, 11, 0); stoneBlock(R, L, -29, -24, 58, 5, 4);
    for (const x of [-17, -3, 11]) { R(x, -17, 7, 7, L.faceLine); R(x + 1, -16, 5, 5, '#120c0a'); if (!used) { R(x + 2, -15, 3, 3, '#5c4286'); R(x + 2, -15, 1, 2, '#c8a6ec'); } }
    if (!used) { pxCrystal(R, -9, -32 - b, 8, 17); pxCrystal(R, 10, -34 + b, 8, 17); } else { for (const [x, w] of [[-12, 4], [-5, 3], [6, 5], [13, 3]]) { R(x, -30, w, 2, '#33244c'); R(x, -30, 1, 1, '#5c4286'); } }
  },
  relic(g, col, used, k, room) { const { R } = obsPen(g, objLook()), L = objLook(), b = Math.round(k * 3), prize = (room && room.prize) || 'relic';
    stoneBlock(R, L, -15, -4, 30, 4, 3); R(-9, -28, 18, 21, L.face); R(-9, -28, 3, 21, L.faceLit); for (const x of [-2, 4]) R(x, -26, 1, 18, L.faceLine); stoneBlock(R, L, -14, -31, 28, 4, 4);
    R(-3, -20, 7, 1, L.rim); R(0, -23, 1, 8, L.rim);
    if (used) return;
    const y = -44 - b, P = CFG.VIEW.worldPx;
    if (prize === 'boost') { PX_UP2.forEach((r, j) => [...r].forEach((c, i) => c === 'X' && R(i * 2 - 12, y - 14 + j * 2, 2, 2, j < 5 ? '#e89250' : '#b0581e'))); return; }
    if (prize === 'card') { R(-8, y - 12, 16, 22, '#5e4a38'); R(-7, y - 11, 14, 20, '#2c2016'); for (let j = 0; j < 20; j++) for (let i = 0; i < 14; i++) if (((i + j) >> 1) % 3 === 0) R(-7 + i, y - 11 + j, 1, 1, '#3b2c1f'); R(-8, y - 12, 16, 1, '#9f7f63'); R(-8, y - 12, 1, 22, '#9f7f63'); R(-2, y - 4, 4, 6, '#94702f'); R(-1, y - 3, 2, 4, '#d0a650'); return; }
    // 遺物：一只舊金杯（骨白的光從杯口透出來），不是一顆粉紅球
    const B = OBJ_BRASS; R(-6, y - 8, 12, 2, B.hi); [[-6, 12], [-6, 12], [-5, 10], [-4, 8], [-3, 6]].forEach(([x, w], j) => { R(x, y - 6 + j, w, 1, B.mid); R(x, y - 6 + j, 2, 1, B.hi); R(x + w - 2, y - 6 + j, 2, 1, B.lo); }); R(-1, y - 1, 2, 4, B.mid); R(-4, y + 3, 8, 2, B.mid); R(-4, y + 3, 8, 1, B.hi); R(-1, y - 5, 2, 3, '#8a3a5a'); R(-1, y - 5, 1, 1, '#e08ab0'); R(-5, y - 9, 10, 1, '#f3e6cc');
  },
};
const OBJ_SHADOW = { chest: [27, 9], shop: [44, 10], rest: [26, 14], cell: [40, 10], relic: [22, 9] };
function drawRoomObj(ctx, room, obj, used, cx, cy) {
  const L = obj === 'relic' ? SECRET_LOOK[room.prize || 'relic'] : OBJ_LOOK[obj], k = 0.5 + 0.5 * Math.sin(W.t * 2.5), G = 1 / CFG.VIEW.worldPx, y = cy + 16;
  drawDais(ctx, cx, cy + 12);
  if (!used) glow(ctx, cx, y - 14, OBJ_LIGHT[obj], obj === 'rest' ? 74 : 58, (obj === 'rest' ? 0.3 : 0.18) + 0.04 * k);
  pxShadow(ctx, cx + 4, y, ...OBJ_SHADOW[obj]);
  ctx.save(); upright(ctx, cx, y);
  const kq = Math.round(k * 3) / 3;
  blit(ctx, spriteOf(`o2|${obj}|${used ? 1 : 0}|${kq}|${room.prize || ''}|${Run.floor}`, 50, g => OBJ_ART[obj](g, L.col, used, kq, room)), cx, y);
  if (obj === 'rest' && !used) blit(ctx, flameSprite(8, 22, animF(8, 8), FLAME.warm, 'warm'), cx, y - 3 * G);
  ctx.restore();
}
// ---------- 往下一層的洞：石磚圍的樓梯口，往下幾階越來越暗；要走進去的提示＝洞緣幾支燭光（不是一圈金線） ----------
function drawStairs(ctx, cx, cy) {
  const L = objLook(), P = CFG.VIEW.worldPx;
  glow(ctx, cx, cy, WARM, 78, 0.26 + 0.05 * Math.sin(W.t * 4));
  blit(ctx, spriteOf(`stairs|${Run.floor}`, 62, g => {
    const p = decalPen(g), W0 = 37, H0 = 27;
    for (let j = -H0; j <= H0; j++) for (let i = -W0; i <= W0; i++) {
      const d = Math.hypot((i + 0.5) / W0, (j + 0.5) / H0); if (d > 1) continue;
      if (d > 0.8) { const a = Math.atan2(j / H0, i / W0), seg = (a + 7) * 3.2, f = seg - Math.floor(seg); p(i, j, 1, 1, f < 0.09 ? '#120c0a' : d > 0.965 ? (j < 0 ? L.rimHi : L.face) : d < 0.84 ? (j < 0 ? '#120c0a' : L.rimHi) : j < 0 ? L.rim : L.faceLit); continue; }
      const st = Math.floor((j + H0 * 0.8) / 7), c = [L.faceLit, L.face, '#1d1713', '#130e0b', '#0a0705', '#050302', '#050302'][clamp(st, 0, 6)], edge = (j + Math.round(H0 * 0.8)) % 7 === 0 && st < 4;
      p(i, j, 1, 1, edge ? [L.rimHi, L.rim, L.face, '#1d1713'][st] : c);
    }
  }, { flat: true, raw: true }), cx, cy);
  for (const [dx, dy] of [[-50, -6], [50, -6], [-34, 32], [34, 32]]) drawCandleAt(ctx, cx + dx, cy + dy, dx > 0 ? 1 : 0);
}
function drawCandleAt(ctx, x, y, k) {
  const P = CFG.VIEW.worldPx, f = animF(4, 2, k); ctx.save(); upright(ctx, x, y);
  blit(ctx, spriteOf(`cdl|${f}`, 8, g => { const R = (a, b, w, h, col) => { g.fillStyle = col; g.fillRect(a / P, b / P, w / P, h / P); }; R(-1, -5, 2, 5, CANDLE.wax); R(0, -5, 1, 5, CANDLE.waxLo); R(-1, -7 - f, 2, 2 + f, CANDLE.flame); R(-1, -5, 2, 1, CANDLE.flame2); }), x, y);
  ctx.restore();
}
// ---------- 坑、土堆、冰 ----------
const DIRT = ['#2b2017', '#40301f', '#59432c', '#735a3c'];
function drawPit(ctx, q) {
  const f = clamp((q.life - q.t) / 0.8, 0, 1); ctx.globalAlpha = Math.ceil(f * 4) / 4;
  blit(ctx, spriteOf(`pit2|${q.r}`, q.r + 16, g => {
    const p = decalPen(g), P = CFG.VIEW.worldPx, T = CFG.VIEW.tilt, W0 = Math.round(q.r * P), H0 = Math.round(q.r * P * T), M = 8;
    for (let j = -H0 - M; j <= H0 + M; j++) for (let i = -W0 - M; i <= W0 + M; i++) {
      const a = Math.atan2(j / H0, i / W0), r = Math.hypot(i, j / T), jag = hash2(Math.floor((a + 4) * 5), 1, 2) * 5 + hash2(Math.floor((a + 4) * 11), 3, 2) * 3, out = W0 + 2 + jag;
      if (r > out) { if (r < out + 6 && hash2(i >> 1, j >> 1, 8) < 0.05) p(i, j, 2, 1, DIRT[1]); continue; }
      if (r > W0) { p(i, j, 1, 1, r > out - 1.2 ? (j < 0 ? DIRT[2] : DIRT[0]) : hash2(i >> 1, j >> 1, 6) < 0.25 ? DIRT[3] : DIRT[1 + (j < 0 ? 1 : 0)]); continue; }
      const dep = Math.max(0, -Math.sin(a)) * 11 + hash2(i >> 2, 0, 5) * 3 - 3, up = r > W0 - dep * 0.5 ? DIRT[1] : r > W0 - dep ? DIRT[0] : 0;   // 上緣看得到坑壁，往兩邊收掉
      p(i, j, 1, 1, up || '#0a0705');
    }
  }, { flat: true, raw: true }), q.x, q.y);
  ctx.globalAlpha = 1;
}
// 照那隻怪的圖有多寬包（原本照打中範圍 r，長的怪只包到頭）：回傳 [左, 右, 高] 幾格
function monSpan(e) { if (!e || !e.type) return null; const s = monSprite(e.type, e.r, MON_STAND), l = s.ax, q = s.cv.width - s.ax; return Math.cos(e.a) < 0 ? [q, l, s.ay] : [l, q, s.ay]; }
function drawMound(ctx, v, r, e) { const S = monSpan(e) || [r, r, r];
  blit(ctx, spriteOf(`mound3|${S}`, Math.max(...S) * 1.3 + 8, g => { const { R } = obsPen(g, objLook()), w = Math.round((S[0] + S[1]) / 2) + 2, h = Math.max(7, Math.round(S[2] * 0.5)); g.translate((S[1] - S[0]) / 2 / CFG.VIEW.worldPx, 0);
    for (let i = -w; i <= w; i++) { const hh = Math.round(h * Math.sqrt(1 - (i / (w + 1)) ** 2) * (0.75 + 0.35 * hash2(i >> 1, 2, 3))); R(i, 2 - hh, 1, hh + Math.round(3 * Math.sqrt(1 - (i / (w + 1)) ** 2)), DIRT[1]); R(i, 2 - hh, 1, 1, DIRT[3]); if (hh > 4) R(i, 3 - hh, 1, 1, DIRT[2]); }
    for (let k = 0; k < 7; k++) { const x = Math.round((hash2(k, 1, 1) - 0.5) * w * 1.5), y = -Math.round(hash2(k, 2, 1) * h * 0.4); R(x, y, 2, 2, k % 2 ? DIRT[2] : DIRT[0]); } }), v.x, v.y);
}
function drawIce(ctx, v, r, e) { const S = monSpan(e) || [r, r, r * 1.5];
  blit(ctx, spriteOf(`ice3|${S}`, Math.max(...S) * 1.3 + 8, g => { const { R } = obsPen(g, objLook()), w = Math.round((S[0] + S[1]) / 2) + 3, h = S[2] + 10, a = (c, q) => c + Math.round(q * 255).toString(16).padStart(2, '0');
    g.translate(Math.round((S[1] - S[0]) / 2) / CFG.VIEW.worldPx, 0);
    for (let j = 0; j < h; j++) { const l = w - (j < 7 ? 6 - j : 0) - (j > 5 && j < 9 ? 1 : 0), q = w - (j < 4 ? 8 - j * 2 : 0), y = 6 - h + j;
      R(-l, y, l + q, 1, a('#2a6688', 0.42)); R(-l, y, Math.round(l * 0.7), 1, a('#5aaed0', 0.3)); R(-l, y, 1, 1, a('#9ee6ff', 0.85)); R(q - 1, y, 1, 1, a('#14304a', 0.8)); if (j < 1) R(-l, y, l + q, 1, a('#d4f6ff', 0.85)); if (j === h - 1) R(-l, y, l + q, 1, a('#14304a', 0.8)); }
    for (let j = 0; j < Math.round(h * 0.4); j++) { R(-w + 4 + Math.round((h * 0.4 - j) * 0.6), 9 - h + j, 2, 1, a('#d4f6ff', 0.6)); if (j < h * 0.2) R(-w + 9 + Math.round((h * 0.2 - j) * 0.6), 13 - h + j, 1, 1, a('#d4f6ff', 0.45)); }
  }, { raw: true }), v.x, v.y);
}
// ---------- 光球、毒瓶 ----------
function drawOrb(ctx, o) {
  const G = 1 / CFG.VIEW.worldPx, left = CFG.CARD.orbLife - o.t, a = left < 2 && Math.floor(left * 6) % 2 ? 0.35 : 1, h = 10 + Math.round(Math.sin(performance.now() / 220 + o.id) * 2) * G + (o.t < 0.4 ? Math.abs(Math.cos(o.t * Math.PI / 0.27)) * 22 * (1 - o.t / 0.4) * G : 0);   // 剛掉出來彈一下
  pxShadow(ctx, o.x, o.y, 6, 4);
  bigGlow(ctx, 'o' + o.id, 'loot', o, o.x, o.y - h, '#e8c880', 13, 0.34 * a); ctx.globalAlpha = a;
  ctx.save(); upright(ctx, o.x, o.y); blit(ctx, spriteOf('orb2', 8, g => { const { R } = obsPen(g, objLook()); [[-1, 3], [-2, 5], [-3, 7], [-3, 7], [-3, 7], [-2, 5], [-1, 3]].forEach(([x, w], j) => R(x, j - 3, w, 1, j > 4 ? '#94702f' : '#d0a650')); R(-2, -2, 4, 4, '#ffe08a'); R(-1, -1, 2, 2, '#fff4c8'); }), o.x, o.y - h); ctx.restore(); ctx.globalAlpha = 1;
}
// 濃毒瓶：比一般毒瓶矮一截、毒漿深到發黑，從瓶口溢出來；後面拖三滴
const thickVial = g => { const { R } = obsPen(g, objLook()); R(-1, -6, 3, 2, OBJ_WOOD.hi); R(-1, -4, 3, 1, '#8cff5a'); [[-2, 5], [-3, 7], [-3, 7], [-3, 7], [-2, 5]].forEach(([x, w], j) => R(x, -3 + j, w, 1, j === 4 ? '#0a1408' : '#16300f')); R(-2, -3, 1, 3, '#8cff5a'); R(-3, -1, 1, 1, '#4a9a2a'); R(0, -1, 2, 1, '#4a9a2a'); R(1, 0, 1, 1, '#8cff5a'); R(2, -2, 1, 2, '#9ac8a8'); };
function thickTrail(ctx, o) {
  const G = 1 / CFG.VIEW.worldPx;
  for (let i = 1; i < 4; i++) { const t = o.t - i * 0.035; if (t <= 0 || o.t >= o.dur) continue; const q = lobPos(Object.assign({}, o, { t })), n = 4 - i; ctx.save(); upright(ctx, q.x, q.y); ctx.fillStyle = ['', '#8cff5a', '#4a9a2a', '#2a5a1a'][i]; ctx.fillRect(q.x - n / 2 * G, q.y - q.h + i * G, n * G, n * G); ctx.restore(); }
}
function drawLob(ctx, o) {
  const p = lobPos(o), d = playerBySlot(o.slot) && moveDef(playerBySlot(o.slot), o.key), k = d && d.twin ? 0.7 : d && d.aa === 2 ? 1.4 : 1;   // 連放：多丟的那顆小、大招的大
  glow(ctx, p.x, p.y - p.h, '#4a9a2a', 9, 0.5); ctx.save(); upright(ctx, p.x, p.y); ctx.translate(p.x, p.y - p.h); ctx.scale(k, k);
  if (d && d.pic === 'thick') { blit(ctx, spriteOf('lob3', 8, thickVial), 0, 0); ctx.restore(); thickTrail(ctx, o); return; }
  blit(ctx, spriteOf('lob2', 10, g => { const { R } = obsPen(g, objLook()); R(-1, -7, 3, 2, OBJ_WOOD.hi); R(-1, -5, 3, 2, '#5a7a6a'); [[-2, 5], [-3, 7], [-4, 9], [-4, 9], [-4, 9], [-3, 7], [-2, 5]].forEach(([x, w], j) => R(x, -3 + j, w, 1, j < 2 ? '#38544a' : '#2a5a1a')); R(-3, 0, 6, 2, '#4a9a2a'); R(-2, -1, 2, 1, '#8cff5a'); R(-3, -1, 1, 3, '#9ac8a8'); }), 0, 0); ctx.restore();
  if (o.fz && o.t >= o.dur) { const left = o.dur + o.fz - o.t; glow(ctx, p.x, p.y, MODES.mine.col, 14, 0.5 + 0.5 * Math.sin(W.t * (12 + 30 * (1 - left / o.fz)))); }
}
// ---------- 柵欄：骨頭柱暗一階、高低不齊、插得有點歪；肋骨綁帶取代兩條平的橫線（原本一排一樣高的亮白直條像介面） ----------
function fencePost(g, look, h, skull, pop, i = 0) {
  const P = CFG.VIEW.worldPx, R = (x, y, w, z, c) => { g.fillStyle = c; g.fillRect(x / P, y / P, w / P, z / P); };
  if (look.iron) {   // 王陵：直的鐵桿、黃銅矛尖，一樣高、不歪；每 7 根一根粗的
    const w = i % 7 === 3 ? 4 : 2, x0 = -(w >> 1); R(x0, -h, w, h, look.hi); R(x0 + w - 1, -h, 1, h, look.lo);
    if (h >= 4) for (const [a, y] of [[2, 1], [2, 2], [1, 3], [1, 4]]) { const e = a + (w > 2 ? 1 : 0); R(-e, -h - y, e * 2, 1, look.tip); R(e - 1, -h - y, 1, 1, '#7a5a22'); }
    if (pop) { R(-5, 1 - pop, 2, 1, '#1a1c22'); R(3, 1 - pop * 1.5, 2, 1, '#1a1c22'); } return;
  }
  const n = h >= 12 ? h + Math.round((hash2(i, 3, 7) - 0.5) * 6) : h, lean = h >= 12 ? Math.round((hash2(i, 5, 7) - 0.5) * 3) : 0, at = j => Math.round(lean * (j / n));
  for (let j = 0; j < n; j++) { R(-2 + at(j), -j - 1, 4, 1, look.hi); R(1 + at(j), -j - 1, 1, 1, look.lo); } R(-2 + at(n >> 1), -(n >> 1), 4, 1, look.lo);
  if (h >= 4) { R(-3 + lean, -n - 2, 3, 2, look.tip); R(1 + lean, -n - 2, 2, 2, look.hi); R(-2 + lean, -n - 1, 5, 1, look.hi); }
  if (skull) { R(-4 + lean, -n - 8, 8, 5, look.tip); R(-3 + lean, -n - 9, 6, 1, look.tip); R(-3 + lean, -n - 6, 2, 2, INK); R(1 + lean, -n - 6, 2, 2, INK); R(-2 + lean, -n - 3, 4, 1, look.lo); }
  if (pop) { R(-5, 1 - pop, 2, 1, '#2b231c'); R(3, 1 - pop * 1.5, 2, 1, '#2b231c'); }
}
// 一整排（南北向）：x 位置、第幾根；中間一條斜斜的綁繩
function fenceRow(g, look, n, H, up, pop) {
  const P = CFG.VIEW.worldPx, xs = Array.from({ length: n }, (_, i) => Math.round((i - (n - 1) / 2) * FENCE.gapH)), R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x / P, y / P, w / P, h / P); };
  xs.forEach((x, i) => { g.save(); g.translate(x / P, 0); fencePost(g, look, H, up && i % 7 === 3, pop, i); g.restore(); });
  if (look.iron) { if (H > 6) for (const y of [0.28, 0.82]) { const t = -Math.round(H * y) - 1, w = xs[n - 1] - xs[0] + 6; R(xs[0] - 3, t, w, 2, look.lo); R(xs[0] - 3, t, w, 1, '#9a9ea8'); } return; }
  if (H > 6) for (let i = 0; i < n - 1; i++) { const y = -Math.round(H * 0.5) + (i % 2 ? 1 : 0); R(xs[i] - 2, y, FENCE.gapH, 2, look.lo); R(xs[i] - 2, y, 4, 2, '#4a3523'); }
}
// ---------- 裂牆：一格一格的裂縫、透一點光；碎石照石色 ----------
function drawCrackArt(ctx, horiz, dx, dy, north, a) {
  const G = 1 / CFG.VIEW.worldPx, L = objLook(), sq = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x * G, y * G / CFG.VIEW.tilt, w * G, h * G / CFG.VIEW.tilt); };
  for (const [u, v, s] of [[-11, 7, 3], [5, 11, 2], [14, 6, 3], [9, 8, 2]]) { const x = horiz ? u : -dx * v, y = horiz ? -dy * v : u; sq(x - 1, y - 1, s + 2, s + 1, INK); sq(x, y - 1, s, s, L.rim); sq(x, y - 1, s, 1, L.rimHi); }
  ctx.save(); if (north) ctx.translate(0, -MT / 2);
  const Z = [[-17, 0], [-14, 1], [-11, 2], [-8, 1], [-6, 0], [-4, -2], [-2, -3], [0, -2], [2, 0], [4, 1], [7, 2], [10, 1], [13, 0], [15, -1], [-2, -6], [-1, -8], [6, 4], [7, 6]];
  for (const [x, y] of Z) horiz ? sq(x, y, 3, 1, '#120d0a') : sq(y, x, 1, 3, '#120d0a');
  if (a > 0.04) for (const [x, y] of Z.slice(4, 10)) { ctx.globalAlpha = a; horiz ? sq(x, y, 1, 1, '#c87a9c') : sq(y, x, 1, 1, '#c87a9c'); } ctx.globalAlpha = 1;
  ctx.restore();
}
