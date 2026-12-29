// 王的力量（power.js）：node power.js
'use strict';
const { loadGame, pickFirst } = require('./load');
const fs = require('fs'), path = require('path'), src = f => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
const DT = 1 / 60; let bad = 0;
const ok = (n, v, info) => { console.log(`${v ? '✓' : '✗'} ${n}${info != null ? '　' + info : ''}`); if (!v) bad++; };
const J = JSON.stringify, near = (a, b, d) => Math.abs(a - b) <= d, ALL = ['mother', 'queen', 'worm', 'king'], none = { mx: 0, my: 0, aim: 0, ax: 0, ay: 0 };
const M = (k, lv = 1) => ({ beat: ALL, pow: k, powLv: lv });
// 王房裡，王不自己出招；metas 每個人帶的
function lab(metas, team = metas.map(() => 'blade'), boss = 'mother') {
  const G = loadGame(), { W, Run } = G; G.vm('var Fx = { add() {} }, addEventListener = () => {};'); G.vm(src('net.js')); G.worldStart(team.map((c, i) => ({ slot: i + 1, name: c, char: c, meta: metas[i] }))); pickFirst(G);
  const S = { G, W, Run, p: W.players[0], fx: [] }; W.onFx = e => S.fx.push(e);
  S.enter = () => { const r = Run.rooms.find(x => x.kind === 'boss'); r.shape = 'arena'; r.fx = r.fy = 0; G.vm('terrainReset')(); r.broke = Array.from({ length: 40 }, (_, i) => i); Run.boss = boss; for (const p of W.players) G.enterRoom(p, r.id, null); for (let i = 0; i < 100; i++) G.worldUpdate(DT); S.C = G.vm('roomMid')(r); Object.assign(W.boss, { x: S.C.x, y: S.C.y - 300, m: null, cd: 99 }); for (const p of W.players) Object.assign(p, { x: S.C.x, y: S.C.y + 200, inv: 0, dInv: 0, hp: p.maxhp }); };
  S.step = (p, inp) => G.vm('stepPlayer')(p, Object.assign({}, none, inp), DT); S.run = (sec, inp, f) => { for (let i = 0; i < Math.round(sec * 60); i++) { if (inp) S.step(S.p, inp(i)); if (W.boss && !W.boss.m) W.boss.cd = 99; G.worldUpdate(DT); if (f && f(i) === false) return i / 60; } return sec; };
  S.f = p => S.step(p, { pow: true }); S.n = k => S.fx.filter(e => e.k === k).length; S.enter(); return S;
}

