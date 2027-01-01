// DECKSTRIKE · terrain.js：房間的形狀（格子）、房間之間的通路、照格子擋路
//   每間房佔地圖上的一格（A.w × A.h），房間本身照房型樣板（ROOM_SHAPES）在格子裡畫出不規則的地板；
//   房間之間（RUN.hall 那段空隙）挖一條通路接起來。整層的格子由 Run.rooms 的 shape／fx／fy／seed 算出來，
//   每台電腦自己算（同一份種子算出同一張圖），不用傳
'use strict';

const MT = CFG.MAP.tile;
// 房型樣板：格子座標（一間 40×25 格，每格 MAP.tile）。parts 疊出地板（rect 左上右下、ell 中心和半徑）、pillars 障礙位 [格x, 格y]（放什麼見 obstaclesOf）、grand 障礙位固定放王房大柱、
//   fires 火盆的位置（精英、王房）、rough 邊緣要不要崩得一階一階、ring 地上畫儀式圈；正中間一定空著（房間的東西、往下一層的洞放這裡）
const ROOM_SHAPES = {
  hall: { parts: [['rect', 3, 2, 37, 23]], pillars: [[9.5, 7.5], [30.5, 7.5], [9.5, 17.5], [30.5, 17.5], [15.5, 4.5], [24.5, 20.5]], rough: 1 },
  train: { parts: [['rect', 3, 2, 37, 23]], pillars: [], rough: 1 },   // 訓練場：空的
  hut: { parts: [['rect', 7, 6, 33, 18]], pillars: [] },   // 小屋：一個畫面大，牆是直的（擋路的東西 hut.js hutSolid）
  throne: { parts: [['rect', 2, 1, 38, 24], ['rect', 1, 3, 39, 22]], rough: 1, pillars: CFG.PILLARS.map(([x, y]) => [x / MT, y / MT]), grand: 1, fires: [[2.5, 2.5], [37.5, 2.5], [2.5, 22.5], [37.5, 22.5]] },
  cross: { parts: [['rect', 13, 1, 27, 24], ['rect', 2, 7, 38, 18]], pillars: [[16.5, 9.5], [23.5, 9.5], [16.5, 15.5], [23.5, 15.5]], rough: 1 },
  ell: { parts: [['rect', 3, 2, 23, 23], ['rect', 3, 12, 37, 23]], pillars: [[29.5, 17.5]], rough: 1 },
  round: { parts: [['ell', 20, 12.5, 17, 11.5]], pillars: [[12, 7.5], [28, 7.5], [12, 17.5], [28, 17.5]], rough: 1 },
  long: { parts: [['rect', 2, 7, 38, 18], ['rect', 8, 3, 15, 7], ['rect', 25, 18, 32, 22]], pillars: [[9.5, 9.5], [30.5, 9.5], [9.5, 15.5], [30.5, 15.5]], rough: 1 },
  grove: { parts: [['rect', 3, 2, 37, 23]], pillars: [7, 13, 27, 33].flatMap(x => [6, 12.5, 19].map(y => [x, y])).filter(([x, y]) => !(y === 12.5 && (x === 7 || x === 33))), rough: 1 },   // 中間那排最外面兩根會擋在東西兩邊的通路口
  twin: { parts: [['rect', 2, 3, 17, 22], ['rect', 23, 3, 38, 22], ['rect', 15, 9, 25, 17]], pillars: [[9.5, 8.5], [30.5, 16.5]], rough: 1 },
  cave: { parts: [['ell', 12, 10, 10, 7.5], ['ell', 28, 14.5, 10.5, 8], ['ell', 20, 12.5, 7, 6]], pillars: [], rough: 1 },
  // 精英房：圓形的祭壇場，地上一圈刻紋、四周紅火盆
  arena: { parts: [['ell', 20, 12.5, 15.5, 11]], grand: 1, pillars: [[14, 9.5], [26, 9.5], [14, 15.5], [26, 15.5]], fires: [[9, 5.5], [31, 5.5], [9, 19.5], [31, 19.5]], ring: 1 },
  nook: { small: 1, parts: [['rect', 13, 7, 27, 18]], pillars: [], rough: 1 },
  // 小房間（寶箱、商店、休息、融合台：只有一樣東西，不用大格）
  den: { small: 1, parts: [['ell', 20, 12.5, 9, 6.5]], pillars: [], rough: 1 },
  alcove: { small: 1, parts: [['rect', 12, 8, 28, 17], ['rect', 14, 6, 26, 19]], pillars: [], rough: 1 },
  // 大長方形（戰鬥）：幾乎整格都是地板
  vast: { parts: [['rect', 1, 1, 39, 24]], pillars: [[10.5, 7.5], [29.5, 7.5], [10.5, 17.5], [29.5, 17.5], [15.5, 4.5], [24.5, 20.5]], rough: 1 },
};
// 沒指定房型的種類從這幾種抽
const ROOM_SHAPE_POOL = ['hall', 'cross', 'ell', 'round', 'long', 'grove', 'twin', 'cave', 'vast', 'vast'];
// 一個 mulberry32：同一個種子每台電腦抽出一樣的數字
function seeded(s) { let a = s >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// 房間自己的格子（0 石頭、1 地板），照樣板畫、翻面、邊緣崩一階一階
function roomGrid(room) {
  const S = ROOM_SHAPES[room.shape] || ROOM_SHAPES.hall, CW = A.w / MT, CH = A.h / MT, g = new Uint8Array(CW * CH), rnd = seeded(room.seed || 1);
  const fl = (i, j) => [room.fx ? CW - 1 - i : i, room.fy ? CH - 1 - j : j];
  for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) {
    const [u, v] = fl(i, j), x = u + 0.5, y = v + 0.5;
    if (S.parts.some(([k, a, b, c, d]) => (k === 'rect' ? x >= a && x <= c && y >= b && y <= d : ((x - a) / c) ** 2 + ((y - b) / d) ** 2 <= 1))) g[j * CW + i] = 1;
  }
  const keep = (i, j) => Math.abs(i + 0.5 - CW / 2) < 4 && Math.abs(j + 0.5 - CH / 2) < 4 || pillarsOf(room).some(([x, y, r]) => Math.hypot((i + 0.5) * MT - x, (j + 0.5) * MT - y) < r + MT * 1.5);
  if (S.rough) {
    // 邊緣崩一階一階：地板邊上咬掉幾格、石頭邊上凸出幾格（中間、柱子旁、門的那條線不動）
    const at = (i, j) => (i < 0 || j < 0 || i >= CW || j >= CH ? 0 : g[j * CW + i]);
    const edge = [];
    for (let j = 1; j < CH - 1; j++) for (let i = 1; i < CW - 1; i++) {
      const n = at(i - 1, j) + at(i + 1, j) + at(i, j - 1) + at(i, j + 1), door = Math.abs(i + 0.5 - CW / 2) < 3 || Math.abs(j + 0.5 - CH / 2) < 3;
      if (keep(i, j) || door) continue;
      if (g[j * CW + i] && n < 4 && rnd() < CFG.MAP.bite) edge.push([i, j, 0]);
      else if (!g[j * CW + i] && n > 0 && rnd() < CFG.MAP.bump) edge.push([i, j, 1]);
    }
    for (const [i, j, v] of edge) g[j * CW + i] = v;
  }
  return g;
}
// 障礙物：foot 擋路的圓 [x, y, 半徑]（照底座；石棺、墓碑群是橫的，兩個圓並排），跟圖的錨點同一點；圖在 render.js OBS_ART
const OBSTACLES = {
  broken: { foot: [[0, 0, 28]] },   // 斷柱
  coffin: { foot: [[-15, 0, 16], [15, 0, 16]] },   // 石棺
  stones: { foot: [[-14, 0, 15], [14, 0, 15]] },   // 墓碑群
  pile: { foot: [[0, 0, 20]] },   // 骨堆（第 2 層畫成蟲卵堆）
  grand: { foot: [[0, 0, 36]] },   // 王房大柱
};
const OBS_POOL = ['broken', 'broken', 'coffin', 'stones', 'pile'];
// 房間裡的障礙物（房間自己的座標，像素）：每個障礙位照種子抽一種、同一間不全部一樣，拿掉 0～1 個、各挪 ±1 格；grand 的房間位置固定
//   用自己的種子（不吃 roomGrid 的亂數），各台電腦算一樣、不用傳
function obstaclesOf(room) {
  if (room.kind === 'table') return [];   // 賭桌：中間都是桌子
  const S = ROOM_SHAPES[room.shape] || ROOM_SHAPES.hall, rnd = seeded((room.seed || 1) * 7 + 3), pick = () => OBS_POOL[Math.floor(rnd() * OBS_POOL.length)];
  const L = S.pillars.map(([x, y]) => ({ x: (room.fx ? A.w / MT - x : x) * MT, y: (room.fy ? A.h / MT - y : y) * MT, kind: S.grand ? 'grand' : pick() }));
  if (S.grand) return L;
  if (L.length > 1 && rnd() < 0.5) L.splice(Math.floor(rnd() * L.length), 1);
  if (L.length > 1 && L.every(o => o.kind === L[0].kind)) L[L.length - 1].kind = OBS_POOL.find(k => k !== L[0].kind);   // 拿掉之後才檢查：剩兩個也不會一樣
  for (const o of L) { o.x += (Math.floor(rnd() * 3) - 1) * MT; o.y += (Math.floor(rnd() * 3) - 1) * MT; }
  return L;
}
const pillarsOf = room => obstaclesOf(room).flatMap((o, i) => OBSTACLES[o.kind].foot.map(([dx, dy, r]) => [o.x + dx, o.y + dy, r, i]));   // 第 4 欄：第幾個障礙物（碎掉照這個）
// 還擋路的圓：碎掉的障礙物（room.broke，房主記、跟著 Run 同步）不算
function pillarsIn(room) { if (room && room.kind === 'hut') return hutSolid(); if (room && room.kind === 'table') return tblSolid(room); const P = (room && terrain().pil[room.id]) || [], b = room && room.broke; return b && b.length ? P.filter(c => !b.includes(c[3])) : P; }
const brokeN = room => (room.broke || []).length;
const firesOf = room => ((ROOM_SHAPES[room.shape] || {}).fires || []).map(([x, y]) => [(room.fx ? A.w / MT - x : x) * MT, (room.fy ? A.h / MT - y : y) * MT]);

