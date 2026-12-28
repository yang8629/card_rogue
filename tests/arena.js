// 測試用的場地（ult.js、alt.js）：打架的房間、沒有障礙物，隊伍站在中間
'use strict';
const { loadGame, pickFirst } = require('./load');
const DT = 1 / 60, X = 100;
// 打架的房間、沒有障礙物，隊伍站在中間；meta：等級（預設 5 級）
function arena(team, lv = 5, meta = {}) {
  const G = loadGame(), { W, Run } = G; G.worldStart(team.map((c, i) => ({ slot: i + 1, name: c, char: c, meta: Object.assign({ lv }, meta) }))); pickFirst(G);
  const r = Run.rooms.find(x => x.kind === 'fight'), gx = r.gx, gy = r.gy; for (const x of Run.rooms) { x.gx -= gx; x.gy -= gy; x.shape = 'train'; } G.vm('terrainReset')(); G.vm('terrain')().obs[r.id] = []; G.vm('terrain')().pil[r.id] = [];
  for (const p of W.players) G.enterRoom(p, r.id, null);
  r.step = G.ROOM_FLOW.fight.indexOf('intro'); Object.assign(W, { stepOn: true, stepT: -1e9, pending: [] });
  const evs = []; W.onFx = e => evs.push(e); for (const p of W.players) Object.assign(p, { x: 600 + p.slot * 20, y: 500, inv: 0, aim: 0 });
  const foe = (x, y, type = 'mite', o = {}) => Object.assign(G.vm('spawnEnemy')(type, x, y), { spawnT: 0, hp: 5000, maxhp: 5000, stun: 99, cd: 99 }, o);
  const p = W.players[0], at = { x: 800, y: 500 };
  const run = (sec, inp = () => ({})) => { for (let i = 0; i < Math.round(sec * 60); i++) { for (const q of W.players) G.stepPlayer(q, Object.assign({ mx: 0, my: 0, aim: Math.atan2(at.y - q.y, at.x - q.x), ax: at.x, ay: at.y }, q === p ? inp(i) : null), DT); G.worldUpdate(DT); } };
  const full = () => { p.ult = G.CHARS[p.char].ult.need; p.ultX = X; }, cast = (sec, more) => { full(); run(sec, i => Object.assign({ ult: i === 0 }, more && more(i))); };
  return { G, W, Run, p, U: G.CHARS[p.char].ult, evs, foe, at, run, full, cast, lost: e => e.maxhp - e.hp, boss: k => { G.vm('spawnBoss')(k || 'mother'); return Object.assign(W.boss, { x: 800, y: 500, hp: 50000, maxhp: 50000, cd: 99 }); } };
}
module.exports = { arena, DT, X };
