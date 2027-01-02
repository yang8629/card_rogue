// 牌的檢查：每個特性、每個遺物「有」和「沒有」各跑一次，結果要不一樣（新增的沒寫檢查會失敗）；招式牌＋強化牌；多人（隊友的牌房主查得到）
//   node cards.js
'use strict';
const { loadGame, pickFirst, FIRST } = require('./load');
let bad = 0;
const ok = (name, cond, info = '') => { if (!cond) bad++; console.log(`${cond ? '✓' : '✗'} ${name}${info ? '　' + info : ''}`); };
const DT = 1 / 60;

// 開一局、進一間戰鬥房（不放蟲、不會清完），玩家站在中間朝右
function arena(team = ['blade'], pre) {
  const G = loadGame(), { W, Run } = G;
  G.CFG.CHAR = {}; G.CFG.CARD.moveMul = 1; G.CFG.FINISH.finChar = {}; G.CFG.FINISH.low = 0; G.CFG.FINISH.aa.max = 1;   // 牌的數字照沒有角色倍率比，倍率、收尾最少（low）、連放（aa）另外測
  if (pre) pre(G);   // 開局前改設定
  G.worldStart(team.map((c, i) => ({ slot: i + 1, name: c, char: c })));
  pickFirst(G);
  const r = Run.rooms.find(x => x.kind === 'fight');
  // 牌的測試把打架那間搬到地圖原點，座標照房間裡的寫（不在原點的房間由 systems.js、smoke.js 測）
  //   房型全部用 throne（整片長方形、四根柱子）：座標照以前的寫法，房型另外在 systems.js 測
  const gx = r.gx, gy = r.gy; for (const x of Run.rooms) { x.gx -= gx; x.gy -= gy; x.shape = 'throne'; }
  G.vm('terrainReset')();
  for (const p of W.players) G.enterRoom(p, r.id, null);
  // 流程停在出怪前（測試自己放怪）
  r.step = G.ROOM_FLOW.fight.indexOf('intro'); Object.assign(W, { stepOn: true, stepT: -1e9, pending: [] });
  for (const p of W.players) { p.x = 600; p.y = 500; p.inv = 99; p.aim = 0; }
  G.CFG.CRIT.mul = 1;   // 測試的怪都暈著（stun 99）會一直爆擊：牌的數字照沒爆擊比，爆擊另外在「爆擊」那段測
  return { G, W, Run, p: W.players[0] };
}
function foe(G, x, y, type = 'mite', o = {}) {
  const e = G.vm('spawnEnemy')(type, x, y);
  Object.assign(e, { spawnT: 0, hp: 5000, maxhp: 5000, stun: 99, cd: 99, a: Math.PI }, o);
  return e;
}
// 牌組只放這一張，翻出來砍一下，跑 sec 秒（stun 99 的怪不會動；暈的秒數另外看）
function swing(S, card, sec = 1, inp = {}) {
  const { G, W, Run, p } = S;
  Run.decks[p.slot] = [card]; p.pile = []; p.force = null; p.act = null; p.later = [];
  const x0 = p.x, y0 = p.y;
  for (let i = 0; i < sec * 60; i++) {
    G.stepPlayer(p, Object.assign({ mx: 0, my: 0, lmb: i === 0, lmbP: i === 0, aim: 0, ax: p.x + 200, ay: p.y }, inp), DT);
    G.worldUpdate(DT);
  }
  return { dx: p.x - x0, dy: p.y - y0 };
}
// 牌組照順序放這幾張，按住左鍵出完 n 張就放開（回傳每一張出手前後敵人掉的血）
function combo(S, cards, e, n = cards.length) {
  const { G, W, Run, p } = S, st = W.stats[p.slot], plays = () => Object.values(st.played).reduce((a, b) => a + b, 0), out = [];
  Run.decks[p.slot] = cards; p.pile = []; p.force = null; p.act = null; p.later = [];
  const n0 = plays(), x0 = e.x, y0 = e.y; let last = dmgOf(e), k = 0;
  for (let i = 0; i < 240 && (plays() - n0 < n || p.act || p.later.length); i++) {
    if (!e.away) { e.x = x0; e.y = y0; e.kx = e.ky = 0; }   // 釘在原地（擊退不會把牠推出範圍）；e.away：測打空
    const press = plays() - n0 < n && !p.act;
    G.stepPlayer(p, { mx: 0, my: 0, lmb: press, lmbP: press, aim: 0, ax: p.x + 200, ay: p.y }, DT);
    G.worldUpdate(DT);
    if (plays() - n0 > k) { k = plays() - n0; out.push(Math.round(dmgOf(e) - last)); last = dmgOf(e); }
  }
  out.push(Math.round(dmgOf(e) - last));   // 最後一張打中的
  return out.slice(1);
}
// 跑 n 幀：inp(i) 給這一幀的按鍵（沒給的照預設：不動、往右瞄）
function tick(S, n, inp = () => ({})) {
  const { G, p } = S;
  for (let i = 0; i < n; i++) { G.stepPlayer(p, Object.assign({ mx: 0, my: 0, aim: 0, ax: p.x + 200, ay: p.y }, inp(i)), DT); G.worldUpdate(DT); }
}
const card = (G, id, tr) => { const c = G.makeCard(id); if (tr) c.tr = tr; return c; };
const dmgOf = e => e.maxhp - e.hp;

// ---------- 1. 每張牌：招式資料、說明產生得出來 ----------
{
  const G = loadGame();
  let n = 0;
  for (const id of Object.keys(G.CARDS)) { const d = G.cardDef({ id, tr: G.CARDS[id].tr }); if (d && (d.dmg > 0 || G.hasFx(d, 'nock')) && d.range > 0 && d.dur > 0 && G.cardText({ id, tr: G.CARDS[id].tr })) n++; }
  ok('每張牌都有招式資料和說明', n === Object.keys(G.CARDS).length, `${n} 張`);
  let poolOk = true;
  for (const ch of G.CHAR_IDS) for (const id of G.CHARS[ch].pool.concat(G.CHARS[ch].basic)) if (!G.CARDS[id]) poolOk = false;
  ok('角色的基本牌、牌池都是存在的牌', poolOk);
  // 特性的圖示（card_art.js 的 TRAIT_ART，畫面檔不在 node 載入，照原始碼找）：沒有的話卡片徽章是空的
  const art = require('fs').readFileSync(__dirname + '/../js/card_art.js', 'utf8'), noArt = Object.keys(G.TRAITS).filter(t => !new RegExp('^  ' + t + ': \\{$', 'm').test(art));
  ok('每個特性都有圖示（TRAIT_ART）', !noArt.length, noArt.join('、'));
}

// ---------- 2. 每個特性：有／沒有 ----------
const TESTS = {
  knock(S, tr) { const e = foe(S.G, 680, 500); const x0 = e.x; e.stun = 0; e.cd = 99; swing(S, card(S.G, 'slash', tr), 0.5); return Math.round(e.x - x0); },
  pierce(S, tr) { const e = foe(S.G, 680, 500, 'shield', { stun: 0, a: Math.PI }); S.G.ENEMIES.shield.speed = 0; swing(S, card(S.G, 'slash', tr), 0.4); return Math.round(dmgOf(e)); },
  spin(S, tr) { const e = foe(S.G, 540, 500); swing(S, card(S.G, 'slash', tr), 0.6); return Math.round(dmgOf(e)); },
  fly(S, tr) { const e = foe(S.G, 840, 500); swing(S, card(S.G, 'slash', tr), 0.6); return Math.round(dmgOf(e)); },
  stun(S, tr) { const e = foe(S.G, 680, 500, 'mite', { stun: 0 }); swing(S, card(S.G, 'slash', tr), 0.18); return +e.stun.toFixed(2); },
  step(S, tr) { return Math.round(swing(S, card(S.G, 'slash', tr), 0.5).dx); },
  hop(S, tr) { return Math.round(swing(S, card(S.G, 'slash', tr), 0.5).dx); },
  twice(S, tr) { const e = foe(S.G, 680, 500); swing(S, card(S.G, 'slash', tr), 0.6); return Math.round(dmgOf(e)); },
  parry(S, tr) { const { G, p } = S; S.Run.decks[1] = [card(G, 'slash', tr)]; p.pile = []; p.dInv = 0; G.stepPlayer(p, { mx: 0, my: 0, lmb: true, lmbP: true, aim: 0, ax: 800, ay: 500 }, DT); return +p.dInv.toFixed(2); },
  // 重箭：牌組 [斬, 斬(特性)]，第二張有重箭 → 傷害加倍
  heavyshot(S, tr) { const { G, p, Run } = S; Run.decks[1] = [card(G, 'slash', []), card(G, 'slash', tr)]; p.pile = []; const L = G.vm('peekCards')(p, 2); return G.moveDef(p, L[1].key).dmg; },
  // 連擊：斬、斬、重斬（重斬沒有連擊 → 一次用掉前面存的）
  chain(S, tr) { const e = foe(S.G, 680, 500); combo(S, [card(S.G, 'slash', tr), card(S.G, 'slash', tr), card(S.G, 'heavy', [])], e); return Math.round(dmgOf(e)); },
  // 給隊友：旁邊站一個隊友（自己的 S 只有一個人，另開兩人的場地）
  rally(S0, tr) { const S = arena(['blade', 'blade']), q = S.W.players[1]; q.x = 640; q.y = 560; foe(S.G, 680, 500); swing(S, card(S.G, 'slash', tr), 0.4); return q.chain; },
  prime(S, tr) { foe(S.G, 680, 500); swing(S, card(S.G, 'slash', tr), 0.4); return S.p.prime; },
  plate(S, tr) { foe(S.G, 680, 500); swing(S, card(S.G, 'slash', tr), 0.4); return Math.round(S.p.armor); },
  slam(S, tr) { const e = foe(S.G, 680, 500); S.p.armor = 20; swing(S, card(S.G, 'slash', tr), 0.4); return [Math.round(dmgOf(e)), Math.round(S.p.armor)]; },
  vuln(S, tr) { const e = foe(S.G, 680, 500); swing(S, card(S.G, 'slash', tr), 0.3); return +e.vuln.toFixed(1); },
  boomerang(S, tr) { const e = foe(S.G, 840, 500); swing(S, card(S.G, 'slash', tr), 1); return Math.round(dmgOf(e)); },
  fan3(S, tr) { const e = foe(S.G, 600 + Math.cos(0.35) * 250, 500 + Math.sin(0.35) * 250); swing(S, card(S.G, 'slash', tr), 0.6); return Math.round(dmgOf(e)); },
  // 代價：硬直（按著往右走，砍完站著 → 走得比較少）、空門（砍完被打多扣）、清空（存的連擊丟掉）
  stiff(S, tr) { return Math.round(swing(S, card(S.G, 'heavy', tr), 0.8, { mx: 1 }).dx); },
  expose(S, tr) { const { G, p } = S; swing(S, card(G, 'slash', tr), 0.4); p.inv = 0; p.dInv = 0; p.armor = 0; const h = p.hp; G.vm('hurtPlayer')(p, 10, null); return Math.round(h - p.hp); },
  purge(S, tr) { const e = foe(S.G, 680, 500); S.p.chain = 2; swing(S, card(S.G, 'heavy', tr), 0.5); return [Math.round(dmgOf(e)), S.p.chain]; },
  // 位置：一輪的第一張出手變快
  lead(S, tr) { const { G, p, Run } = S; Run.decks[1] = [card(G, 'slash', tr), card(G, 'slash', [])]; p.pile = []; const L = G.vm('peekCards')(p, 2); return +G.moveDef(p, L[0].key).hitAt.toFixed(3); },
  // 斬彈：前面一顆不動的子彈，砍完還在不在
  deflect(S, tr) { S.W.eb.push({ x: 660, y: 500, vx: 0, vy: 0, r: 7, dmg: 10, life: 4, from: -1 }); swing(S, card(S.G, 'slash', tr), 0.2); return S.W.eb.length; },
  // 拉近：怪往自己這邊移（沒有就被斬的擊退推開）
  // 蓄右鍵：打中存幾層
  load(S, tr) { foe(S.G, 680, 500); swing(S, card(S.G, 'slash', tr), 0.4); return S.p.load; },
  // 追身：只衝刺不按左鍵，衝過去的地方有怪 → 有追身才砍得到
  chase(S, tr) {
    const { G, Run, p } = S, e = foe(G, 820, 500);
    Run.decks[1] = [card(G, 'slash', tr)]; p.pile = []; p.act = null; p.dashCd = 0;
    for (let i = 0; i < 40; i++) { G.stepPlayer(p, { mx: i < 10 ? 1 : 0, my: 0, dash: i === 0, aim: 0, ax: p.x + 200, ay: p.y }, DT); G.worldUpdate(DT); }
    return Math.round(dmgOf(e));
  },
  // 搭箭：不射出去、弓上多一支；齊射：搭著三支，偏一邊的怪也被射到、搭的箭用掉
  nock(S, tr) { const e = foe(S.G, 700, 500); swing(S, card(S.G, 'shot', tr), 0.4); return [Math.round(dmgOf(e)), S.p.nock]; },
  volley(S, tr) { const e = foe(S.G, 600 + Math.cos(0.2) * 250, 500 + Math.sin(0.2) * 250); S.p.nock = 3; swing(S, card(S.G, 'shot', tr), 0.4); return [Math.round(dmgOf(e)), S.p.nock]; },
  // 聖域：砸完站在原地被打，扣得比較少
  sanctum(S, tr) { const { G, p } = S; foe(G, 680, 500); swing(S, card(G, 'slash', tr), 0.4); p.inv = 0; p.dInv = 0; p.armor = 0; const h = p.hp; G.vm('hurtPlayer')(p, 10, null); return Math.round(h - p.hp); },
  // 放掉弱化：打中的那隻先上好弱化，看旁邊那隻（或光球、暈）
  // 後撤斬往後跳，0.5 秒後出這張：看第二張出手後人往前走了多少
  hitrun(S, tr) { const { G, Run, p } = S; Run.decks[p.slot] = [card(G, 'backcut'), card(G, 'slash', tr)]; p.pile = []; p.act = null; let x1 = 0; tick(S, 60, i => { if (i === 30) x1 = p.x; const on = i === 0 || i === 30; return { lmb: on, lmbP: on }; }); return Math.round(p.x - x1); },
  discharge(S, tr) { const a = foe(S.G, 680, 500), b = foe(S.G, 790, 500); a.shock = b.shock = 5; swing(S, card(S.G, 'slash', tr), 0.4); return [Math.round(dmgOf(b)), a.shock > 0 ? 1 : 0]; },
  spread(S, tr) { const a = foe(S.G, 680, 500), b = foe(S.G, 770, 500); a.poison = 10; swing(S, card(S.G, 'slash', tr), 0.18); return [a.poison, b.poison]; },
  shatter(S, tr) { const a = foe(S.G, 680, 500), b = foe(S.G, 750, 500); a.chill = 3; swing(S, card(S.G, 'slash', tr), 0.4); return [Math.round(dmgOf(b)), a.chill]; },
  pull(S, tr) { const e = foe(S.G, 680, 500); const x0 = e.x; swing(S, card(S.G, 'slash', tr), 0.18); for (let i = 0; i < 20; i++) S.G.worldUpdate(DT); return Math.sign(Math.round(e.x - x0)); },
};
// 出招方式（牌本身的）：同一張牌加上這種出招方式 vs 沒有
//   mk(G, 原本的牌, 出招方式) 做一張只差 mode 的測試牌
const mk = (G, id, mode) => { const nid = 't_' + id + '_' + (mode || 'none'); G.CARDS[nid] = Object.assign({}, G.CARDS[id], mode ? { mode } : {}); if (!mode) delete G.CARDS[nid].mode; return card(G, nid, []); };
// 第一下打中的傷害（按住 holdSec 秒再放開；dashAt：第幾幀按衝刺）
function firstHit(S, c, e, holdSec, dashAt = -1) {
  const { G, Run, p } = S;
  Run.decks[p.slot] = [c]; p.pile = []; p.force = null; p.act = null; p.later = [];
  for (let i = 0; i < 150; i++) {
    const down = i < holdSec * 60;
    G.stepPlayer(p, { mx: 0, my: 0, lmb: down, lmbP: i === 0, dash: i === dashAt, aim: 0, ax: p.x + 200, ay: p.y }, DT);
    G.worldUpdate(DT);
    if (dmgOf(e) > 0) return Math.round(dmgOf(e));
  }
  return 0;
}
const MODE_TESTS = {
  hold(S, m) { const e = foe(S.G, 680, 500); return firstHit(S, mk(S.G, 'slash', m), e, 1.2); },
  tri(S, m) { const e = foe(S.G, 680, 500); swing(S, mk(S.G, 'slash', m), 0.8); return Math.round(dmgOf(e)); },
  lunge(S, m) { return Math.round(swing(S, mk(S.G, 'slash', m), 0.5).dx); },
  // 架勢：一顆子彈從正面飛過來（玩家沒有無敵）→ 有：不扣血、怪吃到反擊；沒有：扣血
  stance(S, m) {
    const { G, W, p } = S, e = foe(G, 680, 500); p.inv = 0;
    Object.assign(S.Run, {}); S.Run.decks[1] = [mk(G, 'slash', m)]; p.pile = []; p.act = null;
    G.stepPlayer(p, { mx: 0, my: 0, lmb: true, lmbP: true, aim: 0, ax: 800, ay: 500 }, DT);
    p.inv = 0; W.eb.push({ x: p.x + 50, y: p.y, vx: -600, vy: 0, r: 7, dmg: 10, life: 4, from: -1 });
    const h = p.hp;
    for (let i = 0; i < 50; i++) { G.stepPlayer(p, { mx: 0, my: 0, lmb: false, lmbP: false, aim: 0, ax: 800, ay: 500 }, DT); G.worldUpdate(DT); }
    return [Math.round(h - p.hp), Math.round(dmgOf(e))];
  },
  // 埋設：丟出去 0.5 秒時炸了沒
  mine(S, m) { const e = foe(S.G, 800, 500); swing(S, mk(S.G, 'vial', m), 0.5, { ax: 800, ay: 500 }); const a = Math.round(dmgOf(e)); for (let i = 0; i < 60; i++) S.G.worldUpdate(DT); return [a, Math.round(dmgOf(e)) > 0]; },
};
{
  const G = loadGame();
  for (const t of Object.keys(G.TRAITS)) {
    if (!TESTS[t]) { ok(`特性「${G.TRAITS[t].name}」有檢查`, false, '在 tests/cards.js 的 TESTS 加一個'); continue; }
    const without = TESTS[t](arena(), []), withIt = TESTS[t](arena(), [t]);
    ok(`特性「${G.TRAITS[t].name}」有／沒有不一樣`, JSON.stringify(without) !== JSON.stringify(withIt), `沒有 ${without}　有 ${withIt}`);
  }
}
{
  const G = loadGame(), MODES = G.vm('MODES');
  for (const m of Object.keys(MODES)) {
    if (!MODE_TESTS[m]) { ok(`出招方式「${MODES[m].name}」有檢查`, false, '在 tests/cards.js 的 MODE_TESTS 加一個'); continue; }
    const without = MODE_TESTS[m](arena(), null), withIt = MODE_TESTS[m](arena(), m);
    ok(`出招方式「${MODES[m].name}」有／沒有不一樣`, JSON.stringify(without) !== JSON.stringify(withIt), `沒有 ${without}　有 ${withIt}`);
  }
  // 蓄力：按一下（沒蓄）跟原本一樣；蓄滿比較痛；不是蓄力的牌送 ~ 代號不算
  const S = arena(), e = foe(S.G, 680, 500), tap = firstHit(S, mk(S.G, 'slash', 'hold'), e, 0.02);
  ok('蓄力：按一下就放開＝沒蓄', tap === S.G.CARDS.slash.dmg, `傷害 ${tap}`);
  // 蓄力中衝刺：蓄力不中斷，放開照樣是蓄滿的那一刀
  //   看出手的招式代號：~4＝蓄滿（不看傷害：衝刺會換位置，打不打得到怪不一定）
  const charged = (mode, dashAt) => { const S = arena(), keys = []; S.W.onLocalFx = ev => { if (ev.k === 'act') keys.push(ev.key); }; firstHit(S, mk(S.G, 'slash', mode), foe(S.G, 2000, 2000), 1.2, dashAt); return keys[0] || ''; };
  const hd = charged('hold', 20), nd = charged(null, 3);
  ok('蓄力中衝刺不會中斷蓄力（放開出的是蓄滿那一刀）；不是蓄力的揮砍照樣被衝刺取消', /~4/.test(hd) && charged('hold', -1) === hd && !/~/.test(nd), `蓄力＋衝刺：${hd}　一般＋衝刺：${nd}`);
  // 守墓騎士的盾（被動）平常擋正面子彈；擺架勢時要讓架勢先接到，才會反擊
  const S3 = arena(['guard']), e3 = foe(S3.G, 680, 500), r3 = MODE_TESTS.stance(S3, 'stance');
  ok('守墓騎士擺架勢：正面的子彈也會觸發反擊', r3[0] === 0 && r3[1] > 0, `扣血 ${r3[0]}，怪被打 ${r3[1]}`);
}

// ---------- 2a. 角色牌池裡的牌，特性都要用得上（例：沒有連擊的角色不能有「清空」） ----------
{
  const G = loadGame(), bad = [];
  for (const [ch, C] of Object.entries(G.CHARS)) for (const id of C.pool) for (const t of G.CARDS[id].tr) if (G.TRAITS[t].needs && !G.TRAITS[t].needs(C)) bad.push(`${C.name}「${G.CARDS[id].name}」的${G.TRAITS[t].name}`);
  ok('角色牌池的牌沒有用不上的特性', !bad.length, bad.join('、'));
  // 一個角色只出一種弱化：牌池的牌（含特性、聖域）＋右鍵
  const ST = { vuln: '易傷', weak: '虛弱', poison: '中毒', chill: '冰冷', shock: '帶電' }, many = [];
  for (const C of Object.values(G.CHARS)) {
    const defs = C.pool.map(id => G.cardDef(G.makeCard(id))).concat([C.rmb]), got = new Set();
    for (const d of defs) { for (const k in ST) if (d[k]) got.add(ST[k]); if (G.hasFx(d, 'sanctum')) got.add(ST.weak); }   // 聖域：怪走進來變虛弱（sim.js 的 CARD_FX.sanctum）
    if (got.size > 1) many.push(`${C.name}：${[...got].join('、')}`);
  }
  ok('一個角色只出一種弱化', !many.length, many.join('；'));
}

// ---------- 2b. 連擊----------
{
  const K = loadGame().CFG.CARD;
  // 打中 +1 層、B 用掉、B 多打「層數 × chainDmg」
  { const S = arena(), e = foe(S.G, 680, 500), d = combo(S, [card(S.G, 'slash'), card(S.G, 'slash'), card(S.G, 'heavy')], e);
    ok('連擊：斬、斬 各存一層，重斬一次打出去（每層 +' + K.chainDmg + '）、用完歸零', d[2] === S.G.CARDS.heavy.dmg + 2 * K.chainDmg && S.p.chain === 0, `每一下 ${d.join(',')}、剩 ${S.p.chain} 層`); }
  // 有連擊的牌自己不吃連擊
  { const S = arena(), e = foe(S.G, 680, 500), d = combo(S, [card(S.G, 'slash'), card(S.G, 'slash')], e);
    ok('連擊：存的那張自己不吃（斬、斬 都是原本的傷害）', d[0] === d[1] && S.p.chain === 2, d.join(',')); }
  // 打空歸零
  { const S = arena(), e = foe(S.G, 680, 500); combo(S, [card(S.G, 'slash')], e); e.x = 1400; e.away = 1; combo(S, [card(S.G, 'slash')], e);
    ok('連擊：打空就歸零', S.p.chain === 0); }
  // 沒有連擊的牌打空也用掉
  { const S = arena(), e = foe(S.G, 1400, 500, 'mite', { away: 1 }); S.p.chain = 3; combo(S, [card(S.G, 'heavy')], e);
    ok('連擊：沒有連擊的牌出手就用掉（打空就浪費）', S.p.chain === 0); }
  // 上限
  { const S = arena(), e = foe(S.G, 680, 500); combo(S, Array.from({ length: K.chainMax + 2 }, () => card(S.G, 'slash')), e);
    ok(`連擊：最多 ${K.chainMax} 層`, S.p.chain === K.chainMax, S.p.chain); }
  // 換房間歸零
  { const S = arena(); S.p.chain = 3; S.G.enterRoom(S.p, S.Run.rooms.find(r => r.kind === 'rest').id, null);
    ok('連擊：換房間歸零', S.p.chain === 0); }
  // 丟的牌（毒瓶）也能用掉：落地時每個打到的都加
  { const S = arena(['alch']), e = foe(S.G, 800, 500); S.p.chain = 3; S.G.CARDS.vial.poison = 0;   // 只看落地那一下（毒跳的傷害不算）
    const d = combo(S, [card(S.G, 'vial')], e); for (let i = 0; i < 60; i++) S.G.worldUpdate(DT);
    ok('連擊：毒瓶也能用掉（落地多打）', Math.round(dmgOf(e)) === S.G.CARDS.vial.dmg + 3 * K.chainDmg && S.p.chain === 0, Math.round(dmgOf(e))); }
  // 歸位（回到第一張）連擊還在
  { const S = arena(), e = foe(S.G, 680, 500);
    combo(S, [card(S.G, 'slash'), card(S.G, 'slash'), card(S.G, 'heavy')], e, 2);
    S.G.vm('resetPile')(S.p);
    combo(S, S.Run.decks[1], e, 2);
    ok('連擊：回到第一張、連擊留著，可以一直存', S.p.chain === 4, S.p.chain); }
}

// ---------- 丟出去的牌：沒在打架也丟得出去；碰到牆就停（不能丟穿牆、隔著關著的門丟到門後的怪） ----------
{ const S = arena(['alch']), e = foe(S.G, 700, 500), p = S.p, A = S.G.vm('A');
  const throwAt = (x, y) => { S.Run.decks[1] = [S.G.makeCard('vial')]; p.pile = []; p.lcd = 0; S.W.lobs = [];
    const aim = { mx: 0, my: 0, aim: 0, ax: x, ay: y };
    S.G.stepPlayer(p, Object.assign({ lmb: true, lmbP: true }, aim), DT); for (let i = 0; i < 6; i++) S.G.stepPlayer(p, aim, DT);
    return S.W.lobs[0]; };
  // 站在隔壁門外的走道上，瞄準打架那間門後的怪
  const fr = S.G.fightRoom(), d = S.G.openDoors(fr)[0], nb = S.Run.rooms[fr.doors[d]], dp = S.G.doorPos(fr, d), [dx, dy] = S.G.vm('DIRS')[d];
  Object.assign(nb, { step: S.G.vm('flowOf')(nb).length, cleared: 1 });   // 隔壁沒打完的話走道不能站
  S.G.enterRoom(p, nb.id, null); // 走道會彎，門外正前方可能是石頭（人會被推進門裡）：站門外最近的空地
  const out = []; for (let k = 20; k <= 100; k += 10) for (let s = -160; s <= 160; s += 10) out.push({ x: dp.x + dx * k + dy * s, y: dp.y + dy * k + dx * s, far: Math.abs(k - 60) + Math.abs(s) });
  const at = out.filter(q => !S.G.vm('tileHit')(q.x, q.y, p.r)).sort((q, w) => q.far - w.far)[0]; p.x = at.x; p.y = at.y;
  Object.assign(e, { x: dp.x - dx * 120, y: dp.y - dy * 120 });
  const o1 = throwAt(e.x, e.y), past = o1 && ((o1.x1 - dp.x) * dx + (o1.y1 - dp.y) * dy);   // 落點在門的哪一邊（正的＝門外）
  for (let i = 0; i < 90; i++) S.G.worldUpdate(DT);
  ok('門外往打架那間丟：飛到門口就停、打不到門後的怪', !!o1 && past > 0 && dmgOf(e) === 0, `落點在門外 ${Math.round(past)}、打到 ${dmgOf(e)}`);
  // 平靜的房間：對著沒有門的牆丟，停在牆邊
  const rest = S.Run.rooms.find(r => r.kind === 'rest'), O = S.G.vm('roomOrg')(rest), wall = ['e', 'w', 's', 'n'].find(x => !S.G.openDoors(rest).includes(x));
  S.G.enterRoom(p, rest.id, null);
  const [wx, wy] = S.G.vm('DIRS')[wall], c = S.G.vm('roomMid')(rest), edge = { x: c.x + wx * A.w / 2, y: c.y + wy * A.h / 2 };
  p.x = edge.x - wx * 150 + wy * 200; p.y = edge.y - wy * 150 + wx * 200;   // 離牆 150、避開牆中間的門
  const o2 = throwAt(p.x + wx * 300, p.y + wy * 300), over = o2 && ((o2.x1 - edge.x) * wx + (o2.y1 - edge.y) * wy);
  const fl = S.G.vm('floorAt'), atWall = o2 && fl(o2.x1, o2.y1) && !fl(o2.x1 + wx * 12, o2.y1 + wy * 12);   // 牆＝房型的石頭（不一定在格子邊上）
  ok('對著牆丟：停在牆邊，不會飛出去', !!o2 && over <= 0 && atWall, `離格子邊 ${o2 && Math.round(over)}、停在石頭前 ${!!atWall}`);
}

