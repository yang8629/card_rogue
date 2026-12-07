// 機關盡出 · types.js：打法型（主要玩法，見 docs/設計方向.md「主要玩法：打法型」）
//   型＝你這一下打出了什麼（掃、追、反、撞牆）；型等級＝這型的倍率；條件加成＝某些條件下倍率更高、或改規則；
//   招式加工＝改自己招式的形狀（讓想要的型更好打出來）；連段倍率＝換型連起來越打越高、同一型一直打會掉。
//   判斷：掃、追、反在自己電腦算（跟「打中誰」一起送給房主，合作遊戲不防作弊）；撞牆、倍率、連段在房主算。
//   每人這局的構築存在 Fac.build[slot]（factory.js），房主改、廣播給大家。
'use strict';

const TY = CFG.TYPES;

// ---------- 型 ----------
//   text(B)：說明（B＝這個人的構築，條件會被加成改）
const PLAY_TYPES = {
  sweep: { name: '掃', col: '#4fd1ff', text: B => `一招打中 ${sweepN(B)} 隻以上` },
  chase: { name: '追', col: '#ffb14a', text: B => `同一隻敵人被你連續打中，第 ${chaseN(B)} 下起每下都算（打到別隻、或隔 ${TY.chase.gap} 秒沒打牠就重算）` },
  counter: { name: '反', col: '#6bff8f', text: B => `衝刺開始後 ${counterT(B)} 秒內打中` },
  slam: { name: '撞牆', col: '#ff5a7a', text: B => `被你打退的敵人 ${TY.slam.t} 秒內撞到場邊或柱子：再受 ${slamDmg(B)} 傷害（練了這型，你的擊退 ×${kbMul(B)}）` },
};
const TYPE_IDS = Object.keys(PLAY_TYPES);

// 這個人的構築（沒有就給空的）
const build = slot => (Fac.build && Fac.build[slot]) || { lv: {}, bonus: [], mods: {} };
const hasB = (B, id) => B.bonus.includes(id);
const lvOf = (B, t) => B.lv[t] || 0;
const lvMul = lv => (lv > 0 ? TY.lv.base + TY.lv.per * (lv - 1) : 1);
// 規則會被加成改的數字
const sweepN = B => TY.sweep.n - (hasB(B, 'sweepTwo') ? 1 : 0);
const chaseN = B => TY.chase.n - (hasB(B, 'chaseQuick') ? 1 : 0);
const counterT = B => TY.counter.t + (hasB(B, 'counterLong') ? BONUSES.counterLong.v : 0);
const slamDmg = B => TY.slam.dmg + (hasB(B, 'slamHard') ? BONUSES.slamHard.v : 0);
// 擊退倍率：練了撞牆才變大（撞牆的條件要推得到牆）
const kbMul = B => (lvOf(B, 'slam') ? TY.slam.kb : 1) * (hasB(B, 'slamHard') ? BONUSES.slamHard.kb : 1);
const comboMax = B => TY.combo.max + (hasB(B, 'comboHigh') ? BONUSES.comboHigh.v : 0);

