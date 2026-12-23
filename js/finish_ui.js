// DECKSTRIKE · finish_ui.js：同色連成一串的畫面（畫面規範「同色連成一串」）：牌的顏色、左鍵排底下的線和收尾牌子、拖牌預覽、三選一的石板、戰鬥中的菱形、收尾的動作和名字
//   顏色、名字、圖示、哪種動作都查 finish.js 的 FIN_COLS
'use strict';

const pctT = v => Math.round(v * 100) + '%';
// 收尾的比例（乘過這個角色的 finChar）；祕術師紅沒有傷害，寫毒
const finCh = () => Run.chars[Net.mySlot], finShow = (n, c) => finPct(n, c) * (CFG.FINISH.finChar[finCh()] || 1), finTox = c => !!((FIN_KIT[finCh()] || {})[c] || {}).tox;
// 這串大概打幾點：牌上的數字加起來（連放的「多一下」也算；爆擊看運氣不算）× 比例。us 這串有誰、L 那排招式（可以是還沒放下去的樣子）
const finAbout = (us, c, L) => { const p = playerBySlot(Net.mySlot), ms = L.filter(x => !isBoost(x)), AA = aaCount(ms); return Math.round(finShow(new Set(us.map(u => ms.find(m => m.u === u).id)).size, c) * us.reduce((t, u) => { const i = ms.findIndex(m => m.u === u), d = realDmg(ms[i], p, false, null, finCh(), ms); return t + d + (AA[i] === 1 ? Math.round(d * CFG.FINISH.aa.part) : 0); }, 0)); };
const finOf = (us, c, L) => (finTox(c) ? '整串的毒' : `約 ${finAbout(us, c, L)}`);
const finColOf = c => (c && !isBoost(c) && FIN_COLS[CARD_COL[c.id]]) || null;
const finVars = c => { const F = finColOf(c); return F ? `--cc:${F.col};--cb:${F.body}` : ''; };
const finCls = c => (finColOf(c) ? ' fc' : ' f0');
const finImg = (c, k = 2) => pxImg(FIN_COLS[c].icon, k);
const AA_CLASP = '<i></i><i></i>';   // 連放：兩個扣在一起的框
const FIN_TIP = 'ds_finTip';   // 「同色連 2 張以上…」的提示：排出過一次就不再出現（存在瀏覽器）

