// DECKSTRIKE · king.js：第 3 層的王「墓王」和牠的影子
//   每一下打出去都走 kingHit：照形狀（tomb_foes.js 的 IN_SHAPE）打人；第二段起記一份進 W.echo，晚 ECHO 秒由影子在同一個地方、同一個方向再打一次（傷害固定 1 格），出手前一樣先出紅色預兆
//   月牙（劍氣）放在 W.moons：往前飛的一道，擋路的東西後面打不到
//   b.hitBy：這一下是哪招（smoke.js 統計用）
'use strict';

const ECHO = 1.2;
BOSSES.king = {
  name: '墓王', col: '#8fb0d8', hp: [6800, 14000, 29000, 48000], r: 42, speed: 120, phase2: 0.5, phase3: 0.3, rest: [1.1, 0.8, 0.56], touch: 3.5,
  link: { slash: 'dash', dash: 'slash', graves: 'dash', wave: 'slash', doom: 'wave' },
  intro: '牠砍三下，第三下比較慢；引牠衝去撞墓碑', p2: '牠的影子會在原地再打一次：躲開以後不要站回去', p3: '兩招連著出，休息更短',
  needT: 1,   // 招式裡一直要看人在哪：沒有人站著的那一步不動
  moves: {
    // 三段斬：往前踏著砍三下，每一下換一個人砍（都砍過了再從頭）
    slash: {
      from: 1, w: 3, near: 240, pant: 0.8, winds: [0.6, 0.45, 0.8], dmg: ['shot', 'shot', 'big'], r: 170, arc: 200 * Math.PI / 180, step: 60, rec: 0.35,
      start(b, t) { return { st: 'wind', t: 0, n: 0, a: angTo(b, t), tgt: t.slot, done: { [t.slot]: 1 } }; },
      update(b, m, t, dt) {
        if (m.st === 'rec') return m.t >= this.rec;
        const w = this.winds[m.n], q = aimAt(m, t); if (m.t < w * 0.5) m.a = angTo(b, q);
        if (dist(q, b) > b.r + q.r + 14) kingStep(b, m.a, this.step / w * dt);
        if (m.t < w) return false;
        kingHit(b, 'slash', WARN.boss(b), bossHit(this.dmg[m.n]), w); emitFx({ k: 'eswing', x: Math.round(b.x), y: Math.round(b.y), a: +m.a.toFixed(2), r: this.r, arc: this.arc, by: 'king', id: b.id, n: m.n });
        if (m.n >= 2) { m.st = 'rec'; m.t = 0; return false; }
        turnTo(b, m, t); m.n++; m.t = 0;
        return false;
      },
    },
    // 直衝：一個人衝一次。紅線照鎖定時的方向量到第一個擋路的東西；撞到墓碑：碑碎、王的暈條漲 stone 成、整招收掉
    dash: {
      from: 1, w: 3, wind: 0.8, lock: 0.5, len: 480, wide: 60, speed: 2400, gap: 0.35, stone: 0.25,
      start(b, t) { return { st: 'wind', t: 0, n: 1, a: angTo(b, t), tgt: t.slot, done: { [t.slot]: 1 } }; },
      update(b, m, t, dt) {
        if (m.st === 'wind') {
          if (m.t < this.lock) m.a = angTo(b, aimAt(m, t));
          if (m.t < this.wind) return false;
          const stop = dashStop(b, m.a, this.len); kingHit(b, 'dash', [{ k: 'l', x: b.x, y: b.y, a: m.a, len: stop.d + b.r, w: this.wide }], bossHit('big'), this.wind, 480); emitFx({ k: 'lunge', by: 'king', id: b.id, x: Math.round(b.x), y: Math.round(b.y), a: +m.a.toFixed(2), len: Math.round(stop.d + b.r), w: this.wide });
          Object.assign(m, { st: 'dash', t: 0, go: stop.d, stop }); return false;
        }
        if (m.st === 'dash') {
          const s = Math.min(m.go, this.speed * dt); m.go -= s; b.x += Math.cos(m.a) * s; b.y += Math.sin(m.a) * s; b.a = m.a;
          if (m.go > 0.01) return false;
          Object.assign(b, clampTo(fightRoom(), b.x, b.y, b.r)); Object.assign(m, { st: 'rec', t: 0 });
          if (m.stop.hit) emitFx({ k: 'thud', x: Math.round(b.x), y: Math.round(b.y) });
          if (m.stop.obs != null) { smashObstacle(m.stop.obs); m.n = 9; m.ext = CFG.SMASH.bossRec; }
          if (m.stop.stone) {
            m.n = 9; m.ext = CFG.SMASH.bossRec; W.stones = W.stones.filter(s => s !== m.stop.stone); emitFx({ k: 'crush', x: Math.round(m.stop.stone.x), y: Math.round(m.stop.stone.y), what: 'stone' });
            bossDaze(b, b.dzMax * this.stone, 0, 's');   // 漲滿就倒下（b.m 會清掉，下一幀不會再進來）
          }
          return false;
        }
        if (m.t < this.gap + (m.ext || 0)) return false;
        if (m.n >= bossN()) return true;
        turnTo(b, m, t); Object.assign(m, { st: 'wind', t: 0, n: m.n + 1, a: angTo(b, aimAt(m, t)) }); return false;
      },
    },
    // 落碑：每人頭上掉一塊，碑留 life 秒，擋路、擋劍氣
    graves: {
      from: 1, w: 2, wait: 0.9, r: 60, life: 8, stoneR: 28, rec: 1.3,
      start(b) {
        const L = fighters().map(p => clampTo(fightRoom(), p.x, p.y, 40));
        for (const q of L) W.tele.push({ id: nid(), x: q.x, y: q.y, r: this.r, t: 0, dur: this.wait, dmg: bossHit('shot'), look: 'grave', by: 'king', mv: 'graves', stone: { r: this.stoneR, life: this.life } });
        echoAdd(b, 'graves', L.map(q => ({ k: 'c', x: q.x, y: q.y, r: this.r })), this.wait, ECHO + this.wait);
        return { st: 'cast', t: 0, a: b.a };
      },
      update(b, m) { return m.t >= this.rec; },
    },
    // 劍氣：往每個人各送一道月牙；as 每道的方向
    wave: {
      from: 1, w: 2, wind: 0.8, lock: 0.5, len: 500, wide: 120, speed: 400, rec: 0.9,
      start(b, t) { const F = fighters(), ps = F.length ? F : [t]; return { st: 'wind', t: 0, a: angTo(b, t), slots: ps.map(p => p.slot), as: ps.map(p => angTo(b, p)) }; },
      update(b, m) {
        if (m.st === 'rec') return m.t >= this.rec;
        if (m.t < this.lock) m.slots.forEach((s, i) => { const p = playerBySlot(s); if (p && fighters().includes(p)) m.as[i] = angTo(b, p); });
        m.a = b.a = m.as[0];
        if (m.t < this.wind) return false;
        const L = m.as.map(a => ({ k: 's', x: b.x, y: b.y, a, half: this.wide / 2, sp: this.speed, go: this.len, w: 12 }));
        for (const s of L) moonAdd(s, 'wave', bossHit('shot')); echoAdd(b, 'wave', L, this.wind);
        m.st = 'rec'; m.t = 0; return false;
      },
    },
    // 處刑：最遠的人身上出記號（前 follow 秒跟著人），最後 air 秒跳過去劈
    doom: {
      from: 2, w: 2, wait: 1.5, follow: 0.9, air: 0.35, r: 100, rec: 0.6,
      start(b, t) { const p = fighters().reduce((q, o) => (dist(o, b) > dist(q, b) ? o : q), t); return { st: 'mark', t: 0, a: angTo(b, p), tgt: p.slot, tx: p.x, ty: p.y }; },
      update(b, m, t) {
        if (m.st === 'rec') return m.t >= this.rec;
        if (m.st === 'mark') {
          if (m.t < this.follow) { const p = aimAt(m, t), c = clampTo(fightRoom(), p.x, p.y, b.r); m.tx = c.x; m.ty = c.y; m.a = b.a = Math.atan2(c.y - b.y, c.x - b.x); }
          if (m.t >= this.wait - this.air) Object.assign(m, { st: 'air', t: 0, x0: b.x, y0: b.y });
          return false;
        }
        const k = clamp(m.t / this.air, 0, 1); b.x = lerp(m.x0, m.tx, k); b.y = lerp(m.y0, m.ty, k); if (k < 1) return false;
        kingHit(b, 'doom', [{ k: 'c', x: b.x, y: b.y, r: this.r }], bossHit('big'), 0.8, 480); emitFx({ k: 'eboom', x: Math.round(b.x), y: Math.round(b.y), r: this.r, by: 'king' });
        m.st = 'rec'; m.t = 0; return false;
      },
    },
  },
};

