// 第 3 層的第二隻王「熄燈祭司」和四盞燈（priest.js）：node priest.js
'use strict';
const { loadGame, pickFirst } = require('./load');
const fs = require('fs'), path = require('path'), src = f => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
const DT = 1 / 60; let bad = 0;
const ok = (n, v, info) => { console.log(`${v ? '✓' : '✗'} ${n}${info != null ? '　' + info : ''}`); if (!v) bad++; };
const J = JSON.stringify, near = (a, b, d) => Math.abs(a - b) <= d, TEAM = ['blade', 'alch', 'guard', 'gunner'];
// 王房、王不自己出招；人站在房間正中間附近（四盞燈的光圈外面）
function lab(team = ['blade'], phase = 1, meta) {
  const G = loadGame(); G.vm('var Fx = { add() {} }, addEventListener = () => {};'); G.vm(src('net.js')); const { W, Run } = G; G.worldStart(team.map((c, i) => ({ slot: i + 1, name: c, char: c, meta }))); pickFirst(G); G.vm('startFloor')(2);
  const S = { G, W, Run, p: W.players[0], fx: [], V: G.BOSSES.priest.moves, L: G.vm('LAMP') }; W.onFx = e => S.fx.push(e);
  const r = Run.rooms.find(x => x.kind === 'boss'); Run.boss = 'priest'; for (const p of W.players) G.enterRoom(p, r.id, null); for (let i = 0; i < 120; i++) G.worldUpdate(DT);
  const C = S.C = G.vm('roomMid')(r), b = S.b = W.boss; b.hp = b.maxhp * [1, 0.45, 0.25][phase - 1]; b.phase = phase; b.cd = 1e6; b.m = null;
  S.put = (e, x, y) => Object.assign(e, { x: C.x + x, y: C.y + y }); S.put(b, 0, 0); W.players.forEach((p, i) => { S.put(p, i * 30 - 45, 200); Object.assign(p, { inv: 0, dInv: 0, hp: 1e5, maxhp: 1e5 }); }); W.tele = []; W.eb = [];
  S.run = (sec, f) => { for (let i = 0; i < Math.round(sec * 60); i++) { if (S.hold && !b.m) b.cd = 1e6; G.worldUpdate(DT); if (f && f(i) === false) return i / 60; } return sec; }; S.hold = 1;
  S.go = (id, t = S.p) => { b.m = Object.assign({ id }, S.V[id].start(b, t)); return b.m; }; S.n = k => S.fx.filter(e => e.k === k).length; S.warn = () => G.vm('WARN').boss(b);
  S.on = () => b.lamps.filter(q => q.on).length; S.set = (...on) => b.lamps.forEach((q, i) => { q.on = on[i]; q.t = 9; }); S.at = (p, q, dx = 0) => Object.assign(p, { x: q.x + dx, y: q.y }); S.act = (p, m) => G.vm('applyAct')(p, m); S.big = G.vm('bossHit("big")') * G.CFG.HIT.mul.priest; S.shot = G.vm('bossHit("shot")') * G.CFG.HIT.mul.priest;
  S.key = G.vm('deckOf')(1)[0]; S.run(0.05); return S;
}

