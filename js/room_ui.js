// DECKSTRIKE · room_ui.js：整理牌組的畫面（疊在遊戲上的 HTML，遊戲畫面調暗墊在後面）
//   畫面正中間是「舞台」：還沒選的獎勵（大卡三選一）、房間中間的東西（融合台＝主牌＋副牌＝結果、休息、商店的貨架）、
//   或 Tab 打開的牌組（遺物、隊友）；下方一排是自己的牌組（融合、刪牌時從這裡點）。
//   只在平靜的房間開（戰鬥中不讀牌）：Tab 開關；站在房間中間的東西旁邊按 E 開（寶箱、遺物台順便打開）；開著的時候角色不動。
//   操作送 runDo：單人／房主直接改，隊友送給房主（docs/開發規定.md）
'use strict';

const runDo = op => (Net.isClient() ? Net.send({ t: 'rop', op }) : runOp(Net.mySlot, op));

// 一張牌的卡片（size：l 獎勵的大卡、m 一般、s 牌組那排）；attr 點擊用的 data-*；extra 疊在卡上的東西（主／副、確認刪除）
// at { last, p, next }：左上數字用 realDmg 算
function cardHTML(c, size = 'm', attr = '', extra = '', cls = '', at = {}) {
  const d = cardDef(c), S = SHAPES[d.shape], dmg = realDmg(c, at.last, at.p, at.next);
  const tr = c.tr.map(t => `<span class="tr" style="--tc:${TRAITS[t].col}"><img src="${traitIconURL(t)}" alt="">${TRAITS[t].name}</span>`).join('');
  return `<div class="card ${size}${c.rc ? ' rc' : ''} ${cls}" style="--sc:${S.col}" ${attr}>
    <div class="c-top"><b class="c-dmg${dmg !== d.dmg ? ' up' : ''}">${dmg}</b><span class="c-shape">${S.name}${d.mode ? '・' + MODES[d.mode].name : ''}</span></div>
    <img class="c-art" src="${cardArtURL(c)}" alt="">
    <div class="c-name">${esc(cardName(c))}</div>
    <div class="c-tr">${tr}</div>
    <div class="c-desc">${esc(cardText(c))}</div>${extra}</div>`;
}

