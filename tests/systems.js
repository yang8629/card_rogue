// 系統的檢查：地圖、走門（多人倒數、剛進來不會彈回去）、戰鬥房關門、清完拿金幣和獎勵、房間的東西每人各用各的、
//   休息、商店、密室、王房開洞往下一層、最後的王打倒就贏、鑽地、爆屍、墓穴蜘蛛
//   node systems.js（牌、特性、遺物本身在 cards.js）
'use strict';
const { loadGame } = require('./load');
let bad = 0;
const ok = (name, cond, info = '') => { if (!cond) bad++; console.log(`${cond ? '✓' : '✗'} ${name}${info ? '　' + info : ''}`); };
const step = (G, sec) => { for (let i = 0; i < sec * 60; i++) G.worldUpdate(1 / 60); };

function start(team = ['blade']) {
  const G = loadGame(), { W, Run } = G;
  G.worldStart(team.map((c, i) => ({ slot: i + 1, name: c, char: c })));
  return { G, W, Run };
}
// 全隊進某一種房間（測試用：直接站進去）
const goto = (G, kind) => { const r = G.Run.rooms.find(x => x.kind === kind); for (const p of G.W.players) G.enterRoom(p, r.id, null); return r; };
const cur = (G, i = 0) => G.roomOf(G.W.players[i]);
// 把正在打的那間打完：一直殺光、跑流程，直到沒有房間在打
function clear(G) { const { W } = G; for (let i = 0; i < 1200 && W.room != null; i++) { for (const e of W.enemies) { e.hp = 0; e.dead = true; } W.pending = []; G.worldUpdate(1 / 60); } }
// 讓打架那間停在「出怪前」（測試自己放怪，不讓流程出怪或清完）
function hold(G) { const { W } = G, r = G.fightRoom(); r.step = G.ROOM_FLOW[r.kind].indexOf('intro'); W.stepOn = true; W.stepT = -1e9; W.enemies = []; W.pending = []; }

// 1. 地圖：每層的房間數、全部走得到、起點隔壁有戰鬥房、王房是死路、密室只有一個門（從旁邊那間的裂牆進去）
{
  let badMap = 0, deadEnd = 0, info = '';
  for (let i = 0; i < 40; i++) {
    const { G, Run } = start(), R = Run.rooms, want = Object.values(G.CFG.FLOOR.rooms).reduce((a, b) => a + b, 0) + 3;
    const seen = new Set([0]), q = [0];
    while (q.length) for (const id of Object.values(R[q.shift()].doors)) if (!seen.has(id)) { seen.add(id); q.push(id); }
    const boss = R.find(r => r.kind === 'boss'), sec = R.find(r => r.kind === 'secret'), from = sec && R.find(r => r.hidden && r.doors[r.hidden] === sec.id);
    const firstFight = Object.values(R[0].doors).some(id => R[id].kind === 'fight');
    if (R.length !== want || seen.size !== R.length || !boss || !firstFight || !sec || Object.keys(sec.doors).length !== 1 || !from) { badMap++; info = JSON.stringify(R.map(r => r.kind)); }
    if (Object.keys(boss.doors).length === 1) deadEnd++;
  }
  ok('地圖：房間數對、全部走得到、起點隔壁有戰鬥房、有密室', badMap === 0, info);
  ok('王房大多是死路', deadEnd >= 30, `${deadEnd}/40`);
}

