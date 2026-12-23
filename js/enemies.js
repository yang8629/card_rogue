// DECKSTRIKE · enemies.js：小怪表、行動（AI）、波次
//   每種怪的差別寫在 ENEMIES（數值＋ai 名稱），行動寫在 ENEMY_AI；流程只查表
//   e.st：'move' 走位 → 'wind' 蓄力（畫預兆） → 'act' 出招 → 'rec' 收招（ENEMIES 有 gap 的才算破綻）
'use strict';

const ENEMIES = {
  mite: { name: '屍蟲', hp: 22, r: 10, speed: 185, dmg: 6, ai: 'chase', every: 0.8 },
  charger: { name: '屍甲蟲', aim: 'far', hp: 70, r: 16, speed: 105, dmg: 16, ai: 'charge', reach: 290, wind: 0.65, dashSpeed: 640, dashTime: 0.4, rec: 0.9, gap: 1 },
  shield: { name: '骷髏盾兵', hp: 110, r: 18, speed: 78, dmg: 14, ai: 'shield', turn: 2.0, atkTurn: 1.0, arc: 2.2, reach: 74, wind: 0.55, swing: 1.9, rec: 0.75 },
  spitter: { name: '吐酸蟲', aim: 'swap', hp: 45, r: 14, speed: 120, dmg: 9, ai: 'spit', keep: 340, every: 2.6, wind: 0.8, shots: 3, bulletSpeed: 470 },
  // 爆屍：衝到身邊停下來閃紅圈，時間到就炸（炸到別的蟲也會痛）；在炸之前打死就不會炸
  bomber: { name: '爆屍', hp: 26, r: 11, speed: 215, dmg: 20, ai: 'bomb', reach: 60, wind: 0.8, blast: 80, friendly: 25 },
  // 墓穴蜘蛛：專跳最遠的玩家（後排），落點先出紅圈
  leaper: { name: '墓穴蜘蛛', aim: 'far', hp: 55, r: 13, speed: 150, dmg: 15, ai: 'leap', reach: 420, wind: 0.55, air: 0.5, rec: 1.0, blast: 66, gap: 1 },
  // 精英：精英房只有一隻（這層的 CFG.FLOORS[n].elites 抽一隻），小怪是牠自己生的（打死沒經驗；牠死了一起死）；cost＝打死拿的經驗
  // 屍巫：一直瞬移；站定後在玩家附近畫紫圈，唸完圈裡爬出骷髏；唸的時候被打夠痛（breakDmg×最大血）就斷掉、圈消失
  lich: { name: '屍巫', elite: 1, cost: 18, hp: 460, r: 16, speed: 0, dmg: 7, ai: 'lich', idle: 1.4, cast: 1.7, rec: 0.7, breakDmg: 0.05, breakStun: 2, circle: 62, summon: ['bones', 'bones'], cap: 3, minionSolo: 1, bolts: 3, bulletSpeed: 360, near: [180, 360], nearY: 260 },
  // 縫屍屠夫：瞄最遠的人丟鉤子（先出紅線，柱子擋得住），鉤到拉到面前接一記大砍；血少到 tear 撕下一塊肉變屍蟲
  butcher: { name: '縫屍屠夫', elite: 1, cost: 18, hp: 640, r: 22, speed: 72, dmg: 12, ai: 'hook', every: 1.3, hookCd: 4.5, aimT: 0.95, hookSpeed: 950, hookLen: 640, slashWind: 0.5, slash: 24, slashR: 115, swing: 2.4, rec: 1.1, tear: 0.4, tearN: 2 },
  // 孵化母蟲：很肉、幾乎不動，一直在旁邊下卵（卵打得破，放著幾秒孵出屍蟲）
  brood: { name: '孵化母蟲', elite: 1, cost: 18, hp: 700, r: 28, speed: 26, dmg: 14, ai: 'brood', every: 1.2, lay: 3.4, wind: 0.6, eggs: 2, layR: [110, 280], cap: 6 },
  // 巨角甲蟲：瞄準後直線衝到底；撞到牆或柱子暈 stun 秒、殼打開，這段時間受到 openMul 倍傷害；沒撞到就只是停下來喘
  horn: { name: '巨角甲蟲', elite: 1, cost: 18, hp: 600, r: 24, speed: 85, dmg: 22, ai: 'ram', every: 1.3, reach: 700, aimT: 1.0, lock: 0.75, ramSpeed: 820, ramMax: 1.5, stun: 2, openMul: 2, rec: 1.0 },
  // 精英生的
  bones: { name: '骷髏兵', hp: 20, r: 11, speed: 150, dmg: 7, ai: 'chase', every: 0.9 },
  egg: { name: '蟲卵', hp: 18, r: 11, speed: 0, dmg: 0, ai: 'egg', hatch: 4.5, into: ['mite', 'mite'] },
};