// ---------- 條件加成 ----------
//   拿了就一直在（不替換、沒有格數上限），同一個不會再出現。
//   add(ctx)：這一下整體倍率加多少；mul(ctx)：整體倍率乘多少；perE(ctx, e)：對某一隻多加多少；v＝說明用的數字
//   ty：跟哪幾型有關（獎勵比較常出跟你練的型有關的）；rare：改規則的，比較少出
//   ctx = { p, B, types（這一下的型）, prev（上一個型）, n（打中幾隻） }
const link = (a, b) => ctx => (ctx.types.includes(a) && ctx.prev === b) || (ctx.types.includes(b) && ctx.prev === a);
const BONUSES = {
  sweepWide: { name: '橫掃千軍', ty: ['sweep'], v: 0.3, text: o => `掃：從第 4 隻起，每多打中 1 隻倍率 +${o.v}`, add: (ctx, o) => (ctx.types.includes('sweep') ? o.v * Math.max(0, ctx.n - 3) : 0) },
  sweepTwo: { name: '一網打盡', ty: ['sweep'], rare: 1, text: () => '掃：打中 2 隻就算' },
  chaseHunt: { name: '獵首', ty: ['chase'], v: 1, text: o => `追：打精英或王時倍率 +${o.v}`, perE: (ctx, e, o) => (ctx.types.includes('chase') && (e === W.boss || e.elite) ? o.v : 0) },
  chaseQuick: { name: '緊咬', ty: ['chase'], rare: 1, text: () => '追：第 3 下就開始算' },
  counterHeavy: { name: '後發先至', ty: ['counter'], v: 1, text: o => `反：倍率 +${o.v}`, add: (ctx, o) => (ctx.types.includes('counter') ? o.v : 0) },
  counterLong: { name: '見切', ty: ['counter'], v: 0.6, rare: 1, text: o => `反：時間多 ${o.v} 秒` },
  slamHard: { name: '重摔', ty: ['slam'], v: 14, kb: 1.6, text: o => `撞牆：傷害 +${o.v}；你的擊退再 ×${o.kb}` },
  linkSC: { name: '收網', ty: ['sweep', 'chase'], v: 2, text: o => `從掃接到追、或從追接到掃：這一下倍率 ×${o.v}`, mul: (ctx, o) => (link('sweep', 'chase')(ctx) ? o.v : 1) },
  linkCS: { name: '借力', ty: ['counter', 'slam'], v: 2, text: o => `從反接到撞牆、或從撞牆接到反：這一下倍率 ×${o.v}`, mul: (ctx, o) => (link('counter', 'slam')(ctx) ? o.v : 1) },
  linkCW: { name: '迴身斬', ty: ['counter', 'sweep'], v: 2, text: o => `從反接到掃、或從掃接到反：這一下倍率 ×${o.v}`, mul: (ctx, o) => (link('counter', 'sweep')(ctx) ? o.v : 1) },
  linkCC: { name: '窮追', ty: ['counter', 'chase'], v: 2, text: o => `從反接到追、或從追接到反：這一下倍率 ×${o.v}`, mul: (ctx, o) => (link('counter', 'chase')(ctx) ? o.v : 1) },
  dual: { name: '一石二鳥', ty: [], v: 1.5, text: o => `一下同時打出兩型以上：倍率 ×${o.v}`, mul: (ctx, o) => (ctx.types.length >= 2 ? o.v : 1) },
  execute: { name: '處決', ty: [], v: 1, text: o => `打出型的那一下，對血量 ${Math.round(TY.executeHp * 100)}% 以下的敵人倍率 +${o.v}`, perE: (ctx, e, o) => (e.hp <= e.maxhp * TY.executeHp ? o.v : 0) },
  bossSlayer: { name: '屠王', ty: [], v: 0.6, text: o => `打出型的那一下，對王倍率 +${o.v}`, perE: (ctx, e, o) => (e === W.boss ? o.v : 0) },
  comboHigh: { name: '狂熱', ty: [], v: 1, rare: 1, text: o => `連段倍率上限 +${o.v}（${TY.combo.max} → ${TY.combo.max + o.v}）` },
  comboKeep: { name: '不鬆手', ty: [], rare: 1, text: () => '同一型連續打出時，連段倍率不會往下掉（只是不升）' },
  sweepIsChase: { name: '亂刀', ty: ['sweep', 'chase'], rare: 1, text: () => '打出掃的那一下也算追' },
};
const bonusText = id => BONUSES[id].text(BONUSES[id]);

// ---------- 招式加工 ----------
//   每種加工對不同的招式種類做不同的事（kinds[招式種類](def, 次數) 改招式的資料）；同一招可以加工很多次，效果累積。
//   沒有列在 kinds 裡的招式不能做這種加工。說明 text(kind) 從數字產生。
const MODS = {
  cut: {
    name: '切割', col: '#ffb14a',
    kinds: {
      // 三段斬：重擊前多一刀輕的（好打追）
      combo(d, n) { const light = d.steps[0]; for (let i = 0; i < n; i++) d.steps.splice(d.steps.length - 1, 0, Object.assign({}, light)); },
      // 突進斬：衝完自動往同方向再衝一段（再砍一次）
      dashslash(d, n) { d.segs = 1 + n; },
    },
    text: k => (k === 'combo' ? '重擊前多一刀輕的（好打追）' : `衝完自動往同方向再衝一段（距離 ×${TY.mod.segDist}、傷害 ×${TY.mod.segDmg}），同一隻會被砍兩次`),
  },
  rotate: {
    name: '旋轉', col: '#4fd1ff',
    kinds: {
      // 三段斬：從最後一刀往前，變成轉一圈（好打掃）
      combo(d, n) { for (let i = 0; i < n && i < d.steps.length; i++) { const s = d.steps[d.steps.length - 1 - i]; s.arc = Math.PI * 2; s.range *= TY.mod.spinRange; s.spin = 1; } },
      // 突進斬：衝完原地轉一圈砍
      dashslash(d, n) { d.spinN = n; },
    },
    text: k => (k === 'combo' ? `最後一刀變成轉一圈（範圍 ×${TY.mod.spinRange}，好打掃）；再加工就從後面往前多一刀` : `衝完原地轉一圈砍（半徑 ${TY.mod.spinR}，傷害 ×${TY.mod.spinDmg}）`),
  },
  extend: {
    name: '拉長', col: '#6bff8f',
    kinds: {
      combo(d, n) { const k = Math.pow(TY.mod.ext, n); for (const s of d.steps) { s.range *= k; s.arc = Math.min(Math.PI * 2, s.arc * Math.pow(TY.mod.extArc, n)); } },
      dashslash(d, n) { const k = Math.pow(TY.mod.ext, n); d.dist *= k; d.width *= k; },
      bash(d, n) { const k = Math.pow(TY.mod.ext, n); d.range *= k; d.arc = Math.min(Math.PI * 2, d.arc * Math.pow(TY.mod.extArc, n)); },
      vial(d, n) { d.r *= Math.pow(TY.mod.ext, n); },
      detonate(d, n) { d.r *= Math.pow(TY.mod.ext, n); },
      roar(d, n) { d.r *= Math.pow(TY.mod.ext, n); },
    },
    text: () => `範圍 ×${TY.mod.ext}`,
  },
};
const MOVE_KEYS = ['lmb', 'rmb'];
const modOk = (ch, key, id) => !!MODS[id].kinds[CHARS[ch][key].kind];

