'use strict';
// 牌的價值表（企劃的量測，算法照 docs/平衡.md「平衡標準」「打群改用實戰量的」）：只印，不當測試擋
//   node value.js [角色代號] [-v]
//   每個角色印：每張牌單張 %、接紅倍率；黃組（2～4 張，可重複）每秒傷害前 3、一下數字前 3；再印強化 2 次＋力量寶石 1 的黃組；
//   整副牌打一輪的平均每秒（起始牌組；smoke 跑過就再印每一局最後牌組的平均／最低／最高，讀 tests/out/smoke_decks.json）
//   --decks=角色代號：印那個角色 smoke 存的每一副牌一輪怎麼出（哪幾張、接什麼顏色、哪段是融進來的）
//   超過標準的行尾標「超」（太低標「低」）：單張 95～125%（蓄力牌單張 ≥ 60）、接紅 ≤ 1.3、黃組每秒 ≤ 基本牌 ×2（真正看整副牌平均）；一下的大數字不設上限，只印
//   沒算進去的：連擊、打完一輪的獎勵、合成寶石、遺物、牌的特殊效果；黃組、一輪都只算單體（不乘打到幾隻）
const { loadGame } = require('./load');
const fs = require('fs'), path = require('path');
let SMOKE = {};
try { SMOKE = JSON.parse(fs.readFileSync(path.join(__dirname, 'out', 'smoke_decks.json'), 'utf8')); } catch (e) { }
const G = loadGame(), { CARDS, CHARS, CFG } = G, K = CFG.CARD;
const args = process.argv.slice(2), ONLY = args.find(a => !a.startsWith('-')), V = args.includes('-v'), SHOW = (args.find(a => a.startsWith('--decks=')) || '').slice(8);

// 企劃定的價錢（% 點數，跟基本牌的差算進去）
const PRICE = { knock: 10, stun: 20, pierce: 10, parry: 20, deflect: 20, vuln: 20, chain: 25, plate: 20, rally: 15, orb: 25, prime: 15, load: 10, chase: 10, sanctum: 30, discharge: 20, spread: 20, shatter: 20, lead: 10, pull: 15, expose: -30, stiff: -25, heavyshot: 15 };
const MODEP = { hold: 20, lunge: 15, mine: 10 };
const OWN = { signal: 20, clamp: 20, swing: 15, pitdig: 15, pitline: 45, rift: 20 };   // 牌自己的效果（不是特性）
const MELEE_ON_RANGED = ['knife', 'chaseknife', 'fog', 'frostring'];   // 遠程角色的近身牌 ×0.5（遠程基本牌只打近戰一半）
const statP = c => (c.shock ? 20 : 0) + (c.chill ? 15 : 0) + (c.weak ? 15 : 0) + (c.vuln ? 20 : 0);
// 打群：平均打到幾隻＝1＋每 1k 面積多幾隻（smoke 實戰量的），最多 2.5
const PER = { fan: 0.018, line: 0.018, fly: 0.018, ring: 0.0095, circle: 0.0095, lob: 0.015 };
const area = d => d.shape === 'fan' ? 0.5 * (d.arc || 1.6) * d.range * d.range
  : d.shape === 'line' || d.shape === 'fly' ? d.range * (d.width || 16) * (d.dirs ? d.dirs.length : 1)
  : d.shape === 'ring' || d.shape === 'circle' ? Math.PI * d.range * d.range * ((d.arc || 6.29) / 6.29)
  : d.shape === 'lob' ? Math.PI * (d.r || 50) ** 2 : 0;
const crowd = d => Math.min(2.5, 1 + (PER[d.shape] || 0) * area(d) / 1000);

const STD = { lo: 95, hi: 125, holdLo: 60, red: 1.3, yel: 2 };
const HOLD = 1 + K.holdMul, VULN = CFG.STATUS ? CFG.STATUS.vuln.mul : 1.5, MIGHT = CFG.GEM.per.str;
const flag = (bad, low) => bad ? '　超' : low ? '　低' : '';

