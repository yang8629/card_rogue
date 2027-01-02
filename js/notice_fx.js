// DECKSTRIKE · notice_fx.js：讓人看懂剛剛發生什麼的字和圖（畫面規範「自己被打」「爆屍炸開」「盾兵的盾」「哪間能點」）
//   Notice：聽事件（render.js 的 Fx.add 叫 add）記下來，每幀畫；下面是畫法
'use strict';

const Notice = {
  shield: [], backs: new Map(), selfT: -9, hurts: [], blasts: [], red: new Map(), last: new Map(), bumped: false,   // shield { e 怪的 id, x, y, a, r, open, t }；hurts 自己頭上的字；red 剛打到我的怪 → 還要紅幾秒；selfT 上次該描自己的時間；backs 我正面打到的盾兵 → 幾秒前（牠背後畫箭頭）；bumped 正面打過盾（第一次教）
  reset() { this.shield = []; this.hurts = []; this.blasts = []; this.backs.clear(); this.selfT = -9; this.red.clear(); this.last.clear(); gapAt.clear(); GapFx.reset(); },
  add(ev) {
    if (ev.k === 'block' && ev.e != null) {
      if (ev.s === Net.mySlot) { this.bumped = true; const t = this.backs.get(ev.e); this.backs.set(ev.e, t < 0.6 ? Math.min(t, 0.15) : 0); }   // 連著打：箭頭留著，盾不一直閃
      const now = performance.now() / 1000; if (now - (this.last.get(ev.e) || -9) < 0.6) return; this.last.set(ev.e, now); this.word(ev, false);
    } else if (ev.k === 'guardbreak') { this.backs.delete(ev.e); this.shield = this.shield.filter(q => q.id !== ev.e); this.word(ev, true); }
    else if (ev.k === 'hurt' && ev.s === Net.mySlot && ev.by) {
      hurtAdd(this.hurts, { n: foeName(ev.by), v: ev.v, no: ev.arm && !ev.v, t: 0 }); if (ev.e != null) this.red.set(ev.e, 0.4);
    } else if (ev.k === 'eboom' && ev.by === 'bomber') this.blasts.push({ x: ev.x, y: ev.y, r: ev.r, t: 0, id: Math.round(ev.x + ev.y) });
  },
  word(ev, open) { const e = enemyById(ev.e); if (e) this.shield.push({ id: ev.e, a: e.a, r: e.r, x: e.x, y: e.y, open, t: 0 }); },
  rim(e) { return this.red.has(e.id) || (ENEMIES[e.type] && curled(e)) ? HURT_C : e.armor > 0 ? PLATE.rim : gapOf(e) ? GAP_RIM.col : undefined; },   // 剛打到我的怪：白邊變紅；縮成刺球＝紅邊（打了會痛）、有甲＝黃邊（undefined＝照舊）
  update(dt) {
    for (const L of [this.shield, this.hurts, this.blasts]) for (const q of L) q.t += dt;
    this.shield = this.shield.filter(q => q.t < (q.open ? 0.6 : 0.5)); this.hurts = this.hurts.filter(q => q.t < 1.2); hurtRows(this.hurts, dt); this.blasts = this.blasts.filter(q => q.t < 2);
    for (const [k, v] of this.backs) if (v + dt >= 1.2) this.backs.delete(k); else this.backs.set(k, v + dt);
    for (const [k, v] of this.red) if (v <= dt) this.red.delete(k); else this.red.set(k, v - dt);
  },
  // 自己頭上有「誰 −幾」時，其他的字中心至少要在離腳多高（世界單位、沒有壓扁）；沒有就 0
  clear() { const n = this.hurts.length; return n ? (52 * CFG.VIEW.tilt + 13 + 19 * CFG.VIEW.tilt * (n - 1) + 10) / CFG.VIEW.worldPx : 0; },
  eachBack(f) { for (const [id, t] of this.backs) { const e = enemyById(id); if (e && !e.dead && !(e.stun > 0)) f(viewPos(e), e, t); } },
  drawGround(ctx) { this.eachBack((v, e, t) => drawShieldBack(ctx, v, e, t)); for (const b of this.blasts) drawBlast(ctx, b.x, b.y, b.r, b.t, b.id); },
  // 2 隻以上貼著我、有一隻蓋到我、跟隊友疊在一起、我正在放收尾、或旁邊有怪我正在出招（打中的特效會蓋住人）：自己再畫一次在最上面（怪頭上的字條畫完之後）
  drawSelf(ctx, me) {
    if (!me || me.down || me.gone || UltFx.hidden(me) || AltFx.hidden(me)) return;   // 人不見了（千刃、鑽地）就不畫
    const L = W.enemies.concat(W.boss || []).filter(e => !e.dead && !e.under && !(e.spawnT > 0)), now = performance.now() / 1000;
    const hides = e => { const v = viewPos(e), d = v.y - me.y; return d > 0 && Math.abs(v.x - me.x) < e.r + me.r && (e === W.boss ? bossTop(e) : headUp(e)) - d * CFG.VIEW.tilt > 16; };   // 畫在我前面、蓋到我（只碰到腳邊不算）
    if (L.filter(e => dist(viewPos(e), me) < e.r + 30).length >= 2 || L.some(hides) || MateFx.on(me).length || Fx.anims.some(a => a.s === me.slot && (String(a.key).includes('@') || L.some(e => dist(viewPos(e), me) < e.r + 100)))) this.selfT = now;
    if (!(now - this.selfT < 0.6)) return;   // 停了再留 0.6 秒：打中的電、火光還沒散，也不會一閃一閃
    const an = Fx.anims.filter(a => a.s === me.slot && !a.part).pop() || null; drawSelfTop(ctx, me, an, FinFx.liftOf(me, an));
  },
  drawWords(ctx) {
    this.eachBack((v, e, t) => shieldBackWord(ctx, v, e, t));
    for (const q of this.shield) drawShieldWord(ctx, q, q, q.open, q.t / (q.open ? 0.6 : 0.5));
    const me = playerBySlot(Net.mySlot); if (me) drawHurtRows(ctx, me, this.hurts);
  },
};
// ---------- 頭上的字：一行裡大小、顏色不同的幾段 [{ t, h 幾格, c }] ----------
function wordLine(ctx, x, y, L, al = 1, flat) {   // flat：外面已經 upright 過（不然字會被拉長）
  const G = 1 / CFG.VIEW.worldPx; ctx.save(); if (!flat) upright(ctx, x, y); ctx.translate(x, y); ctx.globalAlpha = al; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0a0705';
  const f = q => `900 ${q.h * G}px ${GAME_FONT}`, w = L.map(q => { ctx.font = f(q); return ctx.measureText(q.t).width; }), gap = 3 * G; let cx = -(w.reduce((a, b) => a + b, 0) + gap * (L.length - 1)) / 2; const left = x + cx - (L[0].bg ? 1.5 * G : 0);
  L.forEach((q, i) => { ctx.font = f(q); if (q.bg) { ctx.fillStyle = INK; ctx.fillRect(cx - 1.5 * G, -q.h * G, w[i] + 3 * G, (q.h + 3) * G); for (const [j, c] of [].concat(q.bg).entries()) { const m = [].concat(q.bg).length, W1 = (w[i] + G) / m; ctx.fillStyle = c; ctx.fillRect(cx - 0.5 * G + W1 * j, -(q.h - 1) * G, W1, (q.h + 1) * G); } ctx.fillStyle = q.c; ctx.fillText(q.t, cx, 0); cx += w[i] + gap; return; }   // bg：小牌子（底色＋黑字；給好幾色＝平分，三色大招一個字一色）
    ctx.lineWidth = Math.max(2, q.h / 5) * G; ctx.strokeText(q.t, cx, 0); ctx.fillStyle = q.c; ctx.fillText(q.t, cx, 0); cx += w[i] + gap; });
  ctx.restore(); return left;   // 最左邊那個字（含小牌子）的左緣
}
// ---------- 1. 怪多時看得到自己 ----------
//   a. 被打的字：同一種怪 1.2 秒內又打到＝加在同一行（數字加起來、重新算時間、排到最下面），最多 2 行
function hurtAdd(L, h) { const i = L.findIndex(q => q.n === h.n && !q.no === !h.no); if (i >= 0) { h.v += L[i].v; L.splice(i, 1); } L.push(h); while (L.length > 2) L.shift(); }
//   b. 怪貼著我（drawSelf 看條件）：自己再畫一次在所有怪和特效上面＋外形描 2 格自己的顏色、外面 1 格黑
let selfCv = null;
function drawSelfTop(ctx, me, anim, lift = 0) {
  const P = CFG.VIEW.worldPx, S = Math.round(110 * P), G = 1 / P, [a, b, c] = selfCv || (selfCv = [newCv(S, S), newCv(S, S), newCv(S, S)]), g = a.getContext('2d', { willReadFrequently: true }), ox = S >> 1, oy = Math.round(S * 0.7);
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S, S); g.setTransform(P, 0, 0, P, ox, oy); g.save(); drawHero(g, me, 0, -lift, true, anim); g.restore();
  const im = g.getImageData(0, 0, S, S); for (let i = 3; i < im.data.length; i += 4) if (im.data[i] < 200) im.data[i] = 0; g.putImageData(im, 0, 0);   // 腳下的影子不要（半透明的都丟掉），不然連影子一起描
  const tint = (cv, col) => { const q = cv.getContext('2d'); q.globalCompositeOperation = 'copy'; q.drawImage(a, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = col; q.fillRect(0, 0, S, S); };
  const ring = (cv, n) => { for (let x = -n; x <= n; x++) for (let y = -n; y <= n; y++) if (Math.abs(x) + Math.abs(y) <= n) put(cv, x, y); }, put = (cv, x, y, al = 1) => { ctx.globalAlpha = al; ctx.drawImage(cv, me.x + (x - ox) * G, me.y + (y - oy) * G, S * G, S * G); };
  tint(b, me.color); tint(c, '#0a0705'); ctx.save(); upright(ctx, me.x, me.y); ctx.imageSmoothingEnabled = false; ring(c, 3); ring(b, 2); put(a, 0, 0); ctx.restore();
}
//   d. 傷害數字、跳字不疊在自己身上：碰到身體那塊（腳下 6 到頭上 50 格）就往旁邊讓，讓到字的邊離身體 14 格；離開那塊的高度慢慢滑回來。回傳要移多少
const SELF_BOX = { up: 50, dn: 6, w: 14, ease: 10 };
function dodgeSelf(n, x, y, hw, hh, me) {
  const G = 1 / CFG.VIEW.worldPx, V = G / CFG.VIEW.tilt, B = SELF_BOX, out = Math.max(0, (me.y - B.up * V) - (y + hh), (y - hh) - (me.y + B.dn * V)), k = clamp(1 - out / (B.ease * V), 0, 1), need = B.w * G + hw;
  if (k <= 0 || Math.abs(x - me.x) >= need) return 0;
  if (!n.side) n.side = x < me.x ? -1 : 1;
  return (me.x + n.side * need - x) * k;
}
//   c. 怪頭上的字條（毒3、電…）蓋到我頭上那塊（左右 40、腳上面 90 到腳下 10）：淡到 0.3；血條、破綻記號不淡
const tagDim = (me, x, top) => (Math.abs(x - me.x) < 40 && top - 14 < me.y + 10 && top > me.y - 90 ? 0.3 : 1);
// ---------- 4. 盾兵：正面擋住之後 1.2 秒，沒盾的那一面畫出來。t 從擋住那一下算 ----------
function drawShieldBack(ctx, v, e, t) {   // 貼地
  const k = t < 0.9 ? 1 : 1 - (t - 0.9) / 0.3, G = 1 / CFG.VIEW.worldPx, R1 = e.r * 1.75 + 6 * G; if (k <= 0) return;
  if (t < 0.15) pxFront(ctx, v.x, v.y, e.r * 1.75, e.a, ENEMIES.shield.arc / 2, 6, 'steel', 1, { k: 'sb' + e.id });   // 盾那面亮一下、加粗
  const push = (Math.floor(t * 6) % 2) * 3 * G, a = e.a + Math.PI, d = R1 + 14 * G - push, T = CFG.VIEW.tilt, x = v.x + Math.cos(a) * d, y = v.y + Math.sin(a) * d;   // 後面一個箭頭指著牠，一下一下往內推
  ctx.save(); upright(ctx, x, y); ctx.globalAlpha = k; const th = Math.atan2(-Math.sin(a) * T, -Math.cos(a)), c = Math.cos(th), s = Math.sin(th), IN = (i, j) => { const u = i * c + j * s, w = Math.abs(-i * s + j * c); return u > -7 && u < 7 && w <= (7 - u) * 0.62; };
  for (let j = -11; j <= 11; j++) for (let i = -11; i <= 11; i++) { const on = IN(i, j); if (!on && !IN(i + 1, j) && !IN(i - 1, j) && !IN(i, j + 1) && !IN(i, j - 1)) continue; ctx.fillStyle = on ? '#f3e6cc' : '#0a0705'; ctx.fillRect(x + i * G, y + j * G, G * 1.2, G * 1.2); }   // 骨白、1 格黑邊
  ctx.restore();
}
const shieldBackWord = (ctx, v, e, t) => { const G = 1 / CFG.VIEW.worldPx, d = e.r * 1.75 + 32 * G, x = v.x - Math.cos(e.a) * d, y = v.y - Math.sin(e.a) * d; wordLine(ctx, x, y - 14 * G, [{ t: '打後面', h: 11, c: '#f3e6cc' }], t < 0.9 ? 1 : Math.max(0, 1 - (t - 0.9) / 0.3)); };
// ---------- 盾兵：「擋住」灰 11 格在盾面前、胸口高；「盾開了」骨白 13 格在頭上血條、字條的上面 4 格（貼身打才不蓋到自己的臉），盾面前 8 顆木屑。k 0→1 往上飄 8 格 ----------
function drawShieldWord(ctx, e, v, open, k) {
  const G = 1 / CFG.VIEW.worldPx, x = v.x + Math.cos(e.a) * (e.r + (open ? 26 : 16) * G), y = v.y + Math.sin(e.a) * e.r;
  if (open && k < 0.6) for (let i = 0; i < 8; i++) { const a = e.a + (hash2(i, 1, e.id) - 0.5) * 2.4, u = k / 0.6, d = (6 + 20 * hash2(i, 2, e.id)) * G * (1 - (1 - u) ** 2); bluntBit(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, 8 + Math.sin(Math.PI * u) * 10, u < 0.75 ? 3 : 2, i % 2 ? '#8a5a34' : '#5a3a22'); }
  const e1 = open && enemyById(e.id), at = e1 ? viewPos(e1) : v;   // 血條、字條的頂端再上去；高度沒有壓扁，換成地面座標要除 tilt
  wordLine(ctx, open ? at.x : x, open ? at.y - ((gapAt.get(e.id) || e.r + 40 * G) + (5 + 8 * k) * G) / CFG.VIEW.tilt : y - (28 + 8 * k) * G, [open ? { t: '盾開了', h: 13, c: '#f3e6cc' } : { t: '擋住', h: 11, c: '#b1a8a1' }], k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4);
}
const HURT_C = '#ff3c5a';
// ---------- 自己被打：一行一行往上疊，最新的在最下面；不再自己往上飄（飄了就會跟下一行疊到） ----------
//   Notice.hurts 每筆 { n, v, no, t }，留 1.2 秒，同種怪合成一行、最多 2 行（hurtAdd）。位置只看「後面還有幾筆」，換行時 0.1 秒滑上去
function hurtRows(L, dt) {
  L.forEach((h, i) => { const want = L.length - 1 - i; h.row = h.row == null ? want : Math.min(want, h.row + dt / 0.1); });
}
function drawHurtRows(ctx, p, L) {
  const G = 1 / CFG.VIEW.worldPx;
  for (const h of L) wordLine(ctx, p.x, p.y - (52 + 19 * h.row) * G, [{ t: h.n, h: 9, c: '#f3e6cc' }, h.no ? { t: '擋住', h: 11, c: '#b1a8a1' } : { t: '−' + h.v, h: 15, c: HURT_C }], (h.t < 0.8 ? 1 : 1 - (h.t - 0.8) / 0.4) * (h.row >= 1 ? 0.75 : 1));
}
// ---------- 下面「現在這張」要等的時候：從上往下退的暗幕，牌圖和名字都看得到（kx, y, kw, kh＝那張的位置大小） ----------
function drawWait(ctx, me, kx, y, kw, kh) { const k = clamp(me.lcd / (me.lcdMax || 1), 0, 1); ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(kx + 3, y + 3, kw - 6, (kh - 6) * k); }
// ---------- 爆屍炸開：t 秒。先整片閃一下（看得到炸多大），再一圈推到外緣，肉塊飛，地上留一攤 ----------
function drawBlast(ctx, x, y, r, t, id = 0) {
  const G = 1 / CFG.VIEW.worldPx, L = MON_LOOK.bomber, h = (a, b) => hash2(a, b, id);
  if (t < 2) { const al = t < 1.4 ? 1 : 1 - (t - 1.4) / 0.6; pxFx(ctx, x, y, r * 0.6, r * 0.6, 'ash', (dx, dy) => { const q = rad(dx, dy) / r, a = Math.floor((Math.atan2(dy, dx) + Math.PI) * 2.6); return q < 0.3 + 0.25 * h(a, 1) ? 0.3 * al : 0; }, { k: 'bs' + id }); }
  if (t < 0.08) pxFx(ctx, x, y, r, r, 'danger', (dx, dy) => { const q = rad(dx, dy) / r; return q > 1 ? 0 : 0.25 + 0.35 * q; }, { k: 'bf' + id, r1: r });
  else if (t < 0.4) { const k = (t - 0.08) / 0.32; pxFx(ctx, x, y, r, r, 'danger', (dx, dy) => { const q = rad(dx, dy) / r; return q > 1 ? 0 : 0.42 * (1 - k) * q; }, { k: 'bg' + id, r1: r }); pxRing(ctx, x, y, r, 1 - k * 0.8, 'danger', 4, 7, { k: 'br' + id }); }
  if (t < 0.5) for (let i = 0; i < 12; i++) { const a = i * TAU / 12 + h(i, 2), k = t / 0.5, d = r * (0.35 + 0.6 * h(i, 3)) * (1 - (1 - k) ** 2); bluntBit(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, Math.sin(Math.PI * k) * (14 + 10 * h(i, 4)), k < 0.75 ? 3 : 2, i % 3 ? L.body : L.dark); }
}
// ---------- 地圖 ----------
// 能傳送過去的房間中間畫腳印（有圖示的畫在圖示下面 28 點；打完的戰鬥房本來是空的）
const PX_STEP = ['.XX.......', 'XXXX......', 'XXXX......', 'XXXX..XX..', '.XX..XXXX.', '.....XXXX.', '.XX..XXXX.', '.XX...XX..', '..........', '......XX..', '......XX..'];
function drawStep(ctx, x, y, k, c = '#f3e6cc', al = 0.75) { ctx.save(); ctx.globalAlpha = al; ctx.fillStyle = c; PX_STEP.forEach((r, j) => [...r].forEach((q, i) => { if (q === 'X') ctx.fillRect(Math.round(x + (i - 4.5) * k), Math.round(y + (j - 5.5) * k), k, k); })); ctx.restore(); }
// 滑鼠指著的那間下面一塊石板小牌：能去＝燭光金字，不能去＝次要灰字
//   W、H：畫布大小，牌子不超出去
function mapTag(ctx, x, y, t, ok, W, H) {
  ctx.save(); ctx.font = '900 13px ' + GAME_FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const w = ctx.measureText(t).width + 20; x = clamp(x, w / 2 + 2, W - w / 2 - 2); y = Math.min(y, H - 14);
  ctx.fillStyle = '#16100c'; ctx.fillRect(x - w / 2, y - 12, w, 24); ctx.strokeStyle = ok ? '#ffd84d' : '#6e5b4a'; ctx.lineWidth = 2; ctx.strokeRect(x - w / 2 + 1, y - 11, w - 2, 22); ctx.fillStyle = ok ? '#ffd84d' : '#cbbeb3'; ctx.fillText(t, x, y + 1); ctx.restore();
}