// 每種蟲幾點、從深度幾開始出現（深度＝離起點幾間＋每層 CFG.FLOOR.depthPer）
const ENEMY_COST = { mite: { cost: 1, from: 0 }, spitter: { cost: 2.5, from: 0 }, charger: { cost: 3, from: 0 }, shield: { cost: 3.5, from: 1 }, bomber: { cost: 1.5, from: 2 }, leaper: { cost: 3, from: 4 } };

// 一間戰鬥房的蟲：kind 房間種類（floor.js 的 ROOM_KINDS）、depth 深度 → [[種類, 隻數]]
function roomEnemies(kind, depth, floor = 0) {
  if (ROOM_KINDS[kind].solo) return [[pick(CFG.FLOORS[floor].elites), 1]];
  const WV = CFG.WAVES;
  let pts = (WV.budget + WV.budgetPer * depth) * (ROOM_KINDS[kind].budget || 1);
  const kinds = Object.keys(ENEMY_COST).filter(k => ENEMY_COST[k].from <= depth), list = {};
  // 每種先放一隻（有點數的話），剩下的隨機
  for (const k of shuffle(kinds.slice())) if (k !== 'mite' && pts >= ENEMY_COST[k].cost) { list[k] = 1; pts -= ENEMY_COST[k].cost; }
  while (pts >= 1) {
    const ok = kinds.filter(k => ENEMY_COST[k].cost <= pts), k = pick(ok);
    list[k] = (list[k] || 0) + 1; pts -= ENEMY_COST[k].cost;
  }
  return Object.entries(list);
}
const roomList = room => (room.list || []).map(([k, n]) => `${ENEMIES[k].name}×${n}`).join('、');

// 敵人找目標：被戰吼嘲諷的打守墓騎士；不然照表上的 aim：
//   'far' 找最遠的（屍甲蟲專衝後排，遠程不能一直躲在隊友後面）；'swap' 每幾秒隨機換一個；沒寫就打最近的
const AIM_SWAP = 4;
function enemyTarget(e) {
  if (e.taunt > 0) { const p = playerBySlot(e.tauntBy); if (p && !p.down && !p.gone && p.room === W.room) return p; }
  const ps = fighters(), T = ENEMIES[e.type] || {};
  if (!ps.length) return null;
  if (T.aim === 'far' && e.st === 'move') e.tgt = ps.reduce((b, p) => (dist(p, e) > dist(b, e) ? p : b)).slot;
  else if (T.aim === 'swap' && !((e.tgtT -= 1 / 60) > 0)) { e.tgt = pick(ps).slot; e.tgtT = AIM_SWAP; }
  const t = e.tgt && ps.find(p => p.slot === e.tgt);
  if (t) return t;
  let best = null, bd = Infinity;
  for (const p of ps) { const d = dist(p, e); if (d < bd) { bd = d; best = p; } }
  return best;
}

