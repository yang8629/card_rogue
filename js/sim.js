// DECKSTRIKE · sim.js：戰鬥的模擬
//   房主（或單人）跑完整的世界：敵人、王、子彈、狀態、傷害
//   每個玩家自己的移動、翻牌出招、打中誰在自己的電腦算（stepPlayer），打中誰用 W.report 交給房主套用（applyAct）
//   這個檔案不碰畫面、不碰網路：畫面要做事就 emitFx；main.js 接上 W.onFx、W.onLocalFx、W.report、W.viewPos
'use strict';

const W = {
  mode: 'idle',      // 'fight'（在房間裡，打仗或整理）| 'end'
  t: 0, players: [], enemies: [], boss: null, eb: [], lobs: [], jobs: [], tele: [], orbs: [], stones: [], zones: [], pits: [], marks: [], acids: [], souls: [], moons: [], webs: [], echo: null, packAt: {},
  waveT: 0, started: false, pending: [], hpMul: 1, mobMul: 1, nextId: 1, stats: {}, result: null,
  dummies: [],       // 練習木樁（起點房間；不在 enemies：不鎖門、不給經驗、電腦玩家不理）
  room: null,        // 正在打架（走流程）的房間；同時只有一間。怪、子彈、預兆都屬於這間
  stepOn: false, stepT: 0,   // 流程現在這一步開始了沒、開始多久
  onFx: null, onLocalFx: null,
  report: null,      // (p, msg)：自己的招打中誰 → 交給房主（單人、房主直接 applyAct）
  viewPos: e => e,   // 出招判定用的敵人位置（隊友那邊用畫面上的位置：看到什麼就打到什麼）
};
const emitFx = ev => { if (W.onFx) W.onFx(ev); };
const emitLocal = ev => { if (W.onLocalFx) W.onLocalFx(ev); };
const nid = () => W.nextId++;
const byCount = (L, n) => L[clamp(n, 1, L.length) - 1];   // 照人數查的表（1 人在第一格）
const A = CFG.ARENA, S = CFG.STATUS;

// 一個人剛進來的樣子：i 第幾個、n 幾個人（排開站）
function newPlayer(r, i, n) {
  const ch = CHARS[r.char] ? r.char : 'blade', C = CHARS[ch];
  return {
    slot: r.slot, name: r.name, char: ch, color: CFG.COLORS[(r.slot - 1) % CFG.COLORS.length],
    x: A.w / 2 + (i - (n - 1) / 2) * 70, y: A.h / 2 + 120, r: CFG.PLAYER.r, aim: -Math.PI / 2, aimX: A.w / 2, aimY: 0,
    vx: 0, vy: 0, kx: 0, ky: 0, dashT: 0, dashCd: 0, dInv: 0, inv: 1, hp: charHp(ch), maxhp: charHp(ch), down: false, rev: 0, gone: false,
    str: 0, strT: 0, strBy: 0, strL: [], armor: 0, cd: 0, act: null,
    // 牌（自己電腦）：牌堆、被打中換來的下一張（反擊架式）、打中後再出手的那幾段、問門的冷卻
    pile: [], owe: 0, guardNext: 0, later: [], nock: 0, load: 0, askT: 0, lcd: 0, lcdMax: 0, lcdWhy: '',   // lcdWhy 為什麼停（畫面寫）：lap 一輪打完、cd 牌自己的冷卻、gap 換色；lcd：左鍵還要等幾秒
    cstat: { combos: 0, cards: 0, laps: 0 },   // 一招的統計（自己電腦，只給 smoke.js 看）
    ult: 0, ultX: 0, ultWait: 0, ultT: 0, halt: 0, wall: null,   // 大招（ult.js）：集了幾格、最痛的收尾、剛按下等房主、訓練場幾秒後再滿、打中停幾秒、守墓騎士插著盾
    prime: 0,   // 蓄爆存了幾層（房主算，快照送）
    chain: 0,   // 連擊存了幾層（自己電腦算，跟牌堆一樣；用掉時跟著打中的回報一起送給房主）
    room: 0, go: null, enterT: 0,   // 在哪間、正在往哪走（{ to, d, t }）、什麼時候進來的
  };
}
const newStats = () => ({ dmg: 0, assist: 0, poison: 0, taken: 0, downs: 0, heal: 0, status: { vuln: 0, weak: 0, poison: 0, chill: 0, shock: 0, stun: 0, str: 0 }, played: {}, crit: { room: { all: 0, crit: 0, src: {} }, boss: { all: 0, crit: 0, src: {} } } });
function worldStart(roster, train) {   // train：訓練場（train.js）或小屋（hut.js，{ hut: 1 }），不蓋一層地圖
  const n = roster.length;
  Object.assign(W, { mode: 'fight', t: 0, enemies: [], boss: null, eb: [], lobs: [], grubs: [], jobs: [], tele: [], orbs: [], stones: [], zones: [], pits: [], marks: [], acids: [], souls: [], moons: [], webs: [], echo: null, nextId: 1, result: null, hpMul: byCount(CFG.HP_N, n), mobMul: byCount(CFG.HP_MOB, n), pending: [], room: null, stepOn: false, stepT: 0 });
  W.players = roster.map((r, i) => newPlayer(r, i, n));
  W.stats = {};
  for (const p of W.players) W.stats[p.slot] = newStats();
  Run.init(roster);
  if (train && train.hut) hutRoom(roster, train.look); else if (train) trainRoom(train); else { for (const s of Run.order) metaStart(s); startFloor(0); }
  for (const p of W.players) { p.maxhp = 0; p.hp = 0; syncMaxHp(p); }   // 變強、開局帶的遺物加的血
}

const alivePlayers = () => W.players.filter(p => !p.down && !p.gone);
// 在打架那間、還站著的人（怪只打得到、只追這些人；在別間的隊友不受影響）
const fighters = () => alivePlayers().filter(p => p.room === W.room);
// p 打得到的敵人：人在打架那間才有；加上 p 那間的練習木樁
const foesOf = p => { if (!p) return []; const f = W.room != null && p.room === W.room ? handParts(allEnemies()) : [], d = dummiesIn(p.room); return d.length ? f.concat(d) : f; };
const dummiesIn = rm => W.dummies.filter(d => d.room === rm);
// 跟 e 同一間的（帶電分傷、毒擴散、碎冰波及）：木樁只波及木樁
const roomFoes = e => (e.dummy ? dummiesIn(e.room) : allEnemies());
const playerBySlot = s => W.players.find(p => p.slot === s);
const allEnemies = () => (W.boss && W.boss.hp > 0 && !deep(W.boss) ? [W.boss] : []).concat(W.enemies.filter(e => !e.dead && !(e.spawnT > 0)));
const enemyById = id => (W.boss && W.boss.id === id ? W.boss : W.enemies.find(e => e.id === id) || W.dummies.find(e => e.id === id) || handById(id));   // handById：拼骨巨像卡住的手（golem.js）

// ---------- 傷害與狀態 ----------
// 骷髏盾兵：從正面來的攻擊擋掉（被打暈時盾放下）
function shieldBlocks(e, from) {
  if (e.type !== 'shield' || e.stun > 0 || !from) return false;
  return Math.abs(angDiff(e.a, angTo(e, from))) < ENEMIES.shield.arc / 2;
}

