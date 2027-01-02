// DECKSTRIKE · price_fx.js：有代價的遺物第二批的畫面（畫面規範「有代價的遺物」）：蒙眼布、嗜血杯、雙色燭、骰子
//   只畫。規則那邊只多發兩個事件：cupsip { s, v, x0, y0 怪死的地方 }（嗜血杯回的血，不發 heal）、nopot { s }（帶著嗜血杯按 Q，自己那台）
//   雙色燭變強變弱：每台電腦看到誰放收尾就自己記上一個的顏色（last），不用同步
'use strict';
const WICK = {   // 火苗 7×11（三格輪流）、熄掉的燭芯冒煙 7×11
  on: [['...Y...', '...YY..', '..YYY..', '..YYYY.', '.YYBYY.', '.YYBBYO', 'OYBBBYO', 'OYBBBYO', 'OOYBYO.', '.OOOOO.', '...K...'], ['...Y...', '..YY...', '..YYY..', '.YYYY..', '.YYBYY.', 'OYBBYY.', 'OYBBBYO', 'OYBBBYO', '.OYBYOO', '.OOOOO.', '...K...'], ['.......', '...Y...', '..YYY..', '..YYY..', '.YYBYY.', 'OYBBYY.', 'OYBBBYO', 'OYBBBYO', 'OOYBYOO', '.OOOOO.', '...K...']],
  off: [['...H...', '..HH...', '..HB...', '...HH..', '...BH..', '...H...', '...K...', '.bbbbb.', '.bBBBb.', '.bBBBb.', '.bbbbb.'], ['....H..', '...HH..', '...BH..', '..HH...', '..HB...', '...H...', '...K...', '.bbbbb.', '.bBBBb.', '.bBBBb.', '.bbbbb.']],
};
// 一張格子圖畫在 (x, y)＝左上角，一格 k 點；ol＝外面描 1 格黑邊
function pricePix(g, rows, x, y, k, ol) {
  const P = (i, j) => rows[j] && RELIC_PAL[rows[j][i]];
  if (ol) { g.fillStyle = INK; rows.forEach((r, j) => [...r].forEach((c, i) => { if (P(i, j)) g.fillRect(x + (i - 1) * k, y + (j - 1) * k, 3 * k, 3 * k); })); }
  rows.forEach((r, j) => [...r].forEach((c, i) => { const q = P(i, j); if (q) { g.fillStyle = q; g.fillRect(x + i * k, y + j * k, k + 0.02, k + 0.02); } }));
}
const SIP = ['...R...', '...R...', '..RRR..', '.RRRRR.', '.RBRRr.', 'RBRRRrr', 'RRRRRrr', '.RRRrr.', '..rrr..'];   // 一滴血
const wickPix = (cd, t) => (cd > 0 ? WICK.on[Math.floor(t * 9) % 3] : WICK.off[Math.floor(t * 3) % 2]);
const wickOf = (last, c) => (!last ? 0 : last === c ? -1 : 1);   // 上一個收尾 last、這次要放 c：變強 1／變弱 -1
const TAIL_Y = [[0, 0], [1, 0], [0, 1], [-1, 0]];   // 布尾巴一格一格飄

