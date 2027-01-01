// DECKSTRIKE · boss.js：每層的王（近戰和子彈都有，每招都有預兆）
//   王的差別寫在 BOSSES（數值＋招式表 moves：從第幾階段開始、權重、start、update），updateBoss 只查表
//   第 3 階段（phase3）：一招打完馬上接 link 那一招，兩招才休息一次；rest 每個階段休息幾秒
//   pant：這招打完站著喘幾秒（破綻，st 'rec'）；第 3 階段兩招連著出時只有第二招之後才喘
//   b.m = 正在出的招 { id, st, t, a, ... }；快照送 id／st／t／a，隊友照這幾個欄位畫預兆
'use strict';

// 王每招打多痛：CFG.HIT 的格數 × 一格
const bossHit = k => Math.floor(CFG.HIT.unit * CFG.HIT.boss[k]);
// 人數（跟王血一樣算）；照人數變大的半徑、出招距離
const bossN = () => W.players.length;
const grow = base => base + CFG.BOSS_N.rPer * (bossN() - 1);
// p 碰不碰得到從 b 的身體邊緣往 a 的一道直線（長 len、半寬 half）
const inBeam = (b, a, len, half, p) => { const dx = p.x - b.x, dy = p.y - b.y, f = dx * Math.cos(a) + dy * Math.sin(a), s = -dx * Math.sin(a) + dy * Math.cos(a); return f > b.r - p.r && f < b.r + len + p.r && Math.abs(s) < half + p.r; };
// 還沒打過的人裡最近的（連撲、鑽地換人）
const nextVictim = (b, done) => fighters().filter(p => !done[p.slot]).sort((p, q) => dist(p, b) - dist(q, b))[0] || null;

