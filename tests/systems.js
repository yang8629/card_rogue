// 新系統的檢查：開局組子機、零件、商店、事件、拆模組、第 2 章（子機多一台、換王）、鑽地、自爆蟲、跳蟲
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

// 1. 開局：第一次給機體、感應器、酬載各選一，組得出一台；第 1 章最多 2 台
{
  const { G, Fac } = start();
  const kinds = [];
  while (Fac.offers[1]) { kinds.push(Fac.offers[1].map(m => m.k).join()); G.facOp(1, { k: 'pick', n: 0 }); }
  ok('開局依序給機體、感應器、酬載', kinds.join('|') === 'body,body,body|sens,sens,sens|pay,pay,pay', kinds.join('|'));
  for (let i = 0; i < 3; i++) G.facOp(1, { k: 'install', h: 0, d: 0 });
  ok('三個裝上去就是一台能動的子機', G.vm('droneReady')(Fac.drones[1][0]) && Fac.hands[1].length === 0);
  Fac.hands[1].push({ k: 'body', id: 'orbit' }, { k: 'body', id: 'dart' });
  G.facOp(1, { k: 'install', h: 0, d: 1 }); G.facOp(1, { k: 'install', h: 0, d: 2 });
  ok('第 1 章最多 2 台', Fac.drones[1].length === 2 && Fac.hands[1].length === 1);
  G.facOp(1, { k: 'take', d: 1, part: 'body', i: 0 });
  ok('這次裝的可以免費拿回來', Fac.drones[1].length === 1 && Fac.hands[1].length === 2);
}

// 2. 打完戰鬥房拿零件；商店買模組、回血；拆下以前裝的模組
{
  const { G, W, Fac } = start();
  Fac.drones[1] = [{ body: { k: 'body', id: 'orbit', v: 0 }, sens: [{ k: 'sens', id: 'dash', v: 0 }], pay: [{ k: 'pay', id: 'poison', v: 0 }] }];
  G.facOp(1, { k: 'ready', v: true });
  Fac.rooms[W.wave].type = 'fight';
  W.enemies = []; W.pending = []; W.started = true; W.waveT = 0;
  step(G, 0.2);
  ok('打完戰鬥房拿零件', W.mode === 'factory' && Fac.parts === G.CFG.FAC.parts.fight, `零件 ${Fac.parts}`);
  Fac.parts = 30;
  Fac.shop = G.vm('makeShop')();
  const n0 = Fac.hands[1].length, it = Fac.shop[0];
  G.facOp(1, { k: 'buy', n: 0 });
  ok('商店買模組進手上、扣零件', Fac.hands[1].length === n0 + 1 && Fac.parts === 30 - it.cost);
  const p = W.players[0]; p.hp = 10;
  G.facOp(1, { k: 'buy', n: Fac.shop.length - 1 });
  ok('商店回血', p.hp > 10);
  const before = Fac.parts, h0 = Fac.hands[1].length;
  ok('以前裝的不能免費拿回來', !G.FAC_OPS.take(1, { d: 0, part: 'pay', i: 0 }));
  G.facOp(1, { k: 'scrap', d: 0, part: 'pay', i: 0 });
  ok('花零件拆下模組，放回手上', Fac.drones[1][0].pay.length === 0 && Fac.hands[1].length === h0 + 1 && Fac.parts === before - G.CFG.FAC.scrap);
  G.facOp(1, { k: 'scrap', d: 0, part: 'body', i: 0 });
  ok('拆機體＝整台拆掉，模組都回到手上', Fac.drones[1].length === 0 && Fac.hands[1].length === h0 + 3);
}

// 3. 事件：每個選項都能選（不會出錯），選過不能再選
{
  const EV = loadGame().vm('EVENTS');
  for (const id of Object.keys(EV)) EV[id].opts.forEach((o, n) => {
    const { G, Fac } = start(['blade', 'alch']);
    Fac.parts = 20; Fac.event = { id, done: -1 };
    G.facOp(1, { k: 'event', n });
    const again = G.facOp(2, { k: 'event', n: 0 });
    ok(`事件 ${EV[id].name}：${o.text}`, Fac.event.done === n && !again && Fac.hands[1].every(m => m && m.k && m.id));
  });
}

// 4. 打倒蟲母 → 第 2 章：子機上限 3 台、先給機體；最後的王打倒就贏
{
  const { G, W, Fac } = start();
  G.facOp(1, { k: 'ready', v: true });
  G.jumpToBoss(); step(G, 0.3);
  ok('跳到第 1 章的王：蟲母', W.boss && W.boss.kind === 'mother');
  W.boss.hp = 0; step(G, 3);
  ok('打倒第 1 章的王：回工廠進第 2 章', W.mode === 'factory' && Fac.ch === 1 && Fac.maxDrones() === 3 && !W.result);
  ok('第 2 章第一個獎勵是機體', Fac.offers[1] && Fac.offers[1].every(m => m.k === 'body'));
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
  G.vm('Fac').ch = 1;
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
