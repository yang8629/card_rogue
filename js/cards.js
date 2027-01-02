// DECKSTRIKE · cards.js：牌（主要玩法：普攻連段＝一副牌，見 docs/設計方向.md）
//   一張牌＝一刀：形狀（打哪裡）＋特性（多做的一件事，都是動作，不是純數值）。
//   每按一下左鍵從自己的牌堆翻一張（自己電腦算，p.pile），這一刀就是那張牌。戰鬥外排招式牌和強化牌（下面「招式牌＋強化牌」、floor.js 的 RUN_OPS）。
//   每人的牌組存在 Run.decks[slot]（房主是正本、廣播給大家）；招式代號（送給房主的 key）：
//     c<牌的編號>（牌組裡那張）、
//     後面接 .p<第幾段>（打中後再出手的部分：轉一圈、飛出去、多打一次、三段）、~<0-4>（蓄力幾格）、! 收尾、* 重箭、^ 先手、% 架勢反擊
//   房主用 moveDef(玩家, 代號) 查回同一份招式資料算傷害（隊友的牌組房主也有）。
'use strict';

const K = CFG.CARD, RING = Math.PI * 2;

// ---------- 形狀 ----------
const SHAPES = {
  fan: { name: '扇形', col: '#5ab8ff', text: d => `扇形 ${d.range}` },
  line: { name: '直線', col: '#ffcf4d', text: d => `${d.dirs && d.dirs.length > 1 ? `${d.dirs.length} 道` : ''}直線 ${d.range}${d.one ? '，只打第一隻' : ''}` },
  ring: { name: '一圈', col: '#c58cff', round: 1, fix: { arc: RING }, text: d => `一圈 ${d.range}` },
  lob: { name: '丟', col: '#8cff5a', thrown: 1, text: d => `丟到準星，最遠 ${d.range}，炸開 ${d.r}` },
  fly: { name: '刀光', col: '#e8f4ff', text: d => `刀光飛 ${d.range}` },   // 只出現在「飛出去」那段
  circle: { name: '前方圓圈', col: '#ffe9a0', text: d => `前方 ${d.reach} 砸一圈 ${d.range}` },
};
const MELEE = ['fan', 'line', 'ring', 'circle'], ALL = MELEE.concat(['lob']);

// ---------- 特性 ----------
//   on：哪些形狀能有；text(d)：說明（d＝這張牌的招式資料）
//   mod(d)：改這一刀；part(d)：打中後再出手的一段（d.parts）；parry：自己電腦做的無敵（stepPlayer）
//   col：畫面上的顏色（卡片的徽章、角色旁邊的下一刀）
//   needs(角色)：這個角色用得上才有意義（例：清空要牌池裡有連擊）；角色牌池的牌不能有用不上的特性（tests/cards.js 擋）
const status = d => { const o = {}; for (const k of ['vuln', 'weak', 'poison', 'chill', 'shock', 'ignoreShield']) if (d[k]) o[k] = d[k]; return o; };
const flyPart = (d, dirs) => Object.assign({ shape: 'fly', range: K.flyLen, width: K.flyW, dmg: Math.round(d.dmg * K.flyDmg), dirs, at: 0, dur: K.flyLen / K.flySpeed, hitStop: 0 }, status(d));
const flyDirs = d => (SHAPES[d.shape].round ? [0, 1, 2, 3, 4, 5].map(i => i * RING / 6) : [0]);
const stunT = s => +(s / CFG.STUN.foe).toFixed(1);   // 說明寫的暈幾秒：打在小怪、精英身上真正暈多久
const firmText = () => `精英暈完 ${CFG.FIRM.keep} 秒內不會再暈`;   // 站穩（sim.js stagger）
const VULN_SAY = `怪受傷 ×${CFG.STATUS.vuln.mul}`;
const TRAITS = {
  // 連擊：有這個特性的牌只負責存（打中 +1 層、打空歸零）；下一張沒有連擊的牌出手時一次用掉（sim.js 的 startCard／cardHit）
  //   要在自己電腦知道打中沒，所以只有近身形狀能有
  chain: { name: '連擊', col: '#ff7a3d', on: MELEE, text: () => `打中 +1 層，最多 ${K.chainMax}，打空歸零；下一張沒連擊的牌每層 +${K.chainDmg} 傷害` },
  // 重箭：這張是這串的最後一張時變重（招式代號多一個 *，moveDef 換成 heavyDef）；自己一張也算最後一張
  heavyshot: { name: '重箭', col: '#ffd27a', on: ALL, text: () => `同色串的最後一張 ×${K.heavyMul}（單獨一張也算）、擊退` },
  // 下面都在房主算（sim.js 的 CARD_FX 的 host）：打中才算，主刀才算（後面那幾段不算）
  //   右鍵的效果不放到牌上（不然右鍵沒存在感），牌只能「餵」右鍵：充能、蓄爆
  // 給隊友：打中時給旁邊的隊友一樣東西（給什麼查 sim.js 的 GIFTS）
  rally: { name: '接力', team: 1, col: '#ffb347', on: ALL, text: () => `打中時 ${K.giftR} 內隊友 +1 層連擊` },
  prime: { name: '蓄爆', col: '#b6ff3d', on: ALL, text: d => `打中 +1 層，最多 ${K.primeMax}；下次引爆每層毒 +層數×${+(K.primePer * (d.cm || 1)).toFixed(1)} 傷害`, needs: C => C.rmb.kind === 'detonate' && C.pool.some(id => CARDS[id].poison) },
  plate: { name: '上甲', col: '#9ec3ff', on: ALL, text: () => `打中 +${K.plateArm} 護甲` },
  slam: { name: '甲擊', col: '#7fa8ff', on: ALL, text: () => `打中時護甲全轉傷害，每點 +${K.slamMul}`, needs: C => C.pool.some(id => CARDS[id].tr.includes('plate')) },
  knock: { name: '擊退', col: '#ff9a4d', on: ALL, text: () => `把怪推開，小怪暈 ${stunT(K.kbStun)} 秒`, mod(d) { d.kb = Math.max(d.kb || 0, K.kb); d.stun = Math.max(d.stun || 0, K.kbStun); } },
  pierce: { name: '穿盾', col: '#ffe04d', on: MELEE, text: () => `無視骷髏盾`, mod(d) { d.ignoreShield = 1; } },
  spin: { name: '轉一圈', col: '#c58cff', on: MELEE, text: () => `再轉一圈 ${K.spinR}，傷害 ×${K.spinDmg}`,
    part(d) { d.parts.push(Object.assign({ shape: 'ring', range: K.spinR, arc: RING, dmg: Math.round(d.dmg * K.spinDmg), at: K.spinAt, dur: 0.24, hitAt: 0, kb: 80, hitStop: 0.03 }, status(d))); } },
  fly: { name: '飛出去', col: '#9fdcff', on: MELEE, text: d => `刀光往${SHAPES[d.shape].round ? '四周' : '前'}飛 ${K.flyLen}，傷害 ×${K.flyDmg}`, part(d) { d.parts.push(flyPart(d, flyDirs(d))); } },
  stun: { name: '暈', col: '#fff07a', on: ALL, text: () => `暈眩 ${stunT(K.stun)} 秒，打斷出招，${firmText()}`, mod(d) { d.stun = Math.max(d.stun || 0, K.stun); } },
  twice: { name: '多打一次', col: '#ff8ad8', on: ALL, text: () => `${K.twiceAt} 秒後原地再打一次，傷害 ×${K.twiceDmg}`,
    part(d) { const c = Object.assign({}, d, { dmg: Math.round(d.dmg * K.twiceDmg), at: K.twiceAt, hitAt: 0, parts: [], step: 0, parry: 0 }); delete c.tr; d.parts.push(c); } },
  parry: { name: '格擋', col: '#cfe4ff', on: ALL, text: () => `出手 ${K.parry} 秒無敵`, mod(d) { d.parry = K.parry; } },
  vuln: { name: '易傷', col: '#ffb14a', on: ALL, text: () => `易傷 ${K.vuln} 秒（${VULN_SAY}）`, mod(d) { d.vuln = Math.max(d.vuln || 0, K.vuln); } },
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
  volley: { name: '齊射', col: '#ffc46b', on: ['line'], text: () => `射出「搭箭」存的箭，每支多一道`, needs: C => C.pool.some(id => CARDS[id].tr.includes('nock')) },
  // 聖域：砸完在地上留一片光（房主的 W.zones）：隊友站在裡面比較不痛、怪走進來變虛弱
  sanctum: { name: '聖域', col: '#fff3b0', on: ['circle', 'ring'], text: () => `留一片光 ${K.zoneLife} 秒：裡面的人受傷 ×${K.zoneCut}，怪變虛弱` },
  // 放掉弱化：打中身上有那種弱化的怪，把它用掉、換成一個動作（房主算，sim.js 的 RELEASE）；一個角色只出一種弱化，所以各角色只有自己那種
  discharge: { name: '放電', col: '#c8a6ff', on: ALL, text: () => `打中帶電怪：電跳到 ${K.dischargeR} 內所有帶電怪，各受這一下傷害，電用掉`, mod(d) { d.release = 'shock'; }, needs: C => C.pool.some(id => CARDS[id].shock) },
  spread: { name: '擴散', col: '#8cff5a', on: ALL, text: () => `打中中毒怪：一半的毒傳給 ${K.spreadR} 內的怪`, mod(d) { d.release = 'poison'; }, needs: C => C.pool.some(id => CARDS[id].poison) },
  shatter: { name: '碎冰', col: '#9ee6ff', on: ALL, text: () => `打中冰冷怪：冰碎掉，${K.shatterR} 內每層 ${K.shatterPer} 傷害，凍住算滿層`, mod(d) { d.release = 'chill'; }, needs: C => C.pool.some(id => CARDS[id].chill) },
};
const TRAIT_IDS = Object.keys(TRAITS);

