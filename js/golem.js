// DECKSTRIKE · golem.js：第 2 層的第二隻王「拼骨巨像」和牠的兩隻手（規則；畫面先用簡單形狀，golem_view.js）
//   b.hands ＝ [左, 右]，每隻 { id, i, x, y, st, t 這個狀態幾秒了, dmg 這隻手受了多少 }；st：idle 在身邊、move 正在出招、stuck 插在地上（只有這時候打得到）、gone 碎了、down 整隻垮掉
//   打手＝打王：手卡著時 foesOf／enemyById 會多給「手」和「身體」兩種靶（handParts）。靶讀寫都是王的資料，只有位置、大小、編號是自己的；
//     同一份名單裡先被打到的那個算傷害，其他的只記手受了多少（partHit），所以一招同時掃到手和身體不會變兩倍
'use strict';

const HAND = { r: 40, stuck: 2.5, part: 0.05, daze: 0.25, side: 84 };   // 半徑、插在地上幾秒、受王血幾成就碎、碎一隻漲幾成暈條、平常離身體多遠
const handsOf = (b, st) => (b && b.hands ? b.hands.filter(h => h.st === st) : []);
const handsFree = b => handsOf(b, 'idle');
const handsNew = b => [0, 1].map(i => ({ id: nid(), i, x: b.x + (i ? 1 : -1) * HAND.side, y: b.y + 10, st: 'idle', t: 0, dmg: 0 }));
const handSt = (h, st) => { h.st = st; h.t = 0; };
// 落點：夾在地板裡、不進石頭（插在石頭裡會打不到）
function handSpot(x, y) { const q = Object.assign({ r: HAND.r, room: W.room }, clampTo(fightRoom(), x, y, HAND.r)); pushOutOfPillars(q); return clampTo(fightRoom(), q.x, q.y, HAND.r); }

// ---------- 靶 ----------
const isBoss = e => !!e && !!W.boss && (e === W.boss || e.of === W.boss);
function partOf(b, h, set) {
  const own = { of: b, hand: h || null, set, id: h ? h.id : b.id, x: h ? h.x : b.x, y: h ? h.y : b.y, r: h ? HAND.r : b.r };
  return new Proxy(b, { get: (t, k) => (k in own ? own[k] : t[k]), set: (t, k, v) => { (k in own ? own : t)[k] = v; return true; }, has: (t, k) => k in own || k in t });
}
// 名單裡的王換成「卡著的手＋身體」幾個靶（沒有手卡著：原樣）
function handParts(L) {
  const b = W.boss, H = handsOf(b, 'stuck'); if (!H.length || !L.includes(b)) return L;
  const set = {}; return [...H.map(h => partOf(b, h, set)), partOf(b, null, set), ...L.filter(e => e !== b)];
}
const handById = id => { const b = W.boss, h = b && b.hp > 0 && handsOf(b, 'stuck').find(q => q.id === id); return h ? partOf(b, h, {}) : undefined; };
// 要數幾隻、給幾份東西的名單：王只留一個靶，一起打到的手記在 set.side
function oneBoss(L) {
  const P = L.filter(isBoss); if (!P.length || (P.length === 1 && !P[0].of)) return L;
  const own = P.find(e => e.hand) || P[0]; if (own.of) { own.set.own = own; own.set.side = P.filter(e => e !== own && e.hand && e.hand !== own.hand).map(e => e.hand); }
  return L.filter(e => e === own || !isBoss(e));
}
function partHit(e, base, slot, mods) {
  const S = e.set, b = e.of; if (!S.own) S.own = e;
  if (S.own !== e) { handHurt(b, e.hand, S.last || 0, slot); return 0; }
  b.at = e.hand; const v = hitEnemy(b, base, slot, mods); b.at = null; S.last = v;
  for (const h of [e.hand, ...(S.side || [])]) handHurt(b, h, v, slot);
  return v;
}
function handHurt(b, h, v, slot) {
  if (!h || h.st !== 'stuck' || !(v > 0) || b.hp <= 0) return;
  h.dmg += v; h.flash = 0.1; if (h.dmg < b.maxhp * HAND.part) return;
  handSt(h, 'gone'); b.broke = (b.broke || 0) + 1; const both = b.hands.every(q => q.st === 'gone');
  emitFx({ k: 'handbreak', id: h.id, x: Math.round(h.x), y: Math.round(h.y), both: both ? 1 : 0 });
  bossDaze(b, both ? b.dzMax : b.dzMax * HAND.daze, slot, 's');
}
// 手跟著身體、插夠久自己拔出來；掃過去的手照招式的時間算位置（隊友推算也走這裡）
function handStep(b, dt) {
  const m = b.m; if (!b.hands) return;
  for (const h of b.hands) {
    h.t += dt; h.flash = Math.max(0, (h.flash || 0) - dt);
    if (h.st === 'idle') { const k = Math.min(1, dt * 8); h.x = lerp(h.x, b.x + (h.i ? 1 : -1) * HAND.side, k); h.y = lerp(h.y, b.y + 10, k); }
    else if (h.st === 'stuck' && h.t >= HAND.stuck) handSt(h, 'idle');
    else if (h.st === 'move' && m && m.id === 'sweep' && m.h === h.i && m.st === 'go') { const s = Math.min(m.len, sweepSp(m) * m.t); h.x = m.x + Math.cos(m.a) * s; h.y = m.y; }
  }
}