// ---------- 2c. 牌只能「餵」右鍵：蓄爆讓祕術師的右鍵引爆更痛、用完歸零 ----------
{
  const pop = prime => { const S = arena(['alch']), e = foe(S.G, 650, 500); e.poison = 10; S.p.prime = prime; S.G.applyAct(S.p, { k: 'detonate' }); return [Math.round(dmgOf(e)), S.p.prime]; };
  const a = pop(0), b = pop(3);
  ok('蓄爆 3 層：祕術師右鍵引爆每層毒多打 3、用完歸零', b[0] === a[0] + 10 * 3 * loadGame().CFG.CARD.primePer * loadGame().CHARS.alch.rmb.fullMul && b[1] === 0, `沒有 ${a[0]}　3 層 ${b[0]}`);
}

// ---------- 2d. 盜墓遊俠、驅魔神官（學 Cubeborn 的職業：右鍵＋被動跟著角色走） ----------
{
  // 突進斬：打中的話再按一次衝回出發的地方；沒打中不能再按
  const back = hit => { const S = arena(['blade']), { G, p } = S; if (hit) foe(G, 720, 500); const x0 = p.x; tick(S, 30, i => ({ rmb: i === 0 })); const far = p.x - x0; tick(S, 30, i => ({ rmb: i === 0 })); return [Math.round(far), Math.round(p.x - x0)]; };
  const bh = back(true), bm = back(false);
  ok('突進斬：打中後再按一次衝回出發的地方；沒打中不能', bh[0] > 200 && Math.abs(bh[1]) < 20 && bm[1] === bm[0], `打中 ${bh}　沒打中 ${bm}`);
  // 衝撞：把怪往前推，撞到牆才多受傷；王推不動，撞上去直接受撞牆傷害
  const ram = (x, ups = []) => { const S = arena(['guard']), { G, p } = S; S.Run.ups[1] = ups; p.x = x; const e = foe(G, x + 40, 500); tick(S, 60, i => ({ rmb: i === 0 })); return { dmg: Math.round(dmgOf(e)), moved: Math.round(e.x - x - 40) }; };
  const R0 = loadGame().CHARS.guard.rmb, wall = ram(1250), open = ram(300);
  ok('衝撞：怪被往前推；推去撞牆多受撞牆傷害，空地上不會', open.moved > 100 && open.dmg === R0.dmg && wall.dmg === R0.dmg + R0.wallDmg, `牆邊 ${JSON.stringify(wall)}　空地 ${JSON.stringify(open)}`);
  const bossRam = (() => { const S = arena(['guard']), { G, W, p } = S; G.vm('spawnBoss')('mother'); const b = W.boss; Object.assign(b, { x: 760, y: 500, hp: 5000, maxhp: 5000, cd: 99 }); p.x = 760 - b.r - 60; const x0 = b.x; tick(S, 40, i => ({ rmb: i === 0 })); return [Math.round(dmgOf(b)), Math.round(b.x - x0), Math.round(p.x)]; })();
  ok('衝撞：王推不動，撞上去直接受撞牆傷害、自己停下', bossRam[0] === R0.dmg + R0.wallDmg && bossRam[1] === 0 && bossRam[2] < 760, JSON.stringify(bossRam));
  // 翻滾：滾的時候不會受傷；滾完的下一箭把怪推開（沒滾就不會）
  const roll = rolled => { const S = arena(['gunner']), { G, p, Run } = S; Run.decks[1] = [G.makeCard('shot')]; p.pile = []; p.inv = 0; const e = foe(G, 720, 500);
    let inv = 0; if (rolled) tick(S, 14, i => { if (i === 2) inv = p.dInv; return { rmb: i === 0 }; });
    const x0 = e.x; tick(S, 40, i => ({ lmb: i === 0, lmbP: i === 0 })); return { inv: inv > 0, pushed: Math.round(e.x - x0) }; };
  const ro = roll(true), rn = roll(false);
  ok('翻滾：滾的時候不會受傷；滾完的下一箭把怪推開，沒滾的不會', ro.inv && ro.pushed > 20 && rn.pushed === 0, `滾 ${JSON.stringify(ro)}　沒滾 ${JSON.stringify(rn)}`);
  // 被動：出招時走路不減速（竊影者會變慢）
  const walk = ch => { const S = arena([ch]), { G, p } = S; S.Run.decks[1] = [G.makeCard(G.CHARS[ch].basic)]; p.pile = []; const x0 = p.x; for (let i = 0; i < 12; i++) { G.stepPlayer(p, { mx: 0, my: 1, lmb: true, lmbP: i === 0, aim: 0, ax: p.x + 200, ay: p.y }, DT); G.worldUpdate(DT); } return [(p.y - 500) / (12 * DT) / G.CHARS[ch].speed, p.x - x0]; };
  const wg = walk('gunner'), wb = walk('blade');
  ok('盜墓遊俠被動：出招時走路是全速；竊影者出招會變慢', Math.abs(wg[0] - 1) < 0.02 && wb[0] < 0.9, `盜墓遊俠 ${wg[0].toFixed(2)}　竊影者 ${wb[0].toFixed(2)}`);
  // 祈禱：身邊的光球全部吸過來，總共回 顆數×per 血、圈裡的人平分、吸走的光球消失、站著不能動；附近沒有光球放不出來（也不進冷卻）；太遠的不吸
  const fix = (near, far) => { const S = arena(['medic', 'blade']), { G, W, p } = S, q = W.players[1]; q.x = 650; p.hp = q.hp = 20; p.cd = 0;
    // 光球放在人撿不到的地方，只靠祈禱拿
    for (let i = 0; i < near; i++) W.orbs.push({ id: 900 + i, slot: p.slot, rm: p.room, x: p.x - 120, y: p.y + 100, t: 0 });
    for (let i = 0; i < far; i++) W.orbs.push({ id: 950 + i, slot: p.slot, rm: p.room, x: p.x - 500, y: p.y, t: 0 });
    G.stepPlayer(p, { mx: 0, my: 0, rmb: true, aim: 0, ax: 900, ay: 500 }, DT); G.worldUpdate(DT);
    const x0 = p.x; for (let i = 0; i < 10; i++) { G.stepPlayer(p, { mx: 1, my: 0, aim: 0, ax: 900, ay: 500 }, DT); G.worldUpdate(DT); }
    return { me: Math.round(p.hp), mate: Math.round(q.hp), orbs: W.orbs.length, cd: p.cd, moved: Math.round(p.x - x0) }; };
  const f0 = fix(0, 2), f3 = fix(3, 2), per = loadGame().CHARS.medic.rmb.per;
  ok('祈禱：身邊 3 顆光球 → 自己和隊友平分 3×每顆（四捨五入）、吸走的不見（遠的 2 顆留著）、站著不動', f3.me === 20 + Math.round(3 * per / 2) && f3.mate === f3.me && f3.orbs === 2 && f3.moved === 0, JSON.stringify(f3));
  // 平分：照圈裡活著的人數，四捨五入、最少 1；圈外、倒地的不算也不回；光盾的護甲每人照拿
  const share = (n, orbs, o = {}) => { const S = arena(['medic', 'blade', 'guard', 'great'].slice(0, n)), { G, W, p } = S; if (o.halo) S.Run.ups[1] = ['halo']; W.players.forEach((q, i) => Object.assign(q, { x: p.x + i * 30, y: p.y, hp: 20, armor: 0 })); if (o.out) W.players[n - 1].x = p.x + 400; if (o.down) Object.assign(W.players[n - 1], { down: true, hp: 0 });
    for (let i = 0; i < orbs; i++) W.orbs.push({ id: 900 + i, slot: 1, rm: p.room, x: p.x - 120, y: p.y + 100, t: 0 }); G.applyAct(p, { k: 'repair' }); return W.players.map(q => Math.round(q.hp) - (q.down ? 0 : 20) + (o.halo ? ':' + q.armor : '')).join(); };
  const T = [share(1, 6), share(2, 6), share(4, 6), share(4, 1), share(2, 6, { out: 1 }), share(2, 6, { down: 1 }), share(4, 6, { halo: 1 })], ha = Math.min(60, 6 * loadGame().vm('UPS_K').haloArmor);
  ok('祈禱平分：組隊 6 顆共 6 血，2 人各 3、4 人各 2（1.5 進位）；一個人玩每顆 3；4 人 1 顆每人最少 1；圈外和倒地的不算；光盾每人都拿整份', T.join(' ') === `18 3,3 2,2,2,2 1,1,1,1 6,0 6,0 ${Array(4).fill('2:' + ha).join()}`, T.join(' '));
  const say = n => { const S = arena(['medic', 'blade'].slice(0, n)), t = S.G.CHARS.medic.rmbText(S.G.vm('rmbDef')(S.p)); return t.split('；')[1]; }; ok('祈禱的字照當下隊伍寫', say(1) === '每顆回 3 血' && say(2) === '每顆回 1 血，260 內的人平分', say(1) + '／' + say(2));
  ok('祈禱：附近沒有光球放不出來（不回血、不進冷卻、照常走）', f0.me === 20 && f0.cd === 0 && f0.moved > 0 && f0.orbs === 2, JSON.stringify(f0));
  ok('祈禱：房主照地上真的有的光球算（地上沒有，隊友亂送也不回血）', (() => { const S = arena(['medic']), { G, p } = S; p.hp = 10; G.applyAct(p, { k: 'repair', n: 99 }); return Math.round(p.hp) === 10; })());
  // 撿光球：受傷的人走過去回 orbHeal 血；滿血的人撿不起來（留給隊友）；放久了消失
  const pick = (hp, wait = 0.1) => { const S = arena(['blade']), { G, W, p } = S; p.hp = hp || p.maxhp; W.orbs.push({ id: 990, slot: p.slot, rm: p.room, x: p.x + 10, y: p.y, t: 0 }); for (let i = 0; i < wait * 60; i++) G.worldUpdate(DT); return { hp: Math.round(p.hp), max: p.maxhp, left: W.orbs.length }; };
  const K = loadGame().CFG.CARD, hurtP = pick(50), fullP = pick(0), old = (() => { const S = arena(['blade']), { G, W, p } = S; W.orbs.push({ id: 991, slot: 1, rm: p.room, x: p.x + 400, y: p.y, t: 0 }); for (let i = 0; i < (K.orbLife + 0.5) * 60; i++) G.worldUpdate(DT); return W.orbs.length; })();
  ok('光球：受傷的人走過去撿回血；滿血撿不起來；放久了消失', hurtP.hp === 50 + K.orbHeal && hurtP.left === 0 && fullP.hp === fullP.max && fullP.left === 1 && old === 0, `受傷 ${JSON.stringify(hurtP)}　滿血 ${JSON.stringify(fullP)}　放久剩 ${old}`);
  // 被動（照搬 Cubeborn 的三個職業）：同一件事換角色做，有被動的跟沒有的比
  const hurt = ch => { const S = arena([ch]), { G, p } = S; p.inv = 0; p.dInv = 0; p.armor = 0; const h0 = p.hp; G.vm('hurtPlayer')(p, 20, null); return Math.round((h0 - p.hp) * 10) / 10; };
  ok('守墓騎士血最多、受到的傷害照算（不減傷）', hurt('guard') === 20 && hurt('blade') === 20 && Object.values(loadGame().CHARS).every(c => c.hp <= loadGame().CHARS.guard.hp), `守墓騎士 ${hurt('guard')}　竊影者 ${hurt('blade')}`);
  const cool = ch => { const S = arena([ch]), { G, p } = S; p.cd = 0; G.stepPlayer(p, { mx: 0, my: 0, rmb: true, aim: 0, ax: 900, ay: 500 }, DT); return +(p.cd / G.CHARS[ch].rmb.cd).toFixed(2); };
  ok('祕術師被動：右鍵冷卻 −10%（守墓騎士照算）', cool('alch') === 0.9 && cool('guard') === 1, `祕術師 ×${cool('alch')}　守墓騎士 ×${cool('guard')}`);
  // 竊影者：衝刺完馬上出招，揮完的時間比較短（守墓騎士也衝刺再出招，照平常）
  const rushT = ch => { const S = arena([ch]), { G, p } = S; S.Run.decks[1] = [G.makeCard(G.CHARS[ch].basic)]; p.pile = [];
    for (let i = 0; i < 12; i++) G.stepPlayer(p, { mx: 1, my: 0, dash: i === 0, aim: 0, ax: p.x + 200, ay: p.y }, DT);
    let n = 0; G.stepPlayer(p, { mx: 0, my: 0, lmb: true, lmbP: true, aim: 0, ax: p.x + 200, ay: p.y }, DT);
    while (p.act && n < 200) { G.stepPlayer(p, { mx: 0, my: 0, aim: 0, ax: p.x + 200, ay: p.y }, DT); n++; }
    return +(n / 60 / G.cardDef(G.makeCard(G.CHARS[ch].basic)).dur).toFixed(2); };
  ok('竊影者被動：衝刺完出招快 30%（守墓騎士照平常）', rushT('blade') < 0.85 && rushT('guard') > 0.95, `竊影者 ×${rushT('blade')}　守墓騎士 ×${rushT('guard')}`);
  // 被動：驅魔神官在旁邊救人比較快、救起來血比較多
  const rev = ch => { const S = arena(['blade', ch]), { G, W } = S, [a, b] = W.players; a.hp = 0; a.down = true; a.rev = 0; b.x = a.x + 20; let t = 0; while (a.down && t < 10) { G.worldUpdate(DT); t += DT; } return [+t.toFixed(2), Math.round(a.hp / a.maxhp * 100)]; };
  const rm = rev('medic'), rg = rev('guard');
  ok('驅魔神官被動：救人快 25%、救起來 50% 血（守墓騎士救照平常）', Math.abs(rg[0] / rm[0] - 1.25) < 0.03 && rm[1] === 50 && rg[1] === Math.round(loadGame().CFG.REVIVE.hp * 100), `驅魔神官 ${rm[0]} 秒 ${rm[1]}%　守墓騎士 ${rg[0]} 秒 ${rg[1]}%`);
}

// ---------- 3. 形狀：直線打得到一排、一圈打得到背後；丟的毒瓶在房主飛、落地上毒 ----------
{
  const S = arena(), es = [700, 740, 780].map(x => foe(S.G, x, 500));
  swing(S, card(S.G, 'thrust'), 0.4);
  ok('突刺（直線）一次打中一排', es.every(e => dmgOf(e) > 0), es.map(e => Math.round(dmgOf(e))).join(','));
  const S2 = arena(), back = foe(S2.G, 530, 500);
  swing(S2, card(S2.G, 'whirl', []), 0.3);
  ok('迴旋（一圈）打得到背後', dmgOf(back) > 0);
  const S5 = arena(['medic']), far = foe(S5.G, 696, 500), near = foe(S5.G, 608, 500);
  swing(S5, card(S5.G, 'smite'), 0.4);
  ok('聖錘（前方圓圈）打前面那一圈、不打貼身的', dmgOf(far) > 0 && dmgOf(near) === 0, `前面 ${Math.round(dmgOf(far))}　貼身 ${Math.round(dmgOf(near))}`);
  // 蓄右鍵：存 3 層的突進斬衝得比較遠（招式代號 rmb#3 房主也查得到）
  const dashLen = load => { const S = arena(['blade']), p = S.p; p.load = load; p.cd = 0; const x0 = p.x; for (let i = 0; i < 30; i++) { S.G.stepPlayer(p, { mx: 0, my: 0, rmb: i === 0, aim: 0, ax: p.x + 200, ay: p.y }, DT); S.G.worldUpdate(DT); } return Math.round(p.x - x0); };
  const d0 = dashLen(0), d3 = dashLen(3);
  ok('蓄右鍵：存 3 層的突進斬衝得比較遠', d3 > d0 * 1.5, `${d0} → ${d3}`);
  const S6 = arena(['blade']);
  ok('蓄右鍵：招式代號 rmb#3 房主查得到、超過上限查不到', S6.G.moveDef(S6.p, 'rmb#3').dist > S6.G.moveDef(S6.p, 'rmb').dist && !S6.G.moveDef(S6.p, 'rmb#9'));
  const S3 = arena(['alch']), e3 = foe(S3.G, 800, 500);
  swing(S3, card(S3.G, 'vial'), 0.8, { ax: 800, ay: 500 });
  ok('毒瓶丟到準星、落地上毒', e3.poison > 0 || dmgOf(e3) > 0, `中毒 ${e3.poison}`);
  const S4 = arena(['alch']), e4 = foe(S4.G, 800, 500);
  swing(S4, card(S4.G, 'vial', ['twice']), 1.2, { ax: 800, ay: 500 });
  ok('毒瓶＋多打一次：丟兩瓶', S4.W.stats[1].status.poison > S3.W.stats[1].status.poison, `毒 ${S3.W.stats[1].status.poison} → ${S4.W.stats[1].status.poison}`);
}

// ---------- 5. 每個遺物：有／沒有 ----------
const drawIds = (G, S, ids, n) => { const { p, Run } = S; Run.decks[1] = ids.map(id => G.makeCard(id)); p.pile = []; return Array.from({ length: n }, () => G.vm('drawCard')(p).card.id).join(','); };
// 牌組裡第一張箭、滾完射出去的招式代號（& 結尾）
const rolledKey = (G, S) => 'c' + S.Run.decks[1].find(c => G.CARDS[c.id].shot).u + '&';
// 照這排牌按住左鍵打 n 步，回傳打出去的招（c＝招式、f…＝收尾）；怪不會動、不會死。inp(第幾步, 出了幾張) 改按鍵
const playLog = (G, S, s, n, inp, raw) => {
  const { W, Run, p } = S, log = [], A = G.vm('applyAct'); Run.rows[1].left = s.split(' ').map(id => G.makeCard(id)); if (Run.rows[1].max) G.RELICS.light.got(1); G.vm('syncDeck')(1); Object.assign(p, { x: 600, y: 500 });
  const e = foe(G, 650, 500); W.report = (q, m) => { if (m.k === 'play') log.push(raw ? { i: S.i, key: m.key, d: () => m.dmg } : m.key[0] === 'c' ? 'c' : m.key.replace(/^f\d+@\d+/, 'f')); const b = dmgOf(e); A(q, m); if (raw && m.k === 'hit') log.push({ i: S.i, hit: m.key, v: dmgOf(e) - b }); };
  for (S.i = 0; S.i < n; S.i++) { Object.assign(e, { x: 650, y: 500, kx: 0, ky: 0, stun: 99 }); p.inv = 9; if (raw && !(p.dashT > 0) && !(p.act && p.act.lockAim)) Object.assign(p, { x: 600, y: 500 }); tickOne(S, Object.assign({ mx: 0, my: 0, lmb: true, lmbP: true, aim: G.angTo(p, e), ax: e.x, ay: e.y }, inp && inp(S.i, log.filter(k => k === 'c' || (k.key || '')[0] === 'c').length))); }
  return raw ? log : log.join(' ');
};
const tickOne = (S, inp) => { S.G.stepPlayer(S.p, inp, DT); S.G.worldUpdate(DT); };
// 隊友（1 號）先放紅收尾，我（2 號）馬上放黃收尾：回傳我這邊出了什麼
const mateLog = X => {
  const { G, W, Run } = X, me = W.players[1], ev = []; Run.rows[2].left = ['toss', 'whirl'].map(id => G.makeCard(id)); G.vm('syncDeck')(2); const e = foe(G, 650, 500); Object.assign(me, { x: 600, y: 500 }); W.players[0].x = 200;
  W.onLocalFx = q => { if (q.k === 'finduo' && q.s === 2) ev.push('帶' + q.c); }; const A = G.vm('applyAct'); W.report = (q, m) => { const b = dmgOf(e); A(q, m); if (m.k === 'hit' && q === me) ev.push(m.key.replace(/\d+@/, '@') + '=' + Math.round(dmgOf(e) - b)); };
  let told = 0; for (let i = 0; i < 150; i++) { Object.assign(e, { x: 650, y: 500, kx: 0, ky: 0, stun: 99 }); me.inv = 9; if (!told && me.cstat.cards === 2) { told = 1; G.vm('finMates')(W.players[0], 'R'); } const go = me.cstat.cards < 2; G.stepPlayer(me, { mx: 0, my: 0, lmb: go, lmbP: go, aim: 0, ax: 650, ay: 500 }, DT); G.worldUpdate(DT); }
  return ev.join(' ');
};
const RELIC_TESTS = {
  // 加數值的（relicStats）
  coffin(G, S) { G.vm('syncMaxHp')(S.p); return S.p.maxhp; },
  bonemail(G, S) { S.p.inv = 0; S.p.hp = 100; G.vm('hurtPlayer')(S.p, 30); return Math.round(S.p.hp); },
  boots(G, S) { const x0 = S.p.x; tick(S, 30, () => ({ mx: 1 })); return Math.round(S.p.x - x0); },
  gale(G, S) { tick(S, 2, i => ({ dash: i === 0, mx: 1 })); return +S.p.dashCd.toFixed(2); },
  sidestep(G, S) { const { p, Run } = S; Run.decks[1] = ['slash', 'heavy', 'thrust', 'whirl'].map(id => G.makeCard(id)); p.pile = []; G.vm('fillPile')(p, 4); const first = p.pile[0].u; G.stepPlayer(p, { mx: 1, my: 0, dash: true, aim: 0, ax: 800, ay: 500 }, DT); return p.pile[0].u === first ? '沒跳' : '跳過一張'; },
  finale(G, S) { const { p, Run } = S; Run.decks[1] = ['slash', 'heavy'].map(id => G.makeCard(id)); p.pile = []; const L = G.vm('peekCards')(p, 2); return L.map(x => x.key.endsWith('!') ? 'big' : '-').join(',') + ' 範圍 ' + G.moveDef(p, L[1].key).range; },
  // 被打中之後出兩張：第一張出手有無敵、第二張沒有（只管下一張）；走模擬層的被打（node 沒有畫面也要觸發）
  riposte(G, S) { const { p } = S; p.inv = 0; p.dInv = 0; G.vm('hurtPlayer')(p, 5, null); const inv = []; for (let k = 0; k < 2; k++) { p.dInv = 0; p.act = null; p.lcd = 0; G.vm('startCard')(p); inv.push(p.dInv > 0 ? 1 : 0); } return inv.join(','); },
  // 翻牌的順序：照牌組翻 n 張，回傳牌的代號
  twin(G, S) { return drawIds(G, S, ['slash', 'heavy'], 3); },
  // 打一段看出了哪些招（playLog）
  quick(G, S) { return playLog(G, S, 'slash zap upper storm', 90, (i, n) => ({ dash: n === 3 && !S.dashed && (S.dashed = 1), mx: 0, my: 1 })); },
  // 地窖的（細的在 cellar.js）
  egg(G, S) { S.p.room = G.W.room; for (let i = 0; i < 8; i++) G.vm('relicKill')({ x: 700, y: 500 }, 1); G.vm('updateGrubs')(DT); return `${G.W.grubs.length} 隻`; },
  fang(G, S) { const n = G.W.jobs.length; tick(S, 30, i => ({ dash: i === 0, mx: 1 })); return S.p.fangT != null ? '冒刺' : '沒有'; },
  crown(G, S) { S.p.hp = 50; const e = Object.assign(G.vm('spawnEnemy')('brood', 900, 500), { hp: 49, maxhp: 100 }); G.vm('crownStep')(); return Math.round(S.p.hp); },
  eye(G, S) { G.vm('addBoostOffer')(1); return G.Run.offers[1].pop().list.length; },
  bell(G, S) { S.p.inv = 0; S.p.hp = 3; G.vm('hurtPlayer')(S.p, 500); return `${S.p.down ? '倒' : '站'} ${S.p.hp}`; },
  cloth(G, S) { return playLog(G, S, 'zap slash', 80); },
  loop(G, S) { return playLog(G, S, 'zap upper toss storm', 260); },
  both(G, S) { return playLog(G, S, 'slash slash', 40, i => ({ rmb: i === 0, lmb: false, lmbP: false })); },
  bones(G, S) { return playLog(G, S, 'zap zap zap', 120); },
  joint() { const X = arena(['great', 'blade']); if (this.on) X.Run.relics[2].push('joint'); return mateLog(X); },
  seal(G, S) { return playLog(G, S, 'zap upper', 70); },
  thick(G, S) { return playLog(G, S, 'zap upper storm flurry toss whirl', 420); },
  light(G, S) { return playLog(G, S, 'slash slash slash slash', 150); },
  blind(G, S) { return G.moveDef(S.p, 'c' + S.Run.decks[1][0].u).cancel.toFixed(3); },
  cup(G, S) { S.p.hp = 50; G.vm('hitEnemy')(foe(G, 700, 500, 'mite', { hp: 1 }), 50, 1); G.worldUpdate(DT); return Math.round(S.p.hp); },
  stone(G, S) { S.p.inv = 0; S.p.hp = 100; G.vm('hurtPlayer')(S.p, 30); return Math.round(S.p.hp); },
  offer(G, S) { const e = foe(G, 700, 500); G.vm('hitEnemy')(e, 40, 1); return Math.round(dmgOf(e)); },
  candle(G, S) { return G.vm('hasRelic')(1, 'candle') ? G.vm('candleK')('R', 'B') : 1; },
  dice(G, S) { G.vm('addBoostOffer')(1); return G.Run.offers[1].pop().list.length; },
  recall(G, S) { const { p, Run } = S; Run.decks[1] = ['slash', 'heavy', 'thrust'].map(id => G.makeCard(id)); p.pile = []; G.vm('drawCard')(p); G.vm('startRmb')(p, 0, 0); return G.vm('peekCards')(p, 1)[0].card.id; },
};
{
  const G = loadGame();
  for (const id of G.RELIC_IDS) {
    if (!RELIC_TESTS[id]) { ok(`遺物「${G.RELICS[id].name}」有檢查`, false, '在 tests/cards.js 的 RELIC_TESTS 加一個'); continue; }
    RELIC_TESTS.on = false; const S0 = arena(), without = RELIC_TESTS[id](S0.G, S0);
    RELIC_TESTS.on = true; const S1 = arena(); S1.G.vm('gainRelic')(1, id); const withIt = RELIC_TESTS[id](S1.G, S1);
    ok(`遺物「${G.RELICS[id].name}」有／沒有不一樣`, JSON.stringify(without) !== JSON.stringify(withIt), `沒有 ${without}　有 ${withIt}`);
  }
}

