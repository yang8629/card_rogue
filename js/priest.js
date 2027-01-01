// DECKSTRIKE · priest.js：第 3 層的第二隻王「熄燈祭司」和房間裡的四盞燈（規則；畫面 priest_view.js）
//   b.lamps ＝ [{ i, x, y, on 亮著, t 這樣幾秒了 }]：不擋路、不擋子彈。黑火碰到就熄；熄掉的，玩家任何一招打到就亮（自己電腦照招式的範圍看：lampTry → 報給房主；房主算的那些招：lampArea）
//   只有「天黑」和「殘火」看燈。天黑 m.i ＝ 留著的那一盞：dark.wait 秒後整間一起打，站在亮著的光圈裡沒事；在那之前亮到 lampNeed() 盞＝取消，牠翻倒（招式 drop）
//   天黑的時候燈不會被還在飛的黑火弄熄（不然最後一盞沒了，誰都躲不掉）
'use strict';

const LAMP = { r: 30, light: 130, at: [[560, 330], [1040, 330], [560, 670], [1040, 670]] };   // 打得到的半徑、光圈半徑、在王房哪裡（離原本的柱子 180）
const lampsNew = () => LAMP.at.map(([x, y], i) => Object.assign({ i, on: 1, t: 9 }, inRoom(fightRoom(), x, y)));
const lampsOf = (b, on) => (b && b.lamps ? b.lamps.filter(q => !!q.on === !!on) : []);
const inLight = (b, p) => lampsOf(b, 1).some(q => dist(q, p) < LAMP.light);
const lampNeed = () => (W.players.filter(p => !p.gone).length >= 3 ? 4 : 3);   // 天黑：亮到幾盞就取消
const darkOn = b => !!b && b.kind === 'priest' && b.hp > 0 && !(b.stun > 0) && !!b.m && b.m.id === 'dark' && b.m.st === 'wind';
const darkLeft = b => Math.max(0, BOSSES.priest.moves.dark.wait - b.m.t);

// ---------- 燈 ----------
function lampOff(b, q) { if (!q.on) return; q.on = 0; q.t = 0; emitFx({ k: 'lampoff', i: q.i, x: Math.round(q.x), y: Math.round(q.y) }); }
function lampLit(b, q, slot) {
  if (q.on) return; q.on = 1; q.t = 0; emitFx({ k: 'lampon', i: q.i, x: Math.round(q.x), y: Math.round(q.y), s: slot || undefined });
  const m = b.m; if (m && m.L) m.L = m.L.filter(i => i !== q.i);   // 殘火：點亮的那盞不射了
  if (!slot || !darkOn(b) || lampsOf(b, 1).length < lampNeed()) return;
  emitFx({ k: 'darkstop', x: Math.round(b.x), y: Math.round(b.y) }); b.m = { id: 'drop', st: 'rec', t: 0, a: m.a, linked: 1 };
  bossDaze(b, b.dzMax * BOSSES.priest.moves.dark.daze, slot, 's');   // 漲滿就直接倒下
}
const lampsDark = p => (p && p.room === W.room && W.boss && W.boss.hp > 0 ? lampsOf(W.boss, 0) : []);
// 自己電腦：這一招（test：這個圓打不打得到）碰到哪盞熄掉的燈
function lampTry(p, test) { for (const q of lampsDark(p)) if (test({ x: q.x, y: q.y, r: LAMP.r })) report(p, { k: 'lamp', i: q.i }); }
// 房主算的招（瓶子落地、跳劈、引爆、大招…）：at 旁邊 r 內的
function lampArea(p, at, r) { for (const q of lampsDark(p)) if (dist(q, at) < r + LAMP.r) lampLit(W.boss, q, p.slot); }
ACT_APPLY.lamp = (p, m) => { const q = lampsDark(p).find(o => o.i === m.i); if (q && dist(q, p) < 900) lampLit(W.boss, q, p.slot); };
FIGHT_ACTS.add('lamp');
// 飛過去的黑火把燈弄熄（牠倒著的時候飛著的也算）
function updateLamps(dt) {
  const b = W.boss; if (!b || !b.lamps) return; for (const q of b.lamps) q.t += dt;
  if (!darkOn(b)) for (const e of W.eb) if (e.by === 'priest') for (const q of b.lamps) if (q.on && dist(q, e) < LAMP.r + e.r) lampOff(b, q);
}

