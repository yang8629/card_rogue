// DECKSTRIKE · cards.js：牌（主要玩法：普攻連段＝一副牌，見 docs/設計方向.md）
//   一張牌＝一刀：形狀（打哪裡）＋特性（多做的一件事，都是動作，不是純數值）。
//   每按一下左鍵從自己的牌堆翻一張（自己電腦算，p.pile），這一刀就是那張牌。戰鬥外加牌、刪牌、融合（floor.js 的 RUN_OPS）。
//   每人的牌組存在 Run.decks[slot]（房主是正本、廣播給大家）；招式代號（送給房主的 key）：
//     c<牌的編號>（牌組裡那張）、
//     後面接 .p<第幾段>（打中後再出手的部分：轉一圈、飛出去、多打一次、三段）、~<0-4>（蓄力幾格）、! 收尾、* 重箭、^ 先手、% 架勢反擊
//   房主用 moveDef(玩家, 代號) 查回同一份招式資料算傷害（隊友的牌組房主也有）。
'use strict';

const K = CFG.CARD, RING = Math.PI * 2;

// ---------- 形狀 ----------
const SHAPES = {
  fan: { name: '扇形', col: '#5ab8ff', text: d => `扇形 ${d.range}` },
  line: { name: '直線', col: '#ffcf4d', text: d => `${d.dirs && d.dirs.length > 1 ? `${d.dirs.length} 道` : ''}直線 ${d.range}` },
  ring: { name: '一圈', col: '#c58cff', round: 1, fix: { arc: RING }, text: d => `一圈 ${d.range}` },
  lob: { name: '丟', col: '#8cff5a', thrown: 1, text: d => `丟到準星，最遠 ${d.range}，炸開 ${d.r}` },
  fly: { name: '刀光', col: '#e8f4ff', text: d => `刀光飛 ${d.range}` },   // 只出現在「飛出去」那段
  circle: { name: '前方圓圈', col: '#ffe9a0', text: d => `前方 ${d.reach} 砸一圈 ${d.range}` },
  copy: { name: '照抄', col: '#e8dcc8', text: d => d.copy < 0 ? `照抄前一張${d.back ? '，打向背後' : ''}` : '照抄後一張，後一張照出' },
};
const MELEE = ['fan', 'line', 'ring', 'circle'], ALL = MELEE.concat(['lob']);

// ---------- 特性 ----------
//   on：哪些形狀能有（融合時不合的特性不會加上去）；text(d)：說明（d＝這張牌的招式資料）
//   mod(d)：改這一刀；part(d)：打中後再出手的一段（d.parts）；parry：自己電腦做的無敵（stepPlayer）
//   special：只有特別配方融得出來；col：畫面上的顏色（卡片的徽章、角色旁邊的下一刀）
//   needs(角色)：這個角色用得上才有意義（例：清空要牌池裡有連擊）；角色牌池的牌不能有用不上的特性（tests/cards.js 擋）
const status = d => { const o = {}; for (const k of ['vuln', 'weak', 'poison', 'chill', 'shock', 'ignoreShield']) if (d[k]) o[k] = d[k]; return o; };
const flyPart = (d, dirs) => Object.assign({ shape: 'fly', range: K.flyLen, width: K.flyW, dmg: Math.round(d.dmg * K.flyDmg), dirs, at: 0, dur: K.flyLen / K.flySpeed, hitStop: 0 }, status(d));
const flyDirs = d => (SHAPES[d.shape].round ? [0, 1, 2, 3, 4, 5].map(i => i * RING / 6) : [0]);
const TRAITS = {
  // 連擊：有這個特性的牌只負責存（打中 +1 層、打空歸零）；下一張沒有連擊的牌出手時一次用掉（sim.js 的 startCard／cardHit）
  //   要在自己電腦知道打中沒，所以只有近身形狀能有
  chain: { name: '連擊', col: '#ff7a3d', on: MELEE, text: () => `打中 +1 層，最多 ${K.chainMax}，打空歸零；下一張沒連擊的牌每層 +${K.chainDmg} 傷害` },
  // 重箭：這張在一招的最後一下時變重（招式代號多一個 *，moveDef 換成 heavyDef）
  heavyshot: { name: '重箭', col: '#ffd27a', on: ALL, text: () => `一招的最後一下時傷害 ×${K.heavyMul}、擊退` },
  // 下面都在房主算（sim.js 的 CARD_FX 的 host）：打中才算，主刀才算（後面那幾段不算）
  //   右鍵的效果不放到牌上（不然右鍵沒存在感），牌只能「餵」右鍵：充能、蓄爆
  // 給隊友：打中時給旁邊的隊友一樣東西（給什麼查 sim.js 的 GIFTS）
  rally: { name: '接力', team: 1, col: '#ffb347', on: ALL, text: () => `打中時 ${K.giftR} 內隊友 +1 層連擊` },
  orb: { name: '光球', col: '#fff0a0', on: ALL, text: () => `每隻怪掉光球，撿到回 ${K.orbHeal} 血；最多 ${K.orbMax} 顆、留 ${K.orbLife} 秒`, needs: C => C.rmb.kind === 'repair' },
  prime: { name: '蓄爆', col: '#b6ff3d', on: ALL, text: () => `打中 +1 層，最多 ${K.primeMax}；下次引爆每層毒 +層數×${K.primePer} 傷害`, needs: C => C.rmb.kind === 'detonate' && C.pool.some(id => CARDS[id].poison) },
  plate: { name: '上甲', col: '#9ec3ff', on: ALL, text: () => `打中 +${K.plateArm} 護甲` },
  slam: { name: '甲擊', col: '#7fa8ff', on: ALL, text: () => `打中時護甲全轉傷害，每點 +${K.slamMul}`, needs: C => C.pool.some(id => CARDS[id].tr.includes('plate')) },
  knock: { name: '擊退', col: '#ff9a4d', on: ALL, text: () => `擊退，小怪暈 ${K.kbStun} 秒`, mod(d) { d.kb = Math.max(d.kb || 0, K.kb); d.stun = Math.max(d.stun || 0, K.kbStun); } },
  pierce: { name: '穿盾', col: '#ffe04d', on: MELEE, text: () => `無視骷髏盾`, mod(d) { d.ignoreShield = 1; } },
  spin: { name: '轉一圈', col: '#c58cff', on: MELEE, text: () => `再轉一圈 ${K.spinR}，傷害 ×${K.spinDmg}`,
    part(d) { d.parts.push(Object.assign({ shape: 'ring', range: K.spinR, arc: RING, dmg: Math.round(d.dmg * K.spinDmg), at: K.spinAt, dur: 0.24, hitAt: 0, kb: 80, hitStop: 0.03 }, status(d))); } },
  fly: { name: '飛出去', col: '#9fdcff', on: MELEE, text: d => `刀光往${SHAPES[d.shape].round ? '四周' : '前'}飛 ${K.flyLen}，傷害 ×${K.flyDmg}`, part(d) { d.parts.push(flyPart(d, flyDirs(d))); } },
  stun: { name: '暈', col: '#fff07a', on: ALL, text: () => `暈眩 ${K.stun} 秒，打斷出招`, mod(d) { d.stun = Math.max(d.stun || 0, K.stun); } },
  twice: { name: '多打一次', col: '#ff8ad8', on: ALL, text: () => `${K.twiceAt} 秒後原地再打一次，傷害 ×${K.twiceDmg}`,
    part(d) { const c = Object.assign({}, d, { dmg: Math.round(d.dmg * K.twiceDmg), at: K.twiceAt, hitAt: 0, parts: [], step: 0, parry: 0 }); delete c.tr; d.parts.push(c); } },
  parry: { name: '格擋', col: '#cfe4ff', on: ALL, text: () => `出手 ${K.parry} 秒無敵`, mod(d) { d.parry = K.parry; } },
  vuln: { name: '易傷', col: '#ffb14a', on: ALL, text: () => `易傷 ${K.vuln} 秒`, mod(d) { d.vuln = Math.max(d.vuln || 0, K.vuln); } },
  boomerang: { name: '迴旋鏢', col: '#ffd84d', special: 1, on: MELEE, text: () => `刀光飛 ${K.flyLen} 再飛回，來回各打一次`,
    part(d) { d.parts.push(flyPart(d, flyDirs(d))); d.parts.push(Object.assign(flyPart(d, flyDirs(d)), { at: K.backAt, back: 1 })); } },
  // 代價（不扣血，可以靠操作躲掉）：比較痛，但出完要停一下／自己變脆／把存的連擊丟掉
  stiff: { name: '硬直', col: '#c08a5a', on: ALL, text: () => `傷害 ×${K.cost}；打完硬直 ${K.stiff} 秒，衝刺可取消`, mod(d) { d.dmg = Math.round(d.dmg * K.cost); d.stiff = K.stiff; d.dur += K.stiff; d.cancel = d.dur; } },
  expose: { name: '空門', col: '#ff6a8a', on: ALL, text: () => `傷害 ×${K.cost}；出手後 ${K.expose} 秒受傷 ×${K.exposeMul}`, mod(d) { d.dmg = Math.round(d.dmg * K.cost); d.expose = K.expose; } },
  purge: { name: '清空', col: '#b0a0ff', on: ALL, text: () => `傷害 ×${K.purgeMul}；清掉連擊`, mod(d) { d.dmg = Math.round(d.dmg * K.purgeMul); }, needs: C => C.pool.some(id => CARDS[id].tr.includes('chain')) },
  // 在一招裡的位置：一招的第一下變快（重箭是最後一下；黃的一組算一下）
  lead: { name: '先手', col: '#7affd8', on: ALL, text: () => `一招的第一下時出手快一倍` },
  // 砍子彈：揮到的敵人子彈直接消失（房主算，sim.js 的 ACT_APPLY.cut）
  deflect: { name: '斬彈', col: '#e8f0ff', on: MELEE, text: () => `斬掉子彈` },
  // 控場：把敵人往自己（丟的：往落點）拉過來
  pull: { name: '拉近', col: '#9a7aff', on: ALL, text: d => `把怪拉向${SHAPES[d.shape].thrown ? '落點' : '自己'}`, mod(d) { d.kb = -K.pull; d.stun = Math.max(d.stun || 0, K.kbStun); } },
  // 右鍵流：蓄右鍵（自己電腦存 p.load，下一次右鍵用掉，招式代號 rmb#層數）
  load: { name: '蓄右鍵', col: '#ffb05a', on: MELEE, text: () => `打中 +1 層，最多 ${K.loadMax}；下次右鍵距離、範圍每層 +${Math.round(K.loadPer * 100)}%`, needs: C => !!C.rmb.grow },
  // 衝刺流：衝刺結束時自動出這張（自己電腦，stepPlayer 的 bufC）
  chase: { name: '追身', col: '#ff8fb0', on: MELEE, text: () => `衝刺結束自動往前打出` },
  // 搭箭／齊射：搭箭的牌不射出去，箭存在弓上（自己電腦的 p.nock）；齊射出手時一起射出去，每支多一道（招式代號加 #支數）
  nock: { name: '搭箭', col: '#d8c08a', on: ['line'], text: () => `搭箭，最多 ${K.nockMax} 支，出手快；下次齊射一起射`, needs: C => C.pool.some(id => CARDS[id].tr.includes('volley')) },
  volley: { name: '齊射', col: '#ffc46b', on: ['line'], text: () => `射出搭好的箭，每支多一道`, needs: C => C.pool.some(id => CARDS[id].tr.includes('nock')) },
  // 聖域：砸完在地上留一片光（房主的 W.zones）：隊友站在裡面比較不痛、怪走進來變虛弱
  sanctum: { name: '聖域', col: '#fff3b0', on: ['circle', 'ring'], text: () => `留一片光 ${K.zoneLife} 秒：裡面的人受傷 ×${K.zoneCut}，怪變虛弱` },
  // 放掉弱化：打中身上有那種弱化的怪，把它用掉、換成一個動作（房主算，sim.js 的 RELEASE）；一個角色只出一種弱化，所以各角色只有自己那種
  discharge: { name: '放電', col: '#c8a6ff', on: ALL, text: () => `打中帶電怪：電跳到 ${K.dischargeR} 內所有帶電怪，各受這一下傷害，電用掉`, mod(d) { d.release = 'shock'; }, needs: C => C.pool.some(id => CARDS[id].shock) },
  spread: { name: '擴散', col: '#8cff5a', on: ALL, text: () => `打中中毒怪：一半的毒傳給 ${K.spreadR} 內的怪`, mod(d) { d.release = 'poison'; }, needs: C => C.pool.some(id => CARDS[id].poison) },
  shatter: { name: '碎冰', col: '#9ee6ff', on: ALL, text: () => `打中冰冷怪：冰碎掉，${K.shatterR} 內每層 ${K.shatterPer} 傷害，凍住算滿層`, mod(d) { d.release = 'chill'; }, needs: C => C.pool.some(id => CARDS[id].chill) },
  fan3: { name: '千刃', col: '#ffd84d', special: 1, on: MELEE, text: () => `三道刀光散開飛出`, part(d) { d.parts.push(flyPart(d, [-K.fan3, 0, K.fan3])); } },
};
const TRAIT_IDS = Object.keys(TRAITS).filter(t => !TRAITS[t].special);

