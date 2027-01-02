// DECKSTRIKE · enemies.js：小怪表、行動（AI）、波次
//   每種怪的差別寫在 ENEMIES（數值＋ai 名稱），行動寫在 ENEMY_AI；流程只查表
//   e.st：'move' 走位 → 'wind' 蓄力（畫預兆） → 'act' 出招 → 'rec' 收招 rec 秒（ENEMIES 有 gap 的才算破綻）；收完再等 rest（或 every）秒才出下一招。每隻各出各的，不排隊
'use strict';

const ENEMIES = {
  mite: { name: '屍蟲', hp: 22, r: 10, speed: 185, dmg: 6, ai: 'chase', every: 0.8, surround: 1, hop: 1 },
  charger: { name: '屍甲蟲', aim: 'far', hp: 70, r: 16, speed: 105, dmg: 16, ai: 'charge', reach: 290, wind: 0.65, dashSpeed: 640, dashTime: 0.4, rec: 0.72, rest: 0.96, gap: 1 },
  shield: { name: '骷髏盾兵', hp: 110, r: 18, speed: 78, dmg: 14, ai: 'shield', guard: ['spitter', 'bell', 'spear', 'lamp'], guardAt: 110, turn: 2.0, atkTurn: 1.0, arc: 2.2, reach: 74, wind: 0.55, swing: 1.9, rec: 0.6, rest: 0.48 },
  spitter: { name: '吐酸蟲', aim: 'swap', hp: 45, r: 14, speed: 120, dmg: 9, ai: 'spit', keep: 340, every: 2.08, rec: 0.4, wind: 0.8, shots: 3, bulletSpeed: 470 },
  // 爆屍：衝到身邊停下來閃紅圈，時間到就炸（炸到別的蟲也會痛）；在炸之前打死就不會炸
  bomber: { name: '爆屍', hp: 26, r: 11, speed: 215, dmg: 20, ai: 'bomb', reach: 60, wind: 0.8, blast: 80, friendly: 25, surround: 1, hop: 1 },
  // 墓穴蜘蛛：專跳最遠的玩家（後排），落點先出紅圈
  // 骨鈴祭司：躲在後面搖鈴，ring 內的怪 ward 秒暈不了、推不動、拉不動（自己沒有：打暈牠就斷）；腐液蛞蝓：走過的地方留酸。surround：跟同伴分開角度圍上來；hop：玩家要出重招時可能往後跳
  bell: { name: '骨鈴祭司', hp: 50, r: 14, speed: 90, dmg: 0, ai: 'bell', keep: 300, every: 3, wind: 0.6, ring: 260, ward: 3 },
  slug: { name: '腐液蛞蝓', hp: 90, r: 15, speed: 55, dmg: 8, ai: 'slug', every: 0.8, drip: 0.5, acid: { r: 22, life: 4, dmg: 4 }, surround: 1 },
  leaper: { name: '墓穴蜘蛛', aim: 'far', hp: 55, r: 13, speed: 150, dmg: 15, ai: 'leap', reach: 420, wind: 0.55, air: 0.5, rec: 0.8, rest: 1.2, blast: 66, gap: 1 },
  // 精英：精英房只有一隻（這層的 CFG.FLOORS[n].elites 抽一隻），小怪是牠自己生的（打死沒經驗；牠死了一起死）；cost＝打死拿的經驗
  // 屍巫：一直瞬移，一出現就射 bolts 發扇形；站定後在玩家附近畫紫圈，唸完圈裡爬出骷髏；唸的時候被打夠痛（breakDmg×最大血）就斷掉、圈消失；牠叫的骷髏兵被打死，牠扣 kinHurt×（最大血＋甲）（sim.js kinHurt）；minionMul 看 spawnMinion
  lich: { name: '屍巫', elite: 1, cost: 18, hp: 460, r: 16, speed: 0, dmg: 7, ai: 'lich', idle: 1.12, cast: 1.7, rec: 0.56, breakDmg: 0.05, breakStun: 2, kinHurt: 0.02, circle: 62, summon: ['bones', 'bones'], cap: 3, minionMul: 0, bolts: 5, boltAt: 0.25, bulletSpeed: 360, near: [180, 360], nearY: 260, bolts2: 4, bolt2At: 0.4, trailR: 80, trailT: 0.8, trail: 14, flames: 3, flameGap: 0.5, flameT: 0.7, flameR: 55, flame: 12, again: 0.35, rage: 0.5, roar: 0.8, pant: 1.2 },
  // 縫屍屠夫：瞄最遠的人丟鉤子（先出紅線，柱子擋得住），鉤到拉到面前接一記大砍；血少到 tear 撕下一塊肉變屍蟲
  butcher: { name: '縫屍屠夫', elite: 1, cost: 18, hp: 640, r: 22, speed: 72, dmg: 12, ai: 'hook', every: 1.3, hookCd: 4.5, aimT: 0.95, hookSpeed: 950, hookLen: 640, slashWind: 0.5, slash: 24, slashR: 115, swing: 2.4, rec: 0.88, tear: 0.4, tearN: 2, gap: 1, next: 1.3, sweepR: 110, sweepWind: 0.6, sweep: 18, stuck: 0.6, pullSpeed: 1100, slamR: 90, slam: 18, chainWind: 0.9, chainR: [130, 260], chain: 16, rage: 0.5, roar: 0.8, pant: 1.2 },
  // 孵化母蟲：很肉、幾乎不動，一直在旁邊下卵（卵打得破，放著幾秒孵出屍蟲）；卵再 spitAt 秒就孵出來時往玩家吐酸（一批卵吐一次）
  brood: { name: '孵化母蟲', elite: 1, cost: 18, hp: 700, r: 28, speed: 26, dmg: 14, ai: 'brood', every: 1.2, lay: 3.4, wind: 0.6, eggs: 2, layR: [110, 280], cap: 6, minionMul: 1, spitAt: 1.2, spitWind: 0.5, spitN: 3, spitDmg: 9, spitGap: 0.2, bulletSpeed: 420, next: 2, sprayAt: 130, sprayWind: 0.8, sprayR: 150, spray: 11, sprayLife: 1.5, ballT: 0.9, ballR: 60, ball: 9, ballLife: 2, acid: 4, screamAt: 5, screamEvery: 15, scream: 1, rage: 0.5, roar: 0.8, pant: 1.2 },
  // 巨角甲蟲：瞄準後直線衝到底；fake 的機率先假裝：瞄 fakeAt 秒停一下、重新瞄；撞到牆或柱子暈 stun 秒、殼打開，這段時間受到 openMul 倍傷害；沒撞到就只是停下來喘
  horn: { name: '巨角甲蟲', elite: 1, cost: 18, hp: 600, r: 24, speed: 85, dmg: 22, ai: 'ram', every: 1.04, reach: 700, aimT: 1.0, lock: 0.75, fake: 0.3, fakeAt: 0.5, fakeRest: 0.3, ramSpeed: 820, ramMax: 1.5, stun: 2, openMul: 2, rec: 0.8, gap: 1, again: 0.5, goreR: 100, goreWind: 0.6, goreArc: 120 * Math.PI / 180, gore: 16, stompWind: 0.8, cracks: 3, crackLen: 320, crackW: 50, crack: 16, rockT: 0.8, rockR: 50, rockOff: 40, rock: 14, rage: 0.5, roar: 0.8, pant: 1.2 },
  // 刺甲蟲：揮鐮刀腳；curlIn 秒內扣掉 curlPart×最大血就縮成刺球（傷害 ×curlMul、打牠會被刺 thorn，一次縮起來每個人最多被刺 thornMax 下），縮著瞄一下就滾過去，張開時射一圈刺、喘 rec 秒（破綻），張開後 curlCd 秒內不再縮
  spike: { name: '刺甲蟲', elite: 1, cost: 18, hp: 620, r: 24, speed: 90, dmg: 16, ai: 'spike', every: 1, clawWind: 0.5, clawR: 80, clawArc: 125 * Math.PI / 180, swipe: 0.35, curlIn: 1.5, curlPart: 0.05, curlCd: 4, wind: 0.2, curlMul: 0.2, thorn: 6, thornMax: 3, aimT: 0.8, lock: 0.75, rollLen: 500, rollSpeed: 640, roll: 20, quills: 8, quillDmg: 8, bulletSpeed: 300, rec: 1.5, gap: 1 },
  // 第 3 層（行動在 tomb_foes.js）
  // 拖鏈屍：兩隻一對、中間一條鐵鏈。站到人的同一側（鏈子橫在中間：兩隻各離鏈子中間 side，鏈子離人 back），鏈子變紅 wind 秒，一起往人那邊掃 drag（dragT 秒）；死一隻，剩的那隻發狂追著打（mad…）
  chained: { name: '拖鏈屍', hp: 60, r: 14, speed: 100, dmg: 14, ai: 'chained', side: 110, back: 80, wind: 0.7, drag: 160, dragT: 0.4, chainW: 6, rec: 0.5, rest: 1.4, mad: 8, madSpeed: 160, madEvery: 0.9 },
  // 提燈人：自己不打人。牠活著時 soulR 內死掉的怪留一團魂火 soulLife 秒，牠對最近的一團唸 chant 秒，那隻就站起來（血 half）；踩在魂火上 stamp 秒踩熄
  lamp: { name: '提燈人', hp: 55, r: 13, speed: 95, dmg: 0, ai: 'lamp', keep: 280, soulR: 400, soulLife: 5, fireR: 22, stamp: 0.6, chant: 2, half: 0.5, rest: 1 },
  // 擲矛俑：丟出去的矛插在地上，stuck 秒後飛回手上（飛回前 backWarn 秒畫線）；插著時打一下就斷：牠暈 snap 秒，regrow 秒後才有新的矛
  spear: { name: '擲矛俑', aim: 'swap', hp: 75, r: 16, speed: 90, dmg: 13, ai: 'spear', keep: 260, wind: 0.7, lock: 0.7, len: 420, throwSpeed: 700, spearR: 8, stuck: 1.2, backWarn: 0.6, snap: 1.5, regrow: 3, every: 1.8 },
  pike: { name: '矛', hp: 1, r: 10, speed: 0, dmg: 0, ai: 'prop', prop: 1 },   // prop：東西，不是怪（推不動、暈不了；主人死了一起不見）
  // 斷頭將軍：cut 三連斬（cutWind 每一下的預兆，第三下故意慢）；toss 把頭丟出去，頭（skull）留在地上 headT 秒、瞪兩次（gazeAt 第幾秒開始瞪），這時身體看不到、只會慢慢走過來亂揮（flail）；頭被打破身體暈 headStun 秒。換兇：頭飄在旁邊，每 floatEvery 秒瞪一個人，不再丟
  general: { name: '斷頭將軍', elite: 1, cost: 18, hp: 680, r: 22, speed: 95, dmg: 12, ai: 'general', next: 1.3, cutAt: 130, cutWind: [0.6, 0.45, 0.8], cut: [12, 12, 18], cutStep: 45, cutR: 120, cutArc: 150 * Math.PI / 180, tossCd: 9, tossT: 0.7, tossR: 55, toss: 12, headT: 5, headPart: 0.06, headStun: 2, blind: 0.5, flailEvery: 0.8, flailWind: 0.7, flailR: 110, flail: 14, thrustAt: 200, thrustWind: 0.7, thrustLen: 380, thrustW: 50, thrust: 18, lungeT: 0.2, floatEvery: 6, floatX: 34, rage: 0.5, roar: 0.8, pant: 1.2 },
  skull: { name: '將軍的頭', hp: 1, r: 14, speed: 0, dmg: 0, ai: 'skull', prop: 1, gazeAt: [0.4, 2.6], gazeWind: 0.8, gazeLock: 0.6, gazeLen: 500, gazeW: 30, gaze: 12 },
  // 活棺：open 開蓋 → suck 吸 suckT 秒（suckR 內每秒拉 pull）→ 咬一圈；up 跳起來，影子跟著人 → hang 停住 → 砸下；aim → roll 橫著滾過去；pour 倒出骷髏兵。換兇：砸下馬上接吸人
  casket: { name: '活棺', elite: 1, cost: 18, hp: 760, r: 30, speed: 60, dmg: 0, ai: 'casket', next: 1.3, openT: 0.6, suckT: 1.5, suckR: 320, pull: 130, pullEvery: 0.1, biteR: 120, bite: 20, upT: 0.8, hangT: 0.6, upSpeed: 420, slamR: 90, slam: 18, aimT: 0.8, lock: 0.7, rollW: 150, rollLen: 420, rollSpeed: 420, roll: 16, pourT: 0.6, pour: 2, cap: 3, minionMul: 0, rage: 0.5, roar: 0.8, pant: 1.2 },
  // 精英生的
  bones: { name: '骷髏兵', hp: 20, r: 11, speed: 150, dmg: 7, ai: 'chase', every: 0.9, surround: 1, hop: 1 },
  egg: { name: '蟲卵', hp: 18, r: 11, speed: 0, dmg: 0, ai: 'egg', hatch: 4.5, into: ['mite', 'mite'] },
};