// ---------- 出招方式（牌本身的，跟形狀一樣） ----------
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
  dagger: { name: '短刀', shape: 'fan', dmg: 18, dz: 9, range: 80, arc: 1.8, dur: 0.36, hitAt: 0.09, cancel: 0.23, kb: 20, hitStop: 0.03, tr: [], feel: '基本，很快' },
  zap: { name: '雷刃', shape: 'fan', dmg: 22, dz: 11, range: 68, arc: 1.8, shock: 5, dur: 0.4, hitAt: 0.11, cancel: 0.27, hitStop: 0.035, tr: [], feel: '打中的怪帶電' },
  flurry: { name: '連閃', shape: 'fan', dmg: 14, dz: 14, range: 66, arc: 1.8, shock: 3, dur: 0.47, hitAt: 0.09, cancel: 0.36, hitStop: 0.025, tr: ['twice'], feel: '一張砍兩下，都帶電' },
  storm: { name: '雷舞', shape: 'ring', dmg: 22, dz: 17, range: 82, shock: 5, dur: 0.54, hitAt: 0.18, cancel: 0.43, hitStop: 0.03, tr: [], feel: '身邊一圈全部帶電' },
  thrust: { name: '突刺', shape: 'line', dmg: 31, dz: 14, range: 190, width: 18, dur: 0.47, hitAt: 0.14, cancel: 0.34, kb: 40, hitStop: 0.05, tr: ['pierce'], feel: '遠、窄' },
  whirl: { name: '迴旋', shape: 'ring', dmg: 20, dz: 16, range: 80, dur: 0.54, hitAt: 0.16, cancel: 0.4, kb: 50, hitStop: 0.04, tr: ['spin'], feel: '被包圍時好用' },
  toss: { name: '投擲', shape: 'fan', dmg: 16, dz: 12, range: 62, arc: 1.4, dur: 0.43, hitAt: 0.13, cancel: 0.31, hitStop: 0.03, tr: ['fly'], feel: '打遠的' },
  upper: { name: '上挑', shape: 'fan', dmg: 22, dz: 22, range: 68, arc: 1.6, dur: 0.47, hitAt: 0.14, cancel: 0.34, hitStop: 0.05, tr: ['stun'], feel: '打斷怪正要出的招' },
  stepcut: { name: '踏步斬', shape: 'fan', dmg: 25, dz: 14, range: 70, arc: 1.9, dur: 0.47, hitAt: 0.14, cancel: 0.34, kb: 30, hitStop: 0.04, tr: [], feel: '比短刀寬、痛一點' },
  double: { name: '連刺', shape: 'line', dmg: 20, dz: 16, range: 130, width: 16, dur: 0.5, hitAt: 0.13, cancel: 0.4, hitStop: 0.03, tr: ['twice'], feel: '一張牌兩下' },
  pounce: { name: '飛撲', mode: 'lunge', shape: 'fan', dmg: 29, dz: 17, range: 70, arc: 1.8, dur: 0.58, hitAt: 0.18, cancel: 0.43, kb: 35, hitStop: 0.05, tr: [], feel: '衝過去砍・無敵' },
  swat: { name: '撥刀', shape: 'fan', dmg: 18, dz: 11, range: 74, arc: 2.2, dur: 0.4, hitAt: 0.09, cancel: 0.27, kb: 25, hitStop: 0.04, tr: ['deflect'], feel: '把飛來的子彈砍掉' },
  parry: { name: '格擋斬', shape: 'fan', dmg: 23, dz: 16, range: 70, arc: 1.9, dur: 0.5, hitAt: 0.18, cancel: 0.4, kb: 30, hitStop: 0.045, tr: ['parry'], feel: '擋一下再砍' },
  relay: { name: '呼應斬', shape: 'fan', dmg: 20, dz: 12, range: 70, arc: 1.9, dur: 0.43, hitAt: 0.13, cancel: 0.31, kb: 30, hitStop: 0.04, tr: ['rally'], feel: '給旁邊的隊友連擊' },
  loadcut: { name: '蓄勢斬', shape: 'fan', dmg: 20, dz: 12, range: 70, arc: 1.9, dur: 0.43, hitAt: 0.13, cancel: 0.31, kb: 25, hitStop: 0.04, tr: ['load'], feel: '存起來，下一次突進斬衝更遠' },
  chasecut: { name: '追身斬', shape: 'fan', dmg: 25, dz: 14, range: 72, arc: 2.0, dur: 0.47, hitAt: 0.13, cancel: 0.34, kb: 35, hitStop: 0.05, tr: ['chase'], feel: '衝刺完自動砍一刀' },
  arcslash: { name: '放電斬', shape: 'fan', dmg: 18, dz: 12, range: 68, arc: 1.9, dur: 0.4, hitAt: 0.13, cancel: 0.31, kb: 20, hitStop: 0.05, tr: ['discharge'], feel: '把電放掉：電跳到所有帶電的怪' },
  // 葬劍士（大劍：範圍大、出手慢）
  slash: { name: '斬', shape: 'fan', dmg: 23, dz: 23, range: 108, arc: 2.3, dur: 0.46, hitAt: 0.14, cancel: 0.32, kb: 45, stun: 0.15, hitStop: 0.055, tr: ['chain'], feel: '基本，大劍橫掃，存連擊' },
  heavy: { name: '重斬', shape: 'fan', dmg: 55, dz: 119, vuln: 3, range: 125, arc: 2.8, dur: 0.73, hitAt: 0.26, cancel: 0.55, cd: 0.44, hitStop: 0.11, heavy: 1, tr: ['knock'], feel: '慢、痛、把怪推開' },
  quake: { name: '震地', shape: 'ring', dmg: 46, dz: 125, vuln: 2, range: 170, dur: 0.96, hitAt: 0.46, cancel: 0.75, cd: 0.29, hitStop: 0.08, heavy: 1, tr: ['knock'], feel: '清一群，但很慢' },
  tricut: { name: '三連斬', mode: 'tri', shape: 'fan', dmg: 17, dz: 44, range: 104, arc: 2.2, dur: 0.7, hitAt: 0.13, cancel: 0.61, kb: 25, hitStop: 0.04, tr: [], feel: '一張牌砍三下' },
  bigcharge: { name: '蓄力斬', mode: 'hold', shape: 'fan', dmg: 44, dz: 203, range: 118, arc: 2.6, dur: 0.58, hitAt: 0.14, cancel: 0.44, cd: 0.44, hitStop: 0.09, tr: ['knock'], feel: '按住蓄，放開一大刀' },
  allin: { name: '捨身斬', shape: 'fan', dmg: 32, dz: 23, range: 110, arc: 2.3, dur: 0.52, hitAt: 0.17, cancel: 0.38, kb: 50, hitStop: 0.07, tr: ['expose'], feel: '很痛，但砍完要閃' },
  gload: { name: '蓄勢劈', shape: 'fan', dmg: 25, dz: 19, range: 108, arc: 2.2, dur: 0.46, hitAt: 0.14, cancel: 0.32, kb: 35, hitStop: 0.05, tr: ['load'], feel: '存起來，下一次跳劈跳更遠' },
  gchase: { name: '追身劈', shape: 'fan', dmg: 29, dz: 21, range: 110, arc: 2.3, dur: 0.49, hitAt: 0.14, cancel: 0.35, kb: 45, hitStop: 0.06, tr: ['chase'], feel: '衝刺完自動劈一刀' },
  gleap: { name: '躍斬', art: 'leap', mode: 'lunge', shape: 'circle', dmg: 28, dz: 33, reach: 70, range: 62, dur: 0.69, hitAt: 0.2, cancel: 0.55, kb: 45, hitStop: 0.07, tr: [], feel: '往前跳一段劈下・無敵' },
  groundcut: { name: '破墓斬', shape: 'line', dmg: 58, dz: 64, range: 210, width: 40, dur: 0.72, hitAt: 0.24, cancel: 0.54, kb: 60, hitStop: 0.07, heavy: 1, pic: 'crack', tr: [], feel: '往前劈出一道地裂，一直線都打到' },
  hookcut: { name: '勾劍', shape: 'fan', dmg: 35, dz: 33, range: 130, arc: 1.8, dur: 0.56, hitAt: 0.17, cancel: 0.42, hitStop: 0.05, pic: 'hook', tr: ['pull'], feel: '把前面的怪勾到身邊，好接重的' },
  windcut: { name: '劍風', shape: 'fan', dmg: 25, dz: 30, range: 112, arc: 2.6, dur: 0.56, hitAt: 0.17, cancel: 0.42, kb: 45, hitStop: 0.05, pic: 'wind', tr: ['fly'], feel: '砍完劍風再往前飛一段' },
  holyray: { name: '光柱', shape: 'line', dmg: 47, dz: 48, range: 240, width: 34, dur: 0.76, hitAt: 0.27, cancel: 0.6, kb: 60, hitStop: 0.05, heavy: 1, pic: 'ray', tr: [], feel: '一道光穿過一整排' },
  halo: { name: '聖環', shape: 'ring', dmg: 29, dz: 33, range: 112, dur: 0.72, hitAt: 0.22, cancel: 0.55, kb: 50, hitStop: 0.04, pic: 'halo', tr: [], feel: '身邊一圈' },
  tridart: { name: '三毒鏢', shape: 'line', shot: 1, dmg: 6, dz: 16, range: 260, width: 12, poison: 5, dirs: [-0.2, 0, 0.2], dur: 0.45, hitAt: 0.08, cancel: 0.42, hitStop: 0.03, pic: 'dart', tr: [], feel: '三支毒鏢張開射，打一排' },
  pushvial: { name: '震開瓶', shape: 'lob', dmg: 8, dz: 36, range: 300, r: 84, poison: 4, fly: 0.3, dur: 0.4, hitAt: 0.03, cancel: 0.6, hitStop: 0.03, pic: 'burst', tr: ['knock'], feel: '丟到腳邊，把圍上來的怪全部炸開' },
  shieldslam: { name: '落盾', shape: 'circle', dmg: 15, dz: 50, reach: 64, range: 72, dur: 0.44, hitAt: 0.16, cancel: 0.5, kb: 60, hitStop: 0.05, heavy: 1, pic: 'dent', tr: ['plate'], feel: '往前砸一圈，打中加護甲' },
  hookspade: { name: '勾鏟', shape: 'ring', dmg: 22, dz: 45, range: 130, dur: 0.56, hitAt: 0.2, cancel: 0.44, hitStop: 0.04, pic: 'hook', tr: ['pull'], feel: '繞一圈把四周的怪勾到身邊' },
  gspin: { name: '迴身斬', art: 'turn', shape: 'ring', dmg: 28, dz: 33, range: 108, dur: 0.69, hitAt: 0.2, cancel: 0.55, kb: 45, hitStop: 0.06, tr: [], feel: '大劍轉一圈' },
  // 盜墓遊俠（shot：畫成子彈的光，不是刀光）
  //   遠程比近戰安全：出手間隔約近戰的 2 倍、不破盾
  bowcharge: { name: '蓄力箭', mode: 'hold', shape: 'line', shot: 1, dmg: 21, dz: 105, range: 336, width: 16, dur: 0.52, hitAt: 0.07, cancel: 0.44, cd: 0.23, kb: 60, hitStop: 0.06, tr: ['knock'], feel: '按住拉弓，放開把怪射退' },
  quickdraw: { name: '搶先射', shape: 'line', shot: 1, dmg: 15, dz: 15, range: 272, width: 12, dur: 0.55, hitAt: 0.12, cancel: 0.44, hitStop: 0.03, tr: ['lead'], feel: '放在第一張出手很快' },
  shot: { name: '速射', shape: 'line', shot: 1, dmg: 10, dz: 12, range: 264, width: 12, dur: 0.41, hitAt: 0.06, cancel: 0.35, hitStop: 0.02, tr: [], feel: '基本' },
  aimshot: { name: '強弓', shape: 'line', shot: 1, dmg: 20, dz: 28, range: 320, width: 14, dur: 0.57, hitAt: 0.14, cancel: 0.46, cd: 0.35, kb: 40, hitStop: 0.05, tr: ['heavyshot'], feel: '同色串最後一張，傷害兩倍' },
  scatter: { name: '散箭', shape: 'line', shot: 1, dmg: 10, dz: 14, range: 224, width: 12, dirs: [-0.22, 0, 0.22], dur: 0.52, hitAt: 0.08, cancel: 0.4, hitStop: 0.02, tr: [], feel: '三道，打一群' },
  backshot: { name: '後跳射', shape: 'line', shot: 1, dmg: 12, dz: 26, range: 264, width: 12, dur: 0.52, hitAt: 0.07, cancel: 0.41, hitStop: 0.02, tr: ['knock'], feel: '把貼近的怪射退' },
  twinshot: { name: '連射', shape: 'line', shot: 1, dmg: 9, dz: 16, range: 264, width: 12, dur: 0.55, hitAt: 0.07, cancel: 0.46, hitStop: 0.02, tr: ['twice'], feel: '一張牌兩發' },
  pinshot: { name: '定身箭', shape: 'line', shot: 1, dmg: 10, dz: 23, range: 288, width: 12, dur: 0.52, hitAt: 0.09, cancel: 0.41, hitStop: 0.03, tr: ['stun'], feel: '打斷怪正要出的招' },
  nockcard: { name: '搭箭', shape: 'line', shot: 1, dmg: 0, dz: 0, range: 264, width: 12, dur: 0.18, hitAt: 0.06, cancel: 0.14, tr: ['nock'], feel: '不射，搭一支箭，出手很快' },
  volley: { name: '齊射', shape: 'line', shot: 1, dmg: 13, dz: 25, range: 288, width: 12, dur: 0.57, hitAt: 0.12, cancel: 0.48, cd: 0.23, kb: 30, hitStop: 0.04, tr: ['volley'], feel: '把「搭箭」存的箭一起射出去' },
  loadshot: { name: '蓄勢箭', shape: 'line', shot: 1, dmg: 12, dz: 14, range: 264, width: 12, dur: 0.52, hitAt: 0.07, cancel: 0.41, hitStop: 0.02, tr: ['load'], feel: '存起來，下一次翻滾滾更遠、箭更粗' },
  chaseshot: { name: '追身射', shape: 'line', shot: 1, dmg: 14, dz: 14, range: 272, width: 12, dur: 0.52, hitAt: 0.07, cancel: 0.41, hitStop: 0.03, tr: ['chase'], feel: '衝刺完自動射一箭' },
  relayshot: { name: '接力箭', shape: 'line', shot: 1, dmg: 10, dz: 14, range: 272, width: 12, dur: 0.52, hitAt: 0.08, cancel: 0.41, hitStop: 0.02, tr: ['rally'], feel: '給旁邊的隊友連擊' },
  // 祕術師
  toxmine: { name: '毒雷', mode: 'mine', shape: 'lob', dmg: 15, dz: 40, range: 300, r: 70, poison: 8, fly: 0.3, dur: 0.38, hitAt: 0.03, cancel: 0.63, cd: 0.5, tr: [], feel: '埋在怪要走過去的地方' },
  pullvial: { name: '引力瓶', shape: 'lob', dmg: 8, dz: 35, range: 300, r: 80, poison: 4, fly: 0.34, dur: 0.4, hitAt: 0.03, cancel: 0.63, cd: 0, tr: ['pull'], feel: '把一群怪吸到一起' },
  // 冰（不用瓶子）：遠遠把怪凍住，讓自己和隊友安全
  frost: { name: '寒霜箭', shape: 'line', shot: 1, dmg: 9, dz: 13, range: 272, width: 12, chill: 2, dur: 0.44, hitAt: 0.06, cancel: 0.37, hitStop: 0.02, tr: [], feel: '射中的怪變慢' },
  icebloom: { name: '冰雨', shape: 'circle', dmg: 13, dz: 21, reach: 160, range: 80, chill: 3, dur: 0.57, hitAt: 0.23, cancel: 0.48, cd: 0.12, hitStop: 0.05, tr: [], feel: '慢，前面一片冰箭落下' },
  icicle: { name: '冰錐箭', shape: 'line', shot: 1, dmg: 9, dz: 11, range: 304, width: 14, chill: 1, dur: 0.37, hitAt: 0.06, cancel: 0.31, hitStop: 0.03, tr: [], feel: '快，一直線冰過去' },
  icebreak: { name: '碎冰箭', shape: 'line', shot: 1, dmg: 12, dz: 14, range: 272, width: 12, dur: 0.46, hitAt: 0.06, cancel: 0.39, hitStop: 0.04, tr: ['shatter'], feel: '把冰打碎，碎冰噴到旁邊' },
  frostring: { name: '踏霜', shape: 'ring', dmg: 14, dz: 12, range: 100, chill: 2, dur: 0.41, hitAt: 0.14, cancel: 0.35, hitStop: 0.02, tr: [], feel: '被貼身時身邊全部變慢' },
  vial: { name: '毒瓶', shape: 'lob', dmg: 8, dz: 22, range: 330, r: 52, poison: 5, fly: 0.32, dur: 0.38, hitAt: 0.03, cancel: 0.63, tr: [], feel: '遠遠疊毒' },
  bigvial: { name: '大毒瓶', shape: 'lob', dmg: 10, dz: 42, range: 300, r: 80, poison: 9, fly: 0.42, dur: 0.56, hitAt: 0.06, cancel: 0.94, cd: 0.25, tr: [], feel: '慢，一次毒一群' },
  knife: { name: '毒刃', shape: 'fan', dmg: 10, dz: 16, range: 72, arc: 1.8, poison: 3, dur: 0.33, hitAt: 0.09, cancel: 0.25, hitStop: 0.03, tr: ['knock'], feel: '被貼身時砍一刀推開' },
  primer: { name: '蓄爆瓶', shape: 'lob', dmg: 6, dz: 22, range: 320, r: 62, poison: 4, fly: 0.32, dur: 0.4, hitAt: 0.03, cancel: 0.63, tr: ['prime'], feel: '下一次引爆更痛' },
  thickvial: { name: '濃毒瓶', shape: 'lob', dmg: 5, dz: 25, range: 300, r: 56, poison: 6, fly: 0.34, dur: 0.45, hitAt: 0.03, cancel: 0.7, pic: 'thick', tr: [], feel: '一次疊很多毒' },
  dart: { name: '毒鏢', shape: 'line', shot: 1, dmg: 6, dz: 8, range: 320, width: 12, poison: 3, dur: 0.28, hitAt: 0.05, cancel: 0.23, hitStop: 0.03, pic: 'dart', tr: [], feel: '快，一直線射過去' },
  plague: { name: '擴散瓶', shape: 'lob', dmg: 5, dz: 22, range: 320, r: 60, fly: 0.32, dur: 0.4, hitAt: 0.03, cancel: 0.63, tr: ['spread'], feel: '把一隻的毒分給旁邊，再一次引爆' },
  signal: { name: '信號瓶', team: 1, shape: 'lob', dmg: 5, dz: 22, range: 340, r: 72, poison: 4, fly: 0.34, dur: 0.4, hitAt: 0.03, cancel: 0.63, tr: [], feel: '丟到隊友身邊的怪，隊友的右鍵快點好' },
  chaseknife: { name: '追身刃', shape: 'fan', dmg: 10, dz: 9, range: 76, arc: 2.0, poison: 3, dur: 0.33, hitAt: 0.09, cancel: 0.25, hitStop: 0.03, tr: ['chase'], feel: '衝進去自動劃一刀上毒' },
  fog: { name: '毒霧', shape: 'ring', dmg: 6, dz: 13, range: 110, poison: 5, dur: 0.45, hitAt: 0.15, cancel: 0.38, hitStop: 0.02, tr: [], feel: '身邊全部上毒' },
  // 驅魔神官
  judge: { name: '審判', mode: 'hold', shape: 'ring', dmg: 46, dz: 131, range: 120, dur: 0.88, hitAt: 0.29, cancel: 0.76, cd: 0.63, kb: 120, weak: 3, hitStop: 0.08, tr: [], feel: '蓄滿放出聖光，上虛弱' },
  ward: { name: '驅散', shape: 'fan', dmg: 21, dz: 23, range: 96, arc: 2.6, dur: 0.59, hitAt: 0.15, cancel: 0.42, kb: 40, hitStop: 0.03, tr: ['deflect'], feel: '把子彈驅散' },
  holybolt: { name: '聖光彈', shape: 'line', shot: 1, one: 1, dmg: 18, dz: 19, range: 300, width: 16, dur: 0.45, hitAt: 0.16, cancel: 0.35, hitStop: 0.05, pic: 'bolt', tr: [], feel: '遠遠射一顆光彈' },
  wrench: { name: '杖擊', shape: 'fan', dmg: 23, dz: 23, range: 80, arc: 2.0, dur: 0.59, hitAt: 0.17, cancel: 0.42, kb: 40, hitStop: 0.045, tr: [], feel: '基本' },
  clamp: { name: '聖印', team: 1, shape: 'fan', dmg: 27, dz: 28, range: 80, arc: 1.8, dur: 0.63, hitAt: 0.19, cancel: 0.5, kb: 30, hitStop: 0.04, tr: [], feel: '隊友的右鍵快點好' },
  bigwrench: { name: '重杖', shape: 'fan', dmg: 63, dz: 113, range: 92, arc: 2.4, dur: 0.92, hitAt: 0.32, cancel: 0.71, cd: 0.32, hitStop: 0.09, heavy: 1, tr: ['knock'], feel: '慢、痛、推開' },
  bind: { name: '束縛', shape: 'fan', dmg: 23, dz: 44, range: 84, arc: 2.0, weak: 3, dur: 0.63, hitAt: 0.19, cancel: 0.5, hitStop: 0.04, tr: ['stun'], feel: '上虛弱、打暈' },
  callwr: { name: '呼喚', shape: 'fan', dmg: 25, dz: 25, range: 84, arc: 2.1, dur: 0.59, hitAt: 0.17, cancel: 0.46, kb: 35, hitStop: 0.04, tr: ['rally'], feel: '給旁邊的隊友連擊' },
  loadstaff: { name: '蓄念杖', shape: 'fan', dmg: 25, dz: 23, range: 80, arc: 2.0, dur: 0.59, hitAt: 0.17, cancel: 0.42, kb: 35, hitStop: 0.04, tr: ['load'], feel: '存起來，下一次祈禱吸更遠' },
  smite: { name: '聖錘', shape: 'circle', dmg: 40, dz: 39, reach: 96, range: 62, dur: 0.76, hitAt: 0.25, cancel: 0.59, kb: 60, hitStop: 0.07, heavy: 1, tr: [], feel: '隔一段距離砸下去' },
  sanct: { name: '聖域', shape: 'circle', dmg: 34, dz: 37, reach: 90, range: 80, dur: 0.84, hitAt: 0.29, cancel: 0.67, cd: 0, hitStop: 0.05, tr: ['sanctum'], feel: '砸下去留一片光，站在裡面比較不痛' },
  scan: { name: '聖光波', shape: 'ring', dmg: 29, dz: 35, range: 120, weak: 2, dur: 0.76, hitAt: 0.25, cancel: 0.63, hitStop: 0.02, tr: [], feel: '身邊全部上虛弱' },
  // 守墓騎士
  shieldup: { name: '架盾反擊', mode: 'stance', shape: 'fan', dmg: 18, dz: 19, range: 84, arc: 2.2, dur: 0.3, hitAt: 0.06, cancel: 0.24, kb: 160, hitStop: 0.07, tr: [], feel: '擺好架勢等怪打過來' },
  maul: { name: '重錘', mode: 'hold', shape: 'ring', dmg: 20, dz: 205, range: 110, dur: 0.4, hitAt: 0.12, cancel: 0.36, cd: 0.4, kb: 200, hitStop: 0.08, heavy: 1, tr: ['stiff'], feel: '蓄滿砸一圈，砸完站著' },
  wrath: { name: '怒擊', shape: 'fan', dmg: 16, dz: 43, range: 80, arc: 2.0, dur: 0.34, hitAt: 0.11, cancel: 0.55, kb: 120, hitStop: 0.08, heavy: 1, tr: ['expose'], feel: '很痛，但出手後被打多扣' },
  // 墓碑是這張牌本身的（不是特性）
  rift: { name: '裂碑', shape: 'line', fx: ['stone'], dmg: 18, dz: 46, range: 260, width: 20, dur: 0.46, hitAt: 0.14, cancel: 0.5, cd: 0.2, hitStop: 0.05, tr: [], feel: '地上裂一條線，盡頭冒出墓碑' },
  bash: { name: '盾擊', shape: 'fan', dmg: 30, dz: 59, range: 72, arc: 1.9, dur: 0.34, hitAt: 0.1, cancel: 0.5, stun: 0.45, kb: 260, breakShield: 1, hitStop: 0.06, tr: [], feel: '破盾、打暈' },
  shove: { name: '盾推', shape: 'fan', dmg: 14, dz: 72, range: 92, arc: 2.4, dur: 0.4, hitAt: 0.14, cancel: 0.55, breakShield: 1, hitStop: 0.06, heavy: 1, tr: ['knock'], feel: '把一排推開' },
  charge: { name: '盾衝', mode: 'lunge', shape: 'fan', dmg: 14, dz: 52, range: 76, arc: 1.9, dur: 0.36, hitAt: 0.16, cancel: 0.5, stun: 0.3, kb: 120, breakShield: 1, hitStop: 0.06, tr: [], feel: '衝上去頂人・無敵' },
  wall: { name: '鐵壁', shape: 'fan', dmg: 11, dz: 29, range: 76, arc: 2.0, dur: 0.32, hitAt: 0.1, cancel: 0.45, kb: 80, hitStop: 0.05, tr: ['plate'], feel: '邊打邊加護甲' },
  crush: { name: '盾砸', shape: 'fan', dmg: 12, dz: 50, range: 80, arc: 1.8, dur: 0.44, hitAt: 0.16, cancel: 0.55, cd: 0, kb: 200, breakShield: 1, hitStop: 0.09, heavy: 1, tr: ['slam'], feel: '用掉護甲砸更痛' },
  call: { name: '號令', shape: 'fan', dmg: 11, dz: 29, range: 90, arc: 2.4, dur: 0.32, hitAt: 0.1, cancel: 0.45, kb: 80, hitStop: 0.05, tr: ['rally'], feel: '給旁邊的隊友連擊' },
  loadbash: { name: '蓄力盾', shape: 'fan', dmg: 12, dz: 29, range: 76, arc: 1.9, dur: 0.34, hitAt: 0.1, cancel: 0.45, kb: 80, hitStop: 0.05, tr: ['load'], feel: '存起來，下一次衝撞衝更遠、震更大' },
  chasebash: { name: '追身盾', shape: 'fan', dmg: 14, dz: 29, range: 80, arc: 2.0, dur: 0.36, hitAt: 0.1, cancel: 0.45, kb: 120, hitStop: 0.06, tr: ['chase'], feel: '衝刺完自動撞一下' },
  spinshield: { name: '盾旋', shape: 'ring', dmg: 12, dz: 36, range: 96, dur: 0.4, hitAt: 0.14, cancel: 0.55, kb: 120, hitStop: 0.05, tr: ['parry'], feel: '被圍住時擋一下再掃開' },
  // 掘墓人
  dig: { name: '鏟擊', shape: 'fan', dmg: 22, dz: 20, range: 84, arc: 1.9, dur: 0.42, hitAt: 0.13, cancel: 0.31, kb: 30, hitStop: 0.045, tr: [], feel: '基本' },
  spade: { name: '重鏟', shape: 'circle', dmg: 40, dz: 117, vuln: 3, reach: 70, range: 52, dur: 0.62, hitAt: 0.22, cancel: 0.48, cd: 0.42, hitStop: 0.09, heavy: 1, tr: ['knock'], feel: '往前砸一下，把怪推開' },
  dirt: { name: '甩土', shape: 'line', dmg: 20, dz: 37, range: 200, width: 24, dur: 0.48, hitAt: 0.14, cancel: 0.36, hitStop: 0.03, tr: ['stun'], feel: '甩一道土，打斷怪正要出的招' },
  stomp: { name: '頓鏟', shape: 'ring', dmg: 22, dz: 53, range: 110, dur: 0.56, hitAt: 0.2, cancel: 0.45, kb: 60, hitStop: 0.05, tr: ['knock'], feel: '鏟子往地上一頓，推開身邊的怪' },
  trench: { name: '掘溝', shape: 'line', dmg: 25, dz: 44, range: 170, width: 26, dur: 0.53, hitAt: 0.17, cancel: 0.42, hitStop: 0.04, tr: ['pull'], feel: '把一排怪拉過來，好鏟' },
  dspade: { name: '連鏟', shape: 'fan', dmg: 16, dz: 23, range: 84, arc: 1.9, dur: 0.45, hitAt: 0.11, cancel: 0.36, hitStop: 0.03, tr: ['twice'], feel: '一張牌鏟兩下' },
  lspade: { name: '蓄勢鏟', shape: 'fan', dmg: 19, dz: 20, range: 84, arc: 1.9, dur: 0.42, hitAt: 0.13, cancel: 0.31, kb: 30, hitStop: 0.04, tr: ['load'], feel: '存起來，下一次鏟起卡更久、鏟更遠' },
  cspade: { name: '追身鏟', shape: 'fan', dmg: 25, dz: 22, range: 88, arc: 2.0, dur: 0.45, hitAt: 0.13, cancel: 0.34, kb: 40, hitStop: 0.05, tr: ['chase'], feel: '衝刺完自動鏟一下' },
  swing: { name: '掄擊', shape: 'fan', fx: ['swing'], dmg: 25, dz: 29, range: 84, arc: 1.9, dur: 0.56, hitAt: 0.2, cancel: 0.45, kb: 60, hitStop: 0.06, tr: [], feel: '鏟上有怪：拿牠掄一圈，怪越大掃越遠' },
  smash: { name: '砸地', shape: 'circle', fx: ['smash'], dmg: 38, dz: 111, vuln: 2, reach: 80, range: 64, dur: 0.64, hitAt: 0.25, cancel: 0.53, cd: 0.42, hitStop: 0.09, heavy: 1, tr: ['stun'], feel: '鏟子上有怪：把牠往前砸下去' },
  pitdig: { name: '掘坑', shape: 'fan', fx: ['pit'], pit: 1, dmg: 22, dz: 23, range: 84, arc: 1.9, dur: 0.5, hitAt: 0.17, cancel: 0.36, hitStop: 0.03, tr: [], feel: '前面挖一個坑：把怪推進去就埋住' },
  pitline: { name: '陷坑', shape: 'line', fx: ['pit'], pit: 3, dmg: 16, dz: 33, range: 220, width: 22, dur: 0.62, hitAt: 0.2, cancel: 0.5, cd: 0, hitStop: 0.03, tr: [], feel: '沿路挖三個坑' },
};

