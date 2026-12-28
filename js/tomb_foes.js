// DECKSTRIKE · tomb_foes.js：第 3 層「王陵」的小怪怎麼動（數值在 enemies.js 的 ENEMIES）
//   會打到哪寫成形狀（WARN），打人、預兆的畫面、電腦玩家都看同一份，範圍不會各寫各的：
//     { k: 'c', x, y, r } 圓、{ k: 'f', x, y, a, r, arc } 扇形、{ k: 'l', x, y, a, len, w } 直線（從 x, y 往 a）、{ k: 's', x, y, a, half, sp, go } 橫著的一條往 a 掃過去（鏈子）
//     left 還剩幾秒打到、dur 總共預兆幾秒、dmg；soft：還在瞄、沒鎖定
//   隊友的電腦也要算得出一樣的形狀：只能用快照有的欄位，不夠的放 e.ex（foeExtra）
'use strict';

const inLine = (s, p) => { const dx = p.x - s.x, dy = p.y - s.y, f = dx * Math.cos(s.a) + dy * Math.sin(s.a); return f > -p.r * 0.5 && f < s.len + p.r * 0.5 && Math.abs(dy * Math.cos(s.a) - dx * Math.sin(s.a)) < s.w / 2 + p.r * 0.5; };
const IN_SHAPE = {
  c: (s, p) => Math.hypot(p.x - s.x, p.y - s.y) < s.r + p.r * 0.5,
  f: (s, p) => Math.hypot(p.x - s.x, p.y - s.y) < s.r + p.r && Math.abs(angDiff(s.a, angTo(s, p))) < s.arc / 2,
  l: inLine,
};
// 站在任何一塊裡的人痛一次（kb 推開）；回傳有沒有打到人
function strike(e, L, kb) {
  let n = 0;
  for (const p of fighters()) { const s = L.find(q => IN_SHAPE[q.k](q, p)); if (s && hurtPlayer(p, s.dmg, e)) { n++; if (kb) pushPlayer(p, e.x, e.y, kb); } }
  return n;
}
// 點到線段多遠
const segDist = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, k = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(p.x - a.x - dx * k, p.y - a.y - dy * k); };

