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
  // 工廠＝升級系統
  FAC: {
    sizeMin: 6,                      // 工廠最小幾格見方（人多會變大）
    startParts: 6, partsPerRoom: 8,  // 零件：開局有多少、之後每次進工廠全隊拿多少
    startInv: ['fuse'],              // 開局倉庫裡的機器
    pickN: 3, shopN: 3,              // 每人獎勵幾選一、商店賣幾台
    fuseCost: 2, repair: { machine: 4, fuse: 1 },   // 保險絲價錢、修理價錢
    buffCd: 3, buffR: 220,           // 增益機、連動機：同一條線（同一格）幾秒觸發一次；增益給多近的隊友
    chainR: 180, chainMul: 0.5,      // 連鎖：跳多遠、傷害幾成
    dashPulse: { range: 90, arc: 7, dmg: 0, dur: 0.25, hitAt: 0.04 },   // 衝刺線上有機器時：衝刺結束在腳下放一圈，碰到的敵人吃這條線的效果
    ov: { mul: 3, time: 10 },        // 超載：線上機器效果 ×3、幾秒，結束燒掉一台
    heal: 0.3,                       // 進工廠回幾成血（倒地的會站起來）
  },
  BOSS: { name: '蟲母', hpBase: 1500, hpPer: 1500, r: 54, speed: 95, phase2: 0.5, rest: [1.1, 0.8] },
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
// angTo(a, b) = 從 a 看向 b 的角度
const angTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
// angDiff(a, b) = 從角度 a 轉到 b 要轉多少（-π～π）
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
// 每幀的衰減照時間算，不跟著幀率變
const decay = (perSec, dt) => Math.pow(perSec, dt);
