// DECKSTRIKE · boost_ui.js：房間面板右邊的牌組（左鍵排、右鍵排、備用區），商店、休息、加格台的那幾塊（畫面規範「招式牌＋強化牌的牌組」）
//   拖牌：照 cards.js 的 rowsAfter 先算放下去的樣子，吃到的變多火光框、變少灰框；放開才送 runDo（place／swap／merge）
//   點牌的模式（RoomUI.pickMode）：'sell' 賣強化（商店）、'up' 挑一張升級（加格台）
'use strict';

// 強化牌上一行數字（說明文字在 BOOSTS 的 l／r）
const BOOST_UI = {
  again: v => `多 ${v} 下`,
  big: v => `範圍 +${pctN(v)}`,
  quake: v => `再炸 ${pctN(v)}`,
  pull: v => `吸 ${v} 內`,
  fly: v => `撞到 ${pctN(v)}`,
  fast: (v, right) => (right ? `冷卻 −${pctN(v)}` : `時間 −${pctN(v)}`),
  vuln: v => `${VULN_SAY}・${v} 秒`,
  guard: v => `護甲 +${v}`,
  exec: v => `殘血 +${pctN(v)}`,
  drain: v => `打死回 ${v}`,
  trip: v => `慢 ${pctN(v)}`,
  flow: v => `接著快 ${pctN(v)}`,
};
// 右鍵卡右上的小字：怎麼打
const RMB_HOW = { dashslash: '突進', detonate: '範圍', ram: '突進', roll: '閃避', repair: '範圍', leap: '跳躍', scoop: '拋出' };
const bVal = (c, right) => (right ? boostRV(c.id, Run.chars[Net.mySlot]) : BOOSTS[c.id].v)[c.lv - 1];
const rmbCard = () => ({ u: 'rmb', k: 'r' });
const bName = c => (isBoost(c) ? BOOSTS[c.id].name : CARDS[c.id].name);
const weighB = L => (L || []).reduce((n, u) => n + 2 ** (((BoostUI.byU[u] || {}).lv || 1) - 1), 0);   // 比多少：2 級算兩張、3 級算四張（合成不會被當成變少）
const rmbMax = () => Math.min(CFG.BOOST.eatRmb, CFG.BOOST.eat + upsOf(Net.mySlot).length);
const pxImg = (rows, k) => `<img class="px" src="${pxURL(rows.join(), rows)}" style="width:${(rows[0].length + 2) * k}px;height:${(rows.length + 2) * k}px" alt="">`;
const lvDots = (lv, n = BOOST_LV) => Array.from({ length: n }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
const cellDots = (n, cap, extra = '') => `<span class="bcells">${Array.from({ length: Math.max(n, cap) }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}${extra}</span>`;
const chipHTML = x => {
  const c = x && BoostUI.byU[x.u];
  const own = c && x.st !== 'gone', sell = own && RoomUI.pickMode === 'sell' ? (BoostUI.sellU === c.u ? ' sel' : ' pickable') : own && RoomUI.pickMode === 'up' && c.lv < BOOST_LV ? ' pickable' : '';   // 插在招式上的強化：從那一格拖走、點它賣掉
  return c ? `<span class="bchip${x.st ? ' ' + x.st : ''}${sell}${own ? ' own' : ''}"${own ? ` data-bu="${c.u}" data-info="${esc(boostInfo(c))}"` : ''}><img class="px" src="${boostIconURL(c.id)}" alt=""><b>${c.lv}</b></span>` : '<span class="bchip"></span>';
};

// 一個強化的說明框
const boostInfo = (c, where) => infoHTML(`${BOOSTS[c.id].name} ${c.lv} 級`, where || '強化', `<li>左鍵：${esc(BOOSTS[c.id].l(bVal(c)))}</li><li>右鍵：${esc(boostRText(c.id, bVal(c, true), Run.chars[Net.mySlot]))}</li>`);
// 招式牌 104×128：o { attr, cls, foot 牌腳放吃到的強化（左鍵排）, p, ch }
function moveHTML(c, o = {}) {
  const ch = o.ch || Run.chars[Net.mySlot], d = cardDef(c, ch), nock = hasFx(d, 'nock'), dmg = realDmg(c, o.p, false, null, ch);
  const tr = (c.tr.length > 2 ? c.tr.slice(0, 1) : c.tr).map(t => `<img class="px" src="${traitIconURL(t)}" alt="">`).join('') + (c.tr.length > 2 ? `+${c.tr.length - 1}` : '');
  return `<div class="bc m${o.cls || ''}${finCls(c)}" style="${finVars(c)}" ${o.attr || ''}>
    <div class="top"><span class="dmg">${nock ? '—' : dmg}${!nock && dmg !== d.dmg ? '<i class="up">▲</i>' : ''}</span><span class="trs">${tr}</span></div>
    <div class="art" style="background-image:url(${cardArtURL(c)})"></div>
    <div class="nm">${esc(CARDS[c.id].name)}</div><div class="eat"${o.foot ? ` data-eat="${c.u}"` : ''}></div></div>`;
}
// 強化牌 76×128：o { attr, cls, foot 牌腳畫給哪邊（左右鍵排）, right 寫右鍵的數字, extra }
function boostHTML(c, o = {}) {
  return `<div class="bc b${o.cls || ''}" ${o.attr || ''}>
    <div class="lv">${lvDots(c.lv)}</div><div class="med"><img class="px" src="${boostIconURL(c.id)}" alt=""></div>
    <div class="nm">${BOOSTS[c.id].name}</div><div class="val">${esc(BOOST_UI[c.id](bVal(c, o.right), o.right).replace(/・(?=\d+ 秒$)/, '\n'))}</div>
    <div class="give"${o.foot ? ` data-give="${c.u}"` : ''}></div>${o.extra || ''}</div>`;
}
// 右鍵卡：寬照牌腳格數長（格數＝上限），牌圖跟著變寬
function rmbHTML(o = {}) {
  const p = playerBySlot(Net.mySlot), R = rmbDef(p), n = rmbMax(), w = Math.max(104, 20 + n * 24 + (n - 1) * 3), aw = w - 20, bw = Math.max(108, aw + 24), bh = bw * 2 / 3;
  const num = `${+rmbCd(p).toFixed(1)}秒`;   // 一律寫冷卻，跟左邊的數值同一個；傷害在說明框
  return `<div class="bc r${o.cls || ''}" ${o.attr || ''} style="width:${w}px">
    <div class="top"><span class="dmg"><img class="px" src="${rmbIconURL()}" alt="">${num}</span><span class="pin">${RMB_HOW[R.kind] || ''}</span></div>
    <div class="art" style="width:${aw}px;background-image:url(${rmbArtURL()});background-size:${bw}px ${bh}px;background-position:${-(bw - aw) / 2}px ${-(bh - 60) / 2}px"></div>
    <div class="nm">${esc(R.name)}</div><div class="eat" data-eat="rmb"></div></div>`;
}
// 三選一的大張強化 192×284
function boostTile(c, attr) {
  return `<div class="bc b big" ${attr} data-info="${esc(boostInfo(c))}"><span class="kind">強化</span><div class="lv">${lvDots(c.lv)}</div>
    <div class="med"><img class="px" src="${boostIconURL(c.id)}" alt=""></div><div class="nm">${BOOSTS[c.id].name}</div>
    <div class="ln"><span>左鍵</span><b>${esc(BOOST_UI[c.id](bVal(c)))}</b><span>右鍵</span><b>${esc(BOOST_UI[c.id](bVal(c, true), true))}</b></div></div>`;
}

const BoostUI = {
  drag: null,     // 正在拖的牌 { u, el, x0, y0, on, T 放下去的操作 }
  tap: null,      // 剛剛點了一下（沒拖）：{ u, x, y }
  sellU: null,    // 賣強化：點第一次標起來
  upDone: null,   // 加格台剛升的那張 { u, room, floor }：用完的畫面秀出來
  bagX: 0,        // 備用區捲到哪（面板重畫時留著）
  byU: {},

  // 牌組那一塊（RoomUI 的 ov-bag 裡面）
  bagHTML(me, hint) {
    const rw = Run.rows[me], ups = upsOf(me).length, used = cellsUsed(rw, ups), mode = RoomUI.pickMode;
    this.byU = {}; for (const z of ROWS) for (const c of rw[z]) this.byU[c.u] = c;
    const row = L => L.map((c, i) => `<div class="bslot">${this.cardHTML(c, 'right', mode)}${i < L.length - 1 ? '<i class="bj"></i>' : ''}</div>`).join('');
    const bag = rw.bag.map(c => this.cardHTML(c, 'bag', mode)).join('');
    const own = Math.min(rw.right.length, ups);
    return `${FinUI.title(rw, used, hint)}
      <div class="brow finrow" data-zone="left"><div class="bcards"></div></div>
      <div class="finbox"></div>
      <div class="rb-line"><div class="rcol"><div class="hand-title">右鍵<small>固定在最前面${ups ? `・升級格 ${own}／${ups}` : ''}</small></div>
        <div class="brow" data-zone="right"><div class="bcards">${row([rmbCard(), ...rw.right])}</div></div></div>
      <div class="bcol"><div class="hand-title">備用<small>不會打出來</small>${Run.train ? TrainUI.acts() : ''}</div>
        <div class="brow bbag" data-zone="bag"><div class="bcards">${bag || '<span class="empty">拿到的牌先放這裡</span>'}</div></div></div></div>`;
  },
  // 一張牌（z：left／right／bag）；吃到的強化、給哪邊由 paint 填
  cardHTML(c, z, mode) {
    const p = playerBySlot(Net.mySlot);
    if (c.k === 'r') return rmbHTML({ attr: `data-bu="rmb" data-info="${esc(infoHTML(CHARS[p.char].rmb.name, '右鍵', `<li>${esc(CHARS[p.char].rmbText(Object.assign({}, rmbDef(p), { cd: +rmbCd(p).toFixed(1) })))}</li>`))}"` });
    if (!isBoost(c)) return moveHTML(c, { cls: RoomUI.obj === 'altar' && AltarUI.u === c.u ? ' sel' : '', p, ch: p.char, foot: z !== 'bag', attr: `data-bu="${c.u}" data-info="${esc(infoHTML(CARDS[c.id].name, '招式', `<li>${esc(CARDS[c.id].feel || '')}</li>`))}"` });
    const sel = mode === 'sell' ? (this.sellU === c.u ? ' sel' : ' pickable') : mode === 'up' && c.lv < BOOST_LV ? ' pickable' : '';
    const tag = sel === ' sel' ? `<span class="tag">賣 ◆${CFG.RUN.boost.sell[c.lv - 1]}<br>再點一次</span>` : '';
    return boostHTML(c, { cls: sel, extra: tag, right: z === 'right', foot: z !== 'bag', attr: `data-bu="${c.u}" data-info="${esc(boostInfo(c, z === 'bag' ? '備用區' : ''))}"` });
  },
  // 強化格要不要寫：拿過強化、加過格、或正在加格台（不然新手看不懂那是什麼）
  known: rw => [...rw.left, ...rw.right, ...rw.bag].some(isBoost) || rw.cap > CFG.BOOST.cells || RoomUI.obj === 'cell',
  // 牌腳：招式吃到的強化、強化給了哪邊。rw2 是放下去之後的樣子時（拖牌中），跟現在比：多的火光框＋新格閃、少的灰框＋斜線
  paint(rw2) {
    const me = Net.mySlot, rw = Run.rows[me];
    if (!rw) return;
    const ups = upsOf(me).length, F = eatOf(rw, ups), N = rw2 ? eatOf(rw2, ups) : F, pos = {};
    for (const L of [rw.left, [rmbCard(), ...rw.right]]) L.forEach((c, i) => { pos[c.u] = i; });
    for (const el of document.querySelectorAll('#panel [data-eat]')) {
      const u = el.dataset.eat === 'rmb' ? 'rmb' : +el.dataset.eat, card = el.closest('.bc'), was = F.eat[u] || [], now = N.eat[u] || [];
      card.classList.toggle('up', !!rw2 && weighB(now) > weighB(was)); card.classList.toggle('down', !!rw2 && weighB(now) < weighB(was));
      const L = now.map(x => ({ u: x, st: rw2 && !was.includes(x) ? 'new' : ''}))
        .concat(rw2 ? was.filter(x => !now.includes(x)).map(x => ({ u: x, st: 'gone'})) : []);
      const d = this.drag, inn = d && [...rw.left, ...rw.right].some(c => c.u === d.u), hole = d && d.on && isBoost(this.byU[d.u] || {}) && (inn || [...rw.left, ...rw.right].filter(isBoost).length < rw.cap) && !L.some(x => x.u === d.u) && L.length < (u === 'rmb' ? rmbMax() : CFG.BOOST.eat);   // 空格只在拖著強化的時候出現：這裡可以插
      el.innerHTML = L.map(x => chipHTML(x)).join('') + (hole ? '<i class="hole"></i>' : '');
    }
    for (const el of document.querySelectorAll('#panel [data-give]')) {
      const u = +el.dataset.give, w = F.why[u], to = F.to[u] || [];
      el.closest('.bc').classList.toggle('off', !!w);
      el.innerHTML = w ? `<span>${w === 'full' ? '滿了' : '沒招式'}</span>` : `${to.some(t => pos[t] < pos[u]) ? '<i class="l"></i>' : ''}${to.some(t => pos[t] > pos[u]) ? '<i class="r"></i>' : ''}`;
    }
  },
  // 滑鼠停在招式上：那張和它吃到的強化亮骨白框；停在強化上：吃它的招式亮
  light(el) {
    document.querySelectorAll('#panel .bc.lit, #panel .bc.hov').forEach(e => e.classList.remove('lit', 'hov'));
    const rw = Run.rows[Net.mySlot]; if (!el || !rw) return;
    const u = el.dataset.bu === 'rmb' ? 'rmb' : +el.dataset.bu, F = eatOf(rw, upsOf(Net.mySlot).length), boost = isBoost(this.byU[u] || {});
    if (!boost) el.classList.add('hov');
    for (const x of (boost ? F.to[u] : F.eat[u]) || []) { const e = document.querySelector(`#panel .brow .bc[data-bu="${x}"]`); if (e) e.classList.add('lit'); }
  },
  after() {   // 面板畫好之後
    FinUI.drawRow(Run.rows[Net.mySlot]);
    this.paint(null);
    const bag = document.querySelector('#panel .bbag .bcards'); if (bag) bag.scrollLeft = this.bagX;
  },

  // ---------- 拖牌 ----------
  // 換掉時寫的字：從備用拖上去＝換下那張；左鍵排的兩張＝對調；從左鍵排拖到備用的牌上＝換上那張
  swapWho(T) {
    const rw = Run.rows[Net.mySlot], mine = rw.left.some(c => c.u === T.op.u), his = rw.left.some(c => c.u === T.op.v), n = CARDS[this.byU[T.op.v].id].name;
    return { up: mine && !his, t: mine && his ? `對調：${n}` : mine ? `換上：${n}` : `換下：${n}` };
  },
  // 放下去的位置：那條接縫中間一條燭光金直線（上下各多 6）
  dropLine(T) {
    const L = $('bdrop'); L.style.display = 'none'; L.className = '';
    if (T && T.k === 'swap') {   // 換掉：整張框起來（虛線）＋中間兩個箭頭，跟插入的直線分得出來
      const at = u => { const q = document.querySelector(`#panel .brow .bc[data-bu="${u}"]`); return q && q.getBoundingClientRect(); }, r = this.swapWho(T).up ? at(T.op.v) : at(T.op.u);
      if (r) { L.className = 'sw'; Object.assign(L.style, { display: 'block', left: r.left - 4 + 'px', top: r.top - 4 + 'px', width: r.width + 8 + 'px', height: r.height + 8 + 'px' }); }
      return;
    }
    L.style.width = '';
    if (!T || T.k !== 'place' || T.op.z === 'bag') return;
    if (T.op.z === 'left') {   // 預覽已經把牌排進去了：線畫在那張左邊；強化不畫線（那張招式亮框）
      const e = isBoost(this.byU[T.op.u]) ? null : document.querySelector(`#panel [data-zone="left"] .bc[data-bu="${T.op.u}"]`), r = e && e.getBoundingClientRect();
      if (r) Object.assign(L.style, { display: 'block', left: r.left - 7 + 'px', top: r.top - 6 + 'px', height: r.height + 12 + 'px' });
      return;
    }
    const cs = [...document.querySelectorAll(`#panel [data-zone="${T.op.z}"] .bc`)], i = T.op.i + (T.op.z === 'right' ? 1 : 0);
    const a = cs[i - 1] && cs[i - 1].getBoundingClientRect(), b = cs[i] && cs[i].getBoundingClientRect(), r = a || b;
    if (!r) return;
    const x = a && b && Math.abs(a.top - b.top) < 5 ? (a.right + b.left) / 2 : a ? a.right + 4 : b.left - 4;
    Object.assign(L.style, { display: 'block', left: x - 2 + 'px', top: r.top - 6 + 'px', height: r.height + 12 + 'px' });
  },
  // 不能放的原因
  whyNot(err, on) {
    return { full: on != null && finGroups(Run.rows[Net.mySlot].left).some(g => g.m && g.m.u === on && g.b.length >= CFG.BOOST.eat) ? '這張插滿了' : '強化格滿了', last: '左鍵至少留 1 招', max: '輕裝：左鍵最多 ' + CFG.FINISH.light + ' 招' }[err] || '不能這樣放';
  },
  // 點一下備用的牌：招式裝到左鍵排最後面、強化插到建議的那張；放不了就在牌旁邊寫原因
  equip(u, at) {
    const me = Net.mySlot, rw = Run.rows[me], c = this.byU[u]; if (!c || !rw.bag.some(x => x.u === u)) return false;
    const ms = rw.left.filter(x => !isBoost(x)), r = isBoost(c) && FinUI.boostRun(rw.left, ms), op = !isBoost(c) ? { u, z: 'left', i: rw.left.length } : r ? { u, z: 'left', on: r.us[r.us.length - 1] } : null;
    const res = op && rowsAfter(rw, 'place', op, upsOf(me).length), why = !op ? (finRuns(ms, rowR()).length ? '這張插滿了' : '拖到招式上') : res.err ? this.whyNot(res.err, op.on) : '';
    if (why) { this.sayAt(why, at); return false; }
    return runDo(Object.assign({ k: 'place' }, op)) !== false;
  },
  sayAt(t, at) {   // 跟拖牌同一塊小石板，1.2 秒後收
    const G = $('bghost'); clearTimeout(this.sayT); G.innerHTML = `<span class="say bad">${t}</span>`; G.style.display = 'flex';
    G.style.left = clamp(at.x + 12, 0, innerWidth - G.offsetWidth - 4) + 'px'; G.style.top = clamp(at.y - 12 - G.offsetHeight, 0, innerHeight - G.offsetHeight) + 'px';
    this.sayT = setTimeout(() => { if (!this.drag || !this.drag.on) G.style.display = 'none'; }, 1200);
  },
  hover(x, y) {
    const me = Net.mySlot, d = this.drag, c = this.byU[d.u], T = FinUI.target(x, y, d), res = T && !T.err ? rowsAfter(Run.rows[me], T.k, T.op, upsOf(me).length) : null, G = $('bghost');
    document.querySelectorAll('#panel .mg').forEach(e => e.classList.remove('mg'));
    d.T = res && res.rows ? T : null;
    const pv = d.T && T.k !== 'merge' ? res.rows : null;
    FinUI.drawRow(Run.rows[me], pv, d.u);
    this.paint(pv);
    this.dropLine(d.T);
    let t = '', bad = false, sw = false;   // 只寫不能放的原因、合成、換掉哪張；放下去會怎樣看串框
    if (T && T.err) { t = T.err; bad = true; }
    else if (res && res.err) { t = this.whyNot(res.err, T.op.on); bad = true; }
    else if (T && T.k === 'merge') { document.querySelector(`#panel [data-bu="${T.op.v}"]`).classList.add('mg'); t = `合成 ${c.lv + 1} 級`; }
    else if (d.T && T.k === 'swap') { t = this.swapWho(T).t; sw = true; }
    const say = G.querySelector('.say'); say.textContent = t; say.classList.toggle('bad', bad); say.classList.toggle('sw', sw);
    // 牌畫在滑鼠右上（牌的左下角在滑鼠 +12、−12），不蓋住滑鼠底下的接縫和牌
    const w = G.offsetWidth, h = G.offsetHeight, ch = G.firstElementChild.getBoundingClientRect().height;
    G.style.left = clamp(x + 12, 0, innerWidth - w - 4) + 'px'; G.style.top = clamp(y - 12 - ch, 0, innerHeight - h) + 'px';
  },
  drop(ok) {
    const d = this.drag; this.drag = null;
    if (!d) return;
    $('bghost').style.display = 'none'; $('bdrop').style.display = 'none'; document.body.classList.remove('dragging');
    if (!d.on) return;
    RoomUI.dragged = true; setTimeout(() => { RoomUI.dragged = false; }, 0);
    const T = ok && d.T;
    if (T && runDo(Object.assign({ k: T.k }, T.op)) !== false) Sfx.play('ui');
    RoomUI.refresh();
  },
  init() {
    document.body.insertAdjacentHTML('beforeend', '<div id="bghost"></div><div id="bdrop"></div>');
    $('panel').addEventListener('pointerdown', e => {
      this.tap = null; clearTimeout(this.sayT); if (!this.drag) $('bghost').style.display = 'none';
      const el = e.button === 0 && RoomUI.on && !RoomUI.pickMode && (e.target.closest('#panel [data-zone="left"] .bchip.own') || e.target.closest('#panel .brow .bc:not(.r)'));
      if (!el) return;
      e.preventDefault();
      this.drag = { u: +el.dataset.bu, el, x0: e.clientX, y0: e.clientY, far: e.pointerType === 'touch' ? 10 : 5, on: false, T: null };
    });
    addEventListener('pointermove', e => {
      const d = this.drag;
      if (!d) return;
      if (!e.buttons) return this.drop(false);
      if (!d.on) {
        if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < d.far) return;
        d.on = true; this.light(null); d.at = FinUI.grab(); d.el.classList.add('lift'); document.body.classList.add('dragging');
        const G = $('bghost'); G.innerHTML = (d.el.classList.contains('bchip') ? boostHTML(this.byU[d.u]) : d.el.outerHTML).replace(/ (lift|hov|lit)\b/g, '') + '<span class="say"></span>'; G.style.display = 'flex';
      }
      this.hover(e.clientX, e.clientY);
    });
    addEventListener('pointerup', e => {   // 沒拖過、放開也還在原地才算點一下；移開過就是拖，拖回原位也不算
      const d = this.drag; this.tap = d && !d.on && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < d.far ? { u: d.u, x: e.clientX, y: e.clientY } : null; this.drop(true);
    });
    addEventListener('pointercancel', () => this.drop(false));
    $('panel').addEventListener('pointerover', e => { if (this.drag && this.drag.on) return; this.light(e.target.closest('#panel .brow .bc'));
      const w = e.target.closest('#panel .uprow'); document.querySelectorAll('#panel .upat').forEach(q => q.classList.remove('upat')); if (w) document.querySelectorAll(`#panel .ov-bag [data-bu="${w.dataset.bu}"]`).forEach(q => q.classList.add('upat')); });   // 停在左邊那列：右邊牌組裡那張跟著亮
    $('panel').addEventListener('scroll', e => { if (e.target.matches && e.target.matches('.bbag .bcards')) this.bagX = e.target.scrollLeft; }, true);
    $('panel').addEventListener('wheel', e => {   // 備用區只能左右捲：滾輪往下＝往右
      const b = e.target.closest('#panel .bbag .bcards');
      if (b && !e.deltaX && b.scrollWidth > b.clientWidth) { b.scrollLeft += e.deltaY; e.preventDefault(); }
    }, { passive: false });
  },

  // ---------- 點 ----------
  // RoomUI.click 先問這裡；回傳 undefined＝不是這裡的
  click(b) {
    const d = b.dataset;
    if (d.cell) { runDo({ k: 'cell' }); return true; }
    if (d.bmode) { RoomUI.pickMode = RoomUI.pickMode === d.bmode ? null : d.bmode; this.sellU = null; return true; }
    if (d.bu) {
      const u = +d.bu;
      if (RoomUI.obj === 'altar') { if (!AltarUI.can(this.byU[u]) || objLeft(myRoom(), Net.mySlot) <= 0) return false; AltarUI.u = u; return true; }   // 祭壇：挑要燒哪張
      if (RoomUI.pickMode === 'up') { const c = this.byU[u]; if (!c || !isBoost(c) || c.lv >= BOOST_LV) return false; this.upDone = { u, room: myRoom().id, floor: Run.floor }; runDo({ k: 'cell', u }); RoomUI.pickMode = null; return true; }   // 加格台：升級這張
      if (!RoomUI.pickMode) { const T = this.tap; this.tap = null; return !!T && T.u === u && this.equip(u, T); }
      if (RoomUI.pickMode !== 'sell' || !isBoost(this.byU[u] || {})) return false;
      if (this.sellU !== u) { this.sellU = u; return true; }
      runDo({ k: 'sellBoost', u }); this.sellU = null; return true;
    }
    return undefined;
  },
  reset() { this.sellU = null; },

  // ---------- 房間中間的東西 ----------
  cellStage(me, room) {
    const rw = Run.rows[me];
    const L = this.upList(me), up = this.upDone && this.upDone.room === room.id && this.upDone.floor === Run.floor && L.find(q => q.c.u === this.upDone.u);
    if (!(objLeft(room, me) > 0) && up) return ['加格台', '升好了', '#d090ff', `<div class="picks">${boostTile(up.c, '')}</div>`];
    if (objLeft(room, me) > 0 && RoomUI.pickMode === 'up') return ['升級一張強化', '點一張，升一級', '#d090ff', `<div class="uplist">${L.map(q => this.upRow(q)).join('')}</div><button class="btn ghost" data-bmode="up">退回</button>`];
    if (!(objLeft(room, me) > 0)) return ['加格台', '這個加格台你用過了', '#d090ff', `<div class="choices"><div class="choice used"><div class="pxbox">${pxImg(PX_CELL, 5)}</div><b>用過了</b><div class="cellbar">${cellDots(rw.cap, rw.cap)}</div><span>現在 ${rw.cap} 格<br>強化拖到右邊的招式上</span></div></div>`];
    const can = L.filter(q => q.c.lv < BOOST_LV).length;
    return ['加格台', '選一個・每人一次', '#d090ff', `<div class="choices"><div class="choice" data-cell="1"><div class="pxbox">${pxImg(PX_CELL, 5)}</div><b>強化格 +1</b>
      <div class="cellbar">${cellDots(rw.cap, rw.cap, '<i class="nw"></i>')}</div><span>現在 ${rw.cap} 格 → ${rw.cap + 1} 格</span></div>
      <div class="choice cup${can ? '' : ' dis'}"${can ? ' data-bmode="up"' : ''}><div class="pxbox">${pxImg(PX_UP, 5)}</div><b>升級一張強化</b><span>${can ? `從 ${can} 張裡挑一張<br>升一級` : '</span><span class="why">' + (L.length ? '強化都最高級了' : '還沒有強化')}</span></div></div>`];
  },
  // 我的強化：能升的排前面；at 現在在哪（插在哪一招、右鍵、備用），right 右鍵排的數字照右鍵算
  upList(me) {
    const rw = Run.rows[me], L = finGroups(rw.left).flatMap(g => g.b.map(c => ({ c, at: g.m ? `插在 ${CARDS[g.m.id].name}` : '左鍵' }))).concat(rw.right.map(c => ({ c, at: '右鍵', right: 1 })), rw.bag.filter(isBoost).map(c => ({ c, at: '備用' })));
    return L.filter(q => q.c.lv < BOOST_LV).concat(L.filter(q => q.c.lv >= BOOST_LV));
  },
  // 挑哪張升級的一列：圖示、名字、在哪、等級（多的那顆閃）、現在的數字 → 升完的數字
  upRow({ c, at, right }) {
    const max = c.lv >= BOOST_LV, n = Object.assign({}, c, { lv: c.lv + 1 }), t = x => BOOST_UI[c.id](bVal(x, right), right), a = t(c), b = max ? '' : t(n), i = [...a].findIndex((ch, k) => ch !== b[k]), cut = a.search(/[−+]?[\d.]/);   // 前面一樣的字只寫一次：「範圍 +40% → +75%」
    return `<div class="uprow${max ? ' dis' : ''}" data-bu="${c.u}"><div class="med"><img class="px" src="${boostIconURL(c.id)}" alt=""></div>
      <div class="ut"><div><b>${BOOSTS[c.id].name}</b><small>${esc(at)}</small><span class="lvs">${Array.from({ length: BOOST_LV }, (_, k) => `<i class="${k < c.lv ? 'on' : k === c.lv ? 'nw' : ''}"></i>`).join('')}</span></div>
      <p>${esc(a)}${max ? '<em>最高級</em>' : `<i>→</i><strong>${esc(cut > 0 && i >= cut ? b.slice(cut) : b)}</strong>`}</p></div></div>`;
  },
  restStage(me, used) {
    if (used) return ['休息', '你休息過了', '#6bff8f', `<div class="choices"><div class="choice used"><div class="pxbox">${PIX_HEART}</div><b>休息過了</b><span>每人一次</span></div></div>`];
    const p = playerBySlot(me), heal = p ? Math.round(Math.min(p.maxhp - p.hp, p.maxhp * CFG.RUN.restHeal * healUp())) : 0;
    return ['休息', '選一個', '#6bff8f', `<div class="choices">
      <div class="pick"><div class="choice" data-rest="heal"><div class="pxbox">${PIX_HEART}</div><b>回血</b>${p ? `<i class="hpbar"><i style="width:${p.hp / p.maxhp * 100}%"></i><i class="add" style="width:${heal / p.maxhp * 100}%"></i></i>` : ''}<span>${heal ? `回 ${heal} 血` : '滿血'}</span></div><span class="key">1</span></div>
      <div class="pick"><div class="choice" data-rest="boost"><div class="pxbox">${pxImg(PX_PICK3, 5)}</div><b>${hasRelic(me, 'dice') ? '拿兩張強化' : `強化${'一二三四五六'[boostOfferN(me) - 1]}選一`}</b><span>${hasRelic(me, 'dice') ? '骰子決定哪兩張' : '選一張強化'}<br>先放備用區</span></div><span class="key">2</span></div></div>`];
  },
  // 商店：自己的強化；賣強化（點兩次）
  good(it, g, gold) {
    if (!it) return '<div class="ware"><div class="good sold">賣掉了</div><div class="price gone">◆ 0</div></div>';
    const no = !canBuy(Net.mySlot, it), c = it.c, say = BOOST_UI[c.id](bVal(c)), long = say.length > 11;   // 太長的（破甲）：拿掉空格、字擠一點，一行放得下
    return `<div class="ware"><div class="good${no ? ' dis' : ''}"${no ? '' : ` data-good="${g}"`} data-info="${esc(boostInfo(c))}"><div class="gl"><div class="med"><img class="px" src="${boostIconURL(c.id)}" alt=""></div></div>
      <div><b>${BOOSTS[c.id].name}</b><div class="lvs">${lvDots(c.lv)}</div><span${long ? ' style="letter-spacing:-.6px"' : ''}>${esc(long ? say.replace(/ /g, '') : say)}</span></div></div><div class="price${gold < it.cost ? ' no' : ''}">◆ ${it.cost}</div></div>`;
  },
  // 商店的招式：跟備用區一樣的招式牌，下面價錢；買了進備用區
  shopCard(it, n, gold) {
    if (!it) return '<div class="ware"><div class="good sold mv">賣掉了</div><div class="price gone">◆ 0</div></div>';
    const c = it.c, no = gold < it.cost, ch = Run.chars[Net.mySlot], info = infoHTML(CARDS[c.id].name, '商店', `<li>${esc(cardText(c, ch))}</li>`);
    return `<div class="ware">${moveHTML(c, { ch, p: playerBySlot(Net.mySlot), cls: ` shopc${no ? ' dis' : ''}`, attr: `${no ? '' : `data-buy="${n}"`} data-info="${esc(info)}"` })}<div class="price${no ? ' no' : ''}">◆ ${it.cost}</div></div>`;
  },
  shopOps() {
    const S = CFG.RUN.boost.sell;
    return `<button class="btn${RoomUI.pickMode === 'sell' ? ' on' : ''}" data-bmode="sell">賣強化 <span class="price">◆${S.join('/')}</span></button><small class="why">1／2／3 級；點兩次賣掉</small>`;
  },
};
