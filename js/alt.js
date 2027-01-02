// DECKSTRIKE · alt.js：角色 3／7／9 級的新打法（規則）：新衝刺 dash、新特色 trait（換掉被動）、新收尾 fin，在銅鏡選，隨時換回原本的
//   選哪種：meta.alt = { dash, trait, fin }（存檔 save.js → 開局名單 → Run.meta，每台電腦都有一份）；altOf(p, 哪一種) 拿數字，沒選＝null
//   會動人的（衝多遠、無敵幾秒、站了幾秒）在自己電腦算；打人、上毒、補血、留在地上的東西由房主算（回報 { k: 'alt', f, … } → ALT_ACT）
//   留在地上的 W.marks（房主算、快照送）：{ id, k 哪一種, slot, rm, x, y, x1, y1（一條；一點的兩頭一樣）, r 離那條多近算踩到, t, life, n 作用過幾次 }，每 MARK.every 秒作用一次（MARKS）
//   事件：altecho 影子要砍了、altjump 電跳過去、altbounce 箭彈過去、altarm 收尾給護甲、altfire 補血燒到怪、altpull 收尾拉怪、altspread 毒傳開、alttrack 回射、altpop 鑽出來；altbump 衝撞撞飛誰、altbonk 撞到埋住、altdent 收尾留坑、altshot 站定的那一箭（畫面 alt_fx.js）
//   名單外的數字：mul 照基本牌的幾倍、body 收尾本體剩幾成
'use strict';