// 打敵人：(基礎傷害 ＋ 力量) × 易傷；mods＝招式資料（帶狀態：vuln/weak 秒數、poison 層數、stun、kb、heavy）
function hitEnemy(e, base, slot, mods = {}) {
  if (!e || e.dead || e.hp <= 0) return 0;
  if (e.of) return partHit(e, base, slot, mods);   // 打到手（golem.js）
  const P = playerBySlot(slot), st = e.dummy ? null : W.stats[slot], boss = e === W.boss;   // 木樁不算進任何統計，只算它自己的每秒傷害
  if (!mods.ignoreShield && shieldBlocks(e, mods.from) && !(mods.breakShield && braced(e))) {   // 有甲的盾兵：破盾撬不開，直接打在甲上
    emitFx({ k: 'block', e: e.id, s: slot || undefined, x: Math.round(e.x + Math.cos(e.a) * e.r), y: Math.round(e.y + Math.sin(e.a) * e.r) });
    if (mods.breakShield) { setStun(e, foeStun(mods.stun || 1)); e.st = 'move'; e.t = 0; emitFx({ k: 'guardbreak', e: e.id, x: Math.round(e.x), y: Math.round(e.y) }); }
    return 0;
  }
  const str = P && P.str > 0 && !mods.noStr ? P.str : 0;
  const vul = e.vuln > 0 ? S.vuln.mul : 1, open = e.open > 0 ? ENEMIES[e.type].openMul : 1;   // open：巨角甲蟲撞牆殼打開
  const gap = base > 0 && !mods.shared && !mods.duo && !mods.unite && !mods.ult && (!mods.alt || mods.fin) ? gapOf(e) : null, crit = gap ? CFG.CRIT.mul : 1;   // 波及（帶電分出去、碎冰）不算「被打到那一下」
  const T = ENEMIES[e.type], ball = curled(e), fresh = !!slot && !mods.shared && (!mods.grp || mods.grp !== e.lastGrp);   // fresh：黃的一組、波及不重複算（刺甲蟲反彈）
  const up = mods.fin || mods.shared ? 1 : dmgUp(slot);   // 變強（meta.js）：收尾、帶電分出去的照已經打出來的算，不再乘一次
  const dmg = mods.duo || mods.unite || mods.ult ? base : up * (base + str * S.str.per) * vul * open * crit * (ball ? T.curlMul : 1) * execMul(e, mods.bst), was = e.hp;   // 雙色多的那一記：前一個收尾已經乘過易傷、爆擊了，不再乘一次（爆殼、大招也是）
  let lost = dmg;
  if (dmg > 0) {
    if (slot) { e.lastBy = slot; e.lastSrc = mods.src || ''; }   // 打死的算誰的、用什麼打的（cellar.js）
    const arm0 = e.armor || 0; lost = wearDown(e, dmg, mods.stun || mods.kb || mods.wallStun || mods.breakShield);
    const shown = lost + arm0 - (e.armor || 0);
    if (!mods.soul) e.flash = 0.1;   // 火飛到了才反應（soul_fx.js）
    e.taken = (e.taken || 0) + dmg;
    if (T && T.curlIn) (e.hurtL = e.hurtL || []).push([W.t, shown]);   // 刺甲蟲：一小段時間被打掉太多就縮（毒自己扣的不算）
    if (fresh) {
      e.lastGrp = mods.grp;
      if (ball) {   // 多段的招會一口氣彈好幾下，所以一次縮起來有上限；每個人各算各的
        const pk = e.pricks = e.pricks || {};
        if (!(pk[slot] >= T.thornMax) && hurtPlayer(P, T.thorn, e, undefined, 1)) pk[slot] = (pk[slot] || 0) + 1;
      }
    }
    if (st) { st.dmg += dmg; if (mods.alt) altStat(st, mods.alt, dmg); critStat(st, dmg, gap); if (mods.ult || (mods.pop && P && P.ultPop > W.t)) (st.ult = st.ult || { n: 0, dmg: 0 }).dmg += dmg; }   // ult：大招打了多少（祕術師接著的引爆也算）
    // 隊友加成：別人上的易傷、別人給的力量，多打出來的那部分記在他名下（slot 0＝不是玩家打的，例如爆屍炸到別的蟲，不算幫誰）
    if (e.dummy) dummyHit(e, slot, dmg, mods.from, mods.fin && 'fin');
    else if (vul > 1 && slot && e.vulnBy && e.vulnBy !== slot && W.stats[e.vulnBy]) W.stats[e.vulnBy].assist += dmg - dmg / vul;
    if (str && !e.dummy && P.strBy && P.strBy !== slot && W.stats[P.strBy]) W.stats[P.strBy].assist += str * S.str.per * vul;
    if (mods.soul) emitFx({ k: 'soul', x: mods.soul.x, y: mods.soul.y, id: e.id, v: Math.round(shown) });
    else if (!mods.unite) emitFx({ k: 'num', id: e.id, x: Math.round((e.at || e).x + rand(-10, 10)), y: Math.round((e.at || e).y - e.r), v: Math.round(shown), c: vul > 1 ? '#ffb14a' : '#ffffff', big: mods.heavy || mods.big ? 1 : 0, g: mods.grp ? 1 : 0, cr: gap ? 1 : 0, fin: mods.fin || mods.duo, pop: mods.pop, fl: mods.fin === 'R' || mods.finLast ? 1 : undefined, w: slot || undefined });   // g：黃的一組（畫面合成一個數字、加底線）；fin 哪色的收尾、fl 砸或衝的最後一隻（數字再大一級）
  }
  if (mods.release && !mods.shared && RELEASE[mods.release].has(e)) RELEASE[mods.release].go(e, dmg, slot);
  if (mods.vuln) { e.vuln = Math.max(e.vuln, mods.vuln); e.vulnBy = slot; if (st) st.status.vuln++; }
  if (mods.weak) { e.weak = Math.max(e.weak, mods.weak); e.weakBy = slot; if (st) st.status.weak++; }
  if (mods.poison) { e.poison += mods.poison; e.poisonBy = slot; if (st) st.status.poison += mods.poison; }
  if (mods.shock) { e.shock = Math.max(e.shock || 0, mods.shock); e.shockBy = slot; if (st) st.status.shock++; }
  // 帶電：這一下的傷害分一部分給身邊也帶電的怪（分出去的不再分）
  if (dmg > 0 && e.shock > 0 && !mods.shared && !mods.ult) {
    const K = S.shock;
    for (const o of roomFoes(e)) {
      if (o === e || o.dead || o.hp <= 0 || !(o.shock > 0) || dist(o, e) > K.r + o.r) continue;
      emitFx({ k: 'zap', x0: Math.round(e.x), y0: Math.round(e.y), x1: Math.round(o.x), y1: Math.round(o.y) });
      aidShock(e, slot, () => hitEnemy(o, dmg * K.share, slot, SPLASH));
    }
  }
  if (mods.chill && !(e.frozen > 0)) {
    const C = S.chill;
    e.chill = Math.min(C.max, (e.chill || 0) + mods.chill); e.chillT = 0;
    if (st) st.status.chill += mods.chill;
    if (!boss && e.chill >= C.max && !braced(e)) { e.chill = 0; if (stagger(e, C.freeze, 1)) { e.frozen = C.freeze; emitFx({ k: 'freeze', x: Math.round(e.x), y: Math.round(e.y) }); } }   // 有甲凍不住：層數留著，甲破了再疊一下就凍
  }
  if (!boss) {
    if (mods.stun) { const sec = mods.keep ? mods.stun : foeStun(mods.stun); if (stagger(e, sec, mods.fin || mods.free) && st && sec >= CFG.CRIT.stunMin) st.status.stun++; }   // 結算的「暈」：擊退那種一下下的不算
    if (mods.kb && mods.from) knockBack(e, mods.kb, mods.from, mods.kbA);
    if (mods.wallDmg || mods.wallStun) e.slam = { t: CFG.CARD.slamT, by: slot, src: mods.src, bst: mods.bst, dmg: mods.wallDmg || 0, stun: mods.wallStun, pile: mods.pile, free: mods.fin };
  }
  checkDeath(e); boostAfter(e, mods.bst, slot, was);
  return lost;   // 扣到血的（打在甲上的不算）
}
// 王的暈條：打中漲 v，滿了倒下 CFG.DAZE.down 秒（正在出的招、牠放的紅圈都收掉，整段算破綻）；倒著、鑽在地下不漲
//   src：c 牌、f 收尾、r 右鍵（smoke 統計用）
function bossDaze(e, v, slot, src) {
  if (e.of) { if (e.set.own && e.set.own !== e) return; e = e.of; }   // 同一招掃到手和身體：只漲一次
  if (e !== W.boss || !(v > 0) || e.dead || e.hp <= 0 || e.stun > 0 || deep(e)) return;
  e.dz += v; if (e.dz < e.dzMax) return;
  const K = CFG.DAZE; Object.assign(e, { dz: 0, dzMax: Math.round(e.dzMax * K.grow), m: null, under: false, cd: BOSSES[e.kind].rest[e.phase - 1] });
  if (W.stats[slot]) W.stats[slot].status.stun++; e.uni = {}; setStun(e, K.down); if (BOSSES[e.kind].down) BOSSES[e.kind].down(e); W.tele = W.tele.filter(c => c.src != null);
  pushOutOfPillars(e); Object.assign(e, clampTo(fightRoom(), e.x, e.y, e.r)); emitFx({ k: 'bossdown', x: Math.round(e.x), y: Math.round(e.y) });
}
// 爆殼（雙人合體收尾）：王倒著的時候，兩個不同的人的收尾都打中 → 兩下加起來再打一次。每倒一次只有一次（e.uni 倒下時換新的）；要在 dazeBy 之後叫，把王打倒的那一下才算得到
//   v：這一下打了多少。收尾多的那幾段、雙色再砸的不算另一次；傷害照兩個人各自的那份記功
const UNITE = { unite: 1, shared: 1, noStr: 1, ignoreShield: 1 };
function finUnite(e, def, slot, v) {
  if (e && e.of) e = e.of;
  const U = e.uni; if (!def.fin || def.alt || e !== W.boss || !U || U.v || !(e.stun > 0) || e.hp <= 0) return;
  if (!U.slot) {
    if (W.players.filter(p => !p.gone).length < 2) return;
    Object.assign(U, { slot, col: def.fin, dmg: v }); emitFx({ k: 'mark', id: e.id, slot, col: def.fin, t: +e.stun.toFixed(2) }); return;
  }
  if (U.slot === slot) return;
  const k = CFG.DAZE.unite; U.v = Math.max(1, Math.round((U.dmg + v) * k));
  hitEnemy(e, U.dmg * k, U.slot, UNITE); hitEnemy(e, v * k, slot, UNITE);
  emitFx({ k: 'unite', id: e.id, x: Math.round(e.x), y: Math.round(e.y), a: U.slot, b: slot, ca: U.col, cb: def.fin, v: U.v });   // x、y：王在哪（這一下打死王，畫面就找不到牠了）
}
const dazeBy = (e, def, slot) => { bossDaze(e, def.dz, slot, def.fin || def.duo ? 'f' : def.kind ? 'r' : 'c'); bossDaze(e, def.dzR, slot, 'r'); };
// 站得住：有甲、或被骨鈴罩著，暈不了、推不動、拉不動
const isProp = e => !!(ENEMIES[e.type] && ENEMIES[e.type].prop);   // 插在地上的矛、將軍的頭：東西，不是怪
const braced = e => e.armor > 0 || e.ward > 0 || isProp(e);
// 扣血：先扣甲（brk：會暈、會推的招打甲 ×breakMul），打破暈一下；回傳扣到多少血
function wearDown(e, dmg, brk) {
  const K = CFG.ARMOR, k = brk ? K.breakMul : 1, off = Math.min(e.armor || 0, dmg * k), left = dmg - off / k;
  e.hp -= left;
  if (off > 0) {
    e.armor -= off;
    if (e.armor < 0.01) { setStun(e, foeStun(K.stun)); Object.assign(e, { armor: 0, st: 'move', t: 0 }); if (isElite(e)) e.firm = foeStun(K.stun) + CFG.FIRM.keep; emitFx({ k: 'armorbreak', id: e.id, x: Math.round(e.x), y: Math.round(e.y) }); }
  }
  return left;
}
// 爆擊統計（smoke 印）：一般房／王戰分開，all＝全部傷害、crit＝爆擊那幾下的傷害、src＝照破綻來源
function critStat(st, dmg, gap) {
  const c = st.crit[W.boss ? 'boss' : 'room'];
  c.all += dmg;
  if (gap) { c.crit += dmg; c.src[gap.src] = (c.src[gap.src] || 0) + dmg; }
}
// 放掉弱化（特性 放電／擴散／碎冰）：打中身上有那種弱化的怪，用掉它、換成一個動作；波及的傷害不再觸發（shared）
const SPLASH = { shared: 1, noStr: 1, ignoreShield: 1 };
// 玩家弄暈怪（打暈、凍住、擊飛、撞牆、埋進坑）都走這裡，回傳有沒有暈到。精英暈過一次就「站穩」（e.firm，CFG.FIRM）：暈的時間＋keep 秒內不會再暈、出招不被打斷；太短的暈不算
// 小怪暈完 stunRest 秒內不會再被暈（e.rest，updateStatuses 數；傷害、擊退照吃），不能一直把牠暈住；free＝不受這條管：收尾（一串只出一次）、凍住、埋進坑（要先疊層、挖坑）
//   牠自己造成的暈（甲蟲撞牆、屍巫唸咒被打斷）直接 setStun，不走這裡
// 暈多久一律走 setStun：stun0＝這次一開始暈多久（gapOf 看它，太短的不算破綻）
const setStun = (e, sec) => { if (sec > (e.stun || 0)) e.stun = e.stun0 = sec; };
const foeStun = sec => sec / CFG.STUN.foe;   // 招式寫的秒數 → 小怪、精英真的暈多久
const isElite = e => !!(ENEMIES[e.type] && ENEMIES[e.type].elite);
function stagger(e, sec, free) {
  if (braced(e)) { firmFx(e); return false; }
  if (isElite(e)) {
    if (sec < CFG.FIRM.min) return false;
    if (e.firm > 0) { firmFx(e); return false; }
    e.firm = sec + CFG.FIRM.keep;
  } else if (!free && e.rest > 0 && !(e.stun > 0)) return false;
  const gap = gapOf(e), pant = gap && gap.src === 'rec' && sec < CFG.CRIT.stunMin;   // 喘著被點一下：照樣喘完，破綻不會斷掉
  setStun(e, sec); if (!pant) { e.st = 'move'; e.t = 0; }
  return true;
}
// 擋掉那一下（畫面：站穩記號閃一下）；同一下的暈和擊退、站在坑上每幀都擋，算一次
function firmFx(e) { if (e.stun > 0 || isProp(e) || W.t - (e.firmAt == null ? -9 : e.firmAt) < 0.1) return; e.firmAt = W.t; emitFx({ k: 'firm', id: e.id }); }
// 站穩而且沒在暈：推的力道剩幾成（剛弄暈牠的那一下照常推）
const firmKb = e => (e.firm > 0 && !(e.stun > 0) ? CFG.FIRM.kb : 1);
// 擊退：從 from 往外推（kbA：照這個方向推）
function knockBack(e, kb0, from, kbA) {
  if (braced(e)) { firmFx(e); return; }
  if (firmKb(e) < 1 && Math.abs(kb0) >= CFG.FIRM.show) firmFx(e);
  const kb = kb0 * firmKb(e), a = kbA != null ? kbA : angTo(from, e); e.kx += Math.cos(a) * kb; e.ky += Math.sin(a) * kb;
}
// 吸引（強化）吸到哪：形狀表的 mid（一圈在自己身上、砸前面的在圓心），沒寫的在範圍前段（碰到牆就近一點）
const pullAt = (o, def, a) => { if (SHAPE_SIM[def.shape].mid) return SHAPE_SIM[def.shape].mid(o, def, a); const r = Math.min(def.range * 0.6, lenOf(o, def, a)); return { x: o.x + Math.cos(a) * r, y: o.y + Math.sin(a) * r }; };
// 照剩下的時間往點上拉，時間到剛好拉到（疊在一起的由 separate 推開）
function pullStep(e, dt) {
  const q = e.pull, k = Math.min(1, dt / Math.max(dt, q.t));
  e.x += (q.x - e.x) * k; e.y += (q.y - e.y) * k; q.t -= dt;
  if (q.t <= 0) e.pull = null;
}
// 隊友上的電傳出去的傷害：算上電的人幫隊友多打的
function aidShock(e, slot, hit) { const A = e.shockBy && e.shockBy !== slot && W.stats[e.shockBy], st = W.stats[slot], v = st ? st.dmg : 0; hit(); if (A && st) A.assist += st.dmg - v; }
const foesNear = (e, R) => roomFoes(e).filter(o => o !== e && !o.dead && o.hp > 0 && dist(o, e) <= R + o.r);
const RELEASE = {
  shock: { has: e => e.shock > 0, go(e, dmg, slot) {
    const got = foesNear(e, CFG.CARD.dischargeR).filter(o => o.shock > 0); e.shock = 0;
    for (const o of got) { o.shock = 0; emitFx({ k: 'zap', x0: Math.round(e.x), y0: Math.round(e.y), x1: Math.round(o.x), y1: Math.round(o.y) }); aidShock(e, slot, () => hitEnemy(o, dmg, slot, SPLASH)); }
  } },
  poison: { has: e => e.poison > 1, go(e, dmg, slot) {
    const half = Math.floor(e.poison / 2); e.poison -= half;
    for (const o of foesNear(e, CFG.CARD.spreadR)) { o.poison += half; o.poisonBy = slot; }
    emitFx({ k: 'spread', x: Math.round(e.x), y: Math.round(e.y), r: CFG.CARD.spreadR });
  } },
  chill: { has: e => e.chill > 0 || e.frozen > 0, go(e, dmg, slot) {
    const n = e.frozen > 0 ? S.chill.max : e.chill; e.chill = 0;
    if (e.frozen > 0) { e.frozen = 0; e.stun = 0; }
    emitFx({ k: 'shatter', x: Math.round(e.x), y: Math.round(e.y), r: CFG.CARD.shatterR });
    for (const o of [e, ...foesNear(e, CFG.CARD.shatterR)]) hitEnemy(o, n * CFG.CARD.shatterPer * dmgUp(slot), slot, SPLASH);
  } },
};
// 撞牆：被衝撞推出去的怪撞到牆、柱子（連環撞：別的怪）；王推不動，直接當撞上去
function slamHit(e, dmg, stun, by, free, ult, from) {   // from：從哪一招撞出去的 { src, bst }
  emitFx({ k: 'wallslam', x: Math.round(e.x), y: Math.round(e.y) });
  return hitEnemy(e, dmg, by, { stun, free, heavy: 1, ignoreShield: 1, ult, src: from && from.src, bst: from && from.bst });
}
// hitWall：{ x, y } 哪個方向撞到牆。s.land：右鍵拋出去的，撞到或停下來就落地（rmbSmash）；s.go：撞完繼續飛（got 撞過的不再撞）；s.chain：撞死了右鍵馬上好
function slamCheck(e, hitWall, dt) {
  const s = e.slam;
  if (!s) return;
  s.t -= dt;
  const fast = Math.hypot(e.kx, e.ky) > CFG.CARD.slamV, list = e.dummy ? dummiesIn(e.room) : W.enemies;
  const other = s.pile && fast ? list.find(o => o !== e && !o.dead && !(o.spawnT > 0) && !(s.grp && o.slam && o.slam.grp === s.grp) && !(s.got && s.got.includes(o.id)) && dist(o, e) < o.r + e.r + 2) : null;
  if (fast && hitWall) wallCrack(e, hitWall);
  if (fast && (hitWall || e.bumped || other)) {
    if (s.go) { slamGo(e, s, other, hitWall); return; }
    e.slam = null; e.kx = e.ky = 0;
    if (s.land) { rmbLand(e, s, other, hitWall); if (s.fling) altBury(s.by, e); return; }
    for (const q of other ? [e, other] : [e]) if (!s.ult || other) slamHit(q, s.dmg, s.stun, s.by, s.free, s.ult, s);
    if (s.fling) altBury(s.by, e);
  } else if (s.t <= 0 || (s.land && !fast)) { e.slam = null; if (s.land) rmbLand(e, s, null, null); if (s.fling) altBury(s.by, e); }
}
function slamGo(e, s, other, wall) {
  if (other) s.got.push(other.id);
  if (wall) { if (wall.x) e.kx *= -0.7; if (wall.y) e.ky *= -0.7; } else if (!other) { e.kx *= -0.7; e.ky *= -0.7; }
  for (const q of other ? [e, other] : [e]) { const h = q.hp; if (slamHit(q, s.dmg, s.stun, s.by, s.free, 0, s) >= h && s.chain) rmbReady(s.by, q); }
}
// 飛出去：撞到牆、別隻怪兩邊都受傷（擊飛強化、右鍵落地後）；slam 照 slamCheck
function launchFoe(e, a, slam) {
  const B = CFG.BOOST;
  if (braced(e)) { hitEnemy(e, slam.dmg, slam.by, { stun: B.slamStun, heavy: 1, ignoreShield: 1, src: slam.src, bst: slam.bst }); return; }   // 推不動：跟王一樣直接吃那一下
  stagger(e, foeStun(B.flyStun));
  const v = B.flyV * firmKb(e);
  e.kx = Math.cos(a) * v; e.ky = Math.sin(a) * v; e.pull = null;
  e.slam = Object.assign({ t: CFG.CARD.slamT, stun: B.slamStun, pile: 1 }, slam);
}
// 房主過幾秒再做的事（右鍵落地的再一次、裂地）：只在房主跑，換房間清掉
const job = (t, go) => W.jobs.push({ t, go });
function runJobs(dt) {
  if (!W.jobs.length) return;
  const due = W.jobs.filter(j => (j.t -= dt) <= 0);
  if (!due.length) return;
  W.jobs = W.jobs.filter(j => j.t > 0);
  for (const j of due) j.go();
}
// 連拋（右鍵升級）：拋出去的撞死了，右鍵冷卻在那個人自己電腦，叫它歸零（OWN_FX.reap）
function rmbReady(slot, e) { const p = playerBySlot(slot); if (p) p.cd = 0; emitFx({ k: 'reap', s: slot, x: Math.round(e.x), y: Math.round(e.y) }); }
// 掘墓人以外的右鍵（CFG.BOOST.burst）：先吸 → 再一次每下 → 裂地 → 炸飛；護身給自己護甲。吸來的這一下打不到（跟鏟起一樣）
function rmbBurst(p, R0, P, a) {
  const K = CFG.BOOST, B = R0.bst, R = K.burst.r * (1 + B.big), dmg = K.burst.dmg[R0.kind] * (K.rmbMul[p.char] || 1), slot = p.slot, at = { x: Math.round(P.x), y: Math.round(P.y) };
  const grp = W.gseq = (W.gseq || 0) + 1, from = new Map(), live = o => !!o && !o.dead && o.hp > 0, foes = () => foesOf(p);
  if (B.guard) p.armor = Math.min(S.armor.max, p.armor + B.guard);
  if (!(B.pull || B.again || B.quake || B.fly)) return;
  if (B.pull) {
    for (const o of foes()) if (!isBoss(o) && !o.held && !(o.buried > 0) && dist(o, P) < B.pull + o.r) { from.set(o, dist(o, P)); o.pull = { x: P.x, y: P.y, t: K.landPullT }; }
    emitFx(Object.assign({ k: 'pull', s: slot, r: B.pull, t: K.landPullT }, at));
  }
  const within = o => live(o) && Math.max(dist(o, P), from.get(o) || 0) < R + o.r, t0 = B.pull ? K.landPullT : 0;
  const hit = (v, dz) => { for (const o of foes()) if (within(o)) { hitEnemy(o, v, slot, { vuln: B.vuln, heavy: 1, ignoreShield: 1, grp, src: 'r', bst: B }); bossDaze(o, dz, slot, 'r'); } };
  for (let i = 1; i <= B.again; i++) job(t0 + K.hop * i, () => { emitFx(Object.assign({ k: 'land', r: Math.round(R) }, at)); hit(dmg * K.again, (R0.dz || 0) * CFG.DAZE.again); });
  if (B.quake) { emitFx(Object.assign({ k: 'crack', r: Math.round(R), t: K.quakeT }, at)); job(t0 + K.quakeT, () => { emitFx(Object.assign({ k: 'land', r: Math.round(R), c: 1 }, at)); hit(dmg * B.quake); }); }
  if (B.fly) job(t0 + K.hop * B.again + 0.001, () => { emitFx(Object.assign({ k: 'land', r: Math.round(R) }, at));
    for (const o of foes()) if (within(o)) { if (isBoss(o)) hitEnemy(o, dmg * B.fly, slot, { heavy: 1, ignoreShield: 1, src: 'r', bst: B }); else if (!o.held) launchFoe(o, Math.hypot(o.x - P.x, o.y - P.y) > 1 ? angTo(P, o) : a, { by: slot, src: 'r', bst: B, dmg: Math.round(dmg * B.fly), grp }); } });
}
// 引爆 n 層打多少：每層 per（＋餘毒 more、蓄爆 add），full 層以上 ×fullMul，最多算 cap 層
const popDmg = (D, n, add = 0) => Math.min(n, D.cap) * (D.per + (D.more || 0) + add) * (n >= D.full ? D.fullMul : 1);
const popFx = (e, full, more) => emitFx(Object.assign({ k: 'pop', id: e.id, x: Math.round(e.x), y: Math.round(e.y), n: e.poison, full, rm: e.room }, more));   // more：i 再一次的第幾次、q 裂地
// 引爆炸一隻，回傳打多少（還沒算易傷、破綻）；毒留著
function popHit(p, e, D, add) {
  const v = popDmg(D, e.poison, add), full = e.poison >= D.full ? 1 : 0;
  popFx(e, full);
  hitEnemy(e, v, p.slot, { ignoreShield: 1, heavy: 1, noStr: 1, vuln: D.vuln, pop: 1 + full, src: 'r', bst: D.bst }); dazeBy(e, D, p.slot);
  return v;
}
// 引爆：範圍內有毒的各炸一下，再照右鍵排的強化（都照那隻被引爆打的傷害 v）：再一次 → 裂地 → 炸飛
function popAll(p, D, key, add) {
  rmbWide(p, key, p, D.r); lampArea(p, p, D.r);
  const K = CFG.BOOST, B = D.bst || {}, slot = p.slot, got = oneBoss(foesOf(p).filter(e => e.poison > 0 && dist(e, p) <= D.r)), hits = got.map(e => ({ e, full: e.poison >= D.full ? 1 : 0, v: popHit(p, e, D, add) }));
  { const e = nearOf(p, got); if (e) rmbRed(p, key, e, 1); }
  if (D.blast) for (const e of foesOf(p)) if (dist(e, p) <= D.r) hitEnemy(e, 0, slot, { kb: D.blast, from: p, ignoreShield: 1 });
  const more = (k, dz, ev) => { for (const { e, v, full } of hits) if (!e.dead && e.hp > 0) { popFx(e, full, ev); hitEnemy(e, v * k, slot, { ignoreShield: 1, heavy: 1, noStr: 1, pop: 1 + full, src: 'r', bst: B }); bossDaze(e, dz, slot, 'r'); } };
  for (let i = 1; i <= B.again; i++) job(K.pop.hop * i, () => more(K.pop.again, (D.dz || 0) * CFG.DAZE.again, { i }));
  if (B.quake) { for (const { e, full } of hits) if (!e.dead && e.hp > 0) emitFx({ k: 'popcrack', id: e.id, x: Math.round(e.x), y: Math.round(e.y), full, t: K.pop.quakeT, rm: e.room }); job(K.pop.quakeT, () => more(B.quake, 0, { q: 1 })); }
  if (B.fly) job(K.pop.hop * (B.again || 0) + 0.001, () => { const grp = W.gseq = (W.gseq || 0) + 1; for (const { e, v } of hits) if (!e.dead && e.hp > 0 && !e.held) { if (isBoss(e)) hitEnemy(e, v * B.fly, slot, { heavy: 1, ignoreShield: 1, noStr: 1, src: 'r', bst: B }); else launchFoe(e, angTo(p, e), { by: slot, src: 'r', bst: B, dmg: Math.round(v * B.fly), grp }); } });
}
// 右鍵帶紅砸在哪：右鍵打中的怪裡離自己最近的那隻身上，都沒打中才砸在右鍵結束的地方 at
const nearOf = (p, L) => L.reduce((a, b) => (a && dist(a, p) <= dist(b, p) ? a : b), null);
function rmbRedAt(p, key, at) {
  const G = p.rmbGot; if (!G || G.key !== key) return at;
  return nearOf(p, G.L.map(q => (q.e.dead ? q : q.e))) || at;
}
const rmbHitNote = (p, key, L) => { if (!L.length) return; if (!p.rmbGot || p.rmbGot.key !== key) p.rmbGot = { key, L: [] }; p.rmbGot.L.push(...L.map(e => ({ e, x: e.x, y: e.y }))); };   // 房主：這一次右鍵打中誰、在哪
// 右鍵帶紅：在 at 再砸一下，傷害＝給顏色的那個收尾打最痛那隻的 CFG.FINISH.rmb.part；祕術師的紅收尾沒有傷害 → 在引爆到最近那隻（pop）上那個收尾幾成的毒，沒引爆到不砸。CFG.FINISH.rmb.at 秒後砸到（站著的地方不動，那時候才看誰在圈裡）。一個收尾只給一次
function rmbRed(p, key, at, pop) {
  const x = RMB_KEY.exec(String(key)), K = CFG.FINISH.rmb, H = x && rmbColOk(p, x[2], x[3]) === 'R' && p.finH && p.finH[x[3]]; if (!H || H.used) return;
  H.used = 1; const st = W.stats[p.slot];
  const v = Math.round((pop ? H.pois : H.most) * K.part), x0 = Math.round(at.x), y0 = Math.round(at.y), P = { x: x0, y: y0 }; if (!(v > 0)) return;
  emitFx({ k: 'rmbsmash', s: p.slot, x: x0, y: y0, r: K.r, t: K.at, pois: pop ? 1 : 0, rm: p.room });
  job(K.at, () => {
    lampArea(p, P, K.r); const L = foesOf(p).filter(e => dist(e, P) < K.r + e.r); if (!L.length) return;
    for (const e of L) {
      const d = hitEnemy(e, pop ? 0 : v, p.slot, pop ? { poison: v, ignoreShield: 1 } : { src: 'r', duo: 'R', heavy: 1, noStr: 1, ignoreShield: 1 });
      if (pop) { if (st) st.fin.rtox = (st.fin.rtox || 0) + v; } else if (!e.dummy) finStat(p.slot, 'rred', d);
    }
    emitFx({ k: 'rmbsmashhit', s: p.slot, x: x0, y: y0, ids: L.map(e => e.id), rm: p.room });
  });
}
function rmbLand(e, s, other, wall) {
  const p = playerBySlot(s.by), R0 = p && moveDef(p, s.land.key);
  if (R0) rmbSmash(p, R0, e, { x: e.x, y: e.y }, other, wall, s.land.a, 0);
  if (R0 && R0.bst) rmbWide(p, s.land.key, e, CFG.BOOST.landR * (1 + R0.bst.big));
  if (p) rmbRed(p, s.land.key, { x: e.x, y: e.y });
}
// 右鍵吃到的強化（招式牌＋強化牌，R0.bst）：落地（或撬王 pin）時 先吸 → 砸 → 再一次每下 → 裂地每下各炸 → 最後才飛走；吸來的照原本的距離算，這一下打不到
function rmbSmash(p, R0, e, P, other, wall, a, pin) {
  const K = CFG.BOOST, B = R0.bst, big = B.big, R = big ? K.landR * (1 + big) : 0, RQ = K.landR * (1 + big), dmg = pin ? R0.pryDmg : R0.wallDmg, slot = p.slot;
  const first = [], from = new Map(), grp = W.gseq = (W.gseq || 0) + 1, at = { x: Math.round(P.x), y: Math.round(P.y) };
  const live = o => !!o && !o.dead && o.hp > 0;
  if (B.pull && !pin) {
    for (const o of roomFoes(e)) if (o !== e && !isBoss(o) && !o.held && !(o.buried > 0) && dist(o, P) < B.pull + o.r) { from.set(o, dist(o, P)); o.pull = { x: P.x, y: P.y, t: K.landPullT }; }
    emitFx(Object.assign({ k: 'pull', s: slot, r: B.pull, t: K.landPullT }, at));
  }
  const within = (o, r) => live(o) && Math.max(dist(o, P), from.get(o) || 0) < r + o.r;
  const hit = (o, v, stun) => { const h = o.hp; if (hitEnemy(o, v, slot, { stun, vuln: B.vuln, heavy: 1, ignoreShield: 1, src: 'r', bst: B }) >= h && R0.chainUp && !pin) rmbReady(slot, o); };
  const beat = (k, i) => {
    const vs = new Set(roomFoes(e).filter(o => o !== e && !o.held && within(o, R || e.r + 6)));
    if (!i && live(other)) vs.add(other);
    if (i || pin || other || wall || vs.size) {   // 第一下什麼都沒碰到就只是落地，沒傷害
      vs.add(e);
      emitFx(Object.assign({ k: i ? 'land' : 'wallslam', r: R || e.r + 10 }, at));
      for (const o of vs) { if (!live(o)) continue; hit(o, dmg * k, pin ? 0 : R0.wallStun); if (pin && o === e) bossDaze(o, R0.dz * (i ? CFG.DAZE.again : 1), slot, 'r'); if (!i && o !== e) first.push(o); }
    }
    if (B.quake) {
      emitFx(Object.assign({ k: 'crack', r: Math.round(RQ), t: K.quakeT }, at));
      job(K.quakeT, () => { emitFx(Object.assign({ k: 'land', r: Math.round(RQ), c: 1 }, at)); for (const o of roomFoes(e)) if (within(o, RQ)) hit(o, dmg * k * B.quake, 0); });
    }
  };
  beat(1, 0);
  for (let i = 1; i <= B.again; i++) job(K.hop * i, () => beat(K.again, i));
  if (B.again && !pin && !braced(e)) setStun(e, K.hop * B.again + 0.3);
  job(K.hop * B.again + (B.quake ? K.quakeT : 0) + 0.001, () => {
    if (pin) { if (B.fly) hit(e, dmg * B.fly, 0); return; }
    if (B.fly && live(e)) { let b = a; if (wall && wall.x) b = Math.PI - b; if (wall && wall.y) b = -b; launchFoe(e, b, { by: slot, src: 'r', bst: B, dmg: Math.round(dmg * B.fly), go: 1, got: first.map(o => o.id), grp, chain: R0.chainUp }); }
    if (R0.pushUp) for (const o of first) if (live(o) && !isBoss(o) && !o.held) launchFoe(o, a, { by: slot, src: 'r', bst: B, dmg, grp, chain: R0.chainUp });
  });
}
// 叫出來的被打死，叫的那隻扣血（ENEMIES 的 kinHurt ÷ 人數）：當成一般打中（先扣甲、算進打斷、跳數字），不算誰打的；叫的那隻自己死了、一起死的不算
function kinHurt(e) {
  const m = e.from && enemyById(e.from), k = m && ENEMIES[m.type] && ENEMIES[m.type].kinHurt;
  if (k && !m.dead) hitEnemy(m, (m.maxhp + (m.arm0 || 0)) * k, 0, Object.assign({ soul: { x: Math.round(e.x), y: Math.round(e.y) } }, SPLASH));
}
// boom：爆屍自己炸掉的（畫面不放一般死亡的白煙）
function checkDeath(e, boom) {
  if (e.hp > 0 || e.dead || isBoss(e)) return;
  if (e.dummy) { if (Run.train) e.hp = e.maxhp; else dummyReset(e); return; }   // 訓練場：直接補滿，身上的狀態留著
  e.dead = true;
  if (e.xp) gainXp(e.xp);
  for (const m of W.enemies) if (m.from === e.id && !m.dead) { m.hp = 0; checkDeath(m); }   // 精英死了，牠生的一起死
  if (isElite(e)) { W.tele = W.tele.filter(c => c.src !== e.id); W.acids = W.acids.filter(c => c.src !== e.id); }   // 牠留在地上的圈和酸也收掉
  if (isProp(e)) emitFx({ k: 'crush', x: Math.round(e.x), y: Math.round(e.y), what: e.type, flip: Math.cos(e.a) < 0 ? 1 : 0 });
  else emitFx({ k: 'die', x: Math.round(e.x), y: Math.round(e.y), big: e.r > 14 ? 1 : 0, boom, egg: ENEMIES[e.type].hatch ? 1 : undefined });
  if (!boom) leaveSoul(e);
  if (!isProp(e)) { taskKill(e, e.lastBy, e.lastSrc); relicKill(e, e.lastBy); }
  altDie(e);
  kinHurt(e);
}

