// DECKSTRIKE · sim.js：戰鬥的模擬
//   房主（或單人）跑完整的世界：敵人、王、子彈、狀態、傷害
//   每個玩家自己的移動、翻牌出招、打中誰在自己的電腦算（stepPlayer），打中誰用 W.report 交給房主套用（applyAct）
//   這個檔案不碰畫面、不碰網路：畫面要做事就 emitFx；main.js 接上 W.onFx、W.onLocalFx、W.report、W.viewPos
'use strict';

const W = {
  mode: 'idle',      // 'fight'（在房間裡，打仗或整理）| 'end'
  t: 0, players: [], enemies: [], boss: null, eb: [], lobs: [], jobs: [], tele: [], orbs: [], stones: [], zones: [], pits: [],
  waveT: 0, started: false, pending: [], hpMul: 1, nextId: 1, stats: {}, result: null,
  dummies: [],       // 練習木樁（起點房間；不在 enemies：不鎖門、不給經驗、電腦玩家不理）
  room: null,        // 正在打架（走流程）的房間；同時只有一間。怪、子彈、預兆都屬於這間
  stepOn: false, stepT: 0,   // 流程現在這一步開始了沒、開始多久
  onFx: null, onLocalFx: null,
  report: null,      // (p, msg)：自己的招打中誰 → 交給房主（單人、房主直接 applyAct）
  viewPos: e => e,   // 出招判定用的敵人位置（隊友那邊用畫面上的位置：看到什麼就打到什麼）
};
const emitFx = ev => { if (W.onFx) W.onFx(ev); };
const emitLocal = ev => { if (W.onLocalFx) W.onLocalFx(ev); };
const nid = () => W.nextId++;
const byCount = (L, n) => L[clamp(n, 1, L.length) - 1];   // 照人數查的表（1 人在第一格）
const A = CFG.ARENA, S = CFG.STATUS;

function worldStart(roster) {
  const n = roster.length;
  Object.assign(W, { mode: 'fight', t: 0, enemies: [], boss: null, eb: [], lobs: [], jobs: [], tele: [], orbs: [], stones: [], zones: [], pits: [], nextId: 1, result: null, hpMul: byCount(CFG.HP_N, n), pending: [], room: null, stepOn: false, stepT: 0 });
  W.players = roster.map((r, i) => {
    const ch = CHARS[r.char] ? r.char : 'blade', C = CHARS[ch];
    return {
      slot: r.slot, name: r.name, char: ch, color: CFG.COLORS[(r.slot - 1) % CFG.COLORS.length],
      x: A.w / 2 + (i - (n - 1) / 2) * 70, y: A.h / 2 + 120, r: CFG.PLAYER.r, aim: -Math.PI / 2, aimX: A.w / 2, aimY: 0,
      vx: 0, vy: 0, kx: 0, ky: 0, dashT: 0, dashCd: 0, dInv: 0, inv: 1, hp: C.hp, maxhp: C.hp, down: false, rev: 0, gone: false,
      str: 0, strT: 0, strBy: 0, strL: [], armor: 0, cd: 0, act: null,
      // 牌（自己電腦）：牌堆、被打中換來的下一張（反擊架式）、打中後再出手的那幾段、問門的冷卻
      pile: [], owe: 0, guardNext: 0, later: [], nock: 0, load: 0, askT: 0, idle: 0, lcd: 0, lcdMax: 0,   // idle：多久沒翻牌（停手回到第一張）；lcd：左鍵還要等幾秒
      combo: null, lapR: 0, lapY: 0,   // 正在出的一招（startCard）；打完一輪存的層數（紅：喘的時間變短、黃：下一組加傷害），換房間歸零
      cstat: { combos: 0, cards: 0, seams: { R: 0, B: 0, Y: 0 }, brk: { dash: 0, rmb: 0 }, blueDash: 0, laps: 0, endCol: {} },   // 一招的統計（自己電腦，只給 smoke.js 看）
      prime: 0,   // 蓄爆存了幾層（房主算，快照送）
      chain: 0,   // 連擊存了幾層（自己電腦算，跟牌堆一樣；用掉時跟著打中的回報一起送給房主）
      room: 0, go: null, enterT: 0,   // 在哪間、正在往哪走（{ to, d, t }）、什麼時候進來的
    };
  });
  W.stats = {};
  for (const p of W.players) W.stats[p.slot] = { dmg: 0, assist: 0, poison: 0, taken: 0, downs: 0, heal: 0, status: { vuln: 0, weak: 0, poison: 0, chill: 0, shock: 0, str: 0 }, played: {}, crit: { room: { all: 0, crit: 0, src: {} }, boss: { all: 0, crit: 0, src: {} } } };
  Run.init(roster);
  startFloor(0);
}

const alivePlayers = () => W.players.filter(p => !p.down && !p.gone);
// 在打架那間、還站著的人（怪只打得到、只追這些人；在別間的隊友不受影響）
const fighters = () => alivePlayers().filter(p => p.room === W.room);
// p 打得到的敵人：人在打架那間才有；加上 p 那間的練習木樁
const foesOf = p => { if (!p) return []; const f = W.room != null && p.room === W.room ? allEnemies() : [], d = dummiesIn(p.room); return d.length ? f.concat(d) : f; };
const dummiesIn = rm => W.dummies.filter(d => d.room === rm);
// 跟 e 同一間的（帶電分傷、毒擴散、碎冰波及）：木樁只波及木樁
const roomFoes = e => (e.dummy ? dummiesIn(e.room) : allEnemies());
const playerBySlot = s => W.players.find(p => p.slot === s);
const allEnemies = () => (W.boss && W.boss.hp > 0 && !W.boss.under ? [W.boss] : []).concat(W.enemies.filter(e => !e.dead && !(e.spawnT > 0)));
const enemyById = id => (W.boss && W.boss.id === id ? W.boss : W.enemies.find(e => e.id === id) || W.dummies.find(e => e.id === id));

// ---------- 傷害與狀態 ----------
// 骷髏盾兵：從正面來的攻擊擋掉（被打暈時盾放下）
function shieldBlocks(e, from) {
  if (e.type !== 'shield' || e.stun > 0 || !from) return false;
  return Math.abs(angDiff(e.a, angTo(e, from))) < ENEMIES.shield.arc / 2;
}

// 打敵人：(基礎傷害 ＋ 力量) × 易傷；mods＝招式資料（帶狀態：vuln/weak 秒數、poison 層數、stun、kb、heavy）
function hitEnemy(e, base, slot, mods = {}) {
  if (!e || e.dead || e.hp <= 0) return 0;
  const P = playerBySlot(slot), st = e.dummy ? null : W.stats[slot], boss = e === W.boss;   // 木樁不算進任何統計，只算它自己的每秒傷害
  if (!mods.ignoreShield && shieldBlocks(e, mods.from)) {
    emitFx({ k: 'block', x: Math.round(e.x + Math.cos(e.a) * e.r), y: Math.round(e.y + Math.sin(e.a) * e.r) });
    if (mods.breakShield) { e.stun = mods.stun || 1; e.st = 'move'; e.t = 0; emitFx({ k: 'guardbreak', x: Math.round(e.x), y: Math.round(e.y) }); }
    return 0;
  }
  const str = P && P.str > 0 && !mods.noStr ? P.str : 0;
  const vul = e.vuln > 0 ? S.vuln.mul : 1, open = e.open > 0 ? ENEMIES[e.type].openMul : 1;   // open：巨角甲蟲撞牆殼打開
  const might = P && base > 0 && !mods.noStr ? gemStats(slot).str : 0;   // 力量寶石：常駐、每一下 +1（不像力量層數會消失）
  const gap = base > 0 && !mods.shared ? critGap(e, slot, mods.grp) : null, crit = gap ? CFG.CRIT.mul : 1;   // 波及（帶電分出去、碎冰）不算「被打到那一下」
  const dmg = (base + str * S.str.per + might) * vul * open * crit;
  if (dmg > 0) {
    e.hp -= dmg; e.flash = 0.1; e.taken = (e.taken || 0) + dmg;
    if (st) { st.dmg += dmg; critStat(st, dmg, gap); }
    // 隊友加成：別人上的易傷、別人給的力量，多打出來的那部分記在他名下（slot 0＝不是玩家打的，例如爆屍炸到別的蟲，不算幫誰）
    if (e.dummy) dummyHit(e, slot, dmg, mods.from);
    else if (vul > 1 && slot && e.vulnBy && e.vulnBy !== slot && W.stats[e.vulnBy]) W.stats[e.vulnBy].assist += dmg - dmg / vul;
    if (str && !e.dummy && P.strBy && P.strBy !== slot && W.stats[P.strBy]) W.stats[P.strBy].assist += str * S.str.per * vul;
    emitFx({ k: 'num', id: e.id, x: Math.round(e.x + rand(-10, 10)), y: Math.round(e.y - e.r), v: Math.round(dmg), c: vul > 1 ? '#ffb14a' : '#ffffff', big: mods.heavy || mods.big ? 1 : 0, g: mods.grp ? 1 : 0, cr: gap ? 1 : 0 });   // g：黃的一組（畫面合成一個數字、加底線）
  }
  if (mods.release && !mods.shared && RELEASE[mods.release].has(e)) RELEASE[mods.release].go(e, dmg, slot);
  if (mods.vuln) { e.vuln = Math.max(e.vuln, mods.vuln); e.vulnBy = slot; if (st) st.status.vuln++; }
  if (mods.weak) { e.weak = Math.max(e.weak, mods.weak); e.weakBy = slot; if (st) st.status.weak++; }
  if (mods.poison) { e.poison += mods.poison; e.poisonBy = slot; if (st) st.status.poison += mods.poison; }
  if (mods.shock) { e.shock = Math.max(e.shock || 0, mods.shock); e.shockBy = slot; if (st) st.status.shock++; }
  // 帶電：這一下的傷害分一部分給身邊也帶電的怪（分出去的不再分）
  if (dmg > 0 && e.shock > 0 && !mods.shared) {
    const K = S.shock;
    for (const o of roomFoes(e)) {
      if (o === e || o.dead || o.hp <= 0 || !(o.shock > 0) || dist(o, e) > K.r + o.r) continue;
      emitFx({ k: 'zap', x0: Math.round(e.x), y0: Math.round(e.y), x1: Math.round(o.x), y1: Math.round(o.y) });
      hitEnemy(o, dmg * K.share, slot, SPLASH);
    }
  }
  if (mods.chill && !(e.frozen > 0)) {
    const C = S.chill;
    e.chill = Math.min(C.max, (e.chill || 0) + mods.chill); e.chillT = 0;
    if (st) st.status.chill += mods.chill;
    if (!boss && e.chill >= C.max) { e.chill = 0; e.frozen = C.freeze; e.stun = Math.max(e.stun, C.freeze); e.st = 'move'; e.t = 0; emitFx({ k: 'freeze', x: Math.round(e.x), y: Math.round(e.y) }); }
  }
  if (!boss) {
    if (mods.stun) { e.stun = Math.max(e.stun, mods.stun); e.st = 'move'; e.t = 0; }
    if (mods.kb && mods.from) knockBack(e, mods.kb, mods.from, mods.kbA);
    if (mods.wallDmg) e.slam = { t: CFG.CARD.slamT, by: slot, dmg: mods.wallDmg, stun: mods.wallStun, pile: mods.pile };
  }
  checkDeath(e);
  return dmg;
}
// 一個破綻每人只爆 perOpen 下（打完就要等下一個破綻：大招排到破綻上才划算）；黃的一組同一下出，整組算一下。記號照畫（隊友還能用）
function critGap(e, slot, grp) {
  const gap = gapOf(e); if (!gap) return null;
  const U = e.critUsed = e.critUsed || {}, u = U[slot] = U[slot] || { n: 0, g: null };
  if (grp && u.g === grp) return gap;
  if (u.n >= CFG.CRIT.perOpen) return null;
  u.n++; u.g = grp || null;
  return gap;
}
// 爆擊統計（smoke 印）：一般房／王戰分開，all＝全部傷害、crit＝爆擊那幾下的傷害、src＝照破綻來源
function critStat(st, dmg, gap) {
  const c = st.crit[W.boss ? 'boss' : 'room'];
  c.all += dmg;
  if (gap) { c.crit += dmg; c.src[gap.src] = (c.src[gap.src] || 0) + dmg; }
}
// 放掉弱化（特性 放電／擴散／碎冰）：打中身上有那種弱化的怪，用掉它、換成一個動作；波及的傷害不再觸發（shared）
const SPLASH = { shared: 1, noStr: 1, ignoreShield: 1 };
// 擊退：從 from 往外推（kbA：照這個方向推）
function knockBack(e, kb, from, kbA) { const a = kbA != null ? kbA : angTo(from, e); e.kx += Math.cos(a) * kb; e.ky += Math.sin(a) * kb; }
// 吸引（強化）吸到哪：形狀表的 mid（一圈在自己身上、砸前面的在圓心），沒寫的在範圍前段（碰到牆就近一點）
const pullAt = (o, def, a) => { if (SHAPE_SIM[def.shape].mid) return SHAPE_SIM[def.shape].mid(o, def, a); const r = Math.min(def.range * 0.6, lenOf(o, def, a)); return { x: o.x + Math.cos(a) * r, y: o.y + Math.sin(a) * r }; };
// 照剩下的時間往點上拉，時間到剛好拉到（疊在一起的由 separate 推開）
function pullStep(e, dt) {
  const q = e.pull, k = Math.min(1, dt / Math.max(dt, q.t));
  e.x += (q.x - e.x) * k; e.y += (q.y - e.y) * k; q.t -= dt;
  if (q.t <= 0) e.pull = null;
}
// 黃的一組打到同一隻怪加起來（畫面合成一個數字；smoke.js 看最大的一個）
function groupDmg(p, g, e, v) {
  const st = W.stats[p.slot]; if (!st || !(v > 0)) return;
  if (st.yg !== g) { st.yg = g; st.ysum = {}; }
  st.ysum[e.id] = (st.ysum[e.id] || 0) + v; st.ymax = Math.max(st.ymax || 0, st.ysum[e.id]);
}
const foesNear = (e, R) => roomFoes(e).filter(o => o !== e && !o.dead && o.hp > 0 && dist(o, e) <= R + o.r);
const RELEASE = {
  shock: { has: e => e.shock > 0, go(e, dmg, slot) {
    const got = foesNear(e, CFG.CARD.dischargeR).filter(o => o.shock > 0); e.shock = 0;
    for (const o of got) { o.shock = 0; emitFx({ k: 'zap', x0: Math.round(e.x), y0: Math.round(e.y), x1: Math.round(o.x), y1: Math.round(o.y) }); hitEnemy(o, dmg, slot, SPLASH); }
  } },
  poison: { has: e => e.poison > 1, go(e, dmg, slot) {
    const half = Math.floor(e.poison / 2); e.poison -= half;
    for (const o of foesNear(e, CFG.CARD.spreadR)) { o.poison += half; o.poisonBy = slot; }
    emitFx({ k: 'spread', x: Math.round(e.x), y: Math.round(e.y), r: CFG.CARD.spreadR });
  } },
  chill: { has: e => e.chill > 0 || e.frozen > 0, go(e, dmg, slot) {
    const n = e.frozen > 0 ? S.chill.max : e.chill; e.chill = 0;
    if (e.frozen > 0) { e.frozen = 0; e.stun = 0; }
    emitFx({ k: 'shatter', x: Math.round(e.x), y: Math.round(e.y), r: CFG.CARD.shatterR });
    for (const o of [e, ...foesNear(e, CFG.CARD.shatterR)]) hitEnemy(o, n * CFG.CARD.shatterPer, slot, SPLASH);
  } },
};
// 撞牆：被衝撞推出去的怪撞到牆、柱子（連環撞：別的怪）；王推不動，直接當撞上去
function slamHit(e, dmg, stun, by) {
  emitFx({ k: 'wallslam', x: Math.round(e.x), y: Math.round(e.y) });
  return hitEnemy(e, dmg, by, { stun, heavy: 1, ignoreShield: 1 });
}
// hitWall：{ x, y } 哪個方向撞到牆。s.land：右鍵拋出去的，撞到或停下來就落地（rmbSmash）；s.go：撞完繼續飛（got 撞過的不再撞）；s.chain：撞死了右鍵馬上好
function slamCheck(e, hitWall, dt) {
  const s = e.slam;
  if (!s) return;
  s.t -= dt;
  const fast = Math.hypot(e.kx, e.ky) > CFG.CARD.slamV, list = e.dummy ? dummiesIn(e.room) : W.enemies;
  const other = s.pile && fast ? list.find(o => o !== e && !o.dead && !(o.spawnT > 0) && !(s.grp && o.slam && o.slam.grp === s.grp) && !(s.got && s.got.includes(o.id)) && dist(o, e) < o.r + e.r + 2) : null;
  if (fast && (hitWall || e.bumped || other)) {
    if (s.go) { slamGo(e, s, other, hitWall); return; }
    e.slam = null; e.kx = e.ky = 0;
    if (s.land) { rmbLand(e, s, other, hitWall); return; }
    for (const q of other ? [e, other] : [e]) slamHit(q, s.dmg, s.stun, s.by);
  } else if (s.t <= 0 || (s.land && !fast)) { e.slam = null; if (s.land) rmbLand(e, s, null, null); }
}
function slamGo(e, s, other, wall) {
  if (other) s.got.push(other.id);
  if (wall) { if (wall.x) e.kx *= -0.7; if (wall.y) e.ky *= -0.7; } else if (!other) { e.kx *= -0.7; e.ky *= -0.7; }
  for (const q of other ? [e, other] : [e]) { const h = q.hp; if (slamHit(q, s.dmg, s.stun, s.by) >= h && s.chain) rmbReady(s.by, q); }
}
// 飛出去：撞到牆、別隻怪兩邊都受傷（擊飛強化、右鍵落地後）；slam 照 slamCheck
function launchFoe(e, a, slam) {
  const B = CFG.BOOST;
  e.kx = Math.cos(a) * B.flyV; e.ky = Math.sin(a) * B.flyV; e.pull = null;
  e.stun = Math.max(e.stun, B.flyStun); e.st = 'move'; e.t = 0;
  e.slam = Object.assign({ t: CFG.CARD.slamT, stun: B.slamStun, pile: 1 }, slam);
}
// 房主過幾秒再做的事（右鍵落地的再一次、裂地）：只在房主跑，換房間清掉
const job = (t, go) => W.jobs.push({ t, go });
function runJobs(dt) {
  if (!W.jobs.length) return;
  const due = W.jobs.filter(j => (j.t -= dt) <= 0);
  if (!due.length) return;
  W.jobs = W.jobs.filter(j => j.t > 0);
  for (const j of due) j.go();
}
// 連拋（右鍵升級）：拋出去的撞死了，右鍵冷卻在那個人自己電腦，叫它歸零（OWN_FX.reap）
function rmbReady(slot, e) { const p = playerBySlot(slot); if (p) p.cd = 0; emitFx({ k: 'reap', s: slot, x: Math.round(e.x), y: Math.round(e.y) }); }
// 掘墓人以外的右鍵（CFG.BOOST.burst）：先吸 → 再一次每下 → 裂地 → 炸飛；護身給自己護甲。吸來的這一下打不到（跟鏟起一樣）
function rmbBurst(p, R0, P, a) {
  const K = CFG.BOOST, B = R0.bst, R = K.burst.r * (1 + B.big), dmg = K.burst.dmg[R0.kind] * (K.rmbMul[p.char] || 1), slot = p.slot, at = { x: Math.round(P.x), y: Math.round(P.y) };
  const grp = W.gseq = (W.gseq || 0) + 1, from = new Map(), live = o => !!o && !o.dead && o.hp > 0, foes = () => foesOf(p);
  if (B.guard) p.armor = Math.min(S.armor.max, p.armor + B.guard);
  if (!(B.pull || B.again || B.quake || B.fly)) return;
  if (B.pull) {
    for (const o of foes()) if (o !== W.boss && !o.held && !(o.buried > 0) && dist(o, P) < B.pull + o.r) { from.set(o, dist(o, P)); o.pull = { x: P.x, y: P.y, t: K.landPullT }; }
    emitFx(Object.assign({ k: 'pull', s: slot, r: B.pull, t: K.landPullT }, at));
  }
  const within = o => live(o) && Math.max(dist(o, P), from.get(o) || 0) < R + o.r, t0 = B.pull ? K.landPullT : 0;
  const hit = v => { for (const o of foes()) if (within(o)) hitEnemy(o, v, slot, { vuln: B.vuln, heavy: 1, ignoreShield: 1, grp }); };
  for (let i = 1; i <= B.again; i++) job(t0 + K.hop * i, () => { emitFx(Object.assign({ k: 'land', r: Math.round(R) }, at)); hit(dmg * K.again); });
  if (B.quake) { emitFx(Object.assign({ k: 'crack', r: Math.round(R), t: K.quakeT }, at)); job(t0 + K.quakeT, () => { emitFx(Object.assign({ k: 'land', r: Math.round(R), c: 1 }, at)); hit(dmg * B.quake); }); }
  if (B.fly) job(t0 + K.hop * B.again + 0.001, () => { emitFx(Object.assign({ k: 'land', r: Math.round(R) }, at));
    for (const o of foes()) if (within(o)) { if (o === W.boss) hitEnemy(o, dmg * B.fly, slot, { heavy: 1, ignoreShield: 1 }); else if (!o.held) launchFoe(o, Math.hypot(o.x - P.x, o.y - P.y) > 1 ? angTo(P, o) : a, { by: slot, dmg: Math.round(dmg * B.fly), grp }); } });
}
function rmbLand(e, s, other, wall) {
  const p = playerBySlot(s.by), R0 = p && moveDef(p, s.land.key);
  if (R0) rmbSmash(p, R0, e, { x: e.x, y: e.y }, other, wall, s.land.a, 0);
}
// 右鍵吃到的強化（招式牌＋強化牌，R0.bst）：落地（或撬王 pin）時 先吸 → 砸 → 再一次每下 → 裂地每下各炸 → 最後才飛走；吸來的照原本的距離算，這一下打不到
function rmbSmash(p, R0, e, P, other, wall, a, pin) {
  const K = CFG.BOOST, B = R0.bst, big = B.big, R = big ? K.landR * (1 + big) : 0, RQ = K.landR * (1 + big), dmg = pin ? R0.pryDmg : R0.wallDmg, slot = p.slot;
  const first = [], from = new Map(), grp = W.gseq = (W.gseq || 0) + 1, at = { x: Math.round(P.x), y: Math.round(P.y) };
  const live = o => !!o && !o.dead && o.hp > 0;
  if (B.pull && !pin) {
    for (const o of roomFoes(e)) if (o !== e && o !== W.boss && !o.held && !(o.buried > 0) && dist(o, P) < B.pull + o.r) { from.set(o, dist(o, P)); o.pull = { x: P.x, y: P.y, t: K.landPullT }; }
    emitFx(Object.assign({ k: 'pull', s: slot, r: B.pull, t: K.landPullT }, at));
  }
  const within = (o, r) => live(o) && Math.max(dist(o, P), from.get(o) || 0) < r + o.r;
  const hit = (o, v, stun) => { const h = o.hp; if (hitEnemy(o, v, slot, { stun, vuln: B.vuln, heavy: 1, ignoreShield: 1 }) >= h && R0.chainUp && !pin) rmbReady(slot, o); };
  const beat = (k, i) => {
    const vs = new Set(roomFoes(e).filter(o => o !== e && !o.held && within(o, R || e.r + 6)));
    if (!i && live(other)) vs.add(other);
    if (i || pin || other || wall || vs.size) {   // 第一下什麼都沒碰到就只是落地，沒傷害
      vs.add(e);
      emitFx(Object.assign({ k: i ? 'land' : 'wallslam', r: R || e.r + 10 }, at));
      for (const o of vs) { if (!live(o)) continue; hit(o, dmg * k, pin ? 0 : R0.wallStun); if (!i && o !== e) first.push(o); }
    }
    if (B.quake) {
      emitFx(Object.assign({ k: 'crack', r: Math.round(RQ), t: K.quakeT }, at));
      job(K.quakeT, () => { emitFx(Object.assign({ k: 'land', r: Math.round(RQ), c: 1 }, at)); for (const o of roomFoes(e)) if (within(o, RQ)) hit(o, dmg * k * B.quake, 0); });
    }
  };
  beat(1, 0);
  for (let i = 1; i <= B.again; i++) job(K.hop * i, () => beat(K.again, i));
  if (B.again && !pin) e.stun = Math.max(e.stun, K.hop * B.again + 0.3);
  job(K.hop * B.again + (B.quake ? K.quakeT : 0) + 0.001, () => {
    if (pin) { if (B.fly) hit(e, dmg * B.fly, 0); return; }
    if (B.fly && live(e)) { let b = a; if (wall && wall.x) b = Math.PI - b; if (wall && wall.y) b = -b; launchFoe(e, b, { by: slot, dmg: Math.round(dmg * B.fly), go: 1, got: first.map(o => o.id), grp, chain: R0.chainUp }); }
    if (R0.pushUp) for (const o of first) if (live(o) && o !== W.boss && !o.held) launchFoe(o, a, { by: slot, dmg, grp, chain: R0.chainUp });
  });
}
function checkDeath(e) {
  if (e.hp > 0 || e.dead || e === W.boss) return;
  if (e.dummy) return dummyReset(e);
  e.dead = true;
  if (e.xp) gainXp(e.xp);
  for (const m of W.enemies) if (m.from === e.id && !m.dead) { m.hp = 0; checkDeath(m); }   // 精英死了，牠生的一起死
  emitFx({ k: 'die', x: Math.round(e.x), y: Math.round(e.y), big: e.r > 14 ? 1 : 0 });
}