// ---------- 招式 ----------
const priestShot = (b, x, y, r, a) => enemyShoot({ x, y, r, id: b.id, type: 'boss', kind: 'priest' }, a, BOSSES.priest.moves.fire.speed, bossHit('shot'), BOSSES.priest.moves.fire.r);
const nearTo = o => fighters().reduce((a, p) => (!a || dist(p, o) < dist(a, o) ? p : a), null);
BOSSES.priest = {
  name: '熄燈祭司', col: '#cfc8b4', hp: [6800, 14000, 29000, 48000], r: 40, speed: 90, stop: 240, phase2: 0.5, phase3: 0.3, rest: [0.9, 0.65, 0.45], touch: 3.5,   // stop：走到離人多遠就不再靠近
  link: { blow: 'dark', fire: 'staff', cross: 'ember', dark: 'fire', staff: 'fire', ember: 'fire' }, spare: 'fire',
  intro: '天黑的時候站進燈光裡；熄掉的燈，打一下就亮', p2: '新招式：十字火；熄掉的燈會射出黑火', p3: '兩招連著出，休息更短',
  needT: 1,
  tick(b) { if (!b.lamps) b.lamps = lampsNew(); },
  moves: {
    // 天黑：熄到剩一盞，wait 秒後整間一起打，只有亮著的光圈裡沒事（衝刺的無敵也躲不掉，守墓騎士的盾擋得住）
    dark: {
      from: 1, w: 2, wait: 3, daze: 0.25, pant: 0.8,
      start(b) { const on = lampsOf(b, 1), keep = pick(on.length ? on : b.lamps); lampLit(b, keep); for (const q of b.lamps) if (q !== keep) lampOff(b, q); return { st: 'wind', t: 0, a: b.a, i: keep.i }; },
      update(b, m) {
        if (m.t < this.wait) return false;
        b.hitBy = 'dark'; for (const p of fighters()) if (!inLight(b, p)) hurtPlayer(p, bossHit('big'), b, undefined, 0, 1); b.hitBy = '';
        emitFx({ k: 'darkhit', x: Math.round(b.x), y: Math.round(b.y) }); return true;
      },
    },
    // 黑火：往每個人丟一團，丟 times 次；as 每團的方向
    fire: {
      from: 1, w: 3, wind: 0.6, lock: 0.4, times: 2, r: 16, speed: 400, len: 640, rec: 0.5,
      start(b, t) { const ps = fighters(); return { st: 'wind', t: 0, n: 0, a: angTo(b, t), slots: ps.map(p => p.slot), as: ps.map(p => angTo(b, p)) }; },
      update(b, m) {
        if (m.st === 'rec') return m.t >= this.rec;
        if (m.t < this.lock) m.slots.forEach((s, i) => { const p = playerBySlot(s); if (p && fighters().includes(p)) m.as[i] = angTo(b, p); });
        m.a = b.a = m.as[0]; if (m.t < this.wind) return false;
        for (const a of m.as) priestShot(b, b.x, b.y, b.r, a); m.n++; m.t = 0; if (m.n >= this.times) m.st = 'rec'; return false;
      },
    },
    // 杖掃：前方半圈，左掃、右掃
    staff: {
      from: 1, w: 3, near: 200, winds: [0.6, 0.45], dmg: ['shot', 'big'], r: 150, arc: Math.PI, rec: 0.4,
      start(b, t) { return { st: 'wind', t: 0, n: 0, a: angTo(b, t), tgt: t.slot }; },
      update(b, m, t) {
        if (m.st === 'rec') return m.t >= this.rec;
        const w = this.winds[m.n]; if (m.t < w * 0.5) m.a = b.a = angTo(b, aimAt(m, t)); if (m.t < w) return false;
        b.hitBy = 'staff'; strike(b, WARN.boss(b), 320); b.hitBy = ''; emitFx({ k: 'eswing', x: Math.round(b.x), y: Math.round(b.y), a: +m.a.toFixed(2), r: this.r, arc: this.arc, by: 'priest', n: m.n });
        m.n++; m.t = 0; if (m.n > 1) m.st = 'rec'; return false;
      },
    },
    // 吹燈：飄到離牠最遠的亮燈旁邊（左邊或右邊 side，杖頭剛好在燈下），低頭吹 blow 秒；不打人，站著給人打
    blow: {
      from: 1, w: 2, speed: 420, blow: 1.2, side: 76, ok: b => lampsOf(b, 1).length >= 2,
      start(b) { const q = lampsOf(b, 1).reduce((a, o) => (dist(o, b) > dist(a, b) ? o : a)), s = q.x < b.x ? 1 : -1; return { st: 'go', t: 0, a: angTo(b, q), i: q.i, x: q.x + s * this.side, y: q.y + 2 }; },
      update(b, m, t, dt) {
        const q = b.lamps[m.i]; if (!q.on) return true;
        if (m.st === 'blow') { if (m.t < this.blow) return false; lampOff(b, q); return true; }
        const d = Math.hypot(m.x - b.x, m.y - b.y), s = Math.min(d, this.speed * dt); if (d > 1 && m.t < 3) kingStep(b, Math.atan2(m.y - b.y, m.x - b.x), s);
        if (d - s > 4 && m.t < 3) return false;
        m.st = 'blow'; m.t = 0; m.a = b.a = angTo(b, q); return false;
      },
    },
    // 第 2 階段：從牠身上往四個方向各一條黑火，再轉 45 度來一次；柱子擋得住
    cross: {
      from: 2, w: 2, winds: [0.8, 0.5], dmg: ['shot', 'big'], wide: 60, len: 1800, rec: 0.7,
      start(b) { return { st: 'wind', t: 0, n: 0, a: b.a }; },
      update(b, m) {
        if (m.st === 'rec') return m.t >= this.rec; if (m.t < this.winds[m.n]) return false;
        const L = crossShapes(b, m); b.hitBy = 'cross'; strike(b, L); b.hitBy = '';
        for (const q of b.lamps) if (L.some(s => segDist(q, s, { x: s.x + Math.cos(s.a) * s.len, y: s.y + Math.sin(s.a) * s.len }) < s.w / 2 + LAMP.r * 0.5)) lampOff(b, q);
        emitFx({ k: 'crossfire', x: Math.round(b.x), y: Math.round(b.y), n: m.n, L: L.map(s => Math.round(s.len)) }); m.n++; m.t = 0; if (m.n > 1) m.st = 'rec'; return false;
      },
    },
    // 第 2 階段：熄掉的燈（m.L 哪幾盞）鼓 wind 秒，往最近的人射一團；那之前點亮就不射。as[第幾盞] 往哪射
    ember: {
      from: 2, w: 2, wind: 1, lock: 0.7, rec: 0.4, ok: b => lampsOf(b, 0).length > 0,
      start(b) { const L = lampsOf(b, 0).map(q => q.i), m = { st: 'wind', t: 0, a: b.a, L, as: b.lamps.map(() => 0) }; emberAim(b, m); return m; },
      update(b, m) {
        if (m.st === 'rec') return m.t >= this.rec;
        if (m.t < this.lock) emberAim(b, m); if (m.t < this.wind) return false;
        for (const i of m.L) priestShot(b, b.lamps[i].x, b.lamps[i].y, 0, m.as[i]); m.L = null; m.st = 'rec'; m.t = 0; return false;
      },
    },
    // 天黑被取消：翻倒（破綻）。不會自己抽到
    drop: { from: 9, w: 0, rec: 1, start: () => ({ st: 'rec', t: 0 }), update(b, m) { return m.t >= this.rec; } },
  },
};
function emberAim(b, m) { for (const i of m.L) { const p = nearTo(b.lamps[i]); if (p) m.as[i] = angTo(b.lamps[i], p); } }
const crossShapes = (b, m) => { const V = BOSSES.priest.moves.cross, n = Math.min(m.n || 0, 1), room = fightRoom(); return [0, 1, 2, 3].map(i => { const a = (i + n / 2) * Math.PI / 2; return { k: 'l', x: b.x, y: b.y, a, len: rayLen(room, b.x, b.y, a, V.len), w: V.wide, left: V.winds[n] - m.t, dur: V.winds[n], dmg: bossHit(V.dmg[n]) }; }); };