const passiveOf = p => altOf(p, 'trait') || CHARS[p.char].passive || {};   // 7 級換了新特色（alt.js）就沒有原本的被動
const shieldArcOf = p => passiveOf(p).arc || CHARS[p.char].shieldArc || 0;   // 盾擋多寬（守墓騎士）
const rmbCd = p => rmbDef(p).cd * (passiveOf(p).cdMul || 1);   // 右鍵真正的冷卻（祕術師的被動算進去）
// 怪和王的名字：foeKind 給代號（事件、統計記的），foeName 換成名字
const foeKind = e => (e ? (e.type === 'boss' ? e.kind : e.type) : undefined), foeName = k => (ENEMIES[k] || BOSSES[k] || {}).name || (k === 'dummy' ? '假人' : '');
// by：誰打的（怪的代號）；怪可能已經死了（爆屍、飛出去的子彈），所以預兆、子彈自己記著
// dot：地上的酸、刺球反彈：只扣血，不給被打後的無敵、不打斷集氣、架勢不反擊
const hurtMulOf = by => { const M = CFG.HIT.mul, T = ENEMIES[by], n = W.players.length;
  return (M[by] || (T ? M[(T.elite ? 'elite' : 'foe') + (Run.floor + 1)] : 1)) * (T && T.elite ? byCount(CFG.HIT.eliteN, n) : BOSSES[by] ? byCount(CFG.HIT.bossN, n) * byCount(CFG.HIT.more[by] || [1, 1, 1, 1], n) : 1) * foeUp(); };
// sure：自己的招擋不掉（天黑）：衝刺、突進、架勢、大招的無敵都沒用；守墓騎士大招的盾、p.inv（救起來、接回、剛被打）照樣有效
function hurtPlayer(p, dmg, src, by = foeKind(src), dot = 0, sure = 0) {
  if (!p || p.down || p.gone) return false;
  // 架勢（出招方式）：擺架勢時被打到 → 不扣血、馬上反擊（房主這邊的角色直接改；隊友的角色由他的電腦收到 counter 事件再做，OWN_FX）
  if (p.stance && !dot && !sure) {
    if (p.act && p.act.kind === 'stance') p.act.hit = 1;
    if (!(W.t - (p.cntT || -9) < 0.5)) { p.cntT = W.t; emitFx({ k: 'counter', s: p.slot, x: Math.round(p.x), y: Math.round(p.y) }); }
    return false;
  }
  if (p.inv > 0 || (p.dInv > 0 && !sure)) { if (p.dInv > 0 && !dot && !sure) taskDodge(p); return false; }
  if (ultGuard(p, dot)) return false;   // 站在守墓騎士插的盾裡（ult.js）
  dmg *= hurtMulOf(by);
  if (p.exposeT > W.t) dmg *= CFG.CARD.exposeMul;   // 空門（代價）
  if (src && src.weak > 0) dmg *= S.weak.mul;
  if (powOn('mother')) { dmg *= POWERS.mother.hurt; if (!dot) emitFx({ k: 'powhit', s: p.slot }); }   // 蟲母的力量（power.js）
  dmg *= passiveOf(p).hurtMul || 1;   // 守墓騎士（被動）
  const held = p.hold && enemyById(p.hold);
  if (held && held.held) dmg *= passiveOf(p).holdHurt || 1;   // 掘墓人（被動）
  if (p.charging) dmg *= passiveOf(p).chargeHurt || 1;   // 葬劍士（被動）
  if (W.zones.some(z => dist(z, p) < z.r)) dmg *= CFG.CARD.zoneCut;   // 站在聖域裡
  dmg *= hurtOf(p.slot);   // 骨甲、石衣（遺物）
  altGrudge(p, dmg); const absorbed = Math.min(p.armor, dmg);
  p.armor -= absorbed; dmg -= absorbed;
  p.hp -= dmg; if (!dot) p.inv = CFG.PLAYER.hitInv;
  if (Run.train || Run.hut) p.hp = Math.max(1, p.hp);   // 訓練場不會死
  W.stats[p.slot].taken += dmg;
  emitFx({ k: 'hurt', s: p.slot, x: Math.round(p.x), y: Math.round(p.y), v: Math.round(dmg), arm: absorbed > 0 ? 1 : 0, by, e: src ? src.id : undefined, dot: dot || undefined });
  if (!dot) onMyHurt(p);   // 隊友的角色：他的電腦收到 hurt 事件再做一次（OWN_FX）
  if (p.hp <= 0 && !bellSave(p)) {
    p.hp = 0; p.down = true; p.rev = 0; p.act = null; W.stats[p.slot].downs++; W.stats[p.slot].downBy = by;
    emitFx({ k: 'down', s: p.slot, x: Math.round(p.x), y: Math.round(p.y) }); ultSelf(p);
  }
  return true;
}

// 推開玩家：隊友的角色在他自己的電腦上動，所以發事件給他
function pushPlayer(p, fx, fy, speed) {
  if (speed > 0 && powOn('mother')) return;   // 蟲母的力量：打不退（被拉過去的照拉）
  const a = Math.atan2(p.y - fy, p.x - fx), vx = Math.cos(a) * speed, vy = Math.sin(a) * speed;
  p.kx += vx; p.ky += vy;
  emitFx({ k: 'push', s: p.slot, vx: Math.round(vx), vy: Math.round(vy) });
}

// 給隊友的東西（特性接力）：新增一種只加一行；右鍵本來就有的（戰吼的力量、護甲只給自己）不放這裡
//   give(隊友, 給的人) 回傳畫面上寫的字；own：這個東西在隊友自己電腦算（連擊、右鍵冷卻），要照 OWN_FX.gift 改
const GIFTS = {
  chain: { own: 1, give: q => { q.chain = Math.min(CFG.CARD.chainMax, (q.chain || 0) + 1); return `連擊 ${q.chain}`; } },
};
// ---------- 牌的效果（牌的底層：docs/開發規定.md「牌的底層」）----------
//   流程只在固定的時間點跑掛在牌上的效果（招式的 fx：出招方式、牌自己的 fx、特性，照這個順序），不認得任何一張牌。時間點：
//     prep      準備動作（蓄力、架勢）：{ kind, dur(def), done(act), key(act) 出手的代號, begin?(p, def), root? }
//     play      開始出這一下（自己電腦；會動人、無敵的放這裡）
//     start     打出去那一刻、算打中誰之前（自己電腦；連擊這類用掉的放這裡）
//     cast      算打中誰之前，丟的、搭箭也會跑（自己電腦；ev.stop＝不打）   hit  算完打中誰（ev.ids）
//     bonus     房主扣血前（ev.bonus 加傷害）               host  房主扣完血（ev.got 打中的；主刀才有）
//     show      牌上顯示的傷害（ev.add；下一張才算，要跟 bonus／連擊實際加的一樣）
//     played    房主收到「翻了這張」                         apply(p, m, def) 房主收到這個效果自己的訊息（report { k: 'fx', f, key, … }）
//   ev：{ p 玩家, def 招式, key 代號, a 方向, o 出手的點, local 主刀, cb 用掉的連擊, ids, got, act }
//   自己電腦算的效果改的是自己的角色；要動到別人的、房主的東西就 report 給 apply
const stepMove = (ev, dist) => { const T = ev.def.hitAt + 0.04; Object.assign(ev.act, { moveT: T, vx: Math.cos(ev.a) * dist / T, vy: Math.sin(ev.a) * dist / T }); return T; };
const say = (ev, k, more) => emitLocal(Object.assign({ k, s: ev.p.slot, x: Math.round(ev.o.x), y: Math.round(ev.o.y) }, more));
const CARD_FX = {
  // 出招方式
  hold: { prep: { kind: 'hold', dur: d => d.hold, done: act => !act.held || act.t >= act.dur,   // 放開或蓄滿；代號加 ~格數
    key: act => act.key.replace(/([!*^%<]*)$/, '~' + Math.min(4, Math.floor(act.t / act.dur * 4 + 1e-6)) + '$1') } },
  stance: { prep: { kind: 'stance', root: 1, dur: d => d.stance, done: act => act.hit || act.t >= act.dur, key: act => act.key + (act.hit ? '%' : ''),   // 被打到就反擊（代號加 %）
    begin: (p, d) => { p.dInv = Math.max(p.dInv, d.stance); } } },
  lunge: { play(ev) { ev.p.dInv = Math.max(ev.p.dInv, stepMove(ev, ev.def.step)); } },   // 突進：衝的時候不會受傷
  parry: { play(ev) { ev.p.dInv = Math.max(ev.p.dInv, ev.def.parry); } },
  expose: { play: ev => say(ev, 'expose'), played(ev) { ev.p.exposeT = W.t + ev.def.expose; } },   // 空門：被打多扣（hurtPlayer）
  // 存起來的東西
  purge: { show(ev) { ev.noChain = 1; }, start(ev) { if (ev.p.chain > 0) { ev.p.chain = 0; say(ev, 'purge'); } } },   // 清空：存的連擊丟掉、不加傷害
  chain: { hit(ev) { const p = ev.p; if (!ev.local) return; p.chain = ev.ids.length ? Math.min(CFG.CARD.chainMax, p.chain + 1) : 0; if (ev.ids.length) emitLocal({ k: 'chain', s: p.slot, n: p.chain }); } },
  load: { hit(ev) { const p = ev.p; if (!ev.local || !ev.ids.length) return; p.load = Math.min(CFG.CARD.loadMax, (p.load || 0) + 1); emitLocal({ k: 'load', s: p.slot, n: p.load, x: Math.round(p.x), y: Math.round(p.y) }); } },
  nock: { play(ev) { const p = ev.p; p.nock = Math.min(CFG.CARD.nockMax, (p.nock || 0) + 1); emitLocal({ k: 'nock', s: p.slot, n: p.nock, x: Math.round(p.x), y: Math.round(p.y) }); },
    cast(ev) { ev.stop = 1; } },   // 搭箭：不射出去，箭存在弓上
  // 房主那邊的
  orb: { host: ev => dropOrbs(ev.p, ev.got) },
  plate: { host(ev) { ev.p.armor = Math.min(S.armor.max, ev.p.armor + CFG.CARD.plateArm); } },
  prime: { host(ev) { ev.p.prime = Math.min(CFG.CARD.primeMax, (ev.p.prime || 0) + 1); } },
  rally: { host: ev => giveNear(ev.p, ev.at, 'chain') },
  slam: { show(ev) { if (ev.p.armor > 0) { const v = Math.round(ev.p.armor * CFG.CARD.slamMul); ev.add += v; if (ev.why) ev.why.push(`護甲 +${v}`); } }, bonus(ev) {   // 甲擊：把護甲全部變成這一刀的傷害（打中才用掉）
    const p = ev.p; if (!(p.armor > 0)) return;
    const n = Math.round(p.armor * CFG.CARD.slamMul); p.armor = 0; ev.bonus += n;
    emitFx({ k: 'slam', s: p.slot, n, x: Math.round(p.x), y: Math.round(p.y) });
  } },
  // 在地上留東西、動到房主的東西
  stone: {   // 墓碑：線的盡頭
    cast(ev) { if (ev.local) report(ev.p, { k: 'fx', f: 'stone', key: ev.key, x: Math.round(ev.o.x + Math.cos(ev.a) * lenOf(ev.o, ev.def, ev.a)), y: Math.round(ev.o.y + Math.sin(ev.a) * lenOf(ev.o, ev.def, ev.a)) }); },
    apply(p, m, def) {
      const K = CFG.CARD;
      if (!Number.isFinite(m.x) || !Number.isFinite(m.y) || Math.hypot(m.x - p.x, m.y - p.y) > def.range + 200) return;
      const mine = W.stones.filter(s => s.slot === p.slot);
      if (mine.length >= K.stoneMax) W.stones = W.stones.filter(s => s !== mine[0]);
      W.stones.push(Object.assign({ id: nid(), slot: p.slot, rm: p.room, r: K.stoneR, t: 0, life: K.stoneLife }, clampTo(roomOf(p), m.x, m.y, K.stoneR)));
    } },
  sanctum: {   // 聖域：砸的地方留一片光
    cast(ev) { if (!ev.local) return; const c = shapeCenter(ev.o, ev.def, ev.a); report(ev.p, { k: 'fx', f: 'sanctum', key: ev.key, x: Math.round(c.x), y: Math.round(c.y) }); },
    apply(p, m, def) { W.zones.push(Object.assign({ id: nid(), slot: p.slot, r: def.range, t: 0, life: CFG.CARD.zoneLife }, clampTo(fightRoom(), +m.x || p.x, +m.y || p.y))); } },
  pit: {   // 挖坑：一個就在前面，好幾個就沿著直線平均排；每人最多 pitMax 個，多的把最舊的填掉
    hit(ev) {
      if (!ev.local) return;
      const { o, def, a } = ev, n = def.pit, L = lenOf(o, def, a);
      report(ev.p, { k: 'fx', f: 'pit', key: ev.key, pts: Array.from({ length: n }, (_, i) => { const d = n > 1 ? L * (i + 1) / n : Math.min(L, def.range * 0.75); return [Math.round(o.x + Math.cos(a) * d), Math.round(o.y + Math.sin(a) * d)]; }) });
    },
    apply(p, m, def) {
      if (!Array.isArray(m.pts)) return;
      for (const pt of m.pts.slice(0, def.pit)) {
        if (!Array.isArray(pt) || Math.hypot(pt[0] - p.x, pt[1] - p.y) > def.range + 80) continue;
        digPit(p, +pt[0], +pt[1]);
      }
    } },
  smash: { hit(ev) {   // 砸地：鏟子上的怪砸在圓圈中間，放下來（不用再拋）
    const p = ev.p; if (!ev.local || !ev.held || p.recast.boss) return;
    const c = shapeCenter(ev.o, ev.def, ev.a); report(p, { k: 'drop', key: ev.key, x: Math.round(c.x), y: Math.round(c.y) }); p.recast = null;
  } },
  deflect: {   // 斬彈：子彈在房主那邊，叫房主砍
    hit(ev) { if (ev.local) report(ev.p, { k: 'fx', f: 'deflect', key: ev.key, a: +ev.a.toFixed(2) }); },
    apply(p, m, def) {
      const a = +m.a || 0;
      for (const b of W.eb) if (!b.dead && inShape(p, def, a, b)) { b.dead = true; W.stats[p.slot].cut = (W.stats[p.slot].cut || 0) + 1; emitFx({ k: 'block', x: Math.round(b.x), y: Math.round(b.y) }); }
      W.eb = W.eb.filter(b => !b.dead);
    } },
};
// 每一張都跑的（跑在牌自己的效果後面）：沒有連擊的牌出手就把存的連擊全部用掉（打空就浪費了）
const EVERY_FX = [
  { show(ev) { const v = !hasFx(ev.def, 'chain') && !ev.noChain ? chainDmg(ev.p.chain) : 0; ev.add += v; if (ev.why && v) ev.why.push(`連擊 +${v}`); },
    start(ev) { const p = ev.p; if (hasFx(ev.def, 'chain') || !(p.chain > 0)) return; ev.cb = p.chain; p.chain = 0; say(ev, 'chainGo', { n: ev.cb }); } },
];
function runFx(def, t, ev) {
  for (const f of def.fx || []) { const F = CARD_FX[f]; if (F && F[t]) F[t](ev); }   // 右鍵的招式沒有 fx
  for (const F of EVERY_FX) if (F[t]) F[t](ev);
}
// 給 at 旁邊的隊友一樣東西（GIFTS）：房主自己的角色、node 測試直接改；own 的別台電腦照 OWN_FX.gift 改
// 強化（招式牌＋強化牌）出招時要做的，跟 CARD_FX 一樣照時間點跑；v＝這招吃到的數字（def.bst，cards.js boostDef）。變大、快手、破甲、再一次直接改在招式的數字裡，不在這張表
//   自己電腦：play 開始出這一招、hit 這一刀（主刀、後面那幾段、裂地）打完（ev.ids 打中誰）、end 整招打完（回傳 true：自己推過了，不照擊退推）；tail 整招要多等幾秒才算打完
//   房主：apply 收到 report({ k: 'boost', f })、played 開始出、host 打中扣完血
const BOOST_FX = {
  // 吸引：準備動作的時候把附近的小怪吸到這一招要打的地方，準備動作還沒結束就吸完（pullStep）；王不動
  pull: {
    play(ev) { const o = ev.o || ev.p; report(ev.p, { k: 'boost', f: 'pull', key: ev.key, a: +ev.a.toFixed(3), x: Math.round(o.x), y: Math.round(o.y) }); },
    apply(p, m, def, v) {
      const o = Object.assign({ room: p.room }, posOf(p, m)), c = pullAt(o, def, +m.a || 0), t = Math.max(1 / 60, def.hitAt * CFG.BOOST.pullT);
      for (const e of foesOf(p)) if (!isBoss(e) && !e.held && !(e.buried > 0) && dist(e, c) < v + e.r) e.pull = { x: c.x, y: c.y, t };
      emitFx({ k: 'pull', s: p.slot, x: Math.round(c.x), y: Math.round(c.y), r: v, t: +t.toFixed(2) });
    },
  },
  // 裂地：打中的地方過一下再炸一次（判定在自己電腦，範圍定在現在這裡；代號加 .q，cards.js quakeDef）
  quake: {
    tail: () => CFG.BOOST.quakeT,
    hit({ p, key, a, ids, mv, at }) {
      if (!ids.length) return;
      const o = at || { x: p.x, y: p.y, r: p.r, room: p.room, slot: p.slot }, qk = key + '.q';
      p.later.push({ t: CFG.BOOST.quakeT, key: qk, a, o, mv, q: 1 });
      emitLocal({ k: 'act', s: p.slot, key: qk, a: +a.toFixed(2), x: Math.round(o.x), y: Math.round(o.y), at: 1 });   // 畫面：先畫裂痕，時間到畫爆開（render.js drawQuake）
    },
  },
  // 擊飛：整招打完，打中的往外飛，撞到牆、別隻怪兩邊都受傷（同一下飛出去的不互撞）；王推不動，直接受撞的傷害
  fly: {
    end({ p, key, ids, mv }) { report(p, { k: 'boost', f: 'fly', key, ids, x: mv.x, y: mv.y }); return true; },
    apply(p, m, def, v) {
      if (!Array.isArray(m.ids)) return;
      const B = CFG.BOOST, o = posOf(p, m), dmg = Math.round(def.dmg * v), grp = W.gseq = (W.gseq || 0) + 1;
      for (const id of m.ids.slice(0, 30)) {
        const e = enemyById(id);
        if (!e || e.dead || e.hp <= 0 || e.held || dist(e, o) > (def.range || 100) + e.r + 160) continue;
        if (isBoss(e)) { hitEnemy(e, dmg, p.slot, { heavy: 1, ignoreShield: 1, src: srcOf(m.key), bst: def.bst }); continue; }
        launchFoe(e, angTo(o, e), { by: p.slot, src: srcOf(m.key), bst: def.bst, dmg, grp });
      }
    },
  },
  // 護身：一招第一次打中給護甲（再一次的那幾下也算；裂地的代號沒有強化，不算）；played 記著這張牌還沒給
  guard: {
    played(ev) { ev.p.gdArm = ev.c; },
    host({ p, key }, v) { const x = KEY_RE.exec(key), id = x ? x[1] : guardId(key); if (id && id === p.gdArm) { p.gdArm = null; p.armor = Math.min(S.armor.max, p.armor + v); } },
  },
};
function runBoost(def, t, ev) {
  const B = def && def.bst;
  let out = false;
  if (B) for (const f in BOOST_FX) if (B[f] && BOOST_FX[f][t]) out = BOOST_FX[f][t](ev, B[f]) || out;
  return out;
}
const guardId = key => (/^f\d+@\d+/.exec(key) || [])[0];   // 收尾：護身記的是收尾自己
const boostTail = def => Math.max(0, ...Object.keys(BOOST_FX).map(f => (def.bst && def.bst[f] && BOOST_FX[f].tail ? BOOST_FX[f].tail() : 0)));
function giveNear(p, at, g, v) {
  for (const q of alivePlayers()) {
    if (q === p || q.room !== p.room || Math.hypot(q.x - at.x, q.y - at.y) > CFG.CARD.giftR) continue;
    giveTo(q, p, g, v);
  }
}
// 給一個人（房主改他的角色；隊友的右鍵冷卻在他自己電腦，收到 gift 事件再改：OWN_FX）
function giveTo(q, p, g, v) { if (g === 'chain') (q.lent = q.lent || {})[p.slot] = (q.lent[p.slot] || 0) + 1; const txt = GIFTS[g].give(q, p, v); emitFx({ k: 'gift', g, v, s: q.slot, by: p.slot, txt, x: Math.round(q.x), y: Math.round(q.y) }); }
// 光球：掉在被打中的怪旁邊，走過去撿才回血
function dropOrbs(p, got, max = CFG.CARD.orbMax) {
  const K = CFG.CARD;
  for (const e of (got || []).slice(0, max)) {
    if (W.orbs.filter(o => o.rm === p.room).length >= K.orbCap) break;
    const a = Math.random() * 6.28;
    W.orbs.push(Object.assign({ id: nid(), slot: p.slot, rm: p.room, t: 0 }, clampTo(fightRoom(), e.x + Math.cos(a) * e.r, e.y + Math.sin(a) * e.r, 20)));
  }
}
function healBy(q, v, by, from) {   // from：從哪裡吸來的（嗜血杯），畫面改成血飛回來
  v = Math.min(q.maxhp - q.hp, v);
  if (v <= 0) return 0;
  q.hp += v; altHeal(q, v, by); if (W.stats[by]) W.stats[by].heal += v;   // 結算算在驅魔神官身上
  emitFx(from ? { k: 'cupsip', s: q.slot, v: Math.round(v), x0: Math.round(from.x), y0: Math.round(from.y) } : { k: 'heal', s: q.slot, v: Math.round(v), x: Math.round(q.x), y: Math.round(q.y) });
  return v;
}
// 撿光球（房主算）
function updateStones(dt) {
  for (const s of W.stones) {
    s.t += dt;
    if (!s.up && s.t >= 0) { s.up = 1; emitFx({ k: 'stone', x: Math.round(s.x), y: Math.round(s.y), rm: s.rm }); }
  }
  W.stones = W.stones.filter(s => s.t < s.life);
}
function updateOrbs(dt) {
  const K = CFG.CARD;
  for (const o of W.orbs) {
    o.t += dt;
    if (o.t > K.orbLife) { o.done = true; continue; }
    const q = alivePlayers().find(q => q.room === o.rm && q.hp < q.maxhp && Math.hypot(q.x - o.x, q.y - o.y) < K.orbPick + q.r);
    if (q) { o.done = true; healBy(q, K.orbHeal, o.slot); emitFx({ k: 'orb', s: q.slot, x: Math.round(o.x), y: Math.round(o.y) }); }
  }
  W.orbs = W.orbs.filter(o => !o.done);
}
// 連擊用掉時多打的傷害（cb＝用掉幾層；隊友送來的也照上限算）
const nearOrbs = (p, r) => W.orbs.filter(o => o.rm === p.room && Math.hypot(o.x - p.x, o.y - p.y) <= r);
const chainDmg = cb => Math.min(CFG.CARD.chainMax, Math.max(0, +cb || 0)) * CFG.CARD.chainDmg;
// 隊友接力給的連擊用掉了：多打的那幾點算給的人幫隊友多打的（lent：{ 誰: 給了幾層 }）
function lentPay(p, cb, got) {
  let left = Math.min(CFG.CARD.chainMax, Math.max(0, +cb || 0)); if (!left || !p.lent) return;
  const n = got.filter(e => !e.dummy).length;
  for (const s in p.lent) { const k = Math.min(left, p.lent[s]); left -= k; if (W.stats[s]) W.stats[s].assist += chainDmg(k) * dmgUp(p.slot) * n; }
  p.lent = null;
}
// 牌上顯示的傷害，要跟 hitEnemy 實際扣的一樣（易傷看目標，不算）
//   p 持有者；next 下一張（才算連擊、甲擊）；L 這排招式（沒給照 p 現在的左鍵排）：重箭要看是不是這串最後一張，不在排裡的（備用、三選一）算沒有
//   why：給的話把多出來的部分一條條放進去（牌上寫原因，不然數字跟說明對不起來）
function realDmg(c, p, next, why, ch, L = p ? deckOf(p.slot) : []) {
  let d = cardDef(c, p ? p.char : ch);
  if (hasFx(d, 'heavyshot') && L.some(x => x.u === c.u) && runEnd(L, c, rowRule(p ? p.slot : 0))) { d = heavyDef(d); if (why) why.push(`這串最後一張 ×${CFG.CARD.heavyMul}`); }
  if (!p) return d.dmg;
  const ev = { p, def: d, add: 0, why };
  if (next) runFx(d, 'show', ev);
  const str = p.str > 0 ? p.str * S.str.per : 0;
  if (why && str) why.push(`力量 +${str}`);
  const up = dmgUp(p.slot), v = d.dmg + ev.add + str;
  return up === 1 ? v : Math.round(v * up);
}
// 力量：所有給力量的地方都走 giveStr。每次拿到的層數各自計時（strL：[{ n, t }]），到時間只扣那一次的；
//   p.str＝加總、p.strT＝最早掉的那一次還剩幾秒（同步、畫倒數條用）、strBy＝最近一次給的人
function giveStr(p, n, by) {
  if (!(n > 0)) return;
  (p.strL = p.strL || []).push({ n, t: S.str.dur }); p.strBy = by; syncStr(p);
  if (W.stats[by]) W.stats[by].status.str += n;
}
function syncStr(p) {
  p.str = p.strL.reduce((a, L) => a + L.n, 0); p.strT = p.strL.length ? Math.min(...p.strL.map(L => L.t)) : 0;
  if (!p.str) p.strBy = 0;
}