const passiveOf = p => CHARS[p.char].passive || {};
function hurtPlayer(p, dmg, src) {
  if (!p || p.down || p.gone) return false;
  // 架勢（出招方式）：擺架勢時被打到 → 不扣血、馬上反擊（房主這邊的角色直接改；隊友的角色由他的電腦收到 counter 事件再做，OWN_FX）
  if (p.stance) {
    if (p.act && p.act.kind === 'stance') p.act.hit = 1;
    if (!(W.t - (p.cntT || -9) < 0.5)) { p.cntT = W.t; emitFx({ k: 'counter', s: p.slot, x: Math.round(p.x), y: Math.round(p.y) }); }
    return false;
  }
  if (p.inv > 0 || p.dInv > 0) return false;
  if (p.exposeT > W.t) dmg *= CFG.CARD.exposeMul;   // 空門（代價）
  if (src && src.weak > 0) dmg *= S.weak.mul;
  dmg *= passiveOf(p).hurtMul || 1;   // 守墓騎士（被動）
  const held = p.hold && enemyById(p.hold);
  if (held && held.held) dmg *= passiveOf(p).holdHurt || 1;   // 掘墓人（被動）
  if (p.charging) dmg *= passiveOf(p).chargeHurt || 1;   // 葬劍士（被動）
  if (W.zones.some(z => dist(z, p) < z.r)) dmg *= CFG.CARD.zoneCut;   // 站在聖域裡
  dmg *= haste(gemStats(p.slot).def + guardNear(p));   // 防禦寶石、附近隊友的隊友防禦寶石：×100/(100+防禦)
  const absorbed = Math.min(p.armor, dmg), GF = gemStats(p.slot).fx, GK = CFG.GEM.combo;
  p.armor -= absorbed; dmg -= absorbed;
  if (absorbed > 0 && p.armor <= 0 && GF.armorStr) giveStr(p, 1, p.slot);   // 合成（防禦＋傷害）：護甲被打光那一下力量 +1 層
  if (GF.hurtCd && !(p.hurtCdT > W.t)) { p.hurtCdT = W.t + GK.rmbHurtEvery; giveTo(p, p, 'cd', GK.rmbHurtCd); }   // 合成（防禦＋右鍵）
  p.hp -= dmg; p.inv = CFG.PLAYER.hitInv;
  W.stats[p.slot].taken += dmg;
  emitFx({ k: 'hurt', s: p.slot, x: Math.round(p.x), y: Math.round(p.y), v: Math.round(dmg), arm: absorbed > 0 ? 1 : 0 });
  onMyHurt(p);   // 隊友的角色：他的電腦收到 hurt 事件再做一次（OWN_FX）
  if (p.hp <= 0) {
    p.hp = 0; p.down = true; p.rev = 0; p.act = null; W.stats[p.slot].downs++;
    emitFx({ k: 'down', s: p.slot, x: Math.round(p.x), y: Math.round(p.y) });
    // 合成：自己倒地 → 附近隊友 +護甲（防禦＋幫隊友）；隊友倒地 → 附近有（傷害＋幫隊友）的人力量 +層
    for (const q of alivePlayers()) {
      if (q === p || q.room !== p.room || dist(q, p) > CFG.CARD.giftR) continue;
      if (GF.downArmor) q.armor = Math.min(S.armor.max, (q.armor || 0) + GK.downArmor);
      if (gemStats(q.slot).fx.mateStr) giveStr(q, GK.mateDownStr, q.slot);
    }
  }
  return true;
}

// 推開玩家：隊友的角色在他自己的電腦上動，所以發事件給他
function pushPlayer(p, fx, fy, speed) {
  const a = Math.atan2(p.y - fy, p.x - fx), vx = Math.cos(a) * speed, vy = Math.sin(a) * speed;
  p.kx += vx; p.ky += vy;
  emitFx({ k: 'push', s: p.slot, vx: Math.round(vx), vy: Math.round(vy) });
}

