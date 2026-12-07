// 機關盡出 · sim.js：戰鬥的模擬
//   房主（或單人）跑完整的世界：敵人、王、子彈、狀態、傷害
//   每個玩家自己的移動、出招判定在自己的電腦算（stepPlayer），打中誰用 W.report 交給房主套用（applyAct）
//   這個檔案不碰畫面、不碰網路：畫面要做事就 emitFx；main.js 接上 W.onFx、W.onLocalFx、W.report、W.viewPos
'use strict';

const W = {
  mode: 'idle',      // 'factory'（工廠）| 'fight' | 'end'
  t: 0, players: [], enemies: [], boss: null, eb: [], lobs: [], tele: [],
  wave: -1, waveT: 0, started: false, pending: [], hpMul: 1, nextId: 1, stats: {}, result: null,
  onFx: null, onLocalFx: null,
  report: null,      // (p, msg)：自己的招打中誰 → 交給房主（單人、房主直接 applyAct）
  viewPos: e => e,   // 出招判定用的敵人位置（隊友那邊用畫面上的位置：看到什麼就打到什麼）
};
const emitFx = ev => { if (W.onFx) W.onFx(ev); };
const emitLocal = ev => { if (W.onLocalFx) W.onLocalFx(ev); };
const nid = () => W.nextId++;
const A = CFG.ARENA, S = CFG.STATUS;

function worldStart(roster) {
  const n = roster.length;
  Object.assign(W, { mode: 'fight', t: 0, enemies: [], boss: null, eb: [], lobs: [], tele: [], wave: -1, waveT: 1.2, nextId: 1, result: null, hpMul: 1 + CFG.HP_PER_PLAYER * (n - 1), started: false, pending: [] });
  W.players = roster.map((r, i) => {
    const ch = CHARS[r.char] ? r.char : 'blade', C = CHARS[ch];
    return {
      slot: r.slot, name: r.name, char: ch, color: CFG.COLORS[(r.slot - 1) % CFG.COLORS.length],
      x: A.w / 2 + (i - (n - 1) / 2) * 70, y: A.h / 2 + 120, r: CFG.PLAYER.r, aim: -Math.PI / 2, aimX: A.w / 2, aimY: 0,
      vx: 0, vy: 0, kx: 0, ky: 0, dashT: 0, dashCd: 0, dInv: 0, inv: 1, hp: C.hp, maxhp: C.hp, down: false, rev: 0, gone: false,
      str: 0, strT: 0, strBy: 0, armor: 0, cd: 0, lmbCd: 0, act: null, comboStep: -1, comboT: 0,
      // 打法型：連段倍率（房主算）、追的計數和衝刺後的時間（自己電腦算）
      combo: 1, cLast: null, cT: 0, recent: [], chaseId: 0, chaseN: 0, chaseT: 0, dashAge: 99, lastDashW: -99,
    };
  });
  W.stats = {};
  for (const p of W.players) W.stats[p.slot] = { dmg: 0, assist: 0, poison: 0, taken: 0, downs: 0, status: { vuln: 0, weak: 0, poison: 0, str: 0 }, types: {}, comboSum: 0, comboN: 0 };
  Fac.init(roster);
  enterFactory();   // 開局先進工廠：選起始的型、選第一間房
}

const alivePlayers = () => W.players.filter(p => !p.down && !p.gone);
const playerBySlot = s => W.players.find(p => p.slot === s);
const allEnemies = () => (W.boss && W.boss.hp > 0 && !W.boss.under ? [W.boss] : []).concat(W.enemies.filter(e => !e.dead && !(e.spawnT > 0)));
const curRoom = () => (W.wave >= 0 && Fac.rooms[W.wave]) || null;
const enemyById = id => (W.boss && W.boss.id === id ? W.boss : W.enemies.find(e => e.id === id));

// ---------- 傷害與狀態 ----------
// 盾蟲：從正面來的攻擊擋掉（被打暈時盾放下）
function shieldBlocks(e, from) {
  if (e.type !== 'shield' || e.stun > 0 || !from) return false;
  return Math.abs(angDiff(e.a, angTo(e, from))) < ENEMIES.shield.arc / 2;
}