// 這一下瞄誰：m.tgt 那個人，不在了就打現在盯著的
const aimAt = (m, t) => { const p = playerBySlot(m.tgt); return p && fighters().includes(p) ? p : t; };
// 換下一個還沒輪到的人（近的先）；都輪過了從頭
function turnTo(b, m, t) { let q = nextVictim(b, m.done); if (!q) { m.done = {}; q = nextVictim(b, m.done) || t; } m.tgt = q.slot; m.done[q.slot] = 1; }
// 王自己走一步（踏步）：夾在地板上、不進石頭
function kingStep(b, a, s) { const back = { x: b.x, y: b.y }; b.x += Math.cos(a) * s; b.y += Math.sin(a) * s; Object.assign(b, clampTo(fightRoom(), b.x, b.y, b.r, back)); pushOutOfPillars(b); }
// 往 a 衝最多 len：先碰到什麼。{ d 衝多遠, hit 撞到東西了, stone 哪塊墓碑, obs 哪個障礙物 }
function dashStop(b, a, len) {
  const c = Math.cos(a), s = Math.sin(a), room = fightRoom(), R = b.r * 0.7;
  for (let d = 0; d < len; d += 8) {
    const x = b.x + c * (d + 8), y = b.y + s * (d + 8), st = W.stones.find(q => q.t >= 0 && q.rm === W.room && Math.hypot(q.x - x, q.y - y) < q.r + R && Math.hypot(q.x - x, q.y - y) < Math.hypot(q.x - b.x, q.y - b.y));
    if (st) return { d, hit: 1, stone: st };
    const o = pillarsIn(room).find(([px, py, r]) => Math.hypot(px - x, py - y) < r + R && Math.hypot(px - x, py - y) < Math.hypot(px - b.x, py - b.y)); if (o) return { d, hit: 1, obs: o[3] };
    if (tileHit(x, y, R) || !inFightRoom(x, y)) return { d, hit: 1 };
  }
  return { d: len };
}

