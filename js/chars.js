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
    name: '竊影者', hp: 110, speed: 255, look: 'blade', brief: '近戰・快刀連段',
    role: '近戰，出招快。斬打中存連擊，重斬一次打出去；右鍵衝過去讓怪易傷，隊友打牠更痛',
    start: [['slash', 2], ['heavy', 1]], basic: 'slash',   // basic：基本牌，不當獎勵、不賣
    pool: ['slash', 'heavy', 'thrust', 'whirl', 'toss', 'upper', 'stepcut', 'backcut', 'double', 'quake', 'parry', 'rend', 'relay', 'pounce', 'tricut', 'bigcharge', 'allin', 'swat'],
    rmb: { kind: 'dashslash', name: '突進斬', cd: 5, dist: 250, dur: 0.16, dmg: 26, width: 46, vuln: 2, back: 3 },
    rmbText: r => `往前衝 ${r.dist}，沿路的敵人受 ${r.dmg} 傷害、易傷 ${r.vuln} 秒；打中的話 ${r.back} 秒內再按一次右鍵，衝回出發的地方（冷卻 ${r.cd} 秒，衝的時候不會受傷）`,
    passive: { rush: [1.5, 1.3], text: () => '衝刺完 1.5 秒內出招快 30%' },
  },
  alch: {
    name: '祕術師', hp: 100, speed: 235, look: 'alch', brief: '遠程・佈毒引爆',
    role: '遠程丟毒瓶疊中毒、埋毒雷；右鍵引爆只炸身邊的毒，要衝進去收割',
    start: [['vial', 2], ['knife', 1]], basic: 'vial',
    pool: ['vial', 'bigvial', 'knife', 'fog', 'primer', 'signal', 'toxmine', 'pullvial'],
    // 引爆以自己為中心：遠程佈毒、近身收割（不能一直躲在遠處）
    rmb: { kind: 'detonate', name: '引爆', cd: 7, r: 190, per: 4 },
    rmbText: r => `自己身邊 ${r.r} 內每隻敵人身上的毒一次爆掉，每層 ${r.per} 傷害（冷卻 ${r.cd} 秒）`,
    passive: { cdMul: 0.9, text: () => '右鍵冷卻 −10%' },
  },
  guard: {
    name: '守墓騎士', hp: 140, speed: 228, look: 'guard', brief: '近戰・擋了再反擊', shieldArc: 1.75,
    role: '近戰，血最多。盾擊讓怪虛弱、打暈骷髏盾兵；右鍵舉盾衝撞，把怪推去撞牆、撞柱子就暈',
    start: [['bash', 2], ['shove', 1]], basic: 'bash',
    pool: ['bash', 'shove', 'charge', 'spinshield', 'wall', 'crush', 'call', 'shieldup', 'maul', 'wrath', 'rift'],
    rmb: { kind: 'ram', name: '衝撞', cd: 6, dist: 300, dur: 0.34, dmg: 10, kb: 1500, push: 1, ignoreShield: 1, wallDmg: 30, wallStun: 1.5, quakeR: 140, quakeDmg: 20, quakeStun: 1 },
    rmbText: r => `舉盾往前衝 ${r.dist}，把撞到的怪往前推（${r.dmg} 傷害）；被推的怪撞到牆或柱子：受 ${r.wallDmg} 傷害、暈 ${r.wallStun} 秒。王推不動，撞上去直接受 ${r.wallDmg} 傷害。自己撞到牆、柱子或墓碑就停下來震一圈：${r.quakeR} 內的怪受 ${r.quakeDmg} 傷害、暈 ${r.quakeStun} 秒，墓碑撞碎（冷卻 ${r.cd} 秒）`,
    passive: { hurtMul: 0.9, text: () => '受到傷害 −10%；盾牌擋下正面飛來的子彈' },
  },
  // 盜墓遊俠（學 Cubeborn 的盜墓遊俠）：遠程直線；一輪的最後一張是重箭（學它的箭袋）
  gunner: {
    name: '盜墓遊俠', hp: 90, speed: 245, look: 'gunner', brief: '遠程・安全但打得慢',
    role: '遠程射箭：站得遠比較安全，但出手比近戰慢、射不穿骷髏盾兵的盾。一輪的最後一張變重箭；右鍵翻滾，滾完的那一箭把怪推開',
    start: [['shot', 2], ['aimshot', 1]], basic: 'shot',
    pool: ['shot', 'aimshot', 'scatter', 'backshot', 'twinshot', 'pinshot', 'relayshot', 'bowcharge', 'quickdraw'],
    // 滾完的箭只加推力和粗細、不加穿盾：遠程不能靠翻滾變成又安全又痛
    rmb: { kind: 'roll', name: '翻滾', cd: 4, dist: 130, dur: 0.2, keep: 3, big: 1.8, kb: 240, kbStun: 0.4 },
    rmbText: r => `往走的方向滾 ${r.dist}（沒在走就往後滾），滾的時候不會受傷；滾完 ${r.keep} 秒內射的下一箭變粗 ${r.big} 倍、把怪推開（冷卻 ${r.cd} 秒）`,
    passive: { noSlow: 1, text: () => '出招時走路不減速' },
  },
  // 驅魔神官：光球回血
  medic: {
    name: '驅魔神官', hp: 120, speed: 235, look: 'medic', brief: '近戰・打怪掉光球回血',
    role: '近戰。杖擊打中的怪會掉光球，誰走過去撿誰回血；右鍵祈禱把附近的光球一次吸過來，讓身邊的隊友一起回血',
    start: [['wrench', 2], ['clamp', 1]], basic: 'wrench',
    pool: ['wrench', 'clamp', 'bigwrench', 'bind', 'callwr', 'scan', 'judge', 'ward'],
    rmb: { kind: 'repair', name: '祈禱', cd: 5, pull: 320, r: 260, per: 8, lock: 0.5 },
    rmbText: r => `把身邊 ${r.pull} 內地上的光球全部吸過來，每顆讓 ${r.r} 內的隊友（含自己）回 ${r.per} 血；祈禱時 ${r.lock} 秒不能動；附近沒有光球放不出來（冷卻 ${r.cd} 秒）`,
    passive: { revive: 1.5, reviveHp: 0.6, text: () => `救人快 50%；救起來的人有 60% 血（平常 ${Math.round(CFG.REVIVE.hp * 100)}%）` },
  },
};
const CHAR_IDS = Object.keys(CHARS);

