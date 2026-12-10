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
  const tr = c.tr.map(t => `<span class="tr" style="--tc:${TRAITS[t].col}"><img src="${traitIconURL(t)}" alt="">${TRAITS[t].name}</span>`).join('');
  const ends = cardEnds(c).map((k, i) => k === '-' ? '' : `<i class="ce ${'lr'[i]}${at.lk ? (at.lk[i] ? ' on' : ' off') : ''}" style="--st:${bandBg(k)}" title="${'左右'[i]}端 ${endTip(k)}"></i>`).join('');
  return `<div class="card ${size}${c.rc ? ' rc' : ''} ${cls}" style="--sc:${S.col}" ${attr}>${ends}
    <div class="c-top"><b class="c-dmg${dmg !== d.dmg ? ' up' : ''}">${hasFx(d, 'nock') ? '—' : d.copy ? '抄' : dmg}</b>${why.length ? `<span class="c-why">${d.dmg} ${why.join(' ')}</span>` : ''}<span class="c-shape">${S.name}${d.mode ? '・' + MODES[d.mode].name : ''}</span></div>
    <img class="c-art" src="${cardArtURL(c)}" alt="">
    <div class="c-name">${esc(cardName(c))}${c.v ? `<small class="c-var" title="${END_VARIANTS[c.v].text}">${END_VARIANTS[c.v].name}</small>` : ''}</div>
    <div class="c-tr">${tr}</div>
    <div class="c-desc">${esc(cardText(c))}</div>${extra}</div>`;
}

// 右鍵升級的牌（選獎勵、牌組總覽）：說明照這個人現在的右鍵數字寫
function upHTML(id, p, attr, small) {
  const U = RMB_UPS[id], C = CHARS[U.ch];
  return `<div class="relic up${small ? '' : ' big'}" style="--rc:${UP_COL}" ${attr}><img class="r-art" src="${relicArtURL('_up')}" alt=""><b>${U.name}</b><small>右鍵${C.rmb.name}升級</small><span>${esc(U.text(p && p.char === U.ch ? rmbDef(p) : C.rmb))}</span></div>`;
}
const UP_COL = '#ffb14a';
// 牌邊的色塊：斜紋（跟牌的切角同方向）＋左右壓暗＋上亮下暗＋底色
const bandBg = k => bandTex + endFill(k);
// 一端的底色：白端米白；半色上下兩段（中間一條暗縫隔開，像兩張書籤），上面那段＝兩種都對上時算的顏色
const endFill = k => k === 'W' ? END_WHITE : k.length > 1 ? `linear-gradient(${LINKS[k[0]].col} calc(50% - 2px), #1a110a calc(50% - 2px) calc(50% + 2px), ${LINKS[k[1]].col} calc(50% + 2px))` : LINKS[k].col;
const END_WHITE = '#d8ccb4';
const bandTex = 'repeating-linear-gradient(135deg, rgba(20,12,6,.18) 0 1.5px, transparent 1.5px 8px), linear-gradient(90deg, rgba(20,12,6,.45), transparent 35%, transparent 65%, rgba(20,12,6,.45)), '
  + 'linear-gradient(rgba(255,235,200,.16), transparent 30%, transparent 70%, rgba(0,0,0,.25)), ';
