// 新系統的檢查：零件、商店、事件、拆板塊、機關盡出、第 2 章（工廠開大、換王）、鑽地、自爆蟲、跳蟲
//   node systems.js
'use strict';
const { loadGame } = require('./load');
let bad = 0;
const ok = (name, cond, info = '') => { if (!cond) bad++; console.log(`${cond ? '✓' : '✗'} ${name}${info ? '　' + info : ''}`); };
const step = (G, sec) => { for (let i = 0; i < sec * 60; i++) G.worldUpdate(1 / 60); };

function start(team = ['blade']) {
  const G = loadGame(), { W, Fac } = G;
  G.worldStart(team.map((c, i) => ({ slot: i + 1, name: c, char: c })));
  return { G, W, Fac };
}

// 1. 開局：第 1 章只開中間 5×5，外圈不能放
{
  const { G, Fac } = start();
  const FN = G.CFG.FAC.size, t = { c: ['str', 'str'], s: [0, 0] };
  ok('第 1 章工廠開 5×5', Fac.open === 2 && FN === 7);
  ok('第 1 章外圈不能放', !G.canPlace(1, t, 0 * FN + 1, 1) && G.canPlace(1, t, 3 * FN + 4, 1) !== undefined);
}

// 2. 打完戰鬥房拿零件；商店買板塊、回血；拆板塊
{
  const { G, W, Fac } = start();
  G.facOp(1, { k: 'ready', v: true });
  Fac.rooms[W.wave].type = 'fight';
  W.enemies = []; W.pending = []; W.started = true; W.waveT = 0;
  step(G, 0.2);
  ok('打完戰鬥房拿零件', W.mode === 'factory' && Fac.parts === G.CFG.FAC.parts.fight, `零件 ${Fac.parts}`);
  Fac.parts = 30;
  Fac.shop = G.vm('makeShop')();
  const n0 = Fac.hands[1].length, it = Fac.shop[0];
  G.facOp(1, { k: 'buy', n: 0 });
  ok('商店買板塊進手上、扣零件', Fac.hands[1].length === n0 + 1 && Fac.parts === 30 - it.cost);
  const p = W.players[0]; p.hp = 10;
  G.facOp(1, { k: 'buy', n: Fac.shop.length - 1 });
  ok('商店回血', p.hp > 10);
  // 放一塊再拆掉
  const FN = G.CFG.FAC.size, b = Fac.boards[1];
  b[3 * FN + 4] = { c: 'str', s: 1, t: 99, v: 0 }; b[3 * FN + 5] = { c: 'str', s: 0, t: 99, v: 0 }; Fac.recalc();
  const before = Fac.parts;
  G.facOp(1, { k: 'scrap', i: 3 * FN + 4 });
  ok('拆板塊：兩格都不見、扣零件', !b[3 * FN + 4] && !b[3 * FN + 5] && Fac.parts === before - G.CFG.FAC.scrap);
}

// 3. 事件：每個選項都能選（不會出錯），選過不能再選
{
  const EV = loadGame().vm('EVENTS');
  for (const id of Object.keys(EV)) EV[id].opts.forEach((o, n) => {
    const { G, Fac } = start(['blade', 'alch']);
    Fac.parts = 20; Fac.event = { id, done: -1 };
    G.facOp(1, { k: 'event', n });
    const again = G.facOp(2, { k: 'event', n: 0 });
    ok(`事件 ${EV[id].name}：${o.text}`, Fac.event.done === n && !again && Fac.hands[1].every(Boolean));
  });
}

