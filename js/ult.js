// DECKSTRIKE · ult.js：角色 5 級（META.at.ult）的專屬大招（規則；每個角色的數字在 chars.js 的 ult）
//   集：打架時每放出一個收尾集一格（房主算 p.ult，快照送給大家），集滿按 R 放；換房間、換層、倒地都留著，新的一局從 0 開始
//   痛不痛：照集的這段時間裡最痛的那個收尾 p.ultX（打最痛那隻）。易傷、爆擊、變強那時候已經算過，不再乘一次（mods.ult）
//   流程：自己電腦 startUlt（站住、無敵、不能衝刺出招）→ 回報 { k: 'ult', x, y 準星 } → 房主 ultApply 扣掉、照 ULT_GO 打（過幾秒的排進 W.jobs）
//   事件：ult 放了（x、y 人、tx、ty 準星、t 幾秒後打到）；ultend 打到了（x、y、r）；ultcut 千刃砍一刀（id）；ultstop 最重的那一下打中了（ids）：定格（CFG.ULT，ult_fx.js）。左鍵的串、收尾的顏色都不動
'use strict';

const ULT_UP = {}, ultOf = p => { const U = CHARS[p.char].ult; return metaOf(p.slot).lv < META.at.ultUp ? U : ULT_UP[p.char] = ULT_UP[p.char] || Object.assign({}, U, U.up); };   // 10 級：變強的那幾個數字蓋上去
const ultHas = p => !!Run.train || metaOf(p.slot).lv >= META.at.ult;
// 訓練場：不用練到，進去就滿，放完 3 秒再滿；最痛的收尾留著，不用每次重打
const ultFull = p => ultHas(p) && (p.ult || 0) >= ultOf(p).need;
// 這時候放有沒有用：這間有怪；復甦是有人倒地也行
const ultCan = p => foesOf(p).length > 0 || (p.char === 'medic' && W.players.some(q => q.down && !q.gone));

// ---------- 自己電腦 ----------
function startUlt(p) {
  const U = ultOf(p); if (p.recast && p.recast.scoop) fling(p);   // 鏟子上有怪：先丟出去
  p.act = { kind: 'ult', key: 'ult', t: 0, dur: U.lock, a: p.aim, root: !U.walk }; p.hitStop = 0; p.ultWait = 1;   // ultWait：等房主把格數歸零，不會連按兩次
  p.dInv = Math.max(p.dInv, U.wall ? U.at : U.lock); if (U.cd0) p.cd = 0;
  report(p, { k: 'ult', x: Math.round(p.aimX), y: Math.round(p.aimY) });
}

