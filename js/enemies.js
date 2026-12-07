// 機關盡出 · enemies.js：小怪表、行動（AI）、波次
//   每種怪的差別寫在 ENEMIES（數值＋ai 名稱），行動寫在 ENEMY_AI；流程只查表
//   e.st：'move' 走位 → 'wind' 蓄力（畫預兆） → 'act' 出招 → 'rec' 收招（破綻）
'use strict';

const ENEMIES = {
  mite: { name: '小蟲', hp: 22, r: 10, speed: 185, dmg: 6, ai: 'chase', every: 0.8 },
  charger: { name: '衝撞蟲', aim: 'far', hp: 70, r: 16, speed: 105, dmg: 16, ai: 'charge', reach: 290, wind: 0.65, dashSpeed: 640, dashTime: 0.4, rec: 0.9 },
  shield: { name: '盾蟲', hp: 110, r: 18, speed: 78, dmg: 14, ai: 'shield', turn: 2.0, arc: 2.2, reach: 74, wind: 0.55, swing: 1.9, rec: 0.75 },
  spitter: { name: '射手蟲', aim: 'swap', hp: 45, r: 14, speed: 120, dmg: 9, ai: 'spit', keep: 340, every: 2.6, wind: 0.8, shots: 3, bulletSpeed: 470 },
  // 自爆蟲：衝到身邊停下來閃紅圈，時間到就炸（炸到別的蟲也會痛）；在炸之前打死就不會炸
  bomber: { name: '自爆蟲', hp: 26, r: 11, speed: 215, dmg: 20, ai: 'bomb', reach: 60, wind: 0.8, blast: 80, friendly: 25 },
  // 跳蟲：專跳最遠的玩家（後排），落點先出紅圈
  leaper: { name: '跳蟲', aim: 'far', hp: 55, r: 13, speed: 150, dmg: 15, ai: 'leap', reach: 420, wind: 0.55, air: 0.5, rec: 1.0, blast: 66 },
};

// 房間種類：航線上每次從幾間選一間（看得到裡面有什麼蟲）
//   budget：蟲的點數倍率；picks：打完選幾張卡；offer：獎勵多幾選一；heal：回幾成血；rest：不打仗
const ROOM_TYPES = {
  fight: { name: '戰鬥', col: '#9fb4ff', budget: 1, picks: 2, w: 0.38, desc: '一般的蟲群' },
  elite: { name: '精英', col: '#ff8a3d', budget: 1.5, picks: 2, offer: 1, hp: 1.25, w: 0.22, desc: '蟲比較多、比較硬；獎勵多一個選擇' },
  rest: { name: '整修', col: '#6bff8f', picks: 1, heal: 0.6, rest: 1, w: 0.12, desc: '不打仗：回 60% 血、選 1 張卡' },
  shop: { name: '商店', col: '#ffd84d', picks: 0, rest: 1, shop: 1, w: 0.14, desc: '不打仗：用零件買卡、全隊回血' },
  event: { name: '事件', col: '#d090ff', picks: 0, rest: 1, event: 1, w: 0.14, desc: '不打仗：遇到一件事，全隊一起選怎麼做' },
  boss: { name: '王', col: '#ff3d7f', picks: 2, w: 0, boss: 1 },
};
// 每種蟲幾點、從第幾間開始出現
const ENEMY_COST = { mite: { cost: 1, from: 0 }, spitter: { cost: 2.5, from: 0 }, charger: { cost: 3, from: 0 }, shield: { cost: 3.5, from: 1 }, bomber: { cost: 1.5, from: 2 }, leaper: { cost: 3, from: 4 } };