const chillMul = e => 1 - CFG.STATUS.chill.slow * Math.min(e.chill || 0, CFG.STATUS.chill.max);   // 冰冷：越多層走越慢
// 走路：大致朝著目標走時，看不到目標（牆、柱子擋著）就照格子繞路（terrain.js 的 pathAngle）；往別的方向走（拉開距離）照原本的方向
function walk(e, a, sp, dt) {
  sp *= chillMul(e);
  const g = e.goal, fr = fightRoom();
  if (g && fr && Math.cos(a - Math.atan2(g.y - e.y, g.x - e.x)) > 0.5) a = pathAngle(e, fr, g.x, g.y);
  e.x += Math.cos(a) * sp * dt; e.y += Math.sin(a) * sp * dt;
}

// 破綻：怪不能還手的時候被打到那一下爆擊（CFG.CRIT）。只看快照裡有的欄位，隊友那邊算得一樣
//   暈（含冰凍、撞牆、鏟起…都寫成 stun）／怪自己出完招在喘（ENEMIES 的 gap）／王：沒在出招（休息）或收招段
function gapOf(e) {
  if (!e || e.dead || e.hp <= 0) return null;
  if (e.type === 'boss') {
    if (e.under) return null;
    if (!e.m) return { src: 'rest', left: Math.max(0, e.cd || 0) };
    return e.m.st === 'rec' ? { src: 'rest', left: Infinity } : null;
  }
  if (e.stun > 0) return { src: 'stun', left: e.stun };
  const T = ENEMIES[e.type];
  return T && T.gap && e.st === 'rec' ? { src: 'rec', left: T.rec - e.t } : null;
}

