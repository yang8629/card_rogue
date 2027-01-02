// 系統的檢查：地圖、走門（多人倒數、剛進來不會彈回去）、戰鬥房關門、清完拿金幣和獎勵、房間的東西每人各用各的、
//   休息、商店、密室、王房開洞往下一層、最後的王打倒就贏、鑽地、爆屍、墓穴蜘蛛
//   node systems.js（牌、特性、遺物本身在 cards.js）
'use strict';
const { loadGame, pickFirst } = require('./load');
let bad = 0;
const ok = (name, cond, info = '') => { if (!cond) bad++; console.log(`${cond ? '✓' : '✗'} ${name}${info ? '　' + info : ''}`); };
const step = (G, sec) => { for (let i = 0; i < sec * 60; i++) G.worldUpdate(1 / 60); };

// 照整層的格子找路往 (tx, ty) 走（通路會彎、會分兩條，跟人一樣看著路走）：回傳「現在該往哪個角度走」的函式
function pathDir(G, p, tx, ty) {
  const MT = G.CFG.MAP.tile, pil = Object.values(G.vm('terrain')().pil).flat(), open = (i, j) => G.vm('tileOpen')(i, j) && !pil.some(([x, y, r]) => Math.hypot((i + 0.5) * MT - x, (j + 0.5) * MT - y) < r + p.r + 8), ti = Math.floor(tx / MT), tj = Math.floor(ty / MT), D = new Map(), key = (i, j) => i + ',' + j, q = [[ti, tj]];
  D.set(key(ti, tj), 0);
  for (let h = 0; h < q.length && h < 20000; h++) { const [i, j] = q[h]; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = key(i + u, j + v); if (!D.has(k) && open(i + u, j + v) && Math.abs(i + u - ti) < 70 && Math.abs(j + v - tj) < 50) { D.set(k, D.get(key(i, j)) + 1); q.push([i + u, j + v]); } } }
  return () => { const i = Math.floor(p.x / MT), j = Math.floor(p.y / MT), at = (u, v) => D.has(key(u, v)) ? D.get(key(u, v)) : 1e9; let best = null, bv = at(i, j);
    for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const c = at(i + u, j + v); if (c < bv && !(u && v && (at(i + u, j) >= 1e9 || at(i, j + v) >= 1e9))) { bv = c; best = [i + u, j + v]; } }
    return best ? Math.atan2((best[1] + 0.5) * MT - p.y, (best[0] + 0.5) * MT - p.x) : Math.atan2(ty - p.y, tx - p.x); };
}
function start(team = ['blade']) {
  const G = loadGame(), { W, Run } = G;
  G.worldStart(team.map((c, i) => ({ slot: i + 1, name: c, char: c })));
  pickFirst(G);
  return { G, W, Run };
}
// 全隊進某一種房間（測試用：直接站進去）
const goto = (G, kind) => { const r = G.Run.rooms.find(x => x.kind === kind); for (const p of G.W.players) G.enterRoom(p, r.id, null); return r; };
const cur = (G, i = 0) => G.roomOf(G.W.players[i]);
// 整張地圖一套座標：(x, y) 是這間裡面的位置（預設打架那間）
const here = (G, x, y, room = G.fightRoom()) => G.vm('inRoom')(room, x, y);
const clampX = (G, x) => { const o = G.vm('roomOrg')(G.fightRoom()); return Math.max(o.x + 120, Math.min(o.x + G.CFG.ARENA.w - 120, x)); };
const spawnAt = (G, type, x, y) => { const at = here(G, x, y); return G.vm('spawnEnemy')(type, at.x, at.y); };
// 把正在打的那間打完：一直殺光、跑流程，直到沒有房間在打
function clear(G) { const { W } = G; for (let i = 0; i < 1200 && W.room != null; i++) { for (const e of W.enemies) { e.hp = 0; e.dead = true; } W.pending = []; G.worldUpdate(1 / 60); } }
// 讓打架那間停在「出怪前」（測試自己放怪，不讓流程出怪或清完）
function hold(G) { const { W } = G, r = G.fightRoom(); r.step = G.ROOM_FLOW[r.kind].indexOf('intro'); W.stepOn = true; W.stepT = -1e9; W.enemies = []; W.pending = []; }

// 1. 地圖：每層的房間數、全部走得到、起點隔壁有戰鬥房、王房是死路、密室只有一個門（從旁邊那間的裂牆進去）
{
  let badMap = 0, deadEnd = 0, info = '';
  for (let i = 0; i < 40; i++) {
    const { G, Run } = start(), R = Run.rooms, want = Object.values(G.CFG.FLOOR.rooms).reduce((a, b) => a + b, 0) + 3;
    const seen = new Set([0]), q = [0];
    while (q.length) for (const id of Object.values(R[q.shift()].doors)) if (!seen.has(id)) { seen.add(id); q.push(id); }
    const boss = R.find(r => r.kind === 'boss'), sec = R.find(r => r.kind === 'secret'), from = sec && R.find(r => r.hidden && r.doors[r.hidden] === sec.id);
    const firstFight = Object.values(R[0].doors).some(id => R[id].kind === 'fight');
    if (R.length !== want || seen.size !== R.length || !boss || !firstFight || !sec || Object.keys(sec.doors).length !== 1 || !from) { badMap++; info = JSON.stringify(R.map(r => r.kind)); }
    if (Object.keys(boss.doors).length === 1) deadEnd++;
  }
  ok('地圖：房間數對、全部走得到、起點隔壁有戰鬥房、有密室', badMap === 0, info);
  ok('王房大多是死路', deadEnd >= 30, `${deadEnd}/40`);
}
// 1b. 房型：每間照種類抽到形狀（精英祭壇場、王房整片、密室小間），房型不只一種；
//     密室打開後整層的地板連成一片（從起點中間走得到每一間的中間）、每間中間站得下、有地方生怪；同一份種子算出同一張圖
{
  let disc = 0, center = 0, few = 0, kindBad = 0, same = 0, info = '';
  const shapes = new Set();
  for (let i = 0; i < 30; i++) {
    const { G, Run } = start(), R = Run.rooms, MT = G.CFG.MAP.tile;
    for (const r of R) { shapes.add(r.shape); const want = G.ROOM_KINDS[r.kind].shapes; if (want && !want.includes(r.shape)) kindBad++; if (r.hidden) r.revealed = 1; }
    G.vm('terrainReset')();
    const T = G.vm('terrain')(), open = (a, b) => G.vm('tileOpen')(a, b), mid = r => G.vm('roomMid')(r);
    const s0 = mid(R[0]), seen = new Set([Math.floor(s0.x / MT) + ',' + Math.floor(s0.y / MT)]), q = [[Math.floor(s0.x / MT), Math.floor(s0.y / MT)]];
    for (let h = 0; h < q.length; h++) { const [x, y] = q[h]; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (x + dx) + ',' + (y + dy); if (!seen.has(k) && open(x + dx, y + dy)) { seen.add(k); q.push([x + dx, y + dy]); } } }
    for (const r of R) {
      const m = mid(r);
      if (!seen.has(Math.floor(m.x / MT) + ',' + Math.floor(m.y / MT))) { disc++; info = `${r.kind}/${r.shape}`; }
      if (G.vm('tileHit')(m.x, m.y, 30) || T.pil[r.id].some(([x, y, rr]) => Math.hypot(x - m.x, y - m.y) < rr + 40)) { center++; info = `中間 ${r.kind}/${r.shape}`; }
      if (G.vm('roomSpots')(r).length < (G.ROOM_KINDS[r.kind].fight ? 40 : 4)) { few++; info = `生怪點 ${r.kind}/${r.shape} ${G.vm('roomSpots')(r).length}`; }
    }
    const g1 = Buffer.from(T.g).toString('base64'); G.vm('terrainReset')(); if (Buffer.from(G.vm('terrain')().g).toString('base64') === g1) same++;
  }
  ok('房型照種類抽（精英、王、密室固定），一般房間的房型不只一種', !kindBad && shapes.size >= 6, [...shapes].join(','));
  ok('整層地板連成一片：從起點走得到每一間的中間；每間中間站得下、戰鬥房有地方生怪', !disc && !center && !few, `${disc}/${center}/${few} ${info}`);
  ok('同一份種子算出同一張圖（每台電腦自己算）', same === 30, `${same}/30`);
}
// 1b2. 每扇門都走得出去：從房間中間繞到門口、再往外走到通路中間（柱子、牆角不能卡住）
{
  let tot = 0, fail = '';
  for (let n = 0; n < 6; n++) {
    const { G, W, Run } = start(), DIRS = G.vm('DIRS'), p = W.players[0];
    for (const r of Run.rooms) { r.step = (G.ROOM_FLOW[r.kind] || []).length; r.seen = r.known = 1; if (r.hidden) r.revealed = 1; }
    W.room = null; G.vm('terrainReset')();
    for (const r of Run.rooms) for (const d of G.openDoors(r)) {
      tot++; G.enterRoom(p, r.id, null); p.go = null; p.inv = 99;
      Object.assign(p, G.vm('roomMid')(r));
      const dp = G.doorPos(r, d), [dx, dy] = DIRS[d], ep = G.vm('roomMid')(Run.rooms[r.doors[d]]), tx = ep.x, ty = ep.y;   // 往隔壁的正中間走（一定空著）
      const dir = pathDir(G, p, tx, ty);
      let ok = false;
      for (let i = 0; i < 60 * 10 && !ok; i++) {
        const out = (p.x - dp.x) * dx + (p.y - dp.y) * dy, a = dir();
        G.stepPlayer(p, { mx: Math.cos(a), my: Math.sin(a), aim: a, ax: tx, ay: ty }, 1 / 60); p.askT = 99;
        ok = out > G.CFG.RUN.hall / 2;
      }
      if (!ok) fail = `${r.kind}/${r.shape} 往 ${d}`;
    }
  }
  ok('每扇門從房間中間都走得到通路中間（不卡柱子、牆角）', !fail, fail || `${tot} 扇`);
}
// 1c. 照格子擋路：人走不進石頭；怪被牆擋著會繞過去（看不到目標時照格子走）
{
  const { G, W, Run } = start(), MT = G.CFG.MAP.tile;
  const r = goto(G, 'fight'); r.shape = 'ell'; r.fx = 0; r.fy = 0; G.vm('terrainReset')(); step(G, 0.1); hold(G);
  const o = G.vm('roomOrg')(r), p = W.players[0], T = G.vm('terrain')();
  // L 形：右上角是石頭（x 23 格以右、y 12 格以上）
  const rock = { x: o.x + 32 * MT, y: o.y + 5 * MT };
  Object.assign(p, { x: o.x + 30 * MT, y: o.y + 15 * MT });
  for (let i = 0; i < 60; i++) G.stepPlayer(p, { mx: 0, my: -1, aim: 0, ax: p.x, ay: p.y - 100 }, 1 / 60);
  ok('人往石頭走會被擋在地板上', !G.vm('tileHit')(p.x, p.y, p.r - 1) && p.y > o.y + 11 * MT, `${Math.round((p.y - o.y) / MT)} 格`);
  Object.assign(p, { x: o.x + 6 * MT, y: o.y + 5 * MT, inv: 99 });
  const e = G.vm('spawnEnemy')('mite', o.x + 33 * MT, o.y + 18 * MT); Object.assign(e, { spawnT: 0 });
  const d0 = Math.hypot(e.x - p.x, e.y - p.y);
  step(G, 9);
  ok('怪繞過 L 形的角走到人旁邊', Math.hypot(e.x - p.x, e.y - p.y) < 80, `${Math.round(d0)} → ${Math.round(Math.hypot(e.x - p.x, e.y - p.y))}`);
}
// 1d. 推出石頭：剛好貼牆不留浮點誤差的重疊、推不出來不搬到格子中間
{
  // 貼著牆走走道（隔壁還進不去，停在走道裡）：以前推到剛好貼牆會留 1e-14 的重疊、被當成推不出來，拉回房門口
  let jump = 0, n = 0;
  for (let k = 0; k < 3; k++) {
    const { G, W } = start(), p = W.players[0], r0 = cur(G);
    for (const d of G.openDoors(r0)) for (const side of [-1, 1]) {
      const dp = G.doorPos(r0, d), [dx, dy] = G.vm('DIRS')[d], mx = dx + side * dy * 0.7, my = dy + side * dx * 0.7, m = Math.hypot(mx, my);
      Object.assign(p, { x: dp.x - dx * 40, y: dp.y - dy * 40 }); n++;
      for (let i = 0; i < 120; i++) { const x0 = p.x, y0 = p.y; p.askT = 99; G.stepPlayer(p, { mx: mx / m, my: my / m, aim: 0, ax: p.x, ay: p.y }, 1 / 60); if (i) jump = Math.max(jump, Math.hypot(p.x - x0, p.y - y0)); }
    }
  }
  ok('貼著牆走走道不會被拉回房間', jump < 10, `${n} 趟，一幀最多走 ${jump.toFixed(1)}`);
  // 在打架那間的中間挖地形：cells 是 [格, 格, 1 地板／0 石頭]（相對中間那格），附近的障礙物拿掉
  const dig = cells => {
    const { G, W } = start(), MT = G.CFG.MAP.tile, r = goto(G, 'fight'); step(G, 0.1); hold(G);
    const T = G.vm('terrain')(), m = G.vm('roomMid')(r), ci = Math.floor(m.x / MT), cj = Math.floor(m.y / MT);
    for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) { const k = (cj + j - T.oy) * T.W + (ci + i - T.ox); T.g[k] = 1; T.pas[k] = -1; }
    for (const [i, j, v] of cells) T.g[(cj + j - T.oy) * T.W + (ci + i - T.ox)] = v;
    T.pil[r.id] = T.pil[r.id].filter(([x, y]) => Math.hypot(x - m.x, y - m.y) > 400);
    for (const p of W.players) Object.assign(p, { x: (ci + 5.5) * MT, y: (cj + 5.5) * MT, inv: 99 });
    return { G, W, MT, x0: ci * MT, y0: cj * MT };
  };
  // 大隻的怪（直徑比一格寬）一步踩到一格寬的凹口口上：上下兩個石頭角輪流推、推不出來 → 退回上一步，不搬到格子中間（座標照 smoke 抓到的角怪）
  {
    const cells = []; for (let j = -3; j <= 3; j++) for (let i = -3; i <= -1; i++) if (j || i !== -1) cells.push([i, j, 0]);
    const S = dig(cells), back = { x: S.x0 + 13.1, y: S.y0 + 19.88 }, c = S.G.vm('clampTo')(S.G.fightRoom(), S.x0 - 0.3, S.y0 + 22.54, 24, back);
    ok('大隻的怪擠不進一格寬的凹口：退回上一步', Math.hypot(c.x - back.x, c.y - back.y) < 0.5, `離上一步 ${Math.hypot(c.x - back.x, c.y - back.y).toFixed(1)}`);
  }
  // 圓心已經進了石頭格、最近那一邊的隔壁也是石頭：往有地板的那邊推出去（以前在兩格石頭之間來回推不出來）
  {
    const cells = []; for (let i = -2; i <= 2; i++) for (let j = 0; j <= 2; j++) cells.push([i, j, 0]);   // 只有上面是地板
    const S = dig(cells), o = { x: S.x0 + 18, y: S.y0 + S.MT - 2 }, okPush = S.G.vm('pushOffRock')(o, 10);
    ok('圓心在石頭裡：往有地板的那邊推出去', okPush && o.y <= S.y0 - 10, `${okPush} y ${(o.y - S.y0).toFixed(1)}`);
  }
  // 推完不留重疊（剛好貼牆會留 1e-14）：留著的話下一幀沿牆滑也算撞牆（撞牆傷害、王衝刺停下）
  {
    const S = dig([[0, 0, 0], [1, 0, 0], [0, 1, 0]]), tp = S.G.vm('tilePush'), po = S.G.vm('pushOffRock'); let left = 0, n = 0;
    for (let k = 0; k < 400; k++) { const a = k * 2.399, d = 6 + (k % 37) * 0.73, o = { x: S.x0 + 40 + Math.cos(a) * (40 + d), y: S.y0 + 40 + Math.sin(a) * (40 + d) }; if (!tp(o.x, o.y, 16)) continue; n++; po(o, 16); if (tp(o.x, o.y, 16)) left++; }
    ok('推出石頭後不留重疊', !left, `${left}/${n} 個位置還有重疊`);
  }
  // 跳蛛在空中越過石頭角：照直線飛到落點，中途不被搬到格子中間
  {
    const cells = []; for (let j = -3; j <= 0; j++) for (let i = 0; i <= 3; i++) cells.push([i, j, 0]);
    const S = dig(cells), MT = S.MT, e = S.G.vm('spawnEnemy')('leaper', S.x0 - 2 * MT, S.y0 - 2 * MT);
    Object.assign(e, { spawnT: 0, st: 'act', t: 0, x0: e.x, y0: e.y, tx: S.x0 + 5 * MT, ty: S.y0 + 4 * MT });
    const L = Math.hypot(e.tx - e.x0, e.ty - e.y0); let off = 0;
    for (let i = 0; i < 40 && e.st === 'act'; i++) { S.G.worldUpdate(1 / 60); off = Math.max(off, Math.abs((e.x - e.x0) * (e.ty - e.y0) - (e.y - e.y0) * (e.tx - e.x0)) / L); }
    ok('跳蛛在空中越過石頭角：照直線飛到落點', off < 1 && Math.hypot(e.x - e.tx, e.y - e.ty) < 2, `離直線最多 ${off.toFixed(1)}、離落點 ${Math.hypot(e.x - e.tx, e.y - e.ty).toFixed(1)}`);
  }
}

