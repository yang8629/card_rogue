// 機關盡出 · config.js：所有數值（說明文字從這些數字產生），和共用的小工具
'use strict';

const CFG = {
  ARENA: { w: 1600, h: 1000 },
  PILLARS: [[380, 300, 42], [1220, 300, 42], [380, 700, 42], [1220, 700, 42]],   // 場上的柱子 [x, y, 半徑]：擋人、擋子彈
  NET: { rate: 1 / 30, prefix: 'bossdump-proto-v2-', codeChars: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', codeLen: 4 },
  MAX_PLAYERS: 4,
  COLORS: ['#4fd1ff', '#ffa94d', '#8cf06a', '#ff6bd6'],
  PLAYER: { r: 16, hitInv: 0.5, dash: { speed: 820, time: 0.17, cd: 0.85, inv: 0.26 }, actSlow: 0.35, buffer: 0.3 },   // buffer：太早按的左鍵／右鍵／衝刺先記住，這麼多秒內能出就出
  // 共用狀態
  STATUS: {
    str: { per: 3, dur: 10 },        // 力量：每層每一下 +3 傷害，持續 10 秒（再拿到會重新計時）
    armor: { max: 60 },              // 護甲：先扣護甲，最多 60
    vuln: { mul: 1.5 },              // 易傷：受到的傷害 ×1.5
    weak: { mul: 0.75 },             // 虛弱：打人的傷害 ×0.75
    poison: { every: 1 },            // 中毒：每秒扣「層數」的血，然後層數 -1（殺戮尖塔的毒）
  },
  REVIVE: { r: 70, time: 2.2, hp: 0.4, inv: 1.5 },
  HP_PER_PLAYER: 0.4,                // 敵人血量：每多一個玩家 +40%
  WAVE_GAP: 2.2,                     // 清完一波到下一波的間隔（秒）
  // 打法型（types.js）：型 Lv1 ×base、每升一級 +per；連段倍率換型 +step、同型 −step（×1～max），hold 秒沒打出型就歸零
  //   sweep.n 掃要打中幾隻；chase.n 追從第幾下算、gap 秒沒打就重算；counter.t 衝刺後幾秒內算反；
  //   slam：被打退後 t 秒內撞牆、撞的時候還要有 speed 以上的速度，撞牆再受 dmg 傷害；練了這型擊退 ×kb（不然根本推不到牆）
  //   mod：招式加工的數字（拉長 ext 倍、角度 extArc 倍；切割多的一段距離 segDist、傷害 segDmg；旋轉 spinR 半徑、spinDmg 傷害、spinRange 範圍）
  TYPES: {
    lv: { base: 1.5, per: 0.5 },
    combo: { step: 0.25, max: 3, hold: 3 },
    sweep: { n: 3 }, chase: { n: 4, gap: 1.5 }, counter: { t: 1.0 }, slam: { t: 0.6, speed: 40, dmg: 14, kb: 2.5 },
    executeHp: 0.3,
    mod: { ext: 1.25, extArc: 1.15, segDist: 0.6, segDmg: 0.7, spinR: 95, spinDmg: 0.6, spinRange: 0.9 },
  },
  // 工廠＝升級：每次回母艦三選一拿卡片（型升級、條件加成、招式加工），拿了就一直在
  FAC: {
    offer: 3,                        // 每次幾選一（每間房選幾張看 ROOM_TYPES.picks）
    firstPicks: 2,                   // 開局選幾張（第一張一定是起始的型）
    weight: { lv: 0.42, bonus: 0.33, mod: 0.25 },   // 卡片是哪一種的機率
    rare: 0.35,                      // 改規則的加成出現的機會（相對）
    heal: 0.3,                       // 進工廠回幾成血（倒地的會站起來）
    parts: { fight: 5, elite: 9, boss: 12 }, partsPer: 0.5,   // 打完房間全隊拿到的零件（每多一人 +50%）
    reroll: 2,                       // 重抽獎勵要幾個零件
    shop: { items: 4, price: { lv: 5, bonus: 7, mod: 6 }, heal: 6, healPct: 0.4 },   // 商店：幾張卡、價錢；全隊回血
  },
  // 航線：打王前有幾間房，每次從幾個選一個；房間裡的蟲分批出來（場上少於 batchMin 隻就放下一批，每批最多 batch 隻）
  // 章：每章幾間房、章末打哪隻王（boss.js 的 BOSSES）
  CHAPTERS: [{ rooms: 5, boss: 'mother' }, { rooms: 5, boss: 'worm' }],
  ROUTE: { perPlayer: 0.7, choices: 3, budget: 7, budgetPer: 2.2, batch: 9, batchMin: 3, hpPerRoom: 0.06 },
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// angTo(a, b) = 從 a 看向 b 的角度
const angTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
// angDiff(a, b) = 從角度 a 轉到 b 要轉多少（-π～π）
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
// 每幀的衰減照時間算，不跟著幀率變
const decay = (perSec, dt) => Math.pow(perSec, dt);
