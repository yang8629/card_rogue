// 電腦在平靜的房間怎麼選（smoke.js --build=good|rmb|random；不寫就用遊戲裡的 runAuto）
//   good＝左鍵排的每秒傷害最高（重攻擊流；祕術師加引爆、神官加光球回血，FEED）、rmb＝強化先給右鍵（右鍵流）、random＝隨便放
//   good／rmb：每個選擇都試算全部的放、換、合，挑分數最高的；血少於一半休息選回血
'use strict';
const COLS = ['R', 'B', 'Y'];

//   color（smoke.js --color=紅|藍|黃）：招式三選一有那色就拿那色、最長那串要是那色（分數 ×3，只有 1 張時 ×1.5），其他照分數
//   mixed（smoke.js --mix）：招式三選一隨機拿一張，不看顏色；其他照 mode 排
//   mix2（smoke.js --mix2）：混色——左鍵排相鄰不同色（紅藍紅藍…，不成串、不放收尾），其他照 good 排
//   duo（smoke.js --duo）：雙色——左鍵排剛好兩串、不同色、各 2 種招；mono（--mono）：左鍵排只有一種顏色（哪色都行）。其他照 good 排
//   tri（smoke.js --tri）：選牌、買牌先湊滿三色各 2 種招（挑能多一種的），湊滿後照 good；怎麼排照 good
//   open（smoke.js --open=RBY）：開局那次照順序一局選一色（12 局＝每色 4 局），不寫就隨機
//   one（smoke.js --one）：只用開局有顏色的那一招：三選一、商店有同名的才拿，全部排成一整排，強化都插在上面
function makeBuild(G, mode, color, { mix: mixed, mix2, one, cell, duo, mono, normb, tri, open } = {}) {
  const cellOld = cell === 'old';
  const { Run, RUN_OPS: O } = G, F = {};
  for (const k of ['deckLap', 'canBuy', 'myObj', 'canReroll']) F[k] = G.vm(k);
  const any = L => L[Math.floor(Math.random() * L.length)];
  const top = L => L.reduce((a, b) => (b && (!a || b.v > a.v) ? b : a), null);
  // ---------- 算過的記起來（只為了快：排出來的牌、分數跟不記一模一樣） ----------
  //   分數只看：角色、遺物、右鍵升級、左鍵排和右鍵排（種類、特性、級數，不看編號）→ 同樣的排法只算一次（MEMO）
  //   還沒算過的：fast() 期間把遊戲的 moveDef 等換成會記的，出來就換回去。記的東西分兩種：
  //     照內容記（整局有效）：一招吃了哪些強化的資料、強化加總；照這一次的排法記（NOW，每次算分清掉）：誰吃到誰、哪些成一串
  const NAMES = ['moveDef', 'boostsOf', 'boostSum', 'finChains', 'finLinks', 'eatOf'], VC = new Map(), MEMO = new Map(), MOVE = new Map(), SUM = new Map(); let on = 0, NOW = null;
  const tag = c => (c.k === 'b' ? '+' + c.id + c.lv : c.id + (c.tr && c.tr.length ? '/' + c.tr.join('/') : '')), tags = L => { let s = ''; for (const c of L) s += tag(c) + ' '; return s; };
  const keep = (M, k, f) => { let v = M.get(k); if (v === undefined) M.set(k, v = f()); return v; };
  const whoOf = slot => Run.chars[slot] + '|' + ((Run.relics && Run.relics[slot]) || []).join() + '|' + ((Run.ups && Run.ups[slot]) || []).join();
  const fresh = slot => { NOW = { slot, who: whoOf(slot), eat: null, by: new Map(), chain: new Map(), link: new Map(), bst: new Map(), aa: new Map(), rmb: undefined }; };
  const swap = G.vm('(f => { ({ ' + NAMES.join(', ') + ' } = f); })'), raws = G.vm('() => ({ ' + NAMES.join(', ') + ' })'); let raw = null;
  const MINE = {
    eatOf: (rw, ups) => (NOW && rw === Run.rows[NOW.slot] ? NOW.eat || (NOW.eat = raw.eatOf(rw, ups)) : raw.eatOf(rw, ups)),
    boostSum: (L, ch) => keep(SUM, (ch || '') + '|' + tags(L), () => raw.boostSum(L, ch)),
    boostsOf: (slot, u, u2) => (NOW && slot === NOW.slot ? keep(NOW.bst, u2 == null ? u : u + '+' + u2, () => raw.boostsOf(slot, u, u2)) : raw.boostsOf(slot, u, u2)),
    finChains: (L, R) => (NOW ? keep(NOW.chain, L, () => raw.finChains(L, R)) : raw.finChains(L, R)),   // 遺物改的規則 R 一次算分裡不會變
    finLinks: L => (NOW ? keep(NOW.link, L, () => raw.finLinks(L)) : raw.finLinks(L)),
    moveDef(p, key) {
      if (!NOW || !p || p.slot !== NOW.slot) return raw.moveDef(p, key);
      if (key === 'rmb') return NOW.rmb === undefined ? (NOW.rmb = raw.moveDef(p, key)) : NOW.rmb;
      const m = /^c(\d+)([\^*!]*)$/.exec(key); if (!m) return raw.moveDef(p, key);
      const u = +m[1], c = keep(NOW.by, u, () => V('findCard')(p.slot, u)); if (!c) return raw.moveDef(p, key);
      const eat = V('eatOf')(Run.rows[p.slot], V('upsOf')(p.slot).length).eat[u] || [], rw = Run.rows[p.slot];
      return keep(MOVE, (p.char || Run.chars[p.slot]) + '|' + tag(c) + '|' + V('aaSpot')(p.slot, u) + '|' + eat.map(x => tag(rw.left.find(b => b.u === x))).join('') + '|' + m[2], () => raw.moveDef(p, key));
    },
  };
  const fast = f => (...a) => { if (on) return f(...a); raw = raws(); on = 1; VC.clear(); swap(MINE); try { return f(...a); } finally { on = 0; NOW = null; swap(raw); } };
  // ---------- 招式牌＋強化牌 ----------
  //   分數＝左鍵排打一輪的每秒（deckLap，強化照 CFG.BOOST.est 估；單體、打 4 隻各除以開局牌組的，各算一半）＋右鍵每秒（下面 RE 估）× 權重（右鍵流 8 倍）
  const V = k => { if (!on) return G.vm(k); let f = VC.get(k); if (f === undefined) VC.set(k, f = G.vm(k)); return f; }, BRE = { again: 0.6, big: 1, quake: 1, pull: 1 / 150, fly: 2, vuln: 0.05, guard: 0.02 };
  const isB = c => c.k === 'b', ROWZ = ['left', 'right', 'bag'];
  // 右鍵每秒估值：鏟起照落地（BRE 倍率），其他右鍵＝本身的傷害＋結束那裡炸的（CFG.BOOST.burst）
  function rmbEst(slot) {
    const R = V('rmbDef')(G.playerBySlot(slot)), B = R.bst || {}, K = G.CFG.BOOST, bd = (K.burst.dmg[R.kind] || 0) * (K.rmbMul[Run.chars[slot]] || 1); if (R.kind === 'detonate') return 0;   // 引爆看左鍵上多少毒（FEED）
   
    if (!bd) { let k = 1; for (const f in BRE) k += (B[f] || 0) * BRE[f]; return (R.wallDmg || 0) * k / R.cd; }
    const own = R.dmg || R.quakeDmg || R.wallDmg || bd / 2;
    return (own * (1 + (B.big || 0) * 0.3) + bd * ((B.again || 0) * K.again + (B.quake || 0) + (B.fly || 0) * 0.5) * (1 + (B.big || 0) * 0.6)) / R.cd;
  }
  // 右鍵要靠左鍵餵的角色（只有 good）：左鍵排打一輪放上去多少毒、掉幾顆光球，換算成每秒
  //   引爆：同一隻身上疊到右鍵好的那一刻（毒每秒自己掉 1 層；毒不消失，算第一次和第二次的平均）；右鍵的強化照引爆的傷害；沒算蓄爆
  //   祈禱：打一隻，一招掉一顆；光球 orbLife 秒就消失、一間最多 orbCap 顆。一顆算 3 血（平衡是照這個量的）；HEAL 每秒回 1 血分數多幾成（暫定）、最多 HEAL_MAX 倍
  const HEAL = 0.1, HEAL_MAX = 1.5;
  const FEED = {
    detonate(v, R, cd, lap, defs, w) {
      const layers = defs.reduce((a, d) => a + [d, ...(d.parts || [])].reduce((b, x) => b + (x.poison || 0), 0), 0) / lap.t, B = R.bst || {}, P = G.CFG.BOOST.pop;
      const n = Math.max(0, layers - 1 / G.CFG.STATUS.poison.every) * cd, one = (V('popDmg')(R, n) + V('popDmg')(R, n * 2)) / 2;
      return v + w * one * (1 + (B.again || 0) * P.again + (B.quake || 0) + (B.fly || 0) * 0.5) * (1 + (B.big || 0) * 0.3) * (B.vuln ? 1.25 : 1) / cd;
    },
    repair(v, R, cd, lap, defs) {
      const K = G.CFG.CARD, orbs = defs.filter(d => V('hasFx')(d, 'orb')).length / lap.t, n = Math.min(orbs * Math.min(cd, K.orbLife), K.orbCap);
      return v * Math.min(HEAL_MAX, 1 + HEAL * n * 3 / cd);
    },
  };
  function feed(slot, v, lap, style) {
    const p = G.playerBySlot(slot), R = V('rmbDef')(p), F0 = FEED[R.kind];
    if (!F0 || !(lap.t > 0) || (style !== 'good' && R.kind !== 'detonate')) return v;
    const defs = lap.combos.map(c => c[0].key && V('moveDef')({ slot }, c[0].key)).filter(Boolean);
    return F0(v, R, R.cd * (V('passiveOf')(p).cdMul || 1), lap, defs, style === 'rmb' ? 8 : 1);
  }
  // 打 4 隻：要打的那隻在前面 60，另外 3 隻離牠 55、平均分開；轉 8 個方向取平均，這一下打到幾隻（照遊戲的形狀判定）
  const SIM = V('SHAPE_SIM'), PACK = { d: 60, gap: 55, r: 14 }, HITS = new Map();
  function hitsOf(x, d, near = 0) {   // near：旁邊的先拉近幾格（雙色前黃）
    if (x.one) return 1;
    const sh = x.shape || d.shape, D = x.shape ? x : Object.assign({}, x, { shape: sh }), R = x.range, onIt = sh === 'lob' || (d.fin && !d.self && (!d.rush || d.leap));   // 瓶子、收尾的砸和掃：圓心就在要打的那隻身上
    const k = [sh, R, x.r, x.arc, x.width, x.reach, x.dirs && x.dirs.join(), onIt, near].join('|'); if (HITS.has(k)) return HITS.get(k);
    const at = onIt ? 0 : sh === 'circle' ? D.reach || 0 : PACK.d, p = { x: 0, y: 0, r: 16 }, GAP = Math.max(28, PACK.gap - near); let n = 0;
    for (let t = 0; t < 8; t++) for (let i = 0; i < 4; i++) { const a = (t / 8 + i) / 3 * Math.PI * 2, o = i === 3 ? { x: at, y: 0 } : { x: at + Math.cos(a) * GAP, y: Math.sin(a) * GAP }; if (sh === 'lob' ? Math.hypot(o.x, o.y) < (x.r || 50) + PACK.r : SIM[sh].inside(p, D, 0, o, PACK.r)) n++; }
    HITS.set(k, Math.max(1, n / 8)); return HITS.get(k);
  }
  // 單體和打 4 隻的數字差很多：各自除以開局牌組的分數再各算一半（最後乘回開局的單體，單位跟右鍵每秒一樣）
  const BASE = {}, base = slot => BASE[slot] || (BASE[slot] = F.deckLap(slot, hitsOf)), mix = (slot, lap) => (lap.dps + lap.dps4 * base(slot).dps / base(slot).dps4) / 2;
  const chains = slot => V('finChains')(V('deckOf')(slot), V('rowRule')(slot));
  const colMul = slot => { if (!color) return 1; const L = chains(slot), n = c => Math.max(0, ...L.filter(r => r.c === c).map(r => r.n)), me = n(color); return me < 1 || COLS.some(c => c !== color && n(c) > me) ? 1 : me > 1 ? 3 : 1.5; };
  // 混色：相鄰（基本牌不算）每多一張同色 ×0.1；整排只有一色 ×0.5
  const mixMul = slot => { if (!mix2) return 1; const L = chains(slot); return 0.1 ** L.reduce((a, r) => a + r.us.length - 1, 0) * (new Set(L.map(r => r.c)).size > 1 ? 1 : 0.5); };
  // 雙色：湊得出剛好 2＋2 之前，越接近分數越高；單色：每多一種顏色 ×0.1
  const duoMul = slot => {
    const L = chains(slot); if (mono) return 0.1 ** Math.max(0, new Set(L.map(r => r.c)).size - 1); if (!duo) return 1;
    const R = L.filter(r => r.n >= 2), ok = R.length === 2 && L.length === 2 && R[0].c !== R[1].c && R.every(r => r.n === 2);
    return ok ? 1 : 0.02 * (1 + new Set(R.map(r => r.c)).size * 3 + new Set(L.map(r => r.c)).size) / (1 + Math.max(0, L.length - 2));
  };
  const bscore = fast((slot, rows, style) => keep(MEMO, slot + style + '|' + whoOf(slot) + '|' + tags(rows.left) + '|' + tags(rows.right), () => scoreNow(slot, rows, style)));
  function scoreNow(slot, rows, style) {
    if (!BASE[slot]) { NOW = null; base(slot); }
    const real = Run.rows[slot]; Run.rows[slot] = rows; V('syncDeck')(slot); fresh(slot);
    try { const lap = F.deckLap(slot, hitsOf); if (normb) return mix(slot, lap) * colMul(slot) * mixMul(slot) * duoMul(slot); const v = mix(slot, lap) + (style === 'rmb' ? 8 : 1) * rmbEst(slot); return feed(slot, v, lap, style) * colMul(slot) * mixMul(slot) * duoMul(slot); } finally { NOW = null; Run.rows[slot] = real; V('syncDeck')(slot); }
  }
  function bops(rw) {
    const ops = [], all = ROWZ.flatMap(z => rw[z]);
    // 強化插在哪張招式上、右鍵；招式換、插、拿回
    const ms = rw.left.filter(c => !isB(c));
    for (const c of all) {
      if (isB(c)) { for (const m of ms) ops.push(['place', { u: c.u, on: m.u }]); ops.push(['place', { u: c.u, z: 'right' }], ['place', { u: c.u, z: 'bag' }]); for (const o of all) if (o !== c && isB(o) && o.id === c.id && o.lv === c.lv && c.lv < 3) ops.push(['merge', { u: c.u, v: o.u }]); }
      else { for (const o of all) if (o !== c && !isB(o)) ops.push(['swap', { u: c.u, v: o.u }]); rw.left.forEach((x, i) => { if (!isB(x)) ops.push(['place', { u: c.u, z: 'left', i }]); }); ops.push(['place', { u: c.u, z: 'left', i: rw.left.length }], ['place', { u: c.u, z: 'bag' }]); }
    }
    return ops;
  }
  // 排：每次試全部的放法，有變強就照做再重試（最多 12 次）
  const barrange = fast((slot, style, rw = Run.rows[slot]) => arrange(slot, style, rw));
  function arrange(slot, style, rw) {
    if (one && oneOf(slot)) {   // 同一招全部排成一整排，只試強化怎麼插
      const all = [...rw.left, ...rw.bag], id = oneOf(slot), L = all.filter(c => !isB(c) && c.id === id), B = r => bops(r).filter(([, op]) => op.z !== 'right' && isB([...r.left, ...r.bag].find(c => c.u === op.u) || {}));
      const inL = V('finGroups')(rw.left).filter(g => g.m.id === id), S = new Set(inL.flatMap(g => [g.m, ...g.b])), more = L.filter(c => !S.has(c));
      return climb(slot, style, Object.assign({}, rw, { left: [...inL.flatMap(g => [g.m, ...g.b]), ...more], bag: all.filter(c => !S.has(c) && !more.includes(c)) }), B);
    }
    // 一次只換一張排不出長串：每個顏色先試「手上那色全部排在一起」（其他的照舊放後面），跟現在的排法比，最好的再慢慢改
    const finL = L => L.flatMap(g => (g.m ? [g.m] : []).concat(g.b)), col = V('CARD_COL'), starts = [rw], G0 = V('finGroups')(rw.left), pool = rw.bag.filter(c => !isB(c));
    for (const c of COLS) {
      const mine = G0.filter(g => col[g.m.id] === c), add = pool.filter(m => col[m.id] === c); if (mine.length + add.length < 2) continue;
      const rest = G0.filter(g => col[g.m.id] !== c), bag = rw.bag.filter(x => !add.includes(x)), join = L => L.flatMap(g => [g.m, ...g.b]), run = [...mine, ...add.map(m => ({ m, b: [] }))];
      starts.push(Object.assign({}, rw, { left: join([...run, ...rest]), bag }), Object.assign({}, rw, { left: join(run), bag: bag.concat(join(rest)) }));
      // 這色最好的 2～4 張，最好的放最後（強化插在最後一張，收尾也吃到）
      const one = run.map(g => ({ g, v: bscore(slot, Object.assign({}, rw, { left: [g.m] }), style) })).sort((x, y) => y.v - x.v).map(x => x.g), loose = join(G0).filter(isB);
      for (const n of [2, 3, 4]) { if (one.length < n) break; const L = one.slice(0, n).map(g => g.m).reverse(), at = new Set(L); starts.push(Object.assign({}, rw, { left: [...L, ...loose.slice(0, G.CFG.BOOST.eat)], bag: rw.bag.filter(x => !at.has(x)).concat(G0.map(g => g.m).filter(m => !at.has(m)), loose.slice(G.CFG.BOOST.eat)) })); }
    }
    // 雙色、三色（自選時也試，不然一次換一張排不到）：每兩色各拿最好的 2 種，兩種順序都試（強化插在每串最後一張）
    if (duo || !(mono || color || mix2 || one)) {
      const ms = G0.map(g => g.m).concat(pool), loose = finL(G0).filter(isB), one = {};
      const best = c => one[c] || (one[c] = ms.filter(m => col[m.id] === c).map(m => ({ m, v: bscore(slot, Object.assign({}, rw, { left: [m] }), style) })).sort((x, y) => y.v - x.v).map(x => x.m).filter((m, i, A) => A.findIndex(q => q.id === m.id) === i).slice(0, 2).reverse());
      const SETS = []; for (const a of COLS) for (const b of COLS) if (a !== b) { SETS.push([a, b]); if (!duo) for (const c of COLS) if (c !== a && c !== b) SETS.push([a, b, c]); }   // 三色大招：六種順序
      for (const K of SETS) if (K.every(c => best(c).length === 2)) {
        const e = G.CFG.BOOST.eat, L = K.flatMap((c, i) => [...best(c), ...loose.slice(e * i, e * (i + 1))]), S = new Set(L);
        starts.push(Object.assign({}, rw, { left: L, bag: rw.bag.filter(x => !S.has(x)).concat(G0.map(g => g.m).filter(m => !S.has(m)), loose.slice(e * K.length)) }));
      }
    }
    // 混色：兩色、三色輪流排（各拿最好的 1～3 張；強化先拿下來，再慢慢插）
    if (mix2) {
      const ms = G0.map(g => g.m).concat(pool), best = c => ms.filter(m => col[m.id] === c).map(m => ({ m, v: bscore(slot, Object.assign({}, rw, { left: [m] }), style) })).sort((x, y) => y.v - x.v).map(x => x.m), loose = finL(G0).filter(isB);
      const SETS = [];
      for (const a of COLS) for (const b of COLS) if (a !== b) { SETS.push([a, b]); for (const c of COLS) if (c !== a && c !== b) SETS.push([a, b, c]); }
      for (const K of SETS) for (const n of [1, 2, 3]) { const H = K.map(best); if (H.some(h => h.length < n)) continue; const L = []; for (let t = 0; t < n; t++) for (const h of H) L.push(h[t]); const S = new Set(L); starts.push(Object.assign({}, rw, { left: L, bag: rw.bag.filter(x => !S.has(x)).concat(G0.map(g => g.m).filter(m => !S.has(m)), loose) })); }
    }
    // 同一招連放（AA）：有兩張以上同名的，試試排在一起（場上的、手上的）
    const all = G0.map(g => g.m).concat(pool);
    for (const id of new Set(all.map(m => m.id))) {
      const same = all.filter(m => m.id === id).slice(0, V('hasRelic')(slot, 'bones') ? 9 : G.CFG.FINISH.aa.max); if (same.length < 2) continue;
      const S = new Set(same), rest = G0.filter(g => !S.has(g.m)), run = same.map(m => G0.find(g => g.m === m) || { m, b: [] }), join = L => L.flatMap(g => [g.m, ...g.b]), bag = rw.bag.filter(x => !S.has(x));
      starts.push(Object.assign({}, rw, { left: join([...run, ...rest]), bag }), Object.assign({}, rw, { left: join([...rest, ...run]), bag }), Object.assign({}, rw, { left: join(run), bag: bag.concat(join(rest)) }));
    }
    // 頭尾相連（遺物）：一色拆到排頭和排尾，中間夾別色
    if (V('hasRelic')(slot, 'loop')) for (const r of starts.slice()) { const L = V('finGroups')(r.left), i = L.findIndex((g, k) => k > 0 && col[g.m.id] !== col[L[0].m.id]); if (i > 1) starts.push(Object.assign({}, r, { left: finL([...L.slice(i - 1), ...L.slice(0, i - 1)]) }), Object.assign({}, r, { left: finL([...L.slice(1), L[0]]) })); }
    // 輕裝（遺物）：左鍵只放得下幾張，多的放回備用區
    if (rw.max) starts.forEach((r, i) => { const L = V('finGroups')(r.left); if (L.length > rw.max) starts[i] = Object.assign({}, r, { left: finL(L.slice(0, rw.max)), bag: r.bag.concat(finL(L.slice(rw.max))) }); });
    const top2 = starts.map(r => ({ r, v: bscore(slot, r, style) })).sort((a, b) => b.v - a.v).slice(0, 2);
    return top2.map(x => climb(slot, style, x.r)).reduce((a, b) => (b.v > a.v ? b : a));
  }
  const climb = fast((slot, style, rw, ops = bops) => climbNow(slot, style, rw, ops));
  function climbNow(slot, style, rw, ops) {
    const ups = G.vm('upsOf')(slot).length, after = V('rowsAfter');
    let v = bscore(slot, rw, style);
    for (let pass = 0; pass < 12; pass++) {
      let best = null;
      for (const [k, op] of ops(rw)) { const r = after(rw, k, op, ups); if (!r.rows) continue; const x = bscore(slot, r.rows, style); if (x > v + 1e-9 && (!best || x > best.v)) best = { v: x, rw: r.rows }; }
      if (!best) break;
      v = best.v; rw = best.rw;
    }
    return { v, rw };
  }
  // 湊三色：這張是不是還缺的（那色手上不到 2 種、又是沒有的招）
  const lack = (slot, id) => { const C = V('CARD_COL'), c = C[id], has = [...Run.rows[slot].left, ...Run.rows[slot].bag]; return !!c && !has.some(x => x.id === id) && new Set(has.filter(x => C[x.id] === c).map(x => x.id)).size < 2; };
  const oneId = {}, oneOf = slot => oneId[slot] || (oneId[slot] = ([...Run.rows[slot].left, ...Run.rows[slot].bag].find(c => V('CARD_COL')[c.id]) || {}).id);   // 看開局真的拿到的；沒有顏色牌（單人神官：杖擊兩張）就等拿到第一張有顏色的
  const withBag = (rw, c) => Object.assign({}, rw, { bag: rw.bag.concat(c) });
  const bset = (slot, rw) => { Run.rows[slot] = rw; V('syncDeck')(slot); };
  // 拿這個遺物以後整副牌重排是幾倍：改排牌規則的真的試排；其他的當 1.06 倍（跟商店買遺物同一個數）
  function relicTry(slot, style, id, v0) {
    if (!['cloth', 'loop', 'bones', 'thick', 'light'].includes(id)) return 1.06;
    const R0 = Run.relics[slot], W0 = Run.rows[slot]; Run.relics[slot] = R0.slice(); Run.rows[slot] = Object.assign({}, W0, { left: W0.left.slice(), bag: W0.bag.slice() });
    try { G.vm('gainRelic')(slot, id); return barrange(slot, style).v / v0; } finally { Run.relics[slot] = R0; Run.rows[slot] = W0; V('syncDeck')(slot); }
  }
  function boostGood(slot, p, r, style) {
    O.open(slot); V('cellarAuto')(slot, slot => { const L = Run.rows[slot].bag.filter(c => V('CARD_COL')[c.id]); return L[0]; });   // 祭壇：備用區沒用到的有顏色的牌拿去換
    const picks = () => { for (let k = 0; k < 40 && Run.offers[slot].length; k++) {
      const o = Run.offers[slot][0], L = o.list || [];
      let c = 0;
      if (o.dice) { O.pick(slot, { n: 0, c: 0 }); continue; }   // 骰子：兩個都給
      if (o.first) { const at = L.findIndex(x => V('CARD_COL')[x.id] === (open || color)); O.pick(slot, { n: 0, c: at >= 0 ? at : Math.floor(Math.random() * L.length) }); continue; }   // 開局：隨機選色，不然每個角色每局都選同一色
      if (one && o.k === 'card') { O.pick(slot, { n: 0, c: L.findIndex(x => (oneOf(slot) ? x.id === oneOf(slot) : V('CARD_COL')[x.id])) }); continue; }
      if (o.k === 'relic') { const v0 = barrange(slot, style).v, vs = L.map(id => relicTry(slot, style, id, v0) * (1 + Math.random() * 0.02)); c = vs.indexOf(Math.max(...vs)); }
      else if (mixed && o.k === 'card') c = Math.floor(Math.random() * L.length);
      else if (o.k === 'boost' || o.k === 'card') { const vs = L.map(x => barrange(slot, style, withBag(Run.rows[slot], x)).v); const own = o.k === 'card' && color ? L.map(x => V('CARD_COL')[x.id] === color) : null; if (own && own.some(Boolean)) own.forEach((y, i) => { if (!y) vs[i] = -1; }); if (tri && o.k === 'card' && L.some(x => lack(slot, x.id))) L.forEach((x, i) => { if (!lack(slot, x.id)) vs[i] = -1; }); c = vs.indexOf(Math.max(...vs)); }
      if ((o.k === 'boost' || o.k === 'card') && F.canReroll(slot, o) && barrange(slot, style, withBag(Run.rows[slot], L[c])).v < barrange(slot, style).v * 1.01 && O.reroll(slot, { n: 0 })) continue;   // 三個都沒讓牌組變強 1% 就重抽
      if (!O.pick(slot, { n: 0, c })) O.pick(slot, { n: 0, c: -1 });
    } };
    picks();
    if (F.myObj(slot, 'cell')) {   // 加格台：有 2 級的強化就升級（挑升了整副牌最強的那張），不然拿格子；--cell=old 都拿格子
      const rw = Run.rows[slot], ups = cellOld ? [] : V('cellUps')(slot).filter(c => c.lv >= 2), at = c => { c.lv++; const v = barrange(slot, style, rw).v; c.lv--; return v; };
      const b = top(ups.map(c => ({ v: at(c), u: c.u }))); O.cell(slot, b ? { u: b.u } : null); go.cell[b ? 1 : 0]++;
    }
    if (F.myObj(slot, 'rest')) { if (p.hp < p.maxhp * 0.5) O.rest(slot, { v: 'heal' }); else { O.rest(slot, { v: 'boost' }); picks(); } }
    if (r.kind === 'shop') {
      const S = Run.shops[r.id];
      S.wares.forEach((it, w) => { if (it && it.k === 'potion' && p.hp < p.maxhp * 0.7 && F.canBuy(slot, it)) O.buy(slot, { w }); });
      for (let k = 0; k < 8; k++) {
        const v0 = barrange(slot, style).v, can = [], put = (v, cost, run) => { if (v > v0 * 1.005) can.push({ v: (v - v0) / cost, run }); };
        S.goods[slot].forEach((it, g) => { if (!it || !F.canBuy(slot, it)) return; put(barrange(slot, style, withBag(Run.rows[slot], it.c)).v, it.cost, () => O.buy(slot, { g })); });
        S.cards[slot].forEach((it, n) => { if (it && (!one || (oneOf(slot) ? it.c.id === oneOf(slot) : V('CARD_COL')[it.c.id])) && F.canBuy(slot, it)) put(barrange(slot, style, withBag(Run.rows[slot], it.c)).v, it.cost, () => O.buy(slot, { n })); });
        S.wares.forEach((it, w) => { if (it && it.k === 'relic' && F.canBuy(slot, it)) put(v0 * 1.06, it.cost, () => O.buy(slot, { w })); });
        if (tri) S.cards[slot].forEach((it, n) => { if (it && F.canBuy(slot, it) && lack(slot, it.c.id)) can.push({ v: 1e9 - it.cost, run: () => O.buy(slot, { n }) }); });
        const b = top(can); if (!b || !b.run()) break;
      }
    }
    bset(slot, barrange(slot, style).rw);
  }
  function boostRandom(slot, p, r) {
    O.open(slot); V('cellarAuto')(slot);
    for (let k = 0; k < 40 && Run.offers[slot].length; k++) { const L = Run.offers[slot][0].list || [0]; if (!O.pick(slot, { n: 0, c: Math.floor(Math.random() * L.length) })) O.pick(slot, { n: 0, c: -1 }); }
    { const c = cellOld || Math.random() < 0.5 ? null : any(V('cellUps')(slot)); if (F.myObj(slot, 'cell')) { O.cell(slot, c ? { u: c.u } : null); go.cell[c ? 1 : 0]++; } }
    if (F.myObj(slot, 'rest')) { if (p.hp < p.maxhp * 0.5 || Math.random() < 0.5 || !O.rest(slot, { v: 'boost' })) O.rest(slot, { v: 'heal' }); }
    if (r.kind === 'shop') { const S = Run.shops[r.id]; for (let k = 0; k < 8; k++) { const L = [...S.wares.map((it, w) => [it, { w }]), ...S.cards[slot].map((it, n) => [it, { n }]), ...S.goods[slot].map((it, g) => [it, { g }])].filter(([it]) => it && F.canBuy(slot, it)); if (!L.length) break; const [, op] = any(L); O.buy(slot, op); } }
    // 備用區的牌隨便放：強化插到左右鍵排隨便一個位置，招式三分之一跟左鍵排的換、三分之一插進左鍵排；同名同級隨便合
    const rw = () => Run.rows[slot];
    for (const c of rw().bag.slice()) {
      if (isB(c)) { const z = Math.random() < 0.75 ? 'left' : 'right'; O.place(slot, { u: c.u, z, i: Math.floor(Math.random() * (rw()[z].length + 1)) }); }
      else { const k = Math.random(), m = any(rw().left.filter(x => !isB(x))); if (k < 1 / 3 && m) O.swap(slot, { u: c.u, v: m.u }); else if (k < 2 / 3) O.place(slot, { u: c.u, z: 'left', i: Math.floor(Math.random() * (rw().left.length + 1)) }); }
    }
    for (const a of [...rw().left, ...rw().right].filter(isB)) { const b = [...rw().left, ...rw().right, ...rw().bag].find(x => x !== a && isB(x) && x.id === a.id && x.lv === a.lv && a.lv < 3); if (b && Math.random() < 0.5) O.merge(slot, { u: b.u, v: a.u }); }
  }
  const play = { good: (s, p, r) => boostGood(s, p, r, 'good'), rmb: (s, p, r) => boostGood(s, p, r, 'rmb'), random: boostRandom }[mode];
  if (!play) throw new Error(`--build 只有 good、random、rmb（給的是 ${mode}）`);
  const go = slot => { const p = G.playerBySlot(slot), r = p && G.roomOf(p); if (!r || !G.roomCalm(r)) return; play(slot, p, r); Run.changed(); };
  go.cell = [0, 0]; go.arrange = barrange; go.climb = climb; go.hitsOf = hitsOf; go.base = base; go.score = bscore; return go;
}
module.exports = { makeBuild };