// 每種蟲幾點（決定一間放幾組，也是打死拿的經驗）
const ENEMY_COST = { mite: 1, spitter: 2.5, charger: 3, shield: 3.5, bomber: 1.5, leaper: 3, bell: 3, slug: 3, chained: 2, lamp: 3, spear: 3, bones: 1 };
// 怪一組一組出來、互相掩護：每層只抽自己的幾組。同一組從同一個地方出來；split 的分兩邊夾
const ENEMY_PACKS = [
  {
    wall: { name: '盾牆', late: 1, list: [['shield', 1], ['spitter', 2]] },
    pincer: { name: '包夾', split: 1, list: [['leaper', 2], ['bomber', 2]] },
    swarm: { name: '蟲群', list: [['charger', 1], ['mite', 4]] },
    chase: { name: '追兵', list: [['charger', 1], ['leaper', 1], ['mite', 2]] },
    fire: { name: '火線', list: [['spitter', 2], ['mite', 3]] },
  },
  {
    bells: { name: '鈴隊', list: [['shield', 1], ['charger', 1], ['bell', 1]] },
    acid: { name: '酸地', list: [['slug', 2], ['spitter', 1], ['leaper', 1]] },
    press: { name: '逼位', list: [['shield', 1], ['slug', 1], ['bomber', 2]] },
  },
  {
    honor: { name: '衛隊', list: [['shield', 1], ['spear', 1], ['lamp', 1]] },
    drag: { name: '鎖路', list: [['chained', 2], ['bomber', 2]] },
    wake: { name: '續命', list: [['lamp', 1], ['bones', 4]] },
  },
];
const packOf = k => ENEMY_PACKS.map(F => F[k]).find(Boolean);
const packCost = P => P.list.reduce((s, [k, n]) => s + ENEMY_COST[k] * n, 0);