// 打敵人：(基礎傷害 ＋ 力量) × 易傷 × 打法型的倍率（mods.mul）；mods 帶狀態（vuln/weak 秒數、poison 層數、stun、kb）
function hitEnemy(e, base, slot, mods = {}) {
  if (!e || e.dead || e.hp <= 0) return 0;
  const P = playerBySlot(slot), st = W.stats[slot], boss = e === W.boss;
  if (!mods.ignoreShield && shieldBlocks(e, mods.from)) {
    emitFx({ k: 'block', x: Math.round(e.x + Math.cos(e.a) * e.r), y: Math.round(e.y + Math.sin(e.a) * e.r) });
    if (mods.breakShield) { e.stun = mods.stun || 1; e.st = 'move'; e.t = 0; emitFx({ k: 'guardbreak', x: Math.round(e.x), y: Math.round(e.y) }); }
    return 0;
  }
  const str = P && P.str > 0 && !mods.noStr ? P.str : 0;
  const vul = e.vuln > 0 ? S.vuln.mul : 1;
  const dmg = (base + str * S.str.per) * vul * (mods.mul || 1);
  if (dmg > 0) {
    e.hp -= dmg; e.flash = 0.1;
    if (st) st.dmg += dmg;
    // 隊友加成：別人上的易傷、別人給的力量，多打出來的那部分記在他名下
    if (vul > 1 && e.vulnBy && e.vulnBy !== slot && W.stats[e.vulnBy]) W.stats[e.vulnBy].assist += dmg - dmg / vul;
    if (str && P.strBy && P.strBy !== slot && W.stats[P.strBy]) W.stats[P.strBy].assist += str * S.str.per * vul;
    emitFx({ k: 'num', x: Math.round(e.x + rand(-10, 10)), y: Math.round(e.y - e.r), v: Math.round(dmg), c: (mods.mul || 1) > 1 ? '#ffd84d' : vul > 1 ? '#ffb14a' : '#ffffff', big: mods.heavy || (mods.mul || 1) >= 3 ? 1 : 0 });
  }
  if (mods.vuln) { e.vuln = Math.max(e.vuln, mods.vuln); e.vulnBy = slot; if (st) st.status.vuln++; }
  if (mods.weak) { e.weak = Math.max(e.weak, mods.weak); e.weakBy = slot; if (st) st.status.weak++; }
  if (mods.poison) { e.poison += mods.poison; e.poisonBy = slot; if (st) st.status.poison += mods.poison; }
  if (!boss) {
    if (mods.stun) { e.stun = Math.max(e.stun, mods.stun); e.st = 'move'; e.t = 0; }
    // 擊退：記下是誰打退的（撞牆型，types.js 的 checkSlam）
    if (mods.kb && mods.from) { const a = angTo(mods.from, e), kb = mods.kb * (P ? kbMul(build(slot)) : 1); e.kx += Math.cos(a) * kb; e.ky += Math.sin(a) * kb; e.kbBy = slot; e.kbT = W.t; }
  }
  checkDeath(e);
  return dmg;
}
function checkDeath(e) {
  if (e.hp > 0 || e.dead || e === W.boss) return;
  e.dead = true;
  emitFx({ k: 'die', x: Math.round(e.x), y: Math.round(e.y), big: e.r > 14 ? 1 : 0 });
}

function hurtPlayer(p, dmg, src) {
  if (!p || p.down || p.gone || p.inv > 0 || p.dInv > 0) return false;
  if (src && src.weak > 0) dmg *= S.weak.mul;
  const absorbed = Math.min(p.armor, dmg);
  p.armor -= absorbed; dmg -= absorbed;
  p.hp -= dmg; p.inv = CFG.PLAYER.hitInv;
  W.stats[p.slot].taken += dmg;
  emitFx({ k: 'hurt', s: p.slot, x: Math.round(p.x), y: Math.round(p.y), v: Math.round(dmg), arm: absorbed > 0 ? 1 : 0 });
  if (p.hp <= 0) {
    p.hp = 0; p.down = true; p.rev = 0; p.act = null; W.stats[p.slot].downs++;
    emitFx({ k: 'down', s: p.slot, x: Math.round(p.x), y: Math.round(p.y) });
  }
  return true;
}

// 推開玩家：隊友的角色在他自己的電腦上動，所以發事件給他
function pushPlayer(p, fx, fy, speed) {
  const a = Math.atan2(p.y - fy, p.x - fx), vx = Math.cos(a) * speed, vy = Math.sin(a) * speed;
  p.kx += vx; p.ky += vy;
  emitFx({ k: 'push', s: p.slot, vx: Math.round(vx), vy: Math.round(vy) });
}

