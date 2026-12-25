// DECKSTRIKE · duo_fx.js：雙色收尾的畫面（畫面規範「雙色收尾」）：前一串帶過來的那一下——前紅「再砸」、前藍「先衝」（遠程「先跳」）、前黃「先拉」
//   三種共用、只看前一色，套在原本 21 個收尾的前面或後面；戰鬥那行字、頭上的字、牌組的牌子和說明都查 DUO 這張表
//   規則發的事件：finduo { s, c 前一色, x, y, t }；紅 x,y＝再砸的點、r；藍 x,y → x1,y1、hop 往後跳；黃 x,y＝拉到哪、r、ids 被拉的怪。finduohit { s, x, y, n 這串幾種, ids }＝再砸打中
'use strict';

const DUO_HOP = { alch: 1, gunner: 1 };   // 前藍往後跳的（遠程）
// w 那一下叫什麼（after＝在收尾後面）；say 牌組畫面的一句話（d＝收尾的動作）
const DUO = {
  R: { after: 1, w: ch => (ch === 'alch' ? '再疊' : '再砸'), say: (d, ch) => `${d}再${ch === 'alch' ? '上一次毒' : '砸一記'}` },
  B: { w: ch => (DUO_HOP[ch] ? '先跳' : '先衝'), say: (d, ch) => (DUO_HOP[ch] ? `先往後跳再${d}` : ch === 'digger' ? `扛著怪衝過去再${d}` : `先衝過去再${d}`) },
  Y: { w: () => '先拉', say: d => `先把怪拉過來再${d}` },
};
// 句子裡收尾的動作 [做什麼, 做完]；沒寫＝收尾的名字
const DUO_DO = { digger: { Y: ['推', '推完'] }, great: { B: ['跳劈', '劈完'] }, alch: { R: ['疊毒', '疊完'], B: ['炸瓶子', '炸完瓶子'], Y: ['散毒', '散完毒'] }, gunner: { R: ['射', '射完'], B: ['後翻射箭', '射完箭'], Y: ['放冰', '放完冰'] } };
const duoSay = (c, k, ch) => { const n = finName(k, ch), d = (DUO_DO[ch] || {})[k] || [n, n + '完']; return DUO[c].say(d[DUO[c].after ? 1 : 0], ch); };