// 有代價的第二批：好處、代價各一條；多人只影響拿的人（1 號拿、2 號沒拿）
{
  const K = loadGame().CFG.RELIC, duo = (id, ch = ['blade', 'blade'], pre) => { const S = arena(ch, pre); S.q = S.W.players[1]; if (id) S.G.vm('gainRelic')(1, id); return S; }, near = (a, b, t = 0.02) => Math.abs(a - b) <= t;
  { const S = duo('blind'), { G, p, q } = S, c = (x, id) => { S.Run.rows[x.slot].left = [G.makeCard(id)]; G.vm('syncDeck')(x.slot); return G.moveDef(x, 'c' + S.Run.decks[x.slot][0].u); }, a = c(p, 'flurry'), b = c(q, 'flurry'), T = ['dur', 'hitAt', 'cancel'];
    S.Run.rows[1].left = ['zap', 'upper'].map(G.makeCard); G.vm('syncDeck')(1); p.finS = { 1: { sum: 100 } }; q.finS = p.finS; S.Run.rows[2].left = S.Run.rows[1].left.slice(); G.vm('syncDeck')(2); const k = `f${S.Run.decks[1][1].u}@1`, f = G.moveDef(p, k), g = G.moveDef(q, k), r = G.moveDef(p, 'rmb'), s = G.moveDef(q, 'rmb');
    ok('蒙眼布：左鍵每招的時間 ÷1.25（多段的也是）、傷害不變，隊友照舊', T.every(x => near(a[x] * K.blind, b[x], 1e-6)) && a.dmg === b.dmg && a.parts.every((x, i) => near(x.at * K.blind, b.parts[i].at, 1e-6)) && a.parts.length > 0, `${a.cancel} ${b.cancel}`);
    ok('蒙眼布：收尾、右鍵的時間不變', f.cancel === g.cancel && f.dur === g.dur && r.cd === s.cd && r.dur === s.dur);
    const src = require('fs').readFileSync(__dirname + '/../js/render.js', 'utf8'); ok('蒙眼布（代價）：下一招的小圖和左下角都不畫', /function drawNextCards\(ctx, me\) \{\n  if \(hasRelic\(me\.slot, 'blind'\)\) return;/.test(src) && /nx = blind \? null/.test(src)); }
  { const S = duo('cup'), { G, p, q } = S, kill = (slot, more) => { const e = foe(G, 700, 500, 'mite', { hp: 1, maxhp: 40 }); Object.assign(e, more); if (slot) G.vm('hitEnemy')(e, 50, slot); G.worldUpdate(DT); }, hp = () => [p, q].map(x => Math.round(x.hp)).join();
    p.hp = q.hp = 50; kill(1); const a = hp(); kill(2); const b = hp(); const e = foe(G, 700, 500, 'mite', { hp: 2 }); G.vm('hitEnemy')(e, 0, 1, { poison: 9 }); for (let i = 0; i < 90 && !e.dead; i++) G.worldUpdate(DT); const c = hp();
    ok('嗜血杯：自己打死一隻回 2 血（毒死的也算），隊友打死的不算、隊友不回', a === '52,50' && b === '52,50' && c === '54,50', [a, b, c].join(' '));
    S.Run.potions[1] = S.Run.potions[2] = 1; for (const x of [p, q]) G.applyAct(x, { k: 'potion' }); S.Run.gold[1] = S.Run.gold[2] = 999; const buy = s => G.vm('canBuy')(s, { k: 'potion', cost: 1 });
    ok('嗜血杯（代價）：紅水瓶不能喝（瓶子留著）、商店買不了，隊友照喝照買', Math.round(p.hp) === 54 && q.hp > 60 && S.Run.potions[1] === 1 && S.Run.potions[2] === 0 && !buy(1) && buy(2), hp()); }
  { const S = duo('stone'), { G, p, q } = S, cd = x => { x.dashCd = 0; x.act = null; G.stepPlayer(x, { mx: 1, my: 0, dash: true, aim: 0, ax: 900, ay: 500 }, DT); return x.dashCd; };
    const hurt = x => { x.inv = x.dInv = 0; x.hp = 100; G.vm('hurtPlayer')(x, 30); return 100 - x.hp; }, a = hurt(p), b = hurt(q);
    ok('石衣：受傷 ×0.7，隊友照舊', near(a / b, K.stone.hurt), `${a} ${b}`); const c = cd(p), d = cd(q), D = G.CFG.PLAYER.dash.cd;
    ok('石衣（代價）：衝刺冷卻 3 → 5 秒，隊友照舊', near(c, 5, 0.05) && near(d, D, 0.05), `${c} ${d}`);
    G.vm('gainRelic')(1, 'gale'); G.vm('gainRelic')(1, 'bonemail'); ok('石衣跟疾風、骨甲相乘', near(G.vm('dashCdOf')(1), 5 / 1.25) && near(G.vm('hurtOf')(1), K.stone.hurt / 1.2)); }
  { const S = duo('offer'), { G, p, q } = S, hit = (slot, v, m) => { const e = foe(G, 700, 500); G.vm('hitEnemy')(e, v, slot, m); return dmgOf(e); }, tick = slot => { const e = foe(G, 700, 900); G.vm('hitEnemy')(e, 0, slot, { poison: 9 }); const h = e.hp; for (let i = 0; i < 70; i++) G.worldUpdate(DT); return h - e.hp; };
    ok('獻祭刀：打人、毒都 ×1.25，收尾照打出來的算（不乘兩次），隊友照舊', near(hit(1, 40) / hit(2, 40), K.offer.dmg) && near(tick(1) / tick(2), K.offer.dmg) && hit(1, 40, { fin: 'R' }) === 40);
    const h0 = q.maxhp; p.hp = p.maxhp; G.vm('syncMaxHp')(p); G.vm('syncMaxHp')(q); const full = [p.hp, p.maxhp].join(); p.hp = 20; G.vm('syncMaxHp')(p); ok('獻祭刀（代價）：血量上限 ×0.7，超過的血降到上限、沒超過的不動，隊友照舊', p.maxhp === Math.round(h0 * K.offer.hp) && full === `${p.maxhp},${p.maxhp}` && p.hp === 20 && q.maxhp === h0, `${full} ${h0}`); }
  // 雙色燭：三次收尾 紅 → 藍 → 藍，照有沒有帶比
  { const run = (rel, ch, seq, id2) => { const S = duo(rel ? 'candle' : null, [ch, ch]), { G, p } = S, out = []; seq.forEach((ids, i) => { S.Run.rows[1].left = ids.split(' ').map(G.makeCard); G.vm('syncDeck')(1); const key = `f${S.Run.decks[1][1].u}@${i + 1}`; (p.finS = p.finS || {})[i + 1] = { sum: 100, pois: 10, arm: 0 }; G.applyAct(p, { k: 'play', key }); const d = G.moveDef(p, key); out.push(d.fin === 'R' && ch === 'alch' ? d.poison : d.dmg); if (i === 1) { G.applyAct(p, { k: 'play', key }); p.finH2 = G.moveDef(p, key).dmg; } }); return { out, again: p.finH2, S }; };
    const C = loadGame().vm('CARD_COL'), G0 = loadGame(), two = (ch, c) => G0.CHARS[ch].pool.filter(id => C[id] === c).slice(0, 2).join(' '), q3 = ch => [two(ch, 'R'), two(ch, 'B'), two(ch, 'B')], a = run(1, 'blade', q3('blade')), b = run(0, 'blade', q3('blade')), R = a.out.map((v, i) => v / b.out[i]);
    ok('雙色燭：第一個照平常、跟上一次不同色 ×1.4（同一次的再算一遍不變）', near(R[0], 1) && near(R[1], K.candle.diff) && a.again === a.out[1], R.join()); ok('雙色燭（代價）：同色 ×0.6', near(R[2], K.candle.same), R.join());
    const c = run(1, 'alch', [two('alch', 'B'), two('alch', 'R')]), d = run(0, 'alch', [two('alch', 'B'), two('alch', 'R')]); ok('雙色燭：祕術師紅（只有毒）改乘毒', d.out[1] > 0 && near(c.out[1] / d.out[1], K.candle.diff, 0.06), `${c.out} ${d.out}`);
    const S = duo('candle'), v = S.q; S.Run.rows[2].left = two('blade', 'R').split(' ').map(S.G.makeCard); S.G.vm('syncDeck')(2); S.G.applyAct(v, { k: 'play', key: `f${S.Run.decks[2][1].u}@1` }); ok('雙色燭：沒拿的隊友不記', !v.candC && !((v.finH || {})[1] || {}).cand); }
  { const S = duo('dice'), { G, Run } = S, V = G.vm, n = s => Run.rows[s].bag.length; let bad = 0; Run.offers[1] = []; Run.offers[2] = [];
    for (let i = 0; i < 60; i++) for (const f of ['addCardOffer', 'addBoostOffer']) { Run.offers[1] = []; V(f)(1); const o = Run.offers[1][0], b0 = n(1), ids = o.list.map(c => c.id); if (!o.dice || o.list.length !== K.dice || new Set(ids).size !== K.dice) bad++; Run.meta[1].rr = 1; if (V('canReroll')(1, o) || V('RUN_OPS').pick(1, { n: 0, c: -1 }) || !V('RUN_OPS').pick(1, { n: 0, c: 0 }) || n(1) !== b0 + K.dice || Run.offers[1].length) bad++; }
    ok('骰子：招式、強化直接給兩個不一樣的，都進備用區', !bad, bad); V('addCardOffer')(2); V('addBoostOffer')(2); ok('骰子（代價）：不能重抽、不能不拿；隊友照舊三選一', !bad && Run.offers[2].every(o => !o.dice && o.list.length === 3));
    const X = duo(null), Y = X.Run.offers; Y[1] = []; X.G.vm('addFirstOffer')(1); X.G.vm('addBoostOffer')(1); X.G.vm('addRelicOffer')(1, 3, 1); X.G.vm('gainRelic')(1, 'dice'); ok('骰子：拿到時排著的強化也變成直接給；開局那張、遺物照舊自己選', Y[1].map(o => o.dice ? 1 : 0).join() === '0,1,0'); }
}

// 新遺物的細節：比例、斷不斷、存幾個、誰掉
{
  const F = loadGame().CFG.FINISH, PCT = loadGame().vm('FIN_COLS').R.pct;
  const go = (rel, s, n, inp, o = {}) => { const S = arena([o.ch || 'blade']); for (const r of rel) S.G.vm('gainRelic')(1, r); if (o.pre) o.pre(S); const log = playLog(S.G, S, s, n, inp && ((i, c) => inp(i, c, S)), 1); return { S, p: S.p, log, keys: log.filter(x => x.key).map(x => x.key), fins: log.filter(x => x.key && x.key[0] === 'f'), dmg: k => log.filter(x => x.hit === k).reduce((a, x) => a + x.v, 0) }; };
  const share = (v, k) => { const m = /^f\d+@(\d+)/.exec(k); const q = (v.p.finS || {})[m[1]]; return q ? v.dmg(k) / q.sum : -1; }, near = (a, b) => Math.abs(a - b) < 0.03, is = (v, i, x) => v.fins[i] && near(share(v, v.fins[i].key), x), show = v => `${v.keys.join(' ')}｜${v.fins.map(q => share(v, q.key).toFixed(2))}`;
  const dashAt = k => (i, n, S) => ({ lmb: n < 5, lmbP: n < 5, dash: n === k && !S.dd && !!(S.dd = 1), mx: 0, my: 1 });
  { const v = go(['quick'], 'zap upper storm flurry groundcut', 200, dashAt(2)), w = go(['quick'], 'zap upper storm flurry groundcut', 200, dashAt(4)), x = go(['quick'], 'zap upper storm flurry groundcut', 200, dashAt(1)), y = go([], 'zap upper storm flurry groundcut', 200, dashAt(2));
    ok('急收：5 張紅打 2 張衝刺＝35%，剩下 3 張另外一串 60%', v.fins.length === 2 && is(v, 0, PCT[0]) && is(v, 1, PCT[1]), show(v));
    ok('急收：剩 1 張就沒有第二個；才打 1 張衝刺不斷串；沒有這個遺物照舊', w.fins.length === 1 && is(w, 0, PCT[2]) && x.fins.length === 1 && is(x, 0, PCT[3]) && y.fins.length === 1 && is(y, 0, PCT[3]), [w, x, y].map(show).join(' / '));
    ok('急收：沒有遺物的人送這種代號不收', y.S.G.moveDef(y.p, y.fins[0].key.replace(/@\d+/, '$&:2')) === null); }
  { const R = (s, r) => { const S = arena(['blade']), L = s.split(' ').map((id, u) => ({ id, u })); return S.G.vm('finChains')(L, r).map(q => q.c + q.n + (q.head ? 'h' + q.head : '')).join(); };
    ok('染血布：基本牌算前一張的顏色、同名只算一種、前面沒有顏色的不算', R('dagger zap dagger dagger toss', 'c') === 'R2,Y1' && R('dagger zap upper', 'c') === 'R2', R('dagger zap dagger dagger toss', 'c'));
    ok('雙生骨：同名也算；跟染血布一起，每張普攻都算', R('zap zap zap', 'b') === 'R3' && R('zap dagger dagger', 'cb') === 'R3');
    ok('頭尾相連：頭尾同色併成一串，整排同一色不併', R('zap toss upper', 'o') === 'R2h1,Y1' && R('zap upper storm', 'o') === 'R3' && R('zap toss swat', 'o') === 'R1,Y1,B1'); }
  { const v = go(['bones'], 'zap zap zap', 100); ok('雙生骨：3 張同名＝60%', v.fins.length && is(v, 0, PCT[1]), show(v)); }
  // 頭尾相連：紅紅黃黃紅。第一輪排頭照常 35%，之後 1＋2 三種 60%，不帶前一串的黃；後面的黃照樣接紅
  { const s = 'zap upper toss whirl storm', v = go(['loop'], s, 420), k = v.fins.map(q => q.key), st = go(['loop'], s, 400, (i, n, S) => (n === 5 && (S.w = (S.w || 0) + 1) < 150 ? { lmb: false, lmbP: false } : {})), one = go(['loop'], 'zap upper', 200);
    ok('頭尾相連：第一輪排頭 35%，接起來的 60%、不帶前一色，後面那串帶它的顏色', is(v, 0, PCT[0]) && /-/.test(k[1]) && !/-/.test(k[2]) && is(v, 2, PCT[1]) && /-/.test(k[3]), show(v));
    ok('頭尾相連：停手就斷，下一輪當排頭重來', st.fins[2] && is(st, 2, PCT[0]), show(st));
    ok('頭尾相連：整排同一色照舊每輪收一次', one.fins.length >= 2 && one.fins.every((q, i) => is(one, i, PCT[0])), show(one)); }
  { const v = go(['both'], 'zap upper storm', 90, i => ({ rmb: i === 0, lmb: i > 0, lmbP: i > 0 })), m = go(['both'], 'zap upper', 40, i => ({ rmb: i === 0, lmb: false, lmbP: false }), { ch: 'medic' });
    ok('左右開弓：一起打的那張算進串、往下一張走', v.keys.slice(0, 3).map(k => k[0]).join('') === 'ccc' && new Set(v.keys.slice(0, 3)).size === 3 && is(v, 0, PCT[1]), show(v));
    ok('左右開弓：神官沒光球，右鍵放不出來就不觸發', !m.keys.length, m.keys.join()); }
  // 封棺：打 4 輪存 3 個，按右鍵才放
  { const s = 'zap upper', press = i => ({ rmb: i === 300, lmb: i < 290, lmbP: i < 290 }), v = go(['seal'], s, 460, press), f = v.fins.slice(1), none = go(['seal'], s, 290), no = q => +/@(\d+)/.exec(q.key)[1];
    const few = go(['seal'], s, 110); ok('封棺：沒存滿不自動放', !few.fins.length && few.p.seal.length > 0 && few.p.seal.length < 4, `${few.p.seal.length} 個`);
    // 收尾等著放的時候牌組改了（每一種改牌規則的遺物、沒有遺物也一樣）：那個收尾丟掉，不會當掉、後面照打
    for (const rel of [[], ['seal'], ['quick'], ['loop'], ['thick'], ['both'], ['light']]) { const S = arena(['blade'], G => { }), { G, p, Run } = S; Run.relics[1] = rel.slice(); const e = foe(G, 650, 500); const give = () => { Run.rows[1].left = ['zap', 'upper', 'storm', 'flurry', 'whirl'].map(id => G.makeCard(id)); G.vm('syncDeck')(1); }; give(); p.pile = []; let hit = 0, err = '', n = 0;
      try { for (let i = 0; i < 1800; i++) { Object.assign(e, { x: 650, y: 500, kx: 0, ky: 0, stun: 99 }); Object.assign(p, { x: 600, y: 500, inv: 9 }); tickOne(S, { mx: 0, my: 0, aim: 0, ax: 700, ay: 500, lmb: true, lmbP: true, rmb: i % 200 === 199 }); if ((p.finQ || []).length && hit < 3 && n !== p.finN) { n = p.finN; hit++; give(); } } } catch (x) { err = String(x); }
      ok(`收尾等著的時候改牌組（${rel[0] || '沒有遺物'}）：不會當掉、照樣打`, !err && hit === 3 && dmgOf(e) > 100, err || `改 ${hit} 次`); }
    ok('封棺：最多存 3 個，再收尾就放最舊的（一個都沒少）', none.p.seal.length === 3 && none.fins.length > 0 && [...none.fins.map(no), ...none.p.seal.map(D => D.id)].every((n, i) => n === i + 1) && none.fins.every((q, i) => is(none, i, PCT[0])), `放第 ${none.fins.map(no)} 次、存第 ${none.p.seal.map(D => D.id)} 次`);
    ok('封棺：按右鍵全放，照先後、隔 0.2 秒以上，傷害照存的時候', f.length === 3 && f[0].i >= 300 && f[1].i - f[0].i >= F.seal.gap * 60 - 1 && f[2].i - f[1].i >= F.seal.gap * 60 - 1 && f.every((q, i) => is(v, i + 1, PCT[0])) && no(f[0]) < no(f[2]) && !v.p.seal.length, `${f.map(q => q.i)} ${show(v)}`);
    ok('封棺：放完右鍵才出，帶最後那個的顏色', v.p.cd > 0 && !v.p.rmbC);
    none.p.room = none.S.Run.rooms.find(r => r.id !== none.p.room).id; tickOne(none.S, { mx: 0, my: 0, aim: 0, ax: 0, ay: 0 }); ok('封棺：換房間就清掉', !none.p.seal.length); }
  { const v = go(['thick'], 'zap upper storm flurry toss whirl', 200), a = v.fins; ok('厚葬：4 種放兩次，第二次 0.3 秒後、六成；2 種不收', a.length === 2 && is(v, 0, PCT[2]) && is(v, 1, PCT[2] * F.thick.part) && a[1].i - a[0].i >= F.thick.at * 60 - 1, `${a.map(q => q.i)} ${show(v)}`); }
  { const v = go(['light'], 'zap dagger zap', 200), G = v.S.G, rw = v.S.Run.rows[1]; rw.bag.push(G.makeCard('toss')); const t = rw.bag[0].u;
    ok('輕裝：第 4 張排不進去，換得進去', G.vm('rowsAfter')(rw, 'place', { u: t, z: 'left', i: 0 }, 0).err === 'max' && !!G.vm('rowsAfter')(rw, 'swap', { u: t, v: rw.left[0].u }, 0).rows);
    const S = arena(['blade']); S.Run.rows[1].left = 'zap upper toss whirl swat'.split(' ').map(id => S.G.makeCard(id)); S.G.vm('gainRelic')(1, 'light'); ok('輕裝：拿到的時候多的進備用區', S.Run.decks[1].length === 3 && S.Run.rows[1].bag.length === 2);
    const st = s => { const X = arena(['blade']); X.G.vm('gainRelic')(1, 'light'); X.Run.rows[1].left = s.split(' ').map(id => X.G.makeCard(id)); X.G.vm('syncDeck')(1); return X.G.vm('peekCards')({ slot: 1, pile: [] }, X.Run.decks[1].length).map(X.G.vm('stopAfter')).join(); };
    ok('輕裝：一輪打完不停，換色照停', st('zap upper') === '0,0' && st('zap toss') === `${loadGame().CFG.BOOST.gap},${loadGame().CFG.BOOST.gap}`, st('zap toss')); }
  { const X = () => { const S = arena(['great', 'blade']); S.Run.relics[2].push('joint'); return S; }, log = f => { const S = X(); if (f) f(S); return mateLog(S); };
    ok('合葬：隊友的顏色跟自己這串一樣就不帶；沒有遺物的人送也不算', !/帶/.test(log(S => { const m = S.G.vm('finMates'); S.W.players[1].x = 0; S.G.vm('(f => { finMates = f; })')((p, c) => m(p, 'Y')); })) && (() => { const S = arena(['great', 'blade']); mateLog(S); return S.G.vm('duoDef')(S.W.players[1], `d${S.Run.decks[2][1].u}@1-0`)?.dmg || 0; })() === 0); }
  // 誰掉、抽得到誰
  { const S = arena(['blade']), { G, Run } = S, all = X => { for (const s of X.Run.order) X.Run.meta[s].open = X.G.vm('taskIds')('relic'); return X; }, P = (b, s = 1) => G.vm('relicPool')(s, b), king = id => G.RELICS[id].king; all(S); let bad = 0, seen = new Set();
    for (let i = 0; i < 300; i++) { Run.offers[1] = []; G.vm('addRelicOffer')(1, 3, 1); const L = Run.offers[1][0].list; if (L.filter(king).length !== 2 || L.length !== 3) bad++; L.filter(king).forEach(id => seen.add(id)); }
    ok('有代價的遺物：只有王掉、三選一固定兩個、每個都抽得到', !bad && seen.size === G.RELIC_IDS.filter(king).length && !P(0).some(king), `${bad} ${[...seen]}`);
    { const n = (have, eye) => { const X = all(arena(['blade'])); X.Run.relics[1] = X.G.RELIC_IDS.filter(have).concat(eye ? ['eye'] : []); X.Run.offers[1] = []; X.G.vm('addRelicOffer')(1, 3, 1); const o = X.Run.offers[1][0]; return o ? [o.list.length, o.list.filter(king).length].join() : '無'; };
      ok('王掉的遺物：獨眼骷髏多的是普通的；有代價的、普通的哪邊不夠就拿另一邊補', n(() => false, 1) === '4,2' && n(id => king(id)) === '3,0' && n(id => king(id) && id !== 'dice') === '3,1' && n(id => !king(id) && id !== 'gale') === '4,3', [n(() => false, 1), n(id => king(id)), n(id => king(id) && id !== 'dice'), n(id => !king(id) && id !== 'gale')].join(' ')); }
    G.vm('gainRelic')(1, 'thick'); ok('厚葬、輕裝互斥；合葬單人不出、多人才出', !P(1).includes('light') && !P(1).includes('joint') && all(arena(['blade', 'great'])).G.vm('relicPool')(1, 0).includes('joint'));
    let w = 0; for (let i = 0; i < 100; i++) if (G.vm('makeShop')().wares.some(x => x.k === 'relic' && (king(x.id) || x.id === 'joint'))) w++; ok('商店不賣有代價的、單人不賣合葬', !w); }
}

// ---------- 5a. 守墓騎士的地形：裂地在盡頭冒出墓碑（擋怪、擋子彈）；衝撞自己撞到牆、柱子、墓碑就震一圈、墓碑碎掉 ----------
{
  const K = loadGame().CFG.CARD, R1 = loadGame().CHARS.guard.rmb;
  // 小怪暈完 1 秒內不會再被暈（擊退、撞牆都算），傷害和推開照吃；凍住照常
  { const G = loadGame(); G.worldStart([{ slot: 1, name: 'a', char: 'guard' }]); const e = G.vm('spawnEnemy')('charger', 900, 500), U = G.vm('updateStatuses'); Object.assign(e, { spawnT: 0, hp: 9999, maxhp: 9999 });
    const go = f => { const h = e.hp; e.kx = 0; f(); return [e.stun > 0, e.hp < h, e.kx > 0]; }, push = () => G.vm('hitEnemy')(e, 5, 1, { stun: 0.35, kb: 200, from: { x: 800, y: 500 } }), wall = () => G.vm('slamHit')(e, 30, 0.6, 1), rest = t => { U(1 / 60); e.stun = 0; for (let i = 0; i < t * 60; i++) U(1 / 60); };
    const a = go(push); rest(0.5); const b = go(push), c = go(wall); rest(0.6); const d = go(wall); rest(0.2); const f = G.vm('stagger')(e, 1, 1);
    ok('小怪暈完 1 秒內不會再被暈，傷害、推開照吃；過了才會，凍住不受影響', a.every(Boolean) && !b[0] && b[1] && b[2] && !c[0] && c[1] && d[0] && f, JSON.stringify([a, b, c, d, f])); }
  // 怪被推去撞墓碑＝撞牆；騎士自己也撞上墓碑 → 再震一圈、墓碑碎掉
  const ramInto = withStone => { const S = arena(['guard']), { G, W, p } = S; p.x = 300; const e = foe(G, 340, 500);
    if (withStone) W.stones.push({ id: 5000, slot: 1, rm: p.room, x: 560, y: 500, r: K.stoneR, t: 0, life: 9 });
    tick(S, 60, i => ({ rmb: i === 0 })); return [Math.round(dmgOf(e)), W.stones.length]; };
  const a = ramInto(true), b = ramInto(false);
  ok('衝撞：把怪推去撞墓碑也算撞牆；自己撞上墓碑再震一圈、墓碑碎掉', a[0] === R1.dmg + R1.wallDmg + R1.quakeDmg && a[1] === 0 && b[0] === R1.dmg, `有墓碑 ${a}　沒有 ${b}`);
  // 自己撞到牆：旁邊的怪被震到（沒撞到牆就不會）
  const quake = x => { const S = arena(['guard']), { G, p } = S; p.x = x; const e = foe(G, 1560, 590); tick(S, 40, i => ({ rmb: i === 0 })); return Math.round(dmgOf(e)); };
  ok('衝撞：自己撞到牆震一圈，旁邊的怪受傷；沒撞到牆不會', quake(1400) === R1.quakeDmg && quake(1000) === 0, `撞牆 ${quake(1400)}　沒撞 ${quake(1000)}`);
  const deck1 = S => { S.Run.decks[1] = [card(S.G, 'rift')]; S.p.pile = []; };
  const stoneOf = id => { const S = arena(['guard']); S.Run.decks[1] = [card(S.G, id)]; S.p.pile = []; tick(S, 40, i => ({ lmb: i === 0, lmbP: i === 0 })); const st = S.W.stones[0]; return st ? Math.round(st.x - S.p.x) : null; };
  ok('裂碑：線的盡頭冒出墓碑；盾擊不會', stoneOf('rift') === loadGame().CARDS.rift.range && stoneOf('bash') === null, `裂碑 ${stoneOf('rift')}　盾擊 ${stoneOf('bash')}`);
  const shotAt = withStone => { const S = arena(['blade']), { G, W, p } = S; p.inv = 0; p.dInv = 0; const hp0 = p.hp;
    if (withStone) W.stones.push({ id: 5001, slot: 1, rm: p.room, x: 700, y: 500, r: K.stoneR, t: 0, life: 9 });
    W.eb.push({ x: 800, y: 500, vx: -400, vy: 0, r: 6, dmg: 10, life: 2 }); tick(S, 40); return Math.round(hp0 - p.hp); };
  ok('墓碑：擋子彈', shotAt(true) === 0 && shotAt(false) > 0, `有墓碑扣 ${shotAt(true)}　沒有扣 ${shotAt(false)}`);
  const S = arena(['guard']), { G, W, p } = S; deck1(S);
  for (let n = 0; n < 3; n++) { p.pile = []; tick(S, 45, i => ({ lmb: i === 0, lmbP: i === 0, aim: n * 0.8 })); }
  const n3 = W.stones.length, walkIn = (() => { const s0 = W.stones[0]; p.x = s0.x - 60; p.y = s0.y; tick(S, 30, () => ({ mx: 1 })); return Math.round(Math.hypot(p.x - s0.x, p.y - s0.y)); })();
  tick(S, (K.stoneLife + 0.2) * 60);
  ok('墓碑：每人最多 ' + K.stoneMax + ' 塊、人走不過去、時間到消失', n3 === K.stoneMax && walkIn >= K.stoneR + p.r - 1 && W.stones.length === 0, `放 3 次剩 ${n3}　離墓碑 ${walkIn}　最後剩 ${W.stones.length}`);
}

// ---------- 5c. 右鍵不重疊：每個角色的右鍵種類都不一樣；每個右鍵升級只屬於一個角色 ----------
{
  const G = loadGame(), kinds = Object.values(G.CHARS).map(C => C.rmb.kind), UPS = G.vm('RMB_UPS');
  ok('右鍵不重疊：每個角色的右鍵都不一樣、右鍵升級都只屬於一個角色', new Set(kinds).size === kinds.length && Object.values(UPS).every(u => G.CHARS[u.ch]), kinds.join('、'));
}

// ---------- 5b. 每個右鍵升級：有／沒有 ----------
const orbAt = (S, x, y, n = 1) => { for (let i = 0; i < n; i++) S.W.orbs.push({ id: 900 + i, slot: 1, rm: S.p.room, x, y, t: 0 }); };
const pop = (S, x, poison) => { const e = foe(S.G, x, 500); e.poison = poison; tick(S, 2, i => ({ rmb: i === 0 })); return e; };
const UP_TESTS = {
  backcut(G, S) { const e = foe(G, 720, 500); tick(S, 30, i => ({ rmb: i === 0 })); tick(S, 30, i => ({ rmb: i === 0 })); return Math.round(dmgOf(e)); },
  reap(G, S) { foe(G, 720, 500, 'mite', { hp: 5 }); tick(S, 20, i => ({ rmb: i === 0 })); return S.p.cd > 0; },
  widecut(G, S) { const e = foe(G, 720, 570); tick(S, 20, i => ({ rmb: i === 0 })); return Math.round(dmgOf(e)); },
  roar(G, S) { tick(S, 40, i => ({ rmb: i === 0 })); return S.p.str; },
  pile(G, S) { foe(G, 640, 500); const e2 = foe(G, 820, 500); tick(S, 60, i => ({ rmb: i === 0 })); return Math.round(dmgOf(e2)); },
  heavyram(G, S) { S.p.x = 1300; const e = foe(G, 1340, 500); tick(S, 60, i => ({ rmb: i === 0 })); return Math.round(dmgOf(e)); },
  reroll(G, S) { const x0 = S.p.x; tick(S, 30, i => (i === 0 || i === 15 ? { rmb: true, mx: 1 } : {})); return Math.round(S.p.x - x0); },
  split(G, S) { return JSON.stringify(G.moveDef(S.p, rolledKey(G, S)).dirs || [0]); },
  pin(G, S) { return G.moveDef(S.p, rolledKey(G, S)).stun; },
  bigpop(G, S) { return Math.round(dmgOf(pop(S, 850, 10))); },
  linger(G, S) { return Math.round(dmgOf(pop(S, 700, 10))); },
  blast(G, S) { const e = foe(G, 700, 500); tick(S, 20, i => ({ rmb: i === 0 })); return Math.round(e.x - 700) > 20; },
  farpull(G, S) { S.p.hp = 50; orbAt(S, 200, 500); tick(S, 2, i => ({ rmb: i === 0 })); return Math.round(S.p.hp); },
  halo(G, S) { orbAt(S, 500, 600, 2); tick(S, 2, i => ({ rmb: i === 0 })); return S.p.armor; },
  // 葬劍士：跳劈（準星在右邊）
  farleap(G, S) { const x0 = S.p.x; tick(S, 40, i => ({ rmb: i === 0, ax: S.p.x + 1000, ay: 500 })); return Math.round(S.p.x - x0); },
  heavyland(G, S) { const e = foe(G, 800, 500); tick(S, 40, i => ({ rmb: i === 0, ax: 800, ay: 500 })); return Math.round(dmgOf(e)); },
  shockwave(G, S) { const e = foe(G, 800, 640); tick(S, 40, i => ({ rmb: i === 0, ax: 800, ay: 500 })); return Math.round(dmgOf(e)); },
  // 掘墓人：鏟起最近的怪（在面前 640）
  longhold(G, S) { foe(G, 640, 500); let t = 0; tick(S, 400, i => { if (S.p.recast) t = i; return { rmb: i === 0 }; }); return t > 200; },
  hardthrow(G, S) { const e = foe(G, 640, 500); tick(S, 10, i => ({ rmb: i === 0 })); S.p.x = 1300; tick(S, 120, i => ({ rmb: i === 0, ax: 2000, ay: 500 })); return Math.round(dmgOf(e)); },
  pry(G, S) { G.vm('spawnBoss')('mother'); const b = S.W.boss; Object.assign(b, { x: 680, y: 500, hp: 5000, maxhp: 5000, cd: 99 }); S.p.x = 680 - b.r - 40; tick(S, 10, i => ({ rmb: i === 0 })); tick(S, 10, i => ({ rmb: i === 0 })); return Math.round(dmgOf(b)); },
  // 掘墓人：鏟起 640 那隻，拋向 820 那隻
  flingchain(G, S) { foe(G, 640, 500); foe(G, 820, 500, 'mite', { hp: 20 }); tick(S, 10, i => ({ rmb: i === 0 })); tick(S, 60, i => ({ rmb: i === 0 })); return S.p.cd > 0; },
  knockon(G, S) { foe(G, 640, 500); const e = foe(G, 820, 500); tick(S, 10, i => ({ rmb: i === 0 })); tick(S, 30, i => ({ rmb: i === 0 })); return Math.round(e.x); },
  flip(G, S) { return G.vm('rmbDef')(S.p).dz; },
  walkpray(G, S) { orbAt(S, 500, 600); const x0 = S.p.x; tick(S, 15, i => ({ rmb: i === 0, mx: 1 })); return Math.round(S.p.x - x0) > 20; },
};
{
  const G = loadGame(), UPS = G.vm('RMB_UPS');
  for (const id of Object.keys(UPS)) {
    const U = UPS[id];
    if (!UP_TESTS[id]) { ok(`右鍵升級「${U.name}」有檢查`, false, '在 tests/cards.js 的 UP_TESTS 加一個'); continue; }
    const S0 = arena([U.ch]), without = UP_TESTS[id](S0.G, S0);
    const S1 = arena([U.ch]); S1.Run.ups[1].push(id); const withIt = UP_TESTS[id](S1.G, S1);
    ok(`右鍵升級「${U.name}」有／沒有不一樣`, JSON.stringify(without) !== JSON.stringify(withIt), `沒有 ${without}　有 ${withIt}`);
  }
  { const S2 = arena(['guard', 'blade']), a = S2.W.players[0], b = S2.W.players[1], e = foe(S2.G, 900, 500), near = foe(S2.G, 900, 500), far = foe(S2.G, 900, 500); S2.Run.ups[1].push('roar'); Object.assign(near, { x: a.x + 350, y: a.y }); Object.assign(far, { x: a.x + 370, y: a.y }); let ring = 0; S2.W.onFx = ev => { if (ev.k === 'roar') ring = ev.r; }; Object.assign(b, { x: a.x + 60, y: a.y + 60, str: 0, strL: [], armor: 0, room: a.room }); const s0 = a.str, a0 = a.armor; S2.G.vm('ACT_APPLY').roar(a, {});
    ok('戰吼：力量 2、護甲 3 只給自己，旁邊的隊友不變；怪來打他 3 秒', a.str - s0 === 2 && a.armor - a0 === 3 && b.str === 0 && b.armor === 0 && e.taunt === 3 && e.tauntBy === 1, [a.str, a.armor, b.str, b.armor, e.taunt].join()); ok('戰吼：圈畫多大就引多遠（360）', ring === 360 && near.taunt === 3 && !(far.taunt > 0), [ring, near.taunt, far.taunt].join()); }
  // 拿了就疊上去、同一個不會拿兩次；寶箱不會出現（精英給：systems.js「拿牌：精英」）
  const S = arena(['guard']), { Run } = S;
  const chest = (() => { let n = 0; for (let i = 0; i < 40; i++) { S.G.vm('addCardOffer')(1); n += Run.offers[1].pop().list.filter(c => c.up).length; } return n; })();
  Run.offers[1] = [{ k: 'card', list: [{ up: 'roar' }] }, { k: 'card', list: [{ up: 'roar' }] }];
  const pk = S.G.vm('RUN_OPS').pick; pk(1, { n: 0, c: 0 }); pk(1, { n: 0, c: 0 });
  ok('右鍵升級：寶箱不會出現；同一個不會拿兩次', chest === 0 && JSON.stringify(Run.ups[1]) === '["roar"]', `寶箱 ${chest}　拿到 ${Run.ups[1]}`);
}

// ---------- 5d. 掘墓人：鏟起、卡著時左鍵一定打中、拋出去撞東西、擋子彈、王插進去 ----------
{
  const R0 = loadGame().CHARS.digger.rmb;
  const S = arena(['digger']), { G, W, Run, p } = S; Run.decks[1] = [G.makeCard('dig')]; p.pile = [];
  const e = foe(G, 640, 500), far = foe(G, 600, 900);
  tick(S, 10, i => ({ rmb: i === 0 }));
  const held = !!(e.held && e.held.by === 1), y0 = e.y;
  // 往下走：鏟子上的怪跟著；往反方向揮（瞄準正下方），鏟子上那隻還是吃到
  tick(S, 20, () => ({ my: 1, aim: 0 }));
  const hp0 = e.hp, farHp = far.hp;
  tick(S, 30, i => ({ lmb: i === 0, lmbP: i === 0, aim: Math.PI / 2, ax: p.x, ay: p.y + 300 }));
  ok('鏟起：怪卡在鏟子上，走的時候跟著', held && e.y - y0 > 20, `held ${held} 跟著走 ${Math.round(e.y - y0)}`);
  ok('卡著時左鍵：鏟子上那隻一定吃到（瞄別的方向也一樣）', e.hp < hp0 && far.hp === farHp, `鏟子上 ${Math.round(hp0 - e.hp)} 遠的 ${Math.round(farHp - far.hp)}`);
  // 子彈打到鏟子上的怪：替人擋掉
  tick(S, 2, () => ({ aim: 0 })); p.inv = 0; const php = p.hp, ehp = e.hp, a = Math.atan2(p.y - e.y, p.x - e.x);
  W.eb.push({ x: e.x - Math.cos(a) * 60, y: e.y - Math.sin(a) * 60, vx: Math.cos(a) * 400, vy: Math.sin(a) * 400, r: 7, dmg: 10, life: 2, from: 0 });
  tick(S, 20, () => ({ aim: 0 }));
  ok('鏟子上的怪替人擋子彈（牠扣血）', p.hp === php && e.hp < ehp, `人 ${php}→${p.hp} 怪扣 ${Math.round(ehp - e.hp)}`);
  // 再按右鍵：往準星拋出去，撞到別隻兩隻都痛
  p.inv = 99; e.x = p.x + 40; const other = foe(G, p.x + 300, p.y), o0 = other.hp, e0 = e.hp;
  tick(S, 1, () => ({ rmb: true, ax: p.x + 400, ay: p.y }));
  tick(S, 60, () => ({ aim: 0 }));
  ok('拋出去撞到別隻：兩隻都受撞擊傷害', !e.held && !p.hold && o0 - other.hp >= R0.wallDmg && e0 - e.hp >= R0.wallDmg, `拋的 ${Math.round(e0 - e.hp)} 撞到的 ${Math.round(o0 - other.hp)}`);
  // 時間到自己拋出去；面前沒有怪放不出來
  const S2 = arena(['digger']); foe(S2.G, 640, 500); tick(S2, 10, i => ({ rmb: i === 0 })); const on = !!S2.p.recast; tick(S2, Math.ceil((R0.hold + 0.3) * 60), () => ({}));
  const S3 = arena(['digger']); foe(S3.G, 600, 800); tick(S3, 10, i => ({ rmb: i === 0 }));
  ok('時間到自己拋出去；面前沒有怪放不出來', on && !S2.p.recast && S2.p.cd > 0 && S3.p.cd === 0 && !S3.p.recast, `${on} ${!!S2.p.recast} cd ${S2.p.cd.toFixed(1)} 沒怪 cd ${S3.p.cd}`);
  // 王：插進去不會動、左鍵一定打中；走太遠拔出來（不撬）
  const S4 = arena(['digger']), B = S4.W; S4.Run.decks[1] = [S4.G.makeCard('dig')]; S4.p.pile = [];
  S4.G.vm('spawnBoss')('mother'); const b = B.boss; Object.assign(b, { x: 680, y: 500, hp: 5000, maxhp: 5000, cd: 99 }); S4.p.x = 680 - b.r - 40;
  tick(S4, 10, i => ({ rmb: i === 0 })); const pinned = !!(b.held && b.held.pin);
  const b0 = b.hp; tick(S4, 30, i => ({ lmb: i === 0, lmbP: i === 0, aim: Math.PI, ax: 0, ay: 500 }));
  const hitBack = b0 - b.hp; const b1 = b.hp; tick(S4, 90, () => ({ mx: -1 }));
  ok('王：鏟子插進去（王不會被拿起來），左鍵一定打中王；走遠拔出來不撬', pinned && hitBack > 0 && !b.held && !S4.p.recast && b.hp === b1, `插 ${pinned} 背對打 ${Math.round(hitBack)} 拔出 ${!b.held} 拔出時扣 ${Math.round(b1 - b.hp)}`);
  // 精英跟王一樣：插進去、不卡在鏟子上（不能拋）；小怪照舊鏟起來
  const scoop = type => { const S6 = arena(['digger']); const f = foe(S6.G, 640, 500, type); tick(S6, 10, i => ({ rmb: i === 0 })); return { pin: !!(f.held && f.held.pin), held: !!f.held }; };
  const el = scoop('butcher'), mob = scoop();
  ok('精英：鏟子插進去（拿不起來、不能拋）；小怪照舊卡在鏟子上', el.pin && mob.held && !mob.pin, JSON.stringify([el, mob]));
  // 被動：鏟子上有怪時受傷少
  const hurt = withHold => { const S5 = arena(['digger']); const f = foe(S5.G, 640, 500); if (withHold) tick(S5, 3, i => ({ rmb: i === 0 })); S5.p.inv = 0; const h = S5.p.hp; S5.G.vm('hurtPlayer')(S5.p, 20, f); return h - S5.p.hp; };
  ok('被動：鏟子上有怪時受傷 −25%', hurt(true) < hurt(false), `有 ${hurt(true)} 沒有 ${hurt(false)}`);
}

// ---------- 5e. 掘墓人的牌：掄擊、砸地（鏟子上有怪才不一樣）；掘坑、陷坑（推進坑埋住、走進去不算、王變慢、每人最多 3 個） ----------
{
  const K = loadGame().CFG.CARD;
  // 掄擊：鏟子上有怪時變成掄一圈，打得到背後的怪；沒有就照扇形（背後打不到）
  const swing = hold => { const S = arena(['digger']), { G, Run, p } = S; Run.decks[1] = [G.makeCard('swing')]; p.pile = [];
    const e = foe(G, 640, 500), back = foe(G, 520, 500); if (hold) tick(S, 3, i => ({ rmb: i === 0 })); const b0 = back.hp;
    tick(S, 40, i => ({ lmb: i === 0, lmbP: i === 0 })); return { back: Math.round(b0 - back.hp), held: Math.round(dmgOf(e)) }; };
  const sw1 = swing(true), sw0 = swing(false);
  ok('掄擊：鏟子上有怪就掄一圈（背後的也打到）；沒有就是扇形', sw1.back > 0 && sw0.back === 0, `有 ${JSON.stringify(sw1)} 沒有 ${JSON.stringify(sw0)}`);
  { const S = arena(['digger']), { G, W, Run, p } = S, keys = []; Run.decks[1] = [G.makeCard('swing')]; p.pile = []; foe(G, 640, 500); const old = W.onLocalFx; W.onLocalFx = ev => { if (ev.k === 'act' && ev.key[0] === 'c') keys.push(ev.key); if (old) old(ev); };
    tick(S, 3, i => ({ rmb: i === 0 })); tick(S, 40, i => ({ lmb: i === 0, lmbP: i === 0 }));
    ok('掄擊：鏟子上有怪，畫面收到的也是一圈（跟判定同一個範圍）', keys.length > 0 && G.moveDef(p, keys[0]).shape === 'ring', keys.join()); }
  // 砸地：鏟子上的怪放到前面的圓圈中間，不再卡在鏟子上
  { const S = arena(['digger']), { G, Run, p } = S; Run.decks[1] = [G.makeCard('smash')]; p.pile = []; const e = foe(G, 640, 500);
    tick(S, 3, i => ({ rmb: i === 0 })); const h0 = !!e.held; tick(S, 40, i => ({ lmb: i === 0, lmbP: i === 0 }));
    ok('砸地：鏟子上的怪砸到前面放下來（不用再拋），右鍵回到冷卻', h0 && !e.held && !p.recast && !p.hold && Math.abs(e.x - (600 + 80)) < 20 && dmgOf(e) > 0, `${h0} held ${!!e.held} x ${Math.round(e.x)}`); }
  // 掘坑：挖出坑；被推進坑的埋住（不能動），自己走進來的不算
  const dug = () => { const S = arena(['digger']), { G, Run, p } = S; Run.decks[1] = [G.makeCard('pitdig')]; p.pile = []; tick(S, 30, i => ({ lmb: i === 0, lmbP: i === 0 })); return S; };
  { const S = dug(), q = S.W.pits[0];
    const pushed = foe(S.G, q.x - 60, q.y, 'mite', { stun: 0 }); pushed.kx = 900;
    const walk = foe(S.G, q.x, q.y + 200, 'mite', { stun: 0, cd: 0 });
    tick(S, 10); const bur = pushed.buried > 0, x0 = pushed.x; tick(S, 60); const still = Math.abs(pushed.x - x0) < 1;
    tick(S, (K.buryT - 70 / 60) * 60 + 4); ok(`埋住總共 ${K.buryT} 秒：出來就能動，不會再多暈`, !(pushed.buried > 0) && !(pushed.stun > 0), `埋 ${pushed.buried} 暈 ${pushed.stun}`);
    ok('掘坑：前面挖一個坑；被推進去的怪埋住不能動、坑填掉', S.W.pits.length === 0 && bur && still, `坑 ${S.W.pits.length} 埋 ${bur} 不動 ${still}`);
    const S2 = dug(), q2 = S2.W.pits[0], w = foe(S2.G, q2.x, q2.y, 'mite'); tick(S2, 5);
    ok('自己站在坑裡（沒被推）不會埋住', !(w.buried > 0) && S2.W.pits.length === 1, `${w.buried} 坑 ${S2.W.pits.length}`); }
  // 陷坑：沿路三個；每人最多 3 個（再挖把舊的填掉）；坑 5 秒後消失
  { const S = arena(['digger']), { G, Run, p, W } = S; Run.decks[1] = [G.makeCard('pitline'), G.makeCard('pitdig')]; p.pile = [];
    tick(S, 50, i => ({ lmb: i === 0, lmbP: i === 0 })); const n3 = W.pits.length; tick(S, 50, i => ({ lmb: i === 0, lmbP: i === 0 })); const n4 = W.pits.length;
    tick(S, Math.ceil(K.pitLife * 60));
    ok(`陷坑沿路挖 3 個；每人最多 ${K.pitMax} 個；${K.pitLife} 秒後填回去`, n3 === 3 && n4 === K.pitMax && W.pits.length === 0, `${n3} ${n4} ${W.pits.length}`); }
  // 王：埋不住，走過坑變慢
  const bossRun = withPit => { const S = arena(['digger']), { G, W, p } = S; G.vm('spawnBoss')('mother'); const b = W.boss; Object.assign(b, { x: 900, y: 500, hp: 5000, maxhp: 5000, cd: 99 }); p.x = 400;
    if (withPit) W.pits.push({ id: 999, slot: 1, x: 880, y: 500, r: K.pitR, t: 0, life: 99 }); b.kx = 900; const x0 = b.x; tick(S, 20); return { moved: Math.round(x0 - b.x), buried: b.buried > 0 }; };
  const bp = bossRun(true), bn = bossRun(false);
  ok('王埋不住，走過坑變慢', !bp.buried && bp.moved < bn.moved, `有坑 ${JSON.stringify(bp)} 沒坑 ${JSON.stringify(bn)}`);
}

// ---------- 5f. 冰冷：疊層變慢、5 層凍住（凍完歸零）、沒再冰到幾秒後退掉；王只變慢不凍住 ----------
{
  const C = loadGame().CFG.STATUS.chill;
  const walk = layers => { const S = arena(['alch']), { G } = S; const e = foe(G, 900, 500, 'mite', { stun: 0, cd: 0 }); if (layers) G.vm('hitEnemy')(e, 0, 1, { chill: layers }); const x0 = e.x; tick(S, 30); return Math.round(x0 - e.x); };
  const w0 = walk(0), w3 = walk(3);
  ok('冰冷：疊越多層走越慢', w3 < w0 * 0.8, `沒冰 ${w0} 冰 3 層 ${w3}`);
  { const S = arena(['alch']), { G } = S; const e = foe(G, 900, 500, 'mite', { stun: 0 }); const hit = G.vm('hitEnemy');
    hit(e, 0, 1, { chill: 3 }); const c3 = e.chill; hit(e, 0, 1, { chill: 2 }); const fr = e.frozen > 0 && e.stun >= C.freeze && e.chill === 0;
    hit(e, 0, 1, { chill: 2 }); const noStack = e.chill === 0;   // 凍住的時候不再疊
    tick(S, Math.ceil((C.freeze + 0.1) * 60)); hit(e, 0, 1, { chill: 1 }); tick(S, Math.ceil((C.keep + 0.2) * 60));
    ok(`冰冷：${C.max} 層凍住 ${C.freeze} 秒、凍住時不疊、${C.keep} 秒沒再冰到就退掉`, c3 === 3 && fr && noStack && e.chill === 0 && !(e.frozen > 0), `${c3} 凍 ${fr} 不疊 ${noStack} 最後 ${e.chill}`); }
  { const S = arena(['alch']), { G, W } = S; G.vm('spawnBoss')('mother'); const b = W.boss; G.vm('hitEnemy')(b, 0, 1, { chill: 9 });
    ok('冰冷：王疊滿只會變慢、不會凍住', b.chill === C.max && !(b.frozen > 0) && G.vm('chillMul')(b) < 1, `${b.chill} ${b.frozen}`); }
  // 冰的牌：打中的怪上冰冷（冰爆打在前面 170 的地方、冰霜扇形）
  const ice = (id, x) => { const S = arena(['gunner']), { G, Run, p } = S; Run.decks[1] = [G.makeCard(id)]; p.pile = []; const e = foe(G, x, 500); tick(S, 60, i => ({ lmb: i === 0, lmbP: i === 0 })); return e.chill; };
  ok('寒霜箭、冰雨：打中的怪上冰冷', ice('frost', 800) === 2 && ice('icebloom', 800) === 3, `${ice('frost', 800)} ${ice('icebloom', 800)}`);
}

// ---------- 5g. 葬劍士：跳劈跳到準星、落地砸一圈；蓄力時受傷少 ----------
{
  const S = arena(['great']), { G, p } = S, R0 = G.CHARS.great.rmb, e = foe(G, 800, 520), far = foe(G, 1000, 500);
  let inv = 0; tick(S, 40, i => { if (i === 10) inv = p.dInv; return { rmb: i === 0, ax: 800, ay: 500 }; });
  ok('跳劈：跳到準星、跳的時候不會受傷、落地砸一圈（遠的打不到）', Math.abs(p.x - 800) < 12 && inv > 0 && dmgOf(e) >= R0.quakeDmg && e.stun > 0 && dmgOf(far) === 0, `x ${Math.round(p.x)} 無敵 ${inv > 0} 傷害 ${Math.round(dmgOf(e))} 遠的 ${dmgOf(far)}`);
  const S2 = arena(['great']); tick(S2, 40, i => ({ rmb: i === 0, ax: S2.p.x + 2000, ay: 500 }));
  ok(`跳劈最遠 ${R0.dist}`, Math.abs(S2.p.x - 600 - R0.dist) < 12, `跳了 ${Math.round(S2.p.x - 600)}`);
  const hurt = (ch, charging) => { const S3 = arena([ch]); S3.p.inv = 0; S3.p.charging = charging; const h = S3.p.hp; S3.G.vm('hurtPlayer')(S3.p, 20, null); return h - S3.p.hp; };
  ok('葬劍士被動：蓄力時受傷 −30%（別的角色沒有）', hurt('great', 1) < hurt('great', 0) && hurt('blade', 1) === hurt('blade', 0), `蓄力 ${hurt('great', 1)} 沒蓄 ${hurt('great', 0)} 竊影者 ${hurt('blade', 1)}`);
  // 蓄力中自己電腦標 charging（送給房主）
  const S4 = arena(['great']); S4.Run.decks[1] = [S4.G.makeCard('bigcharge')]; S4.p.pile = []; let ch = 0; tick(S4, 20, () => { if (S4.p.charging) ch = 1; return { lmb: true, lmbP: true }; });
  ok('按住蓄力時自己電腦標「蓄力中」（房主照這個減傷）', ch === 1);
}

// ---------- 5h. 帶電：受到的傷害分給身邊也帶電的怪；沒帶電的、太遠的不分；分出去的不再分 ----------
{
  const S = arena(['blade']), { G } = S, K = G.CFG.STATUS.shock, hit = G.vm('hitEnemy');
  const a = foe(G, 800, 500), b = foe(G, 860, 500), c = foe(G, 800, 900), d = foe(G, 900, 500);
  for (const e of [a, b, c]) hit(e, 0, 1, { shock: 5 });
  hit(a, 50, 1, {});
  ok(`帶電：打一隻，旁邊 ${K.r} 內帶電的分到 ${K.share * 100}%（太遠的、沒帶電的不分）`, Math.round(dmgOf(b)) === Math.round(50 * K.share) && dmgOf(c) === 0 && dmgOf(d) === 0 && Math.round(dmgOf(a)) === 50, `打 ${dmgOf(a)} 旁邊 ${Math.round(dmgOf(b))} 遠 ${dmgOf(c)} 沒電 ${dmgOf(d)}`);
  ok('分出去的不再分回來（不會一直來回）', Math.round(dmgOf(a)) === 50);
  const S2 = arena(['blade']); S2.Run.decks[1] = [S2.G.makeCard('zap')]; S2.p.pile = []; const e = foe(S2.G, 650, 500); tick(S2, 20, i => ({ lmb: i === 0, lmbP: i === 0 }));
  tick(S2, Math.ceil((S2.G.CARDS.zap.shock + 0.2) * 60));
  ok('雷刃：打中的怪帶電，幾秒後退掉', e.shock === 0 && S2.W.stats[1].status.shock === 1, `${e.shock} ${S2.W.stats[1].status.shock}`);
}

// ---------- 5i. 武器範圍：大劍的近戰牌範圍都比短刀的大 ----------
{
  const G = loadGame(), reach = ch => G.CHARS[ch].pool.map(k => G.CARDS[k]).filter(d => d.shape === 'fan').map(d => d.range);
  const gs = reach('great'), dg = reach('blade');
  ok('葬劍士（大劍）的扇形牌範圍都比竊影者（短刀）的大', Math.min(...gs) > Math.max(...dg), `大劍最小 ${Math.min(...gs)} 短刀最大 ${Math.max(...dg)}`);
}

// ---------- 6. 多人：隊友在自己電腦翻的牌，房主用同一份牌組查得到、算得出傷害；亂送的代號不會壞 ----------
{
  const S = arena(['blade', 'blade']), { G, W, Run } = S, mate = W.players[1];
  const c = card(G, 'heavy'); Run.decks[2].push(c);
  const e = foe(G, mate.x + 60, mate.y);
  G.applyAct(mate, { k: 'hit', key: 'c' + c.u, ids: [e.id], a: 0 });
  ok('隊友的牌（重斬）：房主照隊友的牌組算傷害、上易傷', dmgOf(e) > 0 && e.vulnBy === 2, `傷害 ${Math.round(dmgOf(e))}，易傷 ${e.vuln}`);
  const c1 = Run.decks[1][0], d0 = dmgOf(e);
  G.applyAct(mate, { k: 'hit', key: 'c' + c1.u, ids: [e.id], a: 0 });
  ok('別人的牌編號不能拿來用', dmgOf(e) === d0 && G.moveDef(mate, 'c' + c1.u) === null);
  let crash = false;
  try { for (const k of ['', 'x', 'c999', 'bnope', 'c1.p9', null, 5]) G.applyAct(mate, { k: 'hit', key: k, ids: [e.id], a: 0 }); } catch (err) { crash = String(err); }
  ok('亂送的招式代號不會出錯', !crash, crash || '');
}

// 遠程比較安全，輸出要比近戰低、不破骷髏盾兵的盾
{
  const G = loadGame(), heavyMul = G.CFG.CARD.heavyMul;
  const ranged = id => { const k = G.CHARS[id].basic; return !!G.CARDS[k].shot || G.CARDS[k].shape === 'lob'; };   // 基本牌是射的、丟的＝遠程
  // 起始牌組照順序翻一輪：每秒傷害＝總傷害÷總出手間隔（重箭：一輪的最後一張 ×heavyMul）
  const startDps = id => { const L = [G.CHARS[id].basic, FIRST[id]].map(k => G.cardDef(G.makeCard(k))); let dmg = 0, t = 0; L.forEach((d, i) => { dmg += d.dmg * (d.dirs || [0]).length * (d.heavyshot && i === L.length - 1 ? heavyMul : 1); t += d.cancel; }); return dmg / t; };
  const R = G.CHAR_IDS.filter(ranged), pierce = R.flatMap(id => G.CHARS[id].pool.filter(k => G.cardDef(G.makeCard(k)).ignoreShield));
  ok('遠程角色的牌都不穿盾', R.length >= 2 && !pierce.length, `遠程：${R.join('、')}　穿盾的：${pierce.join('、') || '沒有'}`);
  const g = startDps('gunner'), b = startDps('blade');
  ok('盜墓遊俠起始牌組每秒傷害低於竊影者的七成', g < b * 0.7, `遊俠 ${g.toFixed(1)}、竊影者 ${b.toFixed(1)}`);
}

// 牌上的數字＝真的打出去的傷害：每一種加成（重箭、力量、連擊、甲擊）有／沒有，都拿牌上寫的跟實際打到怪扣的血比
{
  const realOf = (team, id, set) => {
    const S = arena([team]), c = S.G.vm('baseCard')(id); set(S.p, S.G);
    const shown = S.G.vm('realDmg')(c, S.p, true, null, undefined, [c]), base = S.G.vm('cardDef')(c, S.p.char).dmg, e = foe(S.G, 680, 500);
    return { shown, base, real: firstHit(S, c, e, 0) };
  };
  const CASES = [
    ['重箭（強弓自己一張＝這串最後一張）', 'gunner', 'aimshot', () => {}],
    ['力量 +2', 'blade', 'heavy', (p, G) => G.vm('giveStr')(p, 2, p.slot)],
    ['存了 3 層連擊', 'blade', 'heavy', p => { p.chain = 3; }],
    ['甲擊，身上 20 護甲', 'guard', 'crush', p => { p.armor = 20; }],
    ['什麼都沒有', 'blade', 'heavy', () => {}],
  ];
  for (const [name, team, id, set] of CASES) {
    const r = realOf(team, id, set), plain = name === '什麼都沒有';
    ok('牌上的數字跟真的一樣：' + name, r.shown === r.real && (plain ? r.shown === r.base : r.shown > r.base), `牌上 ${r.shown}、真的 ${r.real}、牌本身 ${r.base}`);
  }
}

// 電腦玩家估牌組：搭箭在齊射前面，一輪每秒比沒搭箭高
{ const G = loadGame(); G.CFG.CHAR = {}; G.CFG.CARD.moveMul = 1; for (const X of Object.values(G.vm('FIN_COLS'))) X.pct = [0]; G.worldStart([{ slot: 1, name: 'a', char: 'gunner' }]);   // 收尾另外測
  const own = id => card(G, id, G.CARDS[id].tr.slice()), lap = ids => { G.Run.decks[1] = ids.map(own); return G.vm('deckLap')(1); };
  const withN = lap(['nockcard', 'nockcard', 'volley', 'shot']), without = lap(['shot', 'volley', 'shot']);
  const V = G.CARDS.volley.dmg, Sd = G.CARDS.shot.dmg;
  ok('一輪：搭箭兩支給齊射，齊射算多 2×0.5 支', Math.abs(withN.dmg - (V * 2 + Sd)) < 0.01 && Math.abs(without.dmg - (V + 2 * Sd)) < 0.01, `有搭箭 ${withN.dmg}、沒有 ${without.dmg}`); }

// 爆擊：怪在破綻中（暈、自己出完招在喘、王收招）每一下都 ×CRIT.mul；波及不算；數字事件帶 cr
{ const S = arena(), { G, W } = S, M = 1.5; G.CFG.CRIT.mul = M;
  const hit = G.vm('hitEnemy'), fx = []; W.onFx = ev => { if (ev.k === 'num') fx.push(ev); };
  const lost = (e, f) => { const h = e.hp; f(); return Math.round((h - e.hp) * 10) / 10; };
  const a = foe(G, 900, 300), b = foe(G, 900, 700, 'mite', { stun: 0 });
  ok('爆擊：暈住的怪 ×1.5、沒暈的照原本', lost(a, () => hit(a, 10, 1)) === 10 * M && lost(b, () => hit(b, 10, 1)) === 10, `暈 ${a.maxhp - a.hp}、沒暈 ${b.maxhp - b.hp}`);
  ok('爆擊：數字事件帶 cr', fx.length === 2 && fx[0].cr === 1 && fx[1].cr === 0, JSON.stringify(fx.map(f => f.cr)));
  const c = foe(G, 900, 500, 'mite', { stun: 0 }), first = lost(c, () => hit(c, 10, 1, { stun: 1 })), second = lost(c, () => hit(c, 10, 1));
  ok('爆擊：打暈的那一下不算、暈了之後下一下算', first === 10 && second === 10 * M, `${first}、${second}`);
  ok('爆擊：波及（帶電分出去、碎冰）不算', lost(a, () => hit(a, 10, 1, { shared: 1, noStr: 1, ignoreShield: 1 })) === 10);
  const ch = foe(G, 1100, 300, 'charger', { stun: 0, st: 'rec', t: 0 }), cw = foe(G, 1100, 700, 'charger', { stun: 0, st: 'wind', t: 0 });
  ok('爆擊：屍甲蟲撲完在喘算、蓄力中不算', lost(ch, () => hit(ch, 10, 1)) === 10 * M && lost(cw, () => hit(cw, 10, 1)) === 10);
  const sh = foe(G, 1100, 500, 'shield', { stun: 0, st: 'rec', t: 0, a: 0 });
  ok('爆擊：沒標 gap 的怪收招不算（骷髏盾兵）', lost(sh, () => hit(sh, 10, 1, { ignoreShield: 1 })) === 10);
  G.vm('spawnBoss')('mother'); const B = W.boss; Object.assign(B, { hp: 5000, maxhp: 5000, cd: 1 });
  const walk = lost(B, () => hit(B, 10, 1)); B.m = { id: 'sweep', st: 'wind', t: 0 }; const wind = lost(B, () => hit(B, 10, 1)); B.m.st = 'rec'; const rec = lost(B, () => hit(B, 10, 1));
  ok('爆擊：王只有收招算，走動、蓄力不算', walk === 10 && wind === 10 && rec === 10 * M, `走動 ${walk}、蓄力 ${wind}、收招 ${rec}`);
  const o = foe(G, 1300, 300), os = [1, 1, 2, 1].map(s => lost(o, () => hit(o, 10, s)));
  ok('爆擊：破綻中每一下都算（自己連打、隊友）', os.every(v => v === 10 * M), os.join('、'));
  // 一開始就暈不到 stunMin 的不算；看一開始暈多久，不是看剩多久；隊友電腦（快照）看到的一樣
  { const g = G.vm('gapOf'), stag = G.vm('stagger'), mk = (sec, t = 'mite', o = {}) => { const e = foe(G, 1300, 700, t, Object.assign({ stun: 0 }, o)); stag(e, sec); return e; }, mn = G.CFG.CRIT.stunMin, a = mk(mn - 0.01), b = mk(mn), c = mk(1); c.stun = 0.1; const at = [a, b, c].map(e => (g(e) ? 1 : 0)).join('');
    stag(b, 0.05); stag(a, 1); ok('爆擊：暈不到 0.3 秒不算、剛好算；暈了 1 秒剩 0.1 還算；短的疊不掉長的', at === '011' && !!g(b) && !!g(a), at);
    const p = mk(0.15, 'charger', { st: 'rec', t: 0.2 }), q = mk(1, 'charger', { st: 'rec', t: 0.2 }), w = mk(0.15, 'charger', { st: 'wind', t: 0.2 }); ok('爆擊：喘著被點暈一下照樣喘完（破綻不斷），暈久的才換成暈；蓄力被點還是打斷', g(p).src === 'rec' && p.st === 'rec' && p.stun > 0 && g(q).src === 'stun' && q.st === 'move' && w.st === 'move' && !g(w), [p.st, q.st, w.st].join()); }
  ok('爆擊：會喘的怪', ['charger', 'leaper', 'spike', 'horn', 'butcher'].every(t => G.ENEMIES[t].gap && G.ENEMIES[t].rec > 0), '');
  // 王多喘一段：蟲母吐完酸液扇、鑽地巨蟲甩尾完站著喘；第 3 段連著出時第一招不喘
  { const end = (kind, id, phase, linked) => { const S = arena(), { G, W } = S; G.vm('spawnBoss')(kind); const b = W.boss; Object.assign(b, { armor: 0, x: 900, y: 500, phase, hp: b.maxhp * (phase === 3 ? 0.2 : 0.9) }); S.p.inv = 99; b.m = Object.assign({ id }, linked ? { linked: 1 } : null, G.BOSSES[kind].moves[id].start(b, S.p)); const m = b.m; let t = 0, rec = 0; while (b.m === m && t < 400) { S.p.hp = 999; G.vm('updateBoss')(DT); t++; if (b.m === m && G.vm('gapOf')(b)) rec++; } return Math.round(rec * DT * 10) / 10; };
    const r = [['mother', 'spit', 1], ['worm', 'slam', 1], ['mother', 'spit', 3], ['worm', 'slam', 3], ['mother', 'spit', 3, 1], ['worm', 'slam', 3, 1], ['worm', 'spikes', 1]].map(a => end(...a)); ok('王：酸液扇、甩尾打完喘 0.8 秒（破綻），第 3 段連著出只有第二招之後才喘，地刺不喘', r.join() === '0.8,0.8,0,0,0.8,0.8,0', r.join()); }
  const cs = W.stats[1].crit; ok('爆擊：統計分一般房／王戰、照來源', cs.room.crit > 0 && cs.room.src.stun > 0 && cs.room.src.rec > 0 && cs.boss.src.rest === 10 * M, JSON.stringify(cs)); }

// ---------- 招式牌＋強化牌（規則：docs/設計方向.md） ----------
{ const duo = () => { const G = loadGame(); G.CFG.CHAR = {}; G.CFG.CARD.moveMul = 1; G.worldStart([{ slot: 1, name: 'a', char: 'blade' }, { slot: 2, name: 'b', char: 'digger' }]); pickFirst(G); return G; };
  const G = duo(), { Run, CHARS } = G, B = G.CFG.BOOST, eatOf = G.vm('eatOf'), boostSum = G.vm('boostSum'), BOOSTS = G.vm('BOOSTS'), R = () => Run.rows[2], J = JSON.stringify;
  const row = s => s.split(' ').map(id => (id[0] === 'b' ? { u: id, k: 'b', id: 'again', lv: 1 } : { u: id, id: 'dig', tr: [] }));   // 小寫 b 開頭＝強化
  const eat = (s, ups = 0, right = '') => eatOf({ left: s ? row(s) : [], right: right ? row(right) : [], bag: [] }, ups);
  ok('強化：同一隊每個人都有', !!Run.rows[1] && !!Run.rows[2] && Run.decks[1].length === 2);
  ok('強化：開局只有一張基本牌，不帶強化、強化格 3', G.CHAR_IDS.every(ch => G.vm('startRows')(ch).left.map(c => c.id).join() === CHARS[ch].basic) && R().left.every(c => c.k !== 'b') && R().cap === 3, J(R().left.map(c => c.id)));
  { const f = eat('A b1 b2 C D b3'); ok('強化：緊跟在招式後面的才插在那張上', J(f.eat) === J({ A: ['b1', 'b2'], C: [], D: ['b3'], rmb: [] }) && J(f.to.b1) === '["A"]', J(f.eat)); }
  { const f = eat('b0 A b1 b2 b3 b4'); ok('強化：沒吃到的原因分已滿、沒招式', f.why.b4 === 'full' && f.why.b0 === 'loose' && !f.why.b1 && f.eat.A.length === B.eat, J(f.why)); }
  { const n = u => eat('', u, 'b1 b2 b3 b4 b5 b6 b7').eat.rmb.length; ok('強化：右鍵最多 3 張，每個右鍵升級 +1，最多 6', n(0) === 3 && n(1) === 4 && n(3) === 6 && n(5) === 6); }
  { const c = (id, lv) => ({ id, lv }), s = boostSum([c('again', 1), c('again', 2), c('fast', 3), c('fast', 1), c('pull', 1), c('pull', 2), c('vuln', 1), c('vuln', 1)]);
    ok('強化：疊加（再一次相加、快手有上限、吸引和破甲取最大）', s.again === 3 && s.fast === BOOSTS.fast.cap && s.pull === 150 && s.vuln === 2 && s.big === 0, J(s));
    ok('強化：右鍵用自己的數字', boostSum([c('fly', 1)], true).fly === 0.2 && boostSum([c('fly', 1)]).fly === 0.5); }

  // 排牌走 runOp（隊友送過來的也是這條）
  R().left = ['dig', 'spade', 'dig'].map(id => G.makeCard(id)); G.vm('syncDeck')(2);
  const op = o => G.runOp(2, o), mk = G.vm('makeBoost'), give = (id, lv) => { const c = mk(id, lv); R().bag.push(c); return c.u; }, [m1, m2, m3] = R().left.map(c => c.u), at = u => R().left.findIndex(c => c.u === u);
  const x1 = give('again', 1), x2 = give('again', 1), x3 = give('quake', 1), x4 = give('big', 1);
  ok('強化：從備用區插到招式上、放右鍵排', op({ k: 'place', u: x1, on: m1 }) && op({ k: 'place', u: x2, z: 'right', i: 0 }) && op({ k: 'place', u: x3, on: m2 }) && at(x1) === 1 && at(x3) === 3 && R().right[0].u === x2 && Run.decks[2].length === 3);
  ok('強化：兩排共用 3 格，滿了放不進去', !op({ k: 'place', u: x4, on: m3 }) && G.vm('rowsAfter')(R(), 'place', { u: x4, on: m3 }, 0).err === 'full' && R().bag.length === 1);
  Run.ups[2].push('pry');
  ok('強化：右鍵升級多一格，只有右鍵排能用', op({ k: 'place', u: x4, on: m3 }) && !op({ k: 'place', u: x2, on: m3 }) && op({ k: 'place', u: x4, z: 'right' }) && R().right.length === 2);
  const keep = J(R().left);
  ok('強化：合成：不同名、不同級、自己、滿級不行', !op({ k: 'merge', u: x3, v: x1 }) && !op({ k: 'merge', u: x1, v: x1 }) && !op({ k: 'merge', u: give('again', 2), v: x1 }) && !op({ k: 'merge', u: give('big', 3), v: give('big', 3) }) && J(R().left) === keep);
  ok('強化：兩張合成高一級，佔一格', op({ k: 'merge', u: x2, v: x1 }) && R().left[1].lv === 2 && R().right.length === 1 && R().right[0].u === x4);
  const spare = G.makeCard('stomp'); G.vm('gainCard')(2, spare);
  ok('強化：拿到的招式進備用區，左鍵排不變', R().bag.some(c => c.u === spare.u) && Run.decks[2].length === 3);
  ok('強化：備用區的招式換上場，插著的強化留給新的那張', op({ k: 'swap', u: spare.u, v: m1 }) && at(spare.u) === 0 && at(x1) === 1 && R().bag.some(c => c.u === m1));
  { const n0 = Run.decks[2].length, L0 = J(R().left);
    ok('強化：招式能插進左鍵排、拿回備用區（不限張數），不能放右鍵排；強化不能跟招式換', op({ k: 'place', u: m1, z: 'left', i: 0 }) && at(m1) === 0 && Run.decks[2].length === n0 + 1
      && op({ k: 'place', u: m1, z: 'bag' }) && J(R().left) === L0 && !op({ k: 'place', u: m1, z: 'right', i: 0 }) && !op({ k: 'swap', u: x1, v: spare.u }) && !op({ k: 'place', u: x1, z: 'cap', i: 0 }));
    const one = { left: [R().left[0], R().left[1]], right: [], bag: [], cap: 3 };
    ok('強化：左鍵排最後一張招式不能拿走（原因 last），強化可以', G.vm('rowsAfter')(one, 'place', { u: one.left[0].u, z: 'bag' }, 0).err === 'last' && !!G.vm('rowsAfter')(one, 'place', { u: one.left[1].u, z: 'bag' }, 0).rows); }
  ok('強化：沒有翻面、融合、排整副牌的操作', !G.RUN_OPS.flip && !G.RUN_OPS.fuse && !G.RUN_OPS.order);
  // 隊友那台：照廣播的資料算，跟房主一樣
  const M = duo(); M.Run.unpack(JSON.parse(J(Run.pack())));
  const all = g => J(['rmb', ...g.Run.decks[2].map(c => c.u)].map(u => g.vm('boostsOf')(2, u))), key = `c${spare.u}`;
  ok('強化：隊友的牌房主和隊友算出來一樣', all(G) === all(M) && /"again":[1-9]/.test(all(G)) && J(M.Run.rows) === J(Run.rows), all(G));
  ok('強化：隊友換上場的招式，房主查得到', J(G.moveDef(G.playerBySlot(2), key)) === J(M.moveDef(M.playerBySlot(2), key)) && G.moveDef(G.playerBySlot(2), key).dmg === G.CARDS.stomp.dmg); }

// ---------- 招式牌＋強化牌：左鍵效果（第 2 步） ----------
{ const J = JSON.stringify, K = loadGame().CFG.BOOST, V = id => loadGame().vm('BOOSTS')[id].v;
  // 左鍵排寫成「招式 強化@等級」（強化插在前面那張招式上）
  const make = (G, s) => s.split(' ').map(x => { const [b, lv] = x.split('@'); return lv ? G.vm('makeBoost')(b, +lv) : G.makeCard(b); });
  // 掘墓人單人、站 (600,500) 朝右；怪照 at 放（暈著不會走）；按住左鍵出 n 招，之後再跑 sec 秒。回傳每隻掉的血、每招出手的幀、招式在出的幀數
  const run = (s, at = [], o = {}) => {
    const S = arena(['digger']), { G, W, Run, p } = S, n = o.n || 1;
    Run.rows[1].left = make(G, s); G.vm('syncDeck')(1);
    const es = at.map(([x, y]) => foe(G, x, y)), st = W.stats[1], plays = () => Object.values(st.played).reduce((a, b) => a + b, 0), times = [];
    let busy = 0, i = 0;
    if (o.pre) o.pre(S);
    for (; i < 400 && plays() < n; i++) { if (o.each) o.each(S); tick(S, 1, () => ({ lmb: true, lmbP: true })); if (plays() > times.length) times.push(i); if (p.act) busy++; }
    for (let j = 0; j < (o.sec || 1) * 60; j++) { if (o.each) o.each(S); tick(S, 1); if (p.act) busy++; }
    return { G, W, p, es, times, busy, dmg: es.map(e => Math.round(dmgOf(e))), hit: es.filter(e => dmgOf(e) > 0).length };
  };
  const lv3 = (id, f) => [0, 1, 2, 3].map(lv => f(lv ? `dig ${id}@${lv}` : 'dig'));   // 沒有、1、2、3 級
  const diff = L => new Set(L.map(J)).size === L.length;
  const show = L => L.map(J).join(' → ');
  { const L = lv3('again', s => run(s, [[680, 500]]).dmg[0]), a = Math.round(22 * K.again);
    ok('強化左鍵：再一次 每級多打幾下，每下 60%', diff(L) && J(L) === J([0, 1, 2, 3].map(n => 22 + a * n)), show(L)); }
  { const at = [1.25, 1.65, 2.0].map(k => [600 + 84 * k + 5, 500]), L = lv3('big', s => run(s, at).hit);
    ok('強化左鍵：變大 每級打得更遠（站 1.25／1.65／2 倍遠的三隻）', diff(L) && J(L) === '[0,1,2,3]', show(L)); }
  { const L = lv3('quake', s => run(s, [[680, 500]]).dmg[0]), early = run('dig quake@1', [[680, 500]], { sec: K.quakeT * 0.6 }).dmg[0];
    ok('強化左鍵：裂地 過一下在打中的地方再炸一次', diff(L) && J(L) === J([0, 0.5, 0.8, 1.2].map(v => 22 + Math.round(22 * v))) && early === 22, `${show(L)}；炸之前 ${early}`); }
  { const at = V('pull').map(v => [650, 500 + v * 0.85]), L = lv3('pull', s => run(s, at).hit);
    ok('強化左鍵：吸引 每級把更遠的吸過來打到', diff(L) && J(L) === '[0,1,2,3]', show(L)); }
  { const L = lv3('fly', s => run(s, [[680, 500], [770, 500]]).dmg);
    ok('強化左鍵：擊飛 打中的飛出去撞到後面那隻，兩隻都受傷', diff(L) && L[0][1] === 0 && [1, 2, 3].every(i => L[i][1] === Math.round(22 * V('fly')[i - 1]) && L[i][0] === 22 + L[i][1]), show(L));
    const b = run('dig fly@1', [[680, 500]]);
    ok('強化左鍵：擊飛 打飛的怪往外飛', b.es[0].x > 760, `x ${Math.round(b.es[0].x)}`);
    const boss = s => { let B; run(s, [], { pre: S => { S.G.vm('spawnBoss')('mother'); B = S.W.boss; }, each: () => Object.assign(B, { x: 700, y: 500, hp: Math.max(B.hp, 1000), cd: 99 }) }); return Math.round(B.taken || 0); };
    const b0 = boss('dig'), b1 = boss('dig fly@1');
    ok('強化左鍵：擊飛 王推不動，直接吃撞的傷害', b1 - b0 === Math.round(22 * V('fly')[0]), `${b0} → ${b1}`); }
  { const L = lv3('fast', s => run(s, [[680, 500]]).busy);
    ok('強化左鍵：快手 整招變快', diff(L) && L[0] > L[1] && L[1] > L[2] && L[2] > L[3], show(L)); }
  { const L = lv3('vuln', s => { const e = run(s, [[680, 500]], { sec: 0.5 }).es[0]; return Math.round(e.vuln); });
    ok('強化左鍵：破甲 打中上易傷（秒數照等級）', diff(L) && L[0] === 0 && L[3] > L[2] && L[2] > L[1], show(L)); }
  { const L = lv3('guard', s => run(s, [[680, 500]]).p.armor), miss = run('dig guard@3', []).p.armor;
    ok('強化左鍵：護身 打中拿護甲，一招只給一次', diff(L) && J(L) === J([0, ...V('guard')]) && miss === 0, `${show(L)}；打空 ${miss}`);
    const two = run('dig again@2 guard@1', [[680, 500]]).p.armor;
    ok('強化左鍵：護身 再一次的那幾下不另外給', two === V('guard')[0], String(two)); }
  // 沒排在左鍵排的招式不吃強化
  { const S = arena(['digger']); S.Run.decks[1] = [card(S.G, 'dig')]; const d = S.G.moveDef(S.p, 'c' + S.Run.decks[1][0].u);
    ok('強化左鍵：沒排在左鍵排的招式不吃強化', d.parts.length === 0 && !d.bk); }
  // 隊友：訊息照網路送（轉成 JSON），房主照代號查得到每一段；畫面的事件帶得到隊友那邊
  { const S = arena(['blade', 'digger']), { G, W, Run } = S, q = W.players[1], applyAct = G.vm('applyAct'), sent = [], local = [], fx = [];
    Run.rows[2].left = make(G, 'dig again@1 quake@1 pull@1'); G.vm('syncDeck')(2);
    W.report = (p, m) => { sent.push(m.f || m.k); applyAct(p, JSON.parse(J(m))); }; W.onLocalFx = ev => local.push(ev); W.onFx = ev => fx.push(ev);
    Object.assign(q, { x: 600, y: 500, aim: 0 }); W.players[0].x = 300;
    const e = foe(G, 680, 500), far = foe(G, 650, 580);
    for (let i = 0; i < 120; i++) { G.stepPlayer(q, { mx: 0, my: 0, lmb: i < 5, lmbP: i < 5, aim: 0, ax: 800, ay: 500 }, DT); G.worldUpdate(DT); }
    const M = loadGame(); M.CFG.CHAR = {}; M.CFG.CARD.moveMul = 1; M.CFG.FINISH.aa.max = 1; M.worldStart([{ slot: 1, name: 'a', char: 'blade' }, { slot: 2, name: 'b', char: 'digger' }]); M.Run.unpack(JSON.parse(J(Run.pack())));
    const u = Run.decks[2][0].u, keys = [`c${u}`, `c${u}.p0`, `c${u}.q`, `c${u}.p0.q`], same = keys.every(k => G.moveDef(q, k) && J(G.moveDef(q, k)) === J(M.moveDef(M.playerBySlot(2), k)));
    ok('強化左鍵：隊友的再一次、裂地，房主和隊友查到的一樣', same, keys.join(' '));
    ok('強化左鍵：隊友的吸引、裂地打得到（訊息走網路格式）', sent.includes('pull') && dmgOf(far) > 0 && dmgOf(e) === 22 + Math.round(22 * K.again) + Math.round(22 * 0.5) + Math.round(Math.round(22 * K.again) * 0.5), `${sent.join(',')}；${Math.round(dmgOf(e))}／${Math.round(dmgOf(far))}`);
    ok('強化左鍵：隊友看得到裂地、吸引（裂地照出招轉送、吸引房主廣播）', local.some(ev => ev.k === 'act' && /\.q$/.test(ev.key) && ev.at) && fx.some(ev => ev.k === 'pull' && ev.s === 2 && ev.r === V('pull')[0])); }
}

// ---------- 招式牌＋強化牌：右鍵效果（第 3 步） ----------
// 掘墓人站 (600,500) 朝右：鏟起 650 那隻、第 10 幀拋出去，撞到 830 那隻（落地約在 809）
{ const J = JSON.stringify, K = loadGame().CFG.BOOST, RW = 30 * K.rmbMul.digger, P = loadGame().CHARS.digger.rmb.pryDmg * K.rmbMul.digger, RV = id => { const b = loadGame().vm('BOOSTS')[id]; return b.rv || b.v; };
  const make = (G, s) => s.split(' ').map(x => { const [b, lv] = x.split('@'); return G.vm('makeBoost')(b, +lv); });
  const LX = 809;
  const rrun = (right, at, o = {}) => {
    const S = arena(['digger']), { G, Run, p } = S;
    Run.rows[1].right = right ? make(G, right) : [];
    if (o.ups) Run.ups[1] = o.ups;
    const es = at.map(([x, y]) => foe(G, x, y));
    if (o.pre) o.pre(S, es);
    let cd = null; const x0 = es.map(e => [e.x, e.y]);
    for (let i = 0; i < (o.sec || 2) * 60; i++) { if (o.each) o.each(S, i); tick(S, 1, () => ({ rmb: i === 0 || i === 10 })); if (i === 0) cd = p.cd; }
    return { S, p, es, cd, x0, dmg: es.map(e => Math.round(dmgOf(e))) };
  };
  const lv3 = (id, f) => [0, 1, 2, 3].map(lv => f(lv ? `${id}@${lv}` : ''));
  const diff = L => new Set(L.map(J)).size === L.length, show = L => L.map(J).join(' → ');
  const T = [[650, 500], [830, 500]];
  { const L = lv3('again', s => rrun(s, T).dmg[1]);
    ok(`強化右鍵：再一次 落地彈起再砸，每下 ${K.again * 100}%（掘墓人右鍵傷害 ×${K.rmbMul.digger}）`, diff(L) && J(L) === J([0, 1, 2, 3].map(n => RW + RW * K.again * n)), show(L)); }
  { const ys = [0.2, 0.6, 0.95].map(k => Math.round(K.landR * (1 + k) + 10 - 3)), L = lv3('big', s => rrun(s, [...T, ...ys.map(d => [LX, 500 + d])]).dmg.slice(2).filter(v => v > 0).length);
    ok('強化右鍵：變大 落地連旁邊一圈一起打，圈越來越大', diff(L) && J(L) === '[0,1,2,3]', show(L)); }
  { const L = lv3('quake', s => rrun(s, T).dmg[1]), early = rrun('quake@1', T, { sec: 0.5 }).dmg[1];
    ok('強化右鍵：裂地 落地的地方過一下再炸', diff(L) && J(L) === J([0, 0.5, 0.8, 1.2].map(v => Math.round(RW + RW * v))) && early === RW, `${show(L)}；炸之前 ${early}`); }
  { const ds = RV('pull').map(v => Math.round(v * 0.85)), L = lv3('pull', s => { const r = rrun(s, [...T, ...ds.map(d => [LX, 500 + d])], { sec: 0.6 }); return r.es.slice(2).map((e, i) => (Math.hypot(e.x - r.x0[i + 2][0], e.y - r.x0[i + 2][1]) > 30 ? (r.dmg[i + 2] ? 'x' : 1) : 0)); });
    ok('強化右鍵：吸引 落地把旁邊的怪吸過去，吸來的這一下打不到', diff(L) && J(L.map(a => a.filter(v => v === 1).length)) === '[0,1,2,3]', show(L)); }
  { const L = lv3('fly', s => rrun(s, [...T, [1000, 500]]).dmg[2]);
    ok('強化右鍵：擊飛 撞完繼續飛，再撞到的照等級', diff(L) && J(L) === J([0, ...RV('fly').map(v => Math.round(RW * v))]), show(L)); }
  { const L = lv3('fast', s => +rrun(s, T, { sec: 0.1 }).cd.toFixed(2));
    ok('強化右鍵：快手 右鍵冷卻變短', diff(L) && J(L) === J([0, ...RV('fast')].map(v => +(6 * (1 - v)).toFixed(2))), show(L)); }
  { const L = lv3('vuln', s => Math.round(rrun(s, T, { sec: 0.5 }).es[1].vuln));
    ok('強化右鍵：破甲 撞到的上易傷', diff(L) && L[0] === 0 && L[3] > L[2] && L[2] > L[1], show(L)); }
  { const L = lv3('guard', s => rrun(s, T, { sec: 0.2 }).p.armor);
    ok('強化右鍵：護身 鏟起時拿護甲', diff(L) && J(L) === J([0, ...RV('guard')]), show(L)); }
  // 右鍵升級
  { const kill = ups => { const r = rrun('', T, { ups, pre: (S, es) => { es[1].hp = 20; } }); return +r.p.cd.toFixed(1); };
    const a = kill([]), b = kill(['flingchain']);
    ok('右鍵升級：連拋 拋出去的撞死了，右鍵馬上好', a > 3 && b === 0, `${a} → ${b}`);
    const push = ups => Math.round(rrun('', T, { ups, sec: 0.6 }).es[1].x), c = push([]), d = push(['knockon']);
    ok('右鍵升級：撞飛 被拋中的也一起飛出去', d - c > 80, `${c} → ${d}`); }
  { // 王：鏟子插上，再按撬
    const pry = lv => { let B; rrun(lv ? `again@${lv}` : '', [], { sec: 4, pre: S => { S.G.vm('spawnBoss')('mother'); B = S.W.boss; }, each: () => Object.assign(B, { x: 690, y: 500, hp: Math.max(B.hp, 3000), cd: 99 }) }); return [Math.round(B.taken || 0), B.dz]; };
    const L = [0, 1, 2, 3].map(pry), Z = loadGame().CHARS.digger.rmb.dz;
    ok('強化右鍵：再一次 王多撬幾下，暈條每多一下漲一半', diff(L.map(x => x[0])) && J(L.map(x => x[0])) === J([0, 1, 2, 3].map(n => P + P * K.again * n)) && J(L.map(x => x[1])) === J([0, 1, 2, 3].map(n => Z + Z * n / 2)), show(L)); }
  // 隊友：拋出去的落地在房主算，強化照 Run.rows 查
  { const S = arena(['blade', 'digger']), { G, W, Run } = S, q = W.players[1], applyAct = G.vm('applyAct');
    Run.rows[2].right = make(G, 'again@1'); W.report = (p, m) => applyAct(p, JSON.parse(J(m)));
    Object.assign(q, { x: 600, y: 500, aim: 0 }); W.players[0].x = 300;
    const es = T.map(([x, y]) => foe(G, x, y));
    for (let i = 0; i < 120; i++) { G.stepPlayer(q, { mx: 0, my: 0, rmb: i === 0 || i === 10, aim: 0, ax: 800, ay: 500 }, DT); G.worldUpdate(DT); }
    ok('強化右鍵：隊友的右鍵強化，房主照樣做', Math.round(dmgOf(es[1])) === RW + RW * K.again, String(Math.round(dmgOf(es[1])))); }
}

// ---------- 招式牌＋強化牌：掘墓人以外的右鍵（第 7 步，右鍵結束的地方炸：sim.js rmbBurst） ----------
// 葬劍士跳劈跳到 (800,500)，那裡站一隻
{ const K = loadGame().CFG.BOOST, BD = K.burst.dmg.leap * (K.rmbMul.great || 1);
  const jump = (right, o = {}) => {
    const S = arena([o.ch || 'great']), { G, Run, p } = S;
    Run.rows[1].right = right ? right.split(' ').map(x => { const [b, lv] = x.split('@'); return G.vm('makeBoost')(b, +lv); }) : [];
    const es = (o.at || [[800, 500]]).map(([x, y]) => foe(G, x, y));
    tick(S, (o.sec || 1.5) * 60, i => ({ rmb: i === 0 }));
    return { p, es, dmg: es.map(e => Math.round(dmgOf(e))) };
  };
  const base = jump('').dmg[0];
  ok('右鍵炸：沒有強化就只有跳劈本身', base > 0 && base === Math.round(24 * (K.rmbMul.great || 1)), String(base));
  const ag = jump('again@2').dmg[0], qk = jump('quake@1').dmg[0], qe = jump('quake@1', { sec: 0.5 }).dmg[0];
  ok('右鍵炸：再一次 落地的地方再砸幾下', ag - base === Math.round(2 * BD * K.again), `${base} → ${ag}`);
  ok('右鍵炸：裂地 過一下再炸', qk - base === Math.round(BD * 0.5) && qe === base, `${base} → ${qk}（炸之前 ${qe}）`);
  const fl = jump('fly@1', { sec: 0.8 }); ok('右鍵炸：擊飛 旁邊的怪被炸飛', Math.hypot(fl.es[0].x - 800, fl.es[0].y - 500) > 60, `${Math.round(fl.es[0].x)},${Math.round(fl.es[0].y)}`);
  const pl = jump('pull@1', { at: [[800, 500], [800, 585]], sec: 0.6 }); ok('右鍵炸：吸引 把旁邊的怪吸過來', Math.hypot(pl.es[1].x - 800, pl.es[1].y - 500) < 40, `${Math.round(pl.es[1].x)},${Math.round(pl.es[1].y)}`);
  ok('右鍵炸：護身 右鍵時拿護甲', jump('guard@1').p.armor === 3, String(jump('guard@1').p.armor));
  const al = jump('guard@1', { ch: 'alch' }); ok('右鍵炸：引爆（施法的右鍵）也會炸', al.p.armor === 3, String(al.p.armor));
  const dg = jump('guard@1', { ch: 'digger' }); ok('右鍵炸：掘墓人的鏟起不走這個（照落地）', dg.p.armor !== 3 || !!dg.es[0].held, String(dg.p.armor)); }

// ---------- 角色倍率（CFG.CHAR）：左鍵牌的傷害、毒、引爆每層照表；沒寫的角色不變；房主查隊友的牌也一樣 ----------
{ const S = arena(['alch', 'guard'], G => { G.CFG.CHAR = { alch: { dmg: 1.5 } }; }), { G, W, Run } = S, [pa, pg] = W.players;
  const va = card(G, 'vial'), vg = card(G, 'vial'); va.u = 901; vg.u = 902; Run.decks[1] = [va]; Run.decks[2] = [vg];
  const B = G.CARDS.vial, A = G.moveDef(pa, 'c901'), N = G.moveDef(pg, 'c902'), J = JSON.stringify;
  ok('角色倍率：表裡的角色牌的傷害、毒照倍率', A.dmg === Math.round(B.dmg * 1.5) && A.poison === Math.round(B.poison * 1.5), `${A.dmg}／${A.poison}`);
  ok('角色倍率：沒寫的角色不變', N.dmg === B.dmg && N.poison === B.poison, `${N.dmg}／${N.poison}`);
  ok('角色倍率：牌上寫的跟出招一樣', G.cardText(va, 'alch').includes(`傷害 ${A.dmg}`) && G.cardText(va, 'alch').includes(`中毒 +${A.poison}`), G.cardText(va, 'alch'));
  ok('角色倍率：房主用隊友的 slot 查出來跟隊友自己算的一樣', J(G.moveDef({ slot: 1 }, 'c901')) === J(A));
  ok('角色倍率：引爆每層照倍率', G.vm('rmbDef')(pa).per === G.CHARS.alch.rmb.per * 1.5, String(G.vm('rmbDef')(pa).per));
  ok('血量上限就是 chars.js 寫的（CHAR 不再加減）', pa.maxhp === G.CHARS.alch.hp && pa.hp === pa.maxhp && pg.maxhp === G.CHARS.guard.hp && Object.values(loadGame().CFG.CHAR).every(c => c.hp == null), `${pa.maxhp} ${pg.maxhp}`);
  G.CFG.CHAR = {}; G.CFG.CARD.moveMul = 1; const Z = G.moveDef(pa, 'c901');
  ok('角色倍率：表拿掉就回到原本的', Z.dmg === B.dmg && Z.poison === B.poison && G.vm('rmbDef')(pa).per === G.CHARS.alch.rmb.per, `${Z.dmg}`); }

// ---------- 同色連成一串，打完放收尾（js/finish.js） ----------
{ const J = JSON.stringify, F = loadGame().CFG.FINISH, WALL = loadGame().vm('A').w;
  // 左鍵排寫成「zap zap+again@1」（+ 後面是插在上面的強化）；按住左鍵到打完一輪，回傳每隻掉的血、放了哪些收尾
  // 串只算不同的招：同一個名字寫第二次＝一張數字一樣的分身（zap_2），排得出 2 種；same＝真的同一招
  const row = (G, s, same) => s.split(' ').flatMap((x, i, L) => { const [id0, ...b] = x.split('+'), k = same ? 0 : L.slice(0, i).filter(y => y.split('+')[0] === id0).length, id = k ? `${id0}_${k + 1}` : id0;
    if (k && !G.CARDS[id]) { G.CARDS[id] = G.CARDS[id0]; if (G.vm('CARD_COL')[id0]) G.vm('CARD_COL')[id] = G.vm('CARD_COL')[id0]; } return [card(G, id), ...b.map(q => { const [k, lv] = q.split('@'); return G.vm('makeBoost')(k, +lv); })]; });
  const lap = (ch, s, o = {}) => {
    const S = arena(o.net ? ['blade', ch] : [ch], G => { if (o.aa) G.CFG.FINISH.aa.max = F.aa.max; if (o.low) G.CFG.FINISH.low = o.low; if (o.zero) for (const X of Object.values(G.vm('FIN_COLS'))) X.pct = [0]; }), { G, W, Run } = S, p = W.players[o.net ? 1 : 0], log = [];
    Run.rows[p.slot].left = row(G, s, o.same || o.aa); G.vm('syncDeck')(p.slot); if (o.net) { S.W.players[0].x = 200; const A = G.vm('applyAct'); W.report = (q, m) => { if (m.k === 'play') log.push(m.key); A(q, JSON.parse(J(m))); }; }
    else { const A = G.vm('applyAct'); W.report = (q, m) => { if (m.k === 'play') log.push(m.key); A(q, m); }; }
    Object.assign(p, { x: 600, y: 500 }, o.at); const es = (o.es || [[650, 500]]).map(([x, y]) => foe(G, x, y)), n = Run.decks[p.slot].length, inv = []; let c0 = 0, t = 0, from = null, to = null, one = [];
    for (let i = 0; i < 600; i++) {
      const c = log.filter(k => k[0] === 'c').length, fin = log.some(k => k[0] === 'f');
      if (o.each) o.each(S, p, i, c);
      if (!fin && !o.free) es.forEach((e, j) => { [e.x, e.y] = (o.es || [[650, 500]])[j]; e.kx = e.ky = 0; });
      const press = c < (o.n || n) && !(o.hold && o.hold(c, i));
      if (!fin) { from = [p.x, p.y]; one = es.map(dmgOf); }
      G.stepPlayer(p, Object.assign({ mx: 0, my: 0, lmb: press, lmbP: press, aim: 0, ax: p.x + 200, ay: p.y }, o.inp && o.inp(c, i)), DT); G.worldUpdate(DT);
      if (fin) { inv.push(p.dInv > 0); if (++t > 90) break; } to = [p.x, p.y];
    }
    return { S, p, es, log, fin: log.filter(k => k[0] === 'f').length, before: one, dmg: es.map(dmgOf), from, to, inv, st: W.stats[p.slot] };
  };
  const near = (a, b, t = 1.01) => Math.abs(a - b) <= t;
  { const G = loadGame(), C = G.vm('CARD_COL'), miss = G.CHAR_IDS.flatMap(c => G.CHARS[c].pool.filter(id => (id === G.CHARS[c].basic) === !!C[id]));
    ok('收尾：每張招式一色、基本牌沒有', !miss.length && Object.keys(C).every(id => G.CARDS[id]), miss.join()); }
  { const G = loadGame(), R = s => G.vm('finRuns')(s.split(' ').map((id, u) => ({ id, u }))).map(r => r.c + r.n).join();
    ok('收尾：2 種同色才算一串，異色切斷、基本牌不切斷也不算，排尾不接排頭', R('zap upper') === 'R2' && R('zap whirl upper') === '' && R('zap dagger upper') === 'R2' && R('dagger dagger') === '' && R('zap upper toss whirl thrust') === 'R2,Y3' && R('zap toss whirl upper') === 'Y2');
    ok('收尾：同一招重複不斷串、不多算一種', R('zap zap zap zap zap') === '' && R('zap zap upper') === 'R2' && R('zap upper zap storm') === 'R3');
    const v = lap('blade', 'zap zap', { same: 1 }), w = lap('blade', 'zap zap upper', { same: 1 }); ok('收尾：同一招 2 張不放收尾；兩種 3 張，3 張的傷害都算進去 ×30%', v.fin === 0 && w.fin === 1 && near(w.dmg[0] - w.before[0], w.before[0] * G.vm('FIN_COLS').R.pct[0]), `${v.log} ${w.before}→${w.dmg}`); }
  // 有／沒有
  const a = lap('blade', 'zap zap'), z = lap('blade', 'zap zap', { zero: 1 });
  ok('收尾：打完兩張馬上出一次，比例 0 就沒有', a.fin === 1 && z.fin === 0 && a.dmg[0] > z.dmg[0], `${a.dmg} / ${z.dmg}`);
  const PC = loadGame().vm('FIN_COLS'), pct = (n, id, c) => { const r = lap('blade', Array(n).fill(id).join(' ')); return { r, got: r.dmg[0] - r.before[0], want: r.before[0] * PC[c].pct[Math.min(n - 2, PC[c].pct.length - 1)] }; };
  for (const [n, id, c] of [[2, 'zap', 'R'], [3, 'zap', 'R'], [4, 'zap', 'R'], [5, 'zap', 'R'], [2, 'swat', 'B'], [3, 'swat', 'B']]) { const q = pct(n, id, c); ok(`收尾：${PC[c].cn} ${n} 種＝這串傷害的 ${Math.round(PC[c].pct[Math.min(n - 2, PC[c].pct.length - 1)] * 100)}%`, near(q.got, q.want), `${q.got} 要 ${q.want}`); }
  // 三種
  const red = lap('great', 'allin allin', { es: [[640, 500], [655, 520]] }); ok('收尾：紅砸只打最近一隻', red.dmg[0] > red.before[0] && red.dmg[1] === red.before[1], J([red.before, red.dmg]));
  const yel = lap('medic', 'scan scan', { es: [[650, 500], [555, 500], [600, 590], [600, 690]] }), hit = yel.dmg.map((d, i) => d > yel.before[i]);
  ok('收尾：黃掃打身邊一圈（半徑 110），外面打不到', hit[1] && hit[2] && !hit[3], J(hit));
  // 衝完怪被擊退會擠到人，多走十幾格
  const blu = lap('medic', 'loadstaff loadstaff', { es: [[650, 500], [740, 500], [600, 600]] }), bh = blu.dmg.map((d, i) => d > blu.before[i]), go = blu.to[0] - blu.from[0];
  ok('收尾：藍衝 160，一路都打到、旁邊的打不到', near(go, F.dash, 18) && bh[0] && bh[1] && !bh[2], `${Math.round(go)} ${J(bh)}`);
  ok('收尾：藍衝的時候無敵、不用衝刺次數', blu.inv.slice(0, 8).every(Boolean) && !(blu.p.dashCd > 0), J(blu.inv.slice(0, 12)));
  { const W0 = lap('medic', 'loadstaff loadstaff', { at: { x: WALL - 90, y: 500 }, es: [[WALL - 40, 500]] }); ok('收尾：藍衝撞牆停在牆前，照樣有傷害', W0.fin === 1 && W0.dmg[0] > W0.before[0] && W0.to[0] - W0.from[0] < 95 && W0.to[0] < WALL, `${W0.from} → ${W0.to}`); }
  // 斷掉
  ok('收尾：中間停手不會斷', lap('blade', 'zap zap', { hold: (c, i) => c === 1 && i < 200 }).fin === 1);
  { let d = 0; const r = lap('blade', 'zap zap zap', { inp: c => (c === 1 && !d ? (d = 1, { dash: true, mx: 0, my: 1 }) : {}), free: 1 }); ok('收尾：中間衝刺不會斷', d === 1 && r.fin === 1, r.log.join()); }
  ok('收尾：倒地就作廢', lap('blade', 'zap zap', { each: (S, p, i, c) => { if (c === 2) p.down = true; } }).fin === 0);
  // 帶最後一張的狀態、強化
  { const G = loadGame(), id = G.CHARS.blade.pool.find(i => G.vm('CARD_COL')[i] === 'R' && G.CARDS[i].shock), k = (s, u) => { const S = arena(['blade']); S.Run.rows[1].left = row(S.G, s); S.G.vm('syncDeck')(1); return S.G.vm('finDef')(1, 'blade', S.Run.decks[1][u].u, 100); };
    const st = (ch, a, b, f) => { const X = arena([ch]); X.Run.rows[1].left = row(X.G, `${a} ${b}`); X.G.vm('syncDeck')(1); return X.G.vm('finDef')(1, ch, X.Run.decks[1][1].u, 100)[f] || 0; }; ok('收尾：帶這串最後一張的狀態', st('great', 'allin', 'heavy', 'vuln') > 0 && st('great', 'heavy', 'allin', 'vuln') === 0);
    ok('招式牌都乘 moveMul，基本牌不乘', (() => { const f = id => G.vm('cardDef')({ id, tr: [] }).dmg, b = id => G.CARDS[id].dmg; return f('spade') === Math.round(b('spade') * G.CFG.CARD.moveMul) && f('dig') === b('dig'); })());
    ok('顏色倍率：CHAR 的 col 乘那個顏色的牌，別色和沒給角色的不變', (() => { const C = G.CFG.CHAR.digger, f = (id, ch) => G.vm('cardDef')({ id, tr: [] }, ch).dmg, m = (C.dmg || 1) * G.CFG.CARD.moveMul, b = id => G.CARDS[id].dmg; return f('spade', 'digger') === Math.round(b('spade') * m * C.col.R) && f('stomp', 'digger') === Math.round(b('stomp') * m * C.col.Y) && C.col.Y !== C.col.R; })());
    ok('重箭：只有這串最後一張兩倍（自己一張也算），畫面寫的跟打出去的一樣', (() => { const X = arena(['gunner']), hv = r => { X.Run.rows[1].left = row(X.G, r, 1); X.G.vm('syncDeck')(1); X.p.pile = []; return X.G.vm('peekCards')(X.p, X.Run.decks[1].length).map(q => [q.card.id === 'aimshot' ? (q.hv ? 1 : 0) : '-', X.G.vm('realDmg')(q.card, X.p) === X.G.moveDef(X.p, q.key).dmg ? '' : '不一樣'].join('')).join(); }; const r = [hv('shot aimshot'), hv('aimshot aimshot'), hv('aimshot shot aimshot')]; return r[0].endsWith('1') && r[1] === '0,1' && r[2].startsWith('0') && r[2].endsWith('1') && !r.join().includes('不一樣'); })());
    // 收尾傷害最少＝基本牌打一下：整串打空也一樣、厚葬第二次六成；祕術師疊毒的那色照舊沒有傷害；打得多的照比例，不多補
    { const bad = [], C = G.vm('CARD_COL'), KIT = G.vm('FIN_KIT'); for (const ch of G.CHAR_IDS) for (const c of ['R', 'B', 'Y']) {
        const X = arena([ch], G => { G.CFG.FINISH.low = 1; }), ids = G.CHARS[ch].pool.filter(i => C[i] === c), D = X.G.vm('finDef'), low = X.G.vm('baseHit')(X.p), P = X.G.vm('finPct')(2, c); X.Run.rows[1].left = ids.slice(0, 2).map(i => card(X.G, i)); X.G.vm('syncDeck')(1); const u = X.Run.decks[1][1].u, f = (S, h) => (D(1, ch, u, S, 0, null, null, 0, h) || {}).dmg;
        const got = [f(undefined), f(10), f(1000), f(10, 1)], want = KIT[ch][c].tox ? [0, 0, 0, 0] : [low, low, Math.round(1000 * P), Math.round(low * 0.6)]; if (!(low > 0) || J(got) !== J(want)) bad.push(`${ch}${c} ${got}／要 ${want}`); }
      ok('收尾最少＝基本牌打一下：七個角色三色，打空、打很少、厚葬第二次六成；疊毒的不補', !bad.length, bad.join('　')); }
    { const v = lap('blade', 'zap zap', { low: 1, es: [[900, 500]], each: (S, p, i, c) => { if (c === 2 && !S.mv) S.mv = i; if (S.mv && i > S.mv + 12) { Object.assign(S.W.enemies[0], { x: 660, y: 500 }); } } }); ok('收尾最少：整串打空，收尾還是打一下基本牌', v.fin === 1 && !v.before[0] && v.dmg[0] > 0, J([v.before, v.dmg, v.S.G.vm('baseHit')(v.p)])); }
    ok('收尾：只有最後一張有收尾', k('upper upper', 0) === null && k('upper upper', 1).dmg === Math.round(100 * G.vm('FIN_COLS').R.pct[0])); }
  { const b = lap('blade', 'zap zap+again@1'), c = lap('blade', 'zap+again@1 zap'); ok('收尾：吃到插在最後一張的強化，插在前面的不算', b.log.length === 3 && b.p.slot === 1 && b.S.G.vm('finDef')(1, 'blade', b.S.Run.decks[1][1].u, 100).parts.length === 1 && c.S.G.vm('finDef')(1, 'blade', c.S.Run.decks[1][1].u, 100).parts.length === 0); }
  // 裂地晚炸的不算進這串；瓶子等落地才出收尾；毒＝層數×引爆每層
  { const q = lap('blade', 'stepcut stepcut+quake@1'), z0 = lap('blade', 'stepcut stepcut'); ok('收尾：裂地晚炸的不算進這串', q.p.finS[1].sum === z0.p.finS[1].sum, `${q.p.finS[1].sum} / ${z0.p.finS[1].sum}`); }
  { let last = 0, go = 0; const v = lap('alch', 'bigvial bigvial', { es: [[850, 500], [900, 560], [650, 500]], inp: () => ({ ax: 850 }), each: (S, p, i, c) => { if (!go && S.W.lobs.length) last = i; if (!go && p.act && /^f/.test(p.act.key)) go = i; } });
    const s = v.p.finS[1], d = v.S.G.moveDef(v.p, 'c' + v.S.Run.decks[1][0].u), k = d.poison, P = n => n * v.S.G.vm('finPoison')(v.p);
    ok('收尾：瓶子落地了才出收尾', go > last && go - last < 12, `最後一瓶落地 ${last}、出 ${go}`);
    ok('收尾：毒＝上了幾層×引爆每層的傷害，算進這串', k > 0 && P(1) === v.S.G.moveDef(v.p, 'rmb').per && s.sum >= 2 * d.dmg + 2 * P(k) && s.sum <= 2 * d.dmg * v.S.G.CFG.CRIT.mul + P(2 * k), `${s.sum}（一瓶 ${d.dmg} 傷害、${k} 層）`);
    ok('收尾：黃掃打在瓶子落點，不是自己身邊', v.dmg[0] > v.before[0] && v.dmg[1] > v.before[1] && v.dmg[2] === v.before[2], J([v.before, v.dmg])); }
  { const v = lap('gunner', 'aimshot aimshot', { es: [[900, 500], [660, 560]] }); ok('收尾：紅砸打在箭打中的那隻', v.fin === 1 && v.dmg[0] > v.before[0] && v.dmg[1] === v.before[1], J([v.before, v.dmg])); }
  { const v = lap('gunner', 'aimshot aimshot', { es: [[900, 500]], net: 1 }); ok('收尾：隊友打在遠處的，房主照樣算得到', v.fin === 1 && v.dmg[0] > v.before[0]); }
  { const S0 = lap('blade', 'zap zap', { zero: 1 }); ok('收尾：比例 0 就不出收尾', S0.fin === 0); }
  // 要打的那隻死了：改打 150 內最近的一隻，沒有才打原地
  { const kill = (S, p, i, c) => { const D = (p.finQ || []).find(q => q.e != null); if (D) { const e = S.G.vm('enemyById')(D.e); if (e && !e.dead && e.hp > 1) (e.hp = 0, e.dead = true, S.W.enemies.splice(S.W.enemies.indexOf(e), 1)); } };
    const hitWho = es => { const v = lap('gunner', 'aimshot aimshot', { es, each: kill }); return [v.fin, ...v.dmg.map((d, i) => d > v.before[i])]; };
    const A1 = hitWho([[900, 500], [900, 620], [900, 390]]), B1 = hitWho([[900, 500], [900, 680]]);
    ok('收尾：要打的那隻死了改打 150 內最近的', A1[0] === 1 && !A1[2] && A1[3], J(A1)); ok('收尾：150 內沒別隻就打原地', B1[0] === 1 && !B1[2], J(B1)); }
  // 串裡不停；換色、基本牌停 gap，接回排頭停 lap
  { const S = arena(['blade']), { G, Run } = S, st = s => { Run.rows[1].left = row(G, s); G.vm('syncDeck')(1); const q = { slot: 1, pile: [] }; return Run.decks[1].map(() => ({ 0: 0, [G.CFG.BOOST.gap]: 1, [F.lap]: 2 })[G.vm('stopAfter')(G.vm('drawCard')(q))]).join(''); };
    ok('收尾：串裡不停，換色停 gap、基本牌不停，排尾停 lap', st('zap zap toss toss') === '0102' && st('zap dagger dagger zap') === '0002' && st('zap dagger toss') === '012' && st('zap zap zap') === '002' && st('zap') === '2', `${st('zap zap toss toss')} ${st('zap dagger dagger zap')}`);
    const run = s => { const v = lap('blade', s, { n: 4, each: (X, p, i, c) => { if (c === 4 && !v0) v0 = i; } }); return v; }; let v0 = 0; run('zap zap zap zap'); const t1 = v0; v0 = 0; run('zap toss zap toss'); ok('收尾：真的打起來，換色比同一串多停', v0 > t1, `${t1} ${v0}`); }
  // 收尾自己的倍率只乘收尾
  { const f = m => { const S = arena(['digger'], G => { G.CFG.FINISH.finChar = { digger: m }; }), id = S.G.CHARS.digger.pool.find(i => S.G.vm('CARD_COL')[i] === 'B'); S.Run.rows[1].left = row(S.G, `${id} ${id}`); S.G.vm('syncDeck')(1); const u = S.Run.decks[1][1].u; return [S.G.vm('finDef')(1, 'digger', u, 1000).dmg, S.G.moveDef(S.W.players[0], 'c' + u).dmg]; }, a = f(1), b = f(0.8); ok('收尾：角色的收尾倍率只乘收尾', b[0] === Math.round(a[0] * 0.8) && a[1] === b[1], J([a, b])); }
  // 怪和王的血乘 WAVES.hp
  { const hp = m => { const S = arena(['blade'], G => { G.CFG.WAVES.hp = m; }); S.G.vm('spawnBoss')('mother'); return [S.G.vm('spawnEnemy')('mite', 640, 500).maxhp, S.W.boss.maxhp]; }, h0 = hp(1), h1 = hp(1.5); ok('怪和王的血乘 WAVES.hp', near(h1[0], h0[0] * 1.5) && near(h1[1], h0[1] * 1.5), J([h0, h1])); }
  // 每個角色的收尾帶自己流派的招牌
  { const K = F.kit, up = (v, i = 0) => v.dmg[i] - v.before[i], key = v => v.log.find(k => k[0] === 'f');
    const G0 = loadGame(), KIT = G0.vm('FIN_KIT'); ok('收尾：七個角色三色都有招牌', G0.CHAR_IDS.every(c => ['R', 'B', 'Y'].every(k => KIT[c] && KIT[c][k] && KIT[c][k].text))); ok('收尾：自己的圖示每列一樣寬、不超過 9×9', G0.vm(`Object.values(FIN_KIT).every(K => Object.values(K).every(k => !k.icon || k.icon.length <= 9 && k.icon.every(r => r.length === 9 && /^[W.]+$/.test(r))))`)); ok('收尾：名字都一個字，照角色那招寫', G0.vm(`CHAR_IDS.every(c => ['R', 'B', 'Y'].every(k => finName(k, c).length === 1)) && [...'RBY'].map(k => finName(k, 'alch') + finName(k, 'gunner')).join('') === '疊射拉翻散凍' && finName('B', 'great') === '劈' && finName('B', 'blade') === '衝'`));
    { const v = lap('blade', 'upper upper', { es: [[650, 500], [700, 560], [700, 440]], each: (S, p) => { S.es2 = S.W.enemies; S.W.enemies[1].shock = 9; } }); ok('收尾：竊影者紅，旁邊帶電的分到 40%', near(up(v, 1), up(v) * 0.4, 2) && up(v, 2) === 0, J([v.before, v.dmg])); }
    { const v = lap('blade', 'swat swat', { es: [[650, 500], [720, 500]] }); ok('收尾：竊影者藍，砍完跳回原位', up(v) > 0 && up(v, 1) > 0 && Math.hypot(v.p.x - 600, v.p.y - 500) < 25, `${v.p.x | 0},${v.p.y | 0}`); }
    { const v = lap('blade', 'toss toss', { es: [[650, 500], [650, 655], [650, 720]] }); ok('收尾：竊影者黃，刀光飛到 160', up(v, 1) > 0 && up(v, 2) === 0, J([v.before, v.dmg])); }
    { const q = n => { let h = 0; return lap('great', 'allin allin', { inp: c => (c === 2 ? { lmb: n && h } : {}), each: (S, p) => { h = !p.act || p.act.kind === 'hold' || !p.act.due ? !p.finDone : false; if (p.act && p.act.due && p.act.kind !== 'hold') p.finDone = 1; } }); }, full = q(true), tap = q(false);
      ok('收尾：葬劍士紅，按滿 ×1.6、放開就出', near(up(full), up(tap) * K.holdMul, 2) && up(tap) > 0, `${up(tap)} ${up(full)}`);
      const hurt = lap('great', 'allin allin', { inp: c => (c === 2 ? { lmb: true } : {}), each: (S, p) => { if (p.act && p.act.due && p.act.kind === 'hold' && p.act.t > 0.4) { p.inv = p.dInv = 0; S.G.vm('hurtPlayer')(p, 5); } } }); ok('收尾：葬劍士紅，集氣中被打就沒了', up(hurt) === 0 && hurt.fin === 0, J(hurt.log));
      let d = 0; const dash = lap('great', 'allin allin', { inp: () => ({ lmb: true }), each: () => {}, n: 2 }); ok('收尾：葬劍士紅，只出一次', dash.log.filter(k => k[0] === 'f').length === 1); }
    { let st = 0; const v = lap('great', 'gload gload', { es: [[650, 500], [760, 540], [600, 640]], each: (S, p) => { const e = S.W.enemies[1]; if (p.act && p.act.kind === 'finrush') { e.stun = 0; e.rest = 1; } else st = Math.max(st, e.stun < 9 ? e.stun : 0); } }); ok('收尾：葬劍士藍，跳過去落地一圈、暈一下', v.p.x - 600 > 100 && up(v, 1) > 0 && up(v, 2) === 0 && st > 0.15 && st < 0.3, `${v.p.x | 0} ${J([v.before, v.dmg])} ${st}`); }
    { const v = lap('great', 'gspin gspin'); ok('收尾：葬劍士黃，上易傷', v.es[0].vuln > 0 && up(v) > 0); }
    { let p0 = 0, top = 0; const v = lap('alch', 'primer primer', { es: [[850, 500]], inp: () => ({ ax: 850 }), each: (S, p) => { const e = S.W.enemies[0]; if (p.act && /^f/.test(p.act.key) && !p.act.done) p0 = e.poison; top = Math.max(top, e.poison); } }), X = v.p.finS[1]; ok('收尾：祕術師紅，把這串的毒再加一次、沒有傷害', !v.st.fin.R && v.st.fin.n === 1 && X.pois > 0 && top >= p0 + X.pois - 1, `${p0}＋${X.pois}＝${top}`); }
    { const v = lap('alch', 'knife knife', { es: [[650, 500], [720, 510]] }); const d = Math.hypot(v.es[1].x - v.es[0].x, v.es[1].y - v.es[0].y); ok('收尾：祕術師藍，往後跳 160，最後打中的地方炸一圈：上毒、吸到中間', v.from[0] - v.p.x > 120 && up(v, 1) > 0 && v.es[1].poison > 0 && d < 60 && Math.hypot(v.es[1].x - 650, v.es[1].y - 500) < 60, `跳 ${Math.round(v.from[0] - v.p.x)}　離圓心 ${Math.round(Math.hypot(v.es[1].x - 650, v.es[1].y - 500))}`); }
    { const v = lap('alch', 'bigvial bigvial', { es: [[850, 500], [850, 605]], inp: () => ({ ax: 850 }), each: (S, p) => { if (p.act && p.act.due) p.fs = 1; if (!p.fs) S.W.enemies[1].poison = 0; } }); ok('收尾：祕術師黃，毒分一半給旁邊', v.es[1].poison > 5, `${v.es.map(e => e.poison)}`); }
    { const v = lap('guard', 'wall wall'), w = lap('guard', 'maul maul'); ok('收尾：守墓騎士紅，這串的護甲 70% 砸出去', v.p.finS[1].arm === 16 && v.p.armor === 5 && near(up(v), v.before[0] * v.S.G.vm('FIN_COLS').R.pct[0] + 11, 1.5), `${J(v.p.finS)} ${v.p.armor} ${up(v)}`); }
    { const at = { x: WALL - 200, y: 500 }; let st = 0; const v = lap('guard', 'shove shove', { at, es: [[WALL - 140, 500]], each: (S, p) => { const e = S.W.enemies[0]; if (p.act && p.act.kind === 'finrush' && p.act.t < 0.05) { e.stun = 0; e.rest = 1; } else st = Math.max(st, e.stun < 9 ? e.stun : 0); } }), w = lap('guard', 'shove shove'); ok('收尾：守墓騎士藍，頂到牆會暈', up(v) > 0 && st > 0.6 && w.es[0].x > 750, `${st} ${w.es[0].x | 0}`); }
    { let blk = 0; const o = hit => ({ each: (S, p) => { if (p.act && p.act.due && p.act.kind === 'stance' && hit && p.act.t > 0.05) { const h = p.hp; S.G.vm('hurtPlayer')(p, 20, S.W.enemies[0]); blk += p.hp === h ? 1 : 0; } } }), v = lap('guard', 'call call', o(1)), w = lap('guard', 'call call', o(0)); ok('收尾：守墓騎士黃，擋到不扣血、掃一圈 ×1.5，沒擋到照樣掃', blk > 0 && up(w) > 0 && near(up(v), up(w) * F.kit.parryMul, 1.5), `${up(v)} ${up(w)}`); }
    { const v = lap('gunner', 'aimshot aimshot', { es: [[900, 500]], each: (S, p, i, c) => { if (c === 2 && p.act && !p.act.due) p.nock = 3; } }); ok('收尾：遊俠紅，搭著的箭一起射', up(v) > 0 && v.p.nock === 0, `${v.p.nock}`); }
    { const v = lap('gunner', 'backshot backshot', { es: [[800, 500]] }); ok('收尾：遊俠藍，往後翻再射中前面', v.p.x < 600 - 90 && up(v) > 0, `${v.p.x | 0} ${up(v)}`); }
    { const v = lap('gunner', 'scatter scatter', { es: [[800, 500]] }); ok('收尾：遊俠黃，冰冷 +2', v.es[0].chill === K.chill && up(v) > 0, `${v.es[0].chill}`); }
    { const v = lap('medic', 'loadstaff loadstaff', { es: [[650, 500], [690, 510], [720, 490]] }); ok('收尾：神官藍，打中三隻掉兩顆光球（加前面兩招各一顆，不會掉兩份）', v.S.W.orbs.length === 4 && v.S.G.CFG.CARD.orbFin === 2, `${v.S.W.orbs.length}`);
      const w = lap('medic', 'scan scan'); ok('收尾：神官黃，上虛弱', w.es[0].weak > 0); }
    { const v = lap('digger', 'dirt dirt'); ok('收尾：掘墓人藍，自動鏟起一隻、不用冷卻', !!v.S.W.enemies[0].held && v.p.cd === 0, J(v.log));
      const w = lap('digger', 'spade spade', { each: (S, p, i, c) => { if (c === 2 && !p.recast && !p.hh) { p.hh = 1; S.G.vm('grabFoe')(p, S.G.vm('rmbDef')(p), S.W.enemies[0], 'rmb'); } } }); ok('收尾：掘墓人紅，鏟上的怪砸下去', !w.p.recast && !w.S.W.enemies[0].held && up(w) > 0);
      const y = lap('digger', 'stomp stomp', { es: [[650, 500], [560, 500]] }); ok('收尾：掘墓人黃，身邊的往外推', y.es[0].x > 690 && y.es[1].x < 520, y.es.map(e => e.x | 0).join()); }
  }
  // 雙色收尾：同一輪前一串的收尾放完了，下一串的收尾多帶前一色的動作（CFG.FINISH.duo）。怪不會動、不會死；按住左鍵打 laps 輪
  { const U = F.duo, C2 = { blade: { R: 'zap upper', B: 'swat pounce', Y: 'toss whirl' }, great: { R: 'allin heavy', B: 'gload gchase', Y: 'gspin maul' }, alch: { R: 'primer signal', B: 'chaseknife knife', Y: 'fog bigvial' }, guard: { R: 'wall crush', B: 'shove charge', Y: 'maul call' }, gunner: { R: 'aimshot volley', B: 'backshot pinshot', Y: 'scatter icicle' }, medic: { R: 'smite judge', B: 'loadstaff clamp', Y: 'scan sanct' }, digger: { R: 'spade dspade', B: 'dirt trench', Y: 'stomp pitline' } };
    const FAR = ch => ch === 'alch' || ch === 'gunner', T = 1 / 60;
    const duo = (ch, s, o = {}) => {
      const S = arena(o.net ? ['blade', ch] : [ch]), { G, W, Run } = S, p = W.players[o.net ? 1 : 0], ev = [], act = [], A0 = G.vm('applyAct'), X = FAR(ch) ? 780 : 680, hits = [];
      Run.rows[p.slot].left = row(G, s); G.vm('syncDeck')(p.slot); if (o.net) W.players[0].x = 200; Object.assign(p, { x: 600, y: 500 });
      const es = (o.es || [[X, 500], [X + 30, 590]]).map(([x, y]) => Object.assign(foe(G, x, y), { stun: 99 }));
      let i = 0, prev = ''; const finP = []; W.report = (q, m) => { if (m.k === 'play' && m.key[0] === 'f') act.push({ i, key: m.key }); const b = es.map(dmgOf), q0 = es.map(e => e.poison || 0); A0(q, o.net ? JSON.parse(J(m)) : m); if (m.k === 'hit') hits.push({ i, key: m.key, d: Math.max(...es.map((e, j) => dmgOf(e) - b[j])), all: es.map((e, j) => dmgOf(e) - b[j]), k: Math.max(...es.map((e, j) => (e.poison || 0) - q0[j])) }); };
      W.onLocalFx = e => { if (/^fin(duo|duohit|tri)$/.test(e.k)) ev.push(Object.assign({ i, at: es.map(q => [q.x, q.y]) }, e)); };
      const N = Run.decks[p.slot].length, pos = [];
      for (; i < (o.sec || 14) * 60; i++) { const lap = p.cstat.cards >= N * (o.laps || 1); if (!o.free && act.length < (o.fins || 2) * (o.laps || 1) && !ev.some(e => e.k === 'finduo' && e.i > i - 40) && !(p.act && p.act.def && p.act.def.fin) && !(p.act && /^fin/.test(p.act.kind))) {   // 收尾以外的時候怪釘在打得到的地方；前藍的近身：第二個收尾要放之前把牠放遠
          const wait = act.length === 1 && o.away && (p.finQ || []).some(q => q.t != null), far = wait ? o.away : o.near || (FAR(ch) ? 180 : 55); es.forEach((e, j) => { if (!e.held && (j < 2 || o.es)) Object.assign(e, { x: p.x + far + (j ? (o.es ? o.es[j][0] - o.es[0][0] : 30) : 0), y: p.y + (j ? (o.es ? o.es[j][1] - o.es[0][1] : 90) : 0), kx: 0, ky: 0 }); }); }
        G.stepPlayer(p, Object.assign({ mx: 0, my: 0, lmb: !lap, lmbP: !lap, aim: 0, ax: es[0].x, ay: es[0].y }, o.inp && o.inp(p, i, act)), T); p.inv = 9; G.worldUpdate(T); es.forEach(e => { e.stun = 99; }); pos.push([p.x, p.y, p.dInv > 0]); if (p.finPrev !== prev) finP.push(prev = p.finPrev); if (o.each) o.each(S, p, i, act); if (lap && !p.act && !(p.finQ || []).length && !p.later.length && (p.lcd || 0) <= 0 && !o.full) break; }
      return { S, p, es, ev, act, hits, pos, finP, st: W.stats[p.slot].fin || {} };
    };
    const finPctOf = (S, n, c) => S.G.vm('finPct')(n, c);
    const bad = { R: [], B: [], Y: [], n: [] };
    for (const ch of Object.keys(C2)) for (const a of 'RBY') for (const b of 'RBY') { if (a === b) continue;
      const v = duo(ch, `${C2[ch][a]} ${C2[ch][b]}`, ch === 'digger' && a === 'B' ? { away: 100 } : a === 'B' && !FAR(ch) ? { away: 150 } : ch === 'alch' && b === 'B' ? { near: 55 } : {}), E = v.ev.filter(e => e.k === 'finduo'), who = `${ch}${a}${b}`; if (v.act.length !== 2) { bad.n.push(`${who}:${v.act.length}`); continue; }
      const e = E[0], id = v.act[0].key.split('@')[1]; if (E.length !== 1 || e.c !== a) { bad[a].push(`${who}:${J(E.map(x => x.c))}`); continue; }
      if (a === 'R') { const h = v.hits.find(q => q.key[0] === 'd'), F1 = v.hits.filter(q => q.key.split(/[.~%#]/)[0] === `f${v.act[0].key.slice(1).split('@')[0]}@${id.match(/\d+/)[0]}`), want = ch === 'alch' ? Math.round(Math.max(...F1.map(q => q.k)) * U.part) : Math.round(Math.max(...F1.map(q => q.d)) * U.part), got = h && (ch === 'alch' ? h.k : h.d); if (!h || Math.abs(got - want) > 1 || !(want > 0) || h.i - e.i < U.at * 60 - 1 || !v.ev.some(x => x.k === 'finduohit')) bad.R.push(`${who}:${h ? `${got}/${want} 隔${h.i - e.i}` : '沒砸'}`); }
      if (a === 'B') { const go = Math.hypot(e.x1 - e.x, e.y1 - e.y), end = v.pos[e.i + 9], on = v.pos.slice(e.i + 1, e.i + 7).every(q => q[2]); if (FAR(ch) ? !(e.hop && Math.abs(go - U.hop) < 2 && e.x1 < e.x) : e.hop || go > U.rush + 1) bad.B.push(`${who}:走${Math.round(go)}`); if (!on) bad.B.push(who + ':沒無敵'); }
      if (a === 'Y') { if (!e.ids.includes(v.es[1].id) || e.ids.length > 1) bad.Y.push(`${who}:${e.ids}`); }
    }
    ok('雙色：七個角色六種接法都放得出兩個收尾', !bad.n.length, bad.n.join(' '));
    ok('雙色前紅：0.15 秒後再砸，＝前一個收尾最痛那隻的 40%（祕術師再上 40% 的毒）', !bad.R.length, bad.R.join(' '));
    ok('雙色前藍：近身衝過去、遠程往後跳 70，路上無敵', !bad.B.length, bad.B.join(' '));
    ok('雙色前黃：拉的是旁邊那隻，不是要打的', !bad.Y.length, bad.Y.join(' '));
    { const v = duo('blade', 'swat pounce zap upper', { es: [[680, 500]], away: 150 }), e = v.ev[0]; ok('雙色前藍：停在牠前面 60', e && Math.abs(e.at[0][0] - e.x1 - U.stop) < 3 && v.hits.some(h => h.key === v.act[1].key && h.d > 0), e && `${Math.round(v.es[0].x)} ${e.x1}`); }
    { const at = [], v = duo('digger', 'dirt trench spade dspade', { away: 100, each: (S, p, i, act) => { const h = S.W.enemies[0]; if (h.held && p.act && p.act.kind === 'finduo') at.push(Math.hypot(h.x - p.x, h.y - p.y)); } }), e = v.ev.find(q => q.k === 'finduo'), h = v.act[1] && v.hits.find(q => q.key === v.act[1].key);
      ok('雙色前藍：掘墓人扛著怪衝向最近的另一隻，砸在牠身上', e && at.length > 3 && Math.max(...at) < 60 && Math.abs(Math.hypot(e.at[1][0] - e.x1, e.at[1][1] - e.y1) - U.stop) < 3 && h && h.all[1] > 0 && v.st.duos.BR.join() === '1,1', `${e && [e.x, e.x1, e.at[1][0] | 0]} 扛著離 ${at.map(Math.round)} 打 ${h && h.all}`);
      const y = duo('digger', 'dirt trench stomp pitline', { away: 100 }); ok('雙色前藍：掘墓人藍接黃，衝進怪堆再推', y.st.duos.BY.join() === '1,1' && y.hits.some(q => q.key === y.act[1].key && q.all[1] > 0), J(y.st.duos));
      const one = duo('digger', 'dirt trench spade dspade', { es: [[680, 500]] }), far = duo('digger', 'dirt trench spade dspade', { away: 170 }); ok('雙色前藍：掘墓人旁邊沒有別隻就不衝', !one.ev.some(q => q.k === 'finduo') && !far.ev.some(q => q.k === 'finduo'), J([one.st.duos, far.st.duos])); }
    { const seen = [], v = duo('blade', 'zap upper swat pounce', { laps: 2, each: (S, p, i, act) => { if (p.finPrev && p.pile[0]) seen.push([act.length, S.G.vm('duoNext')(p)]); } }); ok('雙色：下一張已經是下一輪的，那行字不寫', seen.some(q => q[0] === 1 && q[1] === 'R') && seen.some(q => q[0] === 2) && seen.every(q => q[0] % 2 || !q[1]), J([...new Set(seen.map(String))])); }
    { const v = duo('great', 'gspin maul allin heavy', { es: [[680, 500], [680, 640], [560, 420]], each: (S, p, i, act) => { S.W.enemies[2].armor = 50; } }), e = v.ev[0], m = v.es.map((q, j) => Math.hypot(q.x - e.at[j][0], q.y - e.at[j][1])); ok('雙色前黃：拉近 70，有甲的不動', e.ids.join() === String(v.es[1].id) && Math.abs(m[1] - U.pull) < 8 && m[2] < 3, m.map(Math.round).join()); }
    { const G = duo('blade', 'zap upper swat pounce', { net: 1 }), L = duo('blade', 'zap upper swat pounce'), d = v => v.hits.filter(h => h.key[0] === 'd').map(h => Math.round(h.d)); ok('雙色：隊友放的，房主算出一樣的傷害', d(G).length === 1 && d(G).join() === d(L).join(), `${d(G)} / ${d(L)}`);
      ok('雙色：統計記次數和傷害，不算進收尾次數', L.st.n === 2 && J(L.st.duos) === J({ RB: [1, 1] }) && Math.round(L.st.duo) === d(L)[0], J(L.st));
      const y = duo('medic', 'scan sanct smite judge', { net: 1 }); ok('雙色：隊友的前黃，房主拉得動', y.ev[0] && Math.hypot(y.es[1].x - y.ev[0].at[1][0], y.es[1].y - y.ev[0].at[1][1]) > 20, y.ev[0] && J([y.ev[0].at[1], y.es[1].x | 0, y.es[1].y | 0])); }
    // 第二個收尾：兩串加起來、也吃前一串最後一張的強化；三串接著只加前一串；前一個沒放完就照自己的
    { const mk = (ch, s) => { const S = arena([ch]); S.Run.rows[1].left = row(S.G, s); S.G.vm('syncDeck')(1); const p = S.p, L = S.Run.decks[1]; p.finS = { 1: { sum: 100, pois: 10, arm: 4 }, 2: { sum: 50, pois: 6, arm: 3 }, 3: { sum: 30, pois: 2, arm: 1 } }; p.finH = { 1: { c: 'R', on: 1 }, 2: { c: 'B', on: 1 } }; return { S, p, d: (i, k) => S.G.moveDef(p, `f${L[i].u}@${k}`) }; };
      const b = mk('blade', 'zap upper swat pounce toss whirl'), solo = b.d(3, 2).dmg, two = b.d(3, '2-1').dmg, three = b.d(5, '3-2').dmg;
      ok('雙色：第二個收尾＝兩串加起來的 60%，第三個只加第二串', solo === Math.round(50 * finPctOf(b.S, 2, 'B')) && two === Math.round(150 * U.pct) && three === Math.round(80 * U.pct), [solo, two, three].join());
      b.p.finH[1].on = 0; const no = b.d(3, '2-1').dmg; b.p.finH = {}; ok('雙色：前一個收尾沒放完，房主照自己那串算', no === solo && b.d(3, '2-1').dmg === solo && b.d(1, '1-0').dmg === b.d(1, 1).dmg, `${no}`);
      { const L0 = b.S.Run.decks[1], k = i => `f${L0[i].u}@1`; ok('收尾：這串湊不成了、代號帶了沒有的集氣就沒有（不會出錯）', b.S.G.moveDef(b.p, k(0)) === null && b.S.G.moveDef(b.p, k(0) + '~2') === null && b.S.G.moveDef(b.p, k(1) + '~2') === null && !!b.S.G.moveDef(b.p, k(1))); }
      const e = mk('blade', 'zap upper+again@1 swat pounce+big@1'), x = e.d(3, '2-1'), y = e.d(3, 2), z = mk('blade', 'zap upper+again@1 swat pounce+again@1').d(3, '2-1'), w = mk('blade', 'zap upper swat pounce+again@2').d(3, 2); ok('雙色：第二個收尾也吃前一串最後一張的強化，同名照現在的疊法', x.parts.length === 1 && y.parts.length === 0 && x.width === y.width && z.parts.length === w.parts.length, [x.parts.length, y.parts.length, z.parts.length].join());
      const t = mk('alch', 'bigvial fog primer signal'); ok('雙色：祕術師的毒也是兩串加起來', t.d(3, '2-1').poison === 16 && t.d(3, 2).poison === 6, `${t.d(3, '2-1').poison} ${t.d(3, 2).poison}`); }
    { const s = duo('blade', 'zap upper dagger swat pounce', { net: 1 }), l = duo('blade', 'zap upper dagger swat pounce'), d = v => v.hits.filter(h => h.key.startsWith(v.act[1].key)).map(h => Math.round(h.d)).join(); ok('雙色：代號帶前一串，隊友放的算出一樣的傷害', /^f\d+@\d+-\d+/.test(s.act[1].key) && d(s) && d(s) === d(l), `${s.act[1].key} ${d(s)} ${d(l)}`); }
    { const v = duo('blade', 'zap upper swat pounce'), h = v.hits.find(q => q.key[0] === 'd'), e = v.ev[0], back = v.pos[v.pos.length - 1], o = v.pos[v.act[1].i]; ok('雙色：竊影者紅接藍，砸完才跳回原位', Math.abs(v.pos[h.i][0] - o[0]) > 60 && Math.abs(back[0] - o[0]) < 25, [o[0], v.pos[h.i][0], back[0]].map(Math.round).join()); }
    // 結算：這局最強的收尾
    { const v = duo('blade', 'zap+again@1 upper swat pounce+quake@2', { net: 1 }), B = v.S.W.stats[2].best, sum = i => v.hits.filter(h => h.key.split(/[.~%#]/)[0] === v.act[i].key.split(/[.~%#]/)[0] || (i && h.key[0] === 'd')).reduce((a, h) => a + h.all.reduce((x, y) => x + y, 0), 0), w = Math.max(sum(0), sum(1)), k = sum(1) > sum(0);
      ok('最強的收尾：記最大的那次、連多的那一記（隊友的房主算）', B && near(B.v, w, 2) && B.c === (k ? 'B' : 'R') && !B.pois && !B.tri && J(Object.keys(B).sort()) === '["c","pois","tri","v"]', `${J(B)} ${sum(0)} ${sum(1)}`);
      const t = duo('alch', 'primer signal').S.W.stats[1].best, m = duo('alch', 'primer signal bigvial fog', { near: 55 }).S.W.stats[1].best; ok('最強的收尾：祕術師只有疊毒就記幾層，有打出傷害的優先', t && t.pois === 1 && t.v > 0 && m && !m.pois && m.c === 'Y' && m.v > 0, `${J(t)} ${J(m)}`);
      const S = arena(['blade']); ok('最強的收尾：沒放過收尾就沒有', !S.W.stats[1].best); }
    const n = v => v.ev.filter(e => e.k === 'finduo').map(e => e.c).join('');
    ok('雙色：中間夾基本牌、湊不成串的照樣算', n(duo('blade', 'zap upper dagger swat pounce')) === 'R' && n(duo('blade', 'zap upper toss swat pounce')) === 'R');
    ok('雙色：同色隔著湊不成的串不算；三串接著看前一串', n(duo('blade', 'zap upper toss storm flurry')) === '' && n(duo('blade', 'zap upper swat pounce toss whirl', { es: [[680, 500], [700, 560]] })) === 'RB'.slice(0, 2), n(duo('blade', 'zap upper swat pounce toss whirl', { es: [[680, 500], [700, 560]] })));
    { const v = duo('blade', 'zap upper swat pounce', { laps: 2 }); ok('雙色：換一輪清掉，第二輪的第一串沒有', v.act.length === 4 && n(v) === 'RR' && v.finP.join() === 'R,B,,R,B', `${n(v)} ${v.finP}`); }
    { let t = 0; const v = duo('blade', 'zap upper swat pounce', { sec: 6, full: 1, inp: (p, i, act) => (act.length === 1 && p.finPrev && t++ < 120 ? { lmb: false, lmbP: false } : {}) }); ok('雙色：停手不會清掉', t >= 120 && v.finP.join() === 'R,B' && n(v) === 'R', `${t} ${J(v.finP)}`); }
    { const v = duo('blade', 'zap upper swat pounce', { sec: 5, full: 1, each: (S, p, i, act) => { if (p.finPrev === 'R' && !p.dn) { p.dn = 1; p.down = true; } } }); ok('雙色：倒地清掉', v.finP.join() === 'R,' && !n(v), v.finP.join()); }
    { const S = arena(['blade']), G = S.G, L = row(G, 'zap+again@1 upper dagger swat pounce toss storm flurry'), D = G.vm('duoOf'), us = id => G.vm('finRuns')(L.filter(c => !G.vm('isBoost')(c))).find(r => r.us.includes(L.find(c => c.id === id).u)).us; ok('雙色：看牌排就知道這一串會帶哪一色', D(us('zap'), L) === null && D(us('swat'), L).c === 'R' && D(us('storm'), L).c === 'B'); }
    { const S = arena(['blade']), G = S.G, p = S.p, lapv = s => { S.Run.rows[1].left = row(G, s); G.vm('syncDeck')(1); return G.vm('deckLap')(1); }, w = lapv('zap upper swat pounce'); G.CFG.FINISH.duo.part = 0; const z = lapv('zap upper swat pounce'); G.CFG.FINISH.duo.part = U.part; ok('雙色：電腦排牌的估分算到多的那一記', w.dmg > z.dmg, `${w.dmg | 0} ${z.dmg | 0}`); }
    // 三色大招：連著三串都不同色，第三個收尾＝三串加總 × 80%；第四串照雙色；一輪一次
    const T3 = { blade: 'zap upper swat pounce toss whirl', guard: 'shove charge maul call wall crush', alch: 'fog bigvial primer signal chaseknife knife', digger: 'stomp pitline spade dspade dirt trench' };
    { const L = 'zap upper swat pounce toss whirl', v = duo('blade', L, { fins: 3, sec: 20 }), q = v.p.finS, h = v.hits.filter(h => h.key.startsWith((v.act[2] || {}).key)), sum = [1, 2, 3].reduce((a, i) => a + (q[i] || {}).sum, 0);
      ok('三色大招：第三個收尾＝三串加總的 80%', v.act.length === 3 && /-2-1$/.test(v.act[2].key) && h.length && Math.abs(h[0].d - sum * U.tri) < 2 && v.st.tris === 1 && v.st.tri > 0, `${v.act.map(x => x.key).join()} ${h.map(x => x.d)} 三串 ${sum | 0}`);
      { const n = []; const u = duo('blade', 'zap upper toss whirl swat pounce', { fins: 3, sec: 20, each: (S, p) => { if (p.finTri !== n[n.length - 1]) n.push(p.finTri); } }), E = u.ev.filter(e => e.k === 'fintri'), B = u.S.W.stats[1].best;
        ok('三色大招：放完一個亮一顆，第三個要放時發一次事件（在前一色的動作前面），結算記成三色', n.filter(Boolean).join() === '1,2' && u.p.finTri === 0 && E.length === 1 && E[0].cs === 'RYB' && u.ev.indexOf(E[0]) < u.ev.findLastIndex(e => e.k === 'finduo') && B.tri === 1, J([n, E.map(e => e.cs), B])); }
      const w = duo('blade', L, { fins: 3, sec: 20, net: 1 }); ok('三色大招：隊友放的房主也算 80%', w.act.length === 3 && w.st.tris === 1 && Math.abs(w.st.tri - v.st.tri) < 2, `${w.st.tri} ${v.st.tri}`);
      const x = duo('blade', L, { fins: 3, sec: 20, each: (S, p) => { if (p.finH && p.finH[1]) p.finH[1].on = 0; } }); ok('三色大招：第一個收尾沒放過，房主只照雙色算', x.act.length === 3 && !x.st.tris, J(x.st.tris || 0)); }
    { const v = duo('blade', 'zap upper swat pounce toss whirl flurry storm', { fins: 8, sec: 40, laps: 2 }), t = v.act.map(x => (x.key.match(/-/g) || []).length).join(''); ok('三色大招：一輪一次，第四串照雙色；下一輪重新算', t === '01210121', t); }
    { const v = duo('blade', 'zap upper swat pounce', { fins: 2 }), w = duo('blade', 'zap upper swat pounce flurry storm', { fins: 3, sec: 20 }); ok('三色大招：兩色、紅藍紅都沒有', !v.st.tris && !w.st.tris && w.act.length === 3); }
    { const bad = Object.keys(T3).filter(ch => { const v = duo(ch, T3[ch], { fins: 3, sec: 25, near: ch === 'alch' ? 55 : undefined }); return v.st.tris !== 1 && `${ch}`; }); ok('三色大招：守墓騎士、祕術師、掘墓人也放得出來', !bad.length, bad.join()); }
    { const S = arena(['guard']), G = S.G, ids = T3.guard.split(' '); S.Run.rows[1].left = row(G, T3.guard); G.vm('syncDeck')(1); const D = S.Run.decks[1], X = { sum: 100, pois: 3, arm: 10 }, f = (a, b) => G.vm('finDef')(1, 'guard', D[5].u, X, 0, a, b), one = f(null), two = f(X), tri = f(X, X); ok('三色大招：護甲也三串一起算、頓幀看三串', tri.armOut === one.armOut * 3 && two.armOut === one.armOut * 2 && tri.dmg === 240 && two.dmg === 120 && tri.len === 6, J([one.armOut, two.armOut, tri.armOut, two.dmg, tri.dmg, tri.len])); }
    { const S = arena(['blade']), G = S.G, lapv = s => { S.Run.rows[1].left = row(G, s); G.vm('syncDeck')(1); return G.vm('deckLap')(1).dmg; }, w = lapv(T3.blade); G.CFG.FINISH.duo.tri = U.pct; const z = lapv(T3.blade); G.CFG.FINISH.duo.tri = U.tri; ok('三色大招：電腦排牌的估分算得到', w > z, `${w | 0} ${z | 0}`); }
  }
  // 同一招連放（AA）
  // 驅魔神官（被動）：每張牌打中都掉光球，一刀最多 orbMax 顆；換了 7 級特色也掉；別的角色拿同一張沒有
  { const n = (ch, id, alt) => { const S = arena([ch]), { G, p, W, Run } = S; if (alt) { Run.meta = Object.assign({}, Run.meta, { 1: Object.assign({}, (Run.meta || {})[1], { alt: { trait: 1 } }) }); if (!G.vm('altOf')(p, 'trait') || G.vm('passiveOf')(p).revive) return -1; } Run.rows[1].left = [G.makeCard(id)]; G.vm('syncDeck')(1); const c = Run.decks[1][0], key = 'c' + c.u, d = G.moveDef(p, key), L = [[640, 500], [655, 510], [650, 490], [660, 500]].map(([x, y]) => foe(G, x, y, 'mite', { hp: 9999, maxhp: 9999 })); W.orbs = []; G.applyAct(p, { k: 'hit', key, ids: L.map(e => e.id), x: p.x, y: p.y, a: 0 }); return W.orbs.length; }, G0 = loadGame(), R = G0.CHARS.medic.pool.filter(id => G0.CARDS[id].shape !== 'lob').map(id => [id, n('medic', id)]), M0 = G0.CFG.CARD.orbMax;
    ok(`驅魔神官每張牌打中都掉光球，一刀最多 ${M0} 顆`, R.length > 10 && R.every(([, v]) => v === M0), R.join(' ')); ok('換了 7 級特色照樣掉光球；別的角色不掉', n('medic', 'wrench', 1) === M0 && n('blade', 'zap') === 0);
    ok('牌面、收尾說明不再寫掉光球，被動寫', !JSON.stringify(G0.CARDS).includes('光球') && !JSON.stringify(G0.vm('FIN_KIT').medic).includes('光球') && G0.CHARS.medic.passive.text().startsWith('打中怪就掉光球')); }
  // 聖光彈：一直線上只打第一隻，打中掉光球
  { const S = arena(['medic']), p = S.W.players[0]; Object.assign(p, { x: 600, y: 500 }); S.Run.rows[1].left = row(S.G, 'holybolt'); S.G.vm('syncDeck')(1); const L = [[850, 500], [720, 500], [640, 700]].map(([x, y]) => Object.assign(S.G.vm('spawnEnemy')('charger', x, y), { spawnT: 0, stun: 99, hp: 900, maxhp: 900 })); S.W.enemies = L;
    const key = 'c' + S.Run.rows[1].left[0].u, d = S.G.moveDef(p, key); S.G.vm('cardHit')(p, key, d, 0, true); const h = L.map(e => 900 - e.hp > 0);
    ok('聖光彈：一直線上只打最近那隻', h.join() === 'false,true,false' && S.G.vm('hasFx')(d, 'orb'), h.join()); }
  { const K = F.aa, mk = (ch, s, o = 1) => { const S = arena([ch], G => { if (o) G.CFG.FINISH.aa.max = K.max; }); S.Run.rows[1].left = row(S.G, s, 1); S.G.vm('syncDeck')(1); return S.Run.decks[1].map(c => S.G.moveDef(S.W.players[0], 'c' + c.u)); };
    const [a1, a2, a3, a4, a5] = mk('great', 'slash slash slash slash slash'), base = a1;
    ok('連放：第 2 張多打一下 20%', !a1.parts.length && a2.parts.length === 1 && a2.parts[0].dmg === Math.round(base.dmg * K.part) && a2.range === base.range);
    ok('連放：第 3 張範圍 +25%、暈 0.3 秒，傷害不變', a3.range === Math.round(base.range * (1 + K.big)) && a3.stun >= K.stun && a3.dmg === base.dmg && !a3.parts.length, `${a3.range} ${a3.stun}`);
    ok('連放：第 4 張重新算', !a4.parts.length && a4.range === base.range && a5.parts.length === 1);
    const m = mk('great', 'slash heavy slash slash+big@1'); ok('連放：中間隔別的牌不算，插著強化不影響', !m[2].parts.length && m[3].parts.length === 1);
    const t = mk('blade', 'flurry flurry+again@1')[1], at = t.parts.map(x => x.at); ok('連放：跟多打一次、再一次的時間錯開', at.length === 3 && new Set(at.map(x => x.toFixed(3))).size === 3, at.join());
    const v = lap('great', 'slash slash', { aa: 1 }), z = lap('great', 'slash slash'); ok('連放：真的多打一下', v.dmg[0] > z.dmg[0], `${v.dmg} ${z.dmg}`);
    const N = aa => { let n = 0; lap('alch', 'vial vial', { aa, es: [[850, 500]], inp: () => ({ ax: 850 }), each: S => { n = Math.max(n, S.W.enemies[0].poison); } }); return n; }, p2 = N(1), p1 = N(0); ok('連放：瓶子多丟一瓶', p2 > p1 + 2, `${p1} ${p2}`);
    const S = arena(['great']); ok('開局基本牌、起始那張各一張', S.Run.decks[1].map(c => c.id).join() === 'slash,bigcharge', S.Run.decks[1].map(c => c.id).join());
    const has = b => Array.from({ length: 80 }, () => S.G.vm('cardChoices')(1, 3, b)).some(x => x.some(c => c.id === 'slash')); ok('三選一會出基本牌，商店不賣', has(true) && !has(false)); }
  // 隊友：房主照代號算出一樣的傷害
  { const r = lap('digger', 'spade spade', { net: 1 }), q = lap('digger', 'spade spade'); ok('收尾：隊友放的，房主算出一樣的傷害', r.fin === 1 && r.dmg[0] === q.dmg[0] && r.dmg[0] > r.before[0], `${r.dmg} / ${q.dmg}`); }
  // 強化插在招式上
  { const S = arena(['blade']), { G, Run } = S, rw = Run.rows[1]; rw.left = row(G, 'zap+again@1 storm swat'); rw.right = []; rw.bag = [1, 2, 3].map(() => G.vm('makeBoost')('big', 1)); rw.cap = 5; G.vm('syncDeck')(1);
    const op = (k, o) => G.vm('rowsAfter')(Run.rows[1], k, o, 0), [m1, b1, m2, m3] = rw.left, ids = r => r.rows.left.map(c => c.id).join(' ');
    const full = [0, 1].reduce((r, i) => G.vm('rowsAfter')(r.rows, 'place', { u: rw.bag[i].u, on: m1.u }, 0), { rows: rw });
    ok('強化插招式：每張最多 3', !!full.rows && G.vm('rowsAfter')(full.rows, 'place', { u: rw.bag[2].u, on: m1.u }, 0).err === 'full', full.err);
    ok('強化插招式：招式搬走，強化跟著走', ids(op('place', { u: m1.u, z: 'left', i: 4 })) === 'storm swat zap again' && ids(op('swap', { u: m1.u, v: m3.u })) === 'swat storm zap again', ids(op('swap', { u: m1.u, v: m3.u })));
    const bag = op('place', { u: m1.u, z: 'bag' }); ok('強化插招式：招式拿回備用區，強化也回去', ids(bag) === 'storm swat' && bag.rows.bag.length === 5);
    ok('強化插招式：沒有招式的地方不能放', !!op('place', { u: b1.u, z: 'left', i: 0 }).err);
    ok('強化插招式：只給插著的那張', J(G.vm('eatOf')(rw, 0).to[b1.u]) === J([m1.u]) && !G.vm('eatOf')(rw, 0).eat[m2.u].length); }
  // 三選一、休息、商店
  { const S = arena(['blade']), { G, Run } = S; Run.rows[1].left = row(G, 'storm whirl toss'); G.vm('syncDeck')(1);
    ok('收尾：招式三選一至少一張是最長那串的顏色', Array.from({ length: 60 }, () => G.vm('cardChoices')(1, 3)).every(L => L.length === 3 && new Set(L.map(c => c.id)).size === 3 && L.some(c => G.vm('CARD_COL')[c.id] === 'Y')));
    { const col = c => G.vm('CARD_COL')[c.id] || '－', L = Array.from({ length: 300 }, () => G.vm('cardChoices')(1, 3, true).map(col)); ok('招式三選一：三張各一色，出基本牌也不換掉最長那串的顏色', L.every(x => x.length === 3 && new Set(x).size === 3 && x.includes('Y')) && L.some(x => x.includes('－'))); }
    // 保底：第一次三選一一定湊得出一串（手上那色、還沒有的招）；基本牌不會換掉那張；那色全拿過了照舊
    { const bad = []; for (const team of [[0], [0, 1]]) for (const ch of Object.keys(G.CHARS)) for (const f of [0, 1, 2]) { const g = loadGame(); g.worldStart(team.map(i => ({ slot: i + 1, name: ch, char: i ? 'blade' : ch }))); g.runOp(1, { k: 'pick', n: 0, c: f }); const C = g.vm('CARD_COL'), own = g.Run.rows[1].left.filter(c => C[c.id]).map(c => c.id);
        for (let i = 0; i < 100; i++) if (!g.vm('cardChoices')(1, 3, true).some(c => own.some(o => o !== c.id && C[o] === C[c.id]))) { bad.push(ch + team.length + 'RBY'[f]); break; } }
      ok('招式三選一：每個角色、開局選哪色，第一次就一定湊得出一串', !bad.length, bad.join());
      const Y = S.G.CHARS.blade.pool.filter(id => G.vm('CARD_COL')[id] === 'Y'), have = Y.slice(1); Run.rows[1].left = row(G, 'storm'); Run.rows[1].bag = have.filter(id => id !== 'storm').map(id => G.makeCard(id)); G.vm('syncDeck')(1); const mine = new Set(['storm', ...have]), left = Y.filter(id => !mine.has(id));
      const got = Array.from({ length: 200 }, () => G.vm('cardChoices')(1, 3, true).find(c => G.vm('CARD_COL')[c.id] === 'Y')); ok('招式三選一：那色出手上（含備用區）還沒有的招', left.length > 0 && got.every(c => c && left.includes(c.id)), left.join());
      Run.rows[1].bag.push(...left.map(id => G.makeCard(id))); ok('招式三選一：那色全拿過了照樣出得了', Array.from({ length: 50 }, () => G.vm('cardChoices')(1, 3, true)).every(L => L.length === 3 && L.some(c => G.vm('CARD_COL')[c.id] === 'Y')));
      Run.rows[1].left = row(G, 'storm whirl toss'); Run.rows[1].bag = []; G.vm('syncDeck')(1); }
    const r = Run.rooms.find(x => x.kind === 'rest'); if (r) { G.enterRoom(S.p, r.id, null); Run.offers[1] = []; const no = G.RUN_OPS.rest(1, { v: 'x' }), yes = G.RUN_OPS.rest(1, { v: 'boost' }); ok('休息：強化三選一，亂寫的不行', !no && yes && Run.offers[1].length === 1 && Run.offers[1][0].k === 'boost'); } else ok('收尾：有休息房可以測', false); }
}

{
  // 王的暈條：每張牌整張加起來＝表上的數字；滿了倒下、倒著不漲、之後要更多；人多要更多；收尾、右鍵、再一次
  const boss = S => { S.G.vm('spawnBoss')('mother'); const b = S.W.boss; Object.assign(b, { hp: 1e6, maxhp: 1e6 }); return b; }, pin = b => Object.assign(b, { x: 690, y: 500, cd: 99, m: null });
  const S = arena(['blade']), { G } = S, D = G.CFG.DAZE, all = Object.keys(G.CARDS), sum = (d, L) => L.reduce((a, x) => a + (x.dz || 0), d.dz || 0);
  const off = all.filter(id => { const d = G.cardDef({ id, tr: G.CARDS[id].tr }); return typeof G.CARDS[id].dz !== 'number' || Math.abs(sum(d, d.parts) - G.CARDS[id].dz) > 1e-6; });
  ok('暈條：每張招式都有數字，多段的整張加起來一樣', !off.length, off.join());
  const one = (ch, id, near = 90, o = {}) => { const S = arena([ch]), b = boss(S); let z = 0; const { G, p, Run } = S; Run.decks[1] = [G.makeCard(id)]; p.pile = []; for (let i = 0; i < 90; i++) { Object.assign(b, { x: p.x + near, y: p.y, cd: 99, m: null }); G.stepPlayer(p, { mx: 0, my: 0, lmb: i < (o.hold || 1), lmbP: i === 0, aim: 0, ax: p.x + near, ay: p.y }, DT); G.worldUpdate(DT); z = b.dz; } return z; };
  const got = [['blade', 'dagger'], ['blade', 'flurry'], ['great', 'tricut'], ['alch', 'vial'], ['gunner', 'twinshot'], ['guard', 'bash']].map(([c, id]) => [id, +one(c, id).toFixed(2), G.CARDS[id].dz]);
  ok('暈條：打中王照牌的數字漲（多段、丟的、射的）', got.every(x => Math.abs(x[1] - x[2]) < 0.01), JSON.stringify(got)); ok('暈條：沒打中不漲', one('blade', 'dagger', 400) === 0);
  const rm = (ch, near, f) => { const S = arena([ch]), b = boss(S), { G, p } = S; if (f) f(S, b); let z = 0; for (let i = 0; i < 90; i++) { Object.assign(b, { x: 700, y: p.y, cd: 99, m: null }); if (!i) p.x = 700 - near; G.stepPlayer(p, { mx: 0, my: 0, rmb: i === 0 || (ch === 'digger' && i === 10), rmbP: i === 0, aim: 0, ax: 700, ay: p.y }, DT); G.worldUpdate(DT); z = b.dz; } return z; };
  const R = { blade: rm('blade', 120), guard: rm('guard', 150), great: rm('great', 150), digger: rm('digger', 100), alch: rm('alch', 120, (S, b) => { b.poison = 5; b.poisonBy = 1; }) };
  ok('暈條：右鍵照各角色的數字漲一次', Object.entries(R).every(([c, v]) => v === G.CHARS[c].rmb.dz), JSON.stringify(R));
  { const S = arena(['gunner']), p = S.p; S.Run.decks[1] = [S.G.makeCard('shot')]; const d = S.G.vm('moveDef')(p, rolledKey(S.G, S)); ok('暈條：遊俠滾完的粗箭多 25（算右鍵）', d.dz === 12 && d.dzR === 25, JSON.stringify([d.dz, d.dzR])); }
  { const S = arena(['blade']), { G, W } = S, b = boss(S), add = G.vm('bossDaze'); pin(b); G.vm('BOSSES'); b.m = { id: 'pounce', st: 'wind', t: 0, x0: b.x, y0: b.y, tx: 300, ty: 500, n: 1, done: {} }; W.tele.push({ id: 1, x: 300, y: 500, r: 105, t: 0, dur: 5, dmg: 1 }, { id: 2, x: 0, y: 0, r: 10, t: 0, dur: 5, dmg: 1, src: 9 });
    add(b, D.first - 1, 1, 'c'); const a = !(b.stun > 0); add(b, 1, 1, 'c'); const c = b.stun === D.down && !b.m && W.tele.length === 1 && b.dz === 0 && b.dzMax === D.first * D.grow && G.vm('gapOf')(b).src === 'stun';
    add(b, 500, 1, 'c'); const d = b.dz === 0; let n = 0; while (b.stun > 0 && n < 999) { S.G.worldUpdate(DT); n++; } add(b, 10, 1, 'c');
    ok('暈條：滿 1000 倒下 2.5 秒、招中斷、牠放的紅圈收掉（怪的留著）、算破綻；倒著不漲；下一次要 1500', a && c && d && Math.abs(n * DT - D.down) < 0.05 && b.dz === 10, JSON.stringify([a, c, d, n * DT])); }
  ok('暈條：兩人 ×1.8、四人 ×3.4', boss(arena(['blade', 'guard'])).dzMax === 1800 && boss(arena(['blade', 'guard', 'alch', 'medic'])).dzMax === 3400);
  { const fin = n => { const S = arena(['blade']), { G, Run, p } = S; Run.decks[1] = ['zap', 'storm', 'upper'].slice(0, n).map(x => G.makeCard(x)); Run.rows[1].left = Run.decks[1].slice(); p.finS = { 1: { sum: 50 } }; return G.vm('moveDef')(p, `f${Run.decks[1][n - 1].u}@1`).dz; }; const v = [fin(2), fin(3)]; ok('暈條：收尾 2 招 120、3 招 200', v.join() === '120,200', v.join()); }
}
{
  // 右鍵接上左鍵：收尾放完，下一次右鍵帶那個顏色（紅再砸、藍冷卻變短、黃範圍 +60%），用掉一次；房主認收尾真的放過；清房、換房、倒地清掉
  const C = loadGame().CFG.FINISH.rmb, go = (ch, c, o = {}) => {
    const S = arena([ch]), { G, W, p } = S; if (o.pre) o.pre(S); const e = foe(G, p.x + (o.near || 90), p.y, 'mite', { hp: 9999, maxhp: 9999 }), keys = [], A0 = G.vm('applyAct'); W.report = (q, m) => { if (m.key) keys.push(m.k + ':' + m.key); A0(q, m); };
    p.finH = { 7: { c: o.host || c, most: 100, pois: 10, all: 0, tox: 0, on: o.on == null ? 1 : o.on, duo: '' } }; p.rmbC = c ? { c, id: 7 } : null; p.pileRm = p.room; p.pileCalm = true; W.stats[1].fin = { n: 0 };
    if (o.mob) o.mob(e, S); let cd = 0; const n = o.sec ? o.sec * 60 : 80; for (let i = 0; i < n; i++) { G.stepPlayer(p, { mx: 0, my: 0, rmb: i === 0 || i === o.again, lmb: !!o.lmb && i > 25, aim: 0, ax: e.x, ay: e.y }, DT); p.inv = 9; if (i === 0) cd = p.cd; G.worldUpdate(DT); if (o.each) o.each(S, e, i); }
    return { S, e, cd, keys, dmg: dmgOf(e), st: W.stats[1].fin, p, G };
  };
  const base = {}, bad = { cd: [], once: [], red: [] };
  const O = { alch: { pre: () => {}, mob: e => { e.poison = 10; e.poisonBy = 1; } }, medic: { mob: (e, S) => { orbAt(S, S.p.x + 40, S.p.y); orbAt(S, S.p.x + 50, S.p.y); e.x = S.p.x + 50; } }, gunner: { near: 120, lmb: 1 }, digger: { again: 20, near: 40 }, guard: { near: 60 }, blade: { near: 230 } };
  for (const ch of loadGame().CHAR_IDS) { const o = O[ch] || {}, n = go(ch, null, o), b = go(ch, 'B', o); if (!(n.cd > 0) || Math.abs(b.cd / n.cd - (ch === 'guard' ? 0.75 : 0.5)) > 0.01) bad.cd.push(`${ch} ${n.cd}→${b.cd}`); if (b.p.rmbC || (b.st.rcol || {}).B !== 1) bad.once.push(ch);
    const r = go(ch, 'R', o), d = Math.round(r.dmg - n.dmg); if (ch === 'alch' ? r.st.rtox !== 4 : d !== 100 * C.part) bad.red.push(`${ch} ${n.dmg | 0}→${r.dmg | 0} ${JSON.stringify(r.st)}`); }
  ok('右鍵帶藍：冷卻減半（守墓騎士少四分之一）、用掉一次', !bad.cd.length && !bad.once.length, bad.cd.join() + bad.once.join());
  ok('右鍵帶紅：砸在右鍵打中的怪身上（遊俠＝滾完那一箭打中的），40%；祕術師引爆完再上 40% 的毒', !bad.red.length, bad.red.join('；'));
  { const S = arena(['blade']), v = (ch, c) => { const S = arena([ch]); S.p.finH = { 7: { c: 'Y', on: 1 } }; return S.G.vm('moveDef')(S.p, 'rmb' + (c ? '=Y7' : '')); }, w = (ch, f) => +(v(ch, 1)[f] / v(ch, 0)[f]).toFixed(2), L = [w('blade', 'width'), w('guard', 'quakeR'), w('great', 'quakeR'), w('alch', 'r'), w('medic', 'r'), w('medic', 'pull'), w('gunner', 'big')];
    ok('右鍵帶黃：範圍 +60%（遊俠的箭更粗、神官吸更遠）、掘墓人落地打一圈', L.every(x => Math.abs(x - 1.6) < 0.02) && v('digger', 1).bst.big === 0.6 && v('digger', 0).bst.big === 0, L.join()); }
  { const S = arena(['blade']); S.p.finH = { 7: { c: 'Y', on: 1 } }; S.Run.rows[1].right = [S.G.vm('makeBoost')('big', 1)]; const m = S.G.vm('moveDef'), b = S.G.CHARS.blade.rmb.width, a = m(S.p, 'rmb').width, y = m(S.p, 'rmb=Y7').width, big = m(S.p, 'rmb').bst.big; ok('右鍵帶黃：跟強化「變大」相加', a === Math.round(b * (1 + big)) && y === Math.round(b * (1.6 + big)), [b, a, y].join()); }
  { const x = go('blade', 'R', { on: 0 }), y = go('blade', 'R', { host: 'Y' }), n = go('blade', null); ok('右鍵帶顏色：收尾沒放過、顏色不對，房主不給', x.dmg === n.dmg && y.dmg === n.dmg && !x.st.rcol && !y.st.rcol); }
  { const v = go('gunner', 'Y'), k = (v.G.vm('finalKey')(Object.assign(v.p, { rollT: 1 }), 'c' + v.S.Run.decks[1].find(c => v.G.CARDS[c.id].shot).u)), d = v.G.vm('moveDef')(v.p, k), w0 = v.G.vm('moveDef')(v.p, k.replace('+', '')).width; ok('右鍵帶黃：遊俠滾完那一箭更粗', /&\+$/.test(k) && Math.abs(d.width / w0 - 1.6) < 0.05, `${k} ${w0}→${d.width}`); }
  { const v = go('medic', 'B'); ok('右鍵帶顏色：神官沒光球放不出來，顏色留著', v.p.rmbC && v.p.rmbC.c === 'B' && !(v.cd > 0)); }
  { // 守墓騎士帶黃：沒撞牆，衝撞碰得到怪的寬度也 +60%；畫面收到的寬跟真的一樣
    const t = (c, y) => { const ev = [], v = go('guard', c, { near: 150, pre: S => { S.W.onFx = q => ev.push(q); S.W.onLocalFx = q => ev.push(q); }, mob: e => { e.y += y; } }); return { hit: v.dmg > 0, r: v.p.r, er: v.e.r, use: ev.filter(q => q.k === 'rmbuse'), wide: ev.filter(q => q.k === 'rmbwide') }; };
    const a = t(null, 0), w = (a.r + 12) * 1.6, y = a.r + 12 + a.er + 5, n = t(null, y), q = t('Y', y), z = t('Y', w + a.er + 6);
    ok('右鍵帶黃：守墓騎士衝撞碰到怪的寬度 +60%', a.hit && !n.hit && q.hit && !z.hit && q.use.length === 2 && q.use.every(u => u.w === Math.round(w * 2)) && !q.wide.length, JSON.stringify([a.hit, n.hit, q, z.hit])); }
  { // 紅：打中兩隻只砸一次，在離自己近的那隻；圈裡的都打到。祕術師一樣砸最近那隻，圈外中毒的不加
    const ev = []; let far; const v = go('great', 'R', { near: 200, pre: S => { S.W.onFx = q => ev.push(q); far = foe(S.G, S.p.x + 260, S.p.y + 20, 'mite', { hp: 9999, maxhp: 9999 }); } }), s = ev.filter(q => q.k === 'rmbsmash'), h = ev.filter(q => q.k === 'rmbsmashhit');
    let q2; const p2 = go('alch', 'R', { mob: (e, S) => { Object.assign(e, { poison: 10, poisonBy: 1, poisonT: -9 }); q2 = foe(S.G, S.p.x - 150, S.p.y, 'mite', { hp: 9999, maxhp: 9999 }); Object.assign(q2, { poison: 10, poisonBy: 1, poisonT: -9 }); } });
    ok('右鍵帶紅：打中好幾隻只砸一隻（離自己最近的）、旁邊的也打到', s.length === 1 && s[0].r === C.r && h.length === 1 && h[0].ids.includes(v.e.id) && p2.e.poison - q2.poison === 4, JSON.stringify([s, h, p2.e.poison, q2.poison])); }
  { const v = go('blade', 'R', { again: 30 }); ok('右鍵帶顏色：突進斬衝回算同一次', v.keys.filter(k => /^rmbred/.test(k)).length === 1 && v.st.rcol.R === 1, v.keys.join()); }
  { const S = arena(['blade']), { G, p } = S; p.pileCalm = false; p.pileRm = p.room; p.rmbC = { c: 'R', id: 1 }; const t = () => G.stepPlayer(p, { mx: 0, my: 0, aim: 0, ax: 0, ay: 0 }, DT); t(); const a = !!p.rmbC; G.vm('resetPile')(p); const b = !!p.rmbC; p.down = true; t(); ok('右鍵帶顏色：不限時間，倒地才清', a && b && !p.rmbC); }
  { const v = go('blade', null, { sec: 0.5 }); ok('竊影者：突進斬後也出招 +30%', v.p.rushT > 1, v.p.rushT); }
  { const f = n => { const S = arena(['alch']), e = foe(S.G, S.p.x + 60, S.p.y); e.poison = n; e.poisonBy = 1; S.G.vm('applyAct')(S.p, { k: 'detonate', key: 'rmb' }); return dmgOf(e); }; ok('引爆：每層 4，那隻 10 層以上 ×2，最多算 15 層', f(9) === 36 && f(10) === 80 && f(15) === 120 && f(20) === 120, `${f(9)} ${f(10)} ${f(20)}`); }
  { // 祕術師的右鍵強化照引爆的傷害；毒不消失；沒中毒的不炸
    const K = loadGame().CFG.BOOST, t = (right, o = {}) => { const S = arena(['alch']), G = S.G, p = S.p, e = foe(G, p.x + (o.far || 60), p.y), q = foe(G, p.x - 60, p.y); if (o.up) S.Run.ups[1] = [o.up]; S.Run.rows[1].right = right ? [G.vm('makeBoost')(...right.split('@').map((x, i) => (i ? +x : x)))] : []; Object.assign(e, { poison: 10, poisonBy: 1, poisonT: 0 }); G.vm('applyAct')(p, { k: 'detonate', key: 'rmb' }); const v0 = dmgOf(e); for (let i = 0; i < (o.sec || 1) * 60; i++) { e.poisonT = 0; G.worldUpdate(DT); } return { v0, v: Math.round(dmgOf(e)), q: dmgOf(q), n: e.poison, x: e.x - p.x, vuln: e.vuln, arm: p.armor }; };
    { const S = arena(['alch']), G = S.G, p = S.p, ev = [], e = foe(G, p.x + 60, p.y), q = foe(G, p.x - 60, p.y); S.W.onFx = x => ev.push(x); S.Run.rows[1].right = [G.vm('makeBoost')('again', 2), G.vm('makeBoost')('quake', 1)]; Object.assign(e, { poison: 12, poisonBy: 1 }); Object.assign(q, { poison: 3, poisonBy: 1 }); G.vm('applyAct')(p, { k: 'detonate', key: 'rmb' }); const T = []; for (let i = 0; i < 40; i++) { const n = ev.length; G.worldUpdate(DT); if (ev.slice(n).some(x => x.k === 'pop')) T.push(i + 1); }
      const P = id => ev.filter(x => x.k === 'pop' && x.id === id), big = P(e.id), sm = P(q.id), c = ev.filter(x => x.k === 'popcrack'), num = id => ev.filter(x => x.k === 'num' && x.id === id && x.pop).map(x => x.pop);
      ok('引爆的畫面事件：滿 10 層的標滿、連炸隔 0.12 秒標第幾次、裂地先裂再炸，數字帶 pop', big.length === 4 && big.every(x => x.full) && big.map(x => x.i || 0).join() === '0,1,2,0' && big[3].q && sm.length === 4 && sm.every(x => !x.full) && c.length === 2 && c[0].t === K.pop.quakeT && Math.abs(T[1] - T[0] - K.pop.hop * 60) <= 1 && num(e.id).every(x => x === 2) && num(q.id).every(x => x === 1) && num(e.id).length === 4, JSON.stringify([big, T, num(e.id), num(q.id)])); }
    const n = t(''), ag = t('again@2'), qk = t('quake@2'), pl = t('pull@1', { far: 260 }), fl = t('fly@1', { sec: 0.1 }), li = t('', { up: 'linger' });
    ok('引爆：毒留著、沒中毒的不受傷', n.v === 80 && n.n === 10 && n.q === 0, JSON.stringify(n));
    ok('引爆的強化：再一次每次 40%、裂地 65%（別的角色照舊 80%），都照引爆的傷害；餘毒每層 +2 再加倍', ag.v === 80 + 2 * 80 * K.pop.again && qk.v0 === 80 && qk.v === 80 + 52 && loadGame().vm('boostRV')('quake', 'great')[1] === 0.8 && loadGame().vm('boostRV')('quake', 'alch')[1] === 0.65 && li.v === 120, [ag.v, qk.v, li.v].join());
    ok('引爆的強化：先把怪拉過來再炸、炸飛、破甲、護身', pl.v0 === 0 && pl.v === 80 && fl.x > 80 && t('vuln@1').vuln > 0 && t('guard@1').arm === 3, JSON.stringify([pl, fl.x]));
  }
  { const S = arena(['great', 'digger']), G = S.G, f = (id, n) => { S.Run.decks[1] = [card(G, id)]; return G.moveDef(S.p, `c${S.Run.decks[1][0].u}~${n}`).dz; }, z = G.CARDS.bigcharge.dz, q = S.W.players[1], d0 = G.vm('rmbDef')(q).dz; S.Run.ups[2] = ['flip'];
    ok('暈條：蓄力牌照蓄了多少給，蓄滿才是整張的；撬翻 +50%', f('bigcharge', 4) === z && f('bigcharge', 0) < z * 0.6 && f('bigcharge', 2) > f('bigcharge', 0) && G.vm('rmbDef')(q).dz === Math.round(d0 * 1.5), [f('bigcharge', 0), f('bigcharge', 2), z].join()); }
  { const S = arena(['medic']), G = S.G, k = c => { G.Run.rows[1].left = c.split(' ').map(x => G.makeCard(x)); G.vm('syncDeck')(1); return G.vm('finDef')(1, 'medic', G.Run.decks[1][1].u, { sum: 50 }, 0).fx.includes('forbs'); }; ok('神官三色收尾都掉光球', k('smite judge') && k('ward holybolt') && k('scan bind')); }
}
console.log(bad ? `沒過 ${bad} 項` : '全部通過');
process.exit(bad ? 1 : 0);
