// DECKSTRIKE · chars.js：角色表
//   每個角色：血量、速度、起始牌組 start、能拿到哪些牌 pool（牌在 cards.js 的 CARDS）、固定的右鍵 rmb
//   普攻（左鍵）＝牌組：每按一下翻一張；右鍵、衝刺固定，不吃牌組（想用的招要一直都在）
//   rmb 的欄位：cd 冷卻、dist 衝多遠、dur 多久、dmg 傷害、width 寬、r 範圍、per 每層多少、lock 定住幾秒；狀態：vuln 易傷秒數
//     back 打中後幾秒內可以再按一次衝回去；kb 推多大力、wallDmg／wallStun 被推去撞牆的傷害和暈、quakeR／quakeDmg／quakeStun 自己撞到牆震一圈；keep 滾完幾秒內的下一箭變強、big 變粗幾倍
//   passive：被動（跟著角色走，照搬 Cubeborn 的職業被動）；noSlow 出招時走路不減速、revive 救人速度倍率、reviveHp 救起來的血、
//     rush [秒, 倍率] 衝刺後這麼多秒內出招加快、cdMul 右鍵冷卻倍率、hurtMul 受到傷害倍率；text 選角畫面寫的
//   brief：選角色列表上的一句話
//   流派只寫在 docs/開發規劃.md，不上畫面
'use strict';