const ENEMY_AI = {
  chase(e, T, t, dt) {
    const a = angTo(e, t); e.a = a;
    if (dist(e, t) > e.r + t.r + 2) walk(e, a, T.speed, dt);
    else if (e.cd <= 0) { e.cd = T.every; hurtPlayer(t, T.dmg, e); }
  },
  charge(e, T, t, dt) {
    if (e.st === 'move') {
      e.a = angTo(e, t); walk(e, e.a, T.speed, dt);
      if (dist(e, t) < T.reach && e.cd <= 0) { e.st = 'wind'; e.t = 0; e.hit = {}; }
    } else if (e.st === 'wind') {
      if (e.t < T.wind * 0.7) e.a = angTo(e, t);   // 最後 30% 鎖定方向，留時間給玩家閃
      if (e.t >= T.wind) { e.st = 'act'; e.t = 0; }
    } else if (e.st === 'act') {
      walk(e, e.a, T.dashSpeed, dt);
      for (const p of fighters()) if (!e.hit[p.slot] && dist(p, e) < p.r + e.r) { if (hurtPlayer(p, T.dmg, e)) { e.hit[p.slot] = 1; pushPlayer(p, e.x, e.y, 420); } }
      if (e.t >= T.dashTime || e.bumped) { e.st = 'rec'; e.t = 0; }
    } else if (e.t >= T.rec) { e.st = 'move'; e.cd = 1.2; }
  },
  shield(e, T, t, dt) {
    // 攻擊中轉一半速度：衝刺繞過去躲得掉、站著不動會被追到
    const turn = e.st === 'move' ? T.turn : T.atkTurn;
    e.a += clamp(angDiff(e.a, angTo(e, t)), -turn * dt, turn * dt);
    if (e.st === 'move') {
      if (dist(e, t) > T.reach - 10) walk(e, e.a, T.speed, dt);
      if (dist(e, t) < T.reach + t.r && e.cd <= 0) { e.st = 'wind'; e.t = 0; }
    } else if (e.st === 'wind') {
      if (e.t >= T.wind) {
        e.st = 'act'; e.t = 0;
        for (const p of fighters()) if (dist(p, e) < T.reach + p.r + 6 && Math.abs(angDiff(e.a, angTo(e, p))) < T.swing / 2) hurtPlayer(p, T.dmg, e);
        emitFx({ k: 'eswing', x: Math.round(e.x), y: Math.round(e.y), a: +e.a.toFixed(2), r: T.reach, arc: T.swing });
      }
    } else if (e.st === 'act') { if (e.t > 0.1) { e.st = 'rec'; e.t = 0; } }
    else if (e.t >= T.rec) { e.st = 'move'; e.cd = 0.6; }
  },
  bomb(e, T, t, dt) {
    if (e.st === 'move') {
      e.a = angTo(e, t); walk(e, e.a, T.speed, dt);
      if (dist(e, t) < T.reach + t.r) { e.st = 'wind'; e.t = 0; W.tele.push({ id: nid(), x: e.x, y: e.y, r: T.blast, t: 0, dur: T.wind, dmg: T.dmg, src: e.id, by: e.type, boom: e.id }); }
    }
  },
  leap(e, T, t, dt) {
    if (e.st === 'move') {
      e.a = angTo(e, t);
      if (dist(e, t) > T.reach * 0.6) walk(e, e.a, T.speed, dt);
      if (dist(e, t) < T.reach && e.cd <= 0) {
        const { x: tx, y: ty } = clampTo(fightRoom(), t.x, t.y, 50);
        Object.assign(e, { st: 'wind', t: 0, x0: e.x, y0: e.y, tx, ty });
        W.tele.push({ id: nid(), x: tx, y: ty, r: T.blast, t: 0, dur: T.wind + T.air, dmg: T.dmg, src: e.id, by: e.type });
      }
    } else if (e.st === 'wind') { if (e.t >= T.wind) { e.st = 'act'; e.t = 0; } }
    else if (e.st === 'act') { const k = clamp(e.t / T.air, 0, 1); e.x = lerp(e.x0, e.tx, k); e.y = lerp(e.y0, e.ty, k); e.air = k < 1; if (k >= 1) { e.st = 'rec'; e.t = 0; } }
    else if (e.t >= T.rec) { e.st = 'move'; e.cd = 1.5; }
  },
  spit(e, T, t, dt) {
    const d = dist(e, t), a = angTo(e, t);
    if (e.st === 'move') {
      e.a = a;
      const fwd = d > T.keep + 60 ? 1 : d < T.keep - 60 ? -1 : 0;
      e.side = e.side || (Math.random() < 0.5 ? 1 : -1);
      walk(e, a + (fwd === 0 ? Math.PI / 2 * e.side : fwd < 0 ? Math.PI : 0), T.speed * (fwd === 0 ? 0.5 : 1), dt);
      if (e.cd <= 0 && d < T.keep + 220) { e.st = 'wind'; e.t = 0; e.shot = 0; }
    } else if (e.st === 'wind') {
      if (e.t < T.wind * 0.75) e.a = a;      // 瞄準線跟著玩家，最後一段鎖定
      if (e.t >= T.wind) { e.st = 'act'; e.t = 0; }
    } else if (e.st === 'act') {
      if (e.t >= e.shot * 0.1 && e.shot < T.shots) { enemyShoot(e, e.a, T.bulletSpeed, T.dmg, 6); e.shot++; }
      if (e.shot >= T.shots) { e.st = 'rec'; e.t = 0; }
    } else if (e.t >= 0.5) { e.st = 'move'; e.cd = T.every; e.side = -e.side; }
  },
};

// 精英生小怪：記是誰生的（牠死了一起死、算數量上限），打死沒經驗
function spawnMinion(type, x, y, from) {
  const c = clampTo(fightRoom(), x, y, ENEMIES[type].r), T = ENEMIES[from.type], m = spawnEnemy(type, c.x, c.y, T && T.minionSolo ? 0 : W.hpMul);
  m.from = from.id; m.spawnT = 0.5;
  return m;
}
const minions = e => W.enemies.filter(m => m.from === e.id && !m.dead).length;
// 這間的生怪點裡，離 (x, y) 在 [r0, r1] 之間的隨便一個（沒有就全部隨便一個）
function spotNear(x, y, r0, r1) {
  const all = roomSpots(fightRoom()), ok = all.filter(s => { const d = Math.hypot(s.x - x, s.y - y); return d >= r0 && d <= r1; });
  return pick(ok.length ? ok : all);
}
// 拉人：玩家被推的速度每秒剩 0.003（sim.js stepPlayer），要滑 d 的距離初速就是 d×ln(1/0.003)
const pullSpeed = d => d * Math.log(1 / 0.003);
// 精英擋路：石頭、柱子、這間外面（通路被柵欄擋著）
const eliteBlocked = (x, y, r) => tileHit(x, y, r) || inPillar(x, y, r) || !inFightRoom(x, y);

