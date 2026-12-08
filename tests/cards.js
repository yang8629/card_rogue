// 牌的檢查：每個特性、每個遺物「有」和「沒有」各跑一次，結果要不一樣（新增的沒寫檢查會失敗）；融合、特別配方；多人（隊友的牌房主查得到）
//   node cards.js
'use strict';
const { loadGame } = require('./load');
let bad = 0;
const ok = (name, cond, info = '') => { if (!cond) bad++; console.log(`${cond ? '✓' : '✗'} ${name}${info ? '　' + info : ''}`); };
const DT = 1 / 60;

// 開一局、進一間戰鬥房（不放蟲、不會清完），玩家站在中間朝右
function arena(team = ['blade']) {
  const G = loadGame(), { W, Run } = G;
  G.worldStart(team.map((c, i) => ({ slot: i + 1, name: c, char: c })));
  const r = Run.rooms.find(x => x.kind === 'fight');
  for (const p of W.players) G.enterRoom(p, r.id, null);
  // 流程停在出怪前（測試自己放怪）
  r.step = G.ROOM_FLOW.fight.indexOf('intro'); Object.assign(W, { stepOn: true, stepT: -1e9, pending: [] });
  for (const p of W.players) { p.x = 600; p.y = 500; p.inv = 99; p.aim = 0; }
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
const card = (G, id, tr) => { const c = G.makeCard(id); if (tr) c.tr = tr; return c; };
const dmgOf = e => e.maxhp - e.hp;

// ---------- 1. 每張牌：招式資料、說明產生得出來 ----------
{
  const G = loadGame();
  let n = 0;
  for (const id of Object.keys(G.CARDS)) { const d = G.cardDef({ id, tr: G.CARDS[id].tr }); if (d && d.dmg > 0 && d.range > 0 && d.dur > 0 && G.cardText({ id, tr: G.CARDS[id].tr })) n++; }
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
  stun(S, tr) { const e = foe(S.G, 680, 500, 'mite', { stun: 0 }); swing(S, card(S.G, 'slash', tr), 0.12); return +e.stun.toFixed(2); },
  step(S, tr) { return Math.round(swing(S, card(S.G, 'slash', tr), 0.5).dx); },
  hop(S, tr) { return Math.round(swing(S, card(S.G, 'slash', tr), 0.5).dx); },
  twice(S, tr) { const e = foe(S.G, 680, 500); swing(S, card(S.G, 'slash', tr), 0.6); return Math.round(dmgOf(e)); },
  parry(S, tr) { const { G, p } = S; S.Run.decks[1] = [card(G, 'slash', tr)]; p.pile = []; p.dInv = 0; G.stepPlayer(p, { mx: 0, my: 0, lmb: true, lmbP: true, aim: 0, ax: 800, ay: 500 }, DT); return +p.dInv.toFixed(2); },
  // 重箭：牌組 [斬, 斬(特性)]，第二張是一輪的最後一張 → 傷害加倍
  heavyshot(S, tr) { const { G, p, Run } = S; Run.decks[1] = [card(G, 'slash', []), card(G, 'slash', tr)]; p.pile = []; const L = G.vm('peekCards')(p, 2); return G.moveDef(p, L[1].key).dmg; },
  // 連擊：斬、斬、重斬（重斬沒有連擊 → 一次用掉前面存的）
  chain(S, tr) { const e = foe(S.G, 680, 500); combo(S, [card(S.G, 'slash', tr), card(S.G, 'slash', tr), card(S.G, 'heavy', [])], e); return Math.round(dmgOf(e)); },
  // 給隊友：旁邊站一個隊友（自己的 S 只有一個人，另開兩人的場地）
  rally(S0, tr) { const S = arena(['blade', 'blade']), q = S.W.players[1]; q.x = 640; q.y = 560; foe(S.G, 680, 500); swing(S, card(S.G, 'slash', tr), 0.4); return q.chain; },
  charge(S0, tr) { const S = arena(['blade', 'blade']), q = S.W.players[1]; q.x = 640; q.y = 560; q.cd = 5; foe(S.G, 680, 500); swing(S, card(S.G, 'slash', tr), 0.4); return +q.cd.toFixed(1); },
  prime(S, tr) { foe(S.G, 680, 500); swing(S, card(S.G, 'slash', tr), 0.4); return S.p.prime; },
  plate(S, tr) { foe(S.G, 680, 500); swing(S, card(S.G, 'slash', tr), 0.4); return Math.round(S.p.armor); },
  slam(S, tr) { const e = foe(S.G, 680, 500); S.p.armor = 20; swing(S, card(S.G, 'slash', tr), 0.4); return [Math.round(dmgOf(e)), Math.round(S.p.armor)]; },
  vuln(S, tr) { const e = foe(S.G, 680, 500); swing(S, card(S.G, 'slash', tr), 0.3); return +e.vuln.toFixed(1); },
  boomerang(S, tr) { const e = foe(S.G, 840, 500); swing(S, card(S.G, 'slash', tr), 1); return Math.round(dmgOf(e)); },
  fan3(S, tr) { const e = foe(S.G, 600 + Math.cos(0.35) * 250, 500 + Math.sin(0.35) * 250); swing(S, card(S.G, 'slash', tr), 0.6); return Math.round(dmgOf(e)); },
  // 代價：硬直（按著往右走，砍完站著 → 走得比較少）、破綻（砍完被打多扣）、清空（存的連擊丟掉）
  stiff(S, tr) { return Math.round(swing(S, card(S.G, 'heavy', tr), 0.5, { mx: 1 }).dx); },
  expose(S, tr) { const { G, p } = S; swing(S, card(G, 'slash', tr), 0.4); p.inv = 0; p.dInv = 0; p.armor = 0; const h = p.hp; G.vm('hurtPlayer')(p, 10, null); return Math.round(h - p.hp); },
  purge(S, tr) { const e = foe(S.G, 680, 500); S.p.chain = 3; swing(S, card(S.G, 'heavy', tr), 0.5); return [Math.round(dmgOf(e)), S.p.chain]; },
  // 位置：一輪的第一張出手變快
  lead(S, tr) { const { G, p, Run } = S; Run.decks[1] = [card(G, 'slash', tr), card(G, 'slash', [])]; p.pile = []; const L = G.vm('peekCards')(p, 2); return +G.moveDef(p, L[0].key).hitAt.toFixed(3); },
  // 斬彈：前面一顆不動的子彈，砍完還在不在
  deflect(S, tr) { S.W.eb.push({ x: 660, y: 500, vx: 0, vy: 0, r: 7, dmg: 10, life: 4, from: -1 }); swing(S, card(S.G, 'slash', tr), 0.2); return S.W.eb.length; },
  // 拉近：怪往自己這邊移（沒有就被斬的擊退推開）
  pull(S, tr) { const e = foe(S.G, 680, 500); const x0 = e.x; swing(S, card(S.G, 'slash', tr), 0.12); for (let i = 0; i < 20; i++) S.G.worldUpdate(DT); return Math.sign(Math.round(e.x - x0)); },
};
// 出招方式（牌本身的）：同一張牌加上這種出招方式 vs 沒有
//   mk(G, 原本的牌, 出招方式) 做一張只差 mode 的測試牌
const mk = (G, id, mode) => { const nid = 't_' + id + '_' + (mode || 'none'); G.CARDS[nid] = Object.assign({}, G.CARDS[id], mode ? { mode } : {}); if (!mode) delete G.CARDS[nid].mode; return card(G, nid, []); };
// 第一下打中的傷害（按住 holdSec 秒再放開）
function firstHit(S, c, e, holdSec) {
  const { G, Run, p } = S;
  Run.decks[p.slot] = [c]; p.pile = []; p.force = null; p.act = null; p.later = [];
  for (let i = 0; i < 150; i++) {
    const down = i < holdSec * 60;
    G.stepPlayer(p, { mx: 0, my: 0, lmb: down, lmbP: i === 0, aim: 0, ax: p.x + 200, ay: p.y }, DT);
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
  ok('蓄力：按一下就放開＝沒蓄', tap === 14, `傷害 ${tap}`);
  // 守墓騎士的盾（被動）平常擋正面子彈；擺架勢時要讓架勢先接到，才會反擊
  const S3 = arena(['guard']), e3 = foe(S3.G, 680, 500), r3 = MODE_TESTS.stance(S3, 'stance');
  ok('守墓騎士擺架勢：正面的子彈也會觸發反擊', r3[0] === 0 && r3[1] > 0, `扣血 ${r3[0]}，怪被打 ${r3[1]}`);
  const S2 = arena(); S2.Run.decks[1] = [card(S2.G, 'slash', [])];
  ok('不是蓄力的牌送「~4」、不是架勢的牌送「%」不算', S2.G.moveDef(S2.p, 'c' + S2.Run.decks[1][0].u + '~4') === null && S2.G.moveDef(S2.p, 'c' + S2.Run.decks[1][0].u + '%') === null);
}

// ---------- 2b. 連擊（使用者 12-08：A 打中給一層，AAB 到 B 一次用掉）----------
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
  { const S = arena(['alch']), e = foe(S.G, 800, 500); S.p.chain = 3;
    const d = combo(S, [card(S.G, 'vial')], e); for (let i = 0; i < 60; i++) S.G.worldUpdate(DT);
    ok('連擊：毒瓶也能用掉（落地多打）', Math.round(dmgOf(e)) === S.G.CARDS.vial.dmg + 3 * K.chainDmg && S.p.chain === 0, Math.round(dmgOf(e))); }
  // 起手式＋連擊：停手回到第一張，連擊還在（斬、斬、停一下、斬… 可以一直存到最後才出重斬）
  { const S = arena(), e = foe(S.G, 680, 500); S.Run.relics[1].push('opener');
    combo(S, [card(S.G, 'slash'), card(S.G, 'slash'), card(S.G, 'heavy')], e, 2);
    for (let i = 0; i < (S.G.CFG.DECK.reset + 0.1) * 60; i++) { S.G.stepPlayer(S.p, { mx: 0, my: 0, aim: 0, ax: 800, ay: 500 }, DT); S.G.worldUpdate(DT); }
    combo(S, S.Run.decks[1], e, 2);
    ok('連擊＋起手式：停手回到第一張、連擊留著，可以一直存', S.p.chain === 4, S.p.chain); }
}

// ---------- 2c. 牌只能「餵」右鍵（使用者 12-08）：蓄爆讓祕術師的右鍵引爆更痛、用完歸零 ----------
{
  const pop = prime => { const S = arena(['alch']), e = foe(S.G, 650, 500); e.poison = 10; S.p.prime = prime; S.G.applyAct(S.p, { k: 'detonate' }); return [Math.round(dmgOf(e)), S.p.prime]; };
  const a = pop(0), b = pop(3);
  ok('蓄爆 3 層：祕術師右鍵引爆每層毒多打 3、用完歸零', b[0] === a[0] + 10 * 3 * loadGame().CFG.CARD.primePer && b[1] === 0, `沒有 ${a[0]}　3 層 ${b[0]}`);
}

// ---------- 2d. 盜墓遊俠、驅魔神官（學 Cubeborn 的職業：右鍵＋被動跟著角色走） ----------
{
  // 散射：一次射出 5 道，扇形上下的怪也打得到（單一直線打不到）
  { const S = arena(['gunner']), { G, p } = S, es = [foe(G, 860, 500), foe(G, 840, 420), foe(G, 840, 580)];
    p.cd = 0; G.stepPlayer(p, { mx: 0, my: 0, rmb: true, aim: 0, ax: 900, ay: 500 }, DT); G.worldUpdate(DT);
    ok('盜墓遊俠散射：扇形的 5 道打到前面、斜上、斜下 3 隻', es.every(e => dmgOf(e) > 0), es.map(e => Math.round(dmgOf(e))).join(',')); }
  // 被動：出招時走路不減速（竊影者會變慢）
  const walk = ch => { const S = arena([ch]), { G, p } = S; S.Run.decks[1] = [G.makeCard(G.CHARS[ch].basic)]; p.pile = []; const x0 = p.x; for (let i = 0; i < 12; i++) { G.stepPlayer(p, { mx: 0, my: 1, lmb: true, lmbP: i === 0, aim: 0, ax: p.x + 200, ay: p.y }, DT); G.worldUpdate(DT); } return [(p.y - 500) / (12 * DT) / G.CHARS[ch].speed, p.x - x0]; };
  const wg = walk('gunner'), wb = walk('blade');
  ok('盜墓遊俠被動：出招時走路是全速；竊影者出招會變慢', Math.abs(wg[0] - 1) < 0.02 && wb[0] < 0.9, `盜墓遊俠 ${wg[0].toFixed(2)}　竊影者 ${wb[0].toFixed(2)}`);
  // 祈禱：連擊每層回 per 血、連擊歸零、站著不能動；沒有連擊放不出來（也不進冷卻）
  const fix = chain => { const S = arena(['medic', 'blade']), { G, W, p } = S, q = W.players[1]; q.x = 650; p.hp = q.hp = 20; p.chain = chain; p.cd = 0;
    G.stepPlayer(p, { mx: 0, my: 0, rmb: true, aim: 0, ax: 900, ay: 500 }, DT); G.worldUpdate(DT);
    const x0 = p.x; for (let i = 0; i < 10; i++) { G.stepPlayer(p, { mx: 1, my: 0, aim: 0, ax: 900, ay: 500 }, DT); G.worldUpdate(DT); }
    return { me: Math.round(p.hp), mate: Math.round(q.hp), chain: p.chain, cd: p.cd, moved: Math.round(p.x - x0) }; };
  const f0 = fix(0), f3 = fix(3), per = loadGame().CHARS.medic.rmb.per;
  ok('祈禱：連擊 3 層 → 自己和隊友各回 3×每層、連擊歸零、站著不動', f3.me === 20 + 3 * per && f3.mate === 20 + 3 * per && f3.chain === 0 && f3.moved === 0, JSON.stringify(f3));
  ok('祈禱：沒有連擊放不出來（不回血、不進冷卻、照常走）', f0.me === 20 && f0.cd === 0 && f0.moved > 0, JSON.stringify(f0));
  ok('祈禱：房主照連擊上限算（亂送 99 層也只算 5 層）', (() => { const S = arena(['medic']), { G, p } = S; p.hp = 10; G.applyAct(p, { k: 'repair', n: 99 }); return Math.round(p.hp) === 10 + G.CFG.CARD.chainMax * per; })());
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
  let r = G.fuseResult(mk('slash', []), [mk('heavy')], 3);
  ok('融合：主牌給形狀、副牌給特性', r.id === 'slash' && r.tr.join() === 'knock', JSON.stringify(r));
  r = G.fuseResult(mk('whirl'), [mk('toss')], 3);
  ok('特別配方：迴旋＋投擲＝迴旋鏢（拿掉飛出去、換成迴旋鏢）', r.rc === 'boomerang' && r.tr.includes('boomerang') && !r.tr.includes('fly'), r.tr.join());
  r = G.fuseResult(mk('toss'), [mk('whirl')], 3);
  ok('特別配方不分主副', r.rc === 'boomerang');
  r = G.fuseResult(mk('double'), [mk('toss')], 3);
  ok('特別配方：連刺＋投擲＝千刃', r.rc === 'fan3' && r.tr.includes('fan3'), r.tr.join());
  ok('形狀用不了的特性不加（毒瓶拿不到轉一圈）', !G.fuseResult(G.makeCard('vial'), [mk('whirl')], 3).tr.includes('spin'));
  ok('融了不會多東西：不能融', !G.canFuse(mk('slash'), [mk('slash')], 3) && !G.canFuse(mk('heavy'), [mk('quake')], 3));
  ok('主牌特性滿了不能當主牌', !G.canFuse(mk('slash', ['knock', 'stun', 'vuln']), [mk('toss')], 3));
  ok('特性最多 3 個', G.fuseResult(mk('slash', ['knock', 'stun']), [mk('toss', ['fly', 'vuln'])], 3).tr.length === 3);
  ok('同一張不能融自己', !G.canFuse(G.Run.decks[1][0], [G.Run.decks[1][0]], 3));
  // 牌堆裡的那張也跟著變：主牌原地改、編號不變
  const W = G.W, p = W.players[0], room = G.Run.rooms.find(x => x.kind === 'fusion');
  G.enterRoom(p, room.id, null);
  const D = G.Run.decks[1]; D.push(mk('whirl'), mk('toss'));
  const a = D.find(c => c.id === 'whirl'), b = D.find(c => c.id === 'toss'), n0 = D.length;
  ok('融合台：融合成功、兩張變一張、主牌編號不變', G.runOp(1, { k: 'fuse', u: [a.u, b.u] }) && D.length === n0 - 1 && D.includes(a) && a.rc === 'boomerang');
  ok('融合台每人只能用一次', !G.runOp(1, { k: 'fuse', u: [D[0].u, D.find(c => c.id === 'heavy').u] }));
}

// ---------- 5. 每個遺物：有／沒有 ----------
const RELIC_TESTS = {
  opener(G, S) { const { p, Run } = S; Run.decks[1] = ['slash', 'heavy', 'thrust'].map(id => G.makeCard(id)); p.pile = []; G.vm('drawCard')(p); for (let i = 0; i < (G.CFG.DECK.reset + 0.2) / DT; i++) G.stepPlayer(p, { mx: 0, my: 0, aim: 0, ax: 800, ay: 500 }, DT); return G.vm('peekCards')(p, 1)[0].card.id; },   // 翻掉第一張、停手：有的話回到第一張
  sidestep(G, S) { const { p, Run } = S; Run.decks[1] = ['slash', 'heavy', 'thrust', 'whirl'].map(id => G.makeCard(id)); p.pile = []; G.vm('fillPile')(p, 4); const first = p.pile[0].u; G.stepPlayer(p, { mx: 1, my: 0, dash: true, aim: 0, ax: 800, ay: 500 }, DT); return p.pile[0].u === first ? '沒跳' : '跳過一張'; },
  finale(G, S) { const { p, Run } = S; Run.decks[1] = ['slash', 'heavy'].map(id => G.makeCard(id)); p.pile = []; const L = G.vm('peekCards')(p, 2); return L.map(x => x.key.endsWith('!') ? 'big' : '-').join(',') + ' 範圍 ' + G.moveDef(p, L[1].key).range; },
  riposte(G, S) { S.p.inv = 0; S.p.dInv = 0; G.vm('hurtPlayer')(S.p, 5, null); const nx = G.vm('drawCard')(S.p); return nx.key; },   // 走模擬層的被打（node 沒有畫面也要觸發）
  triple(G, S) { const { Run } = S, r = Run.rooms.find(x => x.kind === 'fusion'); G.enterRoom(S.p, r.id, null); const D = Run.decks[1]; D.push(G.makeCard('toss'), G.makeCard('upper')); const m = D[0]; return G.runOp(1, { k: 'fuse', u: [m.u, D.find(c => c.id === 'toss').u, D.find(c => c.id === 'upper').u] }) ? m.tr.length + ' 個特性' : '不能融三張'; },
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

// ---------- 6. 多人：隊友在自己電腦翻的牌，房主用同一份牌組查得到、算得出傷害；亂送的代號不會壞 ----------
{
  const S = arena(['blade', 'blade']), { G, W, Run } = S, mate = W.players[1];
  const c = card(G, 'rend'); Run.decks[2].push(c);
  const e = foe(G, mate.x + 60, mate.y);
  G.applyAct(mate, { k: 'hit', key: 'c' + c.u, ids: [e.id], a: 0 });
  ok('隊友的牌（破甲斬）：房主照隊友的牌組算傷害、上易傷', dmgOf(e) > 0 && e.vulnBy === 2, `傷害 ${Math.round(dmgOf(e))}，易傷 ${e.vuln}`);
  const c1 = Run.decks[1][0], d0 = dmgOf(e);
  G.applyAct(mate, { k: 'hit', key: 'c' + c1.u, ids: [e.id], a: 0 });
  ok('別人的牌編號不能拿來用', dmgOf(e) === d0 && G.moveDef(mate, 'c' + c1.u) === null);
  let crash = false;
  try { for (const k of ['', 'x', 'c999', 'bnope', 'c1.p9', null, 5]) G.applyAct(mate, { k: 'hit', key: k, ids: [e.id], a: 0 }); } catch (err) { crash = String(err); }
  ok('亂送的招式代號不會出錯', !crash, crash || '');
}

console.log(bad ? `沒過 ${bad} 項` : '全部通過');
process.exit(bad ? 1 : 0);
