// 融合組合的測試場地：每個角色牌池（含共用牌）裡所有融得起來的兩張，接口換成紅、藍、黃各試一次（拿牌時兩端顏色是隨機的），在一片木樁中間打一下
//   看：會不會出錯、第二段有沒有出手、有沒有多打到東西（沒融的同一張當對照）、黃的多出來的傷害跟第一段打中差幾幀（同一下＝很近）
//   node combos.js [角色代號]　（列出每種顏色幾組、有問題的組合；有出錯或第二段沒出手就 exit 1）
'use strict';
const { loadGame } = require('./load');
const DT = 1 / 60, ONLY = process.argv[2], GAP = 4, FIELD = 720;   // GAP：黃的多出來的傷害跟第一段打中差超過幾幀算「不是同一下」；FIELD：木樁鋪多遠

// 開一局、進一間戰鬥房（不出怪），玩家站在 (600, 500) 朝右，周圍一片打不死、不會動的木樁
function arena(ch) {
  const G = loadGame(), { W, Run } = G;
  G.worldStart([{ slot: 1, name: ch, char: ch }]);
  const r = Run.rooms.find(x => x.kind === 'fight'), gx = r.gx, gy = r.gy;
  for (const x of Run.rooms) { x.gx -= gx; x.gy -= gy; x.shape = 'throne'; }   // 整片長方形：木樁鋪得滿
  G.vm('terrainReset')();
  G.enterRoom(W.players[0], r.id, null);
  r.step = G.ROOM_FLOW.fight.indexOf('intro'); Object.assign(W, { stepOn: true, stepT: -1e9, pending: [] });
  const p = W.players[0]; Object.assign(p, { x: 600, y: 500, inv: 99, aim: 0 });
  const foes = [];
  for (let x = 600 - FIELD; x <= 600 + FIELD; x += 60) for (let y = 500 - FIELD; y <= 500 + FIELD; y += 60) {
    if (Math.hypot(x - 600, y - 500) > FIELD || Math.hypot(x - 600, y - 500) < 30) continue;
    const e = G.vm('spawnEnemy')('mite', x, y);
    Object.assign(e, { spawnT: 0, hp: 1e6, maxhp: 1e6, stun: 999, cd: 999, a: Math.PI });
    foes.push(e);
  }
  return { G, W, Run, p, foes };
}
const dealt = foes => foes.reduce((n, e) => n + e.maxhp - e.hp, 0);

// 打一下：回傳 { err, dmg, mainAt 第一次有傷害的幀, partAt 第二段出手的幀, per 每一幀累積的傷害 }
function swing(ch, a, b) {
  const S = arena(ch), { G, Run, p, foes, W } = S, c = G.makeCard(a.id);
  c.e = a.e.slice();
  if (b) { const s = Object.assign(G.makeCard(b.id), { e: b.e.slice() }), r = G.fuseResult(c, [s], 9); Object.assign(c, { fu: r.fu, e: r.e }); }
  Run.decks[1] = [c]; p.pile = [];
  let mainAt = -1, partAt = -1, f = 0;
  const per = [];
  W.onLocalFx = ev => { if (ev.k === 'act' && /\+0/.test(ev.key) && partAt < 0) partAt = f; };
  try {
    for (f = 0; f < 150; f++) {
      const press = f < 2;
      G.stepPlayer(p, { mx: 0, my: 0, lmb: press, lmbP: f === 0, aim: 0, ax: p.x + 220, ay: p.y }, DT);
      G.worldUpdate(DT);
      per.push(dealt(foes));
      if (mainAt < 0 && per[f] > 0) mainAt = f;
    }
  } catch (e) { return { err: String(e && e.stack || e).split('\n').slice(0, 2).join(' ') }; }
  return { dmg: dealt(foes), mainAt, partAt, per };
}

let fails = 0;
const G0 = loadGame(), ids = G0.CHAR_IDS.filter(ch => !ONLY || ch === ONLY);
for (const ch of ids) {
  const C = G0.CHARS[ch], pool = [...new Set(C.pool.concat(G0.vm('SHARED_CARDS')))].filter(id => !G0.CARDS[id].copy);
  const combos = new Map();
  // 有顏色的那幾端才會抽到顏色：主牌右端、副牌左端都有顏色的才試（另一端照表，不影響這一接）
  const E = G0.vm('ENDS'), ends = id => [...(E[id] || '--')];
  for (const x of pool) for (const y of pool) for (const col of Object.keys(G0.vm('LINKS'))) {
    const ea = ends(x), eb = ends(y);
    if (ea[1] === '-' || eb[0] === '-') continue;
    ea[1] = col; eb[0] = col;
    const A = Object.assign(G0.makeCard(x), { e: ea }), B = Object.assign(G0.makeCard(y), { e: eb });
    if (!G0.canFuse(A, [B], 9) || G0.fuseResult(A, [B], 9).rc) continue;
    combos.set(`${x}>${y}:${col}`, { a: { id: x, e: ea }, b: { id: y, e: eb }, col });
  }
  const byCol = {}, probs = [];
  for (const [k, cb] of combos) {
    byCol[cb.col] = (byCol[cb.col] || 0) + 1;
    const y = swing(ch, cb.a, cb.b), n = swing(ch, cb.a, null), name = `${G0.CARDS[cb.a.id].name}＋${G0.CARDS[cb.b.id].name}［${cb.col}］`;
    if (y.err) { fails++; probs.push(`✗ ${name}：出錯 ${y.err}`); continue; }
    if (y.partAt < 0) { fails++; probs.push(`✗ ${name}：第二段沒出手`); continue; }
    if (y.dmg <= n.dmg) probs.push(`？ ${name}：融了沒多打到（${n.dmg} → ${y.dmg}）`);
    else { const extra = y.per.findIndex((v, i) => v > n.per[i]);   // 多出來的傷害第一次出現（丟出去的看落地）
      if (cb.col === 'Y' && n.mainAt >= 0 && Math.abs(extra - n.mainAt) > GAP) probs.push(`？ ${name}：多出來的傷害在第 ${extra} 幀，第一段第 ${n.mainAt} 幀打中（不是同一下）`); }
  }
  console.log(`${C.name}（${ch}）：${combos.size} 組　${Object.entries(byCol).map(([k, v]) => `${k} ${v}`).join('、')}`);
  for (const s of probs) console.log('  ' + s);
}
console.log(fails ? `出錯或沒出手 ${fails} 組` : '沒有出錯、第二段都有出手');
process.exit(fails ? 1 : 0);
