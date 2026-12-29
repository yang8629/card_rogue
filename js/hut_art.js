// DECKSTRIKE · hut_art.js：小屋長什麼樣（規範 docs/畫面規範.md「守墓人小屋」）。只畫，不改任何東西；位置讀 hut.js 的 HUT
//   HUT_ART 每樣東西一張圖（單位是格，錨點在底部中間、往上是負）；hutFloor 地板和牆（每個階段烤一張）；HutArt：ground 地面和靠牆的東西、stand 站著的東西照前後排、light 暗和光
'use strict';

const LC = { f: '#3b2d21', fl: '#30241a', fh: '#443526', fd: '#271d15', w: '#2f2720', wl: '#261f19', wh: '#3b3128', beam: '#4a3523', beamH: '#66492f', beamL: '#2f2116', st: '#4b423a', stH: '#665a4e', stL: '#332c26', iron: '#3d3631', ironH: '#6a6058', ironL: '#241f1c', br: '#94702f', brH: '#d0a650', brL: '#5e4520', bone: '#d8c9ad', boneL: '#9c8d76', red: '#7c2a26', redH: '#a03c34', redL: '#531a19' };
const HUT_ROOMW = 416, HUT_ROOMH = 288;   // 地板左右各幾格、上下幾格（＝房型 hut）
const hutPen = (g, ox, oy) => (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(ox + x, oy + y, w, h); };
// 房間座標 → 格（原點＝北牆牆腳正中間）
const hutXY = (x, y) => [(x - HUT.o[0]) * CFG.VIEW.worldPx, (y - HUT.o[1]) * CFG.VIEW.worldPx * CFG.VIEW.tilt], hutCell = k => { const t = HUT.things.find(q => q.k === k); return hutXY(t.x, t.y).map(Math.round); };
// 架上的遺物：14×14 的實物。圖示是「小牌＋箭頭」的 5 個另外畫，其他的從圖示抄過來
const HUT_RELIC = {
  sidestep: ['.....KKKK.....', '....KggggK....', '...KgGGGGgK...', '...KGKKKKGK...', '...KGKKKKGK...', '..KgGGKKGGgK..', '..KgGGGGGGgK..', '.KgGGgGGgGGgK.', '.KgGGgGGgGGgK.', '.KgGgGGGGgGgK.', 'KgGGgGGGGgGGgK', 'KgGgGGgGGGgGgK', 'KggKggKggKggKK', '.KK.KK.KK.KK..'],
  finale: ['.KKKKKKKKKKKK.', 'KBBBBBBBBBBBbK', 'KBBBBBBBBBBBbK', 'KBKKKBBBKKKBbK', 'KBBKKBBBKKBBbK', 'KBBBBBBBBBBBbK', 'KBBBBBbbBBBBbK', 'KBBBBBbbBBBbbK', '.KBKBBBBBBKbK.', '.KBBKKKKKKBbK.', '..KBBKKKKBbK..', '...KBBBBBbK...', '....KKbbKK....', '......KK......'],
  riposte: ['KKKKKKKKKKKKK.', 'KNHHHHHHHHHhK.', 'KNHHHGGHHHHhK.', 'KNHHHGGHHHHhK.', 'KNGGGGGGGGGhK.', 'KNGGGGGGGGGhK.', 'KNHHHGGHHHHhK.', 'KNHHHGGHHHHhK.', '.KNHHGGHHHhK..', '.KNHHGGHHHhK..', '..KNHGGHHhK...', '...KNHHHhK....', '....KKHhK.....', '......KK......'],
  twin: ['KK..........KK', 'KNK........KNK', 'KNNK......KNNK', '.KNNK....KNNK.', '..KNNK..KNNK..', '...KNNKKNNK...', '....KNNNNK....', '.....KNNK.....', '....KNNNNK....', '.KKKNNKKNNKKK.', '.KGGNK..KNGGK.', '..KGGK..KGGK..', '.KWKKGKKGKKWK.', '.KKK.KK.KKKKK.'],
  recall: ['.KKKKKKKKKKKK.', '.KGGGGGGGGGGK.', '..KBBBBBBBbK..', '..KBYYYYYYbK..', '...KBYYYYbK...', '....KBYYbK....', '.....KBYK.....', '.....KBYK.....', '....KBBYbK....', '...KBBYBBbK...', '..KBBYYYYBbK..', '..KBYYYYYYbK..', '.KGGGGGGGGGGK.', '.KKKKKKKKKKKK.'],
};
const hutRelic = id => { if (HUT_RELIC[id]) return HUT_RELIC[id]; const rows = Array.from({ length: 14 }, () => Array(14).fill(null)), at = v => Math.round(v / 6.25 - 1); RELIC_ART[id]({ fillStyle: '', getTransform: () => ({ a: 100 }), fillRect(x, y) { rows[at(y)][at(x)] = this.fillStyle; } }, RELICS[id].col); return (HUT_RELIC[id] = rows); };
const pxRows = (R, rows, x, y, pal) => rows.forEach((r, j) => [...r].forEach((c, i) => { const q = pal(c); if (q) R(x + i, y + j, 1, 1, q); }));
const plank2 = (R, x, y, w, h) => { R(x, y, w, h, LC.beam); R(x, y, w, 1, LC.beamH); R(x, y + h - 1, w, 1, LC.beamL); };
const HUT_ART = {
  // 大門：石拱、往下的階梯、門楣掛五條鎖鏈。解開的那條斷掉、發紅；還沒開過的鎖頭是生鏽的
  gate(R, S) {
    const st = LC.st, H = LC.stH, L = LC.stL;
    for (let j = 0; j < 104; j++) { const q = j < 26 ? Math.round(34 + 32 * Math.sqrt(1 - ((26 - j) / 26) ** 2)) : 66; R(-q, -104 + j, 2 * q, 1, st); }
    for (let j = 26; j < 104; j += 13) { R(-66, -104 + j, 18, 1, L); R(48, -104 + j, 18, 1, L); const o = (j / 13) & 1; R(o ? -60 : -54, -104 + j, 1, 13, L); R(o ? 60 : 54, -104 + j, 1, 13, L); R(-66, -103 + j, 18, 1, H); R(48, -103 + j, 18, 1, H); }
    for (let k = 0; k < 9; k++) { const a = Math.PI * (1 + (k + 0.5) / 9), x = Math.cos(a) * 58, y = -78 + Math.sin(a) * 22; R(Math.round(x) - 1, Math.round(y) - 3, 2, 7, L); }
    R(-9, -106, 18, 18, H); R(-9, -106, 18, 2, '#857564'); R(-7, -90, 14, 2, L);   // 拱心石
    R(-46, -74, 92, 74, '#0a0705');   // 門洞
    const hot = S.grade || 0; for (let k = 0; k < 6; k++) { const w = 88 - k * 9, y = -4 - k * 8; R(-w / 2, y - 4, w, 8, ['#3a322b', '#2e2822', '#231e1a', '#1a1613', '#120f0d', '#0c0a08'][k]); R(-w / 2, y - 4, w, 1, ['#5a4d41', '#463c33', '#332c26', '#241f1b', '#181512', '#100d0b'][k]); }
    if (hot) for (let k = 0; k < 4; k++) R(-30 + k * 4, -60 + k * 3, 60 - k * 8, 3, ['#2a0a0c', '#3a0d10', '#4c1115', '#5e161a'][Math.min(3, Math.max(0, hot - 2 + k))]);
    R(-50, -78, 100, 6, LC.iron); R(-50, -78, 100, 1, LC.ironH); R(-50, -73, 100, 1, LC.ironL);   // 掛鎖鏈的鐵橫樑
    for (let k = 0; k < 5; k++) { const x = -36 + k * 18, off = k < S.grade, un = k >= S.gmax, C = un ? ['#5a3a28', '#3c261b'] : ['#8a8078', '#544c46'];
      const n = off ? 2 : 6; for (let i = 0; i < n; i++) { if (i & 1) R(x - 1, -72 + i * 5, 2, 5, C[1]); else { R(x - 2, -72 + i * 5, 4, 5, C[0]); R(x - 1, -71 + i * 5, 2, 3, '#0a0705'); } }
      if (off) { R(x - 2, -62, 4, 3, '#ff8a3d'); R(x - 1, -59, 2, 2, '#ffdca0'); } else { R(x - 5, -42, 10, 9, un ? '#6a4630' : LC.br); R(x - 5, -42, 10, 1, un ? '#8a6040' : LC.brH); R(x - 5, -34, 10, 1, un ? '#3c261b' : LC.brL); R(x - 1, -39, 2, 4, '#0a0705'); } }
    for (const x of [-70, 52]) { R(x, -6, 18, 6, st); R(x, -7, 18, 1, H); }
  },
  torch(R) { R(-2, -26, 4, 16, LC.beam); R(-2, -26, 1, 16, LC.beamH); R(-5, -30, 10, 5, LC.iron); R(-5, -30, 10, 1, LC.ironH); R(-3, -12, 6, 3, LC.iron); },
  lever(R, S) { R(-10, -8, 20, 8, LC.st); R(-10, -9, 20, 2, LC.stH); R(-6, -14, 12, 6, LC.iron); R(-6, -14, 12, 1, LC.ironH); const t = (S.grade || 0) / 5, dx = Math.round(-9 + 18 * t); for (let i = 0; i < 18; i++) R(Math.round(dx * i / 18) - 1, -14 - i, 3, 1, i % 2 ? LC.ironH : '#8a8078'); R(dx - 3, -36, 6, 6, S.gmax ? LC.redH : '#5a4d41'); R(dx - 3, -36, 6, 1, S.gmax ? '#d86a5a' : '#6b5d4f'); },
  // 火爐 0～3 階：破石堆 → 有爐架和鍋 → 石爐台 → 整座銅邊大爐
  hearth(R, S) {
    const n = S.fire, w = [30, 38, 44, 50][n], h = [40, 52, 62, 70][n], st = LC.st, H = LC.stH, L = LC.stL;
    if (n >= 2) { R(-w + 14, -122, 2 * w - 28, 124 - h, '#3d352e'); for (let j = 0; j < 122 - h; j += 9) { R(-w + 14, -122 + j, 2 * w - 28, 1, L); R((j / 9 & 1) ? -8 : 10, -122 + j, 1, 9, L); } R(-w + 14, -122, 2, 122 - h, st); }
    R(-w, -h, 2 * w, h, st); for (let j = 0; j < h; j += 9) { R(-w, -h + j, 2 * w, 1, L); for (let x = -w + ((j / 9 & 1) ? 6 : 13); x < w; x += 14) R(x, -h + j, 1, 9, L); } R(-w, -h, 2, h, H);
    if (n === 0) { R(-w, -h, 9, 6, LC.w); R(w - 13, -h, 13, 9, LC.w); R(w - 8, -h + 9, 8, 6, LC.w); }   // 塌掉一角
    const ow = [18, 24, 28, 32][n], oh = [24, 32, 38, 43][n]; for (let j = 0; j < oh; j++) { const q = j < 8 ? ow - 8 + j : ow; R(-q, -oh - 4 + j, 2 * q, 1, j < 2 ? '#1a1310' : '#100b09'); }
    R(-w - 6, -4, 2 * w + 12, 6, H); R(-w - 6, -4, 2 * w + 12, 1, '#857564'); R(-w - 6, 1, 2 * w + 12, 1, L);
    if (n >= 1) { for (const x of [-ow + 4, ow - 6]) { R(x, -14, 2, 10, LC.ironH); R(x - 1, -15, 4, 2, LC.ironH); } }
    if (n >= 2) { R(-w - 5, -h - 5, 2 * w + 10, 7, LC.beam); R(-w - 5, -h - 5, 2 * w + 10, 1, LC.beamH); R(-w - 5, -h + 1, 2 * w + 10, 1, LC.beamL); }
    if (n === 3) { for (let j = 0; j < oh; j += 1) { const q = j < 8 ? ow - 8 + j : ow; R(-q - 3, -oh - 4 + j, 3, 1, LC.br); R(q, -oh - 4 + j, 3, 1, LC.br); R(-q - 3, -oh - 4 + j, 1, 1, LC.brH); } R(-ow + 6, -oh - 7, 2 * ow - 12, 3, LC.br); R(-ow + 6, -oh - 7, 2 * ow - 12, 1, LC.brH); R(-7, -h + 2, 14, 11, LC.br); R(-7, -h + 2, 14, 1, LC.brH); R(-4, -h + 5, 3, 3, '#0a0705'); R(2, -h + 5, 3, 3, '#0a0705'); R(-3, -h + 10, 6, 1, '#0a0705'); for (const x of [-w, w - 6]) { R(x, -h - 14, 5, 9, LC.br); R(x, -h - 14, 1, 9, LC.brH); } }
    if (n >= 1) for (let i = 0; i < 3 + n; i++) { const x = w + 11 + (i % 3) * 8 - (i > 2 ? -4 : 0), y = i > 2 ? -7 : 0; R(x - 3, y - 7, 7, 7, LC.beam); R(x - 2, y - 6, 5, 5, '#8a6a48'); R(x - 1, y - 5, 3, 3, LC.beamL); }   // 柴堆
  },
  // 磨刀石＋旁邊的武器架 0～3 把
  grind(R, S) {
    const n = S.blade; plank2(R, -34, -22, 30, 5); R(-32, -17, 4, 17, LC.beam); R(-10, -17, 4, 17, LC.beam); R(-32, -17, 1, 17, LC.beamH); R(-10, -17, 1, 17, LC.beamH); R(-30, -6, 22, 3, LC.beamL);
    for (let j = -14; j < 14; j++) { const q = Math.round(14 * Math.sqrt(1 - ((j + 0.5) / 14) ** 2)); R(-19 - q, -30 + j, 2 * q, 1, '#6b665e'); R(-19 - q, -30 + j, 2, 1, '#8a857a'); R(-19 + q - 3, -30 + j, 3, 1, '#4d4943'); } R(-22, -33, 6, 6, LC.ironL); R(-21, -32, 4, 4, LC.ironH); R(-4, -32, 8, 2, LC.iron); R(3, -32, 2, 6, LC.iron);
    if (n >= 2) { R(-34, -44, 5, 6, LC.iron); R(-34, -44, 5, 1, LC.ironH); }
    R(12, -34, 3, 34, LC.beam); R(12, -34, 1, 34, LC.beamH); R(47, -34, 3, 34, LC.beam); R(47, -34, 1, 34, LC.beamH); plank2(R, 9, -30, 44, 4); plank2(R, 9, -9, 44, 4);
    const sw = (x, len, w, C, gd) => { for (let i = 0; i < len; i++) { const q = i < 3 ? Math.min(w, 1 + i) : w; R(x - (q >> 1), -14 - len + i, q, 1, C[1]); R(x - (q >> 1), -14 - len + i, 1, 1, C[2]); } R(x - w, -14, 2 * w + 1, 2, gd); R(x, -12, 1, 6, LC.beamH); R(x - 1, -6, 3, 2, gd); }, SC = ['#6a6e78', '#a4a9b2', '#e4e8ec'];
    if (n >= 1) sw(19, 28, 3, SC, LC.br); if (n >= 2) sw(31, 40, 5, SC, LC.br);
    if (n >= 3) { sw(43, 34, 4, ['#a8481c', '#ff8a3d', '#ffe0b0'], LC.brH); }
  },
  pots(R, S) {
    R(-22, -52, 3, 52, LC.beam); R(-22, -52, 1, 52, LC.beamH); R(19, -52, 3, 52, LC.beam); R(19, -52, 1, 52, LC.beamH); R(-19, -50, 38, 48, '#1a130e'); plank2(R, -24, -54, 48, 4); plank2(R, -22, -28, 44, 4); plank2(R, -22, -5, 44, 5);
    const bt = (x, y) => { [[4, 6], [2, 10], [1, 12], [1, 12], [1, 12], [1, 12], [2, 10]].forEach(([a, w], j) => { R(x - 7 + a, y - 7 + j, w, 1, '#b02c30'); R(x - 7 + a, y - 7 + j, 2, 1, '#e8646a'); R(x - 7 + a + w - 2, y - 7 + j, 2, 1, '#6a1c22'); }); R(x - 3, y - 11, 6, 4, '#b8a88f'); R(x - 3, y - 11, 6, 1, '#e8dcc4'); R(x - 2, y - 14, 4, 3, LC.beamH); };
    bt(-10, -29); bt(9, -29); if (S.pot > 2) bt(0, -6); else { R(-6, -7, 12, 1, '#2e2219'); }
  },
  books(R, S) {
    R(-40, -92, 80, 92, LC.beam); R(-40, -92, 2, 92, LC.beamH); R(38, -92, 2, 92, LC.beamL); R(-36, -86, 72, 80, '#17110d'); R(-42, -96, 84, 5, LC.beam); R(-42, -96, 84, 1, LC.beamH);
    const B = ['#6a2c28', '#33505c', '#5a4a2a', '#4a3a5a', '#3d4a2c', '#7a5634', '#8a7a5c'];
    for (let k = 0; k < 4; k++) { const y = -66 + k * 20; let x = -35; for (let i = 0; x < 33; i++) { const w = 4 + Math.floor(hash2(i, k, 41) * 4), h = 11 + Math.floor(hash2(i, k, 42) * 5), c = B[Math.floor(hash2(i, k, 43) * B.length)]; if (hash2(i, k, 44) < [0.35, 0.7, 0.96][S.st] && x + w < 35) { R(x, y - h, w, h, c); R(x, y - h, 1, h, 'rgba(255,240,210,0.22)'); R(x, y - h + 3, w, 1, LC.br); R(x + w - 1, y - h, 1, h, 'rgba(0,0,0,0.35)'); } x += w + 1; } R(-36, y, 72, 4, LC.beam); R(-36, y, 72, 1, LC.beamH); }
  },
  // 遺物架：3 排 × 6 格，18 個位置。解鎖的擺實物、沒解鎖的是黑影；帶走的那格空著、亮一圈
  relics(R, S) {
    const W1 = 26, n = HUT.shelf.n, w = n * 13, x0 = -w, y0 = -100; R(-w - 10, -108, 2 * w + 20, 108, LC.beam); R(-w - 10, -108, 2, 108, LC.beamH); R(w + 8, -108, 2, 108, LC.beamL); R(-w - 14, -113, 2 * w + 28, 6, LC.beam); R(-w - 14, -113, 2 * w + 28, 1, LC.beamH); R(-w - 2, -104, 2 * w + 4, 88, '#1a130e'); R(-w - 10, -14, 2 * w + 20, 14, LC.beam); for (const x of [-66, -22, 22, 66]) R(x, -12, 1, 11, LC.beamL); R(-w - 10, -14, 2 * w + 20, 1, LC.beamH);
    RELIC_IDS.forEach((id, i) => { const x = x0 + (i % n) * W1, y = y0 + Math.floor(i / n) * 29, has = S.relics.has(id), out = S.carry === id;
      R(x + 1, y + 1, W1 - 2, 23, has ? '#2b2018' : '#130e0b');
      if (out) { R(x + 5, y + 20, 16, 2, LC.brH); R(x + 9, y + 18, 8, 2, LC.br); return; }
      pxRows(R, hutRelic(id), x + 6, y + 9, has ? c => (c && c[0] === '#' ? c : RELIC_PAL[c]) : c => (!c || c === '.' ? null : '#2e2620')); });
    for (let k = 0; k < 3; k++) { R(-w - 2, y0 + 24 + k * 29, 2 * w + 4, 4, LC.beam); R(-w - 2, y0 + 24 + k * 29, 2 * w + 4, 1, LC.beamH); } for (let k = 1; k < n; k++) R(x0 + k * W1 - 1, -104, 2, 88, LC.beamL);
  },
  // 地上的木門：原點在正中間，平貼地面，走得過去。S.crypt 0 關著、1 有新東西（縫裡透光）、2 打開（正在看）
  crypt(R, S) {
    const st = S.crypt, w = 32, h = 21; R(-w - 5, -h - 4, 2 * w + 10, 2 * h + 9, LC.stL); for (let x = -w - 5; x < w + 5; x += 12) { R(x, -h - 4, 11, 4, LC.st); R(x, -h - 4, 11, 1, LC.stH); R(x, h, 11, 5, LC.st); R(x, h, 11, 1, LC.stH); } for (let y = -h; y < h; y += 10) { R(-w - 5, y, 5, 9, LC.st); R(-w - 5, y, 1, 9, LC.stH); R(w, y, 5, 9, LC.st); }
    R(-w, -h, 2 * w, 2 * h, '#0a0705');
    if (st === 2) {   // 洞：往下的木梯，越下面越亮（底下有燭火）
      for (let y = 0; y < 2 * h; y++) R(-w + 2, -h + y, 2 * w - 4, 1, y < 9 ? '#2b2520' : ['#1a130d', '#22180e', '#2f2010', '#3f2a12', '#523614'][Math.min(4, (y - 9) >> 3)]); for (let x = -w + 2; x < w - 2; x += 11) R(x, -h, 1, 9, '#17110d');
      for (const x of [-13, 10]) { R(x, -h + 4, 3, 2 * h - 6, LC.beam); R(x, -h + 4, 1, 2 * h - 6, LC.beamH); } for (let y = -h + 8; y < h - 3; y += 7) { R(-13, y, 26, 3, LC.beam); R(-13, y, 26, 1, '#8a6642'); }
      R(-w - 1, -h - 27, 2 * w + 2, 24, LC.beamL); for (let i = 0; i < 6; i++) { R(-w + i * 11, -h - 26, 10, 21, i % 2 ? '#3a2a1c' : '#422f20'); R(-w + i * 11, -h - 26, 1, 21, LC.beam); } for (const y of [-h - 23, -h - 11]) { R(-w, y, 2 * w, 3, LC.iron); R(-w, y, 2 * w, 1, LC.ironH); } R(-w - 1, -h - 28, 2 * w + 2, 2, LC.beamH); return;
    }
    for (let i = 0; i < 6; i++) { const x = -w + 1 + i * 11, W0 = i === 5 ? 7 : 10; R(x, -h + 1, W0, 2 * h - 2, i % 2 ? LC.beam : '#54402c'); R(x, -h + 1, 1, 2 * h - 2, LC.beamH); for (let k = 0; k < 4; k++) R(x + 2 + (k * 3) % 6, -h + 4 + Math.floor(hash2(i, k, 3) * 32), 1, 4, LC.beamL); }
    for (const y of [-h + 6, h - 11]) { R(-w + 1, y, 2 * w - 2, 5, LC.iron); R(-w + 1, y, 2 * w - 2, 1, LC.ironH); R(-w + 1, y + 4, 2 * w - 2, 1, LC.ironL); for (let x = -w + 5; x < w - 3; x += 13) { R(x, y + 1, 2, 2, '#8a8078'); } }
    for (const [x, y, a, b] of [[-5, 1, 10, 2], [-6, 2, 2, 5], [4, 2, 2, 5], [-4, 7, 8, 2]]) { R(x, y, a, b, st ? LC.brH : '#8a8078'); } R(-3, -2, 6, 3, LC.ironL);
    if (st === 1) { const g = '#ffc764', o = '#ff9a3d'; for (const x of [-w - 1, w - 1]) R(x, -h, 2, 2 * h, g); R(-w, -h - 1, 2 * w, 2, g); R(-w, h - 1, 2 * w, 2, '#fff0b4'); for (let i = 1; i < 6; i++) R(-w + i * 11, -h + 1, 1, 2 * h - 2, o); }
  },
  // 王的戰利品：掛在牆上的木盾牌底板
  plaque(R) { [[4, 28], [2, 32], [1, 34], [0, 36], [0, 36], [0, 36], [0, 36], [0, 36], [0, 36], [0, 36], [0, 36], [0, 36], [0, 36], [0, 36], [0, 36], [0, 36], [1, 34], [2, 32], [3, 30], [5, 26], [7, 22], [9, 18], [12, 12], [15, 6]].forEach(([x, w], j) => { R(x - 18, -34 + j * 1.4 | 0, w, 2, LC.beam); R(x - 18, -34 + j * 1.4 | 0, 2, 2, LC.beamH); }); },
  brood(R) { HUT_ART.plaque(R); const C = ['#7a5a34', '#a47e4a', '#4a3520']; for (let j = 0; j < 18; j++) { const q = Math.round(13 * Math.sqrt(1 - ((j - 9) / 9.5) ** 2)); R(-q, -32 + j, 2 * q, 1, C[0]); R(-q, -32 + j, 3, 1, C[1]); R(q - 3, -32 + j, 3, 1, C[2]); } for (const [x, y] of [[-8, -26], [-3, -28], [3, -28], [7, -26]]) { R(x - 1, y, 3, 3, '#0a0705'); R(x - 1, y, 1, 1, '#d0ff7a'); } for (const s of [-1, 1]) { R(s * 7 - 1, -15, 3, 5, LC.bone); R(s * 5 - 1, -11, 3, 4, LC.boneL); } },
  worm(R) { HUT_ART.plaque(R); for (let j = 0; j < 22; j++) { const q = Math.round(13 * Math.sqrt(1 - ((j - 11) / 11.5) ** 2)); R(-q, -34 + j, 2 * q, 1, '#7a4a4a'); R(-q, -34 + j, 2, 1, '#a86a62'); } for (let j = 0; j < 12; j++) { const q = Math.round(7 * Math.sqrt(1 - ((j - 6) / 6.5) ** 2)); R(-q, -29 + j, 2 * q, 1, '#1a0a0c'); } for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; R(Math.round(Math.cos(a) * 9) - 1, -23 + Math.round(Math.sin(a) * 8), 2, 3, LC.bone); } },
  king(R) { for (const s of [-1, 1]) for (let i = 0; i < 40; i++) { const x = s * (i - 20), y = -34 + i * 0.75 | 0; R(x - 1, y, 3, 2, i > 33 ? LC.br : '#8a8f9a'); R(x - 1, y, 1, 1, '#d4d8de'); } R(-15, -20, 30, 9, LC.br); R(-15, -20, 30, 2, LC.brH); R(-15, -13, 30, 2, LC.brL); for (const [x, h] of [[-15, 9], [-8, 7], [-2, 12], [5, 7], [11, 9]]) { R(x, -20 - h, 4, h, LC.br); R(x, -20 - h, 1, h, LC.brH); R(x + 1, -22 - h, 2, 2, LC.brH); } for (const x of [-9, -1, 7]) R(x, -17, 3, 3, '#4fa3ff'); },
  barrel(R) { for (let j = 0; j < 28; j++) { const q = 11 + (j > 5 && j < 23 ? 2 : j > 2 && j < 26 ? 1 : 0); R(-q, -28 + j, 2 * q, 1, LC.beam); R(-q, -28 + j, 2, 1, LC.beamH); R(q - 2, -28 + j, 2, 1, LC.beamL); } for (const y of [-23, -8]) { R(-13, y, 26, 2, LC.iron); R(-13, y, 26, 1, LC.ironH); } for (const x of [-5, 3]) R(x, -28, 1, 28, LC.beamL); R(-9, -30, 18, 3, '#241a12'); },
  crate(R) { plank2(R, -15, -24, 30, 8); plank2(R, -15, -16, 30, 8); plank2(R, -15, -8, 30, 8); R(-15, -24, 3, 24, LC.beamH); R(12, -24, 3, 24, LC.beamL); for (let i = 0; i < 18; i++) R(-9 + i, -22 + i, 3, 2, LC.beamH); },
  lamp(R) { R(-2, -58, 4, 58, LC.beam); R(-2, -58, 1, 58, LC.beamH); R(-6, -3, 12, 3, LC.beamL); R(2, -56, 12, 2, LC.beam); R(10, -54, 1, 4, LC.ironH); R(6, -50, 9, 2, LC.iron); R(6, -48, 9, 10, '#b0702a'); R(8, -46, 5, 6, '#ffc764'); R(9, -45, 3, 3, '#fff0b4'); R(6, -38, 9, 2, LC.iron); },
  table(R) { plank2(R, -30, -20, 60, 5); R(-27, -15, 4, 15, LC.beam); R(23, -15, 4, 15, LC.beam); R(-27, -15, 1, 15, LC.beamH); R(-22, -23, 12, 3, '#8a7a5c'); R(-20, -26, 9, 3, '#7a4a24'); R(-18, -27, 6, 1, '#a86a34'); R(-2, -28, 6, 8, LC.br); R(-2, -28, 1, 8, LC.brH); R(4, -26, 2, 4, LC.br); R(12, -23, 10, 2, LC.bone); R(13, -24, 4, 1, LC.boneL); },
  stand(R) { R(-1, -34, 3, 34, LC.br); R(-1, -34, 1, 34, LC.brH); R(-6, -3, 13, 3, LC.br); R(-6, -3, 13, 1, LC.brH); R(-9, -36, 19, 3, LC.br); R(-9, -36, 19, 1, LC.brH); for (const x of [-8, 0, 8]) { R(x - 1, -43, 3, 7, CANDLE.wax); R(x + 1, -43, 1, 7, CANDLE.waxLo); R(x - 1, -47, 3, 4, CANDLE.flame); R(x, -44, 1, 1, CANDLE.flame2); } },
  // 銅鏡：全身鏡，鏡子裡是現在的自己（鏡面照出來的人在 小屋場景.js 畫）
  mirror(R, S) {
    R(-22, -4, 8, 4, LC.brL); R(14, -4, 8, 4, LC.brL); R(-24, -1, 12, 2, LC.br); R(12, -1, 12, 2, LC.br); R(-20, -52, 3, 50, LC.br); R(-20, -52, 1, 50, LC.brH); R(17, -52, 3, 50, LC.br); R(17, -52, 1, 50, LC.brH);
    for (let j = 0; j < 68; j++) { const e = Math.min(j, 67 - j), q = e < 10 ? Math.round(16 * Math.sqrt(1 - ((10 - e) / 11) ** 2)) : 16; R(-q, -72 + j, 2 * q, 1, LC.br); R(-q, -72 + j, 2, 1, LC.brH); R(q - 2, -72 + j, 2, 1, LC.brL); if (e >= 3) { const k = Math.max(1, q - 3); R(-k, -72 + j, 2 * k, 1, j < 30 ? '#39454f' : '#2f3941'); } }
    for (let i = 0; i < 14; i++) { R(4 - i > -13 ? 4 - i : -12, -62 + i, 3, 1, '#61717c'); if (i < 9) R(10 - i, -58 + i, 1, 1, '#61717c'); }
    R(-4, -77, 8, 6, LC.br); R(-4, -77, 8, 1, LC.brH); R(-2, -75, 4, 3, S.st === 2 ? '#e5484d' : LC.brL); R(-23, -46, 5, 5, LC.brH); R(18, -46, 5, 5, LC.br);
  },
  // 守墓人的床：0 一張草蓆、1 木床灰被、2 紅被加枕頭
  bed(R, S) {
    if (!S.st) { R(-40, -14, 80, 14, '#6b5836'); for (let i = 0; i < 20; i++) R(-40 + i * 4, -14, 1, 14, i % 3 ? '#57472b' : '#7f6a42'); R(-38, -17, 18, 8, '#5c5146'); R(-38, -17, 18, 1, '#73675a'); return; }
    const c = S.st === 2 ? [LC.red, LC.redH, LC.redL] : ['#4a5058', '#5e666f', '#363b42']; R(-46, -34, 6, 34, LC.beam); R(-46, -34, 2, 34, LC.beamH); R(-46, -36, 6, 3, LC.beamH); R(40, -22, 6, 22, LC.beam); R(40, -22, 2, 22, LC.beamH); R(-40, -10, 80, 6, LC.beam); R(-40, -10, 80, 1, LC.beamH); R(-40, -5, 80, 1, LC.beamL);
    R(-40, -24, 80, 14, LC.bone); R(-40, -24, 80, 1, '#efe4cc'); R(-38, -29, 18, 11, '#efe4cc'); R(-38, -20, 18, 2, LC.boneL); R(-16, -26, 56, 17, c[0]); R(-16, -26, 56, 2, c[1]); R(-16, -26, 5, 17, c[1]); R(-16, -11, 56, 2, c[2]); if (S.st === 2) for (let x = -6; x < 38; x += 11) { R(x, -19, 4, 4, LC.brH); R(x + 1, -20, 2, 6, LC.brH); }
  },
  // 做到一半的棺材，架在兩個木馬上
  coffin(R, S) {
    for (const x of [-28, 22]) { R(x, -14, 3, 14, LC.beamL); R(x + 5, -14, 3, 14, LC.beam); R(x - 1, -16, 10, 3, LC.beam); R(x - 1, -16, 10, 1, LC.beamH); }
    for (let j = 0; j < 20; j++) { const l = -40, w = 80; R(l + (j < 4 ? 4 - j : 0), -34 + j, w - (j < 4 ? 8 - 2 * j : 0), 1, j < 8 ? '#6b4c30' : '#573c26'); } R(-36, -34, 72, 1, '#8a6642'); R(-40, -26, 80, 1, LC.beamL); R(-40, -20, 80, 1, LC.beamL); R(-34, -32, 66, 4, S.st ? '#7a5838' : '#1a120d');
    if (S.st) { R(-4, -24, 3, 9, LC.br); R(-7, -22, 9, 3, LC.br); R(-7, -22, 9, 1, LC.brH); for (const x of [-32, 28]) R(x, -23, 4, 2, LC.brH); } R(8, -37, 12, 3, LC.beamH); R(18, -39, 5, 6, LC.ironH);   // 上面一把槌子
  },
  stool(R) { plank2(R, -9, -12, 18, 4); R(-8, -8, 3, 8, LC.beam); R(5, -8, 3, 8, LC.beamL); },
  hooks(R) { for (const x of [-20, 18]) { R(x, -20, 3, 5, LC.iron); R(x, -20, 3, 1, LC.ironH); } },   // 還沒打倒墓王：兩個空掛鉤
  banner(R) { R(-14, -78, 28, 3, LC.br); R(-14, -78, 28, 1, LC.brH); for (let j = 0; j < 58; j++) { const cut = j > 50 ? (j - 50) * 1.6 | 0 : 0; R(-11, -75 + j, 11 - cut, 1, LC.red); R(cut, -75 + j, 11 - cut, 1, LC.red); R(-11, -75 + j, 2, 1, LC.redH); R(9, -75 + j, 2, 1, LC.redL); } R(-1, -64, 3, 20, LC.brH); R(-6, -58, 13, 3, LC.brH); },
};
const hutSpr = (k, S, ext = 90) => spriteOf(`hut|${k}|${{ crypt: S.crypt, gate: `${S.grade}${S.gmax}`, lever: `${S.grade}${S.gmax ? 1 : 0}`, hearth: S.fire, grind: S.blade, pots: S.pot, books: S.st, mirror: S.st, bed: S.st, coffin: S.st, relics: [...S.relics].join() + S.carry }[k] || ''}`, ext, g => HUT_ART[k](obsPen(g, FLOOR_LOOK[0]).R, S));
// 地板和牆：0 破木板、露出泥土、牆角蜘蛛網；1 補好、一條舊地毯；2 鑲金邊的地毯
function hutFloor(st) {
  const S = { st };
  const W2 = HutArt.W2, H0 = HutArt.H0, H1 = 700, cv = newCv(W2 * 2, H0 + H1), g = cv.getContext('2d'), R = hutPen(g, W2, H0), w = HUT_ROOMW, h = HUT_ROOMH, wl = 126; R(-W2, -H0, W2 * 2, H0 + H1, '#120e0b');
  for (let k = 0; k < 330; k++) { const x = Math.floor(hash2(k, 1, 51) * W2 * 2) - W2, y = Math.floor(hash2(k, 2, 51) * 1100) - 420; R(x, y, 6, 4, '#1a1410'); }
  // 地板：一條一條的木板
  for (let y = 0, r = 0; y < h; y += 12, r++) { let x = -w - Math.floor(hash2(r, 0, 52) * 60); for (let k = 0; x < w; k++) { const L = 58 + Math.floor(hash2(r, k, 53) * 46), v = hash2(r, k, 54), x0 = Math.max(-w, x), x1 = Math.min(w, x + L); if (x1 > x0) { const hole = S.st < 1 && v > 0.93 && Math.abs(x) > 90, c = hole ? LC.fd : v < 0.2 ? LC.fh : v < 0.3 ? '#362a1f' : LC.f; R(x0, y, x1 - x0, 12, c); if (hole) { for (let q = 0; q < 5; q++) R(x0 + 4 + Math.floor(hash2(q, k, r) * (x1 - x0 - 12)), y + 3 + q % 3 * 2, 5, 2, '#33271c'); } else { R(x0 + 3, y + 3, 1, 1, LC.fl); R(x1 - 4, y + 3, 1, 1, LC.fl); if (v > 0.5 && x1 - x0 > 30) R(x0 + 12, y + 6, 14, 1, '#372a1e'); } R(x1 - 1, y, 1, 12, LC.fl); } x += L; } R(-w, y + 11, 2 * w, 1, LC.fl); }
  // 爐前的石板
  for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) { const x = -274 + i * 20 + (j & 1) * 6, y = j * 12; R(x, y, 19, 11, hash2(i, j, 55) < 0.4 ? '#443b33' : '#3d352e'); R(x, y, 19, 1, '#52473d'); }
  // 地毯：從門口一路鋪到中間（帶路）
  { const rw = 34, y1 = 198, c = S.st === 2 ? ['#642422', '#7c2f2a', '#451715'] : S.st ? ['#5e2a26', '#74372f', '#43201d'] : ['#46302a', '#523a32', '#36251f']; for (let y = 6; y < y1; y++) { const rag = S.st ? 0 : Math.floor(hash2(y >> 2, 3, 56) * 5), e = y > y1 - 12 && !S.st ? Math.floor(hash2(y, 4, 57) * 14) : 0; R(-rw + rag + e, y, 2 * rw - rag - e, 1, c[0]); }
    if (S.st) { for (const x of [-rw + 4, rw - 6]) R(x, 6, 2, y1 - 6, S.st === 2 ? LC.br : c[1]); R(-rw, y1, 2 * rw, 2, c[2]); for (let x = -rw; x < rw; x += 4) R(x, y1 + 2, 2, 4, S.st === 2 ? LC.brH : c[1]); }
    if (S.st === 2) for (let y = 34; y < y1 - 14; y += 40) { for (let q = 0; q < 9; q++) { R(-q, y + q - 9, 2 * q + 1, 1, q < 3 ? LC.br : LC.redH); R(-q, y - q + 9, 2 * q + 1, 1, q < 3 ? LC.br : LC.redH); } R(-2, y - 2, 5, 5, LC.br); }
    else if (!S.st) for (const [x, y] of [[-18, 60], [10, 120], [-8, 164]]) { R(x, y, 11, 6, LC.f); R(x + 2, y + 6, 6, 2, LC.f); } }
  // 北牆：下半方石、上半灰泥，木柱和樑
  R(-w, -wl, 2 * w, wl, LC.w); for (let r = 0; r < 5; r++) { const y = -45 + r * 9; for (let x = -w + ((r & 1) ? 12 : 0); x < w; x += 24) { const sw = Math.min(23, w - x); R(x, y, sw, 8, hash2(x, r, 58) < 0.3 ? '#40372f' : '#3a322b'); R(x, y, sw, 1, '#4b4138'); } }
  for (let k = 0; k < 70; k++) R(-w + Math.floor(hash2(k, 5, 59) * (2 * w - 20)), -wl + 12 + Math.floor(hash2(k, 6, 59) * 62), 8 + (k % 4) * 3, 1, k % 3 ? LC.wl : LC.wh);
  if (S.st < 1) for (const [x, y] of [[-150, -96], [-88, -70], [150, -66], [396, -90]]) { R(x, y, 16, 10, '#241d17'); R(x + 3, y + 3, 9, 5, '#3a322b'); R(x + 16, y + 4, 4, 3, '#241d17'); }   // 灰泥掉一塊
  for (const x of [-w, -290, -140, 132, w - 12]) { R(x, -wl, 12, wl, LC.beam); R(x, -wl, 2, wl, LC.beamH); R(x + 10, -wl, 2, wl, LC.beamL); }
  R(-w, -wl, 2 * w, 11, LC.beam); R(-w, -wl, 2 * w, 2, LC.beamH); R(-w, -wl + 10, 2 * w, 1, LC.beamL);
  g.fillStyle = 'rgba(0,0,0,0.32)'; g.fillRect(W2 - w, H0, 2 * w, 6); g.fillRect(W2 - w, H0, 4, h);
  // 牆頂一圈亮邊
  for (const [x, y, a, b] of [[-w - 6, -wl - 6, 2 * w + 12, 6], [-w - 6, -wl - 6, 6, wl + h + 12], [w, -wl - 6, 6, wl + h + 12], [-w - 6, h, 2 * w + 12, 6]]) { R(x, y, a, b, '#5a4d41'); } R(-w - 6, -wl - 6, 2 * w + 12, 1, '#6b5d4f'); R(-w - 6, h, 2 * w + 12, 1, '#6b5d4f');
  if (S.st < 1) for (const [s, x0] of [[1, -w], [-1, w]]) for (let q = 0; q < 26; q += 6) for (let i = 0; i < q; i++) R(x0 + s * i - (s < 0 ? 1 : 0), -wl + 11 + q - i, 1, 1, '#6b6259');   // 蜘蛛網
  for (const x of [-52, 52]) R(x - 9, 4, 18, 4, 'rgba(0,0,0,0.25)');
  // 靠牆的東西直接貼上去
  { const [cx, cy] = hutCell('dummy'); for (let k = 0; k < 44; k++) { if (k % 11 > 8) continue; const a = k / 44 * Math.PI * 2; R(Math.round(cx + Math.cos(a) * 56) - 2, Math.round(cy - 2 + Math.sin(a) * 40), 4, 2, S.st ? '#6b5d4a' : '#4b4034'); } }   // 木樁外面一圈白粉線
  { const [cx, cy] = hutCell('mirror'); for (let y = -10; y < 22; y++) { const q = Math.round(50 * Math.sqrt(1 - ((y - 6) / 17) ** 2)) || 0; if (q > 0) { R(cx + 8 - q, cy + y, 2 * q, 1, S.st === 2 ? '#33455a' : S.st ? '#33404c' : '#322f30'); R(cx + 8 - q, cy + y, 3, 1, S.st === 2 ? LC.br : '#46525c'); R(cx + 5 + q, cy + y, 3, 1, S.st === 2 ? LC.br : '#46525c'); } } }   // 鏡子前一塊藍灰小地毯
  return cv;
}
// 蠟燭：1～10 根，放在鏡子旁的石盤上
const CNDL = [[0, 0], [-5, 1], [5, 1], [-9, -1], [9, -1], [-3, -4], [3, -4], [-7, -5], [7, -5], [0, -7]];
const candleSpr = (n, f) => spriteOf(`hutc|${n}|${f}`, 26, g => { const { R } = obsPen(g, FLOOR_LOOK[0]); R(-13, 0, 26, 3, LC.st); R(-13, -1, 26, 1, LC.stH); R(-10, 3, 20, 1, LC.stL); CNDL.slice(0, n).sort((a, b) => a[1] - b[1]).forEach(([x, y], i) => { const h = 6 + (i * 5 % 4), b = 1 + y; R(x - 1, b - h, 3, h, CANDLE.wax); R(x + 1, b - h, 1, h, CANDLE.waxLo); R(x - 1, b - h - 3 - ((i + f) & 1), 3, 3 + ((i + f) & 1), CANDLE.flame); R(x, b - h - 1, 1, 1, CANDLE.flame2); }); });

