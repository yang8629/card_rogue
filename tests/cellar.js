// 地窖的檢查（js/cellar.js 任務、新遺物、新強化；js/save.js 進度）
//   1. 每個任務怎麼算做到　2. 存檔：舊的、做到、花魂、蓋回去　3. 同一局就抽得到　4. 新遺物　5. 新強化
//   node cellar.js
'use strict';
const fs = require('fs'), path = require('path');
const { loadGame } = require('./load'), { arena, DT } = require('./arena');
let bad = 0;
const ok = (name, cond, info = '') => { if (!cond) bad++; console.log(`${cond ? '✓' : '✗'} ${name}${info !== '' ? '　' + info : ''}`); };
const J = JSON.stringify, near = (a, b, d = 1e-6) => Math.abs(a - b) <= d;
const G0 = loadGame(), IDS = G0.vm('TASK_IDS'), T0 = G0.vm('TASKS'), ZERO = Object.fromEntries(IDS.map(id => [id, 0]));
const need = (o = {}) => ({ task: Object.assign({}, ZERO, o) });   // 一格都還沒掀開的人
// 左鍵排換成這幾張
const row = (T, ids) => { const L = T.Run.rows[1].left = ids.map(id => T.G.makeCard(id)); T.G.vm('syncDeck')(1); return L; };
const playF = (T, u, more = '') => { const n = T.n = (T.n || 10) + 1; T.p.finS = { [n]: { sum: 100, pois: 0, arm: 0 } }; T.G.vm('applyAct')(T.p, { k: 'play', key: `f${u}@${n}${more}` }); return n; };

