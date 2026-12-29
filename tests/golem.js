// 第 2 層的第二隻王「拼骨巨像」和牠的手（golem.js）：node golem.js
'use strict';
const { loadGame, pickFirst } = require('./load');
const fs = require('fs'), path = require('path'), src = f => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
const DT = 1 / 60; let bad = 0;
const ok = (n, v, info) => { console.log(`${v ? '✓' : '✗'} ${n}${info != null ? '　' + info : ''}`); if (!v) bad++; };
const J = JSON.stringify, near = (a, b, d) => Math.abs(a - b) <= d;
function lab(team = ['blade'], phase = 1, meta) {
  const G = loadGame(); G.vm('var Fx = { add() {} }, addEventListener = () => {};'); G.vm(src('net.js')); const { W, Run } = G; G.worldStart(team.map((c, i) => ({ slot: i + 1, name: c, char: c, meta }))); pickFirst(G);
  const S = { G, W, Run, p: W.players[0], fx: [], V: G.BOSSES.golem.moves, HAND: G.vm('HAND') }; W.onFx = e => S.fx.push(e);
  const r = Run.rooms.find(x => x.kind === 'boss'); r.shape = 'arena'; r.fx = r.fy = 0; G.vm('terrainReset')(); r.broke = Array.from({ length: 40 }, (_, i) => i); Run.boss = 'golem'; for (const p of W.players) G.enterRoom(p, r.id, null);
  for (let i = 0; i < 100; i++) G.worldUpdate(DT);
  const C = S.C = G.vm('roomMid')(r), b = S.b = W.boss; b.hp = b.maxhp * [1, 0.45, 0.25][phase - 1]; b.phase = phase; b.cd = 1e6; b.m = null;
  S.put = (e, x, y) => Object.assign(e, { x: C.x + x, y: C.y + y }); S.put(b, 0, -150); W.players.forEach((p, i) => { S.put(p, i * 160 - 80 * (team.length - 1), 120); Object.assign(p, { inv: 0, dInv: 0, hp: 1e5, maxhp: 1e5 }); }); W.tele = []; W.eb = [];
  S.run = (sec, f) => { for (let i = 0; i < Math.round(sec * 60); i++) { if (S.hold && !b.m) b.cd = 1e6; G.worldUpdate(DT); if (f && f(i) === false) return i / 60; } return sec; }; S.hold = 1;
  S.go = (id, t = S.p) => { b.m = Object.assign({ id }, S.V[id].start(b, t)); return b.m; };
  S.st = () => b.hands.map(h => h.st).join(); S.stick = (...at) => at.forEach(([x, y], i) => { const h = b.hands[i]; Object.assign(h, { st: 'stuck', t: 0, x: C.x + x, y: C.y + y }); }); S.n = k => S.fx.filter(e => e.k === k).length;
  S.hit = (ids, key = 'c1') => { const h0 = b.hp; G.vm('applyAct')(S.p, { k: 'hit', key, ids, a: 0 }); return h0 - b.hp; };
  S.run(0.05); return S;
}
const cut = S => S.G.vm('Run').rows[1].left.length && S.G.vm('deckOf')(1)[0].key;

