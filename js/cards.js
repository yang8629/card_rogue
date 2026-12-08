// DECKSTRIKE · cards.js：牌（主要玩法：普攻連段＝一副牌，見 docs/設計方向.md）
//   一張牌＝一刀：形狀（打哪裡）＋特性（多做的一件事，都是動作，不是純數值）。
//   每按一下左鍵從自己的牌堆翻一張（自己電腦算，p.pile），這一刀就是那張牌。戰鬥外加牌、刪牌、融合（floor.js 的 RUN_OPS）。
//   每人的牌組存在 Run.decks[slot]（房主是正本、廣播給大家）；招式代號（送給房主的 key）：
//     c<牌的編號>（牌組裡那張）、b<牌的種類>（不在牌組裡的基本牌，例：反擊架式的格擋斬）、
//     後面接 .p<第幾段>（打中後再出手的部分：轉一圈、飛出去、多打一次、三段）、~<0-4>（蓄力幾格）、! 收尾、* 重箭、^ 先手、% 架勢反擊
//   房主用 moveDef(玩家, 代號) 查回同一份招式資料算傷害（隊友的牌組房主也有）。
'use strict';

const K = CFG.CARD, RING = Math.PI * 2;

// ---------- 形狀 ----------
const SHAPES = {
  fan: { name: '扇形', col: '#5ab8ff', text: d => `前方扇形（距離 ${d.range}）` },
  line: { name: '直線', col: '#ffcf4d', text: d => `前方直線（長 ${d.range}）` },
  ring: { name: '一圈', col: '#c58cff', text: d => `身邊一圈（半徑 ${d.range}）` },
  lob: { name: '丟', col: '#8cff5a', text: d => `丟到準星（最遠 ${d.range}），半徑 ${d.r} 炸開` },
  fly: { name: '刀光', col: '#e8f4ff', text: d => `刀光往前飛 ${d.range}` },   // 只出現在「飛出去」那段
};
const MELEE = ['fan', 'line', 'ring'], ALL = MELEE.concat(['lob']);