// ---------- 套用玩家的招（房主） ----------
// m = { k: 'hit', key, ids, a, cb? } | { k: 'lob', key, tx, ty, cb? }（cb：這一刀用掉幾層連擊） | { k: 'play', key } | { k: 'boost', f, key, … }（強化：BOOST_FX） | { k: 'detonate' } | { k: 'roar' }（衝撞停下的戰吼） | { k: 'repair' } | { k: 'dash' }
//   | { k: 'door', d, x, y } | { k: 'crack', x, y, ram 騎士衝撞、key＋a 射出去的 } | { k: 'down', x, y }（走進門、打開裂牆、跳進往下一層的洞；帶著自己電腦上的位置）
const posOf = (p, m) => (m && Number.isFinite(m.x) && Number.isFinite(m.y) ? { x: m.x, y: m.y } : p);
const srcOf = key => { key = String(key); if (/^rmb/.test(key)) return 'r'; const x = /^e?[fd]\d+@(\d+)/.exec(key); return x ? 'f' + x[1] : ''; };   // 這一下是右鍵（r）、第幾次收尾（f12），其他空的
const ACT_APPLY = {
  hit(p, m) {
    const def = moveDef(p, m.key);
    if (!def || !Array.isArray(m.ids)) return;
    const a = +m.a || 0, sp = (def.fin || def.duo || def.alt) && Array.isArray(m.o) ? { x: +m.o[0] || 0, y: +m.o[1] || 0 } : p, o = dist(sp, p) < 900 ? sp : p;   // 收尾打在這串最後一下打中的地方
    // 突進斬從背後看是從起點砍過來的：骷髏盾兵照起點判斷擋不擋
    const from = def.dist && !def.push && !def.spot ? { x: p.x - Math.cos(a) * def.dist, y: p.y - Math.sin(a) * def.dist } : p;
    const main = !/\.[pq]/.test(m.key), got = oneBoss(m.ids.slice(0, 30).map(enemyById).filter(e => e && dist(e, o) <= (def.range || def.dist || 100) + e.r + 160));   // 太遠的不算（隊友畫面和房主差太多）
    if (!got.length) return;
    lentPay(p, m.cb, got);
    const ev = { p, def, at: o, got, bonus: 0 };
    if (main) runFx(def, 'bonus', ev);   // 扣血前加的傷害（甲擊）
    // nk：擊退等整招打完（強化的再一次、裂地；ACT_APPLY.kb）
    const extra = chainDmg(m.cb) + ev.bonus + (main ? altPay(p, def, got.length) : 0), arm = p.armor; let most = 0, pois = 0;
    for (const e of got) {
      const { v, k, all } = finHurt(p, e, () => hitEnemy(e, def.dmg + extra, p.slot, Object.assign({ from, src: srcOf(m.key) }, def, extra ? { big: 1 } : null, def.push ? { kbA: a } : null, m.nk ? { kb: 0 } : null, def.fin === 'B' && e === got[got.length - 1] ? { finLast: 1 } : null)));
      most = Math.max(most, all); pois = Math.max(pois, k);
      if (def.fin && v) { finStat(p.slot, def.fin, v); ultNote(p, v); }
      if (def.still && v) altNote(p.slot, 'trait', v * def.still);   // 站定多打的
      if (def.fin && k) finStat(p.slot, 'tox', all - v);   // 收尾加的毒，照引爆每層算
      if ((def.fin || def.duo) && !e.dummy) duoNote(p, String(m.key), def, v, k);
      if (def.three && v) finStat(p.slot, 'tri', v); if (def.three && k) finStat(p.slot, 'tritox', all - v);
      if (def.duo && v) finStat(p.slot, 'duo', v); if (def.duo && k) finStat(p.slot, 'duotox', all - v);
      if (def.wallDmg && isBoss(e)) slamHit(e, def.wallDmg, 0, p.slot);
      dazeBy(e, def, p.slot); finUnite(e, def, p.slot, v);
    }
    if (String(m.key).startsWith('rmb')) rmbHitNote(p, m.key, got);
    if (p.redArrow && /^s?c.*&/.test(m.key)) { const k = p.redArrow; p.redArrow = ''; rmbRed(p, k, nearOf(p, got)); }   // 滾完那一箭打中：帶紅的砸在這裡
    if (String(m.key).startsWith('rmb') && def.reap && got.some(e => e.dead)) { p.cd = 0; emitFx({ k: 'reap', s: p.slot, x: Math.round(p.x), y: Math.round(p.y) }); }
    if (main) runFx(def, 'host', ev);
    runBoost(def, 'host', { p, def, key: String(m.key), got });
    if (!def.fin) finGain(p, +m.f || 0, most, pois, p.armor - arm);
  },
  ult: (p, m) => ultApply(p, m),   // 專屬大招（ult.js）
  alt(p, m) { if (Object.prototype.hasOwnProperty.call(ALT_ACT, m.f)) ALT_ACT[m.f](p, m); },   // 3／7／9 級的新打法（alt.js）
  duo: (p, m) => duoApply(p, m),   // 雙色收尾（finish.js）
  // 整招（強化的再一次、裂地）打完才擊退（hits：[[怪, 代號, 方向]]）
  kb(p, m) {
    if (!Array.isArray(m.hits)) return;
    for (const [id, key, a] of m.hits.slice(0, 30)) {
      const def = moveDef(p, key), e = enemyById(id);
      if (!def || !def.kb || !e || isBoss(e) || e.dead) continue;
      knockBack(e, def.kb, p, def.push ? +a || 0 : null);
    }
  },
  lob(p, m) {
    const L = moveDef(p, m.key);
    if (!L || !SHAPE_SIM[L.shape].thrown) return;
    const tx = +m.tx || p.x, ty = +m.ty || p.y, d = Math.hypot(tx - p.x, ty - p.y), k = d > L.range ? L.range / d : 1;
    const at = lobLand(p, p.x + (tx - p.x) * k, p.y + (ty - p.y) * k);
    W.lobs.push({ id: nid(), slot: p.slot, key: m.key, cb: +m.cb || 0, f: +m.f || 0, x0: p.x, y0: p.y, x1: at.x, y1: at.y, t: 0, dur: L.fly, fz: L.fuse || 0 });   // fz：埋設，落地後幾秒才炸
  },
  drop(p, m) {
    const e = enemyById(p.hold);
    if (!e || !e.held || e.held.by !== p.slot || e.held.pin) return;
    const hk = e.held.key; p.hold = null; e.held = null;
    Object.assign(e, clampTo(e.dummy ? Run.rooms[e.room] : fightRoom(), +m.x || e.x, +m.y || e.y, e.r));
    setStun(e, 0.6); e.st = 'move'; e.t = 0; rmbRed(p, hk, { x: e.x, y: e.y });
  },
  // 鏟起：小怪卡在鏟子上（e.held），王、精英插進去（e.held.pin）；p.hold 記著鏟到誰（受傷減免、拋的時候找牠）
  scoop(p, m) {
    const R0 = moveDef(p, m.key), e = enemyById(m.id);
    if (!R0 || R0.kind !== 'scoop' || !e || e.dead || e.held || dist(e, p) > R0.reach + e.r + p.r + 60) return;
    p.hold = e.id;
    if (R0.bst && R0.bst.guard) p.armor = Math.min(S.armor.max, p.armor + R0.bst.guard);   // 護身（強化）
    e.held = { by: p.slot, key: m.key, t: 0, life: R0.hold + 0.5, pin: isBoss(e) || isElite(e) || braced(e) ? 1 : 0 };   // 王、精英、有甲或被骨鈴罩著的拿不起來：插進去撬
    if (e.held.pin) return;
    e.kx = e.ky = 0; e.slam = null;
    hitEnemy(e, R0.dmg, p.slot, { ignoreShield: 1, stun: R0.hold + 0.5, keep: 1, src: 'r', bst: R0.bst });
  },
  fling(p, m) {
    const R0 = moveDef(p, m.key), e = enemyById(p.hold);
    p.hold = null;
    if (!R0 || !e || !e.held || e.held.by !== p.slot) return;
    const pin = e.held.pin;
    e.held = null;
    const a = Math.atan2((+m.ty || e.y) - p.y, (+m.tx || e.x) - p.x), B = R0.bst;
    if (pin) {
      if (m.soft) return;
      if (!B) { hitEnemy(e, R0.pryDmg, p.slot, { heavy: 1, ignoreShield: 1, src: 'r' }); bossDaze(e, R0.dz, p.slot, 'r'); emitFx({ k: 'wallslam', x: Math.round(e.x), y: Math.round(e.y) }); return; }
      rmbSmash(p, R0, e, { x: e.x, y: e.y }, null, null, a, 1); rmbRed(p, m.key, { x: e.x, y: e.y });
      return;
    }
    e.stun = e.stun0 = Math.max(0.4, foeStun(R0.wallStun * 0.5));
    hitEnemy(e, 0, p.slot, { from: p, kb: R0.kb * (B && B.fly ? CFG.BOOST.rmbFly : 1), kbA: a, wallDmg: R0.wallDmg, wallStun: R0.wallStun, pile: 1, ignoreShield: 1, src: 'r', bst: B });
    if (e.slam) e.slam.fling = 1; if (B && e.slam) e.slam.land = { key: m.key, a };
  },
  // 結束這局（Esc 選單）：只有房主能按（slot 1 是房主）
  quit(p) { if (p.slot === 1) endFight(false, 1); },
  // 紅水瓶：滿血不喝（不浪費）
  potion(p) {
    if (!(Run.potions[p.slot] > 0) || p.hp >= p.maxhp || hasRelic(p.slot, 'cup')) return;   // 嗜血杯（遺物）：不能喝
    Run.potions[p.slot]--;
    healBy(p, p.maxhp * CFG.RUN.potion.heal, -1);
    Run.changed();
  },
  // 聖域：砸的地方留一片光（只能在打架那間裡面）
  // 翻了哪張牌（統計：每種牌翻到幾次）
  play(p, m) {
    const x = KEY_RE.exec(String(m.key)), c = x && findCard(p.slot, +x[1]);
    if (c && CARDS[c.id]) { const P = W.stats[p.slot].played; P[c.id] = (P[c.id] || 0) + 1; }
    const d = moveDef(p, String(m.key)); if (d && d.fin) { finStat(p.slot, d.fin); candleNote(p, String(m.key), d); if (d.three) W.stats[p.slot].fin.tris = (W.stats[p.slot].fin.tris || 0) + 1; duoNote(p, String(m.key), d); finMates(p, d.fin); ultGain(p, String(m.key)); powFin(p, String(m.key)); }
    if (d) taskPlay(p, String(m.key), d);
    if (d) runFx(d, 'played', { p, def: d });
    runBoost(d, 'played', { p, def: d, c: x ? x[1] : guardId(String(m.key)) });
  },
  // 強化要房主做的（吸引、擊飛）：照 BOOST_FX[f].apply；這招沒吃到這個強化就不收
  boost(p, m) {
    const def = moveDef(p, String(m.key)), F = Object.prototype.hasOwnProperty.call(BOOST_FX, m.f) && BOOST_FX[m.f], v = def && def.bst && def.bst[m.f];
    if (F && F.apply && v) F.apply(p, m, def, v);
  },
  // 牌的效果要房主做的（墓碑、挖坑、聖域、斬彈）：照 CARD_FX[f].apply；這張牌沒有這個效果就不收
  fx(p, m) {
    const def = moveDef(p, m.key), F = CARD_FX[m.f];
    if (!def || !F || !F.apply || !hasFx(def, m.f)) return;
    F.apply(p, m, def);
  },
  // 右鍵帶收尾的顏色用掉一次（統計）；紅：砸在右鍵打中的怪身上（rmbRedAt）；翻滾等下一箭打中才砸
  rcol(p, m) { const x = RMB_KEY.exec(String(m.key)), c = x && rmbColOk(p, x[2], x[3]), st = W.stats[p.slot]; if (c && st) { const F = st.fin = st.fin || { n: 0 }, U = F.rcol = F.rcol || { R: 0, B: 0, Y: 0 }; U[c]++; emitFx(rmbUse(p, c, moveDef(p, m.key))); } },
  rmbred(p, m) { const at = posOf(p, m), D = moveDef(p, m.key); if (!D) return; if (D.kind === 'roll') { p.redArrow = m.key; return; } if (Math.hypot(at.x - p.x, at.y - p.y) <= 200) rmbRed(p, m.key, rmbRedAt(p, m.key, at)); },
  detonate(p, m) {
    // 蓄爆（特性）：存的層數讓這次每層毒多打，用完歸零；吸引（強化）：範圍外 pull 內的怪也先拉過來再炸
    const key = (m && m.key) || 'rmb', D = moveDef(p, key), B = D.bst || {}, K = CFG.BOOST, add = (p.prime || 0) * CFG.CARD.primePer * charDmg(p.char), at = { x: Math.round(p.x), y: Math.round(p.y) };
    p.prime = 0;
    if (B.guard) p.armor = Math.min(S.armor.max, p.armor + B.guard);
    emitFx(Object.assign({ k: 'detonate', r: Math.round(D.r), rm: p.room }, at));
    if (!B.pull) { popAll(p, D, key, add); return; }
    for (const o of foesOf(p)) if (!isBoss(o) && !o.held && !(o.buried > 0) && dist(o, p) < D.r + B.pull + o.r) o.pull = { x: p.x, y: p.y, t: K.landPullT };
    emitFx(Object.assign({ k: 'pull', s: p.slot, r: Math.round(D.r + B.pull), t: K.landPullT }, at)); job(K.landPullT, () => popAll(p, D, key, add));
  },
  // 右鍵結束的地方照右鍵排的強化炸（掘墓人以外；rmbBurst）
  burst(p, m) {
    const R0 = moveDef(p, m.key), at = posOf(p, m);
    if (!R0 || !R0.bst || !CFG.BOOST.burst.dmg[R0.kind] || Math.hypot(at.x - p.x, at.y - p.y) > 200) return;
    rmbBurst(p, R0, at, +m.a || 0);
  },
  dash() {},
  fang: (p, m) => fangGo(p, m),
  web: (p, m) => webTear(p, m),   // 衝破一張網（queen.js）
  // 衝撞自己撞到牆、柱子、墓碑：震一圈，撞到的墓碑碎掉
  quake(p, m) {
    const D = moveDef(p, m.key || 'rmb'), at = posOf(p, m);
    if (!D) return;
    if (!D.quakeR || Math.hypot(at.x - p.x, at.y - p.y) > 200) return;
    emitFx({ k: 'quake', x: Math.round(at.x), y: Math.round(at.y), r: D.quakeR, rm: p.room }); rmbWide(p, m.key, at, D.quakeR); lampArea(p, at, D.quakeR);
    for (const e of foesOf(p)) if (dist(e, at) <= D.quakeR + e.r) { if (D.kind === 'leap') rmbHitNote(p, m.key, [e]); hitEnemy(e, D.quakeDmg, p.slot, { stun: D.quakeStun, heavy: 1, ignoreShield: 1 }); if (D.kind === 'leap') dazeBy(e, D, p.slot); }
    const broke = W.stones.filter(s => s.rm === p.room && Math.hypot(s.x - at.x, s.y - at.y) < s.r + p.r + 20);
    for (const s of broke) emitFx({ k: 'stone', x: Math.round(s.x), y: Math.round(s.y), rm: s.rm });
    W.stones = W.stones.filter(s => !broke.includes(s));
  },
  // 祈禱：照房主這邊的光球算
  repair(p, m) {
    const R0 = moveDef(p, m.key || 'rmb');
    if (!R0 || R0.kind !== 'repair') return;
    const got = nearOrbs(p, R0.pull);
    if (!got.length) return;
    rmbWide(p, m.key, p, R0.pull);
    for (const o of got) o.done = true;
    W.orbs = W.orbs.filter(o => !o.done);
    emitFx({ k: 'repair', s: p.slot, n: got.length, x: Math.round(p.x), y: Math.round(p.y), r: R0.r, rm: p.room, from: got.slice(0, 12).map(o => [Math.round(o.x), Math.round(o.y)]) });
    const inR = alivePlayers().filter(q => q.room === p.room && dist(q, p) <= R0.r), each = Math.max(1, Math.round(got.length * prayPer(R0) / inR.length));   // 血由圈裡的人平分（護甲每人都拿）
    for (const q of inR) { healBy(q, each, p.slot); if (R0.armorPer) q.armor = Math.min(S.armor.max, q.armor + got.length * R0.armorPer); }
  },
  roar(p) {
    const R0 = moveDef(p, 'rmb').roar;
    if (!R0) return;
    const r = R0.r;
    emitFx({ k: 'roar', s: p.slot, x: Math.round(p.x), y: Math.round(p.y), r: Math.round(r), rm: p.room });
    giveStr(p, R0.str, p.slot); p.armor = Math.min(S.armor.max, p.armor + R0.armor);   // 只給自己，隊友拿不到
    for (const e of foesOf(p)) if (dist(e, p) <= r) { e.taunt = R0.taunt; e.tauntBy = p.slot; }
  },
  // 走過門：只有自己過去；那間還沒打完、又有人在別間打架 → 進不去
  door(p, m) {
    const room = roomOf(p);
    if (p.go || owesPick(p.slot) || !roomCalm(room) || !openDoors(room).includes(m.d) || W.t - (p.enterT || 0) < 1) return;
    const at = posOf(p, m), to = Run.rooms[room.doors[m.d]];
    if (outBy(room, at, m.d) < CFG.RUN.hall - 20) return;
    if (!canEnter(to)) { emitFx({ k: 'busy', s: p.slot }); return; }
    p.x = at.x; p.y = at.y;
    enterRoom(p, to.id, m.d, true);
  },
  crack(p, m) {
    const room = roomOf(p);
    if (!room || !room.hidden || room.revealed) return;
    const dp = crackPos(room), at = posOf(p, m);
    if (m.key != null) { const def = moveDef(p, m.key); if (def && def.shot && dist(at, p) < 300 && shotCrack(room, at, def, +m.a || 0)) openCrack(room); return; }   // 射的：照它飛的路再算一次
    if (!roomCalm(room) && !(m.ram && rmbDef(p).kind === 'ram')) return;   // 近身揮刀打完才開；騎士衝撞打架中也開
    if (Math.hypot(at.x - dp.x, at.y - dp.y) <= CFG.RUN.crackR + 120) openCrack(room);
  },
  // 跳進往下一層的洞：全隊倒數一起往下（換層大家都要走）
  down(p, m) {
    const room = roomOf(p);
    if (p.go || owesPick(p.slot) || !room || !room.stairs || dist(posOf(p, m), roomMid(room)) >= 120) return;
    const team = W.players.filter(q => !q.gone), t = team.length > 1 ? CFG.RUN.doorWait : CFG.RUN.soloWait;   // 一個人玩不用等隊友
    for (const q of team) { q.go = null; startTravel(q, 'down', null, t); }
  },
};
// 只有人在打架那間才算的招（打中、引爆）：剛走出去的那台電腦可能還送過來
//   丟出去的（lob）不在這裡：哪間都丟得出去，飛到牆就停（lobLand），落在打架那間裡面才打得到怪
const FIGHT_ACTS = new Set(['alt', 'fang', 'web', 'hit', 'kb', 'detonate', 'rmbred', 'fx', 'quake', 'scoop', 'drop', 'burst']);
function applyAct(p, m) {
  if (!p || p.down || p.gone || W.mode !== 'fight' || !m || !ACT_APPLY[m.k]) return;
  if (FIGHT_ACTS.has(m.k) && p.room !== W.room && !dummiesIn(p.room).length) return;   // 起點房間打木樁也算
  ACT_APPLY[m.k](p, m);
}
const report = (p, m) => (W.report ? W.report(p, m) : applyAct(p, m));

