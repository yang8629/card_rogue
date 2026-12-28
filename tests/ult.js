// 角色 5 級的專屬大招（js/ult.js）：集幾格、按 R、七個角色各自打到什麼、隊友那台也對
//   node ult.js
'use strict';
const { loadGame, pickFirst } = require('./load');
let bad = 0;
const ok = (name, cond, info = '') => { if (!cond) bad++; console.log(`${cond ? '✓' : '✗'} ${name}${info !== '' ? '　' + info : ''}`); };
const DT = 1 / 60, near = (a, b, e = 1) => Math.abs(a - b) <= e, X = 100;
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
// ---------- 集格 ----------
{
  const play = (S, n) => { const { G, p, Run, foe, run } = S; const e = foe(660, 500); Run.rows[1].left = ['zap', 'upper'].map(G.makeCard); G.vm('syncDeck')(1); p.pile = []; let c = 0; S.W.onLocalFx = q => { if (q.k === 'act' && /^f/.test(q.key)) c++; }; for (let i = 0; i < 4000 && c < n; i++) { Object.assign(e, { x: 680, y: 500, stun: 99 }); p.inv = 9; run(DT, () => ({ lmb: true, lmbP: true })); } return { e, c }; };
  const S = arena(['blade']), r = play(S, 3); ok('放 3 個收尾集 3 格，記著最痛的那個', S.p.ult === 3 && S.p.ultX > 20, `最痛 ${Math.round(S.p.ultX)}`);
  play(S, 12); ok('集滿就停在滿的（竊影者 9 格）', S.p.ult === 9 && S.U.need === 9);
  const L = arena(['blade'], 4); play(L, 3); ok('4 級：不會集、按了沒用', !L.p.ult && (L.p.ult = 9, L.run(1, i => ({ ult: i === 0 })), L.p.ult === 9 && !L.W.stats[1].ult));
  const st0 = S.W.stats[1].dmg; S.run(0.3, i => ({ ult: i === 0 })); ok('按 R：歸零重新集', S.p.ult === 0 && S.W.stats[1].ult.n === 1);
  const C = arena(['blade']); C.full(); C.run(1, i => ({ ult: i === 0 })); ok('沒有怪：放不出來、格子留著', C.p.ult === 9 && !C.p.act);
  C.p.ult = 5; C.G.enterRoom(C.p, C.Run.rooms[0].id, null); ok('換房間：格子留著', C.p.ult === 5); C.G.vm('startFloor')(1); ok('換層：格子留著', C.p.ult === 5);
  const T = arena(['great'], 5, { relics: ['thick'] }); T.G.vm('ultGain')(T.p, 'f12@3'); T.G.vm('ultGain')(T.p, 'f12@3x'); T.G.vm('ultGain')(T.p, 'f12@4:2'); ok('厚葬放的第二次不算一格', T.p.ult === 2, T.p.ult);
}
// ---------- 出手的時候：無敵、不能動、不能衝刺出招，串不會斷 ----------
for (const ch of loadGame().CHAR_IDS) {
  const S = arena([ch]), { G, p, U } = S; const e = S.foe(800, 500); S.run(0.1); p.strk = { id: 7, u0: 1, from: 0, next: 1, u: 0, at: null, idle: 0 }; const x0 = p.x, K = p.strk; S.full(); let safe = 1, acts = 0; const hp0 = p.hp;
  for (let i = 0; i < Math.round(((U.wall ? U.wall + U.at : U.lock) - 0.05) * 60); i++) { S.run(DT, () => ({ ult: i === 0, mx: -1, dash: i === 5, lmb: i > 3, lmbP: i > 3, rmb: i === 6 })); if (p.act && p.act.kind !== 'ult') acts++; G.vm('hurtPlayer')(p, 5, e); if (p.hp < hp0) safe = 0; }
  const d = Math.round(x0 - p.x); ok(`${U.name}：出手時不會受傷、不能衝刺出招，左鍵的串沒斷`, safe && !acts && p.strk === K && (U.walk ? d > 0 && d < 220 * U.lock : d === 0), U.walk ? `可以慢慢走 ${d}` : '站住');
}
// ---------- 每個角色 ----------
{ const S = arena(['blade']), a = S.foe(780, 480), b = S.foe(860, 560), far = S.foe(1200, 500); S.cast(2); ok('千刃：8 刀分給旁邊的怪，總共 2.5 倍，遠的沒事，旁邊都帶電', near(S.lost(a), 125) && near(S.lost(b), 125) && !S.lost(far) && a.shock > 0 && b.shock > 0 && !far.shock, `${S.lost(a)}＋${S.lost(b)}`);
  const O = arena(['blade']), e = O.foe(1150, 500); O.cast(2); ok('千刃：只有一隻就全砍牠；準星旁邊沒怪就找最近的', near(O.lost(e), 250), O.lost(e)); }
{ const S = arena(['great']), a = S.foe(900, 500), side = S.foe(900, 640), b = S.boss('mother'), z0 = b.dz; const M = b.dzMax; S.cast(1.2); ok('斷墓：直線上照倍率、旁邊的沒事、王的暈條 +15%', near(S.lost(a), X * S.U.k) && !S.lost(side) && near(b.dz - z0, M * 0.15, 1) && near(S.lost(b), X * S.U.k), `王 +${Math.round(b.dz - z0)}／${M}`);
  const T = arena(['great']), e = T.foe(900, 500, 'mite', { stun: 0 }); T.full(); let s = 0; for (let i = 0; i < 80; i++) { T.run(DT, () => ({ ult: i === 0 })); s = Math.max(s, e.stun); } ok('斷墓：小怪暈 1.5 秒', near(s, 1.5, 0.05), s.toFixed(2)); }
{ const S = arena(['alch']), a = S.foe(700, 500), b = S.foe(760, 560, 'mite', { poison: 16 }), far = S.foe(1100, 500); S.p.cd = 5; S.cast(0.42); ok('瘟疫：補到 15 層、超過的 +8、右鍵馬上好', a.poison === S.U.full && b.poison === 16 + S.U.more && !far.poison && S.p.cd <= 0, `${a.poison}、${b.poison}`);
  const n0 = S.W.stats[1].ult.dmg; S.run(0.6, i => ({ rmb: i === 6 })); ok('瘟疫：接著引爆算大招打的', !n0 && S.W.stats[1].ult.dmg > 50, Math.round(S.W.stats[1].ult.dmg)); }
{ const S = arena(['guard', 'blade', 'blade']), [p, q, out] = S.W.players, e = S.foe(700, 500); out.x = 1100; S.full(); S.run(0.3, i => ({ ult: i === 0 })); const H = [p.hp, q.hp, out.hp], hit = (w, n) => { for (let i = 0; i < n; i++) { S.G.vm('hurtPlayer')(w, 10, e); S.run(DT); } };
  hit(q, 40); hit(out, 2); ok('不動：圈裡的隊友不受傷，圈外的照樣', q.hp === H[1] && out.hp < H[2] && p.wall.n === 2, `擋 ${p.wall.n} 下（同一下連著撞只算一次）`);
  S.run(3); ok('不動：結束炸一圈，1.5 倍＋每擋一下 0.25', near(S.lost(e), 200) && !p.wall, S.lost(e)); const hp = q.hp; S.G.vm('hurtPlayer')(q, 10, e); ok('不動：結束就會受傷', q.hp < hp);
  const M = arena(['guard']), m = M.foe(700, 500); M.full(); M.run(0.3, i => ({ ult: i === 0 })); M.p.wall.n = 50; M.run(3.1); ok('不動：最多 3 倍', near(M.lost(m), 300), M.lost(m)); }
{ const S = arena(['gunner']), a = S.foe(800, 500), far = S.foe(1100, 500); let ch = 0; S.full(); for (let i = 0; i < 150; i++) { S.run(DT, () => ({ ult: i === 0, mx: -1 })); ch = Math.max(ch, a.chill); } ok('箭雨：2 秒共照倍率、冰冷疊 4 層、邊下邊走', near(S.lost(a), X * S.U.k) && ch === 4 && !S.lost(far) && S.p.x < 400, `${S.lost(a)}、${ch} 層`); }
{ const S = arena(['medic', 'blade', 'guard', 'alch']), [p, a, b, c] = S.W.players, e = S.foe(700, 500), far = S.foe(1200, 500); Object.assign(a, { down: true, hp: 0 }); b.hp = 50; c.gone = true; c.down = true; S.cast(0.7); const lie = a.down, near2 = S.lost(e); S.run(0.25);
  ok('復甦：打出來 0.5 秒後倒地的站起來一半血、其他人回 15%、斷線的不動', lie && near2 > 100 && !a.down && near(a.hp, a.maxhp / 2) && near(b.hp, 50 + b.maxhp * 0.15) && c.down, `${Math.round(a.hp)}、${Math.round(b.hp)}`); ok('復甦：身邊的怪虛弱、1.5 倍', near(S.lost(e), 150) && e.weak > 3 && !S.lost(far));
  const N = arena(['medic', 'blade']); N.W.players[1].down = true; N.cast(1); ok('復甦：沒有怪但有人倒地也能放', !N.W.players[1].down && !N.p.ult); }
{ const S = arena(['digger']), a = S.foe(800, 500), far = S.foe(1100, 500), b = S.boss('mother'), z0 = b.dz, M = b.dzMax; S.cast(1); const mid = [a.buried > 0, S.lost(a)]; S.run(2); ok('大墳：小怪埋 2 秒再炸 2.5 倍；王不會掉、照樣被炸、暈條 +15%', mid[0] && !mid[1] && near(S.lost(a), 250) && !(a.buried > 0) && !S.lost(far) && near(S.lost(b), 250) && near(b.dz - z0, M * 0.15, 1), `${S.lost(a)}、王 ${S.lost(b)}`); }
// ---------- 打中的定格：每個角色一次、多人只停放的人自己的動作（單人停整個世界在 main.js） ----------
for (const ch of loadGame().CHAR_IDS) { const S = arena([ch, 'blade']), [p, q] = S.W.players, e = S.foe(700, 500), t0 = S.W.t, x0 = q.x; S.at.x = 700; S.full(); for (let i = 0; i < 240; i++) { S.G.stepPlayer(p, { mx: 0, my: 0, ult: i === 0, aim: 0, ax: 700, ay: 500 }, DT); S.G.stepPlayer(q, { mx: 0, my: -1, aim: 0, ax: 700, ay: 500 }, DT); S.G.worldUpdate(DT); if (i === 60) S.y1 = q.y; if (i === 120) S.y2 = q.y; } const L = S.evs.filter(v => v.k === 'ultstop'); ok(`${S.U.name}：打中定格一次、有那隻怪；世界照走`, L.length === 1 && L[0].ids.includes(e.id) && near(S.W.t - t0, 4, 0.01) && !(p.halt > 0)); }
// ---------- 訓練場：不用練到，進去就滿，放完 3 秒再滿 ----------
for (const ch of loadGame().CHAR_IDS) { const G = loadGame(), { W } = G; G.vm('trainStart')(ch); const p = W.players[0], d = W.dummies[0], U = G.CHARS[ch].ult, step = i => { Object.assign(p, { x: d.hx - 90, y: d.hy }); G.stepPlayer(p, { mx: 0, my: 0, ult: i === 0, aim: 0, ax: d.x, ay: d.y }, DT); G.worldUpdate(DT); }; G.worldUpdate(DT); const full = p.ult === U.need; for (let i = 0; i < 30; i++) step(i); const used = p.ult === 0; let t = 0.5; for (; t < 12 && !p.ult; t += DT) step(1); ok(`訓練場 ${U.name}：進去就滿、放完再滿、打得到假人`, full && used && p.ult === U.need && t < U.at + (U.t || U.wall || U.bury || 0) + 3.1 && (ch === 'alch' ? true : W.train.dmg > 0), `${t.toFixed(1)} 秒後再滿、傷害 ${Math.round(W.train.dmg)}`); }
{ const S = arena(['alch']), a = S.foe(700, 500, 'mite', { poison: 6, poisonBy: 1 }), hold = 6; const D = arena(['alch']), c = D.foe(700, 500, 'mite', { poison: hold, poisonBy: 1 }); S.cast(12); D.run(12); const more = S.lost(a) - D.lost(c), u = S.W.stats[1].ult.dmg; ok('瘟疫：補上去的毒自己扣的血算大招的（跟沒放差多少一樣）', more > 40 && near(more, u, more * 0.05), `多扣 ${Math.round(more)}、記 ${Math.round(u)}`); }
// ---------- 易傷、變強不會再乘一次；一個收尾都沒打中照基本牌 ----------
{ const S = arena(['great'], 5, { dmg: 3 }), a = S.foe(900, 500, 'mite', { vuln: 9 }); S.cast(1.2); ok('易傷、變強：照最痛的收尾算，不再乘一次', near(S.lost(a), X * S.U.k), S.lost(a));
  const Z = arena(['great']), e = Z.foe(900, 500); Z.full(); Z.p.ultX = 0; Z.run(1.2, i => ({ ult: i === 0 })); ok('集滿但都沒打中：照基本牌的傷害', near(Z.lost(e), 23 * Z.U.k, 1), Z.lost(e)); }
// ---------- 隊友按的：房主沒收到格數不夠的、快照帶格數 ----------
{ const S = arena(['blade', 'great']), { G, W } = S, q = W.players[1], e = S.foe(900, 500); G.vm('applyAct')(q, { k: 'ult', x: 900, y: 500 }); ok('沒集滿的隊友送來：房主不理', !W.stats[2].ult && !S.lost(e)); q.ult = 7; q.ultX = X; q.aim = 0; G.vm('applyAct')(q, { k: 'ult', x: 900, y: 500 }); for (let i = 0; i < 70; i++) G.worldUpdate(DT); ok('集滿的隊友送來：房主扣掉、照打', !q.ult && near(S.lost(e), X * G.CHARS.great.ult.k), S.lost(e)); }
console.log(bad ? `沒過 ${bad} 項` : '全部通過'); process.exit(bad ? 1 : 0);