// ---------- 特性 ----------
//   on：哪些形狀能有（融合時不合的特性不會加上去）；text(d)：說明（d＝這張牌的招式資料）
//   mod(d)：改這一刀；part(d)：打中後再出手的一段（d.parts）；step／hop／parry：自己電腦做的移動、無敵（stepPlayer）
//   special：只有特別配方融得出來；col：畫面上的顏色（卡片的徽章、角色旁邊的下一刀）
//   needs(角色)：這個角色用得上才有意義（例：清空要牌池裡有連擊）；角色牌池的牌不能有用不上的特性（tests/cards.js 擋）
const status = d => { const o = {}; for (const k of ['vuln', 'weak', 'poison', 'ignoreShield']) if (d[k]) o[k] = d[k]; return o; };
const flyPart = (d, dirs) => Object.assign({ shape: 'fly', range: K.flyLen, width: K.flyW, dmg: Math.round(d.dmg * K.flyDmg), dirs, at: 0, dur: K.flyLen / K.flySpeed, hitStop: 0 }, status(d));
const flyDirs = d => (d.shape === 'ring' ? [0, 1, 2, 3, 4, 5].map(i => i * RING / 6) : [0]);
const TRAITS = {
  // 連擊：有這個特性的牌只負責存（打中 +1 層、打空歸零）；下一張沒有連擊的牌出手時一次用掉（sim.js 的 startCard／cardHit）
  //   要在自己電腦知道打中沒，所以只有近身形狀能有
  chain: { name: '連擊', col: '#ff7a3d', on: MELEE, text: () => `打中 +1 層連擊（最多 ${K.chainMax} 層，打空歸零）；下一張沒有連擊的牌一次打出去，每層 +${K.chainDmg} 傷害`, mod(d) { d.chain = 1; } },
  // 重箭：這張是一輪的最後一張時變重（招式代號多一個 *，moveDef 換成 heavyDef）
  heavyshot: { name: '重箭', col: '#ffd27a', on: ALL, text: () => `這張是一輪的最後一張時：傷害 ×${K.heavyMul}、擊退`, mod(d) { d.heavyshot = 1; } },
  // 下面都在房主算（sim.js 的 cardEffects）：打中才算，主刀才算（後面那幾段不算）
  //   右鍵的效果不放到牌上（不然右鍵沒存在感），牌只能「餵」右鍵：充能、蓄爆
  // 給隊友：打中時給旁邊的隊友一樣東西（給什麼查 sim.js 的 GIFTS；d.gift 是清單，融合可以疊好幾種）
  rally: { name: '接力', col: '#ffb347', on: ALL, text: () => `打中時，${K.giftR} 內的隊友各 +1 層連擊`, mod(d) { d.gift = (d.gift || []).concat('chain'); } },
  charge: { name: '充能', col: '#5ee6ff', on: ALL, text: () => `打中時，${K.giftR} 內的隊友右鍵冷卻各少 ${K.giftCd} 秒`, mod(d) { d.gift = (d.gift || []).concat('cd'); } },
  orb: { name: '光球', col: '#fff0a0', on: ALL, text: () => `打中的每隻怪掉一顆光球（一刀最多 ${K.orbMax} 顆，${K.orbLife} 秒後消失）；誰走過去撿誰回 ${K.orbHeal} 血`, mod(d) { d.orb = 1; }, needs: C => C.rmb.kind === 'repair' },
  prime: { name: '蓄爆', col: '#b6ff3d', on: ALL, text: () => `打中 +1 層蓄爆（最多 ${K.primeMax} 層）：下一次右鍵引爆，每層毒多打 ${K.primePer}×層數`, mod(d) { d.prime = 1; }, needs: C => C.rmb.kind === 'detonate' && C.pool.some(id => CARDS[id].poison) },
  plate: { name: '上甲', col: '#9ec3ff', on: ALL, text: () => `打中時自己 +${K.plateArm} 護甲`, mod(d) { d.plate = 1; } },
  slam: { name: '甲擊', col: '#7fa8ff', on: ALL, text: () => `打中時把身上的護甲全部變成傷害（每點 +${K.slamMul}），護甲歸零`, mod(d) { d.slam = 1; }, needs: C => C.pool.some(id => CARDS[id].tr.includes('plate')) },
  knock: { name: '擊退', col: '#ff9a4d', on: ALL, text: () => `把敵人推開（小怪暈 ${K.kbStun} 秒）`, mod(d) { d.kb = Math.max(d.kb || 0, K.kb); d.stun = Math.max(d.stun || 0, K.kbStun); } },
  pierce: { name: '穿盾', col: '#ffe04d', on: MELEE, text: () => `打得穿骷髏盾兵的盾（從正面打也有傷害）`, mod(d) { d.ignoreShield = 1; } },
  spin: { name: '轉一圈', col: '#c58cff', on: MELEE, text: () => `打完再轉一圈（半徑 ${K.spinR}，傷害 ×${K.spinDmg}）`,
    part(d) { d.parts.push(Object.assign({ shape: 'ring', range: K.spinR, arc: RING, dmg: Math.round(d.dmg * K.spinDmg), at: K.spinAt, dur: 0.24, hitAt: 0, kb: 80, hitStop: 0.03 }, status(d))); } },
  fly: { name: '飛出去', col: '#9fdcff', on: MELEE, text: d => `刀光往${d.shape === 'ring' ? '四周' : '前'}飛 ${K.flyLen}（傷害 ×${K.flyDmg}）`, part(d) { d.parts.push(flyPart(d, flyDirs(d))); } },
  stun: { name: '暈', col: '#fff07a', on: ALL, text: () => `把小怪打暈 ${K.stun} 秒（打斷蓄力）`, mod(d) { d.stun = Math.max(d.stun || 0, K.stun); } },
  step: { name: '往前踏', col: '#6bff8f', on: MELEE, text: () => `出手時往前踏 ${K.step}`, mod(d) { d.step = K.step; } },
  hop: { name: '往後跳', col: '#4dd9c0', on: ALL, text: () => `打完往後跳 ${K.hop}（跳的時候不會受傷）`, mod(d) { d.hop = 1; } },
  twice: { name: '多打一次', col: '#ff8ad8', on: ALL, text: () => `${K.twiceAt} 秒後同一個地方再打一次（傷害 ×${K.twiceDmg}）`,
    part(d) { const c = Object.assign({}, d, { dmg: Math.round(d.dmg * K.twiceDmg), at: K.twiceAt, hitAt: 0, parts: [], step: 0, hop: 0, parry: 0 }); delete c.tr; d.parts.push(c); } },
  parry: { name: '格擋', col: '#cfe4ff', on: ALL, text: () => `出手的時候 ${K.parry} 秒不會受傷（擋一下再砍）`, mod(d) { d.parry = K.parry; } },
  vuln: { name: '易傷', col: '#ffb14a', on: ALL, text: () => `上易傷 ${K.vuln} 秒（共用狀態：隊友打也痛）`, mod(d) { d.vuln = Math.max(d.vuln || 0, K.vuln); } },
  boomerang: { name: '迴旋鏢', col: '#ffd84d', special: 1, on: MELEE, text: () => `刀光飛出去 ${K.flyLen} 再飛回來，來回各打一次`,
    part(d) { d.parts.push(flyPart(d, flyDirs(d))); d.parts.push(Object.assign(flyPart(d, flyDirs(d)), { at: K.backAt, back: 1 })); } },
  // 代價（不扣血，可以靠操作躲掉）：比較痛，但出完要停一下／自己變脆／把存的連擊丟掉
  stiff: { name: '硬直', col: '#c08a5a', on: ALL, text: () => `傷害 ×${K.cost}；打完站著不能動 ${K.stiff} 秒（衝刺可以取消）`, mod(d) { d.dmg = Math.round(d.dmg * K.cost); d.stiff = K.stiff; d.dur += K.stiff; d.cancel = d.dur; } },
  expose: { name: '破綻', col: '#ff6a8a', on: ALL, text: () => `傷害 ×${K.cost}；出手後 ${K.expose} 秒自己被打多扣 ×${K.exposeMul}`, mod(d) { d.dmg = Math.round(d.dmg * K.cost); d.expose = K.expose; } },
  purge: { name: '清空', col: '#b0a0ff', on: ALL, text: () => `傷害 ×${K.purgeMul}；出手時把存的連擊丟掉（不加傷害）`, mod(d) { d.dmg = Math.round(d.dmg * K.purgeMul); d.purge = 1; }, needs: C => C.pool.some(id => CARDS[id].tr.includes('chain')) },
  // 在一輪裡的位置：一輪的第一張變快（重箭是最後一張）
  lead: { name: '先手', col: '#7affd8', on: ALL, text: () => `這張是一輪的第一張時：出手快一倍`, mod(d) { d.lead = 1; } },
  // 砍子彈：揮到的敵人子彈直接消失（房主算，sim.js 的 ACT_APPLY.cut）
  deflect: { name: '斬彈', col: '#e8f0ff', on: MELEE, text: () => `揮到的敵人子彈會被砍掉`, mod(d) { d.deflect = 1; } },
  // 控場：把敵人往自己（丟的：往落點）拉過來
  pull: { name: '拉近', col: '#9a7aff', on: ALL, text: d => `把敵人往${d.shape === 'lob' ? '落點' : '自己'}拉過來`, mod(d) { d.kb = -K.pull; d.stun = Math.max(d.stun || 0, K.kbStun); } },
  fan3: { name: '千刃', col: '#ffd84d', special: 1, on: MELEE, text: () => `三道刀光往前散開飛出去`, part(d) { d.parts.push(flyPart(d, [-K.fan3, 0, K.fan3])); } },
};
const TRAIT_IDS = Object.keys(TRAITS).filter(t => !TRAITS[t].special);