// ---------- 燈 ----------
{
  const S = lab(), { b, G, L, C } = S; ok('血照墓王、打人 1.25', b.maxhp === G.BOSSES.king.hp[0] * G.CFG.WAVES.hp && G.CFG.HIT.mul.priest === 1.25, b.maxhp);
  ok('一開始四盞全亮', S.on() === 4 && b.lamps.length === 4); const P = G.vm('solids')(S.W.room); ok('燈不擋路，光圈碰不到柱子', P.length === 4 && b.lamps.every(q => P.every(([x, y, r]) => Math.hypot(q.x - x, q.y - y) > r + L.light)) && G.vm('floorAt')(b.lamps[0].x, b.lamps[0].y));
  S.set(0, 1, 1, 1); S.act(S.p, { k: 'lamp', i: 0 }); ok('打熄掉的就亮', S.on() === 4 && S.n('lampon') === 1); S.act(S.p, { k: 'lamp', i: 0 }); ok('亮著的打了沒事', S.n('lampon') === 1);
  S.set(0, 1, 1, 1); S.W.eb.push({ x: b.lamps[1].x - 100, y: b.lamps[1].y, vx: 400, vy: 0, r: 16, dmg: 1, life: 4, from: b.id, by: 'priest' }); S.run(0.6); ok('黑火飛過去就熄', S.on() === 2 && !b.lamps[1].on && S.n('lampoff') === 1);
  S.set(1, 1, 1, 1); S.W.eb = [{ x: b.lamps[1].x - 60, y: b.lamps[1].y, vx: 320, vy: 0, r: 8, dmg: 1, life: 4, from: 99, by: 'spike' }]; S.run(0.4); ok('別的子彈弄不熄', S.on() === 4);
}
// 每個角色：真的按左鍵、右鍵、大招，都打得亮
for (const ch of ['blade', 'great', 'alch', 'guard', 'gunner', 'medic', 'digger']) {
  const go = (inp, sec, keep) => { const S = lab([ch], 1, { lv: 10 }), { G, b, p, W } = S, q = b.lamps[0], D = ch === 'alch' || ch === 'gunner' ? 150 : 46; S.put(b, 500, 350); S.at(p, q, D); p.ult = 99; let t = -1, aim = Math.PI; S.run(0.1);
    S.run(sec, i => { if (keep) S.at(p, q, D); b.hp = b.maxhp; S.set(t >= 0 ? 1 : b.lamps[0].on, 1, 1, 1); if (i === 0) b.lamps[0].on = 0; p.inv = 9; G.vm('stepPlayer')(p, Object.assign({ mx: 0, my: 0, aim, ax: q.x, ay: q.y }, inp(i)), DT); if (b.lamps[0].on && t < 0 && i > 0) { t = i / 60; return false; } return true; }); return t; };
  const a = go(() => ({ lmb: true }), 3, 1), r = ch === 'medic' || ch === 'digger' || ch === 'gunner' ? 0 : go(i => ({ rmb: i === 1 }), 2), u = ch === 'guard' ? go(i => ({ ult: i === 1 }), 9, 1) : go(i => ({ ult: i === 1 }), 5, 1);
  ok(`${ch}：左鍵、右鍵、大招都打得亮燈`, a >= 0 && r >= 0 && u >= 0, J([a, r, u].map(v => +v.toFixed(2))));
}
{ const S = lab(['blade']), q = S.b.lamps[0]; S.set(0, 1, 1, 1); S.at(S.p, q, 300); S.G.vm('stepPlayer')(S.p, { mx: 0, my: 0, aim: Math.PI, ax: q.x, ay: q.y, lmb: true }, DT); S.run(0.5, () => { S.G.vm('stepPlayer')(S.p, { mx: 0, my: 0, aim: Math.PI, ax: q.x, ay: q.y, lmb: true }, DT); }); ok('太遠打不到', S.on() === 3); }