const FinUI = {
  names: [],   // 收尾出手：頭上的字 { s, c, t }
  brk: null,   // 自己的串斷了：{ c, n, done, why, t }

  // ---------- 牌組：左鍵排 ----------
  title(rw, used, hint) {
    const F = CFG.FINISH, tip = !hint && !localStorage.getItem(FIN_TIP) ? `<span class="hint">同色連著排 ${F.min} 種招以上，打完會放收尾</span>` : '';
    return `<div class="hand-title">左鍵 <b>${rw.left.filter(c => !isBoost(c)).length}</b> 招<small>・</small>強化 <small>${Run.train ? used : `${used}／${rw.cap}`}</small>${hint ? `<span class="hint">${hint}</span>` : tip}</div>
      <div class="bhow"><div><span>拖曳：換位置、拿上拿下</span><span>同色連著排 ${F.min} 種招以上＝一串：打完放收尾（同一招重複不多算）</span><span>強化拖到招式上（一張最多 ${CFG.BOOST.eat} 張）</span><span>插在串尾的強化，收尾也吃到</span></div></div>`;
  },
  // 畫左鍵排。rw2：拖牌中放下去之後的樣子，跟現在的比：新接上的線淡＋虛線框、斷掉的灰虛線、收尾牌子 ▲▼；u：拖著的那張
  drawRow(rw, rw2, u) {
    const box = document.querySelector('#panel [data-zone="left"] .bcards'); if (!box) return;
    const now = rw2 || rw, G = finGroups(now.left).filter(g => g.m), per = Math.max(1, Math.floor((box.clientWidth + 10) / 114));
    const info = R => { const m = {}; for (const r of finChains(finGroups(R.left).filter(g => g.m).map(g => g.m))) r.us.forEach((x, i) => { m[x] = { r, i, n: r.n, last: i === r.us.length - 1 }; }); return m; };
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
          const before = Math.max(0, ...S.r.us.map(x => (O[x] ? finPct(O[x].n, O[x].r.c) * O[x].n : 0))), v = finPct(S.n, S.r.c) * S.n, up = rw2 && v > before, dn = rw2 && v < before;
          const b0 = rw2 ? (finGroups(rw.left).find(x => x.m && x.m.u === c.u) || { b: [] }).b.length : g.b.length, hot = up || (rw2 && g.b.length > b0);
          fin = `<span class="qfin${hot ? ' new' : ''}${i % per ? '' : ' left'}" data-us="${S.r.us.join()}" data-info="${esc(this.finInfo(S.r, G.map(g => g.m)))}">${finImg(S.r.c)}<b>${F.name}</b><small>${finTox(S.r.c) ? '整串的毒' : '約'}</small>${finTox(S.r.c) ? '' : `<b>${finAbout(S.r.us, S.r.c, G.map(g => g.m))}</b><small>傷害</small>`}${up ? '<i class="up">▲</i>' : dn ? '<i class="dn">▼</i>' : ''}${g.b.length ? `<i class="plus">＋</i>${g.b.map(b => `<img class="px bi" src="${boostIconURL(b.id)}" alt="">`).join('')}` : ''}</span>`;
        }
        rail = `<div class="qrail${S.last ? ' end' : row ? '' : ' wrap'}${rw2 && (!old || !had) ? ' prev' : ''}" style="--cc:${F.col}">${fin}</div>`;
      } else if (S) {
        const lost = rw2 && O[c.u] && O[c.u].n >= min;
        rail = `<div class="qrail one${lost ? ' lost' : ''}" style="--cc:${F.col}"><span class="need">再 ${min - S.n} 張不同的${F.cn} → 多放${F.name}</span></div>`;
      }
      const T = !S && thru(i); if (T) rail = `<div class="qrail thru${row ? '' : ' wrap'}" style="--cc:${T.col}"></div>`;
      const k = AA[i], pv = rw2 && k && was[c.u] !== k ? ' aaprev' : '', inf = k ? ` data-info="${esc(this.aaInfo(k))}"` : '', aa = k ? `<span class="aatag${pv}"${inf}>${AA_NAME[k]}</span>${i % per ? `<span class="aaclasp${pv}"${inf}>${AA_CLASP}</span>` : ''}` : '';
      const cut = row && S && N[nx.m.u] && S.r !== N[nx.m.u].r ? '<i class="qcut"></i>' : '';
      return `<div class="qs${rw2 && c.u === u ? ' dim' : ''}">${BoostUI.cardHTML(c, 'left', RoomUI.pickMode)}${rail}${cut}${aa}</div>`;
    };
    box.innerHTML = G.map(cell).join('');
    if (!rw2 && Object.values(N).some(s => s.n >= min)) localStorage.setItem(FIN_TIP, '1');
  },
  // 停在收尾牌子上寫的：做什麼、多痛、再接一張變多少。ms＝這排招式
  finInfo(r, ms) {
    const F = FIN_COLS[r.c], n = r.n, len = r.us.length, kit = (FIN_KIT[finCh()] || {})[r.c], a = finShow(n, r.c), b = finShow(n + 1, r.c);
    return infoHTML(`收尾・${F.name}`, `${F.cn}串`, `<li>打完這 ${len} 張${F.cn}，自動多放一招${kit ? `：${esc(kit.text)}` : ''}</li>${finTox(r.c) ? '' : `<li>傷害＝這 ${len} 張打出來的加起來 × ${pctT(a)}，${n} 種招（現在約 ${finAbout(r.us, r.c, ms)}）</li><li>${b > a ? `再接 1 張不同的${F.cn} → ${pctT(b)}` : '不同的招越多，收尾越痛'}</li>`}`);
  },
  // 停在「多一下」「大招」標籤、扣環上寫的
  aaInfo(k) {
    const A = CFG.FINISH.aa, li = L => L.map(t => `<li>${t}</li>`).join(''), part = A.part === 0.5 ? '一半' : pctT(A.part);
    return infoHTML(AA_NAME[k], '連放', k === 1 ? li([`同一招連著排，第 2 張多打一下，傷害${part}`, '再接 1 張同一招 → 第 3 張變大招']) : li([`第 3 張範圍大 ${pctT(A.big)}、把怪打暈 ${A.stun} 秒`, '第 4 張重新算']));
  },
  // 停在收尾牌子上：這一串的牌都框起來
  chain(el) { const us = el ? el.dataset.us.split(',') : []; for (const q of document.querySelectorAll('#panel [data-zone="left"] .qs')) q.classList.toggle('chain', us.includes((q.querySelector('.bc') || { dataset: {} }).dataset.bu)); },
  // 放下去串會變怎樣：[{ t 字, ok 變好 }]
  changes(rw, rw2) {
    const by = R => { const m = {}; for (const r of finChains(R.left.filter(c => !isBoost(c)))) (m[r.c] = m[r.c] || []).push(r.n); return m; }, A = by(rw), B = by(rw2), out = [];
    const about = (R, c, n) => finOf(finChains(R.left.filter(x => !isBoost(x))).find(r => r.c === c && r.n === n).us, c, R.left);
    const minus = (x, y) => { const q = y.slice(); return x.filter(v => { const i = q.indexOf(v); if (i >= 0) q.splice(i, 1); return i < 0; }); };
    for (const c in FIN_COLS) {
      const gone = minus(A[c] || [], B[c] || []), add = minus(B[c] || [], A[c] || []), F = FIN_COLS[c]; if (!gone.length && !add.length) continue;
      const x = Math.max(0, ...gone), y = Math.max(0, ...add), px = finPct(x, c), py = finPct(y, c); if (!px && !py && y <= x) continue;
      const len = add.length > gone.length && y < x ? `${F.cn}串斷成 ${add.join('＋')} 種` : `${F.cn}串 ${x}→${y} 種`;
      out.push({ ok: y > x, t: `${len}${finTox(c) && px && py ? '' : !px ? (py ? `・${F.name} ${about(rw2, c, y)}` : '') : !py ? `・沒有${F.name}了` : y > x ? `・${F.name} ${about(rw, c, x)}→${about(rw2, c, y).slice(2)}` : `・${F.name}變小`}` });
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
    if (isBoost(c)) return T.op.z === 'left' ? [{ ok: 1, t: this.boostSay(rw2, c.u) || '' }] : [{ ok: 1, t: T.op.z === 'bag' ? '放回備用' : `給 ${CHARS[Run.chars[Net.mySlot]].rmb.name}` }];
    const L = this.changes(rw, rw2); if (L.length) return L;
    return [{ ok: 1, t: T.k === 'swap' ? `跟 ${bName(BoostUI.byU[T.op.v])} 換` : T.op.z === 'bag' ? '放回備用' : '放進左鍵排' }];
  },

  // ---------- 三選一底下的石板 ----------
  offerTag(c) {
    const L = Run.rows[Net.mySlot].left, ms = L.filter(x => !isBoost(x)), min = CFG.FINISH.min;
    const wrap = (k, h) => (h ? `<div class="otag" style="--cc:${k ? FIN_COLS[k].col : '#4a3e32'}">${h}</div>` : ''), line = (img, a, b) => `<div class="r">${img}<div>${a}<small>${b}</small></div></div>`;
    const same = isBoost(c) ? 0 : ms.concat(Run.rows[Net.mySlot].bag).filter(x => x.id === c.id).length, AL = same && same < CFG.FINISH.aa.max ? line(`<span class="cl">${AA_CLASP}</span>`, `跟你的 ${CARDS[c.id].name} 排一起`, `→ 第 ${same + 1} 張${same > 1 ? '變' : ''}${AA_NAME[same]}`) : '';   // 連放
    const box = (k, a, b) => wrap(k, line(finImg(k), a, b) + AL);
    if (isBoost(c)) {   // 建議插在最長那串的最後一張（插滿的跳過）
      const r = finRuns(ms).sort((a, b) => b.n - a.n).find(q => finGroups(L).find(g => g.m && g.m.u === q.us[q.us.length - 1]).b.length < CFG.BOOST.eat); if (!r) return '';
      const F = FIN_COLS[r.c]; return box(r.c, `建議插 ${CARDS[ms.find(m => m.u === r.us[r.us.length - 1]).id].name}`, `${F.cn}串最後一張，${F.name}也吃到`);
    }
    const k = CARD_COL[c.id], F = FIN_COLS[k]; if (!F) return wrap(null, AL);
    const r = finChains(ms).filter(q => q.c === k).sort((a, b) => b.n - a.n)[0], n = r ? r.n : 0, dup = r && r.ids.has(c.id), n2 = dup ? n : n + 1, w = finPct(n2, k);   // dup：這串已經有這招，不多算一種
    const at = r ? L.findIndex(x => x.u === r.us[r.us.length - 1]) + 1 : 0, L2 = [...L.slice(0, at), c, ...L.slice(at)], us2 = r ? [...r.us, c.u] : [], hurt = finTox(k) ? '' : ' 傷害';   // 接在那串後面的樣子
    if (n >= min) return box(k, dup ? `接上你的${F.cn}串（同一招，還是 ${n} 種）` : `接上你的${F.cn}串 → ${n2} 種`, finTox(k) ? `${F.name} ${finOf(us2, k, L2)}` : `${F.name} ${finOf(r.us, k, L)}→${finAbout(us2, k, L2)}${hurt}`);
    if (n && w) return box(k, `跟 ${CARDS[ms.find(m => m.u === r.us[0]).id].name} 連成新的一串`, `${F.name} ${finOf(us2, k, L2)}${hurt}`);
    return box(k, dup ? '同一招不多算' : '新的一串', `再 ${min - n2} 張不同的${F.cn} → 多放${F.name}`);
  },

  // ---------- 戰鬥中 ----------
  add(ev) {   // render.js 的 Fx.add 先問這裡
    if (ev.k === 'finbreak' && ev.s === Net.mySlot) { const S = finSpot(ev.s, ev.u); if (S) this.brk = { c: S.run.c, n: S.n, done: ev.n, why: ev.why, t: 0 }; }
    if (ev.k !== 'act') return;
    const m = FIN_KEY.exec(ev.key), S = m && m[3] == null && !m[7] && finSpot(ev.s, +m[1]);
    const o = !S && ev.k === 'act' && playerBySlot(ev.s), d = o && !/\.p/.test(ev.key) && moveDef(o, ev.key); if (d && d.aa === 2) this.names.push({ s: ev.s, aa: 1, t: 0 });   // 連放第 3 張
    if (S) { this.names.push({ s: ev.s, c: S.run.c, t: 0 }); if (ev.s === Net.mySlot) this.brk = null; }
  },
  update(dt) {
    for (const n of this.names) n.t += dt; this.names = this.names.filter(n => n.t < (n.aa ? 0.5 : 0.6));
    if (this.brk && (this.brk.t += dt) > 0.7) this.brk = null;
  },
  reset() { this.names = []; this.brk = null; },
  // 小圖那張（first）在哪一串：{ c, left 連這張還要幾張, last 這張打完就放 }；沒有串 null。串中間夾的基本牌不算張數
  state(me, first) {
    const s = finSpot(me.slot, first.u), K = me.strk, base = !CARD_COL[first.id], r = base ? K && finSpot(me.slot, K.u0) : s && (!s.i || (K && K.u0 === s.run.us[0] && K.next === s.i)) ? s : null; if (!r) return null;
    const left = r.len - (base ? K.next : s.i); return { c: r.run.c, left, last: left === 1 && !base };
  },
  // 第一張小圖底下一行字（render.js drawNextCards 已經 upright；x、y＝小圖左下角）：「再 2 張 放衝」，數字連這張算；最後一張寫「這張打完」。斷了寫為什麼
  pips(ctx, me, first, x, y) {
    const G = 1 / CFG.VIEW.worldPx, at = L => [x + 40, y + 13 * G, L], B = this.brk;
    if (B) { wordLine(ctx, ...at([{ t: `斷了・${B.why}`, h: 10, c: '#9e9287' }]), Math.max(0, 1 - B.t / 0.7), 1); return; }
    const S = this.state(me, first); if (!S) return; const F = FIN_COLS[S.c];
    wordLine(ctx, ...at([S.last ? { t: '這張打完', h: 10, c: '#f3e6cc' } : { t: `再 ${S.left} 張`, h: 10, c: '#cbbeb3' }, { t: `放${F.name}`, h: 10, c: F.col }]), 1, 1);
  },
  // 下一招小圖上緣的骨白小標籤（連放的第 2、3 張）
  aaChip(ctx, x, y, t) {
    const G = 1 / CFG.VIEW.worldPx; ctx.save(); ctx.font = `900 ${7 * G}px ${GAME_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(t).width + 6 * G; ctx.fillStyle = INK; ctx.fillRect(x - w / 2 - G, y - 6 * G, w + 2 * G, 11 * G); ctx.fillStyle = '#f3e6cc'; ctx.fillRect(x - w / 2, y - 5 * G, w, 9 * G); ctx.fillStyle = INK; ctx.fillText(t, x, y - 0.3 * G); ctx.restore();
  },
  // 收尾的名字：頭上「砸」往上飄淡掉；隊友的小一級、淡 0.6
  drawNames(ctx) {
    const G = 1 / CFG.VIEW.worldPx;
    for (const n of this.names) {
      const p = playerBySlot(n.s); if (!p || p.room !== (myRoom() || {}).id) continue;
      const v = (n.s !== Net.mySlot && R.ease.get('p' + n.s)) || p; if (Fx.nums.some(q => typeof q.v === 'string' && Math.abs(q.x - v.x) < 70 && v.y - q.y0 > 20 && v.y - q.y0 < 80)) n.up = 74; if (n.s === Net.mySlot) n.up = Math.max(n.up || 56, Notice.clear() * CFG.VIEW.worldPx);   // 頭上已經有一句（護甲砸出去、連擊）：再往上一行
      const F = FIN_COLS[n.c], mate = n.s !== Net.mySlot, k = mate ? 0.8 : 1, x = n.t / (n.aa ? 0.5 : 0.6);
      ctx.save(); upright(ctx, v.x, v.y); ctx.globalAlpha = (x < 0.5 ? 1 : 2 - 2 * x) * (mate ? 0.6 : 1); ctx.translate(v.x, v.y - ((n.up || 56) + 10 * x) * G); ctx.lineJoin = 'round'; ctx.textBaseline = 'middle'; ctx.strokeStyle = INK; ctx.lineWidth = 2 * G;
      const word = (t, f, a, tx, ty, c) => { ctx.font = f; ctx.textAlign = a; ctx.strokeText(t, tx, ty); ctx.fillStyle = c; ctx.fillText(t, tx, ty); };
      if (n.aa) word(AA_NAME[2], `900 ${11 * k * G}px ${SERIF_FONT}`, 'center', 0, 0, '#f3e6cc');
      else word(F.name, `900 ${15 * k * G}px ${SERIF_FONT}`, 'center', 0, 0, F.col);
      ctx.restore();
    }
    ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic';
  },
};