function giveStr(p, n, by) {
  p.str += n; p.strT = S.str.dur; p.strBy = by;
  if (W.stats[by]) W.stats[by].status.str += n;
}

// ---------- 套用玩家的招（房主） ----------
// m = { k: 'hit', key, ids, a, ty（自己電腦判斷的型） } | { k: 'vial', tx, ty } | { k: 'detonate' } | { k: 'roar' } | { k: 'dash' }
// 房主自己判斷的型（毒瓶、引爆這種在房主算打中誰的）：掃、反
function hostTypes(p, n) {
  const B = build(p.slot), out = [];
  if (n >= sweepN(B)) out.push('sweep');
  if (W.t - p.lastDashW <= counterT(B)) out.push('counter');
  return out;
}
const ACT_APPLY = {
  hit(p, m) {
    const def = moveDef(p, m.key);
    if (!def || !Array.isArray(m.ids)) return;
    const a = +m.a || 0;
    // 突進斬從背後看是從起點砍過來的：盾蟲照起點判斷擋不擋
    const from = def.dist ? { x: p.x - Math.cos(a) * def.dist, y: p.y - Math.sin(a) * def.dist } : p;
    const got = [];
    for (const id of m.ids.slice(0, 30)) {
      const e = enemyById(id);
      if (e && dist(e, p) <= (def.range || def.dist || 100) + e.r + 160) got.push(e);   // 太遠的不算（隊友畫面和房主差太多）
    }
    const tm = typeMul(p, Array.isArray(m.ty) ? m.ty : [], got.length);
    if (tm) typeFx(p, tm, got[0]);
    for (const e of got) hitEnemy(e, def.dmg, p.slot, Object.assign({ from }, def, tm ? { mul: tm.all * tm.perE(e) } : {}));
  },
  vial(p, m) {
    const L = moveDef(p, 'lmb'), tx = +m.tx || p.x, ty = +m.ty || p.y, d = Math.hypot(tx - p.x, ty - p.y), k = d > L.range ? L.range / d : 1;
    W.lobs.push({ id: nid(), slot: p.slot, x0: p.x, y0: p.y, x1: p.x + (tx - p.x) * k, y1: p.y + (ty - p.y) * k, t: 0, dur: L.fly });
  },
  detonate(p) {
    const D = moveDef(p, 'rmb'), r = D.r, got = allEnemies().filter(e => e.poison > 0 && dist(e, p) <= r);
    emitFx({ k: 'detonate', x: Math.round(p.x), y: Math.round(p.y), r: Math.round(r) });
    const tm = typeMul(p, hostTypes(p, got.length), got.length);
    if (tm) typeFx(p, tm, got[0]);
    for (const e of got) {
      const n = e.poison; e.poison = 0; e.popped = n;
      emitFx({ k: 'pop', x: Math.round(e.x), y: Math.round(e.y), n });
      hitEnemy(e, n * D.per, p.slot, { ignoreShield: 1, heavy: 1, noStr: 1, mul: tm ? tm.all * tm.perE(e) : 1 });
    }
  },
  dash(p) { p.lastDashW = W.t; },   // 衝刺：房主記下時間（房主算的招要判斷「反」）
  roar(p) {
    const R0 = moveDef(p, 'rmb'), r = R0.r;
    emitFx({ k: 'roar', s: p.slot, x: Math.round(p.x), y: Math.round(p.y), r: Math.round(r) });
    for (const q of alivePlayers()) if (dist(q, p) <= r) { giveStr(q, R0.str, p.slot); q.armor = Math.min(S.armor.max, q.armor + R0.armor); }
    for (const e of allEnemies()) if (dist(e, p) <= r + 120) { e.taunt = R0.taunt; e.tauntBy = p.slot; }
  },
};
function applyAct(p, m) {
  if (!p || p.down || p.gone || W.mode !== 'fight' || !m || !ACT_APPLY[m.k]) return;
  ACT_APPLY[m.k](p, m);
}
const report = (p, m) => (W.report ? W.report(p, m) : applyAct(p, m));

