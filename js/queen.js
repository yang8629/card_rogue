// DECKSTRIKE · queen.js：第 1 層的第二隻王「墓穴蛛后」和牠的網（規則；圖在 queen_art.js、queen_fx.js、queen_view.js）
//   網 W.webs ＝ [{ id, x, y, t 落地幾秒, life 留幾秒, sac 鼓包幾秒了（沒鼓＝-1） }]：踩著走路變慢；衝刺穿過去就破（自己電腦看碰到沒，報給房主拿掉），出招打不破
//   繃線 m.line ＝ 連到哪幾張網（編號，照順序；第一條從牠身上拉出去），被衝破其中一張＝整招斷掉、牠翻倒（招式 drop）
//   吊上去：在天上時 b.under（打不到、不會碰到人），影子在 m.tx、m.ty
'use strict';

BOSSES.queen = {
  name: '墓穴蛛后', col: '#cbc5b8', hp: [1980, 4400, 10800, 17000], r: 46, speed: 110, phase2: 0.5, phase3: 0.3, rest: [0.9, 0.65, 0.45], touch: 7,
  web: { r: 70, life: 10, slow: 0.5, max: 4, per: 2, hatch: 1.5 },   // 半徑、留幾秒、走路乘多少、最多幾張、每多一人多幾張、鼓幾秒爬出來
  link: { spit: 'line', hang: 'stab', rain: 'line', hatch: 'hang', stab: 'spit', line: 'spit' },
  intro: '踩到網會變慢：衝刺穿過去就破', p2: '新招式：孵小蜘蛛、滿地網', p3: '兩招連著出，休息更短',
  moves: {
    // 吐網：每個人腳下一張，連吐兩波（第二波晚 again 秒，落在那時候站的地方）
    spit: {
      from: 1, w: 3, wait: 0.8, again: 0.6,
      start(b, t) { for (const p of fighters()) webDrop(p, this.wait, 'spit'); return { st: 'wind', t: 0, a: angTo(b, t) }; },
      update(b, m, t) { if (!m.two && m.t >= this.again) { m.two = 1; if (t) m.a = b.a = angTo(b, t); for (const p of fighters()) webDrop(p, this.wait, 'spit'); } return m.t >= this.again + this.wait + 0.02; },
    },
    // 繃線：從牠身上連到最近的網、再一張連一張（pull 秒拉好），變紅 wait 秒後一起割，割完網收掉。拉線、變紅的時候衝破一張＝翻倒
    line: {
      from: 1, w: 3, pull: 0.35, wait: 1.0, wide: 30, rec: 0.8, daze: 0.25, ok: () => W.webs.length >= 2,
      start(b) {
        const L = []; let c = b, R = W.webs.slice();
        while (R.length) { const w = R.reduce((a, q) => (dist(q, c) < dist(a, c) ? q : a)); L.push(w); R = R.filter(q => q !== w); c = w; }
        for (const w of L) w.life = Math.max(w.life, w.t + this.pull + this.wait + 0.1);
        return { st: 'wind', t: 0, a: angTo(b, L[0]), line: L.map(w => w.id) };
      },
      update(b, m) {
        if (m.st === 'rec') return m.t >= this.rec;
        if (m.t < this.pull + this.wait) return false;
        const L = lineShapes(b, m); b.hitBy = 'line'; strike(b, L); b.hitBy = '';
        emitFx({ k: 'webcut', L: L.map(s => [s.x, s.y, s.x1, s.y1].map(Math.round)) }); W.webs = W.webs.filter(w => !m.line.includes(w.id));
        Object.assign(m, { st: 'rec', t: 0, line: null }); return false;
      },
    },
    // 前腳連刺：左、右各偏 side，再中間；每下隔 gap 秒
    stab: {
      from: 1, w: 3, near: 240, wind: 0.45, gap: 0.35, at: n => (n ? BOSSES.queen.moves.stab.gap : BOSSES.queen.moves.stab.wind), lock: 0.25, side: 24 * Math.PI / 180, len: 170, wide: 50, rec: 0.6, dmg: ['shot', 'shot', 'big'],
      start(b, t) { return { st: 'wind', t: 0, n: 0, a: angTo(b, t) }; },
      update(b, m, t) {
        if (m.st === 'rec') return m.t >= this.rec;
        if (m.n === 0 && m.t < this.lock && t) m.a = b.a = angTo(b, t);
        if (m.t < this.at(m.n)) return false;
        const s = stabShape(b, m); b.hitBy = 'stab'; strike(b, [s]); b.hitBy = ''; emitFx({ k: 'qstab', x: Math.round(b.x), y: Math.round(b.y), a: +s.a.toFixed(2), n: m.n, len: s.len });
        m.st = ['s0', 's1', 'rec'][m.n]; m.t = 0; m.n++; return false;
      },
    },
    // 吊上去：收到天上，影子跟著人 follow 秒、停 hold 秒，砸下來留一張網；照人數多砸幾次、每次換人
    hang: {
      from: 1, w: 2, rise: 0.65, again: 0.3, follow: 1, hold: 0.5, r: 100, rec: 0.6,
      start(b, t) { return { st: 'wind', t: 0, a: b.a, n: 1, tgt: t.slot, done: { [t.slot]: 1 } }; },
      update(b, m, t, dt) {
        if (m.st === 'wind') { if (m.t >= this.rise) { b.under = true; Object.assign(m, { st: 'up', t: 0, tx: b.x, ty: b.y }); } return false; }
        if (m.st === 'up') {
          const p = aimAt(m, t), c = p ? clampTo(fightRoom(), p.x, p.y, 60) : { x: m.tx, y: m.ty }, k = Math.min(1, dt * 7); m.tx = lerp(m.tx, c.x, k); m.ty = lerp(m.ty, c.y, k);
          if (m.t < this.follow) return false;
          Object.assign(b, clampTo(fightRoom(), m.tx, m.ty, b.r)); pushOutOfPillars(b); m.tx = b.x; m.ty = b.y; m.st = 'fall'; m.t = 0;
          W.tele.push({ id: nid(), x: b.x, y: b.y, r: this.r, t: 0, dur: this.hold, dmg: bossHit('big'), kb: 420, by: 'queen', mv: 'hang', web: 1 }); return false;
        }
        if (m.st === 'fall') { if (m.t >= this.hold - 1e-6) { b.under = false; m.st = 'rec'; m.t = 0; } return false; }
        const more = m.n < bossN() && t; if (m.t < (more ? this.again : this.rec)) return false; if (!more) return true;
        turnTo(b, m, t); m.n++; m.st = 'wind'; m.t = this.rise - 0.35; return false;
      },
    },
    // 第 2 階段：孵小蜘蛛（每張網鼓起來，updateWebs 數時間）
    hatch: {
      from: 2, w: 2, rec: 1.1, ok: () => W.webs.length > 0 && W.enemies.length <= 6 + CFG.BOSS_N.capPer * (bossN() - 1),
      start(b) { for (const w of W.webs) { w.sac = 0; w.life = Math.max(w.life, w.t + BOSSES.queen.web.hatch + 1); } return { st: 'wind', t: 0, a: b.a }; },
      update(b, m) { return m.t >= this.rec; },
    },
    // 第 2 階段：滿地網
    rain: {
      from: 2, w: 1, at: 0.2, wait: 1, n: 5, per: 2, max: 10,
      start(b) { return { st: 'wind', t: 0, a: b.a, n: 0 }; },
      update(b, m) {
        if (!m.n && m.t >= this.at) {
          m.n = 1; const S = shuffle(roomSpots(fightRoom())), L = [], k = Math.min(this.max, this.n + this.per * (bossN() - 1));
          for (const far of [150, 90, 0]) for (const s of S) if (L.length < k && !L.includes(s) && L.every(q => dist(q, s) >= far)) L.push(s);
          for (const s of L) webDrop(s, this.wait, 'rain');
        }
        return m.t >= this.at + this.wait + 0.05;
      },
    },
    // 線被衝斷：翻倒（破綻）。不會自己抽到
    drop: { from: 9, w: 0, rec: 1, start: () => ({ st: 'rec', t: 0 }), update(b, m) { return m.t >= this.rec; } },
  },
};

