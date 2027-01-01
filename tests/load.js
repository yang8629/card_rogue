// 在 Node 裡載入遊戲的規則（不含畫面、網路），給模擬和檢查用
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RULE_FILES = ['config.js', 'chars.js', 'sim.js', 'cards.js', 'finish.js', 'ult.js', 'alt.js', 'relics.js', 'cellar.js', 'meta.js', 'floor.js', 'terrain.js', 'table.js', 'enemies.js', 'tomb_foes.js', 'boss.js', 'king.js', 'queen.js', 'golem.js', 'priest.js', 'power.js', 'train.js', 'hut.js'];

function loadGame() {
  const ctx = vm.createContext({ console, Math, performance: { now: () => Date.now() } });
  for (const f of RULE_FILES) {
    const src = fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
    vm.runInContext(src, ctx, { filename: f });
  }
  // 頂層的 const 不會掛在 ctx 上：用一段程式把要的名字拿出來
  const out = vm.runInContext('({ CFG, W, hasFx, CARD_FX, CHARS, CHAR_IDS, ENEMIES, ROOM_KINDS, BOSSES, worldStart, worldUpdate, Run, RUN_OPS, runOp, runAuto, autoDoor, CARDS, TRAITS, TRAIT_IDS, RELICS, RELIC_IDS, cardDef, moveDef, cardText, cardName, makeCard, roomOf, fightRoom, canEnter, flowDone, ROOM_FLOW, roomCalm, openDoors, doorPos, crackPos, enterRoom, startFloor, playerBySlot, stepPlayer, applyAct, runSteps, applyOwnFx, allEnemies, alivePlayers, angTo, angDiff, dist })', ctx);
  out.vm = name => vm.runInContext(name, ctx);   // 拿其他頂層的名字
  return out;
}
// 測試用：開局那次選牌直接選好（每個角色固定一張，結果才會每次一樣），牌組＝基本牌＋這張
const FIRST = { blade: 'zap', alch: 'knife', guard: 'shove', gunner: 'aimshot', medic: 'clamp', great: 'bigcharge', digger: 'spade' };
function pickFirst(G) {
  for (const s of G.Run.order) { G.Run.offers[s] = []; G.Run.rows[s].left.push(G.makeCard(FIRST[G.Run.chars[s]])); G.vm('syncDeck')(s); }
}
module.exports = { loadGame, pickFirst, FIRST };