const RoomUI = {
  on: false,
  obj: null,       // 用 E 打開的：房間中間的哪個東西
  drag: null,      // 正在拖的牌（編號）
  offerN: 0,       // 上一幀有幾個獎勵：變多了就等房間收尾演完自己跳出來
  auto: false,
  want: false,     // 有獎勵沒選就走到門口：馬上跳出來（不等房間收尾演完）
  pickMode: null,  // 在下面的牌組點牌是要做什麼：'fuse' 融合台 | 'remove' 商店刪牌 | 'rest' 休息刪牌
  sel: [],         // 選了哪幾張（融合：第一張是主牌）
  confirm: null,   // 刪牌：點第一次標起來，再點一次才刪（不小心點到不會直接刪掉）

  open(obj) {
    this.on = true; this.obj = obj || null; this.sel = []; this.confirm = null;
    this.pickMode = obj === 'fusion' && objLeft(myRoom(), Net.mySlot) > 0 ? 'fuse' : null;
    $('panel').style.display = 'flex'; R.cv.style.cursor = 'default';
    Input.lmb = false;
    if (obj === 'map') Hint.finish('map');
    if (obj === 'chest' || obj === 'relic') { const r = myRoom(); if (r && !r.used[Net.mySlot]) runDo({ k: 'open' }); }
    this.refresh();
  },
  close() {
    if (!this.on) return;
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
    if (esc && this.on) this.close();
    else if (map) { if (this.on && this.obj === 'map') this.close(); else this.open('map'); }
    else if (tab) { if (this.on) this.close(); else this.open(nearObj(me)); }
    else if (use) { const o = nearObj(me); if (this.on && (!o || o === this.obj)) this.close(); else this.open(o); }
    else if (this.auto && (this.on || Fx.settled())) { this.auto = false; if (!this.on) this.open(null); }
  },

  // ---------- 畫面 ----------
  refresh() {
    if (!this.on || (this.drag && this.drag.on)) return;   // 拖到一半不重畫（會把拿著的牌換掉）
    const me = Net.mySlot, room = myRoom(), gold = Run.gold[me] || 0;
    const offers = Run.offers[me] || [], used = room && room.used[me];
    // 舞台：先選獎勵；再來是房間中間的東西；都沒有就是牌組總覽
    // 地圖也排在獎勵後面：有獎勵沒選不能傳送（owesPick）
    let v;
    const map = this.obj === 'map' && !offers.length;
    if (offers.length) v = this.rewardStage(offers);
    else if (map) v = this.mapStage();
    else if (this.pickMode === 'fuse') v = this.fuseStage(me);
    else if (this.obj === 'rest') v = this.restStage(me, used);
    else if (this.obj === 'shop') v = this.shopStage(me, room, gold);
    else if (this.obj === 'fusion') v = ['融合台', '這個融合台你用過了', '#d090ff', ''];
    else v = this.deckStage(me);
    const [title, sub, col, stage] = v;
    const hint = { fuse: '點牌放上融合台：第一張是主牌，之後是副牌', remove: '點要刪的牌，再點一次確定', rest: '點要刪的牌，再點一次確定' }[this.pickMode];
    $('panel').innerHTML = `
      <div class="ov-top" style="--oc:${col}"><div class="ov-title">${title}</div><div class="ov-sub">${sub}</div>
        <div class="ov-info"><span class="gold">◆ ${gold}</span><span>第 ${Run.floor + 1}／${CFG.FLOORS.length} 層</span><span><span class="key">Esc</span> 關閉</span></div></div>
      ${map ? `<div class="ov-stage">${stage}</div>` : `<div class="ov-body"><div class="ov-stage">${stage}</div>
        <div class="ov-bag"><div class="hand-title">我的牌組 <b>${deckOf(me).length}</b> 張${hint ? `<span class="hint">${hint}</span>` : `<span class="dim">${this.rulesText()}</span>`}</div>
        <div class="hand-row">${this.handHTML(me)}</div></div></div>`}`;
    const fa = document.querySelector('#panel .fuse-anim');
    if (fa) fusePreview(fa, me, this.fusePrev);
    const mc = document.querySelector('#panel .map-cv');
    if (mc) {   // 點房間的形狀就過去（指到的那間發亮）
      drawBigMap(mc, this.mapView);
      mc.onmousemove = e => { const id = this.mapRoomAt(e, mc); if (id !== this.mapView.hover) { this.mapView.hover = id; mc.style.cursor = id == null ? '' : 'pointer'; drawBigMap(mc, this.mapView); } };
      mc.onclick = e => { const id = this.mapRoomAt(e, mc); if (id != null && this.click({ dataset: { warp: String(id) } }) === false) Sfx.play('ui'); };
    }
    for (const j of document.querySelectorAll('#panel .cj')) { const a = j.parentElement, b = a.nextElementSibling; j.classList.toggle('wrap', !b || b.offsetTop !== a.offsetTop); }
  },
  rulesText() {   // 接法的說明只在牌組裡有帶顏色的牌時才寫（起始的基本牌兩端空白，寫了看不懂）
    const ends = deckOf(Net.mySlot).some(c => cardEnds(c).some(k => k !== '-'));
    return `拖曳換順序・${ends ? `兩側顏色一樣就接成一招（最多 ${CFG.DECK.chainMax} 張；${Object.values(LINKS).map(l => `<b style="color:${l.fx}">${l.name}</b>`).join('、')}，滑鼠移到色邊看說明）・⇄ 翻面・` : ''}翻完一輪等 ${CFG.DECK.wrap} 秒・停手 ${CFG.DECK.reset} 秒回到第一張`; 
  },

  // 地圖：整層知道的地形（render.js drawBigMap 畫）；走過的房間點了就過去（全隊倒數），還沒進去過的不能點
  mapStage() {
    const rooms = Run.rooms.filter(r => r.seen), cur = (myRoom() || {}).id, box = rooms.map(roomTiles);
    const i0 = Math.min(...box.map(b => b[0])), j0 = Math.min(...box.map(b => b[1])), wT = Math.max(...box.map(b => b[2])) - i0, hT = Math.max(...box.map(b => b[3])) - j0;
    const k = Math.min(16, (innerWidth - 60) / wT, (innerHeight - 150) / hT), W0 = Math.round(wT * k), H0 = Math.round(hT * k);   // 整個畫面放得下多大就多大
    this.mapView = { i0, j0, k, go: rooms.filter(r => r.seen && r.id !== cur && canEnter(r)).map(r => r.id), hover: null };
    const sub = W.room != null ? '點走過的房間直接過去（有人在打架：還沒打完的房間進不去，可以去幫忙）' : '點走過的房間直接過去（只有你自己過去）';
    return ['地圖', sub, '#e6b450', `<div class="map" style="width:${W0}px;height:${H0}px"><canvas class="map-cv" width="${W0 * 2}" height="${H0 * 2}" style="width:${W0}px;height:${H0}px"></canvas></div>`];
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
      const tag = cf ? '<div class="c-tag warn">再點一次<br>刪掉</div>' : k >= 0 ? `<div class="c-tag">${this.pickMode === 'fuse' ? (k ? '副' : '主') : '✓'}</div>` : '';
      const e = cardEnds(c), flip = !this.pickMode && e[0] !== e[1] ? `<button class="flip" data-flip="${c.u}" title="左右翻面（兩端的顏色對調，招式不變）">⇄</button>` : '';
      const join = lk[i] && !this.pickMode ? `<i class="cj" style="--st:${bandBg(lk[i])}" title="接上了：${linkName(lk[i])}・${[...lk[i]].map(k => LINKS[k].text).join('；')}"></i>` : '';
      return `<div class="slotw${this.pickMode ? '' : ' drag'}" data-slot="${c.u}"><span class="ord${c.u === nu ? ' nx' : ''}">${c.u === nu ? '下一招' : i + 1}</span>${flip}${cardHTML(c, 'h', `data-card="${c.u}"`, tag, `${this.pickMode ? 'pickable' : ''}${k >= 0 || cf ? ' on' : ''}`, { last: i === L.length - 1, p, next: c.u === nu, lk: this.pickMode ? null : [!!lk[i - 1], !!lk[i]] })}${join}</div>`;
    }).join('');
  },

  // 獎勵：三張大卡（按 1～3 也能選）；遺物是三個圓牌
  rewardStage(offers) {
    const o = offers[0], more = offers.length > 1 ? `（還有 ${offers.length - 1} 個）` : '', me = playerBySlot(Net.mySlot), hasUp = o.list.some(c => c.up);
    const items = o.list.map((c, i) => c.up
      ? `<div class="pick">${upHTML(c.up, me, `data-pick="0,${i}"`)}<span class="key">${i + 1}</span></div>`
      : o.k === 'card'
      ? `<div class="pick">${cardHTML(c, 'l', `data-pick="0,${i}"`)}<span class="key">${i + 1}</span></div>`
      : `<div class="pick"><div class="relic big" style="--rc:${RELICS[c].col}" data-pick="0,${i}"><img class="r-art" src="${relicArtURL(c)}" alt=""><b>${RELICS[c].name}</b><span>${esc(RELICS[c].text())}</span></div><span class="key">${i + 1}</span></div>`).join('');
    return [o.k !== 'card' ? '選一個遺物' : hasUp ? '選一個' : '選一張牌', (o.k !== 'card' ? '遺物改變牌組的規則，整局都有效' : hasUp ? '牌放到牌組最後面；右鍵升級整局都有效，會跟之前拿的疊在一起' : '放到牌組最後面，可以拖曳換順序') + more,'#ffd84d',
      `<div class="picks">${items}</div><button class="ghost" data-pick="0,-1">都不要</button>`];
  },

  // 融合台：主牌 ＋ 副牌 ＝ 結果；下面寫清楚融完這一刀怎麼打
  fuseStage(me) {
    const n = fuseN(me), cap = fuseCapOf(me), sel = this.sel.map(u => findCard(me, u)).filter(Boolean);
    const slot = (i, label, note) => `<div class="slot${sel[i] ? ' full' : ''}"><div class="s-label">${label}<small>${note}</small></div>${sel[i] ? cardHTML(sel[i], 'm', `data-card="${sel[i].u}"`) : '<div class="s-empty">從下面的牌組<br>點一張牌</div>'}</div>`;
    let h = '<div class="altar">' + slot(0, '主牌', '先打，留下左端的顏色');
    for (let i = 1; i < n; i++) h += '<div class="op">＋</div>' + slot(i, '副牌', '右端碰左端的顏色決定怎麼接');
    let res = '<div class="s-empty">？</div>', ok = false, h2 = '';
    const lines = [];
    if (sel.length >= 2) {
      const main = sel[0], subs = sel.slice(1), r = Object.assign({ u: 0 }, fuseResult(main, subs, cap));
      ok = canFuse(main, subs, cap);
      res = ok ? cardHTML(r, 'm', '', '', 'result') : '<div class="s-empty bad">融不了</div>';
      if (r.rc) lines.push(`<b class="good">特別配方！融出「${RECIPES[r.rc].name}」</b>`);
      else if (ok) { this.fusePrev = r; h2 = `<div class="fuse-how"><canvas class="fuse-anim" width="1240" height="400"></canvas><ol>${[r, ...r.fu].map((x, i) => `<li>${i ? `<b style="color:${LINKS[x.col[0]].fx}">${linkName(x.col)}</b>：同一下${[...x.col].map(k => LINKS[k].fuse).join('、')}出` : '先出'}<b>${CARDS[x.id].name}</b>（${SHAPES[cardDef(x).shape].name}，傷害 ${cardDef(x).dmg}）</li>`).join('')}</ol><small>主牌右端碰副牌左端的顏色決定怎麼接：${Object.values(LINKS).map(l => `<b style="color:${l.fx}">${l.name}</b>＝${l.fuse}`).join('、')}。打在同一隻身上的幾段加起來跳一個大數字。</small></div>`; }
      const lost = subs.flatMap(s => [s, ...(s.fu || [])]).length - (r.fu.length - (main.fu || []).length);
      if (!r.rc && lost > 0 && ok) lines.push(`<span class="bad">一張牌最多 ${cap} 段：後面 ${lost} 段接不上</span>`);
      lines.push('<span class="dim">副牌會消失；融好的牌左端是主牌的、右端是最後一段的</span>');
      if (!ok) lines.push(`<span class="bad">${r.bad >= 0 ? `顏色對不上：${r.bad ? '前一張副牌' : '主牌'}的右端（${endName(r.bad ? cardEnds(subs[r.bad - 1])[1] : cardEnds(main)[1])}）碰「${esc(cardName(subs[r.bad]))}」的左端（${endName(cardEnds(subs[r.bad])[0])}）。翻面試試` : subs.some(s => s && !canTrail(s)) ? '有出招方式（蓄力、突進、架勢、三段）、搭箭、追身的牌不能當副牌' : CARDS[main.id].copy || subs.some(s => CARDS[s.id].copy) ? '照抄的牌不能融' : hasFx(cardDef(main), 'nock') ? '搭箭不出手，不能當主牌' : `主牌已經 ${cap} 段了：只能當副牌`}</span>`);
    }
    h += `<div class="op">＝</div><div class="slot res"><div class="s-label">結果<small>${n} 張變 1 張</small></div>${res}</div></div>`;
    h += h2 + `<div class="diff">${lines.join('<br>') || `主牌右端碰副牌左端的顏色決定副牌怎麼接，同一下一起打出來：${Object.values(LINKS).map(l => `<b style="color:${l.fx}">${l.name}</b>＝${l.fuse}`).join('、')}（例：突刺右紅＋迴旋左紅＝刺到底的地方炸開一圈）。顏色對不上不能融，可以先翻面。一張牌最多 ${cap} 段。<br>特別的兩張會融出有名字的招。`}</div>`;
    if (ok) h += '<button class="big-btn" data-fuse="1">融合</button>';
    return ['融合台', `還可以用 ${objLeft(myRoom(), me)} 次：兩張牌融成一張`, '#d090ff', h];
  },

  restStage(me, used) {
    if (used) return ['休息', '你休息過了', '#6bff8f', ''];
    const p = playerBySlot(me), heal = p ? Math.round(Math.min(p.maxhp - p.hp, p.maxhp * CFG.RUN.restHeal)) : 0, small = deckOf(me).length <= CFG.DECK.min;
    return ['休息', '選一個', '#6bff8f', `<div class="choices">
      <div class="choice" data-rest="heal" style="--cc:#6bff8f"><div class="ch-big">${heal ? `＋${heal}` : '滿血'}</div><b>回血</b><span>回最多 ${Math.round(CFG.RUN.restHeal * 100)}% 血（現在 ${p ? Math.ceil(p.hp) : 0}／${p ? p.maxhp : 0}）</span></div>
      <div class="choice${this.pickMode === 'rest' ? ' on' : ''}${small ? ' dis' : ''}" data-mode="rest" style="--cc:#ff8a8a"><div class="ch-big">－1</div><b>刪一張牌</b><span>${small ? `牌組最少 ${CFG.DECK.min} 張` : '牌越少，越常翻到想要的。點這裡，再點下面的牌'}</span></div></div>`];
  },

  shopStage(me, room, gold) {
    const P = CFG.RUN.price, S = Run.shops[room.id] || { cards: {}, wares: [] }, L = S.cards[me] || [], small = deckOf(me).length <= CFG.DECK.min;
    const shelf = L.map((it, n) => !it ? '<div class="ware"><div class="sold">賣掉了</div></div>' : `<div class="ware">${cardHTML(it.c, 'm', `data-buy="${n}"`, '', gold < it.cost ? 'dis' : '')}<div class="price${gold < it.cost ? ' no' : ''}">◆ ${it.cost}</div></div>`).join('');
    // 共用貨架：紅水瓶、遺物（被隊友買走就變「賣掉了」）；買不了的寫原因
    const ware = (it, w) => {
      if (!it) return '<div class="ware"><div class="sold sm">賣掉了</div></div>';
      const pot = it.k === 'potion', col = pot ? POTION_COL : RELICS[it.id].col, no = !canBuy(me, it);
      const why = gold < it.cost ? `還差 ◆ ${it.cost - gold}` : pot && no ? `最多帶 ${CFG.RUN.potion.max} 瓶` : no ? '已經有了' : '';
      const name = pot ? '紅水瓶' : RELICS[it.id].name, text = pot ? `按 Q 喝，回 ${Math.round(CFG.RUN.potion.heal * 100)}% 血（現在 ${Run.potions[me] || 0} 瓶）` : RELICS[it.id].text();
      return `<div class="ware"><div class="relic chip${no ? ' dis' : ''}" style="--rc:${col}" data-ware="${w}"><img class="r-art" src="${relicArtURL(pot ? '_potion' : it.id)}" alt=""><div><b>${name}</b><span>${esc(text)}</span></div></div><div class="price${no ? ' no' : ''}">◆ ${it.cost}${why ? `<small class="why"> ${why}</small>` : ''}</div></div>`;
    };
    const shared = `<div class="sec">紅水瓶、遺物（全隊一起搶，被買走就沒了）</div><div class="shelf wares">${S.wares.map(ware).join('')}</div>`;
    // 按不了的寫原因（錢不夠只變灰的話看不出為什麼）
    const why = (cost, extra) => (extra || (gold < cost ? `還差 ◆ ${cost - gold}` : ''));
    const opt = (mode, name, cost, col, extra) => { const w = why(cost, extra); return `<div class="choice${this.pickMode === mode ? ' on' : ''}${w ? ' dis' : ''}" data-mode="${mode}" style="--cc:${col}"><b>${name}</b><span class="price">◆ ${cost}</span>${w ? `<small class="why">${w}</small>` : ''}</div>`; };
    return ['商店', '用自己的金幣買；牌是自己的，紅水瓶和遺物全隊搶', '#4fd1ff', `<div class="shelf">${shelf}</div>${shared}<div class="choices sm">
      ${opt('remove', '刪一張牌', P.remove, '#ff8a8a', small ? `牌組最少 ${CFG.DECK.min} 張` : '')}</div>`];
  },

  // 牌組總覽（Tab）：遺物、隊友（看得到幾張、幾個遺物；不能送牌）
  deckStage(me) {
    const rel = relicsOf(me), chip = (col, art, name, text) => `<div class="relic chip" style="--rc:${col}"><img class="r-art" src="${art}" alt=""><div><b>${name}</b><span>${esc(text)}</span></div></div>`;
    let side = `<div class="sec">遺物 ${rel.length}</div><div class="relics">${rel.length ? rel.map(id => chip(RELICS[id].col, relicArtURL(id), RELICS[id].name, RELICS[id].text())).join('') : '<span class="dim">還沒有遺物：密室、精英房、王會給</span>'}</div>`;
    const ups = upsOf(me), p0 = playerBySlot(me);
    if (ups.length) side += `<div class="sec">右鍵升級</div><div class="relics">${ups.map(id => { const U = RMB_UPS[id]; return chip(UP_COL, relicArtURL('_up'), U.name, U.text(p0 && p0.char === U.ch ? rmbDef(p0) : CHARS[U.ch].rmb)); }).join('')}</div>`;
    const mates = W.players.filter(p => p.slot !== me && !p.gone);
    if (mates.length) {
      side += `<div class="sec">隊友</div><div class="mates">`;
      for (const p of mates) side += `<div class="mate-card" style="--mc:${p.color}"><b>${esc(p.name)}</b><span>${CHARS[p.char].name}・${deckOf(p.slot).length} 張・遺物 ${relicsOf(p.slot).length}</span></div>`;
      side += '</div>';
    }
    // 牌組在右邊（每個面板都一樣）；左邊放牌以外的東西
    return ['牌組', '牌組照順序出招；遺物、右鍵升級、隊友在左邊', '#9fb4ff', `<div class="bag">${side}</div>`];
  },

  // 點了什麼：回傳有沒有做事
  click(b) {
    const d = b.dataset, me = Net.mySlot;
    if (d.mode) { this.pickMode = this.pickMode === d.mode ? null : d.mode; this.sel = []; this.confirm = null; }
    else if (d.card) {
      const u = +d.card, i = this.sel.indexOf(u);
      if (this.pickMode === 'fuse') { if (i >= 0) this.sel.splice(i, 1); else if (this.sel.length < fuseN(me)) this.sel.push(u); }
      else if (this.pickMode === 'remove' || this.pickMode === 'rest') {
        if (this.confirm !== u) this.confirm = u;
        else { runDo(this.pickMode === 'rest' ? { k: 'rest', v: 'remove', u } : { k: 'remove', u }); this.pickMode = null; this.confirm = null; }
      }
      else return false;
    }
    else if (d.flip) runDo({ k: 'flip', u: +d.flip });
    else if (d.fuse) { const more = objLeft(myRoom(), me) > 1; runDo({ k: 'fuse', u: this.sel.slice() }); this.sel = []; this.pickMode = more ? 'fuse' : null; }
    else if (d.pick) { const [n, c] = d.pick.split(',').map(Number); runDo({ k: 'pick', n, c }); }
    else if (d.buy) runDo({ k: 'buy', n: +d.buy });
    else if (d.ware) runDo({ k: 'buy', w: +d.ware });
    else if (d.warp) { runDo({ k: 'warp', to: +d.warp }); this.warp = { to: +d.warp, t: performance.now() }; return false; }   // 地圖等人到了新房間才關（隊友要等房主回覆）
    else if (d.rest) runDo({ k: 'rest', v: d.rest });
    return true;
  },

  // 拖曳換順序：不用瀏覽器內建的拖曳（只會拖一張半透明的圖）。
  //   按住移動超過 6 點才算拖（只是點一下照樣是點）；整張牌浮起來跟著滑鼠，經過的位置即時讓開；放開才送出新順序
  initDrag() {
    $('panel').addEventListener('pointerdown', e => {
      const s = e.button === 0 && !e.target.closest('[data-flip]') && e.target.closest('.slotw.drag');
      if (!s) return;
      e.preventDefault();
      this.drag = { s, x0: e.clientX, y0: e.clientY, on: false };
    });
    addEventListener('pointermove', e => {
      const d = this.drag;
      if (!d) return;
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
    for (const x of d.row.children) {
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
    [...d.row.children].forEach((x, i) => { const o = x.querySelector('.ord'); if (o && !o.classList.contains('nx')) o.textContent = i + 1; });
    this.dragLinks(d);
  },
  // 拖曳中：照現在的位置重算接縫，放下去會接上的先亮起來（兩端的色條也跟著變）
  dragLinks(d) {
    const S = [...d.row.children], lk = deckLinks(Net.mySlot, S.map(x => +x.dataset.slot));
    S.forEach((x, i) => {
      const j = x.querySelector('.cj');
      if (j) j.remove();
      if (lk[i]) x.insertAdjacentHTML('beforeend', `<i class="cj pre" style="--st:${bandBg(lk[i])}"></i>`);
      for (const [side, on] of [['l', !!lk[i - 1]], ['r', !!lk[i]]]) { const e = x.querySelector('.card .ce.' + side); if (e && (e.classList.contains('on') || e.classList.contains('off'))) { e.classList.toggle('on', on); e.classList.toggle('off', !on); } }
    });
    for (const j of d.row.querySelectorAll('.cj')) { const a = j.parentElement, b = a.nextElementSibling; j.classList.toggle('wrap', !b || b.offsetTop !== a.offsetTop); }
  },
  dragEnd(cancel) {
    const d = this.drag;
    this.drag = null;
    if (!d || !d.on) return;
    d.ghost.remove(); d.s.classList.remove('lift'); document.body.classList.remove('dragging');
    // 放開時滑鼠底下的牌也會收到 click：這一下不算點
    this.dragged = true; setTimeout(() => { this.dragged = false; }, 0);
    const L = [...d.row.children].map(x => +x.dataset.slot);
    if (!cancel && L.join() !== deckOf(Net.mySlot).map(c => c.u).join()) runDo({ k: 'order', u: L });
    this.refresh();
  },

  init() {
    const SEL = '[data-mode],[data-flip],[data-card],[data-fuse],[data-pick],[data-buy],[data-ware],[data-rest],[data-warp]';
    $('panel').addEventListener('click', e => {
      const b = e.target.closest(SEL);
      if (!b || b.disabled || b.classList.contains('dis') || this.dragged) return;
      if (this.click(b)) { Sfx.play('ui'); this.refresh(); }
    });
    this.initDrag();
    // 選獎勵：1～3
    addEventListener('keydown', e => {
      if (!this.on || !/^[1-3]$/.test(e.key) || !(Run.offers[Net.mySlot] || []).length) return;
      const b = document.querySelector(`#panel [data-pick="0,${+e.key - 1}"]`);
      if (b && this.click(b)) { Sfx.play('ui'); this.refresh(); }
    });
  },
};