// 給隊友的東西（特性接力、充能）：新增一種只加一行；右鍵本來就有的（力量、護甲＝戰吼）不放這裡
//   give(隊友, 給的人) 回傳畫面上寫的字；own：這個東西在隊友自己電腦算（連擊、右鍵冷卻），要照 OWN_FX.gift 改
const GIFTS = {
  chain: { own: 1, give: q => { q.chain = Math.min(CFG.CARD.chainMax, (q.chain || 0) + 1); return `連擊 ${q.chain}`; } },
  cdclear: { own: 1, give: q => { q.cd = 0; return '右鍵冷卻清掉'; } },
  cd: { own: 1, give: (q, by, v) => { q.cd = Math.max(0, (q.cd || 0) - v); return `右鍵 -${+v.toFixed(1)} 秒`; } },   // 充能寶石：給隊友；回氣寶石：給自己（v：少幾秒）
};
// ---------- 牌的效果（牌的底層：docs/開發規定.md「牌的底層」）----------
//   流程只在固定的時間點跑掛在牌上的效果（招式的 fx：出招方式、牌自己的 fx、特性，照這個順序），不認得任何一張牌。時間點：
//     prep      準備動作（蓄力、架勢）：{ kind, dur(def), done(act), key(act) 出手的代號, begin?(p, def), root? }
//     play      開始出這一下（自己電腦；會動人、無敵的放這裡；黃的一組每張都跑）
//     start     打出去那一刻、算打中誰之前（自己電腦；黃的一組照「先存、先上狀態」的順序一張一張跑，連擊這類用掉的放這裡）
//     cast      算打中誰之前，丟的、搭箭也會跑（自己電腦；ev.stop＝不打）   hit  算完打中誰（ev.ids）
//     bonus     房主扣血前（ev.bonus 加傷害）               host  房主扣完血（ev.got 打中的；主刀才有）
//     show      牌上顯示的傷害（ev.add；下一張才算，要跟 bonus／連擊實際加的一樣）
//     played    房主收到「翻了這張」                         apply(p, m, def) 房主收到這個效果自己的訊息（report { k: 'fx', f, key, … }）
//   ev：{ p 玩家, def 招式, key 代號, a 方向, o 出手的點, local 主刀, cb 用掉的連擊, ids, got, act }
//   自己電腦算的效果改的是自己的角色；要動到別人的、房主的東西就 report 給 apply
const stepMove = (ev, dist) => { const T = ev.def.hitAt + 0.04; Object.assign(ev.act, { moveT: T, vx: Math.cos(ev.a) * dist / T, vy: Math.sin(ev.a) * dist / T }); return T; };
const say = (ev, k, more) => emitLocal(Object.assign({ k, s: ev.p.slot, x: Math.round(ev.o.x), y: Math.round(ev.o.y) }, more));
const CARD_FX = {
  // 出招方式
  hold: { prep: { kind: 'hold', dur: d => d.hold, done: act => !act.held || act.t >= act.dur,   // 放開或蓄滿；代號加 ~格數
    key: act => act.key.replace(/([!*^%<]*)$/, '~' + Math.min(4, Math.floor(act.t / act.dur * 4 + 1e-6)) + '$1') } },
  stance: { prep: { kind: 'stance', root: 1, dur: d => d.stance, done: act => act.hit || act.t >= act.dur, key: act => act.key + (act.hit ? '%' : ''),   // 被打到就反擊（代號加 %）
    begin: (p, d) => { p.dInv = Math.max(p.dInv, d.stance); } } },
  lunge: { play(ev) { ev.p.dInv = Math.max(ev.p.dInv, stepMove(ev, ev.def.step)); } },   // 突進：衝的時候不會受傷
  parry: { play(ev) { ev.p.dInv = Math.max(ev.p.dInv, ev.def.parry); } },
  expose: { play: ev => say(ev, 'expose'), played(ev) { ev.p.exposeT = W.t + ev.def.expose; } },   // 空門：被打多扣（hurtPlayer）
  // 存起來的東西
  purge: { show(ev) { ev.noChain = 1; }, start(ev) { if (ev.p.chain > 0) { ev.p.chain = 0; say(ev, 'purge'); } } },   // 清空：存的連擊丟掉、不加傷害
  chain: { hit(ev) { const p = ev.p; if (!ev.local) return; p.chain = ev.ids.length ? Math.min(CFG.CARD.chainMax, p.chain + 1) : 0; if (ev.ids.length) emitLocal({ k: 'chain', s: p.slot, n: p.chain }); } },
  load: { hit(ev) { const p = ev.p; if (!ev.local || !ev.ids.length) return; p.load = Math.min(CFG.CARD.loadMax, (p.load || 0) + 1); emitLocal({ k: 'load', s: p.slot, n: p.load, x: Math.round(p.x), y: Math.round(p.y) }); } },
  nock: { play(ev) { const p = ev.p; p.nock = Math.min(CFG.CARD.nockMax, (p.nock || 0) + 1); emitLocal({ k: 'nock', s: p.slot, n: p.nock, x: Math.round(p.x), y: Math.round(p.y) }); },
    cast(ev) { ev.stop = 1; } },   // 搭箭：不射出去，箭存在弓上
  // 房主那邊的
  orb: { host: ev => dropOrbs(ev.p, ev.got) },
  plate: { host(ev) { ev.p.armor = Math.min(S.armor.max, ev.p.armor + CFG.CARD.plateArm); } },
  prime: { host(ev) { ev.p.prime = Math.min(CFG.CARD.primeMax, (ev.p.prime || 0) + 1); } },
  rally: { host: ev => giveNear(ev.p, ev.at, 'chain') },
  slam: { show(ev) { if (ev.p.armor > 0) { const v = Math.round(ev.p.armor * CFG.CARD.slamMul); ev.add += v; if (ev.why) ev.why.push(`護甲 +${v}`); } }, bonus(ev) {   // 甲擊：把護甲全部變成這一刀的傷害（打中才用掉）
    const p = ev.p; if (!(p.armor > 0)) return;
    const n = Math.round(p.armor * CFG.CARD.slamMul); p.armor = 0; ev.bonus += n;
    emitFx({ k: 'slam', s: p.slot, n, x: Math.round(p.x), y: Math.round(p.y) });
  } },
  // 在地上留東西、動到房主的東西
  stone: {   // 墓碑：線的盡頭
    cast(ev) { if (ev.local) report(ev.p, { k: 'fx', f: 'stone', key: ev.key, x: Math.round(ev.o.x + Math.cos(ev.a) * lenOf(ev.o, ev.def, ev.a)), y: Math.round(ev.o.y + Math.sin(ev.a) * lenOf(ev.o, ev.def, ev.a)) }); },
    apply(p, m, def) {
      const K = CFG.CARD;
      if (!Number.isFinite(m.x) || !Number.isFinite(m.y) || Math.hypot(m.x - p.x, m.y - p.y) > def.range + 200) return;
      const mine = W.stones.filter(s => s.slot === p.slot);
      if (mine.length >= K.stoneMax) W.stones = W.stones.filter(s => s !== mine[0]);
      W.stones.push(Object.assign({ id: nid(), slot: p.slot, rm: p.room, r: K.stoneR, t: 0, life: K.stoneLife }, clampTo(roomOf(p), m.x, m.y, K.stoneR)));
    } },
  sanctum: {   // 聖域：砸的地方留一片光
    cast(ev) { if (!ev.local) return; const c = shapeCenter(ev.o, ev.def, ev.a); report(ev.p, { k: 'fx', f: 'sanctum', key: ev.key, x: Math.round(c.x), y: Math.round(c.y) }); },
    apply(p, m, def) { W.zones.push(Object.assign({ id: nid(), slot: p.slot, r: def.range, t: 0, life: CFG.CARD.zoneLife }, clampTo(fightRoom(), +m.x || p.x, +m.y || p.y))); } },
  pit: {   // 挖坑：一個就在前面，好幾個就沿著直線平均排；每人最多 pitMax 個，多的把最舊的填掉
    hit(ev) {
      if (!ev.local) return;
      const { o, def, a } = ev, n = def.pit, L = lenOf(o, def, a);
      report(ev.p, { k: 'fx', f: 'pit', key: ev.key, pts: Array.from({ length: n }, (_, i) => { const d = n > 1 ? L * (i + 1) / n : Math.min(L, def.range * 0.75); return [Math.round(o.x + Math.cos(a) * d), Math.round(o.y + Math.sin(a) * d)]; }) });
    },
    apply(p, m, def) {
      const K = CFG.CARD;
      if (!Array.isArray(m.pts)) return;
      for (const pt of m.pts.slice(0, def.pit)) {
        if (!Array.isArray(pt) || Math.hypot(pt[0] - p.x, pt[1] - p.y) > def.range + 80) continue;
        const mine = W.pits.filter(q => q.slot === p.slot);
        if (mine.length >= K.pitMax) W.pits = W.pits.filter(q => q !== mine[0]);
        W.pits.push(Object.assign({ id: nid(), slot: p.slot, r: K.pitR, t: 0, life: K.pitLife }, clampTo(fightRoom(), +pt[0], +pt[1])));
      }
    } },
  smash: { hit(ev) {   // 砸地：鏟子上的怪砸在圓圈中間，放下來（不用再拋）
    const p = ev.p; if (!ev.local || !ev.held || p.recast.boss) return;
    const c = shapeCenter(ev.o, ev.def, ev.a); report(p, { k: 'drop', key: ev.key, x: Math.round(c.x), y: Math.round(c.y) }); p.recast = null;
  } },
  deflect: {   // 斬彈：子彈在房主那邊，叫房主砍
    hit(ev) { if (ev.local) report(ev.p, { k: 'fx', f: 'deflect', key: ev.key, a: +ev.a.toFixed(2) }); },
    apply(p, m, def) {
      const a = +m.a || 0;
      for (const b of W.eb) if (!b.dead && inShape(p, def, a, b)) { b.dead = true; W.stats[p.slot].cut = (W.stats[p.slot].cut || 0) + 1; emitFx({ k: 'block', x: Math.round(b.x), y: Math.round(b.y) }); }
      W.eb = W.eb.filter(b => !b.dead);
    } },
};
// 每一張都跑的（跑在牌自己的效果後面）：沒有連擊的牌出手就把存的連擊全部用掉（打空就浪費了）
const EVERY_FX = [
  { show(ev) { const v = !hasFx(ev.def, 'chain') && !ev.noChain ? chainDmg(ev.p.chain) : 0; ev.add += v; if (ev.why && v) ev.why.push(`連擊 +${v}`); },
    start(ev) { const p = ev.p; if (hasFx(ev.def, 'chain') || !(p.chain > 0)) return; ev.cb = p.chain; p.chain = 0; say(ev, 'chainGo', { n: ev.cb }); } },
];
function runFx(def, t, ev) {
  for (const f of def.fx || []) { const F = CARD_FX[f]; if (F && F[t]) F[t](ev); }   // 右鍵的招式沒有 fx
  for (const F of EVERY_FX) if (F[t]) F[t](ev);
}
// 給 at 旁邊的隊友一樣東西（GIFTS）：房主自己的角色、node 測試直接改；own 的別台電腦照 OWN_FX.gift 改
// 強化（招式牌＋強化牌）出招時要做的，跟 CARD_FX 一樣照時間點跑；v＝這招吃到的數字（def.bst，cards.js boostDef）。變大、快手、破甲、再一次直接改在招式的數字裡，不在這張表
//   自己電腦：play 開始出這一招、hit 這一刀（主刀、後面那幾段、裂地）打完（ev.ids 打中誰）、end 整招打完（回傳 true：自己推過了，不照擊退推）；tail 整招要多等幾秒才算打完
//   房主：apply 收到 report({ k: 'boost', f })、played 開始出、host 打中扣完血
const BOOST_FX = {
  // 吸引：準備動作的時候把附近的小怪吸到這一招要打的地方，準備動作還沒結束就吸完（pullStep）；王不動
  pull: {
    play(ev) { report(ev.p, { k: 'boost', f: 'pull', key: ev.key, a: +ev.a.toFixed(3), x: Math.round(ev.p.x), y: Math.round(ev.p.y) }); },
    apply(p, m, def, v) {
      const o = Object.assign({ room: p.room }, posOf(p, m)), c = pullAt(o, def, +m.a || 0), t = Math.max(1 / 60, def.hitAt * CFG.BOOST.pullT);
      for (const e of foesOf(p)) if (e !== W.boss && !e.held && !(e.buried > 0) && dist(e, c) < v + e.r) e.pull = { x: c.x, y: c.y, t };
      emitFx({ k: 'pull', s: p.slot, x: Math.round(c.x), y: Math.round(c.y), r: v, t: +t.toFixed(2) });
    },
  },
  // 裂地：打中的地方過一下再炸一次（判定在自己電腦，範圍定在現在這裡；代號加 .q，cards.js quakeDef）
  quake: {
    tail: () => CFG.BOOST.quakeT,
    hit({ p, key, a, ids, mv }) {
      if (!ids.length) return;
      const o = { x: p.x, y: p.y, r: p.r, room: p.room, slot: p.slot }, qk = key + '.q';
      p.later.push({ t: CFG.BOOST.quakeT, key: qk, a, o, mv, q: 1 });
      emitLocal({ k: 'act', s: p.slot, key: qk, a: +a.toFixed(2), x: Math.round(o.x), y: Math.round(o.y), at: 1 });   // 畫面：先畫裂痕，時間到畫爆開（render.js drawQuake）
    },
  },
  // 擊飛：整招打完，打中的往外飛，撞到牆、別隻怪兩邊都受傷（同一下飛出去的不互撞）；王推不動，直接受撞的傷害
  fly: {
    end({ p, key, ids, mv }) { report(p, { k: 'boost', f: 'fly', key, ids, x: mv.x, y: mv.y }); return true; },
    apply(p, m, def, v) {
      if (!Array.isArray(m.ids)) return;
      const B = CFG.BOOST, o = posOf(p, m), dmg = Math.round(def.dmg * v), grp = W.gseq = (W.gseq || 0) + 1;
      for (const id of m.ids.slice(0, 30)) {
        const e = enemyById(id);
        if (!e || e.dead || e.hp <= 0 || e.held || dist(e, o) > (def.range || 100) + e.r + 160) continue;
        if (e === W.boss) { hitEnemy(e, dmg, p.slot, { heavy: 1, ignoreShield: 1 }); continue; }
        launchFoe(e, angTo(o, e), { by: p.slot, dmg, grp });
      }
    },
  },
  // 護身：一招第一次打中給護甲（再一次的那幾下也算；裂地的代號沒有強化，不算）；played 記著這張牌還沒給
  guard: {
    played(ev) { ev.p.gdArm = ev.c; },
    host({ p, key }, v) { const x = KEY_RE.exec(key); if (x && x[1] === p.gdArm) { p.gdArm = null; p.armor = Math.min(S.armor.max, p.armor + v); } },
  },
};
function runBoost(def, t, ev) {
  const B = def && def.bst;
  let out = false;
  if (B) for (const f in BOOST_FX) if (B[f] && BOOST_FX[f][t]) out = BOOST_FX[f][t](ev, B[f]) || out;
  return out;
}
const boostTail = def => Math.max(0, ...Object.keys(BOOST_FX).map(f => (def.bst && def.bst[f] && BOOST_FX[f].tail ? BOOST_FX[f].tail() : 0)));
function giveNear(p, at, g, v) {
  for (const q of alivePlayers()) {
    if (q === p || q.room !== p.room || Math.hypot(q.x - at.x, q.y - at.y) > CFG.CARD.giftR) continue;
    giveTo(q, p, g, v);
  }
}
// 給一個人（房主改他的角色；隊友的右鍵冷卻在他自己電腦，收到 gift 事件再改：OWN_FX）
function giveTo(q, p, g, v) { const txt = GIFTS[g].give(q, p, v); emitFx({ k: 'gift', g, v, s: q.slot, by: p.slot, txt, x: Math.round(q.x), y: Math.round(q.y) }); }
// 光球：掉在被打中的怪旁邊，走過去撿才回血
function dropOrbs(p, got) {
  const K = CFG.CARD;
  for (const e of (got || []).slice(0, K.orbMax)) {
    if (W.orbs.filter(o => o.rm === p.room).length >= K.orbCap) break;
    const a = Math.random() * 6.28;
    W.orbs.push(Object.assign({ id: nid(), slot: p.slot, rm: p.room, t: 0 }, clampTo(fightRoom(), e.x + Math.cos(a) * e.r, e.y + Math.sin(a) * e.r, 20)));
  }
}
function healBy(q, v, by) {
  v = Math.min(q.maxhp - q.hp, v);
  if (v <= 0) return 0;
  q.hp += v; if (W.stats[by]) W.stats[by].heal += v;   // 結算算在驅魔神官身上
  emitFx({ k: 'heal', s: q.slot, v: Math.round(v), x: Math.round(q.x), y: Math.round(q.y) });
  return v;
}
// 撿光球（房主算）
function updateStones(dt) {
  for (const s of W.stones) {
    s.t += dt;
    if (!s.up && s.t >= 0) { s.up = 1; emitFx({ k: 'stone', x: Math.round(s.x), y: Math.round(s.y), rm: s.rm }); }
  }
  W.stones = W.stones.filter(s => s.t < s.life);
}
function updateOrbs(dt) {
  const K = CFG.CARD;
  for (const o of W.orbs) {
    o.t += dt;
    if (o.t > K.orbLife) { o.done = true; continue; }
    const q = alivePlayers().find(q => q.room === o.rm && q.hp < q.maxhp && Math.hypot(q.x - o.x, q.y - o.y) < K.orbPick + q.r);
    if (q) { o.done = true; healBy(q, K.orbHeal, o.slot); emitFx({ k: 'orb', s: q.slot, x: Math.round(o.x), y: Math.round(o.y) }); }
  }
  W.orbs = W.orbs.filter(o => !o.done);
}
// 連擊用掉時多打的傷害（cb＝用掉幾層；隊友送來的也照上限算）
const nearOrbs = (p, r) => W.orbs.filter(o => o.rm === p.room && Math.hypot(o.x - p.x, o.y - p.y) <= r);
const chainDmg = cb => Math.min(CFG.CARD.chainMax, Math.max(0, +cb || 0)) * CFG.CARD.chainDmg;
// 牌上顯示的傷害，要跟 hitEnemy 實際扣的一樣（易傷看目標，不算）
//   last 一輪最後一張；p 持有者；next 下一張（才算連擊、甲擊）
//   why：給的話把多出來的部分一條條放進去（牌上寫原因，不然數字跟說明對不起來）
function realDmg(c, last, p, next, why) {
  let d = cardDef(c);
  if (last && hasFx(d, 'heavyshot')) { d = heavyDef(d); if (why) why.push(`最後一張 ×${CFG.CARD.heavyMul}`); }
  if (!p) return d.dmg;
  const ev = { p, def: d, add: 0, why };
  if (next) runFx(d, 'show', ev);
  const str = p.str > 0 ? p.str * S.str.per : 0, might = d.dmg > 0 && Run.decks && Run.decks[p.slot] ? gemStats(p.slot).str : 0;
  if (why && str) why.push(`力量 +${str}`);
  if (why && might) why.push(`力量寶石 +${might}`);
  return d.dmg + ev.add + str + might;
}
// 力量：所有給力量的地方都走 giveStr。每次拿到的層數各自計時（strL：[{ n, t }]），到時間只扣那一次的；
//   p.str＝加總、p.strT＝最早掉的那一次還剩幾秒（同步、畫倒數條用）、strBy＝最近一次給的人
function giveStr(p, n, by) {
  if (!(n > 0)) return;
  (p.strL = p.strL || []).push({ n, t: S.str.dur }); p.strBy = by; syncStr(p);
  if (W.stats[by]) W.stats[by].status.str += n;
}
function syncStr(p) {
  p.str = p.strL.reduce((a, L) => a + L.n, 0); p.strT = p.strL.length ? Math.min(...p.strL.map(L => L.t)) : 0;
  if (!p.str) p.strBy = 0;
}