const BOSSES = {
  // 第 1 層：蟲母
  mother: {
    name: '蟲母', col: '#e8503a', hp: [1980, 4400, 10800, 17000], r: 54, speed: 95, phase2: 0.5, phase3: 0.3, rest: [1.1, 0.8, 0.56], touch: 7,
    link: { pounce: 'rain', sweep: 'jet', spit: 'pounce', jet: 'charge', brood: 'rain', charge: 'sweep', rain: 'pounce' },
    intro: '注意地上的紅圈和牠蓄力的方向', p2: '新招式：連續衝撞、酸雨', p3: '兩招連著出，休息更短',
    moves: {
      // 撲擊：目標腳下出現紅圈，跳過去砸下來；人多連撲 n 次，每次撲一個還沒撲過的人（近的先），中間收招 pounceGap
      pounce: {
        from: 1, w: 3,
        start(b, t) { return pounceAt(b, { n: 1, done: {} }, t); },
        update(b, m) {
          if (m.st === 'wind' && m.t >= 0.4) { m.st = 'air'; m.t = 0; }
          if (m.st === 'air') { const k = clamp(m.t / 0.55, 0, 1); b.x = lerp(m.x0, m.tx, k); b.y = lerp(m.y0, m.ty, k); if (k >= 1) { m.st = 'rec'; m.t = 0; } }
          if (m.st !== 'rec') return false;
          const next = m.n < bossN() && nextVictim(b, m.done);
          if (next) { if (m.t >= CFG.BOSS_N.pounceGap) { m.n++; pounceAt(b, m, next); } return false; }
          return m.t >= 0.6;
        },
      },
      // 橫掃：前方一大片扇形，蓄力後掃過去
      sweep: {
        from: 1, w: 3, near: 260,   // near、半徑照人數變大（grow）
        start(b, t) { return { st: 'wind', t: 0, a: angTo(b, t), r: grow(175), arc: 3.4 }; },
        update(b, m, t) {
          if (m.st === 'wind') {
            if (m.t < 0.5 && t) m.a = angTo(b, t);
            if (m.t >= 0.8) {
              m.st = 'rec'; m.t = 0;
              for (const p of fighters()) if (dist(p, b) < m.r + p.r && Math.abs(angDiff(m.a, angTo(b, p))) < m.arc / 2) { if (hurtPlayer(p, bossHit('big'), b)) pushPlayer(p, b.x, b.y, 520); }
              emitFx({ k: 'eswing', x: Math.round(b.x), y: Math.round(b.y), a: +m.a.toFixed(2), r: m.r, arc: m.arc });
            }
            return false;
          }
          return m.t >= 0.55;
        },
      },
      // 酸液扇：連吐三波，每一波朝每個人各吐一扇
      spit: {
        from: 1, w: 2, pant: 0.8,
        start() { return { st: 'fire', t: 0, n: 0 }; },
        update(b, m, t) {
          if (m.n < 3 && m.t >= 0.3 + m.n * 0.42) {
            const F = fighters();
            for (const p of F.length ? F : [t]) {
              const a0 = p ? angTo(b, p) : 0;
              for (let i = 0; i < 5; i++) enemyShoot(b, a0 + (i / 4 - 0.5) * 0.75, 300, bossHit('shot'), 8);
            }
            m.n++;
          }
          return m.n >= 3 && m.t >= 1.5;
        },
      },
      // 酸液長噴：嘴巴集氣 wind 秒（前 lock 秒跟著人轉、之後鎖定），往每個人各噴一道直線（長 len、寬 w，從身體邊緣 b.r 起算）；一次最多中一道
      //   as：每道的方向（照 slots 的順序），隊友照它畫預告（net.js 有送）
      jet: {
        from: 1, w: 2, wind: 1, lock: 0.6, rec: 0.8, len: 420, wide: 50,
        start(b, t) { const F = fighters(), ps = F.length ? F : [t]; return { st: 'wind', t: 0, a: angTo(b, t), slots: ps.map(p => p.slot), as: ps.map(p => angTo(b, p)) }; },
        update(b, m) {
          if (m.st !== 'wind') return m.t >= this.rec;
          if (m.t < this.lock) m.slots.forEach((s, i) => { const p = playerBySlot(s); if (p && fighters().includes(p)) m.as[i] = angTo(b, p); });
          m.a = b.a = m.as[0];
          if (m.t < this.wind) return false;
          m.st = 'rec'; m.t = 0;
          for (const p of fighters()) if (m.as.some(a => inBeam(b, a, this.len, this.wide / 2, p))) hurtPlayer(p, bossHit('big'), b);
          emitFx({ k: 'jet', x: Math.round(b.x), y: Math.round(b.y), as: m.as.map(a => +a.toFixed(2)) });
          return false;
        },
      },
      // 生屍蟲
      brood: {
        from: 1, w: 2, ok: () => W.enemies.length <= 8 + CFG.BOSS_N.capPer * (bossN() - 1),
        start() { return { st: 'wind', t: 0 }; },
        update(b, m) {
          if (m.t < 0.7) return false;
          broodAround(b, b.phase >= 2 ? ['mite', 'mite', 'mite', 'charger'] : ['mite', 'mite', 'mite']);
          return true;
        },
      },
      // 第 2 階段：連續衝撞 max(chargeMin, 人數) 次，每次換下一個人瞄（撞牆就停；撞到障礙物：撞碎、整招收掉，收招多 CFG.SMASH.bossRec 秒＝破綻）
      charge: {
        from: 2, w: 3,
        start(b, t) { const order = [t.slot, ...fighters().filter(p => p !== t).sort((p, q) => dist(p, b) - dist(q, b)).map(p => p.slot)]; return { st: 'wind', t: 0, a: angTo(b, t), n: 0, max: Math.max(CFG.BOSS_N.chargeMin, bossN()), order, go: 0, hit: {} }; },
        update(b, m, t, dt) {
          if (m.st === 'wind') {
            const q = playerBySlot(m.order[m.n % m.order.length]), aim = q && fighters().includes(q) ? q : t;
            if (m.t < 0.35 && aim) m.a = angTo(b, aim);
            if (m.t >= 0.6) { m.st = 'dash'; m.t = 0; m.go = 0; m.hit = {}; }
            return false;
          }
          if (m.st === 'dash') {
            const s = 950 * dt, back = { x: b.x, y: b.y }; m.go += s;
            b.x += Math.cos(m.a) * s; b.y += Math.sin(m.a) * s; b.a = m.a;
            const c = clampTo(fightRoom(), b.x, b.y, b.r, back), wall = c.x !== b.x || c.y !== b.y;
            b.x = c.x; b.y = c.y;
            b.bumped = false; b.bumpObs = null; pushOutOfPillars(b);
            for (const p of fighters()) if (!m.hit[p.slot] && dist(p, b) < b.r + p.r + 4) { if (hurtPlayer(p, bossHit('big'), b)) { m.hit[p.slot] = 1; pushPlayer(p, b.x, b.y, 650); } }
            if (b.bumpObs != null) { smashObstacle(b.bumpObs); Object.assign(m, { st: 'rec', t: 0, n: m.max, ext: CFG.SMASH.bossRec }); emitFx({ k: 'thud', x: Math.round(b.x), y: Math.round(b.y) }); }
            else if (wall || b.bumped || m.go >= 720) { m.st = 'rec'; m.t = 0; m.n++; if (wall || b.bumped) emitFx({ k: 'thud', x: Math.round(b.x), y: Math.round(b.y) }); }
            return false;
          }
          if (m.st === 'rec' && m.t >= 0.35 + (m.ext || 0)) { if (m.n < m.max) { m.st = 'wind'; m.t = 0; return false; } return true; }
          return false;
        },
      },
      // 第 2 階段：酸雨（每個玩家腳下和旁邊各一個紅圈）
      rain: {
        from: 2, w: 2,
        start() {
          for (const p of fighters()) for (let i = 0; i < 2; i++) {
            const { x, y } = clampTo(fightRoom(), p.x + (i ? rand(-200, 200) : 0), p.y + (i ? rand(-200, 200) : 0), 60);
            W.tele.push({ id: nid(), x, y, r: 90, t: 0, dur: 1.2 + i * 0.3, dmg: bossHit('rain') });
          }
          return { st: 'cast', t: 0 };
        },
        update(b, m) { return m.t >= 1.0; },
      },
    },
  },
  // 第 2 層：鑽地巨蟲（鑽到地下看不見時打不到）
  worm: {
    name: '鑽地巨蟲', col: '#ffb14a', hp: [4550, 10000, 21000, 34000], r: 44, speed: 125, phase2: 0.5, phase3: 0.3, rest: [1.0, 0.7, 0.49], touch: 7,
    link: { burrow: 'slam', spikes: 'ring', ring: 'burrow', slam: 'spikes', brood: 'spikes' },
    intro: '牠鑽到地下時打不到：看地上的紅圈躲開，牠鑽出來後有破綻', p2: '新招式：連鑽兩次、生爆屍；酸液變三圈', p3: '兩招連著出，休息更短',
    moves: {
      // 鑽地：鑽下去（打不到），在目標腳下鑽出來；連鑽 min(人數, burrowMax) 次、第 2 階段再多 1 次，每次換一個人（都鑽過了再從頭）
      burrow: {
        from: 1, w: 3, sink: 0.36,   // sink：幾秒沉完；還看得到的時候打得到，也還沒開始移動（deep）
        start(b, t) { b.under = true; emitFx({ k: 'dig', x: Math.round(b.x), y: Math.round(b.y) }); return Object.assign({ st: 'under', t: 0, n: 0, done: t ? { [t.slot]: 1 } : {} }, wormAim(t)); },
        update(b, m, t, dt) {
          if (m.st === 'under') {
            const k = m.t < this.sink ? 0 : Math.min(1, dt * 3); b.x = lerp(b.x, m.tx, k); b.y = lerp(b.y, m.ty, k);
            if (m.t >= 1.15) { b.x = m.tx; b.y = m.ty; b.under = false; m.st = 'rec'; m.t = 0; m.n++; emitFx({ k: 'thud', x: Math.round(b.x), y: Math.round(b.y) }); }
            return false;
          }
          if (m.t < 0.9) return false;
          const max = Math.min(bossN(), CFG.BOSS_N.burrowMax) + (b.phase >= 2 ? 1 : 0);
          if (m.n < max && t) {
            let q = nextVictim(b, m.done); if (!q) { m.done = {}; q = t; }
            m.done[q.slot] = 1; b.under = true; Object.assign(m, { st: 'under', t: 0 }, wormAim(q)); emitFx({ k: 'dig', x: Math.round(b.x), y: Math.round(b.y) }); return false;
          }
          return true;
        },
      },
      // 地刺：從自己往每個玩家一路冒出紅圈
      spikes: {
        from: 1, w: 3,
        start(b) {
          for (const p of fighters()) {
            const a = angTo(b, p);
            for (let i = 1; i <= 7; i++) W.tele.push(Object.assign({ id: nid(), r: 44, t: 0, dur: 0.75 + i * 0.1, dmg: bossHit('spike') }, clampTo(fightRoom(), b.x + Math.cos(a) * i * 78, b.y + Math.sin(a) * i * 78, 40)));
          }
          return { st: 'cast', t: 0 };
        },
        update(b, m) { return m.t >= 1.7; },
      },
      // 環狀酸液：往四面八方吐，第 2 階段三圈
      ring: {
        from: 1, w: 2,
        start() { return { st: 'fire', t: 0, n: 0 }; },
        update(b, m) {
          const waves = b.phase >= 2 ? 3 : 2;
          if (m.n < waves && m.t >= 0.45 + m.n * 0.55) {
            for (let i = 0; i < 16; i++) enemyShoot(b, (i + m.n * 0.5) / 16 * Math.PI * 2, 250, bossHit('shot'), 8);
            m.n++;
          }
          return m.n >= waves && m.t >= 1.6;
        },
      },
      // 甩尾：身邊一大圈
      slam: {
        from: 1, w: 3, near: 300, pant: 0.8,
        start(b) { W.tele.push({ id: nid(), x: b.x, y: b.y, r: grow(200), t: 0, dur: 1.0, dmg: bossHit('big'), kb: 520 }); return { st: 'wind', t: 0 }; },
        update(b, m) { return m.t >= 1.5; },
      },
      // 第 2 階段：生爆屍
      brood: {
        from: 2, w: 2, ok: () => W.enemies.length <= 6 + CFG.BOSS_N.capPer * (bossN() - 1),
        start() { return { st: 'wind', t: 0 }; },
        update(b, m) { if (m.t < 0.7) return false; broodAround(b, ['bomber', 'bomber', 'mite', 'mite']); return true; },
      },
    },
  },
};
const deep = b => !!b.under && !(b.m && b.m.st === 'under' && b.m.t < BOSSES.worm.moves.burrow.sink);   // 鑽到看不見了：打不到、不漲暈條
const BOSS_IDS = Object.keys(BOSSES);
// 鑽地的目標：玩家腳下（紅圈先出來）
function wormAim(t) {
  const at = t || roomMid(fightRoom()), { x: tx, y: ty } = clampTo(fightRoom(), at.x, at.y, 80);
  W.tele.push({ id: nid(), x: tx, y: ty, r: 115, t: 0, dur: 1.15, dmg: bossHit('big'), kb: 480 });
  return { tx, ty };
}
// 生蟲：人多照 broodPer 多生（照原本的種類輪著排）
function broodAround(b, base) {
  const k = Math.round(base.length * (1 + CFG.BOSS_N.broodPer * (bossN() - 1))), list = Array.from({ length: k }, (_, i) => base[i % base.length]);
  list.forEach((type, i) => { const a = i / list.length * Math.PI * 2; const e = spawnEnemy(type, b.x + Math.cos(a) * (b.r + 30), b.y + Math.sin(a) * (b.r + 30)); e.spawnT = 0.3; });
  emitFx({ k: 'brood', x: Math.round(b.x), y: Math.round(b.y) });
}