// 加工後的招式：{ lmb, rmb, defs: { 招式代號: 資料 } }；照構築快取
const moveCache = new Map();
function moveSet(ch, mods) {
  const ck = ch + JSON.stringify(mods || {});
  if (moveCache.has(ck)) return moveCache.get(ck);
  const C = CHARS[ch], out = { defs: {} };
  for (const key of MOVE_KEYS) {
    const d = JSON.parse(JSON.stringify(C[key])), M = (mods && mods[key]) || {};
    for (const id of Object.keys(MODS)) if (M[id] && MODS[id].kinds[d.kind]) MODS[id].kinds[d.kind](d, M[id]);
    out[key] = d;
    if (d.kind === 'combo') d.steps.forEach((s, i) => { out.defs['lmb' + i] = s; });
    else if (d.kind === 'dashslash') {
      out.defs.rmb = d;
      for (let i = 1; i < (d.segs || 1); i++) out.defs['rmb' + i] = Object.assign({}, d, { dist: d.dist * TY.mod.segDist, dmg: d.dmg * TY.mod.segDmg });
      if (d.spinN) out.defs.rmbS = { range: TY.mod.spinR * (1 + 0.2 * (d.spinN - 1)), arc: Math.PI * 2, dmg: d.dmg * TY.mod.spinDmg * (1 + 0.3 * (d.spinN - 1)), dur: 0.24, hitAt: 0.08, kb: 120, spin: 1, hitStop: 0.05 };
    } else out.defs[key] = d;
  }
  moveCache.set(ck, out);
  return out;
}
const movesOf = p => moveSet(p.char, build(p.slot).mods);
// 招式代號 → 這個玩家加工後的招式資料
const moveDef = (p, key) => (p ? movesOf(p).defs[key] : null);
// 招式加工完的樣子（說明用）
function moveText(ch, key, mods) {
  const d = moveSet(ch, mods)[key], base = CHARS[ch][key];
  if (d.kind === 'combo') {
    const spins = d.steps.filter(s => s.spin).length, k = d.steps[0].range / base.steps[0].range;
    return `${d.steps.length} 段斬${spins ? `（後 ${spins} 刀轉一圈）` : ''}${k > 1.01 ? `，範圍 ×${k.toFixed(2)}` : ''}`;
  }
  if (d.kind === 'dashslash') return `突進斬 ${Math.round(d.dist)}${(d.segs || 1) > 1 ? `，衝 ${d.segs} 段` : ''}${d.spinN ? '，衝完轉一圈' : ''}`;
  const r = d.r || d.range, r0 = base.r || base.range;
  return `${d.name}${r > r0 * 1.01 ? `，範圍 ×${(r / r0).toFixed(2)}` : ''}`;
}

// ---------- 判斷（自己電腦：stepPlayer 出招打中時） ----------
// 追的計數、衝刺後的時間記在自己的角色身上（p.chaseId／chaseN／chaseT、p.dashAge）
function judgeHit(p, ids) {
  const B = build(p.slot), out = [];
  if (!ids.length) return out;
  if (ids.includes(p.chaseId)) p.chaseN++; else { p.chaseId = ids[0]; p.chaseN = 1; }
  p.chaseT = TY.chase.gap;
  const sweep = ids.length >= sweepN(B);
  if (sweep) out.push('sweep');
  if (p.chaseN >= chaseN(B) || (sweep && hasB(B, 'sweepIsChase'))) out.push('chase');
  if (p.dashAge <= counterT(B)) out.push('counter');
  return out.filter(t => lvOf(B, t) > 0);
}
// 出手前預告：這一下（下一刀）打中的話會是哪些型（只列練過的）
function previewTypes(p) {
  const B = build(p.slot), M = movesOf(p), out = [];
  if (p.dashAge <= counterT(B)) out.push('counter');
  const L = M.lmb;
  const def = L.kind === 'combo' ? L.steps[p.comboT > 0 ? (p.comboStep + 1) % L.steps.length : 0] : L.kind === 'bash' ? L : null;
  if (def) {
    const ids = coneHits(p, p.aim, def.range, def.arc);
    if (ids.length >= sweepN(B)) out.push('sweep');
    if (ids.includes(p.chaseId) && p.chaseN + 1 >= chaseN(B)) out.push('chase');
  }
  return out.filter(t => lvOf(B, t) > 0);
}