const PriceFx = {
  t: 0, sips: [], gain: null, tug: 0, burns: [],
  reset() { this.sips = []; this.gain = null; this.tug = 0; this.burns = []; },
  now: {}, last: {},   // now：每個人正在放的收尾，1 變強、-1 變弱、0 平常；last：上一個收尾 { c 顏色, id 第幾次 }（換房間照記，沒帶雙色燭就忘掉）
  add(ev) {
    const m = ev.k === 'act' && !/\.[pq]/.test(ev.key) && /^f(\d+)@(\d+)/.exec(String(ev.key));
    if (m) { const S = finSpot(ev.s, +m[1]), L = this.last[ev.s]; if (!hasRelic(ev.s, 'candle') || !S) this.now[ev.s] = 0; else if (!L || L.id !== m[2]) { this.now[ev.s] = wickOf(L && L.c, S.run.c); this.last[ev.s] = { c: S.run.c, id: m[2] }; } }   // 同一次的再一次（厚葬第二次）照第一次
    if (ev.k === 'cupsip') this.sips.push({ s: ev.s, v: ev.v, x: ev.x0, y: ev.y0, t: 0 });
    if (ev.k === 'nopot' && ev.s === Net.mySlot) this.tug = 0.3;
  },
  update(dt) {
    for (const k in this.last) if (!hasRelic(+k, 'candle')) delete this.last[k];
    this.t += dt; this.tug = Math.max(0, this.tug - dt);
    for (const q of this.sips) { q.t += dt; if (q.t >= 0.5 && !q.in) { q.in = 1; const p = FinFx.at(playerBySlot(q.s) || q); Fx.burst(p.x, p.y - 20, 7, '#6bff8f', 90, 0.45, 3); if (q.s === Net.mySlot) this.gain = { v: (this.gain && this.gain.t < 0.25 ? this.gain.v : 0) + q.v, t: 0 }; } }
    this.sips = this.sips.filter(q => !q.in); if (this.gain && (this.gain.t += dt) > 0.5) this.gain = null;
    for (const q of this.burns) q.t += dt; this.burns = this.burns.filter(q => q.t < (q.cd > 0 ? 0.5 : 0.7));
  },
  // ---------- 蒙眼布 ----------
  skull(ctx, x, y, k) {   // 遺物圖那顆蒙著眼的頭骨；後面兩條布尾巴會飄
    const [a, b] = TAIL_Y[Math.floor(this.t * 5) % 4], P = (i, j, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x + i * k, y + j * k, w * k, h * k); };
    pricePix(ctx, RELIC_PIX.blind.map(r => r.slice(0, 11) + '...'), x, y, k);
    for (const [j, d, n] of [[4, a, 4], [6, b, 3]]) { P(10, j - 1, 2, 4, INK); P(11, j - 1 + d, n + 1, 4, INK); P(10, j, 2, 2, '#8a78a8'); P(11, j + d, n, 2, j > 4 ? '#6a5a88' : '#8a78a8'); }
  },
  // 牌堆：不寫第幾招，整疊用同一條布綁起來
  deck(ctx, px, py) {
    const B = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(px + x, py + y, w, h); };
    B(24, 0, 12, 86, INK); B(26, 0, 8, 86, '#6a5a88'); B(26, 0, 2, 86, '#8a78a8'); B(0, 36, 64, 14, INK); B(0, 38, 64, 10, '#8a78a8'); B(0, 46, 64, 2, '#4e4268');
    B(20, 32, 20, 22, INK); B(22, 34, 16, 18, '#8a78a8'); B(22, 48, 16, 4, '#4e4268'); B(26, 38, 8, 2, '#b8a8d0');
  },
  // 現在這張：牌位照舊、裡面是蒙著眼的頭骨；出招那一下跳 2 點
  card(ctx, me, x, y, w, h) {
    ctx.fillStyle = '#16100c'; ctx.fillRect(x + 8, y + 8, w - 16, h - 16); ctx.strokeStyle = '#4a3e32'; ctx.lineWidth = 1; chamferRect(ctx, x + 12.5, y + 12.5, w - 25, h - 25, 5); ctx.stroke();
    this.skull(ctx, x + w / 2 - 47, y + h / 2 - 41 - (me.act && me.act.t < 0.1 ? 4 : 0), 6);
  },
  // 角色旁邊：同樣一塊小石板，裡面是小的那顆，不寫招名
  pip(ctx, me, x, y) {
    const w = 38, h = 34, over = W.enemies.some(e => { const v = viewPos(e); return v.x > x - e.r && v.x < x + w + e.r && v.y > y - e.r * 2 && v.y < y + h + e.r; }); ctx.globalAlpha = over ? 0.35 : 0.9;
    ctx.fillStyle = 'rgba(43,35,28,0.92)'; chamferRect(ctx, x, y, w, h, 5); ctx.fill(); ctx.strokeStyle = '#4a3e32'; ctx.lineWidth = 1.5; ctx.stroke();
    this.skull(ctx, x + 5, y + 3, 2); ctx.globalAlpha = 1; return w;
  },
  // ---------- 嗜血杯 ----------
  // 水瓶圓鈕上兩條鐵鍊交叉鎖住；按 Q：左右抖 2 下、鍊子閃骨白
  chains(ctx, x, y, r) {
    const q = this.tug > 0, sh = q ? [3, -3, 2, -2, 1, -1][Math.floor((0.3 - this.tug) / 0.05)] || 0 : 0; ctx.save(); ctx.beginPath(); ctx.arc(x, y, r - 1, 0, 7); ctx.clip(); ctx.translate(x + sh, y);
    const R = (a, b, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(a), Math.round(b), w, h); }, hi = q ? '#f3e6cc' : '#c8cbd0', lo = q ? '#cbbeb3' : '#767b86';
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const X = s > 0 ? 6 + i * 9 : -16 - i * 9, Y = -9;   // 一節一節：正的是圈、側的是一條
      if (i % 2) { R(X - 3, Y + 1, 16, 8, INK); R(X - 1, Y + 3, 12, 4, lo); R(X - 1, Y + 3, 12, 2, hi); } else { R(X - 2, Y - 1, 14, 12, INK); R(X, Y + 1, 10, 8, lo); R(X, Y + 1, 10, 2, hi); R(X, Y + 1, 2, 8, hi); R(X + 3, Y + 4, 4, 2, INK); } }
    R(-7, -13, 14, 8, INK); R(-5, -11, 10, 2, hi); R(-5, -11, 2, 6, hi); R(3, -11, 2, 6, lo); R(-9, -7, 18, 13, INK); R(-7, -5, 14, 9, '#d8a040'); R(-7, -5, 14, 2, '#ffd84d'); R(-7, 2, 14, 2, '#8f6224'); R(-1, -3, 2, 4, INK);   // 鎖
    ctx.restore();
  },
  // 打死怪：三滴血從怪身上飛回自己；到了冒綠點（跟別的回血一樣），不跳數字
  drawSips(ctx) {
    const G = 1 / CFG.VIEW.worldPx;
    for (const q of this.sips) { const P = playerBySlot(q.s); if (!P) continue; const p = FinFx.at(P);
      for (let i = 0; i < 3; i++) for (let j = 3; j >= 0; j--) {
        const u = (q.t - i * 0.05 - j * 0.022) / 0.4; if (u <= 0 || u >= 1) continue; const e = u * u * (3 - 2 * u), a = (i - 1) * 26 * G * Math.sin(u * Math.PI), dx = p.x - q.x, dy = p.y - 16 - q.y, L = Math.hypot(dx, dy) || 1;
        const x = Math.round((q.x + dx * e - dy / L * a) / G) * G, y = Math.round((q.y - 10 + dy * e + dx / L * a - Math.sin(u * Math.PI) * 30 * G) / G) * G, s = 5 - j;
        if (!j) pricePix(ctx, SIP, x - 3.5 * G, y - 5 * G, G, 1);
        else { ctx.fillStyle = j > 1 ? '#8e1f28' : '#c8303a'; ctx.fillRect(x - s / 2 * G, y - s / 2 * G, s * G, s * G); }
      } }
  },
  // 自己血條：剛喝進來的那一小段閃骨白
  bar(ctx, me, x, y, w, h) { const q = this.gain; if (!q || Math.floor(q.t * 10) % 2 === 1 && q.t > 0.2) return; const k = clamp(me.hp / me.maxhp, 0, 1), d = Math.max(8, w * q.v / me.maxhp); ctx.fillStyle = '#f3e6cc'; ctx.fillRect(x + w * k - d, y - 1, d, h + 2); },
  // ---------- 雙色燭 ----------
  // 角色旁邊那行字前面（x＝火苗連黑邊的右緣）：要放的這串會變強＝火苗、會變弱＝熄掉冒煙
  wick(ctx, me, c, x, y) { const cd = hasRelic(me.slot, 'candle') ? wickOf((this.last[me.slot] || {}).c, c) : 0, G = 1 / CFG.VIEW.worldPx; if (cd) pricePix(ctx, wickPix(cd, this.t), x - 10 * G, y - 11 * G, 1.25 * G, 1); },
  // 收尾落地：變強＝一圈火苗竄起來；變弱＝幾團灰煙
  land(v, r, cd, s) { if (cd) this.burns.push({ x: v.x, y: v.y, r, cd, t: 0, al: s === Net.mySlot ? 1 : 0.6 }); },   // al：隊友的淡一點，跟他的收尾名字一樣
  drawBurns(ctx) {
    const G = 1 / CFG.VIEW.worldPx;
    for (const q of this.burns) { const n = q.cd > 0 ? 9 : 5;
      for (let i = 0; i < n; i++) { const a = i / n * TAU + 0.3, R = Math.min(q.r, 62 * G) * (q.cd > 0 ? 0.9 : 0.5), x = q.x + Math.cos(a) * R, y = q.y + Math.sin(a) * R;
        ctx.save(); upright(ctx, x, y); ctx.globalAlpha = q.al;
        if (q.cd > 0) { const u = clamp((q.t - (i % 3) * 0.03) / 0.44, 0, 1), k = u < 0.2 ? 1 + u * 5 : u < 0.6 ? 2 : u < 0.85 ? 1 : 0; if (u > 0 && k) { const s = (k >= 1.6 ? 2 : 1) * G, rows = WICK.on[(Math.floor(q.t * 14) + i) % 3].slice(0, 10); pricePix(ctx, rows, x - 3.5 * s, y - (10 + 6 * u) * s, s, 1); } }
        else { const u = q.t / 0.7, s = Math.round(3 + 5 * u) * G, Y = y - (4 + 26 * u) * G; ctx.globalAlpha = (u < 0.6 ? 0.85 : 0.45) * q.al; ctx.fillStyle = '#3a342e'; ctx.fillRect(x - s - G, Y - s - G, 2 * s + 2 * G, 2 * s + 2 * G); ctx.fillStyle = i % 2 ? '#8f8a82' : '#6e6860'; ctx.fillRect(x - s, Y - s, 2 * s, 2 * s); ctx.fillStyle = '#b8b4ac'; ctx.fillRect(x - s, Y - s, s, 2 * G); }
        ctx.restore(); } }
    ctx.globalAlpha = 1;
  },
};