// ---------- 天黑 ----------
for (const on of [[1, 1, 1, 1], [0, 1, 0, 0], [0, 0, 0, 0], [1, 0, 1, 0]]) { const S = lab(); S.set(...on); const m = S.go('dark'); ok(`天黑開始（原本亮 ${on.join('')}）：一定剩一盞亮的`, S.on() === 1 && S.b.lamps[m.i].on && (!on.includes(1) || on[m.i]), S.b.lamps.map(q => q.on).join('')); }
{
  const S = lab(['blade', 'alch', 'guard', 'gunner']), { b, W, G } = S, m = S.go('dark'), q = b.lamps[m.i], [p1, p2, p3, p4] = W.players; S.at(p1, q); S.at(p2, q, 128); S.at(p3, q, 134); S.put(p4, 0, 200); const o = b.lamps.find(x => !x.on); const h = W.players.map(p => p.hp); let keep = () => { S.at(p1, q); S.at(p2, q, 128); S.at(p3, q, 134); }; S.run(2.95, () => { keep(); return true; });
  ok('3 秒內還不痛', W.players.every((p, i) => p.hp === h[i])); S.run(0.1, () => { keep(); return true; }); const d = W.players.map((p, i) => h[i] - p.hp); ok('站在亮著的光圈裡（半徑 130）沒事', d[0] === 0 && d[1] === 0, J(d)); ok('光圈外面一步、遠遠的都痛 2 格', d[2] > 0 && near(d[3], S.big * G.CFG.HIT.bossN[3], 1.5), J(d));
}
{ // 衝刺、架勢、大招的無敵都躲不掉；守墓騎士大招的盾、救起來和接回的無敵照樣有效；光圈裡照樣沒事
  const t = (o, at) => { const S = lab(['guard']), m = S.go('dark'), q = at ? S.b.lamps[m.i] : S.b.lamps.find(x => !x.on), h = S.p.hp; S.run(3.05, () => { S.at(S.p, q); Object.assign(S.p, o); return true; }); return Math.round(h - S.p.hp); }, R = [t({}), t({ dInv: 1 }), t({ dInv: 1, stance: 1 }), t({ wall: { t: 9, n: 0, X: 1 } }), t({ inv: 1 }), t({ dInv: 1 }, 1)];
  ok('天黑：衝刺的無敵、架勢都躲不掉；守墓騎士的盾、救起來的無敵和光圈裡沒事', R[0] > 0 && R[1] === R[0] && R[2] === R[0] && !R[3] && !R[4] && !R[5], J(R));
}
{ const S = lab(), m = S.go('dark'), q = S.b.lamps.find(x => !x.on); S.at(S.p, q); const h = S.p.hp; S.run(3.05, () => { S.at(S.p, q); return true; }); ok('站在熄掉的那圈裡照樣痛', S.p.hp < h); }
{ const S = lab(), m = S.go('dark'), q = S.b.lamps.find(x => !x.on); S.at(S.p, q); S.act(S.p, { k: 'lamp', i: q.i }); const h = S.p.hp; S.run(3.05, () => { S.at(S.p, q); return true; }); ok('打亮自己旁邊那盞：那圈也安全', S.p.hp === h && S.n('darkhit') === 1); ok('打完喘 0.8 秒', S.b.m && S.b.m.pant === 1 && near(S.run(2, () => !!S.b.m), 0.78, 0.06)); }
for (const [n, need] of [[1, 3], [2, 3], [3, 4], [4, 4]]) {
  const S = lab(TEAM.slice(0, n)), { b } = S; S.go('dark'); const off = b.lamps.filter(q => !q.on).map(q => q.i), h = S.W.players.map(p => p.hp); S.run(0.5); off.slice(0, need - 2).forEach(i => S.act(S.p, { k: 'lamp', i })); const no = b.m.id === 'dark' && !S.n('darkstop'); S.act(S.p, { k: 'lamp', i: off[need - 2] });
  const yes = b.m && b.m.id === 'drop' && S.n('darkstop') === 1, dz = b.dz / b.dzMax; const t = S.run(3, () => !!b.m); ok(`${n} 個人：亮到 ${need} 盞就取消（少一盞還不行），翻倒 1 秒、暈條 25%、沒有打下來`, no && yes && near(dz, 0.25, 0.01) && near(t, 1, 0.05) && !S.n('darkhit') && S.W.players.every((p, i) => p.hp === h[i]), J([no, yes, +dz.toFixed(2), +t.toFixed(2)]));
}
{ const S = lab(['blade', 'alch', 'guard']); S.W.players[2].gone = true; S.go('dark'); S.b.lamps.filter(q => !q.on).slice(0, 2).forEach(q => S.act(S.p, { k: 'lamp', i: q.i })); ok('三個人走了一個：照兩個人算', S.n('darkstop') === 1); }
{ const S = lab(), b = S.b; b.dz = b.dzMax * 0.9; S.go('dark'); S.b.lamps.filter(q => !q.on).slice(0, 2).forEach(q => S.act(S.p, { k: 'lamp', i: q.i })); ok('取消時暈條滿了：直接倒下', b.stun > 1 && !b.m); }
{ const S = lab(), { b, W } = S, m = S.go('dark'), q = b.lamps[m.i]; W.eb.push({ x: q.x - 60, y: q.y, vx: 400, vy: 0, r: 16, dmg: 1, life: 4, from: b.id, by: 'priest' }); S.run(0.5); ok('天黑的時候，還在飛的黑火弄不熄最後那盞', q.on === 1); }
{ const S = lab(['blade'], 3), { b } = S; let same = 0, was = null, dark = 0; S.hold = 0; b.cd = 0; S.run(240, () => { S.p.hp = S.p.maxhp; b.hp = b.maxhp * 0.25; b.dz = 0; const id = b.m && b.m.id; if (id !== was && id) { if (id === 'dark') { dark++; if (was === 'dark' || S.last === 'dark') same++; } S.last = id; } was = id; if (S.on() < 3 && Math.random() < 0.02) S.set(1, 1, 1, 1); return true; }); ok('天黑不會連續出', dark > 5 && !same, `出了 ${dark} 次`); }

