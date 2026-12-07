// 打法型的檢查：每一型「有」和「沒有」、連段倍率、每個條件加成、每種招式加工，結果都要不一樣
//   node types.js
//   新增型、加成、加工卻沒在這裡加檢查 → 最後一項會失敗
'use strict';
const { loadGame } = require('./load');
let bad = 0;
const ok = (name, cond, info = '') => { if (!cond) bad++; console.log(`${cond ? '✓' : '✗'} ${name}${info ? '　' + info : ''}`); };
const r1 = x => Math.round(x * 100) / 100;

// 開一場：直接進戰鬥、清掉房間的蟲；build＝這人的構築
function fight(build = {}, char = 'blade') {
  const G = loadGame(), { W, Fac } = G;
  G.worldStart([{ slot: 1, name: 'T', char }]);
  Fac.offers[1] = null; Fac.left[1] = 0;
  Fac.build[1] = Object.assign({ lv: {}, bonus: [], mods: {} }, JSON.parse(JSON.stringify(build)));
  G.facOp(1, { k: 'ready', v: true });
  W.enemies = []; W.pending = []; W.started = true; W.waveT = 999;
  const p = W.players[0]; p.x = 800; p.y = 500; p.aim = 0; p.inv = 999;
  const v = G.vm;
  // 假人：血很多、不會動（暈著）
  const dummy = (x, y, o = {}) => { const e = v('spawnEnemy')('mite', x, y); Object.assign(e, { hp: 99999, maxhp: 99999, spawnT: 0, stun: 999 }, o); return e; };
  const lost = e => e.maxhp - e.hp;
  return { G, W, Fac, p, v, dummy, lost };
}
const step = (G, sec) => { for (let i = 0; i < Math.round(sec * 60); i++) G.worldUpdate(1 / 60); };
const idle = { mx: 0, my: 0, lmb: false, rmb: false, dash: false };
// 自己電腦打一下（判斷型 → 交給房主）：回傳這一下每隻扣多少
function hit(S, key, ids) {
  const { G, p, v } = S, es = ids.map(id => v('enemyById')(id)), before = es.map(e => e.hp);
  G.applyAct(p, { k: 'hit', key, ids, a: p.aim, ty: v('judgeHit')(p, ids) });
  return es.map((e, i) => r1(before[i] - e.hp));
}