Object.assign(ENEMY_AI, {
  lich(e, T, t, dt) {
    if (e.st === 'move') {
      e.a = angTo(e, t);
      if (!e.shot && e.t >= T.idle * 0.5) { e.shot = 1; for (let i = 0; i < T.bolts; i++) enemyShoot(e, e.a + (i - (T.bolts - 1) / 2) * 0.28, T.bulletSpeed, T.dmg, 8); }
      if (e.t >= T.idle) {
        const c = clampTo(fightRoom(), t.x + Math.cos(e.a + Math.PI) * 110, t.y + Math.sin(e.a + Math.PI) * 110, T.circle);
        Object.assign(e, { st: 'wind', t: 0, taken: 0, tx: c.x, ty: c.y });
      }
    } else if (e.st === 'wind') {
      if (e.taken >= T.breakDmg * e.maxhp) {   // 唸到一半被打斷：圈消失、暈一下
        emitFx({ k: 'interrupt', x: Math.round(e.tx), y: Math.round(e.ty) });
        Object.assign(e, { st: 'rec', t: 0, tx: 0, ty: 0, stun: T.breakStun });
      } else if (e.t >= T.cast) {
        T.summon.slice(0, Math.max(0, T.cap - minions(e))).forEach((k, i) => { const a = i / T.summon.length * Math.PI * 2; spawnMinion(k, e.tx + Math.cos(a) * T.circle * 0.6, e.ty + Math.sin(a) * T.circle * 0.6, e); });
        Object.assign(e, { st: 'rec', t: 0, tx: 0, ty: 0 });
      }
    } else if (e.t >= T.rec) {   // 瞬移：挑一個離大家不近不遠的生怪點
      const ps = fighters(), far = s => Math.min(...ps.map(p => Math.hypot(p.x - s.x, p.y - s.y)));
      const cand = roomSpots(fightRoom()).filter(s => { const d = far(s); return d >= T.near[0] && d <= T.near[1] && Math.abs(s.y - t.y) <= T.nearY && Math.hypot(s.x - e.x, s.y - e.y) > 200; });
      const to = pick(cand.length ? cand : roomSpots(fightRoom()));
      emitFx({ k: 'blink', x: Math.round(e.x), y: Math.round(e.y) });
      Object.assign(e, { x: to.x, y: to.y, st: 'move', t: 0, shot: 0 });
      emitFx({ k: 'blink', x: Math.round(e.x), y: Math.round(e.y) });
    }
  },
  hook(e, T, t, dt) {
    if (!e.torn && e.hp < e.maxhp * T.tear) {
      e.torn = 1; emitFx({ k: 'die', x: Math.round(e.x), y: Math.round(e.y), big: 1 });
      for (let i = 0; i < T.tearN; i++) spawnMinion('mite', e.x + (i ? 40 : -40), e.y + 20, e);
    }
    e.hk = (e.hk == null ? T.hookCd * 0.4 : e.hk) - dt;
    if (e.st === 'move') {
      const far = fighters().reduce((b, p) => (dist(p, e) > dist(b, e) ? p : b), t);
      if (e.hk <= 0 && dist(far, e) > T.slashR + 120) { Object.assign(e, { st: 'aim', t: 0, tgt: far.slot }); return; }
      e.a = angTo(e, t);
      if (dist(e, t) > e.r + t.r + 4) walk(e, e.a, T.speed, dt); else if (e.cd <= 0) { e.cd = T.every; hurtPlayer(t, T.dmg, e); }
    } else if (e.st === 'aim') {
      const p = playerBySlot(e.tgt);
      if (p && e.t < T.aimT * 0.7) e.a = angTo(e, p);
      if (e.t >= T.aimT) Object.assign(e, { st: 'hook', t: 0, hd: e.r });
    } else if (e.st === 'hook') {
      e.hd += T.hookSpeed * dt;
      const hx = e.x + Math.cos(e.a) * e.hd, hy = e.y + Math.sin(e.a) * e.hd;
      e.tx = hx; e.ty = hy;
      const p = fighters().find(q => Math.hypot(q.x - hx, q.y - hy) < q.r + 10);
      if (p && !(p.inv > 0 || p.dInv > 0)) {   // 鉤到（閃身中鉤不到）：拉到面前，接著大砍（鉤子本身不扣血，不然被打的無敵時間會讓大砍落空）
        pushPlayer(p, e.x, e.y, -pullSpeed(Math.max(0, dist(p, e) - e.r - p.r - 24)));
        Object.assign(e, { st: 'slash', t: 0, a: angTo(e, p), tx: 0, ty: 0 });
      } else if (e.hd > T.hookLen || eliteBlocked(hx, hy, 4)) {
        emitFx({ k: 'block', x: Math.round(hx), y: Math.round(hy) });
        Object.assign(e, { st: 'rec', t: 0, tx: 0, ty: 0, hk: T.hookCd });
      }
    } else if (e.st === 'slash') {
      if (e.t >= T.slashWind) {
        for (const p of fighters()) if (dist(p, e) < T.slashR + p.r && Math.abs(angDiff(e.a, angTo(e, p))) < T.swing / 2) hurtPlayer(p, T.slash, e);
        emitFx({ k: 'eswing', x: Math.round(e.x), y: Math.round(e.y), a: +e.a.toFixed(2), r: T.slashR, arc: T.swing });
        Object.assign(e, { st: 'rec', t: 0, hk: T.hookCd });
      }
    } else if (e.t >= T.rec) e.st = 'move';
  },
  brood(e, T, t, dt) {
    e.lay = (e.lay == null ? 1 : e.lay) - dt;
    if (e.st === 'move') {
      e.a = angTo(e, t);
      if (dist(e, t) > e.r + t.r + 4) walk(e, e.a, T.speed, dt);
      else if (e.cd <= 0) { e.cd = T.every; if (hurtPlayer(t, T.dmg, e)) pushPlayer(t, e.x, e.y, 320); }
      if (e.lay <= 0) { e.lay = T.lay; if (minions(e) < T.cap) { e.st = 'wind'; e.t = 0; } }
    } else if (e.st === 'wind' && e.t >= T.wind) {
      for (let i = 0; i < T.eggs; i++) { const s = spotNear(e.x, e.y, T.layR[0], T.layR[1]); spawnMinion('egg', s.x, s.y, e); }
      e.st = 'move'; e.t = 0;
    }
  },
  egg(e, T) {
    if (e.t < T.hatch) return;
    const mom = enemyById(e.from);
    for (const k of T.into) spawnMinion(k, e.x + rand(-14, 14), e.y + rand(-8, 8), mom || e);
    e.hp = 0; checkDeath(e);
  },
  ram(e, T, t, dt) {
    if (e.st === 'move') {
      e.a = angTo(e, t); walk(e, e.a, T.speed, dt);
      if (e.cd <= 0 && dist(e, t) < T.reach) { e.st = 'wind'; e.t = 0; }
    } else if (e.st === 'wind') {
      if (e.t < T.aimT * T.lock) e.a = angTo(e, t);
      if (e.t >= T.aimT) { e.st = 'act'; e.t = 0; e.hit = {}; e.lx = null; }
    } else if (e.st === 'act') {
      const nx = e.x + Math.cos(e.a) * T.ramSpeed * dt, ny = e.y + Math.sin(e.a) * T.ramSpeed * dt;
      const stuck = e.lx != null && Math.hypot(e.x - e.lx, e.y - e.ly) < T.ramSpeed * dt * 0.3;   // 上一步被牆角推回來（判定圈比推人的圈小，撞到凸角時會這樣）
      e.lx = e.x; e.ly = e.y;
      if (stuck || eliteBlocked(nx, ny, e.r * 0.7)) {   // 撞上去：暈、殼打開；撞到的是障礙物就撞碎
        const c = pillarAt(nx, ny, e.r * 0.7); if (c && c[3] != null) smashObstacle(c[3]);
        emitFx({ k: 'thud', x: Math.round(nx), y: Math.round(ny) });
        Object.assign(e, { st: 'move', t: 0, cd: T.every + T.stun, stun: T.stun, open: T.stun });
        return;
      }
      e.x = nx; e.y = ny;
      for (const p of fighters()) if (!e.hit[p.slot] && dist(p, e) < p.r + e.r) { if (hurtPlayer(p, T.dmg, e)) { e.hit[p.slot] = 1; pushPlayer(p, e.x, e.y, 520); } }
      if (e.t >= T.ramMax) { e.st = 'rec'; e.t = 0; }
    } else if (e.t >= T.rec) { e.st = 'move'; e.cd = T.every; }
  },
});

