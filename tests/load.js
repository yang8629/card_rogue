// 在 Node 裡載入遊戲的規則（不含畫面、網路），給模擬和檢查用
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RULE_FILES = ['config.js', 'chars.js', 'sim.js', 'factory.js', 'types.js', 'enemies.js', 'boss.js'];

function loadGame() {
  const ctx = vm.createContext({ console, Math, performance: { now: () => Date.now() } });
  for (const f of RULE_FILES) {
    const src = fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
    vm.runInContext(src, ctx, { filename: f });
  }
  // 頂層的 const 不會掛在 ctx 上：用一段程式把要的名字拿出來
  const out = vm.runInContext('({ CFG, W, CHARS, CHAR_IDS, ENEMIES, ROOM_TYPES, BOSSES, worldStart, worldUpdate, Fac, FAC_OPS, PLAY_TYPES, BONUSES, MODS, TYPE_IDS, applyCard, moveDef, moveSet, moveText, cardText, cardName, facOp, facAuto, jumpToBoss, playerBySlot, stepPlayer, applyAct, allEnemies, alivePlayers, angTo, angDiff, dist })', ctx);
  out.vm = name => vm.runInContext(name, ctx);   // 拿其他頂層的名字
  return out;
}
module.exports = { loadGame };
