// 電腦玩家打一整局（每層：起點 → 自己走房間 → 王 → 下一層），抓程式錯誤、看大概打多久
//   平靜的房間：電腦把能做的都做掉（runAuto：拿牌、遺物、融合、休息、商店），然後選一個門走（autoDoor：先走沒去過的，都去過就去王房）
//   一半的機會去打開密室的裂牆
//   印出：通關幾局、打多久、走過的房間、升到幾級、每人最後的牌組和遺物、每種牌翻到幾次、一招的統計（幾張、紅藍黃、斷招、打完一輪）
//   node smoke.js [--n=5] [--team=blade,alch,guard] [--elite=lich] [--boss=queen 第 1 層的王；queen@2 換第 2 層的] [--probe] [--growth] [--build=good|random|rmb] [--mix 招式三選一隨機拿] [--mix2 左鍵排相鄰不同色，不放收尾] [--duo 剛好兩串不同色、各 2 招，開局就發] [--tri 選牌買牌先湊滿三色各 2 種招] [--mono 左鍵排只有一種顏色，開局發 3 招] [--one 只拿開局那一招的同名牌、強化全插它] [--relic=quick,thick@2 開局（或到第 2 層）就帶這些遺物] [--meta=half|max 場外成長半滿（血 2、傷害 1、水瓶 1、角色 5 級、解鎖一半的新遺物）／全滿（9 級、帶厚棺）；--s2 用第二種開局] [--cellar=all|none|id,id 地窖掀開哪些] [--boost=exec@2 開局多一張強化] [--grade=3 級數] [--cell=old 加格台都拿格子] [--react=0.3,0.5] [--miss=0.25]（--build：有湊 build／隨便選，見 build.js；--react：幾秒後才反應；--miss：每個危險有多少機會沒注意到；--elite：每層的精英都換成這一隻，看打不打得過；--elite=brood@2 只換第 2 層；--growth：每次升級選完印整副牌每秒傷害表）
//   電腦玩家怎麼打在 bot.js、打得怎樣的數字在 bot_stats.js
'use strict';
const { loadGame } = require('./load'), { makeBots } = require('./bot'), { makeBuild } = require('./build'), STAT = require('./bot_stats');
const args = Object.fromEntries(process.argv.slice(2).map(a => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v === undefined ? true : v]; }));
const GROWTH = !!args.growth, PROBE = !!args.probe, N = Number(args.n || 5), TEAM = String(args.team || 'blade,alch,guard').split(','), DT = 1 / 60;

const NORMB = !!args.normb;   // --normb：完全不按右鍵（排牌也不算右鍵）
const BUILD = args.build || '', HANDS = { react: args.react && String(args.react).split(',').map(Number), miss: Number(args.miss || 0), try: args.try };
if (HANDS.react && !(HANDS.react.length === 2 && HANDS.react.every(v => v >= 0))) throw new Error('--react 要兩個數字，例 --react=0.3,0.5');
const DPS = {}, dpsAdd = (ch, k, v) => { const R = DPS[ch] = DPS[ch] || { f2: [], end: [] }; R[k].push(v); };   // 整副牌每秒傷害：進第 2 層時、最後

// 平靜的房間：整理完就走；電腦全隊跟著第一個人走同一個門（人在不同房間要真人才測得出來）；一半機會先打開密室
function calm(G, crack, p) {
  const { W } = G, r = G.roomOf(p);
  for (const q of W.players) G.__build(q.slot);
  if (r.hidden && !r.revealed && crack) { const dp = G.crackPos(r); Object.assign(p, G.vm('clampTo')(r, dp.x, dp.y, 60)); G.applyAct(p, { k: 'crack' }); }
  const d = G.autoDoor(p);
  if (d === 'down') { Object.assign(p, G.vm('roomMid')(r)); G.applyAct(p, { k: 'down' }); return; }
  const e = G.vm('doorEnd')(r, d), from = p.room;   // 站到走道另一頭（隔壁裡面一點）
  for (const q of W.players) if (!q.gone && q.room === from && !q.down) { q.x = e.x; q.y = e.y; G.applyAct(q, { k: 'door', d, x: e.x, y: e.y }); }
}

// 整副牌每秒傷害（跟 value.js 同算法：遊戲的 deckLap）
const growRec = (G, slot, i) => { const p = G.W.players.find(q => q.slot === slot); if (!p) return; const R = GROW[p.char] = GROW[p.char] || []; (R[i] = R[i] || []).push(G.vm('deckLap')(slot).dps); };
const FN = { col: { win: {}, all: {} }, len: {}, dmg: {}, mix: {}, row: {}, bst: {}, par: [0, 0], offer: [0, 0], own: [], duo: {}, shape: {}, brk: {}, runs: 0, dz: [], cn: {} };   // 同色成串、收尾的統計
const G0 = loadGame(); const finSet = G => { if (args.finhp) G.CFG.WAVES.hp = +args.finhp; if (args.hurt) for (const k in G.CFG.HIT.mul) G.CFG.HIT.mul[k] = +args.hurt; if (args.pry) G.CHARS.digger.rmb.pryDmg = +args.pry; if (args.finpct != null) for (const F of Object.values(G.vm('FIN_COLS'))) F.pct = [+args.finpct]; }; finSet(G0); const FT = G0.vm('FIN_COLS'), FCOLS = Object.keys(FT), COLOR = args.color ? FCOLS.find(k => k === args.color || FT[k].cn === args.color) : null; if (args.color && !COLOR) throw new Error('--color 只有 ' + FCOLS.map(k => FT[k].cn).join('、'));   // --color=紅：只走這一色（build.js）
   // --finpct=0：比例改成一個數字（0＝不出收尾）；--hurt=1.25：王、每層的怪打人的倍率（CFG.HIT.mul）全改成這個；--pry=80：掘墓人撬王的傷害
const CURL = [];   // 刺甲蟲每次縮起來：n 反彈幾下、by 哪種東西彈的、go 縮著時又出手幾次、old 縮著時還沒再出手就彈的（縮之前就按下的招）
const EL = []; let elNow = null;   // EL：每場打精英 {角色, 哪隻, 第幾層, 贏了沒, 進場剩幾 %, 左鍵排幾招, 有色幾張（含備用）, 強化幾張, h 每一招扣多少血, 倒在誰, 倒在哪一招}
const EL_MV = { 'lich/7': '骨彈', 'bones/7': '骷髏兵咬', 'butcher/12': '碰到', 'butcher/24': '大砍', 'mite/6': '屍蟲咬', 'brood/14': '碰到', 'brood/9': '吐酸', 'brood/11': '噴酸', 'brood/4': '地上的酸', 'butcher/18': '掃刀／鉤空砸地', 'butcher/16': '甩鏈', 'lich/14': '留火', 'lich/12': '追火', 'horn/16': '甩角／跺地', 'horn/14': '落石', 'horn/22': '衝撞', 'spike/16': '鐮刀腳', 'spike/20': '滾', 'spike/8': '射刺', 'spike/6': '反彈' };
const EL_ST = { 'general/cut': '三連斬', 'general/flail': '亂揮', 'general/thrust': '突刺', 'general/toss': '擲頭', 'general/blind': '擲頭', 'skull/gaze': '頭瞪人', 'general/move': '飄著的頭瞪人', 'general/pant': '飄著的頭瞪人', 'casket/suck': '咬', 'casket/hang': '壓人', 'casket/roll': '橫滾' };   // 傷害一樣的招多：看牠正在做什麼
const BF = [], PRY = [0, 0, 0, 0], CG = [];   // BF：每場王 {名字, 幾秒, 全隊掉血, 贏了沒}；PRY：撬王幾次、傷害、撬精英（和有甲的）幾次、傷害；CG：每人每局有色牌怎麼來的（數「第幾間」用沒去過的房間，走回頭路不算）
for (const c of TEAM) if (!G0.CHARS[c]) throw new Error(`--team 沒有這個角色：${c}（有 ${Object.keys(G0.CHARS).join(',')}）`);
// 一招的統計：每間打架的房打完幾輪、紅的層數進房後幾秒疊滿、黃一組打出最大的數字
const CS = { combos: 0, cards: 0 }, roomLaps = [];
const FIGHT_KINDS = ['fight', 'elite', 'boss'];
// 融合、休息：休息三選一各幾次、融合選了哪種接法（配方另算）、在哪融（融合台／休息）
// 寶石：每人拿到（寶石欄＋孔裡）／嵌上／亮的顆數、寶石欄剩幾顆、敲碎幾顆（每局最後算）
// 經濟（步驟 5）：升級幾次、升級出了／選了哪種、強化幾次、買了什麼、賣幾顆、花了多少、最後剩多少金幣、遺物幾個
const EC = { lv: [], buy: {}, sell: 0, spent: 0, gold: [], relics: [], prize: {} };
const FZ = { heal: 0, boost: 0 }, CELL = [0, 0];   // CELL：加格台拿格子幾次、升級強化幾次
const NEWC = ['groundcut', 'hookcut', 'windcut', 'holyray', 'halo', 'tridart', 'pushvial', 'shieldslam', 'hookspade'], CN = id => loadGame().CARDS[id].name;   // 新牌：每張牌那行前面打 ★
const LICH = {}, LHIT = {}, SHOT = {}, MISS = {};
let wins = 0; const times = [], ends = [], dmg = {}, assist = {}, taken = {}, heal = {}, downs = {}, played = {}, routes = [], bossLeft = [], levels = [], deckN = [], crit = {};
let lastDecks = '', deckJson = {};
const fightT = {}, HARD = { boss: [], elite: [] }, hardNow = { boss: [0, 0], elite: [0, 0] }, HP_IN = {}, hpSeen = new Set(), roomIn = { k: '', hp: 0 };   // roomIn：這間打架的房進房時全隊平均剩幾 %（死在哪那行印）
// HP_IN：進王房、精英房那一刻全隊平均剩幾 %（層＋房 → 每場 [剩幾 %, 過了沒]）
   // 王房／精英房：每局打幾秒、全隊掉多少血   // 每間戰鬥房開打到清完幾秒（層:房）；每局清空前併進 fightAll
