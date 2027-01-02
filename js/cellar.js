// DECKSTRIKE · cellar.js：地窖的任務（規則：docs/設計方向.md；數字：CFG.CELLAR）。不碰存檔、畫面、網路
//   20 格：做到一件事掀開一格，之後抽得到那個遺物、強化、房間。全隊做的都算，每個人的進度各自存在自己電腦（save.js）
//   一局裡：Run.tally[id]＝這局全隊做到幾次（房主數，跟著 Run 同步；事件 tally 讓隊友馬上知道）
//     每個人帶進來 meta.open 掀開而且沒蓋回去的、meta.task[id] 還沒掀開的做到幾次了 → 「帶進來的＋這局的」夠了就算掀開（opened），每台電腦算出來都一樣，不用另外通知
'use strict';

const CL = CFG.CELLAR;
// kind 給什麼：relic 遺物、boost 強化、room 房間；need 要幾次；text 格子上寫的條件
const TASKS = {
  cloth: { kind: 'relic', need: 1, text: '放出一次 5 張同色的收尾' },
  loop: { kind: 'relic', need: 1, text: '一輪全部同一色（4 張以上）打完' },
  thick: { kind: 'relic', need: 10, text: '放出 10 次 4 種招以上的收尾' },
  bones: { kind: 'relic', need: 10, text: '同一招連放到變大招，10 次' },
  seal: { kind: 'relic', need: 1, text: '一個收尾打倒 5 隻怪' },
  both: { kind: 'relic', need: 30, text: '用右鍵打倒 30 隻怪' },
  quick: { kind: 'relic', need: 20, text: '衝刺躲開 20 下攻擊' },
  joint: { kind: 'relic', need: 1, text: '打完一局多人（輸贏都算）' },
  light: { kind: 'relic', need: 1, text: '第一次通關' },
  egg: { kind: 'relic', need: 1, text: '第一次打倒第 1 層的王' },
  fang: { kind: 'relic', need: 1, text: '第一次打倒第 2 層的王' },
  crown: { kind: 'relic', need: 1, text: '第一次打倒第 3 層的王' },
  eye: { kind: 'relic', need: 3, text: '打開 3 間密室' },
  bell: { kind: 'relic', need: 3, text: '輸給同一隻王 3 次' },
  exec: { kind: 'boost', need: 10, text: '打倒 10 隻精英' },
  drain: { kind: 'boost', need: 1, text: '剩兩成血以下打贏一間' },
  trip: { kind: 'boost', need: 1, text: '放出一次三色大招' },
  flow: { kind: 'boost', need: 3, text: '用 3 個角色各打倒第 1 層的王' },
  table: { kind: 'room', need: 1, text: '一局打倒 3 隻精英' },
  altar: { kind: 'room', need: 1, text: '第一次走到第 3 層' },
};
const TASK_IDS = Object.keys(TASKS), taskIds = kind => TASK_IDS.filter(id => TASKS[id].kind === kind);
const BOSS_TASK = ['egg', 'fang', 'crown'];   // 第幾層的王給哪個
const taskName = id => (TASKS[id].kind === 'relic' ? RELICS : TASKS[id].kind === 'boost' ? BOOSTS : ROOM_KINDS)[id].name;

// 這個人現在有沒有掀開：帶進來就掀開的，或這局做到了（蓋回去的不在 task 裡，不會再掀開）
const taskDone = (m, id, tally) => m.open.includes(id) || (m.task[id] != null && m.task[id] + (tally[id] || 0) >= TASKS[id].need);
const opened = (slot, id) => taskDone(metaOf(slot), id, Run.tally || {});
const openedAny = id => Run.order.some(s => opened(s, id));   // 房間、商店的共用貨架：隊裡有人掀開就算
// 房主：做到一次。沒有人還要的不數（不用一直送）
function taskAdd(id, n = 1) {
  if (Run.train || Run.hut || !Run.order.some(s => metaOf(s).task[id] != null && !opened(s, id))) return;
  Run.tally[id] = (Run.tally[id] || 0) + n; emitFx({ k: 'tally', id, n: Run.tally[id] });
}