// 會打到哪（畫面、隊友、電腦玩家都看這裡）。天黑是整間，不在這裡：看 darkOn、inLight
BOSS_WARN.priest = (b, m) => {
  const V = BOSSES.priest.moves[m.id]; if (!V || m.st !== 'wind') return [];
  const shot = (x, y, a) => ({ k: 'l', x, y, a, len: BOSSES.priest.moves.fire.len, w: BOSSES.priest.moves.fire.r * 2, sp: BOSSES.priest.moves.fire.speed, left: V.wind - m.t, dur: V.wind, dmg: bossHit('shot'), soft: m.t < V.lock });
  if (m.id === 'fire') return (m.as || []).map(a => shot(b.x + Math.cos(a) * b.r, b.y + Math.sin(a) * b.r, a));
  if (m.id === 'staff') { const n = m.n || 0, w = V.winds[n]; return w ? [{ k: 'f', x: b.x, y: b.y, a: m.a, r: V.r, arc: V.arc, left: w - m.t, dur: w, dmg: bossHit(V.dmg[n]), soft: m.t < w * 0.5 }] : []; }
  if (m.id === 'cross') return crossShapes(b, m);
  if (m.id === 'ember') return b.lamps ? (m.L || []).map(i => shot(b.lamps[i].x, b.lamps[i].y, m.as[i])) : [];
  return [];
};
BOSS_MORE.priest = [m => [m.n || 0, Math.round(m.x || 0), Math.round(m.y || 0), m.i || 0, m.L || 0], a => ({ n: a[0], x: a[1], y: a[2], i: a[3], L: a[4] || null })];
// 快照：燈亮著沒
const packLamps = b => (b && b.lamps ? b.lamps.map(q => [Math.round(q.x), Math.round(q.y), q.on ? 1 : 0, Math.round(Math.min(q.t, 99) * 100) / 100]) : undefined);
const unpackLamps = L => (L ? L.map((a, i) => ({ i, x: a[0], y: a[1], on: a[2], t: a[3] })) : null);
