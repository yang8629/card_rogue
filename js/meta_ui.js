// DECKSTRIKE · meta_ui.js：場外成長的畫面（樣子：docs/畫面規範.md「結算・場外成長」「重抽」「開局 4 選 1」；規則 meta.js、存檔 save.js）
//   結算下面那一條 MetaUI.result、三選一的「重抽」MetaUI.foot、每一級給什麼 metaRows
'use strict';

const META_PAL = { K: '#0a0705', B: '#f3e6cc', b: '#b8a88c', X: '#ff8a3d', H: '#9a9ea8', h: '#5e626c', W: '#8a6a48', D: '#5a4430', G: '#d8a040', S: '#4a3e32', R: '#e5484d', 1: '#3e4452', 2: '#7c8698', 3: '#b8c0cc', 4: '#e6e8ea', 5: '#ffffff' };
const mpx = rows => pixSvg(rows, META_PAL);
const PIX_SOUL = mpx(['.....1......', '.....21.....', '....122.....', '...12321..1.', '...233321.1.', '..12344321..', '.123444432..', '.23451544321', '.23411441432', '.12444444321', '..123443321.', '....11111...']);   // 魂：跟第 3 層的魂火同一種骨白灰火，中間一張臉
const PIX_DIE = mpx(['.KKKKKKKKKK.', 'KBBBBBBBBBbK', 'KBKKBBBKKBbK', 'KBKKBBBKKBbK', 'KBBBBBBBBBbK', 'KBBBBKKBBBbK', 'KBBBBKKBBBbK', 'KBBBBBBBBBbK', 'KBKKBBBKKBbK', 'KBKKBBBKKBbK', 'KbbbbbbbbbbK', '.KKKKKKKKKK.']);
const PIX_DIE2 = mpx(['.......KKKKK', '.......KBBBK', '..KKKKKKKBKK', '.KBBBBBBKBBK', '.KBKBBKBKKBK', '.KBBBBBBKBBK', '.KBBBBBBKKKK', '.KBKBBKBK...', '.KBBBBBBK...', '..KKKKKK....', '............', '............']);
const PIX_FOUR = mpx(['KKK.KKK.KKK.KKKK', 'KBK.KBK.KBK.KXXK', 'KBK.KBK.KBK.KXXK', 'KBK.KBK.KBK.KXXK', 'KBK.KBK.KBK.KXXK', 'KBK.KBK.KBK.KXXK', 'KKK.KKK.KKK.KKKK']);
const PIX_BAG = mpx(['...KK..KK...', '..KWWKKWWK..', '...KWWWWK...', '..KKGGGGKK..', '...KWWWWK...', '..KWWWWWDK..', '.KWWWBBWWDK.', '.KWWBBBBWDK.', '.KWWWBBWWDK.', '.KWWWBBWWDK.', '..KDDDDDDK..', '...KKKKKK...']);
// 每一級給什麼：[級, 圖示, 名字, 說明]
const metaRows = ch => { const K = CHAR_META[ch], S = K.start, c = CARD_COL[S[0]], T = RELICS[K.relic], rr = n => `一局一共 ${n} 次`; return [
  [META.at.pick4, PIX_FOUR, '開局多一張可選', '第一次選招 3 選 1 → 4 選 1'],
  [META.at.unlock, `<img src="${relicArtURL(K.relic, 48)}" alt="">`, T.name, '遺物解鎖'],
  [META.at.start2, `<span class="g2">${S.map(id => `<i style="--cc:${FIN_COLS[c].col};background-image:url(${cardArtURL(makeCard(id))})"></i>`).join('')}</span>`, '第二種開局', `${S.map(id => CARDS[id].name).join('＋')}，一開始就是${FIN_COLS[c].cn}串`],
  [META.at.reroll, PIX_DIE, '重抽 1 次', '三選一不喜歡，換一批'],
  [META.at.up, `<img src="${relicArtURL('_up', 48)}" alt="">`, '開局右鍵先升一級', '從右鍵升級裡 3 選 1'],
  [META.at.boost, `<img class="px" src="${boostIconURL('big')}" alt="">`, '開局帶一張強化', '1 級，3 選 1'],
  [META.at.relic, PIX_BAG, '開局帶一個遺物', '解鎖過的自己挑（有代價的不行）'],
  [META.at.reroll2, PIX_DIE2, '重抽再多 1 次', rr(2)],
  [META.at.ult, `<img src="${relicArtURL('_up', 48)}" alt="">`, `專屬大招：${CHARS[ch].ult.name}`, `集滿 ${CHARS[ch].ult.need} 個收尾按 R`],
]; };
const xpIn = xp => (lvOf(xp) >= META.maxLv ? META.xp : (xp || 0) % META.xp);   // 這一級裡練了多少
const MetaUI = {
  // 結算：表格下面一條，只寫自己的（Save.summary）
  result() {
    const old = $('resMeta'), R = Save.summary(Net.mySlot); if (old) old.remove(); if (!R) return;
    const a = R.from, b = R.to, own = CHAR_META[R.ch].relic, rel = R.relics.filter(id => id !== own);
    const it = [...metaRows(R.ch).filter(r => r[0] > a && r[0] <= b).map(([l, ic, n, t]) => [ic, n, l === META.at.unlock ? t : `${l} 級`]), ...rel.map(id => [`<img src="${relicArtURL(id, 48)}" alt="">`, RELICS[id].name, '遺物解鎖']), ...(R.top ? [[`<b class="gd">${R.top}</b>`, `難度 ${R.top}`, '可以選了']] : [])];
    $('resTable').insertAdjacentHTML('afterend', `<div id="resMeta"><div class="rs">${PIX_SOUL}<b>+${R.got}</b><span>魂</span></div><div class="rl"><b>${a === b ? `${b} 級` : `${a}<u></u>${b} 級`}</b><i class="gbar"><i style="width:${xpIn(R.xp1) / META.xp * 100}%"></i>${a === b ? `<i class="old" style="width:${xpIn(R.xp0) / META.xp * 100}%"></i>` : ''}</i><small>${b >= META.maxLv ? '練滿了' : `下一級還差 ${META.xp - xpIn(R.xp1)}`}</small></div>${it.map(([ic, n, t]) => `<div class="rn"><span class="gi">${ic}</span><b>${n}</b><span>${t}</span></div>`).join('')}</div>`);
  },
  // 三選一最下面那排：重抽（還有次數才有）＋都不要（no 沒有就不放）
  foot(o, no) {
    const rr = canReroll(Net.mySlot, o) ? `<button class="btn rr" data-rr="1">${PIX_DIE}重抽<small>剩 ${metaOf(Net.mySlot).rr} 次</small><span class="key">R</span></button>` : '', x = no ? '<button class="btn ghost" data-pick="0,-1">都不要</button>' : '';
    return rr ? `<div class="pfoot">${rr}${x}</div>` : x;
  },
};