// 2. 走門（一層是連起來的）：從門口往外走過走道，踏進隔壁就換到那間、位置接著走道（不傳送、不重擺）；隊友留在原地；剛進來一秒內不會又被判走門
{
  const { G, W } = start(['blade', 'guard']), p = W.players[0], q = W.players[1], r0 = cur(G);
  const d = G.openDoors(r0)[0], to = r0.doors[d], dp = G.doorPos(d), [dx, dy] = G.vm('DIRS')[d];
  p.x = dp.x - dx * 40; p.y = dp.y - dy * 40;
  step(G, 1.1);   // 開局一秒內不理會
  const walk = () => { for (let i = 0; i < 150 && p.room === r0.id; i++) { G.stepPlayer(p, { mx: dx, my: dy, aim: 0, ax: p.x, ay: p.y }, 1 / 60); G.worldUpdate(1 / 60); } };
  walk();
  const opp = { n: 's', s: 'n', w: 'e', e: 'w' }[d], ep = G.doorPos(opp);
  ok('往門外一直走：走過走道就到隔壁、站在對面的門口；隊友還在原本那間', p.room === to && q.room === r0.id && !p.go && Math.hypot(p.x - ep.x, p.y - ep.y) < 80, `${p.room}/${q.room} 離門口 ${Math.round(Math.hypot(p.x - ep.x, p.y - ep.y))}`);
  // 門旁邊的牆走不出去
  const S3 = start(['blade']), p3 = S3.W.players[0], r3 = cur(S3.G), d3 = S3.G.openDoors(r3)[0], dp3 = S3.G.doorPos(d3), [ex, ey] = S3.G.vm('DIRS')[d3];
  p3.x = dp3.x + ey * 300 - ex * 40; p3.y = dp3.y + ex * 300 - ey * 40;   // 門旁邊 300
  for (let i = 0; i < 60; i++) S3.G.stepPlayer(p3, { mx: ex, my: ey, aim: 0, ax: 0, ay: 0 }, 1 / 60);
  ok('門旁邊是牆：走不出房間', p3.x >= 0 && p3.x <= S3.G.vm('A').w && p3.y >= 0 && p3.y <= S3.G.vm('A').h, `${Math.round(p3.x)},${Math.round(p3.y)}`);
  // 剛進來一秒內站在門口不算（新開一局：上面 1P 可能走進戰鬥房開打了，別的戰鬥房會進不去）
  const S2 = start(['blade', 'guard']), q2 = S2.W.players[1], calmRoom = goto(S2.G, 'chest');
  const d2 = S2.G.openDoors(calmRoom).find(x => S2.G.canEnter(S2.Run.rooms[calmRoom.doors[x]])), dp2 = S2.G.doorPos(d2);
  const e2 = S2.G.vm('doorEnd')(d2), at2 = { k: 'door', d: d2, x: e2.x, y: e2.y };
  S2.G.applyAct(q2, at2);
  const early = q2.room === calmRoom.id;
  step(S2.G, 1.05); S2.G.applyAct(q2, at2);
  ok('剛進來一秒內不理會走門，一秒後才算', early && q2.room !== calmRoom.id);
}

// 3. 戰鬥房：門關著；打完全隊拿金幣（不在房間裡的也有）、房間裡倒地的站起來、門打開
{
  const { G, W, Run } = start(['blade', 'alch']), r = goto(G, 'fight'), p = W.players[0];
  step(G, 1.5);
  ok('戰鬥房進去有蟲、不平靜', W.enemies.length > 0 && !G.roomCalm(r) && W.room === r.id);
  const d = G.openDoors(r)[0], dp = G.doorPos(d); p.x = dp.x; p.y = dp.y;
  G.applyAct(p, { k: 'door', d });
  ok('打仗中走不出門', !p.go);
  ok('打仗中不能整理牌組', !G.runOp(1, { k: 'order', u: Run.decks[1].map(c => c.u).reverse() }));
  W.players[1].down = true; W.players[1].hp = 0;
  clear(G);
  ok('清完：門開、每人拿金幣', r.cleared && Run.gold[1] === G.CFG.RUN.gold.fight && Run.gold[2] === G.CFG.RUN.gold.fight);
  ok('清完：倒地的人站起來', !W.players[1].down && W.players[1].hp > 0);
  // 打完房間不給牌，牌從升級來（第 20 段）
  ok('戰鬥房打完沒有牌可以拿（還沒升級）', Run.lv === 0 && !Run.offers[1].some(o => o.k === 'card'), `Lv ${Run.lv} 經驗 ${Run.xp.toFixed(1)}`);
}

