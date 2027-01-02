// DECKSTRIKE · floor.js：一局的流程（規則部分，不碰畫面和網路）
//   地圖：一層＝一格一格連在一起的房間（Sephiria 那樣自己走），開層就公開這層的王。
//   多人可以一個人先進去打、其他人留著交易調招式（每人 p.room）：走門、地圖傳送都只有自己過去；
//     同時只能在一間打架（W.room）：有人在打，其他還沒打完的房間進不去（可以進去幫忙）；精英、王房一有人進去就把全隊拉進來。
//   進房間之後照 ROOM_FLOW 一步一步走（出怪、清完、給獎勵、開門…），走完＝平靜。
//   全隊一條經驗 Run.xp／等級 Run.lv（打怪拿，升級每人三選一拿牌）。
//   每人自己的：招式牌＋強化牌的排法 Run.rows（js/cards.js；左鍵排的招式抄在 Run.decks）、遺物 Run.relics、右鍵升級 Run.ups、金幣 Run.gold、還沒選的獎勵 Run.offers（排著，換房間也不會不見）。
//   房間中間的東西（寶箱、加格台、休息、商店、遺物台）每人各用各的（room.used[slot]）。
//   房主（或單人）是正本：隊友的操作送 runOp 給房主，房主改完用 Run.onChange 廣播。
'use strict';

const RN = CFG.RUN;

// 房間種類：fight 要打仗；obj 房間中間的東西；gold 打完拿多少金幣（CFG.RUN.gold）；relic 打完拿遺物
//   打完房間不給牌：牌從升級、寶箱、商店來
//   budget：蟲的點數倍率；hp：蟲的血量倍率；hidden：藏在牆後面（密室）
const SMALL_ROOMS = ['nook', 'den', 'alcove'];   // 只有一樣東西的房間用小房型（terrain.js）
const ROOM_KINDS = {
  start: { name: '起點', col: '#c8b898', mark: '起', shapes: ['hall', 'round'], dummy: 1, desc: '從這裡出發' },
  fight: { name: '戰鬥', col: '#c8b898', mark: '戰', fight: 1, budget: 1, gold: 'fight', desc: '關門，打完才開・掉金幣' },
  elite: { name: '精英', col: '#ff8a3d', mark: '精', shapes: ['arena'], fight: 1, solo: 1, hp: 1.1, gold: 'elite', ups: 1, card: 1, desc: '比較硬・打完拿右鍵升級，再選一張招式' },
  chest: { name: '寶箱', col: '#ffd84d', mark: '寶', shapes: SMALL_ROOMS, obj: 'chest', desc: '每人三選一拿招式' },
  cell: { name: '加格台', col: '#d090ff', mark: '格', shapes: SMALL_ROOMS, obj: 'cell', desc: '強化格 +1，或升級一張強化' },
  rest: { name: '休息', col: '#6bff8f', mark: '休', shapes: SMALL_ROOMS, obj: 'rest', desc: `每人選一個：回 ${Math.round(RN.restHeal * 100)}% 血、或拿一張強化` },
  shop: { name: '商店', col: '#4fd1ff', mark: '店', shapes: SMALL_ROOMS, obj: 'shop', desc: '買招式、強化，賣強化・紅水瓶、遺物全隊搶' },
  secret: { name: '密室', col: '#ff8ad8', mark: '密', shapes: ['nook'], obj: 'relic', hidden: 1, desc: '藏在牆後，打裂縫打開・每人拿一樣（遺物、強化或招式，進去前看得到是哪種）' },
  // 地窖掀開才有（cellar.js）：每層有一半機會多一間，最多一間
  table: { name: '賭桌', col: '#ffd84d', mark: '賭', shapes: ['hall'], obj: 'table', desc: '押金幣或血，指對了遺物三選一・每人一次' },
  altar: { name: '祭壇', col: '#e5484d', mark: '祭', shapes: SMALL_ROOMS, obj: 'altar', desc: '獻掉一張招式，換一張別色的・每人一次' },
  train: { name: '訓練場', col: '#c8b898', mark: '練', shapes: ['train'], desc: '打不死的假人，隨便換牌試' },
  hut: { name: '守墓人小屋', col: '#c8b898', mark: '屋', shapes: ['hut'], desc: '走到大門出發' },
  boss: { name: '王', col: '#e8503a', mark: '王', shapes: ['throne'], fight: 1, boss: 1, gold: 'boss', relic: 1, desc: '打倒牠往下一層・遺物三選一、強化三選一' },
};
const DIRS = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] }, OPP = { n: 's', s: 'n', w: 'e', e: 'w' };
// 一層是一整張地圖：房間照格子排、中間隔一段走道。會動的東西（人、怪、子彈、瓶子）都用整張地圖的座標；
//   房間的樣子（門、柱子、地板）用這間自己的座標（左上角 0,0），用到時加上 roomOrg
const roomOrg = room => (room ? { x: room.gx * (A.w + RN.hall), y: room.gy * (A.h + RN.hall) } : { x: 0, y: 0 });
const inRoom = (room, x, y) => { const o = roomOrg(room); return { x: o.x + x, y: o.y + y }; };
const doorAt = d => ({ n: { x: A.w / 2, y: 0 }, s: { x: A.w / 2, y: A.h }, w: { x: 0, y: A.h / 2 }, e: { x: A.w, y: A.h / 2 } }[d]);
const doorPos = (room, d) => { const p = doorAt(d); return inRoom(room, p.x, p.y); };
const roomMid = room => inRoom(room, A.w / 2, A.h / 2);
// 離開房間邊緣往 d 走了多遠（在走道上＝正的）
const outBy = (room, p, d) => { const o = roomOrg(room), x = p.x - o.x, y = p.y - o.y; return d === 'e' ? x - A.w : d === 'w' ? -x : d === 's' ? y - A.h : -y; };
// 隔壁房間裡面一點：電腦玩家、測試直接站過去
const doorEnd = (room, d) => { const dp = doorPos(room, d); return { x: dp.x + DIRS[d][0] * (RN.hall + 40), y: dp.y + DIRS[d][1] * (RN.hall + 40) }; };
// 夾在房間裡（離牆至少 pad）：先夾進房間那一格，再推出石頭（房型的形狀，terrain.js）；pad 是負的只夾那一格（放寬給走道上的人）
const clampTo = (room, x, y, pad = 0, back) => { const o = roomOrg(room), p = { x: clamp(x, o.x + pad, o.x + A.w - pad), y: clamp(y, o.y + pad, o.y + A.h - pad) }; return pad < 0 ? p : keepOnFloor(room, p, pad, back); };

