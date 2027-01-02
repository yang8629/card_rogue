// DECKSTRIKE · chars.js：角色表
//   每個角色：血量、速度、基本牌 basic（開局只有這張，進第一間再從紅藍黃選一張）、能拿到哪些牌 pool（牌在 cards.js 的 CARDS）、固定的右鍵 rmb
//   普攻（左鍵）＝牌組：每按一下翻一張；右鍵、衝刺固定，不吃牌組（想用的招要一直都在）
//   rmb 的欄位：cd 冷卻、dist 衝多遠、dur 多久、dmg 傷害、width 寬、r 範圍、per 每層多少、lock 定住幾秒；狀態：vuln 易傷秒數
//     back 打中後幾秒內可以再按一次衝回去；kb 推多大力、wallDmg／wallStun 被推去撞牆的傷害和暈、quakeR／quakeDmg／quakeStun 自己撞到牆震一圈；keep 滾完幾秒內的下一箭變強、big 變粗幾倍
//   passive：被動（跟著角色走，照搬 Cubeborn 的職業被動）；noSlow 出招時走路不減速、revive 救人速度倍率、reviveHp 救起來的血、
//     rush [秒, 倍率] 衝刺、突進斬後這麼多秒內出招加快、cdMul 右鍵冷卻倍率、hurtMul 受到傷害倍率、arc 盾擋多寬（沒寫照 shieldArc，換了 7 級特色也照它）；text 選角畫面寫的、lose 換 7 級特色會沒有的那幾樣（沒寫＝全部）；cardFx 這個角色每張左鍵牌都有的效果
//   brief：選角色列表上的一句話
//   ult：專屬大招（ult.js）；up 10 級變強的時候換掉的數字（r2 最後帶電的範圍、after 幾秒後再炸一次、auto 幾秒後自己引爆、follow 跟著滑鼠每秒走多遠、self 自己倒地也放、fly 小怪炸飛多遠）
//   流派只寫在 docs/開發規劃.md，不上畫面
'use strict';

