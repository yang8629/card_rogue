// DECKSTRIKE · room_ui.js：房間面板（疊在遊戲上的 HTML，遊戲畫面調暗墊在後面）
//   畫面正中間是「舞台」：還沒選的獎勵（大卡三選一）、房間中間的東西（加格台、休息、商店的貨架）、地圖，或 Tab 打開的牌組總覽（數值、隊友）；
//   下方是自己的左鍵排、右鍵排、備用區（boost_ui.js）和遺物列。
//   只在平靜的房間開（戰鬥中不讀牌）：Tab 開關；站在房間中間的東西旁邊按 E 開（寶箱、遺物台順便打開）；開著的時候角色不動。
//   操作送 runDo：單人／房主直接改，隊友送給房主（docs/開發規定.md）
'use strict';

const runDo = op => (Net.isClient() ? Net.send({ t: 'rop', op }) : runOp(Net.mySlot, op));

// 一張牌的卡片（size：l 獎勵的大卡、h 圖鑑和選角的牌、m 一般、s 小的）；attr 點擊用的 data-*；extra 疊在卡上的東西
// at { p, next, row 這排招式（沒給 p 時，重箭要看位置）, ch 誰的牌（沒給 p 時） }：左上數字用 realDmg 算
function cardHTML(c, size = 'm', attr = '', extra = '', cls = '', at = {}) {
  const ch = at.ch || (at.p && at.p.char), d = cardDef(c, ch), S = SHAPES[d.shape], why = [], dmg = realDmg(c, at.p, at.next, why, ch, at.row);
  const trs = c.tr.map(t => `<span class="tr" style="--tc:${TRAITS[t].col}"><img src="${traitIconURL(t)}" alt="">${TRAITS[t].name}</span>`);
  const tr = (trs.length > 3 ? trs.slice(0, 2).concat(`<span class="tr more">+${trs.length - 2}</span>`) : trs).join('');   // 一排最多 3 個，全部寫在說明框
  const info = cardInfo(c, d, dmg, why, at.where, ch);
  return `<div class="card ${size} ${cls}${finCls(c)}" style="--sc:${S.col};${finVars(c)}" ${attr} data-info="${esc(info)}">
    <div class="c-top"><b class="c-dmg">${hasFx(d, 'nock') ? '—' : dmg}${dmg !== d.dmg && !hasFx(d, 'nock') ? '<i class="c-up">▲</i>' : ''}</b><span class="c-shape">${S.name}${d.mode ? '・' + MODES[d.mode].name : ''}</span></div>
    <img class="c-art" src="${cardArtURL(c)}" alt="">
    <div class="c-name">${esc(cardName(c))}</div>
    <div class="c-tr">${tr}</div>
    <div class="c-feel">${esc(CARDS[c.id].feel || '')}</div>
    <div class="c-desc">${esc(cardText(c, ch))}</div>
    <div class="c-foot"></div>${extra}</div>`;
}
// 三選一的大卡（強化、右鍵升級）：石板牌身＋牌圖的位置放圖＋名字＋類別小標＋一句
const pickTile = (attr, art, name, line, tag = '') => `<div class="card l pickt" ${attr}><div class="pt-art">${art}</div><div class="c-name">${esc(name)}</div>${tag}<div class="c-feel">${esc(line)}</div></div>`;
// 右鍵升級（精英的三選一）：跟牌、強化同一種大卡（192×284），說明放滑鼠停著的說明框
//   卡片上只放得下兩行：預設取說明的第一句，要自己寫就給 line
const upTile = (id, p, attr) => { const U = RMB_UPS[id], C = CHARS[U.ch], t = U.text(p && p.char === U.ch ? rmbDef(p) : C.rmb);
  return pickTile(`${attr} data-upid="${id}" data-info="${esc(infoHTML(U.name, '', `<li>${esc(t)}</li>`, `<span class="gtag" style="--tc:${UP_COL}">右鍵${C.rmb.name}升級</span>`))}"`, `<img src="${relicArtURL('_up')}" alt="" style="width:76px;height:76px">`, U.name, U.line ? U.line() : shortLine(t)); };
