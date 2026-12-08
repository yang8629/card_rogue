// DECKSTRIKE · sim.js：戰鬥的模擬
//   房主（或單人）跑完整的世界：敵人、王、子彈、狀態、傷害
//   每個玩家自己的移動、翻牌出招、打中誰在自己的電腦算（stepPlayer），打中誰用 W.report 交給房主套用（applyAct）
//   這個檔案不碰畫面、不碰網路：畫面要做事就 emitFx；main.js 接上 W.onFx、W.onLocalFx、W.report、W.viewPos
'use strict';

const W = {
  mode: 'idle',      // 'fight'（在房間裡，打仗或整理）| 'end'
  t: 0, players: [], enemies: [], boss: null, eb: [], lobs: [], tele: [], orbs: [], stones: [],
  waveT: 0, started: false, pending: [], hpMul: 1, nextId: 1, stats: {}, result: null,
  room: null,        // 正在打架（走流程）的房間；同時只有一間。怪、子彈、預兆都屬於這間
  stepOn: false, stepT: 0,   // 流程現在這一步開始了沒、開始多久
  onFx: null, onLocalFx: null,
  report: null,      // (p, msg)：自己的招打中誰 → 交給房主（單人、房主直接 applyAct）
  viewPos: e => e,   // 出招判定用的敵人位置（隊友那邊用畫面上的位置：看到什麼就打到什麼）
};
const emitFx = ev => { if (W.onFx) W.onFx(ev); };
const emitLocal = ev => { if (W.onLocalFx) W.onLocalFx(ev); };
const nid = () => W.nextId++;
const A = CFG.ARENA, S = CFG.STATUS;

function worldStart(roster) {
  const n = roster.length;
  Object.assign(W, { mode: 'fight', t: 0, enemies: [], boss: null, eb: [], lobs: [], tele: [], orbs: [], stones: [], nextId: 1, result: null, hpMul: 1 + CFG.HP_PER_PLAYER * (n - 1), pending: [], room: null, stepOn: false, stepT: 0 });
  W.players = roster.map((r, i) => {
    const ch = CHARS[r.char] ? r.char : 'blade', C = CHARS[ch];
    return {
      slot: r.slot, name: r.name, char: ch, color: CFG.COLORS[(r.slot - 1) % CFG.COLORS.length],
      x: A.w / 2 + (i - (n - 1) / 2) * 70, y: A.h / 2 + 120, r: CFG.PLAYER.r, aim: -Math.PI / 2, aimX: A.w / 2, aimY: 0,
      vx: 0, vy: 0, kx: 0, ky: 0, dashT: 0, dashCd: 0, dInv: 0, inv: 1, hp: C.hp, maxhp: C.hp, down: false, rev: 0, gone: false,
      str: 0, strT: 0, strBy: 0, armor: 0, cd: 0, act: null,
      // 牌（自己電腦）：牌堆、被打中換來的下一張（反擊架式）、打中後再出手的那幾段、往後跳、問門的冷卻
      pile: [], force: null, later: [], hopT: 0, hopA: 0, askT: 0, idle: 0,   // idle：多久沒翻牌（起手式）
      prime: 0,   // 蓄爆存了幾層（房主算，快照送）
      chain: 0,   // 連擊存了幾層（自己電腦算，跟牌堆一樣；用掉時跟著打中的回報一起送給房主）
      room: 0, go: null, enterT: 0,   // 在哪間、正在往哪走（{ to, d, t }）、什麼時候進來的
    };
  });
  W.stats = {};
  for (const p of W.players) W.stats[p.slot] = { dmg: 0, assist: 0, poison: 0, taken: 0, downs: 0, heal: 0, status: { vuln: 0, weak: 0, poison: 0, str: 0 }, played: {} };
  Run.init(roster);
  startFloor(0);
}

const alivePlayers = () => W.players.filter(p => !p.down && !p.gone);
// 在打架那間、還站著的人（怪只打得到、只追這些人；在別間的隊友不受影響）
const fighters = () => alivePlayers().filter(p => p.room === W.room);
// p 打得到的敵人：人在打架那間才有
const foesOf = p => (p && W.room != null && p.room === W.room ? allEnemies() : []);
const playerBySlot = s => W.players.find(p => p.slot === s);
const allEnemies = () => (W.boss && W.boss.hp > 0 && !W.boss.under ? [W.boss] : []).concat(W.enemies.filter(e => !e.dead && !(e.spawnT > 0)));
const enemyById = id => (W.boss && W.boss.id === id ? W.boss : W.enemies.find(e => e.id === id));

// ---------- 傷害與狀態 ----------
// 骷髏盾兵：從正面來的攻擊擋掉（被打暈時盾放下）
function shieldBlocks(e, from) {
  if (e.type !== 'shield' || e.stun > 0 || !from) return false;
  return Math.abs(angDiff(e.a, angTo(e, from))) < ENEMIES.shield.arc / 2;
}

// 打敵人：(基礎傷害 ＋ 力量) × 易傷；mods＝招式資料（帶狀態：vuln/weak 秒數、poison 層數、stun、kb、heavy）
function hitEnemy(e, base, slot, mods = {}) {
  if (!e || e.dead || e.hp <= 0) return 0;
  const P = playerBySlot(slot), st = W.stats[slot], boss = e === W.boss;
  if (!mods.ignoreShield && shieldBlocks(e, mods.from)) {
    emitFx({ k: 'block', x: Math.round(e.x + Math.cos(e.a) * e.r), y: Math.round(e.y + Math.sin(e.a) * e.r) });
    if (mods.breakShield) { e.stun = mods.stun || 1; e.st = 'move'; e.t = 0; emitFx({ k: 'guardbreak', x: Math.round(e.x), y: Math.round(e.y) }); }
    return 0;
  }
  const str = P && P.str > 0 && !mods.noStr ? P.str : 0;
  const vul = e.vuln > 0 ? S.vuln.mul : 1;
  const dmg = (base + str * S.str.per) * vul;
  if (dmg > 0) {
    e.hp -= dmg; e.flash = 0.1;
    if (st) st.dmg += dmg;
    // 隊友加成：別人上的易傷、別人給的力量，多打出來的那部分記在他名下（slot 0＝不是玩家打的，例如爆屍炸到別的蟲，不算幫誰）
    if (vul > 1 && slot && e.vulnBy && e.vulnBy !== slot && W.stats[e.vulnBy]) W.stats[e.vulnBy].assist += dmg - dmg / vul;
    if (str && P.strBy && P.strBy !== slot && W.stats[P.strBy]) W.stats[P.strBy].assist += str * S.str.per * vul;
    emitFx({ k: 'num', x: Math.round(e.x + rand(-10, 10)), y: Math.round(e.y - e.r), v: Math.round(dmg), c: vul > 1 ? '#ffb14a' : '#ffffff', big: mods.heavy || mods.big ? 1 : 0 });
  }
  if (mods.vuln) { e.vuln = Math.max(e.vuln, mods.vuln); e.vulnBy = slot; if (st) st.status.vuln++; }
  if (mods.weak) { e.weak = Math.max(e.weak, mods.weak); e.weakBy = slot; if (st) st.status.weak++; }
  if (mods.poison) { e.poison += mods.poison; e.poisonBy = slot; if (st) st.status.poison += mods.poison; }
  if (!boss) {
    if (mods.stun) { e.stun = Math.max(e.stun, mods.stun); e.st = 'move'; e.t = 0; }
    if (mods.kb && mods.from) { const a = mods.kbA != null ? mods.kbA : angTo(mods.from, e); e.kx += Math.cos(a) * mods.kb; e.ky += Math.sin(a) * mods.kb; }
    if (mods.wallDmg) e.slam = { t: CFG.CARD.slamT, by: slot, dmg: mods.wallDmg, stun: mods.wallStun, pile: mods.pile };
  }
  checkDeath(e);
  return dmg;
}
// 撞牆：被衝撞推出去的怪撞到牆、柱子（連環撞：別的怪）；王推不動，直接當撞上去
function slamHit(e, dmg, stun, by) {
  emitFx({ k: 'wallslam', x: Math.round(e.x), y: Math.round(e.y) });
  hitEnemy(e, dmg, by, { stun, heavy: 1, ignoreShield: 1 });
}
function slamCheck(e, hitWall, dt) {
  const s = e.slam;
  if (!s) return;
  s.t -= dt;
  const fast = Math.hypot(e.kx, e.ky) > CFG.CARD.slamV, other = s.pile && fast ? W.enemies.find(o => o !== e && !o.dead && !(o.spawnT > 0) && dist(o, e) < o.r + e.r + 2) : null;
  if (fast && (hitWall || e.bumped || other)) {
    e.slam = null; e.kx = e.ky = 0;
    for (const q of other ? [e, other] : [e]) slamHit(q, s.dmg, s.stun, s.by);
  } else if (s.t <= 0) e.slam = null;
}
function checkDeath(e) {
  if (e.hp > 0 || e.dead || e === W.boss) return;
  e.dead = true;
  if (e.xp) gainXp(e.xp);
  emitFx({ k: 'die', x: Math.round(e.x), y: Math.round(e.y), big: e.r > 14 ? 1 : 0 });
}