// ---------- 1. 任務 ----------
{
  ok('20 格：遺物 14、強化 4、房間 2，名字都查得到', IDS.length === 20 && ['relic', 'boost', 'room'].map(k => G0.vm('taskIds')(k).length).join() === '14,4,2' && IDS.filter(id => T0[id].kind !== 'room').every(id => G0.vm('taskName')(id)));
  ok('要解鎖的遺物、強化剛好就是地窖裡的', J(G0.RELIC_IDS.filter(id => G0.RELICS[id].lock).sort()) === J(G0.vm('taskIds')('relic').sort()) && J(Object.keys(G0.vm('BOOSTS')).filter(id => G0.vm('BOOSTS')[id].lock).sort()) === J(G0.vm('taskIds')('boost').sort()));
  const T = arena(['blade'], 5, need()), t = T.Run.tally;
  const R5 = ['zap', 'upper', 'storm', 'flurry', 'groundcut'];
  { const L = row(T, R5.slice(0, 4)); playF(T, L[3].u); ok('4 張同色：算厚葬、頭尾相連，不算染血布', t.thick === 1 && t.loop === 1 && !t.cloth, J(t)); }
  { const L = row(T, R5); playF(T, L[4].u); const a = J(t); playF(T, L[4].u, 'x'); ok('5 張同色：算染血布；厚葬放的第二次不算', t.cloth === 1 && t.thick === 2 && J(t) === a, J(t)); }
  { const K = arena(['blade'], 5, need()), L = row(K, ['dagger', 'zap', 'upper', 'windcut', 'storm', 'flurry']); playF(K, L[5].u); ok('中間夾一張別的顏色：不算一輪同色', !K.Run.tally.loop, J(K.Run.tally)); }
  { const K = arena(['blade'], 5, need()), L = row(K, ['zap', 'zap', 'zap']); for (const c of L) K.G.vm('applyAct')(K.p, { k: 'play', key: 'c' + c.u }); ok('同一招連放：第三張（大招）才算一次', K.Run.tally.bones === 1, J(K.Run.tally)); }
  { const K = arena(['blade'], 5, need()), L = row(K, ['zap', 'upper']); const m = playF(K, L[1].u); for (let i = 0; i < 5; i++) { const e = K.foe(700, 500, 'mite', { hp: 5, maxhp: 5 }); K.p.x = 680; K.G.vm('applyAct')(K.p, { k: 'hit', key: `f${L[1].u}@${m}`, ids: [e.id], a: 0 }); if (i === 3) K.four = K.Run.tally.seal; } ok('一個收尾打倒 5 隻：第 5 隻才算', !K.four && K.Run.tally.seal === 1 && !K.Run.tally.both, J(K.Run.tally)); }
  { const K = arena(['blade'], 5, need()), e = K.foe(700, 500, 'mite', { hp: 5, maxhp: 5 }), q = K.foe(700, 500, 'mite', { hp: 5, maxhp: 5 }); K.p.x = 680; K.G.vm('applyAct')(K.p, { k: 'hit', key: 'rmb', ids: [e.id], a: 0 }); K.G.vm('hitEnemy')(q, 50, 1); ok('右鍵打死的才算', K.Run.tally.both === 1, J(K.Run.tally)); }
  // 掘墓人：拋出去撞死的；祕術師：引爆炸死的
  { const K = arena(['digger'], 5, need()), e = K.foe(700, 500, 'mite', { hp: 60, maxhp: 60, slam: { t: 1, by: 1, src: 'r', dmg: 99, stun: 0 }, kx: 900 }); e.bumped = true; K.G.vm('slamCheck')(e, { x: 1 }, DT); ok('掘墓人拋去撞死的算右鍵', K.Run.tally.both === 1, J(K.Run.tally)); }
  { const K = arena(['alch'], 5, need()); K.foe(660, 500, 'mite', { hp: 3, maxhp: 60, poison: 9 }); K.G.vm('applyAct')(K.p, { k: 'detonate', key: 'rmb' }); ok('祕術師引爆炸死的算右鍵', K.Run.tally.both === 1, J(K.Run.tally)); }
  { const K = arena(['blade'], 5, need()), hurt = () => K.G.vm('hurtPlayer')(K.p, 10, null); K.p.inv = 0; K.run(0.1, i => ({ dash: i === 0, mx: 1 })); hurt(); hurt(); const a = K.Run.tally.quick; K.run(1); K.p.inv = 9; hurt(); ok('衝刺躲開：同一次衝刺只算一下，平常的無敵不算', a === 1 && K.Run.tally.quick === 1, J(K.Run.tally)); }
  { const K = arena(['blade'], 5, need()), kill = () => { const e = K.foe(700, 500, 'butcher', { hp: 5, maxhp: 5 }); K.G.vm('hitEnemy')(e, 50, 1); }; kill(); kill(); const a = K.Run.tally.table; kill(); ok('精英：每隻都數，一局第 3 隻給賭桌', !a && K.Run.tally.exec === 3 && K.Run.tally.table === 1, J(K.Run.tally)); }
  { const win = hp => { const K = arena(['blade'], 5, need()); K.p.hp = K.p.maxhp * hp; K.Run.rooms[K.W.room].step = K.G.ROOM_FLOW.fight.indexOf('revive'); Object.assign(K.W, { stepOn: false }); K.G.vm('updateRoom')(DT); return K.Run.tally.drain || 0; }; ok('剩兩成血以下打贏才算', win(0.2) === 1 && win(0.25) === 0); }
  { const K = arena(['blade'], 5, need()); K.Run.floor = 0; K.G.vm('gainSouls')({ kind: 'boss' }); K.Run.floor = 1; K.G.vm('gainSouls')({ kind: 'boss' }); const a = J(K.Run.tally); K.G.vm('startFloor')(2); ok('打倒蟲母、巨蟲；走到第 3 層', a === J({ egg: 1, flow: 1, fang: 1 }) && K.Run.tally.altar === 1, J(K.Run.tally)); }
  { const K = arena(['blade'], 5, need()); K.boss('worm'); K.G.vm('endFight')(false); const Q = arena(['blade'], 5, need()); Q.boss('worm'); Q.G.vm('endFight')(false, 1); const D = arena(['blade', 'alch'], 5, need()); D.G.vm('endFight')(false); ok('輸給王記下是哪隻，自己結束的不算；打完多人給合葬', K.Run.tally.bell === 1 && K.Run.lost === 'worm' && !Q.Run.tally.bell && D.Run.tally.joint === 1 && !K.Run.tally.joint); }
  { const K = arena(['blade'], 5, need()), r = K.Run.rooms.find(x => x.hidden); r.step = 99; K.p.room = r.id; const c = K.G.vm('crackPos')(r); K.G.vm('applyAct')(K.p, { k: 'crack', x: c.x, y: c.y }); K.G.vm('applyAct')(K.p, { k: 'crack', x: c.x, y: c.y }); ok('打開密室：一間只算一次', K.Run.tally.eye === 1, J(K.Run.tally)); }
  { const K = arena(['blade'], 5, {}); K.G.vm('taskAdd')('egg'); const M = arena(['blade'], 5, need()); M.G.vm('trainStart')('blade'); M.G.vm('taskAdd')('egg'); ok('沒有人還要的不數；訓練場不算', !K.Run.tally.egg && !M.Run.tally.egg); }
}
// ---------- 2. 存檔 ----------
const KEY = 'deckstrike.save', SRC = fs.readFileSync(path.join(__dirname, '..', 'js', 'save.js'), 'utf8');
const page = raw => { const G = loadGame(), box = G.box = raw ? { [KEY]: J(raw) } : {}; G.vm('(b => { globalThis.localStorage = b; globalThis.btoa = s => __b(s); globalThis.atob = s => __a(s); })')({ getItem: k => (k in box ? box[k] : null), setItem: (k, v) => { box[k] = String(v); } }); const g = G.vm('globalThis'); g.__b = s => Buffer.from(s, 'binary').toString('base64'); g.__a = s => Buffer.from(s, 'base64').toString('binary'); G.vm(SRC); G.S = G.vm('Save'); G.S.load(); return G; };
{
  const S = page({ v: 1, xp: { blade: 160, great: 159, alch: 500 }, multi: 1, slain: 2 }).S;
  ok('舊存檔：3 級以上角色的遺物、合葬、打倒過的王都留著，其他蓋著', J(S.opens()) === J(['seal', 'quick', 'joint', 'egg', 'fang']), J(S.opens()));
  ok('舊存檔：通關過的有輕裝和三隻王', J(page({ v: 1, win: 1 }).S.opens()) === J(['light', 'egg', 'fang', 'crown']));
  const N = page({ v: 1, ck: 1, xp: { blade: 800 }, slain: 3 }).S; ok('有地窖以後：角色 3 級不再給遺物', !N.opens().length);
  const G = page({ v: 1, ck: 1, souls: 400, task: { both: 29, cloth: 1, nope: 9, thick: -4 }, off: ['cloth', 'table'], buy: ['zzz'] }), P = G.S;
  ok('認不得的丟掉、數字夾好、房間不能蓋', J(P.d.task) === J({ cloth: 1, both: 29 }) && J(P.d.off) === '["cloth"]' && !P.d.buy.length, J(P.d));
  ok('蓋回去：不算開著、送出去的名單也沒有、不會再數；再掀開', !P.on('cloth') && P.done('cloth') && !P.meta('blade').open.includes('cloth') && P.meta('blade').task.cloth == null && P.cover('cloth') && P.on('cloth') && P.meta('blade').open.includes('cloth'));
  ok('花 150 魂直接掀：扣得到、不夠不行、房間也能掀但不能蓋、還沒掀的不能蓋', P.dig('table') && P.left() === 250 && P.dig('bell') && P.left() === 100 && !P.dig('trip') && !P.dig('bell') && !P.cover('table') && !P.cover('trip') && P.on('table') && P.on('bell'));
  const B = page().S; ok('備份碼帶著走', B.restore(P.code()) && J(B.opens()) === J(P.opens()) && B.left() === P.left() && J(B.d.task) === J(P.d.task) && B.on('bell'));
  ok('花的比拿的多：全退', (() => { const X = page({ v: 1, ck: 1, souls: 100, buy: ['table'] }).S; return !X.on('table') && X.left() === 100; })());
  // 蓋回去的遺物不能帶出門
  const C = page({ v: 1, ck: 1, xp: { blade: 800 }, task: { cloth: 1 } }).S; const c1 = C.carry('blade', 'cloth') && C.meta('blade').relic; C.cover('cloth'); ok('帶著的遺物蓋回去：不會帶出門', c1 === 'cloth' && C.meta('blade').relic === '');
}
// ---------- 3. 打到一半掀開，這一局就抽得到；每個人的進度各自存 ----------
{
  const A = page({ v: 1, ck: 1, task: { both: 29 } }), B = page({ v: 1, ck: 1, task: { both: 5, cloth: 1 }, off: ['cloth'] }), H = loadGame();
  const list = [{ slot: 1, name: 'a', char: 'blade', meta: A.S.meta('blade') }, { slot: 2, name: 'b', char: 'alch', meta: B.S.meta('alch') }];
  H.worldStart(list); A.worldStart(list); B.worldStart(list); A.S.begin(); B.S.begin(); const said = []; A.S.onOpen = id => said.push('A' + id); B.S.onOpen = id => said.push('B' + id);
  const pool = s => H.vm('relicPool')(s, 1), was = pool(1).includes('both'), sync = () => { const f = JSON.parse(J(H.Run.pack())); for (const [G, s] of [[A, 1], [B, 2]]) { G.Run.unpack(JSON.parse(J(f))); G.S.sync(s); G.S.sync(s); } };
  H.vm('taskAdd')('both'); sync();
  ok('這一局就抽得到，只有做到的那個人', !was && pool(1).includes('both') && !pool(2).includes('both') && H.vm('opened')(1, 'both') && !H.vm('opened')(2, 'both'));
  ok('進度各自存：我 30 掀開、隊友 6；同一筆不會加兩次', A.S.on('both') && B.S.taskN('both') === 6 && !B.S.on('both') && J(said) === '["Aboth"]' && J(A.S.run.open) === '["both"]', `${said} ${B.S.taskN('both')}`);
  ok('馬上存檔', JSON.parse(A.box[KEY]).task.both === 30);
  H.vm('taskAdd')('cloth'); sync(); ok('蓋回去的那格做到也不會再掀開', !pool(2).includes('cloth') && pool(1).includes('cloth') && !B.S.on('cloth'));
  H.vm('taskAdd')('exec', 10); H.vm('taskAdd')('table'); sync(); const bp = H.vm('boostPool')(1); ok('強化也是；房間看全隊', bp.includes('exec') && !bp.includes('trip') && H.vm('openedAny')('table') && !H.vm('openedAny')('altar'));
  H.vm('taskAdd')('flow'); sync(); const F = A.S.meta('blade'), F2 = A.S.meta('great'); ok('順手：同一個角色再打蟲母不算第二個', A.S.taskN('flow') === 1 && F.task.flow == null && F2.task.flow === 1 && J(B.S.d.qn) === '["alch"]');
  H.Run.lost = 'worm'; H.vm('taskAdd')('bell'); sync(); ok('輸給誰記誰', J(A.S.d.lose) === '{"worm":1}' && A.S.taskN('bell') === 1);
  // 隊友電腦：事件先到，不用等整包 Run
  B.vm('applyOwnFx')(B.W.players[1], { k: 'tally', id: 'eye', n: 1 }); B.S.sync(2); H.vm('taskAdd')('eye'); sync(); ok('事件先到、整包後到：不會少也不會多', B.S.taskN('eye') === 1, B.S.taskN('eye'));
}
// ---------- 4. 新遺物 ----------
{
  const T = arena(['blade']); T.G.vm('gainRelic')(1, 'egg'); const e = T.foe(900, 500), base = T.G.vm('baseHit')(T.p); T.p.x = 300; T.p.y = 300;
  for (let i = 0; i < 7; i++) { const m = T.foe(700, 500, 'mite', { hp: 1 }); T.G.vm('hitEnemy')(m, 9, 1); } T.run(0.1); const a = T.W.grubs.length; { const m = T.foe(700, 500, 'mite', { hp: 1 }); T.G.vm('hitEnemy')(m, 9, 1); } T.run(0.4); const g = T.W.grubs[0], still = g && near(g.x, 700, 1) && !T.lost(e); T.run(12.3); const l = T.lost(e);
  ok('蟲卵：第 8 隻才孵、先是蛋不動；咬 12 秒，每秒基本牌五成，然後不見', !a && still && !T.W.grubs.length && near(l, base * 0.5 * 11, base * 0.5 * 1.6), `${l}／${base}`);
  for (let i = 0; i < 40; i++) { const m = T.foe(700, 500, 'mite', { hp: 1 }); T.G.vm('hitEnemy')(m, 9, 1); T.run(1 / 60); } ok('蟲卵：最多 2 隻', T.W.grubs.length === 2);
  const s = T.G.vm('beginFlow'); s(T.Run.rooms[T.W.room]); ok('換一間小蟲不見', !T.W.grubs.length);
}
{
  const T = arena(['blade']), base = T.G.vm('baseHit')(T.p); T.G.vm('gainRelic')(1, 'fang'); T.p.x = 500; T.p.y = 500; const L = [80, 160, 220, 300].map(d => T.foe(500 + 139 + d, 500, 'mite')), side = T.foe(640, 620);
  T.run(0.8, i => ({ dash: i === 0, mx: 1, my: 0 })); const ev = T.evs.filter(e => e.k === 'fang');
  ok('巨蟲牙：衝刺停下的地方往前 120 一隻刺一次、傷害＝基本牌一下；後面、旁邊刺不到', ev.length === 1 && near(ev[0].a, 0) && near(T.lost(L[0]), base) && T.lost(L[1]) <= base && !T.lost(L[3]) && !T.lost(side), L.map(T.lost).join() + ` 停在 ${ev[0] && ev[0].x}`);
}
{
  const T = arena(['blade', 'alch']); T.G.vm('gainRelic')(1, 'crown'); const q = T.W.players[1], b = T.boss(); Object.assign(b, { hp: 1000, maxhp: 1000 }); T.p.hp = q.hp = 10; b.hp = 760; T.G.vm('crownStep')(); const a = q.hp; b.hp = 740; T.G.vm('crownStep')(); T.G.vm('crownStep')(); const c = q.hp; b.hp = 240; T.G.vm('crownStep')();
  ok('王冠：每少四分之一血全隊回 5%，一次少兩段回兩份，同一段不重複', a === 10 && near(c, 10 + q.maxhp * 0.05) && near(q.hp, 10 + q.maxhp * 0.15) && T.p.hp > 10, q.hp);
  const m = T.foe(700, 500, 'mite', { hp: 1, maxhp: 100 }), h = q.hp; T.G.vm('crownStep')(); ok('王冠：小怪不算', q.hp === h && m);
}
{
  const T = arena(['blade']); T.G.vm('gainRelic')(1, 'eye'); T.Run.offers[1] = []; T.G.vm('addCardOffer')(1); T.G.vm('addBoostOffer')(1); T.G.vm('addRelicOffer')(1, 3, 1); ok('獨眼骷髏：招式、強化、遺物都四選一，不重複', T.Run.offers[1].every(o => o.list.length === 4 && new Set(o.list.map(x => x.id || x)).size === 4), T.Run.offers[1].map(o => o.list.length).join());
}
{
  const T = arena(['blade']); T.G.vm('gainRelic')(1, 'bell'); const die = () => { T.p.inv = 0; T.p.dInv = 0; T.G.vm('hurtPlayer')(T.p, 9999, null); }; die(); const a = !T.p.down && T.p.hp === 1 && T.p.inv === 2; die(); const b = T.p.down; T.p.down = false; T.p.hp = 50; T.Run.floor = 1; die();
  ok('招魂鈴：每層第一次留 1 血無敵 2 秒，第二次照倒，換一層又有', a && b && !T.p.down && T.p.hp === 1 && T.evs.filter(e => e.k === 'soulbell').length === 2);
}
// ---------- 5. 新強化 ----------
{
  const V = G0.vm, B = V('BOOSTS'), id4 = V('taskIds')('boost'); ok('四張強化三級、左右鍵說明都有', id4.every(id => B[id].v.length === 3 && ['l', 'r', 'rb'].every(k => /\d/.test(B[id][k](B[id].v[0])))));
  const mk = (ch, id, lv = 1, right) => { const T = arena([ch]), L = row(T, [T.G.CHARS[ch].basic]); const b = T.G.vm('makeBoost')(id, lv); if (right) T.Run.rows[1].right.push(b); else T.Run.rows[1].left.push(b); T.key = right ? 'rmb' : 'c' + L[0].u; T.hit = e => { T.p.x = e.x - 30; T.p.y = e.y; T.G.vm('applyAct')(T.p, { k: 'hit', key: T.key, ids: [e.id], a: 0 }); }; return T; };
  for (const right of [0, 1]) {
    const w = right ? '右鍵' : '左鍵';
    { const T = mk('blade', 'exec', 2, right), a = T.foe(700, 500, 'mite', { hp: 4000, maxhp: 10000 }), b = T.foe(1000, 700, 'mite', { hp: 2900, maxhp: 10000 }), a0 = a.hp, b0 = b.hp; T.hit(a); T.hit(b); ok(`補刀（${w}）：剩三成以下 +70%`, near((b0 - b.hp) / (a0 - a.hp), 1.7, 0.02), `${a0 - a.hp} → ${b0 - b.hp}`); }
    { const T = mk('blade', 'drain', 3, right); T.p.hp = 20; for (let i = 0; i < 4; i++) T.hit(T.foe(700, 500, 'mite', { hp: 1 })); const a = T.p.hp; T.G.vm('beginFlow')(T.Run.rooms[T.W.room]); T.hit(T.foe(700, 500, 'mite', { hp: 1 })); ok(`汲取（${w}）：打死一隻回 4，一間最多 10，換一間重算`, near(a, 30) && near(T.p.hp, 34), `${a} ${T.p.hp}`); }
    { const T = mk('blade', 'trip', 1, right), a = T.foe(700, 500), b = T.foe(700, 500, 'butcher'), m = T.G.vm('chillMul'); T.hit(a); T.hit(b); const x = [m(a), m(b)]; T.run(2.1); ok(`絆腳（${w}）：慢 30%、精英一半，2 秒後好`, near(x[0], 0.7) && near(x[1], 0.85) && m(a) === 1, x.join()); }
  }
  { const time = id => { const T = arena(['blade']); row(T, ['dagger', 'dagger', 'dagger']); if (id) T.Run.rows[1].left.splice(1, 0, T.G.vm('makeBoost')(id, 3)); T.foe(640, 500); T.p.x = 600; T.p.pile = []; const at = []; T.run(1.2, i => { if (T.p.act && T.p.act !== T.last) { T.last = T.p.act; at.push(i); } return { lmb: 1, lmbP: 1 }; }); return at; }, a = time(), b = time('flow'); ok('順手：這招照舊，下一招快 40%，再下一招照舊', a[1] - a[0] === b[1] - b[0] && near((b[2] - b[1]) / (a[2] - a[1]), 0.6, 0.12), `${a.slice(0, 4)} → ${b.slice(0, 4)}`); }
  { const T = mk('blade', 'flow', 1, 1); T.p.cd = 0; T.G.vm('startRmb')(T.p, 0, 0); ok('順手（右鍵）：按右鍵後下一招快', near(T.p.flow, 0.2)); }
  { const T = mk('alch', 'exec', 1, 1), pop = hp => { const e = T.foe(660, 500, 'mite', { hp, maxhp: 10000, poison: 8 }); T.p.x = 640; const h = e.hp; T.G.vm('applyAct')(T.p, { k: 'detonate', key: 'rmb' }); e.dead = true; T.W.enemies = []; return h - e.hp; }; const a = pop(5000), b = pop(2000); ok('補刀：祕術師引爆也算', near(b / a, 1.4, 0.02), `${a} ${b}`); }
  { const T = mk('digger', 'drain', 1, 1); T.p.hp = 20; const e = T.foe(700, 500, 'mite', { hp: 5, maxhp: 99, slam: { t: 1, by: 1, src: 'r', bst: T.G.vm('boostsOf')(1, 'rmb'), dmg: 99, stun: 0 }, kx: 900 }); T.G.vm('slamCheck')(e, { x: 1 }, DT); ok('汲取：掘墓人拋去撞死的也算', near(T.p.hp, 22), T.p.hp); }
}
console.log(bad ? `沒過 ${bad} 項` : '全部通過');
process.exit(bad ? 1 : 0);