const Run = {
  order: [], chars: {}, decks: {}, relics: {}, ups: {}, gold: {}, potions: {}, offers: {}, shops: {}, rows: {}, floor: 0, rooms: [], uid: 1, xp: 0, lv: 0, train: null, hut: null, meta: {}, grade: 0, souls: 0, beat: [], boss: '', tally: {}, elites: 0, lost: '', late: [],   // late：過一下才塞的獎勵（cellar.js）；tally、elites、lost：地窖的任務（cellar.js）
  onChange: null,
  changed() { if (this.onChange) this.onChange(); },
  init(roster) {
    Object.assign(this, { order: roster.map(r => r.slot), chars: {}, decks: {}, relics: {}, gold: {}, potions: {}, offers: {}, shops: {}, rows: {}, floor: 0, rooms: [], uid: 1, xp: 0, lv: 0, train: null, hut: null, meta: teamMeta(roster), souls: 0, beat: [], boss: '', tally: {}, elites: 0, lost: '', late: [] }); this.grade = teamGrade(roster, this.meta);
    for (const r of roster) this.seat(r);
  },
  // 一個人的牌組、金幣…回到開局（小屋裡換角色、中途加入也用）
  seat(r) {
    const ch = CHARS[r.char] ? r.char : 'blade';
    this.chars[r.slot] = ch; this.relics[r.slot] = []; this.ups[r.slot] = []; this.gold[r.slot] = 0; this.potions[r.slot] = RN.potion.start + this.meta[r.slot].pot; this.offers[r.slot] = [];
    this.rows[r.slot] = startRows(ch); syncDeck(r.slot);
  },
  pack() { const o = {}; for (const k of ['order', 'chars', 'decks', 'relics', 'ups', 'gold', 'potions', 'offers', 'shops', 'rows', 'floor', 'rooms', 'uid', 'xp', 'lv', 'meta', 'grade', 'souls', 'beat', 'boss', 'tally', 'lost', 'late', 'hut']) o[k] = this[k]; return o; },
  unpack(f) { Object.assign(this, f); },
};
const makeCard = id => ({ u: Run.uid++, id, tr: CARDS[id].tr.slice() });
// 某個玩家在哪間；正在打架（走流程）的那間
const roomOf = p => (p ? Run.rooms[p.room] || null : null);
const fightRoom = () => (W.room != null ? Run.rooms[W.room] || null : null);
const isFight = room => !!room && !!ROOM_KINDS[room.kind].fight;

// ---------- 房間流程（房主） ----------
//   每種房間進去之後依序走的步驟，全部走完＝平靜（門打開、可以整理牌組；選牌畫面等收尾動畫演完自己跳出來）。
//   **加一步、拿掉一步、換順序只改 ROOM_FLOW**；每一步做什麼寫在 ROOM_STEPS（start：開始時做一次；tick：每幀，回傳 true＝這步完成）。
//   沒寫在 ROOM_FLOW 的房間（寶箱、商店…）沒有步驟，一進去就平靜。同時只有一間在走流程（W.room）。
const ROOM_FLOW = {
  fight: ['intro', 'waves', 'after', 'revive', 'reward', 'open'],
  elite: ['pull', 'intro', 'waves', 'after', 'revive', 'reward', 'open'],
  boss: ['pull', 'intro', 'boss', 'revive', 'reward', 'open', 'stairs'],
};
const ROOM_STEPS = {
  // 精英、王：不在這間的人全部拉進來（倒數 doorWait），到齊才往下
  pull: {
    start(room) { for (const p of W.players) if (!p.gone && p.room !== room.id) { p.go = null; startTravel(p, room.id, null, RN.doorWait); } },
    tick(room) { return W.players.every(p => p.gone || p.room === room.id); },
  },
  // 進來先喘口氣再出怪
  intro: { tick: () => W.stepT >= RN.intro },
  // 小怪一隻一隻補上來（場上最多 WAVES.field 隻，照人數查），殺光、沒有排隊的就完成
  waves: {
    start(room) { emitFx({ k: 'wave', id: room.id }); W.pending = roomQueue(room); spawnQueued(); W.waveT = W.t; },
    tick() {
      const alive = W.enemies.filter(e => !e.dead).length, K = CFG.WAVES;
      if (W.pending.length && alive < byCount(K.field, W.players.length) && W.t - W.waveT >= K.gap / W.players.length) { spawnQueued(); W.waveT = W.t; }   // 每個人每 gap 秒補一隻
      return !alive && !W.pending.length;
    },
  },
  // 王：最後一層的王打倒就贏（checkEnd 結束整局，不會走到下一步）；不然清掉小怪、往下走
  boss: {
    start(room) { bossSouls(); spawnBoss(Run.boss); },
    tick() {
      if (!W.boss || W.boss.hp > 0 || isLastFloor()) return false;
      for (const e of W.enemies) e.dead = true;
      emitFx({ k: 'bossdie', x: Math.round(W.boss.x), y: Math.round(W.boss.y), mid: 1, kind: W.boss.kind });
      W.boss = null; W.moons = []; W.webs = []; W.echo = null;
      return true;
    },
  },
  // 最後一隻死掉之後再等一下（死掉的動畫、撿東西的空檔）
  after: { tick: () => W.stepT >= RN.clearWait },
  // 倒地的站起來（打的時候倒地就躺著，等隊友來救或打完）
  revive: {
    start(room) { taskWin(room); for (const p of W.players) if (p.down && !p.gone && p.room === room.id) { p.down = false; p.rev = 0; p.hp = p.maxhp * RN.clearRevive; p.inv = 1; emitFx({ k: 'revive', s: p.slot, x: Math.round(p.x), y: Math.round(p.y), rm: room.id }); } },
  },
  // 每人拿金幣、排獎勵（全隊都拿，不在房間裡的也有）
  reward: {
    start(room) {
      const T = ROOM_KINDS[room.kind], first = room.kind === 'fight' && Run.floor === 0 && !Run.rooms.some(r => r !== room && r.kind === 'fight' && r.cleared);
      for (const slot of Run.order) {
        if (first) addCardOffer(slot);   // 整局第一間戰鬥房：另外給一次招式三選一（前期拿牌太少，湊不出同色）
        if (T.gold) Run.gold[slot] = (Run.gold[slot] || 0) + RN.gold[T.gold];
        if (T.relic) addRelicOffer(slot, T.boss ? RN.bossRelicOffer : RN.relicOffer, T.boss);
        if (T.boss) addBoostOffer(slot);   // 王另外給強化三選一
        if (T.ups) { const left = upsLeft(slot); if (left.length) Run.offers[slot].push({ k: 'up', list: left.map(up => ({ up })) }); else addBoostOffer(slot); }   // 精英：還沒拿的右鍵升級選一個，拿完了給強化
        if (T.card) addCardOffer(slot);   // 精英：再給一次招式三選一（只靠升級、寶箱、商店，三色湊不齊）
      }
    },
  },
  // 門打開
  // 魂：每個人都拿一樣多（最後一層的王倒了直接結束整局，在 endFight 給）
  open: { start(room) { gainSouls(room); const T = ROOM_KINDS[room.kind]; room.cleared = 1; emitFx({ k: 'clear', id: room.id, gold: T.gold ? RN.gold[T.gold] : 0 }); } },
  // 王房中間出現往下一層的洞
  stairs: { start(room) { room.stairs = 1; } },
};
const flowOf = room => ROOM_FLOW[room.kind] || [];
const flowDone = room => (room.step || 0) >= flowOf(room).length;
// 平靜＝流程走完：門開著、可以用房間中間的東西、可以整理牌組
const roomCalm = room => !!room && flowDone(room);
// 能不能進這間：走完流程的隨時能進；還沒的要沒人在打架（或就是正在打的那間：進去幫忙）
const canEnter = room => !!room && (flowDone(room) || W.room == null || W.room === room.id);
const isLastFloor = () => Run.floor >= CFG.FLOORS.length - 1;
// 門：這間房現在能走的門（密室的門要先打開裂牆）
const openDoors = room => Object.keys(room.doors).filter(d => room.hidden !== d || room.revealed);