// ---------- 其他五招 ----------
{
  const S = lab(['blade', 'alch']), { b, W } = S; S.go('fire'); ok('黑火：每人一條預兆 0.6 秒', S.warn().length === 2 && S.warn()[0].dur === 0.6 && S.warn()[0].w === 32); S.run(0.55); ok('還沒丟', !W.eb.length); S.run(0.1); ok('丟第一次：每人一團，半徑 16、速度 400、1 格', W.eb.length === 2 && W.eb.every(e => e.r === 16 && near(Math.hypot(e.vx, e.vy), 400, 0.5) && e.by === 'priest' && e.dmg === S.G.vm('bossHit("shot")')));
  let c = 2; const seen = new Set(W.eb); const t = S.run(2, () => { for (const e of W.eb) if (!seen.has(e)) { seen.add(e); c++; } return c < 4; }); ok('隔 0.6 秒再丟一次', c === 4 && near(t, 0.57, 0.06), t.toFixed(2)); S.run(3); const P = lab(), q = P.b; P.put(q, -300, 0); P.put(P.p, 0, 0); const h = P.p.hp; P.go('fire'); P.run(3); ok('打中 1 格', near(h - P.p.hp, P.shot, 0.6) || near(h - P.p.hp, P.shot * 2, 1.2), h - P.p.hp);
}
{
  const S = lab(), { b, p } = S, hit = [], at = []; S.put(p, 100, 0); S.go('staff'); const w = S.warn()[0]; ok('杖掃：前方半圈、半徑 150、0.6 秒', w.k === 'f' && w.r === 150 && near(w.arc, Math.PI, 0.001) && w.dur === 0.6); let t = 0; S.run(1.6, () => { t += DT; const h = p.hp; p.inv = 0; S.put(p, 100, 0); if (S.h0 != null && h < S.h0) { hit.push(S.h0 - h); at.push(t); } S.h0 = h; return true; });
  ok('左掃 1 格、0.45 秒後右掃 2 格', hit.length === 2 && near(hit[0], S.shot, 0.6) && near(hit[1], S.big, 0.6) && near(at[1] - at[0], 0.45, 0.04), J([hit, at.map(v => +v.toFixed(2))])); const B = lab(); B.put(B.p, 100, 0); B.go('staff'); B.run(0.35); B.put(B.p, -100, 0); const h = B.p.hp; B.run(0.3); ok('繞到背後打不到第一下', B.p.hp === h);
}
{
  const S = lab(), { b } = S; S.put(b, -300, -200); const far = b.lamps.reduce((a, q) => (Math.hypot(q.x - b.x, q.y - b.y) > Math.hypot(a.x - b.x, a.y - b.y) ? q : a)), m = S.go('blow'); ok('吹燈：挑離牠最遠的亮燈', m.i === far.i); const t = S.run(4, () => b.m.st !== 'blow'); ok('飄到旁邊（不疊在燈上）', b.m.st === 'blow' && near(Math.hypot(b.x - far.x, b.y - far.y), 76, 6), `${t.toFixed(2)} 秒`);
  const x = b.x, h = S.p.hp, t2 = S.run(3, () => !!b.m); ok('站著吹 1.2 秒，燈熄，不打人', near(t2, 1.2, 0.04) && b.x === x && !far.on && S.on() === 3 && S.p.hp === h, t2.toFixed(2)); S.set(1, 0, 0, 0); ok('只剩一盞不吹', !S.V.blow.ok(b) && S.V.dark.from === 1);
}
{
  const S = lab(['blade'], 2), { b, p } = S; S.put(p, 300, 0); S.go('cross'); const a = S.warn(); ok('十字火：四條、寬 60、0.8 秒', a.length === 4 && a.every(s => s.w === 60 && s.dur === 0.8 && s.len > 300) && near(a[0].a, 0, 0.001)); let h = p.hp; S.run(0.85); const d1 = h - p.hp; h = p.hp; p.inv = 0; const c = S.warn(); S.put(p, 200, 200); S.run(0.5); const d2 = h - p.hp;
  ok('第一次 1 格、轉 45 度第二次 0.5 秒 2 格', near(d1, S.shot, 0.6) && near(d2, S.big, 0.6) && c.length === 4 && near(c[0].a, Math.PI / 4, 0.001) && c[0].dur === 0.5, J([d1, d2])); const Q = lab(['blade'], 2); S.C && Q.put(Q.b, 0, -170); Q.go('cross'); Q.run(0.85); ok('線上的燈會熄', Q.on() === 2 && !Q.b.lamps[0].on && !Q.b.lamps[1].on, Q.b.lamps.map(q => q.on).join(''));
  const R = lab(['blade'], 2), P = R.G.vm('solids')(R.W.room)[0]; Object.assign(R.b, { x: P[0] + 150, y: P[1] }); Object.assign(R.p, { x: P[0] - 80, y: P[1] }); const h2 = R.p.hp; R.go('cross'); R.run(0.9); ok('躲在柱子後面沒事', R.p.hp === h2);
}
{
  const S = lab(['blade'], 2), { b, W } = S; S.set(0, 0, 1, 1); ok('沒有熄掉的燈不出殘火', S.V.ember.ok(b) && (S.set(1, 1, 1, 1), !S.V.ember.ok(b))); S.set(0, 0, 1, 1); S.go('ember'); ok('殘火：每盞熄掉的各一條預兆 1 秒', S.warn().length === 2 && S.warn()[0].dur === 1); S.run(0.5); S.act(S.p, { k: 'lamp', i: 0 }); ok('點亮的那盞收掉', S.warn().length === 1); S.run(0.55); const e = W.eb[0]; ok('只有還熄著的射出一團，往最近的人', W.eb.length === 1 && Math.hypot(e.x - b.lamps[1].x, e.y - b.lamps[1].y) < 40 && Math.abs(Math.atan2(S.p.y - b.lamps[1].y, S.p.x - b.lamps[1].x) - Math.atan2(e.vy, e.vx)) < 0.05);
}
{
  const chain = (id, set, x = 400) => { const S = lab(['blade'], 3), { b } = S; S.hold = 0; if (set) S.set(...set); S.put(S.p, x, 0); b.last = null; S.go(id); let nx = ''; S.run(8, () => { b.hp = b.maxhp * 0.25; S.put(S.p, b.x + x > S.C.x + 700 ? -x : x, 0); if (b.m && b.m.linked) { nx = b.m.id; return false; } return true; }); return nx; };
  ok('第三段：吹燈 → 天黑', chain('blow') === 'dark'); ok('天黑 → 黑火', chain('dark') === 'fire'); ok('黑火 → 杖掃（近）', chain('fire', null, 90) === 'staff'); ok('十字火 → 殘火', chain('cross', [0, 1, 1, 1]) === 'ember'); const G = lab(['blade'], 3); G.b.last = 'cross'; ok('條件不合：換成黑火', G.G.vm('bossPickMove')(G.b, G.p, 'ember') === 'fire');
}