// 撲向 t：腳下出紅圈（跟起跳到落地一樣長）
function pounceAt(b, m, t) {
  const { x: tx, y: ty } = clampTo(fightRoom(), t.x, t.y, 80);
  W.tele.push({ id: nid(), x: tx, y: ty, r: 105, t: 0, dur: 0.95, dmg: bossHit('big') });
  if (t.slot) m.done[t.slot] = 1;
  return Object.assign(m, { st: 'wind', t: 0, a: Math.atan2(ty - b.y, tx - b.x), x0: b.x, y0: b.y, tx, ty });   // a：面向哪（畫面）
}

function spawnBoss(kind) {
  const B = BOSSES[kind] || BOSSES.mother, hp = Math.round(byCount(B.hp, W.players.length) * CFG.WAVES.hp * foeUp());
  const at = inRoom(fightRoom(), A.w / 2, 220);
  W.boss = newEnemy({ type: 'boss', kind: BOSSES[kind] ? kind : 'mother', x: at.x, y: at.y, r: B.r, hp, maxhp: hp, phase: 1, m: null, cd: 2.6, last: null, spawnT: 0, under: false, dz: 0, dzMax: Math.round(CFG.DAZE.first * byCount(CFG.DAZE.n, W.players.length)) });
  emitFx({ k: 'bossin', kind: W.boss.kind, x: W.boss.x, y: W.boss.y });
}