const passiveOf = p => CHARS[p.char].passive || {};
function hurtPlayer(p, dmg, src) {
  if (!p || p.down || p.gone) return false;
  // 架勢（出招方式）：擺架勢時被打到 → 不扣血、馬上反擊（房主這邊的角色直接改；隊友的角色由他的電腦收到 counter 事件再做，OWN_FX）
  if (p.stance) {
    if (p.act && p.act.kind === 'stance') p.act.hit = 1;
    if (!(W.t - (p.cntT || -9) < 0.5)) { p.cntT = W.t; emitFx({ k: 'counter', s: p.slot, x: Math.round(p.x), y: Math.round(p.y) }); }
    return false;
  }
  if (p.inv > 0 || p.dInv > 0) return false;
  if (p.exposeT > W.t) dmg *= CFG.CARD.exposeMul;   // 破綻（代價）
  if (src && src.weak > 0) dmg *= S.weak.mul;
  dmg *= passiveOf(p).hurtMul || 1;   // 守墓騎士（被動）
  const absorbed = Math.min(p.armor, dmg);
  p.armor -= absorbed; dmg -= absorbed;
  p.hp -= dmg; p.inv = CFG.PLAYER.hitInv;
  W.stats[p.slot].taken += dmg;
  emitFx({ k: 'hurt', s: p.slot, x: Math.round(p.x), y: Math.round(p.y), v: Math.round(dmg), arm: absorbed > 0 ? 1 : 0 });
  onMyHurt(p);   // 隊友的角色：他的電腦收到 hurt 事件再做一次（OWN_FX）
  if (p.hp <= 0) {
    p.hp = 0; p.down = true; p.rev = 0; p.act = null; W.stats[p.slot].downs++;
    emitFx({ k: 'down', s: p.slot, x: Math.round(p.x), y: Math.round(p.y) });
  }
  return true;
}

// 推開玩家：隊友的角色在他自己的電腦上動，所以發事件給他
function pushPlayer(p, fx, fy, speed) {
  const a = Math.atan2(p.y - fy, p.x - fx), vx = Math.cos(a) * speed, vy = Math.sin(a) * speed;
  p.kx += vx; p.ky += vy;
  emitFx({ k: 'push', s: p.slot, vx: Math.round(vx), vy: Math.round(vy) });
}

