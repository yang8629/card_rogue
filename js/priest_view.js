// DECKSTRIKE · priest_view.js：熄燈祭司和四盞燈的畫面（規則 priest.js；先用簡單形狀，等遊戲視覺的圖。對照圖 docs/對照圖/熄燈祭司_*.png）
//   只看快照有的東西（b.lamps、b.m、W.eb）和事件（lampon 亮、lampoff 熄、darkhit 天黑打下來、darkstop 取消、crossfire 十字火打出來），隊友看到的一樣
'use strict';
const isPriest = b => !!b && b.kind === 'priest', PRIEST_ROBE = ['#b8b09c', '#aaa290', '#948c7c'];
// act：rest 站著、blow 低頭、fall 倒著
const priestSprite = (ph, fl, act) => spriteOf(`PR|${ph}|${fl ? 1 : 0}|${act}`, 100, g => {
  const q = new Pix(90, 150, 20), C = tone(PRIEST_ROBE[ph - 1], fl), I = tone('#5a5c66', fl), B = tone('#8a6a3a', fl), K = tone('#1c1a22', fl);
  if (act === 'fall') { q.poly([[-58, -4], [-50, -30], [20, -24], [24, -2]], C).ell(36, -14, 20, 16, I).poly([[-60, 4], [50, 4], [50, 7], [-60, 7]], B); return void q.to(g); }
  const d = act === 'blow' ? 12 : 0; q.poly([[-26, 0], [26, 0], [16 + d / 2, -74 + d], [-16 + d / 2, -74 + d]], C); q.poly([[-4, -2], [4, -2], [3, -66 + d], [-3, -66 + d]], K);
  q.ell(d, -76 + d, 9, 8, K); q.poly([[-20 + d, -80 + d], [20 + d, -80 + d], [12 + d, -112 + d], [-12 + d, -112 + d]], I); q.poly([[-21 + d, -84 + d], [21 + d, -84 + d], [21 + d, -79 + d], [-21 + d, -79 + d]], B);
  q.poly([[29, 2], [33, 2], [33, -122], [29, -122]], B).ell(31, -112, 7, 9, K); q.to(g);
}, { frame: [90, 90, 150, 20] });
const priestLamp = on => spriteOf('lamp4|' + (on ? 1 : 0), 60, g => {
  const q = new Pix(20, 90, 6), I = tone(on ? '#6a5a3c' : '#4a4c56'); q.poly([[-1, -90], [1, -90], [1, -62], [-1, -62]], I).poly([[-12, -52], [12, -52], [6, -62], [-6, -62]], I).poly([[-9, -52], [9, -52], [8, -28], [-8, -28]], tone(on ? '#ffcf70' : '#1e1e26')).poly([[-11, -28], [11, -28], [8, -22], [-8, -22]], I); q.to(g);
}, { frame: [20, 20, 90, 6] });
const PriestView = {
  fires: [],
  reset() { this.fires = []; },
  // 回傳 true＝這裡畫了，不用通用的
  on(ev) {
    if (ev.k === 'lampon') { Fx.ring(ev.x, ev.y, 10, LAMP.light, 0.35, '#ffcf70', 4); return true; }
    if (ev.k === 'lampoff') { Feel.puff(ev.x, ev.y - 30, 10, 20); return true; }
    if (ev.k === 'darkstop') { Fx.shake = Math.max(Fx.shake, 9); for (const k of [0.8, 1.3]) Feel.puff(ev.x, ev.y, 20, 50 * k); return true; }
    if (ev.k === 'darkhit') { Fx.shake = Math.max(Fx.shake, 13); this.fires.push({ all: 1, t: 0 }); return true; }
    if (ev.k === 'crossfire') { Fx.shake = Math.max(Fx.shake, 6); this.fires.push({ x: ev.x, y: ev.y, n: ev.n, L: ev.L, t: 0 }); return true; }
    return false;
  },
  update(dt) { for (const f of this.fires) f.t += dt; this.fires = this.fires.filter(f => f.t < 0.3); },
  // 整間蓋一層，亮著的光圈挖空
  dark(ctx, b, col) { const o = roomOrg(fightRoom()); ctx.fillStyle = col; ctx.beginPath(); ctx.rect(o.x, o.y, A.w, A.h); for (const q of lampsOf(b, 1)) { ctx.moveTo(q.x + LAMP.light, q.y); ctx.arc(q.x, q.y, LAMP.light, 0, 7, true); } ctx.fill('evenodd'); },
  // 地上：每盞燈一圈（亮＝金色、熄＝灰色）
  ground(ctx) {
    const b = W.boss; if (!isPriest(b) || !b.lamps || !(b.hp > 0)) return;
    for (const q of b.lamps) { if (q.on) { ctx.fillStyle = 'rgba(255,190,90,.14)'; ctx.beginPath(); ctx.arc(q.x, q.y, LAMP.light, 0, 7); ctx.fill(); } ctx.strokeStyle = q.on ? '#ffcf70' : 'rgba(180,180,190,.35)'; ctx.lineWidth = 2 / CFG.VIEW.worldPx; ctx.beginPath(); ctx.arc(q.x, q.y, LAMP.light, 0, 7); ctx.stroke(); pxShadow(ctx, q.x, q.y, 14, 6, 0.35); }
  },
  stand(ctx, stand) { const b = W.boss; if (!isPriest(b) || !b.lamps || !(b.hp > 0)) return; for (const q of b.lamps) stand.push([q.y, () => { ctx.save(); upright(ctx, q.x, q.y); blit(ctx, priestLamp(q.on), q.x, q.y); ctx.restore(); }]); },
  act(b) { const m = b.m; return BossDaze.fallT(b) >= 0 || (m && m.id === 'drop') ? 'fall' : m && m.id === 'blow' && m.st === 'blow' ? 'blow' : 'rest'; },
  boss(ctx, b) {
    const v = viewPos(b), P = CFG.VIEW.worldPx, fl = b.flash > 0 || UltFx.white(b), act = this.act(b), w = BossDaze.sway(b); pxShadow(ctx, v.x, v.y, 46, 20, 0.35);
    ctx.save(); ctx.translate(v.x, v.y); blitLean(ctx, priestSprite(clamp(b.phase || 1, 1, 3), fl, act), act === 'fall' ? 0 : w[0] * 0.5, act === 'fall' ? 0 : w[1] * 0.5); ctx.restore(); GapFx.head.set(b.id, [v.x, v.y - (act === 'fall' ? 40 : 124) / P]); if (b.phase > 2 && act !== 'fall') HardFx.rage(b, v, 1);
  },
  tele(ctx, b) {
    if (b.stun > 0) return; TombView.signs(ctx, WARN.boss(b), b.id, false);
    if (darkOn(b)) this.dark(ctx, b, `rgba(200,30,60,${(0.16 + 0.24 * (1 - darkLeft(b) / BOSSES.priest.moves.dark.wait)).toFixed(3)})`);
  },
  // 打出來的那一下、黑火
  over(ctx) {
    const V = BOSSES.priest.moves.cross; for (const f of this.fires) { if (f.all) { if (isPriest(W.boss)) this.dark(ctx, W.boss, `rgba(20,8,24,${(0.7 * (1 - f.t / 0.3)).toFixed(3)})`); continue; }
      for (let i = 0; i < 4; i++) { ctx.save(); ctx.translate(f.x, f.y); ctx.rotate((i + f.n / 2) * Math.PI / 2); ctx.fillStyle = `rgba(16,10,20,${(0.9 * (1 - f.t / 0.3)).toFixed(3)})`; ctx.fillRect(0, -V.wide / 2, f.L[i], V.wide); ctx.restore(); } }
  },
  shot(ctx, e) { ctx.fillStyle = '#100c16'; ctx.strokeStyle = '#ff6a78'; ctx.lineWidth = 2 / CFG.VIEW.worldPx; ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, 7); ctx.fill(); ctx.stroke(); },
};