// ---------- 出招方式（牌本身的，跟形狀一樣：融合時跟著主牌，不能融到別張） ----------
//   按法和節奏不一樣：hold 蓄力（按住越久越大，放開才出）、tri 三段（一張牌快速三下，第三下重擊）、lunge 突進（人衝過去砍）、
//   stance 架勢（先擺姿勢，這段時間被打到 → 馬上反擊、傷害加倍；沒被打就照常砍）、mine 埋設（丟到地上，過一下才炸）
//   自己電腦做的（蓄多久、擺架勢）在 sim.js 的 startCard／stepAct；房主只看招式代號（~ 蓄力格數、% 反擊）
const MODES = {
  hold: { name: '蓄力', col: '#ff6a4d', text: () => `按住蓄力，放開出手；蓄滿 ${K.holdT} 秒傷害 ×${1 + K.holdMul}、範圍 ×${1 + K.holdRange}，滿了自動出`, mod(d) { d.hold = K.holdT; } },
  tri: { name: '三段', col: '#ff8ad8', text: () => `連砍三下，第二下 ×${K.triDmg[0]}、第三下 ×${K.triDmg[1]}`,
    mod(d) { K.triAt.forEach((at, i) => { const c = Object.assign({}, d, { dmg: Math.round(d.dmg * K.triDmg[i]), at, hitAt: 0, parts: [], step: 0, parry: 0, heavy: i === 1 ? 1 : d.heavy }); delete c.tr; d.parts.push(c); }); } },
  lunge: { name: '突進', col: '#6bff8f', text: () => `前衝 ${K.lunge} 再砍，無敵`, mod(d) { d.step = Math.max(d.step || 0, K.lunge); } },
  stance: { name: '架勢', col: '#cfe4ff', text: () => `架勢 ${K.stance} 秒無敵，被打就反擊 ×${K.counterMul}；沒被打照常砍`, mod(d) { d.stance = K.stance; } },
  mine: { name: '埋設', col: '#d8a05a', text: () => `落地 ${K.fuse} 秒後爆`, mod(d) { d.fuse = K.fuse; } },
};