// 4. 寶箱：每人自己開、各拿各的三選一；選了加進牌組；開過不能再開
{
  const { G, W, Run } = start(['blade', 'alch']);
  goto(G, 'chest');
  ok('寶箱：1P 打開拿到三選一', G.runOp(1, { k: 'open' }) && Run.offers[1].length === 1 && Run.offers[1][0].list.length === G.CFG.RUN.offer);
  ok('寶箱：開過不能再開', !G.runOp(1, { k: 'open' }));
  ok('寶箱：2P 還能開，拿到的是祕術師的牌', G.runOp(2, { k: 'open' }) && Run.offers[2][0].list.every(c => G.CHARS.alch.pool.includes(c.id)));
  const c = Run.offers[1][0].list[1], n0 = Run.decks[1].length;
  ok('選第二張：加進牌組、獎勵消失', G.runOp(1, { k: 'pick', n: 0, c: 1 }) && Run.decks[1].length === n0 + 1 && Run.decks[1].includes(c) && !Run.offers[1].length);
  ok('不拿：獎勵消失、牌組不變', G.runOp(2, { k: 'pick', n: 0, c: -1 }) && !Run.offers[2].length && Run.decks[2].length === G.CHARS.alch.start.reduce((t, [, n]) => t + n, 0));
}

// 5. 休息：回血或刪牌（每人一次）；牌組不能少於下限
{
  const { G, W, Run } = start(['blade', 'guard']);
  goto(G, 'rest');
  W.players[0].hp = 20;
  ok('休息：回血', G.runOp(1, { k: 'rest', v: 'heal' }) && W.players[0].hp > 20);
  ok('休息：每人一次', !G.runOp(1, { k: 'rest', v: 'heal' }));
  const n0 = Run.decks[2].length;
  ok('休息：刪一張牌', G.runOp(2, { k: 'rest', v: 'remove', u: Run.decks[2][0].u }) && Run.decks[2].length === n0 - 1);
  const S2 = start(); goto(S2.G, 'rest'); S2.Run.decks[1].length = S2.G.CFG.DECK.min;
  ok('牌組到下限就不能刪', !S2.G.runOp(1, { k: 'rest', v: 'remove', u: S2.Run.decks[1][0].u }));
}

// 6. 商店：每人自己的貨、用自己的金幣；買牌、刪牌；不能融合
{
  const { G, W, Run } = start(['blade', 'alch']), r = goto(G, 'shop'), P = G.CFG.RUN.price;
  ok('商店：每人自己的貨（祕術師的是祕術師的牌）', Run.shops[r.id][1].length === G.CFG.RUN.shopCards && Run.shops[r.id][2].every(it => G.CHARS.alch.pool.includes(it.c.id)));
  ok('沒錢買不了', !G.runOp(1, { k: 'buy', n: 0 }));
  Run.gold[1] = 200;
  const n0 = Run.decks[1].length;
  ok('買牌：扣自己的金幣、加進牌組、賣掉的不能再買', G.runOp(1, { k: 'buy', n: 0 }) && Run.gold[1] === 200 - P.card && Run.decks[1].length === n0 + 1 && !G.runOp(1, { k: 'buy', n: 0 }) && Run.gold[2] === 0);
  ok('刪牌：扣錢', G.runOp(1, { k: 'remove', u: Run.decks[1][0].u }) && Run.gold[1] === 200 - P.card - P.remove);
  Run.decks[1].push(G.makeCard('toss'));
  const m = Run.decks[1].find(c => c.id === 'slash'), g = Run.gold[1], n1 = Run.decks[1].length;
  ok('商店不能融合（有錢也不行）', !G.runOp(1, { k: 'fuse', u: [m.u, Run.decks[1].find(c => c.id === 'toss').u] }) && Run.gold[1] === g && Run.decks[1].length === n1 && !m.tr.includes('fly'));
}

// 7. 多人之間不能送牌
{
  const { G, Run } = start(['blade', 'blade']);
  ok('沒有送牌這個操作', !G.RUN_OPS.give && !G.runOp(1, { k: 'give', u: Run.decks[1][0].u, to: 2 }));
}