// ---------- 1. 每一型：有練、條件符合 → 比較痛 ----------
{
  // 掃：一招打中 3 隻
  const one = (lv, n) => { const S = fight({ lv: { sweep: lv } }), es = []; for (let i = 0; i < n; i++) es.push(S.dummy(860, 470 + i * 30)); return hit(S, 'lmb0', es.map(e => e.id))[0]; };
  ok('掃：練了、打中 3 隻 → 比沒練痛', one(1, 3) > one(0, 3), `${one(1, 3)} vs ${one(0, 3)}`);
  ok('掃：打中 2 隻不算', one(1, 2) === one(0, 2));
}
{
  // 追：同一隻第 4 下起
  const run = lv => { const S = fight({ lv: { chase: lv } }), e = S.dummy(860, 500), out = []; for (let i = 0; i < 4; i++) out.push(hit(S, 'lmb0', [e.id])[0]); return out; };
  const a = run(1), b = run(0);
  ok('追：第 4 下起比較痛、前 3 下一樣', a[3] > b[3] && a[2] === b[2], `${a} vs ${b}`);
  const S = fight({ lv: { chase: 1 } }), e = S.dummy(860, 500), f = S.dummy(860, 540);
  for (let i = 0; i < 3; i++) hit(S, 'lmb0', [e.id]);
  hit(S, 'lmb0', [f.id]);
  ok('追：中間打到別隻就重算', S.p.chaseN === 1 && S.p.chaseId === f.id);
  for (let i = 0; i < 3; i++) hit(S, 'lmb0', [f.id]);
  S.G.stepPlayer(S.p, idle, S.G.CFG.TYPES.chase.gap + 0.1);
  ok('追：隔太久沒打就重算', S.p.chaseN === 0);
}
{
  // 反：衝刺後 1 秒內
  const run = (lv, age) => { const S = fight({ lv: { counter: lv } }), e = S.dummy(860, 500); S.p.dashAge = age; return hit(S, 'lmb0', [e.id])[0]; };
  ok('反：衝刺後馬上打 → 比較痛', run(1, 0.3) > run(0, 0.3), `${run(1, 0.3)} vs ${run(0, 0.3)}`);
  ok('反：太晚打不算', run(1, 1.5) === run(0, 1.5));
  // 真的按衝刺：stepPlayer 會把時間歸零、也告訴房主
  const S = fight({ lv: { counter: 1 } });
  S.G.stepPlayer(S.p, Object.assign({}, idle, { dash: true, mx: 1 }), 1 / 60);
  ok('反：按衝刺會開始計時', S.p.dashAge < 0.1 && S.W.t - S.p.lastDashW < 0.1);
}
{
  // 撞牆：被你打退、撞到場邊
  const run = lv => { const S = fight({ lv: { slam: lv } }), e = S.dummy(40, 500); e.kbBy = 1; e.kbT = S.W.t; e.kx = -400; step(S.G, 0.3); return r1(S.lost(e)); };
  ok('撞牆：練了 → 撞到場邊再受傷', run(1) > 0 && run(0) === 0, `${run(1)} vs ${run(0)}`);
  // 練了撞牆擊退比較遠
  const far = lv => { const S = fight({ lv: { slam: lv } }), e = S.dummy(860, 500); hit(S, 'lmb2', [e.id]); const x0 = e.x; step(S.G, 0.6); return Math.round(e.x - x0); };
  ok('撞牆：練了擊退比較遠', far(1) > far(0) + 20, `${far(1)} vs ${far(0)}`);
}
{
  // 全部走真的流程：按住左鍵砍三隻（stepPlayer → 判斷 → 房主），有跳型
  const S = fight({ lv: { sweep: 1 } }), fx = [];
  S.W.onFx = ev => fx.push(ev);
  for (let i = 0; i < 3; i++) S.dummy(860, 470 + i * 30);
  for (let i = 0; i < 20; i++) { S.G.stepPlayer(S.p, Object.assign({}, idle, { lmb: true, aim: 0, ax: 900, ay: 500 }), 1 / 60); S.G.worldUpdate(1 / 60); }
  ok('真的出招：打出掃、跳字', fx.some(e => e.k === 'type' && e.ty.includes('sweep')) && S.W.stats[1].types.sweep >= 1);
}

// ---------- 2. 連段倍率：換型升、同型降、太久歸零 ----------
{
  const S = fight({ lv: { sweep: 1, chase: 1 } }), tm = S.v('typeMul'), p = S.p, T = S.G.CFG.TYPES.combo;
  tm(p, ['sweep'], 3); const c1 = p.combo;
  tm(p, ['chase'], 1); const c2 = p.combo;
  tm(p, ['chase'], 1); const c3 = p.combo;
  ok('連段：換型升、同型降', c2 > c1 && c3 < c2, `${c1} → ${c2} → ${c3}`);
  for (let i = 0; i < 30; i++) tm(p, [i % 2 ? 'sweep' : 'chase'], 3);
  ok('連段：最高 ×' + T.max, p.combo === T.max);
  step(S.G, T.hold + 0.1);
  ok('連段：太久沒打出型就回 ×1', p.combo === 1);
  ok('連段：沒練的型不算', tm(p, ['counter'], 1) === null && p.combo === 1);
}
{
  // 型升級：倍率變大
  const S = fight({ lv: { sweep: 3 } }), S2 = fight({ lv: { sweep: 1 } });
  ok('型等級：Lv3 比 Lv1 倍率高', S.v('typeMul')(S.p, ['sweep'], 3).all > S2.v('typeMul')(S2.p, ['sweep'], 3).all);
}
{
  // 王的弱點：蟲母被掃 ×1.5、被反 ×0.5
  const S = fight({ lv: { sweep: 1, counter: 1 } });
  S.G.jumpToBoss(); step(S.G, 0.3);
  const b = S.W.boss, k = t => S.v('typeMul')(S.p, [t], 3).perE(b);
  ok('王：蟲母怕掃、不怕反', k('sweep') > 1.4 && k('counter') < 0.6, `掃 ×${r1(k('sweep'))}、反 ×${r1(k('counter'))}`);
}