// ---------- 牌自己的效果（不是特性；行為在 sim.js 的 CARD_FX，同一個名字）：說明 ----------
const CARD_OWN = {
  swing: { text: () => '鏟上有怪：拿牠掄一圈，牠也受傷' },
  smash: { text: () => '鏟上有怪：砸在圈中間' },
  pit: { text: d => `${d.pit > 1 ? `沿路挖 ${d.pit} 個坑` : '挖一個坑'}，留 ${K.pitLife} 秒、最多 ${K.pitMax} 個；怪推進坑埋住 ${K.buryT} 秒，王只會變慢` },
  stone: { text: () => `盡頭立墓碑 ${K.stoneLife} 秒、最多 ${K.stoneMax} 塊：擋怪擋子彈，衝撞撞碑震一圈` },
};

// ---------- 一張牌的招式資料（照形狀＋特性算，快取） ----------
//   牌 c = { u 編號, id 種類, tr 特性, rc 特別配方, fu 融進來的副牌 [{ id, tr }]（招式代號 c編號+第幾段） }
const defCache = new Map();
const hasFx = (d, f) => !!d && !!d.fx && d.fx.includes(f);
//   ch：誰的牌（CFG.CHAR 的 dmg × 這張顏色的 col 乘傷害和毒；cm 只記角色倍率，蓄爆用）；沒給＝×1（圖鑑、還沒選角）
const CHAR_DMG_KEYS = ['dmg', 'poison'];
function cardDef(c, ch) {
  const cm = charDmg(ch), mul = cm * colDmg(ch, c.id), own = (CHARS[ch] && CHARS[ch].cardFx) || [], ck = c.id + '|' + c.tr.join(',') + '|' + mul + '|' + own.join();
  if (defCache.has(ck)) return defCache.get(ck);
  const d = JSON.parse(JSON.stringify(CARDS[c.id]));
  delete d.feel; delete d.name;
  Object.assign(d, SHAPES[d.shape].fix);
  d.tr = c.tr.slice(); d.parts = [];
  d.fx = [...new Set([d.mode, ...(d.fx || []), ...c.tr, ...own].filter(Boolean))];   // own：這個角色每張牌都有的（chars.js cardFx）。效果名單：sim.js 的 CARD_FX 照名字跑（牌的底層）
  if (d.mode) MODES[d.mode].mod(d);   // 出招方式先算（三段的後兩下照特性改完之前的傷害，下面的特性再各自改）
  for (const t of c.tr) if (TRAITS[t] && TRAITS[t].mod) TRAITS[t].mod(d);
  // 打中後的那幾段一打中就排進 p.later（stepPlayer），接下一張、衝刺都不會吃掉
  for (const t of c.tr) if (TRAITS[t] && TRAITS[t].part) TRAITS[t].part(d);
  { const segs = [d, ...d.parts]; for (const x of segs) x.dz = (CARDS[c.id].dz || 0) / segs.length; }   // 王的暈條：一張牌的數字分給每一段
  if (cm !== 1) d.cm = cm;
  if (mul !== 1) { for (const x of [d, ...d.parts]) for (const f of CHAR_DMG_KEYS) if (x[f]) x[f] = Math.round(x[f] * mul); }
  defCache.set(ck, d);
  return d;
}
// 收尾（遺物）：範圍變大
const bigDef = d => Object.assign({}, d, { range: Math.round(d.range * K.big), r: d.r ? Math.round(d.r * K.big) : d.r, big: 1 });
// 重箭（特性）：一招的最後一下傷害加倍、擊退
// 蓄力（出招方式）：蓄了幾格（0～4）傷害、範圍跟著變大；3 格以上算重擊。王的暈條照同樣的比例：蓄滿才給整張牌的數字
const holdDef = (d, n) => n ? Object.assign({}, d, { dmg: Math.round(d.dmg * (1 + K.holdMul * n / 4)), range: Math.round(d.range * (1 + K.holdRange * n / 4)), r: d.r ? Math.round(d.r * (1 + K.holdRange * n / 4)) : d.r, heavy: n >= 3 ? 1 : d.heavy, held: n }, d.dz ? { dz: d.dz * (1 + K.holdMul * n / 4) / (1 + K.holdMul) } : null) : d.dz && hasFx(d, 'hold') ? Object.assign({}, d, { dz: d.dz / (1 + K.holdMul) }) : d;
// 先手（特性）：一招的第一下出手快一倍
const leadDef = d => Object.assign({}, d, { dur: d.dur * K.lead, hitAt: d.hitAt * K.lead, cancel: d.cancel * K.lead, fast: 1 });
// 架勢反擊：被打到之後的那一刀
const counterDef = d => Object.assign({}, d, { dmg: Math.round(d.dmg * K.counterMul), heavy: 1, countered: 1 });
// 翻滾完的箭：變粗、推開（分裂箭：每道再分三道）
const rolledDef = (d, rb) => Object.assign({}, d, { width: Math.round(d.width * rb.big), kb: Math.max(d.kb || 0, rb.kb), stun: Math.max(d.stun || 0, rb.kbStun), heavy: 1, dzR: rb.dz },
  rb.split ? { dirs: (d.dirs || [0]).flatMap(o => [o - rb.split, o, o + rb.split]) } : null);