// ---------- 自己的角色：移動、衝刺、出招（在自己的電腦算） ----------
// inp = { mx, my, dash, lmb（按住）, rmb（這幀按下）, aim, ax, ay（準星的世界座標） }
function stepPlayer(p, inp, dt) {
  const P = CFG.PLAYER, D = P.dash, C = movesOf(p);
  p.dashCd = Math.max(0, p.dashCd - dt); p.dashT = Math.max(0, p.dashT - dt); p.dInv = Math.max(0, p.dInv - dt);
  p.cd = Math.max(0, p.cd - dt); p.lmbCd = Math.max(0, p.lmbCd - dt); p.comboT = Math.max(0, p.comboT - dt);
  p.dashAge += dt; p.chaseT -= dt; if (p.chaseT <= 0) { p.chaseN = 0; p.chaseId = 0; }
  // 按鍵緩衝：揮砍中、冷卻快好時按的鍵先記住，能出的時候馬上出
  const B = P.buffer;
  p.bufL = inp.lmbP ? B : Math.max(0, (p.bufL || 0) - dt);
  p.bufR = inp.rmb ? B : Math.max(0, (p.bufR || 0) - dt);
  p.bufD = inp.dash ? B : Math.max(0, (p.bufD || 0) - dt);
  if (p.down || p.gone) { p.vx = p.vy = p.kx = p.ky = 0; p.act = null; return; }
  if (!p.act || p.act.kind !== 'dashslash') p.aim = inp.aim;
  p.aimX = inp.ax; p.aimY = inp.ay;
  let mx = inp.mx, my = inp.my; const l = Math.hypot(mx, my);
  if (l > 1) { mx /= l; my /= l; }
  // 衝刺：可以取消揮砍（突進斬中不行）
  if (p.bufD > 0 && p.dashCd <= 0 && !(p.act && p.act.kind === 'dashslash')) {
    p.act = null; p.bufD = 0; p.hitStop = 0;
    p.dashT = D.time; p.dashCd = D.cd; p.dInv = D.inv; p.dashA = l > 0.1 ? Math.atan2(my, mx) : p.aim; p.dashAge = 0;
    report(p, { k: 'dash' });
  }
  if (p.dashT <= 0) {
    const free = !p.act || (p.act.kind === 'swing' && p.act.def.cancel && p.act.t >= p.act.def.cancel && !p.hitStop);
    if (p.bufR > 0 && p.cd <= 0 && free) { p.bufR = 0; startRmb(p, C); }
    else if ((inp.lmb || p.bufL > 0) && free && p.lmbCd <= 0) { p.bufL = 0; startLmb(p, C); }
  }
  // 打中的停頓：招式的時間和往前踏都停一下
  const stop = p.hitStop > 0;
  if (stop) p.hitStop = Math.max(0, p.hitStop - dt);
  if (p.act) stepAct(p, C, stop ? 0 : dt);
  // 速度：衝刺 > 招式自帶的位移 > 走路（出招時走路變慢）
  let vx, vy;
  if (p.dashT > 0) { vx = Math.cos(p.dashA) * D.speed; vy = Math.sin(p.dashA) * D.speed; }
  else if (p.act && p.act.moveT && p.act.t < p.act.moveT) { const k = stop ? 0 : 1; vx = p.act.vx * k; vy = p.act.vy * k; }
  else { const sp = CHARS[p.char].speed * (p.act ? P.actSlow : 1); vx = mx * sp; vy = my * sp; }
  p.vx = vx; p.vy = vy;
  p.x = clamp(p.x + (vx + p.kx) * dt, p.r, A.w - p.r);
  p.y = clamp(p.y + (vy + p.ky) * dt, p.r, A.h - p.r);
  pushOutOfPillars(p);
  if (!(p.act && p.act.kind === 'dashslash') && p.dashT <= 0) pushOutOfEnemies(p);
  const k = decay(0.003, dt); p.kx *= k; p.ky *= k;
}

// 角色不能穿過敵人（衝刺、突進斬可以）
function pushOutOfEnemies(p) {
  for (const e of allEnemies()) {
    const v = W.viewPos(e), d = Math.hypot(p.x - v.x, p.y - v.y), R0 = p.r + e.r - 2;
    if (d < R0 && d > 0.01) { p.x = v.x + (p.x - v.x) / d * R0; p.y = v.y + (p.y - v.y) / d * R0; }
  }
}