// ---------- 地圖 ----------
// 從起點長出房間（隨機挑一間往旁邊長），王房＝離起點最遠、門不在北邊的死路，其他種類打亂分配；再挑一個空格當密室（從旁邊那間的牆打開）
// 房間怎麼接：{ rooms, depth 離起點幾間, boss, free 這格空著嗎 }
const floorRooms = fl => Object.assign({}, CFG.FLOOR.rooms, CFG.FLOORS[fl].rooms);   // 這一層每種房幾間
function floorLayout(fl, more = 0) {   // more：多幾間（賭桌、祭壇）
  const want = Object.values(floorRooms(fl)).reduce((a, b) => a + b, 0) + 1 + more;   // ＋王房
  const rooms = [{ id: 0, gx: 0, gy: 0 }], at = new Map([['0,0', 0]]);
  const free = (x, y) => !at.has(x + ',' + y);
  const nbrs = (x, y) => Object.values(DIRS).filter(([dx, dy]) => !free(x + dx, y + dy)).length;
  for (let tries = 0; rooms.length < want + 1 && tries < 4000; tries++) {
    // 新房間只能貼著一間舊房間（長成樹、有分岔和死路，不會擠成一大塊）；少鄰居的房間比較容易長出去
    const r = rooms[Math.floor(Math.random() * rooms.length)], [, [dx, dy]] = pick(Object.entries(DIRS)), x = r.gx + dx, y = r.gy + dy;
    if (!free(x, y) || nbrs(x, y) !== 1 || nbrs(r.gx, r.gy) >= 3 || Math.random() < nbrs(r.gx, r.gy) * 0.3) continue;
    const n = { id: rooms.length, gx: x, gy: y };
    rooms.push(n); at.set(n.gx + ',' + n.gy, n.id);
  }
  for (const r of rooms) {
    r.doors = {};
    for (const [d, [dx, dy]] of Object.entries(DIRS)) { const k = (r.gx + dx) + ',' + (r.gy + dy); if (at.has(k)) r.doors[d] = at.get(k); }
    r.used = {}; r.cleared = 0; r.seen = 0; r.known = 0;
  }
  // 離起點幾間（深度）
  const depth = { 0: 0 }, q = [0];
  while (q.length) { const r = rooms[q.shift()]; for (const id of Object.values(r.doors)) if (depth[id] == null) { depth[id] = depth[r.id] + 1; q.push(id); } }
  const far = rooms.slice(1).sort((a, b) => depth[b.id] - depth[a.id] || Object.keys(a.doors).length - Object.keys(b.doors).length);
  // 王站北牆中間、最滿的佈置也在那裡：王房的門不開在北邊；最遠的都朝北就不算（ok 0），makeFloor 重排
  const boss = far.find(r => Object.keys(r.doors).length === 1 && r.doors.n == null) || far[0];
  return { rooms, depth, boss, free, ok: boss.doors.n == null && depth[boss.id] === depth[far[0].id] };
}
// 打精英之前走得到補給：從起點走，不穿過精英房、王房、密室，碰得到休息或商店（沒有精英的層算過）
function supplyFirst(rooms) {
  const seen = new Set([0]), q = [0];
  while (q.length) { const r = rooms[q.shift()]; if (r.kind === 'rest' || r.kind === 'shop') return true; for (const [d, id] of Object.entries(r.doors)) if (!seen.has(id) && r.hidden !== d && !['elite', 'boss'].includes(rooms[id].kind)) { seen.add(id); q.push(id); } }
  return !rooms.some(r => r.kind === 'elite');
}
function makeFloor(fl) { let R = layFloor(fl); for (let k = 0; k < 100 && !supplyFirst(R); k++) R = layFloor(fl); return R; }   // 排不出補給就整張重排
function layFloor(fl) {
  // 精英房離起點至少 eliteMin 間（太早碰到還沒拿到牌）：這張排不出來就重排
  const min = CFG.FLOOR.eliteMin[fl] || 1, okAt = L => L.rooms.filter(r => r.id && r !== L.boss && L.depth[r.id] >= min);
  const news = taskIds('room').filter(openedAny), extra = news.length && Math.random() < CL.room ? [pick(news)] : [];
  let L = floorLayout(fl, extra.length); for (let k = 0; k < 300 && !(L.ok && okAt(L).length); k++) L = floorLayout(fl, extra.length);
  const { rooms, depth, boss, free } = L;
  boss.kind = 'boss';
  rooms[0].kind = 'start';
  const elite = min > 1 && pick(okAt(L).length ? okAt(L) : rooms.filter(r => r.id && r !== boss && depth[r.id] > 1)); if (elite) elite.kind = 'elite';
  const kinds = shuffle(Object.entries(floorRooms(fl)).flatMap(([k, n]) => Array(n).fill(k)).concat(extra)); if (elite) kinds.splice(kinds.indexOf('elite'), 1);
  // 起點隔壁第一間一定是戰鬥（先打一場才有東西可以整理）
  const first = rooms.filter(r => !r.kind && depth[r.id] === 1)[0];
  if (first) { first.kind = 'fight'; kinds.splice(kinds.indexOf('fight'), 1); }
  for (const r of rooms) if (!r.kind) r.kind = kinds.pop() || 'fight';
  // 密室：旁邊有房間的空格（不接王房、起點）
  const spots = [];
  for (const r of rooms) if (r.kind !== 'boss' && r.kind !== 'start') for (const [d, [dx, dy]] of Object.entries(DIRS)) if (free(r.gx + dx, r.gy + dy)) spots.push([r, d]);
  if (spots.length) {
    const [r, d] = pick(spots), s = { id: rooms.length, gx: r.gx + DIRS[d][0], gy: r.gy + DIRS[d][1], kind: 'secret', doors: { [OPP[d]]: r.id }, used: {}, cleared: 0, seen: 0, known: 0 };
    const R = RN.secret, x = Math.random() * Object.values(R).reduce((a, b) => a + b, 0); let acc = 0;
    s.prize = Object.keys(R).find(k => (acc += R[k]) > x) || 'relic';   // 密室的獎勵：地圖生成時抽一種（進去前就看得到）
    rooms.push(s); r.doors[d] = s.id; r.hidden = d; r.revealed = 0;
    depth[s.id] = depth[r.id] + 1;
  }
  // 房型：照種類抽（shapes 沒寫的從 ROOM_SHAPE_POOL 抽），隨機翻面；seed 讓每台電腦算出一樣的邊緣和通路
  for (const r of rooms) Object.assign(r, { shape: pick(ROOM_KINDS[r.kind].shapes || ROOM_SHAPE_POOL), fx: Math.random() < 0.5 ? 1 : 0, fy: Math.random() < 0.5 ? 1 : 0, seed: 1 + Math.floor(Math.random() * 2e9) });
  for (const r of rooms) r.depth = depth[r.id] + fl * CFG.FLOOR.depthPer;
  const bag = []; for (const r of rooms.filter(r => isFight(r) && !ROOM_KINDS[r.kind].boss).sort((a, b) => a.depth - b.depth)) Object.assign(r, roomEnemies(r.kind, r.depth, fl, bag, depth[r.id]));
  return rooms;
}