// 一張牌的數字：pw 強化次數、might 每段多打（力量寶石）
function stat(id, pw = 0, might = 0) {
  const c = CARDS[id], d = G.cardDef({ id, tr: c.tr || [], pw }), segs = [d, ...(d.parts || [])], hold = c.mode === 'hold';
  const hit = segs.reduce((s, x) => s + (x.dmg > 0 ? x.dmg + might : 0), 0);   // 打中那一下（多段加起來，不含毒）
  const dot = segs.reduce((s, x) => s + (x.poison ? x.poison * 3 : 0), 0);
  const grp = segs.reduce((s, x) => s + ((x.dmg > 0 ? x.dmg + might : 0) * (hold ? HOLD : 1) + (x.poison ? x.poison * 3 : 0)) * crowd(x.shape ? x : d), 0);
  return { id, c, d, hold, hit, dot, grp, cancel: d.cancel, cd: d.cd || 0, hitAt: d.hitAt || 0, vuln: !!d.vuln };
}

for (const ch of G.CHAR_IDS) {
  if (ONLY && ch !== ONLY) continue;
  const C = CHARS[ch], ids = C.pool.filter(id => CARDS[id]);
  // ---- 單張、接紅 ----
  const rows = ids.map(id => {
    const s = stat(id), t = s.cancel + s.cd + (s.hold ? K.holdT : 0), one = s.hit * (s.hold ? HOLD : 1) + s.dot;
    const tp = (s.c.tr || []).reduce((a, x) => a + (PRICE[x] ?? 0), 0) + (MODEP[s.c.mode] || 0) + statP(s.c) + (OWN[id] || 0);
    return { s, id, name: s.c.name, t, dps: one / t, eff: s.grp / t, tp, red: t / (t - CFG.LINK.redWind * s.hitAt) };
  });
  const b = rows.find(r => r.id === C.basic);
  for (const r of rows) r.v = Math.round(r.eff / b.eff * 100 * (MELEE_ON_RANGED.includes(r.id) ? 0.5 : 1) + r.tp - b.tp);
  console.log(`\n== ${C.name}（${ch}）基本 ${b.name}：每秒 ${b.dps.toFixed(0)}、打到 ${(b.eff / b.dps).toFixed(2)} 隻`);
  for (const r of rows.sort((x, y) => y.v - x.v)) {
    const basic = r === b, lo = r.s.hold ? STD.holdLo : STD.lo;
    const sv = basic ? '' : flag(r.v > STD.hi, r.v < lo), sr = flag(r.red > STD.red);
    console.log(`  ${r.name}${basic ? '（基本）' : ''} ${r.v}%${sv}｜接紅 ×${r.red.toFixed(2)}${sr}` + (V ? `　（傷 ${r.s.hit}${r.s.dot ? '＋毒' + r.s.dot : ''}、秒 ${r.t.toFixed(2)}、單體每秒 ${r.dps.toFixed(0)}、隻 ${(r.eff / r.dps).toFixed(2)}、價錢 ${r.tp}）` : ''));
  }
  // ---- 黃組：2～4 張（同一張可以重複），蓄力整組 ×2＋1 秒、易傷整組 ×1.5、時間＝cancel 加總＋冷卻加總 ----
  for (const [pw, might, tag] of [[0, 0, '不強化'], [2, MIGHT, `強化 2 次＋力量寶石 ${MIGHT}`]]) {
    const S = Object.fromEntries(ids.map(id => [id, stat(id, pw, might)])), bs = S[C.basic], baseDps = (bs.hit + bs.dot) / (bs.cancel + bs.cd);
    const out = [];
    const walk = (from, pick) => {
      if (pick.length >= 2) {
        const g = pick.map(id => S[id]), hold = g.some(x => x.hold), mul = (hold ? HOLD : 1) * (g.some(x => x.vuln) ? VULN : 1);
        const hit = g.reduce((s, x) => s + x.hit, 0) * mul, dot = g.reduce((s, x) => s + x.dot, 0);
        const t = g.reduce((s, x) => s + x.cancel + x.cd, 0) + (hold ? K.holdT : 0);
        const w = g.reduce((s, x) => s + (x.hit * mul + x.dot) * (MELEE_ON_RANGED.includes(x.id) ? 0.5 : 1), 0);   // 跟基本牌比時，遠程角色的近身牌照單張的規則 ×0.5
        out.push({ pick, hit, dps: (hit + dot) / t, cmp: w / t, t });
      }
      if (pick.length < 4) for (let i = from; i < ids.length; i++) walk(i, pick.concat(ids[i]));
    };
    walk(0, []);
    const name = o => o.pick.map(id => CARDS[id].name).join('＋');
    const line = o => `    ${name(o)}：每秒 ${o.dps.toFixed(0)}（基本 ×${(o.cmp / baseDps).toFixed(2)}）${flag(o.cmp > baseDps * STD.yel)}、一下 ${Math.round(o.hit)}、${o.t.toFixed(2)} 秒`;
    console.log(`  黃組 ${tag}，基本牌每秒 ${baseDps.toFixed(0)}：`);
    console.log('   每秒最高：'); for (const o of [...out].sort((x, y) => y.cmp - x.cmp).slice(0, 3)) console.log(line(o));
    console.log('   一下最大：'); for (const o of [...out].sort((x, y) => y.hit - x.hit).slice(0, 3)) console.log(line(o));
  }
  // ---- 整副牌打一輪：照遊戲翻牌切成一招一招，一下＝黃接起來的一組（打中取最慢、喘加起來），紅的那一下準備動作減半，冷卻每招加起來 ----
  const st = lap(ch);
  console.log(`  整副牌打一輪（單體）：起始 ${fmt(st)}`);
  const sm = SMOKE[ch] && SMOKE[ch].decks ? SMOKE[ch].decks.map(d => lap(ch, d)) : [];
  if (sm.length) { const v = sm.map(r => r.dps), avg = v.reduce((a, b) => a + b, 0) / v.length;
    console.log(`    smoke 最後的牌組（${SMOKE[ch].team}，${v.length} 副）：平均 ${avg.toFixed(0)}（起始 ×${(avg / st.dps).toFixed(2)}）、最低 ${Math.min(...v).toFixed(0)}、最高 ${Math.max(...v).toFixed(0)}`);
    if (SHOW === ch) sm.forEach((r, i) => console.log(`    第 ${i + 1} 副 ${fmt(r)}\n      ${r.text.join('\n      ')}`)); }
}

