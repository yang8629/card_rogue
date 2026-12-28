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
// 專屬大招（META.at.ult 級）：圖示、一句說明
const PIX_ULT = {
  blade: mpx(['.......5......','......4.......','.....54......5','...344.....45.','...44.....454.','..44.3...454..','.45...34454...','.4....4454...5','5.....4544.45.','.....45443454.','....454..454..','...454..4543..','...54...54....','..5....5......']),
  great: mpx(['......KK......', '.....K5HK.....', '.....K5HK.....', '.....K5HK.....', '..KKKK5HKKKK..', '.KHHHK5HKhhhK.', '.KHHHK5HKhhhK.', '.KHHHX5HXhhhK.', '.KHhHX5HXhShK.', '.KHHHXXXXhhhK.', '.KHHX.KK.XhhK.', '.KHX..KK..XhK.', '.KX...GG...XK.', 'KKK..KKKK..KKK']),
  alch: mpx(['....KKKKKK....', '..KK4444K4KK..', '.K4444444444K.', '.K4544444443K.', 'K455444444433K', 'K444444444433K', 'K44KKK44KKK33K', 'K44KKK44KKK33K', '.K4KKK44KKK3K.', '.K4444KK4433K.', '..KK444444KK..', '...K4K4K4K....', '...K3K3K3K....', '....KKKKKK....']),
  guard: mpx(['.KKKKKKKKKKKK.', '.K5444334444K.', '.K4222332222K.', '.K4222332222K.', '.K4222332222K.', '.K3333333333K.', '.K3333333333K.', '.K4222332222K.', '.K4222332222K.', '..K42233222K..', '..K42233222K..', '...K422332K...', '....KK33KK....', '......KK......']),
  gunner: mpx(['3..5....3...5.', '43.45...43..45', '.4..4....4...4', '..W..W....W...', '..W...W...W..5', '...W..W....W.4', '...W...W...W..', '5...W..W....W.', '45..W...W...W.', '.W...K..K....K', '.KK..KK.KK...K', '..K...K..K....', '.332.3323323..', '3222222222223.']),
  medic: mpx(['......GG......', '.....GBBG.....', '......BB......', '......BB......', '.G...GBBG...G.', 'GBBBBBBBBBBBBG', 'GBBBBBBBBBBBBG', '.G...GBBG...G.', '......BB......', '......BB......', '......BB......', '......BB......', '.....GBBG.....', '......GG......']),
  digger: mpx(['....KKKKKK....', '...K344443K...', '..K34444443K..', '..K344KK442K..', '..K344KK442K..', '..K34KKKK42K..', '..K344KK442K..', '..K344KK442K..', '..K344KK442K..', '..K344444X2K..', '..K34444XX2K..', '.KK3444X442KK.', 'KWDWWXWDWWXWDK', 'KDDXDDDXDDDXDK']),
};
const ultU = ch => CHARS[ch].ult, ULT_TXT = {   // 數字照 chars.js 的 ult
  get blade() { return `人消失，在滑鼠旁的怪身上連砍 ${ultU('blade').n} 刀，最後一刀全部帶電`; },
  get great() { return `舉劍 ${ultU('great').at} 秒劈出長長一道，小怪震暈`; },
  get alch() { return `身邊的怪毒全部補到 ${ultU('alch').full} 層，右鍵馬上好`; },
  get guard() { return `插盾 ${ultU('guard').wall} 秒，圈裡的隊友不會受傷，最後炸一圈，擋越多越痛`; },
  get gunner() { return `滑鼠那裡下 ${ultU('gunner').t} 秒箭雨，越打越冰，放完就能走`; },
  medic: '倒地的隊友全部站起來，每個人回血，身邊的怪變虛弱',
  get digger() { return `滑鼠那裡挖一個大坑，小怪埋 ${ultU('digger').bury} 秒再整座炸開`; },
};
// 10 級大招變強一句說明（數字照 chars.js 的 ult.up）
const ULT_UP_TXT = (U => ({ blade: `砍 ${U('blade').n} 刀，最後的電跳更遠`, great: `裂縫 ${U('great').after} 秒後再炸一次`, alch: '毒疊滿後自己先引爆一次', guard: `罩子更大，撐 ${U('guard').wall} 秒`, gunner: '箭雨跟著滑鼠走', medic: '集滿時被打倒，自動放、自己站起來', digger: '坑裡的怪炸飛出去，撞到別隻也痛' }))(ch => CHARS[ch].ult.up);
const PIX_ALT = mpx(['.....XX.....', '....XXXX....', '...XXXXXX...', '..XX.XX.XX..', '.....XX.....', '.....XX.....', '.....GG.....', '.....GG.....', '..GG.GG.GG..', '...GGGGGG...', '....GGGG....', '.....GG.....']);   // 新打法：可以換的（先用上下箭頭，等遊戲視覺的圖）
// 每一級給什麼：[級, 圖示, 名字, 說明, 1＝解鎖遺物的那行]
const metaRows = ch => { const K = CHAR_META[ch], S = K.start, c = CARD_COL[S[0]], T = RELICS[K.relic], rr = n => `一局一共 ${n} 次`; return [
  [META.at.start2, `<span class="g2">${S.map(id => `<i style="--cc:${FIN_COLS[c].col};background-image:url(${cardArtURL(makeCard(id))})"></i>`).join('')}</span>`, '第二種開局', `${S.map(id => CARDS[id].name).join('＋')}，一開始就是${FIN_COLS[c].cn}串`],
  [META.at.dash, PIX_ALT, `新衝刺：${ALT[ch].dash.name}`, ALT[ch].dash.text(ALT[ch].dash)],
  [META.at.unlock, `<img src="${relicArtURL(K.relic, 48)}" alt="">`, T.name, '遺物解鎖', 1],
  [META.at.pick4, PIX_FOUR, '開局多一張可選', '第一次選招 3 選 1 → 4 選 1'],
  [META.at.reroll, PIX_DIE, '重抽 1 次', '三選一不喜歡，換一批'],
  [META.at.ult, PIX_ULT[ch], `大招：${CHARS[ch].ult.name}`, `放 ${CHARS[ch].ult.need} 個收尾集滿，按 R`],
  [META.at.up, `<img src="${relicArtURL('_up', 48)}" alt="">`, '開局右鍵先升一級', '從右鍵升級裡 3 選 1'],
  [META.at.boost, `<img class="px" src="${boostIconURL('big')}" alt="">`, '開局帶一張強化', '1 級，3 選 1'],
  [META.at.trait, PIX_ALT, `新特色：${ALT[ch].trait.name}`, ALT[ch].trait.text(ALT[ch].trait)],
  [META.at.relic, PIX_BAG, '開局帶一個遺物', '解鎖過的自己挑（有代價的不行）'],
  [META.at.fin, PIX_ALT, `新收尾：${ALT[ch].fin.name}`, ALT[ch].fin.text(ALT[ch].fin)],
  [META.at.ultUp, PIX_ULT[ch], `${CHARS[ch].ult.name}變強`, ULT_UP_TXT[ch]],
  [META.at.reroll2, PIX_DIE2, '重抽再多 1 次', rr(2)],
]; };
// 下一級給的（一級可能不只一樣）：{ lv, ic 第一樣的圖示, t 名字 }；練滿了沒有
const nextUp = (ch, lv) => { const L = metaRows(ch).filter(r => r[0] > lv), a = L[0]; return a && { lv: a[0], ic: a[1], t: L.filter(r => r[0] === a[0]).map(r => (r[4] ? `解鎖遺物：${r[2]}` : r[2])).join('＋') }; };
const xpIn = xp => (lvOf(xp) >= META.maxLv ? META.xp : (xp || 0) % META.xp);   // 這一級裡練了多少
const MetaUI = {
  // 結算：表格下面一條，只寫自己的（Save.summary）
  result() {
    const old = $('resMeta'), R = Save.summary(Net.mySlot); if (old) old.remove(); if (!R) return;
    const a = R.from, b = R.to, own = CHAR_META[R.ch].relic, rel = R.relics.filter(id => id !== own);
    const it = [...metaRows(R.ch).filter(r => r[0] > a && r[0] <= b).map(([l, ic, n, t, r]) => [ic, n, r ? t : `${l} 級`]), ...rel.map(id => [`<img src="${relicArtURL(id, 48)}" alt="">`, RELICS[id].name, '遺物解鎖']), ...(R.top ? [[`<b class="gd">${R.top}</b>`, `難度 ${R.top}`, '可以選了']] : [])];
    $('resTable').insertAdjacentHTML('afterend', `<div id="resMeta"><div class="rs">${PIX_SOUL}<b>+${R.got}</b><span>魂</span></div><div class="rl"><b>${a === b ? `${b} 級` : `${a}<u></u>${b} 級`}</b><i class="gbar"><i style="width:${xpIn(R.xp1) / META.xp * 100}%"></i>${a === b ? `<i class="old" style="width:${xpIn(R.xp0) / META.xp * 100}%"></i>` : ''}</i><small>${b >= META.maxLv ? '練滿了' : `下一級還差 ${META.xp - xpIn(R.xp1)}`}</small></div>${it.map(([ic, n, t]) => `<div class="rn"><span class="gi">${ic}</span><b>${n}</b><span>${t}</span></div>`).join('')}</div>`);
  },
  // 三選一最下面那排：重抽（還有次數才有）＋都不要（no 沒有就不放）
  foot(o, no) {
    const rr = canReroll(Net.mySlot, o) ? `<button class="btn rr" data-rr="1">${PIX_DIE}重抽<small>剩 ${metaOf(Net.mySlot).rr} 次</small><span class="key">R</span></button>` : '', x = no ? '<button class="btn ghost" data-pick="0,-1">都不要</button>' : '';
    return rr ? `<div class="pfoot">${rr}${x}</div>` : x;
  },
};
