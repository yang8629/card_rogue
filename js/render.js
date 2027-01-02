// DECKSTRIKE · render.js：畫面（Canvas 2D）、特效、HUD
//   只讀 W 的欄位，不改遊戲狀態（隊友那邊的 W 是快照來的）
'use strict';

const R = {
  cv: null, ctx: null, w: 0, h: 0, dpr: 1, Z: 1, camX: 800, camY: 500, cam: null, ofs: { x: 0, y: 0 },   // cam：鏡頭的整張地圖座標；ofs：正在畫的那間相對我這間
  ease: new Map(),     // 別人的角色、敵人：畫面位置往真正的位置收（快照之間不跳）
  stars: [],   // 選單背景飄的灰塵
  init(cv) {
    this.cv = cv; this.ctx = cv.getContext('2d');
    const rs = () => {
      this.dpr = Math.min(2, devicePixelRatio || 1); this.w = innerWidth; this.h = innerHeight;
      cv.width = this.w * this.dpr; cv.height = this.h * this.dpr; cv.style.width = this.w + 'px'; cv.style.height = this.h + 'px';
    };
    addEventListener('resize', rs); rs();
    for (let i = 0; i < 220; i++) this.stars.push({ x: rand(-400, A.w + 400), y: rand(-400, A.h + 400), s: rand(0.5, 2), d: rand(0.2, 0.7) });
  },
  // 一個像素是幾個畫面點（CSS）：固定解析度 res 放大到視窗；放大到螢幕實際的點 2 倍以上時取整數倍，每個像素一樣大
  pxs() { const [RW, RH] = CFG.VIEW.res, d = this.dpr || 1, k = Math.min(innerWidth * d / RW, innerHeight * d / RH); return (k >= 2 ? Math.floor(k) : k) / d; },
  // 王出場：鏡頭移過去、停一下、回來（各看各的，不停遊戲）。pan＝離平常的鏡頭多遠；瞄準不跟著偏（main.js localControl）
  look: null, pan: { x: 0, y: 0 }, LOOK: { go: 0.35, hold: 0.8 },
  lookStep(dt, me) {
    const L = this.look, K = this.LOOK, all = K.go * 2 + K.hold; if (!L || !this.cam || !me || me.down || me.room !== W.room || (L.t += dt) >= all) { this.look = null; this.pan = { x: 0, y: 0 }; return; }
    const k = Math.min(1, L.t / K.go, (all - L.t) / K.go), e = k * k * (3 - 2 * k); this.pan = { x: (L.x - this.cam.x) * e, y: (L.y - this.cam.y) * e };
  },
  toScreen(x, y) { return { x: (x - this.camX) * this.Z + this.w / 2, y: (y - this.camY) * this.Z * CFG.VIEW.tilt + this.h / 2 }; },
  toWorld(sx, sy) { return { x: (sx - this.w / 2) / this.Z + this.camX, y: (sy - this.h / 2) / (this.Z * CFG.VIEW.tilt) + this.camY }; },
  eased(key, x, y, dt) {
    let e = this.ease.get(key);
    if (!e || Math.hypot(e.x - x, e.y - y) > 220) { e = { x, y }; this.ease.set(key, e); }
    const k = 1 - Math.exp(-18 * dt), dx = (x - e.x) * k, dy = (y - e.y) * k; e.x += dx; e.y += dy; if (dt > 0) e.sp = Math.hypot(dx, dy) / dt;   // sp：畫面上每秒走幾格（隊友的腳照這個動）
    return UltFx.at(key, e);   // 大招打中的定格
  },
};
// ---------- 畫錯、圖被清空 ----------
// 同一個錯只印一次（每幀都錯會把主控台洗掉）；reportError 跟沒接住的錯一樣印，測試的 pageerror 才抓得到
const errSeen = new Set();
function errOnce(e) { const k = String(e && e.stack || e); if (errSeen.has(k)) return; errSeen.add(k); reportError(e); }
// 記這張畫布 save 了幾層：畫到一半出錯要退回去，不然後面的東西全部畫歪
function saves(ctx) {
  if (ctx.depth == null) { const { save, restore } = ctx; ctx.depth = 0; ctx.save = () => { ctx.depth++; save.call(ctx); }; ctx.restore = () => { if (ctx.depth) ctx.depth--; restore.call(ctx); }; }
  return ctx.depth;
}
function unwind(ctx, d = 0) { while (saves(ctx) > d) ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
// 畫一樣東西（一個特效、一隻怪…）：畫錯就跳過它，其他照畫。ctx 沒有＝不是在畫（算特效的時間、收事件）
function safe(ctx, f) {
  const d = ctx ? saves(ctx) : 0;
  try { f(); return true; } catch (e) { if (ctx) unwind(ctx, d); errOnce(e); return false; }
}
// 瀏覽器會把畫布清空（繪圖程序當掉重開、記憶體不夠），回來時送 contextrestored：先畫好存著的圖都變空白了，全部丟掉，下次要用時重畫。
//   有存圖的新東西要加進來。畫面外的畫布收得到自己的事件但不在網頁上，所以只聽網頁上的（window 攔得到），一起丟
function dropArt() {
  for (const m of [glowCache, SPR, PXC.map, PFX.actors, artCache, iconCache, artImg, relicArtCache, pxURLCache]) m.clear();
  for (const o of [TILESET, GROUND.cv, ICON_CV, MAPMASK, STATUS_ICON, RIM.k]) for (const k in o) delete o[k];
  PXC.pool = []; PFX.list = []; R.lo = RIM.mask = RINGS.cv = RINGS.tmp = leanCv = selfCv = Warm.kind = null;   // PFX.list：一直掛著的狀態下一幀自己補回來
}
let artTimer = 0;
function artLost() {   // 一次會來好幾個事件（網頁上每張畫布一個）：等一下一起做
  clearTimeout(artTimer);
  artTimer = setTimeout(() => { dropArt(); repaintPortraits(); RoomUI.refresh(); }, 50);
}
// 斜著看（2.5D）：整個地面上下壓扁（renderFight 的鏡頭），站著的東西（角色、怪、字）以腳底為準拉回原本的高度，不然會變矮
// 地上的方向 → 站著那層看起來的方向（上下被壓扁，斜的方向會更平）
const viewAng = a => Math.atan2(Math.sin(a) * CFG.VIEW.tilt, Math.cos(a));
// 字、血條、按鍵提示：等世界放大貼上之後再畫（不要變成像素）；c 是同樣鏡頭的主畫布
const onTop = f => { const o = R.ofs; R.over.push(o.x || o.y ? c => { c.save(); c.translate(o.x, o.y); f(c); c.restore(); } : f); };
function upright(ctx, x, y) { const T = CFG.VIEW.tilt; ctx.translate(x, y); ctx.scale(1, 1 / T); ctx.translate(-x, -y); }
// 我在哪間（每台電腦只畫自己那間）；我是不是在打架那間（怪、子彈、預兆只有那間看得到）
const myRoom = () => roomOf(playerBySlot(Net.mySlot));
const iFight = () => { const me = playerBySlot(Net.mySlot); return !!me && W.room != null && me.room === W.room; };
// 這個事件要不要在我這裡演（畫面＋音效）：人在不同房間時，別間的事不該看到、聽到
//   自己電腦出的、換層、有人倒地、輸贏：都要；走門、進不去：只有本人；有標房間（rm、清完、出怪）照房間；
//   跟某個玩家有關的（出招、被打）看那個人在不在我這間；其他（怪死掉、子彈…）是打架那間的事
// 清完：獎勵是全隊的，不在那間的人也看到同一個提示
const FX_ALL = new Set(['floor', 'down', 'win', 'lose', 'clear']), FX_SELF = new Set(['enter', 'travel', 'busy']), FX_ROOM_ID = new Set(['wave']);
function fxHere(ev) {
  const me = playerBySlot(Net.mySlot);
  if (ev.local || !me || FX_ALL.has(ev.k)) return true;
  if (FX_SELF.has(ev.k)) return ev.s === me.slot;
  if (ev.rm != null) return ev.rm === me.room;
  if (FX_ROOM_ID.has(ev.k)) return ev.id === me.room;
  if (ev.s != null) { const q = playerBySlot(ev.s); if (q) return q.room === me.room; }
  if (W.room != null && W.room === me.room) return true;
  // 不在打架那間：我這間有練習木樁，打在這間裡面的（傷害數字、碎冰…）照畫
  const x = ev.x != null ? ev.x : ev.x0, y = ev.y != null ? ev.y : ev.y0;
  if (x == null || !W.dummies.some(d => d.room === me.room)) return false;
  const o = roomOrg(roomOf(me));
  return x >= o.x && y >= o.y && x <= o.x + A.w && y <= o.y + A.h;
}
// 敵人畫面上的位置（隊友出招判定也用這個：看到什麼就打到什麼）
const viewKey = e => (e.type === 'boss' ? 'b' : 'e') + e.id, easePos = e => R.ease.get(viewKey(e)) || e, viewPos = e => UltFx.at(viewKey(e), easePos(e));   // easePos：不算大招的定格

const glowCache = new Map();
function glowSprite(color, r) {
  const key = color + r;
  if (glowCache.has(key)) return glowCache.get(key);
  const c = document.createElement('canvas'), s = r * 4; c.width = c.height = s;
  const g = c.getContext('2d'), gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.18, color); gr.addColorStop(0.45, color + '55'); gr.addColorStop(1, color + '00');
  g.fillStyle = gr; g.fillRect(0, 0, s, s);
  glowCache.set(key, c); return c;
}
function glow(ctx, x, y, color, r, a = 1) { const s = glowSprite(color, Math.max(2, Math.round(r))); ctx.globalAlpha = a; ctx.drawImage(s, x - s.width / 2, y - s.height / 2); ctx.globalAlpha = 1; }
// 大光暈（畫面規範「光暈」）：一直亮著的同一幀最多 GLOW_MAX 團；超過照 GLOW_TIER 留（王 → 寶物 → 精英），同級留離自己最近的，其他降成小光暈（半徑、亮度各減半）
//   只有用 bigGlow 畫的才算（燭光、怪的眼睛、身上的狀態光、刀光芯、一閃就過的爆光不算）；名額照上一幀登記的排（差一幀看不出來），這一幀才出現的有空位就給
//   key：同一個東西的幾點光算一團（王的眼睛＝一團）；at：那個東西在世界的位置（排遠近用）
const GLOW_MAX = 3, GLOW_TIER = { boss: 0, loot: 1, elite: 2 };
const BIG = { keep: new Set(), prev: new Set(), seen: new Map(), on: new Set(), most: 0 };
function bigGlowFrame() {
  const me = playerBySlot(Net.mySlot), d = s => (me ? Math.hypot(s.x - me.x, s.y - me.y) : 0);
  const L = [...BIG.seen.entries()].sort((a, b) => a[1].tier - b[1].tier || d(a[1]) - d(b[1]));
  BIG.keep = new Set(L.slice(0, GLOW_MAX).map(e => e[0])); BIG.prev = new Set(BIG.seen.keys());
  BIG.most = Math.max(BIG.most, BIG.on.size); BIG.seen = new Map(); BIG.on = new Set();
}
function bigGlow(ctx, key, tier, at, x, y, color, r, a = 1) {
  if (!BIG.seen.has(key)) BIG.seen.set(key, { tier: GLOW_TIER[tier], x: at.x, y: at.y });
  const fresh = !BIG.prev.has(key) && BIG.keep.size + [...BIG.on].filter(k => !BIG.keep.has(k)).length < GLOW_MAX;
  if (BIG.on.has(key) || BIG.keep.has(key) || fresh) { BIG.on.add(key); glow(ctx, x, y, color, r, a); }
  else glow(ctx, x, y, color, r / 2, a / 2);
}

// 介面的顏色（墓穴：暗金強調、血紅危險、骨白字）；玩家顏色只用在名字、圍巾、小色條（分辨隊友），不拿來畫大框
const UI_C = { accent: '#e6b450', blood: '#c8303a', bone: '#e8dcc4' };
const STATUS_C = { vuln: '#ffb14a', weak: '#7aa8ff', poison: '#8cff5a', chill: '#9ee6ff', shock: '#c8a6ff', str: '#ff5a5a', armor: '#ece1d8' };

// ---------- 特效 ----------
const Fx = {
  bursts: [],   // 震開瓶落地往外推的箭頭（drawBurst）
  whits: [], spills: [],   // 武器打中、瓶子濺開（weapon_fx.js）
  flares: [],   // 聖光彈打中的十字閃光（drawFlare）
  waves: [],   // 地上的衝擊波、重擊的地裂（drawWave）
  parts: [], chunks: [], rings: [], nums: [], banners: [], arcs: [], slashes: [], bolts: [], shake: 0, hurtFlash: 0,
  anims: [], flip: {},
  prep: {},   // 蓄力、架勢中的人：{ slot: { m 哪一種, t 過了幾秒 } }（出手的 act 事件收掉）
  // 房間收尾的動畫還要演多久（怪死掉的爆開、王倒下、「清完了」的大字）：演完才算這間結束，選牌畫面才跳出來
  endT: 0,
  settled() { return this.endT <= 0; },   // 出招的動畫：[{ s 誰, key 招式代號, a 方向, x, y 出手的位置, t, dir 這一刀往哪邊揮 }]（一個人可以同時有好幾個：主刀＋飛出去的刀光）
  reset() { MateFx.reset(); QueenView.reset(); GolemView.reset(); PriestView.reset(); PowerFx.reset(); EliteFx.reset(); UltFx.reset(); AltFx.reset(); RelicFx.reset(); PriceFx.reset(); CellarRooms.reset(); UnlockNote.reset(); TombFx.reset(); TombView.reset(); this.whits = []; this.spills = []; this.flares = []; this.bursts = []; this.waves = []; this.parts = []; this.chunks = []; this.rings = []; this.nums = []; this.banners = []; this.arcs = []; this.slashes = []; this.bolts = []; this.anims = []; this.flip = {}; this.prep = {}; this.prepN = {}; this.shake = 0; this.hurtFlash = 0; this.endT = 0; FinUI.reset(); FinFx.reset(); DuoFx.reset(); TriFx.reset(); RmbFx.reset(); PopFx.reset(); SoulFx.reset(); UniteFx.reset(); Notice.reset(); Dash.reset(); PFX.reset(); Feel.reset(); },
  burst(x, y, n, color, sp, life, size) { for (let i = 0; i < n; i++) { const a = rand(0, 7), v = rand(sp * 0.3, sp); this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, size: rand(size * 0.5, size), color }); } },
  // 跳出的字（傷害、提示）：一律跳出放大 → 往上飛 → 淡出（drawNums）；life＝留多久
  num(o) { TriFx.tag(o); o.max = o.life; o.y0 = o.y; this.nums.push(o); },
  ring(x, y, r0, r1, life, color, wd = 4) { this.rings.push({ x, y, r0, r1, life, max: life, color, wd }); },
  // 障礙物碎掉：石色方塊往上噴、掉回地上停一下再一格一格縮掉（RUBBLE.fly）＋底座一圈灰塵
  smash(o) {
    const F = RUBBLE.fly, L = FLOOR_LOOK[Run.floor % FLOOR_LOOK.length], r0 = Math.max(...OBSTACLES[o.kind].foot.map(f => Math.hypot(f[0], f[1]) + f[2]));
    for (let i = 0; i < F.n; i++) { const a = rand(0, 7), v = rand(F.sp * 0.3, F.sp); this.chunks.push({ x: o.x + Math.cos(a) * r0 * 0.5, y: o.y + Math.sin(a) * r0 * 0.4, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, z: 10, vz: F.g * F.up, t: 0, n: Math.round(rand(F.size[0], F.size[1])), color: i % 2 ? L.face : L.rim }); }
    this.ring(o.x, o.y, r0, r0 * 1.6, 0.35, '#cdbb9c', 5); this.shake = Math.max(this.shake, 5);
  },
  // 被擋住的火花（子彈打到盾、直線招碰到石頭）
  block(x, y) { this.burst(x, y, 7, '#c5b7aa', 190, 0.24, 3.5); this.ring(x, y, 5, 20, 0.16, 'ash', 3); },
  // 裂地、撞牆震一圈、跳劈落地：地上一圈推到剛好 r＋中間的碎石火花（pixelfx）
  quakeWave(x, y, r) { this.waves.push({ x, y, r, t: 0, K: BLUNT.quake, hv: 1, up: 0.15, out: 0.4 }); PFX.add('quake', x, y, { reach: r * CFG.VIEW.worldPx }); },
  // 濃毒瓶落地：地上一灘毒漿、12 滴濺出去（落點都在圈裡）、三片碎玻璃；有打中才在那群怪上面跳一次大字「毒 +n」（一隻跳一個會疊成一團）
  splat(ev) {
    this.spills.push({ x: ev.x, y: ev.y, r: ev.r, t: 0, thick: 1, n: (ev.x * 7 + ev.y * 3) % 97 | 0 }); this.shake = Math.max(this.shake, 2);
    for (let i = 0; i < 15; i++) { const a = i / 15 * 6.28 + rand(-0.15, 0.15), up = rand(0.12, 0.2), v = ev.r * rand(0.55, 0.9) / (up * 2); this.chunks.push({ x: ev.x, y: ev.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, z: 6, vz: RUBBLE.fly.g * up, t: 0, n: i % 5 === 2 ? 2 : 3 + i % 3, color: i % 5 === 2 ? '#9ac8a8' : ['#8cff5a', '#4a9a2a', '#c8ff9a'][i % 3] }); }
    const hit = allEnemies().concat(W.dummies).map(e => Object.assign({ r: e.r }, viewPos(e))).filter(v => Math.hypot(v.x - ev.x, v.y - ev.y) < ev.r + v.r); if (!hit.length) return;
    const y = Math.min(...hit.map(v => v.y)) - 122, o = this.nums.find(n => n.lg && n.max - n.life < 0.7 && Math.abs(n.x - ev.x) < 60 && Math.abs(n.y0 - y) < 60);   // 同一處連丟：加進同一個字、重新跳一次
    if (o) { o.lg += ev.n; o.v = `毒 +${o.lg}`; o.life = o.max; } else this.num({ x: ev.x, y, v: `毒 +${ev.n}`, c: STATUS_C.poison, life: 0.95, lg: ev.n });
  },
  // 鈍器重擊打中：怪腳下的地裂（不畫外圈，會被看成攻擊範圍）
  crackAt(v, K) { this.waves.push({ x: v.x, y: v.y, r: 30 / CFG.VIEW.worldPx, t: 0, K, crack: 1, up: 0.06, out: 0.3 }); },
  // 打中：像素火光（pixel_fx.js），K＝哪種鈍器（bluntOf）。被盾擋住：鈍器是灰方塊＋小圈，有刃的沿著揮的方向噴灰色刀屑＋一道斜的閃光（刀痕）
  hitSpark(v, a, heavy, blocked, e, K, pal, w) {
    if (!blocked && e && PFX.ok()) return PFX.hit(e, v, a, K, heavy, pal, w);
    if (blocked && K) return this.block(v.x + Math.cos(e.a) * e.r, v.y + Math.sin(e.a) * e.r);
    const c = blocked ? '#c5b7aa' : heavy ? '#ffd2a0' : '#ffffff';
    for (let i = 0; i < (heavy ? 14 : 7); i++) { const q = a + rand(-0.7, 0.7), sp = rand(150, heavy ? 520 : 360); this.parts.push({ x: v.x, y: v.y, vx: Math.cos(q) * sp, vy: Math.sin(q) * sp, life: 0.22, max: 0.22, size: rand(2, heavy ? 5 : 3.5), color: c }); }
    this.slashes.push({ x: v.x, y: v.y, a: a + Math.PI / 2 + rand(-0.4, 0.4), len: heavy ? 70 : 44, life: 0.12, max: 0.12, c });
  },
  // room：只跟這間房有關的標題（清完了、走進門…），換房間就收掉，不會跟下一間的疊在一起
  banner(text, sub, line, life = 2, room = false) { this.banners.push({ text, sub, line, life, max: life, room }); if (this.banners.length > 3) this.banners.shift(); },
  add(ev) { safe(null, () => this.play(ev)); },   // 特效出錯不能讓模擬那一步斷在一半
  play(ev) {
    if (!fxHere(ev) || (/^(finduo|fintri|rmbuse|altecho|altshot)$/.test(ev.k) && ev.s === Net.mySlot && !ev.local)) return;   // finduo、fintri、rmbuse、altecho、altshot：自己的已經馬上畫了，房主轉回來的不再演
    for (const q of [PriceFx, FinUI, FinFx, DuoFx, TriFx, RmbFx, PopFx, SoulFx, UniteFx, UltFx, AltFx, RelicFx, CellarRooms, PowerFx, Notice]) safe(null, () => q.add(ev));
    if (typeof Sfx !== 'undefined') Sfx.event(ev);
    const me = Net.mySlot, pl = s => playerBySlot(s);
    switch (ev.k) {
      // 同一個地方的新數字直接蓋在舊的上面（後畫的在上面），不往上堆
      case 'num': { PFX.num(ev);   // 同一隻怪同一下挨好幾段（多段的牌、再一次）：加進同一個數字、變大字、越多段震越兇
        const mate = !!ev.w && ev.w !== me, o = ev.id != null && this.nums.find(n => n.id === ev.id && !!n.mate === mate && n.max - n.life < (ev.pop && n.pop ? 0.6 : UltFx.merge(ev.id)));   // 引爆連炸：一直加進同一個數字，不然一隻跳五個
        if (o) { if (ev.pop) o.pop = Math.max(o.pop || 0, ev.pop); o.v += ev.v; o.n++; o.big = 1; o.g = o.g || ev.g; o.cr = o.cr || ev.cr; o.fin = o.fin || ev.fin; o.fl = o.fl || ev.fl; o.life = o.max = mate ? 0.6 : 1; if (!mate) this.shake = Math.max(this.shake, 3 + 2 * o.n); }
        else { const q = mate && pl(ev.w), side = q ? (q.x < ev.x ? -1 : 1) * 30 : 0; this.num({ id: ev.id, mate, pop: ev.pop, n: 1, g: ev.g, cr: ev.cr, cd: ev.fin ? PriceFx.now[ev.w || me] : 0, fin: ev.fin, fl: ev.fl, x: ev.x + side, y: ev.y + (mate ? 14 : 0), v: ev.v, c: ev.c, life: mate ? 0.6 : ev.big ? 1 : 0.7, big: ev.big }); if (!mate && ev.big || !mate && (ev.cr && GapFx.hit(ev.id, performance.now() / 1000))) this.shake = Math.max(this.shake, 5); }
      } break;
      case 'act': if (ev.s !== me || ev.local) {
        // 每一刀換邊揮（第二刀反手），後面那幾段（.p）跟著主刀的方向
        const part = /\.p/.test(ev.key) || !!ev.at;   // 接在串裡的畫在它出手的地方
        if (!part) { this.flip[ev.s] = -(this.flip[ev.s] || -1); delete this.prep[ev.s]; }
        this.anims.push({ s: ev.s, key: ev.key, a: ev.a, x: ev.x, y: ev.y, t: 0, dir: this.flip[ev.s] || 1, part, sx: ev.sx, sy: ev.sy, cd: /^f/.test(ev.key) ? PriceFx.now[ev.s] : 0 });
        if (this.anims.length > 80) this.anims.shift();
      } break;
      case 'prep': this.prep[ev.s] = { m: ev.m, fin: ev.fin, t: 0 }; break;
      case 'pull': PFX.add('pull', ev.x, ev.y, { mate: ev.s !== me }); break;   // 吸引（強化）：往要打的地方吸
      // 架勢接住了、空門、清空：角色頭上跳字
      case 'counter': this.ring(ev.x, ev.y, 10, 70, 0.3, '#cfe4ff', 5); this.num({ x: ev.x, y: ev.y - 56, v: '反擊！', c: MODES.stance.col, life: 0.8, big: 1 }); this.shake = Math.max(this.shake, 5); break;
      case 'expose': if (ev.s === me) this.num({ x: ev.x, y: ev.y - 56, v: '空門', c: TRAITS.expose.col, life: 0.7 }); break;
      case 'load': if (ev.s === me) this.num({ x: ev.x, y: ev.y - 56, v: `蓄右鍵 ${ev.n}`, c: TRAITS.load.col, life: 0.5 }); break;
      case 'nock': if (ev.s === me) this.num({ x: ev.x, y: ev.y - 56, v: `搭箭 ${ev.n}`, c: TRAITS.nock.col, life: 0.5 }); break;
      case 'purge': if (ev.s === me) this.num({ x: ev.x, y: ev.y - 56, v: '連擊清空', c: TRAITS.purge.col, life: 0.7 }); break;
      case 'die': if (ev.egg) { EliteFx.hit('hatch', ev); break; } if (!ev.boom) PFX.add('die', ev.x, ev.y); this.endT = Math.max(this.endT, 0.5); if (ev.big) this.shake = Math.max(this.shake, 4); break;
      case 'block': this.block(ev.x, ev.y); break;
      case 'firm': steadyHit.set(ev.id, performance.now() / 1000); break;
      case 'stone': this.burst(ev.x, ev.y, 14, '#b8a890', 200, 0.45, 4); this.ring(ev.x, ev.y, 10, 50, 0.3, '#cdbb9c', 4); this.shake = Math.max(this.shake, 3); break;
      case 'quake': this.quakeWave(ev.x, ev.y, ev.r); this.shake = Math.max(this.shake, 12); break;
      case 'wallslam':   // 同一下頂好幾隻撞牆：圈和字只出一次
        const slam = this.nums.some(n => n.slam && n.max - n.life < 0.15 && Math.hypot(n.x - ev.x, n.y0 + 62 - ev.y) < 160);
        if (!slam) { this.ring(ev.x, ev.y, 10, 80, 0.4, '#ffd84d', 7); this.num({ x: ev.x, y: ev.y - 62, v: '撞牆！', c: '#ffd84d', life: 0.9, big: 1, slam: 1 }); }
        this.burst(ev.x, ev.y, 14, '#d8c8b0', 260, 0.4, 4); this.shake = Math.max(this.shake, 9); break;
      case 'zap': this.bolts.push({ x0: ev.x0, y0: ev.y0, x1: ev.x1, y1: ev.y1, life: 0.18, max: 0.18, c: STATUS_C.shock }); PFX.add('zap', ev.x1, ev.y1); break;
      case 'spread': this.spills.push({ k: 'mist', x: ev.x, y: ev.y, r: ev.r, t: 0, n: ev.x % 97 | 0 }); break;
      case 'shatter': this.spills.push({ k: 'ice', x: ev.x, y: ev.y, r: ev.r, t: 0, n: ev.x % 97 | 0 }); PFX.add('shatter', ev.x, ev.y); this.num({ x: ev.x, y: ev.y - 40, v: '碎冰', c: STATUS_C.chill, life: 0.7 }); break;
      case 'freeze': this.num({ x: ev.x, y: ev.y - 40, v: '凍住', c: STATUS_C.chill, life: 0.8 }); break;
      case 'bury': if (!UltFx.pit(ev)) this.num({ x: ev.x, y: ev.y - 40, v: '埋住', c: '#c8a070', life: 0.8 }); break;
      case 'reap': { const q = W.players.find(x => x.slot === ev.s); if (ev.s === me && q) this.num({ x: ev.x, y: ev.y - 56, v: CHARS[q.char].rmb.name + '好了', c: UP_COL, life: 0.8 }); break; }
      case 'land': if (ev.c) this.quakeWave(ev.x, ev.y, ev.r); else this.ring(ev.x, ev.y, 10, ev.r, 0.3, '#ffd84d', 5); this.shake = Math.max(this.shake, 4); break;   // 右鍵落地的再一次（c：裂地炸開）
      case 'crack':   // 帶房號＝密室的牆裂開；沒帶＝右鍵落地的裂痕，時間到才炸
        if (ev.rm == null) { this.ring(ev.x, ev.y, ev.r, ev.r, ev.t, 'quake', 2); break; }
        this.burst(ev.x, ev.y, 40, '#ff8ad8', 320, 0.7, 6); this.ring(ev.x, ev.y, 10, 120, 0.6, '#ff8ad8', 6); this.shake = Math.max(this.shake, 8); this.banner('牆裂開了！', '後面有密室', null, 1.8, true); break;
      case 'stop': this.num({ x: ev.x, y: ev.y - 70, v: '停住', c: '#ffb14a', life: 0.9, big: 1 }); break;
      case 'guardbreak': this.shake = Math.max(this.shake, 3); break;   // 「盾開了」＋木屑在 notice_fx.js
      case 'armorbreak': this.num({ x: ev.x, y: ev.y - 78, v: '甲破了', c: PLATE.bar, life: 0.8 }); HardFx.crack(ev); this.shake = Math.max(this.shake, 3); break;
      case 'bell': HardFx.bell(ev); break;
      case 'interrupt': this.num({ x: ev.x, y: ev.y - 30, v: '打斷了', c: '#f3e6cc', life: 1, big: 1 }); this.shake = Math.max(this.shake, 6); break;   // 屍巫唸到一半被打斷
      case 'hurt': HardFx.thorn(ev); this.burst(ev.x, ev.y, 10, ev.arm ? '#ece1d8' : '#ff5470', 200, 0.35, 4); if (ev.s === me) { this.hurtFlash = ev.arm && !ev.v ? 0.12 : 0.35; this.shake = Math.max(this.shake, 7); } break;
      case 'down': this.ring(ev.x, ev.y, 10, 90, 0.6, '#ff5470', 5); MateLine.add(ev.s, 'down'); break;
      case 'revive': MateLine.drop(ev.s); this.ring(ev.x, ev.y, 10, 90, 0.6, '#6bff8f', 5); this.burst(ev.x, ev.y, 20, '#6bff8f', 200, 0.5, 4); break;
      case 'splash': if (ev.n) { this.splat(ev); break; } if (ev.out) this.bursts.push({ x: ev.x, y: ev.y, r: ev.r, t: 0 }); this.spills.push({ x: ev.x, y: ev.y, r: ev.r, t: 0, n: (ev.x * 7 + ev.y * 3) % 97 | 0 }); break;
      case 'repair': this.ring(ev.x, ev.y, 16, ev.r, 0.6, '#ffe8a0', 6); this.burst(ev.x, ev.y, 10 + ev.n * 4, '#ffe8a0', 160, 0.6, 4); this.num({ x: ev.x, y: ev.y - 70, v: `祈禱！光球 ${ev.n} 顆`, c: '#ffe8a0', life: 1.1, big: 1 });
        for (const [x, y] of ev.from || []) this.burst(x, y, 6, '#fff0a0', 120, 0.4, 3);
        break;
      case 'orb': this.burst(ev.x, ev.y - 10, 8, '#fff0a0', 110, 0.4, 3); break;
      case 'heal': this.num({ x: ev.x + 16, y: ev.y - 40, v: '+' + ev.v, c: '#6bff8f', life: 0.9, s: ev.s }); this.burst(ev.x, ev.y - 20, 8, '#6bff8f', 90, 0.5, 3); break;
      case 'noorb': if (ev.s === me) this.num({ x: ev.x, y: ev.y - 70, v: '附近沒有光球', c: '#f3e6cc', life: 0.7 }); break;
      case 'noscoop': if (ev.s === me) this.num({ x: ev.x, y: ev.y - 70, v: '面前沒有怪', c: '#b1a8a1', life: 0.7 }); break;
      case 'detonate': this.ring(ev.x, ev.y, 20, ev.r, 0.5, '#8cff5a', 6); this.shake = Math.max(this.shake, 6); break;
      case 'roar': if (ev.id) { EliteFx.on(ev); break; } { const p = pl(ev.s); this.ring(ev.x, ev.y, 20, ev.r, 0.55, p ? p.color : '#fff', 8); this.ring(ev.x, ev.y, 10, ev.r * 0.7, 0.45, '#ff5a5a', 5); this.num({ x: ev.x, y: ev.y - 40, v: '戰吼！力量＋護甲', c: '#ff8a8a', life: 1.2, big: 1 }); this.shake = Math.max(this.shake, 6); } break;
      case 'eswing': if (PriestView.on(ev) || TombView.on(ev) || EliteFx.on(ev)) break; this.arcs.push({ x: ev.x, y: ev.y, a: ev.a, r: ev.r, arc: ev.arc, life: 0.22, max: 0.22, c: '#ff4060' }); break;
      case 'lampon': case 'lampoff': case 'darkhit': case 'darkstop': case 'crossfire': PriestView.on(ev); break;
      case 'handslam': case 'handclap': case 'handsweep': case 'handbreak': case 'handgrow': GolemView.on(ev); break;
      case 'webtear': case 'webcut': case 'websnap': case 'webpop': case 'qstab': QueenView.on(ev); break;
      case 'eboom': if (QueenView.on(ev) || GolemView.on(ev) || TombView.on(ev) || EliteFx.on(ev)) break; if (ev.by === 'bomber') { this.shake = Math.max(this.shake, 5); break; } this.ring(ev.x, ev.y, 10, ev.r, 0.35, '#ff3b5c', 6); this.burst(ev.x, ev.y, 18, '#ff6a3d', ev.r * 2.5, 0.5, 5); this.shake = Math.max(this.shake, 5); break;
      case 'echain': case 'espray': case 'equake': case 'scream': EliteFx.on(ev); break;   // 精英新招（js/elite_fx.js）
      case 'blink': this.burst(ev.x, ev.y, 18, '#c08cff', 240, 0.45, 5); break;
      case 'bite': case 'soulout': case 'raise': case 'pour': case 'crush': case 'echohit': case 'lunge': case 'gaze': TombView.on(ev); break;
      case 'smash': { const o = terrain().obs[ev.rm] && terrain().obs[ev.rm][ev.i]; if (o) this.smash(o); break; }
      case 'thud': this.shake = Math.max(this.shake, 10); this.burst(ev.x, ev.y, 16, '#b7aca3', 260, 0.5, 5); break;
      case 'brood': this.ring(ev.x, ev.y, 40, 130, 0.5, '#b6ff5c', 5); break;
      case 'bossin': { R.look = { t: 0, x: ev.x, y: ev.y - 40 }; const B = BOSSES[ev.kind] || BOSSES.mother; this.banner(B.name + '出現', B.intro, UI_C.blood, 3); this.shake = 14; } break;
      case 'phase': { const B = W.boss && BOSSES[W.boss.kind] || BOSSES.mother; this.banner(B.name + (ev.n === 3 ? '拼命了' : '發狂了'), B['p' + ev.n], UI_C.blood, 2.4); TombView.on(ev); } break;
      case 'dig': this.burst(ev.x, ev.y, 30, '#a07a4a', 260, 0.6, 6); this.shake = Math.max(this.shake, 6); break;
      case 'floor': { const B = BOSSES[ev.boss]; this.banner(`第 ${ev.n + 1} 層`, `這層的王：${B.name}${ev.heal ? `　每人回 ${ev.heal}% 血` : ''}`, null, 3); } break;
      case 'wave': { const w = Run.rooms[ev.id]; if (w && w.list) this.banner(ROOM_KINDS[w.kind].name, roomList(w), null, 1.8, true); } break;
      case 'enter': { this.banners = this.banners.filter(b => !b.room); const w = Run.rooms[ev.id], T = w && ROOM_KINDS[w.kind]; if (T && !T.fight && !['start', 'train', 'hut'].includes(w.kind)) this.banner(T.name, T.desc, null, 2, true); } break;
      // 王房清完不出「門開了」：要走的是中間的洞（打倒王的標題已經講了），兩個一起出會互相矛盾
      case 'clear': { const w = Run.rooms[ev.id], here = w && w.id === (myRoom() || {}).id;
        if (!here || w.kind !== 'boss') { this.banner('清完了！', (ev.gold ? `每人 +${ev.gold} 金幣` : '') + (here ? '　門開了' : ''), null, 1.6, true); this.endT = Math.max(this.endT, 0.6); } } break;   // 選牌畫面不等字演完
      // 自己走門不用說；被拉進精英／王房、全隊往下一層才講
      case 'travel': if (ev.t > CFG.RUN.soloWait) { const T = Run.rooms[ev.to] && ROOM_KINDS[Run.rooms[ev.to].kind]; this.banner(ev.down ? '往下一層' : `隊友進了${T ? T.name : ''}房`, ev.down ? `${ev.t} 秒後全隊一起往下` : `${ev.t} 秒後把你拉過去`, null, ev.t, true); } break;
      case 'busy': { const q = pl(ev.s); if (q) this.num({ x: q.x, y: q.y - 44, v: '隊友在打架，打完才能進', c: '#ff8a8a', life: 1.2, big: 1 }); } break;
      // 連擊：存一層、一次打出去（只有自己看得到自己的連擊）
      case 'chain': if (ev.s === me) { const q = pl(me); if (q) this.num({ x: q.x, y: q.y - 46, v: `連擊 ${ev.n}`, c: TRAITS.chain.col, life: 0.6 }); } break;
      case 'chainGo': if (ev.s === me) { this.num({ x: ev.x, y: ev.y - 50, v: `連擊 ×${ev.n} 打出去！`, c: TRAITS.chain.col, life: 0.9, big: 1 }); this.shake = Math.max(this.shake, 3 + ev.n); } break;
      // 隊友給的（接力、鼓舞、掩護）：收到的人頭上寫給了什麼；甲擊：護甲變成傷害
      case 'gift': MateFx.gift(ev); break;
      case 'slam': this.num({ x: ev.x, y: ev.y - 50, v: `護甲 ${ev.n} 砸出去！`, c: TRAITS.slam.col, life: 0.9, big: 1 }); this.shake = Math.max(this.shake, 6); break;
      // 還有獎勵沒選就走到門口：不出去，選牌畫面直接跳出來
      case 'lvup': this.banner(`升級！Lv ${ev.lv + 1}`, `打完這間選一張${[...new Set(Array.from({ length: ev.n || 1 }, (_, i) => (moveLv(ev.lv - i) ? '招式' : '強化')))].reverse().join('、一張')}`, null, 1.6, true); break;
      case 'pickFirst': if (ev.s === me) RoomUI.want = true; break;
      case 'skip':this.num({ x: ev.x, y: ev.y - 40, v: '跳過一張！', c: '#6bff8f', life: 0.9, big: 1 }); break;
      case 'uring': this.ring(ev.x, ev.y, 10, ev.r, 0.4, ev.c, 4); break;
      case 'bossdie': this.burst(ev.x, ev.y, 120, '#ff5ad1', 600, 1.4, 9); this.ring(ev.x, ev.y, 20, 400, 1, '#ffd84d', 12); this.shake = 20; this.endT = Math.max(this.endT, 1.4); if (ev.mid) { this.banner(`打倒${BOSSES[ev.kind].name}！`, '中間的洞通往下一層', null, 2.4, true); this.endT = Math.max(this.endT, 2.4); } break;
      case 'buff': { const p = pl(ev.s); this.ring(ev.x, ev.y, 10, ev.r, 0.4, '#ff8a8a', 4); } break;
      case 'back': MateLine.add(ev.s, 'back'); break;
      case 'left': MateLine.add(ev.s, ev.bye ? 'bye' : 'left'); break;
    }
  },
  update(dt) {
    this.endT -= dt;
    for (const s in this.prep) if ((this.prep[s].t += dt) > 3) delete this.prep[s];   // 沒收到出手（掉封包）也不會一直畫
    for (const p of this.parts) { if (p.fo) { const q = playerBySlot(p.fo); if (q) { p.x += q.x - p.fx; p.y += q.y - p.fy; p.fx = q.x; p.fy = q.y; } }   // fo：跟著這個人移動
      p.x += p.vx * dt; p.y += p.vy * dt; const k = decay(0.05, dt); p.vx *= k; p.vy *= k; p.life -= dt; }
    this.parts = this.parts.filter(p => p.life > 0); if (this.parts.length > 1500) this.parts.splice(0, this.parts.length - 1500);
    for (const q of this.waves) q.t += dt; this.waves = this.waves.filter(q => q.t < q.up + q.out);
    for (const r of this.rings) r.life -= dt; this.rings = this.rings.filter(r => r.life > 0);
    for (const c of this.chunks) { c.t += dt; if (c.z > 0 || c.vz > 0) { c.x += c.vx * dt; c.y += c.vy * dt; c.vz -= RUBBLE.fly.g * dt; c.z = Math.max(0, c.z + c.vz * dt); if (!c.z) { c.vz = 0; c.land = c.t; } } }
    for (const q of this.whits) q.t += dt; this.whits = this.whits.filter(q => q.t < 0.45); for (const q of this.spills) q.t += dt; this.spills = this.spills.filter(q => q.t < 0.5);
    for (const q of this.flares) q.t += dt; this.flares = this.flares.filter(q => q.t < 0.5);
    for (const q of this.bursts) q.t += dt; this.bursts = this.bursts.filter(q => q.t < 0.3);
    this.chunks = this.chunks.filter(c => c.land == null || c.t - c.land < RUBBLE.fly.stay + RUBBLE.fly.fade);
    for (const a of this.arcs) a.life -= dt; this.arcs = this.arcs.filter(a => a.life > 0);
    for (const s of this.slashes) s.life -= dt; this.slashes = this.slashes.filter(s => s.life > 0);
    for (const b of this.bolts) b.life -= dt; this.bolts = this.bolts.filter(b => b.life > 0);
    for (const n of this.nums) n.life -= dt; this.nums = this.nums.filter(n => n.life > 0); if (this.nums.length > 150) this.nums.splice(0, this.nums.length - 150);
    for (const b of this.banners) b.life -= dt; this.banners = this.banners.filter(b => b.life > 0);
    const me = playerBySlot(Net.mySlot), frozen = me && me.hitStop > 0;   // 自己打中停頓時，自己的揮刀動畫也停
    for (const an of this.anims) if (!(frozen && an.s === me.slot && !an.part)) an.t += dt;
    this.anims = this.anims.filter(an => an.t < (an.sx != null ? 1.2 : 0.8));   // 留在地上的一灘久一點
    this.shake = Math.max(0, this.shake - dt * 40); this.hurtFlash = Math.max(0, this.hurtFlash - dt);
  },
};

// 遊戲畫面上的字一律思源黑體 900（index.html 載入；沒載到退回系統字）
const GAME_FONT = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
const SERIF_FONT = '"Noto Serif TC", "Songti TC", serif';   // 角色名、牌名、標題、橫幅
// 打王的鏡頭：王被上面的血條蓋到、或跑到畫面外，往牠那邊挪剛好看得到整隻；挪到頂自己也還在畫面裡。王本來就看得到就不挪。各看各的
const BossCam = {
  x: 0, y: 0, k: 3.5, max: [0.35, 0.75], pad: 14,   // k 跟多快；max 最多讓自己離中間幾成（左右、上下）；pad 離邊幾個畫面點
  // 要看到什麼：[x, y, 左右多寬, 往上多高, 往下多少, 離太遠就不挪]
  look(me) {
    const b = W.boss, r = myRoom(), T = CFG.VIEW.tilt; if (!me || me.down || Run.hut || Run.train) return null;
    if (iFight()) { if (!b || !(b.hp > 0) || deep(b)) return null; const v = viewPos(b); return [v.x, v.y, b.r * 1.7, bossTop(b) / T, b.r * 0.4, 0]; }
    if (!r || !roomCalm(r)) return null; const obj = ROOM_KINDS[r.kind].obj; if (!r.stairs && !(obj && (obj === 'shop' || objLeft(r, me.slot) > 0))) return null;
    const q = !r.stairs && obj === 'table' ? tblSpot(r, me.slot) || roomMid(r) : roomMid(r); return [q.x, q.y, 60, 84 / T, 34, 1];
  },
  want(me, g, vw, vh) {
    const q = this.look(me); if (!q) return [0, 0];
    const v = { x: q[0], y: q[1] }, T = CFG.VIEW.tilt, u = R.Z * T, P = this.pad, w = q[2], x0 = g.x - vw / 2 + P / R.Z, y0 = g.y - vh / 2 + (safeY() + 58 + P) / u, y1 = g.y + vh / 2 - (HUD_H() + P) / u, fit = (a, b0, lo, hi) => (b0 - a > hi - lo ? (a + b0 - lo - hi) / 2 : a < lo ? a - lo : b0 > hi ? b0 - hi : 0);
    const mx = vw / 2 * this.max[0], my = (y1 - y0) / 2 * this.max[1];
    const lim = (n, m) => { const a = Math.abs(n); return a <= m ? n : Math.sign(n) * (q[5] ? Math.max(0, 2 * m - a) : m); };   // 房間裡的東西遠到挪了也看不到：慢慢放掉，不把自己推到邊上
    return [lim(fit(v.x - w, v.x + w, x0, x0 + vw - 2 * P / R.Z), mx), lim(fit(v.y - q[3], v.y + q[4], y0, y1), my)];
  },
  step(dt, me, g, vw, vh) { const [x, y] = this.want(me, g, vw, vh), q = 1 - Math.exp(-this.k * dt); this.x += (x - this.x) * q; this.y += (y - this.y) * q; g.x += this.x; g.y += this.y; },
};
// ---------- 畫一幀 ----------
function renderFight(dt) {
  const main = R.ctx, me = playerBySlot(Net.mySlot);
  PXC.frame(); for (const q of [Fx, PFX, Feel, FinUI, FinFx, DuoFx, TriFx, RmbFx, PopFx, SoulFx, UniteFx, UltFx, AltFx, RelicFx, CellarRooms, EliteFx, TombFx, MateFx, QueenView, GolemView, PriestView, PowerFx, PriceFx, Notice, HutArt]) safe(null, () => q.update(dt));
  const pxs = R.pxs(), PX = CFG.VIEW.worldPx;
  R.Z = pxs * CFG.VIEW.worldPx;   // 鏡頭：至少看到 res／worldPx（1200×750）的範圍
  const T = CFG.VIEW.tilt, vw = R.w / R.Z, vh = R.h / (R.Z * T), fx = me ? me.x : A.w / 2, fy = me ? me.y : A.h / 2;
  // 鏡頭一直跟著人；人放在扣掉下面 HUD 之後的正中間
  const mine = myRoom(), hud = HUD_H() / (R.Z * T), goal = { x: fx, y: fy + hud / 2 };
  if (Run.hut) { const B = HUT.box, fit = (v, a, b, w) => (b - a <= w ? (a + b) / 2 : clamp(v, a + w / 2, b - w / 2)); goal.x = fit(goal.x, B[0], B[2], vw); goal.y = fit(fy, B[1], B[3], vh); }   // 小屋：看得到整間就不動，放不下才跟著人、不露出外面
  BossCam.step(dt, me, goal, vw, vh);
  if (!R.cam || Math.hypot(R.cam.x - goal.x, R.cam.y - goal.y) > 1500) R.cam = goal;   // 傳送、換層：直接過去
  else { const k = 1 - Math.exp(-9 * dt); R.cam = { x: R.cam.x + (goal.x - R.cam.x) * k, y: R.cam.y + (goal.y - R.cam.y) * k }; }
  R.lookStep(dt, me);
  const sh = Fx.shake, push = Feel.push || { x: 0, y: 0 }, kick = FinFx.kickAt(), sx = rand(-sh, sh) + push.x * pxs + kick.x, sy = rand(-sh, sh) + push.y * pxs + kick.y;
  R.G = pxs * R.dpr;   // 一格（遊戲像素）是螢幕幾點：整數（docs/畫面規範.md 第六節）
  { const Zd = R.Z * R.dpr, hx = (R.w / 2 + sx) * R.dpr, hy = (R.h / 2 + sy) * R.dpr, ky = Zd * T;   // 鏡頭對齊螢幕點：地面的圖每一格才一樣寬
    R.camX = (Math.round((R.cam.x + R.pan.x) * Zd - hx) + hx) / Zd; R.camY = (Math.round((R.cam.y + R.pan.y) * ky - hy) + hy) / ky; }
  const toWorld = c => { c.translate(R.w / 2 + sx, R.h / 2 + sy); c.scale(R.Z, R.Z * T); c.translate(-R.camX, -R.camY); };
  // 世界畫在螢幕解析度的一層（R.lo）：圖用最近點放大（每格 R.G 點），位置可以停在任何一點；字、血條、按鍵提示收進 R.over，在白邊上面畫
  R.over = [];
  bigGlowFrame(); safe(null, () => Warm.step());
  // 怪、王、子彈、預兆只屬於打架那間：我不在那間就不畫；隊友只畫跟我同一間的
  // 看得到的房間（密室打開前不畫）照南北排，每間畫在地圖上的位置
  const near = mine ? Run.rooms.filter(r => !secretHidden(r) && roomVisible(r, vw, vh)) : [];
  const fr = fightRoom(), fightOn = !!fr && near.includes(fr);

  if (!R.lo) R.lo = document.createElement('canvas');
  const q = R.dpr;
  if (R.lo.width !== main.canvas.width || R.lo.height !== main.canvas.height) { R.lo.width = main.canvas.width; R.lo.height = main.canvas.height; }
  const lo = R.lo.getContext('2d');
  ringsBegin(lo, main.canvas.width, main.canvas.height, R.dpr / q);
  { const ctx = lo;
  ctx.setTransform(q, 0, 0, q, 0, 0);
  ctx.fillStyle = '#0a0706'; ctx.fillRect(0, 0, R.w, R.h);
  ctx.save(); toWorld(ctx);
  // 先畫完所有房間的地面（地板、走道、牆：用房間自己的座標，移到它在地圖上的位置），再畫站著的東西：人在走道上時不會被隔壁那間的地板蓋住
  for (const r of near) { R.ofs = roomOrg(r); safe(ctx, () => { ctx.save(); ctx.translate(R.ofs.x, R.ofs.y); drawRoomGround(ctx, r, me); ctx.restore(); }); }
  R.ofs = { x: 0, y: 0 };
  for (const r of near) for (const i of r.broke || []) drawRubble(ctx, terrain().obs[r.id][i]);
  drawMarks(ctx, fightOn, dt);
  drawStanding(ctx, near, fightOn, me, dt);
  drawFx(ctx); safe(ctx, () => SoulFx.draw(ctx)); if (Run.hut) safe(ctx, () => HutArt.light(ctx));
  ctx.restore();
  }
  const ctx = main;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(R.lo, 0, 0); ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
  RINGS.ctx = null;
  if (RINGS.any) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(RINGS.cv, 0, 0); ctx.restore(); }   // 白邊（原本的解析度）
  if (App.screen === 'result') return;   // 蓋上結算：後面只留地圖、人和怪，不畫字、血條、牌、HUD
  ctx.save(); toWorld(ctx);
  for (const f of R.over) safe(ctx, () => f(ctx));
  if (me) deckOf(me.slot).forEach(cardArtImage);   // 先載好整排的牌圖，換到下一張時不會空一格
  if (me && !me.down && (!Run.hut || HutUI.near && HutUI.near.k === 'dummy') && !UltFx.busy(me.slot)) safe(ctx, () => { ctx.save(); upright(ctx, me.x, me.y); drawNextCards(ctx, me); ctx.restore(); });
  if (fightOn) for (const e of W.enemies.concat(W.boss && W.boss.hp > 0 ? [W.boss] : [])) safe(ctx, () => { const v = viewPos(e); ctx.save(); upright(ctx, v.x, v.y); drawEnemyStatus(ctx, e); ctx.restore(); });
  for (const d of W.dummies) if (near.some(r => r.id === d.room)) safe(ctx, () => { const v = R.ease.get('e' + d.id) || d; ctx.save(); upright(ctx, v.x, v.y); drawEnemyStatus(ctx, d); if (!Run.train) drawDpsPlate(ctx, d, v, me); ctx.restore(); });
  safe(ctx, () => GapFx.draw(ctx));
  safe(ctx, () => PowerFx.over(ctx));   // 在收尾、大招底下
  safe(ctx, () => TriFx.draw(ctx, false)); safe(ctx, () => UniteFx.draw(ctx, false)); safe(ctx, () => UniteFx.mark(ctx)); safe(ctx, () => TriFx.hands(ctx)); safe(ctx, () => RmbFx.draw(ctx, false)); safe(ctx, () => PopFx.draw(ctx, false)); safe(ctx, () => UltFx.draw(ctx, false)); safe(ctx, () => AltFx.draw(ctx, false)); safe(ctx, () => RelicFx.draw(ctx, false));   // 在自己前面畫：自己永遠疊在光上面
  if (fightOn) safe(ctx, () => { Notice.drawSelf(ctx, me); PowerFx.mine(ctx, me); });
  for (const f of [() => MateFx.draw(ctx), () => DuoFx.draw(ctx, false), () => PriceFx.drawBurns(ctx), () => PriceFx.drawSips(ctx), () => FinUI.drawNames(ctx), () => UniteFx.shrink(), () => drawNums(ctx), () => UniteFx.num(ctx), () => SoulFx.drawNum(ctx), () => Notice.drawWords(ctx)]) safe(ctx, f);
  ctx.restore();
  if (!Run.hut) { safe(ctx, () => PriestView.hud(ctx)); safe(ctx, () => drawHud(ctx, me)); }   // 小屋沒有血條、牌、小地圖
}

// 房間在不在鏡頭裡（多留一段，走道和牆也算）
function roomVisible(r, vw, vh) {
  const { x, y } = roomOrg(r), m = 320;
  return x - m < R.camX + vw / 2 && x + A.w + m > R.camX - vw / 2 && y - m < R.camY + vh / 2 && y + A.h + m > R.camY - vh / 2;
}
const secretHidden = r => r.kind === 'secret' && !Run.rooms.some(x => x.hidden && x.doors[x.hidden] === r.id && x.revealed);
function drawRoomGround(ctx, room, me) {
  if (Run.hut) return HutArt.ground(ctx);
  drawGround(ctx, room);
  drawCandles(ctx, room); safe(ctx, () => DenArt.live(ctx, room));
  drawRoom(ctx, room, me);
}
// 地上的記號：貼地的揮擊和衝擊波（最下面，才不會蓋住預兆）、預兆紅圈、瓶子的影子
function drawMarks(ctx, fightOn, dt) {
  safe(ctx, () => PowerFx.ground(ctx)); safe(ctx, () => QueenView.ground(ctx)); safe(ctx, () => GolemView.ground(ctx)); safe(ctx, () => PriestView.ground(ctx)); safe(ctx, () => TriFx.drawDark(ctx)); safe(ctx, () => UltFx.drawDark(ctx));
  for (const p of W.players) if (!p.gone && !p.down) for (const an of Fx.anims) if (an.s === p.slot) safe(ctx, () => drawSlash(ctx, p, an.part ? an : p.slot !== Net.mySlot && R.ease.get('p' + p.slot) || p, an, true));
  for (const q of Fx.waves) safe(ctx, () => drawWave(ctx, q));
  for (const q of Fx.spills) safe(ctx, () => drawSpill(ctx, q));
  for (const f of [() => UltFx.draw(ctx, true), () => AltFx.draw(ctx, true), () => RelicFx.draw(ctx, true), () => TriFx.draw(ctx, true), () => UniteFx.draw(ctx, true), () => RmbFx.draw(ctx, true), () => PopFx.draw(ctx, true), () => EliteFx.draw(ctx), () => TombFx.draw(ctx), () => TombView.draw(ctx)]) safe(ctx, f);   // 大片的光：在紅圈下面
  if (Run.train) for (const d of W.dummies) drawDummyTele(ctx, d);
  if (fightOn) {
    for (const c of W.tele) safe(ctx, () => drawTele(ctx, c));
    safe(ctx, () => TombView.souls(ctx));
    for (const e of W.enemies) safe(ctx, () => drawEnemyTelegraph(ctx, e, dt));
    if (W.boss && W.boss.hp > 0) safe(ctx, () => drawBossTelegraph(ctx, W.boss));
    safe(ctx, () => TombFx.draw(ctx, false, true)); safe(ctx, () => PriestView.draw(ctx));
  }
  for (const o of W.lobs) safe(ctx, () => drawLobShadow(ctx, o));
  for (const z of W.zones || []) safe(ctx, () => drawZone(ctx, z));
  for (const q of W.pits || []) safe(ctx, () => drawPit(ctx, q));
  if (fightOn) safe(ctx, () => HardFx.ground(ctx, dt));
  for (const f of [() => Notice.drawGround(ctx), () => FinFx.drawGlows(ctx), () => DuoFx.draw(ctx, true), () => TriFx.feet(ctx), () => PFX.draw(ctx, 'ground')]) safe(ctx, f);
  if (fightOn && W.boss && W.boss.hp > 0) safe(ctx, () => { const v = viewPos(W.boss); drawJetGround(ctx, W.boss, v); drawJetSpout(ctx, W.boss, v, true); });
  if (fightOn) safe(ctx, () => Feel.drawDust(ctx));
}
// 聖域：地上一片暗金的磨石光，邊上每隔一段一個小十字，光點往上飄；快消失時變淡
function drawZone(ctx, z) {
  const f = clamp((z.life - z.t) / 0.6, 0, 1), G = 1 / CFG.VIEW.worldPx, R1 = z.r, N = 12, puls = 0.5 + 0.5 * Math.sin(z.t * 3);
  pxFx(ctx, z.x, z.y, R1 + 3, R1 + 3, 'holy', (dx, dy) => { const r = rad(dx, dy), b = R1 - r, s = (Math.atan2(dy, dx) / TAU + 1) * N, d = (mod(s, 1) - 0.5) / N * TAU * r;
    if (b < 1.2 * G) return Math.abs(d) < R1 * 0.2 ? 0.55 * f : 0.25 * f;
    const ca = (Math.floor(s) + 0.5) / N * TAU, qx = Math.abs(dx - Math.cos(ca) * (R1 - 10 * G)), qy = (dy - Math.sin(ca) * (R1 - 10 * G)) * CFG.VIEW.tilt; if ((qx < G && qy > -3 * G && qy < 5 * G) || (qx < 3 * G && Math.abs(qy) < G)) return (0.52 + 0.14 * puls) * f;
    return (0.05 + 0.02 * puls + 0.14 * Math.pow(r / R1, 5)) * f; }, { k: z, r1: R1 });
  ctx.save(); upright(ctx, z.x, z.y); ctx.globalAlpha = f;
  for (let i = 0; i < 9; i++) { const h = z.t * 0.5 + i * 0.37, ph = h - Math.floor(h), a = i * 2.4 + Math.floor(h), rr = R1 * (0.3 + 0.6 * hash2(i, Math.floor(h), 2)); ctx.fillStyle = ph < 0.5 ? '#d8b868' : '#8a6e34'; ctx.fillRect(z.x + Math.cos(a) * rr, z.y + Math.sin(a) * rr * CFG.VIEW.tilt - ph * 24, G, G * (ph < 0.5 ? 2 : 1)); }
  ctx.restore(); ctx.globalAlpha = 1;
}
// 站著的東西照前後排（下面的蓋住上面的）；鑽地巨蟲是趴在地上的長條，不拉高
function drawStanding(ctx, near, fightOn, me, dt) {
  const stand = [], boss = fightOn && W.boss && W.boss.hp > 0;
  if (fightOn) for (const e of W.enemies) stand.push([viewPos(e).y, () => { const v = R.eased('e' + e.id, e.x, e.y, dt); spawnRing(ctx, e, v); Feel.drawGhosts(ctx, e); PFX.drawOn(ctx, 'e' + e.id, 'back', v); ctx.save(); upright(ctx, v.x, v.y); drawOutlined(ctx, 'e' + e.id, v, monBox(e.type), g => drawEnemy(g, e, dt), ENEMIES[e.type].noRim ? 0 : 1, Notice.rim(e)); if (e.buried > 0 && !(UltFx.sink(e) > 0 && UltFx.sink(e) < 1)) drawMound(ctx, v, e.r, e); if (e.frozen > 0) drawIce(ctx, v, e.r, e); ctx.restore(); if (e.chill > 0 && !(e.frozen > 0)) drawChill(ctx, v, e.r, e.chill); PFX.drawOn(ctx, 'e' + e.id, 'front', v); }]);
  if (boss) stand.push([W.boss.y, () => { const B = W.boss, flat = B.kind === 'worm', v = R.eased('b' + B.id, B.x, B.y, dt); ctx.save(); if (flat) { drawWormAll(ctx, B, v); } else { drawLeapTrail(ctx); PFX.drawOn(ctx, 'e' + B.id, 'back', v); ctx.save(); upright(ctx, v.x, v.y); drawOutlined(ctx, 'boss', v, B.kind === 'king' ? KING_BOX : isQueen(B) ? QueenView.box(B) : isPriest(B) ? PRIEST_BOX : BOSS_BOX, g => { drawBoss(g, B, dt); UniteFx.shell(g, B); }, 1, Notice.rim(B)); ctx.restore(); if (B.chill > 0) drawChill(ctx, v, B.r, B.chill); PFX.drawOn(ctx, 'e' + B.id, 'front', v); } ctx.restore(); }]);   // 鑽地巨蟲是貼地的長條：小圖開大、腳底放中間；鑽在地下只有土堆，不描
  for (const d of W.dummies) if (near.some(r => r.id === d.room)) stand.push([viewPos(d).y, () => drawDummy(ctx, d, dt)]);
  for (const p of W.players) if (!p.gone) stand.push([MateFx.y(p, me), () => drawPlayer(ctx, p, p === me, dt)]);
  for (const r of near) (terrain().obs[r.id] || []).forEach((o, i) => { if (!(r.broke || []).includes(i)) stand.push([o.y, () => drawObstacle(ctx, o)]); });
  for (const r of near) fenceItems(ctx, r, stand);
  for (const s of W.stones || []) if (s.t >= 0) stand.push([s.y, () => (s.slot ? drawStone(ctx, s) : TombView.stele(ctx, s))]);
  TombView.stand(ctx, stand, fightOn); safe(ctx, () => QueenView.stand(ctx, stand)); safe(ctx, () => GolemView.stand(ctx, stand)); safe(ctx, () => PriestView.stand(ctx, stand)); safe(ctx, () => PowerFx.stand(ctx, stand)); safe(ctx, () => AltFx.stand(ctx, stand)); safe(ctx, () => RelicFx.stand(ctx, stand)); safe(ctx, () => CellarRooms.stand(ctx, near, stand, me)); safe(ctx, () => UltFx.stand(ctx, stand));
  if (Run.hut) HutArt.stand(ctx, stand);
  stand.sort((a, b) => a[0] - b[0]);
  for (const [, f] of stand) safe(ctx, f);
  safe(ctx, () => drawOccluded(ctx, near));
  for (const o of W.orbs || []) safe(ctx, () => drawOrb(ctx, o));
  if (fightOn) safe(ctx, () => HardFx.over(ctx));
  if (fightOn || Run.train) safe(ctx, () => drawBullets(ctx));
  for (const o of W.lobs) safe(ctx, () => drawLob(ctx, o));
}
// ---------- 地面：每間房（連同周圍半段空隙）一次畫好存起來（GROUND），之後每幀貼上 ----------
//   照 terrain.js 的格子畫，一格一塊固定像素的圖塊（像 Godot 的 TileMap）：石頭頂、地板（平塗，通路也是）、北邊的牆面（磚）、牆緣、地上的小東西
//   每層一套樣子（FLOOR_LOOK）；精英房：地上儀式圈、通往它的通路有拖行的血痕
const FLOOR_LOOK = [
  { rock: '#17120f', rockHi: '#211a15', face: '#2c241e', faceLine: '#251e19', faceLit: '#4a3f35', rim: '#5a4d41', rimHi: '#6b5d4f', pile: 'bones', floor: '#2b2520', floorHi: '#332c26', floorLo: '#25201b', decals: ['bone', 'bone', 'skull', 'crack', 'moss'] },
  { rock: '#120f0c', rockHi: '#1c1611', face: '#2a2018', faceLine: '#231b14', faceLit: '#4a3a2a', rim: '#5c4a36', rimHi: '#6e5a42', pile: 'eggs', floor: '#30271e', floorHi: '#382e24', floorLo: '#2a2219', decals: ['slime', 'slime', 'eggs', 'shard', 'crack'] },
  { rock: '#101116', rockHi: '#191b21', face: '#2b2e37', faceLine: '#22252d', faceLit: '#4b505d', rim: '#5f646f', rimHi: '#777d8a', pile: 'bones', floor: '#282a30', floorHi: '#30333a', floorLo: '#222429', slab: '#212329', ashlar: 1, boneEye: '#ffcf4a', obs: { broken: 'statue', coffin: 'sarc', stones: 'steles', pile: 'lamps', grand: 'royal' }, decals: ['crack', 'crack', 'bone', 'rubble', 'skull'] },
];
// 通路的樣子（CFG.MAP.passStyles）：兩邊斷掉的拱柱、碎石；地板跟房間一樣
const PASS_LOOK = {
  arcade: { stub: 1, rubble: 0.04 },
  rubble: { stub: 0, rubble: 0.25 },
};
const GROUND = { terr: null, key: '', cv: {} };   // key：地面還照什麼畫，變了就整層重畫——這層的王（王房的佈置，boss_den.js）、打開了哪些密室（通路本來是牆）
const denGround = G => { const i = Math.round(G.x / MT), j = Math.round(G.y / MT); safe(null, () => DenArt.paint(G.cv.getContext('2d'), i, j, Math.round((G.x + G.w) / MT), Math.round((G.y + G.h) / MT))); return G; };
const hash2 = (i, j, s) => { let h = (i * 374761393 + j * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// 平滑的雜訊（格子點隨機、中間平滑內插）：斑塊用
function noise2(x, y, s) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(i, j, s), b = hash2(i + 1, j, s), c = hash2(i, j + 1, s), d = hash2(i + 1, j + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function groundOf(room) {
  const T = terrain(), key = Run.boss + Run.rooms.map(r => (r.revealed ? ',' + r.id : '')).join('');
  if (GROUND.terr !== T || GROUND.key !== key) { GROUND.terr = T; GROUND.key = key; GROUND.cv = {}; }
  return GROUND.cv[room.id] || (GROUND.cv[room.id] = denGround(makeGround(room, T)));
}
// ---------- 地面圖集（像 Godot 的 TileSet）：每種圖塊畫一次排在一張圖上，地圖只記每格用哪一塊、畫的時候照編號貼 ----------
//   每層一套（FLOOR_LOOK）。之後換手繪圖：照同樣的排法畫一張圖集換掉 tileSet 的 cv 就好（shot.mjs 輸出程式畫的範本 tests/out/tileset_*.png）
//   r<接法>_<變化>：石頭頂 47 種接法（Godot 的 3×3 minimal）；f<上面是石頭><左開><右開><磚縫錯位>：牆面；g0～2：地板（平塗、零星小斑）；cNW／cNE、kSW／kSE、fBL／fBR／fTL／fTR、kNW／kNE：外角、內角的圓角（疊上去）；
//   shN／shW：牆腳的影子（疊在地板上）
const TILESET = {};
// 石頭頂的接法：上右下左＋四個斜角（斜角只有兩邊都是石頭時才算），合起來 47 種
function blob47(n, e, s, w, ne, se, sw, nw) {
  return (n ? 1 : 0) | (e ? 2 : 0) | (s ? 4 : 0) | (w ? 8 : 0) | (n && e && ne ? 16 : 0) | (s && e && se ? 32 : 0) | (s && w && sw ? 64 : 0) | (n && w && nw ? 128 : 0);
}
function tileSet(L) {
  const key = L.rock + L.floor;
  if (TILESET[key]) return TILESET[key];
  const TW = MT * CFG.VIEW.worldPx, TH = TW * CFG.VIEW.tilt, RW = 3, list = [], at = {};
  const add = (k, f) => { at[k] = list.length; list.push(f); };
  const rect = (c, x, y, w, h) => { G.fillStyle = c; G.fillRect(x, y, w, h); };
  let G = null;
  // 石頭頂：旁邊不是石頭頂的那幾邊描牆緣；凹角補一點，線才連得起來
  const masks = new Set(); for (let m = 0; m < 256; m++) masks.add(blob47(m & 1, m & 2, m & 4, m & 8, m & 16, m & 32, m & 64, m & 128));
  for (const m of masks) for (const sp of [0, 1, 2]) add('r' + m + '_' + sp, (X, Y) => {
    rect(L.rock, X, Y, TW, TH);
    if (sp) rect(L.rockHi, X + (sp === 1 ? 8 : 19), Y + (sp === 1 ? 6 : 13), 6, 4);
    G.fillStyle = L.rim;
    const n = m & 1, e = m & 2, s = m & 4, w = m & 8;
    if (!n) G.fillRect(X, Y, TW, RW); if (!s) G.fillRect(X, Y + TH - RW, TW, RW);
    if (!w) G.fillRect(X, Y, RW, TH); if (!e) G.fillRect(X + TW - RW, Y, RW, TH);
    if (n && w && !(m & 128)) G.fillRect(X, Y, RW, RW); if (n && e && !(m & 16)) G.fillRect(X + TW - RW, Y, RW, RW);
    if (s && w && !(m & 64)) G.fillRect(X, Y + TH - RW, RW, RW); if (s && e && !(m & 32)) G.fillRect(X + TW - RW, Y + TH - RW, RW, RW);
  });
  // 牆面：一排排磚（磚縫只比牆面暗一階，跟平的地面分得開就好）；兩側是地板就描邊（跟上面石頭頂的牆緣接成一圈）
  for (let q = 0; q < 16; q++) add('f' + (q >> 3 & 1) + (q >> 2 & 1) + (q >> 1 & 1) + (q & 1), (X, Y) => {
    const topAbove = q >> 3 & 1, oL = q >> 2 & 1, oR = q >> 1 & 1, par = q & 1;
    rect(L.face, X, Y, TW, TH);
    G.fillStyle = L.faceLine;
    if (L.ashlar) { for (let r = 0; r < 3; r++) { G.fillStyle = L.faceLine; G.fillRect(X, Y + r * 8 + 7, TW, 1); G.fillRect(X + ((r + par) % 2 ? 0 : 16), Y + r * 8, 1, 7); G.fillStyle = L.faceLit; G.globalAlpha = 0.35; G.fillRect(X, Y + r * 8, TW, 1); G.globalAlpha = 1; } }   // 王陵：整齊的大塊方石
    else for (let r = 0; r * 6 < TH; r++) { G.fillRect(X, Y + r * 6 + 5, TW, 1); G.fillRect(X + ((r + par) % 2 ? 9 : 25), Y + r * 6, 1, 5); }
    if (!topAbove) rect(L.rim, X, Y, TW, RW);
    if (oL) rect(L.rim, X, Y, RW, TH); if (oR) rect(L.rim, X + TW - RW, Y, RW, TH);
  });
  // 地板：大片平塗，看不出一格一格；零星幾格有淺色、深色的小斑
  const speck = (c, pts) => (X, Y) => { rect(L.floor, X, Y, TW, TH); for (const [x, y, w, h] of pts) rect(c, X + x, Y + y, w, h); };
  add('g0', speck(L.floor, []));
  add('g1', speck(L.floorHi, [[8, 6, 3, 3], [12, 9, 3, 3], [24, 15, 3, 3]]));
  add('g2', speck(L.floorLo, [[17, 5, 3, 3], [20, 8, 6, 3], [6, 17, 3, 3]]));
  // 圓角（一階一階，每階一格牆緣粗）：石頭頂的外角切掉一塊露出地板、地板的內角補一塊石頭，沿邊一格牆緣跟直的牆緣接起來
  //   sx、sy：從那個角往格子裡面的方向
  const CR = 4 * RW, corner = (sx, sy, fill, fc = L.rock) => (X, Y) => {
    for (let b = 0; b < CR + RW; b += RW) for (let a = 0; a < CR + RW; a += RW) {
      const d = Math.hypot(a + RW / 2 - CR, b + RW / 2 - CR), c = fill ? (d > CR + RW ? fc : d > CR ? L.rim : null) : (d > CR ? L.floor : d > CR - RW ? L.rim : null);
      if (c && (fill || (a < CR && b < CR))) rect(c, X + (sx > 0 ? a : TW - RW - a), Y + (sy > 0 ? b : TH - RW - b), RW, RW);
    }
  };
  add('cNW', corner(1, 1, false)); add('cNE', corner(-1, 1, false));
  add('kSW', corner(1, -1, true)); add('kSE', corner(-1, -1, true));
  add('fBL', corner(1, -1, false)); add('fBR', corner(-1, -1, false)); add('fTL', corner(1, 1, false)); add('fTR', corner(-1, 1, false));   // 牆面的外角（上緣的只在上面是地板時）
  add('kNWf', corner(1, 1, true, L.face)); add('kNEf', corner(-1, 1, true, L.face)); add('kNWr', corner(1, 1, true)); add('kNEr', corner(-1, 1, true));   // 牆腳的內角（旁邊是牆面或石頭頂）
  add('shN', (X, Y) => rect('rgba(0,0,0,0.3)', X, Y, TW, 5));
  add('shW', (X, Y) => rect('rgba(0,0,0,0.15)', X, Y, 3, TH));
  const cols = 16, cv = document.createElement('canvas'); cv.width = cols * TW; cv.height = Math.ceil(list.length / cols) * TH;
  G = cv.getContext('2d');
  list.forEach((f, q) => f((q % cols) * TW, Math.floor(q / cols) * TH));
  return (TILESET[key] = { cv, at, cols, n: list.length });
}
function makeGround(room, T) {
  const L = FLOOR_LOOK[Run.floor % FLOOR_LOOK.length], o = roomOrg(room), H2 = RN.hall / 2, seed = room.seed % 9973;
  const i0 = Math.floor((o.x - H2) / MT), j0 = Math.floor((o.y - H2) / MT), i1 = Math.ceil((o.x + A.w + H2) / MT), j1 = Math.ceil((o.y + A.h + H2) / MT);
  const TW = MT * CFG.VIEW.worldPx, TH = TW * CFG.VIEW.tilt, RW = 3;   // 一格的像素（整數）；RW：牆緣的粗細
  const cv = document.createElement('canvas'); cv.width = (i1 - i0) * TW; cv.height = (j1 - j0) * TH;
  const ctx = cv.getContext('2d');
  const open = (i, j) => tileOpen(i, j), kind = (i, j) => { const a = i - T.ox, b = j - T.oy; return a < 0 || b < 0 || a >= T.W || b >= T.H ? 0 : T.g[b * T.W + a]; };
  const passOf = (i, j) => { const a = i - T.ox, b = j - T.oy, p = a < 0 || b < 0 || a >= T.W || b >= T.H ? -1 : T.pas[b * T.W + a]; return p >= 0 ? T.ps[p] : null; };
  const toElite = ps => ps && (Run.rooms[ps.a].kind === 'elite' || Run.rooms[ps.b].kind === 'elite');
  // 每格是哪一種：0 地板、1 牆面（石頭、南邊是地板：看得到磚）、2 石頭頂。用哪一塊圖只看自己和旁邊幾格（Godot 的地形自動接），所以哪張圖畫到都接得起來
  const cell = (i, j) => (open(i, j) ? 0 : open(i, j + 1) ? 1 : 2), top = (i, j) => cell(i, j) === 2;
  const TS = tileSet(L), put = key => { const q = TS.at[key], sx = (q % TS.cols) * TW, sy = Math.floor(q / TS.cols) * TH; ctx.drawImage(TS.cv, sx, sy, TW, TH, X, Y, TW, TH); };
  let X = 0, Y = 0;
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
    X = (i - i0) * TW; Y = (j - j0) * TH;
    const c = cell(i, j), h = hash2(i, j, 3);
    if (c === 2) {
      put('r' + blob47(top(i, j - 1), top(i + 1, j), top(i, j + 1), top(i - 1, j), top(i + 1, j - 1), top(i + 1, j + 1), top(i - 1, j + 1), top(i - 1, j - 1)) + '_' + (h < 0.17 ? 1 : h < 0.35 ? 2 : 0));
      if (open(i, j - 1) && open(i - 1, j) && open(i - 1, j - 1)) put('cNW');
      if (open(i, j - 1) && open(i + 1, j) && open(i + 1, j - 1)) put('cNE');
    }
    else if (c === 1) {
      put('f' + (top(i, j - 1) ? 1 : 0) + (open(i - 1, j) ? 1 : 0) + (open(i + 1, j) ? 1 : 0) + (i & 1));
      if (open(i - 1, j) && open(i - 1, j + 1)) put('fBL');
      if (open(i + 1, j) && open(i + 1, j + 1)) put('fBR');
      if (open(i, j - 1) && open(i - 1, j) && open(i - 1, j - 1)) put('fTL');
      if (open(i, j - 1) && open(i + 1, j) && open(i + 1, j - 1)) put('fTR');
    }
    else {
      const v = hash2(i, j, seed);
      put(v < 0.05 ? 'g1' : v < 0.09 ? 'g2' : 'g0');
      if (L.slab) { ctx.fillStyle = L.slab; const a = Math.floor(j / 3), sh = (a & 1) * 2; if (mod(j, 3) === 0 && hash2(i, a, 31) < 0.7) ctx.fillRect(X, Y, TW, RW); if (mod(i + sh, 4) === 0 && hash2(Math.floor((i + sh) / 4), a, 32) < 0.7) ctx.fillRect(X, Y, RW, TH); }   // 王陵：大塊石板，縫只暗一階、斷斷續續
      if (cell(i, j - 1) === 1) put('shN');
      if (!open(i - 1, j) && !open(i - 1, j - 1)) put('shW');   // 左邊是被切圓的外角就不畫（影子會單獨露出一條）
      if (top(i - 1, j) && top(i, j + 1) && top(i - 1, j + 1)) put('kSW');
      if (top(i + 1, j) && top(i, j + 1) && top(i + 1, j + 1)) put('kSE');
      if (cell(i, j - 1) === 1 && !open(i - 1, j) && !open(i - 1, j - 1)) put(cell(i - 1, j) === 1 ? 'kNWf' : 'kNWr');
      if (cell(i, j - 1) === 1 && !open(i + 1, j) && !open(i + 1, j - 1)) put(cell(i + 1, j) === 1 ? 'kNEf' : 'kNEr');
    }
  }
  // 下面的東西用世界座標畫（地上的小東西、精英房的圈）
  ctx.setTransform(TW / MT, 0, 0, TH / MT, -i0 * TW, -j0 * TH);
  // 4. 地上的小東西（骨頭、黏液…）、通路上的碎石、斷掉的拱柱、通往精英房的血痕；蠟燭會閃，不在這張圖上（drawCandles）
  const nearWall = (i, j) => { for (let b = -DECAL_RATE.near; b <= DECAL_RATE.near; b++) for (let a = -DECAL_RATE.near; a <= DECAL_RATE.near; a++) if (!open(i + a, j + b)) return true; return false; };
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
    if (!open(i, j)) continue;
    const x = i * MT, y = j * MT, h = hash2(i, j, seed + 7), ps = passOf(i, j), P = ps && PASS_LOOK[ps.style];
    if (toElite(ps)) {   // 拖行的血痕：順著通路的方向一條一條，有斷有粗細
      const along = ps.d === 'e', cdx = Math.floor(hash2(i, j, 21) * 3);
      for (let k = 0; k < 2; k++) { const off = 8 + (k * 14 + cdx * 4) % 26, len = 22 + hash2(i, j, 22 + k) * 18, th = 3 + hash2(i, j, 24 + k) * 4;
        if (hash2(i, j, 26 + k) < 0.25) continue;
        ctx.fillStyle = k ? 'rgba(110,14,18,0.5)' : 'rgba(140,20,24,0.6)';
        if (along) ctx.fillRect(x, y + off, len, th); else ctx.fillRect(x + off, y, th, len); }
    }
    const v = hash2(i, j, seed + 11) < 0.5 ? 0 : 1, fl = hash2(i, j, seed + 13) < 0.5 ? 1 : 0;
    const decal = n => blit(ctx, spriteOf(`gd|${n}|${L.rock}|${v}|${fl}`, 30, g => { if (fl) g.scale(-1, 1); GROUND_DECAL[n].draw(g, L, v); }, { flat: true, raw: !GROUND_DECAL[n].ink }), x + MT / 2, y + MT / 2);   // 每種一張貼地的圖（兩種、左右翻）
    if (P && P.stub && (!open(i - 1, j) || !open(i + 1, j) || !open(i, j - 1) || !open(i, j + 1)) && h < 0.5) decal('stub');
    else if (P && h < P.rubble) decal('rubble');
    else if (!ps && kind(i, j) === 1 && h < (nearWall(i, j) ? DECAL_RATE.wall : DECAL_RATE.mid)) decal(L.decals[Math.floor(hash2(i, j, seed + 9) * L.decals.length)]);
  }
  // 5. 精英房：地上一圈刻紋
  if ((ROOM_SHAPES[room.shape] || {}).ring) {
    const cx = o.x + A.w / 2, cy = o.y + A.h / 2;
    ctx.strokeStyle = 'rgba(150,24,28,0.6)'; ctx.lineWidth = 8; ctx.beginPath(); ctx.ellipse(cx, cy, 330, 220, 0, 0, 7); ctx.stroke();
    ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(cx, cy, 290, 192, 0, 0, 7); ctx.stroke();
    for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; ctx.fillStyle = 'rgba(170,30,34,0.7)'; ctx.fillRect(cx + Math.cos(a) * 310 - 6, cy + Math.sin(a) * 206 - 6, 12, 12); }
    // 柱子上拖到地上的鐵鍊（一節一節的環）
    for (const { x: px, y: py } of T.obs[room.id]) {
      const dx = cx - px, dy = cy - py, L = Math.hypot(dx, dy), n = Math.floor(L * 0.55 / 14);
      for (let k = 1; k <= n; k++) { const t = k / (n + 1) * 0.55, x = px + dx * t, y = py + dy * t + Math.sin(k * 0.9) * 4;
        ctx.strokeStyle = k % 2 ? '#6a6460' : '#8a847c'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, y, k % 2 ? 7 : 4, k % 2 ? 4 : 6, Math.atan2(dy, dx), 0, 7); ctx.stroke(); }
    }
  }
  // 房間種類的淡淡底色（跟以前一樣，看得出是哪種房）
  const K = ROOM_KINDS[room.kind];
  if (K) { const g = ctx.createRadialGradient(o.x + A.w / 2, o.y + A.h / 2, 0, o.x + A.w / 2, o.y + A.h / 2, A.w * 0.6); g.addColorStop(0, K.col + '14'); g.addColorStop(1, K.col + '00'); ctx.fillStyle = g; ctx.fillRect(o.x, o.y, A.w, A.h); }
  return { cv, x: i0 * MT, y: j0 * MT, w: (i1 - i0) * MT, h: (j1 - j0) * MT };
}
// 地上的小東西（平的，畫在存起來的地面上；畫面規範「地上的小東西」）：單位是格（1 格＝圖上 1 點、整數），錨點在圖中間
//   ink：描 1 格黑邊（頭骨、骨頭、碎片、蟲卵）；沒有的是平塗（裂縫、苔、黏液），不描邊、不用半透明
//   DECAL_RATE：離牆 near 格內每格出現的機率 wall、中間 mid（牆邊 3 倍）
const DECAL_RATE = { near: 3, wall: 0.06, mid: 0.02 };
const DECAL_C = { bone: '#9c8d76', boneHi: '#b8a88f', boneLo: '#6f6352', shell: '#8a5e3a', shellLo: '#5a3c24', egg: '#a8a870', eggHi: '#e8e6b4', crack: '#1d1814', moss: '#3d4a2c', slime: '#5a7a2c', slimeHi: '#8cae4a' };
function decalPen(g) { const P = CFG.VIEW.worldPx, T = CFG.VIEW.tilt; return (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x / P, y / (P * T), w / P, h / (P * T)); }; }
const GROUND_DECAL = {
  skull: { ink: 1, draw(g, L, v) { const R = decalPen(g), C = DECAL_C;
    if (!v) { R(-2, -2, 5, 4, C.bone); R(-2, -2, 5, 1, C.boneHi); R(-1, 2, 3, 1, C.boneLo); R(-1, 0, 1, 1, INK); R(1, 0, 1, 1, INK); }
    else { R(-3, -2, 6, 4, C.bone); R(-3, -2, 6, 1, C.boneHi); R(0, 2, 3, 1, C.boneLo); R(-1, 0, 2, 1, INK); R(2, 0, 1, 1, INK); }   // 側躺：一個眼窩
  } },
  bone: { ink: 1, draw(g, L, v) { const R = decalPen(g), C = DECAL_C, n = v ? 5 : 8, x = -(n >> 1);
    R(x, 0, n, 2, C.bone); R(x, 0, n, 1, C.boneHi); R(x - 1, -1, 2, 4, C.bone); R(x + n - 1, -1, 2, 4, C.bone); R(x - 1, -1, 2, 1, C.boneHi); R(x + n - 1, -1, 2, 1, C.boneHi);
  } },
  shard: { ink: 1, draw(g, L, v) { const R = decalPen(g), C = DECAL_C;   // 第 2 層：蟲殼碎片
    for (const [a, b, w] of v ? [[-2, -1, 3], [-3, 0, 5], [-1, 1, 4]] : [[-1, -2, 2], [-2, -1, 4], [-2, 0, 5], [0, 1, 2]]) R(a, b, w, 1, C.shellLo);
    R(v ? -2 : -1, v ? -1 : -2, 2, 1, C.shell);
  } },
  eggs: { ink: 1, draw(g, L, v) { const R = decalPen(g), C = DECAL_C;
    for (const [a, b] of v ? [[-4, -1], [1, -2]] : [[-5, -1], [0, -3], [2, 1]]) { R(a + 1, b, 2, 1, C.egg); R(a, b + 1, 4, 2, C.egg); R(a + 1, b + 3, 2, 1, C.egg); R(a + 1, b + 1, 1, 1, C.eggHi); }
  } },
  crack: { draw(g, L, v) { const R = decalPen(g); for (const [a, b, w] of v ? [[-4, 0, 2], [-2, -1, 3], [1, 0, 2], [2, 1, 3]] : [[-5, -1, 3], [-2, 0, 2], [0, 1, 3], [3, 0, 2], [-1, 2, 1]]) R(a, b, w, 1, DECAL_C.crack); } },
  moss: { draw(g, L, v) { const R = decalPen(g); for (const [a, b, w] of v ? [[-2, -1, 3], [-3, 0, 5], [-1, 1, 2]] : [[-3, -1, 4], [-2, 0, 6], [0, 1, 3]]) R(a, b, w, 1, DECAL_C.moss); } },
  slime: { draw(g, L, v) { const R = decalPen(g); for (const [a, b, w] of v ? [[-2, -1, 4], [-3, 0, 6], [-1, 1, 3]] : [[-2, -2, 5], [-4, -1, 8], [-3, 0, 7], [-1, 1, 3]]) R(a, b, w, 1, DECAL_C.slime); R(-1, -1, 2, 1, DECAL_C.slimeHi); } },
  rubble: { draw(g, L) { const R = decalPen(g); R(-6, -1, 4, 3, L.rim); R(-6, -1, 4, 1, L.rimHi); R(1, -3, 3, 3, L.rim); R(1, -3, 3, 1, L.rimHi); R(-1, 2, 3, 2, L.face); } },
  stub: { draw(g, L) { const R = decalPen(g); R(-5, 3, 12, 2, L.rock); R(-6, -2, 12, 5, L.faceLit); R(-5, -4, 10, 3, L.rim); R(-5, -4, 10, 1, L.rimHi); } },   // 斷掉的拱柱：只剩柱腳
};
// 蠟燭（畫面規範「地上的小東西」）：只放大柱腳邊、門口兩邊、障礙物旁邊、牆腳，一間最多 max 支；光是放射狀沒有硬邊、火苗兩格閃
//   位置照地圖算一次存起來（房間座標）；每台電腦算一樣
const CANDLE = { max: 6, gap: 70, glow: { col: '#ffbe5a', r: 34, a: 0.22 }, wax: '#d8c9ad', waxLo: '#9c8d76', flame: '#ffd84d', flame2: '#ff8a3d' };
const CANDLES = new WeakMap();
function candlesOf(room) {
  const T = terrain(), M = CANDLES.get(T) || (CANDLES.set(T, new Map()), CANDLES.get(T));
  if (M.has(room.id)) return M.get(room.id);
  const o = roomOrg(room), out = [], ok = (x, y) => tileOpen(Math.floor(x / MT), Math.floor(y / MT)) && !(T.pil[room.id] || []).some(([px, py, r]) => Math.hypot(x - px, y - py) < r + 6) && out.every(c => Math.hypot(c.x - x, c.y - y) >= CANDLE.gap);
  const add = (x, y) => { if (out.length < CANDLE.max && ok(x, y)) out.push({ x, y }); };
  for (const b of (T.obs[room.id] || []).filter(b => b.kind === 'grand')) add(b.x + OBS_ART.grand.w / CFG.VIEW.worldPx + 4, b.y + 8);   // 每根大柱右腳邊固定一支（最先放）
  for (const d of openDoors(room)) {   // 門口兩邊
    const p = doorPos(room, d), [dx, dy] = DIRS[d], [lo, hi] = passSpan(room, d);
    for (const e of [lo - 16, hi + 16]) add(dx ? p.x - dx * 34 : p.x + e, dx ? p.y + e : p.y - dy * 34);
  }
  for (const b of (T.obs[room.id] || []).filter(b => b.kind !== 'grand')) add(b.x + (hash2(b.x, b.y, 3) < 0.5 ? -1 : 1) * (OBS_ART[obsArt(b)[0]].w / CFG.VIEW.worldPx + 10), b.y + 6);   // 其他障礙物旁邊
  const i0 = Math.floor(o.x / MT), j0 = Math.floor(o.y / MT), foot = [];   // 牆腳：北邊是牆的地板
  for (let j = j0; j < j0 + A.h / MT; j++) for (let i = i0; i < i0 + A.w / MT; i++) if (tileOpen(i, j) && !tileOpen(i, j - 1)) foot.push([hash2(i, j, room.seed % 997), i, j]);
  foot.sort((a, b) => a[0] - b[0]); for (const [, i, j] of foot) add(i * MT + MT / 2, j * MT + 10);
  const L = out.map((c, k) => ({ x: c.x - o.x, y: c.y - o.y, k }));
  M.set(room.id, L); return L;
}
function drawCandles(ctx, room) {
  if (noFire(room)) return;
  const P = CFG.VIEW.worldPx, G = CANDLE.glow;
  for (const c of candlesOf(room)) {
    glow(ctx, c.x, c.y - 6, G.col, G.r, G.a);
    const f = animF(4, 2, c.k);
    ctx.save(); upright(ctx, c.x, c.y);
    blit(ctx, spriteOf(`cdl|${f}`, 8, g => { const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x / P, y / P, w / P, h / P); };
      R(-1, -5, 2, 5, CANDLE.wax); R(0, -5, 1, 5, CANDLE.waxLo); R(-1, -7 - f, 2, 2 + f, CANDLE.flame); R(-1, -5, 2, 1, CANDLE.flame2); }), c.x, c.y);
    ctx.restore();
  }
}
function drawGround(ctx, room) {
  const G = groundOf(room), o = roomOrg(room);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(G.cv, G.x - o.x, G.y - o.y, G.w, G.h);
  ctx.imageSmoothingEnabled = true;
}
// 房間裡的障礙物（畫面規範「房間裡的障礙物」）：像素圖，單位是格（1 格＝圖上 1 點），錨點在 x 0、y 0（正面底邊），往上畫；
//   h：最高幾格（擋住後面的怪才變淡）、w：往左右各幾格；顏色照每層 FLOOR_LOOK。外框黑邊 spriteOf 自己描，零件之間的分隔用 ink（只畫在裡面）
const OBS_BONE = { hi: '#d8c9ad', lo: '#9c8d76' }, OBS_EGG = { hi: '#e8e6b4', lo: '#a8a870', dot: '#6c6c40' };
function obsPen(g, L) {
  const P = CFG.VIEW.worldPx, R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x / P, y / P, w / P, h / P); };
  const ink = (x, y, w, h) => { g.strokeStyle = INK; g.strokeRect((x + 0.5) / P, (y + 0.5) / P, (w - 1) / P, (h - 1) / P); };
  const box = (x, y, w, h, top) => { R(x, y - top, w, top, L.rim); R(x, y - top, w, 1, L.rimHi); R(x, y, w, h, L.face); R(x, y, 2, h, L.faceLit); R(x, y, w, 1, L.faceLine); };   // y＝正面上緣、top＝頂面幾格
  return { R, ink, box };
}
// 骨堆／蟲卵堆：一顆一顆疊（後面的先畫），每顆照牠在堆裡的位置
const PILE_AT = [[0, 0], [4, -1], [8, 0], [12, -1], [16, 0], [20, 0], [3, -4], [7, -5], [11, -4], [15, -5], [18, -3], [6, -8], [10, -9], [14, -8]].map(([a, b]) => [Math.round((a - 10) * 1.5) - 2, Math.round(b * 1.5)]).sort((p, q) => p[1] - q[1]);
const OBS_ART = {
  broken: { h: 41, w: 27, draw(g, L) {   // 矮胖的方柱斷一截（跟人差不多高）：斷口一階一階、一塊掉在底座上、腳邊碎石
    const { R, ink, box } = obsPen(g, L);
    box(-23, -7, 46, 7, 4);
    R(-18, -34, 36, 23, L.face); R(-18, -34, 5, 23, L.faceLit);
    const steps = [[0, 5], [6, 2], [13, 0], [20, 3], [27, 6], [32, 4]];
    steps.forEach(([sx, dy], k) => { const sw = (steps[k + 1] || [36])[0] - sx; R(-18 + sx, -41 + dy, sw, 7 - dy, L.rim); R(-18 + sx, -41 + dy, sw, 1, L.rimHi); });
    for (const y of [-34, -23]) R(-18, y, 36, 1, L.faceLine);
    R(-4, -33, 1, 10, L.faceLine); R(7, -22, 1, 11, L.faceLine); R(-11, -22, 1, 11, L.faceLine);   // 錯開的石塊縫
    R(3, -30, 1, 4, L.faceLine); R(4, -27, 1, 3, L.faceLine);
    ink(-18, -41, 36, 30);
    R(9, -15, 8, 4, L.rim); R(9, -15, 8, 1, L.rimHi); ink(9, -15, 8, 4);
    for (const [a, b, z] of [[24, -1, 4], [-28, 0, 4], [-25, 2, 3], [26, 2, 3]]) { R(a, b - z, z, z, L.rim); R(a, b - z, z, 1, L.rimHi); }
  } },
  coffin: { h: 22, w: 26, draw(g, L) {   // 低、橫，蓋子往右歪、刻十字
    const { R, ink, box } = obsPen(g, L);
    box(-24, -10, 48, 10, 0);
    R(-15, -7, 1, 4, L.faceLine); R(12, -5, 4, 1, L.faceLine);
    R(-22, -22, 48, 8, L.rim); R(-22, -22, 48, 1, L.rimHi); R(-22, -14, 48, 3, L.face); R(-22, -14, 2, 3, L.faceLit);
    R(1, -21, 1, 6, L.faceLine); R(-2, -19, 7, 1, L.faceLine);
    ink(-22, -22, 48, 11);
  } },
  stones: { h: 22, w: 24, draw(g, L) {   // 三塊高低不一、中間那塊歪
    const { R } = obsPen(g, L);
    for (const [x, h, w, lean] of [[-22, 22, 13, 0], [-5, 16, 12, 1], [10, 12, 11, 0]]) {
      const o = j => (lean ? Math.round((h - j) * 0.2) : 0), c = x + (w >> 1);
      for (let j = 0; j < h; j++) {
        if (!j) { R(x + 1 + o(j), -h, w - 2, 1, L.rim); continue; }
        R(x + o(j), -h + j, w, 1, j === 1 ? L.rimHi : L.face); if (j > 1) R(x + o(j), -h + j, 2, 1, L.faceLit);
        if (j >= 4 && j < 10) R(c + o(j), -h + j, 1, 1, L.faceLine);
      }
      R(c - 2 + o(6), -h + 6, 5, 1, L.faceLine);
    }
    R(-24, -3, 48, 4, L.faceLine);
  } },
  bones: { h: 18, w: 18, draw(g, L) {   // 很低的一堆：骨頭、頭骨
    const { R, ink } = obsPen(g, L);
    PILE_AT.forEach(([x, y], k) => { R(x, y - 4, 5, 4, OBS_BONE.lo); R(x, y - 4, 5, 1, OBS_BONE.hi); if (k % 3 === 0) R(x + 1, y - 2, 1, 1, INK); ink(x, y - 4, 5, 4); });
  } },
  eggs: { h: 18, w: 18, draw(g, L) {   // 第 2 層的矮堆：蟲卵
    const { R } = obsPen(g, L);
    const P = CFG.VIEW.worldPx;
    const EGG = [[1, 0], [4, 0], [4, 1], [5, 1], [5, 4], [4, 4], [4, 5], [1, 5], [1, 4], [0, 4], [0, 1], [1, 1]];   // 卵的外形（格，5×5 切掉四角）
    PILE_AT.forEach(([x, y]) => {   // 卵太小，描黑線會整顆變黑：右下一圈暗色當分隔
      g.fillStyle = OBS_EGG.lo; g.beginPath(); EGG.forEach(([a, b], i) => (i ? g.lineTo((x + a) / P, (y - 5 + b) / P) : g.moveTo((x + a) / P, (y - 5 + b) / P))); g.closePath(); g.fill();
      R(x + 1, y - 1, 3, 1, OBS_EGG.dot); R(x + 4, y - 4, 1, 3, OBS_EGG.dot); R(x + 1, y - 4, 2, 2, OBS_EGG.hi);
    });
  } },
  // ---- 第 3 層王陵：同樣的底座大小，換成完整、整齊的石雕 ----
  statue: { h: 62, w: 27, draw(g, L) {   // 石像：兩手按著劍的衛兵，方座
    const { box } = obsPen(g, L); box(-23, -9, 46, 9, 5); const q = new Pix(34, 76, 6), S = tone('#6a6e78'), D = tone('#4a4e58');
    q.poly([[-11, -40], [11, -40], [14, -14], [-14, -14]], S, { n: 0.14, tex: (u, v) => stripes(u + 1, 4, 0.22, -0.3) - v * 0.15 }); q.poly([[-13, -48], [13, -48], [11, -32], [-11, -32]], S, { n: 0.14, tex: (u, v) => stripes(v, 3, 0.2, -0.25) });
    for (const s of [-1, 1]) { q.ell(s * 13, -45, 6, 5.5, S, { n: 0.12 }); q.limb([[s * 14, -43, 3.4], [s * 12, -34, 3], [s * 3, -32, 2.6]], S); }
    q.poly([[-7, -60], [7, -60], [7, -49], [3, -46], [-3, -46], [-7, -49]], S, { n: 0.1 }); q.poly([[-8, -62], [0, -66], [8, -62], [8, -56], [-8, -56]], D, { n: 0.1 }); q.px(-6, -55, 13, 2, '#24262d').px(-1, -53, 2, 6, '#24262d');
    q.poly([[-2.6, -30], [2.6, -30], [2.2, -15], [0, -12], [-2.2, -15]], D, { n: 0.08, tex: (u, v) => (Math.abs(u) < 0.2 ? 0.4 : 0) }); q.poly([[-7, -32], [7, -32], [7, -29], [-7, -29]], D, { n: 0.05 }); q.px(6, -44, 1, 5, '#33363f').px(7, -40, 1, 5, '#33363f').px(-9, -24, 1, 6, '#33363f'); q.to(g);
  } },
  sarc: { h: 30, w: 27, draw(g, L) {   // 石棺：蓋子平整地蓋著、上面躺著刻的人、兩條銅箍
    const { R, ink, box } = obsPen(g, L), B = OBJ_BRASS; box(-25, -4, 50, 4, 2); R(-22, -17, 44, 11, L.face); R(-22, -17, 2, 11, L.faceLit); for (let x = -17; x < 20; x += 9) { R(x, -14, 6, 6, L.faceLine); R(x, -14, 6, 1, L.rock); } ink(-22, -17, 44, 12);
    R(-24, -25, 48, 6, L.rim); R(-24, -25, 48, 1, L.rimHi); R(-24, -19, 48, 3, L.face); R(-24, -19, 48, 1, L.faceLit); ink(-24, -25, 48, 9);
    const q = new Pix(30, 36, 4), S = tone('#9a9ea8'); q.poly([[-8, -29], [17, -28], [18, -23], [-8, -22]], S, { n: 0.1, tex: (u, v) => stripes(v, 3, 0.25, -0.25) }); q.ell(-13, -26.5, 4.8, 4.2, S, { n: 0.08 }); q.px(-15, -27, 1, 1, '#33353d').px(-12, -27, 1, 1, '#33353d'); q.limb([[-5, -28, 1.6], [2, -25, 1.5]], S); q.to(g);
    for (const x of [-20, 19]) { R(x, -25, 2, 9, B.mid); R(x, -25, 2, 1, B.hi); }
  } },
  steles: { h: 30, w: 24, draw(g, L) {   // 石碑：兩塊一樣高、站得直，刻著字
    const { R, box } = obsPen(g, L); const q = new Pix(28, 38, 6), S = tone('#70747e'), D = tone('#4c4f58');
    for (const x of [-12, 12]) { q.shape(x - 9, -32, x + 9, -4, (X, Y) => { const u = X - x, top = -29 + u * u / 14; if (Math.abs(u) > 8.5 || Y < top) return 0; if (u > 6) return D[2]; return S[cIdx(0.6 - 0.03 * u + rough(X, Y, 8) * 0.6 + (Y - top < 1.6 ? 0.3 : 0))]; }); q.px(x - 4, -23, 7, 1, '#33353d').px(x - 1, -25, 1, 5, '#33353d'); for (const [y, w] of [[-17, 8], [-14, 8], [-11, 5]]) q.px(x - 5, y, w, 1, '#3f424c'); q.poly([[x - 11, -5], [x + 11, -5], [x + 11, 0], [x - 11, 0]], D, { n: 0.12, tex: (u, v) => (v < 0.3 ? 0.35 : 0) }); }
    q.to(g);
  } },
  lamps: { h: 46, w: 17, draw(g, L) {   // 金屬燈：石座、銅柱、三個燈盤（火另外畫，會動）
    const { box } = obsPen(g, L); box(-12, -5, 24, 5, 3); const q = new Pix(24, 56, 4), B = tone('#a87c34'); q.limb([[0, -7, 3.4], [0, -11, 1.8], [0, -36, 1.6]], B); for (const y of [-14, -24]) q.poly([[-3, y - 3], [3, y - 3], [3, y], [-3, y]], B, { n: 0.05 });
    for (const s of [-1, 1]) { q.limb([[0, -20, 1.4], [s * 8, -20, 1.4], [s * 12, -25, 1.3], [s * 12, -28, 1.2]], B); q.poly([[s * 12 - 5, -31], [s * 12 + 5, -31], [s * 12 + 3, -28], [s * 12 - 3, -28]], B, { n: 0.05 }); } q.poly([[-6, -40], [6, -40], [3, -36], [-3, -36]], B, { n: 0.05 }); q.to(g);
  } },
  royal: { h: 78, w: 33, draw(g, L) {   // 王房的柱子：直溝石柱、銅箍、柱頭刻王冠
    const { R, ink, box } = obsPen(g, L), B = OBJ_BRASS; box(-29, -8, 58, 8, 5); box(-25, -17, 50, 4, 5); ink(-25, -22, 50, 9); R(-19, -66, 38, 44, L.face); for (let x = -19; x < 19; x += 6) { R(x, -66, 3, 44, x < -8 ? L.faceLit : x < 6 ? '#363a44' : L.face); R(x + 5, -66, 1, 44, L.faceLine); }
    for (const y of [-30, -64]) { R(-20, y, 40, 4, B.mid); R(-20, y, 40, 1, B.hi); R(-20, y + 3, 40, 1, B.lo); } ink(-20, -67, 40, 46); box(-26, -72, 52, 6, 6); ink(-26, -78, 52, 12); for (const [x, h] of [[-9, 3], [-5, 5], [-1, 7], [3, 5], [7, 3]]) R(x, -52 - h, 3, h, B.mid); R(-9, -52, 19, 3, B.mid); R(-9, -52, 19, 1, B.hi);
  } },
  grand: { h: 68, w: 33, draw(g, L) {   // 王房大柱：完整、粗，底座兩階、直溝、一圈箍、柱頭，比人高（腳邊的蠟燭由 candlesOf 放，才會閃、有光）
    const { R, ink, box } = obsPen(g, L);
    box(-29, -8, 58, 8, 5);
    box(-25, -17, 50, 4, 5); ink(-25, -22, 50, 9);
    R(-20, -58, 40, 36, L.face); R(-20, -58, 6, 36, L.faceLit);
    for (const x of [-8, 2, 12]) R(x, -57, 1, 34, L.faceLine);
    R(-20, -44, 40, 2, L.faceLit); R(-20, -42, 40, 1, L.faceLine);
    ink(-20, -59, 40, 38);
    box(-26, -62, 52, 5, 6); ink(-26, -68, 52, 11);
    R(-22, -64, 44, 1, L.faceLine);
  } },
};
// 圖往下挪：底座正面落在擋路圓的前緣附近（錨點是圓心）
const obsDrop = kind => Math.round(Math.max(...OBSTACLES[kind].foot.map(f => f[2])) * CFG.VIEW.tilt * CFG.VIEW.worldPx * 0.6);
const floorLook = () => FLOOR_LOOK[(Run.floor || 0) % FLOOR_LOOK.length];
const obsArt = o => { const L = floorLook(); return [(L.obs && L.obs[o.kind]) || (o.kind === 'pile' ? L.pile : o.kind), L]; };
// bare：只畫本體（drawOccluded 拿來當遮罩，不要影子）
function drawObstacle(ctx, o, bare) {
  const P = CFG.VIEW.worldPx, T = CFG.VIEW.tilt, [k, L] = obsArt(o), A = OBS_ART[k], d = obsDrop(o.kind), fi = Run.floor % FLOOR_LOOK.length;
  if (!bare) {
    ctx.globalAlpha = W.enemies.some(e => !e.dead && obsHides(e, o)) ? 0.4 : 1;   // 後面有怪：變淡看得到怪（人是畫剪影，drawOccluded）
    blit(ctx, spriteOf(`obsh|${k}`, (A.w + 8) / P, g => {   // 平的像素影子：往右偏，一列一列
      const sw = A.w * 2 + 4, sh = Math.max(4, d * 2); g.fillStyle = 'rgba(0,0,0,0.35)';
      for (let j = 0; j < sh; j++) { const q = 1 - Math.abs(j + 0.5 - sh / 2) / (sh / 2), ww = Math.round(sw * (0.6 + 0.4 * q)); g.fillRect(Math.round(3 - ww / 2) / P, (j - sh / 2 + d * 0.5) / (P * T), ww / P, 1 / (P * T)); }
    }, { flat: true, raw: true }), o.x, o.y);
  }
  ctx.save(); upright(ctx, o.x, o.y); blit(ctx, spriteOf(`obs|${k}|${fi}`, (A.h + d + 8) / (2 * P), g => { g.translate(0, d / P); A.draw(g, L); }), o.x, o.y); if (k === 'lamps' && !bare) for (const [x, y] of [[0, 39], [-12, 30], [12, 30]]) blit(ctx, flameSprite(3, 9, animF(8, 8, x + 12), FLAME.warm, 'warm'), o.x + x / P, o.y + (d - y) / P); ctx.restore();
  if (k === 'lamps' && !bare) glow(ctx, o.x, o.y - 38, WARM, 90, 0.2);
  ctx.globalAlpha = 1;
}
// 碎掉剩下的（畫在地板那層，人踩過去蓋住它）：那張圖只留最下面 stub 格、拿掉亮面、壓暗，上面散幾塊碎石
const RUBBLE = {
  fly: { n: 20, sp: 260, size: [6, 10], g: 1500, up: 0.2, stay: 0.3, fade: 0.3 },   // 碎的那一下：幾顆、往外速度、幾格大、重力、幾秒到最高、落地停幾秒、縮幾秒
  stub: { statue: 8, sarc: 6, steles: 5, lamps: 5, royal: 10, broken: 8, grand: 8, coffin: 5, stones: 4, bones: 3, eggs: 3 }, dark: 0.85, bits: [5, 7], bitSize: [4, 8], spread: [0.7, 1.4],
  // 有底座的照底座重畫成矮的（兩階都留、正面＋頂面＋黑邊，總高 stub）；沒寫的照原圖裁最下面 stub 格
  art: { grand(g, L) { const { box } = obsPen(g, L); box(-29, -3, 58, 3, 2); box(-25, -6, 50, 1, 2); } },
};
const darken = (c, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
function drawRubble(ctx, o) {
  if (!o) return;
  const P = CFG.VIEW.worldPx, [k, L0] = obsArt(o), A = OBS_ART[k], d = obsDrop(o.kind), fi = Run.floor % FLOOR_LOOK.length, U = RUBBLE;
  const L = {}; for (const key in L0) L[key] = /^#[0-9a-f]{6}$/i.test(L0[key]) ? darken(L0[key], U.dark) : L0[key];
  L.rimHi = L.rim;
  const r0 = Math.max(...OBSTACLES[o.kind].foot.map(f => Math.hypot(f[0], f[1]) + f[2])) * P, h = hash2(Math.round(o.x), Math.round(o.y), 11);
  ctx.save(); upright(ctx, o.x, o.y);
  blit(ctx, spriteOf(`rubble|${k}|${fi}|${Math.round(o.x)},${Math.round(o.y)}`, (A.h + d + 8) / (2 * P), g => {
    g.translate(0, d / P);
    if (U.art[k]) U.art[k](g, L); else { g.save(); g.beginPath(); g.rect(-200, -U.stub[k] / P, 400, 400); g.clip(); A.draw(g, L); g.restore(); }
    const n = U.bits[0] + Math.floor(h * (U.bits[1] - U.bits[0] + 1));
    for (let i = 0; i < n; i++) {
      const a = (i + h + 0.3 * hash2(i, 5, 12)) / n * Math.PI * 2, rr = r0 * (U.spread[0] + (U.spread[1] - U.spread[0]) * hash2(i, 6, 13)), z = Math.round(U.bitSize[0] + hash2(i, 7, 14) * (U.bitSize[1] - U.bitSize[0]));   // 平均分在四周（不疊），半徑 spread 倍
      const x = Math.round(Math.cos(a) * rr), y = Math.round(Math.sin(a) * rr * CFG.VIEW.tilt) - 2;
      g.fillStyle = i % 2 ? L.face : L.rim; g.fillRect((x - z / 2) / P, (y - z / 2) / P, z / P, z / P);
    }
  }), o.x, o.y);
  ctx.restore();
}
// 怪的預兆（docs/畫面規範.md 第六節）：危險紅底 0.10→0.30、進度從中心長出來、實線 1 格邊；出手前最後 0.15 秒邊閃白（抓時機）
//   k：蓄了多少（0～1）；left：還剩幾秒出手；shape(s)：開一條範圍的路徑，s 是大小比例
const TELE_RGB = '255,60,90', TELE_FLASH = 0.15;
function tele(ctx, k, left, shape) {
  ctx.fillStyle = `rgba(${TELE_RGB},${0.1 + 0.2 * k})`; shape(1); ctx.fill();
  ctx.fillStyle = `rgba(${TELE_RGB},0.3)`; shape(k); ctx.fill();
  ctx.strokeStyle = left < TELE_FLASH ? '#fff' : `rgb(${TELE_RGB})`; ctx.lineWidth = 1 / CFG.VIEW.worldPx; shape(1); ctx.stroke();
}
// 瞄準線（吐酸、屠夫的鉤子）：沒有範圍，只有一條線，越蓄越亮越粗
function teleLine(ctx, k, left, x, y, a, L) {
  ctx.strokeStyle = left < TELE_FLASH ? '#fff' : `rgba(${TELE_RGB},${0.3 + 0.6 * k})`; ctx.lineWidth = (1 + 2 * k) / CFG.VIEW.worldPx;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); ctx.stroke();
}
const teleRect = (ctx, L, r) => s => { ctx.beginPath(); ctx.rect(0, -r, L * s, r * 2); };
function drawTele(ctx, c) {
  if (EFX_TELE[c.look]) return void EliteFx.ring(ctx, c);
  if (TombView.ring(ctx, c)) return;
  tele(ctx, clamp(c.t / c.dur, 0, 1), c.dur - c.t, s => { ctx.beginPath(); ctx.arc(c.x, c.y, c.r * s, 0, 7); });
}
function wedge(ctx, x, y, a, r, arc) { ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r, a - arc / 2, a + arc / 2); ctx.closePath(); }

// 小怪蓄力的預兆
function drawEnemyTelegraph(ctx, e) {
  // 骷髏盾兵：正面擋得住的範圍畫在地上（看得出要繞到哪邊打）
  if (e.type === 'shield' && e.spawnT <= 0 && e.stun <= 0) { const v = R.ease.get('e' + e.id) || e, A0 = ENEMIES.shield.arc / 2; pxFront(ctx, v.x, v.y, e.r * 1.75, e.a, A0, 3.5, 'ash', 0.85, { k: 'sh' + e.id }); }
  if (WARN[e.type] || e.type === 'lamp') return void TombView.foe(ctx, e);
  if (ELITE_TELE[e.type] && e.spawnT <= 0) return void ELITE_TELE[e.type](ctx, e, R.ease.get('e' + e.id) || e, ENEMIES[e.type]);
  if (e.spawnT > 0 || e.stun > 0 || e.st !== 'wind') return;
  const T = ENEMIES[e.type], v = R.ease.get('e' + e.id) || e, k = clamp(e.t / T.wind, 0, 1);
  if (e.type === 'charger') {
    const L = T.dashSpeed * T.dashTime;
    ctx.save(); ctx.translate(v.x, v.y); ctx.rotate(e.a);
    tele(ctx, k, T.wind - e.t, teleRect(ctx, L, e.r));
    ctx.restore();
  } else if (e.type === 'shield') {
    tele(ctx, k, T.wind - e.t, s => wedge(ctx, v.x, v.y, e.a, (T.reach + 16) * s, T.swing));
  } else if (e.type === 'spitter') {
    teleLine(ctx, k, T.wind - e.t, v.x, v.y, e.a, 700);
  }
}

// 精英的預兆（畫在地上）：屍巫的召喚圈、屠夫的鉤子紅線／鐵鍊／大砍、甲蟲的衝撞線
const ELITE_TELE = {
  // 外圈照唸到哪點亮，五芒星一格粗，底是散點
  lich(ctx, e, v, T) {
    EliteFx.foe(ctx, e, v, T);
    if (e.st !== 'wind' || e.stun > 0) return;
    const k = clamp(e.t / T.cast, 0, 1), R1 = T.circle, G = 1 / CFG.VIEW.worldPx, rot = Math.floor(W.t * 6) / 6 * 1.2, V = [0, 1, 2, 3, 4].map(i => [Math.cos(i * TAU / 5 + rot) * R1 * 0.76, Math.sin(i * TAU / 5 + rot) * R1 * 0.76]);
    pxFx(ctx, e.tx, e.ty, R1 + 2, R1 + 2, 'lich', (dx, dy) => { const r = rad(dx, dy), b = R1 - r, q = mod(Math.atan2(dy, dx) + Math.PI / 2, TAU) / TAU;
      if (b < 2 * G) return q < k ? 0.72 : 0.25; if (Math.abs(b - 5 * G) < 0.7 * G) return mod(q * 40, 1) < 0.5 ? 0.35 : 0;
      for (let i = 0; i < 5; i++) { const [ax, ay] = V[i], [bx, by] = V[(i + 2) % 5], L = rad(bx - ax, by - ay), u = ((dx - ax) * (bx - ax) + (dy - ay) * (by - ay)) / L; if (u > 0 && u < L && Math.abs((dx - ax) * (by - ay) - (dy - ay) * (bx - ax)) / L < 0.75 * G) return 0.38 + 0.3 * k; }
      return 0.12 + 0.12 * k * (1 - r / R1); }, { k: 'lich' + e.id, r1: R1 });
  },
  butcher(ctx, e, v, T) {
    EliteFx.foe(ctx, e, v, T);
    if (e.st === 'aim') {   // 紅線：畫到第一個擋住的東西（柱子擋得住）
      const k = clamp(e.t / T.aimT, 0, 1), c = Math.cos(e.a), s = Math.sin(e.a);
      let L = e.r; while (L < T.hookLen && !eliteBlocked(v.x + c * L, v.y + s * L, 4)) L += 10;
      teleLine(ctx, k, T.aimT - e.t, v.x, v.y, e.a, L);
    } else if (e.st === 'hook' && e.tx) {
      ctx.strokeStyle = '#8a8a8a'; ctx.lineWidth = 3; ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.moveTo(v.x, v.y - e.r); ctx.lineTo(e.tx, e.ty); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = '#d0d0d0'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(e.tx, e.ty, 9, e.a - 0.5, e.a + 3.6); ctx.stroke();
    } else if (e.st === 'slash') {
      const k = clamp(e.t / T.slashWind, 0, 1);
      tele(ctx, k, T.slashWind - e.t, q => wedge(ctx, v.x, v.y, e.a, (T.slashR + 16) * q, T.swing));
    }
  },
  horn(ctx, e, v, T) {
    EliteFx.foe(ctx, e, v, T);
    if (e.st === 'fake' && !(e.stun > 0)) return void HardFx.sham(ctx, e, v, e.t / 0.12);
    if ((e.st !== 'wind' && e.st !== 'again') || e.stun > 0) return;   // again：第一次撞牆後再瞄
    if (e.sham) return void HardFx.sham(ctx, e, v, 0);
    const wait = e.st === 'again' ? T.again : T.aimT, k = clamp(e.t / wait, 0, 1), c = Math.cos(e.a), s = Math.sin(e.a);
    let L = e.r; while (L < T.ramSpeed * T.ramMax && !eliteBlocked(v.x + c * L, v.y + s * L, e.r * 0.7)) L += 10;
    ctx.save(); ctx.translate(v.x, v.y); ctx.rotate(e.a);
    tele(ctx, k, wait - e.t, teleRect(ctx, L, e.r));
    ctx.restore();
  },
  spike(ctx, e, v, T) {   // 爪擊的扇形；縮著瞄的時候一條滾過來的路
    if (e.stun > 0) return;
    if (e.st === 'claw') return void tele(ctx, clamp(e.t / T.clawWind, 0, 1), T.clawWind - e.t, q => wedge(ctx, v.x, v.y, e.a, (T.clawR + 16) * q, T.clawArc));
    if (e.st !== 'act') return;
    const c = Math.cos(e.a), s = Math.sin(e.a); let L = e.r; while (L < T.rollLen && !eliteBlocked(v.x + c * L, v.y + s * L, e.r * 0.7)) L += 10;
    ctx.save(); ctx.translate(v.x, v.y); ctx.rotate(e.a); tele(ctx, clamp(e.t / T.aimT, 0, 1), T.aimT - e.t, teleRect(ctx, L + e.r, e.r)); ctx.restore();
  },
  brood(ctx, e, v, T) { EliteFx.foe(ctx, e, v, T); if (e.st === 'aim' && !(e.stun > 0)) teleLine(ctx, clamp(e.t / T.spitWind, 0, 1), T.spitWind - e.t, v.x, v.y, e.a, 600); },
  egg(ctx, e, v, T) {   // 快孵出來：地上一圈越來越亮
    const k = clamp(e.t / T.hatch, 0, 1); if (k < 0.5) return;
    ctx.strokeStyle = `rgba(182,255,92,${(k - 0.5) * 1.4})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(v.x, v.y, e.r + 10, (e.r + 10) * CFG.VIEW.tilt, 0, 0, 7); ctx.stroke();
  },
};
function drawBossTelegraph(ctx, b) {
  const m = b.m, v = R.ease.get('b' + b.id) || b;
  if (b.kind === 'king') return void TombView.king(ctx, b);
  if (isQueen(b)) return void QueenView.tele(ctx, b); if (isGolem(b)) return void GolemView.tele(ctx, b); if (isPriest(b)) return void PriestView.tele(ctx, b);
  if (!m) return;
  if (m.id === 'sweep' && m.st === 'wind') {
    const k = clamp(m.t / 0.8, 0, 1);
    tele(ctx, k, 0.8 - m.t, q => wedge(ctx, v.x, v.y, m.a, grow(175) * q, 3.4));
  }
  if (m.id === 'charge' && m.st === 'wind') {
    const k = clamp(m.t / 0.6, 0, 1);
    ctx.save(); ctx.translate(v.x, v.y); ctx.rotate(m.a);
    tele(ctx, k, 0.6 - m.t, teleRect(ctx, 720, b.r));
    ctx.restore();
  }
  if (m.id === 'jet' && m.st === 'wind') {
    const S = BOSSES.mother.moves.jet;
    for (const a of m.as || []) { ctx.save(); ctx.translate(v.x, v.y); ctx.rotate(a); ctx.translate(b.r, 0); tele(ctx, clamp(m.t / S.wind, 0, 1), S.wind - m.t, teleRect(ctx, S.len, S.wide / 2)); ctx.restore(); }
  }
}

// ---------- 角色（墓穴的冒險者，照搬 Cubeborn 的職業）：2.5D 站著畫，腳底在 (x, y)，不跟著滑鼠轉，只有武器轉 ----------
// 外觀表：body 衣服、trim 鞋子和邊、skin 臉、head 頭飾、hat 頭飾顏色、weapon 武器（WEAPON_ART）；圖在 char_art.js
const HERO_LOOK = {
  blade: { body: '#4b423b', trim: '#2c2621', skin: '#e0c4a4', head: 'hood', hat: '#3b342d', weapon: 'dagger' },
  great: { body: '#5a2e2a', trim: '#2a1614', skin: '#d8b896', head: 'helm', hat: '#4a4440', weapon: 'greatsword' },
  guard: { body: '#7e7772', trim: '#48433f', skin: '#d9b896', head: 'helm', hat: '#b2aca7', weapon: 'shield' },
  alch: { body: '#2f4f4a', trim: '#1b2e2a', skin: '#e4cdb0', head: 'hat', hat: '#24423c', weapon: 'flask' },
  gunner: { body: '#6a4c32', trim: '#3e2c1c', skin: '#d8b48e', head: 'brim', hat: '#5a3e26', weapon: 'bow' },
  medic: { body: '#d8d0bc', trim: '#9a8c66', skin: '#e8cfb2', head: 'mitre', hat: '#efe6cf', weapon: 'scepter' },
  digger: { body: '#5a5240', trim: '#332e22', skin: '#d6b48c', head: 'hood', hat: '#6b5a3a', weapon: 'shovel' },
};
const INK = '#120c0a';   // 黑色描線
// 武器現在指哪：揮砍時照刀光掃到哪（打中那一刻剛好掃完）；其他招往前推一下；待機時往下垂
//   蓄力的姿勢照武器（charge）：raise 舉過頭往後拉（沒寫就是這個）、aim 對準準星拉弦、brace 盾縮到身前頂住
// 蓄力、架勢中的人：自己看 p.act（準）；隊友看 Fx.prep（prep 事件到出手的 act 事件之間）
function prepOf(p, mine) { const a = mine ? p.act : null; return mine ? (a && (a.kind === 'hold' || a.kind === 'stance') ? { m: a.kind, t: a.t, fin: a.def.fin } : null) : Fx.prep[p.slot]; }
const HOLD_SHAKE = 0.75;
const holdK = pr => (pr && pr.m === 'hold' ? clamp(pr.t / (pr.fin ? CFG.FINISH.kit.hold : CFG.CARD.holdT), 0, 1) : 0);
function weaponPose(p, a, anim, W0, pr) {
  if (p.wa != null) return { a: p.wa, push: 0 };   // 影子的動作（alt_fx.js）
  const U = UltFx.pose(p); if (U) return U;   // 大招的動作
  let def = anim && (anim.def || moveDef(p, anim.key));
  if (def && def.wind) { if (anim.t < def.wind) return { a: viewAng(anim.a), push: -3 / CFG.VIEW.worldPx * Math.min(1, anim.t / def.wind * 2) }; [anim, def] = aaShow(anim, def); }   // 連放第 3 張：先往後拉
  const X = def && !def.quake && CARD_LOOK[def.pic]; if (X && X.pose && anim.t < def.dur + 0.05) return X.pose(anim, def);   // 舉過頭往下劈（card_fx.js）
  // 盾的扇形：整面往前推出去再收回，不跟著掃
  const K = def && bluntOf(p, def);
  if (K && K.move === 'push' && (BLUNT_DRAW[def.shape] || {}).push && anim.t < def.dur + 0.05) { const { k, f } = bluntT(anim, def); return { a: viewAng(anim.a), push: 20 * k * (1 - f) }; }
  if (def && def.arc && !(SHAPE_DRAW[def.shape] || {}).thrust && anim.t < def.dur + 0.05) return { a: viewAng(swingInfo(anim, def).cur), push: 0 };
  if (def && anim.t < 0.22) return { a, push: Math.sin(clamp(anim.t / 0.22, 0, 1) * Math.PI) * 10 };
  const face = Math.cos(a) < 0 ? -1 : 1, idle = a + face * W0.idle, k = holdK(pr);
  if (!k) return { a: idle, push: 0 };
  // 最後一段在抖（蓄滿就自己出手）
  const e = 1 - (1 - k) * (1 - k), shake = k >= HOLD_SHAKE, tremble = shake ? Math.sin(W.t * 70) * 0.06 : 0;
  if (W0.charge === 'aim') return { a: a + tremble, push: 0, pull: e, crouch: e * 0.5, shake };
  if (W0.charge === 'brace') return { a: a + tremble, push: -e * 8, crouch: e, shake };
  const from = face > 0 ? (idle > Math.PI ? idle - Math.PI * 2 : idle) : (idle < 0 ? idle + Math.PI * 2 : idle);
  const to = face > 0 ? -Math.PI / 2 - 0.75 : Math.PI * 1.5 + 0.75;
  return { a: from + (to - from) * e + tremble, push: -e * 6, crouch: e, shake };
}
// 腳要不要動：自己看走路速度；隊友的速度沒有傳過來，看他在畫面上走多快
const heroMoving = (p, mine) => Math.hypot(p.vx || 0, p.vy || 0) > 30 || (!mine && !p.down && ((R.ease.get('p' + p.slot) || {}).sp || 0) > 30);
// 等級換的外觀（char_art.js 的 LOOK_COL、LOOK_UP、LOOK_WPN）：照這個人的 meta 算（seenLook）；畫像、影子自己給 p.look＝{ t 1（5 級）、2（10 級）, nd 用新衝刺, nt 用新特色 }。key 給小圖的代號
const LOOKS = new Map(), seenLook = p => { const lv = metaOf(p.slot).lv; return { t: lvLook(lv), nd: altOf(p, 'dash') ? 1 : 0, nt: altOf(p, 'trait') ? 1 : 0 }; };
function lookOf(p) { const B = HERO_LOOK[p.char] || HERO_LOOK.blade, U = p.look || (p.slot && !p.bare ? seenLook(p) : null); if (!U || !(U.t || U.nd || U.nt)) return B; const k = `${p.char}|${U.t || 0}${U.nd ? 'd' : ''}${U.nt ? 's' : ''}`; let L = LOOKS.get(k); if (!L) LOOKS.set(k, L = Object.assign({}, B, (LOOK_COL[p.char] || [])[U.t || 0], { t: U.t || 0, nd: U.nd, nt: U.nt, key: k })); return L; }
function drawHero(ctx, p, x, y, mine, anim) {
  const L = lookOf(p), r = p.r, c = p.color, a = viewAng(p.aim), WA = WEAPON_ART[L.weapon];
  const H = r * 2.4, moving = heroMoving(p, mine), step = moving ? Math.round(Math.sin(W.t * 16 + (p.slot || 0))) : 0;   // 走路三格：左腳、站、右腳
  const face = Math.cos(a) < 0 ? -1 : 1, back = Math.sin(a) < -0.45;   // 朝左翻面；往上走背對鏡頭（看不到臉）
  const w = weaponPose(p, a, anim, WA, prepOf(p, mine)), behind = Math.sin(w.a) < -0.2, ck = Math.round((w.crouch || 0) * 2) / 2;
  const by = -r * 0.5 - Math.abs(step) * 1.5 + ck * r * 0.18, hand = { x: face * r * (0.6 - ck * 0.25) + Dash.lean(p, anim) * H * 0.42, y: by - H * 0.22 };   // 蓄力：蹲低、手往後
  const push = Math.round(w.push / 3) * 3, pull = Math.round((w.pull || 0) * 4) / 4;
  const fr = L.nt ? Math.floor(W.t * 9) % 3 : 0, W2 = L.key && LOOK_WPN[L.weapon] ? q0 => { const f = (q, P, ...o) => LOOK_WPN[L.weapon](q, P, L, fr, ...o); f.glove = { greatsword: '#4c4744', scepter: '#8a7a5c', shield: 0, flask: 0 }[L.weapon]; return f; } : null;
  const weapon = () => {
    if (WA.upright) { const aq = Math.round(w.a / (Math.PI / 8)) * (Math.PI / 8); blit(ctx, spriteOf(`hw|${L.weapon}|${c}|${push}|${pull}|${aq.toFixed(2)}|${r}|${L.key || ''}|${fr}`, r * 4.5, g => { g.lineCap = 'round'; WA.draw(g, r, c, push, aq, pull, W2 && W2()); }, { frame: frameBox(FRAME.weapon).fill(FRAME.weapon / 2) }), hand.x, hand.y); return; }
    const s = spriteOf(`hw|${L.weapon}|${c}|${push}|${pull}|${r}|${L.key || ''}|${fr}`, r * 4.5, g => { g.lineCap = 'round'; WA.draw(g, r, c, push, 0, pull, W2 && W2()); }, { frame: frameBox(FRAME.weapon).fill(FRAME.weapon / 2) });
    ctx.save(); ctx.translate(hand.x, hand.y); ctx.rotate(w.a); blit(ctx, s, 0, 0); ctx.restore();
  };
  ctx.save(); ctx.translate(x + (w.shake ? Math.sin(W.t * 90) * 1.2 : 0), y);
  pxShadow(ctx, 0, 0, r * 0.95, r * 0.5);
  // 疊的順序：身體 → 武器 → 頭（武器往上揮、在身體後面時先畫武器）；頭和身體兩張圖，原點都在腳底
  const lean = Dash.lean(p, anim), ln = lean * face, tip = f => g => { g.transform(1, 0, -ln, 1, 0, 0); f(g); };   // 衝的時候往前傾：做圖時一列一列挪，不旋轉
  const pose = `${ln}|${L.key || p.char}|${c}|${step}|${back ? 1 : 0}|${ck}|${r}`, box = { frame: frameBox(FRAME.normal).map((v, i) => (ln && i < 2 ? v + 4 : v)) };   // 傾的時候帽子會往前後多伸幾格
  const body = spriteOf(`hb|${pose}`, r * 3.8, tip(g => heroBody(g, L, r, c, step, back, ck)), box), head = spriteOf(`hh|${pose}`, r * 3.8, tip(g => heroHead(g, L, r, step, back, ck)), box);
  const part = s => { ctx.save(); ctx.scale(face, 1); blit(ctx, s, 0, 0); ctx.restore(); };
  if (behind && !p.bare) weapon();   // bare：小頭像不畫武器
  part(body);
  if (!behind && !p.bare) weapon();
  part(head);
  ctx.restore();
}
// 角色的頭（臉＋頭飾），跟身體分開一張圖：要疊在武器上面
// 眼睛在腳底上面多高（站著不動時；每個角色一樣，帽子不影響）
const heroEyeUp = r => r * 0.5 + r * 2.4 * 0.5 + r * 0.42;
// 小頭像（選角名單、圖鑑分頁、HUD）：對齊眼睛裁——眼睛在框 40% 高、往下露到肩膀，帽子太高就切掉；不畫武器
//   span：框的邊長是幾個半徑
const BUST = { eye: 0.4, span: 1.5 };
function drawBust(ctx, p, x, y, size) {
  const k = Math.max(1, Math.round(size / (BUST.span * p.r)));
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, size, size); ctx.clip();
  ctx.translate(x + size / 2, y + size * BUST.eye + heroEyeUp(p.r) * k); ctx.scale(k, k);
  drawHero(ctx, Object.assign({ aim: 0.5, bare: 1 }, p), 0, 0, true, null);
  ctx.restore();
}
// ---------- 畫面用圖（像 Godot 的 Sprite）：每個東西的每個姿勢只畫一次，存成像素小圖，之後每幀照編號貼 ----------
//   黑邊畫在圖上（像素）：外形外面一圈固定 INK_PX 格，每個東西一樣粗（圖上原本描外框的黑線不用，不然粗細跟著線寬、怪的大小變）
//   key：姿勢的編號（同一個編號一定是同一張圖）；ext：大概多大（世界單位，畫布開四倍再裁掉空白）；draw(g)：原點在腳底（或握把、中心）
//   opt.flat：貼在地上（上下壓成斜度）；opt.raw：不切半透明、不描邊（地上的污漬、冰）
//   回傳 { cv, ax, ay, data }：data 是 draw 的回傳值（例如怪的眼睛位置）
//   會動的東西照「第幾格」做圖（animF：一秒幾格、幾格一輪），不照連續的時間
// 圖的大小標準（遊戲畫面的像素，16 一單位；地板一格 32×24）：先訂框，圖畫在框裡，超出記進 SPR_OVER（tests/frames.mjs 擋）
//   身體的框：玩家和一般的怪 normal、精英 elite、王 boss，腳踩在框底往上 1/12 的中間；武器另外一張，握把在框的正中間（會繞著手轉）
const FRAME = { king: 300, general: 160, casket: 160, chained: 110, lamp: 110, spear: 110, pike: 80, normal: 48, lunge: 36, elite: 80, boss: 200, weapon: 96 };
const frameBox = n => [n / 2, n / 2, n - Math.round(n / 12), Math.round(n / 12)];   // 從腳（錨點）往左、右、上、下各幾格
const monFrame = type => FRAME[type] || (ENEMIES[type].elite ? FRAME.elite : FRAME.normal) + (MOB_ACT[type] ? FRAME.lunge : 0);   // 會衝、會跳的身體伸得比較長
// 白邊用的暫時小圖（drawOutlined）也照框開，不照半徑算：玩家＝身體的框四邊再加半個武器框（握把在身體框裡任何地方都放得下）；怪多留跳起來的高度、被打歪和沉下去的幾格
const HERO_BOX = frameBox(FRAME.normal).map(v => v + FRAME.weapon / 2), JUMP = 50, WORM_BOX = [230, 230, 200, 180], WORM_BOX2 = [70, 70, 60, 40];   // 鑽地巨蟲：立起來的前半身＋後面露出地面的一段背
const monBox = type => { const b = frameBox(monFrame(type)); b[2] += JUMP; b[0] += FEEL.daze[0]; b[1] += FEEL.daze[0]; b[3] += FEEL.sink + ({ general: 11, casket: 40 }[type] || 0); return b; };
const BOSS_BOX = frameBox(FRAME.boss); BOSS_BOX[3] += 17;   // 腳下的影子比框低
const KING_BOX = frameBox(FRAME.king); KING_BOX[3] += 24;
const SPR_OVER = new Map();
const SPR = new Map(), SPR_MAX = 6000, INK_PX = 1;   // INK_PX：黑邊幾格（圖上的像素）
const animF = (fps, n, off = 0) => (Math.floor(W.t * fps) + off) % n;
// 圖上的黑線（INK）分兩種：外框（填色後沿邊描的、線條底下墊的寬黑線）和本體（黑色的腳、大顎…照原樣畫）
//   mode 0：外框不畫（決定外形，黑邊另外描）；mode 1：外框畫成固定 1 像素（取圖裡面的分隔線：頭和身體之間那種）
function inkWrap(g, mode) {
  const st = g.stroke.bind(g), sr = g.strokeRect.bind(g), fl = g.fill.bind(g), bp = g.beginPath.bind(g);
  const px = () => { const m = g.getTransform(); return 1 / Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)); };   // 圖上一個像素是幾個單位（大隻的怪放大畫，線才不會跟著變粗）
  let filled = false, pend = null;   // pend：沒填色的黑線先等一下，看後面是不是同一條路徑的彩色線（那黑線就是線條的外框）
  const withLW = (lw, f) => { const ss = g.strokeStyle, w0 = g.lineWidth; g.strokeStyle = INK; g.lineWidth = lw; f(); g.strokeStyle = ss; g.lineWidth = w0; };
  const flush = () => { if (pend === null) return; const lw = pend; pend = null; withLW(lw, () => st()); };
  g.beginPath = () => { flush(); filled = false; bp(); };
  g.fill = (...a) => { flush(); filled = true; fl(...a); };
  g.stroke = (...a) => {
    if (g.strokeStyle === INK) { if (filled) { if (mode) withLW(px(), () => st(...a)); return; } flush(); pend = g.lineWidth; return; }
    if (pend !== null) { pend = null; if (mode) withLW(g.lineWidth + px() * 2, () => st(...a)); }
    st(...a);
  };
  g.strokeRect = (...a) => { if (g.strokeStyle !== INK) return sr(...a); if (mode) withLW(px(), () => sr(...a)); };
  return flush;
}
function spriteOf(key, ext, draw, opt = {}) {
  let s = SPR.get(key); if (s) return s;
  const P = CFG.VIEW.worldPx, w = Math.ceil(ext * 4 * P) + 8, h = w, cx = w >> 1, cy = h >> 1;
  const render = mode => {
    const cv = newCv(w, h), g = cv.getContext('2d', { willReadFrequently: true });
    g.translate(cx, cy); g.scale(P, P * (opt.flat ? CFG.VIEW.tilt : 1));
    Object.defineProperty(g, 'shadowBlur', { set() {}, get() { return 0; } });   // 圖上不畫光暈
    const flush = mode === null ? () => {} : inkWrap(g, mode), data = draw(g); flush();
    return { im: g.getImageData(0, 0, w, h), data };
  };
  const R0 = render(opt.raw ? null : 0), im = R0.im, d = im.data, data = R0.data;
  if (!opt.raw) {   // 半透明切成有／沒有（像素圖沒有半透明的邊）；外形照 mode 0，裡面（離邊 1 像素以上）用 mode 1 的（有分隔線），外面描 INK_PX 格黑邊
    const d1 = render(1).im.data, on = new Uint8Array(w * h);
    for (let q = 0; q < w * h; q++) on[q] = d[q * 4 + 3] >= 100 ? 1 : 0;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const q = j * w + i, k = q * 4;
      if (!on[q]) { d[k + 3] = 0; continue; }
      d[k + 3] = 255;
      const inner = i > 0 && j > 0 && i < w - 1 && j < h - 1 && on[q - 1] && on[q + 1] && on[q - w] && on[q + w] && on[q - w - 1] && on[q - w + 1] && on[q + w - 1] && on[q + w + 1];
      if (inner && d1[k + 3] >= 100) { d[k] = d1[k]; d[k + 1] = d1[k + 1]; d[k + 2] = d1[k + 2]; }
    }
    for (let n = 0; n < INK_PX; n++) {
      const add = [];
      for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const q = j * w + i; if (!on[q] && (on[q - 1] || on[q + 1] || on[q - w] || on[q + w])) add.push(q); }
      for (const q of add) { on[q] = 1; d[q * 4] = 18; d[q * 4 + 1] = 12; d[q * 4 + 2] = 10; d[q * 4 + 3] = 255; }
    }
  }
  const dd = d;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (dd[(j * w + i) * 4 + 3]) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
  if (x1 < 0) { x0 = y0 = 0; x1 = y1 = 0; }
  const crop = m => { const c = newCv(x1 - x0 + 1, y1 - y0 + 1); c.getContext('2d').putImageData(m, -x0, -y0, x0, y0, x1 - x0 + 1, y1 - y0 + 1); return c; };
  if (SPR.size >= SPR_MAX) SPR.delete(SPR.keys().next().value);
  SPR.set(key, s = { cv: crop(im), ax: cx - x0, ay: cy - y0, data, flat: !!opt.flat });
  if (opt.frame) { const f = opt.frame, e = [s.ax, x1 - x0 + 1 - s.ax, s.ay, y1 - y0 + 1 - s.ay]; if (e.some((v, i) => v > f[i])) SPR_OVER.set(key, e.map(Math.round)); }
  return s;
}
// 把目前做過的圖排成一張（之後換手繪圖的範本；shot.mjs 輸出 tests/out/sprites_*.png）：prefix 篩編號開頭
function spriteSheet(prefix) {
  const list = [...SPR.entries()].filter(([k]) => k.startsWith(prefix)).sort(([a], [b]) => (a < b ? -1 : 1)).map(([, s]) => s);
  const cw = Math.max(1, ...list.map(s => s.cv.width)), chh = Math.max(1, ...list.map(s => s.cv.height)), cols = 12;
  const cv = newCv(cols * cw, Math.max(1, Math.ceil(list.length / cols)) * chh), g = cv.getContext('2d');
  list.forEach((s, q) => g.drawImage(s.cv, (q % cols) * cw, Math.floor(q / cols) * chh));
  return cv;
}
// 把圖貼在世界座標（原點對到 x, y）；一張圖的一個像素＝畫面一個像素（站著的東西在 upright 裡貼；貼地的圖在一般的世界座標貼）
function blit(ctx, s, x, y) {
  const P = CFG.VIEW.worldPx, ky = s.flat ? P * CFG.VIEW.tilt : P, sm = ctx.imageSmoothingEnabled, world = RINGS.ctx === ctx;
  const rect = [x - s.ax / P, y - s.ay / ky, s.cv.width / P, s.cv.height / ky];
  ctx.imageSmoothingEnabled = false; ctx.drawImage(s.cv, ...rect); ctx.imageSmoothingEnabled = sm;
  if (world) ringsCut(ctx.getTransform(), ctx.globalAlpha, g => g.drawImage(s.cv, ...rect));   // 在前面：擋住後面的白邊
}
// 角色描邊（所有角色的規定：外面一圈黑邊；敵人在黑邊外再一圈白邊，學 Sephiria）
//   黑邊在每張圖上（spriteOf）；角色先畫在一小張透明圖上，照整隻的形狀加白邊（RINGS，原本的解析度）；同一張形狀也拿來畫「躲在柱子後面」的剪影（drawOccluded）
//   size：大概的世界半徑（決定小圖多大，太小會被裁掉）；key：每個角色一張圖；white：白邊多亮（0＝沒有；玩家只有集氣時跟著集氣程度亮）
//   ay：腳底在小圖由上往下多少（站著的 0.78；貼地的長條 0.5）
const RIM = { k: {}, mask: null, clip: new Set(), ext: {}, measure: 0 };   // measure 打開才量（clip、ext：tests 用）
const newCv = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
function drawOutlined(ctx, key, e, box, draw, white, col = RIM_COL, post) {   // col：剛打到我的怪是危險紅；post：外形量完、貼上去之前再改小圖（擋到人的地方變半透明）
  const M = ctx.getTransform(), G = R.G || 1, [bl, br, bu, bd] = box.map(v => v * G), bw = Math.ceil(bl + br) + 2, bh = Math.ceil(bu + bd) + 2;
  const c = M.transformPoint({ x: e.x, y: e.y }), bx = Math.round(c.x - bl) - 1, by = Math.round(c.y - bu) - 1;
  let S = RIM.k[key];
  if (!S || S.L.width !== bw || S.L.height !== bh) S = RIM.k[key] = { L: newCv(bw, bh), wh: newCv(bw, bh) };
  const g = S.L.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, bw, bh); g.setTransform(M.a, M.b, M.c, M.d, M.e - bx, M.f - by);
  try { draw(g); } catch (e) { delete RIM.k[key]; throw e; }   // 畫到一半的小圖丟掉，下一幀用新的
  // 只描角色本體：半透明的東西（腳下影子、力量的紅光、眼睛的光）不描。用濾鏡（index.html 的 #solid）在顯示卡上做，讀回 CPU 一幀要 10ms
  const wg = S.wh.getContext('2d'); wg.clearRect(0, 0, bw, bh); wg.filter = 'url(#solid)'; wg.drawImage(S.L, 0, 0); wg.filter = 'none';
  if (post) post(g);
  let x0 = 0, y0 = 0, x1 = bw - 1, y1 = bh - 1;   // 有東西的範圍（白邊只處理這塊）：平常不量，用整張
  if (RIM.measure) {   // tests 量大小：讀回來找範圍
    const d = new Uint32Array(wg.getImageData(0, 0, bw, bh).data.buffer); x0 = bw; y0 = bh; x1 = y1 = -1;
    for (let j = 0, k = 0; j < bh; j++) for (let i = 0; i < bw; i++, k++) if (d[k]) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; y1 = j; }
  }
  if (RIM.measure && x1 >= 0 && (x0 === 0 || y0 === 0 || x1 === bw - 1 || y1 === bh - 1)) RIM.clip.add(key);   // 碰到邊＝被切掉（tests 查）
  if (RIM.measure && x1 >= 0) { const fx = c.x - bx, fy = c.y - by, E = RIM.ext[key] || (RIM.ext[key] = { l: 0, r: 0, u: 0, d: 0 }); E.l = Math.max(E.l, (fx - x0) / G); E.r = Math.max(E.r, (x1 + 1 - fx) / G); E.u = Math.max(E.u, (fy - y0) / G); E.d = Math.max(E.d, (y1 + 1 - fy) / G); E.box = box; }   // 從腳往四邊伸出幾格；box：原本的框
  Object.assign(S, { bx, by, x: e.x, y: e.y, on: W.t });
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(S.L, bx, by); ctx.restore();
  if (RINGS.ctx === ctx && x1 >= 0) {
    ringsCut(new DOMMatrix(), 1, g => g.drawImage(S.wh, bx, by));   // 自己在前面：擋住後面的白邊
    const K = col === PLATE.rim ? PLATE : col === GAP_RIM.col ? GAP_RIM : null; if (white > 0) ringsAdd(S, [x0, y0, x1, y1], (K ? K.w : RIM_W) * G, col, white * (K ? K.a : RIM_A));
  }
}
// ---------- 白邊（泛光）：畫在原本解析度的一層（RINGS），不跟著像素放大，邊才圓滑（黑邊是像素的，在圖上） ----------
//   整個世界畫到小畫布時同時處理這層：每畫一個東西 → 擦掉它蓋住的地方（它在前面），角色再加自己的白邊
//   世界放大貼上之後，整層蓋上去（renderFight）
const RIM_COL = '#d8d0c0', RIM_A = 0.5, RIM_W = 1.3;   // 白邊的顏色、亮度、粗細（幾格）
const RINGS = { cv: null, g: null, tmp: null, ctx: null, k: 1, any: false };
function ringsBegin(ctx, w, h, k) {
  if (!RINGS.cv) { RINGS.cv = newCv(1, 1); RINGS.tmp = newCv(1, 1); }
  if (RINGS.cv.width !== w || RINGS.cv.height !== h) { RINGS.cv.width = w; RINGS.cv.height = h; }
  RINGS.g = RINGS.cv.getContext('2d'); RINGS.g.setTransform(1, 0, 0, 1, 0, 0); RINGS.g.clearRect(0, 0, w, h);
  Object.assign(RINGS, { ctx, k, any: false });
}
// 把前面東西的形狀從這層擦掉：M 是小畫布的座標，draw(g) 照小畫布的座標畫
function ringsCut(M, alpha, draw) {
  if (!RINGS.any) return;
  const g = RINGS.g, k = RINGS.k;
  g.save(); g.setTransform(M.a * k, M.b * k, M.c * k, M.d * k, M.e * k, M.f * k);
  g.globalAlpha = alpha; g.globalCompositeOperation = 'destination-out'; g.imageSmoothingEnabled = false; draw(g); g.restore();
}
// 在 g（k 倍大）畫 src 那塊形狀外面一圈：往四周推 width 點、上色、挖掉本體；pad 是四周留白（小畫布的點）
function ringImg(g, src, sx, sy, w, h, pad, k, width, color) {
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, Math.ceil((w + pad * 2) * k), Math.ceil((h + pad * 2) * k));
  g.setTransform(k, 0, 0, k, 0, 0); g.imageSmoothingEnabled = true;
  for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; g.drawImage(src, sx, sy, w, h, pad + Math.cos(a) * width, pad + Math.sin(a) * width, w, h); }
  g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, w + pad * 2, h + pad * 2);
  g.globalCompositeOperation = 'destination-out'; g.imageSmoothingEnabled = false; g.drawImage(src, sx, sy, w, h, pad, pad, w, h);
  g.globalCompositeOperation = 'source-over';
}
// 角色的白邊：S.wh 是整隻的形狀（小畫布的點，含黑邊），box 是有東西的範圍
function ringsAdd(S, box, width, color, alpha) {
  const k = RINGS.k, pad = Math.ceil(width) + 2, [x0, y0, x1, y1] = box, w = x1 - x0 + 1, h = y1 - y0 + 1;
  const t = RINGS.tmp, tw = Math.ceil((w + pad * 2) * k), th = Math.ceil((h + pad * 2) * k);
  if (t.width < tw || t.height < th) { t.width = Math.max(t.width, tw); t.height = Math.max(t.height, th); }
  ringImg(t.getContext('2d'), S.wh, x0, y0, w, h, pad, k, width, color);
  const G = RINGS.g; G.save(); G.setTransform(1, 0, 0, 1, 0, 0); G.globalAlpha = alpha;
  G.drawImage(t, 0, 0, tw, th, Math.round((S.bx + x0 - pad) * k), Math.round((S.by + y0 - pad) * k), tw, th); G.restore();
  RINGS.any = true;
}
// 人走到柱子後面：被柱子擋住的那一塊畫成自己顏色的半透明剪影（柱子本身不變透明）
const obsHides = (e, o) => { const [k] = obsArt(o), A = OBS_ART[k], P = CFG.VIEW.worldPx; return e.y < o.y && e.y > o.y - A.h / (P * CFG.VIEW.tilt) && Math.abs(e.x - o.x) < A.w / P + 26; };
function drawOccluded(ctx, near) {
  const mk = RIM.mask || (RIM.mask = newCv(1, 1)), m = mk.getContext('2d'), M = ctx.getTransform();
  for (const k in RIM.k) if (RIM.k[k].on < W.t - 2 || RIM.k[k].on > W.t) delete RIM.k[k];   // 死掉的怪、換房間：丟掉舊圖
  for (const p of W.players) {
    const S = RIM.k['p' + p.slot]; if (p.gone || p.down || !S || S.on !== W.t) continue;
    const [bw, bh] = [S.L.width, S.L.height];
    if (mk.width !== bw || mk.height !== bh) { mk.width = bw; mk.height = bh; }
    const front = []; for (const r of near) (terrain().obs[r.id] || []).forEach((o, i) => { if (!(r.broke || []).includes(i) && obsHides(S, o)) front.push(o); });
    if (!front.length) continue;
    m.globalCompositeOperation = 'source-over'; m.setTransform(1, 0, 0, 1, 0, 0); m.clearRect(0, 0, bw, bh);
    m.setTransform(M.a, M.b, M.c, M.d, M.e - S.bx, M.f - S.by);
    for (const o of front) drawObstacle(m, o, true);
    m.setTransform(1, 0, 0, 1, 0, 0); m.globalAlpha = 1;
    m.globalCompositeOperation = 'destination-in'; m.drawImage(S.wh, 0, 0);   // 柱子和人重疊的地方
    m.globalCompositeOperation = 'source-in'; m.fillStyle = p.color; m.fillRect(0, 0, bw, bh);
    m.globalCompositeOperation = 'source-over';
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 0.55; ctx.drawImage(mk, S.bx, S.by); ctx.restore();
  }
}
function drawPlayer(ctx, p, mine, dt) {
  if (p.gone) return;
  const e = mine ? p : R.eased('p' + p.slot, p.x, p.y, dt), mineA = Fx.anims.filter(an => an.s === p.slot), anim = mineA.filter(an => !an.part).pop() || null;
  if (UltFx.hidden(p) || AltFx.hidden(p)) return;   // 千刃消失、復甦正在被光拉起來（ult_fx.js 畫）
  if (p.down) {
    const up = UltFx.of(p.slot);   // 復甦 10 級：自己正在站起來，不畫救人的圈
    if (!up) pxDots(ctx, e.x, e.y, CFG.REVIVE.r, 'danger', 0.5, 7, 3, { k: 'dn' + p.slot }); if (!up) pxGauge(ctx, e.x, e.y, 28, p.rev, '#6bff8f', 3, { k: 'rv' + p.slot });
    // 倒地：躺在地上（整個人往旁邊倒）
    ctx.save(); ctx.translate(e.x - 22, e.y + 4); ctx.rotate(-Math.PI / 2); ctx.scale(1, CFG.VIEW.tilt);
    ctx.globalAlpha = 0.6; drawHero(ctx, Object.assign({}, p, { vx: 0, vy: 0, aim: 0.5 }), 0, 0, mine, null); ctx.globalAlpha = 1;
    ctx.restore();
    if (!up) onTop(c => { c.save(); upright(c, e.x, e.y); c.font = '900 13px ' + GAME_FONT; c.textAlign = 'center'; c.fillStyle = '#ff8098'; c.fillText('倒地', e.x, e.y - 40); c.restore(); });
    return;
  }
  ctx.save(); if (!mine) ctx.globalAlpha *= MateFx.alpha(p); UltMeter.ring(ctx, p, mine); ctx.restore();
  // 祕術師：引爆好了就畫出引爆範圍（要走進去才炸得到）
  if (mine && CHARS[p.char].rmb.kind === 'detonate' && p.cd <= 0 && (!Run.hut || HutUI.near && HutUI.near.k === 'dummy')) { pxDots(ctx, e.x, e.y, rmbDef(p).r, 'poison', 0.6, 8, 3, { k: 'det' }); }
  // 揮砍的刀光（畫在角色底下）：主刀跟著角色，後面那幾段畫在出手的地方
  for (const an of mineA) drawSlash(ctx, p, an.part ? an : e, an);
  FinFx.drawWind(ctx, p, e, mineA);
  drawPrep(ctx, p, e, mine);
  // 鏟子插在王、精英身上：畫一條鏟柄連過去（走太遠會拔出來）
  const pinT = [W.boss, ...W.enemies].find(x => x && x.held && x.held.pin && x.held.by === p.slot);
  if (pinT) { const b = viewPos(pinT); ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 3.5; ctx.stroke(); }
  if (p.armor > 0) { pxArmor(ctx, e.x, e.y, p.r, { k: 'ar' + p.slot }); }
  Dash.draw(ctx, p, e, mine, dt || 0);
  ctx.save(); upright(ctx, e.x, e.y);
  if (p.str > 0) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, e.x, e.y, '#ff5a5a', 20, 0.35 + 0.1 * Math.sin(W.t * 8)); ctx.globalCompositeOperation = 'source-over'; }
  ctx.globalAlpha = (p.inv > 0 && !Run.hut && Math.sin(W.t * 60) > 0 ? 0.45 : 1) * (mine ? 1 : MateFx.alpha(p));   // 疊到自己的隊友變淡
  const lift = p.act && p.act.kind === 'leap' ? Math.sin(Math.PI * clamp(p.act.t / p.act.dur, 0, 1)) * 40 : FinFx.liftOf(p, anim);   // 跳劈：整個人跳起來
  const pr = prepOf(p, mine), hk = holdK(pr);   // 集氣多少：白邊跟著亮，滿了閃
  drawOutlined(ctx, 'p' + p.slot, { x: e.x, y: e.y - lift }, HERO_BOX, g => drawHero(g, p, e.x, e.y - lift, mine, anim), hk >= 1 ? 0.7 + 0.3 * Math.sin(W.t * 30) : hk);   // 只有角色本體描邊（刀光、腳下的圈不描）
  ctx.globalAlpha = 1;
  ctx.restore();
  const ex = e.x, ey = e.y;
  onTop(c => {
    c.save(); upright(c, ex, ey);
    MateFx.name(c, p, ex, ey, mine);
    c.restore();
  });
}

// 蓄力：腳下的圈越蓄越亮、四格（蓄滿閃）；架勢：面前一道亮的弧（被打到就反擊）
function drawPrep(ctx, p, e, mine) {
  const pr = prepOf(p, mine);
  if (!pr || pr.m !== 'hold') Fx.prepN[p.slot] = 0;
  if (!pr) return;
  if (pr.fin) return FinFx.drawPrep(ctx, p, e, pr);
  const G = 1 / CFG.VIEW.worldPx, col = MODES[pr.m === 'hold' ? 'hold' : 'stance'].col;
  if (pr.m === 'hold') {   // 腳下四段火圈，蓄一段點著一段；火屑從圈上往上飄。滿了整圈一亮一暗
    const n = Math.min(4, Math.floor(pr.t / CFG.CARD.holdT * 4 + 1e-6)), full = n >= 4, R1 = p.r + 16, beat = full && Math.floor(W.t * 12) % 2, since = pr.t - n * CFG.CARD.holdT / 4;
    if (n > (Fx.prepN[p.slot] || 0)) { if (mine) Sfx.play('chargeTick'); Fx.prepN[p.slot] = n; }   // 每蓄一段：響一聲、收進來一圈
    pxFx(ctx, e.x, e.y, R1 + 3, R1 + 3, col, (dx, dy) => { const b = R1 - rad(dx, dy), q = mod(Math.atan2(dy, dx) + Math.PI / 2, TAU) / (Math.PI / 2), i = Math.floor(q), f = q - i, on = i < n; if (f < 0.07 || f > 0.93) return 0;
      if (b < 3 * G) return on ? 0.66 + (beat ? 0.35 : 0) + (i === n - 1 && since < 0.12 ? 0.35 : 0) : 0.22; return on ? 0.4 * (1 - b / R1) * (full ? 1.5 : 1) : 0; }, { k: 'hold' + p.slot, r1: R1 });
    if (n && since < 0.2) pxRing(ctx, e.x, e.y, R1 + 14 * (1 - since / 0.2), since / 0.2 * 0.8, col, 1, n, { k: 'hr' + p.slot });
    ctx.save(); upright(ctx, e.x, e.y);
    for (let i = 0, N = n * 4; i < N; i++) { const f = W.t * 1.5 + i * 0.618, ph = f - Math.floor(f), a = i * 2.4 + Math.floor(f), z = ph < 0.6 ? 2 : 1; ctx.fillStyle = fxStep(col, ph < 0.3 ? 3 : ph < 0.7 ? 2 : 1); ctx.fillRect(e.x + Math.cos(a) * R1 * (1 - ph * 0.5), e.y + Math.sin(a) * R1 * 0.6 - ph * 34 * G, z * G, z * G); }
    ctx.restore();
  } else pxFront(ctx, e.x, e.y, p.r + 26, p.aim, 1.15, 4.5, 'guardline', 0.85 + 0.15 * (Math.floor(W.t * 8) % 2), { k: 'st' + p.slot });
}
// 揮的進度：起點 → 現在掃到哪（打中的時間點剛好掃完）、刀光還剩多亮；anim.dir：這一刀往哪邊揮（每刀換邊）
function swingInfo(anim, def) {
  const dir = anim.dir || 1, end = (def.hitAt || 0) + 0.03;
  const x = clamp(anim.t / end, 0, 1), k = 1 - (1 - x) * (1 - x) * (1 - x);
  const start = anim.a - dir * def.arc / 2;
  return { dir, start, cur: start + dir * def.arc * k, fade: anim.t < end ? 1 : clamp(1 - (anim.t - end) / 0.16, 0, 1) };
}
// 照形狀畫：扇形、一圈＝掃過去的弧；直線＝往前刺的光；刀光＝飛出去的月牙（迴旋鏢的回程從遠處飛回來）
// 刀光畫在身體的高度（手拿武器的地方），不是腳底：只是畫的位置，打中的範圍照樣從腳底算
const SLASH_LIFT = 17;
// ground：這次畫的是貼在地上那層（drawMarks）；角色腳下那層（drawPlayer）畫其他的
function drawSlash(ctx, p, e0, anim, ground = false) {
  if (!anim.px) anim.px = 'a' + (Fx.animN = (Fx.animN || 0) + 1);   // 像素小圖的代號（PXC）
  let def = moveDef(p, anim.key); const D = def && SHAPE_DRAW[def.shape];
  if (!D) return;
  if (def.fin && !def.quake) return drawFinish(ctx, p, e0, anim, def, ground);   // 收尾（finish_ui.js）
  // 裂地炸的是地面：不管拿什麼武器都用鈍器的畫法
  const K = def.quake ? BLUNT.quake : bluntOf(p, def), B = K && BLUNT_DRAW[def.shape];
  const X = !def.quake && CARD_LOOK[def.pic];   // 自己有一種樣子的牌（card_fx.js）：貼地、身上兩層各畫一次
  const WX = !X && WPN.swing(p, def);   // 這把武器自己的揮法（weapon_fx.js）；沒有＝照形狀
  if (!X && !!(WX && WX.ground || B && (def.quake || B.ground)) !== ground) return;
  if (def.quake) { drawQuake(ctx, p, e0, anim, def, D, B); return; }
  if (!D.slash || def.dist || hasFx(def, 'nock')) return;
  const e = { x: e0.x, y: e0.y - SLASH_LIFT / CFG.VIEW.tilt };
  const V0 = [anim, def], at = { x: e0.x, y: e0.y, room: p.room }, len = q => lenOf(at, def, q);
  // 直線、刀光碰到石頭的那一刻冒火花（迴旋鏢的回程從那裡飛回來，不再冒）；每台電腦照同一張地圖自己算，長度一樣
  if (D.stopT && !anim.stopped && anim.t >= D.stopT(def)) {
    anim.stopped = 1;
    for (const off of def.dirs || [0]) { const q = anim.a + off, L = len(q); if (L < def.range) Fx.block(e.x + Math.cos(q) * L, e.y + Math.sin(q) * L); }
  }
  if (def.wind && anim.t < def.wind) return;
  [anim, def] = aaShow(...V0); anim = Object.assign({}, anim, { len: def.pic === 'bolt' ? q => boltLen(p, V0[0], e0, def, q, len(q)) : len });
  if (X) { X.draw(ctx, e, e0, anim, def, ground, K); ctx.globalAlpha = 1; } else if (WX) { WX(ctx, e, e0, anim, def, anim.px); ctx.globalAlpha = 1; } else if (B) bluntPx(ctx, B, e, e0, anim, def, K); else D.slash(ctx, e, e0, anim, def);
}
// 裂地（強化）：炸之前地上裂開、縫裡越來越亮，時間到在同一個地方用裂地色再炸一次（貼地）
function drawQuake(ctx, p, e0, anim, def, D, B) {
  const T = CFG.BOOST.quakeT, at = { x: e0.x, y: e0.y, room: p.room }, len = q => lenOf(at, def, q), k = clamp(anim.t / T, 0, 1);
  if (anim.t < T) { if (D.mark) D.mark(ctx, e0, anim.a, def, len, k, 'q' + anim.px); return; }
  const late = Object.assign({}, anim, { t: anim.t - T, len });
  if (B) bluntPx(ctx, B, e0, e0, late, def, BLUNT.quake); else if (D.slash) D.slash(ctx, { x: e0.x, y: e0.y - SLASH_LIFT / CFG.VIEW.tilt }, e0, late, def);
}
// 鈍器：造型照舊，整個過一次像素格
function bluntPx(ctx, B, e, e0, anim, def, K) { const c = B.ground ? e0 : e; pxWrap(ctx, c.x, c.y, (def.reach || 0) + def.range + 24, false, 'b' + anim.px, g => B.draw(g, e, e0, anim, def, K)); }
// 裂地炸之前的裂縫（地上，從腳底算）：扇形、一圈照半徑和角度；直線照每一道的長度和粗細；砸前面的照圓
const markCone = (ctx, o, a, def, len, k, id) => pxCracks(ctx, o.x, o.y, def.range, inCone(a, def.range, def.arc), 'quake', k, { a, arc: Math.min(TAU, def.arc), k: id });
const markSegs = (ctx, o, a, def, len, k, id) => (def.dirs || [0]).forEach((off, i) => { const L = len(a + off); pxCracks(ctx, o.x, o.y, L, inSeg(a + off, L, def.width || 10), 'quake', k, { a: a + off, L, k: id + i }); });
const markCircle = (ctx, o, a, def, len, k, id) => { const c = shapeCenter(o, def, a); pxCracks(ctx, c.x, c.y, def.range, inCone(0, def.range, 7), 'quake', k, { a: 0, arc: TAU, k: id }); };
// ---------- 鈍器（盾、杖、鏟）：揮擊和地上的衝擊波（畫面規範「鈍器」） ----------
//   外緣永遠貼在 def.range（打得到的邊）；粗細、碎塊一律用格（G＝1 格是幾個世界單位）；座標是地上的世界單位（已經上下壓過），正圓就是壓扁的圈
const BLUNT = {
  // move 扇形怎麼動：push 整面往前推、sweep 照武器掃過去；edge 外緣亮線、body 主體、rim 內側的缺口、bits 碎塊；head 前端加厚一塊；stone 碎塊描黑邊
  shield: { move: 'push', edge: '#F3E6CC', body: '#B8B4AC', rim: '#6B665F', bits: ['#C9C4BA', '#8F8A82', '#6B665F'], n: 8 },
  scepter: { move: 'sweep', edge: '#FFF6D8', body: '#E0B64A', rim: '#8A5A1E', bits: ['#FFF4C8', '#FFE08A', '#E0B64A'], n: 7, head: 1 },
  shovel: { move: 'sweep', edge: '#F0DCC0', body: '#A8784A', rim: '#5A3E26', bits: ['#A8784A', '#7A5532', '#5A3E26'], n: 11 },
};
BLUNT.quake = { move: 'push', edge: '#FFF0B4', body: '#FF9A4D', rim: '#9A4A1C', bits: ['#5A4A3C', '#4A3A2E', '#8A5A3A'], n: 14 };   // 裂地
const BLUNT_OUT = 0.22;   // 打中後幾秒散掉
// 這一招用哪一種：牌自己寫的 def.look 優先（'blade'＝月牙），沒寫就照角色拿的武器；短刀、大劍、弓、瓶子不在表裡＝月牙。箭、丟的、飛出去的刀光不換
const bluntOf = (p, def) => (def.shot || (def.shape && !BLUNT_DRAW[def.shape]) ? null : BLUNT[def.look || (HERO_LOOK[p.char] || {}).weapon] || null);
const bHash = (i, s) => { const v = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return v - Math.floor(v); };
// k 推／掃到哪（跟 swingInfo 同一條曲線，打中那一刻剛好到外緣）、f 打中後散掉多少
function bluntT(anim, def, out = BLUNT_OUT) {
  const end = (def.hitAt || 0) + 0.03, x = clamp(anim.t / end, 0, 1);
  return { k: 1 - (1 - x) * (1 - x) * (1 - x), f: clamp((anim.t - end) / out, 0, 1), seed: ((anim.x || 0) * 0.13 + (anim.y || 0) * 0.07) % 97 };
}
// 一塊弧形的帶子：外緣平整、兩頭直切、內側一格一格的缺口（鈍、像崩掉的石頭；月牙是兩頭尖、內側滑順）
function bluntSlab(ctx, x, y, q0, q1, r1, w, seed, jag = 0.35) {
  const G = 1 / CFG.VIEW.worldPx, d = q1 - q0, n = Math.max(1, Math.round(Math.abs(d) * r1 / (7 * G)));
  ctx.beginPath(); ctx.arc(x, y, r1, q0, q1, d < 0);
  for (let i = n - 1; i >= 0; i--) {
    const r = Math.max(0, r1 - w * (1 - jag * bHash(i, seed)));
    for (const j of [i + 1, i]) ctx.lineTo(x + Math.cos(q0 + d * j / n) * r, y + Math.sin(q0 + d * j / n) * r);
  }
  ctx.closePath();
}
// 一塊：內側深色缺口 → 主體 → 外緣亮線
function bluntPiece(ctx, x, y, q0, q1, r1, w, K, seed, al, heavy, col) {
  const G = 1 / CFG.VIEW.worldPx, e = Math.min(w, (heavy ? 3 : 2) * G);
  if (w < G * 0.5 || Math.abs(q1 - q0) < 0.01) return;
  ctx.globalAlpha = al * 0.9; ctx.fillStyle = col || K.rim; bluntSlab(ctx, x, y, q0, q1, r1, w, seed); ctx.fill();
  ctx.fillStyle = K.body; bluntSlab(ctx, x, y, q0, q1, r1, w * 0.62, seed + 3); ctx.fill();
  ctx.globalAlpha = al; ctx.fillStyle = K.edge; bluntSlab(ctx, x, y, q0, q1, r1, e, 0, 0); ctx.fill();
}
// 碎塊：方塊、整數格、1 格黑邊；z 是離地幾格（往畫面上方）
function bluntBit(ctx, x, y, z, n, c, al, bare) {   // bare：不描黑邊（土裡翻出來的土塊）
  const PX = CFG.VIEW.worldPx, PY = PX * CFG.VIEW.tilt, Y = y - z / PY;
  ctx.globalAlpha = al; ctx.fillStyle = '#0A0705'; if (!bare) ctx.fillRect(x - (n / 2 + 1) / PX, Y - (n / 2 + 1) / PY, (n + 2) / PX, (n + 2) / PY);
  ctx.fillStyle = c; ctx.fillRect(x - n / 2 / PX, Y - n / 2 / PY, n / PX, n / PY);
}
// 沿著外緣跳起來的碎塊：u 0→1 從帶子裡蹦出來再掉回地上，位置不出 r1
function bluntBits(ctx, x, y, q0, q1, r1, K, seed, heavy, uOf) {
  const G = 1 / CFG.VIEW.worldPx, N = Math.round(K.n * (heavy ? 1.6 : 1));
  for (let i = 0; i < N; i++) {
    const h = bHash(i, seed + 11), s = (i + 0.2 + 0.6 * h) / N, u = uOf(s); if (u <= 0 || u >= 1) continue;
    const n = Math.max(1, Math.round((2 + Math.floor(bHash(i, seed + 5) * 3) + (heavy ? 1 : 0)) * (u > 0.75 ? (1 - u) / 0.25 : 1)));
    const q = q0 + (q1 - q0) * s, z = Math.sin(Math.PI * u) * (5 + 7 * h) * (heavy ? 1.4 : 1);
    const r = Math.min(r1 - (n / 2 + 1 + z * Math.max(0, -Math.sin(q)) / CFG.VIEW.tilt) * G, r1 * (0.62 + 0.34 * bHash(i, seed + 7) + 0.12 * u));   // 往上跳也不超過外緣
    bluntBit(ctx, x + Math.cos(q) * r, y + Math.sin(q) * r, z, n, K.bits[i % K.bits.length], 1);
  }
}
// 地上往外裂的線（重擊的一圈、前方圓圈、裂地）
function bluntCracks(ctx, x, y, r0, r1, n, K, seed, al) {
  const G = 1 / CFG.VIEW.worldPx;
  ctx.lineJoin = 'miter'; ctx.lineCap = 'butt';
  for (const [c, w] of [[K.rim, 4], ['#0A0705', 2]]) {
    ctx.globalAlpha = al; ctx.strokeStyle = c; ctx.lineWidth = w * G; ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const q = (i + 0.7 * bHash(i, seed)) / n * Math.PI * 2, L = r0 + (r1 - r0) * (0.6 + 0.4 * bHash(i, seed + 2));
      ctx.moveTo(x + Math.cos(q) * r0, y + Math.sin(q) * r0);
      for (let j = 1; j <= 3; j++) { const r = r0 + (L - r0) * j / 3, z = q + (bHash(i * 5 + j, seed) - 0.5) * 0.35; ctx.lineTo(x + Math.cos(z) * r, y + Math.sin(z) * r); }
    }
    ctx.stroke();
  }
}
// 狀態色（毒、虛弱、易傷…）換掉內側缺口那一圈；沒有狀態用武器自己的深色
const bluntCol = def => { const c = def.vuln ? 'vuln' : def.poison ? 'poison' : def.chill ? 'chill' : def.shock ? 'shock' : def.weak ? 'weak' : null; return c && STATUS_C[c]; };
// 扇形：盾＝整面往前推；杖、鏟＝掃過去，粗細一樣、前端是平的
function bluntFan(ctx, e, anim, def, K) {
  const G = 1 / CFG.VIEW.worldPx, R0 = def.range, { k, f, seed } = bluntT(anim, def), hv = def.heavy || def.big, dir = anim.dir || 1, col = bluntCol(def), al = 1 - f * f;
  if (k <= 0 || f >= 1) return;
  const A = def.arc, st = anim.a - dir * A / 2;
  if (K.move === 'push') {
    const r = R0 * (0.4 + 0.6 * k), w = Math.max(6 * G, R0 * (hv ? 0.3 : 0.22)) * (1 - 0.7 * f), n = 5, s = A / n, gap = f * 0.3 * s;
    for (const [j, a] of [[2, 0.25], [1, 0.5]]) if (f < 0.6) { ctx.globalAlpha = a * (1 - f / 0.6); ctx.fillStyle = K.body; const h = A / 2 * (1 - 0.14 * j), rr = r - w - (3 + (j - 1) * 6) * G; if (rr > 12 * G) { bluntSlab(ctx, e.x, e.y, anim.a - h, anim.a + h, rr, (4 - j) * G, 0, 0); ctx.fill(); } }
    if (f <= 0) bluntPiece(ctx, e.x, e.y, anim.a - A / 2, anim.a + A / 2, r, w, K, seed, 1, hv, col);
    else for (let i = 0; i < n; i++) bluntPiece(ctx, e.x, e.y, anim.a - A / 2 + s * i + gap / 2, anim.a - A / 2 + s * (i + 1) - gap / 2, r, w, K, seed + i, al, hv, col);
    bluntBits(ctx, e.x, e.y, anim.a - A / 2, anim.a + A / 2, R0, K, seed, hv, () => (k < 0.9 ? 0 : 0.2 + 0.8 * f));
  } else {
    const w = Math.max(6 * G, R0 * (hv ? 0.32 : 0.24)) * (1 - 0.7 * f), cur = A * k, hd = K.head ? Math.min(cur, 13 * G / R0) : 0, at = q => st + dir * q;
    // 尾巴碎成三塊、越後面越薄；中間一整條；前端加厚的一塊
    const body = cur - hd, cut = [0, 0.1, 0.13, 0.24, 0.27, 0.4, 0.43, 1], ws = [0.4, 0.62, 0.82, 1];
    for (let i = 0; i < 4; i++) { const q0 = body * cut[i * 2], q1 = body * cut[i * 2 + 1], g = f * 0.12 * (q1 - q0); bluntPiece(ctx, e.x, e.y, at(q0 + g), at(q1 - g), R0, w * ws[i], K, seed + i, al * (0.55 + 0.15 * i), hv, col); }
    if (hd > 0.02) { bluntPiece(ctx, e.x, e.y, at(cur - hd), at(cur), R0, w * 1.45, K, seed + 9, al, hv, col); ctx.globalAlpha = al * 0.85; ctx.fillStyle = K.edge; bluntSlab(ctx, e.x, e.y, at(cur - hd * 0.45), at(cur), R0, w * 1.2, 0, 0); ctx.fill(); }
    bluntBits(ctx, e.x, e.y, st, st + dir * A, R0, K, seed, hv, s => (k < s ? 0 : clamp((k - s) * 0.55 + f * 0.7 + 0.08, 0, 1)));
  }
  ctx.globalAlpha = 1;
}
// 一圈：貼在地上（從腳底算）往外推的一圈石塊，打中時停在外緣
function bluntRing(ctx, e0, anim, def, K) {
  const { k, f, seed } = bluntT(anim, def, 0.28); if (k <= 0 || f >= 1) return;
  bluntWave(ctx, e0.x, e0.y, def.range, k, f, K, seed, def.heavy || def.big, bluntCol(def));
}
function bluntWave(ctx, x, y, R0, k, f, K, seed, hv, col) {
  const G = 1 / CFG.VIEW.worldPx, r = R0 * (0.3 + 0.7 * k), n = Math.max(8, Math.round(R0 / 11)), s = Math.PI * 2 / n, al = 1 - f * f;
  const w = Math.max(6 * G, R0 * (hv ? 0.17 : 0.12)) * (1 - 0.7 * f);
  if (hv) bluntCracks(ctx, x, y, 12 * G, r * 0.8, 9, K, seed, al * 0.8);
  ctx.globalAlpha = 0.35 * al; ctx.fillStyle = K.body; for (let i = 0; i < n; i++) { bluntSlab(ctx, x, y, s * (i + 0.2), s * (i + 0.8), Math.max(0, r - w - 4 * G), 3 * G, 0, 0); ctx.fill(); }
  for (let i = 0; i < n; i++) { const g = s * (0.05 + 0.07 * bHash(i, seed) + 0.12 * f), h = 0.75 + 0.25 * bHash(i, seed + 1); bluntPiece(ctx, x, y, s * i + g, s * (i + 1) - g, r, w * h, K, seed + i, al, hv, col); }
  bluntBits(ctx, x, y, 0, Math.PI * 2, r, K, seed, hv, () => clamp(k * 0.35 + f * 0.65, 0, 1));
  ctx.globalAlpha = 1;
}
// 前方圓圈：落點先縮一圈瞄準（照舊），砸下去外緣直接亮在打得到的邊、不再往外擴；裡面裂開
function bluntCircle(ctx, e0, anim, def, K) {
  const G = 1 / CFG.VIEW.worldPx, x = e0.x + Math.cos(anim.a) * def.reach, y = e0.y + Math.sin(anim.a) * def.reach, hit = def.hitAt || 0, R0 = def.range, col = bluntCol(def), hv = def.heavy || def.big;
  if (anim.t < hit) {
    const k = anim.t / Math.max(hit, 0.01); ctx.globalAlpha = 0.35 + 0.5 * k; ctx.strokeStyle = K.edge; ctx.lineWidth = 2 * G; ctx.beginPath(); ctx.arc(x, y, R0 * (1.5 - 0.5 * k), 0, 7); ctx.stroke(); ctx.globalAlpha = 1; return;
  }
  const f = clamp((anim.t - hit) / 0.3, 0, 1), { seed } = bluntT(anim, def); if (f >= 1) return;
  ctx.globalAlpha = 0.22 * (1 - f); ctx.fillStyle = col || K.body; ctx.beginPath(); ctx.arc(x, y, R0, 0, 7); ctx.fill();
  bluntCracks(ctx, x, y, 3 * G, R0 * 0.78, 7, K, seed, 1 - f * f);
  bluntWave(ctx, x, y, R0, 1, f, K, seed, hv, col);
}
// 直線：貼在地上往前犁的一道，兩邊缺口最寬處＝打得到的寬，前端平的
function bluntLine(ctx, e0, anim, def, K, lenQ) {
  const G = 1 / CFG.VIEW.worldPx, { k, f, seed } = bluntT(anim, def, 0.25); if (k <= 0 || f >= 1) return;
  const col = bluntCol(def), al = 1 - f * f, W1 = def.width, step = 9 * G;
  for (const off of def.dirs || [0]) {
    const L = lenQ(anim.a + off) * k, x0 = Math.min(12 * G, L), n = Math.max(1, Math.ceil((L - x0) / step)), at = i => Math.min(L, x0 + i * step);
    ctx.save(); ctx.translate(e0.x, e0.y); ctx.rotate(anim.a + off);
    // 中間一條黑溝，兩邊一塊一塊翻起來的石頭／土（外側最遠＝打得到的寬）
    ctx.globalAlpha = 0.45 * al; ctx.fillStyle = col || K.rim; ctx.beginPath();
    for (const sg of [-1, 1]) for (let i = 0; i < n; i++) { const w = W1 * (1 - 0.25 * bHash(i, seed + sg)); ctx.rect(at(i), Math.min(0, sg * w), at(i + 1) - at(i), w); } ctx.fill();
    for (const sg of [-1, 1]) for (let i = 0; i < n; i++) {
      const g = (1 + 5 * f * bHash(i, seed + 3 * sg)) * G, o = W1 * (1 - 0.25 * bHash(i, seed + sg)); if (bHash(i, seed + 7 * sg) < 0.18) continue;
      const inn = W1 * (0.3 + 0.25 * bHash(i, seed + 5 * sg)), X0 = at(i) + g / 2, w = Math.max(0, at(i + 1) - at(i) - g), th = (o - inn) * (1 - 0.6 * f);
      ctx.globalAlpha = 0.95 * al; ctx.fillStyle = i % 3 ? K.body : K.rim; ctx.fillRect(X0, sg > 0 ? o - th : -o, w, th);
      ctx.fillStyle = K.edge; ctx.globalAlpha = 0.8 * al; ctx.fillRect(X0, sg > 0 ? o - G : -o, w, G);
    }
    ctx.globalAlpha = al; ctx.fillStyle = '#0A0705'; ctx.beginPath(); const tr = (i, s2) => (bHash(i, seed + 6) - 0.5) * W1 * 0.3 + s2 * W1 * (0.1 + 0.14 * bHash(i, seed + 8)) * (1 - f);
    for (let i = 0; i <= n; i++) ctx.lineTo(at(i), tr(i, -1)); for (let i = n; i >= 0; i--) ctx.lineTo(at(i), tr(i, 1)); ctx.closePath(); ctx.fill();
    const h = Math.min(L - x0, 7 * G) * (1 - 0.7 * f); ctx.globalAlpha = al; ctx.fillStyle = K.body; ctx.fillRect(L - h, -W1, h, W1 * 2); ctx.fillStyle = K.edge; ctx.fillRect(L - Math.min(h, 2 * G), -W1, Math.min(h, 2 * G), W1 * 2);
    ctx.restore();
    const cs = Math.cos(anim.a + off), sn = Math.sin(anim.a + off), N = Math.round(L / 18);
    for (let i = 0; i < N; i++) { const s = (i + 0.5) / N, u = clamp((k - s * 0.9) * 0.5 + f * 0.7, 0, 1); if (u <= 0 || u >= 1) continue; const d = x0 + (L - x0 - 4 * G) * s, v = (bHash(i, seed + 8) - 0.5) * W1 * 1.6; bluntBit(ctx, e0.x + cs * d - sn * v, e0.y + sn * d + cs * v, Math.sin(Math.PI * u) * (5 + 6 * bHash(i, seed)), 2 + Math.floor(bHash(i, seed + 5) * 3), K.bits[i % 3], 1); }
  }
  ctx.globalAlpha = 1;
}
// 地上的一圈獨立用（裂地、右鍵落地）：q = { x, y, r, t, K, hv, up 幾秒推到外緣, out 幾秒散掉 }，放 Fx.waves（quakeWave、crackAt）
//   crack：只有裂痕和碎塊、沒有外圈（重擊打中時怪腳下；畫外圈會被看成攻擊範圍）
function drawWave(ctx, q) { pxWrap(ctx, q.x, q.y, q.r + 20, false, q, g => waveArt(g, q)); }
function waveArt(ctx, q) {
  const x = clamp(q.t / q.up, 0, 1), f = clamp((q.t - q.up) / q.out, 0, 1);
  if (q.t <= 0 || f >= 1) return;
  if (q.crack) { const s = (q.x * 0.13 + q.y * 0.07) % 97; bluntCracks(ctx, q.x, q.y, 2 / CFG.VIEW.worldPx, q.r * x, 6, q.K, s, 1 - f * f); bluntBits(ctx, q.x, q.y, 0, Math.PI * 2, q.r, q.K, s, 1, () => clamp(x * 0.2 + f * 0.8, 0, 1)); ctx.globalAlpha = 1; return; }
  bluntWave(ctx, q.x, q.y, q.r, 1 - (1 - x) * (1 - x) * (1 - x), f, q.K, (q.x * 0.13 + q.y * 0.07) % 97, q.hv, null);
}
// 每個形狀怎麼畫：ground＝貼在地上（從腳底算、drawMarks 最前面畫，怪和預兆蓋在上面）；push＝推的武器跟著往前推（weaponPose）
const BLUNT_DRAW = {
  fan: { push: 1, draw: (ctx, e, e0, anim, def, K) => bluntFan(ctx, e, anim, def, K) },
  ring: { ground: 1, draw: (ctx, e, e0, anim, def, K) => bluntRing(ctx, e0, anim, def, K) },
  circle: { ground: 1, draw: (ctx, e, e0, anim, def, K) => bluntCircle(ctx, e0, anim, def, K) },
  line: { ground: 1, draw: (ctx, e, e0, anim, def, K) => bluntLine(ctx, e0, anim, def, K, q => animLen(anim, def, q)) },
};

// 往 q 這一道畫多長：戰鬥中照判定（碰到石頭就停），沒有 len 就照 range
const animLen = (anim, def, q) => (anim.len ? anim.len(q) : def.range);
// stopT：幾秒後到盡頭（碰到石頭冒火花）
// 每個形狀的刀光（e：畫在身體高度的出手點；e0：腳底）；thrust：武器往前刺、不跟著刀光掃（weaponPose）；丟的沒有刀光（瓶子另外畫）
const sweep = (ctx, e, e0, anim, def) => { const sw = swingInfo(anim, def), R1 = def.range; if (sw.fade > 0) pxSwing(ctx, e.x, e.y, R1, sw, R1 * (def.heavy || def.big ? 0.34 : 0.27) * (def.art === 'turn' ? 1.5 : 1), rampOf(def), { echo: 1, k: anim.px }); };   // 迴身斬的帶子 1.5 倍寬
// 毒鏢：一支 15 格的小鏢（鋼尖沾毒、毒綠尾羽、1 格黑邊），後面細毒綠尾巴（尾巴不帶 k：存 32 毫秒會落後鏢身一截）；飛過的路上滴毒，0.22 秒滴完
const DART = ['KKKK.....KKK...', 'KGGKKKKKKKSSKK.', '.KLWWWWWWKSLLLK', 'KGGKKKKKKKSSKK.', 'KKKK.....KKK...'], DART_C = { K: INK, G: '#4a9a2a', L: '#c8ff9a', W: '#a8977f', S: '#dccfb8' };
function drawDart(ctx, e, a, L, k, late, def, id) {   // k 飛了幾成、late 到底之後幾秒
  const G = 1 / CFG.VIEW.worldPx, h = Math.max(Math.min(14, L), L * k), big = def.aa === 2 ? 1 + CFG.FINISH.aa.big : def.twin ? 0.8 : 1, f = clamp(1 - Math.max(0, late) / 0.12, 0, 1);
  if (f > 0) pxStreak(ctx, e.x, e.y, a, Math.max(8, h - 120), h - 6, 2.6 * big, 'poison', f);
  for (let d = 34, i = 0; d < h - 14; d += 30, i++) {   // 滴毒：鏢過去才往下掉
    const t = late > 0 ? late + (1 - d / L) * 0.06 : (h - d) / L * 0.08; if (t > 0.22) continue;
    const x = e.x + Math.cos(a) * d, y = e.y + Math.sin(a) * d, n = t < 0.12 ? 3 - i % 2 : 2; ctx.save(); upright(ctx, x, y); ctx.fillStyle = t < 0.12 ? '#8cff5a' : '#4a9a2a'; ctx.fillRect(x - G, y + Math.round(420 * t * t) * G, 2 * G, n * G); ctx.restore();
  }
  if (late > 0.03) return;
  const q = Math.round(viewAng(a) / (Math.PI / 16)), x = e.x + Math.cos(a) * h, y = e.y + Math.sin(a) * h, s = spriteOf(`dart|${q}|${big}`, 16, g => {   // 照角度一格一格取，斜的也不糊
    const c = Math.cos(q * Math.PI / 16), n = Math.sin(q * Math.PI / 16);
    for (let j = -12; j <= 12; j++) for (let i = -12; i <= 12; i++) { const u = Math.round((i * c + j * n) / big + 10), v = Math.round((-i * n + j * c) / big + 2), ch = DART[v] && DART[v][u]; if (ch && ch !== '.') { g.fillStyle = DART_C[ch]; g.fillRect(i * G, j * G, G, G); } }
  }, { raw: true });
  ctx.save(); upright(ctx, x, y); blit(ctx, s, x, y); ctx.restore();
}
// 聖光彈：杖頭先亮一下（前 0.3 段），再射出一顆小光彈，剛好在打中那一刻（hitAt）飛到；打到第一隻就停
//   停在哪：打中之前每幀找線上最近的一隻，打中之後記住（那隻死了、被推開也不會再往前飛）
function boltLen(p, A, e0, def, q, L) {
  const S = A.sl || (A.sl = {}), k = q.toFixed(2); if (S[k] != null && A.t > (def.hitAt || 0)) return S[k];
  const near = segmentHits(foesOf(p), e0.x, e0.y, e0.x + Math.cos(q) * L, e0.y + Math.sin(q) * L, def.width || 10, L < def.range).map(enemyById).filter(Boolean).map(e => { const v = viewPos(e); return Math.hypot(v.x - e0.x, v.y - e0.y) - e.r * 0.3; });
  return (S[k] = clamp(Math.min(L, ...near), 30, Math.max(30, L)));
}
function drawBolt(ctx, e, a, L, anim, def, id) {
  const G = 1 / CFG.VIEW.worldPx, hit = def.hitAt || 0.2, t0 = hit * 0.3, h0 = Math.min(56, L * 0.6), big = def.aa === 2 ? 1.5 : def.twin ? 0.75 : 1, t = anim.t, k = clamp((t - t0) / (hit - t0), 0, 1), h = lerp(h0, L, k), late = t - hit, at = d => [e.x + Math.cos(a) * d, e.y + Math.sin(a) * d];
  const star = (d, n, c) => { const [x, y] = at(d); ctx.save(); upright(ctx, x, y); ctx.fillStyle = c; ctx.fillRect(x - n * G, y - G / 2, (2 * n + 1) * G, G); ctx.fillRect(x - G / 2, y - n * G, G, (2 * n + 1) * G); ctx.restore(); };
  if (t < t0) { const n = 2 + Math.round(5 * t / t0), [x, y] = at(h0); glow(ctx, x, y, '#ffe08a', 12, 0.5 * t / t0); ctx.globalAlpha = 1; star(h0, n, '#fff0a0'); return; }
  const f = clamp(1 - Math.max(0, late) / 0.12, 0, 1); if (f > 0) pxStreak(ctx, e.x, e.y, a, Math.max(h0 - 8, h - 90), h, 4.2 * big, 'light', f);
  for (let d = h0 + 16, i = 0; d < h - 8; d += 24, i++) {   // 一路留下的金色光屑：慢慢往上飄，不往下掉（跟毒鏢分得開）
    const s = t - (t0 + (hit - t0) * (d - h0) / Math.max(1, L - h0)); if (s < 0 || s > 0.3) continue; const [x, y] = at(d), n = s < 0.15 ? 2 : 1;
    ctx.save(); upright(ctx, x, y); ctx.fillStyle = s < 0.15 ? '#fff0a0' : '#d0a650'; ctx.fillRect(x, y + ((i % 2 ? 4 : -4) - Math.round(s * 40)) * G, n * G, n * G); ctx.restore();
  }
  if (late >= 0) { if (L >= def.range - 1 && late < 0.16) { const [x, y] = at(L); pxRing(ctx, x, y, 6 + 60 * late, 1 - late / 0.16, 'light', 2, 3); } return; }   // 沒打到：飛到底散掉
  const [x, y] = at(h); glow(ctx, x, y, '#ffe08a', 16 * big, 0.6); ctx.globalAlpha = 1; star(h, (Math.floor(t * 30) % 2 ? 7 : 5) * big | 0, '#ffe08a');
  ctx.save(); upright(ctx, x, y); ctx.translate(x, y); ctx.scale(big, big); blit(ctx, spriteOf('holybolt', 8, g => { const { R } = obsPen(g, objLook()); [[-1, 3], [-2, 5], [-2, 5], [-2, 5], [-1, 3]].forEach(([q, w], j) => R(q, j - 2, w, 1, j > 3 ? '#d0a650' : '#ffe08a')); R(-1, -1, 3, 2, '#fff8e0'); }), 0, 0); ctx.restore();
}
// 打中：聖光一閃——十字光芒（直的長、橫的短），0.05 秒全亮再收細，6 顆光屑往上飄
function drawFlare(ctx, q) {
  const G = 1 / CFG.VIEW.worldPx, k = clamp(1 - (q.t - 0.05) / 0.17, 0, 1), V = Math.round(30 * (0.4 + 0.6 * k)), H = Math.round(16 * k), cy = q.y - Math.round(q.h) * G;
  ctx.save(); upright(ctx, q.x, q.y); const R1 = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(q.x + x * G, cy + y * G, w * G, h * G); };
  if (k > 0) {
    glow(ctx, q.x, cy, '#ffe08a', 28, 0.5 * k); ctx.globalAlpha = 1;
    for (const [c, m] of [['#d0a650', 3.4], ['#ffe08a', 2.4], ['#fff8e0', 1.3]]) {
      for (let i = -V; i <= V * 0.6; i++) { const n = Math.round(m * k * (1 - Math.abs(i) / (i > 0 ? V * 0.6 : V)) ** 1.4 * 1.2 - 0.2); if (n >= 0 && (m > 2 || Math.abs(i) < V * 0.8)) R1(-n, i, 2 * n + 1, 1, c); }
      for (let i = -H; i <= H; i++) { const n = Math.round(m * k * (1 - Math.abs(i) / Math.max(1, H)) ** 1.4 * 1.2 - 0.2); if (n >= 0 && (m > 2 || Math.abs(i) < H * 0.8)) R1(i, -n, 1, 2 * n + 1, c); }
    }
  }
  if (q.t > 0.04) for (let i = 0; i < 6; i++) { const s = q.t - 0.04 - i * 0.02; if (s < 0 || s > 0.4) continue; const x = Math.round((hash2(i, 3, 9) - 0.5) * 34), y = 8 - Math.round(hash2(i, 5, 9) * 14 + s * (50 + 20 * (i % 3))), n = s < 0.2 ? 2 : 1; R1(x, y, n, n, s < 0.2 ? '#fff0a0' : '#d0a650'); }
  ctx.restore();
}
const SHAPE_DRAW = {
  fan: { slash: sweep, mark: markCone },
  ring: { slash: sweep, mark: markCone },
  line: { mark: markSegs, thrust: 1, stopT: def => (def.hitAt || 0) + 0.03, slash(ctx, e, e0, anim, def) {
    const end = (def.hitAt || 0) + 0.03, k = clamp(anim.t / end, 0, 1), fade = anim.t < end ? 1 : clamp(1 - (anim.t - end) / 0.18, 0, 1), ramp = rampOf(def); if (fade <= 0) return;
    (def.dirs || [0]).forEach((off, i) => {
      const a = anim.a + off, L = animLen(anim, def, a), id = anim.px + '|' + i;
      if (def.pic === 'bolt') { drawBolt(ctx, e, a, L, anim, def, id); return; }
      if (def.pic === 'dart') { drawDart(ctx, e, a, L, k, anim.t - end, def, id); return; }
      if (!def.shot) { pxStreak(ctx, e.x, e.y, a, Math.min(10, L), L * k, def.width * 0.62, ramp, fade, { k: id }); return; }   // 突刺：槍尖一樣的光
      const h = Math.max(Math.min(14, L), L * k); pxStreak(ctx, e.x, e.y, a, Math.max(8, h - (def.heavy ? 150 : 110)), h, def.heavy ? 6 : 3, ramp, fade, { k: id });   // 箭：細尾巴＋骨白箭頭
      if (fade > 0.5) pxStreak(ctx, e.x, e.y, a, h - 9, h + 3, def.heavy ? 5 : 3.2, 'steel', 1, { k: id + 'h' });
    });
  } },
  // 前方圓圈：先在落點縮一圈（瞄準），打中那一下炸開、外緣固定在打得到的邊（畫在地上，不拉高）
  circle: { mark: markCircle, slash(ctx, e, e0, anim, def) {
    const c = shapeCenter(e0, def, anim.a), hit = def.hitAt || 0, ramp = rampOf(def), id = anim.px;
    if (anim.t < hit) { const k = anim.t / Math.max(hit, 0.01); pxDots(ctx, c.x, c.y, def.range, ramp, 0.35 + 0.3 * k, 6, 3, { k: id }); pxDots(ctx, c.x, c.y, def.range * (1.4 - 0.4 * k), ramp, 0.3 + 0.4 * k, 6, 2, { k: id + 'i' }); return; }
    const f = clamp(1 - (anim.t - hit) / 0.3, 0, 1); if (f > 0) pxBlast(ctx, c.x, c.y, def.range, f, ramp, { k: id + 'b' });
  } },
  fly: { mark: markSegs, stopT: def => def.dur, slash(ctx, e, e0, anim, def) {
    const k = clamp(anim.t / def.dur, 0, 1), fade = clamp(1 - (anim.t - def.dur) / 0.08, 0, 1); if (fade <= 0) return;
    (def.dirs || [0]).forEach((off, i) => { const q = anim.a + off, d = k * animLen(anim, def, q); pxMoon(ctx, e.x + Math.cos(q) * d, e.y + Math.sin(q) * d, q, def.width, rampOf(def), fade, { k: anim.px + '|' + i }); });
  } },
  lob: {},
};
// ---------- 敵人（墓穴的怪：側面站著畫，腳在 (0,0)，朝左就翻面；跟 drawHero 一樣） ----------
//   MON_LOOK 顏色、size 畫的倍率（只放大圖，打得到的範圍還是 e.r；原本照 r 畫太小，屍蟲只有幾點）；身體怎麼畫在 char_art.js 的 PIX_MON
//   狀態 k = { t 時間, fl 被打閃白, wind 正在蓄力, stun 暈, walk 走路的擺動 -1～1 }
// size：圖放大幾倍（打得到的範圍照 ENEMIES 的 r，不跟著變）；整隻要放得進自己那一級的框（FRAME：一般 48、精英 80）
const MON_LOOK = {
  mite: { size: 1.44, body: '#e6dac0', dark: '#8f7f66', eye: '#ff4a3d' },                      // 屍蟲：白白的大蛆
  charger: { size: 1, body: '#4e3c32', dark: '#1e1712', eye: '#ff8a3d' }, // 屍甲蟲：有角的黑甲蟲
  shield: { size: 1.14, body: '#e3d9c6', dark: '#8f8470', eye: '#7fd8c0' },   // 骷髏盾兵
  spitter: { size: 1.6, body: '#8c9c56', dark: '#4a5a2a', eye: '#ffd84d' },   // 吐酸蟲：立起來的幼蟲，背上一包酸
  bomber: { size: 1.6, body: '#8f9a7a', dark: '#4a553c', eye: '#ff4a3d' },    // 爆屍：脹起來的屍體
  bell: { size: 1.1, body: '#c8bb9c', dark: '#4a3c34', eye: '#8fdcc8' },    // 骨鈴祭司：瘦高的骷髏，掛著大鈴的杖
  slug: { size: 1.1, body: '#94705e', dark: '#7a8a28', eye: '#ffb08a' },    // 腐液蛞蝓：背上潰爛流黃綠色腐液，黏著一顆頭骨
  spike: { size: 1, body: '#56605a', dark: '#262c2a', eye: '#ff8a3d' },   // 刺甲蟲（精英）：灰綠硬殼、兩排骨刺、一對鐮刀腳
  leaper: { size: 1, body: '#5e4a5c', dark: '#3a2c38', eye: '#ff3d5c' },   // 墓穴蜘蛛
  lich: { size: 1.55, body: '#3c2a52', dark: '#22182e', eye: '#d6a8ff' },     // 屍巫：紫袍、骷髏臉、法杖
  butcher: { size: 1.21, body: '#b88a78', dark: '#6a4a40', eye: '#ffcf4a' },   // 縫屍屠夫：縫起來的大塊頭、圍裙、肉鉤
  brood: { size: 1.06, body: '#a89a6a', dark: '#5a5030', eye: '#ff6a3d' },     // 孵化母蟲：拖著大肚子的蟲
  horn: { size: 1, body: '#3e3028', dark: '#1a1410', eye: '#ff8a3d' },   // 巨角甲蟲
  bones: { size: 1.35, body: '#e3d9c6', dark: '#8f8470', eye: '#b48ae0' },                                     // 骷髏兵（屍巫叫的）
  egg: { size: 1.4, body: '#d8d49a', dark: '#9a9860', eye: '#000000', noEye: 1 },               // 蟲卵
};
// 剛生出來：腳下一圈（不透明，畫在白邊的小圖外面，不然會被當成身體描邊）
function spawnRing(ctx, e, v) {   // 怪冒出來：土被頂開（一圈碎裂＋土塊）
  if (!(e.spawnT > 0)) return; const k = clamp(1 - e.spawnT / 0.8, 0, 1), r = e.r * (0.7 + 0.5 * k), G = 1 / CFG.VIEW.worldPx;
  pxFx(ctx, v.x, v.y, r + 8, r + 8, 'soil', (dx, dy) => { const b = r + hash2(Math.floor((Math.atan2(dy, dx) + 4) * 5), e.id % 9, 3) * 6 - rad(dx, dy); return b < 0 ? 0 : b < 4 * G ? 0.45 + 0.35 * hash2(Math.floor(dx / 2), Math.floor(dy / 2), 3) : 0.12; }, { k: 'sp' + e.id });
  for (let i = 0; i < 7; i++) { const u = mod(k * 1.6 + i * 0.31, 1), a = i * 2.4; bluntBit(ctx, v.x + Math.cos(a) * r * (0.7 + 0.5 * u), v.y + Math.sin(a) * r * (0.7 + 0.5 * u), Math.sin(Math.PI * u) * 10, u > 0.7 ? 1 : 2, i % 2 ? '#8a6a46' : '#5a432c', 1, 1); }
  ctx.globalAlpha = 1;
}
// 怪的一張圖（kq：動作）；key 不給＝站著那張（pixel_fx.js 拿來當外形）
const MON_STAND = { t: 0, age: 0, fl: false, wind: false, stun: false, open: false, hook: false, slash: false, walk: 0 };
// 怪：位置用這一幀已經平滑過的（drawStanding 先算，白邊的小圖跟圖才會對齊）
function drawEnemy(ctx, e, dt = 0) {
  const k = UltFx.sink(e); if (!k) return drawEnemy0(ctx, e, dt); if (k >= 1) return;   // 掉進大墳：往下沉、腳底以下切掉
  ctx.save(); ctx.beginPath(); ctx.rect(e.x - 120, e.y - 220, 240, 224); ctx.clip(); ctx.translate(0, e.r * 4 * k); drawEnemy0(ctx, e, dt); ctx.restore();
}
function drawEnemy0(ctx, e, dt = 0) {
  if (TOMB_DRAW[e.type]) return void TOMB_DRAW[e.type](ctx, e);
  const v0 = viewPos(e), L = MON_LOOK[e.type], r = e.r;
  const v = FinFx.carried(e, v0) || (e.held && !e.held.pin ? { x: v0.x, y: v0.y - r * 0.6 } : v0);   // 鏟子上的怪：被舉起來
  if (e.spawnT > 0) ctx.globalAlpha = (1 - e.spawnT / 0.8) * 0.6;
  const shake = e.st === 'wind' && (e.type === 'charger' || e.type === 'bomber') ? rand(-1, 1) : 0, pa = panting(e) >= 0, act = (pa || !(e.stun > 0)) && MOB_ACT[e.type] ? MOB_ACT[e.type](e, ENEMIES[e.type]) : '', rage = e.rage ? '!' : '';   // act：出招的動作
  const lift = e.type === 'leaper' && e.st === 'act' ? Math.sin(clamp(e.t / ENEMIES.leaper.air, 0, 1) * Math.PI) * MOB_FX.leapUp : hopUp(e), sh = 1 - lift / MOB_FX.leapUp * 0.35;   // 跳起來影子縮小
  const face = Math.cos(e.a) < 0 ? -1 : 1, still = (e.stun > 0 && !pa) || e.spawnT > 0;
  const st = { t: W.t + e.id, age: e.t, fl: (e.flash > 0 || UltFx.white(e)), wind: e.st === 'wind', stun: e.stun > 0, open: e.open > 0, hook: e.st === 'hook', slash: e.st === 'slash', walk: still ? 0 : e.hopT > 0 ? 1 : Math.sin(W.t * 14 + e.id) };   // 往後跳：腳張著不走
  hopFx(e, v);
  pxShadow(ctx, v.x, v.y, r * 1.1 * L.size * sh, r * 0.55 * L.size * sh);
  // 用圖：動作切成一秒 8 格、2 秒一輪（每隻錯開），同一格同一張圖
  const fr = (Math.floor(W.t * 8) + e.id * 3) % (act ? 2 : 16), kq = Object.assign({}, st, { t: fr / 8, walk: Math.round(st.walk * 2) / 2, age: Math.min(4, Math.floor(st.age * 8) / 8), act: act + rage });
  const key = `m|${e.type}|${r}|${kq.fl ? 1 : 0}${kq.wind ? 1 : 0}${kq.stun ? 1 : 0}${kq.open ? 1 : 0}${kq.hook ? 1 : 0}${kq.slash ? 1 : 0}|${kq.walk}|${fr}|${e.type === 'egg' ? kq.age : 0}|${still ? 1 : 0}|${act}${rage}`;
  const spr = SoulFx.tint(e, monSprite(e.type, r, kq, key, still));
  const F = Feel.pose(e), G = 1 / CFG.VIEW.worldPx; Feel.saw(e, v, spr, face); mobFx(e, v, spr, face, lift, dt);
  ctx.save(); ctx.translate(v.x + shake, v.y - lift + F.sink * G); ctx.scale(face, 1);
  if (FinFx.flat.has(e.id)) ctx.scale(1.25, 0.55);   // 被掄下去壓扁
  blitLean(ctx, spr, F.up * face + hopLean(e), F.mid * face + hopLean(e) / 2);
  if (spr.data) GapFx.puff(ctx, panting(e), (spr.data[0] * L.size) + 5 * G, spr.data[1] * L.size + 5 * G, ENEMIES[e.type].elite ? 1.4 : 1);   // 喘：嘴邊吐氣
  // 眼睛發光（不在圖上：光是半透明的）：看得出牠面向哪邊、還醒著（暈了就暗掉）
  if (!L.noEye && !still && spr.data) { const eye = spr.data; ctx.globalCompositeOperation = 'lighter'; glow(ctx, eye[0] * L.size + leanAt(spr, eye[1] * L.size, F.up, F.mid) * face * G, eye[1] * L.size, e.type === 'bones' && floorLook().boneEye || L.eye, (3 + r * 0.12) * F.eye, 0.3); ctx.globalCompositeOperation = 'source-over'; }
  ctx.restore();
  ctx.globalAlpha = 1;
  SoulFx.onBones(ctx, e, { x: v.x, y: v.y - lift });
}

// 練習木樁（docs/畫面規範.md 第六節）：像素圖照抄設計稿，腳底在第 46 列、柱子中間；不畫白邊、血條（它不是要注意的敵人）
//   字：K 黑邊、W 木頭、w 木頭暗面、L 裹屍布、l 布暗面、S 麻袋頭、s 袋暗面、R 繩、E 縫線眼
const DUMMY_ART = {
  px: [
    '..............KKKKK.............', '............KKSSSSSKK...........', '...........KSSSSSSSSsK..........', '..........KSSSSSSSSSssK.........',
    '..........KSSESSSESSSsK.........', '..........KSSSESESSSSsK.........', '..........KSSESSSESSSsK.........', '..........KSSSSSSSSSssK.........',
    '..........KSSKKKKKSSSsK.........', '...........KSSSSSSSSsK..........', '............KRRRRRRRK...........', '.............KKWwwKK............',
    '..KKKKKKKKKKKKKWwwKKKKKKKKKKKK..', '..KWWWWWWWWWWWWWWwWWWWWWWWWWwK..', '..KwwwwwwwwwwwwwwwwwwwwwwwwwwK..', '..KKKLLKKKKKKKKKKKKKKKKKKLLKKK..',
    '.....KLLK...KKWwwKK....KLLK.....', '.....KLlK..KLLLLLLlK...KLlK.....', '.....KLlK.KLLLLLLLllK..KLlK.....', '......KK..KLLLLLLLllK...KK......',
    '..........KRRRRRRRRRK...........', '..........KLLLLLLLllK...........', '..........KLLLLLLLllK...........', '..........KLLLLLLlllK...........',
    '..........KRRRRRRRRRK...........', '..........KLLLLLLLllK...........', '..........KLLLLLLlllK...........', '...........KLLLLLLlK............',
    '............KKWwwKK.............', '.............KWwwK..............', '.............KWwwK..............', '.............KWwwK..............',
    '.............KWwwK..............', '.............KWwwK..............', '.............KWwwK..............', '.............KWwwK..............',
    '.............KWwwK..............', '.............KWwwK..............', '.............KWwwK..............', '.............KWwwK..............',
    '..........KKKKWwwKKKK...........', '.........KRRRRRRRRRRRK..........', '........KKWWWWWWWWWWwKK.........', '.......KWWWWWWWWWWWWWwwK........',
    '.......KwwwwwwwwwwwwwwwK........', '........KKKKKKKKKKKKKKK.........',
  ],
  pal: { K: '#0A0705', W: '#7A5634', w: '#4E3522', L: '#D8C9AD', l: '#9C8D76', S: '#B89A6A', s: '#8A7048', R: '#8A6A3A', E: '#0A0705' },
  foot: [16, 46], top: 46, body: 28,   // 腳底在圖上的位置、頭頂離腳幾格、第幾列以上算上半身（被打中會晃）
  lean: [2, 1], leanT: 0.06, flashT: 0.1,   // 被打中上半身晃幾格（一格一格）、每格幾秒；閃白幾秒
};
function drawDummy(ctx, d, dt) {
  const K = DUMMY_ART, P = CFG.VIEW.worldPx, v = R.eased('e' + d.id, d.x, d.y, dt), ago = W.t - d.hitT;
  const lean = (K.lean[Math.floor(ago / K.leanT)] || 0) * (d.hitDir || 1), fl = ago < K.flashT ? 1 : 0, lift = d.held && !d.held.pin ? d.r * 0.6 : 0;
  const cart = Run.train && Run.train.walk, wh = cart ? dummyCart(d) : 0, rows = cart ? DUMMY_CART[wh] : K.px;
  const spr = spriteOf(`dummy|${lean}|${fl}|${cart ? 'c' + wh : ''}`, 32, g => {
    const px = (x, y) => g.fillRect((x - K.foot[0]) / P, (y - K.foot[1]) / P, 1 / P, 1 / P);
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(-9 / P, -2 / P, 18 / P, 3 / P);   // 平的像素影子
    rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '.') return;
      g.fillStyle = fl && ch !== 'K' && ch !== 'E' ? '#ffffff' : K.pal[ch];
      px(x + (y < K.body ? Math.round(lean * (K.body - y) / K.body) : 0), y);
    }));
  }, { raw: true });
  ctx.save(); upright(ctx, v.x, v.y);
  blit(ctx, spr, v.x, v.y - lift);
  if (d.buried > 0) drawMound(ctx, v, d.r);
  if (d.frozen > 0) drawIce(ctx, v, d.r);
  ctx.restore(); if (d.chill > 0 && !(d.frozen > 0)) drawChill(ctx, v, d.r, d.chill);
  drawDummyArms(ctx, d, v, playerBySlot(Net.mySlot));
}
// 每秒傷害牌：放腳下（頭上是傷害數字往上飄的路），只顯示自己打的
function drawDpsPlate(ctx, d, v, me) {
  const G = 1 / CFG.VIEW.worldPx, val = me && d.dps ? d.dps[me.slot] || 0 : 0, t = String(val), lab = '每秒傷害', big = `900 ${9 * G}px ${GAME_FONT}`, small = `500 ${6 * G}px ${GAME_FONT}`;   // 比傷害數字（15 格）小：不搶數字
  ctx.font = big; const w1 = ctx.measureText(t).width;
  ctx.font = small; const w2 = ctx.measureText(lab).width;
  const w = w1 + w2 + 12 * G, h = 13 * G, x = v.x - w / 2, y = v.y + 6 * G;   // 左右內距 3 格、字之間 6 格；高＝數字高 +4 格
  ctx.fillStyle = '#1c150f'; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#4a3e32'; ctx.lineWidth = G; ctx.strokeRect(x + G / 2, y + G / 2, w - G, h - G);
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.fillStyle = '#9e9287'; ctx.fillText(lab, x + 3 * G, y + h / 2 + G / 2);
  ctx.font = big; ctx.fillStyle = val ? '#f3e6cc' : '#9e9287'; ctx.fillText(t, x + 9 * G + w2, y + h / 2 + G / 2);
  ctx.textBaseline = 'alphabetic';
}
// 頭上的東西（血條、字條、破綻記號、秤砣）從離腳多高開始：圖比 r 高很多的（骷髏、屍巫、屠夫…）照站著那張圖的頂端，血條底在頭上 1 格；矮的蟲照 r
function headUp(e) {
  const G = 1 / CFG.VIEW.worldPx, low = e.r + 14; if (TOMB_BAR[e.type]) return TOMB_BAR[e.type] + TombView.lift(e); if (!MON_LOOK[e.type]) return low;
  if (e.type === 'spike') return 66;   // 刺球比站著高
  const h = monSprite(e.type, e.r, MON_STAND).ay * G; return h > low ? h + G + (e.type === 'leaper' ? 14 : 8) : low;   // 蜘蛛的膝蓋會抬高
}
function drawEnemyStatus(ctx, e) {
  if (e.spawnT > 0) return;
  const v = R.ease.get((e.type === 'boss' ? 'b' : 'e') + e.id) || e, top0 = v.y - (e.dummy ? DUMMY_ART.top / CFG.VIEW.worldPx + 4 : headUp(e)), arm = e.type !== 'boss' && e.armor > 0;   // 木樁比怪高：字條放頭上
  const top = top0 - (arm ? 5 : 0);   // 有甲：上面多一條，字條、記號往上讓
  if (arm) { const w = e.r * 2; ctx.fillStyle = '#0a0705'; ctx.fillRect(v.x - e.r - 1, top0 - 2, w + 2, 11); ctx.fillStyle = PLATE.barBg; ctx.fillRect(v.x - e.r, top0 - 1, w, 4); plateBar(ctx, v.x - e.r, top0 - 1, w, 4, e.armor / (e.maxhp * CFG.ARMOR.part), 5, 1); }
  if ((arm || e.hp < e.maxhp) && e.type !== 'boss' && !e.dummy) {
    ctx.fillStyle = '#2a0a12'; ctx.fillRect(v.x - e.r, top0 + 4, e.r * 2, 4);
    ctx.fillStyle = '#ff5470'; ctx.fillRect(v.x - e.r, top0 + 4, e.r * 2 * clamp(e.hp / e.maxhp, 0, 1), 4);
  }
  const tags = [];
  if (e.poison > 0) tags.push(['毒' + e.poison, STATUS_C.poison]);
  if (e.chill > 0 && !(e.frozen > 0)) tags.push(['冰' + e.chill, STATUS_C.chill]);   // 暈、凍住由破綻記號表示
  if (e.shock > 0) tags.push(['電', STATUS_C.shock]);
  if (e.vuln > 0) tags.push(['易傷', STATUS_C.vuln]);
  if (e.weak > 0) tags.push(['虛弱', STATUS_C.weak]);
  ctx.font = '700 13px ' + GAME_FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let x = v.x - (tags.length - 1) * 19;
  const me = playerBySlot(Net.mySlot), rc = me && !me.down && CHARS[me.char].rmb.kind === 'detonate' && me.cd <= 0 && e.poison > 0 && dist(e, me) <= rmbDef(me).r, G = 1 / CFG.VIEW.worldPx;   // rc：現在按引爆會炸到牠
  for (const [t, c] of tags) {
    const w = ctx.measureText(t).width + 8; ctx.globalAlpha = me ? tagDim(me, x, top) : 1;   // 蓋到我就淡
    if (c === STATUS_C.poison && PopFx.full(e)) { PopFx.chip(ctx, e, t, x, top, w + 2, rc); x += 38; continue; }   // 毒滿了：只有祕術師自己看得到
    if (rc && c === STATUS_C.poison) { ctx.fillStyle = '#f3e6cc'; ctx.fillRect(x - w / 2 - G, top - 14 - G, w + 2 * G, 16 + 2 * G); }
    ctx.fillStyle = '#0d0a07'; ctx.fillRect(x - w / 2, top - 14, w, 16);   // 不透明：蓋得住後面的中毒骷髏、煙（pixel_fx.js）
    ctx.fillStyle = c; ctx.fillText(t, x, top - 5.5);
    x += 38;
  }
  ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic';
  gapAt.set(e.id, v.y - top + (tags.length ? 14 : -4)); GapFx.stars(e, v, top0);
  drawSteady(ctx, e.ward > 0 ? Object.assign({}, e, { firm: e.ward / ENEMIES.bell.ward * CFG.FIRM.keep }) : e, v, top0);   // 被骨鈴罩著也是「暈不了」：同一個秤砣
}
// 站穩記號（畫面規範.md「站穩記號」）：精英血條左邊一顆小秤砣，暈完那幾秒暈不了（sim.js stagger）；從上面一排一排變暗＝剩的時間，擋掉暈、擊退那一下閃白再跳一次
//   1 個字＝1 格；K 黑邊、L 亮、M 主體、D 暗；off 過掉的時間；gap 離血條幾格；flash 閃白幾秒
const STEADY = {
  px: ['...KKKKK...', '...KLLLK...', '...KLKLK...', '..KKLLLKK..', '..KLMMMDK..', '.KLMMMMMDK.', '.KLMMMMMDK.', 'KLMMMMMMMDK', 'KDDDDDDDDDK', 'KKKKKKKKKKK'],
  pal: { K: '#0A0705', L: '#ECE0D6', M: '#B8B4AC', D: '#8F8A82' }, off: '#4A3E32', gap: 2, flash: 0.1,
};
const steadySeen = new Map(), steadyHit = new Map();   // 怪的 id → 什麼時候出現、上次擋掉是什麼時候
function drawSteady(ctx, e, v, top) {
  if (!(e.firm > 0) || e.stun > 0 || e.frozen > 0 || e.buried > 0) { steadySeen.delete(e.id); steadyHit.delete(e.id); return; }
  const now = performance.now() / 1000; if (!steadySeen.has(e.id)) steadySeen.set(e.id, now);
  const S = STEADY, G = 1 / CFG.VIEW.worldPx, w = S.px[0].length, h = S.px.length, k = clamp(e.firm / CFG.FIRM.keep, 0, 1), gone = Math.floor((1 - k) * (h - 2) + 1e-6);
  const hit = steadyHit.has(e.id) ? now - steadyHit.get(e.id) : Infinity, sc = popScale(hit < NUM_ANIM.pop ? hit : now - steadySeen.get(e.id)), white = hit < S.flash;
  ctx.save(); ctx.translate(v.x - e.r - (S.gap + w / 2) * G, top + 6); ctx.scale(sc, sc);
  S.px.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.') return;
    ctx.fillStyle = ch === 'K' ? S.pal.K : white ? '#FFFFFF' : y - 1 < gone ? S.off : S.pal[ch];
    ctx.fillRect((x - w / 2) * G, (y - h / 2) * G, G + 0.02, G + 0.02);
  }));
  ctx.restore();
}
const gapAt = new Map();   // 怪的 id → 頭上的東西（血條、字條）頂端在牠腳上面多高（notice_fx.js 的「盾開了」放在它上面）
// 王頭頂上：圖框（FRAME.boss）比畫出來的身體高很多，照身體半徑放（量過：2.5 個半徑在蟲母頭頂外面）
const bossTop = b => (b.kind === 'worm' ? Worm.top : b.kind === 'king' ? TOMB_TOP.king : isPriest(b) ? PRIEST_TOP / CFG.VIEW.worldPx : b.r * 2.5);
// 跳出：pop 秒內放大到 over 倍再縮回（NUM_ANIM）
function popScale(t, over = NUM_ANIM.over) {
  const K = NUM_ANIM;
  return t < K.pop / 2 ? 0.4 + (over - 0.4) * t / (K.pop / 2) : t < K.pop ? over + (1 - over) * (t - K.pop / 2) / (K.pop / 2) : 1;
}

// 位置用這一幀已經平滑過的（drawStanding 先算，跟小怪一樣）：不然衝很快時白邊的小圖停在上一幀，頭會被切掉
function drawBoss(ctx, b, dt) {
  if (b.kind === 'king') return void TOMB_DRAW.king(ctx, b);
  if (isQueen(b)) return void QueenView.boss(ctx, b, dt); if (isGolem(b)) return void GolemView.boss(ctx, b, dt); if (isPriest(b)) return void PriestView.boss(ctx, b);
  const v = viewPos(b), r = b.r,
     up = leapUp(b), lift = up * LEAP.up, sh = 1 - up * LEAP.shadow;
  // 面向照這招瞄的方向
  const ang = b.m && b.m.a != null ? b.m.a : b.a, face = Math.cos(ang) < 0 ? -1 : 1, fl = (b.flash > 0 || UltFx.white(b)), F = Feel.bossPose(b), act = broodAct(b, v, dt, F.down);
  // 集氣：本來放在胸口（PFX.add 的 K.hand - chest），改成 K.hand - 嘴巴，每幀跟著頭
  const M = broodMouth(act), ch = PFX.actorOf(b).chest; for (const q of PFX.list) if (q.kind === 'charge') { const H = q.K.hand; if (q.oy0 == null) q.oy0 = q.oy - (H[1] - ch[1]); q.hx = H[0] - M[0]; q.oy = q.oy0 + H[1] - M[1]; }
  pxShadow(ctx, v.x - r * 0.2, v.y, r * 1.6 * sh, r * 0.62 * sh);
  ctx.save(); ctx.translate(v.x, v.y - lift); ctx.scale(face, 1); const spr = bossSprite(r, b.phase, fl, act, F.down); { const w = BossDaze.sway(b); blitLean(ctx, spr, w[0], w[1]); } GapFx.head.set(b.id, BossDaze.motherHead(act, v, face)); { const p = panting(b), q = broodMouth(act), P = CFG.VIEW.worldPx; if (b.m && p >= 0) GapFx.puff(ctx, p - ({ sweep: 0.3, pounce: 0.3, jet: 0.42 }[b.m.id] || 0.14), q[0] / P, q[1] / P, 2); } ctx.restore(); if (b.phase > 2 && !(b.stun > 0)) HardFx.rage(b, v, face); leapFx(b, v, spr, face, dt); jetFx(b, v);
}
// 刺甲蟲張開時射出來的骨刺：一根尖的骨頭朝飛的方向，外面 1 格黑邊
function quill(ctx, e) {
  const G = 1 / CFG.VIEW.worldPx, T = CFG.VIEW.tilt, X = e.vx, Y = e.vy * T, N = Math.hypot(X, Y) || 1, c = X / N, s = Y / N; ctx.save(); upright(ctx, e.x, e.y);
  for (const p of [1, 0]) for (let i = -9; i <= 9; i++) { const w = (i > 5 ? 1 : i > -2 ? 2 : i > -7 ? 3 : 2) + p * 2, x = e.x + Math.round(c * i - w / 2) * G, y = e.y + Math.round(s * i - w / 2) * G; ctx.fillStyle = p ? INK : i > 5 ? '#fff6e0' : i > -4 ? '#d0c4a4' : '#8a7a5c'; ctx.fillRect(x, y, w * G, w * G); }
  ctx.restore();
}
function drawBullets(ctx) {
  const L = W.eb.map(shotDraw);   // 蟲母吐的從嘴巴出來（只改畫的位置）
  ctx.globalCompositeOperation = 'lighter';
  for (const e of L) if (e.by !== 'golem' && e.by !== 'priest') glow(ctx, e.x, e.y, '#ff5a3d', e.r + 3);
  ctx.globalCompositeOperation = 'source-over';
  for (const [i, e] of L.entries()) if (e.by === 'spike') quill(ctx, e); else if (e.by === 'golem') GolemFx.bone(ctx, e); else if (e.by === 'priest') PriestView.shot(ctx, e, i); else blit(ctx, spriteOf(`eb|${e.r}`, e.r, g => { g.fillStyle = '#ffe8d0'; g.beginPath(); g.arc(0, 0, e.r * 0.55, 0, 7); g.fill(); }, { flat: true }), e.x, e.y);
}


const lobPos = o => { const k = clamp(o.t / o.dur, 0, 1); return { x: lerp(o.x0, o.x1, k), y: lerp(o.y0, o.y1, k), h: Math.sin(Math.PI * k) * 50 }; };
function drawLobShadow(ctx, o) {
  const p = lobPos(o);
  pxShadow(ctx, p.x, p.y, 7, 5);
  const L = moveDef(playerBySlot(o.slot), o.key); if (L) pxDots(ctx, o.x1, o.y1, L.r, 'poison', 0.45, 7, 3, { k: o });
}

function drawFx(ctx) {
  safe(ctx, () => QueenView.over(ctx)); safe(ctx, () => GolemView.over(ctx)); safe(ctx, () => Feel.drawBits(ctx));
  { const PX = CFG.VIEW.worldPx, PY = PX * CFG.VIEW.tilt, F = RUBBLE.fly;   // 碎塊：不發光，1 格黑邊；落地停 stay 秒後分 3 階縮
    for (const c of Fx.chunks) {
      const k = c.land == null ? 1 : 1 - Math.floor(clamp((c.t - c.land - F.stay) / F.fade, 0, 0.99) * 3) / 3, n = Math.max(2, Math.round(c.n * k)), y = c.y - c.z / CFG.VIEW.tilt;
      ctx.fillStyle = INK; ctx.fillRect(c.x - (n / 2 + 1) / PX, y - (n / 2 + 1) / PY, (n + 2) / PX, (n + 2) / PY);
      ctx.fillStyle = c.color; ctx.fillRect(c.x - n / 2 / PX, y - n / 2 / PY, n / PX, n / PY);
    }
  }
  const PX = CFG.VIEW.worldPx, PY = PX * CFG.VIEW.tilt;
  for (const r of Fx.rings) safe(ctx, () => { const k = 1 - r.life / r.max; pxRing(ctx, r.x, r.y, lerp(r.r0, r.r1, 1 - (1 - k) * (1 - k)), 1 - k, r.color, clamp(Math.round(r.wd * 0.55), 1, 4), (r.r1 * 7) | 0, { k: r }); });
  // 碎片：方塊，邊長整數格（像從像素圖上掉下來的），亮→中→暗三階，不疊亮
  ctx.globalAlpha = 1;
  for (const p of Fx.parts) { const k = p.life / p.max, n = clamp(Math.round(p.size * PX * (0.35 + 0.65 * k)), 1, 4); ctx.fillStyle = fxStep(p.color, k > 0.8 ? 3 : k > 0.4 ? 2 : 1); ctx.fillRect(p.x - n / PX / 2, p.y - n / PY / 2, n / PX, n / PY); }
  // 怪的揮擊：危險紅的刀光掃過去（範圍預兆已經畫過了）
  for (const a of Fx.arcs) safe(ctx, () => { const t = 1 - a.life / a.max, k = clamp(t / 0.35, 0, 1), dir = Math.cos(a.a) < 0 ? -1 : 1, st = a.a - dir * a.arc / 2; pxSwing(ctx, a.x, a.y, a.r, { start: st, cur: st + dir * a.arc * (1 - (1 - k) * (1 - k)), fade: clamp((1 - t) / 0.65, 0, 1) }, a.r * 0.26, 'danger', { echo: 1, k: a }); });
  for (const b of Fx.bolts) safe(ctx, () => pxBolt(ctx, b));
  for (const s of Fx.slashes) safe(ctx, () => pxCut(ctx, s.x, s.y, s.a, s.len, 3.5, 'ash', s.life / s.max, { k: s }));
  PFX.draw(ctx, 'slash');
  for (const q of Fx.bursts) safe(ctx, () => drawBurst(ctx, q));
  for (const q of Fx.flares) safe(ctx, () => drawFlare(ctx, q));
  safe(ctx, () => WpnHits.draw(ctx)); safe(ctx, () => EliteFx.draw(ctx, true)); safe(ctx, () => TombFx.draw(ctx, true)); safe(ctx, () => TombView.draw(ctx, true));
  if (fightRoom() && W.boss && W.boss.hp > 0) safe(ctx, () => drawJetSpout(ctx, W.boss, viewPos(W.boss), false));
}
// 跳出的字：pop 秒內跳出（放大到 over 倍再縮回），再往上飛 rise（大字 riseBig），飛到 fadeAt 開始淡出
const NUM_ANIM = { pop: 0.12, over: 1.45, overCrit: 1.7, rise: 38, riseBig: 48, fadeAt: 0.55 };
const numH = n => (n.mate ? (n.fin || n.pop > 1 ? 15 : n.cr || n.big ? 13 : 10) : n.lg ? 24 : typeof n.v === 'string' ? 15 : n.top ? 42 : n.pop > 1 ? 32 : n.cd > 0 ? 32 : n.cd < 0 ? 15 : n.fl ? (n.cr ? 36 : 28) : n.cr ? (n.big ? 32 : 24) : n.big ? 24 : 15) / CFG.VIEW.worldPx;
// 收尾的數字排位置：最痛的先排，其他的找最近的空位（先往上）；不疊到別的收尾數字、自己、自己衝回來的路、自己頭上的字。排一次就不動，只跟著往上飄
const FIN_LAY = []; for (let y = -200; y <= 90; y += 10) for (let x = -200; x <= 200; x += 10) FIN_LAY.push([x, y, Math.hypot(x, y > 0 ? y * 1.8 : y)]); FIN_LAY.sort((a, b) => a[2] - b[2]);
function layFins(ctx, fins, me) {
  const G = 1 / CFG.VIEW.worldPx, T = CFG.VIEW.tilt, max = new Map(); for (const n of fins) if (n.tg && !(max.get(n.tg) && max.get(n.tg).v >= n.v)) max.set(n.tg, n);
  for (const n of fins) { n.top = !!n.tg && max.get(n.tg) === n; const k = String(n.v).length + (n.top ? 't' : ''); if (n.lay && n.lay.k !== k) n.lay = null; }
  const todo = fins.filter(n => !n.lay).sort((a, b) => (b.top || 0) - (a.top || 0) || b.v - a.v); if (!todo.length) return;
  const wall = [], box = (x, y, dx, dy, w, h) => ({ x: x + dx, y: y * T + dy, w, h });   // 中心、半寬、半高（高度照畫面算）
  if (me && !me.down) {
    const an = Fx.anims.find(a => a.s === me.slot && /^f/.test(a.key) && !/\.[pq]/.test(a.key)), n = an ? 6 : 0; for (let i = 0; i <= n; i++) { const k = n ? i / n : 0, x = me.x + (n ? (an.x - me.x) * k : 0), y = me.y + (n ? (an.y - me.y) * k : 0); const up = n ? 14 * Math.sin(k * Math.PI) : 0; wall.push(box(x, y, 0, (-22 - up / 2) * G, 17 * G, (27 + up / 2) * G)); }
    const nm = FinUI.names.find(q => q.s === me.slot); if (nm) wall.push(box(me.x, me.y, 0, -68 * G, (nm.tri ? 62 : 46) * G, 14 * G));
    for (const w of wall) { w.y -= 9 * G; w.h += 9 * G; }   // 數字從下面飄上來：剛跳出來的位置也不能碰到
  }
  const at = n => { const h = numH(n); ctx.font = `900 ${h}px ${GAME_FONT}`; return box(n.x, n.y0 - NUM_ANIM.riseBig, 0, 0, ctx.measureText(n.v).width / 2 + h / 8 + 3 * G, h * 0.42 + h / 8 + 2 * G); }, hit = (a, x, y, b) => Math.abs(a.x + x - b.x) < a.w + b.w && Math.abs(a.y + y - b.y) < a.h + b.h;
  for (const n of fins) if (n.lay) { const b = at(n); b.x += n.lay.dx; b.y += n.lay.dy; wall.push(b); }
  for (const n of todo) { const b = at(n), q = FIN_LAY.find(([x, y]) => !wall.some(w => hit(b, x, y, w))) || FIN_LAY[0]; n.lay = { dx: q[0], dy: q[1], k: String(n.v).length + (n.top ? 't' : '') }; b.x += q[0]; b.y += q[1]; wall.push(b); }
}
function drawNums(ctx) {
  const K = NUM_ANIM, me = playerBySlot(Net.mySlot), clearY = me ? Notice.clear() / CFG.VIEW.tilt : 0;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  // 字句（連擊打出去、搭箭、空門…）先畫、最多 15 格；傷害數字後畫；收尾的數字最後畫，永遠在最上層
  const isN = n => typeof n.v !== 'string', isF = n => !n.mate && (n.fin || n.pop > 1), fins = Fx.nums.filter(n => isF(n) && isN(n)), order = [...Fx.nums.filter(n => !isN(n)), ...Fx.nums.filter(n => n.mate), ...Fx.nums.filter(n => isN(n) && !isF(n) && !n.mate), ...fins], line = 30 / CFG.VIEW.worldPx / CFG.VIEW.tilt;
  layFins(ctx, fins, me);
  for (const n of order) {
    const q = n.s && playerBySlot(n.s); if (q) { n.x = q.x + 16; n.y0 = q.y - 40; }   // 回血的數字跟著人（衝刺中喝水，數字才不會留在怪身上）
    const t = n.max - n.life, x = clamp((t - K.pop) / (n.max - K.pop), 0, 1);
    const s = n.mate ? 1 : popScale(t, n.cr ? K.overCrit : K.over);
    let y = n.y0 - (n.big ? K.riseBig : n.up || K.rise) * (1 - (1 - x) * (1 - x));   // 往上飛、越飛越慢
    if (n.lay) y = n.y0 + n.lay.dy / CFG.VIEW.tilt - K.riseBig * (1 - (1 - x) * (1 - x));
    else if (clearY && Math.abs(n.x - me.x) < 40 && y < me.y && y > me.y - clearY) y = me.y - clearY;   // 自己頭上的字讓到「誰 −幾」上面
    let al = x < K.fadeAt ? 1 : 1 - (x - K.fadeAt) / (1 - K.fadeAt);
    if (isN(n) && !isF(n)) for (const f of fins) if (Math.abs(f.x - n.x) < 40 && Math.abs(f.y0 - n.y0) < 60) {   // 收尾旁邊的一般數字：先跳的 0.1 秒淡掉，0.4 秒內後跳的讓到上面一行
      const ft = f.max - f.life; if (ft <= t) al *= clamp(1 - ft / 0.1, 0, 1); else if (n.over || ft - t < 0.4) { n.over = 1; y = Math.min(y, f.y0 + f.lay.dy / CFG.VIEW.tilt - K.riseBig * 0.5 - line); }
    }
    if (n.mate) al *= 0.55;   // 隊友打的：小、淡、不跳大，畫在自己的下面
    if (al <= 0) continue;
    ctx.globalAlpha = al;
    const num = typeof n.v !== 'string', fh = numH(n); ctx.font = `900 ${fh}px ${GAME_FONT}`;   // 15／24 格高，爆擊大一級 24／32（docs/畫面規範.md 第六節）
    const nx = n.x + (n.lay ? n.lay.dx : me && !me.down && n.s !== me.slot ? dodgeSelf(n, n.x, y, ctx.measureText(n.v).width / 2 * Math.max(1, s), fh / 2 / CFG.VIEW.tilt, me) : 0);
    ctx.save(); upright(ctx, nx, y); ctx.translate(nx, y); ctx.scale(s, s);
    if (num && n.top) { ctx.lineJoin = 'round'; const tw = ctx.measureText(n.v).width + fh / 2, gr = ctx.createLinearGradient(-tw / 2, 0, tw / 2, 0); [...n.tri].forEach((c, i) => { gr.addColorStop(i / 3, FIN_COLS[c].col); gr.addColorStop((i + 1) / 3, FIN_COLS[c].col); }); ctx.lineWidth = fh / 4 + 6 / CFG.VIEW.worldPx; ctx.strokeStyle = gr; ctx.strokeText(n.v, 0, 0); }   // 三色大招：外圈左到右三色
    else if (num && isF(n)) { ctx.lineJoin = 'round'; ctx.lineWidth = fh / 4 + 4 / CFG.VIEW.worldPx; ctx.strokeStyle = n.cd < 0 ? '#6e6860' : n.cd > 0 ? '#ffb02e' : n.fin ? FIN_COLS[n.fin].col : STATUS_C.poison; ctx.strokeText(n.v, 0, 0); }   // 收尾打的（滿層引爆的＝毒綠）：黑邊外再一圈 2 格串色
    ctx.lineWidth = typeof n.v === 'string' && !n.lg ? 4 / CFG.VIEW.worldPx : fh / 4; ctx.strokeStyle = '#0a0705'; ctx.strokeText(n.v, 0, 0); ctx.fillStyle = n.cd < 0 ? '#b8b4ac' : n.c; ctx.fillText(n.v, 0, 0);   // 字句（附近沒有光球…）只描 2px 黑邊
    ctx.restore();
  }
  ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic';
}

// ---------- 房間：門、裂牆、中間的東西、往下一層的洞 ----------
const OBJ_LOOK = {
  chest: { col: '#ffd84d', text: '寶箱', act: '按 E 打開寶箱' },
  cell: { col: '#d090ff', text: '加格台', act: '按 E 加強化格' },
  rest: { col: '#6bff8f', text: '休息', act: '按 E 休息' },
  shop: { col: '#4fd1ff', text: '商店', act: '按 E 逛商店' },
  relic: { col: '#ff8ad8', text: '遺物台', act: '按 E 拿遺物' },
  table: { col: '#ffd84d', text: '賭桌' }, altar: { col: '#ff8a3d', text: '祭壇' },   // 走近的說明：cellar_rooms.js
};
// 密室照獎勵換字（台座上浮的東西也跟著換：OBJ_ART.relic）
const SECRET_LOOK = { relic: OBJ_LOOK.relic, boost: { col: '#ff8ad8', text: '強化', act: '按 E 拿強化' }, card: { col: '#ff8ad8', text: '招式', act: '按 E 拿招式' } };
const noFire = room => room.kind === 'boss' && Run.boss === 'priest';   // 熄燈祭司的房間：會亮的只有能打的那四盞
const ROOM_FIRE = { elite: '#ff8a3d', boss: '#ff3d2a' };   // 精英、王房的火盆（角落＋入口兩邊）
function drawDoorDecor(ctx, room, d, dp, [lo, hi]) {   // [lo, hi]：通路在房間邊上的開口（passSpan）
  const art = DOOR_DECOR[room.kind]; if (!art) return;
  const [dx, dy] = DIRS[d], o = roomOrg(room);
  for (const s of [-1, 1]) {
    const off = s < 0 ? lo - 30 : hi + 30, x = dp.x - dx * 50 + (dy ? off : 0), y = dp.y - dy * 50 + (dx ? off : 0);
    if (!tileOpen(Math.floor((o.x + x) / MT), Math.floor((o.y + y) / MT))) continue;   // 開口旁邊是石頭就不擺
    glow(ctx, x, y - 10, OBJ_LIGHT[room.kind], 30, DOOR_GLOW[room.kind] + 0.06 * Math.sin(W.t * 4 + s));
    const fr = animF(4, 8, s > 0 ? 3 : 0);
    pxShadow(ctx, x, y, 20, 7); ctx.save(); upright(ctx, x, y); blit(ctx, spriteOf(`dd|${room.kind}|${s}|${fr}`, 40, g => art(g, s, fr / 4)), x, y); ctx.restore();
  }
}
// 自己站在哪個東西旁邊（RoomUI 也用：按 E 打開）
function nearObj(p) {
  const room = myRoom(), obj = room && ROOM_KINDS[room.kind].obj;
  return obj && p && !p.down && roomCalm(room) && (obj === 'table' ? tblNear(p, room) : dist(p, roomMid(room)) < CFG.RUN.objR) ? obj : null;   // 賭桌：自己那一桌前面
}
// 打架時的柵欄（畫面規範「打架時的柵欄」）：開打 rise 秒分 steps 階長出來（腳下土塊彈起），清完反過來沉下去，平常地上一排小洞；擋路範圍在模擬層，這裡只畫
//   南北向：骨頭柱 hH 格高、每 gapH 格一根、兩條橫肋骨、正中間頂小頭骨；東西向：斜俯視直排的高柱子會疊成一根，改矮骨樁 hV 格高、每 gapV 格一根
const FENCE = { rise: 0.25, steps: 3, hH: 14, gapH: 9, hV: 5, gapV: 12, look: [{ hi: '#94866f', lo: '#5e5344', tip: '#b8a88f' }, { hi: '#6e4a2e', lo: '#3f2a1a', tip: '#8a5e3a' }, { hi: '#7e828c', lo: '#454952', tip: '#b8903c', iron: 1 }] };   // look：每層（第 2 層蟲殼色）
const FENCE_ST = {};   // 房間 id → 開打／清完的時間：畫面自己記，只拿來演動畫
function fenceK(room) {
  const on = !roomCalm(room) && W.room === room.id, S = FENCE_ST[room.id] || (FENCE_ST[room.id] = { on, t: -99 });
  if (S.t > W.t + 1) { S.on = on; S.t = -99; }   // 上一局留下的（時間從 0 重算了）：不然沒在打的門口會豎著超高的柵欄
  if (S.on !== on) { S.on = on; S.t = W.t; }
  const k = Math.min(FENCE.steps, Math.ceil((W.t - S.t) / FENCE.rise * FENCE.steps)) / FENCE.steps;
  return on ? k : 1 - k;
}
// 柱子的位置（世界座標）：南北向沿 x 排、東西向沿 y 排（換成螢幕上一樣的格數）
function fenceSpots(dp, horiz, lo, hi) {
  const P = CFG.VIEW.worldPx, gap = horiz ? FENCE.gapH / P : FENCE.gapV / (P * CFG.VIEW.tilt), n = Math.max(1, Math.floor((hi - lo) / gap)), o = lo + (hi - lo - (n - 1) * gap) / 2;
  return Array.from({ length: n }, (_, i) => (horiz ? [dp.x + o + i * gap, dp.y] : [dp.x, dp.y + o + i * gap]));
}
function fenceHole(g) { const P = CFG.VIEW.worldPx, R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x / P, y / P, w / P, h / P); }; R(-3, -1, 6, 2, '#0a0705'); R(-2, -1, 4, 1, '#1a1410'); }
// 一個通路口的柵欄：推進 drawStanding 的排序（南北向整排一張圖、東西向一根一張）
function fenceItems(ctx, room, out) {
  if (!ROOM_KINDS[room.kind].fight) return;
  const k = fenceK(room); if (k <= 0) return;
  const fi = Run.floor % FLOOR_LOOK.length, look = FENCE.look[fi], P = CFG.VIEW.worldPx, st = Math.round(k * FENCE.steps), rising = FENCE_ST[room.id].on, pop = k < 1 ? (rising ? st * 2 : 0) : 0;
  for (const d of openDoors(room)) {
    const dp = doorPos(room, d), horiz = d === 'n' || d === 's', [lo, hi] = passSpan(room, d), at = fenceSpots(dp, horiz, lo, hi);   // 站著的東西用地圖座標（drawRoom 裡是房間座標）
    if (horiz) {
      const n = at.length, H = Math.round(FENCE.hH * k), half = n * FENCE.gapH / 2 + 8, cx = (at[0][0] + at[n - 1][0]) / 2;
      out.push([dp.y, () => {
        blit(ctx, spriteOf(`fsh|${n}`, half / P, g => { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect((-half + 8 + 2) / P, 1 / (P * CFG.VIEW.tilt), (n * FENCE.gapH) / P, 2 / (P * CFG.VIEW.tilt)); }, { flat: true, raw: true }), cx, dp.y);
        ctx.save(); upright(ctx, cx, dp.y);
        blit(ctx, spriteOf(`fH|${n}|${st}|${fi}|${pop}`, (half + 12) / (2 * P), g => {
          fenceRow(g, look, n, H, k >= 1, pop);
        }), cx, dp.y);
        ctx.restore();
      }]);
    } else {
      const H = Math.round(FENCE.hV * k);
      for (const [x, y] of at) out.push([y, () => {
        blit(ctx, spriteOf('fsv', 6, g => { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(-1 / P, 1 / (P * CFG.VIEW.tilt), 7 / P, 2 / (P * CFG.VIEW.tilt)); }, { flat: true, raw: true }), x, y);
        ctx.save(); upright(ctx, x, y); blit(ctx, spriteOf(`fV|${st}|${fi}|${pop}`, 12, g => fencePost(g, look, H, false, pop)), x, y); ctx.restore();
      }]);
    }
  }
}
function drawRoom(ctx, room, me) {
  if (!room) return;
  const mineHere = me && me.room === room.id;
  const calm = roomCalm(room);
  // 通路口：平常是開著的路（這間是什麼看門口的佈置）；打架時升起一排骨頭柵欄擋住（站著的東西，drawStanding 照前後排畫）
  for (const d of openDoors(room)) {
    const dp = doorAt(d), horiz = d === 'n' || d === 's', [lo, hi] = passSpan(room, d);
    drawDoorDecor(ctx, room, d, dp, [lo, hi]);
    if (ROOM_KINDS[room.kind].fight && fenceK(room) <= 0) for (const [x, y] of fenceSpots(dp, horiz, lo, hi)) blit(ctx, spriteOf(`fhole|${Run.floor % FLOOR_LOOK.length}`, 6, g => fenceHole(g)), x, y);   // 平常：地上一排小洞
  }
  // 裂牆：密室藏在後面。故意畫得不明顯：牆上一道細的深色裂痕，裡面偶爾透一下淡光，牆腳幾顆掉下來的碎石
  if (room.hidden && !room.revealed) {
    const cp = crackPos(room), o = roomOrg(room), horiz = room.hidden === 'n' || room.hidden === 's', [dx, dy] = DIRS[room.hidden];
    ctx.save(); ctx.translate(cp.x - o.x, cp.y - o.y);
    drawCrackArt(ctx, horiz, dx, dy, room.hidden === 'n', 0.02 + 0.5 * Math.pow(Math.max(0, Math.sin(W.t * 1.1)), 6));   // 偶爾閃一下
    ctx.restore();
  }
  // 房間中間的東西：畫成看得出是什麼的物件（寶箱、攤子、營火…），從走道看過去就知道隔壁是什麼；用過的變暗
  const obj = ROOM_KINDS[room.kind].obj;
  if (obj && calm) {
    const L = obj === 'relic' ? SECRET_LOOK[room.prize || 'relic'] : OBJ_LOOK[obj], used = objLeft(room, Net.mySlot) <= 0 && obj !== 'shop', mine = obj === 'table' ? tblSpot(room, Net.mySlot) : null, own = obj === 'table' || obj === 'altar', O0 = roomOrg(room), cx = mine ? mine.x - O0.x : A.w / 2, cy = mine ? mine.y - O0.y : A.h / 2;
    if (obj === 'altar') CellarRooms.altar(ctx, room, cx, cy, used); else if (!mine) drawRoomObj(ctx, room, obj, used, cx, cy);   // 賭桌跟人排前後：CellarRooms.stand
    // 自己在這間才寫字；走近了換成按鍵提示
    const near = mineHere && nearObj(me) && !RoomUI.on;
    if (mineHere && !near && !(mine && tblBet(room, Net.mySlot)) && !CellarRooms.burns.some(q => q.room === room.id)) onTop(c => { c.save(); upright(c, cx, cy - 92); c.globalAlpha = used ? 0.5 : 1; c.font = '900 15px ' + GAME_FONT; c.textAlign = 'center'; c.lineWidth = 4; c.strokeStyle = '#0a0705'; c.strokeText(L.text, cx, cy - 92); c.fillStyle = L.col; c.fillText(L.text, cx, cy - 92); c.restore(); });
    if (near && !own) keyPrompt(cx, cy - (obj === 'shop' ? 122 : 96), 'E', used ? ((Run.offers[Net.mySlot] || []).length ? '選獎勵' : '用過了（看牌組）') : L.act.replace('按 E ', ''));   // 用過了但還有獎勵沒選：按 E 會先跳獎勵
  }
  // 精英、王房：四個角落的火盆（精英橘火、王房紅火），從走道看過去就知道
  const fire = noFire(room) ? null : ROOM_FIRE[room.kind];
  if (fire && !room.stairs) for (const [fx, fy] of firesOf(room).concat(room.kind === 'elite' ? mouthFires(room) : [])) {
    glow(ctx, fx, fy - 26, room.kind === 'boss' ? '#d0342c' : '#f08a34', 62, 0.24 + 0.05 * Math.sin(W.t * 7 + fx)); pxShadow(ctx, fx, fy, 13, 8);
    ctx.save(); upright(ctx, fx, fy); ctx.translate(fx, fy); drawBrazier(ctx, fire); ctx.restore();
  }
  // 王房打完：中間的洞
  if (room.stairs) {
    const cx = A.w / 2, cy = A.h / 2; drawStairs(ctx, cx, cy);
    onTop(c => { c.save(); upright(c, cx, cy - 58); c.font = '900 15px ' + GAME_FONT; c.textAlign = 'center'; c.fillStyle = '#ffd84d'; c.fillText('走進洞裡：下一層', cx, cy - 58); c.restore(); });
  }
}

// 這個門的通路在房間邊上的開口（像素，以門的中線為 0）：[lo, hi]；通路的形狀不一定置中，照格子掃
function passSpan(room, d) {
  const o = roomOrg(room), dp = doorAt(d), [dx, dy] = DIRS[d], horiz = !dx;
  const ex = Math.floor((o.x + dp.x + dx * MT / 2) / MT), ey = Math.floor((o.y + dp.y + dy * MT / 2) / MT);   // 房間外面第一格
  let lo = 0, hi = 0;
  for (let k = -8; k <= 8; k++) if (horiz ? tileOpen(ex + k, ey) : tileOpen(ex, ey + k)) { const c = (horiz ? (ex + k) * MT - o.x - dp.x : (ey + k) * MT - o.y - dp.y); lo = Math.min(lo, c); hi = Math.max(hi, c + MT); }
  return hi > lo ? [lo, hi] : [-1.5 * MT, 1.5 * MT];
}
// 精英房：每個通路口兩邊各一個紅火盆（從隔壁看過來就知道）
const mouthFires = room => openDoors(room).flatMap(d => { const dp = doorAt(d), [lo, hi] = passSpan(room, d), [dx, dy] = DIRS[d], ix = -dx * 70, iy = -dy * 70;
  return dx ? [[dp.x + ix, dp.y + lo - 30], [dp.x + ix, dp.y + hi + 30]] : [[dp.x + lo - 30, dp.y + iy], [dp.x + hi + 30, dp.y + iy]]; });
// 鍵帽＋一句說明，例：[E] 打開寶箱
function keyPrompt(x, y, key, text) { onTop(ctx => keyPromptNow(ctx, x, y, key, text)); }
function keyPromptNow(ctx, x, y, key, text) {
  ctx.save(); upright(ctx, x, y);
  ctx.font = '900 15px ' + GAME_FONT; ctx.textBaseline = 'middle';
  const tw = ctx.measureText(text).width, kw = Math.max(26, ctx.measureText(key).width + 14), w = kw + 8 + tw + 18, x0 = x - w / 2;
  ctx.fillStyle = 'rgba(17,12,9,0.85)'; chamferRect(ctx, x0, y - 17, w, 34, 8); ctx.fill();
  ctx.fillStyle = '#2b231c'; ctx.beginPath(); ctx.roundRect(x0 + 6, y - 12, kw, 24, 4); ctx.fill();
  ctx.strokeStyle = '#9f7f63'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(key, x0 + 6 + kw / 2, y + 1);
  ctx.textAlign = 'left'; ctx.fillText(text, x0 + kw + 14, y + 1);
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center';
  ctx.restore();
}
// 斜角的框（跟 HTML 的 .plate 一樣的形狀）
function chamferRect(ctx, x, y, w, h, c) {
  ctx.beginPath(); ctx.moveTo(x + c, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h - c); ctx.lineTo(x + w - c, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + c); ctx.closePath();
}
// 石板（HTML 面板同一套）：上淺下深、上左亮下右暗的一圈，不用細金線框；top＝上緣一條顏色（自己的面板放玩家顏色）
function plate(ctx, x, y, w, h, top = null, c = 12) {
  const g = ctx.createLinearGradient(x, y, x, y + h); g.addColorStop(0, 'rgba(49,38,29,0.94)'); g.addColorStop(1, 'rgba(28,21,15,0.94)');
  ctx.fillStyle = g; chamferRect(ctx, x, y, w, h, c); ctx.fill();
  ctx.save(); chamferRect(ctx, x, y, w, h, c); ctx.clip(); ctx.lineWidth = 4;
  ctx.strokeStyle = '#4a3e32'; ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x, y + c); ctx.lineTo(x + c, y); ctx.lineTo(x + w, y); ctx.stroke();
  ctx.strokeStyle = '#16100c'; ctx.beginPath(); ctx.moveTo(x + w, y); ctx.lineTo(x + w, y + h - c); ctx.lineTo(x + w - c, y + h); ctx.lineTo(x, y + h); ctx.stroke();
  if (top) { ctx.fillStyle = top; ctx.fillRect(x, y, w, 3); }
  ctx.restore();
}

// 腳下的連擊層數：存滿是一排實心的格子（一眼看得出還能存幾層）
function drawNextCards(ctx, me) {
  const nx = peekCards(me, previewN(me));
  const x0 = me.x + 26;
  let x = x0;
  if (hasRelic(me.slot, 'blind') && nx.length) { x += PriceFx.pip(ctx, me, x, me.y + 20) + 4; RmbFx.pip(ctx, me, x + 2, me.y + 24); return; }   // 蒙眼布：只有那顆頭骨
  nx.forEach((n, i) => {
    if (!n.card) return;
    const c = n.card, col = n.big ? '#ffd84d' : '#f3e6cc', sc = i ? 0.75 : 1;   // 名字骨白、不照形狀換色；加大的那張才金
    const im = cardArtImage(c), y = me.y + 20, aw = 36 * sc, ah = aw * ART_H / ART_W;
    ctx.font = `900 ${Math.round(13 * sc)}px ${SERIF_FONT}`;
    // 下一張會用掉連擊：牌名後面寫多打幾點
    // 甲擊：寫護甲會變成多少
    const plus = !i ? realDmg(c, me, true) - realDmg(c, me, false) : 0;
    const md = CARDS[c.id].mode, name = (md ? MODES[md].name + '・' : '') + cardName(c) + (plus ? ` +${plus}` : '') + (n.ld ? ' 快' : n.hv ? ' 重' : ''), w = aw + ctx.measureText(name).width + 12;
    const over = W.enemies.some(e => { const v = viewPos(e); return v.x > x - e.r && v.x < x + w + e.r && v.y > y - e.r * 2 && v.y < y + ah + 6 + e.r; });
    ctx.globalAlpha = (i ? 0.6 : 1) * (over ? 0.35 : 1);   // 蓋到怪就變淡，看得到底下的怪
    const fc = finColOf(c);   // 招式的顏色（finish.js）；基本牌照舊石板
    ctx.fillStyle = fc ? fc.body : 'rgba(43,35,28,0.92)'; chamferRect(ctx, x, y, w, ah + 6, 5); ctx.fill();
    ctx.strokeStyle = n.big ? col : fc ? fc.col : '#4a3e32'; ctx.lineWidth = n.big || fc ? 2.5 : 1.5; ctx.stroke();
    if (!i) FinUI.pips(ctx, me, c, x, y + ah + 6);
    if (im.complete) { ctx.imageSmoothingEnabled = false; ctx.drawImage(im, x + 3, y + 3, aw, ah); ctx.imageSmoothingEnabled = true; }
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = col; ctx.fillText(name, x + aw + 7, y + ah / 2 + 3);
    if (aaSpot(me.slot, c.u)) FinUI.aaChip(ctx, x + w / 2, y, AA_NAME[aaSpot(me.slot, c.u)]);
    ctx.textBaseline = 'alphabetic'; ctx.globalAlpha = 1;
    x += w + 4;
  });
  RmbFx.pip(ctx, me, x + 2, me.y + 24);

}

// ---------- 地圖（小地圖、大地圖共用）：走進去過的房間照地形畫成一片（走過的亮、打完的暗、正在打的紅），房間中間畫圖示，不寫字 ----------
const MAPC = { seen: '#4a3e32', done: '#3d3229', fight: '#5a2a2c', edge: '#9f7f63' };   // 去過＝亮石板＋銅色實線框（打完暗一階、正在打帶一點紅）
// 每間房管的格子：房間那格＋周圍半段空隙（通路分給離得近的那間）
const roomTiles = r => { const o = roomOrg(r), H2 = RN.hall / 2; return [Math.floor((o.x - H2) / MT), Math.floor((o.y - H2) / MT), Math.ceil((o.x + A.w + H2) / MT), Math.ceil((o.y + A.h + H2) / MT)]; };
const MAPMASK = {};   // 照解析度存（小地圖 1、大地圖 MAP_RES）
const MAP_RES = 4;
// 地圖上的地板：周圍 3×3 過半是地板才算，做兩次（房間邊緣一兩格的崩口、凸起在地圖上是雜訊，只留大形狀）
function mapGrid(T) {
  let g = new Uint8Array(T.W * T.H);
  for (let b = 0; b < T.H; b++) for (let a = 0; a < T.W; a++) g[b * T.W + a] = tileOpen(a + T.ox, b + T.oy) ? 1 : 0;
  for (let pass = 0; pass < 2; pass++) {
    const h = new Uint8Array(g.length);
    for (let b = 1; b < T.H - 1; b++) for (let a = 1; a < T.W - 1; a++) { let n = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) n += g[(b + y) * T.W + a + x]; h[b * T.W + a] = n >= 5 ? 1 : 0; }
    g = h;
  }
  return (i, j) => { const a = i - T.ox, b = j - T.oy; return a >= 0 && b >= 0 && a < T.W && b < T.H && !!g[b * T.W + a]; };
}
// 一格地形＝一點的圖（放大貼上去）；房間狀態變了才重畫
function mapMask(res = 1) {
  const T = terrain(), key = Run.floor + ':' + Run.rooms.map(r => (r.seen ? 2 : 0) + (roomDone(r, Net.mySlot) ? 4 : 0) + (r.revealed ? 8 : 0) + (r.id === W.room ? 16 : 0)).join(',');
  const C = MAPMASK[res] || (MAPMASK[res] = {});
  if (C.key === key && C.T === T) return C;
  const W0 = T.W + 2, H0 = T.H + 2, mapOpen = mapGrid(T), col = new Int16Array(W0 * H0).fill(-1), pal = [];
  for (const r of Run.rooms) {
    if (!r.seen) continue;   // 只畫自己走進去過的（隔壁的通路畫一半，看得出那邊有路）
    const c = r.id === W.room ? MAPC.fight : roomDone(r, Net.mySlot) ? MAPC.done : MAPC.seen, [i0, j0, i1, j1] = roomTiles(r);
    let n = pal.indexOf(c); if (n < 0) { n = pal.length; pal.push(c); }
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) if (mapOpen(i, j)) col[(j - T.oy + 1) * W0 + i - T.ox + 1] = n;
  }
  // 細一點的格子（res×res 點一格）：外角切掉一個三角、內角補一個三角，邊緣才不會一階一階很粗
  const FW = W0 * res, FH = H0 * res, F = new Int16Array(FW * FH).fill(-1), at = (i, j) => (i < 0 || j < 0 || i >= W0 || j >= H0 ? -1 : col[j * W0 + i]);
  const cut = res >= 3 ? [[0, 0], [1, 0], [0, 1]] : [];
  for (let j = 0; j < H0; j++) for (let i = 0; i < W0; i++) {
    const c = at(i, j);
    for (let b = 0; b < res; b++) for (let a = 0; a < res; a++) if (c >= 0) F[(j * res + b) * FW + i * res + a] = c;
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const sideX = at(i + dx, j), sideY = at(i, j + dy), corner = at(i + dx, j + dy);
      const put = v => { for (const [u, w] of cut) { const a = dx < 0 ? u : res - 1 - u, b = dy < 0 ? w : res - 1 - w; F[(j * res + b) * FW + i * res + a] = v; } };
      if (c >= 0 && sideX < 0 && sideY < 0) put(-1);                                   // 外角
      else if (c < 0 && sideX >= 0 && sideY >= 0 && corner >= 0) put(sideX);           // 內角
    }
  }
  const cv = document.createElement('canvas'); cv.width = FW; cv.height = FH;
  const ctx = cv.getContext('2d'), im = ctx.createImageData(FW, FH), d = im.data, rgb = h => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16)), P = pal.map(rgb), E = rgb(MAPC.edge);
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
    const q = y * FW + x, c = F[q];
    let px = c >= 0 ? P[c] : null;
    if (!px && ((x > 0 && F[q - 1] >= 0) || (x < FW - 1 && F[q + 1] >= 0) || (y > 0 && F[q - FW] >= 0) || (y < FH - 1 && F[q + FW] >= 0))) px = E;   // 外面一圈＝輪廓
    if (px) { d[q * 4] = px[0]; d[q * 4 + 1] = px[1]; d[q * 4 + 2] = px[2]; d[q * 4 + 3] = 255; }
  }
  ctx.putImageData(im, 0, 0);
  return Object.assign(C, { key, T, cv, res, open: mapOpen });
}
// 房間的圖示：12×12 的像素圖，一律單色線條（王血紅、精英火光，其他骨白）：小寫字母塗顏色、大寫塗暗槽、點是透明；外面自動加一圈 INK。沒有的種類不畫
const ICON_TINT = { boss: '#c8303a', elite: '#ff8a3d' };
const ROOM_ICON = {
  fight: ['g..........g', 'wg........gw', '.wg......gw.', '..wg....gw..', '...wg..gw...', '....wggw....', '....wggw....', '...yw..wy...', '..yyy..yyy..', '...bb..bb...', '..bb....bb..', '.bb......bb.'],
  elite: ['r..........r', 'rr........rr', '.rr.wwww.rr.', '..rwwwwwwr..', '..wwwwwwww..', '..wRRwwRRw..', '..wRrwwRrw..', '..wwwwwwww..', '...wwRRww...', '...wgwgwg...', '...gwgwgw...', '....gggg....'],
  chest: ['............', '............', '..BBBBBBBB..', '.BbbbbbbbbB.', '.BbbbbbbbbB.', '.YYYYyyYYYY.', '.BbbbYYbbbB.', '.BbbbbbbbbB.', '.BbbbbbbbbB.', '.YYYYYYYYYY.', '............', '............'],
  rest: ['.....o......', '....oo......', '....ool.o...', '...oollo....', '...olllo....', '..oollllo...', '..ollllloo..', '...ollllo...', '.bbB.oo.Bbb.', '..BbbbbbbB..', '.bB......Bb.', '............'],
  shop: ['............', 'ccwwccwwccww', 'CCwwCCwwCCww', '.b........b.', '.b..y.....b.', '.b.yYy..y..b', '.b..y..yYy.b', '.bBBBBBBBBb.', '.bbbbbbbbbb.', '.bBBBBBBBBb.', '.b........b.', '............'],
  cell: ['.....pp.....', '....pPpp....', '...pPpppp...', '...pPpppp...', '...pPpppp...', '....pPpp....', '.....pp.....', '...SsssS....', '..SssssssS..', '...SsssS....', '..SssssssS..', '............'],
  secret: ['....mmmm....', '...mmwmmm...', '...mwmmmm...', '...mmmmmM...', '....mMMm....', '.....ss.....', '....SssS....', '...SssssS...', '..SssssssS..', '..SSSSSSSS..', '............', '............'],
  table: ['............', '...wwwwww...', '..wwwwwwww..', '..wRRwwRRw..', '..wRRwwRRw..', '..wwwRRwww..', '...wwwwww...', '...wRwwRw...', '............', 'yyyyyyyyyyyy', '.y........y.', '.y........y.'],
  altar: ['.....o......', '....oo......', '....ooo.o...', '...oooooo...', '...ooRooo...', '...oRRRoo...', '....oRoo....', '............', 'ssssssssssss', '..SsssssSs..', '...ssssss...', '..ssssssss..'],
  boss: ['............', '............', 'y....y....y.', 'yy..yyy..yy.', 'yyy.yry.yyy.', 'yyyyyyyyyyy.', 'yyyyyyyyyyy.', 'YyYcYyYrYyY.', 'YYYYYYYYYYY.', '............', '............', '............'],
};
// 像素圖先畫成一張小圖（外面一圈描邊），之後放大貼上
const ICON_CV = {};
function iconCanvas(kind) {
  if (ICON_CV[kind]) return ICON_CV[kind];
  const P = ROOM_ICON[kind], h = P.length, w = P[0].length, cv = document.createElement('canvas'), ctx = cv.getContext('2d');
  cv.width = w + 2; cv.height = h + 2;
  const on = (i, j) => j >= 0 && j < h && i >= 0 && i < w && P[j][i] !== '.';
  ctx.fillStyle = INK;
  for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) if (!on(i, j) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => on(i + a, j + b))) ctx.fillRect(i + 1, j + 1, 1, 1);
  const col = ICON_TINT[kind] || '#f3e6cc';
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (on(i, j)) { const ch = P[j][i]; ctx.fillStyle = ch === ch.toUpperCase() ? '#2b231c' : col; ctx.fillRect(i + 1, j + 1, 1, 1); }
  return (ICON_CV[kind] = cv);
}
// 畫圖示（s＝大約半徑，放大成整數倍才不糊）
function drawIcon(ctx, kind, x, y, s, alpha = 1) {
  const cv = iconCanvas(kind), k = Math.max(1, Math.round(s / 5)), w = cv.width * k, h = cv.height * k;   // 地圖上 s≈10 → 一個像素 2 點（跟世界一樣）
  ctx.save(); ctx.globalAlpha = alpha; ctx.imageSmoothingEnabled = false;
  ctx.drawImage(cv, Math.round(x - w / 2), Math.round(y - h / 2), w, h);
  ctx.restore();
}
// 一個房間的圖示：打完的淡掉；戰鬥房打完就不畫
function drawRoomIcon(ctx, r, x, y, s) {
  const done = roomDone(r, Net.mySlot);
  if (!ROOM_ICON[r.kind] || (done && ROOM_KINDS[r.kind].fight && r.kind !== 'boss')) return;
  drawIcon(ctx, r.kind, x, y, s, ctx.globalAlpha * (done ? 0.4 : r.seen ? 1 : 0.55));
}
// 知道、還沒進去的房間：暗底虛線框（走進去之後才照地形畫成一片）
function drawUnknownRooms(ctx, toMap, dash) {
  ctx.save(); ctx.setLineDash(dash); ctx.lineWidth = 2; ctx.strokeStyle = '#6e5b4a'; ctx.fillStyle = 'rgba(22,16,12,0.85)';
  for (const r of Run.rooms) if (r.known && !r.seen && !secretHidden(r)) { const o = roomOrg(r), p = toMap(o.x, o.y), q = toMap(o.x + A.w, o.y + A.h); ctx.fillRect(p.x, p.y, q.x - p.x, q.y - p.y); ctx.strokeRect(p.x, p.y, q.x - p.x, q.y - p.y); }
  ctx.restore();
}
const mapRooms = () => Run.rooms.filter(r => r.known && !secretHidden(r));
// 地圖上的人：每個人自己的顏色（跟角色的泛光同色），自己多一圈
function drawMapPeople(ctx, toMap, s, label) {
  for (const q of W.players) {
    if (q.gone || q.room == null) continue;
    const { x, y } = toMap(q.x, q.y), mine = q.slot === Net.mySlot;
    ctx.fillStyle = q.color; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, mine ? s * 1.1 : s * 0.85, 0, 7); ctx.fill(); ctx.stroke();
    if (mine) { ctx.save(); ctx.globalAlpha *= 0.5 + 0.4 * Math.sin(performance.now() / 200); ctx.strokeStyle = q.color; ctx.beginPath(); ctx.arc(x, y, s * 2, 0, 7); ctx.stroke(); ctx.restore(); }
    if (mine && label) { ctx.font = '900 13px ' + GAME_FONT; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.strokeText('你', x + s * 2 + 4, y); ctx.fillStyle = '#f3e6cc'; ctx.fillText('你', x + s * 2 + 4, y); }
  }
}
const MINI = { size: 210, s: 1.5, pad: 8 };   // s：一格地形畫幾點（大約看得到自己周圍 3×3 間）
function drawMinimap(ctx, x0, y0) {
  const { size, s, pad } = MINI, here = myRoom() || Run.rooms[0], me = playerBySlot(Net.mySlot);
  if (!here) return 0;
  const ox = x0 - size, M = mapMask(), T = M.T, c = me && me.room === here.id ? me : roomMid(here), cx = ox + size / 2, cy = y0 + size / 2;
  const toMap = (x, y) => ({ x: cx + (x / MT - (c.x / MT)) * s, y: cy + (y / MT - (c.y / MT)) * s });
  plate(ctx, ox - 6, y0 - 6, size + 12, size + 12, null, 10);
  ctx.save(); ctx.beginPath(); ctx.rect(ox + pad, y0 + pad, size - pad * 2, size - pad * 2); ctx.clip();
  ctx.fillStyle = '#0d0a07'; ctx.fillRect(ox, y0, size, size);
  drawUnknownRooms(ctx, toMap, [3, 3]);
  ctx.imageSmoothingEnabled = false;
  const at = toMap((T.ox - 1) * MT, (T.oy - 1) * MT); ctx.drawImage(M.cv, at.x, at.y, M.cv.width * s, M.cv.height * s);
  ctx.imageSmoothingEnabled = true;
  for (const r of mapRooms()) { const m = roomMid(r), p = toMap(m.x, m.y); drawRoomIcon(ctx, r, p.x, p.y, 8); }
  drawMapPeople(ctx, toMap, 3);
  ctx.restore();
  ctx.textBaseline = 'middle';
  return size;
}
// 大地圖（牌組面板裡按 M）：整層知道的部分；view＝{ i0, j0, k } 左上角的格子、一格幾點
function drawBigMap(cv, view) {
  const ctx = cv.getContext('2d'), M = mapMask(MAP_RES), T = M.T, d = cv.width / parseFloat(cv.style.width), { i0, j0, k } = view;
  ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
  const toMap = (x, y) => ({ x: (x / MT - i0) * k, y: (y / MT - j0) * k });
  drawUnknownRooms(ctx, toMap, [6, 5]);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(M.cv, (T.ox - 1 - i0) * k, (T.oy - 1 - j0) * k, M.cv.width * k / M.res, M.cv.height * k / M.res);
  const H = view.hover != null && Run.rooms[view.hover], can = H && view.go.includes(H.id);
  if (H && can) {   // 滑鼠指著能去的那間：那間的地板發亮
    const [a, b, c, d] = roomTiles(H);
    ctx.fillStyle = '#f3e6cc'; ctx.globalAlpha = 0.25; ctx.beginPath();   // 一個路徑一次填（一格一格填會有接縫）
    for (let j = b; j < d; j++) for (let i = a; i < c; i++) if (M.open(i, j)) ctx.rect((i - i0) * k, (j - j0) * k, k + 0.5, k + 0.5);
    ctx.fill(); ctx.globalAlpha = 1;
  }
  ctx.imageSmoothingEnabled = true;
  for (const r of mapRooms()) { const m = roomMid(r), p = toMap(m.x, m.y); drawRoomIcon(ctx, r, p.x, p.y, 10); }
  // 能過去的房間一對腳印（有圖示的畫在圖示下面）；指著的那間一塊小牌：點一下過去，或不能去的原因
  const icon = r => ROOM_ICON[r.kind] && !(roomDone(r, Net.mySlot) && ROOM_KINDS[r.kind].fight && r.kind !== 'boss');
  for (const id of view.go) { const r = Run.rooms[id], m = roomMid(r), p = toMap(m.x, m.y); drawStep(ctx, p.x, p.y + (icon(r) ? 28 : 0), 2); }
  drawMapPeople(ctx, toMap, 5, true);
  if (H) {
    const m = roomMid(H), p = toMap(m.x, m.y);
    if (!can) mapEdge(ctx, H, M, toMap, k, i0, j0);
    mapTag(ctx, p.x, p.y + (H.seen ? 56 : 34), can ? '點一下過去' : H.id === (myRoom() || {}).id ? '你在這裡' : H.seen ? '還沒打完，進不去' : '沒去過：要走進門', can, cv.width / d, cv.height / d);
  }
}
// 不能去的那間：框變亮。沒去過的是虛線框，去過的沿著地板的邊
function mapEdge(ctx, r, M, toMap, k, i0, j0) {
  ctx.save(); ctx.strokeStyle = '#cbbeb3'; ctx.lineWidth = 2;
  if (!r.seen) { const o = roomOrg(r), p = toMap(o.x, o.y), q = toMap(o.x + A.w, o.y + A.h); ctx.setLineDash([6, 5]); ctx.strokeRect(p.x, p.y, q.x - p.x, q.y - p.y); }
  else {
    const [a, b, c, d] = roomTiles(r), on = (i, j) => i >= a && i < c && j >= b && j < d && M.open(i, j); ctx.beginPath();
    for (let j = b; j < d; j++) for (let i = a; i < c; i++) if (on(i, j)) for (const [dx, dy, x0, y0, x1, y1] of [[-1, 0, 0, 0, 0, 1], [1, 0, 1, 0, 1, 1], [0, -1, 0, 0, 1, 0], [0, 1, 0, 1, 1, 1]]) if (!M.open(i + dx, j + dy)) { ctx.moveTo((i - i0 + x0) * k, (j - j0 + y0) * k); ctx.lineTo((i - i0 + x1) * k, (j - j0 + y1) * k); }
    ctx.stroke();
  }
  ctx.restore();
}

// ---------- HUD ----------
// 王、精英的血條：剛扣掉的那段先留骨白再退；half＝刻一條線的位置（王一半發狂）
const HP_TRAIL = { key: '', v: 1, trail: 1, hold: 0, t: 0 };
// 上方中間血條的寬：一律置中，視窗窄就縮到外框（16）離左上角色面板（左緣 safeX、寬 320）8
const topBarW = (w, max, part) => Math.max(320, Math.min(max, w * part, 2 * (w / 2 - safeX() - 320 - 24)));
function hpBar(ctx, w, name, hp, max, bw, key, col, armor, half) {
  const H = HP_TRAIL, now = performance.now() / 1000, dt = Math.min(0.1, now - (H.t || now)), k = clamp(hp / max, 0, 1); H.t = now;
  if (H.key !== key) Object.assign(H, { key, v: k, trail: k, hold: 0 });
  if (k < H.v) H.hold = 0.45;
  H.v = k;
  if (H.hold > 0) H.hold -= dt; else H.trail -= dt * 0.5;
  H.trail = Math.max(H.trail, k);
  const bx = (w - bw) / 2, by = safeY() + 24;
  plate(ctx, bx - 16, by - 24, bw + 32, half ? 58 : 54, null, 12);   // 王多一條暈條
  ctx.fillStyle = '#16100c'; ctx.fillRect(bx, by + 4, bw, 14);
  ctx.fillStyle = '#f3e6cc'; ctx.fillRect(bx, by + 4, bw * H.trail, 14);
  ctx.fillStyle = col; ctx.fillRect(bx, by + 4, bw * k, 14);
  ctx.fillStyle = '#0d0a07'; for (const q of half || []) ctx.fillRect(bx + bw * q - 1, by + 4, 2, 14);
  if (armor > 0) { ctx.fillStyle = PLATE.barBg; ctx.fillRect(bx, by, bw, 5); plateBar(ctx, bx, by, bw, 5, armor / (max * CFG.ARMOR.part), 10, 3); }
  ctx.textAlign = 'left'; ctx.font = `900 17px ${SERIF_FONT}`; ctx.fillStyle = '#f3e6cc'; ctx.fillText(name, bx, by - (half ? 8 : 10));   // 精英多一條護甲條：名字往上 2
  ctx.textAlign = 'right'; ctx.font = '700 13px ' + GAME_FONT; ctx.fillStyle = '#9e9287'; ctx.fillText(`${Math.ceil(hp)} / ${max}`, bx + bw, by - 8);
}
// 自己被打：只有畫面四邊一圈紅，中間八成（寬、高）完全不染色，才不會蓋掉地上的紅色預兆
function drawHurtEdge(ctx, w, h, a) {
  const X = w * 0.1, Y = h * 0.1, c = k => `rgba(255,0,40,${k})`;
  for (const [x0, y0, x1, y1] of [[0, 0, X, 0], [w, 0, w - X, 0], [0, 0, 0, Y], [0, h, 0, h - Y]]) { const g = ctx.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, c(a)); g.addColorStop(0.35, c(a * 0.45)); g.addColorStop(1, c(0)); ctx.fillStyle = g; if (y0 === y1) ctx.fillRect(Math.min(x0, x1), 0, X, h); else ctx.fillRect(0, Math.min(y0, y1), w, Y); }
}
// 框底下有怪：那一塊變淡（0.2 秒），看得到後面。k 哪一塊、box 螢幕上的框
const FoeFade = {
  m: {}, low: 0.3, pad: 6,
  a(k, [x0, y0, x1, y1]) {
    const now = performance.now() / 1000, q = this.m[k] || (this.m[k] = { k: 0, t: now }), dt = Math.min(0.1, now - q.t), P = this.pad; q.t = now;
    const on = iFight() && W.enemies.some(e => { if (e.dead || e.spawnT > 0 || e.under) return false; const v = viewPos(e), s = R.toScreen(v.x, v.y), r = e.r * R.Z; return s.x + r > x0 - P && s.x - r < x1 + P && s.y > y0 - P && s.y - headUp(e) * R.Z < y1 + P; });
    q.k = clamp(q.k + (on ? dt : -dt) / 0.2, 0, 1); return lerp(1, this.low, q.k);
  },
};
// 右上小地圖：底下有自己、王、能用的東西、門口的時候變淡（0.2 秒），看得到後面
const MiniFade = {
  k: 0, t: 0, low: 0.22, pad: 26,
  spots(me) {
    const r = myRoom(), L = []; if (me && !me.down) L.push(viewPos(me)); if (iFight() && W.boss && W.boss.hp > 0 && !deep(W.boss)) { const v = viewPos(W.boss); for (const k of [-1.4, 0, 1.4]) L.push({ x: v.x + k * W.boss.r, y: v.y }); } if (!r || !roomCalm(r)) return L; const obj = ROOM_KINDS[r.kind].obj;
    if (obj) L.push(obj === 'table' ? tblSpot(r, Net.mySlot) || roomMid(r) : roomMid(r)); if (r.stairs) L.push(roomMid(r)); for (const d of openDoors(r)) L.push(doorPos(r, d)); return L;
  },
  // 東西站著：腳底往上 60 格也算；[x0, y0, x1, y1] 小地圖（含下面那行字）在螢幕上的框
  alpha(me, [x0, y0, x1, y1]) {
    const now = performance.now() / 1000, dt = Math.min(0.1, now - this.t), P = this.pad, up = 60 * R.pxs(); this.t = now;
    const on = this.spots(me).some(q => { const s = R.toScreen(q.x, q.y); return s.x > x0 - P && s.x < x1 + P && s.y > y0 && s.y - up < y1; });
    this.k = clamp(this.k + (on ? dt : -dt) / 0.2, 0, 1); return lerp(1, this.low, this.k);
  },
};
function drawHud(ctx, me) {
  const w = R.w, h = R.h, b = W.boss, SX = safeX(), SY = safeY();
  ctx.textBaseline = 'middle';
  if (Fx.hurtFlash > 0) drawHurtEdge(ctx, w, h, Math.min(0.5, Fx.hurtFlash * 1.5));
  // 上方中間：王戰是王的血條、精英房是精英的血條，其他是房間牌（這間是什麼・還剩什麼）
  if (iFight() && b && b.hp > 0 || W.result && W.result.win) {
    const BB = BOSSES[b ? b.kind : 'mother'] || BOSSES.mother;
    hpBar(ctx, w, BB.name + (b && deep(b) ? (isQueen(b) ? '・天上' : '・地下') : ''), b ? Math.max(0, b.hp) : 0, b ? b.maxhp : 1, topBarW(w, 680, 0.55), 'boss', b && b.phase > 2 ? '#ff8a3d' : UI_C.blood, 0, [BB.phase2, BB.phase3]); if (b) BossDaze.bar(ctx, w, topBarW(w, 680, 0.55), b);
    if (b) drawStatusIcons(ctx, Object.assign({}, b, { armor: 0 }), (w - topBarW(w, 680, 0.55)) / 2, SY + 64, 16, 8);   // 王身上的狀態：血條左下
  } else {
    const wv = myRoom(), T = wv && ROOM_KINDS[wv.kind], left = W.enemies.length + (W.pending ? W.pending.length : 0);
    const el = wv && W.room === wv.id && W.enemies.find(e => ENEMIES[e.type].elite && e.spawnT <= 0);
    if (el) hpBar(ctx, w, ENEMIES[el.type].name, el.hp, el.maxhp, topBarW(w, 520, 0.42), 'e' + el.id, el.open > 0 ? '#ff8a3d' : UI_C.blood, el.armor);   // 殼打開時變火光＝現在打最痛
    if (el) drawStatusIcons(ctx, Object.assign({}, el, { armor: 0 }), (w - topBarW(w, 520, 0.42)) / 2, SY + 60, 16, 8);
    else if (T) {
      const go = me && me.go, other = W.room != null && W.room !== wv.id && Run.rooms[W.room];
      const sub = go ? `${go.to === 'down' ? '往下一層' : '移動中'}… ${Math.max(0, go.t).toFixed(1)}` : !roomCalm(wv) ? (T.boss ? (W.boss ? '' : '王要來了…') : left ? `剩 ${left} 隻` : '') : wv.stairs ? '跳進中間的洞去下一層' : other ? `隊友在${ROOM_KINDS[other.kind].name}房打架` : Run.train ? '打不死，隨便試' : Run.hut ? (W.hutT > 0 ? `往下走… ${Math.max(0, hutWait() - W.hutT).toFixed(1)}` : '走到大門往下走') : '走進門去下一間';
      ctx.font = `900 20px ${SERIF_FONT}`; const tw = ctx.measureText(T.name).width; ctx.font = '700 15px ' + GAME_FONT; const sw = sub ? ctx.measureText('・' + sub).width : 0;
      const pw = tw + sw + 44, px = (w - pw) / 2;
      ctx.save(); ctx.globalAlpha *= FoeFade.a('room', [px, SY, px + pw, SY + 40]); plate(ctx, px, SY, pw, 40, null, 10);
      ctx.textAlign = 'left'; ctx.font = `900 20px ${SERIF_FONT}`; ctx.fillStyle = '#f3e6cc'; ctx.fillText(T.name, px + 22, SY + 21);
      if (sub) { ctx.font = '700 15px ' + GAME_FONT; ctx.fillStyle = '#ece0d6'; ctx.fillText('・' + sub, px + 22 + tw, SY + 21); }
      ctx.restore();
    }
  }
  // 右上：小地圖，下面一行第幾層・王・時間
  if (Run.train) drawTrainPanel(ctx);
  else if (!Run.hut) { ctx.save(); { const q = [w - SX - MINI.size - 12, SY, w - SX, SY + MINI.size + 40]; ctx.globalAlpha *= Math.min(MiniFade.alpha(me, q), FoeFade.a('mini', q)); } const mh = drawMinimap(ctx, w - SX - 6, SY + 6);
  ctx.font = '700 13px ' + GAME_FONT; ctx.textAlign = 'right'; ctx.fillStyle = '#9e9287';
  ctx.fillText(`第 ${Run.floor + 1}／${CFG.FLOORS.length} 層・王：${BOSSES[Run.boss].name}・${fmtTime(W.t)}`, w - SX, SY + 6 + mh + 22); if (me && !me.down) drawMapTip(ctx, w - SX, SY + 6 + mh + 34, mh + 12); ctx.restore(); }
  // 左上：自己的面板＋狀態列；隊友在下面一人一行（顏色點、職業名、細血條、小狀態圖示）
  let ty = SY + MY_PANEL_H + 8 + STATUS_S + 12; HudL.w = me ? statusList(me).length * (STATUS_S + 8) : 0;
  for (const p of W.players) {
    if (p === me) continue;
    const pr = roomOf(p), where = me && pr && p.room !== me.room ? `・在${ROOM_KINDS[pr.kind].name}` : '';
    const name = CHARS[p.char].name + (p.gone ? '・斷線' : p.down ? '・倒地' : '') + where;
    ctx.font = '700 13px ' + GAME_FONT; const bx = SX + 24 + ctx.measureText(name).width + 12, bw = 96, n = Math.min(statusList(p).length, 4);
    plate(ctx, SX, ty, bx + bw + (UltMeter.miniW(p) + PowerFx.miniW(p)) + (n ? n * 20 + 6 : 0) + 12 - SX, 30, null, 6); UltMeter.mini(ctx, p, bx + bw + 8, ty + 15); PowerFx.mini(ctx, p, bx + bw + 8 + UltMeter.miniW(p), ty + 15);
    ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(SX + 13, ty + 15, 5, 0, 7); ctx.fill();
    ctx.textAlign = 'left'; ctx.fillStyle = p.gone || p.down ? '#9e9287' : '#ece0d6'; ctx.fillText(name, SX + 24, ty + 15);
    ctx.fillStyle = '#16100c'; ctx.fillRect(bx, ty + 12, bw, 6);
    ctx.fillStyle = p.gone ? '#555' : '#3fbf5f'; ctx.fillRect(bx, ty + 12, bw * (p.gone ? 1 : clamp(p.hp / p.maxhp, 0, 1)), 6);
    drawStatusIcons(ctx, p, bx + bw + 8 + (UltMeter.miniW(p) + PowerFx.miniW(p)), ty + 7, 16, 4);
    ty += 36; HudL.w = Math.max(HudL.w, bx + bw + (UltMeter.miniW(p) + PowerFx.miniW(p)) + (n ? n * 20 + 6 : 0) + 12 - SX);
  }
  if (!me) return;
  drawMyPanel(ctx, me);
  HudL.y = ty; drawStatusIcons(ctx, me, SX + PowerFx.status(ctx, SX, SY + MY_PANEL_H + 8, STATUS_S), SY + MY_PANEL_H + 8, STATUS_S, 8);
  drawActionBar(ctx, me, w, h);
  drawHint(ctx, me, w); UnlockNote.draw(ctx, w); PowerFx.line(ctx, w, SY + 106); MateLine.draw(ctx, w, h - HUD_H() - 34);
  // 準星
  ctx.strokeStyle = '#f3e6cc'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(Input.mx, Input.my, 9, 0, 7);
  ctx.moveTo(Input.mx - 15, Input.my); ctx.lineTo(Input.mx - 5, Input.my); ctx.moveTo(Input.mx + 5, Input.my); ctx.lineTo(Input.mx + 15, Input.my); ctx.stroke();
  // 橫幅（升級、王出現、清完）：宋體骨白、兩邊各一條線、底下一行小字
  let by2 = h * 0.24;
  for (const bn of Fx.banners) {
    const a = clamp(bn.life * 2, 0, 1);
    ctx.globalAlpha = a; ctx.textAlign = 'center';
    const band = ctx.createLinearGradient(0, 0, w, 0); band.addColorStop(0, 'rgba(13,10,7,0)'); band.addColorStop(0.5, 'rgba(13,10,7,0.75)'); band.addColorStop(1, 'rgba(13,10,7,0)');
    ctx.fillStyle = band; ctx.fillRect(0, by2 - 34, w, bn.sub ? 82 : 62);
    ctx.font = `900 40px ${SERIF_FONT}`; const tw = ctx.measureText(bn.text).width;
    ctx.fillStyle = bn.line || '#f3e6cc'; ctx.fillRect(w / 2 - tw / 2 - 150, by2, 120, 2); ctx.fillRect(w / 2 + tw / 2 + 30, by2, 120, 2);
    ctx.fillStyle = '#f3e6cc'; ctx.fillText(bn.text, w / 2, by2 + 2);
    if (bn.sub) { ctx.font = '700 16px ' + GAME_FONT; ctx.fillStyle = '#ece0d6'; ctx.fillText(bn.sub, w / 2, by2 + 36); }
    by2 += 90;
  }
  ctx.globalAlpha = 1;
  if (me.down && W.mode === 'fight' && !(me.rising > W.t) && !UltFx.of(me.slot)) { ctx.font = '900 22px ' + GAME_FONT; ctx.textAlign = 'center'; ctx.fillStyle = '#ff8098'; ctx.fillText(W.players.length > 1 ? '你倒地了：隊友靠近就能救你起來' : '你倒地了', w / 2, h * 0.62); }
}

// 第一次碰到才教：一次一條，做到了（或看夠久了）就收掉，這台電腦之後不再出現
//   when：什麼時候該教；done：做到了就收（沒有就是看 dur 秒）；keys：[按鍵, 說明]，按鍵空白就只有字
const ST_HINT = (k, n, txt) => ({ id: 'st_' + k, when: () => W.enemies.some(e => e[k] > 0) || (W.boss && W.boss[k] > 0), dur: 5, keys: () => [['', `${n}：${txt()}・全隊共用`]] });
const HINTS = [
  { id: 'ult', when: me => ultFull(me) && ultCan(me), done: (s, me) => !ultFull(me), max: 9, keys: me => [['R', `大招集滿了：放${ultOf(me).name}・沒放會一直留著`]] },
  { id: 'lap', when: me => me.lcd > 0 && me.lcdWhy === 'lap', dur: 5, keys: () => [['', `打完一輪停 ${CFG.FINISH.lap} 秒，再從第一張開始`]] },
  { id: 'rmbcol', when: me => Hint.col === hintRoom(me) && roomCalm(myRoom()), dur: 9, keys: () => [['右鍵', '記住收尾的顏色，按一次用掉'], ...Object.keys(RMB_COL).map(c => ['', rmbWord(c, (playerBySlot(Net.mySlot) || {}).char).w, c])] },
  { id: 'shield', when: () => Notice.bumped, dur: 6, keys: me => { const c = deckOf(me.slot).find(x => CARDS[x.id].breakShield); return [['', `盾兵正面打不動：繞到側面打${c ? `，或用 ${CARDS[c.id].name} 打開` : ''}`]]; } },
  { id: 'gap', when: me => W.enemies.concat(W.boss || []).some(e => gapOf(e) && dist(e, me) < 500), dur: 6, keys: () => [['', '怪暈住或在喘，這時候打比較痛']] },
  { id: 'move', when: () => Run.floor === 0, done: s => s.moved > 0.6, max: 25, keys: () => [['WASD', '移動']] },
  { id: 'attack', when: () => Run.floor === 0, done: s => s.lmb, max: 25, keys: () => [['左鍵', '照牌組順序出招，按住連出'], ['Tab', '排順序']] },
  { id: 'skill', when: me => !roomCalm(myRoom()), done: s => s.rmb && s.dash, max: 12, keys: me => [['右鍵', CHARS[me.char].rmb.name], ['Space', '衝刺・無敵']] },
  { id: 'chain', when: me => me.chain > 0, dur: 6, keys: () => [['', '連擊：打中存一層，下一張沒連擊的牌一次打出・打空歸零']] },
  { id: 'orb', when: me => (W.orbs || []).some(o => o.rm === me.room), dur: 6, keys: () => [['', `光球：撿到回 ${CFG.CARD.orbHeal} 血・驅魔神官右鍵吸`]] },
  { id: 'tele', when: () => W.tele.length > 0, dur: 5, keys: () => [['', '地上變紅＝要打過來，快閃']] },
  { id: 'map', when: () => roomCalm(myRoom()) && Run.rooms.filter(r => r.seen).length >= 3, max: 10,   // 打開地圖就算學會（RoomUI.open 收掉）
    keys: () => [['M', '地圖：點走過的房間過去']] },
  // 力量：一段時間內的 buff（誰給的不寫在這：給隊友是技能的效果）
  { id: 'st_str', when: me => me.str > 0, dur: 5, keys: () => [['', `力量：每層每下 +${CFG.STATUS.str.per} 傷害，${CFG.STATUS.str.dur} 秒`]] },
  ST_HINT('vuln', '易傷', () => VULN_SAY),
  { id: 'popfull', when: () => W.enemies.some(e => PopFx.full(e)) || !!W.boss && PopFx.full(W.boss), dur: 6, keys: () => [['右鍵', `毒滿 ${CHARS.alch.rmb.full} 層的，引爆加倍`]] },
  ST_HINT('weak', '虛弱', () => `傷害 ×${CFG.STATUS.weak.mul}`),
  ST_HINT('poison', '中毒', () => '每秒扣層數的血'),
  ST_HINT('shock', '帶電', () => `受傷分 ${Math.round(CFG.STATUS.shock.share * 100)}% 給附近帶電的怪`),
  ST_HINT('chill', '冰冷', () => { const C = CFG.STATUS.chill; return `每層慢 ${Math.round(C.slow * 100)}%，${C.max} 層凍住 ${C.freeze} 秒・王只變慢`; }),
];
const hintRoom = me => `${Run.floor}:${me.room}`;
const Hint = {
  seen: (() => { try { return new Set(JSON.parse(localStorage.getItem('deckstrike.hints') || '[]')); } catch (e) { return new Set(); } })(),
  cur: null, s: null, last: 0, col: '',   // col：哪一間拿過收尾給右鍵的顏色（說明等那間清完才跳）
  finish(id) { this.seen.add(id); if (this.cur && this.cur.id === id) this.cur = null; try { localStorage.setItem('deckstrike.hints', JSON.stringify([...this.seen])); } catch (e) { } },
};
// 同一個位置、同一個樣子的一句話（沒有按鍵、不會自己收）
function drawLine(ctx, w, text) {
  ctx.font = '900 15px ' + GAME_FONT; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  const tw = ctx.measureText(text).width + 40, y = safeY() + 70;
  plate(ctx, (w - tw) / 2, y - 20, tw, 40, null, 9); ctx.textAlign = 'center'; ctx.fillStyle = '#ece0d6'; ctx.fillText(text, w / 2, y + 1);
}
// 提示排在左上自己的面板和右上小地圖中間（avail 寬）：一行放不下就換行，一段話自己就太長的從逗號、點的地方斷開。wid：一段要多寬
function hintRows(parts, wid, avail) {
  const cut = ([k, t, c]) => { if (wid([k, t, c]) <= avail) return [[k, t, c]]; const out = []; let s = ''; for (const q of t.split(/(?<=[，：・])/)) { if (s && wid([out.length ? '' : k, s + q, c]) > avail) { out.push([out.length ? '' : k, s, c]); s = ''; } s += q; } return [...out, [out.length ? '' : k, s, c]]; };
  const rows = []; let w = 0; for (const p of parts.flatMap(cut)) { const q = wid(p); if (!rows.length || w + q > avail) { rows.push([]); w = 0; } rows[rows.length - 1].push(p); w += q; } return rows;
}
function drawHint(ctx, me, w) {
  const now = performance.now() / 1000, dt = Math.min(0.1, now - (Hint.last || now)); Hint.last = now;
  if (rmbColOf(me)) Hint.col = hintRoom(me);
  if (RoomUI.on || W.mode !== 'fight' || me.down || Run.train || Run.hut || Net.away()) return;
  if (!Hint.cur) { Hint.cur = HINTS.find(h => !Hint.seen.has(h.id) && h.when(me)) || null; Hint.s = { t: 0, moved: 0, lmb: false, rmb: false, dash: false }; }
  const H = Hint.cur; if (!H) return;
  const s = Hint.s; s.t += dt;
  const mv = Input.move(); if (mv.mx || mv.my) s.moved += dt;
  if (Input.lmb) s.lmb = true;
  if (me.cd > 0) s.rmb = true;
  if (me.dashCd > 0) s.dash = true;
  if ((H.done && H.done(s, me)) || s.t > (H.dur || H.max)) { Hint.finish(H.id); return; }
  // 畫：上方房名下面一條，按鍵畫成鍵帽
  const parts = H.keys(me), a = clamp(Math.min(s.t * 4, ((H.dur || H.max) - s.t) * 2), 0, 1);
  ctx.font = '900 15px ' + GAME_FONT; ctx.textBaseline = 'middle';
  const kw = k => k ? Math.max(28, ctx.measureText(k).width + 14) : 0;
  const wid = ([k, x, c]) => (k ? kw(k) + 8 : 0) + (c ? 14 : 0) + ctx.measureText(x).width + 24, L = safeX() + 320 + 10, W1 = w - safeX() - MINI.size - 12 - 10 - L, rows = hintRows(parts, wid, W1 - 16), ws = rows.map(r => r.reduce((s, q) => s + wid(q), 0) + 16);
  const total = Math.max(...ws), X = clamp((w - total) / 2, L, Math.max(L, L + W1 - total)), Y = safeY() + 70;
  ctx.globalAlpha = a; Hint.box = [X, Y - 20, total, 40 + 30 * (rows.length - 1)]; plate(ctx, ...Hint.box, null, 9);
  rows.forEach((row, n) => { let x = X + (total - ws[n]) / 2 + 20; const y = Y + 30 * n; for (const [k, t, c] of row) {   // c 收尾的顏色：前面畫那色的尖角，字也用那色
    if (c) { ctx.save(); ctx.translate(x + 2, y); ctx.scale(0.5, 0.5); RmbFx.shape(ctx, c, 0, 1); ctx.restore(); x += 14; }
    if (k) { const kk = kw(k); ctx.fillStyle = '#2b231c'; ctx.fillRect(x, y - 13, kk, 26); ctx.strokeStyle = '#9f7f63'; ctx.lineWidth = 1.5; ctx.strokeRect(x + 0.75, y - 12.25, kk - 1.5, 24.5);
      ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(k, x + kk / 2, y + 1); x += kk + 8; }
    ctx.textAlign = 'left'; ctx.fillStyle = c ? FIN_COLS[c].col : '#ece0d6'; ctx.fillText(t, x, y + 1); x += ctx.measureText(t).width + 24;
  } });
  ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic';
}
// 四邊各留 5%（畫面規範「介面標準」6）：戰鬥畫面的面板、字都從這裡開始排
const safeX = () => Math.round(R.w * 0.05), safeY = () => Math.round(R.h * 0.05);
// HUD 的高度：鏡頭在房間下緣時多讓出這麼多，南邊的門和怪不會被擋住
const HUD_H = () => 146 + safeY();
// 左上：自己（上緣玩家顏色；頭像、職業名＋Lv、血條每 10% 一格、經驗細條、金幣、一行操作提示）；加成、弱化在下面的狀態列
const XP_C = '#f3e6cc', MY_PANEL_H = 96, HudL = { w: 0, y: 0 };   // HudL.y：隊友列畫到多低；HudL.w：左上角血條框下面（狀態圖示、隊友列）這一幀畫多寬，跳字要避開（unite_fx.js）
function drawMyPanel(ctx, me) {
  const x = safeX(), y = safeY(), C = CHARS[me.char];
  plate(ctx, x, y, 320, MY_PANEL_H, me.color, 14);
  ctx.fillStyle = '#211b16'; ctx.fillRect(x + 10, y + 10, 76, 76);
  drawBust(ctx, { color: me.color, char: me.char, r: 16 }, x + 10, y + 10, 76);
  ctx.lineWidth = 2; ctx.strokeStyle = '#16100c'; ctx.beginPath(); ctx.moveTo(x + 11, y + 86); ctx.lineTo(x + 11, y + 11); ctx.lineTo(x + 86, y + 11); ctx.stroke();   // 凹槽：上左暗、下右亮
  ctx.strokeStyle = '#4a3e32'; ctx.beginPath(); ctx.moveTo(x + 85, y + 11); ctx.lineTo(x + 85, y + 85); ctx.lineTo(x + 11, y + 85); ctx.stroke();
  const bx = x + 100, bw = 206;
  ctx.textAlign = 'left'; ctx.font = `900 17px ${SERIF_FONT}`; ctx.fillStyle = '#f3e6cc'; ctx.fillText(C.name, bx, y + 22);
  if (!Run.train && !Run.hut) { const nw = ctx.measureText(C.name).width; ctx.font = '700 13px ' + GAME_FONT; ctx.fillStyle = '#9e9287'; ctx.fillText(`Lv ${Run.lv + 1}`, bx + nw + 8, y + 22); }
  ctx.textAlign = 'right'; ctx.font = '700 14px ' + GAME_FONT; ctx.fillStyle = '#ece0d6'; ctx.fillText(`${Math.ceil(me.hp)} / ${me.maxhp}`, bx + bw, y + 22);
  const hy = y + 34, hh = 14, k = clamp(me.hp / me.maxhp, 0, 1);
  ctx.fillStyle = '#16100c'; ctx.fillRect(bx, hy, bw, hh);
  ctx.fillStyle = '#3fbf5f'; ctx.fillRect(bx, hy, bw * k, hh); ctx.fillStyle = '#8ff0a0'; ctx.fillRect(bx, hy, bw * k, 2); PriceFx.bar(ctx, me, bx, hy, bw, hh);
  ctx.fillStyle = '#16100c'; for (let i = 1; i < 10; i++) ctx.fillRect(bx + bw * i / 10 - 1, hy, 2, hh);
  ctx.textAlign = 'left'; ctx.font = '700 13px ' + GAME_FONT;
  if (Run.train) { if (!RoomUI.on) { ctx.fillStyle = '#9e9287'; ctx.fillText('E 換角色、拿牌', bx, y + 70); } return; }   // 訓練場：沒有等級、經驗、金幣
  if (Run.hut) { ctx.fillStyle = '#cbbeb3'; ctx.fillText(`${Save.lv(Lobby.myChar)} 級　${Save.left()} 魂`, bx, y + 70); return; }   // 小屋：角色幾級、有多少魂
  ctx.fillStyle = '#16100c'; ctx.fillRect(bx, hy + hh + 4, bw, 3);   // 經驗（全隊一條）：滿了升級
  ctx.fillStyle = XP_C; ctx.fillRect(bx, hy + hh + 4, bw * clamp(Run.xp / xpNeed(Run.lv), 0, 1), 3);
  ctx.textAlign = 'left'; ctx.font = '700 13px ' + GAME_FONT;
  ctx.fillStyle = '#ffd84d'; ctx.fillText(`◆ ${Run.gold[me.slot] || 0}`, bx, y + 68);
  const off = (Run.offers[me.slot] || []).length, calm = roomCalm(myRoom());
  if (off) { ctx.fillStyle = calm ? '#ffd84d' : '#9e9287'; ctx.fillText(calm ? `有 ${off} 個獎勵：按 Tab 選` : `有 ${off} 個獎勵：打完再選`, bx, y + 86); }
  else if (calm && !RoomUI.on) { ctx.fillStyle = '#9e9287'; ctx.fillText('Tab 牌組', bx, y + 86); }
}
// 小地圖下面：打完、有別間走過時，一塊石板寫 M 可以傳送。剛打完的 4 秒字是燭光金、框一閃一閃
const MapTip = { on: false, at: -9 };
function drawMapTip(ctx, x1, y, mw) {
  const room = myRoom(), on = !!room && roomCalm(room) && !RoomUI.on && Run.rooms.filter(r => r.seen).length >= 2, now = performance.now() / 1000;
  if (on !== MapTip.on) { MapTip.on = on; if (on && ROOM_KINDS[room.kind].fight) MapTip.at = now; }
  if (!on) return;
  const t = now - MapTip.at, hot = t < 4, x0 = x1 - mw, txt = '傳送到走過的房間';
  plate(ctx, x0, y, mw, 34, hot && Math.floor(t * 2.5) % 2 === 0 ? '#ffd84d' : null, 6);
  ctx.font = '700 14px ' + GAME_FONT; const tw = ctx.measureText(txt).width, kx = x0 + (mw - tw - 32) / 2;
  keyCap(ctx, kx + 12, y + 17, 'M'); ctx.font = '700 14px ' + GAME_FONT; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = hot ? '#ffd84d' : '#ece0d6'; ctx.fillText(txt, kx + 32, y + 18); ctx.textBaseline = 'alphabetic';
}
// 狀態列：每種加成、弱化一個像素圖示（圖示照狀態的顏色，底一律石板），右下角疊幾層、有時間的底下一條倒數；新狀態加一列就好
//   n：層數（沒有就只看時間）；t：剩幾秒（沒有就不畫倒數）；px：8×8 圖示
const STATUS_S = 24;
const STATUS_HUD = {   // n 層數、t 剩幾秒、T 倒數條的總長（沒寫＝這次上狀態時的秒數）
  // 打完一輪的層數（排最前面、沒有倒數條）：紅層＝雙箭頭（這間房喘變短），黃層＝爆開的星（存給下一次黃的一組）
  str: { n: p => p.str, t: p => p.strT, T: () => CFG.STATUS.str.dur, px: ['...XX...', '..XXXX..', '.XXXXXX.', 'XXXXXXXX', '..XXXX..', '..XXXX..', '..XXXX..', '..XXXX..'] },
  armor: { n: p => Math.ceil(p.armor || 0), px: ['.XXXXXX.', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', '.XXXXXX.', '.XXXXXX.', '..XXXX..', '...XX...'] },
  vuln: { t: p => p.vuln, px: ['.XXX.XX.', 'XXXX.XXX', 'XXX.XXXX', 'XXXX.XXX', '.XX.XXX.', '.XXX.XX.', '..X.XX..', '...XX...'] },
  weak: { t: p => p.weak, px: ['..XXXX..', '..XXXX..', '..XXXX..', '..XXXX..', 'XXXXXXXX', '.XXXXXX.', '..XXXX..', '...XX...'] },
  poison: { n: p => p.poison, px: ['...XX...', '...XX...', '..XXXX..', '.XXXXXX.', '.XXXXXX.', 'XXXXXXXX', 'XXXXXXXX', '.XXXXXX.'] },
  chill: { n: p => p.chill, px: ['X..XX..X', '.X.XX.X.', '..XXXX..', 'XXXXXXXX', 'XXXXXXXX', '..XXXX..', '.X.XX.X.', 'X..XX..X'] },
  shock: { t: p => p.shock, px: ['....XXX.', '...XXX..', '..XXX...', '.XXXXXX.', '...XXX..', '..XXX...', '.XXX....', '.XX.....'] },
};
const STATUS_TMAX = {}, STATUS_ICON = {};   // 這次狀態的總時間（倒數條用，重新上狀態就刷新）；圖示快取
const statusList = p => Object.keys(STATUS_HUD).filter(k => { const S = STATUS_HUD[k]; return (S.n && S.n(p) || 0) > 0 || (S.t && S.t(p) || 0) > 0; });
function statusIcon(k) {
  if (STATUS_ICON[k]) return STATUS_ICON[k];
  const rows = STATUS_HUD[k].px, cv = newCv(rows[0].length, rows.length), g = cv.getContext('2d');
  g.fillStyle = STATUS_C[k]; rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === 'X') g.fillRect(x, y, 1, 1); }));
  return STATUS_ICON[k] = cv;
}
function drawStatusIcons(ctx, p, x, y, s, max) {
  const L = statusList(p), cut = L.length > max ? max - 1 : L.length;
  ctx.textBaseline = 'middle';
  L.slice(0, cut).forEach((k, i) => {
    const S = STATUS_HUD[k], x0 = x + i * (s + 4), n = S.n && S.n(p) || 0, t = S.t && S.t(p) || 0, key = (p.slot != null ? p.slot : 'e' + p.id) + k;
    plate(ctx, x0, y, s, s, null, 3); if (k === 'poison' && p.slot == null && PopFx.full(p)) { ctx.fillStyle = '#4a9a2a'; ctx.fillRect(x0 + 1, y + 1, s - 2, s - 2); ctx.lineWidth = 2; ctx.strokeStyle = '#f3e6cc'; ctx.strokeRect(x0, y, s, s); }   // 王、精英的毒滿了
    const is = s * 2 / 3;
    ctx.imageSmoothingEnabled = false; ctx.drawImage(statusIcon(k), x0 + (s - is) / 2, y + (s - is) / 2, is, is); ctx.imageSmoothingEnabled = true;
    if (n > 0) { ctx.font = `900 12px ${GAME_FONT}`; ctx.textAlign = 'right'; ctx.lineWidth = 3; ctx.strokeStyle = '#0d0a07'; ctx.strokeText(n, x0 + s + 1, y + s - 3); ctx.fillStyle = '#f3e6cc'; ctx.fillText(n, x0 + s + 1, y + s - 3); }
    if (t > 0) {
      if (S.T) STATUS_TMAX[key] = S.T(); else if (!(STATUS_TMAX[key] >= t)) STATUS_TMAX[key] = t;   // 力量每次各自計時：t＝最早掉的那一次，掉了就接下一次
      ctx.fillStyle = '#16100c'; ctx.fillRect(x0, y + s + 1, s, 2); ctx.fillStyle = STATUS_C[k]; ctx.fillRect(x0, y + s + 1, s * t / STATUS_TMAX[key], 2);
    } else delete STATUS_TMAX[key];
  });
  if (cut < L.length) { const x0 = x + cut * (s + 4); plate(ctx, x0, y, s, s, null, 3); ctx.font = `900 12px ${GAME_FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = '#f3e6cc'; ctx.fillText(`+${L.length - cut}`, x0 + s / 2, y + s / 2 + 1); }
}
// 存起來的層數：畫在會用掉它的按鍵上方（連擊、搭箭給下一張牌；蓄右鍵、蓄爆給右鍵），打的時候看下方就看得到
const STACKS = [
  { tr: 'chain', at: 'card', n: p => p.chain, max: () => CFG.CARD.chainMax },
  { tr: 'nock', at: 'card', n: p => p.nock, max: () => CFG.CARD.nockMax },
  { tr: 'load', at: 'rmb', n: p => p.load, max: () => CFG.CARD.loadMax },
  { tr: 'prime', at: 'rmb', n: p => p.prime, max: () => CFG.CARD.primeMax },
];
function drawStacks(ctx, me, spots) {
  const row = {};
  ctx.textBaseline = 'middle'; ctx.font = '900 13px ' + GAME_FONT;
  for (const S of STACKS) {
    const n = S.n(me) || 0;
    if (!n) continue;
    const sp = spots[S.at], max = S.max(), col = TRAITS[S.tr].col, name = TRAITS[S.tr].name, pw = 12, g = 4;
    const lw = ctx.measureText(name).width, total = lw + 8 + max * (pw + g) - g, x0 = sp.x - total / 2, y = sp.y - (row[S.at] = (row[S.at] || 0) + 1) * 22 + 4;
    plate(ctx, x0 - 8, y - 10, total + 16, 20, null, 6);
    ctx.textAlign = 'left'; ctx.fillStyle = col; ctx.fillText(name, x0, y + 1);
    for (let i = 0; i < max; i++) { ctx.fillStyle = i < n ? col : 'rgba(255,255,255,0.12)'; chamferRect(ctx, x0 + lw + 8 + i * (pw + g), y - 4, pw, 8, 2); ctx.fill(); }
  }
}
// 中下：牌堆（第幾招）→ 現在這張（牌組小牌的樣子、框不照形狀換色）→ 右鍵、衝刺、水瓶三顆石板圓鈕，下面按鍵小標
function drawActionBar(ctx, me, w, h) {
  const cx = w / 2 - (UltMeter.show(me) && !Run.train ? 45 : 0) - (PowerFx.show(me) ? 41 : 0), kh = 124, y = h - safeY() - 146, ky = y + kh + 13;
  const blind = hasRelic(me.slot, 'blind'), nx = blind ? null : peekCards(me, 1)[0], top = (me.pile || [])[0];
  const px = cx - 170, py = y + 24, fade = (k, x0, x1, y0 = y) => { ctx.restore(); ctx.save(); ctx.globalAlpha *= FoeFade.a(k, [x0, y0, x1, ky + 12]); };   // 這一塊底下有怪就淡
  ctx.save(); fade('deck', px, px + 64);
  for (let i = 2; i >= 0; i--) plate(ctx, px + i * 3, py - i * 3, 58, 86, null, 7);   // 牌背疊起來
  ctx.strokeStyle = '#4a3e32'; ctx.lineWidth = 1; chamferRect(ctx, px + 8, py + 8, 42, 70, 5); ctx.stroke();
  const N = top ? top.n : deckOf(me.slot).length, at = top ? top.i + 1 : 0;   // 這一輪的第幾招（照自己排的順序）
  if (blind) PriceFx.deck(ctx, px, py);   // 蒙眼布（遺物）：整疊綁起來
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; if (!blind) { ctx.font = '900 22px ' + GAME_FONT; ctx.fillStyle = '#f3e6cc'; ctx.fillText(at ? `${at}/${N}` : '—', px + 29, py + 36);
  ctx.font = '700 12px ' + GAME_FONT; ctx.fillStyle = '#9e9287'; ctx.fillText(me.lcd > 0 && me.lcdWhy === 'lap' ? '從頭來' : '第幾招', px + 29, py + 62); }
  const kx = cx - 98, kw = 116; fade('card', kx, kx + kw);
  plate(ctx, kx, y, kw, kh, null, 9);
  if (nx && nx.card) {
    const c = nx.card;
    if (nx.big) { ctx.strokeStyle = '#ffd84d'; ctx.lineWidth = 3; chamferRect(ctx, kx + 1.5, y + 1.5, kw - 3, kh - 3, 8); ctx.stroke(); }
    const dm = String(realDmg(c, me, true)); ctx.font = '900 13px ' + GAME_FONT; const dw = ctx.measureText(dm).width + 10;
    ctx.fillStyle = '#f3e6cc'; ctx.fillRect(kx + 8, y + 6, dw, 17); ctx.fillStyle = '#0d0a07'; ctx.textAlign = 'left'; ctx.fillText(dm, kx + 13, y + 15);
    const im = cardArtImage(c), aw = kw - 20, ah = aw * ART_H / ART_W, ay = y + 27;
    ctx.fillStyle = '#16100c'; ctx.fillRect(kx + 8, ay - 2, aw + 4, ah + 4);
    if (im.complete) { ctx.imageSmoothingEnabled = false; ctx.drawImage(im, kx + 10, ay, aw, ah); ctx.imageSmoothingEnabled = true; }
    ctx.textAlign = 'center'; ctx.font = `900 15px ${SERIF_FONT}`; ctx.fillStyle = nx.big ? '#ffd84d' : '#f3e6cc';
    ctx.fillText(cardName(c) + (nx.big ? '！' : ''), kx + kw / 2, ay + ah + 13);
    if (me.guardNext) { ctx.font = '900 13px ' + GAME_FONT; ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.strokeText('＋格擋', kx + kw / 2, y - 10); ctx.fillStyle = TRAITS.parry.col; ctx.fillText('＋格擋', kx + kw / 2, y - 10); }   // 反擊架式
  }
  if (blind) PriceFx.card(ctx, me, kx, y, kw, kh);
  if (me.lcd > 0) drawWait(ctx, me, kx, y, kw, kh);   // 要等：蓋暗（notice_fx.js）
  keyCap(ctx, kx + kw / 2, ky, '左鍵');
  if (me.rollT > 0 && nx && nx.card && cardDef(nx.card).shot) { ctx.textAlign = 'center'; ctx.font = '900 13px ' + GAME_FONT; ctx.fillStyle = UP_COL; ctx.fillText(`滾完的箭：變粗、推開 ${me.rollT.toFixed(1)}`, kx + kw / 2, y - 12); }
  // 石板圓鈕：冷卻蓋一塊暗的扇形＋秒數（不同時寫名字）
  const r = 34, by = y + 56;
  const disc = x => {
    ctx.fillStyle = '#2b231c'; ctx.beginPath(); ctx.arc(x, by, r, 0, 7); ctx.fill(); ctx.lineWidth = 3;
    ctx.strokeStyle = '#4a3e32'; ctx.beginPath(); ctx.arc(x, by, r - 1.5, Math.PI * 0.75, Math.PI * 1.75); ctx.stroke();
    ctx.strokeStyle = '#16100c'; ctx.beginPath(); ctx.arc(x, by, r - 1.5, -Math.PI * 0.25, Math.PI * 0.75); ctx.stroke();
  };
  const ab = (x, name, key, cd, max, rmb) => {
    disc(x); if (rmb) RmbFx.under(ctx, x, by, r); ctx.textAlign = 'center';
    if (cd > 0) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.beginPath(); ctx.moveTo(x, by); ctx.arc(x, by, r - 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(cd / max, 0, 1)); ctx.closePath(); ctx.fill();
      ctx.font = '900 16px ' + GAME_FONT; ctx.fillStyle = '#f3e6cc'; ctx.fillText(cd.toFixed(1), x, by + 1);
    } else { ctx.font = `900 14px ${SERIF_FONT}`; ctx.fillStyle = '#f3e6cc'; ctx.fillText(name, x, by + (rmb && RmbFx.col && !me.recast ? -4 : 1)); }
    if (rmb) RmbFx.over(ctx, x, by, r, me, max);
    keyCap(ctx, x, ky, key);
  };
  const rd = rmbDef(me), rc = me.recast; fade('rmb', cx + 34, cx + 106);
  if (rc) {   // 再按一次：金框，外圈是剩下的時間
    ab(cx + 70, rc.scoop ? (rc.boss ? '撬' : '拋出') : rc.x != null ? '衝回去' : '再滾', '右鍵', 0, 1, 1);
    ctx.strokeStyle = '#ffd84d'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx + 70, by, r + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(rc.t / (rc.x != null ? rd.back : rd.again), 0, 1)); ctx.stroke();
  } else ab(cx + 70, rd.name, '右鍵', me.cd, rd.cd, 1);
  fade('dash', cx + 124, cx + 196); ab(cx + 160, '衝刺', 'Space', me.dashCd, dashCdOf(me.slot));
  ctx.restore(); ctx.save();
  if (hasRelic(me.slot, 'seal')) FinUI.seals(ctx, me, cx + 70, by - r - 8);
  drawStacks(ctx, me, { card: { x: kx + kw / 2, y }, rmb: { x: cx + 70, y: by - 38 } });
  if (UltMeter.show(me)) { const x = cx + (Run.train ? 250 : 340); fade('ult', x - 36, x + 36); UltMeter.disc(ctx, me, x, by, ky); } if (PowerFx.show(me)) { const x = cx + (UltMeter.show(me) ? 422 : 332); fade('pow', x - 36, x + 36); PowerFx.disc(ctx, me, x, by, ky); }   // 大招：水瓶右邊（訓練場沒有水瓶，往左補）
  if (Run.train || Run.hut) { ctx.restore(); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; return; }   // 訓練場沒有紅水瓶
  // 紅水瓶：跟右鍵、衝刺同一種石板圓鈕；右下角骨白小數字牌是剩幾瓶；用完瓶子變空、整顆壓暗
  const pn = (Run.potions && Run.potions[me.slot]) || 0, qx = cx + 250; fade('pot', qx - 36, qx + 36);
  const lock = hasRelic(me.slot, 'cup');   // 嗜血杯：瓶子還在，壓暗一點、鐵鍊鎖住
  disc(qx); drawFlask(ctx, qx, by, 2, pn > 0);
  if (!pn || lock) { ctx.fillStyle = `rgba(0,0,0,${lock ? 0.25 : 0.55})`; ctx.beginPath(); ctx.arc(qx, by, r, 0, 7); ctx.fill(); }
  ctx.fillStyle = INK; ctx.fillRect(qx + r - 24, by + r - 20, 20, 16); ctx.fillStyle = '#f3e6cc'; ctx.fillRect(qx + r - 22, by + r - 18, 16, 12);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '900 12px ' + GAME_FONT; ctx.fillStyle = INK; ctx.fillText(pn, qx + r - 14, by + r - 11);
  if (lock) PriceFx.chains(ctx, qx, by, r);
  if (!pn || lock) { ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(qx + r - 24, by + r - 20, 20, 16); }   // 用完：數字牌也壓暗（不然是整顆最亮的）
  if (lock) ctx.globalAlpha *= 0.45; keyCap(ctx, qx, ky, 'Q'); ctx.restore();
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
}
function keyCap(ctx, x, y, key) {
  ctx.font = '700 12px ' + GAME_FONT; const kw = Math.max(24, ctx.measureText(key).width + 12);
  ctx.fillStyle = '#2b231c'; ctx.fillRect(x - kw / 2, y - 9, kw, 18); ctx.strokeStyle = '#9f7f63'; ctx.lineWidth = 1; ctx.strokeRect(x - kw / 2 + 0.5, y - 8.5, kw - 1, 17);
  ctx.fillStyle = '#ece0d6'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(key, x, y + 1);
}
// 選單後面的背景：慢慢飄的星星＋往遠處的地平線格子
// 選單背景：墓穴深處——兩邊火把的光、往上飄的灰塵、遠處的石磚地往前延伸
function drawMenuBg(ctx, t) {
  const w = R.w, h = R.h, hy = h * 0.66;
  ctx.fillStyle = '#0d0a07'; ctx.fillRect(0, 0, w, h);
  for (const [x, ph] of [[w * 0.12, 0], [w * 0.88, 1.7]]) {
    const k = 0.85 + 0.15 * Math.sin(t * 7 + ph) * Math.sin(t * 3.1 + ph), g = ctx.createRadialGradient(x, h * 0.42, 0, x, h * 0.42, h * 0.75 * k);
    g.addColorStop(0, 'rgba(255,160,70,0.22)'); g.addColorStop(1, 'rgba(255,120,40,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }
  ctx.strokeStyle = 'rgba(150,115,80,0.22)'; ctx.lineWidth = 1;
  for (let i = -20; i <= 20; i++) { ctx.beginPath(); ctx.moveTo(w / 2 + i * 40, hy); ctx.lineTo(w / 2 + i * 260, h); ctx.stroke(); }
  for (let i = 0; i < 12; i++) { const k = ((i + 0.5) / 12) ** 2, y = hy + (h - hy) * k; ctx.globalAlpha = k; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  ctx.globalAlpha = 1;
  // 灰塵：慢慢往上飄、左右晃
  for (const s of R.stars) { const y = (((s.y / A.h * h - t * 14 * s.d) % (h + 20)) + h + 20) % (h + 20) - 10, x = s.x / A.w * w + Math.sin(t * 0.8 + s.x) * 8; ctx.fillStyle = `rgba(255,214,160,${s.d * 0.45})`; ctx.fillRect(x, y, s.s, s.s); }
  const v = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.7); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.6)'); ctx.fillStyle = v; ctx.fillRect(0, 0, w, h);
}
const fmtTime = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