const CHARS = {
  blade: {
    name: '竊影者', hp: 105, speed: 260, look: 'blade', brief: '近戰・快刀、帶電',
    role: '近戰，拿兩把短刀，範圍小但出手很快。雷刃讓怪帶電，砍一隻、旁邊帶電的一起痛；右鍵衝過去讓一排怪帶電，放電斬把電一次放掉；後撤斬跳開、回身刺衝回來砍',
    start: [['dagger', 2], ['zap', 1]], basic: 'dagger',   // basic：基本牌，不當獎勵、不賣
    pool: ['dagger', 'zap', 'flurry', 'storm', 'thrust', 'whirl', 'toss', 'upper', 'stepcut', 'backcut', 'double', 'parry', 'arcslash', 'relay', 'pounce', 'runcut', 'swat', 'loadcut', 'chasecut', 'breathcut'],
    rmb: { kind: 'dashslash', name: '突進斬', grow: ['dist', 'width'], cd: 5, dist: 250, dur: 0.16, dmg: 26, width: 46, shock: 2, back: 3 },
    rmbText: r => `往前衝 ${r.dist}，沿路的怪受 ${r.dmg} 傷害、帶電 ${r.shock} 秒；打中的話 ${r.back} 秒內再按一次右鍵，衝回出發的地方。衝的時候不會受傷。冷卻 ${r.cd} 秒`,
    passive: { rush: [1.5, 1.3], text: () => '衝刺完 1.5 秒內出招快 30%' },
  },
  alch: {
    name: '祕術師', hp: 100, speed: 235, look: 'alch', brief: '遠程・佈毒引爆',
    role: '遠程丟毒瓶疊中毒、埋毒雷，擴散瓶把一隻的毒分給旁邊；右鍵引爆只炸身邊的毒，要衝進去收割',
    start: [['vial', 2], ['knife', 1]], basic: 'vial',
    pool: ['vial', 'bigvial', 'knife', 'fog', 'primer', 'signal', 'toxmine', 'pullvial', 'plague', 'breathvial', 'chaseknife'],
    // 引爆以自己為中心：遠程佈毒、近身收割（不能一直躲在遠處）
    rmb: { kind: 'detonate', name: '引爆', cd: 7, r: 190, per: 4 },
    rmbText: r => `自己身邊 ${r.r} 內每隻怪身上的毒一次爆掉，每層 ${r.per} 傷害。冷卻 ${r.cd} 秒`,
    passive: { cdMul: 0.9, text: () => '右鍵冷卻 −10%' },
  },
  guard: {
    name: '守墓騎士', hp: 140, speed: 228, look: 'guard', brief: '近戰・擋了再反擊', shieldArc: 1.75,
    role: '近戰，血最多。盾擊打暈骷髏盾兵；右鍵舉盾衝撞，把怪推去撞牆、撞柱子就暈',
    start: [['bash', 2], ['shove', 1]], basic: 'bash',
    pool: ['bash', 'shove', 'charge', 'spinshield', 'wall', 'crush', 'call', 'shieldup', 'maul', 'wrath', 'rift', 'loadbash', 'chasebash'],
    rmb: { kind: 'ram', name: '衝撞', grow: ['dist', 'quakeR'], cd: 6, dist: 300, dur: 0.34, dmg: 10, kb: 1500, push: 1, ignoreShield: 1, wallDmg: 30, wallStun: 1.5, quakeR: 140, quakeDmg: 20, quakeStun: 1 },
    rmbText: r => `舉盾往前衝 ${r.dist}，推著撞到的怪走（${r.dmg} 傷害）。怪被推去撞牆、柱子：${r.wallDmg} 傷害、暈 ${r.wallStun} 秒；王推不動，直接受 ${r.wallDmg}。自己撞到牆、柱子、墓碑就停下來震一圈：${r.quakeR} 內 ${r.quakeDmg} 傷害、暈 ${r.quakeStun} 秒（墓碑撞碎）。冷卻 ${r.cd} 秒`,
    passive: { hurtMul: 0.9, text: () => '受到傷害 −10%；盾牌擋下正面飛來的子彈' },
  },
  // 盜墓遊俠（學 Cubeborn 的盜墓遊俠）：遠程直線；一輪的最後一張是重箭（學它的箭袋）
  gunner: {
    name: '盜墓遊俠', hp: 90, speed: 245, look: 'gunner', brief: '遠程・安全但打得慢',
    role: '遠程射箭：站得遠比較安全，但出手比近戰慢、射不穿骷髏盾兵的盾。冰箭讓靠過來的怪變慢，碎冰箭把冰打碎；右鍵翻滾，滾完的那一箭把怪推開',
    start: [['shot', 2], ['aimshot', 1]], basic: 'shot',
    pool: ['shot', 'aimshot', 'scatter', 'backshot', 'twinshot', 'pinshot', 'relayshot', 'bowcharge', 'quickdraw', 'nockcard', 'volley', 'frost', 'icicle', 'icebloom', 'frostring', 'icebreak', 'loadshot', 'chaseshot'],
    // 滾完的箭只加推力和粗細、不加穿盾：遠程不能靠翻滾變成又安全又痛
    rmb: { kind: 'roll', name: '翻滾', grow: ['dist', 'big'], cd: 4, dist: 130, dur: 0.2, keep: 3, big: 1.8, kb: 240, kbStun: 0.4 },
    rmbText: r => `往走的方向滾 ${r.dist}（沒在走就往後滾），滾的時候不會受傷；滾完 ${r.keep} 秒內射的下一箭變粗 ${r.big} 倍、把怪推開。冷卻 ${r.cd} 秒`,
    passive: { noSlow: 1, text: () => '出招時走路不減速' },
  },
  // 驅魔神官：光球回血
  medic: {
    name: '驅魔神官', hp: 120, speed: 235, look: 'medic', brief: '近戰・打怪掉光球回血',
    role: '近戰。杖擊打中的怪會掉光球，誰走過去撿誰回血；聖光讓怪虛弱，打人比較不痛；右鍵祈禱把附近的光球一次吸過來，讓身邊的隊友一起回血',
    start: [['wrench', 2], ['clamp', 1]], basic: 'wrench',
    pool: ['wrench', 'clamp', 'bigwrench', 'bind', 'callwr', 'scan', 'judge', 'ward', 'smite', 'sanct', 'loadstaff', 'breathstaff'],
    rmb: { kind: 'repair', name: '祈禱', grow: ['pull', 'r'], cd: 5, pull: 320, r: 260, per: 8, lock: 0.5 },
    rmbText: r => `把身邊 ${r.pull} 內地上的光球全部吸過來，每顆讓 ${r.r} 內的隊友（含自己）回 ${r.per} 血；祈禱時 ${r.lock} 秒不能動；附近沒有光球放不出來。冷卻 ${r.cd} 秒`,
    passive: { revive: 1.5, reviveHp: 0.6, text: () => `救人快 50%；救起來的人有 60% 血（平常 ${Math.round(CFG.REVIVE.hp * 100)}%）` },
  },
  // 葬劍士：大劍，範圍大、出手慢；竊影者原本慢而重的那兩套（存連擊一刀打出去、蓄力）搬來這裡
  great: {
    name: '葬劍士', hp: 130, speed: 228, look: 'great', brief: '近戰・大劍、蓄力重擊',
    role: '近戰，拿大劍，範圍大但出手慢。斬打中存連擊，重斬一次打出去；大劍砸下去破甲（重斬、震地上易傷，隊友打更痛）；蓄力斬按住蓄、放開一大刀。右鍵跳劈：跳到準星砸一圈',
    start: [['slash', 2], ['bigcharge', 1]], basic: 'slash',
    pool: ['slash', 'heavy', 'tricut', 'bigcharge', 'allin', 'quake', 'gload', 'gchase', 'gbreath'],
    rmb: { kind: 'leap', name: '跳劈', grow: ['dist', 'quakeR'], cd: 6, dist: 260, dur: 0.42, quakeR: 110, quakeDmg: 24, quakeStun: 1 },
    rmbText: r => `跳到準星（最遠 ${Math.round(r.dist)}），跳的時候不會受傷；落地砸一圈，${Math.round(r.quakeR)} 內的怪受 ${r.quakeDmg} 傷害、暈 ${r.quakeStun} 秒。冷卻 ${r.cd} 秒`,
    passive: { chargeHurt: 0.7, text: () => '蓄力時受到的傷害 −30%' },
  },
  // 掘墓人（學 Cubeborn 的掘墓人、鐵鏟）：右鍵把怪鏟起來卡在鏟子上，左鍵每一刀都打得到牠
  digger: {
    name: '掘墓人', hp: 125, speed: 232, look: 'digger', brief: '近戰・鏟起怪來打',
    role: '近戰，拿鐵鏟。右鍵把面前一隻怪鏟起來卡在鏟子上：這時左鍵每一刀牠都一定吃到，再按右鍵把牠拋出去砸別的怪、砸牆。王鏟不起來，就把鏟子插進王身上。重鏟、砸地破甲上易傷，隊友打更痛',
    start: [['dig', 2], ['spade', 1]], basic: 'dig',
    pool: ['dig', 'spade', 'dirt', 'stomp', 'trench', 'dspade', 'swing', 'smash', 'pitdig', 'pitline', 'lspade', 'cspade', 'bspade'],
    // hold 卡幾秒、reach 鏟得到多遠；拋出去：kb 推多大力、wallDmg／wallStun 撞到牆或別隻（兩隻都痛）；pryDmg 插在王身上再按右鍵撬一下、pinR 離王多遠就拔出來
    rmb: { kind: 'scoop', name: '鏟起', grow: ['hold', 'reach'], cd: 6, reach: 60, hold: 3, dmg: 8, kb: 1300, wallDmg: 30, wallStun: 1.2, pryDmg: 50, pinR: 150 },
    rmbText: r => `把面前 ${Math.round(r.reach)} 內一隻怪鏟起來，卡在鏟子上最多 ${+r.hold.toFixed(1)} 秒：牠不能動、替你擋子彈，左鍵每一刀都打得到牠。再按右鍵（或時間到）往準星拋出去，撞到牆或別的怪：兩邊都 ${r.wallDmg} 傷害、暈 ${r.wallStun} 秒。王鏟不起來，改成鏟子插在王身上：左鍵一定打中王，再按右鍵一撬 ${r.pryDmg} 傷害，走離王 ${r.pinR} 就拔出來。面前沒有怪放不出來。冷卻 ${r.cd} 秒`,
    passive: { holdHurt: 0.75, text: () => '鏟子上有怪（或插在王身上）時，受到的傷害 −25%' },
  },
};
const CHAR_IDS = Object.keys(CHARS);