// 做一間房：type 種類、depth 第幾間（0 起算）
function makeRoom(type, depth) {
  const T = ROOM_TYPES[type], RT = CFG.ROUTE, room = { type, depth, name: `第 ${depth + 1} 間・${T.name}` };
  if (T.rest) return room;
  let pts = (RT.budget + RT.budgetPer * depth) * T.budget;
  const kinds = Object.keys(ENEMY_COST).filter(k => ENEMY_COST[k].from <= depth), list = {};
  // 每種先放一隻（有點數的話），剩下的隨機
  for (const k of shuffle(kinds.slice())) if (k !== 'mite' && pts >= ENEMY_COST[k].cost) { list[k] = 1; pts -= ENEMY_COST[k].cost; }
  while (pts >= 1) {
    const ok = kinds.filter(k => ENEMY_COST[k].cost <= pts), k = pick(ok);
    list[k] = (list[k] || 0) + 1; pts -= ENEMY_COST[k].cost;
  }
  room.list = Object.entries(list);
  return room;
}
const bossRoom = (ch, depth) => { const C = CFG.CHAPTERS[ch] || CFG.CHAPTERS[0]; return { type: 'boss', boss: C.boss, name: BOSSES[C.boss].name, depth, ch }; };
// 下一間的選項（不重複種類；每章第一間只給戰鬥、精英）：ch 第幾章、inCh 這章第幾間、depth 全部第幾間
function makeChoices(ch, inCh, depth) {
  if (inCh >= CFG.CHAPTERS[ch].rooms) return [bossRoom(ch, depth)];
  const out = [], used = new Set();
  for (let tries = 0; out.length < CFG.ROUTE.choices && tries < 30; tries++) {
    let r = Math.random(), type = 'fight';
    for (const [k, T] of Object.entries(ROOM_TYPES)) { if (r < T.w) { type = k; break; } r -= T.w; }
    if (used.has(type) || (inCh === 0 && ROOM_TYPES[type].rest)) continue;
    used.add(type); out.push(makeRoom(type, depth));
  }
  return out;
}
const roomList = room => (room.list || []).map(([k, n]) => `${ENEMIES[k].name}×${n}`).join('、');

// 敵人找目標：被戰吼嘲諷的打守衛；不然照表上的 aim：
//   'far' 找最遠的（衝撞蟲專衝後排，遠程不能一直躲在隊友後面）；'swap' 每幾秒隨機換一個；沒寫就打最近的
const AIM_SWAP = 4;
function enemyTarget(e) {
  if (e.taunt > 0) { const p = playerBySlot(e.tauntBy); if (p && !p.down && !p.gone) return p; }
  const ps = alivePlayers(), T = ENEMIES[e.type] || {};
  if (!ps.length) return null;
  if (T.aim === 'far' && e.st === 'move') e.tgt = ps.reduce((b, p) => (dist(p, e) > dist(b, e) ? p : b)).slot;
  else if (T.aim === 'swap' && !((e.tgtT -= 1 / 60) > 0)) { e.tgt = pick(ps).slot; e.tgtT = AIM_SWAP; }
  const t = e.tgt && ps.find(p => p.slot === e.tgt);
  if (t) return t;
  let best = null, bd = Infinity;
  for (const p of ps) { const d = dist(p, e); if (d < bd) { bd = d; best = p; } }
  return best;
}

