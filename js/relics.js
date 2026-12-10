// DECKSTRIKE · relics.js：遺物＝改「牌組怎麼運作」的規則
//   不做「達成條件 → 乘倍率」、不做自己放出東西（見 docs/設計方向.md「不採用的想法」）。
//   每人自己的，存在 Run.relics[slot]（房主是正本）。效果寫在用到的地方，這裡只放表和查詢：
//     sidestep：stepPlayer 衝刺時 skipCard　finale：peekCards 標 big
//     riposte：自己被打中時（onMyHurt）下一張加格擋　triple：融合（RUN_OPS.fuse 的 fuseN、fuseCapOf）
//     reverse、twin、grow：fillPile 排一輪時　tireless：startCard 翻完一輪的冷卻　recall：startRmb　dashcut：stepPlayer 衝刺結束
//     uses：房間中間的東西每人多用幾次（objUses）
'use strict';

const RELICS = {
  sidestep: { name: '閃身', col: '#6bff8f', text: () => '衝刺會跳過下一張牌（不想要的那一刀，用衝刺跳掉）' },
  finale: { name: '收尾', col: '#ffd84d', text: () => `牌組每翻完一輪，最後一張的範圍 ×${CFG.CARD.big}` },
  riposte: { name: '反擊架式', col: '#ff8a3d', text: () => `被打中時，下一張加上格擋：${TRAITS.parry.text()}（只管下一張）` },
  triple: { name: '三融', col: '#d090ff', text: () => `融合時可以放三張牌，一張牌最多 ${CFG.CARD.fuseMax} → ${CFG.CARD.fuseMax + 1} 段` },
  reverse: { name: '倒轉', col: '#8ab4ff', text: () => '每翻完一輪，順序反過來（第一張和最後一張輪流換）' },
  twin: { name: '雙起手', col: '#ff9ec8', text: () => '一輪的第一張連出兩次' },
  tireless: { name: '不喘氣', col: '#b8f070', text: () => `翻完一輪不用等 ${CFG.DECK.wrap} 秒（牌上寫的「出完多等」照算）` },
  recall: { name: '歸位', col: '#f0e090', text: () => '按右鍵之後，下一張回到第一張' },
  dashcut: { name: '衝刺接招', col: '#ff6b6b', text: () => '衝刺結束時，下一張自動往衝的方向出手' },
  refuse: { name: '再融', col: '#b088ff', uses: { fusion: 1 }, text: () => '融合台可以用兩次' },
  grow: { name: '增生', col: '#5fd0a0', text: () => `每翻完一輪，第一張多複製一張（只在這間房間，最多 +${CFG.DECK.growMax} 張）` },
};
const RELIC_IDS = Object.keys(RELICS);

const relicsOf = slot => (Run.relics && Run.relics[slot]) || [];
const hasRelic = (slot, id) => relicsOf(slot).includes(id);
const previewN = () => CFG.DECK.preview;
const fuseCapOf = slot => CFG.CARD.fuseMax + (hasRelic(slot, 'triple') ? 1 : 0);
const fuseN = slot => (hasRelic(slot, 'triple') ? 3 : 2);   // 幾張一起融

// 自己被打中（自己電腦收到 hurt 事件時）：反擊架式
function onMyHurt(p) { if (hasRelic(p.slot, 'riposte')) p.guardNext = 1; }