// ---------- 出現、任務、力量、級數 ----------
{
  const who = beat => { const G = loadGame(), c = {}; G.worldStart([{ slot: 1, name: 'a', char: 'blade', meta: { beat } }]); for (let i = 0; i < 80; i++) { const k = G.vm('pickBoss')(2); c[k] = (c[k] || 0) + 1; } return c; }; const a = who(['mother', 'worm']), b = who(['king']), c = who(['priest']); ok('沒人打倒過第 3 層的王：一定是墓王；打倒過：兩隻都會出', a.king === 80 && b.king > 15 && b.priest > 15 && c.king > 15 && c.priest > 15, J([a, b, c]));
  const S = lab(['blade'], 1, { task: { crown: 0 } }); S.Run.floor = 2; S.Run.tally = {}; S.G.vm('taskBoss')(); ok('地窖「第 3 層的王」：打倒祭司也算', S.Run.tally.crown === 1 && /第 3 層的王/.test(S.G.vm('TASKS').crown.text)); S.b.hp = 0; S.run(0.1); ok('打倒就過關', S.W.result && S.W.result.win && S.W.result.boss === 'priest');
  const g = lab(['blade']); g.b.hp = g.b.maxhp * 0.6; g.Run.grade = 2; g.run(0.05); ok('級數 2：剩 65% 進第二段（跟墓王以外的王一樣）', g.b.phase === 2, g.b.phase);
}
{
  const go = (on, key) => { const S = lab(['blade', 'alch'], 1, { beat: ['priest'], pow: 'priest', powLv: 1 }), { G, W } = S, q = W.players[1]; if (on) S.act(S.p, { k: 'pow' }); S.p.armor = q.armor = 0; G.vm('powFin')(q, key); return [S.p.armor, q.armor, W.pow && W.pow.dur]; };
  ok('祭司的力量：誰放收尾誰 +3 護甲，5 秒', J(go(1, 'f3@1')) === '[0,3,5]' && J(go(0, 'f3@1')) === '[0,0,null]', J(go(1, 'f3@1'))); ok('不是收尾、厚葬的第二次不算', go(1, 'c3')[1] === 0 && go(1, 'f3@1x')[1] === 0);
  const S = lab(['blade'], 1, { beat: ['priest'], pow: 'priest', powLv: 3 }), { G, p } = S, C = G.vm('CARD_COL'), L = G.vm('CHARS').blade.pool.filter(id => C[id] === 'R').slice(0, 2); S.Run.rows[1].left = L.map(id => G.makeCard(id)); G.vm('syncDeck')(1); p.pile = []; S.put(p, 0, 70); S.act(p, { k: 'pow' }); let up = 0, was = 0; S.run(6, () => { G.vm('stepPlayer')(p, { mx: 0, my: 0, aim: -Math.PI / 2, ax: S.b.x, ay: S.b.y, lmb: true }, DT); if (p.armor > was) up += p.armor - was; was = p.armor; p.inv = 9; return true; }); ok('真的打出收尾也有', up >= 3 && up % 3 === 0, up);
}