const DuoFx = {
  list: [], pre: {}, last: {},   // 頭上的小字跟著收尾的名字（FinUI.names 的 duo）：pre 先衝先拉等收尾的名字出來、last 每個人最後一個收尾的名字
  reset() { this.list = []; this.pre = {}; this.last = {}; },
  tag(n) { n.duo = this.pre[n.s]; delete this.pre[n.s]; return (this.last[n.s] = n); },
  add(ev) {
    if (ev.k === 'finduo') { this.list.push(Object.assign({ n: (this.id = (this.id || 0) + 1), age: 0, from: (ev.ids || []).map(enemyById).filter(Boolean).map(e => { const v = viewPos(e); return { id: e.id, x: v.x, y: v.y }; }) }, ev)); const n = this.last[ev.s]; if (!DUO[ev.c].after) this.pre[ev.s] = ev.c; else if (n) { n.duo = ev.c; n.t = Math.min(n.t, 0.25); if (!FinUI.names.includes(n)) FinUI.names.push(n); } }
    if (ev.k === 'finduohit' && ev.s === Net.mySlot) {   // 自己打中：往下震「砸」的七成、被打的歪一下
      FinFx.jolt(byLen(FIN_FEEL.R.shake, ev.n) * 0.7, 'd');
      for (const id of ev.ids || []) { const e = enemyById(id); if (!e) continue; const v = viewPos(e); Feel.hit(e, angTo(ev, v), 0); PFX.hitAt.set(e.id, PFX.t); PFX.add('hit', v.x, v.y, { aim: -Math.PI / 2, height: PFX.heightOf(e) }); }
    }
  },
  update(dt) {
    for (const q of this.list) {
      q.age += dt; if (q.e != null && q.age < q.t) { const e = enemyById(q.e); if (e) { const v = viewPos(e); q.x = v.x; q.y = v.y; } }   // 頂著、鏟著、往外推的：砸點跟著牠
      if (q.c === 'R' && q.age >= q.t && !q.hit) { q.hit = 1; const poi = q.pois; FinFx.drops(q, 7, poi ? [STATUS_C.poison, '#4a9a2a'] : ['#6e1c20', '#c03a3e', '#6e6052']); if (poi) PFX.add('die', q.x, q.y, { pal: 'poison', mate: q.s !== Net.mySlot }); }
    }
    this.list = this.list.filter(q => q.age < q.t + 0.4);
  },
  draw(ctx, ground) {
    const G = 1 / CFG.VIEW.worldPx;
    for (const q of this.list) { ctx.save(); ctx.globalAlpha = q.s === Net.mySlot ? 1 : 0.6; this[q.c](ctx, q, ground, G, 'duo' + q.n); ctx.restore(); }
  },
  // 前紅：收尾打中的地方彈起一道紅、再砸下來（0.15 秒），落地裂一圈
  R(ctx, q, ground, G, id) {
    const u = q.age / q.t, k = (q.age - q.t) / 0.32, r = q.r || 50;
    if (ground) {
      if (u < 1) pxDots(ctx, q.x, q.y, r, 'finR', 0.85, 6, 4, { k: id + 'd' });
      else if (k < 1) { pxSplit(ctx, q.x, q.y, 34 * G, k, 'finR', 6, { k: id + 's' }); pxRing(ctx, q.x, q.y, r * Math.min(1, 0.55 + k * 3), 1 - k, 'finR', 3, 7, { k: id + 'r' }); }
      return;
    }
    const H = 92 * G, up = 0.4; ctx.save(); upright(ctx, q.x, q.y);
    if (u < up) { const h = H * (1 - (1 - u / up) ** 2); pxStreak(ctx, q.x, q.y - h, -Math.PI / 2, -40 * G, 0, 4.5 * G, 'finR', 1, { up: 1, k: id + 'u' }); }   // 彈起來：細的
    else { const v = Math.min(1, (u - up) / (1 - up)), h = H * (1 - v * v), f = k > 0 ? 1 - k / 0.5 : 1; if (f > 0) pxStreak(ctx, q.x, q.y - h, Math.PI / 2, -84 * G, 0, 13 * G, 'finR', f, { up: 1, k: id + 'u' }); }   // 砸下來：粗的
    ctx.restore();
  },
  // 前藍：衝過去＝藍色速度線＋直刀光；往後跳＝弧線拖尾
  B(ctx, q, ground, G, id) {
    if (!ground) return; const u = Math.min(1, q.age / q.t), out = q.age - q.t, x = lerp(q.x, q.x1, u), y = lerp(q.y, q.y1, u), T = CFG.VIEW.tilt;
    pxDash(ctx, q.x, q.y, x, y, q.age, q.t, out, { id: id + 'd', ramp: 'finB', hop: q.hop ? 14 : 0, now: u });
    const f = out > 0 ? 1 - out / 0.22 : 1, V = finAlong(x - q.x, y - q.y); if (q.hop || f <= 0) return;
    ctx.save(); upright(ctx, q.x, q.y); pxStreak(ctx, q.x, q.y - 12 * G, V.a, 0, V.L + 4 * G, 4.5 * G, 'finB', f, { up: 1, k: id + 's' }); ctx.restore();
  },
  // 前黃：一圈黃往中間收，每隻被拉的怪身後一道黃的拖痕
  Y(ctx, q, ground, G, id) {
    if (!ground) return; const u = q.age / q.t, out = (q.age - q.t) / 0.2, k = Math.min(1, u), r = q.r || 150;
    if (out < 1) { pxRing(ctx, q.x, q.y, r * (1 - 0.72 * k * k), out > 0 ? 1 - out : 1, 'finY', 3, 5, { k: id + 'r' }); if (u < 1) pxDots(ctx, q.x, q.y, r, 'finY', 0.6, 7, 4, { k: id + 'd' }); }
    if (out < 1) q.from.forEach((v, i) => { const e = enemyById(v.id); if (!e) return; const w = viewPos(e), d = Math.hypot(w.x - v.x, w.y - v.y); if (d > 6) pxStreak(ctx, v.x, v.y, Math.atan2(w.y - v.y, w.x - v.x), -30 * G, d, 9 * G, 'finY', out > 0 ? 1 - out : 1, { k: id + 'p' + i }); });
  },
  now(p) { return this.list.find(q => q.s === p.slot && q.c === 'B' && q.age < q.t); },
  lift(p) { const q = this.now(p); return q && q.hop ? Math.sin(Math.PI * q.age / q.t) * 14 / CFG.VIEW.worldPx : 0; },   // 往後跳：人離地
  lean(p) { const q = this.now(p); return q ? q.x1 - q.x : 0; },
};
