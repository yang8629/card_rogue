// DECKSTRIKE · relics.js：遺物＝改「牌組怎麼運作」的規則
//   不做「達成條件 → 乘倍率」、不做自己放出東西（見 docs/設計方向.md「不採用的想法」）。
//   每人自己的，存在 Run.relics[slot]（房主是正本）。效果寫在用到的地方，這裡只放表和查詢：
//     sidestep：stepPlayer 衝刺時 skipCard　finale：peekCards 標 big
//     riposte：自己被打中時（onMyHurt）下一張加格擋　twin：fillPile 排一輪時　recall：startRmb
//     quick：衝刺時 finQuick　cloth、loop、bones、thick：哪裡算一串（rowRule → finish.js finChains）　both：startRmb　joint：隊友收尾時記 p.mateC、duoStart 帶　seal：finStart 先存、按右鍵 finRelease　light：peekCards、rowsAfter（rows.max）
//     egg、fang、crown、eye、bell：cellar.js
//     blind：moveDef blindDef、render.js 不畫下一招　cup：cellar.js relicKill、不能喝不能買水瓶　candle：房主 candleNote（finish.js）　dice：giveOffer（floor.js）　stone、offer：mul
//     cost 代價那一句（有代價的才有）　lock 地窖掀開才抽得到（cellar.js）　king 有代價的（只有王掉：三選一固定兩個，kingMix）　team 只在多人出　not 有了它就不出　got 拿到的時候做一次
//     mul：乘數值（relicMul）：hp 血量上限、hurt 受傷、dash 衝刺冷卻、dmg 所有傷害（走 meta.js dmgUp）
//     stat：加數值（relicStats），血量上限、防禦、走路、衝刺急速
'use strict';

const RELICS = {
  sidestep: { name: '閃身', col: '#6bff8f', text: () => '衝刺跳過下一張' },
  finale: { name: '壓軸', col: '#ffd84d', text: () => `每輪最後一張範圍 ×${CFG.CARD.big}` },
  riposte: { name: '反擊架式', col: '#ff8a3d', text: () => `被打中：下一張加格擋（${TRAITS.parry.text()}）` },
  twin: { name: '雙起手', col: '#ff9ec8', text: () => '每輪第一張出兩次' },
  recall: { name: '歸位', col: '#f0e090', text: () => '按右鍵後回第一張' },
  coffin: { name: '厚棺', col: '#c8b898', stat: { hp: 25 }, text: () => '血量上限 +25' },
  bonemail: { name: '骨甲', col: '#d8d0c0', stat: { def: 20 }, text: () => '防禦 +20（受傷 ×100/120）' },
  boots: { name: '輕靴', col: '#8fd8ff', stat: { speed: 0.12 }, text: () => '走路 +12%' },
  gale: { name: '疾風', col: '#6bffd0', stat: { dash: 25 }, text: () => '衝刺急速 +25（衝刺冷卻 ×100/125）' },
  quick: { name: '急收', col: '#ffb02e', lock: 1, text: () => '一串打了 2 張以上時衝刺，馬上放這串的收尾' },
  cloth: { name: '染血布', col: '#e5484d', lock: 1, text: () => '基本牌算前一張的顏色，也算張數' },
  loop: { name: '頭尾相連', col: '#d8a040', lock: 1, text: () => '這輪最後一串和下一輪第一串同色，就接成一串' },
  both: { name: '左右開弓', col: '#4fa3ff', lock: 1, text: () => '按右鍵時，左鍵的下一張一起打出來' },
  bones: { name: '雙生骨', col: '#d8d0c0', lock: 1, text: () => '同一招重複放，也算這串的張數' },
  joint: { name: '合葬', col: '#8fb8d8', team: 1, lock: 1, text: () => `收尾多做隊友剛放的那色動作（${CFG.FINISH.mate} 秒內，顏色不同才有；他放藍、你放紅＝先衝過去再砸）` },
  seal: { name: '封棺', col: '#b08a5c', king: 1, lock: 1, text: () => `收尾先存著，按右鍵一次全放；存滿 ${CFG.FINISH.seal.max} 個再收尾，最舊的先放出來`, cost: () => '沒存滿不會自己放；換房間、倒地就沒了' },
  thick: { name: '厚葬', col: '#9a9ea8', king: 1, not: 'light', lock: 1, text: () => `${CFG.FINISH.thick.min} 種招以上的收尾放兩次，第二次 ${CFG.FINISH.thick.part * 100}% 傷害`, cost: () => `2、${CFG.FINISH.thick.min - 1} 種招的串不收尾` },
  light: { name: '輕裝', col: '#8fd8ff', king: 1, not: 'thick', lock: 1, text: () => '打完一輪不用停', cost: () => `左鍵最多排 ${CFG.FINISH.light} 招`,
    got(slot) { const rw = Run.rows[slot], G = finGroups(rw.left); rw.max = CFG.FINISH.light; rw.left = finFlat(G.slice(0, rw.max)); rw.bag.push(...finFlat(G.slice(rw.max))); syncDeck(slot); } },
  blind: { name: '蒙眼布', col: '#c8b898', king: 1, text: () => `左鍵出招快 ${pctN(CFG.RELIC.blind - 1)}`, cost: () => '看不到下一招是什麼' },
  cup: { name: '嗜血杯', col: '#e5484d', king: 1, text: () => `自己打死一隻怪，回 ${CFG.RELIC.cup} 血`, cost: () => '不能喝紅水瓶' },
  stone: { name: '石衣', col: '#9a9ea8', king: 1, mul: () => CFG.RELIC.stone, text: () => `受傷 ×${CFG.RELIC.stone.hurt}`, cost: () => `衝刺冷卻 ${CFG.PLAYER.dash.cd} → ${+(CFG.PLAYER.dash.cd * CFG.RELIC.stone.dash).toFixed(1)} 秒` },
  offer: { name: '獻祭刀', col: '#ff6a4a', king: 1, mul: () => CFG.RELIC.offer, text: () => `所有傷害 ×${CFG.RELIC.offer.dmg}`, cost: () => `血量上限 ×${CFG.RELIC.offer.hp}` },
  candle: { name: '雙色燭', col: '#ffb02e', king: 1, text: () => `收尾跟上一次不同色：傷害 ×${CFG.RELIC.candle.diff}`, cost: () => `跟上一次同色：傷害 ×${CFG.RELIC.candle.same}` },
  dice: { name: '骰子', col: '#f3e6cc', king: 1, text: () => `選招式、強化時，直接給你 ${CFG.RELIC.dice} 個`, cost: () => '不能挑，隨機給；不能重抽', got(slot) { for (const o of Run.offers[slot]) if (diceable(o)) Object.assign(o, diceRoll(o)); } },
  egg: { name: '蟲卵', col: '#c9e07a', lock: 1, text: () => `每打死 ${CFG.CELLAR.egg.n} 隻，孵一隻小蟲幫你咬 ${CFG.CELLAR.egg.life} 秒，最多 ${CFG.CELLAR.egg.max} 隻` },
  fang: { name: '巨蟲牙', col: '#e0c090', lock: 1, text: () => `衝刺停下的地方往前冒${'零一二三四'[CFG.CELLAR.fang.n]}根刺，傷害跟基本牌一下一樣` },
  crown: { name: '王冠', col: '#ffd84d', lock: 1, text: () => `精英和王每少四分之一的血，全隊回 ${pctN(CFG.CELLAR.crown)} 血` },
  eye: { name: '獨眼骷髏', col: '#ff8ad8', lock: 1, text: () => '三選一都變四選一' },
  bell: { name: '招魂鈴', col: '#8fd8ff', lock: 1, text: () => `每層第一次被打倒時留 1 血、無敵 ${CFG.CELLAR.bell} 秒` },
};
const RELIC_IDS = Object.keys(RELICS);
const SHELF_IDS = RELIC_IDS.filter(id => RELICS[id].lock || !RELICS[id].king);   // 小屋遺物架上擺的：不能帶、也不用掀開的（有代價的第二批）不擺

