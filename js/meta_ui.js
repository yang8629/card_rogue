// DECKSTRIKE · meta_ui.js：場外成長的畫面（樣子：docs/畫面規範.md「結算・場外成長」「重抽」「開局 4 選 1」；規則 meta.js、存檔 save.js）
//   結算下面那一條 MetaUI.result、三選一的「重抽」MetaUI.foot、每一級給什麼 metaRows、換角色那一排 lvTrack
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
// 新打法的圖示：衝刺、特色、收尾
const PIX_ALT = (P => rows => pixSvg(rows, P))(Object.assign({}, META_PAL, { 7: '#7a56c8', H: '#d8c0ff', 8: '#7fd83a', 9: '#3f7a2a', C: '#d8f4ff', c: '#6fc4f0' })), PIX_BASIC = PIX_ALT(['..............', '.....5555.....', '...55444455...', '..54......45..', '.54........45.', '.4..........4.', '..............', '......KK......', '.....KWWK.....', '.....KWWK.....', '......KK......', '..............', '..............', '..............']);
const ALT_ICO = {
  blade: { dash: PIX_ALT(['.....777......', '....77777.....', '...7777777....', '...7KKKKK7..5.', '...7KHKHK7.55.', '...7KKKKK7.55.', '....77777.55..', '...777777755..', '..777777755...', '..777777555...', '..7777775577..', '..77777777.7..', '..777.777..7..', '...7...7......']), trait: PIX_ALT(['.HHH..........', 'HHHHH.........', 'HHHHH5........', '.HHH.55...7...', '......555.....', '...7...55.....', '......555.....', '.....555......', '....555.......', '.....55555....', '...7....55HHH.', '.........HHHHH', '.........HHHHH', '..........HHH.']), fin: PIX_ALT(['....5....7....', '...55....77...', '..555....777..', '..55......77..', '.555......777.', '.55........77.', '.55...XX...77.', '.55..XXXX..77.', '.55...XX...77.', '.555......777.', '..55......77..', '..555....777..', '...55....77...', '....5....7....']) },
  great: { dash: PIX_ALT(['4............4', '44..........44', '444........444', '.444.KKKK.444.', '..44K4444K44..', '...K444444K...', '...K444444K...', '...KKKKKKKK...', '...KXKKKKXK...', '...K444444K...', '....K4KK4K....', '....K4KK4K....', '.....KKKK.....', '..............']), trait: PIX_ALT(['......KK......', '.....KXXK.....', '.....KXK......', '....KXXK......', '...KXGXK......', '....KXGXK.....', '.....KXGXK....', '......KXXK....', '.....KXGXK....', '....KXGXK.....', '...KXXK.......', '....KXXK......', '.....KXK......', '......K.......']), fin: PIX_ALT(['55..........55', '555........555', '.555......555.', '..555....555..', '...55....55...', '......GG......', '.....GXXG.....', '.....GXXG.....', '......GG......', '...55....55...', '..555....555..', '.555......555.', '555........555', '55..........55']) },
  alch: { dash: PIX_ALT(['..............', '..99..........', '.9889.....99..', '.988899..9889.', '..98888998889.', '...9888888889.', '....98C8889...', '....98888C89..', '...988888889..', '..98C8899889..', '.9888899..99..', '.988889.......', '..9999....8...', '.....8........']), trait: PIX_ALT(['....KKKKKK....', '...KBBBBBBK...', '...KBBBBBBK...', '...KKKBBKKK...', '...KKKBBKKK...', '...KBBKKBBK...', '....KBBBBK....', '..99KBKKBK99..', '.988KKKKKK889.', '98888888888889', '988C888888C889', '98888888C88889', '.988888888889.', '..9999999999..']), fin: PIX_ALT(['.......8......', '......888.....', '.....88C88....', '.....88888....', '......888.....', '..............', '...9..8..9....', '..9...8...9...', '.9....8....9..', '..............', '.88...88...88.', '8C88.8C88.8C88', '8888.8888.8888', '.88...88...88.']) },
  guard: { dash: PIX_ALT(['...KKKKKKKK...', '..K44333322K..', '.K4433333322K.', '.K4333553322K.', '.K4333553322K.', '.K4355555522K.', '.K4355555522K.', '.K4333553322K.', '.K4333553322K.', '.K4333553322K.', '.K4333333322K.', '.K3333333222K.', 'WWWWWWWWWWWWWW', '.WDW.WDDW.WDW.']), trait: PIX_ALT(['.KKKKKKKKKKKK.', '.K3333C33333K.', '.K3333C33333K.', '.K333CC33333K.', '.K333C333333K.', '.K333CC3C333K.', '.K3333CCC333K.', '.K3333C33333K.', '..K33CC3333K..', '..K33C33333K..', '...K3CC333K...', '....K3C33K....', '.....KKKK.....', '..............']), fin: PIX_ALT(['......GG......', '.....GGGG.....', '....GGGGGG....', '......GG......', '..............', '...KKKKKKKK...', '...K44cc22K...', '...K44cc22K...', '...KccccccK...', '...K44cc22K...', '...K44cc22K...', '....K4cc2K....', '.....KccK.....', '......KK......']) },
  gunner: { dash: PIX_ALT(['....c.........', '...cC.........', '..cCCWWWW.....', '...cC.....55..', '....c....5..5.', '.c..........5.', 'cC..........5.', 'CCWWWWWWWWW.5.', 'cC..........5.', '.c.......5..5.', '....c....5..5.', '...cC.....55..', '..cCCWWWW.....', '...cC.........']), trait: PIX_ALT(['.....cccc.....', '...cc....cc...', '..c........c..', '.c..........c.', '.c....WW....c.', 'c.....BB.....c', 'c.....BB.....c', 'c.....WW.....c', 'c....WWWW....c', '.c...W..W...c.', '.c..........c.', '..c........c..', '...cc....cc...', '.....cccc.....']), fin: PIX_ALT(['...........KKK', '.........CCKSS', '.......cc.CKSS', '.....cc...KKSS', '...cc....C.KSS', '.cc......c.KSS', '.........c.KSS', '........c..KSS', '.......c...KSS', '......c....KSS', '...CCc.....KSS', '...CC......KSS', '...CCC.....KSS', '...........KKK']) },
  medic: { dash: PIX_ALT(['..............', '......BB......', '......BB......', '....BBBBBB....', '....BBBBBB....', '......BB......', '......BB......', 'BBBBBBBBBBBBBB', 'GbbbbbbbbbbbbG', 'GbBbbbBbbbBbbG', 'GBBBbBBBbBBBbG', 'GbBbbbBbbbBbbG', 'GbbbbbbbbbbbbG', 'BBBBBBBBBBBBBB']), trait: PIX_ALT(['......G.......', '......GG......', '.....GGG......', '....GGGGG..G..', '....GGBGG.GG..', '..G.GBBGGGGG..', '..GGGBBBGGGG..', '.GGGBBBBBGGGG.', '.GGGBB5BBBGGG.', '.GGBB555BBGGG.', '.GGBB555BBBGG.', '..GGBB5BBBGG..', '...GGBBBBGG...', '.....GGGG.....']), fin: PIX_ALT(['......G.......', '......B.......', '.G.BBBBBBB.G..', '.BBB.....BBB..', 'BB...G.G...BB.', 'B....BBB....B.', 'B...BBBBB...B.', 'B....BBB....B.', 'BB...G.G...BB.', '.BB.......BB..', '.GBBB...BBBG..', '.B.BBBBBBB.B..', '......B.......', '......B.......']) },
  digger: { dash: PIX_ALT(['.....KKKK.....', '.....KWWK.....', '.....KWWK.....', '.....KWWK.....', '...KKKWWKKK...', '...K444433K...', '...K444433K...', '....K4433K....', 'WW...K43K...WW', '.WWD..KK..DWW.', '..WWDD..DDWW..', '...DWWDDWWD...', '.....DWWD.....', '..............']), trait: PIX_ALT(['..............', '.........KKK..', '........KWWWK.', '..KKK...KKKKK.', '.KWWWK..K5K5K.', '.KKKKK...KKK..', '.K5K5K..WWWWW.', '..KKK..WWDWWWW', '.WWWWW.WWWWDWW', 'WWDWWWWWDWWWWW', 'WWWWDWWWWWWDWW', 'WDWWWWWDWWWWWW', '.WWWDWWWWDWWW.', '..WWWWWWWWWW..']), fin: PIX_ALT(['.........KKK..', '........K44K..', '.......K44K...', '......K44K....', '..W..KWKK..W..', '.WWW.KWK..WWW.', '..WWWWWWWWWW..', '.WWKKKKKKKKWW.', 'WWKKKKKKKKKKWW', 'WKKKKKKKKKKKKW', 'WKKKKKKKKKKKKW', 'WWKKKKKKKKKKWW', '.WWWKKKKKKWWW.', '...WWWWWWWW...']) },
};
// 每一級給什麼：[級, 圖示, 名字, 說明]
const metaRows = ch => { const K = CHAR_META[ch], S = K.start, c = CARD_COL[S[0]], rr = n => `一局一共 ${n} 次`; return [
  [META.at.start2, `<span class="g2">${S.map(id => `<i style="--cc:${FIN_COLS[c].col};background-image:url(${cardArtURL(makeCard(id))})"></i>`).join('')}</span>`, '第二種開局', `${S.map(id => CARDS[id].name).join('＋')}，一開始就是${FIN_COLS[c].cn}串`],
  [META.at.dash, ALT_ICO[ch].dash, `新衝刺：${ALT[ch].dash.name}`, ALT[ch].dash.text(ALT[ch].dash)],
  [META.at.pick4, PIX_FOUR, '開局多一張可選', '第一次選招 3 選 1 → 4 選 1'],
  [META.at.reroll, PIX_DIE, '重抽 1 次', '三選一不喜歡，換一批'],
  [META.at.ult, PIX_ULT[ch], `大招：${CHARS[ch].ult.name}`, `放 ${CHARS[ch].ult.need} 個收尾集滿，按 R`],
  [META.at.boost, `<img class="px" src="${boostIconURL('big')}" alt="">`, '開局帶一張強化', '1 級，3 選 1'],
  [META.at.up, `<img src="${relicArtURL('_up', 48)}" alt="">`, '開局右鍵先升一級', '從右鍵升級裡 3 選 1'],
  [META.at.trait, ALT_ICO[ch].trait, `新特色：${ALT[ch].trait.name}`, ALT[ch].trait.text(ALT[ch].trait)],
  [META.at.relic, PIX_BAG, '開局帶一個遺物', '解鎖過的自己挑（有代價的不行）'],
  [META.at.fin, ALT_ICO[ch].fin, `新收尾：${ALT[ch].fin.name}`, ALT[ch].fin.text(ALT[ch].fin)],
  [META.at.ultUp, PIX_ULT[ch], `${CHARS[ch].ult.name}變強`, ULT_UP_TXT[ch]],
  [META.at.reroll2, PIX_DIE2, '重抽再多 1 次', rr(2)],
]; };
// 換角色下面那一排：一級一格 { l 幾級, ic 圖示, n 短的名字（4 個字）, t 一句, k 1＝可以換的、2＝大招 }；一級給好幾樣，格子放第一樣、句子全部寫
const LV_NAME = { [META.at.pick4]: '4 選 1', [META.at.boost]: '帶強化', [META.at.relic]: '帶遺物' }, lvLook = lv => (lv >= META.at.look2 ? 2 : lv >= META.at.look ? 1 : 0);
const lvTrack = ch => { const c = FIN_COLS[CARD_COL[CHAR_META[ch].start[0]]].cn, A = META.at, U = CHARS[ch].ult.name, T = metaRows(ch); return Array.from({ length: META.maxLv }, (_, i) => {
  const l = i + 1, R = T.filter(r => r[0] === l), way = ALT_KINDS.find(k => A[k] === l); if (!R.length) return { l, ic: PIX_BASIC, n: '基本牌', t: `從「${CARDS[CHARS[ch].basic].name}」開始` };
  return { l, ic: R[0][1], n: way ? ALT[ch][way].name : l === A.start2 ? `開局${c}串` : l === A.ult ? U : l === A.ultUp ? `${U}・強` : LV_NAME[l] || R[0][2].slice(0, 4), k: way ? 1 : l === A.ult || l === A.ultUp ? 2 : 0,
    t: R.map((r, j) => (j ? r[2] : `${r[2]}：${r[3]}`)).concat(l === A.look || l === A.look2 ? '換外觀' : []).join('；') };
}); };
// 原本的打法一句：新的衝短一點＝原本比較遠、新的無敵短＝原本比較久
const altOld = (ch, k) => { const N = ALT[ch][k], D = CFG.PLAYER.dash; return k === 'trait' ? (CHARS[ch].passive.lose || CHARS[ch].passive.text)() : k === 'fin' ? '一次打完，自己那下比較痛' : N.speed ? '在地上衝過去' : N.time ? '衝得比較遠' : N.inv < D.inv ? '無敵比較久' : '沒有多的'; };
// 下一級給的（一級可能不只一樣）：{ lv, ic 第一樣的圖示, t 名字 }；練滿了沒有
const nextUp = (ch, lv) => { const L = metaRows(ch).filter(r => r[0] > lv), a = L[0]; return a && { lv: a[0], ic: a[1], t: L.filter(r => r[0] === a[0]).map(r => r[2]).join('＋') }; };
const xpBar = xp => { const l = lvOf(xp), a = l > 1 ? META.xp[l - 2] : 0, b = META.xp[l - 1]; return l >= META.maxLv ? { k: 100, left: 0 } : { k: ((xp || 0) - a) / (b - a) * 100, left: b - (xp || 0) }; };   // 這一級練了幾 %、還差多少
const MetaUI = {
  // 結算：表格下面一條，只寫自己的（Save.summary）
  result() {
    const old = $('resMeta'), R = Save.summary(Net.mySlot); if (old) old.remove(); if (!R) return;
    const a = R.from, b = R.to, KIND = { relic: ['遺物', id => relicArtURL(id, 48)], boost: ['強化', id => boostIconURL(id)], room: ['房間', id => relicArtURL('_' + id, 48)] };
    const it = [...metaRows(R.ch).filter(r => r[0] > a && r[0] <= b).map(([l, ic, n]) => [ic, n, `${l} 級`]), ...R.open.map(id => { const [t, art] = KIND[TASKS[id].kind]; return [art ? `<img src="${art(id)}" alt="">` : '', taskName(id), t + '解鎖']; }), ...(R.top ? [[`<b class="gd">${R.top}</b>`, `難度 ${R.top}`, '可以選了']] : [])];
    $('resTable').insertAdjacentHTML('afterend', `<div id="resMeta"><div class="rs">${PIX_SOUL}<b>+${R.got}</b><span>魂</span></div><div class="rl"><b>${a === b ? `${b} 級` : `${a}<u></u>${b} 級`}</b><i class="gbar"><i style="width:${xpBar(R.xp1).k}%"></i>${a === b ? `<i class="old" style="width:${xpBar(R.xp0).k}%"></i>` : ''}</i><small>${b >= META.maxLv ? '練滿了' : `下一級還差 ${xpBar(R.xp1).left}`}</small></div>${it.map(([ic, n, t]) => `<div class="rn"><span class="gi">${ic}</span><b>${n}</b><span>${t}</span></div>`).join('')}</div>`);
  },
  // 三選一最下面那排：重抽（還有次數才有）＋都不要（no 沒有就不放）
  foot(o, no) {
    if (o.dice) return '<button class="btn" data-pick="0,0">都收下</button>';
    const rr = canReroll(Net.mySlot, o) ? `<button class="btn rr" data-rr="1">${PIX_DIE}重抽<small>剩 ${metaOf(Net.mySlot).rr} 次</small><span class="key">R</span></button>` : '', x = no ? '<button class="btn ghost" data-pick="0,-1">都不要</button>' : '';
    return rr ? `<div class="pfoot">${rr}${x}</div>` : x;
  },
};