// 2. 走門（一層是連起來的）：從門口往外走過走道，踏進隔壁就換到那間、位置接著走道（不傳送、不重擺）；隊友留在原地；剛進來一秒內不會又被判走門
{
  const { G, W } = start(['blade', 'guard']), p = W.players[0], q = W.players[1], r0 = cur(G);
  const d = G.openDoors(r0)[0], to = r0.doors[d], dp = G.doorPos(r0, d), [dx, dy] = G.vm('DIRS')[d];
  p.x = dp.x - dx * 40; p.y = dp.y - dy * 40;
  step(G, 1.1);   // 開局一秒內不理會
  const far = G.doorPos(G.Run.rooms[to], { n: 's', s: 'n', w: 'e', e: 'w' }[d]), mid = G.vm('roomMid')(G.Run.rooms[to]), dir = pathDir(G, p, mid.x, mid.y);
  const walk = () => { for (let i = 0; i < 600 && p.room === r0.id; i++) {   // 小房間的通路比較長，最多走 10 秒
 const a = dir(); G.stepPlayer(p, { mx: Math.cos(a), my: Math.sin(a), aim: 0, ax: p.x, ay: p.y }, 1 / 60); G.worldUpdate(1 / 60); } };
  walk();
  const opp = { n: 's', s: 'n', w: 'e', e: 'w' }[d], ep = G.doorPos(G.Run.rooms[to], opp);
  const along = Math.abs((p.x - ep.x) * dx + (p.y - ep.y) * dy), side = Math.abs((p.x - ep.x) * dy + (p.y - ep.y) * dx);   // 通路進門的地方會往旁邊偏幾格（一格 20，量過最多 100）：看有沒有站在門線上，不看離門中間多遠
  ok('往門外一直走：走過走道就到隔壁、站在對面的門口；隊友還在原本那間', p.room === to && q.room === r0.id && !p.go && along < 30 && side <= 120, `${p.room}/${q.room} 離門線 ${Math.round(along)}、往旁邊 ${Math.round(side)}`);
  // 門旁邊的牆走不出去：從房間裡真的站得到的地方（離門最遠的那排、靠牆）往外頂 1 秒，不會穿牆、不會跳到別的地方；固定 30 個亂數種子，錯了印種子可以重現
  { const R0 = Math.random, wrong = [];
    for (let s = 1; s <= 30; s++) {
      let k = s; Math.random = () => { k = (k + 0x6D2B79F5) >>> 0; let t = Math.imul(k ^ (k >>> 15), k | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      const S3 = start(['blade']), { G: g } = S3, p3 = S3.W.players[0], r3 = cur(g), floor = g.vm('floorAt'), V = g.CHARS.blade.speed / 60;
      for (const d3 of g.openDoors(r3)) {
        const dp3 = g.doorPos(r3, d3), [ex, ey] = g.vm('DIRS')[d3], side = q => Math.abs((q.x - dp3.x) * ey) + Math.abs((q.y - dp3.y) * ex), out = q => q.x * ex + q.y * ey, L = g.vm('roomSpots')(r3).map(q => (Array.isArray(q) ? { x: q[0], y: q[1] } : q)), most = Math.max(...L.map(side)), at = L.filter(q => side(q) > most - 60).sort((m, n) => out(n) - out(m))[0];
        Object.assign(p3, { x: at.x, y: at.y, kx: 0, ky: 0, act: null });
        for (let i = 0; i < 60; i++) { const x = p3.x, y = p3.y; g.stepPlayer(p3, { mx: ex, my: ey, aim: 0, ax: 0, ay: 0 }, 1 / 60); const go = Math.hypot(p3.x - x, p3.y - y); if (go > V * 3 || !floor(p3.x, p3.y)) { wrong.push(`種子 ${s} 房型 ${r3.shape} 門 ${d3} 第 ${i} 步走了 ${Math.round(go)}`); break; } }
      }
    }
    Math.random = R0; ok('門旁邊是牆：往牆上頂不會穿出去、不會跳走', !wrong.length, wrong.slice(0, 3).join('；')); }
  // 剛進來一秒內站在門口不算（新開一局：上面 1P 可能走進戰鬥房開打了，別的戰鬥房會進不去）
  const S2 = start(['blade', 'guard']), q2 = S2.W.players[1], calmRoom = goto(S2.G, 'chest');
  const d2 = S2.G.openDoors(calmRoom).find(x => S2.G.canEnter(S2.Run.rooms[calmRoom.doors[x]])), dp2 = S2.G.doorPos(calmRoom, d2);
  const e2 = S2.G.vm('doorEnd')(calmRoom, d2), at2 = { k: 'door', d: d2, x: e2.x, y: e2.y };
  S2.G.applyAct(q2, at2);
  const early = q2.room === calmRoom.id;
  step(S2.G, 1.05); S2.G.applyAct(q2, at2);
  ok('剛進來一秒內不理會走門，一秒後才算', early && q2.room !== calmRoom.id);
}

// 3. 戰鬥房：門關著；打完全隊拿金幣（不在房間裡的也有）、房間裡倒地的站起來、門打開
{
  const { G, W, Run } = start(['blade', 'alch']), r = goto(G, 'fight'), p = W.players[0];
  step(G, 1.5);
  ok('戰鬥房進去有蟲、不平靜', W.enemies.length > 0 && !G.roomCalm(r) && W.room === r.id);
  const d = G.openDoors(r)[0], dp = G.doorPos(r, d); p.x = dp.x; p.y = dp.y;
  G.applyAct(p, { k: 'door', d });
  ok('打仗中走不出門', !p.go);
  ok('打仗中不能排牌', !G.runOp(1, { k: 'swap', u: Run.decks[1][0].u, v: Run.decks[1][1].u }));
  W.players[1].down = true; W.players[1].hp = 0;
  clear(G);
  ok('清完：門開、每人拿金幣', r.cleared && Run.gold[1] === G.CFG.RUN.gold.fight && Run.gold[2] === G.CFG.RUN.gold.fight);
  ok('清完：倒地的人站起來', !W.players[1].down && W.players[1].hp > 0);
  // 只有整局第一間給一次招式三選一（第 16a2 段），其他的牌從升級來（第 20 段）
  ok('第一間戰鬥房打完：還沒升級，每人剛好一次招式三選一', Run.lv === 0 && [1, 2].every(k => Run.offers[k].filter(o => o.k === 'card').length === 1), `Lv ${Run.lv} 經驗 ${Run.xp.toFixed(1)}`);
}

// 4. 寶箱：每人自己開、各拿各的三選一；選了進備用區；開過不能再開
{
  const { G, W, Run } = start(['blade', 'alch']);
  goto(G, 'chest');
  const cr = Run.rooms.find(r => r.kind === 'chest' && r.seen), done0 = G.vm('roomDone')(cr, 1);
  ok('寶箱：1P 打開拿到三選一', G.runOp(1, { k: 'open' }) && Run.offers[1].length === 1 && Run.offers[1][0].list.length === G.CFG.RUN.offer);
  ok('寶箱：開過不能再開', !G.runOp(1, { k: 'open' }));
  ok('地圖壓黑：寶箱開過的人那間算去過了，沒開的人不算', !done0 && G.vm('roomDone')(cr, 1) && !G.vm('roomDone')(cr, 2));
  ok('寶箱：2P 還能開，拿到的是祕術師的招式', G.runOp(2, { k: 'open' }) && Run.offers[2][0].list.every(c => G.CHARS.alch.pool.includes(c.id)));
  const c = Run.offers[1][0].list[1];
  ok('選第二張：進備用區、獎勵消失', G.runOp(1, { k: 'pick', n: 0, c: 1 }) && Run.rows[1].bag.some(x => x.u === c.u) && !Run.offers[1].length);
  ok('不拿：獎勵消失、備用區不變', G.runOp(2, { k: 'pick', n: 0, c: -1 }) && !Run.offers[2].length && !Run.rows[2].bag.length);
}

// 5. 休息：回血或強化三選一（每人一次）
{
  const { G, W, Run } = start(['blade', 'guard']);
  goto(G, 'rest');
  W.players[0].hp = 20;
  ok('休息：回血 ' + Math.round(G.CFG.RUN.restHeal * 100) + '%', G.runOp(1, { k: 'rest', v: 'heal' }) && Math.abs(W.players[0].hp - 20 - W.players[0].maxhp * G.CFG.RUN.restHeal) < 1e-6);
  ok('休息：每人一次', !G.runOp(1, { k: 'rest', v: 'heal' }));
  ok('休息：強化三選一', !G.runOp(2, { k: 'rest', v: 'x' }) && G.runOp(2, { k: 'rest', v: 'boost' }) && Run.offers[2][0].k === 'boost' && !G.runOp(2, { k: 'rest', v: 'heal' }));
}

// 6. 商店：招式每人自己的、用自己的金幣；紅水瓶和遺物全隊一個貨架
{
  const { G, W, Run } = start(['blade', 'alch']), r = goto(G, 'shop'), P = G.CFG.RUN.boost.price, S = Run.shops[r.id];
  ok('商店：招式每人自己的（祕術師的是祕術師的招式）', S.cards[1].length === G.CFG.RUN.boost.shopMoves && S.cards[2].every(it => G.CHARS.alch.pool.includes(it.c.id)));
  {
    Run.gold[1] = Run.gold[2] = 200;
    const rw = S.wares.findIndex(it => it.k === 'relic'), id = S.wares[rw].id, pw = S.wares.findIndex(it => it.k === 'potion'), p0 = Run.potions[1];
    ok('共用貨架：1P 買走遺物，2P 那邊也沒了', G.runOp(1, { k: 'buy', w: rw }) && Run.relics[1].includes(id) && S.wares[rw] === null && !G.runOp(2, { k: 'buy', w: rw }) && !Run.relics[2].includes(id) && Run.gold[2] === 200);
    ok('共用貨架：買紅水瓶 +1 瓶', G.runOp(2, { k: 'buy', w: pw }) && Run.potions[2] === p0 + 1 && S.wares[pw] === null);
    Run.potions[1] = G.CFG.RUN.potion.max;
    const pw2 = S.wares.findIndex(it => it && it.k === 'potion');
    ok('紅水瓶帶滿了買不了', pw2 < 0 || !G.runOp(1, { k: 'buy', w: pw2 }));
    Run.gold[1] = Run.gold[2] = 0; Run.potions[1] = G.CFG.RUN.potion.start;
  }
  ok('沒錢買不了', !G.runOp(1, { k: 'buy', n: 0 }));
  Run.gold[1] = 200;
  const u = S.cards[1][0].c.u;
  ok('買招式：扣自己的金幣、進備用區、賣掉的不能再買', G.runOp(1, { k: 'buy', n: 0 }) && Run.gold[1] === 200 - P.move && Run.rows[1].bag.some(c => c.u === u) && !G.runOp(1, { k: 'buy', n: 0 }) && Run.gold[2] === 0);
}

// 6b. 紅水瓶：開局兩瓶；按 Q 回血、少一瓶；滿血不喝；喝完沒了
{
  const { G, W, Run } = start(['blade']), p = W.players[0], Q = G.CFG.RUN.potion;
  const drink = () => G.stepPlayer(p, { mx: 0, my: 0, potion: true, aim: 0, ax: p.x, ay: p.y }, 1 / 60);
  ok('紅水瓶：開局兩瓶', Run.potions[1] === Q.start);
  drink();
  ok('紅水瓶：滿血不喝', Run.potions[1] === Q.start);
  p.hp = 10; drink();
  ok('紅水瓶：回血、少一瓶', Math.round(p.hp) === Math.round(10 + p.maxhp * Q.heal) && Run.potions[1] === Q.start - 1, `血 ${Math.round(p.hp)}`);
  Run.potions[1] = 0; p.hp = 10; drink();
  ok('紅水瓶：沒了就喝不了', p.hp === 10);
}

// 6c. 結束這局（Esc 選單）：只有房主（slot 1）按得了
{
  const { G, W } = start(['blade', 'alch']);
  G.applyAct(W.players[1], { k: 'quit' });
  ok('結束這局：隊友按不了', W.mode === 'fight');
  G.applyAct(W.players[0], { k: 'quit' });
  ok('結束這局：房主按了就結算（輸）', W.mode === 'end' && W.result && !W.result.win);
}

// 7. 多人之間不能送牌
{
  const { G, Run } = start(['blade', 'blade']);
  ok('沒有送牌這個操作', !G.RUN_OPS.give && !G.runOp(1, { k: 'give', u: Run.decks[1][0].u, to: 2 }));
}

// 8. 密室：對著裂牆揮刀打開（要站得夠近）；裡面每人選遺物
{
  const { G, W, Run } = start(['blade', 'guard']), r = Run.rooms.find(x => x.hidden), p = W.players[0];
  for (const q of W.players) G.enterRoom(q, r.id, null);
  clear(G);
  ok('密室的門打開前走不了', !G.openDoors(r).includes(r.hidden));
  const back = G.doorPos(r, { n: 's', s: 'n', e: 'w', w: 'e' }[r.hidden]);   // 房間另一頭（小房型的中間離裂縫很近，本來就打得開）
  Object.assign(p, G.vm('clampTo')(r, back.x, back.y, 60)); G.applyAct(p, { k: 'crack' });
  const dp = G.crackPos(r);
  const far = !r.revealed;
  Object.assign(p, G.vm('clampTo')(r, dp.x, dp.y, 60)); G.applyAct(p, { k: 'crack' });
  // 守墓騎士的衝撞：從房間裡撞向裂牆也打得開；別的角色的右鍵不會
  { const X = start(['guard', 'blade']), q = X.Run.rooms.find(x => x.hidden), g = X.W.players[0], b = X.W.players[1], dq = X.G.crackPos(q); for (const z of X.W.players) X.G.enterRoom(z, q.id, null); clear(X.G); q.step = 99;
    const rush = z => { Object.assign(z, X.G.vm('clampTo')(q, dq.x, dq.y, 60)); z.act = null; z.cd = 0; z.recast = null; const a = Math.atan2(dq.y - z.y, dq.x - z.x); for (let i = 0; i < 60; i++) X.G.stepPlayer(z, { mx: 0, my: 0, rmb: i === 0, rmbP: i === 0, aim: a, ax: dq.x, ay: dq.y }, 1 / 60); return !!q.revealed; };
    const no = rush(b), yes = rush(g); ok('守墓騎士衝撞也撞得開裂牆（竊影者的突進不會）', !no && yes, JSON.stringify([no, yes])); }
  // 打架中也開得了：箭飛到裂縫、瓶子落在裂縫邊、怪被推去撞、騎士衝撞；開了照一般的門擋柵欄，打完才走得過去
  { const lab = (chs, kind = 'fight') => { for (let n = 0; n < 60; n++) { const X = start(chs), q = X.Run.rooms.find(x => x.hidden); if (!q || q.kind !== kind || q.shape === 'cave' || q.shape === 'ell') continue;   // 洞穴的牆凹凸不平、轉角房站不到旁邊，距離量不準
        const D = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[q.hidden], c = X.G.crackPos(q), far = (z, d, side = 0) => Object.assign(z, X.G.vm('clampTo')(q, c.x - D[0] * d + D[1] * side, c.y - D[1] * d + D[0] * side, 16), { act: null, cd: 0, lcd: 0, recast: null, later: [] });
        X.G.vm('terrain')().pil[q.id] = [];   // 柱子拿掉，只看裂縫
        for (const z of X.W.players) X.G.enterRoom(z, q.id, null); hold(X.G);
        const A = X.G.vm('applyAct'); X.W.report = (z, m) => A(z, JSON.parse(JSON.stringify(m)));   // 隊友送的：過一次 JSON
        return Object.assign(X, { q, c, D, far, a: Math.atan2(D[1], D[0]), fight: () => !X.G.roomCalm(q) }); } };
    const use = (X, z, cards, o = {}) => { X.Run.rows[z.slot].left = cards.map(id => X.G.vm('makeCard')(id)); X.G.vm('syncDeck')(z.slot); z.pile = []; for (let i = 0; i < (o.n || 60); i++) { X.G.stepPlayer(z, { mx: 0, my: 0, lmb: i === 0 && !o.rmb, lmbP: i === 0 && !o.rmb, rmb: i === 0 && !!o.rmb, aim: o.a != null ? o.a : X.a, ax: o.ax != null ? o.ax : X.c.x, ay: o.ay != null ? o.ay : X.c.y }, 1 / 60); X.G.vm('updateLobs')(1 / 60); } return !!X.q.revealed; };
    { const X = lab(['blade', 'gunner']), z = X.far(X.W.players[1], 240, 100), off = use(X, z, ['shot']); X.far(z, 240, 40); const on = use(X, z, ['shot']); ok('裂牆：打架中隊友的箭飛到裂縫就開（離 240），偏 100 的不開', X.W.room === X.q.id && !off && on, JSON.stringify([X.fight(), off, on]));
      const p = X.W.players[0]; X.far(p, 40); const B = X.G.vm('walkBoxes')(p).length; X.q.step = 99; const B2 = X.G.vm('walkBoxes')(p).length; ok('裂牆：打架中開的，柵欄擋著，打完才多一條路', B === 1 && B2 > 1 && X.G.openDoors(X.q).includes(X.q.hidden), JSON.stringify([B, B2])); }
    { const X = lab(['gunner']), z = X.far(X.W.players[0], 200), A = X.a + 0.0001; X.G.vm('terrain')().pil[X.q.id] = [[X.c.x - X.D[0] * 100, X.c.y - X.D[1] * 100, 26, 0]]; const blk = use(X, z, ['shot'], { a: A }); X.far(z, 380); X.G.vm('terrain')().pil[X.q.id] = []; const short = use(X, z, ['shot']); ok('裂牆：箭被柱子擋住、飛不到的不開', !blk && !short, JSON.stringify([blk, short])); }
    { const X = lab(['alch']), z = X.far(X.W.players[0], 240), no = use(X, z, ['vial'], { ax: X.c.x - X.D[0] * 130, ay: X.c.y - X.D[1] * 130 }); X.far(z, 240); const yes = use(X, z, ['vial']); ok('裂牆：瓶子落在裂縫邊就開，落在半路不開', !no && yes, JSON.stringify([no, yes])); }
    { const X = lab(['digger']), fly = (side, dig) => { const e = X.far(spawnAt(X.G, 'mite', X.c.x, X.c.y), 90, side); e.hp = e.maxhp = 900; if (dig) { const z = X.far(X.W.players[0], 130, side); z.aim = X.a; z.aimX = X.c.x; z.aimY = X.c.y; X.G.vm('grabFoe')(z, X.G.vm('rmbDef')(z), e, 'rmb'); X.G.worldUpdate(1 / 60); X.G.vm('fling')(z); } else X.G.vm('launchFoe')(e, X.a, { dmg: 1, by: 1 }); for (let i = 0; i < 30; i++) X.G.worldUpdate(1 / 60); X.W.enemies = []; return !!X.q.revealed; }, off = fly(130), on = fly(30); X.q.revealed = 0; const dig = fly(20, 1); ok('裂牆：怪被推去撞在裂縫上就開，撞在旁邊的牆不開；掘墓人鏟起來丟的也會開', !off && on && dig, JSON.stringify([off, on, dig])); }
    { const X = lab(['guard']), z = X.far(X.W.players[0], 60), hit = use(X, z, ['bash']); X.far(z, 90); const ram = use(X, z, ['bash'], { rmb: 1 }); ok('裂牆：打架中近身揮刀不開，騎士衝撞會開', !hit && ram, JSON.stringify([hit, ram])); } }
  ok('站太遠打不開、站在裂牆旁邊打得開', far && r.revealed && G.openDoors(r).includes(r.hidden), JSON.stringify({ far, rev: r.revealed, shape: r.shape, mid: G.vm('roomMid')(r), dp, p: { x: Math.round(p.x), y: Math.round(p.y) } }));
  goto(G, 'secret');
  for (const x of Run.rooms) if (x.kind === 'secret') x.prize = 'relic';   // 密室獎勵是抽的（四種都測在 cards.js 4d），這裡固定遺物
  // 裂牆那間如果是戰鬥房，打完的選牌會排在前面：找遺物那一個
  const rel = slot => Run.offers[slot].findIndex(o => o.k === 'relic');
  ok('密室：每人自己選遺物', G.runOp(1, { k: 'open' }) && G.runOp(2, { k: 'open' }) && rel(1) >= 0 && rel(2) >= 0);
  const n = rel(1), id = Run.offers[1][n].list[0];
  ok('拿遺物', G.runOp(1, { k: 'pick', n, c: 0 }) && Run.relics[1].includes(id));
}

// 9. 王房：蟲母打倒 → 中間開洞、拿遺物 → 跳進洞往第 2 層 → 鑽地巨蟲打倒就贏
{
  const { G, W, Run } = start(['blade', 'alch']);
  const r = goto(G, 'boss'); step(G, 1.5);
  ok('第 1 層的王：蟲母', W.boss && W.boss.kind === 'mother');
  W.boss.hp = 0; step(G, 0.2); clear(G);
  const rl = Run.offers[1].find(o => o.k === 'relic');
  ok('打倒蟲母：房間清完、中間開洞、每人遺物三選一＋強化三選一', r.cleared && r.stairs && !W.result && rl && rl.list.length === G.CFG.RUN.bossRelicOffer && Run.offers[1].some(o => o.k === 'boost'), JSON.stringify(Run.offers[1]));
  const p = W.players[0]; Object.assign(p, G.vm('roomMid')(r));
  G.runOp(1, { k: 'pick', n: Run.offers[1].findIndex(o => o.k === 'relic'), c: 0 });   // 跳洞的人要先選完（第 19 段）；2P 沒選的跟著到下一層
  const bc = Run.offers[1].find(o => o.k === 'boost').list[0];
  ok('王的強化：選一張進備用區', G.runOp(1, { k: 'pick', n: Run.offers[1].findIndex(o => o.k === 'boost'), c: 0 }) && Run.rows[1].bag.some(c => c.u === bc.u) && !Run.offers[1].length);
  G.applyAct(p, { k: 'down' }); step(G, G.CFG.RUN.doorWait + 0.2);
  ok('跳進洞：全隊到第 2 層、新的地圖、牌和遺物留著、隊友沒選的獎勵還在', Run.floor === 1 && W.players.every(q => q.room === 0) && cur(G).kind === 'start' && Run.rows[1].bag.some(c => c.u === bc.u) && Run.relics[1].length === 1 && Run.offers[2].length > 0);
  goto(G, 'boss'); step(G, 1.5);
  ok('第 2 層的王：鑽地巨蟲', W.boss && W.boss.kind === 'worm');
  W.boss.hp = 0; for (const q of W.players) q.hp = 10; step(G, 0.1);
  ok('打倒巨蟲：這局還沒結束、中間開洞、照樣拿王的遺物', !W.result && cur(G).stairs && Run.offers[1].some(o => o.k === 'relic'));
  while (Run.offers[1].length) G.runOp(1, { k: 'pick', n: 0, c: 0 });
  Object.assign(p, G.vm('roomMid')(cur(G))); G.applyAct(p, { k: 'down' }); step(G, G.CFG.RUN.doorWait + 0.2);
  ok('第 3 層：回血、只有 3 間戰鬥房', Run.floor === 2 && p.hp > 10 + p.maxhp * 0.25 && Run.rooms.filter(r => r.kind === 'fight').length === 3, `${Run.floor} ${p.hp}`);
  goto(G, 'boss'); step(G, 1.5);
  ok('第 3 層的王', W.boss && W.boss.kind === 'king');
  W.boss.hp = 0; step(G, 0.1);
  ok('打倒最後的王就贏', W.result && W.result.win);
}

// 10. 鑽地巨蟲鑽到地下時打不到
{
  const { G, W, Run } = start();
  Run.floor = 1; Run.boss = 'worm'; goto(G, 'boss'); step(G, 1.5);
  const b = W.boss;
  b.m = Object.assign({ id: 'burrow' }, G.BOSSES.worm.moves.burrow.start(b, W.players[0]));
  { const x0 = b.x, on = []; W.players[0].inv = 99; let n = 0; while (G.allEnemies().includes(b) && n < 99) { step(G, 1 / 60); n++; on.push(b.x === x0); }
    ok('鑽下去 0.36 秒內還看得到：打得到、還沒移動；沉完就不算敵人', b.under && Math.abs(n / 60 - 0.36) < 0.03 && on.slice(0, -1).every(Boolean), `${(n / 60).toFixed(2)} 秒`); }
  W.players[0].inv = 99; step(G, 1.5);
  ok('鑽出來後又能打', !b.under && G.allEnemies().includes(b));
  W.boss.m = null; W.boss.cd = 99;
  for (const id of Object.keys(G.BOSSES.worm.moves)) { b.phase = 2; b.m = Object.assign({ id }, G.BOSSES.worm.moves[id].start(b, W.players[0])); step(G, 4); }
  ok('鑽地巨蟲每招都跑得完', !b.m || b.m.t < 4);
}

// 11. 爆屍：靠近會炸、炸完自己死；墓穴蜘蛛：跳到玩家身邊
{
  const { G, W } = start();
  goto(G, 'fight');
  hold(G);
  const p = Object.assign(W.players[0], here(G, 600, 500));
  const bm = spawnAt(G, 'bomber', 700, 500); bm.spawnT = 0;
  const hp0 = p.hp, ev = []; p.inv = 0; W.onFx = e => ev.push(e);
  step(G, 1.6);
  ok('爆屍炸到玩家、自己死掉', bm.dead && p.hp < hp0, `玩家 ${hp0}→${Math.round(p.hp)}`);
  const by = k => ev.filter(e => e.k === k).map(e => e.by).join();
  ok('誰打的：爆屍炸完自己死了，還是寫得出名字', by('hurt') === 'bomber' && by('eboom') === 'bomber' && G.vm('foeName')('bomber') === G.ENEMIES.bomber.name, by('hurt') + '｜' + by('eboom'));
  { const q = { hp: p.hp, down: p.down }; ev.length = 0; p.inv = 0; p.dInv = 0;   // 吐毒的死了，飛出去的毒還是牠的；打倒你的記在結算
    const sp = spawnAt(G, 'spitter', 900, 500); sp.spawnT = 0; W.eb = []; G.vm('enemyShoot')(sp, 0, 0, 9999); Object.assign(W.eb[0], { x: p.x, y: p.y }); sp.dead = true; W.enemies = W.enemies.filter(e => e !== sp); step(G, 0.05);
    ok('誰打的：子彈的主人死了也記得，結算寫打倒你的', by('hurt') === 'spitter' && W.stats[1].downBy === 'spitter', `${by('hurt')}｜${W.stats[1].downBy}`);
    Object.assign(p, q, { inv: 0, act: null }); W.eb = []; W.mode = 'fight'; }
  { ev.length = 0; const sh = spawnAt(G, 'shield', 700, 500); Object.assign(sh, { spawnT: 0, a: Math.PI });   // 盾兵：擋住、打開都帶是哪隻；屍巫打斷是另一個事件
    G.vm('hitEnemy')(sh, 5, 1, { from: p }); G.vm('hitEnemy')(sh, 5, 1, { from: p, breakShield: 1 });
    ok('盾兵：擋住和打開都說得出是哪隻、誰打的', ev.filter(e => e.k === 'block').every(e => e.e === sh.id && e.s === 1) && ev.some(e => e.k === 'guardbreak' && e.e === sh.id), ev.map(e => e.k).join()); sh.dead = true; W.enemies = W.enemies.filter(e => e !== sh); W.onFx = null; }
  const lp = spawnAt(G, 'leaper', 900, 500); lp.spawnT = 0; lp.cd = 0;
  const d0 = G.dist(lp, p);
  step(G, 1.2);
  ok('墓穴蜘蛛跳過來', G.dist(lp, p) < d0 - 150, `距離 ${Math.round(d0)}→${Math.round(G.dist(lp, p))}`);
  // 骷髏盾兵：走路時慢慢轉向玩家；攻擊時（蓄力、揮、收招）轉得比較慢，atkTurn 0 就完全不轉
  const turnIn = st => { const sh = spawnAt(G, 'shield', 1000, 500); sh.spawnT = 0; sh.a = Math.PI; sh.st = st; sh.t = 0; sh.cd = 9; Object.assign(p, here(G, 1000, 380)); p.inv = 9; const a0 = sh.a; step(G, 0.25); const d = Math.abs(sh.a - a0); sh.dead = true; return d; };
  const walkTurn = turnIn('move'), windTurn = turnIn('wind'), recTurn = turnIn('rec');
  const atk0 = G.ENEMIES.shield.atkTurn; G.ENEMIES.shield.atkTurn = 0;
  const windStill = turnIn('wind'); G.ENEMIES.shield.atkTurn = atk0;
  ok('骷髏盾兵攻擊中會轉、但比走路慢（atkTurn 0 就不轉）', windTurn > 0.1 && recTurn > 0.1 && windTurn < walkTurn * 0.75 && windStill === 0, `走路轉 ${walkTurn.toFixed(2)}、蓄力轉 ${windTurn.toFixed(2)}、收招轉 ${recTurn.toFixed(2)}、atkTurn 0 蓄力轉 ${windStill.toFixed(2)}`);
}

// 12. 「幫隊友多打」只算玩家打的：爆屍炸到別人上過易傷的蟲不算（單人結算曾出現幫隊友多打 25）
{
  const { G, W } = start(['blade', 'guard']);
  goto(G, 'fight'); hold(G);
  const hit = slot => { const e = G.vm('spawnEnemy')('mite', 900, 500); Object.assign(e, { spawnT: 0, hp: 500, maxhp: 500, vuln: 3, vulnBy: 1 }); G.vm('hitEnemy')(e, 10, slot, {}); };
  {
    const S1 = W.stats[1], mk = (x, o) => Object.assign(G.vm('spawnEnemy')('mite', x, 520), { spawnT: 0, hp: 500, maxhp: 500 }, o), was = W.enemies.splice(0), L = G.vm('lentPay'), P1 = W.players[0], P2 = W.players[1];
    const zap = slot => { W.enemies.length = 0; const e = mk(900, { shock: 5, shockBy: 1 }); mk(940, { shock: 5, shockBy: 1 }); const a = S1.assist; G.vm('hitEnemy')(e, 20, slot, {}); return S1.assist - a; }, z2 = zap(2), z1 = zap(1);
    G.vm('giveTo')(P2, P1, 'chain'); G.vm('giveTo')(P2, P1, 'chain'); const e = mk(900, {}), a = S1.assist; L(P2, 3, [e]); const c2 = S1.assist - a; L(P2, 3, [e]); const c3 = S1.assist - a - c2;
    ok('幫隊友多打：我上的電被隊友打、傳出去的傷害算我的（自己打不算）', z2 > 0 && z1 === 0, [z2, z1].join()); ok('幫隊友多打：我給的連擊，隊友用掉時算我的（給 2 用 3 只算 2 層、只算一次）', c2 === 2 * G.CFG.CARD.chainDmg && c3 === 0, [c2, c3].join());
    W.enemies.length = 0; W.enemies.push(...was);
    const room = { packs: ['chase', 'fire'] }, say = G.vm('roomList')(room), n = [...say.matchAll(/×(\d+)/g)].reduce((s, m) => s + +m[1], 0); ok('進房寫的怪數跟實際出來的一樣（兩人）', n === G.vm('roomQueue')(room).length && n > 9, say);
  }
  const a0 = W.stats[1].assist; hit(0);
  const a1 = W.stats[1].assist; hit(2);
  ok('幫隊友多打：爆屍（不是玩家）炸的不算、隊友打的算', a1 === a0 && W.stats[1].assist > a1, `${a0} → ${a1} → ${Math.round(W.stats[1].assist)}`);
}

// 13. 換層回血（有／沒有各一次）；倒地的也站起來
{
  const run = heal => { const { G, W } = start(['blade', 'guard']); G.CFG.RUN.floorHeal = heal; W.players[0].hp = 10; Object.assign(W.players[1], { hp: 0, down: true }); G.vm('startFloor')(1); return W.players; };
  const [a, b] = run(0.5), [c, d] = run(0);
  ok('換層回血：回最大血量的一半、倒地的站起來', a.hp === 10 + a.maxhp * 0.5 && !b.down && b.hp === b.maxhp * 0.5, `${a.hp}／${b.hp}`);
  ok('換層回血：設成 0 就不回', c.hp === 10 && d.hp === 0, `${c.hp}／${d.hp}`);
}

// 14. 基本牌（斬、毒瓶、盾擊）三選一會出（連放用），商店不賣
{
  let seen = 0, got = 0;
  for (let i = 0; i < 30; i++) {
    const { G, Run } = start(['blade', 'alch', 'guard']);
    for (const s of [1, 2, 3]) { G.vm('addCardOffer')(s); const r = goto(G, 'shop');
      const ids = Run.shops[r.id].cards[s].map(it => it.c.id); if (Run.offers[s].some(o => o.list.some(c => c.id === G.CHARS[Run.chars[s]].basic))) got++;
      if (ids.includes(G.CHARS[Run.chars[s]].basic)) seen++; }
  }
  ok('基本牌三選一會出、商店不賣', seen === 0 && got > 0, `商店 ${seen} 次、三選一 ${got} 次`);
}

// 16. 牌組照自己排的順序翻、翻完接回第一張；排順序（有／沒有）；改了順序從第一張重新開始；亂送的順序不收（三張的兩端怎麼排都接不上）
{
  const { G, W, Run } = start(['blade']), p = W.players[0], draw = n => Array.from({ length: n }, () => G.vm('drawCard')(p).card.id).join(',');
  goto(G, 'rest');
  Run.decks[1] = ['slash', 'dagger', 'toss'].map(id => G.makeCard(id)); p.pile = [];
  ok('照順序翻、翻完接回第一張', draw(4) === 'slash,dagger,toss,slash', draw(0));
  // 停手不會回到第一張；換房間、清完房間、倒地才會（打到一半的串、雙色的「前一串」一起清掉）
  { const { G, W, Run } = start(['blade']), p = W.players[0], still = n => { for (let i = 0; i < n * 60; i++) G.stepPlayer(p, { mx: 0, my: 0, aim: 0, ax: p.x, ay: p.y }, 1 / 60); };
    const half = () => { Run.decks[1] = ['zap', 'upper', 'whirl'].map(id => G.makeCard(id)); p.pile = []; still(0.02); const c = G.vm('drawCard')(p); G.vm('finCard')(p, c.card.u, c.lap); p.finP = { c: 'R' }; }, next = () => [G.vm('peekCards')(p, 1)[0].card.id, p.strk ? 1 : 0, p.finP ? 1 : 0].join();
    goto(G, 'fight'); const fr = G.roomOf(p), busy = !G.roomCalm(fr); half(); still(6); const stop = next();
    for (let i = 0; i < 6000 && !G.roomCalm(fr); i++) { W.enemies = []; G.worldUpdate(1 / 60); } still(0.02); const clear = [G.roomCalm(fr), next()].join();
    half(); still(6); const calm = next(); goto(G, 'rest'); still(0.02); const move = next();
    half(); p.down = true; still(0.02); p.down = false; const down = next();
    ok('打架中停手 6 秒：接下一張、串和前一串都還在', busy && stop === 'upper,1,1', stop); ok('清完房間、換房間、倒地才回到第一張；清完之後停手也不會', clear === 'true,zap,0,0' && calm === 'upper,1,1' && move === 'zap,0,0' && down === 'zap,0,0', [clear, calm, move, down].join(' / ')); }
  // 左鍵冷卻：按住左鍵，量兩招之間隔多久（秒）。換色多停 gap、一輪打完停 FINISH.lap；大招自己的冷卻同色先欠著、停的時候一起等
  const gaps = ids => { Run.decks[1] = ids.map(id => G.makeCard(id)); p.pile = []; p.act = null; p.lcd = 0; p.owe = 0; const t = [];
    for (let i = 0; i < 180; i++) { const n0 = p.cstat.combos; G.stepPlayer(p, { mx: 0, my: 0, lmb: true, lmbP: i === 0, aim: 0, ax: p.x + 100, ay: p.y }, 1 / 60); if (p.cstat.combos > n0) t.push(i / 60); }
    return t.slice(1).map((x, i) => +(x - t[i]).toFixed(2)); };
  const near = (a, b) => Math.abs(a - b) < 0.05, CD = G.CARDS, B = G.CFG.BOOST;
  const L = G.CFG.FINISH.lap, g1 = gaps(['slash', 'slash']), g2 = gaps(['chasecut', 'heavy', 'slash']);
  ok('基本牌不停、一輪打完停一下', near(g1[0], CD.slash.cancel) && near(g1[1], CD.slash.cancel + L), g1.slice(0, 2).join(' / '));
  ok('換色多停；大招（重斬）的冷卻欠到一輪打完才等', near(g2[0], CD.chasecut.cancel + (CD.chasecut.cd || 0) + B.gap) && near(g2[1], CD.heavy.cancel) && near(g2[2], CD.slash.cancel + L + CD.heavy.cd), g2.slice(0, 3).join(' / '));
}

// 15. 地圖傳送：走過的房間 → 只有自己、馬上過去；沒進去過的、現在這間、打仗中都不行
{
  const { G, W } = start(['blade', 'guard']), [p, q] = W.players;
  const shop = goto(G, 'shop'), rest = goto(G, 'rest'), unseen = G.Run.rooms.find(r => !r.seen && r.kind !== 'boss');
  ok('傳送：沒進去過的房間不行', !G.runOp(2, { k: 'warp', to: unseen.id }));
  ok('傳送：現在這間不行', !G.runOp(2, { k: 'warp', to: rest.id }));
  ok('傳送：走過的房間 → 按下去馬上到（不用等）', G.runOp(2, { k: 'warp', to: shop.id }) && q.room === shop.id && !q.go);
  ok('傳送：只有自己在那間、站在中間', q.room === shop.id && p.room === rest.id && Math.abs(q.x - G.vm('roomMid')(shop).x) < 100, `${q.room}/${p.room}`);
  const f = goto(G, 'fight'); step(G, 0.2);
  ok('傳送：打仗中不行', !G.roomCalm(f) && !G.runOp(1, { k: 'warp', to: shop.id }));
}

// 16a. 精英房離起點至少 eliteMin 間（照走道算）；每層房間數、種類照表
{
  const { G } = start(['blade']), F = G.CFG.FLOOR, n = {}, bad = [];
  for (let i = 0; i < 300; i++) for (const fl of [0, 1, 2]) { const R = G.vm('makeFloor')(fl), rooms = Object.assign({}, F.rooms, G.CFG.FLOORS[fl].rooms), e = R.filter(r => r.kind === 'elite'), d = e[0].depth - fl * F.depthPer; if (e.length !== 1 || d < F.eliteMin[fl] || R.length < 11 || Object.entries(rooms).some(([k, c]) => R.filter(r => r.kind === k).length !== c) || R.filter(r => r.kind === 'boss').length !== 1) bad.push([fl, d]); n[fl + ':' + d] = (n[fl + ':' + d] || 0) + 1; }
  ok('精英房：第 1 層離起點至少 5 間、每種房間的數量照表', !bad.length, JSON.stringify(n));
}

// 16a0. 打精英前走得到休息或商店（不穿過精英房、王房、密室）；離起點 3 間以上的戰鬥房至少兩組怪，1 間的照舊
{
  const { G } = start(['blade']), F = G.CFG.FLOOR, K = G.CFG.WAVES, bad = [0, 0, 0], one = {}, n = {};
  for (let i = 0; i < 700; i++) for (const fl of [0, 1, 2]) {
    const R = G.vm('makeFloor')(fl), seen = new Set([0]), q = [0]; let got = 0; while (q.length) { const r = R[q.shift()]; if (r.kind === 'rest' || r.kind === 'shop') got = 1; for (const d in r.doors) { const x = R[r.doors[d]]; if (!seen.has(x.id) && !['elite', 'boss', 'secret'].includes(x.kind)) { seen.add(x.id); q.push(x.id); } } } if (!got) bad[fl]++;
    for (const r of R.filter(r => r.kind === 'fight')) { const d = Math.min(r.depth - fl * F.depthPer, 4); n[d] = (n[d] || 0) + 1; if (r.packs.length < 2) one[d] = (one[d] || 0) + 1; }
  }
  ok('地圖：每層 700 張，打精英前都走得到休息或商店', !bad.some(Boolean), bad.join()); ok('戰鬥房：離起點 3 間以上至少兩組怪', K.twoAt === 3 && n[3] > 200 && n[4] > 200 && !one[3] && !one[4], `只有一組的 ${JSON.stringify(one)}，總共 ${JSON.stringify(n)}`);
}

// 16a1. 王房的門不開在北邊（王站那裡、佈置最滿）、是最遠的死路：固定種子每層抽 800 張，多賭桌祭壇的也算
{
  const { G } = start(['blade']), R0 = Math.random, bad = []; let far = 0, more = 0; Object.assign(G.vm('metaOf')(1), { open: ['table', 'altar'] });
  for (let s = 1; s <= 800; s++) for (const fl of [0, 1, 2]) { let k = s * 97 + fl; Math.random = () => { k = (k + 0x6D2B79F5) >>> 0; let t = Math.imul(k ^ (k >>> 15), k | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const R = G.vm('makeFloor')(fl), b = R.find(r => r.kind === 'boss'); if (R.some(r => r.kind === 'altar')) more++; if (b.doors.n != null || Object.keys(b.doors).length !== 1) bad.push([s, fl, Object.keys(b.doors).join('')]); if (R.every(r => r.kind === 'secret' || r.depth <= b.depth)) far++; }
  Math.random = R0; ok('王房：2400 張地圖門都不在北邊、都只有一個門、都是最遠的那間', !bad.length && far === 2400 && more > 200, `${JSON.stringify(bad.slice(0, 4))} ${far}，有祭壇的 ${more}`);
}

// 16a2. 整局第一間戰鬥房打完：每人一次招式三選一；第二間、第 2 層都沒有
{
  const { G, Run } = start(['blade', 'medic']), n = () => [1, 2].map(s => Run.offers[s].filter(o => o.k === 'card').length).join(), rw = G.vm('ROOM_STEPS').reward, F = Run.rooms.filter(r => r.kind === 'fight');
  rw.start(F[1]); const a = n(); F[1].cleared = 1; rw.start(F[0]); const b = n(); F[1].cleared = 0; Run.floor = 1; rw.start(F[0]); const c = n();
  ok('獎勵：整局第一間戰鬥房多一次招式三選一，之後沒有', a === '1,1' && b === '1,1' && c === '1,1', [a, b, c].join(' | '));
}

// 16b. 怪血、王血照人數查表（1～4 人），怪血再照房間深度加
{
  const L = [1, 2, 3, 4].map(n => {
    const { G, W, Run } = start(['blade', 'guard', 'alch', 'great'].slice(0, n)), C = G.CFG, r = Run.rooms.filter(x => x.kind === 'fight').sort((a, b) => b.depth - a.depth)[0];
    G.enterRoom(W.players[0], r.id, null); step(G, 0.1); const m = G.vm('spawnEnemy')('mite', 0, 0), boss = k => { G.vm('spawnBoss')(k); return W.boss.maxhp; };
    return { mob: m.maxhp === Math.round(G.ENEMIES.mite.hp * C.WAVES.hp * C.HP_MOB[n - 1] * (1 + C.WAVES.hpPerDepth * r.depth)), deep: r.depth > 0, mother: boss('mother') === Math.round(G.BOSSES.mother.hp[n - 1] * C.WAVES.hp), worm: boss('worm') === Math.round(G.BOSSES.worm.hp[n - 1] * C.WAVES.hp), elite: G.vm('spawnEnemy')('horn', 0, 0).maxhp === Math.round(G.ENEMIES.horn.hp * C.WAVES.hp * C.HP_N[n - 1] * (1 + C.WAVES.hpPerDepth * G.vm('fightRoom')().depth)), up: n === 1 || C.HP_N[n - 1] > C.HP_N[n - 2] && C.HP_MOB[n - 1] > C.HP_MOB[n - 2], low: n === 1 ? C.HP_MOB[0] === 1 && C.HP_N[0] === 1 : C.HP_MOB[n - 1] < C.HP_N[n - 1] };
  });
  ok('1～4 人：小怪（HP_MOB）、精英（HP_N）的血（含深度）、兩隻王的血都照表', L.every(x => Object.values(x).every(Boolean)), JSON.stringify(L));
}

// 17. 一個人先進去打：同時只能在一間打架；精英／王房把全隊拉進來；一個人倒地就躺著；怪只打同一間的人
{
  const { G, W, Run } = start(['blade', 'guard']), [p, q] = W.players;
  const fights = Run.rooms.filter(r => r.kind === 'fight'), f1 = fights[0], f2 = fights[1], shop = Run.rooms.find(r => r.kind === 'shop');
  G.enterRoom(p, f1.id, null); G.enterRoom(q, shop.id, null);
  step(G, 1.5);
  ok('1P 一個人打戰鬥房，2P 在商店（商店平靜、可以買東西）', W.room === f1.id && G.roomCalm(shop) && G.runOp(2, { k: 'swap', u: Run.decks[2][0].u, v: Run.decks[2][1].u }));
  ok('有人在打：別的還沒打完的戰鬥房進不去', !G.canEnter(f2) && G.canEnter(f1) && G.canEnter(Run.rooms[0]));
  ok('怪的血照全隊人數算（不是房間裡的人數）', W.hpMul === G.CFG.HP_N[1] && W.mobMul === G.CFG.HP_MOB[1]);
  const e = W.enemies[0]; e.spawnT = 0; Object.assign(q, { x: e.x, y: e.y }); const hp0 = q.hp;
  step(G, 1);
  ok('怪打不到在別間的人', q.hp === hp0);
  Object.assign(p, { down: true, hp: 0 });
  step(G, 1);
  ok('1P 一個人倒地：躺在房間裡、沒有輸（2P 還站著）', p.down && p.room === f1.id && W.mode === 'fight' && !W.result);
  // 2P 沒進來也有獎勵：另開一局，1P 一個人打完
  { const S = start(['blade', 'guard']), a = S.W.players[0], b = S.W.players[1], el = S.Run.rooms.find(r => r.kind === 'elite');
    S.G.ROOM_FLOW.elite = S.G.ROOM_FLOW.elite.filter(x => x !== 'pull');   // 不拉人，才測得到「不在房間裡」
    S.G.enterRoom(b, S.Run.rooms.find(r => r.kind === 'shop').id, null); S.G.enterRoom(a, el.id, null); step(S.G, 1.5); clear(S.G);
    ok('不在房間裡的隊友也拿到一樣的獎勵（金幣、精英的右鍵升級）、精英不給遺物', b.room !== el.id && S.Run.gold[2] === S.Run.gold[1] && S.Run.gold[2] > 0 && S.Run.offers[2].some(o => o.k === 'up') && !S.Run.offers[2].some(o => o.k === 'relic'), `${S.Run.gold[1]}/${S.Run.gold[2]}`); }
  G.enterRoom(q, f1.id, null);
  ok('2P 進來幫忙（可以進正在打的那間）', q.room === f1.id && W.room === f1.id);
  clear(G);
  ok('打完：房間裡倒地的站起來', !p.down && p.hp > 0);
  // 精英：1P 一進去，2P 被拉進來；到齊才出怪
  const el = Run.rooms.find(r => r.kind === 'elite');
  G.enterRoom(q, shop.id, null); G.enterRoom(p, el.id, null); step(G, 0.05);
  ok('1P 進精英房：2P 開始倒數被拉過去、還沒出怪', q.go && q.go.to === el.id && q.go.t > G.CFG.RUN.doorWait - 0.1 && !W.enemies.length);
  step(G, G.CFG.RUN.doorWait + 0.1);
  ok('倒數完全隊都在精英房', q.room === el.id && p.room === el.id);
  step(G, G.CFG.RUN.intro + 0.3);
  ok('到齊之後才出怪', W.enemies.length > 0);
}

// 18. 房間流程照表走：拿掉一步就少那一步（例：戰鬥房拿掉「給獎勵」→ 打完沒有金幣）
{
  const run = flow => { const { G, Run } = start(['blade']); if (flow) G.ROOM_FLOW.fight = flow; goto(G, 'fight'); step(G, 1.5); clear(G); return Run.gold[1]; };
  const full = run(null), noReward = run(['intro', 'waves', 'after', 'revive', 'open']);
  ok('流程表：有「reward」拿金幣、拿掉就沒有', full > 0 && noReward === 0, `${full} → ${noReward}`);
}

// 19. 還有獎勵沒選走不出去：
//   走到門口不走、叫選牌畫面跳出來；選了（或都不要）才能走。走門、地圖傳送、跳洞都一樣；有／沒有各一次
{
  const { G, W, Run } = start(['blade']), p = W.players[0], ev = [];
  W.onLocalFx = e => ev.push(e.k);
  const r = goto(G, 'chest'), shop = Run.rooms.find(x => x.kind === 'shop');
  shop.seen = 1;
  const d = G.openDoors(r).find(x => G.canEnter(Run.rooms[r.doors[x]])), dp = G.doorPos(r, d);
  step(G, 1.1);
  const A = G.vm('A'), clamp = G.vm('clamp');
  const [dx, dy] = G.vm('DIRS')[d], atDoor = () => { Object.assign(p, G.vm('roomMid')(r)); p.askT = 0; const nm = G.vm('roomMid')(Run.rooms[r.doors[d]]), dir = pathDir(G, p, nm.x, nm.y); for (let i = 0; i < 900 && p.room === r.id; i++) { const a = dir(); G.stepPlayer(p, { mx: Math.cos(a), my: Math.sin(a), aim: 0, ax: p.x, ay: p.y }, 1 / 60); } };   // 從房間中間照路往隔壁走
  G.runOp(1, { k: 'open' });
  atDoor();
  ok('有獎勵沒選：走過門不出去、選牌畫面跳出來', Run.offers[1].length === 1 && p.room === r.id && ev.includes('pickFirst'));
  const e = G.vm('doorEnd')(r, d); G.applyAct(p, { k: 'door', d, x: e.x, y: e.y });
  ok('有獎勵沒選：房主也不讓走門、不能傳送', p.room === r.id && !G.runOp(1, { k: 'warp', to: shop.id }));
  G.runOp(1, { k: 'pick', n: 0, c: -1 });   // 都不要
  ev.length = 0; atDoor();
  ok('選完（都不要）：走過門就出去', !Run.offers[1].length && p.room !== r.id && !ev.includes('pickFirst'));
  // 洞：王房打完有遺物要選 → 跳不下去；選了才往下一層
  const S = start(['blade']), q = S.W.players[0], b = goto(S.G, 'boss');
  b.step = S.G.ROOM_FLOW.boss.length; b.stairs = 1; b.cleared = 1; S.W.room = null;
  S.G.vm('addRelicOffer')(1);
  S.G.applyAct(q, Object.assign({ k: 'down' }, S.G.vm('roomMid')(b)));
  const blocked = !q.go;
  S.Run.offers[1] = [];
  S.G.applyAct(q, Object.assign({ k: 'down' }, S.G.vm('roomMid')(b)));
  ok('有遺物沒選跳不下洞、選了才能跳', blocked && q.go && q.go.to === 'down');
}

// 20. 經驗：全隊一條；打死房間的怪拿經驗，滿了升級、每人排一個三選一拿牌
//   有／沒有：房間的怪有經驗、王生的沒有；人多怪多，但一間給的經驗一樣（照人數攤）
{
  const xpOfRoom = team => { const { G, Run } = start(team), r = goto(G, 'fight'); r.packs = null; r.list = [['mite', 6], ['charger', 2]]; step(G, 1.5); const hit = G.vm('hitEnemy'); for (let i = 0; i < 1200 && G.W.room != null; i++) { for (const e of G.W.enemies) hit(e, 1e6, 1, { ignoreShield: 1 }); G.worldUpdate(1 / 60); } return +(Run.xp + [...Array(Run.lv).keys()].reduce((t, l) => t + G.vm('xpNeed')(l), 0)).toFixed(2); };
  const one = xpOfRoom(['blade']), three = xpOfRoom(['blade', 'alch', 'guard']);
  ok('打完一間拿經驗（屍蟲 ×6＋屍甲蟲 ×2＝12）；三人怪比較多、拿到的一樣', Math.abs(one - 12) < 0.01 && Math.abs(three - 12) < 0.6, `${one} / ${three}`);
  const { G, W, Run } = start(['blade', 'alch']), need = G.vm('xpNeed');
  goto(G, 'fight'); step(G, 1.5); hold(G);
  const kill = e => { e.hp = 1; G.vm('hitEnemy')(e, 99, 1, {}); };
  const spawn = G.vm('spawnEnemy'), e0 = spawn('mite', 300, 300);
  kill(e0);
  ok('王生的蟲（不是房間的）打死沒有經驗', Run.xp === 0);
  // 一隻屍蟲的經驗照人數攤（WAVES.count 越大越少）：經驗只差一點點
  Run.xp = need(0) - 0.05; W.pending = [{ type: 'mite' }]; G.vm('spawnQueued')(); kill(W.enemies[W.enemies.length - 1]);
  ok('經驗滿了升級：每人排一個強化三選一、經驗扣掉這級要的', Run.lv === 1 && Run.offers[1].filter(o => o.k === 'boost').length === 1 && Run.offers[2].filter(o => o.k === 'boost').length === 1 && Run.xp < need(1), `Lv ${Run.lv} 經驗 ${Run.xp.toFixed(2)}`);
  ok('下一級要的經驗比較多', need(1) > need(0));
}

// 精英：精英房只有一隻（這層的兩種抽一隻）；每隻的機制有／沒有各一次
{
  const got = [new Set(), new Set()];
  let many = 0;
  for (let i = 0; i < 20; i++) for (const fl of [0, 1]) {
    const { G, Run } = start(); if (fl) G.vm('startFloor')(1);
    const el = Run.rooms.find(r => r.kind === 'elite');
    if (el.list.length !== 1 || el.list[0][1] !== 1) many++;
    got[fl].add(el.list[0][0]);
  }
  ok('精英房只有一隻精英；第 1 層屍巫／縫屍屠夫、第 2 層孵化母蟲／巨角甲蟲／刺甲蟲都抽得到', !many && [...got[0]].sort().join() === 'butcher,lich' && [...got[1]].sort().join() === 'brood,horn,spike', [...got[0]] + ' / ' + [...got[1]]);
}
// 精英測試場：精英房、流程停住、人站好不會死；每幀房主算＋人自己動（被推、被拉）
function eliteRoom(team = ['blade']) {
  const S = start(team), { G, W } = S;
  goto(G, 'elite'); step(G, 0.1); hold(G);
  for (const p of W.players) Object.assign(p, { hp: 9999, maxhp: 9999 });
  S.run = sec => { for (let i = 0; i < sec * 60; i++) { G.worldUpdate(1 / 60); for (const p of W.players) G.stepPlayer(p, { mx: 0, my: 0, aim: 0, ax: p.x + 1, ay: p.y }, 1 / 60); } };
  S.put = (p, x, y) => Object.assign(p, here(G, x, y));
  S.kids = e => W.enemies.filter(m => m.from === e.id && !m.dead);
  return S;
}
{
  // 屍巫：唸完圈裡出骷髏；唸的時候被打夠痛就斷掉、不出骷髏；屍巫死了骷髏一起死
  const cast = cut => {
    const S = eliteRoom(), { G, W } = S, p = W.players[0]; S.put(p, 1100, 500); p.inv = 99;
    const e = spawnAt(G, 'lich', 500, 500); Object.assign(e, { spawnT: 0, st: 'move', t: 0, shot: 1, last: 'flame' });   // last：這次輪到唸咒
    for (let i = 0; i < 200 && e.st !== 'wind'; i++) S.run(1 / 60);
    let stun = 0, at = [e.x, e.y]; if (cut) { G.vm('hitEnemy')(e, e.maxhp * 0.1, 1, {}); S.run(0.05); stun = e.stun; at = [e.x, e.y]; S.run(1.8); stun = stun > 1.8 && e.x === at[0] && e.y === at[1]; }
    S.run(G.ENEMIES.lich.cast + 0.1);
    return { n: S.kids(e).length, S, e, stun };
  };
  const done = cast(false), cut = cast(true);
  ok('屍巫：唸完圈裡爬出骷髏；唸到一半被打斷就沒有', done.n === 2 && cut.n === 0, `${done.n} / ${cut.n}`);
  ok('屍巫唸到一半被打斷：暈 2 秒，這段時間不會瞬移走', cut.stun === true);
  { const { S, e, S: { G } } = done, T = G.ENEMIES.lich; let most = 0; for (let i = 0; i < 40; i++) { S.run(0.5); most = Math.max(most, S.kids(e).length); } ok('屍巫的骷髏同時最多 cap 隻', most === T.cap, `${most}／${T.cap}`); }
  const { S, e } = done; e.hp = 1; S.G.vm('hitEnemy')(e, 99, 1, {}); S.run(0.05);
  ok('屍巫死了，牠叫出來的骷髏一起死', S.kids(e).length === 0 && !S.W.enemies.some(m => m.type === 'bones'));
  { // 骷髏兵被打死：屍巫扣 2%（先扣甲、算進打斷）；屍巫死了一起死的不算；別的精英生的不算
    const S = eliteRoom(), { G, W } = S, V = G.vm, p = W.players[0]; S.put(p, 1100, 500); p.inv = 99;
    const mk = (type, kid) => { const e = spawnAt(G, type, 500, 500); Object.assign(e, { spawnT: 0, st: 'wind', t: 0, taken: 0, armor: 30, arm0: 30 }); const m = V('spawnMinion')(kid, 700, 500, e); const k = m || W.enemies[W.enemies.length - 1]; k.spawnT = 0; return [e, k]; };
    const [e, k] = mk('lich', 'bones'), h0 = e.hp, need = (e.maxhp + 30) * G.ENEMIES.lich.kinHurt; const evs = [], fx0 = W.onFx; W.onFx = ev => evs.push(ev); V('hitEnemy')(k, 9999, 1, {}); W.onFx = fx0; const souls = evs.filter(x => x.k === 'soul'), nums = evs.filter(x => x.k === 'num' && x.id === e.id);
    const lost = h0 - e.hp + 30 - e.armor, tk = e.taken, [b, kb] = mk('brood', 'egg'), hb = b.hp; V('hitEnemy')(kb, 9999, 1, {});
    const [d, kd] = mk('lich', 'bones'); V('hitEnemy')(d, 99999, 1, {}); const at = d.hp;
    ok('屍巫：叫的骷髏兵被打死，牠扣 2%（先扣甲、算進打斷）；孵化母蟲沒有；屍巫死了一起死的不再扣', k.dead && e.armor === 0 && Math.abs(lost - need) < 0.01 && Math.abs(tk - need) < 0.01 && b.hp === hb && b.armor === 30 && kd.dead && d.hp === at, [need, lost, tk].map(v => v.toFixed(1)).join(' '));
    ok('屍巫連著骷髏兵：發 soul（死在哪、扣多少），不再跳一般數字、不閃白', souls.length === 1 && souls[0].id === e.id && souls[0].v === Math.round(need) && souls[0].x === Math.round(k.x) && !nums.length && !(e.flash > 0), JSON.stringify(souls)); }
  { // 精英房幾個人都只有一隻精英、經驗給全份；小怪照人數變多
    const L = [1, 2, 3, 4].map(n => { const { G, W } = start(Array(n).fill('blade')); goto(G, 'elite'); let most = 0, xp = 0; for (let i = 0; i < 600; i++) { G.worldUpdate(1 / 60); for (const p of W.players) p.hp = p.maxhp; const L = W.enemies.filter(e => G.ENEMIES[e.type].elite); most = Math.max(most, L.length + W.pending.filter(q => G.ENEMIES[q.type].elite).length); if (L[0]) xp = L[0].xp / G.ENEMIES[L[0].type].cost; }
      return [most, xp, G.vm('roomQueue')({ list: [['mite', 4]] }).length]; }), C = loadGame().CFG.WAVES.count;
    ok('精英房：1～4 人都只有一隻精英、經驗全份；小怪照人數', L.every((x, i) => x[0] === 1 && x[1] === 1 && x[2] === Math.round(4 * C[i])), JSON.stringify(L)); }
  { // 照人數：精英、王打人更痛（小怪、精英生的不變）；精英等的時間變短、預兆不變
    const R = [1, 2, 3, 4].map(n => { const { G, W } = start(Array(n).fill('blade')), p = W.players[0], V = G.vm; W.enemies = []; const e = spawnAt(G, 'spike', 900, 500), clean = () => Object.assign(p, { inv: 0, dInv: 0, armor: 0, hp: 9999, maxhp: 9999 });
      const hit = (by, src, dot) => { clean(); V('hurtPlayer')(p, 100, src, by, dot); return +((9999 - p.hp) / 100).toFixed(3); };
      V('enemyShoot')(e, 0, 300, 100, 6); const b = W.eb.pop(), E = G.ENEMIES, w = k => V('eliteWait')(E[k]);
      return { hit: [hit(undefined, e), hit(b.by, null), hit(undefined, e, 1)], mob: ['mite', 'bones', 'egg'].map(k => hit(k)), boss: ['mother', 'worm', 'king'].map(k => hit(k)), wait: [w('spike').rec, w('butcher').hookCd, w('lich').idle, w('horn').every, w('brood').lay].map((x, i) => +([E.spike.rec, E.butcher.hookCd, E.lich.idle, E.horn.every, E.brood.lay][i] / x).toFixed(3)), tell: ['clawWind', 'aimT', 'wind'].every(f => w('spike')[f] === E.spike[f]) && w('lich').cast === E.lich.cast && w('butcher').slashWind === E.butcher.slashWind && w('horn').aimT === E.horn.aimT, mite: w('mite') === E.mite }; }), C = loadGame().CFG, all = (L, v) => L.every(x => Math.abs(x - v) < 0.002);
    ok('1～4 人：精英打人（招、子彈、反彈）×HIT.eliteN、王 ×HIT.bossN（墓王再 ×more），小怪和精英生的不變', R.every((r, i) => all(r.hit, C.HIT.mul.elite1 * C.HIT.eliteN[i]) && all(r.mob, C.HIT.mul.foe1) && ['mother', 'worm', 'king'].every((k, j) => all([r.boss[j]], C.HIT.mul[k] * C.HIT.bossN[i] * (C.HIT.more[k] ? C.HIT.more[k][i] : 1)))), JSON.stringify(R.map(r => [r.hit, r.mob, r.boss])));
    ok('1～4 人：精英出招之間等的時間 ÷ELITE_WAIT，預兆不變、小怪不變', R.every((r, i) => all(r.wait, C.ELITE_WAIT[i]) && r.tell && r.mite), JSON.stringify(R.map(r => r.wait))); }
  { // 照人數：孵化母蟲生的跟單人一樣多血；精英照 HP_N、一般小怪照 HP_MOB；屍巫的 2% 不照人數
    const N = [1, 2, 3, 4].map(n => { const S = start(Array(n).fill('blade')), { G, W } = S, V = G.vm; goto(G, 'elite').depth = 3; step(G, 0.1); W.enemies = []; W.pending = [];
      const mk = t => spawnAt(G, t, 500, 500), b = mk('brood'), l = mk('lich'), s = mk('spike'), kid = (t, from = b) => V('spawnMinion')(t, 600, 500, from).maxhp; l.armor = 0; const h = l.hp, k = V('spawnMinion')('bones', 700, 500, l); k.spawnT = 0; V('hitEnemy')(k, 9999, 1, {});
      return { egg: kid('egg'), mite: kid('mite'), torn: kid('mite', mk('butcher')), free: mk('mite').maxhp, spike: s.maxhp, brood: b.maxhp, kin: +(100 * (h - l.hp) / l.maxhp).toFixed(2), bones: k.maxhp }; }), L0 = loadGame(), H = L0.CFG.HP_N, HM = L0.CFG.HP_MOB, E = L0.ENEMIES, near = (a, b) => Math.abs(a - b) <= 2, all = f => N.every((x, i) => f(x, i, H[i]));
    ok('孵化母蟲生的蛋、屍蟲血不照人數；母蟲自己和一般屍蟲照人數', all((x, i, h) => x.egg === N[0].egg && x.mite === N[0].mite && near(x.brood, N[0].brood * h) && near(x.free, N[0].free * HM[i])) && N[0].mite === N[0].free, JSON.stringify(N.map(x => [x.egg, x.mite, x.free])));
    ok('縫屍屠夫生的屍蟲：血照一般小怪（HP_MOB）', all((x, i) => x.torn === x.free), N.map(x => x.torn).join());
    ok('刺甲蟲、孵化母蟲：血跟別的精英一樣照人數（HP_N）', all((x, i, h) => near(x.spike, N[0].spike * h) && near(x.brood, N[0].brood * h)) && near(N[0].spike / N[0].brood * E.brood.hp, E.spike.hp), N.map(x => [x.spike, x.brood]).join(' '));
    ok('屍巫：骷髏兵死掉扣 2%（幾個人都一樣）', all((x, i) => Math.abs(x.kin - 2) < 0.02 && x.bones === N[0].bones), N.map(x => x.kin).join()); }
  // 瞬移
  const T = eliteRoom(), p = T.W.players[0]; T.put(p, 1100, 500); p.inv = 99;
  const l = spawnAt(T.G, 'lich', 500, 500); Object.assign(l, { spawnT: 0, last: 'flame' }); const x0 = l.x, y0 = l.y; T.run(4);
  ok('屍巫會瞬移', Math.hypot(l.x - x0, l.y - y0) > 150);
}
{
  // 縫屍屠夫：鉤子鉤到最遠的人拉到面前；中間有柱子就鉤不到
  const hook = (by, py) => {
    const S = eliteRoom(), { G, W } = S, p = W.players[0]; S.put(p, 900, py);
    const e = spawnAt(G, 'butcher', 400, by); Object.assign(e, { spawnT: 0, hk: 0, nx: 0, last: 'chain' });
    const d0 = Math.hypot(p.x - e.x, p.y - e.y), x0 = p.x; S.run(2.3);
    return { d0, d1: Math.hypot(p.x - e.x, p.y - e.y), hp: p.hp, go: Math.abs(p.x - x0) };
  };
  const pull = hook(500, 500), wall = hook(380, 380);
  ok('縫屍屠夫：鉤子把遠的人拉到面前、接著砍', pull.d1 < 120 && pull.hp < 9999 - 20, `${Math.round(pull.d0)} → ${Math.round(pull.d1)}，扣 ${9999 - pull.hp}`);
  ok('中間有柱子：鉤子被擋住、人沒被拉', wall.go < 60, `人被拉了 ${Math.round(wall.go)}`);
  const S = eliteRoom(), p = S.W.players[0]; S.put(p, 1300, 500); p.inv = 99;
  const e = spawnAt(S.G, 'butcher', 400, 500); e.spawnT = 0; S.run(0.1); const before = S.kids(e).length;
  e.hp = e.maxhp * 0.39; S.run(1);   // 先吼完才撕
  ok('縫屍屠夫血少時撕下肉變兩隻屍蟲（只一次）', before === 0 && S.kids(e).length === 2 && (S.run(0.5), S.kids(e).length === 2), `${before} → ${S.kids(e).length}`);
}
{
  // 孵化母蟲：下卵、卵放著會孵出屍蟲；卵先打破就不會
  const brood = smash => {
    const S = eliteRoom(), { G, W } = S, p = W.players[0]; S.put(p, 1350, 500); p.inv = 99;
    const e = spawnAt(G, 'brood', 500, 500); Object.assign(e, { spawnT: 0, lay: 0 });
    S.run(0.8); const eggs = W.enemies.filter(m => m.type === 'egg');
    if (smash) for (const g of eggs) { g.spawnT = 0; G.vm('hitEnemy')(g, 99, 1, {}); }
    S.run(4.6);
    return { eggs: eggs.length, mites: W.enemies.filter(m => m.type === 'mite' && m.from === e.id).length };
  };
  const keep = brood(false), smash = brood(true);
  ok('孵化母蟲下卵，卵放著孵出屍蟲；先打破就沒有', keep.eggs === 2 && keep.mites === 4 && smash.mites === 0, `卵 ${keep.eggs}、孵出 ${keep.mites} / 打破 ${smash.mites}`);
}
{
  // 叫出來的小怪的血（深度固定 3）：屍巫的骷髏兵三人跟單人一樣（深度照加）；孵化母蟲的卵照人數加
  const hpOf = (team, boss, kid, o, sec) => {
    const S = eliteRoom(team), { G, W } = S; G.vm('fightRoom')().depth = 3;
    for (const p of W.players) { S.put(p, 1100, 500); p.inv = 99; }
    const e = spawnAt(G, boss, 500, 500); Object.assign(e, { spawnT: 0 }, o); S.run(sec);
    const L = S.kids(e).filter(m => m.type === kid); return L.length && L.every(m => m.maxhp === L[0].maxhp && m.hp === m.maxhp) ? L[0].maxhp : 0;
  };
  const G = loadGame(), three = ['blade', 'blade', 'blade'], full = (k, n) => Math.round(G.ENEMIES[k].hp * n * G.CFG.WAVES.hp * (1 + G.CFG.WAVES.hpPerDepth * 3) * (G.ROOM_KINDS.elite.hp || 1));
  const cast = G.ENEMIES.lich.idle + G.ENEMIES.lich.cast + 1, b1 = hpOf(['blade'], 'lich', 'bones', { t: 0, shot: 1, last: 'flame' }, cast), b3 = hpOf(three, 'lich', 'bones', { t: 0, shot: 1, last: 'flame' }, cast), g1 = hpOf(['blade'], 'brood', 'egg', { lay: 0 }, 0.8), g3 = hpOf(three, 'brood', 'egg', { lay: 0 }, 0.8);
  ok('屍巫的骷髏兵三人跟單人同血，只照深度（不乘怪血倍率）；孵化母蟲叫的也跟單人同血（照怪血倍率）', b1 === Math.round(G.ENEMIES.bones.hp * (1 + G.CFG.WAVES.hpPerDepth * 3)) && b3 === b1 && g1 === full('egg', 1) && g3 === g1, `骷髏兵 ${b1}／${b3}、卵 ${g1}／${g3}`);
}
{
  // 精英新招：預兆多久、範圍內外會不會痛、不連續同一招、剩一半血只吼一次
  const lab = (type, o, team) => { const S = eliteRoom(team), { G, W } = S, p = W.players[0]; const e = spawnAt(G, type, 800, 500); Object.assign(e, { spawnT: 0, cd: 99, nx: 99, lay: 99, hk: 99, a: 0 }, o); return Object.assign(S, { p, e, T: G.ENEMIES[type], clean: () => { for (const q of W.players) Object.assign(q, { inv: 0, dInv: 0, hp: q.maxhp, armor: 0, kx: 0, ky: 0 }); } }); };
  // 站在 (dx, dy)，從 st 開始：幾秒後扣血（沒扣＝0）、扣多少（除掉怪打人的倍率）
  const at = (type, st, dx, dy, o = {}, sec = 1.6) => { const S = lab(type, Object.assign({ st, t: 0 }, o)), { G, W, p, e } = S; let t = 0, v = 0; const pos = { x: e.x + dx, y: e.y + dy }; G.worldUpdate(1 / 60); Object.assign(e, { t: 0 }); S.clean();
    for (let i = 1; i <= sec * 60 && !v; i++) { Object.assign(p, pos, { kx: 0, ky: 0 }); G.worldUpdate(1 / 60); if (p.hp < p.maxhp) { v = p.maxhp - p.hp; t = i / 60; } } return { t: +t.toFixed(2), v: Math.round(v / G.vm('hurtMulOf')(type) / (G.vm('passiveOf')(p).hurtMul || 1)), st: e.st }; };
  const T = loadGame().ENEMIES, polar = (r, d) => [Math.cos(d * Math.PI / 180) * r, Math.sin(d * Math.PI / 180) * r];
  const move = (name, type, st, wind, dmg, inn, out) => { const I = inn.map(q => at(type, st, ...q)), O = out.map(q => at(type, st, ...q, {}, wind + 0.15)); ok(`${T[type].name}・${name}：預兆 ${wind} 秒、裡面痛 ${dmg}、外面沒事`, I.every(x => Math.abs(x.t - wind) <= 0.04 && x.v === dmg) && O.every(x => !x.v), JSON.stringify([I, O])); };
  move('掃刀', 'butcher', 'sweep', 0.6, 18, [[90, 0], polar(90, 80)], [[-90, 0], [150, 0]]);
  move('甩鏈', 'butcher', 'chain', 0.9, 16, [[150, 0], [0, 240], [-250, 0]], [[60, 0], [120, 0], [300, 0]]);
  move('噴酸', 'brood', 'spray', 0.8, T.brood.spray, [[60, 0], [0, 145]], [[190, 0]]);
  move('甩角', 'horn', 'gore', 0.6, 16, [[90, 0], polar(90, 50)], [polar(90, 80), [-60, 0], [140, 0]]);
  move('跺地', 'horn', 'stomp', 0.8, 16, [[250, 0], polar(250, 120), polar(250, 240)], [polar(200, 60), polar(200, 180), polar(200, 300), [360, 0]]);
  { // 鉤空：插住 0.6 秒、把自己拉過去，落地砸一圈
    const go = d => { const S = lab('butcher', { st: 'hook', t: 0, hd: 22 }), { G, W, p, e, T } = S; S.put(p, 800, 850); let stuck = 0, x0 = e.x; G.worldUpdate(1 / 60); S.clean(); for (let i = 1; i < 240 && e.st !== 'pant'; i++) { if (e.st === 'stuck') { stuck += 1 / 60; Object.assign(p, { x: e.tx, y: e.ty + d }); } if (e.st === 'pull') Object.assign(p, { x: e.tx, y: e.ty + d }); G.worldUpdate(1 / 60); } return { stuck: +stuck.toFixed(2), far: Math.round(e.x - x0), v: Math.round((p.maxhp - p.hp) / G.vm('hurtMulOf')('butcher')), st: e.st }; };
    const a = go(60), b = go(130); ok('縫屍屠夫・鉤空：插住 0.6 秒，把自己拉過去砸一圈（90 內痛 18），之後喘', Math.abs(a.stuck - 0.6) < 0.04 && a.far > 200 && a.v === 18 && a.st === 'pant' && b.v === 0, JSON.stringify([a, b])); }
  { // 屍巫：第二波 4 發隔 0.4 秒；瞬移原地留火；追火三團跟著人
    const S = lab('lich', { st: 'move', t: 0, shot: 0 }), { G, W, p, e, T } = S; S.put(p, 1300, 500); p.inv = 999; const L = []; let was = 0; for (let i = 1; i < 60; i++) { G.worldUpdate(1 / 60); if (W.eb.length > was) L.push([+(i / 60).toFixed(2), W.eb.length - was]); was = W.eb.length; }
    ok('屍巫彈幕：5 發，隔 0.4 秒再 4 發', L.length === 2 && L[0][1] === 5 && L[1][1] === 4 && Math.abs(L[1][0] - L[0][0] - 0.4) < 0.04, JSON.stringify(L));
    const B = lab('lich', { st: 'rec', t: 9 }), x0 = B.e.x, y0 = B.e.y; B.p.inv = 999; B.G.worldUpdate(1 / 60); const f = B.W.tele; ok('屍巫瞬移：原地留一團火（0.8 秒、半徑 80、14）', f.length === 1 && f[0].x === x0 && f[0].y === y0 && f[0].dur === 0.8 && f[0].r === 80 && f[0].dmg === 14 && f[0].look === 'fire', JSON.stringify(f));
    const R = lab('lich', { st: 'rec', t: 9, rage: 1 }); R.p.inv = 999; const seen = new Set(); for (let i = 0; i < 40; i++) { R.G.worldUpdate(1 / 60); for (const c of R.W.tele) seen.add(c.id); } ok('屍巫換兇：連瞬移兩次、留兩團火', seen.size === 2 && R.e.st !== 'rec', seen.size + R.e.st);
    const run = v => { const F = lab('lich', { st: 'flame', t: 0, fn: 0, tgt: 1 }), { G, W, p } = F; F.put(p, 1000, 400); G.worldUpdate(1 / 60); F.clean(); const at = new Map(); for (let i = 1; i <= 110; i++) { p.x += v / 60; G.worldUpdate(1 / 60); for (const c of W.tele) if (!at.has(c.id)) at.set(c.id, [i / 60, c.dur, c.r]); } return { at: [...at.values()], v: p.maxhp - p.hp }; }, stand = run(0), go = run(200);
    ok('屍巫追火：三團、隔 0.5 秒、預兆 0.7 秒；一直走就沒事，站著會痛', stand.at.length === 3 && Math.abs(stand.at[1][0] - stand.at[0][0] - 0.5) < 0.03 && stand.at.every(x => x[1] === 0.7 && x[2] === 55) && stand.v > 0 && go.v === 0, JSON.stringify([stand, go])); }
  { // 孵化母蟲：酸球每人一顆、落地留酸；噴完的酸 1.5 秒；尖叫完卵一起孵
    const S = lab('brood', { nx: 0, last: 'spray' }, ['blade', 'great']), { G, W, e } = S; S.put(W.players[0], 1100, 400); S.put(W.players[1], 1150, 700); for (const p of W.players) p.inv = 999; S.G.worldUpdate(1 / 60); const n = W.tele.filter(c => c.look === 'ball'), d = n.map(c => c.dur); for (let i = 0; i < 57; i++) G.worldUpdate(1 / 60);
    ok('孵化母蟲・拋酸球：每個人的位置各一顆（0.9 秒），落地留酸 ballLife 秒', n.length === 2 && d.every(x => x === 0.9) && W.acids.length === 2 && W.acids.every(c => c.life === G.ENEMIES.brood.ballLife && c.r === 60), JSON.stringify([n.length, d, W.acids.length]));
    const A = lab('brood', { st: 'spray', t: 0 }); A.S = A; for (let i = 0; i < 50; i++) A.G.worldUpdate(1 / 60); const a = A.W.acids.map(c => [c.r, c.life]); for (let i = 0; i < 92; i++) A.G.worldUpdate(1 / 60); ok('孵化母蟲・噴酸：地上的酸留 1.5 秒', a.length === 1 && a[0][0] === 150 && a[0][1] === 1.5 && !A.W.acids.length, JSON.stringify(a));
    const yell = rage => { const Y = lab('brood', { rage, scr: rage ? 0 : undefined, last: 'spit' }), { G, W, e } = Y; Y.p.inv = 999; for (const x of [500, 1100]) { const m = G.vm('spawnMinion')('egg', x, 300, e); m.spawnT = 0; } let st = 0; for (let i = 0; i < 70; i++) { G.worldUpdate(1 / 60); if (e.st === 'scream') st += 1 / 60; } return { st: +st.toFixed(1), egg: W.enemies.filter(m => m.type === 'egg' && !m.dead).length, mite: W.enemies.filter(m => m.type === 'mite').length }; }, y1 = yell(1), y0 = yell(0);
    ok('孵化母蟲換兇：尖叫 1 秒，叫完場上的卵一起孵；沒換兇不會', y1.st === 1 && y1.egg === 0 && y1.mite === 4 && y0.st === 0 && y0.egg === 2, JSON.stringify([y1, y0])); }
  { // 巨角甲蟲：第一次撞牆不暈、0.5 秒後再衝，第二次才暈；換兇後撞牆每人附近掉石頭
    const go = rage => { const S = lab('horn', { st: 'act', t: 0, a: 0, hit: {}, lx: null, two: 0, rage }, ['blade', 'great']), { G, W, e } = S; for (const p of W.players) { S.put(p, 700, 650); p.inv = 999; } const L = []; let again = 0; const rock = new Set(); for (let i = 0; i < 400 && !(e.stun > 0); i++) { G.worldUpdate(1 / 60); if (e.st === 'again') again += 1 / 60; if (L[L.length - 1] !== e.st) L.push(e.st); for (const c of W.tele) if (c.look === 'rock') rock.add(c.id + ':' + c.dur + ':' + c.r); } return { L: L.join('>'), again: +again.toFixed(1), stun: e.stun > 0, open: e.open > 0, rock: rock.size, spec: [...rock].every(x => x.endsWith(':0.8:50')) }; }, a = go(0), b = go(1);
    ok('巨角甲蟲：第一次撞牆轉身瞄 0.5 秒再衝，第二次撞牆才暈、殼打開', a.L === 'act>again>act>move' && a.again === 0.5 && a.stun && a.open && a.rock === 0, JSON.stringify(a)); ok('巨角甲蟲換兇：每次撞牆每個人附近掉一塊石頭', b.rock === 4 && b.spec, JSON.stringify(b)); }
  { // 最後一個人在牠要挑招的那一步被碰倒：不能當掉（母蟲、屠夫都是碰到就痛）
    const bad = []; for (const type of ['brood', 'butcher', 'horn', 'lich']) { const S = lab(type, { cd: 0, nx: 0, lay: 99 }), { G, W, p, e } = S; G.worldUpdate(1 / 60); Object.assign(e, { st: 'move', t: 0, cd: 0, nx: 0, last: '' }); Object.assign(p, { x: e.x + e.r + p.r, y: e.y, hp: 1, inv: 0, dInv: 0, armor: 0 }); try { for (let i = 0; i < 120; i++) G.worldUpdate(1 / 60); } catch (err) { bad.push(type + '：' + err.message); } }
    ok('最後一個人被精英碰倒的那一步：不會當掉', !bad.length, bad.join('；')); }
  // 一直打 60 秒：記每次出的招，不連續同一招；半血只吼一次、吼的時候不打人
  const NAME = { butcher: { aim: 'hook', sweep: 'sweep', chain: 'chain', stuck: 'yank' }, lich: { volley: 'bolts', wind: 'summon', flame: 'flame' }, brood: { wind: 'lay', aim: 'spit', spray: 'spray', toss: 'toss', scream: 'scream' }, horn: { wind: 'ram', gore: 'gore', stomp: 'stomp' } };
  for (const type in NAME) for (const d of [70, 230]) {
    const S = lab(type, { cd: 0, nx: 0, lay: 1, hk: 1 }), { G, W, p, e } = S, L = [], roar = []; p.inv = 1e9; W.onFx = ev => { if (ev.k === 'roar') roar.push(1); }; let was = '', rt = 0, bad = 0;
    for (let i = 0; i < 3600; i++) { if (e.stun > 0) e.stun = 0; p.x = clampX(G, e.x + d); p.y = e.y; if (i === 1800) e.hp = e.maxhp * 0.5; G.worldUpdate(1 / 60); if (e.st === 'roar') rt += 1 / 60; if (e.st !== was && NAME[type][e.st] && was !== 'fake') L.push([NAME[type][e.st], W.t]); was = e.st; }
    for (let i = 1; i < L.length; i++) if (L[i][0] === L[i - 1][0] && L[i][1] - L[i - 1][1] < G.CFG.AI.same) bad++;   // 只有這招能用時，等滿 AI.same 秒才准再來
    ok(`${T[type].name}（人離 ${d}）：不連續同一招、剩一半血只吼一次 0.8 秒`, L.length > 8 && !bad && roar.length === 1 && Math.abs(rt - 0.8) < 0.05 && new Set(L.map(x => x[0])).size >= 2, `${L.slice(0, 24).map(x => x[0]).join(' ')}｜重複 ${bad}、吼 ${roar.length} 次 ${rt.toFixed(2)} 秒`);
  }
}
{
  // 站穩：精英被弄暈後，暈的時間＋FIRM.keep 秒內不會再暈、出招不斷、擊退打折；太短的暈不算；傷害和狀態照吃。小怪沒有
  const lab = type => {
    const S = eliteRoom(), { G, W } = S, p = W.players[0]; S.put(p, 1350, 700); p.inv = 999;
    const e = spawnAt(G, type, 800, 500); Object.assign(e, { spawnT: 0, hp: 1e9, maxhp: 1e9 }); const F = G.CFG.FIRM;
    const hit = o => { Object.assign(e, { kx: 0, ky: 0 }); const h = e.hp; G.vm('hitEnemy')(e, 10, 1, Object.assign({ ignoreShield: 1, from: { x: e.x - 50, y: e.y } }, o)); return { stun: e.stun, st: e.st, t: e.t, v: Math.hypot(e.kx, e.ky), hurt: h - e.hp }; };
    return { S, G, W, e, F, hit, wait: sec => { for (let i = 0; i < sec * 60; i++) { S.run(1 / 60); Object.assign(e, { kx: 0, ky: 0 }); } } };
  };
  // 照順序：太短的暈 → 暈 → 暈完出招到一半再打（暈、凍、擊飛、坑）→ 時間過了又可以暈
  const seq = type => {
    const L = lab(type), { G, W, e, hit } = L, o = {};
    Object.assign(e, { st: 'wind', t: 0.1, stun: 0 }); o.tiny = hit({ stun: 0.15 });
    Object.assign(e, { stun: 0 }); o.first = hit({ stun: 0.5, kb: 200 }); L.wait(0.6);
    const mid = () => Object.assign(e, { st: 'wind', t: 0.1, stun: 0, frozen: 0, slam: null });
    mid(); o.again = hit({ stun: 0.9, kb: 200, vuln: 3, poison: 2 }); o.vuln = e.vuln > 0 && e.poison > 0;
    mid(); e.vuln = 0; o.ice = hit({ chill: 5 }); o.iced = e.frozen > 0; o.chill = e.chill;
    mid(); G.vm('launchFoe')(e, 0, { by: 1, dmg: 5 }); o.fly = { stun: e.stun, st: e.st, v: Math.hypot(e.kx, e.ky) }; e.slam = null;
    mid(); W.pits = [{ id: 1, slot: 1, x: e.x, y: e.y, r: 34, t: 0, life: 5 }]; e.kx = 400; G.vm('buryCheck')(e); o.bury = e.buried > 0; Object.assign(e, { buried: 0, kx: 0 }); W.pits = [];
    mid(); L.wait(L.F.keep + 0.1); Object.assign(e, { stun: 0 }); o.later = hit({ stun: 0.5 });
    return o;
  };
  { const L = lab('butcher'), { W, e, hit } = L, got = []; W.onFx = ev => { if (ev.k === 'firm') got.push(ev.id); };
    const n = o => { got.length = 0; L.wait(0.2); hit(o); return got.length; };
    hit({ stun: 0.5 }); const held = n({ stun: 0.5, kb: 200 }); L.wait(0.6);   // 還在暈：記號還沒出來，不閃
    const both = n({ stun: 0.5, kb: 200 }), push = n({ kb: 1500 }), slash = n({ stun: 0.15, kb: 45 }), plain = n({});
    ok('站穩擋掉暈、大力的擊退：送一次畫面事件（隊友那邊也閃）；斬的小推、一般的招不送', held === 0 && both === 1 && push === 1 && slash === 0 && plain === 0 && e.firm > 0, [held, both, push, slash, plain].join()); }
  const near = (a, b) => Math.abs(a - b) < 1e-9, FOE = loadGame().CFG.STUN.foe;
  for (const type of ['butcher', 'horn', 'brood', 'lich']) {
    const o = seq(type), K = loadGame().CFG, bad = [];
    if (o.tiny.stun > 0 || o.tiny.st !== 'wind') bad.push('太短的暈也算');
    if (!near(o.first.stun, 0.5 / K.STUN.foe) || o.first.st !== 'move' || Math.round(o.first.v) !== 200) bad.push('第一次沒暈到或沒推開');
    if (o.again.stun > 0 || o.again.st !== 'wind' || o.again.t !== 0.1) bad.push('站穩還是暈');
    if (Math.round(o.again.v) !== 200 * K.FIRM.kb) bad.push('擊退 ' + o.again.v);
    if (!(o.again.hurt >= 10) || !o.vuln) bad.push('傷害或狀態沒吃到');
    if (o.iced || o.ice.stun > 0 || o.ice.st !== 'wind' || o.chill !== 0) bad.push('凍住');
    if (o.fly.stun > 0 || o.fly.st !== 'wind' || Math.round(o.fly.v) !== K.BOOST.flyV * K.FIRM.kb) bad.push('擊飛');
    if (o.bury) bad.push('埋住');
    if (!near(o.later.stun, 0.5 / K.STUN.foe)) bad.push('時間過了還是暈不了');
    ok(`站穩：${loadGame().ENEMIES[type].name}暈過後 ${K.FIRM.keep} 秒內不會再暈、出招不斷、擊退打折，傷害照吃`, !bad.length, bad.join('、'));
  }
  const m = seq('bones');
  ok('站穩：小怪沒有（推得動、凍得住、埋得了，過了 1 秒又會暈）', near(m.tiny.stun, 0.15 / FOE) && m.again.stun === 0 && Math.round(m.again.v) === 200 && m.iced && Math.round(m.fly.v) === loadGame().CFG.BOOST.flyV && m.bury && near(m.later.stun, 0.5 / FOE), JSON.stringify(m));
  // 牠自己造成的暈不受影響：站穩時巨角甲蟲撞牆照暈、屍巫唸咒照樣被打斷
  { const L = lab('lich'), { e, G } = L; e.firm = 99; Object.assign(e, { st: 'wind', t: 0, taken: 0, tx: e.x, ty: e.y }); G.vm('hitEnemy')(e, 1, 1, {}); e.taken = e.maxhp; L.S.run(1 / 60);
    const H = lab('horn'), h = H.e; h.firm = 99; Object.assign(h, { st: 'act', t: 0, a: 0, hit: {}, lx: null }); let hs = 0; for (let i = 0; i < 120 && !hs; i++) { H.S.run(1 / 60); hs = h.stun; }
    ok('站穩時牠自己造成的暈照舊（屍巫唸咒被打斷、巨角甲蟲撞牆）', e.stun > 0 && e.st === 'rec' && hs > 0, `${e.stun} ${e.st} / ${hs}`); }
}
{
  // 巨角甲蟲：衝去撞牆 → 暈、殼打開、受到兩倍傷害；沒撞到就不會
  const ram = maxT => {
    const S = eliteRoom(), { G, W } = S, p = W.players[0]; S.put(p, 400, 300); p.inv = 99;
    const H = G.ENEMIES.horn, keep = H.ramMax; H.ramMax = maxT; H.fake = 0;
    const e = spawnAt(G, 'horn', 800, 300); Object.assign(e, { spawnT: 0, cd: 0 });
    S.run(H.aimT + 0.05); S.put(p, 1100, 700); for (let i = 0; i < 240 && !(e.stun > 0) && e.st !== 'rec'; i++) S.run(1 / 60); if (e.st === 'rec') S.run(H.rec + 0.05); H.ramMax = keep;   // 喘完再打（喘著打會爆擊）   // 衝出去後人閃開（不然站在線上的人會被擠在甲蟲和牆中間）
    const hp = e.hp; G.vm('hitEnemy')(e, 10, 1, {});
    return { stun: e.stun > 0, open: e.open > 0, dmg: Math.round(hp - e.hp) };
  };
  const wall = ram(2.5), short = ram(0.2);   // 2.5 秒：第二次斜著衝，1.5 秒偶爾差一點碰不到牆
  ok('巨角甲蟲撞牆：暈、殼打開、打牠兩倍傷害（暈著再爆擊 ×1.5）；沒撞到就沒有', wall.stun && wall.open && wall.dmg === 10 * 2 * loadGame().CFG.CRIT.mul && !short.stun && short.dmg === 10, JSON.stringify([wall, short]));
}

{
  // 障礙物不能拿來卡王、卡精英：王繞過柱子走；蟲母衝撞、巨角甲蟲撞到柱子會撞碎（之後不擋路）；蟲母撞碎後整招收掉、收招多 CFG.SMASH.bossRec 秒
  const obsNear = (G, x, y) => { const r = G.fightRoom(), at = here(G, x, y); return G.vm('terrain')().obs[r.id].findIndex(o => Math.hypot(o.x - at.x, o.y - at.y) < 60); };
  const bossRoom = () => {
    const S = start(), { G, W } = S; goto(G, 'boss'); step(G, 1.5);
    const p = W.players[0]; Object.assign(p, { hp: 9999, maxhp: 9999, inv: 999 });
    S.p = p; S.b = W.boss; S.b.cd = 99; S.b.m = null; return S;
  };
  const walk = direct => {
    const S = bossRoom(), { G, W, p, b } = S;
    if (direct) G.vm('globalThis').pathAngle = (e, rm, x, y) => Math.atan2(y - e.y, x - e.x);
    Object.assign(p, here(G, 380, 560)); Object.assign(b, here(G, 380, 160));
    for (let i = 0; i < 6 * 60; i++) { b.cd = 99; G.worldUpdate(1 / 60); }
    return Math.round(Math.hypot(p.x - b.x, p.y - b.y));
  };
  const around = walk(false), stuck = walk(true);
  ok('王走路被柱子擋住會繞過去；直直走（不繞）會頂在柱子上', around < 200 && stuck > 300, `繞 ${around} / 不繞 ${stuck}`);
  const charge = (ty, tx = 1450) => {
    const S = bossRoom(), { G, W, p, b } = S, r = G.fightRoom();
    Object.assign(p, here(G, tx, ty)); Object.assign(b, here(G, 800, 300)); b.phase = 2;
    b.m = Object.assign({ id: 'charge' }, G.BOSSES.mother.moves.charge.start(b, p));
    let rec = 0, n = 0;
    for (let i = 0; i < 4 * 60 && b.m; i++) { G.worldUpdate(1 / 60); if (b.m && b.m.st === 'rec') { rec += 1 / 60; n = b.m.n; } if (b.m && b.m.st === 'wind' && n) break; }
    const blocked = G.vm('pillarsIn')(r).length;
    return { broke: (r.broke || []).slice(), want: obsNear(G, 1220, 300), rec: +rec.toFixed(2), n, blocked, all: G.vm('terrain')().pil[r.id].length };
  };
  const hit = charge(300), miss = charge(700, 800);
  ok('蟲母衝撞撞到柱子：柱子碎掉、不擋路，整招收掉，收招 0.35＋1 秒', hit.broke.length === 1 && hit.broke[0] === hit.want && hit.blocked === hit.all - 1 && hit.n === 3 && Math.abs(hit.rec - 1.35) < 0.05, JSON.stringify(hit));
  ok('蟲母衝撞沒撞到柱子：沒有碎、收招 0.35 秒接下一衝', !miss.broke.length && miss.n === 1 && Math.abs(miss.rec - 0.35) < 0.05, JSON.stringify(miss));
  const ram = py => {
    const S = eliteRoom(), { G, W } = S, p = W.players[0], r = G.fightRoom(); S.put(p, 1300, py); p.inv = 99;
    const H = G.ENEMIES.horn, e = spawnAt(G, 'horn', 700, py); H.fake = 0; Object.assign(e, { spawnT: 0, cd: 0 });
    S.run(H.aimT + 0.05); S.put(p, 1300, 900); S.run(1); const broke = (r.broke || []).slice(); for (let i = 0; i < 240 && !(e.stun > 0); i++) S.run(1 / 60);   // broke：第一次撞到的；第二次撞牆才暈
    return { broke: broke.length, want: obsNear(G, 1040, 380), got: broke[0], stun: e.stun > 0 };
  };
  const rp = ram(380), rn = ram(500);
  ok('巨角甲蟲撞到柱子：暈、柱子碎掉；中間沒柱子就不會碎', rp.stun && rp.broke === 1 && rp.got === rp.want && rn.broke === 0, JSON.stringify([rp, rn]));
  // 隊友那邊：收到碎掉的事件就不被那根擋
  { const S = bossRoom(), { G } = S, r = G.fightRoom(), i = obsNear(G, 380, 300), n0 = G.vm('pillarsIn')(r).length;
    G.applyOwnFx(S.p, { k: 'smash', rm: r.id, i }); ok('隊友收到碎掉事件：那根不擋路', G.vm('pillarsIn')(r).length === n0 - 1 && r.broke[0] === i); }
}

// 單人不出現多人的東西：拿牌、商店 300 次，給隊友的牌（接力、信號瓶、聖印）一次都不出；多人照舊會出
{
  const roll = team => { const G = loadGame(); G.worldStart(team.map((c, i) => ({ slot: i + 1, name: c, char: c }))); const cc = G.vm('cardChoices'), ms = G.vm('makeShop'), tc = G.vm('teamCard');
    let cards = 0;
    for (let i = 0; i < 300; i++) for (const s of G.Run.order) {
      const S = ms(); cards += cc(s, 3).concat(S.cards[s].map(x => x.c)).filter(c => tc(c.id)).length;
    }
    return { cards };
  };
  const one = loadGame().CHAR_IDS.map(c => roll([c])), multi = roll(['guard', 'medic', 'gunner']);
  // 開局三選一：紅藍黃各一張、不出要別的牌配合的、單人不出給隊友的牌；選了進左鍵排；不能不選、沒選走不出去
  { const NO = ['load', 'chase', 'slam', 'spread', 'prime'], bad = [], seen = new Set();
    for (const ch of loadGame().CHAR_IDS) for (const team of [[ch], [ch, 'blade']]) for (let i = 0; i < 15; i++) {
      const G = loadGame(); G.worldStart(team.map((c, k) => ({ slot: k + 1, name: c, char: c }))); const o = G.Run.offers[1], L = o[0].list; for (const c of L) seen.add(ch + c.id);
      if (o.length !== 1 || L.map(c => G.vm('CARD_COL')[c.id]).join('') !== 'RBY' || L.some(c => c.tr.some(t => NO.includes(t)) || (team.length < 2 && G.vm('teamCard')(c.id)) || !G.CHARS[ch].pool.includes(c.id))) bad.push(ch + L.map(c => c.id));
    }
    ok('開局三選一：紅藍黃各一張，不出要配合的和（單人）給隊友的牌，每次重抽', !bad.length && seen.size > 40, bad.slice(0, 3).join(' ') || seen.size + ' 種');
    const G = loadGame(); G.worldStart([{ slot: 1, name: 'a', char: 'blade' }, { slot: 2, name: 'b', char: 'great' }]); const { Run } = G, id = Run.offers[1][0].list[1].id;
    const no = G.runOp(1, { k: 'pick', n: 0, c: -1 }), stay = G.vm('owesPick')(1), yes = G.runOp(1, { k: 'pick', n: 0, c: 1 });
    ok('開局三選一：不能不選；選了排在基本牌後面、不進備用區；各選各的', !no && stay && yes && Run.decks[1].map(c => c.id).join() === `dagger,${id}` && !Run.rows[1].bag.length && !G.vm('owesPick')(1) && G.vm('owesPick')(2), Run.decks[1].map(c => c.id).join()); }
  ok('單人（一個人）拿牌、商店 300 次：給隊友的牌一次都不出；多人照舊會出', one.every(r => !r.cards) && multi.cards > 0, JSON.stringify({ one, multi }));
}

// 20b. 石頭、柱子擋玩家的直線招（line、fly）：柱子後面打不到、前面打得到、粗的招也一樣；墓碑不擋；碎掉就打得到；牆外打不到；扇形照舊
{
  const { G, W } = start(['gunner']); goto(G, 'boss'); step(G, 1.5);
  const p = W.players[0], r = G.fightRoom(), hits = G.vm('shapeHits'), lenOf = G.vm('lenOf'), i = 0, [px, py, pr] = G.vm('pillarsIn')(r).find(c => c[3] === i);
  W.enemies = []; W.boss = null; W.pending = []; W.stones = [];
  const base = { range: 400, width: 12 }, line = Object.assign({ shape: 'line' }, base), fly = Object.assign({ shape: 'fly' }, base), fat = Object.assign({}, line, { width: 60 }), fan = { shape: 'fan', range: 400, arc: 1 };
  Object.assign(p, { x: px - pr - 120, y: py, inv: 99 });
  const at = (x, y) => { const e = G.vm('spawnEnemy')('mite', x, y); Object.assign(e, { x, y, spawnT: 0 }); return e; };
  const near = at(px - pr - 50, py), far = at(px + pr + 30, py), got = (d, a = 0) => { const L = hits(p, d, a); return [near, far].map(e => +L.includes(e.id)).join(''); };
  ok('柱子前面的打得到、後面的打不到（直線、飛出去、很粗的）', [line, fly, fat].every(d => got(d) === '10'), [line, fly, fat].map(d => got(d)).join(','));
  ok('直線停在柱子表面（畫面照同一個長度畫）', Math.abs(lenOf(p, line, 0) - 120) < 0.5, lenOf(p, line, 0).toFixed(1));
  ok('斬彈也一樣：柱子後面的子彈斬不到', G.vm('inShape')(p, line, 0, { x: near.x, y: py, r: 6 }) && !G.vm('inShape')(p, line, 0, { x: far.x, y: py, r: 6 }));
  ok('扇形照舊不看柱子', got(fan) === '11', got(fan));
  const dy = pr + 1; p.y = py - dy; near.y = far.y = py - dy;
  ok('擦邊算過得去', got(line) === '11', got(line));
  p.y = near.y = far.y = py; r.broke = [i];
  ok('柱子碎掉後打得到', got(line) === '11', got(line));
  W.stones = [{ id: 1, slot: 1, rm: r.id, x: px, y: py, r: 30, t: 1, life: 9 }];
  ok('自己隊伍的墓碑不擋', got(line) === '11', got(line));
  W.stones = []; r.broke = [];
  const m = G.vm('roomMid')(r); Object.assign(p, { x: m.x, y: m.y });   // 朝四邊一直射：路上不能有牆，停下的地方再過去就是牆（有的地圖通路剛好直直穿過好幾間，3000 內沒牆也對）
  const ray = [[1, 0, 0], [-1, 0, Math.PI], [0, 1, Math.PI / 2], [0, -1, -Math.PI / 2]].map(([x, y, a]) => { const L = lenOf(p, { shape: 'line', range: 3000 }, a), on = d => G.vm('floorAt')(p.x + x * d, p.y + y * d); let clear = true; for (let d = 0; d < L - 1; d += 4) if (!on(d)) clear = false; return { L: Math.round(L), clear, stop: L >= 3000 || !on(L + 1) }; });
  ok('碰到石頭牆就停', ray.every(q => q.clear && q.stop) && ray.some(q => q.L < 3000), JSON.stringify(ray.map(q => q.L)));
}

// 21. 練習木樁：每層起點一根；打中照常（扣血、上毒），不算進統計、不給經驗；每人的每秒傷害分開、5 秒沒打歸零；被推走彈回、打到 0 原地補滿
{
  const { G, W, Run } = start(['blade', 'guard']), [p, q] = W.players, d = W.dummies[0], K = G.CFG.DUMMY, foes = G.vm('foesOf');
  for (const x of W.players) Object.assign(x, { x: d.x - 40, y: d.y });
  ok('起點房間有一根木樁，不是怪', W.dummies.length === 1 && Run.rooms[d.room].kind === 'start' && p.room === d.room && W.room == null && !W.enemies.length && !G.allEnemies().includes(d));
  ok('在起點打得到木樁', foes(p).includes(d));
  const st0 = JSON.stringify(W.stats), xp0 = Run.xp, hit = (x, n = 1) => { for (let i = 0; i < n; i++) G.applyAct(x, { k: 'hit', key: 'c' + Run.decks[x.slot][0].u, ids: [d.id], a: 0 }); };
  hit(p, 3); hit(q, 1); step(G, K.every + 0.02);
  ok('打中扣血；每秒傷害每人分開算', d.hp < d.maxhp && d.dps[1] > 0 && d.dps[2] > 0 && d.dps[1] > d.dps[2], JSON.stringify(d.dps));
  d.poison = 4; d.poisonBy = 1; step(G, 1.5);
  ok('打木樁、毒木樁都不算進統計（傷害、助攻、毒、爆擊）', JSON.stringify(W.stats) === st0 && d.poison < 4);
  for (let i = 0; i < 20 && d.poison > 0; i++) step(G, 0.5);
  step(G, K.win + 0.5);
  ok(`${K.win} 秒沒打每秒傷害歸零`, !d.dps[1] && !d.dps[2], JSON.stringify(d.dps));
  d.kx = 700; step(G, 0.15); const moved = Math.hypot(d.x - d.hx, d.y - d.hy); step(G, 2);
  ok('被推走，停下來彈回原位', moved > 20 && d.x === d.hx && d.y === d.hy, `推走 ${Math.round(moved)}`);
  d.stun = 1; d.kx = 700; step(G, 0.8); const away = Math.hypot(d.x - d.hx, d.y - d.hy);
  ok('暈著的時候不彈回', away > 20, `離原位 ${Math.round(away)}`);
  step(G, 2); d.hp = 1; d.poison = 3; hit(p);
  ok('打到 0：原地補滿、清掉毒，不給經驗、不會死', d.hp === d.maxhp && !d.dead && !d.poison && Run.xp === xp0 && W.dummies.includes(d) && d.x === d.hx);
  G.startFloor(1);
  ok('第 2 層起點也有一根', W.dummies.length === 1 && Run.rooms[W.dummies[0].room].kind === 'start');
  const keep = G.ROOM_KINDS.start.dummy; G.ROOM_KINDS.start.dummy = 0; G.startFloor(0);
  ok('房間表拿掉木樁：起點就沒有、打不到東西', !W.dummies.length && !foes(p).length);
  G.ROOM_KINDS.start.dummy = keep;
}

// 訓練場：空房、不會死、假人打不死、換角色拿牌、統計
{
  const G = loadGame(), V = k => G.vm(k), { W, Run } = G, op = o => G.runOp(1, Object.assign({ k: 'train' }, o)), J = JSON.stringify; V('trainStart')('blade');
  const p = () => W.players[0], left = () => Run.rows[1].left.map(c => c.id).join(), DT = 1 / 60;
  step(G, 3); ok('訓練場：一間空房、沒有怪、沒有獎勵、一隻假人', Run.rooms.length === 1 && !W.enemies.length && !W.boss && W.room == null && !Run.offers[1].length && W.dummies.length === 1 && W.mode === 'fight');
  p().inv = 0; p().hp = 5; V('hurtPlayer')(p(), 999, null); step(G, 1); ok('訓練場：血最少剩 1，不會倒', p().hp === 1 && !p().down && W.mode === 'fight');
  const all = G.CHAR_IDS.map(ch => { const a = op({ v: 'char', ch }), n = Run.uid, cards = V('trainCards')(ch), got = cards.every(id => op({ v: 'card', id })), ups = V('trainUps')(ch).every(id => op({ v: 'up', id }));
    return a && got && ups && p().char === ch && Run.rows[1].left.length === cards.length + 1 && Run.ups[1].length === V('trainUps')(ch).length && Run.uid > n; });
  ok('訓練場：七個角色都能換，每張牌、每個右鍵升級都拿得到', all.length === 7 && all.every(Boolean), J(all));
  op({ v: 'char', ch: 'blade' }); ok('訓練場：換角色牌組回開局、升級清空', left() === 'dagger' && !Run.ups[1].length && Run.rows[1].cap === G.CFG.TRAIN.cap);
  const bs = Object.keys(V('BOOSTS')).every(id => op({ v: 'boost', id, lv: 3 })), n3 = V('finGroups')(Run.rows[1].left).map(g => g.b.length).join(); ok('訓練場：強化都拿得到、可選等級，插到最後一張有空格的、都滿了放備用區，格數沒有上限', bs && n3 === '3' && Run.rows[1].bag.length === 9 && Run.rows[1].bag.every(c => c.lv === 3), n3);
  const no = [op({ v: 'card', id: 'slash' }), op({ v: 'boost', id: 'fast', lv: 4 }), op({ v: 'up', id: 'farleap' }), op({ v: 'char', ch: 'x' }), op({ v: 'constructor' }), op({ v: 'set', set: 'nine' })]; ok('訓練場：別的角色的牌、沒有的東西拿不到', no.every(x => !x), J(no));
  op({ v: 'clear' }); ok('訓練場：一鍵清空', !Run.rows[1].left.length && !Run.rows[1].bag.length); op({ v: 'boost', id: 'fast', lv: 1 }); op({ v: 'reset' }); ok('訓練場：回開局牌組', left() === 'dagger' && !Run.rows[1].bag.length);
  const sizes = ['one', 'three', 'five'].map(set => op({ v: 'set', set }) && W.dummies.length); ok('訓練場：假人三種擺法 1／3／5 隻', J(sizes) === '[1,3,5]', J(sizes));
  op({ v: 'walk' }); op({ v: 'set', set: 'one' }); const d = W.dummies[0]; step(G, 2); const m = Math.hypot(d.x - d.ox, d.y - d.oy); op({ v: 'walk' }); step(G, 1); ok('訓練場：會走動繞圈、關掉回原位', Math.abs(m - G.CFG.TRAIN.walkR) < 5 && d.x === d.ox && d.y === d.oy, m.toFixed(1));
  // 反擊：近戰 2 秒一次、遠程 2.5 秒一次，打得到人；站遠近戰打不到；弄暈就斷；兩個都關就不打
  { const cnt = (sec, at, each) => { let h = 0, sh = 0, hurt = 0; const f0 = W.onFx; W.onFx = e => { if (e.k === 'eswing') h++; if (e.k === 'hurt') hurt++; }; const n0 = new Set(); for (let i = 0; i < sec * 60; i++) { p().inv = 0; p().hp = 100; p().x = d.x + at; p().y = d.y; if (each) each(i); G.worldUpdate(DT); W.eb.forEach(b => n0.add(b)); } sh = n0.size; W.onFx = f0; return [h, sh, hurt]; };
    const T = G.CFG.TRAIN; op({ v: 'melee' }); const a = cnt(10, 60), b = cnt(6, 200), c = cnt(6, 60, () => { d.stun = 0.2; }); op({ v: 'melee' }); op({ v: 'shot' }); const e = cnt(10, 200); op({ v: 'melee' }); const both = cnt(10, 60); op({ v: 'melee' }); op({ v: 'shot' }); step(G, 4); const off = cnt(5, 60);
    ok('訓練場：假人反擊（近戰約 2 秒、遠程約 2.5 秒一次、打得到、暈了不打、關掉就停）', a[0] >= 4 && a[0] <= 5 && a[2] === a[0] && b[0] >= 2 && b[2] === 0 && c[0] === 0 && e[0] === 0 && e[1] >= 3 && e[1] <= 5 && e[2] >= 3 && both[0] >= 3 && both[1] >= 3 && !off.some(Boolean), J([a, b, c, e, both, off]));
    ok('訓練場：沒有紅水瓶', Run.potions[1] === 0); p().hp = p().maxhp; }
  // 清空後空手按左鍵不會壞；排紅串打：總傷害＝數字加總，收尾算得到，打超過血量狀態還在
  op({ v: 'clear' }); const hold1 = sec => { for (let i = 0; i < sec * 60; i++) { Object.assign(p(), { x: d.x - 45, y: d.y }); G.stepPlayer(p(), { mx: 0, my: 0, lmb: true, lmbP: i === 0, aim: 0, ax: d.x, ay: d.y }, DT); G.worldUpdate(DT); } };
  op({ v: 'zero' }); hold1(1); const none = W.train.dmg; for (const id of ['zap', 'flurry', 'storm']) op({ v: 'card', id });
  let sum = 0; const fx = W.onFx; W.onFx = e => { if (e.k === 'num') sum += e.v; if (fx) fx(e); }; hold1(20); W.onFx = fx; const T = W.train;
  ok('訓練場統計：空手 0；總傷害跟跳出來的數字一樣、收尾有算到、每秒傷害是最近 5 秒的', !none && T.dmg > 1000 && Math.abs(sum - T.dmg) < T.dmg * 0.03 && T.fin > 0 && T.fin < T.dmg && Math.abs(V('trainDps')() - T.dmg / 20) < T.dmg / 20 * 0.25, J([sum, T.dmg, T.fin, V('trainDps')()].map(Math.round)));
  d.poison = 5; d.poisonBy = 1; d.hp = 1; V('hitEnemy')(d, 50, 1); ok('訓練場：假人打到 0 直接補滿、毒還在', d.hp === d.maxhp && d.poison === 5); step(G, 1.5); ok('訓練場統計：毒另外算', W.train.poison > 0);
  op({ v: 'zero' }); ok('訓練場統計：歸零', !W.train.dmg && !W.train.log.length && V('trainDps')() === 0);
  G.worldStart([{ slot: 1, name: 'a', char: 'blade' }]); ok('離開訓練場開一局：照常蓋地圖、訓練場的操作沒用', !Run.train && Run.rooms.length > 5 && !op({ v: 'card', id: 'zap' }) && Run.rows[1].cap === G.CFG.BOOST.cells);
}

// 22. 人數難度：戰鬥房場上最多 field 隻、隻數 ×count（照人數查）、每 gap 秒補一隻；王的招照人數（單人跟以前一樣）
{
  const field = n => { const { G, W } = start(Array(n).fill('blade')), r = goto(G, 'fight'); r.packs = null; r.list = [['mite', 30]];
    for (const p of W.players) Object.assign(p, { inv: 999, hp: 9999, maxhp: 9999 });
    step(G, G.CFG.RUN.intro + 0.02); const first = W.enemies.length; step(G, 0.3); const early = W.enemies.length; step(G, 7); return { first, early, full: W.enemies.length, all: W.enemies.length + W.pending.length }; };
  const f1 = field(1), f2 = field(2), f3 = field(3), f4 = field(4), K = loadGame().CFG.WAVES;
  ok(`戰鬥房一隻一隻補（每 ${K.gap}／人數 秒：單人 0.3 秒時還只有 1 隻、兩人已經 2 隻），場上上限 ${K.field.join('／')} 隻、總隻數 ×${K.count.join('／')}`, f1.first === 1 && f1.early === 1 && f2.early === 2 && [f1, f2, f3, f4].every((f, i) => f.full === K.field[i] && f.all === Math.round(30 * K.count[i])), JSON.stringify({ f1, f2, f3, f4 }));
  // 王：n 個人站開，叫王出某一招，數紅圈、子彈、半徑
  const boss = (n, floor = 0) => { const S = start(Array(n).fill('blade')), { G, W, Run } = S; Run.floor = floor; Run.boss = G.CFG.FLOORS[floor].boss[0]; goto(G, 'boss'); step(G, 1.5);
    W.players.forEach((p, i) => Object.assign(p, { inv: 999, hp: 9999, maxhp: 9999 }, here(G, 300 + 330 * i, 800)));
    const b = W.boss; b.cd = 99; b.m = null; Object.assign(b, here(G, 800, 480)); W.tele = []; W.eb = [];
    S.run = (id, sec, phase = 1) => { b.phase = phase; W.tele = []; W.eb = []; b.m = Object.assign({ id }, G.BOSSES[b.kind].moves[id].start(b, W.players[0])); const m = b.m, tele = []; for (let i = 0; i < sec * 60 && b.m; i++) { step(G, 1 / 60); for (const c of W.tele) if (!tele.includes(c)) tele.push(c); } b.m = null; b.cd = 99; return { m, tele }; };
    return S; };
  // 爆殼：王倒著、兩個不同的人的收尾都打中 → 加起來再打一次
  { const mk = (n, sum = [100, 60]) => { const S = boss(n), { G, W, Run } = S, b = W.boss, ev = []; Object.assign(b, { hp: 1e6, maxhp: 1e6 }); W.onFx = e => ev.push(e); let id = 0;
      W.players.forEach((p, i) => { const L = (i % 2 ? ['pounce', 'parry', 'knife'] : ['zap', 'storm']).slice(0, 3).map(x => G.makeCard(x)); Run.rows[p.slot].left = L; Run.rows[p.slot].right = []; G.vm('syncDeck')(p.slot); p.u = L[L.length - 1].u; });
      const fin = (i, o = '') => { const p = W.players[i]; p.finS = Object.assign(p.finS || {}, { [++id]: { sum: sum[i % 2] } }); Object.assign(p, { x: b.x - 60, y: b.y }); const h = b.hp; G.vm('applyAct')(p, { k: 'hit', key: `f${p.u}@${id}${o}`, ids: [b.id], a: 0 }); return h - b.hp; };
      const down = () => { b.stun = 0; G.vm('bossDaze')(b, b.dzMax, 1, 'c'); }, n1 = k => ev.filter(e => e.k === k);
      return { S, G, W, b, ev, fin, down, n: n1 }; };
    { const T = mk(2), { G, W, b } = T; const z = [T.fin(0), T.fin(1)]; T.down(); b.stun = 1.2; const one = T.fin(0), same = T.fin(0), m = T.n('mark'), dmg0 = [1, 2].map(s => W.stats[s].dmg); T.ev.length = 0; const two = T.fin(1), u = T.n('unite'), num = T.n('num').length, add = [1, 2].map((s, i) => W.stats[s].dmg - dmg0[i]), q = two - (two - one) / 2, more = T.fin(0) + T.fin(1), base = z[1] * G.CFG.CRIT.mul;
      ok('爆殼：第一個人的收尾留記號（剩幾秒），同一個人再打一次不算', m.length === 1 && m[0].id === b.id && m[0].slot === 1 && m[0].col === 'R' && m[0].t === 1.2 && Math.abs(one - same) < 1e-6 && !!q, JSON.stringify(m));
      ok('爆殼：第二個人打中 → 兩下加起來再打一次（不再乘破綻），事件寫誰、哪一色、多少，不另外發數字', u.length === 1 && Math.abs(two - (base + one + base)) < 1e-6 && u[0].a === 1 && u[0].b === 2 && u[0].ca === 'R' && u[0].cb === 'B' && u[0].v === Math.round(one + base) && u[0].id === b.id && u[0].x === Math.round(b.x) && u[0].y === Math.round(b.y) && num === 1, JSON.stringify({ u, two, one, base, num }));
      ok('爆殼：傷害照兩個人各自那份記功', Math.abs(add[0] - one) < 1e-6 && Math.abs(add[1] - 2 * base) < 1e-6, add.join());
      ok('爆殼：王每倒一次只出一次，下次倒又能出', T.n('unite').length === 1 && T.n('mark').length === 0 && Math.abs(more - one - base) < 1e-6 && (() => { T.down(); T.fin(1); T.fin(0); const L = T.n('unite'); return L.length === 2 && L[1].a === 2 && L[1].b === 1; })());
      T.down(); T.fin(0); b.stun = 0; T.fin(1); T.ev.length = 0; T.down(); T.fin(1); ok('爆殼：王爬起來就沒了，記號不留到下一次倒下', T.n('unite').length === 0 && T.n('mark')[0].slot === 2); }
    { const T = mk(2); T.b.dz = T.b.dzMax - 1; T.fin(0); const m = T.n('mark').length, d = T.b.stun === T.G.CFG.DAZE.down; T.fin(1); ok('爆殼：把王打倒的那一下是收尾，也算第一個', d && m === 1 && T.n('unite').length === 1); }
    { const T = mk(1); T.down(); T.fin(0); T.fin(0); ok('爆殼：一個人玩沒有記號', !T.n('mark').length && !T.n('unite').length); }
    { const T = mk(3); T.down(); T.fin(2); T.fin(1); T.fin(0); const u = T.n('unite'); ok('爆殼：三個人也是前兩個就出、只出一次', u.length === 1 && u[0].a === 3 && u[0].b === 2, JSON.stringify(u)); }
    { const T = mk(2), { G, W } = T, p = W.players[0]; T.down(); const e = spawnAt(G, 'mite', 700, 480); Object.assign(e, { hp: 1e5, maxhp: 1e5, spawnT: 0, stun: 2 }); W.players.forEach((q, i) => { q.finS = { 1: { sum: 50 } }; Object.assign(q, { x: e.x - 30, y: e.y }); G.vm('applyAct')(q, { k: 'hit', key: `f${q.u}@1`, ids: [e.id], a: 0 }); });
      const L = G.vm('findCard')(p.slot, p.u); Object.assign(p, { x: T.b.x - 60, y: T.b.y }); G.vm('applyAct')(p, { k: 'hit', key: `c${L.u}`, ids: [T.b.id], a: 0 }); ok('爆殼：打小怪、一般的牌打王都不留記號', e.hp < 1e5 && T.b.hp < 1e6 && !T.n('mark').length && !T.n('unite').length); }
    { const T = mk(2); T.down(); T.fin(0); T.b.hp = 100; T.fin(1); step(T.G, 0.2); ok('爆殼：可以靠爆殼打死王', T.n('unite').length === 1 && !(T.W.boss && T.W.boss.hp > 0)); } }
  { const S = boss(1), { G, Run } = S, p = S.W.players[0], M = G.CFG.HIT.mul, hit = (by, fl) => { Run.floor = fl; Object.assign(p, { inv: 0, dInv: 0, armor: 0, hp: 9999, maxhp: 9999 }); G.vm('hurtPlayer')(p, 100, null, by); return +((9999 - p.hp) / 100).toFixed(3); };
    const got = [0, 1].map(fl => ['mother', 'worm', 'mite', 'horn'].map(k => hit(k, fl))), want = [[M.mother, M.worm, M.foe1, M.elite1], [M.mother, M.worm, M.foe2, M.elite2]];
    ok('打人的倍率：兩隻王每層都乘；小怪、精英照第幾層', JSON.stringify(got) === JSON.stringify(want) && M.mother > 1 && M.foe1 !== M.foe2, JSON.stringify(got)); }
  const owners = (S, tele) => new Set(tele.map(c => S.W.players.findIndex(p => Math.hypot(p.x - c.x, p.y - c.y) < 90)).filter(i => i >= 0)).size;
  { const A = boss(1), B = boss(3), pa = A.run('pounce', 4).tele.filter(c => c.r === 105), pb = B.run('pounce', 6).tele.filter(c => c.r === 105);
    ok('蟲母撲擊：單人撲 1 次；三人連撲 3 次、每人腳下各一次', pa.length === 1 && pb.length === 3 && owners(B, pb) === 3, `${pa.length}／${pb.length}（${owners(B, pb)} 人）`);
    const ra = A.run('sweep', 0.1).m.r, rb = boss(4).run('sweep', 0.1).m.r, C = loadGame().CFG.BOSS_N;
    ok('橫掃半徑：單人 175、四人 175＋3×' + C.rPer, ra === 175 && rb === 175 + 3 * C.rPer, `${ra}／${rb}`);
    const sa = A.run('spit', 0.32), sb = B.run('spit', 0.32);
    ok('酸液扇：每一波朝每個人各一扇（單人 5 顆、三人 15 顆）', A.W.eb.length === 5 && B.W.eb.length === 15, `${A.W.eb.length}／${B.W.eb.length}`);
    { const S = boss(1), { G, W } = S, p = W.players[0], b = W.boss, D = G.vm('bossHit("big") * CFG.HIT.mul.mother'), shot = (x, y, late) => {
        Object.assign(p, here(G, 800, 780), { inv: 0, dInv: 0, armor: 0, hp: 9999, kx: 0, ky: 0 }); Object.assign(b, here(G, 800, 480)); b.phase = 1; b.m = Object.assign({ id: 'jet' }, G.BOSSES.mother.moves.jet.start(b, p));
        const h0 = p.hp; let rec = 0, at = 0, n = 0; while (b.m && n++ < 200) { if (n === (late ? 45 : 20)) Object.assign(p, here(G, x, y)); step(G, 1 / 60); if (b.m && b.m.st === 'rec') { at = at || n; rec++; } } return { d: h0 - p.hp, at: +(at / 60).toFixed(2), rec: +(rec / 60).toFixed(2) }; };
      const near = v => Math.abs(v - D) < 0.01; shot(800, 780);   // 第一次會重算血量上限，不算
      const stay = shot(800, 780), follow = shot(1000, 700), dodge = shot(1000, 700, 1), edge = shot(800, 940), far = shot(800, 980);
      ok('蟲母長噴：集氣 1 秒、收招 0.8 秒；站著中一下大的；前 0.6 秒跟著人轉、之後走開就躲掉；從身體邊緣算 420 內打得到、外面打不到', near(stay.d) && near(follow.d) && !dodge.d && !far.d && near(edge.d) && Math.abs(stay.at - 1) < 0.04 && Math.abs(stay.rec - 0.8) < 0.04, JSON.stringify({ D, stay, follow, dodge, edge, far }));
      Object.assign(B.W.boss, here(B.G, 800, 480)); const Q = B.run('jet', 0.3).m; ok('蟲母長噴：三人三道，各瞄一人', Q.as.length === 3 && new Set(Q.as.map(a => a.toFixed(2))).size === 3, JSON.stringify(Q.as)); }
    ok('連續衝撞：單人 3 次、四人 4 次', A.run('charge', 0.05, 2).m.max === 3 && boss(4).run('charge', 0.05, 2).m.max === 4);
    const ba = A.W.enemies.length; A.run('brood', 1); const bb = B.W.enemies.length; B.run('brood', 1);
    ok('蟲母生蟲：單人 3 隻、三人 ×2＝6 隻', A.W.enemies.length - ba === 3 && B.W.enemies.length - bb === 6, `${A.W.enemies.length - ba}／${B.W.enemies.length - bb}`); }
  { const A = boss(1, 1), B = boss(3, 1), D = boss(4, 1), dig = S => S.run('burrow', 12).tele.filter(c => c.r === 115);
    const d1 = dig(A), d3 = dig(B), d4 = dig(D); const d3b = B.run('burrow', 16, 2).tele.filter(c => c.r === 115);
    ok('巨蟲鑽地：單人 1 次、三人 3 次（每人一次）、四人最多 3 次、第 2 階段再多 1 次', d1.length === 1 && d3.length === 3 && owners(B, d3) === 3 && d4.length === 3 && d3b.length === 4, [d1, d3, d4, d3b].map(x => x.length).join('／'));
    const sp = D.run('spikes', 0.1).tele.filter(c => c.r === 44).length;
    ok('地刺：四人每人一排（4×7 個圈）', sp === 28, String(sp));
    const sl = D.run('slam', 0.1).tele.find(c => c.kb === 520), C = loadGame().CFG.BOSS_N;
    ok('甩尾半徑：四人 200＋3×' + C.rPer, sl && sl.r === 200 + 3 * C.rPer && A.run('slam', 0.1).tele.find(c => c.kb === 520).r === 200); }
}

// ---------- 拿牌的地方：1P 掘墓人、2P 竊影者 ----------
{
  const mk = () => { const G = loadGame(); G.worldStart([{ slot: 1, name: 'a', char: 'digger' }, { slot: 2, name: 'b', char: 'blade' }]); pickFirst(G); return { G, W: G.W, Run: G.Run }; };
  const J = JSON.stringify, G0 = loadGame(), RB = G0.CFG.RUN.boost;
  { const { G, Run } = mk(), seen = [];
    for (let k = 0; k < 8; k++) { Run.offers[1] = []; Run.offers[2] = []; G.vm('gainXp')(G.vm('xpNeed')(Run.lv)); seen.push([Run.lv, Run.offers[1][0].k, Run.offers[2][0].k]); }
    const good = seen.every(([lv, a, b]) => a === (lv % RB.moveEvery ? 'boost' : 'card') && b === a);
    ok('拿牌：升級 第 3、6、9 級招式、其他級強化', good, J(seen.map(x => x.slice(0, 2).join(''))));
    Run.offers[1] = []; G.vm('addBoostOffer')(1); const L = Run.offers[1][0].list;
    ok('拿牌：強化三選一 名稱不重複、1 級、都插得上', L.length === 3 && new Set(L.map(c => c.id)).size === 3 && L.every(c => c.k === 'b' && c.lv === 1));
    const id = L[0].u; ok('拿牌：選了的強化進備用區', G.runOp(1, { k: 'pick', n: 0, c: 0 }) && Run.rows[1].bag.some(c => c.u === id)); }
  { const { G, Run } = mk(); goto(G, 'chest');
    ok('拿牌：寶箱 招式三選一，進備用區', G.runOp(1, { k: 'open' }) && Run.offers[1][0].k === 'card' && G.runOp(1, { k: 'pick', n: 0, c: 0 }) && Run.rows[1].bag.length === 1 && Run.decks[1].length === 2); }
  { const { G, Run } = mk(), el = Run.rooms.find(r => r.kind === 'elite'), boss = { kind: 'boss' };
    G.vm('ROOM_STEPS').reward.start(el);
    const a = Run.offers[1].map(o => o.k), b = Run.offers[2].map(o => o.k);
    ok('拿牌：精英 先右鍵升級（還沒拿的全列出來選一個）、再招式三選一（紅藍黃各一張）', J(a) === '["up","card"]' && Run.offers[1][0].list.length === 3 && Run.offers[1][1].list.length === 3 && J(b) === '["up","card"]', `${J(a)}／${J(b)}`);
    Run.ups[1] = ['flingchain', 'knockon', 'flip']; Run.offers[1] = []; G.vm('ROOM_STEPS').reward.start(el);
    ok('拿牌：精英 三個右鍵升級都拿了改給強化，招式照給', J(Run.offers[1].map(o => o.k)) === '["boost","card"]');
    Run.offers[1] = []; Run.offers[2] = []; G.vm('ROOM_STEPS').reward.start(boss);
    ok('拿牌：王 遺物三選一＋強化三選一', J(Run.offers[1].map(o => o.k)) === '["relic","boost"]', J(Run.offers[1].map(o => o.k))); }
  { const { G, Run } = mk(); goto(G, 'cell');
    const a = G.runOp(1, { k: 'cell' }), cap1 = Run.rows[1].cap, again = G.runOp(1, { k: 'cell' });
    G.startFloor(1); goto(G, 'cell'); G.runOp(1, { k: 'cell' });
    ok('拿牌：加格台 強化格 +1、只能用一次、兩層後 5 格', a && cap1 === 4 && !again && Run.rows[1].cap === 5, J([a, cap1, again, Run.rows[1].cap])); }
  { const { G, Run } = mk(), B = (id, lv) => G.vm('makeBoost')(id, lv), rw = Run.rows[1], cap = rw.cap, on = B('big', 2), bag = B('fast', 1), top = B('fly', 3), his = B('guard', 1);   // 加格台二選一：升級一張強化
    rw.left.splice(1, 0, on); rw.bag.push(bag, top); Run.rows[2].bag.push(his); G.vm('syncDeck')(1); goto(G, 'cell'); const op = u => G.runOp(1, { k: 'cell', u });
    ok('加格台：能升的＝插著的、備用的，最高級的不算', J(G.vm('cellUps')(1).map(c => c.u).sort()) === J([on.u, bag.u].sort()));
    const no = [op(top.u), op(his.u), op(rw.left[0].u), op(99999), op('x')], still = !G.vm('roomOfSlot')(1).used[1];
    ok('加格台：最高級的、別人的、招式牌、亂給的都不行，也不算用過', no.every(x => !x) && still && top.lv === 3 && his.lv === 1, J(no));
    const yes = op(on.u); ok('加格台：升級插著的那張，格子不變、只能選一次', yes && on.lv === 3 && rw.cap === cap && !G.runOp(1, { k: 'cell' }) && !op(bag.u) && bag.lv === 1, J([yes, on.lv, rw.cap, bag.lv]));
    G.startFloor(1); goto(G, 'cell'); ok('加格台：升級備用區的也行', op(bag.u) && bag.lv === 2); }
  { const { G, Run } = mk(), r = goto(G, 'shop'), S = Run.shops[r.id]; Run.gold[1] = Run.gold[2] = 200;
    const kinds = S.goods[1].map(it => it.k).join(','), bi = S.goods[1].findIndex(it => it.k === 'boost');
    ok('拿牌：商店 每人 3 張強化＋1 張招式', kinds === 'boost,boost,boost' && S.cards[1].length === 1, kinds);
    const u = S.goods[1][bi].c.u, buy = G.runOp(1, { k: 'buy', g: bi });
    ok('拿牌：商店 買強化 25 金、進備用區', buy && Run.gold[1] === 175 && Run.rows[1].bag.some(c => c.u === u), String(Run.gold[1]));
    const sell = G.runOp(1, { k: 'sellBoost', u }), sell2 = G.runOp(2, { k: 'sellBoost', u });
    ok('拿牌：商店 賣強化 1 級 12 金；別人的賣不了', sell && Run.gold[1] === 175 + RB.sell[0] && !sell2, String(Run.gold[1])); }
  { const { G, Run } = mk(); for (const x of Run.rooms) if (x.kind === 'secret') x.prize = 'boost';
    const r = Run.rooms.find(x => x.kind === 'secret'); r.cleared = 1; r.seen = 1; for (const p of G.W.players) G.enterRoom(p, r.id, null);
    G.runOp(1, { k: 'open' });
    ok('拿牌：密室 強化那間給強化三選一', Run.offers[1][0] && Run.offers[1][0].k === 'boost', `${Run.offers[1].map(o => o.k)}`); }
  { const { G, Run, W } = mk(), got = new Set(); Run.meta[1].open = G.vm('taskIds')('relic');
    for (let i = 0; i < 200; i++) { Run.offers[1] = []; G.vm('addRelicOffer')(1, 3); for (const id of Run.offers[1][0].list) got.add(id); }
    ok('拿牌：遺物 每種都出得到（有代價的只有王掉，cards.js 測）', G.RELIC_IDS.every(id => got.has(id) === !G.RELICS[id].king), [...got].join());
    const p = W.players[0], hp0 = p.maxhp; Run.relics[1].push('coffin'); G.vm('syncMaxHp')(p);
    ok('拿牌：遺物 厚棺 血量上限 +25', p.maxhp === hp0 + 25, `${hp0} → ${p.maxhp}`); }
}
// ---------- 敵人加難：成組出怪、甲、骨鈴祭司、腐液蛞蝓、刺甲蟲、精英假動作 ----------
{
  const got = [new Set(), new Set(), new Set()], K0 = loadGame(), PK = K0.vm('ENEMY_PACKS'); let bad = 0;
  { let same = 0, n = 0, twice = 0; for (let k = 0; k < 40; k++) { const G = loadGame(); G.worldStart([{ slot: 1, name: 'a', char: 'blade' }]); const L = G.Run.rooms.filter(r => r.packs).sort((a, b) => a.depth - b.depth), all = L.flatMap(r => r.packs), five = Object.keys(PK[0]); if (L.some(r => r.packs.length <= 5 && new Set(r.packs).size !== r.packs.length)) twice++; n++; if (five.some(p => !all.includes(p)) && all.length >= 6) same++; }
    ok('第 1 層 5 組怪：整層一個袋子，出過一輪才重複，同一間不重複', Object.keys(PK[0]).length === 5 && !same && !twice, [n, same, twice].join()); }
  { let first = 0, other = 0; for (let k = 0; k < 60; k++) { const G = loadGame(); G.worldStart([{ slot: 1, name: 'a', char: 'blade' }]); for (const r of G.Run.rooms.filter(r => r.packs)) if (r.packs.includes('wall')) { if (r.depth === 1) first++; else other++; } } ok('盾牆：離起點 1 間的不出，後面照出', !first && other > 20, [first, other].join()); }
  { const n = k => { const G = loadGame(); G.worldStart(['blade', 'great', 'guard', 'alch'].slice(0, k).map((char, i) => ({ slot: i + 1, name: '', char }))); return G.vm('makeShop')().wares.filter(w => w.k === 'potion').length; }; ok('商店紅水瓶：跟人數一樣多，最少 2', [1, 2, 3, 4].map(n).join() === '2,2,3,4', [1, 2, 3, 4].map(n).join()); }
  { const G = loadGame(); G.worldStart([{ slot: 1, name: 'a', char: 'blade' }]); G.W.stepOn = true; const S = G.W.stats[1].status, hit = m => { const e = Object.assign(G.vm('spawnEnemy')('mite', 900, 500), { spawnT: 0, hp: 500, maxhp: 500 }), a = S.stun; G.vm('hitEnemy')(e, 5, 1, m); return S.stun - a; }; ok('結算的暈：打暈算、擊退那種一下下的不算', hit({ stun: 2, keep: 1 }) === 1 && hit({ stun: 0.05, keep: 1 }) === 0 && hit({}) === 0); }
  { const G = loadGame(); G.worldStart([{ slot: 1, name: 'a', char: 'blade' }]); const s0 = G.Run.souls; G.vm('ROOM_FLOW'); G.W.stepOn = true; const r = G.Run.rooms.find(x => x.kind === 'boss'); G.enterRoom(G.W.players[0], r.id, null); for (let i = 0; i < 180 && !G.W.boss; i++) G.worldUpdate(1 / 60); ok('走進王房先給 5 魂；王第一招 2.6 秒後', G.Run.souls === s0 + 5 && G.W.boss && G.W.boss.cd > 2.4, [G.Run.souls - s0, G.W.boss && G.W.boss.cd].join()); }
  for (let i = 0; i < 12; i++) for (const fl of [0, 1, 2]) {
    const { G, Run } = start(); if (fl) G.vm('startFloor')(fl);
    for (const r of Run.rooms) if (r.packs) {
      const n = {}; for (const k of r.packs) { got[fl].add(k); if (!PK[fl][k]) bad++; else for (const [t, c] of PK[fl][k].list) n[t] = (n[t] || 0) + c; }
      if (!r.packs.length || JSON.stringify(Object.entries(n).sort()) !== JSON.stringify(r.list.slice().sort())) bad++;
    }
  }
  ok('戰鬥房的怪從這層的組合抽，三組都抽得到，隻數等於各組加起來', !bad && got.every((s, i) => s.size === Object.keys(PK[i]).length), got.map(s => [...s].join()).join(' / '));
  // 一組接一組、同一組從附近出來；包夾分兩邊
  const { G, W, Run } = start(), r = goto(G, 'fight'); r.packs = ['wall', 'swarm']; W.players[0].inv = 999;
  const q = G.vm('roomQueue')(r); ok('一組出完才換下一組', q.map(x => x.g).join('') === '11122222' && q[0].type === 'shield');
  hold(G); W.pending = q; for (let i = 0; i < 3; i++) G.vm('spawnQueued')();
  const [a, b, c] = W.enemies, far = Math.max(G.dist(a, b), G.dist(a, c), G.dist(b, c)); ok('同一組從同一個地方出來', far < 262, Math.round(far));
  W.enemies = []; r.packs = ['pincer']; W.pending = G.vm('roomQueue')(r); for (let i = 0; i < 4; i++) G.vm('spawnQueued')();
  const L = W.enemies, d = Math.max(...L.flatMap(x => L.map(y => G.dist(x, y)))); ok('包夾分兩邊出來', d > 330, Math.round(d));
  ok('第 1 層一般的怪沒有甲', L.every(e => !e.armor));
}
{
  // 盾牆：盾兵站到吐酸蟲和玩家中間；吐酸蟲死了就自己上
  const S = eliteRoom(), { G, W } = S, p = W.players[0]; S.put(p, 1200, 500); p.inv = 999;
  const sp = spawnAt(G, 'spitter', 600, 500), sh = spawnAt(G, 'shield', 560, 620); Object.assign(sp, { spawnT: 0, stun: 99, g: 1 }); Object.assign(sh, { spawnT: 0, g: 1, a: 0 });
  S.run(4); const d0 = G.dist(sh, p), mid = G.dist(sh, p) < G.dist(sp, p) - 60 && G.dist(sh, sp) < 160; sp.dead = true; S.run(3);
  ok('盾兵擋在吐酸蟲前面；吐酸蟲死了才往前走', mid && G.dist(sh, p) < d0 - 100, `${Math.round(d0)} → ${Math.round(G.dist(sh, p))}`);
}
{
  // 甲
  const S = eliteRoom(), { G, W, Run } = S, p = W.players[0], hit = G.vm('hitEnemy'), K = G.CFG.ARMOR; S.put(p, 1300, 700); p.inv = 999; Run.floor = 1;
  W.pending = [{ type: 'mite' }]; G.vm('spawnQueued')(); const m = W.enemies[0], kid = G.vm('spawnMinion')('mite', m.x, m.y, m);
  ok('第 2 層的怪帶甲＝血量 40%，精英生的沒有', m.armor === Math.round(m.maxhp * K.part) && !kid.armor);
  Run.floor = 0; W.enemies = []; W.pending = [{ type: 'butcher' }]; G.vm('spawnQueued')(); ok('第 1 層的精英也有甲', W.enemies[0].armor > 0);
  W.enemies = []; const e = spawnAt(G, 'charger', 700, 500), set = o => Object.assign(e, { spawnT: 0, hp: 1000, maxhp: 1000, armor: 100, ward: 0, stun: 0, rest: 0, frozen: 0, chill: 0, kx: 0, ky: 0, pull: null, critUsed: null, st: 'move' }, o);
  const from = { x: e.x - 50, y: e.y };
  set(); hit(e, 30, 0, {}); ok('傷害先扣甲', e.armor === 70 && e.hp === 1000);
  set(); hit(e, 30, 0, { stun: 1, kb: 300, from }); ok('會暈、會推的招打甲 ×2；有甲暈不了、推不動', e.armor === 40 && e.hp === 1000 && !(e.stun > 0) && !e.kx, `${e.armor} ${e.stun} ${e.kx}`);
  set({ pull: { x: e.x + 200, y: e.y, t: 0.2 } }); const x0 = e.x; e.st = 'rec'; e.t = -9; G.worldUpdate(1 / 60); ok('有甲拉不動', Math.abs(e.x - x0) < 3 && !e.pull);
  set({ armor: 40 }); const lost = hit(e, 60, 0, {}); ok('甲打破：多的扣血、暈一下，之後暈得了', e.armor === 0 && e.hp === 980 && lost === 20 && e.stun === K.stun / G.CFG.STUN.foe);
  set({ armor: 0 }); hit(e, 10, 0, { stun: 1, kb: 300, from }); ok('沒甲：照常暈、推；小怪暈的時間 ÷STUN.foe', e.stun === 1 / G.CFG.STUN.foe && e.kx > 0 && e.hp === 990);
  set({ armor: 100 }); hit(e, 1, 0, { chill: 99 }); const ice = e.frozen; e.armor = 0; hit(e, 1, 0, { chill: 1 }); ok('有甲凍不住，層數留著，甲破了再打一下就凍', !ice && e.frozen > 0);
  set({ poison: 10, poisonT: 99 }); G.vm('updateStatuses')(1 / 60); ok('中毒也先扣甲', e.armor === 90 && e.hp === 1000);
}
{
  // 骨鈴祭司
  const S = eliteRoom(), { G, W } = S, p = W.players[0], hit = G.vm('hitEnemy'); S.put(p, 1250, 500); p.inv = 999;
  const run = cut => { W.enemies = []; const b = spawnAt(G, 'bell', 700, 500), m = spawnAt(G, 'charger', 700, 600), f = spawnAt(G, 'charger', 250, 250); for (const e of [b, m, f]) Object.assign(e, { spawnT: 0, cd: 99 }); b.cd = 0; S.run(0.2); if (cut) hit(b, 1, 0, { stun: 1 }); S.run(0.55); return { b, m, f }; };
  const C = run(1), A = run();
  ok('骨鈴祭司搖鈴：範圍內的怪罩住，遠的、自己沒有', A.m.ward > 2 && !A.f.ward && !A.b.ward);
  hit(A.m, 1, 0, { stun: 1 }); ok('罩住的怪暈不了', !(A.m.stun > 0)); S.run(3.1); A.b.dead = true; S.run(3.1);
  ok('搖鈴前打暈牠就沒罩到；祭司死了過 3 秒就沒了', !C.m.ward && !A.m.ward);
}
{
  // 腐液蛞蝓：走過留酸，站上去每 0.5 秒扣 4，不給無敵
  const S = eliteRoom(), { G, W } = S, p = W.players[0]; S.put(p, 1200, 500); p.inv = 0;
  const e = spawnAt(G, 'slug', 600, 500); e.spawnT = 0; S.run(2.05); const n = W.acids.length; e.dead = true; ok('腐液蛞蝓每 0.5 秒留一灘酸', n >= 4 && n <= 5, n);
  const c = W.acids[n - 1]; W.acids = [Object.assign(c, { t: 0, dmg: 4 })]; Object.assign(p, { x: c.x, y: c.y }); const h = p.hp; S.run(1.2); const lost = h - p.hp;
  ok('站在酸上每 0.5 秒痛一次，不給被打的無敵', lost > 0 && Math.abs(lost - 3 * 4 * G.CFG.HIT.mul.foe1 * (G.CHARS.blade.passive.hurtMul || 1)) < 0.01 && !(p.inv > 0), lost); S.run(3); ok('酸 4 秒後不見', !W.acids.length);
}
{
  // 刺甲蟲（精英）：1.5 秒內扣掉 5% 血就縮；縮著傷害 ×0.2、反彈；瞄完滾過來、張開射 8 根刺、有破綻；張開後 4 秒不再縮
  const S = eliteRoom(), { G, W } = S, p = W.players[0], hit = G.vm('hitEnemy'), T = G.ENEMIES.spike; S.put(p, 1200, 500); p.inv = 0;
  const e = spawnAt(G, 'spike', 600, 500); Object.assign(e, { spawnT: 0, hp: 5000, maxhp: 5000 });
  for (let i = 0; i < 6; i++) hit(e, 40, 1, {}); S.run(0.1); const few = e.st; hit(e, 40, 1, {}); S.run(0.05); const lots = e.st; S.run(T.wind); const ball = e.st, h = e.hp, ph = p.hp;
  hit(e, 100, 1, {}); ok('刺甲蟲 1.5 秒內扣掉 5% 血縮成刺球（不到不會）：傷害 ×0.2、打牠的人扣血', few === 'move' && lots === 'wind' && ball === 'act' && Math.abs(h - e.hp - 20) < 0.01 && p.hp < ph && !(p.inv > 0), `${few} ${lots} ${ball} ${h - e.hp} ${ph - p.hp}`);
  { const S = eliteRoom(), e = spawnAt(S.G, 'spike', 600, 500); S.put(S.W.players[0], 1200, 500); Object.assign(e, { spawnT: 0, hp: 5000, maxhp: 5000 }); let st = ''; for (let i = 0; i < 3; i++) { Object.assign(e, { poison: 400, poisonT: 99 }); S.run(0.1); st += e.st + ' '; } ok('毒扣的血不會讓刺甲蟲縮起來', e.hp < 4000 && st === 'move move move ', `${e.hp} ${st}`); }
  const G5 = p.hp; hit(e, 10, 1, { grp: 77 }); hit(e, 10, 1, { grp: 77 }); const one = G5 - p.hp; ok('同一組的好幾下只反彈一次', Math.abs(one - (ph - G5)) < 0.01, one);
  { const S = eliteRoom(['blade', 'great']), { G, W } = S, [a, b] = W.players, T = G.ENEMIES.spike, e = spawnAt(G, 'spike', 600, 500), hit = G.vm('hitEnemy'), max = T.thornMax; S.put(a, 1200, 500); S.put(b, 1200, 600); Object.assign(e, { spawnT: 0, hp: 9e4, maxhp: 9e4 });
    const curl = () => { Object.assign(e, { st: 'wind', t: 0 }); S.run(T.wind + 0.05); return e.st; }, cnt = (p, k) => { let n = 0; for (let i = 0; i < k; i++) { p.inv = p.dInv = 0; const h = p.hp = p.maxhp; hit(e, 10, p.slot, {}); if (p.hp < h) n++; } return n; };
    const s1 = curl(), a1 = cnt(a, 8), b1 = cnt(b, 8), s2 = curl(), a2 = cnt(a, 8); T.thornMax = 99; curl(); const no = cnt(a, 8); T.thornMax = max;
    ok('刺甲蟲一次縮起來最多反彈 3 下，兩個人各算各的，下次縮起來重新算（拿掉上限就每下都彈）', max === 3 && s1 === 'act' && s2 === 'act' && a1 === 3 && b1 === 3 && a2 === 3 && no === 8, `${s1} ${a1} ${b1} ${a2} ${no}`); }
  const x0 = e.x; W.eb = []; let n = 0, rolled = 0; for (let i = 0; i < 60 * 3 && e.st !== 'rec'; i++) { S.run(1 / 60); if (e.st === 'roll') rolled = 1; } n = W.eb.length;
  ok('縮著瞄完滾過來約 500、張開射 8 根刺', rolled && n === 8 && Math.abs(Math.abs(e.x - x0) - T.rollLen) < 40, `${Math.round(e.x - x0)} ${n}`);
  ok('張開後 1.5 秒破綻（會被爆擊）', !!G.vm('gapOf')(e)); W.eb = []; S.put(p, 100, 100); e.cd = 99; S.run(T.rec + 0.05); const back = e.st; hit(e, 400, 1, {}); S.run(0.1); const no = e.st; S.run(4); e.cd = 99; hit(e, 400, 1, {}); S.run(0.1);
  ok('之後照常追人；張開 4 秒內不再縮，過了又會', back === 'move' && no === 'move' && ['wind', 'act'].includes(e.st), `${back} ${no} ${e.st}`);
}
{
  // 刺甲蟲：爪擊前面一片，後面打不到；滾過去撞到人扣 20
  const S = eliteRoom(), { G, W } = S, p = W.players[0]; const claw = back => { W.enemies = []; S.put(p, 1000, 500); p.inv = 0; p.hp = p.maxhp; const e = spawnAt(G, 'spike', 940, 500); Object.assign(e, { spawnT: 0, cd: 0, a: 0 }); S.run(0.2); const st = e.st; if (back) S.put(p, 880, 500); S.run(0.4); return [st, p.maxhp - p.hp]; };
  const f = claw(), b = claw(1); ok('刺甲蟲爪擊：前面打得到、繞到後面打不到', f[0] === 'claw' && f[1] > 0 && b[1] === 0, JSON.stringify([f, b]));
  W.enemies = []; S.put(p, 1000, 500); p.inv = 0; p.hp = p.maxhp; const e = spawnAt(G, 'spike', 700, 500); Object.assign(e, { spawnT: 0, st: 'act', t: 0 }); let hits = 0, was = p.hp; for (let i = 0; i < 90 && e.st !== 'rec'; i++) { S.run(1 / 60); if (p.hp < was) hits++; was = p.hp; } ok('刺球滾過去撞到人，只痛一次', hits === 1, hits);
}
{
  // 包圍：同一邊來的 4 隻散開到四面；貼得到人、照樣咬
  const S = eliteRoom(), { G, W } = S, p = W.players[0]; S.put(p, 1000, 500); p.inv = 0;
  for (let i = 0; i < 4; i++) Object.assign(spawnAt(G, 'mite', 600, 440 + i * 40), { spawnT: 0 });
  const at = () => W.enemies.map(e => G.angTo(p, e)).sort((a, b) => a - b), gap = L => Math.max(...L.map((a, i) => (i ? a - L[i - 1] : a - L[L.length - 1] + Math.PI * 2))); const g0 = gap(at()), h = p.hp; S.run(4.5); const g1 = gap(at());
  ok('近戰小怪從四面圍上來，不排在同一邊', g0 > 5 && g1 < 2.6 && p.hp < h, `最大空檔 ${g0.toFixed(1)} → ${g1.toFixed(1)}`);
  W.enemies = []; S.put(p, 1000, 500); const one = spawnAt(G, 'mite', 700, 500); one.spawnT = 0; S.run(1); ok('只有一隻：直接走過來', Math.abs(one.y - p.y) < 5 && p.x - one.x < 150, `${Math.round(p.x - one.x)}`);
}
{
  // 預判：瞄 0.4 秒後會走到的地方；站著就瞄人；衝刺只算走路那麼快
  const S = eliteRoom(), { G, W } = S, p = W.players[0], L = G.vm('leadAim'), v = G.CHARS[p.char].speed; S.put(p, 1000, 500); const e = spawnAt(G, 'spitter', 700, 500); e.spawnT = 0;
  const at = mv => { p.mv = mv; const q = L(e, p); return [q.x - p.x, q.y - p.y].map(Math.round).join(); }, near = (p.mv = [v, 0], L(e, p, 200));
  ok('怪瞄你 0.4 秒後會走到的地方，超過射程就拉回來', at([0, 0]) === '0,0' && at([0, v]) === `0,${Math.round(v * 0.4)}` && at([0, v * 5]) === `0,${Math.round(v * 0.4)}` && Math.abs(G.dist(near, e) - 200) < 0.01, at([0, v * 5]));
  Object.assign(e, { st: 'wind', t: 0 }); p.mv = [0, v]; for (let i = 0; i < 6; i++) G.worldUpdate(1 / 60); ok('吐酸蟲的瞄準線照預判畫', Math.abs(e.a - Math.atan2(p.y + v * 0.4 - e.y, p.x - e.x)) < 0.02, e.a.toFixed(3));
}
{
  // 吐酸蟲：被擋住就走到看得到的地方、不對著柱子射；靠近就後退
  const S = eliteRoom(), { G, W } = S, p = W.players[0], see = e => G.vm('clearLine')(e, G.vm('fightRoom')(), p.x, p.y, 6); S.put(p, 1100, 500); p.inv = 999;
  const o = G.vm('roomOrg')(G.vm('fightRoom')()), real = G.vm('pillarsIn'); G.vm('(f => { pillarsIn = f; })')(r => real(r).concat([[o.x + 900, o.y + 500, 60]]));
  const e = spawnAt(G, 'spitter', 760, 500); Object.assign(e, { spawnT: 0, cd: 0 }); const b0 = see(e); let blind = 0; W.eb = []; for (let i = 0; i < 180 && !W.eb.length; i++) { S.run(1 / 60); if (e.st === 'wind' && e.t < 0.02 && !see(e)) blind++; }
  ok('吐酸蟲被擋住：走到看得到的地方才射', !b0 && W.eb.length > 0 && !blind, `${b0} ${W.eb.length} ${blind}`);
  W.enemies = []; W.eb = []; const c = spawnAt(G, 'spitter', 950, 300); S.put(p, 1100, 300); Object.assign(c, { spawnT: 0, cd: 99 }); const d0 = G.dist(c, p); S.run(1); ok('吐酸蟲被靠近就往後退', G.dist(c, p) > d0 + 80, `${Math.round(d0)} → ${Math.round(G.dist(c, p))}`);
}
{
  // 往後跳：玩家要出重招時，120 內的近戰小怪一半機率跳開 60，同一次只想一次
  const S = eliteRoom(), { G, W } = S, p = W.players[0]; p.inv = 999; let jump = 0, twice = 0, far = 0; const N = 80;
  for (let i = 0; i < N; i++) { W.enemies = []; S.put(p, 1000, 500); const e = spawnAt(G, 'mite', 920, 500); Object.assign(e, { spawnT: 0 }); const f = spawnAt(G, 'mite', 700, 500); f.spawnT = 0; G.ENEMIES.mite.speed = 0; p.brew = i + 1; S.run(0.3); const m = G.dist(e, p); if (m > 130) jump++; S.run(0.6); if (G.dist(e, p) > m + 5) twice++; if (Math.abs(G.dist(f, p) - 300) > 1) far++; }
  ok('玩家要出重招：近的小怪約一半往後跳 60，同一次不跳第二次；遠的不動', jump > N * 0.3 && jump < N * 0.7 && !twice && !far, `${jump}/${N} ${twice} ${far}`);
  const S2 = start(['blade']), q = S2.W.players[0], g = S2.G; goto(g, 'fight'); const brew = ids => { g.Run.decks[1] = ids.map(x => g.makeCard(x)); g.vm('resetPile')(q); step(g, 0.05); g.stepPlayer(q, { mx: 0, my: 0, aim: 0, ax: q.x + 50, ay: q.y }, 1 / 60); return q.brew; };
  const light = brew(['dagger', 'zap']), a = brew(['quake', 'zap']), b = brew(['bigcharge', 'zap']); g.stepPlayer(q, { mx: 0, my: 0, lmb: true, lmbP: true, aim: 0, ax: q.x + 50, ay: q.y }, 1 / 60); g.stepPlayer(q, { mx: 0, my: 0, lmb: true, aim: 0, ax: q.x + 50, ay: q.y }, 1 / 60);
  ok('重招才算：輕的不算、震地排到就算、蓄力要按住才算', !light && a > 0 && !b && q.brew > a, JSON.stringify([light, a, b, q.brew]));
}
{
  // 王第三段：血 30%，一招打完馬上接下一招、兩招休息一次；王沒有甲
  const lab = floor => { const S = start(), { G, W, Run } = S; Run.floor = floor; Run.boss = G.CFG.FLOORS[floor].boss[0]; goto(G, 'boss'); step(G, 1.5); Object.assign(W.players[0], { inv: 1e9, hp: 9999, maxhp: 9999 }); return S; };
  const { G, W } = lab(0), b = W.boss, B = G.BOSSES.mother, ev = []; W.onFx = e => { if (e.k === 'phase') ev.push(e.n); };
  ok('第 1 層的王沒有甲', !b.armor);
  b.hp = b.maxhp * 0.29; b.m = null; b.cd = 0; const seq = []; let was = null, rest = []; for (let i = 0; i < 60 * 25; i++) { step(G, 1 / 60); b.hp = b.maxhp * 0.29; if (b.m !== was) { if (b.m) seq.push([b.m.id, b.m.linked ? 1 : 0]); else rest.push(b.cd); was = b.m; } }
  ok('王血剩 30% 進第三段：兩招連著出才休息，休息少三成', b.phase === 3 && ev.join() === '3' && seq.length > 6 && seq.every(([, l], i) => l === i % 2) && rest.every(r => Math.abs(r - B.rest[1] * 0.7) < 0.001), JSON.stringify([ev, seq.slice(0, 6), rest[0]]));
  ok('每招第三段都排得出下一招', Object.values(G.BOSSES).every(K => Object.keys(K.moves).filter(id => K.moves[id].w).every(id => K.moves[K.link[id]] && K.link[id] !== id)));
  ok('第 2 層的王也沒有甲（改看暈條）', !lab(1).W.boss.armor);
}
{
  // 精英：巨角甲蟲假衝、屍巫瞬移完馬上射 5 發、孵化母蟲吐酸
  const ram = fake => { const S = eliteRoom(), { G, W } = S, p = W.players[0]; G.ENEMIES.horn.fake = fake; S.put(p, 1200, 500); p.inv = 999; const e = spawnAt(G, 'horn', 700, 500); Object.assign(e, { spawnT: 0, cd: 0 }); const L = []; for (let i = 0; i < 240 && e.st !== 'act'; i++) { S.run(1 / 60); if (L[L.length - 1] !== e.st) L.push(e.st); } return L.filter(s => s !== 'move').join('>'); };
  const real = ram(0), sham = ram(1); ok('巨角甲蟲假衝：瞄到一半停住、重新瞄，再真的衝', real === 'wind>act' && sham === 'wind>fake>wind>act', real + ' ／ ' + sham);
  { const S = eliteRoom(), { G, W } = S, p = W.players[0]; S.put(p, 1100, 500); p.inv = 999; const e = spawnAt(G, 'lich', 500, 500); Object.assign(e, { spawnT: 0, st: 'rec', t: 9 }); S.run(0.02); W.eb = []; let n = 0; for (let i = 0; i < 20; i++) { S.run(1 / 60); n = Math.max(n, W.eb.length); } ok('屍巫瞬移完馬上射 5 發扇形', n === 5, n); }   // 看射出那一刻有幾發：站在牆邊時有的馬上撞牆不見
  { const S = eliteRoom(), { G, W } = S, p = W.players[0], T = G.ENEMIES.brood; S.put(p, 1350, 500); p.inv = 999; const e = spawnAt(G, 'brood', 500, 500); Object.assign(e, { spawnT: 0, lay: 0 }); S.run(0.7); Object.assign(e, { lay: 99, nx: 99 }); let shots = 0, was = 0; S.run(G.ENEMIES.egg.hatch - T.spitAt - 0.5); const early = W.eb.length; for (let i = 0; i < 120; i++) { S.run(1 / 60); if (W.eb.length > was) shots += W.eb.length - was; was = W.eb.length; } ok('孵化母蟲：卵快孵出來時往玩家吐酸（一批卵一次）', !early && shots === T.spitN, `${early} ${shots}`); }
}
{
  // 連線（net.js、ui.js 的 Lobby 直接載進來，不真的連）：隊友的血量上限照房主的；3 秒沒收到東西算「沒有回應」；沒取名字用角色名
  const read = f => require('fs').readFileSync(require('path').join(__dirname, '..', 'js', f), 'utf8'), S = start(['blade', 'guard']), { G, W } = S;
  G.vm('var Fx = { add() {} }, addEventListener = () => {};'); G.vm(read('save.js')); G.vm('Save.d = Save.blank()'); G.vm(read('net.js')); G.vm(read('ui.js'));
  const Net = G.vm('Net'), Lobby = G.vm('Lobby'), q = W.players[1], old = q.maxhp;
  q.maxhp = old + 25; q.hp = 40; const snap = JSON.parse(JSON.stringify(G.vm('packSnap')([]))); q.maxhp = old; q.hp = 1; G.vm('applySnap')(snap);
  ok('快照帶血量上限：房主 +25，隊友跟著 +25', q.maxhp === old + 25 && q.hp === 40, `${old}→${q.maxhp}`);
  Net.role = 'client'; W.mode = 'fight'; const quiet = sec => { for (let i = 0; i < sec * 60; i++) Net.tick(1 / 60); return Net.away(); };
  const a = quiet(2.9), b = quiet(0.2); Net.onClientMsg({ t: 'lobby', list: [] }); const c = Net.away(); const f = quiet(10.2); Net.role = 'host'; const d = Net.away(); Net.role = 'client'; Net.quiet = 0; Net.gone = true; const g = Net.away(); Net.leave();
  ok('3 秒收不到房主：2.9 秒還不算、3.1 秒算、收到就消失；房主自己、離開後都不算', !a && b && !c && !d && Net.quiet === 0, [a, b, c, d].join());
  { const Run = G.vm('Run'), back = () => G.vm('comeBack')(q), p = W.players[0]; W.mode = 'fight'; W.room = null; Object.assign(q, { gone: true, down: true, hp: 0, go: { to: 1, t: 1 }, finS: { 9: {} }, finH: { 9: {} }, inv: 0 }); p.room = Run.rooms.find(r => r.id !== q.room).id; const m = G.vm('roomMid')(Run.rooms[p.room]); p.x = m.x; p.y = m.y; const at = back();
    ok('斷線接回來：站到隊友那間、旁邊，倒地還是倒地，無敵照救起來那個，舊的編號清掉', !q.gone && q.down && q.hp === 0 && !q.go && q.room === p.room && Math.hypot(q.x - p.x, q.y - p.y) < 50 && q.inv === G.CFG.REVIVE.inv && !q.finS && !q.finH && at.ps[2][0] === Math.round(q.x), [q.room, p.room, q.inv].join()); q.down = false;
    Net.seats = { 2: 'abc' }; ok('位子碼：對得上才是那個人；沒帶、亂寫、空的都不是', Net.seatOf({ key: 'abc' }) === 2 && !Net.seatOf() && !Net.seatOf({ key: 'x' }) && !Net.seatOf({ key: '' }) && !Net.seatOf({ key: ['abc'] })); Net.seats = {}; }
  const names = L => { Lobby.list = []; L.forEach(([slot, n, ch]) => Lobby.set(slot, n, ch)); return Lobby.roster().map(e => e.name).join(); };
  ok('沒取名字用角色名，同角色加 1P、2P，取了名字照自己的', names([[1, '', 'blade'], [2, '', 'guard']]) === '竊影者,守墓騎士' && names([[1, '', 'blade'], [2, '', 'blade']]) === '竊影者 1P,竊影者 2P' && names([[1, '阿明', 'blade'], [2, '', 'blade']]) === '阿明,竊影者', names([[1, '', 'blade'], [2, '', 'blade']]));
}
console.log(bad ? `沒過 ${bad} 項` : '全部通過');
process.exit(bad ? 1 : 0);