const WARN = {
  // 鏈子：帶頭的那隻（編號小的）出一條，隊友那邊照兩隻現在的位置算
  chained(e, T) {
    const m = e.mate && enemyById(e.mate);
    if (!m || m.dead || e.id > m.id || (e.st !== 'wind' && e.st !== 'act')) return [];
    const sp = T.drag / T.dragT, on = e.st === 'act';
    return [{ k: 's', x: (e.x + m.x) / 2, y: (e.y + m.y) / 2, a: e.a, half: dist(e, m) / 2, sp, go: on ? Math.max(0, T.drag - e.t * sp) : T.drag, w: T.chainW, left: on ? 0 : T.wind - e.t, dur: T.wind, dmg: T.dmg }];
  },
  spear(e, T) {
    if (e.st === 'wind') return [{ k: 'l', x: e.x, y: e.y, a: e.a, len: T.len, w: T.spearR * 2, left: T.wind - e.t, dur: T.wind, dmg: T.dmg, sp: T.throwSpeed, soft: e.t < T.wind * T.lock }];
    if (e.st === 'empty' && e.t >= T.stuck - T.backWarn) return [{ k: 'l', x: e.tx, y: e.ty, a: Math.atan2(e.y - e.ty, e.x - e.tx), len: Math.hypot(e.x - e.tx, e.y - e.ty), w: T.spearR * 2, left: T.stuck - e.t, dur: T.backWarn, dmg: T.dmg, sp: T.throwSpeed }];
    if ((e.st === 'throw' || e.st === 'back') && e.tx) { const a = e.st === 'throw' ? e.a : Math.atan2(e.y - e.ty, e.x - e.tx), d = Math.hypot(e.x - e.tx, e.y - e.ty); return [{ k: 'l', x: e.tx, y: e.ty, a, len: e.st === 'throw' ? Math.max(0, T.len - d) : d, w: T.spearR * 2, left: 0, dur: 1, dmg: T.dmg, sp: T.throwSpeed }]; }
    return [];
  },
};
Object.assign(WARN, {
  general(e, T) {
    const L = [];
    if (e.st === 'cut') { const w = T.cutWind[e.n]; L.push({ k: 'f', x: e.x, y: e.y, a: e.a, r: T.cutR, arc: T.cutArc, left: w - e.t, dur: w, dmg: T.cut[e.n], soft: e.t < w * 0.4 }); }
    if (e.st === 'flail') L.push({ k: 'c', x: e.x, y: e.y, r: T.flailR, left: T.flailWind - e.t, dur: T.flailWind, dmg: T.flail });
    if (e.st === 'thrust') L.push({ k: 'l', x: e.x, y: e.y, a: e.a, len: T.thrustLen, w: T.thrustW, left: T.thrustWind - e.t, dur: T.thrustWind, dmg: T.thrust, soft: e.t < T.thrustWind * 0.6 });
    if (e.gt != null) L.push(gazeLine(e.x + T.floatX, e.y, e.ga, e.gt));   // 飄在旁邊的頭
    return L;
  },
  skull: e => (e.st === 'gaze' ? [gazeLine(e.x, e.y, e.a, e.t)] : []),
  casket(e, T) {
    if (e.st === 'open' || e.st === 'suck') { const dur = T.openT + T.suckT, t = e.st === 'open' ? e.t : T.openT + e.t; return [{ k: 'c', x: e.x, y: e.y, r: T.biteR, left: dur - t, dur, dmg: T.bite }]; }
    if (e.st === 'up' || e.st === 'hang') { const dur = T.upT + T.hangT, t = e.st === 'up' ? e.t : T.upT + e.t; return [{ k: 'c', x: e.x, y: e.y, r: T.slamR, left: dur - t, dur, dmg: T.slam, soft: e.st === 'up' }]; }
    if (e.st === 'aim' || e.st === 'roll') { const on = e.st === 'roll'; return [{ k: 's', x: e.x, y: e.y, a: e.a, half: T.rollW / 2, sp: T.rollSpeed, go: on ? Math.max(0, T.rollLen - e.t * T.rollSpeed) : T.rollLen, w: e.r, left: on ? 0 : T.aimT - e.t, dur: T.aimT, dmg: T.roll, soft: !on && e.t < T.aimT * T.lock }]; }
    return [];
  },
});
const gazeLine = (x, y, a, t) => { const K = ENEMIES.skull; return { k: 'l', x, y, a, len: K.gazeLen, w: K.gazeW, left: K.gazeWind - t, dur: K.gazeWind, dmg: K.gaze, soft: t < K.gazeWind * K.gazeLock }; };
const aloft = e => e.type === 'casket' && (e.st === 'up' || e.st === 'hang');   // 活棺跳在空中：不擋人
const warnOf = e => (WARN[e.type] && !(e.stun > 0) && !(e.spawnT > 0) ? WARN[e.type](e, ENEMIES[e.type]) : []);
// 快照多送的一格 [送什麼, 隊友那邊放回去]：拖鏈屍跟誰一對、發狂了沒；將軍砍到第幾下、飄著的頭瞪了幾秒、往哪瞪
const EXTRA = {
  chained: [e => [e.mate || 0, e.mad ? 1 : 0], (e, a) => { e.mate = a[0]; e.mad = a[1]; }],
  spear: [e => (e.bare ? 1 : 0), (e, a) => { e.bare = a; }],   // 矛斷了，還沒長回來
  general: [e => [e.n || 0, e.gt == null ? -1 : r2(e.gt), r2(e.ga || 0)], (e, a) => { e.n = a[0]; e.gt = a[1] < 0 ? null : a[1]; e.ga = a[2]; }],
};
const foeExtra = e => (EXTRA[e.type] ? EXTRA[e.type][0](e) : 0);

// 保持距離：太近往後退、太遠或看不到就走過去
function keepAway(e, T, t, dt) {
  const d = dist(e, t); e.a = angTo(e, t);
  if (!clearLine(e, fightRoom(), t.x, t.y, 6) || d > T.keep + 80) walk(e, e.a, T.speed, dt);
  else if (d < T.keep) backOff(e, T, t, dt);
}