// 給隊友的東西（特性接力、充能）：新增一種只加一行；右鍵本來就有的（力量、護甲＝戰吼）不放這裡
//   give(隊友, 給的人) 回傳畫面上寫的字；own：這個東西在隊友自己電腦算（連擊、右鍵冷卻），要照 OWN_FX.gift 改
const GIFTS = {
  chain: { own: 1, give: q => { q.chain = Math.min(CFG.CARD.chainMax, (q.chain || 0) + 1); return `連擊 ${q.chain}`; } },
  cd: { own: 1, give: q => { q.cd = Math.max(0, (q.cd || 0) - CFG.CARD.giftCd); return `右鍵 -${CFG.CARD.giftCd} 秒`; } },
};
// 牌打中之後在房主算的效果（主刀、至少打中一隻才算）：上甲、蓄爆、給隊友
//   甲擊要在扣血前算（slamBonus），所以不在這裡；at：從哪裡算距離（丟的算落點）
function cardEffects(p, def, at, got) {
  if (def.orb) dropOrbs(p, got);
  if (def.plate) p.armor = Math.min(S.armor.max, p.armor + CFG.CARD.plateArm);
  if (def.prime) p.prime = Math.min(CFG.CARD.primeMax, (p.prime || 0) + 1);
  for (const g of def.gift || []) for (const q of alivePlayers()) {
    if (q === p || q.room !== p.room || Math.hypot(q.x - at.x, q.y - at.y) > CFG.CARD.giftR) continue;
    const txt = GIFTS[g].give(q, p);   // 房主自己的角色、node 測試直接改；own 的別台電腦照 OWN_FX.gift 改
    emitFx({ k: 'gift', g, s: q.slot, by: p.slot, txt, x: Math.round(q.x), y: Math.round(q.y) });
  }
}
// 光球：掉在被打中的怪旁邊，走過去撿才回血
function dropOrbs(p, got) {
  const K = CFG.CARD;
  for (const e of (got || []).slice(0, K.orbMax)) {
    if (W.orbs.filter(o => o.rm === p.room).length >= K.orbCap) break;
    const a = Math.random() * 6.28;
    W.orbs.push({ id: nid(), slot: p.slot, rm: p.room, x: clamp(e.x + Math.cos(a) * e.r, 20, A.w - 20), y: clamp(e.y + Math.sin(a) * e.r, 20, A.h - 20), t: 0 });
  }
}
function healBy(q, v, by) {
  v = Math.min(q.maxhp - q.hp, v);
  if (v <= 0) return 0;
  q.hp += v; if (W.stats[by]) W.stats[by].heal += v;   // 結算算在驅魔神官身上
  emitFx({ k: 'heal', s: q.slot, v: Math.round(v), x: Math.round(q.x), y: Math.round(q.y) });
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
// 甲擊：把護甲全部變成這一刀的傷害（打中才用掉）
function slamBonus(p, def) {
  if (!def.slam || !(p.armor > 0)) return 0;
  const n = Math.round(p.armor * CFG.CARD.slamMul); p.armor = 0;
  emitFx({ k: 'slam', s: p.slot, n, x: Math.round(p.x), y: Math.round(p.y) });
  return n;
}
// 連擊用掉時多打的傷害（cb＝用掉幾層；隊友送來的也照上限算）
const nearOrbs = (p, r) => W.orbs.filter(o => o.rm === p.room && Math.hypot(o.x - p.x, o.y - p.y) <= r);
const chainDmg = cb => Math.min(CFG.CARD.chainMax, Math.max(0, +cb || 0)) * CFG.CARD.chainDmg;
// 牌上顯示的傷害，要跟 hitEnemy 實際扣的一樣（易傷看目標，不算）
//   last 一輪最後一張；p 持有者；next 下一張（才算連擊、甲擊）
function realDmg(c, last, p, next) {
  let d = cardDef(c);
  if (last && d.heavyshot) d = heavyDef(d);
  if (!p) return d.dmg;
  const ch = next && !d.chain && !d.purge ? chainDmg(p.chain) : 0, slam = next && d.slam && p.armor > 0 ? Math.round(p.armor * CFG.CARD.slamMul) : 0;
  return d.dmg + ch + slam + (p.str > 0 ? p.str * S.str.per : 0);
}
function giveStr(p, n, by) {
  p.str += n; p.strT = S.str.dur; p.strBy = by;
  if (W.stats[by]) W.stats[by].status.str += n;
}

// ---------- 套用玩家的招（房主） ----------
// m = { k: 'hit', key, ids, a, cb? } | { k: 'lob', key, tx, ty, cb? }（cb：這一刀用掉幾層連擊） | { k: 'play', key } | { k: 'detonate' } | { k: 'roar' }（衝撞停下的戰吼） | { k: 'repair' } | { k: 'dash' }
//   | { k: 'door', d, x, y } | { k: 'crack', x, y } | { k: 'down', x, y }（走進門、打開裂牆、跳進往下一層的洞；帶著自己電腦上的位置）
const posOf = (p, m) => (m && Number.isFinite(m.x) && Number.isFinite(m.y) ? { x: m.x, y: m.y } : p);
const ACT_APPLY = {
  hit(p, m) {
    const def = moveDef(p, m.key);
    if (!def || !Array.isArray(m.ids)) return;
    const a = +m.a || 0;
    // 突進斬從背後看是從起點砍過來的：骷髏盾兵照起點判斷擋不擋
    const from = def.dist && !def.push ? { x: p.x - Math.cos(a) * def.dist, y: p.y - Math.sin(a) * def.dist } : p;
    const main = !/\.p/.test(m.key), got = m.ids.slice(0, 30).map(enemyById).filter(e => e && dist(e, p) <= (def.range || def.dist || 100) + e.r + 160);   // 太遠的不算（隊友畫面和房主差太多）
    if (!got.length) return;
    const extra = chainDmg(m.cb) + (main ? slamBonus(p, def) : 0);
    for (const e of got) {
      hitEnemy(e, def.dmg + extra, p.slot, Object.assign({ from }, def, extra ? { big: 1 } : null, def.push ? { kbA: a } : null));
      if (def.wallDmg && e === W.boss) slamHit(e, def.wallDmg, 0, p.slot);
    }
    if (m.key === 'rmb' && def.reap && got.some(e => e.dead)) { p.cd = 0; emitFx({ k: 'reap', s: p.slot, x: Math.round(p.x), y: Math.round(p.y) }); }
    if (main) cardEffects(p, def, p, got);
  },
  lob(p, m) {
    const L = moveDef(p, m.key);
    if (!L || L.shape !== 'lob') return;
    const tx = +m.tx || p.x, ty = +m.ty || p.y, d = Math.hypot(tx - p.x, ty - p.y), k = d > L.range ? L.range / d : 1;
    W.lobs.push({ id: nid(), slot: p.slot, key: m.key, cb: +m.cb || 0, x0: p.x, y0: p.y, x1: p.x + (tx - p.x) * k, y1: p.y + (ty - p.y) * k, t: 0, dur: L.fly, fz: L.fuse || 0 });   // fz：埋設，落地後幾秒才炸
  },
  // 翻了哪張牌（統計：每種牌翻到幾次）
  play(p, m) {
    const x = KEY_RE.exec(String(m.key)), c = x && (x[1] ? findCard(p.slot, +x[1]) : { id: x[2] });
    if (c && CARDS[c.id]) { const P = W.stats[p.slot].played; P[c.id] = (P[c.id] || 0) + 1; }
    const d = moveDef(p, String(m.key));
    if (d && d.expose) p.exposeT = W.t + d.expose;   // 破綻（代價）：被打多扣（hurtPlayer）
  },
  // 斬彈（特性）：揮到的敵人子彈消失
  cut(p, m) {
    const def = moveDef(p, m.key), a = +m.a || 0;
    if (!def || !def.deflect) return;
    for (const b of W.eb) if (!b.dead && inShape(p, def, a, b)) { b.dead = true; W.stats[p.slot].cut = (W.stats[p.slot].cut || 0) + 1; emitFx({ k: 'block', x: Math.round(b.x), y: Math.round(b.y) }); }
    W.eb = W.eb.filter(b => !b.dead);
  },
  detonate(p) {
    // 蓄爆（特性）：存的層數讓這次每層毒多打，用完歸零
    const D = moveDef(p, 'rmb'), r = D.r, got = foesOf(p).filter(e => e.poison > 0 && dist(e, p) <= r), per = D.per + (p.prime || 0) * CFG.CARD.primePer;
    p.prime = 0;
    emitFx({ k: 'detonate', x: Math.round(p.x), y: Math.round(p.y), r: Math.round(r), rm: p.room });
    for (const e of got) {
      const n = e.poison; e.poison = D.linger ? Math.floor(n / 2) : 0; e.popped = n;
      emitFx({ k: 'pop', x: Math.round(e.x), y: Math.round(e.y), n });
      hitEnemy(e, n * per, p.slot, { ignoreShield: 1, heavy: 1, noStr: 1 });
    }
    if (D.blast) for (const e of foesOf(p)) if (dist(e, p) <= r) hitEnemy(e, 0, p.slot, { kb: D.blast, from: p, ignoreShield: 1 });
  },
  dash() {},
  stone(p, m) {
    const def = moveDef(p, m.key), K = CFG.CARD;
    if (!def || !def.stone || !Number.isFinite(m.x) || !Number.isFinite(m.y) || Math.hypot(m.x - p.x, m.y - p.y) > def.range + 200) return;
    const mine = W.stones.filter(s => s.slot === p.slot);
    if (mine.length >= K.stoneMax) W.stones = W.stones.filter(s => s !== mine[0]);
    W.stones.push({ id: nid(), slot: p.slot, rm: p.room, x: clamp(m.x, K.stoneR, A.w - K.stoneR), y: clamp(m.y, K.stoneR, A.h - K.stoneR), r: K.stoneR, t: 0, life: K.stoneLife });
  },
  // 衝撞自己撞到牆、柱子、墓碑：震一圈，撞到的墓碑碎掉
  quake(p, m) {
    const D = moveDef(p, 'rmb'), at = posOf(p, m);
    if (!D.quakeR || Math.hypot(at.x - p.x, at.y - p.y) > 200) return;
    emitFx({ k: 'quake', x: Math.round(at.x), y: Math.round(at.y), r: D.quakeR, rm: p.room });
    for (const e of foesOf(p)) if (dist(e, at) <= D.quakeR + e.r) hitEnemy(e, D.quakeDmg, p.slot, { stun: D.quakeStun, heavy: 1, ignoreShield: 1 });
    const broke = W.stones.filter(s => s.rm === p.room && Math.hypot(s.x - at.x, s.y - at.y) < s.r + p.r + 20);
    for (const s of broke) emitFx({ k: 'stone', x: Math.round(s.x), y: Math.round(s.y), rm: s.rm });
    W.stones = W.stones.filter(s => !broke.includes(s));
  },
  // 祈禱：照房主這邊的光球算
  repair(p) {
    const R0 = moveDef(p, 'rmb');
    if (!R0 || R0.kind !== 'repair') return;
    const got = nearOrbs(p, R0.pull);
    if (!got.length) return;
    for (const o of got) o.done = true;
    W.orbs = W.orbs.filter(o => !o.done);
    emitFx({ k: 'repair', s: p.slot, n: got.length, x: Math.round(p.x), y: Math.round(p.y), r: R0.r, rm: p.room, from: got.slice(0, 12).map(o => [Math.round(o.x), Math.round(o.y)]) });
    for (const q of alivePlayers()) if (q.room === p.room && dist(q, p) <= R0.r) { healBy(q, got.length * R0.per, p.slot); if (R0.armorPer) q.armor = Math.min(S.armor.max, q.armor + got.length * R0.armorPer); }
  },
  roar(p) {
    const R0 = moveDef(p, 'rmb').roar;
    if (!R0) return;
    const r = R0.r;
    emitFx({ k: 'roar', s: p.slot, x: Math.round(p.x), y: Math.round(p.y), r: Math.round(r), rm: p.room });
    for (const q of alivePlayers()) if (q.room === p.room && dist(q, p) <= r) { giveStr(q, R0.str, p.slot); q.armor = Math.min(S.armor.max, q.armor + R0.armor); }
    for (const e of foesOf(p)) if (dist(e, p) <= r + 120) { e.taunt = R0.taunt; e.tauntBy = p.slot; }
  },
  // 走過門：只有自己過去；那間還沒打完、又有人在別間打架 → 進不去
  door(p, m) {
    const room = roomOf(p);
    if (p.go || owesPick(p.slot) || !roomCalm(room) || !openDoors(room).includes(m.d) || W.t - (p.enterT || 0) < 1) return;
    const at = posOf(p, m), to = Run.rooms[room.doors[m.d]];
    if (outBy(at, m.d) < CFG.RUN.hall - 20) return;
    if (!canEnter(to)) { emitFx({ k: 'busy', s: p.slot }); return; }
    const s = roomShift(m.d); p.x = at.x - s.x; p.y = at.y - s.y;
    enterRoom(p, to.id, m.d, s);
  },
  crack(p, m) {
    const room = roomOf(p);
    if (!room || !room.hidden || room.revealed || !roomCalm(room)) return;
    const dp = doorPos(room.hidden), at = posOf(p, m);
    if (Math.hypot(at.x - dp.x, at.y - dp.y) > CFG.RUN.crackR + 120) return;
    room.revealed = 1; Run.rooms[room.doors[room.hidden]].known = 1;
    emitFx({ k: 'crack', x: Math.round(dp.x), y: Math.round(dp.y), rm: room.id });
    Run.changed();
  },
  // 跳進往下一層的洞：全隊倒數一起往下（換層大家都要走）
  down(p, m) {
    const room = roomOf(p);
    if (p.go || owesPick(p.slot) || !room || !room.stairs || dist(posOf(p, m), { x: A.w / 2, y: A.h / 2 }) >= 120) return;
    const team = W.players.filter(q => !q.gone), t = team.length > 1 ? CFG.RUN.doorWait : CFG.RUN.soloWait;   // 一個人玩不用等隊友
    for (const q of team) { q.go = null; startTravel(q, 'down', null, t); }
  },
};
// 只有人在打架那間才算的招（打中、丟出去、引爆）：剛走出去的那台電腦可能還送過來
const FIGHT_ACTS = new Set(['hit', 'lob', 'detonate', 'cut', 'stone', 'quake']);
function applyAct(p, m) {
  if (!p || p.down || p.gone || W.mode !== 'fight' || !m || !ACT_APPLY[m.k]) return;
  if (FIGHT_ACTS.has(m.k) && p.room !== W.room) return;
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
  push(p, ev) { if (ev.s === p.slot) { p.kx += ev.vx; p.ky += ev.vy; } },
  enter(p, ev) {
    if (ev.s === p.slot && ev.sh) { p.room = ev.id; p.x -= ev.sh[0]; p.y -= ev.sh[1]; p.chain = 0; p.askT = 0.5; return; }
    const at = ev.ps && ev.ps[p.slot];
    if (at) p.room = ev.id;
    if (!at) return;
    [p.x, p.y] = at; p.act = null; p.later = []; p.kx = p.ky = 0; p.inv = Math.max(p.inv, 1); p.askT = 1; p.chain = 0;
  },
  hurt(p, ev) { if (ev.s === p.slot) onMyHurt(p); },
  reap(p, ev) { if (ev.s === p.slot) p.cd = 0; },
  counter(p, ev) { if (ev.s === p.slot && p.act && p.act.kind === 'stance') p.act.hit = 1; },
  // 隊友給我的東西裡，在我自己電腦算的（連擊）
  gift(p, ev) { if (ev.s === p.slot && GIFTS[ev.g] && GIFTS[ev.g].own) GIFTS[ev.g].give(p, playerBySlot(ev.by) || p); },
};
function applyOwnFx(p, ev) { if (p && OWN_FX[ev.k]) OWN_FX[ev.k](p, ev); }

// ---------- 自己的角色：移動、衝刺、翻牌出招（在自己的電腦算） ----------
// inp = { mx, my, dash, lmb（按住）, lmbP（這幀按下）, rmb（這幀按下）, aim, ax, ay（準星的世界座標） }
function stepPlayer(p, inp, dt) {
  const P = CFG.PLAYER, D = P.dash, C = CHARS[p.char];
  p.dashCd = Math.max(0, p.dashCd - dt); p.dashT = Math.max(0, p.dashT - dt); p.rushT = Math.max(0, (p.rushT || 0) - dt); p.dInv = Math.max(0, p.dInv - dt);
  p.cd = Math.max(0, p.cd - dt); p.hopT = Math.max(0, p.hopT - dt); p.askT = Math.max(0, p.askT - dt);
  // 按鍵緩衝：揮砍中、冷卻快好時按的鍵先記住，能出的時候馬上出
  const B = P.buffer;
  p.bufL = inp.lmbP ? B : Math.max(0, (p.bufL || 0) - dt);
  p.bufR = inp.rmb ? B : Math.max(0, (p.bufR || 0) - dt);
  p.bufD = inp.dash ? B : Math.max(0, (p.bufD || 0) - dt);
  if (p.down || p.gone) { p.vx = p.vy = p.kx = p.ky = 0; p.act = null; p.later = []; return; }
  // 起手式（遺物）：停手夠久，下一張回到第一張
  p.idle = (p.idle || 0) + dt;
  if (p.idle >= CFG.DECK.reset && p.pile.length && hasRelic(p.slot, 'opener')) p.pile = [];
  p.rollT = Math.max(0, (p.rollT || 0) - dt);
  if (p.recast) { p.recast.t -= dt; if (p.recast.t <= 0 || p.recast.rm !== p.room) p.recast = null; }
  if (!(p.act && p.act.lockAim)) p.aim = inp.aim;
  p.aimX = inp.ax; p.aimY = inp.ay;
  let mx = inp.mx, my = inp.my; const l = Math.hypot(mx, my);
  if (l > 1) { mx /= l; my /= l; }
  // 衝刺：可以取消揮砍（突進斬中不行）；蓄力中衝刺不會中斷蓄力；閃身（遺物）：跳過下一張牌
  if (p.bufD > 0 && p.dashCd <= 0 && !(p.act && p.act.lockAim)) {
    if (!(p.act && p.act.kind === 'hold')) p.act = null;
    p.bufD = 0; p.hitStop = 0; p.hopT = 0;
    const rush = passiveOf(p).rush; if (rush) p.rushT = D.time + rush[0];   // 竊影者（被動）：衝刺完一小段時間出招加快
    p.dashT = D.time; p.dashCd = D.cd; p.dInv = D.inv; p.dashA = l > 0.1 ? Math.atan2(my, mx) : p.aim;
    if (hasRelic(p.slot, 'sidestep')) { skipCard(p); emitLocal({ k: 'skip', s: p.slot, x: Math.round(p.x), y: Math.round(p.y) }); }
  }
  if (p.act && p.act.kind === 'hold') p.act.held = !!inp.lmb;
  if (p.dashT <= 0 && p.hopT <= 0) {
    const free = !p.act || (p.act.kind === 'card' && p.act.t >= p.act.def.cancel && !p.hitStop);
    if (p.bufR > 0 && (p.cd <= 0 || p.recast) && free) { p.bufR = 0; startRmb(p, mx, my); }
    else if ((inp.lmb || p.bufL > 0) && free) { p.bufL = 0; startCard(p); }
  }
  // 打中的停頓：招式的時間和往前踏都停一下
  const stop = p.hitStop > 0;
  if (stop) p.hitStop = Math.max(0, p.hitStop - dt);
  if (p.act) stepAct(p, stop ? 0 : dt);
  stepLater(p, stop ? 0 : dt);
  // 速度：衝刺 > 往後跳 > 招式自帶的位移（往前踏、突進斬）> 走路（出招時走路變慢）
  let vx, vy;
  if (p.dashT > 0) { vx = Math.cos(p.dashA) * D.speed; vy = Math.sin(p.dashA) * D.speed; }
  else if (p.hopT > 0) { const sp = CFG.CARD.hop / CFG.CARD.hopT; vx = Math.cos(p.hopA) * sp; vy = Math.sin(p.hopA) * sp; }
  else if (p.act && p.act.moveT && p.act.t < p.act.moveT) { const k = stop ? 0 : 1; vx = p.act.vx * k; vy = p.act.vy * k; }
  else { const sp = rooted(p) ? 0 : C.speed * (p.act && !(C.passive && C.passive.noSlow) ? P.actSlow : 1); vx = mx * sp; vy = my * sp; }   // 盜墓遊俠（被動）出招不減速；祈禱、架勢、硬直時不能動
  p.vx = vx; p.vy = vy;
  p.stance = p.act && p.act.kind === 'stance' ? 1 : 0;   // 架勢：送給房主（net.js 的 in），被打到時房主才知道要反擊
  const x0 = p.x, y0 = p.y;
  moveIn(p, p.x + (vx + p.kx) * dt, p.y + (vy + p.ky) * dt);
  pushOutOfPillars(p);
  const act = p.act;
  if (act && act.quake && act.t > 0.03 && act.t < act.dur && Math.hypot(p.x - x0, p.y - y0) < Math.hypot(vx, vy) * dt * 0.5) {
    act.t = act.dur; report(p, { k: 'quake', x: Math.round(p.x + Math.cos(act.a) * p.r), y: Math.round(p.y + Math.sin(act.a) * p.r) });
  }
  if (!(p.act && p.act.lockAim) && p.dashT <= 0) pushOutOfEnemies(p);
  const k = decay(0.003, dt); p.kx *= k; p.ky *= k;
  askRoom(p);
}

// 能走的地方：房間＋開著的門外的走道；隔壁進得去才能走到底、踏進隔壁一點（踏進去就請房主換房間）
function walkBoxes(p) {
  const r = p.r, room = roomOf(p), B = [[r, r, A.w - r, A.h - r]];
  if (!room || !roomCalm(room)) return B;
  const H = CFG.RUN.hall, half = CFG.RUN.door / 2 - r;
  for (const d of openDoors(room)) {
    const dp = doorPos(d), deep = canEnter(Run.rooms[room.doors[d]]) && !owesPick(p.slot) ? H + 3 * r : H - r;
    if (d === 'e') B.push([A.w - r - 1, dp.y - half, A.w + deep, dp.y + half]);
    else if (d === 'w') B.push([-deep, dp.y - half, r + 1, dp.y + half]);
    else if (d === 's') B.push([dp.x - half, A.h - r - 1, dp.x + half, A.h + deep]);
    else B.push([dp.x - half, -deep, dp.x + half, r + 1]);
  }
  return B;
}
function moveIn(p, nx, ny) {
  const B = walkBoxes(p), at = (x, y) => B.find(b => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]);
  let b = at(p.x, p.y);
  if (!b) { b = B[0]; p.x = clamp(p.x, b[0], b[2]); p.y = clamp(p.y, b[1], b[3]); }   // 門關了還站在走道上：推回房間
  p.x = at(nx, p.y) ? nx : clamp(nx, b[0], b[2]);
  b = at(p.x, p.y) || b;
  p.y = at(p.x, ny) ? ny : clamp(ny, b[1], b[3]);
}