// 一間戰鬥房的蟲：kind 房間種類（floor.js 的 ROOM_KINDS）、depth 深度（離起點幾間＋每層 CFG.FLOOR.depthPer）→ { packs 照順序出的組, list [[種類, 隻數]] }
//   剩的點數夠一組的一半就再放一組，至少一組；離起點 CFG.WAVES.twoAt 間以上至少兩組
//   bag：這一層的袋子，每間接著抽，全部出過才重複（同一間裡也不重複，除非每組都有了）
//   near：離起點幾間。1 間的不出標 late 的組（盾牆：人多時一次五面盾，剛開局打不動）
function roomEnemies(kind, depth, floor = 0, bag = [], near = 2) {
  if (ROOM_KINDS[kind].solo) {   // 級數 1：多一組這層的小怪；級數 5：兩隻不同的精英（那組小怪不出）
    const E = shuffle(CFG.FLOORS[floor].elites.slice()), two = gradeAt(5);
    return { packs: null, list: E.slice(0, two ? 2 : 1).map(t => [t, 1]), extra: gradeAt(1) && !two ? pick(Object.keys(ENEMY_PACKS[floor])) : null };
  }
  const WV = CFG.WAVES;
  let pts = (WV.budget + WV.budgetPer * depth) * (ROOM_KINDS[kind].budget || 1);
  const F = ENEMY_PACKS[floor], packs = [], list = {};
  for (;;) {
    const all = Object.keys(F).filter(k => !(near === 1 && F[k].late)), dup = k => !all.includes(k) || (packs.includes(k) && !all.every(q => packs.includes(q))); if (!bag.some(k => !dup(k))) bag.unshift(...shuffle(Object.keys(F)));
    const i = bag.findLastIndex(k => !dup(k)), k = bag[i], c = packCost(F[k]);
    if (packs.length >= (near >= WV.twoAt ? 2 : 1) && pts < c / 2) break;
    bag.splice(i, 1); packs.push(k); pts -= c;
    for (const [t, n] of F[k].list) list[t] = (list[t] || 0) + n;
  }
  return { packs, list: Object.entries(list) };
}
// 這間實際會出來幾隻：人越多越多（精英不乘，幾個人都只有一隻）
const manyOf = (type, k) => (ENEMIES[type].elite ? k : Math.round(k * byCount(CFG.WAVES.count, W.players.length)));
const roomLists = room => (room.packs ? room.packs.map(k => packOf(k).list) : [room.list || [], ...(room.extra ? [packOf(room.extra).list] : [])]);
const roomList = room => { const N = {}; for (const [k, n] of roomLists(room).flat()) N[k] = (N[k] || 0) + manyOf(k, n); return Object.entries(N).map(([k, n]) => `${ENEMIES[k].name}×${n}`).join('、'); };

// 敵人找目標：被戰吼嘲諷的打守墓騎士；不然照表上的 aim：
//   'far' 找最遠的（屍甲蟲專衝後排，遠程不能一直躲在隊友後面）；'swap' 每幾秒隨機換一個；沒寫就打最近的
const AIM_SWAP = 4;
function enemyTarget(e) {
  if (e.taunt > 0) { const p = playerBySlot(e.tauntBy); if (p && !p.down && !p.gone && p.room === W.room) return p; }
  const ps = fighters(), T = ENEMIES[e.type] || {};
  if (!ps.length) return null;
  if (T.aim === 'far' && e.st === 'move') e.tgt = ps.reduce((b, p) => (dist(p, e) > dist(b, e) ? p : b)).slot;
  else if (T.aim === 'swap' && !((e.tgtT -= 1 / 60) > 0)) { e.tgt = pick(ps).slot; e.tgtT = AIM_SWAP; }
  const t = e.tgt && ps.find(p => p.slot === e.tgt);
  if (t) return t;
  let best = null, bd = Infinity;
  for (const p of ps) { const d = dist(p, e); if (d < bd) { bd = d; best = p; } }
  return best;
}

const chillMul = e => (1 - CFG.STATUS.chill.slow * Math.min(e.chill || 0, CFG.STATUS.chill.max)) * (e.tripT > 0 ? 1 - e.trip : 1);   // 冰冷：越多層走越慢；絆腳（強化）
// 走路：大致朝著目標走時，看不到目標（牆、柱子擋著）就照格子繞路（terrain.js 的 pathAngle）；往別的方向走（拉開距離）照原本的方向
function walk(e, a, sp, dt) {
  sp *= chillMul(e);
  const g = e.goal, fr = fightRoom();
  if (g && fr && Math.cos(a - Math.atan2(g.y - e.y, g.x - e.x)) > 0.5) a = pathAngle(e, fr, g.x, g.y);
  e.x += Math.cos(a) * sp * dt; e.y += Math.sin(a) * sp * dt;
}

// 瞄玩家 CFG.AI.lead 秒後會走到的地方（照現在走的速度；衝刺只算走路那麼快）：站著、一直線跑都會被打中，要變向才閃得掉。range＝打多遠，超過就拉回來
function leadAim(e, t, range = Infinity) {
  const [vx, vy] = t.mv || [0, 0], v = Math.hypot(vx, vy), k = CFG.AI.lead * (v > CHARS[t.char].speed * 1.3 ? CHARS[t.char].speed / v : 1);
  const c = clampTo(fightRoom(), t.x + vx * k, t.y + vy * k, t.r), d = Math.hypot(c.x - e.x, c.y - e.y);
  return d > range ? { x: e.x + (c.x - e.x) * range / d, y: e.y + (c.y - e.y) * range / d } : c;
}
// 圍上來：盯著同一個人的近戰小怪（surround）平分一圈，照現在站的方向依序分，不互相穿過去。同一步只算一次
const SURR = { at: -1, room: null, m: new Map() };
function ringAngle(e, t) {
  if (SURR.at !== W.t || SURR.room !== W.room || !SURR.m.has(e.id)) {
    Object.assign(SURR, { at: W.t, room: W.room, m: new Map() });
    const by = new Map();
    for (const o of W.enemies) if (!o.dead && ENEMIES[o.type].surround && !o.held && !(o.buried > 0)) { const p = o === e ? t : enemyTarget(o); if (p) by.set(p, [...(by.get(p) || []), o]); }
    for (const [p, L] of by) {
      const n = L.length, A = L.map(o => ({ o, a: angTo(p, o) })).sort((x, y) => x.a - y.a || x.o.id - y.o.id);
      const off = Math.atan2(A.reduce((s, x, i) => s + Math.sin(x.a - i / n * (Math.PI * 2)), 0), A.reduce((s, x, i) => s + Math.cos(x.a - i / n * (Math.PI * 2)), 0));
      A.forEach((x, i) => SURR.m.set(x.o.id, n > 1 ? off + i / n * (Math.PI * 2) : null));
    }
  }
  return SURR.m.get(e.id);
}
// 近戰小怪走過去：先沿著圈繞到自己的角度，到了（或繞太久、那邊站不了）才貼上去；貼上去時前面有同伴擋著就往旁邊繞
function closeIn(e, T, t, dt) {
  const K = CFG.AI, d = dist(e, t), R = Math.max(e.r + t.r + K.ring, (T.reach || 0) + t.r + 12), to = T.surround ? ringAngle(e, t) : null;
  if (d > R + 80) { e.near = 0; e.ringT = 0; } else e.ringT = (e.ringT || 0) + dt;
  if (to != null && !e.near) {
    const cur = angTo(t, e), off = angDiff(cur, to), a = cur + clamp(off, -0.7, 0.7), q = { x: t.x + Math.cos(a) * R, y: t.y + Math.sin(a) * R };
    if (d < R + 15 && Math.abs(off) < 0.35 || e.ringT > K.ringT || eliteBlocked(q.x, q.y, e.r)) e.near = 1;
    else { e.goal = q; walk(e, angTo(e, q), T.speed, dt); return; }
  }
  let a = angTo(e, t);
  const w = W.enemies.find(o => o !== e && !o.dead && dist(o, t) < d && dist(o, e) < e.r + o.r + 4 && Math.abs(angDiff(a, angTo(e, o))) < 0.8);
  if (w) { a += angDiff(a, angTo(e, w)) > 0 ? -1.2 : 1.2; e.goal = null; }
  walk(e, a, T.speed, dt);
}
// 往後退：正後面被擋住就挑旁邊沒擋住的
function backOff(e, T, t, dt) {
  const a = angTo(t, e), k = [0, 0.6, -0.6, 1.2, -1.2, 1.7, -1.7].find(o => !eliteBlocked(e.x + Math.cos(a + o) * 40, e.y + Math.sin(a + o) * 40, e.r));
  e.goal = null; walk(e, a + (k || 0), T.speed, dt);
}
// 玩家要出重招（p.brew，sim.js stepPlayer）：近的近戰小怪有機會往後跳；同一次每隻只想一次
function hopBack(e, dt) {
  const K = CFG.AI.hop;
  if (!(e.hopT > 0) && e.st === 'move') for (const p of fighters()) {
    if (!p.brew || dist(p, e) > K.near || e.saw && e.saw[p.slot] === p.brew) continue;
    (e.saw = e.saw || {})[p.slot] = p.brew;
    if (Math.random() < K.odds) { e.hopT = K.t; e.hopA = angTo(p, e); break; }
  }
  if (!(e.hopT > 0)) return false;
  const k = Math.min(dt, e.hopT); e.hopT -= dt;
  e.x += Math.cos(e.hopA) * K.dist / K.t * k; e.y += Math.sin(e.hopA) * K.dist / K.t * k;
  return true;
}