// ---------- 固定步長 ----------
// 把實際經過的時間切成固定的一步一步（CFG.SIM.step）跑 step(dt)；回傳跑了幾步。
//   為什麼：每台電腦畫面快慢不同（30／60／144Hz、掉幀），用每幀的時間直接算，移動、碰撞、出招時機都會差一點；
//   固定步長之後同樣的操作在每台電腦算出一樣的結果，node 測試（每步 1/60）跑的也就是遊戲裡跑的
function runSteps(clock, real, maxLag, step) {
  const S0 = CFG.SIM.step;
  clock.acc = Math.min((clock.acc || 0) + Math.max(0, real), maxLag);
  let n = 0;
  while (clock.acc >= S0 - 1e-9) { clock.acc -= S0; step(S0); n++; }
  return n;
}

// ---------- 改到「別台電腦在算的玩家」 ----------
// 每個玩家的角色在自己電腦算（位置、牌堆、招式）。房主改到它（推開、換房間排位置、被打換牌）時：
//   房主改自己那份＋發事件；那個玩家的電腦收到「關於自己的」事件，照這張表改自己那份。單人、房主自己的角色不會收到這種事件（房主那份就是本人）。
const OWN_FX = {
  tally(p, ev) { Run.tally[ev.id] = Math.max(Run.tally[ev.id] || 0, ev.n); },   // 地窖的任務又做到一次：不等 Run 廣播（cellar.js）
  smash(p, ev) { const r = Run.rooms[ev.rm]; if (r && !(r.broke || []).includes(ev.i)) (r.broke = r.broke || []).push(ev.i); },   // 不等 Run 廣播：我這邊走路馬上不被擋
  push(p, ev) { if (ev.s === p.slot) { p.kx += ev.vx; p.ky += ev.vy; } },
  enter(p, ev) {
    if (ev.s === p.slot && ev.walk) { p.room = ev.id; p.chain = 0; p.nock = 0; p.load = 0; p.recast = null; p.askT = 0.5; return; }
    const at = ev.ps && ev.ps[p.slot];
    if (at) p.room = ev.id;
    if (!at) return;
    [p.x, p.y] = at; p.act = null; p.later = []; p.kx = p.ky = 0; p.inv = Math.max(p.inv, 1); p.askT = 1; p.chain = 0; p.nock = 0; p.load = 0;
  },
  hurt(p, ev) { if (ev.s === p.slot && !ev.dot) onMyHurt(p); },
  ultstop(p, ev) { if (ev.s === p.slot) p.halt = CFG.ULT.stop; },   // 我的大招打中了
  reap(p, ev) { if (ev.s === p.slot) p.cd = 0; },
  mate(p, ev) { if (ev.s === p.slot) p.mateC = { c: ev.c, t: CFG.FINISH.mate }; },   // 隊友放了收尾（合葬）
  counter(p, ev) { if (ev.s === p.slot && p.act && p.act.kind === 'stance') p.act.hit = 1; },
  // 隊友給我的東西裡，在我自己電腦算的（連擊）
  gift(p, ev) { if (ev.s === p.slot && GIFTS[ev.g] && GIFTS[ev.g].own) GIFTS[ev.g].give(p, playerBySlot(ev.by) || p, ev.v); },
};
function applyOwnFx(p, ev) { if (p && OWN_FX[ev.k]) OWN_FX[ev.k](p, ev); }

// ---------- 自己的角色：移動、衝刺、翻牌出招（在自己的電腦算） ----------
// inp = { mx, my, dash, lmb（按住）, lmbP（這幀按下）, rmb（這幀按下）, potion（這幀按下 Q）, aim, ax, ay（準星的世界座標） }
// 要出重招了：開始蓄力，或下一張出手要 CFG.AI.hop.slow 秒以上 → p.brew＝第幾次（0＝沒有）。怪看到會往後跳（enemies.js hopBack）；送給房主。收尾、右鍵、衝刺不算
function brewing(p) {
  const act = p.act && p.act.kind === 'hold' && !p.act.due ? p.act : null, nx = p.pile[0], K = p.brewK || (p.brewK = { n: 0 });
  if (!nx || nx !== K.nx) { const c = peekCards(p, 1)[0], d = c && c.key && moveDef(p, c.key); K.nx = p.pile[0]; K.slow = !!d && (d.hitAt || 0) >= CFG.AI.hop.slow; if (K.slow) K.n++; }
  if (act !== K.act) { K.act = act; if (act) K.n++; }
  p.brew = act || K.slow ? K.n : 0;
}
function stepPlayer(p, inp, dt) {
  const P = CFG.PLAYER, D = P.dash, C = CHARS[p.char];
  if (p.halt > 0) { p.halt -= dt; if (p.act && p.act.kind === 'ult') return; }   // 多人：大招打中，自己的動作停一下（單人整個世界停，main.js）
  const dashing = p.dashT > 0;
  p.dashCd = Math.max(0, p.dashCd - dt); p.dashT = Math.max(0, p.dashT - dt); p.rushT = Math.max(0, (p.rushT || 0) - dt); p.dInv = Math.max(0, p.dInv - dt);
  p.cd = Math.max(0, p.cd - dt); p.askT = Math.max(0, p.askT - dt);
  // 按鍵緩衝：揮砍中、冷卻快好時按的鍵先記住，能出的時候馬上出
  const B = P.buffer;
  if (inp.potion && !p.down && hasRelic(p.slot, 'cup')) emitLocal({ k: 'nopot', s: p.slot });   // 嗜血杯：鎖住的水瓶抖一下
  else if (inp.potion && !p.down) report(p, { k: 'potion' });   // 紅水瓶在房主那邊（瓶數是 Run 的）
  p.bufL = inp.lmbP ? B : Math.max(0, (p.bufL || 0) - dt);
  p.bufR = inp.rmb ? B : Math.max(0, (p.bufR || 0) - dt);
  if (inp.pow && powCan(p)) report(p, { k: 'pow' }); powMine(p);
  p.bufU = inp.ult && ultFull(p) ? 1 : Math.max(0, (p.bufU || 0) - dt); p.ultWait = Math.max(0, (p.ultWait || 0) - dt);
  p.bufD = inp.dash ? B : Math.max(0, (p.bufD || 0) - dt);
  p.bufC = dashing && p.dashT <= 0 ? B : Math.max(0, (p.bufC || 0) - dt);   // 追身（特性）：衝完自動出牌組裡有追身的牌
  if (dashing && p.dashT <= 0 && hasRelic(p.slot, 'fang') && !p.down) report(p, { k: 'fang', x: Math.round(p.x), y: Math.round(p.y), a: +p.dashA.toFixed(3) });   // 巨蟲牙（遺物）
  if (p.altD) altDashStep(p, p.dashT <= 0);   // 新衝刺（alt.js）
  if (p.down || p.gone) { p.altD = null; p.vx = p.vy = p.kx = p.ky = 0; p.act = null; p.later = []; p.finQ = []; p.seal = []; p.dashing = 0; p.rmbC = null; resetPile(p, '倒地'); return; }
  // 換房間、清完房間才回到第一張（連擊這類存起來的不歸零）；打架中停多久都接著打：躲一次招不能讓湊到一半的串白湊
  { const at = p.room, calm = roomCalm(roomOf(p)); if (at !== p.pileRm || (calm && !p.pileCalm)) { resetPile(p); p.rmbC = null; if (at !== p.pileRm) p.seal = []; } p.pileRm = at; p.pileCalm = calm; }
  p.rollT = Math.max(0, (p.rollT || 0) - dt);
  if (p.recast) {
    const rc = p.recast, held = rc.scoop && enemyById(rc.scoop);
    rc.t -= dt;
    if (rc.scoop && (!held || held.dead || (rc.t < rc.hold0 - 0.6 && !held.held))) p.recast = null;   // 怪死了，或房主沒讓鏟起（別人先鏟走）
    else if (rc.scoop && rc.boss && dist(p, W.viewPos(held)) > rmbDef(p).pinR) fling(p, true);   // 走離王太遠：鏟子拔出來
    else if (rc.scoop && rc.t <= 0) fling(p);
    else if (rc.t <= 0 || rc.rm !== p.room) p.recast = null;
  }
  if (!(p.act && p.act.lockAim)) p.aim = inp.aim;
  p.aimX = inp.ax; p.aimY = inp.ay;
  let mx = inp.mx, my = inp.my; const l = Math.hypot(mx, my);
  if (l > 1) { mx /= l; my /= l; }
  // 衝刺：可以取消揮砍（突進斬中不行）；蓄力中衝刺不會中斷蓄力
  if (p.bufD > 0 && p.dashCd <= 0 && !(p.act && (p.act.lockAim || p.act.kind === 'ult'))) {
    if (p.act && p.act.due && !p.act.done && p.act.kind !== 'hold') p.finQ = [...(p.finQ || []), p.act.due];   // 收尾還沒打出去就衝刺：衝完再放
    if (!(p.act && p.act.kind === 'hold')) p.act = null;
    if (hasRelic(p.slot, 'quick')) finQuick(p);   // 急收（遺物）
    // 閃身（遺物）：跳過下一張
    if (hasRelic(p.slot, 'sidestep')) { skipCard(p); emitLocal({ k: 'skip', s: p.slot, x: Math.round(p.x), y: Math.round(p.y) }); }
    p.bufD = 0; p.hitStop = 0;
    const A0 = altOf(p, 'dash') || {}, T0 = A0.time || D.time, rush = passiveOf(p).rush; if (rush) p.rushT = T0 + rush[0];   // 竊影者（被動）：衝刺完一小段時間出招加快
    p.dashT = T0; p.dashV = A0.speed || D.speed; p.dashCd = dashCdOf(p.slot); p.dInv = A0.inv || D.inv;   // 疾風、石衣（遺物）改衝刺冷卻
    p.dashA = l > 0.1 ? Math.atan2(my, mx) : p.aim; if (A0.name) altDashGo(p, A0);
  }
  if (p.act && p.act.kind === 'hold') p.act.held = !!inp.lmb;
  // 左鍵冷卻（大招）：從這一招出完才開始算，衝刺中也照算
  const free = (!p.act || (p.act.kind === 'card' && p.act.t >= (p.act.cancel || p.act.def.cancel) && !p.hitStop));
  if (free) p.lcd = Math.max(0, (p.lcd || 0) - dt);
  if (inp.rmb && p.seal && p.seal.length) finRelease(p);   // 封棺（遺物）：按右鍵把存著的收尾全放掉，放完才輪到右鍵、左鍵
  const fin = finReady(p, dt), out = !!p.finQ && p.finQ.some(D => D.out);
  if (out && p.bufR > 0) p.bufR = B;
  if (p.dashT <= 0) {
    if (p.bufU > 0 && ultFull(p) && !(p.ultWait > 0) && (free || breathing(p)) && ultCan(p)) { p.bufU = 0; startUlt(p); }
    else if (fin && free && finStart(p, fin)) ;
    else if (out) ;
    else if (p.bufR > 0 && (p.cd <= 0 || p.recast) && (free || breathing(p))) { p.bufR = 0; startRmb(p, mx, my); }
    else if ((inp.lmb || p.bufL > 0) && free && !(p.lcd > 0)) { p.bufL = 0; startCard(p); }
    else if (p.bufC > 0 && free && chaseCard(p)) p.bufC = 0;
  }
  // 打中的停頓：招式的時間和往前踏都停一下
  const stop = p.hitStop > 0;
  if (stop) p.hitStop = Math.max(0, p.hitStop - dt);
  if (p.act) stepAct(p, stop ? 0 : dt);
  stepLater(p, stop ? 0 : dt);
  // 速度：衝刺 > 招式自帶的位移（突進斬）> 走路（出招時走路變慢）
  let vx, vy;
  if (p.dashT > 0) {
    vx = Math.cos(p.dashA) * p.dashV; vy = Math.sin(p.dashA) * p.dashV;
  }
  else if (p.act && p.act.moveT && p.act.t < p.act.moveT) { const k = stop ? 0 : 1; vx = p.act.vx * k; vy = p.act.vy * k; }
  else { const sp = rooted(p) ? 0 : C.speed * (1 + relicStats(p.slot).speed) * (p.act ? actWalk(p) : 1) * (webOn(p) ? WEB.slow : 1); vx = mx * sp; vy = my * sp; }   // 盜墓遊俠（被動）出招不減速；祈禱、架勢、硬直時不能動
  p.vx = vx; p.vy = vy; altStill(p, dt); p.mv = [vx, vy];   // mv：怪拿來猜你會走到哪；送給房主
  brewing(p);
  p.dashing = p.dashT > 0 || (p.act && p.act.lockAim && p.act.kind !== 'leap' && !p.act.def.fin && p.act.t < p.act.moveT) ? 1 : 0;   // 正在衝（衝刺、衝過去的右鍵；跳劈、收尾不算，它們自己畫）：只拿來畫，送給別人（net.js）
  p.stance = p.act && p.act.kind === 'stance' ? 1 : 0;   // 架勢：送給房主（net.js 的 in），被打到時房主才知道要反擊
  p.charging = p.act && p.act.kind === 'hold' ? 1 : 0;   // 蓄力中：一樣送給房主（葬劍士的被動）
  const x0 = p.x, y0 = p.y;
  moveIn(p, p.x + (vx + p.kx) * dt, p.y + (vy + p.ky) * dt);
  pushOutOfPillars(p); if (p.dashT > 0 || !(p.act && p.act.moveT && p.act.t < p.act.moveT)) slipBy(p, x0, y0, vx * dt, vy * dt);
  if (p.dashT > 0 && W.webs.length) webDash(p);
  const act = p.act;
  if (act && act.quake && act.t > 0.03 && act.t < act.dur && Math.hypot(p.x - x0, p.y - y0) < Math.hypot(vx, vy) * dt * 0.5) {
    act.t = act.dur; report(p, { k: 'quake', key: act.key, x: Math.round(p.x + Math.cos(act.a) * p.r), y: Math.round(p.y + Math.sin(act.a) * p.r) });
  }
  if (!(p.act && p.act.lockAim) && p.dashT <= 0) pushOutOfEnemies(p);
  const k = decay(0.003, dt); p.kx *= k; p.ky *= k;
  askRoom(p);
}

