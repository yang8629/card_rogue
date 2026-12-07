// 機關盡出 · boss.js：蟲母（近戰和子彈都有，每招都有預兆）
//   招式的差別寫在 BOSS_MOVES（從第幾階段開始、權重、start、update），updateBoss 只查表
//   b.m = 正在出的招 { id, st, t, a, ... }；快照送 id／st／t／a，隊友照這幾個欄位畫預兆
'use strict';

function spawnBoss() {
  const B = CFG.BOSS, hp = Math.round(B.hpBase + B.hpPer * W.players.length);
  W.boss = newEnemy({ type: 'boss', x: A.w / 2, y: 220, r: B.r, hp, maxhp: hp, phase: 1, m: null, cd: 1.8, last: null, spawnT: 0 });
  emitFx({ k: 'bossin', x: W.boss.x, y: W.boss.y });
}

const BOSS_MOVES = {
  // 撲擊：目標腳下出現紅圈，跳過去砸下來
  pounce: {
    from: 1, w: 3,
    start(b, t) {
      const tx = clamp(t.x, 80, A.w - 80), ty = clamp(t.y, 80, A.h - 80);
      W.tele.push({ id: nid(), x: tx, y: ty, r: 105, t: 0, dur: 0.95, dmg: 24 });
      return { st: 'wind', t: 0, x0: b.x, y0: b.y, tx, ty };
    },
    update(b, m) {
      if (m.st === 'wind' && m.t >= 0.4) { m.st = 'air'; m.t = 0; }
      if (m.st === 'air') { const k = clamp(m.t / 0.55, 0, 1); b.x = lerp(m.x0, m.tx, k); b.y = lerp(m.y0, m.ty, k); if (k >= 1) { m.st = 'rec'; m.t = 0; } }
      return m.st === 'rec' && m.t >= 0.6;
    },
  },
  // 橫掃：前方一大片扇形，蓄力後掃過去
  sweep: {
    from: 1, w: 3, near: 260,
    start(b, t) { return { st: 'wind', t: 0, a: angTo(b, t), r: 175, arc: 3.4 }; },
    update(b, m, t) {
      if (m.st === 'wind') {
        if (m.t < 0.5 && t) m.a = angTo(b, t);
        if (m.t >= 0.8) {
          m.st = 'rec'; m.t = 0;
          for (const p of alivePlayers()) if (dist(p, b) < m.r + p.r && Math.abs(angDiff(m.a, angTo(b, p))) < m.arc / 2) { if (hurtPlayer(p, 22, b)) pushPlayer(p, b.x, b.y, 520); }
          emitFx({ k: 'eswing', x: Math.round(b.x), y: Math.round(b.y), a: +m.a.toFixed(2), r: m.r, arc: m.arc });
        }
        return false;
      }
      return m.t >= 0.55;
    },
  },
  // 酸液扇：朝目標連吐三波
  spit: {
    from: 1, w: 2,
    start() { return { st: 'fire', t: 0, n: 0 }; },
    update(b, m, t) {
      if (m.n < 3 && m.t >= 0.3 + m.n * 0.42) {
        const a0 = t ? angTo(b, t) : 0;
        for (let i = 0; i < 5; i++) enemyShoot(b, a0 + (i / 4 - 0.5) * 0.75, 300, 10, 8);
        m.n++;
      }
      return m.n >= 3 && m.t >= 1.5;
    },
  },
  // 生小蟲
  brood: {
    from: 1, w: 2, ok: () => W.enemies.length <= 8,
    start() { return { st: 'wind', t: 0 }; },
    update(b, m) {
      if (m.t < 0.7) return false;
      const list = b.phase >= 2 ? ['mite', 'mite', 'mite', 'charger'] : ['mite', 'mite', 'mite'];
      list.forEach((type, i) => { const a = i / list.length * Math.PI * 2; const e = spawnEnemy(type, b.x + Math.cos(a) * (b.r + 30), b.y + Math.sin(a) * (b.r + 30)); e.spawnT = 0.3; });
      emitFx({ k: 'brood', x: Math.round(b.x), y: Math.round(b.y) });
      return true;
    },
  },
  // 第 2 階段：連續衝撞三次
  charge: {
    from: 2, w: 3,
    start(b, t) { return { st: 'wind', t: 0, a: angTo(b, t), n: 0, go: 0, hit: {} }; },
    update(b, m, t) {
      if (m.st === 'wind') { if (m.t < 0.35 && t) m.a = angTo(b, t); if (m.t >= 0.6) { m.st = 'dash'; m.t = 0; m.go = 0; m.hit = {}; } return false; }
      if (m.st === 'dash') return false;   // 衝的那段在 updateBoss 用 dt 算（要撞牆、撞柱子）
      if (m.st === 'rec' && m.t >= 0.35) { if (m.n < 3) { m.st = 'wind'; m.t = 0; return false; } return true; }
      return false;
    },
  },
  // 第 2 階段：酸雨（每個玩家腳下和旁邊各一個紅圈）
  rain: {
    from: 2, w: 2,
    start() {
      for (const p of alivePlayers()) for (let i = 0; i < 2; i++) {
        const x = clamp(p.x + (i ? rand(-200, 200) : 0), 60, A.w - 60), y = clamp(p.y + (i ? rand(-200, 200) : 0), 60, A.h - 60);
        W.tele.push({ id: nid(), x, y, r: 90, t: 0, dur: 1.2 + i * 0.3, dmg: 18 });
      }
      return { st: 'cast', t: 0 };
    },
    update(b, m) { return m.t >= 1.0; },
  },
};