// ---------- 出招方式（牌本身的，跟形狀一樣：融合時跟著主牌，不能融到別張） ----------
//   按法和節奏不一樣：hold 蓄力（按住越久越大，放開才出）、tri 三段（一張牌快速三下，第三下重擊）、lunge 突進（人衝過去砍）、
//   stance 架勢（先擺姿勢，這段時間被打到 → 馬上反擊、傷害加倍；沒被打就照常砍）、mine 埋設（丟到地上，過一下才炸）
//   自己電腦做的（蓄多久、擺架勢）在 sim.js 的 startCard／stepAct；房主只看招式代號（~ 蓄力格數、% 反擊）
const MODES = {
  hold: { name: '蓄力', col: '#ff6a4d', text: () => `按住蓄力（最多 ${K.holdT} 秒），放開才出：蓄滿傷害 ×${1 + K.holdMul}、範圍 ×${1 + K.holdRange}`, mod(d) { d.hold = K.holdT; } },
  tri: { name: '三段', col: '#ff8ad8', text: () => `一張牌連砍三下（第二下 ×${K.triDmg[0]}、第三下重擊 ×${K.triDmg[1]}）`,
    mod(d) { K.triAt.forEach((at, i) => { const c = Object.assign({}, d, { dmg: Math.round(d.dmg * K.triDmg[i]), at, hitAt: 0, parts: [], step: 0, hop: 0, parry: 0, heavy: i === 1 ? 1 : d.heavy }); delete c.tr; d.parts.push(c); }); } },
  lunge: { name: '突進', col: '#6bff8f', text: () => `人往前衝 ${K.lunge} 再砍（衝的時候不會受傷）`, mod(d) { d.step = Math.max(d.step || 0, K.lunge); d.lunge = 1; } },
  stance: { name: '架勢', col: '#cfe4ff', text: () => `先擺架勢 ${K.stance} 秒（不會受傷）：被打到馬上反擊、傷害 ×${K.counterMul}；沒被打就照常砍`, mod(d) { d.stance = K.stance; } },
  mine: { name: '埋設', col: '#d8a05a', text: () => `丟到地上，${K.fuse} 秒後才炸`, mod(d) { d.fuse = K.fuse; } },
};

