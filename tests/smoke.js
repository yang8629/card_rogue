// 電腦玩家打一整局（每層：起點 → 自己走房間 → 王 → 下一層），抓程式錯誤、看大概打多久
//   平靜的房間：電腦把能做的都做掉（runAuto：拿牌、遺物、融合、休息、商店），然後選一個門走（autoDoor：先走沒去過的，都去過就去王房）
//   一半的機會去打開密室的裂牆
//   印出：通關幾局、打多久、走過的房間、升到幾級、每人最後的牌組和遺物、每種牌翻到幾次
//   node smoke.js [--n=5] [--team=blade,alch,guard] [--elite=lich]（--elite：每層的精英都換成這一隻，看打不打得過）
//   電腦不太會躲，真人應該比較強；這裡只看「跑得完、數字合理」
'use strict';
const { loadGame } = require('./load');
const args = Object.fromEntries(process.argv.slice(2).map(a => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v === undefined ? true : v]; }));
const N = Number(args.n || 5), TEAM = String(args.team || 'blade,alch,guard').split(','), DT = 1 / 60;

function bot(G, p, b) {
  const { W } = G;
  const inp = { mx: 0, my: 0, dash: false, lmb: false, rmb: false, aim: p.aim, ax: p.x, ay: p.y };
  if (p.down) return inp;
  inp.potion = p.hp < p.maxhp * 0.35;   // 快死了喝紅水瓶
  const es = G.allEnemies();
  if (!es.length) return inp;
  let e = es[0], bd = Infinity;
  for (const x of es) { const d = G.dist(x, p); if (d < bd) { bd = d; e = x; } }
  let a = G.angTo(p, e); inp.aim = a; inp.ax = e.x; inp.ay = e.y;
  // 祕術師：平常保持距離丟毒瓶；引爆好了、附近毒夠多就衝進去炸
  const R0 = G.CHARS[p.char].rmb, poisoned = p.char === 'alch' ? es.filter(x => x.poison >= 3) : [];
  const dive = p.char === 'alch' && p.cd <= 0 && poisoned.reduce((s, x) => s + x.poison, 0) >= 12;
  if (dive) { const t = poisoned.reduce((b0, x) => (G.dist(x, p) < G.dist(b0, p) ? x : b0)); a = G.angTo(p, t); bd = G.dist(t, p); }
  // 盜墓遊俠：站遠一點射（射程 330）；其他近身
  const want = p.char === 'alch' ? (dive ? 60 : 260) : p.char === 'gunner' ? 240 : 50 + e.r;
  const radial = bd > want + 20 ? 1 : bd < want - 40 ? -1 : 0;
  inp.mx = Math.cos(a) * radial + Math.cos(a + Math.PI / 2) * b.side * 0.5; inp.my = Math.sin(a) * radial + Math.sin(a + Math.PI / 2) * b.side * 0.5;
  if (Math.random() < 0.005) b.side *= -1;
  inp.lmb = p.char === 'alch' ? bd < 320 : p.char === 'gunner' ? bd < 320 : bd < 130 + e.r;
  if (p.char === 'blade') inp.rmb = bd < 230;
  if (p.char === 'guard') inp.rmb = bd < 200;
  if (p.char === 'gunner') inp.rmb = bd < 300;
  if (p.char === 'great') inp.rmb = bd > 90 && bd < 250;   // 葬劍士：跳到怪身上砸
  // 掘墓人：貼上去鏟起，卡到快沒時間才拋
  if (p.char === 'digger') inp.rmb = p.recast && p.recast.scoop ? p.recast.t < 0.8 : bd < 90 + e.r;
  // 驅魔神官：存到 2 層以上、旁邊有人（含自己）掉了 30 血以上就祈禱
  if (p.char === 'medic') inp.rmb = G.vm('nearOrbs')(p, R0.pull).length >= 2 && W.players.some(q => !q.down && q.room === p.room && G.dist(q, p) < R0.r && q.maxhp - q.hp >= 30);
  if (p.char === 'alch') inp.rmb = dive && es.reduce((s, x) => s + (G.dist(x, p) < R0.r ? x.poison : 0), 0) >= 10;
  // 躲：附近有子彈、怪在蓄力、紅圈
  const danger = W.eb.some(x => Math.hypot(x.x - p.x, x.y - p.y) < 60) || es.some(x => x.st === 'wind' && G.dist(x, p) < 150 && x.t > 0.4) || W.tele.some(c => Math.hypot(c.x - p.x, c.y - p.y) < c.r + 10 && c.t > c.dur - 0.3);
  if (danger && Math.random() < 0.3) inp.dash = true;
  return inp;
}

// 平靜的房間：整理完就走；電腦全隊跟著第一個人走同一個門（人在不同房間要真人才測得出來）；一半機會先打開密室
function calm(G, crack, p) {
  const { W } = G, r = G.roomOf(p);
  for (const q of W.players) G.runAuto(q.slot);
  if (r.hidden && !r.revealed && crack) { const dp = G.doorPos(r, r.hidden); Object.assign(p, G.vm('clampTo')(r, dp.x, dp.y, 60)); G.applyAct(p, { k: 'crack' }); }
  const d = G.autoDoor(p);
  if (d === 'down') { Object.assign(p, G.vm('roomMid')(r)); G.applyAct(p, { k: 'down' }); return; }
  const e = G.vm('doorEnd')(r, d), from = p.room;   // 站到走道另一頭（隔壁裡面一點）
  for (const q of W.players) if (!q.gone && q.room === from && !q.down) { q.x = e.x; q.y = e.y; G.applyAct(q, { k: 'door', d, x: e.x, y: e.y }); }
}