// 8. 密室：對著裂牆揮刀打開（要站得夠近）；裡面每人選遺物
{
  const { G, W, Run } = start(['blade', 'guard']), r = Run.rooms.find(x => x.hidden), p = W.players[0];
  for (const q of W.players) G.enterRoom(q, r.id, null);
  clear(G);
  ok('密室的門打開前走不了', !G.openDoors(r).includes(r.hidden));
  p.x = 800; p.y = 500; G.applyAct(p, { k: 'crack' });
  const dp = G.doorPos(r.hidden);
  const far = !r.revealed;
  p.x = Math.min(Math.max(dp.x, 60), 1540); p.y = Math.min(Math.max(dp.y, 60), 940); G.applyAct(p, { k: 'crack' });
  ok('站太遠打不開、站在裂牆旁邊打得開', far && r.revealed && G.openDoors(r).includes(r.hidden));
  goto(G, 'secret');
  // 裂牆那間如果是戰鬥房，打完的選牌會排在前面：找遺物那一個
  const rel = slot => Run.offers[slot].findIndex(o => o.k === 'relic');
  ok('密室：每人自己選遺物', G.runOp(1, { k: 'open' }) && G.runOp(2, { k: 'open' }) && rel(1) >= 0 && rel(2) >= 0);
  const n = rel(1), id = Run.offers[1][n].list[0];
  ok('拿遺物', G.runOp(1, { k: 'pick', n, c: 0 }) && Run.relics[1].includes(id));
}

// 9. 王房：蟲母打倒 → 中間開洞、拿遺物 → 跳進洞往第 2 層 → 鑽地巨蟲打倒就贏
{
  const { G, W, Run } = start(['blade', 'alch']);
  const r = goto(G, 'boss'); step(G, 1.5);
  ok('第 1 層的王：蟲母', W.boss && W.boss.kind === 'mother');
  W.boss.hp = 0; step(G, 0.2); clear(G);
  ok('打倒蟲母：房間清完、中間開洞、每人拿遺物', r.cleared && r.stairs && !W.result && Run.offers[1].some(o => o.k === 'relic'));
  const p = W.players[0]; p.x = 800; p.y = 500;
  G.runOp(1, { k: 'pick', n: Run.offers[1].findIndex(o => o.k === 'relic'), c: 0 });   // 跳洞的人要先選完（第 19 段）；2P 沒選的跟著到下一層
  G.applyAct(p, { k: 'down' }); step(G, G.CFG.RUN.doorWait + 0.2);
  ok('跳進洞：全隊到第 2 層、新的地圖、牌組和遺物留著、隊友沒選的獎勵還在', Run.floor === 1 && W.players.every(q => q.room === 0) && cur(G).kind === 'start' && Run.decks[1].length === G.CHARS.blade.start.reduce((t, [, n]) => t + n, 0) && Run.relics[1].length === 1 && Run.offers[2].length > 0);
  goto(G, 'boss'); step(G, 1.5);
  ok('第 2 層的王：鑽地巨蟲', W.boss && W.boss.kind === 'worm');
  W.boss.hp = 0; step(G, 0.1);
  ok('打倒最後的王就贏', W.result && W.result.win);
}

// 10. 鑽地巨蟲鑽到地下時打不到
{
  const { G, W, Run } = start();
  Run.floor = 1; goto(G, 'boss'); step(G, 1.5);
  const b = W.boss;
  b.m = Object.assign({ id: 'burrow' }, G.BOSSES.worm.moves.burrow.start(b, W.players[0]));
  ok('鑽地時不算敵人', b.under && !G.allEnemies().includes(b));
  W.players[0].inv = 99; step(G, 1.5);
  ok('鑽出來後又能打', !b.under && G.allEnemies().includes(b));
  W.boss.m = null; W.boss.cd = 99;
  for (const id of Object.keys(G.BOSSES.worm.moves)) { b.phase = 2; b.m = Object.assign({ id }, G.BOSSES.worm.moves[id].start(b, W.players[0])); step(G, 4); }
  ok('鑽地巨蟲每招都跑得完', !b.m || b.m.t < 4);
}

