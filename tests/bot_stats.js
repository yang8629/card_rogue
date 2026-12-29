// 電腦玩家打得怎樣（smoke.js 每個角色印一行，分一般房（含精英）／王房）：揮空、打得到的時間、右鍵、衝刺、倒地、貢獻
//   包一層遊戲的函式來量，不改遊戲程式
'use strict';
const KINDS = { room: '一般房', boss: '王房' };
const REC = {};   // REC[角色][room|boss]
const cell = () => ({ t: 0, down: 0, reach: 0, sw: { norm: [0, 0], mode: [0, 0], chase: [0, 0] }, hits: 0, rmb: 0, wait: 0, rmbDmg: 0, dash: 0, dashHurt: 0, dmg: 0, give: 0, recv: 0, hurt: 0, sp: 0, spHeld: 0, sc: 0, scUse: 0 });

function attach(G) {
  const { W } = G, g = G.vm('globalThis'), fns = {};
  for (const k of ['moveDef', 'peekCards', 'deckOf']) fns[k] = G.vm(k);
  const kind = () => (W.boss ? 'boss' : 'room');
  const rec = p => { const R = REC[p.char] = REC[p.char] || { room: cell(), boss: cell() }; return R[kind()]; };
  const bySlot = s => W.players.find(p => p.slot === s);
  const wrap = (name, mk) => { const o = G.vm(name); g.__w = mk(o); if (g.__w.length < o.length && !/\.\.\.rest/.test(String(g.__w))) throw new Error(`bot_stats：${name} 少傳參數（原本 ${o.length} 個）`); G.vm(`${name} = __w`); };
  const inFight = p => p.room === W.room && G.allEnemies().length > 0;

  // 揮空：主刀才算（後面那幾段、搭箭不算）。mode＝蓄力（一起蓄的整組都算）、突進；chase＝追身（衝刺自動出的，按不了）
  const swing = (p, key, def, n) => {
    if (!inFight(p)) return;
    const R = rec(p), s = R.sw[key[0] === 'c' && chase.has(p.slot) ? 'chase' : def.mode === 'hold' || def.mode === 'lunge' || /~/.test(key) ? 'mode' : 'norm'];
    // 黃的一組同一下出：整組算一刀（第一張打死了，後面那張沒東西打不算揮空）
    const g = p.__grp, same = g && g.act === p.act && p.act && g.t === W.t && g.s === s && def.shape !== 'lob';
    if (!same) { p.__grp = { act: p.act, t: W.t, s, n }; s[0]++; if (!n) s[1]++; R.hits += n; }
    else { if (!g.n && n) s[1]--; R.hits += Math.max(0, n - g.n); g.n = Math.max(g.n, n); }
    if (G.hasFx(def, 'swing') || G.hasFx(def, 'smash')) { R.sp++; if (p.recast && p.recast.scoop && !p.recast.boss || def.swung || heldAt.get(p) === W.t) { R.spHeld++; if (p.__sc) { p.__sc = 0; R.scUse++; } } }
  };
  const chase = new Set(), heldAt = new WeakMap();
  wrap('chaseCard', o => function (p) { const r = o(p); if (r) p.__chase = p.act; return r; });
  wrap('cardHit', o => function (p, key, def, a, local, cb, more, ...rest) {   // 後面的參數一定要照傳（漏了「打在哪」，收尾、裂地都變成打在自己腳邊）
    if (p.recast && p.recast.scoop && !p.recast.boss) heldAt.set(p, W.t);   // 砸地打完就把怪放掉了：先記打之前有沒有鏟著
    const ids = o(p, key, def, a, local, cb, more, ...rest);
    if (def.fin === 'Y') p.__finY = W.t;   // 黃收尾什麼時候放的（smoke.js 印之後 1 秒內打空幾成）
    if (local && def.shape !== 'lob' && !G.hasFx(def, 'nock')) { if (p.act && p.act === p.__chase) chase.add(p.slot); else chase.delete(p.slot); swing(p, key, def, ids.length); if (W.__onSwing && inFight(p)) W.__onSwing(p, ids.map(i => G.allEnemies().find(e => e.id === i) || W.enemies.find(e => e.id === i)).filter(Boolean), def); }
    return ids;
  });
  // 丟的：落地那一刻圈裡有沒有怪
  wrap('updateLobs', o => function (dt) {
    for (const L of W.lobs) { if (L.t + dt < L.dur + (L.fz || 0)) continue; const p = bySlot(L.slot), d = p && fns.moveDef(p, L.key); if (!d) continue; chase.delete(p.slot); const hs = G.allEnemies().filter(e => Math.hypot(e.x - L.x1, e.y - L.y1) < d.r + e.r); swing(p, L.key, d, hs.length); if (W.__onSwing && inFight(p)) W.__onSwing(p, hs, d); }
    return o(dt);
  });
  // 右鍵的傷害：這幾種動作裡面打出去的，加上被撞去撞牆（只有右鍵會）
  const dealt = (slot, f) => { const st = W.stats[slot], d0 = st ? st.dmg : 0, r = f(), p = bySlot(slot); if (p && st) rec(p).rmbDmg += st.dmg - d0; return r; };
  const AA = G.vm('ACT_APPLY');
  let inR = 0;
  for (const k of ['hit', 'detonate', 'quake', 'scoop', 'fling']) { const o = AA[k]; AA[k] = (p, m) => { if (k === 'hit' && !/^rmb/.test(m.key)) return o(p, m); inR++; try { return dealt(p.slot, () => o(p, m)); } finally { inR--; } }; }
  wrap('slamHit', o => function (e, dmg, stun, by, free, ult, from) { return inR ? o(e, dmg, stun, by, free, ult, from) : dealt(by, () => o(e, dmg, stun, by, free, ult, from)); });
  // 靠隊友多打的：別人的 assist 在我打的時候漲了多少（毒跳的另外算）
  let deep = 0;
  wrap('hitEnemy', o => function (e, base, slot, mods) {
    if (deep || !slot || W.players.length < 2) return o(e, base, slot, mods);
    const sum = () => W.players.reduce((s, q) => s + (q.slot === slot ? 0 : W.stats[q.slot].assist), 0), a0 = sum(); deep++;
    try { return o(e, base, slot, mods); } finally { deep--; const p = bySlot(slot); if (p) rec(p).recv += sum() - a0; }
  });
  wrap('updateStatuses', o => function (dt) {
    for (const e of G.allEnemies()) if (e.poison > 0 && e.poisonT + dt >= G.CFG.STATUS.poison.every && e.vuln - dt > 0 && e.vulnBy && e.vulnBy !== e.poisonBy) { const p = bySlot(e.poisonBy); if (p) rec(p).recv += e.poison * (G.CFG.STATUS.vuln.mul - 1); }
    return o(dt);
  });
  wrap('hurtPlayer', o => function (p, dmg, src, by, dot) { const r = o(p, dmg, src, by, dot); if (r && p) { const R = rec(p); R.hurt++; if (W.t - (p.__dashT == null ? -9 : p.__dashT) < 0.6) { R.dashHurt++; p.__dashT = -9; } } return r; });
  // 右鍵：冷卻好了到按下去等了多久（打架中才算）；再按一次的（衝回去、連滾、拋）不算
  wrap('startRmb', o => function (p, mx, my) { const again = !!p.recast, cd0 = p.cd; o(p, mx, my); if (!again && p.cd > cd0 && inFight(p)) { const R = rec(p); R.rmb++; R.wait += p.__rdy || 0; p.__rdy = 0;
    const held = p.recast && p.recast.scoop && G.allEnemies().find(e => e.id === p.recast.scoop);
    if (held && held.held && !held.held.pin) { p.__sc = fns.deckOf(p.slot).some(c => c.id === 'swing' || c.id === 'smash') ? 1 : 0; R.sc += p.__sc; } } });

  // 每一步：時間、倒地、有沒有怪在下一刀打得到的距離、衝刺
  const reachOf = p => { const q = fns.peekCards(p, 1)[0], d = q && q.key && fns.moveDef(p, q.key); return !d ? 80 : G.hasFx(d, 'nock') ? 330 : (d.reach || 0) + d.range + (d.step || 0); };
  const last = {};
  return dt => {
    for (const p of W.players) {
      const st = W.stats[p.slot], L = last[p.slot] = last[p.slot] || { dmg: 0, give: 0, dashT: 0, pile: null, reach: 80 }, R = rec(p);
      R.dmg += st.dmg - L.dmg; R.give += st.assist - L.give; L.dmg = st.dmg; L.give = st.assist;
      if (p.gone || W.room == null || p.room !== W.room) { p.__rdy = 0; L.dashT = p.dashT; continue; }
      const es = G.allEnemies();
      if (p.dashT > L.dashT + 0.05 && es.length) { R.dash++; p.__dashT = W.t; } L.dashT = p.dashT;
      if (!es.length) continue;
      R.t += dt;
      if (p.down) { R.down += dt; continue; }
      if (L.pile !== (p.pile && p.pile[0]) || !L.pile) { L.reach = reachOf(p); L.pile = p.pile && p.pile[0]; }
      if (es.some(e => G.dist(e, p) - e.r <= L.reach)) R.reach += dt;
      if (p.cd <= 0) p.__rdy = (p.__rdy || 0) + dt; else p.__rdy = 0;
    }
  };
}
function print(N, G0) {
  const pc = (a, b) => (b > 0 ? Math.round(100 * a / b) + '%' : '－');
  for (const [ch, K] of Object.entries(REC)) for (const k of Object.keys(KINDS)) {
    const R = K[k]; if (!R.t) continue;
    const s = R.sw, all = s.norm[0] + s.mode[0] + s.chase[0];
    console.log(`電腦（${G0.CHARS[ch].name}・${KINDS[k]}）：揮空 ${pc(s.norm[1], s.norm[0])}（${s.norm[0]} 刀）${s.mode[0] ? `、蓄力突進 ${pc(s.mode[1], s.mode[0])}（${s.mode[0]}）` : ''}${s.chase[0] ? `、追身 ${pc(s.chase[1], s.chase[0])}（${s.chase[0]}）` : ''}；每刀打中 ${(R.hits / Math.max(1, all)).toFixed(2)} 隻；打得到的時間 ${pc(R.reach, R.t - R.down)}`
      + `；右鍵每局 ${(R.rmb / N).toFixed(1)} 次、好了平均 ${R.rmb ? (R.wait / R.rmb).toFixed(1) : '－'} 秒才按、佔傷害 ${pc(R.rmbDmg, R.dmg)}；衝刺每局 ${(R.dash / N).toFixed(1)} 次、衝完 0.6 秒內還被打 ${pc(R.dashHurt, R.dash)}；每局被打 ${(R.hurt / N).toFixed(1)} 下`
      + `；倒地 ${pc(R.down, R.t)}；貢獻每局 ${((R.dmg - R.recv + R.give) / N).toFixed(0)}（自己 ${(R.dmg / N).toFixed(0)} − 靠隊友 ${(R.recv / N).toFixed(0)} ＋ 幫隊友 ${(R.give / N).toFixed(0)}）`
      + (R.sp ? `；掄擊砸地鏟著怪打的 ${pc(R.spHeld, R.sp)}（${R.sp} 次）、鏟起小怪（沒被鏟死）後有用到它們 ${pc(R.scUse, R.sc)}（鏟 ${R.sc} 次）` : ''));
  }
}
// 每局被打幾下（一般房＋王房）
const hurtOf = (ch, N) => Object.values(REC[ch] || {}).reduce((s, R) => s + R.hurt, 0) / N;
module.exports = { attach, print, hurtOf };