// ---------- 牌 ----------
//   shape 形狀、dmg 傷害、range 距離（lob：最遠丟多遠）、arc 扇形角度、width 直線的寬、r 丟的炸開半徑、fly 丟的飛行秒數
//   dur 動作多久、hitAt 第幾秒打中、cancel 之後能接下一張、hitStop 打中停頓、kb 擊退、stun 暈、heavy 重擊（大字、震畫面）
//   狀態：vuln 易傷秒數、weak 虛弱秒數、poison 中毒層數、chill 冰冷層數、shock 帶電秒數、breakShield 破盾；tr 這張牌本來的特性；feel 感覺（說明用）
//   mode 出招方式（MODES：蓄力、三段、突進、架勢、埋設），沒有就是按一下砍一下
const CARDS = {
  // 竊影者（雙短刀：範圍小、出手快）
  dagger: { name: '短刀', shape: 'fan', dmg: 18, range: 80, arc: 1.8, dur: 0.36, hitAt: 0.09, cancel: 0.23, kb: 20, hitStop: 0.03, tr: [], feel: '基本，很快' },
  zap: { name: '雷刃', shape: 'fan', dmg: 22, range: 68, arc: 1.8, shock: 5, dur: 0.4, hitAt: 0.11, cancel: 0.27, hitStop: 0.035, tr: [], feel: '打中的怪帶電' },
  flurry: { name: '連閃', shape: 'fan', dmg: 14, range: 66, arc: 1.8, shock: 3, dur: 0.47, hitAt: 0.09, cancel: 0.36, hitStop: 0.025, tr: ['twice'], feel: '一張砍兩下，都帶電' },
  storm: { name: '雷舞', shape: 'ring', dmg: 22, range: 82, shock: 5, dur: 0.54, hitAt: 0.18, cancel: 0.43, hitStop: 0.03, tr: [], feel: '身邊一圈全部帶電' },
  thrust: { name: '突刺', shape: 'line', dmg: 31, range: 190, width: 18, dur: 0.47, hitAt: 0.14, cancel: 0.34, kb: 40, hitStop: 0.05, tr: ['pierce'], feel: '遠、窄' },
  whirl: { name: '迴旋', shape: 'ring', dmg: 20, range: 80, dur: 0.54, hitAt: 0.16, cancel: 0.4, kb: 50, hitStop: 0.04, tr: ['spin'], feel: '被包圍時好用' },
  toss: { name: '投擲', shape: 'fan', dmg: 16, range: 62, arc: 1.4, dur: 0.43, hitAt: 0.13, cancel: 0.31, hitStop: 0.03, tr: ['fly'], feel: '打遠的' },
  upper: { name: '上挑', shape: 'fan', dmg: 22, range: 68, arc: 1.6, dur: 0.47, hitAt: 0.14, cancel: 0.34, hitStop: 0.05, tr: ['stun'], feel: '打斷怪正要出的招' },
  stepcut: { name: '踏步斬', shape: 'fan', dmg: 25, range: 70, arc: 1.9, dur: 0.47, hitAt: 0.14, cancel: 0.34, kb: 30, hitStop: 0.04, tr: [], feel: '比短刀寬、痛一點' },
  double: { name: '連刺', shape: 'line', dmg: 20, range: 130, width: 16, dur: 0.5, hitAt: 0.13, cancel: 0.4, hitStop: 0.03, tr: ['twice'], feel: '一張牌兩下' },
  pounce: { name: '飛撲', mode: 'lunge', shape: 'fan', dmg: 29, range: 70, arc: 1.8, dur: 0.58, hitAt: 0.18, cancel: 0.43, kb: 35, hitStop: 0.05, tr: [], feel: '衝過去砍・無敵' },
  swat: { name: '撥刀', shape: 'fan', dmg: 18, range: 74, arc: 2.2, dur: 0.4, hitAt: 0.09, cancel: 0.27, kb: 25, hitStop: 0.04, tr: ['deflect'], feel: '把飛來的子彈砍掉' },
  parry: { name: '格擋斬', shape: 'fan', dmg: 23, range: 70, arc: 1.9, dur: 0.5, hitAt: 0.18, cancel: 0.4, kb: 30, hitStop: 0.045, tr: ['parry'], feel: '擋一下再砍' },
  relay: { name: '呼應斬', shape: 'fan', dmg: 20, range: 70, arc: 1.9, dur: 0.43, hitAt: 0.13, cancel: 0.31, kb: 30, hitStop: 0.04, tr: ['rally'], feel: '給旁邊的隊友連擊' },
  loadcut: { name: '蓄勢斬', shape: 'fan', dmg: 20, range: 70, arc: 1.9, dur: 0.43, hitAt: 0.13, cancel: 0.31, kb: 25, hitStop: 0.04, tr: ['load'], feel: '存起來，下一次突進斬衝更遠' },
  chasecut: { name: '追身斬', shape: 'fan', dmg: 25, range: 72, arc: 2.0, dur: 0.47, hitAt: 0.13, cancel: 0.34, kb: 35, hitStop: 0.05, tr: ['chase'], feel: '衝刺完自動砍一刀' },
  arcslash: { name: '放電斬', shape: 'fan', dmg: 18, range: 68, arc: 1.9, dur: 0.4, hitAt: 0.13, cancel: 0.31, kb: 20, hitStop: 0.05, tr: ['discharge'], feel: '把電放掉：電跳到所有帶電的怪' },
  // 葬劍士（大劍：範圍大、出手慢）
  slash: { name: '斬', shape: 'fan', dmg: 23, range: 108, arc: 2.3, dur: 0.46, hitAt: 0.14, cancel: 0.32, kb: 45, stun: 0.15, hitStop: 0.055, tr: ['chain'], feel: '基本，大劍橫掃，存連擊' },
  heavy: { name: '重斬', shape: 'fan', dmg: 55, vuln: 3, range: 125, arc: 2.8, dur: 0.73, hitAt: 0.26, cancel: 0.55, cd: 0.44, hitStop: 0.11, heavy: 1, tr: ['knock'], feel: '慢、痛、把怪推開' },
  quake: { name: '震地', shape: 'ring', dmg: 46, vuln: 2, range: 170, dur: 0.96, hitAt: 0.46, cancel: 0.75, cd: 0.29, hitStop: 0.08, heavy: 1, tr: ['knock'], feel: '清一群，但很慢' },
  tricut: { name: '三連斬', mode: 'tri', shape: 'fan', dmg: 17, range: 104, arc: 2.2, dur: 0.7, hitAt: 0.13, cancel: 0.61, kb: 25, hitStop: 0.04, tr: [], feel: '一張牌砍三下' },
  bigcharge: { name: '蓄力斬', mode: 'hold', shape: 'fan', dmg: 44, range: 118, arc: 2.6, dur: 0.58, hitAt: 0.14, cancel: 0.44, cd: 0.44, hitStop: 0.09, tr: ['knock'], feel: '按住蓄，放開一大刀' },
  allin: { name: '捨身斬', shape: 'fan', dmg: 32, range: 110, arc: 2.3, dur: 0.52, hitAt: 0.17, cancel: 0.38, kb: 50, hitStop: 0.07, tr: ['expose'], feel: '很痛，但砍完要閃' },
  gload: { name: '蓄勢劈', shape: 'fan', dmg: 25, range: 108, arc: 2.2, dur: 0.46, hitAt: 0.14, cancel: 0.32, kb: 35, hitStop: 0.05, tr: ['load'], feel: '存起來，下一次跳劈跳更遠' },
  gchase: { name: '追身劈', shape: 'fan', dmg: 29, range: 110, arc: 2.3, dur: 0.49, hitAt: 0.14, cancel: 0.35, kb: 45, hitStop: 0.06, tr: ['chase'], feel: '衝刺完自動劈一刀' },
  // 盜墓遊俠（shot：畫成子彈的光，不是刀光）
  //   遠程比近戰安全：出手間隔約近戰的 2 倍、不破盾
  bowcharge: { name: '蓄力箭', mode: 'hold', shape: 'line', shot: 1, dmg: 21, range: 420, width: 16, dur: 0.52, hitAt: 0.07, cancel: 0.44, cd: 0.23, kb: 60, hitStop: 0.06, tr: ['knock'], feel: '按住拉弓，放開把怪射退' },
  quickdraw: { name: '搶先射', shape: 'line', shot: 1, dmg: 15, range: 340, width: 12, dur: 0.55, hitAt: 0.12, cancel: 0.44, hitStop: 0.03, tr: ['lead'], feel: '放在第一張出手很快' },
  shot: { name: '速射', shape: 'line', shot: 1, dmg: 10, range: 330, width: 12, dur: 0.41, hitAt: 0.06, cancel: 0.35, hitStop: 0.02, tr: [], feel: '基本' },
  aimshot: { name: '強弓', shape: 'line', shot: 1, dmg: 20, range: 400, width: 14, dur: 0.57, hitAt: 0.14, cancel: 0.46, cd: 0.35, kb: 40, hitStop: 0.05, tr: ['heavyshot'], feel: '放在最後一張變重箭' },
  scatter: { name: '散箭', shape: 'line', shot: 1, dmg: 10, range: 280, width: 12, dirs: [-0.22, 0, 0.22], dur: 0.52, hitAt: 0.08, cancel: 0.4, hitStop: 0.02, tr: [], feel: '三道，打一群' },
  backshot: { name: '後跳射', shape: 'line', shot: 1, dmg: 12, range: 330, width: 12, dur: 0.52, hitAt: 0.07, cancel: 0.41, hitStop: 0.02, tr: ['knock'], feel: '把貼近的怪射退' },
  twinshot: { name: '連射', shape: 'line', shot: 1, dmg: 9, range: 330, width: 12, dur: 0.55, hitAt: 0.07, cancel: 0.46, hitStop: 0.02, tr: ['twice'], feel: '一張牌兩發' },
  pinshot: { name: '定身箭', shape: 'line', shot: 1, dmg: 10, range: 360, width: 12, dur: 0.52, hitAt: 0.09, cancel: 0.41, hitStop: 0.03, tr: ['stun'], feel: '打斷怪正要出的招' },
  nockcard: { name: '搭箭', shape: 'line', shot: 1, dmg: 0, range: 330, width: 12, dur: 0.18, hitAt: 0.06, cancel: 0.14, tr: ['nock'], feel: '不射，搭一支箭，出手很快' },
  volley: { name: '齊射', shape: 'line', shot: 1, dmg: 13, range: 360, width: 12, dur: 0.57, hitAt: 0.12, cancel: 0.48, cd: 0.23, kb: 30, hitStop: 0.04, tr: ['volley'], feel: '把搭著的箭一起射出去' },
  loadshot: { name: '蓄勢箭', shape: 'line', shot: 1, dmg: 12, range: 330, width: 12, dur: 0.52, hitAt: 0.07, cancel: 0.41, hitStop: 0.02, tr: ['load'], feel: '存起來，下一次翻滾滾更遠、箭更粗' },
  chaseshot: { name: '追身射', shape: 'line', shot: 1, dmg: 14, range: 340, width: 12, dur: 0.52, hitAt: 0.07, cancel: 0.41, hitStop: 0.03, tr: ['chase'], feel: '衝刺完自動射一箭' },
  relayshot: { name: '接力箭', shape: 'line', shot: 1, dmg: 10, range: 340, width: 12, dur: 0.52, hitAt: 0.08, cancel: 0.41, hitStop: 0.02, tr: ['rally'], feel: '給旁邊的隊友連擊' },
  // 祕術師
  toxmine: { name: '毒雷', mode: 'mine', shape: 'lob', dmg: 15, range: 300, r: 70, poison: 8, fly: 0.3, dur: 0.38, hitAt: 0.03, cancel: 0.63, cd: 0.5, tr: [], feel: '埋在怪要走過去的地方' },
  pullvial: { name: '引力瓶', shape: 'lob', dmg: 8, range: 300, r: 80, poison: 4, fly: 0.34, dur: 0.4, hitAt: 0.03, cancel: 0.63, cd: 0, tr: ['pull'], feel: '把一群怪吸到一起' },
  // 冰（不用瓶子）：遠遠把怪凍住，讓自己和隊友安全
  frost: { name: '寒霜箭', shape: 'line', shot: 1, dmg: 9, range: 340, width: 12, chill: 2, dur: 0.44, hitAt: 0.06, cancel: 0.37, hitStop: 0.02, tr: [], feel: '射中的怪變慢' },
  icebloom: { name: '冰雨', shape: 'circle', dmg: 13, reach: 200, range: 80, chill: 3, dur: 0.57, hitAt: 0.23, cancel: 0.48, cd: 0.12, hitStop: 0.05, tr: [], feel: '慢，前面一片冰箭落下' },
  icicle: { name: '冰錐箭', shape: 'line', shot: 1, dmg: 9, range: 380, width: 14, chill: 1, dur: 0.37, hitAt: 0.06, cancel: 0.31, hitStop: 0.03, tr: [], feel: '快，一直線冰過去' },
  icebreak: { name: '碎冰箭', shape: 'line', shot: 1, dmg: 12, range: 340, width: 12, dur: 0.46, hitAt: 0.06, cancel: 0.39, hitStop: 0.04, tr: ['shatter'], feel: '把冰打碎，碎冰噴到旁邊' },
  frostring: { name: '踏霜', shape: 'ring', dmg: 14, range: 100, chill: 2, dur: 0.41, hitAt: 0.14, cancel: 0.35, hitStop: 0.02, tr: [], feel: '被貼身時身邊全部變慢' },
  vial: { name: '毒瓶', shape: 'lob', dmg: 8, range: 330, r: 52, poison: 5, fly: 0.32, dur: 0.38, hitAt: 0.03, cancel: 0.63, tr: [], feel: '遠遠疊毒' },
  bigvial: { name: '大毒瓶', shape: 'lob', dmg: 10, range: 300, r: 80, poison: 9, fly: 0.42, dur: 0.56, hitAt: 0.06, cancel: 0.94, cd: 0.25, tr: [], feel: '慢，一次毒一群' },
  knife: { name: '毒刃', shape: 'fan', dmg: 10, range: 72, arc: 1.8, poison: 3, dur: 0.33, hitAt: 0.09, cancel: 0.25, hitStop: 0.03, tr: ['knock'], feel: '被貼身時砍一刀推開' },
  primer: { name: '蓄爆瓶', shape: 'lob', dmg: 6, range: 320, r: 62, poison: 4, fly: 0.32, dur: 0.4, hitAt: 0.03, cancel: 0.63, tr: ['prime'], feel: '下一次引爆更痛' },
  plague: { name: '擴散瓶', shape: 'lob', dmg: 5, range: 320, r: 60, fly: 0.32, dur: 0.4, hitAt: 0.03, cancel: 0.63, tr: ['spread'], feel: '把一隻的毒分給旁邊，再一次引爆' },
  signal: { name: '信號瓶', team: 1, shape: 'lob', dmg: 5, range: 340, r: 72, poison: 4, fly: 0.34, dur: 0.4, hitAt: 0.03, cancel: 0.63, tr: [], feel: '丟到隊友身邊的怪，隊友的右鍵快點好' },
  chaseknife: { name: '追身刃', shape: 'fan', dmg: 10, range: 76, arc: 2.0, poison: 3, dur: 0.33, hitAt: 0.09, cancel: 0.25, hitStop: 0.03, tr: ['chase'], feel: '衝進去自動劃一刀上毒' },
  fog: { name: '毒霧', shape: 'ring', dmg: 6, range: 110, poison: 5, dur: 0.45, hitAt: 0.15, cancel: 0.38, hitStop: 0.02, tr: [], feel: '身邊全部上毒' },
  // 驅魔神官
  judge: { name: '審判', mode: 'hold', shape: 'ring', dmg: 46, range: 120, dur: 0.88, hitAt: 0.29, cancel: 0.76, cd: 0.63, kb: 120, weak: 3, hitStop: 0.08, tr: [], feel: '蓄滿放出聖光，上虛弱' },
  ward: { name: '驅散', shape: 'fan', dmg: 21, range: 96, arc: 2.6, dur: 0.59, hitAt: 0.15, cancel: 0.42, kb: 40, hitStop: 0.03, tr: ['deflect', 'orb'], feel: '把子彈驅散、掉光球' },
  wrench: { name: '杖擊', shape: 'fan', dmg: 23, range: 80, arc: 2.0, dur: 0.59, hitAt: 0.17, cancel: 0.42, kb: 40, hitStop: 0.045, tr: ['orb'], feel: '基本，打中掉光球' },
  clamp: { name: '聖印', team: 1, shape: 'fan', dmg: 27, range: 80, arc: 1.8, dur: 0.63, hitAt: 0.19, cancel: 0.5, kb: 30, hitStop: 0.04, tr: [], feel: '隊友的右鍵快點好' },
  bigwrench: { name: '重杖', shape: 'fan', dmg: 63, range: 92, arc: 2.4, dur: 0.92, hitAt: 0.32, cancel: 0.71, cd: 0.32, hitStop: 0.09, heavy: 1, tr: ['knock'], feel: '慢、痛、推開' },
  bind: { name: '束縛', shape: 'fan', dmg: 23, range: 84, arc: 2.0, weak: 3, dur: 0.63, hitAt: 0.19, cancel: 0.5, hitStop: 0.04, tr: ['stun'], feel: '上虛弱、打暈' },
  callwr: { name: '呼喚', shape: 'fan', dmg: 25, range: 84, arc: 2.1, dur: 0.59, hitAt: 0.17, cancel: 0.46, kb: 35, hitStop: 0.04, tr: ['rally'], feel: '給旁邊的隊友連擊' },
  loadstaff: { name: '蓄念杖', shape: 'fan', dmg: 25, range: 80, arc: 2.0, dur: 0.59, hitAt: 0.17, cancel: 0.42, kb: 35, hitStop: 0.04, tr: ['load'], feel: '存起來，下一次祈禱吸更遠' },
  smite: { name: '聖錘', shape: 'circle', dmg: 40, reach: 96, range: 62, dur: 0.76, hitAt: 0.25, cancel: 0.59, kb: 60, hitStop: 0.07, heavy: 1, tr: [], feel: '隔一段距離砸下去' },
  sanct: { name: '聖域', shape: 'circle', dmg: 34, reach: 90, range: 80, dur: 0.84, hitAt: 0.29, cancel: 0.67, cd: 0, hitStop: 0.05, tr: ['sanctum'], feel: '砸下去留一片光，站在裡面比較不痛' },
  scan: { name: '聖光波', shape: 'ring', dmg: 29, range: 120, weak: 2, dur: 0.76, hitAt: 0.25, cancel: 0.63, hitStop: 0.02, tr: [], feel: '身邊全部上虛弱' },
  // 守墓騎士
  shieldup: { name: '架盾反擊', mode: 'stance', shape: 'fan', dmg: 18, range: 84, arc: 2.2, dur: 0.3, hitAt: 0.06, cancel: 0.24, kb: 160, hitStop: 0.07, tr: [], feel: '擺好架勢等怪打過來' },
  maul: { name: '重錘', mode: 'hold', shape: 'ring', dmg: 20, range: 110, dur: 0.4, hitAt: 0.12, cancel: 0.36, cd: 0.4, kb: 200, hitStop: 0.08, heavy: 1, tr: ['stiff'], feel: '蓄滿砸一圈，砸完站著' },
  wrath: { name: '怒擊', shape: 'fan', dmg: 16, range: 80, arc: 2.0, dur: 0.34, hitAt: 0.11, cancel: 0.55, kb: 120, hitStop: 0.08, heavy: 1, tr: ['expose'], feel: '很痛，但出手後被打多扣' },
  // 墓碑是這張牌本身的（不是特性，融合給不了別張）
  rift: { name: '裂碑', shape: 'line', fx: ['stone'], dmg: 18, range: 260, width: 20, dur: 0.46, hitAt: 0.14, cancel: 0.5, cd: 0.2, hitStop: 0.05, tr: [], feel: '地上裂一條線，盡頭冒出墓碑' },
  bash: { name: '盾擊', shape: 'fan', dmg: 16, range: 72, arc: 1.9, dur: 0.34, hitAt: 0.1, cancel: 0.5, stun: 0.45, kb: 260, breakShield: 1, hitStop: 0.06, tr: [], feel: '破盾、打暈' },
  shove: { name: '盾推', shape: 'fan', dmg: 14, range: 92, arc: 2.4, dur: 0.4, hitAt: 0.14, cancel: 0.55, breakShield: 1, hitStop: 0.06, heavy: 1, tr: ['knock'], feel: '把一排推開' },
  charge: { name: '盾衝', mode: 'lunge', shape: 'fan', dmg: 14, range: 76, arc: 1.9, dur: 0.36, hitAt: 0.16, cancel: 0.5, stun: 0.3, kb: 120, breakShield: 1, hitStop: 0.06, tr: [], feel: '衝上去頂人・無敵' },
  wall: { name: '鐵壁', shape: 'fan', dmg: 11, range: 76, arc: 2.0, dur: 0.32, hitAt: 0.1, cancel: 0.45, kb: 80, hitStop: 0.05, tr: ['plate'], feel: '邊打邊變硬' },
  crush: { name: '盾砸', shape: 'fan', dmg: 12, range: 80, arc: 1.8, dur: 0.44, hitAt: 0.16, cancel: 0.55, cd: 0, kb: 200, breakShield: 1, hitStop: 0.09, heavy: 1, tr: ['slam'], feel: '把護甲砸出去' },
  call: { name: '號令', shape: 'fan', dmg: 11, range: 90, arc: 2.4, dur: 0.32, hitAt: 0.1, cancel: 0.45, kb: 80, hitStop: 0.05, tr: ['rally'], feel: '給旁邊的隊友連擊' },
  loadbash: { name: '蓄力盾', shape: 'fan', dmg: 12, range: 76, arc: 1.9, dur: 0.34, hitAt: 0.1, cancel: 0.45, kb: 80, hitStop: 0.05, tr: ['load'], feel: '存起來，下一次衝撞衝更遠、震更大' },
  chasebash: { name: '追身盾', shape: 'fan', dmg: 14, range: 80, arc: 2.0, dur: 0.36, hitAt: 0.1, cancel: 0.45, kb: 120, hitStop: 0.06, tr: ['chase'], feel: '衝刺完自動撞一下' },
  spinshield: { name: '盾旋', shape: 'ring', dmg: 12, range: 96, dur: 0.4, hitAt: 0.14, cancel: 0.55, kb: 120, hitStop: 0.05, tr: ['parry'], feel: '被圍住時擋一下再掃開' },
  // 掘墓人
  dig: { name: '鏟擊', shape: 'fan', dmg: 22, range: 84, arc: 1.9, dur: 0.42, hitAt: 0.13, cancel: 0.31, kb: 30, hitStop: 0.045, tr: [], feel: '基本' },
  spade: { name: '重鏟', shape: 'circle', dmg: 40, vuln: 3, reach: 70, range: 52, dur: 0.62, hitAt: 0.22, cancel: 0.48, cd: 0.42, hitStop: 0.09, heavy: 1, tr: ['knock'], feel: '往前砸一下，把怪推開' },
  dirt: { name: '甩土', shape: 'line', dmg: 20, range: 200, width: 24, dur: 0.48, hitAt: 0.14, cancel: 0.36, hitStop: 0.03, tr: ['stun'], feel: '甩一道土，打斷怪正要出的招' },
  stomp: { name: '頓鏟', shape: 'ring', dmg: 22, range: 110, dur: 0.56, hitAt: 0.2, cancel: 0.45, kb: 60, hitStop: 0.05, tr: ['knock'], feel: '鏟子往地上一頓，推開身邊的怪' },
  trench: { name: '掘溝', shape: 'line', dmg: 25, range: 170, width: 26, dur: 0.53, hitAt: 0.17, cancel: 0.42, hitStop: 0.04, tr: ['pull'], feel: '把一排怪拉過來，好鏟' },
  dspade: { name: '連鏟', shape: 'fan', dmg: 16, range: 84, arc: 1.9, dur: 0.45, hitAt: 0.11, cancel: 0.36, hitStop: 0.03, tr: ['twice'], feel: '一張牌鏟兩下' },
  lspade: { name: '蓄勢鏟', shape: 'fan', dmg: 19, range: 84, arc: 1.9, dur: 0.42, hitAt: 0.13, cancel: 0.31, kb: 30, hitStop: 0.04, tr: ['load'], feel: '存起來，下一次鏟起卡更久、鏟更遠' },
  cspade: { name: '追身鏟', shape: 'fan', dmg: 25, range: 88, arc: 2.0, dur: 0.45, hitAt: 0.13, cancel: 0.34, kb: 40, hitStop: 0.05, tr: ['chase'], feel: '衝刺完自動鏟一下' },
  swing: { name: '掄擊', shape: 'fan', fx: ['swing'], dmg: 25, range: 84, arc: 1.9, dur: 0.56, hitAt: 0.2, cancel: 0.45, kb: 60, hitStop: 0.06, tr: [], feel: '鏟上有怪：拿牠掄一圈，怪越大掃越遠' },
  smash: { name: '砸地', shape: 'circle', fx: ['smash'], dmg: 38, vuln: 2, reach: 80, range: 64, dur: 0.64, hitAt: 0.25, cancel: 0.53, cd: 0.42, hitStop: 0.09, heavy: 1, tr: ['stun'], feel: '鏟子上有怪：把牠往前砸下去' },
  pitdig: { name: '掘坑', shape: 'fan', fx: ['pit'], pit: 1, dmg: 22, range: 84, arc: 1.9, dur: 0.5, hitAt: 0.17, cancel: 0.36, hitStop: 0.03, tr: [], feel: '前面挖一個坑：把怪推進去就埋住' },
  pitline: { name: '陷坑', shape: 'line', fx: ['pit'], pit: 3, dmg: 16, range: 220, width: 22, dur: 0.62, hitAt: 0.2, cancel: 0.5, cd: 0, hitStop: 0.03, tr: [], feel: '沿路挖三個坑' },
  // 共用牌（share）：每個角色都拿得到；copy -1 抄前面那張、1 抄後面那張；back 打向背後
  echo: { name: '回音', share: 1, shape: 'copy', copy: -1, dur: 0.42, tr: [], feel: '放在最強的那張後面' },
  mirror: { name: '鏡像', share: 1, shape: 'copy', copy: 1, dur: 0.42, tr: [], feel: '放在最強的那張前面' },
  backecho: { name: '倒影', share: 1, shape: 'copy', copy: -1, back: 1, dur: 0.42, tr: [], feel: '前面那張往背後再出一次' },
};