// 11. 爆屍：靠近會炸、炸完自己死；墓穴蜘蛛：跳到玩家身邊
{
  const { G, W } = start();
  goto(G, 'fight');
  hold(G);
  const p = W.players[0]; p.x = 600; p.y = 500;
  const bm = G.vm('spawnEnemy')('bomber', 700, 500); bm.spawnT = 0;
  const hp0 = p.hp; p.inv = 0;
  step(G, 1.6);
  ok('爆屍炸到玩家、自己死掉', bm.dead && p.hp < hp0, `玩家 ${hp0}→${Math.round(p.hp)}`);
  const lp = G.vm('spawnEnemy')('leaper', 900, 500); lp.spawnT = 0; lp.cd = 0;
  const d0 = G.dist(lp, p);
  step(G, 1.2);
  ok('墓穴蜘蛛跳過來', G.dist(lp, p) < d0 - 150, `距離 ${Math.round(d0)}→${Math.round(G.dist(lp, p))}`);
  // 骷髏盾兵：走路時慢慢轉向玩家；攻擊時（蓄力、揮、收招）不轉
  const turnIn = st => { const sh = G.vm('spawnEnemy')('shield', 1000, 500); sh.spawnT = 0; sh.a = Math.PI; sh.st = st; sh.t = 0; sh.cd = 9; p.x = 1000; p.y = 380; p.inv = 9; const a0 = sh.a; step(G, 0.25); const d = Math.abs(sh.a - a0); sh.dead = true; return d; };
  const walkTurn = turnIn('move'), windTurn = turnIn('wind');
  ok('骷髏盾兵走路時會轉、蓄力攻擊時不轉', walkTurn > 0.3 && windTurn === 0, `走路轉 ${walkTurn.toFixed(2)}、蓄力轉 ${windTurn.toFixed(2)}`);
}

// 12. 「幫隊友多打」只算玩家打的：爆屍炸到別人上過易傷的蟲不算（單人結算曾出現幫隊友多打 25）
{
  const { G, W } = start(['blade', 'guard']);
  goto(G, 'fight'); hold(G);
  const hit = slot => { const e = G.vm('spawnEnemy')('mite', 900, 500); Object.assign(e, { spawnT: 0, hp: 500, maxhp: 500, vuln: 3, vulnBy: 1 }); G.vm('hitEnemy')(e, 10, slot, {}); };
  const a0 = W.stats[1].assist; hit(0);
  const a1 = W.stats[1].assist; hit(2);
  ok('幫隊友多打：爆屍（不是玩家）炸的不算、隊友打的算', a1 === a0 && W.stats[1].assist > a1, `${a0} → ${a1} → ${Math.round(W.stats[1].assist)}`);
}

// 13. 換層回血（有／沒有各一次）；倒地的也站起來
{
  const run = heal => { const { G, W } = start(['blade', 'guard']); G.CFG.RUN.floorHeal = heal; W.players[0].hp = 10; Object.assign(W.players[1], { hp: 0, down: true }); G.vm('startFloor')(1); return W.players; };
  const [a, b] = run(0.5), [c, d] = run(0);
  ok('換層回血：回最大血量的一半、倒地的站起來', a.hp === 10 + a.maxhp * 0.5 && !b.down && b.hp === b.maxhp * 0.5, `${a.hp}／${b.hp}`);
  ok('換層回血：設成 0 就不回', c.hp === 10 && d.hp === 0, `${c.hp}／${d.hp}`);
}

// 14. 基本牌（斬、毒瓶、盾擊）不會出現在獎勵和商店
{
  let seen = 0;
  for (let i = 0; i < 30; i++) {
    const { G, Run } = start(['blade', 'alch', 'guard']);
    for (const s of [1, 2, 3]) { G.vm('addCardOffer')(s); const r = goto(G, 'shop');
      const ids = Run.offers[s].flatMap(o => o.list.map(c => c.id)).concat(Run.shops[r.id][s].map(it => it.c.id));
      if (ids.includes(G.CHARS[Run.chars[s]].basic)) seen++; }
  }
  ok('基本牌不當獎勵、不賣', seen === 0, `出現 ${seen} 次`);
}

