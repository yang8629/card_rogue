// 電腦玩家打一整局（工廠 → 兩波小怪 → 工廠 → 蟲母），抓程式錯誤、看大概打多久
//   工廠：電腦拿第一個獎勵、隨便放在自己的線上、有錢就修；戰鬥中隨機超載
//   node smoke.js [--n=5] [--team=blade,alch]
//   電腦不太會躲，真人應該比較強；這裡只看「跑得完、數字合理」
'use strict';
const { loadGame } = require('./load');
const args = Object.fromEntries(process.argv.slice(2).map(a => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v === undefined ? true : v]; }));
const N = Number(args.n || 5), TEAM = String(args.team || 'blade,alch,guard').split(','), DT = 1 / 60;

function bot(G, p, b, t) {
  const { W, CHARS } = G, C = CHARS[p.char];
  const inp = { mx: 0, my: 0, dash: false, lmb: false, rmb: false, aim: p.aim, ax: p.x, ay: p.y };
  if (p.down) return inp;
  const es = G.allEnemies();
  if (!es.length) { inp.mx = (G.CFG.ARENA.w / 2 - p.x) / 300; inp.my = (G.CFG.ARENA.h / 2 - p.y) / 300; return inp; }
  let e = es[0], bd = Infinity;
  for (const x of es) { const d = G.dist(x, p); if (d < bd) { bd = d; e = x; } }
  const a = G.angTo(p, e); inp.aim = a; inp.ax = e.x; inp.ay = e.y;
  const want = p.char === 'alch' ? 300 : 50 + e.r;
  const radial = bd > want + 20 ? 1 : bd < want - 40 ? -1 : 0;
  inp.mx = Math.cos(a) * radial + Math.cos(a + Math.PI / 2) * b.side * 0.5; inp.my = Math.sin(a) * radial + Math.sin(a + Math.PI / 2) * b.side * 0.5;
  if (Math.random() < 0.005) b.side *= -1;
  inp.lmb = bd < (p.char === 'alch' ? 430 : 110);
  if (p.char === 'blade') inp.rmb = bd < 230;
  if (p.char === 'guard') inp.rmb = bd < 200;
  if (p.char === 'alch') inp.rmb = es.reduce((s, x) => s + (G.dist(x, p) < 560 ? x.poison : 0), 0) > 18;
  // 躲：附近有子彈、怪在蓄力、紅圈
  const danger = W.eb.some(x => Math.hypot(x.x - p.x, x.y - p.y) < 60) || es.some(x => x.st === 'wind' && G.dist(x, p) < 150 && x.t > 0.4) || W.tele.some(c => Math.hypot(c.x - p.x, c.y - p.y) < c.r + 10 && c.t > c.dur - 0.3);
  if (danger && Math.random() < 0.3) inp.dash = true;
  return inp;
}

let wins = 0; const times = [], waves = [], dmg = {}, assist = {}, burns = [], lines = [];
for (let g = 0; g < N; g++) {
  const G = loadGame(), { W } = G;
  G.worldStart(TEAM.map((c, i) => ({ slot: i + 1, name: c, char: c })));
  const bs = W.players.map((p, i) => ({ side: i % 2 ? 1 : -1 }));
  let t = 0;
  let nb = 0;
  const onFx = ev => { if (ev.k === 'burn') nb++; };
  W.onFx = onFx;
  while ((W.mode === 'fight' || W.mode === 'factory') && t < 900) {
    if (W.mode === 'factory') { for (const p of W.players) G.facAuto(p.slot); for (const p of W.players) G.facOp(p.slot, { k: 'ready', v: true }); continue; }
    W.players.forEach((p, i) => G.stepPlayer(p, bot(G, p, bs[i], t), DT));
    // 隨機超載（王戰比較常按）
    if (Math.random() < (W.boss && W.boss.hp > 0 ? 1 : 0.2)) for (const p of W.players) for (const k of G.LINE_KEYS) if (Math.random() < 0.002) G.applyAct(p, { k: 'ov', key: k });
    G.worldUpdate(DT); t += DT;
  }
  burns.push(nb);
  lines.push(W.players.map(p => p.char + '：' + G.LINE_KEYS.map(k => k + ' ' + G.lineDesc(p.slot, k)).join('／')).join(String.fromCharCode(10)));
  if (W.result && W.result.win) wins++;
  times.push(t); waves.push(W.wave);
  for (const p of W.players) { dmg[p.char] = (dmg[p.char] || 0) + W.stats[p.slot].dmg; assist[p.char] = (assist[p.char] || 0) + W.stats[p.slot].assist; }
}
console.log(`隊伍：${TEAM.join('＋')}，${N} 局：通關 ${wins}；平均 ${(times.reduce((a, b) => a + b, 0) / N).toFixed(0)} 秒；打到第幾波（0 起算，2 = 王）：${waves.join(',')}`);
console.log('燒壞的機器：' + burns.join(','));
console.log('最後一局的線：');
console.log(lines[lines.length - 1]);
console.log('每局平均傷害：' + Object.keys(dmg).map(k => `${k} ${(dmg[k] / N).toFixed(0)}（幫隊友多打 ${(assist[k] / N).toFixed(0)}）`).join('、'));
