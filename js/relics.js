// DECKSTRIKE · relics.js：遺物＝改「牌組怎麼運作」的規則
//   不做「達成條件 → 乘倍率」、不做自己放出東西（見 docs/設計方向.md「不採用的想法」）。
//   每人自己的，存在 Run.relics[slot]（房主是正本）。效果寫在用到的地方，這裡只放表和查詢：
//     sidestep：stepPlayer 衝刺時 skipCard　finale：peekCards 標 big
//     riposte：自己被打中時（onMyHurt）下一張加格擋　triple：融合（RUN_OPS.fuse 的 fuseN、fuseCapOf）
//     reverse、twin、grow：fillPile 排一輪時　tireless：startCard 翻完一輪的冷卻　recall：startRmb　dashcut：stepPlayer 衝刺結束
//     uses：房間中間的東西每人多用幾次（objUses）
'use strict';

const RELICS = {
  sidestep: { name: '閃身', col: '#6bff8f', text: () => '衝刺跳過下一張' },
  finale: { name: '收尾', col: '#ffd84d', text: () => `每輪最後一張範圍 ×${CFG.CARD.big}` },
  riposte: { name: '反擊架式', col: '#ff8a3d', text: () => `被打中時，下一張加格擋：${TRAITS.parry.text()}` },
  triple: { name: '三融', col: '#d090ff', text: () => `融合可放三張，最多 ${CFG.CARD.fuseMax + 1} 段` },
  reverse: { name: '倒轉', col: '#8ab4ff', text: () => '每輪順序反過來' },
  twin: { name: '雙起手', col: '#ff9ec8', text: () => '每輪第一張出兩次' },
  tireless: { name: '不喘氣', col: '#b8f070', text: () => `翻完一輪不等 ${CFG.DECK.wrap} 秒` },
  recall: { name: '歸位', col: '#f0e090', text: () => '按右鍵後回第一張' },
  dashcut: { name: '衝刺接招', col: '#ff6b6b', text: () => '衝刺結束自動出下一張' },
  refuse: { name: '再融', col: '#b088ff', uses: { fusion: 1 }, text: () => '融合台可用兩次' },
  grow: { name: '增生', col: '#5fd0a0', text: () => `每輪第一張多複製一張，限這間，最多 +${CFG.DECK.growMax}` },
};
const RELIC_IDS = Object.keys(RELICS);

const relicsOf = slot => (Run.relics && Run.relics[slot]) || [];
const hasRelic = (slot, id) => relicsOf(slot).includes(id);
const previewN = () => CFG.DECK.preview;
const fuseCapOf = slot => CFG.CARD.fuseMax + (hasRelic(slot, 'triple') ? 1 : 0);
const fuseN = slot => (hasRelic(slot, 'triple') ? 3 : 2);   // 幾張一起融

// 自己被打中（自己電腦收到 hurt 事件時）：反擊架式
function onMyHurt(p) { if (hasRelic(p.slot, 'riposte')) p.guardNext = 1; }