// 16. 牌組照自己排的順序翻、翻完接回第一張；排順序（有／沒有）；改了順序從第一張重新開始；亂送的順序不收
{
  const { G, W, Run } = start(['blade']), p = W.players[0], draw = n => Array.from({ length: n }, () => G.vm('drawCard')(p).card.id).join(',');
  goto(G, 'rest');
  Run.decks[1] = ['slash', 'heavy', 'thrust'].map(id => G.makeCard(id)); p.pile = [];
  ok('照順序翻、翻完接回第一張', draw(4) === 'slash,heavy,thrust,slash', draw(0));
  const D = Run.decks[1], before = draw(1);
  ok('排順序：反過來排之後從新的第一張開始', G.runOp(1, { k: 'order', u: D.slice().reverse().map(c => c.u) }) && draw(3) === 'thrust,heavy,slash', `排之前下一張 ${before}`);
  const u = Run.decks[1].map(c => c.u);
  ok('排順序：少一張、多一張、重複、別人的牌都不收', !G.runOp(1, { k: 'order', u: u.slice(1) }) && !G.runOp(1, { k: 'order', u: u.concat(999) }) && !G.runOp(1, { k: 'order', u: [u[0], u[0], u[1]] }));
  ok('起始牌組 3 張', start(['blade', 'alch', 'guard']).Run.decks[2].length === 3);
}

// 15. 地圖傳送：走過的房間 → 只有自己倒數過去；沒進去過的、現在這間、倒數中、打仗中都不行
{
  const { G, W } = start(['blade', 'guard']), [p, q] = W.players;
  const shop = goto(G, 'shop'), rest = goto(G, 'rest'), unseen = G.Run.rooms.find(r => !r.seen && r.kind !== 'boss');
  ok('傳送：沒進去過的房間不行', !G.runOp(2, { k: 'warp', to: unseen.id }));
  ok('傳送：現在這間不行', !G.runOp(2, { k: 'warp', to: rest.id }));
  ok('傳送：走過的房間 → 自己開始倒數', G.runOp(2, { k: 'warp', to: shop.id }) && q.go && q.go.to === shop.id && !p.go);
  ok('傳送：倒數中不能再點', !G.runOp(2, { k: 'warp', to: 0 }));
  step(G, G.CFG.RUN.soloWait + 0.1);
  ok('傳送：時間到只有自己在那間、站在中間', q.room === shop.id && p.room === rest.id && Math.abs(q.x - G.CFG.ARENA.w / 2) < 100, `${q.room}/${p.room}`);
  const f = goto(G, 'fight'); step(G, 0.2);
  ok('傳送：打仗中不行', !G.roomCalm(f) && !G.runOp(1, { k: 'warp', to: shop.id }));
}