function startLmb(p, C) {
  const L = C.lmb, a = p.aim;
  if (L.kind === 'combo') {
    const step = p.comboT > 0 ? (p.comboStep + 1) % L.steps.length : 0, s = L.steps[step];
    p.comboStep = step; p.comboT = s.dur + L.window;
    p.act = { kind: 'swing', key: 'lmb' + step, def: s, t: 0, dur: s.dur, a, done: false };   // 普攻不位移：出招時照常走，只是變慢
  } else if (L.kind === 'bash') {
    p.lmbCd = L.every;
    p.act = { kind: 'swing', key: 'lmb', def: L, t: 0, dur: L.dur, a, done: false };
  } else if (L.kind === 'vial') {
    p.lmbCd = L.every;
    p.act = { kind: 'throw', key: 'lmb', t: 0, dur: L.cast, a };
    report(p, { k: 'vial', tx: Math.round(p.aimX), ty: Math.round(p.aimY) });
  }
  emitLocal({ k: 'act', s: p.slot, key: p.act.key, a: +a.toFixed(2) });
}

function startRmb(p, C) {
  const R0 = C.rmb, a = p.aim;
  p.cd = R0.cd;
  if (R0.kind === 'dashslash') {
    startDashSeg(p, R0, a, 0);
  } else {
    p.act = { kind: 'cast', key: 'rmb', t: 0, dur: 0.25, a };
    report(p, { k: R0.kind });
  }
  emitLocal({ k: 'act', s: p.slot, key: 'rmb', a: +a.toFixed(2) });
}

// 突進斬的一段（加工「切割」會多幾段）：seg＝第幾段，招式代號 rmb、rmb1、rmb2…
function startDashSeg(p, R0, a, seg) {
  const d = seg ? movesOf(p).defs['rmb' + seg] : R0;
  p.act = { kind: 'dashslash', key: seg ? 'rmb' + seg : 'rmb', def: d, seg, t: 0, dur: R0.dur, a, x0: p.x, y0: p.y, moveT: R0.dur, vx: Math.cos(a) * d.dist / R0.dur, vy: Math.sin(a) * d.dist / R0.dur };
  p.dInv = R0.dur + 0.1;
  if (seg) emitLocal({ k: 'act', s: p.slot, key: p.act.key, a: +a.toFixed(2) });
}
// 打中：判斷型（自己電腦），跟打中誰一起交給房主
const reportHit = (p, key, ids, a) => report(p, { k: 'hit', key, ids, a: +a.toFixed(3), ty: judgeHit(p, ids) });
function stepAct(p, C, dt) {
  const act = p.act;
  act.t += dt;
  if (act.kind === 'swing' && !act.done && act.t >= act.def.hitAt) {
    act.done = true;
    const ids = coneHits(p, act.a, act.def.range, act.def.arc);
    if (ids.length) {
      reportHit(p, act.key, ids, act.a);
      // 手感：自己電腦馬上停頓＋火花（不等房主）；砍到盾只有一點點停頓
      const blocked = ids.every(id => { const e = enemyById(id); return e && shieldBlocks(e, p); });
      p.hitStop = (act.def.hitStop || 0) * (blocked ? 0.5 : 1);
      if (W.onLocalHit) W.onLocalHit(p, ids, act, blocked);
    }
  }
  if (act.t >= act.dur) {
    p.act = null;
    if (act.kind === 'dashslash') {
      const ids = segmentHits(act.x0, act.y0, p.x, p.y, act.def.width);
      if (ids.length) reportHit(p, act.key, ids, act.a);
      // 加工：再衝一段、或衝完轉一圈
      if (act.seg + 1 < (C.rmb.segs || 1)) startDashSeg(p, C.rmb, act.a, act.seg + 1);
      else if (C.defs.rmbS) { const d = C.defs.rmbS; p.act = { kind: 'swing', key: 'rmbS', def: d, t: 0, dur: d.dur, a: act.a, done: false }; emitLocal({ k: 'act', s: p.slot, key: 'rmbS', a: +act.a.toFixed(2) }); }
    }
  }
}

// 扇形範圍內的敵人（用 W.viewPos：隊友那邊照畫面上的位置判定）
function coneHits(p, a, range, arc) {
  const out = [];
  for (const e of allEnemies()) {
    const v = W.viewPos(e), d = Math.hypot(v.x - p.x, v.y - p.y);
    if (d - e.r > range) continue;
    const slack = Math.atan2(e.r, Math.max(d, 1));
    if (d < e.r + p.r || Math.abs(angDiff(a, Math.atan2(v.y - p.y, v.x - p.x))) <= arc / 2 + slack) out.push(e.id);
  }
  return out;
}
function segmentHits(x0, y0, x1, y1, w) {
  const out = [], dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1;
  for (const e of allEnemies()) {
    const v = W.viewPos(e), t = clamp(((v.x - x0) * dx + (v.y - y0) * dy) / L2, 0, 1);
    if (Math.hypot(v.x - (x0 + dx * t), v.y - (y0 + dy * t)) < w + e.r) out.push(e.id);
  }
  return out;
}

