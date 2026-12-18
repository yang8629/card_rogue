// DECKSTRIKE · room_ui.js：整理牌組的畫面（疊在遊戲上的 HTML，遊戲畫面調暗墊在後面）
//   畫面正中間是「舞台」：還沒選的獎勵（大卡三選一）、房間中間的東西（融合台＝主牌＋副牌＝結果、休息、商店的貨架）、
//   或 Tab 打開的牌組（遺物、隊友）；下方一排是自己的牌組（融合、刪牌時從這裡點）。
//   只在平靜的房間開（戰鬥中不讀牌）：Tab 開關；站在房間中間的東西旁邊按 E 開（寶箱、遺物台順便打開）；開著的時候角色不動。
//   操作送 runDo：單人／房主直接改，隊友送給房主（docs/開發規定.md）
'use strict';

const runDo = op => (Net.isClient() ? Net.send({ t: 'rop', op }) : runOp(Net.mySlot, op));

// 一張牌的卡片（size：l 獎勵的大卡、h 面板右邊的牌組、m 一般、s 小的）；attr 點擊用的 data-*；extra 疊在卡上的東西（主／副、確認刪除）
// at { last, p, next }：左上數字用 realDmg 算
function cardHTML(c, size = 'm', attr = '', extra = '', cls = '', at = {}) {
  const d = cardDef(c), S = SHAPES[d.shape], why = [], dmg = d.copy ? 0 : realDmg(c, at.last, at.p, at.next, why);
  const trs = c.tr.map(t => `<span class="tr" style="--tc:${TRAITS[t].col}"><img src="${traitIconURL(t)}" alt="">${TRAITS[t].name}</span>`);
  const tr = (trs.length > 3 ? trs.slice(0, 2).concat(`<span class="tr more">+${trs.length - 2}</span>`) : trs).join('');   // 一排最多 3 個，全部寫在說明框
  const info = cardInfo(c, d, dmg, why, at.where);
  const G = gemsOf(c), E = at.lk ? ` data-end="${c.u},` : '', big = size === 'l' ? 32 : 20;
  const ends = at.pool ? '' : cardEnds(c).map((k, i) => k === '-' ? `<i class="ce ${'lr'[i]} blank" style="--st:#1e1813"${E ? E + i + '"' : ''}></i>` : `<i class="ce ${'lr'[i]}${at.lk ? (at.lk[i] ? ' on' : ' off') : ''}" style="--st:${endFill(k)}" title="${'左右'[i]}端 ${endTip(k)}"${E ? E + i + '"' : ''}></i>${sockHTML(c, i, k, G[i], big, at.lk)}`).join('');   // at.pool：還沒拿到的牌（牌池、圖鑑）：顏色拿到時才抽，不畫接口（不是牌組順序，相鄰的凹槽會被看成接上）
  return `<div class="card ${size}${c.rc ? ' rc' : ''} ${cls}" style="--sc:${S.col}" ${attr} data-info="${esc(info)}">${ends}
    <div class="c-top"><b class="c-dmg">${hasFx(d, 'nock') ? '—' : d.copy ? '抄' : dmg}${(dmg !== d.dmg || pwOf(c)) && !d.copy && !hasFx(d, 'nock') ? '<i class="c-up">▲</i>' : ''}${at.upg ? `<span class="upv"> → <em>${upgNext(c, at)}</em></span>` : ''}</b><span class="c-shape">${S.name}${d.mode ? '・' + MODES[d.mode].name : ''}</span></div>
    <img class="c-art" src="${cardArtURL(c)}" alt="">
    <div class="c-name">${esc(cardName(c))}${c.v ? `<small class="c-var" title="${END_VARIANTS[c.v].text}">${END_VARIANTS[c.v].name}</small>` : ''}</div>
    <div class="c-tr">${tr}</div>
    <div class="c-feel">${esc(CARDS[c.id].feel || '')}</div>
    <div class="c-desc">${esc(cardText(c))}</div>
    <div class="c-foot">${footIcons(c, size)}</div>${extra}</div>`;
}
// 三選一的大卡（升級的類型、寶石）：石板牌身＋牌圖的位置放圖＋名字＋類別小標＋一句
const pickTile = (attr, art, name, line, tag = '') => `<div class="card l pickt" ${attr}><div class="pt-art">${art}</div><div class="c-name">${esc(name)}</div>${tag}<div class="c-feel">${esc(line)}</div></div>`;
// 右鍵升級（升級三選一）：跟牌、寶石同一種大卡（192×284），說明放滑鼠停著的說明框
const upTile = (id, p, attr) => { const U = RMB_UPS[id], C = CHARS[U.ch], t = U.text(p && p.char === U.ch ? rmbDef(p) : C.rmb);
  return pickTile(`${attr} data-upid="${id}" data-info="${esc(infoHTML(U.name, '', `<li>${esc(t)}</li>`, `<span class="gtag" style="--tc:${UP_COL}">右鍵${C.rmb.name}升級</span>`))}"`, `<img src="${relicArtURL('_up')}" alt="" style="width:76px;height:76px">`, U.name, shortLine(t)); };
const gemTile = (id, attr) => pickTile(`${attr} data-info="${esc(gemInfo(id))}"`, `<i class="pt-slot"><img src="${gemURL(id, 64)}" alt=""></i>`, GEMS[id].name, shortLine(GEMS[id].text()), `<span class="gtag" style="--tc:${GEM_CATS[GEMS[id].cat].col}">${GEM_CATS[GEMS[id].cat].name}</span>`).replace('card l pickt', 'card l pickt gemcard');
// 強化：這張強化最多的那段強化了幾次（牌腳圖示、▲）；強化一次後左上的數字（強化選牌時滑鼠停著顯示）
const pwOf = c => Math.max(0, ...segsOf(c).map(f => f.pw || 0));
function upgNext(c, at) { const x = JSON.parse(JSON.stringify(c)); x.u = c.u; upgCard(x); return realDmg(x, at.last, at.p, at.next); }
// 孔（牌有顏色的那一頭）：亮、暗兩張圖，跟著前面那條色條的 on／off 換（拖牌時不用重畫）。lk：在牌組裡（可以拖寶石進來）
function sockHTML(c, i, k, id, s, lk) {
  const rim = k === 'W' ? END_WHITE : LINKS[k].col, dim = gemMix(rim, '#16100c', 0.45);
  const info = id ? ` data-info="${esc(gemInfo(id, lk ? (lk[i] ? '現在亮著' : '現在沒亮：這一頭沒跟隔壁接上') : ''))}"` : '';
  return `<i class="sock ${'lr'[i]}${id ? ' has' : ''}"${lk ? ` data-sock="${c.u},${i}"` : ''}${info}><img class="on" src="${socketURL(rim, id, s, false)}" alt=""><img class="off" src="${socketURL(dim, id, s, true)}" alt=""></i>`;
}
// 寶石的說明框：名字、類別、一行效果、亮著才有效（now：在孔裡的再寫現在亮不亮）
function gemInfo(id, now) {
  const G = GEMS[id];
  return infoHTML(G.name, '', `<li>${esc(G.text())}</li><li>亮著才有效：這一頭要跟隔壁接上</li>${now ? `<li>${esc(now)}</li>` : ''}`, `<span class="gtag" style="--tc:${GEM_CATS[G.cat].col}">寶石・${GEM_CATS[G.cat].name}</span>`);
}
// 合成寶石的說明框：兩顆原本是什麼、合成成什麼
function pairInfo(a, b) {
  const P = gemPair(a, b), K = CFG.GEM.same;
  const nums = P.same ? [a, b].map(id => `${GEMS[id].name}：${esc(GEMS[id].text())} → ×${K}`) : [a, b].map(id => `${GEMS[id].name}：${esc(GEMS[id].text())}`);
  return infoHTML('合成寶石', '', `<li>${esc(pairText(a, b))}</li>${nums.map(t => `<li>${t}</li>`).join('')}<li>鎖在牌裡：永遠亮、拿不下來</li>`);
}
// 說明框（牌組下面）寫的：名字、一行一件事、加成的算式
// 第一行只寫形狀和範圍（傷害看牌上的數字）；特性名用特性的顏色
function cardInfo(c, d, dmg, why, where) {
  const lines = cardText(c).split('；');
  if (!d.copy && !hasFx(d, 'nock')) lines[0] = SHAPES[d.shape].text(d);
  const li = lines.map(l => { const T = c.tr.map(t => TRAITS[t]).find(T => l.startsWith(T.name + '：')); return `<li>${T ? `<b style="color:${T.col}">${esc(T.name)}</b>${esc(l.slice(T.name.length))}` : esc(l)}</li>`; });
  if (c.pw) li.push(`<li>強化 ${c.pw} 次：基礎傷害 ${CARDS[c.id].dmg} → ${d.dmg}</li>`);
  if (why.length) li.push(`<li>加成：${d.dmg} ${esc(why.join(' '))} ＝ ${dmg}</li>`);
  return infoHTML(cardName(c), where, li.join(''));
}
const infoHTML = (name, where, items, tag = '') => `<div class="hi-head"><b>${esc(name)}</b>${tag}${where ? `<small>${esc(where)}</small>` : ''}</div><ul>${items}</ul>`;
// 選遺物時滑鼠停著：右邊牌組直接標出它改了什麼（靜態，不播動畫）。n＝牌數、x＝下一招是第幾張（0 起算）
// arc：金色虛線弧從哪張到哪張＋中間小字；tag：牌上方小標（foot＝標在牌腳旁）；gold：被標的牌加金框；arrow：牌組上方往左的箭頭
const RELIC_DEMO = {
  sidestep: { dim: (n, x) => [x], arc: (n, x) => [x, (x + 1) % n, '衝刺'], ex: '例：下一招變暗的那張，衝刺一下就跳過，左鍵直接出後面那張' },
  recall: { arc: (n, x) => [x || Math.min(1, n - 1), 0, '右鍵'], ex: '例：牌組出到一半，按完右鍵，下一招回到第 1 張' },
  finale: { tag: n => [[n - 1, `範圍 ×${CFG.CARD.big}`, 1]], ex: '例：每輪最後那張，打的範圍變大' },
  twin: { tag: () => [[0, '×2']], ex: '例：每輪第 1 張連出兩次，才換第 2 張' },
  reverse: { arrow: '下一輪倒著出', ex: '例：這輪 1→2→3，下一輪 3→2→1' },
  riposte: { gold: 1, tag: (n, x) => [[x, '+格擋']], ex: '例：被打中之後，下一招這張多一個格擋' },
  dashcut: { gold: 1, tag: (n, x) => [[x, '衝刺不斷招']], ex: '例：紅、黃接著出的時候衝刺，衝完接著出下一張' },
  grow: { gold: 1, tag: () => [[0, '多一張']], ex: '例：每輪第 1 張多複製一張放進牌組，離開這間就消失' },
  refuse: { ex: '例：融完一次，同一個融合台還能再融一次' },
};
// 牌腳的小圖示（最多 4 個：升級、融合段數、遺物影響、這間限定）；沒有就空著，牌高不變
function footIcons(c, size) {
  // 順序：強化（火光橘箭頭，1 次一層、2 次兩層）→ 鎖住的寶石 → 融合段數。鎖在牌裡的寶石（融合時接縫兩邊的）：骨白框＝永遠亮（步驟 4 才合成，現在一顆一顆畫）
  const z = size === 'l' ? 22 : 16, pw = pwOf(c);
  const up = pw ? [`<img class="cg" src="${upgURL(pw)}" alt="" title="強化 ${pw} 次">`] : [];
  const out = up.concat((c.fu || []).filter(f => f.g && f.g.length).map(f => f.g.length === 2
    ? `<img class="cg" src="${pairURL(f.g[0], f.g[1], z)}" alt="" data-info="${esc(pairInfo(f.g[0], f.g[1]))}">`   // 兩顆合成
    : `<img class="cg" src="${lockedURL(f.g[0], z)}" alt="" data-info="${esc(gemInfo(f.g[0], '鎖在牌裡：永遠亮'))}">`));
  if (c.fu && c.fu.length) out.push(`<i class="cf" title="融了 ${c.fu.length + 1} 段">${c.fu.length + 1}</i>`);
  return out.join('');
}