function lap(ch, deck) {
  const g = loadGame();
  g.worldStart([{ slot: 1, name: ch, char: ch }]);
  if (deck) g.Run.decks[1] = JSON.parse(JSON.stringify(deck));
  const p = g.W.players[0], draw = g.vm('drawCard');
  let dmg = 0, t = 0, n = 0, cards = 0;
  const text = [], COL = { R: ' 紅 ', B: ' 藍 ', Y: ' 黃 ' }, KR = g.vm('KEY_RE'), find = g.vm('findCard');
  const segName = key => { const x = KR.exec(key), c = x && find(1, +x[1]), f = c && (x[2] != null ? (c.fu || [])[+x[2]] : c); return f ? CARDS[f.id].name + (f.pw ? '+'.repeat(f.pw) : '') + (x[2] != null ? '(融)' : '') : key; };
  for (let k = 0; k < 200; k++) {
    const nx = draw(p);
    if (!nx) break;
    const beats = [];
    for (const sg of nx.seq) { if (!beats.length || sg.col !== 'Y') beats.push({ col: beats.length ? sg.col : null, defs: [] }); beats[beats.length - 1].defs.push(g.moveDef(p, sg.key)); }
    for (const b of beats) {
      const D = b.defs.filter(Boolean), H = Math.max(...D.map(d => d.hitAt || 0)), hold = D.some(d => d.mode === 'hold'), mul = (hold ? HOLD : 1) * (D.some(d => d.vuln) ? VULN : 1);
      t += H * (b.col === 'R' ? CFG.LINK.redWind : 1) + D.reduce((s, d) => s + d.cancel, 0) - H + (hold ? K.holdT : 0);
      for (const d of D) for (const x of [d, ...(d.parts || [])]) dmg += (x.dmg > 0 ? x.dmg : 0) * mul + (x.poison ? x.poison * 3 : 0);
    }
    t += nx.seq.reduce((s, sg) => s + ((g.moveDef(p, sg.key) || {}).cd || 0), 0);
    n++; cards += nx.seq.length;
    text.push(nx.seq.map((sg, i) => (i ? COL[sg.col] || ' ? ' : '') + segName(sg.key)).join('') + (nx.seq.some(sg => (g.moveDef(p, sg.key) || {}).cd) ? `（冷卻 ${nx.seq.reduce((s, sg) => s + ((g.moveDef(p, sg.key) || {}).cd || 0), 0).toFixed(1)}）` : ''));
    if (nx.last) break;
  }
  return { dps: dmg / t, dmg, t, n, cards, text };
}
function fmt(r) { return `每秒 ${r.dps.toFixed(0)}（${r.cards} 段、${r.n} 招、${r.t.toFixed(2)} 秒、傷害 ${Math.round(r.dmg)}）`; }
