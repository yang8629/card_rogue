// 走路頂到石頭角會不會滑過去（sim.js slipBy）：在每種房間裡八個方向直走，停住時旁邊挪 40 以內過得去的要接近 0：node walk.js [局數]
'use strict';
const { loadGame, pickFirst } = require('./load');
const G = loadGame(), DT = 1 / 60, tileHit = G.vm('tileHit'), roomOrg = G.vm('roomOrg'), solids = G.vm('solids'), A = G.vm('A'), step = G.vm('stepPlayer'); let bad = 0, seed = 7;
G.vm('Math').random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };   // 每次都走一樣的路
const ok = (n, v, info) => { console.log(`${v ? '✓' : '✗'} ${n}${info != null ? '　' + info : ''}`); if (!v) bad++; };
const rnd = G.vm('Math').random;
function run(dash) {
  let walks = 0, stuck = 0, inRock = 0; const hist = {};
  for (let k = 0; k < (+process.argv[2] || 6); k++) {
    G.worldStart([{ slot: 1, name: 'p', char: 'great' }]); pickFirst(G); G.Run.order.forEach(s => { G.Run.offers[s] = []; }); const p = G.W.players[0];
    for (const room of G.Run.rooms) {
      if (room.secret) continue; room.done = 1; room.seen = 1; const O = roomOrg(room), S = solids(room.id);
      const B = G.vm('walkBoxes'), free = (x, y) => (p.room !== room.id || B(p).some(b => x >= b[0] - 0.5 && x <= b[2] + 0.5 && y >= b[1] - 0.5 && y <= b[3] + 0.5)) && !tileHit(x, y, 15.5) && S.every(o => Math.hypot(x - o[0], y - o[1]) >= o[2] + 15.5);
      for (let n = 0; n < 40; n++) {
        const x = O.x + 40 + rnd() * (A.w - 80), y = O.y + 40 + rnd() * (A.h - 80); if (!free(x, y)) continue;
        const a = Math.floor(rnd() * 8) * Math.PI / 4, mx = Math.cos(a), my = Math.sin(a); Object.assign(p, { room: room.id, x, y, kx: 0, ky: 0, act: null, dashT: 0, dashCd: 0, askT: 1e9 }); walks++;
        for (let f = 0; f < (dash ? 9 : 180); f++) {
          const x0 = p.x, y0 = p.y; step(p, { mx, my, aim: a, ax: 0, ay: 0, dash: dash && f === 0 }, DT); if (p.room !== room.id) break; if (tileHit(p.x, p.y, 14.5)) inRock++;
          if (Math.hypot(p.x - x0, p.y - y0) < Math.hypot(p.vx, p.vy) * DT * 0.25) {
            let best = 99; for (let s = 1; s <= 40 && best > 40; s++) for (const g of [-1, 1]) { const nx = p.x - my * s * g, ny = p.y + mx * s * g; let go = free(nx, ny); for (let q = 4; go && q <= 40; q += 4) go = free(nx + mx * q, ny + my * q); if (go) { best = s; break; } }
            stuck++; const b = best <= 8 ? '1-8' : best <= 24 ? '9-24' : best <= 40 ? '25-40' : '真的牆'; hist[b] = (hist[b] || 0) + 1; break;
          }
        }
      }
    }
  }
  return { walks, stuck, hist, inRock, near: (hist['1-8'] || 0) + (hist['9-24'] || 0) + (hist['25-40'] || 0) };
}
for (const [n, d] of [['走路', 0], ['衝刺', 1]]) { const q = run(d); ok(`${n}：挪 40 以內過得去的不會停住（沒開的門不算）`, q.near <= q.walks * 0.002 && q.hist['真的牆'] > 0, `${q.walks} 次，停住 ${JSON.stringify(q.hist)}`); ok(`${n}：不會滑進石頭裡`, q.inRock === 0, q.inRock); }
// 通路裡（房間跟房間中間）：直走、斜走
{
  const MT = G.vm('MT'), WB = G.vm('walkBoxes'), H = { 直走: { n: 0, near: 0, wall: 0 }, 斜走: { n: 0, near: 0, wall: 0 } }; let inRock = 0;
  for (let k = 0; k < (+process.argv[2] || 6); k++) {
    G.worldStart([{ slot: 1, name: 'p', char: 'great' }]); pickFirst(G); G.Run.order.forEach(s => { G.Run.offers[s] = []; }); const p = G.W.players[0], T = G.vm('terrain')(), cells = [];
    for (const r of G.Run.rooms) Object.assign(r, { done: 1, seen: 1, cleared: 1, step: 9 }, r.hidden ? { revealed: 1 } : {}); G.W.room = null; for (let q = 0; q < T.g.length; q++) if (T.g[q] && T.pas[q] >= 0) cells.push(q);
    const inB = (x, y) => WB(p).some(b => x >= b[0] - 0.5 && x <= b[2] + 0.5 && y >= b[1] - 0.5 && y <= b[3] + 0.5), free = (x, y) => inB(x, y) && !tileHit(x, y, 15.5) && solids(p.room).every(o => Math.hypot(x - o[0], y - o[1]) >= o[2] + 15.5);
    for (let n = 0; n < 400; n++) {
      const q = cells[Math.floor(rnd() * cells.length)], x = (T.ox + q % T.W + rnd()) * MT, y = (T.oy + Math.floor(q / T.W) + rnd()) * MT, d = Math.floor(rnd() * 8), a = d * Math.PI / 4, mx = Math.cos(a), my = Math.sin(a), h = H[d % 2 ? '斜走' : '直走'];
      const near = G.Run.rooms.map(r => [Math.hypot(G.vm('roomMid')(r).x - x, G.vm('roomMid')(r).y - y), r.id]).sort((u, v) => u[0] - v[0])[0][1]; Object.assign(p, { room: near, x, y, kx: 0, ky: 0, act: null, dashT: 0, dashCd: 0, askT: 1e9 }); if (!free(x, y)) continue; h.n++;
      for (let f = 0; f < 150; f++) {
        const x0 = p.x, y0 = p.y; step(p, { mx, my, aim: a, ax: 0, ay: 0 }, DT); if (tileHit(p.x, p.y, 14.5)) inRock++; if (Math.hypot(p.x - x0, p.y - y0) >= Math.hypot(p.vx, p.vy) * DT * 0.25) continue;
        if (!inB(p.x + mx * 3, p.y + my * 3)) { h.n--; break; }   // 走到這間能走的盡頭（換房間那一步這裡不跑）
        let hit = 0; for (let s = 1; s <= 40 && !hit; s++) for (const g of [-1, 1]) { const nx = p.x - my * s * g, ny = p.y + mx * s * g; let go = free(nx, ny); for (let q = 4; go && q <= 40; q += 4) go = free(nx + mx * q, ny + my * q); if (go) hit = 1; } h[hit ? 'near' : 'wall']++; break;
      }
    }
  }
  for (const [n, h] of Object.entries(H)) ok(`通路${n}：挪 40 以內過得去的不會停住`, h.near <= h.n * 0.005 && h.wall > 0, JSON.stringify(h)); ok('通路：不會滑進石頭裡', inRock === 0, inRock);
}
console.log(bad ? `沒過 ${bad} 項` : '全部通過'); process.exit(bad ? 1 : 0);