// 右鍵升級的牌（選獎勵、牌組總覽）：說明照這個人現在的右鍵數字寫
function upHTML(id, p, attr, small) {
  const U = RMB_UPS[id], C = CHARS[U.ch];
  return `<div class="relic up${small ? '' : ' big'}" style="--rc:${UP_COL}" data-upid="${id}" ${attr}><img class="r-art" src="${relicArtURL('_up')}" alt=""><b>${U.name}</b><small>右鍵${C.rmb.name}升級</small><span>${esc(U.text(p && p.char === U.ch ? rmbDef(p) : C.rmb))}</span></div>`;
}
const UP_COL = '#ffb14a';
const deckSlots = row => [...row.children].filter(x => x.dataset.slot);   // 牌組那排的牌（不含最後的虛線格、示範的標記）
// 接上的牌靠攏（中間那側不留空）、交界兩條色條併成一條色柱＋骨白橋（連起兩邊的孔＝這條接縫的寶石亮著）、底下托條＋「一招・N 張」；換到下一行的地方不畫橋
//   pre：拖曳中的預告（橋一階一階變亮）
function markChains(row, lk, pre) {
  for (const x of row.querySelectorAll('.cj, .chain')) x.remove();
  const S = deckSlots(row);
  S.forEach((x, i) => {
    const l = !!lk[i - 1], r = !!lk[i];
    x.classList.toggle('lkl', l); x.classList.toggle('lkr', r);
    if (r) x.insertAdjacentHTML('beforeend', `<i class="cj${pre ? ' pre' : ''}" style="--st:${endFill(lk[i])}" title="接上了：${linkName(lk[i])}・${LINKS[lk[i]].text}"><b class="bridge"></b></i>`);
    if (!l && !r) return;
    let n = 1; if (!l) while (lk[i + n - 1]) n++;
    x.insertAdjacentHTML('beforeend', `<i class="chain">${l ? '' : `<span>一招・${n} 張</span>`}</i>`);
  });
  for (const j of row.querySelectorAll('.cj')) { const a = j.parentElement, b = a.nextElementSibling; j.classList.toggle('wrap', !b || b.offsetTop !== a.offsetTop); }
}
const INFO_EMPTY = '<span class="dim">滑鼠移到牌上看說明</span>';
// 休息的像素圖示（一格 3px）
const pixSvg = (rows, pal) => `<svg class="pix" viewBox="0 0 ${rows[0].length} ${rows.length}" shape-rendering="crispEdges">${rows.flatMap((r, y) => [...r].map((ch, x) => pal[ch] ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${pal[ch]}"/>` : '')).join('')}</svg>`;
const PIX_HEART = pixSvg(['.KK.KK.', 'KRRKRRK', 'KRWRRRK', 'KRRRRRK', '.KRRRK.', '..KRK..', '...K...'], { K: '#0a0705', R: '#e5484d', W: '#ffb0a0' });
const PIX_FUSE = pixSvg(['KKKKKKKKK', 'KSSSRSSSK', 'KSSSRSSSK', 'KSSSBSSSK', 'KSSSBSSSK', 'KSSSYSSSK', 'KSSSYSSSK', 'KKKKKKKKK'], { K: '#0a0705', S: '#4a3e32', R: '#E5484D', B: '#4FA3FF', Y: '#FFC93D' });   // 兩張牌黏在一起、接縫紅藍黃
const PIX_CUT = pixSvg(['KKKKKK..', 'KSSSSK..', 'KSSSSK..', 'KSSKXK.X', 'KSSSKXKX', 'KSSSSKX.', 'KKKKKXKX', '.....X.X'], { K: '#0a0705', S: '#4a3e32', X: '#e5484d' });
// 打完一輪的小圖示（牌組最後一張的右頭旁邊；照右頭顏色：紅層、黃層、藍是衝刺鈕的小圖；空白、白不放）
const LAP_ICON = {
  R: { px: ['X...X...', 'XX..XX..', '.XX..XX.', '..XX..XX', '..XX..XX', '.XX..XX.', 'XX..XX..', 'X...X...'], c: '#E5484D', tip: () => `打完一輪：這間房喘的時間 −${Math.round(CFG.LAP.red * 100)}%，最多 ${CFG.LAP.redMax} 層` },
  B: { px: ['..XXXX..', '.X....X.', 'X..X...X', 'X..XX..X', 'X..XX..X', 'X..X...X', '.X....X.', '..XXXX..'], c: '#4FA3FF', tip: () => `打完一輪：衝刺冷卻立刻少 ${CFG.LAP.blue} 秒` },
  Y: { px: ['...X....', 'X..X..X.', '.X.X.X..', '..XXX...', 'XXXXXXX.', '..XXX...', '.X.X.X..', 'X..X..X.'], c: '#FFC93D', tip: () => `打完一輪：下一次黃的一組每張 +${CFG.LAP.yellow}，最多 ${CFG.LAP.yellowMax} 層` },
};
const lapIcon = c => { const L = LAP_ICON[cardEnds(c)[1]]; return L ? `<i class="lapic" title="${L.tip()}">${pixSvg(L.px, { X: L.c })}</i>` : ''; };
// 一端的底色：白端米白
const endFill = k => k === 'W' ? END_WHITE : LINKS[k].col;
const END_WHITE = '#d8ccb4';
// ---------- 數值面板（Tab 牌組畫面左邊）：當下的數值，數字直接用 gemStats ----------
//   每一行：g 寶石（亮著的那顆有就亮）、base 角色本來的、val 現在的（S＝gemStats）、fmt 寫法；opt：有亮的才多這一行
const fmtMul = v => Math.abs(v - 1) < 0.005 ? '×1' : '×' + v.toFixed(2);
const fmtSec = v => Math.round(v * 10) / 10 + ' 秒';
const fmtPct = v => Math.round(v * 100) + '%';
const fmtInt = v => String(Math.round(v));
const rmbCdBase = p => rmbDef(p).cd * (passiveOf(p).cdMul || 1);
const STAT_ROWS = [
  { cat: 'atk', rows: [{ g: 'str', name: '力量（每一下）', base: () => 0, val: (p, S) => S.str, fmt: v => v ? '+' + v : '0' }] },
  { cat: 'def', rows: [
    { g: 'hp', name: '血量上限', base: p => CHARS[p.char].hp, val: (p, S) => CHARS[p.char].hp + S.hp, fmt: fmtInt },
    { g: 'def', name: '受到的傷害', base: () => 1, val: (p, S) => haste(S.def), fmt: fmtMul },
    { g: 'armor', name: '開打護甲', base: () => 0, val: (p, S) => S.armor, fmt: fmtInt },
  ] },
  { cat: 'move', rows: [
    { g: 'speed', name: '移動速度', base: () => 1, val: (p, S) => 1 + S.speed, fmt: fmtPct },
    { g: 'dash', name: '衝刺冷卻', base: () => CFG.PLAYER.dash.cd, val: (p, S) => CFG.PLAYER.dash.cd * haste(S.dash), fmt: fmtSec },
  ] },
  { cat: 'rmb', rows: [
    { g: 'rmbcd', name: '右鍵冷卻', base: rmbCdBase, val: (p, S) => rmbCdBase(p) * haste(S.rmbcd), fmt: fmtSec },
    { g: 'regen', name: '打中時右鍵冷卻', opt: 1, base: () => 0, val: (p, S) => S.regen, fmt: v => '−' + fmtSec(v) },
  ] },
  { cat: 'ally', rows: [
    { g: 'revive', name: '救人速度', base: p => passiveOf(p).revive || 1, val: (p, S) => (passiveOf(p).revive || 1) * (1 + S.revive), fmt: fmtPct },
    { g: 'guard', name: '附近隊友受到的傷害', base: () => 1, val: (p, S) => haste(S.guard), fmt: fmtMul },
    { g: 'charge', name: '打中時隊友右鍵冷卻', opt: 1, base: () => 0, val: (p, S) => S.charge, fmt: v => '−' + fmtSec(v) },
  ] },
];
// 寶石加了多少（說明框「怎麼來的」）
const gemAdd = (g, v) => ['speed', 'revive'].includes(g) ? `+${Math.round(v * 100)}%` : `+${Math.round(v * 10) / 10}`;
// 數值面板；D2：拿著寶石停在孔上時，假設嵌好的牌組（會變的行寫「舊 → 新」）
function statsPanelHTML(me, D2) {
  const p = playerBySlot(me); if (!p) return '';
  const D = deckOf(me), S = gemStatsOf(D), S2 = D2 && gemStatsOf(D2), lit = litGemsOf(D);
  const groups = STAT_ROWS.map(({ rows }) => rows.filter(R => !R.opt || S[R.g] > 0 || (S2 && S2[R.g] > 0)).map(R => {
    const b = R.base(p), v = R.val(p, S), v2 = S2 ? R.val(p, S2) : v, n = lit.filter(x => x.id === R.g).length, up = R.fmt(v) !== R.fmt(b), prev = R.fmt(v2) !== R.fmt(v);
    const why = infoHTML(R.name, '', `<li>基本 ${R.fmt(b)}${n ? `＋${GEMS[R.g].name}寶石 ×${n}（${gemAdd(R.g, S[R.g])}）` : ''}＝ ${R.fmt(v)}</li><li>${esc(GEMS[R.g].text())}</li>`);
    const num = prev ? `<i class="old">${R.fmt(v)} → </i>${R.fmt(v2)}` : R.fmt(v);
    return `<div class="st-r${prev ? ' prev' : up ? ' up' : ''}" data-info="${esc(why)}"><img src="${gemURL(R.g, 16, !(S[R.g] > 0))}" alt=""><span>${R.name}</span><em>${num}</em></div>`;
  }).join('')).filter(Boolean);
  const pairs = {};
  for (const c of D) for (const f of c.fu || []) { const g = (f.g || []).filter(Boolean); if (g.length === 2) { const P = gemPair(g[0], g[1]); if (P.combo && !pairs[P.combo.k]) pairs[P.combo.k] = [g[0], g[1], P.combo]; } }
  const combo = Object.values(pairs).map(([a, b, C]) => `<div class="st-c"><img src="${pairURL(a, b, 16)}" alt=""><span>${esc(C.text())}</span></div>`).join('');
  return `<div class="st-panel"><div class="st-head"><canvas data-portrait="${p.char}" data-bust="1"></canvas><div><b>${CHARS[p.char].name}</b><small>Lv ${Run.lv + 1}</small></div></div>
    ${groups.map(h => `<div class="st-g">${h}</div>`).join('')}${combo ? `<div class="st-g"><div class="st-t">合成</div>${combo}</div>` : ''}</div>`;
}
// 其他畫面（沒有數值面板）：會變的寫成一行一行「血量上限 120 → 130」
function statDiff(me, D2) {
  const p = playerBySlot(me); if (!p) return [];
  const S = gemStatsOf(deckOf(me)), S2 = gemStatsOf(D2), out = [];
  for (const { rows } of STAT_ROWS) for (const R of rows) { const a = R.fmt(R.val(p, S)), b = R.fmt(R.val(p, S2)); if (a !== b) out.push(`${R.name} ${a} → ${b}`); }
  return out;
}
// 假設把這顆寶石嵌進 to（照 RUN_OPS.gem：從孔拿的那個孔變空、孔裡原本的回寶石欄）；只複製牌，不動 Run
function gemDeck(me, from, to, id) {
  const D = deckOf(me).map(c => Object.assign({}, c)), at = u => D.find(c => c.u === u), t = at(to.u);
  if (!t || !hasSocket(t, to.s)) return null;
  if (from.u != null && at(from.u)) setGem(at(from.u), from.s, null);
  setGem(t, to.s, id);
  return D;
}

// ---------- 寶石的小動畫（畫在面板上面一層，面板重畫也不斷）----------
const rectOf = sel => { const e = document.querySelector('#panel ' + sel); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
const fxLayer = (tag, cls) => { const e = document.createElement(tag); e.className = cls; document.body.appendChild(e); return e; };
// 飛：一顆寶石從 a 飛到 b（0.2 秒）
const flyGem = (id, a, b) => flyImg(gemURL(id, 32), a, b, 0.2);
// 一張圖從 a 飛到 b（sec 秒）：寶石、剛拿到的遺物
function flyImg(src, a, b, sec) {
  const g = fxLayer('img', 'gem-fly'); g.src = src; g.style.transitionDuration = sec + 's';
  const r = x => ({ x: x.x ?? x.left, y: x.y ?? x.top, w: x.w ?? x.width, h: x.h ?? x.height }), A = r(a), B = r(b);
  Object.assign(g.style, { left: A.x + 'px', top: A.y + 'px', width: A.w + 'px', height: A.h + 'px' });
  g.offsetWidth;
  Object.assign(g.style, { left: B.x + 'px', top: B.y + 'px', width: B.w + 'px', height: B.h + 'px' });
  setTimeout(() => g.remove(), sec * 1000 + 20);
}
// 拿到寶石（要在 runDo 之前叫：照現在的牌組 gemPlan 算好去哪，送出後孔就滿了）：一顆一顆飛（0.2 秒、隔 0.1 秒）；飛進會亮的孔：孔閃一下、那張牌上方「嵌進來了」0.8 秒；孔用完的飛進寶石欄
//   from：每顆從哪飛（陣列照順序，或同一個位置）
function gemsGo(ids, from) {
  gemPlan(Net.mySlot, ids).forEach((g, i) => setTimeout(() => {
    const a = Array.isArray(from) ? from[i] || from[0] : from, b = g.u != null ? rectOf(`[data-sock="${g.u},${g.side}"]`) : rectOf(`.gem32[data-gem="${g.id}"]`);
    if (!a || !b) return;
    flyGem(g.id, a, b);
    if (g.u != null) setTimeout(() => { gemFlash(g.u, g.side); gemTag(g.u); }, 200);
  }, i * 300));
}
function gemTag(u) {
  const o = rectOf(`.slotw[data-slot="${u}"] .ord`); if (!o) return;
  const t = fxLayer('div', 'gem-in'); t.textContent = '嵌進來了';
  Object.assign(t.style, { left: o.x + o.w / 2 + 'px', top: o.y + 'px' });
  setTimeout(() => t.remove(), 800);
}
// 嵌上那一下：孔閃一下白（0.1 秒）；那條接縫亮著的話骨白橋也亮一下
function gemFlash(u, s) {
  const k = document.querySelector(`#panel [data-sock="${u},${s}"]`);
  if (!k) return;
  k.classList.add('flash'); setTimeout(() => k.classList.remove('flash'), 100);
  const w = k.closest('.slotw'), j = (s ? w : w && w.previousElementSibling)?.querySelector('.cj:not(.wrap) .bridge');
  if (j && k.previousElementSibling && k.previousElementSibling.classList.contains('on')) { j.classList.add('flash'); setTimeout(() => j.classList.remove('flash'), 250); }
}
// 敲碎：碎成 6 顆方塊（類別色，0.35 秒往外飛）
function shatterFx(at, col) {
  const cx = at.x + at.w / 2, cy = at.y + at.h / 2;
  for (let i = 0; i < 6; i++) {
    const q = fxLayer('i', 'gem-bit'), a = i / 6 * Math.PI * 2 + 0.4, d = 22 + (i % 2) * 10;
    Object.assign(q.style, { left: cx - 3 + 'px', top: cy - 3 + 'px', background: col });
    q.offsetWidth;
    Object.assign(q.style, { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d + 8}px)`, opacity: 0 });
    setTimeout(() => q.remove(), 380);
  }
}
const RoomUI = {
  on: false,
  obj: null,       // 用 E 打開的：房間中間的哪個東西
  drag: null,      // 正在拖的牌（編號）
  offerN: 0,       // 上一幀有幾個獎勵：變多了就等房間收尾演完自己跳出來
  auto: false,
  want: false,     // 有獎勵沒選就走到門口：馬上跳出來（不等房間收尾演完）
  pickMode: null,  // 在下面的牌組點牌是要做什麼：'fuse' 融合台、休息選了融合 | 'remove' 商店刪牌 | 'rest' 休息刪牌
  fuseCol: null,   // 融合選的接法（R／B／Y）
  hoverU: null,    // 融合只選了主牌時，滑鼠停在哪張（預覽結果）
  sel: [],         // 選了哪幾張（融合：第一張是主牌）
  confirm: null,   // 刪牌：點第一次標起來，再點一次才刪（不小心點到不會直接刪掉）
  gdrag: null,     // 正在拖的寶石 { from: { b } 寶石欄第幾顆 | { u, s } 牌的一頭, id }
  smash: null,     // 敲碎：{ b 寶石欄第幾顆, pick: { u, s } 點了哪一頭（還沒選顏色）}；Esc 退回、寶石不扣
  dyed: null,      // 剛染色的那一頭 { u, s, t }（色條三階填上）
  upgFrom: null,   // 強化選牌：從哪來 { n, c } 升級三選一／密室（c 沒有＝密室的強化）| { g } 商店

  open(obj) {
    this.on = true; this.obj = obj || null; this.sel = []; this.confirm = null; this.fuseCol = null; this.hoverU = null; this.smash = null; this.upgFrom = null;
    this.pickMode = obj === 'fusion' && objLeft(myRoom(), Net.mySlot) > 0 && !boostOn(Net.mySlot) ? 'fuse' : null;
    BoostUI.reset();
    $('panel').style.display = 'flex'; R.cv.style.cursor = 'default';
    Input.lmb = false;
    if (obj === 'map') Hint.finish('map');
    if (obj === 'chest' || obj === 'relic') { const r = myRoom(); if (r && !r.used[Net.mySlot]) runDo({ k: 'open' }); }
    this.refresh();
  },
  close() {
    if (!this.on) return;
    this.gemDragCancel(); this.dragEnd(true); this.altarDrop(null);   // 拖到一半關掉：拿著的寶石、牌放回去
    const L = Run.offers[Net.mySlot] || [], gi = L.findIndex(o => o.k === 'gems');   // 拿到寶石：沒嵌的關掉時自動進寶石欄
    if (gi >= 0) {   // 面板要關了：嵌進孔的在角色頭上寫一行，進寶石欄的照舊飛到左下
      const at = rectOf('.gemslab .gs i'), plan = gemPlan(Net.mySlot, L[gi].list), me = playerBySlot(Net.mySlot);
      runDo({ k: 'pick', n: gi, c: 0 });
      plan.forEach((g, i) => { if (g.u == null) { if (at) flyGem(g.id, at, { x: at.x, y: innerHeight - 120, w: 32, h: 32 }); } else if (me) Fx.num({ x: me.x, y: me.y - 70 - i * 22, v: `嵌進 ${cardName(findCard(Net.mySlot, g.u))}`, c: '#f3e6cc', life: 1.2 }); });
    }
    this.on = false; this.obj = null;
    $('panel').style.display = 'none'; R.cv.style.cursor = 'none';
  },

  // 每幀：Tab／E／Esc；房間打起來、開始走門、離開戰鬥畫面就關掉
  sync() {
    const me = playerBySlot(Net.mySlot), ok = App.screen === 'fight' && W.mode === 'fight' && me && roomCalm(roomOf(me)) && !me.go;
    const tab = Input.take('tabQ'), use = Input.take('useQ'), esc = Input.take('escQ'), map = Input.take('mapQ');
    // 打完有獎勵：等這間的流程走完（怪死光、死掉的動畫和「清完了」演完）選牌畫面自己跳出來；按 Esc 關掉就不再彈，要選再按 Tab
    const n = me ? (Run.offers[Net.mySlot] || []).length : 0;
    if (n > this.offerN) this.auto = true;
    if (!n) this.auto = false;
    this.offerN = n;
    if (!ok) { this.close(); this.want = false; return; }
    if (this.warp && (me.room === this.warp.to || performance.now() - this.warp.t > 1500)) { if (me.room === this.warp.to && this.obj === 'map') this.close(); this.warp = null; }
    if (this.want) { this.want = false; if (n) { this.auto = false; if (!this.on || this.obj === 'map') this.open(null); return; } }
    if (esc && this.on && boostOn(Net.mySlot) && (BoostUI.merging || ['dye', 'sell'].includes(this.pickMode))) { this.pickMode = null; BoostUI.reset(); this.refresh(); }   // 合成、染色、賣強化選到一半：退回
    else if (esc && this.on && this.smash) { this.smash = null; this.refresh(); }   // 敲碎選到一半：Esc 退回（不關面板）
    else if (esc && this.on && this.upgFrom && this.upgFrom.c != null || esc && this.on && this.upgFrom && this.upgFrom.g != null) { this.upgFrom = null; this.refresh(); }   // 升級、商店的強化選到一半：退回
    else if (esc && this.on) this.close();
    else if (map) { if (this.on && this.obj === 'map') this.close(); else this.open('map'); }
    else if (tab) { if (this.on) this.close(); else this.open(nearObj(me)); }
    else if (use) { const o = nearObj(me); if (this.on && (!o || o === this.obj)) this.close(); else this.open(o); }
    else if (this.auto && (this.on || Fx.settled())) { this.auto = false; if (!this.on) this.open(null); }
  },

  // ---------- 畫面 ----------
  refresh() {
    if (!this.on || (this.drag && this.drag.on) || (this.gdrag && this.gdrag.on) || (BoostUI.drag && BoostUI.drag.on)) return;   // 拖到一半不重畫（會把拿著的牌、寶石換掉）
    const me = Net.mySlot, room = myRoom(), gold = Run.gold[me] || 0;
    const offers = Run.offers[me] || [], used = room && room.used[me];
    // 舞台：先選獎勵；再來是房間中間的東西；都沒有就是牌組總覽
    // 地圖也排在獎勵後面：有獎勵沒選不能傳送（owesPick）
    let v;
    const map = this.obj === 'map' && !offers.length;
    if (offers.length && offers[0].k === 'upg' && !this.upgFrom) this.upgFrom = { n: 0 };   // 密室的強化：直接選牌
    if (this.upgFrom && this.upgFrom.n != null && !offers[this.upgFrom.n]) this.upgFrom = null;
    this.pickMode = this.upgFrom ? 'upg' : this.pickMode === 'upg' ? null : this.pickMode;
    if (this.upgFrom) v = this.upgStage();
    else if (offers.length) v = this.rewardStage(offers);
    else if (map) v = this.mapStage();
    else if (this.obj === 'fusion' && boostOn(me)) v = BoostUI.cellStage(me, room);
    else if (this.pickMode === 'fuse') v = this.fuseStage(me);
    else if (this.obj === 'rest') v = boostOn(me) ? BoostUI.restStage(me, used) : this.restStage(me, used);
    else if (this.obj === 'shop') v = this.shopStage(me, room, gold);
    else if (this.obj === 'fusion') v = ['融合台', '這個融合台你用過了', '#d090ff', ''];
    else v = this.deckStage(me);
    const [title, sub, col, stage] = v;
    if (this.smash && (this.pickMode || (this.smash.b != null && !bagOf(me)[this.smash.b]))) this.smash = null;
    const hint = this.smash ? `點一張牌的一頭　Esc：${this.smash.buy != null ? '不染了' : '不敲了'}` : { fuse: '點牌：先主牌，再副牌', remove: '點要刪的牌，再點一次確定', rest: '點要刪的牌，再點一次確定', upg: '點一張牌強化　Esc：不要了', dye: '點牌的一邊色條，再選顏色　Esc：不染了', sell: '點一張強化，再點一次賣掉　Esc：不賣了' }[this.pickMode];
    const fresh = this.relicFresh(me);
    const slotNew = offers.length && offers[0].k === 'card' ? '<div class="slotw new"><span class="ord"></span><div class="new-card">選的牌放這裡</div></div>' : '';
    $('panel').innerHTML = `
      <div class="ov-top"><div class="ov-title">${title}</div><div class="ov-sub">${sub}</div>
        <div class="ov-info"><span class="gold">◆ ${gold}</span><span>第 ${Run.floor + 1}／${CFG.FLOORS.length} 層</span><span><span class="key">Esc</span> 關閉</span></div></div>
      ${map ? `<div class="ov-stage">${stage}</div>` : boostOn(me) ? `<div class="ov-body"><div class="ov-stage">${stage}</div>
        <div class="ov-bag bmode">${BoostUI.bagHTML(me, hint)}
        ${this.relicBarHTML(me)}
        <div class="info-slot"><div class="hand-info">${INFO_EMPTY}</div></div></div></div>` : `<div class="ov-body"><div class="ov-stage">${stage}</div>
        <div class="ov-bag"><div class="hand-title">我的牌組 <b>${deckOf(me).length}</b> 張${hint ? `<span class="hint">${hint}</span>` : this.rulesText()}</div>
        <div class="hand-row${this.smash ? ' smashing' : ''}">${this.handHTML(me)}${slotNew}</div>
        ${this.gemBarHTML(me)}
        ${this.relicBarHTML(me)}
        <div class="info-slot"><div class="hand-info">${INFO_EMPTY}</div></div></div></div>`}`;
    this.relicLand(fresh);
    const sp = document.querySelector('#panel .st-panel'); if (sp) paintPortraits(sp, () => (playerBySlot(me) || {}).color || '#c8b898');
    const info = document.querySelector('#panel .hand-info');   // 說明框：滑鼠停在哪張寫哪張
    if (this.demo && !document.querySelector(`#panel [data-relic="${this.demo}"]`)) this.demo = null;   // 面板重畫後滑鼠還停在同一個遺物上：照樣標
    if (this.demo) this.relicDemo(this.demo);
    $('panel').onmouseover = e => {
      if (this.pickMode === 'fuse' && this.sel.length === 1) {   // 只選了主牌：停在別張上先預覽結果
        const c = e.target.closest('.hand-row [data-card]'), u = c ? +c.dataset.card : null;
        if (u !== this.hoverU) { this.hoverU = u; this.refresh(); return; }
      }
      const r = e.target.closest('[data-relic]');
      if (r) { if (this.demo !== r.dataset.relic) this.relicDemo(this.demo = r.dataset.relic); return; }
      if (this.demo) this.relicDemo(this.demo = null);
      if (!info) return; const c = e.target.closest('[data-info]'); info.innerHTML = c ? c.dataset.info : INFO_EMPTY;
    };
    const fa = document.querySelector('#panel .fuse-anim');
    if (fa) fusePreview(fa, me, this.fusePrev);
    const mc = document.querySelector('#panel .map-cv');
    if (mc) {   // 點房間的形狀就過去（指到的那間發亮）
      drawBigMap(mc, this.mapView);
      mc.onmousemove = e => { const id = this.mapRoomAt(e, mc); if (id !== this.mapView.hover) { this.mapView.hover = id; mc.style.cursor = id == null ? '' : 'pointer'; drawBigMap(mc, this.mapView); } };
      mc.onclick = e => { const id = this.mapRoomAt(e, mc); if (id != null && this.click({ dataset: { warp: String(id) } }) === false) Sfx.play('ui'); };
    }
    if (boostOn(me) && !map) BoostUI.after();
    const hr = document.querySelector('#panel .hand-row');
    if (hr && !this.pickMode) markChains(hr, deckLinks(Net.mySlot));
    if (hr && this.smash && this.smash.pick) this.dyeMenu(hr);
    if (this.dyed && performance.now() - this.dyed.t < 600) { const e = document.querySelector(`#panel [data-end="${this.dyed.u},${this.dyed.s}"]`); if (e) e.classList.add('dye'); }
  },
  // 寶石欄（牌組下面、說明框上面）：同一種疊成一顆、照類別排；最右邊固定一格敲碎台
  gemBarHTML(me) {
    const B = bagOf(me), sb = this.smash ? this.smash.b : null, sm = sb != null ? B[sb] : null, L = B.filter((x, i) => i !== sb), ids = [...new Set(L)].sort(gemSort);
    const list = ids.map(id => { const n = L.filter(x => x === id).length, b = B.findIndex((x, i) => x === id && i !== sb);
      return `<i class="gem32" data-bag="${b}" data-gem="${id}" data-info="${esc(gemInfo(id))}"><img src="${gemURL(id, 32)}" alt="">${n > 1 ? `<b>${n}</b>` : ''}</i>`; }).join('');
    return `<div class="gem-bar"><span class="gb-t">寶石欄 ${L.length} 顆</span><div class="gb-list">${list || '<span class="dim">打精英、密室、商店拿得到寶石</span>'}</div>
      <div class="gb-smash" data-smash title="寶石拖到這裡：敲碎它，把一張牌的一頭染成你要的顏色"><i${sm ? ' class="full"' : ''}><img src="${sm ? crackedURL(sm) : hammerURL()}" alt=""></i><small>敲碎→染色</small></div></div>`;
  },
  // 遺物列（寶石欄下面）：遺物、右鍵升級一格一格；右邊是「我的」，左邊是拿東西的地方
  relicBarHTML(me) {
    const rel = relicsOf(me), ups = upsOf(me), p0 = playerBySlot(me), nw = this.relNew || {};
    const cell = (key, col, art, attr) => `<i class="r48${nw[key] && performance.now() - nw[key] < 600 ? ' new' : ''}" style="--rc:${col}" data-rkey="${key}" ${attr}><img src="${art}" alt=""></i>`;
    const list = rel.map(id => cell('r:' + id, RELICS[id].col, relicArtURL(id, 48), `data-relic="${id}"`)).join('');
    const up = ups.map(id => { const U = RMB_UPS[id]; return cell('u:' + id, UP_COL, relicArtURL('_up', 48), `data-info="${esc(infoHTML(U.name, '右鍵升級', `<li>${esc(U.text(p0 && p0.char === U.ch ? rmbDef(p0) : CHARS[U.ch].rmb))}</li>`))}"`); }).join('');
    return `<div class="relic-bar"><span class="gb-t">遺物 ${rel.length}</span><div class="rb-list">${list || '<span class="dim">還沒有遺物：密室、精英房、王會給</span>'}${ups.length ? `<i class="rb-div"></i><span class="gb-t">右鍵升級</span>${up}` : ''}</div></div>`;
  },
  // 剛拿到的遺物、右鍵升級：記下大卡上的圖在哪（重畫前），重畫後飛進遺物列那一格、金框亮 0.6 秒
  relicFresh(me) {
    const have = new Set([...relicsOf(me).map(id => 'r:' + id), ...upsOf(me).map(id => 'u:' + id)]), out = [];
    if (this.relSeen && this.relSeenSlot === me) for (const k of have) if (!this.relSeen.has(k)) {
      const id = k.slice(2), at = rectOf(k[0] === 'r' ? `.pick [data-relic="${id}"] .r-art` : `.pick [data-upid="${id}"] .r-art`);
      (this.relNew = this.relNew || {})[k] = performance.now(); out.push({ k, at });
    }
    this.relSeen = have; this.relSeenSlot = me;
    return out;
  },
  relicLand(fresh) {
    for (const { k, at } of fresh) {
      const el = document.querySelector(`#panel .r48[data-rkey="${k}"]`); if (!el) continue;
      const to = el.getBoundingClientRect();
      if (at) { el.style.visibility = 'hidden'; flyImg(el.querySelector('img').src, at, to, 0.25); setTimeout(() => { el.style.visibility = ''; }, 250); }
      setTimeout(() => { const e = document.querySelector(`#panel .r48[data-rkey="${k}"]`); if (e) e.classList.remove('new'); }, 600);
    }
  },
  // 敲碎：點了一頭，那頭上面跳出三塊顏色（現在的顏色那塊不能選）
  dyeMenu(hr) {
    const { u, s } = this.smash.pick, e = hr.querySelector(`[data-end="${u},${s}"]`), c = findCard(Net.mySlot, u);
    if (!e || !c) return;
    const cur = cardEnds(c)[s];
    e.closest('.slotw').insertAdjacentHTML('beforeend', `<div class="dye-menu ${'lr'[s]}">${Object.keys(LINKS).map(k => `<button class="dyec${cur === k ? ' no' : ''}" data-dye="${k}" style="--lc:${LINKS[k].col}"${cur === k ? ' disabled' : ''}><i></i><small>${LINKS[k].name}</small></button>`).join('')}</div>`);
  },
  relicDemo(id) {
    const row = document.querySelector('#panel .hand-row'), info = document.querySelector('#panel .hand-info');
    if (!row) return;
    row.querySelectorAll('.d-svg, .d-tag').forEach(e => e.remove());
    row.querySelectorAll('.d-dim, .d-on').forEach(e => e.classList.remove('d-dim', 'd-on')); row.classList.remove('d-top');
    if (info) info.innerHTML = INFO_EMPTY;
    const D = RELIC_DEMO[id], S = [...row.querySelectorAll('.slotw:not(.new)')], n = S.length;
    if (!D || !n) return;
    const x = Math.max(0, S.findIndex(s => s.querySelector('.ord.nx')));
    if (D.arrow) row.classList.add('d-top');   // 牌組上面讓出一條放箭頭
    for (const i of D.dim ? D.dim(n, x) : []) S[i].classList.add('d-dim');
    for (const [i, t, foot] of D.tag ? D.tag(n, x) : []) { if (D.gold) S[i].classList.add('d-on'); S[i].insertAdjacentHTML('beforeend', `<i class="d-tag${foot ? ' foot' : ''}">${esc(t)}</i>`); }
    const R0 = row.getBoundingClientRect(), at = i => { const r = S[i].querySelector('.card').getBoundingClientRect(); return { x: r.left - R0.left + row.scrollLeft + r.width / 2, y: r.top - R0.top + row.scrollTop, h: r.height, w: r.width }; };
    const label = (lx, ly, t) => `<text x="${lx}" y="${ly}" text-anchor="middle" dominant-baseline="middle">${esc(t)}</text>`;
    let g = '';
    if (D.arc) {
      const [a, b, t] = D.arc(n, x), A = at(a), B = at(b), y0 = A.y + A.h * 0.35, y1 = B.y + B.h * 0.35, mx = (A.x + B.x) / 2, my = Math.min(y0, y1) - 70;
      g += `<path class="ln" d="M${A.x} ${y0} Q${mx} ${my} ${B.x} ${y1}" marker-end="url(#d-hd)"/>${label(mx, 0.25 * y0 + 0.5 * my + 0.25 * y1, t)}`;
    }
    if (D.arrow) { const A = at(0), B = at(n - 1), y = A.y - 40; g += `<path class="ln" d="M${B.x + B.w / 2} ${y} L${A.x - A.w / 2 + 6} ${y}" marker-end="url(#d-hd)"/>${label((A.x + B.x) / 2, y, D.arrow)}`; }
    if (g) row.insertAdjacentHTML('beforeend', `<svg class="d-svg" width="${row.scrollWidth}" height="${row.scrollHeight}"><defs><marker id="d-hd" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path class="hd" d="M0 0L10 5L0 10z"/></marker></defs>${g}</svg>`);
    if (info) info.innerHTML = infoHTML(RELICS[id].name, '遺物', `<li>${esc(RELICS[id].text())}</li><li>${esc(D.ex)}</li>`);
  },

  rulesText() {   // 操作說明拆成短句；接法只在牌組裡有帶顏色的牌時才寫（起始的基本牌兩端空白，寫了看不懂）
    const ends = deckOf(Net.mySlot).some(c => cardEnds(c).some(k => k !== '-'));
    const tips = [['拖曳', '換順序'], ...(ends ? [['同色接上', '變成一招'], ['⇄', '左右翻面']] : [])];
    // 最右邊三塊接口色小塊＋名字，滑鼠停著寫那種顏色做什麼
    const legend = ends ? `<span class="tip lkleg">${Object.keys(LINKS).map(k => `<i title="${LINKS[k].name}：${LINKS[k].text}"><b class="lkc" style="background:${LAP_ICON[k].c}"></b>${LINKS[k].name}</i>`).join('')}</span>` : '';
    return tips.map(([k, v]) => `<span class="tip"><b>${k}</b>：${v}</span>`).join('') + legend;
  },

  // 地圖：整層知道的地形（render.js drawBigMap 畫）；走過的房間點了就過去（全隊倒數），還沒進去過的不能點
  mapStage() {
    const rooms = Run.rooms.filter(r => r.seen), cur = (myRoom() || {}).id, box = mapRooms().map(roomTiles);
    const i0 = Math.min(...box.map(b => b[0])), j0 = Math.min(...box.map(b => b[1])), wT = Math.max(...box.map(b => b[2])) - i0, hT = Math.max(...box.map(b => b[3])) - j0;
    const k = Math.min(16, (innerWidth - 360) / wT, (innerHeight - 150) / hT), W0 = Math.round(wT * k), H0 = Math.round(hT * k);   // 整個畫面放得下多大就多大
    this.mapView = { i0, j0, k, go: rooms.filter(r => r.seen && r.id !== cur && canEnter(r)).map(r => r.id), hover: null };
    const sub = W.room != null ? '點房間過去・沒打完的進不去' : '點房間過去';
    const kinds = [...new Set(mapRooms().map(r => r.kind))].filter(k => ROOM_ICON[k]);   // 圖例：這層知道的房間種類＋會發生什麼
    const legend = kinds.map(k => `<div class="lg"><img src="${iconCanvas(k).toDataURL()}" alt=""><b>${ROOM_KINDS[k].name}</b><span>${esc(ROOM_KINDS[k].desc || '')}</span></div>`).join('');
    return ['地圖', sub, '', `<div class="map-wrap"><div class="map" style="width:${W0}px;height:${H0}px"><canvas class="map-cv" width="${W0 * 2}" height="${H0 * 2}" style="width:${W0}px;height:${H0}px"></canvas></div><div class="map-legend">${legend}<div class="lg"><i class="me-dot"></i><b>你</b><span>隊友是各自顏色的圓點</span></div></div></div>`];
  },
  // 地圖上滑鼠指到哪間（照那間的格子範圍）：能傳送的才算
  mapRoomAt(e, cv) {
    const V = this.mapView, b = cv.getBoundingClientRect(), x = (e.clientX - b.left) / V.k + V.i0, y = (e.clientY - b.top) / V.k + V.j0;
    return V.go.find(id => { const [i0, j0, i1, j1] = roomTiles(Run.rooms[id]); return x >= i0 && x < i1 && y >= j0 && y < j1; }) ?? null;
  },

  // 下方的牌組：依模式可以點（選中的標主／副／✓；刪牌第一次點會出現「再點一次」）
  // 下方的牌組照出招順序排；沒在選牌時可以拖曳換位置；下一招標起來
  handHTML(me) {
    const p = playerBySlot(me), nx = p && peekCards(p, 1)[0], nu = nx && (nx.via || nx.card) && (nx.via || nx.card).u;
    const L = deckOf(me), lk = deckLinks(me);
    return L.map((c, i) => {
      const k = this.sel.indexOf(c.u), cf = this.confirm === c.u;
      const full = this.pickMode === 'upg' && !canUpg(c);   // 強化選牌：滿了的變暗、標「滿了」
      const tag = cf ? '再點一次刪掉' : k >= 0 ? (this.pickMode === 'fuse' ? (k ? '副牌' : '主牌') : '刪這張') : full ? '滿了' : '';
      const e = cardEnds(c), flip = !this.pickMode && e[0] !== e[1] ? `<button class="flip" data-flip="${c.u}" title="翻面">⇄</button>` : '';
      return `<div class="slotw${this.pickMode ? '' : ' drag'}" data-slot="${c.u}"><span class="ord${tag ? (cf ? ' warn' : full && k < 0 ? ' full' : ' sel') : c.u === nu ? ' nx' : ''}">${tag || (c.u === nu ? '下一招' : i + 1)}</span>${flip}${cardHTML(c, 'h', `data-card="${c.u}"`, '', `${this.pickMode ? (full ? 'dis' : 'pickable') : ''}${k >= 0 || cf ? ' on' : ''}`, { upg: this.pickMode === 'upg' && !full, last: i === L.length - 1, p, next: c.u === nu, lk: this.pickMode ? null : [!!lk[i - 1], !!lk[i]], where: `第 ${i + 1} 張${c.fu && c.fu.length ? '・融合' : ''}` })}${i === L.length - 1 ? lapIcon(c) : ''}</div>`;
    }).join('');
  },

  // 獎勵：三張大卡（按 1～3 也能選）；遺物是三個圓牌
  rewardStage(offers) {
    const o = offers[0], more = offers.length > 1 ? ` 還有 ${offers.length - 1} 個` : '', me = playerBySlot(Net.mySlot);
    const key = i => `<span class="key">${i + 1}</span>`;
    // 升級：選長哪裡（三種不一樣），每張上緣一塊類型小標
    if (o.k === 'lvl') {
      const T = { card: ['牌', pickTile('', `<img class="pt-card" src="${cardBackURL()}" alt="">`, '新的牌', `再從 ${CFG.RUN.offer} 張選 1 張`)],
        gem: ['寶石', pickTile('', `<i class="pt-slot"><img src="${gemURL(GEM_IDS[Run.lv % GEM_IDS.length], 64)}" alt=""></i>`, '寶石', `再從 ${CFG.RUN.offer} 顆選 1 顆`)],
        upg: ['強化', pickTile('', `<img class="pt-up" src="${upgURL(2, 4)}" alt="">`, '強化', `選一張牌：傷害 +${Math.round(CFG.RUN.upg.per * 100)}%`)] };
      const items = o.list.map((c, i) => `<div class="pick" data-pick="0,${i}"><i class="ttag">${c.t === 'up' ? '右鍵升級' : T[c.t][0]}</i>${c.t === 'up' ? upTile(c.up, playerBySlot(me), '') : T[c.t][1]}${key(i)}</div>`).join('');
      return ['升級：選一個長', more.trim(), '', `<div class="picks lvl">${items}</div><button class="btn" data-pick="0,-1">都不要</button>`];
    }
    // 寶石：三選一（升級、密室）／精英三顆全部拿（可以直接拖到牌的孔，關掉面板自動收下）
    // 精英的寶石：一整塊石板（全部拿，不做成能單選的卡）；按哪裡都是全部拿走
    if (o.k === 'gems') {
      const n = o.list.length, cells = o.list.map(id => `<div class="gs" data-info="${esc(gemInfo(id))}"><i><img src="${gemURL(id, 64)}" alt=""></i><b>${GEMS[id].name}</b><span>${esc(shortLine(GEMS[id].text()))}</span></div>`).join('');
      return ['拿到寶石', more.trim(), '', `<div class="plate gemslab" data-pick="0,0">${cells}</div><button class="btn" data-pick="0,0">${n > 1 ? `全部拿走（${n} 顆）` : '拿走'}</button>`];
    }
    if (o.k === 'gem') {
      const items = o.list.map((id, i) => `<div class="pick" data-pick="0,${i}">${gemTile(id, '')}${key(i)}</div>`).join('');
      return ['選一顆寶石', more.trim(), '', `<div class="picks">${items}</div><button class="btn" data-pick="0,-1">都不要</button>`];
    }
    if (o.k === 'boost') {   // 招式牌＋強化牌：強化三選一（拿了進備用區）
      const items = o.list.map((c, i) => `<div class="pick" data-pick="0,${i}">${boostTile(c, '')}${key(i)}</div>`).join('');
      return ['選一張強化', more.trim() || '拿了先放備用區', '', `<div class="picks">${items}</div><button class="btn" data-pick="0,-1">都不要</button>`];
    }
    const hasUp = o.list.some(c => c.up);
    const items = o.list.map((c, i) => c.up
      ? `<div class="pick" data-pick="0,${i}">${upTile(c.up, playerBySlot(me), '')}<span class="key">${i + 1}</span></div>`
      : o.k === 'card'
      ? `<div class="pick">${cardHTML(c, 'l', `data-pick="0,${i}"`, '', '', { where: '選牌' })}<span class="key">${i + 1}</span></div>`
      : `<div class="pick"><div class="relic big" style="--rc:${RELICS[c].col}" data-pick="0,${i}" data-relic="${c}"><img class="r-art" src="${relicArtURL(c)}" alt=""><b>${RELICS[c].name}</b><span>${esc(RELICS[c].text())}</span></div><span class="key">${i + 1}</span></div>`).join('');
    return [o.k === 'up' ? '選一個右鍵升級' : o.k !== 'card' ? '選一個遺物' : hasUp ? '選一個' : boostOn(Net.mySlot) ? '選一張招式' : '選一張牌', more.trim() || (boostOn(Net.mySlot) && o.k === 'card' ? '拿了先放備用區' : ''), '',
      `<div class="picks">${items}</div><button class="btn" data-pick="0,-1">都不要</button>`];
  },
  // 強化：點下面一張牌（升級三選一、密室、王、商店都走這裡）
  upgStage() {
    const F = this.upgFrom, sub = F.g != null ? `商店・◆ ${CFG.RUN.price.upg}` : '';
    return ['強化：選一張牌', sub, '', `<div class="upg-stage"><img src="${upgURL(2, 6)}" alt=""><div class="diff">點下面一張牌：基礎傷害 +${Math.round(CFG.RUN.upg.per * 100)}%，每張最多 ${CFG.RUN.upg.max} 次<br><span class="dim">滑鼠停在牌上看強化後的數字；融好的牌每一段都加</span></div></div>
      <button class="btn" data-upgx="1">${F.c == null && F.g == null ? '不要' : '返回'}</button>`];
  },

  // 融合台（休息選了融合也是這塊）：主牌 ＋ 接法 ＋ 副牌 ＝ 結果；下面寫清楚融完這一刀怎麼打
  //   接法：直排三顆（選不了的壓暗、斜一道線）；先幫忙選兩頭對上的顏色；特別配方不用選
  //   只選了主牌：滑鼠停在別張上，結果那格先半透明預覽（hoverU）
  fuseStage(me) {
    const rest = this.obj === 'rest', sel = this.sel.map(u => findCard(me, u)).filter(Boolean), main = sel[0];
    const hov = !sel[1] && main && this.hoverU != null && this.hoverU !== main.u ? findCard(me, this.hoverU) : null, sub = sel[1] || hov;
    const rc = main && sub ? fuseRecipe(main, [sub]) : null;
    const col = rc ? null : sel[1] ? this.fuseCol : sub ? fuseSuggest(main, sub) || ['B', 'Y', 'R'].find(k => canFuse(main, [sub], k)) : null;
    const slot = (c, label) => `<div class="slot${c ? ' full' : ''}" data-aslot="${label === '主牌' ? 0 : 1}"><div class="s-label">${label}</div>${c ? cardHTML(c, 'm', `data-card="${c.u}"`, '', '', { where: label }) : '<div class="s-empty">點一張牌</div>'}</div>`;
    const why = k => k === 'R' ? '蓄力這類牌接不了紅：沒時間蓄' : '黃的一組只能有一種出手方式';
    const cols = rc ? '<div class="fcols rc">特別配方：<br>換特性</div>' : `<div class="fcols${sel[1] && this.fuseCol ? ' has' : ''}">${Object.keys(LINKS).map(k => {
      const can = !main || !sub || canFuse(main, [sub], k);
      return `<button class="fcol${sel[1] && this.fuseCol === k ? ' on' : ''}${can ? '' : ' no'}" style="--lc:${LAP_ICON[k].c}" ${can && sel[1] ? `data-fcol="${k}"` : ''} title="${can ? `${LINKS[k].name}：${LINKS[k].fuse}` : why(k)}"><i></i><span>${LINKS[k].name}</span></button>`; }).join('')}</div>`;
    let h = '<div class="altar">' + slot(main, '主牌') + cols + slot(sel[1], '副牌');
    let res = '<div class="s-empty">？</div>', ok = false, h2 = '';
    const lines = [];
    if (main && sub) {
      const can = canFuse(main, [sub], col);
      if (can) {
        const r = Object.assign({ u: 0 }, fuseResult(main, [sub], col));
        ok = !!sel[1];
        res = `<div class="${ok ? '' : 'peek'}">${cardHTML(r, 'm', '', '', 'result', { where: '融合結果' })}</div>`;
        if (r.rc) lines.push(`<b class="good">特別配方！融出「${RECIPES[r.rc].name}」</b>`);
        const sg = !r.rc && r.fu[(main.fu || []).length].g;   // 接縫兩顆寶石：融之前先寫會合成什麼
        // 合成預覽：主牌右頭那顆 ＋ 副牌左頭那顆 → 合成那顆（鎖住的樣子），後面接說明；只有一顆畫那顆＋照留
        if (sg && sg.length === 2) lines.push(`<span class="gpair"><img src="${gemURL(sg[0], 32)}" alt=""><b>＋</b><img src="${gemURL(sg[1], 32)}" alt=""><b>→</b><img src="${pairURL(sg[0], sg[1], 32)}" alt="">寶石合成：${esc(pairText(sg[0], sg[1]))}</span>`);
        else if (sg && sg.length === 1) lines.push(`<span class="gpair"><img src="${lockedURL(sg[0], 32)}" alt=""><b>照留</b></span>`);
        else if (ok) { this.fusePrev = r; h2 = `<div class="fuse-how"><canvas class="fuse-anim" width="1240" height="400"></canvas><ol>${[r, ...r.fu].map((x, i) => `<li>${i ? `<b class="lk" style="--lc:${LAP_ICON[x.col].c}">${LINKS[x.col].name}</b>` : '先出'}<b>${CARDS[x.id].name}</b></li>`).join('')}</ol></div>`; }
      } else if (sel[1]) { const bad = CARDS[main.id].copy || CARDS[sub.id].copy ? '照抄的牌不能融' : hasFx(cardDef(main), 'nock') ? '搭箭不出手，不能當主牌' : ''; lines.push(bad ? `<span class="bad">${bad}</span>` : '選一種接法'); }   // 還沒選接法：一般骨白字
    }
    h += `<div class="op">＝</div><div class="slot res"><div class="s-label">結果</div>${res}</div></div>`;
    h += h2 + `<div class="diff">${lines.join('<br>') || '兩張永久接成一張，接法自己選'}</div>`;
    if (sel[1]) h += `<button class="btn main${ok ? '' : ' dis'}" data-fuse="1">融合</button>`;
    if (rest) h += '<button class="btn" data-mode="fuse">換別的</button>';
    return rest ? ['休息・融合', '融完就用掉這次休息', '#6bff8f', h] : ['融合台', `剩 ${objLeft(myRoom(), me)} 次`, '#d090ff', h];
  },

  restStage(me, used) {
    if (used) return ['休息', '你休息過了', '#6bff8f', ''];
    const p = playerBySlot(me), heal = p ? Math.round(Math.min(p.maxhp - p.hp, p.maxhp * CFG.RUN.restHeal)) : 0, small = deckOf(me).length <= CFG.DECK.min;
    return ['休息', '選一個', '#6bff8f', `<div class="choices">
      <div class="choice" data-rest="heal">${PIX_HEART}<b>回血</b>${p ? `<i class="hpbar"><i style="width:${p.hp / p.maxhp * 100}%"></i><i class="add" style="width:${heal / p.maxhp * 100}%"></i></i>` : ''}<span>${heal ? `回 ${heal} 血` : '滿血'}</span></div>
      <div class="choice${this.pickMode === 'rest' ? ' on' : ''}${small ? ' dis' : ''}" data-mode="rest">${PIX_CUT}<b>刪一張牌</b><span>${small ? `牌組最少 ${CFG.DECK.min} 張` : '點這裡，再點下面的牌'}</span></div>
      <div class="choice${deckOf(me).length < 2 ? ' dis' : ''}" data-mode="fuse">${PIX_FUSE}<b>融合一次</b><span>選兩張牌，接法自己選</span></div></div>`];
  },

  shopStage(me, room, gold) {
    const P = CFG.RUN.price, S = Run.shops[room.id] || { cards: {}, wares: [] }, L = S.cards[me] || [], small = deckOf(me).length <= CFG.DECK.min;
    const shelf = L.map((it, n) => !it ? '<div class="ware"><div class="sold">賣掉了</div></div>' : `<div class="ware">${cardHTML(it.c, 'h', `data-buy="${n}"`, '', gold < it.cost ? 'dis' : '', { where: `商店・◆${it.cost}` })}<div class="price${gold < it.cost ? ' no' : ''}">◆ ${it.cost}</div></div>`).join('');
    // 共用貨架：紅水瓶、遺物（被隊友買走就變「賣掉了」）；買不了的寫原因
    const ware = (it, w) => {
      if (!it) return '<div class="ware"><div class="sold sm">賣掉了</div></div>';
      const pot = it.k === 'potion', col = pot ? POTION_COL : RELICS[it.id].col, no = !canBuy(me, it);
      const why = gold < it.cost ? `還差 ◆ ${it.cost - gold}` : pot && no ? `最多帶 ${CFG.RUN.potion.max} 瓶` : no ? '已經有了' : '';
      const name = pot ? '紅水瓶' : RELICS[it.id].name, text = pot ? `Q 喝，回 ${Math.round(CFG.RUN.potion.heal * 100)}% 血` : RELICS[it.id].text();
      return `<div class="ware"><div class="good${no ? ' dis' : ''}" style="--rc:${col}" data-ware="${w}" data-info="${esc(text)}"><img class="r-art" src="${relicArtURL(pot ? '_potion' : it.id)}" alt=""><div><b>${name}</b><span>${esc(shortLine(text))}</span></div></div><div class="price${no ? ' no' : ''}">◆ ${it.cost}${why ? `<small class="why"> ${why}</small>` : ''}</div></div>`;
    };
    // 自己的寶石、強化、染色：200×88 商品格（左圖右字，價錢在下面）
    const good = (it, g) => {
      if (!it) return '<div class="ware"><div class="good sold">賣掉了</div></div>';
      const no = !canBuy(me, it), art = it.k === 'gem' ? gemURL(it.id, 56) : it.k === 'upg' ? upgURL(2, 4) : dyeURL();
      const name = it.k === 'gem' ? GEMS[it.id].name : it.k === 'upg' ? '強化' : '染色', text = it.k === 'gem' ? shortLine(GEMS[it.id].text()) : it.k === 'upg' ? `選一張牌：傷害 +${Math.round(CFG.RUN.upg.per * 100)}%` : '牌的一頭改成要的顏色';
      return `<div class="ware"><div class="good${no ? ' dis' : ''}"${no ? '' : ` data-good="${g}"`}${it.k === 'gem' ? ` data-info="${esc(gemInfo(it.id))}"` : ''}><img src="${art}" alt=""><div><b>${name}</b><span>${esc(text)}</span></div></div><div class="price${gold < it.cost ? ' no' : ''}">◆ ${it.cost}</div></div>`;
    };
    const goods = `<div class="goods">${(S.goods && S.goods[me] || []).map((it, g) => (boostOn(me) ? BoostUI.good(it, g, gold) : good(it, g))).join('')}</div>`;
    // 別人賣的寶石：左上角那個人的顏色圓點
    const sold = (it, w) => !it ? '<div class="ware"><div class="good sold">賣掉了</div></div>'
      : `<div class="ware"><div class="good${gold < it.cost ? ' dis' : ''}" data-ware="${w}" data-info="${esc(gemInfo(it.id))}"><i class="by" style="background:${CFG.COLORS[(Run.order.indexOf(it.by) + CFG.COLORS.length) % CFG.COLORS.length]}"></i><img src="${gemURL(it.id, 56)}" alt=""><div><b>${GEMS[it.id].name}</b><span>${esc(shortLine(GEMS[it.id].text()))}</span></div></div><div class="price${gold < it.cost ? ' no' : ''}">◆ ${it.cost}</div></div>`;
    const shared = `<div class="sec">全隊搶<small>被買走就沒了</small></div><div class="shelf wares">${S.wares.map((it, w) => it && it.k === 'gem' ? sold(it, w) : ware(it, w)).join('')}</div>`;
    // 按不了的寫原因（錢不夠只變灰的話看不出為什麼）
    const why = (cost, extra) => (extra || (gold < cost ? `還差 ◆ ${cost - gold}` : ''));
    const opt = (mode, name, cost, extra) => { const w = why(cost, extra); return `<button class="btn${this.pickMode === mode ? ' on' : ''}"${w ? ' disabled' : ''} data-mode="${mode}">${name} <span class="price${gold < cost ? ' no' : ''}">◆ ${cost}</span></button>${w ? `<small class="why">${w}</small>` : ''}`; };
    // 刪牌、賣寶石放在 2×2 商品格右邊（跟牌組一起放，放最下面會超出畫面、賣寶石拖不到）
    return ['商店', '', '', `<div class="sec">只賣給你</div><div class="shop-mine"><div class="shelf">${shelf}</div><div class="mine-row">${goods}<div class="shop-ops col">
      ${boostOn(me) ? BoostUI.shopOps() : `${opt('remove', '刪一張牌', P.remove, small ? `牌組最少 ${CFG.DECK.min} 張` : '')}<div class="sell-zone"><img src="${coinURL()}" alt=""><span>拖寶石來賣 ◆ ${P.sell}</span></div>`}</div></div></div>${shared}`];
  },

  // 牌組總覽（Tab）：遺物、隊友（看得到幾張、幾個遺物；不能送牌）
  deckStage(me) {
    let side = statsPanelHTML(me);
    const mates = W.players.filter(p => p.slot !== me && !p.gone);
    if (mates.length) {
      side += `<div class="sec">隊友</div><div class="mates">`;
      for (const p of mates) side += `<div class="mate-card" style="--mc:${p.color}"><b>${esc(p.name)}</b><span>${CHARS[p.char].name}・${deckOf(p.slot).length} 張・遺物 ${relicsOf(p.slot).length}</span></div>`;
      side += '</div>';
    }
    // 牌組在右邊（每個面板都一樣）；左邊放牌以外的東西
    return ['牌組', '', '', `<div class="bag top">${side}</div>`];
  },

  // 點了什麼：回傳有沒有做事
  click(b) {
    const d = b.dataset, me = Net.mySlot;
    if (boostOn(me)) { const r = BoostUI.click(b); if (r !== undefined) return r; }
    if (d.mode) { this.pickMode = this.pickMode === d.mode ? null : d.mode; this.sel = []; this.confirm = null; this.fuseCol = null; this.hoverU = null; }
    else if (d.fcol) this.fuseCol = d.fcol;
    else if (d.card) {
      const u = +d.card, i = this.sel.indexOf(u);
      if (this.pickMode === 'fuse') {
        if (i >= 0) this.sel.splice(i, 1); else if (this.sel.length < 2) this.sel.push(u);
        const [a, b] = this.sel.map(x => findCard(me, x)); this.fuseCol = a && b ? fuseSuggest(a, b) : null; this.hoverU = null;   // 先幫忙選兩頭對上的顏色
      }
      else if (this.pickMode === 'upg') {   // 強化：升級三選一、密室帶 n／c，商店帶 g
        if (!canUpg(findCard(me, u))) return false;
        const F = this.upgFrom; this.upgFrom = null; this.pickMode = null;
        runDo(F.g != null ? { k: 'buy', g: F.g, u } : { k: 'pick', n: F.n, c: F.c != null ? F.c : 0, u });
      }
      else if (this.pickMode === 'remove' || this.pickMode === 'rest') {
        if (this.confirm !== u) this.confirm = u;
        else { runDo(this.pickMode === 'rest' ? { k: 'rest', v: 'remove', u } : { k: 'remove', u }); this.pickMode = null; this.confirm = null; }
      }
      else return false;
    }
    else if (d.flip) runDo({ k: 'flip', u: +d.flip });
    else if (d.fuse) {
      const op = { u: this.sel.slice(), col: this.fuseCol };
      if (this.obj === 'rest') { runDo(Object.assign({ k: 'rest', v: 'fuse' }, op)); this.pickMode = null; }   // 休息：融完就用掉這次
      else { const more = objLeft(myRoom(), me) > 1; runDo(Object.assign({ k: 'fuse' }, op)); this.pickMode = more ? 'fuse' : null; }
      this.sel = []; this.fuseCol = null;
    }
    else if (d.pick) {
      const [n, c] = d.pick.split(',').map(Number), o = (Run.offers[me] || [])[n], it = o && o.list && o.list[c];
      if (o && o.k === 'lvl' && it && it.t === 'upg') this.upgFrom = { n, c };   // 升級選了強化：先選一張牌
      else if (o && o.k === 'gems') { const at = [...document.querySelectorAll('#panel .gemslab .gs i')].map(x => x.getBoundingClientRect()), ids = o.list.slice(); gemsGo(ids, at); runDo({ k: 'pick', n, c }); }
      else if (o && o.k === 'gem' && it) { const at = b.getBoundingClientRect(); gemsGo([it], at); runDo({ k: 'pick', n, c }); }
      else runDo({ k: 'pick', n, c });
    }
    else if (d.upgx) { const F = this.upgFrom; this.upgFrom = null; if (F && F.c == null && F.g == null) runDo({ k: 'pick', n: F.n, c: -1 }); }   // 密室的強化不要了／其他退回
    else if (d.good) { const g = +d.good, S = Run.shops[myRoom().id], it = S && S.goods[me][g]; if (!it) return false; if (it.k === 'upg') this.upgFrom = { g }; else if (it.k === 'dye' && boostOn(me)) { this.pickMode = 'dye'; BoostUI.dyeFrom = { g }; } else if (it.k === 'dye') this.smash = { buy: g, pick: null }; else { const at = b.getBoundingClientRect(), ok = canBuy(me, it); if (ok && it.k === 'gem') gemsGo([it.id], at); runDo({ k: 'buy', g }); } }
    else if (d.buy) runDo({ k: 'buy', n: +d.buy });
    else if (d.ware) { const S = Run.shops[myRoom().id], it = S && S.wares[+d.ware], at = b.getBoundingClientRect(), ok = it && canBuy(me, it); if (ok && it.k === 'gem') gemsGo([it.id], at); runDo({ k: 'buy', w: +d.ware }); }
    else if (d.warp) { runDo({ k: 'warp', to: +d.warp }); this.warp = { to: +d.warp, t: performance.now() }; return false; }   // 地圖等人到了新房間才關（隊友要等房主回覆）
    else if (d.rest) runDo({ k: 'rest', v: d.rest });
    return true;
  },

  // 拖曳換順序：不用瀏覽器內建的拖曳（只會拖一張半透明的圖）。
  //   按住移動超過 6 點才算拖（只是點一下照樣是點）；整張牌浮起來跟著滑鼠，經過的位置即時讓開；放開才送出新順序
  initDrag() {
    $('panel').addEventListener('pointerdown', e => {
      const s = e.button === 0 && !this.smash && !e.target.closest('[data-flip], .sock.has') && e.target.closest('.slotw.drag');
      if (!s) return;
      e.preventDefault();
      this.dragEnd(true);   // 上一次沒收到放開：先收掉拿著的牌
      this.drag = { s, x0: e.clientX, y0: e.clientY, on: false };
    });
    addEventListener('pointermove', e => {
      const d = this.drag;
      if (!d) return;
      if (!e.buttons) return this.dragEnd(true);   // 左鍵已經放開卻沒收到 pointerup
      if (!d.on) { if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 6) return; this.dragStart(d, e); }
      this.dragMove(d, e);
    });
    addEventListener('pointerup', () => this.dragEnd(false));
    addEventListener('pointercancel', () => this.dragEnd(true));
  },
  dragStart(d, e) {
    const card = d.s.querySelector('.card'), r = card.getBoundingClientRect();
    Object.assign(d, { on: true, dx: e.clientX - r.left, dy: e.clientY - r.top, row: d.s.parentElement });
    // 影子牌包一層：牌本身有 clip-path，陰影要畫在外層才不會被切掉
    d.ghost = document.createElement('div'); d.ghost.className = 'drag-ghost'; d.ghost.style.width = r.width + 'px';
    d.ghost.appendChild(card.cloneNode(true)); document.body.appendChild(d.ghost);
    d.s.classList.add('lift'); document.body.classList.add('dragging'); $('tip').style.display = 'none';
  },
  dragMove(d, e) {
    d.ghost.style.left = e.clientX - d.dx + 'px'; d.ghost.style.top = e.clientY - d.dy + 'px';
    // 找最近的那張（用排版位置，不用動畫中的位置，不然會來回跳）：滑鼠在它左半邊就插到前面、右半邊插到後面
    const R = d.row.getBoundingClientRect(), mx = e.clientX - R.left + d.row.scrollLeft, my = e.clientY - R.top + d.row.scrollTop;
    let best = null, bd = 1e9;
    for (const x of deckSlots(d.row)) {
      if (x === d.s) continue;
      const cx = x.offsetLeft + x.offsetWidth / 2, cy = x.offsetTop + x.offsetHeight / 2, dd = Math.hypot(mx - cx, (my - cy) * 1.5);
      if (dd < bd) { bd = dd; best = { x, cx }; }
    }
    if (!best) return;
    const ref = mx < best.cx ? best.x : best.x.nextElementSibling;
    if (ref === d.s || d.s.nextElementSibling === ref) return;
    // 讓開的動畫（FLIP）：先記位置、搬過去、再從舊位置滑到新位置
    const all = [...d.row.children], old = new Map(all.map(x => [x, [x.offsetLeft, x.offsetTop]]));
    d.row.insertBefore(d.s, ref);
    for (const x of all) {
      const [ox, oy] = old.get(x), dx = ox - x.offsetLeft, dy = oy - x.offsetTop;
      if (!dx && !dy) continue;
      x.style.transition = 'none'; x.style.transform = `translate(${dx}px, ${dy}px)`; x.offsetWidth;
      x.style.transition = 'transform 0.16s ease-out'; x.style.transform = '';
    }
    deckSlots(d.row).forEach((x, i) => { const o = x.querySelector('.ord'); if (o && !o.classList.contains('nx')) o.textContent = i + 1; });
    this.dragLinks(d);
  },
  // 拖曳中：照現在的位置重算接縫，放下去會接上的先亮起來（兩端的色條也跟著變）
  dragLinks(d) {
    const S = deckSlots(d.row), lk = deckLinks(Net.mySlot, S.map(x => +x.dataset.slot));
    S.forEach((x, i) => {
      const j = x.querySelector('.cj');
      for (const [side, on] of [['l', !!lk[i - 1]], ['r', !!lk[i]]]) { const e = x.querySelector('.card .ce.' + side); if (e && (e.classList.contains('on') || e.classList.contains('off'))) { e.classList.toggle('on', on); e.classList.toggle('off', !on); } }
    });
    markChains(d.row, lk, true);
  },
  dragEnd(cancel) {
    const d = this.drag;
    this.drag = null;
    if (!d || !d.on) return;
    d.ghost.remove(); d.s.classList.remove('lift'); document.body.classList.remove('dragging');
    // 放開時滑鼠底下的牌也會收到 click：這一下不算點
    this.dragged = true; setTimeout(() => { this.dragged = false; }, 0);
    const L = deckSlots(d.row).map(x => +x.dataset.slot);
    if (!cancel && L.join() !== deckOf(Net.mySlot).map(c => c.u).join()) runDo({ k: 'order', u: L });
    this.refresh();
  },

  // 融合台拖曳（選牌融合時）：主牌、副牌拖到另一格＝互換、拖到別處＝拿下來；包包的牌拖到一格＝放上去（已經在另一格就互換）
  initAltarDrag() {
    $('panel').addEventListener('pointerdown', e => {
      const c = e.button === 0 && this.pickMode === 'fuse' && e.target.closest('[data-aslot] .card[data-card], .hand-row .card[data-card]');
      if (!c) return;
      e.preventDefault();
      this.altarDrop(null);
      this.adrag = { u: +c.dataset.card, onAltar: !!c.closest('[data-aslot]'), el: c, x0: e.clientX, y0: e.clientY, on: false };
    });
    addEventListener('pointermove', e => {
      const d = this.adrag;
      if (!d) return;
      if (!e.buttons) return this.altarDrop(null);
      if (!d.on) {
        if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 6) return;
        const r = d.el.getBoundingClientRect();
        Object.assign(d, { on: true, dx: e.clientX - r.left, dy: e.clientY - r.top, ghost: document.createElement('div') });
        d.ghost.className = 'drag-ghost'; d.ghost.style.width = r.width + 'px'; d.ghost.appendChild(d.el.cloneNode(true)); document.body.appendChild(d.ghost);
        document.body.classList.add('dragging'); $('tip').style.display = 'none';
      }
      d.ghost.style.left = e.clientX - d.dx + 'px'; d.ghost.style.top = e.clientY - d.dy + 'px';
      const hot = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-aslot]');
      document.querySelectorAll('#panel [data-aslot]').forEach(x => x.classList.toggle('hot', x === hot));
    });
    addEventListener('pointerup', e => this.altarDrop(e));
    addEventListener('pointercancel', () => this.altarDrop(null));
  },
  altarDrop(e) {
    const d = this.adrag;
    this.adrag = null;
    if (!d || !d.on) return;
    d.ghost.remove(); document.body.classList.remove('dragging');
    this.dragged = true; setTimeout(() => { this.dragged = false; }, 0);
    if (e) {
      const t = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-aslot]'), k = t ? +t.dataset.aslot : -1, S = this.sel.slice(), i = S.indexOf(d.u);
      if (k >= 0 && i !== k) { if (i >= 0) [S[i], S[k]] = [S[k], S[i]]; else S[k] = d.u; }
      else if (k < 0 && d.onAltar) S.splice(i, 1);
      this.sel = S.filter(u => u != null);
      const [a, b] = this.sel.map(x => findCard(Net.mySlot, x)); this.fuseCol = a && b ? fuseSuggest(a, b) : null; this.hoverU = null;
    }
    this.refresh();
  },

  // 拖寶石：寶石欄的、孔裡的都能拿起來。放到孔＝嵌上（有寶石就互換）、孔裡的放回寶石欄＝拿下來、寶石欄的放到敲碎台＝準備敲碎
  initGemDrag() {
    $('panel').addEventListener('pointerdown', e => {
      if (e.button !== 0 || this.smash || this.pickMode) return;
      const t = e.target.closest('.gem32[data-bag], .sock.has[data-sock]');
      if (!t) return;
      const me = Net.mySlot;
      let from, id;
      if (t.dataset.bag != null) { from = { b: +t.dataset.bag }; id = bagOf(me)[from.b]; }
      else { const [u, s] = t.dataset.sock.split(',').map(Number), c = findCard(me, u); from = { u, s }; id = c && gemsOf(c)[s]; }
      if (!id) return;
      e.preventDefault(); e.stopPropagation();
      this.gemDragCancel();   // 上一次沒收到放開（在視窗外放開）：先收掉，不然那顆拿著的寶石圖會一直留在畫面上
      this.gdrag = { from, id, el: t, x0: e.clientX, y0: e.clientY, on: false };
    }, true);
    addEventListener('pointermove', e => {
      const d = this.gdrag;
      if (!d || d.done) return;   // 剛放開（gdrag 下一拍才清掉）：手還在動不能再拿起一顆，不然那顆圖會一直留在畫面上
      if (!e.buttons) return this.gemDragCancel();   // 左鍵已經放開卻沒收到 pointerup
      if (!d.on) {
        if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 4) return;
        d.on = true; d.ghost = document.createElement('img'); d.ghost.className = 'gem-ghost'; d.ghost.src = gemURL(d.id, 32); document.body.appendChild(d.ghost);
        d.el.classList.add('lift'); document.body.classList.add('gemdrag'); $('tip').style.display = 'none';
      }
      d.ghost.style.left = e.clientX + 12 + 'px'; d.ghost.style.top = e.clientY - 12 - 38 + 'px';   // 寶石左下角在滑鼠右上（不蓋住目標孔和它的金框）
      const at = this.gemDrop(e);
      for (const x of document.querySelectorAll('#panel .hov')) if (x !== at.el) x.classList.remove('hov');
      if (at.el) at.el.classList.add('hov');
      const pk = at.to && at.to.u != null ? at.to.u + ',' + at.to.s : '';
      if (pk !== d.pk) { d.pk = pk; setTimeout(() => this.gemPreview(d, at.to), 0); }   // 等滑鼠移進孔的 mouseover 先寫完說明框
    });
    addEventListener('pointerup', e => {
      const d = this.gdrag;
      if (!d) return;
      if (!d.on) { this.gdrag = null; return; }
      const at = this.gemDrop(e);
      d.ghost.remove(); d.el.classList.remove('lift'); document.body.classList.remove('gemdrag');
      d.done = true; setTimeout(() => { this.gdrag = null; }, 0);   // 放開那一下的 click 不算
      const me = Net.mySlot, mouse = { x: e.clientX + 12, y: e.clientY - 50, w: 38, h: 38 }, home = d.el.getBoundingClientRect();
      const old = at.to && at.to.u != null ? gemsOf(findCard(me, at.to.u) || {})[at.to.s] : null, oldAt = old && at.el.getBoundingClientRect();
      let ok = false;
      if (at.to) { ok = runDo({ k: 'gem', from: d.from, to: at.to }) !== false; if (ok) Sfx.play('ui'); }
      else if (at.smash) { this.smash = { b: d.from.b, pick: null }; Sfx.play('ui'); ok = true; }
      else if (at.sell) { ok = runDo({ k: 'sell', b: d.from.b }) !== false; if (ok) Sfx.play('ui'); }
      this.gdrag.on = false; this.refresh();
      if (!ok) { flyGem(d.id, mouse, home); return; }   // 放在別的地方：飛回原位
      if (at.to === 'bag') { const t = rectOf(`.gem32[data-gem="${d.id}"]`); if (t) flyGem(d.id, mouse, t); return; }
      if (old) { const t = rectOf(`.gem32[data-gem="${old}"]`); if (t) flyGem(old, oldAt, t); }   // 互換：舊的那顆飛回寶石欄
      if (at.to && at.to.u != null) gemFlash(at.to.u, at.to.s);
    });
    addEventListener('pointercancel', () => this.gemDragCancel());
    addEventListener('blur', () => { this.gemDragCancel(); this.dragEnd(true); });   // 切走視窗：拿著的寶石、牌都放回去
  },
  // 拖寶石沒放成（取消、沒收到放開）：拿著的圖收掉、飛回原位
  gemDragCancel() {
    const d = this.gdrag;
    if (!d || d.done) return;
    this.gdrag = null;
    if (!d.on) return;
    const g = d.ghost.getBoundingClientRect(), home = d.el.isConnected && d.el.getBoundingClientRect();
    d.ghost.remove(); d.el.classList.remove('lift'); document.body.classList.remove('gemdrag');
    for (const x of document.querySelectorAll('#panel .hov')) x.classList.remove('hov');
    this.refresh();
    if (home) flyGem(d.id, g, home);
  },
  // 嵌之前先看到：拿著寶石停在孔上，數值面板會變的那幾行寫「舊 → 新」；沒有面板的畫面寫在說明框
  gemPreview(d, to) {
    const me = Net.mySlot, sp = document.querySelector('#panel .st-panel'), info = document.querySelector('#panel .hand-info');
    const D2 = to && to.u != null && d.on ? gemDeck(me, d.from, to, d.id) : null;
    const dead = D2 && !litGemsOf(D2).some(x => x.u === to.u && x.side === to.s);
    if (sp) { sp.outerHTML = statsPanelHTML(me, D2 && !dead ? D2 : null); paintPortraits(document.querySelector('#panel .st-panel'), () => (playerBySlot(me) || {}).color || '#c8b898'); }
    if (!info || !D2) return;
    const add = dead ? ['這頭沒接上：不會亮'] : sp ? [] : statDiff(me, D2);
    if (add.length) info.insertAdjacentHTML('beforeend', `<div class="st-note">${add.map(esc).join('<br>')}</div>`);
  },
  // 寶石放在這裡會怎樣：{ el 要亮框的東西, to 嵌到哪（RUN_OPS.gem 的 to）, smash 敲碎台 }
  gemDrop(e) {
    const d = this.gdrag, x = document.elementFromPoint(e.clientX, e.clientY);
    const s = x && x.closest('.sock[data-sock]');
    if (s) { const [u, k] = s.dataset.sock.split(',').map(Number); return d.from.u === u && d.from.s === k ? {} : { el: s, to: { u, s: k } }; }
    if (x && x.closest('.gb-smash') && d.from.b != null) return { el: x.closest('.gb-smash'), smash: 1 };
    if (x && x.closest('.sell-zone') && d.from.b != null) return { el: x.closest('.sell-zone'), sell: 1 };
    if (x && x.closest('.gem-bar') && d.from.u != null) return { el: x.closest('.gem-bar'), to: 'bag' };
    return {};
  },

  init() {
    const SEL = '[data-mode],[data-flip],[data-card],[data-fuse],[data-fcol],[data-pick],[data-buy],[data-ware],[data-rest],[data-warp],[data-upgx],[data-good],[data-cell],[data-bend],[data-bdye],[data-bu],[data-mcol],[data-mok],[data-bmode]';
    $('panel').addEventListener('click', e => {
      if (this.smash && !this.dragged && !(this.gdrag && this.gdrag.done)) {   // 敲碎：先點一頭、再點顏色；點別的地方不算
        const y = e.target.closest('[data-dye]'), end = e.target.closest('[data-end], .sock[data-sock]');
        if (y && !y.disabled) {
          const { b, buy } = this.smash, { u, s } = this.smash.pick, id = b != null && bagOf(Net.mySlot)[b], at = rectOf('.gb-smash i'), col = y.dataset.dye;
          const ok = buy != null ? runDo({ k: 'buy', g: buy, u, s, col }) : runDo({ k: 'smash', b, u, s, col });   // 商店的染色：不用寶石，用金幣
          if (ok !== false) { this.smash = null; this.dyed = { u, s, t: performance.now() }; Sfx.play('ui'); if (at && id) shatterFx(at, GEM_CATS[GEMS[id].cat].col); }
          this.refresh(); return;
        }
        if (end) { const [u, s] = (end.dataset.end || end.dataset.sock).split(',').map(Number); this.smash.pick = { u, s }; Sfx.play('ui'); this.refresh(); return; }
        if (e.target.closest('.hand-row')) return;
      }
      const b = e.target.closest(SEL);
      if (!b || b.disabled || b.classList.contains('dis') || this.dragged || (this.gdrag && this.gdrag.done)) return;
      if (this.click(b)) { Sfx.play('ui'); this.refresh(); }
    });
    this.initDrag();
    this.initAltarDrag();
    this.initGemDrag();
    BoostUI.init();
    // 選獎勵：1～3
    addEventListener('keydown', e => {
      if (!this.on || !/^[1-3]$/.test(e.key) || !(Run.offers[Net.mySlot] || []).length) return;
      const b = document.querySelector(`#panel [data-pick="0,${+e.key - 1}"]`);
      if (b && this.click(b)) { Sfx.play('ui'); this.refresh(); }
    });
  },
};
