// DECKSTRIKE · floor.js：一局的流程（規則部分，不碰畫面和網路）
//   地圖：一層＝一格一格連在一起的房間（Sephiria 那樣自己走），開層就公開這層的王。
//   多人可以一個人先進去打、其他人留著交易調招式（每人 p.room）：走門、地圖傳送都只有自己過去；
//     同時只能在一間打架（W.room）：有人在打，其他還沒打完的房間進不去（可以進去幫忙）；精英、王房一有人進去就把全隊拉進來。
//   進房間之後照 ROOM_FLOW 一步一步走（出怪、清完、給獎勵、開門…），走完＝平靜。
//   全隊一條經驗 Run.xp／等級 Run.lv（打怪拿，升級每人三選一拿牌）。
//   每人自己的：牌組 Run.decks、遺物 Run.relics、右鍵升級 Run.ups、金幣 Run.gold、還沒選的獎勵 Run.offers（排著，換房間也不會不見）。
//   房間中間的東西（寶箱、融合台、休息、商店、遺物台）每人各用各的（room.used[slot]）。
//   房主（或單人）是正本：隊友的操作送 runOp 給房主，房主改完用 Run.onChange 廣播。
'use strict';

const RN = CFG.RUN;

// 房間種類：fight 要打仗；obj 房間中間的東西；gold 打完拿多少金幣（CFG.RUN.gold）；relic 打完拿遺物
//   打完房間不給牌：牌從升級、寶箱、商店來
//   budget：蟲的點數倍率；hp：蟲的血量倍率；hidden：藏在牆後面（密室）
const SMALL_ROOMS = ['nook', 'den', 'alcove'];   // 只有一樣東西的房間用小房型（terrain.js）
const ROOM_KINDS = {
  start: { name: '起點', col: '#c8b898', mark: '起', shapes: ['hall', 'round'], desc: '從這裡出發' },
  fight: { name: '戰鬥', col: '#c8b898', mark: '戰', fight: 1, budget: 1, gold: 'fight', desc: '關門，打完才開・掉金幣' },
  elite: { name: '精英', col: '#ff8a3d', mark: '精', shapes: ['arena'], fight: 1, solo: 1, hp: 1.25, gold: 'elite', relic: 1, gems: 1, desc: '一隻精英，會生小怪・打完拿遺物和寶石' },
  chest: { name: '寶箱', col: '#ffd84d', mark: '寶', shapes: SMALL_ROOMS, obj: 'chest', desc: '每人三選一拿牌' },
  fusion: { name: '融合台', col: '#d090ff', mark: '融', shapes: SMALL_ROOMS, obj: 'fusion', desc: '兩張牌融成一張' },
  rest: { name: '休息', col: '#6bff8f', mark: '休', shapes: SMALL_ROOMS, obj: 'rest', desc: `每人選一個：融合一次、刪一張牌、或回 ${Math.round(RN.restHeal * 100)}% 血` },
  shop: { name: '商店', col: '#4fd1ff', mark: '店', shapes: SMALL_ROOMS, obj: 'shop', desc: '買牌、刪牌・紅水瓶和遺物全隊搶' },
  secret: { name: '密室', col: '#ff8ad8', mark: '密', shapes: ['nook'], obj: 'relic', hidden: 1, desc: '藏在牆後，打裂縫打開・每人選一個遺物' },
  boss: { name: '王', col: '#e8503a', mark: '王', shapes: ['throne'], fight: 1, boss: 1, gold: 'boss', relic: 1, desc: '打倒牠往下一層' },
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
const clampTo = (room, x, y, pad = 0) => { const o = roomOrg(room), p = { x: clamp(x, o.x + pad, o.x + A.w - pad), y: clamp(y, o.y + pad, o.y + A.h - pad) }; return pad < 0 ? p : keepOnFloor(room, p, pad); };

const Run = {
  order: [], chars: {}, decks: {}, relics: {}, ups: {}, gold: {}, potions: {}, offers: {}, shops: {}, gems: {}, floor: 0, rooms: [], uid: 1, xp: 0, lv: 0,   // gems：每人的寶石欄（js/gems.js）
  onChange: null,
  changed() { if (this.onChange) this.onChange(); },
  init(roster) {
    Object.assign(this, { order: roster.map(r => r.slot), chars: {}, decks: {}, relics: {}, gold: {}, potions: {}, offers: {}, shops: {}, gems: {}, floor: 0, rooms: [], uid: 1, xp: 0, lv: 0 });
    for (const r of roster) {
      const ch = CHARS[r.char] ? r.char : 'blade';
      this.chars[r.slot] = ch; this.relics[r.slot] = []; this.ups[r.slot] = []; this.gold[r.slot] = 0; this.potions[r.slot] = RN.potion.start; this.offers[r.slot] = []; this.gems[r.slot] = [];
      this.decks[r.slot] = [];
      for (const [id, n] of CHARS[ch].start) for (let i = 0; i < n; i++) this.decks[r.slot].push(makeCard(id));
    }
  },
  pack() { const o = {}; for (const k of ['order', 'chars', 'decks', 'relics', 'ups', 'gold', 'potions', 'offers', 'shops', 'gems', 'floor', 'rooms', 'uid', 'xp', 'lv']) o[k] = this[k]; return o; },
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
  // 小怪分批出來，殺光、沒有排隊的就完成
  waves: {
    start(room) { emitFx({ k: 'wave', id: room.id }); W.pending = roomQueue(room); spawnBatch(); gemArmor(room); },
    tick() {
      const alive = W.enemies.filter(e => !e.dead).length;
      if (W.pending.length && alive < CFG.WAVES.batchMin) spawnBatch();
      return !alive && !W.pending.length;
    },
  },
  // 王：最後一層的王打倒就贏（checkEnd 結束整局，不會走到下一步）；不然清掉小怪、往下走
  boss: {
    start(room) { spawnBoss(CFG.FLOORS[Run.floor].boss); gemArmor(room); },
    tick() {
      if (!W.boss || W.boss.hp > 0 || isLastFloor()) return false;
      for (const e of W.enemies) e.dead = true;
      emitFx({ k: 'bossdie', x: Math.round(W.boss.x), y: Math.round(W.boss.y), mid: 1, kind: W.boss.kind });
      W.boss = null;
      return true;
    },
  },
  // 最後一隻死掉之後再等一下（死掉的動畫、撿東西的空檔）
  after: { tick: () => W.stepT >= RN.clearWait },
  // 倒地的站起來（打的時候倒地就躺著，等隊友來救或打完）
  revive: {
    start(room) { for (const p of W.players) if (p.down && !p.gone && p.room === room.id) { p.down = false; p.rev = 0; p.hp = p.maxhp * RN.clearRevive; p.inv = 1; emitFx({ k: 'revive', s: p.slot, x: Math.round(p.x), y: Math.round(p.y), rm: room.id }); } },
  },
  // 每人拿金幣、排獎勵（全隊都拿，不在房間裡的也有）
  reward: {
    start(room) {
      const T = ROOM_KINDS[room.kind];
      for (const slot of Run.order) {
        if (T.gold) Run.gold[slot] = (Run.gold[slot] || 0) + RN.gold[T.gold];
        if (T.relic) addRelicOffer(slot);
        if (T.gems) for (let i = 0; i < CFG.GEM.elite; i++) Run.gems[slot] = bagOf(slot).concat(randomGem());   // 精英：寶石直接進寶石欄（步驟 3 暫時；步驟 5 拿掉遺物）
      }
    },
  },
  // 門打開
  open: { start(room) { const T = ROOM_KINDS[room.kind]; room.cleared = 1; emitFx({ k: 'clear', id: room.id, gold: T.gold ? RN.gold[T.gold] : 0 }); } },
  // 王房中間出現往下一層的洞
  stairs: { start(room) { room.stairs = 1; } },
};
// 開打護甲寶石：這間開打時在房間裡的人護甲 +
function gemArmor(room) { for (const p of W.players) { const v = !p.gone && p.room === room.id ? gemStats(p.slot).armor : 0; if (v) p.armor = Math.min(S.armor.max, (p.armor || 0) + v); } }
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
// 從起點長出房間（隨機挑一間往旁邊長），王房＝離起點最遠的死路，其他種類打亂分配；再挑一個空格當密室（從旁邊那間的牆打開）
function makeFloor(fl) {
  const want = Object.values(CFG.FLOOR.rooms).reduce((a, b) => a + b, 0) + 1;   // ＋王房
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
  const boss = far.find(r => Object.keys(r.doors).length === 1) || far[0];
  boss.kind = 'boss';
  rooms[0].kind = 'start';
  const kinds = shuffle(Object.entries(CFG.FLOOR.rooms).flatMap(([k, n]) => Array(n).fill(k)));
  // 起點隔壁第一間一定是戰鬥（先打一場才有東西可以整理）
  const first = rooms.filter(r => !r.kind && depth[r.id] === 1)[0];
  if (first) { first.kind = 'fight'; kinds.splice(kinds.indexOf('fight'), 1); }
  for (const r of rooms) if (!r.kind) r.kind = kinds.pop() || 'fight';
  // 密室：旁邊有房間的空格（不接王房、起點）
  const spots = [];
  for (const r of rooms) if (r.kind !== 'boss' && r.kind !== 'start') for (const [d, [dx, dy]] of Object.entries(DIRS)) if (free(r.gx + dx, r.gy + dy)) spots.push([r, d]);
  if (spots.length) {
    const [r, d] = pick(spots), s = { id: rooms.length, gx: r.gx + DIRS[d][0], gy: r.gy + DIRS[d][1], kind: 'secret', doors: { [OPP[d]]: r.id }, used: {}, cleared: 0, seen: 0, known: 0 };
    rooms.push(s); r.doors[d] = s.id; r.hidden = d; r.revealed = 0;
    depth[s.id] = depth[r.id] + 1;
  }
  // 房型：照種類抽（shapes 沒寫的從 ROOM_SHAPE_POOL 抽），隨機翻面；seed 讓每台電腦算出一樣的邊緣和通路
  for (const r of rooms) Object.assign(r, { shape: pick(ROOM_KINDS[r.kind].shapes || ROOM_SHAPE_POOL), fx: Math.random() < 0.5 ? 1 : 0, fy: Math.random() < 0.5 ? 1 : 0, seed: 1 + Math.floor(Math.random() * 2e9) });
  for (const r of rooms) {
    r.depth = depth[r.id] + fl * CFG.FLOOR.depthPer;
    if (isFight(r) && !ROOM_KINDS[r.kind].boss) r.list = roomEnemies(r.kind, r.depth, fl);
  }
  return rooms;
}

// ---------- 進房間、流程、走門（房主） ----------
function startFloor(fl) {
  Run.floor = fl; Run.rooms = makeFloor(fl); W.room = null;
  // 往下一層：王戰打完常常剩一點血，兩層之間又沒有別的回血，直接進下一層太難（試玩 12-08：打完蟲母剩 14／110）
  if (fl > 0) for (const p of W.players) if (!p.gone) { p.down = false; p.rev = 0; p.hp = Math.min(p.maxhp, Math.max(0, p.hp) + p.maxhp * RN.floorHeal); }
  emitFx({ k: 'floor', n: fl, heal: fl > 0 ? Math.round(RN.floorHeal * 100) : 0 });
  for (const p of W.players) { p.go = null; enterRoom(p, 0, null); }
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
  p.enterT = W.t; p.chain = 0; p.nock = 0; p.load = 0; p.laps = 0; p.lapR = 0; p.lapY = 0;   // 換房間連擊、搭箭、蓄右鍵、增生、打完一輪的層數歸零
  if (!flowDone(room) && W.room == null) beginFlow(room);
  if (room.kind === 'shop' && !Run.shops[room.id]) Run.shops[room.id] = makeShop();
  // 走過來的不帶位置（那台電腦在等回覆時還在走）；傳送的帶新位置
  emitFx(walked ? { k: 'enter', id, s: p.slot, walk: 1 } : { k: 'enter', id, s: p.slot, ps: { [p.slot]: [Math.round(p.x), Math.round(p.y)] } });
  Run.changed();
}
// 這間開始走流程：打架用的世界清乾淨
function beginFlow(room) {
  W.room = room.id; room.step = room.step || 0;
  Object.assign(W, { eb: [], lobs: [], tele: [], orbs: [], stones: [], zones: [], pits: [], pending: [], enemies: [], boss: null, stepOn: false, stepT: 0 });
}
// 每幀（房主）：每個人的走門倒數、正在打的那間的流程
function updateRoom(dt) {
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
//   offer = { k: 'card', list: [牌] } | { k: 'relic', list: [遺物] }
function cardChoices(slot, n) {
  // 基本牌（起始牌組裡那 4 張）不拿來當獎勵、不賣：開局就有好幾張了，拿到等於沒拿；共用牌每個角色都混在裡面
  const C = CHARS[Run.chars[slot]], pool = C.pool.filter(id => id !== C.basic).concat(SHARED_CARDS);
  return shuffle(pool.slice()).slice(0, n).map(id => rollEnds(makeCard(id)));
}
// ---------- 經驗（房主）：全隊一條；升級每人排一個三選一（打架中排著，房間打完才跳出來選） ----------
//   隊友的經驗條靠快照（net.js 的 xp），升級才整包廣播
const xpNeed = lv => RN.xp.base + RN.xp.grow * lv;   // 從 lv 升到 lv+1 要多少
function gainXp(v) {
  if (!(v > 0) || !Run.order.length) return;
  Run.xp += v;
  let up = 0;
  while (Run.xp >= xpNeed(Run.lv)) { Run.xp -= xpNeed(Run.lv); Run.lv++; up++; for (const slot of Run.order) addLevelOffer(slot); }
  if (up) { emitFx({ k: 'lvup', lv: Run.lv }); Run.changed(); }
}
// 還有獎勵沒選：走不出這間（走門、地圖傳送、跳洞都不行；選了或「都不要」才能走）
const owesPick = slot => (Run.offers[slot] || []).length > 0;
function addCardOffer(slot) { Run.offers[slot].push({ k: 'card', list: cardChoices(slot, RN.offer) }); }
// 升級的三選一：偶爾把一張換成右鍵升級（{ up: 代號 }）
function addLevelOffer(slot) {
  const list = cardChoices(slot, RN.offer), left = upsLeft(slot);
  if (left.length && Math.random() < RN.upChance) list[list.length - 1] = { up: pick(left) };
  Run.offers[slot].push({ k: 'card', list });
}
const upsLeft = slot => Object.keys(RMB_UPS).filter(id => RMB_UPS[id].ch === Run.chars[slot] && !upsOf(slot).includes(id) && !Run.offers[slot].some(o => o.list.some(c => c && c.up === id)));
function addRelicOffer(slot) {
  const left = RELIC_IDS.filter(id => !hasRelic(slot, id) && !Run.offers[slot].some(o => o.k === 'relic' && o.list.includes(id)));
  if (left.length) Run.offers[slot].push({ k: 'relic', list: shuffle(left).slice(0, RN.relicOffer) });
}
// 商店：牌每人自己一份（cards[slot]）；紅水瓶、遺物全隊一個貨架（wares），誰買走了別人就沒得買
function makeShop() {
  const cards = {}, wares = [];
  for (const s of Run.order) cards[s] = cardChoices(s, RN.shopCards).map(c => ({ k: 'card', c, cost: RN.price.card }));
  for (let i = 0; i < RN.shopPotions; i++) wares.push({ k: 'potion', cost: RN.price.potion });
  for (const id of shuffle(RELIC_IDS.slice()).slice(0, RN.shopRelics)) wares.push({ k: 'relic', id, cost: RN.price.relic });
  return { cards, wares };
}
// 買不買得了：錢、紅水瓶帶滿了、遺物已經有了
const canBuy = (slot, it) => !!it && Run.gold[slot] >= it.cost && (it.k === 'potion' ? (Run.potions[slot] || 0) < RN.potion.max : it.k === 'relic' ? !hasRelic(slot, it.id) : true);
const BUY_GOT = {
  card: (slot, it) => Run.decks[slot].push(it.c),
  potion: slot => Run.potions[slot]++,
  relic: (slot, it) => Run.relics[slot].push(it.id),
};

// ---------- 操作（房主算；隊友送 rop 過來） ----------
//   都只能在平靜的房間做（戰鬥中不讀牌）
//   open：打開房間中間的東西（寶箱、遺物台）　pick {n 第幾個獎勵, c 選第幾個（-1 不拿）}
//   fuse {u: [主牌, 副牌…]}：只在融合台、每人一次（再融：兩次；商店不行）　rest {v: 'heal'|'remove', u}　buy {n}　remove {u}：商店刪牌（多人之間不能送牌）
const roomOfSlot = slot => roomOf(playerBySlot(slot));
// 房間中間的東西每人能用幾次：1 次，遺物的 uses 可以加（再融）
const objUses = (slot, obj) => 1 + relicsOf(slot).reduce((n, id) => n + ((RELICS[id].uses || {})[obj] || 0), 0);
const objLeft = (r, slot) => objUses(slot, ROOM_KINDS[r.kind].obj) - (r.used[slot] || 0);
// 這間對這個人來說沒事了（地圖上壓黑）：打完、中間的東西用完；商店隨時能回來買，不算
const roomDone = (r, slot) => { const obj = ROOM_KINDS[r.kind].obj; return !!r.seen && roomCalm(r) && !r.stairs && (!obj || (obj !== 'shop' && objLeft(r, slot) <= 0)); };
const myObj = (slot, obj) => { const r = roomOfSlot(slot); return r && ROOM_KINDS[r.kind].obj === obj && objLeft(r, slot) > 0 ? r : null; };
const deckOk = slot => deckOf(slot).length > CFG.DECK.min;
// 拿掉一張牌（刪牌、融合用掉的副牌）：身上的寶石回寶石欄（keep：融合自己搬，不回）
function takeCard(slot, u, keep) { const D = Run.decks[slot], i = D.findIndex(c => c.u === u), c = i >= 0 ? D.splice(i, 1)[0] : null; if (c && !keep) gemsBack(slot, c); return c; }
// 融合兩張：主牌原地變成融合後的牌（編號不變：牌堆裡的那張也跟著變）；兩端照接起來的頭尾寫進牌（翻面已經算進去了）
function fuseCards(slot, op) {
  const us = Array.isArray(op.u) ? op.u.slice(0, 2) : [];
  const main = findCard(slot, us[0]), subs = us.slice(1).map(u => findCard(slot, u)), col = typeof op.col === 'string' ? op.col : null;
  if (!canFuse(main, subs, col)) return false;
  const res = fuseResult(main, subs, col);
  if (res.rc) { for (const s of subs) takeCard(slot, s.u); Object.assign(main, { tr: res.tr, rc: res.rc }); return true; }   // 特別配方：兩端不變，副牌的寶石回寶石欄
  // 寶石：主牌右頭、副牌左頭的鎖進接縫那一段（永遠亮）；左頭照主牌、右頭照副牌
  const s = subs[0], [mL, mR] = gemsOf(main), [sL, sR] = gemsOf(s), seam = [mR, sL].filter(Boolean);
  takeCard(slot, s.u, true);
  const fu = res.fu.map(f => Object.assign({}, f)), at = (main.fu || []).length;
  if (seam.length) fu[at].g = seam;
  Object.assign(main, { tr: res.tr, rc: res.rc, fu }, { e: res.e, fl: 0, v: null });
  main.g = [mL, sR]; if (!mL && !sR) delete main.g;
  return true;
}
const RUN_OPS = {
  // 排順序：u＝整副牌的新順序（要剛好是自己的每一張）
  order(slot, op) {
    const D = Run.decks[slot], u = op.u;
    if (!Array.isArray(u) || u.length !== D.length || new Set(u).size !== u.length || !u.every(x => D.some(c => c.u === x))) return false;
    Run.decks[slot] = u.map(x => D.find(c => c.u === x));
    return true;
  },
  // 翻面：左右兩端對調（招式不變）；兩端一樣的翻了沒差，不收
  flip(slot, op) {
    const c = findCard(slot, op.u), e = c && cardEnds(c);
    if (!c || e[0] === e[1]) return false;
    c.fl = c.fl ? 0 : 1;
    return true;
  },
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
    if (ROOM_KINDS[r.kind].obj === 'chest') addCardOffer(slot); else addRelicOffer(slot);
    r.used[slot] = 1;
    return true;
  },
  pick(slot, op) {
    const L = Run.offers[slot], o = L && L[op.n];
    if (!o) return false;
    const c = o.list[op.c];
    if (c != null) {
      if (o.k !== 'card') { if (!hasRelic(slot, c)) Run.relics[slot].push(c); }
      else if (c.up) { if (!upsOf(slot).includes(c.up)) Run.ups[slot].push(c.up); }
      else Run.decks[slot].push(c);
    }
    L.splice(op.n, 1);
    return true;
  },
  // 寶石：拿起（from：寶石欄第幾顆 { b }，或牌的一頭 { u, s }）放到牌的一頭（to：{ u, s }，那頭要有孔）或寶石欄（to：'bag'）
  //   放到有寶石的孔＝互換，舊的回寶石欄。s：0 左頭、1 右頭（看得到的那一頭，翻面算進去）
  gem(slot, op) {
    const B = bagOf(slot).slice(), from = op.from || {}, to = op.to, fromBag = Number.isInteger(from.b);
    const src = fromBag ? null : findCard(slot, from.u), id = fromBag ? B[from.b] : src && [0, 1].includes(from.s) ? gemsOf(src)[from.s] : null;
    if (!id) return false;
    if (to === 'bag') { if (fromBag) return false; setGem(src, from.s, null); B.push(id); Run.gems[slot] = B; return true; }
    const t = to && findCard(slot, to.u);
    if (!t || ![0, 1].includes(to.s) || !hasSocket(t, to.s) || (src === t && from.s === to.s)) return false;
    const old = gemsOf(t)[to.s];
    if (fromBag) B.splice(from.b, 1); else setGem(src, from.s, null);
    setGem(t, to.s, id);
    if (old) B.push(old);
    Run.gems[slot] = B;
    return true;
  },
  // 敲碎：寶石欄第 b 顆敲掉，把一張牌的一頭（u、s）染成 col（R／B／Y；空白頭染了就多一個孔）
  smash(slot, op) {
    const B = bagOf(slot).slice(), c = findCard(slot, op.u);
    if (!Number.isInteger(op.b) || !B[op.b] || !c || ![0, 1].includes(op.s) || !LINKS[op.col] || cardEnds(c)[op.s] === op.col) return false;
    B.splice(op.b, 1); Run.gems[slot] = B;
    const e = cardEnds(c).slice(); e[op.s] = op.col;
    c.e = c.fl ? [e[1], e[0]] : e;   // 牌上存沒翻面時的兩頭
    return true;
  },
  // 融合台：op.u [主牌, 副牌]、op.col 接法（R／B／Y；特別配方不用）
  fuse(slot, op) {
    const table = myObj(slot, 'fusion');
    if (!table || !fuseCards(slot, op)) return false;
    table.used[slot] = (table.used[slot] || 0) + 1;
    return true;
  },
  // 休息三選一：回血、刪一張牌、融合一次（op.u、op.col 跟融合台一樣）
  rest(slot, op) {
    const r = myObj(slot, 'rest'), p = playerBySlot(slot);
    if (!r) return false;
    if (op.v === 'heal' && p) p.hp = Math.min(p.maxhp, p.hp + p.maxhp * RN.restHeal);
    else if (op.v === 'fuse') { if (!fuseCards(slot, op)) return false; }
    else if (op.v !== 'remove' || !deckOk(slot) || !takeCard(slot, op.u)) return false;
    r.used[slot] = 1;
    return true;
  },
  buy(slot, op) {
    // op.n：自己的牌第幾張；op.w：共用貨架第幾樣
    const r = roomOfSlot(slot), S = r && r.kind === 'shop' && Run.shops[r.id], L = S && (op.w != null ? S.wares : S.cards[slot]), i = op.w != null ? op.w : op.n, it = L && L[i];
    if (!canBuy(slot, it)) return false;
    Run.gold[slot] -= it.cost; L[i] = null;
    BUY_GOT[it.k](slot, it);
    return true;
  },
  remove(slot, op) {
    const r = roomOfSlot(slot);
    if (!r || r.kind !== 'shop' || Run.gold[slot] < RN.price.remove || !deckOk(slot) || !takeCard(slot, op.u)) return false;
    Run.gold[slot] -= RN.price.remove;
    return true;
  },
};
function runOp(slot, op) {
  if (W.mode !== 'fight' || !op || !RUN_OPS[op.k] || !roomCalm(roomOfSlot(slot)) || !Run.decks[slot]) return false;
  const ok = RUN_OPS[op.k](slot, op);
  if (ok) Run.changed();
  return ok;
}

// ---------- 電腦玩家（測試用）：在平靜的房間把能做的都做掉 ----------
//   拿牌：挑自己還沒有的特性；遺物隨便挑；融合：挑接上去最痛的（配方優先）；休息：血少就回血，不然刪一張「斬」類的基本牌；商店：錢夠就買
function cardValue(slot, c) { if (c.up) return 9; const have = new Set(deckOf(slot).flatMap(x => x.tr)); return c.tr.filter(t => !have.has(t)).length * 2 + c.tr.length + Math.random() * 0.5; }
//   融合的接法：有蓄力牌選黃（整組一起蓄）、近戰快刀選紅、其他選藍；選不了就換下一個
function fuseColFor(a, b) {
  const da = cardDef(a), db = cardDef(b), fast = !SHAPES[db.shape].thrown && !db.shot && db.hitAt <= 0.12;
  const want = da.mode === 'hold' || db.mode === 'hold' ? 'Y' : fast ? 'R' : 'B';
  return [want, 'B', 'Y', 'R'].find(k => canFuse(a, [b], k)) || null;
}
function bestFuse(slot) {
  const D = deckOf(slot);
  let best = null;
  for (const a of D) for (const b of D) {
    if (a === b) continue;
    const rc = fuseRecipe(a, [b]), col = rc ? null : fuseColFor(a, b);
    if (rc ? !canFuse(a, [b]) : !col) continue;
    const v = (rc ? 99 : 0) + cardDef(b).dmg + cardDef(a).dmg * 0.5;
    if (!best || v > best.v) best = { v, u: [a.u, b.u], col, rc };
  }
  return best;
}
// 寶石：先嵌會亮的空孔、再嵌其他空孔；沒有空孔了就敲碎一顆，把沒接上的接縫染成對上的顏色（一次最多一顆）
function gemAuto(slot) {
  let smashed = 0;
  for (let k = 0; k < 60 && bagOf(slot).length; k++) {
    const D = deckOf(slot), spots = [];
    D.forEach((c, i) => [0, 1].forEach(s => {
      if (!hasSocket(c, s) || gemsOf(c)[s]) return;
      const nb = D[i + (s ? 1 : -1)], lit = nb && (s ? endMatch(cardEnds(c)[1], cardEnds(nb)[0]) : endMatch(cardEnds(nb)[1], cardEnds(c)[0]));
      spots.push({ u: c.u, s, lit: !!lit });
    }));
    const t = spots.find(x => x.lit) || spots[0];
    if (t) { if (!RUN_OPS.gem(slot, { from: { b: 0 }, to: { u: t.u, s: t.s } })) break; continue; }
    if (smashed || bagOf(slot).length < 2) break;
    const i = D.findIndex((a, j) => D[j + 1] && 'RBY'.includes(cardEnds(a)[1][0]) && !endMatch(cardEnds(a)[1], cardEnds(D[j + 1])[0]));
    if (i < 0 || !RUN_OPS.smash(slot, { b: 0, u: D[i + 1].u, s: 0, col: cardEnds(D[i])[1][0] })) break;
    smashed = 1;
  }
}
function runAuto(slot) {
  const p = playerBySlot(slot), r = roomOf(p);
  if (!r || !roomCalm(r) || !p) return;
  RUN_OPS.open(slot);
  while (Run.offers[slot].length) {
    const o = Run.offers[slot][0], v = o.list.map(c => (o.k === 'card' ? cardValue(slot, c) : Math.random()));
    RUN_OPS.pick(slot, { n: 0, c: v.indexOf(Math.max(...v)) });
  }
  while (myObj(slot, 'fusion')) { const b = bestFuse(slot); if (!b || !RUN_OPS.fuse(slot, { u: b.u, col: b.col })) break; }
  if (myObj(slot, 'rest')) {   // 休息：血少回血；不然一半刪基本牌、一半融合（沒得刪就融、都不行就回血）
    const plain = deckOf(slot).find(c => !c.tr.length && !(c.fu || []).length), fz = bestFuse(slot), del = plain && deckOk(slot);
    if (p.hp < p.maxhp * 0.6 || (!del && !fz)) RUN_OPS.rest(slot, { v: 'heal' });
    else if (fz && (!del || Math.random() < 0.5)) RUN_OPS.rest(slot, { v: 'fuse', u: fz.u, col: fz.col });
    else RUN_OPS.rest(slot, { v: 'remove', u: plain.u });
  }
  gemAuto(slot);
  if (r.kind === 'shop') {
    const S = Run.shops[r.id];
    S.wares.forEach((it, w) => { if (canBuy(slot, it) && (it.k === 'relic' || p.hp < p.maxhp * 0.7)) RUN_OPS.buy(slot, { w }); });
    S.cards[slot].forEach((it, n) => { if (canBuy(slot, it) && Run.gold[slot] >= it.cost + 10) RUN_OPS.buy(slot, { n }); });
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