// ---------- 進房間、流程、走門（房主） ----------
// 這層的王：隊裡還沒有人打倒過這層的任何一隻＝第一隻（最簡單的）；打倒過就全部一起抽
const pickBoss = fl => { const L = CFG.FLOORS[fl].boss; return Run.order.some(s => L.some(k => metaOf(s).beat.includes(k))) ? pick(L) : L[0]; };
function startFloor(fl) {
  powReset(); Run.floor = fl; Run.boss = pickBoss(fl); if (fl === 2) taskAdd('altar'); Run.rooms = makeFloor(fl); Run.shops = {}; W.room = null;   // 商店（含別人賣的寶石）換層就不見
  // 往下一層：王戰打完常常剩一點血，兩層之間又沒有別的回血，直接進下一層太難（試玩 12-08：打完蟲母剩 14／110）
  if (fl > 0) for (const p of W.players) if (!p.gone) { p.down = false; p.rev = 0; p.hp = Math.min(p.maxhp, Math.max(0, p.hp) + p.maxhp * RN.floorHeal * healUp()); }
  emitFx({ k: 'floor', n: fl, boss: Run.boss, heal: fl > 0 ? Math.round(RN.floorHeal * healUp() * 100) : 0 });
  W.dummies = Run.rooms.filter(r => ROOM_KINDS[r.kind].dummy).map(makeDummy);
  for (const p of W.players) { p.go = null; enterRoom(p, 0, null); }
}
// 斷線的人接回來（房主）：站到隊友旁邊（正在打的那間有人站著就去那裡），血、倒地都照斷線那時候；回傳那台電腦要照著改的事件（OWN_FX.enter）
//   收尾、右鍵的編號是他自己電腦數的，重整後從頭數：舊的紀錄要清掉，不然會加到以前那幾串上
function comeBack(p) {
  const up = alivePlayers().filter(q => q !== p), here = up.filter(q => q.room === W.room), L = here.length ? here : up, near = q => (q.room === p.room ? 0 : 1e6) + dist(q, p);
  const m = L.sort((a, b) => near(a) - near(b))[0] || W.players.find(q => q !== p && !q.gone);
  if (m) {
    p.room = m.room; p.x = m.x; p.y = m.y; const r = roomOf(m), free = q => { const c = clampTo(r, q.x, q.y, p.r); return Math.hypot(c.x - q.x, c.y - q.y) < 1 && !tileHit(q.x, q.y, p.r) && !solids(m.room).some(([x, y, R]) => Math.hypot(q.x - x, q.y - y) < R + p.r); };
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = { x: m.x + Math.cos(a) * 44, y: m.y + Math.sin(a) * 44 }; if (free(q)) { p.x = q.x; p.y = q.y; break; } }
  }
  Object.assign(p, { gone: false, go: null, act: null, later: [], kx: 0, ky: 0, hold: null, stance: 0, charging: 0, dashing: 0, brew: 0, finS: null, finH: null, mate: null, inv: CFG.REVIVE.inv, enterT: W.t });
  emitFx({ k: 'back', s: p.slot }); return { k: 'enter', id: p.room, s: p.slot, ps: { [p.slot]: [Math.round(p.x), Math.round(p.y)] } };
}
// p 進 id 這間。walked：走過門進來的（位置已經換算好，不動）；from：傳送過來時從哪個門（站在對面的門口），沒有就站中間
function enterRoom(p, id, from, walked) {
  const room = Run.rooms[id];
  if (!room || !p) return;
  p.room = id; room.seen = 1; room.known = 1;
  for (const d of openDoors(room)) Run.rooms[room.doors[d]].known = 1;
  // 同一個門／中間進來的人排開（照 slot，不會疊在一起）
  const n = W.players.length, off = (W.players.indexOf(p) - (n - 1) / 2) * 60, side = from ? OPP[from] : null;
  if (walked) { /* 走過來的 */ }
  else if (!side) { const c = roomMid(room); p.x = c.x + off; p.y = c.y + 120; }
  else { const dp = doorPos(room, side), inX = side === 'w' ? 90 : side === 'e' ? -90 : 0, inY = side === 'n' ? 90 : side === 's' ? -90 : 0; p.x = dp.x + inX + (inX ? 0 : off); p.y = dp.y + inY + (inY ? 0 : off); }
  // enterT：剛進來的一秒內不理會「走進門」（那台電腦還沒收到換房間、還站在舊的門口）
  if (!walked) { p.inv = Math.max(p.inv, 1); p.act = null; p.later = []; p.kx = p.ky = 0; }
  p.enterT = W.t; p.chain = 0; p.nock = 0; p.load = 0;   // 換房間連擊、搭箭、蓄右鍵歸零
  if (!flowDone(room) && W.room == null) beginFlow(room);
  if (room.kind === 'shop' && !Run.shops[room.id]) Run.shops[room.id] = makeShop();
  // 走過來的不帶位置（那台電腦在等回覆時還在走）；傳送的帶新位置
  emitFx(walked ? { k: 'enter', id, s: p.slot, walk: 1 } : { k: 'enter', id, s: p.slot, ps: { [p.slot]: [Math.round(p.x), Math.round(p.y)] } });
  Run.changed();
}
// 這間開始走流程：打架用的世界清乾淨
function beginFlow(room) {
  W.room = room.id; room.step = room.step || 0;
  for (const p of W.players) p.drained = 0;   // 汲取：一間的上限
  Object.assign(W, { eb: [], lobs: [], grubs: [], jobs: [], tele: [], orbs: [], stones: [], zones: [], pits: [], marks: [], acids: [], souls: [], moons: [], webs: [], echo: null, pending: [], enemies: [], boss: null, stepOn: false, stepT: 0 });
}
// 每幀（房主）：每個人的走門倒數、正在打的那間的流程
function updateRoom(dt) {
  lateStep();
  for (const p of W.players) {
    if (!p.go) continue;
    p.go.t -= dt;
    if (p.go.t > 0) continue;
    const g = p.go; p.go = null;
    if (g.to === 'down') { startFloor(Run.floor + 1); return; }
    // 倒數的時候那間被別人開打了：進不去就留在原地
    if (canEnter(Run.rooms[g.to])) enterRoom(p, g.to, g.d); else emitFx({ k: 'busy', s: p.slot });
  }
  const room = fightRoom();
  if (!room) return;
  const F = flowOf(room);
  while ((room.step || 0) < F.length) {
    const S = ROOM_STEPS[F[room.step]];
    if (!W.stepOn) { W.stepOn = true; W.stepT = 0; if (S.start) S.start(room); }
    else W.stepT += dt;
    if (W.mode !== 'fight' || (S.tick && !S.tick(room))) return;
    room.step++; W.stepOn = false; Run.changed();
  }
  W.room = null;
}
// p 開始往 to 走（倒數 t 秒）；to＝'down'：往下一層
function startTravel(p, to, d, t = RN.soloWait) {
  if (!p || p.go) return;
  p.go = { to, d, t };
  emitFx({ k: 'travel', s: p.slot, d: d || '', down: to === 'down' ? 1 : 0, t, to });
}