const G0 = loadGame();
let wins = 0; const times = [], ends = [], dmg = {}, assist = {}, taken = {}, heal = {}, downs = {}, played = {}, routes = [], bossLeft = [], levels = [], deckN = [];
let lastDecks = '';
const eliteRec = {};   // 精英：[打贏, 死在牠手上]
for (let g = 0; g < N; g++) {
  const G = loadGame(), { W, Run } = G;
  if (args.elite) for (const F of G.CFG.FLOORS) F.elites = [args.elite];
  G.worldStart(TEAM.map((c, i) => ({ slot: i + 1, name: c, char: c })));
  const bs = W.players.map((p, i) => ({ side: i % 2 ? 1 : -1 })), crack = g % 2 === 0;
  let t = 0, route = '', lastRoom = -1, lastFloor = -1, eliteNow = null;
  while (W.mode === 'fight' && t < 1500) {
    const lead = W.players.find(q => !q.gone) || W.players[0];
    if (lead.room !== lastRoom || Run.floor !== lastFloor) { lastRoom = lead.room; if (Run.floor !== lastFloor) { route += (route ? '｜' : ''); lastFloor = Run.floor; } route += G.ROOM_KINDS[G.roomOf(lead).kind].mark; }
    if (G.roomCalm(G.roomOf(lead)) && !lead.go && W.players.every(q => q.gone || q.room === lead.room)) calm(G, crack, lead);
    W.players.forEach((p, i) => G.stepPlayer(p, bot(G, p, bs[i]), DT));
    G.worldUpdate(DT); t += DT;
    const er = Run.rooms.find(r => r.kind === 'elite');
    if (er && W.room === er.id) eliteNow = [Run.floor, er.list[0][0]];
    else if (eliteNow && G.flowDone(Run.rooms.find(r => r.kind === 'elite') || {})) { (eliteRec[eliteNow[1]] = eliteRec[eliteNow[1]] || [0, 0])[0]++; eliteNow = null; }
  }
  if (eliteNow && !(W.result && W.result.win)) { (eliteRec[eliteNow[1]] = eliteRec[eliteNow[1]] || [0, 0])[1]++; eliteNow = null; }
  if (W.result && W.result.win) wins++;
  else if (W.boss) bossLeft.push(Math.round(100 * W.boss.hp / W.boss.maxhp) + '%');
  times.push(t); routes.push(route); levels.push(`Lv${Run.lv + 1}`); deckN.push(Run.decks[1].length);
  ends.push(W.result ? `${W.result.floor + 1}層` : '超時');
  for (const p of W.players) {
    const st = W.stats[p.slot];
    taken[p.char] = (taken[p.char] || 0) + st.taken; dmg[p.char] = (dmg[p.char] || 0) + st.dmg; assist[p.char] = (assist[p.char] || 0) + st.assist;
    heal[p.char] = (heal[p.char] || 0) + st.heal; downs[p.char] = (downs[p.char] || 0) + st.downs;
    for (const [id, n] of Object.entries(st.played)) played[id] = (played[id] || 0) + n;
  }
  lastDecks = W.players.map(p => `${p.char}（${Run.gold[p.slot]} 金）：${Run.decks[p.slot].map(c => G.cardName(c) + (c.tr.length ? '[' + c.tr.map(t => G.TRAITS[t].name).join('・') + ']' : '')).join('、')}｜遺物 ${Run.relics[p.slot].map(id => G.RELICS[id].name).join('、') || '無'}｜右鍵升級 ${Run.ups[p.slot].map(id => G.vm('RMB_UPS')[id].name).join('、') || '無'}`).join('\n');
}
console.log(`隊伍：${TEAM.join('＋')}，${N} 局：通關 ${wins}；平均 ${(times.reduce((a, b) => a + b, 0) / N).toFixed(0)} 秒；結束在：${ends.join(',')}`);
console.log('走過的房間：' + routes.join('  '));
if (bossLeft.length) console.log('輸在王戰時王還剩：' + bossLeft.join(' '));
if (Object.keys(eliteRec).length) console.log('精英：' + Object.entries(eliteRec).map(([k, [w, l]]) => `${G0.ENEMIES[k].name} 贏 ${w} 輸 ${l}`).join('、'));
console.log(`最後升到：${levels.join(' ')}；1P 最後幾張牌：${deckN.join(' ')}`);
console.log('最後一局的牌組：');
console.log(lastDecks);
console.log('翻到幾次（全部局加起來）：' + Object.entries(played).sort((a, b) => b[1] - a[1]).map(([id, n]) => `${G0.CARDS[id].name} ${n}`).join('、'));
console.log('每局平均傷害：' + Object.keys(dmg).map(k => `${k} ${(dmg[k] / N).toFixed(0)}（幫隊友多打 ${(assist[k] / N).toFixed(0)}，受傷 ${(taken[k] / N).toFixed(0)}，倒地 ${(downs[k] / N).toFixed(1)}${heal[k] ? `，祈禱回血 ${(heal[k] / N).toFixed(0)}` : ''}）`).join('、'));
