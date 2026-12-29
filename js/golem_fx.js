// DECKSTRIKE · golem_fx.js：拼骨巨像的手和招式的畫法（畫面規範「拼骨巨像」）。全部只看狀態畫，不改規則；什麼時候畫哪一個在 golem_view.js
//   手 h：{ i 哪一隻, s 朝哪 -1／1, x, y 地上的位置, h 離地幾格, pose 姿勢, hurt 0～2, stuck 卡住幾秒（沒卡＝null）, left 還剩幾秒拔出來, hp 0～1, hit 剛被打到幾秒前 }
'use strict';
const GOLEM_TIP = { flat: [[-54, 1], [-32, 16], [8, 21], [45, 14], [54, -14]], fist: [[-18, 1], [0, 4], [18, 1]], clap: [[-6, 2], [12, 3]], wipe: [[-22, 3], [0, 8], [18, 6]] };
const GolemFx = {
  bits: [],
  // 手的影子：張開的手形，越低越大越黑。k 0～1
  shade(ctx, x, y, s, k, fist) {
    const P = CFG.VIEW.worldPx, z = 0.8 + 0.42 * k; ctx.save(); ctx.translate(x, y); ctx.scale(s * z, z); ctx.fillStyle = `rgba(6,3,2,${0.42 + 0.34 * k})`; ctx.beginPath(); const E = (a, b, rx, ry, r = 0) => { ctx.moveTo(a + rx * Math.cos(r), b + rx * Math.sin(r)); ctx.ellipse(a, b, rx, ry, r, 0, TAU); };
    if (fist) E(0, 0, 34, 26); else { E(0, -10, 32, 25); for (const [a, b] of [[-60, 6], [-36, 34], [9, 42], [50, 28], [58, -22]]) { const l = Math.hypot(a, b + 10); E(a * 0.62, (b + 10) * 0.62 - 10, l * 0.42, 7.5, Math.atan2(b + 10, a)); } } ctx.fill(); ctx.restore();
  },
  // 紅圈照遊戲的畫法；拍下去紅圈中間多一隻手印，不會跟別的紅圈搞混
  ring(ctx, x, y, r, t, dur) { tele(ctx, clamp(t / dur, 0, 1), dur - t, s => { ctx.beginPath(); ctx.arc(x, y, r * s, 0, 7); }); },
  // 掃：整條紅帶＋一排箭頭往掃的方向跑
  lane(ctx, x0, x1, y, w, t, dur) {
    const d = Math.sign(x1 - x0), P = CFG.VIEW.worldPx; ctx.save(); ctx.translate(x0, y); ctx.scale(d, 1); tele(ctx, clamp(t / dur, 0, 1), dur - t, teleRect(ctx, Math.abs(x1 - x0), w / 2)); ctx.fillStyle = `rgba(${TELE_RGB},0.55)`;
    for (let i = 0; i < Math.abs(x1 - x0) / 130; i++) { const X = i * 130 + mod(t * 220, 130); for (let j = -14; j <= 14; j += 2) ctx.fillRect(Math.round((X - Math.abs(j) * 1.1) * P) / P, j * 1.6, 9, 3.4); } ctx.restore();
  },
  // 合掌：左右兩片往中間填滿，中間那個人看得出是兩邊來的
  jaws(ctx, x, y, r, t, dur) {
    const k = clamp(t / dur, 0, 1), hr = r * 0.6; for (const s of [-1, 1]) { ctx.save(); ctx.translate(x + s * r, y); ctx.scale(-s, 1); tele(ctx, k, dur - t, teleRect(ctx, r, hr)); ctx.restore(); }
  },
  // 地裂：卡住的手底下
  cracks(ctx, x, y, r, seed, k = 1) {
    const P = CFG.VIEW.worldPx, PY = P * CFG.VIEW.tilt, L = [], X0 = Math.round(x * P), Y0 = Math.round(y * PY);
    for (let i = 0; i < 11; i++) { let a = i / 11 * TAU + hash2(i, seed, 1) * 0.6, X = Math.cos(a) * 14 * P, Y = Math.sin(a) * 14 * PY; const R = r * (0.75 + 0.45 * hash2(i, seed, 2)) * k; for (let n = 0; n < 90; n++) { if (n % 5 === 0) a += (hash2(i, n, seed) - 0.5) * 1.5; X += Math.cos(a) * 0.9; Y += Math.sin(a) * 0.7; const d = Math.hypot(X / P, Y / PY); if (d > R) break; L.push([X0 + Math.round(X), Y0 + Math.round(Y), d < R * 0.5 ? 3 : d < R * 0.8 ? 2 : 1]); } }
    ctx.fillStyle = '#6e5539'; for (const [X, Y, w] of L) ctx.fillRect(X / P, (Y + 1) / PY, w / P, w / PY); ctx.fillStyle = '#0c0705'; for (const [X, Y, w] of L) ctx.fillRect(X / P, Y / PY, w / P, w / PY);
  },
  // 掃過的地方：四根手指刮出來的溝，x0～x1
  rub(ctx, x0, x1, y, al) {
    const P = CFG.VIEW.worldPx, PY = P * CFG.VIEW.tilt, a = Math.round(Math.min(x0, x1) * P), b = Math.round(Math.max(x0, x1) * P); for (const [j, o] of [-34, -12, 12, 34].entries()) for (let X = a; X < b; X += 6) { const h = hash2(Math.floor(X / 6), j, 5); if (h > 0.86 * al + 0.02) continue; const Y = Math.round((y + o) * PY + (hash2(Math.floor(X / 24), j, 6) - 0.5) * 3); ctx.fillStyle = '#5e472f'; ctx.fillRect(X / P, (Y + 2) / PY, 6 / P, 1 / PY); ctx.fillStyle = '#120b08'; ctx.fillRect(X / P, Y / PY, 6 / P, (h < 0.5 ? 2 : 1) / PY); }
  },
  // 一隻手（在 stand 裡叫）
  hand(ctx, h, ph) {
    const P = CFG.VIEW.worldPx, { x, y } = h, stuck = h.stuck != null, pull = stuck && h.left < 0.5 ? 1 : 0, spr = golemHandSprite(ph, h.hit != null && h.hit < 0.09, h.pose, h.hurt, stuck, h.pose === 'hang' ? animF(8, 8, h.i ? 3 : 0) : 0), T = GOLEM_TIP[h.pose];
    const jx = pull ? (Math.floor(W.t * 30) % 2 ? 1 : -1) : h.hit < 0.12 ? (Math.floor(W.t * 40) % 2 ? 2 : -2) : 0, up = h.h + (pull ? 2 : 0);
    ctx.save(); upright(ctx, x, y); if (up < 30 && !(up < 0)) { ctx.fillStyle = 'rgba(0,0,0,.38)'; ctx.beginPath(); ctx.ellipse(x, y, h.pose === 'flat' ? 56 : 34, h.pose === 'flat' ? 20 : 12, 0, 0, TAU); ctx.fill(); }
    drawOutlined(ctx, 'gh' + h.i, { x, y: y - up / P }, [104, 104, 124, 44], g => { g.save(); g.translate(x + jx / P, y - up / P); g.scale(h.s, 1); blit(g, spr, 0, 0); g.restore(); }, 1, stuck ? GAP_RIM.col : RIM_COL);
    // 卡住：指尖插進土裡，前面蓋一小堆土
    if (stuck && T) for (const [i, [a, b]] of T.entries()) { if (h.hurt > 1 && (h.pose === 'flat') && (i === 1 || i === 3)) continue; blit(ctx, spriteOf('gdirt' + i % 3, 14, g => { const q = new Pix(14, 14, 8), S = tone('#5e472f'); q.poly([[-9, 3], [-6, -3], [-1, -6 - i % 3], [4, -4], [9, 3], [0, 5]], S, { n: 0.4 }); for (let j = 0; j < 4; j++) q.ell(-7 + j * 4.6, 2 + (j % 2), 2.2, 1.8, S, { n: 0.3 }); q.to(g); }), x + h.s * a / P, y + (b + 1) / P); }
    // 小血條，跟小怪的一樣；卡住就有（沒受傷也畫），看得出可以打
    if (stuck) { const w = h.pose === 'fist' ? 52 : 64, X = x - w / 2 + (h.pose === 'clap' ? h.s * 24 : 0), Y = y - ({ clap: 106, fist: 82, wipe: 74 }[h.pose] || 72) / P; ctx.fillStyle = '#0a0705'; ctx.fillRect(X - 1.25, Y - 1.25, w + 2.5, 7.5); ctx.fillStyle = '#3a1218'; ctx.fillRect(X, Y, w, 5); ctx.fillStyle = '#ff5470'; ctx.fillRect(X, Y, w * h.hp, 5); }
    ctx.restore();
  },
  // 手跟肩膀中間飄幾塊碎骨頭（離身體近才畫），看得出是牠的手
  link(ctx, b, v, h, sh) {
    const P = CFG.VIEW.worldPx, D = Math.hypot(h.x - v.x, h.y - v.y); if (D > 230 || h.pose === 'fist') return; const x0 = v.x + sh[0] / P, x1 = h.x + h.s * 4 / P, y1 = h.y - (h.h + 76) / P; ctx.save(); upright(ctx, v.x, v.y); const y0 = v.y + sh[1] / P, Y1 = v.y + (h.y - v.y) * CFG.VIEW.tilt - (h.h + 78) / P;
    for (let i = 1; i < 4; i++) { const u = i / 4, wob = Math.sin(W.t * 3 + i * 2) * 2; blit(ctx, spriteOf('gchip' + i, 12, g => { const q = new Pix(12, 12, 12); boneSeg(q, [-4 + i % 2 * 2, -2], [4, 2 - i], 2, tone('#8b8475')); q.to(g); }), lerp(x0, x1, u) + h.s * 5, lerp(y0, Y1, u) + wob - Math.sin(u * Math.PI) * 6); } ctx.restore();
  },
  // 飛出來的骨頭（W.eb 裡牠噴的）：打人的東西，後面拖危險紅
  bone(ctx, o) { const P = CFG.VIEW.worldPx, a = Math.atan2(o.vy, o.vx), f = Math.floor(W.t * 16 + Math.abs(o.vx)) % 4; pxStreak(ctx, o.x, o.y - 14, a, -52, 8, 10, 'danger', 1, { k: o }); ctx.save(); upright(ctx, o.x, o.y); blit(ctx, spriteOf('gshot' + f, 14, g => { const q = new Pix(14, 14, 14), t = f * Math.PI / 4; boneSeg(q, [-Math.cos(t) * 7, -Math.sin(t) * 7], [Math.cos(t) * 7, Math.sin(t) * 7], 2.6, tone('#e4dcca')); q.to(g); }), o.x, o.y - 10 / P); ctx.restore(); },
  // 天花板掉下來的石頭：一塊石頭卡著骷髏
  rock(ctx, r) { const P = CFG.VIEW.worldPx, u = r.t / r.dur; if (u < 0.55) return; const k = (u - 0.55) / 0.45, H = 330 * (1 - k * k); ctx.save(); upright(ctx, r.x, r.y); blit(ctx, spriteOf('grock' + r.id % 2, 34, g => { const q = new Pix(34, 40, 12), S = tone('#6b5d4f'); q.poly([[-20, -4], [-17, -24], [-4, -33], [13, -28], [21, -12], [15, 3], [-9, 5]], S, { n: 0.32 }); q.poly([[-17, -22], [-4, -33], [13, -28], [4, -21]], tone('#85745f'), { n: 0.2, sep: 0 }); boneSkull(q, r.id % 2 ? 5 : -5, -11, 7.5, tone('#a39a88'), { nojaw: 1 }); q.to(g); }), r.x, r.y - H / P); ctx.restore(); },
  shards(x, y, n, up, sp, big) { for (let i = 0; i < n; i++) { const a = hash2(i, x, 1) * TAU, s = sp * (0.4 + 0.6 * hash2(i, y, 2)); this.bits.push({ x: x + Math.cos(a) * 14, y: y + Math.sin(a) * 9, h: up * hash2(i, x, 3), vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7, vh: 120 + 200 * hash2(i, y, 4), t: 0, life: 0.9 + 0.7 * hash2(i, x, 5), k: big && i % 4 === 0 ? 3 : i % 3 }); } },
  step(dt) { for (const o of this.bits) { o.t += dt; if (o.h > 0 || o.vh > 0) { o.x += o.vx * dt; o.y += o.vy * dt; o.h += o.vh * dt; o.vh -= 700 * dt; if (o.h <= 0) { o.h = 0; o.vh = o.vh < -120 ? -o.vh * 0.35 : 0; o.vx *= 0.5; o.vy *= 0.5; } } } this.bits = this.bits.filter(o => o.t < o.life); },
  drawBits(ctx) { const P = CFG.VIEW.worldPx; for (const o of this.bits) { if (o.life - o.t < 0.3 && Math.floor(o.t * 30) % 2) continue; const f = o.h > 0 ? Math.floor(o.t * 12 + o.k) % 4 : o.k % 4; ctx.save(); upright(ctx, o.x, o.y); blit(ctx, o.k === 3 ? spriteOf('gbitS', 12, g => { const q = new Pix(12, 12, 12); boneSkull(q, 0, -4, 5, tone('#a89f8e'), { nojaw: 1 }); q.to(g); }) : spriteOf('gbit' + o.k + f, 12, g => { const q = new Pix(12, 12, 12), t = f * Math.PI / 4, l = 3 + o.k * 1.5; boneSeg(q, [-Math.cos(t) * l, -Math.sin(t) * l], [Math.cos(t) * l, Math.sin(t) * l], 1.6, tone('#a89f8e')); q.to(g); }), o.x, o.y - o.h / P); ctx.restore(); } },
};