// ---------- 什麼時候算做到（房主） ----------
// 出一招：收尾幾張、幾種、一輪同色、三色大招；連放變大招
function taskPlay(p, key, def) {
  if (def.aa === 2 && !def.fin && key[0] === 'c') taskAdd('bones');
  if (!def.fin || def.alt) return;
  const x = FIN_PART.exec(key), m = /^f(\d+)@/.exec(key), s = m && finSpot(p.slot, +m[1]); if (!s || (x && x[2])) return;   // x：厚葬的第二次不算
  const part = x && x[1] ? +x[1] : 0;   // 急收：只打了一段，照打了幾種算
  if ((part || s.len) >= 5) taskAdd('cloth');
  if ((part || s.n) >= 4) taskAdd('thick');
  if (def.three) taskAdd('trip');
  const L = deckOf(p.slot).filter(c => CARD_COL[c.id]); if (!part && L.length >= 4 && L.every(c => CARD_COL[c.id] === s.run.c)) taskAdd('loop');
}
// 打死一隻：slot 誰、src 用什麼打死的（'r' 右鍵、'f<第幾次>' 收尾）
function taskKill(e, slot, src) {
  if (isElite(e)) { taskAdd('exec'); if (++Run.elites === 3) taskAdd('table'); }
  const p = slot && playerBySlot(slot); if (!p || !src) return;
  if (src === 'r') taskAdd('both');
  else { const F = p.finKill && p.finKill.id === src ? p.finKill : (p.finKill = { id: src, n: 0 }); if (++F.n === 5) taskAdd('seal'); }
}
// 衝刺躲開：同一次衝刺只算一下（一直泡在紅圈裡不會每一步都算）
function taskDodge(p) { if (W.t - (p.dashAt ?? -9) < 0.15 && !(W.t - (p.dodgeT ?? -9) < CL.dodge)) { p.dodgeT = W.t; taskAdd('quick'); } }
// 打贏一間（倒地的站起來之前看）：有人剩兩成血以下
function taskWin(room) { if (W.players.some(p => !p.gone && !p.down && p.room === room.id && p.hp <= p.maxhp * CL.low)) taskAdd('drain'); }
// 王倒了（每一層）
function taskBoss() { taskAdd(BOSS_TASK[Run.floor]); if (Run.floor === 0) taskAdd('flow'); }
// 一局結束：打完多人、通關、輸給哪隻王
function taskEnd(win, quit) {
  if (Run.order.length > 1) taskAdd('joint');
  if (win) taskAdd('light'); else if (!quit && W.boss && W.boss.hp > 0) { Run.lost = W.boss.kind; taskAdd('bell'); }
}

// ---------- 掀開的遺物做什麼（房主） ----------
const pickN = (slot, n) => n + (hasRelic(slot, 'eye') ? 1 : 0);   // 獨眼骷髏：三選一多一個
// 打死的算誰的：蟲卵只數自己打死的
function relicKill(e, slot) { const p = slot && playerBySlot(slot); if (p && !p.down && hasRelic(slot, 'cup')) healBy(p, CFG.RELIC.cup, slot, e);   // 嗜血杯（遺物）
  if (p && hasRelic(slot, 'egg')) { p.eggN = Math.min(CL.egg.n, (p.eggN || 0) + 1); p.eggAt = { x: e.x, y: e.y }; } }