// ---------- 獎勵（每人自己的，排著等選） ----------
//   offer = { k: 'card', list: [招式], first 開局那次 } | { k: 'boost', list: [強化] } | { k: 'relic', list: [遺物] } | { k: 'up', list: [{ up }] }（右鍵升級）：都是選一個
//   basic：三選一也會出基本牌（連放同一招用；商店不賣）
function cardChoices(slot, n, basic) {
  // 一張一色：先抽 n 個顏色（最長那串的顏色 keep 一定在裡面；還沒有串＝手上最多種的那色）、再從那色抽牌；只出角色自己的招式；單人不出給隊友的牌
  //   keep 那張抽手上還沒有的招（同一招兩張只算 1 種，湊不成串），那色全拿過了才隨便抽
  const C = CHARS[Run.chars[slot]], pool = C.pool.filter(id => id !== C.basic && !(soloRun() && teamCard(id))), own = new Set([...deckOf(slot), ...((Run.rows[slot] || {}).bag || [])].map(c => c.id)), run = longestRun(slot);
  const kinds = c => [...own].filter(id => CARD_COL[id] === c).length, keep = run ? run.c : Object.keys(FIN_COLS).filter(kinds).sort((a, b) => kinds(b) - kinds(a))[0];
  const cols = shuffle(Object.keys(FIN_COLS).filter(c => pool.some(id => CARD_COL[id] === c))), k = cols.indexOf(keep); if (k >= n) cols.unshift(...cols.splice(k, 1));
  const ids = cols.slice(0, n).map(c => { const L = pool.filter(id => CARD_COL[id] === c), fresh = c === keep ? L.filter(id => !own.has(id)) : []; return pick(fresh.length ? fresh : L); });
  while (ids.length < n) { const L = pool.filter(id => !ids.includes(id)); if (!L.length) break; ids.push(pick(L)); }   // 顏色不夠：隨便補
  // 基本牌（連放用）：機率跟從整個牌池抽 n 張一樣，換掉一張不是 keep 那色的
  if (basic && Math.random() < n / (pool.length + 1)) { const at = ids.map((id, i) => (CARD_COL[id] === keep ? -1 : i)).filter(i => i >= 0); if (at.length) ids[pick(at)] = C.basic; }
  return shuffle(ids).map(id => makeCard(id));
}
// 開局：紅、藍、黃各一張選一張，選了直接裝進左鍵排，不能不選（沒選走不出第一間）
//   要別的牌配合才有用的不出，那色扣完沒牌了才放寬
const FIRST_NO = ['load', 'chase', 'slam', 'spread', 'prime'];
//   four（角色 2 級）：多一張，隨機一色、不跟前三張同名
function firstCards(slot, four) {
  const C = CHARS[Run.chars[slot]], pool = C.pool.filter(id => !(soloRun() && teamCard(id)));
  const list = Object.keys(FIN_COLS).map(c => { const L = pool.filter(id => CARD_COL[id] === c), ok = L.filter(id => !CARDS[id].tr.some(t => FIRST_NO.includes(t))); return pick(ok.length ? ok : L); });
  if (four) { const L = pool.filter(id => CARD_COL[id] && !list.includes(id)), ok = L.filter(id => !CARDS[id].tr.some(t => FIRST_NO.includes(t))); if (L.length) list.push(pick(ok.length ? ok : L)); }
  return list.map(id => makeCard(id));
}
const addFirstOffer = (slot, four) => Run.offers[slot].push({ k: 'card', first: 1, list: firstCards(slot, four) });
// 強化三選一：名稱不重複、1 級
const boostPool = slot => Object.keys(BOOSTS).filter(id => !BOOSTS[id].lock || opened(slot, id));   // 地窖掀開的才抽得到（cellar.js）
// 強化三選一：原本的 8 種抽 n 張（新的不擠掉它們），掀開過新強化的人最後多一格，只從掀開的抽。was：重抽時盡量不出剛剛那幾個
function boostChoices(slot, n, was = []) {
  const old = L => { const S = shuffle(L); return [...S.filter(id => !was.includes(id)), ...S.filter(id => was.includes(id))]; }, P = boostPool(slot);
  return [...old(P.filter(id => !BOOSTS[id].lock)).slice(0, n), ...old(P.filter(id => BOOSTS[id].lock)).slice(0, 1)].map(id => makeBoost(id, 1));
}
// 骰子（遺物）：招式、強化的選單換成「隨機兩個不一樣的，都給」（開局那張、祭壇不算）
const diceable = o => (o.k === 'card' || o.k === 'boost') && !o.first && !o.altar && !o.dice;
const diceRoll = o => ({ k: o.k, dice: 1, list: shuffle(o.list).filter((c, i, L) => L.findIndex(x => x.id === c.id) === i).slice(0, CFG.RELIC.dice) });
const giveOffer = (slot, o) => Run.offers[slot].push(hasRelic(slot, 'dice') ? diceRoll(o) : o);
const addBoostOffer = slot => giveOffer(slot, { k: 'boost', list: boostChoices(slot, pickN(slot, RN.boost.offer)) });
const boostOfferN = slot => pickN(slot, RN.boost.offer) + (boostPool(slot).some(id => BOOSTS[id].lock) ? 1 : 0);   // 強化會給幾張選（休息寫的數字）
// 商店的強化：全部一起抽，新的最多 1 件
function boostGoods(slot, n) { let k = 0; return shuffle(boostPool(slot)).filter(id => !BOOSTS[id].lock || k++ < 1).slice(0, n).map(id => makeBoost(id, 1)); }
// ---------- 經驗（房主）：全隊一條；升級每人排一個三選一（打架中排著，房間打完才跳出來選） ----------
//   隊友的經驗條靠快照（net.js 的 xp），升級才整包廣播
const xpNeed = lv => RN.xp.base + RN.xp.grow * lv;   // 從 lv 升到 lv+1 要多少
function gainXp(v) {
  if (!(v > 0) || !Run.order.length) return;
  Run.xp += v;
  let up = 0;
  while (Run.xp >= xpNeed(Run.lv)) { Run.xp -= xpNeed(Run.lv); Run.lv++; up++; for (const slot of Run.order) addLevelOffer(slot); }
  if (up) { emitFx({ k: 'lvup', lv: Run.lv, n: up }); Run.changed(); }
}
// 還有獎勵沒選：走不出這間（走門、地圖傳送、跳洞都不行；選了或「都不要」才能走）
const owesPick = slot => (Run.offers[slot] || []).length > 0 || Run.late.some(q => q.s === slot);
function addCardOffer(slot) { giveOffer(slot, { k: 'card', list: cardChoices(slot, pickN(slot, RN.offer), true) }); }
// 升級：第 3、6、9…級招式三選一，其他級強化三選一
const moveLv = lv => lv % RN.boost.moveEvery === 0;
function addLevelOffer(slot) { if (moveLv(Run.lv)) addCardOffer(slot); else addBoostOffer(slot); }
const upsLeft = slot => Object.keys(RMB_UPS).filter(id => RMB_UPS[id].ch === Run.chars[slot] && !upsOf(slot).includes(id) && !Run.offers[slot].some(o => (o.list || []).some(c => c && c.up === id)));
const relicChoices = (slot, boss) => shuffle(relicPool(slot, boss).filter(id => !Run.offers[slot].some(o => o.k === 'relic' && o.list.includes(id))));   // 排著的獎勵裡已經有的不重複出
// 王掉的：兩個有代價的，其他普通的；哪邊不夠就拿另一邊補（不是王掉的，L 裡本來就沒有有代價的）
function kingMix(L, n) {
  const K = L.filter(id => RELICS[id].king), O = L.filter(id => !RELICS[id].king), k = Math.min(K.length, Math.max(Math.min(2, n), n - O.length));
  return shuffle([...K.slice(0, k), ...O.slice(0, n - k)]);
}
function addRelicOffer(slot, n = RN.relicOffer, boss) {
  const left = kingMix(relicChoices(slot, boss), pickN(slot, n));
  if (left.length) Run.offers[slot].push(Object.assign({ k: 'relic', list: left }, boss ? { boss: 1 } : null));
}
// 商店：招式每人自己一份（cards[slot]）；goods[slot]：每人自己的強化；紅水瓶、遺物全隊一個貨架（wares），誰買走了別人就沒得買
function makeShop() {
  const cards = {}, goods = {}, wares = [], B = RN.boost;
  for (const s of Run.order) {
    cards[s] = cardChoices(s, B.shopMoves).map(c => ({ k: 'card', c, cost: B.price.move }));
    goods[s] = boostGoods(s, B.shopBoosts).map(c => ({ k: 'boost', c, cost: B.price.boost }));
  }
  for (let i = 0; i < Math.max(RN.shopPotions, W.players.filter(p => !p.gone).length); i++) wares.push({ k: 'potion', cost: RN.price.potion });
  for (const id of shuffle(RELIC_IDS.filter(id => relicFits(id))).slice(0, RN.shopRelics)) wares.push({ k: 'relic', id, cost: RN.price.relic });
  return { cards, goods, wares };
}
// 買不買得了：錢、紅水瓶帶滿了、遺物已經有了
const canBuy = (slot, it) => !!it && Run.gold[slot] >= it.cost && (it.k === 'potion' ? !hasRelic(slot, 'cup') && (Run.potions[slot] || 0) < potMax(slot) : it.k === 'relic' ? !hasRelic(slot, it.id) : true);
// 買了拿到什麼；回傳 false＝買不了（就不扣錢）
const BUY_GOT = {
  boost: (slot, it) => gainCard(slot, it.c),
  card: (slot, it) => gainCard(slot, it.c),
  potion: slot => Run.potions[slot]++,
  relic: (slot, it) => gainRelic(slot, it.id),
};

