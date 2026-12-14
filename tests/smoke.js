// 電腦玩家打一整局（每層：起點 → 自己走房間 → 王 → 下一層），抓程式錯誤、看大概打多久
//   平靜的房間：電腦把能做的都做掉（runAuto：拿牌、遺物、融合、休息、商店），然後選一個門走（autoDoor：先走沒去過的，都去過就去王房）
//   一半的機會去打開密室的裂牆
//   印出：通關幾局、打多久、走過的房間、升到幾級、每人最後的牌組和遺物、每種牌翻到幾次、一招的統計（幾張、紅藍黃、斷招、打完一輪）
//   node smoke.js [--n=5] [--team=blade,alch,guard] [--elite=lich] [--probe] [--growth]（--elite：每層的精英都換成這一隻，看打不打得過；--growth：每次升級選完印整副牌每秒傷害表）
//   電腦不太會躲，真人應該比較強；這裡只看「跑得完、數字合理」
'use strict';
const { loadGame } = require('./load');
const args = Object.fromEntries(process.argv.slice(2).map(a => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v === undefined ? true : v]; }));
const GROWTH = !!args.growth, PROBE = !!args.probe, OLD_DODGE = !!args.olddodge, N = Number(args.n || 5), TEAM = String(args.team || 'blade,alch,guard').split(','), DT = 1 / 60;

// 下一張牌打多遠（牌堆還沒翻過就用 80）
function nextRange(G, p) {
  const x = p.pile && p.pile[0], c = x && G.vm('playedCard')(p.slot, x.u);
  return (c && G.cardDef(c).range) || 80;
}

// 躲紅圈、王的橫掃和衝撞（企劃 12-11）。沒有怪也要跑：巨蟲鑽在地下時不算在 allEnemies 裡，以前這時候直接 return，人站在圈中間不動
function dodge(G, p, b, inp) {
  const { W } = G;
  // 紅圈（企劃 12-11）：圈一出現、人在圈裡就往圈外走（離圈心的方向）；最後 0.3 秒還在圈裡就朝那個方向衝刺
  const inC = OLD_DODGE ? [] : W.tele.filter(c => Math.hypot(c.x - p.x, c.y - p.y) < c.r + p.r);
  if (inC.length) {
    const c = inC.reduce((a, x) => (x.dur - x.t < a.dur - a.t ? x : a)), d = Math.hypot(p.x - c.x, p.y - c.y);
    let out = d > 1 ? Math.atan2(p.y - c.y, p.x - c.x) : p.aim + Math.PI / 2;
    // 巨蟲的地刺（一排 r 44 的圈沿一條線）：往離圈心走會走進下一個圈 → 改往垂直那條線的方向（人在線的哪一邊就往哪邊）
    const nb = c.r === 44 && W.tele.filter(x => x !== c && x.r === 44 && Math.hypot(x.x - c.x, x.y - c.y) < 100).sort((u, v) => Math.hypot(u.x - c.x, u.y - c.y) - Math.hypot(v.x - c.x, v.y - c.y))[0];
    if (nb) { const la = Math.atan2(nb.y - c.y, nb.x - c.x), cr = Math.cos(la) * (p.y - c.y) - Math.sin(la) * (p.x - c.x); out = la + (cr > 0 ? 1 : cr < 0 ? -1 : b.side) * Math.PI / 2; }
    inp.mx = Math.cos(out); inp.my = Math.sin(out); inp.lmb = false;
    if (c.dur - c.t < 0.3) inp.dash = true;
  }
  const B = W.boss, m = B && B.m;   // 王正在出的招（橫掃、衝撞用）
  // 蟲母的橫掃：蓄力中、人在扇形裡（半徑 m.r＋人、角度 ±arc/2）→ 往 m.r 外或牠背後走（哪邊近走哪邊）、不出招；蓄力過 0.5 秒（方向定了）還在裡面就朝那方向衝刺
  if (!OLD_DODGE && m && m.id === 'sweep' && m.st === 'wind' && p.room === W.room) {
    const d = G.dist(p, B), off = G.angDiff(m.a, G.angTo(B, p));
    if (d < m.r + p.r && Math.abs(off) < m.arc / 2) {
      const outD = m.r + p.r + 10 - d, backD = d * (m.arc / 2 - Math.abs(off) + 0.1), mvA = outD <= backD ? G.angTo(B, p) : G.angTo(B, p) + (off >= 0 ? 1 : -1) * Math.PI / 2;
      inp.mx = Math.cos(mvA); inp.my = Math.sin(mvA); inp.lmb = false;
      if (m.t >= 0.5) inp.dash = true;
    }
  }
  // 王的衝撞（蟲母 charge）：預兆和衝的時候，人在牠前面那條路上就往側面走；快衝了（預兆 0.35 秒後方向定了）或已經在衝就往側面衝刺
  if (!OLD_DODGE && m && m.id === 'charge' && (m.st === 'wind' || m.st === 'dash') && p.room === W.room) {
    const dx = p.x - B.x, dy = p.y - B.y, along = dx * Math.cos(m.a) + dy * Math.sin(m.a), side = -dx * Math.sin(m.a) + dy * Math.cos(m.a);
    if (along > -B.r && along < 760 && Math.abs(side) < B.r + p.r + 24) {
      const sa = m.a + (side >= 0 ? 1 : -1) * Math.PI / 2;
      inp.mx = Math.cos(sa); inp.my = Math.sin(sa); inp.lmb = false;
      if (m.st === 'dash' || m.t >= 0.35) inp.dash = true;
    }
  }
  return inp;
}