const MARK = { every: 0.5 };
const ALT = {
  blade: {
    dash: { name: '留影', time: 0.148, at: 0.35, part: 0.9, text: A => `衝短一點，原地留影子，補砍上一刀的 ${pctN(A.part)}` },
    trait: { name: '連鎖', r: 200, mul: 1.8, max: 6, gap: 0.08, rush: [1.5, 1.15], text: A => `帶電的怪死掉，電跳到旁邊那隻再砍一下，最多連跳 ${A.max} 隻；衝刺後 ${A.rush[0]} 秒出招 +${pctN(A.rush[1] - 1)}` },
    fin: { name: '雙影', body: 0.9, at: 0.25, part: 0.4, text: A => `收尾 ×${A.body}，影子從對面再放一次 ×${A.part}` },
  },
  great: {
    dash: { name: '衝撞', inv: 0.17, fly: 180, mul: 0.5, stun: 0.8, text: A => `撞飛小怪，撞牆暈 ${A.stun} 秒；無敵短一點` },
    trait: { name: '裂縫', life: 3, len: 160, w: 20, part: 0.1, text: A => `重擊、蓄滿的一刀留裂縫 ${A.life} 秒，踩到受傷` },
    fin: { name: '聚怪', body: 0.9, r: 150, pull: 70, t: 0.12, text: A => `收尾 ×${A.body}，先把旁邊的小怪拉過來` },
  },
  alch: {
    dash: { name: '毒路', time: 0.13, life: 2.5, w: 25, text: A => `衝短一點，衝過的地方留一路毒 ${A.life} 秒` },
    trait: { name: '遺毒', r: 60, life: 3, max: 6, text: A => `中毒的怪死掉，留一灘毒 ${A.life} 秒` },
    fin: { name: '傳染', body: 0.8, part: 0.3, r: 110, text: A => `收尾 ×${A.body}，打中的怪把毒的 ${pctN(A.part)} 傳給旁邊` },
  },
  guard: {
    dash: { name: '立盾', time: 0.13, life: 2, w: 35, off: 26, r: 8, text: A => `衝短一點，停下的地方立一面盾，擋子彈 ${A.life} 秒` },
    trait: { name: '記恨', max: 60, text: A => `被打的傷害存起來，下一個收尾還回去，最多 ${A.max}；盾照樣擋正面子彈` },
    fin: { name: '鼓舞', body: 0.85, r: 200, armor: 8, text: A => `收尾 ×${A.body}，打中時附近的人護甲 +${A.armor}` },
  },
  gunner: {
    dash: { name: '回射', inv: 0.2, n: 5, spread: 0.12, mul: 0.4, chill: 1, text: A => `衝完往出發的地方射 ${A.n} 支冰箭；無敵短一點` },
    trait: { name: '站定', wait: 0.6, mul: 1.5, actSlow: 0.7, text: A => `站著不動 ${A.wait} 秒（可以邊站邊射），下一箭 ×${A.mul}；出招慢 ${pctN(1 - A.actSlow)}` },
    fin: { name: '彈射', body: 0.85, r: 250, part: 0.5, text: A => `收尾 ×${A.body}，箭彈向最近的怪一次` },
  },
  medic: {
    dash: { name: '光路', time: 0.13, life: 2.5, w: 25, heal: 1, max: 4, mul: 0.2, text: A => `衝短一點，留一道光 ${A.life} 秒：人回血、怪受傷` },
    trait: { name: '聖火', r: 120, mul: 2, text: A => `補血時，被補的人旁邊的怪受傷，補多少痛 ${A.mul} 倍` },
    fin: { name: '聖環', body: 0.85, r: 80, life: 2, text: A => `收尾 ×${A.body}，留一圈光 ${A.life} 秒，怪在裡面虛弱` },
  },
  digger: {
    dash: { name: '鑽地', time: 0.295, speed: 500, inv: 0.3, r: 70, stun: 0.4, text: A => `鑽進地裡，從另一邊冒出來，旁邊小怪暈 ${A.stun} 秒` },
    trait: { name: '連埋', t: 1.5, r: 90, holdHurt: 0.88, text: A => `拋出去的怪撞到或落地，旁邊的小怪一起埋 ${A.t} 秒；鏟上有怪時受傷 −${pctN(1 - A.holdHurt)}` },
    fin: { name: '留坑', body: 1, text: () => '收尾打的地方多留一個坑' },
  },
};
const ALT_KINDS = ['dash', 'trait', 'fin'];
const altOf = (p, k) => { const m = Run.meta && p && Run.meta[p.slot]; return m && m.alt && m.alt[k] ? ALT[cardOwner(p)][k] : null; };
const baseHit = p => cardDef({ id: CHARS[p.char].basic, tr: [] }, p.char).dmg;   // 這個角色基本牌一下打多少
const altHit = (p, f, e, v, more) => hitEnemy(e, v, p.slot, Object.assign({ alt: f, ignoreShield: 1, noStr: 1 }, more));
const foesIn = rm => (W.room != null && rm === W.room ? handParts(allEnemies()) : []).concat(dummiesIn(rm)).filter(e => !e.dead && e.hp > 0);
const smallFoe = e => !isBoss(e) && !e.dummy && !isElite(e) && !e.held && !(e.buried > 0);
const altEv = (k, p, at, more) => emitFx(Object.assign({ k, s: p.slot, x: Math.round(at.x), y: Math.round(at.y), rm: p.room }, more));

