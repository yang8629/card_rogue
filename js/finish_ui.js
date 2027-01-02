// DECKSTRIKE · finish_ui.js：同色連成一串的畫面（畫面規範「同色連成一串」）：牌的顏色、左鍵排底下的線和收尾牌子、串框（每一串幾招、收尾約幾點、拖牌會變怎樣）、三選一的石板、戰鬥中的菱形、收尾的動作和名字
//   顏色、名字、圖示、哪種動作都查 finish.js 的 FIN_COLS
'use strict';

const rowR = () => rowRule(Net.mySlot);   // 我的遺物改了哪裡算一串
// 改牌組規則的遺物：串框最下面那句（帶好幾個只寫第一個）
const ROW_FOOT = { cloth: '染血布：基本牌算前一張的顏色', bones: '雙生骨：同一招也算張數', loop: '頭尾相連：最後一串接回第一串', seal: '封棺：收尾先存著，按右鍵一次放', thick: '厚葬：4 招以上放兩次', light: '輕裝：打完一輪不用停' };
const rowRel = id => hasRelic(Net.mySlot, id);
const pctT = v => Math.round(v * 100) + '%';
// 收尾的比例（乘過這個角色的 finChar）；祕術師紅沒有傷害，寫毒
const finCh = () => Run.chars[Net.mySlot], finShow = (n, c) => finPct(n, c) * (CFG.FINISH.finChar[finCh()] || 1), finTox = c => !!((FIN_KIT[finCh()] || {})[c] || {}).tox;
// 雙色燭：這串的收尾要乘多少（一輪接一輪：跟上一串比，第一串看最後一串）；沒帶＝1
const finCandle = (us, ms) => { if (!rowRel('candle')) return 1; const R = finRuns(ms, rowR()), i = R.findIndex(r => r.us.includes(us[0])); return i < 0 ? 1 : candleK(R[(i - 1 + R.length) % R.length].c, R[i].c); };
// 這串大概打幾點：牌上的數字加起來（連放的「多一下」也算；爆擊看運氣不算）× 比例，最少＝基本牌打一下（finLow，跟 finDef 一樣；raw＝不補，看有沒有補到）。us 這串有誰、L 那排招式（可以是還沒放下去的樣子）
const finAbout = (us, c, L, raw) => {
  const p = playerBySlot(Net.mySlot), ms = L.filter(x => !isBoost(x)), AA = aaCount(ms), R = rowR(), P = duoOf(us, ms, R), T = triOf(us, ms, R), kinds = (finChains(ms, R).find(r => r.us.includes(us[0])) || { n: 0 }).n;
  const sum = (T ? T.flatMap(r => r.us).concat(us) : P ? P.us.concat(us) : us).reduce((t, u) => { const i = ms.findIndex(m => m.u === u), d = realDmg(ms[i], p, false, null, finCh(), ms); return t + d + (AA[i] === 1 ? Math.round(d * CFG.FINISH.aa.part) : 0); }, 0);   // 接在別色後面：兩串加起來
  const A = altOf(p, 'fin'), v = (P && kinds >= finMin(R) ? (T ? CFG.FINISH.duo.tri : CFG.FINISH.duo.pct) * (CFG.FINISH.finChar[finCh()] || 1) : finShow(kinds, c)) * sum * (A ? A.body : 1);
  return Math.round(raw ? v : Math.round(Math.max(v, finLow(Net.mySlot, finCh()))) * finCandle(us, ms));
};
// 這串的毒大概幾層：每一下打中都算（連放的多一下也算），接在別色後面的加上前一串
const finPois = (us, L) => {
  const ms = L.filter(x => !isBoost(x)), AA = aaCount(ms), R = rowR(), P = duoOf(us, ms, R), T = triOf(us, ms, R), n = d => (d.poison || 0) + (d.parts || []).reduce((t, x) => t + (x.poison || 0), 0);
  return Math.round((T ? T.flatMap(r => r.us).concat(us) : P ? P.us.concat(us) : us).reduce((t, u) => { const i = ms.findIndex(m => m.u === u), d = cardDef(ms[i], finCh()); return t + n(d) + (AA[i] === 1 ? d.poison || 0 : 0); }, 0) * finCandle(us, ms));
};
// 收尾打多少，連插在最後一張（雙色：還有前一串最後一張）的強化一起算：tot 全部、say 拆開寫（22＋11＝再一次多的那下）；祕術師紅是毒幾層
const finLook = (us, c, rw) => {
  const L = rw.left.filter(x => !isBoost(x)), tox = finTox(c), base = tox ? finPois(us, L) : finAbout(us, c, L), P = duoOf(us, L, rowR()), E = eatOf(rw).eat, last = u => (E[u] || []).map(x => rw.left.find(q => q.u === x));
  const fx = boostSum([...last(us[us.length - 1]), ...(P ? last(P.us[P.us.length - 1]) : [])]), each = tox ? base : Math.round(base * CFG.BOOST.again), boom = tox ? 0 : Math.round(base * fx.quake);
  return { tot: base + each * fx.again + boom, say: `${base}${fx.again ? `＋${each}${fx.again > 1 ? `×${fx.again}` : ''}` : ''}${boom ? `＋炸 ${boom}` : ''}` };
};
const finSay = (tox, v) => (tox ? `疊 ${v} 層毒` : `多打 ${v}`);
const finColOf = c => (c && !isBoost(c) && FIN_COLS[CARD_COL[c.id]]) || null;
const finVars = c => { const F = finColOf(c); return F ? `--cc:${F.col};--cb:${F.body}` : ''; };
const finCls = c => (finColOf(c) ? ' fc' : ' f0');
const finImg = (c, k = 2) => pxImg(((FIN_KIT[finCh()] || {})[c] || {}).icon || FIN_COLS[c].icon, k);
const AA_CLASP = '<i></i><i></i>';   // 連放：兩個扣在一起的框
const finRep = (r, ms) => { const seen = {}, L = []; for (const u of r.us) { const id = ms.find(x => x.u === u).id; if (seen[id]) L.push(u); seen[id] = 1; } return L; };   // 這串裡重複的是哪幾張