// ---------- 魂火 ----------
// 怪死的時候：旁邊有活著的提燈人就留一團。提燈人自己、已經被救過的、精英和王生的、自己炸掉的爆屍都沒有
function leaveSoul(e) {
  const T = ENEMIES.lamp;
  if (e.raised || e.from || e.type === 'lamp' || isElite(e) || isProp(e) || !e.pack || !W.enemies.some(o => o.type === 'lamp' && !o.dead && dist(o, e) <= T.soulR)) return;
  W.souls.push({ id: nid(), x: e.x, y: e.y, t: 0, life: T.soulLife, step: 0, type: e.type, g: e.g, pack: e.pack });
}
const chanting = s => W.enemies.some(o => o.type === 'lamp' && !o.dead && o.st === 'chant' && o.sid === s.id);
// 被唸著的不會自己滅；沒有提燈人了就全部滅掉
function updateSouls(dt) {
  if (!W.souls.length) return;
  const T = ENEMIES.lamp; if (!W.enemies.some(o => o.type === 'lamp' && !o.dead)) { W.souls = []; return; }
  for (const s of W.souls) {
    if (!chanting(s)) s.t += dt;
    s.step = fighters().some(p => dist(p, s) < T.fireR + p.r * 0.5) ? s.step + dt : Math.max(0, s.step - dt);
    if (s.step >= T.stamp) { s.t = s.life; emitFx({ k: 'soulout', x: Math.round(s.x), y: Math.round(s.y) }); }
  }
  W.souls = W.souls.filter(s => s.t < s.life);
}