// ---------- 自己電腦 ----------
//   影子的代號：e＋原本的代號（ec12 補砍上一刀、ef12@3 收尾再放一次）；s＋代號＝站定的那一箭
function altDef(p, key) {
  const t = key[0], fin = key[1] === 'f', A = t === 's' ? altOf(p, 'trait') : altOf(p, fin ? 'fin' : 'dash'); if (!A || (t === 's' ? !A.wait || fin : !A.at)) return null;
  const d = moveDef(p, key.slice(1)); if (!d) return null;
  if (t === 's') return !d.shot ? null : Object.assign({}, d, { still: 1 - 1 / A.mul, dmg: Math.round(d.dmg * A.mul), parts: d.parts && d.parts.map(q => Object.assign({}, q, { dmg: Math.round(q.dmg * A.mul) })) });
  const sum = fin ? d.full : [d, ...d.parts].reduce((a, q) => a + (q.dmg || 0), 0), o = { alt: fin ? 'fin' : 'dash', dmg: Math.round(sum * A.part), dz: 0, kb: 0, hitStop: 0, hitAt: 0, dur: 0, cancel: 0, noStr: 1, tr: [], fx: [], parts: [] };
  for (const k of ['shape', 'range', 'arc', 'width', 'dirs', 'reach', 'one', 'fin']) if (d[k] != null) o[k] = d[k];
  return o;
}
// 影子要砍了：自己電腦馬上演，再告訴房主（轉給大家；自己的不演第二次，render.js play）
const altShow = (p, o) => { emitLocal(Object.assign({ k: 'altecho', s: p.slot, rm: p.room }, o)); report(p, Object.assign({ k: 'alt', f: 'echo' }, o)); };
// 衝刺開始：記住從哪開始衝；竊影者的影子過一下朝滑鼠砍上一張打過的牌（沒打過＝基本牌）
function altDashGo(p, A) {
  p.altD = { x: p.x, y: p.y, rm: p.room, a: p.dashA, got: [] }; if (!A.at) return;
  const c = p.lastKey && moveDef(p, p.lastKey) ? p.lastKey : (q => q && 'c' + q.u)(deckOf(p.slot).find(q => CARDS[q.id])), o = finAt(p), a = Math.atan2(p.aimY - p.y, p.aimX - p.x); if (!c) return;
  p.later.push({ t: A.at, key: 'e' + c, a, o, q: 1 }); altShow(p, { key: 'e' + c, x: Math.round(o.x), y: Math.round(o.y), a: +a.toFixed(3), t: A.at });
}
// 衝的每一步（end：衝完了）：葬劍士路上撞到誰馬上推；其他的衝完再回報從哪衝到哪
function altDashStep(p, end) {
  const D = p.altD, A = altOf(p, 'dash'); if (!D || !A) return; if (D.rm !== p.room) { p.altD = null; return; }
  if (A.fly) {
    const L = foesOf(p).filter(e => !D.got.includes(e.id) && dist(W.viewPos(e), p) < p.r + 12 + e.r).map(e => e.id);
    if (L.length) { D.got.push(...L); report(p, { k: 'alt', f: 'bump', ids: L, a: +D.a.toFixed(3) }); if (W.onLocalHit) W.onLocalHit(p, L, { a: D.a, def: { kb: 1 }, pass: 1 }, false); }
  } else if (end && !A.at) report(p, { k: 'alt', f: 'dash', x0: Math.round(D.x), y0: Math.round(D.y), x: Math.round(p.x), y: Math.round(p.y), a: +(A.w && A.off ? p.aim : D.a).toFixed(3) });
  if (end) p.altD = null;
}
// 每一步：站定站了幾秒（動一下就重來；出招站著不算動）
const altStill = (p, dt) => { const A = altOf(p, 'trait'); if (A && A.wait) p.stillT = p.vx || p.vy || Math.hypot(p.kx, p.ky) > 20 ? 0 : (p.stillT || 0) + dt; };
// 這一箭吃到站定：代號前面加 s
// 射的那一刻自己電腦馬上演長光，再告訴房主轉給大家
function altShot(p, key) { const A = altOf(p, 'trait'); if (!A || !A.wait || (p.stillT || 0) < A.wait || key[0] !== 'c' || !moveDef(p, 's' + key)) return key; p.stillT = 0;
  const o = { key: 's' + key, x: Math.round(p.x), y: Math.round(p.y), a: +p.act.a.toFixed(3) }; emitLocal(Object.assign({ k: 'altshot', s: p.slot, rm: p.room }, o)); report(p, Object.assign({ k: 'alt', f: 'shot' }, o)); return o.key;
}
// 一刀打出去：重擊、蓄滿的留裂縫
function altSwing(p, key, def, a) { const A = altOf(p, 'trait'); if (A && A.len && !def.fin && (def.held ? def.held === 4 : def.heavy)) report(p, { k: 'alt', f: 'crack', key, x: Math.round(p.x), y: Math.round(p.y), a: +a.toFixed(3) }); }
// 收尾要打下去了：葬劍士先拉怪（at 打在哪）
function altPull(p, key, at) { const A = altOf(p, 'fin'); if (A && A.pull) report(p, { k: 'alt', f: 'pull', key, x: Math.round(at.x), y: Math.round(at.y) }); }
// 收尾打完：at 打在哪、ids 打中誰
function altFin(p, key, def, ids, at, a) {
  const A = altOf(p, 'fin'); if (!A) return; const dash = def.rush && !def.leap && !def.flip, live = ids.map(enemyById).filter(Boolean), last = live[live.length - 1], L = lenOf(at, def, a);
  if (A.at) {   // 影子：衝的從另一頭衝回來，其他的打同一個地方
    const o = dash ? finAt(p) : finAt(p, at), b = dash ? angTo(p, at) : a + Math.PI;
    p.later.push({ t: A.at, key: 'e' + key, a: b, o, q: 1 }); altShow(p, { key: 'e' + key, x: Math.round(o.x), y: Math.round(o.y), a: +b.toFixed(3), t: A.at }); return;
  }
  // 停在哪：射的撞到牆就是牆邊（wall）；衝的、射的看最後打中的那隻；砸的、掃的就是那裡
  const wall = !!def.shot && L < def.range - 1, q = wall ? { x: at.x + Math.cos(a) * L, y: at.y + Math.sin(a) * L } : (dash || def.shot || def.self) && last ? W.viewPos(last) : def.shot ? { x: at.x + Math.cos(a) * L, y: at.y + Math.sin(a) * L } : dash ? p : at;
  report(p, { k: 'alt', f: 'fin', key, x: Math.round(q.x), y: Math.round(q.y), ids: ids.slice(0, 30), w: wall ? 1 : 0 });
}