// 平靜的房間：走過門 → 請房主換房間；站在往下一層的洞上 → 往下一層（每 0.5 秒最多問一次）
//   還有獎勵沒選、隔壁進不去：走到走道一半就提示
function askRoom(p) {
  const room = roomOf(p);
  if (p.askT > 0 || p.go || !roomCalm(room)) return;
  let m = null;
  const d = openDoors(room).find(d => outBy(p, d) > CFG.RUN.hall / 2);
  if (d) {
    if (owesPick(p.slot)) { p.askT = 0.5; emitLocal({ k: 'pickFirst', s: p.slot }); return; }
    if (!canEnter(Run.rooms[room.doors[d]])) { p.askT = 0.5; emitLocal({ k: 'busy', s: p.slot }); return; }
    if (outBy(p, d) > CFG.RUN.hall) m = { k: 'door', d };   // 帶著自己的位置（房主那邊的可能是舊的）
  }
  if (!m && room.stairs && Math.hypot(p.x - A.w / 2, p.y - A.h / 2) < 50) m = { k: 'down' };
  if (!m) return;
  p.askT = 0.5;
  if (owesPick(p.slot)) emitLocal({ k: 'pickFirst', s: p.slot });
  else report(p, Object.assign(m, { x: Math.round(p.x), y: Math.round(p.y) }));
}