// ---------- 招式 ----------
const useHand = (b, h) => { handSt(h, 'move'); return h.i; };
// 影子跟著人：L ＝ [{ h 哪隻手, tgt 誰, tx, ty }]
function slapAim(b, m, t, n) {
  m.L = handsFree(b).slice(0, Math.min(n, Math.max(1, fighters().length))).map(h => { turnTo(b, m, t); const p = aimAt(m, t); useHand(b, h); return { h: h.i, tgt: p.slot, tx: h.x, ty: h.y }; });
}
// 拍：跟 follow 秒 → 停 hold 秒（紅圈）→ 砸下來。true＝這一輪砸完了
function slapStep(b, m, t, dt, V, mv, stick, hit = 'big') {
  if (m.st === 'aim') {
    for (const q of m.L) { const p = aimAt(q, t), c = p ? handSpot(p.x, p.y) : { x: q.tx, y: q.ty }, k = Math.min(1, dt * 9), h = b.hands[q.h]; q.tx = h.x = lerp(q.tx, c.x, k); q.ty = h.y = lerp(q.ty, c.y, k); }
    if (m.t < V.follow) return false;
    for (const q of m.L) { Object.assign(q, handSpot(q.tx, q.ty)); q.tx = Math.round(q.x); q.ty = Math.round(q.y); Object.assign(b.hands[q.h], { x: q.tx, y: q.ty }); W.tele.push({ id: nid(), x: q.tx, y: q.ty, r: V.r, t: 0, dur: V.hold, dmg: bossHit(hit), kb: 420, by: 'golem', mv, look: 'gslap' }); }
    m.st = 'fall'; m.t = 0; return false;
  }
  if (m.t < V.hold - 1e-6) return false;
  for (const q of m.L) { handSt(b.hands[q.h], stick ? 'stuck' : 'idle'); emitFx({ k: 'handslam', x: q.tx, y: q.ty }); }
  return true;
}
// 第三段接著要用同一雙手的招：等手拔出來再接
const sweepSp = m => m.len / BOSSES.golem.moves.sweep.cross;   // 房間多寬都是 cross 秒掃完
const handRec = (b, m, V) => m.t >= (b.phase >= 3 && !m.linked ? HAND.stuck + 0.05 : V.rec);

