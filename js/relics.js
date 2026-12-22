// DECKSTRIKE · relics.js：遺物＝改「牌組怎麼運作」的規則
//   不做「達成條件 → 乘倍率」、不做自己放出東西（見 docs/設計方向.md「不採用的想法」）。
//   每人自己的，存在 Run.relics[slot]（房主是正本）。效果寫在用到的地方，這裡只放表和查詢：
//     sidestep：stepPlayer 衝刺時 skipCard　finale：peekCards 標 big
//     riposte：自己被打中時（onMyHurt）下一張加格擋　twin：fillPile 排一輪時　recall：startRmb
//     stat：加數值（relicStats），血量上限、防禦、走路、衝刺急速
'use strict';

const RELICS = {
  sidestep: { name: '閃身', col: '#6bff8f', text: () => '衝刺跳過下一張' },
  finale: { name: '壓軸', col: '#ffd84d', text: () => `每輪最後一張範圍 ×${CFG.CARD.big}` },
  riposte: { name: '反擊架式', col: '#ff8a3d', text: () => `被打中時，下一張加格擋：${TRAITS.parry.text()}` },
  twin: { name: '雙起手', col: '#ff9ec8', text: () => '每輪第一張出兩次' },
  recall: { name: '歸位', col: '#f0e090', text: () => '按右鍵後回第一張' },
  coffin: { name: '厚棺', col: '#c8b898', stat: { hp: 25 }, text: () => '血量上限 +25' },
  bonemail: { name: '骨甲', col: '#d8d0c0', stat: { def: 20 }, text: () => '防禦 +20（受傷 ×100/120）' },
  boots: { name: '輕靴', col: '#8fd8ff', stat: { speed: 0.12 }, text: () => '走路 +12%' },
  gale: { name: '疾風', col: '#6bffd0', stat: { dash: 25 }, text: () => '衝刺急速 +25（衝刺冷卻 ×100/125）' },
};
const RELIC_IDS = Object.keys(RELICS);

const relicsOf = slot => (Run.relics && Run.relics[slot]) || [];
const hasRelic = (slot, id) => relicsOf(slot).includes(id);
const previewN = () => CFG.DECK.preview;

// 自己被打中（自己電腦收到 hurt 事件時）：反擊架式
function onMyHurt(p) { finHurtMe(p); if (hasRelic(p.slot, 'riposte')) p.guardNext = 1; }

// 遺物加的數值（同種疊加）：{ hp 血量上限, def 防禦, speed 走路, dash 衝刺急速 }
const STAT_KEYS = ['hp', 'def', 'speed', 'dash'];
function relicStats(slot) {
  const S = {};
  for (const k of STAT_KEYS) S[k] = 0;
  for (const id of relicsOf(slot)) for (const k in RELICS[id].stat || {}) S[k] += RELICS[id].stat[k];
  return S;
}
const haste = h => 100 / (100 + (h || 0));   // 急速、防禦：×100/(100+數字)（疊多少都不會到 0）
// 血量上限照遺物改（多了血也跟著多，少了不超過上限）；房主每一步跑
function syncMaxHp(p) {
  const want = charHp(p.char) + relicStats(p.slot).hp;
  if (p.maxhp === want) return;
  if (want > p.maxhp && !p.down) p.hp += want - p.maxhp;
  p.maxhp = want; p.hp = Math.min(p.hp, want);
}