// 蟲卵：打死 n 隻孵一隻（場上滿了就等有空位）；W.grubs：{ id, s 誰的, x, y, a 朝哪, t 活了幾秒（前 born 秒是蛋）, bt 離上次咬幾秒, life 總共活幾秒 }
function updateGrubs(dt) {
  const K = CL.egg;
  for (const p of W.players) if (p.eggN >= K.n && !p.gone && p.room === W.room && W.grubs.filter(g => g.s === p.slot).length < K.max) {
    p.eggN = 0; W.grubs.push({ id: nid(), s: p.slot, x: p.eggAt.x, y: p.eggAt.y, a: 0, t: 0, bt: 9, life: K.born + K.life });
  }
  if (!W.grubs.length) return;
  const foes = allEnemies().filter(e => !isProp(e));
  for (const g of W.grubs) {
    g.t += dt; g.bt += dt; const p = playerBySlot(g.s); if (g.t < K.born || !p || W.room == null) continue;
    const e = foes.filter(e => !e.dead && e.hp > 0).reduce((m, e) => (!m || dist(e, g) < dist(m, g) ? e : m), null); if (!e) continue;
    const r = Math.max(K.near, e.r + 12), to = { x: e.x + (g.x < e.x ? -1 : 1) * r * 0.94, y: e.y + r * 0.34 }, d = dist(g, to), go = Math.min(d, K.sp * dt);   // 站在怪旁邊、比牠低一點，才不會被牠擋住
    if (d > 0.01) { g.x += (to.x - g.x) / d * go; g.y += (to.y - g.y) / d * go; } Object.assign(g, clampTo(fightRoom(), g.x, g.y, 6)); g.a = angTo(g, e);
    if (dist(g, e) < r + 14 && g.bt >= K.every) { g.bt = 0; altHit(p, 'egg', e, baseHit(p) * K.mul * K.every); }
  }
  W.grubs = W.grubs.filter(g => g.t < g.life);
}
// 巨蟲牙：衝刺停下的地方往前冒三根刺，一根一根冒，同一隻只刺一次；碰到牆就少幾根
function fangGo(p, m) {
  const K = CL.fang, at = posOf(p, m), a = +m.a || 0; if (!hasRelic(p.slot, 'fang') || !closeTo(p, at, 200) || W.t - (p.fangT ?? -9) < 0.3) return;
  const n = Math.min(K.n, Math.floor(rayLen(roomOf(p), at.x, at.y, a, K.n * K.step) / K.step)), got = new Set(), v = baseHit(p); p.fangT = W.t; if (n < 1) return;
  altEv('fang', p, at, { a: +a.toFixed(3), n });
  for (let i = 0; i < n; i++) job(K.gap * i, () => { const c = { x: at.x + Math.cos(a) * K.step * (i + 1), y: at.y + Math.sin(a) * K.step * (i + 1) }; lampArea(p, c, K.r); for (const e of foesOf(p)) if (!got.has(e) && dist(e, c) < K.r + e.r) { got.add(e); altHit(p, 'fang', e, v); } });
}
// 王冠：精英和王每少四分之一的血，全隊回血（每一步看）
function crownStep() {
  const who = W.players.filter(p => !p.gone && hasRelic(p.slot, 'crown')); if (!who.length) return;
  for (const e of W.enemies.filter(isElite).concat(W.boss || [])) {
    const q = clamp(Math.floor(4 * (1 - e.hp / e.maxhp) + 1e-6), 0, 4), n = q - (e.crownN || 0); if (n < 1) continue; e.crownN = q;
    for (const p of who) for (const o of alivePlayers()) healBy(o, o.maxhp * CL.crown * n, p.slot);
  }
}
// 招魂鈴：每層第一次被打倒，留 1 血、無敵一下
function bellSave(p) {
  if (!hasRelic(p.slot, 'bell') || p.bellF === Run.floor) return false;
  p.bellF = Run.floor; p.hp = 1; p.inv = Math.max(p.inv, CL.bell); emitFx({ k: 'soulbell', s: p.slot, x: Math.round(p.x), y: Math.round(p.y), t: CL.bell }); return true;
}

// ---------- 掀開的強化做什麼（房主；順手在自己電腦，sim.js） ----------
const execMul = (e, B) => (B && B.exec && !e.dummy && e.hp < e.maxhp * CL.exec ? 1 + B.exec : 1);   // 補刀：剩四成以下的怪更痛
// 打中之後：汲取（打死回血，每間有上限）、絆腳（變慢）
function boostAfter(e, B, slot, was) {
  if (!B || e.dummy) return; const p = playerBySlot(slot); if (!p) return;
  if (B.drain && was > 0 && e.hp <= 0 && !isProp(e)) { const v = Math.min(B.drain, CL.drainMax - (p.drained || 0)); if (v > 0) p.drained = (p.drained || 0) + healBy(p, v, slot); }
  if (B.trip && e.hp > 0 && !isProp(e)) { e.trip = B.trip * (isBoss(e) || isElite(e) ? CL.trip.big : 1); e.tripT = CL.trip.t; }
}
const hitBst = B => (B && (B.exec || B.drain || B.trip) ? { exec: B.exec, drain: B.drain, trip: B.trip } : null);   // 裂地炸的那一下也算