// 選角名單分兩欄；sig：角色代表色（只在選角畫面用：站台的光、小標）
const CHAR_GROUPS = { melee: '近戰', ranged: '遠程' };
const CHARS = {
  blade: {
    name: '竊影者', hp: 114, speed: 260, look: 'blade', group: 'melee', sig: '#b48cff', brief: '快刀、帶電',
    role: '近戰雙短刀，出手快。帶電連鎖',
    basic: 'dagger',   // basic：基本牌，不當獎勵、不賣
    pool: ['dagger', 'zap', 'flurry', 'storm', 'thrust', 'whirl', 'toss', 'upper', 'stepcut', 'double', 'parry', 'arcslash', 'relay', 'pounce', 'swat', 'loadcut', 'chasecut'],
    rmb: { kind: 'dashslash', name: '突進斬', dz: 40, grow: ['dist', 'width'], cd: 5, dist: 250, dur: 0.16, dmg: 26, width: 46, shock: 2, back: 3 },
    rmbText: r => `突進 ${r.dist}・傷害 ${r.dmg}・帶電 ${r.shock} 秒・無敵；打中後 ${r.back} 秒內再按衝回原地・冷卻 ${r.cd} 秒`,
    ult: { name: '千刃', need: 9, at: 0.15, lock: 1.4, r: 260, n: 8, t: 1.2, k: 2.5, shock: 5, up: { n: 12, k: 3.25, r2: 400 } },
    passive: { rush: [1.5, 1.3], text: () => '衝刺、突進斬後 1.5 秒出招 +30%' },
  },
  alch: {
    name: '祕術師', hp: 110, speed: 235, look: 'alch', group: 'ranged', sig: '#8cf06a', brief: '佈毒引爆',
    role: '遠程毒瓶疊毒，右鍵引爆',
    basic: 'vial',
    pool: ['tridart', 'pushvial', 'vial', 'bigvial', 'knife', 'fog', 'primer', 'thickvial', 'dart', 'signal', 'toxmine', 'pullvial', 'plague', 'chaseknife'],
    // 引爆以自己為中心：遠程佈毒、近身收割（不能一直躲在遠處）
    rmb: { kind: 'detonate', name: '引爆', dz: 50, cd: 7, r: 190, per: 4, full: 10, fullMul: 2, cap: 15 },   // 引爆：每層 per 傷害，那隻身上 full 層以上 ×fullMul，最多算 cap 層；毒留著
    rmbText: r => `引爆自己周圍 ${r.r} 內的毒：每層 ${r.per} 傷害，滿 ${r.full} 層${r.fullMul === 2 ? '加倍' : ` ×${r.fullMul}`}，最多算 ${r.cap} 層；毒不會消失・冷卻 ${r.cd} 秒`,
    ult: { name: '瘟疫', need: 18, at: 0.35, lock: 0.5, r: 320, full: 15, more: 8, cd0: 1, pop: 3, up: { auto: 0.4, autoK: 0.5 } },
    passive: { cdMul: 0.9, text: () => '右鍵冷卻 −10%' },
  },
  guard: {
    name: '守墓騎士', hp: 145, speed: 228, look: 'guard', group: 'melee', sig: '#a8c0d8', brief: '擋了再反擊', shieldArc: 1.75,
    role: '近戰，擋住攻擊再反擊。右鍵衝撞，撞牆暈眩',
    basic: 'bash',
    pool: ['shieldslam', 'bash', 'shove', 'charge', 'spinshield', 'wall', 'crush', 'call', 'shieldup', 'maul', 'wrath', 'rift', 'loadbash', 'chasebash'],
    rmb: { kind: 'ram', name: '衝撞', dz: 175, grow: ['dist', 'quakeR'], cd: 6, dist: 300, dur: 0.34, dmg: 10, kb: 1500, push: 1, ignoreShield: 1, wallDmg: 30, wallStun: 1.5, quakeR: 140, quakeDmg: 20, quakeStun: 1 },
    rmbText: r => `舉盾衝 ${r.dist}，推怪 ${r.dmg} 傷害；怪撞牆 ${r.wallDmg} 傷害、暈 ${stunT(r.wallStun)} 秒，王直接受 ${r.wallDmg}；自己撞牆震一圈 ${r.quakeR}・傷害 ${r.quakeDmg}・暈 ${stunT(r.quakeStun)} 秒，墓碑撞碎・冷卻 ${r.cd} 秒`,
    ult: { name: '不動', need: 9, at: 0.25, lock: 3.35, walk: 1, wall: 3, r: 170, k: 1.5, per: 0.25, max: 3, up: { lock: 5.35, wall: 5, r: 220 } },
    passive: { arc: 2.4, text: () => '盾擋正面和兩側的子彈' },
  },
  // 盜墓遊俠（學 Cubeborn 的盜墓遊俠）：遠程直線；一輪的最後一張是重箭（學它的箭袋）
  gunner: {
    name: '盜墓遊俠', hp: 65, speed: 245, look: 'gunner', group: 'ranged', sig: '#8fd8ff', brief: '站得遠、血最少',
    role: '遠程射箭，安全但慢。冰箭緩速',
    basic: 'shot',
    pool: ['shot', 'aimshot', 'scatter', 'backshot', 'twinshot', 'pinshot', 'relayshot', 'bowcharge', 'quickdraw', 'nockcard', 'volley', 'frost', 'icicle', 'icebloom', 'frostring', 'icebreak', 'loadshot', 'chaseshot'],
    // 滾完的箭只加推力和粗細、不加穿盾：遠程不能靠翻滾變成又安全又痛
    rmb: { kind: 'roll', name: '翻滾', dz: 25, grow: ['dist', 'big'], cd: 4, dist: 130, dur: 0.2, keep: 3, big: 1.8, kb: 240, kbStun: 0.4 },
    rmbText: r => `翻滾 ${r.dist}・無敵；${r.keep} 秒內下一箭粗 ${r.big} 倍、擊退・冷卻 ${r.cd} 秒`,
    ult: { name: '箭雨', need: 22, at: 0.35, lock: 0.45, walk: 1, r: 180, n: 4, t: 2, k: 3.2, up: { n: 5, t: 2.5, k: 4, follow: 220 } },
    passive: { noSlow: 1, text: () => '出招不減速' },
  },
  // 驅魔神官：光球回血
  medic: {
    name: '驅魔神官', hp: 112, speed: 235, look: 'medic', group: 'melee', sig: '#ffe9a0', brief: '打怪掉光球回血',
    role: '近戰。打怪掉光球回血，右鍵吸球',
    basic: 'wrench',
    pool: ['holyray', 'halo', 'wrench', 'clamp', 'bigwrench', 'bind', 'callwr', 'scan', 'judge', 'ward', 'holybolt', 'smite', 'sanct', 'loadstaff'],
    rmb: { kind: 'repair', name: '祈禱', grow: ['pull', 'r'], cd: 5, pull: 320, r: 260, per: 1, solo: 3, lock: 0.5 },
    rmbText: r => `吸 ${r.pull} 內光球；每顆回 ${prayPer(r)} 血${W.players.length > 1 ? `，${r.r} 內的人平分` : ''}；定身 ${r.lock} 秒・沒光球放不出・冷卻 ${r.cd} 秒`,
    ult: { name: '復甦', need: 16, at: 0.4, lock: 0.6, r: 260, heal: 0.1, rise: 0.5, hp: 0.5, weak: 4, k: 1.5, up: { self: 1 } },
    passive: { revive: 1.25, reviveHp: 0.5, text: () => '打中怪就掉光球・救人 +25%・救起 50% 血', lose: () => '救人 +25%・救起 50% 血' },
    cardFx: ['orb'],   // 每張牌打中怪都掉光球（CARD_FX.orb）：算被動，但換了 7 級特色也留著
  },
  // 葬劍士：大劍，範圍大、出手慢；竊影者原本慢而重的那兩套（存連擊一刀打出去、蓄力）搬來這裡
  great: {
    name: '葬劍士', hp: 140, speed: 228, look: 'great', group: 'melee', sig: '#ff8a3d', brief: '大劍、蓄力重擊',
    role: '近戰大劍，範圍大、出手慢。存連擊、蓄力重擊',
    basic: 'slash',
    pool: ['groundcut', 'hookcut', 'windcut', 'slash', 'heavy', 'tricut', 'bigcharge', 'allin', 'quake', 'gload', 'gchase', 'gleap', 'gspin'],
    rmb: { kind: 'leap', name: '跳劈', dz: 175, grow: ['dist', 'quakeR'], cd: 6, dist: 260, dur: 0.42, quakeR: 110, quakeDmg: 24, quakeStun: 1 },
    rmbText: r => `跳到準星，最遠 ${Math.round(r.dist)}・無敵；落地震一圈 ${Math.round(r.quakeR)}・傷害 ${r.quakeDmg}・暈 ${stunT(r.quakeStun)} 秒・冷卻 ${r.cd} 秒`,
    ult: { name: '斷墓', need: 7, at: 0.8, lock: 1.1, len: 420, width: 120, k: 1.8, stun: 1.5, daze: 0.15, up: { after: 1, afterK: 1 } },
    passive: { chargeHurt: 0.7, text: () => '蓄力時受傷 −30%' },
  },
  // 掘墓人（學 Cubeborn 的掘墓人、鐵鏟）：右鍵把怪鏟起來卡在鏟子上，左鍵每一刀都打得到牠
  digger: {
    name: '掘墓人', hp: 145, speed: 232, look: 'digger', group: 'melee', sig: '#d09a64', brief: '鏟起怪來打',
    role: '近戰鐵鏟。右鍵鏟起怪，左鍵必中，再按右鍵拋出',
    basic: 'dig',
    pool: ['hookspade', 'dig', 'spade', 'dirt', 'stomp', 'trench', 'dspade', 'swing', 'smash', 'pitdig', 'pitline', 'lspade', 'cspade'],
    // hold 卡幾秒、reach 鏟得到多遠；拋出去：kb 推多大力、wallDmg／wallStun 撞到牆或別隻（兩隻都痛）；pryDmg 插在王身上再按右鍵撬一下、pinR 離王多遠就拔出來
    rmb: { kind: 'scoop', name: '鏟起', dz: 225, grow: ['hold', 'reach'], cd: 6, reach: 60, hold: 3, dmg: 8, kb: 1300, wallDmg: 30, wallStun: 1.2, pryDmg: 80, pinR: 150 },
    rmbText: r => `鏟起面前 ${Math.round(r.reach)} 內一隻怪，最多 ${+r.hold.toFixed(1)} 秒：擋子彈、左鍵必中；再按拋向準星，撞牆撞怪兩邊 ${r.wallDmg} 傷害、暈 ${stunT(r.wallStun)} 秒。王：鏟子插上，左鍵必中、再按撬 ${r.pryDmg}，離開 ${r.pinR} 拔出・冷卻 ${r.cd} 秒`,
    ult: { name: '大墳', need: 12, at: 0.4, lock: 0.55, r: 190, bury: 2, k: 2.5, daze: 0.15, up: { fly: 250, flyK: 0.5 } },
    passive: { holdHurt: 0.75, text: () => '鏟上有怪時受傷 −25%' },
  },
};
const CHAR_IDS = Object.keys(CHARS);
const charDmg = ch => (CFG.CHAR[ch] && CFG.CHAR[ch].dmg) || 1;
const colDmg = (ch, id) => { const T = CFG.CHAR[ch] && CFG.CHAR[ch].col; return ((T && T[CARD_COL[id]]) || 1) * (CARD_COL[id] ? CFG.CARD.moveMul : 1); };   // 這個角色這個顏色的牌再乘多少（全部招式牌還有 CARD.moveMul）
const charHp = ch => CHARS[ch].hp;
// 右鍵裡算毒的傷害的數字：照 charDmg 乘（跟毒的層數一起變）
const RMB_POISON = { detonate: ['per', 'more'] };   // per 引爆每層幾點（收尾算一層毒當幾點也看它，finish.js finPoison）；more 餘毒多的，只加在引爆（sim.js popDmg）