// 角色不能穿過敵人（衝刺、突進斬可以）
function pushOutOfEnemies(p) {
  for (const e of foesOf(p)) {
    const v = W.viewPos(e), d = Math.hypot(p.x - v.x, p.y - v.y), R0 = p.r + e.r - 2;
    if (d < R0 && d > 0.01) { p.x = v.x + (p.x - v.x) / d * R0; p.y = v.y + (p.y - v.y) / d * R0; }
  }
}

// 翻一張牌出招：格擋＝出手時無敵一下；往前踏＝打中前往前移
const rooted = p => !!p.act && (p.act.root || (p.act.def && p.act.def.stiff && p.act.kind === 'card' && p.act.t >= p.act.dur - p.act.def.stiff));
function startCard(p) {
  const nx = drawCard(p);
  if (!nx || !nx.card) return;
  p.idle = 0;
  const def = moveDef(p, nx.key);
  if (!def) return;
  // 蓄力、架勢（出招方式）：先進準備（stepAct），放開／被打到／時間到才變成真正的那一刀
  if (def.hold || def.stance) {
    p.act = { kind: def.hold ? 'hold' : 'stance', key: nx.key, def, t: 0, dur: def.hold || def.stance, a: p.aim, held: true, root: !!def.stance };
    if (def.stance) p.dInv = Math.max(p.dInv, def.stance);
    emitLocal({ k: 'prep', s: p.slot, m: p.act.kind, x: Math.round(p.x), y: Math.round(p.y) });
    return;
  }
  strike(p, nx.key);
}
// 準備結束 → 出手：蓄力在代號加 ~格數；架勢被打到加 %
function releaseCard(p) {
  const act = p.act;
  if (act.kind === 'hold') strike(p, act.key.replace(/([!*^%]*)$/, '~' + Math.min(4, Math.floor(act.t / act.dur * 4 + 1e-6)) + '$1'));
  else strike(p, act.key + (act.hit ? '%' : ''));
}
function strike(p, key) {
  if (p.rollT > 0 && moveDef(p, key + '&')) { key += '&'; p.rollT = 0; }
  const def = moveDef(p, key), a = p.aim;
  p.act = null;
  if (!def) return;
  p.act = { kind: 'card', key, def, t: 0, dur: def.dur, a, done: false };
  // 清空（代價）：存的連擊丟掉、不加傷害
  if (def.purge && p.chain > 0) { p.chain = 0; emitLocal({ k: 'purge', s: p.slot, x: Math.round(p.x), y: Math.round(p.y) }); }
  // 沒有連擊的牌：出手就把存的連擊全部用掉（打空就浪費了）
  if (!def.chain && p.chain > 0) { p.act.cb = p.chain; p.chain = 0; emitLocal({ k: 'chainGo', s: p.slot, n: p.act.cb, x: Math.round(p.x), y: Math.round(p.y) }); }
  if (def.step) { const T = def.hitAt + 0.04; Object.assign(p.act, { moveT: T, vx: Math.cos(a) * def.step / T, vy: Math.sin(a) * def.step / T }); }
  if (def.parry) p.dInv = Math.max(p.dInv, def.parry);
  if (def.lunge) p.dInv = Math.max(p.dInv, p.act.moveT);   // 突進：衝的時候不會受傷
  if (def.expose) emitLocal({ k: 'expose', s: p.slot, x: Math.round(p.x), y: Math.round(p.y) });
  report(p, { k: 'play', key });
  emitLocal({ k: 'act', s: p.slot, key, a: +a.toFixed(2), x: Math.round(p.x), y: Math.round(p.y) });
}