// 破綻：怪暈住或在喘的時候，打牠每一下都爆擊（CFG.CRIT）。規則和畫面（gap_fx.js）都看這個；只看快照裡有的欄位，隊友那邊算得一樣
//   暈（含冰凍、撞牆、鏟起…都寫成 stun；一開始就暈不到 stunMin 秒的不算，接著看牠是不是在喘）／怪自己出完招在喘（ENEMIES 的 gap）／王的收招段
function gapOf(e) {
  if (!e || e.dead || e.hp <= 0 || deep(e)) return null;
  if (e.stun > 0 && !(e.stun0 > 0 && e.stun0 < CFG.CRIT.stunMin && e.stun <= e.stun0)) return { src: 'stun', left: e.stun };
  if (e.type === 'boss') return e.m && e.m.st === 'rec' ? { src: 'rest', left: Infinity } : null;
  const T = ENEMIES[e.type];
  if (T && T.pant && e.st === 'pant') return { src: 'rec', left: T.pant - e.t };   // 精英大招後的喘
  return T && T.gap && e.st === 'rec' ? { src: 'rec', left: T.rec - e.t } : null;
}

const ENEMY_AI = {
  chase(e, T, t, dt) {
    const a = angTo(e, t); e.a = a;
    if (dist(e, t) > e.r + t.r + 2) closeIn(e, T, t, dt);
    else if (e.cd <= 0) { e.cd = T.every; hurtPlayer(t, T.dmg, e); }
  },
  charge(e, T, t, dt) {
    if (e.st === 'move') {
      e.a = angTo(e, t); walk(e, e.a, T.speed, dt);
      if (dist(e, t) < T.reach && e.cd <= 0) { e.st = 'wind'; e.t = 0; e.hit = {}; }
    } else if (e.st === 'wind') {
      if (e.t < T.wind * 0.7) e.a = angTo(e, leadAim(e, t));   // 最後 30% 鎖定方向，留時間給玩家閃
      if (e.t >= T.wind) { e.st = 'act'; e.t = 0; }
    } else if (e.st === 'act') {
      walk(e, e.a, T.dashSpeed, dt);
      for (const p of fighters()) if (!e.hit[p.slot] && dist(p, e) < p.r + e.r) { if (hurtPlayer(p, T.dmg, e)) { e.hit[p.slot] = 1; pushPlayer(p, e.x, e.y, 420); } }
      if (e.t >= T.dashTime || e.bumped) { e.st = 'rec'; e.t = 0; }
    } else if (e.t >= T.rec) { e.st = 'move'; e.cd = T.rest; }
  },
  shield(e, T, t, dt) {
    // 攻擊中轉一半速度：衝刺繞過去躲得掉、站著不動會被追到
    const turn = e.st === 'move' ? T.turn : T.atkTurn;
    e.a += clamp(angDiff(e.a, angTo(e, t)), -turn * dt, turn * dt);
    if (e.st === 'move') {
      // 同一組後面的（吐酸蟲、祭司）還活著：站在牠和玩家中間；玩家走到打得到的地方照樣砍
      const w = e.g && dist(e, t) > T.reach + 40 ? W.enemies.filter(o => o.g === e.g && !o.dead && T.guard.includes(o.type)).sort((x, y) => dist(x, t) - dist(y, t))[0] : null;
      if (w) {
        const a = angTo(w, t), k = Math.min(T.guardAt, dist(w, t) * 0.5), c = { x: w.x + Math.cos(a) * k, y: w.y + Math.sin(a) * k };
        if (dist(e, c) > 12) { e.goal = c; walk(e, angTo(e, c), T.speed, dt); }
      } else if (dist(e, t) > T.reach - 10) walk(e, e.a, T.speed, dt);
      if (dist(e, t) < T.reach + t.r && e.cd <= 0) { e.st = 'wind'; e.t = 0; }
    } else if (e.st === 'wind') {
      if (e.t >= T.wind) {
        e.st = 'act'; e.t = 0;
        for (const p of fighters()) if (dist(p, e) < T.reach + p.r + 6 && Math.abs(angDiff(e.a, angTo(e, p))) < T.swing / 2) hurtPlayer(p, T.dmg, e);
        emitFx({ k: 'eswing', x: Math.round(e.x), y: Math.round(e.y), a: +e.a.toFixed(2), r: T.reach, arc: T.swing });
      }
    } else if (e.st === 'act') { if (e.t > 0.1) { e.st = 'rec'; e.t = 0; } }
    else if (e.t >= T.rec) { e.st = 'move'; e.cd = T.rest; }
  },
  bomb(e, T, t, dt) {
    if (e.st === 'move') {
      e.a = angTo(e, t); closeIn(e, T, t, dt);
      if (dist(e, t) < T.reach + t.r) { e.st = 'wind'; e.t = 0; W.tele.push({ id: nid(), x: e.x, y: e.y, r: T.blast, t: 0, dur: T.wind, dmg: T.dmg, src: e.id, by: e.type, boom: e.id }); }
    }
  },
  leap(e, T, t, dt) {
    if (e.st === 'move') {
      e.a = angTo(e, t);
      if (dist(e, t) > T.reach * 0.6) walk(e, e.a, T.speed, dt);
      if (dist(e, t) < T.reach && e.cd <= 0) {
        const L = leadAim(e, t, T.reach), { x: tx, y: ty } = clampTo(fightRoom(), L.x, L.y, 50);
        Object.assign(e, { st: 'wind', t: 0, x0: e.x, y0: e.y, tx, ty });
        W.tele.push({ id: nid(), x: tx, y: ty, r: T.blast, t: 0, dur: T.wind + T.air, dmg: T.dmg, src: e.id, by: e.type });
      }
    } else if (e.st === 'wind') { if (e.t >= T.wind) { e.st = 'act'; e.t = 0; } }
    else if (e.st === 'act') { const k = clamp(e.t / T.air, 0, 1); e.x = lerp(e.x0, e.tx, k); e.y = lerp(e.y0, e.ty, k); e.air = k < 1; if (k >= 1) { e.st = 'rec'; e.t = 0; } }
    else if (e.t >= T.rec) { e.st = 'move'; e.cd = T.rest; }
  },
  spit(e, T, t, dt) {
    const d = dist(e, t), a = angTo(e, t);
    if (e.st === 'move') {
      e.a = a;
      if (!clearLine(e, fightRoom(), t.x, t.y, 6)) { walk(e, a, T.speed, dt); return; }   // 被牆、柱子擋住：照路走到看得到的地方再射
      const fwd = d > T.keep + 60 ? 1 : d < T.keep - 60 ? -1 : 0;
      e.side = e.side || (Math.random() < 0.5 ? 1 : -1);
      if (fwd < 0) backOff(e, T, t, dt); else walk(e, a + (fwd ? 0 : Math.PI / 2 * e.side), T.speed * (fwd ? 1 : 0.5), dt);
      if (e.cd <= 0 && d < T.keep + 220) { e.st = 'wind'; e.t = 0; e.shot = 0; }
    } else if (e.st === 'wind') {
      if (e.t < T.wind * 0.75) e.a = angTo(e, leadAim(e, t));      // 瞄準線跟著玩家，最後一段鎖定
      if (e.t >= T.wind) { e.st = 'act'; e.t = 0; }
    } else if (e.st === 'act') {
      if (e.t >= e.shot * 0.1 && e.shot < T.shots) { enemyShoot(e, e.a, T.bulletSpeed, T.dmg, 6); e.shot++; }
      if (e.shot >= T.shots) { e.st = 'rec'; e.t = 0; }
    } else if (e.t >= T.rec) { e.st = 'move'; e.cd = T.every; e.side = -e.side; }
  },
};