// 說明框（牌組下面）寫的：名字、一行一件事、加成的算式
// 第一行只寫形狀和範圍（傷害看牌上的數字）；特性名用特性的顏色
function cardInfo(c, d, dmg, why, where, ch) {
  const lines = cardText(c, ch).split('；');
  if (!hasFx(d, 'nock')) lines[0] = SHAPES[d.shape].text(d);
  const li = lines.map(l => { const T = c.tr.map(t => TRAITS[t]).find(T => l.startsWith(T.name + '：')); return `<li>${T ? `<b style="color:${T.col}">${esc(T.name)}</b>${esc(l.slice(T.name.length))}` : esc(l)}</li>`; });
  if (why.length) li.push(`<li>加成：${d.dmg} ${esc(why.join(' '))} ＝ ${dmg}</li>`);
  return infoHTML(cardName(c), where, li.join(''));
}
const infoHTML = (name, where, items, tag = '') => `<div class="hi-head"><b>${esc(name)}</b>${tag}${where ? `<small>${esc(where)}</small>` : ''}</div><ul>${items}</ul>`;
const UP_COL = '#ffb14a';
// 左邊的東西（三選一、商店、休息…）的說明：浮在那一個的正上方（畫面規範「說明」）；placeTip(null) 收掉
// 參考實作：e＝滑鼠停著的那個（有 data-info）。左右夾在畫面裡、尖角照樣指著它的中間
// below：優先放下面（收尾牌子：放上面會蓋住亮框的那幾張牌）
function infoFit(box, list) { const keep = box.innerHTML; let h = 0; box.style.height = ''; for (const c of list) { box.innerHTML = c.dataset.info; h = Math.max(h, box.offsetHeight); } box.innerHTML = keep; box.style.height = h ? h + 'px' : ''; }
function placeTip(e, html, below) {
  let d = document.getElementById('ltip'); if (!e) { if (d) d.remove(); return; }
  if (!d) { d = document.createElement('div'); d.id = 'ltip'; d.className = 'hand-info'; d.style.margin = 0; document.body.appendChild(d); }
  if (d.childNodes.length === 0) infoFit(d, (e.closest('.ov-stage, .ov-bag') || document).querySelectorAll('[data-info]'));
  d.innerHTML = html; const r = e.getBoundingClientRect(), w = d.offsetWidth;
  const st = e.closest('.st-panel'); d.classList.toggle('below', !!st);
  if (st) {   // 數值面板：說明放在整塊面板下面（不蓋到別行），高度照這幾行裡最長的
    infoFit(d, st.querySelectorAll('[data-info]')); const q = st.getBoundingClientRect(); d.style.left = Math.round(q.left) + 'px'; d.style.top = Math.round(q.bottom + 12) + 'px'; return;
  }
  const up = r.top - d.offsetHeight - 12 >= 0 && !(below && r.bottom + 12 + d.offsetHeight <= innerHeight);   // 上面放不下才放下面
  const h = d.offsetHeight, x = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2));
  d.classList.toggle('under', !up); d.style.left = Math.round(x) + 'px'; d.style.top = Math.round(up ? r.top - h - 12 : r.bottom + 12) + 'px'; d.style.setProperty('--nx', Math.round(r.left + r.width / 2 - x) + 'px');
}
const PANEL_EMPTY = '<span class="dim">滑鼠移到牌組上看說明</span>';   // 房間面板右下的說明框只寫右邊的牌組、遺物
const INFO_EMPTY = '<span class="dim">滑鼠移到牌上看說明</span>';
// 休息的像素圖示（一格 3px）
const pixSvg = (rows, pal) => `<svg class="pix" viewBox="0 0 ${rows[0].length} ${rows.length}" shape-rendering="crispEdges">${rows.flatMap((r, y) => [...r].map((ch, x) => pal[ch] ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${pal[ch]}"/>` : '')).join('')}</svg>`;
const relicLis = id => { const T = RELICS[id]; return `<li>${esc(T.text())}</li>${T.cost ? `<li>代價：${esc(T.cost())}</li>` : ''}`; };   // 說明框裡遺物那幾行
const PIX_HEART = pixSvg(['.KK.KK.', 'KRRKRRK', 'KRWRRRK', 'KRRRRRK', '.KRRRK.', '..KRK..', '...K...'], { K: '#0a0705', R: '#e5484d', W: '#ffb0a0' });
// ---------- 數值面板（Tab 牌組畫面左邊）：當下的數值（遺物加的照 relicStats） ----------
//   每一行：base 角色本來的、val 現在的（S＝relicStats）、fmt 寫法
const fmtMul = v => Math.abs(v - 1) < 0.005 ? '×1' : '×' + v.toFixed(2);
const fmtSec = v => Math.round(v * 10) / 10 + ' 秒';
const fmtPct = v => Math.round(v * 100) + '%';
const fmtInt = v => String(Math.round(v));
const STAT_ROWS = [
  { k: 'hp', name: '血量上限', base: p => baseHp(p), val: p => maxHpOf(p), fmt: fmtInt },
  { k: 'def', name: '受到的傷害', base: () => 1, val: p => hurtOf(p.slot), fmt: fmtMul },
  { k: 'speed', name: '移動速度', base: () => 1, val: (p, S) => 1 + S.speed, fmt: fmtPct },
  { k: 'dash', name: '衝刺冷卻', base: () => CFG.PLAYER.dash.cd, val: p => dashCdOf(p.slot), fmt: fmtSec },
  { k: 'rmb', name: '右鍵冷卻', base: p => rmbCd(p), val: p => rmbCd(p), fmt: fmtSec },
];
function statsPanelHTML(me) {
  const p = playerBySlot(me); if (!p) return '';
  const S = relicStats(me);
  const rows = STAT_ROWS.map(R => { const b = R.base(p), v = R.val(p, S), up = R.fmt(v) !== R.fmt(b);
    return `<div class="st-r${up ? ' up' : ''}" data-info="${esc(infoHTML(R.name, '', `<li>基本 ${R.fmt(b)}${up ? `，遺物改過 ＝ ${R.fmt(v)}` : ''}</li>`))}"><span>${R.name}</span><em>${R.fmt(v)}</em></div>`; }).join('');
  return `<div class="st-panel"><div class="st-head"><canvas data-portrait="${p.char}" data-bust="1"></canvas><div><b>${CHARS[p.char].name}</b><small>Lv ${Run.lv + 1}</small></div></div>
    <div class="st-g">${rows}</div></div>`;
}

// ---------- 面板上面一層的小動畫（面板重畫也不斷）----------
const rectOf = sel => { const e = document.querySelector('#panel ' + sel); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
const fxLayer = (tag, cls) => { const e = document.createElement(tag); e.className = cls; document.body.appendChild(e); return e; };
// 一張圖從 a 飛到 b（sec 秒）：剛拿到的遺物
function flyImg(src, a, b, sec) {
  const g = fxLayer('img', 'gem-fly'); g.src = src; g.style.transitionDuration = sec + 's';
  const r = x => ({ x: x.x ?? x.left, y: x.y ?? x.top, w: x.w ?? x.width, h: x.h ?? x.height }), A = r(a), B = r(b);
  Object.assign(g.style, { left: A.x + 'px', top: A.y + 'px', width: A.w + 'px', height: A.h + 'px' });
  g.offsetWidth;
  Object.assign(g.style, { left: B.x + 'px', top: B.y + 'px', width: B.w + 'px', height: B.h + 'px' });
  setTimeout(() => g.remove(), sec * 1000 + 20);
}
const RoomUI = {
  on: false,
  obj: null,       // 用 E 打開的：房間中間的哪個東西
  offerN: 0,       // 上一幀有幾個獎勵：變多了就等房間收尾演完自己跳出來
  auto: false,
  tabT: 0,         // 房間還在收尾時按了 Tab：記住，門一開就打開（不然那一下會不見）
  autoT: 0,        // 剛剛自己跳出來的時間：同一瞬間按的 Tab 不要又把它關掉
  want: false,     // 有獎勵沒選就走到門口：馬上跳出來（不等房間收尾演完）
  pickMode: null,  // 在下面的牌組點牌是要做什麼（boost_ui.js）：'sell' 賣強化（商店）

  open(obj) {
    this.on = true; this.obj = obj || null; this.pickMode = null; AltarUI.u = null;
    BoostUI.reset();
    $('panel').style.display = 'flex'; R.cv.style.cursor = 'default';
    Input.lmb = false;
    if (obj === 'map') Hint.finish('map');
    if (obj === 'chest' || obj === 'relic') { const r = myRoom(); if (r && !r.used[Net.mySlot]) runDo({ k: 'open' }); }
    this.refresh();
  },
  close() {
    if (!this.on) return;
    BoostUI.drop(false);   // 拖到一半關掉：拿著的牌放回去
    this.on = false; this.obj = null; placeTip(null);
    $('panel').style.display = 'none'; R.cv.style.cursor = 'none';
  },

  // 每幀：Tab／E／Esc；房間打起來、開始走門、離開戰鬥畫面就關掉
  sync() {
    if (Run.hut) { this.close(); this.offerN = 0; Input.take('tabQ'); Input.take('mapQ'); return; }   // 小屋：按鍵歸 hut_ui.js
    const me = playerBySlot(Net.mySlot), ok = App.screen === 'fight' && W.mode === 'fight' && me && roomCalm(roomOf(me)) && !me.go;
    const tab = Input.take('tabQ'), use = Input.take('useQ'), esc = Input.take('escQ'), map = Input.take('mapQ');
    // 打完有獎勵：等這間的流程走完（怪死光、死掉的動畫和「清完了」演完）選牌畫面自己跳出來；按 Esc 關掉就不再彈，要選再按 Tab
    const n = me ? (Run.offers[Net.mySlot] || []).length : 0;
    if (n > this.offerN) this.auto = true;
    if (!n) this.auto = false;
    this.offerN = n;
    const now = performance.now(); if (!ok) { if (tab) this.tabT = now; this.close(); this.want = false; return; }
    if (this.tabT) { if (n && now - this.tabT < 2500) this.want = true; this.tabT = 0; }
    if (this.warp && (me.room === this.warp.to || performance.now() - this.warp.t > 1500)) { if (me.room === this.warp.to && this.obj === 'map') this.close(); this.warp = null; }
    if (this.want) { this.want = false; if (n) { this.auto = false; if (!this.on || this.obj === 'map') this.open(null); return; } }
    if (esc && this.on && this.pickMode) { this.pickMode = null; BoostUI.reset(); this.refresh(); }   // 賣強化選到一半：退回
    else if (esc && this.on) this.close();
    else if (map && !Run.train) { if (this.on && this.obj === 'map') this.close(); else this.open('map'); }
    else if (tab && this.on && now - this.autoT < 500) { /* 正要按 Tab 拿獎勵，它剛好自己跳出來 */ }
    else if (tab) { if (this.on) this.close(); else this.open(nearObj(me)); }
    else if (use && !this.on && !n && nearObj(me) === 'table') CellarRooms.use(me);   // 賭桌：沒有面板，站著押、站著指
    else if (use) { const o = nearObj(me); if (this.on && (!o || o === this.obj)) this.close(); else if (o || n || Run.train) this.open(o); }   // 附近沒東西：E 不打開牌組（有獎勵沒選照開；訓練場的 E 是換角色、拿牌）
    else if (this.auto && (this.on || Fx.settled())) { this.auto = false; if (!this.on) { this.open(null); this.autoT = now; } }
  },

  // ---------- 畫面 ----------
  refresh() {
    if (!this.on || (BoostUI.drag && BoostUI.drag.on)) return;   // 拖到一半不重畫（會把拿著的牌換掉）
    const me = Net.mySlot, room = myRoom(), gold = Run.gold[me] || 0;
    const offers = Run.offers[me] || [], used = room && room.used[me];
    // 舞台：先選獎勵；再來是房間中間的東西；都沒有就是牌組總覽
    // 地圖也排在獎勵後面：有獎勵沒選不能傳送（owesPick）
    let v;
    const map = this.obj === 'map' && !offers.length;
    if (offers.length) v = this.rewardStage(offers);
    else if (map) v = this.mapStage();
    else if (this.obj === 'cell') v = BoostUI.cellStage(me, room);
    else if (this.obj === 'rest') v = BoostUI.restStage(me, used);
    else if (this.obj === 'shop') v = this.shopStage(me, room, gold);
    else if (this.obj === 'altar') v = AltarUI.stage(me, room);
    else v = this.deckStage(me);
    const [title, sub, col, stage] = v;
    const hint = { sell: '點兩次賣掉・Esc 不賣', up: 'Esc 退回' }[this.pickMode];
    const fresh = this.relicFresh(me);
    const old = document.querySelector('#panel .ov-bag'), top = old ? old.scrollTop : 0;   // 牌組捲到哪，重畫時留著
    $('panel').innerHTML = `
      <div class="ov-top"><div class="ov-title">${title}</div><div class="ov-sub">${sub}</div>
        <div class="ov-info">${Run.train ? '<span><span class="key">E</span> 關閉</span>' : `<span class="gold">◆ ${gold}</span><span>第 ${Run.floor + 1}／${CFG.FLOORS.length} 層</span><span><span class="key">Esc</span> 關閉</span>`}</div></div>
      ${map ? `<div class="ov-stage">${stage}</div>` : `<div class="ov-body"><div class="ov-stage">${stage}</div>
        <div class="ov-bag bmode">${BoostUI.bagHTML(me, hint)}
        ${Run.train ? '' : this.relicBarHTML(me)}
        <div class="info-slot"><div class="hand-info">${PANEL_EMPTY}</div></div></div></div>`}`; placeTip(null); { const b = document.querySelector('#panel .ov-bag'); if (b) b.scrollTop = top; }
    this.relicLand(fresh); DiceUI.mark(offers[0]);
    const sp = document.querySelector('#panel .st-panel'); if (sp) paintPortraits(sp, () => (playerBySlot(me) || {}).color || '#c8b898');
    if (Run.train) paintPortraits($('panel'), () => (playerBySlot(me) || {}).color || '#c8b898');
    const info = document.querySelector('#panel .hand-info');   // 說明框：滑鼠停在哪張寫哪張
    $('panel').onmouseover = e => {   // 遺物寫名字和效果
      if (!info) return; if (BoostUI.drag && BoostUI.drag.on) { placeTip(null); return; }   // 拖著牌：說明框不跳出來蓋住
      const at = e.target.closest('.pick'), find = q => e.target.closest(q) || (at && at.querySelector(q)), r = find('[data-relic]'), c = find('[data-info]');   // 三選一：停在牌底下的石板、數字鍵也寫那張
      if (!info.dataset.fit && info.offsetHeight) { info.dataset.fit = 1; infoFit(info, document.querySelectorAll('#panel .ov-bag [data-info]')); }
      const html = r ? infoHTML(RELICS[r.dataset.relic].name, '遺物', relicLis(r.dataset.relic)) : c ? c.dataset.info : '', left = e.target.closest('.ov-stage');
      info.innerHTML = !left && html || PANEL_EMPTY; const low = !left && html && info.offsetHeight > info.parentNode.clientHeight;   // 右邊：下面那格放不下（視窗矮）就跟左邊一樣浮在牌的上方，不然會被底邊切掉
      if (low) info.innerHTML = PANEL_EMPTY; placeTip(html && (left || low) ? r || c : null, html, c && c.classList.contains('qfin')); FinUI.chain(e.target.closest('.qfin, .fbc[data-us]'));
    };
    $('panel').onmouseleave = () => placeTip(null);
    const mc = document.querySelector('#panel .map-cv');
    if (mc) {   // 點房間的形狀就過去（指到的那間發亮）
      drawBigMap(mc, this.mapView);
      mc.onmousemove = e => { const id = this.mapRoomAt(e, mc); if (id !== this.mapView.hover) { this.mapView.hover = id; mc.style.cursor = this.mapView.go.includes(id) ? 'pointer' : ''; drawBigMap(mc, this.mapView); } };
      mc.onclick = e => { const id = this.mapRoomAt(e, mc); if (this.mapView.go.includes(id) && this.click({ dataset: { warp: String(id) } }) === false) Sfx.play('ui'); };
    }
    if (!map) BoostUI.after();
  },
  // 遺物列（牌組下面）：遺物、右鍵升級一格一格；右邊是「我的」，左邊是拿東西的地方
  relicBarHTML(me) {
    const rel = relicsOf(me), ups = upsOf(me), p0 = playerBySlot(me), nw = this.relNew || {};
    const cell = (key, col, art, attr) => `<i class="r48${nw[key] && performance.now() - nw[key] < 600 ? ' new' : ''}" style="--rc:${col}" data-rkey="${key}" ${attr}><img src="${art}" alt=""></i>`;
    const list = rel.map(id => cell('r:' + id, RELICS[id].col, relicArtURL(id, 48), `data-relic="${id}"`)).join('');
    const up = ups.map(id => { const U = RMB_UPS[id]; return cell('u:' + id, UP_COL, relicArtURL('_up', 48), `data-info="${esc(infoHTML(U.name, '右鍵升級', `<li>${esc(U.text(p0 && p0.char === U.ch ? rmbDef(p0) : CHARS[U.ch].rmb))}</li>`))}"`); }).join('');
    return `<div class="relic-bar"><span class="gb-t">遺物 ${rel.length}</span><div class="rb-list">${list || '<span class="dim">還沒有遺物：密室、王會給</span>'}${ups.length ? `<i class="rb-div"></i><span class="gb-t">右鍵升級</span>${up}` : ''}</div></div>`;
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
  // 地圖：整層知道的地形（render.js drawBigMap 畫）；走過的房間點了就過去（全隊倒數），還沒進去過的不能點
  mapStage() {
    const rooms = Run.rooms.filter(r => r.seen), cur = (myRoom() || {}).id, box = mapRooms().map(roomTiles);
    const i0 = Math.min(...box.map(b => b[0])), j0 = Math.min(...box.map(b => b[1])), wT = Math.max(...box.map(b => b[2])) - i0, hT = Math.max(...box.map(b => b[3])) - j0;
    const k = Math.min(16, (innerWidth - 360) / wT, (innerHeight - 150) / hT), W0 = Math.round(wT * k), H0 = Math.round(hT * k);   // 整個畫面放得下多大就多大
    this.mapView = { i0, j0, k, go: rooms.filter(r => r.seen && r.id !== cur && canEnter(r)).map(r => r.id), hover: null };
    const sub = '點去過的房間，直接過去';
    const kinds = [...new Set(mapRooms().map(r => r.kind))].filter(k => ROOM_ICON[k]);   // 圖例：這層知道的房間種類＋會發生什麼
    const legend = kinds.map(k => `<div class="lg"><img src="${iconCanvas(k).toDataURL()}" alt=""><b>${ROOM_KINDS[k].name}</b><span>${esc(ROOM_KINDS[k].desc || '')}</span></div>`).join('');
    const st = newCv(28, 28); drawStep(st.getContext('2d'), 14, 14, 2, '#f3e6cc', 1);
    const how = `<div class="lg"><img src="${st.toDataURL()}" alt=""><b>去過</b><span>點一下直接過去</span></div><div class="lg"><i class="un-box"></i><b>沒去過</b><span>點了沒用，要自己走進門</span></div>`;
    return ['地圖', sub, '', `<div class="map-wrap"><div class="map" style="width:${W0}px;height:${H0}px"><canvas class="map-cv" width="${W0 * 2}" height="${H0 * 2}" style="width:${W0}px;height:${H0}px"></canvas></div><div class="map-legend">${how}${legend}<div class="lg"><i class="me-dot"></i><b>你</b><span>隊友是各自顏色的圓點</span></div></div></div>`];
  },
  // 地圖上滑鼠指到哪間（照那間的格子範圍）：知道的都算（不能去的寫原因）
  mapRoomAt(e, cv) {
    const V = this.mapView, b = cv.getBoundingClientRect(), x = (e.clientX - b.left) / V.k + V.i0, y = (e.clientY - b.top) / V.k + V.j0;
    const hit = mapRooms().find(r => { const o = roomOrg(r); return x >= o.x / MT && x < (o.x + A.w) / MT && y >= o.y / MT && y < (o.y + A.h) / MT; }); return hit ? hit.id : null;
  },

  // 獎勵：三張大卡（按數字鍵也能選、R 重抽）；遺物是三個圓牌
  rewardStage(offers) {
    const o = offers[0], more = offers.length > 1 ? ` 還有 ${offers.length - 1} 個` : '', me = playerBySlot(Net.mySlot);
    const key = i => `<span class="key">${i + 1}</span>`;
    if (o.dice) return DiceUI.stage(o, offers.length - 1);   // 骰子：不能挑
    if (o.first) return FinUI.firstStage(o, key);   // 開局那一次：紅藍黃選一張
    if (o.k === 'boost') {   // 招式牌＋強化牌：強化三選一（拿了進備用區）
      const items = o.list.map((c, i) => `<div class="pick" data-pick="0,${i}">${boostTile(c, '')}${FinUI.offerTag(c)}${key(i)}</div>`).join('');
      return ['選一張強化', more.trim() || '拿了先放備用區', '', `<div class="picks${o.list.length > 3 ? ' fit' : ''}">${items}</div>${MetaUI.foot(o, 1)}`];
    }
    const items = o.list.map((c, i) => c.up
      ? `<div class="pick" data-pick="0,${i}">${upTile(c.up, playerBySlot(me), '')}<span class="key">${i + 1}</span></div>`
      : o.k === 'card'
      ? `<div class="pick">${cardHTML(c, 'l', `data-pick="0,${i}"`, AltarUI.tag(o.bo && o.bo[i]), '', { where: '選牌', ch: Run.chars[Net.mySlot] })}${FinUI.offerTag(c)}<span class="key">${i + 1}</span></div>`
      : `<div class="pick"><div class="relic big" style="--rc:${RELICS[c].col}" data-pick="0,${i}" data-relic="${c}"><img class="r-art" src="${relicArtURL(c)}" alt=""><b>${RELICS[c].name}</b><span>${esc(RELICS[c].lock || RELICS[c].king ? RELICS[c].text() : shortLine(RELICS[c].text()))}${RELICS[c].cost ? `<span class="cost"><b>代價</b>：${esc(RELICS[c].cost())}</span>` : ''}</span></div><span class="key">${i + 1}</span></div>`).join('');
    return [o.k === 'up' ? '選一個右鍵升級' : o.k === 'card' ? '選一張招式' : '選一個遺物', more.trim() || (o.altar ? '強化已經插好了' : o.k === 'card' ? '拿了先放備用區' : ''), '',
      `<div class="picks${o.altar ? ' alt-p' : ''}${o.list.length > 3 ? (o.k === 'card' ? ' four' : ' fit') : ''}">${items}</div>${o.altar ? '' : MetaUI.foot(o, 1)}`];
  },
  shopStage(me, room, gold) {
    const soldTo = s => { const p = s && s !== me && playerBySlot(s); return p ? `<span><b style="color:${p.color}">${esc(p.name)}</b> 買走了</span>` : '賣掉了'; };
    const S = Run.shops[room.id] || { cards: {}, goods: {}, wares: [] };
    const shelf = (S.cards[me] || []).map((it, n) => BoostUI.shopCard(it, n, gold)).join('');
    // 共用貨架：紅水瓶、遺物（被隊友買走就變「賣掉了」）；買不了的寫原因
    const ware = (it, w) => {
      if (!it) return `<div class="ware"><div class="good sold">${soldTo(S.who && S.who[w])}</div><div class="price gone">◆ 0</div></div>`;
      const pot = it.k === 'potion', col = pot ? POTION_COL : RELICS[it.id].col, no = !canBuy(me, it);
      const why = gold < it.cost ? '' : pot && no ? (hasRelic(me, 'cup') ? '不能喝' : '帶滿了') : no ? '已經有了' : '';
      const name = pot ? '紅水瓶' : RELICS[it.id].name, text = pot ? `Q 喝，回 ${Math.round(CFG.RUN.potion.heal * 100)}% 血` : RELICS[it.id].text();
      return `<div class="ware"><div class="good${no ? ' dis' : ''}" style="--rc:${col}" data-ware="${w}" data-info="${esc(infoHTML(name, pot ? '水瓶' : '遺物', `<li>${esc(text)}</li>`))}"><img class="r-art" src="${relicArtURL(pot ? '_potion' : it.id)}" alt=""><div><b>${name}</b><span>${esc(shortLine(text))}</span></div></div><div class="price${no ? ' no' : ''}">${why ? `<span class="own">${why}</span>` : '◆ ' + it.cost}</div></div>`;
    };
    const goods = `<div class="goods">${(S.goods[me] || []).map((it, g) => BoostUI.good(it, g, gold)).join('')}</div>`;
    const shared = `<div class="sec">全隊搶<small>被買走就沒了</small></div><div class="shelf wares">${S.wares.map(ware).join('')}</div>`;
    return ['商店', '', '', `<div class="sec">只賣給你</div><div class="shop-mine"><div class="shelf">${shelf}</div>${goods}</div>${shared}<div class="sec">賣給商店</div><div class="shop-ops">${BoostUI.shopOps()}</div>`];
  },

  // 牌組總覽（Tab）：數值、隊友（看得到幾招、幾個遺物；不能送牌）
  deckStage(me) {
    if (Run.train) return TrainUI.stage(me);
    let side = statsPanelHTML(me);
    const mates = W.players.filter(p => p.slot !== me && !p.gone);
    if (mates.length) {
      side += `<div class="sec">隊友</div><div class="mates">`;
      for (const p of mates) side += `<div class="mate-card" style="--mc:${p.color}"><b>${esc(p.name)}</b><span>${CHARS[p.char].name}・${(Run.decks[p.slot] || []).length} 招・遺物 ${relicsOf(p.slot).length}</span></div>`;
      side += '</div>';
    }
    // 牌組在右邊（每個面板都一樣）；左邊放牌以外的東西
    if (Run.floor === 0 && myRoom() && myRoom().kind === 'start') side += '<button class="btn main go1" data-close="1">出發</button>';   // 開局選完第一張：一顆大的
    return ['牌組', '', '', `<div class="bag top">${side}</div>`];
  },

  // 點了什麼：回傳有沒有做事
  click(b) {
    const d = b.dataset, me = Net.mySlot;
    const r = BoostUI.click(b); if (r !== undefined) return r;
    if (d.tr) return TrainUI.click(d.tr);   // 訓練場的面板
    if (d.close) { this.close(); return true; }
    if (d.altar) { runDo({ k: 'altar', u: +d.altar }); AltarUI.u = null; this.close(); return true; }   // 關掉面板看它燒，燒完三選一自己跳出來
    if (d.rr) runDo({ k: 'reroll', n: 0 });
    else if (d.pick) { const [n, c] = d.pick.split(',').map(Number); runDo({ k: 'pick', n, c }); }
    else if (d.good) runDo({ k: 'buy', g: +d.good });
    else if (d.buy) runDo({ k: 'buy', n: +d.buy });
    else if (d.ware) runDo({ k: 'buy', w: +d.ware });
    else if (d.warp) { runDo({ k: 'warp', to: +d.warp }); this.warp = { to: +d.warp, t: performance.now() }; return false; }   // 地圖等人到了新房間才關（隊友要等房主回覆）
    else if (d.rest) runDo({ k: 'rest', v: d.rest });
    return true;
  },

  init() {
    const SEL = '[data-pick],[data-rr],[data-buy],[data-ware],[data-rest],[data-warp],[data-good],[data-cell],[data-bu],[data-bmode],[data-tr],[data-altar],[data-close]';
    $('panel').addEventListener('click', e => {
      const b = e.target.closest(SEL);
      if (!b || b.disabled || b.classList.contains('dis') || this.dragged) return;
      if (this.click(b)) { Sfx.play('ui'); this.refresh(); }
    });
    BoostUI.init();
    // 選獎勵：1～4；R 重抽
    addEventListener('keydown', e => {
      if (this.on && e.key === ' ' && ((Run.offers[Net.mySlot] || [])[0] || {}).dice) { const b = document.querySelector('#panel .dtake'); if (b && this.click(b)) { Sfx.play('ui'); this.refresh(); } return; }   // 骰子：空白鍵收下
      if (!this.on || !/^[1-5r]$/i.test(e.key)) return;
      if (!(Run.offers[Net.mySlot] || []).length) { const b = [...document.querySelectorAll('#panel [data-rest]')][+e.key - 1]; if (b) b.click(); return; }   // 休息：1 回血、2 強化
      const b = document.querySelector(/r/i.test(e.key) ? '#panel [data-rr]' : `#panel [data-pick="0,${+e.key - 1}"]`);
      if (b && this.click(b)) { Sfx.play('ui'); this.refresh(); }
    });
  },
};
