// 牌的檢查：每個特性、每個遺物「有」和「沒有」各跑一次，結果要不一樣（新增的沒寫檢查會失敗）；融合、特別配方；多人（隊友的牌房主查得到）
//   node cards.js
'use strict';
const loadReal = require('./load').loadGame, loadGame = () => { const G = loadReal(); G.CFG.BOOST.chars = ['digger']; return G; };   // 第 8 步拿掉：舊玩法的測試還在，預設照舊只有掘墓人
let bad = 0;
const ok = (name, cond, info = '') => { if (!cond) bad++; console.log(`${cond ? '✓' : '✗'} ${name}${info ? '　' + info : ''}`); };
const DT = 1 / 60;

// 開一局、進一間戰鬥房（不放蟲、不會清完），玩家站在中間朝右
function arena(team = ['blade'], pre) {
  const G = loadGame(), { W, Run } = G;
  if (pre) pre(G);   // 開局前改設定（例：CFG.BOOST.chars）
  G.worldStart(team.map((c, i) => ({ slot: i + 1, name: c, char: c })));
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
  for (const id of Object.keys(G.CARDS)) { const d = G.cardDef({ id, tr: G.CARDS[id].tr }); if (d && (d.copy || (d.dmg > 0 || G.hasFx(d, 'nock')) && d.range > 0) && d.dur > 0 && G.cardText({ id, tr: G.CARDS[id].tr })) n++; }
  ok('每張牌都有招式資料和說明', n === Object.keys(G.CARDS).length, `${n} 張`);
  let poolOk = true;
  for (const ch of G.CHAR_IDS) for (const id of G.CHARS[ch].pool.concat(G.CHARS[ch].start.map(x => x[0]))) if (!G.CARDS[id]) poolOk = false;
  ok('角色的起始牌組、牌池都是存在的牌', poolOk);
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
  // 重箭：牌組 [斬, 斬(特性)]，第二張是一輪的最後一張 → 傷害加倍
  heavyshot(S, tr) { const { G, p, Run } = S; Run.decks[1] = [card(G, 'slash', []), card(G, 'slash', tr)]; p.pile = []; const L = G.vm('peekCards')(p, 2); return G.moveDef(p, L[1].key).dmg; },
  // 連擊：斬、斬、重斬（重斬沒有連擊 → 一次用掉前面存的）
  chain(S, tr) { const e = foe(S.G, 680, 500); combo(S, [card(S.G, 'slash', tr), card(S.G, 'slash', tr), card(S.G, 'heavy', [])], e); return Math.round(dmgOf(e)); },
  // 光球：打中的怪掉光球（打 1 隻掉 1 顆）
  orb(S, tr) { foe(S.G, 680, 500); swing(S, card(S.G, 'slash', tr), 0.4); return S.W.orbs.length; },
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
  const S2 = arena(); S2.Run.decks[1] = [card(S2.G, 'slash', [])];
  { const u = S2.Run.decks[1][0].u, d0 = S2.G.moveDef(S2.p, 'c' + u), d4 = S2.G.moveDef(S2.p, 'c' + u + '~4'), dc = S2.G.moveDef(S2.p, 'c' + u + '%');
    ok('黃的一組共用出手方式：組裡不是蓄力的牌也能蓄滿 ×2、不是架勢的牌也能反擊', d4 && d4.dmg === d0.dmg * 2 && dc && dc.dmg > d0.dmg, [d0.dmg, d4 && d4.dmg, dc && dc.dmg]); }
  { // 蓄力斬 黃 重斬：整組一起蓄，放開兩張都是蓄滿的代號
    const S = arena(), keys = []; S.W.onLocalFx = ev => { if (ev.k === 'act') keys.push(ev.key); };
    S.Run.decks[1] = [Object.assign(card(S.G, 'bigcharge'), { e: ['-', 'Y'] }), Object.assign(card(S.G, 'heavy'), { e: ['Y', '-'] })]; S.p.pile = [];
    tick(S, 80, i => ({ lmb: i < 70, lmbP: i === 0 }));
    ok('黃的一組裡有蓄力：整組一起蓄、蓄滿整組都變大', keys.length >= 2 && keys.slice(0, 2).every(k => /~4/.test(k)), keys.slice(0, 2)); }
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
  // 接上的那一下（畫面要的事件）：一招第 2 張起每下送 link（第幾張、最後一下 fin、紅追的那隻）；沒接上的不送
  { const run = ends => { const S = arena(), ev = []; S.W.onLocalFx = x => { if (x.k === 'link') ev.push(x); };
      const e = foe(S.G, 680, 500), cs = ends.map(k => Object.assign(card(S.G, 'dagger'), { e: k.split('') })); combo(S, cs, e); return ev.map(x => `${x.n}${x.col}${x.fin ? '!' : ''}${x.tx != null ? '>' : ''}`).join(' '); };
    const red = run(['-R', 'RR', 'R-']), none = run(['--', '--', '--']);
    ok('接上的那一下：紅接三張送「2 連、3 連（最後一下）」、帶紅追的那隻；沒接上不送', red === '2R> 3R!>' && none === '', `${red} / ${none || '無'}`); }
  // 丟的牌（毒瓶）也能用掉：落地時每個打到的都加
  { const S = arena(['alch']), e = foe(S.G, 800, 500); S.p.chain = 3; S.G.CARDS.vial.poison = 0;   // 只看落地那一下（毒跳的傷害不算）
    const d = combo(S, [card(S.G, 'vial')], e); for (let i = 0; i < 60; i++) S.G.worldUpdate(DT);
    ok('連擊：毒瓶也能用掉（落地多打）', Math.round(dmgOf(e)) === S.G.CARDS.vial.dmg + 3 * K.chainDmg && S.p.chain === 0, Math.round(dmgOf(e))); }
  // 停手＋連擊：停手回到第一張，連擊還在（斬、斬、停一下、斬… 可以一直存到最後才出重斬）
  { const S = arena(), e = foe(S.G, 680, 500);
    combo(S, [card(S.G, 'slash'), card(S.G, 'slash'), card(S.G, 'heavy')], e, 2);
    for (let i = 0; i < (S.G.CFG.DECK.reset + 0.1) * 60; i++) { S.G.stepPlayer(S.p, { mx: 0, my: 0, aim: 0, ax: 800, ay: 500 }, DT); S.G.worldUpdate(DT); }
    combo(S, S.Run.decks[1], e, 2);
    ok('連擊＋停手：回到第一張、連擊留著，可以一直存', S.p.chain === 4, S.p.chain); }
}

// ---------- 2b2. 共用牌（照抄別張）：抄誰看它在牌組裡排在哪 ----------
{
  // id 後面加 ~＝翻面（鏡像右端藍會接上重杖左端藍，翻過來就不接，只看照抄）
  const two = ids => { const S = arena(), e = foe(S.G, 680, 500); return combo(S, ids.map(id => Object.assign(card(S.G, id.replace('~', '')), /~/.test(id) ? { fl: 1 } : {})), e); };
  const big = two(['bigwrench', 'dagger'])[0];
  const echo = two(['bigwrench', 'echo']), noEcho = two(['bigwrench', 'dagger']);
  ok('回音：照前面那張出（有回音第二下跟重杖一樣痛，換成短刀就打不到這麼遠）', echo[1] === big && noEcho[1] < big, `有 ${echo} 沒有 ${noEcho}`);
  const mir = two(['mirror', 'bigwrench~']), noMir = two(['dagger', 'bigwrench']);
  ok('鏡像：照後面那張出，後面那張照常出', mir[0] === big && mir[1] === big && noMir[0] < big, `有 ${mir} 沒有 ${noMir}`);
  const behind = id => { const S = arena(), front = foe(S.G, 680, 500), back = foe(S.G, S.p.x - 45, 500); combo(S, [card(S.G, 'bigwrench'), card(S.G, id)], front); return Math.round(dmgOf(back)); };
  ok('倒影：照前面那張往背後出（背後的怪有倒影才挨打）', behind('backecho') > 0 && behind('dagger') === 0, `有 ${behind('backecho')} 沒有 ${behind('dagger')}`);
  {   // 黃的一組每張照自己的方向：倒影接在第 2 張，背後的怪打得到、前面的只吃到其他張；倒影照抄融好的黃：兩段都打背後
    const yel = (ids, tweak) => { const S = arena(), f = foe(S.G, S.p.x + 45, 500), b = foe(S.G, S.p.x - 45, 500), L = ids.map((id, i) => Object.assign(card(S.G, id), { e: [i ? 'Y' : '-', i < ids.length - 1 ? 'Y' : '-'] })); if (tweak) tweak(S.G, L);
      S.Run.decks[1] = L; S.p.pile = []; S.p.act = null; const n0 = { f: dmgOf(f), b: dmgOf(b) }; let sw = 0;
      for (let i = 0; i < 50; i++) { S.G.stepPlayer(S.p, { mx: 0, my: 0, lmb: i < 3, lmbP: i === 0, aim: 0, ax: S.p.x + 200, ay: 500 }, DT); S.G.worldUpdate(DT); if (S.p.act && S.p.act.segs) sw = Math.max(sw, S.p.act.segs.length); }
      return { f: Math.round(dmgOf(f) - n0.f), b: Math.round(dmgOf(b) - n0.b), n: sw }; };
    const mid = yel(['thrust', 'backecho']), alone = yel(['thrust']), fused = yel(['thrust', 'backecho'], (G, L) => { const x = G.makeCard('thrust', []); x.e = ['Y', 'Y']; L[0].fu = [{ id: 'thrust', tr: [], col: 'Y' }]; });
    ok('倒影接在黃的一組第 2 張：背後的怪打得到、前面的只吃到其他張', mid.n === 2 && mid.b > 0 && mid.b === mid.f && mid.f === alone.f && alone.b === 0, JSON.stringify({ mid, alone }));
    ok('倒影照抄融好的黃：兩段都打背後', fused.n === 4 && fused.b === fused.f && fused.f > mid.f, JSON.stringify(fused));
  }
  { const S = arena(), e = foe(S.G, 680, 500), d = combo(S, [card(S.G, 'echo'), card(S.G, 'echo')], e);
    ok('整副都是照抄的：不出手、不出錯', d.every(x => x === 0), d); }
  { const S = arena(), c = card(S.G, 'dagger'); S.Run.decks[1] = [c];
    ok('倒影的代號：牌組裡沒有倒影就不認（房主不照隊友亂送的打）', S.G.moveDef(S.p, 'c' + c.u + '<') === null && S.G.moveDef(S.p, 'c' + c.u) !== null); }
  { const G = loadGame(), a = G.makeCard('echo'), b = G.makeCard('dagger');
    ok('照抄的牌不能融合', !G.canFuse(a, [b], 'B') && !G.canFuse(b, [a], 'B')); }
  { const S = arena(), seen = new Set(); for (let i = 0; i < 300; i++) for (const c of S.G.vm('cardChoices')(1, 3)) seen.add(c.id);
    ok('共用牌每個角色的選牌都拿得到', S.G.vm('SHARED_CARDS').every(id => seen.has(id)), [...seen].filter(id => S.G.CARDS[id].share)); }
}