Object.assign(ENEMY_AI, {
  bell(e, T, t, dt) {
    if (e.st === 'move') {
      const d = dist(e, t); e.a = angTo(e, t);
      if (d < T.keep) backOff(e, T, t, dt); else if (d > T.keep + 120) walk(e, e.a, T.speed, dt);
      if (e.cd <= 0) { e.st = 'wind'; e.t = 0; }
    } else if (e.t >= T.wind) {
      for (const o of allEnemies()) if (o !== e && o !== W.boss && !o.held && dist(o, e) < T.ring + o.r) o.ward = T.ward;
      emitFx({ k: 'bell', x: Math.round(e.x), y: Math.round(e.y), r: T.ring });
      Object.assign(e, { st: 'move', t: 0, cd: T.every - T.wind });
    }
  },
  slug(e, T, t, dt) {
    ENEMY_AI.chase(e, T, t, dt);
    if ((e.drip = (e.drip || 0) - dt) > 0) return;
    e.drip = T.drip;
    W.acids.push(Object.assign({ id: nid(), x: e.x - Math.cos(e.a) * e.r, y: e.y - Math.sin(e.a) * e.r, t: 0, src: e.id, by: e.type }, T.acid));
  },
  // 刺甲蟲：st 'claw' 舉鐮刀腳 → 'swipe' 揮完停一下；'wind' 要縮 → 'act' 縮著瞄 → 'roll' 滾 → 'rec' 張開喘（破綻）。縮著、滾著都算 curled（傷害、反彈在 sim.js hitEnemy；被打掉多少血記在 e.hurtL；毒自己扣的不算）
  spike(e, T, t, dt) {
    const go = st => { e.st = st; e.t = 0; };
    if (e.st === 'move' || e.st === 'swipe') {
      e.hurtL = (e.hurtL || []).filter(q => W.t - q[0] < T.curlIn);
      if (!(e.noCurl > W.t) && e.hurtL.reduce((s, q) => s + q[1], 0) >= T.curlPart * e.maxhp) return go('wind');
    }
    if (e.st === 'move') {
      e.a = angTo(e, t);
      if (dist(e, t) > e.r + t.r + 16) walk(e, e.a, T.speed, dt);
      if (e.cd <= 0 && dist(e, t) < T.clawR + t.r - 14) go('claw');
    } else if (e.st === 'claw') {
      if (e.t < T.clawWind) return;
      for (const p of fighters()) if (dist(p, e) < T.clawR + p.r && Math.abs(angDiff(e.a, angTo(e, p))) < T.clawArc / 2) hurtPlayer(p, T.dmg, e);
      emitFx({ k: 'eswing', x: Math.round(e.x), y: Math.round(e.y), a: +e.a.toFixed(2), r: T.clawR, arc: T.clawArc }); go('swipe');
    } else if (e.st === 'swipe') { if (e.t >= T.swipe) { go('move'); e.cd = T.every; } }
    else if (e.st === 'wind') { if (e.t >= T.wind) { go('act'); e.pricks = {}; } }
    else if (e.st === 'act') {
      if (e.t < T.aimT * T.lock) e.a = angTo(e, leadAim(e, t));
      if (e.t >= T.aimT) { go('roll'); e.hit = {}; }
    } else if (e.st === 'roll') {
      const nx = e.x + Math.cos(e.a) * T.rollSpeed * dt, ny = e.y + Math.sin(e.a) * T.rollSpeed * dt, wall = eliteBlocked(nx, ny, e.r * 0.7);
      if (!wall) { e.x = nx; e.y = ny; }
      for (const p of fighters()) if (!e.hit[p.slot] && dist(p, e) < p.r + e.r && hurtPlayer(p, T.roll, e)) { e.hit[p.slot] = 1; pushPlayer(p, e.x, e.y, 420); }
      if (wall || e.t * T.rollSpeed >= T.rollLen) {   // 張開：往外射一圈刺
        go('rec'); Object.assign(e, { noCurl: W.t + T.curlCd, hurtL: [] });
        for (let i = 0; i < T.quills; i++) enemyShoot(e, e.a + i / T.quills * (Math.PI * 2), T.bulletSpeed, T.quillDmg, 6);
      }
    } else if (e.t >= T.rec) { go('move'); e.cd = 0.4; }
  },
});
// 縮成刺球（傷害 ×curlMul、打牠會被刺）
const curled = e => !!(ENEMIES[e.type] && ENEMIES[e.type].curlMul) && (e.st === 'act' || e.st === 'roll') && !(e.stun > 0);
// 腐液蛞蝓留的酸：站在上面每 CFG.ACID.every 秒痛一次（好幾灘疊著也只算一次）
function updateAcids(dt) {
  for (const c of W.acids) c.t += dt;
  W.acids = W.acids.filter(c => c.t < c.life);
  for (const p of fighters()) {
    if (p.acidT > W.t) continue;
    const c = W.acids.find(q => Math.hypot(q.x - p.x, q.y - p.y) < q.r + p.r * 0.5);
    if (c && hurtPlayer(p, c.dmg, enemyById(c.src), c.by, 1)) p.acidT = W.t + CFG.ACID.every;
  }
}

// 精英生小怪：記是誰生的（牠死了一起死、算數量上限），打死沒經驗。血照人數乘幾倍看生牠的那隻的 minionMul（spawnEnemy 的 mul），沒寫＝照一般小怪（HP_MOB）
function spawnMinion(type, x, y, from) {
  const c = clampTo(fightRoom(), x, y, ENEMIES[type].r), T = ENEMIES[from.type], m = spawnEnemy(type, c.x, c.y, T ? T.minionMul : undefined);
  m.from = from.id; m.spawnT = 0.5;
  return m;
}
const minions = e => W.enemies.filter(m => m.from === e.id && !m.dead).length;
// 這間的生怪點裡，離 (x, y) 在 [r0, r1] 之間的隨便一個（沒有就全部隨便一個）
function spotNear(x, y, r0, r1) {
  const all = roomSpots(fightRoom()), ok = all.filter(s => { const d = Math.hypot(s.x - x, s.y - y); return d >= r0 && d <= r1; });
  return pick(ok.length ? ok : all);
}
// 拉人：玩家被推的速度每秒剩 0.003（sim.js stepPlayer），要滑 d 的距離初速就是 d×ln(1/0.003)
const pullSpeed = d => d * Math.log(1 / 0.003);
// 精英擋路：石頭、柱子、這間外面（通路被柵欄擋著）
const eliteBlocked = (x, y, r) => tileHit(x, y, r) || inPillar(x, y, r) || !inFightRoom(x, y);

// 精英挑下一招：L＝[招名, 現在能不能用]。不連續同一招；只剩上一招能用時等 CFG.AI.same 秒才准再來一次（一直躲遠的人不會讓牠整場沒招）
function pickMove(e, L, dt) {
  const can = L.filter(q => q[1]).map(q => q[0]), free = can.filter(k => k !== e.last);
  e.same = can.length && !free.length ? (e.same || 0) + dt : 0;
  const k = free.length ? pick(free) : e.same >= CFG.AI.same ? can[0] : null;
  if (k) { e.last = k; e.same = 0; }
  return k;
}
const goSt = (e, st, o) => Object.assign(e, { st, t: 0 }, o);
// 精英的範圍招：in(p) 站在裡面的人痛，kb 推開
const areaHit = (e, dmg, test, kb) => { for (const p of fighters()) if (test(p) && hurtPlayer(p, dmg, e) && kb) pushPlayer(p, e.x, e.y, kb); };
const inWedge = (e, p, r, arc) => dist(p, e) < r + p.r && Math.abs(angDiff(e.a, angTo(e, p))) < arc / 2;
const inCrack = (e, a, T, p) => { const dx = p.x - e.x, dy = p.y - e.y, f = dx * Math.cos(a) + dy * Math.sin(a); return f > 0 && f < T.crackLen + p.r * 0.5 && Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) < T.crackW / 2 + p.r * 0.5; };
const crackAngles = (e, T) => Array.from({ length: T.cracks }, (_, i) => e.a + i / T.cracks * Math.PI * 2);
// 精英丟到地上的圈（look：畫成什麼；acid：落地留酸）
const dropTele = (e, x, y, r, dur, dmg, look, o) => W.tele.push(Object.assign({ id: nid(), x, y, r, t: 0, dur, dmg, src: e.id, by: e.type, look }, o));
const nearestTo = (e, t) => fighters().reduce((b, p) => (dist(p, e) < dist(b, e) ? p : b), t);   // t：現在盯著的；最後一個人剛好在這一步倒下時還有人可以比