// ---------- 套用玩家的招（房主） ----------
// m = { k: 'hit', key, ids, a, cb? } | { k: 'lob', key, tx, ty, cb? }（cb：這一刀用掉幾層連擊） | { k: 'play', key } | { k: 'boost', f, key, … }（強化：BOOST_FX） | { k: 'detonate' } | { k: 'roar' }（衝撞停下的戰吼） | { k: 'repair' } | { k: 'dash' }
//   | { k: 'door', d, x, y } | { k: 'crack', x, y } | { k: 'down', x, y }（走進門、打開裂牆、跳進往下一層的洞；帶著自己電腦上的位置）
const posOf = (p, m) => (m && Number.isFinite(m.x) && Number.isFinite(m.y) ? { x: m.x, y: m.y } : p);
const ACT_APPLY = {
  hit(p, m) {
    const def = moveDef(p, m.key);
    if (!def || !Array.isArray(m.ids)) return;
    const a = +m.a || 0, o = p;
    // 突進斬從背後看是從起點砍過來的：骷髏盾兵照起點判斷擋不擋
    const from = def.dist && !def.push ? { x: p.x - Math.cos(a) * def.dist, y: p.y - Math.sin(a) * def.dist } : o;
    const main = !/\.[pq]/.test(m.key), got = m.ids.slice(0, 30).map(enemyById).filter(e => e && dist(e, o) <= (def.range || def.dist || 100) + e.r + 160);   // 太遠的不算（隊友畫面和房主差太多）
    if (!got.length) return;
    const ev = { p, def, at: o, got, bonus: 0 };
    if (main) runFx(def, 'bonus', ev);   // 扣血前加的傷害（甲擊）
    // ly：打完一輪存的黃（黃的一組每張加傷害，加在牌的倍率後面）；nk：黃的一組，擊退等整組打完（ACT_APPLY.kb）
    const extra = chainDmg(m.cb) + ev.bonus + (main ? clamp(+m.ly || 0, 0, CFG.LAP.yellowMax) * CFG.LAP.yellow : 0);
    for (const e of got) {
      const v = hitEnemy(e, def.dmg + extra, p.slot, Object.assign({ from }, def, extra ? { big: 1 } : null, def.push ? { kbA: a } : null, m.nk ? { kb: 0 } : null, m.g ? { grp: m.g } : null, m.fin ? { big: 1 } : null));   // fin：一招最後一下（數字大一級）；grp：黃的一組的代號（同一組算同一下爆擊）
      if (def.wallDmg && e === W.boss) slamHit(e, def.wallDmg, 0, p.slot);
      if (m.g) groupDmg(p, m.g, e, v);
    }
    if (String(m.key).startsWith('rmb') && def.reap && got.some(e => e.dead)) { p.cd = 0; emitFx({ k: 'reap', s: p.slot, x: Math.round(p.x), y: Math.round(p.y) }); }
    if (main) runFx(def, 'host', ev);
    runBoost(def, 'host', { p, def, key: String(m.key), got });
    // 寶石（打中時）：回氣＝自己右鍵冷卻少、充能＝附近隊友右鍵冷卻少（每一刀算一次，後面那幾段不算）
    const G = main && !String(m.key).startsWith('rmb') ? gemStats(p.slot) : null;
    if (G && G.regen) giveTo(p, p, 'cd', G.regen);
    if (G && G.charge) giveNear(p, o, 'cd', G.charge);
    if (String(m.key).startsWith('rmb') && gemStats(p.slot).fx.rmbStr) giveStr(p, Math.min(CFG.GEM.combo.rmbStrMax, got.length), p.slot);   // 合成（傷害＋右鍵）
  },
  // 黃的一組打完：每隻怪吃組裡擊退最大的那張（hits：[[怪, 代號, 方向]]）
  kb(p, m) {
    if (!Array.isArray(m.hits)) return;
    for (const [id, key, a] of m.hits.slice(0, 30)) {
      const def = moveDef(p, key), e = enemyById(id);
      if (!def || !def.kb || !e || e === W.boss || e.dead) continue;
      knockBack(e, def.kb, p, def.push ? +a || 0 : null);
    }
  },
  lob(p, m) {
    const L = moveDef(p, m.key);
    if (!L || !SHAPE_SIM[L.shape].thrown) return;
    const tx = +m.tx || p.x, ty = +m.ty || p.y, d = Math.hypot(tx - p.x, ty - p.y), k = d > L.range ? L.range / d : 1;
    const at = lobLand(p, p.x + (tx - p.x) * k, p.y + (ty - p.y) * k);
    W.lobs.push({ id: nid(), slot: p.slot, key: m.key, cb: +m.cb || 0, x0: p.x, y0: p.y, x1: at.x, y1: at.y, t: 0, dur: L.fly, fz: L.fuse || 0 });   // fz：埋設，落地後幾秒才炸
  },
  drop(p, m) {
    const e = enemyById(p.hold);
    if (!e || !e.held || e.held.by !== p.slot || e.held.pin) return;
    p.hold = null; e.held = null;
    Object.assign(e, clampTo(e.dummy ? Run.rooms[e.room] : fightRoom(), +m.x || e.x, +m.y || e.y, e.r));
    e.stun = Math.max(e.stun, 0.6); e.st = 'move'; e.t = 0;
  },
  // 鏟起：小怪卡在鏟子上（e.held），王、精英插進去（e.held.pin）；p.hold 記著鏟到誰（受傷減免、拋的時候找牠）
  scoop(p, m) {
    const R0 = moveDef(p, m.key), e = enemyById(m.id);
    if (!R0 || R0.kind !== 'scoop' || !e || e.dead || e.held || dist(e, p) > R0.reach + e.r + p.r + 60) return;
    p.hold = e.id;
    if (R0.bst && R0.bst.guard) p.armor = Math.min(S.armor.max, p.armor + R0.bst.guard);   // 護身（強化）
    e.held = { by: p.slot, t: 0, life: R0.hold + 0.5, pin: e === W.boss || ENEMIES[e.type].elite ? 1 : 0 };   // 王、精英拿不起來：插進去撬
    if (e.held.pin) return;
    e.kx = e.ky = 0; e.slam = null;
    hitEnemy(e, R0.dmg, p.slot, { ignoreShield: 1, stun: R0.hold + 0.5 });
  },
  fling(p, m) {
    const R0 = moveDef(p, m.key), e = enemyById(p.hold);
    p.hold = null;
    if (!R0 || !e || !e.held || e.held.by !== p.slot) return;
    const pin = e.held.pin;
    e.held = null;
    const a = Math.atan2((+m.ty || e.y) - p.y, (+m.tx || e.x) - p.x), B = R0.bst;
    if (pin) {
      if (m.soft) return;
      if (!B) { hitEnemy(e, R0.pryDmg, p.slot, { heavy: 1, ignoreShield: 1 }); emitFx({ k: 'wallslam', x: Math.round(e.x), y: Math.round(e.y) }); return; }
      rmbSmash(p, R0, e, { x: e.x, y: e.y }, null, null, a, 1);
      if (R0.flipUp && !(p.flipAt > W.t)) {   // 撬翻（右鍵升級）：王停住
        const K = CFG.BOOST; p.flipAt = W.t + K.flipCd;
        if (e === W.boss) e.stopT = K.flipT; else e.stun = Math.max(e.stun, K.flipT);
        emitFx({ k: 'stop', x: Math.round(e.x), y: Math.round(e.y) });
      }
      return;
    }
    e.stun = Math.max(0.4, R0.wallStun * 0.5);
    hitEnemy(e, 0, p.slot, { from: p, kb: R0.kb * (B && B.fly ? CFG.BOOST.rmbFly : 1), kbA: a, wallDmg: R0.wallDmg, wallStun: R0.wallStun, pile: 1, ignoreShield: 1 });
    if (B && e.slam) e.slam.land = { key: m.key, a };
  },
  // 結束這局（Esc 選單）：只有房主能按（slot 1 是房主）
  quit(p) { if (p.slot === 1) endFight(false); },
  // 紅水瓶：滿血不喝（不浪費）
  potion(p) {
    if (!(Run.potions[p.slot] > 0) || p.hp >= p.maxhp) return;
    Run.potions[p.slot]--;
    healBy(p, p.maxhp * CFG.RUN.potion.heal, -1);
    Run.changed();
  },
  // 聖域：砸的地方留一片光（只能在打架那間裡面）
  // 翻了哪張牌（統計：每種牌翻到幾次）
  play(p, m) {
    const x = KEY_RE.exec(String(m.key)), c = x && findCard(p.slot, +x[1]);
    if (c && CARDS[c.id]) { const P = W.stats[p.slot].played; P[c.id] = (P[c.id] || 0) + 1; }
    const d = moveDef(p, String(m.key));
    if (d) runFx(d, 'played', { p, def: d });
    runBoost(d, 'played', { p, def: d, c: x && x[1] });
  },
  // 強化要房主做的（吸引、擊飛）：照 BOOST_FX[f].apply；這招沒吃到這個強化就不收
  boost(p, m) {
    const def = moveDef(p, String(m.key)), F = Object.prototype.hasOwnProperty.call(BOOST_FX, m.f) && BOOST_FX[m.f], v = def && def.bst && def.bst[m.f];
    if (F && F.apply && v) F.apply(p, m, def, v);
  },
  // 牌的效果要房主做的（墓碑、挖坑、聖域、斬彈）：照 CARD_FX[f].apply；這張牌沒有這個效果就不收
  fx(p, m) {
    const def = moveDef(p, m.key), F = CARD_FX[m.f];
    if (!def || !F || !F.apply || !hasFx(def, m.f)) return;
    F.apply(p, m, def);
  },
  detonate(p) {
    // 蓄爆（特性）：存的層數讓這次每層毒多打，用完歸零
    const D = moveDef(p, 'rmb'), r = D.r, got = foesOf(p).filter(e => e.poison > 0 && dist(e, p) <= r), per = D.per + (p.prime || 0) * CFG.CARD.primePer;
    p.prime = 0;
    emitFx({ k: 'detonate', x: Math.round(p.x), y: Math.round(p.y), r: Math.round(r), rm: p.room });
    for (const e of got) {
      const n = e.poison; e.poison = D.linger ? Math.floor(n / 2) : 0; e.popped = n;
      emitFx({ k: 'pop', x: Math.round(e.x), y: Math.round(e.y), n });
      hitEnemy(e, n * per, p.slot, { ignoreShield: 1, heavy: 1, noStr: 1 });
    }
    if (D.blast) for (const e of foesOf(p)) if (dist(e, p) <= r) hitEnemy(e, 0, p.slot, { kb: D.blast, from: p, ignoreShield: 1 });
  },
  // 右鍵結束的地方照右鍵排的強化炸（掘墓人以外；rmbBurst）
  burst(p, m) {
    const R0 = moveDef(p, m.key), at = posOf(p, m);
    if (!R0 || !R0.bst || !CFG.BOOST.burst.dmg[R0.kind] || Math.hypot(at.x - p.x, at.y - p.y) > 200) return;
    rmbBurst(p, R0, at, +m.a || 0);
  },
  dash() {},
  // 合成（移動＋幫隊友）：衝刺穿過隊友 → 兩人各 +護甲；同一個隊友隔一段時間才再給（房主記 p.passT）
  pass(p, m) {
    const q = playerBySlot(m.s), K = CFG.GEM.combo, at = posOf(p, m);
    if (!q || q === p || q.down || q.gone || q.room !== p.room || Math.hypot(q.x - at.x, q.y - at.y) > 140 || !gemStats(p.slot).fx.pass) return;
    p.passT = p.passT || {};
    if (p.passT[q.slot] > W.t) return;
    p.passT[q.slot] = W.t + K.passCd;
    for (const x of [p, q]) { x.armor = Math.min(S.armor.max, (x.armor || 0) + K.passArmor); emitFx({ k: 'gift', g: 'armor', s: x.slot, by: p.slot, txt: `護甲 +${K.passArmor}`, x: Math.round(x.x), y: Math.round(x.y) }); }
  },
  // 衝撞自己撞到牆、柱子、墓碑：震一圈，撞到的墓碑碎掉
  quake(p, m) {
    const D = moveDef(p, m.key || 'rmb'), at = posOf(p, m);
    if (!D) return;
    if (!D.quakeR || Math.hypot(at.x - p.x, at.y - p.y) > 200) return;
    emitFx({ k: 'quake', x: Math.round(at.x), y: Math.round(at.y), r: D.quakeR, rm: p.room });
    for (const e of foesOf(p)) if (dist(e, at) <= D.quakeR + e.r) hitEnemy(e, D.quakeDmg, p.slot, { stun: D.quakeStun, heavy: 1, ignoreShield: 1 });
    const broke = W.stones.filter(s => s.rm === p.room && Math.hypot(s.x - at.x, s.y - at.y) < s.r + p.r + 20);
    for (const s of broke) emitFx({ k: 'stone', x: Math.round(s.x), y: Math.round(s.y), rm: s.rm });
    W.stones = W.stones.filter(s => !broke.includes(s));
  },
  // 祈禱：照房主這邊的光球算
  repair(p, m) {
    const R0 = moveDef(p, m.key || 'rmb');
    if (!R0 || R0.kind !== 'repair') return;
    const got = nearOrbs(p, R0.pull);
    if (!got.length) return;
    for (const o of got) o.done = true;
    W.orbs = W.orbs.filter(o => !o.done);
    emitFx({ k: 'repair', s: p.slot, n: got.length, x: Math.round(p.x), y: Math.round(p.y), r: R0.r, rm: p.room, from: got.slice(0, 12).map(o => [Math.round(o.x), Math.round(o.y)]) });
    for (const q of alivePlayers()) if (q.room === p.room && dist(q, p) <= R0.r) { healBy(q, got.length * R0.per, p.slot); if (R0.armorPer) q.armor = Math.min(S.armor.max, q.armor + got.length * R0.armorPer); }
  },
  roar(p) {
    const R0 = moveDef(p, 'rmb').roar;
    if (!R0) return;
    const r = R0.r;
    emitFx({ k: 'roar', s: p.slot, x: Math.round(p.x), y: Math.round(p.y), r: Math.round(r), rm: p.room });
    for (const q of alivePlayers()) if (q.room === p.room && dist(q, p) <= r) { giveStr(q, R0.str, p.slot); q.armor = Math.min(S.armor.max, q.armor + R0.armor); }
    for (const e of foesOf(p)) if (dist(e, p) <= r + 120) { e.taunt = R0.taunt; e.tauntBy = p.slot; }
  },
  // 走過門：只有自己過去；那間還沒打完、又有人在別間打架 → 進不去
  door(p, m) {
    const room = roomOf(p);
    if (p.go || owesPick(p.slot) || !roomCalm(room) || !openDoors(room).includes(m.d) || W.t - (p.enterT || 0) < 1) return;
    const at = posOf(p, m), to = Run.rooms[room.doors[m.d]];
    if (outBy(room, at, m.d) < CFG.RUN.hall - 20) return;
    if (!canEnter(to)) { emitFx({ k: 'busy', s: p.slot }); return; }
    p.x = at.x; p.y = at.y;
    enterRoom(p, to.id, m.d, true);
  },
  crack(p, m) {
    const room = roomOf(p);
    if (!room || !room.hidden || room.revealed || !roomCalm(room)) return;
    const dp = crackPos(room), at = posOf(p, m);
    if (Math.hypot(at.x - dp.x, at.y - dp.y) > CFG.RUN.crackR + 120) return;
    room.revealed = 1; Run.rooms[room.doors[room.hidden]].known = 1;
    emitFx({ k: 'crack', x: Math.round(dp.x), y: Math.round(dp.y), rm: room.id });
    Run.changed();
  },
  // 跳進往下一層的洞：全隊倒數一起往下（換層大家都要走）
  down(p, m) {
    const room = roomOf(p);
    if (p.go || owesPick(p.slot) || !room || !room.stairs || dist(posOf(p, m), roomMid(room)) >= 120) return;
    const team = W.players.filter(q => !q.gone), t = team.length > 1 ? CFG.RUN.doorWait : CFG.RUN.soloWait;   // 一個人玩不用等隊友
    for (const q of team) { q.go = null; startTravel(q, 'down', null, t); }
  },
};
// 只有人在打架那間才算的招（打中、引爆）：剛走出去的那台電腦可能還送過來
//   丟出去的（lob）不在這裡：哪間都丟得出去，飛到牆就停（lobLand），落在打架那間裡面才打得到怪
const FIGHT_ACTS = new Set(['hit', 'kb', 'detonate', 'fx', 'quake', 'scoop', 'drop', 'pass', 'burst']);
function applyAct(p, m) {
  if (!p || p.down || p.gone || W.mode !== 'fight' || !m || !ACT_APPLY[m.k]) return;
  if (FIGHT_ACTS.has(m.k) && p.room !== W.room && !dummiesIn(p.room).length) return;   // 起點房間打木樁也算
  ACT_APPLY[m.k](p, m);
}
const report = (p, m) => (W.report ? W.report(p, m) : applyAct(p, m));

// ---------- 固定步長 ----------
// 把實際經過的時間切成固定的一步一步（CFG.SIM.step）跑 step(dt)；回傳跑了幾步。
//   為什麼：每台電腦畫面快慢不同（30／60／144Hz、掉幀），用每幀的時間直接算，移動、碰撞、出招時機都會差一點；
//   固定步長之後同樣的操作在每台電腦算出一樣的結果，node 測試（每步 1/60）跑的也就是遊戲裡跑的
function runSteps(clock, real, maxLag, step) {
  const S0 = CFG.SIM.step;
  clock.acc = Math.min((clock.acc || 0) + Math.max(0, real), maxLag);
  let n = 0;
  while (clock.acc >= S0 - 1e-9) { clock.acc -= S0; step(S0); n++; }
  return n;
}