// ---------- 賭桌、祭壇（房主） ----------
// 過一下才塞的獎勵：Run.late = [{ s 誰, at 什麼時候, k: 'relic' | 'altar', … }]，跟著 Run 同步；等的時候走不出這間（owesPick）
function lateStep(slot) {   // slot：不等了，馬上塞（電腦玩家）
  const due = Run.late.filter(q => q.s === slot || W.t >= q.at); if (!due.length) return; Run.late = Run.late.filter(q => !due.includes(q));
  for (const q of due) { if (q.k === 'altar') Run.offers[q.s].push({ k: 'card', altar: 1, list: q.list, bo: q.bo }); else { const n = Run.offers[q.s].length; addRelicOffer(q.s, RN.bossRelicOffer); if (Run.offers[q.s].length === n) addBoostOffer(q.s); } }   // 遺物都有了給強化
  Run.changed();
}
// 押 { bet: 'gold' | 'blood' }：金幣或血先扣掉，房主決定寶石在哪、怎麼換；指 { pick: 第幾個位置 }：中不中房主算。每人自己一桌、一次
function tableOp(slot, op) {
  const r = myObj(slot, 'table'), p = playerBySlot(slot), K = CL.bet; if (!r || !p) return false; const b = tblBet(r, slot);
  if (!b) {
    if (op.bet === 'gold') { if ((Run.gold[slot] || 0) < K.gold) return false; Run.gold[slot] -= K.gold; }
    else if (op.bet === 'blood') { if (p.hp <= Math.ceil(p.maxhp * K.blood)) return false; p.hp -= p.maxhp * K.blood; }   // 不會押到倒地
    else return false;
    const all = [[0, 1], [1, 2], [0, 2]], seq = []; while (seq.length < CL.mix) seq.push(pick(all.filter(s => s !== seq[seq.length - 1])));   // 不會連著換同兩個（等於沒換）
    (r.bets = r.bets || {})[slot] = { bet: op.bet, at: W.t, gem: Math.floor(Math.random() * 3), seq, pick: null, end: 0 }; return true;
  }
  if (!tblCanPick(b) || ![0, 1, 2].includes(op.pick)) return false;
  b.pick = op.pick; b.end = W.t; r.used[slot] = 1; if (op.pick === tblEnd(b)) Run.late.push({ s: slot, at: W.t + CL.late, k: 'relic' });
  return true;
}
// 祭壇 { u }：燒掉一張有顏色的招式（左鍵至少留 1 招），過一下從另外兩色的招裡選一張，每張都插好一張 1 級強化
const altarCan = (slot, c) => { const L = Run.rows[slot].left; return !!c && !isBoost(c) && !!CARD_COL[c.id] && !(L.includes(c) && L.filter(x => !isBoost(x)).length < 2); };
function altarOp(slot, op) {
  const r = myObj(slot, 'altar'), rw = Run.rows[slot], a = r && seatOf(rw, op.u); if (!a || !altarCan(slot, a.c)) return false;
  if (a.z === 'left') { const G = finGroups(rw.left), g = G.find(g => g.m === a.c); rw.left = finFlat(G.filter(x => x !== g)); rw.bag.push(...g.b); syncDeck(slot); } else rw.bag.splice(a.i, 1);   // 插在上面的強化回備用區
  r.used[slot] = 1; const n = pickN(slot, RN.offer), cols = shuffle(Object.keys(FIN_COLS).filter(c => c !== CARD_COL[a.c.id])), pool = c => shuffle(CHARS[Run.chars[slot]].pool.filter(id => CARD_COL[id] === c && !(soloRun() && teamCard(id)))), P = cols.map(pool), ids = [];
  for (let i = 0; ids.length < n && P.some(L => L.length); i++) { const id = P[i % P.length].shift(); if (id) ids.push(id); }   // 兩個顏色輪流
  Run.late.push({ s: slot, at: W.t + CL.late, k: 'altar', list: shuffle(ids).map(id => makeCard(id)), bo: ids.map(() => makeBoost(pick(boostPool(slot)), 1)) });
  emitFx({ k: 'burn', s: slot, id: a.c.id }); return true;
}
// 選了：排到左鍵排最後面，強化插在上面；排不下（輕裝）進備用區，強化格滿了強化進備用區
function altarGot(slot, c, b) {
  const rw = Run.rows[slot], full = rw.max && rw.left.filter(x => !isBoost(x)).length >= rw.max; if (full) { rw.bag.push(c, b); return; }
  rw.left.push(c); if (cellsUsed(rw, upsOf(slot).length) < rw.cap) rw.left.push(b); else rw.bag.push(b); syncDeck(slot);
}
// 電腦玩家：賭桌押得起就押（血多才押血），當一半猜中；祭壇燒 burn 挑的那張（沒給就隨便一張能燒的）
function cellarAuto(slot, burn) {
  const p = playerBySlot(slot), T = myObj(slot, 'table');
  if (T && tableOp(slot, { bet: Run.gold[slot] >= CL.bet.gold ? 'gold' : p.hp > p.maxhp * 0.7 ? 'blood' : '' })) { const b = tblBet(T, slot), at = tblEnd(b); b.at -= TBL.all; tableOp(slot, { pick: Math.random() < 0.5 ? at : (at + 1) % 3 }); }
  if (myObj(slot, 'altar')) { const c = burn ? burn(slot) : pick([...Run.rows[slot].left, ...Run.rows[slot].bag].filter(c => altarCan(slot, c))); if (c) altarOp(slot, { u: c.u }); }
  lateStep(slot);
}