function pushOutOfPillars(o) {
  for (const [x, y, r] of CFG.PILLARS) {
    const d = Math.hypot(o.x - x, o.y - y), R = r + o.r;
    if (d < R && d > 0.01) { o.x = x + (o.x - x) / d * R; o.y = y + (o.y - y) / d * R; o.bumped = true; }
  }
}
const inPillar = (x, y, pad = 0) => CFG.PILLARS.some(([px, py, r]) => Math.hypot(x - px, y - py) < r + pad);

// ---------- 每幀（房主、單人） ----------
function worldUpdate(dt) {
  if (W.mode !== 'fight') return;
  W.t += dt;
  for (const p of W.players) {
    p.inv = Math.max(0, p.inv - dt);
    if (p.strT > 0) { p.strT -= dt; if (p.strT <= 0) { p.str = 0; p.strBy = 0; } }
  }
  updateWaves(dt);
  if (W.mode !== 'fight') return;   // 剛進工廠
  updateStatuses(dt);
  for (const e of W.enemies) if (!e.dead) {
    e.bumped = false;
    updateEnemy(e, dt);
    e.x += e.kx * dt; e.y += e.ky * dt; const k = decay(0.01, dt); e.kx *= k; e.ky *= k;
    const x0 = e.x, y0 = e.y;
    e.x = clamp(e.x, e.r, A.w - e.r); e.y = clamp(e.y, e.r, A.h - e.r);
    pushOutOfPillars(e);
    checkSlam(e, e.x !== x0 || e.y !== y0 || e.bumped);
  }
  separate();
  if (W.boss && W.boss.hp > 0) updateBoss(dt);
  W.enemies = W.enemies.filter(e => !e.dead);
  updateLobs(dt);
  updateCombo(dt);
  updateBullets(dt);
  updateTele(dt);
  updateRevive(dt);
  checkEnd();
}

// 房間：進場等一下 → 分批放蟲 → 清完等一下 → 回工廠（王房打到結束）
function updateWaves(dt) {
  const room = curRoom();
  if (!room) return;
  if (!W.started) {
    W.waveT -= dt;
    if (W.waveT > 0) return;
    W.started = true; W.waveT = CFG.WAVE_GAP;
    emitFx({ k: 'wave', n: W.wave });
    if (room.boss) spawnBoss(room.boss); else { W.pending = roomQueue(room); spawnBatch(); }
    return;
  }
  // 王：最後一章打倒就贏（checkEnd）；不是最後一章就清掉小怪、回工廠進下一章
  if (room.boss) {
    if (!W.boss || W.boss.hp > 0 || isLastChapter()) return;
    if (!W.bossDown) { W.bossDown = true; W.waveT = 2.5; for (const e of W.enemies) e.dead = true; emitFx({ k: 'bossdie', x: Math.round(W.boss.x), y: Math.round(W.boss.y), mid: 1, kind: W.boss.kind }); }
    W.waveT -= dt;
    if (W.waveT <= 0) { W.bossDown = false; enterFactory(); }
    return;
  }
  const alive = W.enemies.filter(e => !e.dead).length;
  if (W.pending.length && alive < CFG.ROUTE.batchMin) spawnBatch();
  if (alive > 0 || W.pending.length) return;
  W.waveT -= dt;
  if (W.waveT <= 0) enterFactory();
}