// ---------- 改到「別台電腦在算的玩家」 ----------
// 每個玩家的角色在自己電腦算（位置、牌堆、招式）。房主改到它（推開、換房間排位置、被打換牌）時：
//   房主改自己那份＋發事件；那個玩家的電腦收到「關於自己的」事件，照這張表改自己那份。單人、房主自己的角色不會收到這種事件（房主那份就是本人）。
const OWN_FX = {
  smash(p, ev) { const r = Run.rooms[ev.rm]; if (r && !(r.broke || []).includes(ev.i)) (r.broke = r.broke || []).push(ev.i); },   // 不等 Run 廣播：我這邊走路馬上不被擋
  push(p, ev) { if (ev.s === p.slot) { p.kx += ev.vx; p.ky += ev.vy; } },
  enter(p, ev) {
    if (ev.s === p.slot && ev.walk) { p.room = ev.id; p.chain = 0; p.nock = 0; p.load = 0; p.recast = null; p.laps = 0; p.lapR = 0; p.lapY = 0; p.askT = 0.5; return; }
    const at = ev.ps && ev.ps[p.slot];
    if (at) p.room = ev.id;
    if (!at) return;
    [p.x, p.y] = at; p.act = null; p.combo = null; p.later = []; p.kx = p.ky = 0; p.inv = Math.max(p.inv, 1); p.askT = 1; p.chain = 0; p.nock = 0; p.load = 0; p.laps = 0; p.lapR = 0; p.lapY = 0;
  },
  hurt(p, ev) { if (ev.s === p.slot) onMyHurt(p); },
  reap(p, ev) { if (ev.s === p.slot) p.cd = 0; },
  counter(p, ev) { if (ev.s === p.slot && p.act && p.act.kind === 'stance') p.act.hit = 1; },
  // 隊友給我的東西裡，在我自己電腦算的（連擊）
  gift(p, ev) { if (ev.s === p.slot && GIFTS[ev.g] && GIFTS[ev.g].own) GIFTS[ev.g].give(p, playerBySlot(ev.by) || p, ev.v); },
};
function applyOwnFx(p, ev) { if (p && OWN_FX[ev.k]) OWN_FX[ev.k](p, ev); }

// ---------- 自己的角色：移動、衝刺、翻牌出招（在自己的電腦算） ----------
// inp = { mx, my, dash, lmb（按住）, lmbP（這幀按下）, rmb（這幀按下）, potion（這幀按下 Q）, aim, ax, ay（準星的世界座標） }
function stepPlayer(p, inp, dt) {
  const P = CFG.PLAYER, D = P.dash, C = CHARS[p.char];
  const dashing = p.dashT > 0;
  p.dashCd = Math.max(0, p.dashCd - dt); p.dashT = Math.max(0, p.dashT - dt); p.rushT = Math.max(0, (p.rushT || 0) - dt); p.dInv = Math.max(0, p.dInv - dt);
  p.cd = Math.max(0, p.cd - dt); p.askT = Math.max(0, p.askT - dt);
  // 按鍵緩衝：揮砍中、冷卻快好時按的鍵先記住，能出的時候馬上出
  const B = P.buffer;
  if (inp.potion && !p.down) report(p, { k: 'potion' });   // 紅水瓶在房主那邊（瓶數是 Run 的）
  p.bufL = inp.lmbP ? B : Math.max(0, (p.bufL || 0) - dt);
  p.bufR = inp.rmb ? B : Math.max(0, (p.bufR || 0) - dt);
  p.bufD = inp.dash ? B : Math.max(0, (p.bufD || 0) - dt);
  p.bufC = dashing && p.dashT <= 0 ? B : Math.max(0, (p.bufC || 0) - dt);   // 追身（特性）：衝完自動出牌組裡有追身的牌
  if (p.down || p.gone) { p.vx = p.vy = p.kx = p.ky = 0; p.act = null; p.later = []; p.combo = null; return; }
  // 停手夠久，下一張回到第一張（連擊這類存起來的不歸零）；一招還在出不算停手
  p.idle = p.combo || p.act ? 0 : (p.idle || 0) + dt;
  if (p.idle >= CFG.DECK.reset && (p.pile.length || p.pileRev)) resetPile(p);
  p.rollT = Math.max(0, (p.rollT || 0) - dt);
  if (p.recast) {
    const rc = p.recast, held = rc.scoop && enemyById(rc.scoop);
    rc.t -= dt;
    if (rc.scoop && (!held || held.dead || (rc.t < rc.hold0 - 0.6 && !held.held))) p.recast = null;   // 怪死了，或房主沒讓鏟起（別人先鏟走）
    else if (rc.scoop && rc.boss && dist(p, W.viewPos(held)) > rmbDef(p).pinR) fling(p, true);   // 走離王太遠：鏟子拔出來
    else if (rc.scoop && rc.t <= 0) fling(p);
    else if (rc.t <= 0 || rc.rm !== p.room) p.recast = null;
  }
  if (!(p.act && p.act.lockAim)) p.aim = inp.aim;
  p.aimX = inp.ax; p.aimY = inp.ay;
  let mx = inp.mx, my = inp.my; const l = Math.hypot(mx, my);
  if (l > 1) { mx /= l; my /= l; }
  // 衝刺：可以取消揮砍（突進斬中不行）；蓄力中衝刺不會中斷蓄力；一招中途衝刺：藍的喘裡不斷、其他斷招（comboCut）
  if (p.bufD > 0 && p.dashCd <= 0 && !(p.act && p.act.lockAim)) {
    const keep = p.act && p.act.kind === 'hold', cut = keep ? null : comboCut(p, 'dash');
    if (!keep) p.act = null;
    // 閃身（遺物）：跳過下一張；藍的喘裡衝刺＝跳過這招的下一下
    if (hasRelic(p.slot, 'sidestep')) { if (cut === 'go') p.combo.skip = 1; else skipCard(p); emitLocal({ k: 'skip', s: p.slot, x: Math.round(p.x), y: Math.round(p.y) }); }
    p.bufD = 0; p.hitStop = 0;
    const rush = passiveOf(p).rush; if (rush) p.rushT = D.time + rush[0];   // 竊影者（被動）：衝刺完一小段時間出招加快
    const GF = gemStats(p.slot).fx;
    p.dashT = D.time; p.dashCd = D.cd * haste(gemStats(p.slot).dash); p.dInv = GF.dashInv ? Math.max(D.inv, CFG.GEM.combo.dashInv) : D.inv;   // 衝刺急速寶石；合成（移動＋防禦）衝刺無敵加長
    p.snap = GF.dashSnap ? 1 : 0; p.passed = {};   // 合成（移動＋傷害）：停下後第一下沒有準備動作；（移動＋幫隊友）這次衝刺穿過了誰
    p.dashA = l > 0.1 ? Math.atan2(my, mx) : p.aim;
  }
  if (p.act && p.act.kind === 'hold') p.act.held = !!inp.lmb;
  stepCombo(p, inp);   // 一招：這一下喘完（衝刺、右鍵做完）就出下一下
  // 左鍵冷卻（大招）：從這一招出完才開始算，衝刺中也照算
  const free = !p.combo && (!p.act || (p.act.kind === 'card' && p.act.t >= (p.act.cancel || p.act.def.cancel) && !p.hitStop));
  if (free) p.lcd = Math.max(0, (p.lcd || 0) - dt);
  if (p.dashT <= 0) {
    if (p.bufR > 0 && (p.cd <= 0 || p.recast) && (free || breathing(p))) { p.bufR = 0; if (p.combo) comboCut(p, 'rmb'); startRmb(p, mx, my); }
    else if ((inp.lmb || p.bufL > 0) && free && !(p.lcd > 0)) { p.bufL = 0; startCard(p); }
    else if (p.bufC > 0 && free && chaseCard(p)) p.bufC = 0;
  }
  // 打中的停頓：招式的時間和往前踏都停一下
  const stop = p.hitStop > 0;
  if (stop) p.hitStop = Math.max(0, p.hitStop - dt);
  if (p.act) stepAct(p, stop ? 0 : dt);
  stepLater(p, stop ? 0 : dt);
  // 速度：衝刺 > 招式自帶的位移（突進斬、紅踏過去）> 走路（出招時走路變慢；藍的喘、藍的喘裡先開始蓄的不慢）
  let vx, vy;
  if (p.dashT > 0) {
    vx = Math.cos(p.dashA) * D.speed; vy = Math.sin(p.dashA) * D.speed;
    // 合成（移動＋幫隊友）：衝刺穿過隊友（自己電腦看到碰到），房主給兩人護甲
    if (p.passed && gemStats(p.slot).fx.pass) for (const q of alivePlayers()) if (q !== p && q.room === p.room && !p.passed[q.slot] && dist(q, p) < p.r + q.r + 6) { p.passed[q.slot] = 1; report(p, { k: 'pass', s: q.slot, x: Math.round(p.x), y: Math.round(p.y) }); }
  }
  else if (p.act && p.act.moveT && p.act.t < p.act.moveT) { const k = stop ? 0 : 1; vx = p.act.vx * k; vy = p.act.vy * k; }
  else { const slow = p.act && !(C.passive && C.passive.noSlow) && !comboBlue(p) && !(p.act.wait > p.act.t); const sp = rooted(p) ? 0 : C.speed * (1 + gemStats(p.slot).speed) * (slow ? P.actSlow : 1); vx = mx * sp; vy = my * sp; }   // 盜墓遊俠（被動）出招不減速；祈禱、架勢、硬直時不能動
  p.vx = vx; p.vy = vy;
  p.stance = p.act && p.act.kind === 'stance' ? 1 : 0;   // 架勢：送給房主（net.js 的 in），被打到時房主才知道要反擊
  p.charging = p.act && p.act.kind === 'hold' ? 1 : 0;   // 蓄力中：一樣送給房主（葬劍士的被動）
  const x0 = p.x, y0 = p.y;
  moveIn(p, p.x + (vx + p.kx) * dt, p.y + (vy + p.ky) * dt);
  pushOutOfPillars(p);
  const act = p.act;
  if (act && act.quake && act.t > 0.03 && act.t < act.dur && Math.hypot(p.x - x0, p.y - y0) < Math.hypot(vx, vy) * dt * 0.5) {
    act.t = act.dur; report(p, { k: 'quake', key: act.key, x: Math.round(p.x + Math.cos(act.a) * p.r), y: Math.round(p.y + Math.sin(act.a) * p.r) });
  }
  if (!(p.act && p.act.lockAim) && p.dashT <= 0) pushOutOfEnemies(p);
  const k = decay(0.003, dt); p.kx *= k; p.ky *= k;
  askRoom(p);
}

// 能走到的範圍：自己這間那一格＋開著的門外那段空隙；隔壁進得去才能走到底、踏進隔壁一點（踏進去就請房主換房間）
//   範圍裡面真正能踩的地方照格子（terrain.js：房型的地板、通路），moveIn 最後把人推出石頭
function walkBoxes(p) {
  const r = p.r, room = roomOf(p), O = roomOrg(room), B = [[r, r, A.w - r, A.h - r]];
  if (room && roomCalm(room)) {
    const H = CFG.RUN.hall;
    for (const d of openDoors(room)) {
      const deep = canEnter(Run.rooms[room.doors[d]]) && !owesPick(p.slot) ? H + 3 * r : H - r;
      if (d === 'e') B.push([A.w - r - 1, 0, A.w + deep, A.h]);
      else if (d === 'w') B.push([-deep, 0, r + 1, A.h]);
      else if (d === 's') B.push([0, A.h - r - 1, A.w, A.h + deep]);
      else B.push([0, -deep, A.w, r + 1]);
    }
  }
  return B.map(b => [b[0] + O.x, b[1] + O.y, b[2] + O.x, b[3] + O.y]);
}
function moveIn(p, nx, ny) {
  const B = walkBoxes(p), at = (x, y) => B.find(b => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]);
  let b = at(p.x, p.y);
  // 不在範圍裡：夾回最近的那個（門關了只剩房間：推回房間；推出石頭時多出走道盡頭一點：留在走道，不是拉回房間）
  if (!b) { const off = q => Math.hypot(p.x - clamp(p.x, q[0], q[2]), p.y - clamp(p.y, q[1], q[3])); b = B.reduce((m, q) => off(q) < off(m) ? q : m); p.x = clamp(p.x, b[0], b[2]); p.y = clamp(p.y, b[1], b[3]); }
  p.x = at(nx, p.y) ? nx : clamp(nx, b[0], b[2]);
  b = at(p.x, p.y) || b;
  p.y = at(p.x, ny) ? ny : clamp(ny, b[1], b[3]);
  if (!pushOffRock(p, p.r) && roomOf(p)) Object.assign(p, nearestFloor(roomOf(p), p.x, p.y, p.r, B));
}

// 平靜的房間：走過門 → 請房主換房間；站在往下一層的洞上 → 往下一層（每 0.5 秒最多問一次）
//   還有獎勵沒選、隔壁進不去：走到走道一半就提示
function askRoom(p) {
  const room = roomOf(p);
  if (p.askT > 0 || p.go || !roomCalm(room)) return;
  let m = null;
  const d = openDoors(room).find(d => outBy(room, p, d) > CFG.RUN.hall / 2);
  if (d) {
    if (owesPick(p.slot)) { p.askT = 0.5; emitLocal({ k: 'pickFirst', s: p.slot }); return; }
    if (!canEnter(Run.rooms[room.doors[d]])) { p.askT = 0.5; emitLocal({ k: 'busy', s: p.slot }); return; }
    if (outBy(room, p, d) > CFG.RUN.hall) m = { k: 'door', d };   // 帶著自己的位置（房主那邊的可能是舊的）
  }
  if (!m && room.stairs && dist(p, roomMid(room)) < 50) m = { k: 'down' };
  if (!m) return;
  p.askT = 0.5;
  if (owesPick(p.slot)) emitLocal({ k: 'pickFirst', s: p.slot });
  else report(p, Object.assign(m, { x: Math.round(p.x), y: Math.round(p.y) }));
}

// 角色不能穿過敵人（衝刺、突進斬可以）
function pushOutOfEnemies(p) {
  for (const e of foesOf(p)) {
    const v = W.viewPos(e), d = Math.hypot(p.x - v.x, p.y - v.y), R0 = p.r + e.r - 2;
    if (d < R0 && d > 0.01) { p.x = v.x + (p.x - v.x) / d * R0; p.y = v.y + (p.y - v.y) / d * R0; }
  }
}