// 照形狀打人；第二段起影子記一份
function kingHit(b, mv, L, dmg, dur, kb) { const G = L.map(s => Object.assign({}, s, { dmg })); b.hitBy = mv; strike(b, G, kb); b.hitBy = ''; echoAdd(b, mv, G, dur); }

// ---------- 月牙 ----------
const moonAdd = (s, mv, dmg) => W.moons.push({ id: nid(), x0: s.x, y0: s.y, x: s.x, y: s.y, a: s.a, half: s.half, sp: s.sp, go: s.go, w: s.w, mv, dmg, hit: {} });
// 從出手的地方到人中間有擋路的東西（柱子、墓碑）＝躲在後面
const behind = (o, p) => solids(W.room).some(([x, y, r]) => segDist({ x, y }, { x: o.x0, y: o.y0 }, p) < r);
function updateMoons(dt) {
  if (!W.moons.length) return;
  for (const o of W.moons) {
    const s = Math.min(o.go, o.sp * dt); o.x += Math.cos(o.a) * s; o.y += Math.sin(o.a) * s; o.go -= s;
    if (tileHit(o.x, o.y, 4)) o.go = 0;
    for (const p of fighters()) {
      const dx = p.x - o.x, dy = p.y - o.y; if (o.hit[p.slot] || Math.abs(dx * Math.cos(o.a) + dy * Math.sin(o.a)) > o.w + p.r * 0.6 || Math.abs(dy * Math.cos(o.a) - dx * Math.sin(o.a)) > o.half + p.r * 0.5 || behind(o, p)) continue;
      const b = W.boss; if (b) b.hitBy = o.mv; if (hurtPlayer(p, o.dmg, b, 'king')) o.hit[p.slot] = 1; if (b) b.hitBy = '';
    }
  }
  W.moons = W.moons.filter(o => o.go > 0.01);
}
// 電腦玩家、先代替的畫面看的形狀
const moonShape = o => ({ k: 's', x: o.x, y: o.y, a: o.a, half: o.half, sp: o.sp, go: o.go, w: o.w, left: 0, dur: 1, dmg: o.dmg || 0 });