function bot(G, p, b) {
  const { W } = G;
  const inp = { mx: 0, my: 0, dash: false, lmb: false, rmb: false, aim: p.aim, ax: p.x, ay: p.y };
  if (p.down) return inp;
  inp.potion = p.hp < p.maxhp * 0.35;   // 快死了喝紅水瓶
  const es = G.allEnemies();
  if (!es.length) return dodge(G, p, b, inp);
  let e = es[0], bd = Infinity;
  for (const x of es) { const d = G.dist(x, p); if (d < bd) { bd = d; e = x; } }
  let a = G.angTo(p, e); inp.aim = a; inp.ax = e.x; inp.ay = e.y;
  // 祕術師：平常保持距離丟毒瓶；引爆好了、附近毒夠多就衝進去炸
  const R0 = G.CHARS[p.char].rmb, poisoned = p.char === 'alch' ? es.filter(x => x.poison >= 3) : [];
  const dive = p.char === 'alch' && p.cd <= 0 && poisoned.reduce((s, x) => s + x.poison, 0) >= 12;
  if (dive) { const t = poisoned.reduce((b0, x) => (G.dist(x, p) < G.dist(b0, p) ? x : b0)); a = G.angTo(p, t); bd = G.dist(t, p); }
  // 盜墓遊俠：站遠一點射（射程 330）；其他近身
  const want = p.char === 'alch' ? (dive ? 60 : 260) : p.char === 'gunner' ? 240 : 50 + e.r;
  // 遠程（祕術師不衝毒時、遊俠）太近：慢慢退、多橫走（直直後退會退進牆角）
  const far = p.char === 'gunner' || (p.char === 'alch' && !dive), close = bd < want - 40;
  const radial = bd > want + 20 ? 1 : close ? (far ? -0.35 : -1) : 0, side = far && close ? 1 : 0.5;
  inp.mx = Math.cos(a) * radial + Math.cos(a + Math.PI / 2) * b.side * side; inp.my = Math.sin(a) * radial + Math.sin(a + Math.PI / 2) * b.side * side;
  if (Math.random() < 0.005) b.side *= -1;
  inp.lmb = p.char === 'alch' ? bd < 320 : p.char === 'gunner' ? bd < 320 : bd < 130 + e.r;
  // 骷髏盾兵：站在盾前面就繞著牠橫走（半徑＝下一張牌的距離），繞到側面才打；往離盾邊比較近的那一側繞
  //   太近不往後退、1 秒幾乎沒動就換邊繞：後退加橫走會頂進牆角站著挨打
  const off = G.angDiff(e.a, G.angTo(e, p));
  if (e.type === 'shield' && !(e.stun > 0) && Math.abs(off) < G.ENEMIES.shield.arc / 2) {   // stun 倒數會掉到負的（-0.016），要用 > 0（跟 sim.js 的 shieldBlocks 一樣）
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
  // 躲：附近有子彈、怪在蓄力
  const danger = W.eb.some(x => Math.hypot(x.x - p.x, x.y - p.y) < 60) || es.some(x => x.st === 'wind' && G.dist(x, p) < 150 && x.t > 0.4)
    || (OLD_DODGE && W.tele.some(c => Math.hypot(c.x - p.x, c.y - p.y) < c.r + 10 && c.t > c.dur - 0.3));   // --olddodge：舊的躲法（紅圈最後 0.3 秒、30% 機率、照原本方向衝），對照用
  if (danger && Math.random() < 0.3) inp.dash = true;
  if (G.vm('comboBlue')(p) && Math.random() < 0.08) inp.dash = true;   // 藍的喘裡衝刺：不斷招、衝完馬上出下一張
  return dodge(G, p, b, inp);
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

// 整副牌每秒傷害（跟 value.js 同算法：遊戲的 deckLap）
const growRec = (G, slot, i) => { const p = G.W.players.find(q => q.slot === slot); if (!p) return; const R = GROW[p.char] = GROW[p.char] || []; (R[i] = R[i] || []).push(G.vm('deckLap')(slot).dps); };
const G0 = loadGame();
for (const c of TEAM) if (!G0.CHARS[c]) throw new Error(`--team 沒有這個角色：${c}（有 ${Object.keys(G0.CHARS).join(',')}）`);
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
let wins = 0; const times = [], ends = [], dmg = {}, assist = {}, taken = {}, heal = {}, downs = {}, played = {}, routes = [], bossLeft = [], levels = [], deckN = [], crit = {};
let lastDecks = '', deckJson = {};
const fightT = {}, HARD = { boss: [], elite: [] }, hardNow = { boss: [0, 0], elite: [0, 0] };   // 王房／精英房：每局打幾秒、全隊掉多少血   // 每間戰鬥房開打到清完幾秒（層:房）；每局清空前併進 fightAll
const fightAll = [];
const FIELD = { n: 0, frames: 0, near: 0, pf: 0 }, MV = { cur: null, list: [] };   // 一般戰鬥場上幾隻、每人身邊 250 內幾隻（每幀取樣）；王的每一招（--probe：打中幾個人）
// 步驟 6（企劃要的證據）：輸在哪（房型＋第幾層）、受傷照怪的種類分、護甲擋掉多少、接力給隊友的連擊用掉幾層
const TELE0 = {};
// --probe（企劃 12-11：有守墓騎士那隊王打不到人，查原因）：王每招扣血／護甲吃掉、護甲從哪來、王的攻擊被無敵擋掉、每人傷害照來源拆
const PB = { bossArm: {}, bossRaw: {}, armSrc: {}, block: {}, dmgSrc: {}, roarGame: [], strMax: {}, strSrc: {}, cdCut: {}, rmbN: {}, rmbFast: {} }, PB_LAST = {};
const stackAt = () => { const m = (new Error().stack || '').split('\n').map(l => l.match(/\b(sim|floor|cards|gems|relics|enemies|boss)\.js:(\d+)/)).find(Boolean); return m ? `${m[1]}.js:${m[2]}` : '?'; };
const ARM_LINE = {}, INV_LINE = {}, HIT_LINE = {};   // 開局時照原始碼找：哪一行是哪種護甲／閃身無敵／傷害（行號會變，用內容認）
const KEY_MOD = { '!': '收尾', '%': '架勢反擊', '^': '先手', '*': '重箭', '<': '倒影' };
const LOSS = {}, HURT = {}, ARMOR = {}, RALLY = {}, BOSSMV = {}, BUR = [];   // BUR：巨蟲鑽地打中的每一次 [圈出現時離圈心, 打中時離圈心, 那時衝刺還在冷卻嗎]   // BOSSMV[王][招] 全隊被打掉的血   // HURT[角色][怪] 扣的血；ARMOR[角色] 護甲吃掉的；RALLY[給的人角色] = { given, used }
const GROW = {}, growAt = {};   // --growth：GROW[角色][第幾次升級] = [整副牌每秒傷害…]（0＝開局）；growAt[slot]＝這局升級幾次了
const SMASH = { boss: [], elite: [] }, smashNow = { boss: {}, elite: {} };   // 每間王房／精英房碎掉幾個障礙物（層 → 個數）
const eliteRec = {};   // 精英：[打贏, 死在牠手上]
for (let g = 0; g < N; g++) {
  const G = loadGame(), { W, Run } = G; PB.gi = g;
  { const O = G.vm('RUN_OPS'), fz = O.fuse, rs = O.rest, col = op => { const D = G.vm('deckOf')(0); FZ.col[op.col && 'RBY'.includes(op.col) ? op.col : 'rc']++; };
    O.fuse = (slot, op) => { const ok = fz(slot, op); if (ok) { FZ.at.fusion++; col(op); } return ok; };
    const pk = O.pick, by = O.buy, sl = O.sell, rm = O.remove;
    O.pick = (slot, op) => { const o = (Run.offers[slot] || [])[op.n], c = o && o.list && o.list[op.c], ok = pk(slot, op);
      if (ok && o && o.k === 'lvl' && GROWTH) growRec(G, slot, ++growAt[slot]);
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
  if (GROWTH) for (const p of W.players) { growAt[p.slot] = 0; growRec(G, p.slot, 0); }
  for (const k in TELE0) delete TELE0[k];
  // 受傷：包一層 hurtPlayer（遊戲程式不用改；vm 裡頂層的 function 呼叫時照名字找，換掉就全部走這裡）
  G.vm('globalThis').__hurtRec = (p, src, hp0, arm0) => {
    const who = src ? (src.kind && G.BOSSES[src.kind] ? 'boss:' + src.kind : src.type || '其他') : '其他(紅圈等)';
    if (src && src.kind && G.BOSSES[src.kind]) {   // 王每一招各打多少：蟲母照傳進來的傷害分（22 的三招再看正在出哪招）
      const raw = G.vm('globalThis').__hurtRaw, mid = src.m && src.m.id, BK = G.BOSSES[src.kind];
      const mv = raw === BK.touch ? '碰到' : src.kind === 'mother' ? ({ 10: '酸液扇', 18: '酸雨' }[raw] || ({ pounce: '撲擊', sweep: '橫掃', charge: '連續衝撞' }[mid]) || `撲擊(落地時已換招)`) : (mid || '?') + '/' + raw;
      const K = BOSSMV[BK.name] = BOSSMV[BK.name] || {}; K[mv] = (K[mv] || 0) + Math.max(0, hp0 - p.hp);
      if (PROBE) { const A = PB.bossArm[BK.name] = PB.bossArm[BK.name] || {}, R = PB.bossRaw[BK.name] = PB.bossRaw[BK.name] || {}; A[mv] = (A[mv] || 0) + Math.max(0, arm0 - p.armor); R[mv] = (R[mv] || 0) + raw; }
      if (src.kind === 'worm' && raw === 22) { const c = W.tele.filter(x => x.r === 115).sort((u, v) => Math.hypot(u.x - p.x, u.y - p.y) - Math.hypot(v.x - p.x, v.y - p.y))[0];
        if (c && c.t >= c.dur - 0.05) BUR.push([TELE0[c.id] && TELE0[c.id][p.slot], Math.round(Math.hypot(c.x - p.x, c.y - p.y)), p.dashCd > 0 ? 1 : 0]); }
    }
    if (src && src.kind && G.BOSSES[src.kind]) { const mm = src.m || MV.cur; if (mm) (mm.__hit = mm.__hit || {})[p.slot] = 1; }   // 紅圈炸開時王可能已經換招：算給最近出的那招
    const H = HURT[p.char] = HURT[p.char] || {}; H[who] = (H[who] || 0) + Math.max(0, hp0 - p.hp);
    ARMOR[p.char] = (ARMOR[p.char] || 0) + Math.max(0, arm0 - p.armor);
  };
  G.vm(`(() => { const o = hurtPlayer; hurtPlayer = function (p, dmg, src) { __hurtRaw = dmg; const hp0 = p && p.hp, arm0 = p && p.armor, why = p && !p.down && !p.gone ? (p.stance ? '架勢' : p.dInv > 0 ? '閃身' : p.inv > 0 ? '受傷後無敵' : '') : ''; const r = o(p, dmg, src); if (r) __hurtRec(p, src, hp0, arm0); else if (why && typeof __blockRec === 'function') __blockRec(p, src, why); return r; }; })()`);
  if (PROBE) {
    const g = G.vm('globalThis');
    // 被無敵擋掉：碰到、持續的招每幀都會呼叫一次，同一人同一招 0.5 秒內只算一次
    g.__blockRec = (p, src, why) => { if (!(src && src.kind && G.BOSSES[src.kind])) return; const raw = g.__hurtRaw, dk = `${p.slot}|${src.kind}|${raw}`; if (W.t - (PB_LAST[dk] ?? -9) < 0.5) return; PB_LAST[dk] = W.t;
      const k = `${p.char}・${why === '閃身' ? p.__invSrc || '閃身?' : why}`, B = PB.block[G.BOSSES[src.kind].name] = PB.block[G.BOSSES[src.kind].name] || {}; B[k] = (B[k] || 0) + 1; };
    // 護甲：把每個人的 armor 換成會記「哪一行加的」的欄位
    if (!Object.keys(ARM_LINE).length) for (const f of ['sim.js', 'floor.js']) require('fs').readFileSync(require('path').join(__dirname, '..', 'js', f), 'utf8').split('\n').forEach((l, i) => {
      const k = `${f}:${i + 1}`;
      if (/downArmor/.test(l) && /armor =/.test(l)) ARM_LINE[k] = '倒地加甲（合成 防禦＋幫隊友）'; else if (/plate:/.test(l)) ARM_LINE[k] = '上甲（特性）'; else if (/passArmor/.test(l) && /armor =/.test(l)) ARM_LINE[k] = '穿過隊友（合成）';
      else if (/armorPer/.test(l)) ARM_LINE[k] = '神官光盾'; else if (/R0\.armor/.test(l)) ARM_LINE[k] = '戰吼（右鍵升級）'; else if (/function gemArmor/.test(l)) ARM_LINE[k] = '開打護甲寶石';
      if (/p\.dashT = D\.time/.test(l)) INV_LINE[k] = '衝刺'; else if (/p\.dInv = Math\.max\(p\.dInv, dur \+ 0\.1\)/.test(l)) INV_LINE[k] = '右鍵衝過去'; else if (/^\s*lunge:/.test(l)) INV_LINE[k] = '突進（特性）';
      else if (/^\s*parry:/.test(l)) INV_LINE[k] = '撥刀（特性）'; else if (/begin: \(p, d\) => \{ p\.dInv/.test(l)) INV_LINE[k] = '架勢起手'; else if (/guardNext = 0/.test(l)) INV_LINE[k] = '反擊架式（遺物）';
      if (/hitEnemy\(e, dmg, by, \{ stun, heavy/.test(l)) HIT_LINE[k] = '把怪撞到牆'; else if (/hitEnemy\(e, n \* per/.test(l)) HIT_LINE[k] = '右鍵引爆毒'; else if (/L\.dmg \+ extra/.test(l)) HIT_LINE[k] = '丟的瓶子落地';
      else if (/D\.quakeDmg/.test(l)) HIT_LINE[k] = '右鍵震'; else if (/dmg \* K\.share/.test(l)) HIT_LINE[k] = '電傳到旁邊的怪'; else if (/D\.blast\)/.test(l)) HIT_LINE[k] = '右鍵炸飛';
      else if (/hitEnemy\(e, R0\.dmg, p\.slot, \{ ignoreShield: 1, stun: R0\.hold/.test(l)) HIT_LINE[k] = '右鍵鏟起'; else if (/R0\.pryDmg/.test(l)) HIT_LINE[k] = '右鍵撬王'; else if (/wallDmg: R0\.wallDmg, wallStun: R0\.wallStun, pile/.test(l)) HIT_LINE[k] = '右鍵拋出'; });
    for (const q of W.players) { let v = q.dInv || 0; Object.defineProperty(q, 'dInv', { enumerable: true, configurable: true, get: () => v, set: n => { if (n > v) { const at = stackAt(); q.__invSrc = INV_LINE[at] || at; } v = n; } }); }
    for (const q of W.players) { let v = q.armor || 0; Object.defineProperty(q, 'armor', { enumerable: true, configurable: true, get: () => v, set: n => { if (n > v) { const at = stackAt(), S = PB.armSrc[q.char] = PB.armSrc[q.char] || {}, k = ARM_LINE[at] || at; S[k] = (S[k] || 0) + (n - v); if (/戰吼/.test(k)) PB.roarGame[PB.gi] = (PB.roarGame[PB.gi] || 0) + (n - v); } v = n; } }); }
    // 傷害來源：牌打中（ACT_APPLY.hit 帶的招式：牌名、右鍵）＋其他照呼叫 hitEnemy 的那一行
    const AA = G.vm('ACT_APPLY'), h0 = AA.hit; let cur = null;
    AA.hit = (p, m) => { const d = G.vm('moveDef')(p, m.key); const x = G.vm('KEY_RE').exec(String(m.key)), c = x && G.vm('findCard')(p.slot, +x[1]), f = c && (x[2] != null ? (c.fu || [])[+x[2]] : c), mods = x ? [...x[5]].map(ch => KEY_MOD[ch]).filter(Boolean).concat(x[4] != null ? ['蓄力'] : []) : [];
      cur = !d ? null : /^rmb/.test(m.key) ? `右鍵${G.CHARS[p.char].rmb.name}` : (f && G.CARDS[f.id] ? G.CARDS[f.id].name : m.key) + (mods.length ? `（${mods.join('、')}）` : ''); try { return h0(p, m); } finally { cur = null; } };
    const he = G.vm('hitEnemy');
    g.__heRec = (e, slot, t0) => { const q = W.players.find(x => x.slot === slot); if (!q) return; const v = (e.taken || 0) - t0; if (!(v > 0)) return; const D = PB.dmgSrc[q.char] = PB.dmgSrc[q.char] || {}, at = cur ? null : stackAt(), k0 = cur || HIT_LINE[at] || at, k = k0 === '右鍵震' ? ({ ram: '右鍵衝撞（震一圈）', leap: '右鍵跳劈（落地）' }[G.CHARS[q.char].rmb.kind] || '右鍵震') : k0; D[k] = (D[k] || 0) + v; };
    const STR_LINE = { 'R0.str': '戰吼', rmbStr: '合成 傷害＋右鍵', armorStr: '合成 護甲被打光', mateStr: '合成 隊友倒地' }, SL = {};
    for (const [i, l] of require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'sim.js'), 'utf8').split('\n').entries()) for (const k in STR_LINE) if (l.includes('giveStr') && l.includes(k)) SL[`sim.js:${i + 1}`] = STR_LINE[k];
    g.__strSrc = (q, n) => { const at = stackAt(), S = PB.strSrc[q.char] = PB.strSrc[q.char] || {}, k = SL[at] || at; S[k] = (S[k] || 0) + n; };
    // 右鍵冷卻被縮短：giveTo 標來源（充能＝給別人、回氣、合成 防禦＋右鍵、清冷卻），其他照改 cd 的那一行（收割）；每次右鍵開始記間隔
    const CD_LINE = {}; for (const [i, l] of require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'sim.js'), 'utf8').split('\n').entries()) {
      const k = `sim.js:${i + 1}`; if (/p\.cd = Math\.max\(0, p\.cd - dt\)/.test(l)) CD_LINE[k] = 'tick'; else if (/p\.cd = R0\.cd \*/.test(l)) CD_LINE[k] = 'start'; else if (/G\.regen\) giveTo/.test(l)) CD_LINE[k] = '回氣'; else if (/GF\.hurtCd/.test(l)) CD_LINE[k] = '合成 防禦＋右鍵'; else if (/reap/.test(l) && /p\.cd = 0/.test(l)) CD_LINE[k] = '收割（右鍵升級）'; }
    let cdSrc = null; g.__cdSrc = (q, p, k) => { cdSrc = k === 'cdclear' ? '清冷卻（合成 右鍵＋幫隊友）' : q !== p ? '充能（隊友寶石）' : CD_LINE[stackAt()] || stackAt(); };
    g.__cdEnd = () => { cdSrc = null; };
    G.vm(`(() => { const o = giveTo; giveTo = function (q, p, g, v) { if (g === 'cd' || g === 'cdclear') __cdSrc(q, p, g); try { return o(q, p, g, v); } finally { __cdEnd(); } }; })()`);
    for (const q of W.players) { let v = q.cd || 0, last = null, full = 0; Object.defineProperty(q, 'cd', { enumerable: true, configurable: true, get: () => v, set: n => { const at = cdSrc ? null : stackAt(), w = cdSrc || CD_LINE[at] || at;
      if (w === 'start') { const N0 = PB.rmbN[q.char] = PB.rmbN[q.char] || {}, F = PB.rmbFast[q.char] = PB.rmbFast[q.char] || {}; N0[PB.gi] = (N0[PB.gi] || 0) + 1; if (last != null && W.t - last < full - 0.05) F[PB.gi] = (F[PB.gi] || 0) + 1; last = W.t; full = n; }
      else if (n < v && w !== 'tick') { const C = PB.cdCut[q.char] = PB.cdCut[q.char] || {}; C[w] = (C[w] || 0) + (v - n); } v = n; } }); }
    g.__strRec = q => { const M = PB.strMax[q.char] = PB.strMax[q.char] || []; M[PB.gi] = Math.max(M[PB.gi] || 0, q.str); };   // 力量最高同時幾層（每局）
    G.vm(`(() => { const o = giveStr; giveStr = function (p, n, by) { if (p) __strSrc(p, n); o(p, n, by); if (p) __strRec(p); }; })()`);
    G.vm(`(() => { const o = hitEnemy; hitEnemy = function (e, base, slot, mods) { const t0 = e ? (e.taken || 0) : 0; const r = o(e, base, slot, mods); if (e && slot) __heRec(e, slot, t0); return r; }; })()`);
  }
  // 連擊：每人存的層數記下是誰給的（self 或給的人），用掉（chainGo）時算給的人的
  { const pool = {}, sync = () => { for (const q of W.players) { const L = pool[q.slot] = pool[q.slot] || []; if (q.chain < L.length) L.length = Math.max(0, q.chain); while (L.length < q.chain) L.push('self'); } };
    W.onFx = ev => { if (ev.k === 'gift' && ev.g === 'chain') { const q = W.players.find(x => x.slot === ev.s), L = pool[ev.s] = pool[ev.s] || [], giver = W.players.find(x => x.slot === ev.by);   // 事件發出來時那一層已經加上去了：前面補自己的，最後一層才是給的
      if (L.length > q.chain - 1) L.length = Math.max(0, q.chain - 1); while (L.length < q.chain - 1) L.push('self');
      if (L.length < q.chain && giver) { L.push(giver.char); (RALLY[giver.char] = RALLY[giver.char] || { given: 0, used: 0 }).given++; } } };
    W.onLocalFx = ev => { if (ev.k === 'chainGo') { const L = pool[ev.s] || []; for (const x of L.splice(0, ev.n)) if (x !== 'self') (RALLY[x] = RALLY[x] || { given: 0, used: 0 }).used++; } };
    W.__chainSync = sync; }
  const bs = W.players.map((p, i) => ({ side: i % 2 ? 1 : -1 })), crack = g % 2 === 0;
  let t = 0, route = '', lastRoom = -1, lastFloor = -1, eliteNow = null;
  while (W.mode === 'fight' && t < 1500) {
    const lead = W.players.find(q => !q.gone) || W.players[0];
    if (lead.room !== lastRoom || Run.floor !== lastFloor) { lastRoom = lead.room; if (Run.floor !== lastFloor) { route += (route ? '｜' : ''); lastFloor = Run.floor; } route += G.ROOM_KINDS[G.roomOf(lead).kind].mark; }
    if (G.roomCalm(G.roomOf(lead)) && !lead.go && W.players.every(q => q.gone || q.room === lead.room)) calm(G, crack, lead);
    W.players.forEach((p, i) => G.stepPlayer(p, bot(G, p, bs[i]), DT));
    W.__chainSync();
    for (const c of W.tele) if (c.r === 115 && !TELE0[c.id]) { TELE0[c.id] = {}; for (const q of W.players) TELE0[c.id][q.slot] = Math.round(Math.hypot(c.x - q.x, c.y - q.y)); }   // 鑽地的圈出現那一刻人在哪
    for (const p of W.players) {   // 換房間：記上一間打完幾輪
      const L = p.lapS = p.lapS || { room: p.room, laps: 0, t: 0, full: false };
      if (L.room !== p.room) { const k = Run.rooms[L.room] && Run.rooms[L.room].kind; if (FIGHT_KINDS.includes(k)) roomLaps.push(p.cstat.laps - L.laps); Object.assign(L, { room: p.room, laps: p.cstat.laps, t: W.t, full: false }); }
      if (!L.full && p.lapR >= G.CFG.LAP.redMax) { L.full = true; redFull.push(W.t - L.t); }
    }
    const fr0 = W.room != null ? G.fightRoom() : null, hk = fr0 && HARD[fr0.kind] && !G.flowDone(fr0) ? fr0.kind : null, tk0 = hk ? W.players.reduce((v, q) => v + W.stats[q.slot].taken, 0) : 0;
    G.worldUpdate(DT); t += DT;
    if (hk) smashNow[hk][Run.floor] = (fr0.broke || []).length;
    if (hk) { hardNow[hk][0] += DT; hardNow[hk][1] += W.players.reduce((v, q) => v + W.stats[q.slot].taken, 0) - tk0; }
    if (W.room != null) { const fr = G.fightRoom(); if (fr && fr.kind === 'fight') { fightT[Run.floor + ':' + fr.id] = (fightT[Run.floor + ':' + fr.id] || 0) + DT;
      const es = G.allEnemies(); FIELD.n += es.length; FIELD.frames++;
      for (const q of G.vm('fighters')()) { FIELD.near += es.filter(e => G.dist(e, q) < 250).length; FIELD.pf++; } } }
    if (W.boss && W.boss.m && W.boss.m !== MV.cur) { MV.cur = W.boss.m; MV.list.push([G.BOSSES[W.boss.kind].name, W.boss.m]); }
    const er = Run.rooms.find(r => r.kind === 'elite');
    if (er && W.room === er.id) eliteNow = [Run.floor, er.list[0][0]];
    else if (eliteNow && G.flowDone(Run.rooms.find(r => r.kind === 'elite') || {})) { (eliteRec[eliteNow[1]] = eliteRec[eliteNow[1]] || [0, 0])[0]++; eliteNow = null; }
  }
  if (eliteNow && !(W.result && W.result.win)) { (eliteRec[eliteNow[1]] = eliteRec[eliteNow[1]] || [0, 0])[1]++; eliteNow = null; }
  if (W.result && W.result.win) wins++;
  else if (W.boss) bossLeft.push(Math.round(100 * W.boss.hp / W.boss.maxhp) + '%');
  if (!(W.result && W.result.win)) { const r = G.roomOf(W.players[0]), k = r ? r.kind : '?', key = `${W.result ? '' : '超時・'}第${Run.floor + 1}層${{ fight: '戰鬥', elite: '精英', boss: '王' }[k] || G.ROOM_KINDS[k].name}`; LOSS[key] = (LOSS[key] || 0) + 1; }
  for (const k in HARD) { HARD[k].push(hardNow[k].slice()); hardNow[k] = [0, 0]; SMASH[k].push(...Object.values(smashNow[k])); smashNow[k] = {}; }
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
    const cr = crit[p.char] = crit[p.char] || { room: { all: 0, crit: 0, src: {} }, boss: { all: 0, crit: 0, src: {} } };   // 爆擊：一般房、王戰分開，照破綻來源
    for (const k of ['room', 'boss']) { cr[k].all += st.crit[k].all; cr[k].crit += st.crit[k].crit; for (const s in st.crit[k].src) cr[k].src[s] = (cr[k].src[s] || 0) + st.crit[k].src[s]; }
    heal[p.char] = (heal[p.char] || 0) + st.heal; downs[p.char] = (downs[p.char] || 0) + st.downs;
    for (const [id, n] of Object.entries(st.played)) played[id] = (played[id] || 0) + n;
  }
  for (const p of W.players) (deckJson[p.char] = deckJson[p.char] || { team: TEAM.join(','), decks: [] }).decks.push(JSON.parse(JSON.stringify(Run.decks[p.slot])));
  lastDecks = W.players.map(p => `${p.char}（${Run.gold[p.slot]} 金）：${Run.decks[p.slot].map(c => G.cardName(c) + (c.tr.length ? '[' + c.tr.map(t => G.TRAITS[t].name).join('・') + ']' : '')).join('、')}｜遺物 ${Run.relics[p.slot].map(id => G.RELICS[id].name).join('、') || '無'}｜右鍵升級 ${Run.ups[p.slot].map(id => G.vm('RMB_UPS')[id].name).join('、') || '無'}`).join('\n');
}
console.log(`隊伍：${TEAM.join('＋')}，${N} 局：通關 ${wins}；平均 ${(times.reduce((a, b) => a + b, 0) / N).toFixed(0)} 秒；結束在：${ends.join(',')}`);
console.log('走過的房間：' + routes.join('  '));
if (bossLeft.length) console.log('輸在王戰時王還剩：' + bossLeft.join(' '));
console.log('王房／精英房（每局，打幾秒／全隊掉血）：' + Object.entries({ boss: '王房', elite: '精英房' }).map(([k, n]) => `${n} 平均 ${(HARD[k].reduce((a, b) => a + b[0], 0) / N).toFixed(0)} 秒／${(HARD[k].reduce((a, b) => a + b[1], 0) / N).toFixed(0)} 血（${HARD[k].map(x => x[0].toFixed(0) + '/' + x[1].toFixed(0)).join(' ')}）`).join('；'));
console.log(`人數難度：一般戰鬥場上平均 ${(FIELD.n / Math.max(1, FIELD.frames)).toFixed(1)} 隻、每人身邊 250 內平均 ${(FIELD.near / Math.max(1, FIELD.pf)).toFixed(2)} 隻；王房每人掉血（每局）${(HARD.boss.reduce((a, b) => a + b[1], 0) / N / TEAM.length).toFixed(0)}`);
if (PROBE) { const H = {}; for (const [bn, m] of MV.list) { const k = `${bn}・${m.id}`, h = H[k] = H[k] || [0, 0]; h[0]++; h[1] += Object.keys(m.__hit || {}).length; }
  console.log('[probe] 王每招平均打中幾人（出了幾次）：' + Object.entries(H).map(([k, [n, v]]) => `${k} ${(v / n).toFixed(2)}（${n}）`).join('、')); }
if (fightAll.length) console.log(`戰鬥房：${fightAll.length} 間，平均 ${(fightAll.reduce((a, b) => a + b, 0) / fightAll.length).toFixed(0)} 秒，最久 ${Math.max(...fightAll).toFixed(0)} 秒`);
console.log('碎掉的障礙物（每間）：' + Object.entries({ boss: '王房', elite: '精英房' }).map(([k, n]) => `${n} 平均 ${(SMASH[k].reduce((a, b) => a + b, 0) / Math.max(1, SMASH[k].length)).toFixed(1)}（${SMASH[k].join(' ')}）`).join('；'));
if (Object.keys(eliteRec).length) console.log('精英：' + Object.entries(eliteRec).map(([k, [w, l]]) => `${G0.ENEMIES[k].name} 贏 ${w} 輸 ${l}`).join('、'));
console.log(`最後升到：${levels.join(' ')}；1P 最後幾張牌：${deckN.join(' ')}`);
console.log('最後一局的牌組：');
console.log(lastDecks);
// 每一局最後的牌組存給 value.js 算「整副牌打一輪」：這次有的角色整個換掉，別的隊伍跑過的角色留著
{ const fs = require('fs'), path = require('path'), F = path.join(__dirname, 'out', 'smoke_decks.json'); let o = {};
  try { o = JSON.parse(fs.readFileSync(F, 'utf8')); } catch (e) { }
  Object.assign(o, deckJson); fs.mkdirSync(path.dirname(F), { recursive: true }); fs.writeFileSync(F, JSON.stringify(o)); }
console.log('翻到幾次（全部局加起來）：' + Object.entries(played).sort((a, b) => b[1] - a[1]).map(([id, n]) => `${G0.CARDS[id].name} ${n}`).join('、'));
console.log('輸在哪：' + (Object.entries(LOSS).map(([k, n]) => `${k} ${n}`).join('、') || '沒輸'));
for (const ch of Object.keys(HURT)) { const H = HURT[ch], tot = Object.values(H).reduce((a, b) => a + b, 0); console.log(`受傷照怪分（${ch}，每局）：` + Object.entries(H).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${(G0.ENEMIES[k] && G0.ENEMIES[k].name) || (k.startsWith('boss:') ? G0.BOSSES[k.slice(5)].name : k)} ${(v / N).toFixed(0)}（${Math.round(100 * v / tot)}%）`).join('、') + `｜護甲擋掉 ${((ARMOR[ch] || 0) / N).toFixed(0)}`); }
for (const [bn, K] of Object.entries(BOSSMV)) { const tot = Object.values(K).reduce((a, b) => a + b, 0); console.log(`${bn}每一招（全隊，每局）：` + Object.entries(K).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / N).toFixed(0)}（${Math.round(100 * v / tot)}%）`).join('、')); }
if (PROBE) {
  for (const [bn, K] of Object.entries(BOSSMV)) { const A = PB.bossArm[bn] || {}, R = PB.bossRaw[bn] || {}, f = v => ((v || 0) / N).toFixed(0);
    console.log(`[probe] ${bn}每一招（全隊，每局）打中的原始傷害→減傷吃掉／護甲吃掉／扣到血：` + Object.keys(R).sort((x, y) => R[y] - R[x]).map(k => `${k} ${f(R[k])}→${f(R[k] - (A[k] || 0) - (K[k] || 0))}／${f(A[k])}／${f(K[k])}`).join('、')); }
  for (const [ch, S] of Object.entries(PB.armSrc)) console.log(`[probe] 護甲（${ch}，每局）：擋掉 ${((ARMOR[ch] || 0) / N).toFixed(0)}；拿到 ` + Object.entries(S).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / N).toFixed(0)}`).join('、'));
  for (const ch of new Set([...Object.keys(PB.cdCut), ...Object.keys(PB.rmbN)])) { const C = PB.cdCut[ch] || {}, n = PB.rmbN[ch] || {}, f = PB.rmbFast[ch] || {}, sum = o => Object.values(o).reduce((a, b) => a + b, 0);
    console.log(`[probe] 右鍵冷卻被縮短（${ch}，每局秒）：` + (Object.entries(C).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / N).toFixed(1)}`).join('、') || '無') + `；右鍵每局 ${(sum(n) / N).toFixed(1)} 次、間隔不到原冷卻 ${(sum(f) / N).toFixed(1)} 次`); }
  for (const [ch, S] of Object.entries(PB.strSrc)) console.log(`[probe] 力量從哪來（${ch}，每局幾層）：` + Object.entries(S).map(([k, v]) => `${k} ${(v / N).toFixed(1)}`).join('、'));
  for (const [ch, M] of Object.entries(PB.strMax)) console.log(`[probe] 力量最高同時幾層（${ch}，每局）：${Array.from({ length: N }, (_, i) => M[i] || 0).join(' ')}`);
  console.log(`[probe] 每局戰吼給全隊的護甲：${Array.from({ length: N }, (_, i) => Math.round(PB.roarGame[i] || 0)).join(' ')}`);
  for (const [bn, B] of Object.entries(PB.block)) console.log(`[probe] ${bn}的攻擊被無敵擋掉（每局次數）：` + Object.entries(B).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / N).toFixed(1)}`).join('、'));
  for (const [ch, D] of Object.entries(PB.dmgSrc)) { const tot = Object.values(D).reduce((a, b) => a + b, 0); console.log(`[probe] 傷害來源（${ch}，每局 ${(tot / N).toFixed(0)}）：` + Object.entries(D).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / N).toFixed(0)}`).join('、')); }
}
if (BUR.length) { const avg = i => (BUR.reduce((s, x) => s + (x[i] || 0), 0) / BUR.length).toFixed(0); console.log(`巨蟲鑽地打中 ${BUR.length} 次（圈 115，打中算 115＋人半徑一半）：圈出現時離圈心平均 ${avg(0)}（${BUR.map(x => x[0]).join(' ')}）；打中時平均 ${avg(1)}（${BUR.map(x => x[1]).join(' ')}）；打中時衝刺在冷卻 ${BUR.filter(x => x[2]).length} 次`); }
for (const [ch, R] of Object.entries(RALLY)) console.log(`接力的連擊（${ch} 給隊友，每局）：給 ${(R.given / N).toFixed(1)} 層、被用掉 ${(R.used / N).toFixed(1)} 層（一層 +${G0.CFG.CARD.chainDmg}，打中幾隻加幾次：至少 ${(R.used * G0.CFG.CARD.chainDmg / N).toFixed(0)} 傷害）`);
{ const SRC = { stun: '暈', rec: '怪喘', rest: '王休息' }, pc = (a, b) => b ? Math.round(a / b * 100) + '%' : '-';
  const one = c => c.crit ? `${pc(c.crit, c.all)}（${Object.keys(c.src).map(s => SRC[s] + ' ' + pc(c.src[s], c.all)).join('、')}）` : pc(0, c.all);
  console.log('爆擊佔傷害（爆擊那幾下的傷害／全部）：' + Object.keys(crit).map(k => `${k} 一般房 ${one(crit[k].room)}、王戰 ${one(crit[k].boss)}`).join('；')); }
