// DECKSTRIKE · mate_fx.js：隊友之間的畫面（畫面規範「隊友之間」）：給隊友東西時兩人之間一條光、跟隊友疊在一起時自己在最上面、房主離開的框
//   只看事件（gift：s 拿到的人、by 給的人、txt 拿到什麼）和玩家位置，不改規則
'use strict';
const GIFT_BEAM = { fly: 0.16, hold: 0.12, dur: 0.5, h: 24, rise: 16, w: 7, core: '#fff4d8', trait: { chain: 'rally', cd: 'charge', breath: 'breath' } };   // 飛過去幾秒、停多久、總共幾秒；從胸口幾格高出發、中間多拱幾格、外框多粗
const MateFx = {
  list: [],
  reset() { this.list = []; },
  at: p => (p.slot === Net.mySlot ? p : R.ease.get('p' + p.slot) || p),
  // ---------- 給隊友的光：拿到的人、給的人看到最亮，旁邊的人淡一點 ----------
  gift(ev) {
    const to = playerBySlot(ev.s), by = playerBySlot(ev.by), me = Net.mySlot, T = TRAITS[GIFT_BEAM.trait[ev.g]] || TRAITS.rally; if (!to) return; const mine = ev.s === me || ev.by === me;
    if (by && by !== to) this.list.push({ a: ev.by, b: ev.s, col: T.col, t: 0, k: mine ? 1 : 0.5 });
    if (ev.s === me || ev.by === ev.s) Fx.num({ x: to.x, y: to.y - 50, v: by && by !== to ? `${by.name}給你${ev.txt}` : ev.txt, c: T.col, life: 1.2 }); else if (ev.by === me) Fx.num({ x: to.x, y: to.y - 50, v: ev.txt, c: T.col, life: 0.8 });
  },
  update(dt) { for (const q of this.list) q.t += dt; this.list = this.list.filter(q => q.t < GIFT_BEAM.dur + 0.2); },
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
  // 頭上的名字：平常只寫隊友；疊在一起時隊友的往上讓、變淡，自己頭上寫「▼你」
  name(c, p, ex, ey, mine) {
    const me = playerBySlot(Net.mySlot), L = this.on(me), hid = !mine && L.includes(p); if (mine && (!L.length || FinUI.names.some(q => q.s === p.slot))) return;   // 收尾的名字也在頭上：讓它
    c.textAlign = 'center'; c.lineWidth = 3; c.strokeStyle = '#0a0705'; c.fillStyle = p.color;
    if (mine) { c.font = '900 14px ' + GAME_FONT; c.strokeText('你', ex, ey - 68); c.fillText('你', ex, ey - 68); const G = 1 / CFG.VIEW.worldPx; for (const [q, o] of [['#0a0705', 1], [p.color, 0]]) { c.fillStyle = q; for (let j = -o; j < 5 + o; j++) c.fillRect(ex - (5 - j + o) * G, ey - 64 + j * G, 2 * (5 - j + o) * G, G); } return; }
    c.globalAlpha = hid ? 0.4 : 1; c.font = '900 12px ' + GAME_FONT; const y = hid ? ey + (me.y - ey) * CFG.VIEW.tilt - 88 - 15 * L.indexOf(p) : ey - 62; c.strokeText(p.name, ex, y); c.fillText(p.name, ex, y);
    c.fillStyle = '#300'; c.fillRect(ex - 18, ey + 8, 36, 4); c.fillStyle = '#6bff8f'; c.fillRect(ex - 18, ey + 8, 36 * p.hp / p.maxhp, 4); c.globalAlpha = 1;
  },
};
// ---------- 房主不見了：先上面一條小字等他，10 秒後（或他關掉）跳框。畫面停在最後一格、變暗，隊友只能回選單 ----------
//   sync 每幀叫（main.js）：看 Net.away()；等太久跳的框，房主又有聲音就收掉。結算畫面不跳框，「等房主」那行改字
const HostGone = {
  on: false,
  sync() {
    const k = Net.away(), play = App.screen === 'fight'; this.wait(play && k ? Net.quiet : 0);
    if (play && k === 2) this.show(); else if (this.on && !k) this.hide();
    if (this.on) Input.clear();   // 框開著：按鍵不要留到後面的面板
    if (App.screen === 'result') { const e = $('resWait'), q = e.dataset.t || (e.dataset.t = e.textContent), s = k === 2 ? '房主離開了' : q; if (e.textContent !== s) e.textContent = s; }
  },
  hide() { this.on = false; $('hostGone').classList.remove('on'); },
  wait(sec) { const e = $('hostWait'), s = this.on || !(sec > CFG.NET.silent) ? '' : `房主沒有回應… ${Math.max(0, Math.ceil(CFG.NET.gone - sec))}`; if (e.textContent !== s) { e.textContent = s; e.style.display = s ? '' : 'none'; } },
  show() { if (this.on) return; this.on = true; this.wait(0); GameMenu.close(); Input.clear(); Input.keys = {}; Input.lmb = false; const e = $('hostGone'); e.innerHTML = '<div class="set-box"><h2>房主離開了</h2><p class="dim">這局沒辦法繼續</p><button class="btn main">回選單</button></div>'; e.querySelector('button').onclick = () => this.back(); e.classList.add('on'); },
  back() { this.hide(); RoomUI.close(); Net.leave(); UI.menu(); },
};