// ---------- 房主 ----------
const addMark = (p, k, o) => { const m = Object.assign({ id: nid(), k, slot: p.slot, rm: p.room, x1: o.x, y1: o.y, t: 0, n: 0 }, o); W.marks.push(m); return m; };
const onMark = (m, o, r = 0) => { const dx = m.x1 - m.x, dy = m.y1 - m.y, t = clamp(((o.x - m.x) * dx + (o.y - m.y) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(o.x - m.x - dx * t, o.y - m.y - dy * t) < m.r + r; };
const keepMarks = (p, k, max) => { const L = W.marks.filter(m => m.k === k && m.slot === p.slot); if (L.length >= max) { const cut = L.slice(0, L.length - max + 1); W.marks = W.marks.filter(m => !cut.includes(m)); } };
// 踩著的每 MARK.every 秒一次：tox 上毒、light 人回血怪受傷、crack 受傷；hold 一直作用：halo 虛弱。shield 擋子彈（markBlock）
const MARKS = {
  tox: { tick(m) { for (const e of foesIn(m.rm)) if (onMark(m, e, e.r)) { hitEnemy(e, 0, m.slot, { poison: 1, ignoreShield: 1 }); altNote(m.slot, m.k, 1); } } },
  light: { tick(m, p) {
    for (const q of alivePlayers()) if (q.room === m.rm && onMark(m, q, q.r) && (m.got[q.slot] || 0) < m.max && healBy(q, m.heal, m.slot) > 0) { m.got[q.slot] = (m.got[q.slot] || 0) + m.heal; altNote(m.slot, 'heal', m.heal); }
    for (const e of foesIn(m.rm)) if (onMark(m, e, e.r)) altHit(p, 'dash', e, m.v);
  } },
  crack: { tick(m, p) { for (const e of foesIn(m.rm)) if (onMark(m, e, e.r)) altHit(p, 'trait', e, m.v); } },
  halo: { hold(m) { for (const e of foesIn(m.rm)) if (onMark(m, e, e.r)) { e.weak = Math.max(e.weak, CFG.CARD.zoneWeak); e.weakBy = m.slot; } } },
  shield: {},
};
function updateMarks(dt) {
  for (const m of W.marks) {
    const T = MARKS[m.k], p = playerBySlot(m.slot); m.t += dt; if (!p) continue;
    if (T.hold) T.hold(m, p);
    while (T.tick && m.n < Math.floor((Math.min(m.t, m.life) + 1e-6) / MARK.every)) { m.n++; T.tick(m, p); }
  }
  W.marks = W.marks.filter(m => m.t < m.life);
}
const markBlock = b => { const m = W.marks.find(m => m.k === 'shield' && m.rm === W.room && onMark(m, b, b.r)); if (m) altNote(m.slot, 'block', 1); return !!m; };
// 自己電腦回報的：每一種先看這個人真的選了那個打法、位置沒有太遠
const closeTo = (p, at, d) => Math.hypot(at.x - p.x, at.y - p.y) <= d;
const ALT_ACT = {
  echo(p, m) { const d = moveDef(p, String(m.key)), at = posOf(p, m); if (d && d.alt && closeTo(p, at, 900)) altEv('altecho', p, at, { key: m.key, a: +m.a || 0, t: Math.min(1, +m.t || 0) }); },
  shot(p, m) { const key = String(m.key), at = posOf(p, m); if (key[0] === 's' && moveDef(p, key) && closeTo(p, at, 200)) altEv('altshot', p, at, { key, a: +m.a || 0 }); },
  bump(p, m) {
    const A = altOf(p, 'dash'); if (!A || !A.fly || !Array.isArray(m.ids)) return;
    const L = m.ids.slice(0, 30).map(enemyById).filter(e => e && !e.dead && dist(e, p) < 260), fly = L.filter(smallFoe).map(e => e.id); if (fly.length) altEv('altbump', p, p, { ids: fly });
    for (const e of L) altHit(p, 'dash', e, baseHit(p) * A.mul, smallFoe(e) ? { from: p, kb: A.fly * Math.LN10 * 2, kbA: +m.a || 0, wallStun: A.stun * CFG.STUN.foe } : null);   // 推的速度每秒剩百分之一：飛多遠 × ln100
  },
  dash(p, m) {
    const A = altOf(p, 'dash'), at = posOf(p, m), o = { x: +m.x0 || at.x, y: +m.y0 || at.y }, a = +m.a || 0; if (!A || !closeTo(p, at, 200) || Math.hypot(at.x - o.x, at.y - o.y) > 260) return;
    if (ALT_DASH[p.char]) ALT_DASH[p.char](p, A, at, o, a);
  },
  crack(p, m) {
    const A = altOf(p, 'trait'), d = moveDef(p, String(m.key)), at = posOf(p, m), a = +m.a || 0; if (!A || !A.len || !d || d.fin || !closeTo(p, at, 200)) return;
    addMark(p, 'crack', { x: at.x + Math.cos(a) * p.r, y: at.y + Math.sin(a) * p.r, x1: at.x + Math.cos(a) * (p.r + A.len), y1: at.y + Math.sin(a) * (p.r + A.len), r: A.w, life: A.life, v: d.dmg * A.part });
  },
  pull(p, m) {
    const A = altOf(p, 'fin'), d = moveDef(p, String(m.key)), at = posOf(p, m); if (!A || !A.pull || !d || !d.fin || !closeTo(p, at, 900)) return; const ids = [];
    for (const e of foesIn(p.room)) { const D = dist(e, at), go = Math.min(A.pull, D - e.r); if (!smallFoe(e) || braced(e) || D >= A.r + e.r || go < 4) continue; e.pull = { x: lerp(e.x, at.x, go / D), y: lerp(e.y, at.y, go / D), t: A.t }; ids.push(e.id); }
    if (ids.length) altEv('altpull', p, at, { r: A.r, t: A.t, ids });
  },
  fin(p, m) {
    const A = altOf(p, 'fin'), key = String(m.key), x = /^f\d+@(\d+)/.exec(key), d = moveDef(p, key), at = posOf(p, m); if (!A || !x || !d || !d.fin || p.altF === x[1] || !closeTo(p, at, 900) || !ALT_FIN[p.char]) return;
    p.altF = x[1]; ALT_FIN[p.char](p, A, d, at, (Array.isArray(m.ids) ? m.ids.slice(0, 30) : []).map(enemyById).filter(Boolean), m.w);
  },
};
const ALT_DASH = {
  alch(p, A, at, o) { addMark(p, 'tox', { x: o.x, y: o.y, x1: at.x, y1: at.y, r: A.w, life: A.life }); },
  medic(p, A, at, o) { addMark(p, 'light', { x: o.x, y: o.y, x1: at.x, y1: at.y, r: A.w, life: A.life, got: {}, heal: A.heal, max: A.max, v: baseHit(p) * A.mul }); },
  guard(p, A, at, o, a) {
    const cx = at.x + Math.cos(a) * A.off, cy = at.y + Math.sin(a) * A.off, nx = -Math.sin(a) * A.w, ny = Math.cos(a) * A.w;
    keepMarks(p, 'shield', 1); addMark(p, 'shield', { x: cx - nx, y: cy - ny, x1: cx + nx, y1: cy + ny, r: A.r, life: A.life });
  },
  gunner(p, A, at, o, a) {
    const B = cardDef({ id: CHARS[p.char].basic, tr: [] }, p.char), b = closeTo(at, o, 10) ? a + Math.PI : angTo(at, o), src = finAt(p, at), dirs = Array.from({ length: A.n }, (_, i) => (i - (A.n - 1) / 2) * A.spread);
    altEv('alttrack', p, at, { a: +b.toFixed(2), n: A.n, sp: A.spread, len: B.range });
    for (const off of dirs) { const L = lenOf(src, B, b + off); for (const q of lampsDark(p)) if (segDist(q, at, { x: at.x + Math.cos(b + off) * L, y: at.y + Math.sin(b + off) * L }) < B.width + LAMP.r) lampLit(W.boss, q, p.slot); for (const id of segmentHits(foesOf(p), at.x, at.y, at.x + Math.cos(b + off) * L, at.y + Math.sin(b + off) * L, B.width, L < B.range)) altHit(p, 'dash', enemyById(id), B.dmg * A.mul, { chill: A.chill }); }
  },
  digger(p, A, at) { altEv('altpop', p, at, { r: A.r }); for (const e of foesIn(p.room)) if (smallFoe(e) && dist(e, at) < A.r + e.r) hitEnemy(e, 0, p.slot, { stun: A.stun, keep: 1, ignoreShield: 1 }); },
};
const ALT_FIN = {
  // 毒的三成傳給旁邊：一隻同時被好幾隻傳到，只算最多的那份（不然一群怪會互相加爆）
  alch(p, A, d, at, L) {
    const got = new Map(); for (const e of L) { const n = e.dead ? 0 : Math.floor(e.poison * A.part); if (n > 0) for (const o of foesNear(e, A.r)) got.set(o, Math.max(got.get(o) || 0, n)); }
    for (const [o, n] of got) { hitEnemy(o, 0, p.slot, { poison: n, ignoreShield: 1 }); altNote(p.slot, 'spread', n); } if (got.size) altEv('altspread', p, at, { r: A.r, ids: [...got.keys()].map(e => e.id) });
  },
  guard(p, A, d, at, L) { if (!L.length) return; const T = alivePlayers().filter(q => q.room === p.room && dist(q, p) <= A.r); for (const q of T) { const v = Math.min(S.armor.max, q.armor + A.armor); altNote(p.slot, 'armor', v - q.armor); q.armor = v; } altEv('altarm', p, p, { r: A.r, to: T.map(q => q.slot) }); },
  // 撞牆的從牆邊彈（剛剛打中的也算），沒撞牆的從最後一隻彈向別隻
  gunner(p, A, d, at, L, wall) {
    if (!wall && !L.length) return; const last = wall ? null : L[L.length - 1], T = foesIn(p.room).filter(e => e !== last && dist(e, at) <= A.r + e.r).sort((a, b) => dist(a, at) - dist(b, at))[0];
    if (T) { altEv('altbounce', p, at, { id: T.id, x1: Math.round(T.x), y1: Math.round(T.y) }); altHit(p, 'fin', T, d.dmg * A.part, { fin: d.fin, chill: d.chill }); }
  },
  medic(p, A, d, at) { addMark(p, 'halo', { x: at.x, y: at.y, r: A.r, life: A.life }); },
  digger(p, A, d, at) { digPit(p, at.x, at.y); altEv('altdent', p, at, { r: CFG.CARD.pitR }); },
};
// 帶電、中毒的怪死了（checkDeath）
function altDie(e) {
  if (e.dummy) return;
  const B = e.shock > 0 && playerBySlot(e.shockBy), T = e.poison > 0 && playerBySlot(e.poisonBy), J = B && altOf(B, 'trait'), P = T && altOf(T, 'trait'), n = e.jumpN || 0;
  if (J && J.gap && n < J.max) { const at = { x: e.x, y: e.y }, left = e.shock; job(J.gap, () => altJump(B, J, at, left, n + 1)); }
  if (P && P.r && P.life) { keepMarks(T, 'tox0', P.max); addMark(T, 'tox0', { x: e.x, y: e.y, r: P.r, life: P.life, rm: W.room }); }
}
MARKS.tox0 = MARKS.tox;   // tox0：遺毒的一灘（跟毒路分開算上限）
function altJump(p, J, at, left, n) {
  const o = foesIn(W.room).filter(e => !e.dummy && dist(e, at) <= J.r + e.r).sort((a, b) => dist(a, at) - dist(b, at))[0]; if (!o || p.gone) return;
  altEv('altjump', p, at, { id: o.id, x1: Math.round(o.x), y1: Math.round(o.y), n, rm: W.room }); o.jumpN = n;   // 被這一下打死才接著算第幾跳
  altHit(p, 'trait', o, baseHit(p) * J.mul, { shock: left }); if (!o.dead) o.jumpN = 0;
}
// 守墓騎士：被打多少記多少（護甲擋的也算）；下一個收尾全部加上去
const altGrudge = (p, v) => { const A = altOf(p, 'trait'); if (A && A.max && p.char === 'guard') p.grudge = Math.min(A.max, (p.grudge || 0) + v); };
function altPay(p, def, n) { if (!def.fin || def.alt || !(p.grudge > 0) || !altOf(p, 'trait')) return 0; const v = p.grudge * relicMul(p.slot, 'dmg'), st = W.stats[p.slot]; p.grudge = 0; if (st) altStat(st, 'trait', v * n); return v; }
const altStat = (st, f, v) => { const L = st.alt = st.alt || {}; L[f] = (L[f] || 0) + v; };   // 新打法各打了多少（smoke 印）
const altNote = (slot, f, v) => { const st = W.stats[slot]; if (st) altStat(st, f, v); };   // 不是傷害的：tox、tox0、spread 上了幾層毒，heal 補血，block 擋幾發，armor 給多少護甲
// 驅魔神官補了誰 v 血：旁邊的怪燒一下
function altHeal(q, v, by) {
  const p = playerBySlot(by), A = p && altOf(p, 'trait'); if (!A || p.char !== 'medic') return;
  const L = foesIn(q.room).filter(e => dist(e, q) <= A.r + e.r); if (!L.length) return; altEv('altfire', p, q, { r: A.r }); for (const e of L) altHit(p, 'trait', e, v * A.mul);
}
// 掘墓人拋出去的怪撞到 o：小怪埋起來
const altBury = (by, e) => { const p = playerBySlot(by), A = p && altOf(p, 'trait'); if (!A || !A.t) return; const n = foesNear(e, A.r).filter(o => smallFoe(o) && buryFoe(o, A.t)).length; if (n) { altNote(by, 'bury', n); altEv('altbonk', p, e, { a: +angTo(p, e).toFixed(2), r: A.r, rm: e.room ?? p.room }); } };
