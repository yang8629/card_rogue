// DECKSTRIKE · boost_ui.js：房間面板下方的牌組（左鍵排、右鍵排、備用區），商店、休息、加格台的那幾塊
//   拖牌：照 cards.js 的 rowsAfter 先算放下去的樣子，吃到的變多標綠、變少標紅；放開才送 runDo（place／swap／merge）
//   點牌的模式（RoomUI.pickMode）：'dye' 染一邊（休息、商店）、'sell' 賣強化（商店）
'use strict';

// 牌上的短字、圖示字（說明文字在 BOOSTS 的 l／r）
const BOOST_UI = {
  again: { ch: '再', s: v => `多 ${v} 下` },
  big: { ch: '大', s: v => `範圍 +${pctN(v)}` },
  quake: { ch: '裂', s: v => `再炸 ${pctN(v)}` },
  pull: { ch: '吸', s: v => `吸 ${v} 內` },
  fly: { ch: '飛', s: v => `撞到 ${pctN(v)}` },
  fast: { ch: '快', s: (v, right) => (right ? `冷卻 −${pctN(v)}` : `時間 −${pctN(v)}`) },
  vuln: { ch: '破', s: v => `易傷 ${v} 秒` },
  guard: { ch: '護', s: v => `護甲 +${v}` },
};
const COL_NAME = { R: '紅', B: '藍', Y: '黃' };   // 新規則顏色只管接不接，色條上寫顏色不寫舊的節奏名
const bVal = (c, right) => ((right && BOOSTS[c.id].rv) || BOOSTS[c.id].v)[c.lv - 1];
const rmbCard = () => ({ u: 'rmb', k: 'r', e: ['-', CFG.BOOST.rmbEnd] });
const bName = c => (c.k === 'r' ? CHARS[Run.chars[Net.mySlot]].rmb.name : isBoost(c) ? BOOSTS[c.id].name : CARDS[c.id].name);
const weighB = L => (L || []).reduce((n, u) => n + 2 ** (((BoostUI.byU[u] || {}).lv || 1) - 1), 0);   // 比多少：2 級算兩張、3 級算四張（合成不會被當成變少）
const rmbLine = (R, ch) => (ch === 'digger' ? `拋出・${R.wallDmg}` : R.dmg ? `${R.dmg} 傷害` : `冷卻 ${R.cd} 秒`);   // 右鍵卡上的一行數字
const BOOST_TIP = 'ds_boostTip';   // 第一次拿到強化的提示：放好一次就不再出現（存在瀏覽器）

// 一個強化的說明框
const boostInfo = (c, where) => infoHTML(`${BOOSTS[c.id].name} ${c.lv} 級`, where || '強化', `<li>左鍵：${esc(BOOSTS[c.id].l(bVal(c)))}</li><li>右鍵：${esc(boostRText(c.id, bVal(c, true), Run.chars[Net.mySlot]))}</li>`);
// 三選一、商店的大張強化：圖示字＋左右顏色
function boostTile(c, attr) {
  const ends = c.e.map((k, s) => `<i class="bt-end ${'lr'[s]}" style="--ec:${LINKS[k].col}"></i>`).join('');
  return pickTile(`${attr} data-info="${esc(boostInfo(c))}"`, `<i class="bt-glyph">${ends}<b>${BOOST_UI[c.id].ch}</b></i>`, `${BOOSTS[c.id].name}`, `左鍵：${BOOSTS[c.id].l(bVal(c))}`, `<span class="gtag" style="--tc:#e6b450">強化・${c.lv} 級</span>`).replace('card l pickt', 'card l pickt boostcard');
}