// ---------- 牌 ----------
//   shape 形狀、dmg 傷害、range 距離（lob：最遠丟多遠）、arc 扇形角度、width 直線的寬、r 丟的炸開半徑、fly 丟的飛行秒數
//   dur 動作多久、hitAt 第幾秒打中、cancel 之後能接下一張、hitStop 打中停頓、kb 擊退、stun 暈、heavy 重擊（大字、震畫面）
//   狀態：vuln 易傷秒數、weak 虛弱秒數、poison 中毒層數、breakShield 破盾；tr 這張牌本來的特性；feel 感覺（說明用）
//   mode 出招方式（MODES：蓄力、三段、突進、架勢、埋設），沒有就是按一下砍一下
const CARDS = {
  // 竊影者
  slash: { name: '斬', shape: 'fan', dmg: 14, range: 86, arc: 2.1, dur: 0.26, hitAt: 0.07, cancel: 0.17, kb: 35, stun: 0.15, hitStop: 0.045, tr: ['chain'], feel: '基本，快，存連擊' },
  heavy: { name: '重斬', shape: 'fan', dmg: 30, range: 100, arc: 2.7, dur: 0.42, hitAt: 0.14, cancel: 0.32, hitStop: 0.1, heavy: 1, tr: ['knock'], feel: '慢、痛、把怪推開' },
  thrust: { name: '突刺', shape: 'line', dmg: 20, range: 213, width: 20, dur: 0.3, hitAt: 0.1, cancel: 0.22, kb: 50, hitStop: 0.05, tr: ['pierce'], feel: '遠、窄' },
  whirl: { name: '迴旋', shape: 'ring', dmg: 13, range: 92, dur: 0.34, hitAt: 0.1, cancel: 0.26, kb: 60, hitStop: 0.04, tr: ['spin'], feel: '被包圍時好用' },
  toss: { name: '投擲', shape: 'fan', dmg: 10, range: 70, arc: 1.4, dur: 0.28, hitAt: 0.08, cancel: 0.2, hitStop: 0.03, tr: ['fly'], feel: '打遠的' },
  upper: { name: '上挑', shape: 'fan', dmg: 12, range: 80, arc: 1.6, dur: 0.3, hitAt: 0.09, cancel: 0.22, hitStop: 0.05, tr: ['stun'], feel: '打斷怪的蓄力' },
  stepcut: { name: '踏步斬', shape: 'fan', dmg: 15, range: 86, arc: 2.0, dur: 0.3, hitAt: 0.12, cancel: 0.22, kb: 35, hitStop: 0.045, tr: ['step'], feel: '追上逃跑的怪' },
  backcut: { name: '後撤斬', shape: 'fan', dmg: 15, range: 86, arc: 2.1, dur: 0.3, hitAt: 0.07, cancel: 0.24, kb: 35, hitStop: 0.045, tr: ['hop'], feel: '砍完就退' },
  double: { name: '連刺', shape: 'line', dmg: 11, range: 140, width: 18, dur: 0.32, hitAt: 0.08, cancel: 0.26, hitStop: 0.03, tr: ['twice'], feel: '一張牌兩下' },
  quake: { name: '震地', shape: 'ring', dmg: 22, range: 150, dur: 0.62, hitAt: 0.36, cancel: 0.5, hitStop: 0.08, heavy: 1, tr: ['knock'], feel: '清一群，但很慢' },
  pounce: { name: '飛撲', mode: 'lunge', shape: 'fan', dmg: 16, range: 84, arc: 1.9, dur: 0.36, hitAt: 0.16, cancel: 0.28, kb: 40, hitStop: 0.05, tr: [], feel: '衝過去砍，衝的時候不會受傷' },
  tricut: { name: '三連斬', mode: 'tri', shape: 'fan', dmg: 10, range: 84, arc: 2.0, dur: 0.42, hitAt: 0.07, cancel: 0.38, kb: 20, hitStop: 0.03, tr: [], feel: '一張牌砍三下' },
  bigcharge: { name: '蓄力斬', mode: 'hold', shape: 'fan', dmg: 22, range: 96, arc: 2.5, dur: 0.36, hitAt: 0.08, cancel: 0.28, hitStop: 0.08, tr: ['knock'], feel: '按住蓄，放開一大刀' },
  allin: { name: '捨身斬', shape: 'fan', dmg: 18, range: 90, arc: 2.2, dur: 0.3, hitAt: 0.09, cancel: 0.22, kb: 40, hitStop: 0.06, tr: ['expose'], feel: '很痛，但砍完要閃' },
  swat: { name: '撥刀', shape: 'fan', dmg: 12, range: 88, arc: 2.4, dur: 0.26, hitAt: 0.06, cancel: 0.18, kb: 30, hitStop: 0.04, tr: ['deflect'], feel: '把飛來的子彈砍掉' },
  parry: { name: '格擋斬', shape: 'fan', dmg: 14, range: 86, arc: 2.1, dur: 0.32, hitAt: 0.16, cancel: 0.26, kb: 35, hitStop: 0.045, tr: ['parry'], feel: '擋一下再砍' },
  relay: { name: '呼應斬', shape: 'fan', dmg: 13, range: 86, arc: 2.1, dur: 0.28, hitAt: 0.08, cancel: 0.2, kb: 35, hitStop: 0.045, tr: ['rally'], feel: '給旁邊的隊友連擊' },
  rend: { name: '易傷斬', shape: 'fan', dmg: 14, range: 90, arc: 2.1, dur: 0.3, hitAt: 0.09, cancel: 0.22, kb: 35, hitStop: 0.05, tr: ['vuln'], feel: '給隊友的' },
  // 盜墓遊俠（shot：畫成子彈的光，不是刀光）
  //   遠程比近戰安全：出手間隔約近戰的 2 倍、不破盾
  bowcharge: { name: '蓄力箭', mode: 'hold', shape: 'line', shot: 1, dmg: 18, range: 420, width: 16, dur: 0.45, hitAt: 0.06, cancel: 0.38, kb: 60, hitStop: 0.06, tr: ['knock'], feel: '按住拉弓，放開把怪射退' },
  quickdraw: { name: '搶先射', shape: 'line', shot: 1, dmg: 14, range: 340, width: 12, dur: 0.48, hitAt: 0.1, cancel: 0.38, hitStop: 0.03, tr: ['lead'], feel: '放在第一張出手很快' },
  shot: { name: '速射', shape: 'line', shot: 1, dmg: 9, range: 330, width: 12, dur: 0.36, hitAt: 0.05, cancel: 0.3, hitStop: 0.02, tr: [], feel: '基本' },
  aimshot: { name: '強弓', shape: 'line', shot: 1, dmg: 16, range: 400, width: 14, dur: 0.5, hitAt: 0.12, cancel: 0.4, kb: 40, hitStop: 0.05, tr: ['heavyshot'], feel: '放在最後一張變重箭' },
  scatter: { name: '散箭', shape: 'line', shot: 1, dmg: 6, range: 280, width: 12, dirs: [-0.22, 0, 0.22], dur: 0.45, hitAt: 0.07, cancel: 0.4, hitStop: 0.02, tr: [], feel: '三道，打一群' },
  backshot: { name: '後跳射', shape: 'line', shot: 1, dmg: 10, range: 330, width: 12, dur: 0.45, hitAt: 0.06, cancel: 0.36, hitStop: 0.02, tr: ['hop'], feel: '射完往後跳' },
  twinshot: { name: '連射', shape: 'line', shot: 1, dmg: 8, range: 330, width: 12, dur: 0.48, hitAt: 0.06, cancel: 0.4, hitStop: 0.02, tr: ['twice'], feel: '一張牌兩發' },
  pinshot: { name: '定身箭', shape: 'line', shot: 1, dmg: 9, range: 360, width: 12, dur: 0.45, hitAt: 0.08, cancel: 0.36, hitStop: 0.03, tr: ['stun'], feel: '打斷怪的蓄力' },
  relayshot: { name: '接力箭', shape: 'line', shot: 1, dmg: 9, range: 340, width: 12, dur: 0.45, hitAt: 0.07, cancel: 0.36, hitStop: 0.02, tr: ['rally'], feel: '給旁邊的隊友連擊' },
  // 祕術師
  toxmine: { name: '毒雷', mode: 'mine', shape: 'lob', dmg: 12, range: 300, r: 70, poison: 6, fly: 0.3, dur: 0.3, hitAt: 0.02, cancel: 0.5, tr: [], feel: '埋在怪要走過去的地方' },
  pullvial: { name: '引力瓶', shape: 'lob', dmg: 6, range: 300, r: 80, poison: 3, fly: 0.34, dur: 0.32, hitAt: 0.02, cancel: 0.5, tr: ['pull'], feel: '把一群怪吸到一起' },
  vial: { name: '毒瓶', shape: 'lob', dmg: 6, range: 330, r: 52, poison: 4, fly: 0.32, dur: 0.3, hitAt: 0.02, cancel: 0.5, tr: [], feel: '遠遠疊毒' },
  bigvial: { name: '大毒瓶', shape: 'lob', dmg: 8, range: 300, r: 80, poison: 5, fly: 0.42, dur: 0.45, hitAt: 0.05, cancel: 0.75, tr: [], feel: '慢，一次毒一群' },
  knife: { name: '毒刃', shape: 'fan', dmg: 8, range: 72, arc: 1.8, poison: 2, dur: 0.26, hitAt: 0.07, cancel: 0.2, hitStop: 0.03, tr: ['hop'], feel: '被貼身時砍一刀就退' },
  primer: { name: '蓄爆瓶', shape: 'lob', dmg: 5, range: 320, r: 62, poison: 2, fly: 0.32, dur: 0.32, hitAt: 0.02, cancel: 0.5, tr: ['prime'], feel: '下一次引爆更痛' },
  signal: { name: '信號瓶', shape: 'lob', dmg: 4, range: 340, r: 72, poison: 2, fly: 0.34, dur: 0.32, hitAt: 0.02, cancel: 0.5, tr: ['charge'], feel: '丟到隊友身邊的怪，隊友的右鍵快點好' },
  fog: { name: '毒霧', shape: 'ring', dmg: 4, range: 110, poison: 3, dur: 0.36, hitAt: 0.12, cancel: 0.3, hitStop: 0.02, tr: [], feel: '身邊全部上毒' },
  // 驅魔神官
  judge: { name: '審判', mode: 'hold', shape: 'ring', dmg: 16, range: 120, dur: 0.42, hitAt: 0.14, cancel: 0.36, kb: 120, vuln: 3, hitStop: 0.08, tr: [], feel: '蓄滿放出聖光，上易傷' },
  ward: { name: '驅散', shape: 'fan', dmg: 10, range: 96, arc: 2.6, dur: 0.28, hitAt: 0.07, cancel: 0.2, kb: 40, hitStop: 0.03, tr: ['deflect', 'orb'], feel: '把子彈驅散、掉光球' },
  wrench: { name: '杖擊', shape: 'fan', dmg: 15, range: 80, arc: 2.0, dur: 0.28, hitAt: 0.08, cancel: 0.2, kb: 40, hitStop: 0.045, tr: ['orb'], feel: '基本，打中掉光球' },
  clamp: { name: '聖印', shape: 'fan', dmg: 12, range: 80, arc: 1.8, dur: 0.3, hitAt: 0.09, cancel: 0.24, kb: 30, hitStop: 0.04, tr: ['charge'], feel: '隊友的右鍵快點好' },
  bigwrench: { name: '重杖', shape: 'fan', dmg: 26, range: 92, arc: 2.4, dur: 0.44, hitAt: 0.15, cancel: 0.34, hitStop: 0.09, heavy: 1, tr: ['knock'], feel: '慢、痛、推開' },
  bind: { name: '束縛', shape: 'fan', dmg: 10, range: 84, arc: 2.0, weak: 3, dur: 0.3, hitAt: 0.09, cancel: 0.24, hitStop: 0.04, tr: ['stun'], feel: '上虛弱、打暈' },
  callwr: { name: '呼喚', shape: 'fan', dmg: 11, range: 84, arc: 2.1, dur: 0.28, hitAt: 0.08, cancel: 0.22, kb: 35, hitStop: 0.04, tr: ['rally'], feel: '給旁邊的隊友連擊' },
  scan: { name: '聖光波', shape: 'ring', dmg: 8, range: 120, weak: 2, dur: 0.36, hitAt: 0.12, cancel: 0.3, hitStop: 0.02, tr: [], feel: '身邊全部上虛弱' },
  // 守墓騎士
  shieldup: { name: '架盾反擊', mode: 'stance', shape: 'fan', dmg: 18, range: 84, arc: 2.2, dur: 0.3, hitAt: 0.06, cancel: 0.24, kb: 160, weak: 2, hitStop: 0.07, tr: [], feel: '擺好架勢等怪打過來' },
  maul: { name: '重錘', mode: 'hold', shape: 'ring', dmg: 20, range: 110, dur: 0.4, hitAt: 0.12, cancel: 0.36, kb: 200, hitStop: 0.08, heavy: 1, tr: ['stiff'], feel: '蓄滿砸一圈，砸完站著' },
  wrath: { name: '怒擊', shape: 'fan', dmg: 20, range: 80, arc: 2.0, dur: 0.34, hitAt: 0.11, cancel: 0.3, kb: 120, hitStop: 0.08, heavy: 1, tr: ['expose'], feel: '很痛，但出手後被打多扣' },
  // 墓碑是這張牌本身的（不是特性，融合給不了別張）
  rift: { name: '裂地', shape: 'line', dmg: 14, range: 260, width: 20, dur: 0.46, hitAt: 0.14, cancel: 0.5, hitStop: 0.05, stone: 1, tr: [], feel: '地上裂一條線，盡頭冒出墓碑' },
  bash: { name: '盾擊', shape: 'fan', dmg: 16, range: 72, arc: 1.9, dur: 0.34, hitAt: 0.1, cancel: 0.5, weak: 3, stun: 0.45, kb: 260, breakShield: 1, hitStop: 0.06, tr: [], feel: '上虛弱、破盾、打暈' },
  shove: { name: '盾推', shape: 'fan', dmg: 12, range: 92, arc: 2.4, dur: 0.4, hitAt: 0.14, cancel: 0.55, weak: 2, breakShield: 1, hitStop: 0.06, heavy: 1, tr: ['knock'], feel: '把一排推開' },
  charge: { name: '盾衝', shape: 'fan', dmg: 14, range: 76, arc: 1.9, dur: 0.36, hitAt: 0.16, cancel: 0.5, weak: 2, stun: 0.3, kb: 120, breakShield: 1, hitStop: 0.06, tr: ['step'], feel: '衝上去頂人' },
  wall: { name: '鐵壁', shape: 'fan', dmg: 10, range: 76, arc: 2.0, dur: 0.32, hitAt: 0.1, cancel: 0.45, weak: 2, kb: 80, hitStop: 0.05, tr: ['plate'], feel: '邊打邊變硬' },
  crush: { name: '盾砸', shape: 'fan', dmg: 12, range: 80, arc: 1.8, dur: 0.44, hitAt: 0.16, cancel: 0.55, weak: 2, kb: 200, breakShield: 1, hitStop: 0.09, heavy: 1, tr: ['slam'], feel: '把護甲砸出去' },
  call: { name: '號令', shape: 'fan', dmg: 10, range: 90, arc: 2.4, dur: 0.32, hitAt: 0.1, cancel: 0.45, weak: 2, kb: 80, hitStop: 0.05, tr: ['rally'], feel: '給旁邊的隊友連擊' },
  spinshield: { name: '盾旋', shape: 'ring', dmg: 12, range: 96, dur: 0.4, hitAt: 0.14, cancel: 0.55, weak: 2, kb: 120, hitStop: 0.05, tr: ['parry'], feel: '被圍住時擋一下再掃開' },
};

