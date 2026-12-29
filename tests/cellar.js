// 地窖的檢查（js/cellar.js 任務、新遺物、新強化；js/save.js 進度）
//   1. 每個任務怎麼算做到　2. 存檔：舊的、做到、花魂、蓋回去　3. 同一局就抽得到　4. 新遺物　5. 新強化
//   6. 賭桌、祭壇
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
  ok('王冠：每少四分之一血全隊回 3%，一次少兩段回兩份，同一段不重複', a === 10 && near(c, 10 + q.maxhp * 0.03) && near(q.hp, 10 + q.maxhp * 0.09) && T.p.hp > 10, q.hp);
  const m = T.foe(700, 500, 'mite', { hp: 1, maxhp: 100 }), h = q.hp; T.G.vm('crownStep')(); ok('王冠：小怪不算', q.hp === h && m);
}
{
  const T = arena(['blade'], 5, { open: ['exec'] }); T.G.vm('gainRelic')(1, 'eye'); T.Run.offers[1] = []; T.G.vm('addCardOffer')(1); T.G.vm('addBoostOffer')(1); T.G.vm('addRelicOffer')(1, 3, 1); ok('獨眼骷髏：招式、強化、遺物都多一個（強化原本 3＋新的 1＋1），不重複', T.Run.offers[1].every(o => o.list.length === (o.k === 'boost' ? 5 : 4) && new Set(o.list.map(x => x.id || x)).size === o.list.length), T.Run.offers[1].map(o => o.list.length).join());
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
    { const T = mk('blade', 'exec', 2, right), a = T.foe(700, 500, 'mite', { hp: 4100, maxhp: 10000 }), b = T.foe(1000, 700, 'mite', { hp: 3900, maxhp: 10000 }), a0 = a.hp, b0 = b.hp; T.hit(a); T.hit(b); ok(`補刀（${w}）：剩四成以下 +70%`, near((b0 - b.hp) / (a0 - a.hp), 1.7, 0.02), `${a0 - a.hp} → ${b0 - b.hp}`); }
    { const T = mk('blade', 'drain', 3, right); T.p.hp = 20; for (let i = 0; i < 4; i++) T.hit(T.foe(700, 500, 'mite', { hp: 1 })); const a = T.p.hp; T.G.vm('beginFlow')(T.Run.rooms[T.W.room]); T.hit(T.foe(700, 500, 'mite', { hp: 1 })); ok(`汲取（${w}）：打死一隻回 4，一間最多 10，換一間重算`, near(a, 30) && near(T.p.hp, 34), `${a} ${T.p.hp}`); }
    { const T = mk('blade', 'trip', 1, right), a = T.foe(700, 500), b = T.foe(700, 500, 'butcher'), m = T.G.vm('chillMul'); T.hit(a); T.hit(b); const x = [m(a), m(b)]; T.run(2.1); ok(`絆腳（${w}）：慢 30%、精英一半，2 秒後好`, near(x[0], 0.7) && near(x[1], 0.85) && m(a) === 1, x.join()); }
  }
  { const time = id => { const T = arena(['blade']); row(T, ['dagger', 'dagger', 'dagger']); if (id) T.Run.rows[1].left.splice(1, 0, T.G.vm('makeBoost')(id, 3)); T.foe(640, 500); T.p.x = 600; T.p.pile = []; const at = []; T.run(1.2, i => { if (T.p.act && T.p.act !== T.last) { T.last = T.p.act; at.push(i); } return { lmb: 1, lmbP: 1 }; }); return at; }, a = time(), b = time('flow'); ok('順手：這招照舊，下一招快 40%，再下一招照舊', a[1] - a[0] === b[1] - b[0] && near((b[2] - b[1]) / (a[2] - a[1]), 0.6, 0.12), `${a.slice(0, 4)} → ${b.slice(0, 4)}`); }
  { const T = mk('blade', 'flow', 1, 1); T.p.cd = 0; T.G.vm('startRmb')(T.p, 0, 0); ok('順手（右鍵）：按右鍵後下一招快', near(T.p.flow, 0.2)); }
  { const T = mk('alch', 'exec', 1, 1), pop = hp => { const e = T.foe(660, 500, 'mite', { hp, maxhp: 10000, poison: 8 }); T.p.x = 640; const h = e.hp; T.G.vm('applyAct')(T.p, { k: 'detonate', key: 'rmb' }); e.dead = true; T.W.enemies = []; return h - e.hp; }; const a = pop(5000), b = pop(2000); ok('補刀：祕術師引爆也算', near(b / a, 1.4, 0.02), `${a} ${b}`); }
  { const T = mk('digger', 'drain', 1, 1); T.p.hp = 20; const e = T.foe(700, 500, 'mite', { hp: 5, maxhp: 99, slam: { t: 1, by: 1, src: 'r', bst: T.G.vm('boostsOf')(1, 'rmb'), dmg: 99, stun: 0 }, kx: 900 }); T.G.vm('slamCheck')(e, { x: 1 }, DT); ok('汲取：掘墓人拋去撞死的也算', near(T.p.hp, 22), T.p.hp); }
}
// 強化三選一：新的不擠掉原本的
{
  const NEW = G0.vm('taskIds')('boost'), offer = (open, rr) => { const T = arena(['blade', 'alch'], 10, {}), G = T.G; T.Run.meta[1].open = open; T.Run.meta[1].rr = 1; T.Run.offers[1] = []; G.vm('addBoostOffer')(1); const o = T.Run.offers[1][0], a = o.list.map(c => c.id); if (rr) G.vm('RUN_OPS').reroll(1, { n: 0 }); return [a, T.Run.offers[1][0].list.map(c => c.id)]; };
  let ok0 = 1, ok1 = 1, ok2 = 1; const seen = new Set();
  for (let i = 0; i < 25; i++) { const [a] = offer([]), [b, c] = offer(NEW, 1), [d] = offer(['drain']); if (a.length !== 3 || a.some(id => NEW.includes(id))) ok0 = 0; for (const L of [b, c]) { if (L.length !== 4 || L.slice(0, 3).some(id => NEW.includes(id)) || !NEW.includes(L[3])) ok1 = 0; seen.add(L[3]); } if (b[3] === c[3] || b.slice(0, 3).some(id => c.slice(0, 3).includes(id))) ok1 = 0; if (d.length !== 4 || d[3] !== 'drain') ok2 = 0; }
  ok('強化三選一：沒掀開過新的照舊 3 張、都是原本的', ok0); ok('掀開過新強化：原本的 3 張＋最後一格新的，四種都抽得到；重抽照同規則、換掉剛剛那張', ok1 && seen.size === 4, [...seen].join()); ok('只掀開一種：第 4 格就是那種', ok2);
  const T = arena(['blade'], 5, { open: NEW }); let most = 0, none = 0; for (let i = 0; i < 200; i++) { const n = T.G.vm('boostGoods')(1, 3).filter(c => NEW.includes(c.id)).length; most = Math.max(most, n); if (!n) none++; } ok('商店：強化最多 1 件新的', most === 1 && none > 20 && none < 90, `${most} ${none}`);
}
// ---------- 6. 賭桌、祭壇 ----------
// 把這間改成賭桌／祭壇，全部人站進來
const roomAs = (T, kind) => { const r = T.Run.rooms[T.p.room]; r.kind = kind; r.used = {}; r.bets = undefined; r.step = 99; r.broke = null; if (kind === 'table') r.shape = 'hall'; for (const p of T.W.players) { p.room = r.id; const c = T.G.vm('roomMid')(r); p.x = c.x; p.y = c.y + 60; } return r; };
const op = (T, slot, o) => T.G.vm('runOp')(slot, o);
{
  const cnt = (chars, metas) => { const T = arena(chars, 5, {}), G = T.G; if (metas) T.W.players.forEach((p, i) => { G.vm('Run').meta[p.slot].open = metas[i]; }); let one = 0, more = 0, n = 0; const kinds = {}; for (let i = 0; i < 300; i++) { const R = G.vm('makeFloor')(i % 3), L = R.filter(r => r.kind === 'table' || r.kind === 'altar'); if (L.length) one++; if (L.length > 1) more++; for (const r of L) kinds[r.kind] = (kinds[r.kind] || 0) + 1; n += R.length; } return { one, more, kinds, n }; };
  const a = cnt(['blade'], [[]]), b = cnt(['blade'], [['table']]), c = cnt(['blade', 'alch'], [['table'], ['altar']]), d = cnt(['blade', 'alch'], [[], ['altar']]);
  ok('都沒掀開：兩種房間都不會出現', a.one === 0);
  ok('掀開賭桌：每層約一半多一間、只有賭桌，別的房間照舊', b.one > 115 && b.one < 185 && !b.more && !b.kinds.altar && Math.abs(b.n - a.n - b.one) <= 12, J(b) + J(a));
  ok('隊伍裡一人掀開賭桌、一人掀開祭壇：兩種都會出現，一層最多一間', c.kinds.table > 40 && c.kinds.altar > 40 && !c.more, J(c));
  ok('只有隊友掀開：一樣會出現', d.kinds.altar > 100, J(d));
}
{
  const T = arena(['blade', 'alch', 'guard', 'digger'], 5, {}), r = roomAs(T, 'table'), g = T.Run.gold, own = T.G.vm('tblSpot'), end = T.G.vm('tblEnd'), ALL = T.G.vm('TBL').all; T.Run.offers = { 1: [], 2: [], 3: [], 4: [] };
  for (const s of [1, 2, 3, 4]) g[s] = 100; const q = T.W.players[1];
  g[3] = 29; ok('賭桌：金幣不夠押不了、亂給不行', !op(T, 3, { k: 'table', bet: 'gold' }) && !op(T, 1, { k: 'table', bet: 'x' }) && !op(T, 1, { k: 'table', pick: 1 }) && g[3] === 29);
  const h = q.hp; op(T, 1, { k: 'table', bet: 'gold' }); op(T, 2, { k: 'table', bet: 'blood' });
  ok('賭桌：押 30 金幣、押兩成血；各玩各的，沒押的人不受影響', g[1] === 70 && near(q.hp, h - q.maxhp * 0.2) && g[2] === 100 && r.bets[1] && r.bets[2] && !r.bets[3] && !r.bets[4], J(g));
  ok('賭桌：換 5 次，不會連著換同兩個', r.bets[1].seq.length === 5 && r.bets[1].seq.every((x, i, L) => !i || J(x) !== J(L[i - 1])));
  ok('賭桌：還在換不能指、不能再押一次', !op(T, 1, { k: 'table', pick: 0 }) && !op(T, 1, { k: 'table', bet: 'gold' }) && g[1] === 70);
  T.run(ALL + 0.1); const w1 = end(r.bets[1]), w2 = end(r.bets[2]); op(T, 1, { k: 'table', pick: w1, end: 9, gem: 0 }); op(T, 2, { k: 'table', pick: (w2 + 1) % 3 });
  const a = J([1, 2].map(s => T.Run.offers[s].length)), stay = T.G.vm('owesPick')(1); T.run(1.3); const o = T.Run.offers[1][0];
  ok('賭桌：指對 1.2 秒後遺物三選一，指錯沒有（房主算）；等的時候也不能走', a === '[0,0]' && stay && o && o.k === 'relic' && o.list.length === 3 && !T.Run.offers[2].length && !T.G.vm('owesPick')(2), J(T.Run.offers));
  ok('賭桌：一人一次', !op(T, 1, { k: 'table', bet: 'gold' }) && !op(T, 2, { k: 'table', pick: w2 }) && !op(T, 2, { k: 'table', bet: 'gold' }));
  const m = T.W.players[3]; let low = 0; for (let i = 1; i <= 100; i++) { m.hp = m.maxhp * i / 100; r.bets[4] = undefined; delete r.bets[4]; if (op(T, 4, { k: 'table', bet: 'blood' })) low = Math.min(low || 1e9, m.hp); else if (m.hp > m.maxhp * 0.22) low = -1; if (m.down || m.hp <= 0) low = -2; }
  ok('賭桌：血不夠押不了，押完一定還活著', low > 0, low);
  const S = T.G.vm('tblSolid')(r), v = own(r, 1); ok('賭桌：桌子擋路，桌前站得到', S.length > 20 && S.some(c => Math.hypot(c[0] - v.x, c[1] - v.y) < 20) && !S.some(c => Math.hypot(c[0] - v.x, c[1] - (v.y + 45)) < c[2] + 12));
  T.p.x = v.x; T.p.y = v.y + 60; T.run(1, () => ({ mx: 0, my: -1 })); ok('賭桌：往上走被桌子擋住', T.p.y > v.y - 5, T.p.y - v.y);
}
{
  const T = arena(['blade', 'alch'], 5, {}), r = roomAs(T, 'altar'), G = T.G, C = G.vm('CARD_COL'), R = T.Run.rows[1]; T.Run.offers = { 1: [], 2: [] };
  const z = G.makeCard('zap'), bs = G.vm('makeBoost')('exec', 2), base = G.makeCard('dagger'); R.left = [z, bs]; R.bag = [base]; R.right = []; G.vm('syncDeck')(1);
  ok('祭壇：左鍵只剩這一招、基本牌、強化都不能燒', !op(T, 1, { k: 'altar', u: z.u }) && !op(T, 1, { k: 'altar', u: base.u }) && !op(T, 1, { k: 'altar', u: bs.u }) && !r.used[1]);
  const y = G.makeCard('windcut'); R.left = [y, z, bs]; G.vm('syncDeck')(1); T.evs.length = 0; const did = op(T, 1, { k: 'altar', u: z.u }), ev = T.evs.find(e => e.k === 'burn');
  ok('祭壇：燒掉那張、插在上面的強化回備用區、畫面收到事件', did && ev && ev.s === 1 && ev.id === 'zap' && !R.left.includes(z) && !R.bag.includes(z) && R.bag.includes(bs) && r.used[1] === 1 && !r.used[2], J(ev));
  ok('祭壇：燒完等三選一的時候不能走、不能再燒', G.vm('owesPick')(1) && !op(T, 1, { k: 'altar', u: y.u }));
  // 斷線：房主那邊的東西整包傳過來一樣能選（等的時候、跳出來之後都是）
  const pk = G.vm('Run').pack ? J(G.vm('Run').pack()) : ''; ok('祭壇：等著的三選一跟著整包傳', pk.includes('"late":[{'), pk.length);
  T.run(1.3); const o = T.Run.offers[1][0]; ok('祭壇：三張都是另外兩色、每張插一張 1 級強化', o && o.altar && o.list.length === 3 && o.list.every(c => C[c.id] && C[c.id] !== C.zap) && new Set(o.list.map(c => c.id)).size === 3 && new Set(o.list.map(c => C[c.id])).size === 2 && o.bo.length === 3 && o.bo.every(b => b.lv === 1 && G.vm('BOOSTS')[b.id]), J(o));
  ok('祭壇：不能不選、不能重抽', !op(T, 1, { k: 'pick', n: 0, c: -1 }) && !G.vm('canReroll')(1, o) && !op(T, 1, { k: 'reroll', n: 0 }) && T.Run.offers[1].length === 1 && J(G.vm('Run').pack()).includes('"altar":1'));
  op(T, 1, { k: 'pick', n: 0, c: 1 }); const i = R.left.indexOf(o.list[1]); ok('祭壇：拿到的排到左鍵排、強化已經插上去；選完可以走', i > 0 && R.left[i + 1] === o.bo[1] && !G.vm('owesPick')(1), J(R.left));
  const Q = T.Run.rows[2]; Q.max = Q.left.filter(c => !G.vm('isBoost')(c)).length; const v = G.makeCard('zap'); G.vm('altarGot')(2, v, G.vm('makeBoost')('exec', 1)); ok('祭壇：左鍵排滿了（輕裝）放備用區', Q.bag.includes(v) && Q.bag.length >= 2);
}
{
  const T = arena(['blade', 'alch'], 9, {}), G = T.G; let win = 0, n = 200; T.Run.gold[1] = 1e9;
  for (let i = 0; i < n; i++) { roomAs(T, 'table'); T.Run.offers[1] = []; G.vm('cellarAuto')(1); if (T.Run.offers[1].length) win++; } ok('電腦玩家：賭桌一半猜中', win > 75 && win < 125, win);
  roomAs(T, 'altar'); T.Run.offers[1] = []; const R = T.Run.rows[1]; R.left = [G.makeCard('zap'), G.makeCard('windcut')]; R.bag = []; G.vm('cellarAuto')(1); ok('電腦玩家：祭壇燒一張、馬上拿到三選一', T.Run.offers[1].length === 1 && R.left.length === 1);
}
console.log(bad ? `沒過 ${bad} 項` : '全部通過');
process.exit(bad ? 1 : 0);