const relicsOf = slot => (Run.relics && Run.relics[slot]) || [];
const hasRelic = (slot, id) => relicsOf(slot).includes(id);
// 遺物改了哪裡算一串（finish.js finChains 的 R）；slot 直接給一副牌（還沒開局）＝沒有遺物
const ROW_RULES = { cloth: 'c', bones: 'b', loop: 'o', thick: 't', quick: 'q' };
const rowRule = slot => { let s = ''; for (const id of relicsOf(slot)) s += ROW_RULES[id] || ''; return s; };
// 這個人現在抽得到哪些：boss 王掉的（有代價的只有王掉）
const relicFits = (id, boss, slot) => { const X = RELICS[id]; return (!X.king || !!boss) && !(X.team && soloRun()) && (!X.lock || (slot ? opened(slot, id) : openedAny(id))); };   // 沒給 slot（商店，全隊一個貨架）：隊裡有人掀開就會賣
const relicPool = (slot, boss) => RELIC_IDS.filter(id => relicFits(id, boss, slot) && !hasRelic(slot, id) && !hasRelic(slot, RELICS[id].not));
function gainRelic(slot, id) { if (hasRelic(slot, id)) return false; Run.relics[slot].push(id); if (RELICS[id].got) RELICS[id].got(slot); return true; }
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
// 遺物乘的數值（同種相乘）：沒有＝1
const relicMul = (slot, k) => relicsOf(slot).reduce((v, id) => { const M = RELICS[id].mul && RELICS[id].mul(); return M && M[k] ? v * M[k] : v; }, 1);
const maxHpOf = p => Math.round((baseHp(p) + relicStats(p.slot).hp) * relicMul(p.slot, 'hp'));   // 血量上限（變強、遺物都算）
const hurtOf = slot => haste(relicStats(slot).def) * relicMul(slot, 'hurt');   // 受傷 ×多少
const dashCdOf = slot => CFG.PLAYER.dash.cd * haste(relicStats(slot).dash) * relicMul(slot, 'dash');   // 衝刺冷卻幾秒
const haste = h => 100 / (100 + (h || 0));   // 急速、防禦：×100/(100+數字)（疊多少都不會到 0）
// 血量上限照遺物改（多了血也跟著多，少了不超過上限）；房主每一步跑
function syncMaxHp(p) {
  const want = maxHpOf(p);
  if (p.maxhp === want) return;
  if (want > p.maxhp && !p.down) p.hp += want - p.maxhp;
  p.maxhp = want; p.hp = Math.min(p.hp, want);
}