// 17. 一個人先進去打：同時只能在一間打架；精英／王房把全隊拉進來；一個人倒地就躺著；怪只打同一間的人
{
  const { G, W, Run } = start(['blade', 'guard']), [p, q] = W.players;
  const fights = Run.rooms.filter(r => r.kind === 'fight'), f1 = fights[0], f2 = fights[1], shop = Run.rooms.find(r => r.kind === 'shop');
  G.enterRoom(p, f1.id, null); G.enterRoom(q, shop.id, null);
  step(G, 1.5);
  ok('1P 一個人打戰鬥房，2P 在商店（商店平靜、可以買東西）', W.room === f1.id && G.roomCalm(shop) && G.runOp(2, { k: 'order', u: Run.decks[2].map(c => c.u).reverse() }));
  ok('有人在打：別的還沒打完的戰鬥房進不去', !G.canEnter(f2) && G.canEnter(f1) && G.canEnter(Run.rooms[0]));
  ok('怪的血照全隊人數算（不是房間裡的人數）', W.hpMul === 1 + G.CFG.HP_PER_PLAYER);
  const e = W.enemies[0]; e.spawnT = 0; Object.assign(q, { x: e.x, y: e.y }); const hp0 = q.hp;
  step(G, 1);
  ok('怪打不到在別間的人', q.hp === hp0);
  Object.assign(p, { down: true, hp: 0 });
  step(G, 1);
  ok('1P 一個人倒地：躺在房間裡、沒有輸（2P 還站著）', p.down && p.room === f1.id && W.mode === 'fight' && !W.result);
  // 2P 沒進來也有獎勵：另開一局，1P 一個人打完
  { const S = start(['blade', 'guard']), a = S.W.players[0], b = S.W.players[1], el = S.Run.rooms.find(r => r.kind === 'elite');
    S.G.ROOM_FLOW.elite = S.G.ROOM_FLOW.elite.filter(x => x !== 'pull');   // 不拉人，才測得到「不在房間裡」
    S.G.enterRoom(b, S.Run.rooms.find(r => r.kind === 'shop').id, null); S.G.enterRoom(a, el.id, null); step(S.G, 1.5); clear(S.G);
    ok('不在房間裡的隊友也拿到一樣的獎勵（金幣、遺物）', b.room !== el.id && S.Run.gold[2] === S.Run.gold[1] && S.Run.gold[2] > 0 && S.Run.offers[2].some(o => o.k === 'relic'), `${S.Run.gold[1]}/${S.Run.gold[2]}`); }
  G.enterRoom(q, f1.id, null);
  ok('2P 進來幫忙（可以進正在打的那間）', q.room === f1.id && W.room === f1.id);
  clear(G);
  ok('打完：房間裡倒地的站起來', !p.down && p.hp > 0);
  // 精英：1P 一進去，2P 被拉進來；到齊才出怪
  const el = Run.rooms.find(r => r.kind === 'elite');
  G.enterRoom(q, shop.id, null); G.enterRoom(p, el.id, null); step(G, 0.05);
  ok('1P 進精英房：2P 開始倒數被拉過去、還沒出怪', q.go && q.go.to === el.id && q.go.t > G.CFG.RUN.doorWait - 0.1 && !W.enemies.length);
  step(G, G.CFG.RUN.doorWait + 0.1);
  ok('倒數完全隊都在精英房', q.room === el.id && p.room === el.id);
  step(G, G.CFG.RUN.intro + 0.3);
  ok('到齊之後才出怪', W.enemies.length > 0);
}

// 18. 房間流程照表走：拿掉一步就少那一步（例：戰鬥房拿掉「給獎勵」→ 打完沒有金幣）
{
  const run = flow => { const { G, Run } = start(['blade']); if (flow) G.ROOM_FLOW.fight = flow; goto(G, 'fight'); step(G, 1.5); clear(G); return Run.gold[1]; };
  const full = run(null), noReward = run(['intro', 'waves', 'after', 'revive', 'open']);
  ok('流程表：有「reward」拿金幣、拿掉就沒有', full > 0 && noReward === 0, `${full} → ${noReward}`);
}