// ---------- 特別配方：特定兩張融出有名字的招（拿掉 drop 這個特性、換成 add） ----------
const RECIPES = {
  boomerang: { name: '迴旋鏢', cards: ['whirl', 'toss'], drop: 'fly', add: 'boomerang' },
  fan3: { name: '千刃', cards: ['double', 'toss'], drop: 'fly', add: 'fan3' },
};

// ---------- 一張牌的招式資料（照形狀＋特性算，快取） ----------
//   牌 c = { u 編號, id 種類, tr 特性, rc 特別配方 }
const defCache = new Map();
function cardDef(c) {
  const ck = c.id + '|' + c.tr.join(',');
  if (defCache.has(ck)) return defCache.get(ck);
  const d = JSON.parse(JSON.stringify(CARDS[c.id]));
  delete d.feel; delete d.name;
  if (d.shape === 'ring') d.arc = RING;
  d.tr = c.tr.slice(); d.parts = [];
  if (d.mode) MODES[d.mode].mod(d);   // 出招方式先算（三段的後兩下照特性改完之前的傷害，下面的特性再各自改）
  for (const t of c.tr) if (TRAITS[t] && TRAITS[t].mod) TRAITS[t].mod(d);
  // 打中後的那幾段一打中就排進 p.later（stepPlayer），接下一張、衝刺都不會吃掉
  for (const t of c.tr) if (TRAITS[t] && TRAITS[t].part) TRAITS[t].part(d);
  defCache.set(ck, d);
  return d;
}
// 收尾（遺物）：範圍變大
const bigDef = d => Object.assign({}, d, { range: Math.round(d.range * K.big), r: d.r ? Math.round(d.r * K.big) : d.r, big: 1 });
// 重箭（特性）：一輪的最後一張傷害加倍、擊退
// 蓄力（出招方式）：蓄了幾格（0～4）傷害、範圍跟著變大；3 格以上算重擊
const holdDef = (d, n) => n ? Object.assign({}, d, { dmg: Math.round(d.dmg * (1 + K.holdMul * n / 4)), range: Math.round(d.range * (1 + K.holdRange * n / 4)), r: d.r ? Math.round(d.r * (1 + K.holdRange * n / 4)) : d.r, heavy: n >= 3 ? 1 : d.heavy, held: n }) : d;
// 先手（特性）：一輪的第一張出手快一倍
const leadDef = d => Object.assign({}, d, { dur: d.dur * K.lead, hitAt: d.hitAt * K.lead, cancel: d.cancel * K.lead, fast: 1 });
// 架勢反擊：被打到之後的那一刀
const counterDef = d => Object.assign({}, d, { dmg: Math.round(d.dmg * K.counterMul), heavy: 1, countered: 1 });
// 翻滾完的箭：變粗、推開（分裂箭：每道再分三道）
const rolledDef = (d, rb) => Object.assign({}, d, { width: Math.round(d.width * rb.big), kb: Math.max(d.kb || 0, rb.kb), stun: Math.max(d.stun || 0, rb.kbStun), heavy: 1 },
  rb.split ? { dirs: (d.dirs || [0]).flatMap(o => [o - rb.split, o, o + rb.split]) } : null);
