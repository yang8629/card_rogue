// 電腦玩家（smoke.js 用）：只回傳按鍵（跟真人一樣的 inp），不改遊戲狀態
//   底層每個角色都一樣：看危險（threats）→ 走位（plan）→ 挑目標（pickTarget）→ 出手（swing）；每個角色的差別寫在 STYLE（站多遠）、RMB（右鍵）
//   不為了通關率調這裡的數字（改了就不能跟以前量的比）
'use strict';

const REACT = [0.2, 0.35];          // 看到危險後幾秒才反應
const DS = 0.05, NS = 20;           // 往後看 1 秒，每 0.05 秒一格
const THINK = 3;                    // 走位每幾步重想一次
const NEAR = 45, BITE = 0.8;        // 追著人咬的小怪（屍蟲、骷髏兵、腐液蛞蝓）：離身體多近才算危險；一口看輕一點，才敢繼續出手
const RING = 150, PULL = 8;         // 近身：這麼近的怪算進「有沒有被圍」；被圍時往人少那邊退的分數
const TAU = Math.PI * 2, HALF = Math.PI / 2;
const DIRS = Array.from({ length: 16 }, (_, i) => i * TAU / 16);

// 站哪：want(c) 離目標中心多遠；far 遠程（怕被貼近、不進牆角）
//   近身：下一張牌打得到的距離再近一點；葬劍士站在大劍的邊緣
const STYLE = {
  blade: { want: c => c.reach * 0.75 }, medic: { want: c => c.reach * 0.65 }, digger: { want: c => c.reach * 0.75 }, guard: { want: c => c.reach * 0.7 },
  great: { want: c => c.reach * 0.9 },
  alch: { far: 1, want: () => 255 }, gunner: { far: 1, want: () => 188 },
};

