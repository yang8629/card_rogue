// 機關盡出 · factory_ui.js：工廠畫面（左邊畫布上是自己的組裝台：每台子機一格；右邊 HTML 面板）
//   操作送 facDo：單人／房主直接改，隊友送給房主
'use strict';

const facDo = op => (Net.isClient() ? Net.send({ t: 'fop', op }) : facOp(Net.mySlot, op));
// 模組的說明（從表裡的數字產生）
function modDesc(m) {
  if (m.k === 'body') { const B = BODIES[m.id]; return `${B.text(B)}；基本傷害 ${B.dmg}`; }
  if (m.k === 'sens') { const S0 = SENSORS[m.id]; return `你${S0.name}，子機出手${S0.cd ? `（同一台 ${S0.cd} 秒最多一次）` : ''}${S0.solo ? `；${S0.solo}` : ''}`; }
  const P = PAYLOADS[m.id];
  return `每裝一個：${P.text(P.per)}${P.buff ? `（每台 ${DR.buffCd} 秒一次）` : ''}`;
}
const modLabel = m => `${PART_KIND[m.k]}・${modName(m)}`;

const FacUI = {
  on: false, sel: -1, hover: null, geo: null, scrapSel: null,

  // 每幀：照 W.mode 開關工廠面板
  sync() {
    const want = W.mode === 'factory' && App.screen === 'fight';
    if (want === this.on) return;
    this.on = want; this.sel = -1; this.scrapSel = null;
    $('factory').style.display = want ? 'block' : 'none';
    R.cv.style.cursor = want ? 'default' : 'none';
    Input.clear(); Input.lmb = false;
    if (want) this.refresh();
  },

  // 組裝台的位置：每台子機一格（這章還沒開放的也畫出來，鎖著）
  layout() {
    const total = CFG.CHAPTERS[CFG.CHAPTERS.length - 1].drones, panelW = 400, left = 36, top = 96, gap = 16;
    const bw = clamp(Math.floor((R.w - panelW - left - 30 - gap * (total - 1)) / total), 170, 260), bh = 400;
    const bays = [], hits = [];
    for (let d = 0; d < total; d++) {
      const x = left + d * (bw + gap), y = top;
      bays.push({ d, x, y, w: bw, h: bh });
      let yy = y + 120;
      hits.push({ d, part: 'body', i: 0, x: x + 10, y: yy, w: bw - 20, h: 40 }); yy += 66;
      for (let i = 0; i < DR.sens; i++) { hits.push({ d, part: 'sens', i, x: x + 10, y: yy, w: bw - 20, h: 34 }); yy += 38; }
      yy += 24;
      for (let i = 0; i < DR.pay; i++) { hits.push({ d, part: 'pay', i, x: x + 10, y: yy, w: bw - 20, h: 34 }); yy += 38; }
    }
    return this.geo = { bays, hits, top, bw, bh };
  },
  at(mx, my) {
    const g = this.geo;
    if (!g) return null;
    const hit = g.hits.find(r => mx >= r.x && my >= r.y && mx < r.x + r.w && my < r.y + r.h);
    const bay = g.bays.find(r => mx >= r.x && my >= r.y && mx < r.x + r.w && my < r.y + r.h);
    return bay ? { bay, hit } : null;
  },
  held() { const H = Fac.hands[Net.mySlot]; return H && H[this.sel]; },

  click(button, mx, my) {
    if (!this.on || button !== 0) return;
    const h = this.at(mx, my), me = Net.mySlot;
    if (!h) return;
    const m = this.held(), D = Fac.drones[me] || [];
    // 拿著模組：點組裝台就裝上去（機體＝開新的一台）
    if (m) {
      const d = m.k === 'body' ? D.length : h.bay.d;
      if (canInstall(me, m, d) && (m.k === 'body' || h.bay.d < D.length)) { const n = this.sel; this.sel = -1; facDo({ k: 'install', h: n, d }); return; }
    }
    // 點已經裝好的模組：這次裝的拿回來；以前裝的選起來（面板上可以花零件拆下）
    const x = h.hit && modAt(me, h.hit.d, h.hit.part, h.hit.i);
    if (!x) return;
    if (x.v === Fac.visits) { facDo({ k: 'take', d: h.hit.d, part: h.hit.part, i: h.hit.i }); return; }
    const s = this.scrapSel;
    this.scrapSel = s && s.d === h.hit.d && s.part === h.hit.part && s.i === h.hit.i ? null : { d: h.hit.d, part: h.hit.part, i: h.hit.i };
    this.refresh();
  },

  // ---------- 右邊的面板 ----------
  refresh() {
    if (!this.on) return;
    const me = Net.mySlot, H = Fac.hands[me] || [];
    if (this.sel >= H.length) this.sel = -1;
    if (this.sel < 0 && H.length) this.sel = 0;   // 手上有模組就直接拿著第一個
    if (this.scrapSel && !modAt(me, this.scrapSel.d, this.scrapSel.part, this.scrapSel.i)) this.scrapSel = null;
    const C = CFG.CHAPTERS[Fac.ch];
    let h = `<div class="fhead"><b>工廠</b>　<span class="dim">第 ${Fac.ch + 1}／${CFG.CHAPTERS.length} 章（子機最多 ${C.drones} 台）</span>　零件 <b class="parts">${Fac.parts}</b></div>`;
    // 航線：走過的房間＋下一間的選項
    const done = Fac.rooms.length - Fac.chStart;
    h += `<div class="route">` + Array.from({ length: C.rooms + 1 }, (_, i) => { const r = Fac.rooms[Fac.chStart + i], T = r && ROOM_TYPES[r.type]; return `<i class="${i === done ? 'now' : ''}" style="${T ? 'background:' + T.col : i === C.rooms ? 'background:#ff3d7f' : ''}">${i === C.rooms ? '王' : T ? T.name[0] : i + 1}</i>`; }).join('') + '</div>';
    h += `<div class="dim">這章的王：<b style="color:${BOSSES[C.boss].col}">${BOSSES[C.boss].name}</b>（王戰按 Q 機關盡出：所有子機全力發動）</div>`;
    const nx = Fac.next || [];
    if (nx.length && nx[0].boss) h += `<h3>下一場：<b style="color:#ff3d7f">${nx[0].name}（王戰）</b></h3>`;
    else if (nx.length) h += `<h3>下一間房（第 ${done + 1}／${C.rooms} 間，全隊一起選）</h3>` + nx.map((r, n) => { const T = ROOM_TYPES[r.type]; return `<button class="mach room${n === Fac.nextSel ? ' on' : ''}" data-room="${n}"><b style="color:${T.col}">${T.name}</b>${esc(T.desc)}<span>${T.rest ? '' : esc(roomList(r))}</span></button>`; }).join('');
    const E = Fac.event && EVENTS[Fac.event.id];
    if (E) h += `<h3 style="color:#d090ff">事件：${E.name}</h3><div class="dim">${E.text}</div>` + E.opts.map((o, n) => `<button class="mach ev${Fac.event.done === n ? ' on' : ''}" data-ev="${n}" ${Fac.event.done >= 0 || Fac.parts < (o.cost || 0) ? 'disabled' : ''}>${esc(o.text)}</button>`).join('') + (Fac.event.done < 0 ? '<div class="dim">全隊一起選一個（誰點都算）</div>' : '');
    if (Fac.shop) h += `<h3 style="color:#ffd84d">商店（全隊共用零件，買的模組進你手上）</h3>` + Fac.shop.map((it, n) => it ? `<button class="mach" data-buy="${n}" ${Fac.parts < it.cost ? 'disabled' : ''}><b style="color:${it.kind === 'mod' ? modCol(it.m) : '#6bff8f'}">${it.kind === 'mod' ? modLabel(it.m) : shopText(it)}</b><i>${it.cost} 零件</i>${it.kind === 'mod' ? `<span>${esc(modDesc(it.m))}</span>` : ''}</button>` : '').join('');
    if (this.scrapSel) { const x = modAt(me, this.scrapSel.d, this.scrapSel.part, this.scrapSel.i); h += `<button class="mach" data-scrap="1" ${Fac.parts < FC.scrap ? 'disabled' : ''}><b style="color:#ff8098">拆下「${modName(x)}」放回手上</b><i>${FC.scrap} 零件</i><span>${this.scrapSel.part === 'body' ? '拆機體＝整台拆掉，上面的模組全部回到手上' : '拆下來之後可以裝到別台'}</span></button>`; }
    const offers = Fac.offers[me];
    if (offers) h += `<h3>獎勵：選一個模組（這次還能選 ${Fac.left[me]} 個）</h3>` + offers.map((m, n) => `<button class="mach" data-pick="${n}"><b style="color:${modCol(m)}">${modLabel(m)}</b><span>${esc(modDesc(m))}</span></button>`).join('');
    h += `<h3>手上的模組（點一下拿起來，再點左邊的組裝台裝上去）</h3>`;
    h += H.length ? H.map((m, n) => `<div class="hand"><button class="chip${n === this.sel ? ' on' : ''}" data-hand="${n}"><b style="color:${modCol(m)}">${modLabel(m)}</b>${canInstallAny(me, m) ? '' : '（裝不上）'}</button><button class="toss" data-toss="${n}">丟掉</button></div>`).join('') : '<div class="dim">沒有</div>';
    // 隊友的子機
    for (const p of W.players) {
      if (p.slot === me) continue;
      const D = (Fac.drones[p.slot] || []).filter(droneReady);
      h += `<h3 style="color:${p.color}">${esc(p.name)}（${CHARS[p.char].name}）的子機</h3><div class="lines">` + (D.length ? D.map(dr => `<div>${esc(droneText(dr))}</div>`).join('') : '<div class="dim">還沒有能動的子機</div>') + '</div>';
    }
    h += `<div class="help">一台子機＝機體（怎麼動）＋感應器（你做什麼動作時出手）＋酬載（放出什麼）<br>同樣的酬載裝越多越強；感應器最多 ${DR.sens} 個、酬載最多 ${DR.pay} 個<br>這次裝的可以點一下拿回來；以前裝的要花零件拆下${Fac.order.length > 1 ? '<br>「隊友用右鍵時」的感應器：隊友出右鍵，你的子機就出手' : ''}</div>`;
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
      else if (d.scrap) { const s = this.scrapSel; this.scrapSel = null; facDo(Object.assign({ k: 'scrap' }, s)); }
      else if (d.hand != null) { this.sel = +d.hand; this.refresh(); }
      else if (d.toss != null) { this.sel = -1; facDo({ k: 'toss', h: +d.toss }); }
      else if (b.id === 'facGo') facDo({ k: 'ready', v: !Fac.ready[Net.mySlot] });
    });
    R.cv.addEventListener('mousedown', e => this.click(e.button, e.clientX, e.clientY));
  },
};

