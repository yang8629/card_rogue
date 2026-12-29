// DECKSTRIKE · table.js：賭桌的位置和時間（模擬、畫面都用；不碰狀態）。一人一桌，三個骷髏頭換 5 次位置，越後面越快
//   一桌的狀態 room.bets[slot] = { bet 'gold'|'blood', at 開始的 W.t, gem 寶石在第幾個骷髏頭（0～2，也是一開始的位置）, seq [[0,1],…] 哪兩個位置互換, pick null|指第幾個位置, end 指的 W.t }
'use strict';
const TBL = {
  bets: ['gold', 'blood'], gap: 250, row: 230 + 55, side: 40, reach: [92, 90],   // gap、row 桌子隔多遠（世界）；side 骷髏頭隔幾格；reach 站在桌前左右、往下多近算
  half: 82, r: 16,       // 擋路：左右各多寬、圓多大（桌子前緣往上）
  show: 1.1, drop: 0.25, wait: 0.1, dur: [0.62, 0.52, 0.42, 0.34, 0.27], rest: 0.09,   // 看寶石、蓋下去、停一下、每次換幾秒、換完停多久
  lift: 25, back: 25,    // 骷髏頭抬多高（格）；還沒押的時候三個靠在一起，隔幾格
};
TBL.mix = TBL.show + TBL.drop + TBL.wait; TBL.all = TBL.mix + TBL.dur.reduce((a, d) => a + d + TBL.rest, 0);   // 開始換、可以指
// 桌子前緣的正中間（世界座標）：一排最多 2 桌（再多會跑到小地圖底下），一個人在正中間
function tblSpot(room, slot) {
  const L = Run.order, i = Math.max(0, L.indexOf(slot)), n = L.length, r = i >> 1, m = Math.min(2, n - r * 2), c = roomMid(room);
  return { x: c.x + ((i & 1) - (m - 1) / 2) * TBL.gap, y: c.y + (r - (Math.ceil(n / 2) - 1) / 2) * TBL.row };
}
// 擋路的圓（桌子前緣往上）；人數、房間沒變就不重算
const TBL_SOLID = { key: '', L: [] };
function tblSolid(room) {
  const key = Run.floor + '|' + room.id + '|' + room.gx + ',' + room.gy + '|' + Run.order.join(); if (TBL_SOLID.key === key) return TBL_SOLID.L; const L = [], n = Math.ceil((TBL.half - TBL.r) * 2 / TBL.r);
  for (const s of Run.order) { const v = tblSpot(room, s); for (let i = 0; i <= n; i++) L.push([v.x - TBL.half + TBL.r + (TBL.half - TBL.r) * 2 * i / n, v.y - TBL.r, TBL.r]); }
  return Object.assign(TBL_SOLID, { key, L }).L;
}
const tblBet = (room, slot) => (room.bets || {})[slot] || null;
const tblNear = (p, room) => { const v = tblSpot(room, p.slot); return Math.abs(p.x - v.x) < TBL.reach[0] && p.y > v.y - 6 && p.y < v.y + TBL.reach[1]; };
const tblCanPick = b => !!b && b.pick == null && W.t >= b.at + TBL.all;
// 站在自己桌前的第幾個：還沒押 0 金幣、1 血；可以指 0～2；其他時候 -1
function tblSel(p, room) {
  if (!tblNear(p, room)) return -1; const b = tblBet(room, p.slot), d = (p.x - tblSpot(room, p.slot).x) * CFG.VIEW.worldPx;
  return !b ? (d < 0 ? 0 : 1) : tblCanPick(b) ? clamp(Math.round(d / TBL.side) + 1, 0, 2) : -1;
}
// 換了 n 次之後：第幾個位置是哪個骷髏頭
const tblOrder = (seq, n) => { const pos = [0, 1, 2]; for (const [a, b] of seq.slice(0, n)) [pos[a], pos[b]] = [pos[b], pos[a]]; return pos; };
const tblEnd = b => tblOrder(b.seq, b.seq.length).indexOf(b.gem);   // 寶石最後在第幾個位置
// 三個骷髏頭現在在哪：x、y 桌面上的偏移，up 抬多高（格），go 正在往哪邊換
function tblSkulls(b) {
  const S = [0, 1, 2].map(i => ({ i, x: (i - 1) * TBL.side, y: 0, up: 0, go: 0 })); if (!b) { for (const s of S) { s.x = (s.i - 1) * TBL.back; s.y = -10; } return S; }
  let t = W.t - b.at;
  if (t < TBL.mix) { const k = clamp(t / 0.3, 0, 1), d = clamp((t - TBL.show) / TBL.drop, 0, 1); for (const s of S) { s.x = (s.i - 1) * (TBL.back + (TBL.side - TBL.back) * k); s.y = -10 * (1 - k); } S[b.gem].up = Math.round(TBL.lift * clamp((t - 0.1) / 0.2, 0, 1) * (1 - d * d)); return S; }
  t -= TBL.mix; let n = 0; while (n < b.seq.length && t >= TBL.dur[n] + TBL.rest) t -= TBL.dur[n++] + TBL.rest;
  const pos = tblOrder(b.seq, n); pos.forEach((i, at) => { S[i].x = (at - 1) * TBL.side; });
  if (n < b.seq.length) { const [p, q] = b.seq[n].slice().sort(), k = clamp(t / TBL.dur[n], 0, 1), e = k * k * (3 - 2 * k), a = Math.sin(Math.PI * e) * (4 + 2 * (q - p)), P = S[pos[p]], Q = S[pos[q]], L = (q - p) * TBL.side * e; P.x += L; Q.x -= L; P.y = a; Q.y = -a; if (k < 1) { P.go = 1; Q.go = -1; } }
  if (b.pick != null) { const u = W.t - b.end, at = tblOrder(b.seq, b.seq.length); S[at[b.pick]].up = Math.round(TBL.lift * clamp(u / 0.14, 0, 1)); if (at[b.pick] !== b.gem) S[b.gem].up = Math.round(TBL.lift * clamp((u - 0.55) / 0.2, 0, 1)); }
  return S;
}
