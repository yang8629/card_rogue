// 機關盡出 · chars.js：角色表
//   每個角色：血量、速度、左鍵（lmb）、右鍵（rmb）；招的差別寫在表裡，流程（sim.js 的 stepPlayer／applyAct）只查表
//   這裡是基本值；這局的招式加工（types.js 的 MODS）套上去之後用 moveSet／moveDef 取
//   招的欄位：dmg 傷害、range 距離、arc 揮砍角度（弧度）、dur 動作多久、hitAt 第幾秒判定、cancel 之後能接下一刀、hitStop 打中停頓
//   types：這個角色打得出哪幾型（types.js 的 PLAY_TYPES；工廠只出這些型的卡）
//            狀態：vuln 易傷秒數、weak 虛弱秒數、poison 中毒層數、stun 暈幾秒、kb 擊退力道
'use strict';

const CHARS = {
  blade: {
    name: '劍士', colors: ['vuln', 'str'], hp: 110, speed: 255, look: 'blade', types: ['sweep', 'chase', 'counter', 'slam'],
    role: '近戰連段，第三下重擊給敵人上易傷',
    lmb: {
      kind: 'combo', name: '三段斬', window: 0.42,
      steps: [
        // hitAt：揮出去打中的時間；cancel：之後就能接下一刀；hitStop：打中時停頓
        { dmg: 14, range: 86, arc: 2.1, dur: 0.26, hitAt: 0.07, cancel: 0.17, kb: 35, stun: 0.15, hitStop: 0.045 },
        { dmg: 14, range: 86, arc: 2.1, dur: 0.26, hitAt: 0.07, cancel: 0.17, kb: 35, stun: 0.15, hitStop: 0.045 },
        { dmg: 30, range: 100, arc: 2.7, dur: 0.4, hitAt: 0.14, hitStop: 0.1, vuln: 3, stun: 0.45, kb: 170, heavy: 1 },
      ],
    },
    rmb: { kind: 'dashslash', name: '突進斬', cd: 5, dist: 250, dur: 0.16, dmg: 26, width: 46, vuln: 2 },
    desc(c) {
      const s = c.lmb.steps;
      return [`左鍵 ${c.lmb.name}：${s[0].dmg}／${s[1].dmg}／${s[2].dmg}，第三下上易傷 ${s[2].vuln} 秒、把小怪打暈`,
        `右鍵 ${c.rmb.name}：往前衝 ${c.rmb.dist}，沿路的敵人受 ${c.rmb.dmg} 傷害、易傷 ${c.rmb.vuln} 秒（冷卻 ${c.rmb.cd} 秒，衝的時候不會受傷）`];
    },
  },
  alch: {
    name: '毒師', colors: ['poison', 'vuln'], hp: 100, speed: 235, look: 'alch', types: ['sweep', 'counter'],   // 毒瓶、引爆在房主算打中誰：只判斷掃、反
    role: '遠程丟毒瓶疊中毒；引爆只炸身邊的毒，要衝進去收割',
    // cast：丟的動作多久（這段時間走路變慢，邊跑邊丟會被追上）
    lmb: { kind: 'vial', name: '毒瓶', every: 0.5, cast: 0.3, range: 330, r: 52, dmg: 6, poison: 4, fly: 0.32 },
    // 引爆以自己為中心：遠程佈毒、近身收割（不能一直躲在遠處）
    rmb: { kind: 'detonate', name: '引爆', cd: 7, r: 190, per: 4 },
    desc(c) {
      return [`左鍵 ${c.lmb.name}：丟到準星（最遠 ${c.lmb.range}），半徑 ${c.lmb.r} 內敵人受 ${c.lmb.dmg} 傷害、中毒 +${c.lmb.poison} 層（毒不怕盾）`,
        `右鍵 ${c.rmb.name}：自己身邊 ${c.rmb.r} 內每隻敵人身上的毒一次爆掉，每層 ${c.rmb.per} 傷害（冷卻 ${c.rmb.cd} 秒）`];
    },
  },
  guard: {
    name: '守衛', colors: ['weak', 'armor'], hp: 140, speed: 228, look: 'guard', shieldArc: 1.75, types: ['sweep', 'chase', 'counter', 'slam'],
    role: '盾擊上虛弱、打暈盾蟲；戰吼給隊友力量和護甲',
    lmb: { kind: 'bash', name: '盾擊', every: 0.5, range: 72, arc: 1.9, dur: 0.3, hitAt: 0.1, dmg: 16, weak: 3, stun: 0.45, kb: 260, breakShield: 1 },
    rmb: { kind: 'roar', name: '戰吼', cd: 9, r: 240, str: 2, armor: 20, taunt: 3 },
    desc(c) {
      return [`左鍵 ${c.lmb.name}：${c.lmb.dmg} 傷害、虛弱 ${c.lmb.weak} 秒、把小怪打暈（盾蟲的盾也擋不住）`,
        `右鍵 ${c.rmb.name}：${c.rmb.r} 內的隊友（含自己）力量 +${c.rmb.str}、護甲 +${c.rmb.armor}；附近敵人改打你 ${c.rmb.taunt} 秒（冷卻 ${c.rmb.cd} 秒）`,
        `被動：盾牌擋下正面飛來的子彈`];
    },
  },
};
const CHAR_IDS = Object.keys(CHARS);
// 招式代號 → 招式資料：用 types.js 的 moveDef(玩家, 代號)（招式會被加工）
