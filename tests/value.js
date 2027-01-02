'use strict';
// 牌的價值表（企劃的量測，算法照 docs/平衡.md「平衡標準」「打群改用實戰量的」）：只印，不當測試擋
//   node value.js [角色代號] [-v]
//   每個角色印：每張牌單張 %；整副牌（左鍵排的招式，不算強化）打一輪的平均每秒（起始；smoke 跑過就再印每一局最後的平均／最低／最高，讀 tests/out/smoke_decks.json）
//   --decks=角色代號：印那個角色 smoke 存的每一副牌一輪怎麼出
//   超過標準的行尾標「超」（太低標「低」）：單張 95～125%（蓄力牌單張 ≥ 60）
//   沒算進去的：連擊、強化、遺物、牌的特殊效果（搭箭給齊射的箭有算：一輪用遊戲的 deckLap）；一輪只算單體（不乘打到幾隻）
const { loadGame, pickFirst } = require('./load');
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

const STD = { lo: 95, hi: 125, holdLo: 60 };
const HOLD = 1 + K.holdMul;
const flag = (bad, low) => bad ? '　超' : low ? '　低' : '';

// 一張牌的數字
function stat(id) {
  const c = CARDS[id], d = G.cardDef({ id, tr: c.tr || [] }), segs = [d, ...(d.parts || [])], hold = c.mode === 'hold';
  const hit = segs.reduce((s, x) => s + (x.dmg > 0 ? x.dmg : 0), 0);   // 打中那一下（多段加起來，不含毒）
  const dot = segs.reduce((s, x) => s + (x.poison ? x.poison * 3 : 0), 0);
  const grp = segs.reduce((s, x) => s + ((x.dmg > 0 ? x.dmg : 0) * (hold ? HOLD : 1) + (x.poison ? x.poison * 3 : 0)) * crowd(x.shape ? x : d), 0);
  return { id, c, d, hold, hit, dot, grp, cancel: d.cancel, cd: d.cd || 0 };
}

for (const ch of G.CHAR_IDS) {
  if (ONLY && ch !== ONLY) continue;
  const C = CHARS[ch], ids = C.pool.filter(id => CARDS[id]);
  // ---- 單張 ----
  const rows = ids.map(id => {
    const s = stat(id), t = s.cancel + s.cd + (s.hold ? K.holdT : 0), one = s.hit * (s.hold ? HOLD : 1) + s.dot;
    const tp = (s.c.tr || []).reduce((a, x) => a + (PRICE[x] ?? 0), 0) + (MODEP[s.c.mode] || 0) + statP(s.c) + (OWN[id] || 0);
    return { s, id, name: s.c.name, t, dps: one / t, eff: s.grp / t, tp, dz: s.c.dz / t };
  });
  const b = rows.find(r => r.id === C.basic);
  for (const r of rows) r.v = Math.round(r.eff / b.eff * 100 * (MELEE_ON_RANGED.includes(r.id) ? 0.5 : 1) + r.tp - b.tp + (r.dz - b.dz) / 5);   // 王的暈條：每秒比基本牌多 5 點＝＋1%
  console.log(`\n== ${C.name}（${ch}）基本 ${b.name}：每秒 ${b.dps.toFixed(0)}、打到 ${(b.eff / b.dps).toFixed(2)} 隻`);
  for (const r of rows.sort((x, y) => y.v - x.v)) {
    const basic = r === b, lo = r.s.hold ? STD.holdLo : STD.lo;
    const sv = basic ? '' : flag(r.v > STD.hi, r.v < lo);
    console.log(`  ${r.name}${basic ? '（基本）' : ''} ${r.v}%${sv}　暈 ${r.s.c.dz}（每秒 ${r.dz.toFixed(0)}）` + (V ? `　（傷 ${r.s.hit}${r.s.dot ? '＋毒' + r.s.dot : ''}、秒 ${r.t.toFixed(2)}、單體每秒 ${r.dps.toFixed(0)}、隻 ${(r.eff / r.dps).toFixed(2)}、價錢 ${r.tp}）` : ''));
  }
  // ---- 整副牌打一輪（遊戲的 deckLap） ----
  const st = lap(ch);
  console.log(`  整副牌打一輪（單體）：起始 ${fmt(st)}`);
  const sm = SMOKE[ch] && SMOKE[ch].decks ? SMOKE[ch].decks.filter(d => d.every(c => CARDS[c.id])).map(d => lap(ch, d)) : [];   // smoke_decks.json 是舊的：有拿掉的牌那副就不算
  if (sm.length) { const v = sm.map(r => r.dps), avg = v.reduce((a, b) => a + b, 0) / v.length;
    console.log(`    smoke 最後的牌組（${SMOKE[ch].team}，${v.length} 副）：平均 ${avg.toFixed(0)}（起始 ×${(avg / st.dps).toFixed(2)}）、最低 ${Math.min(...v).toFixed(0)}、最高 ${Math.max(...v).toFixed(0)}`);
    if (SHOW === ch) sm.forEach((r, i) => console.log(`    第 ${i + 1} 副 ${fmt(r)}\n      ${r.text.join('\n      ')}`)); }
}

function lap(ch, deck) {
  const g = loadGame();
  g.worldStart([{ slot: 1, name: ch, char: ch }]);
  pickFirst(g);
  if (deck) g.Run.decks[1] = JSON.parse(JSON.stringify(deck));
  const r = g.vm('deckLap')(1), KR = g.vm('KEY_RE'), find = g.vm('findCard'), p = { slot: 1 };
  const name = key => { const x = KR.exec(key), c = x && find(1, +x[1]); return c ? CARDS[c.id].name : key; };
  r.text = r.combos.map(seq => seq.map(sg => name(sg.key) + ((g.moveDef(p, sg.key) || {}).cd ? `（冷卻 ${g.moveDef(p, sg.key).cd}）` : '')).join(''));
  return r;
}
function fmt(r) { return `每秒 ${r.dps.toFixed(0)}（${r.n} 招、${r.t.toFixed(2)} 秒、傷害 ${Math.round(r.dmg)}）`; }