const FinUI = {
  names: [],   // 收尾出手：頭上的字 { s, c, t }
  brk: null,   // 自己的串斷了：{ c, n, done, why, t }

  // ---------- 牌組：左鍵排 ----------
  title(rw, used, hint) {
    return `<div class="hand-title">左鍵 <b>${rw.left.filter(c => !isBoost(c)).length}${rowRel('light') ? `<small>／${CFG.FINISH.light}</small>` : ''}</b> 招${Run.train ? `<small>・</small>強化格 <small>${used}</small>` : BoostUI.known(rw) ? `<small>・</small>強化格 <span class="hcells">${Array.from({ length: Math.max(used, rw.cap) }, (_, i) => `<i class="${i < used ? 'on' : ''}"></i>`).join('')}</span>` : ''}${hint ? `<span class="hint">${hint}</span>` : ''}</div>`;
  },
  // 畫左鍵排。rw2：拖牌中放下去之後的樣子，跟現在的比：新接上的線淡＋虛線框、斷掉的灰虛線、收尾牌子 ▲▼；u：拖著的那張
  drawRow(rw, rw2, u) {
    const box = document.querySelector('#panel [data-zone="left"] .bcards'); if (!box) return;
    const now = rw2 || rw, G = finGroups(now.left).filter(g => g.m), ms = G.map(g => g.m), z = box.currentCSSZoom || 1, cs = getComputedStyle(box), qg = parseFloat(cs.getPropertyValue('--qg')), per = Math.max(1, Math.floor((box.clientWidth + qg) / (parseFloat(cs.getPropertyValue('--qw')) + qg))), min = finMin(rowR());
    const info = R => { const m = {}, L = R.left.filter(c => !isBoost(c)); for (const r of finChains(L, rowR())) { const rep = finRep(r, L); r.us.forEach((x, i) => { m[x] = { r, i, n: r.n, rep: rep.includes(x) && !rowR().includes('b'), last: i === r.us.length - 1 }; }); } return m; };
    const N = info(now), O = rw2 ? info(rw) : N, AA = aaCount(ms), wasL = rw.left.filter(c => !isBoost(c)), was = Object.fromEntries(aaCount(wasL).map((n, i) => [wasL[i].u, n]));
    const thru = i => { let a = i, b = i; while (a >= 0 && !N[G[a].m.u]) a--; while (b < G.length && !N[G[b].m.u]) b++; const x = a >= 0 && N[G[a].m.u], y = b < G.length && N[G[b].m.u]; return x && y && x.r === y.r && x.n >= min ? FIN_COLS[x.r.c] : null; };
    const TS = triSet(now.left), inT = TS ? TS.P.concat(TS.r).flatMap(r => r.us) : [], t0 = G.findIndex(g => g.m.u === inT[0]), t1 = G.findIndex(g => g.m.u === inT[inT.length - 1]), oldT = !rw2 || triSet(rw.left);
    const rows = this.boxRows(rw, rw2), cell = (g, i) => {
      const c = g.m, S = N[c.u], F = S && FIN_COLS[S.r.c], nx = G[i + 1], row = nx && (i + 1) % per !== 0;
      let rail = '<div class="qrail none"></div>';
      if (S && S.n >= min) {
        const w = O[c.u], next = S.r.us[S.i + 1], old = !rw2 || S.last ? true : w && w.r.us[w.i + 1] === next, had = w && w.n >= min, q = rows.find(x => x.b && x.b.us[0] === S.r.us[0]);
        const dc = S.last && q.duo ? `<em class="duochip${rw2 && !q.duoA ? ' new' : ''}" style="--pc:${FIN_COLS[q.duo.c].col}">${DUO[q.duo.c].w(finCh())}</em>` : '', aft = dc && DUO[q.duo.c].after;
        const T3 = TS && TS.r.us[0] === S.r.us[0] && TS;
        const fin = S.last ? `<span class="qfin${T3 ? ' tri' + (i % per ? '' : ' l0') : ''}${q.ok > 0 ? ' new' : q.ok < 0 ? ' dn' : ''}" data-us="${S.r.us.join()}" data-info="${esc(this.finInfo(S.r, ms))}">${rowRel('seal') ? '<b class="keep">存</b>' : ''}${aft ? '' : dc}${finImg(S.r.c)}${T3 ? triChip(T3.cs, finCh()) : `<b>${finName(S.r.c, finCh())}</b>`}<b>${finTox(S.r.c) ? '毒' : q.db}</b>${aft ? dc : ''}${rowRel('thick') ? '<b class="x2">放兩次</b>' : ''}${rowRel('candle') ? wickTag(S.r, ms) : ''}</span>` : '';
        const hd = S.r.head || 0, back = hd && S.i === hd - 1, lp = back ? '<span class="qloop">接回第 1 張</span>' : hd && S.i === hd ? '<i class="qin"></i>' : '';   // 頭尾相連：最後一張寫接回去、第 1 張左邊一個進來的尖角
        rail = `<div class="qrail${S.rep ? ' rep' : ''}${S.last || back ? ' end' : row ? '' : ' wrap'}${rw2 && (!old || !had) ? ' prev' : ''}" style="--cc:${F.col}">${S.i === 0 && q.duo ? `<i class="qduo" style="--pc:${FIN_COLS[q.duo.c].col}"></i>` : ''}${fin}${lp}</div>`;
      } else if (S) rail = `<div class="qrail one${rw2 && O[c.u] && O[c.u].n >= min ? ' lost' : ''}" style="--cc:${F.col}">${S.last && S.n >= CFG.FINISH.min ? '<span class="qfin nofin"><b>不收尾</b></span>' : ''}</div>`;   // 厚葬：短的串不收尾
      const T = !S && thru(i); if (T) rail = `<div class="qrail thru${row ? '' : ' wrap'}" style="--cc:${T.col}"></div>`;
      const k = AA[i], pv = rw2 && k && was[c.u] !== k ? ' aaprev' : '', inf = k ? ` data-info="${esc(this.aaInfo(k))}"` : '', aa = k ? `<span class="aatag${pv}"${inf}>${AA_NAME[k]}</span>${i % per ? `<span class="aaclasp${pv}"${inf}>${AA_CLASP}</span>` : ''}` : '';
      const dn = nx && N[nx.m.u], cut = row && S && dn && S.r !== dn.r && !(dn.n >= min && duoOf(dn.r.us, ms, rowR())) ? '<i class="qcut"></i>' : '', asc = S && !CARD_COL[c.id] ? `<span class="asc" style="--cc:${F.col}">算${F.cn}</span>` : '';
      return `<div class="qs${rw2 && c.u === u ? ' dim' : ''}">${BoostUI.cardHTML(c, 'left', RoomUI.pickMode)}${rail}${TS && i >= t0 && i <= t1 ? `<i class="q3${i === t0 ? ' t0' : ''}${i === t1 ? ' t1' : row ? '' : ' tw'}${oldT ? '' : ' new'}"></i>` : ''}${cut}${aa}${asc}</div>`;
    };
    box.innerHTML = G.map(cell).join('');
    if ((box.currentCSSZoom || 1) !== z) return this.drawRow(rw, rw2, u);   // 矮視窗排到 11 招才縮小：放進去才知道縮了，照新的寬度再排一次
    this.drawBox(rows, ms, now.left, rw2 ? rw.left : null);
  },
  // 框裡每一串一格：a 現在的串、b 放下去以後的串（沒拖牌＝同一個），da／db 大概幾點，ok 1 變好、-1 變差、0 沒變。舊的留在原位、新的接在後面，拖的時候不會跳來跳去
  boxRows(rw, rw2) {
    const min = finMin(rowR()), get = R => { const L = R.left.filter(c => !isBoost(c)), G = finGroups(R.left); return finChains(L, rowR()).map(r => { const K = r.n >= min ? finLook(r.us, r.c, R) : { tot: 0, say: '' }; return { r, d: K.tot, say: K.say, bs: ((G.find(g => g.m && g.m.u === r.us[r.us.length - 1]) || {}).b || []) }; }); };
    const A = get(rw), B = rw2 ? get(rw2) : A, used = new Set(), out = [], none = { r: null, d: 0, say: '', bs: [] };
    const duo = (x, L) => x.r && x.r.n >= min ? duoOf(x.r.us, L.left.filter(c => !isBoost(c)), rowR()) : null, hit = (d, L) => (d && d.c === 'R' && !finTox(d.c) && finCh() !== 'alch' ? Math.round(finAbout(d.us, d.c, L.left.filter(c => !isBoost(c))) * CFG.FINISH.duo.part) : 0);
    const add = (a, b) => { const na = a.r ? a.r.n : 0, nb = b.r ? b.r.n : 0; if (Math.max(na, nb) < CFG.FINISH.min) return; const v = (nb >= min) - (na >= min) || b.d - a.d || nb - na || (b.bs.length - a.bs.length) || !!duo(b, rw2 || rw) - !!duo(a, rw); const uA = duo(a, rw), uB = duo(b, rw2 || rw); out.push({ duo: uB, duoA: uA, duoD: hit(uB, rw2 || rw), c: (a.r || b.r).c, a: a.r, b: b.r, na, nb, da: a.d, db: b.d, say: b.say, bs: (nb >= min ? b : a).bs, newB: b.bs.filter(x => !a.bs.some(y => y.u === x.u)), ok: rw2 ? Math.sign(v) : 0 }); };
    for (const a of A) { let best = null, n = 0; for (const b of B) { const k = b.r.c === a.r.c && !used.has(b) ? b.r.us.filter(u => a.r.us.includes(u)).length : 0; if (k > n) { n = k; best = b; } } if (best) used.add(best); add(a, best || none); }
    for (const b of B) if (!used.has(b)) add(none, b);
    return out;
  },
  // 三色大招那一行（串框最上面，第三串就寫在這裡、下面不再列一次；q＝boxRows 那一筆）：接成了＝三塊顏色＋名字＋三串加起來大概幾點；有兩色以上的串、還沒接成＝還差什麼
  triLine(L, old, q, bs) {
    const ch = finCh(), S = triSet(L), S0 = old && triSet(old), ab = q => finSay(finTox(q.c), q.ok && q.da && q.da !== q.db ? `${q.da}→${q.db}` : q.say), cn = c => `<b style="color:${FIN_COLS[c].col}">${FIN_COLS[c].cn}</b>`;
    if (S) return `<div class="triline${q.ok > 0 ? ' up' : q.ok < 0 ? ' dn' : ''}" data-us="${S.r.us.join()}" data-info="${esc(this.finInfo(S.r, L.filter(c => !isBoost(c))))}">${triChip(S.cs, ch)}<span>${[...S.cs].map(cn).join('<u></u>')}　三串加起來</span><b class="v">${ab(q)}</b>${bs(q)}<small>${duoSay(S.cs[1], S.cs[2], ch)}</small></div>`;
    if (S0) return `<div class="triline off">${triChip(S0.cs, ch)}<span>斷了：三串沒接在一起，沒有${triWord(S0.cs[2], ch)}了</span></div>`;
    const R = finRuns(L.filter(c => !isBoost(c)), rowR()), has = [...new Set(R.map(r => r.c))], miss = Object.keys(FIN_COLS).filter(c => !has.includes(c)); if (has.length < 2) return '';
    return `<div class="triline off hint"><em class="trichip none"><i>三</i><i>色</i></em><span>${miss.length ? `再接一串${cn(miss[0])}，最後一個收尾三串一起算` : `紅、藍、黃三串要連著排，中間不能隔別的串`}</span></div>`;
  },
  drawBox(rows, ms, L, old) {
    const box = document.querySelector('#panel .finbox'); if (!box) return;
    const min = finMin(rowR()), rel = Object.keys(ROW_FOOT).find(rowRel);
    const S = triSet(L), t3 = S && rows.find(q => q.b && q.b.us[0] === S.r.us[0]), icons = q => (q.nb >= min && q.bs.length ? `<i>＋</i>${q.bs.map(b => `<img class="px bi${q.ok !== 0 && q.newB.some(x => x.u === b.u) ? ' new' : ''}" src="${boostIconURL(b.id)}" alt="">`).join('')}` : '');
    box.innerHTML = `${this.triLine(L, old, t3, icons)}<div class="fgrid">${rows.filter(q => q !== t3).map(q => {
      if (min > CFG.FINISH.min && q.nb < min && q.nb) return `<div class="fbc dn" style="--cc:${FIN_COLS[q.c].col}">${FIN_COLS[q.c].cn}串 ${q.nb} 招 → 不收尾，再 ${min - q.nb} 招才有</div>`;   // 厚葬：短的串
      const F = FIN_COLS[q.c], ch = q.ok !== 0, tox = finTox(q.c), n = ch && q.na !== q.nb ? `${q.na}→${q.nb}` : q.nb;
      const hurt = q.nb < min ? `沒有${finName(q.c, finCh())}了` : `${finName(q.c, finCh())} ${finSay(tox, ch && q.da && q.da !== q.db ? `${q.da}→${q.db}` : q.say)}${rowRel('thick') && !tox ? `＋${Math.round(q.db * CFG.FINISH.thick.part)}` : ''}`;
      const bs = icons(q);
      const D = q.duo || (q.nb >= min && q.duoA), say = D ? `<span class="dl${q.duo ? '' : ' off'}" style="--pc:${FIN_COLS[D.c].col}">${q.duo ? `<b>${FIN_COLS[D.c].cn}</b>接<b>${F.cn}</b>：${duoSay(D.c, q.c, finCh())}${q.duoD ? `，多打 ${q.duoD}` : ''}` : `沒接在${FIN_COLS[D.c].cn}串後面，不會${DUO[D.c].w(finCh())}了`}</span>` : q.b && q.b.head ? `<span class="dl floop">最後 ${q.b.head} 張＋下一輪前 ${q.b.us.length - q.b.head} 張</span>` : '';
      return `<div class="fbc${say ? ' duo' : ''}${q.ok > 0 ? ' up' : q.ok < 0 ? ' dn' : ''}" style="--cc:${F.col}"${q.b && q.nb >= min ? ` data-us="${q.b.us.join()}" data-info="${esc(this.finInfo(q.b, ms))}"` : ''}>${F.cn}串 ${n} 招${ch ? '　' : ' → '}${hurt}${bs}${q.duo ? `<em class="duochip" style="--pc:${FIN_COLS[q.duo.c].col}">${DUO[q.duo.c].w(finCh())}</em>` : ''}${say}</div>`;
    }).join('') || '<div class="fbc none">還沒有串</div>'}</div><small><span>同色連 ${min} 招以上，打完多放一招收尾</span>${rel ? `<span class="frel"><img src="${relicArtURL(rel, 48)}" alt="">${ROW_FOOT[rel]}</span>` : '<span>同一招不重複計算</span>'}</small>`;
  },
  // 停在收尾牌子上寫的：做什麼、多痛、再接一張變多少。ms＝這排招式
  finInfo(r, ms) {
    const F = FIN_COLS[r.c], n = r.n, m = r.us.length, kit = (FIN_KIT[finCh()] || {})[r.c], P = duoOf(r.us, ms, rowR()), T = triOf(r.us, ms, rowR()), a = finShow(n, r.c), b = finShow(n + 1, r.c), CK = finCandle(r.us, ms);
    return infoHTML(`收尾・${T ? triWord(r.c, finCh()) : finName(r.c, finCh())}`, `${F.cn}串`, `<li>打完這串${F.cn}，自動多放一招${kit ? `：${esc(kit.text)}` : ''}</li>${CK === 1 ? '' : `<li>雙色燭：跟上一個收尾${CK > 1 ? '不同' : '同'}色，再 ×${CK}</li>`}${P && !finTox(r.c) ? `<li>${T ? `傷害＝${T.concat(r).map(q => FIN_COLS[q.c].cn).join('、')}三串加起來` : `傷害＝${FIN_COLS[P.c].cn}串＋${F.cn}串加起來`} × ${pctT((T ? CFG.FINISH.duo.tri : CFG.FINISH.duo.pct) * (CFG.FINISH.finChar[finCh()] || 1))}</li>` : ''}${finTox(r.c) || P ? '' : `<li>傷害＝這 ${m} 張打出來的加起來 × ${pctT(a)}</li><li>${b > a ? `再多 1 招${F.cn} → ${pctT(b)}` : `${CFG.FINISH.min + F.pct.length - 1} 招以上，比例到頂了`}</li>`}${P ? `<li>前一串${FIN_COLS[P.c].cn}的收尾有放出來：${duoSay(P.c, r.c, finCh())}${P.c === 'R' ? `（前一個收尾的 ${pctT(CFG.FINISH.duo.part)}）` : ''}</li><li>${FIN_COLS[P.c].cn}串最後一張插的強化，這個收尾也有</li>` : ''}${!finTox(r.c) && finAbout(r.us, r.c, ms, 1) < finLow(Net.mySlot, finCh()) ? `<li>太少的話照基本牌打：${Math.round(finLow(Net.mySlot, finCh()))}</li>` : ''}`);
  },
  // 停在「多一下」「大招」標籤、扣環上寫的
  aaInfo(k) {
    const A = CFG.FINISH.aa, li = L => L.map(t => `<li>${t}</li>`).join(''), part = A.part === 0.5 ? '一半' : ' ' + pctT(A.part);
    return infoHTML(AA_NAME[k], '連放', k === 1 ? li([`同一招連著排，第 2 張多打一下，傷害${part}`, '再接 1 張同一招 → 第 3 張變大招']) : li([`第 3 張範圍大 ${pctT(A.big)}、把怪打暈 ${stunT(A.stun)} 秒`, '第 4 張重新算']));
  },
  // 停在收尾牌子上：這一串的牌都框起來
  chain(el) { const us = el ? el.dataset.us.split(',') : []; for (const q of document.querySelectorAll('#panel [data-zone="left"] .qs')) q.classList.toggle('chain', us.includes((q.querySelector('.bc') || { dataset: {} }).dataset.bu)); },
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
  // 強化建議插哪一串的最後一張（種類最多、還插得下的那串）；沒有＝undefined
  boostRun(L, ms) { return finRuns(ms, rowR()).sort((a, b) => b.n - a.n).find(q => finGroups(L).find(g => g.m && g.m.u === q.us[q.us.length - 1]).b.length < CFG.BOOST.eat); },
  // ---------- 三選一底下的石板 ----------
  offerTag(c) {
    const L = Run.rows[Net.mySlot].left, ms = L.filter(x => !isBoost(x)), min = finMin(rowR()), tag = (k, t, on) => `<div class="otag${on ? ' on' : ''}" style="--cc:${FIN_COLS[k].col}">${finImg(k)}${t}</div>`;
    if (isBoost(c)) {
      const r = this.boostRun(L, ms);
      return r ? tag(r.c, `<span>建議插 ${CARDS[ms.find(m => m.u === r.us[r.us.length - 1]).id].name}${r.n >= min ? '<i class="also">收尾也有效</i>' : ''}</span>`, 1) : '';
    }
    const k = CARD_COL[c.id], F = FIN_COLS[k]; if (!F) return '';
    const r = finChains(ms, rowR()).filter(q => q.c === k).sort((a, b) => b.n - a.n)[0], has = r && r.us.some(u => ms.find(m => m.u === u).id === c.id);
    return has ? tag(k, r.n >= min ? `${F.cn}串已有` : '已經有這招') : r ? tag(k, r.n >= min ? `${F.cn}串 +1 招` : `連成${F.cn}串`, 1) : tag(k, `還沒有${F.cn}串`);
  },

  // 開局選第一張招式（offer 的 first）：牌底下畫出「這張＋再拿同色的＝多放一招什麼」，一句話寫這色的收尾做什麼；沒有「都不要」
  firstStage(o, key) {
    const ch = finCh(), need = Array(CFG.FINISH.min - 1).fill(0);
    const items = o.list.map((c, i) => { const k = CARD_COL[c.id], F = FIN_COLS[k];
      return `<div class="pick" data-pick="0,${i}">${cardHTML(c, 'l', '', '', '', { where: '選牌', ch })}<div class="fst" style="--cc:${F.col}"><div class="fs-eq"><span class="fs-run"><i class="fs-m" style="background-image:url(${cardArtURL(c)})"></i>${need.map(() => `<i class="fs-m want">＋${F.cn}</i>`).join('')}</span><i class="fs-ar"></i>${finImg(k)}<b>${finName(k, ch)}</b></div><div class="fs-say">${esc(((FIN_KIT[ch] || {})[k] || {}).say || F.name)}</div></div>${key(i)}</div>`; }).join('');
    return ['選第一張招式', '<span class="fs-sub">先湊這個顏色：之後拿<b>同色</b>的排在一起，打完會<b>自動多放一招</b></span>', '', `<div class="picks first${o.list.length > 3 ? ' four' : ''}">${items}</div>${MetaUI.foot(o, 0)}<div class="fs-foot">選了直接裝進左鍵排，才能往前走</div>`];
  },

  // ---------- 戰鬥中 ----------
  add(ev) {   // render.js 的 Fx.add 先問這裡
    if (ev.k === 'finbreak' && ev.s === Net.mySlot) { const S = finSpot(ev.s, ev.u); if (S) this.brk = { c: S.run.c, n: S.n, done: ev.n, why: ev.why, t: 0 }; }
    if (ev.k !== 'act') return;
    const m = FIN_KEY.exec(String(ev.key).replace(FIN_JOIN, '$1')), S = m && m[3] == null && !m[7] && finSpot(ev.s, +m[1]);
    const o = !S && ev.k === 'act' && playerBySlot(ev.s), d = o && !/\.p/.test(ev.key) && moveDef(o, ev.key); if (d && d.aa === 2) this.names.push({ s: ev.s, aa: 1, t: 0 });   // 連放第 3 張
    if (S) { this.names.push(DuoFx.tag({ s: ev.s, c: S.run.c, t: 0, cd: PriceFx.now[ev.s], tri: (TriFx.on[ev.s] || {}).cs })); if (ev.s === Net.mySlot) this.brk = null; }
  },
  update(dt) {
    for (const n of this.names) n.t += dt; this.names = this.names.filter(n => n.t < (n.aa ? 0.5 : n.tri ? 0.9 : 0.6));
    if (this.brk && (this.brk.t += dt) > 0.7) this.brk = null;
  },
  reset() { this.names = []; this.brk = null; },
  // 小圖那張（first）在哪一串：{ c, left 連這張還要幾張, last 這張打完就放 }；沒有串 null。串中間夾的基本牌不算張數
  state(me, first) {
    const s = finSpot(me.slot, first.u), K = me.strk, base = !CARD_COL[first.id], r = base ? K && finSpot(me.slot, K.u0) : s && (!s.i || s.i === s.run.head || (K && K.u0 === s.run.us[0] && K.next === s.i)) ? s : null; if (!r) return null;
    const left = r.len - (base ? K.next : s.i); return { c: r.run.c, left, last: left === 1 && !base };
  },
  // 第一張小圖底下一行字（render.js drawNextCards 已經 upright；x、y＝小圖左下角）：「再 2 招 放衝」，數字連這張算；最後一張寫「這張打完」。斷了寫為什麼
  pips(ctx, me, first, x, y) {
    const G = 1 / CFG.VIEW.worldPx, at = L => [x + 40, y + 13 * G, L], B = this.brk;
    if (B) { wordLine(ctx, ...at([{ t: `斷了・${B.why}`, h: 10, c: '#9e9287' }]), Math.max(0, 1 - B.t / 0.7), 1); return; }
    const S = this.state(me, first); if (!S) return; const F = FIN_COLS[S.c];
    const P = duoNext(me), D = DUO[P], W1 = D && [{ t: D.w(me.char), h: 10, c: INK, bg: FIN_COLS[P].col }], go = { t: `放${finName(S.c, me.char)}`, h: 10, c: F.col }, TS = me.finTri === 2 && triSet(deckOf(me.slot)), T3 = TS && P && TS.r.us.includes(me.pile[0].u) && TS;   // 前一串帶過來的：前一色的小牌子，照先後放在「放衝」的前面或後面
    const left = wordLine(ctx, ...at([S.last ? { t: '這張打完', h: 10, c: '#f3e6cc' } : { t: `再 ${S.left} 招`, h: 10, c: '#cbbeb3' }, ...(D && !D.after ? W1 : []), ...(T3 ? [{ t: '放', h: 10, c: F.col }, { t: triWord(S.c, me.char), h: 11, c: INK, bg: [...T3.cs].map(c => FIN_COLS[c].col) }] : [go]), ...(D && D.after ? W1 : [])]), 1, 1);
    PriceFx.wick(ctx, me, S.c, left - 3 * G, y + 13 * G);   // 雙色燭：這個收尾會變強還是變弱
  },
  // 封棺：右鍵圓鈕正上方三格，存著的畫那色的收尾圖示＋2px 串色框（cx 中間、y 下緣）
  seals(ctx, me, cx, y) {
    const n = CFG.FINISH.seal.max, s = 28, g = 4, x0 = Math.round(cx - (n * s + (n - 1) * g) / 2), L = me.seal || [], Y = Math.round(y - s);
    for (let i = 0; i < n; i++) {
      const x = x0 + i * (s + g), S = L[i] && finSpot(me.slot, L[i].u), F = S && FIN_COLS[S.run.c]; ctx.fillStyle = INK; ctx.fillRect(x - 1, Y - 1, s + 2, s + 2); ctx.fillStyle = F ? F.col : '#4a3e32'; ctx.fillRect(x, Y, s, s); ctx.fillStyle = '#16100c'; ctx.fillRect(x + 2, Y + 2, s - 4, s - 4);
      if (F) { const P = ((FIN_KIT[me.char] || {})[S.run.c] || {}).icon || F.icon, k = 2, ox = Math.round(x + (s - P[0].length * k) / 2), oy = Math.round(Y + (s - P.length * k) / 2); P.forEach((r, j) => [...r].forEach((c, q) => { if (PX_PAL[c]) { ctx.fillStyle = PX_PAL[c]; ctx.fillRect(ox + q * k, oy + j * k, k, k); } })); }
    }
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
      const v = (n.s !== Net.mySlot && R.ease.get('p' + n.s)) || p; if (Fx.nums.some(q => typeof q.v === 'string' && Math.abs(q.x - v.x) < 70 && v.y - q.y0 > 20 && v.y - q.y0 < 80)) n.up = 74; if (n.s === Net.mySlot) n.up = Math.max(n.up || 56, Notice.clear() * CFG.VIEW.worldPx); const UP = n.s === Net.mySlot ? (n.up || 56) * G : MateFx.nameUp(p) + 28 + (n.up ? 18 * G : 0);   // 隊友：在他的名字上面，名字往上讓行時跟著走   // 頭上已經有一句（護甲砸出去、連擊）：再往上一行
      const F = FIN_COLS[n.c], mate = n.s !== Net.mySlot, k = mate ? 0.8 : 1, x = n.t / (n.aa ? 0.5 : n.tri ? 0.9 : 0.6);
      ctx.save(); upright(ctx, v.x, v.y); ctx.globalAlpha = (x < 0.5 ? 1 : 2 - 2 * x) * (mate ? 0.6 : 1); ctx.translate(v.x, v.y - UP - 10 * x * G); ctx.lineJoin = 'round'; ctx.textBaseline = 'middle'; ctx.strokeStyle = INK; ctx.lineWidth = 2 * G;
      const word = (t, f, a, tx, ty, c) => { ctx.font = f; ctx.textAlign = a; ctx.strokeText(t, tx, ty); ctx.fillStyle = c; ctx.fillText(t, tx, ty); };
      if (n.aa) word(AA_NAME[2], `900 ${11 * k * G}px ${SERIF_FONT}`, 'center', 0, 0, '#f3e6cc');
      else { const H = 21 * k * G; if (n.tri) [...triWord(n.c, p.char)].forEach((t, i) => word(t, `900 ${H}px ${SERIF_FONT}`, 'center', (i - 1) * H, -2 * G, FIN_COLS[n.tri[i]].col)); else { const H2 = Math.round(15 * k * (n.cd > 0 ? 1.4 : n.cd < 0 ? 0.8 : 1)) * G; word(finName(n.c, p.char), `900 ${H2}px ${SERIF_FONT}`, 'center', 0, 0, n.cd < 0 ? '#9e9287' : F.col); if (n.cd) { const z = n.cd > 0 ? 1.5 * G : G; pricePix(ctx, wickPix(n.cd, PriceFx.t), -3.5 * z, -H2 / 2 - 12 * z, z, 1); } } const D = DUO[n.duo]; if (D) word(D.w(p.char), `900 ${11 * k * G}px ${SERIF_FONT}`, D.after ? 'left' : 'right', (D.after ? 1 : -1) * (n.tri ? 34 : 11) * k * G, G, FIN_COLS[n.duo].col); }
      ctx.restore();
    }
    ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic';
  },
};