function updateStatuses(dt) {
  for (const e of allEnemies()) {
    e.vuln = Math.max(0, e.vuln - dt); e.weak = Math.max(0, e.weak - dt); e.taunt = Math.max(0, e.taunt - dt);
    e.flash = Math.max(0, (e.flash || 0) - dt);
    if (e.poison > 0) {
      e.poisonT += dt;
      if (e.poisonT >= S.poison.every) {
        e.poisonT = 0;
        const vul = e.vuln > 0 ? S.vuln.mul : 1, dmg = e.poison * vul, by = e.poisonBy;
        e.hp -= dmg;
        if (W.stats[by]) { W.stats[by].dmg += dmg; W.stats[by].poison += dmg; }
        if (vul > 1 && e.vulnBy && e.vulnBy !== by && W.stats[e.vulnBy]) W.stats[e.vulnBy].assist += dmg - dmg / vul;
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

function updateLobs(dt) {
  for (const o of W.lobs) {
    o.t += dt;
    if (o.t < o.dur) continue;
    o.done = true;
    const p = playerBySlot(o.slot);
    if (!p) continue;
    const L = moveDef(p, 'lmb'), r = L.r, got = allEnemies().filter(e => Math.hypot(e.x - o.x1, e.y - o.y1) < r + e.r);
    emitFx({ k: 'splash', x: Math.round(o.x1), y: Math.round(o.y1), r: Math.round(r) });
    const tm = typeMul(p, hostTypes(p, got.length), got.length);
    if (tm) typeFx(p, tm, got[0]);
    for (const e of got) hitEnemy(e, L.dmg, o.slot, { poison: L.poison, ignoreShield: 1, mul: tm ? tm.all * tm.perE(e) : 1 });
  }
  W.lobs = W.lobs.filter(o => !o.done);
}

function updateBullets(dt) {
  for (const b of W.eb) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (b.life <= 0 || b.x < -20 || b.y < -20 || b.x > A.w + 20 || b.y > A.h + 20 || inPillar(b.x, b.y, b.r * 0.5)) { b.dead = true; continue; }
    for (const p of W.players) {
      if (p.down || p.gone || Math.hypot(p.x - b.x, p.y - b.y) > p.r * 0.8 + b.r) continue;
      // 守衛的盾：正面飛來的子彈擋掉
      const C = CHARS[p.char];
      if (C.shieldArc && Math.abs(angDiff(p.aim, Math.atan2(b.y - p.y, b.x - p.x))) < C.shieldArc / 2) { b.dead = true; emitFx({ k: 'block', x: Math.round(b.x), y: Math.round(b.y) }); break; }
      if (hurtPlayer(p, b.dmg, enemyById(b.from))) { b.dead = true; break; }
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
    // 自爆蟲：還活著才炸，炸完自己死掉，旁邊的蟲也會痛
    if (c.boom) {
      const e = W.enemies.find(x => x.id === c.boom);
      if (!e || e.dead) continue;
      e.hp = 0; checkDeath(e);
      for (const o of allEnemies()) if (o !== e && Math.hypot(o.x - c.x, o.y - c.y) < c.r + o.r) hitEnemy(o, ENEMIES.bomber.friendly, 0, { ignoreShield: 1 });
    }
    emitFx({ k: 'eboom', x: Math.round(c.x), y: Math.round(c.y), r: c.r });
    const src = c.src ? enemyById(c.src) : W.boss;
    for (const p of W.players) if (Math.hypot(p.x - c.x, p.y - c.y) < c.r + p.r * 0.5) { if (hurtPlayer(p, c.dmg, src) && c.kb) pushPlayer(p, c.x, c.y, c.kb); }
  }
  W.tele = W.tele.filter(c => !c.done);
}

function updateRevive(dt) {
  const R0 = CFG.REVIVE;
  for (const p of W.players) {
    if (!p.down || p.gone) continue;
    const helper = alivePlayers().some(q => dist(q, p) < R0.r);
    p.rev = helper ? p.rev + dt / R0.time : Math.max(0, p.rev - dt / R0.time);
    if (p.rev >= 1) { p.down = false; p.rev = 0; p.hp = p.maxhp * R0.hp; p.inv = R0.inv; emitFx({ k: 'revive', s: p.slot, x: Math.round(p.x), y: Math.round(p.y) }); }
  }
}

function checkEnd() {
  if (W.boss && W.boss.hp <= 0 && isLastChapter()) return endFight(true);
  if (!W.players.some(p => !p.down && !p.gone)) return endFight(false);
}
function endFight(win) {
  W.mode = 'end';
  W.result = { win, t: W.t, wave: W.wave, bossLeft: W.boss ? Math.max(0, W.boss.hp) / W.boss.maxhp : 1 };
  if (win) emitFx({ k: 'bossdie', x: Math.round(W.boss.x), y: Math.round(W.boss.y) });
  emitFx({ k: win ? 'win' : 'lose' });
}