// 齊射：搭著 n 支 → 每道箭再多 n 道，散開
// 掄擊：拿鏟子上的怪掄一圈，n＝那隻的大小級數
const swingDef = (d, n) => Object.assign({}, d, { shape: 'ring', arc: Math.PI * 2, range: d.range + 2 * n * K.swingStep, swung: n });
const volleyDef = (d, n) => Object.assign({}, d, { dirs: (d.dirs || [0]).flatMap(o => Array.from({ length: n + 1 }, (_, i) => o + (i - n / 2) * K.volleySpread)), nocked: n });
const heavyDef = d => Object.assign({}, d, { dmg: Math.round(d.dmg * K.heavyMul), kb: Math.max(d.kb || 0, K.kb), stun: Math.max(d.stun || 0, K.kbStun), heavy: 1 });

// 這個人牌組裡的某一張
const deckOf = slot => (Array.isArray(slot) ? slot : (Run.decks && Run.decks[slot]) || []);   // slot 也可以直接給一副牌（還沒開局：選角畫面的起始牌組）
const cardOwner = p => p.char || (Run.chars && Run.chars[p.slot]);   // 牌是哪個角色的（電腦估牌組的 { slot } 沒有 char）
const findCard = (slot, u) => deckOf(slot).find(c => c.u === u) || null;
const baseCard = id => ({ u: 0, id, tr: CARDS[id].tr.slice() });