// ---------- 六招 ----------
{
  const S = lab(), { b, V, p, W } = S; S.go('slap'); ok('拍：影子跟著人，先不痛', S.G.vm('WARN').boss(b)[0].soft === 1 && S.st().includes('move')); S.put(p, 200, 60); S.run(0.75); const w = S.G.vm('WARN').boss(b)[0]; ok('影子追得上走路的人', Math.hypot(w.x - p.x, w.y - p.y) < 12, Math.hypot(w.x - p.x, w.y - p.y).toFixed(1));
  S.run(0.1); const c = W.tele[0]; ok('停下來出紅圈 0.5 秒、半徑 90', c && c.r === 90 && c.dur === 0.5); const h0 = p.hp; S.run(0.4); ok('還沒砸到', p.hp === h0); S.run(0.15); ok('砸下來 2 格、推開，手卡住', p.hp < h0 && Math.abs(h0 - p.hp - S.G.vm('bossHit("big")') * S.G.CFG.HIT.mul.golem) < 0.5 && S.st().includes('stuck'), h0 - p.hp);
  const at = S.run(4, () => S.st().includes('stuck')); ok('卡 2.5 秒自己拔出來', near(at, 2.4, 0.15) && S.st() === 'idle,idle', at.toFixed(2));
}
for (const [n, rounds, hits] of [[1, 1, 1], [2, 1, 2], [3, 2, 4]]) { const S = lab(['blade', 'alch', 'guard'].slice(0, n)); S.go('slap'); let c = 0; const seen = new Set(), who = new Set(); S.run(4, () => { for (const q of S.W.tele) if (!seen.has(q.id)) { seen.add(q.id); c++; const v = S.W.players.reduce((a, o) => (Math.hypot(o.x - q.x, o.y - q.y) < Math.hypot(a.x - q.x, a.y - q.y) ? o : a)); who.add(v.slot); } return !!S.b.m; }); ok(`${n} 人：拍 ${rounds} 輪共 ${hits} 下、每個人都拍到`, c === hits && who.size === n, c + ' ' + [...who]); }
{
  const go = dash => { const S = lab(), { b, p, V } = S; S.go('sweep'); const w = S.G.vm('WARN').boss(b)[0]; S.put(p, 0, 120); const h0 = p.hp; let t = 0; S.run(3.5, () => { const s = b.m && b.m.st === 'go' && S.G.vm('golemSweep')(b.m); if (dash && s && Math.abs(s.x - p.x) < 110) p.dInv = 0.2; if (b.m) t = 1; return true; }); return { S, w, lost: h0 - p.hp }; }, a = go(0), d = go(1);
  ok('掃：整條橫的紅線寬 110、預兆 1 秒，2 格', a.w.k === 'l' && a.w.w === 110 && a.w.dur === 1 && a.w.len > 700 && a.lost > 20, Math.round(a.w.len)); ok('衝刺穿過去不痛', d.lost === 0); const S = lab(); S.go('sweep'); { const T = lab(); T.go('sweep'); T.put(T.p, 0, 260); let a = 0; T.run(3, i => { if (T.b.m && T.b.m.st === 'go') a++; }); ok('0.8 秒掃完整間', near(a / 60, 0.8, 0.04), (a / 60).toFixed(2)); } S.put(S.p, 0, 240); const h0 = S.p.hp; S.run(2.5); ok('掃到底就卡住、站旁邊不痛', S.p.hp === h0 && S.st().includes('stuck'), S.st());
}
{ const S = lab(), { b, p } = S; S.go('clap'); const w = S.G.vm('WARN').boss(b)[0]; ok('合掌：左右夾，預兆 0.9 秒', w.k === 'l' && w.dur === 0.9 && w.len === 180 && w.w === 108 && near(w.x + 90, p.x, 1)); const h0 = p.hp; S.run(1); ok('夾到 2 格，兩隻一起卡住', p.hp < h0 && S.st() === 'stuck,stuck'); const Q = lab(); Q.go('clap'); Q.put(Q.p, 0, 240); const q0 = Q.p.hp; Q.run(1); ok('往旁邊走開就沒事', Q.p.hp === q0); }
{ const S = lab(['blade', 'alch']), { b, W, G } = S; S.go('bones'); S.run(0.55); ok('噴骨頭預兆 0.6 秒', !W.eb.length); S.run(0.1); ok('噴骨頭：每個人各 5 根', W.eb.length === 10 && W.eb.every(e => e.dmg === G.vm('bossHit("shot")')), W.eb.length); const A = W.eb.slice(0, 5).map(e => Math.atan2(e.vy, e.vx)); ok('每根隔 14 度、速度 300', near(Math.abs(A[1] - A[0]) * 180 / Math.PI, 14, 0.1) && near(Math.hypot(W.eb[0].vx, W.eb[0].vy), 300, 1)); const wt = S.V.bones.wt; const w0 = wt(b); b.hands[0].st = 'gone'; ok('少一隻手更常噴', wt(b) > w0); }
{ const S = lab(['blade', 'alch'], 2), { b, W } = S; S.go('flurry'); const L = []; let st = []; S.run(5, () => { for (const q of W.tele) if (!L.some(o => o.id === q.id)) { L.push({ id: q.id, dmg: q.dmg, h: b.m.L[0].h, who: b.m.L[0].tgt }); } if (b.m && b.m.st === 'aim' && b.m.n > st.length) st.push(S.st()); return !!b.m; }); ok('連拍：三下、左右輪流、每下換人', L.length === 3 && L[0].h !== L[1].h && L[1].h !== L[2].h && L[0].who !== L[1].who && L[1].who !== L[2].who, J(L.map(q => [q.h, q.who]))); ok('前兩下 1 格、最後一下 2 格', L.map(q => q.dmg === S.G.vm('bossHit("big")')).join() === 'false,false,true'); ok('前兩下不卡、最後一下卡住', st.every(x => !x.includes('stuck')) && S.st().includes('stuck'), S.st()); }
{ const S = lab(['blade', 'alch'], 2), { b, W } = S; S.go('hammer'); { const w = S.G.vm('WARN').boss(b)[0]; ok('槌地：拳頭底下半徑 90、預兆 0.8 秒、2 格，還沒落地沒有石頭', w.r === 90 && w.dur === 0.8 && w.dmg === S.G.vm('bossHit("big")') && !W.tele.length); } S.run(0.7); ok('0.7 秒還沒有石頭', !W.tele.length); S.run(0.15); ok('槌地：每人腳下一個＋4 個，紅圈 1 秒、1 格，兩隻手卡住', W.tele.length === 6 && W.tele.every(c => c.dur === 1 && c.r === 60 && c.dmg === S.G.vm('bossHit("shot")')) && W.players.every(p => W.tele.some(c => Math.hypot(c.x - p.x, c.y - p.y) < 5)) && S.st() === 'stuck,stuck', W.tele.length); }

