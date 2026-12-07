// 機關盡出 · factory_ui.js：工廠畫面（左邊畫布上大家的 5×5 工廠，右邊 HTML 面板）
//   操作送 facDo：單人／房主直接改，隊友送給房主
'use strict';

const facDo = op => (Net.isClient() ? Net.send({ t: 'fop', op }) : facOp(Net.mySlot, op));
const tileHtml = t => `<span class="tile">${t.c.map((c, h) => `<i style="background:${COLORS[c].col}">${t.s[h] ? '★' : ''}</i>`).join('')}</span>`;
const tileName = t => t.c.map((c, h) => COLORS[c].name + (t.s[h] ? '★' : '')).join('＋');

const FacUI = {
  on: false, sel: -1, dir: 0, hover: null, geo: null, scrapSel: -1,

  // 每幀：照 W.mode 開關工廠面板
  sync() {
    const want = W.mode === 'factory' && App.screen === 'fight';
    if (want === this.on) return;
    this.on = want; this.sel = -1; this.dir = 0; this.scrapSel = -1;
    $('factory').style.display = want ? 'block' : 'none';
    R.cv.style.cursor = want ? 'default' : 'none';
    Input.clear(); Input.lmb = false;
    if (want) this.refresh();
  },

  // 每塊工廠在畫面上的位置（並排，中間留一點縫，邊界相連的同色會畫一座橋）
  layout() {
    const n = Fac.order.length, panelW = 400, left = 40, top = 120, gap = 14;
    const cs = clamp(Math.floor(Math.min((R.w - panelW - left - 40 - gap * (n - 1)) / (n * FN), (R.h - top - 110) / FN)), 30, 84);
    const bw = FN * cs, total = n * bw + gap * (n - 1), x0 = left + Math.max(0, (R.w - panelW - left - 40 - total) / 2);
    return this.geo = { n, cs, gap, bw, top, xs: Fac.order.map((s, k) => x0 + k * (bw + gap)) };
  },
  cellAt(mx, my) {
    const g = this.geo;
    if (!g) return null;
    for (let k = 0; k < g.n; k++) {
      const cx = Math.floor((mx - g.xs[k]) / g.cs), cy = Math.floor((my - g.top) / g.cs);
      if (cx >= 0 && cy >= 0 && cx < FN && cy < FN) return { k, slot: Fac.order[k], i: cy * FN + cx };
    }
    return null;
  },
  held() { const H = Fac.hands[Net.mySlot]; return H && H[this.sel]; },

  click(button, mx, my) {
    if (!this.on) return;
    if (button === 2) { this.dir = (this.dir + 1) % 4; return; }   // 右鍵：旋轉
    const h = this.cellAt(mx, my), me = Net.mySlot;
    if (!h || h.slot !== me) return;
    const t = this.held(), c = Fac.boards[me][h.i];
    if (t && canPlace(me, t, h.i, this.dir)) { const n = this.sel; this.sel = -1; facDo({ k: 'place', h: n, i: h.i, d: this.dir }); return; }
    if (c && !c.core && c.v === Fac.visits) { facDo({ k: 'take', i: h.i }); return; }
    // 以前放的板塊：點一下選起來，面板上可以花零件拆掉
    if (c && !c.core) { this.scrapSel = this.scrapSel === h.i ? -1 : h.i; this.refresh(); }
  },

  // ---------- 右邊的面板 ----------
  refresh() {
    if (!this.on) return;
    const me = Net.mySlot, H = Fac.hands[me] || [];
    if (this.sel >= H.length) this.sel = -1;
    if (this.sel < 0 && H.length) this.sel = H.length - 1;   // 手上有板塊就直接拿著
    if (this.scrapSel >= 0 && !(Fac.boards[me] || [])[this.scrapSel]) this.scrapSel = -1;
    const C = CFG.CHAPTERS[Fac.ch], side = Fac.open * 2 + 1;
    let h = `<div class="fhead"><b>工廠</b>　<span class="dim">第 ${Fac.ch + 1}／${CFG.CHAPTERS.length} 章（${side}×${side}）</span>　零件 <b class="parts">${Fac.parts}</b></div>`;
    // 航線：走過的房間＋下一間的選項
    const done = Fac.rooms.length - Fac.chStart;
    h += `<div class="route">` + Array.from({ length: C.rooms + 1 }, (_, i) => { const r = Fac.rooms[Fac.chStart + i], T = r && ROOM_TYPES[r.type]; return `<i class="${i === done ? 'now' : ''}" style="${T ? 'background:' + T.col : i === C.rooms ? 'background:#ff3d7f' : ''}">${i === C.rooms ? '王' : T ? T.name[0] : i + 1}</i>`; }).join('') + '</div>';
    h += `<div class="dim">這章的王：<b style="color:${BOSSES[C.boss].col}">${BOSSES[C.boss].name}</b>（王戰按 Q 機關盡出：整座工廠一次放出去）</div>`;
    const nx = Fac.next || [];
    if (nx.length && nx[0].boss) h += `<h3>下一場：<b style="color:#ff3d7f">${nx[0].name}（王戰）</b></h3>`;
    else if (nx.length) h += `<h3>下一間房（第 ${done + 1}／${C.rooms} 間，全隊一起選）</h3>` + nx.map((r, n) => { const T = ROOM_TYPES[r.type]; return `<button class="mach room${n === Fac.nextSel ? ' on' : ''}" data-room="${n}"><b style="color:${T.col}">${T.name}</b>${esc(T.desc)}<span>${T.rest ? '' : esc(roomList(r))}</span></button>`; }).join('');
    const E = Fac.event && EVENTS[Fac.event.id];
    if (E) h += `<h3 style="color:#d090ff">事件：${E.name}</h3><div class="dim">${E.text}</div>` + E.opts.map((o, n) => `<button class="mach ev${Fac.event.done === n ? ' on' : ''}" data-ev="${n}" ${Fac.event.done >= 0 || Fac.parts < (o.cost || 0) ? 'disabled' : ''}>${esc(o.text)}</button>`).join('') + (Fac.event.done < 0 ? '<div class="dim">全隊一起選一個（誰點都算）</div>' : '');
    if (Fac.shop) h += `<h3 style="color:#ffd84d">商店（全隊共用零件，買的板塊進你手上）</h3>` + Fac.shop.map((it, n) => it ? `<button class="mach" data-buy="${n}" ${Fac.parts < it.cost ? 'disabled' : ''}>${it.kind === 'tile' ? tileHtml(it.t) + '<b>' + tileName(it.t) + '</b>' : '<b>' + shopText(it) + '</b>'}<i>${it.cost} 零件</i></button>` : '').join('');
    if (this.scrapSel >= 0) h += `<button class="mach" data-scrap="1" ${Fac.parts < FC.scrap ? 'disabled' : ''}><b style="color:#ff8098">拆掉選起來的板塊</b><i>${FC.scrap} 零件</i><span>板塊會不見；拆掉後可以放別的</span></button>`;
    const offers = Fac.offers[me];
    if (offers) h += `<h3>獎勵：選一塊（這次還能選 ${Fac.left[me]} 塊）</h3>` + offers.map((t, n) => `<button class="mach" data-pick="${n}">${tileHtml(t)}<b>${tileName(t)}</b></button>`).join('');
    h += `<h3>手上的板塊（點一下拿起來）</h3>`;
    h += H.length ? H.map((t, n) => `<div class="hand"><button class="chip${n === this.sel ? ' on' : ''}" data-hand="${n}">${tileHtml(t)} ${tileName(t)}${canPlaceAny(me, t) ? '' : '（放不下）'}</button><button class="toss" data-toss="${n}">丟掉</button></div>`).join('') : '<div class="dim">沒有</div>';
    const order = W.players.slice().sort((a, b) => (a.slot === me ? -1 : b.slot === me ? 1 : a.slot - b.slot));
    for (const p of order) {
      const L = facDesc(p.slot);
      h += `<h3 style="color:${p.color}">${p.slot === me ? '你' : esc(p.name)}（${CHARS[p.char].name}）的效果</h3><div class="lines">`;
      h += L.length ? L.map(({ k, f, text }) => `<div><b style="color:${COLORS[k].col}">${COLORS[k].name}・${COLORS[k].st}</b> ${f.n} 格 × ${f.stars}★ = <b>${f.score}</b> 分：${esc(text)}</div>`).join('') : '<div class="dim">還沒有效果（區塊裡要有星星才有分數）</div>';
      h += '</div>';
    }
    // 招式變化：同色區塊滿幾格解鎖
    h += `<h3>你的招式變化（同色區塊滿 ${FC.unlock[0]}／${FC.unlock[1]} 格解鎖，跨工廠的格子也算）</h3><div class="lines">`;
    h += unlockList(me).map(({ c, U, tier, size }) => `<div class="ul${tier ? ' on' : ''}"><b style="color:${COLORS[c].col}">${COLORS[c].name} ${size}/${FC.unlock[tier >= 1 ? 1 : 0]}</b> <b>${U.name}${tier > 1 ? ' II' : ''}</b>${tier ? ' ✓' : ''}：${esc(unlockText(U, tier || 1))}${tier === 1 ? `（滿 ${FC.unlock[1]} 格：${esc(U.text(U.vals[1], U))}）` : ''}</div>`).join('') + '</div>';
    h += `<h3>分數怎麼換成效果</h3><div class="lines">` + COLOR_KEYS.map(k => `<div><b style="color:${COLORS[k].col}">${COLORS[k].name}＝${COLORS[k].st}</b>：${colorRule(k)}</div>`).join('') + '</div>';
    h += `<div class="help">每種顏色只算碰到你工廠的最大同色區塊：格數 × 你工廠裡的星星數＝分數<br>新板塊要貼著核心，或至少一格貼著同色的格子<br>左鍵：放下／點這次放的板塊拿回來／點以前放的板塊可以花零件拆掉　右鍵或 R：旋轉${Fac.order.length > 1 ? '<br>工廠邊界相連的同色區塊，格數兩邊都算，星星各算各的' + (Fac.order.length >= 3 ? '（最右邊接回最左邊）' : '') : ''}</div>`;
    const here = W.players.filter(p => !p.gone), ready = !!Fac.ready[me];
    h += `<div class="go"><div class="team">` + here.map(p => `<span style="color:${p.color}">${esc(p.name)} ${Fac.ready[p.slot] ? '✓' : '…'}</span>`).join('　') + `</div>`;
    h += `<button id="facGo" class="${ready ? 'on' : ''}">${here.length > 1 ? (ready ? '取消準備' : '準備好了') : '出發！'}</button></div>`;
    $('factory').innerHTML = h;
  },

  init() {
    $('factory').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      const d = b.dataset;
      if (d.pick != null) { this.sel = -1; facDo({ k: 'pick', n: +d.pick }); }
      else if (d.room != null) facDo({ k: 'room', n: +d.room });
      else if (d.buy != null) facDo({ k: 'buy', n: +d.buy });
      else if (d.ev != null) facDo({ k: 'event', n: +d.ev });
      else if (d.scrap) { const i = this.scrapSel; this.scrapSel = -1; facDo({ k: 'scrap', i }); }
      else if (d.hand != null) { this.sel = +d.hand; this.refresh(); }
      else if (d.toss != null) { this.sel = -1; facDo({ k: 'toss', h: +d.toss }); }
      else if (b.id === 'facGo') facDo({ k: 'ready', v: !Fac.ready[Net.mySlot] });
    });
    R.cv.addEventListener('mousedown', e => this.click(e.button, e.clientX, e.clientY));
    addEventListener('keydown', e => { if (this.on && e.key.toLowerCase() === 'r') this.dir = (this.dir + 1) % 4; });
  },
};