// 右鍵升級：升級的三選一偶爾出現；拿了就一直有、會疊上去（不會換掉舊的）。mod 改那個人的右鍵資料
const RMB_UPS = {
  backcut: { ch: 'blade', name: '回馬斬', text: r => `再按一次衝回去的路上也砍（${r.dmg} 傷害、帶電）`, mod(r) { r.backCut = 1; } },
  reap: { ch: 'blade', name: '收割', text: () => '突進斬打死怪時，冷卻馬上好', mod(r) { r.reap = 1; } },
  widecut: { ch: 'blade', name: '寬刃', text: r => `突進斬砍到的範圍寬一倍、帶電多 ${UPS_K.wideShock} 秒`, mod(r) { r.width *= 2; r.shock += UPS_K.wideShock; } },
  roar: { ch: 'guard', name: '戰吼', text: () => { const k = UPS_K.roar; return `衝撞停下來時吼一聲：${k.r} 內的隊友（含自己）力量 +${k.str}、護甲 +${k.armor}，附近的怪改打你 ${k.taunt} 秒`; }, mod(r) { r.roar = UPS_K.roar; } },
  pile: { ch: 'guard', name: '連環撞', text: r => `被推的怪撞到別的怪也算撞牆：兩隻都受 ${r.wallDmg} 傷害、暈`, mod(r) { r.pile = 1; } },
  heavyram: { ch: 'guard', name: '重盾', text: () => `撞牆的傷害 ×${UPS_K.heavyMul}、多暈 ${UPS_K.heavyStun} 秒`, mod(r) { r.wallDmg = Math.round(r.wallDmg * UPS_K.heavyMul); r.wallStun += UPS_K.heavyStun; } },
  reroll: { ch: 'gunner', name: '連滾', text: () => `滾完 ${UPS_K.again} 秒內可以再滾一次`, mod(r) { r.again = UPS_K.again; } },
  split: { ch: 'gunner', name: '分裂箭', text: () => '滾完的那一箭分成三道', mod(r) { r.split = UPS_K.splitA; } },
  pin: { ch: 'gunner', name: '定身', text: () => `滾完的那一箭把怪打暈 ${UPS_K.pinStun} 秒`, mod(r) { r.kbStun = Math.max(r.kbStun, UPS_K.pinStun); } },
  bigpop: { ch: 'alch', name: '大爆', text: () => `引爆的範圍 ×${UPS_K.wide}`, mod(r) { r.r = Math.round(r.r * UPS_K.wide); } },
  linger: { ch: 'alch', name: '餘毒', text: () => '引爆後每隻怪留下一半的毒（可以再爆一次）', mod(r) { r.linger = 1; } },
  blast: { ch: 'alch', name: '炸飛', text: () => '引爆時把範圍裡的怪全部推開（衝進去收割完好脫身）', mod(r) { r.blast = UPS_K.blastKb; } },
  farpull: { ch: 'medic', name: '遠吸', text: () => `祈禱吸光球的範圍 ×${UPS_K.wide}`, mod(r) { r.pull = Math.round(r.pull * UPS_K.wide); } },
  halo: { ch: 'medic', name: '光盾', text: () => `祈禱每吸到一顆光球，範圍裡的隊友多 ${UPS_K.haloArmor} 護甲`, mod(r) { r.armorPer = UPS_K.haloArmor; } },
  farleap: { ch: 'great', name: '遠跳', text: () => `跳劈的距離 ×${UPS_K.wide}`, mod(r) { r.dist = Math.round(r.dist * UPS_K.wide); } },
  heavyland: { ch: 'great', name: '重落', text: () => `跳劈落地的傷害 ×${UPS_K.heavyMul}`, mod(r) { r.quakeDmg = Math.round(r.quakeDmg * UPS_K.heavyMul); } },
  shockwave: { ch: 'great', name: '震波', text: () => `跳劈落地的範圍 ×${UPS_K.wide}`, mod(r) { r.quakeR = Math.round(r.quakeR * UPS_K.wide); } },
  longhold: { ch: 'digger', name: '撐住', text: () => `鏟子上的怪多卡 ${UPS_K.holdMore} 秒`, mod(r) { r.hold += UPS_K.holdMore; } },
  hardthrow: { ch: 'digger', name: '重拋', text: () => `拋出去撞到東西的傷害 ×${UPS_K.heavyMul}`, mod(r) { r.wallDmg = Math.round(r.wallDmg * UPS_K.heavyMul); } },
  pry: { ch: 'digger', name: '狠撬', text: () => `插在王身上撬一下的傷害 ×${UPS_K.heavyMul}`, mod(r) { r.pryDmg = Math.round(r.pryDmg * UPS_K.heavyMul); } },
  walkpray: { ch: 'medic', name: '邊走邊禱', text: () => '祈禱時可以走', mod(r) { r.lock = 0; } },
};
const UPS_K = { holdMore: 1.5, wideShock: 2, roar: { r: 240, str: 2, armor: 20, taunt: 3 }, heavyMul: 2, heavyStun: 1, again: 1, splitA: 0.22, pinStun: 1.2, wide: 1.5, blastKb: 420, haloArmor: 4 };
const upsOf = slot => (Run.ups && Run.ups[slot]) || [];
// 這個人現在的右鍵（角色的右鍵＋拿到的升級）；房主和自己電腦都用這個算
// n：蓄右鍵用掉幾層（grow 列的那幾個數字每層變大）
function rmbDef(p, n = 0) {
  const base = CHARS[p.char].rmb, ups = upsOf(p.slot);
  if (!ups.length && !n) return base;
  const r = Object.assign({}, base);
  for (const id of ups) if (RMB_UPS[id] && RMB_UPS[id].ch === p.char) RMB_UPS[id].mod(r);
  if (n) for (const f of base.grow || []) r[f] *= 1 + CFG.CARD.loadPer * n;
  return r;
}