// 衝過去的右鍵（突進斬、衝撞、翻滾）：照時間等速移動，衝的時候不會受傷、不轉向
function rushAct(p, kind, R0, a, dist, dur, more) {
  p.act = Object.assign({ kind, key: 'rmb', def: R0, t: 0, dur, a, x0: p.x, y0: p.y, moveT: dur, vx: Math.cos(a) * dist / dur, vy: Math.sin(a) * dist / dur, lockAim: 1 }, more);
  p.dInv = Math.max(p.dInv, dur + 0.1);
}
// 再按一次（不吃冷卻）：突進斬衝回出發的地方；連滾再滾一次
function recastRmb(p, mx, my) {
  const rc = p.recast, R0 = rmbDef(p);
  p.recast = null;
  if (rc.x != null) { const d = Math.hypot(rc.x - p.x, rc.y - p.y); rushAct(p, 'dashslash', R0, Math.atan2(rc.y - p.y, rc.x - p.x), d, R0.dur, { back: 1 }); }
  else rollAct(p, R0, mx, my);
  emitLocal({ k: 'act', s: p.slot, key: 'rmb', a: +p.act.a.toFixed(2), x: Math.round(p.x), y: Math.round(p.y) });
}
function rollAct(p, R0, mx, my) { rushAct(p, 'roll', R0, Math.hypot(mx, my) > 0.1 ? Math.atan2(my, mx) : p.aim + Math.PI, R0.dist, R0.dur); }
// 每種右鍵怎麼出手（自己電腦）；ok：現在能不能放（不能放就不進冷卻）
const RMB_START = {
  dashslash: { go(p, R0, a) { rushAct(p, 'dashslash', R0, a, R0.dist, R0.dur); } },
  ram: { go(p, R0, a) { rushAct(p, 'ram', R0, a, R0.dist, R0.dur, { got: [], quake: 1 }); } },
  roll: { go(p, R0, a, mx, my) { rollAct(p, R0, mx, my); if (R0.again) p.recast = { t: R0.again, rm: p.room }; } },
  detonate: { go(p, R0, a) { p.act = { kind: 'cast', key: 'rmb', t: 0, dur: 0.25, a }; report(p, { k: 'detonate' }); } },
  repair: {
    ok: (p, R0) => nearOrbs(p, R0.pull).length > 0, no: 'noorb',
    go(p, R0, a) { p.act = { kind: 'cast', key: 'rmb', t: 0, dur: R0.lock || 0.15, a, root: R0.lock > 0 }; report(p, { k: 'repair' }); },
  },
};
function startRmb(p, mx, my) {
  if (p.recast) { recastRmb(p, mx, my); return; }
  const R0 = rmbDef(p), a = p.aim, S0 = RMB_START[R0.kind];
  if (S0.ok && !S0.ok(p, R0)) { emitLocal({ k: S0.no, s: p.slot, x: Math.round(p.x), y: Math.round(p.y) }); return; }
  p.cd = R0.cd * (passiveOf(p).cdMul || 1);   // 祕術師（被動）
  S0.go(p, R0, a, mx, my);
  emitLocal({ k: 'act', s: p.slot, key: 'rmb', a: +a.toFixed(2), x: Math.round(p.x), y: Math.round(p.y) });
}