// ---------- 倍率（房主） ----------
// 這一下的型 → 更新連段倍率，回傳 { all（整體倍率）, perE(e)（對某一隻再乘多少） }
function typeMul(p, types, n) {
  const B = build(p.slot);
  types = (types || []).filter(t => PLAY_TYPES[t] && lvOf(B, t) > 0);
  if (!types.length) return null;
  const main = types.reduce((a, t) => (lvOf(B, t) > lvOf(B, a) ? t : a), types[0]), prev = p.cLast;
  // 連段：換型往上、同型往下（「不鬆手」不往下）
  if (main !== prev) p.combo = (p.combo || 1) + TY.combo.step;
  else if (!hasB(B, 'comboKeep')) p.combo = (p.combo || 1) - TY.combo.step;
  p.combo = clamp(p.combo || 1, 1, comboMax(B));
  p.cLast = main; p.cT = TY.combo.hold; p.recent = [main].concat(p.recent || []).slice(0, 3);
  const ctx = { p, B, types, prev, n };
  let add = 0, mul = 1;
  for (const t of types) mul *= lvMul(lvOf(B, t));
  for (const id of B.bonus) { const o = BONUSES[id]; if (o.add) add += o.add(ctx, o); if (o.mul) mul *= o.mul(ctx, o); }
  const all = (mul + add) * p.combo;
  const W0 = W.stats[p.slot];
  if (W0) { for (const t of types) W0.types[t] = (W0.types[t] || 0) + 1; W0.comboSum += p.combo; W0.comboN++; }
  return {
    types, main, all,
    perE(e) {
      let k = 1, ex = 0;
      const BW = e === W.boss && BOSSES[e.kind] && BOSSES[e.kind].typeMul;
      if (BW) for (const t of types) if (BW[t]) k *= BW[t];
      for (const id of B.bonus) { const o = BONUSES[id]; if (o.perE) ex += o.perE(ctx, e, o); }
      return k * (all + ex * p.combo) / all;
    },
  };
}
// 打出型：跳字（每一招一次，跳在第一隻身上）
function typeFx(p, tm, e) {
  if (!tm || !e) return;
  emitFx({ k: 'type', s: p.slot, x: Math.round(e.x), y: Math.round(e.y - e.r - 26), ty: tm.types, mul: Math.round(tm.all * 10) / 10 });
}
// 每幀（房主）：連段倍率太久沒打出型就歸零
function updateCombo(dt) {
  for (const p of W.players) if (p.cT > 0) { p.cT -= dt; if (p.cT <= 0) { p.combo = 1; p.cLast = null; p.recent = []; } }
}

// 撞牆（房主，敵人移動後）：被打退的敵人撞到場邊或柱子
function checkSlam(e, wall) {
  if (!wall || !e.kbBy || W.t - e.kbT > TY.slam.t || Math.hypot(e.kx, e.ky) < TY.slam.speed) return;
  const p = playerBySlot(e.kbBy);
  e.kbBy = 0;
  if (!p) return;
  const B = build(p.slot), tm = typeMul(p, ['slam'], 1);
  if (!tm) return;
  e.kx *= 0.2; e.ky *= 0.2;
  emitFx({ k: 'slam', x: Math.round(e.x), y: Math.round(e.y) });
  typeFx(p, tm, e);
  hitEnemy(e, slamDmg(B), p.slot, { ignoreShield: 1, heavy: 1, noStr: 1, mul: tm.all * tm.perE(e) });
}

// 王哪型打牠比較痛（開章公開）
const bossTypeText = B => Object.entries(B.typeMul || {}).map(([t, k]) => `${PLAY_TYPES[t].name}打牠 ×${k}`).join('、');
// 說明：這個人練的型（給工廠面板、HUD）
const typeLine = (B, t) => `${PLAY_TYPES[t].name} Lv${lvOf(B, t)}（×${lvMul(lvOf(B, t))}）`;
