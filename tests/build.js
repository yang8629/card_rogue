// 電腦在平靜的房間怎麼選（smoke.js --build=good|random|rmb；不寫就用遊戲裡的 runAuto）
//   招式牌＋強化牌名單裡的角色另外一套（下面 boost）：good＝左鍵排的每秒傷害最高（重攻擊流）、rmb＝強化先給右鍵（右鍵流）、random＝隨便放
//   good：每個選擇都試算「選了、再排好順序和翻面之後」整副牌打一輪的每秒傷害（遊戲的 deckLap），挑最高的；都變差就不拿
//   random：每個選擇隨便挑一個，不排順序、不翻面
//   兩種都是：右鍵升級有就拿（good）、血少於一半休息選回血
'use strict';
const GEM_W = 0.08;   // deckLap 沒算寶石：亮一顆當 +8%（docs/平衡.md「每顆約等於角色強 8%」）；遺物也沒算，買的時候當一顆寶石
const GEM_ORDER = ['str', 'rmbcd', 'regen', 'hp', 'def', 'armor', 'speed', 'dash', 'guard', 'charge', 'revive'];
const COLS = ['R', 'B', 'Y'];

function makeBuild(G, mode) {
  const { Run, RUN_OPS: O } = G, F = {};
  for (const k of ['deckLap', 'litHoles', 'litGemsOf', 'cardEnds', 'gemsOf', 'hasSocket', 'bagOf', 'cardChoices', 'canUpg', 'upgCard', 'canBuy', 'myObj', 'deckOk', 'roomOfSlot', 'randomGem', 'fuseRecipe']) F[k] = G.vm(k);
  const any = L => L[Math.floor(Math.random() * L.length)], copy = D => JSON.parse(JSON.stringify(D));
  const upOf = list => list.findIndex(c => c && (c.t === 'up' || (!c.t && c.up)));

  // 站遠的角色（祕術師）不要近身的牌：deckLap 只看每秒傷害，會挑到要貼近怪才打得到的
  const FAR_MIN = { alch: 150 };
  const reachOf = d => (d.shape === 'circle' ? d.reach || 0 : 0) + (d.range || 0);
  const short = (slot, c) => { const m = FAR_MIN[Run.chars[slot]]; return !!m && [c, ...(c.fu || [])].some(f => !G.CARDS[f.id].copy && reachOf(G.cardDef(f)) < m); };

  // ---------- 試算 ----------
  const bare = D => D.map(c => { const x = Object.assign({}, c); delete x.g; return x; });   // 嵌著的先拿下來：排好再照亮的位置嵌回去
  const locked = D => F.litGemsOf(D).filter(x => x.side === -1).length;
  const loose = slot => F.bagOf(slot).length + Run.decks[slot].reduce((n, c) => n + F.gemsOf(c).filter(Boolean).length, 0);
  // 同一副牌會試到很多次：照牌的內容記下來（遺物、右鍵升級會變，拿到新的就重記）
  const memo = new Map(), keyOf = c => [c.id, c.tr, c.e, c.fl ? 1 : 0, c.pw || 0, c.rc || '', JSON.stringify(c.fu || 0)].join('~');
  let memoOf = '';
  function lap(slot, D) {
    const own = slot + '|' + Run.relics[slot] + '|' + Run.ups[slot]; if (own !== memoOf || memo.size > 50000) { memo.clear(); memoOf = own; }
    const key = D.map(keyOf).join('/'); let v = memo.get(key);
    if (v == null) memo.set(key, v = F.deckLap(slot).dps);
    return v;
  }
  // D 這副牌（照這個順序）多強；n：手上幾顆可以嵌的寶石
  function score(slot, D, n) {
    const real = Run.decks[slot]; Run.decks[slot] = D;
    try { return lap(slot, D) * (1 + GEM_W * (Math.min(n, F.litHoles(D).length) + locked(D))); } finally { Run.decks[slot] = real; }
  }
  // 排順序、翻面：一張抽出來（翻或不翻）插到別的位置，變強就留，直到沒有更好的；tries：另外從幾種亂排開始再試
  function arrange(slot, D0, n, tries = 0) {
    const climb = D => {
      let v = score(slot, D, n);
      for (let pass = 0, better = true; better && pass < 8; pass++) {
        better = false;
        for (let i = 0; i < D.length; i++) for (let j = 0; j < D.length; j++) for (const flip of [0, 1]) {
          if (i === j && !flip) continue;
          const c = D[i], e = F.cardEnds(c); if (flip && e[0] === e[1]) continue;
          const T = D.slice(); T.splice(i, 1); T.splice(j, 0, flip ? Object.assign({}, c, { fl: c.fl ? 0 : 1 }) : c);
          const s = score(slot, T, n); if (s > v + 1e-9) { v = s; D = T; better = true; }
        }
      }
      return { v, D };
    };
    let best = climb(bare(D0));
    for (let k = 0; k < tries; k++) { const r = climb(best.D.map(c => [Math.random(), c]).sort((a, b) => a[0] - b[0]).map(x => x[1])); if (r.v > best.v + 1e-9) best = r; }
    return best;
  }
  const val = (slot, D, n = loose(slot)) => arrange(slot, D, n).v;
  // 真的排好、把寶石嵌到會亮的孔
  function settle(slot, tries = 3) {
    strip(slot);
    const r = arrange(slot, Run.decks[slot], loose(slot), tries);
    if (r.v > score(slot, bare(Run.decks[slot]), loose(slot)) + 1e-9) {
      for (const c of r.D) { const own = Run.decks[slot].find(x => x.u === c.u); if ((own.fl || 0) !== (c.fl || 0)) O.flip(slot, { u: c.u }); }
      O.order(slot, { u: r.D.map(c => c.u) });
    }
    for (const h of F.litHoles(Run.decks[slot])) if (!socket(slot, h.u, h.side)) break;
    return r.v;
  }
  function strip(slot) { for (const c of Run.decks[slot]) for (const s of [0, 1]) if (F.gemsOf(c)[s]) O.gem(slot, { from: { u: c.u, s }, to: 'bag' }); }
  function socket(slot, u, s) {
    const B = F.bagOf(slot); if (!B.length) return false;
    const b = B.map((id, i) => [GEM_ORDER.indexOf(id), i]).sort((x, y) => x[0] - y[0])[0][1];
    return O.gem(slot, { from: { b }, to: { u, s } });
  }
  const top = L => L.reduce((a, b) => (b && (!a || b.v > a.v) ? b : a), null);
  // 候選很多（融合、染色）：先不排順序粗算一次，前幾名才真的排好再比
  const FINAL = 8;
  const best = (slot, L) => top(L.map(x => [score(slot, x.D, x.n) * x.k, x]).sort((a, b) => b[0] - a[0]).slice(0, FINAL).map(([, x]) => { x.v = val(slot, x.D, x.n) * x.k; delete x.D; return x; }));
  const tryUpg = slot => top(Run.decks[slot].filter(c => F.canUpg(c) && !short(slot, c)).map(c => { const D = copy(Run.decks[slot]); F.upgCard(D.find(x => x.u === c.u)); return { u: c.u, v: val(slot, D) }; }));
  const tryCards = (slot, list) => top(list.map((c, i) => (short(slot, c) ? null : { c: i, v: val(slot, Run.decks[slot].concat(c)) })).filter(Boolean));
  const tryDye = (slot, n) => best(slot, Run.decks[slot].flatMap(c => [0, 1].flatMap(s => COLS.filter(col => F.cardEnds(c)[s] !== col).map(col => {
    const D = bare(copy(Run.decks[slot])), x = D.find(y => y.u === c.u), e = F.cardEnds(x).slice(); e[s] = col; x.e = x.fl ? [e[1], e[0]] : e; return { u: c.u, s, col, D, n, k: 1 }; }))));
  // 近身的牌有機會就刪（v 無限大：一定先選）
  const tryRemove = slot => (F.deckOk(slot) ? top(Run.decks[slot].map(c => ({ u: c.u, v: short(slot, c) ? 1e9 : val(slot, Run.decks[slot].filter(x => x !== c)) }))) : null);
  // 融合：每一對、每種接法都試；接縫兩頭有孔就先嵌上（鎖進去永遠亮）
  function tryFuse(slot) {
    const D = bare(Run.decks[slot]), n = loose(slot), out = [];
    for (const a of D) for (const b of D) for (const col of a === b ? [] : F.fuseRecipe(a, [b]) ? [null] : COLS) {
      if (short(slot, a) || short(slot, b) || !G.canFuse(a, [b], col)) continue;
      const res = G.fuseResult(a, [b], col), k = res.rc ? 0 : Math.min(n, +F.hasSocket(a, 1) + +F.hasSocket(b, 0));
      const x = Object.assign({}, a, res.rc ? { tr: res.tr, rc: res.rc } : { tr: res.tr, rc: res.rc, fu: res.fu, e: res.e, fl: 0 });
      out.push({ u: [a.u, b.u], col, rc: res.rc, D: D.filter(c => c !== b).map(c => (c === a ? x : c)), n: n - k, k: 1 + GEM_W * k });
    }
    return best(slot, out);
  }
  function seam(slot, f) { strip(slot); if (f.rc) return; [[f.u[0], 1], [f.u[1], 0]].forEach(([u, s]) => { if (F.hasSocket(Run.decks[slot].find(c => c.u === u), s)) socket(slot, u, s); }); }

  // ---------- 有湊 build 的 ----------
  function good(slot, p, r) {
    const now = () => val(slot, Run.decks[slot]);
    O.open(slot);
    for (let k = 0; k < 40 && Run.offers[slot].length; k++) {
      const o = Run.offers[slot][0], L = o.list || [], up = upOf(L);
      let op = { c: -1 };
      if (o.k === 'gems') op = { c: 0 };
      else if (up >= 0) op = { c: up };
      else if (o.k === 'upg') { const u = tryUpg(slot); if (u) op = { c: 0, u: u.u }; }
      else if (o.k === 'lvl') {   // 還不知道會抽到什麼牌：抽兩次來估
        const v0 = now(), u = tryUpg(slot), V = { upg: u ? u.v : 0, gem: val(slot, Run.decks[slot], loose(slot) + 1) };
        if (L.some(c => c.t === 'card')) V.card = [0, 1].reduce((s) => s + Math.max(v0, (tryCards(slot, F.cardChoices(slot, G.CFG.RUN.offer)) || { v: 0 }).v) / 2, 0);
        op = { c: L.indexOf(L.reduce((a, b) => (V[b.t] > V[a.t] ? b : a))) }; if (L[op.c].t === 'upg') op.u = u && u.u;
      } else if (o.k === 'card') { const b = tryCards(slot, L); if (b && b.v > now()) op = { c: b.c }; }
      else if (o.k === 'gem') op = { c: L.indexOf(L.slice().sort((a, b) => GEM_ORDER.indexOf(a) - GEM_ORDER.indexOf(b))[0]) };
      else op = { c: Math.floor(Math.random() * L.length) };   // 遺物：試算不出來，隨便挑（跟 runAuto 一樣）
      if (!O.pick(slot, Object.assign({ n: 0 }, op))) O.pick(slot, { n: 0, c: -1 });
    }
    while (F.myObj(slot, 'fusion')) { const f = tryFuse(slot); if (!f || f.v <= now()) break; seam(slot, f); if (!O.fuse(slot, f)) break; }
    if (F.myObj(slot, 'rest')) {
      const f = tryFuse(slot), d = tryRemove(slot), v0 = now();
      if (p.hp < p.maxhp * 0.5 || Math.max(f ? f.v : 0, d ? d.v : 0) <= v0) O.rest(slot, { v: 'heal' });
      else if (f && (!d || f.v >= d.v)) { seam(slot, f); O.rest(slot, Object.assign({ v: 'fuse' }, f, { v: 'fuse' })); }
      else O.rest(slot, { v: 'remove', u: d.u });
    }
    if (r.kind === 'shop') {
      const S = Run.shops[r.id], P = G.CFG.RUN.price;
      S.wares.forEach((it, w) => { if (it && it.k === 'potion' && p.hp < p.maxhp * 0.7 && F.canBuy(slot, it)) O.buy(slot, { w }); });
      for (let k = 0; k < 12; k++) {   // 每次買「每塊錢變強最多」的
        const v0 = now(), can = [], put = (v, cost, run) => { if (v > v0 * 1.005) can.push({ v: (v - v0) / cost, run }); };
        const more = val(slot, Run.decks[slot], loose(slot) + 1);
        S.wares.forEach((it, w) => { if (it && F.canBuy(slot, it) && it.by !== slot) { if (it.k === 'relic') put(v0 * (1 + GEM_W), it.cost, () => O.buy(slot, { w })); if (it.k === 'gem') put(more, it.cost, () => O.buy(slot, { w })); } });
        S.cards[slot].forEach((it, i) => { if (F.canBuy(slot, it) && !short(slot, it.c)) put(val(slot, Run.decks[slot].concat(it.c)), it.cost, () => O.buy(slot, { n: i })); });
        S.goods[slot].forEach((it, g) => { if (!F.canBuy(slot, it)) return;
          if (it.k === 'gem') put(more, it.cost, () => O.buy(slot, { g }));
          const x = it.k === 'upg' ? tryUpg(slot) : it.k === 'dye' ? tryDye(slot, loose(slot)) : null; if (x) put(x.v, it.cost, () => O.buy(slot, Object.assign({ g }, x))); });
        if (Run.gold[slot] >= P.remove) { const d = tryRemove(slot); if (d) put(d.v, P.remove, () => O.remove(slot, { u: d.u })); }
        const b = top(can); if (!b || !b.run()) break;
      }
    }
    // 多的寶石（沒有會亮的孔）：染一頭能變強就敲碎；商店就賣掉
    settle(slot);
    for (let k = 0; k < 3 && F.bagOf(slot).length; k++) { const v0 = now(), d = tryDye(slot, loose(slot) - 1); if (!d || d.v <= v0 * 1.005 || !O.smash(slot, Object.assign({ b: F.bagOf(slot).length - 1 }, d))) break; settle(slot); }
    if (r.kind === 'shop') while (F.bagOf(slot).length > 1 && O.sell(slot, { b: 0 }));
  }

  // ---------- 隨便玩的 ----------
  function random(slot, p, r) {
    const card = L => { const c = any(L || Run.decks[slot]); return c && c.u; };
    const dye = () => ({ u: card(), s: any([0, 1]), col: any(COLS) });
    const fuse = () => { const D = Run.decks[slot], L = D.flatMap(a => D.filter(b => b !== a).flatMap(b => (F.fuseRecipe(a, [b]) ? [null] : COLS).filter(col => G.canFuse(a, [b], col)).map(col => ({ u: [a.u, b.u], col })))); return any(L); };
    O.open(slot);
    for (let k = 0; k < 40 && Run.offers[slot].length; k++) {
      const o = Run.offers[slot][0], L = o.list || [0], u = card(Run.decks[slot].filter(F.canUpg));
      if (!O.pick(slot, { n: 0, c: o.k === 'gems' ? 0 : Math.floor(Math.random() * L.length), u })) O.pick(slot, { n: 0, c: -1 });
    }
    while (F.myObj(slot, 'fusion')) { const f = fuse(); if (!f || !O.fuse(slot, f)) break; }
    if (F.myObj(slot, 'rest')) {
      const v = p.hp < p.maxhp * 0.5 ? 'heal' : any(['heal', 'remove', 'fuse']), f = v === 'fuse' ? fuse() : null;
      if (!O.rest(slot, Object.assign({}, f, v === 'remove' ? { u: card() } : null, { v }))) O.rest(slot, { v: 'heal' });
    }
    if (r.kind === 'shop') {
      const S = Run.shops[r.id];
      for (let k = 0; k < 12; k++) {
        const L = [...S.wares.map((it, w) => [it, { w }]), ...S.cards[slot].map((it, n) => [it, { n }]), ...S.goods[slot].map((it, g) => [it, { g }])].filter(([it]) => F.canBuy(slot, it));
        if (!L.length) break;
        const [it, op] = any(L); if (!O.buy(slot, Object.assign(op, it.k === 'upg' ? { u: card(Run.decks[slot].filter(F.canUpg)) } : it.k === 'dye' ? dye() : null)) && it.k !== 'dye') break;
      }
    }
    for (let k = 0; k < 20 && F.bagOf(slot).length; k++) {
      const H = Run.decks[slot].flatMap(c => [0, 1].filter(s => F.hasSocket(c, s) && !F.gemsOf(c)[s]).map(s => ({ u: c.u, s })));
      if (!H.length || !O.gem(slot, { from: { b: 0 }, to: any(H) })) break;
    }
  }
  // ---------- 招式牌＋強化牌（名單裡的角色） ----------
  //   分數＝左鍵排打一輪的每秒（deckLap，強化照 CFG.BOOST.est 估）＋右鍵每秒（下面 RE 估）× 權重（右鍵流 8 倍）
  const V = k => G.vm(k), BRE = { again: 0.6, big: 1, quake: 1, pull: 1 / 150, fly: 2, vuln: 0.05, guard: 0.02 };
  const isB = c => c.k === 'b', ROWZ = ['left', 'right', 'bag'];
  // 右鍵每秒估值：鏟起照落地（BRE 倍率），其他右鍵＝本身的傷害＋結束那裡炸的（CFG.BOOST.burst）
  function rmbEst(slot) {
    const R = V('rmbDef')(G.playerBySlot(slot)), B = R.bst || {}, K = G.CFG.BOOST, bd = (K.burst.dmg[R.kind] || 0) * (K.rmbMul[Run.chars[slot]] || 1);
    if (!bd) { let k = 1; for (const f in BRE) k += (B[f] || 0) * BRE[f]; return (R.wallDmg || 0) * k / R.cd; }
    const own = R.dmg || R.quakeDmg || R.wallDmg || bd / 2;
    return (own * (1 + (B.big || 0) * 0.3) + bd * ((B.again || 0) * K.again + (B.quake || 0) + (B.fly || 0) * 0.5) * (1 + (B.big || 0) * 0.6)) / R.cd;
  }
  function bscore(slot, rows, style) {
    const real = Run.rows[slot]; Run.rows[slot] = rows; V('syncDeck')(slot);
    try { return F.deckLap(slot).dps + (style === 'rmb' ? 8 : 1) * rmbEst(slot); } finally { Run.rows[slot] = real; V('syncDeck')(slot); }
  }
  function bops(rw) {
    const ops = [], all = ROWZ.flatMap(z => rw[z]);
    for (const c of all) {
      if (isB(c)) {
        for (const z of ['left', 'right']) for (let i = 0; i <= rw[z].length; i++) ops.push(['place', { u: c.u, z, i }]);
        ops.push(['place', { u: c.u, z: 'bag', i: rw.bag.length }]);
        for (const o of all) if (o !== c && isB(o) && o.id === c.id && o.lv === c.lv && c.lv < 3) for (const e of [o.e, c.e, [c.e[0], o.e[1]], [o.e[0], c.e[1]]]) ops.push(['merge', { u: c.u, v: o.u, e: e.slice() }]);
      } else for (const o of all) if (o !== c && !isB(o)) ops.push(['swap', { u: c.u, v: o.u }]);
    }
    return ops;
  }
  // 排：每次試全部的放法，有變強就照做再重試（最多 12 次）
  function barrange(slot, style, rw = Run.rows[slot]) {
    const ups = G.vm('upsOf')(slot).length, after = V('rowsAfter');
    let v = bscore(slot, rw, style);
    for (let pass = 0; pass < 12; pass++) {
      let best = null;
      for (const [k, op] of bops(rw)) { const r = after(rw, k, op, ups); if (!r.rows) continue; const x = bscore(slot, r.rows, style); if (x > v + 1e-9 && (!best || x > best.v)) best = { v: x, rw: r.rows }; }
      if (!best) break;
      v = best.v; rw = best.rw;
    }
    return { v, rw };
  }
  const withBag = (rw, c) => Object.assign({}, rw, { bag: rw.bag.concat(c) });
  const bset = (slot, rw) => { Run.rows[slot] = rw; V('syncDeck')(slot); };
  function boostGood(slot, p, r, style) {
    O.open(slot);
    for (let k = 0; k < 40 && Run.offers[slot].length; k++) {
      const o = Run.offers[slot][0], L = o.list || [];
      let c = 0;
      if (o.k === 'boost' || o.k === 'card') { const vs = L.map(x => barrange(slot, style, withBag(Run.rows[slot], x)).v); c = vs.indexOf(Math.max(...vs)); }
      else if (o.k === 'relic') c = Math.floor(Math.random() * L.length);
      if (!O.pick(slot, { n: 0, c })) O.pick(slot, { n: 0, c: -1 });
    }
    O.cell(slot);
    const dyeBest = () => { let b = null; const rw = Run.rows[slot]; for (const z of ROWZ) for (const c of rw[z]) for (const s of [0, 1]) for (const col of COLS) { if (c.e[s] === col) continue;
      const N = Object.assign({}, rw); for (const y of ROWZ) N[y] = rw[y].map(x => (x === c ? Object.assign({}, x, { e: s ? [x.e[0], col] : [col, x.e[1]] }) : x));
      const v = bscore(slot, N, style); if (!b || v > b.v) b = { v, u: c.u, s, col }; } return b; };
    if (F.myObj(slot, 'rest')) { const d = p.hp >= p.maxhp * 0.5 && dyeBest(); if (d && d.v > bscore(slot, Run.rows[slot], style) * 1.01) O.rest(slot, { v: 'dye', u: d.u, s: d.s, col: d.col }); else O.rest(slot, { v: 'heal' }); }
    if (r.kind === 'shop') {
      const S = Run.shops[r.id];
      S.wares.forEach((it, w) => { if (it && it.k === 'potion' && p.hp < p.maxhp * 0.7 && F.canBuy(slot, it)) O.buy(slot, { w }); });
      for (let k = 0; k < 8; k++) {
        const v0 = barrange(slot, style).v, can = [], put = (v, cost, run) => { if (v > v0 * 1.005) can.push({ v: (v - v0) / cost, run }); };
        S.goods[slot].forEach((it, g) => { if (!it || !F.canBuy(slot, it)) return; if (it.k === 'boost') put(barrange(slot, style, withBag(Run.rows[slot], it.c)).v, it.cost, () => O.buy(slot, { g })); else if (it.k === 'dye') { const d = dyeBest(); if (d) put(d.v, it.cost, () => O.buy(slot, { g, u: d.u, s: d.s, col: d.col })); } });
        S.cards[slot].forEach((it, n) => { if (it && F.canBuy(slot, it)) put(barrange(slot, style, withBag(Run.rows[slot], it.c)).v, it.cost, () => O.buy(slot, { n })); });
        S.wares.forEach((it, w) => { if (it && it.k === 'relic' && F.canBuy(slot, it)) put(v0 * 1.06, it.cost, () => O.buy(slot, { w })); });
        const b = top(can); if (!b || !b.run()) break;
      }
    }
    bset(slot, barrange(slot, style).rw);
  }
  function boostRandom(slot, p, r) {
    O.open(slot);
    for (let k = 0; k < 40 && Run.offers[slot].length; k++) { const L = Run.offers[slot][0].list || [0]; if (!O.pick(slot, { n: 0, c: Math.floor(Math.random() * L.length) })) O.pick(slot, { n: 0, c: -1 }); }
    O.cell(slot);
    const dye = () => { const rw = Run.rows[slot], c = any([...rw.left, ...rw.right, ...rw.bag]); return c ? { u: c.u, s: any([0, 1]), col: any(COLS) } : null; };
    if (F.myObj(slot, 'rest')) { if (p.hp < p.maxhp * 0.5 || Math.random() < 0.5 || !O.rest(slot, Object.assign({ v: 'dye' }, dye()))) O.rest(slot, { v: 'heal' }); }
    if (r.kind === 'shop') { const S = Run.shops[r.id]; for (let k = 0; k < 8; k++) { const L = [...S.wares.map((it, w) => [it, { w }]), ...S.cards[slot].map((it, n) => [it, { n }]), ...S.goods[slot].map((it, g) => [it, { g }])].filter(([it]) => it && F.canBuy(slot, it)); if (!L.length) break; const [it, op] = any(L); O.buy(slot, Object.assign(op, it.k === 'dye' ? dye() : null)); } }
    // 備用區的牌隨便放：強化插到左右鍵排隨便一個位置，招式隨便跟左鍵排的換（一半機會）；同名同級隨便合
    const rw = () => Run.rows[slot];
    for (const c of rw().bag.slice()) {
      if (isB(c)) { const z = Math.random() < 0.75 ? 'left' : 'right'; O.place(slot, { u: c.u, z, i: Math.floor(Math.random() * (rw()[z].length + 1)) }); }
      else if (Math.random() < 0.5) { const m = any(rw().left.filter(x => !isB(x))); if (m) O.swap(slot, { u: c.u, v: m.u }); }
    }
    for (const a of [...rw().left, ...rw().right].filter(isB)) { const b = [...rw().left, ...rw().right, ...rw().bag].find(x => x !== a && isB(x) && x.id === a.id && x.lv === a.lv && a.lv < 3); if (b && Math.random() < 0.5) O.merge(slot, { u: b.u, v: a.u, e: a.e.slice() }); }
  }
  const boostPlay = { good: (s, p, r) => boostGood(s, p, r, 'good'), rmb: (s, p, r) => boostGood(s, p, r, 'rmb'), random: boostRandom }[mode];
  const play = { good, random, rmb: good }[mode];
  if (!play) throw new Error(`--build 只有 good、random、rmb（給的是 ${mode}）`);
  return slot => { const p = G.playerBySlot(slot), r = p && G.roomOf(p); if (!r || !G.roomCalm(r)) return; (G.vm('boostOn')(slot) ? boostPlay : play)(slot, p, r); Run.changed(); };
}
module.exports = { makeBuild };
