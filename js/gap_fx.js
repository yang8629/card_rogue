// DECKSTRIKE · gap_fx.js：破綻（畫面規範「破綻」）——暈著：小星星繞著頭轉；喘著：低頭、起伏、吐氣。頭上不寫字
//   都只看 gapOf（規則和畫面同一個），不另外判斷
'use strict';

const DAZE_STAR = {
  n: { mob: 2, elite: 3, boss: 3 }, r: { mob: 0.75, elite: 0.65, boss: 0.42 },   // 幾顆；繞的圈半徑＝身體半徑的幾倍
  low: { general: 16 },                  // 星星再往下幾格：將軍沒有頭，貼在脖子斷口上面
  flat: 0.32, t: 1.1,                    // 圈壓多扁；轉一圈幾秒
  px: ['..X..', '..X..', 'XXXXX', '..X..', '..X..'], big: ['...X...', '...X...', '..XXX..', 'XXXXXXX', '..XXX..', '...X...', '...X...'], far: ['.X.', 'XXX', '.X.'],   // 小怪精英、王；轉到頭後面的縮小
  col: '#ffd84d', core: '#ffffff', back: '#b8903c',
};
const GAP_JOLT = 0.4;                    // 破綻中每一下都是爆擊：同一隻幾秒內只震一次畫面、只爆一次大光
const GAP_RIM = { col: '#fffffe', w: 1.3, a: 1 };   // 露出破綻時白邊變亮（粗細不變）
const PANT = { t: 0.8, puff: 0.45, n: 3, col: '#ece0d6' };   // t 喘一口氣幾秒；puff 吐氣那團幾秒散掉
const pantF = t => Math.floor(t / (PANT.t / 2) + 1e-6) % 2;   // 0 頭最低、吐氣；1 身體起來一點、吸氣
// 正在喘（出完招站著喘，不是暈）：喘了幾秒；沒有＝-1。喘著被打出一點點暈（斬 0.15 秒，不算破綻的那種）照樣喘
const panting = e => { const g = !(e.frozen > 0) && gapOf(e); return g && g.src !== 'stun' ? (e.type === 'boss' ? (e.m ? e.m.t : 0) : e.t) : -1; };

const toppled = e => (e.kind === 'queen' || e.kind === 'priest') && !!e.m && e.m.id === 'drop' && e.m.t > 0.2 && e.m.t < (e.kind === 'priest' ? 0.8 : 0.9);   // 蛛后被衝斷線、祭司的天黑被取消：翻倒，不是暈，星星一樣轉

const GapFx = {
  hitAt: new Map(), q: [], head: new Map(),     // head：王的頭在哪（drawBoss 每幀記，星星繞著它）
  reset() { this.hitAt.clear(); this.head.clear(); },
  // 打在破綻上（傷害數字帶 cr）：回傳這下要不要震畫面、爆大光
  hit(id, now) { const big = now - (this.hitAt.get(id) ?? -9) >= GAP_JOLT; if (big) this.hitAt.set(id, now); return big; },
  // 暈著：小星星繞著頭頂轉。凍住的不畫（冰塊看得出來）；喘的不畫（看姿勢）。top：血條的位置
  //   先記著（stars），等每隻的血條、字條都畫完再畫（draw），才不會被別隻的蓋住
  stars(e, v, top) { this.q.push([e, v, top]); },
  draw(ctx) { for (const [e, v, top] of this.q.splice(0)) { ctx.save(); upright(ctx, v.x, v.y); this.drawStars(ctx, e, v, top); ctx.restore(); } },
  drawStars(ctx, e, v, top) {
    if (!(e.stun > 0 || toppled(e)) || e.frozen > 0 || e.held || e.buried > 0) return; const g = gapOf(e); if (!g || (g.src !== 'stun' && !toppled(e))) return;
    const S = DAZE_STAR, G = 1 / CFG.VIEW.worldPx, boss = e.type === 'boss', k = boss ? 'boss' : (ENEMIES[e.type] || {}).elite ? 'elite' : 'mob', H = boss && this.head.get(e.id); if (boss && !H) return;
    const R = clamp(e.r * S.r[k] / G, 9, 20), cx = boss ? H[0] : v.x, cy = boss ? H[1] - 9 * G : top + (9 + (S.low[e.type] || 0)) * G;
    for (let i = 0; i < S.n[k]; i++) {
      const a = (W.t / S.t + i / S.n[k] + (e.id * 0.37) % 1) * TAU, far = Math.sin(a) < -0.2, px = far ? S.far : boss ? S.big : S.px, o = (px.length - 1) / 2, x = cx + Math.round(Math.cos(a) * R) * G, y = cy + Math.round(Math.sin(a) * R * S.flat) * G;
      for (const [m, c] of [[1, INK], [0, far ? S.back : S.col]]) { ctx.fillStyle = c; px.forEach((r, j) => [...r].forEach((q, u) => { if (q === 'X') ctx.fillRect(x + (u - o - m - 0.5) * G, y + (j - o - m - 0.5) * G, (1 + 2 * m) * G, (1 + 2 * m) * G); })); }
      if (!far) { ctx.fillStyle = S.core; ctx.fillRect(x - 0.5 * G, y - 0.5 * G, G, G); }
    }
  },
  // 吐氣（比 0.66 透明，才不會被描白邊）：嘴邊幾顆淡色方塊往前、往上飄散。mx、my：嘴在哪（畫的人的座標，face 往哪邊吐
  puff(ctx, t, mx, my, big = 1, face = 1) {
    const u = (t % PANT.t) / PANT.puff; if (t < 0 || u >= 1) return; const G = 1 / CFG.VIEW.worldPx, a = ctx.globalAlpha; ctx.fillStyle = PANT.col;
    for (let i = 0; i < PANT.n + (big > 1 ? 2 : 0); i++) { const d = (3 + (7 + i * 3) * (1 - (1 - u) ** 2)) * big, y = ((i % 3) - 1) * (1 + 3 * u) * big - 4 * u * big, n = Math.max(1, Math.round((u < 0.6 ? 3 - (i % 2) : 2) * big)); ctx.globalAlpha = a * 0.42 * (1 - u * u); ctx.fillRect(mx + Math.round(d) * face * G, my + Math.round(y) * G, n * G, n * G); }
    ctx.globalAlpha = a;
  },
};