// ---------- 房主 ----------
// 放出一個收尾（key 收尾代號）：厚葬的第二次不算；打完的房間對空氣揮不算
function ultGain(p, key) { const x = FIN_PART.exec(key); if (ultHas(p) && x && !x[2] && p.room === W.room && !roomCalm(roomOf(p))) p.ult = Math.min(ultOf(p).need, (p.ult || 0) + 1); }
const ultNote = (p, v) => { if (v > (p.ultX || 0)) p.ultX = v; };
const ultHit = (p, e, v, more) => hitEnemy(e, v, p.slot, Object.assign({ ult: 1, ignoreShield: 1, heavy: 1 }, more));
const ultStop = (p, L) => { p.halt = CFG.ULT.stop; emitFx({ k: 'ultstop', s: p.slot, ids: L.map(e => e.id), rm: p.room }); };
const ultDaze = (p, k) => { const b = W.boss; if (b) bossDaze(b, b.dzMax * k, p.slot, 'u'); };
function ultApply(p, m) {
  const U = ultOf(p); if (!ultFull(p) || !ultCan(p)) return;
  const q = posOf(p, m), at = dist(q, p) <= 900 ? q : { x: p.x, y: p.y }, X = Math.max(p.ultX || 0, cardDef(makeUltBase(p)).dmg * relicMul(p.slot, 'dmg')), rm = p.room, st = W.stats[p.slot];
  p.ult = 0; if (Run.train) p.ultT = U.at + (U.t || U.wall || U.bury || 0) + CFG.ULT.train; else p.ultX = 0; p.dInv = Math.max(p.dInv, U.wall ? U.at : U.lock); if (st) { st.ult = st.ult || { n: 0, dmg: 0 }; st.ult.n++; }
  emitFx({ k: 'ult', s: p.slot, x: Math.round(p.x), y: Math.round(p.y), tx: Math.round(at.x), ty: Math.round(at.y), t: U.at, rm });
  const foes = () => (p.room === rm && !p.gone ? foesOf(p).filter(e => !e.dead && e.hp > 0) : []), end = (c, r) => { lampArea(p, c, r); emitFx({ k: 'ultend', s: p.slot, x: Math.round(c.x), y: Math.round(c.y), r: Math.round(r), rm }); };
  job(U.at, () => { if (!p.gone) ULT_GO[p.char](p, U, X, { x: at.x, y: at.y }, foes, end); });
}
const makeUltBase = p => ({ id: CHARS[p.char].basic, tr: [] });   // 一個收尾都沒打中：照基本牌算，不會是 0
const ULT_GO = {
  // 千刃：在準星旁邊的怪身上輪流砍，砍最少次的先；旁邊沒有怪就換成離準星最近的那隻。最後一刀旁邊全部帶電
  blade(p, U, X, at, foes, end) {
    const cut = new Map(), by = L => L.sort((a, b) => (cut.get(a) || 0) - (cut.get(b) || 0) || dist(a, at) - dist(b, at));
    const near = () => { let L = foes().filter(e => dist(e, at) <= U.r + e.r); if (!L.length) { const e = foes().sort((a, b) => dist(a, at) - dist(b, at))[0]; if (e) { at = { x: e.x, y: e.y }; L = foes().filter(o => dist(o, at) <= U.r + o.r); } } return by(L); };
    lampArea(p, at, U.r);   // 旁邊沒有怪會換地方砍：準星這裡的燈先算
    for (let i = 0; i < U.n; i++) job(U.t / U.n * i, () => {
      const e = near()[0]; if (!e) return; cut.set(e, (cut.get(e) || 0) + 1);
      emitFx({ k: 'ultcut', s: p.slot, id: e.id, i, x: Math.round(e.x), y: Math.round(e.y) }); ultHit(p, e, X * U.k / U.n, { from: at });
      if (i === U.n - 1) { const L = U.r2 ? foes().filter(o => dist(o, at) <= U.r2 + o.r) : near(); for (const o of L) ultHit(p, o, 0, { shock: U.shock }); ultStop(p, L); end(at, U.r2 || U.r); }
    });
  },
  // 斷墓：劈的時候看準星在哪邊（舉劍時可以轉）
  great(p, U, X, at, foes, end) {
    const o = { x: p.x, y: p.y }, c = { x: p.x + Math.cos(p.aim) * U.len, y: p.y + Math.sin(p.aim) * U.len }, ids = new Set(segmentHits(foes(), p.x, p.y, c.x, c.y, U.width / 2));
    const L = foes().filter(e => ids.has(e.id)); for (const e of L) { ultHit(p, e, X * U.k, { stun: U.stun, keep: 1 }); if (isBoss(e)) ultDaze(p, U.daze); }
    ultStop(p, L); end(c, U.width / 2); for (const q of lampsDark(p)) if (segDist(q, o, c) < U.width / 2 + LAMP.r) lampLit(W.boss, q, p.slot);
    if (U.after) job(U.after, () => { const F = foes(), got = new Set(segmentHits(F, o.x, o.y, c.x, c.y, U.width / 2)); emitFx({ k: 'ultafter', s: p.slot, x: Math.round(o.x), y: Math.round(o.y), x1: Math.round(c.x), y1: Math.round(c.y), w: U.width, rm: p.room }); for (const e of F) if (got.has(e.id)) ultHit(p, e, X * U.afterK); });   // 10 級：裂縫再炸一次
  },
  // 瘟疫：補到 full 層，已經夠的多 more 層；接著的引爆、補上去的毒（e.ultP 幾層）自己扣的血都算大招打的（統計）
  alch(p, U, X, at, foes, end) {
    const L = foes().filter(e => dist(e, p) <= U.r + e.r); for (const e of L) { const n = e.poison, u = n > 0 ? e.ultP || 0 : 0; ultHit(p, e, 0, { poison: n >= U.full ? U.more : U.full - n }); e.ultP = u + e.poison - n; }
    ultStop(p, L); p.ultPop = W.t + U.pop; end(p, U.r);
    if (U.auto) job(U.auto, () => { const D = rmbDef(p); for (const e of L) if (!e.dead && e.hp > 0 && e.poison > 0) { const v = popDmg(D, e.poison) * U.autoK, full = e.poison >= D.full ? 1 : 0; popFx(e, full); hitEnemy(e, v, p.slot, { ignoreShield: 1, heavy: 1, noStr: 1, pop: 1 + full }); } });   // 10 級：自己先引爆一次，毒留著
  },
  // 不動：圈跟著人走，圈裡的人都不會受傷（hurtPlayer → ultGuard）；時間到炸一圈，擋越多越痛
  guard(p, U, X) { p.wall = { t: U.wall, n: 0, X }; },
  gunner(p, U, X, at, foes, end) {
    if (U.follow) at = p.rain = { x: at.x, y: at.y, t: U.t };   // 10 級：跟著滑鼠走（ultStep）
    for (let i = 0; i < U.n; i++) job(U.t / U.n * (i + 1), () => { const L = foes().filter(e => dist(e, at) <= U.r + e.r); for (const e of L) ultHit(p, e, X * U.k / U.n, { from: at, chill: 1 }); if (i === U.n - 1) ultStop(p, L); });
    end(at, U.r);
  },
  // 復甦：站著的馬上回血，倒地的 rise 秒後站起來（在哪間都算）；這段時間神官不會受傷（自己先倒就全滅了）
  medic(p, U, X, at, foes, end) {
    for (const q of alivePlayers()) healBy(q, q.maxhp * U.heal, p.slot);
    p.inv = Math.max(p.inv, U.rise);
    job(U.rise, () => { for (const q of W.players) if (q.down && !q.gone) { Object.assign(q, { down: false, rev: 0, hp: q.maxhp * U.hp, inv: CFG.REVIVE.inv }); emitFx({ k: 'revive', s: q.slot, x: Math.round(q.x), y: Math.round(q.y), rm: q.room }); } });
    const L = foes().filter(e => dist(e, p) <= U.r + e.r); for (const e of L) ultHit(p, e, X * U.k, { weak: U.weak, from: p });
    ultStop(p, L); end(p, U.r);
  },
  // 大墳：小怪埋著不能動，時間到一起炸；王、站得住的不會掉，站在坑裡照樣被炸
  digger(p, U, X, at, foes, end) {
    const got = new Set(), inPit = e => dist(e, at) <= U.r + e.r * 0.3;
    for (const e of foes()) if (!isBoss(e) && !e.held && !(e.buried > 0) && inPit(e) && stagger(e, U.bury, 1)) { Object.assign(e, { kx: 0, ky: 0, slam: null, pull: null, buried: U.bury + 0.1 }); got.add(e); emitFx({ k: 'bury', x: Math.round(e.x), y: Math.round(e.y) }); }
    job(U.bury, () => { const L = foes().filter(e => got.has(e) || inPit(e)); for (const e of L) { if (got.has(e)) e.buried = 0; ultHit(p, e, X * U.k, { from: at }); if (isBoss(e)) ultDaze(p, U.daze); }
      if (U.fly) for (const e of L) if (!e.dead && !isBoss(e) && !e.dummy && !isElite(e) && !braced(e)) { const a = dist(e, at) > 1 ? angTo(at, e) : rand(0, Math.PI * 2), v = U.fly * Math.LN10 * 2; Object.assign(e, { kx: Math.cos(a) * v, ky: Math.sin(a) * v, slam: { t: CFG.CARD.slamT, by: p.slot, dmg: X * U.flyK, stun: 0, pile: 1, ult: 1 } }); }   // 10 級：小怪炸飛，撞到別隻也痛
      ultStop(p, L); end(at, U.r); });
  },
};
// 有人插著盾、q 站在圈裡：這一下不痛（擋一下，每人 0.5 秒最多算一次；dot 站在酸上這種不算次數）
function ultGuard(q, dot) {
  const g = W.players.find(p => p.wall && !p.down && !p.gone && p.room === q.room && dist(p, q) <= ultOf(p).r); if (!g) return false;
  if (!dot && !(q.wallT > W.t)) { q.wallT = W.t + CFG.PLAYER.hitInv; g.wall.n++; emitFx({ k: 'ultblock', s: g.slot, to: q.slot, x: Math.round(q.x), y: Math.round(q.y), n: g.wall.n }); }
  return true;
}
// 復甦 10 級：集滿的時候被打倒，自動放、自己也站起來（每間一次）；站起來之前不算全滅（checkEnd）
function ultSelf(p) {
  const U = ultOf(p); if (!U.self || !ultHas(p) || !ultFull(p) || p.selfRm === p.room) return;
  p.selfRm = p.room; p.rising = W.t + U.at + U.rise + 0.1; ultApply(p, { x: p.x, y: p.y });
}
function ultStep(dt) {
  for (const p of W.players) if (p.rain) { const q = p.rain, U = ultOf(p), d = Math.hypot(p.aimX - q.x, p.aimY - q.y), go = Math.min(d, (U.follow || 0) * dt); if (d > 0.1) { q.x += (p.aimX - q.x) / d * go; q.y += (p.aimY - q.y) / d * go; } if ((q.t -= dt) <= -dt) p.rain = null; }
  if (Run.train) for (const p of W.players) if (!ultFull(p) && (p.ultT -= dt) <= 0) p.ult = ultOf(p).need;
  for (const p of W.players) if (p.wall) {
    const B = p.wall, U = ultOf(p); if (p.down || p.gone || !U.wall) { p.wall = null; continue; }
    if ((B.t -= dt) > 0) continue;
    const v = B.X * Math.min(U.max, U.k + U.per * B.n); p.wall = null; const L = foesOf(p).filter(e => !e.dead && dist(e, p) <= U.r + e.r); for (const e of L) ultHit(p, e, v, { from: p }); ultStop(p, L); lampArea(p, p, U.r);
    emitFx({ k: 'ultend', s: p.slot, x: Math.round(p.x), y: Math.round(p.y), r: U.r, rm: p.room });
  }
}