function bossPickMove(b, t) {
  const d = t ? dist(b, t) : 999;
  const list = Object.entries(BOSS_MOVES).filter(([id, mv]) => b.phase >= mv.from && id !== b.last && (!mv.ok || mv.ok(b)) && (!mv.near || d < mv.near));
  let r = Math.random() * list.reduce((s, [, mv]) => s + mv.w, 0);
  for (const [id, mv] of list) { r -= mv.w; if (r <= 0) return id; }
  return list[0][0];
}

function updateBoss(dt) {
  const b = W.boss, B = CFG.BOSS;
  if (b.hp / b.maxhp < B.phase2 && b.phase === 1) { b.phase = 2; emitFx({ k: 'phase', n: 2 }); }
  const t = enemyTarget(b);
  if (t && !b.m) b.a = angTo(b, t);
  // 撞到玩家
  for (const p of alivePlayers()) if (dist(p, b) < b.r + p.r) { if (hurtPlayer(p, 12, b)) pushPlayer(p, b.x, b.y, 380); }
  if (b.m) {
    const m = b.m; m.t += dt;
    if (m.id === 'charge' && m.st === 'dash') {
      const s = 950 * dt; m.go += s;
      b.x += Math.cos(m.a) * s; b.y += Math.sin(m.a) * s; b.a = m.a;
      const wall = b.x < b.r || b.y < b.r || b.x > A.w - b.r || b.y > A.h - b.r;
      b.x = clamp(b.x, b.r, A.w - b.r); b.y = clamp(b.y, b.r, A.h - b.r);
      b.bumped = false; pushOutOfPillars(b);
      for (const p of alivePlayers()) if (!m.hit[p.slot] && dist(p, b) < b.r + p.r + 4) { if (hurtPlayer(p, 24, b)) { m.hit[p.slot] = 1; pushPlayer(p, b.x, b.y, 650); } }
      if (wall || b.bumped || m.go >= 720) { m.st = 'rec'; m.t = 0; m.n++; if (wall || b.bumped) emitFx({ k: 'thud', x: Math.round(b.x), y: Math.round(b.y) }); }
      return;
    }
    if (BOSS_MOVES[m.id].update(b, m, t)) { b.last = m.id; b.m = null; b.cd = B.rest[b.phase - 1]; }
    return;
  }
  b.cd -= dt;
  if (b.cd <= 0 && t) { const id = bossPickMove(b, t); b.m = Object.assign({ id }, BOSS_MOVES[id].start(b, t)); return; }
  // 走位：靠近目標（近戰型的王），繞開柱子
  if (t && dist(b, t) > 130) {
    b.x += Math.cos(b.a) * B.speed * dt; b.y += Math.sin(b.a) * B.speed * dt;
    b.x = clamp(b.x, b.r, A.w - b.r); b.y = clamp(b.y, b.r, A.h - b.r);
    pushOutOfPillars(b);
  }
}