const WEB = BOSSES.queen.web;
// 往 at 落一張網（紅圈 wait 秒）；look：嘴巴吐的、天上掉的（畫面）
function webDrop(at, wait, mv) { const { x, y } = clampTo(fightRoom(), at.x, at.y, 30); W.tele.push({ id: nid(), x, y, r: WEB.r, t: 0, dur: wait, dmg: bossHit('shot'), look: 'web' + mv, by: 'queen', mv, web: 1 }); }
function addWeb(x, y) {
  const cap = WEB.max + WEB.per * (bossN() - 1); W.webs.push({ id: nid(), x, y, t: 0, life: WEB.life, sac: -1 }); if (W.webs.length > cap) W.webs = W.webs.slice(-cap);
}
function updateWebs(dt) {
  if (!W.webs.length) return;
  for (const w of W.webs) {
    w.t += dt; if (w.sac < 0) continue;
    if ((w.sac += dt) < WEB.hatch) continue;
    w.sac = -1; const e = spawnEnemy('leaper', w.x, w.y); e.spawnT = 0.2; emitFx({ k: 'webpop', x: Math.round(w.x), y: Math.round(w.y) });
  }
  W.webs = W.webs.filter(w => w.t < w.life);
}
const webOn = (p, all) => (p.room !== W.room || p.down ? undefined : W.webs.find(w => dist(w, p) < WEB.r && (all || !(p.tore && p.tore[w.id]))));   // 踩著哪張（自己衝破的那張不等房主回覆就不算了）
// 自己電腦：衝刺碰到的網全破
function webDash(p) {
  for (let w; (w = webOn(p));) { (p.tore = p.tore || {})[w.id] = 1; report(p, { k: 'web', id: w.id, a: +p.dashA.toFixed(2) }); }
}
// 房主：這個人剛剛真的在衝、網就在旁邊
function webTear(p, m) {
  const w = W.webs.find(q => q.id === m.id), b = W.boss; if (!w || p.room !== W.room || dist(w, p) > WEB.r + 160 || W.t - (p.dashAt ?? -9) > 0.5 && !(p.dashT > 0)) return;
  W.webs = W.webs.filter(q => q !== w); emitFx({ k: 'webtear', id: w.id, x: Math.round(w.x), y: Math.round(w.y), a: +m.a || 0, sac: w.sac >= 0 ? 1 : 0 });
  if (!b || b.kind !== 'queen' || !b.m || b.m.id !== 'line' || b.m.st !== 'wind' || !b.m.line.includes(w.id)) return;
  const i = b.m.line.indexOf(w.id), P = linePts(b, b.m, w); emitFx({ k: 'websnap', L: [[P[i], P[i + 1]], [P[i + 1], P[i + 2]]].filter(q => q[0] && q[1]).map(q => q.flatMap(o => [Math.round(o.x), Math.round(o.y)])) });
  b.m = { id: 'drop', st: 'rec', t: 0, a: b.m.a, linked: 1 }; bossDaze(b, b.dzMax * BOSSES.queen.moves.line.daze, p.slot, 's');   // 漲滿就直接倒下
}
// 線的轉折點：牠 → 每一張網（隊友那邊照快照的網算；gone＝剛被拿掉的那張）
const linePts = (b, m, gone) => [b, ...(m.line || []).map(id => (gone && gone.id === id ? gone : W.webs.find(w => w.id === id))).filter(Boolean)];
const lineShapes = (b, m) => { const V = BOSSES.queen.moves.line, P = linePts(b, m), left = Math.max(0, V.pull + V.wait - m.t); return P.slice(1).map((q, i) => ({ k: 'l', x: P[i].x, y: P[i].y, x1: q.x, y1: q.y, a: angTo(P[i], q), len: dist(P[i], q), w: V.wide, left, dur: V.wait, dmg: bossHit('big') })); };
const stabShape = (b, m) => { const V = BOSSES.queen.moves.stab, n = m.n || 0; return { k: 'l', x: b.x, y: b.y, a: m.a + [-V.side, V.side, 0][n], len: V.len + b.r, w: V.wide, left: V.at(n) - m.t, dur: V.at(n), dmg: bossHit(V.dmg[n]), soft: !n && m.t < V.lock }; };

BOSS_WARN.queen = (b, m) => {
  const V = BOSSES.queen.moves;
  if (m.id === 'line' && m.st === 'wind' && m.t >= V.line.pull) return lineShapes(b, m);
  if (m.id === 'stab' && m.st !== 'rec') return [stabShape(b, m)];
  if (m.id === 'hang' && m.st === 'up') return [{ k: 'c', x: m.tx, y: m.ty, r: V.hang.r, left: V.hang.follow - m.t + V.hang.hold, dur: V.hang.follow + V.hang.hold, dmg: bossHit('big'), soft: 1 }];
  return [];
};
BOSS_MORE.queen = [m => [m.n || 0, Math.round(m.tx || 0), Math.round(m.ty || 0), m.line || 0], a => ({ n: a[0], tx: a[1], ty: a[2], line: a[3] || null })];