// ---------- 打手 ----------
{
  const S = lab(), { b, G, HAND } = S, key = cut(S); S.p.x = b.x; S.p.y = b.y + 80; const body = S.hit([b.id], key); ok('打身體', body > 0, body); S.stick([0, -60]); const h = b.hands[0], a = S.hit([h.id], key); ok('打卡住的手也算打王，傷害一樣', near(a, body, 0.01) && near(h.dmg, a, 0.01), a);
  h.dmg = 0; b.dz = 0; const dz1 = (S.hit([b.id], key), b.dz); b.dz = 0; h.dmg = 0; const both = S.hit([h.id, b.id], key); ok('同一招掃到手和身體只算一次（傷害、暈條），手也記到', near(both, body, 0.01) && near(b.dz, dz1, 0.01) && near(h.dmg, body, 0.01), J([both, b.dz, dz1]));
  S.stick([0, -60], [40, -60]); b.hands.forEach(q => { q.dmg = 0; }); const two = S.hit([b.hands[0].id, b.hands[1].id, b.id], key); ok('一招打到兩隻手：王只扣一次、兩隻手都記到', near(two, body, 0.01) && b.hands.every(q => near(q.dmg, body, 0.01)));
  h.st = 'idle'; ok('沒卡住的手打不到', S.hit([h.id], key) === 0);
  const foes = () => G.vm('foesOf')(S.p).map(e => e.id); S.stick([0, -60]); ok('判定名單有手有身體；沒有手卡著就只有王', J(foes()) === J([h.id, b.hands[1].st === 'stuck' && b.hands[1].id, b.id].filter(Boolean)) && (b.hands.forEach(q => { q.st = 'idle'; }), J(foes()) === J([b.id])));
  S.stick([300, 150]); S.put(S.p, 260, 150); const c0 = b.hp; G.vm('hitEnemy')(G.vm('foesOf')(S.p)[0], 10, 1, { poison: 3, vuln: 2 }); ok('毒、易傷上在王身上', b.poison === 3 && b.vuln === 2 && b.hp < c0);
  const x0 = S.hit([h.id], key); ok('手離身體很遠也打得到', x0 > 0); S.fx.length = 0; S.hit([h.id], key); const num = S.fx.find(e => e.k === 'num'); ok('傷害數字跳在手上', num && Math.abs(num.x - h.x) < 12, num && J([num.x, h.x]));
}
{
  const S = lab(), { b, G, HAND } = S, need = b.maxhp * HAND.part, hit = (h, v) => G.vm('hitEnemy')(G.vm('enemyById')(h.id), v / G.vm('dmgUp')(1), 1, { ignoreShield: 1, noStr: 1 });
  S.stick([-100, 0], [100, 0]); const [h, k] = b.hands; hit(h, need * 0.6); ok('打一半還沒碎', h.st === 'stuck'); S.run(2.6); ok('拔出來再卡住：累積的還在', h.st === 'idle' && near(h.dmg, need * 0.6, need * 0.02)); S.stick([-100, 0], [100, 0]); b.dz = 0; hit(h, need * 0.5);
  ok('滿王血 5% 就碎，暈條 +25%', h.st === 'gone' && near(b.dz, b.dzMax * 0.25, 1) && S.n('handbreak') === 1 && !(b.stun > 0), J([b.dz, b.dzMax])); S.run(4); ok('碎了不會自己長回來', h.st === 'gone');
  const ids = new Set(); b.phase = 3; for (let i = 0; i < 200; i++) ids.add(G.vm('bossPickMove')(b, S.p)); ok('少一隻手：要兩隻手的不出', !ids.has('clap') && !ids.has('hammer') && ids.has('slap') && ids.has('sweep'), [...ids].join()); ok('第三段接的那招手不夠：換成噴骨頭', G.vm('bossPickMove')(b, S.p, 'hammer') === 'bones' && G.vm('bossPickMove')(b, S.p, 'sweep') === 'sweep');
  k.st = 'stuck'; k.t = 0; hit(k, need * 1.1); ok('兩隻都碎：直接倒下', b.stun > 2 && S.n('bossdown') === 1 && S.st() === 'down,down'); const st = b.stun; S.run(st + 0.1); ok('爬起來兩隻手一起長回來、重新算', S.st() === 'idle,idle' && b.hands.every(q => q.dmg === 0));
  S.stick([-100, 0], [100, 0]); G.vm('bossDaze')(b, 1e9, 1, 'c'); ok('暈條滿倒下：手也垮掉、打不到', S.st() === 'down,down' && G.vm('foesOf')(S.p).length === 1); S.run(b.stun + 0.1); ok('一樣長回來', S.st() === 'idle,idle');
}
{ const S = lab(['blade'], 3), { b } = S; S.hold = 0; const L = []; b.last = null; S.go('clap'); S.run(4, () => { if (b.m && b.m.id !== L[L.length - 1]) L.push(b.m.id); }); ok('第三段：合掌 → 等手拔出來 → 槌地', L[0] === 'clap' && L[1] === 'hammer', L.join()); }
// 每個角色的右鍵、大招打得到遠處的手，不會打兩份
for (const ch of ['blade', 'great', 'alch', 'guard', 'gunner', 'medic', 'digger']) {
  const S = lab([ch]), { G, b, p } = S; let bad2 = '', most = 0; S.stick([300, 150]); const h = b.hands[0]; h.t = -99; const rec = [], old = G.vm('hitEnemy'); S.put(p, 230, 150); p.aim = 0; let n = 0; p.ult = G.vm('CHARS')[ch].ult.need;
  for (let i = 0; i < 60 * 6; i++) { G.vm('stepPlayer')(p, { mx: 0, my: 0, aim: 0, ax: h.x, ay: h.y, lmb: true, rmb: i % 40 === 5, ult: i === 200 }, DT); G.worldUpdate(DT); if (h.st !== 'stuck') { h.st = 'stuck'; h.t = -99; h.dmg = 0; } if (!b.m) b.cd = 1e6; b.hp = b.maxhp; n += 1; Object.assign(p, { inv: 9 }); if (Math.hypot(p.x - h.x, p.y - h.y) > 110) S.put(p, 230, 150); } ok(`${ch}：左鍵、右鍵、大招打卡住的手`, b.taken > 0 && S.fx.filter(e => e.k === 'num').length > 3, Math.round(b.taken));
}
// ---------- 出現、任務、力量、隊友 ----------
{
  const who = (beat, fl = 1) => { const G = loadGame(), c = {}; G.worldStart([{ slot: 1, name: 'a', char: 'blade', meta: { beat } }]); for (let i = 0; i < 80; i++) { const k = G.vm('pickBoss')(fl); c[k] = (c[k] || 0) + 1; } return c; }; const a = who([]), b = who(['mother']), c = who(['worm']), d = who(['golem']); ok('沒人打倒過第 2 層的王：一定是巨蟲；打倒過各一半', a.worm === 80 && b.worm === 80 && [c, d].every(q => q.worm > 20 && q.golem > 20), J([a, b, c, d]));
  const S = lab(['blade'], 1, { task: { fang: 0 } }); S.Run.floor = 1; S.Run.tally = {}; S.G.vm('taskBoss')(); ok('地窖「第 2 層的王」：打倒巨像也算', S.Run.tally.fang === 1 && /第 2 層的王/.test(S.G.vm('TASKS').fang.text));
}
{ const go = (ch, on, more = {}) => { const S = lab([ch], 1, Object.assign({ beat: ['golem'], pow: 'golem', powLv: 1 }, more)), { p, G } = S; if (on) G.vm('applyAct')(p, { k: 'pow' }); p.act = { kind: 'card', key: 'c1', t: 0, dur: 9, hitAt: 99, a: 0, def: { cancel: 9 } }; G.vm('stepPlayer')(p, { mx: 1, my: 0, aim: 0, ax: 0, ay: 0 }, DT); return Math.hypot(p.vx, p.vy) / G.vm('CHARS')[ch].speed; }, L = [go('great', 0), go('great', 1), go('gunner', 0), go('gunner', 1)]; ok('巨像的力量：出招時走路 0.35 → 0.8，遊俠本來就不減速、不會被拖慢', [0.35, 0.8, 1, 1].every((v, i) => near(L[i], v, 0.02)), J(L)); }
{
  const S = lab(['blade', 'alch'], 2), { G, W, b } = S; S.go('sweep'); S.run(1.3); b.hands[1 - b.m.h].st = 'gone'; const a = J(b.hands.map(h => [h.id, Math.round(h.x), h.st])), w = G.vm('WARN').boss(b)[0], wire = J(G.vm('packSnap')([])); G.vm('applySnap')(JSON.parse(wire)); const c = W.boss, v = G.vm('WARN').boss(c)[0]; ok('快照：手的位置、碎了沒、掃到哪跟房主一樣', J(c.hands.map(h => [h.id, h.x, h.st])) === a && near(v.x, w.x, 12) && v.k === 's', a); G.vm('clientExtrapolate')(0.1); ok('兩次快照之間手照著動', near(c.hands[c.m.h].x, w.x + Math.cos(c.m.a) * c.m.len / 8, 16));
  const Q = lab(['blade', 'alch']); Q.stick([200, 100]); Q.G.vm('applySnap')(JSON.parse(J(Q.G.vm('packSnap')([])))); const p2 = Q.W.players[1]; Q.put(p2, 160, 100); ok('隊友那邊：卡住的手在打得到的名單裡', Q.G.vm('foesOf')(p2)[0].id === Q.W.boss.hands[0].id && Q.G.vm('enemyById')(Q.W.boss.hands[0].id).x === Q.W.boss.hands[0].x);
  for (const id of Object.keys(S.V)) { const T = lab(['blade', 'alch'], 2); T.go(id); let same = 1; T.run(1.5, i => { if (i % 6) return true; const A = J(T.G.vm('WARN').boss(T.b).map(s => [s.k, Math.round(s.x / 12), Math.round(s.y / 12)])), o = T.W.boss; T.G.vm('applySnap')(JSON.parse(J(T.G.vm('packSnap')([])))); const B = J(T.G.vm('WARN').boss(T.W.boss).map(s => [s.k, Math.round(s.x / 12), Math.round(s.y / 12)])); T.W.boss = o; if (A !== B && JSON.parse(A).length !== JSON.parse(B).length) same = 0; }); ok(`${id}：隊友看到的預兆數量一樣`, same); }
}
console.log(bad ? `沒過 ${bad} 項` : '全部通過'); process.exit(bad ? 1 : 0);
