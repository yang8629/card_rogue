// 第 1 層的第二隻王「墓穴蛛后」和網（queen.js）：node queen.js
'use strict';
const { loadGame, pickFirst } = require('./load');
const NET = require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'net.js'), 'utf8');
const DT = 1 / 60; let bad = 0;
const ok = (n, v, info) => { console.log(`${v ? '✓' : '✗'} ${n}${info != null ? '　' + info : ''}`); if (!v) bad++; };
const J = JSON.stringify, near = (a, b, d) => Math.abs(a - b) <= d;
// 第 1 層的王房，蛛后站在中間偏上、不自己出招；meta 每個人帶進來的
function lab(team = ['blade'], meta) {
  const G = loadGame(), { W, Run } = G; G.vm('var Fx = { add() {} }, addEventListener = () => {};'); G.vm(NET); G.worldStart(team.map((c, i) => ({ slot: i + 1, name: c, char: c, meta }))); pickFirst(G);
  const r = Run.rooms.find(x => x.kind === 'boss'); r.shape = 'arena'; r.fx = r.fy = 0; G.vm('terrainReset')(); r.broke = Array.from({ length: 40 }, (_, i) => i); Run.boss = 'queen';
  for (const p of W.players) G.enterRoom(p, r.id, null);
  for (let i = 0; i < 100; i++) G.worldUpdate(DT);
  const C = G.vm('roomMid')(r), b = W.boss, V = G.BOSSES.queen, S = { G, W, Run, C, b, V, p: W.players[0], fx: [] }; W.onFx = e => S.fx.push(e);
  const none = { mx: 0, my: 0, aim: 0, ax: 0, ay: 0 };
  S.put = (o, x, y) => Object.assign(o, { x: C.x + x, y: C.y + y });
  S.web = (x, y) => { G.vm('addWeb')(C.x + x, C.y + y); return W.webs[W.webs.length - 1]; };
  S.run = (sec, inp, f) => { for (let i = 0; i < Math.round(sec * 60); i++) { if (inp) G.vm('stepPlayer')(S.p, Object.assign({}, none, inp(i)), DT); if (!b.m) b.cd = 9; G.worldUpdate(DT); if (f && f(i) === false) return i / 60; } return sec; };
  S.go = id => { b.m = Object.assign({ id }, V.moves[id].start(b, S.p)); };
  S.heal = () => { for (const p of W.players) Object.assign(p, { hp: p.maxhp, inv: 0, dInv: 0 }); }; S.lost = p => Math.round(p.maxhp - p.hp);
  S.hit = k => Math.round(G.vm(`bossHit('${k}')`) * G.vm("hurtMulOf('queen')")); S.n = k => S.fx.filter(e => e.k === k).length;
  S.dash = (a, sec = 0.4) => S.run(sec, i => ({ mx: Math.cos(a), my: Math.sin(a), aim: a, dash: i === 0 }));
  S.put(b, 0, -300); S.put(S.p, 0, 200); b.m = null; b.cd = 9; S.heal(); return S;
}

