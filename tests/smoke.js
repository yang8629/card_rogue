// 電腦玩家打一整局（工廠 → 兩波小怪 → 工廠 → 蟲母），抓程式錯誤、看大概打多久
//   工廠：電腦挑卡（facAuto：練過的型優先升級、相關的加成、照型挑加工）；下一間房隨機選
//   印出：這局練了什麼型、每型打出幾次、連段倍率平均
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
  let a = G.angTo(p, e); inp.aim = a; inp.ax = e.x; inp.ay = e.y;
  // 毒師：平常保持距離丟毒瓶；引爆好了、附近毒夠多就衝進去炸
  const R0 = C.rmb, poisoned = p.char === 'alch' ? es.filter(x => x.poison >= 3) : [];
  const dive = p.char === 'alch' && p.cd <= 0 && poisoned.reduce((s, x) => s + x.poison, 0) >= 12;
  let tgt = e;
  if (dive) { tgt = poisoned.reduce((b0, x) => (G.dist(x, p) < G.dist(b0, p) ? x : b0)); a = G.angTo(p, tgt); bd = G.dist(tgt, p); }
  const want = p.char === 'alch' ? (dive ? 60 : 280) : 50 + e.r;
  const radial = bd > want + 20 ? 1 : bd < want - 40 ? -1 : 0;
  inp.mx = Math.cos(a) * radial + Math.cos(a + Math.PI / 2) * b.side * 0.5; inp.my = Math.sin(a) * radial + Math.sin(a + Math.PI / 2) * b.side * 0.5;
  if (Math.random() < 0.005) b.side *= -1;
  inp.lmb = p.char === 'alch' ? bd < C.lmb.range + 40 : bd < 110 + e.r;
  if (p.char === 'blade') inp.rmb = bd < 230;
  if (p.char === 'guard') inp.rmb = bd < 200;
  if (p.char === 'alch') inp.rmb = dive && es.reduce((s, x) => s + (G.dist(x, p) < R0.r ? x.poison : 0), 0) >= 10;
  // 躲：附近有子彈、怪在蓄力、紅圈
  const danger = W.eb.some(x => Math.hypot(x.x - p.x, x.y - p.y) < 60) || es.some(x => x.st === 'wind' && G.dist(x, p) < 150 && x.t > 0.4) || W.tele.some(c => Math.hypot(c.x - p.x, c.y - p.y) < c.r + 10 && c.t > c.dur - 0.3);
  if (danger && Math.random() < 0.3) inp.dash = true;
  // 練了「反」：偶爾往怪衝過去再砍（真人會更常這樣打）
  const B = G.vm('build')(p.slot);
  if (B.lv.counter && p.dashCd <= 0 && bd < 220 && Math.random() < 0.03) { inp.dash = true; inp.mx = Math.cos(a); inp.my = Math.sin(a); }
  return inp;
}

const G0 = loadGame();
let wins = 0; const times = [], waves = [], dmg = {}, assist = {}, lines = [], routes = [], taken = {}, tyN = {}, combo = {}, bossLeft = [];
for (let g = 0; g < N; g++) {
  const G = loadGame(), { W } = G;
  G.worldStart(TEAM.map((c, i) => ({ slot: i + 1, name: c, char: c })));
  const bs = W.players.map((p, i) => ({ side: i % 2 ? 1 : -1 }));
  let t = 0;
  while ((W.mode === 'fight' || W.mode === 'factory') && t < 900) {
    if (W.mode === 'factory') {
      for (const p of W.players) G.facAuto(p.slot);
      if (G.Fac.next && G.Fac.next.length > 1) G.facOp(1, { k: 'room', n: Math.floor(Math.random() * G.Fac.next.length) });
      for (const p of W.players) G.facOp(p.slot, { k: 'ready', v: true });
      continue;
    }
    W.players.forEach((p, i) => G.stepPlayer(p, bot(G, p, bs[i], t), DT));
    G.worldUpdate(DT); t += DT;
  }
  lines.push(W.players.map(p => { const B = G.Fac.build[p.slot], st = W.stats[p.slot]; return `${p.char}：${G.TYPE_IDS.filter(t => B.lv[t]).map(t => `${G.PLAY_TYPES[t].name}Lv${B.lv[t]}（打出 ${st.types[t] || 0}）`).join('、') || '沒練型'}｜加成 ${B.bonus.map(id => G.BONUSES[id].name).join('、') || '無'}｜${['lmb', 'rmb'].map(k => G.moveText(p.char, k, B.mods)).join('；')}`; }).join(String.fromCharCode(10)));
  if (W.result && W.result.win) wins++;
  else if (W.boss) bossLeft.push(Math.round(100 * W.boss.hp / W.boss.maxhp) + '%');
  times.push(t); waves.push(W.wave); routes.push(G.Fac.rooms.map(r => r.boss ? '王' : G.ROOM_TYPES[r.type].name[0]).join(''));
  for (const p of W.players) { taken[p.char] = (taken[p.char] || 0) + W.stats[p.slot].taken; dmg[p.char] = (dmg[p.char] || 0) + W.stats[p.slot].dmg; assist[p.char] = (assist[p.char] || 0) + W.stats[p.slot].assist; const st = W.stats[p.slot]; tyN[p.char] = (tyN[p.char] || 0) + Object.values(st.types).reduce((a, b) => a + b, 0); combo[p.char] = (combo[p.char] || [0, 0]); combo[p.char][0] += st.comboSum; combo[p.char][1] += st.comboN; }
}
console.log(`隊伍：${TEAM.join('＋')}，${N} 局：通關 ${wins}；平均 ${(times.reduce((a, b) => a + b, 0) / N).toFixed(0)} 秒；打到第幾間（0 起算，${G0.CFG.CHAPTERS.reduce((a, c) => a + c.rooms + 1, 0) - 1} = 最後的王）：${waves.join(',')}`);
console.log('走過的路：' + routes.join(' '));
if (bossLeft.length) console.log('輸在王戰時王還剩：' + bossLeft.join(' '));
console.log('最後一局的打法：');
console.log(lines[lines.length - 1]);
console.log('每局平均傷害：' + Object.keys(dmg).map(k => `${k} ${(dmg[k] / N).toFixed(0)}（打出型 ${(tyN[k] / N).toFixed(0)} 次、連段倍率平均 ×${(combo[k][0] / Math.max(1, combo[k][1])).toFixed(2)}，幫隊友多打 ${(assist[k] / N).toFixed(0)}，受傷 ${(taken[k] / N).toFixed(0)}）`).join('、'));
