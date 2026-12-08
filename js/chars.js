// DECKSTRIKE · chars.js：角色表
//   每個角色：血量、速度、起始牌組 start、能拿到哪些牌 pool（牌在 cards.js 的 CARDS）、固定的右鍵 rmb
//   普攻（左鍵）＝牌組：每按一下翻一張；右鍵、衝刺固定，不吃牌組（想用的招要一直都在）
//   rmb 的欄位：cd 冷卻、dist 衝多遠、dur 多久、dmg 傷害、width 寬、r 範圍、range 射程、dirs 散開的角度、per 每層多少、lock 定住幾秒；狀態：vuln 易傷秒數、str 力量層數、armor 護甲、taunt 嘲諷秒數
//   passive：被動（跟著角色走，照搬 Cubeborn 的職業被動）；noSlow 出招時走路不減速、revive 救人速度倍率、reviveHp 救起來的血、
//     rush [秒, 倍率] 衝刺後這麼多秒內出招加快、cdMul 右鍵冷卻倍率、hurtMul 受到傷害倍率；text 選角畫面寫的
'use strict';

const CHARS = {
  blade: {
    name: '竊影者', hp: 110, speed: 255, look: 'blade',
    role: '近戰，牌最多種：連擊、突進、三段、蓄力組出自己的連段；破甲斬給隊友上易傷',
    start: [['slash', 2], ['heavy', 1]], basic: 'slash',   // basic：基本牌，不當獎勵、不賣
    pool: ['slash', 'heavy', 'thrust', 'whirl', 'toss', 'upper', 'stepcut', 'backcut', 'double', 'quake', 'parry', 'rend', 'relay', 'pounce', 'tricut', 'bigcharge', 'allin', 'swat'],
    rmb: { kind: 'dashslash', name: '突進斬', cd: 5, dist: 250, dur: 0.16, dmg: 26, width: 46, vuln: 2 },
    rmbText: r => `往前衝 ${r.dist}，沿路的敵人受 ${r.dmg} 傷害、易傷 ${r.vuln} 秒（冷卻 ${r.cd} 秒，衝的時候不會受傷）`,
    passive: { rush: [1.5, 1.3], text: () => '衝刺完 1.5 秒內出招快 30%' },
  },
  alch: {
    name: '祕術師', hp: 100, speed: 235, look: 'alch',
    role: '遠程丟毒瓶疊中毒、埋毒雷；引爆只炸身邊的毒，要衝進去收割',
    start: [['vial', 2], ['knife', 1]], basic: 'vial',
    pool: ['vial', 'bigvial', 'knife', 'fog', 'primer', 'signal', 'toxmine', 'pullvial'],
    // 引爆以自己為中心：遠程佈毒、近身收割（不能一直躲在遠處）
    rmb: { kind: 'detonate', name: '引爆', cd: 7, r: 190, per: 4 },
    rmbText: r => `自己身邊 ${r.r} 內每隻敵人身上的毒一次爆掉，每層 ${r.per} 傷害（冷卻 ${r.cd} 秒）`,
    passive: { cdMul: 0.9, text: () => '右鍵冷卻 −10%' },
  },
  guard: {
    name: '守墓騎士', hp: 140, speed: 228, look: 'guard', shieldArc: 1.75,
    role: '盾擊上虛弱、打暈骷髏盾兵；擺架勢等怪打過來再反擊；戰吼給隊友力量和護甲',
    start: [['bash', 2], ['shove', 1]], basic: 'bash',
    pool: ['bash', 'shove', 'charge', 'spinshield', 'wall', 'crush', 'call', 'shieldup', 'maul', 'wrath'],
    rmb: { kind: 'roar', name: '戰吼', cd: 9, r: 240, str: 2, armor: 20, taunt: 3 },
    rmbText: r => `${r.r} 內的隊友（含自己）力量 +${r.str}、護甲 +${r.armor}；附近敵人改打你 ${r.taunt} 秒（冷卻 ${r.cd} 秒）`,
    passive: { hurtMul: 0.9, text: () => '受到傷害 −10%；盾牌擋下正面飛來的子彈' },
  },
  // 盜墓遊俠（學 Cubeborn 的盜墓遊俠）：遠程直線；一輪的最後一張是重箭（學它的箭袋）
  gunner: {
    name: '盜墓遊俠', hp: 90, speed: 245, look: 'gunner',
    role: '遠程直線射擊；一輪的第一張搶先射、最後一張重箭，牌的順序最重要',
    start: [['shot', 2], ['aimshot', 1]], basic: 'shot',
    pool: ['shot', 'aimshot', 'scatter', 'backshot', 'twinshot', 'pinshot', 'relayshot', 'bowcharge', 'quickdraw'],
    rmb: { kind: 'spread', name: '散射', shape: 'line', shot: 1, cd: 5, dmg: 16, range: 340, width: 14, dirs: [-0.36, -0.18, 0, 0.18, 0.36], hitAt: 0.04, dur: 0.25 },
    rmbText: r => `往前一次射出 ${r.dirs.length} 道（扇形），每道 ${r.dmg} 傷害、射程 ${r.range}（冷卻 ${r.cd} 秒）`,
    passive: { noSlow: 1, text: () => '出招時走路不減速' },
  },
  // 驅魔神官（學 Cubeborn 的驅魔神官）：幫隊友；回血有代價（使用者 12-08：把連擊換成回血）
  medic: {
    name: '驅魔神官', hp: 120, speed: 235, look: 'medic',
    role: '幫隊友：接力、充能；右鍵把自己的連擊換成全隊回血',
    start: [['wrench', 2], ['clamp', 1]], basic: 'wrench',
    pool: ['wrench', 'clamp', 'bigwrench', 'bind', 'callwr', 'scan', 'judge', 'ward'],
    rmb: { kind: 'repair', name: '祈禱', cd: 5, r: 260, per: 15, lock: 0.5 },
    rmbText: r => `把自己存的連擊全部用掉，每層讓 ${r.r} 內的隊友（含自己）回 ${r.per} 血；祈禱時 ${r.lock} 秒不能動；沒有連擊放不出來（冷卻 ${r.cd} 秒）`,
    passive: { revive: 1.5, reviveHp: 0.6, text: () => `救人快 50%；救起來的人有 60% 血（平常 ${Math.round(CFG.REVIVE.hp * 100)}%）` },
  },
};
const CHAR_IDS = Object.keys(CHARS);