// ---------- 遇到誰 ----------
{
  const who = (metas, fl = 0) => { const G = loadGame(); G.worldStart(metas.map((m, i) => ({ slot: i + 1, name: 'a', char: 'blade', meta: m }))); const S = {}; for (let i = 0; i < 60; i++) { G.vm('startFloor')(fl); S[G.Run.boss] = (S[G.Run.boss] || 0) + 1; } return S; };
  ok('還沒打倒過第 1 層的王：一定是蟲母', J(who([{}, {}])) === '{"mother":60}'); const a = who([{}, { beat: ['mother'] }]), b = who([{ beat: ['queen'] }]);
  ok('隊裡有人打倒過：兩隻各一半', a.mother > 12 && a.queen > 12 && b.mother > 12 && b.queen > 12, J([a, b])); ok('只打倒過別層的：還是蟲母；第 2 層照舊', J(who([{ beat: ['worm'] }])) === '{"mother":60}' && J(who([{ beat: ['mother'] }], 1)) === '{"worm":60}');
}
// ---------- 網 ----------
{
  const S = lab(), { W, G, p, V } = S; for (let i = 0; i < 6; i++) S.web(i * 10, 0); const ids = W.webs.map(w => w.id); ok('網最多 4 張，先收最舊的', W.webs.length === 4 && ids[3] - ids[0] === 3);
  const Q = lab(['blade', 'alch', 'guard']); for (let i = 0; i < 12; i++) Q.web(i * 10, 0); ok('每多一人多 2 張（3 人 8 張）', Q.W.webs.length === 8);
  W.webs = []; const w = S.web(0, 200); S.put(p, -200, 200); const x0 = p.x; S.run(0.5, () => ({ mx: 1 })); const v = (p.x - x0) * 2; S.put(p, -30, 200); const x1 = p.x; S.run(0.25, () => ({ mx: 1 })); ok('踩著網走路慢一半', near((p.x - x1) * 4 / v, 0.5, 0.06), ((p.x - x1) * 4 / v).toFixed(2));
  S.put(p, -30, 200); p.dashCd = 0; for (let i = 0; i < 3; i++) S.run(0.3, () => ({ lmb: true, lmbP: true })); ok('出招打不破', W.webs.includes(w)); W.t += 0; w.t = V.web.life - 0.1; S.run(0.2); ok('10 秒收掉', !W.webs.length && V.web.life === 10);
}
for (const ch of ['blade', 'great', 'guard', 'medic', 'alch', 'gunner', 'digger']) for (const alt of [0, 1]) {
  const S = lab([ch], alt ? { lv: 10, alt: { dash: 1 } } : {}), { W, p } = S; S.put(p, -120, 200); S.web(0, 200); p.dashCd = 0; const has = !!S.G.vm('altOf')(p, 'dash'); S.dash(0); ok(`衝刺破網：${ch}${alt ? '（新衝刺）' : ''}`, !W.webs.length && S.n('webtear') === 1 && has === !!alt, `${W.webs.length}`);
}
{ const S = lab(), { W, G, p } = S; S.web(0, 200); S.put(p, 0, 200); G.vm('applyAct')(p, { k: 'web', id: W.webs[0].id, a: 0 }); ok('沒在衝就說破了：房主不理', W.webs.length === 1); }
// ---------- 每一招 ----------
{
  const S = lab(['blade', 'alch']), { W, p, b } = S, q = W.players[1]; S.put(q, 200, 200); S.go('spit'); ok('吐網：每人腳下一張，0.8 秒、半徑 70', W.tele.length === 2 && W.tele.every(c => c.dur === 0.8 && c.r === 70)); S.run(0.55); S.put(p, -100, 200); S.run(0.1); ok('第二波晚 0.6 秒、落在那時候站的地方', W.tele.length === 4 && S.G.dist(W.tele[2], p) < 5); S.run(0.2); ok('吐網：落下 1 格、留一張網、走開的沒事', !S.lost(p) && S.lost(q) > 0 && near(S.lost(q), S.hit('shot'), 1) && W.webs.length === 2, `${S.lost(q)} ${S.hit('shot')}`); S.run(0.7); ok('兩波都落下、收招', W.webs.length === 4 && !b.m);
}
{
  const mk = () => { const S = lab(); S.put(S.b, 0, -200); S.web(-200, 0); S.web(200, 0); S.web(400, 200); return S; };
  { const S = mk(), { W, b, p } = S, one = lab(); one.web(0, 0); ok('繃線：要 2 張網以上', !one.V.moves.line.ok() && S.V.moves.line.ok());
    S.go('line'); ok('繃線：從近的一張連一張', b.m.line.length === 3 && W.webs[2].id === b.m.line[2]); S.put(p, 0, 0); const at = S.run(3, null, () => !S.n('webcut')); ok('繃線：拉 0.35 秒、變紅 1 秒後割，2 格，割完網收掉、喘 0.8 秒', near(at, 1.35, 0.05) && near(S.lost(p), S.hit('big'), 1) && !W.webs.length && b.m.st === 'rec', `${at.toFixed(2)} ${S.lost(p)}`); const r = S.run(3, null, () => !!b.m); ok('喘完收招', near(r, 0.8, 0.05), r.toFixed(2)); }
  { const S = mk(), { b, p } = S; S.go('line'); S.put(p, 0, 60); S.run(2); ok('繃線：站開就沒事', !S.lost(p)); }
  { const S = mk(), { W, b, p } = S, z0 = b.dz, M = b.dzMax; S.go('line'); S.run(0.6); S.put(p, 60, 0); p.dashCd = 0; S.dash(0, 0.3); ok('繃線被衝斷：翻倒、破綻、暈條 +25%、沒有割', b.m && b.m.id === 'drop' && !!S.G.vm('gapOf')(b) && near(b.dz - z0, M * 0.25, 1) && !(b.stun > 0) && S.n('websnap') === 1, `${b.dz}/${M}`);
    W.webs.slice().forEach(w => { Object.assign(p, { x: w.x, y: w.y, dashT: 0.1, dashA: 0 }); S.G.vm('applyAct')(p, { k: 'web', id: w.id, a: 0 }); }); ok('一次繃線只算一次', near(b.dz - z0, M * 0.25, 1) && !W.webs.length); p.dashT = 0; const t = S.run(3, null, () => !!b.m); ok('翻倒 1 秒', t > 0.4 && t < 1.05 && !S.n('webcut') && !S.lost(p), t.toFixed(2)); }
  { const S = mk(), { W, b, p } = S; b.dz = b.dzMax - 5; S.go('line'); S.run(0.6); S.put(p, 60, 0); p.dashCd = 0; S.dash(0, 0.3); ok('暈條滿了：直接倒下', b.stun > 0 && !b.m); }
  { const S = mk(), { W, b, p } = S; S.go('line'); S.web(0, 300); S.run(0.6); S.put(p, -100, 300); p.dashCd = 0; S.dash(0, 0.3); ok('衝破沒連到的網：線不會斷', b.m && b.m.id === 'line' && W.webs.length === 3); }
}
{
  const at = (deg, r) => { const S = lab(), { b, p } = S; S.put(b, 0, 0); S.put(p, 0, 100); S.go('stab'); S.run(0.3); const a = b.m.a + deg * Math.PI / 180; let L = []; S.run(2.4, null, () => { Object.assign(p, { x: b.x + Math.cos(a) * r, y: b.y + Math.sin(a) * r, kx: 0, ky: 0 }); if (S.n('qstab') > L.length) { L.push(S.lost(p)); S.heal(); } }); return L; };
  const L0 = at(-24, 170), R = at(24, 170), M = at(0, 205), far = at(0, 235); const S = lab(); ok('連刺：左、右 1 格、中間 2 格，從身體邊緣 170', near(L0[0], S.hit('shot'), 1) && !L0[1] && near(R[1], S.hit('shot'), 1) && !R[0] && near(M[2], S.hit('big'), 1) && !far[2], J([L0, R, M, far]));
}
{
  const S = lab(['blade', 'alch']), { W, b, p, G } = S, q = W.players[1]; S.put(p, 200, 200); S.put(q, -300, 200); S.go('hang'); S.run(0.7); ok('吊上去：在天上打不到、碰不到人', b.under && !G.allEnemies().includes(b)); const t = S.run(3, null, () => !W.tele.length); const c = W.tele[0]; ok('吊上去：影子跟 1 秒、停 0.5 秒才砸，半徑 100', near(t, 0.95, 0.06) && c.r === 100 && c.dur === 0.5 && G.dist(c, p) < 30, `${t.toFixed(2)} ${Math.round(G.dist(c, p))}`);
  S.run(0.55); ok('砸下來 2 格、留一張網、落地打得到', near(S.lost(p), S.hit('big'), 1) && W.webs.length === 1 && !b.under && G.dist(b, c) < 5, S.lost(p)); S.heal(); const sm = S.fx.filter(e => e.k === 'eboom').length; S.run(4, null, () => S.fx.filter(e => e.k === 'eboom').length === sm); ok('兩個人砸兩次、換人', G.dist(b, q) < 40 || S.lost(q) > 0, S.lost(q)); S.run(1); ok('砸完收招', !b.m);
}
{
  const S = lab(), { W, b, p } = S; S.put(p, 0, 400); p.inv = 99; b.phase = 2; ok('孵小蜘蛛：沒有網就不出', !S.V.moves.hatch.ok()); S.web(-200, 0); const w = S.web(200, 0); S.go('hatch'); S.run(1); p.dashCd = 0; Object.assign(p, { x: w.x - 100, y: w.y }); S.dash(0, 0.3); S.run(0.4); ok('孵小蜘蛛：1.5 秒爬出來，衝破的那張沒有', W.enemies.length === 1 && W.enemies[0].type === 'leaper' && S.n('webpop') === 1, W.enemies.length);
}
{ const n = k => { const S = lab(['blade', 'alch', 'guard', 'great'].slice(0, k)); S.go('rain'); S.run(0.25); const L = S.W.tele.length; S.run(1.2); return [L, S.W.webs.length, !S.b.m]; }; ok('滿地網：5 張、每多一人 +2、最多 10', J([1, 2, 4].map(n)) === '[[5,4,true],[7,6,true],[10,10,true]]', J([1, 2, 4].map(n))); }
{ const S = lab(), { b, V } = S; b.hp = b.maxhp * 0.29; S.web(-200, 0); S.web(200, 0); S.go('spit'); const L = []; S.p.inv = 99; S.run(2, null, () => { if (b.m && b.m.id !== L[L.length - 1]) L.push(b.m.id); }); ok('第 3 階段：吐完網接繃線', L.join() === 'spit,line' && b.phase === 3 && J(Object.keys(V.link)) === J(['spit', 'hang', 'rain', 'hatch', 'stab', 'line']), L.join()); }
// ---------- 多人：隊友看到的跟房主一樣 ----------
{
  const S = lab(['blade', 'alch']), { W, G, b, p } = S; S.web(-200, 0); S.web(200, 0); S.web(300, 200); W.webs[1].sac = 0.5; S.go('line'); S.run(0.57);
  const f = 'JSON.stringify([W.webs.map(w => [w.id, Math.round(w.x), Math.round(w.y), w.sac > 0]), W.boss.m.id, WARN.boss(W.boss).map(s => [Math.round(s.x), Math.round(s.y), Math.round(s.x1), Math.round(s.y1), s.w, Math.round(s.left * 10)])])', a = G.vm(f), wire = J(G.vm('packSnap')([])); G.vm('applySnap')(JSON.parse(wire)); const c = G.vm(f); ok('快照：網、鼓包、線的位置都一樣', a === c && JSON.parse(a)[2].length === 3, c);
}
{ // 隊友自己電腦：衝刺碰到就報，不等房主、只報一次，馬上不慢
  const S = lab(['blade', 'alch']), { W, p } = S, L = []; S.put(p, -60, 200); S.web(0, 200); W.report = (q, m) => L.push(m.k); p.dashCd = 0; S.dash(0, 0.1); ok('隊友：碰到網報一次、自己先當作破了', L.filter(k => k === 'web').length === 1 && W.webs.length === 1 && !S.G.vm('webOn')(p)); }
{ const S = lab(), { W, b, Run } = S; S.web(0, 0); b.hp = 0; S.run(0.1); ok('王倒了：網收掉、記到是誰', !W.webs.length && (S.run(3), Run.beat.join() === 'queen'), J(Run.beat)); }
console.log(bad ? `沒過 ${bad} 項` : '全部通過'); process.exit(bad ? 1 : 0);