// 右鍵升級：升級的三選一偶爾出現；拿了就一直有、會疊上去（不會換掉舊的）。mod 改那個人的右鍵資料
const RMB_UPS = {
  backcut: { ch: 'blade', name: '回馬斬', text: r => `再按一次衝回去的路上也砍（${r.dmg} 傷害、易傷）`, mod(r) { r.backCut = 1; } },
  reap: { ch: 'blade', name: '收割', text: () => '突進斬打死怪：冷卻馬上好', mod(r) { r.reap = 1; } },
  widecut: { ch: 'blade', name: '寬刃', text: r => `突進斬砍到的範圍寬一倍、易傷多 ${UPS_K.wideVuln} 秒`, mod(r) { r.width *= 2; r.vuln += UPS_K.wideVuln; } },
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
  walkpray: { ch: 'medic', name: '邊走邊禱', text: () => '祈禱時可以走', mod(r) { r.lock = 0; } },
};
const UPS_K = { wideVuln: 2, roar: { r: 240, str: 2, armor: 20, taunt: 3 }, heavyMul: 2, heavyStun: 1, again: 1, splitA: 0.22, pinStun: 1.2, wide: 1.5, blastKb: 420, haloArmor: 4 };
const upsOf = slot => (Run.ups && Run.ups[slot]) || [];
// 這個人現在的右鍵（角色的右鍵＋拿到的升級）；房主和自己電腦都用這個算
function rmbDef(p) {
  const base = CHARS[p.char].rmb, ups = upsOf(p.slot);
  if (!ups.length) return base;
  const r = Object.assign({}, base);
  for (const id of ups) if (RMB_UPS[id] && RMB_UPS[id].ch === p.char) RMB_UPS[id].mod(r);
  return r;
}