const heavyDef = d => Object.assign({}, d, { dmg: Math.round(d.dmg * K.heavyMul), kb: Math.max(d.kb || 0, K.kb), stun: Math.max(d.stun || 0, K.kbStun), heavy: 1 });

// 這個人牌組裡的某一張
const deckOf = slot => (Run.decks && Run.decks[slot]) || [];
const findCard = (slot, u) => deckOf(slot).find(c => c.u === u) || null;
const baseCard = id => ({ u: 0, id, tr: CARDS[id].tr.slice() });

// 招式代號 → 招式資料（自己電腦和房主用同一個算法）
const KEY_RE = /^(?:c(\d+)|b([a-z0-9]+))(?:\.p(\d+))?(?:~([0-4]))?([!*^%&]*)$/;   // ~ 蓄力幾格；結尾 ! 收尾、* 重箭、^ 先手、% 架勢反擊、& 翻滾完的箭
function moveDef(p, key) {
  if (!p || typeof key !== 'string') return null;
  if (key === 'rmb') return rmbDef(p);
  const m = KEY_RE.exec(key);
  if (!m) return null;
  const c = m[1] ? findCard(p.slot, +m[1]) : CARDS[m[2]] ? baseCard(m[2]) : null;
  if (!c) return null;
  const d = cardDef(c);
  if (m[3] != null) return d.parts[+m[3]] || null;
  let out = d;
  if (m[4] != null) { if (!d.hold) return null; out = holdDef(out, +m[4]); }
  if (m[5].includes('^')) { if (!d.lead) return null; out = leadDef(out); }
  if (m[5].includes('%')) { if (!d.stance) return null; out = counterDef(out); }
  if (m[5].includes('*')) out = heavyDef(out);
  if (m[5].includes('!')) out = bigDef(out);
  if (m[5].includes('&')) { const rb = rmbDef(p); if (!rb.keep || !d.shot) return null; out = rolledDef(out, rb); }
  return out;
}