// ---------- 3. 每個條件加成：有和沒有不一樣 ----------
//   each(有沒有這個加成) → 一個數字
const mulOf = (bonus, lv, types, n, prev, e) => { const S = fight({ lv, bonus }); S.p.cLast = prev || null; const tm = S.v('typeMul')(S.p, types, n); return tm ? r1(tm.all * (e ? tm.perE(e(S)) : 1)) : 0; };
const judge = (bonus, lv, setup) => { const S = fight({ lv, bonus }); return S.v('judgeHit')(S.p, setup(S)).join(); };
const BON = {
  sweepWide: b => mulOf(b, { sweep: 1 }, ['sweep'], 6),
  sweepTwo: b => judge(b, { sweep: 1 }, S => [S.dummy(860, 480).id, S.dummy(860, 520).id]),
  chaseHunt: b => mulOf(b, { chase: 1 }, ['chase'], 1, null, S => S.dummy(860, 500, { elite: 1 })),
  chaseQuick: b => { const S = fight({ lv: { chase: 1 }, bonus: b }), e = S.dummy(860, 500), J = S.v('judgeHit'); J(S.p, [e.id]); J(S.p, [e.id]); return J(S.p, [e.id]).join(); },
  counterHeavy: b => mulOf(b, { counter: 1 }, ['counter'], 1),
  counterLong: b => judge(b, { counter: 1 }, S => { S.p.dashAge = 1.3; return [S.dummy(860, 500).id]; }),
  slamHard: b => { const S = fight({ lv: { slam: 1 }, bonus: b }); return S.v('slamDmg')(S.v('build')(1)) + '/' + S.v('kbMul')(S.v('build')(1)); },
  linkSC: b => mulOf(b, { sweep: 1, chase: 1 }, ['chase'], 1, 'sweep'),
  linkCS: b => mulOf(b, { counter: 1, slam: 1 }, ['slam'], 1, 'counter'),
  linkCW: b => mulOf(b, { counter: 1, sweep: 1 }, ['sweep'], 3, 'counter'),
  linkCC: b => mulOf(b, { counter: 1, chase: 1 }, ['chase'], 1, 'counter'),
  dual: b => mulOf(b, { sweep: 1, counter: 1 }, ['sweep', 'counter'], 3),
  execute: b => mulOf(b, { sweep: 1 }, ['sweep'], 3, null, S => S.dummy(860, 500, { hp: 10 })),
  bossSlayer: b => { const S = fight({ lv: { sweep: 1 }, bonus: b }); S.G.jumpToBoss(); step(S.G, 0.3); return r1(S.v('typeMul')(S.p, ['sweep'], 3).perE(S.W.boss)); },
  comboHigh: b => { const S = fight({ lv: { sweep: 1, chase: 1 }, bonus: b }); for (let i = 0; i < 30; i++) S.v('typeMul')(S.p, [i % 2 ? 'sweep' : 'chase'], 3); return S.p.combo; },
  comboKeep: b => { const S = fight({ lv: { sweep: 1, chase: 1 }, bonus: b }), tm = S.v('typeMul'); tm(S.p, ['sweep'], 3); tm(S.p, ['chase'], 1); tm(S.p, ['chase'], 1); return S.p.combo; },
  sweepIsChase: b => judge(b, { sweep: 1, chase: 1 }, S => [S.dummy(860, 470).id, S.dummy(860, 500).id, S.dummy(860, 530).id]),
};
{
  const G = loadGame();
  for (const id of Object.keys(G.BONUSES)) {
    if (!BON[id]) { ok(`加成 ${G.BONUSES[id].name}：沒有檢查`, false); continue; }
    const a = BON[id]([id]), b = BON[id]([]);
    ok(`加成 ${G.BONUSES[id].name}：有 ${a}／沒有 ${b}`, String(a) !== String(b));
  }
}

