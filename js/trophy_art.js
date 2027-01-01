// DECKSTRIKE · trophy_art.js：小屋牆上四隻王的戰利品（規範「守墓人小屋」「王的力量」）
//   HUT_POWER（power.js）擺哪（格；原點＝北牆牆腳正中間）：大門兩邊各上面兩塊、下面一塊，火把在大門石柱上。powerTrophy(哪隻, 銅釘幾顆, 0 還沒打倒／1 掛著／2 帶走了, 掛大門上那塊)
'use strict';

// ---------- 戰利品（單位格；原點＝木牌底部中間，頭在 y -33～-10）。sil＝還沒打倒：只剩黑影 ----------
const POWER_HEAD = {
  mother(R) {
    const C = ['#7a5a34', '#a47e4a', '#4a3520'];
    for (let j = 0; j < 17; j++) { const q = Math.round(12 * Math.sqrt(1 - ((j - 8.5) / 9) ** 2)); R(-q, -32 + j, 2 * q, 1, C[0]); R(-q, -32 + j, 3, 1, C[1]); R(q - 3, -32 + j, 3, 1, C[2]); }
    R(-5, -31, 8, 1, C[1]); for (const [x, y] of [[-8, -26], [-3, -28], [3, -28], [7, -26]]) { R(x - 1, y, 3, 3, '#0a0705'); R(x - 1, y, 1, 1, '#d0ff7a'); }
    for (const s of [-1, 1]) { R(s * 7 - 1, -16, 3, 5, '#d8c9ad'); R(s * 5 - 1, -12, 3, 3, '#9c8d76'); }
  },
  // 背上的骷髏花紋最好認（皇冠留給墓王）；兩邊各兩隻斷腳
  queen(R) {
    for (const s of [-1, 1]) for (const [x0, y0, x1, y1] of [[8, -26, 14, -33], [9, -20, 15, -15]]) { for (let i = 0; i <= 7; i++) { const x = Math.round(x0 + (x1 - x0) * i / 7), y = Math.round(y0 + (y1 - y0) * i / 7); R(s > 0 ? x : -x - 1, y, 2, 2, i > 5 ? '#cfc3a6' : '#444a62'); } }
    for (let j = 0; j < 21; j++) { const q = Math.round(11 * Math.sqrt(1 - ((j - 10.5) / 11) ** 2)); R(-q, -32 + j, 2 * q, 1, '#565c78'); R(-q, -32 + j, 2, 1, '#8a90a8'); R(q - 3, -32 + j, 3, 1, '#343950'); }
    for (let j = 0; j < 12; j++) { const q = j < 8 ? Math.round(8 * Math.sqrt(1 - ((j - 5) / 6.4) ** 2)) : 5; R(-q, -30 + j, 2 * q, 1, '#cfc3a6'); }
    for (const x of [-5, 2]) { R(x, -26, 3, 4, '#1a1826'); } R(-1, -22, 2, 2, '#1a1826'); for (const x of [-3, 0, 3]) R(x, -20, 1, 3, '#1a1826');
  },
  worm(R) {
    for (let j = 0; j < 23; j++) { const q = Math.round(13 * Math.sqrt(1 - ((j - 11.5) / 12) ** 2)); R(-q, -33 + j, 2 * q, 1, '#7a4a4a'); R(-q, -33 + j, 2, 1, '#a86a62'); R(q - 2, -33 + j, 2, 1, '#523032'); }
    for (let j = 0; j < 13; j++) { const q = Math.round(7 * Math.sqrt(1 - ((j - 6.5) / 7) ** 2)); R(-q, -28 + j, 2 * q, 1, '#1a0a0c'); }
    for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; R(Math.round(Math.cos(a) * 9) - 1, -23 + Math.round(Math.sin(a) * 8), 2, 3, '#d8c9ad'); }
  },
  // 牆上釘一隻骨手，手背一顆小骷髏
  golem(R) {
    const C = ['#b3ac9c', '#e2dccb', '#7a7164'], bone = (x0, y0, x1, y1, w = 2) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let i = 0; i <= n; i++) { const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n); R(x, y, w, 2, C[0]); R(x, y, 1, 1, C[1]); } R(x1 - 1, y1 - 1, w + 2, 3, C[1]); R(x1 + w, y1, 1, 2, C[2]); };
    bone(-6, -20, -12, -27); bone(-12, -27, -11, -33); bone(-3, -22, -5, -30); bone(-5, -30, -4, -35); bone(2, -22, 3, -30); bone(3, -30, 3, -35); bone(6, -20, 10, -27); bone(10, -27, 10, -32); bone(6, -15, 13, -18);
    for (let j = 0; j < 11; j++) { const q = Math.round(8 * Math.sqrt(1 - ((j - 5) / 6.2) ** 2)); R(-q, -23 + j, 2 * q, 1, C[0]); R(-q, -23 + j, 2, 1, C[1]); R(q - 2, -23 + j, 2, 1, C[2]); } R(-4, -22, 8, 6, C[1]); for (const x of [-3, 1]) R(x, -20, 2, 3, '#1a1310'); R(-1, -17, 1, 1, '#1a1310'); R(-5, -12, 10, 2, '#6a3a30');
  },
  // 滅燭罩釘在牌子上，下面還在漏黑火
  priest(R) {
    for (const [x, y, w, h] of [[-3, -37, 6, 1], [-3, -36, 1, 3], [2, -36, 1, 3], [-3, -33, 6, 1]]) R(x, y, w, h, '#d0a650');
    for (let j = 0; j < 15; j++) { const q = Math.round(j < 6 ? 9 * Math.sqrt(1 - ((6 - j) / 6.6) ** 2) : 9 + (j - 6) * 0.35); R(-q, -32 + j, 2 * q, 1, j === 6 ? '#343843' : '#565a66'); R(-q, -32 + j, 2, 1, '#8f96a6'); R(-q + 4, -32 + j, 2, 1, '#8f96a6'); R(q - 3, -32 + j, 3, 1, '#343843'); }
    R(-14, -17, 28, 2, '#d0a650'); R(-14, -15, 28, 1, '#7a5a28');
    ['wkkkkkkkkkkkkw', '.wkkkkkkkkkkw.', '.wkkkwkkkkkkw.', '..wkw.wkkkkw..', '...w...wkkw...', '........ww....'].forEach((L, y) => [...L].forEach((c, x) => { if (c !== '.') R(x - 7, -14 + y, 1, 1, c === 'w' ? '#c4cad4' : '#0d0912'); }));
  },
  king(R) {
    R(-13, -20, 26, 8, '#94702f'); R(-13, -20, 26, 2, '#d0a650'); R(-13, -14, 26, 2, '#5e4520');
    for (const [x, h] of [[-13, 8], [-7, 6], [-2, 11], [4, 6], [10, 8]]) { R(x, -20 - h, 3, h, '#94702f'); R(x, -20 - h, 1, h, '#d0a650'); R(x + 1, -21 - h, 1, 1, '#d0a650'); }
    for (const x of [-8, -1, 6]) R(x, -17, 3, 3, '#4fa3ff');
  },
};
// 木牌 32 寬（lv 釘在下面的銅釘，-1＝不畫釘子；big＝掛在門上那塊，包一圈銅邊）
const powerPlaque = (R, lv, big, dark) => {
  const C = dark ? ['#2a1e14', '#38291b', '#1c140d'] : ['#4a3523', '#66492f', '#2f2116'], L = [[3, 26], [1, 30], ...Array(13).fill([0, 32]), [1, 30], [2, 28], [4, 24], [6, 20], [9, 14], [12, 8]];
  if (big) L.forEach(([x, w], j) => R(x - 18, -38 + j * 2, w + 4, 4, j < 2 ? '#d0a650' : '#94702f'));
  L.forEach(([x, w], j) => { const y = -36 + Math.round(j * 1.75); R(x - 16, y, w, 2, C[0]); R(x - 16, y, 2, 2, C[1]); R(x - 18 + w, y, 2, 2, C[2]); });
  if (lv >= 0) for (let i = 0; i < 3; i++) { const x = -8 + i * 6, y = -9 + (i === 1 ? 3 : 0); R(x, y, 4, 4, C[2]); if (i < lv) { R(x, y, 4, 4, '#d0a650'); R(x, y, 2, 2, '#fff0b4'); R(x + 3, y + 3, 1, 1, '#94702f'); } }
};
// st：0 還沒打倒、1 掛著、2 帶在身上（牆上空著，留掛鉤）；gate＝門上那塊
const powerTrophy = (k, lv, st, gate) => spriteOf(`pow|${k}|${lv}|${st}|${gate ? 1 : 0}`, 60, g => {
  const { R } = obsPen(g, FLOOR_LOOK[0]); powerPlaque(R, st || lv < 0 ? lv : 0, gate, !st);
  if (!st) POWER_HEAD[k]((x, y, w, h) => R(x, y, w, h, '#120c08')); else if (st === 2) { R(-2, -30, 4, 6, '#3d3631'); R(-2, -30, 4, 1, '#6a6058'); R(-1, -25, 2, 3, '#6a6058'); } else if (k) POWER_HEAD[k](R);
});

