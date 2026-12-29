// DECKSTRIKE · golem_view.js：拼骨巨像的畫面（先代替：身體、手、紅圈都是簡單形狀；設計稿同意後換掉）。只看 W.boss.hands、b.m，隊友看到的一樣
'use strict';
const isGolem = b => !!b && b.kind === 'golem';
const GolemView = {
  hand(ctx, x, y, r, H, lift = 0) {
    const G = 1 / CFG.VIEW.worldPx; ctx.save(); upright(ctx, x, y);
    pxShadow(ctx, x, y, r, r * 0.5); ctx.fillStyle = H.flash > 0 ? '#ffffff' : H.st === 'stuck' ? '#ece0c4' : '#b8a888'; ctx.fillRect(x - r * 0.8, y - r * 1.1 - lift, r * 1.6, r * 1.1); ctx.fillStyle = '#4a3e30';
    for (let i = 1; i < 4; i++) ctx.fillRect(x - r * 0.8 + i * r * 0.4 - G, y - r * 0.6 - lift, G * 2, r * 0.6);
    if (H.st === 'stuck') { const k = clamp(1 - H.dmg / (W.boss.maxhp * HAND.part), 0, 1), w = r * 1.6; ctx.fillStyle = '#1a1410'; ctx.fillRect(x - w / 2, y - r * 1.1 - 10 * G, w, 4 * G); ctx.fillStyle = '#e8503a'; ctx.fillRect(x - w / 2, y - r * 1.1 - 10 * G, w * k, 4 * G); }
    ctx.restore();
  },
  stand(ctx, stand) {
    const b = W.boss; if (!isGolem(b) || !(b.hp > 0) || !b.hands) return;
    for (const h of b.hands) if (h.st !== 'gone' && h.st !== 'down') stand.push([h.y, () => { const v = R.eased('h' + h.id, h.x, h.y, 1 / 60); this.hand(ctx, v.x, v.y, HAND.r, h, h.st === 'stuck' || (b.m && b.m.id === 'sweep' && h.st === 'move') ? 0 : 60); }]);
  },
  boss(ctx, b) {
    const v = viewPos(b), r = b.r, down = b.stun > 0, h = down ? r * 0.7 : r * 2.1, c = b.flash > 0 ? '#ffffff' : '#a89878'; pxShadow(ctx, v.x, v.y, r * 1.2, r * 0.6);
    ctx.fillStyle = c; ctx.fillRect(v.x - r, v.y - h, r * 2, h); ctx.fillStyle = '#5a4c3a'; for (let i = 1; i < 5; i++) ctx.fillRect(v.x - r * 0.8, v.y - h + i * h / 5, r * 1.6, 3); ctx.fillStyle = '#ff5a3a'; for (const s of [-1, 1]) ctx.fillRect(v.x + s * r * 0.4 - 4, v.y - h + 8, 8, 8);
  },
  tele(ctx, b) {
    if (!b.m) return; for (const s of WARN.boss(b)) { const k = clamp(1 - s.left / s.dur, 0, 1); if (s.k === 'c') tele(ctx, k, s.left, q => { ctx.beginPath(); ctx.arc(s.x, s.y, s.r * q, 0, Math.PI * 2); }); else if (s.k === 'l') { ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.a); tele(ctx, k, s.left, teleRect(ctx, s.len, s.w / 2)); ctx.restore(); } }
  },
};
