// 系統的檢查：開局選型、零件、商店、重抽、事件、第 2 章（換王）、鑽地、自爆蟲、跳蟲
//   node systems.js（打法型本身的規則在 types.js）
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

// 1. 開局：第一張一定是起始的型（只出這個角色打得出的型），再選一張隨機的；毒師不會出「追」「撞牆」
{
  const { G, Fac } = start();
  ok('開局第一次是三個型', Fac.offers[1].length === 3 && Fac.offers[1].every(c => c.k === 'lv'), Fac.offers[1].map(c => c.id).join());
  ok('開局選型不能重抽', !G.FAC_OPS.reroll(1));
  const t = Fac.offers[1][0].id;
  G.facOp(1, { k: 'pick', n: 0 });
  ok('選了就練那一型 Lv1', Fac.build[1].lv[t] === 1);
  ok('開局還能再選一張', Fac.offers[1] && Fac.left[1] === G.CFG.FAC.firstPicks - 1);
  let alchBad = 0;
  for (let i = 0; i < 30; i++) { const S = start(['alch']); for (const c of S.Fac.offers[1]) if (!G.CHARS.alch.types.includes(c.id)) alchBad++; S.G.facOp(1, { k: 'pick', n: 0 }); for (const c of S.Fac.offers[1]) if ((c.k === 'lv' && !G.CHARS.alch.types.includes(c.id)) || (c.k === 'bonus' && !G.BONUSES[c.id].ty.every(x => G.CHARS.alch.types.includes(x)))) alchBad++; }
  ok('毒師不會出打不出來的型和加成', alchBad === 0, `出錯 ${alchBad}`);
}

// 2. 打完戰鬥房拿零件；商店買卡、回血；重抽；加成不會重複
{
  const { G, W, Fac } = start();
  G.facOp(1, { k: 'pick', n: 0 }); G.facAuto(1);
  G.facOp(1, { k: 'ready', v: true });
  Fac.rooms[W.wave].type = 'fight';
  W.enemies = []; W.pending = []; W.started = true; W.waveT = 0;
  step(G, 0.2);
  ok('打完戰鬥房拿零件、拿卡', W.mode === 'factory' && Fac.parts === G.CFG.FAC.parts.fight && Fac.left[1] === G.ROOM_TYPES.fight.picks, `零件 ${Fac.parts}`);
  const o0 = JSON.stringify(Fac.offers[1]), p0 = Fac.parts;
  let diff = false;
  for (let i = 0; i < 2 && !diff; i++) { G.facOp(1, { k: 'reroll' }); diff = JSON.stringify(Fac.offers[1]) !== o0; }
  ok('重抽：花零件換選項', Fac.parts < p0 && diff);
  Fac.parts = 40;
  Fac.shop = G.vm('makeShop')();
  const B = Fac.build[1], n0 = JSON.stringify(B), it = Fac.shop[0];
  G.facOp(1, { k: 'buy', n: 0 });
  ok('商店買卡直接生效、扣零件', JSON.stringify(B) !== n0 && Fac.parts === 40 - it.cost, G.cardName(it.c, 'blade'));
  const p = W.players[0]; p.hp = 10;
  G.facOp(1, { k: 'buy', n: Fac.shop.length - 1 });
  ok('商店回血', p.hp > 10);
  B.bonus = Object.keys(G.BONUSES).slice(0, -1);
  let dup = 0;
  for (let i = 0; i < 40; i++) for (const c of G.vm('makeOffer')(1)) if (c.k === 'bonus' && B.bonus.includes(c.id)) dup++;
  ok('拿過的加成不會再出', dup === 0);
}

// 3. 事件：每個選項都能選（不會出錯），選過不能再選
{
  const EV = loadGame().vm('EVENTS');
  for (const id of Object.keys(EV)) EV[id].opts.forEach((o, n) => {
    const { G, Fac } = start(['blade', 'alch']);
    Fac.parts = 20; Fac.event = { id, done: -1 };
    G.facOp(1, { k: 'event', n });
    const again = G.facOp(2, { k: 'event', n: 0 });
    ok(`事件 ${EV[id].name}：${o.text}`, Fac.event.done === n && !again && !G.FAC_OPS.event(2, { n: 0 }));
  });
}

// 4. 打倒蟲母 → 第 2 章；最後的王打倒就贏
{
  const { G, W, Fac } = start();
  G.facAuto(1);
  G.facOp(1, { k: 'ready', v: true });
  G.jumpToBoss(); step(G, 0.3);
  ok('跳到第 1 章的王：蟲母', W.boss && W.boss.kind === 'mother');
  W.boss.hp = 0; step(G, 3);
  ok('打倒第 1 章的王：回工廠進第 2 章、拿卡', W.mode === 'factory' && Fac.ch === 1 && !W.result && Fac.offers[1]);
  G.facAuto(1);
  G.facOp(1, { k: 'ready', v: true });
  G.jumpToBoss(); step(G, 0.3);
  ok('第 2 章的王：鑽地巨蟲', W.boss && W.boss.kind === 'worm');
  W.boss.hp = 0; step(G, 0.1);
  ok('打倒最後的王就贏', W.result && W.result.win);
}

// 5. 鑽地巨蟲鑽到地下時打不到
{
  const { G, W } = start();
  G.facAuto(1); G.facOp(1, { k: 'ready', v: true });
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
  G.facAuto(1); G.facOp(1, { k: 'ready', v: true });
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