// 能走到的範圍：自己這間那一格＋開著的門外那段空隙；隔壁進得去才能走到底、踏進隔壁一點（踏進去就請房主換房間）
//   範圍裡面真正能踩的地方照格子（terrain.js：房型的地板、通路），moveIn 最後把人推出石頭
function walkBoxes(p) {
  const r = p.r, room = roomOf(p), O = roomOrg(room), B = [[r, r, A.w - r, A.h - r]];
  if (room && roomCalm(room)) {
    const H = CFG.RUN.hall;
    for (const d of openDoors(room)) {
      const deep = canEnter(Run.rooms[room.doors[d]]) && !owesPick(p.slot) ? H + 3 * r : H - r;
      if (d === 'e') B.push([A.w - r - 1, 0, A.w + deep, A.h]);
      else if (d === 'w') B.push([-deep, 0, r + 1, A.h]);
      else if (d === 's') B.push([0, A.h - r - 1, A.w, A.h + deep]);
      else B.push([0, -deep, A.w, r + 1]);
    }
  }
  return B.map(b => [b[0] + O.x, b[1] + O.y, b[2] + O.x, b[3] + O.y]);
}
function moveIn(p, nx, ny) {
  const B = walkBoxes(p), at = (x, y) => B.find(b => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]);
  let b = at(p.x, p.y);
  // 不在範圍裡：夾回最近的那個（門關了只剩房間：推回房間；推出石頭時多出走道盡頭一點：留在走道，不是拉回房間）
  if (!b) { const off = q => Math.hypot(p.x - clamp(p.x, q[0], q[2]), p.y - clamp(p.y, q[1], q[3])); b = B.reduce((m, q) => off(q) < off(m) ? q : m); p.x = clamp(p.x, b[0], b[2]); p.y = clamp(p.y, b[1], b[3]); }
  p.x = at(nx, p.y) ? nx : clamp(nx, b[0], b[2]);
  b = at(p.x, p.y) || b;
  p.y = at(p.x, ny) ? ny : clamp(ny, b[1], b[3]);
  if (!pushOffRock(p, p.r) && roomOf(p)) Object.assign(p, nearestFloor(roomOf(p), p.x, p.y, p.r, B));
}

// 走路、衝刺正面頂到石頭角或柱子：往旁邊挪 SLIP 以內就能再往前走 40，就往那邊滑（這一步沒走完的份）；真的牆照停
const SLIP = 40;
function slipBy(p, x0, y0, dx, dy) {
  const L = Math.hypot(dx, dy), left = L - Math.hypot(p.x - x0, p.y - y0); if (L < 0.01 || left < L * 0.5) return;
  const ux = dx / L, uy = dy / L, B = walkBoxes(p), S = solids(p.room), r = p.r - 0.5;
  const free = (x, y) => B.some(b => x >= b[0] - 0.5 && x <= b[2] + 0.5 && y >= b[1] - 0.5 && y <= b[3] + 0.5) && !tileHit(x, y, r) && S.every(o => Math.hypot(x - o[0], y - o[1]) >= o[2] + r);
  let best = null;
  for (const g of [-1, 1]) for (let s = 1; s <= SLIP && (!best || s < best.s); s++) {
    const x = p.x - uy * s * g, y = p.y + ux * s * g; if (!free(x, y)) break;
    let ok = true; for (let q = 4; ok && q <= 40; q += 4) ok = free(x + ux * q, y + uy * q); if (ok) best = { s, g };
  }
  if (best) { const k = Math.min(left, best.s) * best.g; moveIn(p, p.x - uy * k, p.y + ux * k); pushOutOfPillars(p); }
}

// 平靜的房間：走過門 → 請房主換房間；站在往下一層的洞上 → 往下一層（每 0.5 秒最多問一次）
//   還有獎勵沒選、隔壁進不去：走到走道一半就提示
function askRoom(p) {
  const room = roomOf(p);
  if (p.askT > 0 || p.go || !roomCalm(room)) return;
  let m = null;
  const d = openDoors(room).find(d => outBy(room, p, d) > CFG.RUN.hall / 2);
  if (d) {
    if (owesPick(p.slot)) { p.askT = 0.5; emitLocal({ k: 'pickFirst', s: p.slot }); return; }
    if (!canEnter(Run.rooms[room.doors[d]])) { p.askT = 0.5; emitLocal({ k: 'busy', s: p.slot }); return; }
    if (outBy(room, p, d) > CFG.RUN.hall) m = { k: 'door', d };   // 帶著自己的位置（房主那邊的可能是舊的）
  }
  if (!m && room.stairs && dist(p, roomMid(room)) < 50) m = { k: 'down' };
  if (!m) return;
  p.askT = 0.5;
  if (owesPick(p.slot)) emitLocal({ k: 'pickFirst', s: p.slot });
  else report(p, Object.assign(m, { x: Math.round(p.x), y: Math.round(p.y) }));
}

// 角色不能穿過敵人（衝刺、突進斬可以）
function pushOutOfEnemies(p) {
  for (const e of foesOf(p)) {
    if (aloft(e)) continue;
    const v = W.viewPos(e), d = Math.hypot(p.x - v.x, p.y - v.y), R0 = p.r + e.r - 2;
    if (d < R0 && d > 0.01) { p.x = v.x + (p.x - v.x) / d * R0; p.y = v.y + (p.y - v.y) / d * R0; }
  }
}