Object.assign(ENEMY_AI, {
  lich(e, T, t, dt) {
    const blink = () => {   // 瞬移：挑一個離大家不近不遠的生怪點；原地留一團火
      const ps = fighters(), far = s => Math.min(...ps.map(p => Math.hypot(p.x - s.x, p.y - s.y)));
      const cand = roomSpots(fightRoom()).filter(s => { const d = far(s); return d >= T.near[0] && d <= T.near[1] && Math.abs(s.y - t.y) <= T.nearY && Math.hypot(s.x - e.x, s.y - e.y) > 200; });
      const to = pick(cand.length ? cand : roomSpots(fightRoom()));
      dropTele(e, e.x, e.y, T.trailR, T.trailT, T.trail, 'fire');
      emitFx({ k: 'blink', x: Math.round(e.x), y: Math.round(e.y) });
      e.x = to.x; e.y = to.y;
      emitFx({ k: 'blink', x: Math.round(e.x), y: Math.round(e.y) });
    };
    if (e.st === 'volley') {   // 第二波射第一波的空隙：方向照第一波，不重瞄
      if (e.t < T.bolt2At) return;
      for (let i = 0; i < T.bolts2; i++) enemyShoot(e, e.a + (i - (T.bolts2 - 1) / 2) * 0.28, T.bulletSpeed, T.dmg, 8);
      return void goSt(e, 'move', { t: T.boltAt + T.bolt2At });
    }
    if (e.st === 'flame') {   // 追火：同一個人腳下連冒
      const q = playerBySlot(e.tgt), p = q && fighters().includes(q) ? q : t;
      if (e.fn < T.flames && e.t >= e.fn * T.flameGap) { e.fn++; dropTele(e, p.x, p.y, T.flameR, T.flameT, T.flame, 'fire'); }
      if (e.t >= (T.flames - 1) * T.flameGap + T.flameT) goSt(e, 'pant');
      return;
    }
    if (e.st === 'pant') { if (e.t >= T.pant) goSt(e, 'rec', { t: T.rec }); return; }
    if (e.st === 'move') {
      e.a = angTo(e, t);
      if (!e.shot && e.t >= T.boltAt) { e.shot = 1; for (let i = 0; i < T.bolts; i++) enemyShoot(e, e.a + (i - (T.bolts - 1) / 2) * 0.28, T.bulletSpeed, T.dmg, 8); return void goSt(e, 'volley'); }
      if (e.t >= T.idle) {
        const k = pickMove(e, [['summon', minions(e) < T.cap], ['flame', 1]], Infinity);   // 中間一定隔著彈幕，骷髏兵滿了就一直追火
        if (k === 'flame') return void goSt(e, 'flame', { fn: 0, tgt: t.slot });
        const c = clampTo(fightRoom(), t.x + Math.cos(e.a + Math.PI) * 110, t.y + Math.sin(e.a + Math.PI) * 110, T.circle);
        Object.assign(e, { st: 'wind', t: 0, taken: 0, tx: c.x, ty: c.y });
      }
    } else if (e.st === 'wind') {
      if (e.taken >= T.breakDmg * e.maxhp) {   // 唸到一半被打斷：圈消失、暈一下
        emitFx({ k: 'interrupt', x: Math.round(e.tx), y: Math.round(e.ty) });
        setStun(e, T.breakStun); Object.assign(e, { st: 'rec', t: 0, tx: 0, ty: 0 });
      } else if (e.t >= T.cast) {
        T.summon.slice(0, Math.max(0, T.cap - minions(e))).forEach((k, i) => { const a = i / T.summon.length * Math.PI * 2; spawnMinion(k, e.tx + Math.cos(a) * T.circle * 0.6, e.ty + Math.sin(a) * T.circle * 0.6, e); });
        Object.assign(e, { st: 'rec', t: 0, tx: 0, ty: 0 });
      }
    } else if (e.t >= T.rec) {
      blink();
      if (e.rage && !e.twice) goSt(e, 'rec', { t: T.rec - T.again, twice: 1 }); else goSt(e, 'move', { shot: 0, twice: 0 });   // 換兇：馬上再瞬移一次
    }
  },
  hook(e, T, t, dt) {
    if (!e.torn && e.hp < e.maxhp * T.tear) {
      e.torn = 1; emitFx({ k: 'die', x: Math.round(e.x), y: Math.round(e.y), big: 1 });
      for (let i = 0; i < T.tearN; i++) spawnMinion('mite', e.x + (i ? 40 : -40), e.y + 20, e);
    }
    e.hk = (e.hk == null ? T.hookCd * 0.4 : e.hk) - dt; e.nx = (e.nx == null ? T.next : e.nx) - dt;
    if (e.st === 'move') {
      const far = fighters().reduce((b, p) => (dist(p, e) > dist(b, e) ? p : b), t);
      if (e.nx <= 0) {
        const n = nearestTo(e, t), d = dist(n, e), k = pickMove(e, [['hook', e.hk <= 0 && dist(far, e) > T.slashR + 120], ['sweep', d < T.sweepR], ['chain', d < T.chainR[1]]], dt);
        if (k === 'hook') return void goSt(e, 'aim', { tgt: far.slot });
        if (k) return void goSt(e, k, { a: angTo(e, n) });
      }
      e.a = angTo(e, t);
      if (dist(e, t) > e.r + t.r + 4) walk(e, e.a, T.speed, dt); else if (e.cd <= 0) { e.cd = T.every; hurtPlayer(t, T.dmg, e); }
    } else if (e.st === 'aim') {
      const p = playerBySlot(e.tgt);
      if (p && e.t < T.aimT * 0.7) e.a = angTo(e, p);
      if (e.t >= T.aimT) Object.assign(e, { st: 'hook', t: 0, hd: e.r });
    } else if (e.st === 'hook') {
      e.hd += T.hookSpeed * dt;
      const hx = e.x + Math.cos(e.a) * e.hd, hy = e.y + Math.sin(e.a) * e.hd;
      e.tx = hx; e.ty = hy;
      const p = fighters().find(q => Math.hypot(q.x - hx, q.y - hy) < q.r + 10);
      if (p && !(p.inv > 0 || p.dInv > 0)) {   // 鉤到（閃身中鉤不到）：拉到面前，接著大砍（鉤子本身不扣血，不然被打的無敵時間會讓大砍落空）
        pushPlayer(p, e.x, e.y, -pullSpeed(Math.max(0, dist(p, e) - e.r - p.r - 24)));
        Object.assign(e, { st: 'slash', t: 0, a: angTo(e, p), tx: 0, ty: 0 });
      } else if (e.hd > T.hookLen || eliteBlocked(hx, hy, 4)) {
        emitFx({ k: 'block', x: Math.round(hx), y: Math.round(hy) });
        let d = e.hd; while (d > 0 && eliteBlocked(e.x + Math.cos(e.a) * d, e.y + Math.sin(e.a) * d, e.r)) d -= 6;   // 落在牠站得下的地方
        d = Math.max(0, d); goSt(e, 'stuck', { hk: T.hookCd, last: 'yank', tx: e.x + Math.cos(e.a) * d, ty: e.y + Math.sin(e.a) * d, x0: e.x, y0: e.y, pullT: Math.max(0.1, d / T.pullSpeed) });
      }
    } else if (e.st === 'stuck') { if (e.t >= T.stuck) goSt(e, 'pull', { x0: e.x, y0: e.y }); }
    else if (e.st === 'pull') {   // 順著鏈子把自己拉過去，落地砸一圈
      const k = clamp(e.t / e.pullT, 0, 1); e.x = lerp(e.x0, e.tx, k); e.y = lerp(e.y0, e.ty, k); e.air = k < 1;
      if (k < 1) return;
      areaHit(e, T.slam, p => dist(p, e) < T.slamR + p.r * 0.5, 320);
      emitFx({ k: 'eboom', x: Math.round(e.x), y: Math.round(e.y), r: T.slamR, by: e.type }); goSt(e, 'pant', { tx: 0, ty: 0 });
    } else if (e.st === 'sweep') {
      if (e.t < T.sweepWind) return;
      areaHit(e, T.sweep, p => inWedge(e, p, T.sweepR, Math.PI));
      emitFx({ k: 'eswing', x: Math.round(e.x), y: Math.round(e.y), a: +e.a.toFixed(2), r: T.sweepR, arc: Math.PI });
      if (e.rage) goSt(e, 'chain', { last: 'chain' }); else goSt(e, 'rec');   // 換兇：掃完接甩鏈
    } else if (e.st === 'chain') {
      if (e.t < T.chainWind) return;
      areaHit(e, T.chain, p => dist(p, e) > T.chainR[0] && dist(p, e) < T.chainR[1] + p.r * 0.5);
      emitFx({ k: 'echain', id: e.id, x: Math.round(e.x), y: Math.round(e.y), r0: T.chainR[0], r: T.chainR[1] }); goSt(e, 'pant');
    } else if (e.st === 'pant') { if (e.t >= T.pant) goSt(e, 'move', { nx: T.next }); }
    else if (e.st === 'slash') {
      if (e.t >= T.slashWind) {
        for (const p of fighters()) if (dist(p, e) < T.slashR + p.r && Math.abs(angDiff(e.a, angTo(e, p))) < T.swing / 2) hurtPlayer(p, T.slash, e);
        emitFx({ k: 'eswing', x: Math.round(e.x), y: Math.round(e.y), a: +e.a.toFixed(2), r: T.slashR, arc: T.swing });
        Object.assign(e, { st: 'rec', t: 0, hk: T.hookCd });
      }
    } else if (e.t >= T.rec) goSt(e, 'move', { nx: T.next });
  },
  brood(e, T, t, dt) {
    e.lay = (e.lay == null ? 1 : e.lay) - dt; e.nx = (e.nx == null ? T.next : e.nx) - dt;
    if (e.rage) e.scr = (e.scr == null ? T.screamAt : e.scr) - dt;
    const kids = () => W.enemies.filter(m => m.from === e.id && !m.dead && ENEMIES[m.type].hatch);
    if (e.st === 'spray') {   // 噴一圈，地上留酸
      if (e.t < T.sprayWind) return;
      areaHit(e, T.spray, p => dist(p, e) < T.sprayR + p.r * 0.5);
      emitFx({ k: 'espray', x: Math.round(e.x), y: Math.round(e.y), r: T.sprayR });
      W.acids.push({ id: nid(), x: e.x, y: e.y, r: T.sprayR, t: 0, life: T.sprayLife, dmg: T.acid, src: e.id, by: e.type });
      return void goSt(e, 'move', { nx: T.next });
    }
    if (e.st === 'toss') { if (e.t >= T.ballT) goSt(e, 'pant'); return; }
    if (e.st === 'scream') {   // 叫完場上的卵一起孵
      if (e.t < T.scream) return;
      for (const m of kids()) m.t = Math.max(m.t, ENEMIES[m.type].hatch);
      return void goSt(e, 'pant');
    }
    if (e.st === 'pant') { if (e.t >= T.pant) goSt(e, 'move', { nx: T.next }); return; }
    if (e.st === 'move') {
      if (e.rage && e.scr <= 0) { e.scr = T.screamEvery; e.last = 'scream'; emitFx({ k: 'scream', id: e.id, x: Math.round(e.x), y: Math.round(e.y) }); return void goSt(e, 'scream'); }
      e.a = angTo(e, t);
      if (dist(e, t) > e.r + t.r + 4) walk(e, e.a, T.speed, dt);
      else if (e.cd <= 0) { e.cd = T.every; if (hurtPlayer(t, T.dmg, e)) pushPlayer(t, e.x, e.y, 320); }
      const eggs = e.last === 'spit' ? [] : kids().filter(m => !m.spat && m.t > ENEMIES[m.type].hatch - T.spitAt);
      if (eggs.length) { for (const m of eggs) m.spat = 1; return void goSt(e, 'aim', { last: 'spit' }); }
      if (e.lay <= 0 && e.last !== 'lay') { e.lay = T.lay; if (minions(e) < T.cap) return void goSt(e, 'wind', { last: 'lay' }); }
      if (e.nx > 0) return;
      const k = pickMove(e, [['spray', dist(nearestTo(e, t), e) < T.sprayAt], ['toss', 1]], dt);
      if (k) goSt(e, k);
      if (k === 'toss') for (const p of fighters()) dropTele(e, p.x, p.y, T.ballR, T.ballT, T.ball, 'ball', { acid: { r: T.ballR, life: T.ballLife, dmg: T.acid } });
    } else if (e.st === 'aim') {
      if (e.t < T.spitWind * 0.7) e.a = angTo(e, t);
      if (e.t >= T.spitWind) { for (let i = 0; i < T.spitN; i++) enemyShoot(e, e.a + (i - (T.spitN - 1) / 2) * T.spitGap, T.bulletSpeed, T.spitDmg, 7); e.st = 'move'; e.t = 0; }
    } else if (e.st === 'wind' && e.t >= T.wind) {
      for (let i = 0; i < T.eggs; i++) { const s = spotNear(e.x, e.y, T.layR[0], T.layR[1]); spawnMinion('egg', s.x, s.y, e); }
      e.st = 'move'; e.t = 0;
    }
  },
  egg(e, T) {
    if (e.t < T.hatch) return;
    const mom = enemyById(e.from);
    for (const k of T.into) spawnMinion(k, e.x + rand(-14, 14), e.y + rand(-8, 8), mom || e);
    e.hp = 0; checkDeath(e);
  },
  ram(e, T, t, dt) {
    if (e.st === 'gore') {   // 甩角：往前掃，把人頂飛
      if (e.t < T.goreWind) return;
      areaHit(e, T.gore, p => inWedge(e, p, T.goreR, T.goreArc), 620);
      emitFx({ k: 'eswing', x: Math.round(e.x), y: Math.round(e.y), a: +e.a.toFixed(2), r: T.goreR, arc: T.goreArc }); goSt(e, 'rec');
    } else if (e.st === 'stomp') {
      if (e.t < T.stompWind) return;
      const A = crackAngles(e, T); areaHit(e, T.crack, p => A.some(a => inCrack(e, a, T, p)));
      emitFx({ k: 'equake', x: Math.round(e.x), y: Math.round(e.y), as: A.map(a => +a.toFixed(2)), len: T.crackLen, w: T.crackW }); goSt(e, 'pant');
    } else if (e.st === 'pant') { if (e.t >= T.pant) goSt(e, 'move', { cd: T.every }); }
    else if (e.st === 'again') {   // 第一次撞牆：轉身再瞄一次
      if (e.t < T.again * T.lock) e.a = angTo(e, leadAim(e, t));
      if (e.t >= T.again) goSt(e, 'act', { hit: {}, lx: null, two: 1 });
    } else if (e.st === 'move') {
      e.a = angTo(e, t); walk(e, e.a, T.speed, dt);
      if (e.cd > 0) return;
      const n = nearestTo(e, t), d = dist(n, e), k = pickMove(e, [['ram', dist(e, t) < T.reach], ['gore', d < T.goreR], ['stomp', d < T.crackLen]], dt);
      if (k === 'ram') goSt(e, 'wind', { sham: Math.random() < T.fake ? 1 : 0 }); else if (k) goSt(e, k, { a: angTo(e, n) });
    } else if (e.st === 'fake') { e.a = angTo(e, t); if (e.t >= T.fakeRest) { e.st = 'wind'; e.t = 0; } }   // 假衝完停一下，重新瞄（這次是真的）
    else if (e.st === 'wind') {
      if (e.sham && e.t >= T.fakeAt) { e.st = 'fake'; e.t = 0; e.sham = 0; return; }
      if (e.t < T.aimT * T.lock) e.a = angTo(e, leadAim(e, t));
      if (e.t >= T.aimT) goSt(e, 'act', { hit: {}, lx: null, two: 0 });
    } else if (e.st === 'act') {
      const nx = e.x + Math.cos(e.a) * T.ramSpeed * dt, ny = e.y + Math.sin(e.a) * T.ramSpeed * dt;
      const stuck = e.lx != null && Math.hypot(e.x - e.lx, e.y - e.ly) < T.ramSpeed * dt * 0.3;   // 上一步被牆角推回來（判定圈比推人的圈小，撞到凸角時會這樣）
      e.lx = e.x; e.ly = e.y;
      if (stuck || eliteBlocked(nx, ny, e.r * 0.7)) {   // 撞上去：第一次轉身再衝，第二次暈、殼打開；障礙物都撞碎
        const c = pillarAt(nx, ny, e.r * 0.7); if (c && c[3] != null) smashObstacle(c[3]);
        emitFx({ k: 'thud', x: Math.round(nx), y: Math.round(ny) });
        if (e.rage) for (const p of fighters()) { const a = rand(0, Math.PI * 2), k = rand(0, T.rockOff), q = clampTo(fightRoom(), p.x + Math.cos(a) * k, p.y + Math.sin(a) * k, 20); dropTele(e, q.x, q.y, T.rockR, T.rockT, T.rock, 'rock'); }
        if (!e.two) return void goSt(e, 'again');
        setStun(e, T.stun); Object.assign(e, { st: 'move', t: 0, cd: T.every + T.stun, open: T.stun });
        return;
      }
      e.x = nx; e.y = ny;
      for (const p of fighters()) if (!e.hit[p.slot] && dist(p, e) < p.r + e.r) { if (hurtPlayer(p, T.dmg, e)) { e.hit[p.slot] = 1; pushPlayer(p, e.x, e.y, 520); } }
      if (e.t >= T.ramMax) { e.st = 'rec'; e.t = 0; }
    } else if (e.t >= T.rec) { e.st = 'move'; e.cd = T.every; }
  },
});