function walk(e, a, sp, dt) { e.x += Math.cos(a) * sp * dt; e.y += Math.sin(a) * sp * dt; }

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
      for (const p of alivePlayers()) if (!e.hit[p.slot] && dist(p, e) < p.r + e.r) { if (hurtPlayer(p, T.dmg, e)) { e.hit[p.slot] = 1; pushPlayer(p, e.x, e.y, 420); } }
      if (e.t >= T.dashTime || e.bumped) { e.st = 'rec'; e.t = 0; }
    } else if (e.t >= T.rec) { e.st = 'move'; e.cd = 1.2; }
  },
  shield(e, T, t, dt) {
    // 轉身很慢：繞到側面就打得到
    const want = angTo(e, t);
    e.a += clamp(angDiff(e.a, want), -T.turn * dt, T.turn * dt);
    if (e.st === 'move') {
      if (dist(e, t) > T.reach - 10) walk(e, e.a, T.speed, dt);
      if (dist(e, t) < T.reach + t.r && e.cd <= 0) { e.st = 'wind'; e.t = 0; }
    } else if (e.st === 'wind') {
      if (e.t >= T.wind) {
        e.st = 'act'; e.t = 0;
        for (const p of alivePlayers()) if (dist(p, e) < T.reach + p.r + 6 && Math.abs(angDiff(e.a, angTo(e, p))) < T.swing / 2) hurtPlayer(p, T.dmg, e);
        emitFx({ k: 'eswing', x: Math.round(e.x), y: Math.round(e.y), a: +e.a.toFixed(2), r: T.reach, arc: T.swing });
      }
    } else if (e.st === 'act') { if (e.t > 0.1) { e.st = 'rec'; e.t = 0; } }
    else if (e.t >= T.rec) { e.st = 'move'; e.cd = 0.6; }
  },
  bomb(e, T, t, dt) {
    if (e.st === 'move') {
      e.a = angTo(e, t); walk(e, e.a, T.speed, dt);
      if (dist(e, t) < T.reach + t.r) { e.st = 'wind'; e.t = 0; W.tele.push({ id: nid(), x: e.x, y: e.y, r: T.blast, t: 0, dur: T.wind, dmg: T.dmg, src: e.id, boom: e.id }); }
    }
  },
  leap(e, T, t, dt) {
    if (e.st === 'move') {
      e.a = angTo(e, t);
      if (dist(e, t) > T.reach * 0.6) walk(e, e.a, T.speed, dt);
      if (dist(e, t) < T.reach && e.cd <= 0) {
        const tx = clamp(t.x, 50, A.w - 50), ty = clamp(t.y, 50, A.h - 50);
        Object.assign(e, { st: 'wind', t: 0, x0: e.x, y0: e.y, tx, ty });
        W.tele.push({ id: nid(), x: tx, y: ty, r: T.blast, t: 0, dur: T.wind + T.air, dmg: T.dmg, src: e.id });
      }
    } else if (e.st === 'wind') { if (e.t >= T.wind) { e.st = 'act'; e.t = 0; } }
    else if (e.st === 'act') { const k = clamp(e.t / T.air, 0, 1); e.x = lerp(e.x0, e.tx, k); e.y = lerp(e.y0, e.ty, k); if (k >= 1) { e.st = 'rec'; e.t = 0; } }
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

function enemyShoot(e, a, speed, dmg, r) {
  W.eb.push({ x: e.x + Math.cos(a) * e.r, y: e.y + Math.sin(a) * e.r, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: r || 7, dmg, life: 4, from: e.id });
}

function spawnEnemy(type, x, y) {
  const T = ENEMIES[type], room = curRoom(), hp = Math.round(T.hp * W.hpMul * (1 + CFG.ROUTE.hpPerRoom * (room ? room.depth : 0)) * (room && ROOM_TYPES[room.type] && ROOM_TYPES[room.type].hp || 1));
  const e = newEnemy({ type, x, y, r: T.r, hp, maxhp: hp, spawnT: 0.8, elite: room && room.type === 'elite' ? 1 : 0 });
  W.enemies.push(e);
  return e;
}
function newEnemy(o) {
  return Object.assign({ id: nid(), a: Math.PI / 2, st: 'move', t: 0, cd: rand(0.5, 1.5), kx: 0, ky: 0, stun: 0, vuln: 0, weak: 0, poison: 0, poisonT: 0, taunt: 0, spawnT: 0 }, o);
}

// 房間的蟲：人越多隻數越多，打亂後分批出來
function roomQueue(room) {
  const n = W.players.length, list = [], more = room.more || 1;
  for (const [type, k] of room.list) for (let i = 0; i < Math.round(k * (1 + CFG.ROUTE.perPlayer * (n - 1)) * more); i++) list.push(type);
  return shuffle(list);
}
// 從場地邊緣、離玩家遠的地方生出來
function spawnBatch() {
  const RT = CFG.ROUTE, n = Math.min(W.pending.length, RT.batch);
  for (const type of W.pending.splice(0, n)) {
    let best = null;
    for (let tries = 0; tries < 12; tries++) {
      const side = Math.floor(Math.random() * 4);
      const x = side === 0 ? 60 : side === 1 ? A.w - 60 : rand(80, A.w - 80), y = side === 2 ? 60 : side === 3 ? A.h - 60 : rand(80, A.h - 80);
      const far = Math.min(...W.players.map(p => Math.hypot(p.x - x, p.y - y)));
      if (!best || far > best.far) best = { x, y, far };
      if (far > 420) break;
    }
    spawnEnemy(type, best.x, best.y);
  }
}

function updateEnemy(e, dt) {
  const T = ENEMIES[e.type];
  e.t += dt; e.cd -= dt;
  if (e.spawnT > 0) { e.spawnT -= dt; return; }
  if (e.stun > 0) { e.stun -= dt; return; }
  const t = enemyTarget(e);
  if (!t) return;
  ENEMY_AI[T.ai](e, T, t, dt);
}