// ---------- 一招（自己電腦）：翻一張打出去 ----------
//   下一張沒換色（peekCards 的 link）喘完馬上能出下一招，牌自己的「出完等」先欠著（p.owe）；換色、一輪打完才停，欠的一起等
const rooted = p => !!p.act && (p.act.root || (p.act.def && p.act.def.stiff && p.act.kind === 'card' && p.act.t >= p.act.dur - p.act.def.stiff));
// 翻一張、算在哪一串、該停多久（出招的時候、左右開弓）
function cardTurn(p) {
  const nx = drawCard(p);
  if (!nx || !nx.card) return null;
  const cd = ((moveDef(p, nx.key) || {}).cd || 0) + (p.owe || 0), stop = stopAfter(nx), pay = stop > 0;
  p.owe = pay ? 0 : cd; p.lcd = p.lcdMax = pay ? stop + cd : 0; p.lcdStop = stop; p.lcdWhy = nx.last && !nx.light ? 'lap' : cd > 0 ? 'cd' : 'gap'; p.cardF = finCard(p, nx.card.u, nx.lap);
  if (nx.lap !== p.finLap) { p.finLap = nx.lap; p.finPrev = ''; p.finTri = 0; }   // 換一輪：雙色收尾重新算
  const C = p.cstat; C.combos++; C.cards++; if (nx.last) C.laps++;
  return nx;
}
function startCard(p) { const nx = cardTurn(p); if (nx) startBeat(p, nx.key); }
// 左右開弓（遺物）：右鍵的動作照做，左鍵的下一張同時打出去（蓄力、架勢的不用準備，直接打）
function sideCard(p) {
  const nx = cardTurn(p), key = nx && nx.key, def = key && moveDef(p, key); if (!def) return;
  runFx(def, 'play', { p, def, key, a: p.aim, act: p.act || {}, o: p });
  report(p, { k: 'play', key }); runBoost(def, 'play', { p, def, key, a: p.aim });
  p.later.push({ t: def.hitAt, card: { kind: 'card', key, def, a: p.aim, f: p.cardF || 0 } });
  emitLocal({ k: 'act', s: p.slot, key: heldKey(p, key), a: +p.aim.toFixed(2), x: Math.round(p.x), y: Math.round(p.y) });
}
// 喘的時候：這一下打出去了、還沒到能出下一招（可以按右鍵）
const breathing = p => !!p.act && !!p.act.segs && p.act.done;
const prepFx = d => d && d.fx.find(f => CARD_FX[f] && CARD_FX[f].prep);
// 出這一下：有準備動作的（蓄力、架勢）先準備，準備完才打出去
function startBeat(p, key) {
  const def = moveDef(p, key), pf = prepFx(def);
  if (pf) {
    const P = CARD_FX[pf].prep;
    p.act = { kind: P.kind, pf, key, def, t: 0, dur: P.dur(def), a: p.aim, held: true, root: !!P.root };
    if (P.begin) P.begin(p, def);
    emitLocal({ k: 'prep', s: p.slot, m: p.act.kind, fin: def.fin, x: Math.round(p.x), y: Math.round(p.y) });
    return;
  }
  strikeBeat(p, key);
}
// 追身：牌組裡有追身的牌輪流出（不動左鍵的牌堆、不看左鍵冷卻；衝刺的冷卻就是它的冷卻）
function chaseCard(p) {
  const list = deckOf(p.slot).filter(c => hasFx(cardDef(c), 'chase'));
  if (!list.length) return false;
  const c = list[(p.chaseI || 0) % list.length];
  p.chaseI = (p.chaseI || 0) + 1; p.aim = p.dashA; p.cardF = 0;   // 不算在串裡
  strikeBeat(p, 'c' + c.u);
  return true;
}
// 準備結束 → 打出去（代號照準備的結果改：CARD_FX 的 prep.key）
function releaseCard(p) { const act = p.act, P = CARD_FX[act.pf].prep; if (act.due) finStrike(p, act.due, P.key(act)); else strikeBeat(p, P.key(act)); }   // due：收尾
// 開始這一下
//   at：收尾打在哪（不是從自己身上打出去）
function strikeBeat(p, key, at) {
  const def = moveDef(p, key);
  p.act = null;
  if (!def) return; if (key[0] === 'c') p.lastKey = key;   // 影子補砍的那一張（alt.js）
  const a = !at ? p.aim : at.a != null ? at.a : angTo(p, at), hitAt = def.hitAt;
  p.act = { kind: 'card', key, def, segs: [{ key, def }], t: 0, hitAt, cancel: hitAt + def.cancel - def.hitAt, dur: hitAt + def.dur - def.hitAt, a, done: false, o: at, f: def.fin ? 0 : p.cardF || 0, quick: 1 / (1 - (p.flow || 0)) }; p.flow = (def.bst && def.bst.flow) || 0;   // f：算在第幾次的串裡（finish.js）；quick：上一招的順手（強化）
  runFx(def, 'play', { p, def, key, a, act: p.act, o: p });
  report(p, { k: 'play', key });
  runBoost(def, 'play', { p, def, key, a, o: at });
  emitLocal(Object.assign({ k: 'act', s: p.slot, key: heldKey(p, key), a: +a.toFixed(2), x: Math.round((at || p).x), y: Math.round((at || p).y) }, at ? { at: 1 } : null));
  if (p.guardNext) { p.guardNext = 0; p.dInv = Math.max(p.dInv, CFG.CARD.parry); }   // 反擊架式（遺物）：只管被打中後的下一張
}
// 這一下打出去：打中後再出手的那幾段排進 p.later（接下一招、衝刺都不會吃掉）
function fireBeat(p, act) {
  act.done = true;
  const key = altShot(p, finalKey(p, act.key)), def = moveDef(p, key);
  if (!def) return;
  const a = act.a, ev = { p, def, key, a, act, o: p, cb: 0 };
  if (!def.fin) runFx(def, 'start', ev);   // 收尾不吃存的連擊
  const at = act.o, ids = cardHit(p, key, def, a, !def.fin, ev.cb, hitMore(def, act.f, at), at);
  finMark(p, act, def, a, ids);
  fireRest(p, key, def, a, ids, act.f, at);
  if (def.fin) finDone(p, act.due, def, ids, at, a); altSwing(p, key, def, a);
}
const hitMore = (def, f, o) => (def.bk || f || ((def.fin || def.duo || def.alt) && o) ? Object.assign({}, def.bk ? { nk: 1 } : null, f ? { f } : null, (def.fin || def.duo || def.alt) && o ? { o: [Math.round(o.x), Math.round(o.y)] } : null) : null);   // f 算在第幾次的串裡、o 收尾打在哪
// 主刀打完：強化、後面那幾段。o：從別的地方打（藍衝的起點）
function fireRest(p, key, def, a, ids, f, o) {
  const at = o || p, mv = def.bk ? { key, a, x: Math.round(at.x), y: Math.round(at.y), ids: new Set() } : null;   // 整招打中誰（boostEnd）
  boostHit(p, key, def, a, ids, mv, o);
  const base = key.replace(/~\d|[!*^%&+<]|#\d/g, '');
  def.parts.forEach((pt, i) => p.later.push({ t: pt.at, key: base + '.p' + i, a, mv, f, o }));
  if (mv) p.later.push({ t: Math.max(0, ...def.parts.map(pt => pt.at)) + boostTail(def) + 0.02, end: mv });
}
// 一刀（主刀、後面那幾段、裂地）打完：記下整招打中誰，跑強化的 hit
function boostHit(p, key, def, a, ids, mv, o) {
  if (mv) for (const id of ids) mv.ids.add(id);
  runBoost(def, 'hit', { p, key, def, a, ids, mv, at: o });
}
// 整招（再一次、裂地）打完：強化自己推（擊飛）的就不照這招的擊退推
function boostEnd(p, mv) {
  const ids = [...mv.ids], def = moveDef(p, mv.key);
  if (!ids.length || !def) return;
  if (!runBoost(def, 'end', { p, def, key: mv.key, ids, mv }) && def.kb) report(p, { k: 'kb', hits: ids.map(id => [id, mv.key, +mv.a.toFixed(3)]) });
}
// 出手那一刻才定的代號：翻滾完的箭（&）、齊射搭著幾支（#）、掄擊鏟子上那隻多大（#）
function finalKey(p, key) {
  if (p.rollT > 0 && moveDef(p, key + '&')) { key += '&'.repeat(1 + (p.rollN || 0)) + (p.rollY ? '+' : ''); p.rollT = 0; }
  if (p.nock > 0 && moveDef(p, key + '#' + p.nock)) { key += '#' + p.nock; p.nock = 0; }
  return heldKey(p, key);
}
// 鏟子上有怪時的代號（出手前就能算：畫面照掄一圈的樣子畫）
function heldKey(p, key) {
  const held = p.recast && p.recast.scoop && !p.recast.boss && enemyById(p.recast.scoop);
  const k = held && key + '#' + clamp(Math.round(held.r / CFG.CARD.swingStep), 1, 9);
  return k && moveDef(p, k) ? k : key;
}

// 衝過去的右鍵（突進斬、衝撞、翻滾）：照時間等速移動，衝的時候不會受傷、不轉向
function rushAct(p, kind, R0, a, dist, dur, more, key = 'rmb') {
  const rush = kind === 'dashslash' && passiveOf(p).rush; if (rush) p.rushT = dur + rush[0];   // 竊影者（被動）：突進斬也算衝刺
  p.act = Object.assign({ kind, key, def: R0, t: 0, dur, a, x0: p.x, y0: p.y, moveT: dur, vx: Math.cos(a) * dist / dur, vy: Math.sin(a) * dist / dur, lockAim: 1 }, more);
  p.dInv = Math.max(p.dInv, dur + 0.1);
}
const scoopTarget = (p, R0) => {
  let best = null, bd = Infinity;
  for (const e of foesOf(p)) {
    const v = W.viewPos(e), d = Math.hypot(v.x - p.x, v.y - p.y) - e.r - p.r;
    if (e.spawnT > 0 || deep(e) || d > R0.reach || Math.abs(angDiff(p.aim, Math.atan2(v.y - p.y, v.x - p.x))) > 1.1 || d >= bd) continue;
    best = e; bd = d;
  }
  return best;
};
// 鏟子上的怪拋出去（王：撬一下拔出來）；soft：走太遠自己拔出來，不撬
function fling(p, soft) {
  const rc = p.recast;
  p.recast = null;
  report(p, { k: 'fling', key: rc.key, tx: Math.round(p.aimX), ty: Math.round(p.aimY), soft: soft ? 1 : 0 });
  if (!soft) { p.act = { kind: 'cast', key: rc.key, t: 0, dur: 0.22, a: p.aim }; emitLocal({ k: 'act', s: p.slot, key: rc.key, a: +p.aim.toFixed(2), x: Math.round(p.x), y: Math.round(p.y) }); }
}
// 再按一次（不吃冷卻）：突進斬衝回出發的地方；連滾再滾一次；鏟起的拋出去
function recastRmb(p, mx, my) {
  const rc = p.recast, R0 = rmbDef(p);
  if (rc.scoop) { fling(p); return; }
  p.recast = null;
  if (rc.x != null) { const d = Math.hypot(rc.x - p.x, rc.y - p.y); rushAct(p, 'dashslash', R0, Math.atan2(rc.y - p.y, rc.x - p.x), d, R0.dur, { back: 1 }); }
  else { rollAct(p, R0, mx, my); p.act.again = 1; }
  emitLocal({ k: 'act', s: p.slot, key: 'rmb', a: +p.act.a.toFixed(2), x: Math.round(p.x), y: Math.round(p.y) });
}
function rollAct(p, R0, mx, my, key) { rushAct(p, 'roll', R0, Math.hypot(mx, my) > 0.1 ? Math.atan2(my, mx) : p.aim + Math.PI, R0.dist, R0.dur, null, key); }
// 鏟起這隻（右鍵、掘墓人藍收尾）
function grabFoe(p, R0, e, key) { p.recast = { t: R0.hold, hold0: R0.hold, rm: p.room, scoop: e.id, boss: isBoss(e) || braced(e) ? 1 : 0, key }; report(p, { k: 'scoop', key, id: e.id }); }
// 每種右鍵怎麼出手（自己電腦）；ok：現在能不能放（不能放就不進冷卻）
const RMB_START = {
  dashslash: { go(p, R0, a, mx, my, key) { rushAct(p, 'dashslash', R0, a, R0.dist, R0.dur, null, key); } },
  ram: { go(p, R0, a, mx, my, key) { rushAct(p, 'ram', R0, a, R0.dist, R0.dur, { got: [], quake: 1 }, key); } },
  roll: { go(p, R0, a, mx, my, key) { rollAct(p, R0, mx, my, key); if (R0.again) p.recast = { t: R0.again, rm: p.room }; } },
  detonate: { go(p, R0, a, mx, my, key) { p.act = { kind: 'cast', key, t: 0, dur: 0.25, a, rd: R0 }; report(p, { k: 'detonate', key }); } },
  // 跳劈：跳到準星（不超過 dist），落地震一圈（房主的 quake）
  leap: { go(p, R0, a, mx, my, key) { const d = clamp(Math.hypot(p.aimX - p.x, p.aimY - p.y), 40, R0.dist); rushAct(p, 'leap', R0, a, d, R0.dur, {}, key); } },
  // 鏟起：面前最近的一隻（王也行：插進去）；房主收到 scoop 才真的卡住。p.recast 記著鏟到誰，再按右鍵／時間到就拋出去
  scoop: {
    ok: (p, R0) => !!scoopTarget(p, R0), no: 'noscoop',
    go(p, R0, a, mx, my, key) {
      const e = scoopTarget(p, R0);
      p.act = { kind: 'cast', key, t: 0, dur: 0.2, a };
      grabFoe(p, R0, e, key);
    },
  },
  repair: {
    ok: (p, R0) => nearOrbs(p, R0.pull).length > 0, no: 'noorb',
    go(p, R0, a, mx, my, key) { p.act = { kind: 'cast', key, t: 0, dur: R0.lock || 0.15, a, root: R0.lock > 0, rd: R0 }; report(p, { k: 'repair', key }); },
  },
};
function startRmb(p, mx, my) {
  if (p.recast) { recastRmb(p, mx, my); return; }
  // 蓄右鍵：存的層數這一下全部用掉（招式代號 rmb#層數，房主照代號查變大後的右鍵）
  const n = CHARS[p.char].rmb.grow ? Math.min(CFG.CARD.loadMax, p.load || 0) : 0, C = p.rmbC, key = (n ? 'rmb#' + n : 'rmb') + (C ? '=' + C.c + C.id : '');   // C：收尾給的顏色，這一次用掉
  const R0 = rmbDef(p, n, C ? C.c : ''), a = p.aim, S0 = RMB_START[R0.kind];
  if (S0.ok && !S0.ok(p, R0)) { emitLocal({ k: S0.no, s: p.slot, x: Math.round(p.x), y: Math.round(p.y) }); return; }
  p.cd = R0.cd * (passiveOf(p).cdMul || 1);   // 祕術師（被動）；跟 rmbCd 同一個算法
  if (R0.bst && R0.bst.flow) p.flow = R0.bst.flow;
  p.load = 0; p.rmbC = null; if (C) { emitLocal(rmbUse(p, C.c, R0)); report(p, { k: 'rcol', key }); }
  S0.go(p, R0, a, mx, my, key);
  if (hasRelic(p.slot, 'both')) sideCard(p);
  if (hasRelic(p.slot, 'recall')) resetPile(p, '歸位');
  emitLocal({ k: 'act', s: p.slot, key, a: +a.toFixed(2), x: Math.round(p.x), y: Math.round(p.y) });
}

const reportHit = (p, key, ids, a, cb, more) => report(p, Object.assign({ k: 'hit', key, ids, a: +a.toFixed(3) }, cb ? { cb } : null, more));
// 一刀打出去（主刀、後面那幾段都走這裡）：時間點 cast（算打中前，ev.stop 不打）→ 形狀找打中誰 → hit；回傳打中的怪
//   local：主刀（不是後面那幾段）；cb：這一刀用掉的連擊層數；more：跟著回報送的（nk 擊退等整招打完）
//   at：從別的地方打（裂地炸在當初打中的地方）
function cardHit(p, key, def, a, local, cb, more, at) {
  const o = at || p, ev = { p, key, def, a, local, cb, o, more };
  runFx(def, 'cast', ev);
  if (ev.stop) return [];
  const S = SHAPE_SIM[def.shape];
  if (S.cast) { S.cast(ev); return []; }
  let ids = S.hits(o, def, a);
  if (def.one && ids.length > 1) { const far = id => { const v = W.viewPos(enemyById(id)); return Math.hypot(v.x - o.x, v.y - o.y); }; ids = [ids.reduce((m, id) => (far(id) < far(m) ? id : m))]; }   // 紅砸：只打最近一隻
  ev.ids = ids;
  const held = ev.held = (!at || at.self) && p.recast && p.recast.scoop;
  if (held && !ids.includes(held) && enemyById(held)) ids.push(held);   // 鏟子上那隻（或插著的王）一定吃到
  runFx(def, 'hit', ev);
  if (ids.length) {
    reportHit(p, key, ids, a, cb, more);
    // 手感：自己電腦馬上停頓＋火花（不等房主）；砍到盾只有一點點停頓
    const blocked = !def.ignoreShield && ids.every(id => { const e = enemyById(id); return e && shieldBlocks(e, p); });
    p.hitStop = Math.max(p.hitStop || 0, ((def.hitStop || 0) + (def.each || 0) * (ids.length - 1)) * (blocked ? 0.5 : 1));
    if (W.onLocalHit && !def.alt) W.onLocalHit(p, ids, { a, def }, blocked);
  }
  if (local) hitCrack(p); arrowCrack(p, key, def, a, o); lampTry(p, q => inShape(o, def, a, q));
  return ids;
}
// ---------- 密室的裂牆：怎麼打開（每種都是房主開，打架中開的照一般的門擋柵欄） ----------
//   近身揮刀（站在 crackR 內，打完才行）、守墓騎士衝撞（同樣距離）→ hitCrack；射出去的箭飛到裂縫 → arrowCrack；丟的瓶子落在裂縫邊 → updateLobs；被推、被丟的怪撞在裂縫上 → wallCrack
function openCrack(room) {
  const dp = crackPos(room); room.revealed = 1; taskAdd('eye'); Run.rooms[room.doors[room.hidden]].known = 1;
  emitFx({ k: 'crack', x: Math.round(dp.x), y: Math.round(dp.y), rm: room.id });
  Run.changed();
}
const shutCrack = room => !!room && !!room.hidden && !room.revealed;
// (x, y) 在不在裂縫上：沿牆左右 crackW 內、離牆 deep 內
function onCrack(room, x, y, deep) {
  const c = crackPos(room), v = room.hidden === 'n' || room.hidden === 's', dx = Math.abs(x - c.x), dy = Math.abs(y - c.y);
  return (v ? dx : dy) <= CFG.RUN.crackW && (v ? dy : dx) <= deep;
}
// 射出去的每一道：真的飛到牆才算（被柱子擋住、飛不到的不算）
const shotCrack = (room, o, def, a) => (def.dirs || [0]).some(off => { const L = rayLen(room, o.x, o.y, a + off, def.range); return L < def.range && onCrack(room, o.x + Math.cos(a + off) * L, o.y + Math.sin(a + off) * L, CFG.RUN.crackW); });
function hitCrack(p, ram) {
  const room = roomOf(p); if (!shutCrack(room) || !(ram || roomCalm(room))) return;
  const dp = crackPos(room); if (Math.hypot(p.x - dp.x, p.y - dp.y) < CFG.RUN.crackR) report(p, Object.assign({ k: 'crack', x: Math.round(p.x), y: Math.round(p.y) }, ram ? { ram: 1 } : null));
}
function arrowCrack(p, key, def, a, o) {
  const room = roomOf(p); if (def.shot && !/\.q$/.test(key) && shutCrack(room) && shotCrack(room, o, def, a)) report(p, { k: 'crack', key, a: +a.toFixed(3), x: Math.round(o.x), y: Math.round(o.y) });
}
function wallCrack(e, wall) {
  const room = e.dummy ? Run.rooms[e.room] : fightRoom(); if (!shutCrack(room)) return;
  const v = room.hidden === 'n' || room.hidden === 's'; if ((v ? wall.y : wall.x) && onCrack(room, e.x, e.y, CFG.RUN.crackW + e.r)) openCrack(room);
}
// 頂著怪衝：離自己中心多近算碰到（右鍵帶黃的衝撞 wideK 倍）
const ramW = (p, def) => (p.r + 12) * (def.wideK || 1);
// 右鍵用掉收尾的顏色：畫面用（黃的直線類給真的打得到的寬、衝幾秒）
const rmbUse = (p, c, D) => ({ k: 'rmbuse', s: p.slot, c, x: Math.round(p.x), y: Math.round(p.y), w: c !== 'Y' ? 0 : D.kind === 'dashslash' ? D.width : D.kind === 'ram' ? Math.round(ramW(p, D) * 2) : 0, t: D.dur || 0, rm: p.room });
const rmbWide = (p, key, at, r) => { const x = RMB_KEY.exec(String(key)); if (x && x[2] === 'Y') emitFx({ k: 'rmbwide', s: p.slot, x: Math.round(at.x), y: Math.round(at.y), r: Math.round(r), rm: p.room }); };
function stepAct(p, dt) {
  const act = p.act, rush = passiveOf(p).rush;
  if (act.pf) {
    act.t += dt;
    if (CARD_FX[act.pf].prep.done(act)) releaseCard(p);
    return;
  }
  act.t += dt * (rush && p.rushT > 0 && act.kind === 'card' ? rush[1] : 1) * (act.quick || 1);
  if (act.cut && act.t < act.dur) finPass(p, act);
  if (act.got && act.t < act.dur) {   // 頂著怪衝：碰到就打
    const front = foesOf(p).filter(e => !act.got.includes(e.id) && dist(W.viewPos(e), p) < ramW(p, act.def) + e.r && Math.abs(angDiff(act.a, angTo(p, W.viewPos(e)))) < 1.3);
    if (front.length) {
      for (const e of front) act.got.push(e.id);
      reportHit(p, act.key, front.map(e => e.id), act.a, 0, act.def.bk ? { nk: 1 } : null);
      if (act.def.fin && W.onLocalHit) W.onLocalHit(p, front.map(e => e.id), { a: act.a, def: act.def, pass: 1 }, false);
      if (front.some(isBoss)) act.t = act.dur;
    }
  }
  if (act.kind === 'card' && !act.done && act.t >= act.hitAt) fireBeat(p, act);
  if (act.t >= act.dur) {
    p.act = null;
    if (act.kind === 'dashslash' && (!act.back || act.def.backCut)) {
      const ids = segmentHits(foesOf(p), act.x0, act.y0, p.x, p.y, act.def.width);
      if (ids.length) reportHit(p, act.key, ids, act.a);
      if (ids.length && !act.back) p.recast = { t: act.def.back, x: act.x0, y: act.y0, rm: p.room };
    }
    if (act.kind === 'dashslash' || act.kind === 'ram') lampTry(p, q => segDist(q, { x: act.x0, y: act.y0 }, p) < (act.kind === 'ram' ? ramW(p, act.def) : act.def.width) + q.r);
    if (act.kind === 'finrush') finRushEnd(p, act);
    if (act.kind === 'finduo') finGo(p, act.due, act.key, act.def);
    if (act.kind === 'finwait') finBack(p, act.key, act.def, act.origin);
    if (act.kind === 'ram') { hitCrack(p, 1); if (act.def.roar) report(p, { k: 'roar' }); }
    if (act.kind === 'leap') report(p, { k: 'quake', key: act.key, x: Math.round(p.x), y: Math.round(p.y) });
    if (act.kind === 'roll') { p.rollT = act.def.keep; const x = RMB_KEY.exec(act.key) || []; p.rollN = +(x[1] || 0); p.rollY = x[2] === 'Y' || (act.again && p.rollY); }
    const rd = act.def || act.rd;   // rd：引爆、祈禱的右鍵（施法的 act 沒有 def）
    if (rd && rd.kind !== 'detonate' && (RMB_KEY.exec(act.key || '') || [])[2] === 'R') report(p, { k: 'rmbred', key: act.key, x: Math.round(p.x), y: Math.round(p.y) });   // 引爆的紅在房主那邊一起上毒
    if (/^rmb/.test(act.key || '') && rd && rd.bst && CFG.BOOST.burst.dmg[rd.kind]) report(p, { k: 'burst', key: act.key, a: +act.a.toFixed(3), x: Math.round(p.x), y: Math.round(p.y) });
  }
}
function stepLater(p, dt) {
  if (!p.later.length) return;
  for (const L of p.later) {
    L.t -= dt;
    if (L.t > 0) continue;
    L.done = true;
    if (L.end) { boostEnd(p, L.end); continue; }
    if (L.card) { fireBeat(p, L.card); continue; }   // 左右開弓
    const def = moveDef(p, L.key);
    if (!def) continue;
    if (L.on != null) { const e = enemyById(L.on); if (e) { const v = W.viewPos(e); L.o = finAt(p, { x: v.x, y: v.y }); } }
    const ids = cardHit(p, L.key, def, L.a, false, 0, hitMore(def, L.f, L.o), L.o); boostHit(p, L.key, def, L.a, ids, L.mv, L.o);
    if (def.duo && ids.length) emitLocal({ k: 'finduohit', s: p.slot, x: Math.round(L.o.x), y: Math.round(L.o.y), n: def.len, ids });
    if (!L.q) emitLocal({ k: 'act', s: p.slot, key: L.key, a: +L.a.toFixed(2), x: Math.round((L.o || p).x), y: Math.round((L.o || p).y), col: 0 });
  }
  p.later = p.later.filter(L => !L.done);
}

// 照形狀找打中誰（hits）、一個點（子彈）在不在這一刀裡（inside：斬彈用，房主算）
//   扇形、一圈 → 扇形範圍；直線、刀光 → 線段（好幾道就每道都算）；前方圓圈 → 砸在前面 reach 的圓
//   len：往 a 這一道實際多長（直線、刀光碰到石頭牆、障礙物就停；畫面也照它畫）。試演的人沒有房間（room），不擋
const CONE = {
  hits: (p, def, a) => coneHits(p, a, def.range, def.arc),
  inside(p, def, a, o, r) { const d = Math.hypot(o.x - p.x, o.y - p.y); return d - r <= def.range && (d < p.r + r || Math.abs(angDiff(a, Math.atan2(o.y - p.y, o.x - p.x))) <= def.arc / 2); },
};
const SEGS = {
  len: (p, def, a) => (p.room == null ? def.range : rayLen(roomOf(p), p.x, p.y, a, def.range)),
  hits(p, def, a) {
    const out = new Set();
    for (const off of def.dirs || [0]) { const q = a + off, L = SEGS.len(p, def, q); for (const id of segmentHits(foesOf(p), p.x, p.y, p.x + Math.cos(q) * L, p.y + Math.sin(q) * L, def.width, L < def.range)) out.add(id); }
    return [...out];
  },
  inside: (p, def, a, o, r) => (def.dirs || [0]).some(off => {
    const L = SEGS.len(p, def, a + off), dx = Math.cos(a + off) * L, dy = Math.sin(a + off) * L, k = ((o.x - p.x) * dx + (o.y - p.y) * dy) / (L * L || 1), t = clamp(k, 0, 1);
    return !(L < def.range && (k - 1) * L > r) && Math.hypot(o.x - (p.x + dx * t), o.y - (p.y + dy * t)) < (def.width || 10) + r;
  }),
};
const lenOf = (p, def, a) => (SHAPE_SIM[def.shape].len || (() => def.range))(p, def, a);
const shapeCenter = (p, def, a) => (def.reach ? { x: p.x + Math.cos(a) * def.reach, y: p.y + Math.sin(a) * def.reach } : { x: p.x, y: p.y });
const tip = (o, a, r) => ({ x: o.x + Math.cos(a) * r, y: o.y + Math.sin(a) * r, a });
//   land：打到的地方（出招動畫擺木樁用）；mid：吸引（強化）吸到哪，沒寫照範圍前段；cast：不照形狀找打中誰、改成自己出手（丟的交給房主飛）
const SHAPE_SIM = {
  fan: Object.assign({ land: (o, def, a) => [tip(o, a, def.range)] }, CONE),                                       // 扇形最遠的正中間
  ring: Object.assign({ land: (o, def, a) => [0, 1, 2, 3].map(i => tip(o, a + i * Math.PI / 2, def.range)), mid: o => ({ x: o.x, y: o.y }) }, CONE), // 身邊四個方向，朝外
  line: Object.assign({ land: (o, def, a) => (def.dirs || [0]).map(off => tip(o, a + off, def.range)) }, SEGS),    // 每一道的尖端
  fly: SEGS,
  circle: {
    hits(p, def, a) { const c = shapeCenter(p, def, a); return foesOf(p).filter(e => { const v = W.viewPos(e); return Math.hypot(v.x - c.x, v.y - c.y) < def.range + e.r; }).map(e => e.id); },
    inside(p, def, a, o, r) { const c = shapeCenter(p, def, a); return Math.hypot(o.x - c.x, o.y - c.y) < def.range + r; },
    land: (o, def, a) => [Object.assign(shapeCenter(o, def, a), { a })],                                           // 砸下去的圓心
    mid: shapeCenter,
  },
  lob: {
    thrown: 1,
    // 丟到準星，落地在房主算
    cast({ p, key, def, cb, more }) { const t = { x: p.aimX, y: p.aimY }; report(p, Object.assign({ k: 'lob', key, tx: Math.round(t.x), ty: Math.round(t.y) }, cb ? { cb } : null, more && more.f ? { f: more.f } : null)); },
    land(o, def, a, p) {   // 瓶子落地的地方（照房主算落點的方法）
      const tx = p.aimX, ty = p.aimY, d = Math.hypot(tx - p.x, ty - p.y), k = d > def.range ? def.range / d : 1;
      return [Object.assign(lobLand(p, p.x + (tx - p.x) * k, p.y + (ty - p.y) * k), { a })];
    },
  },
};
const shapeHits = (p, def, a) => SHAPE_SIM[def.shape].hits(p, def, a);
const inShape = (p, def, a, o) => SHAPE_SIM[def.shape].inside(p, def, a, o, o.r || 4);
// 扇形範圍內的敵人（用 W.viewPos：隊友那邊照畫面上的位置判定）
function coneHits(p, a, range, arc) {
  const out = [];
  for (const e of foesOf(p)) {
    const v = W.viewPos(e), d = Math.hypot(v.x - p.x, v.y - p.y);
    if (d - e.r > range) continue;
    const slack = Math.atan2(e.r, Math.max(d, 1));
    if (d < e.r + p.r || Math.abs(angDiff(a, Math.atan2(v.y - p.y, v.x - p.x))) <= arc / 2 + slack) out.push(e.id);
  }
  return out;
}
// list：誰可能被打到（foesOf(p)：人不在打架那間就是空的）
// stop：被石頭擋住停下的——停的地方後面不看粗細，粗的招才不會隔著柱子打到
function segmentHits(list, x0, y0, x1, y1, w, stop) {
  const out = [], dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1;
  for (const e of list) {
    const v = W.viewPos(e), k = ((v.x - x0) * dx + (v.y - y0) * dy) / L2, t = clamp(k, 0, 1);
    if (stop && (k - 1) * Math.sqrt(L2) > e.r) continue;
    if (Math.hypot(v.x - (x0 + dx * t), v.y - (y0 + dy * t)) < w + e.r) out.push(e.id);
  }
  return out;
}

// 擋路的東西：這間的柱子＋墓碑（玩家照自己在哪間，怪在打架那間）
const solids = rm => pillarsIn(Run.rooms[rm]).concat(W.stones.filter(s => s.t >= 0).map(s => [s.x, s.y, s.r]));
// 推出來時記下撞到哪個障礙物（bumpObs，墓碑沒有）：王的衝撞照這個把它撞碎
function pushOutOfPillars(o) {
  for (const [x, y, r, i] of solids(o.room != null ? o.room : W.room)) {
    const d = Math.hypot(o.x - x, o.y - y), R = r + o.r;
    if (d < R && d > 0.01) { o.x = x + (o.x - x) / d * R; o.y = y + (o.y - y) / d * R; o.bumped = true; if (i != null) o.bumpObs = i; }
  }
}
const pillarAt = (x, y, pad = 0) => pillarsIn(fightRoom()).find(([px, py, r]) => Math.hypot(x - px, y - py) < r + pad);
// 王的衝、巨角甲蟲撞碎障礙物（房主）：之後不擋路、不擋子彈；隊友照事件＋Run 同步
function smashObstacle(i) {
  const room = fightRoom(), o = room && terrain().obs[room.id][i];
  if (!o || (room.broke || []).includes(i)) return;
  (room.broke = room.broke || []).push(i);
  emitFx({ k: 'smash', rm: room.id, i });
  Run.changed();
}
const inPillar = (x, y, pad = 0) => solids(W.room).some(([px, py, r]) => Math.hypot(x - px, y - py) < r + pad);

// ---------- 每幀（房主、單人） ----------
function worldUpdate(dt) {
  if (W.mode !== 'fight') return;
  W.t += dt;
  for (const p of W.players) {
    p.inv = Math.max(0, p.inv - dt); if (p.dashing) p.dashAt = W.t;
    if (p.strL && p.strL.length) { for (const L of p.strL) L.t -= dt; p.strL = p.strL.filter(L => L.t > 0); syncStr(p); }   // 隊友電腦沒有 strL：str／strT 照快照
  }
  powStep(dt); if (Run.hut) { hutStep(dt); if (!Run.hut) return; }   // 小屋：倒數完就換成新的一局了
  updateRoom(dt);
  updateStatuses(dt);
  for (const e of W.enemies) if (!e.dead) {
    e.bumped = false; e.air = false; const back = { x: e.x, y: e.y };
    const act = e.held ? e.held.pin && braced(e) : !(e.buried > 0);   // 鏟子插著也站得住的：照樣動
    if (e.held) holdStep(e, dt); else if (e.buried > 0) buriedStep(e, dt);
    if (act) { const n = W.tele.length; updateEnemy(e, dt * powSlow()); for (let i = n; i < W.tele.length; i++) W.tele[i].mob = 1; }   // mob：小怪丟的紅圈（蛛后的力量慢多少不一樣）
    e.x += e.kx * dt; e.y += e.ky * dt; const k = decay(0.01, dt); e.kx *= k; e.ky *= k;
    if (e.pull) { if (braced(e)) e.pull = null; else pullStep(e, dt); }
    if (!e.air) {   // 在空中（跳躍）飛過石頭、柱子不算撞到：落點出招前就夾在地板上了
      const c = clampTo(fightRoom(), e.x, e.y, e.r, back), wall = (c.x !== e.x || c.y !== e.y) && { x: c.x !== e.x, y: c.y !== e.y };
      e.x = c.x; e.y = c.y;
      pushOutOfPillars(e);
      slamCheck(e, wall, dt);
    }
    buryCheck(e);
  }
  separate();
  updateDummies(dt);
  runJobs(dt); updateGrubs(dt);
  if (W.boss && W.boss.hp > 0) { if (W.boss.held) holdStep(W.boss, dt); if (W.boss.stun > 0) W.boss.stun = Math.max(0, W.boss.stun - dt); else updateBoss(dt * powSlow(1)); }
  ultStep(dt); crownStep();
  updateEcho(dt * powSlow(1)); updateMoons(dt); updateWebs(dt); updateLamps(dt);
  W.enemies = W.enemies.filter(e => !e.dead);
  updateLobs(dt);
  updateZones(dt); updateMarks(dt);
  updateAcids(dt);
  updateSouls(dt);
  for (const q of W.pits) q.t += dt;
  W.pits = W.pits.filter(q => q.t < q.life);
  updateOrbs(dt);
  updateStones(dt);
  updateBullets(dt);
  updateTele(dt);
  updateRevive(dt);
  for (const p of W.players) if (!p.gone) syncMaxHp(p);   // 厚棺（遺物）
  checkEnd();
}

// ---------- 練習木樁（起點房間）----------
//   不會走、不會打人；擊退、鏟起、撞牆照常，控制結束彈回原位。每人打的每秒傷害分開算（房主算、快照送）
function makeDummy(room) {
  const K = CFG.DUMMY, t = inRoom(room, K.at[0], K.at[1]), spots = roomSpots(room);
  const at = spots.reduce((b, s) => (Math.hypot(s.x - t.x, s.y - t.y) < Math.hypot(b.x - t.x, b.y - t.y) ? s : b), spots[0]);
  return newEnemy({ type: 'dummy', dummy: 1, room: room.id, x: at.x, y: at.y, hx: at.x, hy: at.y, r: K.r, hp: K.hp, maxhp: K.hp, cd: 0, log: [], dps: {}, dpsT: 0, hitT: -9, hitDir: 1 });
}
function dummyHit(e, slot, dmg, from, kind) {
  if (!slot) return;
  if (Run.train) trainHit(dmg, kind);
  e.log.push([W.t, slot, dmg]);
  if (from) { e.hitT = W.t; e.hitDir = e.x >= from.x ? 1 : -1; }   // 上半身往打過來的反方向晃（畫面）
}
// 打到 0：原位補滿、身上的東西清掉
function dummyReset(e) {
  if (e.held) { const p = playerBySlot(e.held.by); if (p) p.hold = null; }
  Object.assign(e, { hp: e.maxhp, x: e.hx, y: e.hy, kx: 0, ky: 0, stun: 0, vuln: 0, weak: 0, poison: 0, chill: 0, frozen: 0, shock: 0, held: null, buried: 0, slam: null });
  emitFx({ k: 'die', rm: e.room, x: Math.round(e.x), y: Math.round(e.y), big: 0 });
}
function updateDummies(dt) {
  const K = CFG.DUMMY;
  for (const e of W.dummies) {
    if (Run.train) { trainWalk(e); trainAtk(e, dt); }
    e.bumped = false; const back = { x: e.x, y: e.y };
    if (e.held) holdStep(e, dt); else if (e.buried > 0) buriedStep(e, dt); else if (e.stun > 0) e.stun -= dt;
    e.x += e.kx * dt; e.y += e.ky * dt; const k = decay(0.01, dt); e.kx *= k; e.ky *= k;
    if (e.pull) pullStep(e, dt);
    const c = clampTo(Run.rooms[e.room], e.x, e.y, e.r, back), wall = (c.x !== e.x || c.y !== e.y) && { x: c.x !== e.x, y: c.y !== e.y };
    e.x = c.x; e.y = c.y;
    pushOutOfPillars(e);
    slamCheck(e, wall, dt);
    buryCheck(e);
    // 沒被控制（暈、凍、鏟子上、埋著、還在飛）：彈回原位
    if (!e.held && !(e.buried > 0) && !(e.stun > 0) && !e.slam && !e.pull && Math.hypot(e.kx, e.ky) < 30) {
      const d = Math.hypot(e.hx - e.x, e.hy - e.y), s = K.back * dt;
      if (d <= s) { e.x = e.hx; e.y = e.hy; } else { e.x += (e.hx - e.x) / d * s; e.y += (e.hy - e.y) / d * s; }
    }
    if ((e.dpsT += dt) >= K.every) {   // 每秒傷害：最近 win 秒打的 ÷ 這段打了多久（剛開打不會被整段 win 秒攤薄）
      e.dpsT = 0; e.log = e.log.filter(L => W.t - L[0] < K.win);
      const out = {}, first = {};
      for (const [t, s, v] of e.log) { out[s] = (out[s] || 0) + v; if (!(first[s] <= t)) first[s] = t; }
      for (const s in out) out[s] = Math.round(out[s] / clamp(W.t - first[s], 1, K.win));
      e.dps = out;
    }
  }
}
// 坑：被推、被拋進來（還在飛）的小怪埋住，坑填掉；自己走進來不算
const pitAt = o => W.pits.find(q => Math.hypot(q.x - o.x, q.y - o.y) < q.r + o.r * 0.3);
// 埋著：不能動，暈的時間一起過（總共就是 buryT 秒，出來不會再多暈一次）
function buriedStep(e, dt) { e.buried -= dt; e.stun = Math.max(0, e.stun - dt); e.kx = e.ky = 0; }
function buryCheck(e) {
  const K = CFG.CARD;
  if (e.held || e.buried > 0 || Math.hypot(e.kx, e.ky) < K.buryV) return;
  const q = pitAt(e); if (q && buryFoe(e, K.buryT, q)) W.pits = W.pits.filter(x => x !== q);
}
// 埋住 t 秒（at 坑在哪，沒有就原地）；站穩的精英埋不了
function buryFoe(e, t, at = e) {
  if (!stagger(e, t, 1)) return false;
  Object.assign(e, { x: at.x, y: at.y, kx: 0, ky: 0, slam: null, buried: t }); emitFx({ k: 'bury', x: Math.round(e.x), y: Math.round(e.y) }); return true;
}
// 挖一個坑：每個人最多 pitMax 個，多的蓋掉最舊的
function digPit(p, x, y) {
  const K = CFG.CARD, mine = W.pits.filter(q => q.slot === p.slot); if (mine.length >= K.pitMax) W.pits = W.pits.filter(q => q !== mine[0]);
  W.pits.push(Object.assign({ id: nid(), slot: p.slot, r: K.pitR, t: 0, life: K.pitLife }, clampTo(fightRoom() || roomOf(p), x, y)));
}
// 鏟子上的怪：跟在鏟子前面、不能動；拿鏟子的人倒地、斷線、離開這間，或卡太久（自己電腦沒拋），就掉下來
function holdStep(e, dt) {
  const p = playerBySlot(e.held.by);
  e.held.t += dt;
  if (!p || p.down || p.gone || p.room !== (e.dummy ? e.room : W.room) || e.held.t > e.held.life) { if (p) p.hold = null; e.held = null; return; }
  if (e.held.pin) return;
  const d = p.r + e.r + 6;
  e.x = p.x + Math.cos(p.aim) * d; e.y = p.y + Math.sin(p.aim) * d; e.kx = e.ky = 0;
  setStun(e, 0.2); e.st = 'move';
}
function updateStatuses(dt) {
  for (const e of allEnemies().concat(W.dummies)) {
    e.vuln = Math.max(0, e.vuln - dt); e.tripT = Math.max(0, (e.tripT || 0) - dt); e.weak = Math.max(0, e.weak - dt); e.taunt = Math.max(0, e.taunt - dt); e.firm = Math.max(0, (e.firm || 0) - dt); e.ward = Math.max(0, (e.ward || 0) - dt); e.rest = e.stun > 0 ? CFG.CARD.stunRest : Math.max(0, (e.rest || 0) - dt);
    e.frozen = Math.max(0, (e.frozen || 0) - dt); e.shock = Math.max(0, (e.shock || 0) - dt);
    if (e.chill > 0 && (e.chillT = (e.chillT || 0) + dt) > S.chill.keep) e.chill = 0;
    e.flash = Math.max(0, (e.flash || 0) - dt);
    if (e.poison > 0) {
      e.poisonT += dt;
      if (e.poisonT >= S.poison.every) {
        e.poisonT = 0;
        const vul = e.vuln > 0 ? S.vuln.mul : 1, by = e.poisonBy, dmg = e.poison * vul * dmgUp(by);
        if (by) { e.lastBy = by; e.lastSrc = ''; }
        if (e.dummy) e.hp -= dmg; else wearDown(e, curled(e) ? dmg * ENEMIES[e.type].curlMul : dmg);
        if (e.dummy) dummyHit(e, by, dmg, null, 'poison');
        else if (W.stats[by]) { W.stats[by].dmg += dmg; W.stats[by].poison += dmg; if (e.ultP > 0 && W.stats[by].ult) W.stats[by].ult.dmg += dmg * Math.min(1, e.ultP / e.poison); critStat(W.stats[by], dmg, null); }
        if (vul > 1 && !e.dummy && e.vulnBy && e.vulnBy !== by && W.stats[e.vulnBy]) W.stats[e.vulnBy].assist += dmg - dmg / vul;
        emitFx({ k: 'num', x: Math.round(e.x), y: Math.round(e.y - e.r - 10), v: Math.round(dmg), c: '#8cff5a', w: by || undefined });
        if (e.dummy || e.hp > 0) e.poison--;   // 毒死的那一下毒還在（遺毒）
        checkDeath(e);
      }
    } else { e.poisonT = 0; e.ultP = 0; }
  }
}

// 小怪互相推開
function separate() {
  const L = W.enemies;
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const a = L[i], b = L[j], d = Math.hypot(a.x - b.x, a.y - b.y), R = isProp(a) || isProp(b) ? 0 : a.r + b.r;
    if (d < R && d > 0.01) { const k = (R - d) / d * 0.5, ox = (a.x - b.x) * k, oy = (a.y - b.y) * k; a.x += ox / 2; a.y += oy / 2; b.x -= ox / 2; b.y -= oy / 2; }
  }
}

