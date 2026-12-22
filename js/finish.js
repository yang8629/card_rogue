// DECKSTRIKE · finish.js：同色連成一串，打完放收尾（規則：docs/開發規劃.md「同色連成一串」；數字：CFG.FINISH）。開關 CFG.FINISH.on，關著時這個檔什麼都不改
//   左鍵排裡連著 min 張以上同色的招式＝一串，最後一張打完自動出收尾：紅砸（前面一隻）、藍衝（一路砍過去、無敵）、黃掃（身邊一圈）
//   開著時：強化插在招式上＝左鍵排裡緊跟在那張招式後面的強化（每張最多 CFG.BOOST.eat 張），牌左右的顏色 e 不看
'use strict';

// 顏色表：加一種顏色＝這裡多一行（規則、畫面、統計都照這張表跑）
//   cn 顏色名、name 收尾名、col 框和線、body 牌身；form 收尾的形狀（rush＝自己衝過去，其他打在這串最後一下打中的地方）、act 畫哪種動作（finish_ui.js FIN_DRAW）、icon 9×9 圖示；pct 收尾是這串傷害的幾成（min 張、多 1 張、再多）；ids 哪些招式
const FIN_COLS = {
  R: { cn: '紅', name: '砸', col: '#E5484D', body: '#542B27', act: 'smash', pct: [0.35, 0.55, 0.75], form: F => ({ shape: 'ring', arc: RING, range: F.redR, one: 1 }),
    icon: ['.WWWWWWW.', '.WWWWWWW.', '...WWW...', '....W....', '....W....', 'W...W...W', '.W..W..W.', '..WWWWW..', 'WWWWWWWWW'],
    ids: 'zap stepcut upper double arcslash primer toxmine signal wrath crush wall shieldup rift aimshot bowcharge quickdraw pinshot icebreak nockcard bigwrench smite bind clamp heavy bigcharge spade smash dirt dspade' },
  B: { cn: '藍', name: '衝', col: '#4FA3FF', body: '#333F4E', act: 'rush', pct: [0.25, 0.4, 0.55], form: F => ({ shape: 'line', range: F.dash, dist: F.dash, width: F.dashW, rush: 1 }),
    icon: ['WW...WW..', '.WW...WW.', '..WW...WW', '...WW...W', '..WW...WW', '.WW...WW.', 'WW...WW..'],
    ids: 'pounce chasecut parry swat loadcut knife chaseknife pullvial charge chasebash shove loadbash backshot chaseshot loadshot frostring ward callwr loadstaff gchase gload trench cspade lspade allin' },
  Y: { cn: '黃', name: '掃', col: '#FFC93D', body: '#5A4723', act: 'spin', pct: [0.25, 0.4, 0.55], form: F => ({ shape: 'ring', arc: RING, range: F.spinR }),
    icon: ['..WWWWW..', '.WW...WW.', 'WW.....W.', 'W.......W', 'W.......W', 'WW.....WW', '.WW...WW.', '..WWW.WWW', '.....WWW.'],
    ids: 'storm whirl toss flurry relay bigvial fog plague maul spinshield call scatter twinshot volley icebloom frost icicle relayshot scan judge sanct tricut quake stomp swing pitdig pitline thrust' },
};
const CARD_COL = {};   // 招式 → 顏色；基本牌沒有
for (const c in FIN_COLS) for (const id of FIN_COLS[c].ids.split(' ')) CARD_COL[id] = c;
const finOn = () => !!CFG.FINISH.on;
const finPct = (n, c) => { const P = FIN_COLS[c].pct; return n < CFG.FINISH.min ? 0 : P[Math.min(n - CFG.FINISH.min, P.length - 1)]; };

// 招式照順序排好 → 串：[{ c 顏色, us: [招式編號…] }]，只列夠長的。排尾不接回排頭
const finRuns = moves => finChains(moves).filter(x => x.us.length >= CFG.FINISH.min);
function finChains(moves) {   // 只有 1 張的也算
  const out = []; let r = null;
  for (const m of moves) {
    const c = CARD_COL[m.id] || null;
    if (r && c === r.c) r.us.push(m.u); else { r = c ? { c, us: [m.u] } : null; if (r) out.push(r); }
  }
  return out;
}
// 這張招式在哪一串的第幾張（i 從 0 算）；不在串裡回傳 null
function finSpot(slot, u) {
  if (!finOn()) return null;
  for (const r of finRuns(deckOf(slot))) { const i = r.us.indexOf(u); if (i >= 0) return { run: r, i, n: r.us.length, last: i === r.us.length - 1 }; }
  return null;
}
const longestRun = slot => finRuns(deckOf(slot)).reduce((a, b) => (b.us.length > (a ? a.us.length : 0) ? b : a), null);

