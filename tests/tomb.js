// 第 3 層「王陵」的怪和墓王（tomb_foes.js、king.js）：node tomb.js
'use strict';
const { loadGame, pickFirst } = require('./load');
const NET = require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'net.js'), 'utf8');
const DT = 1 / 60; let bad = 0;
const ok = (n, v, info) => { console.log(`${v ? '✓' : '✗'} ${n}${info != null ? '　' + info : ''}`); if (!v) bad++; };
const J = JSON.stringify, near = (a, b, d) => Math.abs(a - b) <= d;

// 第 3 層一間空房（kind）：不出怪、人打不死；C＝房間中間空地，run 跑幾秒（人站著不動）
function lab(kind = 'fight', team = ['blade']) {
  const G = loadGame(), { W, Run } = G; G.vm('var Fx = { add() {} }, addEventListener = () => {};'); G.vm(NET); G.worldStart(team.map((c, i) => ({ slot: i + 1, name: c, char: c }))); pickFirst(G);
  G.startFloor(2); const r = Run.rooms.find(x => x.kind === kind); r.shape = 'arena'; r.fx = r.fy = 0; G.vm('terrainReset')(); r.broke = Array.from({ length: 40 }, (_, i) => i);
  for (const p of W.players) G.enterRoom(p, r.id, null);
  if (kind === 'boss') for (let i = 0; i < 100; i++) G.worldUpdate(DT);
  else { r.step = G.ROOM_FLOW[r.kind].indexOf('intro'); W.stepOn = true; W.stepT = -1e9; W.enemies = []; W.pending = []; }
  const C = G.vm('roomMid')(r), S = { G, W, Run, r, C, p: W.players[0], fx: [] };
  W.onFx = e => S.fx.push(e);
  S.heal = () => { for (const p of W.players) Object.assign(p, { hp: p.maxhp, inv: 0, dInv: 0 }); };
  S.put = (o, x, y) => Object.assign(o, { x: C.x + x, y: C.y + y });
  S.add = (t, x, y, o) => Object.assign(G.vm('spawnEnemy')(t, C.x + x, C.y + y), { spawnT: 0, cd: 0, pack: 'honor', g: 1 }, o);
  S.run = (sec, f) => { for (let i = 0; i < Math.round(sec * 60); i++) { G.worldUpdate(DT); if (f && f(i) === false) return i / 60; } return sec; };
  S.until = (f, max = 8) => { let t = 0; while (t < max && !f()) { G.worldUpdate(DT); t += DT; } return t; };
  S.lost = p => Math.round(p.maxhp - p.hp);
  S.dmg = (v, by) => v * G.vm('hurtMulOf')(by);
  return S;
}