// ---------- 操作（房主算；隊友送 rop 過來） ----------
//   都只能在平靜的房間做（戰鬥中不讀牌）
//   open：打開房間中間的東西（寶箱、遺物台）　pick {n 第幾個獎勵, c 選第幾個（-1 不拿）}　reroll {n} 重抽
//   cell {u?}：加格台（沒 u＝強化格 +1，有 u＝升級那張強化）　rest {v: 'heal'|'boost'}　buy {n|g|w}　sellBoost {u}；排牌 place／swap／merge（多人之間不能送牌）
const roomOfSlot = slot => roomOf(playerBySlot(slot));
// 房間中間的東西每人用一次
const objLeft = (r, slot) => 1 - (r.used[slot] || 0);
// 這間對這個人來說沒事了（地圖上壓黑）：打完、中間的東西用完；商店隨時能回來買，不算
const roomDone = (r, slot) => { const obj = ROOM_KINDS[r.kind].obj; return !!r.seen && roomCalm(r) && !r.stairs && (!obj || (obj !== 'shop' && objLeft(r, slot) <= 0)); };
const myObj = (slot, obj) => { const r = roomOfSlot(slot); return r && ROOM_KINDS[r.kind].obj === obj && objLeft(r, slot) > 0 ? r : null; };
const RUN_OPS = {
  // 招式牌＋強化牌的排牌（js/cards.js ROW_OPS）
  place: (slot, op) => rowOp(slot, 'place', op),
  swap: (slot, op) => rowOp(slot, 'swap', op),
  merge: (slot, op) => rowOp(slot, 'merge', op),
  // 地圖（M）點走過的房間：只有自己、馬上過去（有人在打的話，別的還沒打完的房間進不去）
  warp(slot, op) {
    const to = Run.rooms[op.to], p = playerBySlot(slot);
    if (!p || !to || !to.seen || to.id === p.room || p.go || owesPick(slot) || !canEnter(to)) return false;
    enterRoom(p, to.id, null);
    return true;
  },
  open(slot) {
    const r = myObj(slot, 'chest') || myObj(slot, 'relic');
    if (!r) return false;
    if (ROOM_KINDS[r.kind].obj === 'chest') addCardOffer(slot);
    else ({ relic: addRelicOffer, boost: addBoostOffer, card: addCardOffer })[r.prize || 'relic'](slot);   // 密室：地圖生成時抽好的那種
    r.used[slot] = 1;
    return true;
  },
  //   pick {n 第幾個獎勵, c 選第幾個（-1 不拿）}
  pick(slot, op) {
    const L = Run.offers[slot], o = L && L[op.n];
    if (!o) return false;
    const c = o.list[op.c];
    if ((o.first || o.altar || o.dice) && c == null) return false;   // 祭壇：牌燒了，一定要選一張；骰子：點哪個都是全拿
    if (c != null) {
      if (o.k === 'relic') gainRelic(slot, c);
      else if (o.dice) for (const x of o.list) gainCard(slot, x);
      else if (o.altar) altarGot(slot, c, o.bo[op.c]);
      else if (c.up) { if (!upsOf(slot).includes(c.up)) Run.ups[slot].push(c.up); }
      else if (o.first) { Run.rows[slot].left.push(c); syncDeck(slot); }
      else gainCard(slot, c);
    }
    L.splice(op.n, 1);
    return true;
  },
  // 重抽（角色 5、9 級）：n 第幾個獎勵
  reroll(slot, op) {
    const o = (Run.offers[slot] || [])[op.n]; if (!canReroll(slot, o)) return false;
    o.list = REROLL[o.k](slot, o); Run.meta[slot].rr--;
    return true;
  },
  table: (slot, op) => tableOp(slot, op),   // 賭桌、祭壇（cellar.js）
  altar: (slot, op) => altarOp(slot, op),
  // 加格台：每人一次，二選一：強化格 +1；有 u＝升級自己那張強化（插著的、備用區的都行）
  cell(slot, op) {
    const table = myObj(slot, 'cell');
    if (!table) return false;
    if (op && op.u != null) {
      const c = cellUps(slot).find(c => c.u === op.u);
      if (!c) return false;
      c.lv++; syncDeck(slot);
    } else Run.rows[slot].cap++;
    table.used[slot] = 1;
    return true;
  },
  // 賣強化（商店）：左右鍵排、備用區的一張換金幣
  sellBoost(slot, op) {
    const r = roomOfSlot(slot), a = r && r.kind === 'shop' && seatOf(Run.rows[slot], op.u);
    if (!a || !isBoost(a.c)) return false;
    Run.rows[slot][a.z].splice(a.i, 1); syncDeck(slot);
    Run.gold[slot] += RN.boost.sell[a.c.lv - 1];
    return true;
  },
  // 休息：回血或強化三選一
  rest(slot, op) {
    const r = myObj(slot, 'rest'), p = playerBySlot(slot);
    if (!r) return false;
    if (op.v === 'heal' && p) p.hp = Math.min(p.maxhp, p.hp + p.maxhp * RN.restHeal * healUp());
    else if (op.v === 'boost') addBoostOffer(slot);
    else return false;
    r.used[slot] = 1;
    return true;
  },
  buy(slot, op) {
    // op.n：自己的招式第幾張；op.g：自己的強化第幾樣；op.w：共用貨架第幾樣
    const r = roomOfSlot(slot), S = r && r.kind === 'shop' && Run.shops[r.id], L = S && (op.w != null ? S.wares : op.g != null ? S.goods[slot] : S.cards[slot]), i = op.w != null ? op.w : op.g != null ? op.g : op.n, it = L && L[i];
    if (!canBuy(slot, it) || BUY_GOT[it.k](slot, it, op) === false) return false;
    Run.gold[slot] -= it.cost; L[i] = null; if (op.w != null) (S.who = S.who || {})[i] = slot;   // 共用的貨：寫誰買走的
    return true;
  },
};
// 加格台能升級的強化（一張都沒有＝「升級」那張灰掉）
const cellUps = slot => ROWS.flatMap(z => Run.rows[slot][z]).filter(c => isBoost(c) && c.lv < BOOST_LV);
function runOp(slot, op) {
  if (W.mode !== 'fight' || !op || !RUN_OPS[op.k] || !roomCalm(roomOfSlot(slot)) || !Run.rows[slot]) return false;
  const ok = RUN_OPS[op.k](slot, op);
  if (ok) Run.changed();
  return ok;
}

