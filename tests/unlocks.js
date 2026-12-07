// 每個角色的每個招式變化：同一招在「解鎖第 2 級」和「沒解鎖」各打一次，結果要不一樣（有程式錯誤會直接停）
//   node unlocks.js
'use strict';
const { loadGame } = require('./load');
let bad = 0;
function run(ch, c, unlocked) {
  const G = loadGame(), { W, Fac } = G;
  G.worldStart([{ slot: 1, name: ch, char: ch }]);
  // 工廠：核心以外塞滿這個顏色（沒有星星：只有招式變化，沒有基本效果）
  if (unlocked) { Fac.boards[1].forEach((x, i) => { if (!x) Fac.boards[1][i] = { c, s: 0, t: 1, v: 0 }; }); Fac.recalc(); }
  G.facOp(1, { k: 'ready', v: true });
  W.waveT = 999; W.started = true; W.pending = [];
  const p = W.players[0];
  p.x = 500; p.y = 500; p.aim = 0;
  const es = [[560, 500], [620, 520], [600, 440]].map(([x, y]) => { const e = G.vm('spawnEnemy')('charger', x, y); e.spawnT = 0; e.hp = e.maxhp = 5000; e.poison = 8; return e; });
  const U = G.vm('UNLOCKS')[ch][c];
  for (const key of U.keys) {
    if (key === 'rmb' && ch !== 'blade') G.applyAct(p, { k: ch === 'alch' ? 'detonate' : 'roar' });
    else G.applyAct(p, { k: 'hit', key, ids: [es[0].id], a: 0 });
  }
  return { G, U, out: JSON.stringify([p.str, p.armor, es.map(e => [e.poison, +e.vuln.toFixed(2), +e.weak.toFixed(2), Math.round(e.x)])]) };
}
for (const ch of ['blade', 'alch', 'guard']) for (const c of ['poison', 'vuln', 'weak', 'str', 'armor']) {
  const A = run(ch, c, true), B = run(ch, c, false), ok = A.out !== B.out;
  if (!ok) bad++;
  console.log(`${ok ? '✓' : '✗'} ${A.G.CHARS[ch].name} ${A.G.COLORS[c].name} ${A.U.name}（${A.U.text(A.U.vals[1], A.U)}）`);
}
console.log(bad ? `沒過 ${bad} 項` : '全部通過');