function enemyShoot(e, a, speed, dmg, r) {
  W.eb.push({ x: e.x + Math.cos(a) * e.r, y: e.y + Math.sin(a) * e.r, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: r || 7, dmg, life: 4, from: e.id, by: foeKind(e) });
}

// mul：血照人數乘幾倍；0＝不照人數、也不乘怪血和房型倍率，只照深度（屍巫叫的骷髏兵，minionSolo）
function spawnEnemy(type, x, y, mul = W.hpMul) {
  const T = ENEMIES[type], room = fightRoom(), hp = Math.round(T.hp * (mul ? mul * CFG.WAVES.hp * (room && ROOM_KINDS[room.kind].hp || 1) : 1) * (1 + CFG.WAVES.hpPerDepth * (room ? room.depth : 0)));
  const e = newEnemy({ type, x, y, r: T.r, hp, maxhp: hp, spawnT: 0.8, elite: room && room.kind === 'elite' ? 1 : 0 });
  W.enemies.push(e);
  return e;
}
function newEnemy(o) {
  return Object.assign({ id: nid(), a: Math.PI / 2, st: 'move', t: 0, cd: rand(0.5, 1.5), kx: 0, ky: 0, stun: 0, vuln: 0, weak: 0, poison: 0, poisonT: 0, chill: 0, chillT: 0, frozen: 0, shock: 0, taunt: 0, spawnT: 0 }, o);
}

