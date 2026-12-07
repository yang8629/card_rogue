// 機關盡出 · factory_ui.js：工廠畫面（左邊畫布上的方格，右邊 HTML 面板）
//   操作送 facDo：單人／房主直接改，隊友送給房主
'use strict';

const facDo = op => (Net.isClient() ? Net.send({ t: 'fop', op }) : facOp(Net.mySlot, op));

const FacUI = {
  on: false, sel: -1, hover: -1, geo: null,

  // 每幀：照 W.mode 開關工廠面板
  sync() {
    const want = W.mode === 'factory' && App.screen === 'fight';
    if (want === this.on) return;
    this.on = want; this.sel = -1;
    $('factory').style.display = want ? 'block' : 'none';
    R.cv.style.cursor = want ? 'default' : 'none';
    Input.clear(); Input.lmb = false;
    if (want) this.refresh();
  },

  // 方格在畫面上的位置
  layout() {
    const G = Fac.G, panelW = 400, left = 120, top = 96;
    const cs = clamp(Math.floor(Math.min((R.w - panelW - left - 40) / G, (R.h - top - 50) / G)), 26, 66);
    const free = R.w - panelW - left - 40 - G * cs;
    return this.geo = { G, cs, x: left + Math.max(0, free / 2), y: top };
  },
  cellAt(mx, my) {
    const g = this.geo;
    if (!g) return -1;
    const cx = Math.floor((mx - g.x) / g.cs), cy = Math.floor((my - g.y) / g.cs);
    return cx >= 0 && cy >= 0 && cx < g.G && cy < g.G ? cy * g.G + cx : -1;
  },

  click(button, mx, my) {
    if (!this.on) return;
    const i = this.cellAt(mx, my);
    if (i < 0) return;
    const c = Fac.cells[i];
    if (button === 2) { if (!c || !c.m) facDo({ k: 'belt', i }); return; }
    if (this.sel >= 0 && Fac.inv[this.sel] && !(c && (c.m || c.belt != null))) { facDo({ k: 'place', i, n: this.sel }); this.sel = -1; return; }
    if (c && c.m) facDo(c.b ? { k: 'repair', i } : { k: 'take', i });
  },

  // ---------- 右邊的面板 ----------
  refresh() {
    if (!this.on) return;
    const me = Net.mySlot, nextW = WAVES[W.wave + 1];
    const mButton = (m, extra, attrs) => { const M = MACHINES[m]; return `<button class="mach" ${attrs}><b style="color:${M.color}">${M.name}</b>${extra || ''}<span>${esc(M.desc(M))}</span></button>`; };
    let h = `<div class="fhead"><b>工廠</b>　零件 <b class="parts">${Fac.parts}</b></div>`;
    h += `<div class="dim">下一場：${nextW ? nextW.name : '—'}${nextW && nextW.boss ? '（王戰中可以按 Q／E／R 超載）' : ''}</div>`;
    const picks = Fac.picks[me];
    if (picks) h += `<h3>獎勵：選一台（放進全隊倉庫）</h3>` + picks.map((m, n) => mButton(m, '', `data-pick="${n}"`)).join('');
    h += `<h3>倉庫（全隊共用，點一下再點格子放下）</h3>`;
    h += Fac.inv.length ? Fac.inv.map((it, n) => `<button class="chip${n === this.sel ? ' on' : ''}${it.b ? ' broken' : ''}" data-inv="${n}" style="border-color:${MACHINES[it.m].color}">${MACHINES[it.m].name}${it.b ? `（壞，修 ${repairCost(it.m)}）` : ''}</button>`).join('') : '<div class="dim">空的</div>';
    h += `<h3>商店</h3>` + Fac.shop.map((m, n) => m ? mButton(m, `<i>${MACHINES[m].cost} 零件</i>`, `data-buy="${n}" ${Fac.parts < MACHINES[m].cost ? 'disabled' : ''}`) : '').join('');
    h += mButton('fuse', `<i>${FC.fuseCost} 零件</i>`, `data-fuse="1" ${Fac.parts < FC.fuseCost ? 'disabled' : ''}`);
    h += `<h3>每條線的效果</h3>`;
    const order = W.players.slice().sort((a, b) => (a.slot === me ? -1 : b.slot === me ? 1 : a.slot - b.slot));
    for (const p of order) {
      h += `<div class="lines"><b style="color:${p.color}">${esc(p.name)}（${CHARS[p.char].name}）</b>`;
      for (const k of LINE_KEYS) h += `<div><span class="k">${KEY_NAME[k]}</span>${esc(lineDesc(p.slot, k))}</div>`;
      h += '</div>';
    }
    h += `<div class="help">左鍵：點倉庫的機器，再點空格放下／點格子上的機器拿回倉庫（燒壞的會花零件修理）<br>右鍵：空格放轉向帶，再按一次換方向，轉一圈拿掉<br>線從你顏色的起點直走，經過的機器都加到那個招上；交叉的格子兩條線都吃得到</div>`;
    const here = W.players.filter(p => !p.gone), ready = !!Fac.ready[me];
    h += `<div class="team">` + here.map(p => `<span style="color:${p.color}">${esc(p.name)} ${Fac.ready[p.slot] ? '✓' : '…'}</span>`).join('　') + `</div>`;
    h += `<button id="facGo" class="${ready ? 'on' : ''}">${here.length > 1 ? (ready ? '取消準備' : '準備好了') : '出發！'}</button>`;
    $('factory').innerHTML = h;
  },

  init() {
    $('factory').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      const d = b.dataset;
      if (d.pick != null) facDo({ k: 'pick', n: +d.pick });
      else if (d.inv != null) { const it = Fac.inv[+d.inv]; if (it && it.b) facDo({ k: 'repair', n: +d.inv }); else { this.sel = this.sel === +d.inv ? -1 : +d.inv; this.refresh(); } }
      else if (d.buy != null) facDo({ k: 'buy', n: +d.buy });
      else if (d.fuse) facDo({ k: 'fuse' });
      else if (b.id === 'facGo') facDo({ k: 'ready', v: !Fac.ready[Net.mySlot] });
    });
    R.cv.addEventListener('mousedown', e => this.click(e.button, e.clientX, e.clientY));
  },
};