// ---------- 骨牌接法：每張牌左右兩端的顏色（左右兩個字，- 空白）----------
//   哪一端有顏色照這張表；起始牌組照表上的顏色，獎勵、商店拿到的每一端重新隨機抽（rollEnds）
//   有出招方式的牌（蓄力、突進、架勢、三段）只能當一串的開頭：左端空白。沒寫的兩端空白（基本牌、追身、埋設、搭箭、齊射）
const ENDS = {
  toss: '-R', stepcut: '-Y', parry: '-Y', pounce: '-Y', swat: '-Y', upper: 'R-', flurry: 'Y-', arcslash: 'Y-', relay: 'Y-', loadcut: 'Y-',
  zap: 'YY', thrust: 'BR', double: 'BR', storm: 'RB', whirl: 'RB',
  bigcharge: '-B', tricut: '-B', quake: '-R', heavy: 'B-', gload: 'B-', allin: 'BB',
  bigvial: '-R', signal: '-R', pullvial: '-R', knife: 'R-', fog: 'R-', primer: 'R-', plague: 'R-',
  aimshot: '-R', scatter: '-R', backshot: '-R', bowcharge: '-R', quickdraw: '-R', frost: '-R',
  icebloom: 'R-', twinshot: 'B-', relayshot: 'B-', icicle: 'B-', icebreak: 'B-', loadshot: 'B-', frostring: 'RB', pinshot: 'BR',
  shieldup: '-B', maul: '-B', rift: '-R', shove: 'B-', wall: 'B-', crush: 'B-', wrath: 'B-', loadbash: 'B-', charge: '-R', spinshield: 'RB',
  judge: '-B', smite: '-R', clamp: 'B-', bigwrench: 'B-', loadstaff: 'B-', bind: 'R-', sanct: 'R-', scan: 'RB',
  spade: '-R', dirt: '-R', trench: '-R', pitline: '-R', smash: 'R-', pitdig: 'R-', lspade: 'R-', dspade: 'B-', stomp: 'RB',
  echo: 'RR', mirror: 'BB', backecho: 'YY',
};
// 三種接法＝三種節奏（一招裡兩下之間怎麼接：sim.js 的 combo）
//   col 牌邊的顏色（壓低、跟牌框同一套）、fx 戰鬥中跳字的顏色（亮，地板上看得到）、fuse 融合時副牌怎麼接
const LINKS = {
  R: { name: '推進', col: '#b4472f', fx: '#ff7a52', text: '下一張馬上出，自動朝剛打中的怪', fuse: '馬上接著出、朝打中的怪' },
  B: { name: '換位', col: '#3c6fa8', fx: '#6aa8ff', text: '中間可以衝刺、按右鍵，不會斷', fuse: '中間可以衝刺、按右鍵' },
  Y: { name: '同時', col: '#c39331', fx: '#ffcf4d', text: '接起來的一組同一下出', fuse: '同一下出' },
};
// 兩端的小形狀（還沒有牌有）：同色接上、形狀也對上＝額外獎勵，效果寫在 sim.js 的 LINK_BONUS。id → 左右兩個字（- 沒有）
const END_MARKS = {};
// 一張牌現在的兩端 [左, 右]：翻面（c.fl）、倒轉那一輪（rev）都會左右對調；拿牌時出了變化的牌用自己的（c.e，見 END_VARIANTS）
function cardEnds(c, rev, T = ENDS) {
  const e = T === ENDS && c.e ? c.e : T[c.id] || '--';
  return !!c.fl !== !!rev ? [e[1], e[0]] : [e[0], e[1]];
}
// 前一張的右端和後一張的左端對得上就接，回傳接上的字（顏色：ENDS；形狀：END_MARKS）
//   一端可以是：- 空白、一個顏色、W 白端（接什麼都可以）
function linkCol(a, b, rev, T = ENDS) {
  return endMatch(cardEnds(a, rev, T)[1], cardEnds(b, rev, T)[0]);
}
function endMatch(r, l) {
  if (r === '-' || l === '-') return null;
  if (r === 'W' && l === 'W') return END_WW;
  if (r === 'W') return l;
  if (l === 'W') return r;
  return r === l ? r : null;
}
const END_WW = 'R';   // 兩個白端碰在一起：照紅接
// 拿牌時少見的變化（抽完顏色後再有 CFG.DECK.variant 的機會出一種；起始牌組沒有）：只改有顏色的那幾端，空白的不動
//   （有出招方式的牌左端一定空白，見 ENDS 上面）。ok：這張牌能不能出這種；roll：回傳新的兩端 [左, 右]
const END_COLS = Object.keys(LINKS);
const END_VARIANTS = {
  white: { name: '白端', text: '一端白色，接什麼都可以', ok: e => e.some(k => k !== '-'),
    roll: e => { e[pickEnd(e)] = 'W'; return e; } },
};
const pickEnd = e => pick([0, 1].filter(i => e[i] !== '-'));
// 拿牌時抽兩端：有顏色的每一端隨機抽一色（空白的照舊），寫進牌（c.e）；再抽變化，抽到記是哪種（c.v，牌上標名字）
function rollEnds(c) {
  const e = [...(ENDS[c.id] || '--')].map(k => (k === '-' ? k : pick(END_COLS)));
  if (e.every(k => k === '-')) return c;
  c.e = e;
  const L = Object.keys(END_VARIANTS).filter(v => END_VARIANTS[v].ok(e, c.id));
  if (L.length && Math.random() < CFG.DECK.variant) { const v = pick(L); Object.assign(c, { e: END_VARIANTS[v].roll(e.slice()), v }); }
  return c;
}
// 一端的說明（牌組面板的滑鼠提示）
const linkName = col => LINKS[col].name;
const endName = e => e === '-' ? '空白' : e === 'W' ? '白' : linkName(e);
const endTip = k => k === 'W' ? '白：接什麼都可以' : `${LINKS[k].name}：${LINKS[k].text}`;