// 通路的形狀（CFG.MAP.passKinds 抽，密室那條固定 corridor）：par 先用種子抽好參數；at(u, t, N, par) 回傳第 t 格（u＝t/N，0～1 從這間到隔壁）
//   哪幾段是空的 [[lo, hi]…]（以門的中線為 0、單位格子）。兩端（u＝0、1）一定要蓋到中線，接得上房間；wide＝比小房間還寬，兩頭有小房間（small）就不抽
const PASS_SHAPES = {
  corridor: { par: r => ({ hw: r() < 0.5 ? 1.5 : 2 }), at: (u, t, N, p) => [[-p.hw, p.hw]] },   // 窄窄一條
  breach: { wide: 1, par: r => ({ hw: 4.5 + r(), n: Math.floor(r() * 1e4) }), at: (u, t, N, p) => [[-p.hw - wob(p.n, t), p.hw + wob(p.n + 7, t)]] },   // 牆整片崩開：很寬、邊緣坑坑疤疤
  cave: { par: r => ({ hw: 1.5, bulge: 3 + r() * 1.5, n: Math.floor(r() * 1e4), side: r() < 0.5 ? -1 : 1 }),   // 中間鼓成一個小洞穴（往一邊偏）
    at: (u, t, N, p) => { const b = p.bulge * Math.sin(Math.PI * u) ** 1.5; return [[-p.hw - b * (p.side < 0 ? 1.3 : 0.7) - wob(p.n, t), p.hw + b * (p.side > 0 ? 1.3 : 0.7) + wob(p.n + 3, t)]]; } },
  snake: { par: r => ({ hw: 2, amp: 2.5 + r(), side: r() < 0.5 ? -1 : 1 }),   // 彎成 S 形：看不到對面
    at: (u, t, N, p) => { const f = x => p.side * Math.min(p.amp, N / 3.5) * Math.sin(2 * Math.PI * x), a = f(u), b = f(Math.max(0, t - 1) / N); return [[Math.min(a, b) - p.hw, Math.max(a, b) + p.hw]]; } },
  twin: { wide: 1, par: r => ({ hw: 4, rock: 1 + r() * 0.6 }),   // 中間一塊大石頭把路分成兩條
    at: (u, t, N, p) => (u > 0.2 && u < 0.8 ? [[-p.hw, -p.rock], [p.rock, p.hw]] : [[-p.hw, p.hw]]) },
  funnel: { wide: 1, par: r => ({ a: r() < 0.5 ? 1.5 : 5, b: 0 }), at: (u, t, N, p) => { const hw = p.a < 3 ? 1.5 + 3.5 * u : 5 - 3.5 * u; return [[-hw, hw]]; } },   // 一頭窄一頭寬
};
// 邊緣的坑坑疤疤：每格 0～1 格
const wob = (n, t) => Math.floor(((Math.imul(n * 7919 + t * 104729, 2654435761) >>> 0) % 1000) / 500);
function pickPass(rnd, small) {
  const K = Object.entries(CFG.MAP.passKinds).filter(([k]) => !(small && PASS_SHAPES[k].wide)), tot = K.reduce((a, [, w]) => a + w, 0);
  let x = rnd() * tot;
  for (const [k, w] of K) if ((x -= w) < 0) return k;
  return 'corridor';
}
// 整層的格子：0 石頭、1 房間地板、2 通路；pas 記通路的格子屬於哪一條（密室那條整條打開前算石頭：只關空隙那段的話，小房型會露出一截通到裂縫的死巷）
//   通路：兩間相鄰的房間之間，從這間的地板挖到隔壁的地板；形狀（PASS_SHAPES）、樣子（style）照兩間的種子抽
let TERR = null;
function terrain() {
  if (TERR && TERR.rooms === Run.rooms) return TERR;
  const CW = A.w / MT, CH = A.h / MT, PX = (A.w + RN.hall) / MT, PY = (A.h + RN.hall) / MT, R = Run.rooms;
  const gx0 = Math.min(0, ...R.map(r => r.gx)), gy0 = Math.min(0, ...R.map(r => r.gy)), gx1 = Math.max(0, ...R.map(r => r.gx)), gy1 = Math.max(0, ...R.map(r => r.gy));
  const W0 = (gx1 - gx0 + 1) * PX, H0 = (gy1 - gy0 + 1) * PY, g = new Uint8Array(W0 * H0), pas = new Int16Array(W0 * H0).fill(-1), base = new Uint8Array(W0 * H0);
  const ox = gx0 * PX, oy = gy0 * PY, idx = (i, j) => (j - oy) * W0 + (i - ox);
  for (const r of R) {
    const rg = roomGrid(r), bi = r.gx * PX, bj = r.gy * PY;
    for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) if (rg[j * CW + i]) { g[idx(bi + i, bj + j)] = 1; base[idx(bi + i, bj + j)] = 1; }
  }
  const ps = [];
  for (const r of R) for (const d of ['e', 's']) {
    const nb = r.doors[d] != null ? R[r.doors[d]] : null;
    if (!nb) continue;
    const rnd = seeded((Math.min(r.seed, nb.seed) * 31 + Math.max(r.seed, nb.seed)) >>> 0);
    const gate = r.hidden === d ? r.id : nb.hidden === OPP[d] ? nb.id : null, id = ps.length;
    const small = [r, nb].some(x => (ROOM_SHAPES[x.shape] || {}).small), kind = gate != null ? 'corridor' : pickPass(rnd, small), P = PASS_SHAPES[kind], par = P.par(rnd);
    ps.push({ a: r.id, b: nb.id, d, gate, kind, style: CFG.MAP.passStyles[Math.floor(rnd() * CFG.MAP.passStyles.length)] });
    const horiz = d === 'e', L = horiz ? PX - CW : PY - CH, C = horiz ? r.gy * PY + CH / 2 : r.gx * PX + CW / 2;   // C：門的中線（橫向的格子座標）
    const s0 = horiz ? r.gx * PX + CW : r.gy * PY + CH;   // 兩間中間那段空隙從第幾格開始
    const mid = s => (horiz ? base[idx(s, Math.floor(C))] : base[idx(Math.floor(C), s)]);
    // 整條通路的長度：從這間中線上最後一格地板，到隔壁中線上第一格地板（房型越小、通路越長）
    let sA = s0 - 1, sB = s0 + L;
    while (sA > s0 - (horiz ? CW : CH) && !mid(sA)) sA--;
    while (sB < s0 + L + (horiz ? CW : CH) && !mid(sB)) sB++;
    sA--; sB++;   // 多挖進地板一格，接口才不會只碰到一個角
    if (gate != null) { const s = (gate === r.id ? sA + 2 : sB - 1) * MT, c = C * MT; ps[id].crack = horiz ? { x: s, y: c } : { x: c, y: s }; }   // 裂縫：藏密室的那間，通路碰到牆的地方
    const N = sB - sA;
    for (let t = 0; t <= N; t++) {
      const sx = sA + t, gap = sx >= s0 && sx < s0 + L;
      for (const [lo, hi] of P.at(t / N, t, N, par)) for (let k = Math.ceil(C + lo - 0.5); k + 0.5 < C + hi; k++) {
        const [i, j] = horiz ? [sx, k] : [k, sx], q = idx(i, j);
        const was = g[q];
        if (!was) g[q] = 2;
        if (gap || (gate != null && !was)) pas[q] = id;
      }
    }
  }
  // 只有一格高、上下都是地板的石頭（房間崩口、通路挖完剩下的）會畫成浮在地上的一小截牆：改成地板
  for (let b = 1; b < H0 - 1; b++) for (let a = 0; a < W0; a++) { const q = b * W0 + a; if (!g[q] && g[q - W0] && g[q + W0] && pas[q - W0] < 0 && pas[q + W0] < 0) g[q] = 1; }
  const pil = {};
  const obs = {};   // 畫圖用（哪一種、錨點）；pil 是擋路的圓
  for (const r of R) { const o = roomOrg(r); obs[r.id] = obstaclesOf(r).map(b => ({ x: b.x + o.x, y: b.y + o.y, kind: b.kind })); pil[r.id] = pillarsOf(r).map(([x, y, rr, i]) => [x + o.x, y + o.y, rr, i]); }
  TERR = { rooms: R, g, pas, ps, W: W0, H: H0, ox, oy, pil, obs, flow: {}, spots: {} };
  return TERR;
}
// 裂牆的位置（世界座標）：room 是藏密室的那間
function crackPos(room) { return terrain().ps.find(p => p.gate === room.id).crack; }
// 房間在原地被改了（測試搬房間、換房型）要重算
const terrainReset = () => { TERR = null; };
// 這一格能不能走（世界座標 → 格子）：石頭、還沒打開的密室通路都不行
function tileOpen(i, j) {
  const T = terrain(), a = i - T.ox, b = j - T.oy;
  if (a < 0 || b < 0 || a >= T.W || b >= T.H) return false;
  const k = b * T.W + a;
  if (!T.g[k]) return false;
  const p = T.pas[k];
  return p < 0 || T.ps[p].gate == null || !!Run.rooms[T.ps[p].gate].revealed;
}
const floorAt = (x, y) => tileOpen(Math.floor(x / MT), Math.floor(y / MT));
// 從 (x, y) 往 a 走多遠會碰到石頭牆或還沒碎的障礙物（最多 max）：只看中心線，擦邊算過得去；墓碑不算（玩家的直線招用，自己隊伍的墓碑不擋）
function rayLen(room, x, y, a, max) {
  const dx = Math.cos(a), dy = Math.sin(a);
  let L = max;
  for (const [px, py, r] of pillarsIn(room)) {
    const b = (px - x) * dx + (py - y) * dy, c = (px - x) ** 2 + (py - y) ** 2 - r * r, q = b * b - c;
    if (c > 0 && b > 0 && q > 0) L = Math.min(L, b - Math.sqrt(q));
  }
  // 一格一格走過去（腳下那一格不看：貼著牆站時中心會落在石頭格裡）
  let i = Math.floor(x / MT), j = Math.floor(y / MT);
  const si = dx > 0 ? 1 : -1, sj = dy > 0 ? 1 : -1, ti = Math.abs(MT / dx), tj = Math.abs(MT / dy);
  let ni = dx ? ((i + (dx > 0)) * MT - x) / dx : Infinity, nj = dy ? ((j + (dy > 0)) * MT - y) / dy : Infinity;
  for (let t = Math.min(ni, nj); t < L; t = Math.min(ni, nj)) {
    if (ni < nj) { i += si; ni += ti; } else { j += sj; nj += tj; }
    if (!tileOpen(i, j)) return t;
  }
  return L;
}
// 圓（x, y, r）碰到石頭格的最深那一格：回傳要往哪推多少（沒碰到回傳 null）
function tilePush(x, y, r) {
  let best = null;
  for (let j = Math.floor((y - r) / MT); j <= Math.floor((y + r) / MT); j++) for (let i = Math.floor((x - r) / MT); i <= Math.floor((x + r) / MT); i++) {
    if (tileOpen(i, j)) continue;
    const cx = clamp(x, i * MT, i * MT + MT), cy = clamp(y, j * MT, j * MT + MT), dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
    let push;
    if (d > 0.001) { if (d >= r) continue; push = { x: dx / d * (r - d + 0.01), y: dy / d * (r - d + 0.01), depth: r - d }; }   // 多推 0.01：剛好貼牆會留浮點誤差的重疊，下一幀又推不出來
    else {   // 圓心在石頭裡：往最近、隔壁是地板的那一邊推出去（不看隔壁會推進更深的石頭，來回推不出來）
      const all = [[i * MT - x - r - 0.01, 0, i - 1, j], [i * MT + MT - x + r + 0.01, 0, i + 1, j], [0, j * MT - y - r - 0.01, i, j - 1], [0, j * MT + MT - y + r + 0.01, i, j + 1]], open = all.filter(o => tileOpen(o[2], o[3]));
      const out = (open.length ? open : all).sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]))[0];
      push = { x: out[0], y: out[1], depth: r + MT };
    }
    if (!best || push.depth > best.depth) best = push;
  }
  return best;
}
const tileHit = (x, y, r) => !!tilePush(x, y, r);
// 把一個圓推出石頭（碰到牆就貼著牆）；推不出來（整個卡在石頭裡）回傳 false
function pushOffRock(o, r) {
  for (let n = 0; n < 6; n++) { const q = tilePush(o.x, o.y, r); if (!q) return true; o.x += q.x; o.y += q.y; }
  const q = tilePush(o.x, o.y, r);
  return !q || q.depth < 1;   // 卡在兩個石頭角中間會上下鋸齒、收得慢：剩不到 1 的重疊下一幀再推，不算推不出來
}
// 這間裡離 (x, y) 最近、站得下半徑 r 的地方（格子中心）；完全找不到就回傳房間中間
//   boxes（世界座標 [x0, y0, x1, y1] 的清單）：只找這些範圍裡的格子，給站在走道上的人用（不然會挑到門內）
function nearestFloor(room, x, y, r, boxes) {
  const o = roomOrg(room), i0 = Math.floor(x / MT), j0 = Math.floor(y / MT);
  for (let ring = 0; ring < 30; ring++) {
    let best = null, bd = Infinity;
    for (let j = j0 - ring; j <= j0 + ring; j++) for (let i = i0 - ring; i <= i0 + ring; i++) {
      if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) !== ring) continue;
      const cx = i * MT + MT / 2, cy = j * MT + MT / 2;
      if ((boxes ? !boxes.some(q => cx >= q[0] && cx <= q[2] && cy >= q[1] && cy <= q[3]) : cx < o.x || cy < o.y || cx > o.x + A.w || cy > o.y + A.h) || tileHit(cx, cy, Math.min(r, MT * 0.9))) continue;
      const d = Math.hypot(cx - x, cy - y);
      if (d < bd) { bd = d; best = { x: cx, y: cy }; }
    }
    if (best) return best;
  }
  return roomMid(room);
}
// 夾在房間的地板上（離牆至少 pad）：先夾進房間那一格，再推出石頭
//   back（上一幀的位置）：推不出來就退回那裡（大隻的怪擠不進一格寬的凹口），不搬到格子中間
function keepOnFloor(room, p, pad, back) {
  if (!room || !room.shape) return p;
  const r = Math.max(4, Math.min(pad, MT * 1.5)), o = roomOrg(room);
  if (!tileHit(p.x, p.y, r)) return p;
  const q = { x: p.x, y: p.y };
  if (pushOffRock(q, r) && q.x >= o.x && q.y >= o.y && q.x <= o.x + A.w && q.y <= o.y + A.h) return q;
  if (back && !tileHit(back.x, back.y, r - 1)) return { x: back.x, y: back.y };
  return nearestFloor(room, p.x, p.y, r);
}
// 這間裡站得下的地方（離牆至少一格半）：怪生出來、王跳的落點從這裡挑
function roomSpots(room) {
  const T = terrain();
  const key = room.id + ':' + brokeN(room);
  if (T.spots[key]) return T.spots[key];
  const o = roomOrg(room), out = [];
  for (let y = o.y + MT; y < o.y + A.h - MT; y += MT) for (let x = o.x + MT; x < o.x + A.w - MT; x += MT) {
    const c = { x: x + MT / 2, y: y + MT / 2 };
    if (!tileHit(c.x, c.y, MT * 1.2) && !pillarsIn(room).some(([px, py, pr]) => Math.hypot(c.x - px, c.y - py) < pr + 30)) out.push(c);
  }
  return (T.spots[key] = out.length ? out : [roomMid(room)]);
}