const reportHit = (p, key, ids, a, cb) => report(p, Object.assign({ k: 'hit', key, ids, a: +a.toFixed(3) }, cb ? { cb } : null));
// 一刀打出去（主刀和後面那幾段都走這裡）：丟的交給房主飛；其他照形狀找打中誰
//   local：主刀（不是後面那幾段）；cb：這一刀用掉的連擊層數
function cardHit(p, key, def, a, local, cb) {
  if (local && def.stone) report(p, { k: 'stone', key, x: Math.round(p.x + Math.cos(a) * def.range), y: Math.round(p.y + Math.sin(a) * def.range) });   // 墓碑在線的盡頭
  if (def.shape === 'lob') { report(p, Object.assign({ k: 'lob', key, tx: Math.round(p.aimX), ty: Math.round(p.aimY) }, cb ? { cb } : null)); return; }
  const ids = shapeHits(p, def, a);
  // 連擊的牌：主刀打中 +1 層、打空歸零
  if (local && def.chain) { p.chain = ids.length ? Math.min(CFG.CARD.chainMax, p.chain + 1) : 0; if (ids.length) emitLocal({ k: 'chain', s: p.slot, n: p.chain }); }
  if (local && def.deflect) report(p, { k: 'cut', key, a: +a.toFixed(2) });   // 斬彈：子彈在房主那邊，叫房主砍
  if (ids.length) {
    reportHit(p, key, ids, a, cb);
    // 手感：自己電腦馬上停頓＋火花（不等房主）；砍到盾只有一點點停頓
    const blocked = !def.ignoreShield && ids.every(id => { const e = enemyById(id); return e && shieldBlocks(e, p); });
    p.hitStop = Math.max(p.hitStop || 0, (def.hitStop || 0) * (blocked ? 0.5 : 1));
    if (W.onLocalHit) W.onLocalHit(p, ids, { a, def }, blocked);
  }
  // 密室：對著裂牆揮刀就打開
  const room = roomOf(p);
  if (local && room && room.hidden && !room.revealed && roomCalm(room)) { const dp = doorPos(room.hidden); if (Math.hypot(p.x - dp.x, p.y - dp.y) < CFG.RUN.crackR) report(p, { k: 'crack', x: Math.round(p.x), y: Math.round(p.y) }); }
}
function stepAct(p, dt) {
  const act = p.act, rush = passiveOf(p).rush;
  if (act.kind === 'hold' || act.kind === 'stance') {
    act.t += dt;
    if (act.kind === 'hold' ? !act.held || act.t >= act.dur : act.hit || act.t >= act.dur) releaseCard(p);
    return;
  }
  act.t += dt * (rush && p.rushT > 0 && act.kind === 'card' ? rush[1] : 1);
  if (act.kind === 'ram' && act.t < act.dur) {
    const front = foesOf(p).filter(e => !act.got.includes(e.id) && dist(W.viewPos(e), p) < p.r + e.r + 12 && Math.abs(angDiff(act.a, angTo(p, W.viewPos(e)))) < 1.3);
    if (front.length) {
      for (const e of front) act.got.push(e.id);
      reportHit(p, 'rmb', front.map(e => e.id), act.a);
      if (front.includes(W.boss)) act.t = act.dur;
    }
  }
  if (act.kind === 'card' && !act.done && act.t >= act.def.hitAt) {
    act.done = true;
    cardHit(p, act.key, act.def, act.a, true, act.cb);
    // 打中後再出手的那幾段（轉一圈、飛出去、多打一次）：排進 p.later，接下一張或衝刺都不會吃掉
    const base = act.key.replace(/~\d|[!*^%]/g, '');
    act.def.parts.forEach((pt, i) => p.later.push({ t: pt.at, key: base + '.p' + i, a: act.a }));
    if (act.def.hop) { p.hopT = CFG.CARD.hopT; p.hopA = act.a + Math.PI; p.dInv = Math.max(p.dInv, CFG.CARD.hopInv); }
  }
  if (act.t >= act.dur) {
    p.act = null;
    if (act.kind === 'dashslash' && (!act.back || act.def.backCut)) {
      const ids = segmentHits(foesOf(p), act.x0, act.y0, p.x, p.y, act.def.width);
      if (ids.length) reportHit(p, act.key, ids, act.a);
      if (ids.length && !act.back) p.recast = { t: act.def.back, x: act.x0, y: act.y0, rm: p.room };
    }
    if (act.kind === 'ram' && act.def.roar) report(p, { k: 'roar' });
    if (act.kind === 'roll') p.rollT = act.def.keep;
  }
}
function stepLater(p, dt) {
  if (!p.later.length) return;
  for (const L of p.later) {
    L.t -= dt;
    if (L.t > 0) continue;
    L.done = true;
    const def = moveDef(p, L.key);
    if (!def) continue;
    cardHit(p, L.key, def, L.a, false);
    emitLocal({ k: 'act', s: p.slot, key: L.key, a: +L.a.toFixed(2), x: Math.round(p.x), y: Math.round(p.y) });
  }
  p.later = p.later.filter(L => !L.done);
}

// 照形狀找打中誰：扇形、一圈 → 扇形範圍；直線、刀光 → 線段（刀光有好幾道就每道都算）
function shapeHits(p, def, a) {
  if (def.shape === 'fan' || def.shape === 'ring') return coneHits(p, a, def.range, def.arc);
  const out = new Set();
  for (const off of def.dirs || [0]) {
    const q = a + off;
    for (const id of segmentHits(foesOf(p), p.x, p.y, p.x + Math.cos(q) * def.range, p.y + Math.sin(q) * def.range, def.width)) out.add(id);
  }
  return [...out];
}
// 一個點（子彈）在不在這一刀裡（斬彈用；房主算）
function inShape(p, def, a, o) {
  const r = o.r || 4;
  if (def.shape === 'fan' || def.shape === 'ring') {
    const d = Math.hypot(o.x - p.x, o.y - p.y);
    return d - r <= def.range && (d < p.r + r || Math.abs(angDiff(a, Math.atan2(o.y - p.y, o.x - p.x))) <= def.arc / 2);
  }
  return (def.dirs || [0]).some(off => {
    const dx = Math.cos(a + off) * def.range, dy = Math.sin(a + off) * def.range, t = clamp(((o.x - p.x) * dx + (o.y - p.y) * dy) / (def.range * def.range || 1), 0, 1);
    return Math.hypot(o.x - (p.x + dx * t), o.y - (p.y + dy * t)) < (def.width || 10) + r;
  });
}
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
function segmentHits(list, x0, y0, x1, y1, w) {
  const out = [], dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1;
  for (const e of list) {
    const v = W.viewPos(e), t = clamp(((v.x - x0) * dx + (v.y - y0) * dy) / L2, 0, 1);
    if (Math.hypot(v.x - (x0 + dx * t), v.y - (y0 + dy * t)) < w + e.r) out.push(e.id);
  }
  return out;
}

// 擋路的東西：場上的柱子＋這間的墓碑（玩家照自己在哪間，怪在打架那間）
const solids = rm => (W.stones.length ? CFG.PILLARS.concat(W.stones.filter(s => s.rm === rm && s.t >= 0).map(s => [s.x, s.y, s.r])) : CFG.PILLARS);
function pushOutOfPillars(o) {
  for (const [x, y, r] of solids(o.room != null ? o.room : W.room)) {
    const d = Math.hypot(o.x - x, o.y - y), R = r + o.r;
    if (d < R && d > 0.01) { o.x = x + (o.x - x) / d * R; o.y = y + (o.y - y) / d * R; o.bumped = true; }
  }
}
const inPillar = (x, y, pad = 0) => solids(W.room).some(([px, py, r]) => Math.hypot(x - px, y - py) < r + pad);