// 19. 還有獎勵沒選走不出去：
//   走到門口不走、叫選牌畫面跳出來；選了（或都不要）才能走。走門、地圖傳送、跳洞都一樣；有／沒有各一次
{
  const { G, W, Run } = start(['blade']), p = W.players[0], ev = [];
  W.onLocalFx = e => ev.push(e.k);
  const r = goto(G, 'chest'), shop = Run.rooms.find(x => x.kind === 'shop');
  shop.seen = 1;
  const d = G.openDoors(r).find(x => G.canEnter(Run.rooms[r.doors[x]])), dp = G.doorPos(d);
  step(G, 1.1);
  const A = G.vm('A'), clamp = G.vm('clamp');
  const [dx, dy] = G.vm('DIRS')[d], atDoor = () => { p.x = dp.x + dx * 150; p.y = dp.y + dy * 150; p.askT = 0; for (let i = 0; i < 60 && p.room === r.id; i++) G.stepPlayer(p, { mx: dx, my: dy, aim: 0, ax: p.x, ay: p.y }, 1 / 60); };   // 站在走道上往外走
  G.runOp(1, { k: 'open' });
  atDoor();
  ok('有獎勵沒選：走過門不出去、選牌畫面跳出來', Run.offers[1].length === 1 && p.room === r.id && ev.includes('pickFirst'));
  const e = G.vm('doorEnd')(d); G.applyAct(p, { k: 'door', d, x: e.x, y: e.y });
  ok('有獎勵沒選：房主也不讓走門、不能傳送', p.room === r.id && !G.runOp(1, { k: 'warp', to: shop.id }));
  G.runOp(1, { k: 'pick', n: 0, c: -1 });   // 都不要
  ev.length = 0; atDoor();
  ok('選完（都不要）：走過門就出去', !Run.offers[1].length && p.room !== r.id && !ev.includes('pickFirst'));
  // 洞：王房打完有遺物要選 → 跳不下去；選了才往下一層
  const S = start(['blade']), q = S.W.players[0], b = goto(S.G, 'boss');
  b.step = S.G.ROOM_FLOW.boss.length; b.stairs = 1; b.cleared = 1; S.W.room = null;
  S.G.vm('addRelicOffer')(1);
  S.G.applyAct(q, { k: 'down', x: S.G.vm('A').w / 2, y: S.G.vm('A').h / 2 });
  const blocked = !q.go;
  S.Run.offers[1] = [];
  S.G.applyAct(q, { k: 'down', x: S.G.vm('A').w / 2, y: S.G.vm('A').h / 2 });
  ok('有遺物沒選跳不下洞、選了才能跳', blocked && q.go && q.go.to === 'down');
}

// 20. 經驗：全隊一條；打死房間的怪拿經驗，滿了升級、每人排一個三選一拿牌
//   有／沒有：房間的怪有經驗、王生的沒有；人多怪多，但一間給的經驗一樣（照人數攤）
{
  const xpOfRoom = team => { const { G, Run } = start(team), r = goto(G, 'fight'); r.list = [['mite', 6], ['charger', 2]]; step(G, 1.5); const hit = G.vm('hitEnemy'); for (let i = 0; i < 1200 && G.W.room != null; i++) { for (const e of G.W.enemies) hit(e, 1e6, 1, { ignoreShield: 1 }); G.worldUpdate(1 / 60); } return +(Run.xp + [...Array(Run.lv).keys()].reduce((t, l) => t + G.vm('xpNeed')(l), 0)).toFixed(2); };
  const one = xpOfRoom(['blade']), three = xpOfRoom(['blade', 'alch', 'guard']);
  ok('打完一間拿經驗（屍蟲 ×6＋屍甲蟲 ×2＝12）；三人怪比較多、拿到的一樣', Math.abs(one - 12) < 0.01 && Math.abs(three - 12) < 0.6, `${one} / ${three}`);
  const { G, W, Run } = start(['blade', 'alch']), need = G.vm('xpNeed');
  goto(G, 'fight'); step(G, 1.5); hold(G);
  const kill = e => { e.hp = 1; G.vm('hitEnemy')(e, 99, 1, {}); };
  const spawn = G.vm('spawnEnemy'), e0 = spawn('mite', 300, 300);
  kill(e0);
  ok('王生的蟲（不是房間的）打死沒有經驗', Run.xp === 0);
  Run.xp = need(0) - 0.5; W.pending = ['mite']; G.vm('spawnBatch')(); kill(W.enemies[W.enemies.length - 1]);
  ok('經驗滿了升級：每人排一個三選一拿牌、經驗扣掉這級要的', Run.lv === 1 && Run.offers[1].filter(o => o.k === 'card').length === 1 && Run.offers[2].filter(o => o.k === 'card').length === 1 && Run.xp < need(1), `Lv ${Run.lv} 經驗 ${Run.xp.toFixed(2)}`);
  ok('下一級要的經驗比較多', need(1) > need(0));
}

console.log(bad ? `沒過 ${bad} 項` : '全部通過');
process.exit(bad ? 1 : 0);