// ---------- 收尾的招式資料 ----------
//   代號 f<這串最後一張的編號>@<第幾次打這串>（後面照舊接 .p、.q）；傷害＝房主記的「這串每一下打中最痛那隻」加總（p.finS）× 比例
const FIN_KEY = /^f(\d+)@(\d+)(?:\.p(\d+))?(\.q)?$/;
const FIN_STATUS = ['vuln', 'weak', 'poison', 'chill', 'shock'];
const finShape = c => Object.assign(FIN_COLS[c].form(CFG.FINISH), CFG.FINISH.time[c]);
// 這串最後一張 u 的收尾；sum＝加總的傷害
function finDef(slot, ch, u, sum) {
  const s = finSpot(slot, u); if (!s || !s.last) return null;
  if (!finPct(s.n, s.run.c)) return null;   // 比例 0＝不出收尾（量「沒有收尾」用）
  const last = cardDef(findCard(slot, u), ch), d = Object.assign(finShape(s.run.c), { fin: s.run.c, dmg: Math.round((sum || 0) * finPct(s.n, s.run.c)), heavy: 1, noStr: 1, tr: [], fx: [], parts: [] });
  for (const f of FIN_STATUS) if (last[f]) d[f] = last[f];
  return boostDef(d, boostsOf(slot, u));
}
function finMoveDef(p, key) {
  const m = FIN_KEY.exec(key); if (!m || !finOn()) return null;
  const S = p.finS && p.finS[m[2]], d = finDef(p.slot, cardOwner(p), +m[1], S && S.sum); if (!d) return null;
  const x = m[3] != null ? d.parts[+m[3]] : d;
  return !m[4] ? x || null : x && x.bst && x.bst.quake ? quakeDef(x) : null;
}