// ---------- 按 F ----------
{
  const S = lab([M('mother', 2), M('king', 3)]), { W, G, Run } = S, [a, b] = W.players; S.f(b); S.f(a); ok('兩個人同時按只算一次：用先按的人帶的那隻和他的級數', J(W.pow) === J({ k: 'king', t: 8, dur: 8, by: 2 }) && W.powUsed === 1 && S.n('power') === 1, J(W.pow));
  S.run(7.9); ok('8 秒內都開著', !!W.pow); S.run(0.2); ok('時間到就沒了', W.pow === null); S.f(a); S.f(b); ok('這層用過了：誰都不能再按', !W.pow && S.n('power') === 1);
  G.vm('startFloor')(1); ok('換層才能再用', !W.powUsed); S.enter(); S.f(a); ok('第 2 層又能按一次（2 級 6 秒）', W.pow && W.pow.k === 'mother' && W.pow.dur === 6); G.vm('startFloor')(2); ok('換層時還開著的收掉', !W.pow && !W.powUsed);
}
{
  const no = (n, f, m = M('mother')) => { const S = lab([m]); f(S); S.f(S.p); ok('不能按：' + n, !S.W.pow && !S.W.powUsed); }; no('沒帶', () => {}, { beat: ALL }); no('倒地', S => { S.p.down = true; }); no('帶沒打倒過的', () => {}, { beat: ['worm'], pow: 'mother', powLv: 3 });
  no('打完的房間', S => { S.Run.rooms[S.p.room].step = 99; }); no('不在打架的房間', S => { S.G.enterRoom(S.p, 0, null); }); const S = lab([M('mother')]); S.G.vm('applyAct')(S.p, { k: 'pow' }); S.G.vm('applyAct')(S.p, { k: 'pow' }); ok('隊友報兩次也只算一次', S.n('power') === 1);
  ok('沒給級數、亂給：夾在 1～3 級', J([undefined, 99, -5].map(v => S.G.vm('cleanMeta')({ beat: ALL, pow: 'king', powLv: v }).powLv)) === '[1,3,1]' && S.G.vm('cleanMeta')({ beat: ALL, pow: 'x' }).pow === '');
}
// ---------- 四種 ----------
{
  const hit = on => { const S = lab([M('mother'), M('mother')]), q = S.W.players[1]; if (on) S.f(S.p); const h = q.hp; S.G.vm('hurtPlayer')(q, 40, S.W.boss); S.G.vm('pushPlayer')(q, q.x - 50, q.y, 400); const kx = q.kx; S.G.vm('pushPlayer')(q, q.x - 50, q.y, -300); return [h - q.hp, kx, q.kx - kx, S.n('powhit')]; }, a = hit(0), b = hit(1);
  ok('蟲母：全隊受傷少四分之一、打不退（被拉還是會動）', near(b[0], a[0] * 0.75, 0.01) && a[1] === 400 && !b[1] && b[2] === -300 && b[3] === 1 && !a[3], J([a, b]));
}
{
  const go = on => { const S = lab([M('queen')]), { W, G, C } = S; if (on) S.f(S.p); const e = Object.assign(G.vm('spawnEnemy')('mite', C.x - 600, C.y), { spawnT: 0, cd: 9 }), x0 = e.x; Object.assign(S.p, { x: C.x + 600, y: C.y, inv: 99 }); W.boss.m = Object.assign({ id: 'spit' }, G.BOSSES.mother.moves.spit.start(W.boss, S.p)); W.tele = [{ id: 1, x: 0, y: 0, r: 5, t: 0, dur: 9, dmg: 0 }, { id: 2, x: 0, y: 0, r: 5, t: 0, dur: 9, dmg: 0, mob: 1 }]; S.run(0.3); return [e.x - x0, W.boss.m ? W.boss.m.t : 0, W.tele[0].t, W.tele[1].t]; }, a = go(0), b = go(1);
  ok('蛛后：怪 ×0.8、王 ×0.9，預兆一起慢', near(b[0] / a[0], 0.8, 0.06) && near(b[1] / a[1], 0.9, 0.03) && near(b[2] / a[2], 0.9, 0.01) && near(b[3] / a[3], 0.8, 0.01), J(b.map((v, i) => +(v / a[i]).toFixed(2))));
}
{
  const S = lab([M('worm'), {}]), { W, p } = S, q = W.players[1], cd = S.G.CFG.PLAYER.dash.cd; S.step(q, { dash: true, mx: 1 }); const c0 = q.dashCd; S.f(p); S.step(q, {}); const c1 = q.dashCd; let n = 0, was = 0; S.run(4.9, i => ({ dash: true, mx: i % 120 < 60 ? 1 : -1 }), () => { if (p.dashT > 0 && !was) n++; was = p.dashT > 0; });
  ok('巨蟲：正在等的變 1.5 秒、之後 1.5 秒衝一次', near(c0, cd, 0.05) && c1 <= 1.5 && n >= 3 && n <= 4, J([c0, c1, n]));
}
{
  const go = on => { const S = lab([M('king', 3)]), { G, Run, p } = S, by = c => G.vm('CHARS').blade.pool.filter(id => G.vm('CARD_COL')[id] === c)[0]; Run.rows[1].left = ['R', 'B', 'Y'].map(c => G.makeCard(by(c))); G.vm('syncDeck')(1); p.pile = []; if (on) S.f(p); S.W.boss.hp = S.W.boss.maxhp = 1e6; p.inv = 99; let stop = 0, lap = 0; S.run(7.5, () => ({ lmb: true }), () => { if (p.lcd > 0 && p.lcdWhy === 'gap') stop++; if (p.lcd > 0 && p.lcdWhy === 'lap') lap++; }); return [p.cstat.cards, stop, lap]; }, a = go(0), b = go(1);
  ok('墓王：換色不停、打完一輪照停，同樣時間多出幾張', a[1] > 30 && !b[1] && b[2] > 30 && b[0] > a[0], J([a, b]));
  const S = lab([M('king')]), p = S.p; Object.assign(p, { lcd: 1.2, lcdMax: 1.2, lcdStop: 0.9, lcdWhy: 'cd' }); S.f(p); S.step(p, {}); ok('按下去時換色正在停的馬上不停，牌自己的冷卻照等', near(p.lcd, 0.3, 0.05), p.lcd); Object.assign(p, { lcd: 1.2, lcdStop: 0.9, lcdWhy: 'lap' }); S.step(p, {}); ok('打完一輪正在停的照停', p.lcd > 1.1);
}
// ---------- 隊友看到的 ----------
{
  const S = lab([M('worm', 3), M('king')]), { G, W } = S; S.f(S.p); S.run(2); const t = W.pow.t, wire = J(G.vm('packSnap')([])); W.pow = null; W.powUsed = 0; G.vm('applySnap')(JSON.parse(wire)); ok('快照：哪隻、誰按的、剩幾秒跟房主一樣', W.pow && W.pow.k === 'worm' && W.pow.by === 1 && W.pow.dur === 8 && near(W.pow.t, t, 0.02) && W.powUsed === 1); G.vm('clientExtrapolate')(0.5); ok('兩次快照之間自己倒數', near(W.pow.t, t - 0.5, 0.02));
  W.pow = null; W.powUsed = 1; const w2 = J(G.vm('packSnap')([])); W.powUsed = 0; G.vm('applySnap')(JSON.parse(w2)); ok('快照：用過了也看得到', !W.pow && W.powUsed === 1);
}
// ---------- 存檔 ----------
{
  const page = save => { const G = loadGame(), box = save == null ? {} : { 'deckstrike.save': J(save) }; G.vm('var localStorage = null;'); G.vm('b => { localStorage = { getItem: k => (k in b ? b[k] : null), setItem: (k, v) => { b[k] = String(v); }, removeItem: k => { delete b[k]; } }; }')(box); G.vm(src('save.js')); const S = G.vm('Save'); S.load(); return { G, S, box }; };
  { const { S, G } = page({ v: 1, slain: 2 }); ok('舊存檔打倒過的：直接 1 級，自己挑一隻帶', J(S.d.beat) === '{"mother":1,"worm":1}' && S.power('worm') && S.meta('blade').pow === 'worm' && S.meta('blade').powLv === 1 && G.vm('powerLv')(1) === 1); ok('沒打倒過的不能帶', !S.power('king') && S.d.power === 'worm'); S.power('mother'); ok('換一隻、再按一次放回去', S.d.power === 'mother' && S.power('mother') && S.d.power === '' && S.meta('blade').pow === ''); }
  { const { S } = page({ v: 1, beat: { mother: 4, king: 10 }, power: 'king' }); ok('存檔留著帶哪隻；4 次 2 級、10 次 3 級', S.meta('blade').powLv === 3 && (S.power('mother'), S.meta('great').powLv === 2)); ok('存檔亂寫：當沒帶', page({ v: 1, beat: { mother: 1 }, power: 'worm' }).S.d.power === ''); }
  for (const g of [0, 2, 3, 5]) { const { G, S } = page({ v: 1, beat: { mother: 1 }, top: 5 }); G.worldStart([{ slot: 1, name: 'a', char: 'blade', meta: S.meta('blade'), grade: g }]); S.begin(); G.Run.grade = g; G.Run.boss = 'queen'; G.Run.beat = ['queen']; G.Run.souls = 50; S.sync(1); ok(`難度 ${g} 打倒一次算 ${g >= 3 ? 2 : 1} 次`, S.d.beat.queen === (g >= 3 ? 2 : 1)); }
}
console.log(bad ? `沒過 ${bad} 項` : '全部通過'); process.exit(bad ? 1 : 0);