const fightAll = [];
const FIELD = { n: 0, frames: 0, near: 0, pf: 0 }, MV = { cur: null, list: [] };   // 一般戰鬥場上幾隻、每人身邊 250 內幾隻（每幀取樣）；王的每一招（--probe：打中幾個人）
// 步驟 6（企劃要的證據）：輸在哪（房型＋第幾層）、受傷照怪的種類分、護甲擋掉多少、接力給隊友的連擊用掉幾層
const TELE0 = {};
// --probe（企劃 12-11：有守墓騎士那隊王打不到人，查原因）：王每招扣血／護甲吃掉、護甲從哪來、王的攻擊被無敵擋掉、每人傷害照來源拆
const PB = { bossArm: {}, bossRaw: {}, armSrc: {}, block: {}, dmgSrc: {}, roarGame: [], strMax: {}, strSrc: {}, cdCut: {}, rmbN: {}, rmbFast: {} }, PB_LAST = {};
const stackAt = () => { const m = (new Error().stack || '').split('\n').map(l => l.match(/\b(sim|floor|cards|relics|enemies|boss)\.js:(\d+)/)).find(Boolean); return m ? `${m[1]}.js:${m[2]}` : '?'; };
const ARM_LINE = {}, INV_LINE = {}, HIT_LINE = {};   // 開局時照原始碼找：哪一行是哪種護甲／閃身無敵／傷害（行號會變，用內容認）
const KEY_MOD = { '!': '收尾', '%': '架勢反擊', '^': '先手', '*': '重箭' };
const FLP = [[0, 0], [0, 0], [0, 0]];   // 每層 [走到幾局, 過了幾局]
const DIED = [], LOSS = {}, HURT = {}, ARMOR = {}, RALLY = {}, BOSSMV = {}, BUR = [];   // BUR：巨蟲鑽地打中的每一次 [圈出現時離圈心, 打中時離圈心, 那時衝刺還在冷卻嗎]   // BOSSMV[王][招] 全隊被打掉的血   // HURT[角色][怪] 扣的血；ARMOR[角色] 護甲吃掉的；RALLY[給的人角色] = { given, used }
const GROW = {}, growAt = {};   // --growth：GROW[角色][第幾次升級] = [整副牌每秒傷害…]（0＝開局）；growAt[slot]＝這局升級幾次了
const SMASH = { boss: [], elite: [] }, smashNow = { boss: {}, elite: {} };   // 每間王房／精英房碎掉幾個障礙物（層 → 個數）
const eliteRec = {}, eliteLost = {};   // eliteLost：輸給牠的每局 [進房時自己剩幾 %, 牠剩幾 %, 打幾秒]
// 招式牌＋強化牌：每種來源拿了幾次、拿到的最後有沒有放上場；每局最後強化格用幾格、備用區剩幾張、強化幾張
const BST = { got: {}, used: {}, cells: [], cap: [], bag: [], n: [] }, bstGot = {};   // 精英：[打贏, 死在牠手上]
for (let g = 0; g < N; g++) {
  const G = loadGame(), { W, Run } = G; PB.gi = g; finSet(G);
  const openC = {}, cg = {}, been = new Set(), cgOf = slot => cg[slot] = cg[slot] || { at: [], src: {}, seen: {} }, cgGot = (slot, c, src) => { if (!G.vm('CARD_COL')[c.id]) return; const X = cgOf(slot); X.at.push(been.size); X.src[src] = (X.src[src] || 0) + 1; };
  G.vm(`{ let src = ''; const by = (o, f) => function (...a) { const s0 = src; src = f(...a); try { return o.apply(this, a); } finally { src = s0; } };
    const a = addCardOffer; addCardOffer = function (slot) { a(slot); const L = Run.offers[slot]; L[L.length - 1].src = src || '其他'; };
    addLevelOffer = by(addLevelOffer, () => '升級'); ROOM_STEPS.reward.start = by(ROOM_STEPS.reward.start, room => (room.kind === 'elite' ? '精英' : '第一間戰鬥')); RUN_OPS.open = by(RUN_OPS.open, slot => (myObj(slot, 'chest') ? '寶箱' : '密室')); }`);   // 三選一從哪來的
  // openC：開局選了什麼色
  { const O = G.vm('RUN_OPS'), rs = O.rest;
    const pk = O.pick, by = O.buy, sl = O.sellBoost;
    O.pick = (slot, op) => { const o = (Run.offers[slot] || [])[op.n], c = o && o.list && o.list[op.c], ok = pk(slot, op);
      if (ok && o && o.k === 'card') { FN.offer[1]++; if (c) FN.offer[0]++; if (COLOR) { const CC = G.vm('CARD_COL'), R = FN.own[g] = FN.own[g] || [0, 0, 0, 0]; R[0]++; if ((o.list || []).some(x => CC[x.id] === COLOR)) R[1]++; if (c && CC[c.id] === COLOR) R[2]++; } }
      if (ok && o && o.k === 'card' && !o.first) { const X = cgOf(slot); X.seen[o.src] = (X.seen[o.src] || 0) + 1; }
      if (ok && c && o.k === 'card') cgGot(slot, c, o.first ? '開局' : o.src);
      if (ok && c && o.first) openC[slot] = G.vm('CARD_COL')[c.id];
      if (ok && c) { BST.got[o.k] = (BST.got[o.k] || 0) + 1; if (c.u != null) bstGot[c.u] = o.k; }
      if (ok && o && (o.k === 'boost' || o.k === 'card') && GROWTH) growRec(G, slot, ++growAt[slot]);   // 每拿一張算一欄
      return ok; };
    O.buy = (slot, op) => { const r = G.vm('roomOfSlot')(slot), S = r && Run.shops[r.id], it = S && (op.w != null ? S.wares[op.w] : op.g != null ? S.goods[slot][op.g] : S.cards[slot][op.n]), ok = by(slot, op);
      if (ok) { const k = it.k + (it.by ? '(別人賣的)' : ''); EC.buy[k] = (EC.buy[k] || 0) + 1; EC.spent += it.cost; if (it.k === 'card') cgGot(slot, it.c, '商店'); } return ok; };
    O.sellBoost = (slot, op) => { const ok = sl(slot, op); if (ok) EC.sell++; return ok; };
    O.rest = (slot, op) => { const ok = rs(slot, op); if (ok) FZ[op.v]++; return ok; }; }
  if (args.boss) { const [who, fl] = args.boss.split('@'); G.CFG.FLOORS[(+fl || 1) - 1].boss = who.split(','); }   // 指定那層的王（第 1 層的兩隻：mother、queen）
  if (args.elite) { const [who, fl] = args.elite.split('@'); G.CFG.FLOORS.forEach((F, i) => { if (!fl || +fl === i + 1) F.elites = [who]; }); }
  G.__build = BUILD ? makeBuild(G, BUILD, COLOR, Object.assign({}, args, { open: args.open && args.open[g % args.open.length] })) : G.runAuto; if (G.__build.cell) G.__build.cell = CELL;
  W.__onSwing = (p, L, d) => {
    { const M = MISS[p.char] = MISS[p.char] || [0, 0, 0, 0], k = W.t - (p.__finY == null ? -9 : p.__finY) < 1 ? 0 : 2; if (!d.fin) { M[k]++; if (!L.length) M[k + 1]++; } }   // 黃收尾後 1 秒內出的招打空幾成，跟平常比
    if (W.boss || !W.enemies.some(e => e.type === 'lich' && !e.dead)) return; const SK = `${p.char} 第 ${Run.floor + 1} 層`, A = SHOT[SK] = SHOT[SK] || [0, 0, 0, 0, 0, 0]; A[0]++; const lich = (p.__bot || {}).at === 'lich', h = L.some(e => e.type === 'lich'); if (lich) { A[4]++; if (L.length && !h) A[5]++; } if (!L.length) return; A[L.some(e => e.type === 'lich') ? 1 : L.some(e => e.type === 'bones') ? 2 : 3]++; };   // 打屍巫：每一箭打中誰
  // 場外成長：沒給＝什麼都沒有；--s2 沒給 --meta 時只有那個角色 4 級（只比開局）
  const LK = ['quick', 'cloth', 'loop', 'both', 'bones', 'joint', 'seal', 'thick', 'light'], META0 = { half: { hp: 2, dmg: 1, pot: 1, lv: 5, open: ['quick', 'cloth', 'loop', 'both', 'joint'] }, max: { hp: 3, dmg: 3, pot: 1, lv: 9, old: 9, open: LK, relic: 'coffin' } }[args.meta] || (args.s2 ? { lv: 4 } : {});
  // --cellar=all|none|id,id：地窖掀開哪些（沒給＝第一批的 9 個遺物，跟以前量的能比）
  if (args.cellar) META0.open = args.cellar === 'all' ? G.vm('TASK_IDS') : args.cellar === 'none' ? [] : String(args.cellar).split(',');
  // --pow=mother|queen|worm|golem|king|priest[@幾級]|none：每個人都帶這隻王的力量；none＝都打倒過但不帶（跟有帶的比，第 1 層兩隻王一樣都會出）
  if (args.pow) { const [k, lv] = String(args.pow).split('@'); Object.assign(META0, { beat: G.vm('POWER_IDS'), pow: k, powLv: +lv || 1 }); }
  if (args.lv) META0.lv = +args.lv;   // --lv=5：只改角色等級
  if (args.alt) META0.alt = Object.fromEntries((args.alt === true || args.alt === 'all' ? 'dash,trait,fin' : String(args.alt)).split(',').map(k => { if (!G.vm('ALT_KINDS').includes(k)) throw new Error(`--alt 只有 dash,trait,fin：${k}`); return [k, 1]; }));   // --alt=dash|trait|fin（可以逗號連）|all：用新打法（要 3／7／9 級，配 --meta=max）
  if (args.noult) G.vm('META').at.ult = 99;   // --noult：沒有專屬大招（跟有的比）
  G.worldStart(TEAM.map((c, i) => ({ slot: i + 1, name: c, char: c, grade: +args.grade || 0, meta: Object.assign({ top: 5, s2: args.s2 ? 1 : 0 }, META0) })));
  // --relic=id,id@2：開局就帶（量一個遺物值多少）；@n＝到第 n 層才給（有代價的只有王掉）
  const giveRelic = fl => { if (args.relic) for (const x of args.relic.split(',')) { const [id, at] = x.split('@'); if ((+at || 1) === fl) for (const p of W.players) { G.vm('gainRelic')(p.slot, id); if (fl > 1) G.__build(p.slot); } } };
  giveRelic(1);
  if (args.boost) for (const x of String(args.boost).split(',')) { const [id, lv] = x.split('@'); for (const p of W.players) Run.rows[p.slot].bag.push(G.vm('makeBoost')(id, +lv || 1)); }   // --boost=exec@2：開局多一張這種強化
  if (args.duo || args.mono) for (const p of W.players) {   // 開局直接發：--duo 隨便兩色各 2 種、--mono 隨便一色 3 種（那個角色湊得出來的顏色）；原本的牌放備用區，強化插好的留著
    const C = G.vm('CARD_COL'), solo = TEAM.length === 1, sh = L => L.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]), need = args.duo ? 2 : 3, of = c => G.CHARS[p.char].pool.filter(id => C[id] === c && !(solo && G.vm('teamCard')(id)));
    const cs = sh(['R', 'B', 'Y'].filter(c => of(c).length >= need)).slice(0, args.duo ? 2 : 1), rw = Run.rows[p.slot]; if (cs.length < (args.duo ? 2 : 1)) throw new Error(`${p.char} 湊不出開局的牌`);
    rw.bag = rw.bag.concat(rw.left); rw.left = cs.flatMap(c => sh(of(c)).slice(0, need)).map(id => G.makeCard(id)); G.vm('syncDeck')(p.slot);
  }
  if (GROWTH) for (const p of W.players) { growAt[p.slot] = 0; growRec(G, p.slot, 0); }
  for (const k in TELE0) delete TELE0[k];
  // 受傷：包一層 hurtPlayer（遊戲程式不用改；vm 裡頂層的 function 呼叫時照名字找，換掉就全部走這裡）
  G.vm('globalThis').__hurtRec = (p, src, hp0, arm0, by) => {
    const who = src ? (src.kind && G.BOSSES[src.kind] ? 'boss:' + src.kind : src.type || '其他') : by || '其他(紅圈等)';
    if (src && src.kind && G.BOSSES[src.kind]) {   // 王每一招各打多少：蟲母照傳進來的傷害分（一樣痛的幾招再看正在出哪招）
      const raw = G.vm('globalThis').__hurtRaw, mid = src.m && src.m.id, BK = G.BOSSES[src.kind];
      const mv = raw === BK.touch ? '碰到' : src.kind === 'king' ? ({ slash: '三段斬', dash: '直衝', graves: '落碑', wave: '劍氣', doom: '處刑' }[src.hitBy] || src.hitBy || '?') : src.kind === 'queen' ? ({ spit: '吐網', rain: '滿地網', line: '繃線', stab: '前腳連刺', hang: '吊上去' }[src.hitBy] || '?') : src.kind === 'golem' ? ({ slap: '拍下去', sweep: '掃過去', clap: '合掌', flurry: '連拍', hammer: '槌地' }[src.hitBy] || '噴骨頭') : src.kind === 'priest' ? ({ dark: '天黑', staff: '杖掃', cross: '十字火' }[src.hitBy] || '黑火、殘火') : src.kind === 'mother' ? ({ [G.vm('bossHit("shot")')]: '酸液扇', [G.vm('bossHit("rain")')]: '酸雨' }[raw] || ({ pounce: '撲擊', sweep: '橫掃', charge: '連續衝撞', jet: '長噴' }[mid]) || `撲擊(落地時已換招)`) : (mid || '?') + '/' + raw;
      const K = BOSSMV[BK.name] = BOSSMV[BK.name] || {}; K[mv] = (K[mv] || 0) + Math.max(0, hp0 - p.hp);
      if (PROBE) { const A = PB.bossArm[BK.name] = PB.bossArm[BK.name] || {}, R = PB.bossRaw[BK.name] = PB.bossRaw[BK.name] || {}; A[mv] = (A[mv] || 0) + Math.max(0, arm0 - p.armor); R[mv] = (R[mv] || 0) + raw; }
      if (src.kind === 'worm' && raw === G.vm('bossHit("big")')) { const c = W.tele.filter(x => x.r === 115).sort((u, v) => Math.hypot(u.x - p.x, u.y - p.y) - Math.hypot(v.x - p.x, v.y - p.y))[0];
        if (c && c.t >= c.dur - 0.05) BUR.push([TELE0[c.id] && TELE0[c.id][p.slot], Math.round(Math.hypot(c.x - p.x, c.y - p.y)), p.dashCd > 0 ? 1 : 0]); }
    }
    if (src && src.kind && G.BOSSES[src.kind]) { const mm = src.m || MV.cur; if (mm) (mm.__hit = mm.__hit || {})[p.slot] = 1; }   // 紅圈炸開時王可能已經換招：算給最近出的那招
    if (elNow) { const k0 = (by || (src && src.type) || '?') + '/' + G.vm('globalThis').__hurtRaw, ball = k0.startsWith('brood/') && W.tele.some(c => c.look === 'ball' && c.t >= c.dur && Math.hypot(c.x - p.x, c.y - p.y) < c.r + p.r), k = ball ? '酸球' : (src && EL_ST[src.type + '/' + src.st]) || EL_MV[k0] || k0; elNow.h[k] = (elNow.h[k] || 0) + Math.max(0, hp0 - p.hp); if (p.down) elNow.last = k; }
    const H = HURT[p.char] = HURT[p.char] || {}; H[who] = (H[who] || 0) + Math.max(0, hp0 - p.hp);
    ARMOR[p.char] = (ARMOR[p.char] || 0) + Math.max(0, arm0 - p.armor);
  };
  G.vm(`var __brk = {}; { const o = finDrop; finDrop = function (p, why) { if (p.strk) { const k = p.room === W.room && !roomCalm(roomOf(p)) ? why || '其他' : ''; __brk[k] = (__brk[k] || 0) + 1; } return o(p, why); }; }`);   // 沒打完就斷的串：照原因（空的＝沒在打架，不算）
  // 右鍵打了多少：右鍵那幾種回報、它排的晚一點才炸的（W.jobs）、推出去撞牆撞怪都算；毒自己扣的、滾完那一箭不算。[一般房, 王]
  //   __x：引爆 pop [幾次, 層數, 隻數, 每隻傷害, 10 層以上的隻數]；掘墓人 by [右鍵本身, 卡在鏟子上（插著王）時牌和收尾打牠, 被右鍵撞暈時打牠] 同一下只算一次、land 拋出去撞到幾隻；神官 heal；遊俠 roll 滾完那一箭
  G.vm(`var __lh = [0, 0, 0, 0, 0, 0], __cd = {}, __rm = 0, __rd = {}, __x = { pop: [0, 0, 0, 0, 0], by: [0, 0, 0], land: 0, heal: 0, roll: 0 }; { const on = f => function (...a) { const n = W.jobs.length, o = __rm; __rm = 1; try { return f.apply(this, a); } finally { __rm = o; for (const j of W.jobs.slice(n)) if (!j.rm) { j.rm = 1; j.go = on(j.go); } } };
    let deep = 0, arrow = 0, land = null, pray = 0;
    const hit = ACT_APPLY.hit, rh = on(hit); ACT_APPLY.hit = (p, m) => { arrow = /^c.*&/.test(m.key); try { return (/^rmb/.test(m.key) ? rh : hit)(p, m); } finally { arrow = 0; } };
    for (const k of ['detonate', 'burst', 'quake', 'fling', 'rmbred', 'scoop']) ACT_APPLY[k] = on(ACT_APPLY[k]); slamHit = on(slamHit); rmbRed = on(rmbRed);
    { const o = rmbLand; rmbLand = on((e, ...a) => { land = new Set(); try { return o(e, ...a); } finally { land.delete(e.id); __x.land += land.size; land = null; } }); }
    { const o = ACT_APPLY.repair; ACT_APPLY.repair = (p, m) => { pray = 1; try { return o(p, m); } finally { pray = 0; } }; const h = healBy; healBy = (q, v, by) => { const r = h(q, v, by); if (pray) __x.heal += r; return r; }; }
    { const o = popAll; popAll = (...a) => { __x.pop[0]++; return o(...a); }; const h = popHit; popHit = (p, e, D, add) => { const n = e.poison, st = W.stats[p.slot], d0 = st.dmg, v = h(p, e, D, add); __x.pop[1] += n; __x.pop[2]++; __x.pop[3] += st.dmg - d0; if (n >= D.full) __x.pop[4]++; return v; }; }
    // __cd：每張牌打出多少 [傷害, 上的毒幾層]（瓶子落地沒帶代號，看最後查的是哪張牌）
    { let cur = ''; const md = moveDef; moveDef = (p, key, ...a) => { const k = String(key); if (/^[cf]\\d/.test(k)) cur = k; return md(p, key, ...a); }; const fh = finHurt; finHurt = (p, e, f) => { const key = cur, q = fh(p, e, f), x = /^c(\\d+)/.exec(key), c = x && findCard(p.slot, +x[1]); if (c) { const T = __cd[p.slot] = __cd[p.slot] || {}, r = T[c.id] = T[c.id] || [0, 0]; r[0] += q.v; r[1] += q.k; } return q; }; }
    const h = hitEnemy; hitEnemy = function (e, b, slot, m) {
      const st = W.stats[slot], d0 = st ? st.dmg : 0, out = !deep, rm = __rm, on = e && e.held && e.held.by === slot, st0 = e ? e.stun || 0 : 0, daze = e && st0 > 0 && W.t < (e.__rs || 0), tp = e && e.type, lich = tp === 'lich' || W.enemies.some(x => x.type === 'lich'); if (land && e) land.add(e.id);
      deep++; const r = h(e, b, slot, m); deep--;
      if (rm && e && (e.stun || 0) > st0) e.__rs = W.t + e.stun;
      if (out && st) { const v = st.dmg - d0; if (lich && !W.boss) __lh[(slot === 1 ? tp === 'lich' ? 0 : tp === 'bones' ? 1 : 2 : 2) + (Run.floor > 0 ? 3 : 0)] += v; if (rm) (__rd[slot] = __rd[slot] || [0, 0])[W.boss ? 1 : 0] += v; if (rm || on || daze) __x.by[rm ? 0 : on ? 1 : 2] += v; if (arrow && !rm) __x.roll += v; }
      return r; }; }`);
  G.vm(`var __dz = []; { const o = bossDaze; bossDaze = function (e, v, slot, src) { if (e !== W.boss) return; let R = __dz.find(x => x.b === e); if (!R) return o(e, v, slot, src); const s0 = e.stun, d0 = e.dz, m0 = e.dzMax; o(e, v, slot, src); if (e.dzMax !== m0) { R.down.push(W.t - R.t0); R.uni.push(e.uni); } if (e.dz !== d0 || e.dzMax !== m0) R[src] += v; }; }
    { const o = spawnBoss; spawnBoss = function (k) { o(k); __dz.push({ b: W.boss, kind: W.boss.kind, t0: W.t, down: [], uni: [], hp: W.boss.maxhp, c: 0, f: 0, r: 0, s: 0 }); }; }`);   // 王的暈條：每場倒幾次、第一次幾秒、從牌／收尾／右鍵漲多少
  G.vm('globalThis').__wd = (k, v) => { if (elNow) elNow.d[k] = (elNow.d[k] || 0) + v; };
  G.vm(`{ const o = wearDown; wearDown = (e, ...a) => { const h0 = Math.max(0, e.hp) + (e.armor || 0), r = o(e, ...a); __wd(e.type, h0 - Math.max(0, e.hp) - (e.armor || 0)); return r; }; }`);   // 精英房：全隊真的扣掉的血（含甲、毒）落在誰身上
  G.vm(`{ const o = kinHurt; kinHurt = e => { const m = e.from && enemyById(e.from), t0 = m && m.type === 'lich' && !m.dead ? m.hp + (m.armor || 0) : null; o(e); if (t0 != null && W.__liL) { W.__liL.kin++; W.__liL.kinV += t0 - Math.max(0, m.hp) - (m.armor || 0); } }; }`);   // 骷髏兵被打死幾隻、扣掉屍巫多少
  const cuOf = G.vm('globalThis').__cuOf = e => { if (e.__pk !== e.pricks) { e.__pk = e.pricks; CURL.push(e.__cu = { ch: W.players[0].char, n: 0, go: 0, old: 0, by: {} }); } return e.__cu; };   // 每縮一次遊戲換一個新的 pricks，照它分才不會把下一次的頭一下算進上一次
  // 刺甲蟲反彈：每次縮起來被彈幾下、哪種東西彈的、是不是縮之前就按下的招（__curl：每次縮 { n, by, old, st }）
  G.vm(`var __curl = [], __src = ''; { const tag = (f, w) => function (...a) { const o = __src; __src = typeof w === 'function' ? w(...a) : w; try { return f.apply(this, a); } finally { __src = o; } };
    const keyOf = (p, m) => { const k = String(m.key); if (/^rmb/.test(k)) return '右鍵'; if (/\\.[pq]/.test(k)) return '強化（再一次、裂地）'; const d = moveDef(p, k); return d && (d.fin || d.duo) ? '收尾' : '招式'; };
    for (const k in ACT_APPLY) ACT_APPLY[k] = tag(ACT_APPLY[k], k === 'hit' ? keyOf : k === 'duo' ? '收尾' : k === 'boost' ? '強化（再一次、裂地）' : /^(detonate|burst|quake|fling|scoop|rmbred|rcol)$/.test(k) ? '右鍵' : '招式');
    runJobs = tag(runJobs, '右鍵落地晚炸'); updateLobs = tag(updateLobs, '瓶子、埋的（落地才炸）'); }`);
  G.vm(`var __pry = [0, 0, 0, 0]; { const o = ACT_APPLY.fling; ACT_APPLY.fling = (p, m) => { const e = enemyById(p.hold), pin = e && e.held && e.held.pin && !m.soft, i = e === W.boss ? 0 : 2, d0 = W.stats[p.slot].dmg, r = o(p, m); if (pin) { __pry[i]++; __pry[i + 1] += W.stats[p.slot].dmg - d0; } return r; }; }`);   // 撬一次當下打多少（再一次、裂地晚點才炸的不算）
  G.vm(`var __par = [0, 0]; { const o = finStrike; finStrike = function (p, D, key) { const d = moveDef(p, key); if (d && hasFx(d, 'stance')) { __par[1]++; if (key.includes('%')) __par[0]++; } return o(p, D, key); }; }`);   // 守墓騎士黃：擋到幾次／總共幾次
  G.vm(`(() => { const o = hurtPlayer; hurtPlayer = function (p, dmg, src, by, dot) { __hurtRaw = dmg; const hp0 = p && p.hp, arm0 = p && p.armor, why = p && !p.down && !p.gone ? (p.stance ? '架勢' : p.dInv > 0 ? '閃身' : p.inv > 0 ? '受傷後無敵' : '') : ''; const r = o(p, dmg, src, by, dot); if (r && dot && src && src.type === 'spike') { const C = __cuOf(src), k = __src || '其他（撞牆等）'; C.n++; C.by[k] = (C.by[k] || 0) + 1; if (!C.go) C.old++; } if (r) __hurtRec(p, src, hp0, arm0, by); else if (why && typeof __blockRec === 'function') __blockRec(p, src, why); return r; }; })()`);
  if (PROBE) {
    const g = G.vm('globalThis');
    // 被無敵擋掉：碰到、持續的招每幀都會呼叫一次，同一人同一招 0.5 秒內只算一次
    g.__blockRec = (p, src, why) => { if (!(src && src.kind && G.BOSSES[src.kind])) return; const raw = g.__hurtRaw, dk = `${p.slot}|${src.kind}|${raw}`; if (W.t - (PB_LAST[dk] ?? -9) < 0.5) return; PB_LAST[dk] = W.t;
      const k = `${p.char}・${why === '閃身' ? p.__invSrc || '閃身?' : why}`, B = PB.block[G.BOSSES[src.kind].name] = PB.block[G.BOSSES[src.kind].name] || {}; B[k] = (B[k] || 0) + 1; };
    // 護甲：把每個人的 armor 換成會記「哪一行加的」的欄位
    if (!Object.keys(ARM_LINE).length) for (const f of ['sim.js', 'floor.js']) require('fs').readFileSync(require('path').join(__dirname, '..', 'js', f), 'utf8').split('\n').forEach((l, i) => {
      const k = `${f}:${i + 1}`;
      if (/downArmor/.test(l) && /armor =/.test(l)) ARM_LINE[k] = '倒地加甲（合成 防禦＋幫隊友）'; else if (/plate:/.test(l)) ARM_LINE[k] = '上甲（特性）'; else if (/passArmor/.test(l) && /armor =/.test(l)) ARM_LINE[k] = '穿過隊友（合成）';
      else if (/armorPer/.test(l)) ARM_LINE[k] = '神官光盾'; else if (/R0\.armor/.test(l)) ARM_LINE[k] = '戰吼（右鍵升級）'; 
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
  const stat = STAT.attach(G), bot = makeBots(G, HANDS), crack = g % 2 === 0;
  // 打屍巫（每場）：進場時整副牌每秒傷害、真的每秒打屍巫／打骷髏兵多少、瞄屍巫射得到的時間；唸幾次、打夠血打斷幾次、被暈斷幾次、一次唸咒打牠多少
  const lichSee = () => { const p = W.players[0], e = W.enemies.find(x => x.type === 'lich' && !x.dead), S = W.__li = W.__li || {}; if (!e) return;
    const LK = `${p.char} 第 ${Run.floor + 1} 層`, L = LICH[LK] = LICH[LK] || { kin: 0, kinV: 0, n: 0, t: 0, cast: 0, stop: 0, stun: 0, got: 0, bones: 0, hp: 0, need: 0, dps: 0, near: 0, clear: 0, d: 0 };
    if (S.id !== e.id) { S.id = e.id; S.st = ''; L.n++; L.hp += e.maxhp + (e.armor || 0); L.need += e.maxhp * 0.05; L.dps += G.vm('deckLap')(p.slot).dps; W.__liL = L; }
    const d = Math.hypot(e.x - p.x, e.y - p.y); L.t += DT; L.d += d * DT; if (d < 380) L.near += DT; if (d < 380 && G.vm('clearLine')(p, G.roomOf(p), e.x, e.y, 6)) L.clear += DT; L.bones += W.enemies.filter(m => m.type === 'bones' && !m.dead).length * DT;
    { const B = p.__bot || {}, a = p.act, Y = L.why = L.why || {}, rm = p.dashT > 0 || (a && /^(rmb|roll|dash|detonate)/.test(a.key || a.kind));   // 每一幀在做什麼（同時好幾樣算前面那個）
      const w = rm ? '右鍵、衝刺' : a && a.t < (a.cancel || a.dur) ? '出招' : p.lcd > 0 ? (p.lcdWhy === 'lap' ? '一輪打完停' : p.lcdWhy === 'cd' ? '牌的冷卻' : '換色停') : a ? '收招' : B.ok === false ? '躲（站開、不敢出手）' : B.hit ? '其他' : B.wall ? '被牆擋' : B.far ? '走位（太遠）' : '目標打不到（在衝、有盾）'; Y[w] = (Y[w] || 0) + DT; }
    if (S.st === 'wind' && e.st !== 'wind') { L.cast++; L.got += e.taken || 0; if (e.taken >= 0.05 * e.maxhp) L.stop++; else if (e.stun > 0) L.stun++; } S.st = e.st; };
  const kinds3 = p => { const C = G.vm('CARD_COL'), rw = Run.rows[p.slot]; return FCOLS.map(c => new Set([...rw.left, ...rw.bag].filter(x => C[x.id] === c).map(x => x.id)).size); }, triAt = {}, triRoom = {}, triSee = () => { for (const p of W.players) if (!triAt[p.slot] && kinds3(p).every(k => k >= 2)) { triAt[p.slot] = route.replace(/[起｜]/g, '').length + 1e-9; triRoom[p.slot] = been.size; } };
  const ownSee = () => { for (const p of W.players) { const S = p.ownAll = p.ownAll || new Map(), rw = Run.rows[p.slot]; for (const c of [...rw.left, ...rw.bag]) if (c.k !== 'b') S.set(c.u, c.id); } };   // 這局手上有過哪幾張招式（拿幾次）
  const bf = {}; let t = 0, route = '', lastRoom = -1, lastFloor = -1, eliteNow = null;
  while (W.mode === 'fight' && t < 2400) {
    const lead = W.players.find(q => !q.gone) || W.players[0];
    if (lead.room !== lastRoom || Run.floor !== lastFloor) { triSee(); ownSee(); lastRoom = lead.room; if (Run.floor !== lastFloor) { if (lastFloor === 0) for (const q of W.players) dpsAdd(q.char, 'f2', G.vm('deckLap')(q.slot).dps); route += (route ? '｜' : ''); lastFloor = Run.floor; if (lastFloor) giveRelic(lastFloor + 1); } route += G.ROOM_KINDS[G.roomOf(lead).kind].mark; }
    if (G.roomOf(lead).kind !== 'start') been.add(Run.floor + ':' + lead.room);
    if (G.roomCalm(G.roomOf(lead)) && !lead.go && W.players.every(q => q.gone || q.room === lead.room)) calm(G, crack, lead);
    W.players.forEach(p => { if (NORMB) p.cd = 99; G.stepPlayer(p, bot(p, DT), DT); });   // --normb：讓電腦以為右鍵一直在冷卻，不然牠會一直等著放、左鍵也不按
    for (const p of W.players) { const D = FN.duo[p.char] = FN.duo[p.char] || [0, 0], n = (W.stats[p.slot].fin || {}).n || 0; if (n > (p.finSeen || 0) && G.vm('duoRow')(G.vm('deckOf')(p.slot), G.vm('rowRule')(p.slot))) { D[0] += n - (p.finSeen || 0); } p.finSeen = n; if (p.cstat && p.lapSeen !== p.cstat.laps) { p.lapSeen = p.cstat.laps; D[1] += G.vm('duoRow')(G.vm('deckOf')(p.slot), G.vm('rowRule')(p.slot)) ? 1 : 0; } }
    W.__chainSync(); lichSee();
    for (const e of W.enemies) if (e.type === 'spike') { if (e.pricks) cuOf(e); if (e.__cu && G.vm('curled')(e) && W.players[0].act && W.players[0].act !== e.__a) e.__cu.go++; e.__a = W.players[0].act; }
    for (const c of W.tele) if (c.r === 115 && !TELE0[c.id]) { TELE0[c.id] = {}; for (const q of W.players) TELE0[c.id][q.slot] = Math.round(Math.hypot(c.x - q.x, c.y - q.y)); }   // 鑽地的圈出現那一刻人在哪
    for (const p of W.players) {   // 換房間：記上一間打完幾輪
      const L = p.lapS = p.lapS || { room: p.room, laps: 0 };
      if (L.room !== p.room) { const k = Run.rooms[L.room] && Run.rooms[L.room].kind; if (FIGHT_KINDS.includes(k)) roomLaps.push(p.cstat.laps - L.laps); Object.assign(L, { room: p.room, laps: p.cstat.laps }); }
    }
    const fr0 = W.room != null ? G.fightRoom() : null, hk = fr0 && HARD[fr0.kind] && !G.flowDone(fr0) ? fr0.kind : null, tk0 = hk ? W.players.reduce((v, q) => v + W.stats[q.slot].taken, 0) : 0;
    G.worldUpdate(DT); t += DT; stat(DT);
    if (fr0 && G.ROOM_KINDS[fr0.kind].fight && roomIn.k !== Run.floor + ':' + fr0.id) Object.assign(roomIn, { k: Run.floor + ':' + fr0.id, hp: Math.round(100 * W.players.reduce((v, p) => v + (p.down ? 0 : p.hp / p.maxhp), 0) / W.players.length) });
    if (hk) { const k = Run.floor + hk; if (!hpSeen.has(k)) { hpSeen.add(k); (HP_IN[k] = HP_IN[k] || []).push([Math.round(100 * W.players.reduce((v, p) => v + (p.down ? 0 : p.hp / p.maxhp), 0) / W.players.length), 0]); } if (G.flowDone(fr0) || W.result && W.result.win) HP_IN[k][HP_IN[k].length - 1][1] = 1; }
    if (hk) smashNow[hk][Run.floor] = (fr0.broke || []).length;
    if (hk === 'boss') { const k = Run.floor, X = bf[k] = bf[k] || { t: 0, hurt: 0 }; if (W.boss) { X.name = G.BOSSES[W.boss.kind].name; X.broke = W.boss.broke || 0; X.down = X.down || new Set(); if (W.boss.stun > 0) X.down.add(W.boss.dzMax); } X.t += DT; X.hurt += W.players.reduce((v, q) => v + W.stats[q.slot].taken, 0) - tk0; X.win = G.flowDone(fr0) || !!(W.result && W.result.win) || !W.boss; }
    if (hk) { hardNow[hk][0] += DT; hardNow[hk][1] += W.players.reduce((v, q) => v + W.stats[q.slot].taken, 0) - tk0; }
    if (W.room != null) { const fr = G.fightRoom(); if (fr && fr.kind === 'fight') { fightT[Run.floor + ':' + fr.id] = (fightT[Run.floor + ':' + fr.id] || 0) + DT;
      const es = G.allEnemies(); FIELD.n += es.length; FIELD.frames++;
      for (const q of G.vm('fighters')()) { FIELD.near += es.filter(e => G.dist(e, q) < 250).length; FIELD.pf++; } } }
    if (W.boss && W.boss.m && W.boss.m !== MV.cur) { MV.cur = W.boss.m; MV.list.push([G.BOSSES[W.boss.kind].name, W.boss.m]); }
    const er = Run.rooms.find(r => r.kind === 'elite');
    if (er && W.room === er.id) eliteNow = eliteNow && eliteNow[1] === er.list[0][0] ? eliteNow : [Run.floor, er.list[0][0], Math.round(100 * W.players.reduce((a, p) => a + p.hp / p.maxhp, 0) / W.players.length), t];
    if (eliteNow && !elNow) { const p = W.players[0], rw = Run.rows[p.slot], C = G.vm('CARD_COL'), L = [...rw.left, ...rw.right]; elNow = { ch: p.char, type: eliteNow[1], fl: Run.floor + 1, hp: Math.round(100 * p.hp / p.maxhp), row: rw.left.filter(c => c.k !== 'b').length, col: [...rw.left, ...rw.bag].filter(c => C[c.id]).length, bst: L.filter(c => c.k === 'b').length, h: {}, t0: t, team: eliteNow[2], d: {} }; EL.push(elNow); }
    if (elNow && G.flowDone(er)) { elNow.win = 1; elNow.t = t - elNow.t0; elNow = null; }
    if (er && W.room === er.id); else if (eliteNow && G.flowDone(Run.rooms.find(r => r.kind === 'elite') || {})) { (eliteRec[eliteNow[1]] = eliteRec[eliteNow[1]] || [0, 0])[0]++; eliteNow = null; }
  }
  if (elNow) { const e = W.enemies.find(x => x.type === elNow.type); elNow.t = t - elNow.t0; elNow.left = e ? Math.round(100 * e.hp / e.maxhp) : 0; }
  elNow = null;
  if (eliteNow && !(W.result && W.result.win)) { const e = W.enemies.find(x => x.type === eliteNow[1]); (eliteLost[eliteNow[1]] = eliteLost[eliteNow[1]] || []).push(`${eliteNow[2]}/${e ? Math.round(100 * e.hp / e.maxhp) : 0}/${Math.round(t - eliteNow[3])}`); (eliteRec[eliteNow[1]] = eliteRec[eliteNow[1]] || [0, 0])[1]++; eliteNow = null; }
  BF.push(...Object.values(bf)); { const Q = G.vm('__pry'); Q.forEach((v, i) => { PRY[i] += v; }); }
  triSee(); for (const p of W.players) CG.push(Object.assign({ ch: p.char, tri: triRoom[p.slot], all: been.size, win: W.result && W.result.win ? 1 : 0 }, cgOf(p.slot)));
  FN.dz.push(...G.vm('__dz').map(R => Object.assign({}, R, { b: null, cut: R.b.hp <= 0 && R.b.stun > 0 ? 1 : 0, name: G.BOSSES[R.kind].name })));
  { const Q = G.vm('__par'); FN.par[0] += Q[0]; FN.par[1] += Q[1]; }
  { const Q = G.vm('__brk'); for (const k in Q) if (k) FN.brk[k] = (FN.brk[k] || 0) + Q[k]; for (const p of W.players) FN.runs += p.finN || 0; }
  for (const p of W.players) {
    if (COLOR && FN.own[g]) FN.own[g].splice(3, 1, G.vm('deckOf')(p.slot).filter(x => G.vm('CARD_COL')[x.id] === COLOR).length, Run.rows[p.slot].bag.filter(x => G.vm('CARD_COL')[x.id] === COLOR).length, Run.floor + 1, G.vm('longestRun')(p.slot) ? 1 : 0);
    const r = G.vm('longestRun')(p.slot), k = r ? r.c : '無', w = W.result && W.result.win, D = FN.dmg[p.char] = FN.dmg[p.char] || { n: 0, all: 0 }, f = W.stats[p.slot].fin || {}; if (args.alt) { D.alt = D.alt || {}; for (const [k, v] of Object.entries(W.stats[p.slot].alt || {})) D.alt[k] = (D.alt[k] || 0) + v; }
    for (const t of w ? ['all', 'win'] : ['all']) { const C = FN.col[t][p.char] = FN.col[t][p.char] || {}; C[k] = (C[k] || 0) + 1; }
    { const n = new Set(G.vm('deckOf')(p.slot).map(x => G.vm('CARD_COL')[x.id]).filter(Boolean)).size, M = FN.mix[p.char] = FN.mix[p.char] || [0, 0, 0, 0]; M[n]++; const L = Run.rows[p.slot].left, b = L.filter(c => c.k === 'b').length; FN.row[p.char] = (FN.row[p.char] || 0) + L.length - b; FN.bst[p.char] = (FN.bst[p.char] || 0) + b; }   // 結束時左鍵排有幾種顏色
    (FN.len[p.char] = FN.len[p.char] || []).push(r ? r.c + r.n : '0'); for (const x of [...FCOLS, 'n', 'tox']) D[x] = (D[x] || 0) + (f[x] || 0); D.all += W.stats[p.slot].dmg; { const u = W.stats[p.slot].ult, U = D.ult = D.ult || [0, 0]; if (u) { U[0] += u.n; U[1] += u.dmg; } }
    { const L = G.vm('deckOf')(p.slot); (FN.shape[p.char] = FN.shape[p.char] || []).push([G.vm('finRuns')(L, G.vm('rowRule')(p.slot)).map(r => r.c + r.n).join('') || '沒串', L.length, w ? 1 : 0]); }
    { const X = D.rm = D.rm || { d: [0, 0], c: { R: 0, B: 0, Y: 0 }, red: 0, tox: 0 }, q = G.vm('__rd')[p.slot] || [0, 0]; X.d[0] += q[0]; X.d[1] += q[1]; for (const c in f.rcol || {}) X.c[c] += f.rcol[c]; X.red += f.rred || 0; X.tox += f.rtox || 0; }
    { const X = D.x = D.x || { pop: [0, 0, 0, 0, 0], by: [0, 0, 0], land: 0, heal: 0, roll: 0, kinds: [], right: 0, ups: 0 }, q = G.vm('__x'), rw = Run.rows[p.slot]; q.pop.forEach((v, i) => { X.pop[i] += v; }); q.by.forEach((v, i) => { X.by[i] += v; }); for (const k of ['land', 'heal', 'roll']) X[k] += q[k];
      X.right += rw.right.length; X.ups += G.vm('upsOf')(p.slot).length; X.kinds.push(kinds3(p)); triSee(); (X.tri = X.tri || []).push(triAt[p.slot] ? Math.round(triAt[p.slot]) : '－'); }
    { const ks = kinds3(p), m = Math.max(...ks), mainC = r ? r.c : m ? FCOLS[ks.indexOf(m)] : '無'; (D.open = D.open || []).push([openC[p.slot], mainC, w ? 1 : 0]); }
    ownSee(); D.got = D.got || {}; for (const id of p.ownAll.values()) D.got[id] = (D.got[id] || 0) + 1;
    { const X = D.cards = D.cards || {}, T = G.vm('__cd')[p.slot] || {}, own = [...Run.rows[p.slot].left, ...Run.rows[p.slot].bag]; for (const id in T) { const r = X[id] = X[id] || [0, 0, 0, 0]; r[0] += T[id][0]; r[1] += T[id][1] * G.vm('finPoison')(p); r[2]++; } for (const id of new Set(own.map(c => c.id))) if (X[id]) X[id][3]++;
      const C = G.vm('CARD_COL'), L = {}; for (const c of Run.rows[p.slot].left) if (C[c.id]) (L[C[c.id]] = L[C[c.id]] || new Set()).add(c.id); (D.k4 = D.k4 || []).push(Math.max(0, ...Object.values(L).map(s => s.size))); }
    { const X = D.tri = D.tri || { n: 0, v: 0, tox: 0 }; X.n += f.tris || 0; X.v += f.tri || 0; X.tox += f.tritox || 0;
      const k = new Set(G.vm('finRuns')(G.vm('deckOf')(p.slot), G.vm('rowRule')(p.slot)).map(x => x.c)).size, C = FN.cn[k] = FN.cn[k] || [0, 0]; C[0]++; if (w) C[1]++; }
    { const U = D.duo = D.duo || { v: 0, tox: 0, by: {}, row: [0, 0] }; U.v += f.duo || 0; U.tox += f.duotox || 0; for (const k in f.duos || {}) { const q = U.by[k] = U.by[k] || [0, 0]; q[0] += f.duos[k][0]; q[1] += f.duos[k][1]; } if (G.vm('duoRow')(G.vm('deckOf')(p.slot), G.vm('rowRule')(p.slot))) { U.row[0]++; if (w) U.row[1]++; } }
  }
  G.vm('__lh').forEach((v, i) => { const k = `${W.players[0].char} 第 ${i < 3 ? 1 : 2} 層`, H = LHIT[k] = LHIT[k] || [0, 0, 0]; H[i % 3] += v; });
  if (W.result && W.result.win) wins++;
  else if (W.boss) bossLeft.push(Math.round(100 * W.boss.hp / W.boss.maxhp) + '%');
  if (!(W.result && W.result.win)) { const r = G.roomOf(W.players[0]), k = r ? r.kind : '?', key = `${W.result ? '' : '超時・'}第${Run.floor + 1}層${{ fight: '戰鬥', elite: '精英', boss: '王' }[k] || G.ROOM_KINDS[k].name}`; LOSS[key] = (LOSS[key] || 0) + 1;
    // 死在哪：第幾層、第幾間（這層打到第幾間架）、死的時候場上是哪幾組、被誰打倒
    const on = [...new Set(W.enemies.filter(e => !e.dead && e.pack).map(e => G.vm('packOf')(e.pack).name))], who = W.boss ? G.BOSSES[W.boss.kind].name : r && r.kind === 'elite' ? G.ENEMIES[r.list[0][0]].name : on.join('＋') || '沒有怪', by = W.stats[1].downBy;
    DIED.push(`${Run.floor + 1}層第${Run.rooms.filter(x => x.cleared && G.ROOM_KINDS[x.kind].fight).length + 1}間 ${who}（倒在 ${G.vm('foeName')(by) || '其他'}，進房剩 ${roomIn.hp}%）`); }
  hpSeen.clear(); roomIn.k = '';
  for (const k in HARD) { HARD[k].push(hardNow[k].slice()); hardNow[k] = [0, 0]; SMASH[k].push(...Object.values(smashNow[k])); smashNow[k] = {}; }
  fightAll.push(...Object.values(fightT)); for (const k in fightT) delete fightT[k];
  EC.lv.push(Run.lv); for (const r of Run.rooms) if (r.prize) EC.prize[r.prize] = (EC.prize[r.prize] || 0) + 1;
  times.push(t); routes.push(route); levels.push(`Lv${Run.lv + 1}`); deckN.push(Run.decks[1].length);
  { const f = W.result && W.result.win ? 3 : Run.floor; for (let k = 0; k <= Math.min(2, f); k++) { FLP[k][0]++; if (f > k) FLP[k][1]++; } }
  ends.push(W.result ? `${W.result.floor + 1}層` : '超時');
  for (const p of W.players) {
    dpsAdd(p.char, 'end', G.vm('deckLap')(p.slot).dps);
    const st = W.stats[p.slot], C = p.cstat;
    EC.gold.push(Run.gold[p.slot] || 0); EC.relics.push(Run.relics[p.slot].length);
    CS.combos += C.combos; CS.cards += C.cards;
    taken[p.char] = (taken[p.char] || 0) + st.taken; dmg[p.char] = (dmg[p.char] || 0) + st.dmg; assist[p.char] = (assist[p.char] || 0) + st.assist;
    const cr = crit[p.char] = crit[p.char] || { room: { all: 0, crit: 0, src: {} }, boss: { all: 0, crit: 0, src: {} } };   // 爆擊：一般房、王戰分開，照破綻來源
    for (const k of ['room', 'boss']) { cr[k].all += st.crit[k].all; cr[k].crit += st.crit[k].crit; for (const s in st.crit[k].src) cr[k].src[s] = (cr[k].src[s] || 0) + st.crit[k].src[s]; }
    heal[p.char] = (heal[p.char] || 0) + st.heal; downs[p.char] = (downs[p.char] || 0) + st.downs;
    for (const [id, n] of Object.entries(st.played)) played[id] = (played[id] || 0) + n;
  }
  for (const p of W.players) { const rw = Run.rows && Run.rows[p.slot]; if (!rw) continue;
    const on = new Set([...rw.left, ...rw.right].map(c => c.u)), all = [...rw.left, ...rw.right, ...rw.bag];
    for (const [u, k] of Object.entries(bstGot)) if (on.has(+u)) BST.used[k] = (BST.used[k] || 0) + 1;
    BST.cells.push(G.vm('cellsUsed')(rw, Run.ups[p.slot].length)); BST.cap.push(rw.cap); BST.bag.push(rw.bag.length); BST.n.push(all.filter(c => c.k === 'b').length);
    lastDecks += ''; }
  for (const k in bstGot) delete bstGot[k];
  for (const p of W.players) (deckJson[p.char] = deckJson[p.char] || { team: TEAM.join(','), decks: [] }).decks.push(JSON.parse(JSON.stringify(Run.decks[p.slot])));
  const bn = c => (c.k === 'b' ? G.vm('BOOSTS')[c.id].name + c.lv : G.cardName(c)) + (c.k === 'b' ? '' : ':' + (G.vm('CARD_COL')[c.id] || '－'));
  lastDecks = W.players.map(p => Run.rows && Run.rows[p.slot] ? `${p.char}（${Run.gold[p.slot]} 金）：左鍵 ${Run.rows[p.slot].left.map(bn).join(' ')}｜右鍵 ${Run.rows[p.slot].right.map(bn).join(' ') || '無'}｜備用 ${Run.rows[p.slot].bag.map(bn).join(' ') || '無'}｜遺物 ${Run.relics[p.slot].map(id => G.RELICS[id].name).join('、') || '無'}｜右鍵升級 ${Run.ups[p.slot].map(id => G.vm('RMB_UPS')[id].name).join('、') || '無'}` : `${p.char}（${Run.gold[p.slot]} 金）：${Run.decks[p.slot].map(c => G.cardName(c) + (c.tr.length ? '[' + c.tr.map(t => G.TRAITS[t].name).join('・') + ']' : '')).join('、')}｜遺物 ${Run.relics[p.slot].map(id => G.RELICS[id].name).join('、') || '無'}｜右鍵升級 ${Run.ups[p.slot].map(id => G.vm('RMB_UPS')[id].name).join('、') || '無'}`).join('\n');
}
if (CELL[0] + CELL[1]) console.log(`加格台：拿格子 ${CELL[0]}、升級強化 ${CELL[1]}`);
console.log(`隊伍：${TEAM.join('＋')}，${N} 局：通關 ${wins}；平均 ${(times.reduce((a, b) => a + b, 0) / N).toFixed(0)} 秒；結束在：${ends.join(',')}`);
{
  { const E = Object.entries(FN.brk).sort((a, b) => b[1] - a[1]), n = E.reduce((a, x) => a + x[1], 0); console.log(`沒打完就斷的串（打架中，每局）：${(n / N).toFixed(1)}（開始過 ${(FN.runs / N).toFixed(0)} 串）${E.map(([k, v]) => ` ${k} ${(v / N).toFixed(1)}`).join('、')}`); }
  if (FN.dz.length) for (const k of [...new Set(FN.dz.map(R => R.name)), '']) { const L = FN.dz.filter(R => !k || R.name === k), n = L.length; if (!n) continue;
    const s = x => L.reduce((a, R) => a + R[x], 0), all = s('c') + s('f') + s('r') || 1, f1 = L.filter(R => R.down.length).map(R => R.down[0]), pc = x => (100 * s(x) / all).toFixed(0);
    console.log(`王的暈條（${k || '全部'}，${n} 場）：每場倒 ${(L.reduce((a, R) => a + R.down.length, 0) / n).toFixed(1)} 次（${L.map(R => R.down.length).join(' ')}）；第一次平均 ${f1.length ? (f1.reduce((a, b) => a + b, 0) / f1.length).toFixed(0) : '－'} 秒；從牌 ${pc('c')}%、收尾 ${pc('f')}%、右鍵 ${pc('r')}%`);
    if (TEAM.length > 1) { const U = L.flatMap(R => R.uni.map(u => ({ u, hp: R.hp }))), D = U.filter(x => x.u.v), avg = f => (D.length ? D.reduce((a, x) => a + f(x), 0) / D.length : 0), one = U.filter(x => x.u.slot && !x.u.v).length;
      console.log(`爆殼（${k || '全部'}）：倒 ${U.length} 次，接出 ${D.length}（${(100 * D.length / Math.max(1, U.length)).toFixed(0)}%）、只有一個人的收尾打中 ${one}、都沒有 ${U.length - D.length - one}（其中倒著就被打死 ${L.reduce((a, R) => a + R.cut, 0)} 次）；一次平均 ${avg(x => x.u.v).toFixed(0)}＝王血 ${avg(x => 100 * x.u.v / x.hp).toFixed(1)}%；每場合計王血 ${(D.reduce((a, x) => a + 100 * x.u.v / x.hp, 0) / n).toFixed(1)}%`); } }
  if (FN.par[1]) console.log(`守墓騎士黃的收尾：擋到 ${FN.par[0]}／總共 ${FN.par[1]} 次`);
  const NM = Object.assign({ 無: '沒有串' }, Object.fromEntries(FCOLS.map(k => [k, FT[k].cn + FT[k].name]))), sh = C => Object.entries(C || {}).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${NM[k]} ${n}`).join('、') || '－';
  for (const [ch, D] of Object.entries(FN.dmg)) if (D.alt) console.log(`新打法（${ch}）佔傷害：${Object.entries({ dash: '衝刺', trait: '特色', fin: '收尾' }).map(([k, n]) => `${n} ${(100 * (D.alt[k] || 0) / Math.max(1, D.all)).toFixed(1)}%`).concat(Object.entries({ tox: '毒路的毒', tox0: '遺毒的毒', spread: '傳染的毒', heal: '光路補血', block: '立盾擋下幾發', armor: '鼓舞給的護甲', bury: '連埋埋了幾隻' }).filter(([k]) => D.alt[k]).map(([k, n]) => `${n} 每局 ${(D.alt[k] / N).toFixed(0)}`)).join('、')}`);
  for (const [ch, D] of Object.entries(FN.dmg)) if (D.ult && D.ult[0]) console.log(`專屬大招（${ch}）：${(D.ult[0] / N).toFixed(1)} 次／局、佔傷害 ${(100 * D.ult[1] / Math.max(1, D.all)).toFixed(1)}%、一次 ${Math.round(D.ult[1] / D.ult[0])}`);
  for (const [ch, D] of Object.entries(FN.dmg)) { const s = FCOLS.reduce((a, k) => a + D[k], 0); console.log(`收尾（${ch}）：佔全部傷害 ${(100 * s / Math.max(1, D.all)).toFixed(1)}%（每局 ${FCOLS.map(k => `${NM[k]} ${(D[k] / N).toFixed(0)}`).join('、')}${D.tox ? `；加的毒照引爆算每局 ${(D.tox / N).toFixed(0)}＝再多 ${(100 * D.tox / Math.max(1, D.all)).toFixed(1)}%` : ''}；出 ${(D.n / N).toFixed(0)} 次、每次平均 ${(s / Math.max(1, D.n)).toFixed(0)}）；最後最長的串 ${FN.len[ch].join(' ')}；主色 全部局：${sh(FN.col.all[ch])}｜贏的局：${sh(FN.col.win[ch])}`); }
  for (const [ch, D] of Object.entries(FN.dmg)) { const U = D.duo, N1 = Object.values(U.by).reduce((a, q) => a + q[0], 0), cn = k => FT[k[0]].cn + '→' + FT[k[1]].cn;
    console.log(`雙色收尾（${ch}）：帶前一色 ${(N1 / N).toFixed(1)} 次／局、佔收尾 ${(100 * N1 / Math.max(1, D.n)).toFixed(0)}%；排成雙色的時候 ${(FN.duo[ch][1] / N).toFixed(0)} 輪／局、放 ${(FN.duo[ch][0] / N).toFixed(0)} 個收尾；六種接法（次數/真的有動作）${['RB', 'RY', 'BR', 'BY', 'YR', 'YB'].map(k => `${cn(k)} ${(U.by[k] || [0, 0]).join('/')}`).join('、')}；多的那一記佔傷害 ${(100 * U.v / Math.max(1, D.all)).toFixed(1)}%${U.tox ? `（毒照引爆算再多 ${(100 * U.tox / Math.max(1, D.all)).toFixed(1)}%）` : ''}；最後排成雙色 ${U.row[0]} 局、其中贏 ${U.row[1]}`); }
  console.log(`結束時成串的顏色（局/贏）：${[['單色', 1], ['兩色', 2], ['三色', 3], ['沒有串', 0]].map(([n, k]) => `${n} ${(FN.cn[k] || [0, 0]).join('/')}`).join('、')}`);
  for (const [ch, D] of Object.entries(FN.dmg)) { const X = D.rm, C = crit[ch], pc = (a, b) => (100 * a / Math.max(1, b)).toFixed(0);
    console.log(`右鍵（${ch}）：佔傷害 一般房 ${pc(X.d[0], C.room.all)}%、王 ${pc(X.d[1], C.boss.all)}%；帶顏色每局 紅 ${(X.c.R / N).toFixed(1)}、藍 ${(X.c.B / N).toFixed(1)}、黃 ${(X.c.Y / N).toFixed(1)} 次；紅多砸佔傷害 ${(100 * X.red / Math.max(1, D.all)).toFixed(1)}%${X.tox ? `、紅多上毒每局 ${(X.tox / N).toFixed(0)} 層` : ''}`); }
  for (const [ch, D] of Object.entries(FN.dmg)) { const X = D.x, all = Math.max(1, D.all), pc = v => (100 * v / all).toFixed(0), [n, lay, k, v, big] = X.pop;
    console.log(`右鍵排（${ch}）：平均插 ${(X.right / N).toFixed(1)} 張強化、拿到 ${(X.ups / N).toFixed(1)} 個右鍵升級`);
    console.log(`最後手上每色幾種（${ch}，左鍵＋備用，${FCOLS.map(c => FT[c].cn).join('/')}）：${X.kinds.map(q => q.join('/')).join(' ')}；三色都 2 種以上 ${X.kinds.filter(q => q.every(c => c >= 2)).length} 局；打完第幾間湊滿 ${X.tri.join(' ')}`);
    console.log(`開局選的色（${ch}）：${FCOLS.map(c => { const L = D.open.filter(q => q[0] === c); return `${FT[c].cn} ${L.length} 局、通關 ${L.filter(q => q[2]).length}、最後主色 ${[...FCOLS, '無'].map(m => [FT[m] ? FT[m].cn : m, L.filter(q => q[1] === m).length]).filter(q => q[1]).map(q => q.join('')).join(' ') || '－'}`; }).join('；')}`);
    console.log(`左鍵排最多同色幾種（${ch}）：${D.k4.join(' ')}；4 種以上 ${D.k4.filter(k => k >= 4).length} 局`);
    console.log(`每張牌（${ch}，有打過的局數／佔傷害%／毒照引爆算%）：${Object.entries(D.cards).sort((a, b) => b[1][0] + b[1][1] - a[1][0] - a[1][1]).map(([id, r]) => `${NEWC.includes(id) ? '★' : ''}${CN(id)} ${r[2]}/${pc(r[0])}${r[1] ? '/' + pc(r[1]) : ''}`).join('、')}`);
    console.log(`每張牌拿幾次（${ch}，含開局）：${Object.entries(D.got).sort((a, b) => b[1] - a[1]).map(([id, v]) => `${NEWC.includes(id) ? '★' : ''}${CN(id)} ${v}`).join('、')}`);
    if (n) console.log(`引爆（${ch}）：每局 ${(n / N).toFixed(1)} 次、一次 ${(k / n).toFixed(1)} 隻；平均每隻 ${(lay / Math.max(1, k)).toFixed(1)} 層、${(v / Math.max(1, k)).toFixed(0)} 傷害；10 層以上的佔 ${(100 * big / Math.max(1, k)).toFixed(0)}%`);
    if (ch === 'digger') console.log(`右鍵帶出來的傷害（${ch}）：共 ${pc(X.by[0] + X.by[1] + X.by[2])}%＝鏟拋撞撬 ${pc(X.by[0])}%、卡在鏟子上時打牠 ${pc(X.by[1])}%、撞暈時打牠 ${pc(X.by[2])}%；每局拋出去撞到 ${(X.land / N).toFixed(1)} 隻`);
    if (ch === 'medic') console.log(`右鍵回血（${ch}）：每局 ${(X.heal / N).toFixed(0)}`);
    if (ch === 'gunner') console.log(`翻滾後那一箭（${ch}）：佔傷害 ${pc(X.roll)}%`); }
  for (const [ch, D] of Object.entries(FN.dmg)) console.log(`三色大招（${ch}）：${(D.tri.n / N).toFixed(1)} 次／局、佔傷害 ${(100 * (D.tri.v + D.tri.tox) / Math.max(1, D.all + D.tox)).toFixed(1)}%、一次 ${Math.round((D.tri.v + D.tri.tox) / Math.max(1, D.tri.n))}（收尾平均一次看上面）`);
  for (const [ch, L] of Object.entries(FN.shape)) console.log(`最後的排法（${ch}，每局 成串的/左鍵排幾招，* 贏）：${L.map(([k, n, w]) => `${k}/${n}${w ? '*' : ''}`).join(' ')}；平均 ${(L.reduce((a, x) => a + x[1], 0) / L.length).toFixed(1)} 招`);
  for (const [ch, M] of Object.entries(FN.mix)) { const L = FN.len[ch].map(x => +x.replace(/\D/g, '') || 0); console.log(`顏色（${ch}）：結束時左鍵排 1 色 ${M[1]} 局、2 色 ${M[2]}、3 色 ${M[3]}${M[0] ? `、沒有顏色 ${M[0]}` : ''}；左鍵排平均 ${(FN.row[ch] / L.length).toFixed(1)} 招、${(FN.bst[ch] / L.length).toFixed(1)} 張強化；最長串平均 ${(L.reduce((a, b) => a + b, 0) / L.length).toFixed(1)} 張`); }
  if (COLOR) console.log(`只走${FT[COLOR].cn}（每局：三選一幾次／有${FT[COLOR].cn}牌幾次／拿${FT[COLOR].cn}幾張／最後場上${FT[COLOR].cn}幾張／備用區幾張／到第幾層／有沒有串）：${FN.own.map(x => x.join('/')).join('  ')}`);
  console.log(`招式三選一：拿了 ${FN.offer[0]}／${FN.offer[1]} 次`);
}
for (const [ch, M] of Object.entries(MISS)) if (M[0]) console.log(`黃收尾後 1 秒內出的招（${ch}）：打空 ${(100 * M[1] / M[0]).toFixed(0)}%（${M[0]} 下）；平常打空 ${(100 * M[3] / Math.max(1, M[2])).toFixed(0)}%（${M[2]} 下）`);
for (const [ch, L] of Object.entries(LICH)) { const n = v => (v / L.n).toFixed(0), pc = (a, b) => (100 * a / Math.max(1e-9, b)).toFixed(0), H = LHIT[ch] || [0, 0, 0]; console.log(`打屍巫（${ch}，${L.n} 場）：血＋甲 ${n(L.hp)}、一場 ${n(L.t)} 秒；進場時整副牌每秒 ${n(L.dps)}，真的每秒打屍巫 ${(H[0] / L.t).toFixed(1)}、骷髏兵 ${(H[1] / L.t).toFixed(1)}；離屍巫平均 ${(L.d / L.t).toFixed(0)}、射程內 ${pc(L.near, L.t)}%、中間沒牆 ${pc(L.clear, L.t)}%；唸 ${(L.cast / L.n).toFixed(1)} 次、打斷 ${pc(L.stop, L.cast)}%、暈斷 ${pc(L.stun, L.cast)}%，一次唸咒打牠 ${(L.got / Math.max(1, L.cast)).toFixed(0)}（打斷要 ${n(L.need)}）；場上平均 ${(L.bones / L.t).toFixed(1)} 隻骷髏兵、每場打死 ${(L.kin / L.n).toFixed(1)} 隻，這樣扣掉屍巫 ${pc(L.kinV, L.hp)}% 血＋甲`);  const T0 = Object.values(L.why).reduce((a, b) => a + b, 0), A = SHOT[ch] || [0, 0, 0, 0, 0, 0]; console.log(`打屍巫時在做什麼（${ch}）：${Object.entries(L.why).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${pc(v, T0)}%`).join('、')}；每一箭（瓶）打中屍巫 ${pc(A[1], A[0])}%、只打中骷髏兵 ${pc(A[2], A[0])}%、只打中別的 ${pc(A[3], A[0])}%、沒打中 ${pc(A[0] - A[1] - A[2] - A[3], A[0])}%（每場 ${(A[0] / L.n).toFixed(0)} 箭）；瞄著屍巫的 ${pc(A[4], A[0])}%，其中被別隻擋掉 ${pc(A[5], A[4])}%`); }
for (const n of new Set(BF.map(b => b.name))) { const L = BF.filter(b => b.name === n); console.log(`打王（${n}，${L.length} 場）：贏 ${L.filter(b => b.win).length}；平均 ${(L.reduce((v, b) => v + b.t, 0) / L.length).toFixed(0)} 秒、掉 ${(L.reduce((v, b) => v + b.hurt, 0) / L.length).toFixed(0)} 血；每場（秒/掉血，* 贏）${L.map(b => `${b.win ? '*' : ''}${Math.round(b.t)}/${Math.round(b.hurt)}`).join(' ')}`); }
{ const L = BF.filter(b => b.name === G0.BOSSES.golem.name); if (L.length) console.log(`拼骨巨像：平均一場打碎 ${(L.reduce((v, b) => v + b.broke, 0) / L.length).toFixed(1)} 隻手、倒下 ${(L.reduce((v, b) => v + (b.down ? b.down.size : 0), 0) / L.length).toFixed(1)} 次`); }
for (const k of [...new Set(EL.map(e => `${e.ch} 第 ${e.fl} 層 ${e.type}`))].sort()) {   // 打精英：進場時有什麼、被哪一招打死
  const L = EL.filter(e => `${e.ch} 第 ${e.fl} 層 ${e.type}` === k), lost = L.filter(e => !e.win), m = (a, f) => (a.length ? (a.reduce((v, e) => v + f(e), 0) / a.length).toFixed(1) : '－'), h = {}; for (const e of lost) for (const x in e.h) h[x] = (h[x] || 0) + e.h[x] / lost.length;
  console.log(`打精英（${k.replace(L[0].type, G0.ENEMIES[L[0].type].name)}）：贏 ${L.length - lost.length} 輸 ${lost.length}；進場時 贏的／輸的 有色牌 ${m(L.filter(e => e.win), e => e.col)}／${m(lost, e => e.col)}、強化 ${m(L.filter(e => e.win), e => e.bst)}／${m(lost, e => e.bst)}${lost.length ? `；輸的每場（血%/左鍵招/有色/強化→最後一下）${lost.map(e => `${e.hp}/${e.row}/${e.col}/${e.bst}→${e.last || '超時'}`).join(' ')}；扣血 ${Object.entries(h).sort((a, b) => b[1] - a[1]).map(([x, v]) => `${x} ${v.toFixed(0)}`).join('、')}` : ''}`);
}
for (const ch of new Set(CURL.map(c => c.ch))) { const L = CURL.filter(c => c.ch === ch), N1 = L.reduce((v, c) => v + c.n, 0), by = {}, at = {}; for (const c of L) { at[c.n] = (at[c.n] || 0) + 1; for (const k in c.by) by[k] = (by[k] || 0) + c.by[k]; }
  console.log(`刺甲蟲反彈（${ch}）：縮 ${L.length} 次、每次彈 ${(N1 / L.length).toFixed(1)} 下（彈幾下→幾次：${Object.entries(at).map(([k, v]) => `${k}→${v}`).join(' ')}）；${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(100 * v / N1).toFixed(0)}%`).join('、')}；縮之前就按下的 ${(100 * L.reduce((v, c) => v + c.old, 0) / Math.max(1, N1)).toFixed(0)}%、縮著時又出手 ${L.reduce((v, c) => v + c.go, 0)} 次`); }
if (PRY[0] + PRY[2]) console.log(`撬（掘墓人）：王 ${PRY[0]} 次、一次 ${(PRY[1] / (PRY[0] || 1)).toFixed(0)}；精英和有甲的 ${PRY[2]} 次、一次 ${(PRY[3] / (PRY[2] || 1)).toFixed(0)}`);
for (const ch of new Set(CG.map(x => x.ch))) {   // 有色牌怎麼來的（開局那張算第 1 張）
  const L = CG.filter(x => x.ch === ch), med = a => { a = a.slice().sort((x, y) => x - y); return a.length ? a[a.length >> 1] : '－'; }, avg = (k, s) => (L.reduce((v, x) => v + (x[k][s] || 0), 0) / L.length).toFixed(1);
  console.log(`有色牌（${ch}）：一局走 ${L.map(x => (x.win ? '*' : '') + x.all).join(' ')} 間；第幾間拿到第 2～6 張（中位數，拿到的局數）：${[1, 2, 3, 4, 5].map(i => { const a = L.filter(x => x.at[i] != null).map(x => x.at[i]); return `第${i + 1}張 ${med(a)}（${a.length}）`; }).join('、')}；一局共 ${(L.reduce((v, x) => v + x.at.length, 0) / L.length).toFixed(1)} 張；每局拿到幾張有色／出了幾次：${['第一間戰鬥', '升級', '寶箱', '精英', '密室'].map(s => `${s} ${avg('src', s)}／${avg('seen', s)}`).join('、')}、商店買 ${avg('src', '商店')}；湊滿三色各 2 種（第幾間）${L.map(x => x.tri || '－').join(' ')}`);
  console.log(`CG ${JSON.stringify(L.map(x => [x.win, x.all, x.at, x.src, x.seen, x.tri || 0]))}`);
}
console.log('走過的房間：' + routes.join('  '));
for (const [ch, R] of Object.entries(DPS)) { const av = L => (L.length ? (L.reduce((a, b) => a + b, 0) / L.length).toFixed(0) : '－'); console.log(`選牌 ${BUILD || '預設'}（${ch}）：整副牌每秒傷害 最後 ${av(R.end)}、剛進第 2 層 ${av(R.f2)}（${R.f2.length} 局）；每局被打 ${STAT.hurtOf(ch, N).toFixed(1)} 下`); }
if (bossLeft.length) console.log('輸在王戰時王還剩：' + bossLeft.join(' '));
console.log('王房／精英房（每局，打幾秒／全隊掉血）：' + Object.entries({ boss: '王房', elite: '精英房' }).map(([k, n]) => `${n} 平均 ${(HARD[k].reduce((a, b) => a + b[0], 0) / N).toFixed(0)} 秒／${(HARD[k].reduce((a, b) => a + b[1], 0) / N).toFixed(0)} 血（${HARD[k].map(x => x[0].toFixed(0) + '/' + x[1].toFixed(0)).join(' ')}）`).join('；'));
console.log(`人數難度：一般戰鬥場上平均 ${(FIELD.n / Math.max(1, FIELD.frames)).toFixed(1)} 隻、每人身邊 250 內平均 ${(FIELD.near / Math.max(1, FIELD.pf)).toFixed(2)} 隻；王房每人掉血（每局）${(HARD.boss.reduce((a, b) => a + b[1], 0) / N / TEAM.length).toFixed(0)}`);
if (PROBE) { const H = {}; for (const [bn, m] of MV.list) { const k = `${bn}・${m.id}`, h = H[k] = H[k] || [0, 0]; h[0]++; h[1] += Object.keys(m.__hit || {}).length; }
  console.log('[probe] 王每招平均打中幾人（出了幾次）：' + Object.entries(H).map(([k, [n, v]]) => `${k} ${(v / n).toFixed(2)}（${n}）`).join('、')); }
if (fightAll.length) console.log(`戰鬥房：${fightAll.length} 間，平均 ${(fightAll.reduce((a, b) => a + b, 0) / fightAll.length).toFixed(0)} 秒，最久 ${Math.max(...fightAll).toFixed(0)} 秒`);
console.log('碎掉的障礙物（每間）：' + Object.entries({ boss: '王房', elite: '精英房' }).map(([k, n]) => `${n} 平均 ${(SMASH[k].reduce((a, b) => a + b, 0) / Math.max(1, SMASH[k].length)).toFixed(1)}（${SMASH[k].join(' ')}）`).join('；'));
if (Object.keys(eliteRec).length) console.log('精英：' + Object.entries(eliteRec).map(([k, [w, l]]) => `${G0.ENEMIES[k].name} 贏 ${w} 輸 ${l}`).join('、'));
console.log('進房時全隊平均剩幾 %（* 打贏）：' + Object.keys(HP_IN).sort().map(k => { const L = HP_IN[k]; return `第 ${+k[0] + 1} 層${k.slice(1) === 'boss' ? '王' : '精英'} 平均 ${Math.round(L.reduce((v, x) => v + x[0], 0) / L.length)}%（${L.map(x => (x[1] ? '*' : '') + x[0]).join(' ')}）`; }).join('、'));
const blood = x => Object.values(x.h).reduce((a, b) => a + b, 0);
for (const k of new Set(EL.map(x => x.type))) { const L = EL.filter(x => x.type === k), h = {}; for (const x of L) for (const q in x.h) h[q] = (h[q] || 0) + x.h[q]; const all = Object.values(h).reduce((a, b) => a + b, 0) || 1; console.log(`精英每招（${G0.ENEMIES[k].name}，${L.length} 場）：一場全隊扣 ${(all / L.length).toFixed(0)}；` + Object.entries(h).sort((a, b) => b[1] - a[1]).map(([q, v]) => `${q} ${(100 * v / all).toFixed(0)}%`).join('、')); }
for (const k of new Set(EL.map(x => x.fl + x.type))) { const L = EL.filter(x => x.fl + x.type === k), av = (Q, f) => Q.length ? (Q.reduce((a, x) => a + f(x), 0) / Q.length).toFixed(0) : '－', win = L.filter(x => x.win), lose = L.filter(x => !x.win), D = {}; for (const x of L) for (const q in x.d) D[q] = (D[q] || 0) + x.d[q]; const all = Object.values(D).reduce((a, b) => a + b, 0) || 1;
  console.log(`精英房（第 ${L[0].fl} 層 ${G0.ENEMIES[L[0].type].name}）：贏 ${win.length} 輸 ${lose.length}；一場 贏 ${av(win, x => x.t)} 秒、輸 ${av(lose, x => x.t)} 秒；一場全隊扣血 贏 ${av(win, blood)}、輸 ${av(lose, blood)}；進房全隊剩 贏 ${av(win, x => x.team)}%、輸 ${av(lose, x => x.team)}%；輸的時候牠剩 ${lose.map(x => x.left + '%').join(' ') || '－'}；全隊扣掉的血落在 ${Object.entries(D).sort((a, b) => b[1] - a[1]).map(([q, v]) => `${G0.ENEMIES[q].name} ${(100 * v / all).toFixed(0)}%`).join('、')}`); }
if (Object.keys(eliteLost).length) console.log('輸給精英的（進房時自己剩幾 %／精英剩幾 %／打幾秒）：' + Object.entries(eliteLost).map(([k, L]) => `${G0.ENEMIES[k].name} ${L.join(' ')}`).join('、'));
console.log(`最後升到：${levels.join(' ')}；1P 最後幾張牌：${deckN.join(' ')}`);
if (BST.cells.length) { const av = L => (L.reduce((a, b) => a + b, 0) / L.length).toFixed(1);
  console.log(`招式牌＋強化牌（每人每局）：強化格用 ${av(BST.cells)}／${av(BST.cap)}、備用區剩 ${av(BST.bag)} 張、強化 ${av(BST.n)} 張；拿了幾次（最後在場上）：${Object.keys(BST.got).map(k => `${k} ${BST.got[k]}（${BST.used[k] || 0}）`).join('、')}`); }
console.log('最後一局的牌組：');
console.log(lastDecks);
// 每一局最後的牌組存給 value.js 算「整副牌打一輪」：這次有的角色整個換掉，別的隊伍跑過的角色留著
if (!BUILD) { const fs = require('fs'), path = require('path'), F = path.join(__dirname, 'out', 'smoke_decks.json'); let o = {};
  try { o = JSON.parse(fs.readFileSync(F, 'utf8')); } catch (e) { }
  Object.assign(o, deckJson); fs.mkdirSync(path.dirname(F), { recursive: true }); fs.writeFileSync(F, JSON.stringify(o)); }
console.log('翻到幾次（全部局加起來）：' + Object.entries(played).sort((a, b) => b[1] - a[1]).map(([id, n]) => `${G0.CARDS[id].name} ${n}`).join('、'));
console.log('死在哪（每局，進房剩幾 %＝全隊平均）：' + (DIED.join('；') || '沒輸'));
console.log('每層過關（打贏／走到）：' + FLP.map(([a, b], i) => `第 ${i + 1} 層 ${b}/${a}（${Math.round(100 * b / Math.max(1, a))}%）`).join('、'));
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
  console.log(`[probe] 每局戰吼給自己的護甲：${Array.from({ length: N }, (_, i) => Math.round(PB.roarGame[i] || 0)).join(' ')}`);
  for (const [bn, B] of Object.entries(PB.block)) console.log(`[probe] ${bn}的攻擊被無敵擋掉（每局次數）：` + Object.entries(B).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / N).toFixed(1)}`).join('、'));
  for (const [ch, D] of Object.entries(PB.dmgSrc)) { const tot = Object.values(D).reduce((a, b) => a + b, 0); console.log(`[probe] 傷害來源（${ch}，每局 ${(tot / N).toFixed(0)}）：` + Object.entries(D).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / N).toFixed(0)}`).join('、')); }
}
if (BUR.length) { const avg = i => (BUR.reduce((s, x) => s + (x[i] || 0), 0) / BUR.length).toFixed(0); console.log(`巨蟲鑽地打中 ${BUR.length} 次（圈 115，打中算 115＋人半徑一半）：圈出現時離圈心平均 ${avg(0)}（${BUR.map(x => x[0]).join(' ')}）；打中時平均 ${avg(1)}（${BUR.map(x => x[1]).join(' ')}）；打中時衝刺在冷卻 ${BUR.filter(x => x[2]).length} 次`); }
for (const [ch, R] of Object.entries(RALLY)) console.log(`接力的連擊（${ch} 給隊友，每局）：給 ${(R.given / N).toFixed(1)} 層、被用掉 ${(R.used / N).toFixed(1)} 層（一層 +${G0.CFG.CARD.chainDmg}，打中幾隻加幾次：至少 ${(R.used * G0.CFG.CARD.chainDmg / N).toFixed(0)} 傷害）`);
{ const SRC = { stun: '暈', rec: '怪喘', rest: '王收招' }, pc = (a, b) => b ? Math.round(a / b * 100) + '%' : '-';
  const one = c => c.crit ? `${pc(c.crit, c.all)}（${Object.keys(c.src).map(s => SRC[s] + ' ' + pc(c.src[s], c.all)).join('、')}）` : pc(0, c.all);
  console.log('爆擊佔傷害（爆擊那幾下的傷害／全部）：' + Object.keys(crit).map(k => `${k} 一般房 ${one(crit[k].room)}、王戰 ${one(crit[k].boss)}`).join('；')); }
console.log('每局平均傷害：' + Object.keys(dmg).map(k => `${k} ${(dmg[k] / N).toFixed(0)}（幫隊友多打 ${(assist[k] / N).toFixed(0)}，受傷 ${(taken[k] / N).toFixed(0)}，倒地 ${(downs[k] / N).toFixed(1)}${heal[k] ? `，祈禱回血 ${(heal[k] / N).toFixed(0)}` : ''}）`).join('、'));
STAT.print(N, G0);
const avg = a => (a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : '－');
console.log(`出招 ${CS.combos} 次`);
console.log(`打完一輪：每間打架的房平均 ${avg(roomLaps)} 輪（${roomLaps.length} 間）`);
console.log(`休息：回血 ${FZ.heal}、強化三選一 ${FZ.boost}`);
{ const n = EC.gold.length || 1, f = o => Object.entries(o).map(([k, v]) => `${k} ${v}`).join('、') || '無';
  console.log(`升級：每局平均 ${avg(EC.lv)} 次（${EC.lv.join(' ')}）`);
if (GROWTH) { const L = Math.max(...Object.values(GROW).map(R => R.length)), cell = a => a && a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(0).padStart(4) + `(${a.length})` : '    －   ';
  console.log(`成長（整副牌每秒傷害，deckLap；欄＝第幾次升級選完，0＝開局；括號＝幾筆）：\n  角色     ` + [...Array(L).keys()].map(i => String(i).padStart(4) + '     ').join(''));
  for (const [ch, R] of Object.entries(GROW)) console.log('  ' + ch.padEnd(8) + [...Array(L).keys()].map(i => cell(R[i])).join(' ')); }
  console.log(`商店：買了 ${f(EC.buy)}；賣強化 ${EC.sell} 張；每人每局花 ${(EC.spent / n).toFixed(1)}、最後剩 ${avg(EC.gold)} 金幣（收入約 ${((EC.spent + EC.gold.reduce((a, b) => a + b, 0)) / n).toFixed(1)}）；遺物每人 ${avg(EC.relics)} 個；密室抽到（最後那層）${f(EC.prize)}`); }