// ---------- 出招（自己電腦） ----------
//   p.strk：正在打的那一串 { id 第幾次, u0 哪一串, next 下一張該是第幾張 }
//   p.finQ：打完了、等著出的收尾 [{ u, id, rm, t 還要等幾秒（最後一張打出去才有）, x, y, e 打中的怪 }]；等瓶子落地的時候照樣能出下一招，所以可能同時有兩個
//   衝刺、右鍵不會斷；停手（resetPile）、倒地、沒照順序就作廢
function finCard(p, u) {   // 翻到這張：回傳這張算在第幾次的串裡（0＝不算）
  const s = finSpot(p.slot, u); if (!s) { p.strk = null; return 0; }
  const u0 = s.run.us[0];
  if (s.i === 0 && !(p.strk && p.strk.u0 === u0 && p.strk.next === 1 && p.strk.twin)) { p.finN = (p.finN || 0) + 1; p.strk = { id: p.finN, u0, next: 1, twin: hasRelic(p.slot, 'twin') }; }   // 雙起手（遺物）：第一張出兩次，第二次不重算
  else if (p.strk && p.strk.u0 === u0 && s.i === p.strk.next) p.strk.next++;
  else if (s.i > 0) { finDrop(p, '順序亂了'); return 0; }
  else p.strk.twin = false;
  const id = p.strk.id;
  if (s.last) { (p.finQ = p.finQ || []).push({ u, id, rm: p.room, t: null }); p.strk = null; }
  return id;
}
const finSkip = p => { const x = p.pile[0], s = x && finSpot(p.slot, x.u); if (s && p.strk && p.strk.next === s.i) p.strk.next++; };   // 閃身（遺物）跳過一張不算斷
function finDrop(p, why) { if (p.strk && why) emitLocal({ k: 'finbreak', s: p.slot, u: p.strk.u0, n: p.strk.next, why }); p.strk = null; }
// 最後一張打出去的那一刻：記住打中哪裡（打中的怪會動，記是哪一隻）、多久後才真的打中（瓶子要落地、多段的要打完）
function finMark(p, act, def, a, ids) {
  const x = KEY_RE.exec(act.key), D = act.f && x && (p.finQ || []).find(q => q.id === act.f && q.t == null && q.u === +x[1]); if (!D) return;
  const SH = SHAPE_SIM[def.shape], lob = SH.thrown, at = id => W.viewPos(enemyById(id)), near = ids.filter(enemyById).sort((m, n) => dist(at(m), p) - dist(at(n), p))[0];
  D.t = (lob ? def.fly + (def.fuse || 0) + 1 / 30 : 0) + Math.max(0, ...def.parts.map(q => q.at || 0));
  const L = def.arc ? CFG.FINISH.front : lenOf(p, def, a);   // 沒打中：近戰打在身前，直線打在盡頭
  Object.assign(D, near != null ? { e: near, x: at(near).x, y: at(near).y } : lob ? SH.land(p, def, a, p)[0] : { x: p.x + Math.cos(a) * L, y: p.y + Math.sin(a) * L });
}
// 每一步：該出的收尾（沒有回傳 undefined）。最後一張還沒打出去就被衝刺、右鍵取消：不用等，打在身前
function finReady(p, dt) {
  for (const D of p.finQ || []) {
    if (D.t != null) D.t -= dt;
    else if (!p.act || (p.act.kind === 'card' && p.act.f !== D.id)) Object.assign(D, { t: 0, x: p.x + Math.cos(p.aim) * CFG.FINISH.front, y: p.y + Math.sin(p.aim) * CFG.FINISH.front });
  }
  return (p.finQ || []).find(D => D.t != null && D.t <= 0);
}
// 收尾打在哪：打中的那隻現在的位置；死了改打離那裡最近的一隻（near 內），沒有就打原地
function finAim(p, D) {
  if (D.e == null) return D;
  const e = enemyById(D.e); if (e && !e.dead && e.hp > 0) return W.viewPos(e);
  const L = foesOf(p).filter(f => !f.dead && f.hp > 0).map(f => W.viewPos(f)).map(v => ({ x: v.x, y: v.y, d: dist(v, D) })).filter(v => v.d <= CFG.FINISH.near);
  return L.length ? L.reduce((a, b) => (b.d < a.d ? b : a)) : D;
}
// 能出下一招了：放收尾。冷卻（欠著的出完等、一輪打完的停頓）從收尾之後才算
function finStart(p, D) {
  p.finQ = p.finQ.filter(q => q !== D);
  const key = `f${D.u}@${D.id}`, def = D.rm === p.room && moveDef(p, key); if (!def) return false;
  p.idle = 0;
  if (!def.rush) {
    const v = finAim(p, D);
    strikeBeat(p, key, { x: v.x, y: v.y, r: p.r, room: p.room, slot: p.slot }); if (p.act) p.act.due = D; return true;
  }
  const a = p.aim;
  rushAct(p, 'finrush', def, a, def.dist, def.dur, { origin: { x: p.x, y: p.y, r: p.r, room: p.room, slot: p.slot } }, key);
  report(p, { k: 'play', key }); runBoost(def, 'play', { p, def, key, a });
  emitLocal({ k: 'act', s: p.slot, key, a: +a.toFixed(2), x: Math.round(p.x), y: Math.round(p.y) });
  return true;
}
// 衝完：一路上碰到的都打中（撞牆就到牆前）
function finRushEnd(p, act) {
  const o = act.origin, ids = segmentHits(foesOf(p), o.x, o.y, p.x, p.y, act.def.width), def = act.def;
  if (ids.length) { reportHit(p, act.key, ids, act.a, 0, def.bk ? { nk: 1 } : null); if (W.onLocalHit) W.onLocalHit(p, ids, { a: act.a, def }, false); }
  fireRest(p, act.key, def, act.a, ids, 0, o);
}

// ---------- 房主：記每一串打了多少 ----------
//   一下＝打中最痛那隻的傷害；上的毒＝上了幾層 × 右鍵引爆每層的傷害。裂地晚炸的不算
const finPoison = p => { const D = moveDef(p, 'rmb'); return D && D.kind === 'detonate' ? D.per : 0; };   // 一層毒算多少＝右鍵引爆每層的傷害
const finHp = () => (finOn() ? CFG.FINISH.hp : 1);   // 怪和王的血倍率（只有開著時）
function finHurt(p, e, hit) { const n = e.poison || 0, v = hit(); return { v, all: v + Math.max(0, (e.poison || 0) - n) * finPoison(p) }; }
function finGain(p, id, v) {
  if (!id || !finOn()) return;
  const S = p.finS = p.finS || {}; (S[id] = S[id] || { sum: 0 }).sum += v;
  for (const k of Object.keys(S)) if (+k < id - 3) delete S[k];   // 只留最近幾次（收尾的再一次會晚一點到）
}
function finStat(slot, c, v) { const st = W.stats[slot]; if (st) { const F = st.fin = st.fin || { n: 0 }; if (v) F[c] = (F[c] || 0) + v; else F.n++; } }