// ---------- 說明（從數字產生） ----------
const cardName = c => (c.rc ? RECIPES[c.rc].name : CARDS[c.id].name) + (c.tr.length > CARDS[c.id].tr.length && !c.rc ? '＋' : '');
const traitNames = c => c.tr.map(t => TRAITS[t].name);
function cardText(c) {
  const d = cardDef(c), out = [`${SHAPES[d.shape].text(d)}，傷害 ${d.dmg}`];
  if (d.mode) out.unshift(`${MODES[d.mode].name}：${MODES[d.mode].text(d)}`);
  if (d.poison) out.push(`中毒 +${d.poison} 層`);
  if (d.weak) out.push(`虛弱 ${d.weak} 秒`);
  if (d.breakShield) out.push(`破盾：從正面打到骷髏盾兵，把牠打暈 ${d.stun || 1} 秒、盾放下`);
  if (d.stone) out.push(`盡頭冒出一塊墓碑 ${K.stoneLife} 秒：擋怪、擋子彈，衝撞撞上去會震一圈；每人最多 ${K.stoneMax} 塊`);
  for (const t of c.tr) out.push(`${TRAITS[t].name}：${TRAITS[t].text(d)}`);
  return out.join('；');
}

// ---------- 融合 ----------
//   主牌給形狀；主牌的特性＋副牌的特性（形狀不合的不加、重複的不加），最多 maxTr 個；兩張（三融：三張）變一張
//   特別配方：兩張剛好是配方的那兩種，就換成配方的特性
function fuseResult(main, subs, maxTr) {
  const shape = CARDS[main.id].shape, tr = main.tr.slice();
  let rc = main.rc || null;
  if (subs.length === 1 && main.id !== subs[0].id) for (const [id, rcp] of Object.entries(RECIPES)) if (rcp.cards.includes(main.id) && rcp.cards.includes(subs[0].id) && TRAITS[rcp.add].on.includes(shape)) rc = id;
  for (const s of subs) for (const t of s.tr) if (!tr.includes(t) && TRAITS[t].on.includes(shape)) tr.push(t);
  if (rc && !main.rc) {
    const rcp = RECIPES[rc], i = tr.indexOf(rcp.drop);
    if (i >= 0) tr.splice(i, 1);
    tr.unshift(rcp.add);   // 配方的特性排前面：超過上限時先被留下
  }
  return { id: main.id, tr: tr.slice(0, maxTr), rc };
}
// 能不能融：主牌特性還沒滿，而且融完會多東西（不然只是少一張牌）
function canFuse(main, subs, maxTr) {
  if (!main || !subs.length || subs.some(s => !s || s.u === main.u) || new Set(subs.map(s => s.u)).size !== subs.length) return false;
  if (main.tr.length >= maxTr) return false;
  const r = fuseResult(main, subs, maxTr);
  return r.tr.length > main.tr.length || (!!r.rc && !main.rc);
}

