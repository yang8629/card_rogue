// DECKSTRIKE · power_art.js：王的力量（畫面）。小圖示、全隊身上的樣子、按下去那一刻、下面的 F 圓鈕（規範「王的力量」）
//   只看：W.pow＝{ k 哪隻王, t 剩幾秒, dur 總長, by 誰按的 }（沒開＝null）、W.powUsed 這層用過了、powOf(p) 這個人帶哪隻（沒帶＝''）；規則 power.js
//   事件：PowerFx.cast(slot, k)＝按下去；PowerFx.hit(slot)＝蟲母硬殼擋到一下
'use strict';

// ---------- 16×16 圖示：圓鈕（放大 2 倍）、隊友那行、狀態列、頭上拿起來那個，都用這張 ----------
const POWER_PX = {
  mother: [{ b: '#7a5a34', h: '#a47e4a', d: '#4a3520', k: '#0a0705', e: '#d0ff7a', w: '#d8c9ad' }, ['................', '.....hhhhhb.....', '...hhbbbbbbbd...', '..hhbbbbbbbbbd..', '..hbbkebbkebbd..', '.hbkebbbbbbkebd.', '.hbkkbbbbbbkkbd.', '.hbbbbbbbbbbbbd.', '.hbbbbbbbbbbbdd.', '..hbbbbbbbbbbd..', '..dbbbbbbbbbdd..', '...ddbbbbbddd...', '...ww.dddd.ww...', '...www....www...', '....ww....ww....', '................']],
  queen: [{ b: '#565c78', h: '#8a90a8', d: '#343950', w: '#cfc3a6', k: '#1a1826', l: '#444a62' }, ['.w............w.', '..l..hhhhhb..l..', '..l.hbbbbbbd.l..', '...lbwwwwwwbl...', '...hwwwwwwwwd...', '..hbwkkwwkkwbd..', '..hbwkkwwkkwbd..', '..hbwwwkkwwwbd..', '..hbbwwwwwwbbd..', '..hbbwkwkwkbdd..', '...hbwkwkwkbd...', '...lbbbbbbbdl...', '..l.dbbbbbdd.l..', '.l...dddddd...l.', '.w............w.', '................']],
  worm: [{ b: '#7a4a4a', h: '#a86a62', d: '#523032', k: '#1a0a0c', w: '#e0d2b6' }, ['................', '.....hhhhbb.....', '...hhbbbbbbbd...', '..hbbwbbbwbbbd..', '..hbwwkkkwwbbd..', '.hbbkkkkkkkkbbd.', '.hwwkkkkkkkkwwd.', '.hbkkkkkkkkkkbd.', '.hbkkkkkkkkkkbd.', '.hwwkkkkkkkkwwd.', '.hbbkkkkkkkkbbd.', '..hbwwkkkwwbbd..', '..hbbwbbbwbbdd..', '...dbbbbbbbdd...', '.....dddddd.....', '................']],
  golem: [{ b: '#b3ac9c', h: '#e2dccb', d: '#7a7164', r: '#6a3a30', k: '#2a2018' }, ['................', '......h..h......', '...h..b..b..h...', '...b..h..h..b...', '...h..b..b..h...', '...bb.h..h.bb...', '....h.b..b.h....', '.h..bbhbbhbb....', '.bb..hbbbbbd..h.', '..hb.hbkkbbd.hb.', '...bbhbbbbbdbb..', '....bhbbbbbdb...', '.....dbbbbd.....', '......rrrr......', '......hd.hd.....', '......bd.bd.....']],
  priest: [{ b: '#565a66', h: '#8f96a6', d: '#343843', g: '#d0a650', o: '#7a5a28', w: '#c4cad4', k: '#0d0912' }, ['.......gg.......', '......g..o......', '.......go.......', '.....hhbbbd.....', '....hhbbbbbd....', '....hbbbbbbd....', '...hhbbbbbbbd...', '...hbbbbbbbbd...', '...hbbbbbbbbd...', '..gggggggggggg..', '..oooooooooooo..', '...wkkkkkkkkw...', '....wkkkkkkw....', '....wkkwkkkw....', '.....ww.wkw.....', '.........w......']],   // 滅燭罩，底下漏黑火
  king: [{ b: '#94702f', h: '#d0a650', d: '#5e4520', s: '#4fa3ff' }, ['................', '.......h........', '.......h........', '.h....hbb....h..', '.h....hbb....h..', '.hb.h.hbb.h.hb..', '.hb.hbhbbhb.hb..', '.hbbhbhbbhbbbb..', '.hbbbbhbbbbbbb..', '.hhhhhhhhhhhhh..', '.bbsbbbsbbbsbb..', '.bbsbbbsbbbsbb..', '.bbbbbbbbbbbbb..', '.ddddddddddddd..', '................', '................']],
};
const powerIcon = (k, grey) => { const id = k + (grey ? '|g' : ''), C = powerIcon.C || (powerIcon.C = {}); if (C[id]) return C[id]; const [pal, L] = POWER_PX[k], cv = newCv(16, 16), g = cv.getContext('2d'), on = (x, y) => L[y] && L[y][x] && L[y][x] !== '.';
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { if (on(x, y)) { let c = pal[L[y][x]]; if (grey) { const [r, q, b] = hexRGB(c), v = Math.round((r * 0.3 + q * 0.59 + b * 0.11) * 0.62); c = `rgb(${v + 4},${v},${v - 4})`; } g.fillStyle = c; g.fillRect(x, y, 1, 1); } else if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)) { g.fillStyle = INK; g.fillRect(x, y, 1, 1); } }
  return (C[id] = cv); };