// ---------- 牌自己的效果（不是特性：融合給不了別張；行為在 sim.js 的 CARD_FX，同一個名字）：說明 ----------
const CARD_OWN = {
  swing: { text: () => '鏟上有怪：拿牠掄一圈，牠也受傷' },
  smash: { text: () => '鏟上有怪：砸在圈中間' },
  pit: { text: d => `${d.pit > 1 ? `沿路挖 ${d.pit} 個坑` : '挖一個坑'}，留 ${K.pitLife} 秒、最多 ${K.pitMax} 個；怪推進坑埋住 ${K.buryT} 秒，王只會變慢` },
  stone: { text: () => `盡頭立墓碑 ${K.stoneLife} 秒、最多 ${K.stoneMax} 塊：擋怪擋子彈，衝撞撞碑震一圈` },
};

// ---------- 特別配方：特定兩張融出有名字的招（拿掉 drop 這個特性、換成 add） ----------
const RECIPES = {
  boomerang: { name: '迴旋鏢', cards: ['whirl', 'toss'], drop: 'fly', add: 'boomerang' },
  fan3: { name: '千刃', cards: ['double', 'toss'], drop: 'fly', add: 'fan3' },
};

// ---------- 一張牌的招式資料（照形狀＋特性算，快取） ----------
//   牌 c = { u 編號, id 種類, tr 特性, rc 特別配方, fu 融進來的副牌 [{ id, tr }]（招式代號 c編號+第幾段） }
const defCache = new Map();
const hasFx = (d, f) => !!d && !!d.fx && d.fx.includes(f);
function cardDef(c) {
  const ck = c.id + '|' + c.tr.join(',') + '|' + (c.pw || 0);
  if (defCache.has(ck)) return defCache.get(ck);
  const d = JSON.parse(JSON.stringify(CARDS[c.id]));
  delete d.feel; delete d.name;
  Object.assign(d, SHAPES[d.shape].fix);
  if (c.pw) d.dmg = Math.round(d.dmg * (1 + CFG.RUN.upg.per * c.pw));   // 強化（每段自己的次數）：先加，蓄力、重箭這些倍率再乘上去
  d.tr = c.tr.slice(); d.parts = [];
  d.fx = [...new Set([d.mode, ...(d.fx || []), ...c.tr].filter(Boolean))];   // 效果名單：sim.js 的 CARD_FX 照名字跑（牌的底層）
  if (d.mode) MODES[d.mode].mod(d);   // 出招方式先算（三段的後兩下照特性改完之前的傷害，下面的特性再各自改）
  for (const t of c.tr) if (TRAITS[t] && TRAITS[t].mod) TRAITS[t].mod(d);
  // 打中後的那幾段一打中就排進 p.later（stepPlayer），接下一張、衝刺都不會吃掉
  for (const t of c.tr) if (TRAITS[t] && TRAITS[t].part) TRAITS[t].part(d);
  defCache.set(ck, d);
  return d;
}
// 收尾（遺物）：範圍變大
const bigDef = d => Object.assign({}, d, { range: Math.round(d.range * K.big), r: d.r ? Math.round(d.r * K.big) : d.r, big: 1 });
// 重箭（特性）：一招的最後一下傷害加倍、擊退
// 蓄力（出招方式）：蓄了幾格（0～4）傷害、範圍跟著變大；3 格以上算重擊
const holdDef = (d, n) => n ? Object.assign({}, d, { dmg: Math.round(d.dmg * (1 + K.holdMul * n / 4)), range: Math.round(d.range * (1 + K.holdRange * n / 4)), r: d.r ? Math.round(d.r * (1 + K.holdRange * n / 4)) : d.r, heavy: n >= 3 ? 1 : d.heavy, held: n }) : d;
// 先手（特性）：一招的第一下出手快一倍
const leadDef = d => Object.assign({}, d, { dur: d.dur * K.lead, hitAt: d.hitAt * K.lead, cancel: d.cancel * K.lead, fast: 1 });
// 架勢反擊：被打到之後的那一刀
const counterDef = d => Object.assign({}, d, { dmg: Math.round(d.dmg * K.counterMul), heavy: 1, countered: 1 });
// 翻滾完的箭：變粗、推開（分裂箭：每道再分三道）
const rolledDef = (d, rb) => Object.assign({}, d, { width: Math.round(d.width * rb.big), kb: Math.max(d.kb || 0, rb.kb), stun: Math.max(d.stun || 0, rb.kbStun), heavy: 1 },
  rb.split ? { dirs: (d.dirs || [0]).flatMap(o => [o - rb.split, o, o + rb.split]) } : null);
// 齊射：搭著 n 支 → 每道箭再多 n 道，散開
// 掄擊：拿鏟子上的怪掄一圈，n＝那隻的大小級數
const swingDef = (d, n) => Object.assign({}, d, { shape: 'ring', arc: Math.PI * 2, range: d.range + 2 * n * K.swingStep, swung: n });
const volleyDef = (d, n) => Object.assign({}, d, { dirs: (d.dirs || [0]).flatMap(o => Array.from({ length: n + 1 }, (_, i) => o + (i - n / 2) * K.volleySpread)), nocked: n });
const heavyDef = d => Object.assign({}, d, { dmg: Math.round(d.dmg * K.heavyMul), kb: Math.max(d.kb || 0, K.kb), stun: Math.max(d.stun || 0, K.kbStun), heavy: 1 });

// 強化：融好的牌每一段各記自己的次數（c.pw、fu[].pw）；還有一段沒滿就能再強化，強化一次＝每段 +1（滿的不加）
const segsOf = c => [c, ...(c.fu || [])];
const canUpg = c => !!c && segsOf(c).some(f => (f.pw || 0) < CFG.RUN.upg.max && CARDS[f.id].dmg > 0 && !CARDS[f.id].copy);
function upgCard(c) {
  if (!canUpg(c)) return false;
  for (const f of segsOf(c)) if ((f.pw || 0) < CFG.RUN.upg.max && CARDS[f.id].dmg > 0) f.pw = (f.pw || 0) + 1;
  return true;
}
// 這個人牌組裡的某一張
const deckOf = slot => (Array.isArray(slot) ? slot : (Run.decks && Run.decks[slot]) || []);   // slot 也可以直接給一副牌（還沒開局：選角畫面的起始牌組）
const findCard = (slot, u) => deckOf(slot).find(c => c.u === u) || null;
const baseCard = id => ({ u: 0, id, tr: CARDS[id].tr.slice() });