// ---------- 影子 ----------
//   W.echo ＝ { L: [{ mv 哪招, x, y, a 站哪朝哪, S 形狀, left 還剩幾秒打, dur 預兆幾秒, n 三段斬第幾下 }] }：照順序一下一下打，第一個就是影子現在站的地方；打完就不見。王倒下、死了就清掉
function echoAdd(b, mv, S, dur, left = ECHO) {
  if (b.phase < 2 && !gradeAt(2)) return;   // 級數 2：一開場就有影子
  (W.echo = W.echo || { L: [] }).L.push({ mv, x: b.x, y: b.y, a: b.m && b.m.a != null ? b.m.a : b.a, S, left, dur, n: mv === 'slash' ? b.m.n : 0 });
}
function updateEcho(dt) {
  const E = W.echo, b = W.boss; if (!E) return;
  if (!b || b.hp <= 0 || b.stun > 0) { W.echo = null; return; }
  for (const q of E.L) {
    q.left -= dt; if (q.left > 0) continue;
    emitFx({ k: 'echohit', x: Math.round(q.x), y: Math.round(q.y), a: +q.a.toFixed(2), mv: q.mv, n: q.n, len: Math.round(q.S[0].len || 0), at: q.S.map(s => [Math.round(s.x), Math.round(s.y)]) });
    if (q.S[0].k === 's') { for (const s of q.S) moonAdd(s, '影子', bossHit('shot')); continue; }
    b.hitBy = '影子'; strike({ id: b.id, type: 'boss', kind: 'king', hitBy: '影子', x: q.x, y: q.y, m: b.m }, q.S.map(s => Object.assign({}, s, { dmg: bossHit('shot') }))); b.hitBy = '';
  }
  E.L = E.L.filter(q => q.left > 0); if (!E.L.length) W.echo = null;
}
const echoWarn = () => (W.echo ? W.echo.L.filter(q => q.left <= q.dur).flatMap(q => q.S.map(s => Object.assign({}, s, { left: Math.max(0, q.left), dur: q.dur, dmg: bossHit('shot') }))) : []);

// ---------- 預兆 ----------
// 每隻王自己的：BOSS_WARN[哪隻](b, m) 現在會打到哪；BOSS_MORE[哪隻]＝快照多送的欄位 [m → 陣列, 陣列 → 放回 m]（王的 m 是 applySnap 後來才放的，先記在 e.mx）
const BOSS_WARN = {}, BOSS_MORE = {};
WARN.boss = b => (b.m && BOSS_WARN[b.kind] ? BOSS_WARN[b.kind](b, b.m) : []);
EXTRA.boss = [b => (BOSS_MORE[b.kind] && b.m ? [b.kind, ...BOSS_MORE[b.kind][0](b.m)] : 0), (e, a) => { e.mx = BOSS_MORE[a[0]][1](a.slice(1)); }];
BOSS_WARN.king = (b, m) => {
  const V = BOSSES.king.moves[m.id]; if (!V) return [];
  if (m.id === 'slash' && m.st === 'wind') { const w = V.winds[m.n || 0]; return [{ k: 'f', x: b.x, y: b.y, a: m.a, r: V.r, arc: V.arc, left: w - m.t, dur: w, dmg: bossHit(V.dmg[m.n || 0]), soft: m.t < w * 0.5 }]; }
  if (m.id === 'dash' && m.st === 'wind') return [{ k: 'l', x: b.x, y: b.y, a: m.a, len: V.len + b.r, w: V.wide, left: V.wind - m.t, dur: V.wind, dmg: bossHit('big'), soft: m.t < V.lock }];
  if (m.id === 'wave' && m.st === 'wind') return (m.as || []).map(a => ({ k: 's', x: b.x, y: b.y, a, half: V.wide / 2, sp: V.speed, go: V.len, w: 12, left: V.wind - m.t, dur: V.wind, dmg: bossHit('shot'), soft: m.t < V.lock }));
  if (m.id === 'doom' && (m.st === 'mark' || m.st === 'air')) return [{ k: 'c', x: m.tx, y: m.ty, r: V.r, left: m.st === 'mark' ? V.wait - m.t : V.air - m.t, dur: V.wait, dmg: bossHit('big'), soft: m.st === 'mark' && m.t < V.follow }];
  return [];
};
BOSS_MORE.king = [m => [m.n || 0, Math.round(m.tx || 0), Math.round(m.ty || 0)], a => ({ n: a[0], tx: a[1], ty: a[2] })];   // 第幾下、處刑的記號在哪
const packShape = s => { const o = {}; for (const k in s) o[k] = typeof s[k] === 'number' ? Math.round(s[k] * 100) / 100 : s[k]; return o; };
