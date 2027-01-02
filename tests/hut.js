// 小屋的規則（js/hut.js）：走得到每樣東西、站門口倒數、換角色和變強當場變、有人加入離開不影響別人、打假人、不會受傷沒有魂
//   node hut.js
'use strict';
const { loadGame } = require('./load');
let bad = 0;
const ok = (name, cond, info = '') => { if (!cond) bad++; console.log(`${cond ? '✓' : '✗'} ${name}${info !== '' ? '　' + info : ''}`); };
const man = (slot, char, meta, grade) => ({ slot, name: 'p' + slot, char, meta, grade }), D = 1 / 60;
const mk = (...R) => { const G = loadGame(); G.vm('hutStart')(R, {}); G.go = 0; G.W.onDepart = () => { G.go++; }; return Object.assign(G, { step: s => { for (let i = 0; i < Math.round(s * 60); i++) G.worldUpdate(D); }, near: p => (t => t && t.k + (t.id ? ':' + t.id : ''))(G.vm('hutNear')(p)), put: (p, x, y) => { const q = G.vm('inRoom')(G.Run.rooms[0], x, y); p.x = q.x; p.y = q.y; } }); };
{
  const G = mk(man(1, 'blade')), { W, Run } = G, p = W.players[0], T = G.vm('hutThings')(), keep = G.vm('keepOnFloor');
  ok('小屋：只有一間、沒有門沒有怪、三選一不會跳出來', Run.rooms.length === 1 && Run.rooms[0].kind === 'hut' && !Object.keys(Run.rooms[0].doors).length && !W.enemies.length && !Run.offers[1].length && W.dummies.length === 1);
  const off = T.filter(t => { const q = G.vm('inRoom')(Run.rooms[0], t.x, t.y + 25), c = G.vm('clampTo')(Run.rooms[0], q.x, q.y, p.r); return Math.hypot(c.x - q.x, c.y - q.y) > 2; }); ok('每樣東西前面都站得到人', !off.length, off.map(t => t.k + (t.id || '')).join());
  const miss = T.filter(t => { G.put(p, t.x, t.y + (t.id ? 0 : 25)); return G.near(p) !== t.k + (t.id ? ':' + t.id : ''); }); ok('站在每樣東西前面：認得出是哪一樣（不會被旁邊的搶走）', !miss.length, miss.map(t => t.k + (t.id || '')).join());
  ok('遺物架 23 格，帶得走的、要掀開的一格一個', T.filter(t => t.k === 'relic').length === 23 && G.vm('SHELF_IDS').length === 23 && G.RELIC_IDS.every(id => G.vm('SHELF_IDS').includes(id) || (G.RELICS[id].king && !G.RELICS[id].lock)));
  // 屋子三個階段（東西越來越多）：從出生點走得到每樣東西前面；紅毯一路沒東西；門邊、出生點站四個人都不卡
  for (const lv of [0, 5, 24]) {
    Run.hut.look = { up: {}, lv }; const S = G.vm('hutSolid')(), r = p.r, room = Run.rooms[0], o = G.vm('inRoom')(room, 0, 0), free = (x, y) => x > 280 + r && x < 1320 - r && y > 240 && y < 720 - r && !S.some(c => Math.hypot(c[0] - o.x - x, c[1] - o.y - y) < c[2] + r);
    const seen = new Set(), key = (x, y) => x + ',' + y, q = [[800, 490]]; seen.add('800,490'); while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of [[10, 0], [-10, 0], [0, 10], [0, -10]]) { const k = key(x + dx, y + dy); if (!seen.has(k) && free(x + dx, y + dy)) { seen.add(k); q.push([x + dx, y + dy]); } } }
    const spots = [...seen].map(k => k.split(',').map(Number)), at = new Set(); for (const [x, y] of spots) { p.x = o.x + x; p.y = o.y + y; const n = G.near(p); if (n) at.add(n); }
    const lost = T.map(t => t.k + (t.id ? ':' + t.id : '')).filter(k => !at.has(k)); ok(`階段 ${G.vm('hutStage')()}：走得到每樣東西`, !lost.length, `擋路 ${S.length} 個圓${lost.length ? '；走不到 ' + lost.join() : ''}`);
    let block = 0; for (let y = 250; y <= 500; y += 5) for (let x = 757 + r; x <= 843 - r; x += 5) if (!free(x, y)) block++; const stand = [490, 370].every(y => [-1.5, -0.5, 0.5, 1.5].every(i => free(800 + i * 24, y))); ok(`階段 ${G.vm('hutStage')()}：紅毯沒被擋、四個人都站得下`, !block && stand, block || '');
  }
  Run.hut.look = {};
  G.put(p, ...G.vm('HUT').spawn); ok('一出來什麼都沒碰到、面對大門', !G.near(p) && Math.abs(p.aim + Math.PI / 2) < 1e-6);
  G.step(1); ok('不站門口不會開始', !G.go); G.put(p, 800, 230); G.step(0.3); ok('單人站門口 0.4 秒開始', !G.go && (G.step(0.2), G.go === 1));
  p.hp = 5; p.inv = 0; G.vm('hurtPlayer')(p, 999, { x: p.x, y: p.y, type: 'mite' }, 'mite'); ok('小屋裡不會死', p.hp >= 1 && !p.down);
  const d = W.dummies[0]; G.vm('hitEnemy')(d, 30, 1); ok('假人打得到、跳每秒傷害、不算進統計', (G.step(0.5), d.dps[1] > 0) && !W.stats[1].dmg);
}
{
  const G = mk(man(1, 'blade'), man(2, 'great')), { W, Run } = G, [a, b] = W.players;
  G.put(a, 800, 230); G.step(4); ok('多人：只有一個人在門口不會開始', !G.go && W.hutT === 0);
  G.put(b, 830, 230); G.step(2); ok('都到了倒數 2.5 秒', !G.go && W.hutT > 1.9 && (G.step(0.7), G.go === 1));
  G.step(0.5); G.put(b, 800, 500); G.step(0.1); ok('有人走開就重新數', W.hutT === 0);
}
{
  const G = mk(man(1, 'blade'), man(2, 'great')), { W, Run } = G, sync = G.vm('hutSync'), a = W.players[0]; G.put(a, 600, 600); a.pile = [1]; const at = [a.x, a.y];
  const b0 = W.players[1], bp = [b0.x, b0.y]; sync([man(1, 'blade'), man(2, 'alch')]);
  ok('隊友換角色：當場變、站原地、血和牌照新的；我不受影響', W.players[0] === a && a.pile.length === 1 && a.x === at[0] && W.players[1].char === 'alch' && W.players[1].x === bp[0] && W.players[1].y === bp[1] && Run.chars[2] === 'alch' && W.players[1].hp === G.CHARS.alch.hp && Run.decks[2][0].id === G.CHARS.alch.basic);
  sync([man(1, 'blade', { hp: 2 }), man(2, 'alch')]); ok('變強：自己的血馬上變多，隊友補到一半', W.players[0] === a && a.maxhp === Math.round(G.CHARS.blade.hp * 1.2) && a.hp === a.maxhp && W.players[1].maxhp === Math.round(G.CHARS.alch.hp * 1.1) && a.x === at[0]);
  sync([man(1, 'blade'), man(2, 'alch')]); ok('退掉：血變回來', a.maxhp === G.CHARS.blade.hp);
  sync([man(1, 'blade', { lv: 9, s2: 1, relic: 'coffin' }), man(2, 'alch')]); ok('第二種開局、帶遺物：小屋裡的牌和血就是進去會有的', Run.decks[1].length === 3 && Run.relics[1][0] === 'coffin' && a.maxhp === G.CHARS.blade.hp + 25);
  sync([man(1, 'blade'), man(2, 'alch'), man(3, 'guard')]); const c = W.players[2], q = G.vm('inRoom')(Run.rooms[0], 800, 360); ok('中途加入：站在門邊、別人不動', W.players.length === 3 && Math.hypot(c.x - q.x, c.y - q.y) < 100 && W.players[0] === a && !!W.stats[3] && Run.order.join() === '1,2,3');
  sync([man(1, 'blade'), man(3, 'guard')]); ok('有人離開：剩下的照常', W.players.length === 2 && W.players[1] === c && (G.step(0.2), true));
  sync([man(1, 'blade', { top: 3 }, 9), man(3, 'guard')]); ok('難度：夾在開過的最高', Run.hut.grade === 3 && Run.hut.top === 3 && Run.grade === 0);
  G.worldStart([man(1, 'blade', { top: 3 }, 2)]); ok('出發：小屋收掉、難度帶進去', !Run.hut && Run.grade === 2 && Run.rooms.length > 5 && !Run.souls);
}
console.log(bad ? `沒過 ${bad} 項` : '全部通過');
process.exit(bad ? 1 : 0);