// ---------- 電腦玩家（遊戲裡沒用到，測試的預設；有湊 build 的在 tests/build.js）：在平靜的房間把能做的都做掉 ----------
//   拿第一個（開局那次隨便一色）、加格台用掉、休息回血、備用區的強化放到左鍵排第一個會被吃到的位置
function runAuto(slot) {
  const p = playerBySlot(slot), r = roomOf(p);
  if (!r || !roomCalm(r) || !p) return;
  RUN_OPS.open(slot); cellarAuto(slot);
  for (let k = 0; k < 40 && Run.offers[slot].length; k++) if (!RUN_OPS.pick(slot, { n: 0, c: Run.offers[slot][0].first ? Math.floor(Math.random() * 3) : 0 })) RUN_OPS.pick(slot, { n: 0, c: -1 });
  const up2 = cellUps(slot).find(c => c.lv >= 2); RUN_OPS.cell(slot, up2 ? { u: up2.u } : null);   // 有 2 級的就升級，不然拿格子
  if (myObj(slot, 'rest')) RUN_OPS.rest(slot, { v: 'heal' });
  const ups = upsOf(slot).length;
  for (const b of Run.rows[slot].bag.filter(isBoost)) for (let i = 0; i <= Run.rows[slot].left.length; i++) {
    const nx = rowsAfter(Run.rows[slot], 'place', { u: b.u, z: 'left', i }, ups);
    if (nx.rows && (eatOf(nx.rows, ups).to[b.u] || []).length) { rowOp(slot, 'place', { u: b.u, z: 'left', i }); break; }
  }
  Run.changed();
}
// 電腦選下一間（p 在的那間）：先走沒去過的（密室打開了也會去），都去過就去王房；回傳要走的門
function autoDoor(p) {
  const r = roomOf(p), ds = openDoors(r);
  if (r.stairs) return 'down';
  const pathTo = goal => {   // 走向某一類房間的第一步
    const prev = { [r.id]: null }, q = [r.id];
    while (q.length) {
      const x = Run.rooms[q.shift()];
      if (goal(x) && x.id !== r.id) { let y = x.id; while (prev[y] !== r.id) y = prev[y]; return ds.find(d => r.doors[d] === y); }
      for (const d of openDoors(x)) { const y = x.doors[d]; if (prev[y] === undefined && (y === r.id || !isFight(Run.rooms[y]) || Run.rooms[y].cleared || goal(Run.rooms[y]))) { prev[y] = x.id; q.push(y); } }
    }
    return null;
  };
  return pathTo(x => !x.seen && x.kind !== 'boss') || pathTo(x => x.kind === 'boss') || ds[0];
}
