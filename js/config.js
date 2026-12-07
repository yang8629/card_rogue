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
  // 工廠＝升級系統：子機產線。每次回母艦拿模組（機體、感應器、酬載），組成跟著自己的子機（drones.js）
  FAC: {
    picks: 2, firstPicks: 3, offer: 3, // 每次進工廠每人選幾個模組（第一次 3 個：機體、感應器、酬載各一）、每次幾選一
    weight: { body: 0.25, sens: 0.3, pay: 0.45 },   // 獎勵是哪種模組的機率（已經滿台時不出機體）
    affinity: 0.55,                  // 酬載有多少機率是角色的主色
    heal: 0.3,                       // 進工廠回幾成血（倒地的會站起來）
    parts: { fight: 5, elite: 9, boss: 12 }, partsPer: 0.5,   // 打完房間全隊拿到的零件（每多一人 +50%）
    scrap: 3,                        // 拆下以前裝好的模組（放回手上）要幾個零件
    shop: { items: 4, price: { body: 6, sens: 4, pay: 4 }, heal: 6, healPct: 0.4 },   // 商店：幾個模組、價錢；全隊回血
  },
  // 子機：sens／pay＝一台最多幾個感應器、酬載；gap＝一台子機兩次發動最少隔幾秒；buffCd＝力量、護甲酬載每台幾秒一次；buffR＝給多近的隊友
  //   allMul、allR：機關盡出（Q）時每台子機的效果、範圍倍數
  DRONE: { sens: 2, pay: 3, gap: 0.35, buffCd: 3, buffR: 170, allMul: 3, allR: 1.6 },
  // 航線：打王前有幾間房，每次從幾個選一個；房間裡的蟲分批出來（場上少於 batchMin 隻就放下一批，每批最多 batch 隻）
  // 章：每章幾間房、章末打哪隻王（boss.js 的 BOSSES）；drones＝這章每人最多幾台子機
  CHAPTERS: [{ rooms: 5, boss: 'mother', drones: 2 }, { rooms: 5, boss: 'worm', drones: 3 }],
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
