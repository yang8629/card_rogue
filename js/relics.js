// DECKSTRIKE · relics.js：遺物＝改「牌組怎麼運作」的規則
//   不做「達成條件 → 乘倍率」、不做自己放出東西（見 docs/設計方向.md「不採用的想法」）。
//   每人自己的，存在 Run.relics[slot]（房主是正本）。效果寫在用到的地方，這裡只放表和查詢：
//     sidestep：stepPlayer 衝刺時 skipCard　finale：peekCards 標 big
//     riposte：自己被打中時（onMyHurt）下一張加格擋
//     reverse、twin、grow：fillPile 排一輪時　recall：startRmb　dashcut：comboCut（紅、黃的喘裡衝刺不斷招）
//     uses：房間中間的東西每人多用幾次（objUses）
'use strict';

const RELICS = {
  sidestep: { name: '閃身', col: '#6bff8f', text: () => '衝刺跳過下一張（藍的喘裡衝刺：跳過這招的下一下）' },
  finale: { name: '收尾', col: '#ffd84d', text: () => `每輪最後一張範圍 ×${CFG.CARD.big}` },
  riposte: { name: '反擊架式', col: '#ff8a3d', text: () => `被打中時，下一張加格擋：${TRAITS.parry.text()}` },
  reverse: { name: '倒轉', col: '#8ab4ff', text: () => '每輪順序反過來' },
  twin: { name: '雙起手', col: '#ff9ec8', text: () => '每輪第一張出兩次' },
  recall: { name: '歸位', col: '#f0e090', text: () => '按右鍵後回第一張' },
  dashcut: { name: '衝刺接招', col: '#ff6b6b', text: () => '紅、黃的喘裡衝刺也不斷招，衝刺停下接著出' },
  refuse: { name: '再融', col: '#b088ff', uses: { fusion: 1 }, text: () => '融合台可用兩次' },
  grow: { name: '增生', col: '#5fd0a0', text: () => `每輪第一張多複製一張，限這間，最多 +${CFG.DECK.growMax}` },
  // 招式牌＋強化牌：沒有寶石，血量、防禦、移動從這四個拿（stat 加在 gemStats 上）
  coffin: { name: '厚棺', col: '#c8b898', stat: { hp: 25 }, text: () => '血量上限 +25' },
  bonemail: { name: '骨甲', col: '#d8d0c0', stat: { def: 20 }, text: () => '防禦 +20（受傷 ×100/120）' },
  boots: { name: '輕靴', col: '#8fd8ff', stat: { speed: 0.12 }, text: () => '走路 +12%' },
  gale: { name: '疾風', col: '#6bffd0', stat: { dash: 25 }, text: () => '衝刺急速 +25（衝刺冷卻 ×100/125）' },
};
// rule：'boost' 只給招式牌＋強化牌名單裡的角色、'old' 只給不在名單的（CFG.BOOST.chars）
for (const id of ['reverse', 'refuse', 'dashcut', 'grow']) RELICS[id].rule = 'old';
for (const id of ['coffin', 'bonemail', 'boots', 'gale']) RELICS[id].rule = 'boost';
const relicFits = (id, slot) => !RELICS[id].rule || (RELICS[id].rule === 'boost') === boostOn(slot);
const RELIC_IDS = Object.keys(RELICS);

const relicsOf = slot => (Run.relics && Run.relics[slot]) || [];
const hasRelic = (slot, id) => relicsOf(slot).includes(id);
const previewN = () => CFG.DECK.preview;

// 自己被打中（自己電腦收到 hurt 事件時）：反擊架式
function onMyHurt(p) { if (hasRelic(p.slot, 'riposte')) p.guardNext = 1; }
