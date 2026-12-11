// 電腦玩家打一整局（每層：起點 → 自己走房間 → 王 → 下一層），抓程式錯誤、看大概打多久
//   平靜的房間：電腦把能做的都做掉（runAuto：拿牌、遺物、融合、休息、商店），然後選一個門走（autoDoor：先走沒去過的，都去過就去王房）
//   一半的機會去打開密室的裂牆
//   印出：通關幾局、打多久、走過的房間、升到幾級、每人最後的牌組和遺物、每種牌翻到幾次、一招的統計（幾張、紅藍黃、斷招、打完一輪）
//   node smoke.js [--n=5] [--team=blade,alch,guard] [--elite=lich]（--elite：每層的精英都換成這一隻，看打不打得過）
//   電腦不太會躲，真人應該比較強；這裡只看「跑得完、數字合理」
'use strict';
const { loadGame } = require('./load');
const args = Object.fromEntries(process.argv.slice(2).map(a => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v === undefined ? true : v]; }));
const N = Number(args.n || 5), TEAM = String(args.team || 'blade,alch,guard').split(','), DT = 1 / 60;

// 下一張牌打多遠（牌堆還沒翻過就用 80）
function nextRange(G, p) {
  const x = p.pile && p.pile[0], c = x && G.vm('playedCard')(p.slot, x.u);
  return (c && G.cardDef(c).range) || 80;
}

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
  // 骷髏盾兵：站在盾前面就繞著牠橫走（半徑＝下一張牌的距離），繞到側面才打；往離盾邊比較近的那一側繞
  //   太近不往後退、1 秒幾乎沒動就換邊繞：後退加橫走會頂進牆角站著挨打
  const off = G.angDiff(e.a, G.angTo(e, p));
  if (e.type === 'shield' && !e.stun && Math.abs(off) < G.ENEMIES.shield.arc / 2) {
    if ((b.chk = (b.chk || 0) + 1) >= 60) { if (Math.hypot(p.x - b.px, p.y - b.py) < 30) b.flip = !b.flip; b.chk = 0; b.px = p.x; b.py = p.y; }
    const R = nextRange(G, p) + e.r, way = (off >= 0 ? 1 : -1) * (b.flip ? -1 : 1), around = G.angTo(e, p) + way * Math.PI / 2, rad = bd > R + 10 ? 0.7 : 0;
    inp.mx = Math.cos(around) + Math.cos(a) * rad; inp.my = Math.sin(around) + Math.sin(a) * rad;
    inp.lmb = false;
  } else b.flip = false;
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
  if (G.vm('comboBlue')(p) && Math.random() < 0.08) inp.dash = true;   // 藍的喘裡衝刺：不斷招、衝完馬上出下一張
  return inp;
}

// 平靜的房間：整理完就走；電腦全隊跟著第一個人走同一個門（人在不同房間要真人才測得出來）；一半機會先打開密室
function calm(G, crack, p) {
  const { W } = G, r = G.roomOf(p);
  for (const q of W.players) G.runAuto(q.slot);
  if (r.hidden && !r.revealed && crack) { const dp = G.crackPos(r); Object.assign(p, G.vm('clampTo')(r, dp.x, dp.y, 60)); G.applyAct(p, { k: 'crack' }); }
  const d = G.autoDoor(p);
  if (d === 'down') { Object.assign(p, G.vm('roomMid')(r)); G.applyAct(p, { k: 'down' }); return; }
  const e = G.vm('doorEnd')(r, d), from = p.room;   // 站到走道另一頭（隔壁裡面一點）
  for (const q of W.players) if (!q.gone && q.room === from && !q.down) { q.x = e.x; q.y = e.y; G.applyAct(q, { k: 'door', d, x: e.x, y: e.y }); }
}