// ---------- 一招（自己電腦）：翻到的那一串照接縫一下一下出 ----------
//   一下＝一段，或黃接起來的一組（同一下出）。兩下之間的接縫：紅＝喘完馬上出、準備動作變短、朝前一下打中的怪（打不到就踏過去）；
//   藍＝喘的時候照常走，衝刺／右鍵不斷招、做完馬上出；沒接上＝這招結束。紅、黃的喘裡衝刺／右鍵＝斷招，剩下的這輪跳過
//   p.combo = { beats: [[段…]…], cols: [第 i 下前面的接縫], i 第幾下, last 一輪最後一招, end 最後一張右頭, tgt 紅要朝的怪, go 衝刺／右鍵完馬上出下一下, skip 閃身跳過幾下 }
const rooted = p => !!p.act && (p.act.root || (p.act.def && p.act.def.stiff && p.act.kind === 'card' && p.act.t >= p.act.dur - p.act.def.stiff));
function startCard(p) {
  const nx = drawCard(p);
  if (!nx || !nx.card) return;
  p.idle = 0;
  const beats = [], cols = [null];
  for (const sg of nx.seq) { if (!beats.length || sg.col !== 'Y') { if (beats.length) cols.push(sg.col); beats.push([]); } beats[beats.length - 1].push(sg); }
  // 這招的牌自己的冷卻（大招）：加起來，從這招出完才開始算（取最長的話大招塞在一招中間等於不用等）
  p.lcd = p.lcdMax = nx.seq.reduce((s, sg) => s + ((moveDef(p, sg.key) || {}).cd || 0), 0);
  if (nx.link != null) {   // 招式牌＋強化牌：接上的馬上出下一招（重招的「出完等」先欠著），沒接上、一輪打完才停，欠的一起等
    const cd = p.lcd + (p.owe || 0), stop = nx.last ? CFG.BOOST.lapEnd : nx.link ? 0 : CFG.BOOST.gap;
    p.owe = stop ? 0 : cd; p.lcd = p.lcdMax = stop ? stop + cd : 0;
  }
  p.combo = { beats, cols, i: 0, last: nx.last, end: nx.end, tgt: null, go: 0, skip: 0 };
  const C = p.cstat; C.combos++; C.cards += nx.seq.length; for (const sg of nx.seq) if (sg.col) C.seams[sg.col]++;
  startBeat(p);
}
const comboCol = p => p.combo && p.combo.cols[p.combo.i + 1];   // 現在這一下後面的接縫
// 喘的時候：這一下打出去了、還沒到能出下一下
const breathing = p => !!p.combo && !!p.act && !!p.act.segs && p.act.done;
// 藍的喘：前一下是單張（黃的一組後面接藍照紅的規則）
const comboBlue = p => breathing(p) && comboCol(p) === 'B' && p.combo.beats[p.combo.i].length === 1;
// 衝刺、右鍵打斷一招：藍的喘裡（衝刺接招：紅、黃的喘也算）不斷、做完馬上出下一下；最後一下已經打出去了就算打完；其他斷招
//   回傳 'go' 不斷、'cut' 斷了、null 沒有在出招
function comboCut(p, how) {
  const cb = p.combo;
  if (!cb) return null;
  if (breathing(p) && !comboCol(p)) { endCombo(p, true); return null; }
  if (breathing(p) && (comboBlue(p) || (how === 'dash' && hasRelic(p.slot, 'dashcut')))) { cb.go = 1; if (how === 'dash') { p.cstat.blueDash++; emitLocal({ k: 'blueGo', s: p.slot }); } return 'go'; }
  const col = comboCol(p) || null;
  p.cstat.brk[how]++; p.combo = null;
  emitLocal({ k: 'cut', s: p.slot, col, x: Math.round(p.x), y: Math.round(p.y) });
  return 'cut';
}
function endCombo(p, done) {
  const cb = p.combo;
  p.combo = null;
  if (!done || !cb.last) return;
  p.cstat.laps++; p.cstat.endCol[cb.end || '-'] = (p.cstat.endCol[cb.end || '-'] || 0) + 1;
  if (cb.end) { LAP_GIVE[cb.end](p); emitLocal({ k: 'lap', s: p.slot, col: cb.end, n: cb.end === 'R' ? p.lapR : cb.end === 'Y' ? p.lapY : 0, x: Math.round(p.x), y: Math.round(p.y) }); }
}
// 打完一輪（真的打到最後一張）照最後一張右頭給
const LAP_GIVE = {
  R: p => { p.lapR = Math.min(CFG.LAP.redMax, (p.lapR || 0) + 1); },
  B: p => { p.dashCd = Math.max(0, p.dashCd - CFG.LAP.blue); },
  Y: p => { p.lapY = Math.min(CFG.LAP.yellowMax, (p.lapY || 0) + 1); },
};
// 每一步：這一下喘完、或衝刺／右鍵做完 → 出下一下；藍的喘裡按住左鍵、下一下是蓄力 → 先開始蓄（喘完才放得出去）
function stepCombo(p, inp) {
  const cb = p.combo;
  if (!cb) return;
  const act = p.act, more = cb.i + 1 + cb.skip < cb.beats.length;
  if (more && comboBlue(p) && inp.lmb && act.t < act.cancel && beatPrep(p, cb.beats[cb.i + 1])) { cb.i++; startBeat(p, act.cancel - act.t); return; }
  const ready = cb.go ? !p.act && p.dashT <= 0 : !!act && !!act.segs && act.done && act.t >= act.cancel && !p.hitStop;
  if (!ready) { if (!act && !cb.go && p.dashT <= 0) p.combo = null; return; }   // 被別的東西打斷（被推、換房間）
  if (!more) { endCombo(p, !cb.skip); return; }
  cb.i += 1 + cb.skip; cb.skip = 0;
  if (cb.go) { cb.go = 0; cb.tgt = null; p.aim = inp.aim; }   // 衝刺停下：從站的地方朝滑鼠出
  startBeat(p);
}
const beatPrep = (p, segs) => segs.map(sg => moveDef(p, sg.key)).find(d => d && d.fx.some(f => CARD_FX[f] && CARD_FX[f].prep));
// 出這一下：有準備動作的（蓄力、架勢）先準備（整組一起），準備完才打出去；wait：藍的喘還剩多久（準備好了也要等到那時候）
function startBeat(p, wait) {
  const cb = p.combo, segs = cb.beats[cb.i], keys = segs.map(sg => sg.key);
  cb.pend = 1;   // 這一下真的打出去（strikeBeat，蓄力的放開時）才送 link
  const def = beatPrep(p, segs);
  if (def) {
    const pf = def.fx.find(f => CARD_FX[f] && CARD_FX[f].prep), P = CARD_FX[pf].prep;
    p.act = { kind: P.kind, pf, key: keys[0], keys, def, t: 0, dur: P.dur(def), a: p.aim, held: true, root: !!P.root, wait: wait || 0 };
    if (P.begin) P.begin(p, def);
    emitLocal({ k: 'prep', s: p.slot, m: p.act.kind, x: Math.round(p.x), y: Math.round(p.y) });
    return;
  }
  strikeBeat(p, keys);
}
// 追身：牌組裡有追身的牌輪流出（不動左鍵的牌堆、不看左鍵冷卻；衝刺的冷卻就是它的冷卻）
function chaseCard(p) {
  const list = deckOf(p.slot).filter(c => hasFx(cardDef(c), 'chase'));
  if (!list.length) return false;
  const c = list[(p.chaseI || 0) % list.length];
  p.chaseI = (p.chaseI || 0) + 1; p.aim = p.dashA;
  strikeBeat(p, ['c' + c.u]);
  return true;
}
// 準備結束 → 打出去（代號照準備的結果改：CARD_FX 的 prep.key；黃的一組每張都改）
function releaseCard(p) { const act = p.act, P = CARD_FX[act.pf].prep; strikeBeat(p, act.keys.map(key => P.key(Object.assign({}, act, { key })))); }
// 這一張往哪打：一組裡每張照自己的方向，倒影打背後、其他打前面（act.a 是第一張的方向）
const segA = (act, def) => act.a + (!def.back !== !act.def.back ? Math.PI : 0);
// 開始這一下：時間照組裡的牌算（打中的時間取最慢的；喘＝每張的喘加起來）；紅：準備動作變短、朝前一下打中的怪，打不到就踏過去
function strikeBeat(p, keys) {
  const cb = p.combo, col = cb ? cb.cols[cb.i] : null;
  const src = cb ? cb.beats[cb.i] : [], segs = keys.map((key, i) => ({ key, def: moveDef(p, key), bonus: src[i] && src[i].bonus })).filter(sg => sg.def);
  p.act = null;
  if (!segs.length) { if (cb) p.combo = null; return; }
  let a = p.aim, tgt = null;
  if (col === 'R' && cb.tgt) { const e = enemyById(cb.tgt); if (e && !e.dead && e.hp > 0 && foesOf(p).includes(e)) { tgt = e; a = angTo(p, W.viewPos(e)); } }
  const back = segs[0].def.back;
  if (back) a += Math.PI;
  const H = Math.max(...segs.map(sg => sg.def.hitAt)), hitAt = p.snap ? 0 : H * (col === 'R' ? CFG.LINK.redWind : 1);   // snap：合成（移動＋傷害）衝刺後第一下
  p.snap = 0;
  const br = (segs.reduce((v, sg) => v + sg.def.cancel, 0) - H) * (1 - CFG.LAP.red * (p.lapR || 0));
  const cancel = hitAt + br, dur = cancel + Math.max(...segs.map(sg => sg.def.dur - sg.def.cancel));
  p.act = { kind: 'card', key: segs[0].key, def: segs[0].def, segs, t: 0, hitAt, cancel, dur, a, done: false, tgt: tgt && tgt.id };
  // 接上了（畫面只畫自己）：n＝這招到這一下共幾張（黃的一組整組算），fin＝最後一下，tx／ty＝紅自動追的那隻
  if (cb && cb.pend) {
    cb.pend = 0;
    const n = cb.beats.slice(0, cb.i + 1).reduce((v, b) => v + b.length, 0);
    if (n >= 2) emitLocal(Object.assign({ k: 'link', s: p.slot, col: col || 'Y', n, fin: cb.i === cb.beats.length - 1 ? 1 : 0, grp: segs.length > 1 ? 1 : 0, x: Math.round(p.x), y: Math.round(p.y) }, tgt ? { tx: Math.round(W.viewPos(tgt).x), ty: Math.round(W.viewPos(tgt).y) } : null));
  }
  if (tgt) {   // 紅：打不到就往牠踏，踏到打得到為止
    const need = Math.max(...segs.map(sg => (sg.def.reach || 0) + sg.def.range)) + tgt.r - 6, d = dist(p, W.viewPos(tgt)) - need;
    if (d > 0) { const T = Math.max(hitAt, 0.06), go = Math.min(d, CFG.LINK.redStep); Object.assign(p.act, { moveT: T, vx: Math.cos(a) * go / T, vy: Math.sin(a) * go / T }); }
  }
  for (const sg of segs) {
    const q = segA(p.act, sg.def);
    runFx(sg.def, 'play', { p, def: sg.def, key: sg.key, a, act: p.act, o: p });   // 腳步只照第一張的方向走
    report(p, { k: 'play', key: sg.key });
    runBoost(sg.def, 'play', { p, def: sg.def, key: sg.key, a: q });
    emitLocal({ k: 'act', s: p.slot, key: sg.key, a: +q.toFixed(2), x: Math.round(p.x), y: Math.round(p.y), col: col || 0 });
  }
  if (p.guardNext) { p.guardNext = 0; p.dInv = Math.max(p.dInv, CFG.CARD.parry); }   // 反擊架式（遺物）：只管被打中後的下一張
}
// 黃的一組打出去的順序：先存、先上狀態，再用掉、再算傷害（同一下）
const FIRE_ORDER = [
  d => ['chain', 'load', 'nock', 'plate', 'prime'].some(f => hasFx(d, f)),
  d => !!(d.vuln || d.weak || d.poison || d.chill || d.shock),
  d => !(d.release || hasFx(d, 'slam') || hasFx(d, 'volley') || hasFx(d, 'purge')),
  () => true,
];
const fireRank = d => FIRE_ORDER.findIndex(f => f(d));
// 這一下打出去：一張一張跑（組的照 FIRE_ORDER）；組的擊退等整組打完，每隻怪取最大的一張（ACT_APPLY.kb）；記下打最痛的那隻給下一下的紅
function fireBeat(p, act) {
  act.done = true;
  if (act.tgt) { const e = enemyById(act.tgt); if (e && !e.dead) act.a = angTo(p, W.viewPos(e)) + (act.def.back ? Math.PI : 0); }
  const group = act.segs.length > 1, order = group ? act.segs.map((sg, i) => [fireRank(sg.def), i, sg]).sort((x, y) => x[0] - y[0] || x[1] - y[1]).map(x => x[2]) : act.segs;
  const g = group ? (W.gseq = (W.gseq || 0) + 1) : 0, ly = group ? p.lapY || 0 : 0, dealt = {}, kbs = {}, cb = p.combo;
  const fin = cb && cb.i === cb.beats.length - 1 && cb.beats.reduce((v, b) => v + b.length, 0) >= 2;   // 一招（2 張以上）的最後一下：傷害數字大一級
  if (ly) p.lapY = 0;
  for (const sg of order) {
    const key = finalKey(p, sg.key), def = moveDef(p, key);
    if (!def) continue;
    const a = segA(act, def), ev = { p, def, key, a, act, o: p, cb: 0 };
    runFx(def, 'start', ev);
    if (sg.bonus && LINK_BONUS[sg.bonus]) LINK_BONUS[sg.bonus].start(ev);
    const ids = cardHit(p, key, def, a, true, ev.cb, group || fin || def.bk ? Object.assign(group || def.bk ? { nk: 1 } : {}, group ? { g, ly: ly || undefined } : null, fin ? { fin: 1 } : null) : null);
    const mv = def.bk ? { key, a, x: Math.round(p.x), y: Math.round(p.y), ids: new Set() } : null;   // 整招打中誰（boostEnd）
    boostHit(p, key, def, a, ids, mv);
    for (const id of ids) {
      dealt[id] = (dealt[id] || 0) + def.dmg;
      if (group && Math.abs(def.kb || 0) > Math.abs((kbs[id] || {}).kb || 0)) kbs[id] = { kb: def.kb, key, a };
    }
    // 打中後再出手的那幾段（轉一圈、飛出去、多打一次）：排進 p.later，接下一下或衝刺都不會吃掉
    const base = key.replace(/~\d|[!*^%&<]|#\d/g, '');
    def.parts.forEach((pt, i) => p.later.push({ t: pt.at, key: base + '.p' + i, a, mv }));
    if (mv) p.later.push({ t: Math.max(0, ...def.parts.map(pt => pt.at)) + boostTail(def) + 0.02, end: mv });
  }
  if (group && Object.keys(kbs).length) report(p, { k: 'kb', hits: Object.entries(kbs).map(([id, v]) => [+id, v.key, +v.a.toFixed(3)]) });
  if (p.combo) { const ids = Object.keys(dealt); p.combo.tgt = ids.length ? +ids.reduce((x, y) => (dealt[y] > dealt[x] ? y : x)) : null; }
}
// 一刀（主刀、後面那幾段、裂地）打完：記下整招打中誰，跑強化的 hit
function boostHit(p, key, def, a, ids, mv) {
  if (mv) for (const id of ids) mv.ids.add(id);
  runBoost(def, 'hit', { p, key, def, a, ids, mv });
}
// 整招（再一次、裂地）打完：強化自己推（擊飛）的就不照這招的擊退推
function boostEnd(p, mv) {
  const ids = [...mv.ids], def = moveDef(p, mv.key);
  if (!ids.length || !def) return;
  if (!runBoost(def, 'end', { p, def, key: mv.key, ids, mv }) && def.kb) report(p, { k: 'kb', hits: ids.map(id => [id, mv.key, +mv.a.toFixed(3)]) });
}
// 出手那一刻才定的代號：翻滾完的箭（&）、齊射搭著幾支（#）、掄擊鏟子上那隻多大（#）
function finalKey(p, key) {
  if (p.rollT > 0 && moveDef(p, key + '&')) { key += '&'.repeat(1 + (p.rollN || 0)); p.rollT = 0; }
  if (p.nock > 0 && moveDef(p, key + '#' + p.nock)) { key += '#' + p.nock; p.nock = 0; }
  const held = p.recast && p.recast.scoop && !p.recast.boss && enemyById(p.recast.scoop);
  if (held) { const n = clamp(Math.round(held.r / CFG.CARD.swingStep), 1, 9); if (moveDef(p, key + '#' + n)) key += '#' + n; }
  return key;
}

// 衝過去的右鍵（突進斬、衝撞、翻滾）：照時間等速移動，衝的時候不會受傷、不轉向
function rushAct(p, kind, R0, a, dist, dur, more, key = 'rmb') {
  p.act = Object.assign({ kind, key, def: R0, t: 0, dur, a, x0: p.x, y0: p.y, moveT: dur, vx: Math.cos(a) * dist / dur, vy: Math.sin(a) * dist / dur, lockAim: 1 }, more);
  p.dInv = Math.max(p.dInv, dur + 0.1);
}
const scoopTarget = (p, R0) => {
  let best = null, bd = Infinity;
  for (const e of foesOf(p)) {
    const v = W.viewPos(e), d = Math.hypot(v.x - p.x, v.y - p.y) - e.r - p.r;
    if (e.spawnT > 0 || e.under || d > R0.reach || Math.abs(angDiff(p.aim, Math.atan2(v.y - p.y, v.x - p.x))) > 1.1 || d >= bd) continue;
    best = e; bd = d;
  }
  return best;
};
// 鏟子上的怪拋出去（王：撬一下拔出來）；soft：走太遠自己拔出來，不撬
function fling(p, soft) {
  const rc = p.recast;
  p.recast = null;
  report(p, { k: 'fling', key: rc.key, tx: Math.round(p.aimX), ty: Math.round(p.aimY), soft: soft ? 1 : 0 });
  if (!soft) { p.act = { kind: 'cast', key: rc.key, t: 0, dur: 0.22, a: p.aim }; emitLocal({ k: 'act', s: p.slot, key: rc.key, a: +p.aim.toFixed(2), x: Math.round(p.x), y: Math.round(p.y) }); }
}
// 再按一次（不吃冷卻）：突進斬衝回出發的地方；連滾再滾一次；鏟起的拋出去
function recastRmb(p, mx, my) {
  const rc = p.recast, R0 = rmbDef(p);
  if (rc.scoop) { fling(p); return; }
  p.recast = null;
  if (rc.x != null) { const d = Math.hypot(rc.x - p.x, rc.y - p.y); rushAct(p, 'dashslash', R0, Math.atan2(rc.y - p.y, rc.x - p.x), d, R0.dur, { back: 1 }); }
  else rollAct(p, R0, mx, my);
  emitLocal({ k: 'act', s: p.slot, key: 'rmb', a: +p.act.a.toFixed(2), x: Math.round(p.x), y: Math.round(p.y) });
}
function rollAct(p, R0, mx, my, key) { rushAct(p, 'roll', R0, Math.hypot(mx, my) > 0.1 ? Math.atan2(my, mx) : p.aim + Math.PI, R0.dist, R0.dur, null, key); }
// 每種右鍵怎麼出手（自己電腦）；ok：現在能不能放（不能放就不進冷卻）
const RMB_START = {
  dashslash: { go(p, R0, a, mx, my, key) { rushAct(p, 'dashslash', R0, a, R0.dist, R0.dur, null, key); } },
  ram: { go(p, R0, a, mx, my, key) { rushAct(p, 'ram', R0, a, R0.dist, R0.dur, { got: [], quake: 1 }, key); } },
  roll: { go(p, R0, a, mx, my, key) { rollAct(p, R0, mx, my, key); if (R0.again) p.recast = { t: R0.again, rm: p.room }; } },
  detonate: { go(p, R0, a) { p.act = { kind: 'cast', key: 'rmb', t: 0, dur: 0.25, a, rd: R0 }; report(p, { k: 'detonate' }); } },
  // 跳劈：跳到準星（不超過 dist），落地震一圈（房主的 quake）
  leap: { go(p, R0, a, mx, my, key) { const d = clamp(Math.hypot(p.aimX - p.x, p.aimY - p.y), 40, R0.dist); rushAct(p, 'leap', R0, a, d, R0.dur, {}, key); } },
  // 鏟起：面前最近的一隻（王也行：插進去）；房主收到 scoop 才真的卡住。p.recast 記著鏟到誰，再按右鍵／時間到就拋出去
  scoop: {
    ok: (p, R0) => !!scoopTarget(p, R0), no: 'noscoop',
    go(p, R0, a, mx, my, key) {
      const e = scoopTarget(p, R0);
      p.act = { kind: 'cast', key, t: 0, dur: 0.2, a };
      p.recast = { t: R0.hold, hold0: R0.hold, rm: p.room, scoop: e.id, boss: e === W.boss ? 1 : 0, key };
      report(p, { k: 'scoop', key, id: e.id });
    },
  },
  repair: {
    ok: (p, R0) => nearOrbs(p, R0.pull).length > 0, no: 'noorb',
    go(p, R0, a, mx, my, key) { p.act = { kind: 'cast', key, t: 0, dur: R0.lock || 0.15, a, root: R0.lock > 0, rd: R0 }; report(p, { k: 'repair', key }); },
  },
};
function startRmb(p, mx, my) {
  if (p.recast) { recastRmb(p, mx, my); return; }
  // 蓄右鍵：存的層數這一下全部用掉（招式代號 rmb#層數，房主照代號查變大後的右鍵）
  const n = CHARS[p.char].rmb.grow ? Math.min(CFG.CARD.loadMax, p.load || 0) : 0, key = n ? 'rmb#' + n : 'rmb';
  const R0 = rmbDef(p, n), a = p.aim, S0 = RMB_START[R0.kind];
  if (S0.ok && !S0.ok(p, R0)) { emitLocal({ k: S0.no, s: p.slot, x: Math.round(p.x), y: Math.round(p.y) }); return; }
  p.cd = R0.cd * (passiveOf(p).cdMul || 1) * haste(gemStats(p.slot).rmbcd);   // 祕術師（被動）；右鍵急速寶石
  if (gemStats(p.slot).fx.rmbDash) p.dashCd = Math.max(0, p.dashCd - CFG.GEM.combo.rmbDash);   // 合成（移動＋右鍵）
  p.load = 0;
  S0.go(p, R0, a, mx, my, key);
  if (hasRelic(p.slot, 'recall')) resetPile(p);
  emitLocal({ k: 'act', s: p.slot, key, a: +a.toFixed(2), x: Math.round(p.x), y: Math.round(p.y) });
}

const reportHit = (p, key, ids, a, cb, more) => report(p, Object.assign({ k: 'hit', key, ids, a: +a.toFixed(3) }, cb ? { cb } : null, more));
// 一刀打出去（主刀、後面那幾段都走這裡）：時間點 cast（算打中前，ev.stop 不打）→ 形狀找打中誰 → hit；回傳打中的怪
//   local：主刀（不是後面那幾段）；cb：這一刀用掉的連擊層數；more：跟著回報送的（黃的一組：nk 擊退等整組、g 第幾組、ly 打完一輪存的黃）
//   at：從別的地方打（裂地炸在當初打中的地方）
function cardHit(p, key, def, a, local, cb, more, at) {
  const o = at || p, ev = { p, key, def, a, local, cb, o, more };
  runFx(def, 'cast', ev);
  if (ev.stop) return [];
  const S = SHAPE_SIM[def.shape];
  if (S.cast) { S.cast(ev); return []; }
  const ids = ev.ids = S.hits(o, def, a);
  const held = ev.held = !at && p.recast && p.recast.scoop;
  if (held && !ids.includes(held) && enemyById(held)) ids.push(held);   // 鏟子上那隻（或插著的王）一定吃到
  runFx(def, 'hit', ev);
  if (ids.length) {
    reportHit(p, key, ids, a, cb, more);
    // 手感：自己電腦馬上停頓＋火花（不等房主）；砍到盾只有一點點停頓
    const blocked = !def.ignoreShield && ids.every(id => { const e = enemyById(id); return e && shieldBlocks(e, p); });
    p.hitStop = Math.max(p.hitStop || 0, (def.hitStop || 0) * (blocked ? 0.5 : 1));
    if (W.onLocalHit) W.onLocalHit(p, ids, { a, def }, blocked);
  }
  // 密室：對著裂牆揮刀就打開
  const room = roomOf(p);
  if (local && room && room.hidden && !room.revealed && roomCalm(room)) { const dp = crackPos(room); if (Math.hypot(p.x - dp.x, p.y - dp.y) < CFG.RUN.crackR) report(p, { k: 'crack', x: Math.round(p.x), y: Math.round(p.y) }); }
  return ids;
}
function stepAct(p, dt) {
  const act = p.act, rush = passiveOf(p).rush;
  if (act.pf) {
    act.t += dt;
    if (act.t >= act.wait && CARD_FX[act.pf].prep.done(act)) releaseCard(p);
    return;
  }
  act.t += dt * (rush && p.rushT > 0 && act.kind === 'card' ? rush[1] : 1);
  if (act.kind === 'ram' && act.t < act.dur) {
    const front = foesOf(p).filter(e => !act.got.includes(e.id) && dist(W.viewPos(e), p) < p.r + e.r + 12 && Math.abs(angDiff(act.a, angTo(p, W.viewPos(e)))) < 1.3);
    if (front.length) {
      for (const e of front) act.got.push(e.id);
      reportHit(p, act.key, front.map(e => e.id), act.a);
      if (front.includes(W.boss)) act.t = act.dur;
    }
  }
  if (act.kind === 'card' && !act.done && act.t >= act.hitAt) fireBeat(p, act);
  if (act.t >= act.dur) {
    p.act = null;
    if (act.kind === 'dashslash' && (!act.back || act.def.backCut)) {
      const ids = segmentHits(foesOf(p), act.x0, act.y0, p.x, p.y, act.def.width);
      if (ids.length) reportHit(p, act.key, ids, act.a);
      if (ids.length && !act.back) p.recast = { t: act.def.back, x: act.x0, y: act.y0, rm: p.room };
    }
    if (act.kind === 'ram' && act.def.roar) report(p, { k: 'roar' });
    if (act.kind === 'leap') report(p, { k: 'quake', key: act.key, x: Math.round(p.x), y: Math.round(p.y) });
    if (act.kind === 'roll') { p.rollT = act.def.keep; p.rollN = +((/#(\d)/.exec(act.key) || [])[1] || 0); }
    const rd = act.def || act.rd;   // rd：引爆、祈禱的右鍵（施法的 act 沒有 def）
    if (/^rmb/.test(act.key || '') && rd && rd.bst && CFG.BOOST.burst.dmg[rd.kind]) report(p, { k: 'burst', key: act.key, a: +act.a.toFixed(3), x: Math.round(p.x), y: Math.round(p.y) });
  }
}
function stepLater(p, dt) {
  if (!p.later.length) return;
  for (const L of p.later) {
    L.t -= dt;
    if (L.t > 0) continue;
    L.done = true;
    if (L.end) { boostEnd(p, L.end); continue; }
    const def = moveDef(p, L.key);
    if (!def) continue;
    boostHit(p, L.key, def, L.a, cardHit(p, L.key, def, L.a, false, 0, def.bk ? { nk: 1 } : null, L.o), L.mv);
    if (!L.q) emitLocal({ k: 'act', s: p.slot, key: L.key, a: +L.a.toFixed(2), x: Math.round(p.x), y: Math.round(p.y), col: 0 });
  }
  p.later = p.later.filter(L => !L.done);
}

// 照形狀找打中誰（hits）、一個點（子彈）在不在這一刀裡（inside：斬彈用，房主算）
//   扇形、一圈 → 扇形範圍；直線、刀光 → 線段（好幾道就每道都算）；前方圓圈 → 砸在前面 reach 的圓
//   len：往 a 這一道實際多長（直線、刀光碰到石頭牆、障礙物就停；畫面也照它畫）。融合台試演的人沒有房間（room），不擋
const CONE = {
  hits: (p, def, a) => coneHits(p, a, def.range, def.arc),
  inside(p, def, a, o, r) { const d = Math.hypot(o.x - p.x, o.y - p.y); return d - r <= def.range && (d < p.r + r || Math.abs(angDiff(a, Math.atan2(o.y - p.y, o.x - p.x))) <= def.arc / 2); },
};
const SEGS = {
  len: (p, def, a) => (p.room == null ? def.range : rayLen(roomOf(p), p.x, p.y, a, def.range)),
  hits(p, def, a) {
    const out = new Set();
    for (const off of def.dirs || [0]) { const q = a + off, L = SEGS.len(p, def, q); for (const id of segmentHits(foesOf(p), p.x, p.y, p.x + Math.cos(q) * L, p.y + Math.sin(q) * L, def.width, L < def.range)) out.add(id); }
    return [...out];
  },
  inside: (p, def, a, o, r) => (def.dirs || [0]).some(off => {
    const L = SEGS.len(p, def, a + off), dx = Math.cos(a + off) * L, dy = Math.sin(a + off) * L, k = ((o.x - p.x) * dx + (o.y - p.y) * dy) / (L * L || 1), t = clamp(k, 0, 1);
    return !(L < def.range && (k - 1) * L > r) && Math.hypot(o.x - (p.x + dx * t), o.y - (p.y + dy * t)) < (def.width || 10) + r;
  }),
};
const lenOf = (p, def, a) => (SHAPE_SIM[def.shape].len || (() => def.range))(p, def, a);
const shapeCenter = (p, def, a) => (def.reach ? { x: p.x + Math.cos(a) * def.reach, y: p.y + Math.sin(a) * def.reach } : { x: p.x, y: p.y });
const tip = (o, a, r) => ({ x: o.x + Math.cos(a) * r, y: o.y + Math.sin(a) * r, a });
//   land：打到的地方（融合台的出招動畫擺木樁用）；mid：吸引（強化）吸到哪，沒寫照範圍前段；cast：不照形狀找打中誰、改成自己出手（丟的交給房主飛）
const SHAPE_SIM = {
  fan: Object.assign({ land: (o, def, a) => [tip(o, a, def.range)] }, CONE),                                       // 扇形最遠的正中間
  ring: Object.assign({ land: (o, def, a) => [0, 1, 2, 3].map(i => tip(o, a + i * Math.PI / 2, def.range)), mid: o => ({ x: o.x, y: o.y }) }, CONE), // 身邊四個方向，朝外
  line: Object.assign({ land: (o, def, a) => (def.dirs || [0]).map(off => tip(o, a + off, def.range)) }, SEGS),    // 每一道的尖端
  fly: SEGS,
  circle: {
    hits(p, def, a) { const c = shapeCenter(p, def, a); return foesOf(p).filter(e => { const v = W.viewPos(e); return Math.hypot(v.x - c.x, v.y - c.y) < def.range + e.r; }).map(e => e.id); },
    inside(p, def, a, o, r) { const c = shapeCenter(p, def, a); return Math.hypot(o.x - c.x, o.y - c.y) < def.range + r; },
    land: (o, def, a) => [Object.assign(shapeCenter(o, def, a), { a })],                                           // 砸下去的圓心
    mid: shapeCenter,
  },
  lob: {
    thrown: 1,
    // 丟到準星，落地在房主算
    cast({ p, key, def, cb }) { const bx = def.back ? -1 : 1, t = { x: p.x + (p.aimX - p.x) * bx, y: p.y + (p.aimY - p.y) * bx }; report(p, Object.assign({ k: 'lob', key, tx: Math.round(t.x), ty: Math.round(t.y) }, cb ? { cb } : null)); },
    land(o, def, a, p) {   // 瓶子落地的地方（照房主算落點的方法）
      const bx = def.back ? -1 : 1, tx = p.x + (p.aimX - p.x) * bx, ty = p.y + (p.aimY - p.y) * bx, d = Math.hypot(tx - p.x, ty - p.y), k = d > def.range ? def.range / d : 1;
      return [Object.assign(lobLand(p, p.x + (tx - p.x) * k, p.y + (ty - p.y) * k), { a })];
    },
  },
};
// 形狀也對上的額外獎勵（之後加）：形狀代號（END_MARKS 的字）→ 效果（格式跟 CARD_FX 一樣，現在只跑 start：後一張打出去那一刻）
const LINK_BONUS = {};
const shapeHits = (p, def, a) => SHAPE_SIM[def.shape].hits(p, def, a);
const inShape = (p, def, a, o) => SHAPE_SIM[def.shape].inside(p, def, a, o, o.r || 4);
// 扇形範圍內的敵人（用 W.viewPos：隊友那邊照畫面上的位置判定）
function coneHits(p, a, range, arc) {
  const out = [];
  for (const e of foesOf(p)) {
    const v = W.viewPos(e), d = Math.hypot(v.x - p.x, v.y - p.y);
    if (d - e.r > range) continue;
    const slack = Math.atan2(e.r, Math.max(d, 1));
    if (d < e.r + p.r || Math.abs(angDiff(a, Math.atan2(v.y - p.y, v.x - p.x))) <= arc / 2 + slack) out.push(e.id);
  }
  return out;
}
// list：誰可能被打到（foesOf(p)：人不在打架那間就是空的）
// stop：被石頭擋住停下的——停的地方後面不看粗細，粗的招才不會隔著柱子打到
function segmentHits(list, x0, y0, x1, y1, w, stop) {
  const out = [], dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1;
  for (const e of list) {
    const v = W.viewPos(e), k = ((v.x - x0) * dx + (v.y - y0) * dy) / L2, t = clamp(k, 0, 1);
    if (stop && (k - 1) * Math.sqrt(L2) > e.r) continue;
    if (Math.hypot(v.x - (x0 + dx * t), v.y - (y0 + dy * t)) < w + e.r) out.push(e.id);
  }
  return out;
}

// 擋路的東西：這間的柱子＋墓碑（玩家照自己在哪間，怪在打架那間）
const solids = rm => pillarsIn(Run.rooms[rm]).concat(W.stones.filter(s => s.t >= 0).map(s => [s.x, s.y, s.r]));
// 推出來時記下撞到哪個障礙物（bumpObs，墓碑沒有）：王的衝撞照這個把它撞碎
function pushOutOfPillars(o) {
  for (const [x, y, r, i] of solids(o.room != null ? o.room : W.room)) {
    const d = Math.hypot(o.x - x, o.y - y), R = r + o.r;
    if (d < R && d > 0.01) { o.x = x + (o.x - x) / d * R; o.y = y + (o.y - y) / d * R; o.bumped = true; if (i != null) o.bumpObs = i; }
  }
}
const pillarAt = (x, y, pad = 0) => pillarsIn(fightRoom()).find(([px, py, r]) => Math.hypot(x - px, y - py) < r + pad);
// 王的衝、巨角甲蟲撞碎障礙物（房主）：之後不擋路、不擋子彈；隊友照事件＋Run 同步
function smashObstacle(i) {
  const room = fightRoom(), o = room && terrain().obs[room.id][i];
  if (!o || (room.broke || []).includes(i)) return;
  (room.broke = room.broke || []).push(i);
  emitFx({ k: 'smash', rm: room.id, i });
  Run.changed();
}
const inPillar = (x, y, pad = 0) => solids(W.room).some(([px, py, r]) => Math.hypot(x - px, y - py) < r + pad);

// ---------- 每幀（房主、單人） ----------
function worldUpdate(dt) {
  if (W.mode !== 'fight') return;
  W.t += dt;
  for (const p of W.players) {
    p.inv = Math.max(0, p.inv - dt);
    if (p.strL && p.strL.length) { for (const L of p.strL) L.t -= dt; p.strL = p.strL.filter(L => L.t > 0); syncStr(p); }   // 隊友電腦沒有 strL：str／strT 照快照
  }
  updateRoom(dt);
  updateStatuses(dt);
  for (const e of W.enemies) if (!e.dead) {
    e.bumped = false; e.air = false; const back = { x: e.x, y: e.y };
    if (e.held) holdStep(e, dt); else if (e.buried > 0) { e.buried -= dt; e.kx = e.ky = 0; } else updateEnemy(e, dt);
    e.x += e.kx * dt; e.y += e.ky * dt; const k = decay(0.01, dt); e.kx *= k; e.ky *= k;
    if (e.pull) pullStep(e, dt);
    if (!e.air) {   // 在空中（跳躍）飛過石頭、柱子不算撞到：落點出招前就夾在地板上了
      const c = clampTo(fightRoom(), e.x, e.y, e.r, back), wall = (c.x !== e.x || c.y !== e.y) && { x: c.x !== e.x, y: c.y !== e.y };
      e.x = c.x; e.y = c.y;
      pushOutOfPillars(e);
      slamCheck(e, wall, dt);
    }
    buryCheck(e);
  }
  separate();
  updateDummies(dt);
  runJobs(dt);
  if (W.boss && W.boss.hp > 0) { if (W.boss.held) holdStep(W.boss, dt); if (W.boss.stopT > 0) W.boss.stopT -= dt; else updateBoss(dt); }
  W.enemies = W.enemies.filter(e => !e.dead);
  updateLobs(dt);
  updateZones(dt);
  for (const q of W.pits) q.t += dt;
  W.pits = W.pits.filter(q => q.t < q.life);
  updateOrbs(dt);
  updateStones(dt);
  updateBullets(dt);
  updateTele(dt);
  updateRevive(dt);
  for (const p of W.players) if (!p.gone) syncGemHp(p);   // 血量上限寶石
  checkEnd();
}

// ---------- 練習木樁（起點房間）----------
//   不會走、不會打人；擊退、鏟起、撞牆照常，控制結束彈回原位。每人打的每秒傷害分開算（房主算、快照送）
function makeDummy(room) {
  const K = CFG.DUMMY, t = inRoom(room, K.at[0], K.at[1]), spots = roomSpots(room);
  const at = spots.reduce((b, s) => (Math.hypot(s.x - t.x, s.y - t.y) < Math.hypot(b.x - t.x, b.y - t.y) ? s : b), spots[0]);
  return newEnemy({ type: 'dummy', dummy: 1, room: room.id, x: at.x, y: at.y, hx: at.x, hy: at.y, r: K.r, hp: K.hp, maxhp: K.hp, cd: 0, log: [], dps: {}, dpsT: 0, hitT: -9, hitDir: 1 });
}
function dummyHit(e, slot, dmg, from) {
  if (!slot) return;
  e.log.push([W.t, slot, dmg]);
  if (from) { e.hitT = W.t; e.hitDir = e.x >= from.x ? 1 : -1; }   // 上半身往打過來的反方向晃（畫面）
}
// 打到 0：原位補滿、身上的東西清掉
function dummyReset(e) {
  if (e.held) { const p = playerBySlot(e.held.by); if (p) p.hold = null; }
  Object.assign(e, { hp: e.maxhp, x: e.hx, y: e.hy, kx: 0, ky: 0, stun: 0, vuln: 0, weak: 0, poison: 0, chill: 0, frozen: 0, shock: 0, held: null, buried: 0, slam: null, critUsed: null });
  emitFx({ k: 'die', rm: e.room, x: Math.round(e.x), y: Math.round(e.y), big: 0 });
}
function updateDummies(dt) {
  const K = CFG.DUMMY;
  for (const e of W.dummies) {
    e.bumped = false; const back = { x: e.x, y: e.y };
    if (e.held) holdStep(e, dt); else if (e.buried > 0) { e.buried -= dt; e.kx = e.ky = 0; } else if (e.stun > 0) e.stun -= dt;
    e.x += e.kx * dt; e.y += e.ky * dt; const k = decay(0.01, dt); e.kx *= k; e.ky *= k;
    if (e.pull) pullStep(e, dt);
    const c = clampTo(Run.rooms[e.room], e.x, e.y, e.r, back), wall = (c.x !== e.x || c.y !== e.y) && { x: c.x !== e.x, y: c.y !== e.y };
    e.x = c.x; e.y = c.y;
    pushOutOfPillars(e);
    slamCheck(e, wall, dt);
    buryCheck(e);
    // 沒被控制（暈、凍、鏟子上、埋著、還在飛）：彈回原位
    if (!e.held && !(e.buried > 0) && !(e.stun > 0) && !e.slam && !e.pull && Math.hypot(e.kx, e.ky) < 30) {
      const d = Math.hypot(e.hx - e.x, e.hy - e.y), s = K.back * dt;
      if (d <= s) { e.x = e.hx; e.y = e.hy; } else { e.x += (e.hx - e.x) / d * s; e.y += (e.hy - e.y) / d * s; }
    }
    if ((e.dpsT += dt) >= K.every) {   // 每秒傷害：最近 win 秒打的 ÷ 這段打了多久（剛開打不會被整段 win 秒攤薄）
      e.dpsT = 0; e.log = e.log.filter(L => W.t - L[0] < K.win);
      const out = {}, first = {};
      for (const [t, s, v] of e.log) { out[s] = (out[s] || 0) + v; if (!(first[s] <= t)) first[s] = t; }
      for (const s in out) out[s] = Math.round(out[s] / clamp(W.t - first[s], 1, K.win));
      e.dps = out;
    }
  }
}
// 坑：被推、被拋進來（還在飛）的小怪埋住，坑填掉；自己走進來不算
const pitAt = o => W.pits.find(q => Math.hypot(q.x - o.x, q.y - o.y) < q.r + o.r * 0.3);
function buryCheck(e) {
  const K = CFG.CARD;
  if (e.held || e.buried > 0 || Math.hypot(e.kx, e.ky) < K.buryV) return;
  const q = pitAt(e);
  if (!q) return;
  W.pits = W.pits.filter(x => x !== q);
  Object.assign(e, { x: q.x, y: q.y, kx: 0, ky: 0, slam: null, buried: K.buryT, st: 'move', t: 0 });
  e.stun = Math.max(e.stun, K.buryT);
  emitFx({ k: 'bury', x: Math.round(e.x), y: Math.round(e.y) });
}
// 鏟子上的怪：跟在鏟子前面、不能動；拿鏟子的人倒地、斷線、離開這間，或卡太久（自己電腦沒拋），就掉下來
function holdStep(e, dt) {
  const p = playerBySlot(e.held.by);
  e.held.t += dt;
  if (!p || p.down || p.gone || p.room !== (e.dummy ? e.room : W.room) || e.held.t > e.held.life) { if (p) p.hold = null; e.held = null; return; }
  if (e.held.pin) return;
  const d = p.r + e.r + 6;
  e.x = p.x + Math.cos(p.aim) * d; e.y = p.y + Math.sin(p.aim) * d; e.kx = e.ky = 0;
  e.stun = Math.max(e.stun, 0.2); e.st = 'move';
}
function updateStatuses(dt) {
  for (const e of (W.boss ? W.enemies.concat(W.boss) : W.enemies).concat(W.dummies)) if (e.critUsed && !gapOf(e)) e.critUsed = null;   // 破綻結束：下一個重新算（王鑽在地下不在 allEnemies，也要清）
  for (const e of allEnemies().concat(W.dummies)) {
    e.vuln = Math.max(0, e.vuln - dt); e.weak = Math.max(0, e.weak - dt); e.taunt = Math.max(0, e.taunt - dt);
    e.frozen = Math.max(0, (e.frozen || 0) - dt); e.shock = Math.max(0, (e.shock || 0) - dt);
    if (e.chill > 0 && (e.chillT = (e.chillT || 0) + dt) > S.chill.keep) e.chill = 0;
    e.flash = Math.max(0, (e.flash || 0) - dt);
    if (e.poison > 0) {
      e.poisonT += dt;
      if (e.poisonT >= S.poison.every) {
        e.poisonT = 0;
        const vul = e.vuln > 0 ? S.vuln.mul : 1, dmg = e.poison * vul, by = e.poisonBy;
        e.hp -= dmg;
        if (e.dummy) dummyHit(e, by, dmg);
        else if (W.stats[by]) { W.stats[by].dmg += dmg; W.stats[by].poison += dmg; critStat(W.stats[by], dmg, null); }
        if (vul > 1 && !e.dummy && e.vulnBy && e.vulnBy !== by && W.stats[e.vulnBy]) W.stats[e.vulnBy].assist += dmg - dmg / vul;
        emitFx({ k: 'num', x: Math.round(e.x), y: Math.round(e.y - e.r - 10), v: Math.round(dmg), c: '#8cff5a' });
        e.poison--;
        checkDeath(e);
      }
    } else e.poisonT = 0;
  }
}

// 小怪互相推開
function separate() {
  const L = W.enemies;
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const a = L[i], b = L[j], d = Math.hypot(a.x - b.x, a.y - b.y), R = a.r + b.r;
    if (d < R && d > 0.01) { const k = (R - d) / d * 0.5, ox = (a.x - b.x) * k, oy = (a.y - b.y) * k; a.x += ox / 2; a.y += oy / 2; b.x -= ox / 2; b.y -= oy / 2; }
  }
}

// 丟出去的落點：從人往目標一路飛，碰到牆就停在牆邊（不能丟穿牆、隔著關著的門丟到門後的怪）
//   能飛的地方＝自己這間＋開著的門外走道（到隔壁的牆前面為止）；打架時門關著，只有這間
function lobArea(room) {
  const B = [[0, 0, A.w, A.h]];
  if (room && roomCalm(room)) {
    const H = CFG.RUN.hall - 2;
    for (const d of openDoors(room)) B.push(d === 'e' ? [A.w, 0, A.w + H, A.h] : d === 'w' ? [-H, 0, 0, A.h] : d === 's' ? [0, A.h, A.w, A.h + H] : [0, -H, A.w, 0]);
  }
  const O = roomOrg(room);
  return B.map(b => [b[0] + O.x, b[1] + O.y, b[2] + O.x, b[3] + O.y]);
}
function lobLand(p, tx, ty) {
  const B = lobArea(roomOf(p)), inside = (x, y) => floorAt(x, y) && B.some(b => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]);   // 範圍裡、而且是地板（房型的石頭擋得住）
  const n = Math.ceil(Math.hypot(tx - p.x, ty - p.y) / 4);
  let at = { x: p.x, y: p.y };
  for (let i = 1; i <= n; i++) { const q = { x: p.x + (tx - p.x) * i / n, y: p.y + (ty - p.y) * i / n }; if (!inside(q.x, q.y)) break; at = q; }
  return at;
}
const inFightRoom = (x, y) => { const fr = fightRoom(), o = fr && roomOrg(fr); return !!fr && x >= o.x && y >= o.y && x <= o.x + A.w && y <= o.y + A.h && floorAt(x, y); };
function updateLobs(dt) {
  for (const o of W.lobs) {
    o.t += dt;
    if (o.t < o.dur + (o.fz || 0)) continue;
    o.done = true;
    const p = playerBySlot(o.slot);
    if (!p) continue;
    const L = moveDef(p, o.key);
    if (!L) continue;
    const r = L.r, got = (inFightRoom(o.x1, o.y1) ? allEnemies() : []).concat(W.dummies).filter(e => Math.hypot(e.x - o.x1, e.y - o.y1) < r + e.r);
    emitFx({ k: 'splash', rm: p.room, x: Math.round(o.x1), y: Math.round(o.y1), r: Math.round(r) });
    // 毒不怕盾；擊退從落點往外推
    if (!got.length) continue;
    const ev = { p, def: L, at: { x: o.x1, y: o.y1 }, got, bonus: 0 };
    runFx(L, 'bonus', ev);
    const extra = chainDmg(o.cb) + ev.bonus;
    for (const e of got) hitEnemy(e, L.dmg + extra, o.slot, Object.assign({}, L, { ignoreShield: 1, from: { x: o.x1, y: o.y1 } }, extra ? { big: 1 } : null));
    runFx(L, 'host', ev);
  }
  W.lobs = W.lobs.filter(o => !o.done);
}

const outOfRoom = (b, pad) => { const c = clampTo(fightRoom(), b.x, b.y, -pad); return c.x !== b.x || c.y !== b.y || !floorAt(b.x, b.y); };   // 飛出那一格或撞到石頭
// 聖域：時間到就消失；怪站在裡面就一直虛弱
function updateZones(dt) {
  for (const z of W.zones) {
    z.t += dt;
    for (const e of allEnemies().concat(W.dummies)) if (dist(e, z) < z.r + e.r) { e.weak = Math.max(e.weak, CFG.CARD.zoneWeak); e.weakBy = z.slot; }
  }
  W.zones = W.zones.filter(z => z.t < z.life);
}
function updateBullets(dt) {
  for (const b of W.eb) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (b.life <= 0 || outOfRoom(b, 20) || inPillar(b.x, b.y, b.r * 0.5)) { b.dead = true; continue; }
    const shield = W.enemies.find(e => e.held && !e.held.pin && Math.hypot(e.x - b.x, e.y - b.y) < e.r + b.r);   // 鏟子上的怪替人擋子彈（牠照樣扣血）
    if (shield) { b.dead = true; hitEnemy(shield, b.dmg, 0, { ignoreShield: 1 }); continue; }
    for (const p of fighters()) {
      if (Math.hypot(p.x - b.x, p.y - b.y) > p.r * 0.8 + b.r) continue;
      // 守墓騎士的盾：正面飛來的子彈擋掉
      const C = CHARS[p.char];
      // 擺架勢時讓架勢先接（接到才會反擊）；平常盾牌（被動）擋正面的
      if (!p.stance && C.shieldArc && Math.abs(angDiff(p.aim, Math.atan2(b.y - p.y, b.x - p.x))) < C.shieldArc / 2) { b.dead = true; emitFx({ k: 'block', x: Math.round(b.x), y: Math.round(b.y) }); break; }
      if (hurtPlayer(p, b.dmg, enemyById(b.from)) || p.stance) { b.dead = true; break; }   // 架勢接住的子彈也消失
    }
  }
  W.eb = W.eb.filter(b => !b.dead);
}

// 地上的預警紅圈，時間到就炸
function updateTele(dt) {
  for (const c of W.tele) {
    c.t += dt;
    if (c.t < c.dur) continue;
    c.done = true;
    // 爆屍：還活著才炸，炸完自己死掉，旁邊的蟲也會痛
    if (c.boom) {
      const e = W.enemies.find(x => x.id === c.boom);
      if (!e || e.dead) continue;
      e.hp = 0; checkDeath(e);
      for (const o of allEnemies()) if (o !== e && Math.hypot(o.x - c.x, o.y - c.y) < c.r + o.r) hitEnemy(o, ENEMIES.bomber.friendly, 0, { ignoreShield: 1 });
    }
    emitFx({ k: 'eboom', x: Math.round(c.x), y: Math.round(c.y), r: c.r });
    const src = c.src ? enemyById(c.src) : W.boss;
    for (const p of W.players) if (p.room === W.room && Math.hypot(p.x - c.x, p.y - c.y) < c.r + p.r * 0.5) { if (hurtPlayer(p, c.dmg, src) && c.kb) pushPlayer(p, c.x, c.y, c.kb); }
  }
  W.tele = W.tele.filter(c => !c.done);
}

function updateRevive(dt) {
  const R0 = CFG.REVIVE;
  for (const p of W.players) {
    if (!p.down || p.gone) continue;
    // 驅魔神官（被動）在旁邊：救得比較快、救起來血比較多
    const helpers = alivePlayers().filter(q => q.room === p.room && dist(q, p) < R0.r);
    const rate = Math.max(1, ...helpers.map(q => passiveOf(q).revive || 1)) * (1 + helpers.reduce((v, q) => v + gemStats(q.slot).revive, 0)), hp = Math.max(R0.hp, ...helpers.map(q => passiveOf(q).reviveHp || 0));   // 救人寶石：旁邊每個人的加起來
    p.rev = helpers.length ? p.rev + rate * dt / R0.time : Math.max(0, p.rev - dt / R0.time);
    if (p.rev >= 1) {
      p.down = false; p.rev = 0; p.hp = p.maxhp * hp; p.inv = R0.inv; emitFx({ k: 'revive', s: p.slot, x: Math.round(p.x), y: Math.round(p.y), rm: p.room });
      const by = helpers.filter(q => gemStats(q.slot).fx.reviveCd);   // 合成（右鍵＋幫隊友）：救起時兩人右鍵冷卻清掉
      if (by.length) { giveTo(p, by[0], 'cdclear'); for (const q of by) giveTo(q, q, 'cdclear'); }
    }
  }
}

function checkEnd() {
  const fr = fightRoom();
  if (W.boss && W.boss.hp <= 0 && isLastFloor() && fr && ROOM_KINDS[fr.kind].boss) return endFight(true);
  if (!W.players.some(p => !p.down && !p.gone)) return endFight(false);
}
function endFight(win) {
  W.mode = 'end';
  W.result = { win, t: W.t, floor: Run.floor, room: W.room, bossLeft: W.boss ? Math.max(0, W.boss.hp) / W.boss.maxhp : 1 };
  if (win) emitFx({ k: 'bossdie', x: Math.round(W.boss.x), y: Math.round(W.boss.y) });
  emitFx({ k: win ? 'win' : 'lose' });
}