const drawPowerIcon = (ctx, k, x, y, s, grey) => { const sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false; ctx.drawImage(powerIcon(k, grey), x, y, s, s); ctx.imageSmoothingEnabled = sm; };

// 開著：兩邊肩上各飄一支點著的小白蠟燭。放收尾：蠟從肩膀流下來包住身體（0.25 秒），硬掉、裂開掉下去（0.35 秒）
const shoulderCandle = (n, hot) => spriteOf(`pwcd|${n}|${hot ? 1 : 0}`, 22, g => { const { R } = obsPen(g, FLOOR_LOOK[0]); R(-2, -8, 5, 8, '#d8ccb0'); R(-2, -8, 2, 8, '#f6eed8'); R(2, -6, 1, 6, '#9c927a'); R(-3, -2, 7, 2, '#b8ad92'); R(0, -10, 1, 2, '#120e0c'); const h = hot ? 9 : 5 + n % 2; R(-1, -10 - h + 1, 3, h - 1, '#f4b45a'); R(0, -10 - h, 1, 2, '#f4b45a'); R(0, -12, 1, 2, '#fff4c8'); if (hot) R(-2, -14, 5, 4, '#ffd88a'); });
// k 1～6 流到哪：從兩肩往下一條一條，只蓋身體、不蓋臉
const waxCoat = k => spriteOf(`pwwx|${k}`, 40, g => { const q = new Pix(18, 34, 6), C = tone('#e4dabf'); q.shape(-13, -24, 13, 2, (X, Y) => { const i = Math.floor((X + 20) / 3), u = X / 11.5, top = -20 + 4 * u * u, gap = Math.abs(X) < 2.5 ? 3 : 0, end = top + 4 + (k / 6) * 15 * (0.35 + 0.75 * hash2(i, 2, 6)) - gap, m = mod(X + 20, 3); return Math.abs(u) > 1 || Y < top || Y > end || (Y > top + 5 && m < 1 && hash2(i, 5, 1) > 0.35) ? 0 : C[Y > end - 1.5 ? 3 : cIdx(0.78 - 0.3 * u * u - 0.16 * u + (m < 1 ? -0.18 : 0.06))]; }); q.to(g); });
const PowerFx = {
  casts: [], hits: {}, waxT: {}, trails: [], word: null, pos: {}, lag: {},
  reset() { this.casts = []; this.hits = {}; this.waxT = {}; this.trails = []; this.word = null; this.pos = {}; this.lag = {}; },
  // 最後 1.5 秒一閃一閃＝快沒了
  on(k) { const P = W.pow; if (!P || P.t <= 0 || (k && P.k !== k)) return 0; return P.t < 1.5 && P.t * 5 % 1 < 0.42 ? 0.25 : 1; },
  // 力量飄到這個人身上了沒（按的人馬上有，隊友晚 0.35 秒）
  got(p) { const P = W.pow; return !!P && (p.slot === P.by || P.dur - P.t > 0.35); },
  at(p) { return p.slot === Net.mySlot ? p : R.ease.get('p' + p.slot) || p; },
  cast(slot, k) { this.casts.push({ slot, k, t: 0 }); this.word = { slot, k, t: 0 }; },
  hit(slot) { this.hits[slot] = W.t; },
  wax(slot) { this.waxT[slot] = W.t; },   // 祭司的力量：這個人放了收尾、拿到護甲
  add(ev) { if (ev.k === 'power') this.cast(ev.s, ev.b); if (ev.k === 'powhit') this.hit(ev.s); if (ev.k === 'powwax') this.wax(ev.s); },
  update(dt) {
    for (const c of this.casts) c.t += dt; this.casts = this.casts.filter(c => c.t < 0.9); if (this.word && (this.word.t += dt) > 2.2) this.word = null;
    for (const q of this.trails) q.t += dt; this.trails = this.trails.filter(q => q.t < 0.55);
    if (this.on('worm')) for (const p of W.players) { if (!(p.dashT > 0) || p.down || p.gone) continue; const o = this.pos[p.slot]; if (!o || Math.hypot(p.x - o.x, p.y - o.y) > 17) { this.pos[p.slot] = { x: p.x, y: p.y }; this.trails.push({ x: p.x, y: p.y, t: 0, n: this.trails.length + Math.floor(p.x) }); } }
  },
  // ---------- 地上（畫在預兆紅圈底下、收尾的光底下）：按下去一圈淡淡的灰土 ----------
  ground(ctx) {
    const G = 1 / CFG.VIEW.worldPx;
    for (const c of this.casts) { const p = playerBySlot(c.slot), u = c.t / 0.4; if (!p || u >= 1) continue; const e = this.at(p); pxRing(ctx, e.x, e.y, (20 + 74 * (1 - (1 - u) ** 2)) * G, 0.62 * (1 - u), 'ash', 3, 4, { k: 'pwc' + c.slot }); }
  },
  // ---------- 站著的（照前後排）----------
  stand(ctx, stand) {
    const P = CFG.VIEW.worldPx, up = (x, y, f) => { ctx.save(); upright(ctx, x, y); f(); ctx.restore(); ctx.globalAlpha = 1; };
    for (const q of this.trails) stand.push([q.y - 2, () => up(q.x, q.y, () => { const h = q.t < 0.08 ? q.t / 0.08 : 1 - Math.max(0, q.t - 0.2) / 0.35; blit(ctx, mudSpr(q.n % 3, Math.max(1, Math.ceil(h * 4))), q.x, q.y); })]);
    // 祭司：蠟從肩膀流下來包住身體，硬掉、裂開掉下去（力量剛好用完也演完）
    for (const p of W.players) { const t = this.waxT[p.slot] == null ? 9 : W.t - this.waxT[p.slot]; if (p.down || p.gone || !(t >= 0 && t < 0.6)) continue; const e = this.at(p);
      stand.push([e.y + 0.72, () => up(e.x, e.y, () => { const f = clamp((t - 0.3) / 0.3, 0, 1); ctx.globalAlpha = 1 - f; blit(ctx, waxCoat(Math.max(1, Math.min(6, Math.ceil(t / 0.25 * 6)))), e.x, e.y + 3 * f / P); if (t > 0.3) for (let i = 0; i < 8; i++) { const an = i * TAU / 8, d = (12 + 16 * f) / P, h = 20 * (1 - f) + 14 * Math.sin(Math.PI * f) * hash2(i, 1, 4); ctx.globalAlpha = 1 - f * f; ctx.fillStyle = i % 2 ? '#f6eed8' : '#b8ad92'; ctx.fillRect(e.x + Math.cos(an) * d, e.y - h / P, 3 / P, 3 / P); } })]); }
    const k = W.pow && W.pow.t > 0 ? W.pow.k : '', a = this.on(); if (!k) return;
    if (k === 'golem') return void golemHands(ctx, stand, a);
    if (k === 'queen') { for (const e of W.enemies.concat(W.boss && W.boss.hp > 0 ? [W.boss] : [])) if (!(e.spawnT > 0) && !e.dead) stand.push([viewPos(e).y + 0.6, () => silkOn(ctx, e, a)]); return; }
    for (const p of W.players) {
      if (p.down || p.gone || !this.got(p)) continue; const e = this.at(p);
      if (k === 'mother') for (const q of this.plates(p)) stand.push([e.y + (q.s > 0 ? 0.7 : -0.7), () => this.plate(ctx, e, q, a)]);
      if (k === 'priest') for (const s of [-1, 1]) stand.push([e.y + 0.75, () => up(e.x, e.y, () => { ctx.globalAlpha = a; blit(ctx, shoulderCandle(Math.floor(W.t * 8 + s) % 2, W.t - (this.waxT[p.slot] ?? -9) < 0.3), e.x + s * 17 / P, e.y - (27 + Math.round(1.5 * Math.sin(W.t * 3 + s + p.slot))) / P); })]);
      if (k === 'worm') for (let i = 0; i < 6; i++) { const an = i * TAU / 6 + p.slot, u = mod(W.t * 1.7 + i * 0.37, 1), x = e.x + Math.cos(an) * 21 / P, y = e.y + Math.sin(an) * 20 / P; stand.push([y + 0.3, () => up(x, y, () => { ctx.globalAlpha = a; blit(ctx, clodSpr(i % 3), x, y - Math.max(0, Math.sin(u * Math.PI * 1.6)) * 9 / P); })]); }
      if (k === 'king') { const c = Math.cos(p.aim) < 0 ? 1 : -1; stand.push([e.y - 0.8, () => up(e.x, e.y, () => { ctx.globalAlpha = 0.45 * a; drawHero(ctx, Object.assign({}, p, { bare: 1 }), e.x + c * 13 / P, e.y - 2 / P, false, null); })]);
        stand.push([e.y + 0.7, () => up(e.x, e.y, () => { ctx.globalAlpha = 0.85 * a; blit(ctx, crownSpr(), e.x, e.y - ((p.slot === Net.mySlot ? 47 : 63) + Math.round(1.5 * Math.sin(W.t * 3 + p.slot))) / P); })]); }
    }
  },
  // 蟲母硬殼：四片繞著腰轉；剛擋到一下＝亮一下、往身上縮
  plates(p) { const h = this.hits[p.slot], hot = h != null && W.t - h < 0.16; return [0, 1, 2, 3].map(i => { const an = W.t * 1.5 + i * TAU / 4; return { c: Math.cos(an), s: Math.sin(an), hot }; }); },
  plate(ctx, e, q, a) { const P = CFG.VIEW.worldPx, x = e.x + q.c * (q.hot ? 15 : 20) / P; ctx.save(); upright(ctx, x, e.y); ctx.globalAlpha = a; blit(ctx, shellSpr(Math.round(q.c * 2), q.hot), x, e.y - (12 - q.s * 6) / P); ctx.restore(); },
  // 自己的前半圈：接在 Notice.drawSelf 後面（被光蓋到時自己會再畫一次，會把前面的殼蓋掉）
  mine(ctx, me) { const a = this.on('mother'); if (a && me && !me.down) for (const q of this.plates(me)) if (q.s > 0) this.plate(ctx, me, q, a); },
  // ---------- 最上面：頭上拿起戰利品、碎成幾點飄到隊友身上（收尾和傷害數字之前畫）----------
  over(ctx) {
    const P = CFG.VIEW.worldPx;
    for (const c of this.casts) {
      const p = playerBySlot(c.slot); if (!p) continue; const e = this.at(p), t = c.t, col = FX_RAMP[POWERS[c.k].ramp];
      if (t < 0.62) { const u = Math.min(1, t / 0.12), h = 44 + 14 * u * (2 - u); ctx.save(); upright(ctx, e.x, e.y); ctx.globalAlpha = t > 0.5 ? 1 - (t - 0.5) / 0.12 : 1; drawPowerIcon(ctx, c.k, e.x - 16 / P, e.y - (h + 16) / P, 32 / P, false); ctx.restore(); }
      for (const q of W.players) { if (q === p || q.down || q.gone) continue; const v = this.at(q); ctx.save(); upright(ctx, v.x, v.y); const T1 = CFG.VIEW.tilt, y0 = v.y + (e.y - v.y) * T1 - 40 / P, x0 = e.x; for (let i = 0; i < 6; i++) { const u = (t - 0.04 - i * 0.022) / 0.3; if (u <= 0 || u >= 1) continue; const k = u * u * (3 - 2 * u), x = x0 + (v.x - x0) * k, y = y0 + (v.y - 18 / P - y0) * k - Math.sin(Math.PI * u) * 16 / P + ((i & 1) ? 3 : -2) / P, s = (i < 2 ? 3 : 2) / P; ctx.fillStyle = i < 2 ? col[4] : col[3 - (i > 3 ? 1 : 0)]; ctx.fillRect(Math.round(x * P) / P, Math.round(y * P) / P, s, s); } ctx.restore(); }
    } ctx.globalAlpha = 1;
  },
  // ---------- 介面 ----------
  show: p => !!p && !!powOf(p) && !Run.train,
  // 下面那排最右邊，比大招小一圈（半徑 26），不發光
  disc(ctx, me, x, by, ky) {
    const P = W.pow && W.pow.t > 0 ? W.pow : null, used = !P && W.powUsed, r = 26, k = P ? P.k : powOf(me), tag = (s, c, w) => { ctx.fillStyle = INK; ctx.fillRect(x - w / 2 - 2, by + r - 13, w + 4, 20); ctx.fillStyle = c; ctx.fillRect(x - w / 2, by + r - 11, w, 16); ctx.font = '900 12px ' + GAME_FONT; ctx.textAlign = 'center'; ctx.fillStyle = INK; ctx.fillText(s, x, by + r - 2); };
    ctx.save(); ctx.textBaseline = 'middle'; ctx.fillStyle = used ? '#1c1712' : '#2b231c'; ctx.beginPath(); ctx.arc(x, by, r, 0, 7); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = P || used ? '#16100c' : '#9c8d76'; ctx.beginPath(); ctx.arc(x, by, r - 1.5, 0, 7); ctx.stroke();
    if (P) { ctx.lineWidth = 4; ctx.strokeStyle = '#d8c9ad'; ctx.beginPath(); ctx.arc(x, by, r - 2, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(P.t / P.dur, 0, 1)); ctx.stroke(); }
    ctx.globalAlpha = used ? 0.6 : 1; drawPowerIcon(ctx, k, x - 16, by - 17, 32, used); ctx.globalAlpha = 1;
    if (P) tag(String(Math.ceil(P.t)), '#f3e6cc', 16); else if (used) tag('下一層', '#b3a48c', 42);
    ctx.globalAlpha = P || used ? 0.45 : 1; keyCap(ctx, x, ky, 'F'); ctx.restore();
  },
  // 隊友那行：大招小圈後面 16 的小圖示；這層用過了變灰
  miniW(p) { return this.show(p) ? 22 : 0; },
  mini(ctx, p, x, y) { if (this.show(p)) drawPowerIcon(ctx, powOf(p), x, y - 8, 16, !!W.powUsed && !(W.pow && W.pow.t > 0 && W.pow.by === p.slot)); },
  // 自己的狀態列最前面那格：24 的圖示＋底下倒數條。回傳佔幾格寬
  status(ctx, x, y, s) { const P = W.pow; if (!P || P.t <= 0) return 0; plate(ctx, x, y, s, s, null, 3); drawPowerIcon(ctx, P.k, x + (s - 16) / 2, y + (s - 16) / 2, 16); ctx.fillStyle = '#16100c'; ctx.fillRect(x, y + s + 1, s, 2); ctx.fillStyle = '#d8c9ad'; ctx.fillRect(x, y + s + 1, s * P.t / P.dur, 2); return s + 4; },
  // 上面一條：誰借了哪隻王的力量（2.2 秒）
  line(ctx, w, y) {
    const q = this.word, p = q && playerBySlot(q.slot); if (!p) return; const T0 = POWERS[q.k], al = clamp(Math.min(q.t * 8, (2.2 - q.t) * 4), 0, 1), who = p.slot === Net.mySlot ? '' : p.name + ' ', a = `${T0.name}`, b = T0.text; ctx.save(); ctx.globalAlpha = al; ctx.textBaseline = 'middle'; ctx.font = '900 15px ' + GAME_FONT; const A0 = ctx.measureText(who).width, A1 = ctx.measureText(a).width, B1 = ctx.measureText(b).width, W0 = 16 + 24 + A0 + A1 + 12 + B1 + 16; let x = (w - W0) / 2;
    plate(ctx, x, y - 17, W0, 34, null, 8); drawPowerIcon(ctx, q.k, x + 14, y - 8, 16); x += 38; ctx.textAlign = 'left'; ctx.fillStyle = p.color; ctx.fillText(who, x, y + 1); ctx.fillStyle = '#f3e6cc'; ctx.fillText(a, x + A0, y + 1); ctx.fillStyle = '#9e9287'; ctx.fillText(b, x + A0 + A1 + 12, y + 1); ctx.restore();
  },
};
// 蟲母硬殼的一片（7 種角度縮寬）；hot＝剛擋到一下，亮一格
const shellSpr = (q, hot) => spriteOf(`pwsh|${q}|${hot ? 1 : 0}`, 24, g => { const { R } = obsPen(g, FLOOR_LOOK[0]), w = 13 - Math.abs(q) * 3, C = hot ? ['#e8d8b0', '#fff6e6', '#b89a62'] : ['#a47e4a', '#d8b478', '#6b4c2c']; for (let j = 0; j < 16; j++) { const n = Math.max(1, Math.round(w * (j < 2 ? 0.65 : j < 11 ? 1 : 1 - (j - 10) * 0.16))), x = -(n >> 1); R(x, -8 + j, n, 1, C[0]); R(x, -8 + j, n > 6 ? 2 : 1, 1, C[1]); if (n > 3) R(x + n - 2, -8 + j, 2, 1, C[2]); } if (w > 6) { R(-(w >> 1) + 1, -3, w - 2, 1, C[2]); R(-(w >> 1) + 1, 2, w - 2, 1, C[2]); } });
// 墓王的小皇冠：銀灰、不是金的（金的是大招）
const crownSpr = () => spriteOf('pwcr', 20, g => { const { R } = obsPen(g, FLOOR_LOOK[0]); R(-8, -4, 16, 4, '#9aa0ac'); R(-8, -4, 16, 1, '#e6e8ea'); R(-8, -1, 16, 1, '#5f646f'); for (const [x, h] of [[-8, 4], [-1, 6], [6, 4]]) { R(x, -4 - h, 2, h, '#c4cad4'); R(x, -4 - h, 1, h, '#ffffff'); } for (const x of [-5, 4]) R(x, -6, 1, 2, '#c4cad4'); });
// 巨蟲：衝過去的路上翻起來的小土堆（h 1～4 高）
const mudSpr = (n, h) => spriteOf(`pwmd|${n}|${h}`, 24, g => { const { R } = obsPen(g, FLOOR_LOOK[0]), w = 7 + n; for (let j = 0; j < h + 2; j++) { const q = Math.round(w * Math.sqrt(1 - (j / (h + 2)) ** 2)); R(-q, -j, 2 * q, 1, j > h ? '#94754e' : '#6b5236'); R(q - 3, -j, 3, 1, '#40301f'); } if (h > 2) { R(-3 + n, -h - 2, 3, 3, '#7d6040'); R(2 - n * 2, -h - 1, 2, 2, '#94754e'); } });
// 巨蟲：腳邊跳起來的土塊
const clodSpr = n => spriteOf('pwcl|' + n, 16, g => { const { R } = obsPen(g, FLOOR_LOOK[0]), w = 4 + n; R(-(w >> 1), -4, w, 4, '#94754e'); R(-(w >> 1), -4, w - 1, 1, '#c8a880'); R(-(w >> 1), -1, w, 1, '#5a4430'); });
// 蛛后：怪的腳邊幾條絲拉著地（骨白，跟蛛后自己的網同一種）。王多幾條、從身體兩側往下拉
function silkOn(ctx, e, a) {
  const v = viewPos(e), big = e === W.boss, r = Math.max(16, e.r), n = big ? 9 : 4; ctx.save(); ctx.globalAlpha = a;
  for (let i = 0; i < n; i++) { const an = big ? -0.15 + i / (n - 1) * (Math.PI + 0.3) : 0.2 + i / (n - 1) * (Math.PI - 0.4), c = Math.cos(an), s = Math.sin(an); QueenFx.thread(ctx, { x: v.x + c * r * 0.72, y: v.y + s * r * 0.3, h: (big ? 26 : 11) + (i % 2) * 6 }, { x: v.x + c * (r + (big ? 22 : 12)), y: v.y + s * (r * 0.55 + (big ? 16 : 9)) + 2, h: 0 }, { sag: big ? 4 : 2 }); }
  ctx.restore();
}
// 巨像：身體兩邊各飄一隻小骨手（TINY_HAND：張開、握），走路時慢半拍跟上；走動時腳後面一小排骨灰
const TINY_HAND = [['....hd.hd....', '....bd.bd....', '...rrrrrr....', '...hbbbbbd...', '..hbbbbbbbd..', '.hhbbbbbbbd..', 'hb.bbbbbbbd..', 'b..hd.hd.hd..', 'hd.bd.bd.bd..', '...hd.hd.hd..', '...bd.bd.bd..', '....h..h..h..'], ['....hd.hd....', '....bd.bd....', '...rrrrrr....', '...hbbbbbd...', '..hbbbbbbbd..', '..bbbbbbbbd..', '.hhd.hd.hdd..', '.bbd.bd.bdd..', '..hhhdhhdhd..', '..bbd.bd.bd..']];
const tinyHand = (f, s) => spriteOf(`pwgh|${f ? 1 : 0}|${s}`, 20, g => { const { R } = obsPen(g, FLOOR_LOOK[0]), C = { b: '#b3ac9c', h: '#efe8d8', d: '#7a7164', r: '#8a4a3c' }; TINY_HAND[f ? 1 : 0].forEach((L, y) => [...L].forEach((c, x) => { if (C[c]) R(s > 0 ? 5 - x : x - 6, y - 11, 1, 1, C[c]); })); });
function golemHands(ctx, stand, a) {
  const P = CFG.VIEW.worldPx, F = PowerFx;
  for (const p of W.players) { if (p.down || p.gone || !F.got(p)) continue; const e = F.at(p), L = F.lag[p.slot] || (F.lag[p.slot] = { x: e.x, y: e.y, t: W.t }), dt = clamp(W.t - L.t, 0, 0.1); L.t = W.t; const k = 1 - Math.exp(-dt * 14); L.x += (e.x - L.x) * k; L.y += (e.y - L.y) * k; if (Math.hypot(e.x - L.x, e.y - L.y) > 60) { L.x = e.x; L.y = e.y; }
    const mv = Math.hypot(e.x - L.x, e.y - L.y) > 3, act = p.lcd > 0 && mv; for (const s of [-1, 1]) { const x = L.x + s * 27 / P, y = L.y; stand.push([e.y + 0.8, () => { ctx.save(); upright(ctx, x, y); ctx.globalAlpha = a; blit(ctx, tinyHand(act && Math.floor(W.t * 8 + (s > 0 ? 1 : 0)) % 2, s), x, y - (18 + Math.round(2 * Math.sin(W.t * 4 + s))) / P); ctx.restore(); }]); }
    if (mv) for (let i = 0; i < 5; i++) { const u = mod(W.t * 3 + i / 5, 1), dx = L.x - e.x, dy = L.y - e.y, l = Math.hypot(dx, dy) || 1, x = e.x + dx / l * (8 + u * 30) + (i % 2 ? 6 : -6) * dy / l, y = e.y + dy / l * (8 + u * 30) + (i % 2 ? -6 : 6) * dx / l; stand.push([e.y - 1, () => { ctx.save(); upright(ctx, x, y); ctx.globalAlpha = a * (1 - u); ctx.fillStyle = i % 2 ? '#c4bdac' : '#8b8475'; ctx.fillRect(Math.round(x * P) / P, Math.round(y * P - 2 - u * 3) / P, (4 - u * 2) / P, 2 / P); ctx.restore(); }]); } }
}