BOSSES.golem = {
  name: '拼骨巨像', col: '#d8c8a4', hp: [4550, 10000, 21000, 34000], r: 56, speed: 50, phase2: 0.5, phase3: 0.3, rest: [1.0, 0.7, 0.49], touch: 7,
  link: { slap: 'sweep', sweep: 'bones', clap: 'hammer', hammer: 'slap', flurry: 'bones', bones: 'slap' }, spare: 'bones',   // spare：要接的那招手不夠，換這招
  intro: '手砸下來會卡住：這時候打手，兩隻都打碎牠就垮了', p2: '新招式：連拍、槌地掉石頭', p3: '兩招連著出，休息更短',
  tick(b, dt) { if (!b.hands || b.regrow) { b.hands = handsNew(b); b.regrow = 0; emitFx({ k: 'handgrow', x: Math.round(b.x), y: Math.round(b.y) }); } handStep(b, dt); },
  down(b) { for (const h of b.hands || []) handSt(h, 'down'); b.regrow = 1; },   // 垮掉：爬起來兩隻手一起長回來
  moves: {
    // 拍下去：一人一隻手；三人以上再拍一輪，最後一輪才卡住
    slap: {
      from: 1, w: 3, follow: 0.8, hold: 0.5, again: 0.35, r: 90, rec: 0.5, ok: b => handsFree(b).length >= 1,
      start(b, t) { const m = { st: 'aim', t: 0, a: angTo(b, t), n: 1, done: {} }; slapAim(b, m, t, bossN()); return m; },
      update(b, m, t, dt) {
        if (m.st === 'rec') return m.t >= this.rec;
        const last = m.n >= (bossN() >= 3 ? 2 : 1); if (!slapStep(b, m, t, dt, this, 'slap', last)) return false;
        if (last || !t) { m.st = 'rec'; m.t = 0; m.L = null; return false; }
        m.n++; m.st = 'aim'; m.t = this.again; slapAim(b, m, t, bossN()); return false;
      },
    },
    // 掃過去：貼著地從房間一邊掃到另一邊，掃到底卡住
    sweep: {
      from: 1, w: 2, wind: 1, wide: 110, thick: 24, cross: 0.8, rec: 0.5, ok: b => handsFree(b).length >= 1,
      start(b, t) {
        const H = handsFree(b), h = pick(H), y = handSpot(t.x, t.y).y, edge = s => { let x = t.x; while (floorAt(x + s * (HAND.r + 10), y) && Math.abs(x - t.x) < A.w) x += s * 10; return x; }, L = edge(-1), Q = edge(1), a = h.i ? Math.PI : 0;   // 左手從左邊、右手從右邊
        useHand(b, h); Object.assign(h, { x: a ? Q : L, y }); return { st: 'wind', t: 0, a, h: h.i, x: a ? Q : L, y, len: Math.max(1, Q - L), hit: {} };
      },
      update(b, m) {
        if (m.st === 'rec') return m.t >= this.rec;
        if (m.st === 'wind') { if (m.t >= this.wind) { m.st = 'go'; m.t = 0; emitFx({ k: 'handsweep', x: Math.round(m.x), y: Math.round(m.y), a: +m.a.toFixed(2), len: Math.round(m.len) }); } return false; }
        const s = golemSweep(m); b.hitBy = 'sweep';
        for (const p of fighters()) if (!m.hit[p.slot] && Math.abs(p.x - s.x) < s.w + p.r * 0.6 && Math.abs(p.y - s.y) < s.half + p.r * 0.5 && hurtPlayer(p, bossHit('big'), b)) { m.hit[p.slot] = 1; pushPlayer(p, p.x - Math.cos(m.a), p.y, 420); }
        b.hitBy = ''; if (s.go > 0.01) return false;
        const h = b.hands[m.h]; Object.assign(h, handSpot(s.x, m.y)); handSt(h, 'stuck'); m.st = 'rec'; m.t = 0; return false;
      },
    },
    // 合掌：停在一個人左右兩邊，往中間夾，兩隻一起卡住
    clap: {
      from: 1, w: 2, wind: 0.9, gap: 150, reach: 90, wide: 108, rec: 0.6, ok: b => handsFree(b).length >= 2,
      start(b, t) { const c = handSpot(t.x, t.y); for (const h of b.hands) { useHand(b, h); h.x = c.x + (h.i ? 1 : -1) * this.gap; h.y = c.y; } return { st: 'wind', t: 0, a: angTo(b, t), x: c.x, y: c.y }; },
      update(b, m) {
        if (m.st === 'rec') return handRec(b, m, this);
        if (m.t < this.wind) return false;
        b.hitBy = 'clap'; strike(b, [golemClap(m)]); b.hitBy = ''; emitFx({ k: 'handclap', x: Math.round(m.x), y: Math.round(m.y) });
        for (const h of b.hands) { Object.assign(h, handSpot(m.x + (h.i ? 1 : -1) * 36, m.y)); handSt(h, 'stuck'); } m.st = 'rec'; m.t = 0; return false;
      },
    },
    // 噴骨頭：往每個人一扇；手少一隻就更常出
    bones: {
      from: 1, w: 2, wind: 0.6, n: 5, fan: 56 * Math.PI / 180, speed: 300, rec: 1.15, pant: 0.8, wt: b => 2 + 2 * handsOf(b, 'gone').length,
      start(b, t) { return { st: 'wind', t: 0, a: angTo(b, t) }; },
      update(b, m, t) {
        if (m.st === 'done') return m.t >= this.rec - this.wind; if (m.t < this.wind) return false;
        const F = fighters(); for (const p of F.length ? F : t ? [t] : []) for (let i = 0; i < this.n; i++) enemyShoot(b, angTo(b, p) + (i / (this.n - 1) - 0.5) * this.fan, this.speed, bossHit('shot'), 9);
        m.st = 'done'; m.t = 0; return false;
      },
    },
    // 第 2 階段：連拍三下，左右輪流、每下換人；前兩下 1 格，最後一下 2 格、卡住
    flurry: {
      from: 2, w: 2, follow: 0.45, hold: 0.4, r: 90, times: 3, rec: 0.5, ok: b => handsFree(b).length >= 1,
      start(b, t) { const m = { st: 'aim', t: 0, a: angTo(b, t), n: 1, done: {} }; slapAim(b, m, t, 1); return m; },
      update(b, m, t, dt) {
        if (m.st === 'rec') return m.t >= this.rec;
        const last = m.n >= this.times, was = m.L[0] && m.L[0].h; if (!slapStep(b, m, t, dt, this, 'flurry', last || !t, last ? 'big' : 'shot')) return false;
        if (last || !t) { m.st = 'rec'; m.t = 0; m.L = null; return false; }
        const F = handsFree(b); if (F.length > 1 && F[0].i === was) b.hands[was].st = 'wait';   // 換另一隻手
        m.n++; m.st = 'aim'; m.t = 0; slapAim(b, m, t, 1); if (b.hands[was].st === 'wait') handSt(b.hands[was], 'idle'); return false;
      },
    },
    // 第 2 階段：兩手槌自己面前，天花板掉石頭（每人腳下一個＋隨機幾個），兩隻手卡住
    hammer: {
      from: 2, w: 2, wind: 0.8, r: 90, rock: 60, fall: 1, extra: 4, rec: 0.6, ok: b => handsFree(b).length >= 2,
      start(b, t) { for (const h of b.hands) useHand(b, h); const a = angTo(b, t), c = clampTo(fightRoom(), b.x + Math.cos(a) * (b.r + 60), b.y + Math.sin(a) * (b.r + 60), HAND.r); return { st: 'wind', t: 0, a, x: c.x, y: c.y }; },
      update(b, m) {
        if (m.st === 'rec') return handRec(b, m, this);
        for (const h of b.hands) { h.x = m.x + (h.i ? 1 : -1) * 40; h.y = m.y; }
        if (m.t < this.wind) return false;
        b.hitBy = 'hammer'; strike(b, golemHammer(m), 420); b.hitBy = ''; emitFx({ k: 'handslam', x: Math.round(m.x), y: Math.round(m.y), big: 1 });
        const L = fighters().map(p => clampTo(fightRoom(), p.x, p.y, 40)), S = shuffle(roomSpots(fightRoom())), n = L.length + this.extra; for (const s of S) if (L.length < n && L.every(q => dist(q, s) >= this.rock)) L.push(s);
        for (const q of L) W.tele.push({ id: nid(), x: q.x, y: q.y, r: this.rock, t: 0, dur: this.fall, dmg: bossHit('shot'), by: 'golem', mv: 'hammer', look: 'grock' });
        for (const h of b.hands) { Object.assign(h, handSpot(h.x, h.y)); handSt(h, 'stuck'); } m.st = 'rec'; m.t = 0; return false;
      },
    },
  },
};