// ---------- 2b3. 骨牌接法：前一張的右端和後一張的左端同色就接成一招（紅推進、藍換位、黃同時），不限張數 ----------
{
  // 人在 (600, 500) 面向右。e：每張牌自己的兩端（[左, 右]，不給照表）
  const deckOf = (S, ids, flip = [], ends = []) => { S.Run.decks[1] = ids.map((id, i) => Object.assign(card(S.G, id), flip[i] ? { fl: 1 } : {}, ends[i] ? { e: ends[i] } : {})); S.p.pile = []; S.p.act = null; S.p.combo = null; };
  // 按一下左鍵，記每一下開始時的招式（代號、準備動作多久、朝哪）；inp(i, S) 改這一幀的按鍵
  const beats = (S, n = 90, inp = () => ({})) => { const out = []; let last = null;
    tick(S, n, i => { const a = S.p.act; if (a && a.segs && a !== last) { last = a; out.push({ i, key: a.key, n: a.segs.length, hitAt: a.hitAt, a: a.a, x: S.p.x }); } return Object.assign({ lmb: i === 0, lmbP: i === 0 }, inp(i, S)); });
    return out; };
  { const S = arena(); foe(S.G, 700, 500); deckOf(S, ['thrust', 'upper']); const L = beats(S);
    const S2 = arena(); foe(S2.G, 700, 500); deckOf(S2, ['thrust', 'upper'], [0, 1]); const L2 = beats(S2, 90, i => ({ lmb: i < 40, lmbP: i === 0 }));
    ok('紅：接上的下一張準備動作 ×' + S.G.CFG.LINK.redWind + '（突刺右紅接上挑左紅；上挑翻面接不上＝照原本）', L.length === 2 && Math.abs(L[1].hitAt - S.G.CARDS.upper.hitAt * S.G.CFG.LINK.redWind) < 1e-9 && L2.length >= 2 && Math.abs(L2[1].hitAt - S.G.CARDS.upper.hitAt) < 1e-9, JSON.stringify([L.map(x => x.hitAt), L2.map(x => x.hitAt)])); }
  { const S = arena(); foe(S.G, 700, 470); deckOf(S, ['thrust', 'upper']); const L = beats(S, 90, i => (i > 3 ? { aim: Math.PI, ax: 400, ay: 500 } : { aim: Math.atan2(-30, 100), ax: 700, ay: 470 }));
    ok('紅：下一張朝前一下打中的怪出（滑鼠轉到背後也一樣）', L.length === 2 && Math.abs(L[1].a - Math.atan2(-30, 100)) < 0.2, L.map(x => x.a.toFixed(2))); }
  { const S = arena(), e = foe(S.G, 780, 500); deckOf(S, ['thrust', 'upper']); const L = beats(S, 40); const step = Math.round(S.p.x - 600);
    ok(`紅：打不到前一下打中的怪就往牠踏，最多 ${S.G.CFG.LINK.redStep}（突刺打到 180 外的怪，上挑踏過去）`, step > 60 && step <= S.G.CFG.LINK.redStep + 1, `踏了 ${step}`); }
  { // 藍：迴旋（右藍）接突刺（左藍）；迴旋打出去以後衝刺：招不斷，衝刺一停突刺馬上出
    const S = arena(); foe(S.G, 680, 500); deckOf(S, ['whirl', 'thrust']); let dashEnd = -1, alive = false;
    const L = beats(S, 90, (i, S) => { if (S.p.act && S.p.act.segs && S.p.act.done && dashEnd < 0 && !(S.p.dashT > 0) && i < 30) { dashEnd = -2; return { dash: true, mx: 0, my: 1 }; } if (dashEnd === -2 && S.p.dashT > 0) alive = !!S.p.combo; if (dashEnd === -2 && !(S.p.dashT > 0) && i > 1) dashEnd = i; return {}; });
    ok('藍：喘的時候衝刺不斷招，衝刺停下下一張馬上出（從停的地方）', alive && L.length === 2 && L[1].i - dashEnd <= 1 && S.p.cstat.blueDash === 1, JSON.stringify({ dashEnd, L: L.map(x => x.i), blue: S.p.cstat.blueDash })); }
  { // 紅、黃的喘裡衝刺：斷招，剩下的這輪跳過，下一次左鍵從下一招開始
    const cut = (ends, ids) => { const S = arena(); foe(S.G, 680, 500); deckOf(S, ids, [], ends); let dashed = false;
      const L = beats(S, 70, (i, S) => { if (!dashed && S.p.act && S.p.act.segs && S.p.act.done) { dashed = true; return { dash: true, mx: 0, my: 1 }; } return {}; });
      const next = S.G.vm('peekCards')(S.p, 1)[0]; return { n: L.length, brk: S.p.cstat.brk.dash, next: next && next.card.u === S.Run.decks[1][S.Run.decks[1].length - 1].u }; };
    const r = cut([['-', 'R'], ['R', '-'], ['-', '-']], ['dagger', 'dagger', 'slash']), y = cut([['-', 'Y'], ['Y', 'R'], ['R', '-'], ['-', '-']], ['dagger', 'dagger', 'dagger', 'slash']);
    ok('紅、黃的喘裡衝刺會斷招，剩下的跳過，下一招從後面那張開始', r.n === 1 && r.brk === 1 && r.next && y.n === 1 && y.brk === 1 && y.next, JSON.stringify([r, y])); }
  { // 黃：一組同一下出；擊退整組打完才算、取最大；打到同一隻怪的傷害同一下（畫面合成一個數字）；連擊先存再用（斬存、重斬用）
    const S = arena(), G = S.G, e = foe(G, 660, 500, 'mite', { stun: 0, cd: 99 }); const kb = [], nums = [];
    G.vm("knockBack = (function (o) { return function (e, kb, f, a) { globalThis.KBS = (globalThis.KBS || []).concat([kb]); return o(e, kb, f, a); }; })(knockBack)");
    S.W.onFx = ev => { if (ev.k === 'num' && ev.id === e.id) nums.push(S.W.t); };
    deckOf(S, ['slash', 'heavy'], [], [['-', 'Y'], ['Y', '-']]); const L = beats(S, 60);
    const K = G.vm('globalThis.KBS') || [], ts = new Set(nums.map(t => t.toFixed(4)));
    ok('黃：一組同一下出（斬＋重斬算一下）、擊退只算一次取最大、同一隻怪同一下挨（一個數字）、斬存的連擊重斬馬上用掉', L.length === 1 && L[0].n === 2 && K.length === 1 && K[0] === Math.max(G.vm('cardDef')({ id: 'heavy', tr: ['knock'] }).kb, G.CARDS.slash.kb) && nums.length === 2 && ts.size === 1 && Math.round(dmgOf(e)) === G.CARDS.slash.dmg + G.CARDS.heavy.dmg + G.CFG.CARD.chainDmg,
      JSON.stringify({ beats: L.length, kb: K, nums: nums.length, ticks: ts.size, dmg: Math.round(dmgOf(e)) })); }
  { const S = arena(), K = S.G.CARDS; deckOf(S, ['slash', 'heavy'], [], [['-', 'Y'], ['Y', '-']]); tick(S, 2, i => ({ lmb: i === 0, lmbP: i === 0 }));
    ok('黃：喘＝每張加起來', S.p.act && Math.abs(S.p.act.cancel - (K.slash.cancel + K.heavy.cancel)) < 1e-9, S.p.act && S.p.act.cancel); }
  { const S = arena(), e = foe(S.G, 660, 500); S.p.lapY = 2; deckOf(S, ['dagger', 'dagger'], [], [['-', 'Y'], ['Y', '-']]); beats(S, 40); const d = Math.round(dmgOf(e));
    ok(`打完一輪的黃：下一組每張 +${S.G.CFG.LAP.yellow}×層數，用掉歸零`, d === 2 * (S.G.CARDS.dagger.dmg + 2 * S.G.CFG.LAP.yellow) && S.p.lapY === 0, `傷害 ${d}`); }
  { const lap = (dash, end) => { const S = arena(); foe(S.G, 680, 500); deckOf(S, ['dagger'], [], [['-', end]]); S.p.dashCd = dash ? 0 : 2; tick(S, 40, i => ({ lmb: i === 0, lmbP: i === 0, dash: dash && i === 1, mx: 0, my: 1 })); return [S.p.lapR, S.p.lapY, +(S.p.dashCd).toFixed(2), S.p.cstat.laps]; };
    const R = lap(false, 'R'), Rc = lap(true, 'R'), Y = lap(false, 'Y'), B = lap(false, 'B'), Bn = lap(false, '-');
    ok('打完一輪才給：紅 +1 層、黃 +1 層、藍衝刺冷卻立刻少；被衝刺斷掉不給；右頭空白沒有', R[0] === 1 && Rc[0] === 0 && Rc[3] === 0 && Y[1] === 1 && B[2] < Bn[2] - 0.4 && Bn[3] === 1 && !Bn[0] && !Bn[1], JSON.stringify({ R, Rc, Y, B, Bn })); }
  { const S = arena(); S.p.lapR = 3; foe(S.G, 680, 500); deckOf(S, ['slash']); tick(S, 2, i => ({ lmb: i === 0, lmbP: i === 0 })); const K = S.G.CARDS.slash, want = K.hitAt + (K.cancel - K.hitAt) * (1 - 3 * S.G.CFG.LAP.red);
    ok('打完一輪的紅：這間房喘的時間每層少 ' + Math.round(S.G.CFG.LAP.red * 100) + '%，換房間歸零', Math.abs(S.p.act.cancel - want) < 1e-9, S.p.act.cancel); }
  const peek = (ids, n = 3, setup) => { const S = arena(); deckOf(S, ids); if (setup) setup(S); return S.G.vm('peekCards')(S.p, n); };
  { const n = peek(['zap', 'zap', 'zap', 'zap', 'zap'], 1);
    ok('一招可以超過三張（五張雷刃接成一招）', n[0].links.length === 4 && n[0].seq.length === 5, n.map(x => x.links.length)); }
  ok('顏色不一樣不接（突刺右紅、突刺左藍）；翻面：迴旋翻過來左端變藍，接不上突刺的紅', peek(['thrust', 'thrust'])[0].links.length === 0 && peek(['thrust', 'whirl'], 3, S => { S.Run.decks[1][1].fl = 1; })[0].links.length === 0);
  ok('有出招方式的牌可以當開頭（蓄力斬右藍接重斬）', peek(['bigcharge', 'heavy'])[0].links.length === 1);
  { const m = (col, mode2) => { const S = arena(); deckOf(S, ['thrust', mode2 || 'bigcharge'], [], [['-', col], [col, '-']]); return S.G.vm('peekCards')(S.p, 1)[0].links.length; };
    const yy = (() => { const S = arena(); deckOf(S, ['bigcharge', 'judge'], [], [['-', 'Y'], ['Y', '-']]); return S.G.vm('peekCards')(S.p, 1)[0].links.length; })();
    ok('蓄力這類接在紅後面接不上；藍、黃後面接得上；黃的一組只能有一種出手方式（蓄力斬黃接審判接不上）', m('R') === 0 && m('B') === 1 && m('Y') === 1 && yy === 0, [m('R'), m('B'), m('Y'), yy]); }
  { const n = peek(['thrust', 'echo', 'dagger'])[0];
    ok('照抄的牌照它自己的顏色接、出的是抄到的那張（突刺右紅接回音左紅，回音抄突刺）', n.links.length === 1 && n.links[0].card.id === 'thrust' && n.links[0].via.id === 'echo', n.links.map(l => l.card.id)); }
  { const S = arena(); deckOf(S, ['thrust', 'whirl', 'dagger']); S.G.vm('fillPile')(S.p, 1);
    ok('一串只算翻一次（三張裡兩張接上，一輪兩下）；牌組面板知道哪兩張接上', S.p.pile[0].n === 2 && S.G.vm('deckLinks')(1).join() === 'R,,', S.G.vm('deckLinks')(1)); }
  { const S = arena(); deckOf(S, ['thrust', 'whirl', 'dagger']); const D = S.G.vm('deckOf')(1), u = D.map(c => c.u), DL = S.G.vm('deckLinks');
    ok('拖曳預告：照還沒放下的順序算接縫（短刀拖到最前面，突刺接迴旋移到第二、三張），牌組本身不變', DL(1, [u[2], u[0], u[1]]).join() === ',R,' && DL(1).join() === 'R,,', DL(1, [u[2], u[0], u[1]])); }
  { const laps = rel => { const S = arena(); deckOf(S, ['thrust', 'upper']); if (rel) S.Run.relics[1].push('reverse'); S.G.vm('fillPile')(S.p, 3); return S.p.pile.slice(0, 2).map(x => (x.mu || []).length).join(); };
    ok('倒轉：倒過來那一輪兩端也對調，原本接上的照樣接上', laps(true) === '1,1' && laps(false) === '1,1', `有 ${laps(true)} 沒有 ${laps(false)}`); }
  { const G = loadGame(); G.worldStart([{ slot: 1, name: 'a', char: 'blade' }]); const S = { G }, D = [card(G, 'whirl'), card(G, 'zap'), card(G, 'dagger')]; G.Run.decks[1] = D;
    const a = S.G.runOp(1, { k: 'flip', u: D[0].u }), b = S.G.runOp(1, { k: 'flip', u: D[1].u }), c = S.G.runOp(1, { k: 'flip', u: D[2].u });
    ok('翻面：兩端不一樣的才能翻（兩端同色、空白不收）', a && D[0].fl === 1 && !b && !c, [a, b, c]); }
  { const hits = marks => { const S = arena(), G = S.G; let n = 0; foe(G, 790, 560); if (marks) { Object.assign(G.vm('END_MARKS'), { thrust: '-o', whirl: 'o-' }); G.vm('LINK_BONUS').o = { start: () => n++ }; }
      deckOf(S, ['thrust', 'whirl']); tick(S, 70, i => ({ lmb: i === 0, lmbP: i === 0 })); return n; };
    ok('形狀也對上的額外獎勵（接口，還沒有牌有形狀）：有就跑一次、沒有不跑', hits(true) === 1 && hits(false) === 0, `${hits(true)} ${hits(false)}`); }
  { const { G } = arena(), E = G.vm('ENDS'), bad = Object.entries(E).filter(([id, e]) => !G.CARDS[id] || !/^[-RBY]{2}$/.test(e) || (G.CARDS[id].mode && e[0] !== '-'));
    ok('兩端表：每張都是真的牌、只有紅藍黃空白、有出招方式的左端空白', !bad.length, bad); }
  // 兩端的變化（拿牌時少見）：白端
  { const { G } = arena(), V = G.vm('END_VARIANTS'), E = G.vm('ENDS'), bad = [];
    for (const id of Object.keys(G.CARDS)) for (const [v, X] of Object.entries(V)) {
      const e0 = [...(E[id] || '--')];
      if (!X.ok(e0.slice(), id)) continue;
      for (let k = 0; k < 20; k++) { const e = X.roll(e0.slice());
        if (!e.every(x => /^[-WRBY]$/.test(x)) || (G.CARDS[id].mode && e[0] !== '-') || e.some((x, i) => (x === '-') !== (e0[i] === '-')) || e.join() === e0.join()) { bad.push(`${id} ${v} ${e0.join('')}→${e.join('|')}`); break; } } }
    const blank = Object.keys(G.CARDS).filter(id => !E[id] && Object.values(V).some(X => X.ok(['-', '-'], id)));
    ok('變化：每種都真的改了兩端、格式對；有出招方式的左端還是空白；不會把空白端填上；兩端空白的牌不出變化', !bad.length && !blank.length, bad.concat(blank).slice(0, 5)); }
  { const { G } = arena(), L = G.vm('linkCol'), c = (id, e) => Object.assign(G.makeCard(id), e ? { e } : {});
    const r = [L(c('thrust'), c('heavy')), L(c('thrust', ['B', 'B']), c('heavy')),   // 突刺右紅接不上重斬左藍；右端是藍就接上
      L(c('thrust'), c('heavy', ['W', '-'])), L(c('thrust', ['B', 'W']), c('heavy', ['W', '-'])), L(c('thrust', ['B', 'W']), c('dagger')),   // 白端：接什麼都可以；兩個白照送；空白端還是接不上
      L(c('thrust'), c('heavy', ['Y', '-']))];   // 顏色不一樣：重斬左端黃接不上紅
    ok('變化接得上：白端（白碰白照送、碰空白不接）；顏色不一樣接不上', r.join() === ',B,R,R,,', r); }
  { const G = loadGame(); G.worldStart([{ slot: 1, name: 'a', char: 'blade' }]); const z = card(G, 'zap'), w = Object.assign(card(G, 'zap'), { e: ['Y', 'W'] }); G.Run.decks[1] = [z, w];
    ok('翻面看牌自己的兩端（雷刃兩端黃不能翻；變成一端白就能翻）', !G.runOp(1, { k: 'flip', u: z.u }) && G.runOp(1, { k: 'flip', u: w.u }) && w.fl === 1); }
  { const got = ch => { const S = arena(); S.G.CFG.DECK.variant = ch; return S.G.vm('cardChoices')(1, 30).filter(c => c.v).length; };
    ok(`拿牌時出變化：機會 1 全部有（兩端空白的除外）、機會 0 都沒有`, got(1) > 15 && got(0) === 0, [got(1), got(0)]); }
  { const S = arena(), G = S.G, E = G.vm('ENDS'); G.CFG.DECK.variant = 0; const L = [], bad = [];
    for (let k = 0; k < 20; k++) L.push(...G.vm('cardChoices')(1, 30));
    for (const c of L) { const e0 = E[c.id] || '--', e = c.e || ['-', '-'];
      if (!/^[RBY-]$/.test(e[0]) || !/^[RBY-]$/.test(e[1]) || e.some((x, i) => (x === '-') !== (e0[i] === '-'))) bad.push(`${c.id} ${e0}→${e.join('')}`); }
    const cols = new Set(L.flatMap(c => c.e || []).filter(x => x !== '-')), start = G.Run.decks[1].filter(c => c.e).length;
    const same = L.filter(c => c.e && c.e.join('') !== (E[c.id] || '--')).length;
    ok('拿牌時兩端顏色隨機：有顏色的端重抽（三色都會出、常常跟表上不一樣），空白的照舊（有出招方式的左端還是空白）；起始牌組照表', !bad.length && cols.size === 3 && same > L.length / 3 && !start, [bad.slice(0, 3), [...cols].join(''), same + '/' + L.length, start]); }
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
  S.G.enterRoom(p, nb.id, null); p.x = dp.x + dx * 60; p.y = dp.y + dy * 60;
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
  ok('蓄爆 3 層：祕術師右鍵引爆每層毒多打 3、用完歸零', b[0] === a[0] + 10 * 3 * loadGame().CFG.CARD.primePer && b[1] === 0, `沒有 ${a[0]}　3 層 ${b[0]}`);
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
  // 祈禱：身邊的光球全部吸過來，每顆讓自己和隊友回 per 血、吸走的光球消失、站著不能動；附近沒有光球放不出來（也不進冷卻）；太遠的不吸
  const fix = (near, far) => { const S = arena(['medic', 'blade']), { G, W, p } = S, q = W.players[1]; q.x = 650; p.hp = q.hp = 20; p.cd = 0;
    // 光球放在人撿不到的地方，只靠祈禱拿
    for (let i = 0; i < near; i++) W.orbs.push({ id: 900 + i, slot: p.slot, rm: p.room, x: p.x - 120, y: p.y + 100, t: 0 });
    for (let i = 0; i < far; i++) W.orbs.push({ id: 950 + i, slot: p.slot, rm: p.room, x: p.x - 500, y: p.y, t: 0 });
    G.stepPlayer(p, { mx: 0, my: 0, rmb: true, aim: 0, ax: 900, ay: 500 }, DT); G.worldUpdate(DT);
    const x0 = p.x; for (let i = 0; i < 10; i++) { G.stepPlayer(p, { mx: 1, my: 0, aim: 0, ax: 900, ay: 500 }, DT); G.worldUpdate(DT); }
    return { me: Math.round(p.hp), mate: Math.round(q.hp), orbs: W.orbs.length, cd: p.cd, moved: Math.round(p.x - x0) }; };
  const f0 = fix(0, 2), f3 = fix(3, 2), per = loadGame().CHARS.medic.rmb.per;
  ok('祈禱：身邊 3 顆光球 → 自己和隊友各回 3×每顆、吸走的不見（遠的 2 顆留著）、站著不動', f3.me === 20 + 3 * per && f3.mate === 20 + 3 * per && f3.orbs === 2 && f3.moved === 0, JSON.stringify(f3));
  ok('祈禱：附近沒有光球放不出來（不回血、不進冷卻、照常走）', f0.me === 20 && f0.cd === 0 && f0.moved > 0 && f0.orbs === 2, JSON.stringify(f0));
  ok('祈禱：房主照地上真的有的光球算（地上沒有，隊友亂送也不回血）', (() => { const S = arena(['medic']), { G, p } = S; p.hp = 10; G.applyAct(p, { k: 'repair', n: 99 }); return Math.round(p.hp) === 10; })());
  // 撿光球：受傷的人走過去回 orbHeal 血；滿血的人撿不起來（留給隊友）；放久了消失
  const pick = (hp, wait = 0.1) => { const S = arena(['blade']), { G, W, p } = S; p.hp = hp; W.orbs.push({ id: 990, slot: p.slot, rm: p.room, x: p.x + 10, y: p.y, t: 0 }); for (let i = 0; i < wait * 60; i++) G.worldUpdate(DT); return { hp: Math.round(p.hp), left: W.orbs.length }; };
  const K = loadGame().CFG.CARD, hurtP = pick(50), fullP = pick(110), old = (() => { const S = arena(['blade']), { G, W, p } = S; W.orbs.push({ id: 991, slot: 1, rm: p.room, x: p.x + 400, y: p.y, t: 0 }); for (let i = 0; i < (K.orbLife + 0.5) * 60; i++) G.worldUpdate(DT); return W.orbs.length; })();
  ok('光球：受傷的人走過去撿回血；滿血撿不起來；放久了消失', hurtP.hp === 50 + K.orbHeal && hurtP.left === 0 && fullP.hp === 110 && fullP.left === 1 && old === 0, `受傷 ${JSON.stringify(hurtP)}　滿血 ${JSON.stringify(fullP)}　放久剩 ${old}`);
  // 被動（照搬 Cubeborn 的三個職業）：同一件事換角色做，有被動的跟沒有的比
  const hurt = ch => { const S = arena([ch]), { G, p } = S; p.inv = 0; p.dInv = 0; p.armor = 0; const h0 = p.hp; G.vm('hurtPlayer')(p, 20, null); return Math.round((h0 - p.hp) * 10) / 10; };
  ok('守墓騎士被動：受到傷害 −10%（竊影者照算）', hurt('guard') === 18 && hurt('blade') === 20, `守墓騎士 ${hurt('guard')}　竊影者 ${hurt('blade')}`);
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
  ok('驅魔神官被動：救人快 50%、救起來 60% 血（守墓騎士救照平常）', rm[0] < rg[0] * 0.7 && rm[1] === 60 && rg[1] === Math.round(loadGame().CFG.REVIVE.hp * 100), `驅魔神官 ${rm[0]} 秒 ${rm[1]}%　守墓騎士 ${rg[0]} 秒 ${rg[1]}%`);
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

// ---------- 4. 融合 ----------
{
  const G = loadGame();
  G.worldStart([{ slot: 1, name: 'a', char: 'blade' }]);
  const mk = (id, tr) => card(G, id, tr);
  const fl = c => Object.assign(c, { fl: 1 }), ends = (id, e) => Object.assign(mk(id), { e });
  let r = G.fuseResult(mk('thrust'), [mk('whirl')], 'B');
  ok('融合：接法自己選（突刺右紅、迴旋左紅，選藍也行）；主牌不變，副牌帶著自己的特性接成第二段；兩端＝突刺的左＋迴旋的右', r.id === 'thrust' && JSON.stringify(r.fu) === '[{"id":"whirl","tr":["spin"],"col":"B"}]' && r.e.join('') === 'BB', JSON.stringify(r));
  ok('不看兩頭顏色：顏色對不上也能融（突刺右紅、連刺左藍，三種都行）', ['R', 'B', 'Y'].every(k => G.canFuse(mk('thrust'), [mk('double')], k)));
  ok('兩端空白的基本牌也能融（斬＋斬）；沒選接法不能融', G.canFuse(mk('slash'), [mk('slash')], 'Y') && !G.canFuse(mk('slash'), [mk('slash')], null) && !G.canFuse(mk('slash'), [mk('slash')], 'X'));
  ok('先幫忙選的接法：兩頭對上的顏色（突刺右紅＋迴旋左紅＝紅；對不上＝不選）', G.vm('fuseSuggest')(mk('thrust'), mk('whirl')) === 'R' && G.vm('fuseSuggest')(mk('thrust'), mk('double')) === null);
  { const m = Object.assign(mk('thrust'), { fu: [{ id: 'whirl', tr: [], col: 'R' }], e: ['B', 'B'] });
    ok('融過的牌當主牌：接在最後一段後面', G.fuseResult(m, [mk('heavy')], 'Y').fu.map(x => x.id + x.col).join() === 'whirlR,heavyY'); }
  { const s2 = Object.assign(mk('whirl'), { fu: [{ id: 'heavy', tr: [], col: 'B' }], e: ['R', 'Y'] });
    ok('融過的牌當副牌：它的段照順序搬過來（自己的接法不變）、右頭照它', G.fuseResult(mk('thrust'), [s2], 'R').fu.map(x => x.id + x.col).join() === 'whirlR,heavyB' && G.fuseResult(mk('thrust'), [s2], 'R').e[1] === 'Y'); }
  { let m = mk('dagger'); for (let i = 0; i < 3; i++) { const t = G.fuseResult(m, [mk('dagger')], 'R'); m = Object.assign(m, { fu: t.fu, e: t.e }); }
    ok('沒有段數上限：融三次（四段）還能再融', m.fu.length === 3 && G.canFuse(m, [mk('dagger')], 'B')); }
  r = G.fuseResult(mk('whirl'), [mk('toss')]);
  ok('特別配方：迴旋＋投擲＝迴旋鏢（拿掉飛出去、換成迴旋鏢，不接段、不選接法）', r.rc === 'boomerang' && r.tr.includes('boomerang') && !r.tr.includes('fly') && !r.fu.length && G.canFuse(mk('whirl'), [mk('toss')]), r.tr.join());
  r = G.fuseResult(mk('toss'), [mk('whirl')]);
  ok('特別配方不分主副', r.rc === 'boomerang');
  r = G.fuseResult(mk('double'), [mk('toss')]);
  ok('特別配方：連刺＋投擲＝千刃', r.rc === 'fan3' && r.tr.includes('fan3'), r.tr.join());
  ok('蓄力牌當副牌：紅選不了、藍黃可以；當主牌三種都行', !G.canFuse(mk('heavy'), [mk('bigcharge')], 'R') && G.canFuse(mk('heavy'), [mk('bigcharge')], 'B') && G.canFuse(mk('heavy'), [mk('bigcharge')], 'Y') && ['R', 'B', 'Y'].every(k => G.canFuse(mk('bigcharge'), [mk('heavy')], k)));
  ok('黃的一組只能有一種出手方式（蓄力斬黃接審判不行、藍可以）；搭箭不能當主牌', !G.canFuse(mk('bigcharge'), [mk('judge')], 'Y') && G.canFuse(mk('bigcharge'), [mk('judge')], 'B') && !G.canFuse(mk('nockcard'), [mk('whirl')], 'B'));
  ok('同一張不能融自己', !G.canFuse(G.Run.decks[1][0], [G.Run.decks[1][0]], 'B'));
  // 牌堆裡的那張也跟著變：主牌原地改、編號不變
  const W = G.W, p = W.players[0], room = G.Run.rooms.find(x => x.kind === 'fusion');
  G.enterRoom(p, room.id, null);
  const D = G.Run.decks[1]; D.push(mk('whirl'), mk('toss'));
  const a = D.find(c => c.id === 'whirl'), b = D.find(c => c.id === 'toss'), n0 = D.length;
  ok('融合台：融合成功、兩張變一張、主牌編號不變', G.runOp(1, { k: 'fuse', u: [a.u, b.u] }) && D.length === n0 - 1 && D.includes(a) && a.rc === 'boomerang');
  ok('融合台每人只能用一次', !G.runOp(1, { k: 'fuse', u: [D[0].u, D.find(c => c !== D[0]).u], col: 'B' }));
}
// 融合好的牌裡面照一招的節奏出：紅＝一段打完接下一段（第二段準備動作變短）、黃＝同一下出；都從人身上出
{ const run = col => { const S = arena(), G = S.G, e = foe(G, 650, 500), c = card(G, 'dagger'); if (col) c.fu = [{ id: 'whirl', tr: [], col }];
    S.Run.decks[1] = [c]; S.p.pile = []; const hits = []; for (let i = 0; i < 60; i++) { const d0 = dmgOf(e); tick(S, 1, () => ({ lmb: i === 0, lmbP: i === 0 })); if (dmgOf(e) > d0) hits.push(i); } return { d: Math.round(dmgOf(e)), hits }; };
  const r = run('R'), y = run('Y'), n = run(null);
  { const S = arena(), G = S.G, e = foe(G, 650, 500), c = card(G, 'slash'), t = G.fuseResult(c, [card(G, 'slash')], 'Y'); Object.assign(c, { fu: t.fu, e: t.e });
    S.Run.decks[1] = [c]; S.p.pile = []; const hits = []; for (let i = 0; i < 60; i++) { const d0 = dmgOf(e); tick(S, 1, () => ({ lmb: i === 0, lmbP: i === 0 })); if (dmgOf(e) > d0) hits.push(i); }
    ok('兩張空白的斬融成黃：同一下出（一個時間點挨兩刀）', hits.length === 1 && Math.round(dmgOf(e)) === 2 * G.CARDS.slash.dmg, JSON.stringify({ hits, d: Math.round(dmgOf(e)) })); }
  { const S = arena(), G = S.G, e = foe(G, 650, 500), c = card(G, 'dagger'); for (let i = 0; i < 3; i++) { const t = G.fuseResult(c, [card(G, 'dagger')], 'R'); Object.assign(c, { fu: t.fu, e: t.e }); }
    S.Run.decks[1] = [c]; S.p.pile = []; const hits = []; for (let i = 0; i < 120; i++) { const d0 = dmgOf(e); tick(S, 1, () => ({ lmb: i === 0, lmbP: i === 0 })); if (dmgOf(e) > d0) hits.push(i); }
    ok('融三次的牌（四段短刀、紅）：四段一前一後都打出去', hits.length === 4 && Math.round(dmgOf(e)) === 4 * G.CARDS.dagger.dmg, JSON.stringify({ hits, d: Math.round(dmgOf(e)) })); }
  ok('融合的牌（紅）：兩段一前一後打（都打到）；（黃）：兩段同一下；沒融只有一段', r.hits.length === 2 && r.hits[1] > r.hits[0] && y.hits.length === 1 && y.d === r.d && n.d < r.d, JSON.stringify([r, y, n])); }

// ---------- 4b. 寶石（步驟 3）：亮不亮、孔、敲碎、每種數字 ----------
{
  const S = arena(['blade', 'blade']), G = S.G, { p, Run, W } = S, q = W.players[1], V = G.CFG.GEM.per, R = G.vm('RUN_OPS');
  const mk = (id, e, g) => Object.assign(card(G, id), e ? { e } : {}, g ? { g } : {}), st = (slot = 1) => G.vm('gemStats')(slot);
  const a = mk('slash', ['-', 'R'], [null, 'def']), b = mk('slash', ['R', '-'], ['hp', null]);
  Run.decks[1] = [a, b]; const on = st(); Run.decks[1] = [b, a]; const off = st();
  ok('排成接上時寶石亮（兩邊孔裡的都亮）、拆開就暗', on.n === 2 && on.def === V.def && on.hp === V.hp && off.n === 0, JSON.stringify([on.n, off.n]));
  { const c = mk('slash', ['R', 'B'], ['def', null]); c.fl = 1;
    ok('翻面：寶石跟著那一頭換邊', JSON.stringify(G.vm('gemsOf')(c)) === '[null,"def"]'); }
  { const c = mk('slash', ['-', '-']); Run.decks[1] = [c]; Run.gems[1] = ['str'];
    const before = G.vm('hasSocket')(c, 0), put0 = R.gem(1, { from: { b: 0 }, to: { u: c.u, s: 0 } });
    const smash = R.smash(1, { b: 0, u: c.u, s: 0, col: 'B' }), after = G.vm('hasSocket')(c, 0);
    ok('空白頭沒有孔（嵌不上）；敲碎一顆把它染藍，就多一個孔、寶石用掉', !before && !put0 && smash && after && G.vm('cardEnds')(c)[0] === 'B' && Run.gems[1].length === 0); }
  { const c = mk('slash', ['R', 'R']); Run.decks[1] = [c]; Run.gems[1] = ['str', 'hp'];
    const put = R.gem(1, { from: { b: 0 }, to: { u: c.u, s: 0 } }), swap = R.gem(1, { from: { b: 0 }, to: { u: c.u, s: 0 } }), back = R.gem(1, { from: { u: c.u, s: 0 }, to: 'bag' });
    ok('嵌寶石：放到空孔＝嵌上；放到有寶石的孔＝互換（舊的回寶石欄）；拿下來回寶石欄', put && swap && back && !c.g && Run.gems[1].slice().sort().join() === 'hp,str', JSON.stringify(Run.gems[1])); }
  // 每種數字
  const lit = (slot, ...ids) => { const L = [], n = ids.length; for (let i = 0; i <= n; i++) L.push(mk('slash', [i ? 'R' : '-', i < n ? 'R' : '-'], [i ? ids[i - 1] : null, null])); Run.decks[slot] = L; };   // 一排接上，每條接縫右邊那張的左頭嵌一顆
  lit(1, 'def'); p.inv = 0; p.dInv = 0; p.armor = 0; p.hp = 100;
  G.vm('hurtPlayer')(p, 54, null);
  ok(`防禦 ${V.def}：受傷 ×100/${100 + V.def}`, Math.abs(100 - p.hp - 54 * 100 / (100 + V.def)) < 1e-6, (100 - p.hp).toFixed(3));
  lit(1, 'dash'); p.dashCd = 0; p.act = null; p.combo = null; G.stepPlayer(p, { mx: 1, my: 0, dash: true, aim: 0, ax: p.x + 100, ay: p.y }, DT);
  ok(`衝刺急速 ${V.dash}：冷卻 ${G.CFG.PLAYER.dash.cd} → ${(G.CFG.PLAYER.dash.cd * 100 / (100 + V.dash)).toFixed(2)}`, p.dashCd.toFixed(2) === (G.CFG.PLAYER.dash.cd * 100 / (100 + V.dash)).toFixed(2), p.dashCd.toFixed(3));
  { const c = mk('slash', ['-', '-']); c.fu = [0, 1, 2, 3].map(() => ({ id: 'slash', tr: [], col: 'R', g: ['speed', 'speed'] })); Run.decks[1] = [c];
    ok(`融好的牌裡面鎖住的寶石永遠亮；移動速度疊到 +${G.CFG.GEM.speedMax * 100}% 停住（8 顆）`, st().n === 8 && Math.abs(st().speed - G.CFG.GEM.speedMax) < 1e-9, st().speed); }
  lit(2, 'guard'); q.room = p.room; q.down = false; q.gone = false; q.x = p.x + 200; q.y = p.y; const near = G.vm('guardNear')(p); q.x = p.x + 400; const far = G.vm('guardNear')(p);
  ok(`隊友防禦：隊友在 ${G.CFG.CARD.giftR} 內才吃到 +${V.guard}`, near === V.guard && far === 0, [near, far]);
  { const e = foe(G, p.x + 40, p.y); lit(1); const d0 = (G.vm('hitEnemy')(e, 10, 1, {}), 5000 - e.hp); e.hp = 5000; lit(1, 'str'); G.vm('hitEnemy')(e, 10, 1, {});
    ok(`力量寶石：每一下 +${V.str}（常駐）`, d0 === 10 && 5000 - e.hp === 10 + V.str, [d0, 5000 - e.hp]); }
  { const e = foe(G, p.x + 40, p.y); lit(1, 'regen', 'charge'); p.cd = 5; q.cd = 5; q.x = p.x + 100; q.y = p.y;
    G.vm('ACT_APPLY').hit(p, { key: 'c' + Run.decks[1][0].u, ids: [e.id], a: 0 });
    ok(`回氣：打中自己右鍵冷卻 -${V.regen}；充能：${G.CFG.CARD.giftR} 內隊友右鍵冷卻 -${V.charge}`, Math.abs(p.cd - (5 - V.regen)) < 1e-9 && Math.abs(q.cd - (5 - V.charge)) < 1e-9, [p.cd, q.cd]); }
  { lit(1, 'hp'); const m0 = p.maxhp; G.vm('syncGemHp')(p); lit(1); const m1 = p.maxhp; G.vm('syncGemHp')(p);
    ok(`血量上限 +${V.hp}（拆掉就回去）`, m1 === m0 + V.hp && p.maxhp === m0, [m0, m1, p.maxhp]); }
  { lit(1, 'armor'); p.armor = 0; G.vm('gemArmor')(W.room != null ? Run.rooms[W.room] : Run.rooms.find(r => r.id === p.room)); ok(`開打護甲 +${V.armor}`, p.armor === V.armor, p.armor); }
  { const rate = gem => { lit(2, ...(gem ? ['revive'] : [])); p.down = true; p.rev = 0; q.x = p.x + 10; q.y = p.y; q.down = false; G.vm('updateRevive')(0.1); const r = p.rev; p.down = false; return r; };
    const r0 = rate(false), r1 = rate(true); ok(`救人：快 ${V.revive * 100}%`, Math.abs(r1 / r0 - (1 + V.revive)) < 1e-9, [r0, r1]); }
  { const m = mk('slash', ['-', 'R'], ['hp', 'def']), s2 = mk('slash', ['B', 'Y'], ['str', 'dash']); Run.decks[1] = [m, s2];
    const ok1 = G.vm('fuseCards')(1, { u: [m.u, s2.u], col: 'B' });
    ok('融合：主牌右頭、副牌左頭的寶石鎖進接縫（永遠亮），左頭照主牌、右頭照副牌', ok1 && JSON.stringify(m.fu[0].g) === '["def","str"]' && JSON.stringify(G.vm('gemsOf')(m)) === '["hp","dash"]' && st().n === 2, JSON.stringify(m)); }
  { const c = mk('slash', ['R', 'R'], ['hp', 'def']); c.fu = [{ id: 'slash', tr: [], col: 'R', g: ['str'] }]; Run.decks[1] = [c, mk('slash'), mk('slash'), mk('slash')]; Run.gems[1] = [];
    G.vm('takeCard')(1, c.u); ok('刪牌：兩頭沒鎖住的寶石回寶石欄，鎖在牌裡的跟著牌沒了', Run.gems[1].slice().sort().join() === 'def,hp', Run.gems[1].join()); }
  { Run.gems[1] = []; const r = Run.rooms.find(x => x.kind === 'elite'); G.vm('ROOM_STEPS').reward.start(r);
    const o1 = Run.offers[1].find(o => o.k === 'gems'); G.vm('RUN_OPS').pick(1, { n: Run.offers[1].indexOf(o1), c: 0 });
    ok(`精英：每人 ${G.CFG.GEM.elite} 顆寶石，全部拿（嵌進孔＋寶石欄）`, G.vm('gemCount')(1).bag + G.vm('gemCount')(1).on >= G.CFG.GEM.elite && !Run.offers[1].some(o => o.k === 'gems') && Run.offers[2].some(o => o.k === 'gems' && o.list.length === G.CFG.GEM.elite)); }
  { // 拿到寶石直接嵌：會亮的空孔（接縫顏色對上、孔空著）照順序嵌，孔用完的進寶石欄；沒有會亮的空孔全部進寶石欄
    const give = ends => { Run.decks[1] = ends.map(e => mk('slash', e)); Run.gems[1] = []; G.vm('giveGems')(1, ['str', 'hp', 'def']); return { on: Run.decks[1].map(c => G.vm('gemsOf')(c).join('|')).join(' '), bag: Run.gems[1].join() }; };
    const lit = give([['-', 'R'], ['R', 'B']]), none = give([['-', 'R'], ['B', 'B']]);
    ok('拿到寶石：先嵌進會亮的空孔（前一張右頭、後一張左頭），多的進寶石欄；沒有會亮的孔全部進寶石欄', lit.on === '|str hp|' && lit.bag === 'def' && none.on === '| |' && none.bag === 'str,hp,def', JSON.stringify([lit, none]));
    Run.decks[1] = [mk('slash', ['-', 'R']), mk('slash', ['R', 'B'])]; Run.gems[1] = []; Run.offers[1] = [{ k: 'gem', list: ['speed', 'hp', 'def'] }]; G.vm('RUN_OPS').pick(1, { n: 0, c: 0 });
    ok('選一顆寶石（升級、密室）也直接嵌', G.vm('gemsOf')(Run.decks[1][0])[1] === 'speed' && !Run.gems[1].length); }
  const gone = ['breathcut', 'gbreath', 'breathvial', 'breathstaff', 'bspade'];
  ok('刪掉的牌（調息斬、調息劈、調息杖、調息鏟、回氣瓶）和特性（回氣、充能）不會再出現', gone.every(id => !G.CARDS[id]) && !G.TRAITS.breath && !G.TRAITS.charge && Object.values(G.CHARS).every(C => C.pool.every(id => G.CARDS[id])) && Object.values(G.CARDS).every(c => !(c.tr || []).some(t => !G.TRAITS[t])));
}

// ---------- 4c. 寶石合成（步驟 4）：同一類 ×1.2、不同類十種新效果、同名只算一次、拿不下來 ----------
{
  const S = arena(['blade', 'blade']), G = S.G, { p, Run, W } = S, q = W.players[1], V = G.CFG.GEM.per, K = G.CFG.GEM.combo, R = G.vm('RUN_OPS'), st = (slot = 1) => G.vm('gemStats')(slot);
  const fused = (slot, ...pairs) => { Run.decks[slot] = [Object.assign(card(G, 'slash'), { e: ['-', '-'], fu: pairs.map(g => ({ id: 'slash', tr: [], col: 'R', g })) })]; return Run.decks[slot][0]; };
  const reset = () => { for (const x of [p, q]) Object.assign(x, { str: 0, strT: 0, strL: [], armor: 0, inv: 0, dInv: 0, cd: 0, hp: x.maxhp, down: false, gone: false, room: p.room, act: null, combo: null }); q.x = p.x + 60; q.y = p.y; Run.decks[2] = [card(G, 'slash')]; };
  fused(1, ['hp', 'hp']); ok(`同一類合成：血量上限 ${V.hp}＋${V.hp} → ×${G.CFG.GEM.same}`, Math.abs(st().hp - (V.hp * 2) * G.CFG.GEM.same) < 1e-9, st().hp);
  fused(1, ['hp', 'def']); ok(`同一類不同種：血量上限 ${V.hp * G.CFG.GEM.same}、防禦 ${V.def * G.CFG.GEM.same}`, Math.abs(st().hp - V.hp * 1.2) < 1e-9 && Math.abs(st().def - V.def * 1.2) < 1e-9 && !Object.keys(st().fx).length, [st().hp, st().def]);
  fused(1, ['speed', 'def']); ok('不同類：兩顆照留＋新效果', st().def === V.def && Math.abs(st().speed - V.speed) < 1e-9 && st().fx.dashInv === 1, JSON.stringify(st().fx));
  const one = (d => d)(G.vm('gemPair')('speed', 'def').combo.k);
  // 1. 移動＋防禦：衝刺無敵；兩顆一樣的新效果不疊
  reset(); fused(1, ['speed', 'def'], ['dash', 'armor']); p.dashCd = 0; G.stepPlayer(p, { mx: 1, my: 0, dash: true, aim: 0, ax: p.x + 100, ay: p.y }, DT);
  ok(`合成（移動＋防禦）：衝刺無敵 ${G.CFG.PLAYER.dash.inv} → ${K.dashInv}；兩顆同樣的新效果不疊`, Math.abs(p.dInv + DT - K.dashInv) < 0.02 && one === 'dashInv', p.dInv.toFixed(3));
  // 2. 移動＋傷害：衝刺後第一下沒有準備動作
  { reset(); fused(1, ['speed', 'str']); p.pile = []; p.dashCd = 0; G.stepPlayer(p, { mx: 1, my: 0, dash: true, aim: 0, ax: p.x + 100, ay: p.y }, DT);
    for (let k = 0; k < 20; k++) G.stepPlayer(p, { mx: 0, my: 0, aim: 0, ax: p.x + 100, ay: p.y }, DT);
    G.vm('startCard')(p); const h1 = p.act && p.act.hitAt; p.act = null; p.combo = null; G.vm('startCard')(p); const h2 = p.act && p.act.hitAt;
    ok('合成（移動＋傷害）：衝刺停下後的第一下準備動作 0，第二下照舊', h1 === 0 && h2 > 0, [h1, h2]); }
  // 3. 移動＋右鍵
  { reset(); fused(1, ['speed', 'rmbcd']); p.dashCd = 2; G.vm('startRmb')(p, 1, 0); ok(`合成（移動＋右鍵）：按右鍵衝刺冷卻 −${K.rmbDash}`, Math.abs(p.dashCd - (2 - K.rmbDash)) < 1e-9, p.dashCd); }
  // 4. 移動＋幫隊友：衝刺穿過隊友（自己電腦回報、房主給護甲），同一個隊友隔一段時間
  { reset(); fused(1, ['speed', 'guard']); q.x = p.x + 40; p.dashCd = 0;
    for (let k = 0; k < 6; k++) G.stepPlayer(p, { mx: 1, my: 0, dash: k === 0, aim: 0, ax: p.x + 100, ay: p.y }, DT);
    const a1 = [p.armor, q.armor]; G.vm('ACT_APPLY').pass(p, { s: 2, x: q.x, y: q.y }); const a2 = [p.armor, q.armor];
    ok(`合成（移動＋幫隊友）：衝刺穿過隊友兩人各 +${K.passArmor} 護甲；${K.passCd} 秒內同一個隊友不再給`, a1[0] === K.passArmor && a1[1] === K.passArmor && a2[0] === K.passArmor, JSON.stringify([a1, a2])); }
  // 5. 防禦＋傷害：護甲被打光那一下力量 +1
  { reset(); fused(1, ['def', 'str']); p.armor = 5; G.vm('hurtPlayer')(p, 20, null); const s1 = p.str; reset(); fused(1, ['def', 'str']); p.armor = 50; G.vm('hurtPlayer')(p, 20, null);
    ok('合成（防禦＋傷害）：護甲被打光那一下力量 +1 層（沒打光不給）', s1 === 1 && p.str === 0, [s1, p.str]); }
  // 6. 防禦＋右鍵：被打到右鍵冷卻 −1，每秒最多一次
  { reset(); fused(1, ['def', 'rmbcd']); p.cd = 5; G.vm('hurtPlayer')(p, 5, null); const c1 = p.cd; p.inv = 0; G.vm('hurtPlayer')(p, 5, null);
    ok(`合成（防禦＋右鍵）：被打到右鍵冷卻 −${K.rmbHurtCd}（${K.rmbHurtEvery} 秒內只一次）`, Math.abs(c1 - (5 - K.rmbHurtCd)) < 1e-9 && p.cd === c1, [c1, p.cd]); }
  // 7. 防禦＋幫隊友：自己倒地，附近隊友 +護甲
  { reset(); fused(1, ['def', 'guard']); p.hp = 1; G.vm('hurtPlayer')(p, 999, null); ok(`合成（防禦＋幫隊友）：自己倒地時 ${G.CFG.CARD.giftR} 內隊友 +${K.downArmor} 護甲`, p.down && q.armor === K.downArmor, q.armor); }
  // 8. 傷害＋右鍵：右鍵打中幾隻怪力量 +幾層（一次最多 3）
  { reset(); fused(1, ['str', 'rmbcd']); const es = [0, 1, 2, 3, 4].map(k => foe(G, p.x + 30, p.y - 20 + k * 10));
    G.vm('ACT_APPLY').hit(p, { key: 'rmb', ids: es.map(e => e.id), a: 0 }); ok(`合成（傷害＋右鍵）：右鍵打中 5 隻 → 力量 +${K.rmbStrMax} 層`, p.str === K.rmbStrMax, p.str); for (const e of es) e.dead = true; }
  // 力量每次拿到各自計時
  { reset(); const T = G.CFG.STATUS.str.dur, up = s => { for (let i = 0; i < s * 60; i++) G.vm('worldUpdate')(1 / 60); };
    G.vm('giveStr')(p, 2, 1); up(6); G.vm('giveStr')(p, 2, 1); const a = [p.str, +p.strT.toFixed(1)]; up(4.5); const b = [p.str, +p.strT.toFixed(1)]; up(6); const c = p.str;
    ok(`力量每次各自計時 ${T} 秒（不設上限；到時間只扣那一次）`, a[0] === 4 && Math.abs(a[1] - (T - 6)) < 0.1 && b[0] === 2 && Math.abs(b[1] - (T - 4.5)) < 0.2 && c === 0, [a, b, c]); }
  // 9. 傷害＋幫隊友：附近隊友倒地，自己力量 +2
  { reset(); Run.decks[1] = [card(G, 'slash')]; fused(2, ['str', 'guard']); p.hp = 1; G.vm('hurtPlayer')(p, 999, null); ok(`合成（傷害＋幫隊友）：${G.CFG.CARD.giftR} 內隊友倒地，自己力量 +${K.mateDownStr} 層`, q.str === K.mateDownStr, q.str); }
  // 10. 右鍵＋幫隊友：救起隊友兩人右鍵冷卻清掉
  { reset(); Run.decks[1] = [card(G, 'slash')]; fused(2, ['rmbcd', 'guard']); p.down = true; p.hp = 0; p.rev = 0; p.cd = 5; q.cd = 5; q.x = p.x + 10;
    for (let k = 0; k < 600 && p.down; k++) G.vm('updateRevive')(DT);
    ok('合成（右鍵＋幫隊友）：救起隊友時兩人右鍵冷卻清掉', !p.down && p.cd === 0 && q.cd === 0, [p.down, p.cd, q.cd]); }
  // 合成的寶石拿不下來、敲不了；融合前就能算出會合成什麼
  { reset(); const c = fused(1, ['str', 'def']); Run.gems[1] = ['hp'];
    const t1 = R.gem(1, { from: { u: c.u, s: -1 }, to: 'bag' }), t2 = R.gem(1, { from: { u: c.u, s: 0 }, to: 'bag' });
    ok('合成的寶石拿不下來（孔裡沒有，從牌裡也拿不出）', !t1 && !t2 && JSON.stringify(c.fu[0].g) === '["str","def"]');
    const m = Object.assign(card(G, 'slash'), { e: ['-', 'R'], g: [null, 'speed'] }), sb = Object.assign(card(G, 'slash'), { e: ['R', '-'], g: ['def', null] });
    const r = G.vm('fuseResult')(m, [sb], 'R'); ok('融合前就知道會合成什麼（fuseResult 帶著接縫兩顆）', JSON.stringify(r.fu[0].g) === '["speed","def"]' && G.vm('gemPair')('speed', 'def').combo.k === 'dashInv'); }
}

// ---------- 4d. 取得方式和經濟（步驟 5） ----------
{
  const S = arena(['blade', 'blade']), G = S.G, { p, Run, W } = S, q = W.players[1], R = G.vm('RUN_OPS'), RN = G.CFG.RUN, P = RN.price;
  ok(`經驗：每一級要 ${RN.xp.base}、${RN.xp.base + RN.xp.grow}、${RN.xp.base + 2 * RN.xp.grow}…`, G.vm('xpNeed')(0) === 18 && G.vm('xpNeed')(1) === 20 && G.vm('xpNeed')(2) === 22);
  // 升級三選一：三種一定不一樣；沒能強化的牌不出強化；右鍵升級拿完不出；不夠三種多出牌
  { let diff = true, noUpg = true, noUp = true, fill = true; Run.lv = 2;
    for (let k = 0; k < 60; k++) {
      Run.offers[1] = []; Run.ups[1] = []; Run.decks[1] = [card(G, 'slash'), card(G, 'heavy')]; G.vm('addLevelOffer')(1);
      const t = Run.offers[1][0].list.map(x => x.t); if (new Set(t).size !== 3) diff = false;
      Run.offers[1] = []; Run.decks[1].forEach(c => { c.pw = RN.upg.max; }); G.vm('addLevelOffer')(1); if (Run.offers[1][0].list.some(x => x.t === 'upg')) noUpg = false;
      Run.offers[1] = []; Run.ups[1] = Object.keys(G.vm('RMB_UPS')).filter(id => G.vm('RMB_UPS')[id].ch === 'blade'); G.vm('addLevelOffer')(1);
      const t3 = Run.offers[1][0].list.map(x => x.t); if (t3.includes('up')) noUp = false; if (t3.join() !== 'card,card,gem') fill = false;
    }
    let first = 0, later = 0;
    for (let k = 0; k < 60; k++) for (const lv of [1, 2]) { Run.lv = lv; Run.offers[1] = []; Run.ups[1] = []; G.vm('addLevelOffer')(1); if (Run.offers[1][0].list.some(x => x.t === 'gem')) lv === 1 ? first++ : later++; }
    ok('第一次升級不出寶石（60 次 0 次）；之後的升級會出', first === 0 && later > 0, [first, later]);
    ok('升級三選一：三個類型都不一樣（60 次）', diff); ok('沒有能強化的牌就不出強化；右鍵升級拿完就不出', noUpg && noUp); ok('不夠三種就多出牌（只剩牌、寶石 → 牌、牌、寶石）', fill); }
  { Run.offers[1] = [{ k: 'lvl', list: [{ t: 'card' }, { t: 'gem' }, { t: 'upg' }] }]; R.pick(1, { n: 0, c: 0 }); const a = Run.offers[1][0];
    Run.offers[1] = [{ k: 'lvl', list: [{ t: 'card' }, { t: 'gem' }, { t: 'upg' }] }]; R.pick(1, { n: 0, c: 1 }); const b = Run.offers[1][0];
    Run.gems[1] = []; R.pick(1, { n: 0, c: 2 });
    ok('升級選了牌 → 再出 3 張選 1；選了寶石 → 3 顆選 1，選了進寶石欄', a.k === 'card' && a.list.length === 3 && b.k === 'gem' && b.list.length === 3 && Run.gems[1].length === 1 && !Run.offers[1].length); }
  // 強化
  { const c = card(G, 'slash'), base = G.cardDef(c).dmg; Run.decks[1] = [c]; Run.offers[1] = [{ k: 'lvl', list: [{ t: 'upg' }, { t: 'card' }, { t: 'gem' }] }];
    const noU = R.pick(1, { n: 0, c: 0 }), ok1 = R.pick(1, { n: 0, c: 0, u: c.u }), d1 = G.cardDef(c).dmg; G.vm('upgCard')(c); const d2 = G.cardDef(c).dmg;
    ok(`強化：沒選牌不行；一次基礎傷害 +${RN.upg.per * 100}%（${base} → ${d1} → ${d2}）、${RN.upg.max} 次後這張不能再強化`, !noU && ok1 && d1 === Math.round(base * 1.3) && d2 === Math.round(base * 1.6) && !G.vm('canUpg')(c), [base, d1, d2]);
    const h = G.vm('heavyDef')(G.cardDef(c)); ok('重箭這類倍率乘在強化後的傷害上', h.dmg === Math.round(d2 * G.CFG.CARD.heavyMul), h.dmg);
    const m = card(G, 'slash'), sb = Object.assign(card(G, 'slash'), { pw: 2 }); Run.decks[1] = [m, sb]; G.vm('fuseCards')(1, { u: [m.u, sb.u], col: 'R' });
    const can1 = G.vm('canUpg')(m); G.vm('upgCard')(m); G.vm('upgCard')(m); const can2 = G.vm('canUpg')(m);
    ok('融好的牌每段記自己的強化次數；還有段沒滿就能強化，強化一次每段 +1（滿的不加）', can1 && JSON.stringify([m.pw, m.fu[0].pw]) === '[2,2]' && !can2, JSON.stringify([m.pw, m.fu[0].pw]));
    p.pile = []; const key = 'c' + m.u + '+0'; ok('融進來的那一段打出去用自己的強化', G.moveDef(p, key).dmg === d2, G.moveDef(p, key).dmg); }
  // 密室：四種都出得來
  { const n = {}; for (let k = 0; k < 120; k++) { const r = G.vm('makeFloor')(0).find(x => x.kind === 'secret'); if (r) n[r.prize] = (n[r.prize] || 0) + 1; }
    ok('密室：遺物、寶石、強化、牌四種都出得來（120 張圖）', ['relic', 'gem', 'upg', 'card'].every(k => n[k] > 0), JSON.stringify(n)); }
  // 商店：買寶石、強化、染色；賣寶石進全隊搶、隊友買得到
  { const shop = Run.rooms.find(r => r.kind === 'shop'); G.enterRoom(p, shop.id, null); G.enterRoom(q, shop.id, null);
    const Sh = Run.shops[shop.id], g = Sh.goods[1]; Run.gold[1] = Run.gold[2] = 500; Run.gems[1] = ['hp']; Run.gems[2] = [];
    const c = Object.assign(card(G, 'slash'), { e: ['-', '-'] }); Run.decks[1] = [c, card(G, 'slash'), card(G, 'slash'), card(G, 'slash'), card(G, 'slash'), card(G, 'slash')];
    const k = g.map(x => x.k).join(), bg = R.buy(1, { g: 0 }), bu0 = R.buy(1, { g: 2 }), bu = R.buy(1, { g: 2, u: c.u }), bd = R.buy(1, { g: 3, u: c.u, s: 0, col: 'Y' });
    ok(`商店每人自己的：寶石 ${RN.shopGems}、強化、染色；買寶石進寶石欄、強化要選牌、染色改一頭`, k === 'gem,gem,upg,dye' && bg && !bu0 && bu && c.pw === 1 && bd && G.vm('cardEnds')(c)[0] === 'Y' && Run.gold[1] === 500 - P.gem - P.upg - P.dye, `${k} ${Run.gold[1]}`);
    const sold = R.sell(1, { b: 0 }), w = Sh.wares.findIndex(x => x && x.k === 'gem' && x.by === 1), g2 = Run.gold[1], bb = R.buy(2, { w });
    ok(`賣寶石 +${P.sell}，放進全隊搶照 ${P.gem} 賣、隊友買得到`, sold && w >= 0 && g2 === 500 - P.gem - P.upg - P.dye + P.sell && bb && Run.gems[2].length === 1 && Run.gold[2] === 500 - P.gem, [g2, Run.gold[2]]);
    G.vm('startFloor')(1); ok('換層：商店（含賣掉的寶石）不見', !Run.shops[shop.id]); }
}

// ---------- 5. 每個遺物：有／沒有 ----------
const drawIds = (G, S, ids, n) => { const { p, Run } = S; Run.decks[1] = ids.map(id => G.makeCard(id)); p.pile = []; p.laps = 0; return Array.from({ length: n }, () => G.vm('drawCard')(p).card.id).join(','); };
{ // 倒轉＋停手：翻完正著的一輪、停手，回到正著翻的第一張（不是倒過來那輪的第一張）
  const S = arena(); S.Run.relics[1].push('reverse'); drawIds(S.G, S, ['slash', 'heavy', 'thrust'], 3);
  for (let i = 0; i < (S.G.CFG.DECK.reset + 0.1) / DT; i++) S.G.stepPlayer(S.p, { mx: 0, my: 0, aim: 0, ax: 800, ay: 500 }, DT);
  const nx = S.G.vm('peekCards')(S.p, 1)[0].card.id;
  ok('倒轉：停手回到正著翻的第一張', nx === 'slash', nx); }
{ // 增生：換房間歸零
  const S = arena(); S.Run.relics[1].push('grow'); drawIds(S.G, S, ['slash', 'heavy'], 2);
  const before = S.p.laps; S.G.enterRoom(S.p, S.Run.rooms.find(r => r.kind === 'rest').id, null);
  ok('增生：換房間圈數歸零', before === 1 && S.p.laps === 0, `${before} → ${S.p.laps}`); }
// 牌組裡第一張箭、滾完射出去的招式代號（& 結尾）
const rolledKey = (G, S) => 'c' + S.Run.decks[1].find(c => G.CARDS[c.id].shot).u + '&';
const RELIC_TESTS = {
  // 加數值的（招式牌＋強化牌的角色才拿得到；數字加在 gemStats 上）
  coffin(G, S) { G.vm('syncGemHp')(S.p); return S.p.maxhp; },
  bonemail(G, S) { S.p.inv = 0; S.p.hp = 100; G.vm('hurtPlayer')(S.p, 30); return Math.round(S.p.hp); },
  boots(G, S) { const x0 = S.p.x; tick(S, 30, () => ({ mx: 1 })); return Math.round(S.p.x - x0); },
  gale(G, S) { tick(S, 2, i => ({ dash: i === 0, mx: 1 })); return +S.p.dashCd.toFixed(2); },
  sidestep(G, S) { const { p, Run } = S; Run.decks[1] = ['slash', 'heavy', 'thrust', 'whirl'].map(id => G.makeCard(id)); p.pile = []; G.vm('fillPile')(p, 4); const first = p.pile[0].u; G.stepPlayer(p, { mx: 1, my: 0, dash: true, aim: 0, ax: 800, ay: 500 }, DT); return p.pile[0].u === first ? '沒跳' : '跳過一張'; },
  finale(G, S) { const { p, Run } = S; Run.decks[1] = ['slash', 'heavy'].map(id => G.makeCard(id)); p.pile = []; const L = G.vm('peekCards')(p, 2); return L.map(x => x.key.endsWith('!') ? 'big' : '-').join(',') + ' 範圍 ' + G.moveDef(p, L[1].key).range; },
  // 被打中之後出兩張：第一張出手有無敵、第二張沒有（只管下一張）；走模擬層的被打（node 沒有畫面也要觸發）
  riposte(G, S) { const { p } = S; p.inv = 0; p.dInv = 0; G.vm('hurtPlayer')(p, 5, null); const inv = []; for (let k = 0; k < 2; k++) { p.dInv = 0; p.act = null; p.lcd = 0; G.vm('startCard')(p); inv.push(p.dInv > 0 ? 1 : 0); } return inv.join(','); },
  // 翻牌的順序：照牌組翻 n 張，回傳牌的代號
  reverse(G, S) { return drawIds(G, S, ['slash', 'heavy', 'thrust'], 6); },
  twin(G, S) { return drawIds(G, S, ['slash', 'heavy'], 3); },
  grow(G, S) { return drawIds(G, S, ['slash', 'heavy'], 5); },   // 第二輪起第一張多一張
  recall(G, S) { const { p, Run } = S; Run.decks[1] = ['slash', 'heavy', 'thrust'].map(id => G.makeCard(id)); p.pile = []; G.vm('drawCard')(p); G.vm('startRmb')(p, 0, 0); return G.vm('peekCards')(p, 1)[0].card.id; },
  // 紅接的一招（突刺 紅 上挑），突刺打出去以後衝刺：有＝不斷、衝完出上挑；沒有＝斷招
  dashcut(G, S) { const { p, Run } = S; Run.decks[1] = ['thrust', 'upper'].map(id => G.makeCard(id)); p.pile = []; p.dashCd = 0; let n = 0, d = false;
    for (let i = 0; i < 60; i++) { const a = p.act; if (a && a.segs && a.key !== (p.lastK || '')) { p.lastK = a.key; n++; } const go = !d && a && a.segs && a.done; if (go) d = true; G.stepPlayer(p, { mx: 0, my: 1, lmb: i === 0, lmbP: i === 0, dash: go, aim: 0, ax: p.x + 100, ay: p.y }, DT); G.worldUpdate(DT); }
    return n + ' 下'; },
  refuse(G, S) { const { Run } = S, r = Run.rooms.find(x => x.kind === 'fusion'); G.enterRoom(S.p, r.id, null); const D = Run.decks[1], mk = id => { const c = G.makeCard(id); D.push(c); return c.u; };
    const a = [mk('whirl'), mk('toss')], b = [mk('double'), mk('toss')];
    return [G.runOp(1, { k: 'fuse', u: a }), G.runOp(1, { k: 'fuse', u: b, col: 'B' })].join(','); },
};
{
  const G = loadGame();
  for (const id of G.RELIC_IDS) {
    if (!RELIC_TESTS[id]) { ok(`遺物「${G.RELICS[id].name}」有檢查`, false, '在 tests/cards.js 的 RELIC_TESTS 加一個'); continue; }
    const S0 = arena(), without = RELIC_TESTS[id](S0.G, S0);
    const S1 = arena(); S1.Run.relics[1].push(id); const withIt = RELIC_TESTS[id](S1.G, S1);
    ok(`遺物「${G.RELICS[id].name}」有／沒有不一樣`, JSON.stringify(without) !== JSON.stringify(withIt), `沒有 ${without}　有 ${withIt}`);
  }
}

// ---------- 5a. 守墓騎士的地形：裂地在盡頭冒出墓碑（擋怪、擋子彈）；衝撞自己撞到牆、柱子、墓碑就震一圈、墓碑碎掉 ----------
{
  const K = loadGame().CFG.CARD, R1 = loadGame().CHARS.guard.rmb;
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
  linger(G, S) { return pop(S, 700, 10).poison; },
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
  // 掘墓人（招式牌＋強化牌名單裡）：鏟起 640 那隻，拋向 820 那隻
  flingchain(G, S) { foe(G, 640, 500); foe(G, 820, 500, 'mite', { hp: 20 }); tick(S, 10, i => ({ rmb: i === 0 })); tick(S, 60, i => ({ rmb: i === 0 })); return S.p.cd > 0; },
  knockon(G, S) { foe(G, 640, 500); const e = foe(G, 820, 500); tick(S, 10, i => ({ rmb: i === 0 })); tick(S, 30, i => ({ rmb: i === 0 })); return Math.round(e.x); },
  flip(G, S) { G.vm('spawnBoss')('mother'); const b = S.W.boss; Object.assign(b, { x: 680, y: 500, hp: 5000, maxhp: 5000, cd: 99 }); S.p.x = 680 - b.r - 40; tick(S, 10, i => ({ rmb: i === 0 })); tick(S, 10, i => ({ rmb: i === 0 })); return b.stopT > 0; },
  walkpray(G, S) { orbAt(S, 500, 600); const x0 = S.p.x; tick(S, 15, i => ({ rmb: i === 0, mx: 1 })); return Math.round(S.p.x - x0) > 20; },
};
{
  const G = loadGame(), UPS = G.vm('RMB_UPS');
  for (const id of Object.keys(UPS)) {
    const U = UPS[id];
    if (!UP_TESTS[id]) { ok(`右鍵升級「${U.name}」有檢查`, false, '在 tests/cards.js 的 UP_TESTS 加一個'); continue; }
    const pre = U.rule === 'boost' ? X => { X.CFG.BOOST.chars = [U.ch]; } : null;   // 只給招式牌＋強化牌名單的升級：在名單裡測
    const S0 = arena([U.ch], pre), without = UP_TESTS[id](S0.G, S0);
    const S1 = arena([U.ch], pre); S1.Run.ups[1].push(id); const withIt = UP_TESTS[id](S1.G, S1);
    ok(`右鍵升級「${U.name}」有／沒有不一樣`, JSON.stringify(without) !== JSON.stringify(withIt), `沒有 ${without}　有 ${withIt}`);
  }
  // 升級的三選一偶爾出現；拿了就疊上去、同一個不會拿兩次；寶箱不會出現
  const S = arena(['guard']), { Run } = S, ups = new Set();
  for (let i = 0; i < 300; i++) { S.G.vm('addLevelOffer')(1); const o = Run.offers[1].pop(); for (const c of o.list) if (c.up) ups.add(c.up); }
  const chest = (() => { let n = 0; for (let i = 0; i < 40; i++) { S.G.vm('addCardOffer')(1); n += Run.offers[1].pop().list.filter(c => c.up).length; } return n; })();
  Run.offers[1] = [{ k: 'card', list: [{ up: 'roar' }] }, { k: 'card', list: [{ up: 'roar' }] }];
  const pk = S.G.vm('RUN_OPS').pick; pk(1, { n: 0, c: 0 }); pk(1, { n: 0, c: 0 });
  ok('右鍵升級：升級時偶爾出現（只有自己角色的）、寶箱不會；同一個不會拿兩次', ups.size === 3 && [...ups].every(id => UPS[id].ch === 'guard') && chest === 0 && JSON.stringify(Run.ups[1]) === '["roar"]', `出現過 ${[...ups]}　寶箱 ${chest}　拿到 ${Run.ups[1]}`);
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
    ok('掘坑：前面挖一個坑；被推進去的怪埋住不能動、坑填掉', S.W.pits.length === 0 && bur && still && pushed.stun > 0, `坑 ${S.W.pits.length} 埋 ${bur} 不動 ${still}`);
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
  const startDps = id => { const L = G.CHARS[id].start.flatMap(([k, n]) => Array(n).fill(k)).map(k => G.cardDef(G.makeCard(k))); let dmg = 0, t = 0; L.forEach((d, i) => { dmg += d.dmg * (d.dirs || [0]).length * (d.heavyshot && i === L.length - 1 ? heavyMul : 1); t += d.cancel; }); return dmg / t; };
  const R = G.CHAR_IDS.filter(ranged), pierce = R.flatMap(id => G.CHARS[id].pool.filter(k => G.cardDef(G.makeCard(k)).ignoreShield));
  ok('遠程角色的牌都不穿盾', R.length >= 2 && !pierce.length, `遠程：${R.join('、')}　穿盾的：${pierce.join('、') || '沒有'}`);
  const g = startDps('gunner'), b = startDps('blade');
  ok('盜墓遊俠起始牌組每秒傷害低於竊影者的七成', g < b * 0.7, `遊俠 ${g.toFixed(1)}、竊影者 ${b.toFixed(1)}`);
}

// 牌上的數字＝真的打出去的傷害：每一種加成（重箭、力量、連擊、甲擊）有／沒有，都拿牌上寫的跟實際打到怪扣的血比
{
  const realOf = (team, id, set) => {
    const S = arena([team]), c = S.G.vm('baseCard')(id); set(S.p, S.G);
    const shown = S.G.vm('realDmg')(c, true, S.p, true), base = S.G.vm('realDmg')(c, false), e = foe(S.G, 680, 500);
    return { shown, base, real: firstHit(S, c, e, 0) };
  };
  const CASES = [
    ['重箭（強弓自己一張＝最後一張）', 'gunner', 'aimshot', () => {}],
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

// 電腦玩家估牌組：搭箭在齊射前面，一輪每秒比沒搭箭高；nockArrange 把隔開的搭箭搬到齊射前面
{ const G = loadGame(); G.worldStart([{ slot: 1, name: 'a', char: 'gunner' }]);
  const own = id => card(G, id, G.CARDS[id].tr.slice()), lap = ids => { G.Run.decks[1] = ids.map(own); G.Run.decks[1].forEach(c => { c.e = '--'; }); return G.vm('deckLap')(1); };
  const withN = lap(['nockcard', 'nockcard', 'volley', 'shot']), without = lap(['shot', 'volley', 'shot']);
  const V = G.CARDS.volley.dmg, Sd = G.CARDS.shot.dmg;
  ok('一輪：搭箭兩支給齊射，齊射算多 2×0.5 支', Math.abs(withN.dmg - (V * 2 + Sd)) < 0.01 && Math.abs(without.dmg - (V + 2 * Sd)) < 0.01, `有搭箭 ${withN.dmg}、沒有 ${without.dmg}`);
  G.Run.decks[1] = ['volley', 'shot', 'nockcard'].map(own); G.vm('nockArrange')(1);
  const D = G.Run.decks[1].map(c => c.id).join(',');
  ok('電腦排牌：搭箭搬到齊射前面', D === 'nockcard,volley,shot', D);
  G.Run.decks[1] = ['volley', 'shot'].map(own); G.vm('nockArrange')(1);
  ok('電腦排牌：沒有搭箭就不動', G.Run.decks[1].map(c => c.id).join(',') === 'volley,shot'); }
// 電腦融合選接法：三種能融的接法裡，選整副牌一輪每秒最高的
{ const G = loadGame(); G.worldStart([{ slot: 1, name: 'a', char: 'great' }]);
  const D = G.Run.decks[1] = ['slash', 'heavy', 'slash'].map(id => card(G, id, G.CARDS[id].tr.slice())), [a, b] = D, v = {};
  for (const col of 'RBY') if (G.canFuse(a, [b], col)) { const res = G.fuseResult(a, [b], col); G.Run.decks[1] = [Object.assign({}, a, { fu: res.fu, e: res.e, fl: 0 }), D[2]]; v[col] = G.vm('deckLap')(1).dps; }
  G.Run.decks[1] = D;
  const pick = G.vm('lapCol')(1, [a.u, b.u], 'B'), top = Object.keys(v).sort((x, y) => v[y] - v[x])[0];
  ok('電腦融合選接法：選一輪每秒最高的', Object.keys(v).length > 1 && v[pick] === v[top] && G.Run.decks[1] === D, `${JSON.stringify(v)} 選 ${pick}`); }

// 爆擊：怪在破綻中（暈、自己出完招在喘、王休息和收招）被打到那一下 ×CRIT.mul；波及不算；數字事件帶 cr
{ const S = arena(), { G, W } = S, M = 1.5; G.CFG.CRIT.mul = M;
  const hit = G.vm('hitEnemy'), fx = []; W.onFx = ev => { if (ev.k === 'num') fx.push(ev); };
  const lost = (e, f) => { const h = e.hp; f(); return Math.round((h - e.hp) * 10) / 10; };
  const a = foe(G, 900, 300), b = foe(G, 900, 700, 'mite', { stun: 0 });
  ok('爆擊：暈住的怪 ×1.5、沒暈的照原本', lost(a, () => hit(a, 10, 1)) === 10 * M && lost(b, () => hit(b, 10, 1)) === 10, `暈 ${a.maxhp - a.hp}、沒暈 ${b.maxhp - b.hp}`);
  ok('爆擊：數字事件帶 cr', fx.length === 2 && fx[0].cr === 1 && fx[1].cr === 0, JSON.stringify(fx.map(f => f.cr)));
  const c = foe(G, 900, 500, 'mite', { stun: 0 }), first = lost(c, () => hit(c, 10, 1, { stun: 1 })), second = lost(c, () => hit(c, 10, 1));
  ok('爆擊：打暈的那一下不算、暈了之後下一下算（黃的一組照這個順序）', first === 10 && second === 10 * M, `${first}、${second}`);
  ok('爆擊：波及（帶電分出去、碎冰）不算', lost(a, () => hit(a, 10, 1, { shared: 1, noStr: 1, ignoreShield: 1 })) === 10);
  const ch = foe(G, 1100, 300, 'charger', { stun: 0, st: 'rec', t: 0 }), cw = foe(G, 1100, 700, 'charger', { stun: 0, st: 'wind', t: 0 });
  ok('爆擊：屍甲蟲撲完在喘算、蓄力中不算', lost(ch, () => hit(ch, 10, 1)) === 10 * M && lost(cw, () => hit(cw, 10, 1)) === 10);
  const sh = foe(G, 1100, 500, 'shield', { stun: 0, st: 'rec', t: 0, a: 0 });
  ok('爆擊：沒標 gap 的怪收招不算（骷髏盾兵）', lost(sh, () => hit(sh, 10, 1, { ignoreShield: 1 })) === 10);
  G.vm('spawnBoss')('mother'); const B = W.boss; Object.assign(B, { hp: 5000, maxhp: 5000, cd: 1 });
  const ups = G.vm('updateStatuses');
  const rest = lost(B, () => hit(B, 10, 1)); B.m = { id: 'sweep', st: 'wind', t: 0 }; ups(0); const wind = lost(B, () => hit(B, 10, 1)); B.m.st = 'rec'; const rec = lost(B, () => hit(B, 10, 1));
  ok('爆擊：王休息、收招算，蓄力不算', rest === 10 * M && wind === 10 && rec === 10 * M, `休息 ${rest}、蓄力 ${wind}、收招 ${rec}`);
  // 一個破綻每人只爆 perOpen 下；隊友另外算；黃的一組同一下整組算；破綻結束後下一個重新算
  const o = foe(G, 1300, 300), o1 = lost(o, () => hit(o, 10, 1)), o2 = lost(o, () => hit(o, 10, 1)), o3 = lost(o, () => hit(o, 10, 2));
  ok('爆擊：同一個破綻自己只爆一下、隊友還能爆', o1 === 10 * M && o2 === 10 && o3 === 10 * M, `${o1}、${o2}、隊友 ${o3}`);
  const y = foe(G, 1300, 500), ys = [7, 7, 8].map(g => lost(y, () => hit(y, 10, 1, { grp: g })));
  ok('爆擊：黃的一組同一下整組算、下一下不算', ys[0] === 10 * M && ys[1] === 10 * M && ys[2] === 10, ys.join('、'));
  o.stun = 0; ups(0); o.stun = 99; const again = lost(o, () => hit(o, 10, 1));
  ok('爆擊：破綻結束、下一個破綻重新算', again === 10 * M, String(again));
  const cs = W.stats[1].crit; ok('爆擊：統計分一般房／王戰、照來源', cs.room.crit > 0 && cs.room.src.stun > 0 && cs.room.src.rec > 0 && cs.boss.src.rest === 20 * M, JSON.stringify(cs)); }

// ---------- 招式牌＋強化牌（CFG.BOOST.chars 名單；規則：docs/開發規劃.md 同名那節） ----------
{ const duo = on => { const G = loadGame(); G.CFG.BOOST.chars = on; G.worldStart([{ slot: 1, name: 'a', char: 'blade' }, { slot: 2, name: 'b', char: 'digger' }]); return G; };
  const G = duo(['digger']), { Run, CHARS } = G, B = G.CFG.BOOST, eatOf = G.vm('eatOf'), boostSum = G.vm('boostSum'), BOOSTS = G.vm('BOOSTS'), R = () => Run.rows[2], J = JSON.stringify;
  // 一排寫成「招式:左右顏色」；小寫 b 開頭＝強化。回傳每張招式吃到的（照位置寫）
  const row = s => s.split(' ').map((x, i) => { const [id, e] = x.split(':'); return id[0] === 'b' ? { u: id, k: 'b', id: 'again', lv: 1, e: [...e] } : { u: id, id: 'dig', tr: [], e: [...e] }; });
  const eat = (s, ups = 0, right = '') => eatOf({ left: s ? row(s) : [], right: right ? row(right) : [], bag: [] }, ups);
  const is = (name, f, want) => ok('強化：' + name, J(f.eat) === J(Object.assign({}, want, 'rmb' in want ? null : { rmb: [] })), J(f.eat));
  ok('強化：名單預設是全部角色；名單空的就沒有人用新玩法', J([...loadReal().CFG.BOOST.chars].sort()) === J([...loadReal().CHAR_IDS].sort()) && J(duo([]).Run.rows) === '{}');
  ok('強化：同一隊只有名單裡的角色有', !Run.rows[1] && !!Run.rows[2] && Run.decks[1].length === 3);
  ok('強化：開局 4 招、一張變大，牌組＝左鍵排的招式', Run.decks[2].map(c => c.id).join() === 'dig,spade,dig,dig' && R().left[1].id === 'big' && R().cap === 3);
  { const [a, b, c, d, e] = R().left.map(x => x.u), f = eatOf(R()); ok('強化：開局鏟擊、重鏟吃到變大，第三張鏟擊隔著重鏟共用到', J(f.to[b]) === J([a, c, d]) && f.via[d][b] === c && !f.eat[e].length, J(f)); }
  { const n = {}; for (const ch of G.CHAR_IDS) n[ch] = G.vm('startRows')(ch).left.filter(c => c.k !== 'b').length;
    ok('強化：招式格照角色（葬劍士 3、竊影者 5、其他 4）', G.CHAR_IDS.every(c => n[c] === ({ great: 3, blade: 5 }[c] || 4)), J(n)); }

  is('夾在中間、兩邊接上的都吃到；「甩土—再一次—裂地—重鏟—再一次—頓鏟」2／3／1', eat('A:RB b1:BB b2:BB C:BR b3:RR D:RB'), { A: ['b1', 'b2'], C: ['b2', 'b3', 'b1'], D: ['b3'] });
  is('A—B1—B2—B3—A—B4：第二個 A 吃最近的 3 張（一樣近先左）', eat('A:RR b1:RR b2:RR b3:RR C:RR b4:RR'), { A: ['b1', 'b2', 'b3'], C: ['b3', 'b4', 'b2'] });
  is('顏色不合就斷，後面的也吃不到', eat('A:RB b1:RB b2:BB C:YR'), { A: [], C: [] });
  { const f = eat('A:RB b1:BB D:BR C:RB'); is('同色相鄰的招式共用', f, { A: ['b1'], D: ['b1'], C: ['b1'] }); ok('強化：共用記得穿過哪一張', f.via.C.b1 === 'D' && !f.via.D.b1); }
  is('相鄰的兩招顏色不合就不共用', eat('A:RB b1:BB D:BR C:YB'), { A: ['b1'], D: ['b1'], C: [] });
  is('共用只穿過一張', eat('A:RB b1:BB D:BR C:RB E:BB'), { A: ['b1'], D: ['b1'], C: ['b1'], E: [] });
  is('共用來的也算進上限，遠的先不要', eat('b0:RR b1:RR D:RR C:RR b2:RR b3:RR'), { D: ['b1', 'b0', 'b2'], C: ['b2', 'b1', 'b3'] });
  { const f = eat('A:RB b1:BB b2:BB b3:BB b4:BB b5:BY'); ok('強化：沒吃到的原因分已滿、沒接上', f.why.b4 === 'full' && f.why.b5 === 'full' && !f.why.b1 && eat('A:RB b1:RR').why.b1 === 'loose', J(f.why)); }
  { const rr = 'b1:RR b2:RR b3:RR b4:RR b5:RR b6:RR b7:RR', n = u => eat('', u, rr).eat.rmb.length;
    ok('強化：右鍵最多 3 張，每個右鍵升級 +1，最多 6', n(0) === 3 && n(1) === 4 && n(3) === 6 && n(5) === 6); is('右鍵卡右邊是紅的', eat('', 0, 'b1:BR'), { rmb: [] }); }
  { const c = (id, lv) => ({ id, lv }), s = boostSum([c('again', 1), c('again', 2), c('fast', 3), c('fast', 1), c('pull', 1), c('pull', 2), c('vuln', 1), c('vuln', 1)]);
    ok('強化：疊加（再一次相加、快手有上限、吸引和破甲取最大）', s.again === 3 && s.fast === BOOSTS.fast.cap && s.pull === 150 && s.vuln === 2 && s.big === 0, J(s));
    ok('強化：右鍵用自己的數字', boostSum([c('fly', 1)], true).fly === 0.2 && boostSum([c('fly', 1)]).fly === 0.5); }

  // 排牌走 runOp（隊友送過來的也是這條）
  const op = o => G.runOp(2, o), mk = G.vm('makeBoost'), give = (id, lv, e) => { const c = mk(id, lv, [...e]); R().bag.push(c); return c.u; };
  const x1 = give('again', 1, 'RR'), x2 = give('again', 1, 'RB'), x3 = give('quake', 1, 'YY');
  ok('強化：從備用區放進左鍵排、右鍵排', op({ k: 'place', u: x1, z: 'left', i: 3 }) && op({ k: 'place', u: x2, z: 'right', i: 0 }) && R().left[3].u === x1 && R().right[0].u === x2 && Run.decks[2].length === 4);
  ok('強化：兩排共用 3 格，滿了放不進去', !op({ k: 'place', u: x3, z: 'left', i: 0 }) && G.vm('rowsAfter')(R(), 'place', { u: x3, z: 'left', i: 0 }, 0).err === 'full' && R().bag.length === 1);
  Run.ups[2].push('pry');
  ok('強化：右鍵升級多一格，只有右鍵排能用', op({ k: 'place', u: x3, z: 'left', i: 0 }) && !op({ k: 'place', u: x2, z: 'left', i: 0 }) && op({ k: 'place', u: x3, z: 'right' }) && R().right.length === 2);
  const keep = J(R());
  ok('強化：合成的顏色只能從兩張裡挑；不同名、不同級、滿級不行', !op({ k: 'merge', u: x2, v: x1, e: ['Y', 'R'] }) && !op({ k: 'merge', u: x3, v: x1, e: ['Y', 'R'] }) && !op({ k: 'merge', u: x1, v: x1, e: ['R', 'R'] })
    && !op({ k: 'merge', u: give('again', 2, 'RR'), v: x1, e: ['R', 'R'] }) && !op({ k: 'merge', u: give('big', 3, 'RR'), v: give('big', 3, 'RR'), e: ['R', 'R'] }) && J(R().left) === J(JSON.parse(keep).left));
  ok('強化：兩張合成高一級，佔一格', op({ k: 'merge', u: x2, v: x1, e: ['B', 'R'] }) && R().left[3].lv === 2 && R().left[3].e.join('') === 'BR' && R().right.length === 1 && R().right[0].u === x3);
  const spare = Object.assign(G.makeCard('stomp'), { e: ['Y', 'Y'] }); G.vm('gainCard')(2, spare);
  const old = R().left[2].u, e0 = R().left[2].e.join('');
  ok('強化：拿到的招式進備用區，左鍵排不變', R().bag.some(c => c.u === spare.u) && Run.decks[2].length === 4);
  ok('強化：備用區的招式換上場，顏色留在格子上', op({ k: 'swap', u: spare.u, v: old }) && R().left[2].u === spare.u && R().left[2].e.join('') === e0 && R().bag.find(c => c.u === old).e.join('') === 'YY');
  { const [a, , c] = R().left, ea = a.e.join(''), ec = c.e.join(''); ok('強化：同一排裡換位置帶著自己的顏色', op({ k: 'swap', u: a.u, v: c.u }) && R().left[0].u === c.u && R().left[0].e.join('') === ec && R().left[2].e.join('') === ea); }
  ok('強化：招式不能插進去、不能拿走，強化不能跟招式換', !op({ k: 'place', u: old, z: 'left', i: 0 }) && !op({ k: 'place', u: spare.u, z: 'bag' }) && !op({ k: 'swap', u: x1, v: spare.u }) && !op({ k: 'place', u: x1, z: 'cap', i: 0 }));
  ok('強化：不能翻轉、融合、直接改牌組；不在名單的不能排強化', !op({ k: 'flip', u: spare.u }) && !op({ k: 'order', u: Run.decks[2].map(c => c.u).reverse() }) && !G.runOp(1, { k: 'swap', u: Run.decks[1][0].u, v: Run.decks[1][1].u }) && G.runOp(1, { k: 'order', u: Run.decks[1].map(c => c.u).reverse() }));
  // 隊友那台：照廣播的資料算，跟房主一樣
  const M = duo(['digger']); M.Run.unpack(JSON.parse(J(Run.pack())));
  const all = g => J(['rmb', ...g.Run.decks[2].map(c => c.u)].map(u => g.vm('boostsOf')(2, u))), key = `c${spare.u}`;
  ok('強化：隊友的牌房主和隊友算出來一樣', all(G) === all(M) && /"again":[1-9]/.test(all(G)) && J(M.Run.rows) === J(Run.rows), all(G));
  ok('強化：隊友換上場的招式，房主查得到', J(G.moveDef(G.playerBySlot(2), key)) === J(M.moveDef(M.playerBySlot(2), key)) && G.moveDef(G.playerBySlot(2), key).dmg === G.CARDS.stomp.dmg); }

// ---------- 招式牌＋強化牌：左鍵效果（第 2 步） ----------
{ const J = JSON.stringify, K = loadGame().CFG.BOOST, V = id => loadGame().vm('BOOSTS')[id].v;
  // 左鍵排寫成「招式:左右顏色」，強化寫「名字@等級:左右顏色」
  const make = (G, s) => s.split(' ').map(x => { const [id, e] = x.split(':'), [b, lv] = id.split('@'); return lv ? G.vm('makeBoost')(b, +lv, [...e]) : Object.assign(G.makeCard(id), { e: [...e] }); });
  // 掘墓人單人、站 (600,500) 朝右；怪照 at 放（暈著不會走）；按住左鍵出 n 招，之後再跑 sec 秒。回傳每隻掉的血、每招出手的幀、招式在出的幀數
  const run = (s, at = [], o = {}) => {
    const S = arena(['digger'], G => { G.CFG.BOOST.chars = ['digger']; }), { G, W, Run, p } = S, n = o.n || 1;
    Run.rows[1].left = make(G, s); G.vm('syncDeck')(1);
    const es = at.map(([x, y]) => foe(G, x, y)), st = W.stats[1], plays = () => Object.values(st.played).reduce((a, b) => a + b, 0), times = [];
    let busy = 0, i = 0;
    if (o.pre) o.pre(S);
    for (; i < 400 && plays() < n; i++) { if (o.each) o.each(S); tick(S, 1, () => ({ lmb: true, lmbP: true })); if (plays() > times.length) times.push(i); if (p.act) busy++; }
    for (let j = 0; j < (o.sec || 1) * 60; j++) { if (o.each) o.each(S); tick(S, 1); if (p.act) busy++; }
    return { G, W, p, es, times, busy, dmg: es.map(e => Math.round(dmgOf(e))), hit: es.filter(e => dmgOf(e) > 0).length };
  };
  const lv3 = (id, f) => [0, 1, 2, 3].map(lv => f(lv ? `dig:RB ${id}@${lv}:BR` : 'dig:RB'));   // 沒有、1、2、3 級
  const diff = L => new Set(L.map(J)).size === L.length;
  const show = L => L.map(J).join(' → ');
  { const L = lv3('again', s => run(s, [[680, 500]]).dmg[0]), a = Math.round(22 * K.again);
    ok('強化左鍵：再一次 每級多打幾下，每下 60%', diff(L) && J(L) === J([0, 1, 2, 3].map(n => 22 + a * n)), show(L)); }
  { const at = [1.25, 1.65, 2.0].map(k => [600 + 84 * k + 5, 500]), L = lv3('big', s => run(s, at).hit);
    ok('強化左鍵：變大 每級打得更遠（站 1.25／1.65／2 倍遠的三隻）', diff(L) && J(L) === '[0,1,2,3]', show(L)); }
  { const L = lv3('quake', s => run(s, [[680, 500]]).dmg[0]), early = run('dig:RB quake@1:BR', [[680, 500]], { sec: K.quakeT * 0.6 }).dmg[0];
    ok('強化左鍵：裂地 過一下在打中的地方再炸一次', diff(L) && J(L) === J([0, 0.5, 0.8, 1.2].map(v => 22 + Math.round(22 * v))) && early === 22, `${show(L)}；炸之前 ${early}`); }
  { const at = V('pull').map(v => [650, 500 + v * 0.85]), L = lv3('pull', s => run(s, at).hit);
    ok('強化左鍵：吸引 每級把更遠的吸過來打到', diff(L) && J(L) === '[0,1,2,3]', show(L)); }
  { const L = lv3('fly', s => run(s, [[680, 500], [770, 500]]).dmg);
    ok('強化左鍵：擊飛 打中的飛出去撞到後面那隻，兩隻都受傷', diff(L) && L[0][1] === 0 && [1, 2, 3].every(i => L[i][1] === Math.round(22 * V('fly')[i - 1]) && L[i][0] === 22 + L[i][1]), show(L));
    const b = run('dig:RB fly@1:BR', [[680, 500]]);
    ok('強化左鍵：擊飛 打飛的怪往外飛', b.es[0].x > 760, `x ${Math.round(b.es[0].x)}`);
    const boss = s => { let B; run(s, [], { pre: S => { S.G.vm('spawnBoss')('mother'); B = S.W.boss; }, each: () => Object.assign(B, { x: 700, y: 500, hp: Math.max(B.hp, 1000), cd: 99 }) }); return Math.round(B.taken || 0); };
    const b0 = boss('dig:RB'), b1 = boss('dig:RB fly@1:BR');
    ok('強化左鍵：擊飛 王推不動，直接吃撞的傷害', b1 - b0 === Math.round(22 * V('fly')[0]), `${b0} → ${b1}`); }
  { const L = lv3('fast', s => run(s, [[680, 500]]).busy);
    ok('強化左鍵：快手 整招變快', diff(L) && L[0] > L[1] && L[1] > L[2] && L[2] > L[3], show(L)); }
  { const L = lv3('vuln', s => { const e = run(s, [[680, 500]], { sec: 0.5 }).es[0]; return Math.round(e.vuln); });
    ok('強化左鍵：破甲 打中上易傷（秒數照等級）', diff(L) && L[0] === 0 && L[3] > L[2] && L[2] > L[1], show(L)); }
  { const L = lv3('guard', s => run(s, [[680, 500]]).p.armor), miss = run('dig:RB guard@3:BR', []).p.armor;
    ok('強化左鍵：護身 打中拿護甲，一招只給一次', diff(L) && J(L) === J([0, ...V('guard')]) && miss === 0, `${show(L)}；打空 ${miss}`);
    const two = run('dig:RB again@2:BB guard@1:BR', [[680, 500]]).p.armor;
    ok('強化左鍵：護身 再一次的那幾下不另外給', two === V('guard')[0], String(two)); }
  // 接上：打完馬上出下一招；沒接上多停 gap；一輪打完停 lapEnd；不再照三種節奏接成一招
  { const gap = s => { const r = run(s, [[680, 500]], { n: 3 }); return [r.times[1] - r.times[0], r.times[2] - r.times[1]]; };
    const on = gap('dig:RB dig:BR'), off = gap('dig:RB dig:YR'), via = gap('dig:RB big@1:BB dig:BR'), cut = gap('dig:RB big@1:BY dig:BR');
    const near = (x, sec) => Math.abs(x - sec * 60) <= 2;
    ok('強化左鍵：沒接上下一招前多停、一輪打完停一下', near(off[0] - on[0], K.gap) && near(on[1] - on[0], K.lapEnd), `接上 ${on}、沒接上 ${off}`);
    ok('強化左鍵：中間夾強化，每個接縫都同色才算接上', J(via) === J(on) && J(cut) === J(off), `${via}／${cut}`);
    const S = arena(['digger'], G => { G.CFG.BOOST.chars = ['digger']; }); S.Run.rows[1].left = make(S.G, 'dig:RR dig:RR'); S.G.vm('syncDeck')(1);
    const nx = S.G.vm('peekCards')(S.p, 2);
    ok('強化左鍵：同色不再接成一招（一張一招、沒有打完一輪的獎勵）', nx.every(x => x.seq.length === 1 && !x.end) && nx[0].link === true && nx[1].link === false, J(nx.map(x => [x.seq.length, x.link, x.end]))); }
  // 不在名單照舊：同一排一樣的牌，再一次的強化不會讓別人多打
  { const S = arena(['digger']); S.Run.decks[1] = [card(S.G, 'dig')]; const d = S.G.moveDef(S.p, 'c' + S.Run.decks[1][0].u);
    ok('強化左鍵：不在名單的角色招式照舊', d.parts.length === 0 && !d.bk); }
  // 隊友：訊息照網路送（轉成 JSON），房主照代號查得到每一段；畫面的事件帶得到隊友那邊
  { const S = arena(['blade', 'digger'], G => { G.CFG.BOOST.chars = ['digger']; }), { G, W, Run } = S, q = W.players[1], applyAct = G.vm('applyAct'), sent = [], local = [], fx = [];
    Run.rows[2].left = make(G, 'dig:RB again@1:BB quake@1:BB pull@1:BR'); G.vm('syncDeck')(2);
    W.report = (p, m) => { sent.push(m.f || m.k); applyAct(p, JSON.parse(J(m))); }; W.onLocalFx = ev => local.push(ev); W.onFx = ev => fx.push(ev);
    Object.assign(q, { x: 600, y: 500, aim: 0 }); W.players[0].x = 300;
    const e = foe(G, 680, 500), far = foe(G, 650, 580);
    for (let i = 0; i < 120; i++) { G.stepPlayer(q, { mx: 0, my: 0, lmb: i < 5, lmbP: i < 5, aim: 0, ax: 800, ay: 500 }, DT); G.worldUpdate(DT); }
    const M = loadGame(); M.CFG.BOOST.chars = ['digger']; M.worldStart([{ slot: 1, name: 'a', char: 'blade' }, { slot: 2, name: 'b', char: 'digger' }]); M.Run.unpack(JSON.parse(J(Run.pack())));
    const u = Run.decks[2][0].u, keys = [`c${u}`, `c${u}.p0`, `c${u}.q`, `c${u}.p0.q`], same = keys.every(k => G.moveDef(q, k) && J(G.moveDef(q, k)) === J(M.moveDef(M.playerBySlot(2), k)));
    ok('強化左鍵：隊友的再一次、裂地，房主和隊友查到的一樣', same, keys.join(' '));
    ok('強化左鍵：隊友的吸引、裂地打得到（訊息走網路格式）', sent.includes('pull') && dmgOf(far) > 0 && dmgOf(e) === 22 + Math.round(22 * K.again) + Math.round(22 * 0.5) + Math.round(Math.round(22 * K.again) * 0.5), `${sent.join(',')}；${Math.round(dmgOf(e))}／${Math.round(dmgOf(far))}`);
    ok('強化左鍵：隊友看得到裂地、吸引（裂地照出招轉送、吸引房主廣播）', local.some(ev => ev.k === 'act' && /\.q$/.test(ev.key) && ev.at) && fx.some(ev => ev.k === 'pull' && ev.s === 2 && ev.r === V('pull')[0])); }
}

// ---------- 招式牌＋強化牌：右鍵效果（第 3 步） ----------
// 掘墓人站 (600,500) 朝右：鏟起 650 那隻、第 10 幀拋出去，撞到 830 那隻（落地約在 809）
{ const J = JSON.stringify, K = loadGame().CFG.BOOST, RW = 30 * K.rmbMul.digger, P = 50 * K.rmbMul.digger, RV = id => { const b = loadGame().vm('BOOSTS')[id]; return b.rv || b.v; };
  const make = (G, s) => s.split(' ').map(x => { const [id, e] = x.split(':'), [b, lv] = id.split('@'); return G.vm('makeBoost')(b, +lv, [...e]); });
  const LX = 809;
  const rrun = (right, at, o = {}) => {
    const S = arena(['digger'], G => { G.CFG.BOOST.chars = o.off ? [] : ['digger']; }), { G, Run, p } = S;
    if (!o.off) Run.rows[1].right = right ? make(G, right) : [];
    if (o.ups) Run.ups[1] = o.ups;
    const es = at.map(([x, y]) => foe(G, x, y));
    if (o.pre) o.pre(S, es);
    let cd = null; const x0 = es.map(e => [e.x, e.y]);
    for (let i = 0; i < (o.sec || 2) * 60; i++) { if (o.each) o.each(S, i); tick(S, 1, () => ({ rmb: i === 0 || i === 10 })); if (i === 0) cd = p.cd; }
    return { S, p, es, cd, x0, dmg: es.map(e => Math.round(dmgOf(e))) };
  };
  const lv3 = (id, f) => [0, 1, 2, 3].map(lv => f(lv ? `${id}@${lv}:RR` : ''));
  const diff = L => new Set(L.map(J)).size === L.length, show = L => L.map(J).join(' → ');
  const T = [[650, 500], [830, 500]];
  { const L = lv3('again', s => rrun(s, T).dmg[1]);
    ok(`強化右鍵：再一次 落地彈起再砸，每下 ${K.again * 100}%（掘墓人右鍵傷害 ×${K.rmbMul.digger}）`, diff(L) && J(L) === J([0, 1, 2, 3].map(n => RW + RW * K.again * n)), show(L)); }
  { const ys = [0.2, 0.6, 0.95].map(k => Math.round(K.landR * (1 + k) + 10 - 3)), L = lv3('big', s => rrun(s, [...T, ...ys.map(d => [LX, 500 + d])]).dmg.slice(2).filter(v => v > 0).length);
    ok('強化右鍵：變大 落地連旁邊一圈一起打，圈越來越大', diff(L) && J(L) === '[0,1,2,3]', show(L)); }
  { const L = lv3('quake', s => rrun(s, T).dmg[1]), early = rrun('quake@1:RR', T, { sec: 0.5 }).dmg[1];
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
  { // 王：鏟子插上，再按撬；撬翻讓王停住，8 秒一次
    const pry = (right, ups) => { let B, stops = []; rrun(right, [], { ups, sec: 4, pre: S => { S.G.vm('spawnBoss')('mother'); B = S.W.boss; }, each: (S, i) => { Object.assign(B, { x: 690, y: 500, hp: Math.max(B.hp, 3000), cd: 99 }); if (i === 30) { S.p.cd = 0; B.stopT = 0; } if (i === 30 || i === 40) S.p.bufR = 0; stops.push(B.stopT > 0 ? 1 : 0); }, }); return { taken: Math.round(B.taken || 0), stops }; };
    const L = [0, 1, 2, 3].map(lv => pry(lv ? `again@${lv}:RR` : '').taken);
    ok('強化右鍵：再一次 王多撬幾下', diff(L) && J(L) === J([0, 1, 2, 3].map(n => P + P * K.again * n)), show(L));
    const f0 = pry('', []).stops, f1 = pry('', ['flip']).stops;
    ok('右鍵升級：撬翻 撬王時王停住', f0.every(v => !v) && f1.slice(10, 20).some(v => v), J([f0.slice(10, 20).join(''), f1.slice(10, 20).join('')])); }
  { // 撬翻 8 秒一次：連撬兩次，第二次不停
    const S = arena(['digger'], G => { G.CFG.BOOST.chars = ['digger']; }), { G, W, Run, p } = S; Run.ups[1] = ['flip'];
    G.vm('spawnBoss')('mother'); const B = W.boss, n = [];
    for (let k = 0; k < 2; k++) { p.cd = 0; p.recast = null; B.stopT = 0; for (let i = 0; i < 30; i++) { Object.assign(B, { x: 690, y: 500, hp: 3000, cd: 99 }); tick(S, 1, () => ({ rmb: i === 0 || i === 10 })); if (i === 20) n.push(B.stopT > 0 ? 1 : 0); } }
    ok('右鍵升級：撬翻 每 8 秒一次（連撬第二次不停）', J(n) === '[1,0]', J(n)); }
  // 不在名單照舊；升級照名單分新舊
  { const a = rrun('', T, { off: 1 }).dmg[1], S = arena(['digger'], G => { G.CFG.BOOST.chars = ['digger']; }), S2 = arena(['digger'], G => { G.CFG.BOOST.chars = []; });
    const up = (X, slot) => X.G.vm('upsLeft')(slot).sort().join(',');
    ok('強化右鍵：不在名單的角色照舊', a === 30 && !S2.G.vm('rmbDef')(S2.p).bst, String(a));
    ok('右鍵升級：名單裡的掘墓人拿新的三個、不在名單的拿舊的', up(S, 1) === 'flingchain,flip,knockon' && up(S2, 1) === 'hardthrow,longhold,pry', `${up(S, 1)}／${up(S2, 1)}`); }
  // 隊友：拋出去的落地在房主算，強化照 Run.rows 查
  { const S = arena(['blade', 'digger'], G => { G.CFG.BOOST.chars = ['digger']; }), { G, W, Run } = S, q = W.players[1], applyAct = G.vm('applyAct');
    Run.rows[2].right = make(G, 'again@1:RR'); W.report = (p, m) => applyAct(p, JSON.parse(J(m)));
    Object.assign(q, { x: 600, y: 500, aim: 0 }); W.players[0].x = 300;
    const es = T.map(([x, y]) => foe(G, x, y));
    for (let i = 0; i < 120; i++) { G.stepPlayer(q, { mx: 0, my: 0, rmb: i === 0 || i === 10, aim: 0, ax: 800, ay: 500 }, DT); G.worldUpdate(DT); }
    ok('強化右鍵：隊友的右鍵強化，房主照樣做', Math.round(dmgOf(es[1])) === RW + RW * K.again, String(Math.round(dmgOf(es[1])))); }
}

// ---------- 招式牌＋強化牌：掘墓人以外的右鍵（第 7 步，右鍵結束的地方炸：sim.js rmbBurst） ----------
// 葬劍士跳劈跳到 (800,500)，那裡站一隻
{ const K = loadGame().CFG.BOOST, BD = K.burst.dmg.leap * (K.rmbMul.great || 1);
  const jump = (right, o = {}) => {
    const S = arena([o.ch || 'great'], G => { G.CFG.BOOST.chars = [o.ch || 'great']; }), { G, Run, p } = S;
    Run.rows[1].right = right ? right.split(' ').map(x => { const [id, e] = x.split(':'), [b, lv] = id.split('@'); return G.vm('makeBoost')(b, +lv, [...e]); }) : [];
    const es = (o.at || [[800, 500]]).map(([x, y]) => foe(G, x, y));
    tick(S, (o.sec || 1.5) * 60, i => ({ rmb: i === 0 }));
    return { p, es, dmg: es.map(e => Math.round(dmgOf(e))) };
  };
  const base = jump('').dmg[0];
  ok('右鍵炸：沒有強化就只有跳劈本身', base > 0 && base === Math.round(24 * (K.rmbMul.great || 1)), String(base));
  const ag = jump('again@2:RR').dmg[0], qk = jump('quake@1:RR').dmg[0], qe = jump('quake@1:RR', { sec: 0.5 }).dmg[0];
  ok('右鍵炸：再一次 落地的地方再砸幾下', ag - base === Math.round(2 * BD * K.again), `${base} → ${ag}`);
  ok('右鍵炸：裂地 過一下再炸', qk - base === Math.round(BD * 0.5) && qe === base, `${base} → ${qk}（炸之前 ${qe}）`);
  const fl = jump('fly@1:RR', { sec: 0.8 }); ok('右鍵炸：擊飛 旁邊的怪被炸飛', Math.hypot(fl.es[0].x - 800, fl.es[0].y - 500) > 60, `${Math.round(fl.es[0].x)},${Math.round(fl.es[0].y)}`);
  const pl = jump('pull@1:RR', { at: [[800, 500], [800, 585]], sec: 0.6 }); ok('右鍵炸：吸引 把旁邊的怪吸過來', Math.hypot(pl.es[1].x - 800, pl.es[1].y - 500) < 40, `${Math.round(pl.es[1].x)},${Math.round(pl.es[1].y)}`);
  ok('右鍵炸：護身 右鍵時拿護甲', jump('guard@1:RR').p.armor === 3, String(jump('guard@1:RR').p.armor));
  const al = jump('guard@1:RR', { ch: 'alch' }); ok('右鍵炸：引爆（施法的右鍵）也會炸', al.p.armor === 3, String(al.p.armor));
  const dg = jump('guard@1:RR', { ch: 'digger' }); ok('右鍵炸：掘墓人的鏟起不走這個（照落地）', dg.p.armor !== 3 || !!dg.es[0].held, String(dg.p.armor)); }

console.log(bad ? `沒過 ${bad} 項` : '全部通過');
process.exit(bad ? 1 : 0);