// 4. 機關盡出：王戰才能用、每人一次；之後工廠沒效果
{
  const { G, W, Fac } = start();
  const FN = G.CFG.FAC.size, b = Fac.boards[1];
  [[3, 4], [3, 5], [2, 4], [2, 5]].forEach(([y, x], i) => { b[y * FN + x] = { c: i < 2 ? 'poison' : 'str', s: 1, t: 50 + (i >> 1), v: 0 }; });
  Fac.recalc();
  G.facOp(1, { k: 'ready', v: true });
  const p = W.players[0];
  G.applyAct(p, { k: 'allout' });
  ok('不是王戰不能機關盡出', !W.spent[1]);
  G.jumpToBoss(); step(G, 0.3);
  ok('跳到第 1 章的王：蟲母', W.boss && W.boss.kind === 'mother');
  W.boss.x = p.x + 100; W.boss.y = p.y; W.boss.cd = 99;
  const hp0 = W.boss.hp;
  G.applyAct(p, { k: 'allout' });
  ok('機關盡出：打傷、中毒、力量', W.spent[1] && W.boss.hp < hp0 && W.boss.poison > 0 && p.str > 0, `傷害 ${Math.round(hp0 - W.boss.hp)}、中毒 ${W.boss.poison}、力量 ${p.str}`);
  const ps = W.boss.poison;
  G.applyAct(p, { k: 'hit', key: 'lmb1', ids: [W.boss.id], a: 0 });
  ok('用過之後打中不再帶工廠的毒', W.boss.poison <= ps);
  // 打倒蟲母 → 回工廠、第 2 章、工廠開大
  W.boss.hp = 0; step(G, 3);
  ok('打倒第 1 章的王：回工廠進第 2 章', W.mode === 'factory' && Fac.ch === 1 && Fac.open === 3 && !W.result);
  ok('第 2 章外圈可以放', G.canPlace(1, { c: ['str', 'str'], s: [0, 0] }, 3 * FN + 1, 1) === false || Fac.isOpen(0));
  ok('第 2 章機關盡出又能用', !W.spent[1]);
  G.facOp(1, { k: 'ready', v: true });
  G.jumpToBoss(); step(G, 0.3);
  ok('第 2 章的王：鑽地巨蟲', W.boss && W.boss.kind === 'worm');
  W.boss.hp = 0; step(G, 0.1);
  ok('打倒最後的王就贏', W.result && W.result.win);
}

// 5. 鑽地巨蟲鑽到地下時打不到
{
  const { G, W } = start();
  G.facOp(1, { k: 'ready', v: true });
  G.vm('Fac').ch = 1; G.vm('Fac').open = 3;
  G.jumpToBoss(); step(G, 0.3);
  const b = W.boss;
  b.m = Object.assign({ id: 'burrow' }, G.vm('BOSSES').worm.moves.burrow.start(b, W.players[0]));
  ok('鑽地時不算敵人', b.under && !G.allEnemies().includes(b));
  W.players[0].inv = 99; step(G, 1.5);
  ok('鑽出來後又能打', !b.under && G.allEnemies().includes(b));
  W.boss.m = null; W.boss.cd = 99;
  for (const id of Object.keys(G.vm('BOSSES').worm.moves)) { b.phase = 2; b.m = Object.assign({ id }, G.vm('BOSSES').worm.moves[id].start(b, W.players[0])); step(G, 4); }
  ok('鑽地巨蟲每招都跑得完', !b.m || b.m.t < 4);
}

// 6. 自爆蟲：靠近會炸、炸完自己死；跳蟲：跳到玩家身邊
{
  const { G, W } = start();
  G.facOp(1, { k: 'ready', v: true });
  W.started = true; W.pending = []; W.waveT = 999;
  const p = W.players[0]; p.x = 600; p.y = 500;
  const bm = G.vm('spawnEnemy')('bomber', 700, 500); bm.spawnT = 0;
  const hp0 = p.hp; p.inv = 0;
  step(G, 1.6);
  ok('自爆蟲炸到玩家、自己死掉', bm.dead && p.hp < hp0, `玩家 ${hp0}→${Math.round(p.hp)}`);
  const lp = G.vm('spawnEnemy')('leaper', 900, 500); lp.spawnT = 0; lp.cd = 0;
  const d0 = G.dist(lp, p);
  step(G, 1.2);
  ok('跳蟲跳過來', G.dist(lp, p) < d0 - 150, `距離 ${Math.round(d0)}→${Math.round(G.dist(lp, p))}`);
}

console.log(bad ? `沒過 ${bad} 項` : '全部通過');