function enemyShoot(e, a, speed, dmg, r) {
  W.eb.push({ x: e.x + Math.cos(a) * e.r, y: e.y + Math.sin(a) * e.r, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: r || 7, dmg, life: 4, from: e.id, by: foeKind(e) });
}

// mul：血照人數乘幾倍（沒給：精英照 HP_N、小怪照 HP_MOB）；1＝跟單人一樣；0＝不照人數、也不乘怪血和房型倍率，只照深度（屍巫叫的骷髏兵）
function spawnEnemy(type, x, y, mul = ENEMIES[type].elite ? W.hpMul : W.mobMul) {
  const T = ENEMIES[type], room = fightRoom(), hp = Math.round(T.hp * (mul ? mul * CFG.WAVES.hp * (room && ROOM_KINDS[room.kind].hp || 1) : 1) * (1 + CFG.WAVES.hpPerDepth * (room ? room.depth : 0)) * foeUp() * (T.elite && gradeAt(5) ? CFG.META.grade.twin : 1));
  const e = newEnemy({ type, x, y, r: T.r, hp, maxhp: hp, spawnT: 0.8, elite: room && room.kind === 'elite' ? 1 : 0 });
  W.enemies.push(e);
  return e;
}
function newEnemy(o) {
  return Object.assign({ id: nid(), a: Math.PI / 2, st: 'move', t: 0, cd: rand(0.5, 1.5), kx: 0, ky: 0, stun: 0, vuln: 0, weak: 0, poison: 0, poisonT: 0, chill: 0, chillT: 0, frozen: 0, shock: 0, taunt: 0, spawnT: 0, armor: 0, ward: 0 }, o);
}