Object.assign(ENEMY_AI, {
  prop() {},
  // st：'move' 走位 → 'wind' 鏈子變紅 → 'act' 拖 → 'rec'。兩隻的 st 都由編號小的那隻換；另一隻被打暈（st 變回 move）就一起重來
  chained(e, T, t, dt) {
    let m = e.mate && W.enemies.find(o => o.id === e.mate && !o.dead);
    if (e.mate && !m) { e.mate = 0; e.mad = 1; goSt(e, 'move', { cd: 0.3 }); }
    if (!m && !e.mad) {
      m = W.enemies.find(o => o !== e && o.type === 'chained' && !o.dead && !o.mate && !o.mad && !(o.spawnT > 0));
      if (m) { e.mate = m.id; m.mate = e.id; }
      else if (W.pending.some(q => q.type === 'chained') || W.enemies.some(o => o !== e && o.type === 'chained' && !o.dead && !o.mate && !o.mad)) { e.a = angTo(e, t); if (dist(e, t) > 260) walk(e, e.a, T.speed, dt); return; }   // 另一隻還沒出來：等牠
      else e.mad = 1;
    }
    if (e.mad) return void ENEMY_AI.chase(e, { speed: T.madSpeed, dmg: T.mad, every: T.madEvery }, t, dt);
    const lead = e.id < m.id, both = o => { for (const x of [e, m]) goSt(x, o.st, Object.assign({}, o)); };
    if (e.st !== m.st) { if (e.st !== 'move') goSt(e, 'move', { cd: T.rest }); return; }
    if (e.st === 'move') {
      if (lead) {
        const c = { x: (e.x + m.x) / 2, y: (e.y + m.y) / 2 }, a = angTo(c, t), q = k => clampTo(fightRoom(), t.x - Math.cos(a) * T.back - Math.sin(a) * T.side * k, t.y - Math.sin(a) * T.back + Math.cos(a) * T.side * k, T.r || e.r), A = q(1), B = q(-1), keep = dist(e, A) + dist(m, B) <= dist(e, B) + dist(m, A);
        e.post = keep ? A : B; m.post = keep ? B : A;
        // 鏈子張開了、人在鏈子前面拖得到的地方：往人那邊拖
        const L = dist(e, m), ux = (m.x - e.x) / (L || 1), uy = (m.y - e.y) / (L || 1), f = (t.x - e.x) * ux + (t.y - e.y) * uy, h = (t.y - e.y) * ux - (t.x - e.x) * uy;
        if (e.cd <= 0 && m.cd <= 0 && !m.held && !(m.buried > 0) && L > T.side && L < T.side * 2.8 && f > L * 0.15 && f < L * 0.85 && Math.abs(h) < T.drag * 0.8) return both({ st: 'wind', a: Math.atan2(uy, ux) + (h > 0 ? 1 : -1) * Math.PI / 2, hit: {} });
      }
      e.a = angTo(e, t);
      if (e.post && dist(e, e.post) > 8) { e.goal = e.post; walk(e, angTo(e, e.post), T.speed, dt); }
      return;
    }
    if (e.st === 'act') {
      e.x += Math.cos(e.a) * T.drag / T.dragT * dt; e.y += Math.sin(e.a) * T.drag / T.dragT * dt;
      if (lead) for (const p of fighters()) if (!e.hit[p.slot] && segDist(p, e, m) < T.chainW + p.r * 0.6 && hurtPlayer(p, T.dmg, e)) e.hit[p.slot] = 1;
    }
    if (lead && e.t >= { wind: T.wind, act: T.dragT, rec: T.rec }[e.st]) both(e.st === 'wind' ? { st: 'act' } : e.st === 'act' ? { st: 'rec' } : { st: 'move', cd: T.rest });
  },
  lamp(e, T, t, dt) {
    const s = e.sid && W.souls.find(q => q.id === e.sid);
    if (e.st === 'chant') {
      if (!s) return void goSt(e, 'move', { cd: T.rest, sid: 0, tx: 0, ty: 0 });
      if (e.t < T.chant) return;
      const o = spawnEnemy(s.type, s.x, s.y);
      Object.assign(o, { hp: Math.round(o.maxhp * T.half), raised: 1, g: s.g, pack: s.pack, spawnT: 0.5 });
      W.souls = W.souls.filter(q => q !== s); emitFx({ k: 'raise', x: Math.round(s.x), y: Math.round(s.y) });
      return void goSt(e, 'move', { cd: T.rest, sid: 0, tx: 0, ty: 0 });
    }
    keepAway(e, T, t, dt);
    if (e.cd > 0) return;
    const q = W.souls.filter(x => !chanting(x)).sort((x, y) => dist(x, e) - dist(y, e))[0];
    if (q) goSt(e, 'chant', { sid: q.id, tx: q.x, ty: q.y });
  },
  // st：'move' → 'wind' 瞄 → 'throw' 矛在飛（e.tx, e.ty）→ 'empty' 矛插在地上（e.pk 那支 pike）→ 'back' 矛飛回來
  spear(e, T, t, dt) {
    const fly = (x, y) => { e.tx = x; e.ty = y; for (const p of fighters()) if (!e.hit[p.slot] && Math.hypot(p.x - x, p.y - y) < p.r + T.spearR && hurtPlayer(p, T.dmg, e)) e.hit[p.slot] = 1; };
    const pk = e.pk && W.enemies.find(o => o.id === e.pk && !o.dead);
    if (e.pk && !pk) { setStun(e, T.snap); return void goSt(e, 'move', { pk: 0, cd: T.regrow, tx: 0, ty: 0, bare: 1 }); }   // 矛被打斷
    if (pk && e.st !== 'empty') goSt(e, 'empty');   // 矛在外面的時候被打暈，醒來重數
    if (e.st === 'move') {
      if (e.cd <= 0) e.bare = 0;
      keepAway(e, T, t, dt);
      if (e.cd <= 0 && dist(e, t) < T.len - 30 && clearLine(e, fightRoom(), t.x, t.y, 6)) goSt(e, 'wind');
    } else if (e.st === 'wind') {
      if (e.t < T.wind * T.lock) e.a = angTo(e, leadAim(e, t));
      if (e.t >= T.wind) goSt(e, 'throw', { hd: e.r, hit: {} });
    } else if (e.st === 'throw') {
      const at = d => [e.x + Math.cos(e.a) * d, e.y + Math.sin(e.a) * d], d0 = e.hd; e.hd = Math.min(T.len, e.hd + T.throwSpeed * dt);
      const hitWall = eliteBlocked(...at(e.hd), 6); if (hitWall) e.hd = d0;
      fly(...at(e.hd));
      if (!hitWall && e.hd < T.len) return;
      const o = spawnMinion('pike', e.tx, e.ty, e); Object.assign(o, { x: e.tx, y: e.ty, hp: 1, maxhp: 1, spawnT: 0, a: e.a });
      goSt(e, 'empty', { pk: o.id });
    } else if (e.st === 'empty') {
      if (e.t < T.stuck - T.backWarn) return void keepAway(e, T, t, dt);
      e.a = Math.atan2(e.ty - e.y, e.tx - e.x);
      if (e.t >= T.stuck) { pk.dead = true; goSt(e, 'back', { pk: 0, hit: {} }); }
    } else if (e.st === 'back') {
      const d = Math.hypot(e.x - e.tx, e.y - e.ty), s = Math.min(d, T.throwSpeed * dt);
      fly(e.tx + (e.x - e.tx) / (d || 1) * s, e.ty + (e.y - e.ty) / (d || 1) * s);
      if (d - s < e.r + 6) goSt(e, 'move', { cd: T.every, tx: 0, ty: 0 });
    }
  },
});

