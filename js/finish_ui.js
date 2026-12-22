// DECKSTRIKE · finish_ui.js：同色連成一串的畫面（畫面規範「同色連成一串」）：牌的顏色、左鍵排底下的線和收尾牌子、拖牌預覽、三選一的石板、戰鬥中的菱形、收尾的動作和名字
//   顏色、名字、圖示、哪種動作都查 finish.js 的 FIN_COLS；CFG.FINISH.on 關著時全部不畫
'use strict';

const pctT = v => Math.round(v * 100) + '%';
const finColOf = c => (finOn() && c && !isBoost(c) && FIN_COLS[CARD_COL[c.id]]) || null;
const finVars = c => { const F = finColOf(c); return F ? `--cc:${F.col};--cb:${F.body}` : ''; };
const finCls = c => (finOn() ? (finColOf(c) ? ' fc' : ' f0') : '');
const finImg = (c, k = 2) => pxImg(FIN_COLS[c].icon, k);
const AA_CLASP = '<i></i><i></i>';   // 連放：兩個扣在一起的框
const FIN_TIP = 'ds_finTip';   // 「同色連 2 張以上…」的提示：排出過一次就不再出現（存在瀏覽器）

const FinUI = {
  names: [],   // 收尾出手：頭上的字 { s, c, pct, t }
  brk: null,   // 自己的串斷了：{ c, n, done, why, t }

  // ---------- 牌組：左鍵排 ----------
  title(rw, used, hint) {
    const F = CFG.FINISH, tip = !hint && !localStorage.getItem(FIN_TIP) ? `<span class="hint">同色連 ${F.min} 張以上，打完會放收尾</span>` : '';
    return `<div class="hand-title">左鍵 <b>${rw.left.filter(c => !isBoost(c)).length}</b> 招<small>・</small>強化 <small>${used}／${rw.cap}</small>${hint ? `<span class="hint">${hint}</span>` : tip}</div>
      <div class="bhow">拖曳：換位置、拿上拿下<i>|</i>同色連 ${F.min} 張以上＝一串：打完放收尾<i>|</i>強化拖到招式上（一張最多 ${CFG.BOOST.eat} 張）<i>|</i>插在串尾的強化，收尾也吃到</div>`;
  },
  // 畫左鍵排。rw2：拖牌中放下去之後的樣子，跟現在的比：新接上的線淡＋虛線框、斷掉的灰虛線、收尾牌子 ▲▼；u：拖著的那張
  drawRow(rw, rw2, u) {
    const box = document.querySelector('#panel [data-zone="left"] .bcards'); if (!box) return;
    const now = rw2 || rw, G = finGroups(now.left).filter(g => g.m), per = Math.max(1, Math.floor((box.clientWidth + 10) / 114));
    const info = R => { const m = {}; for (const r of finChains(finGroups(R.left).filter(g => g.m).map(g => g.m))) r.us.forEach((x, i) => { m[x] = { r, i, n: r.us.length, last: i === r.us.length - 1 }; }); return m; };
    const N = info(now), O = rw2 ? info(rw) : N, min = CFG.FINISH.min;
    // 連放：每張是第幾張；拖牌中跟現在的比，新的外面加虛線框
    const AA = aaCount(G.map(g => g.m)), wasL = rw.left.filter(c => !isBoost(c)), was = Object.fromEntries(aaCount(wasL).map((n, i) => [wasL[i].u, n]));
    // 夾在同一串中間的基本牌：前後最近的有色牌是同一串
    const thru = i => { let a = i, b = i; while (a >= 0 && !N[G[a].m.u]) a--; while (b < G.length && !N[G[b].m.u]) b++; const x = a >= 0 && N[G[a].m.u], y = b < G.length && N[G[b].m.u]; return x && y && x.r === y.r && x.n >= min ? FIN_COLS[x.r.c] : null; };
    const cell = (g, i) => {
      const c = g.m, S = N[c.u], F = S && FIN_COLS[S.r.c], nx = G[i + 1], row = nx && (i + 1) % per !== 0;
      let rail = '<div class="qrail none"></div>';
      if (S && S.n >= min) {
        const was = O[c.u], next = S.r.us[S.i + 1], old = !rw2 || S.last ? true : was && was.r.us[was.i + 1] === next, had = was && was.n >= min;
        let fin = '';
        if (S.last) {
          const before = Math.max(0, ...S.r.us.map(x => (O[x] ? finPct(O[x].n, O[x].r.c) : 0))), v = finPct(S.n, S.r.c), up = rw2 && v > before, dn = rw2 && v < before;
          const b0 = rw2 ? (finGroups(rw.left).find(x => x.m && x.m.u === c.u) || { b: [] }).b.length : g.b.length, hot = up || (rw2 && g.b.length > b0);
          fin = `<span class="qfin${hot ? ' new' : ''}">${finImg(S.r.c)}<b>${F.name} ${pctT(v)}</b>${up ? '<i class="up">▲</i>' : dn ? '<i class="dn">▼</i>' : ''}${g.b.length ? `<i class="plus">＋</i>${g.b.map(b => `<img class="px bi" src="${boostIconURL(b.id)}" alt="">`).join('')}` : ''}</span>`;
        }
        rail = `<div class="qrail${S.last ? ' end' : row ? '' : ' wrap'}${rw2 && (!old || !had) ? ' prev' : ''}" style="--cc:${F.col}">${fin}</div>`;
      } else if (S) {
        const lost = rw2 && O[c.u] && O[c.u].n >= min;
        rail = `<div class="qrail one${lost ? ' lost' : ''}" style="--cc:${F.col}"><span class="need">再 ${min - S.n} 張${F.cn} → ${F.name} ${pctT(finPct(min, S.r.c))}</span></div>`;
      }
      const T = !S && thru(i); if (T) rail = `<div class="qrail thru${row ? '' : ' wrap'}" style="--cc:${T.col}"></div>`;
      const k = AA[i], pv = rw2 && k && was[c.u] !== k ? ' aaprev' : '', aa = k ? `<span class="aatag${pv}">${AA_NAME[k]}</span>${i % per ? `<span class="aaclasp${pv}">${AA_CLASP}</span>` : ''}` : '';
      const cut = row && S && N[nx.m.u] && S.r !== N[nx.m.u].r ? '<i class="qcut"></i>' : '';
      return `<div class="qs${rw2 && c.u === u ? ' dim' : ''}">${BoostUI.cardHTML(c, 'left', null, RoomUI.pickMode)}${rail}${cut}${aa}</div>`;
    };
    box.innerHTML = G.map(cell).join('');
    if (!rw2 && Object.values(N).some(s => s.n >= min)) localStorage.setItem(FIN_TIP, '1');
  },
  // 放下去串會變怎樣：[{ t 字, ok 變好 }]
  changes(rw, rw2) {
    const by = R => { const m = {}; for (const r of finChains(R.left.filter(c => !isBoost(c)))) (m[r.c] = m[r.c] || []).push(r.us.length); return m; }, A = by(rw), B = by(rw2), out = [];
    const minus = (x, y) => { const q = y.slice(); return x.filter(v => { const i = q.indexOf(v); if (i >= 0) q.splice(i, 1); return i < 0; }); };
    for (const c in FIN_COLS) {
      const gone = minus(A[c] || [], B[c] || []), add = minus(B[c] || [], A[c] || []), F = FIN_COLS[c]; if (!gone.length && !add.length) continue;
      const x = Math.max(0, ...gone), y = Math.max(0, ...add), px = finPct(x, c), py = finPct(y, c); if (!px && !py && y <= x) continue;
      const len = add.length > gone.length && y < x ? `${F.cn}串斷成 ${add.join('＋')} 張` : `${F.cn}串 ${x}→${y} 張`;
      out.push({ ok: y > x, t: `${len}${px === py ? '' : `・${F.name} ${px ? pctT(px) : '0'}→${py ? pctT(py) : '0'}`}` });
    }
    const most = R => { const m = {}, L = R.left.filter(c => !isBoost(c)); aaCount(L).forEach((n, i) => { m[L[i].id] = Math.max(m[L[i].id] || 0, n); }); return m; }, P = most(rw), Q = most(rw2);
    for (const id of new Set([...Object.keys(P), ...Object.keys(Q)])) {   // 連放
      const p = P[id] || 0, q = Q[id] || 0, nm = CARDS[id].name; if (p === q) continue;
      out.push(q > p ? { ok: true, t: `${nm} 連 ${q + 1} 張：第 ${q + 1} 張${q > 1 ? '變' : ''}${AA_NAME[q]}` } : { ok: false, t: `${nm} 拆開：沒有${AA_NAME[p]}了` });
    }
    return out.sort((a, b) => b.ok - a.ok);
  },
  // 強化插在哪張：寫收尾吃不吃得到
  boostSay(rw2, u) {
    const g = finGroups(rw2.left).find(x => x.b.some(b => b.u === u)); if (!g || !g.m) return null;
    const r = finRuns(rw2.left.filter(c => !isBoost(c))).find(x => x.us.includes(g.m.u)), F = r && FIN_COLS[r.c], nm = CARDS[g.m.id].name;
    return !r ? `插在 ${nm}` : r.us[r.us.length - 1] === g.m.u ? `插在 ${nm}・${F.cn}串最後一張：${F.name}也吃到` : `插在 ${nm}：每一下都吃，收尾吃不到`;
  },
  // 拖牌中滑鼠在哪 → 放到哪。左鍵排照剛開始拖時的位置算（預覽會把牌重排，照畫面算會一直跳）
  grab() {
    const z = document.querySelector('#panel [data-zone="left"]'), r = e => e.getBoundingClientRect();
    return { zone: z && r(z), cards: [...document.querySelectorAll('#panel [data-zone="left"] .bc')].map(e => ({ u: +e.dataset.bu, r: r(e) })), chips: [...document.querySelectorAll('#panel [data-zone="left"] .bchip[data-bu]')].map(e => ({ u: +e.dataset.bu, r: r(e) })) };
  },
  target(x, y, d) {
    const rw = Run.rows[Net.mySlot], c = BoostUI.byU[d.u], P = d.at || (d.at = this.grab()), hit = q => x >= q.r.left && x <= q.r.right && y >= q.r.top && y <= q.r.bottom, same = o => o && isBoost(o) && o.u !== c.u && o.id === c.id && o.lv === c.lv && c.lv < BOOST_LV;
    if (P.zone && x >= P.zone.left - 8 && x <= P.zone.right && y >= P.zone.top - 8 && y <= P.zone.bottom) {
      const over = P.cards.find(hit);
      if (isBoost(c)) {
        const ch = P.chips.find(hit), o = ch && BoostUI.byU[ch.u]; if (same(o)) return { k: 'merge', op: { u: c.u, v: o.u } };
        return over ? { k: 'place', op: { u: c.u, on: over.u, z: 'left' } } : { err: '拖到招式上' };
      }
      if (over && over.u !== c.u) { const k = (x - over.r.left) / over.r.width; if (k > 0.22 && k < 0.78) return { k: 'swap', op: { u: c.u, v: over.u } }; }
      const n = P.cards.filter(q => q.r.bottom + 5 < y || (q.r.top - 5 <= y && q.r.left + q.r.width / 2 < x)).length, ms = rw.left.filter(q => !isBoost(q));
      return { k: 'place', op: { u: c.u, z: 'left', i: ms[n] ? rw.left.indexOf(ms[n]) : rw.left.length } };
    }
    const el = document.elementFromPoint(x, y), zone = el && el.closest('#panel [data-zone]'); if (!zone) return null;
    const z = zone.dataset.zone, over = el.closest('.bc'), o = over && over.dataset.bu !== 'rmb' ? BoostUI.byU[+over.dataset.bu] : null; if (z === 'left') return null;
    const r = over && over.getBoundingClientRect(), mid = r && (x - r.left) / r.width > 0.22 && (x - r.left) / r.width < 0.78;
    if (!isBoost(c) && z === 'right') return { err: '右鍵排只放強化' };
    if (mid && !isBoost(c) && o && !isBoost(o) && o.u !== c.u) return { k: 'swap', op: { u: c.u, v: o.u } };
    if (mid && same(o)) return { k: 'merge', op: { u: c.u, v: o.u } };
    if (z === 'bag') return { k: 'place', op: { u: c.u, z, i: rw.bag.length } };
    return { k: 'place', op: { u: c.u, z, i: Math.max(0, [...zone.querySelectorAll('.bc')].filter(q => { const b = q.getBoundingClientRect(); return b.left + b.width / 2 < x; }).length - 1) } };
  },
  // 拖著的牌下面的字
  say(T, rw, rw2) {
    const c = BoostUI.byU[T.op.u];
    if (isBoost(c)) return T.op.z === 'left' ? [{ ok: 1, t: this.boostSay(rw2, c.u) || '' }] : [{ ok: 1, t: T.op.z === 'bag' ? '放回備用' : `給 ${bName(rmbCard())}` }];
    const L = this.changes(rw, rw2); if (L.length) return L;
    return [{ ok: 1, t: T.k === 'swap' ? `跟 ${bName(BoostUI.byU[T.op.v])} 換` : T.op.z === 'bag' ? '放回備用' : '放進左鍵排' }];
  },

  // ---------- 三選一底下的石板 ----------
  offerTag(c) {
    if (!finOn()) return '';
    const L = Run.rows[Net.mySlot].left, ms = L.filter(x => !isBoost(x)), min = CFG.FINISH.min;
    const wrap = (k, h) => (h ? `<div class="otag" style="--cc:${k ? FIN_COLS[k].col : '#4a3e32'}">${h}</div>` : ''), line = (img, a, b) => `<div class="r">${img}<div>${a}<small>${b}</small></div></div>`;
    const same = isBoost(c) ? 0 : ms.concat(Run.rows[Net.mySlot].bag).filter(x => x.id === c.id).length, AL = same && same < CFG.FINISH.aa.max ? line(`<span class="cl">${AA_CLASP}</span>`, `跟你的 ${CARDS[c.id].name} 排一起`, `→ 第 ${same + 1} 張${same > 1 ? '變' : ''}${AA_NAME[same]}`) : '';   // 連放
    const box = (k, a, b) => wrap(k, line(finImg(k), a, b) + AL);
    if (isBoost(c)) {   // 建議插在最長那串的最後一張（插滿的跳過）
      const r = finRuns(ms).sort((a, b) => b.us.length - a.us.length).find(q => finGroups(L).find(g => g.m && g.m.u === q.us[q.us.length - 1]).b.length < CFG.BOOST.eat); if (!r) return '';
      const F = FIN_COLS[r.c]; return box(r.c, `建議插 ${CARDS[ms.find(m => m.u === r.us[r.us.length - 1]).id].name}`, `${F.cn}串最後一張，${F.name}也吃到`);
    }
    const k = CARD_COL[c.id], F = FIN_COLS[k]; if (!F) return wrap(null, AL);
    const r = finChains(ms).filter(q => q.c === k).sort((a, b) => b.us.length - a.us.length)[0], n = r ? r.us.length : 0, v = finPct(n, k), w = finPct(n + 1, k);
    if (n >= min) return box(k, `接上你的${F.cn}串 → ${n + 1} 張`, v === w ? `${F.name} ${pctT(v)}（已經最高）` : `${F.name} ${pctT(v)}→${pctT(w)}`);
    if (n && w) return box(k, `跟 ${CARDS[ms.find(m => m.u === r.us[0]).id].name} 連成新的一串`, `${F.name} ${pctT(w)}`);
    return box(k, '新的一串', `再 ${min - n - 1} 張${F.cn} → ${F.name} ${pctT(finPct(min, k))}`);
  },

  // ---------- 戰鬥中 ----------
  add(ev) {   // render.js 的 Fx.add 先問這裡
    if (!finOn()) return;
    if (ev.k === 'finbreak' && ev.s === Net.mySlot) { const S = finSpot(ev.s, ev.u); if (S) this.brk = { c: S.run.c, n: S.n, done: ev.n, why: ev.why, t: 0 }; }
    if (ev.k !== 'act') return;
    const m = FIN_KEY.exec(ev.key), S = m && m[3] == null && !m[7] && finSpot(ev.s, +m[1]);
    if (S) { this.names.push({ s: ev.s, c: S.run.c, pct: finPct(S.n, S.run.c), t: 0 }); if (ev.s === Net.mySlot) this.brk = null; }
  },
  update(dt) {
    for (const n of this.names) n.t += dt; this.names = this.names.filter(n => n.t < 0.6);
    if (this.brk && (this.brk.t += dt) > 0.7) this.brk = null;
  },
  reset() { this.names = []; this.brk = null; },
  // 打到哪：{ c, n, done 打過幾張, cur 正在打第幾張（-1 沒有）, ready 打到最後一張 }
  state(me, first) {
    const act = me.act, K = act && FIN_KEY.exec(act.key || ''), D = K ? { u: +K[1] } : (me.finQ || [])[0];
    const from = me.strk ? finSpot(me.slot, me.strk.u0) : D ? finSpot(me.slot, D.u) : first ? finSpot(me.slot, first.u) : null; if (!from) return null;
    const o = { c: from.run.c, n: from.n, done: 0, cur: -1 };
    if (me.strk) { const on = act && (act.f === me.strk.id || act.pf); o.done = me.strk.next - (on ? 1 : 0); if (on) o.cur = me.strk.next - 1; } else if (D) { o.done = o.n; o.ready = 1; } else if (from.i) return null;
    return o;
  },
  // 第一張小圖底下一排菱形＋收尾圖示（render.js drawNextCards；x、y＝小圖左下角）
  pips(ctx, me, first, x, y) {
    const B = this.brk, S = B || this.state(me, first); if (!S) return;
    const G = 1 / CFG.VIEW.worldPx, d = 5 * G, gap = 2 * G, col = FIN_COLS[S.c].col, k = B ? Math.min(1, B.t / 0.5) : 0; x += 2; y += 4 * G;
    ctx.save();
    for (let i = 0; i < S.n; i++) {
      ctx.save(); ctx.globalAlpha = 1 - k;
      ctx.translate(x + i * (d + gap) + d / 2 + (B ? (i - S.n / 2) * k * 12 : 0), y + d / 2 + (B ? k * k * 60 * (0.6 + 0.4 * ((i * 7) % 3)) : 0)); ctx.rotate(Math.PI / 4);
      const h = d / Math.SQRT2, sq = (w, c) => { ctx.fillStyle = c; ctx.fillRect(-w / 2, -w / 2, w, w); };
      sq(h + 2 * G, INK); if (!B && i === S.cur) sq(h + G, '#f3e6cc'); sq(h, B ? '#6e6052' : i < S.done ? col : '#16100c');
      ctx.restore();
    }
    const fx = x + S.n * (d + gap) + 2 * G;
    if (B) { ctx.globalAlpha = Math.max(0, 1 - B.t / 0.7); ctx.font = `900 ${6.5 * G}px ${GAME_FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineWidth = 2 * G; ctx.strokeStyle = INK; ctx.strokeText(`斷了・${B.why}`, fx, y + d / 2); ctx.fillStyle = '#9e9287'; ctx.fillText(`斷了・${B.why}`, fx, y + d / 2); }
    else {
      const w = 11 * G * 0.85, cx = fx + w / 2, cy = y + d / 2;
      if (S.ready) { ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 10 * G); g.addColorStop(0, col + '99'); g.addColorStop(1, col + '00'); ctx.fillStyle = g; ctx.fillRect(cx - 10 * G, cy - 10 * G, 20 * G, 20 * G); ctx.globalCompositeOperation = 'source-over'; }
      const im = FIN_IMG[S.c] || (FIN_IMG[S.c] = pxCanvas(FIN_COLS[S.c].icon)), s = G * 0.85;
      ctx.globalAlpha = S.ready ? 1 : 0.55; ctx.imageSmoothingEnabled = false; ctx.drawImage(im, cx - im.width * s / 2, cy - im.height * s / 2, im.width * s, im.height * s); ctx.imageSmoothingEnabled = true;
    }
    ctx.restore();
  },
  // 收尾的名字：頭上「砸 40%」往上飄淡掉；隊友的小一級、淡 0.6
  drawNames(ctx) {
    const G = 1 / CFG.VIEW.worldPx;
    for (const n of this.names) {
      const p = playerBySlot(n.s); if (!p || p.room !== (myRoom() || {}).id) continue;
      const v = (n.s !== Net.mySlot && R.ease.get('p' + n.s)) || p, F = FIN_COLS[n.c], mate = n.s !== Net.mySlot, k = mate ? 0.8 : 1, x = n.t / 0.6;
      ctx.save(); upright(ctx, v.x, v.y); ctx.globalAlpha = (x < 0.5 ? 1 : 2 - 2 * x) * (mate ? 0.6 : 1); ctx.translate(v.x, v.y - (40 + 10 * x) * G); ctx.lineJoin = 'round'; ctx.textBaseline = 'middle'; ctx.strokeStyle = INK; ctx.lineWidth = 2 * G;
      const word = (t, f, a, tx, ty, c) => { ctx.font = f; ctx.textAlign = a; ctx.strokeText(t, tx, ty); ctx.fillStyle = c; ctx.fillText(t, tx, ty); };
      word(F.name, `900 ${15 * k * G}px ${SERIF_FONT}`, 'center', 0, 0, F.col); word(pctT(n.pct), `900 ${7 * k * G}px ${GAME_FONT}`, 'left', 9 * k * G, 5 * k * G, '#f3e6cc');
      ctx.restore();
    }
    ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic';
  },
};
const FIN_IMG = {};

// ---------- 收尾的動作 ----------
//   e 畫在哪（砸、掃＝打中的地方；衝＝人現在的位置）；ground：貼地的那一層。外緣＝打得到的邊
const FIN_DRAW = {
  // 舉起來從上往前一記直劈；打中：地裂、一圈細圈、碎屑
  smash(ctx, p, e, anim, def, col, ground, G) {
    const H = def.hitAt || 0, k = (anim.t - H) / 0.35, side = Math.cos(anim.a) < 0 ? -1 : 1, K = bluntOf(p, { shape: 'fan' });
    if (ground) {
      if (k < 0 || k > 1) return;
      if (!anim.hit) {
        anim.hit = 1; if (p.slot === Net.mySlot) Fx.shake = Math.max(Fx.shake, 5);
        if (!K) for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + 0.4; Fx.chunks.push({ x: e.x, y: e.y, vx: Math.cos(a) * 110, vy: Math.sin(a) * 80, z: 8, vz: RUBBLE.fly.g * 0.18, t: 0, n: 2 + i % 2, color: i % 2 ? '#8a5a3a' : '#5a4a3c' }); }
      }
      ctx.save(); ctx.translate(e.x, e.y); ctx.globalAlpha = 1 - k * k; ctx.lineWidth = 2 * G; ctx.strokeStyle = '#5a1a1c';
      for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + 0.3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 26 * G, Math.sin(a) * 26 * G); ctx.lineTo(Math.cos(a + 0.25) * 38 * G, Math.sin(a + 0.25) * 38 * G); ctx.stroke(); }
      ctx.lineWidth = G; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(0, 0, 30 * G * Math.min(1, 0.5 + k * 3), 0, 7); ctx.stroke(); ctx.restore();
      if (K) bluntBits(ctx, e.x, e.y, 0, Math.PI * 2, 40 * G, K, 7, 1, () => 0.15 + 0.85 * k);
      return;
    }
    if (anim.t > H + 0.16) return;
    ctx.save(); upright(ctx, e.x, e.y); ctx.translate(e.x, e.y); ctx.scale(side, 1); ctx.globalAlpha = k < 0 ? 1 : 1 - (anim.t - H) / 0.16;
    if (K) {   // 盾、杖、鏟：那把武器的厚帶子立起來、外緣朝下，從上往下砸；打中裂成 5 塊（同「推」）
      const f = k < 0 ? 0 : Math.min(1, (anim.t - H) / 0.16), A = 1.5, n = f > 0 ? 5 : 1, s = A / n, r = 40 * G * 1.3, w = 13 * G * 1.3 * (1 - 0.7 * f), Y = -r - (k < 0 ? 58 * (1 - (anim.t / H) ** 2) : 0) * G, gap = f * 0.3 * s, al = 1 - f * f, KC = Object.assign({}, K, { edge: col });
      if (k < 0) for (const [d, a] of [[16, 0.25], [8, 0.5]]) { ctx.globalAlpha = a; ctx.fillStyle = K.body; bluntSlab(ctx, 0, Y - d * G, Math.PI / 2 - A * 0.42, Math.PI / 2 + A * 0.42, r - w, 4 * G, 0, 0); ctx.fill(); }   // 後面拖兩段
      for (let i = 0; i < n; i++) bluntPiece(ctx, 0, Y, Math.PI / 2 - A / 2 + s * i + gap / 2, Math.PI / 2 - A / 2 + s * (i + 1) - gap / 2, r, w, KC, 7 + i, al, 1, null);
    } else if (FAR_WEAPON.includes(HERO_LOOK[p.char].weapon)) {   // 弓、瓶：落點正上方一道直條砸下來，0.12 秒落地
      const u = clamp((anim.t - H + 0.12) / 0.12, 0, 1), Y = -90 * (1 - u * u) * G; if (u <= 0) { ctx.restore(); return; }
      for (const [m, c] of [[0, col], [2, '#ffffff']]) { const x = (6 - m) * G, tip = Y - m * 1.6 * G; ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(-x, Y - (48 - m) * G); ctx.lineTo(x, Y - (48 - m) * G); ctx.lineTo(x, Y - 12 * G); ctx.lineTo(0, tip); ctx.lineTo(-x, Y - 12 * G); ctx.closePath(); ctx.fill(); }
    } else {
      if (k < 0) { ctx.translate(-10 * G, -34 * G); ctx.rotate(-0.5); ctx.scale(1.3, 1.3); } else { ctx.translate(0, -16 * G); ctx.rotate(Math.PI / 2 - 0.25); ctx.scale(1.5, 1.2); }
      moonPath(ctx, 46 * G, 9 * G); ctx.fillStyle = col; ctx.fill(); ctx.scale(0.82, 0.7); moonPath(ctx, 46 * G, 9 * G); ctx.fillStyle = '#ffffff'; ctx.fill();
    }
    ctx.restore();
  },
  // 一路一道直刀光＋身後三個剪影；衝到底，路上砍到的怪身上一個 ×
  rush(ctx, p, e, anim, def, col, ground, G) {
    if (ground) return;
    const T = CFG.VIEW.tilt, o = { x: anim.x, y: anim.y }, out = anim.t - def.dur;
    if (out >= 0 && !anim.end) { anim.end = { x: e.x, y: e.y }; anim.cut = segmentHits(foesOf(p), o.x, o.y, e.x, e.y, def.width).map(id => W.viewPos(enemyById(id))).map(v => ({ x: v.x, y: v.y })); }
    if (out > 0.2) return;
    const at = anim.end || e, dx = at.x - o.x, dy = (at.y - o.y) * T, L = Math.hypot(dx, dy), fade = out > 0 ? 1 - out / 0.2 : 1;
    ctx.save(); upright(ctx, o.x, o.y); ctx.translate(o.x, o.y);
    for (let i = 1; i <= 3; i++) { ctx.globalAlpha = 0.22 * i * fade; ctx.fillStyle = col; const x = dx * i / 4, y = dy * i / 4; RUSH_SIL.forEach((r, j) => [...r].forEach((c, q) => { if (c === 'X') ctx.fillRect(x + (q - 6) * 2 * G, y + (j - 14) * 2 * G, 2 * G, 2 * G); })); }
    ctx.globalAlpha = fade; ctx.translate(0, -12 * G); ctx.rotate(Math.atan2(dy, dx));
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, -5 * G); ctx.lineTo(L, -5 * G); ctx.lineTo(L + 10 * G, 0); ctx.lineTo(L, 5 * G); ctx.lineTo(0, 5 * G); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.min(6 * G, L), -2 * G, Math.max(0, L - 8 * G), 4 * G);
    ctx.restore();
    for (const v of anim.cut || []) {
      ctx.save(); upright(ctx, v.x, v.y); ctx.translate(v.x, v.y - 18 * G); ctx.globalAlpha = fade;
      for (const [w, c] of [[3, '#ffffff'], [1.2, col]]) { ctx.lineWidth = w * G; ctx.strokeStyle = c; ctx.beginPath(); ctx.moveTo(-9 * G, -12 * G); ctx.lineTo(9 * G, 12 * G); ctx.moveTo(9 * G, -12 * G); ctx.lineTo(-9 * G, 12 * G); ctx.stroke(); }
      ctx.restore();
    }
  },
  // 帶子轉一圈，後面拖兩段淡的；轉滿時外緣一條細圈＝範圍
  spin(ctx, p, e, anim, def, col, ground, G) {
    if (ground) return;
    const T = (def.hitAt || 0) + 0.1, k = Math.min(1, anim.t / T), out = (anim.t - T) / 0.18; if (out > 1) return;
    const r = def.range, a = anim.a - Math.PI + k * Math.PI * 2, y = e.y - 8, fade = out > 0 ? 1 - out : 1, ring = k * Math.PI * 2;
    const band = (w, a0, a1, al) => {
      a0 = Math.max(a0, a - ring); if (a1 <= a0) return; ctx.globalAlpha = al * fade;
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(e.x, y, r, a0, a1); ctx.arc(e.x, y, r - w, a1, a0, true); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(e.x, y, r - w * 0.25, a0, a1); ctx.arc(e.x, y, r - w * 0.8, a1, a0, true); ctx.closePath(); ctx.fill();
    };
    ctx.save(); band(12, a - 3.4, a - 2.6, 0.2); band(18, a - 2.6, a - 1.6, 0.45); band(26, a - 1.6, a, 1);
    if (k >= 1) { ctx.globalAlpha = fade; ctx.lineWidth = 1.5 * G; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(e.x, y, r, 0, 7); ctx.stroke(); }
    ctx.restore();
  },
};
const FAR_WEAPON = ['bow', 'flask'];   // 砸用直條的武器
const RUSH_SIL = ['....XXXX....', '...XXXXXX...', '..XXXXXXXX..', '..XXXXXXXX..', '..XXXXXXXX..', '...XXXXXX...', '..XXXXXXXX..', '.XXXXXXXXXX.', '.XXXXXXXXXX.', '.XXXXXXXXXX.', '.XXXXXXXXXX.', '..XXXXXXXX..', '..XXX..XXX..', '..XXX..XXX..'];
function drawFinish(ctx, p, e, anim, def, ground) { const F = FIN_COLS[def.fin]; FIN_DRAW[F.act](ctx, p, e, anim, def, F.col, ground, 1 / CFG.VIEW.worldPx); ctx.globalAlpha = 1; }