// 丟出去的落點：從人往目標一路飛，碰到牆就停在牆邊（不能丟穿牆、隔著關著的門丟到門後的怪）
//   能飛的地方＝自己這間＋開著的門外走道（到隔壁的牆前面為止）；打架時門關著，只有這間
function lobArea(room) {
  const B = [[0, 0, A.w, A.h]];
  if (room && roomCalm(room)) {
    const H = CFG.RUN.hall - 2;
    for (const d of openDoors(room)) B.push(d === 'e' ? [A.w, 0, A.w + H, A.h] : d === 'w' ? [-H, 0, 0, A.h] : d === 's' ? [0, A.h, A.w, A.h + H] : [0, -H, A.w, 0]);
  }
  const O = roomOrg(room);
  return B.map(b => [b[0] + O.x, b[1] + O.y, b[2] + O.x, b[3] + O.y]);
}
function lobLand(p, tx, ty) {
  const B = lobArea(roomOf(p)), inside = (x, y) => floorAt(x, y) && B.some(b => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]);   // 範圍裡、而且是地板（房型的石頭擋得住）
  const n = Math.ceil(Math.hypot(tx - p.x, ty - p.y) / 4);
  let at = { x: p.x, y: p.y };
  for (let i = 1; i <= n; i++) { const q = { x: p.x + (tx - p.x) * i / n, y: p.y + (ty - p.y) * i / n }; if (!inside(q.x, q.y)) break; at = q; }
  return at;
}
const inFightRoom = (x, y) => { const fr = fightRoom(), o = fr && roomOrg(fr); return !!fr && x >= o.x && y >= o.y && x <= o.x + A.w && y <= o.y + A.h && floorAt(x, y); };
function updateLobs(dt) {
  for (const o of W.lobs) {
    o.t += dt;
    if (o.t < o.dur + (o.fz || 0)) continue;
    o.done = true;
    const p = playerBySlot(o.slot);
    if (!p) continue;
    const L = moveDef(p, o.key);
    if (!L) continue;
    if (shutCrack(roomOf(p)) && onCrack(roomOf(p), o.x1, o.y1, CFG.RUN.crackW)) openCrack(roomOf(p));
    lampArea(p, { x: o.x1, y: o.y1 }, L.r);
    const r = L.r, got = oneBoss((inFightRoom(o.x1, o.y1) ? handParts(allEnemies()) : []).concat(W.dummies).filter(e => Math.hypot(e.x - o.x1, e.y - o.y1) < r + e.r));
    emitFx(Object.assign({ k: 'splash', rm: p.room, x: Math.round(o.x1), y: Math.round(o.y1), r: Math.round(r) }, L.pic === 'thick' ? { n: L.poison } : L.pic === 'burst' ? { out: 1 } : null));   // n：濃毒瓶，畫濺開的毒漿和大字「毒 +n」；out：震開瓶，畫一圈往外推的箭頭
    // 毒不怕盾；擊退從落點往外推
    if (!got.length) continue;
    const ev = { p, def: L, at: { x: o.x1, y: o.y1 }, got, bonus: 0 };
    runFx(L, 'bonus', ev);
    const extra = chainDmg(o.cb) + ev.bonus; if (o.cb > 0) lentPay(p, o.cb, got);
    let pois = 0, most = 0;
    for (const e of got) { const q = finHurt(p, e, () => hitEnemy(e, L.dmg + extra, o.slot, Object.assign({}, L, { ignoreShield: 1, from: { x: o.x1, y: o.y1 } }, extra ? { big: 1 } : null))); most = Math.max(most, q.all); pois = Math.max(pois, q.k); dazeBy(e, L, o.slot); }
    finGain(p, o.f, most, pois);
    runFx(L, 'host', ev);
  }
  W.lobs = W.lobs.filter(o => !o.done);
}

const outOfRoom = (b, pad) => { const c = clampTo(fightRoom(), b.x, b.y, -pad); return c.x !== b.x || c.y !== b.y || !floorAt(b.x, b.y); };   // 飛出那一格或撞到石頭
// 聖域：時間到就消失；怪站在裡面就一直虛弱
function updateZones(dt) {
  for (const z of W.zones) {
    z.t += dt;
    for (const e of allEnemies().concat(W.dummies)) if (dist(e, z) < z.r + e.r) { e.weak = Math.max(e.weak, CFG.CARD.zoneWeak); e.weakBy = z.slot; }
  }
  W.zones = W.zones.filter(z => z.t < z.life);
}
function updateBullets(dt) {
  for (const b of W.eb) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (b.life <= 0 || outOfRoom(b, 20) || inPillar(b.x, b.y, b.r * 0.5)) { b.dead = true; continue; }
    if (markBlock(b)) { b.dead = true; emitFx({ k: 'block', x: Math.round(b.x), y: Math.round(b.y) }); continue; }   // 守墓騎士立的盾（alt.js）
    const shield = W.enemies.find(e => e.held && !e.held.pin && Math.hypot(e.x - b.x, e.y - b.y) < e.r + b.r);   // 鏟子上的怪替人擋子彈（牠照樣扣血）
    if (shield) { b.dead = true; hitEnemy(shield, b.dmg, 0, { ignoreShield: 1 }); continue; }
    for (const p of Run.train ? W.players : fighters()) {
      if (Math.hypot(p.x - b.x, p.y - b.y) > p.r * 0.8 + b.r) continue;
      // 守墓騎士的盾：正面飛來的子彈擋掉
      const C = CHARS[p.char];
      // 擺架勢時讓架勢先接（接到才會反擊）；平常盾牌（被動）擋正面的
      if (!p.stance && C.shieldArc && Math.abs(angDiff(p.aim, Math.atan2(b.y - p.y, b.x - p.x))) < shieldArcOf(p) / 2) { b.dead = true; emitFx({ k: 'block', x: Math.round(b.x), y: Math.round(b.y) }); break; }
      if (hurtPlayer(p, b.dmg, enemyById(b.from), b.by) || p.stance || ultGuard(p, 1)) { b.dead = true; break; }   // 架勢、插著的盾接住的子彈也消失
    }
  }
  W.eb = W.eb.filter(b => !b.dead);
}

// 地上的預警紅圈，時間到就炸
function updateTele(dt) {
  for (const c of W.tele) {
    c.t += dt * powSlow(!c.mob);
    if (c.t < c.dur) continue;
    c.done = true;
    // 爆屍：還活著才炸，炸完自己死掉，旁邊的蟲也會痛
    if (c.boom) {
      const e = W.enemies.find(x => x.id === c.boom);
      if (!e || e.dead) continue;
      e.hp = 0; checkDeath(e, 1);
      for (const o of allEnemies()) if (o !== e && Math.hypot(o.x - c.x, o.y - c.y) < c.r + o.r) hitEnemy(o, ENEMIES.bomber.friendly, 0, { ignoreShield: 1 });
    }
    if (c.stone) W.stones.push(Object.assign({ id: nid(), slot: 0, rm: W.room, x: c.x, y: c.y, t: 0 }, c.stone));   // 墓王的落碑
    if (c.web) addWeb(c.x, c.y);   // 墓穴蛛后的網
    if (c.mv && W.boss) W.boss.hitBy = c.mv;
    const src = c.src ? enemyById(c.src) : W.boss, by = c.by || foeKind(src);
    emitFx({ k: 'eboom', x: Math.round(c.x), y: Math.round(c.y), r: c.r, by, look: c.look });
    if (c.acid) W.acids.push(Object.assign({ id: nid(), x: c.x, y: c.y, t: 0, src: c.src, by }, c.acid));
    for (const p of W.players) if (p.room === W.room && Math.hypot(p.x - c.x, p.y - c.y) < c.r + p.r * 0.5) { if (hurtPlayer(p, c.dmg, src, by) && c.kb) pushPlayer(p, c.x, c.y, c.kb); }
  }
  W.tele = W.tele.filter(c => !c.done); if (W.boss) W.boss.hitBy = '';
}

function updateRevive(dt) {
  const R0 = CFG.REVIVE;
  for (const p of W.players) {
    if (!p.down || p.gone) continue;
    // 驅魔神官（被動）在旁邊：救得比較快、救起來血比較多
    const helpers = alivePlayers().filter(q => q.room === p.room && dist(q, p) < R0.r);
    const rate = Math.max(1, ...helpers.map(q => passiveOf(q).revive || 1)), hp = Math.max(R0.hp, ...helpers.map(q => passiveOf(q).reviveHp || 0));
    p.rev = helpers.length ? p.rev + rate * dt / R0.time : Math.max(0, p.rev - dt / R0.time);
    if (p.rev >= 1) {
      p.down = false; p.rev = 0; p.hp = p.maxhp * hp; p.inv = R0.inv; emitFx({ k: 'revive', s: p.slot, x: Math.round(p.x), y: Math.round(p.y), rm: p.room });
    }
  }
}

function checkEnd() {
  const fr = fightRoom();
  if (W.boss && W.boss.hp <= 0 && isLastFloor() && fr && ROOM_KINDS[fr.kind].boss) return endFight(true);
  if (!W.players.some(p => !p.gone && (!p.down || p.rising > W.t))) return endFight(false);
}
function endFight(win, quit) {   // quit：自己結束的，不算輸給王
  if (win) { taskWin(Run.rooms[W.room]); gainSouls(Run.rooms[W.room]); } taskEnd(win, quit);
  W.mode = 'end'; Run.changed();
  W.result = { win, t: W.t, floor: Run.floor, boss: Run.boss, room: W.room, bossLeft: W.boss ? Math.max(0, W.boss.hp) / W.boss.maxhp : 1 };
  if (win) emitFx({ k: 'bossdie', x: Math.round(W.boss.x), y: Math.round(W.boss.y) });
  emitFx({ k: win ? 'win' : 'lose' });
}
