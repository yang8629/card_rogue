// DECKSTRIKE · boss_daze.js：王的暈條（畫面規範「王的暈條」）——血條下面從中間往兩邊長的一條；快滿了王會晃；滿了王倒下、躺著、爬起來
//   規則給的：b.dz 現在多少、b.dzMax 滿了是多少（隊友電腦也要有）；倒著的時候 b.stun＝還剩幾秒（從 BOSS_DAZE.down 數到 0）、b.m 清掉
'use strict';

const BOSS_DAZE = {
  down: CFG.DAZE.down, land: 0.32, up: 1.95,       // 倒多久；第幾秒摔到地上、第幾秒開始爬起來
  warn: 0.8, blink: 0.12,                // 幾成以上閃、搖晃；一亮一暗各幾秒
  y: 21, h: 5, bg: '#16100c', col: '#d8a83a', hot: ['#ffd84d', '#fff6d8'], mid: '#f3e6cc',   // 在血條下面、多高
  sway: [0, 3, 5, 6, 5, 3, 0, -3, -5, -6, -5, -3], swayT: 1.3,   // 上半身左右晃幾格、一輪幾秒
};
const BossDaze = {
  shown: 0, id: null, fell: false,
  k: b => (b.dzMax > 0 ? clamp((b.dz || 0) / b.dzMax, 0, 1) : 0),
  fallT: b => (b.stun > 0 ? Math.max(0, BOSS_DAZE.down - b.stun) : -1),   // 倒下幾秒了；沒倒＝-1
  limp: t => (t < 0.2 ? 0 : t < BOSS_DAZE.land ? (t - 0.2) / (BOSS_DAZE.land - 0.2) : t < BOSS_DAZE.up ? 1 : clamp(1 - (t - BOSS_DAZE.up) / 0.4, 0, 1)),   // 軟掉幾成（鑽地巨蟲）
  // 快滿了：上半身 [上段, 中段] 歪幾格
  sway(b) { const K = BOSS_DAZE; if (b.stun > 0 || b.under || this.k(b) < K.warn) return [0, 0]; const n = K.sway[Math.floor(W.t / (K.swayT / K.sway.length)) % K.sway.length]; return [n, Math.trunc(n / 2)]; },
  // 蟲母的頭頂在哪（星星繞著轉）
  motherHead(act, v, face) { const [id, st, n] = act.split('/'), P = CFG.VIEW.worldPx, q = n == null ? BROOD_POSE.rest : broodPose(id, st, +n), S = 54 * P; return [v.x + face * (0.8 * S + 5 + q.c[0] + q.h[0]) / P, v.y + (-1.55 * S + q.c[1] + q.h[1] - 24) / P]; },
  // 摔到地上那一刻：揚一圈土、震一下
  step(b) {
    const t = this.fallT(b); if (t < 0) { this.fell = false; return; } if (this.fell || t < BOSS_DAZE.land) return; this.fell = true;
    const v = viewPos(b); for (const k of [0.9, 1.3, 1.7]) Feel.puff(v.x, v.y, 22, b.r * k); Fx.shake = Math.max(Fx.shake, 8);
  },
  // 暈條：從中間往兩邊長；倒著時是滿的，照剩幾秒往中間縮
  bar(ctx, w, bw, b) {
    const K = BOSS_DAZE, dn = this.fallT(b), t = dn >= 0 ? 1 - dn / K.down : this.k(b); if (this.id !== b.id) { this.id = b.id; this.shown = t; }
    this.shown = dn >= 0 || t < this.shown ? t : Math.min(t, this.shown + 0.02);   // 漲的時候滑上去
    this.step(b); const x = w / 2, y = safeY() + 24 + K.y, half = Math.round(bw / 2 * this.shown), lit = dn >= 0 || this.k(b) >= K.warn, on = Math.floor(W.t / K.blink) % 2;
    ctx.fillStyle = K.bg; ctx.fillRect(x - bw / 2, y, bw, K.h);
    ctx.fillStyle = dn >= 0 ? (dn < 0.3 && on ? '#ffffff' : K.hot[0]) : lit ? K.hot[on] : K.col; ctx.fillRect(x - half, y, half * 2, K.h);
    if (half > 2) { ctx.fillStyle = K.mid; ctx.fillRect(x - half, y, 2, K.h); ctx.fillRect(x + half - 2, y, 2, K.h); }
    ctx.fillStyle = K.mid; ctx.fillRect(x - 1, y - 1, 2, K.h + 2);
  },
};