// ---------- 精英 ----------
const swing = (e, r, arc) => emitFx({ k: 'eswing', x: Math.round(e.x), y: Math.round(e.y), a: +e.a.toFixed(2), r, arc, by: e.type, id: e.id, n: e.st === 'cut' ? e.n : 0 });
Object.assign(ENEMY_AI, {
  // st：'move' → 'cut'（e.n 第幾下）／'toss' 丟頭／'thrust' → 'lunge'；頭在外面：'blind' 慢慢走 → 'flail' 亂揮
  general(e, T, t, dt) {
    e.nx = (e.nx == null ? T.next : e.nx) - dt; e.tc = (e.tc == null ? T.tossCd * 0.3 : e.tc) - dt;
    if (e.rage) gazeStep(e, T, dt);
    const head = e.head && W.enemies.find(o => o.id === e.head && !o.dead);
    if (e.head && !head) {   // 頭被打破：身體暈
      e.head = 0; e.tc = T.tossCd; setStun(e, T.headStun); return void goSt(e, 'move', { nx: T.next });
    }
    if (head && head.t >= T.headT) { head.dead = true; Object.assign(e, { head: 0, tc: T.tossCd }); emitFx({ k: 'headback', id: e.id, x: Math.round(head.x), y: Math.round(head.y) }); return void goSt(e, 'move', { nx: T.next }); }
    if (head && e.st !== 'blind' && e.st !== 'flail') goSt(e, 'blind');
    const n = nearestTo(e, t), d = dist(n, e);
    if (e.st === 'move') {
      e.a = angTo(e, t); if (dist(e, t) > e.r + t.r + 20) walk(e, e.a, T.speed, dt);
      if (e.nx > 0) return;
      const far = fighters().filter(p => dist(p, e) > T.thrustAt && dist(p, e) < T.thrustLen + 60), k = pickMove(e, [['cut', d < T.cutAt], ['toss', !e.rage && e.tc <= 0], ['thrust', far.length]], dt);
      if (k === 'cut') goSt(e, 'cut', { n: 0, a: angTo(e, n) });
      else if (k === 'thrust') { const p = pick(far); goSt(e, 'thrust', { tgt: p.slot, a: angTo(e, p) }); }
      else if (k === 'toss') {
        const p = fighters().reduce((b, q) => (dist(q, e) > dist(b, e) ? q : b), t), c = clampTo(fightRoom(), p.x, p.y, 30);
        dropTele(e, c.x, c.y, T.tossR, T.tossT, T.toss, 'head'); goSt(e, 'toss', { tx: c.x, ty: c.y, a: angTo(e, p) });
      }
    } else if (e.st === 'cut') {
      const w = T.cutWind[e.n]; if (e.t < w * 0.4) e.a = angTo(e, n);
      if (d > e.r + n.r + 6) { e.x += Math.cos(e.a) * T.cutStep / w * dt; e.y += Math.sin(e.a) * T.cutStep / w * dt; }
      if (e.t < w) return;
      strike(e, WARN.general(e, T).slice(0, 1)); swing(e, T.cutR, T.cutArc);
      if (e.n < 2) goSt(e, 'cut', { n: e.n + 1 }); else goSt(e, 'pant');
    } else if (e.st === 'toss') {
      if (e.t < T.tossT) return;
      const o = spawnMinion('skull', e.tx, e.ty, e), hp = Math.max(1, Math.round(e.maxhp * T.headPart)); Object.assign(o, { x: e.tx, y: e.ty, hp, maxhp: hp, spawnT: 0 });
      goSt(e, 'blind', { head: o.id, tx: 0, ty: 0, cd: T.flailEvery });
    } else if (e.st === 'blind') {
      e.a = angTo(e, n); if (d > e.r + n.r + 10) walk(e, e.a, T.speed * T.blind, dt);
      if (e.cd <= 0 && d < T.flailR) goSt(e, 'flail');
    } else if (e.st === 'flail') {
      if (e.t < T.flailWind) return;
      strike(e, WARN.general(e, T).slice(0, 1)); swing(e, T.flailR, Math.PI * 2); goSt(e, 'blind', { cd: T.flailEvery });
    } else if (e.st === 'thrust') {
      const p = playerBySlot(e.tgt); if (p && e.t < T.thrustWind * 0.6 && fighters().includes(p)) e.a = angTo(e, p);
      if (e.t < T.thrustWind) return;
      strike(e, WARN.general(e, T).slice(0, 1), 320); emitFx({ k: 'lunge', id: e.id, by: e.type, x: Math.round(e.x), y: Math.round(e.y), a: +e.a.toFixed(2), len: T.thrustLen, w: T.thrustW }); goSt(e, 'lunge', { hd: 0 });
    } else if (e.st === 'lunge') {
      const s = Math.min(T.thrustLen / T.lungeT * dt, T.thrustLen - e.hd), x = e.x + Math.cos(e.a) * s, y = e.y + Math.sin(e.a) * s, wall = eliteBlocked(x, y, e.r * 0.8);
      if (!wall) { e.x = x; e.y = y; e.hd += s; }
      if (wall || e.hd >= T.thrustLen - 0.01) goSt(e, 'pant');
    } else if (e.st === 'pant') { if (e.t >= T.pant) goSt(e, 'move', { nx: T.next }); }
  },
  // 掉在地上的頭：st 'move' 等 → 'gaze' 瞪（紅線）
  skull(e, T, t) {
    if (e.st === 'gaze') {
      const p = playerBySlot(e.tgt); if (p && e.t < T.gazeWind * T.gazeLock && fighters().includes(p)) e.a = angTo(e, p);
      if (e.t >= T.gazeWind) { gazeHit(e, e.x, e.y, e.a); goSt(e, 'move', { t: e.t0 + T.gazeWind }); }
    } else { const k = e.gz || 0; if (k < T.gazeAt.length && e.t >= T.gazeAt[k]) { const p = pick(fighters()) || t; goSt(e, 'gaze', { t0: e.t, gz: k + 1, tgt: p.slot, a: angTo(e, p) }); } }
  },
  casket(e, T, t, dt) {
    e.nx = (e.nx == null ? T.next : e.nx) - dt; const n = nearestTo(e, t), d = dist(n, e);
    if (e.st === 'move') {
      e.a = angTo(e, t); if (dist(e, t) > e.r + t.r + 10) walk(e, e.a, T.speed, dt);
      if (e.nx > 0) return;
      const k = pickMove(e, [['open', d < T.suckR], ['up', 1], ['aim', d < T.rollLen + 60], ['pour', minions(e) < T.cap]], dt);
      if (k) goSt(e, k, { tgt: t.slot, a: angTo(e, t), pl: 0 });
    } else if (e.st === 'open') { if (e.t >= T.openT) goSt(e, 'suck', { pl: 0 }); }
    else if (e.st === 'suck') {   // 玩家的位置在自己電腦算：一小段一小段推，合起來每秒 pull
      if (e.t >= e.pl * T.pullEvery && e.pl < Math.round(T.suckT / T.pullEvery)) { e.pl++; for (const p of fighters()) { const r = dist(p, e); if (r < T.suckR && r > e.r + p.r) pushPlayer(p, e.x, e.y, -pullSpeed(T.pull * T.pullEvery)); } }
      if (e.t < T.suckT) return;
      strike(e, [{ k: 'c', x: e.x, y: e.y, r: T.biteR, dmg: T.bite }]); emitFx({ k: 'bite', id: e.id, x: Math.round(e.x), y: Math.round(e.y), r: T.biteR }); goSt(e, 'pant');
    } else if (e.st === 'up') {
      e.air = true; const q = playerBySlot(e.tgt), p = q && fighters().includes(q) ? q : t, r = dist(p, e), s = Math.min(r, T.upSpeed * dt), a = angTo(e, p);
      e.x += Math.cos(a) * s; e.y += Math.sin(a) * s;
      if (e.t >= T.upT) goSt(e, 'hang', clampTo(fightRoom(), e.x, e.y, e.r));
    } else if (e.st === 'hang') {
      e.air = true; if (e.t < T.hangT) return;
      strike(e, [{ k: 'c', x: e.x, y: e.y, r: T.slamR, dmg: T.slam }], 320); emitFx({ k: 'eboom', x: Math.round(e.x), y: Math.round(e.y), r: T.slamR, by: e.type });
      if (e.rage) goSt(e, 'open', { last: 'open' }); else goSt(e, 'pant');
    } else if (e.st === 'aim') {
      const p = playerBySlot(e.tgt); if (p && e.t < T.aimT * T.lock && fighters().includes(p)) e.a = angTo(e, p);
      if (e.t >= T.aimT) goSt(e, 'roll', { hit: {} });
    } else if (e.st === 'roll') {
      const x = e.x + Math.cos(e.a) * T.rollSpeed * dt, y = e.y + Math.sin(e.a) * T.rollSpeed * dt, wall = eliteBlocked(x, y, e.r * 0.7);
      if (!wall) { e.x = x; e.y = y; }
      for (const p of fighters()) { const dx = p.x - e.x, dy = p.y - e.y; if (!e.hit[p.slot] && Math.abs(dx * Math.cos(e.a) + dy * Math.sin(e.a)) < e.r + p.r && Math.abs(dy * Math.cos(e.a) - dx * Math.sin(e.a)) < T.rollW / 2 + p.r * 0.5 && hurtPlayer(p, T.roll, e)) { e.hit[p.slot] = 1; pushPlayer(p, e.x, e.y, 420); } }
      if (wall || e.t * T.rollSpeed >= T.rollLen) goSt(e, 'pant');
    } else if (e.st === 'pour') {
      if (e.t < T.pourT) return;
      for (let i = 0; i < T.pour && minions(e) < T.cap; i++) spawnMinion('bones', e.x + (i ? 46 : -46), e.y + 24, e);
      emitFx({ k: 'pour', x: Math.round(e.x), y: Math.round(e.y) });
      goSt(e, 'move', { nx: T.next });
    } else if (e.st === 'pant') { if (e.t >= T.pant) goSt(e, 'move', { nx: T.next }); }
  },
});
const gazeHit = (e, x, y, a) => { const s = gazeLine(x, y, a, 0); strike(e, [s]); emitFx({ k: 'gaze', x: Math.round(x), y: Math.round(y), a: +a.toFixed(2), len: s.len, w: s.w }); };
// 換兇的將軍：飄著的頭自己數時間瞪人，跟身體出什麼招無關（e.gt 瞪了幾秒、沒在瞪是 null）
function gazeStep(e, T, dt) {
  const K = ENEMIES.skull;
  if (e.gt == null) { e.gz = (e.gz == null ? 1.5 : e.gz) - dt; if (e.gz <= 0) { const p = pick(fighters()); if (p) Object.assign(e, { gz: T.floatEvery, gt: 0, gs: p.slot, ga: angTo({ x: e.x + T.floatX, y: e.y }, p) }); } return; }
  e.gt += dt; const o = { x: e.x + T.floatX, y: e.y }, p = playerBySlot(e.gs);
  if (e.gt < K.gazeWind * K.gazeLock && p && fighters().includes(p)) e.ga = angTo(o, p);
  if (e.gt >= K.gazeWind) { e.gt = null; gazeHit(e, o.x, o.y, e.ga); }
}