const HutArt = {
  W2: 900, H0: 420, floor: [], back: null, dark: null,
  DARK: [0.54, 0.34, 0.05], FIRE: [[4, 10], [7, 17], [9, 23], [12, 29]],
  ART: { hp: 'hearth', dmg: 'grind', pot: 'pots', book: 'books' }, SH: { grind: [56, 10], pots: [32, 9], lever: [16, 6], lamp: [8, 4], table: [44, 9], bed: [50, 9], coffin: [46, 9], stand: [10, 5], stool: [10, 5] },
  // 現在的樣子：房主的（變強、解鎖、打倒的王、難度）＋自己的（用哪個角色、幾級、帶什麼）
  now() {
    const H = Run.hut, L = H.look || {}, up = L.up || {}, me = playerBySlot(Net.mySlot), ch = me ? me.char : Lobby.myChar;
    return { crypt: CryptUI.on ? 2 : Save.unseen().length ? 1 : 0, st: hutStage(), fire: up.hp || 0, blade: up.dmg || 0, pot: 2 + (up.pot || 0), grade: H.grade, gmax: H.top, beat: L.beat || [], ch, col: me ? me.color : '#c8b898', lv: Save.lv(ch), carry: (Save.d.pick[ch] || {}).relic || '', relics: new Set(RELIC_IDS.filter(id => !RELICS[id].lock || (L.relics || []).includes(id))) };
  },
  P: (X, Y) => { const o = roomOrg(Run.rooms[0]), P = CFG.VIEW.worldPx; return { x: o.x + HUT.o[0] + X / P, y: o.y + HUT.o[1] + Y / (P * CFG.VIEW.tilt) }; },   // 格 → 世界
  put(ctx, spr, X, Y) { const v = this.P(X, Y); ctx.save(); upright(ctx, v.x, v.y); blit(ctx, spr, v.x, v.y); ctx.restore(); },
  // 地窖的木門：有新東西就從縫裡透光、飄火星
  hatch(ctx, S) {
    const [X, Y] = hutCell('crypt'), v = this.P(X, Y), P = CFG.VIEW.worldPx; if (S.crypt) glow(ctx, v.x, v.y, WARM, S.crypt === 2 ? 110 : 80, 0.34 + 0.06 * Math.sin(W.t * 3)); this.put(ctx, hutSpr('crypt', S), X, Y); if (S.crypt !== 1) return;
    ctx.save(); upright(ctx, v.x, v.y); for (let i = 0; i < 8; i++) { const k = mod(W.t * 0.45 + i / 8, 1); ctx.globalAlpha = 1 - k; ctx.fillStyle = i % 2 ? '#ffc764' : '#fff0b4'; ctx.fillRect(v.x + (hash2(i, 3, 1) - 0.5) * 72 / P, v.y + (hash2(i, 4, 1) - 0.5) * 30 / P - k * 34 / P, 2 / P, 2 / P); } ctx.restore();
  },
  // 地面＋靠牆的東西（房間座標：外面已經移到這間）
  ground(ctx) {
    const S = this.S = this.now(), o = roomOrg(Run.rooms[0]), P = CFG.VIEW.worldPx, G = this.floor[S.st] || (this.floor[S.st] = hutFloor(S.st)), q = this.P(-this.W2, -this.H0), sm = ctx.imageSmoothingEnabled, near = HutUI.near;
    ctx.save(); ctx.translate(-o.x, -o.y); ctx.imageSmoothingEnabled = false; ctx.drawImage(G, q.x, q.y, G.width / P, G.height / (P * CFG.VIEW.tilt)); ctx.imageSmoothingEnabled = sm;
    const put = (k, X, Y, ext) => this.put(ctx, hutSpr(k, S, ext), X, Y), [hx] = hutCell('hp'), [bx] = hutCell('book'), rx = HUT.shelf.cx, [w, h] = this.FIRE[S.fire];
    put('books', bx, 0); put('relics', rx, 0, 160); put('hearth', hx, 0, 130); put('gate', 0, 0, 110); for (const x of [-84, 84]) put('torch', x, -40);
    put(S.beat.includes('mother') ? 'brood' : 'plaque', -114, -72); put(S.beat.includes('worm') ? 'worm' : 'plaque', 114, -72); put(S.beat.includes('king') ? 'king' : 'hooks', 0, -92); if (S.st > 1) put('banner', 386, -22);
    this.hatch(ctx, S);
    const hot = this.back ? Math.round(6 * Math.max(0, Math.sin(Math.PI * clamp((this.back.t - 0.8) / 1.2, 0, 1)))) : 0;   // 魂飄進來：火竄一下
    this.put(ctx, flameSprite(w, h + hot, animF(8, 8), FLAME.warm, 'warm'), hx, -3); for (const X of [-84, 84]) this.put(ctx, flameSprite(4, 12, animF(8, 8, X), FLAME.warm, 'warm'), X, -68);
    const cell = (i, c) => { const v = this.P(rx - HUT.shelf.n * 13 + (i % HUT.shelf.n) * 26, 0), y = v.y - (100 - Math.floor(i / HUT.shelf.n) * 29) / (P * CFG.VIEW.tilt), p = 2 / P; ctx.save(); upright(ctx, v.x, y); ctx.fillStyle = c; ctx.fillRect(v.x, y, 26 / P, p); ctx.fillRect(v.x, y + 23 / P, 26 / P, p); ctx.fillRect(v.x, y, p, 25 / P); ctx.fillRect(v.x + 24 / P, y, p, 25 / P); ctx.restore(); };
    if (this.back && this.back.t < 4 && this.back.t * 4 % 2 < 1.3) for (const id of this.back.relics) cell(RELIC_IDS.indexOf(id), '#ff8a3d');   // 這局新解鎖的
    if (near && near.k === 'relic') cell(RELIC_IDS.indexOf(near.id), '#ffd84d');
    this.glow(ctx, S); ctx.restore();
  },
  // 站著的東西
  stand(ctx, stand) {
    const S = this.S || this.now(), add = (k, x, y) => { const [X, Y] = hutXY(x, y), v = this.P(X, Y), sh = this.SH[k] || [20, 8]; stand.push([v.y, () => { pxShadow(ctx, v.x + 2, v.y, sh[0], sh[1]); this.put(ctx, hutSpr(k, S), X, Y); }]); };
    for (const k of ['dmg', 'pot', 'lever']) { const t = HUT.things.find(q => q.k === k); add(this.ART[k] || k, t.x, t.y); }
    for (const d of hutDecor()) add(d.k, d.x, d.y);
    // 銅鏡：照出現在的自己（正面、暗一點），右邊的蠟燭＝這個角色幾級
    const [X, Y] = hutCell('mirror'), v = this.P(X, Y), P = CFG.VIEW.worldPx;
    stand.push([v.y, () => { pxShadow(ctx, v.x + 2, v.y, 24, 7); this.put(ctx, hutSpr('mirror', S), X, Y); ctx.save(); upright(ctx, v.x, v.y); ctx.beginPath(); ctx.rect(v.x - 13 / P, v.y - 66 / P, 26 / P, 58 / P); ctx.clip(); ctx.globalAlpha = 0.62; drawHero(ctx, { aim: 1.9, color: S.col, char: S.ch, r: 16 }, v.x, v.y - 11 / P, true, null); ctx.restore(); ctx.globalAlpha = 1; }]);
    stand.push([this.P(0, Y + 3).y, () => this.put(ctx, candleSpr(S.lv, animF(4, 2)), X + 36, Y + 3)]);
  },
  // 暗和光：整片蓋一層暗，有火的地方挖亮（四分之一大小的圖放大，邊緣本來就要糊）
  lights(S) {
    const me = playerBySlot(Net.mySlot), [hx] = hutCell('hp'), [mx, my] = hutCell('mirror'), L = [[...hutCell('crypt'), S.crypt ? 130 : 70, S.crypt ? 0.8 : 0.35], [hx, 10, [130, 190, 250, 330][S.fire], 0.95], [-84, -60, 120, 0.8], [84, -60, 120, 0.8], [0, 20, 130, 0.75], [mx + 20, my - 10, 90 + S.lv * 9, 0.5 + S.lv * 0.04]];
    for (const p of W.players) if (!p.gone) { const o = roomOrg(Run.rooms[0]), [X, Y] = hutXY(p.x - o.x, p.y - o.y); L.push([X, Y, 90, p === me ? 0.45 : 0.35]); }
    for (const d of hutDecor()) { const [X, Y] = hutXY(d.x, d.y); if (d.k === 'lamp') L.push([X, Y - 4, 150, 0.8]); if (d.k === 'stand') L.push([X, Y, 110, 0.6]); }
    if (S.st > 0) L.push([-392, 60, 110, 0.6], [-190, 230, 120, 0.35]); if (S.st > 1) L.push([252, -30, 170, 0.6], [-346, -20, 120, 0.6], [0, 150, 330, 0.5]);
    return L;
  },
  light(ctx) {
    const S = this.S || this.now(), cv = ctx.canvas, q = 0.25, w = Math.ceil(cv.width * q), h = Math.ceil(cv.height * q), D = this.dark && this.dark.width === w && this.dark.height === h ? this.dark : (this.dark = newCv(w, h)), g = D.getContext('2d'), T = ctx.getTransform();
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h); g.fillStyle = `rgba(9,6,10,${this.DARK[S.st]})`; g.fillRect(0, 0, w, h); g.setTransform(T.a * q, T.b * q, T.c * q, T.d * q, T.e * q, T.f * q); g.globalCompositeOperation = 'destination-out';
    for (const [X, Y, r, a] of this.lights(S)) { const v = this.P(X, Y), z = g.createRadialGradient(v.x, v.y, 0, v.x, v.y, r); z.addColorStop(0, `rgba(0,0,0,${a})`); z.addColorStop(0.45, `rgba(0,0,0,${a * 0.65})`); z.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = z; g.fillRect(v.x - r, v.y - r, r * 2, r * 2); }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = true; ctx.drawImage(D, 0, 0, w, h, 0, 0, w / q, h / q); ctx.restore();
    this.souls(ctx, hutCell('hp')[0]);
  },
  // 暖色的光：畫在人和東西底下，才不會把黑邊洗掉
  glow(ctx, S) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; const fl = 0.03 * Math.sin(W.t * 7), [hx] = hutCell('hp');
    const gl = (X, Y, c, r, a) => { const v = this.P(X, Y), z = ctx.createRadialGradient(v.x, v.y, 0, v.x, v.y, r * 2), k = n => c + Math.round(255 * n).toString(16).padStart(2, '0'); z.addColorStop(0, k(a)); z.addColorStop(0.4, k(a * 0.4)); z.addColorStop(1, k(0)); ctx.fillStyle = z; ctx.fillRect(v.x - r * 2, v.y - r * 2, r * 4, r * 4); };
    gl(hx, 0, '#f08a34', [90, 130, 170, 220][S.fire], 0.2 + fl + S.fire * 0.03); for (const X of [-84, 84]) gl(X, -66, '#f08a34', 70, 0.22 + fl); if (S.grade) gl(0, -34, '#d0342c', 60 + S.grade * 14, 0.1 + S.grade * 0.05); if (S.st > 1) gl(0, 120, '#a86a34', 420, 0.06);
    for (const d of hutDecor()) { const [X, Y] = hutXY(d.x, d.y); if (d.k === 'lamp') gl(X + 10, Y - 40, WARM, 90, 0.22); if (d.k === 'stand') gl(X, Y - 40, WARM, 44, 0.13); }
    ctx.restore();
  },
  // 剛打完回來：這局的魂從大門一團一團飄進火爐（1.8 秒），不擋操作
  home(n, relics) { this.back = { t: 0, n: clamp(Math.ceil(n / 12), 3, 10), relics }; },
  update(dt) { if (this.back && (this.back.t += dt) > 4) this.back = null; if (!Run.hut) this.back = null; },
  souls(ctx, hx) {
    const B = this.back; if (!B) return;
    for (let i = 0; i < B.n; i++) { const k = (B.t - i * 0.09) / 1; if (k <= 0 || k >= 1) continue; const e = k * k * (3 - 2 * k), X = -18 + 9 * (i % 5) + (hx + 18 - 9 * (i % 5)) * e, Y = -40 + 26 * e - Math.sin(Math.PI * k) * (34 + 9 * (i % 4)); this.put(ctx, flameSprite(4, 10, animF(8, 8, i), ['#3e4452', '#7c8698', '#b8c0cc', '#e6e8ea', '#ffffff'], 'hutsoul'), Math.round(X), Math.round(Y)); }
  },
};