// 右鍵升級的牌（選獎勵、牌組總覽）：說明照這個人現在的右鍵數字寫
function upHTML(id, p, attr, small) {
  const U = RMB_UPS[id], C = CHARS[U.ch];
  return `<div class="relic up${small ? '' : ' big'}" style="--rc:${UP_COL}" ${attr}><div class="r-orb">右</div><b>${U.name}</b><small>右鍵${C.rmb.name}升級</small><span>${esc(U.text(p && p.char === U.ch ? rmbDef(p) : C.rmb))}</span></div>`;
}
const UP_COL = '#ffb14a';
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
    this.pickMode = obj === 'fusion' && !myRoom().used[Net.mySlot] ? 'fuse' : null;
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
    if (this.want) { this.want = false; if (n) { this.auto = false; if (!this.on || this.obj === 'map') this.open(null); return; } }
    if (esc && this.on) this.close();
    else if (map) { if (this.on && this.obj === 'map') this.close(); else this.open('map'); }
    else if (tab) { if (this.on) this.close(); else this.open(nearObj(me)); }
    else if (use) { const o = nearObj(me); if (this.on && (!o || o === this.obj)) this.close(); else this.open(o); }
    else if (this.auto && (this.on || Fx.settled())) { this.auto = false; if (!this.on) this.open(null); }
  },

  // ---------- 畫面 ----------
  refresh() {
    if (!this.on) return;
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
      <div class="ov-stage">${stage}</div>
      <div class="ov-hand"${map ?' style="display:none"' : ''}><div class="hand-title">我的牌組 <b>${deckOf(me).length}</b> 張${hint ? `<span class="hint">${hint}</span>` : '<span class="dim">照這個順序出招，翻完接回第一張；拖曳換順序（改了就從第一張重新開始）</span>'}</div>
        <div class="hand-row">${this.handHTML(me)}</div></div>`;
  },

  // 把 u 那張牌移到 to 那張的前面（after：後面）
  moveCard(u, to, after) {
    if (u === to) return;
    const L = deckOf(Net.mySlot).map(c => c.u).filter(x => x !== u);
    L.splice(L.indexOf(to) + (after ? 1 : 0), 0, u);
    runDo({ k: 'order', u: L });
  },

  // 地圖：走過的房間點了就過去（全隊倒數）；只知道在哪、還沒進去過的不能點
  mapStage() {
    const rooms = Run.rooms.filter(r => r.known || r.kind === 'boss'), C = 74, G = 26, cur = (myRoom() || {}).id;
    const minX = Math.min(...rooms.map(r => r.gx)), minY = Math.min(...rooms.map(r => r.gy));
    const W0 = (Math.max(...rooms.map(r => r.gx)) - minX + 1) * (C + G) - G, H0 = (Math.max(...rooms.map(r => r.gy)) - minY + 1) * (C + G) - G;
    const at = r => [(r.gx - minX) * (C + G), (r.gy - minY) * (C + G)];
    let lines = '', cells = '';
    for (const r of rooms) for (const d of ['e', 's']) {
      const o = r.doors[d] != null && Run.rooms[r.doors[d]];
      if (!o || !rooms.includes(o) || (r.hidden === d && !r.revealed)) continue;
      const [x, y] = at(r);
      lines += d === 'e' ? `<i class="ml" style="left:${x + C}px;top:${y + C / 2 - 2}px;width:${G}px;height:4px"></i>` : `<i class="ml" style="left:${x + C / 2 - 2}px;top:${y + C}px;width:4px;height:${G}px"></i>`;
    }
    for (const r of rooms) {
      const T = ROOM_KINDS[r.kind], [x, y] = at(r), here = r.id === cur, show = r.seen || r.kind === 'boss', go = r.seen && !here && canEnter(r);
      const mates = W.players.filter(q => q.slot !== Net.mySlot && !q.gone && q.room === r.id).map(q => `<i class="mdot" style="--pc:${q.color}" title="${esc(q.name)}"></i>`).join('');
      const label = here ? '你在這' : r.id === W.room ? '隊友在打' : r.seen ? T.name : '沒去過';
      cells += `<${go ? 'button' : 'div'} class="mr${here ? ' here' : ''}${go ? ' go' : ''}${show ? '' : ' unk'}${show && !go && !here ? ' far' : ''}${r.id === W.room && !here ? ' fight' : ''}" ${go ? `data-warp="${r.id}"` : ''} style="left:${x}px;top:${y}px;--rc:${show ? T.col : '#706256'}">
        <b>${show ? T.mark : '？'}</b><span>${label}</span>${mates ? `<em>${mates}</em>` : ''}</${go ? 'button' : 'div'}>`;
    }
    const sub = W.room != null ? '點走過的房間直接過去（有人在打架：還沒打完的房間進不去，可以去幫忙）' : '點走過的房間直接過去（只有你自己過去）';
    return ['地圖', sub, '#e6b450', `<div class="map" style="width:${W0}px;height:${H0}px">${lines}${cells}</div>`];
  },

  // 下方的牌組：依模式可以點（選中的標主／副／✓；刪牌第一次點會出現「再點一次」）
  // 下方的牌組照出招順序排；沒在選牌時可以拖曳換位置；下一招標起來
  handHTML(me) {
    const p = playerBySlot(me), nx = p && !p.force && peekCards(p, 1)[0], nu = nx && nx.card && nx.card.u;
    const L = deckOf(me);
    return L.map((c, i) => {
      const k = this.sel.indexOf(c.u), cf = this.confirm === c.u;
      const tag = cf ? '<div class="c-tag warn">再點一次<br>刪掉</div>' : k >= 0 ? `<div class="c-tag">${this.pickMode === 'fuse' ? (k ? '副' : '主') : '✓'}</div>` : '';
      return `<div class="slotw${this.pickMode ? '' : ' drag'}" ${this.pickMode ? '' : 'draggable="true"'} data-slot="${c.u}"><span class="ord${c.u === nu ? ' nx' : ''}">${c.u === nu ? '下一招' : i + 1}</span>${cardHTML(c, 's', `data-card="${c.u}"`, tag, `${this.pickMode ? 'pickable' : ''}${k >= 0 || cf ? ' on' : ''}`, { last: i === L.length - 1, p, next: c.u === nu })}</div>`;
    }).join('');
  },

  // 獎勵：三張大卡（按 1～3 也能選）；遺物是三個圓牌
  rewardStage(offers) {
    const o = offers[0], more = offers.length > 1 ? `（還有 ${offers.length - 1} 個）` : '', me = playerBySlot(Net.mySlot), hasUp = o.list.some(c => c.up);
    const items = o.list.map((c, i) => c.up
      ? `<div class="pick">${upHTML(c.up, me, `data-pick="0,${i}"`)}<span class="key">${i + 1}</span></div>`
      : o.k === 'card'
      ? `<div class="pick">${cardHTML(c, 'l', `data-pick="0,${i}"`)}<span class="key">${i + 1}</span></div>`
      : `<div class="pick"><div class="relic big" style="--rc:${RELICS[c].col}" data-pick="0,${i}"><div class="r-orb">${RELICS[c].name[0]}</div><b>${RELICS[c].name}</b><span>${esc(RELICS[c].text())}</span></div><span class="key">${i + 1}</span></div>`).join('');
    return [o.k !== 'card' ? '選一個遺物' : hasUp ? '選一個' : '選一張牌', (o.k !== 'card' ? '遺物改變牌組的規則，整局都有效' : hasUp ? '牌放到牌組最後面；右鍵升級整局都有效，會跟之前拿的疊在一起' : '放到牌組最後面，可以拖曳換順序') + more,'#ffd84d',
      `<div class="picks">${items}</div><button class="ghost" data-pick="0,-1">都不要</button>`];
  },

  // 融合台：主牌 ＋ 副牌 ＝ 結果；下面寫清楚留下什麼、什麼不會留下
  fuseStage(me) {
    const n = fuseN(me), mx = maxTrOf(me), sel = this.sel.map(u => findCard(me, u)).filter(Boolean);
    const slot = (i, label, note) => `<div class="slot${sel[i] ? ' full' : ''}"><div class="s-label">${label}<small>${note}</small></div>${sel[i] ? cardHTML(sel[i], 'm', `data-card="${sel[i].u}"`) : '<div class="s-empty">從下面的牌組<br>點一張牌</div>'}</div>`;
    let h = '<div class="altar">' + slot(0, '主牌', '留下形狀和傷害');
    for (let i = 1; i < n; i++) h += '<div class="op">＋</div>' + slot(i, '副牌', '只把特性給主牌');
    let res = '<div class="s-empty">？</div>', ok = false;
    const lines = [];
    if (sel.length >= 2) {
      const main = sel[0], subs = sel.slice(1), r = Object.assign({ u: 0 }, fuseResult(main, subs, mx)), dm = cardDef(main), dr = cardDef(r);
      ok = canFuse(main, subs, mx);
      res = ok ? cardHTML(r, 'm', '', '', 'result') : '<div class="s-empty bad">融不了</div>';
      if (r.rc) lines.push(`<b class="good">特別配方！融出「${RECIPES[r.rc].name}」</b>`);
      const added = r.tr.filter(t => !main.tr.includes(t)), lost = [].concat(...subs.map(s => s.tr)).filter(t => !r.tr.includes(t));
      if (added.length) lines.push(`<span class="good">多了：${added.map(t => TRAITS[t].name).join('、')}</span>`);
      lines.push(`留下「${esc(cardName(main))}」的形狀（${SHAPES[dm.shape].name}）和傷害 ${dm.dmg}${dr.dmg !== dm.dmg ? ` → ${dr.dmg}` : ''}`);
      for (const s of subs) lines.push(`<span class="dim">「${esc(cardName(s))}」的傷害 ${cardDef(s).dmg} 不會留下，這張牌會消失</span>`);
      for (const t of lost) if (!(r.rc && RECIPES[r.rc].drop === t)) lines.push(`<span class="bad">${TRAITS[t].name}放不上去：${TRAITS[t].on.includes(dm.shape) ? `特性最多 ${mx} 個` : `${SHAPES[dm.shape].name}不能有這個特性`}</span>`);
      if (!ok) lines.push(`<span class="bad">${main.tr.length >= mx ? `主牌的特性滿了（${mx} 個）：只能當副牌` : '融了不會多出東西（特性重複、或形狀用不了）'}</span>`);
    }
    h += `<div class="op">＝</div><div class="slot res"><div class="s-label">結果<small>${n} 張變 1 張</small></div>${res}</div></div>`;
    h += `<div class="diff">${lines.join('<br>') || '主牌留下形狀和傷害，副牌只把特性加到主牌上（副牌的傷害不會留下）。<br>特別的兩張會融出有名字的招。'}</div>`;
    if (ok) h += '<button class="big-btn" data-fuse="1">融合</button>';
    return ['融合台', '每人可以用一次：兩張牌融成一張', '#d090ff', h];
  },

  restStage(me, used) {
    if (used) return ['休息', '你休息過了', '#6bff8f', ''];
    const p = playerBySlot(me), heal = p ? Math.round(Math.min(p.maxhp - p.hp, p.maxhp * CFG.RUN.restHeal)) : 0, small = deckOf(me).length <= CFG.DECK.min;
    return ['休息', '選一個', '#6bff8f', `<div class="choices">
      <div class="choice" data-rest="heal" style="--cc:#6bff8f"><div class="ch-big">＋${heal}</div><b>回血</b><span>回最多 ${Math.round(CFG.RUN.restHeal * 100)}% 血（現在 ${p ? Math.ceil(p.hp) : 0}／${p ? p.maxhp : 0}）</span></div>
      <div class="choice${this.pickMode === 'rest' ? ' on' : ''}${small ? ' dis' : ''}" data-mode="rest" style="--cc:#ff8a8a"><div class="ch-big">－1</div><b>刪一張牌</b><span>${small ? `牌組最少 ${CFG.DECK.min} 張` : '牌越少，越常翻到想要的。點這裡，再點下面的牌'}</span></div></div>`];
  },

  shopStage(me, room, gold) {
    const P = CFG.RUN.price, L = (Run.shops[room.id] || {})[me] || [], small = deckOf(me).length <= CFG.DECK.min;
    const shelf = L.map((it, n) => !it ? '<div class="ware"><div class="sold">賣掉了</div></div>' : `<div class="ware">${cardHTML(it.c, 'm', `data-buy="${n}"`, '', gold < it.cost ? 'dis' : '')}<div class="price${gold < it.cost ? ' no' : ''}">◆ ${it.cost}</div></div>`).join('');
    // 按不了的寫原因（錢不夠只變灰的話看不出為什麼）
    const why = (cost, extra) => (extra || (gold < cost ? `還差 ◆ ${cost - gold}` : ''));
    const opt = (mode, name, cost, col, extra) => { const w = why(cost, extra); return `<div class="choice${this.pickMode === mode ? ' on' : ''}${w ? ' dis' : ''}" data-mode="${mode}" style="--cc:${col}"><b>${name}</b><span class="price">◆ ${cost}</span>${w ? `<small class="why">${w}</small>` : ''}</div>`; };
    return ['商店', '用自己的金幣買牌、刪牌', '#4fd1ff', `<div class="shelf">${shelf}</div><div class="choices sm">
      ${opt('remove', '刪一張牌', P.remove, '#ff8a8a', small ? `牌組最少 ${CFG.DECK.min} 張` : '')}</div>`];
  },

  // 牌組總覽（Tab）：遺物、隊友（看得到幾張、幾個遺物；不能送牌）
  deckStage(me) {
    const rel = relicsOf(me);
    let h = `<div class="sec">遺物</div><div class="relics">${rel.length ? rel.map(id => `<div class="relic" style="--rc:${RELICS[id].col}"><div class="r-orb">${RELICS[id].name[0]}</div><b>${RELICS[id].name}</b><span>${esc(RELICS[id].text())}</span></div>`).join('') : '<span class="dim">還沒有遺物：密室、精英房、王會給</span>'}</div>`;
    const ups = upsOf(me), p0 = playerBySlot(me);
    if (ups.length) h += `<div class="sec">右鍵升級</div><div class="relics">${ups.map(id => upHTML(id, p0, '', true)).join('')}</div>`;
    const mates = W.players.filter(p => p.slot !== me && !p.gone);
    if (mates.length) {
      h += `<div class="sec">隊友</div><div class="mates">`;
      for (const p of mates) h += `<div class="mate-card" style="--mc:${p.color}"><b>${esc(p.name)}</b><span>${CHARS[p.char].name}・${deckOf(p.slot).length} 張・遺物 ${relicsOf(p.slot).length}</span></div>`;
      h += '</div>';
    }
    return ['牌組', '', '#9fb4ff', h];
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
    else if (d.fuse) { runDo({ k: 'fuse', u: this.sel.slice() }); this.sel = []; this.pickMode = null; }
    else if (d.pick) { const [n, c] = d.pick.split(',').map(Number); runDo({ k: 'pick', n, c }); }
    else if (d.buy) runDo({ k: 'buy', n: +d.buy });
    else if (d.warp) { runDo({ k: 'warp', to: +d.warp }); this.close(); return false; }
    else if (d.rest) runDo({ k: 'rest', v: d.rest });
    return true;
  },

  init() {
    const SEL = '[data-mode],[data-card],[data-fuse],[data-pick],[data-buy],[data-rest],[data-warp]';
    $('panel').addEventListener('click', e => {
      const b = e.target.closest(SEL);
      if (!b || b.disabled || b.classList.contains('dis')) return;
      if (this.click(b)) { Sfx.play('ui'); this.refresh(); }
    });
    // 拖曳換順序：放在哪張牌的左半邊就插到它前面、右半邊插到後面
    const P = $('panel'), clear = () => { for (const x of P.querySelectorAll('.slotw.before,.slotw.after')) x.classList.remove('before', 'after'); };
    P.addEventListener('dragstart', e => { const s = e.target.closest && e.target.closest('.slotw.drag'); if (!s) return; this.drag = +s.dataset.slot; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', s.dataset.slot); s.classList.add('lift'); });
    P.addEventListener('dragover', e => {
      const s = this.drag != null && e.target.closest && e.target.closest('.slotw');
      if (!s) return; e.preventDefault(); clear();
      const r = s.getBoundingClientRect(); s.classList.add(e.clientX < r.left + r.width / 2 ? 'before' : 'after');
    });
    P.addEventListener('drop', e => {
      const s = this.drag != null && e.target.closest && e.target.closest('.slotw');
      if (!s) return; e.preventDefault();
      const r = s.getBoundingClientRect(), after = e.clientX >= r.left + r.width / 2, to = +s.dataset.slot;
      this.moveCard(this.drag, to, after); this.drag = null; clear();
    });
    P.addEventListener('dragend', () => { this.drag = null; clear(); for (const x of P.querySelectorAll('.lift')) x.classList.remove('lift'); });
    // 選獎勵：1～3
    addEventListener('keydown', e => {
      if (!this.on || !/^[1-3]$/.test(e.key) || !(Run.offers[Net.mySlot] || []).length) return;
      const b = document.querySelector(`#panel [data-pick="0,${+e.key - 1}"]`);
      if (b && this.click(b)) { Sfx.play('ui'); this.refresh(); }
    });
  },
};