// ---------- 多人：隊友看到的一樣 ----------
{
  const snap = S => S.G.vm('applySnap')(JSON.parse(J(S.G.vm('packSnap')([]))));
  const S = lab(['blade', 'alch'], 2); S.go('dark'); S.run(1); const a = J(S.b.lamps.map(q => [Math.round(q.x), Math.round(q.y), +!!q.on])), L = S.G.vm('darkLeft')(S.b), P = [[0, 0], [-240, -170], [240, 170], [-240, 170], [240, -170]], f = b => P.map(([x, y]) => S.G.vm('inLight')(b, { x: S.C.x + x, y: S.C.y + y })); const A = f(S.b); snap(S); const c = S.W.boss;
  ok('快照：哪幾盞亮著、天黑剩幾秒、哪裡安全都一樣', a === J(c.lamps.map(q => [q.x, q.y, q.on])) && S.G.vm('darkOn')(c) && near(S.G.vm('darkLeft')(c), L, 0.02) && J(A) === J(f(c)) && A.filter(Boolean).length === 1, a);
  for (const id of Object.keys(S.V)) { const T = lab(['blade', 'alch'], 2); T.set(1, 0, 1, 0); T.go(id); let same = 1, n = 0; T.run(1.4, i => { if (i % 6) return true; const Z = J(T.warn().map(s => [s.k, Math.round(s.x / 12), Math.round(s.y / 12), +s.a.toFixed(1), Math.round(s.left * 10)])), o = T.W.boss; snap(T); const B = J(T.G.vm('WARN').boss(T.W.boss).map(s => [s.k, Math.round(s.x / 12), Math.round(s.y / 12), +s.a.toFixed(1), Math.round(s.left * 10)])); T.W.boss = o; n++; if (Z.length !== B.length) same = 0; return true; }); ok(`快照：${id} 的預兆兩邊一樣`, same && n > 5); }
  const Q = lab(['blade', 'alch']); Q.W.eb = [{ x: Q.C.x, y: Q.C.y, vx: 400, vy: 0, r: 16, dmg: 1, life: 4, from: Q.b.id, by: 'priest' }, { x: 0, y: 0, vx: 1, vy: 0, r: 9, dmg: 1, life: 4, by: 'golem' }]; snap(Q); ok('快照：黑火看得出是祭司的', Q.W.eb[0].by === 'priest' && Q.W.eb[1].by === 'golem'); Q.W.boss.lamps[1].on = 0; const sent = []; Q.W.report = (p, m) => sent.push(m); const p2 = Q.W.players[1]; Q.at(p2, Q.W.boss.lamps[1], 60); Q.G.vm('lampTry')(p2, () => true); ok('隊友打到熄掉的燈：報給房主', J(sent) === '[{"k":"lamp","i":1}]', J(sent));
  const K = lab(['blade', 'alch']); K.set(0, 1, 1, 1); K.G.enterRoom(K.W.players[1], 0, null); K.act(K.W.players[1], { k: 'lamp', i: 0 }); ok('不在這間的人點不亮', K.on() === 3);
}
// 每招每段都跑得完（人倒著、只剩 1 血）
{ const errs = []; for (const ph of [1, 2, 3]) for (const id of ['dark', 'fire', 'staff', 'blow', 'cross', 'ember']) { const S = lab(['blade'], ph); S.set(1, 0, 1, 0); S.go(id); Object.assign(S.p, { hp: 1 }); S.put(S.p, 50, 0); try { S.run(5); } catch (x) { errs.push(`${id}@${ph} ${x.message}`); } } ok('人倒下時每招都不會出錯', !errs.length, errs.slice(0, 3).join('｜')); }

