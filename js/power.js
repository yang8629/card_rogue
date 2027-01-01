// DECKSTRIKE · power.js：王的力量（規則；數字都在這裡）。打倒過哪隻王，小屋就能帶牠的力量出門；打架時按 F，全隊都有，全隊每層共用一次
//   每個人帶哪隻、幾級：metaOf(slot).pow、.powLv（存檔算好送來，meta.js 檢查）。只在自己的關卡裡有
//   W.pow＝{ k 哪隻王, t 剩幾秒, dur 總長, by 誰按的 }，沒開是 null；W.powUsed＝這層用過了。房主算，快照送給隊友
//   各自在哪裡生效：蟲母 hurtPlayer、pushPlayer；蛛后 powSlow（怪、王、紅圈）；巨蟲、墓王 powMine（自己電腦的衝刺、左鍵冷卻）、墓王還有 stopAfter；巨像 stepPlayer 走路；祭司 powFin（放收尾）
'use strict';

const POWERS = {
  mother: { boss: '蟲母', name: '蟲母的力量', text: '全隊受傷少 25%、不會被打退', ramp: 'soil', hurt: 0.75 },
  queen: { boss: '墓穴蛛后', name: '蛛后的力量', text: '怪慢 20%、王慢 10%', ramp: 'soul', foe: 0.8, king: 0.9 },
  worm: { boss: '鑽地巨蟲', name: '巨蟲的力量', text: '全隊衝刺 1.5 秒就能再衝', ramp: 'soil', dash: 1.5 },
  golem: { boss: '拼骨巨像', name: '巨像的力量', text: '全隊邊打邊走只慢一點', ramp: 'soul', walk: 0.8 },
  king: { boss: '墓王', name: '墓王的力量', text: '全隊換色不用停', ramp: 'soul' },
  priest: { boss: '熄燈祭司', name: '祭司的力量', text: '放收尾的人護甲 +3', ramp: 'soul', arm: 3 },
};
const POWER_IDS = Object.keys(POWERS), POWER_NEED = [1, 4, 10], POWER_SEC = [5, 6, 8];   // 打倒幾次到第 1、2、3 級；各幾秒
const powerLv = n => POWER_NEED.filter(x => n >= x).length;
const powerWin = grade => (grade >= 3 ? 2 : 1);   // 難度 3 以上打倒一次算兩次
const HUT_POWER = [['mother', -113, -76], ['queen', -81, -76], ['worm', 81, -76], ['golem', 113, -76], ['king', -97, -34], ['priest', 97, -34]];   // 小屋牆上擺哪（格；原點＝大門正中間的牆腳）：第 1 層左上、第 2 層右上、第 3 層下面一左一右
const powOf = p => (p && metaOf(p.slot).pow) || '';
const powOn = k => !!W.pow && W.pow.t > 0 && W.pow.k === k;
// 現在能不能按：帶著、站著、這層還沒用過、這間正在打
function powCan(p) { const r = p && Run.rooms[p.room]; return !!powOf(p) && !p.down && !p.gone && !W.powUsed && !Run.hut && !Run.train && !!r && p.room === W.room && isFight(r) && !flowDone(r); }
ACT_APPLY.pow = p => {
  if (!powCan(p)) return; const m = metaOf(p.slot), dur = POWER_SEC[m.powLv - 1] || POWER_SEC[0];
  W.pow = { k: m.pow, t: dur, dur, by: p.slot }; W.powUsed = 1; emitFx({ k: 'power', s: p.slot, b: m.pow });
};
FIGHT_ACTS.add('pow');
function powStep(dt) { if (W.pow && (W.pow.t -= dt) <= 0) W.pow = null; }
const powReset = () => { W.pow = null; W.powUsed = 0; };   // 換層才能再用
// 出招時走路剩幾成：巨像開著最少 0.8，本來就比較快的人（遊俠不減速）照自己的
const actWalk = p => { const V = passiveOf(p), k = V.noSlow ? 1 : V.actSlow || CFG.PLAYER.actSlow; return powOn('golem') ? Math.max(k, POWERS.golem.walk) : k; };
const powSlow = boss => (powOn('queen') ? POWERS.queen[boss ? 'king' : 'foe'] : 1);
// 祭司：房主收到「放了收尾」（跟大招集格同一個地方；厚葬的第二次、打完的房間不算）
function powFin(p, key) { const x = FIN_PART.exec(key); if (powOn('priest') && x && !x[2] && p.room === W.room && !roomCalm(roomOf(p))) { p.armor = Math.min(S.armor.max, p.armor + POWERS.priest.arm); emitFx({ k: 'powwax', s: p.slot }); } }
// 自己的角色每一步：巨蟲開著冷卻最多剩 1.5 秒；墓王開著，換色正在停的馬上不停（打完一輪的停、牌自己的冷卻照等）
function powMine(p) {
  if (powOn('worm')) p.dashCd = Math.min(p.dashCd, POWERS.worm.dash);
  if (powOn('king') && p.lcd > 0 && p.lcdStop > 0 && p.lcdWhy !== 'lap') { p.lcd = Math.min(p.lcd, p.lcdMax - p.lcdStop); p.lcdStop = 0; }
}
