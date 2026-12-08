// DECKSTRIKE · relics.js：遺物＝改「牌組怎麼運作」的規則
//   不做「達成條件 → 乘倍率」、不做自己放出東西（見 docs/設計方向.md「不採用的想法」）。
//   每人自己的，存在 Run.relics[slot]（房主是正本）。效果寫在用到的地方，這裡只放表和查詢：
//     opener：stepPlayer 停手夠久就回到第一張　sidestep：stepPlayer 衝刺時 skipCard　finale：peekCards 標 big
//     riposte：自己被打中時（onMyHurt）換下一張　triple：融合（RUN_OPS.fuse 的 fuseN、maxTrOf）
'use strict';

const RELICS = {
  opener: { name: '起手式', col: '#4fd1ff', text: () => `停手 ${CFG.DECK.reset} 秒，下一張回到第一張（每次開打都從你排的第一招開始）` },
  sidestep: { name: '閃身', col: '#6bff8f', text: () => '衝刺會跳過下一張牌（不想要的那一刀，用衝刺跳掉）' },
  finale: { name: '收尾', col: '#ffd84d', text: () => `牌組每翻完一輪，最後一張的範圍 ×${CFG.CARD.big}` },
  riposte: { name: '反擊架式', col: '#ff8a3d', text: () => `被打中時，下一張換成「${CARDS.parry.name}」（${TRAITS.parry.text()}）` },
  triple: { name: '三融', col: '#d090ff', text: () => `融合時可以放三張牌，特性上限 ${CFG.CARD.maxTr} → ${CFG.CARD.maxTr + 1}` },
};
const RELIC_IDS = Object.keys(RELICS);

const relicsOf = slot => (Run.relics && Run.relics[slot]) || [];
const hasRelic = (slot, id) => relicsOf(slot).includes(id);
const previewN = () => CFG.DECK.preview;
const maxTrOf = slot => CFG.CARD.maxTr + (hasRelic(slot, 'triple') ? 1 : 0);
const fuseN = slot => (hasRelic(slot, 'triple') ? 3 : 2);   // 幾張一起融

// 自己被打中（自己電腦收到 hurt 事件時）：反擊架式
function onMyHurt(p) { if (hasRelic(p.slot, 'riposte')) p.force = 'parry'; }