// opt：react [最快, 最慢] 幾秒反應；miss 每個危險有多少機會沒注意到（從準備到打完整個不躲）
function makeBots(G, opt = {}) {
  const react = opt.react || REACT, miss = opt.miss || 0;
  const { W, CFG, CHARS, ENEMIES, BOSSES, dist, angTo, angDiff } = G;
  const F = {}; for (const k of ['tileHit', 'floorAt', 'pillarsIn', 'pathAngle', 'roomOrg', 'peekCards', 'rmbDef', 'relicStats', 'nearOrbs', 'solids', 'deckOf', 'breathing', 'rooted', 'rayLen', 'roomOf', 'ultFull', 'isElite', 'powCan', 'handParts', 'isBoss']) F[k] = G.vm(k);
  const SIM = G.vm('SHAPE_SIM'), A = CFG.ARENA, D = CFG.PLAYER.dash, K = CFG.CARD, rnd = (a, b) => a + Math.random() * (b - a);
  const mem = {}, vel = new WeakMap(), born = new WeakMap(), close = new WeakMap(), grids = {}, winds = new WeakMap();
  // 同一招的編號：準備時發一個，衝出去、射出去還是同一個（沒注意到就整招沒注意到）
  let windN = 0;
  const windOf = (e, at) => { let v = winds.get(e); if (!v || (at != null && Math.abs(v.at - at) > 0.06)) winds.set(e, v = { at, k: 'w' + ++windN }); return v.k; };
  let frameT = -1, FT = [];

  // ---------- 地形 ----------
  // 人站不站得下（20 一格，查過的記下來）；墓碑會變，另外看
  function free(x, y) {
    const room = G.fightRoom(); if (!room) return true;
    const key = G.Run.floor + ':' + room.id + ':' + (room.broke || []).length, o = F.roomOrg(room), CW = A.w / 20;
    const i = Math.floor((x - o.x) / 20), j = Math.floor((y - o.y) / 20);
    if (i < 1 || j < 1 || i >= CW - 1 || j >= A.h / 20 - 1) return false;
    const g = grids[key] || (grids[key] = new Uint8Array(CW * A.h / 20)), q = j * CW + i;
    if (!g[q]) { const cx = o.x + i * 20 + 10, cy = o.y + j * 20 + 10; g[q] = F.tileHit(cx, cy, 13) || F.pillarsIn(room).some(([px, py, r]) => Math.hypot(cx - px, cy - py) < r + 13) ? 1 : 2; }
    return g[q] === 2 && !W.stones.some(s => s.t >= 0 && Math.hypot(s.x - x, s.y - y) < s.r + 14);
  }
  // 貼著牆站的時候，腳下那一格會算成不能站：改用人真正的大小看，才走得出來
  const tight = (x, y) => !F.tileHit(x, y, 14) && !F.solids(W.room).some(([a, b, r]) => Math.hypot(x - a, y - b) < r + 14);
  // 兩點中間沒有石頭、柱子
  function clear(x0, y0, x1, y1) {
    const P = F.solids(W.room), n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 16);
    for (let k = 1; k < n; k++) { const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n; if (!F.floorAt(x, y) || P.some(([px, py, r]) => Math.hypot(x - px, y - py) < r)) return false; }
    return true;
  }
  // 這一下打不打得過去：直線招照遊戲的算法（自己隊伍的墓碑不擋），其他的中間要沒東西
  const open = (p, e, n) => { if (!n.seg) return clear(p.x, p.y, e.x, e.y); const d = dist(p, e) - e.r; return d <= 0 || F.rayLen(F.roomOf(p), p.x, p.y, angTo(p, e), d) >= d; };
  // 從 (x, y) 往 a 走多遠會撞牆（最多 max）
  function wallDist(x, y, a, max) { for (let d = 20; d <= max; d += 20) if (!free(x + Math.cos(a) * d, y + Math.sin(a) * d)) return d; return Infinity; }

  // ---------- 看危險 ----------
  // 全部換成三種：c 圈（T 秒後這個圓裡會痛）、f 扇形（T 秒後）、m 會動的圓（t0～t1 秒，從 x, y 用 vx, vy 飛）
  //   h 追著人咬的（貼到身邊才算）：每秒 v 追過來，咬得到的距離 r，每 every 秒咬一口
  //   at：什麼時候看得到的（反應時間從這裡算）；w：還沒鎖定方向的先看輕一點；bul 子彈（守墓騎士的盾擋得掉）
  function threats() {
    if (frameT === W.t) return FT;
    frameT = W.t; FT = [];
    const now = W.t, R = CFG.PLAYER.r, add = t => FT.push(t);
    const fly = (o, a, sp, r, t0, t1, dmg, at, more) => add(Object.assign({ k: 'm', x: o.x, y: o.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r, t0, t1, dmg, at }, more));
    for (const c of W.tele) if (!c.boom || W.enemies.some(e => e.id === c.boom && !e.dead)) add({ k: 'c', id: 'c' + c.id, x: c.x, y: c.y, R: c.r + R * 0.5 + 8, T: c.dur - c.t, dmg: c.dmg, at: now - c.t });
    for (const b of W.eb) {
      let v = born.get(b);
      if (!v) { const sp = Math.hypot(b.vx, b.vy), a = Math.atan2(b.vy, b.vx); let d = 0; while (d < 700 && F.floorAt(b.x + Math.cos(a) * d, b.y + Math.sin(a) * d)) d += 20; const from = b.from && W.enemies.find(e => e.id === b.from); born.set(b, v = { at: now, end: now + d / sp, id: 'b' + now.toFixed(2), mk: from && winds.has(from) ? windOf(from) : null }); }   // 同一批子彈算同一次反應
      add({ k: 'm', id: v.id, mk: v.mk, x: b.x, y: b.y, vx: b.vx, vy: b.vy, r: b.r + R * 0.8 + 5, t0: 0, t1: Math.min(b.life, v.end - now), dmg: b.dmg, at: v.at, bul: 1 });
    }
    for (const c of W.acids) add({ k: 'm', id: 'ac' + c.id, x: c.x, y: c.y, vx: 0, vy: 0, r: c.r + R * 0.5 + 4, t0: 0, t1: c.life - c.t, dmg: c.dmg, at: now - c.t, w: 0.6 });   // 地上的酸：繞開，不為了它衝刺
    for (const e of G.allEnemies()) {
      if (e === W.boss || e.stun > 0 || (e.held && !e.held.pin)) continue;
      const T = ENEMIES[e.type], at = now - e.t, id = e.id + ':' + at.toFixed(1), body = e.r + R + 5, mk = ['wind', 'aim', 'slash', 'sweep', 'chain', 'stuck', 'volley', 'spray', 'gore', 'stomp', 'again'].includes(e.st) ? windOf(e, at) : winds.has(e) ? windOf(e) : null;
      if (T.ai === 'chase' || T.ai === 'slug') {   // 蛞蝓也是追著人咬，只是一路滴酸
        const q = W.players.filter(p => !p.down && !p.gone && p.room === W.room).sort((x, y) => dist(x, e) - dist(y, e))[0];
        if (!q || dist(q, e) > e.r + R + NEAR) close.delete(e);
        else { if (!close.has(e)) close.set(e, now); add({ k: 'h', id: 'n' + e.id + ':' + close.get(e).toFixed(2), x: e.x, y: e.y, v: T.speed, r: e.r + R + 2, t0: Math.max(0, e.cd), every: T.every, dmg: T.dmg, w: BITE, at: close.get(e) }); }
      } else if (T.ai === 'charge') {
        if (e.st === 'wind') fly(e, e.a, T.dashSpeed, body, T.wind - e.t, T.wind - e.t + T.dashTime, T.dmg, at, { id, mk, w: e.t >= T.wind * 0.7 ? 1 : 0.35 });
        else if (e.st === 'act') fly(e, e.a, T.dashSpeed, body, 0, T.dashTime - e.t, T.dmg, -9, { mk });
      } else if (T.ai === 'ram') {
        const len = () => Math.min(T.ramMax, wallDist(e.x, e.y, e.a, 1300) / T.ramSpeed);
        if (e.st === 'wind') fly(e, e.a, T.ramSpeed, body, T.aimT - e.t, T.aimT - e.t + len(), T.dmg, at, { id, mk, w: e.t >= T.aimT * T.lock ? 1 : 0.35 });
        else if (e.st === 'again') fly(e, e.a, T.ramSpeed, body, T.again - e.t, T.again - e.t + len(), T.dmg, at, { id, mk, w: e.t >= T.again * T.lock ? 1 : 0.35 });
        else if (e.st === 'act') fly(e, e.a, T.ramSpeed, body, 0, len(), T.dmg, -9, { mk });
        else if (e.st === 'gore') add({ k: 'f', id, mk, x: e.x, y: e.y, R: T.goreR + R + 8, a: e.a, half: T.goreArc / 2 + 0.1, turn: 0, T: T.goreWind - e.t, dmg: T.gore, at });
        else if (e.st === 'stomp') G.vm('crackAngles')(e, T).forEach((a, i) => add({ k: 'l', id: id + i, mk, x: e.x, y: e.y, a, R: T.crackLen + R * 0.5 + 8, half: T.crackW / 2 + R * 0.5 + 6, T: T.stompWind - e.t, dmg: T.crack, at }));   // 站到裂縫中間
      } else if (T.ai === 'lich') {
        if (e.st === 'volley') for (let i = 0; i < T.bolts2; i++) fly(e, e.a + (i - (T.bolts2 - 1) / 2) * 0.28, T.bulletSpeed, 8 + R * 0.8 + 5, T.bolt2At - e.t, 9, T.dmg, at, { id: id + i, mk, bul: 1 });
      } else if (T.ai === 'spike') {
        const len = () => Math.min(T.rollLen, wallDist(e.x, e.y, e.a, T.rollLen)) / T.rollSpeed;
        if (e.st === 'claw') add({ k: 'f', id, mk, x: e.x, y: e.y, R: T.clawR + R + 8, a: e.a, half: T.clawArc / 2 + 0.1, turn: 0, T: T.clawWind - e.t, dmg: T.dmg, at });
        else if (e.st === 'act') fly(e, e.a, T.rollSpeed, body, T.aimT - e.t, T.aimT - e.t + len(), T.roll, at, { id, mk, w: e.t >= T.aimT * T.lock ? 1 : 0.35 });
        else if (e.st === 'roll') fly(e, e.a, T.rollSpeed, body, 0, T.rollLen / T.rollSpeed - e.t, T.roll, -9, { mk });
      } else if (T.ai === 'spit') {
        if (e.st === 'wind') for (const k of [0, 0.2]) fly(e, e.a, T.bulletSpeed, 6 + R * 0.8 + 5, T.wind - e.t + k, 9, T.dmg, at, { id, mk, w: e.t >= T.wind * 0.75 ? 1 : 0.35, bul: 1 });
      } else if (T.ai === 'shield') {
        if (e.st === 'wind') add({ k: 'f', id, mk, x: e.x, y: e.y, R: T.reach + R + 14, a: e.a, half: T.swing / 2 + 0.1, turn: T.atkTurn, T: T.wind - e.t, dmg: T.dmg, at });
      } else if (T.ai === 'hook') {
        const hook = (o, t0, more) => fly(o, e.a, T.hookSpeed, R + 15, t0, t0 + (T.hookLen - (e.st === 'hook' ? e.hd : 0)) / T.hookSpeed, T.slash, at, more);
        if (e.st === 'aim') hook(e, T.aimT - e.t, { id, mk, w: e.t >= T.aimT * 0.7 ? 1 : 0.35, los: 1 });
        else if (e.st === 'hook' && e.tx) hook({ x: e.tx, y: e.ty }, 0, { mk, at: -9, los: 1 });
        else if (e.st === 'slash') add({ k: 'f', id, mk, x: e.x, y: e.y, R: T.slashR + R + 8, a: e.a, half: T.swing / 2 + 0.1, turn: 0, T: T.slashWind - e.t, dmg: T.slash, at });
        else if (e.st === 'sweep') add({ k: 'f', id, mk, x: e.x, y: e.y, R: T.sweepR + R + 8, a: e.a, half: HALF + 0.1, turn: 0, T: T.sweepWind - e.t, dmg: T.sweep, at });
        else if (e.st === 'chain') add({ k: 'c', id, mk, x: e.x, y: e.y, R0: T.chainR[0] - 6, R: T.chainR[1] + R * 0.5 + 8, T: T.chainWind - e.t, dmg: T.chain, at });   // 只有外圈會痛：貼近或退遠
        else if (e.st === 'stuck' || e.st === 'pull') add({ k: 'c', id: 'yank' + e.id + e.tx, mk, x: e.tx, y: e.ty, R: T.slamR + R * 0.5 + 8, T: (e.st === 'stuck' ? T.stuck - e.t : 0) + e.pullT - (e.st === 'pull' ? e.t : 0), dmg: T.slam, at: e.st === 'stuck' ? at : -9 });
      }
      if (T.ai === 'brood' && e.st === 'spray') add({ k: 'c', id, mk, x: e.x, y: e.y, R: T.sprayR + R * 0.5 + 8, T: T.sprayWind - e.t, dmg: T.spray, at });
      if (T.ai === 'brood' && e.st === 'aim') for (let i = 0; i < T.spitN; i++) fly(e, e.a + (i - (T.spitN - 1) / 2) * T.spitGap, T.bulletSpeed, 7 + R * 0.8 + 5, T.spitWind - e.t, 9, T.spitDmg, at, { id: id + i, mk, w: e.t >= T.spitWind * 0.7 ? 1 : 0.35, bul: 1 });
      warns(e, e.id, now, mk, fly, add);
      if ((T.ai === 'hook' || T.ai === 'brood') && e.st === 'move' && e.cd < 0.3) fly(e, 0, 0, body + 3, Math.max(0, e.cd), 1, T.dmg, -9, { w: 0.6 });   // 碰到就痛的精英
    }
    if (W.boss && W.boss.kind === 'king') { warns(W.boss, 'echo', now, null, fly, add, G.vm('echoWarn')()); warns(W.boss, 'moon', now, null, fly, add, W.moons.map(G.vm('moonShape'))); warns(W.boss, 'king', now, null, fly, add); }
    if (W.boss && (W.boss.kind === 'queen' || W.boss.kind === 'golem' || W.boss.kind === 'priest') && W.boss.hp > 0) warns(W.boss, W.boss.kind, now, null, fly, add);
    const b = W.boss;
    if (G.vm('darkOn')(b)) add({ k: 'd', id: 'dark' + (now - b.m.t).toFixed(1), L: LAMPS(b, 1), T: G.vm('darkLeft')(b), dmg: G.vm('bossHit("big")'), at: now - b.m.t });   // 天黑：整間，只有亮著的光圈裡沒事
    if (b && b.hp > 0 && !b.under && !(b.stun > 0)) {
      const B = BOSSES[b.kind], m = b.m, big = G.vm('bossHit("big")');
      if (!(m && m.id === 'pounce' && m.st !== 'rec')) fly(b, b.a, m ? 0 : B.speed, b.r + R + 4, 0, 1, B.touch, -9);   // 身體碰到
      if (m && m.id === 'sweep' && m.st === 'wind') add({ k: 'f', id: 'sweep' + (now - m.t).toFixed(1), mk: windOf(b, now - m.t), x: b.x, y: b.y, R: m.r + R + 8, a: m.a, half: m.arc / 2 + 0.1, turn: 0, T: 0.8 - m.t, dmg: big, at: now - m.t });
      if (m && m.id === 'jet' && m.st === 'wind') { const S = BOSSES.mother.moves.jet; m.as.forEach((a, i) => add({ k: 'l', id: 'jet' + i + (now - m.t).toFixed(1), mk: windOf(b, now - m.t), x: b.x, y: b.y, a, R: b.r + S.len + R + 8, half: S.wide / 2 + R + 6, T: S.wind - m.t, dmg: big * (m.t >= S.lock ? 1 : 0.35), at: now - m.t })); }
      if (m && m.id === 'charge') {
        const body = b.r + R + 12, len = Math.min(720, wallDist(b.x, b.y, m.a, 720)) / 950;
        if (m.st === 'wind') fly(b, m.a, 950, body, 0.6 - m.t, 0.6 - m.t + len, big, now - m.t, { id: 'charge' + (now - m.t).toFixed(1), mk: windOf(b, now - m.t), w: m.t >= 0.35 ? 1 : 0.35 });
        else if (m.st === 'dash') fly(b, m.a, 950, body, 0, (720 - m.go) / 950, big, -9, { mk: windOf(b) });
      }
    }
    return FT;
  }
  // 第 3 層的怪、墓王：會打到哪直接看規則寫的形狀（tomb_foes.js 的 warnOf）
  const warnOf = G.vm('warnOf');
  function warns(e, key, now, mk, fly, add, L = warnOf(e)) {
    const R = CFG.PLAYER.r;
    L.forEach((s, i) => {
      const at = s.left > 0 ? now - (s.dur - s.left) : -9, id = 'w' + key + ':' + i + ':' + at.toFixed(1), o = { id, mk: at < 0 ? mk : mk || windOf(e, at), x: s.x, y: s.y, T: Math.max(0, s.left), dmg: s.dmg * (s.soft ? 0.35 : 1), at };
      if (s.k === 'c') add(Object.assign(o, { k: 'c', R: s.r + R * 0.5 + (e.st === 'suck' || e.st === 'open' ? 60 : 8) }));   // 吸人：多走遠一點，才不會被拉回圈裡
      else if (s.k === 'f') add(Object.assign(o, { k: 'f', R: s.r + R + 8, a: s.a, half: s.arc / 2 + 0.1, turn: 0 }));
      else if (s.k === 'l' && s.sp) fly(s, s.a, s.sp, s.w / 2 + R + 5, o.T, o.T + s.len / s.sp, s.dmg, at, { id, mk: o.mk, w: s.soft ? 0.35 : 1 });
      else if (s.k === 'l') add(Object.assign(o, { k: 'l', a: s.a, R: s.len + R * 0.5 + 8, half: s.w / 2 + R * 0.5 + 6 }));
      else add(Object.assign(o, { k: 's', a: s.a, half: s.half + R * 0.6 + 4, r: s.w + R * 0.6 + 6, sp: s.sp, go: s.go }));
    });
  }
  // 這個人看到的（過了反應時間的）；守墓騎士正面的子彈不用躲
  function seen(p, b, face) {
    const arc = G.vm('shieldArcOf')(p);
    return threats().filter(t => {
      const mk = miss && (t.mk || t.id);
      if (mk) { if (!b.miss.has(mk)) b.miss.set(mk, Math.random() < miss); if (b.miss.get(mk)) return false; }
      if (t.at >= 0) { const d = b.react.get(t.id) || (b.react.set(t.id, rnd(...react)), b.react.get(t.id)); if (W.t - t.at < d) return false; }
      if (t.bul && arc && Math.abs(angDiff(face, Math.atan2(t.y - p.y, t.x - p.x))) < arc / 2 * 0.9) return false;
      return !(t.los && !clear(t.x, t.y, p.x, p.y));
    });
  }

  // ---------- 這個位置幾秒後會不會被打到 ----------
  // 往 a 走（null 站著）1 秒的路：前 slowT 秒速度 v0、之後 v；rush：先用 rush.v 衝 rush.t 秒。走到石頭就停在前面
  const px = new Float64Array(NS), py = new Float64Array(NS);
  let stuck = 0;
  function trace(p, a, v, v0, slowT, rush) {
    let x = p.x, y = p.y; stuck = 0;
    const ca = a == null ? 0 : Math.cos(a), sa = a == null ? 0 : Math.sin(a);
    for (let i = 0; i < NS; i++) {
      const t = i * DS;
      let d = 0;
      if (rush) { const r = Math.min(Math.max(rush.t - t, 0), DS); d = r * rush.v + (DS - r) * (rush.after == null ? v : rush.after); }
      else if (a != null) { const s = Math.min(Math.max(slowT - t, 0), DS); d = s * v0 + (DS - s) * v; }
      if (d) { const n = Math.ceil(d / 22); for (let k = 0; k < n; k++) { const nx = x + ca * d / n, ny = y + sa * d / n; if (!free(nx, ny) && (free(x, y) || !tight(nx, ny))) { stuck++; break; } x = nx; y = ny; } }
      px[i] = x; py[i] = y;
    }
  }
  // 照剛剛 trace 的路走，會扣多少血（被打中後 0.5 秒無敵也算進去）；t＝第一下在幾秒後
  function risk(L, inv) {
    const hits = [];
    for (const th of L) {
      if (th.k === 'm') {
        for (let i = 0; i < NS; i++) { const t = (i + 1) * DS; if (t < th.t0 || t <= inv) continue; if (t > th.t1) break; if (Math.hypot(th.x + th.vx * (t - th.t0) - px[i], th.y + th.vy * (t - th.t0) - py[i]) < th.r) { hits.push([t, th.dmg * (th.w || 1)]); break; } }
        continue;
      }
      if (th.k === 'h') {
        let x = th.x, y = th.y, next = Math.max(th.t0, inv);
        for (let i = 0; i < NS; i++) { const t = (i + 1) * DS, dx = px[i] - x, dy = py[i] - y, d = Math.hypot(dx, dy), go = Math.min(th.v * DS, Math.max(0, d - th.r)); if (d > 0) { x += dx / d * go; y += dy / d * go; } if (t >= next && d - go <= th.r + 1) { hits.push([t, th.dmg * th.w]); next = t + th.every; } }
        continue;
      }
      if (th.k === 's') {   // 鏈子：橫著的一條往 a 掃過去
        const c = Math.cos(th.a), s = Math.sin(th.a);
        for (let i = 0; i < NS; i++) { const t = (i + 1) * DS, g = (t - th.T) * th.sp; if (g < 0 || t <= inv) continue; if (g > th.go + th.sp * DS) break; const dx = px[i] - th.x, dy = py[i] - th.y; if (Math.abs(dy * c - dx * s) < th.half && Math.abs(dx * c + dy * s - g) < th.r + th.sp * DS / 2) { hits.push([t, th.dmg]); break; } }
        continue;
      }
      if (th.k === 'd') { const i = Math.max(0, Math.round(th.T / DS) - 1); if (i < NS && !th.L.some(q => Math.hypot(px[i] - q.x, py[i] - q.y) < LAMP.light - 6)) hits.push([th.T, th.dmg]); continue; }   // 無敵擋不掉
      if (th.T <= inv) continue;
      const i = Math.max(0, Math.min(NS - 1, Math.round(th.T / DS) - 1)), d = Math.hypot(px[i] - th.x, py[i] - th.y);
      if (d >= th.R || d < (th.R0 || 0)) continue;
      if (th.k === 'f' && Math.abs(angDiff(th.a, Math.atan2(py[i] - th.y, px[i] - th.x))) > th.half + th.turn * Math.max(0, th.T) && d > 30) continue;
      if (th.k === 'l') { const dx = px[i] - th.x, dy = py[i] - th.y; if (dx * Math.cos(th.a) + dy * Math.sin(th.a) < 0 || Math.abs(dy * Math.cos(th.a) - dx * Math.sin(th.a)) > th.half) continue; }   // 直線（蟲母長噴）
      hits.push([Math.max(0, th.T), th.dmg]);
    }
    if (!hits.length) return { r: 0, t: 9 };
    hits.sort((x, y) => x[0] - y[0]);
    let r = 0, last = -9;
    for (const [t, v] of hits) if (t - last >= CFG.PLAYER.hitInv) { r += v * (t > 0.7 ? 0.7 : 1); last = t; }
    return { r, t: hits[0][0] };
  }

  // ---------- 下一刀 ----------
  // 一下（一張或黃的一組）：打得到多遠（加上怪的半徑才是離中心）、太近打不到的距離、幾秒後打中
  function beatInfo(defs) {
    if (!defs.length) return null;
    const o = { reach: Infinity, min: 0, hitAt: Math.max(...defs.map(d => d.hitAt || 0)), dur: defs.reduce((s, d) => s + d.cancel, 0), defs };
    const shoots = d => d.shape === 'lob' || d.shot, mixed = defs.some(shoots);   // 瓶子、箭跟近身的牌同一下出：照遠的那幾張算
    for (const d of defs) {
      if (G.hasFx(d, 'nock')) { o.nock = 1; continue; }
      if (mixed && !shoots(d)) continue;
      const full = d.hold ? 1 + K.holdRange : 1, r = d.shape === 'lob' ? d.range + d.r * 0.5 : d.shape === 'circle' ? (d.reach || 0) + d.range * full : d.range * full;
      o.reach = Math.min(o.reach, r + (d.step ? d.step * d.hitAt / (d.hitAt + 0.04) : 0));
      if (d.shape === 'circle') o.min = Math.max(o.min, (d.reach || 0) - d.range);
      if (d.hold) o.hold = d.hold;
      if (d.stance) o.stance = d.stance;
      if (d.shape === 'lob') { o.lob = 1; o.fly = (d.fly || 0) + (d.fuse || 0); }
      if (d.shot) o.shot = 1;
      if (SIM[d.shape].len) o.seg = 1;
      if (d.ignoreShield || d.breakShield || o.lob) o.pierce = 1;
    }
    if (o.reach === Infinity) { o.reach = 300; o.only = 1; }   // 只有搭箭：隨時可以出
    return o;
  }
  // 現在要瞄的那一下：牌堆最上面那張；total＝按下去之後整招要多久
  function nextBeat(p, b) {
    const top = p.pile && p.pile[0];
    if (top && b.nx && b.nxTop === top && b.nxSig === p.pileSig) return b.nx;
    const q = F.peekCards(p, 1)[0], d = q && q.key && G.moveDef(p, q.key);
    const o = (d && beatInfo([d])) || { reach: 80, min: 0, hitAt: 0.15, dur: 0.4, defs: [] };
    o.total = (d ? d.cancel : 0) + (o.hold || 0) + (o.stance || 0);
    b.nx = o; b.nxTop = p.pile[0]; b.nxSig = p.pileSig;
    return o;
  }
  const vOf = e => vel.get(e) || { vx: 0, vy: 0 };
  const ahead = (e, t) => { const v = vOf(e); return { x: e.x + v.vx * t, y: e.y + v.vy * t, r: e.r }; };
  // 盾擋得住這一刀嗎（把牠轉過來的時間也算進去）
  const shielded = (p, e, n) => e.type === 'shield' && !(e.stun > 0) && !n.pierce && Math.abs(angDiff(e.a, angTo(e, p))) < ENEMIES.shield.arc / 2 + (e.st === 'move' ? ENEMIES.shield.turn : ENEMIES.shield.atkTurn) * n.hitAt;
  const balled = e => !!ENEMIES[e.type]?.curlMul && !(e.stun > 0) && (e.st === 'wind' || e.st === 'act' || e.st === 'roll');   // 刺甲蟲縮成球（開始縮就算）
  // 這個人看到牠縮了：停手等牠張開。看到的時間跟躲招一樣要 react 秒（從開始縮算起）
  const curlAt = new WeakMap();
  const ball = (p, e) => { if (!balled(e) || !curlAt.has(e)) return false; const m = mem[p.slot].react, at = curlAt.get(e), k = 'q' + e.id + ':' + at.toFixed(1); if (!m.has(k)) m.set(k, rnd(...react)); return W.t - at >= m.get(k); };
  // 現在出手，打中的那一刻打得到這隻嗎；ext：蓄力先開始蓄，算蓄滿時
  function canHit(p, e, n, far) {
    if (n.only) return true;
    if (ball(p, e)) return false;
    const lead = n.hitAt + (n.hold || 0) + (n.stance ? 0.4 : 0) + (n.lob ? n.fly : 0), v = vOf(e), d0 = dist(e, p);
    if (Math.hypot(v.vx, v.vy) > 300) return false;   // 正在衝的：打到的時候早就不在那裡了
    if (n.hold && d0 - e.r > n.reach + 40) return false;
    const q = ahead(e, n.hold ? Math.min(lead, 0.7) : lead), d1 = Math.hypot(q.x - p.x, q.y - p.y), d = d1 < d0 ? d0 - (d0 - d1) * 0.6 : d1;   // 靠過來的只算六成（牠可能停下來出招），跑掉的照算
    const own = n.lob || n.shot ? 0 : Math.max(0, p.vx * Math.cos(angTo(p, e)) + p.vy * Math.sin(angTo(p, e))) * CFG.PLAYER.actSlow * lead;
    return d - own <= n.reach + e.r - 8 && d - own >= n.min - e.r + 4 && !shielded(p, e, n) && (!(far || n.seg) || open(p, e, n));
  }

  // ---------- 挑目標：近的、殘血的；盾兵正對著我先打別隻；唸咒的屍巫優先；遠程要中間沒牆 ----------
  function pickTarget(p, b, es, n, far) {
    let best = null, bv = Infinity;
    for (const e of es) {
      if (e.held && e.held.by !== p.slot && !e.held.pin) continue;
      if (p.recast && p.recast.scoop === e.id && !e.held?.pin) continue;   // 自己鏟著的：一定打得到，看別隻
      let v = dist(e, p) - e.r + 70 * e.hp / e.maxhp;
      if ((far || n.seg) && !open(p, e, n)) v += 200;
      if (shielded(p, e, n)) v += 120;
      if (e.type === 'lich' && e.st === 'wind') v -= 300;
      if (e.type === 'egg') { const m = W.enemies.find(o => o.id === e.from && !o.dead); if (m && m.rage && m.scr < 3) v -= 150; }   // 換兇的母蟲快要尖叫：先打破卵
      if (e.hand) v += (dist(e, p) - e.r - n.reach) / 150 > HANDS.stuck - e.hand.t - n.hitAt ? 300 : -160;   // 巨像卡住的手：來得及就先打手
      if (e.type === 'bell') v -= 150;   // 骨鈴祭司先打
      if (e.type === 'lamp') v -= e.st === 'chant' ? 300 : 150;   // 提燈人先打，在唸的更急
      if (e.type === 'skull') v -= 200;   // 將軍的頭：打破身體就暈
      if (e.type === 'pike') v -= dist(e, p) < 220 ? 160 : 0;   // 矛插著：近的話打斷
      if (ball(p, e)) v += 250;
      if (e.id === b.tgt) v -= 40;
      if (v < bv) { bv = v; best = e; }
    }
    b.tgt = best && best.id;
    return best;
  }

  // ---------- 右鍵 ----------
  //   回傳 { a 方向, d 準星多遠, go 走的方向（翻滾用） } 或 null（先不放）；c.wait＝冷卻好了多久；end(a, dist, dur)＝衝過去之後會扣多少血
  const others = (c, e) => c.es.filter(o => o !== e && !o.dead);
  const onLine = (c, x, y, a, len, w) => c.es.filter(e => { const dx = e.x - x, dy = e.y - y, t = dx * Math.cos(a) + dy * Math.sin(a); return t > -e.r && t < len + e.r && Math.abs(-dx * Math.sin(a) + dy * Math.cos(a)) < w + e.r; });
  const aims = c => c.es.map(e => angTo(c.p, e)).concat(DIRS);
  const best = (L, f) => { let m = null, v = 0; for (const x of L) { const k = f(x); if (k > v) { v = k; m = x; } } return m == null ? null : { x: m, v }; };
  const RMB = {
    // 突進斬：穿過最多隻的方向；打中後 3 秒內走不掉的危險就衝回去（有回馬斬的：時間快到、線上有怪也回去砍）
    blade(c) {
      const { p, R0 } = c, rc = p.recast;
      if (rc) {
        const a = Math.atan2(rc.y - p.y, rc.x - p.x), d = Math.hypot(rc.x - p.x, rc.y - p.y);
        if (c.walk.r >= 3 && c.end(a, d, R0.dur) < c.walk.r - 2) return { a, d };
        return R0.backCut && rc.t < 0.5 && onLine(c, p.x, p.y, a, d, R0.width).length && c.end(a, d, R0.dur) < 6 ? { a, d } : null;
      }
      const m = best(aims(c), a => { const n = onLine(c, p.x, p.y, a, Math.min(R0.dist, wallDist(p.x, p.y, a, R0.dist)), R0.width).length; return n && n - c.end(a, R0.dist, R0.dur) / 8; });
      return m && m.v > (c.wait > 1 ? 0 : 1.5) ? { a: m.x, d: R0.dist } : null;
    },
    // 跳劈：落在怪最多的地方；走不掉、衝刺又在冷卻就拿來跳開；遠的怪也用它接近
    great(c) {
      const { p, R0 } = c;
      if (c.walk.r >= 8 && c.walk.t < 0.45 && p.dashCd > 0.1) { const m = best(DIRS, a => c.walk.r - c.end(a, R0.dist, R0.dur)); if (m && m.v > 4) return { a: m.x, d: R0.dist }; }
      const spots = c.es.map(e => ahead(e, R0.dur)).filter(q => Math.hypot(q.x - p.x, q.y - p.y) <= R0.dist + R0.quakeR * 0.6);
      const m = best(spots, q => { const a = angTo(p, q), d = Math.min(R0.dist, dist(p, q)), x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d; return free(x, y) || dist(p, q) < 80 ? c.es.filter(e => { const z = ahead(e, R0.dur); return Math.hypot(z.x - x, z.y - y) < R0.quakeR + e.r - 8; }).length - c.end(a, d, R0.dur) / 8 : 0; });
      return m && (m.v > 1.5 || c.wait > 1) ? { a: angTo(p, m.x), d: dist(p, m.x) } : null;
    },
    // 衝撞：把怪往牆（連環撞：別的怪）撞；王直接撞
    guard(c) {
      const { p, R0 } = c, fling = R0.kb / Math.log(100) * 0.75;   // 推出去還夠快的距離
      const m = best(aims(c), a => {
        const L = onLine(c, p.x, p.y, a, R0.dist, p.r + 6); if (!L.length) return 0;
        const own = wallDist(p.x, p.y, a, R0.dist) < R0.dist && c.es.some(e => dist(e, p) < R0.dist) ? R0.quakeDmg : 0;
        return L.reduce((s, e) => s + R0.dmg + (F.isBoss(e) || wallDist(e.x, e.y, a, fling) < fling || (R0.pile && others(c, e).some(o => onLine({ es: [o] }, e.x, e.y, a, fling, e.r).length)) ? R0.wallDmg : 0), own) - c.end(a, R0.dist, R0.dur) * 2;
      });
      return m && m.v >= (c.wait > 1.2 ? 1 : R0.wallDmg) ? { a: m.x, d: R0.dist } : null;
    },
    // 祈禱：附近 2 顆以上、範圍內有人（含自己）缺 6 血以上（平衡是照這個量的）；定身的時候不會被打
    medic(c) {
      const { p, R0 } = c;
      if (F.nearOrbs(p, R0.pull).length < 2 || !W.players.some(q => !q.down && !q.gone && q.room === p.room && dist(q, p) < R0.r && q.maxhp - q.hp >= 6)) return null;
      trace(p, null, 0, 0, 0); return risk(c.L, c.inv).t > R0.lock + 0.1 ? { a: p.aim, d: 60 } : null;
    },
    // 鏟起：冷卻好就鏟最近的；牌組有掄擊、砸地就等快輪到那張再鏟（太早鏟，怪會先被打死；最多等 2.5 秒）。鏟著：快沒時間才拋，朝別的怪、牆、坑；王插到最後再撬
    digger(c) {
      const { p, R0 } = c, rc = p.recast;
      if (rc) {
        if (rc.t > 0.3) return null;
        const e = c.es.find(x => x.id === rc.scoop); if (!e || (e.held && e.held.pin)) return { a: e ? angTo(p, e) : p.aim, d: 80 };
        const go = R0.kb / Math.log(100) * 0.75, s = p.r + e.r + 6;
        const m = best(DIRS.concat(others(c, e).map(o => angTo(p, o))), a => {
          const x = p.x + Math.cos(a) * s, y = p.y + Math.sin(a) * s, wd = wallDist(x, y, a, go);
          const hit = others(c, e).filter(o => dist(o, p) - s < Math.min(go, wd) && onLine({ es: [o] }, x, y, a, go, e.r).length).length, pit = W.pits.some(q => onLine({ es: [q] }, x, y, a, Math.min(go, wd) * 0.8, 0).length);
          return 1 + (hit ? 60 : 0) + (wd < go ? 30 : 0) + (pit ? 40 : 0);
        });
        return { a: m.x, d: 200 };
      }
      const t = c.near(R0.reach); if (!t) return null;
      const sp = special(p);   // 輪到之前還要先出幾下：會被那幾下打死的先不鏟
      return !sp || (sp.t < R0.hold - 0.7 && t.hp > R0.dmg + sp.dmg * 1.2) || c.wait > 2.5 ? { a: angTo(p, t), d: dist(p, t) } : null;
    },
    // 引爆：站的地方炸下去夠痛或炸得死就按（要走多近由 goal 帶過去）
    alch(c) { const v = popWorth(c, c.p); return v.ok ? { a: c.p.aim, d: 60 } : null; },
    // 翻滾：衝刺在冷卻時拿來躲；怪貼近就拉開；都沒有的話冷卻好 1.5 秒也滾（要那支粗箭）
    gunner(c) {
      const { p, R0 } = c, save = c.walk.r >= 3 && c.walk.t < 0.4 && p.dashCd > 0.1, near = c.es.some(e => dist(e, p) - e.r < 110 && !(c.b.flank && e.id === c.b.tgt));
      if (p.recast ? !save && !near : !save && !near && (c.wait < 1.5 || c.b.flank && c.wait < 3)) return null;
      if (p.rollT > 0 && !save) return null;   // 上一支粗箭還沒射
      const room = (x, y) => Math.min(...c.es.map(e => Math.hypot(e.x - x, e.y - y) - e.r), 300);
      const m = best(DIRS, a => { const wd = Math.min(R0.dist, wallDist(p.x, p.y, a, R0.dist) - 20); return 100 - c.end(a, R0.dist, R0.dur) * 8 + room(p.x + Math.cos(a) * wd, p.y + Math.sin(a) * wd) * 0.2 + wd * 0.1; });
      return m ? { a: c.aim, d: 200, go: m.x } : null;
    },
  };
  // 掄擊、砸地還要幾秒輪到（t）、之前會先打出多少傷害（dmg）；沒有這兩張回傳 null
  function special(p) {
    const D0 = F.deckOf(p.slot), hot = f => f.id === 'swing' || f.id === 'smash';
    if (!D0.some(hot)) return null;
    let t = 0, dmg = 0, bt = 0, bd = 0;   // bt、bd：現在這一下的
    const find = u => D0.find(x => x.u === u), L = [...(p.pile || []).map(x => find(x.u)).filter(Boolean), ...D0];
    for (const f of L) {
      t += bt; dmg += bd; bt = bd = 0;
      if (hot(f)) return { t, dmg };
      const d = G.cardDef(f); bt += (d.cancel || 0.4) + (d.cd || 0); bd += d.dmg || 0;
    }
    return { t, dmg };
  }
  // 站在 at 引爆划不划算：打到的血（不超過怪剩的）夠 80、王 100，或炸得死 2 隻、或炸完就清空
  function popWorth(c, at) {
    const R0 = c.R0, add = (c.p.prime || 0) * K.primePer * G.vm('charDmg')(c.p.char), pop = G.vm('popDmg'), B = R0.bst || {}, more = 1 + (B.again || 0) * CFG.BOOST.pop.again + (B.quake || 0); let sum = 0, kill = 0, boss = 0;
    for (const e of c.es) if (e.poison > 0 && Math.hypot(e.x - at.x, e.y - at.y) <= R0.r - 10) { const v = pop(R0, e.poison, add) * more * (e.vuln > 0 ? 1.5 : 1); sum += Math.min(v, e.hp); if (v >= e.hp) kill++; if (F.isBoss(e)) boss = 1; }
    return { sum, ok: sum >= (boss ? 100 : 80) || kill >= 2 || (kill > 0 && kill === c.es.length) };
  }

  // ---------- 一步 ----------
  let velT = -1;
  function track(dt) {   // 怪走多快（預測打中那一刻在哪）
    if (velT === W.t) return; velT = W.t;
    for (const e of G.allEnemies()) if (!balled(e)) curlAt.delete(e); else if (!curlAt.has(e)) curlAt.set(e, W.t - (e.st === 'wind' ? e.t : 0));
    for (const e of G.allEnemies()) { const v = vel.get(e); if (!v) { vel.set(e, { x: e.x, y: e.y, vx: 0, vy: 0 }); continue; } const dx = e.x - v.x, dy = e.y - v.y; if (Math.hypot(dx, dy) > 40) { v.vx = v.vy = 0; } else { v.vx += (dx / dt - v.vx) * 0.2; v.vy += (dy / dt - v.vy) * 0.2; } v.x = e.x; v.y = e.y; }
  }
  // 繃線那幾張網裡離自己最近的（過了反應時間才看到）；left 還剩幾秒割
  const HANDS = G.vm('HAND');
  // 熄燈祭司的燈。天黑（過了反應時間才看到）：自己先有一盞站得到的，有空再去打下一盞（湊滿就取消）；平常：打不到王又剛好打得到熄掉的燈就順手打，剩一盞以下就去打最近的
  //   回傳 { at 走去哪一盞, near 走多近, hit 現在打得到的那盞 }
  const LAMP = G.vm('LAMP'), LAMPS = G.vm('lampsOf'), LN = new Map();   // LN：每個人要去打哪一盞
  function lampGo(p, b, n, v) {
    const o = W.boss; LN.delete(p.slot); if (!o || !o.lamps || !(o.hp > 0)) return null;
    const dark = G.vm('darkOn')(o), off = LAMPS(o, 0), d = q => dist(q, p), can = q => d(q) - LAMP.r <= n.reach - 8 && d(q) >= n.min - LAMP.r + 4 && (!n.seg || clear(p.x, p.y, q.x, q.y)), hit = off.filter(can).sort((x, y) => d(x) - d(y))[0] || null;
    if (!dark) { const q = LAMPS(o, 1).length <= 1 && off.sort((x, y) => d(x) - d(y))[0]; return { at: q && d(q) < 320 ? q : null, near: Math.max(40, n.reach * 0.8), hit }; }
    const id = 'dark' + (W.t - o.m.t).toFixed(1); if (!b.react.has(id)) b.react.set(id, rnd(...react)); if (o.m.t < b.react.get(id)) return null;
    const left = G.vm('darkLeft')(o), wait = n.hitAt + (n.hold || 0) + (n.stance ? 0.4 : 0) + (n.lob ? n.fly : 0) + 0.35, walk = (q, r) => Math.max(0, d(q) - r) / v, near = Math.max(40, Math.min(n.reach * 0.8, LAMP.light - 30));
    const mine = q => !W.players.some(x => x !== p && !x.down && !x.gone && LN.get(x.slot) === q.i && LAMPS(o, 0).length > 1), lit = LAMPS(o, 1).sort((x, y) => d(x) - d(y))[0];
    const go = off.filter(q => mine(q) && walk(q, near) + wait < left - 0.1).sort((x, y) => d(x) - d(y))[0];
    if (go) { LN.set(p.slot, go.i); return { at: go, near, hit, dark: 1 }; }
    return { at: lit || null, near: LAMP.light - 45, hit, dark: 1, stay: 1 };
  }
  const WEB = G.BOSSES.queen.web, webOn = G.vm('webOn');
  function webCut(p, b) {
    const o = W.boss, m = o && o.kind === 'queen' && o.hp > 0 && o.m; if (!m || m.id !== 'line' || m.st !== 'wind') return null;
    const V = G.BOSSES.queen.moves.line, at = W.t - m.t, id = 'cut' + at.toFixed(1); if (!b.react.has(id)) b.react.set(id, rnd(...react)); if (W.t - at - V.pull < b.react.get(id)) return null;
    const w = W.webs.filter(q => m.line.includes(q.id)).sort((x, y) => dist(x, p) - dist(y, p))[0]; return w ? { w, left: V.pull + V.wait - m.t } : null;
  }
  return function step(p, dt) {
    const b = mem[p.slot] || (mem[p.slot] = { side: p.slot % 2 ? 1 : -1, react: new Map(), miss: new Map(), n: p.slot, wait: 0, plan: null });
    const inp = { mx: 0, my: 0, dash: false, lmb: false, rmb: false, aim: p.aim, ax: p.aimX, ay: p.aimY };
    track(dt);
    if (p.down || p.gone || p.room !== W.room || !G.fightRoom()) { b.plan = null; b.wait = 0; return inp; }
    inp.potion = p.hp < p.maxhp * 0.35;
    if (b.react.size > 200) b.react.clear();
    const S0 = STYLE[p.char], far = !!S0.far, es = F.handParts(G.allEnemies()), n = nextBeat(p, b), R0 = F.rmbDef(p, CHARS[p.char].rmb.grow ? Math.min(K.loadMax, p.load || 0) : 0);
    b.wait = p.cd <= 0 && !p.recast && es.length ? b.wait + dt : 0;
    const t = pickTarget(p, b, es, n, far), holding = p.recast && p.recast.scoop && es.find(e => e.id === p.recast.scoop), pinned = holding && holding.held && holding.held.pin;
    // 這一刀朝誰：目標打得到就打牠；打不到就看有沒有別隻打得到
    const hitT = holding && !ball(p, holding) ? (t && !ball(p, t) ? t : holding) : t && canHit(p, t, n, far) ? t : es.filter(e => canHit(p, e, n, far)).sort((x, y) => dist(x, p) - dist(y, p))[0] || null;
    const face = hitT || t; b.dry = hitT || !t ? 0 : (b.dry || 0) + dt;   // dry：幾秒打不到。遠程手上只剩近身的牌、怪又一直退：太久就不躲牠，追上去打（不然永遠打不完）
    if (face) {
      const q = n.lob ? ahead(face, n.hitAt + n.fly) : ahead(face, n.hitAt * 0.8);
      inp.ax = q.x; inp.ay = q.y; inp.aim = Math.atan2(inp.ay - p.y, inp.ax - p.x);
    }
    const PV = G.vm('passiveOf')(p), inv = Math.max(p.inv, p.dInv), v = CHARS[p.char].speed * (1 + F.relicStats(p.slot).speed) * (webOn(p) ? WEB.slow : 1), v0 = F.rooted(p) ? 0 : v * G.vm('actWalk')(p);
    const busy = p.act ? Math.max(0, (p.act.dur || 0) - p.act.t) : 0;   // 現在這一下還要慢多久

    // 走位（每 THINK 步想一次）
    if (!b.plan || (b.n = (b.n + 1) % THINK) === 0) {
      const L = seen(p, b, face ? angTo(p, face) : p.aim), c = { p, b, es, L, inv, R0 };
      // 想去哪：救人 > 引爆 > 盾兵側面 > 撿光球 > 照站位
      const mate = W.players.filter(q => q.down && !q.gone && q.room === p.room && W.players.filter(h => !h.down && !h.gone && h.room === p.room).sort((x, y) => dist(x, q) - dist(y, q))[0] === p).sort((x, y) => dist(x, p) - dist(y, p))[0];
      let want = t ? Math.max(S0.want({ reach: Math.min(n.reach, 200) }) + t.r * 0.9, t.r + p.r + (F.isBoss(t) ? 14 : 6), n.min ? n.min + 20 : 0) : 0, at = t, head = null, str = 1;
      if (far && t) want = Math.min(want, Math.max(n.reach * 0.8 + t.r, t.r + p.r + 20));   // 遠程輪到近身的牌：走近一點用
      if (t && p.char === 'digger' && p.cd <= 0 && !p.recast) want = Math.min(want, R0.reach + t.r + p.r - 12);
      if (pinned) { at = holding; want = Math.min(R0.pinR - 30, at.r + p.r + 34); }
      b.dive = null;
      if (p.char === 'alch' && p.cd <= 0.4 && L.length === 0) {   // 路上安全才走進去
        const m = es.filter(e => e.poison > 0).map(e => ({ e, w: popWorth(c, e) })).filter(x => x.w.ok).sort((x, y) => y.w.sum - x.w.sum)[0];
        if (m && es.filter(e => dist(e, m.e) < 120).length <= 5) { b.dive = m.e; at = m.e; want = R0.r - 45; }
      }
      const hurt = p.maxhp - p.hp, orb = !mate && !b.dive && hurt >= K.orbHeal && !(p.char === 'medic' && p.cd < 2) && F.nearOrbs(p, hurt > p.maxhp * 0.4 ? 260 : 130).sort((x, y) => dist(x, p) - dist(y, p))[0];
      // 魂火：被唸著的（或就在腳邊的）去踩熄；提燈人已經在打得到的地方就先打牠
      const soul = !mate && W.souls.filter(s => dist(s, p) < (W.enemies.some(o => o.type === 'lamp' && o.st === 'chant' && o.sid === s.id) ? 320 : 90) && !(t && t.type === 'lamp' && canHit(p, t, n, far))).sort((x, y) => dist(x, p) - dist(y, p))[0];
      const flank = b.flank = !mate && t && at === t && shielded(p, t, n);
      if (mate) { at = null; head = dist(p, mate) > 45 ? F.pathAngle(p, G.fightRoom(), mate.x, mate.y) : null; str = 1.6; }
      else if (flank) {   // 繞到側面：1 秒幾乎沒動就換邊。繞的半徑要在牠會出手的距離內：出手時轉得慢，站遠了牠一直轉、永遠繞不過去
        if (!b.chk || W.t - b.chk.t > 1) { if (b.chk && W.t - b.chk.t < 1.3 && Math.hypot(p.x - b.chk.x, p.y - b.chk.y) < 40) b.flip = !b.flip; b.chk = { t: W.t, x: p.x, y: p.y }; }
        const off = angDiff(t.a, angTo(t, p)), way = (off >= 0 ? 1 : -1) * (b.flip ? -1 : 1), R = Math.min(n.reach * 0.8, 64) + t.r, d = dist(t, p), around = angTo(t, p) + way * HALF;
        head = Math.atan2(Math.sin(around) + Math.sin(angTo(p, t)) * (d > R + 12 ? 0.9 : d < R - 12 ? -0.6 : 0), Math.cos(around) + Math.cos(angTo(p, t)) * (d > R + 12 ? 0.9 : d < R - 12 ? -0.6 : 0)); at = null;
        if (d > 260 || !clear(p.x, p.y, t.x, t.y)) head = F.pathAngle(p, G.fightRoom(), t.x, t.y);
      } else if (soul) { at = null; head = dist(p, soul) > 8 ? Math.atan2(soul.y - p.y, soul.x - p.x) : null; str = 1.3; if (!clear(p.x, p.y, soul.x, soul.y)) head = F.pathAngle(p, G.fightRoom(), soul.x, soul.y); }
      else if (orb) { at = null; head = F.pathAngle(p, G.fightRoom(), orb.x, orb.y); }
      if (far && t && at === t && b.dry > 6) { at = null; head = F.pathAngle(p, G.fightRoom(), t.x, t.y); }   // 太久打不到：直接貼上去
      const d0 = at ? dist(p, at) : 0;
      if (at && (d0 > want + 130 || !(at === t ? open(p, at, n) : clear(p.x, p.y, at.x, at.y)))) { head = F.pathAngle(p, G.fightRoom(), at.x, at.y); at = null; }
      // 墓穴蛛后繃線：看到了就去衝破最近的一張（衝刺快好了才去）
      const cut = webCut(p, b); if (cut && !mate && p.dashCd <= Math.max(0, cut.left - 0.35)) { at = null; str = 2; head = Math.atan2(cut.w.y - p.y, cut.w.x - p.x); }
      // 熄燈祭司：天黑先顧燈（救人也先放著），平常順便
      const lamp = b.lamp = lampGo(p, b, n, v); if (lamp && lamp.at && (lamp.dark || (!mate && !L.length))) { const q = lamp.at, far1 = dist(p, q) > lamp.near; at = null; str = lamp.dark ? 2 : 1; head = far1 ? (clear(p.x, p.y, q.x, q.y) ? angTo(p, q) : F.pathAngle(p, G.fightRoom(), q.x, q.y)) : null; if (lamp.stay && !far1) { at = q; want = 0; str = 1; } }
      if (Math.random() < 0.02) b.side *= -1;
      // 近身被圍（2 隻以上、不在同一邊）：0＝全在同一邊、1＝四面都是。往人少的那邊退，把怪拉到同一側再打
      const ringed = far || mate ? [] : es.filter(e => e !== holding && dist(e, p) - e.r < RING);
      const around = (x, y) => { let sx = 0, sy = 0; for (const e of ringed) { const d = Math.hypot(e.x - x, e.y - y) || 1; sx += (e.x - x) / d; sy += (e.y - y) / d; } return 1 - Math.hypot(sx, sy) / ringed.length; };
      const crowd = ringed.length > 1 && around(p.x, p.y) > 0.15;
      // 這個方向好不好（分數跟扣血比：一點血 = 3 分）
      const good = a => {
        const x = px[6], y = py[6], mv = Math.hypot(x - p.x, y - p.y); let s = -stuck * 0.25;
        if (head != null) s += a == null ? 0 : 10 * str * Math.cos(angDiff(a, head)) * Math.min(1, mv / (v * 0.3));
        else if (at) { const d1 = Math.hypot(x - at.x, y - at.y); s += (Math.abs(d0 - want) - Math.abs(d1 - want)) / (v * 0.35) * 10; if (a != null) s += 1.5 * Math.cos(angDiff(a, angTo(p, at) + b.side * HALF)); }
        if (far && !mate && !b.dive && b.dry < 6) {   // 遠程：離每隻怪遠一點、四周要空（不退進牆角）
          for (const e of es) { const d = Math.hypot(e.x - x, e.y - y) - e.r; if (d < 150 && !(flank && e === t)) s -= (150 - d) / 150 * 8; }
          let open = 0; for (let i = 0; i < 16; i += 2) if (free(x + Math.cos(DIRS[i]) * 110, y + Math.sin(DIRS[i]) * 110)) open++;
          s += open * 0.8;
        }
        if (crowd) s -= PULL * around(x, y);
        if (W.webs.length && !cut) for (const w of W.webs) if (Math.hypot(w.x - x, w.y - y) < WEB.r + 6) { s -= 5; break; }   // 不站在網上
        return s;
      };
      const tryAll = (sp, slowT) => { let m = null; for (const a of [null, ...DIRS]) { trace(p, a, v, sp, slowT); const k = risk(L, inv), s = good(a) - k.r * 3; if (!m || s > m.s) m = { a, s, r: k.r, t: k.t }; } return m; };
      const walk = tryAll(v0, busy), slow = !p.act ? Math.min(busy + (p.dashCd <= 0 ? Math.min(n.total, 0.45) : n.total), 1) : busy;
      const atk = L.length ? tryAll(v0, slow) : walk;   // 繼續出手的話
      let ok2 = false; const ok = atk.r <= walk.r + 2, use = ok ? atk : walk;
      // 盜墓遊俠換了「站定」：射得到、200 內沒怪、站著不會被打，就站著射
      if (G.vm('altOf')(p, 'trait') && G.vm('altOf')(p, 'trait').wait && t && !es.some(e => dist(e, p) - e.r < 200) && dist(p, t) - t.r <= n.reach - 8 && open(p, t, n)) { trace(p, null, v, v0, slow); if (risk(L, inv).r <= 0) { use.a = null; ok2 = true; } }
      b.plan = { a: use.a, ok: ok || ok2, walk, L, dash: null };
      if (cut && p.dashCd <= 0) { const d = dist(p, cut.w) - WEB.r + 14; if (d < D.time * D.speed && clear(p.x, p.y, cut.w.x, cut.w.y)) b.plan.dash = angTo(p, cut.w); }
      // 走路躲不掉才衝刺，衝向安全的地方
      if (walk.r >= 3 && walk.t < 0.4 && p.dashCd <= 0) {
        let m = null;
        for (const a of DIRS) { trace(p, a, v, v, 0, { t: D.time, v: D.speed }); const k = risk(L, Math.max(inv, D.inv)), s = good(a) - k.r * 3; if (!m || s > m.s) m = { a, s, r: k.r }; }
        if (m.r < walk.r - 2) b.plan.dash = m.a;
      }
    }
    const P = b.plan;
    p.__bot = { hit: !!hitT, at: face && face.type, ok: P.ok, wall: !!t && !open(p, t, n), far: !!t && dist(p, t) - t.r > n.reach - 8 };   // 為什麼不出手（smoke.js 打屍巫那行）
    if (P.a != null) { inp.mx = Math.cos(P.a); inp.my = Math.sin(P.a); }
    // 卡在牆角、柱子縫：預想每個方向都走不動就會一直站著（真的走會沿著牆滑出去）。打不到怪又停了 1 秒，就照路線硬走一下
    if (!es.length || hitT || P.walk.r >= 3 || !b.still || Math.hypot(p.x - b.still.x, p.y - b.still.y) > 25) b.still = { t: W.t, x: p.x, y: p.y };
    else if (t && W.t - b.still.t > 1) { b.push = W.t + 0.6; b.still = null; }
    if (t && W.t < (b.push || 0) && P.walk.r < 3) { const a = F.pathAngle(p, G.fightRoom(), t.x, t.y); inp.mx = Math.cos(a); inp.my = Math.sin(a); }
    // 王的力量：王剩一半血以下，或全隊平均剩四成血以下就按
    if (F.powCan(p)) { const L = W.players.filter(q => !q.gone); if ((W.boss && W.boss.hp > 0 && W.boss.hp <= W.boss.maxhp / 2) || L.reduce((a, q) => a + (q.down ? 0 : q.hp / q.maxhp), 0) / L.length <= 0.4) inp.pow = true; }
    const charging = p.act && p.act.kind === 'hold';   // 蓄力中衝刺不會斷：左鍵繼續按著
    if (P.dash != null && p.dashCd <= 0) { inp.lmb = !!charging; inp.dash = true; inp.mx = Math.cos(P.dash); inp.my = Math.sin(P.dash); P.dash = null; return inp; }

    // 專屬大招：集滿了，有精英、王、4 隻以上小怪在打得到的地方就放；神官有人倒地就放。準星放在旁邊最多怪的那隻（王、精英先）
    if (F.ultFull(p) && !(p.ultWait > 0) && p.dashT <= 0 && !charging && !holding && (!p.act || F.breathing(p))) {
      const U = CHARS[p.char].ult, big = e => F.isBoss(e) || F.isElite(e), self = U.len ? U.len * 0.85 : p.char === 'gunner' || p.char === 'blade' || p.char === 'digger' ? 0 : U.r * 0.85, R1 = U.len ? 90 : U.r;
      const L = es.filter(e => !ball(p, e) && !(e.spawnT > 0) && dist(e, p) < (self || 600) + e.r), num = e => (self && !U.len ? L.length : L.filter(o => dist(o, e) < R1).length) + (big(e) ? 10 : 0);
      const m = L.map(e => ({ e, n: num(e) })).sort((x, y) => y.n - x.n)[0], down = p.char === 'medic' && W.players.some(q => q.down && !q.gone);
      if (down || (m && (m.n >= 10 || L.length >= 4))) { const e = m ? m.e : p; inp.ult = true; inp.lmb = false; inp.ax = e.x; inp.ay = e.y; if (m) inp.aim = angTo(p, e); b.hold = { t: W.t + (U.len ? U.at : 0.05), a: inp.aim, x: e.x, y: e.y }; return inp; }
    }

    // 右鍵：現在放得出來才想（一招還在出就等藍的喘；冷卻好超過 1 秒、或要躲，喘的時候直接打斷）
    const openR = p.dashT <= 0 && (p.cd <= 0 || p.recast) && ((!p.act || (p.act.kind === 'card' && p.act.t >= (p.act.cancel || 0) && !p.hitStop)) || (F.breathing(p) && (b.wait > 1 || P.walk.r >= 3 || p.recast)));
    if (b.hold && W.t < b.hold.t) { inp.aim = b.hold.a; inp.ax = b.hold.x; inp.ay = b.hold.y; }
    if (openR && es.length) {
      const hit = es.filter(e => !ball(p, e));   // 右鍵也不打縮著的
      const c = { p, b, es: hit, L: P.L, inv, R0, wait: b.wait, walk: P.walk, aim: inp.aim,
        end: (a, d, dur) => { trace(p, a, v, v, 0, { t: dur, v: d / dur, after: 0 }); return risk(P.L, Math.max(inv, dur + 0.1)).r; },
        near: r => hit.filter(e => !e.held && dist(e, p) - e.r - p.r <= r - 3).sort((x, y) => dist(x, p) - x.r - dist(y, p) + y.r)[0] };
      const m = RMB[p.char](c);
      if (m) {
        inp.rmb = true; inp.lmb = !!charging; inp.aim = m.a; inp.ax = p.x + Math.cos(m.a) * m.d; inp.ay = p.y + Math.sin(m.a) * m.d;
        if (m.go != null) { inp.mx = Math.cos(m.go); inp.my = Math.sin(m.go); }
        b.hold = { t: W.t + 0.05, a: m.a, x: inp.ax, y: inp.ay }; b.plan = null;
        return inp;
      }
    }

    // 打熄掉的燈：天黑的時候先打燈；平常打不到怪才打
    const LQ = b.lamp && b.lamp.hit && W.boss && W.boss.lamps && !W.boss.lamps[b.lamp.hit.i].on && (b.lamp.dark || !hitT) ? b.lamp.hit : null;
    if (LQ) { inp.ax = LQ.x; inp.ay = LQ.y; inp.aim = angTo(p, LQ); if (!charging) { inp.lmb = P.ok || !!b.lamp.dark; return inp; } }
    // 左鍵：打得到才按；蓄力先蓄，蓄滿、目標要跑出去、要躲了就放
    if (charging && p.act.due) inp.lmb = true;   // 收尾集氣：按到滿
    else if (charging) {
      const d = n.reach / (1 + K.holdRange) * (1 + K.holdRange * Math.min(1, p.act.t / p.act.dur)), near = t && dist(p, ahead(t, n.hitAt)) <= d + t.r - 4;
      inp.lmb = !(near && p.dashT <= 0 && ((P.walk.r >= 3 && p.act.t > p.act.dur * 0.4) || dist(p, ahead(t, n.hitAt + 0.25)) > n.reach + t.r - 6));
    } else {
      b.late = es.length && !hitT && !b.flank && t && dist(t, p) < 320 ? (b.late || 0) + dt : 0;
      inp.lmb = P.ok && !!es.length && (!!hitT || (far && b.late > 1.5 && !(t && ball(p, t))));   // 遠程走不近（牌的順序是固定的）：空揮過牌，不要卡在那張
    }
    // 掘墓人：下一下就是掄擊、砸地而且鏟得了，先貼上去鏟起來再打
    if (inp.lmb && !p.act && p.char === 'digger' && p.cd <= 0 && !p.recast && b.wait < 2.5 && t && dist(t, p) < 200 && (special(p) || { t: 1 }).t === 0) inp.lmb = false;
    return inp;
  };
}
module.exports = { makeBots };