// ---------- 強化插在招式上、排牌 ----------
// 一排切成一組一組：[{ m 招式, b: [插在上面的強化] }]；最前面沒有招式的強化放 m: null
function finGroups(L) { const G = []; for (const c of L) { if (!isBoost(c)) G.push({ m: c, b: [] }); else { if (!G.length) G.push({ m: null, b: [] }); G[G.length - 1].b.push(c); } } return G; }
const finFlat = G => G.flatMap(g => (g.m ? [g.m] : []).concat(g.b));
function finEat(rw, ups) {
  const B = CFG.BOOST, eat = {}, via = {}, to = {}, why = {};
  for (const [u, L, max] of [...finGroups(rw.left).map(g => [g.m && g.m.u, g.b, B.eat]), ['rmb', rw.right, Math.min(B.eatRmb, B.eat + ups)]]) {
    if (u == null) { for (const c of L) why[c.u] = 'loose'; continue; }
    eat[u] = L.slice(0, max).map(c => c.u); via[u] = {};
    L.forEach((c, i) => { if (i < max) to[c.u] = [u]; else why[c.u] = 'full'; });
  }
  return { eat, via, to, why };
}
//   place：強化 { u, on 插在哪張招式 } 或 { u, z, i }（左鍵排插在第 i 張前面那張招式上）；招式帶著插在上面的強化一起走，拿回備用區時強化也回去
//   swap：兩張都在左鍵排＝連強化一起換；跟備用區換＝強化留在原位給新的那張；merge 不看顏色
const FIN_OPS = {
  place(N, a, op) {
    const z = op.on != null ? 'left' : op.z; if (!ROWS.includes(z)) return false;
    if (isBoost(a.c)) {
      let on = N.left.findIndex(c => c.u === op.on) + 1; while (on && N.left[on] && isBoost(N.left[on])) on++;   // 排在已經插著的後面
      const at = op.on != null ? on : Number.isInteger(op.i) ? clamp(op.i, 0, N[z].length) : N[z].length;
      if (z === 'left' && (!at || (op.on != null && !N.left.some(c => c.u === op.on && !isBoost(c))) || !N.left.slice(0, at).some(c => !isBoost(c)))) return false;
      N[a.z].splice(a.i, 1); N[z].splice(a.z === z && at > a.i ? at - 1 : at, 0, a.c); return true;
    }
    if (z === 'right') return false;
    const G = finGroups(N.left), k = a.z === 'left' ? G.findIndex(g => g.m === a.c) : -1, g = k >= 0 ? G[k] : { m: a.c, b: [] };
    let at = G.length; if (Number.isInteger(op.i)) { let n = 0; at = 0; while (at < G.length && n < op.i) { n += 1 + G[at].b.length; at++; } }
    if (k >= 0) { G.splice(k, 1); if (at > k) at--; } else N.bag.splice(a.i, 1);
    if (z === 'bag') N.bag.push(g.m, ...g.b); else G.splice(at, 0, g);
    N.left = finFlat(G); return G.length ? true : 'last';
  },
  swap(N, a, op) {
    const b = seatOf(N, op.v); if (!b || a.c === b.c || isBoost(a.c) || isBoost(b.c)) return false;
    if (a.z === 'left' && b.z === 'left') { const G = finGroups(N.left), i = G.findIndex(g => g.m === a.c), j = G.findIndex(g => g.m === b.c); [G[i], G[j]] = [G[j], G[i]]; N.left = finFlat(G); } else { N[a.z][a.i] = b.c; N[b.z][b.i] = a.c; }
    return true;
  },
  merge(N, a, op) {
    const b = seatOf(N, op.v); if (!b || a.c === b.c || !isBoost(a.c) || !isBoost(b.c) || a.c.id !== b.c.id || a.c.lv !== b.c.lv || b.c.lv >= BOOST_LV) return false;
    N[a.z].splice(a.i, 1); b.c.lv++; return true;
  },
};
const finFull = rw => finGroups(rw.left).some(g => g.b.length > CFG.BOOST.eat);