// 招式代號 → 招式資料（自己電腦和房主用同一個算法）
const KEY_RE = /^c(\d+)(?:\.p(\d+))?(?:~([0-4]))?([!*^%&+]*)(?:#(\d))?(\.q)?$/;   // ~ 蓄力幾格；! 收尾、* 重箭、^ 先手、% 架勢反擊、& 翻滾完的箭、+ 那次翻滾帶黃；#n 齊射時搭著幾支、掄擊時鏟子上那隻多大；.q 裂地（強化）炸的那一下
// 右鍵的代號：rmb#蓄了幾層=顏色<哪一次收尾>；房主看那個收尾真的放過才給顏色（p.finH）
const RMB_KEY = /^rmb(?:#(\d))?(?:=([RBY])(\d+))?$/, rmbColOk = (p, c, id) => (c && (!p.finH || (p.finH[id] && p.finH[id].on && p.finH[id].c === c)) ? c : '');
function moveDef(p, key) {
  if (!p || typeof key !== 'string') return null;
  if (key[0] === 'f') return finMoveDef(p, key);
  if (key[0] === 'd') return duoDef(p, key);
  if (key[0] === 'e' || key[0] === 's') return altDef(p, key);   // 新打法（alt.js）：影子、站定的那一箭
  const rk = RMB_KEY.exec(key);
  if (rk) { const n = +(rk[1] || 0); return n <= K.loadMax ? rmbDef(p, n, rmbColOk(p, rk[2], rk[3])) : null; }
  const m = KEY_RE.exec(key);
  if (!m) return null;
  const c = findCard(p.slot, +m[1]);
  if (!c) return null;
  let d = boostDef(aaDef(cardDef(c, cardOwner(p)), p.slot, c.u), boostsOf(p.slot, c.u)); if (hasRelic(p.slot, 'blind')) d = blindDef(d);
  const Q = x => (m[6] == null ? x : x && x.bst && x.bst.quake ? quakeDef(x) : null);
  if (m[2] != null) return Q(d.parts[+m[2]] || null);
  let out = d;
  if (m[3] != null) out = holdDef(out, +m[3]);
  if (m[4].includes('^')) { if (!hasFx(d, 'lead')) return null; out = leadDef(out); }
  if (m[4].includes('%')) out = counterDef(out);
  if (m[4].includes('*')) out = heavyDef(out);
  if (m[4].includes('!')) out = bigDef(out);
  const amp = (m[4].match(/&/g) || []).length;   // 翻滾完的箭：& 的個數－1＝那次翻滾用掉幾層蓄右鍵
  if (amp) { const rb = rmbDef(p, Math.min(K.loadMax, amp - 1), m[4].includes('+') && (!p.finH || Object.values(p.finH).some(h => h.on && h.c === 'Y')) ? 'Y' : ''); if (!rb.keep || !d.shot) return null; out = rolledDef(out, rb); }
  if (m[5] != null) {
    const n = +m[5];
    if (hasFx(d, 'volley') && n >= 1 && n <= K.nockMax) out = volleyDef(out, n);
    else if (hasFx(d, 'swing') && n >= 1) out = swingDef(out, n);
    else return null;
  }
  return Q(out);
}

// ---------- 說明（從數字產生） ----------
// 只有多人才有用的牌（team：給隊友的；帶 team 特性＝接力）：單人（一局只有一個人）不出現在拿牌、商店、獎勵
const soloRun = () => Run.order.length === 1;
const teamCard = id => !!(CARDS[id].team || CARDS[id].tr.some(t => TRAITS[t] && TRAITS[t].team));
const cardName = c => CARDS[c.id].name;
const traitNames = c => c.tr.map(t => TRAITS[t].name);
// 照順序讀就是這一刀：打哪裡、多痛 → 上什麼狀態 → 這張自己的效果 → 怎麼出 → 特性 → 出完要多等
function cardText(c, ch) {
  const d = cardDef(c, ch), S = CFG.STATUS, out = hasFx(d, 'nock') ? [] : [`${SHAPES[d.shape].text(d)}・傷害 ${d.dmg}`];
  if (d.vuln && !c.tr.includes('vuln')) out.push(`易傷 ${d.vuln} 秒（${VULN_SAY}）`);   // 特性給的易傷，特性那條會寫
  if (d.poison) out.push(`中毒 +${d.poison}`);
  if (d.shock) out.push(`帶電 ${d.shock} 秒，受傷分 ${Math.round(S.shock.share * 100)}% 給身邊帶電的`);
  if (d.chill) out.push(`冰冷 +${d.chill}，每層慢 ${Math.round(S.chill.slow * 100)}%，${S.chill.max} 層凍住 ${S.chill.freeze} 秒`);
  if (d.weak) out.push(`虛弱 ${d.weak} 秒`);
  if (d.breakShield) out.push(`破盾暈 ${stunT(d.stun || 1)} 秒，${firmText()}`);
  for (const f of CARDS[c.id].fx || []) out.push(CARD_OWN[f].text(d));
  if (d.mode) out.push(`${MODES[d.mode].name}：${MODES[d.mode].text(d)}`);
  for (const t of c.tr) out.push(`${TRAITS[t].name}：${TRAITS[t].text(d)}`);
  if (d.cd) out.push(`出完等 ${d.cd} 秒`);
  return out.join('；');
}

// ---------- 牌堆（自己電腦） ----------
//   p.pile = [{ u, last, first, i, n }]：照左鍵排的順序一張一張翻，翻完一輪接回第一張（每輪最後一張標 last，收尾用）；換房間、清完房間、倒地回到第一張（stepPlayer）
//   左鍵排的招式改了：從第一張重新開始（自己排的順序才對得上）
function fillPile(p, n) {
  const deck = deckOf(p.slot), sig = deck.map(c => c.u).join();
  if (p.pileSig !== sig) { resetPile(p); p.pileSig = sig; }
  if (!deck.length) return;
  while (p.pile.length < n) {
    const L = deck.map(c => ({ u: c.u, last: false, first: false }));
    if (hasRelic(p.slot, 'twin')) L.splice(1, 0, { u: L[0].u, last: false, first: false });
    L[L.length - 1].last = true; L[0].first = true;
    p.lapN = (p.lapN || 0) + 1;   // 第幾輪（雙色收尾：同一輪才算）
    L.forEach((x, i) => { x.i = i; x.n = L.length; x.lap = p.lapN; });   // 這一輪的第幾張、一輪幾張（畫面用；雙起手會比牌組長）
    p.pile.push(...L);
  }
}
// 從第一張重新開始（換房間、清完、倒地、改了牌組、歸位）
function resetPile(p, why) { p.pile = []; p.owe = 0; finDrop(p, why); duoClear(p); }   // why：正在打的那串斷了要寫的原因（不給就不寫）
const takeTop = p => p.pile.shift();
// 接下來的幾招（預覽用、出招用）：[{ card 打出去的那張, key, big 收尾, hv 重箭, ld 先手, last 一輪的最後一張, link 打完馬上出下一招（下一張沒換色） }]
function peekCards(p, n) {
  fillPile(p, n);
  const out = [], L = deckOf(p.slot), LK = finLinks(L), R = rowRule(p.slot), light = hasRelic(p.slot, 'light') ? 1 : 0;
  if (light && L.length) { const f = CARD_COL[L[0].id], e = L.filter(c => CARD_COL[c.id]).pop(); LK[L[L.length - 1].u] = !f || !e || f === CARD_COL[e.id]; }   // 輕裝（遺物）：一輪打完不停，照下一輪第一張有沒有換色
  for (const x of p.pile) {
    if (out.length >= n) break;
    const c = findCard(p.slot, x.u);
    if (!c) { out.push({ card: null, key: null, last: x.last }); continue; }
    const def = cardDef(c), ld = hasFx(def, 'lead'), hv = hasFx(def, 'heavyshot') && runEnd(L, c, R), big = x.last && hasRelic(p.slot, 'finale');
    const key = 'c' + c.u + (ld ? '^' : '') + (hv ? '*' : '') + (big ? '!' : '');
    out.push({ card: c, key, big, hv, ld, last: x.last, lap: x.lap, light, link: (!x.last || !!light) && !!LK[x.u] });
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
// 整副牌打一輪的單體每秒（電腦排牌、tests/value.js 用）：每招 打中＋喘（蓄力 ×2 多 1 秒、易傷 ×1.5）、冷卻、換色多停；
//   搭箭存的箭給下一張齊射。跑兩輪算第二輪（上一輪剩的箭會帶過來）。沒算連擊、遺物
// 這一招打完停多久：同一串、基本牌不停；換色停 gap；一輪打完停 FINISH.lap（只打一張、一直重複的每下都要付）
const stopAfter = nx => (nx.link ? 0 : nx.last && !nx.light ? CFG.FINISH.lap : powOn('king') ? 0 : CFG.BOOST.gap);
//   hitsOf(招式資料)：打一群時這一下打到幾隻（電腦排牌用，tests/build.js）；有給就多算一個 dps4
function deckLap(slot, hitsOf) {
  const q = { slot, pile: [] }, many = B => (B ? (1 + B.quake) * (1 + B.pull * CFG.BOOST.est.pull) : 1), out = { dmg: 0, dmg4: 0, t: 0, n: 0, cards: 0, fin: 0, combos: [] };
  const U0 = CFG.FINISH.thick, thick = hasRelic(slot, 'thick');   // 厚葬：收尾放兩次
  let nock = 0, run = null, prev = null, flow = 0, lastC = ''; const pp = finPoison(playerBySlot(slot));
  for (let lap = 0, k = 0; lap < 2 && k < 400; k++) {
    const nx = drawCard(q);
    if (!nx) break;
    const d = nx.key && moveDef(q, nx.key);
    let dmg = 0, dmg4 = 0, one = 0, pois = 0, t = stopAfter(nx);
    if (d) {
      const hold = d.mode === 'hold', mul = (hold ? 1 + K.holdMul : 1) * (d.vuln ? CFG.STATUS.vuln.mul : 1);
      t += d.cancel * (1 - flow) + (hold ? K.holdT : 0) + (d.cd || 0); flow = (d.bst && d.bst.flow) || 0;
      if (hasFx(d, 'nock')) nock = Math.min(K.nockMax, nock + 1);
      else {
        let m = mul;
        if (hasFx(d, 'volley') && nock) { m *= 1 + K.volleyHit * nock; nock = 0; }
        for (const x of [d, ...(d.parts || [])]) { const v = (x.dmg > 0 ? x.dmg : 0) * m; one += v + (x.poison ? x.poison * pp : 0); pois += x.poison || 0; dmg += v * (d.bst ? boostEst(d.bst) : 1) + (x.poison ? x.poison * 3 : 0); if (hitsOf) dmg4 += (v * many(d.bst) + (x.poison ? x.poison * 3 : 0)) * hitsOf(x, d); }
        if (d.bst && d.bst.fly) { dmg += d.dmg * d.bst.fly * CFG.BOOST.est.fly; dmg4 += d.dmg * d.bst.fly * CFG.BOOST.est.fly; }
      }
    }
    const sp = nx.card && finSpot(slot, nx.card.u);   // 收尾：這串單體傷害加總 × 比例，吃到最後一張的強化
    if (sp) {
      if (!sp.i || !run) run = { sum: 0, pois: 0, arm: 0 };
      run.sum += one; run.pois += pois; run.arm += (hasFx(d, 'plate') ? K.plateArm : 0) + ((d.bst && d.bst.guard) || 0);
      const J = prev && prev.c !== sp.run.c ? prev.run : null, J2 = J && prev.was;   // J2：三色大招的第一串
      let F = sp.last && finDef(slot, cardOwner(q), nx.card.u, run, 0, J, J2); if (F && hasFx(F, 'hold')) F = finDef(slot, cardOwner(q), nx.card.u, run, 4, J, J2);   // 集氣算按滿
      if (F && hasRelic(slot, 'candle')) { candleMul(F, candleK(lastC, F.fin), cardOwner(q)); lastC = F.fin; }   // 雙色燭
      const U = CFG.FINISH.duo, P = F && prev && prev.c !== F.fin ? prev : null, TK = thick ? 1 + U0.part : 1, hf = (x, d) => hitsOf(x, d, P && P.c === 'Y' ? U.pull : 0);   // 雙色：前紅多一記、前藍估成收尾的幾成、前黃先把旁邊的拉近
      if (P) { if (P.c === 'R') { const v = P.dmg * U.part + P.pois * U.part * 3; dmg += v; if (hitsOf) dmg4 += v * hitsOf({ shape: 'ring', arc: RING, range: U.r }, { fin: 'R' }); if (F.ret) t += U.at; } else { t += U.t; if (P.c === 'B') { dmg += F.dmg * U.est; dmg4 += F.dmg * U.est; } } }
      if (F) prev = { c: F.fin, run, dmg: F.dmg, pois: F.poison || 0, was: J };
      if (F) { const v = (F.dmg * (1 + F.parts.length * CFG.BOOST.again) * boostEst(F.bst) + (F.poison || 0) * 3) * TK; dmg += v; if (hitsOf) dmg4 += TK * (F.dmg * (1 + F.parts.length * CFG.BOOST.again) * many(F.bst) + (F.poison || 0) * 3) * hf(F, F); out.fin += lap ? v : 0; t += F.cancel * (thick ? 2 : 1) + (hasFx(F, 'hold') || hasFx(F, 'stance') ? CARD_FX[prepFx(F)].prep.dur(F) : 0) + (F.ret ? CFG.FINISH.kit.ret : 0); }
    }
    if (lap === 1) { out.dmg += dmg; out.dmg4 += dmg4; out.t += t; out.n++; out.cards++; out.combos.push([{ key: nx.key }]); }
    if (nx.last) { lap++; prev = null; }
  }
  out.dps = out.t > 0 ? out.dmg / out.t : 0; out.dps4 = out.t > 0 ? out.dmg4 / out.t : 0;
  return out;
}
// 招式牌＋強化牌：一下的傷害照強化估幾倍（裂地多炸一次；變大、吸引當多打到幾隻，數字是估的，只拿來比排法）
const boostEst = B => (1 + B.exec * CFG.BOOST.est.exec) * (1 + B.drain * CFG.BOOST.est.drain) * (1 + B.trip * CFG.BOOST.est.trip) * (1 + B.quake) * (1 + CFG.BOOST.est.big * B.big) * (1 + B.pull * CFG.BOOST.est.pull);
// 跳過下一張（閃身）
function skipCard(p) { fillPile(p, 1); finSkip(p); takeTop(p); }

// ---------- 招式牌＋強化牌（規則：docs/設計方向.md） ----------
//   Run.rows[slot] = { left 左鍵排, right 右鍵排（只存強化，右鍵卡固定在最前面）, bag 備用區, cap 強化格幾格, max 左鍵最多幾張招式（輕裝才有） }
//   招式牌＝makeCard 的牌；強化牌 { u, k: 'b', id, lv 1～3 }。左鍵排裡緊跟在一張招式後面的強化＝插在那張招式上（每張最多 CFG.BOOST.eat 張）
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
  vuln: { name: '破甲', v: [2, 4, 6], max: 1, l: v => `打中上易傷 ${v} 秒（${VULN_SAY}）`, r: v => `撞到的都上易傷 ${v} 秒（${VULN_SAY}）`, rb: v => `右鍵打中的上易傷 ${v} 秒（${VULN_SAY}）` },
  guard: { name: '護身', v: [3, 5, 8], l: v => `每次出手打中 +${v} 護甲`, r: v => `鏟起時 +${v} 護甲`, rb: v => `右鍵時 +${v} 護甲` },
  // 地窖掀開才抽得到（lock；做什麼在 cellar.js）
  exec: { name: '補刀', lock: 1, v: [0.4, 0.7, 1], l: v => `打血剩 ${pctN(CFG.CELLAR.exec)} 以下的怪，傷害 +${pctN(v)}`, r: v => `打血剩 ${pctN(CFG.CELLAR.exec)} 以下的怪，右鍵傷害 +${pctN(v)}`, rb: v => `打血剩 ${pctN(CFG.CELLAR.exec)} 以下的怪，右鍵傷害 +${pctN(v)}` },
  drain: { name: '汲取', lock: 1, v: [2, 3, 4], l: v => `打死一隻回 ${v} 血，一間最多 ${CFG.CELLAR.drainMax}`, r: v => `右鍵打死一隻回 ${v} 血，一間最多 ${CFG.CELLAR.drainMax}`, rb: v => `右鍵打死一隻回 ${v} 血，一間最多 ${CFG.CELLAR.drainMax}` },
  trip: { name: '絆腳', lock: 1, v: [0.3, 0.4, 0.5], max: 1, l: v => `打中的怪慢 ${pctN(v)}，${CFG.CELLAR.trip.t} 秒；精英、王減半`, r: v => `右鍵打中的怪慢 ${pctN(v)}，${CFG.CELLAR.trip.t} 秒；精英、王減半`, rb: v => `右鍵打中的怪慢 ${pctN(v)}，${CFG.CELLAR.trip.t} 秒；精英、王減半` },
  flow: { name: '順手', lock: 1, v: [0.2, 0.3, 0.4], cap: 0.6, l: v => `這招之後，下一招出手快 ${pctN(v)}`, r: v => `按右鍵後，下一招出手快 ${pctN(v)}`, rb: v => `按右鍵後，下一招出手快 ${pctN(v)}` },
};
const BOOST_LV = 3;
// 右鍵的說明：鏟起照落地寫（r），引爆另一份（RMB_POP），其他右鍵照右鍵結束的地方寫（rb，CFG.BOOST.burst）
const RMB_POP = {   // 祕術師：照引爆打的傷害算（sim.js popAll），沒寫的同 rb
  again: v => `中毒的怪再炸 ${v} 次，每次 ${pctN(CFG.BOOST.pop.again)} 引爆傷害`, big: v => `引爆範圍 +${pctN(v)}`, quake: v => `${CFG.BOOST.pop.quakeT} 秒後中毒的怪再炸 ${pctN(v)} 引爆傷害`,
  pull: v => `引爆前先把怪拉過來，連範圍外 ${v} 內的`, fly: v => `引爆把中毒的怪炸飛，撞到受 ${pctN(v)} 引爆傷害`, vuln: v => `引爆到的上易傷 ${v} 秒（${VULN_SAY}）`, guard: v => `引爆時 +${v} 護甲`,
};
const boostRV = (id, ch) => (CHARS[ch] && CHARS[ch].rmb.kind === 'detonate' && CFG.BOOST.pop.v[id]) || BOOSTS[id].rv || BOOSTS[id].v;   // 插在右鍵上每一級的數字
const boostRText = (id, v, ch) => { const k = CHARS[ch] && CHARS[ch].rmb.kind; return ((k === 'detonate' && RMB_POP[id]) || (k === 'scoop' ? BOOSTS[id].r : BOOSTS[id].rb))(v); };
const isBoost = c => c.k === 'b';
const makeBoost = (id, lv) => ({ u: Run.uid++, k: 'b', id, lv: lv || 1 });
// 開局（房主做，跟著 Run.rows 同步）：只有一張基本牌，第二張進第一間再選（floor.js addFirstOffer）
const startRows = ch => ({ left: [makeCard(CHARS[ch].basic)], right: [], bag: [], cap: CFG.BOOST.cells });
const syncDeck = slot => { Run.decks[slot] = Run.rows[slot].left.filter(c => !isBoost(c)); };
// 右鍵升級每個給右鍵排一格專用的：先用專用格，多的才佔共用的
const cellsUsed = (rw, ups) => rw.left.filter(isBoost).length + Math.max(0, rw.right.length - ups);
// 一排切成一組一組：[{ m 招式, b: [插在上面的強化] }]；最前面沒有招式的強化放 m: null
function finGroups(L) { const G = []; for (const c of L) { if (!isBoost(c)) G.push({ m: c, b: [] }); else { if (!G.length) G.push({ m: null, b: [] }); G[G.length - 1].b.push(c); } } return G; }
const finFlat = G => G.flatMap(g => (g.m ? [g.m] : []).concat(g.b));
// 誰吃到誰（ups：右鍵升級幾個）：eat[招式]＝吃到的強化（右鍵卡的編號是 'rmb'）、to[強化]＝給了哪張、why[強化]＝沒被吃到：'full' 已滿、'loose' 前面沒有招式
function eatOf(rw, ups = 0) {
  const B = CFG.BOOST, eat = {}, to = {}, why = {};
  for (const [u, L, max] of [...finGroups(rw.left).map(g => [g.m && g.m.u, g.b, B.eat]), ['rmb', rw.right, Math.min(B.eatRmb, B.eat + ups)]]) {
    if (u == null) { for (const c of L) why[c.u] = 'loose'; continue; }
    eat[u] = L.slice(0, max).map(c => c.u);
    L.forEach((c, i) => { if (i < max) to[c.u] = [u]; else why[c.u] = 'full'; });
  }
  return { eat, to, why };
}
// 一串強化疊起來的數字：{ 強化: 數字 }（沒有的是 0）
function boostSum(list, ch) {   // ch：插在右鍵上，給角色
  const o = {};
  for (const [id, b] of Object.entries(BOOSTS)) {
    const v = list.filter(c => c.id === id).map(c => (ch ? boostRV(id, ch) : b.v)[c.lv - 1]), x = b.max ? Math.max(0, ...v) : v.reduce((a, n) => a + n, 0);
    o[id] = b.cap ? Math.min(b.cap, x) : x;
  }
  return o;
}
// 這個人的一招（招式編號，或 'rmb'）現在吃到的數字
function boostsOf(slot, u, u2) {   // u2：雙色的第二個收尾也吃前一串最後一張的
  const rw = Run.rows[slot], E = eatOf(rw, upsOf(slot).length).eat, ids = (E[u] || []).concat(u2 != null && E[u2] || []), all = [...rw.left, ...rw.right];
  return boostSum(ids.map(x => all.find(c => c.u === x)), u === 'rmb' && Run.chars[slot]);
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
// 蒙眼布（遺物）：左鍵每招的時間一起縮短（跟快手相乘）；收尾、右鍵不經過這裡
const blindDef = d => { const o = Object.assign({}, d, { parts: (d.parts || []).map(blindDef) }); for (const f of BOOST_TIME) if (d[f]) o[f] = d[f] / CFG.RELIC.blind; return o; };
function boostDef(d, fx) {
  const o = boostShape(d, fx), T = K.twiceAt * (1 - fx.fast), tw = (d.tr && d.tr.includes('twice') ? 1 : 0) + (d.aa === 1 ? 1 : 0);
  o.parts = (d.parts || []).map(x => boostShape(x, fx));
  for (let i = 1; i <= fx.again; i++) { const c = Object.assign({}, o, { dmg: Math.round(o.dmg * CFG.BOOST.again), dz: (o.dz || 0) * CFG.DAZE.again, at: T * (i + tw), hitAt: 0, parts: [], step: 0, parry: 0 }); delete c.tr; o.parts.push(c); }
  return o;
}
// 裂地炸的那一下：同一個範圍、只有傷害（不推、不暈、不上狀態、不再裂）
const quakeDef = d => Object.assign({}, d, { dmg: Math.round(d.dmg * d.bst.quake), dz: 0, dzR: 0, hitAt: 0, parts: [], fx: [], kb: 0, stun: 0, push: 0, wallDmg: 0, breakShield: 0, release: null, vuln: 0, weak: 0, poison: 0, shock: 0, chill: 0, hitStop: 0, quake: 1, bst: hitBst(d.bst), bk: 0 });
// 排牌：從現在的 rw 算出排完的樣子，不動原本的（房主照它改、畫面拿它預覽）；回傳 { rows } 或 { err: 'full' 強化格滿了｜'max' 招式排滿了（輕裝）｜'last' 左鍵排最後一張招式｜'no' 不能這樣放 }
const ROWS = ['left', 'right', 'bag'];
const seatOf = (rw, u) => { for (const z of ROWS) { const i = rw[z].findIndex(c => c.u === u); if (i >= 0) return { z, i, c: rw[z][i] }; } return null; };
//   place：強化 { u, on 插在哪張招式 } 或 { u, z, i }（左鍵排插在第 i 張前面那張招式上）；招式帶著插在上面的強化一起走，拿回備用區時強化也回去
//   swap：兩張都在左鍵排＝連強化一起換；跟備用區換＝強化留在原位給新的那張；merge {u, v}：u 併進 v、升一級
const ROW_OPS = {
  place(N, a, op) {
    const z = op.on != null ? 'left' : op.z; if (!ROWS.includes(z)) return false;
    if (isBoost(a.c)) {
      let on = N.left.findIndex(c => c.u === op.on) + 1; while (on && N.left[on] && isBoost(N.left[on])) on++;   // 排在已經插著的後面
      const at = op.on != null ? on : Number.isInteger(op.i) ? clamp(op.i, 0, N[z].length) : N[z].length;
      if (z === 'left' && (!at || (op.on != null && !N.left.some(c => c.u === op.on && !isBoost(c))) || !N.left.slice(0, at).some(c => !isBoost(c)))) return false;
      N[a.z].splice(a.i, 1); N[z].splice(a.z === z && at > a.i ? at - 1 : at, 0, a.c); return true;
    }
    if (z === 'right') return false;
    const G = finGroups(N.left), k = a.z === 'left' ? G.findIndex(g => g.m === a.c) : -1, g = k >= 0 ? G[k] : { m: a.c, b: [] };
    let at = G.length; if (Number.isInteger(op.i)) { let n = 0; at = 0; while (at < G.length && n < op.i) { n += 1 + G[at].b.length; at++; } }
    if (k >= 0) { G.splice(k, 1); if (at > k) at--; } else N.bag.splice(a.i, 1);
    if (z === 'bag') N.bag.push(g.m, ...g.b); else G.splice(at, 0, g);
    N.left = finFlat(G); return G.length ? true : 'last';
  },
  swap(N, a, op) {
    const b = seatOf(N, op.v); if (!b || a.c === b.c || isBoost(a.c) || isBoost(b.c)) return false;
    if (a.z === 'left' && b.z === 'left') { const G = finGroups(N.left), i = G.findIndex(g => g.m === a.c), j = G.findIndex(g => g.m === b.c); [G[i], G[j]] = [G[j], G[i]]; N.left = finFlat(G); } else { N[a.z][a.i] = b.c; N[b.z][b.i] = a.c; }
    return true;
  },
  merge(N, a, op) {
    const b = seatOf(N, op.v); if (!b || a.c === b.c || !isBoost(a.c) || !isBoost(b.c) || a.c.id !== b.c.id || a.c.lv !== b.c.lv || b.c.lv >= BOOST_LV) return false;
    N[a.z].splice(a.i, 1); b.c.lv++; return true;
  },
};
const finFull = rw => finGroups(rw.left).some(g => g.b.length > CFG.BOOST.eat);
function rowsAfter(rw, k, op, ups) {
  const N = Object.assign({}, rw); for (const z of ROWS) N[z] = rw[z].map(c => Object.assign({}, c));
  const a = seatOf(N, op.u), r = a && ROW_OPS[k](N, a, op);
  if (r !== true) return { err: r || 'no' };
  if (finFull(N)) return { err: 'full' };
  const cnt = r => r.left.filter(c => !isBoost(c)).length; if (rw.max && cnt(N) > rw.max && cnt(N) > cnt(rw)) return { err: 'max' };   // 輕裝（遺物）
  const n = cellsUsed(N, ups);
  return n > N.cap && n > cellsUsed(rw, ups) ? { err: 'full' } : { rows: N };
}
function rowOp(slot, k, op) {
  if (!Run.rows[slot]) return false;
  const r = rowsAfter(Run.rows[slot], k, op, upsOf(slot).length);
  if (!r.rows) return false;
  Run.rows[slot] = r.rows; syncDeck(slot);
  return true;
}
// 拿到一張牌：進備用區
const gainCard = (slot, c) => Run.rows[slot].bag.push(c);