// ---------- 電腦玩家 ----------
{
  const { makeBots } = require('./bot'), R = { hurt: 0, n: 0, stop: 0, lit: 0 };
  for (const team of [['blade'], ['gunner'], ['alch'], ['guard'], ['great', 'medic', 'digger'], ['blade', 'alch', 'guard', 'gunner']]) for (let k = 0; k < 3; k++) {
    const S = lab(team), { G, W, b } = S, bot = makeBots(G); S.put(b, 0, -60); W.players.forEach((p, i) => S.put(p, [-420, 420, -420, 420][i], [-60, -60, 60, 60][i])); S.run(0.1); S.go('dark'); const h = W.players.map(p => p.hp); S.fx.length = 0;
    S.run(3.1, () => { for (const p of W.players) G.vm('stepPlayer')(p, bot(p, DT), DT); return S.b.m && S.b.m.id === 'dark'; }); S.run(0.05); R.n += team.length; R.hurt += W.players.filter((p, i) => p.hp < h[i] - S.big * 0.6).length; R.stop += S.n('darkstop'); R.lit += S.n('lampon');
  }
  ok('電腦玩家：天黑會跑進光圈或打亮燈，大多數不會被打到', R.hurt / R.n < 0.25, `${R.n} 人次被打到 ${R.hurt}；點亮 ${R.lit} 盞、取消 ${R.stop} 次（18 場）`); ok('電腦玩家會去打熄掉的燈', R.lit >= 10);
}
console.log(bad ? `沒過 ${bad} 項` : '全部通過'); process.exit(bad ? 1 : 0);