const BoostUI = {
  drag: null,     // 正在拖的牌 { u, el, x0, y0, on, T 放下去的操作 }
  merging: null,  // 合成選顏色 { u 拖的, v 疊上去的, e 選的左右顏色 }
  dyePick: null,  // 染色點了哪一邊 { u, s }
  dyeFrom: null,  // 染色從哪來：{ g 商店第幾樣 } | { rest: 1 }
  sellU: null,    // 賣強化：點第一次標起來
  byU: {},

  // 牌組那一塊（RoomUI 的 ov-bag 裡面）
  bagHTML(me, hint) {
    const rw = Run.rows[me], ups = upsOf(me).length, N = eatOf(rw, ups), used = cellsUsed(rw, ups), mode = RoomUI.pickMode;
    this.byU = {}; for (const z of ROWS) for (const c of rw[z]) this.byU[c.u] = c;
    const R = [rmbCard(), ...rw.right], tip = !hint && rw.bag.some(isBoost) && !localStorage.getItem(BOOST_TIP) ? '<span class="hint">同色接上，旁邊的招式就變強</span>' : '';
    const row = (z, L) => L.map((c, i) => this.cardHTML(c, z === 'bag' ? null : L[i + 1], z, N, mode)).join('');
    const own = Math.min(rw.right.length, ups);
    return `<div class="hand-title">左鍵 <b>${rw.left.filter(c => !isBoost(c)).length}</b> 招・強化 <b class="${used >= rw.cap ? 'full' : ''}">${used}／${rw.cap}</b> 格${hint ? `<span class="hint">${hint}</span>` : tip}</div>
      <div class="brow" data-zone="left"><div class="bcards">${row('left', rw.left)}</div></div>
      <div class="hand-title sm">右鍵${ups ? `<small>右鍵升級專用格 ${own}／${ups}</small>` : ''}</div>
      <div class="brow" data-zone="right"><div class="bcards">${row('right', R)}</div></div>
      <div class="hand-title sm">備用<small>不會打出來；拖到上面兩排才有用</small></div>
      <div class="brow bbag" data-zone="bag"><div class="bcards">${row('bag', rw.bag) || '<span class="dim">拿到的牌先放這裡</span>'}</div></div>`;
  },
  // 一張牌：左右色條（染色時可以點）、名字、一行數字；右邊的接縫；招式下面列吃到的強化
  cardHTML(c, next, z, N, mode) {
    const me = Net.mySlot, p = playerBySlot(me), boost = isBoost(c), rmb = c.k === 'r';
    const ends = c.e.map((k, s) => (LINKS[k] ? `<i class="be ${'lr'[s]}" style="--ec:${LINKS[k].col}"${mode === 'dye' && !rmb ? ` data-bend="${c.u},${s}"` : ''}>${COL_NAME[k]}</i>` : '')).join('');
    const ok = next && joins(c, next), seam = next ? `<span class="bj${ok ? ' ok' : ''}" ${ok ? `style="--ec:${LINKS[c.e[1]].col}"` : ''}><i></i>${ok ? '' : '≠'}</span>` : '';
    const line = boost ? BOOST_UI[c.id].s(bVal(c, z === 'right'), z === 'right') : rmb ? rmbLine(rmbDef(p), p.char) : `${cardDef(c, p.char).dmg} 傷害`;
    const info = boost ? boostInfo(c, z === 'bag' ? '備用區' : '') : rmb ? infoHTML(bName(c), '右鍵', `<li>${esc(CHARS[p.char].rmbText(rmbDef(p)))}</li>`) : infoHTML(CARDS[c.id].name, '招式', `<li>${esc(CARDS[c.id].feel || '')}</li>`);
    const eat = !boost && z !== 'bag' ? `<div class="beat" data-eat="${c.u}"></div>` : '';
    const sel = mode === 'sell' && boost ? (this.sellU === c.u ? ' sel' : ' pickable') : '';
    return `<div class="bc${boost ? ' b' : ' m'}${rmb ? ' r' : ''}${sel}" data-bu="${c.u}" data-info="${esc(info)}">${ends}<b>${esc(bName(c))}</b><small>${esc(line)}</small><small class="why" data-lv="${boost ? c.lv + ' 級' : ''}">${boost ? c.lv + ' 級' : ''}</small>${seam}${eat}</div>`;
  },
  // 標出誰吃到什麼；rw2 是放下去之後的樣子時（拖牌中），跟現在比：多的綠、少的紅
  paint(rw2) {
    const me = Net.mySlot, rw = Run.rows[me];
    if (!rw) return;
    const ups = upsOf(me).length, F = eatOf(rw, ups), N = rw2 ? eatOf(rw2, ups) : F, B = CFG.BOOST;
    for (const el of document.querySelectorAll('#panel .bc')) {
      const u = el.dataset.bu === 'rmb' ? 'rmb' : +el.dataset.bu, eat = el.querySelector('.beat');
      if (eat) {
        const was = weighB(F.eat[u]), now = weighB(N.eat[u]), max = u === 'rmb' ? Math.min(B.eatRmb, B.eat + ups) : B.eat;
        el.classList.toggle('up', !!rw2 && now > was); el.classList.toggle('down', !!rw2 && now < was);
        eat.innerHTML = `<span>${(N.eat[u] || []).length}／${max}</span>` + (N.eat[u] || []).map(x => { const c = this.byU[x], m = N.via[u] && N.via[u][x]; return c ? `<em${m ? ' class="sh"' : ''}>${m ? '共' : ''}${BOOST_UI[c.id].ch}${c.lv}</em>` : ''; }).join('');
      } else if (el.classList.contains('b')) {
        const w = N.why[u], inBag = rw.bag.some(c => c.u === u);
        const y = el.querySelector('.why'); el.classList.toggle('off', !!w && !inBag); y.textContent = w && !inBag ? (w === 'full' ? '已滿 3 張' : '沒接上') : y.dataset.lv; y.classList.toggle('bad', !!w && !inBag);
      }
    }
  },
  // 第一次拿到強化：左鍵排裡放下去會被吃到的接縫亮起來
  spots() {
    const me = Net.mySlot, rw = Run.rows[me], b = rw.bag.find(isBoost);
    if (!b || localStorage.getItem(BOOST_TIP)) return;
    for (let i = 1; i < rw.left.length; i++) {
      const r = rowsAfter(rw, 'place', { u: b.u, z: 'left', i }, upsOf(me).length);
      if (!r.rows || !(eatOf(r.rows, upsOf(me).length).to[b.u] || []).length) continue;
      const el = document.querySelector(`#panel .bc[data-bu="${rw.left[i - 1].u}"] .bj`); if (el) el.classList.add('spot');
    }
  },
  // 滑鼠停在招式上：吃到的強化亮起來
  light(u) {
    document.querySelectorAll('#panel .bc.lit').forEach(e => e.classList.remove('lit'));
    const rw = Run.rows[Net.mySlot]; if (u == null || !rw) return;
    for (const x of eatOf(rw, upsOf(Net.mySlot).length).eat[u] || []) { const el = document.querySelector(`#panel .bc[data-bu="${x}"]`); if (el) el.classList.add('lit'); }
  },
  after() {   // 面板畫好之後
    this.paint(null); this.spots();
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
    const n = [...zone.querySelectorAll('.bc')].filter(q => { const r = q.getBoundingClientRect(); return r.left + r.width / 2 < x && r.top < y; }).length;
    return { k: 'place', op: { u: c.u, z, i: z === 'right' ? Math.max(0, n - 1) : n } };
  },
  hover(x, y) {
    const me = Net.mySlot, d = this.drag, c = this.byU[d.u], T = this.target(x, y), res = T && !T.err ? rowsAfter(Run.rows[me], T.k, T.op, upsOf(me).length) : null, G = $('bghost');
    document.querySelectorAll('#panel .mg').forEach(e => e.classList.remove('mg'));
    d.T = res && res.rows ? T : null;
    this.paint(d.T && T.k !== 'merge' ? res.rows : null);
    let t = '', bad = false;
    if (T && T.err) { t = T.err; bad = true; }
    else if (res && res.err) { t = { full: '強化格滿了', last: '左鍵排至少留 1 張招式' }[res.err] || '不能這樣放'; bad = true; }
    else if (T && T.k === 'merge') { document.querySelector(`#panel .bc[data-bu="${T.op.v}"]`).classList.add('mg'); t = `合成 ${c.lv + 1} 級`; }
    else if (T && T.k === 'swap') { document.querySelector(`#panel .bc[data-bu="${T.op.v}"]`).classList.add('mg'); t = `跟${bName(this.byU[T.op.v])}換`; }
    else if (T && T.op.z === 'bag') t = '放回備用';
    else if (!isBoost(c)) t = '放進左鍵排';
    else if (res) { const N = eatOf(res.rows, upsOf(me).length), to = N.to[c.u] || []; t = N.why[c.u] ? (N.why[c.u] === 'full' ? '旁邊的招式已滿 3 張' : '沒接上') : `給 ${to.map(u => (u === 'rmb' ? bName(rmbCard()) : bName(this.byU[u]))).join('、')}`; bad = !!N.why[c.u]; }
    G.innerHTML = `<b>${esc(bName(c))}${isBoost(c) ? ` ${c.lv} 級` : ''}</b>${t ? `<small class="${bad ? 'bad' : ''}">${esc(t)}</small>` : ''}`;
    G.style.display = 'block'; const w = G.offsetWidth, h = G.offsetHeight; G.style.left = clamp(x + 14, 0, innerWidth - w - 4) + 'px'; G.style.top = clamp(y - h - 12, 0, innerHeight - h) + 'px';
  },
  drop(ok) {
    const d = this.drag; this.drag = null;
    if (!d) return;
    $('bghost').style.display = 'none'; document.body.classList.remove('dragging');
    if (!d.on) return;
    RoomUI.dragged = true; setTimeout(() => { RoomUI.dragged = false; }, 0);
    const T = ok && d.T;
    if (T && T.k === 'merge') this.merging = Object.assign({}, T.op);
    else if (T && runDo(Object.assign({ k: T.k }, T.op)) !== false) { Sfx.play('ui'); if (T.k === 'place' && T.op.z !== 'bag' && isBoost(this.byU[d.u])) localStorage.setItem(BOOST_TIP, '1'); }
    RoomUI.refresh();
  },
  init() {
    document.body.insertAdjacentHTML('beforeend', '<div id="bghost"></div>');
    $('panel').addEventListener('pointerdown', e => {
      const el = e.button === 0 && RoomUI.on && !RoomUI.pickMode && !this.merging && e.target.closest('#panel .brow .bc:not(.r)');
      if (!el) return;
      e.preventDefault();
      this.drag = { u: +el.dataset.bu, el, x0: e.clientX, y0: e.clientY, on: false, T: null };
    });
    addEventListener('pointermove', e => {
      const d = this.drag;
      if (!d) return;
      if (!e.buttons) return this.drop(false);
      if (!d.on) { if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 5) return; d.on = true; d.el.classList.add('lift'); document.body.classList.add('dragging'); this.light(null); }
      this.hover(e.clientX, e.clientY);
    });
    addEventListener('pointerup', () => this.drop(true));
    addEventListener('pointercancel', () => this.drop(false));
    $('panel').addEventListener('pointerover', e => { if (this.drag && this.drag.on) return; const el = e.target.closest('#panel .brow .bc.m'); this.light(el ? (el.dataset.bu === 'rmb' ? 'rmb' : +el.dataset.bu) : null); });
  },

  // ---------- 合成、染色、賣 ----------
  // 合成：左右顏色從兩張有的顏色挑
  mergePop() {
    const M = this.merging, a = this.byU[M.u], b = this.byU[M.v];
    if (!a || !b) { this.merging = null; return; }
    const cs = Object.keys(LINKS).filter(k => a.e.includes(k) || b.e.includes(k)), sw = s => `<div class="mg-row"><span>${s ? '右邊' : '左邊'}</span>${cs.map(k => `<button class="dyec${M.e[s] === k ? ' on' : ''}" data-mcol="${s},${k}" style="--lc:${LINKS[k].col}"><i></i><small>${COL_NAME[k]}</small></button>`).join('')}</div>`;
    const nx = { id: b.id, lv: b.lv + 1 };
    $('panel').insertAdjacentHTML('beforeend', `<div class="mg-pop"><div class="plate mg-box"><b>合成 ${BOOSTS[b.id].name} ${nx.lv} 級</b><span>${esc(BOOST_UI[b.id].s(bVal(nx)))}</span>${sw(0)}${sw(1)}<div class="mg-row"><button class="btn main" data-mok="1">合成</button><button class="btn" data-mok="0">不要</button></div></div></div>`);
    const r = rowsAfter(Run.rows[Net.mySlot], 'merge', M, upsOf(Net.mySlot).length); if (r.rows) this.paint(r.rows);
  },
  dyeMenu() {
    const { u, s } = this.dyePick, e = document.querySelector(`#panel [data-bend="${u},${s}"]`), c = this.byU[u];
    if (!e || !c) return;
    e.closest('.bc').insertAdjacentHTML('beforeend', `<div class="dye-menu ${'lr'[s]}">${Object.keys(LINKS).map(k => `<button class="dyec${c.e[s] === k ? ' no' : ''}" data-bdye="${k}" style="--lc:${LINKS[k].col}"${c.e[s] === k ? ' disabled' : ''}><i></i><small>${COL_NAME[k]}</small></button>`).join('')}</div>`);
  },
  // RoomUI.click 先問這裡；回傳 undefined＝不是這裡的
  click(b) {
    const d = b.dataset, me = Net.mySlot;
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
    return ['加格台', '每人一次', '#d090ff', `<div class="choices"><div class="choice" data-cell="1">${PIX_FUSE}<b>強化格 +1</b><span>現在 ${rw.cap} 格 → ${rw.cap + 1} 格</span></div></div>`];
  },
  restStage(me, used) {
    if (used) return ['休息', '你休息過了', '#6bff8f', ''];
    const p = playerBySlot(me), heal = p ? Math.round(Math.min(p.maxhp - p.hp, p.maxhp * CFG.RUN.restHeal)) : 0;
    return ['休息', '選一個', '#6bff8f', `<div class="choices">
      <div class="choice" data-rest="heal">${PIX_HEART}<b>回血</b>${p ? `<i class="hpbar"><i style="width:${p.hp / p.maxhp * 100}%"></i><i class="add" style="width:${heal / p.maxhp * 100}%"></i></i>` : ''}<span>${heal ? `回 ${heal} 血` : '滿血'}</span></div>
      <div class="choice${RoomUI.pickMode === 'dye' ? ' on' : ''}" data-bmode="dye">${PIX_FUSE}<b>染一邊</b><span>點這裡，再點下面牌的一邊色條</span></div></div>`];
  },
  // 商店：自己的強化、染一邊；賣強化（點兩次）
  good(it, g, gold) {
    if (!it) return '<div class="ware"><div class="good sold">賣掉了</div></div>';
    const no = !canBuy(Net.mySlot, it);
    if (it.k === 'boost') return `<div class="ware"><div class="good${no ? ' dis' : ''}"${no ? '' : ` data-good="${g}"`} data-info="${esc(boostInfo(it.c))}"><i class="bt-glyph sm">${it.c.e.map((k, s) => `<i class="bt-end ${'lr'[s]}" style="--ec:${LINKS[k].col}"></i>`).join('')}<b>${BOOST_UI[it.c.id].ch}</b></i><div><b>${BOOSTS[it.c.id].name}</b><span>${esc(BOOST_UI[it.c.id].s(bVal(it.c)))}</span></div></div><div class="price${gold < it.cost ? ' no' : ''}">◆ ${it.cost}</div></div>`;
    return `<div class="ware"><div class="good${no ? ' dis' : ''}"${no ? '' : ` data-good="${g}"`}><img src="${dyeURL()}" alt=""><div><b>染一邊</b><span>牌的一邊改成要的顏色</span></div></div><div class="price${gold < it.cost ? ' no' : ''}">◆ ${it.cost}</div></div>`;
  },
  // 商店的招式：跟牌組一樣的小牌（左右色條、名字、傷害），下面價錢；買了進備用區
  shopCard(it, n, gold) {
    if (!it) return '<div class="ware"><div class="good sold">賣掉了</div></div>';
    const c = it.c, no = gold < it.cost, ends = c.e.map((k, s) => (LINKS[k] ? `<i class="be ${'lr'[s]}" style="--ec:${LINKS[k].col}">${COL_NAME[k]}</i>` : '')).join('');
    const ch = Run.chars[Net.mySlot], info = infoHTML(CARDS[c.id].name, '商店', `<li>${esc(cardText(c, ch))}</li>`);
    return `<div class="ware"><div class="bc m shopc${no ? ' dis' : ''}"${no ? '' : ` data-buy="${n}"`} data-info="${esc(info)}">${ends}<b>${esc(CARDS[c.id].name)}</b><small>${cardDef(c, ch).dmg} 傷害</small></div><div class="price${no ? ' no' : ''}">◆ ${it.cost}</div></div>`;
  },
  shopOps() {
    const S = CFG.RUN.boost.sell;
    return `<button class="btn${RoomUI.pickMode === 'sell' ? ' on' : ''}" data-bmode="sell">賣強化 <span class="price">◆ ${S.join('／')}</span></button><small class="why">1／2／3 級；點兩次賣掉</small>`;
  },
};