// ---------- 牌堆（自己電腦） ----------
//   p.pile = [{ u, last }]：照牌組排的順序一張一張翻，翻完一輪接回第一張（每輪最後一張標 last，收尾用）；停手不會從頭來
//   牌組改了（排順序、拿牌、融合、刪牌、送人）：從第一張重新開始（自己排的順序才對得上）
function fillPile(p, n) {
  const deck = deckOf(p.slot), sig = deck.map(c => c.u).join();
  if (p.pileSig !== sig) { p.pile = []; p.pileSig = sig; }
  if (!deck.length) return;
  while (p.pile.length < n) {
    const L = deck.map(c => ({ u: c.u, last: false, first: false }));
    L[L.length - 1].last = true; L[0].first = true;
    p.pile.push(...L);
  }
}
// 接下來的幾張（預覽用）：[{ card, key, big 收尾, hv 重箭, ld 先手 }]
function peekCards(p, n) {
  fillPile(p, n);
  const out = p.force ? [{ card: baseCard(p.force), key: 'b' + p.force, big: false }] : [];
  for (const x of p.pile) {
    if (out.length >= n) break;
    const c = findCard(p.slot, x.u), big = x.last && hasRelic(p.slot, 'finale'), hv = x.last && !!c && c.tr.includes('heavyshot'), ld = x.first && !!c && c.tr.includes('lead');
    out.push({ card: c, key: 'c' + x.u + (ld ? '^' : '') + (hv ? '*' : '') + (big ? '!' : ''), big, hv, ld });
  }
  return out;
}
// 翻一張：被打中換來的格擋斬（反擊架式）先出
function drawCard(p) {
  const next = peekCards(p, 1)[0];
  if (!next) return null;
  if (p.force) p.force = null; else p.pile.shift();
  return next;
}
// 跳過下一張（閃身）
function skipCard(p) { fillPile(p, 1); if (p.force) p.force = null; else p.pile.shift(); }
