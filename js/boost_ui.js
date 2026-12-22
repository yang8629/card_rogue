// DECKSTRIKE · boost_ui.js：房間面板右邊的牌組（左鍵排、右鍵排、備用區），商店、休息、加格台的那幾塊（畫面規範「招式牌＋強化牌的牌組」）
//   拖牌：照 cards.js 的 rowsAfter 先算放下去的樣子，吃到的變多火光框、變少灰框；放開才送 runDo（place／swap／merge）
//   點牌的模式（RoomUI.pickMode）：'dye' 染一邊（休息、商店）、'sell' 賣強化（商店）
'use strict';

// 強化牌上一行數字（說明文字在 BOOSTS 的 l／r）
const BOOST_UI = {
  again: v => `多 ${v} 下`,
  big: v => `範圍 +${pctN(v)}`,
  quake: v => `再炸 ${pctN(v)}`,
  pull: v => `吸 ${v} 內`,
  fly: v => `撞到 ${pctN(v)}`,
  fast: (v, right) => (right ? `冷卻 −${pctN(v)}` : `時間 −${pctN(v)}`),
  vuln: v => `易傷 ${v} 秒`,
  guard: v => `護甲 +${v}`,
};
// 右鍵卡右上的小字：怎麼打
const RMB_HOW = { dashslash: '衝刺', detonate: '範圍', ram: '衝刺', roll: '閃避', repair: '範圍', leap: '跳躍', scoop: '拋出' };
const bVal = (c, right) => ((right && BOOSTS[c.id].rv) || BOOSTS[c.id].v)[c.lv - 1];
const rmbCard = () => ({ u: 'rmb', k: 'r', e: ['-', Run.rows[Net.mySlot].rmb] });
const bName = c => (c.k === 'r' ? CHARS[Run.chars[Net.mySlot]].rmb.name : isBoost(c) ? BOOSTS[c.id].name : CARDS[c.id].name);
const weighB = L => (L || []).reduce((n, u) => n + 2 ** (((BoostUI.byU[u] || {}).lv || 1) - 1), 0);   // 比多少：2 級算兩張、3 級算四張（合成不會被當成變少）
const rmbMax = () => Math.min(CFG.BOOST.eatRmb, CFG.BOOST.eat + upsOf(Net.mySlot).length);
const BOOST_TIP = 'ds_boostTip';   // 第一次拿到強化的提示：放好一次就不再出現（存在瀏覽器）
const pxImg = (rows, k) => `<img class="px" src="${pxURL(rows.join(), rows)}" style="width:${(rows[0].length + 2) * k}px;height:${(rows.length + 2) * k}px" alt="">`;
const lvDots = (lv, n = BOOST_LV) => Array.from({ length: n }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
const cellDots = (n, cap, extra = '') => `<span class="bcells">${Array.from({ length: Math.max(n, cap) }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}${extra}</span>`;
// 兩端色條：off＝跟隔壁沒接上（變暗）；dye＝染色時可以點
const endsHTML = (c, off, dye) => finOn() ? '' : c.e.map((k, s) => `<i class="be ${'lr'[s]}${LINKS[k] ? '' : ' blank'}${off && off[s] ? ' off' : ''}" style="--ec:${LINKS[k] ? LINKS[k].col : '#1e1813'}"${dye ? ` data-bend="${c.u},${s}"` : ''}></i>`).join('');
const chipHTML = x => {
  const c = x && BoostUI.byU[x.u];
  const own = c && finOn() && x.st !== 'gone', sell = own && RoomUI.pickMode === 'sell' ? (BoostUI.sellU === c.u ? ' sel' : ' pickable') : '';   // 插在招式上的強化：從那一格拖走、點它賣掉
  return c ? `<span class="bchip${x.sh ? ' sh' : ''}${x.st ? ' ' + x.st : ''}${sell}${own ? ' own' : ''}"${own ? ` data-bu="${c.u}" data-info="${esc(boostInfo(c))}"` : ''}><img class="px" src="${boostIconURL(c.id)}" alt=""><b>${c.lv}</b></span>` : '<span class="bchip"></span>';
};

// 一個強化的說明框
const boostInfo = (c, where) => infoHTML(`${BOOSTS[c.id].name} ${c.lv} 級`, where || '強化', `<li>左鍵：${esc(BOOSTS[c.id].l(bVal(c)))}</li><li>右鍵：${esc(boostRText(c.id, bVal(c, true), Run.chars[Net.mySlot]))}</li>`);
// 招式牌 104×128：o { attr, cls, off, foot 牌腳放吃到的強化（左鍵排）, dye, p, ch }
function moveHTML(c, o = {}) {
  const ch = o.ch || Run.chars[Net.mySlot], d = cardDef(c, ch), nock = hasFx(d, 'nock'), dmg = o.p ? realDmg(c, undefined, o.p, undefined, [], ch) : d.dmg;
  const tr = (c.tr.length > 2 ? c.tr.slice(0, 1) : c.tr).map(t => `<img class="px" src="${traitIconURL(t)}" alt="">`).join('') + (c.tr.length > 2 ? `+${c.tr.length - 1}` : '');
  return `<div class="bc m${o.cls || ''}${finCls(c)}" style="${finVars(c)}" ${o.attr || ''}>${endsHTML(c, o.off, o.dye)}
    <div class="top"><span class="dmg">${nock ? '—' : dmg}${!nock && dmg !== d.dmg ? '<i class="up">▲</i>' : ''}</span><span class="trs">${tr}</span></div>
    <div class="art" style="background-image:url(${cardArtURL(c)})"></div>
    <div class="nm">${esc(CARDS[c.id].name)}</div><div class="eat"${o.foot ? ` data-eat="${c.u}"` : ''}></div></div>`;
}
// 強化牌 76×128：o { attr, cls, off, foot 牌腳畫給哪邊（左右鍵排）, right 寫右鍵的數字, dye, extra }
function boostHTML(c, o = {}) {
  return `<div class="bc b${o.cls || ''}" ${o.attr || ''}>${endsHTML(c, o.off, o.dye)}
    <div class="lv">${lvDots(c.lv)}</div><div class="med"><img class="px" src="${boostIconURL(c.id)}" alt=""></div>
    <div class="nm">${BOOSTS[c.id].name}</div><div class="val">${esc(BOOST_UI[c.id](bVal(c, o.right), o.right))}</div>
    <div class="give"${o.foot ? ` data-give="${c.u}"` : ''}></div>${o.extra || ''}</div>`;
}
// 右鍵卡：寬照牌腳格數長（格數＝上限），牌圖跟著變寬
function rmbHTML(o = {}) {
  const p = playerBySlot(Net.mySlot), R = rmbDef(p), n = rmbMax(), w = Math.max(104, 20 + n * 24 + (n - 1) * 3), aw = w - 20, bw = Math.max(108, aw + 24), bh = bw * 2 / 3;
  const num = R.kind === 'scoop' ? Math.round(R.wallDmg) : R.dmg ? Math.round(R.dmg) : `${+R.cd.toFixed(1)}秒`;
  return `<div class="bc r${o.cls || ''}" ${o.attr || ''} style="width:${w}px">${endsHTML(rmbCard(), o.off)}
    <div class="top"><span class="dmg"><img class="px" src="${rmbIconURL()}" alt="">${num}</span><span class="pin">${RMB_HOW[R.kind] || ''}</span></div>
    <div class="art" style="width:${aw}px;background-image:url(${rmbArtURL()});background-size:${bw}px ${bh}px;background-position:${-(bw - aw) / 2}px ${-(bh - 60) / 2}px"></div>
    <div class="nm">${esc(R.name)}</div><div class="eat" data-eat="rmb"></div></div>`;
}
// 三選一的大張強化 192×284
function boostTile(c, attr) {
  return `<div class="bc b big" ${attr} data-info="${esc(boostInfo(c))}">${endsHTML(c)}<span class="kind">強化</span><div class="lv">${lvDots(c.lv)}</div>
    <div class="med"><img class="px" src="${boostIconURL(c.id)}" alt=""></div><div class="nm">${BOOSTS[c.id].name}</div>
    <div class="ln"><span>左鍵</span><b>${esc(BOOST_UI[c.id](bVal(c)))}</b><span>右鍵</span><b>${esc(BOOST_UI[c.id](bVal(c, true), true))}</b></div></div>`;
}

const BoostUI = {
  drag: null,     // 正在拖的牌 { u, el, x0, y0, on, T 放下去的操作 }
  merging: null,  // 合成選顏色 { u 拖的, v 疊上去的, e 選的左右顏色 }
  dyePick: null,  // 染色點了哪一邊 { u, s }
  dyeFrom: null,  // 染色從哪來：{ g 商店第幾樣 } | { rest: 1 }
  sellU: null,    // 賣強化：點第一次標起來
  bagX: 0,        // 備用區捲到哪（面板重畫時留著）
  byU: {},

  // 牌組那一塊（RoomUI 的 ov-bag 裡面）
  bagHTML(me, hint) {
    const rw = Run.rows[me], ups = upsOf(me).length, used = cellsUsed(rw, ups), mode = RoomUI.pickMode, B = CFG.BOOST;
    this.byU = {}; for (const z of ROWS) for (const c of rw[z]) this.byU[c.u] = c;
    const tip = !hint && rw.bag.some(isBoost) && !localStorage.getItem(BOOST_TIP) ? '<span class="hint">同色接上，旁邊的招式就變強</span>' : '';
    // 一排：每張牌跟它右邊的接縫包成一格（換行時接縫留在上一行的行尾）
    const row = (z, L) => L.map((c, i) => {
      const nx = L[i + 1], ok = !finOn() && joins(c, nx), off = [i > 0 && !joins(L[i - 1], c), !!nx && !ok];
      return `<div class="bslot">${this.cardHTML(c, z, off, mode)}${nx ? `<i class="bj${ok ? ' ok' : ''}"${ok ? ` style="--ec:${LINKS[c.e[1]].col}"` : ''}></i>` : ''}</div>`;
    }).join('');
    const bag = rw.bag.map(c => this.cardHTML(c, 'bag', null, mode)).join('');
    const own = Math.min(rw.right.length, ups);
    const left = finOn() ? '' : row('left', rw.left);   // 開著時左鍵排由 finish_ui.js 畫（after）
    const head = finOn() ? FinUI.title(rw, used, hint) : `<div class="hand-title">左鍵 <b>${rw.left.filter(c => !isBoost(c)).length}</b> 招<small>・</small>強化格${cellDots(used, rw.cap)}<small>${used}／${rw.cap}</small>${hint ? `<span class="hint">${hint}</span>` : tip}</div>
      <div class="bhow">拖曳：換位置、拿上拿下<i>|</i>同色接上：馬上出下一招<i>|</i>強化給接上的招式（一招最多 ${B.eat} 張）<i>|</i>同名同級疊上去：合成</div>`;
    return `${head}
      <div class="brow${mode === 'dye' ? ' dyeing' : ''}${finOn() ? ' finrow' : ''}" data-zone="left"><div class="bcards">${left}</div></div>
      <div class="rb-line"><div class="rcol"><div class="hand-title">右鍵<small>固定在最前面${ups ? `・升級格 ${own}／${ups}` : ''}</small></div>
        <div class="brow${mode === 'dye' ? ' dyeing' : ''}" data-zone="right"><div class="bcards">${row('right', [rmbCard(), ...rw.right])}</div></div></div>
      <div class="bcol"><div class="hand-title">備用<small>不會打出來</small></div>
        <div class="brow bbag${mode === 'dye' ? ' dyeing' : ''}" data-zone="bag"><div class="bcards">${bag || '<span class="empty">拿到的牌先放這裡</span>'}</div></div></div></div>`;
  },
  // 一張牌（z：left／right／bag）；吃到的強化、給哪邊由 paint 填
  cardHTML(c, z, off, mode) {
    const p = playerBySlot(Net.mySlot), dye = mode === 'dye';
    if (c.k === 'r') return rmbHTML({ off, attr: `data-bu="rmb" data-info="${esc(infoHTML(bName(c), '右鍵', `<li>${esc(CHARS[p.char].rmbText(rmbDef(p)))}</li>`))}"` });
    if (!isBoost(c)) return moveHTML(c, { off, dye, p, ch: p.char, foot: z !== 'bag', attr: `data-bu="${c.u}" data-info="${esc(infoHTML(CARDS[c.id].name, '招式', `<li>${esc(CARDS[c.id].feel || '')}</li>`))}"` });
    const sel = mode === 'sell' ? (this.sellU === c.u ? ' sel' : ' pickable') : '';
    const tag = sel === ' sel' ? `<span class="tag">賣 ◆${CFG.RUN.boost.sell[c.lv - 1]}<br>再點一次</span>` : '';
    return boostHTML(c, { off, dye, cls: sel, extra: tag, right: z === 'right', foot: z !== 'bag', attr: `data-bu="${c.u}" data-info="${esc(boostInfo(c, z === 'bag' ? '備用區' : ''))}"` });
  },
  // 牌腳：招式吃到的強化、強化給了哪邊。rw2 是放下去之後的樣子時（拖牌中），跟現在比：多的火光框＋新格閃、少的灰框＋斜線
  paint(rw2) {
    const me = Net.mySlot, rw = Run.rows[me];
    if (!rw) return;
    const ups = upsOf(me).length, F = eatOf(rw, ups), N = rw2 ? eatOf(rw2, ups) : F, pos = {};
    for (const L of [rw.left, [rmbCard(), ...rw.right]]) L.forEach((c, i) => { pos[c.u] = i; });
    for (const el of document.querySelectorAll('#panel [data-eat]')) {
      const u = el.dataset.eat === 'rmb' ? 'rmb' : +el.dataset.eat, card = el.closest('.bc'), was = F.eat[u] || [], now = N.eat[u] || [];
      card.classList.toggle('up', !!rw2 && weighB(now) > weighB(was)); card.classList.toggle('down', !!rw2 && weighB(now) < weighB(was));
      const L = now.map(x => ({ u: x, st: rw2 && !was.includes(x) ? 'new' : '', sh: N.via[u] && N.via[u][x] != null }))
        .concat(rw2 ? was.filter(x => !now.includes(x)).map(x => ({ u: x, st: 'gone', sh: F.via[u] && F.via[u][x] != null })) : []);
      el.innerHTML = Array.from({ length: u === 'rmb' ? rmbMax() : CFG.BOOST.eat }, (_, i) => chipHTML(L[i])).join('');
    }
    for (const el of document.querySelectorAll('#panel [data-give]')) {
      const u = +el.dataset.give, w = F.why[u], to = F.to[u] || [];
      el.closest('.bc').classList.toggle('off', !!w);
      el.innerHTML = w ? `<span>${w === 'full' ? '旁邊滿了' : '沒接上'}</span>` : `${to.some(t => pos[t] < pos[u]) ? '<i class="l"></i>' : ''}${to.some(t => pos[t] > pos[u]) ? '<i class="r"></i>' : ''}`;
    }
  },
  // 第一次拿到強化：左鍵排裡放下去會被吃到的接縫亮起來
  spots() {
    const me = Net.mySlot, rw = Run.rows[me], b = rw.bag.find(isBoost);
    if (!b || finOn() || localStorage.getItem(BOOST_TIP)) return;
    for (let i = 1; i < rw.left.length; i++) {
      const r = rowsAfter(rw, 'place', { u: b.u, z: 'left', i }, upsOf(me).length);
      if (!r.rows || !(eatOf(r.rows, upsOf(me).length).to[b.u] || []).length) continue;
      const el = document.querySelector(`#panel .bc[data-bu="${rw.left[i - 1].u}"] + .bj`); if (el) el.classList.add('spot');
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
    if (finOn()) FinUI.drawRow(Run.rows[Net.mySlot]);
    this.paint(null); this.spots();
    const bag = document.querySelector('#panel .bbag .bcards'); if (bag) bag.scrollLeft = this.bagX;
    if (this.merging) this.mergePop();
    if (this.dyePick) this.dyeMenu();
  },

  // ---------- 拖牌 ----------
  // 滑鼠在哪 → 放到哪：{ k, op } 或 { err }
  target(x, y) {
    const me = Net.mySlot, rw = Run.rows[me], c = this.byU[this.drag.u], el = document.elementFromPoint(x, y), zone = el && el.closest('#panel [data-zone]');
    if (!zone) return null;
    const z = zone.dataset.zone, over = el.closest('.bc'), o = over && over.dataset.bu !== 'rmb' ? this.byU[+over.dataset.bu] : null;
    // 疊在牌的中間＝跟它換（招式）／合成（強化）；靠邊＝插到旁邊
    const mid = () => { const r = over.getBoundingClientRect(), k = (x - r.left) / r.width; return k > 0.22 && k < 0.78; };
    if (!isBoost(c) && o && !isBoost(o) && o.u !== c.u && mid()) return { k: 'swap', op: { u: c.u, v: o.u } };
    if (!isBoost(c) && z === 'right') return { err: '右鍵排只放強化' };
    if (o && isBoost(o) && o.u !== c.u && o.id === c.id && o.lv === c.lv && c.lv < BOOST_LV && mid()) return { k: 'merge', op: { u: c.u, v: o.u, e: o.e.slice() } };
    if (z === 'bag') return { k: 'place', op: { u: c.u, z, i: rw.bag.length } };
    // 排在前面的牌：上面幾行全部＋這一行在滑鼠左邊的（左鍵排會換行）
    const n = [...zone.querySelectorAll('.bc')].filter(q => { const r = q.getBoundingClientRect(); return r.bottom + 5 < y || (r.top - 5 <= y && r.left + r.width / 2 < x); }).length;
    return { k: 'place', op: { u: c.u, z, i: z === 'right' ? Math.max(0, n - 1) : n } };
  },
  // 放下去的位置：那條接縫中間一條燭光金直線（上下各多 6）
  dropLine(T) {
    const L = $('bdrop'); L.style.display = 'none';
    if (!T || T.k !== 'place' || T.op.z === 'bag') return;
    if (finOn() && T.op.z === 'left') {   // 預覽已經把牌排進去了：線畫在那張左邊；強化不畫線（那張招式亮框）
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
  hover(x, y) {
    const me = Net.mySlot, d = this.drag, c = this.byU[d.u], T = finOn() ? FinUI.target(x, y, d) : this.target(x, y), res = T && !T.err ? rowsAfter(Run.rows[me], T.k, T.op, upsOf(me).length) : null, G = $('bghost');
    document.querySelectorAll('#panel .mg').forEach(e => e.classList.remove('mg'));
    d.T = res && res.rows ? T : null;
    const pv = d.T && T.k !== 'merge' ? res.rows : null;
    if (finOn()) FinUI.drawRow(Run.rows[me], pv, d.u);
    this.paint(pv);
    this.dropLine(d.T);
    let t = '', bad = false, html = '';
    if (T && T.err) { t = T.err; bad = true; }
    else if (res && res.err) { t = { full: finOn() && T.op.on != null && finGroups(Run.rows[me].left).some(g => g.m && g.m.u === T.op.on && g.b.length >= CFG.BOOST.eat) ? '這張插滿了' : '強化格滿了', last: '左鍵至少留 1 招' }[res.err] || '不能這樣放'; bad = true; }
    else if (T && T.k === 'merge') { document.querySelector(`#panel [data-bu="${T.op.v}"]`).classList.add('mg'); t = `合成 ${c.lv + 1} 級`; }
    else if (T && finOn()) html = FinUI.say(T, Run.rows[me], res.rows).map(q => `<span${q.ok ? '' : ' class="no"'}>${esc(q.t)}</span>`).join('<br>');
    else if (T && T.k === 'swap') { document.querySelector(`#panel .bc[data-bu="${T.op.v}"]`).classList.add('mg'); t = `跟 ${bName(this.byU[T.op.v])} 換`; }
    else if (T && T.op.z === 'bag') t = '放回備用';
    else if (!isBoost(c)) t = '放進左鍵排';
    else if (res) { const N = eatOf(res.rows, upsOf(me).length), to = N.to[c.u] || []; t = N.why[c.u] ? (N.why[c.u] === 'full' ? '旁邊滿了' : '沒接上') : `給 ${to.map(u => (u === 'rmb' ? bName(rmbCard()) : bName(this.byU[u]))).join('、')}`; bad = !!N.why[c.u]; }
    const say = G.querySelector('.say'); if (html) say.innerHTML = html; else say.textContent = t; say.classList.toggle('bad', bad);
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
    if (T && T.k === 'merge' && !finOn()) this.merging = Object.assign({}, T.op);
    else if (T && runDo(Object.assign({ k: T.k }, T.op)) !== false) { Sfx.play('ui'); if (T.k === 'place' && T.op.z !== 'bag' && isBoost(this.byU[d.u])) localStorage.setItem(BOOST_TIP, '1'); }
    RoomUI.refresh();
  },
  init() {
    document.body.insertAdjacentHTML('beforeend', '<div id="bghost"></div><div id="bdrop"></div>');
    $('panel').addEventListener('pointerdown', e => {
      const el = e.button === 0 && RoomUI.on && !RoomUI.pickMode && !this.merging && (e.target.closest('#panel [data-zone="left"] .bchip.own') || e.target.closest('#panel .brow .bc:not(.r)'));
      if (!el) return;
      e.preventDefault();
      this.drag = { u: +el.dataset.bu, el, x0: e.clientX, y0: e.clientY, on: false, T: null };
    });
    addEventListener('pointermove', e => {
      const d = this.drag;
      if (!d) return;
      if (!e.buttons) return this.drop(false);
      if (!d.on) {
        if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 5) return;
        d.on = true; this.light(null); d.at = finOn() ? FinUI.grab() : null; d.el.classList.add('lift'); document.body.classList.add('dragging');
        const G = $('bghost'); G.innerHTML = (d.el.classList.contains('bchip') ? boostHTML(this.byU[d.u]) : d.el.outerHTML).replace(/ (lift|hov|lit)\b/g, '') + '<span class="say"></span>'; G.style.display = 'flex';
      }
      this.hover(e.clientX, e.clientY);
    });
    addEventListener('pointerup', () => this.drop(true));
    addEventListener('pointercancel', () => this.drop(false));
    $('panel').addEventListener('pointerover', e => { if (this.drag && this.drag.on) return; this.light(e.target.closest('#panel .brow .bc')); });
    $('panel').addEventListener('scroll', e => { if (e.target.matches && e.target.matches('.bbag .bcards')) this.bagX = e.target.scrollLeft; }, true);
    $('panel').addEventListener('wheel', e => {   // 備用區只能左右捲：滾輪往下＝往右
      const b = e.target.closest('#panel .bbag .bcards');
      if (b && !e.deltaX && b.scrollWidth > b.clientWidth) { b.scrollLeft += e.deltaY; e.preventDefault(); }
    }, { passive: false });
  },

  // ---------- 合成、染色、賣 ----------
  // 合成：左右顏色從兩張有的顏色挑；新的那張照選的顏色畫
  mergePop() {
    const M = this.merging, a = this.byU[M.u], b = this.byU[M.v];
    if (!a || !b) { this.merging = null; return; }
    const cs = Object.keys(LINKS).filter(k => a.e.includes(k) || b.e.includes(k));
    const sw = s => `<div class="mg-row"><span>${s ? '右邊' : '左邊'}</span>${cs.map(k => `<span class="sw${M.e[s] === k ? ' on' : ''}" data-mcol="${s},${k}" style="--lc:${LINKS[k].col}"><i></i>${LINKS[k].name}</span>`).join('')}</div>`;
    const nx = { id: b.id, lv: b.lv + 1, e: M.e.slice() };
    $('panel').insertAdjacentHTML('beforeend', `<div class="mg-pop"><div class="mg-box"><h3>合成 ${BOOSTS[b.id].name} ${nx.lv} 級</h3>
      <div class="mg-eq">${boostHTML(a)}＋${boostHTML(b)}→${boostHTML(nx)}</div>${sw(0)}${sw(1)}
      <div class="mg-row"><button class="btn main" data-mok="1">合成</button><button class="btn" data-mok="0">不要</button></div></div></div>`);
    const r = rowsAfter(Run.rows[Net.mySlot], 'merge', M, upsOf(Net.mySlot).length); if (r.rows) this.paint(r.rows);
  },
  // 染色：點的那頭正下方跳石板小框（上緣在牌底 +4，超出牌組那塊的底才放上方；放在牌組那塊裡，不被牌的切角、備用區的捲動裁掉）
  dyeMenu() {
    const { u, s } = this.dyePick, e = document.querySelector(`#panel [data-bend="${u},${s}"]`), c = this.byU[u], box = document.querySelector('#panel .ov-bag');
    if (!e || !c || !box) return;
    e.classList.add('pk');
    box.insertAdjacentHTML('beforeend', `<div class="dye-menu">${Object.keys(LINKS).map(k => `<span class="sw${c.e[s] === k ? ' no' : ''}"${c.e[s] === k ? '' : ` data-bdye="${k}"`} style="--lc:${LINKS[k].col}"><i></i>${LINKS[k].name}</span>`).join('')}</div>`);
    const m = box.lastElementChild, r = e.getBoundingClientRect(), B = box.getBoundingClientRect();
    m.style.left = clamp(r.left + r.width / 2 - B.left - m.offsetWidth / 2, 0, B.width - m.offsetWidth) + 'px';
    const below = r.bottom - B.top + 4, h = m.offsetHeight;
    m.style.top = (below + h <= B.height ? below : r.top - B.top - h - 4) + box.scrollTop + 'px';
  },
  // RoomUI.click 先問這裡；回傳 undefined＝不是這裡的
  click(b) {
    const d = b.dataset;
    if (d.mcol) { const [s, k] = d.mcol.split(','); this.merging.e[+s] = k; return true; }
    if (d.mok) { const M = this.merging; this.merging = null; if (d.mok === '1') runDo({ k: 'merge', u: M.u, v: M.v, e: M.e }); return true; }
    if (d.cell) { runDo({ k: 'cell' }); return true; }
    if (d.bmode) { RoomUI.pickMode = RoomUI.pickMode === d.bmode ? null : d.bmode; this.dyePick = null; this.sellU = null; this.dyeFrom = RoomUI.pickMode === 'dye' ? { rest: 1 } : null; return true; }
    if (d.bend && RoomUI.pickMode === 'dye') { const [u, s] = d.bend.split(',').map(Number); this.dyePick = { u, s }; return true; }
    if (d.bdye && this.dyePick) {
      const { u, s } = this.dyePick, F = this.dyeFrom || {};
      runDo(F.g != null ? { k: 'buy', g: F.g, u, s, col: d.bdye } : { k: 'rest', v: 'dye', u, s, col: d.bdye });
      this.dyePick = null; this.dyeFrom = null; RoomUI.pickMode = null; return true;
    }
    if (d.bu) {
      const u = +d.bu; if (RoomUI.pickMode !== 'sell' || !isBoost(this.byU[u] || {})) return false;
      if (this.sellU !== u) { this.sellU = u; return true; }
      runDo({ k: 'sellBoost', u }); this.sellU = null; return true;
    }
    return undefined;
  },
  reset() { this.merging = null; this.dyePick = null; this.dyeFrom = null; this.sellU = null; },

  // ---------- 房間中間的東西 ----------
  cellStage(me, room) {
    const rw = Run.rows[me];
    if (!(objLeft(room, me) > 0)) return ['加格台', '這個加格台你用過了', '#d090ff', ''];
    return ['加格台', '每人一次', '#d090ff', `<div class="choices"><div class="choice" data-cell="1"><div class="pxbox">${pxImg(PX_CELL, 5)}</div><b>強化格 +1</b>
      <div class="cellbar">${cellDots(rw.cap, rw.cap, '<i class="nw"></i>')}</div><span>現在 ${rw.cap} 格 → ${rw.cap + 1} 格</span></div></div>`];
  },
  restStage(me, used) {
    if (used) return ['休息', '你休息過了', '#6bff8f', ''];
    const p = playerBySlot(me), heal = p ? Math.round(Math.min(p.maxhp - p.hp, p.maxhp * CFG.RUN.restHeal)) : 0;
    return ['休息', '選一個', '#6bff8f', `<div class="choices">
      <div class="choice" data-rest="heal">${PIX_HEART}<b>回血</b>${p ? `<i class="hpbar"><i style="width:${p.hp / p.maxhp * 100}%"></i><i class="add" style="width:${heal / p.maxhp * 100}%"></i></i>` : ''}<span>${heal ? `回 ${heal} 血` : '滿血'}</span></div>
      ${finOn() ? `<div class="choice" data-rest="boost"><div class="pxbox">${pxImg(PX_PICK3, 5)}</div><b>強化三選一</b><span>選一張強化<br>先放備用區</span></div>` : `<div class="choice${RoomUI.pickMode === 'dye' ? ' on' : ''}" data-bmode="dye"><div class="pxbox">${pxImg(PX_DYE, 5)}</div><b>染一邊</b><span>點一張牌的一邊<br>再選顏色</span></div>`}</div>`];
  },
  // 商店：自己的強化、染一邊；賣強化（點兩次）
  good(it, g, gold) {
    if (!it) return '<div class="ware"><div class="good sold">賣掉了</div></div>';
    const no = !canBuy(Net.mySlot, it), attr = `class="good${no ? ' dis' : ''}"${no ? '' : ` data-good="${g}"`}`, price = `<div class="price${gold < it.cost ? ' no' : ''}">◆ ${it.cost}</div>`;
    if (it.k === 'boost') {
      const c = it.c;
      return `<div class="ware"><div ${attr} data-info="${esc(boostInfo(c))}"><div class="gl">${finOn() ? '' : `<i style="--ec:${LINKS[c.e[0]].col}"></i>`}<div class="med"><img class="px" src="${boostIconURL(c.id)}" alt=""></div>${finOn() ? '' : `<i style="--ec:${LINKS[c.e[1]].col}"></i>`}</div>
        <div><b>${BOOSTS[c.id].name}</b><div class="lvs">${lvDots(c.lv)}</div><span>${esc(BOOST_UI[c.id](bVal(c)))}</span></div></div>${price}</div>`;
    }
    return `<div class="ware"><div ${attr}><div class="gl dye">${pxImg(PX_DYE, 4)}</div><div><b>染一邊</b><span>牌的一邊換顏色</span></div></div>${price}</div>`;
  },
  // 商店的招式：跟備用區一樣的招式牌，下面價錢；買了進備用區
  shopCard(it, n, gold) {
    if (!it) return '<div class="ware"><div class="good sold">賣掉了</div></div>';
    const c = it.c, no = gold < it.cost, ch = Run.chars[Net.mySlot], info = infoHTML(CARDS[c.id].name, '商店', `<li>${esc(cardText(c, ch))}</li>`);
    return `<div class="ware">${moveHTML(c, { ch, p: playerBySlot(Net.mySlot), cls: ` shopc${no ? ' dis' : ''}`, attr: `${no ? '' : `data-buy="${n}"`} data-info="${esc(info)}"` })}<div class="price${no ? ' no' : ''}">◆ ${it.cost}</div></div>`;
  },
  shopOps() {
    const S = CFG.RUN.boost.sell;
    return `<button class="btn${RoomUI.pickMode === 'sell' ? ' on' : ''}" data-bmode="sell">賣強化 <span class="price">◆ ${S.join('／')}</span></button><small class="why">1／2／3 級；點兩次賣掉</small>`;
  },
};
