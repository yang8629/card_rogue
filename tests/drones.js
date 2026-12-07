// 子機：每種機體、感應器、酬載都要真的有作用（跟沒有子機比，結果要不一樣）；盾牆擋子彈；機關盡出
//   node drones.js
'use strict';
const { loadGame } = require('./load');
let bad = 0;
const ok = (name, cond, info = '') => { if (!cond) bad++; console.log(`${cond ? '✓' : '✗'} ${name}${info ? '　' + info : ''}`); };
const step = (G, sec) => { for (let i = 0; i < Math.round(sec * 60); i++) G.worldUpdate(1 / 60); };

// 開一局：slot 1 帶著 drone（null＝沒有子機），旁邊一隻很硬的蟲
function setup(drone, team = ['blade']) {
  const G = loadGame(), { W, Fac } = G;
  G.worldStart(team.map((c, i) => ({ slot: i + 1, name: c, char: c })));
  if (drone) Fac.drones[1] = [{ body: { k: 'body', id: drone.body, v: 0 }, sens: drone.sens.map(id => ({ k: 'sens', id, v: 0 })), pay: drone.pay.map(id => ({ k: 'pay', id, v: 0 })) }];
  for (const p of W.players) { p.str = 0; p.armor = 0; }
  for (const p of W.players) G.facOp(p.slot, { k: 'ready', v: true });
  W.waveT = 999; W.started = true; W.pending = []; W.enemies = [];
  const p = W.players[0]; p.x = 500; p.y = 500; p.aim = 0;
  W.players.slice(1).forEach((q, i) => { q.x = 470; q.y = 540 + i * 20; });
  const e = G.vm('spawnEnemy')('mite', 560, 500); e.spawnT = 0; e.hp = e.maxhp = 5000; G.vm('ENEMIES').mite.speed = 0; G.vm('ENEMIES').mite.dmg = 0;
  step(G, 0.3);
  return { G, W, Fac, p, e };
}
const snap = ({ p, e, W }) => JSON.stringify([Math.round(e.hp), e.poison, +e.vuln.toFixed(1), +e.weak.toFixed(1), W.players.map(q => [q.str, Math.round(q.armor)])]);
function run(drone, act, team) {
  const S = setup(drone, team);
  act(S);
  step(S.G, 0.8);
  return S;
}
const dash = S => S.G.applyAct(S.p, { k: 'dash' });

// 機體
for (const body of ['orbit', 'dart', 'wall']) {
  const A = run({ body, sens: ['dash'], pay: ['poison'] }, dash), B = run(null, dash);
  ok(`機體 ${A.G.BODIES[body].name}：衝刺時放出毒`, snap(A) !== snap(B) && A.e.poison > 0, `毒 ${A.e.poison} 層、扣血 ${5000 - Math.round(A.e.hp)}`);
}
// 感應器
const SENSE = {
  hit: S => S.G.applyAct(S.p, { k: 'hit', key: 'lmb0', ids: [S.e.id], a: 0 }),
  rmb: S => S.G.applyAct(S.p, { k: 'hit', key: 'rmb', ids: [S.e.id], a: 0 }),
  dash,
  hurt: S => { S.p.inv = 0; S.p.dInv = 0; S.G.vm('hurtPlayer')(S.p, 5, S.e); },
  ally: S => S.G.applyAct(S.W.players[1], { k: 'roar' }),
};
for (const sid of Object.keys(SENSE)) {
  const team = sid === 'ally' ? ['blade', 'guard'] : ['blade'];
  const A = run({ body: 'orbit', sens: [sid], pay: ['weak'] }, SENSE[sid], team), B = run({ body: 'orbit', sens: [sid === 'dash' ? 'hurt' : 'dash'], pay: ['weak'] }, SENSE[sid], team);
  ok(`感應器「${A.G.SENSORS[sid].name}」：做那個動作子機才出手`, A.e.weak > 0 && !(B.e.weak > 0), `有 ${A.e.weak.toFixed(1)} 秒、別的感應器 ${B.e.weak.toFixed(1)} 秒`);
}
// 酬載
for (const pid of ['poison', 'vuln', 'weak', 'str', 'armor', 'boom']) {
  const A = run({ body: 'orbit', sens: ['dash'], pay: [pid] }, dash), B = run({ body: 'orbit', sens: ['dash'], pay: [] .concat(pid === 'boom' ? ['weak'] : ['boom']) }, dash);
  const C = run({ body: 'orbit', sens: ['dash'], pay: [pid, pid] }, dash);
  ok(`酬載 ${A.G.PAYLOADS[pid].name}：有效果，裝兩個更強`, snap(A) !== snap(B) && snap(A) !== snap(C), snap(A) + ' → ' + snap(C));
}
// 盾牆擋子彈
{
  const S = setup({ body: 'wall', sens: ['dash'], pay: ['armor'] }), { G, W, p } = S;
  W.eb.push({ x: 700, y: 500, vx: -500, vy: 0, r: 6, dmg: 10, life: 3 });
  const hp = p.hp; step(G, 0.6);
  ok('盾牆機擋下正面的子彈', p.hp === hp && W.eb.length === 0);
}
// 不完整的子機不會出動
{
  const S = setup({ body: 'orbit', sens: [], pay: ['poison'] });
  ok('沒有感應器的子機不會出動', S.W.drones.length === 0);
}
// 機關盡出：王戰才能用、所有子機全力發動、之後停機
{
  const S = setup({ body: 'orbit', sens: ['dash'], pay: ['poison', 'poison'] }), { G, W, Fac, p } = S;
  G.applyAct(p, { k: 'allout' });
  ok('不是王戰不能機關盡出', !W.spent[1]);
  G.jumpToBoss(); step(G, 0.3);
  W.boss.x = p.x + 60; W.boss.y = p.y; W.boss.cd = 99;
  G.applyAct(p, { k: 'allout' });
  const po = W.boss.poison;
  ok('機關盡出：子機的毒 ×3', W.spent[1] && po >= 24, `王中毒 ${po} 層`);
  G.applyAct(p, { k: 'dash' }); step(G, 0.1);
  ok('用過之後子機停機（衝刺不再出手）', W.boss.poison <= po);
}
console.log(bad ? `沒過 ${bad} 項` : '全部通過');