// 房間的蟲：人越多隻數越多（精英不乘，幾個人都只有一隻），一組接一組出來（g 第幾組、pack 哪一種組）；沒有分組的（精英房）打亂
function roomQueue(room) {
  const rows = (list, o) => list.flatMap(([type, k]) => Array.from({ length: manyOf(type, k) }, () => Object.assign({ type }, o)));
  W.packAt = {};
  return room.packs ? room.packs.flatMap((pack, i) => rows(packOf(pack).list, { g: i + 1, pack })) : [...shuffle(rows(room.list)), ...(room.extra ? rows(packOf(room.extra).list, { g: 1, pack: room.extra }) : [])];
}
// 這隻從哪個生怪點出來：離玩家遠的；同一組的在第一隻旁邊（split 的輪流分兩邊），第一隻那邊已經被玩家走近就換地方
function spawnSpot(q) {
  const spots = roomSpots(fightRoom()), ps = W.players.filter(p => p.room === W.room), far = s => Math.min(...ps.map(p => Math.hypot(p.x - s.x, p.y - s.y)));
  const P = q.g && packOf(q.pack), at = W.packAt, side = P && P.split ? (at['n' + q.g] = (at['n' + q.g] || 0) + 1) % 2 : 0, k = q.g + ':' + side, o = at[q.g + ':' + (1 - side)];
  const near = q.g && at[k] && far(at[k]) > 260 ? spots.filter(s => Math.hypot(s.x - at[k].x, s.y - at[k].y) < 130 && !W.enemies.some(e => !e.dead && Math.hypot(e.x - s.x, e.y - s.y) < 30)) : [];
  if (near.length) return pick(near);
  let best = null;
  for (let tries = 0; tries < 12; tries++) {
    const s = pick(spots), f = Math.min(far(s), 420) + (P && P.split && o ? Math.min(600, Math.hypot(s.x - o.x, s.y - o.y)) : 0);
    if (!best || f > best.f) best = { x: s.x, y: s.y, f };
  }
  if (q.g) at[k] = best;
  return best;
}
// 從場地邊緣、離玩家遠的地方生出排隊的下 n 隻；帶著經驗（這種蟲的點數，人多隻數多所以照人數攤，精英只有一隻給全份：升級快慢跟人數無關）
//   甲（CFG.ARMOR）：精英、第 2 層的怪出來時帶著；精英和王生的沒有
//   王生出來的蟲不走這裡、沒有經驗（不然打王可以一直刷）
function spawnQueued(k = 1) {
  const n = Math.min(W.pending.length, k), share = byCount(CFG.WAVES.count, W.players.length);
  for (const q of W.pending.splice(0, n)) {
    const s = spawnSpot(q), e = spawnEnemy(q.type, s.x, s.y);
    Object.assign(e, { xp: (ENEMY_COST[q.type] || ENEMIES[q.type].cost) / (ENEMIES[q.type].elite ? 1 : share), g: q.g || 0, pack: q.pack });
    if (isElite(e) || Run.floor >= CFG.ARMOR.from) e.armor = e.arm0 = Math.round(e.maxhp * CFG.ARMOR.part);
  }
}

// 精英：人越多，出招之間等越短（CFG.ELITE_WAIT；瞄準、舉手、唸咒這些預兆不變）
const WAIT_KEYS = ['every', 'hookCd', 'rec', 'idle', 'lay', 'next', 'tossCd', 'floatEvery'];
function eliteWait(T) {
  const k = byCount(CFG.ELITE_WAIT, W.players.length); if (!T.elite || k === 1) return T;
  const o = Object.assign({}, T); for (const f of WAIT_KEYS) if (T[f]) o[f] = T[f] / k;
  return o;
}
function updateEnemy(e, dt) {
  const T = ENEMIES[e.type];
  e.t += dt; e.cd -= dt; if (e.open > 0) e.open -= dt;
  if (e.spawnT > 0) { e.spawnT -= dt; return; }
  if (e.stun > 0) { e.stun -= dt; e.hopT = 0; return; }
  if (T.hop && hopBack(e, dt)) return;
  const t = enemyTarget(e);
  if (!t) return;
  e.goal = t;
  // 精英剩一半血：出招之間吼一下換兇的打法（只有一次），吼的時候不打人
  if (T.rage && !e.rage && e.st === 'move' && e.hp <= e.maxhp * T.rage) { goSt(e, 'roar', { rage: 1 }); emitFx({ k: 'roar', id: e.id, x: Math.round(e.x), y: Math.round(e.y) }); }
  if (e.st === 'roar') { if (e.t >= T.roar) goSt(e, 'move'); return; }
  ENEMY_AI[T.ai](e, eliteWait(T), t, dt);
}