// ---------- 骰子：打完直接給兩個 ----------
const DIE = { 1: [[3, 3]], 2: [[1, 1], [5, 5]], 3: [[1, 1], [3, 3], [5, 5]], 4: [[1, 1], [5, 1], [1, 5], [5, 5]], 5: [[1, 1], [5, 1], [3, 3], [1, 5], [5, 5]], 6: [[1, 1], [5, 1], [1, 3], [5, 3], [1, 5], [5, 5]] };
const dieURL = (n, red) => pxURLCache.get('die' + n + red) || (() => { const c = newCv(11, 11), g = c.getContext('2d'), R = (x, y, w, h, q) => { g.fillStyle = q; g.fillRect(x, y, w, h); }; R(1, 0, 9, 11, INK); R(0, 1, 11, 9, INK); R(1, 1, 9, 9, red ? '#c8303a' : '#f3e6cc'); R(1, 9, 9, 1, red ? '#8c2a28' : '#b8a88c'); R(9, 1, 1, 9, red ? '#8c2a28' : '#b8a88c'); for (const [x, y] of DIE[n]) R(x + 1, y + 1, 2, 2, red ? '#f3e6cc' : INK); const u = c.toDataURL(); pxURLCache.set('die' + n + red, u); return u; })();
const DiceUI = {
  // 兩顆骰子滾進來 0.45 秒停住 → 兩張牌翻開 → 收下，備用區那兩張亮 0.6 秒金框。停著不會浮起來、沒有數字鍵：不是要你選
  stage(o, more) {
    o.at = o.at || performance.now(); const t = ((performance.now() - o.at) / 1000).toFixed(2), N = [5, 3, 6, 2];
    const it = o.list.map((c, i) => `<div class="pick dpick" style="--t:-${t}s"><img class="die" src="${dieURL(N[i % 4], i % 2)}" alt="" style="--t:-${t}s;--d:${i ? 1 : -1}"><div class="dflip" style="--t:-${t}s;--i:${i}"><div class="dback"></div>${o.k === 'card' ? cardHTML(c, 'l', '', '', '', { where: '選牌', ch: Run.chars[Net.mySlot] }) : boostTile(c, '')}</div>${FinUI.offerTag(c)}</div>`).join('');
    return [`骰子給你這 ${o.list.length} ${o.k === 'card' ? '招' : '張'}`, '都給你，收下放進備用區', '', `<div class="picks dice">${it}</div><button class="btn dtake" data-pick="0,0"><span class="key">空白</span>${more ? `收下，還有 ${more} 份` : '收下'}</button>`];
  },
  // 每次重畫面板：還沒收下時記住備用區有誰，收下之後多出來的亮金框
  mark(o) {
    const L = [...document.querySelectorAll('#panel .bbag .bc')], now = performance.now(); if (o && o.dice) this.had = new Set(L.map(e => e.dataset.bu)), this.at = 0;
    const N = this.had ? L.filter(e => !this.had.has(e.dataset.bu)) : []; if (!N.length && !(o && o.dice)) { this.had = null; return; } if (o && o.dice) return;
    this.at = this.at || now; const left = 600 - (now - this.at); if (left <= 0) { this.had = null; return; } for (const e of N) { e.classList.add('dnew'); setTimeout(() => e.classList.remove('dnew'), left); }
  },
};
// 牌組畫面：收尾牌子最後面一個火苗（上一串不同色，變強）或熄掉的（同色，變弱）；一輪接一輪，第一串看最後一串
const wickURL = cd => pxURLCache.get('wick' + cd) || (() => { const c = newCv(9, 13); pricePix(c.getContext('2d'), wickPix(cd, 0), 1, 1, 1, 1); const u = c.toDataURL(); pxURLCache.set('wick' + cd, u); return u; })();
const wickTag = (r, ms) => { const k = finCandle(r.us, ms); return k === 1 ? '' : `<img class="wick" src="${wickURL(k > 1 ? 1 : -1)}" alt="">`; };   // 乘多少：finish_ui.js finCandle