// ---------- 畫方格 ----------
function renderFactory(dt) {
  const { ctx } = R, g = FacUI.layout(), G = g.G, cs = g.cs;
  Fx.update(dt);
  ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
  ctx.fillStyle = '#070a16'; ctx.fillRect(0, 0, R.w, R.h);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '900 28px sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText('母艦工廠', 28, 40);
  ctx.font = '14px sans-serif'; ctx.fillStyle = '#9aa4c0'; ctx.fillText('全隊共用：線經過的機器加到那個招上，交叉的格子兩條線都吃得到', 170, 42);
  const hov = FacUI.hover = FacUI.cellAt(Input.mx, Input.my);
  const cx = i => g.x + (i % G + 0.5) * cs, cy = i => g.y + (Math.floor(i / G) + 0.5) * cs;
  // 格子
  for (let i = 0; i < G * G; i++) {
    const x = g.x + (i % G) * cs, y = g.y + Math.floor(i / G) * cs, lines = (Fac.cellLines[i] || []).length;
    ctx.fillStyle = lines > 1 ? '#18203a' : lines ? '#121a30' : '#0c1124';
    ctx.fillRect(x + 1, y + 1, cs - 2, cs - 2);
    if (i === hov) { ctx.strokeStyle = '#ffd84d'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, cs - 4, cs - 4); }
  }
  // 起點
  for (const s of Fac.starts) {
    const p = playerBySlot(s.slot), col = p ? p.color : '#fff', name = p ? CHARS[p.char].name : s.slot + 'P';
    ctx.fillStyle = col; ctx.font = 'bold 12px sans-serif';
    if (s.side === 'L') {
      const y = g.y + (s.at + 0.5) * cs;
      ctx.textAlign = 'right'; ctx.fillText(name, g.x - 14, y - 8); ctx.fillText(KEY_NAME[s.key], g.x - 14, y + 8);
      ctx.beginPath(); ctx.moveTo(g.x - 10, y - 7); ctx.lineTo(g.x - 2, y); ctx.lineTo(g.x - 10, y + 7); ctx.fill();
    } else {
      const x = g.x + (s.at + 0.5) * cs;
      ctx.textAlign = 'center'; ctx.fillText(name, x, g.y - 34); ctx.fillText(KEY_NAME[s.key], x, g.y - 19);
      ctx.beginPath(); ctx.moveTo(x - 7, g.y - 10); ctx.lineTo(x, g.y - 2); ctx.lineTo(x + 7, g.y - 10); ctx.fill();
    }
  }
  // 線（同一格有好幾條線時稍微錯開）
  const ids = Object.keys(Fac.lines);
  ids.forEach((id, n) => {
    const L = Fac.lines[id], p = playerBySlot(L.slot), off = ((n % 5) - 2) * 2.2;
    if (!L.cells.length) return;
    const s = Fac.starts.find(q => q.slot === L.slot && q.key === L.key), ov = W.ov[id] > 0;
    ctx.strokeStyle = p ? p.color : '#fff'; ctx.globalAlpha = 0.75; ctx.lineWidth = ov ? 6 : 3.5; ctx.lineJoin = 'round';
    ctx.beginPath();
    if (s.side === 'L') ctx.moveTo(g.x, cy(L.cells[0]) + off); else ctx.moveTo(cx(L.cells[0]) + off, g.y);
    for (const i of L.cells) ctx.lineTo(cx(i) + off, cy(i) + off);
    const last = L.cells[L.cells.length - 1], c = Fac.cells[last];
    const d = c && c.belt != null ? c.belt : lastDir(L.cells, G, s);
    ctx.lineTo(cx(last) + off + DIRS[d][0] * cs / 2, cy(last) + off + DIRS[d][1] * cs / 2);
    ctx.stroke(); ctx.globalAlpha = 1;
  });
  // 轉向帶、機器
  for (let i = 0; i < G * G; i++) {
    const c = Fac.cells[i];
    if (!c) continue;
    const x = cx(i), y = cy(i);
    if (c.belt != null) {
      ctx.fillStyle = 'rgba(40,52,90,0.9)'; ctx.fillRect(x - cs / 2 + 4, y - cs / 2 + 4, cs - 8, cs - 8);
      ctx.fillStyle = '#9fb4ff'; ctx.font = `bold ${Math.round(cs * 0.5)}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText(DIR_ARROW[c.belt], x, y + 1);
      continue;
    }
    drawMachineTile(ctx, c, x, y, cs * 0.78);
  }
  // 拿著機器：游標所在的空格顯示預覽
  const sel = Fac.inv[FacUI.sel];
  if (sel && hov >= 0 && !Fac.cells[hov]) { ctx.globalAlpha = 0.5; drawMachineTile(ctx, sel, cx(hov), cy(hov), cs * 0.78); ctx.globalAlpha = 1; }
  // 游標說明
  if (hov >= 0) {
    const c = Fac.cells[hov], lines = (Fac.cellLines[hov] || []).map(id => { const L = Fac.lines[id], p = playerBySlot(L.slot); return `${p ? p.name : L.slot + 'P'} ${KEY_NAME[L.key]}`; });
    const rows = [];
    if (c && c.m) { const M = MACHINES[c.m]; rows.push([M.name + (c.b ? `（燒壞了：點一下花 ${repairCost(c.m)} 零件修理）` : ''), M.color]); rows.push([M.desc(M), '#dfe6ff']); }
    else if (c && c.belt != null) rows.push(['轉向帶：線走到這裡改往 ' + DIR_ARROW[c.belt] + '（右鍵換方向）', '#9fb4ff']);
    rows.push([lines.length ? '經過這格的線：' + lines.join('、') + (lines.length > 1 ? '（交叉：大家都吃得到）' : '') : '沒有線經過（右鍵放轉向帶把線拉過來）', '#9aa4c0']);
    ctx.font = '13px sans-serif'; ctx.textAlign = 'left';
    const w = Math.max(...rows.map(r => ctx.measureText(r[0]).width)) + 20, bx = Math.min(Input.mx + 16, R.w - 410 - w), by = Input.my + 18;
    ctx.fillStyle = 'rgba(5,7,15,0.94)'; ctx.fillRect(bx, by, w, rows.length * 20 + 12);
    ctx.strokeStyle = '#2b3a66'; ctx.lineWidth = 1; ctx.strokeRect(bx, by, w, rows.length * 20 + 12);
    rows.forEach(([t, col], k) => { ctx.fillStyle = col; ctx.fillText(t, bx + 10, by + 16 + k * 20); });
  }
}
// 線最後往哪走（畫出格子外那一小段）
function lastDir(cells, G, s) {
  if (cells.length < 2) return s.side === 'L' ? 0 : 1;
  const a = cells[cells.length - 2], b = cells[cells.length - 1], dx = (b % G) - (a % G), dy = Math.floor(b / G) - Math.floor(a / G);
  return DIRS.findIndex(d => d[0] === dx && d[1] === dy);
}
function drawMachineTile(ctx, c, x, y, s) {
  const M = MACHINES[c.m];
  ctx.fillStyle = c.b ? '#1a1a22' : '#0b0f1e'; ctx.strokeStyle = c.b ? '#555a66' : M.color; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(x - s / 2, y - s / 2, s, s, 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = c.b ? '#555a66' : M.color; ctx.textAlign = 'center';
  ctx.font = `bold ${Math.round(s * (M.short.length > 1 ? 0.3 : 0.45))}px sans-serif`; ctx.fillText(M.short, x, y + 1);
  if (c.b) { ctx.strokeStyle = '#ff5470'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - s * 0.3, y - s * 0.3); ctx.lineTo(x + s * 0.3, y + s * 0.3); ctx.moveTo(x + s * 0.3, y - s * 0.3); ctx.lineTo(x - s * 0.3, y + s * 0.3); ctx.stroke(); }
}