// 右鍵升級：升級的三選一偶爾出現；拿了就一直有、會疊上去（不會換掉舊的）。mod 改那個人的右鍵資料
const RMB_UPS = {
  backcut: { ch: 'blade', name: '回馬斬', text: r => `衝回時也砍，${r.dmg} 傷害、帶電`, mod(r) { r.backCut = 1; } },
  reap: { ch: 'blade', name: '收割', text: () => '突進斬殺怪，冷卻重置', mod(r) { r.reap = 1; } },
  widecut: { ch: 'blade', name: '寬刃', text: () => `突進斬寬 ×2、帶電 +${UPS_K.wideShock} 秒`, mod(r) { r.width *= 2; r.shock += UPS_K.wideShock; } },
  roar: { ch: 'guard', name: '戰吼', text: () => { const k = UPS_K.roar; return `衝撞停下吼：自己力量 +${k.str}、護甲 +${k.armor}，附近的怪都來打你 ${k.taunt} 秒`; }, line: () => { const k = UPS_K.roar; return `怪來打你 ${k.taunt} 秒，力量 +${k.str}、甲 +${k.armor}`; }, mod(r) { r.roar = UPS_K.roar; } },
  pile: { ch: 'guard', name: '連環撞', text: r => `推的怪撞怪也算撞牆，兩隻都 ${r.wallDmg} 傷害、暈`, mod(r) { r.pile = 1; } },
  heavyram: { ch: 'guard', name: '重盾', text: () => `撞牆傷害 ×${UPS_K.heavyMul}、暈 +${stunT(UPS_K.heavyStun)} 秒`, mod(r) { r.wallDmg = Math.round(r.wallDmg * UPS_K.heavyMul); r.wallStun += UPS_K.heavyStun; } },
  reroll: { ch: 'gunner', name: '連滾', text: () => `滾完 ${UPS_K.again} 秒內可再滾`, mod(r) { r.again = UPS_K.again; } },
  split: { ch: 'gunner', name: '分裂箭', text: () => '滾完那一箭分三道', mod(r) { r.split = UPS_K.splitA; } },
  pin: { ch: 'gunner', name: '定身', text: () => `滾完那一箭暈 ${stunT(UPS_K.pinStun)} 秒`, mod(r) { r.kbStun = Math.max(r.kbStun, UPS_K.pinStun); } },
  bigpop: { ch: 'alch', name: '大爆', text: () => `引爆範圍 ×${UPS_K.wide}`, mod(r) { r.r = Math.round(r.r * UPS_K.wide); } },
  linger: { ch: 'alch', name: '餘毒', text: () => `引爆每層多 ${UPS_K.linger} 傷害`, mod(r) { r.more = UPS_K.linger; } },
  blast: { ch: 'alch', name: '炸飛', text: () => '引爆擊退', mod(r) { r.blast = UPS_K.blastKb; } },
  farpull: { ch: 'medic', name: '遠吸', text: () => `吸球範圍 ×${UPS_K.wide}`, mod(r) { r.pull = Math.round(r.pull * UPS_K.wide); } },
  halo: { ch: 'medic', name: '光盾', text: () => `每吸一顆，隊友護甲 +${UPS_K.haloArmor}`, mod(r) { r.armorPer = UPS_K.haloArmor; } },
  farleap: { ch: 'great', name: '遠跳', text: () => `跳劈距離 ×${UPS_K.wide}`, mod(r) { r.dist = Math.round(r.dist * UPS_K.wide); } },
  heavyland: { ch: 'great', name: '重落', text: () => `跳劈傷害 ×${UPS_K.heavyMul}`, mod(r) { r.quakeDmg = Math.round(r.quakeDmg * UPS_K.heavyMul); } },
  shockwave: { ch: 'great', name: '震波', text: () => `跳劈範圍 ×${UPS_K.wide}`, mod(r) { r.quakeR = Math.round(r.quakeR * UPS_K.wide); } },
  flingchain: { ch: 'digger', name: '連拋', text: () => '拋出去的怪撞死了，右鍵馬上好', mod(r) { r.chainUp = 1; } },
  knockon: { ch: 'digger', name: '撞飛', text: () => '被拋中的怪也一起飛出去', mod(r) { r.pushUp = 1; } },
  flip: { ch: 'digger', name: '撬翻', text: () => `撬王時，王的暈條多漲 ${pctN(UPS_K.flipDz)}`, mod(r) { r.dz = Math.round(r.dz * (1 + UPS_K.flipDz)); } },
  walkpray: { ch: 'medic', name: '邊走邊禱', text: () => '祈禱時可走', mod(r) { r.lock = 0; } },
};
const UPS_K = { wideShock: 2, roar: { r: 360, str: 2, armor: 3, taunt: 3 }, heavyMul: 2, heavyStun: 1, again: 1, splitA: 0.22, pinStun: 1.2, wide: 1.5, blastKb: 420, haloArmor: 4, linger: 2, flipDz: 0.5 };
const prayPer = R0 => (W.players.length > 1 ? R0.per : R0.solo);   // 祈禱一顆光球總共回多少：一個人玩 solo，組隊 per（圈裡的人平分）
const upsOf = slot => (Run.ups && Run.ups[slot]) || [];
// 這個人現在的右鍵（角色的右鍵＋拿到的升級）；房主和自己電腦都用這個算
// n：蓄右鍵用掉幾層（grow 列的那幾個數字每層變大）
// 招式牌＋強化牌：bst＝右鍵排吃到的強化（落地、撬王時照 sim.js 的 rmbSmash 做），快手直接減冷卻
//   c：收尾給的顏色（CFG.FINISH.rmb）——藍 冷卻變短（rmbBlue）、黃 範圍變大（跟強化「變大」相加）；紅在右鍵結束的地方再砸一下（sim.js rmbRed）
const rmbBlue = ch => CFG.FINISH.rmb.cdBy[ch] || CFG.FINISH.rmb.cd;   // 右鍵帶藍：冷卻乘多少
function rmbDef(p, n = 0, c = '') {
  const base = CHARS[p.char].rmb, ups = upsOf(p.slot), C = CFG.FINISH.rmb, B0 = Run.rows && Run.rows[p.slot] ? boostsOf(p.slot, 'rmb') : null, B = c === 'Y' ? Object.assign(B0 || boostSum([]), { big: (B0 ? B0.big : 0) + C.wide }) : B0;   // 選角畫面還沒有右鍵排
  const mul = charDmg(p.char), pf = mul !== 1 && RMB_POISON[base.kind];
  if (!ups.length && !n && !B && !pf && !c) return base;
  const r = Object.assign({}, base);
  for (const id of ups) if (RMB_UPS[id] && RMB_UPS[id].ch === p.char) RMB_UPS[id].mod(r);
  if (pf) for (const f of pf) if (r[f]) r[f] = Math.round(r[f] * mul * 10) / 10;
  if (n) for (const f of base.grow || []) r[f] *= 1 + CFG.CARD.loadPer * n;
  if (c === 'B') r.cd *= rmbBlue(p.char);
  if (c === 'Y' && r.kind === 'ram') r.wideK = 1 + C.wide;   // 衝撞碰得到怪的寬度（沒撞牆也有用）
  if (c === 'Y') for (const f of ['pull'].concat(r.kind === 'roll' ? 'big' : [])) if (r[f]) r[f] *= 1 + C.wide;   // 光球吸更遠、滾完的箭更粗
  if (B) {
    r.bst = B; r.cd *= 1 - B.fast;
    for (const f of ['dmg', 'wallDmg', 'pryDmg', 'quakeDmg']) if (r[f]) r[f] *= CFG.BOOST.rmbMul[p.char] || 1;
    if (r.kind !== 'scoop') { for (const f of ['width', 'quakeR', 'r']) if (r[f]) r[f] = Math.round(r[f] * (1 + B.big)); if (B.vuln) r.vuln = B.vuln; }   // 鏟起的變大、破甲在落地時做（sim.js rmbSmash）
  }
  return r;
}