// 會打到哪（畫面、隊友、電腦玩家都看這裡）
const golemSweep = m => { const V = BOSSES.golem.moves.sweep, sp = sweepSp(m), s = Math.min(m.len, sp * m.t); return { k: 's', x: m.x + Math.cos(m.a) * s, y: m.y, a: m.a, half: V.wide / 2, w: V.thick, sp, go: m.len - s, left: 0, dur: V.wind, dmg: bossHit('big') }; };
const golemClap = m => { const V = BOSSES.golem.moves.clap; return { k: 'l', x: m.x - V.reach, y: m.y, a: 0, len: V.reach * 2, w: V.wide, left: V.wind - m.t, dur: V.wind, dmg: bossHit('big') }; };
const golemHammer = m => { const V = BOSSES.golem.moves.hammer; return [{ k: 'c', x: m.x, y: m.y, r: V.r, left: V.wind - m.t, dur: V.wind, dmg: bossHit('big') }]; };
BOSS_WARN.golem = (b, m) => {
  const V = BOSSES.golem.moves[m.id], S = BOSSES.golem.moves.sweep;
  if ((m.id === 'slap' || m.id === 'flurry') && m.st === 'aim') return (m.L || []).map(q => ({ k: 'c', x: q.tx, y: q.ty, r: V.r, left: V.follow - m.t + V.hold, dur: V.follow + V.hold, dmg: bossHit(m.id === 'flurry' && m.n < V.times ? 'shot' : 'big'), soft: 1 }));
  if (m.id === 'sweep' && m.st === 'wind') return [{ k: 'l', x: Math.cos(m.a) < 0 ? m.x - m.len : m.x, y: m.y, a: 0, len: m.len, w: S.wide, left: S.wind - m.t, dur: S.wind, dmg: bossHit('big') }];
  if (m.id === 'sweep' && m.st === 'go') return [golemSweep(m)];
  if (m.id === 'clap' && m.st === 'wind') return [golemClap(m)];
  if (m.id === 'hammer' && m.st === 'wind') return golemHammer(m);
  return [];
};
BOSS_MORE.golem = [m => [m.n || 0, Math.round(m.x || 0), Math.round(m.y || 0), Math.round(m.len || 0), m.h || 0, m.L ? m.L.map(q => [q.h, Math.round(q.tx), Math.round(q.ty)]) : 0], a => ({ n: a[0], x: a[1], y: a[2], len: a[3], h: a[4], L: a[5] ? a[5].map(q => ({ h: q[0], tx: q[1], ty: q[2] })) : null })];
// 快照：手在哪、什麼狀態、碎了沒（隊友照這個打）
const HAND_ST = ['idle', 'move', 'stuck', 'gone', 'down'];
const packHands = b => (b && b.hands ? b.hands.map(h => [h.id, Math.round(h.x), Math.round(h.y), HAND_ST.indexOf(h.st), Math.round(h.t * 100) / 100, Math.round(h.dmg)]) : undefined);
const unpackHands = L => (L ? L.map((a, i) => ({ id: a[0], i, x: a[1], y: a[2], st: HAND_ST[a[3]] || 'idle', t: a[4], dmg: a[5] })) : null);
