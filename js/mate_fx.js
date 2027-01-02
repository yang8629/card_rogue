// DECKSTRIKE · mate_fx.js：隊友之間的畫面（畫面規範「隊友之間」）：給隊友東西時兩人之間一條光、跟隊友疊在一起時自己在最上面、房主離開的框
//   只看事件（gift：s 拿到的人、by 給的人、txt 拿到什麼）和玩家位置，不改規則
'use strict';
const GIFT_BEAM = { fly: 0.16, hold: 0.12, dur: 0.5, h: 24, rise: 16, w: 7, core: '#fff4d8', trait: { chain: 'rally', cd: 'charge', breath: 'breath' } };   // 飛過去幾秒、停多久、總共幾秒；從胸口幾格高出發、中間多拱幾格、外框多粗
// 隊友倒地、斷線、離開：招式列上面一小條（不用中間的大橫幅，會擋住打架）；差不多同時的寫在同一條。自己倒地看畫面中間那行字，這裡不寫
const MateLine = {
  T: 2.6, list: [],
  reset() { this.list = []; },
  add(slot, k) { const p = playerBySlot(slot); if (!p || slot === Net.mySlot) return; this.drop(slot); this.list.push({ slot, k, n: p.name, c: p.color, t: 0 }); },
  drop(slot) { this.list = this.list.filter(q => q.slot !== slot); },
  update(dt) { for (const q of this.list) q.t += dt; this.list = this.list.filter(q => q.t < this.T); },
  draw(ctx, w, y) {
    for (const [k, txt, tip] of [['down', '倒地了', '靠近就能救'], ['left', '斷線了', ''], ['bye', '離開了', ''], ['back', '回來了', '']]) {
      const L = this.list.filter(q => q.k === k); if (!L.length) continue; const al = Math.max(...L.map(q => clamp(Math.min(q.t * 8, (this.T - q.t) * 4), 0, 1)));
      ctx.save(); ctx.globalAlpha = al; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.font = '900 15px ' + GAME_FONT;
      const S = [...L.map(q => [q.n, q.c, 10]), [txt, k === 'down' ? '#ff8098' : '#ece0d6', tip ? 14 : 0], ...(tip ? [[tip, '#cbbeb3', 0]] : [])], W0 = S.reduce((a, [t, , g]) => a + ctx.measureText(t).width + g, 0) + 32; let x = Math.round((w - W0) / 2);
      plate(ctx, x, y - 17, W0, 34, null, 8); ctx.textAlign = 'left'; x += 16; for (const [t, c, g] of S) { ctx.fillStyle = c; ctx.fillText(t, x, y + 1); x += ctx.measureText(t).width + g; } ctx.restore(); y -= 38;
    }
  },
};
const MateFx = {
  list: [], dim: new Map(), LOW: 0.45, FADE: 0.2,   // dim：疊到自己的隊友淡掉幾成（0～1，FADE 秒漸變）、最淡剩多少
  reset() { this.list = []; this.dim.clear(); this.up.clear(); MateLine.reset(); },
  alpha(p) { return lerp(1, this.LOW, this.dim.get(p.slot) || 0); },
  at: p => (p.slot === Net.mySlot ? p : R.ease.get('p' + p.slot) || p),
  // ---------- 給隊友的光：拿到的人、給的人看到最亮，旁邊的人淡一點 ----------
  gift(ev) {
    const to = playerBySlot(ev.s), by = playerBySlot(ev.by), me = Net.mySlot, T = TRAITS[GIFT_BEAM.trait[ev.g]] || TRAITS.rally; if (!to) return; const mine = ev.s === me || ev.by === me;
    if (by && by !== to) this.list.push({ a: ev.by, b: ev.s, col: T.col, t: 0, k: mine ? 1 : 0.5 });
    if (ev.s === me || ev.by === ev.s) Fx.num({ x: to.x, y: to.y - 50, v: by && by !== to ? `${by.name}給你${ev.txt}` : ev.txt, c: T.col, life: 1.2 }); else if (ev.by === me) Fx.num({ x: to.x, y: to.y - 50, v: ev.txt, c: T.col, life: 0.8 });
  },
  update(dt) {
    MateLine.update(dt); this.rows(dt);
    const L = this.on(playerBySlot(Net.mySlot)); for (const p of W.players) this.dim.set(p.slot, clamp((this.dim.get(p.slot) || 0) + (L.includes(p) ? dt : -dt) / this.FADE, 0, 1));
    for (const q of this.list) q.t += dt; this.list = this.list.filter(q => q.t < GIFT_BEAM.dur + 0.2);
  },
  draw(ctx) {
    const K = GIFT_BEAM, P = CFG.VIEW.worldPx, tl = CFG.VIEW.tilt;
    for (const q of this.list) {
      const a = playerBySlot(q.a), b = playerBySlot(q.b); if (!a || !b || a.gone || b.gone) continue; const A = this.at(a), B = this.at(b), dx = (B.x - A.x) * P, dy = (B.y - A.y) * tl * P, L = Math.hypot(dx, dy) || 1, S = v => Math.round(v);
      const head = clamp(q.t / K.fly, 0, 1), tail = clamp((q.t - K.fly - K.hold) / (K.dur - K.fly - K.hold), 0, 1), rise = K.rise + L * 0.08, n = Math.max(2, Math.ceil(L / 2)), pt = u => [S(dx * u), S(dy * u - K.h - rise * 4 * u * (1 - u))];
      ctx.save(); upright(ctx, A.x, A.y); ctx.translate(A.x, A.y); ctx.scale(1 / P, 1 / P); ctx.globalAlpha = q.k;
      // 一條光：黑邊、特性的顏色、白芯；頭粗尾細
      if (tail < 1) for (const [w, c] of [[K.w, '#16100c'], [K.w - 2, q.col], [K.w - 5, K.core]]) { ctx.fillStyle = c; for (let i = 0; i <= n; i++) { const u = i / n; if (u > head || u < tail) continue; const z = Math.max(1, Math.round(w * (0.45 + 0.55 * (head < 1 ? u / head : 1)))), [x, y] = pt(u); ctx.fillRect(x - (z >> 1), y - (z >> 1), z, z); } }
      const [hx, hy] = pt(head); if (head < 1) { ctx.fillStyle = '#16100c'; ctx.fillRect(hx - 6, hy - 6, 12, 12); ctx.fillStyle = q.col; ctx.fillRect(hx - 5, hy - 5, 10, 10); ctx.fillStyle = K.core; ctx.fillRect(hx - 3, hy - 3, 6, 6); }
      // 到了：拿到的人身上一圈點往外、三個往上的箭頭（連擊的記號）
      const s = (q.t - K.fly) / 0.45; if (s > 0 && s < 1) {
        for (let i = 0; i < 12; i++) { const an = i / 12 * TAU, r = 12 + 22 * (1 - (1 - s) ** 2), z = s < 0.5 ? 4 : 2; ctx.fillStyle = i % 2 ? q.col : K.core; ctx.fillRect(S(dx + Math.cos(an) * r) - 1, S(dy - K.h + Math.sin(an) * r * 0.8) - 1, z, z); }
        for (let i = 0; i < 3; i++) { const y = S(dy - 6 - i * 10 - s * 16); for (const [c, o] of [['#16100c', 1], [i === 2 ? K.core : q.col, 0]]) { ctx.fillStyle = c; for (const x of [-20, 20]) for (let j = 0; j < 6; j++) for (const e of [-1, 1]) ctx.fillRect(S(dx) + x + e * j - 1 - o, y + j - o, 3 + 2 * o, 3 + 2 * o); } }
      }
      ctx.restore();
    }
  },
  // ---------- 跟隊友疊在一起：自己畫在他們上面 ----------
  on(me) { return !me || me.down || me.gone ? [] : W.players.filter(q => q !== me && !q.gone && !q.down && (v => Math.abs(v.x - me.x) < 34 && Math.abs(v.y - me.y) < 44)(this.at(q))); },   // 疊到自己的隊友
  y(p, me) { return p === me ? Math.max(p.y, ...this.on(me).map(q => q.y + 0.01)) : p.y; },   // 站著的東西照這個排前後
  // 隊友的名字排開：前面的（畫面下面）先放，後面的碰到就往上讓一行。up：讓了多少
  up: new Map(), wide: new Map(), ROW: 15,
  len(n) { let w = this.wide.get(n); if (!w) { const c = R.ctx; c.save(); c.font = '900 12px ' + GAME_FONT; w = c.measureText(n).width; c.restore(); this.wide.set(n, w); } return w; },
  base(p, me, i) { const T = CFG.VIEW.tilt; return i >= 0 ? me.y * T - 66 - this.ROW * i : this.at(p).y * T - 62; },
  rows(dt) {
    const me = playerBySlot(Net.mySlot), on = this.on(me), put = [];
    for (const p of W.players.filter(q => q !== me && !q.gone && me && q.room === me.room).sort((a, b) => this.at(b).y - this.at(a).y)) {
      const x = this.at(p).x, w = this.len(p.name), y0 = this.base(p, me, on.indexOf(p)); let y = y0;
      for (let n = 0; n < 4; n++) { const h = put.find(q => Math.abs(q.x - x) < (q.w + w) / 2 + 3 && Math.abs(q.y - y) < this.ROW - 0.5); if (!h) break; y = h.y - this.ROW; }
      put.push({ x, y, w }); const u = this.up.get(p.slot) || 0, d = y0 - y - u; this.up.set(p.slot, u + clamp(d, -150 * dt, 150 * dt));
    }
  },
  // 頭上的名字、血條：只寫隊友。跟自己疊在一起時往上讓到自己頭上面、一人一行，變淡；自己頭上什麼都不寫
  nameUp(p, ey = this.at(p).y) { const me = playerBySlot(Net.mySlot), i = this.on(me).indexOf(p); return (i >= 0 ? 66 + this.ROW * i - (me.y - ey) * CFG.VIEW.tilt : 62) + (this.up.get(p.slot) || 0); },   // 名字在他腳下那點的上面多高
  name(c, p, ex, ey, mine) {
    if (mine) return;
    c.globalAlpha = this.alpha(p); c.font = '900 12px ' + GAME_FONT; c.textAlign = 'center'; c.lineWidth = 3; c.strokeStyle = '#0a0705'; c.fillStyle = p.color; const y = ey - this.nameUp(p, ey); c.strokeText(p.name, ex, y); c.fillText(p.name, ex, y);
    c.fillStyle = '#300'; c.fillRect(ex - 18, ey + 8, 36, 4); c.fillStyle = '#6bff8f'; c.fillRect(ex - 18, ey + 8, 36 * p.hp / p.maxhp, 4); c.globalAlpha = 1;
  },
};
// ---------- 房主不見了：先上面一條小字等他，10 秒後（或他關掉）跳框。畫面停在最後一格、變暗 ----------
//   sync 每幀叫（main.js）：看 Net.away()；等太久跳的框，房主又有聲音就收掉。結算畫面不跳框，「等房主」那行改字
//   房主自己關的（Net.bye）：只能回選單。其他（自己網路斷、房主沒聲音）：「重新連線」用同一個房號、位子碼接回來（Net.join）；st：'' 剛斷、try 正在連、fail 連不上
const HostGone = {
  on: false, st: '', code: '', slot: 0, t0: 0,
  sync() {
    if (this.on && this.st) {   // 重新連線：接回來由 Net.onBack／onHut 收框；角色還是我的（Net.leave 會改成 1）
      if (!Net.joined) Net.mySlot = this.slot; else if (performance.now() - Net.joined > 800) { this.hide(); RoomUI.close(); UI.menu('已加入，等房主回小屋'); }   // 那局結束了、房主還在看結算
      if (this.on) { const N = CFG.NET; this.cut(this.st, N.joinWait * 2 + N.retry - (performance.now() - this.t0) / 1000); Input.clear(); } return;
    }
    const k = Net.away(), play = App.screen === 'fight'; this.wait(play && k ? Net.quiet : 0);
    if (play && k === 2) this.show(); else if (this.on && !k) this.hide();
    if (this.on) Input.clear();   // 框開著：按鍵不要留到後面的面板
    if (App.screen === 'result') { const e = $('resWait'), q = e.dataset.t || (e.dataset.t = e.textContent), s = k === 2 ? (Net.bye ? '房主離開了' : '連線斷了') : q; if (e.textContent !== s) e.textContent = s; }
  },
  hide() { this.on = false; this.st = ''; $('hostGone').classList.remove('on'); },
  wait(sec) { const e = $('hostWait'), s = this.on || !(sec > CFG.NET.silent) ? '' : `房主沒有回應… ${Math.max(0, Math.ceil(CFG.NET.gone - sec))}`; if (e.textContent !== s) { e.textContent = s; e.style.display = s ? '' : 'none'; } },
  show() {
    if (this.on) return; this.st = ''; this.code = Net.code; this.slot = Net.mySlot; if (!Net.bye) return this.cut('cut', 0, () => this.join());
    this.on = true; this.wait(0); GameMenu.close(); Input.clear(); Input.keys = {}; Input.lmb = false; const e = $('hostGone'); e.innerHTML = '<div class="set-box"><h2>房主離開了</h2><p class="dim">這局沒辦法繼續</p><button class="btn main">回選單</button></div>'; e.querySelector('button').onclick = () => this.back(); e.classList.add('on');
  },
  join() { if (!this.on || this.st === 'try') return; this.st = 'try'; this.t0 = performance.now(); Net.join(this.code); },
  fail() { if (this.on && this.st === 'try') this.st = 'fail'; },
  back() { this.hide(); RoomUI.close(); Net.leave(); UI.menu(); },
  // 連線斷了（自己網路斷、房主沒聲音 10 秒）：st＝'cut' 剛斷、'try' 正在連（left 還剩幾秒）、'fail' 連不上。每幀叫也可以，字有變才改
  cut(st, left = 0, retry = null) {
    const e = $('hostGone');
    if (!this.on || !e.querySelector('.cut')) { this.on = true; this.wait(0); GameMenu.close(); Input.clear(); Input.keys = {}; Input.lmb = false; e.innerHTML = '<div class="set-box cut"><h2>連線斷了</h2><p class="dim"></p><div class="row"><button class="btn ghost">回選單</button><button class="btn main"></button></div></div>'; e.querySelector('.ghost').onclick = () => this.back(); e.classList.add('on'); }
    const m = e.querySelector('.main'), p = e.querySelector('p'), t = st === 'try' ? `正在找房主… ${Math.max(0, Math.ceil(left))}` : st === 'fail' ? '連不上，再試一次' : '連上就能接著打', b = st === 'try' ? '連線中' : '重新連線';
    if (p.textContent !== t) p.textContent = t; if (m.textContent !== b) m.textContent = b; p.classList.toggle('bad', st === 'fail'); m.classList.toggle('dis', st === 'try'); m.disabled = st === 'try'; if (retry) m.onclick = retry;
  },
};