const G0 = loadGame();
// 一招的統計：每間打架的房打完幾輪、紅的層數進房後幾秒疊滿、黃一組打出最大的數字
const CS = { combos: 0, cards: 0, seams: { R: 0, B: 0, Y: 0 }, brk: { dash: 0, rmb: 0 }, blueDash: 0, endCol: {} }, roomLaps = [], redFull = [];
let ymax = 0;
const FIGHT_KINDS = ['fight', 'elite', 'boss'];
// 融合、休息：休息三選一各幾次、融合選了哪種接法（配方另算）、在哪融（融合台／休息）
// 寶石：每人拿到（寶石欄＋孔裡）／嵌上／亮的顆數、寶石欄剩幾顆、敲碎幾顆（每局最後算）
const GM = { got: [], on: [], lit: [], bag: [], smash: 0, same: 0, combo: {} };   // same／combo：每局最後牌組裡合成的寶石（同一類幾顆、新效果各幾顆）
// 經濟（步驟 5）：升級幾次、升級出了／選了哪種、強化幾次、買了什麼、賣幾顆、花了多少、最後剩多少金幣、遺物幾個
const EC = { lv: [], shown: {}, chose: {}, upg: 0, buy: {}, sell: 0, spent: 0, gold: [], relics: [], prize: {} };
const FZ = { rest: { heal: 0, remove: 0, fuse: 0 }, col: { R: 0, B: 0, Y: 0, rc: 0 }, at: { fusion: 0, rest: 0 } };
let wins = 0; const times = [], ends = [], dmg = {}, assist = {}, taken = {}, heal = {}, downs = {}, played = {}, routes = [], bossLeft = [], levels = [], deckN = [];
let lastDecks = '';
const fightT = {};   // 每間戰鬥房開打到清完幾秒（層:房）；每局清空前併進 fightAll
const fightAll = [];
const eliteRec = {};   // 精英：[打贏, 死在牠手上]
for (let g = 0; g < N; g++) {
  const G = loadGame(), { W, Run } = G;
  { const O = G.vm('RUN_OPS'), fz = O.fuse, rs = O.rest, col = op => { const D = G.vm('deckOf')(0); FZ.col[op.col && 'RBY'.includes(op.col) ? op.col : 'rc']++; };
    O.fuse = (slot, op) => { const ok = fz(slot, op); if (ok) { FZ.at.fusion++; col(op); } return ok; };
    const pk = O.pick, by = O.buy, sl = O.sell, rm = O.remove;
    O.pick = (slot, op) => { const o = (Run.offers[slot] || [])[op.n], c = o && o.list && o.list[op.c], ok = pk(slot, op);
      if (ok && o && o.k === 'lvl') { for (const x of o.list) EC.shown[x.t] = (EC.shown[x.t] || 0) + 1; if (c) EC.chose[c.t] = (EC.chose[c.t] || 0) + 1; }
      if (ok && ((o && o.k === 'upg' && op.c !== -1) || (c && c.t === 'upg'))) EC.upg++; return ok; };
    O.buy = (slot, op) => { const r = G.vm('roomOfSlot')(slot), S = r && Run.shops[r.id], it = S && (op.w != null ? S.wares[op.w] : op.g != null ? S.goods[slot][op.g] : S.cards[slot][op.n]), ok = by(slot, op);
      if (ok) { const k = it.k + (it.by ? '(別人賣的)' : ''); EC.buy[k] = (EC.buy[k] || 0) + 1; EC.spent += it.cost; if (it.k === 'upg') EC.upg++; } return ok; };
    O.sell = (slot, op) => { const ok = sl(slot, op); if (ok) EC.sell++; return ok; };
    O.remove = (slot, op) => { const ok = rm(slot, op); if (ok) { EC.buy.remove = (EC.buy.remove || 0) + 1; EC.spent += G.CFG.RUN.price.remove; } return ok; };
    const sm = O.smash; O.smash = (slot, op) => { const ok = sm(slot, op); if (ok) GM.smash++; return ok; };
    O.rest = (slot, op) => { const ok = rs(slot, op); if (ok) { FZ.rest[op.v]++; if (op.v === 'fuse') { FZ.at.rest++; col(op); } } return ok; }; }
  if (args.elite) for (const F of G.CFG.FLOORS) F.elites = [args.elite];
  G.worldStart(TEAM.map((c, i) => ({ slot: i + 1, name: c, char: c })));
  const bs = W.players.map((p, i) => ({ side: i % 2 ? 1 : -1 })), crack = g % 2 === 0;
  let t = 0, route = '', lastRoom = -1, lastFloor = -1, eliteNow = null;
  while (W.mode === 'fight' && t < 1500) {
    const lead = W.players.find(q => !q.gone) || W.players[0];
    if (lead.room !== lastRoom || Run.floor !== lastFloor) { lastRoom = lead.room; if (Run.floor !== lastFloor) { route += (route ? '｜' : ''); lastFloor = Run.floor; } route += G.ROOM_KINDS[G.roomOf(lead).kind].mark; }
    if (G.roomCalm(G.roomOf(lead)) && !lead.go && W.players.every(q => q.gone || q.room === lead.room)) calm(G, crack, lead);
    W.players.forEach((p, i) => G.stepPlayer(p, bot(G, p, bs[i]), DT));
    for (const p of W.players) {   // 換房間：記上一間打完幾輪
      const L = p.lapS = p.lapS || { room: p.room, laps: 0, t: 0, full: false };
      if (L.room !== p.room) { const k = Run.rooms[L.room] && Run.rooms[L.room].kind; if (FIGHT_KINDS.includes(k)) roomLaps.push(p.cstat.laps - L.laps); Object.assign(L, { room: p.room, laps: p.cstat.laps, t: W.t, full: false }); }
      if (!L.full && p.lapR >= G.CFG.LAP.redMax) { L.full = true; redFull.push(W.t - L.t); }
    }
    G.worldUpdate(DT); t += DT;
    if (W.room != null) { const fr = G.fightRoom(); if (fr && fr.kind === 'fight') fightT[Run.floor + ':' + fr.id] = (fightT[Run.floor + ':' + fr.id] || 0) + DT; }
    const er = Run.rooms.find(r => r.kind === 'elite');
    if (er && W.room === er.id) eliteNow = [Run.floor, er.list[0][0]];
    else if (eliteNow && G.flowDone(Run.rooms.find(r => r.kind === 'elite') || {})) { (eliteRec[eliteNow[1]] = eliteRec[eliteNow[1]] || [0, 0])[0]++; eliteNow = null; }
  }
  if (eliteNow && !(W.result && W.result.win)) { (eliteRec[eliteNow[1]] = eliteRec[eliteNow[1]] || [0, 0])[1]++; eliteNow = null; }
  if (W.result && W.result.win) wins++;
  else if (W.boss) bossLeft.push(Math.round(100 * W.boss.hp / W.boss.maxhp) + '%');
  fightAll.push(...Object.values(fightT)); for (const k in fightT) delete fightT[k];
  EC.lv.push(Run.lv); for (const r of Run.rooms) if (r.prize) EC.prize[r.prize] = (EC.prize[r.prize] || 0) + 1;
  times.push(t); routes.push(route); levels.push(`Lv${Run.lv + 1}`); deckN.push(Run.decks[1].length);
  ends.push(W.result ? `${W.result.floor + 1}層` : '超時');
  for (const p of W.players) {
    const st = W.stats[p.slot], C = p.cstat, gc = G.vm('gemCount')(p.slot);
    EC.gold.push(Run.gold[p.slot] || 0); EC.relics.push(Run.relics[p.slot].length);
    GM.got.push(gc.bag + gc.on); GM.on.push(gc.on); GM.lit.push(gc.lit); GM.bag.push(gc.bag);
    for (const c of G.vm('deckOf')(p.slot)) for (const f of c.fu || []) if (f.g && f.g.length === 2) { const P = G.vm('gemPair')(f.g[0], f.g[1]); if (P.same) GM.same++; else GM.combo[P.combo.k] = (GM.combo[P.combo.k] || 0) + 1; }
    CS.combos += C.combos; CS.cards += C.cards; CS.blueDash += C.blueDash; ymax = Math.max(ymax, st.ymax || 0);
    for (const k in C.seams) CS.seams[k] += C.seams[k];
    for (const k in C.brk) CS.brk[k] += C.brk[k];
    for (const k in C.endCol) CS.endCol[k] = (CS.endCol[k] || 0) + C.endCol[k];
    taken[p.char] = (taken[p.char] || 0) + st.taken; dmg[p.char] = (dmg[p.char] || 0) + st.dmg; assist[p.char] = (assist[p.char] || 0) + st.assist;
    heal[p.char] = (heal[p.char] || 0) + st.heal; downs[p.char] = (downs[p.char] || 0) + st.downs;
    for (const [id, n] of Object.entries(st.played)) played[id] = (played[id] || 0) + n;
  }
  lastDecks = W.players.map(p => `${p.char}（${Run.gold[p.slot]} 金）：${Run.decks[p.slot].map(c => G.cardName(c) + (c.tr.length ? '[' + c.tr.map(t => G.TRAITS[t].name).join('・') + ']' : '')).join('、')}｜遺物 ${Run.relics[p.slot].map(id => G.RELICS[id].name).join('、') || '無'}｜右鍵升級 ${Run.ups[p.slot].map(id => G.vm('RMB_UPS')[id].name).join('、') || '無'}`).join('\n');
}
console.log(`隊伍：${TEAM.join('＋')}，${N} 局：通關 ${wins}；平均 ${(times.reduce((a, b) => a + b, 0) / N).toFixed(0)} 秒；結束在：${ends.join(',')}`);
console.log('走過的房間：' + routes.join('  '));
if (bossLeft.length) console.log('輸在王戰時王還剩：' + bossLeft.join(' '));
if (fightAll.length) console.log(`戰鬥房：${fightAll.length} 間，平均 ${(fightAll.reduce((a, b) => a + b, 0) / fightAll.length).toFixed(0)} 秒，最久 ${Math.max(...fightAll).toFixed(0)} 秒`);
if (Object.keys(eliteRec).length) console.log('精英：' + Object.entries(eliteRec).map(([k, [w, l]]) => `${G0.ENEMIES[k].name} 贏 ${w} 輸 ${l}`).join('、'));
console.log(`最後升到：${levels.join(' ')}；1P 最後幾張牌：${deckN.join(' ')}`);
console.log('最後一局的牌組：');
console.log(lastDecks);
console.log('翻到幾次（全部局加起來）：' + Object.entries(played).sort((a, b) => b[1] - a[1]).map(([id, n]) => `${G0.CARDS[id].name} ${n}`).join('、'));
console.log('每局平均傷害：' + Object.keys(dmg).map(k => `${k} ${(dmg[k] / N).toFixed(0)}（幫隊友多打 ${(assist[k] / N).toFixed(0)}，受傷 ${(taken[k] / N).toFixed(0)}，倒地 ${(downs[k] / N).toFixed(1)}${heal[k] ? `，祈禱回血 ${(heal[k] / N).toFixed(0)}` : ''}）`).join('、'));
const avg = a => (a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : '－');
console.log(`一招：平均 ${(CS.cards / Math.max(1, CS.combos)).toFixed(2)} 張（${CS.combos} 招）；接縫 紅 ${CS.seams.R}、藍 ${CS.seams.B}、黃 ${CS.seams.Y}；斷招 衝刺 ${CS.brk.dash}、右鍵 ${CS.brk.rmb}；藍的喘裡衝刺 ${CS.blueDash}；黃一組最大的一個數字 ${Math.round(ymax)}`);
console.log(`打完一輪：每間打架的房平均 ${avg(roomLaps)} 輪（${roomLaps.length} 間）；紅的層數疊滿平均 ${avg(redFull)} 秒（${redFull.length} 次）；最後一張右頭 ${['R', 'B', 'Y', '-'].map(k => `${{ R: '紅', B: '藍', Y: '黃', '-': '空白' }[k]} ${CS.endCol[k] || 0}`).join('、')}`);
console.log(`休息：回血 ${FZ.rest.heal}、刪牌 ${FZ.rest.remove}、融合 ${FZ.rest.fuse}；融合 ${FZ.at.fusion + FZ.at.rest} 次（融合台 ${FZ.at.fusion}、休息 ${FZ.at.rest}），接法 紅 ${FZ.col.R}、藍 ${FZ.col.B}、黃 ${FZ.col.Y}、特別配方 ${FZ.col.rc}`);
console.log(`寶石（每人每局平均）：手上 ${avg(GM.got)}（寶石欄＋孔裡）、嵌上 ${avg(GM.on)}、亮 ${avg(GM.lit)}、寶石欄剩 ${avg(GM.bag)}；敲碎一共 ${GM.smash} 顆`);
console.log(`寶石合成（全部局最後的牌組）：同一類 ${GM.same}、新效果 ${Object.entries(GM.combo).map(([k, n]) => `${k} ${n}`).join('、') || '無'}`);
{ const n = EC.gold.length || 1, f = o => Object.entries(o).map(([k, v]) => `${k} ${v}`).join('、') || '無';
  console.log(`升級：每局平均 ${avg(EC.lv)} 次（${EC.lv.join(' ')}）；三選一出現 ${f(EC.shown)}；選了 ${f(EC.chose)}；強化一共 ${EC.upg} 次`);
  console.log(`商店：買了 ${f(EC.buy)}；賣寶石 ${EC.sell} 顆；每人每局花 ${(EC.spent / n).toFixed(1)}、最後剩 ${avg(EC.gold)} 金幣（收入約 ${((EC.spent + EC.gold.reduce((a, b) => a + b, 0)) / n).toFixed(1)}）；遺物每人 ${avg(EC.relics)} 個；密室抽到（最後那層）${f(EC.prize)}`); }