function bossPickMove(b, t, want) {
  const d = t ? dist(b, t) : 999, moves = BOSSES[b.kind].moves, wOf = mv => (mv.wt ? mv.wt(b) : mv.w);
  const list = Object.entries(moves).filter(([id, mv]) => b.phase >= mv.from && id !== b.last && (!mv.ok || mv.ok(b)) && (!mv.near || d < grow(mv.near)));   // 出招距離跟著半徑照人數變大
  if (want && list.some(([id]) => id === want)) return want;
  const spare = BOSSES[b.kind].spare; if (want && spare) return spare;   // 要接的那招現在出不了（巨像手不夠）
  let r = Math.random() * list.reduce((s, [, mv]) => s + wOf(mv), 0);
  for (const [id, mv] of list) { r -= wOf(mv); if (r <= 0) return id; }
  return list[0][0];
}

function updateBoss(dt) {
  const b = W.boss, B = BOSSES[b.kind]; if (B.tick) B.tick(b, dt);
  const ph = b.hp / b.maxhp < B.phase3 ? 3 : b.hp / b.maxhp < (gradeAt(2) && b.kind !== 'king' ? CFG.META.grade.phase2 : B.phase2) ? 2 : 1;   // 級數 2：蟲母、巨蟲早一點進第二段
  if (ph > b.phase) { b.phase = ph; emitFx({ k: 'phase', n: ph }); }
  const t = enemyTarget(b);
  if (!t && B.needT) return;
  if (t && !b.m) b.a = angTo(b, t);
  // 撞到玩家（鑽在地下時不會）
  if (!b.under && !(b.kind === 'king' && b.m && b.m.st === 'air')) for (const p of fighters()) if (dist(p, b) < b.r + p.r) { if (hurtPlayer(p, B.touch, b)) pushPlayer(p, b.x, b.y, 380); }
  if (b.m) {
    const m = b.m, V = B.moves[m.id], link = b.phase >= 3 && !m.linked && t; m.t += dt;
    if (m.pant ? m.t >= V.pant : V.update(b, m, t, dt)) {
      if (V.pant && !m.pant && !link) { Object.assign(m, { st: 'rec', t: 0, pant: 1 }); return; }
      b.last = m.id; b.m = null; b.cd = B.rest[b.phase - 1];
      if (link) { const id = bossPickMove(b, t, B.link[m.id]); b.m = Object.assign({ id, linked: 1 }, B.moves[id].start(b, t)); }
    }
    return;
  }
  b.cd -= dt;
  if (b.cd <= 0 && t) { const id = bossPickMove(b, t); b.m = Object.assign({ id }, B.moves[id].start(b, t)); return; }
  // 走位：靠近目標；被障礙物擋住就照格子繞過去（pathAngle），不頂著不動
  if (t && dist(b, t) > (B.stop || 130)) {
    b.a = pathAngle(b, fightRoom(), t.x, t.y);
    const sp = B.speed * (pitAt(b) ? CFG.CARD.pitSlow : 1) * chillMul(b);   // 王埋不住、凍不住：走過坑、冰冷只會變慢
    const back = { x: b.x, y: b.y };
    b.x += Math.cos(b.a) * sp * dt; b.y += Math.sin(b.a) * sp * dt;
    Object.assign(b, clampTo(fightRoom(), b.x, b.y, b.r, back));
    pushOutOfPillars(b);
  }
}