// 怪繞路：直直走會撞牆時，照「離目標幾步」的地圖（從目標那格往外一格一格數）挑下一格
//   只算打架那間；目標換了一格才重算
function flowTo(room, tx, ty) {
  const T = terrain(), o = roomOrg(room), CW = A.w / MT, CH = A.h / MT, ti = Math.floor((tx - o.x) / MT), tj = Math.floor((ty - o.y) / MT), key = room.id + ':' + ti + ',' + tj + ':' + brokeN(room) + ':' + (room.revealed || 0), P = pillarsIn(room);
  if (T.flow[key]) return T.flow[key];
  const D = new Int16Array(CW * CH).fill(-1), ok = (i, j) => i >= 0 && j >= 0 && i < CW && j < CH && tileOpen(Math.floor(o.x / MT) + i, Math.floor(o.y / MT) + j) &&
    !P.some(([px, py, pr]) => Math.hypot(o.x + (i + 0.5) * MT - px, o.y + (j + 0.5) * MT - py) < pr + 8);
  const q = [];
  if (ok(ti, tj)) { D[tj * CW + ti] = 0; q.push([ti, tj]); }
  for (let h = 0; h < q.length; h++) {
    const [i, j] = q[h];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + dx, b = j + dy; if (ok(a, b) && D[b * CW + a] < 0) { D[b * CW + a] = D[j * CW + i] + 1; q.push([a, b]); } }
  }
  const keys = Object.keys(T.flow);
  if (keys.length > 24) delete T.flow[keys[0]];
  return (T.flow[key] = { D, CW, CH, o });
}
// 從 e 到 (tx, ty) 中間有沒有石頭、柱子擋著；r＝過去的東西多大（走路用身體，子彈用子彈）
function clearLine(e, room, tx, ty, r) {
  const n = Math.ceil(Math.hypot(tx - e.x, ty - e.y) / 20), P = pillarsIn(room);
  for (let k = 1; k <= n; k++) { const x = e.x + (tx - e.x) * k / n, y = e.y + (ty - e.y) * k / n; if (tileHit(x, y, r) || P.some(([px, py, pr]) => Math.hypot(x - px, y - py) < pr + r)) return false; }
  return true;
}
// 往目標走的方向：看得到目標（中間沒有石頭、柱子）就直走，看不到就照 flowTo 走到隔壁比較近的那一格
function pathAngle(e, room, tx, ty) {
  const a = Math.atan2(ty - e.y, tx - e.x);
  if (clearLine(e, room, tx, ty, e.r * 0.8)) return a;
  const F = flowTo(room, tx, ty), i = Math.floor((e.x - F.o.x) / MT), j = Math.floor((e.y - F.o.y) / MT), at = (u, v) => (u >= 0 && v >= 0 && u < F.CW && v < F.CH ? F.D[v * F.CW + u] : -1);
  let best = null, bv = at(i, j) < 0 ? 1e9 : at(i, j);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const v = at(i + dx, j + dy);
    if (v < 0 || v >= bv || (dx && dy && (at(i + dx, j) < 0 || at(i, j + dy) < 0))) continue;
    bv = v; best = [i + dx, j + dy];
  }
  return best ? Math.atan2(F.o.y + (best[1] + 0.5) * MT - e.y, F.o.x + (best[0] + 0.5) * MT - e.x) : a;
}