// ---------- 每幀（房主、單人） ----------
function worldUpdate(dt) {
  if (W.mode !== 'fight') return;
  W.t += dt;
  for (const p of W.players) {
    p.inv = Math.max(0, p.inv - dt);
    if (p.strT > 0) { p.strT -= dt; if (p.strT <= 0) { p.str = 0; p.strBy = 0; } }
  }
  updateRoom(dt);
  updateStatuses(dt);
  for (const e of W.enemies) if (!e.dead) {
    e.bumped = false;
    updateEnemy(e, dt);
    e.x += e.kx * dt; e.y += e.ky * dt; const k = decay(0.01, dt); e.kx *= k; e.ky *= k;
    const wall = e.x < e.r || e.x > A.w - e.r || e.y < e.r || e.y > A.h - e.r;
    e.x = clamp(e.x, e.r, A.w - e.r); e.y = clamp(e.y, e.r, A.h - e.r);
    pushOutOfPillars(e);
    slamCheck(e, wall, dt);
  }
  separate();
  if (W.boss && W.boss.hp > 0) updateBoss(dt);
  W.enemies = W.enemies.filter(e => !e.dead);
  updateLobs(dt);
  updateOrbs(dt);
  updateStones(dt);
  updateBullets(dt);
  updateTele(dt);
  updateRevive(dt);
  checkEnd();
}

function updateStatuses(dt) {
  for (const e of allEnemies()) {
    e.vuln = Math.max(0, e.vuln - dt); e.weak = Math.max(0, e.weak - dt); e.taunt = Math.max(0, e.taunt - dt);
    e.flash = Math.max(0, (e.flash || 0) - dt);
    if (e.poison > 0) {
      e.poisonT += dt;
      if (e.poisonT >= S.poison.every) {
        e.poisonT = 0;
        const vul = e.vuln > 0 ? S.vuln.mul : 1, dmg = e.poison * vul, by = e.poisonBy;
        e.hp -= dmg;
        if (W.stats[by]) { W.stats[by].dmg += dmg; W.stats[by].poison += dmg; }
        if (vul > 1 && e.vulnBy && e.vulnBy !== by && W.stats[e.vulnBy]) W.stats[e.vulnBy].assist += dmg - dmg / vul;
        emitFx({ k: 'num', x: Math.round(e.x), y: Math.round(e.y - e.r - 10), v: Math.round(dmg), c: '#8cff5a' });
        e.poison--;
        checkDeath(e);
      }
    } else e.poisonT = 0;
  }
}

// 小怪互相推開
function separate() {
  const L = W.enemies;
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const a = L[i], b = L[j], d = Math.hypot(a.x - b.x, a.y - b.y), R = a.r + b.r;
    if (d < R && d > 0.01) { const k = (R - d) / d * 0.5, ox = (a.x - b.x) * k, oy = (a.y - b.y) * k; a.x += ox / 2; a.y += oy / 2; b.x -= ox / 2; b.y -= oy / 2; }
  }
}

function updateLobs(dt) {
  for (const o of W.lobs) {
    o.t += dt;
    if (o.t < o.dur + (o.fz || 0)) continue;
    o.done = true;
    const p = playerBySlot(o.slot);
    if (!p) continue;
    const L = moveDef(p, o.key);
    if (!L) continue;
    const r = L.r, got = allEnemies().filter(e => Math.hypot(e.x - o.x1, e.y - o.y1) < r + e.r);
    emitFx({ k: 'splash', x: Math.round(o.x1), y: Math.round(o.y1), r: Math.round(r) });
    // 毒不怕盾；擊退從落點往外推
    if (!got.length) continue;
    const extra = chainDmg(o.cb) + slamBonus(p, L);
    for (const e of got) hitEnemy(e, L.dmg + extra, o.slot, Object.assign({}, L, { ignoreShield: 1, from: { x: o.x1, y: o.y1 } }, extra ? { big: 1 } : null));
    cardEffects(p, L, { x: o.x1, y: o.y1 }, got);
  }
  W.lobs = W.lobs.filter(o => !o.done);
}

function updateBullets(dt) {
  for (const b of W.eb) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (b.life <= 0 || b.x < -20 || b.y < -20 || b.x > A.w + 20 || b.y > A.h + 20 || inPillar(b.x, b.y, b.r * 0.5)) { b.dead = true; continue; }
    for (const p of fighters()) {
      if (Math.hypot(p.x - b.x, p.y - b.y) > p.r * 0.8 + b.r) continue;
      // 守墓騎士的盾：正面飛來的子彈擋掉
      const C = CHARS[p.char];
      // 擺架勢時讓架勢先接（接到才會反擊）；平常盾牌（被動）擋正面的
      if (!p.stance && C.shieldArc && Math.abs(angDiff(p.aim, Math.atan2(b.y - p.y, b.x - p.x))) < C.shieldArc / 2) { b.dead = true; emitFx({ k: 'block', x: Math.round(b.x), y: Math.round(b.y) }); break; }
      if (hurtPlayer(p, b.dmg, enemyById(b.from)) || p.stance) { b.dead = true; break; }   // 架勢接住的子彈也消失
    }
  }
  W.eb = W.eb.filter(b => !b.dead);
}

// 地上的預警紅圈，時間到就炸
function updateTele(dt) {
  for (const c of W.tele) {
    c.t += dt;
    if (c.t < c.dur) continue;
    c.done = true;
    // 爆屍：還活著才炸，炸完自己死掉，旁邊的蟲也會痛
    if (c.boom) {
      const e = W.enemies.find(x => x.id === c.boom);
      if (!e || e.dead) continue;
      e.hp = 0; checkDeath(e);
      for (const o of allEnemies()) if (o !== e && Math.hypot(o.x - c.x, o.y - c.y) < c.r + o.r) hitEnemy(o, ENEMIES.bomber.friendly, 0, { ignoreShield: 1 });
    }
    emitFx({ k: 'eboom', x: Math.round(c.x), y: Math.round(c.y), r: c.r });
    const src = c.src ? enemyById(c.src) : W.boss;
    for (const p of W.players) if (p.room === W.room && Math.hypot(p.x - c.x, p.y - c.y) < c.r + p.r * 0.5) { if (hurtPlayer(p, c.dmg, src) && c.kb) pushPlayer(p, c.x, c.y, c.kb); }
  }
  W.tele = W.tele.filter(c => !c.done);
}

function updateRevive(dt) {
  const R0 = CFG.REVIVE;
  for (const p of W.players) {
    if (!p.down || p.gone) continue;
    // 驅魔神官（被動）在旁邊：救得比較快、救起來血比較多
    const helpers = alivePlayers().filter(q => q.room === p.room && dist(q, p) < R0.r);
    const rate = Math.max(1, ...helpers.map(q => passiveOf(q).revive || 1)), hp = Math.max(R0.hp, ...helpers.map(q => passiveOf(q).reviveHp || 0));
    p.rev = helpers.length ? p.rev + rate * dt / R0.time : Math.max(0, p.rev - dt / R0.time);
    if (p.rev >= 1) { p.down = false; p.rev = 0; p.hp = p.maxhp * hp; p.inv = R0.inv; emitFx({ k: 'revive', s: p.slot, x: Math.round(p.x), y: Math.round(p.y), rm: p.room }); }
  }
}

function checkEnd() {
  const fr = fightRoom();
  if (W.boss && W.boss.hp <= 0 && isLastFloor() && fr && ROOM_KINDS[fr.kind].boss) return endFight(true);
  if (!W.players.some(p => !p.down && !p.gone)) return endFight(false);
}
function endFight(win) {
  W.mode = 'end';
  W.result = { win, t: W.t, floor: Run.floor, room: W.room, bossLeft: W.boss ? Math.max(0, W.boss.hp) / W.boss.maxhp : 1 };
  if (win) emitFx({ k: 'bossdie', x: Math.round(W.boss.x), y: Math.round(W.boss.y) });
  emitFx({ k: win ? 'win' : 'lose' });
}