// ---------- 畫工廠 ----------
// 文字自動換行
function wrapText(ctx, text, x, y, w, lh) {
  let line = '';
  for (const ch of text) {
    if (ctx.measureText(line + ch).width > w && line) { ctx.fillText(line, x, y); y += lh; line = ch; } else line += ch;
  }
  if (line) ctx.fillText(line, x, y);
  return y + lh;
}
function renderFactory(dt) {
  const { ctx } = R, g = FacUI.layout(), me = Net.mySlot, D = Fac.drones[me] || [], m = FacUI.held();
  Fx.update(dt);
  ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
  ctx.fillStyle = '#070a16'; ctx.fillRect(0, 0, R.w, R.h);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '900 28px sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText('母艦工廠・子機產線', 28, 40);
  ctx.font = '14px sans-serif'; ctx.fillStyle = '#9aa4c0'; ctx.fillText('用模組組子機：機體決定怎麼動、感應器決定你做什麼時出手、酬載決定放出什麼', 30, 72);
  const hov = FacUI.hover = FacUI.at(Input.mx, Input.my);
  for (const bay of g.bays) {
    const { d, x, y, w, h } = bay, dr = D[d], locked = d >= Fac.maxDrones(), isNew = !dr && d === D.length && !locked;
    const ok = m && !locked && (m.k === 'body' ? isNew : dr && canInstall(me, m, d));
    ctx.fillStyle = locked ? '#080b16' : '#0d1328'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = ok ? '#6bff8f' : dr ? '#3a4a7a' : '#1e2848'; ctx.lineWidth = ok ? 3 : 1.5;
    if (ok) ctx.setLineDash([6, 4]);
    ctx.strokeRect(x, y, w, h); ctx.setLineDash([]);
    ctx.textAlign = 'center'; ctx.font = 'bold 15px sans-serif';
    if (locked) { ctx.fillStyle = '#3a4466'; ctx.fillText(`第 ${d + 1} 台`, x + w / 2, y + 24); ctx.font = '13px sans-serif'; ctx.fillText(`第 ${CFG.CHAPTERS.findIndex(c => c.drones > d) + 1} 章開放`, x + w / 2, y + h / 2); continue; }
    const st = !dr ? '空的' : !dr.sens.length ? '缺感應器' : !dr.pay.length ? '缺酬載' : '可以出動';
    ctx.fillStyle = '#dfe6ff'; ctx.fillText(`第 ${d + 1} 台`, x + w / 2, y + 22);
    ctx.font = '12px sans-serif'; ctx.fillStyle = droneReady(dr) ? '#6bff8f' : '#ffb14a'; ctx.fillText(st, x + w / 2, y + 42);
    // 子機的樣子
    if (dr) {
      const c = payCount(dr), main = Object.keys(c).sort((a, b) => c[b] - c[a])[0];
      ctx.save(); ctx.translate(x + w / 2, y + 82); ctx.scale(2.4, 2.4);
      drawDrone(ctx, { id: 'fac' + d, body: dr.body.id, main: main || 'armor', x: 0, y: 0, a: -Math.PI / 2 + (dr.body.id === 'wall' ? Math.PI / 2 : 0), slot: -1 }, 0);
      ctx.restore();
    } else if (isNew) { ctx.font = '13px sans-serif'; ctx.fillStyle = '#7d88a8'; ctx.fillText('放一個機體開一台新的', x + w / 2, y + 82); }
    // 模組格
    ctx.textAlign = 'left'; ctx.font = '12px sans-serif'; ctx.fillStyle = '#7d88a8';
    const rows = g.hits.filter(r => r.d === d);
    ctx.fillText('機體', x + 12, rows[0].y - 10);
    ctx.fillText(`感應器（最多 ${DR.sens}）`, x + 12, rows[1].y - 10);
    ctx.fillText(`酬載（最多 ${DR.pay}，同樣的越多越強）`, x + 12, rows[1 + DR.sens].y - 10);
    for (const r of rows) {
      const x2 = modAt(me, r.d, r.part, r.i), sel = FacUI.scrapSel && FacUI.scrapSel.d === r.d && FacUI.scrapSel.part === r.part && FacUI.scrapSel.i === r.i;
      ctx.fillStyle = x2 ? '#16203c' : '#0a0f20'; ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = sel ? '#ff5470' : hov && hov.hit === r ? '#9fb4ff' : '#1e2848'; ctx.lineWidth = sel ? 2.5 : 1; ctx.strokeRect(r.x, r.y, r.w, r.h);
      if (!x2) continue;
      ctx.fillStyle = modCol(x2); ctx.fillRect(r.x, r.y, 5, r.h);
      ctx.font = 'bold 14px sans-serif'; ctx.fillStyle = '#e8eeff'; ctx.fillText(modName(x2), r.x + 14, r.y + r.h / 2);
      if (x2.v === Fac.visits) { ctx.font = '11px sans-serif'; ctx.fillStyle = '#7d88a8'; ctx.textAlign = 'right'; ctx.fillText('點一下拿回', r.x + r.w - 8, r.y + r.h / 2); ctx.textAlign = 'left'; }
    }
    if (droneReady(dr)) { ctx.font = '12px sans-serif'; ctx.fillStyle = '#cfe0ff'; wrapText(ctx, droneText(dr), x + 10, y + h + 18, w - 20, 16); }
  }
  // 下方提示
  ctx.textAlign = 'left'; ctx.font = '14px sans-serif'; ctx.fillStyle = '#7d88a8';
  const by = g.top + g.bh + 110;
  ctx.fillText(m ? `拿著：${modLabel(m)}　點綠色虛線的組裝台裝上去` : Fac.offers[me] ? '從右邊選一個模組' : (Fac.hands[me] || []).length ? '點右邊手上的模組拿起來' : '組好了就按右下角的按鈕出發', 36, Math.min(by, R.h - 24));
  // 游標說明
  const tip = hov && hov.hit && modAt(me, hov.hit.d, hov.hit.part, hov.hit.i);
  if (tip) {
    ctx.font = '13px sans-serif';
    const t = `${modLabel(tip)}：${modDesc(tip)}`, w = Math.min(380, ctx.measureText(t).width + 20), bx = Math.min(Input.mx + 16, R.w - 410 - w), by2 = Input.my + 18;
    ctx.fillStyle = 'rgba(5,7,15,0.94)'; ctx.fillRect(bx, by2, w, Math.ceil(ctx.measureText(t).width / (w - 20) + 0.5) * 18 + 12);
    ctx.fillStyle = '#dfe6ff'; wrapText(ctx, t, bx + 10, by2 + 15, w - 20, 18);
  }
}
