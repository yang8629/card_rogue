// 機關盡出 · factory_ui.js：工廠畫面（左邊畫布：自己這局的打法——型、招式、加成；右邊 HTML 面板：選卡、航線、商店、事件）
//   操作送 facDo：單人／房主直接改，隊友送給房主
'use strict';

const facDo = op => (Net.isClient() ? Net.send({ t: 'fop', op }) : facOp(Net.mySlot, op));

const FacUI = {
  on: false,

  // 每幀：照 W.mode 開關工廠面板
  sync() {
    const want = W.mode === 'factory' && App.screen === 'fight';
    if (want === this.on) return;
    this.on = want;
    $('factory').style.display = want ? 'block' : 'none';
    R.cv.style.cursor = want ? 'default' : 'none';
    Input.clear(); Input.lmb = false;
    if (want) this.refresh();
  },

  // ---------- 右邊的面板 ----------
  refresh() {
    if (!this.on) return;
    const me = Net.mySlot, C = CFG.CHAPTERS[Fac.ch], ch = Fac.chars[me] || 'blade';
    const card = (c, attr, extra = '') => `<button class="mach card" ${attr} style="border-left-color:${cardCol(c)}"><small>${CARD_KIND[c.k]}</small><b style="color:${cardCol(c)}">${esc(cardName(c, ch))}</b>${extra}<span>${esc(cardText(c, me))}</span></button>`;
    let h = `<div class="fhead"><b>工廠</b>　<span class="dim">第 ${Fac.ch + 1}／${CFG.CHAPTERS.length} 章</span>　零件 <b class="parts">${Fac.parts}</b></div>`;
    // 航線：走過的房間＋下一間的選項
    const done = Fac.rooms.length - Fac.chStart;
    h += `<div class="route">` + Array.from({ length: C.rooms + 1 }, (_, i) => { const r = Fac.rooms[Fac.chStart + i], T = r && ROOM_TYPES[r.type]; return `<i class="${i === done ? 'now' : ''}" style="${T ? 'background:' + T.col : i === C.rooms ? 'background:#ff3d7f' : ''}">${i === C.rooms ? '王' : T ? T.name[0] : i + 1}</i>`; }).join('') + '</div>';
    const BB = BOSSES[C.boss];
    h += `<div class="dim">這章的王：<b style="color:${BB.col}">${BB.name}</b>（${bossTypeText(BB)}）</div>`;
    const nx = Fac.next || [];
    if (nx.length && nx[0].boss) h += `<h3>下一場：<b style="color:#ff3d7f">${nx[0].name}（王戰）</b></h3>`;
    else if (nx.length) h += `<h3>下一間房（第 ${done + 1}／${C.rooms} 間，全隊一起選）</h3>` + nx.map((r, n) => { const T = ROOM_TYPES[r.type]; return `<button class="mach room${n === Fac.nextSel ? ' on' : ''}" data-room="${n}"><b style="color:${T.col}">${T.name}</b>${esc(T.desc)}<span>${T.rest ? '' : esc(roomList(r))}</span></button>`; }).join('');
    const E = Fac.event && EVENTS[Fac.event.id];
    if (E) h += `<h3 style="color:#d090ff">事件：${E.name}</h3><div class="dim">${E.text}</div>` + E.opts.map((o, n) => `<button class="mach ev${Fac.event.done === n ? ' on' : ''}" data-ev="${n}" ${Fac.event.done >= 0 || Fac.parts < (o.cost || 0) ? 'disabled' : ''}>${esc(o.text)}</button>`).join('') + (Fac.event.done < 0 ? '<div class="dim">全隊一起選一個（誰點都算）</div>' : '');
    if (Fac.shop) h += `<h3 style="color:#ffd84d">商店（全隊共用零件，買的卡給自己）</h3>` + Fac.shop.map((it, n) => !it ? '' : it.kind === 'card'
      ? card(it.c, `data-buy="${n}" ${Fac.parts < it.cost ? 'disabled' : ''}`, `<i>${it.cost} 零件</i>`)
      : `<button class="mach" data-buy="${n}" ${Fac.parts < it.cost ? 'disabled' : ''}><b style="color:#6bff8f">全隊回 ${Math.round(FC.shop.healPct * 100)}% 血</b><i>${it.cost} 零件</i></button>`).join('');
    const offers = Fac.offers[me];
    if (offers) {
      h += `<h3>${Fac.first[me] ? '選你這局的起始的型' : `獎勵：選一張（這次還能選 ${Fac.left[me]} 張）`}</h3>` + offers.map((c, n) => card(c, `data-pick="${n}"`)).join('');
      if (!Fac.first[me]) h += `<button class="reroll" data-reroll="1" ${Fac.parts < FC.reroll ? 'disabled' : ''}>重抽（${FC.reroll} 零件）</button>`;
    }
    // 隊友的打法
    for (const p of W.players) {
      if (p.slot === me) continue;
      const B = build(p.slot), tr = TYPE_IDS.filter(t => lvOf(B, t) > 0);
      h += `<h3 style="color:${p.color}">${esc(p.name)}（${CHARS[p.char].name}）</h3><div class="lines">${tr.length ? tr.map(t => `<span style="color:${PLAY_TYPES[t].col}">${typeLine(B, t)}</span>`).join('　') : '<span class="dim">還沒練型</span>'}${B.bonus.length ? '<br>' + B.bonus.map(id => BONUSES[id].name).join('、') : ''}</div>`;
    }
    h += `<div class="help">打出練過的型就有倍率；換不同的型接著打，連段倍率往上加（最高 ×${TY.combo.max}），同一型一直打會往下掉<br>型升級＝那一型倍率更高；條件加成＝某些條件下更痛、或改規則；招式加工＝改招式的形狀（讓某些型更好打出來）<br>拿了就一直在，不用替換</div>`;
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
      if (d.pick != null) facDo({ k: 'pick', n: +d.pick });
      else if (d.reroll) facDo({ k: 'reroll' });
      else if (d.room != null) facDo({ k: 'room', n: +d.room });
      else if (d.buy != null) facDo({ k: 'buy', n: +d.buy });
      else if (d.ev != null) facDo({ k: 'event', n: +d.ev });
      else if (b.id === 'facGo') facDo({ k: 'ready', v: !Fac.ready[Net.mySlot] });
    });
  },
};

