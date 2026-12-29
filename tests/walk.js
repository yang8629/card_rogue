// 走路頂到石頭角會不會滑過去（sim.js slipBy）：在每種房間裡八個方向直走，停住時旁邊挪 24 以內過得去的要接近 0：node walk.js [局數]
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
  return { walks, stuck, hist, inRock, near: (hist['1-8'] || 0) + (hist['9-24'] || 0) };
}
for (const [n, d] of [['走路', 0], ['衝刺', 1]]) { const q = run(d); ok(`${n}：挪 24 以內過得去的不會停住（沒開的門不算）`, q.near <= q.walks * 0.002 && q.hist['真的牆'] > 0, `${q.walks} 次，停住 ${JSON.stringify(q.hist)}`); ok(`${n}：不會滑進石頭裡`, q.inRock === 0, q.inRock); }
console.log(bad ? `沒過 ${bad} 項` : '全部通過'); process.exit(bad ? 1 : 0);