// 招式代號 → 招式資料（自己電腦和房主用同一個算法）
const KEY_RE = /^c(\d+)(?:\+(\d))?(?:\.p(\d+))?(?:~([0-4]))?([!*^%&<]*)(?:#(\d))?(\.q)?$/;   // +n 融進來的第幾段；~ 蓄力幾格；! 收尾、* 重箭、^ 先手、% 架勢反擊、& 翻滾完的箭、< 打向背後（倒影）；#n 齊射時搭著幾支、掄擊時鏟子上那隻多大；.q 裂地（強化）炸的那一下
function moveDef(p, key) {
  if (!p || typeof key !== 'string') return null;
  const rk = /^rmb(?:#(\d))?$/.exec(key);
  if (rk) { const n = +(rk[1] || 0); return n <= K.loadMax ? rmbDef(p, n) : null; }
  const m = KEY_RE.exec(key);
  if (!m) return null;
  const c = findCard(p.slot, +m[1]);
  if (!c) return null;
  const f = m[2] != null ? (c.fu || [])[+m[2]] : c;
  if (!f) return null;
  const B = boostOn(p.slot) && m[2] == null ? boostsOf(p.slot, c.u) : null, d = B ? boostDef(cardDef(f), B) : cardDef(f);
  const Q = x => (m[7] == null ? x : x && x.bst && x.bst.quake ? quakeDef(x) : null);
  if (m[3] != null) return Q(d.parts[+m[3]] || null);
  let out = d;
  if (m[4] != null) out = holdDef(out, +m[4]);   // 蓄力、架勢反擊：黃的一組整組共用，組裡每張都可以帶
  if (m[5].includes('^')) { if (!hasFx(d, 'lead')) return null; out = leadDef(out); }
  if (m[5].includes('%')) out = counterDef(out);
  if (m[5].includes('*')) out = heavyDef(out);
  if (m[5].includes('!')) out = bigDef(out);
  if (m[5].includes('<')) { if (!deckOf(p.slot).some(x => CARDS[x.id].back)) return null; out = Object.assign({}, out, { back: 1 }); }
  const amp = (m[5].match(/&/g) || []).length;   // 翻滾完的箭：& 的個數－1＝那次翻滾用掉幾層蓄右鍵
  if (amp) { const rb = rmbDef(p, Math.min(K.loadMax, amp - 1)); if (!rb.keep || !d.shot) return null; out = rolledDef(out, rb); }
  if (m[6] != null) {
    const n = +m[6];
    if (hasFx(d, 'volley') && n >= 1 && n <= K.nockMax) out = volleyDef(out, n);
    else if (hasFx(d, 'swing') && n >= 1) out = swingDef(out, n);
    else return null;
  }
  return Q(out);
}

// ---------- 說明（從數字產生） ----------
const SHARED_CARDS = Object.keys(CARDS).filter(id => CARDS[id].share);
// 只有多人才有用的牌（team：給隊友的；帶 team 特性＝接力）：單人（一局只有一個人）不出現在拿牌、商店、獎勵
const soloRun = () => Run.order.length === 1;
const teamCard = id => !!(CARDS[id].team || CARDS[id].tr.some(t => TRAITS[t] && TRAITS[t].team));
const cardName = c => (c.rc ? RECIPES[c.rc].name : CARDS[c.id].name) + (c.fu || []).map(f => '＋' + CARDS[f.id].name).join('');
const traitNames = c => c.tr.map(t => TRAITS[t].name);
// 照順序讀就是這一刀：打哪裡、多痛 → 上什麼狀態 → 這張自己的效果 → 怎麼出 → 特性 → 出完要多等
function cardText(c) {
  const d = cardDef(c), S = CFG.STATUS, out = d.copy ? [SHAPES.copy.text(d)] : hasFx(d, 'nock') ? [] : [`${SHAPES[d.shape].text(d)}・傷害 ${d.dmg}`];
  if (d.vuln && !c.tr.includes('vuln')) out.push(`易傷 ${d.vuln} 秒`);   // 特性給的易傷，特性那條會寫
  if (d.poison) out.push(`中毒 +${d.poison}`);
  if (d.shock) out.push(`帶電 ${d.shock} 秒，受傷分 ${Math.round(S.shock.share * 100)}% 給身邊帶電的`);
  if (d.chill) out.push(`冰冷 +${d.chill}，每層慢 ${Math.round(S.chill.slow * 100)}%，${S.chill.max} 層凍住 ${S.chill.freeze} 秒`);
  if (d.weak) out.push(`虛弱 ${d.weak} 秒`);
  if (d.breakShield) out.push(`破盾暈 ${d.stun || 1} 秒`);
  for (const f of CARDS[c.id].fx || []) out.push(CARD_OWN[f].text(d));
  if (d.mode) out.push(`${MODES[d.mode].name}：${MODES[d.mode].text(d)}`);
  for (const t of c.tr) out.push(`${TRAITS[t].name}：${TRAITS[t].text(d)}`);
  if (d.cd) out.push(`出完等 ${d.cd} 秒`);
  for (const f of c.fu || []) out.push(`${LINKS[f.col].name}（${LINKS[f.col].fuse}）接${CARDS[f.id].name}：${cardText({ id: f.id, tr: f.tr })}`);
  return out.join('；');
}

// ---------- 融合 ----------
//   兩張牌永久接成一張，接法紅／藍／黃自己選（不看兩頭顏色），裡面照一招的節奏出（sim.js 的 combo）；兩頭空白的基本牌也能融
//   融好的牌左頭照主牌、右頭照副牌；副牌本身融過的照順序一起搬過來；沒有段數上限，融好的可以再融
//   有出招方式（蓄力、架勢、突進、埋設）的副牌不能用紅接、黃的一組只能有一種出招方式（跟排在一起接上同一條規則，chainUp）
//   特別配方：兩張剛好是配方的那兩種，照配方換特性（不接段、不選接法）
//   回傳 { id, tr, rc, fu: [{ id, tr, col 跟上一段的接法 }], e 新的兩端（null：不變） }
function fuseRecipe(main, subs) {
  if (subs.length !== 1 || main.rc || main.id === subs[0].id) return null;
  for (const [id, rcp] of Object.entries(RECIPES)) if (rcp.cards.includes(main.id) && rcp.cards.includes(subs[0].id) && TRAITS[rcp.add].on.includes(CARDS[main.id].shape)) return id;
  return null;
}
function fuseResult(main, subs, col) {
  const rc = fuseRecipe(main, subs);
  if (rc) { const rcp = RECIPES[rc]; return { id: main.id, tr: [rcp.add, ...main.tr.filter(t => t !== rcp.drop)], rc, fu: main.fu || [], e: null }; }
  const fu = (main.fu || []).map(f => Object.assign({}, f));
  let right = cardEnds(main)[1], gl = gemsOf(main)[0], gr = gemsOf(main)[1];
  // 寶石：前一張右頭、這張左頭的兩顆鎖進接縫那一段（兩顆就合成，js/gems.js）；左頭照主牌、右頭照最後一張副牌
  for (const s of subs) { const seam = [gr, gemsOf(s)[0]].filter(Boolean); fu.push(Object.assign({ id: s.id, tr: s.tr.slice(), col }, seam.length ? { g: seam } : null, s.pw ? { pw: s.pw } : null), ...(s.fu || []).map(f => Object.assign({}, f))); right = cardEnds(s)[1]; gr = gemsOf(s)[1]; }   // 強化次數每段跟著自己
  return { id: main.id, tr: main.tr.slice(), rc: main.rc || null, fu, e: [cardEnds(main)[0], right], g: gl || gr ? [gl, gr] : null };
}
// 融好的牌一路接下去，出招方式有沒有撞到（紅後面接蓄力這類、黃的一組兩種出招方式）
function fuseModesOk(r) {
  let mode = sharedMode(r);
  for (const f of r.fu) {
    const col = f.col, bm = sharedMode(f);
    if (bm && (col === 'R' || (col === 'Y' && mode))) return false;
    mode = col === 'Y' ? mode || bm : bm;
  }
  return true;
}
// 能不能融：照抄的牌不行、搭箭不能當主牌；配方不用選接法；其他要選一種接法（R／B／Y），出招方式不能撞
function canFuse(main, subs, col) {
  if (!main || !subs.length || subs.some(s => !s || s.u === main.u) || new Set(subs.map(s => s.u)).size !== subs.length) return false;
  if ([main, ...subs].some(x => CARDS[x.id].copy) || hasFx(cardDef(main), 'nock')) return false;
  if (fuseRecipe(main, subs)) return true;
  return !!LINKS[col] && fuseModesOk(fuseResult(main, subs, col));
}
// 先幫忙選的接法：主牌右頭和副牌左頭對上的顏色（選得了才算）
function fuseSuggest(main, sub) {
  const col = endMatch(cardEnds(main)[1], cardEnds(sub)[0]);
  return col && LINKS[col] && canFuse(main, [sub], col) ? col : null;
}

// ---------- 牌堆（自己電腦） ----------
//   p.pile = [{ u, last, first, i, n }]：照牌組排的順序一張一張翻，翻完一輪接回第一張（每輪最後一張標 last，收尾用）；停手 CFG.DECK.reset 秒回到第一張（stepPlayer）
//   牌組改了（排順序、翻面、拿牌、融合、刪牌）：從第一張重新開始（自己排的順序才對得上）
function fillPile(p, n) {
  const deck = deckOf(p.slot), sig = deck.map(c => c.u + (c.fl ? '~' : '')).join();
  if (p.pileSig !== sig) { resetPile(p); p.pileSig = sig; }
  if (!deck.length) return;
  while (p.pile.length < n) {
    const L = deck.map(c => ({ u: c.u, last: false, first: false }));
    let rev = false;
    if (hasRelic(p.slot, 'reverse')) { if (p.pileRev) { L.reverse(); rev = true; } p.pileRev = !p.pileRev; }
    const extra = (hasRelic(p.slot, 'twin') ? 1 : 0) + (hasRelic(p.slot, 'grow') ? Math.min(CFG.DECK.growMax, p.laps || 0) : 0);
    for (let i = 0; i < extra; i++) L.splice(1, 0, { u: L[0].u, last: false, first: false });
    const M = boostOn(p.slot) ? L : chainUp(p.slot, L, rev);   // 招式牌＋強化牌：一張一招，接不接只管停不停（peekCards 的 link）
    M[M.length - 1].last = true; M[0].first = true;
    for (const x of M) x.rev = rev;
    M.forEach((x, i) => { x.i = i; x.n = M.length; });   // 這一輪的第幾張、一輪幾張（畫面用；雙起手、增生會比牌組長，接成一串會比較短）
    p.pile.push(...M);
  }
}
// 從第一張重新開始（停手、歸位）：倒轉也回到正著翻
function resetPile(p) { p.pile = []; p.pileRev = false; p.owe = 0; }
// 拿掉最上面一張；翻完一輪記一圈（增生用，換房間歸零）
function takeTop(p) {
  const x = p.pile.shift();
  if (x && x.last) p.laps = (p.laps || 0) + 1;
}
// 接成一招：一輪從第一張往後看，前一張的右端和後一張的左端同色就接上（沒有張數上限）；一輪的最後一張不接下一輪
//   接進來的那幾張（mu：[{ u, col 接上的顏色（一個字） }]）這一輪不再單獨翻。兩端看牌組裡那張自己的（照抄的牌照它自己的顏色）
//   有出招方式的（蓄力、架勢、突進、埋設）不能接在紅後面（紅馬上出，沒時間）；黃的一組整組共用出招方式，一組只能有一種
const playedCard = (slot, u) => { const c = findCard(slot, u); return c && CARDS[c.id].copy ? copyTarget(slot, c) : c; };
// 融合的副牌：有出招方式、搭箭、追身的不行（它們的出手方式就是那張牌的玩法）
const sharedMode = c => { const d = c && cardDef(c); return d && d.mode && d.mode !== 'tri' ? d.mode : null; };   // 三段只管自己那張
function chainUp(slot, L, rev) {
  const out = [];
  for (let i = 0; i < L.length; i++) {
    const x = L[i];
    out.push(x);
    if (!playedCard(slot, x.u)) continue;
    let mode = sharedMode(playedCard(slot, x.u));   // 現在這一下（黃的一組）的出招方式
    while (i + 1 < L.length) {
      const a = findCard(slot, (x.mu ? x.mu[x.mu.length - 1] : x).u), b = findCard(slot, L[i + 1].u), m = a && b && a.u !== b.u && linkCol(a, b, rev), bc = b && playedCard(slot, b.u);
      if (!m || !bc) break;
      const col = m, bm = sharedMode(bc);
      if (bm && (col === 'R' || (col === 'Y' && mode))) break;
      mode = col === 'Y' ? mode || bm : bm;
      (x.mu = x.mu || []).push({ u: b.u, col, bonus: linkCol(a, b, rev, END_MARKS) });
      i++;
    }
  }
  return out;
}
// 牌組面板：照牌組排的順序（不算遺物改的順序），第 i 張跟第 i+1 張接上的顏色（沒接上 null）；order：拖曳中還沒放下的順序（牌的 u）
function deckLinks(slot, order) {
  const D = order ? order.map(u => findCard(slot, u)).filter(Boolean) : deckOf(slot), out = D.map(() => null), at = new Map(D.map((c, i) => [c.u, i]));
  for (const x of chainUp(slot, D.map(c => ({ u: c.u })), false)) for (const m of x.mu || []) out[at.get(m.u) - 1] = m.col;
  return out;
}
// 照抄的牌抄誰：照牌組排的位置往前（-1）或往後（1）找第一張不是照抄的；整副都是照抄的就沒有
function copyTarget(slot, c) {
  const deck = deckOf(slot), dir = CARDS[c.id].copy, n = deck.length;
  let i = deck.indexOf(c);
  for (let k = 1; k < n; k++) { const o = deck[((i + dir * k) % n + n) % n]; if (!CARDS[o.id].copy) return o; }
  return null;
}
// 接下來的幾招（預覽用、出招用）：[{ card, via 照抄的那張, key, links 接在後面的 [{ card, via, key, col 接上的顏色, bonus 形狀也對上 }], big 收尾, hv 重箭, ld 先手, last 一輪的最後一招,
//   seq 照出手順序攤開的每一段 [{ key, col 跟前一段的接縫（第一段 null）, bonus }]（融好的牌裡面的段也攤開）, end 最後一張右頭的顏色（打完一輪的獎勵；空白、白 null） }]
//   一下＝一段，或黃接起來的一組；先手看第一下、重箭看最後一下、收尾看一輪的最後一段
function peekCards(p, n) {
  fillPile(p, n);
  const out = [], LK = boostOn(p.slot) ? moveLinks(p.slot) : null;   // 招式牌＋強化牌：link＝這招跟下一招接上（打完馬上出），不給打完一輪的獎勵
  for (const x of p.pile) {
    if (out.length >= n) break;
    const top = [x, ...(x.mu || [])].map((m, i) => { const own = findCard(p.slot, m.u), via = own && CARDS[own.id].copy ? own : null, c = via ? copyTarget(p.slot, via) : own;
      return { own, via, card: c, col: i ? m.col : null, bonus: i ? m.bonus : null }; });
    if (!top[0].card) { out.push({ card: null, via: top[0].via, links: [], key: null, seq: [], last: x.last }); continue; }
    const seq = [];
    for (const t of top) {
      if (!t.card) break;
      const back = t.via && CARDS[t.via.id].back ? '<' : '';
      seq.push({ base: 'c' + t.card.u, back, def: cardDef(t.card), col: t.col, bonus: t.bonus, top: t });
      let turn = back;   // 倒影照抄融好的牌：跟第一段同一下出（黃）的也打背後
      (t.card.fu || []).forEach((f, j) => { if (f.col !== 'Y') turn = ''; seq.push({ base: `c${t.card.u}+${j}`, back: turn, def: cardDef(f), col: f.col, top: null }); });
    }
    let beat = 0;
    for (const sg of seq) { if (sg.col && sg.col !== 'Y') beat++; sg.beat = beat; }
    const big = x.last && hasRelic(p.slot, 'finale');
    seq.forEach((sg, i) => {
      sg.ld = sg.beat === 0 && hasFx(sg.def, 'lead'); sg.hv = sg.beat === beat && hasFx(sg.def, 'heavyshot'); sg.big = big && i === seq.length - 1;
      sg.key = sg.base + (sg.ld ? '^' : '') + (sg.hv ? '*' : '') + (sg.big ? '!' : '') + sg.back;
    });
    const last = top.filter(t => t.card).pop().own, e = cardEnds(last, x.rev)[1];
    const tops = seq.filter(sg => sg.top);
    out.push({ card: top[0].card, via: top[0].via, key: tops[0].key, big: tops[0].big, hv: tops[0].hv, ld: tops[0].ld, last: x.last,
      links: tops.slice(1).map(sg => ({ card: sg.top.card, via: sg.top.via, col: sg.col, bonus: sg.bonus, key: sg.key })),
      seq: seq.map(sg => ({ key: sg.key, col: sg.col, bonus: sg.bonus })), end: LK || e === '-' || e === 'W' ? null : e[0], link: LK ? !x.last && !!LK[x.u] : undefined });
  }
  return out;
}
// 翻一張
function drawCard(p) {
  const next = peekCards(p, 1)[0];
  if (!next) return null;
  takeTop(p);
  return next;
}
// 整副牌打一輪的單體每秒（電腦選融合接法、tests/value.js 用）：照翻牌切成一招一招，一下＝黃的一組（打中取最慢、喘加起來、蓄力整組 ×2 多 1 秒、易傷整組 ×1.5），
//   紅那一下準備動作減半、冷卻每招加起來；搭箭存的箭給下一張齊射。跑兩輪算第二輪（上一輪剩的箭會帶過來）。沒算連擊、打完一輪、寶石、遺物
function deckLap(slot) {
  const q = { slot, pile: [], laps: 0 }, out = { dmg: 0, t: 0, n: 0, cards: 0, combos: [] };
  let nock = 0;
  for (let lap = 0, k = 0; lap < 2 && k < 400; k++) {
    const nx = drawCard(q);
    if (!nx) break;
    const beats = [];
    for (const sg of nx.seq) { const d = moveDef(q, sg.key); if (!d) continue; if (!beats.length || sg.col !== 'Y') beats.push({ col: beats.length ? sg.col : null, D: [] }); beats[beats.length - 1].D.push(d); }
    let dmg = 0, t = 0;
    for (const b of beats) {
      const D = b.D, H = Math.max(...D.map(d => d.hitAt || 0)), hold = D.some(d => d.mode === 'hold'), mul = (hold ? 1 + K.holdMul : 1) * (D.some(d => d.vuln) ? CFG.STATUS.vuln.mul : 1);
      t += H * (b.col === 'R' ? CFG.LINK.redWind : 1) + D.reduce((s, d) => s + d.cancel, 0) - H + (hold ? K.holdT : 0);
      for (const d of D) if (hasFx(d, 'nock')) nock = Math.min(K.nockMax, nock + 1);   // 同一下先搭再射（FIRE_ORDER）
      for (const d of D) {
        if (hasFx(d, 'nock') || !d.back !== !D[0].back) continue;   // 一組裡朝另一邊打的（倒影）打不到同一隻
        let m = mul;
        if (hasFx(d, 'volley') && nock) { m *= 1 + K.volleyHit * nock; nock = 0; }
        for (const x of [d, ...(d.parts || [])]) dmg += (x.dmg > 0 ? x.dmg : 0) * m * (d.bst ? boostEst(d.bst) : 1) + (x.poison ? x.poison * 3 : 0);
        if (d.bst && d.bst.fly) dmg += d.dmg * d.bst.fly * CFG.BOOST.est.fly;
      }
    }
    t += nx.seq.reduce((s, sg) => s + ((moveDef(q, sg.key) || {}).cd || 0), 0);
    if (nx.link != null) t += nx.last ? CFG.BOOST.lapEnd : nx.link ? 0 : CFG.BOOST.gap;   // 招式牌＋強化牌：沒接上多停
    if (lap === 1) { out.dmg += dmg; out.t += t; out.n++; out.cards += nx.seq.length; out.combos.push(nx.seq.map(sg => ({ key: sg.key, col: sg.col }))); }
    if (nx.last) lap++;
  }
  out.dps = out.t > 0 ? out.dmg / out.t : 0;
  return out;
}
// 招式牌＋強化牌：一下的傷害照強化估幾倍（裂地多炸一次；變大、吸引當多打到幾隻，數字是估的，只拿來比排法）
const boostEst = B => (1 + B.quake) * (1 + CFG.BOOST.est.big * B.big) * (1 + B.pull * CFG.BOOST.est.pull);
// 跳過下一張（閃身）
function skipCard(p) { fillPile(p, 1); takeTop(p); }

// ---------- 招式牌＋強化牌（CFG.BOOST.chars 名單裡的角色；規則：docs/開發規劃.md 同名那節） ----------
//   Run.rows[slot] = { left 左鍵排, right 右鍵排（只存強化，右鍵卡固定在最前面）, bag 備用區, cap 強化格幾格 }；不在名單的角色沒有這份
//   招式牌＝原本的牌；強化牌 { u, k: 'b', id, lv 1～3, e }。兩種都把左右顏色寫在 e，不能翻面
//   Run.decks[slot] 是左鍵排的招式照順序抄出來的（syncDeck）：翻牌、moveDef 照舊讀它
// 強化：v 1～3 級的數字、rv 右鍵的數字不一樣時；max 疊加時取最大的（其他相加）、cap 疊加上限；l／r 左鍵、右鍵的說明
const pctN = v => Math.round(v * 100) + '%';
const BOOSTS = {
  again: { name: '再一次', v: [1, 2, 3], l: v => `原地再打 ${v} 下，每下 ${pctN(CFG.BOOST.again)} 傷害`, r: v => `拋出的怪彈起再砸 ${v} 下；王多撬 ${v} 下`, rb: v => `右鍵結束的地方再砸 ${v} 下，每下 ${pctN(CFG.BOOST.again)}` },
  big: { name: '變大', v: [0.4, 0.75, 1.1], l: v => `範圍 +${pctN(v)}`, r: v => `撞到時連旁邊一圈一起打，圈 +${pctN(v)}`, rb: v => `右鍵的範圍、結束那一圈 +${pctN(v)}` },
  quake: { name: '裂地', v: [0.5, 0.8, 1.2], l: v => `打中的地方 ${CFG.BOOST.quakeT} 秒後炸 ${pctN(v)} 傷害`, r: v => `落地的地方 ${CFG.BOOST.quakeT} 秒後炸 ${pctN(v)} 傷害`, rb: v => `右鍵結束的地方 ${CFG.BOOST.quakeT} 秒後炸 ${pctN(v)}` },
  pull: { name: '吸引', v: [100, 150, 200], max: 1, l: v => `打之前先把 ${v} 內的怪吸過來`, r: v => `落地時把 ${v} 內的怪吸過去，吸來的這一下打不到`, rb: v => `右鍵結束時把 ${v} 內的怪吸過去` },
  fly: { name: '擊飛', v: [0.5, 0.8, 1.2], rv: [0.2, 0.35, 0.5], l: v => `打飛，撞牆撞怪兩邊都受 ${pctN(v)} 傷害`, r: v => `拋更遠，撞完繼續飛，再撞到 ${pctN(v)} 傷害`, rb: v => `右鍵結束時把旁邊的怪炸飛，撞到受 ${pctN(v)}` },
  fast: { name: '快手', v: [0.3, 0.45, 0.6], rv: [0.25, 0.4, 0.5], cap: 0.6, l: v => `整招的時間 −${pctN(v)}`, r: v => `右鍵冷卻 −${pctN(v)}`, rb: v => `右鍵冷卻 −${pctN(v)}` },
  vuln: { name: '破甲', v: [2, 4, 6], max: 1, l: v => `打中上易傷 ${v} 秒`, r: v => `撞到的都上易傷 ${v} 秒`, rb: v => `右鍵打中的上易傷 ${v} 秒` },
  guard: { name: '護身', v: [3, 5, 8], l: v => `每次出手打中 +${v} 護甲`, r: v => `鏟起時 +${v} 護甲`, rb: v => `右鍵時 +${v} 護甲` },
};
const BOOST_LV = 3;
// 右鍵的說明：鏟起照落地寫（r），其他右鍵照右鍵結束的地方寫（rb，CFG.BOOST.burst）
const boostRText = (id, v, ch) => (CFG.BOOST.burst.dmg[CHARS[ch] && CHARS[ch].rmb.kind] ? BOOSTS[id].rb : BOOSTS[id].r)(v);
const boostOn = slot => !!(Run.rows && Run.rows[slot]);
const isBoost = c => c.k === 'b';
const makeBoost = (id, lv, e) => ({ u: Run.uid++, k: 'b', id, lv: lv || 1, e: e ? e.slice() : [pick(END_COLS), pick(END_COLS)] });
const joins = (a, b) => !!a && !!b && !!LINKS[a.e[1]] && a.e[1] === b.e[0];
// 開局：有寫 row 的照它；沒寫的用起始牌組、基本牌補到招式格滿，顏色排成全部接上
function startRows(ch) {
  const C = CHARS[ch], n = C.moves || CFG.BOOST.moves, ids = C.start.flatMap(([id, k]) => Array(k).fill(id)).map(id => (soloRun() && teamCard(id) ? C.basic : id));
  const row = C.row || Array.from({ length: n }, (_, i) => [ids[i] || C.basic, END_COLS[i % 3] + END_COLS[(i + 1) % 3]]);
  return { left: row.map(([id, e]) => (BOOSTS[id] ? makeBoost(id, 1, [...e]) : Object.assign(makeCard(id), { e: [...e] }))), right: [], bag: [], cap: CFG.BOOST.cells };
}
const syncDeck = slot => { Run.decks[slot] = Run.rows[slot].left.filter(c => !isBoost(c)); };
// 右鍵升級每個給右鍵排一格專用的：先用專用格，多的才佔共用的
const cellsUsed = (rw, ups) => rw.left.filter(isBoost).length + Math.max(0, rw.right.length - ups);
// 誰吃到誰（ups：右鍵升級幾個）。右鍵卡的編號是 'rmb'
//   eat[招式]＝吃到的強化，近的先、一樣近先左；via[招式][強化]＝穿過隔壁哪張同色招式拿到的（共用，只穿一張）；to[強化]＝給了哪些招式；why[強化]＝沒被吃到：'full' 已滿、'loose' 沒接上
function eatOf(rw, ups = 0) {
  const B = CFG.BOOST, eat = {}, via = {}, to = {}, why = {};
  for (const L of [rw.left, [{ u: 'rmb', k: 'r', e: ['-', B.rmbEnd] }, ...rw.right]]) {
    const near = new Set();
    L.forEach((m, i) => {
      if (isBoost(m)) return;
      const got = [], max = m.k === 'r' ? Math.min(B.eatRmb, B.eat + ups) : B.eat;
      for (const s of [-1, 1]) {
        const on = j => (s < 0 ? joins(L[j], L[j + 1]) : joins(L[j - 1], L[j])), mid = on(i + s) && !isBoost(L[i + s]) ? L[i + s] : null;
        for (let j = i + (mid ? 2 * s : s); on(j) && isBoost(L[j]); j += s) got.push({ c: L[j], n: Math.abs(i - j), s, mid });
      }
      got.sort((a, b) => a.n - b.n || a.s - b.s);
      for (const g of got) near.add(g.c.u);
      const ate = got.slice(0, max);
      eat[m.u] = ate.map(g => g.c.u); via[m.u] = {};
      for (const g of ate) { (to[g.c.u] = to[g.c.u] || []).push(m.u); if (g.mid) via[m.u][g.c.u] = g.mid.u; }
    });
    for (const c of L) if (isBoost(c) && !to[c.u]) why[c.u] = near.has(c.u) ? 'full' : 'loose';
  }
  return { eat, via, to, why };
}
// 一串強化疊起來的數字：{ 強化: 數字 }（沒有的是 0）
function boostSum(list, right) {
  const o = {};
  for (const [id, b] of Object.entries(BOOSTS)) {
    const v = list.filter(c => c.id === id).map(c => (right && b.rv || b.v)[c.lv - 1]), x = b.max ? Math.max(0, ...v) : v.reduce((a, n) => a + n, 0);
    o[id] = b.cap ? Math.min(b.cap, x) : x;
  }
  return o;
}
// 這個人的一招（招式編號，或 'rmb'）現在吃到的數字
function boostsOf(slot, u) {
  const rw = Run.rows[slot], ids = eatOf(rw, upsOf(slot).length).eat[u] || [], all = [...rw.left, ...rw.right];
  return boostSum(ids.map(x => all.find(c => c.u === x)), u === 'rmb');
}
// 左鍵排每一招跟下一招有沒有接上（中間夾的強化，每個接縫都同色才算）：{ 招式編號: true }
function moveLinks(slot) {
  const L = Run.rows[slot].left, out = {};
  L.forEach((c, i) => {
    if (isBoost(c)) return;
    let j = i + 1;
    while (j < L.length && isBoost(L[j]) && joins(L[j - 1], L[j])) j++;
    out[c.u] = j < L.length && joins(L[j - 1], L[j]);
  });
  return out;
}
// 招式吃到強化的樣子（自己電腦和房主都經過 moveDef 拿到同一份）：變大、快手、破甲直接改數字，後面那幾段一起改；
//   再一次＝接在後面原地再打的幾段（跟多打一次一樣放 parts）；bst＝吃到的數字，裂地、吸引、擊飛、護身出手時照 sim.js 的 BOOST_FX 做
//   bk：打中先不擊退，整招打完（再一次、裂地都打完）才擊飛或擊退，不然後面幾下打空
const BOOST_TIME = ['hitAt', 'cancel', 'dur', 'cd', 'stiff', 'at'];
function boostShape(d, fx) {
  const o = Object.assign({}, d, { bst: fx, bk: fx.again || fx.quake || fx.fly ? 1 : 0 });
  if (fx.big) for (const f of ['range', 'width', 'r']) if (d[f]) o[f] = Math.round(d[f] * (1 + fx.big));
  if (fx.fast) for (const f of BOOST_TIME) if (d[f]) o[f] = d[f] * (1 - fx.fast);
  if (fx.vuln) o.vuln = Math.max(d.vuln || 0, fx.vuln);
  return o;
}
function boostDef(d, fx) {
  const o = boostShape(d, fx), T = K.twiceAt * (1 - fx.fast), tw = d.tr && d.tr.includes('twice') ? 1 : 0;
  o.parts = (d.parts || []).map(x => boostShape(x, fx));
  for (let i = 1; i <= fx.again; i++) { const c = Object.assign({}, o, { dmg: Math.round(o.dmg * CFG.BOOST.again), at: T * (i + tw), hitAt: 0, parts: [], step: 0, parry: 0 }); delete c.tr; o.parts.push(c); }
  return o;
}
// 裂地炸的那一下：同一個範圍、只有傷害（不推、不暈、不上狀態、不再裂）
const quakeDef = d => Object.assign({}, d, { dmg: Math.round(d.dmg * d.bst.quake), hitAt: 0, parts: [], fx: [], kb: 0, stun: 0, push: 0, wallDmg: 0, breakShield: 0, release: null, vuln: 0, weak: 0, poison: 0, shock: 0, chill: 0, hitStop: 0, quake: 1, bst: null, bk: 0 });
// 排牌：從現在的 rw 算出排完的樣子，不動原本的（房主照它改、畫面拿它預覽）；回傳 { rows } 或 { err: 'full' 強化格滿了｜'no' 不能這樣放 }
//   place {u, z: 'left'|'right'|'bag', i 插在第幾張前面（拿起來之前算）}　swap {u, v}：招式跟招式換　merge {u, v, e}：u 併進 v、升一級，e 左右顏色從兩張的顏色挑
const ROWS = ['left', 'right', 'bag'];
const seatOf = (rw, u) => { for (const z of ROWS) { const i = rw[z].findIndex(c => c.u === u); if (i >= 0) return { z, i, c: rw[z][i] }; } return null; };
const ROW_OPS = {
  place(N, a, op) {
    if (!isBoost(a.c) || !ROWS.includes(op.z)) return false;
    const to = N[op.z], i = Number.isInteger(op.i) ? clamp(op.i, 0, to.length) : to.length;
    N[a.z].splice(a.i, 1); to.splice(op.z === a.z && i > a.i ? i - 1 : i, 0, a.c);
    return true;
  },
  // 跟備用區換：顏色留在格子上，接縫不會斷；同一排裡換位置帶著自己的顏色
  swap(N, a, op) {
    const b = seatOf(N, op.v);
    if (!b || a.c === b.c || isBoost(a.c) || isBoost(b.c)) return false;
    N[a.z][a.i] = b.c; N[b.z][b.i] = a.c;
    if (a.z !== b.z) [a.c.e, b.c.e] = [b.c.e, a.c.e];
    return true;
  },
  merge(N, a, op) {
    const b = seatOf(N, op.v), e = op.e;
    if (!b || a.c === b.c || !isBoost(a.c) || !isBoost(b.c) || a.c.id !== b.c.id || a.c.lv !== b.c.lv || b.c.lv >= BOOST_LV) return false;
    if (!Array.isArray(e) || e.length !== 2 || !e.every(k => a.c.e.includes(k) || b.c.e.includes(k))) return false;
    N[a.z].splice(a.i, 1); b.c.lv++; b.c.e = e.slice();
    return true;
  },
};
function rowsAfter(rw, k, op, ups) {
  const N = Object.assign({}, rw); for (const z of ROWS) N[z] = rw[z].map(c => Object.assign({}, c));
  const a = seatOf(N, op.u);
  if (!a || !ROW_OPS[k](N, a, op)) return { err: 'no' };
  const n = cellsUsed(N, ups);
  return n > N.cap && n > cellsUsed(rw, ups) ? { err: 'full' } : { rows: N };
}
function rowOp(slot, k, op) {
  if (!boostOn(slot)) return false;
  const r = rowsAfter(Run.rows[slot], k, op, upsOf(slot).length);
  if (!r.rows) return false;
  Run.rows[slot] = r.rows; syncDeck(slot);
  return true;
}
// 拿到一張牌：有招式格的進備用區，其他人直接進牌組
const gainCard = (slot, c) => (boostOn(slot) ? Run.rows[slot].bag : Run.decks[slot]).push(c);