// ---------- 4. 每種招式加工：招式真的變了（打得到的不一樣） ----------
// 劍士：在自己電腦真的出招，數打中幾下
function swingHits(mods, place, input, sec = 1.2) {
  const S = fight({ mods }), es = place(S), hits = {};
  S.W.report = (p, m) => { if (m.k === 'hit') for (const id of m.ids) hits[id] = (hits[id] || 0) + 1; S.G.applyAct(p, m); };
  for (let i = 0; i < sec * 60; i++) { S.G.stepPlayer(S.p, Object.assign({}, idle, input(i)), 1 / 60); S.G.worldUpdate(1 / 60); }
  return es.map(e => hits[e.id] || 0).join(',');
}
const lmbOnce = i => ({ lmb: i === 0, aim: 0 });
const lmbHold = () => ({ lmb: true, aim: 0 });
const rmbOnce = i => ({ rmb: i === 0, aim: 0 });
const MOD_CHECK = {
  // 三段斬：拉長＝打得到比較遠的；旋轉＝最後一刀打得到背後；切割＝按住砍會多一刀
  'cut.combo': m => swingHits(m, S => [S.dummy(870, 500)], lmbHold, 1.5),
  'rotate.combo': m => swingHits(m, S => [S.dummy(730, 500)], lmbHold, 1.3),
  'extend.combo': m => swingHits(m, S => [S.dummy(800 + 86 + 10 + 12, 500)], lmbOnce, 0.4),
  // 突進斬：切割＝再衝一段；旋轉＝衝完轉一圈；拉長＝衝比較遠
  'cut.dashslash': m => swingHits(m, S => [S.dummy(800 + 250 + 80, 500)], rmbOnce, 0.8),
  'rotate.dashslash': m => swingHits(m, S => [S.dummy(800 + 250, 570)], rmbOnce, 0.8),
  'extend.dashslash': m => swingHits(m, S => [S.dummy(800 + 250 + 65, 500)], rmbOnce, 0.8),
};
{
  const G = loadGame();
  const keyOf = kind => (Object.keys(G.CHARS).map(c => ['lmb', 'rmb'].find(k => G.CHARS[c][k].kind === kind) && [c, ['lmb', 'rmb'].find(k => G.CHARS[c][k].kind === kind)]).find(Boolean));
  for (const id of Object.keys(G.MODS)) for (const kind of Object.keys(G.MODS[id].kinds)) {
    const [ch, key] = keyOf(kind), name = `加工 ${G.MODS[id].name}・${G.CHARS[ch][key].name}`;
    const chk = MOD_CHECK[`${id}.${kind}`];
    if (chk) { const a = chk({ [key]: { [id]: 1 } }), b = chk({}); ok(`${name}：打中 ${a}／沒加工 ${b}`, a !== b); continue; }
    // 毒師、守衛的招：資料有變（範圍）
    const a = JSON.stringify(G.moveSet(ch, { [key]: { [id]: 1 } })[key]), b = JSON.stringify(G.moveSet(ch, {})[key]);
    ok(`${name}：招式資料變了`, a !== b, G.moveText(ch, key, { [key]: { [id]: 1 } }));
  }
  ok('加工兩次比一次更多', G.moveSet('blade', { lmb: { cut: 2 } }).lmb.steps.length === 5);
}

// ---------- 5. 卡片說明都產生得出來（沒有 undefined） ----------
{
  const S = fight({ lv: { sweep: 1 } }), cards = [];
  for (const id of S.G.TYPE_IDS) cards.push({ k: 'lv', id });
  for (const id of Object.keys(S.G.BONUSES)) cards.push({ k: 'bonus', id });
  for (const id of Object.keys(S.G.MODS)) for (const key of ['lmb', 'rmb']) if (S.v('modOk')('blade', key, id)) cards.push({ k: 'mod', id, key });
  const badText = cards.filter(c => /undefined|NaN/.test(S.G.cardName(c, 'blade') + S.G.cardText(c, 1)));
  ok(`每張卡的名字和說明都正常（${cards.length} 張）`, !badText.length, badText.map(c => c.id).join());
}

console.log(bad ? `沒過 ${bad} 項` : '全部通過');