// ---------- 拖鏈屍 ----------
{
  const S = lab(), { W, G, p } = S, T = G.ENEMIES.chained; S.put(p, 0, 0); p.inv = 999;
  const a = S.add('chained', -300, -40), b = S.add('chained', -300, 40); S.run(0.1);
  ok('拖鏈屍：兩隻自動一對', a.mate === b.id && b.mate === a.id && !a.mad && !b.mad);
  const t = S.until(() => a.st === 'wind'), L = G.dist(a, b); ok('拖鏈屍：站到人的同一側、鏈子張開橫在中間才變紅', t < 6 && b.st === 'wind' && L > T.side && a.x < p.x && b.x < p.x, `${t.toFixed(1)} 秒 鏈長 ${Math.round(L)}`);
  const w = S.until(() => a.st === 'act'), x0 = a.x, y0 = a.y; p.inv = 0; const hp0 = p.hp; S.run(T.dragT + 0.05); const got = hp0 - p.hp;
  ok('拖鏈屍：預兆 0.7 秒、拖 160；站著不動被打一次 14', near(w, 0.7, 0.05) && near(Math.hypot(a.x - x0, a.y - y0), 160, 12) && near(got, S.dmg(14, 'chained') , 0.6), J([+w.toFixed(2), Math.round(Math.hypot(a.x - x0, a.y - y0)), got]));
  // 往鏈子的兩頭外面走、或衝刺穿過去：沒事
  for (const way of ['走', '衝']) {
    const Q = lab(), q = Q.p; Q.put(q, 0, 0); q.inv = 999; const m = Q.add('chained', -300, -40), n = Q.add('chained', -300, 40); Q.until(() => m.st === 'wind'); q.inv = 0; const h = q.hp, d = Math.atan2(n.y - m.y, n.x - m.x);
    const f0 = (q.x - m.x) * Math.cos(d) + (q.y - m.y) * Math.sin(d) > Q.G.dist(m, n) / 2 ? 1 : -1;
    Q.run(1.2, i => { if (way === '走') { q.x += Math.cos(d) * f0 * 205 * DT; q.y += Math.sin(d) * f0 * 205 * DT; } else if (m.st === 'act' && !q.__d) { q.__d = 1; q.dInv = 0.3; const c = Math.cos(m.a), s = Math.sin(m.a); q.x -= c * 150; q.y -= s * 150; } });
    ok(`拖鏈屍：躲得掉（${way === '走' ? '往鏈子兩頭走' : '衝刺穿過去'}）`, q.hp === h, `${h - q.hp}`);
  }
  b.hp = 0; G.vm('checkDeath')(b); S.run(0.1); ok('拖鏈屍：死一隻，剩的發狂', a.mad === 1 && !a.mate);
  S.put(a, -300, 0); S.put(p, 300, 0); p.inv = 999; const x1 = a.x; S.run(1); ok('拖鏈屍：發狂的速度 160', near(a.x - x1, 160, 8), Math.round(a.x - x1));
  { const Q = lab(); Q.p.inv = 999; const c = Q.add('chained', -300, 0); Q.run(0.1); ok('拖鏈屍：多出來的那隻直接發狂', c.mad === 1); }
  { const Q = lab(); Q.p.inv = 999; Q.W.pending = [{ type: 'chained' }]; const c = Q.add('chained', -300, 0); Q.run(0.1); ok('拖鏈屍：另一隻還沒出來就等牠', !c.mad); }
  { const Q = lab(); Q.put(Q.p, 0, 0); Q.p.inv = 999; const m = Q.add('chained', -300, -40), n = Q.add('chained', -300, 40); Q.until(() => m.st === 'wind'); Q.G.vm('stagger')(n, 1, 1); Q.run(0.1); ok('拖鏈屍：打暈一隻，這次就拖不成', m.st === 'move' && n.st === 'move'); }
}
// ---------- 提燈人 ----------
{
  const mk = more => { const S = lab(); S.put(S.p, 300, 0); S.p.inv = 999; S.l = S.add('lamp', -200, 0); S.e = S.add('shield', -200, 160, Object.assign({ armor: 20 }, more)); S.kill = (e = S.e) => { e.hp = 0; S.G.vm('checkDeath')(e); }; return S; };
  { const S = mk(), { W } = S; S.kill(); ok('提燈人：旁邊的怪死了留一團魂火', W.souls.length === 1 && W.souls[0].type === 'shield');
    const o1 = () => W.enemies.find(e => e.type === 'shield' && !e.dead), t = S.until(o1), o = o1();
    ok('提燈人：唸 2 秒站起來，血一半、沒甲、沒經驗', near(t, 2, 0.1) && o && near(o.hp, o.maxhp / 2, 1) && !o.armor && !o.xp && !W.souls.length, t.toFixed(2)); S.kill(o); ok('提燈人：救過的不能再救', !W.souls.length); }
  { const S = mk(); S.l.x += 700; S.kill(); ok('提燈人：離 400 以上的不留', !S.W.souls.length); }
  { const S = mk(), l2 = S.add('lamp', -260, 60); S.kill(l2); const m = S.add('bones', -200, 100, { from: 999 }); S.kill(m); ok('提燈人：救不了提燈人、精英生的也不留', !S.W.souls.length); }
  { const S = mk(); S.kill(); S.run(0.5); S.G.vm('stagger')(S.l, 1, 1); S.run(0.1); const st = S.l.st; S.kill(S.l); S.run(0.05); ok('提燈人：打暈會斷；打死魂火全滅', st === 'move' && !S.W.souls.length); }
  { const S = mk(), { W } = S; S.kill(); S.run(0.4); Object.assign(S.p, { x: W.souls[0].x, y: W.souls[0].y }); S.run(0.5); const a = W.souls.length; S.run(0.2); ok('魂火：站上去 0.6 秒踩熄', a === 1 && !W.souls.length && S.fx.some(e => e.k === 'soulout')); }
  { const S = mk(); S.kill(); S.l.cd = 99; S.run(4.8); const a = S.W.souls.length; S.run(0.4); ok('魂火：沒人唸 5 秒就滅', a === 1 && !S.W.souls.length); }
}
// ---------- 擲矛俑 ----------
{
  const mk = () => { const S = lab(); S.put(S.p, 200, 0); S.p.inv = 999; S.e = S.add('spear', -60, 0); return S; };
  { const S = mk(), { W, e, p, G } = S, w0 = S.until(() => e.st === 'wind'), w = S.until(() => e.st === 'throw'); p.inv = 0; const h = p.hp; S.until(() => e.st === 'empty'); const pk = W.enemies.find(x => x.type === 'pike');
    ok('擲矛俑：瞄 0.7 秒丟出去 13、插在 420 的地方', near(w, 0.7, 0.05) && near(h - p.hp, S.dmg(13, 'spear'), 0.6) && pk && near(Math.hypot(pk.x - e.x, pk.y - e.y), 420, 15), J([+w.toFixed(2), h - p.hp, pk && Math.round(Math.hypot(pk.x - e.x, pk.y - e.y))]));
    p.inv = 999; S.run(0.5); const no = G.vm('warnOf')(e).length; S.run(0.2); const L = G.vm('warnOf')(e); const t = 0.7 + S.until(() => e.st === 'back'); ok('擲矛俑：1.2 秒後飛回來，前 0.6 秒有紅線', !no && L.length === 1 && near(t, 1.2, 0.06) && !W.enemies.some(x => x.type === 'pike'), t.toFixed(2));
    S.until(() => e.st === 'move'); ok('擲矛俑：矛回到手上', e.st === 'move' && !e.pk); }
  { const S = mk(), { W, e, G } = S; S.until(() => e.st === 'empty'); const pk = W.enemies.find(x => x.type === 'pike'); G.vm('hitEnemy')(pk, 3, 1, { stun: 1, kb: 900, from: S.p }); S.run(0.05); ok('擲矛俑：矛被打一下就斷，牠暈 1.5 秒', !W.enemies.includes(pk) && near(e.stun, 1.5, 0.06) && S.fx.some(x => x.k === 'crush' && x.what === 'pike'), e.stun);
    const t = S.until(() => e.st === 'wind'); ok('擲矛俑：斷了 3 秒後才有新的矛', near(t, 3, 0.15), t.toFixed(2)); }
  { const S = mk(), { W, e } = S; S.until(() => e.st === 'empty'); e.hp = 0; S.G.vm('checkDeath')(e); S.run(0.05); ok('擲矛俑：死了矛一起不見', !W.enemies.length); }
}
// ---------- 快照：隊友那邊看到的預兆跟房主一樣 ----------
const sameOnMate = (S, e) => { const G = S.G, a = G.vm('packEnemy')(e), b = G.vm('unpackEnemy')(J(a) && JSON.parse(J(a))); const w = G.vm('warnOf'), r = L => L.map(s => [s.k, ...['x', 'y', 'a', 'r', 'len', 'half', 'left'].map(k => s[k] == null ? 0 : Math.round(s[k] * 10) / 10)]); return [r(w(e)), r(w(b))]; };
const alike = (a, b) => a.length === b.length && a.every((s, i) => s.every((v, k) => (k ? near(v, b[i][k], 1.6) : v === b[i][k])));
{ const S = lab(), { G, p, W } = S, V = [], see = e => { const [a, b] = sameOnMate(S, e); V.push(a.length === 1 && alike(a, b)); };
  S.put(p, 0, 0); p.inv = 999; const a = S.add('chained', -300, -40), b = S.add('chained', -300, 40); S.until(() => a.st === 'wind'); see(a); S.until(() => a.st === 'act'); S.run(0.1); see(a);
  W.enemies = []; const e = S.add('spear', -60, 0); for (const st of ['wind', 'throw']) { S.until(() => e.st === st); S.run(0.05); see(e); } S.until(() => e.st === 'empty'); S.run(0.8); see(e); S.until(() => e.st === 'back'); S.run(0.05); see(e);
  ok('快照：隊友算出來的預兆跟房主一樣', V.length === 6 && V.every(Boolean), J(V)); }
{
  // 60 秒混戰：三組都打，不會當掉；最後一個人倒下也不會
  const errs = []; for (const team of [['blade'], ['blade', 'gunner', 'great', 'digger']]) for (const pk of ['honor', 'drag', 'wake']) { const S = lab('fight', team), { G, W } = S; try { for (const p of W.players) p.inv = 999; S.r.packs = [pk, pk]; W.pending = G.vm('roomQueue')(S.r); S.run(40, i => { if (i % 24 === 0) G.vm('spawnQueued')(); if (i % 90 === 0 && W.enemies.length > 2) { const e = W.enemies[i / 90 % W.enemies.length | 0]; e.hp = 0; G.vm('checkDeath')(e); } }); for (const p of W.players) Object.assign(p, { inv: 0, hp: 1 }); S.run(20); } catch (x) { errs.push(pk + ' ' + x.message + ' ' + x.stack.split('\n')[1]); } }
  ok('三組混戰 60 秒、最後全倒：不會當掉', !errs.length, errs.join('；'));
}
// ---------- 斷頭將軍 ----------
{
  const mk = (st, more, team, px = 200) => { const S = lab('elite', team); S.W.players.forEach((p, i) => { S.put(p, px, i * 90); p.inv = 999; }); S.e = S.add('general', 0, 0, Object.assign({ nx: 99, tc: 99, cd: 99, a: 0 }, st ? { st, t: 0 } : {}, more)); return S; };
  { const S = mk('cut', { n: 0 }, ['blade'], 100), { e, p, G } = S, T = G.ENEMIES.general, at = [], got = []; let t = 0; for (let i = 0; i < 180 && e.st === 'cut'; i++) { const n = e.n; Object.assign(p, { inv: 0, hp: p.maxhp }); G.worldUpdate(DT); t += DT; if (e.n !== n || e.st !== 'cut') { at.push(+t.toFixed(2)); got.push(+(p.maxhp - p.hp).toFixed(1)); t = 0; } }
    ok('將軍・三連斬：預兆 0.6／0.45／0.8、12／12／18，砍完喘 1.2 秒', at.length === 3 && [0.6, 0.45, 0.8].every((v, i) => near(at[i], v, 0.04)) && [12, 12, 18].every((v, i) => near(got[i], S.dmg(v, 'general'), 0.2)) && e.st === 'pant', J([at, got])); const x = S.until(() => e.st === 'move'); ok('將軍・喘 1.2 秒', near(x, 1.2, 0.05)); }
  { const S = mk(null, { nx: 0, tc: 0, last: 'thrust' }, ['blade', 'gunner'], 180), { W, e, G } = S; W.players[1].x += 160; S.until(() => e.st === 'toss'); const c = W.tele[0], far = W.players[1]; ok('將軍・擲頭：丟到最遠的人腳下（0.7 秒、半徑 55）', c && c.dur === 0.7 && c.r === 55 && near(c.x, far.x, 40), c && Math.round(c.x - far.x));
    S.until(() => W.enemies.some(o => o.type === 'skull')); const h = W.enemies.find(o => o.type === 'skull'); let gz = 0, was = ''; const t = S.until(() => { if (h.st === 'gaze' && was !== 'gaze') gz++; was = h.st; return h.dead || !W.enemies.includes(h); }, 9);
    ok('將軍的頭：留 5 秒、瞪兩次，之後回到手上', near(t, 5, 0.1) && gz === 2 && !e.head && !(e.stun > 0), J([+t.toFixed(2), gz])); }
  { const S = mk('blind', {}, ['blade'], 60), { W, e, G, p } = S; const h = G.vm('spawnMinion')('skull', S.C.x + 300, S.C.y, e); Object.assign(h, { hp: 40, maxhp: 40, spawnT: 0 }); Object.assign(e, { head: h.id, cd: 0 }); const w = S.until(() => e.st === 'flail'); p.inv = 0; S.until(() => e.st === 'blind'); ok('將軍・沒有頭：只會亂揮（14）', w < 0.2 && near(S.lost(p), S.dmg(14, 'general'), 0.6), S.lost(p)); p.inv = 999;
    const x0 = h.x; G.vm('hitEnemy')(h, 10, 1, { kb: 900, stun: 2, from: p }); S.run(0.2); ok('將軍的頭：推不動、暈不了', h.x === x0 && !(h.stun > 0)); G.vm('hitEnemy')(h, 99, 1, {}); S.run(0.05); ok('將軍的頭被打破：身體暈 2 秒', near(e.stun, 2, 0.06) && !e.head, e.stun); }
  { const S = mk('thrust', { tgt: 1 }, ['blade'], 300), { e, p, G } = S, x0 = e.x; p.inv = 0; const w = S.until(() => e.st === 'lunge'); S.until(() => e.st === 'pant'); ok('將軍・突刺：0.7 秒、18，自己衝過去', near(w, 0.7, 0.04) && near(S.lost(p), S.dmg(18, 'general'), 0.6) && near(e.x - x0, 380, 20), J([+w.toFixed(2), S.lost(p), Math.round(e.x - x0)])); }
  { const S = mk(null, { nx: 0, tc: 0 }), { e, W } = S; e.hp = e.maxhp * 0.4; e.armor = 0; let roar = 0, toss = 0, gaze = 0, was = null; S.run(26, () => { e.hp = e.maxhp * 0.4; if (e.st === 'roar') roar += DT; if (e.st === 'toss') toss++; if (e.gt != null && was == null) gaze++; was = e.gt; }); ok('將軍換兇：吼 0.8 秒、不再丟頭，飄著的頭每 6 秒瞪一次', near(roar, 0.8, 0.05) && !toss && gaze >= 4 && gaze <= 5, J([+roar.toFixed(2), toss, gaze]));
    e.gt = 0.3; e.ga = 0.5; const [a, b] = sameOnMate(S, e); ok('快照：飄著的頭瞪的線，隊友看得到', a.length > 0 && alike(a, b), J([a, b])); }
}
// ---------- 活棺 ----------
{
  const mk = (st, more, team, px = 200) => { const S = lab('elite', team); S.W.players.forEach((p, i) => { S.put(p, px, i * 90); p.inv = 999; }); S.e = S.add('casket', 0, 0, Object.assign({ nx: 99, a: 0 }, st ? { st, t: 0, tgt: 1, pl: 0 } : {}, more)); return S; };
  // 玩家自己電腦算走路（stepPlayer）
  const walk = (S, sec, mx) => S.run(sec, () => { for (const p of S.W.players) S.G.stepPlayer(p, { mx, my: 0, aim: 0, ax: p.x + 1, ay: p.y }, DT); });
  { const S = mk('open', {}, ['blade'], 250), { e, p } = S; S.run(0.6); p.inv = 0; const x0 = p.x; walk(S, 1.0, 0); const v = x0 - p.x; ok('活棺・吸人：站著每秒被拉約 130', near(v, 120, 25), Math.round(v)); walk(S, 0.6, 0); ok('活棺・咬：站著不走被咬 20', near(S.lost(p), S.dmg(20, 'casket'), 0.6), S.lost(p)); }
  { const S = mk('open', {}, ['great'], 100), { e, p } = S; p.inv = 0; walk(S, 2.2, 1); ok('活棺・吸人：一直往外走就走得掉', S.lost(p) === 0 && S.G.dist(p, e) > 135, Math.round(S.G.dist(p, e))); }
  { const S = mk('up', {}, ['blade'], 250), { e, p } = S; S.run(0.8); const on = S.G.dist(e, p); S.put(p, 250, 300); S.run(0.55); ok('活棺・壓人：影子跟著人 0.8 秒、停 0.6 秒', on < 20 && e.st === 'hang' && S.G.dist(e, p) > 250, J([Math.round(on), e.st])); Object.assign(p, { x: e.x + 40, y: e.y, inv: 0 }); S.run(0.1); ok('活棺・壓人：砸下 18，喘', near(S.lost(p), S.dmg(18, 'casket'), 0.6) && e.st === 'pant', S.lost(p)); }
  { const S = mk('up', { rage: 1 }); S.until(() => S.e.st === 'open' || S.e.st === 'pant'); ok('活棺換兇：壓下來馬上吸人', S.e.st === 'open'); }
  { const S = mk('aim', {}, ['blade'], 260), { e, p } = S, x0 = e.x; const w = S.until(() => e.st === 'roll'); p.inv = 0; S.until(() => e.st === 'pant'); ok('活棺・橫滾：0.8 秒、滾 420、16', near(w, 0.8, 0.04) && near(e.x - x0, 420, 15) && near(S.lost(p), S.dmg(16, 'casket'), 0.6), J([+w.toFixed(2), Math.round(e.x - x0), S.lost(p)])); }
  { const S = mk('pour'), { W, e } = S; S.run(0.7); const n = () => W.enemies.filter(m => m.type === 'bones').length, a = n(); Object.assign(e, { st: 'pour', t: 0 }); S.run(0.7); ok('活棺・倒骷髏兵：2 隻，最多 3 隻', a === 2 && n() === 3, J([a, n()])); }
}
// ---------- 兩隻精英：一直打 120 秒不連續同一招；最後一個人在挑招那步倒下不會當掉 ----------
for (const type of ['general', 'casket']) {
  const OPEN = { general: ['cut', 'toss', 'thrust'], casket: ['open', 'up', 'aim', 'pour'] }[type], S = lab('elite', ['blade', 'gunner']), { W, G } = S, e = S.add(type, 0, 0), L = []; let was = 'move', last = null, same = 0;
  S.run(120, i => { W.players.forEach((p, k) => { const a = i / 90 + k * 2, r = k ? 300 : 90; Object.assign(p, { x: e.x + Math.cos(a) * r, y: e.y + Math.sin(a) * r }); p.inv = 999; }); if (e.st !== was && (was === 'move' || was === 'pant') && OPEN.includes(e.st)) { L.push(e.st); if (last === e.st) same++; last = e.st; } was = e.st; if (i % 60 === 0) for (const m of W.enemies) if (m.type === 'bones') { m.hp = 0; G.vm('checkDeath')(m); } });
  ok(`${G.ENEMIES[type].name}：120 秒每招都出過、不連續同一招`, OPEN.every(k => L.includes(k)) && !same && L.length > 10, J([L.length, same, OPEN.map(k => L.filter(x => x === k).length)]));
  const errs = []; for (const st of [...OPEN, 'move', 'pant', 'suck', 'hang', 'roll', 'blind', 'flail', 'lunge']) { const Q = lab('elite'), q = Q.add(type, 0, 0, { nx: 0, tc: 0, st, t: 0, tgt: 1, n: 0, pl: 0, hit: {}, tx: Q.C.x, ty: Q.C.y, rage: 1 }); if (!Q.G.vm('ENEMY_AI')[type]) break; try { Q.put(Q.p, 30, 0); Object.assign(Q.p, { hp: 1, inv: 0 }); Q.run(3); } catch (x) { errs.push(st + ' ' + x.message); } }
  ok(`${G.ENEMIES[type].name}：最後一個人倒下不會當掉`, !errs.length, errs.join('；'));
}
// ---------- 墓王 ----------
{
  const mk = (team = ['blade'], phase = 1) => { const S = lab('boss', team), { W, G } = S, b = S.b = W.boss; S.put(b, 0, 0); b.phase = phase; b.hp = b.maxhp * [1, 0.45, 0.25][phase - 1]; b.cd = 99; S.K = G.BOSSES.king.moves; W.players.forEach((p, i) => { S.put(p, 160, i * 60); p.inv = 999; });
    S.go = (id, o) => { b.m = Object.assign({ id }, S.K[id].start(b, S.p), o); }; return S; };
  { const S = mk(); ok('第 3 層的王是墓王，血照表', S.b.kind === 'king' && S.b.maxhp === 6800 * 2, S.b.maxhp); }
  { const S = mk(), { b, p, G } = S, at = [], got = []; S.go('slash'); let t = 0; for (let i = 0; i < 200 && b.m && b.m.st === 'wind'; i++) { const n = b.m.n; Object.assign(p, { inv: 0, hp: p.maxhp }); S.put(p, b.x - S.C.x + 120, 0); G.worldUpdate(DT); t += DT; if (b.m.n !== n || b.m.st !== 'wind') { at.push(+t.toFixed(2)); got.push(Math.round((p.maxhp - p.hp) / S.dmg(15, 'king'))); t = 0; } }
    ok('墓王・三段斬：0.6／0.45／0.8、1／1／2 格', [0.6, 0.45, 0.8].every((v, i) => near(at[i], v, 0.04)) && J(got) === '[1,1,2]', J([at, got])); ok('第一段沒有影子', !S.W.echo); }
  { const S = mk(['blade', 'gunner']), { b } = S, who = new Set(); S.go('slash'); S.run(1.9, () => { if (b.m && b.m.st === 'wind') who.add(b.m.tgt); }); ok('墓王・三段斬：多人每一下換一個人', who.size === 2);
    S.go('dash'); let n = 0, was = ''; S.run(4, () => { const s = b.m ? b.m.st : ''; if (s === 'dash' && was !== 'dash') n++; was = s; }); ok('墓王・直衝：一個人衝一次', n === 2, n); }
  { const S = mk(), { b, p } = S; S.put(p, 300, 0); S.go('dash'); const w = S.until(() => b.m.st === 'dash') , h0 = p.hp; S.go('dash'); S.until(() => b.m.t > 0.75); p.inv = 0; S.until(() => b.m.st === 'dash'); ok('墓王・直衝：紅線 0.8 秒、2 格', near(w, 0.8, 0.04) && near(h0 - p.hp, S.dmg(30, 'king'), 0.6), J([+w.toFixed(2), h0 - p.hp])); }
  { const S = mk(['blade', 'gunner']), { W, b } = S; S.go('graves'); ok('墓王・落碑：每人一塊（0.9 秒、半徑 60）', W.tele.length === 2 && W.tele.every(c => c.dur === 0.9 && c.r === 60)); S.run(1); const n = W.stones.length; b.m = null; S.run(7.7); const m = W.stones.length; S.run(0.5); ok('墓碑：留 8 秒', n === 2 && m === 2 && !W.stones.length, J([n, m])); }
  { const S = mk(), { W, G, b, p } = S; S.put(p, 400, 0); W.stones.push({ id: 9, slot: 0, rm: W.room, x: S.C.x + 250, y: S.C.y, r: 28, t: 0, life: 8 }); S.go('dash'); S.until(() => !b.m || b.m.st === 'rec'); ok('墓王撞到墓碑：碑碎、暈條漲 1/4、停在碑前面、喘比較久', !W.stones.length && near(b.dz / b.dzMax, 0.25, 0.01) && b.x < S.C.x + 230 && b.m.ext === 1 && S.fx.some(e => e.k === 'crush' && e.what === 'stone'), J([b.dz / b.dzMax, Math.round(b.x - S.C.x)]));
    W.stones.push({ id: 9, slot: 0, rm: W.room, x: b.x + 150, y: b.y, r: 28, t: 0, life: 8 }); b.dz = b.dzMax - 5; S.go('dash'); S.run(1.2); ok('墓王撞碑撞到暈條滿：倒下', b.stun > 0 && !b.m); }
  { const S = mk(), { W, b, p } = S; S.put(p, 350, 0); S.go('wave'); S.until(() => W.moons.length); ok('墓王・劍氣：0.8 秒後飛一道月牙', W.moons.length === 1 && W.moons[0].half === 60); p.inv = 0; const h = p.hp; S.run(1.3); ok('劍氣：打中 1 格，飛 500 就沒了', near(h - p.hp, S.dmg(15, 'king'), 0.6) && !W.moons.length, h - p.hp);
    const Q = mk(); Q.put(Q.p, 350, 0); Q.W.stones.push({ id: 9, slot: 0, rm: Q.W.room, x: Q.C.x + 250, y: Q.C.y, r: 28, t: 0, life: 8 }); Q.go('wave'); Q.p.inv = 0; const h2 = Q.p.hp; Q.run(2.2); ok('劍氣：躲在墓碑後面沒事', Q.p.hp === h2); }
  { const S = mk(['blade', 'gunner'], 2), { W, b } = S, far = W.players[1]; S.put(far, 420, 0); S.go('doom'); S.run(0.8); S.put(far, 420, 120); S.run(0.05); const f = near(b.m.ty, far.y, 3); S.run(0.2); S.put(far, 300, -200); S.run(0.1); const lock = near(b.m.ty, S.C.y + 120, 5); const t = S.until(() => b.m && b.m.st === 'rec'); ok('墓王・處刑：記號跟著最遠的人 0.9 秒、1.5 秒跳過去劈', f && lock && near(t + 1.15, 1.5, 0.06) && near(b.y, S.C.y + 120, 5), J([f, lock, +(t + 1.15).toFixed(2)])); }
  // 影子
  { const S = mk(['blade'], 2), { W, b, p, G } = S; S.put(p, 120, 0); S.go('dash'); S.until(() => b.m.st === 'dash'); const E = W.echo && W.echo.L[0], hit = S.C.x; ok('影子：王打出去就記一份，站在原地同方向', E && near(E.x, hit, 2) && E.mv === 'dash' && E.S[0].k === 'l');
    S.run(0.35); const a = G.vm('echoWarn')().length; S.run(0.1); const c = G.vm('echoWarn')().length; p.inv = 0; const h = p.hp, t = 0.45 + S.until(() => p.hp < h, 3); ok('影子：晚 1.2 秒、一樣先出紅色 0.8 秒、固定 1 格', !a && c === 1 && near(t, 1.2, 0.05) && near(h - p.hp, S.dmg(15, 'king'), 0.6), J([a, c, +t.toFixed(2), h - p.hp])); S.run(0.1); ok('影子：打完就不見', !W.echo);
    S.go('dash'); S.until(() => b.m.st === 'dash'); G.vm('bossDaze')(b, 1e9, 1, 'c'); S.run(0.05); ok('影子：王倒下就不見', !W.echo); }
  { const S = mk(['blade'], 2), { W, b } = S, n = []; for (const id of ['slash', 'graves', 'wave', 'doom']) { W.echo = null; W.moons = []; W.stones = []; S.go(id); let k = 0; const seen = new Set(); S.run(3.4, () => { b.cd = 99; if (W.echo) for (const q of W.echo.L) seen.add(q); }); n.push(seen.size); b.m = null; } ok('影子：每一招都學（三段斬三下）', J(n) === '[3,1,1,1]', J(n)); }
  { const S = mk(['blade', 'guard'], 2), { G, W, b } = S, bad2 = []; for (const id of Object.keys(S.K)) for (const wait of [0.3, 0.7, 1.3]) { S.put(b, 0, 0); W.echo = null; W.moons = []; W.tele = []; S.go(id); S.run(wait); const f = () => J([G.vm('warnOf')(W.boss).concat(G.vm('echoWarn')(), W.moons.map(G.vm('moonShape'))).map(s => [s.k, Math.round(s.left * 10), Math.round((s.a || 0) * 10), Math.round((s.r || s.len || s.half) / 5)])]), a = f(); const s = JSON.parse(J(G.vm('packSnap')([]))), keep = { boss: W.boss, moons: W.moons, echo: W.echo }; G.vm('applySnap')(s); const c = f(); Object.assign(W, keep); if (a !== c) bad2.push(id + wait + a + c); } ok('快照：墓王、影子、月牙，隊友算出來的預兆一樣', !bad2.length, bad2.join('；')); }
  { const errs = []; for (const ph of [1, 2, 3]) for (const id of ['slash', 'dash', 'graves', 'wave', 'doom']) { const S = mk(['blade'], ph); S.go(id); Object.assign(S.p, { hp: 1, inv: 0 }); S.put(S.p, 50, 0); try { S.run(4); } catch (x) { errs.push(id + ' ' + x.message); } } ok('墓王：最後一個人倒下不會當掉', !errs.length, errs.join('；')); }
  { const S = mk(['blade', 'gunner'], 3), { W, b, G } = S; b.cd = 0; const L = [], sp = []; let was = null, late = 0; S.run(200, i => { b.hp = b.maxhp * 0.25; W.players.forEach((p, k) => { const a = i / 80 + k * 2; S.put(p, Math.cos(a) * 260, Math.sin(a) * 180); p.inv = 999; }); if (b.m !== was) { if (b.m) L.push([b.m.id, b.m.linked ? 1 : 0]); was = b.m; } if (W.echo) for (const q of W.echo.L) if (q.left < -0.05) late++; }); ok('墓王第三段：200 秒每招都出過、兩招連著出', new Set(L.map(x => x[0])).size === 5 && L.every(([, l], i) => l === i % 2) && !late, J([L.length, L.slice(0, 6)])); }
  { const S = mk(); S.b.hp = 0; S.run(0.1); ok('打倒墓王才算過關', S.W.result && S.W.result.win); }
}
console.log(bad ? `沒過 ${bad} 項` : '全部通過');
process.exit(bad ? 1 : 0);