// ---------- 畫工廠 ----------
function renderFactory(dt) {
  const { ctx } = R, g = FacUI.layout(), cs = g.cs, me = Net.mySlot;
  Fx.update(dt);
  ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
  ctx.fillStyle = '#070a16'; ctx.fillRect(0, 0, R.w, R.h);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '900 28px sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText('母艦工廠', 28, 40);
  ctx.font = '14px sans-serif'; ctx.fillStyle = '#9aa4c0'; ctx.fillText('同色區塊越大、星星越多，攻擊帶的狀態越強（格數 × 星星＝分數）；區塊夠大會解鎖招式變化', 170, 42);
  const hov = FacUI.hover = FacUI.cellAt(Input.mx, Input.my);
  const px = (k, i) => g.xs[k] + (i % FN) * cs, py = i => g.top + Math.floor(i / FN) * cs;
  const hovR = hov ? Fac.regionAt[hov.k + ':' + hov.i] : undefined, hovRegion = hovR != null ? Fac.regions[hovR] : null;

  // 邊界的橋：隔壁工廠邊上同色的格子
  const lo = Fac.lo(), hi = Fac.hi();
  for (let k = 0; k + 1 < g.n; k++) for (let y = lo; y <= hi; y++) {
    const a = Fac.cellAt(k, y * FN + hi), b = Fac.cellAt(k + 1, y * FN + lo);
    if (a && b && a.c && a.c === b.c) { ctx.fillStyle = COLORS[a.c].col; ctx.globalAlpha = 0.7; ctx.fillRect(g.xs[k] + g.bw - 3, g.top + y * cs + cs * 0.3, g.gap + 6, cs * 0.4); ctx.globalAlpha = 1; }
  }
  for (let k = 0; k < g.n; k++) {
    const slot = Fac.order[k], p = playerBySlot(slot), b = Fac.boards[slot], mine = slot === me, x0 = g.xs[k];
    // 名字
    ctx.textAlign = 'center'; ctx.font = 'bold 15px sans-serif'; ctx.fillStyle = p ? p.color : '#fff';
    ctx.fillText(`${mine ? '你' : p ? p.name : slot + 'P'}（${p ? CHARS[p.char].name : ''}）`, x0 + g.bw / 2, g.top - 16);
    ctx.strokeStyle = p ? p.color : '#fff'; ctx.lineWidth = mine ? 3 : 1.5; ctx.globalAlpha = mine ? 1 : 0.6;
    ctx.strokeRect(x0 - 3, g.top - 3, g.bw + 6, g.bw + 6); ctx.globalAlpha = 1;
    for (let i = 0; i < FN * FN; i++) {
      const c = b[i], x = px(k, i), y = py(i);
      if (!Fac.isOpen(i)) { ctx.fillStyle = '#080b16'; ctx.fillRect(x + 1, y + 1, cs - 2, cs - 2); ctx.strokeStyle = '#141a2c'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + 4, y + cs - 4); ctx.lineTo(x + cs - 4, y + 4); ctx.stroke(); continue; }
      ctx.fillStyle = '#0d1328'; ctx.fillRect(x + 1, y + 1, cs - 2, cs - 2);
      if (!c) continue;
      if (c.core) {
        ctx.fillStyle = p ? p.color : '#fff'; ctx.beginPath(); ctx.arc(x + cs / 2, y + cs / 2, cs * 0.32, 0, 7); ctx.fill();
        ctx.fillStyle = '#070a16'; ctx.font = `bold ${Math.round(cs * 0.22)}px sans-serif`; ctx.fillText('核心', x + cs / 2, y + cs / 2 + 1);
        continue;
      }
      drawTileCell(ctx, c, x, y, cs);
      if (mine && FacUI.scrapSel >= 0 && b[FacUI.scrapSel] && b[FacUI.scrapSel].t === c.t) { ctx.strokeStyle = '#ff5470'; ctx.lineWidth = 3; ctx.strokeRect(x + 3, y + 3, cs - 6, cs - 6); }
      if (mine && c.v === Fac.visits) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + cs - 7, y + 7, 2.5, 0, 7); ctx.fill(); }   // 這次放的：可以拿回來
    }
  }
  // 游標指著的區塊：整塊框起來（跨工廠也是）
  if (hovRegion) {
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    for (const [k, i] of hovRegion.cells) ctx.strokeRect(px(k, i) + 3, py(i) + 3, cs - 6, cs - 6);
  }
  // 拿著的板塊：自己的工廠上標出能放的格子、游標處預覽
  const t = FacUI.held(), mk = Fac.order.indexOf(me);
  if (t && mk >= 0) {
    for (let i = 0; i < FN * FN; i++) if (canPlace(me, t, i, FacUI.dir)) { ctx.strokeStyle = 'rgba(107,255,143,0.45)'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]); ctx.strokeRect(px(mk, i) + 4, py(i) + 4, cs - 8, cs - 8); ctx.setLineDash([]); }
    if (hov && hov.slot === me) {
      const j = tileSecond(hov.i, FacUI.dir), ok = canPlace(me, t, hov.i, FacUI.dir);
      ctx.globalAlpha = 0.6;
      drawTileCell(ctx, { c: t.c[0], s: t.s[0], h: 0, d: FacUI.dir }, px(mk, hov.i), py(hov.i), cs);
      if (j >= 0) drawTileCell(ctx, { c: t.c[1], s: t.s[1], h: 1, d: FacUI.dir }, px(mk, j), py(j), cs);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = ok ? '#6bff8f' : '#ff5470'; ctx.lineWidth = 3;
      const xs = [hov.i, j].filter(q => q >= 0);
      const x1 = Math.min(...xs.map(q => px(mk, q))), y1 = Math.min(...xs.map(py)), x2 = Math.max(...xs.map(q => px(mk, q))) + cs, y2 = Math.max(...xs.map(py)) + cs;
      ctx.strokeRect(x1 + 1, y1 + 1, x2 - x1 - 2, y2 - y1 - 2);
    }
  }
  // 下方提示
  ctx.textAlign = 'left'; ctx.font = '14px sans-serif'; ctx.fillStyle = '#7d88a8';
  const by = g.top + g.bw + 30;
  ctx.fillText(t ? `拿著：${tileName(t)}　左鍵放下　右鍵或 R 旋轉（虛線格＝能放的位置）` : Fac.offers[me] ? '從右邊選一塊獎勵' : (Fac.hands[me] || []).length ? '點右邊手上的板塊拿起來' : '放好了就按右下角的按鈕出發', g.xs[0], by);
  if (g.n >= 3) ctx.fillText('最右邊的工廠接回最左邊（邊界相連的同色區塊兩邊都算）', g.xs[0], by + 22);
  // 游標說明
  if (hovRegion) {
    const names = [...hovRegion.slots].map(s => (s === me ? '你' : (playerBySlot(s) || {}).name || s + 'P'));
    const myS = hovRegion.starsBy[me] || 0;
    const rows = [[`${COLORS[hovRegion.c].name}色區塊（${COLORS[hovRegion.c].st}）：${hovRegion.cells.length} 格` + (hovRegion.slots.has(me) ? ` × 你的 ${myS}★ = ${hovRegion.cells.length * myS} 分` : ''), COLORS[hovRegion.c].col]];
    if (names.length > 1) rows.push([`跨工廠相連：${names.join('、')} 都算這 ${hovRegion.cells.length} 格（星星各算各的）`, '#dfe6ff']);
    const mineF = Fac.fx[me] && Fac.fx[me][hovRegion.c];
    if (hovRegion.slots.has(me)) rows.push([mineF && mineF.rid === hovR ? '這是你最大的' + COLORS[hovRegion.c].name + '色區塊（有算分）' : '你有更大的' + COLORS[hovRegion.c].name + '色區塊，這塊不算', '#9aa4c0']);
    ctx.font = '13px sans-serif';
    const w = Math.max(...rows.map(r => ctx.measureText(r[0]).width)) + 20, bx = Math.min(Input.mx + 16, R.w - 410 - w), by2 = Input.my + 18;
    ctx.fillStyle = 'rgba(5,7,15,0.94)'; ctx.fillRect(bx, by2, w, rows.length * 20 + 12);
    ctx.strokeStyle = '#2b3a66'; ctx.lineWidth = 1; ctx.strokeRect(bx, by2, w, rows.length * 20 + 12);
    rows.forEach(([tx, col], k) => { ctx.fillStyle = col; ctx.fillText(tx, bx + 10, by2 + 16 + k * 20); });
  }
}
// 板塊的一格：同一塊的兩格中間連起來
function drawTileCell(ctx, c, x, y, cs) {
  const col = COLORS[c.c].col, m = 4;
  ctx.fillStyle = col; ctx.globalAlpha *= 0.85;
  ctx.fillRect(x + m, y + m, cs - 2 * m, cs - 2 * m);
  if (c.d != null) {   // 往另一半的方向補滿縫
    const d = c.h === 0 ? c.d : (c.d + 2) % 4, [dx, dy] = DIRS[d];
    if (dx > 0) ctx.fillRect(x + cs - m, y + m, m, cs - 2 * m);
    if (dx < 0) ctx.fillRect(x, y + m, m, cs - 2 * m);
    if (dy > 0) ctx.fillRect(x + m, y + cs - m, cs - 2 * m, m);
    if (dy < 0) ctx.fillRect(x + m, y, cs - 2 * m, m);
  }
  ctx.globalAlpha /= 0.85;
  if (c.s) { ctx.fillStyle = '#1a1206'; ctx.textAlign = 'center'; ctx.font = `bold ${Math.round(cs * 0.45)}px sans-serif`; ctx.fillText('★', x + cs / 2, y + cs / 2 + 1); }
}