console.log('每局平均傷害：' + Object.keys(dmg).map(k => `${k} ${(dmg[k] / N).toFixed(0)}（幫隊友多打 ${(assist[k] / N).toFixed(0)}，受傷 ${(taken[k] / N).toFixed(0)}，倒地 ${(downs[k] / N).toFixed(1)}${heal[k] ? `，祈禱回血 ${(heal[k] / N).toFixed(0)}` : ''}）`).join('、'));
const avg = a => (a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : '－');
console.log(`一招：平均 ${(CS.cards / Math.max(1, CS.combos)).toFixed(2)} 張（${CS.combos} 招）；接縫 紅 ${CS.seams.R}、藍 ${CS.seams.B}、黃 ${CS.seams.Y}；斷招 衝刺 ${CS.brk.dash}、右鍵 ${CS.brk.rmb}；藍的喘裡衝刺 ${CS.blueDash}；黃一組最大的一個數字 ${Math.round(ymax)}`);
console.log(`打完一輪：每間打架的房平均 ${avg(roomLaps)} 輪（${roomLaps.length} 間）；紅的層數疊滿平均 ${avg(redFull)} 秒（${redFull.length} 次）；最後一張右頭 ${['R', 'B', 'Y', '-'].map(k => `${{ R: '紅', B: '藍', Y: '黃', '-': '空白' }[k]} ${CS.endCol[k] || 0}`).join('、')}`);
console.log(`休息：回血 ${FZ.rest.heal}、刪牌 ${FZ.rest.remove}、融合 ${FZ.rest.fuse}；融合 ${FZ.at.fusion + FZ.at.rest} 次（融合台 ${FZ.at.fusion}、休息 ${FZ.at.rest}），接法 紅 ${FZ.col.R}、藍 ${FZ.col.B}、黃 ${FZ.col.Y}、特別配方 ${FZ.col.rc}`);
console.log(`寶石（每人每局平均）：手上 ${avg(GM.got)}（寶石欄＋孔裡）、嵌上 ${avg(GM.on)}、亮 ${avg(GM.lit)}、寶石欄剩 ${avg(GM.bag)}；敲碎一共 ${GM.smash} 顆`);
console.log(`寶石合成（全部局最後的牌組）：同一類 ${GM.same}、新效果 ${Object.entries(GM.combo).map(([k, n]) => `${k} ${n}`).join('、') || '無'}`);
{ const n = EC.gold.length || 1, f = o => Object.entries(o).map(([k, v]) => `${k} ${v}`).join('、') || '無';
  console.log(`升級：每局平均 ${avg(EC.lv)} 次（${EC.lv.join(' ')}）；三選一出現 ${f(EC.shown)}；選了 ${f(EC.chose)}；強化一共 ${EC.upg} 次`);
if (GROWTH) { const L = Math.max(...Object.values(GROW).map(R => R.length)), cell = a => a && a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(0).padStart(4) + `(${a.length})` : '    －   ';
  console.log(`成長（整副牌每秒傷害，deckLap；欄＝第幾次升級選完，0＝開局；括號＝幾筆）：\n  角色     ` + [...Array(L).keys()].map(i => String(i).padStart(4) + '     ').join(''));
  for (const [ch, R] of Object.entries(GROW)) console.log('  ' + ch.padEnd(8) + [...Array(L).keys()].map(i => cell(R[i])).join(' ')); }
  console.log(`商店：買了 ${f(EC.buy)}；賣寶石 ${EC.sell} 顆；每人每局花 ${(EC.spent / n).toFixed(1)}、最後剩 ${avg(EC.gold)} 金幣（收入約 ${((EC.spent + EC.gold.reduce((a, b) => a + b, 0)) / n).toFixed(1)}）；遺物每人 ${avg(EC.relics)} 個；密室抽到（最後那層）${f(EC.prize)}`); }