// ---------- 畫工廠（左邊：自己這局的打法） ----------
// 文字自動換行，回傳下一行的 y
function wrapText(ctx, text, x, y, w, lh) {
  let line = '';
  for (const ch of text) {
    if (ctx.measureText(line + ch).width > w && line) { ctx.fillText(line, x, y); y += lh; line = ch; } else line += ch;
  }
  if (line) ctx.fillText(line, x, y);
  return y + lh;
}
// 招式的樣子：扇形（轉一圈＝整個圓）、突進斬＝一段一段的長條（衝完轉一圈＝最後一個圓）
function drawMoveIcon(ctx, d, x, y, k) {
  ctx.strokeStyle = '#03050c'; ctx.lineWidth = 2;
  if (d.kind === 'dashslash') {
    let px = x;
    for (let i = 0; i < (d.segs || 1); i++) { const L = (i ? d.dist * TY.mod.segDist : d.dist) * k; ctx.fillStyle = i ? '#ffd2a0' : '#9fd8ff'; ctx.fillRect(px, y - d.width * k / 2, L, d.width * k); ctx.strokeRect(px, y - d.width * k / 2, L, d.width * k); px += L + 3; }
    if (d.spinN) { ctx.fillStyle = 'rgba(79,209,255,0.45)'; ctx.beginPath(); ctx.arc(px, y, TY.mod.spinR * k, 0, 7); ctx.fill(); ctx.stroke(); }
    return;
  }
  const r = (d.r || d.range) * k, arc = d.arc || Math.PI * 2;   // 毒瓶有射程也有爆炸半徑：畫爆炸半徑
  ctx.fillStyle = d.spin ? 'rgba(79,209,255,0.55)' : d.heavy ? 'rgba(255,190,120,0.6)' : 'rgba(200,230,255,0.45)';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r, -Math.PI / 2 - arc / 2, -Math.PI / 2 + arc / 2); ctx.closePath(); ctx.fill(); ctx.stroke();
}
function renderFactory(dt) {
  const { ctx } = R, me = Net.mySlot, B = build(me), ch = Fac.chars[me] || 'blade', M = moveSet(ch, B.mods);
  const W0 = Math.max(520, R.w - 420);
  Fx.update(dt);
  ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
  ctx.fillStyle = '#070a16'; ctx.fillRect(0, 0, R.w, R.h);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '900 28px sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText('母艦工廠・我的打法', 28, 40);
  ctx.font = '14px sans-serif'; ctx.fillStyle = '#9aa4c0'; ctx.fillText('練型 → 加工招式讓那些型更好打出來 → 收集讓那些型更痛的加成', 30, 72);
  // 型：四張
  const tw = Math.min(220, (W0 - 60 - 3 * 12) / 4), th = 150, ty0 = 100;
  TYPE_IDS.forEach((t, i) => {
    const x = 30 + i * (tw + 12), lv = lvOf(B, t), T = PLAY_TYPES[t], can = CHARS[ch].types.includes(t);
    ctx.fillStyle = lv ? '#111a34' : '#0a0e1c'; ctx.fillRect(x, ty0, tw, th);
    ctx.strokeStyle = lv ? T.col : '#1e2848'; ctx.lineWidth = lv ? 2.5 : 1; ctx.strokeRect(x, ty0, tw, th);
    ctx.font = '900 30px sans-serif'; ctx.fillStyle = lv ? T.col : '#3a4466'; ctx.fillText(T.name, x + 14, ty0 + 30);
    const nw = ctx.measureText(T.name).width;
    ctx.font = 'bold 14px sans-serif'; ctx.fillStyle = lv ? '#fff' : '#3a4466'; ctx.fillText(lv ? `Lv${lv}　×${lvMul(lv)}` : can ? '還沒練' : `${CHARS[ch].name}打不出來`, x + 24 + nw, ty0 + 30);
    const st = W.stats[me];
    if (lv && st) { ctx.font = '12px sans-serif'; ctx.fillStyle = '#7d88a8'; ctx.textAlign = 'right'; ctx.fillText(`這局打出 ${st.types[t] || 0} 次`, x + tw - 10, ty0 + th - 14); ctx.textAlign = 'left'; }
    ctx.font = '12px sans-serif'; ctx.fillStyle = lv ? '#b8c2de' : '#3a4466'; wrapText(ctx, T.text(B), x + 14, ty0 + 62, tw - 28, 17);
  });
  // 招式（加工後的樣子）
  let y = ty0 + th + 36;
  ctx.font = 'bold 16px sans-serif'; ctx.fillStyle = '#9fb4ff'; ctx.fillText(`${CHARS[ch].name}的招式（加工後）`, 30, y);
  y += 22;
  for (const key of MOVE_KEYS) {
    const d = M[key], mods = B.mods[key] || {}, k = 0.28;
    ctx.fillStyle = '#0d1328'; ctx.fillRect(30, y, W0 - 60, 84);
    ctx.font = 'bold 14px sans-serif'; ctx.fillStyle = '#e8eeff'; ctx.fillText(`${key === 'lmb' ? '左鍵' : '右鍵'}：${moveText(ch, key, B.mods)}`, 44, y + 20);
    const done = Object.keys(mods).filter(id => mods[id]).map(id => `${MODS[id].name}×${mods[id]}`).join('、');
    ctx.font = '12px sans-serif'; ctx.fillStyle = '#7d88a8'; ctx.fillText(done ? `加工：${done}` : '還沒加工', 44, y + 44);
    ctx.save(); ctx.beginPath(); ctx.rect(30, y, W0 - 60, 84); ctx.clip();
    if (d.kind === 'combo') d.steps.forEach((s, i) => drawMoveIcon(ctx, s, W0 - 70 - (d.steps.length - 1 - i) * 62, y + 56, k));
    else if (d.kind === 'dashslash') drawMoveIcon(ctx, d, W0 - 300, y + 50, k);
    else drawMoveIcon(ctx, d, W0 - 100, y + (d.arc ? 70 : 42), k * (d.arc ? 1 : 0.5));
    ctx.restore();
    y += 94;
  }
  // 條件加成
  y += 14;
  ctx.font = 'bold 16px sans-serif'; ctx.fillStyle = '#ffd84d'; ctx.fillText('條件加成', 30, y);
  y += 24;
  ctx.font = '13px sans-serif';
  if (!B.bonus.length) { ctx.fillStyle = '#5a6280'; ctx.fillText('還沒有', 30, y); }
  for (const id of B.bonus) { if (y > R.h - 20) break; ctx.fillStyle = BONUSES[id].rare ? '#ff8ad8' : '#ffd84d'; ctx.fillText(BONUSES[id].name, 30, y); ctx.fillStyle = '#b8c2de'; y = wrapText(ctx, bonusText(id), 130, y, W0 - 180, 18) + 4; }
}