// 房間的蟲：人越多隻數越多，打亂後分批出來
function roomQueue(room) {
  const n = W.players.length, list = [];
  for (const [type, k] of room.list) for (let i = 0; i < Math.round(k * (1 + CFG.WAVES.perPlayer * (n - 1))); i++) list.push(type);
  return shuffle(list);
}
// 從場地邊緣、離玩家遠的地方生出排隊的下 n 隻；帶著經驗（這種蟲的點數，人多隻數多所以照人數攤：升級快慢跟人數無關）
//   王生出來的蟲不走這裡、沒有經驗（不然打王可以一直刷）
function spawnQueued(k = 1) {
  const n = Math.min(W.pending.length, k), share = 1 + CFG.WAVES.perPlayer * (W.players.length - 1);
  for (const type of W.pending.splice(0, n)) {
    let best = null;
    const spots = roomSpots(fightRoom());
    for (let tries = 0; tries < 12; tries++) {
      const { x, y } = pick(spots);
      const far = Math.min(...W.players.filter(p => p.room === W.room).map(p => Math.hypot(p.x - x, p.y - y)));
      if (!best || far > best.far) best = { x, y, far };
      if (far > 420) break;
    }
    spawnEnemy(type, best.x, best.y).xp = (ENEMY_COST[type] || ENEMIES[type]).cost / share;
  }
}

function updateEnemy(e, dt) {
  const T = ENEMIES[e.type];
  e.t += dt; e.cd -= dt; if (e.open > 0) e.open -= dt;
  if (e.spawnT > 0) { e.spawnT -= dt; return; }
  if (e.stun > 0) { e.stun -= dt; return; }
  const t = enemyTarget(e);
  if (!t) return;
  e.goal = t;
  ENEMY_AI[T.ai](e, T, t, dt);
}
