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
  toScreen(x, y) { return { x: (x - this.camX) * this.Z + this.w / 2, y: (y - this.camY) * this.Z * CFG.VIEW.tilt + this.h / 2 }; },
  toWorld(sx, sy) { return { x: (sx - this.w / 2) / this.Z + this.camX, y: (sy - this.h / 2) / (this.Z * CFG.VIEW.tilt) + this.camY }; },
  eased(key, x, y, dt) {
    let e = this.ease.get(key);
    if (!e || Math.hypot(e.x - x, e.y - y) > 220) { e = { x, y }; this.ease.set(key, e); }
    const k = 1 - Math.exp(-18 * dt); e.x += (x - e.x) * k; e.y += (y - e.y) * k;
    return e;
  },
};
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
const viewPos = e => R.ease.get((e.type === 'boss' ? 'b' : 'e') + e.id) || e;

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
const END_HEX = { R: '#E5484D', B: '#4FA3FF', Y: '#FFC93D' };
// 接上的那一下（畫面規範第十節，只畫自己；單位：格）：腳下的環、噴的方塊、頭右上的連段數字、紅的追線和刀光拖尾、藍的衝刺殘影
const LINK_FX = {
  ring: { from: 2, to: 16, toFin: 28, wd: 2, wdBig: 3, life: 0.2 }, bits: { n: 6, size: 3, life: 0.25 },
  num: { dx: 22, head: 40, dy: 10, size: 20, sub: 13, pop: 1.5, popT: 0.12, fin: [1.8, 1.3], flash: 0.1, rise: 12, riseT: 0.4, drop: 6, dropT: 0.3, dim: '#9E9287' },
  red: { life: 0.12, trail: [[0.03, 0.5], [0.06, 0.25]] }, ghost: { alpha: [0.5, 0.3, 0.15], life: 0.25 }, shakeFin: 4,
};   // 骨牌接口色（畫面規範第二節）：戰鬥中跟接法有關的提示都用這三色
const STATUS_C = { lapR: END_HEX.R, lapY: END_HEX.Y, vuln: '#ffb14a', weak: '#7aa8ff', poison: '#8cff5a', chill: '#9ee6ff', shock: '#c8a6ff', str: '#ff5a5a', armor: '#ece1d8' };

// ---------- 特效 ----------
const Fx = {
  parts: [], chunks: [], ghosts: [], chainN: null, redLine: null, blueGo: null, rings: [], nums: [], banners: [], arcs: [], slashes: [], bolts: [], shake: 0, hurtFlash: 0,
  anims: [], flip: {},
  prep: {},   // 蓄力、架勢中的人：{ slot: { m 哪一種, t 過了幾秒 } }（出手的 act 事件收掉）
  // 房間收尾的動畫還要演多久（怪死掉的爆開、王倒下、「清完了」的大字）：演完才算這間結束，選牌畫面才跳出來
  endT: 0,
  settled() { return this.endT <= 0; },   // 出招的動畫：[{ s 誰, key 招式代號, a 方向, x, y 出手的位置, t, dir 這一刀往哪邊揮 }]（一個人可以同時有好幾個：主刀＋飛出去的刀光）
  reset() { this.parts = []; this.chunks = []; this.ghosts = []; this.chainN = this.redLine = this.blueGo = null; this.rings = []; this.nums = []; this.banners = []; this.arcs = []; this.slashes = []; this.bolts = []; this.anims = []; this.flip = {}; this.prep = {}; this.prepN = {}; this.shake = 0; this.hurtFlash = 0; this.endT = 0; },
  burst(x, y, n, color, sp, life, size) { for (let i = 0; i < n; i++) { const a = rand(0, 7), v = rand(sp * 0.3, sp); this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, size: rand(size * 0.5, size), color }); } },
  // 跳出的字（傷害、提示）：一律跳出放大 → 往上飛 → 淡出（drawNums）；life＝留多久
  num(o) { o.max = o.life; o.y0 = o.y; this.nums.push(o); },
  ring(x, y, r0, r1, life, color, wd = 4) { this.rings.push({ x, y, r0, r1, life, max: life, color, wd }); },
  // 障礙物碎掉：石色方塊往上噴、掉回地上停一下再一格一格縮掉（RUBBLE.fly）＋底座一圈灰塵
  smash(o) {
    const F = RUBBLE.fly, L = FLOOR_LOOK[Run.floor % FLOOR_LOOK.length], r0 = Math.max(...OBSTACLES[o.kind].foot.map(f => Math.hypot(f[0], f[1]) + f[2]));
    for (let i = 0; i < F.n; i++) { const a = rand(0, 7), v = rand(F.sp * 0.3, F.sp); this.chunks.push({ x: o.x + Math.cos(a) * r0 * 0.5, y: o.y + Math.sin(a) * r0 * 0.4, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, z: 10, vz: F.g * F.up, t: 0, n: Math.round(rand(F.size[0], F.size[1])), color: i % 2 ? L.face : L.rim }); }
    this.ring(o.x, o.y, r0, r0 * 1.6, 0.35, '#cdbb9c', 5); this.shake = Math.max(this.shake, 5);
  },
  // 被擋住的火花（子彈打到盾、直線招碰到石頭）
  block(x, y) { this.burst(x, y, 6, '#f8f3ef', 180, 0.22, 3); this.ring(x, y, 4, 22, 0.2, '#f8f3ef', 3); },
  // 刀打中：沿著揮的方向噴白色刀屑＋一道斜的閃光
  hitSpark(v, a, heavy, blocked) {
    const c = blocked ? '#c5b7aa' : heavy ? '#ffd2a0' : '#ffffff';
    for (let i = 0; i < (heavy ? 14 : 7); i++) { const q = a + rand(-0.7, 0.7), sp = rand(150, heavy ? 520 : 360); this.parts.push({ x: v.x, y: v.y, vx: Math.cos(q) * sp, vy: Math.sin(q) * sp, life: 0.22, max: 0.22, size: rand(2, heavy ? 5 : 3.5), color: c }); }
    this.slashes.push({ x: v.x, y: v.y, a: a + Math.PI / 2 + rand(-0.4, 0.4), len: heavy ? 70 : 44, life: 0.12, max: 0.12, c });
  },
  // room：只跟這間房有關的標題（清完了、走進門…），換房間就收掉，不會跟下一間的疊在一起
  banner(text, sub, line, life = 2, room = false) { this.banners.push({ text, sub, line, life, max: life, room }); if (this.banners.length > 3) this.banners.shift(); },
  add(ev) {
    if (!fxHere(ev)) return;
    if (typeof Sfx !== 'undefined') Sfx.event(ev);
    const me = Net.mySlot, pl = s => playerBySlot(s);
    switch (ev.k) {
      // 同一個地方的新數字直接蓋在舊的上面（後畫的在上面），不往上堆
      case 'num': {   // 同一隻怪同一下挨好幾段（融合）：加進同一個數字、變大字、越多段震越兇
        const o = ev.id != null && this.nums.find(n => n.id === ev.id && n.max - n.life < CFG.VIEW.numMerge);
        if (o) { o.v += ev.v; o.n++; o.big = 1; o.g = o.g || ev.g; o.cr = o.cr || ev.cr; o.life = o.max = 1; this.shake = Math.max(this.shake, 3 + 2 * o.n); }
        else { this.num({ id: ev.id, n: 1, g: ev.g, cr: ev.cr, x: ev.x, y: ev.y, v: ev.v, c: ev.c, life: ev.big ? 1 : 0.7, big: ev.big }); if (ev.big || ev.cr) this.shake = Math.max(this.shake, 5); }
      } break;
      case 'act': if (ev.s !== me || ev.local) {
        // 每一刀換邊揮（第二刀反手），後面那幾段（.p）跟著主刀的方向
        const part = /\.p/.test(ev.key) || !!ev.at;   // 接在串裡的畫在它出手的地方
        if (!part) { this.flip[ev.s] = -(this.flip[ev.s] || -1); delete this.prep[ev.s]; }
        this.anims.push({ s: ev.s, key: ev.key, a: ev.a, x: ev.x, y: ev.y, t: 0, dir: this.flip[ev.s] || 1, part, col: LINKS[ev.col] ? ev.col : 0 });
        if (this.anims.length > 80) this.anims.shift();
      } break;
      case 'prep': this.prep[ev.s] = { m: ev.m, t: 0 }; break;
      case 'pull': this.ring(ev.x, ev.y, ev.r, 12, ev.t + 0.1, '#c9a6ff', 3); break;   // 吸引（強化）：一圈往要打的地方縮
      // 架勢接住了、空門、清空：角色頭上跳字
      case 'counter': this.ring(ev.x, ev.y, 10, 70, 0.3, '#cfe4ff', 5); this.num({ x: ev.x, y: ev.y - 56, v: '反擊！', c: MODES.stance.col, life: 0.8, big: 1 }); this.shake = Math.max(this.shake, 5); break;
      // 一招的提示只畫自己：斷招＝腳下的喘弧碎成方塊、下一張預覽裂開；打完一輪＝牌堆閃右頭的顏色（紅黃：狀態列圖示放大；藍：衝刺鈕往外一圈）
      case 'cut': if (ev.s === me) { const q = pl(me), col = END_HEX[ev.col] || '#f3e6cc', R0 = q ? q.r + 2 / CFG.VIEW.worldPx : 20;
        for (let i = 0, n = 5 + Math.floor(rand(0, 4)); i < n; i++) { const a = rand(0, 7), v = rand(50, 110); this.parts.push({ x: ev.x + Math.cos(a) * R0, y: ev.y + Math.sin(a) * R0, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.35, max: 0.35, size: rand(2.5, 3) / CFG.VIEW.worldPx, color: col, fo: me, fx: q ? q.x : ev.x, fy: q ? q.y : ev.y }); }   // 從弧上往外噴（碎片會減速，最遠約弧外 20 點）、一顆約 4 點；跟著人（衝刺斷招時不會留在原地）
        this.cutPrev = this.beatPrev ? { e: this.beatPrev, at: W.t } : null;
        if (this.chainN && !this.chainN.fin) Object.assign(this.chainN, { cut: true, t0: W.t }); } break;
      case 'link': if (ev.s === me) {
        const q = pl(me), L = LINK_FX, P = CFG.VIEW.worldPx, col = END_HEX[ev.col] || '#f3e6cc', R0 = (q ? q.r : 16) + L.ring.from / P;
        this.ring(ev.x, ev.y, R0, (q ? q.r : 16) + (ev.fin ? L.ring.toFin : L.ring.to) / P, L.ring.life, col, (ev.fin || ev.grp ? L.ring.wdBig : L.ring.wd) / P);
        for (let i = 0; i < L.bits.n; i++) { const a = rand(0, 7), v = rand(60, 130); this.parts.push({ x: ev.x + Math.cos(a) * R0, y: ev.y + Math.sin(a) * R0, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: L.bits.life, max: L.bits.life, size: L.bits.size / 2 / P, color: col, fo: me, fx: q ? q.x : ev.x, fy: q ? q.y : ev.y }); }
        this.chainN = { n: ev.n, col, t0: W.t, fin: !!ev.fin, cut: false };
        if (ev.tx != null) this.redLine = { x0: ev.x, y0: ev.y, x1: ev.tx, y1: ev.ty, t0: W.t };
        if (ev.fin) this.shake = Math.max(this.shake, L.shakeFin);
      } break;
      case 'blueGo': if (ev.s === me) { this.blueGo = { t0: W.t, n: 0 }; if (this.chainN && !this.chainN.fin && !this.chainN.cut) this.chainN.t0 = W.t; } break;   // 藍的喘裡衝刺沒斷招：殘影＋連段數字跳一下
      case 'lap': if (ev.s === me) { this.lapFx = { col: ev.col, at: W.t }; } break;
      case 'expose': if (ev.s === me) this.num({ x: ev.x, y: ev.y - 56, v: '空門', c: TRAITS.expose.col, life: 0.7 }); break;
      case 'load': if (ev.s === me) this.num({ x: ev.x, y: ev.y - 56, v: `蓄右鍵 ${ev.n}`, c: TRAITS.load.col, life: 0.5 }); break;
      case 'nock': if (ev.s === me) this.num({ x: ev.x, y: ev.y - 56, v: `搭箭 ${ev.n}`, c: TRAITS.nock.col, life: 0.5 }); break;
      case 'purge': if (ev.s === me) this.num({ x: ev.x, y: ev.y - 56, v: '連擊清空', c: TRAITS.purge.col, life: 0.7 }); break;
      case 'die': this.burst(ev.x, ev.y, ev.big ? 26 : 12, '#b6ff5c', ev.big ? 300 : 200, 0.5, ev.big ? 6 : 4); this.endT = Math.max(this.endT, 0.5); if (ev.big) this.shake = Math.max(this.shake, 4); break;
      case 'block': this.block(ev.x, ev.y); break;
      case 'stone': this.burst(ev.x, ev.y, 14, '#b8a890', 200, 0.45, 4); this.ring(ev.x, ev.y, 10, 50, 0.3, '#cdbb9c', 4); this.shake = Math.max(this.shake, 3); break;
      case 'quake': this.ring(ev.x, ev.y, 16, ev.r, 0.45, '#ffb14a', 8); this.burst(ev.x, ev.y, 20, '#d8c8b0', 300, 0.5, 5); this.shake = Math.max(this.shake, 12); break;
      case 'wallslam': this.ring(ev.x, ev.y, 10, 80, 0.4, '#ffd84d', 7); this.burst(ev.x, ev.y, 14, '#d8c8b0', 260, 0.4, 4); this.num({ x: ev.x, y: ev.y - 62, v: '撞牆！', c: '#ffd84d', life: 0.9, big: 1 }); this.shake = Math.max(this.shake, 9); break;
      case 'zap': this.bolts.push({ x0: ev.x0, y0: ev.y0, x1: ev.x1, y1: ev.y1, life: 0.18, max: 0.18, c: STATUS_C.shock }); break;
      case 'spread': this.ring(ev.x, ev.y, 10, ev.r, 0.4, STATUS_C.poison, 4); this.burst(ev.x, ev.y, 12, STATUS_C.poison, 220, 0.45, 4); break;
      case 'shatter': this.ring(ev.x, ev.y, 8, ev.r, 0.3, STATUS_C.chill, 5); this.burst(ev.x, ev.y, 18, '#e8fbff', 320, 0.4, 5); this.num({ x: ev.x, y: ev.y - 40, v: '碎冰', c: STATUS_C.chill, life: 0.7 }); break;
      case 'freeze': this.num({ x: ev.x, y: ev.y - 40, v: '凍住', c: STATUS_C.chill, life: 0.8 }); break;
      case 'bury': this.num({ x: ev.x, y: ev.y - 40, v: '埋住', c: '#c8a070', life: 0.8 }); break;
      case 'reap': { const q = W.players.find(x => x.slot === ev.s); if (ev.s === me && q) this.num({ x: ev.x, y: ev.y - 56, v: CHARS[q.char].rmb.name + '好了', c: UP_COL, life: 0.8 }); break; }
      case 'land': this.ring(ev.x, ev.y, 10, ev.r, 0.3, ev.c ? `rgb(${QUAKE_C})` : '#ffd84d', 5); this.shake = Math.max(this.shake, 4); break;   // 右鍵落地的再一次（c：裂地炸開）
      case 'crack': this.ring(ev.x, ev.y, ev.r, ev.r, ev.t, `rgba(${QUAKE_C},0.7)`, 2); break;   // 右鍵落地的裂痕，時間到才炸
      case 'stop': this.num({ x: ev.x, y: ev.y - 70, v: '停住', c: '#ffb14a', life: 0.9, big: 1 }); break;
      case 'guardbreak': this.ring(ev.x, ev.y, 10, 60, 0.4, '#ffd84d', 6); this.num({ x: ev.x, y: ev.y - 30, v: '破盾！', c: '#ffd84d', life: 1, big: 1 }); this.shake = Math.max(this.shake, 6); break;
      case 'hurt': this.burst(ev.x, ev.y, 10, ev.arm ? '#ece1d8' : '#ff5470', 200, 0.35, 4); if (ev.s === me) { this.hurtFlash = ev.arm && !ev.v ? 0.12 : 0.35; this.shake = Math.max(this.shake, 7); } break;
      case 'down': this.ring(ev.x, ev.y, 10, 90, 0.6, '#ff5470', 5); { const p = pl(ev.s); this.banner((p ? p.name : '') + ' 倒地', W.players.length > 1 ? '靠近他就能救起來' : '', null, 1.8); } break;
      case 'revive': this.ring(ev.x, ev.y, 10, 90, 0.6, '#6bff8f', 5); this.burst(ev.x, ev.y, 20, '#6bff8f', 200, 0.5, 4); break;
      case 'splash': this.ring(ev.x, ev.y, 8, ev.r, 0.3, '#8cff5a', 5); this.burst(ev.x, ev.y, 14, '#8cff5a', ev.r * 3, 0.45, 4); break;
      case 'repair': this.ring(ev.x, ev.y, 16, ev.r, 0.6, '#ffe8a0', 6); this.burst(ev.x, ev.y, 10 + ev.n * 4, '#ffe8a0', 160, 0.6, 4); this.num({ x: ev.x, y: ev.y - 70, v: `祈禱！光球 ${ev.n} 顆`, c: '#ffe8a0', life: 1.1, big: 1 });
        for (const [x, y] of ev.from || []) this.burst(x, y, 6, '#fff0a0', 120, 0.4, 3);
        break;
      case 'orb': this.burst(ev.x, ev.y - 10, 8, '#fff0a0', 110, 0.4, 3); break;
      case 'heal': this.num({ x: ev.x + 16, y: ev.y - 40, v: '+' + ev.v, c: '#6bff8f', life: 0.9, s: ev.s }); this.burst(ev.x, ev.y - 20, 8, '#6bff8f', 90, 0.5, 3); break;
      case 'noorb': if (ev.s === me) this.num({ x: ev.x, y: ev.y - 70, v: '附近沒有光球', c: '#f3e6cc', life: 0.7 }); break;
      case 'noscoop': if (ev.s === me) this.num({ x: ev.x, y: ev.y - 70, v: '面前沒有怪', c: '#b1a8a1', life: 0.7 }); break;
      case 'detonate': this.ring(ev.x, ev.y, 20, ev.r, 0.5, '#8cff5a', 6); this.shake = Math.max(this.shake, 6); break;
      case 'pop': this.burst(ev.x, ev.y, 18 + ev.n * 2, '#b8ff5a', 260, 0.6, 6); this.ring(ev.x, ev.y, 10, 40 + ev.n * 4, 0.45, '#8cff5a', 7); this.shake = Math.max(this.shake, 8); break;
      case 'roar': { const p = pl(ev.s); this.ring(ev.x, ev.y, 20, ev.r, 0.55, p ? p.color : '#fff', 8); this.ring(ev.x, ev.y, 10, ev.r * 0.7, 0.45, '#ff5a5a', 5); this.num({ x: ev.x, y: ev.y - 40, v: '戰吼！力量＋護甲', c: '#ff8a8a', life: 1.2, big: 1 }); this.shake = Math.max(this.shake, 6); } break;
      case 'eswing': this.arcs.push({ x: ev.x, y: ev.y, a: ev.a, r: ev.r, arc: ev.arc, life: 0.22, max: 0.22, c: '#ff4060' }); break;
      case 'eboom': this.ring(ev.x, ev.y, 10, ev.r, 0.35, '#ff3b5c', 6); this.burst(ev.x, ev.y, 18, '#ff6a3d', ev.r * 2.5, 0.5, 5); this.shake = Math.max(this.shake, 5); break;
      case 'blink': this.burst(ev.x, ev.y, 18, '#c08cff', 240, 0.45, 5); break;
      case 'smash': { const o = terrain().obs[ev.rm] && terrain().obs[ev.rm][ev.i]; if (o) this.smash(o); break; }
      case 'thud': this.shake = Math.max(this.shake, 10); this.burst(ev.x, ev.y, 16, '#b7aca3', 260, 0.5, 5); break;
      case 'brood': this.ring(ev.x, ev.y, 40, 130, 0.5, '#b6ff5c', 5); break;
      case 'bossin': { const B = BOSSES[ev.kind] || BOSSES.mother; this.banner(B.name + '出現', B.intro, UI_C.blood, 3); this.shake = 14; } break;
      case 'phase': { const B = W.boss && BOSSES[W.boss.kind] || BOSSES.mother; this.banner(B.name + '發狂了', B.p2, UI_C.blood, 2.4); } break;
      case 'dig': this.burst(ev.x, ev.y, 30, '#a07a4a', 260, 0.6, 6); this.shake = Math.max(this.shake, 6); break;
      case 'floor': { const B = BOSSES[CFG.FLOORS[ev.n].boss]; this.banner(`第 ${ev.n + 1} 層`, `這層的王：${B.name}${ev.heal ? `　每人回 ${ev.heal}% 血` : ''}`, null, 3); } break;
      case 'wave': { const w = Run.rooms[ev.id]; if (w && w.list) this.banner(ROOM_KINDS[w.kind].name, roomList(w), null, 1.8, true); } break;
      case 'enter': { this.banners = this.banners.filter(b => !b.room); const w = Run.rooms[ev.id], T = w && ROOM_KINDS[w.kind]; if (T && !T.fight && w.kind !== 'start') this.banner(T.name, T.desc, null, 2, true); } break;
      // 王房清完不出「門開了」：要走的是中間的洞（打倒王的標題已經講了），兩個一起出會互相矛盾
      case 'clear': { const w = Run.rooms[ev.id], here = w && w.id === (myRoom() || {}).id;
        if (!here || w.kind !== 'boss') { this.banner('清完了！', (ev.gold ? `每人 +${ev.gold} 金幣` : '') + (here ? '　門開了' : ''), null, 1.6, true); this.endT = Math.max(this.endT, 0.6); } } break;   // 選牌畫面不等字演完
      // 自己走門不用說；被拉進精英／王房、全隊往下一層才講
      case 'travel': if (ev.t > CFG.RUN.soloWait) { const T = Run.rooms[ev.to] && ROOM_KINDS[Run.rooms[ev.to].kind]; this.banner(ev.down ? '往下一層' : `隊友進了${T ? T.name : ''}房`, ev.down ? `${ev.t} 秒後全隊一起往下` : `${ev.t} 秒後把你拉過去`, null, ev.t, true); } break;
      case 'busy': { const q = pl(ev.s); if (q) this.num({ x: q.x, y: q.y - 44, v: '隊友在打架，打完才能進', c: '#ff8a8a', life: 1.2, big: 1 }); } break;
      case 'crack': this.burst(ev.x, ev.y, 40, '#ff8ad8', 320, 0.7, 6); this.ring(ev.x, ev.y, 10, 120, 0.6, '#ff8ad8', 6); this.shake = Math.max(this.shake, 8); this.banner('牆裂開了！', '後面有密室', null, 1.8, true); break;
      // 連擊：存一層、一次打出去（只有自己看得到自己的連擊）
      case 'chain': if (ev.s === me) { const q = pl(me); if (q) this.num({ x: q.x, y: q.y - 46, v: `連擊 ${ev.n}`, c: TRAITS.chain.col, life: 0.6 }); } break;
      case 'chainGo': if (ev.s === me) { this.num({ x: ev.x, y: ev.y - 50, v: `連擊 ×${ev.n} 打出去！`, c: TRAITS.chain.col, life: 0.9, big: 1 }); this.shake = Math.max(this.shake, 3 + ev.n); } break;
      // 隊友給的（接力、鼓舞、掩護）：收到的人頭上寫給了什麼；甲擊：護甲變成傷害
      case 'gift': { const q = pl(ev.s), by = pl(ev.by); if (q) this.num({ x: q.x, y: q.y - 46, v: `${ev.txt}${ev.s === me && by && ev.by !== ev.s ? `（${by.name}）` : ''}`, c: TRAITS[{ chain: 'rally', cd: 'charge', breath: 'breath' }[ev.g]].col, life: 0.9 }); } break;
      case 'slam': this.num({ x: ev.x, y: ev.y - 50, v: `護甲 ${ev.n} 砸出去！`, c: TRAITS.slam.col, life: 0.9, big: 1 }); this.shake = Math.max(this.shake, 6); break;
      // 還有獎勵沒選就走到門口：不出去，選牌畫面直接跳出來
      case 'lvup': this.banner(`升級！Lv ${ev.lv + 1}`, '打完這間選一張新牌', null, 1.6, true); break;
      case 'pickFirst': if (ev.s === me) RoomUI.want = true; break;
      case 'skip':this.num({ x: ev.x, y: ev.y - 40, v: '跳過一張！', c: '#6bff8f', life: 0.9, big: 1 }); break;
      case 'uring': this.ring(ev.x, ev.y, 10, ev.r, 0.4, ev.c, 4); break;
      case 'bossdie': this.burst(ev.x, ev.y, 120, '#ff5ad1', 600, 1.4, 9); this.ring(ev.x, ev.y, 20, 400, 1, '#ffd84d', 12); this.shake = 20; this.endT = Math.max(this.endT, 1.4); if (ev.mid) { this.banner(`打倒${BOSSES[ev.kind].name}！`, '中間的洞通往下一層', null, 2.4, true); this.endT = Math.max(this.endT, 2.4); } break;
      case 'buff': { const p = pl(ev.s); this.ring(ev.x, ev.y, 10, ev.r, 0.4, '#ff8a8a', 4); } break;
      case 'left': { const p = pl(ev.s); this.banner((p ? p.name : '') + ' 斷線了', '', null, 2); } break;
    }
  },
  update(dt) {
    this.endT -= dt;
    for (const s in this.prep) if ((this.prep[s].t += dt) > 3) delete this.prep[s];   // 沒收到出手（掉封包）也不會一直畫
    for (const p of this.parts) { if (p.fo) { const q = playerBySlot(p.fo); if (q) { p.x += q.x - p.fx; p.y += q.y - p.fy; p.fx = q.x; p.fy = q.y; } }   // fo：跟著這個人移動
      p.x += p.vx * dt; p.y += p.vy * dt; const k = decay(0.05, dt); p.vx *= k; p.vy *= k; p.life -= dt; }
    this.parts = this.parts.filter(p => p.life > 0); if (this.parts.length > 1500) this.parts.splice(0, this.parts.length - 1500);
    for (const r of this.rings) r.life -= dt; this.rings = this.rings.filter(r => r.life > 0);
    for (const c of this.chunks) { c.t += dt; if (c.z > 0 || c.vz > 0) { c.x += c.vx * dt; c.y += c.vy * dt; c.vz -= RUBBLE.fly.g * dt; c.z = Math.max(0, c.z + c.vz * dt); if (!c.z) { c.vz = 0; c.land = c.t; } } }
    this.chunks = this.chunks.filter(c => c.land == null || c.t - c.land < RUBBLE.fly.stay + RUBBLE.fly.fade);
    for (const a of this.arcs) a.life -= dt; this.arcs = this.arcs.filter(a => a.life > 0);
    for (const s of this.slashes) s.life -= dt; this.slashes = this.slashes.filter(s => s.life > 0);
    for (const b of this.bolts) b.life -= dt; this.bolts = this.bolts.filter(b => b.life > 0);
    for (const n of this.nums) n.life -= dt; this.nums = this.nums.filter(n => n.life > 0); if (this.nums.length > 150) this.nums.splice(0, this.nums.length - 150);
    for (const b of this.banners) b.life -= dt; this.banners = this.banners.filter(b => b.life > 0);
    const me = playerBySlot(Net.mySlot), frozen = me && me.hitStop > 0;   // 自己打中停頓時，自己的揮刀動畫也停
    for (const an of this.anims) if (!(frozen && an.s === me.slot && !an.part)) an.t += dt;
    this.anims = this.anims.filter(an => an.t < 0.8);
    this.shake = Math.max(0, this.shake - dt * 40); this.hurtFlash = Math.max(0, this.hurtFlash - dt);
  },
};

// 遊戲畫面上的字一律思源黑體 900（index.html 載入；沒載到退回系統字）
const GAME_FONT = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
const SERIF_FONT = '"Noto Serif TC", "Songti TC", serif';   // 角色名、牌名、標題、橫幅
// ---------- 畫一幀 ----------
function renderFight(dt) {
  const main = R.ctx, me = playerBySlot(Net.mySlot);
  Fx.update(dt);
  const pxs = R.pxs(), PX = CFG.VIEW.worldPx;
  R.Z = pxs * CFG.VIEW.worldPx;   // 鏡頭：至少看到 res／worldPx（1200×750）的範圍
  const T = CFG.VIEW.tilt, vw = R.w / R.Z, vh = R.h / (R.Z * T), fx = me ? me.x : A.w / 2, fy = me ? me.y : A.h / 2;
  // 鏡頭一直跟著人；人放在扣掉下面 HUD 之後的正中間
  const mine = myRoom(), goal = { x: fx, y: fy + HUD_H / (R.Z * T) / 2 };
  if (!R.cam || Math.hypot(R.cam.x - goal.x, R.cam.y - goal.y) > 1500) R.cam = goal;   // 傳送、換層：直接過去
  else { const k = 1 - Math.exp(-9 * dt); R.cam = { x: R.cam.x + (goal.x - R.cam.x) * k, y: R.cam.y + (goal.y - R.cam.y) * k }; }
  const sh = Fx.shake, sx = rand(-sh, sh), sy = rand(-sh, sh);
  R.G = pxs * R.dpr;   // 一格（遊戲像素）是螢幕幾點：整數（docs/畫面規範.md 第六節）
  { const Zd = R.Z * R.dpr, hx = (R.w / 2 + sx) * R.dpr, hy = (R.h / 2 + sy) * R.dpr, ky = Zd * T;   // 鏡頭對齊螢幕點：地面的圖每一格才一樣寬
    R.camX = (Math.round(R.cam.x * Zd - hx) + hx) / Zd; R.camY = (Math.round(R.cam.y * ky - hy) + hy) / ky; }
  const toWorld = c => { c.translate(R.w / 2 + sx, R.h / 2 + sy); c.scale(R.Z, R.Z * T); c.translate(-R.camX, -R.camY); };
  // 世界畫在螢幕解析度的一層（R.lo）：圖用最近點放大（每格 R.G 點），位置可以停在任何一點；字、血條、按鍵提示收進 R.over，在白邊上面畫
  R.over = [];
  bigGlowFrame();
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
  for (const r of near) { R.ofs = roomOrg(r); ctx.save(); ctx.translate(R.ofs.x, R.ofs.y); drawRoomGround(ctx, r, me); ctx.restore(); }
  R.ofs = { x: 0, y: 0 };
  for (const r of near) for (const i of r.broke || []) drawRubble(ctx, terrain().obs[r.id][i]);
  drawMarks(ctx, fightOn, dt);
  if (me) drawGhosts(ctx, me);
  drawStanding(ctx, near, fightOn, me, dt);
  drawFx(ctx);
  ctx.restore();
  }
  const ctx = main;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(R.lo, 0, 0); ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
  RINGS.ctx = null;
  if (RINGS.any) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(RINGS.cv, 0, 0); ctx.restore(); }   // 白邊（原本的解析度）
  ctx.save(); toWorld(ctx);
  for (const f of R.over) f(ctx);
  if (me && !me.down) { ctx.save(); upright(ctx, me.x, me.y); drawNextCards(ctx, me); ctx.restore(); }
  if (fightOn) for (const e of W.enemies.concat(W.boss && W.boss.hp > 0 ? [W.boss] : [])) { const v = viewPos(e); ctx.save(); upright(ctx, v.x, v.y); drawEnemyStatus(ctx, e); ctx.restore(); }
  for (const d of W.dummies) if (near.some(r => r.id === d.room)) { const v = R.ease.get('e' + d.id) || d; ctx.save(); upright(ctx, v.x, v.y); drawEnemyStatus(ctx, d); drawDpsPlate(ctx, d, v, me); ctx.restore(); }
  if (me) drawChainN(ctx, me);
  drawNums(ctx);
  ctx.restore();
  drawHud(ctx, me);
}

// 房間在不在鏡頭裡（多留一段，走道和牆也算）
function roomVisible(r, vw, vh) {
  const { x, y } = roomOrg(r), m = 320;
  return x - m < R.camX + vw / 2 && x + A.w + m > R.camX - vw / 2 && y - m < R.camY + vh / 2 && y + A.h + m > R.camY - vh / 2;
}
const secretHidden = r => r.kind === 'secret' && !Run.rooms.some(x => x.hidden && x.doors[x.hidden] === r.id && x.revealed);
function drawRoomGround(ctx, room, me) {
  drawGround(ctx, room);
  drawCandles(ctx, room);
  drawRoom(ctx, room, me);
}
// 地上的記號：預兆紅圈、瓶子的影子
function drawMarks(ctx, fightOn, dt) {
  if (fightOn) {
    for (const c of W.tele) drawTele(ctx, c);
    for (const e of W.enemies) drawEnemyTelegraph(ctx, e, dt);
    if (W.boss && W.boss.hp > 0) drawBossTelegraph(ctx, W.boss);
  }
  for (const o of W.lobs) drawLobShadow(ctx, o);
  for (const z of W.zones || []) drawZone(ctx, z);
  for (const q of W.pits || []) drawPit(ctx, q);
}
// 坑：地上一個黑洞＋一圈土，快填回去時變淺
function drawPit(ctx, q) {
  const f = clamp((q.life - q.t) / 0.8, 0, 1), T = CFG.VIEW.tilt;
  ctx.globalAlpha = f;
  ctx.fillStyle = '#6b5236'; ctx.beginPath(); ctx.ellipse(q.x, q.y, q.r + 8, q.r + 8, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#080504'; ctx.beginPath(); ctx.ellipse(q.x, q.y, q.r, q.r, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 3; ctx.stroke();
  ctx.globalAlpha = 1;
}
// 凍住的怪：包在一塊半透明的冰裡
function drawIce(ctx, v, r) {   // 冰是半透明的：圖不切半透明
  blit(ctx, spriteOf(`ice|${r}`, r * 2.5, g => {
  g.fillStyle = 'rgba(158,230,255,0.45)'; g.strokeStyle = 'rgba(220,248,255,0.9)'; g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(-r * 1.1, r * 0.3); g.lineTo(-r * 1.2, -r * 1.6); g.lineTo(-r * 0.3, -r * 2.3); g.lineTo(r * 0.9, -r * 1.9); g.lineTo(r * 1.15, r * 0.3); g.closePath(); g.fill(); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.7)'; g.beginPath(); g.moveTo(-r * 0.6, -r * 1.5); g.lineTo(-r * 0.2, -r * 0.7); g.stroke();
  }, { raw: true }), v.x, v.y);
}
// 被埋住的怪：身上蓋一堆土，只露出上半身
function drawMound(ctx, v, r) {
  blit(ctx, spriteOf(`mound|${r}`, r * 1.5, g => {
  g.fillStyle = '#6b5236'; g.strokeStyle = INK; g.lineWidth = 2.5;
  g.beginPath(); g.ellipse(0, -r * 0.1, r * 1.25, r * 0.6, 0, Math.PI, 0); g.lineTo(r * 1.25, r * 0.2); g.lineTo(-r * 1.25, r * 0.2); g.closePath(); g.fill(); g.stroke();
  }), v.x, v.y);
}
// 聖域：地上一片淡金色的光，快消失時變淡
function drawZone(ctx, z) {
  const f = clamp((z.life - z.t) / 0.6, 0, 1), pulse = 0.5 + 0.5 * Math.sin(z.t * 5);
  ctx.fillStyle = `rgba(255,236,150,${(0.12 + 0.06 * pulse) * f})`; ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, 7); ctx.fill();
  ctx.strokeStyle = `rgba(255,243,176,${0.7 * f})`; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.strokeStyle = `rgba(255,243,176,${0.3 * f})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(z.x, z.y, z.r * (0.5 + 0.1 * pulse), 0, 7); ctx.stroke();
}
// 站著的東西照前後排（下面的蓋住上面的）；鑽地巨蟲是趴在地上的長條，不拉高
function drawStanding(ctx, near, fightOn, me, dt) {
  const stand = [], boss = fightOn && W.boss && W.boss.hp > 0;
  if (fightOn) for (const e of W.enemies) stand.push([viewPos(e).y, () => { const v = R.eased('e' + e.id, e.x, e.y, dt); spawnRing(ctx, e, v); ctx.save(); upright(ctx, v.x, v.y); drawOutlined(ctx, 'e' + e.id, v, monBox(e.type), g => drawEnemy(g, e), 1); if (e.buried > 0) drawMound(ctx, v, e.r); if (e.frozen > 0) drawIce(ctx, v, e.r); ctx.restore(); }]);
  if (boss) stand.push([W.boss.y, () => { const B = W.boss, flat = B.kind === 'worm'; ctx.save(); if (flat) { if (B.under) drawBoss(ctx, B, dt); else drawOutlined(ctx, 'boss', B, WORM_BOX, g => drawBoss(g, B, dt), 1); } else { const v = viewPos(B); upright(ctx, v.x, v.y); drawOutlined(ctx, 'boss', v, frameBox(FRAME.boss), g => drawBoss(g, B, dt), 1); } ctx.restore(); }]);   // 鑽地巨蟲是貼地的長條：小圖開大、腳底放中間；鑽在地下只有土堆，不描
  for (const d of W.dummies) if (near.some(r => r.id === d.room)) stand.push([viewPos(d).y, () => drawDummy(ctx, d, dt)]);
  for (const p of W.players) if (!p.gone) stand.push([p.y, () => drawPlayer(ctx, p, p === me, dt)]);
  for (const r of near) (terrain().obs[r.id] || []).forEach((o, i) => { if (!(r.broke || []).includes(i)) stand.push([o.y, () => drawObstacle(ctx, o)]); });
  for (const r of near) fenceItems(ctx, r, stand);
  for (const s of W.stones || []) if (s.t >= 0) stand.push([s.y, () => drawStone(ctx, s)]);
  stand.sort((a, b) => a[0] - b[0]);
  for (const [, f] of stand) f();
  drawOccluded(ctx, near);
  for (const o of W.orbs || []) drawOrb(ctx, o);
  if (fightOn) drawBullets(ctx);
  for (const o of W.lobs) drawLob(ctx, o);
}
// ---------- 地面：每間房（連同周圍半段空隙）一次畫好存起來（GROUND），之後每幀貼上 ----------
//   照 terrain.js 的格子畫，一格一塊固定像素的圖塊（像 Godot 的 TileMap）：石頭頂、地板（平塗，通路也是）、北邊的牆面（磚）、牆緣、地上的小東西
//   每層一套樣子（FLOOR_LOOK）；精英房：地上儀式圈、通往它的通路有拖行的血痕
const FLOOR_LOOK = [
  { rock: '#17120f', rockHi: '#211a15', face: '#2c241e', faceLine: '#251e19', faceLit: '#4a3f35', rim: '#5a4d41', rimHi: '#6b5d4f', pile: 'bones', floor: '#2b2520', floorHi: '#332c26', floorLo: '#25201b', decals: ['bone', 'bone', 'skull', 'crack', 'moss'] },
  { rock: '#120f0c', rockHi: '#1c1611', face: '#2a2018', faceLine: '#231b14', faceLit: '#4a3a2a', rim: '#5c4a36', rimHi: '#6e5a42', pile: 'eggs', floor: '#30271e', floorHi: '#382e24', floorLo: '#2a2219', decals: ['slime', 'slime', 'eggs', 'shard', 'crack'] },
];
// 通路的樣子（CFG.MAP.passStyles）：兩邊斷掉的拱柱、碎石；地板跟房間一樣
const PASS_LOOK = {
  arcade: { stub: 1, rubble: 0.04 },
  rubble: { stub: 0, rubble: 0.25 },
};
const GROUND = { terr: null, cv: {} };
const hash2 = (i, j, s) => { let h = (i * 374761393 + j * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// 平滑的雜訊（格子點隨機、中間平滑內插）：斑塊用
function noise2(x, y, s) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(i, j, s), b = hash2(i + 1, j, s), c = hash2(i, j + 1, s), d = hash2(i + 1, j + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function groundOf(room) {
  const T = terrain();
  if (GROUND.terr !== T) { GROUND.terr = T; GROUND.cv = {}; }
  return GROUND.cv[room.id] || (GROUND.cv[room.id] = makeGround(room, T));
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
    for (let r = 0; r * 6 < TH; r++) { G.fillRect(X, Y + r * 6 + 5, TW, 1); G.fillRect(X + ((r + par) % 2 ? 9 : 25), Y + r * 6, 1, 5); }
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
  for (const b of (T.obs[room.id] || []).filter(b => b.kind !== 'grand')) add(b.x + (hash2(b.x, b.y, 3) < 0.5 ? -1 : 1) * (OBS_ART[b.kind === 'pile' ? 'bones' : b.kind].w / CFG.VIEW.worldPx + 10), b.y + 6);   // 其他障礙物旁邊
  const i0 = Math.floor(o.x / MT), j0 = Math.floor(o.y / MT), foot = [];   // 牆腳：北邊是牆的地板
  for (let j = j0; j < j0 + A.h / MT; j++) for (let i = i0; i < i0 + A.w / MT; i++) if (tileOpen(i, j) && !tileOpen(i, j - 1)) foot.push([hash2(i, j, room.seed % 997), i, j]);
  foot.sort((a, b) => a[0] - b[0]); for (const [, i, j] of foot) add(i * MT + MT / 2, j * MT + 10);
  const L = out.map((c, k) => ({ x: c.x - o.x, y: c.y - o.y, k }));
  M.set(room.id, L); return L;
}
function drawCandles(ctx, room) {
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
const obsArt = o => { const L = FLOOR_LOOK[Run.floor % FLOOR_LOOK.length]; return [o.kind === 'pile' ? L.pile : o.kind, L]; };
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
  ctx.save(); upright(ctx, o.x, o.y); blit(ctx, spriteOf(`obs|${k}|${fi}`, (A.h + d + 8) / (2 * P), g => { g.translate(0, d / P); A.draw(g, L); }), o.x, o.y); ctx.restore();
  ctx.globalAlpha = 1;
}
// 碎掉剩下的（畫在地板那層，人踩過去蓋住它）：那張圖只留最下面 stub 格、拿掉亮面、壓暗，上面散幾塊碎石
const RUBBLE = {
  fly: { n: 20, sp: 260, size: [6, 10], g: 1500, up: 0.2, stay: 0.3, fade: 0.3 },   // 碎的那一下：幾顆、往外速度、幾格大、重力、幾秒到最高、落地停幾秒、縮幾秒
  stub: { broken: 8, grand: 8, coffin: 5, stones: 4, bones: 3, eggs: 3 }, dark: 0.85, bits: [5, 7], bitSize: [4, 8], spread: [0.7, 1.4],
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
// 墓碑：冒出來、快消失時晃一晃變淡
function drawStone(ctx, s) {
  const up = Math.round(clamp(s.t / 0.15, 0, 1) * 4) / 4, left = s.life - s.t, a = left < 1 ? 0.35 + 0.65 * left : 1, w = s.r * 1.2, H = 58 * up;
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(s.x + 6, s.y + 4, s.r * 1.1, s.r * 0.6, 0, 0, 7); ctx.fill();
  const x = s.x + (left < 1 ? Math.sin(W.t * 40) * 1.5 : 0);
  ctx.save(); upright(ctx, x, s.y); ctx.globalAlpha = a;
  blit(ctx, spriteOf(`stone|${s.r}|${up}`, 60, g => {
    g.fillStyle = '#8a7c6c'; g.strokeStyle = INK; g.lineWidth = 3;
    g.beginPath(); g.moveTo(-w, 0); g.lineTo(-w, -H + w); g.arc(0, -H + w, w, Math.PI, 0); g.lineTo(w, 0); g.closePath(); g.fill(); g.stroke();
    if (up >= 1) { g.strokeStyle = 'rgba(40,30,24,0.8)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -H + 12); g.lineTo(0, -H + 34); g.moveTo(-9, -H + 20); g.lineTo(9, -H + 20); g.stroke(); }
  }), x, s.y);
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
  tele(ctx, clamp(c.t / c.dur, 0, 1), c.dur - c.t, s => { ctx.beginPath(); ctx.arc(c.x, c.y, c.r * s, 0, 7); });
}
function wedge(ctx, x, y, a, r, arc) { ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r, a - arc / 2, a + arc / 2); ctx.closePath(); }

// 小怪蓄力的預兆
function drawEnemyTelegraph(ctx, e) {
  // 骷髏盾兵：正面擋得住的範圍畫在地上（看得出要繞到哪邊打）
  if (e.type === 'shield' && e.spawnT <= 0 && e.stun <= 0) { const v = R.ease.get('e' + e.id) || e, A0 = ENEMIES.shield.arc / 2; ctx.strokeStyle = 'rgba(232,219,208,0.55)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(v.x, v.y, e.r * 1.6, e.a - A0, e.a + A0); ctx.stroke(); }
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
  lich(ctx, e, v, T) {
    if (e.st !== 'wind' || e.stun > 0) return;
    const k = clamp(e.t / T.cast, 0, 1), R0 = T.circle, ty = CFG.VIEW.tilt;
    ctx.save(); ctx.translate(e.tx, e.ty); ctx.scale(1, ty);
    ctx.fillStyle = `rgba(150,90,255,${0.1 + 0.2 * k})`; ctx.beginPath(); ctx.arc(0, 0, R0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(200,150,255,0.85)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, R0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.stroke();   // 外圈畫滿＝唸完
    ctx.rotate(W.t * 1.5); ctx.strokeStyle = 'rgba(190,140,255,0.5)'; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i <= 5; i++) { const a = i * Math.PI * 4 / 5; ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * R0 * 0.75, Math.sin(a) * R0 * 0.75); } ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(190,140,255,0.35)'; ctx.lineWidth = 2; ctx.setLineDash([6, 8]); ctx.beginPath(); ctx.moveTo(v.x, v.y); ctx.lineTo(e.tx, e.ty); ctx.stroke(); ctx.setLineDash([]);
  },
  butcher(ctx, e, v, T) {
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
    if (e.st !== 'wind' || e.stun > 0) return;
    const k = clamp(e.t / T.aimT, 0, 1), c = Math.cos(e.a), s = Math.sin(e.a);
    let L = e.r; while (L < T.ramSpeed * T.ramMax && !eliteBlocked(v.x + c * L, v.y + s * L, e.r * 0.7)) L += 10;
    ctx.save(); ctx.translate(v.x, v.y); ctx.rotate(e.a);
    tele(ctx, k, T.aimT - e.t, teleRect(ctx, L, e.r));
    ctx.restore();
  },
  egg(ctx, e, v, T) {   // 快孵出來：地上一圈越來越亮
    const k = clamp(e.t / T.hatch, 0, 1); if (k < 0.5) return;
    ctx.strokeStyle = `rgba(182,255,92,${(k - 0.5) * 1.4})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(v.x, v.y, e.r + 10, (e.r + 10) * CFG.VIEW.tilt, 0, 0, 7); ctx.stroke();
  },
};
function drawBossTelegraph(ctx, b) {
  const m = b.m, v = R.ease.get('b' + b.id) || b;
  if (!m) return;
  if (m.id === 'sweep' && m.st === 'wind') {
    const k = clamp(m.t / 0.8, 0, 1);
    tele(ctx, k, 0.8 - m.t, q => wedge(ctx, v.x, v.y, m.a, 175 * q, 3.4));
  }
  if (m.id === 'charge' && m.st === 'wind') {
    const k = clamp(m.t / 0.6, 0, 1);
    ctx.save(); ctx.translate(v.x, v.y); ctx.rotate(m.a);
    tele(ctx, k, 0.6 - m.t, teleRect(ctx, 720, b.r));
    ctx.restore();
  }
}

// ---------- 角色（墓穴的冒險者，照搬 Cubeborn 的職業）：2.5D 站著畫，腳底在 (x, y)，不跟著滑鼠轉，只有武器轉 ----------
// 外觀表：body 衣服、trim 鞋子和邊、skin 臉、head 頭飾（HEAD_ART）、hat 頭飾顏色、weapon 武器（WEAPON_ART）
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
// 頭飾：在頭的位置畫（已經照面向翻過；back：背對鏡頭，看不到臉）
const HEAD_ART = {
  hood(ctx, y, r, L, back) { ctx.fillStyle = L.hat; ctx.beginPath(); ctx.moveTo(-r * 0.62, y + r * 0.35); ctx.quadraticCurveTo(-r * 0.7, y - r * 0.75, r * 0.05, y - r * 0.78); ctx.quadraticCurveTo(r * 0.75, y - r * 0.6, r * 0.62, y + r * 0.35); ctx.closePath(); ctx.fill(); ctx.stroke();
    // 兜帽裡露出的臉（暗的，只看到眼睛）
    if (!back) { ctx.fillStyle = '#211c18'; ctx.beginPath(); ctx.ellipse(r * 0.18, y + r * 0.02, r * 0.36, r * 0.3, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#f2ebe5'; ctx.fillRect(r * 0.04, y - r * 0.04, r * 0.12, r * 0.1); ctx.fillRect(r * 0.28, y - r * 0.04, r * 0.12, r * 0.1); } },
  helm(ctx, y, r, L, back) { ctx.fillStyle = L.hat; ctx.beginPath(); ctx.arc(0, y, r * 0.6, Math.PI, 0); ctx.lineTo(r * 0.6, y + r * 0.35); ctx.lineTo(-r * 0.6, y + r * 0.35); ctx.closePath(); ctx.fill(); ctx.stroke(); if (!back) { ctx.fillStyle = INK; ctx.fillRect(-r * 0.1, y - r * 0.05, r * 0.6, r * 0.14); } ctx.strokeStyle = INK; ctx.beginPath(); ctx.moveTo(0, y - r * 0.6); ctx.lineTo(0, y - r * 0.85); ctx.stroke(); },
  hat(ctx, y, r, L) { ctx.fillStyle = L.hat; ctx.beginPath(); ctx.ellipse(0, y - r * 0.25, r * 0.85, r * 0.2, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-r * 0.45, y - r * 0.3); ctx.lineTo(r * 0.35, y - r * 1.05); ctx.lineTo(r * 0.45, y - r * 0.3); ctx.closePath(); ctx.fill(); ctx.stroke(); },
  brim(ctx, y, r, L) { ctx.fillStyle = L.hat; ctx.beginPath(); ctx.ellipse(0, y - r * 0.3, r * 0.95, r * 0.22, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.roundRect(-r * 0.45, y - r * 0.85, r * 0.9, r * 0.55, 3); ctx.fill(); ctx.stroke(); },
  // 主教帽：下緣在眼睛上方（露出臉），帽緣一格燭光金帶子；帽頂不能再高（身體框 FRAME.normal 的上緣），所以帽子矮成 1 個半徑
  mitre(ctx, y, r, L) { const b = y - r * 0.2, px = 1 / CFG.VIEW.worldPx; ctx.fillStyle = L.hat; ctx.beginPath(); ctx.moveTo(-r * 0.6, b); ctx.lineTo(-r * 0.55, b - r * 0.55); ctx.lineTo(0, b - r * 1.0); ctx.lineTo(r * 0.55, b - r * 0.55); ctx.lineTo(r * 0.6, b); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#ffd84d'; ctx.fillRect(-r * 0.6, b - px * 2, r * 1.2, px); ctx.fillStyle = '#e0b64a'; ctx.fillRect(-r * 0.08, b - r * 0.85, r * 0.16, r * 0.5); ctx.fillRect(-r * 0.24, b - r * 0.68, r * 0.48, r * 0.12); },
};
// 武器：原點在手上，往 +x 是武器指的方向；idle 待機時往下垂多少（弧度，朝右時）；push 出招往前推
const WEAPON_ART = {
  // 武器的長度跟牌的範圍一起：短刀短、大劍長
  dagger: { idle: 0.9, draw(ctx, r, c, push) { ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(r * 0.1, 0); ctx.lineTo(r * 1.45 + push, 0); ctx.stroke(); ctx.strokeStyle = '#f5f0eb'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(r * 0.5, 0); ctx.lineTo(r * 1.35 + push, 0); ctx.stroke(); ctx.fillStyle = '#c9a24a'; ctx.fillRect(r * 0.32, -r * 0.24, r * 0.14, r * 0.48); } },
  greatsword: { idle: 1.0, draw(ctx, r, c, push) { const L = Math.min(r * 3.3 + push, r * 3.5); ctx.fillStyle = '#d8d2c8'; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(r * 0.6, -r * 0.24); ctx.lineTo(L - r * 0.3, -r * 0.24); ctx.lineTo(L, 0); ctx.lineTo(L - r * 0.3, r * 0.24); ctx.lineTo(r * 0.6, r * 0.24); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.strokeStyle = 'rgba(120,110,100,0.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(r * 0.8, 0); ctx.lineTo(L - r * 0.5, 0); ctx.stroke(); ctx.fillStyle = '#7a6a4a'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.fillRect(r * 0.4, -r * 0.55, r * 0.2, r * 1.1); ctx.strokeRect(r * 0.4, -r * 0.55, r * 0.2, r * 1.1); ctx.fillStyle = '#3a2a1a'; ctx.fillRect(-r * 0.3, -r * 0.1, r * 0.7, r * 0.2); } },
  // 盾：不跟著轉（正面朝鏡頭），往武器指的方向推出去；upright：draw 收到的是方向，自己算位置
  shield: { idle: 0.3, upright: 1, charge: 'brace', draw(ctx, r, c, push, a) { const d = r * 0.5 + push, x = Math.cos(a) * d, y = Math.sin(a) * d * 0.7 + r * 0.2;
    ctx.fillStyle = '#9e9892'; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - r * 0.6, y - r * 0.75); ctx.lineTo(x + r * 0.6, y - r * 0.75); ctx.lineTo(x + r * 0.6, y + r * 0.1); ctx.quadraticCurveTo(x + r * 0.5, y + r * 0.7, x, y + r * 0.95); ctx.quadraticCurveTo(x - r * 0.5, y + r * 0.7, x - r * 0.6, y + r * 0.1); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = c; ctx.fillRect(x - r * 0.1, y - r * 0.55, r * 0.2, r * 1.1); ctx.fillRect(x - r * 0.38, y - r * 0.25, r * 0.76, r * 0.2); } },
  flask: { idle: 0.6, draw(ctx, r, c, push) { const x = r * 0.75 + push; ctx.fillStyle = '#3c5a3c'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, 0, r * 0.34, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillRect(x - r * 0.1, -r * 0.55, r * 0.2, r * 0.25); glow(ctx, x, 0, '#8cff5a', 6); } },
  bow: { idle: 0.25, charge: 'aim', draw(ctx, r, c, push, a, pull = 0) { const x = r * 0.4 - push * 0.4, sx = x - r * 0.2 - push - pull * r * 0.9; ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(x - r * 0.3, 0, r * 1.15, -1.05, 1.05); ctx.stroke(); ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 3; ctx.stroke(); ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 1; const ex = x - r * 0.3 + Math.cos(1.05) * r * 1.15, ey = Math.sin(1.05) * r * 1.15; ctx.beginPath(); ctx.moveTo(ex, -ey); ctx.lineTo(sx, 0); ctx.lineTo(ex, ey); ctx.stroke(); if (push < 3) { ctx.strokeStyle = '#d8c8a0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx + r * 1.3, 0); ctx.stroke(); } } },
  shovel: { idle: 0.8, draw(ctx, r, c, push) { const x = r * 1.7 + push; ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-r * 0.3, 0); ctx.lineTo(x, 0); ctx.stroke(); ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 3; ctx.stroke(); ctx.fillStyle = '#a7a39a'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x, -r * 0.42); ctx.lineTo(x + r * 0.7, -r * 0.3); ctx.quadraticCurveTo(x + r * 1.05, 0, x + r * 0.7, r * 0.3); ctx.lineTo(x, r * 0.42); ctx.closePath(); ctx.fill(); ctx.stroke(); } },
  scepter: { idle: 0.7, draw(ctx, r, c, push) { ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-r * 0.3, 0); ctx.lineTo(r * 1.9 + push, 0); ctx.stroke(); ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 3; ctx.stroke(); ctx.fillStyle = '#e0b64a'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(r * 2.0 + push, 0, r * 0.32, 0, 7); ctx.fill(); ctx.stroke(); glow(ctx, r * 2.0 + push, 0, '#ffe8a0', 6, 0.6); } },
};
// 武器現在指哪：揮砍時照刀光掃到哪（打中那一刻剛好掃完）；其他招往前推一下；待機時往下垂
//   蓄力的姿勢照武器（charge）：raise 舉過頭往後拉（沒寫就是這個）、aim 對準準星拉弦、brace 盾縮到身前頂住
// 蓄力、架勢中的人：自己看 p.act（準）；隊友看 Fx.prep（prep 事件到出手的 act 事件之間）
function prepOf(p, mine) { const a = mine ? p.act : null; return mine ? (a && (a.kind === 'hold' || a.kind === 'stance') ? { m: a.kind, t: a.t } : null) : Fx.prep[p.slot]; }
const HOLD_SHAKE = 0.75;
const holdK = pr => (pr && pr.m === 'hold' ? clamp(pr.t / CFG.CARD.holdT, 0, 1) : 0);
function weaponPose(p, a, anim, W0, pr) {
  const def = anim && (anim.def || moveDef(p, anim.key));   // anim.def：融合台的出招動畫（牌還不在牌組裡，查不到）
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
function drawHero(ctx, p, x, y, mine, anim) {
  const L = HERO_LOOK[p.char] || HERO_LOOK.blade, r = p.r, c = p.color, a = viewAng(p.aim), WA = WEAPON_ART[L.weapon];
  const H = r * 2.4, moving = Math.hypot(p.vx || 0, p.vy || 0) > 30, step = moving ? Math.round(Math.sin(W.t * 16 + (p.slot || 0))) : 0;   // 走路三格：左腳、站、右腳
  const face = Math.cos(a) < 0 ? -1 : 1, back = Math.sin(a) < -0.45;   // 朝左翻面；往上走背對鏡頭（看不到臉）
  const w = weaponPose(p, a, anim, WA, prepOf(p, mine)), behind = Math.sin(w.a) < -0.2, ck = Math.round((w.crouch || 0) * 2) / 2;
  const by = -r * 0.5 - Math.abs(step) * 1.5 + ck * r * 0.18, hand = { x: face * r * (0.6 - ck * 0.25), y: by - H * 0.22 };   // 蓄力：蹲低、手往後
  const push = Math.round(w.push / 3) * 3, pull = Math.round((w.pull || 0) * 4) / 4;
  const weapon = () => {
    if (WA.upright) { const aq = Math.round(w.a / (Math.PI / 8)) * (Math.PI / 8); blit(ctx, spriteOf(`hw|${L.weapon}|${c}|${push}|${pull}|${aq.toFixed(2)}|${r}`, r * 4.5, g => { g.lineCap = 'round'; WA.draw(g, r, c, push, aq, pull); }, { frame: frameBox(FRAME.weapon).fill(FRAME.weapon / 2) }), hand.x, hand.y); return; }
    const s = spriteOf(`hw|${L.weapon}|${c}|${push}|${pull}|${r}`, r * 4.5, g => { g.lineCap = 'round'; WA.draw(g, r, c, push, 0, pull); }, { frame: frameBox(FRAME.weapon).fill(FRAME.weapon / 2) });
    ctx.save(); ctx.translate(hand.x, hand.y); ctx.rotate(w.a); blit(ctx, s, 0, 0); ctx.restore();
  };
  ctx.save(); ctx.translate(x + (w.shake ? Math.sin(W.t * 90) * 1.2 : 0), y);
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.95, r * 0.4, 0, 0, 7); ctx.fill();
  // 疊的順序：身體 → 武器 → 頭（武器往上揮、在身體後面時先畫武器）；頭和身體兩張圖，原點都在腳底
  const pose = `${p.char}|${c}|${step}|${back ? 1 : 0}|${ck}|${r}`, box = { frame: frameBox(FRAME.normal) };
  const body = spriteOf(`hb|${pose}`, r * 3.8, g => heroBody(g, L, r, c, step, back, ck), box), head = spriteOf(`hh|${pose}`, r * 3.8, g => heroHead(g, L, r, step, back, ck), box);
  const part = s => { ctx.save(); ctx.scale(face, 1); blit(ctx, s, 0, 0); ctx.restore(); };
  if (behind && !p.bare) weapon();   // bare：小頭像不畫武器
  part(body);
  if (!behind && !p.bare) weapon();
  part(head);
  ctx.restore();
}
// 角色的身體（朝右、原點在腳底）：只在做圖時畫一次
function heroBody(ctx, L, r, c, step, back, ck) {
  const H = r * 2.4, by = -r * 0.5 - Math.abs(step) * 1.5 + ck * r * 0.18;
  ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.lineJoin = 'round';
  for (const s of [-1, 1]) { ctx.fillStyle = L.trim; ctx.beginPath(); ctx.roundRect(s * r * 0.3 - r * 0.17, -r * 0.6 - (s * step > 0 ? 3 : 0), r * 0.34, r * 0.6, 2); ctx.fill(); ctx.stroke(); }
  ctx.fillStyle = L.body; ctx.beginPath(); ctx.moveTo(-r * 0.5, by - H * 0.5); ctx.lineTo(r * 0.5, by - H * 0.5); ctx.lineTo(r * 0.72, by); ctx.lineTo(-r * 0.72, by); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = L.trim; ctx.fillRect(-r * 0.7, by - r * 0.16, r * 1.4, r * 0.16);
  ctx.fillStyle = c; ctx.fillRect(-r * 0.6, by - H * 0.5 + r * 0.05, r * 1.2, r * 0.26);   // 玩家顏色：圍巾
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
function heroHead(ctx, L, r, step, back, ck) {
  const by = -r * 0.5 - Math.abs(step) * 1.5 + ck * r * 0.18, hy = by + r * 0.5 - heroEyeUp(r) + ck * r * 0.08;
  ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.lineJoin = 'round';
  ctx.fillStyle = L.skin; ctx.beginPath(); ctx.arc(0, hy, r * 0.5, 0, 7); ctx.fill(); ctx.stroke();
  if (!back) { ctx.fillStyle = INK; ctx.fillRect(r * 0.08, hy - r * 0.08, r * 0.12, r * 0.18); ctx.fillRect(r * 0.32, hy - r * 0.08, r * 0.12, r * 0.18); }
  HEAD_ART[L.head](ctx, hy, r, L, back);
}

// ---------- 畫面用圖（像 Godot 的 Sprite）：每個東西的每個姿勢只畫一次，存成像素小圖，之後每幀照編號貼 ----------
//   黑邊畫在圖上（像素）：外形外面一圈固定 INK_PX 格，每個東西一樣粗（圖上原本描外框的黑線不用，不然粗細跟著線寬、怪的大小變）
//   key：姿勢的編號（同一個編號一定是同一張圖）；ext：大概多大（世界單位，畫布開四倍再裁掉空白）；draw(g)：原點在腳底（或握把、中心）
//   opt.flat：貼在地上（上下壓成斜度）；opt.raw：不切半透明、不描邊（地上的污漬、冰）
//   回傳 { cv, ax, ay, data }：data 是 draw 的回傳值（例如怪的眼睛位置）
//   會動的東西照「第幾格」做圖（animF：一秒幾格、幾格一輪），不照連續的時間
// 圖的大小標準（遊戲畫面的像素，16 一單位；地板一格 32×24）：先訂框，圖畫在框裡，超出記進 SPR_OVER（tests/frames.mjs 擋）
//   身體的框：玩家和一般的怪 normal、精英 elite、王 boss，腳踩在框底往上 1/12 的中間；武器另外一張，握把在框的正中間（會繞著手轉）
const FRAME = { normal: 48, elite: 80, boss: 160, weapon: 96 };
const frameBox = n => [n / 2, n / 2, n - Math.round(n / 12), Math.round(n / 12)];   // 從腳（錨點）往左、右、上、下各幾格
const monFrame = type => (ENEMIES[type].elite ? FRAME.elite : FRAME.normal);
// 白邊用的暫時小圖（drawOutlined）也照框開，不照半徑算：玩家＝身體的框四邊再加半個武器框（握把在身體框裡任何地方都放得下）；怪多留跳起來的高度
const HERO_BOX = frameBox(FRAME.normal).map(v => v + FRAME.weapon / 2), JUMP = 32, WORM_BOX = [240, 240, 240, 240];   // 鑽地巨蟲是貼地的長條，頭在中間
const monBox = type => { const b = frameBox(monFrame(type)); b[2] += JUMP; return b; };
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
function drawOutlined(ctx, key, e, box, draw, white) {
  const M = ctx.getTransform(), G = R.G || 1, [bl, br, bu, bd] = box.map(v => v * G), bw = Math.ceil(bl + br) + 2, bh = Math.ceil(bu + bd) + 2;
  const c = M.transformPoint({ x: e.x, y: e.y }), bx = Math.round(c.x - bl) - 1, by = Math.round(c.y - bu) - 1;
  let S = RIM.k[key];
  if (!S || S.L.width !== bw || S.L.height !== bh) S = RIM.k[key] = { L: newCv(bw, bh), wh: newCv(bw, bh) };
  const g = S.L.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, bw, bh); g.setTransform(M.a, M.b, M.c, M.d, M.e - bx, M.f - by);
  draw(g);
  // 只描角色本體：半透明的東西（腳下影子、力量的紅光、眼睛的光）不描。用濾鏡（index.html 的 #solid）在顯示卡上做，讀回 CPU 一幀要 10ms
  const wg = S.wh.getContext('2d'); wg.clearRect(0, 0, bw, bh); wg.filter = 'url(#solid)'; wg.drawImage(S.L, 0, 0); wg.filter = 'none';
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
    if (white > 0) ringsAdd(S, [x0, y0, x1, y1], RIM_W * G, RIM_COL, white * RIM_A);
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
  if (p.down) {
    ctx.strokeStyle = 'rgba(255,84,112,0.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(e.x, e.y, CFG.REVIVE.r, 0, 7); ctx.stroke();
    ctx.strokeStyle = '#6bff8f'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(e.x, e.y, 28, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.rev); ctx.stroke();
    // 倒地：躺在地上（整個人往旁邊倒）
    ctx.save(); ctx.translate(e.x - 22, e.y + 4); ctx.rotate(-Math.PI / 2); ctx.scale(1, CFG.VIEW.tilt);
    ctx.globalAlpha = 0.6; drawHero(ctx, Object.assign({}, p, { vx: 0, vy: 0, aim: 0.5 }), 0, 0, mine, null); ctx.globalAlpha = 1;
    ctx.restore();
    onTop(c => { c.save(); upright(c, e.x, e.y); c.font = '900 13px ' + GAME_FONT; c.textAlign = 'center'; c.fillStyle = '#ff8098'; c.fillText('倒地', e.x, e.y - 40); c.restore(); });
    return;
  }
  // 祕術師：引爆好了就畫出引爆範圍（要走進去才炸得到）
  if (mine && CHARS[p.char].rmb.kind === 'detonate' && p.cd <= 0) { ctx.strokeStyle = 'rgba(243,230,204,0.28)'; ctx.lineWidth = 2; ctx.setLineDash([8, 8]); ctx.beginPath(); ctx.arc(e.x, e.y, rmbDef(p).r, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  // 揮砍的刀光（畫在角色底下）：主刀跟著角色，後面那幾段畫在出手的地方
  for (const an of mineA) drawSlash(ctx, p, an.part ? an : e, an);
  drawPrep(ctx, p, e, mine);
  if (mine) drawBreath(ctx, p, e);
  // 鏟子插在王、精英身上：畫一條鏟柄連過去（走太遠會拔出來）
  const pinT = [W.boss, ...W.enemies].find(x => x && x.held && x.held.pin && x.held.by === p.slot);
  if (pinT) { const b = viewPos(pinT); ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 3.5; ctx.stroke(); }
  if (p.armor > 0) { ctx.strokeStyle = 'rgba(236,225,216,0.7)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(e.x, e.y, p.r + 8, 0, 7); ctx.stroke(); }
  ctx.save(); upright(ctx, e.x, e.y);
  if (p.str > 0) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, e.x, e.y, '#ff5a5a', 20, 0.35 + 0.1 * Math.sin(W.t * 8)); ctx.globalCompositeOperation = 'source-over'; }
  if (mine && (p.dashT > 0 || (p.act && p.act.lockAim))) { ctx.globalAlpha = 0.3; drawHero(ctx, p, e.x - p.vx * 0.03, e.y - p.vy * 0.03, mine, null); ctx.globalAlpha = 1; }
  ctx.globalAlpha = p.inv > 0 && Math.sin(W.t * 60) > 0 ? 0.45 : 1;
  const lift = p.act && p.act.kind === 'leap' ? Math.sin(Math.PI * clamp(p.act.t / p.act.dur, 0, 1)) * 40 : 0;   // 跳劈：整個人跳起來
  const pr = prepOf(p, mine), hk = pr && pr.m === 'hold' ? clamp(pr.t / CFG.CARD.holdT, 0, 1) : 0;   // 集氣多少：白邊跟著亮，滿了閃
  drawOutlined(ctx, 'p' + p.slot, { x: e.x, y: e.y - lift }, HERO_BOX, g => drawHero(g, p, e.x, e.y - lift, mine, anim), hk >= 1 ? 0.7 + 0.3 * Math.sin(W.t * 30) : hk);   // 只有角色本體描邊（刀光、腳下的圈不描）
  ctx.globalAlpha = 1;
  ctx.restore();
  const ex = e.x, ey = e.y;
  onTop(c => {
    c.save(); upright(c, ex, ey);
    if (!mine) { c.font = '900 12px ' + GAME_FONT; c.textAlign = 'center'; c.lineWidth = 3; c.strokeStyle = '#0a0705'; c.strokeText(p.name, ex, ey - 62); c.fillStyle = p.color; c.fillText(p.name, ex, ey - 62); }   // 自己不寫名字（只標隊友）
    if (!mine) { c.fillStyle = '#300'; c.fillRect(ex - 18, ey + 8, 36, 4); c.fillStyle = '#6bff8f'; c.fillRect(ex - 18, ey + 8, 36 * p.hp / p.maxhp, 4); }
    c.restore();
  });
}

// 喘弧：一招中間的喘（這一下打完、下一下還沒出），腳下圈外面 2 格畫倒數弧，12 點鐘順時針、喘完縮光；顏色＝接縫的接口色，藍 2 格粗、紅黃 1 格
function drawBreath(ctx, p, e) {
  const col = breathing(p) && comboCol(p);
  if (!col) return;
  const a = p.act, k = clamp((a.cancel - a.t) / Math.max(1e-6, a.cancel - a.hitAt), 0, 1), G = 1 / CFG.VIEW.worldPx;
  if (k <= 0) return;
  ctx.strokeStyle = END_HEX[col]; ctx.lineWidth = (comboBlue(p) ? 2 : 1) * G;
  ctx.beginPath(); ctx.arc(e.x, e.y, p.r + 2 * G, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.stroke();
}
// 蓄力：腳下的圈越蓄越亮、四格（蓄滿閃）；架勢：面前一道亮的弧（被打到就反擊）
function drawPrep(ctx, p, e, mine) {
  const pr = prepOf(p, mine);
  if (!pr || pr.m !== 'hold') Fx.prepN[p.slot] = 0;
  if (!pr) return;
  if (pr.m === 'hold') {
    const n = Math.min(4, Math.floor(pr.t / CFG.CARD.holdT * 4 + 1e-6)), full = n >= 4, col = MODES.hold.col;
    ctx.strokeStyle = col; ctx.lineWidth = 5;
    if (n) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, e.x, e.y, col, 18 + n * 6, full ? 0.5 + 0.4 * Math.sin(W.t * 30) : 0.25); ctx.globalCompositeOperation = 'source-over'; }
    // 每蓄一段：響一聲、身上閃一圈
    if (n > (Fx.prepN[p.slot] || 0)) { if (mine) Sfx.play('chargeTick'); Fx.prepN[p.slot] = n; }
    const since = pr.t - n * CFG.CARD.holdT / 4;
    if (n && since < 0.22) { const q = since / 0.22; ctx.globalAlpha = 1 - q; ctx.lineWidth = 3; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(e.x, e.y - p.r, p.r + 8 + q * 26, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
    // 光點從四周往身上吸（越蓄越多）
    ctx.fillStyle = col;
    for (let i = 0, N = 5 + n * 3; i < N; i++) {
      const f = W.t * 1.6 + i * 0.618, ph = f - Math.floor(f), ang = i * 2.4 + Math.floor(f) * 1.3, R0 = p.r + 10 + (1 - ph) * 58;
      ctx.globalAlpha = ph * 0.9; ctx.beginPath(); ctx.arc(e.x + Math.cos(ang) * R0, e.y - p.r + Math.sin(ang) * R0 * 0.7, 1.5 + ph * 2, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1; ctx.strokeStyle = col; ctx.lineWidth = 5;
    for (let i = 0; i < 4; i++) { ctx.globalAlpha = i < n ? (full ? 0.7 + 0.3 * Math.sin(W.t * 30) : 1) : 0.25; ctx.beginPath(); ctx.arc(e.x, e.y, p.r + 18, -Math.PI / 2 + i * Math.PI / 2 + 0.12, -Math.PI / 2 + (i + 1) * Math.PI / 2 - 0.12); ctx.stroke(); }
    ctx.globalAlpha = 1;
  } else {
    const col = MODES.stance.col; ctx.globalCompositeOperation = 'lighter'; glow(ctx, e.x + Math.cos(p.aim) * 20, e.y + Math.sin(p.aim) * 20, col, 26, 0.4); ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.globalAlpha = 0.75 + 0.25 * Math.sin(W.t * 20);
    ctx.beginPath(); ctx.arc(e.x, e.y, p.r + 22, p.aim - 1.1, p.aim + 1.1); ctx.stroke(); ctx.globalAlpha = 1;
  }
}
// 揮的進度：起點 → 現在掃到哪（打中的時間點剛好掃完）、刀光還剩多亮；anim.dir：這一刀往哪邊揮（每刀換邊）
function swingInfo(anim, def) {
  const dir = anim.dir || 1, end = (def.hitAt || 0) + 0.03;
  const x = clamp(anim.t / end, 0, 1), k = 1 - (1 - x) * (1 - x) * (1 - x);
  const start = anim.a - dir * def.arc / 2;
  return { dir, start, cur: start + dir * def.arc * k, fade: anim.t < end ? 1 : clamp(1 - (anim.t - end) / 0.16, 0, 1) };
}
// 刀光的顏色：接在串裡的照接上的顏色；重擊偏橘；有狀態的牌照狀態的顏色
const rgbOf = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(',');
function slashCol(p, def, col) {
  if (col) return rgbOf(LINKS[col].fx);
  if (def.vuln) return '255,177,74';
  if (def.poison) return '140,255,90';
  if (def.chill) return '158,230,255';
  if (def.shock) return '200,166,255';
  if (def.weak) return '122,168,255';
  return p.char === 'guard' ? '255,230,140' : def.heavy ? '255,190,120' : '237,227,218';
}
// 照形狀畫：扇形、一圈＝掃過去的弧；直線＝往前刺的光；刀光＝飛出去的月牙（迴旋鏢的回程從遠處飛回來）
// 刀光畫在身體的高度（手拿武器的地方），不是腳底：只是畫的位置，打中的範圍照樣從腳底算
const SLASH_LIFT = 17;
function drawSlash(ctx, p, e0, anim) {
  const def = moveDef(p, anim.key), D = def && SHAPE_DRAW[def.shape];
  if (D && def.quake) { drawQuake(ctx, p, e0, anim, def, D); return; }
  if (!D || !D.slash || def.dist || hasFx(def, 'nock')) return;
  const e = { x: e0.x, y: e0.y - SLASH_LIFT / CFG.VIEW.tilt };
  const col = slashCol(p, def, anim.col), at = { x: e0.x, y: e0.y, room: p.room }, len = q => lenOf(at, def, q);
  // 直線、刀光碰到石頭的那一刻冒火花（迴旋鏢的回程從那裡飛回來，不再冒）；每台電腦照同一張地圖自己算，長度一樣
  if (D.stopT && !anim.stopped && anim.t >= D.stopT(def)) {
    anim.stopped = 1;
    if (!(D.ret && def.back)) for (const off of def.dirs || [0]) { const q = anim.a + off, L = len(q); if (L < def.range) Fx.block(e.x + Math.cos(q) * L, e.y + Math.sin(q) * L); }
  }
  anim = Object.assign({}, anim, { len });
  ctx.globalCompositeOperation = 'lighter';
  if (anim.col === 'R' && p.slot === Net.mySlot) for (const [lag, al] of LINK_FX.red.trail) if (anim.t > lag) { ctx.globalAlpha = al; D.slash(ctx, e, e0, Object.assign({}, anim, { t: anim.t - lag }), def, col); }   // 紅：後面多兩道舊位置
  ctx.globalAlpha = 1;
  D.slash(ctx, e, e0, anim, def, col);
  ctx.globalCompositeOperation = 'source-over';
}
// 裂地（強化）：炸之前地上照這一招的範圍畫虛線裂痕（越來越亮），時間到在同一個地方用橘色再揮一次
const QUAKE_C = '255,154,77';
function drawQuake(ctx, p, e0, anim, def, D) {
  const T = CFG.BOOST.quakeT, at = { x: e0.x, y: e0.y, room: p.room }, len = q => lenOf(at, def, q);
  if (anim.t < T) {
    if (!D.mark) return;
    ctx.beginPath(); D.mark(ctx, e0, anim.a, def, len);
    ctx.fillStyle = `rgba(${QUAKE_C},${0.12 + 0.18 * anim.t / T})`; ctx.fill();
    ctx.setLineDash([7, 6]); ctx.lineWidth = 2; ctx.strokeStyle = `rgba(${QUAKE_C},0.9)`; ctx.stroke(); ctx.setLineDash([]);
    return;
  }
  if (!D.slash) return;
  ctx.globalCompositeOperation = 'lighter';
  D.slash(ctx, { x: e0.x, y: e0.y - SLASH_LIFT / CFG.VIEW.tilt }, e0, Object.assign({}, anim, { t: anim.t - T, len }), def, QUAKE_C);
  ctx.globalCompositeOperation = 'source-over';
}
// 裂痕的外框（地上，從腳底算）：扇形、一圈照半徑和角度；直線照每一道的長度和粗細；砸前面的照圓
const markCone = (ctx, o, a, def) => { if (def.arc >= 6) { ctx.moveTo(o.x + def.range, o.y); ctx.arc(o.x, o.y, def.range, 0, 7); } else { ctx.moveTo(o.x, o.y); ctx.arc(o.x, o.y, def.range, a - def.arc / 2, a + def.arc / 2); ctx.closePath(); } };
const markSegs = (ctx, o, a, def, len) => { for (const off of def.dirs || [0]) { const q = a + off, L = len(q), w = def.width || 10, nx = -Math.sin(q) * w, ny = Math.cos(q) * w, x1 = o.x + Math.cos(q) * L, y1 = o.y + Math.sin(q) * L; ctx.moveTo(o.x + nx, o.y + ny); ctx.lineTo(x1 + nx, y1 + ny); ctx.lineTo(x1 - nx, y1 - ny); ctx.lineTo(o.x - nx, o.y - ny); ctx.closePath(); } };
const markCircle = (ctx, o, a, def) => { const c = shapeCenter(o, def, a); ctx.moveTo(c.x + def.range, c.y); ctx.arc(c.x, c.y, def.range, 0, 7); };
// 往 q 這一道畫多長：戰鬥中照判定（碰到石頭就停），融合台試演沒有 len
const animLen = (anim, def, q) => (anim.len ? anim.len(q) : def.range);
// stopT：幾秒後到盡頭（碰到石頭冒火花）；ret：back 是飛回來的（其他形狀的 back 是倒影：打向背後）
// 每個形狀的刀光（e：畫在身體高度的出手點；e0：腳底）；thrust：武器往前刺、不跟著刀光掃（weaponPose）；丟的沒有刀光（瓶子另外畫）
const sweep = (ctx, e, e0, anim, def, col) => { const sw = swingInfo(anim, def); if (sw.fade > 0) swingArc(ctx, e.x, e.y, sw, def, col); };
const SHAPE_DRAW = {
  fan: { slash: sweep, mark: markCone },
  ring: { slash: sweep, mark: markCone },
  line: { mark: markSegs, thrust: 1, stopT: def => (def.hitAt || 0) + 0.03, slash(ctx, e, e0, anim, def, col) {
    const end = (def.hitAt || 0) + 0.03, k = clamp(anim.t / end, 0, 1), fade = anim.t < end ? 1 : clamp(1 - (anim.t - end) / 0.18, 0, 1);
    if (fade > 0) {
      for (const off of def.dirs || [0]) {
        const len = animLen(anim, def, anim.a + off);
        ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(anim.a + off);
        if (def.shot) {
          // 箭：一道細的亮線往前飛，頭最亮
          const head = Math.max(Math.min(10, len), len * k), tail = Math.max(Math.min(10, len), head - 120);
          ctx.strokeStyle = `rgba(${col},${0.5 * fade})`; ctx.lineWidth = def.heavy ? 5 : 3; ctx.beginPath(); ctx.moveTo(tail, 0); ctx.lineTo(head, 0); ctx.stroke();
          ctx.strokeStyle = `rgba(255,255,255,${fade})`; ctx.lineWidth = def.heavy ? 3 : 2; ctx.beginPath(); ctx.moveTo(Math.max(0, head - 26), 0); ctx.lineTo(head, 0); ctx.stroke();
        } else {
          ctx.fillStyle = `rgba(${col},${0.35 * fade})`; ctx.fillRect(Math.min(10, len), -def.width, Math.max(0, len * k - 10), def.width * 2);
          ctx.strokeStyle = `rgba(${col},${fade})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(Math.min(10, len), 0); ctx.lineTo(Math.max(Math.min(10, len), len * k), 0); ctx.stroke();
        }
        ctx.restore();
      }
    }
  } },
  circle: { mark: markCircle, slash(ctx, e, e0, anim, def, col) {
    // 前方圓圈：先在落點縮一圈（瞄準），打中那一下整個亮起來再散掉（畫在地上，不拉高）
    const c = { x: e0.x + Math.cos(anim.a) * def.reach, y: e0.y + Math.sin(anim.a) * def.reach }, hit = def.hitAt || 0;
    if (anim.t < hit) {
      const k = anim.t / Math.max(hit, 0.01);
      ctx.strokeStyle = `rgba(${col},${0.4 + 0.5 * k})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(c.x, c.y, def.range * (1.5 - 0.5 * k), 0, 7); ctx.stroke();
    } else {
      const f = clamp(1 - (anim.t - hit) / 0.3, 0, 1);
      if (f > 0) {
        ctx.fillStyle = `rgba(${col},${0.45 * f})`; ctx.beginPath(); ctx.arc(c.x, c.y, def.range, 0, 7); ctx.fill();
        ctx.strokeStyle = `rgba(255,255,255,${f})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(c.x, c.y, def.range * (1 + 0.25 * (1 - f)), 0, 7); ctx.stroke();
      }
    }
  } },
  fly: { mark: markSegs, ret: 1, stopT: def => def.dur, slash(ctx, e, e0, anim, def, col) {
    const life = def.dur + 0.08, k = clamp(anim.t / def.dur, 0, 1), fade = clamp(1 - (anim.t - def.dur) / 0.08, 0, 1);
    if (anim.t < life) for (const off of def.dirs || [0]) {
      const q = anim.a + off, d = (def.back ? 1 - k : k) * animLen(anim, def, q), x = e.x + Math.cos(q) * d, y = e.y + Math.sin(q) * d;
      ctx.save(); ctx.translate(x, y); ctx.rotate(q);
      ctx.strokeStyle = `rgba(${col},${fade})`; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(-8, 0, def.width, -1.1, 1.1); ctx.stroke();
      ctx.fillStyle = `rgba(${col},${0.3 * fade})`; ctx.beginPath(); ctx.arc(-8, 0, def.width, -1.1, 1.1); ctx.arc(-14, 0, def.width * 0.8, 1.1, -1.1, true); ctx.fill();
      ctx.restore();
    }
  } },
  lob: {},
};

// 月牙刀光：從起點掃到現在的角度；尾巴尖、刀頭最粗（快掃完時刀頭收尖），外緣是刀的長度；裡面多一道細的弧當殘影
// 白色是刀，內緣那一圈用牌的顏色（有狀態的牌看得出來）；收招時整片變細、變淡
function swingArc(ctx, x, y, sw, def, col) {
  const R1 = def.range, W0 = R1 * (def.heavy || def.big ? 0.42 : 0.3) * (0.4 + 0.6 * sw.fade), span = sw.cur - sw.start, N = 28;
  if (Math.abs(span) < 0.02) return;
  const th = t => W0 * (t < 0.8 ? Math.pow(t / 0.8, 1.3) : Math.sqrt(Math.max(0, 1 - (t - 0.8) / 0.2)) * 0.7 + 0.3 * (1 - (t - 0.8) / 0.2));
  const pt = (t, r) => { const q = sw.start + span * t; return [x + Math.cos(q) * r, y + Math.sin(q) * r]; };
  ctx.globalCompositeOperation = 'source-over';
  const path = (w) => { ctx.beginPath(); for (let i = 0; i <= N; i++) ctx.lineTo(...pt(i / N, R1)); for (let i = N; i >= 0; i--) ctx.lineTo(...pt(i / N, R1 - th(i / N) * w)); ctx.closePath(); };
  ctx.fillStyle = `rgba(${col},${0.9 * sw.fade})`; path(1.25); ctx.fill();
  ctx.fillStyle = `rgba(255,255,255,${sw.fade})`; path(1); ctx.fill();
  ctx.strokeStyle = `rgba(255,255,255,${0.7 * sw.fade})`; ctx.lineWidth = 2;
  ctx.beginPath(); for (let i = 6; i <= N - 4; i++) ctx.lineTo(...pt(i / N, R1 * 0.62)); ctx.stroke();
  ctx.globalCompositeOperation = 'lighter';
}

// ---------- 敵人（墓穴的怪：側面站著畫，腳在 (0,0)，朝左就翻面；跟 drawHero 一樣） ----------
//   MON_LOOK 顏色、size 畫的倍率（只放大圖，打得到的範圍還是 e.r；原本照 r 畫太小，屍蟲只有幾點）；MON_ART[種類](ctx, r, L, 狀態) 畫身體（往右的樣子，眼睛的位置回傳給外面畫發光）
//   狀態 k = { t 時間, fl 被打閃白, wind 正在蓄力, stun 暈, walk 走路的擺動 -1～1 }
// size：圖放大幾倍（打得到的範圍照 ENEMIES 的 r，不跟著變）；整隻要放得進自己那一級的框（FRAME：一般 48、精英 80）
const MON_LOOK = {
  mite: { size: 1.44, body: '#e6dac0', dark: '#8f7f66', eye: '#ff4a3d' },                      // 屍蟲：白白的大蛆
  charger: { size: 1, body: '#4e3c32', dark: '#1e1712', shell: '#8a5e3a', eye: '#ff8a3d' }, // 屍甲蟲：有角的黑甲蟲
  shield: { size: 1.14, body: '#e3d9c6', dark: '#8f8470', shell: '#6a4a2a', rim: '#a89880', eye: '#7affd8' },   // 骷髏盾兵
  spitter: { size: 1.6, body: '#8c9c56', dark: '#4a5a2a', sac: '#b6ff3d', eye: '#ffd84d' },   // 吐酸蟲：立起來的幼蟲，背上一包酸
  bomber: { size: 1.6, body: '#8f9a7a', dark: '#4a553c', sac: '#9cff5a', eye: '#ff4a3d' },    // 爆屍：脹起來的屍體
  leaper: { size: 1, body: '#5e4a5c', dark: '#3a2c38', mark: '#e0304a', eye: '#ff3d5c' },   // 墓穴蜘蛛
  lich: { size: 1.55, body: '#3c2a52', dark: '#22182e', bone: '#d8ccb4', orb: '#c08cff', eye: '#d6a8ff' },     // 屍巫：紫袍、骷髏臉、法杖
  butcher: { size: 1.21, body: '#b88a78', dark: '#6a4a40', apron: '#7a6a58', blood: '#8a1a1e', eye: '#ffcf4a' },   // 縫屍屠夫：縫起來的大塊頭、圍裙、肉鉤
  brood: { size: 1.06, body: '#a89a6a', dark: '#5a5030', sac: '#d8d49a', vein: '#8aa040', eye: '#ff6a3d' },     // 孵化母蟲：拖著大肚子的蟲
  horn: { size: 1, body: '#3e3028', dark: '#1a1410', shell: '#6a4428', soft: '#e89a8a', eye: '#ff8a3d' },   // 巨角甲蟲
  bones: { size: 1.35, body: '#e3d9c6', dark: '#8f8470', eye: '#c08cff' },                                     // 骷髏兵（屍巫叫的）
  egg: { size: 1.4, body: '#d8d49a', dark: '#9a9860', vein: '#8aa040', eye: '#000000', noEye: 1 },               // 蟲卵
};
// 填色＋墨線的橢圓（怪的身體都用這個拼）
function blob(ctx, x, y, rx, ry, fill) { ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fill(); ctx.stroke(); }
const MON_ART = {
  mite(ctx, r, L, k) {
    for (let i = 3; i >= 1; i--) blob(ctx, -i * r * 0.62 + r * 0.3, -r * 0.42 + Math.sin(k.t * 14 - i) * 1.2, r * (0.62 - i * 0.06), r * 0.42, k.fl ? '#fff' : L.body);
    blob(ctx, r * 0.55, -r * 0.45, r * 0.42, r * 0.4, k.fl ? '#fff' : L.dark);
    return [r * 0.72, -r * 0.55];
  },
  charger(ctx, r, L, k) {
    ctx.strokeStyle = INK; ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) { const x = -r * 0.6 + i * r * 0.55, sw = k.walk * (i % 2 ? 3 : -3); ctx.beginPath(); ctx.moveTo(x, -r * 0.5); ctx.lineTo(x + sw - 3, -r * 0.2); ctx.lineTo(x + sw, 0); ctx.stroke(); }
    ctx.lineWidth = 2.5;
    blob(ctx, -r * 0.1, -r * 0.75, r * 1.1, r * 0.62, k.fl ? '#fff' : L.shell);
    ctx.strokeStyle = L.dark; ctx.beginPath(); ctx.moveTo(-r * 1.1, -r * 0.8); ctx.quadraticCurveTo(-r * 0.1, -r * 0.95, r * 0.9, -r * 0.72); ctx.stroke(); ctx.strokeStyle = INK;
    blob(ctx, r * 0.95, -r * 0.55, r * 0.38, r * 0.34, k.fl ? '#fff' : L.body);
    ctx.fillStyle = k.fl ? '#fff' : '#e8d8c0'; ctx.beginPath(); ctx.moveTo(r * 1.1, -r * 0.75); ctx.lineTo(r * 1.75, -r * 1.35); ctx.lineTo(r * 1.3, -r * 0.6); ctx.closePath(); ctx.fill(); ctx.stroke();
    return [r * 1.12, -r * 0.55];
  },
  shield(ctx, r, L, k) {
    const bone = k.fl ? '#fff' : L.body, st = k.walk * 2;
    ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * r * 0.18, -r * 0.95); ctx.lineTo(s * r * 0.22 + s * st, 0); ctx.stroke(); }
    ctx.strokeStyle = bone; ctx.lineWidth = 2.5;
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * r * 0.18, -r * 0.95); ctx.lineTo(s * r * 0.22 + s * st, 0); ctx.stroke(); }
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    // 肋骨
    ctx.fillStyle = bone; ctx.beginPath(); ctx.roundRect(-r * 0.36, -r * 1.85, r * 0.72, r * 0.9, 5); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = L.dark; ctx.lineWidth = 2; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-r * 0.28, -r * (1.62 - i * 0.22)); ctx.lineTo(r * 0.28, -r * (1.62 - i * 0.22)); ctx.stroke(); }
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    blob(ctx, r * 0.05, -r * 2.22, r * 0.42, r * 0.4, bone);
    ctx.fillStyle = INK; ctx.fillRect(r * 0.08, -r * 2.3, r * 0.18, r * 0.16); ctx.fillRect(-r * 0.18, -r * 2.3, r * 0.14, r * 0.16);
    // 盾：拿在前面（被打暈時垂下來）
    ctx.save(); ctx.translate(r * 0.62, -r * 1.25); if (k.stun) { ctx.translate(0, r * 0.45); ctx.rotate(0.7); }
    blob(ctx, 0, 0, r * 0.34, r * 0.8, k.fl ? '#fff' : L.shell);
    ctx.strokeStyle = L.rim; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.26, r * 0.7, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = L.rim; ctx.beginPath(); ctx.arc(0, 0, r * 0.12, 0, 7); ctx.fill();
    ctx.restore();
    return [r * 0.18, -r * 2.22];
  },
  spitter(ctx, r, L, k) {
    const b = k.fl ? '#fff' : L.body, puff = k.wind ? 1.15 + 0.1 * Math.sin(k.t * 30) : 1;
    blob(ctx, -r * 0.45, -r * 0.4, r * 0.8, r * 0.42, b);
    blob(ctx, -r * 0.05, -r * 0.95, r * 0.55, r * 0.48, b);
    blob(ctx, -r * 0.45, -r * 1.05, r * 0.36 * puff, r * 0.36 * puff, k.fl ? '#fff' : L.sac);
    blob(ctx, r * 0.35, -r * 1.5, r * 0.46, r * 0.42, k.fl ? '#fff' : L.dark);
    ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(r * 0.75, -r * 1.42, r * 0.14, r * 0.18, 0, 0, 7); ctx.fill();
    return [r * 0.5, -r * 1.65];
  },
  bomber(ctx, r, L, k) {
    const on = k.wind && Math.sin(k.t * 40) > 0, puff = k.wind ? 1.15 : 1, sk = on ? '#ffffff' : k.fl ? '#fff' : L.body;
    ctx.strokeStyle = INK; ctx.lineWidth = 4;
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * r * 0.35, -r * 0.6); ctx.lineTo(s * r * 0.4 + s * k.walk * 2, 0); ctx.stroke(); }
    ctx.lineWidth = 2.5;
    blob(ctx, 0, -r * 1.25, r * 1.0 * puff, r * 0.95 * puff, sk);
    for (const [x, y, q] of [[0.35, -1.5, 0.22], [-0.4, -1.1, 0.18], [0.1, -0.85, 0.15]]) { ctx.fillStyle = on ? '#ff6a3d' : L.sac; ctx.beginPath(); ctx.arc(x * r, y * r, q * r * puff, 0, 7); ctx.fill(); }
    blob(ctx, r * 0.15, -r * 2.35, r * 0.4, r * 0.38, k.fl ? '#fff' : L.dark);
    return [r * 0.32, -r * 2.4];
  },
  leaper(ctx, r, L, k) {
    // 腳：一邊 4 隻往上拱再落地（後面那邊畫暗一點）
    for (const [col, off] of [[L.dark, -2], [L.body, 0]]) {
      ctx.strokeStyle = col; ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) { const x0 = -r * 0.2 + i * r * 0.25 + off, sp = (i - 1.5), sw = k.walk * (i % 2 ? 2 : -2); ctx.beginPath(); ctx.moveTo(x0, -r * 0.7); ctx.lineTo(x0 + sp * r * 0.5, -r * 1.45); ctx.lineTo(x0 + sp * r * 0.95 + sw, 0); ctx.stroke(); }
    }
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    blob(ctx, -r * 0.55, -r * 0.85, r * 0.75, r * 0.6, k.fl ? '#fff' : L.body);
    ctx.fillStyle = L.mark; ctx.beginPath(); ctx.moveTo(-r * 0.7, -r * 1.1); ctx.lineTo(-r * 0.4, -r * 1.1); ctx.lineTo(-r * 0.7, -r * 0.6); ctx.lineTo(-r * 0.4, -r * 0.6); ctx.closePath(); ctx.fill();
    blob(ctx, r * 0.35, -r * 0.7, r * 0.45, r * 0.38, k.fl ? '#fff' : L.dark);
    return [r * 0.62, -r * 0.8];
  },
};
Object.assign(MON_ART, {
  lich(ctx, r, L, k) {
    const b = k.fl ? '#fff' : L.body, up = k.wind ? 1 : 0, bob = Math.sin(k.t * 3) * 2;
    ctx.translate(0, bob - 4);   // 飄著
    ctx.fillStyle = b; ctx.beginPath(); ctx.moveTo(-r * 0.75, 0); ctx.lineTo(-r * 0.4, -r * 1.9); ctx.lineTo(r * 0.45, -r * 1.9); ctx.lineTo(r * 0.8, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = L.dark; for (let i = -2; i <= 2; i++) ctx.fillRect(i * r * 0.3 - 2, -4, 4, 4 + (i % 2 ? 2 : 0));
    blob(ctx, r * 0.05, -r * 2.2, r * 0.5, r * 0.5, b);   // 兜帽
    blob(ctx, r * 0.18, -r * 2.15, r * 0.3, r * 0.32, k.fl ? '#fff' : L.bone);   // 臉
    ctx.fillStyle = INK; ctx.fillRect(r * 0.1, -r * 2.25, r * 0.12, r * 0.12); ctx.fillRect(r * 0.28, -r * 2.25, r * 0.12, r * 0.12);
    // 法杖：唸咒時舉高、杖頭發光
    const sx = r * 0.75, sy = -r * (1.3 + up * 0.5);
    ctx.strokeStyle = '#5a4030'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(sx, sy + r * 1.4); ctx.lineTo(sx, sy - r * 0.6); ctx.stroke(); ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    blob(ctx, sx, sy - r * 0.75, r * 0.2 * (1 + up * 0.3), r * 0.2 * (1 + up * 0.3), k.fl ? '#fff' : L.orb);
    if (up) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, sx, sy - r * 0.75, L.orb, r * 0.8); ctx.globalCompositeOperation = 'source-over'; }
    return [r * 0.32, -r * 2.2];
  },
  butcher(ctx, r, L, k) {
    const b = k.fl ? '#fff' : L.body, st = k.walk * 3;
    ctx.lineWidth = 6; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * r * 0.3, -r * 0.7); ctx.lineTo(s * r * 0.35 + s * st, 0); ctx.stroke(); }
    ctx.lineWidth = 2.5;
    blob(ctx, 0, -r * 1.25, r * 0.95, r * 0.8, b);   // 肚子
    ctx.fillStyle = k.fl ? '#fff' : L.apron; ctx.beginPath(); ctx.moveTo(r * 0.05, -r * 1.7); ctx.lineTo(r * 0.75, -r * 1.5); ctx.lineTo(r * 0.7, -r * 0.55); ctx.lineTo(r * 0.0, -r * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = L.blood; ctx.fillRect(r * 0.2, -r * 1.1, r * 0.3, r * 0.12); ctx.fillRect(r * 0.4, -r * 0.85, r * 0.15, r * 0.2);
    // 縫線
    ctx.strokeStyle = L.dark; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-r * 0.7, -r * 1.6); ctx.lineTo(-r * 0.2, -r * 0.8); ctx.stroke();
    for (let i = 0; i < 5; i++) { const x = -r * 0.7 + i * r * 0.12, y = -r * 1.6 + i * r * 0.16; ctx.beginPath(); ctx.moveTo(x - 4, y + 3); ctx.lineTo(x + 4, y - 3); ctx.stroke(); }
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    blob(ctx, r * 0.25, -r * 2.15, r * 0.38, r * 0.34, b);   // 小頭
    // 手上的鉤子（丟出去時手上空的）
    if (!k.hook) {   // 舉在手上（肩膀高、身體外側）：拳頭握著木柄，鐵跟木柄一樣寬一路往下、再彎成 J、越來越細收成朝上的尖端（掛在下面會像尾巴）
      const hx = -r * 1.15, hy = -r * 1.8, by = -r * 1.3, R = r * 0.32, cx = hx - R, steel = k.fl ? '#fff' : '#a8a8a8';
      ctx.lineCap = 'round'; ctx.strokeStyle = steel;
      { // 整支一個外形：桿子跟木柄一樣寬（3），彎過去前半段一樣寬、後半段平均收成尖點；一次填滿，分段畫的話接縫會鼓起來
        const A = Math.PI + 0.75, C = [];   // 中線：桿子往下，再從桿子底下順時針彎過底部、到左邊往上
        for (let i = 0; i <= 4; i++) C.push([hx, hy + (by - hy) * i / 4, 3]);
        for (let i = 1; i <= 40; i++) { const t = i / 40, a = A * t; C.push([cx + Math.cos(a) * R, by + Math.sin(a) * R, t < 0.5 ? 3 : 3 * (1 - t) / 0.5]); }   // 前半段一樣寬，後半段平均收細到尖點
        const L = [], Rt = [];
        C.forEach((p, i) => { const q0 = C[Math.max(0, i - 1)], q1 = C[Math.min(C.length - 1, i + 1)], dx = q1[0] - q0[0], dy = q1[1] - q0[1], d = Math.hypot(dx, dy) || 1, nx = -dy / d * p[2] / 2, ny = dx / d * p[2] / 2;
          L.push([p[0] + nx, p[1] + ny]); Rt.push([p[0] - nx, p[1] - ny]); });
        ctx.fillStyle = steel; ctx.beginPath(); L.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); for (let i = Rt.length - 1; i >= 0; i--) ctx.lineTo(...Rt[i]); ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = b; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-r * 0.75, -r * 1.55); ctx.lineTo(hx, hy); ctx.stroke();   // 手臂
      ctx.lineCap = 'butt'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
      ctx.fillStyle = k.fl ? '#fff' : '#5a3a22'; ctx.fillRect(hx - 1.5, hy - r * 0.22, 3, r * 0.3);   // 握把（細的木柄，在鐵的上面）
      ctx.fillStyle = b; ctx.beginPath(); ctx.arc(hx, hy, r * 0.075, 0, 7); ctx.fill(); ctx.stroke();   // 拳頭
    }
    // 大菜刀：大砍蓄力時舉起來
    ctx.save(); ctx.translate(r * 0.9, -r * 1.3); ctx.rotate(k.slash ? -1.3 : 0.4);
    ctx.fillStyle = '#5a4030'; ctx.fillRect(-3, 0, 6, r * 0.5);
    ctx.fillStyle = k.fl ? '#fff' : '#c8c8c8'; ctx.beginPath(); ctx.rect(-r * 0.25, -r * 0.75, r * 0.5, r * 0.75); ctx.fill(); ctx.stroke();
    ctx.restore();
    return [r * 0.4, -r * 2.2];
  },
  brood(ctx, r, L, k) {
    const b = k.fl ? '#fff' : L.body, puff = k.wind ? 1.12 + 0.05 * Math.sin(k.t * 30) : 1 + 0.03 * Math.sin(k.t * 3);
    ctx.lineWidth = 4;
    for (let i = 0; i < 4; i++) { const x = -r * 0.2 + i * r * 0.32, sw = k.walk * (i % 2 ? 2 : -2); ctx.beginPath(); ctx.moveTo(x, -r * 0.4); ctx.lineTo(x + sw + 4, -r * 0.15); ctx.lineTo(x + sw, 0); ctx.stroke(); }
    ctx.lineWidth = 2.5;
    blob(ctx, -r * 0.55, -r * 0.7, r * 0.95 * puff, r * 0.65 * puff, k.fl ? '#fff' : L.sac);   // 大肚子（卵袋）
    ctx.strokeStyle = L.vein; ctx.lineWidth = 2;
    for (const [a, c] of [[-1.1, -0.9], [-0.6, -1.0], [-0.2, -0.75]]) { ctx.beginPath(); ctx.moveTo(r * a, -r * 0.35); ctx.quadraticCurveTo(r * (a + 0.2), -r * 0.8, r * c * 0.5, -r * 1.15); ctx.stroke(); }
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    blob(ctx, r * 0.45, -r * 0.6, r * 0.5, r * 0.45, b);
    blob(ctx, r * 0.85, -r * 0.55, r * 0.32, r * 0.3, k.fl ? '#fff' : L.dark);
    return [r * 1.0, -r * 0.62];
  },
  horn(ctx, r, L, k) {
    ctx.strokeStyle = INK; ctx.lineWidth = 4;
    for (let i = 0; i < 3; i++) { const x = -r * 0.6 + i * r * 0.55, sw = k.walk * (i % 2 ? 4 : -4); ctx.beginPath(); ctx.moveTo(x, -r * 0.5); ctx.lineTo(x + sw - 4, -r * 0.2); ctx.lineTo(x + sw, 0); ctx.stroke(); }
    ctx.lineWidth = 2.5;
    if (k.open) {   // 殼打開：兩片翹起來，露出粉紅的軟肉（打這裡兩倍）
      blob(ctx, -r * 0.1, -r * 0.7, r * 1.0, r * 0.5, k.fl ? '#fff' : L.soft);
      ctx.globalCompositeOperation = 'lighter'; glow(ctx, -r * 0.1, -r * 0.75, '#ff6a6a', r * 0.6 + 4 * Math.sin(k.t * 10)); ctx.globalCompositeOperation = 'source-over';
      for (const s of [-1, 1]) { ctx.save(); ctx.translate(-r * 0.1 + s * r * 0.5, -r * 0.95); ctx.rotate(s * 0.9); blob(ctx, 0, -r * 0.3, r * 0.35, r * 0.6, L.shell); ctx.restore(); }
    } else {
      blob(ctx, -r * 0.1, -r * 0.75, r * 1.15, r * 0.66, k.fl ? '#fff' : L.shell);
      ctx.strokeStyle = L.dark; ctx.beginPath(); ctx.moveTo(-r * 1.15, -r * 0.8); ctx.quadraticCurveTo(-r * 0.1, -r * 1.0, r * 0.95, -r * 0.72); ctx.stroke(); ctx.strokeStyle = INK;
    }
    blob(ctx, r * 0.95, -r * 0.55, r * 0.42, r * 0.38, k.fl ? '#fff' : L.body);
    // 大角：往前再往上彎
    ctx.fillStyle = k.fl ? '#fff' : '#e8d8c0'; ctx.beginPath(); ctx.moveTo(r * 1.1, -r * 0.8); ctx.quadraticCurveTo(r * 1.9, -r * 0.9, r * 2.0, -r * 1.7); ctx.quadraticCurveTo(r * 1.6, -r * 1.0, r * 1.3, -r * 0.55); ctx.closePath(); ctx.fill(); ctx.stroke();
    return [r * 1.15, -r * 0.6];
  },
  bones(ctx, r, L, k) {
    const bone = k.fl ? '#fff' : L.body, st = k.walk * 2;
    ctx.strokeStyle = bone; ctx.lineWidth = 3;
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * r * 0.18, -r * 0.9); ctx.lineTo(s * r * 0.22 + s * st, 0); ctx.stroke(); }
    ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.fillStyle = bone; ctx.beginPath(); ctx.roundRect(-r * 0.32, -r * 1.7, r * 0.64, r * 0.8, 4); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = L.dark; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-r * 0.25, -r * (1.5 - i * 0.2)); ctx.lineTo(r * 0.25, -r * (1.5 - i * 0.2)); ctx.stroke(); }
    ctx.strokeStyle = bone; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(r * 0.3, -r * 1.5); ctx.lineTo(r * 0.8, -r * 1.2 + st); ctx.stroke();   // 伸出來的手
    ctx.strokeStyle = INK; ctx.lineWidth = 2;
    blob(ctx, r * 0.05, -r * 2.05, r * 0.4, r * 0.38, bone);
    ctx.fillStyle = INK; ctx.fillRect(r * 0.08, -r * 2.12, r * 0.16, r * 0.14); ctx.fillRect(-r * 0.16, -r * 2.12, r * 0.12, r * 0.14);
    return [r * 0.16, -r * 2.06];
  },
  egg(ctx, r, L, k) {
    const near = clamp(k.age / ENEMIES.egg.hatch, 0, 1), wob = near > 0.6 ? Math.sin(k.t * (10 + near * 30)) * near * 0.25 : 0;
    ctx.rotate(wob);
    blob(ctx, 0, -r * 0.85, r * 0.7, r * 0.9, k.fl ? '#fff' : L.body);
    ctx.strokeStyle = L.vein; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-r * 0.4, -r * 0.4); ctx.quadraticCurveTo(-r * 0.1, -r * 1.0, r * 0.2, -r * 1.5); ctx.stroke();
    ctx.fillStyle = `rgba(60,40,20,${0.2 + 0.5 * near})`; ctx.beginPath(); ctx.ellipse(r * 0.05, -r * 0.9, r * 0.35 * near, r * 0.5 * near, 0, 0, 7); ctx.fill();   // 裡面的蟲影越來越大
    ctx.strokeStyle = INK;
    return [0, -r * 0.85];
  },
});
// 剛生出來：腳下一圈（不透明，畫在白邊的小圖外面，不然會被當成身體描邊）
function spawnRing(ctx, e, v) {
  if (!(e.spawnT > 0)) return;
  const k = 1 - e.spawnT / 0.8, r = e.r + 14 * (1 - k);
  ctx.strokeStyle = `rgba(182,255,92,${0.4 + 0.4 * Math.sin(W.t * 20)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(v.x, v.y, r, r * CFG.VIEW.tilt, 0, 0, 7); ctx.stroke();
}
// 怪：位置用這一幀已經平滑過的（drawStanding 先算，白邊的小圖跟圖才會對齊）
function drawEnemy(ctx, e) {
  const v0 = viewPos(e), L = MON_LOOK[e.type], r = e.r;
  const v = e.held && !e.held.pin ? { x: v0.x, y: v0.y - r * 0.6 } : v0;   // 鏟子上的怪：被舉起來
  if (e.spawnT > 0) ctx.globalAlpha = (1 - e.spawnT / 0.8) * 0.6;
  const shake = e.st === 'wind' && (e.type === 'charger' || e.type === 'bomber') ? rand(-2, 2) : 0;
  const lift = e.type === 'leaper' && e.st === 'act' ? Math.sin(clamp(e.t / ENEMIES.leaper.air, 0, 1) * Math.PI) * 40 : 0;
  const face = Math.cos(e.a) < 0 ? -1 : 1, still = e.stun > 0 || e.spawnT > 0;
  const st = { t: W.t + e.id, age: e.t, fl: e.flash > 0, wind: e.st === 'wind', stun: e.stun > 0, open: e.open > 0, hook: e.st === 'hook', slash: e.st === 'slash', walk: still ? 0 : Math.sin(W.t * 14 + e.id) };
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(v.x, v.y, r * 1.1 * L.size, r * 0.45 * L.size, 0, 0, 7); ctx.fill();
  // 用圖：動作切成一秒 8 格、2 秒一輪（每隻錯開），同一格同一張圖
  const fr = (Math.floor(W.t * 8) + e.id * 3) % 16, kq = Object.assign({}, st, { t: fr / 8, walk: Math.round(st.walk * 2) / 2, age: Math.min(4, Math.floor(st.age * 8) / 8) });
  const key = `m|${e.type}|${r}|${kq.fl ? 1 : 0}${kq.wind ? 1 : 0}${kq.stun ? 1 : 0}${kq.open ? 1 : 0}${kq.hook ? 1 : 0}${kq.slash ? 1 : 0}|${kq.walk}|${fr}|${e.type === 'egg' ? kq.age : 0}|${still ? 1 : 0}`;
  const spr = spriteOf(key, r * L.size * 2.2, g => {
    g.scale(L.size, L.size); g.lineWidth = 2.5; g.strokeStyle = INK; g.lineJoin = 'round'; g.lineCap = 'round';
    const eye = MON_ART[e.type](g, r, L, kq);
    if (!L.noEye) { g.fillStyle = still ? '#5a4a40' : L.eye; g.fillRect(eye[0] - 1.5, eye[1] - 1.5, 3, 3); }
    return eye;
  }, { frame: frameBox(monFrame(e.type)) });
  ctx.save(); ctx.translate(v.x + shake, v.y - lift); ctx.scale(face, 1);
  blit(ctx, spr, 0, 0);
  // 眼睛發光（不在圖上：光是半透明的）：看得出牠面向哪邊、還醒著（暈了就暗掉）
  if (!L.noEye && !still) { const eye = spr.data; ctx.globalCompositeOperation = 'lighter'; glow(ctx, eye[0] * L.size, eye[1] * L.size, L.eye, 3 + r * 0.12); ctx.globalCompositeOperation = 'source-over'; }
  ctx.restore();
  ctx.globalAlpha = 1;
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
  const spr = spriteOf(`dummy|${lean}|${fl}`, 32, g => {
    const px = (x, y) => g.fillRect((x - K.foot[0]) / P, (y - K.foot[1]) / P, 1 / P, 1 / P);
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(-9 / P, -2 / P, 18 / P, 3 / P);   // 平的像素影子
    K.px.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '.') return;
      g.fillStyle = fl && ch !== 'K' && ch !== 'E' ? '#ffffff' : K.pal[ch];
      px(x + (y < K.body ? Math.round(lean * (K.body - y) / K.body) : 0), y);
    }));
  }, { raw: true });
  ctx.save(); upright(ctx, v.x, v.y);
  blit(ctx, spr, v.x, v.y - lift);
  if (d.buried > 0) drawMound(ctx, v, d.r);
  if (d.frozen > 0) drawIce(ctx, v, d.r);
  ctx.restore();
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
function drawEnemyStatus(ctx, e) {
  if (e.spawnT > 0) return;
  const v = R.ease.get((e.type === 'boss' ? 'b' : 'e') + e.id) || e, top = v.y - (e.dummy ? DUMMY_ART.top / CFG.VIEW.worldPx - 10 : e.r) - 14;   // 木樁比怪高：字條放頭上
  if (e.hp < e.maxhp && e.type !== 'boss' && !e.dummy) {
    ctx.fillStyle = '#2a0a12'; ctx.fillRect(v.x - e.r, top + 4, e.r * 2, 4);
    ctx.fillStyle = '#ff5470'; ctx.fillRect(v.x - e.r, top + 4, e.r * 2 * clamp(e.hp / e.maxhp, 0, 1), 4);
  }
  const tags = [];
  if (e.poison > 0) tags.push(['毒' + e.poison, STATUS_C.poison]);
  if (e.chill > 0 && !(e.frozen > 0)) tags.push(['冰' + e.chill, STATUS_C.chill]);   // 暈、凍住由破綻記號表示
  if (e.shock > 0) tags.push(['電', STATUS_C.shock]);
  if (e.vuln > 0) tags.push(['易傷', STATUS_C.vuln]);
  if (e.weak > 0) tags.push(['虛弱', STATUS_C.weak]);
  ctx.font = '900 11px ' + GAME_FONT; ctx.textAlign = 'center';
  let x = v.x - (tags.length - 1) * 17;
  for (const [t, c] of tags) {
    const w = ctx.measureText(t).width + 8;
    ctx.fillStyle = 'rgba(13,10,7,0.8)'; ctx.fillRect(x - w / 2, top - 12, w, 14);
    ctx.fillStyle = c; ctx.fillText(t, x, top - 4);
    x += 34;
  }
  drawGapMark(ctx, e, v, top, tags.length);
}
// 破綻記號：怪能被爆擊的時候頭上一道白月牙（跟爆擊數字後面那道同一種）；王放在圖框頂上、×1.5
const GAP_MARK = { len: 24, thick: 6, up: 14, upTags: 30, boss: 1.5, bob: 2, bobT: 0.6, blinkAt: 0.3, blink: 0.08 };
const gapSeen = new Map();
function drawGapMark(ctx, e, v, top, nTags) {
  const K = GAP_MARK, key = e.type + e.id, gap = gapOf(e), now = performance.now() / 1000;
  if (!gap) { gapSeen.delete(key); return; }
  if (!gapSeen.has(key)) gapSeen.set(key, now);
  if (gap.left < K.blinkAt && Math.floor(now / K.blink) % 2) return;
  const G = 1 / CFG.VIEW.worldPx, boss = e.type === 'boss', sc = boss ? K.boss : 1, t = now - gapSeen.get(key);
  const y = (boss ? v.y - bossTop(e) : top + 4 - (nTags ? K.upTags : K.up) * G) + Math.sin(t / K.bobT * Math.PI * 2) * K.bob * G;
  ctx.save(); ctx.translate(v.x, y); ctx.scale(sc * popScale(t), sc * popScale(t));
  moonPath(ctx, K.len * G, K.thick * G); ctx.lineJoin = 'round'; ctx.lineWidth = 2 * G; ctx.strokeStyle = '#0a0705'; ctx.stroke(); ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.restore();
}
// 王頭頂上：圖框（FRAME.boss）比畫出來的身體高很多，照身體半徑放（量過：2.5 個半徑在蟲母頭頂外面）
const bossTop = b => b.r * 2.5;
// 白月牙（刀光同一種：兩頭尖、中間粗＝thick），左下往右上斜 30°，中心在原點
function moonPath(ctx, len, thick) {
  const L = len / 2, T = thick, c = Math.cos(-Math.PI / 6), s = Math.sin(-Math.PI / 6);
  const P = (x, y) => [x * c - (y + T * 0.6) * s, x * s + (y + T * 0.6) * c];
  ctx.beginPath(); ctx.moveTo(...P(-L, 0)); ctx.quadraticCurveTo(...P(0, -T * 2.2), ...P(L, 0)); ctx.quadraticCurveTo(...P(0, -T * 0.2), ...P(-L, 0)); ctx.closePath();
}
// 跳出：pop 秒內放大到 over 倍再縮回（NUM_ANIM）
function popScale(t, over = NUM_ANIM.over) {
  const K = NUM_ANIM;
  return t < K.pop / 2 ? 0.4 + (over - 0.4) * t / (K.pop / 2) : t < K.pop ? over + (1 - over) * (t - K.pop / 2) / (K.pop / 2) : 1;
}

// 蟲母：屍蟲的母親——後面拖著一大袋卵，前面立起來的上身、大顎；第 2 階段卵袋發紅光
function drawBoss(ctx, b, dt) {
  if (b.kind === 'worm') return drawWorm(ctx, b, dt);
  const v = R.eased('b' + b.id, b.x, b.y, dt), r = b.r;
  const air = b.m && b.m.id === 'pounce' && b.m.st === 'air', lift = air ? Math.sin(clamp(b.m.t / 0.55, 0, 1) * Math.PI) * 50 : 0;
  const face = Math.cos(b.a) < 0 ? -1 : 1, fl = b.flash > 0, wind = !!(b.m && b.m.st === 'wind'), fr = animF(8, 16);
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(v.x, v.y, r * 1.6, r * 0.55, 0, 0, 7); ctx.fill();
  ctx.save(); ctx.translate(v.x, v.y - lift); ctx.scale(face, 1);
  blit(ctx, spriteOf(`B|${r}|${b.phase}|${fl ? 1 : 0}${wind ? 1 : 0}|${fr}`, r * 2.2, g => broodBody(g, r, b.phase, fl, wind, fr / 8), { frame: frameBox(FRAME.boss) }), 0, 0);
  // 卵袋和眼睛的光（半透明，不在圖上）
  ctx.globalCompositeOperation = 'lighter';
  for (const [x, y] of [[-1.15, -0.85], [-0.75, -0.5], [-0.55, -1.0], [-1.35, -0.55]]) bigGlow(ctx, 'boss', 'boss', b, x * r, y * r, b.phase === 2 ? '#ff2a4a' : '#b6ff5c', 7 + Math.sin(W.t * (b.phase === 2 ? 12 : 4) + x * 3) * 2, 0.8);
  for (let i = 0; i < 3; i++) bigGlow(ctx, 'boss', 'boss', b, r * (0.82 + i * 0.1), -r * (1.68 - i * 0.05), '#ffe14d', 4);
  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();
}
// 蟲母的身體（朝右、原點在腳底）：t 是動畫的時間（第幾格 / 8）
function broodBody(ctx, r, phase, fl, wind, t) {
  const walk = Math.sin(t * 6);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // 腳：三對，後面那邊暗
  for (const [col, w, off] of [['#1e1712', 7, -6], [INK, 8, 0]]) for (let i = 0; i < 3; i++) {
    const x0 = -r * 0.1 + i * r * 0.32 + off, sw = walk * (i % 2 ? 5 : -5);
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, -r * 0.7); ctx.lineTo(x0 + (i - 1) * r * 0.35, -r * 1.05); ctx.lineTo(x0 + (i - 1) * r * 0.55 + sw, 0); ctx.stroke();
    if (col === INK) { ctx.strokeStyle = '#5e4a3c'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x0, -r * 0.7); ctx.lineTo(x0 + (i - 1) * r * 0.35, -r * 1.05); ctx.lineTo(x0 + (i - 1) * r * 0.55 + sw, 0); ctx.stroke(); }
  }
  ctx.strokeStyle = INK; ctx.lineWidth = 4;
  // 卵袋
  const sac = phase === 2 ? '#c98a8a' : '#d8c8b4';
  blob(ctx, -r * 0.8, -r * 0.72, r * 1.05, r * 0.7, fl ? '#fff' : sac);
  ctx.strokeStyle = '#9a8470'; ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(-r * 0.4 - i * r * 0.38, -r * 0.72, r * 0.16, r * 0.62 - i * 6, 0, -1.4, 1.4); ctx.stroke(); }
  ctx.strokeStyle = INK; ctx.lineWidth = 4;
  // 上身、頭
  blob(ctx, r * 0.25, -r * 1.05, r * 0.55, r * 0.62, fl ? '#fff' : '#4a2a3e');
  ctx.strokeStyle = '#6e3d5a'; ctx.lineWidth = 3; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(r * 0.0, -r * (1.35 - i * 0.25)); ctx.lineTo(r * 0.55, -r * (1.3 - i * 0.25)); ctx.stroke(); }
  ctx.strokeStyle = INK; ctx.lineWidth = 4;
  blob(ctx, r * 0.78, -r * 1.55, r * 0.42, r * 0.38, fl ? '#fff' : '#2e1a28');
  // 大顎：蓄力時張開
  const jaw = 0.25 + Math.sin(t * 8) * 0.08 + (wind ? 0.3 : 0);
  for (const [col, w] of [[INK, 9], ['#e0c8b0', 4]]) { ctx.strokeStyle = col; ctx.lineWidth = w; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(r * 1.1, -r * 1.5 + s * r * 0.1); ctx.quadraticCurveTo(r * 1.5, -r * 1.5 + s * r * (0.1 + jaw), r * 1.55, -r * 1.5 + s * r * 0.02); ctx.stroke(); } }
  // 眼睛（一排）：底色，光另外畫
  ctx.fillStyle = '#ffe14d'; for (let i = 0; i < 3; i++) ctx.fillRect(r * (0.82 + i * 0.1) - 2, -r * (1.68 - i * 0.05) - 2, 4, 4);
}

function drawBullets(ctx) {
  ctx.globalCompositeOperation = 'lighter';
  for (const e of W.eb) glow(ctx, e.x, e.y, '#ff5a3d', e.r + 3);
  ctx.globalCompositeOperation = 'source-over';
  for (const e of W.eb) blit(ctx, spriteOf(`eb|${e.r}`, e.r, g => { g.fillStyle = '#ffe8d0'; g.beginPath(); g.arc(0, 0, e.r * 0.55, 0, 7); g.fill(); }, { flat: true }), e.x, e.y);
}


const lobPos = o => { const k = clamp(o.t / o.dur, 0, 1); return { x: lerp(o.x0, o.x1, k), y: lerp(o.y0, o.y1, k), h: Math.sin(Math.PI * k) * 50 }; };
function drawOrb(ctx, o) {
  const left = CFG.CARD.orbLife - o.t, a = left < 2 && Math.floor(left * 6) % 2 ? 0.35 : 1, h = 10 + Math.sin(performance.now() / 220 + o.id) * 3;
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(o.x, o.y, 6, 3, 0, 0, 7); ctx.fill();
  bigGlow(ctx, 'o' + o.id, 'loot', o, o.x, o.y - h, '#fff0a0', 16, 0.6 * a);
  ctx.globalAlpha = a; blit(ctx, spriteOf('orb', 6, g => { g.fillStyle = '#fffbe0'; g.beginPath(); g.arc(0, 0, 4.5, 0, 7); g.fill(); }), o.x, o.y - h); ctx.globalAlpha = 1;
}
function drawLobShadow(ctx, o) {
  const p = lobPos(o);
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(p.x, p.y, 7, 4, 0, 0, 7); ctx.fill();
  const L = moveDef(playerBySlot(o.slot), o.key);
  if (L) { ctx.strokeStyle = 'rgba(140,255,90,0.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(o.x1, o.y1, L.r, 0, 7); ctx.stroke(); }
}
function drawLob(ctx, o) {
  const p = lobPos(o);
  blit(ctx, spriteOf('lob', 8, g => { g.fillStyle = '#3c5a3c'; g.beginPath(); g.arc(0, 0, 6, 0, 7); g.fill(); }), p.x, p.y - p.h);
  glow(ctx, p.x, p.y - p.h, '#8cff5a', 7);
  // 埋設：落地後閃，越快炸閃越快
  if (o.fz && o.t >= o.dur) { const left = o.dur + o.fz - o.t; glow(ctx, p.x, p.y, MODES.mine.col, 14, 0.5 + 0.5 * Math.sin(W.t * (12 + 30 * (1 - left / o.fz)))); }
}

function drawFx(ctx) {
  { const PX = CFG.VIEW.worldPx, PY = PX * CFG.VIEW.tilt, F = RUBBLE.fly;   // 碎塊：不發光，1 格黑邊；落地停 stay 秒後分 3 階縮
    for (const c of Fx.chunks) {
      const k = c.land == null ? 1 : 1 - Math.floor(clamp((c.t - c.land - F.stay) / F.fade, 0, 0.99) * 3) / 3, n = Math.max(2, Math.round(c.n * k)), y = c.y - c.z / CFG.VIEW.tilt;
      ctx.fillStyle = INK; ctx.fillRect(c.x - (n / 2 + 1) / PX, y - (n / 2 + 1) / PY, (n + 2) / PX, (n + 2) / PY);
      ctx.fillStyle = c.color; ctx.fillRect(c.x - n / 2 / PX, y - n / 2 / PY, n / PX, n / PY);
    }
    const L = Fx.redLine, k = L ? 1 - (W.t - L.t0) / LINK_FX.red.life : 0;   // 紅：自動追過去的那條線
    if (k > 0) { ctx.globalAlpha = k; ctx.strokeStyle = END_HEX.R; ctx.lineWidth = 1 / PX; ctx.beginPath(); ctx.moveTo(L.x0, L.y0); ctx.lineTo(L.x1, L.y1); ctx.stroke(); ctx.globalAlpha = 1; } }
  ctx.globalCompositeOperation = 'lighter';
  // 碎片：方塊，邊長整數格（像從像素圖上掉下來的），位置照樣平滑
  const PX = CFG.VIEW.worldPx, PY = PX * CFG.VIEW.tilt;
  for (const p of Fx.parts) { ctx.globalAlpha = clamp(p.life / p.max, 0, 1); ctx.fillStyle = p.color; const n = Math.max(1, Math.round(2 * p.size * PX * (0.4 + 0.6 * p.life / p.max))); ctx.fillRect(p.x - n / PX / 2, p.y - n / PY / 2, n / PX, n / PY); }
  for (const r of Fx.rings) { const k = 1 - r.life / r.max; ctx.globalAlpha = 1 - k; ctx.strokeStyle = r.color; ctx.lineWidth = r.wd * (1 - k) + 1; ctx.beginPath(); ctx.arc(r.x, r.y, lerp(r.r0, r.r1, Math.sqrt(k)), 0, 7); ctx.stroke(); }
  for (const a of Fx.arcs) { ctx.globalAlpha = a.life / a.max; ctx.fillStyle = a.c; wedge(ctx, a.x, a.y, a.a, a.r, a.arc); ctx.fill(); }
  // 閃電（連鎖、連動）：折幾下的線
  for (const b of Fx.bolts) {
    ctx.globalAlpha = b.life / b.max; ctx.strokeStyle = b.c || '#ffe14d'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(b.x0, b.y0);
    for (let k = 1; k < 5; k++) ctx.lineTo(lerp(b.x0, b.x1, k / 5) + rand(-9, 9), lerp(b.y0, b.y1, k / 5) + rand(-9, 9));
    ctx.lineTo(b.x1, b.y1); ctx.stroke();
  }
  for (const s of Fx.slashes) { const k = s.life / s.max, dx = Math.cos(s.a) * s.len / 2, dy = Math.sin(s.a) * s.len / 2; ctx.globalAlpha = k; ctx.strokeStyle = s.c; ctx.lineWidth = 2 + 5 * k; ctx.beginPath(); ctx.moveTo(s.x - dx, s.y - dy); ctx.lineTo(s.x + dx, s.y + dy); ctx.stroke(); }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}
// 跳出的字：pop 秒內跳出（放大到 over 倍再縮回），再往上飛 rise（大字 riseBig），飛到 fadeAt 開始淡出
const NUM_ANIM = { pop: 0.12, over: 1.45, overCrit: 1.7, rise: 38, riseBig: 48, fadeAt: 0.55, critMoon: 0.25, critFade: 0.1 };
// 藍的喘裡衝刺沒斷招：衝刺路上留 3 個自己的剪影（接口藍平塗），一個比一個淡
function drawGhosts(ctx, me) {
  const B = Fx.blueGo, G = LINK_FX.ghost, M = ctx.getTransform(), S = RIM.k['p' + me.slot];
  if (B && S && B.n < G.alpha.length && W.t - B.t0 >= B.n * CFG.PLAYER.dash.time / G.alpha.length) {
    const cv = newCv(S.L.width, S.L.height), g = cv.getContext('2d'), c = M.transformPoint({ x: S.x, y: S.y });
    g.drawImage(S.L, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = END_HEX.B; g.fillRect(0, 0, cv.width, cv.height);
    Fx.ghosts.push({ cv, x: S.x, y: S.y, ax: c.x - S.bx, ay: c.y - S.by, al: G.alpha[B.n], t0: W.t }); B.n++;
  }
  if (B && B.n >= G.alpha.length) Fx.blueGo = null;
  Fx.ghosts = Fx.ghosts.filter(q => W.t - q.t0 < G.life);
  if (!Fx.ghosts.length) return;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (const q of Fx.ghosts) { const c = M.transformPoint({ x: q.x, y: q.y }); ctx.globalAlpha = q.al * (1 - (W.t - q.t0) / G.life); ctx.drawImage(q.cv, Math.round(c.x - q.ax), Math.round(c.y - q.ay)); }
  ctx.restore();
}
// 連段數字（自己頭的右上，跟著人）：接上 +1 跳一下；最後一下放大閃白再往上飄掉；斷招變灰往下掉；招自己結束了就淡掉
function drawChainN(ctx, me) {
  const C = Fx.chainN, N = LINK_FX.num, P = CFG.VIEW.worldPx;
  if (!C) return;
  if (!C.fin && !C.cut && !me.combo) Object.assign(C, { cut: true, quiet: true, t0: W.t });
  const t = W.t - C.t0;
  let s = 1, dy = 0, a = 1, col = C.col;
  if (C.fin) { s = t < N.popT ? lerp(N.fin[0], N.fin[1], t / N.popT) : N.fin[1]; const u = clamp((t - N.popT) / N.riseT, 0, 1); dy = -N.rise * u; a = 1 - u; if (t < N.flash) col = '#ffffff'; if (u >= 1) { Fx.chainN = null; return; } }
  else if (C.cut) { const u = clamp(t / N.dropT, 0, 1); dy = C.quiet ? 0 : N.drop * u; a = 1 - u; if (!C.quiet) col = N.dim; if (u >= 1) { Fx.chainN = null; return; } }
  else s = t < N.popT ? lerp(N.pop, 1, t / N.popT) : 1;
  ctx.save(); upright(ctx, me.x, me.y); ctx.translate(me.x + N.dx / P, me.y - (N.head + N.dy - dy) / P); ctx.scale(s, s);
  ctx.globalAlpha = a; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.strokeStyle = '#0a0705'; ctx.lineJoin = 'round';
  const f1 = N.size / P, f2 = N.sub / P, txt = String(C.n);
  ctx.font = `900 ${f1}px ${GAME_FONT}`; const w = ctx.measureText(txt).width; ctx.lineWidth = f1 / 4; ctx.strokeText(txt, 0, 0); ctx.fillStyle = col; ctx.fillText(txt, 0, 0);
  ctx.font = `900 ${f2}px ${GAME_FONT}`; ctx.lineWidth = f2 / 4; ctx.strokeText('連', w + 1 / P, 0); ctx.fillText('連', w + 1 / P, 0);
  ctx.restore();
}
function drawNums(ctx) {
  const K = NUM_ANIM;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  // 字句（連擊打出去、搭箭、空門…）先畫、最多 15 格；傷害數字後畫，永遠在最上層
  const order = Fx.nums.filter(n => typeof n.v === 'string').concat(Fx.nums.filter(n => typeof n.v !== 'string'));
  for (const n of order) {
    const q = n.s && playerBySlot(n.s); if (q) { n.x = q.x + 16; n.y0 = q.y - 40; }   // 回血的數字跟著人（衝刺中喝水，數字才不會留在怪身上）
    const t = n.max - n.life, x = clamp((t - K.pop) / (n.max - K.pop), 0, 1);
    const s = popScale(t, n.cr ? K.overCrit : K.over);
    const y = n.y0 - (n.big ? K.riseBig : K.rise) * (1 - (1 - x) * (1 - x));   // 往上飛、越飛越慢
    ctx.globalAlpha = x < K.fadeAt ? 1 : 1 - (x - K.fadeAt) / (1 - K.fadeAt);
    ctx.save(); upright(ctx, n.x, y); ctx.translate(n.x, y); ctx.scale(s, s);
    const num = typeof n.v !== 'string', fh = (num && n.cr ? (n.big ? 32 : 24) : n.big && num ? 24 : 15) / CFG.VIEW.worldPx; ctx.font = `900 ${fh}px ${GAME_FONT}`;   // 15／24 格高，爆擊大一級 24／32（docs/畫面規範.md 第六節）
    if (num && n.cr && t < K.critMoon + K.critFade) {   // 爆擊：字後面一道白月牙刀光，0.25 秒後淡掉
      const a = ctx.globalAlpha; ctx.globalAlpha = a * clamp(1 - (t - K.critMoon) / K.critFade, 0, 1);
      moonPath(ctx, ctx.measureText(n.v).width * 2 + 24 / CFG.VIEW.worldPx, fh * 0.3); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.globalAlpha = a;
    }
    ctx.lineWidth = typeof n.v === 'string' ? 4 / CFG.VIEW.worldPx : fh / 4; ctx.strokeStyle = '#0a0705'; ctx.strokeText(n.v, 0, 0); ctx.fillStyle = n.c; ctx.fillText(n.v, 0, 0);   // 字句（附近沒有光球…）只描 2px 黑邊
    if (n.g && n.n > 1) {   // 黃的一組合成的數字：字下面一條黃底線（2 格高、1 格黑邊）＋右上「×張數」（10 格高）
      const G = 1 / CFG.VIEW.worldPx, w = ctx.measureText(n.v).width, uy = fh * 0.5;
      ctx.fillStyle = '#0a0705'; ctx.fillRect(-w / 2 - G, uy - G, w + 2 * G, 4 * G); ctx.fillStyle = END_HEX.Y; ctx.fillRect(-w / 2, uy, w, 2 * G);
      ctx.font = `900 ${10 * G}px ${GAME_FONT}`; ctx.lineWidth = 3 * G; ctx.strokeText('×' + n.n, w / 2 + 9 * G, -fh * 0.5); ctx.fillStyle = END_HEX.Y; ctx.fillText('×' + n.n, w / 2 + 9 * G, -fh * 0.5);
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic';
}

// 鑽地巨蟲：頭＋一節一節的身體（跟著頭走過的路）；鑽在地下時只看到土堆在動
const wormTrail = [];
function drawWorm(ctx, b, dt) {
  const v = R.eased('b' + b.id, b.x, b.y, dt), r = b.r, fl = b.flash > 0;
  const last = wormTrail[0];
  if (!last || Math.hypot(last.x - v.x, last.y - v.y) > 6) { wormTrail.unshift({ x: v.x, y: v.y }); if (wormTrail.length > 60) wormTrail.pop(); }
  if (b.under) {   // 鑽在地下：一串土堆（越後面越淡）＋預兆圈
    for (let i = 0; i < 5; i++) { const q = wormTrail[i * 3] || v; ctx.globalAlpha = 0.7 - i * 0.12; blit(ctx, spriteOf(`Wu|${r}|${i}`, r, g => { g.fillStyle = '#785a32'; g.beginPath(); g.ellipse(0, 0, r * (0.9 - i * 0.1), r * (0.6 - i * 0.07), 0, 0, 7); g.fill(); }, { flat: true, raw: true }), q.x, q.y); }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,177,74,0.6)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(v.x, v.y, r * 0.9 + Math.sin(W.t * 12) * 4, 0, 7); ctx.stroke();
    return;
  }
  for (let i = 7; i >= 1; i--) {
    const q = wormTrail[Math.min(wormTrail.length - 1, i * 5)] || v, rr = r * (1 - i * 0.08);
    blit(ctx, spriteOf(`Ws|${r}|${i}|${fl ? 1 : 0}`, rr, g => {
      g.fillStyle = fl ? '#fff' : i % 2 ? '#a89478' : '#c4b294'; g.beginPath(); g.arc(0, 0, rr, 0, 7); g.fill();
      g.fillStyle = '#6e5a44'; g.beginPath(); g.arc(0, 0, rr * 0.35, 0, 7); g.fill();
    }, { flat: true }), q.x, q.y);
  }
  const open = Math.round((0.3 + Math.sin(W.t * 7) * 0.1 + (b.m ? 0.25 : 0)) * 20) / 20;
  const head = spriteOf(`Wh|${r}|${fl ? 1 : 0}|${open}`, r * 1.2, g => {
    g.fillStyle = fl ? '#fff' : '#d4c4a4'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
    g.fillStyle = '#2a1410'; g.beginPath(); g.moveTo(r * 0.2, 0); g.arc(0, 0, r * 0.95, -open, open); g.closePath(); g.fill();
    g.fillStyle = '#ffe0a0'; for (let i = -2; i <= 2; i++) { const a = i * open / 2.5; g.beginPath(); g.moveTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95); g.lineTo(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6 + 3); g.lineTo(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6 - 3); g.fill(); }
  });
  ctx.save(); ctx.translate(v.x, v.y); ctx.rotate(b.a); blit(ctx, head, 0, 0); ctx.restore();
  ctx.globalCompositeOperation = 'lighter';
  bigGlow(ctx, 'boss', 'boss', b, v.x - Math.cos(b.a) * r * 0.4, v.y - Math.sin(b.a) * r * 0.4, b.phase === 2 ? '#ff2a4a' : '#ffb14a', 12 * (1 + Math.sin(W.t * (b.phase === 2 ? 14 : 5)) * 0.2));
  ctx.globalCompositeOperation = 'source-over';
}

// ---------- 房間：門、裂牆、中間的東西、往下一層的洞 ----------
const OBJ_LOOK = {
  chest: { col: '#ffd84d', text: '寶箱', act: '按 E 打開寶箱' },
  fusion: { col: '#d090ff', text: '融合台', act: '按 E 融合' },
  rest: { col: '#6bff8f', text: '休息', act: '按 E 休息' },
  shop: { col: '#4fd1ff', text: '商店', act: '按 E 逛商店' },
  relic: { col: '#ff8ad8', text: '遺物台', act: '按 E 拿遺物' },
};
// 密室照獎勵換字（台座上浮的東西也跟著換：OBJ_ART.relic）
const SECRET_LOOK = { relic: OBJ_LOOK.relic, gem: { col: '#ff8ad8', text: '寶石', act: '按 E 拿寶石' }, upg: { col: '#ff8ad8', text: '強化', act: '按 E 強化一張牌' }, card: { col: '#ff8ad8', text: '牌', act: '按 E 拿牌' } };
// 招式牌＋強化牌的角色看到的（融合台當加格台、密室的寶石和強化那間給強化）
const BOOST_LOOK = { fusion: { col: '#d090ff', text: '加格台', act: '按 E 加強化格' }, gem: { col: '#ff8ad8', text: '強化', act: '按 E 拿強化' }, upg: { col: '#ff8ad8', text: '強化', act: '按 E 拿強化' } };
// 房間中間的東西長什麼樣：原點在物件底部中間，往上是負 y；used 用過了（寶箱打開、營火熄了…）
const OBJ_ART = {
  chest(ctx, col, used) {
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineJoin = 'round';
    ctx.fillStyle = '#7a4a22'; ctx.fillRect(-30, -34, 60, 34); ctx.strokeRect(-30, -34, 60, 34);
    if (used) { ctx.fillStyle = '#1a100a'; ctx.fillRect(-27, -38, 54, 8); ctx.fillStyle = '#7a4a22'; ctx.beginPath(); ctx.roundRect(-30, -62, 60, 22, 6); ctx.fill(); ctx.stroke(); }
    else { ctx.fillStyle = '#8c5a2a'; ctx.beginPath(); ctx.roundRect(-32, -52, 64, 22, [10, 10, 0, 0]); ctx.fill(); ctx.stroke(); }
    ctx.fillStyle = col; ctx.fillRect(-32, -36, 64, 5); ctx.fillRect(-4, -40, 8, 14); ctx.strokeRect(-4, -40, 8, 14);
  },
  shop(ctx, col) {
    ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.fillStyle = '#5a3e26'; ctx.fillRect(-40, -30, 80, 30); ctx.strokeRect(-40, -30, 80, 30);
    ctx.fillStyle = '#3e2c1c'; ctx.fillRect(-36, -78, 6, 48); ctx.fillRect(30, -78, 6, 48);
    for (let i = 0; i < 5; i++) { ctx.fillStyle = i % 2 ? '#e8e0d0' : col; ctx.beginPath(); ctx.moveTo(-44 + i * 17.6, -80); ctx.lineTo(-44 + (i + 1) * 17.6, -80); ctx.lineTo(-44 + (i + 1) * 17.6, -64); ctx.lineTo(-44 + i * 17.6, -64); ctx.fill(); }
    ctx.strokeRect(-44, -80, 88, 16);
    ctx.fillStyle = '#ffd84d'; ctx.beginPath(); ctx.arc(-14, -36, 7, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = POTION_COL; ctx.beginPath(); ctx.arc(14, -38, 8, 0, 7); ctx.fill(); ctx.stroke();
  },
  rest(ctx, col, used, k) {
    ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.fillStyle = '#5a3e26'; ctx.save(); ctx.rotate(0.35); ctx.fillRect(-30, -8, 60, 12); ctx.strokeRect(-30, -8, 60, 12); ctx.restore();
    ctx.save(); ctx.rotate(-0.35); ctx.fillRect(-30, -8, 60, 12); ctx.strokeRect(-30, -8, 60, 12); ctx.restore();
    if (used) return;
    const h = 40 + 6 * k;
    ctx.fillStyle = '#ff9a3d'; ctx.beginPath(); ctx.moveTo(-18, -4); ctx.quadraticCurveTo(-20, -h * 0.6, 0, -h); ctx.quadraticCurveTo(20, -h * 0.6, 18, -4); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffe27a'; ctx.beginPath(); ctx.moveTo(-8, -4); ctx.quadraticCurveTo(-8, -h * 0.4, 0, -h * 0.65); ctx.quadraticCurveTo(8, -h * 0.4, 8, -4); ctx.closePath(); ctx.fill();
  },
  fusion(ctx, col, used, k) {
    ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.fillStyle = '#4a4440'; ctx.beginPath(); ctx.moveTo(-36, 0); ctx.lineTo(-28, -30); ctx.lineTo(28, -30); ctx.lineTo(36, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#5e5650'; ctx.fillRect(-40, -38, 80, 10); ctx.strokeRect(-40, -38, 80, 10);
    for (const [x, s] of [[-14, 1], [14, -1]]) { const y = -62 - (used ? 0 : 5 * k * s); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, y - 14); ctx.lineTo(x + 8, y); ctx.lineTo(x, y + 14); ctx.lineTo(x - 8, y); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  },
  // 密室的台座：上面浮的東西照獎勵換（遺物光球、寶石、強化圖示、牌背），進門前就看得到
  relic(ctx, col, used, k, room) {
    ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.fillStyle = '#6a625a'; ctx.fillRect(-14, -40, 28, 40); ctx.strokeRect(-14, -40, 28, 40);
    ctx.fillStyle = '#857c72'; ctx.fillRect(-22, -48, 44, 10); ctx.strokeRect(-22, -48, 44, 10);
    if (used) return;
    const y = -70 - 5 * k, prize = (room && room.prize) || 'relic';
    if (prize === 'gem') { drawGem(ctx, -16, y - 16, 32, GEM_IDS[(room.seed || 0) % GEM_IDS.length], false); return; }
    if (prize === 'upg') { gemPix(ctx, PX_UP2, -18, y - 18, 3, UPG_COL); return; }
    if (prize === 'card') { drawCardBack(ctx, -16, y - 23, 32, 46); return; }
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, y, 11, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(-4, y - 4, 3, 0, 7); ctx.fill();
  },
};
// 房間入口的佈置：看門口擺什麼就知道這間是什麼（寶箱房散落金幣、商店掛燈籠和木箱、休息有柴堆、融合台長水晶；精英和王房是火盆，在 drawRoom）；普通戰鬥房沒有
//   擺在房間這一側、通路開口的兩邊（站著的東西，upright 之後原點在地上）
const DOOR_DECOR = {
  chest(ctx, s, t) {
    for (const [x, y] of [[-10, 2], [4, 6], [12, -2], [-2, -4], [16, 8]]) { ctx.fillStyle = '#8a6a10'; ctx.fillRect(x * s - 5, y - 2, 10, 5); ctx.fillStyle = '#ffd84d'; ctx.fillRect(x * s - 5, y - 4, 10, 4); }
    ctx.fillStyle = '#fff2a0'; if (Math.sin(t * 3) > 0.6) ctx.fillRect(4 * s - 1, -10, 3, 3);
  },
  shop(ctx, s, t) {
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    ctx.fillStyle = '#6a4a30'; ctx.fillRect(-3, -56, 6, 56); ctx.strokeRect(-3, -56, 6, 56); ctx.fillRect(-3, -56, 18 * s, 5);
    const sw = Math.sin(t * 2) * 2; ctx.fillStyle = '#4fd1ff'; ctx.fillRect(14 * s - 6 + sw, -48, 12, 16); ctx.strokeRect(14 * s - 6 + sw, -48, 12, 16);
    ctx.fillStyle = '#7a5a38'; ctx.fillRect(-22 * s - 12, -18, 24, 18); ctx.strokeRect(-22 * s - 12, -18, 24, 18); ctx.fillStyle = '#5a3e26'; ctx.fillRect(-22 * s - 12, -10, 24, 2);
  },
  rest(ctx, s) {
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    for (const [x, y] of [[-10, 0], [8, 0], [-1, -10]]) { ctx.fillStyle = '#7a5434'; ctx.fillRect(x - 10, y - 8, 20, 9); ctx.strokeRect(x - 10, y - 8, 20, 9); ctx.fillStyle = '#c89a68'; ctx.fillRect(x + 7, y - 7, 3, 7); }
  },
  fusion(ctx, s, t) {
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    for (const [x, h, w] of [[-8, 30, 9], [4, 42, 11], [14, 22, 8]]) { ctx.fillStyle = '#9a58d8'; ctx.beginPath(); ctx.moveTo(x * s - w / 2, 0); ctx.lineTo(x * s, -h); ctx.lineTo(x * s + w / 2, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#e8c0ff'; ctx.fillRect(x * s - 1, -h + 8, 2, h * 0.4); }
  },
};
const DOOR_GLOW = { chest: 0.18, shop: 0.2, rest: 0.25, fusion: 0.25 };
const ROOM_FIRE = { elite: '#ff8a3d', boss: '#ff3d2a' };   // 精英、王房的火盆（角落＋入口兩邊）
function drawDoorDecor(ctx, room, d, dp, [lo, hi]) {   // [lo, hi]：通路在房間邊上的開口（passSpan）
  const art = DOOR_DECOR[room.kind]; if (!art) return;
  const [dx, dy] = DIRS[d], col = ROOM_KINDS[room.kind].col, o = roomOrg(room);
  for (const s of [-1, 1]) {
    const off = s < 0 ? lo - 30 : hi + 30, x = dp.x - dx * 50 + (dy ? off : 0), y = dp.y - dy * 50 + (dx ? off : 0);
    if (!tileOpen(Math.floor((o.x + x) / MT), Math.floor((o.y + y) / MT))) continue;   // 開口旁邊是石頭就不擺
    glow(ctx, x, y - 10, col, 36, DOOR_GLOW[room.kind] + 0.06 * Math.sin(W.t * 4 + s));
    const fr = animF(4, 8, s > 0 ? 3 : 0);
    ctx.save(); upright(ctx, x, y); blit(ctx, spriteOf(`dd|${room.kind}|${s}|${fr}`, 40, g => art(g, s, fr / 4, col)), x, y); ctx.restore();
  }
}
function drawBrazier(ctx, col) { const fr = animF(8, 8); blit(ctx, spriteOf(`br|${col}|${fr}`, 40, g => brazierArt(g, col, fr / 8 * Math.PI * 2 / 9)), 0, 0); }
// 火盆（原點在底部）：t 是動畫的時間
function brazierArt(ctx, col, t) {
  const k = Math.sin(t * 9) * 3;
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.fillStyle = '#3a3230'; ctx.fillRect(-4, -30, 8, 30); ctx.strokeRect(-4, -30, 8, 30);
  ctx.fillStyle = '#5a504a'; ctx.beginPath(); ctx.moveTo(-16, -40); ctx.lineTo(16, -40); ctx.lineTo(10, -28); ctx.lineTo(-10, -28); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-12, -40); ctx.quadraticCurveTo(-12, -58, 0, -68 - k); ctx.quadraticCurveTo(12, -58, 12, -40); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffe27a'; ctx.beginPath(); ctx.moveTo(-5, -40); ctx.quadraticCurveTo(-5, -50, 0, -56 - k); ctx.quadraticCurveTo(5, -50, 5, -40); ctx.closePath(); ctx.fill();
}
// 自己站在哪個東西旁邊（RoomUI 也用：按 E 打開）
function nearObj(p) {
  const room = myRoom(), obj = room && ROOM_KINDS[room.kind].obj;
  return obj && p && !p.down && roomCalm(room) && dist(p, roomMid(room)) < CFG.RUN.objR ? obj : null;
}
// 打架時的柵欄（畫面規範「打架時的柵欄」）：開打 rise 秒分 steps 階長出來（腳下土塊彈起），清完反過來沉下去，平常地上一排小洞；擋路範圍在模擬層，這裡只畫
//   南北向：骨頭柱 hH 格高、每 gapH 格一根、兩條橫肋骨、正中間頂小頭骨；東西向：斜俯視直排的高柱子會疊成一根，改矮骨樁 hV 格高、每 gapV 格一根
const FENCE = { rise: 0.25, steps: 3, hH: 14, gapH: 8, hV: 5, gapV: 12, look: [{ hi: '#d8c9ad', lo: '#9c8d76' }, { hi: '#8a5e3a', lo: '#5a3c24' }] };   // look：每層（第 2 層蟲殼色）
const FENCE_ST = {};   // 房間 id → 開打／清完的時間：畫面自己記，只拿來演動畫
function fenceK(room) {
  const on = !roomCalm(room) && W.room === room.id, S = FENCE_ST[room.id] || (FENCE_ST[room.id] = { on, t: -99 });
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
// 一根柱子（格，錨點在柱腳中間）：h 高幾格、skull 頂頭骨、pop 土塊彈起多高（0＝落在地上）
function fencePost(g, look, h, skull, pop) {
  const P = CFG.VIEW.worldPx, R = (x, y, w, z, c) => { g.fillStyle = c; g.fillRect(x / P, y / P, w / P, z / P); };
  R(-2, -h, 4, h, look.hi); R(1, -h, 1, h, look.lo); R(-2, -h + (h >> 1), 4, 1, look.lo);
  if (h >= 4) { R(-3, -h - 2, 6, 2, look.hi); R(2, -h - 2, 1, 2, look.lo); }   // 骨頭的關節頭
  if (skull) { R(-3, -h - 7, 6, 5, look.hi); R(-2, -h - 5, 1, 1, INK); R(1, -h - 5, 1, 1, INK); R(-1, -h - 3, 2, 1, look.lo); }
  if (pop) { R(-5, 1 - pop, 2, 1, '#2b231c'); R(3, 1 - pop * 1.5, 2, 1, '#2b231c'); }   // 落地後不留（黑邊會把土塊描成一團黑）
}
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
          const P2 = CFG.VIEW.worldPx, xs = at.map((_, i) => (i - (n - 1) / 2) * FENCE.gapH);
          if (H > 6) for (const y of [-H + 4, -4]) { g.fillStyle = look.lo; g.fillRect(xs[0] / P2, y / P2, (xs[n - 1] - xs[0]) / P2, 1 / P2); }
          xs.forEach((x, i) => { g.save(); g.translate(Math.round(x) / P2, 0); fencePost(g, look, H, i === n >> 1 && k >= 1, pop); g.restore(); });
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
    ctx.fillStyle = '#6e6256'; for (const [u, v, s] of [[-14, 10, 3], [6, 16, 2], [18, 8, 2.5]]) ctx.fillRect((horiz ? u : -dx * v) - s / 2, (horiz ? -dy * v : u) - s / 2, s, s * 0.7);   // 碎石：往房間裡
    if (room.hidden === 'n') ctx.translate(0, -MT / 2);   // 北牆有磚面：畫在磚上
    if (!horiz) ctx.rotate(Math.PI / 2);
    const Z = [[-22, -2], [-10, 3], [-2, -3], [8, 2], [20, -1]];
    ctx.lineCap = 'round'; ctx.beginPath(); Z.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.moveTo(-2, -3); ctx.lineTo(1, -10);
    ctx.strokeStyle = 'rgba(16,10,8,0.85)'; ctx.lineWidth = 1.6; ctx.stroke();
    const a = 0.06 + 0.3 * Math.pow(Math.max(0, Math.sin(W.t * 1.1)), 6);   // 偶爾閃一下
    ctx.strokeStyle = `rgba(255,150,220,${a})`; ctx.lineWidth = 0.7; ctx.beginPath(); Z.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
    ctx.restore();
  }
  // 房間中間的東西：畫成看得出是什麼的物件（寶箱、攤子、營火…），從走道看過去就知道隔壁是什麼；用過的變暗
  const obj = ROOM_KINDS[room.kind].obj;
  if (obj && calm) {
    const L = (boostOn(Net.mySlot) && BOOST_LOOK[obj === 'relic' ? room.prize : obj]) || (obj === 'relic' ? SECRET_LOOK[room.prize || 'relic'] : OBJ_LOOK[obj]), used = objLeft(room, Net.mySlot) <= 0 && obj !== 'shop', cx = A.w / 2, cy = A.h / 2, k = 0.5 + 0.5 * Math.sin(W.t * 2.5);
    bigGlow(ctx, 'r' + room.id, 'loot', roomMid(room), cx, cy, L.col, 80, used ? 0.12 : 0.3 + 0.12 * k);
    ctx.globalAlpha = used ? 0.3 : 0.8; ctx.strokeStyle = L.col; ctx.lineWidth = 3; ctx.setLineDash([10, 8]); ctx.lineDashOffset = -W.t * 20; ctx.beginPath(); ctx.arc(cx, cy, 70, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    ctx.globalAlpha = used ? 0.55 : 1;
    const kq = Math.round(k * 6) / 6;
    ctx.save(); upright(ctx, cx, cy); blit(ctx, spriteOf(`o|${obj}|${L.col}|${used ? 1 : 0}|${kq}|${room.prize || ''}|${room.seed || 0}`, 70, g => OBJ_ART[obj](g, L.col, used, kq, room)), cx, cy + 18); ctx.restore();
    ctx.globalAlpha = 1;
    // 自己在這間才寫字；走近了換成按鍵提示
    const near = mineHere && nearObj(me) && !RoomUI.on;
    if (mineHere && !near) onTop(c => { c.save(); upright(c, cx, cy - 92); c.globalAlpha = used ? 0.5 : 1; c.font = '900 15px ' + GAME_FONT; c.textAlign = 'center'; c.lineWidth = 4; c.strokeStyle = '#0a0705'; c.strokeText(L.text, cx, cy - 92); c.fillStyle = L.col; c.fillText(L.text, cx, cy - 92); c.restore(); });
    if (near) keyPrompt(cx, cy - 96, 'E', used ? ((Run.offers[Net.mySlot] || []).length ? '選獎勵' : '用過了（看牌組）') : L.act.replace('按 E ', ''));   // 用過了但還有獎勵沒選：按 E 會先跳獎勵
  }
  // 精英、王房：四個角落的火盆（精英橘火、王房紅火），從走道看過去就知道
  const fire = ROOM_FIRE[room.kind];
  if (fire && !room.stairs) for (const [fx, fy] of firesOf(room).concat(room.kind === 'elite' ? mouthFires(room) : [])) {
    glow(ctx, fx, fy, fire, 60, 0.35 + 0.1 * Math.sin(W.t * 7 + fx));
    ctx.save(); upright(ctx, fx, fy); ctx.translate(fx, fy); drawBrazier(ctx, fire); ctx.restore();
  }
  // 王房打完：中間的洞
  if (room.stairs) {
    const cx = A.w / 2, cy = A.h / 2, k = 0.5 + 0.5 * Math.sin(W.t * 4);
    ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(cx, cy, 44, 0, 7); ctx.fill();
    ctx.strokeStyle = `rgba(255,216,77,${0.5 + 0.5 * k})`; ctx.lineWidth = 5; ctx.stroke();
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
// 一串的名字（黃的一組、融好的牌、接成一招）：最多寫到後面 2 張，再多寫「+N」
const chainName = (c, links) => [c, ...links.slice(0, 2).map(l => l.card)].map(cardName).join('→') + (links.length > 2 ? ` +${links.length - 2}` : '');
// 一招打到一半：下一張是這招的下一下（黃的一組整組寫）；記下來，斷招時畫裂開的那張
function beatPreview(me) {
  const cb = me.combo, segs = cb && cb.beats[cb.i + 1 + cb.skip];
  if (!segs) return null;
  const cs = segs.map(sg => findCard(me.slot, +sg.key.match(/^c(\d+)/)[1])).filter(Boolean);
  return cs.length ? { card: cs[0], links: cs.slice(1).map(card => ({ card })), via: null, beat: 1 } : null;
}
function drawNextCards(ctx, me) {
  const bp = Fx.beatPrev = beatPreview(me), cut = Fx.cutPrev && W.t - Fx.cutPrev.at < 0.3 ? Fx.cutPrev : null;
  const nx = (bp ? [bp] : []).concat(peekCards(me, previewN(me))).slice(0, previewN(me));
  const x0 = me.x + 26;
  let x = x0;
  nx.forEach((n, i) => {
    if (!n.card) return;
    const c = n.card, col = n.big ? '#ffd84d' : '#f3e6cc', sc = i ? 0.75 : 1;   // 名字骨白、不照形狀換色；加大的那張才金
    const im = cardArtImage(c), y = me.y + 20, aw = 36 * sc, ah = aw * ART_H / ART_W;
    ctx.font = `900 ${Math.round(13 * sc)}px ${SERIF_FONT}`;
    // 下一張會用掉連擊：牌名後面寫多打幾點
    // 甲擊：寫護甲會變成多少
    const plus = !i ? realDmg(c, n.hv, me, true) - realDmg(c, n.hv, me, false) : 0;
    const md = CARDS[c.id].mode, name = (n.via ? CARDS[n.via.id].name + '・' : '') + (md ? MODES[md].name + '・' : '') + chainName(c, n.links) + (plus ? ` +${plus}` : '') + (n.ld ? ' 快' : n.hv ? ' 重' : ''), w = aw + ctx.measureText(name).width + 12;
    const over = W.enemies.some(e => { const v = viewPos(e); return v.x > x - e.r && v.x < x + w + e.r && v.y > y - e.r * 2 && v.y < y + ah + 6 + e.r; });
    ctx.globalAlpha = (i ? 0.6 : 1) * (over ? 0.35 : 1);   // 蓋到怪就變淡，看得到底下的怪
    ctx.fillStyle = 'rgba(43,35,28,0.92)'; chamferRect(ctx, x, y, w, ah + 6, 5); ctx.fill();
    ctx.strokeStyle = n.big ? col : '#4a3e32'; ctx.lineWidth = n.big ? 2.5 : 1.5; ctx.stroke();
    if (im.complete) { ctx.imageSmoothingEnabled = false; ctx.drawImage(im, x + 3, y + 3, aw, ah); ctx.imageSmoothingEnabled = true; }
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = col; ctx.fillText(name, x + aw + 7, y + ah / 2 + 3);
    ctx.textBaseline = 'alphabetic'; ctx.globalAlpha = 1;
    x += w + 4;
  });
  // 斷招：被斷掉的那張壓暗、中間一道骨白斜裂痕，0.3 秒淡掉（底下已經換成下一招的第一張）
  if (cut) {
    const c = cut.e.card, im = cardArtImage(c), y = me.y + 20, aw = 36, ah = aw * ART_H / ART_W, k = (W.t - cut.at) / 0.3;
    ctx.font = `900 13px ${SERIF_FONT}`; const name = chainName(c, cut.e.links), w = aw + ctx.measureText(name).width + 14;
    ctx.globalAlpha = 1 - k;
    ctx.fillStyle = '#2b231c'; chamferRect(ctx, x0, y, w, ah + 6, 5); ctx.fill(); ctx.strokeStyle = '#4a3e32'; ctx.lineWidth = 1.5; ctx.stroke();
    if (im.complete) { ctx.imageSmoothingEnabled = false; ctx.drawImage(im, x0 + 3, y + 3, aw, ah); ctx.imageSmoothingEnabled = true; }
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#f3e6cc'; ctx.fillText(name, x0 + aw + 7, y + ah / 2 + 3); ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; chamferRect(ctx, x0, y, w, ah + 6, 5); ctx.fill();
    ctx.strokeStyle = '#f3e6cc'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x0 + w * 0.3, y - 1); ctx.lineTo(x0 + w * 0.48, y + (ah + 6) * 0.45); ctx.lineTo(x0 + w * 0.42, y + (ah + 6) * 0.6); ctx.lineTo(x0 + w * 0.62, y + ah + 7); ctx.stroke();
    ctx.globalAlpha = 1;
  }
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
  fusion: ['.....pp.....', '....pPpp....', '...pPpppp...', '...pPpppp...', '...pPpppp...', '....pPpp....', '.....pp.....', '...SsssS....', '..SssssssS..', '...SsssS....', '..SssssssS..', '............'],
  secret: ['....mmmm....', '...mmwmmm...', '...mwmmmm...', '...mmmmmM...', '....mMMm....', '.....ss.....', '....SssS....', '...SssssS...', '..SssssssS..', '..SSSSSSSS..', '............', '............'],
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
  drawIcon(ctx, r.kind, x, y, s, done ? 0.4 : r.seen ? 1 : 0.55);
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
    if (mine) { ctx.globalAlpha = 0.5 + 0.4 * Math.sin(performance.now() / 200); ctx.strokeStyle = q.color; ctx.beginPath(); ctx.arc(x, y, s * 2, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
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
  if (view.hover != null) {   // 滑鼠指著能去的那間：那間的地板發亮
    const r = Run.rooms[view.hover], [a, b, c, d] = roomTiles(r);
    ctx.fillStyle = '#f3e6cc'; ctx.globalAlpha = 0.25; ctx.beginPath();   // 一個路徑一次填（一格一格填會有接縫）
    for (let j = b; j < d; j++) for (let i = a; i < c; i++) if (M.open(i, j)) ctx.rect((i - i0) * k, (j - j0) * k, k + 0.5, k + 0.5);
    ctx.fill(); ctx.globalAlpha = 1;
  }
  ctx.imageSmoothingEnabled = true;
  for (const r of mapRooms()) { const m = roomMid(r), p = toMap(m.x, m.y); drawRoomIcon(ctx, r, p.x, p.y, 10); }
  drawMapPeople(ctx, toMap, 5, true);
}

// ---------- HUD ----------
// 王、精英的血條：剛扣掉的那段先留骨白再退；half＝刻一條線的位置（王一半發狂）
const HP_TRAIL = { key: '', v: 1, trail: 1, hold: 0, t: 0 };
function hpBar(ctx, w, name, hp, max, bw, key, col, half) {
  const H = HP_TRAIL, now = performance.now() / 1000, dt = Math.min(0.1, now - (H.t || now)), k = clamp(hp / max, 0, 1); H.t = now;
  if (H.key !== key) Object.assign(H, { key, v: k, trail: k, hold: 0 });
  if (k < H.v) H.hold = 0.45;
  H.v = k;
  if (H.hold > 0) H.hold -= dt; else H.trail -= dt * 0.5;
  H.trail = Math.max(H.trail, k);
  const bx = (w - bw) / 2, by = 30;
  plate(ctx, bx - 16, by - 24, bw + 32, 54, null, 12);
  ctx.fillStyle = '#16100c'; ctx.fillRect(bx, by + 4, bw, 14);
  ctx.fillStyle = '#f3e6cc'; ctx.fillRect(bx, by + 4, bw * H.trail, 14);
  ctx.fillStyle = col; ctx.fillRect(bx, by + 4, bw * k, 14);
  if (half) { ctx.fillStyle = '#0d0a07'; ctx.fillRect(bx + bw * half - 1, by + 4, 2, 14); }
  ctx.textAlign = 'left'; ctx.font = `900 17px ${SERIF_FONT}`; ctx.fillStyle = '#f3e6cc'; ctx.fillText(name, bx, by - 8);
  ctx.textAlign = 'right'; ctx.font = '700 13px ' + GAME_FONT; ctx.fillStyle = '#9e9287'; ctx.fillText(`${Math.ceil(hp)} / ${max}`, bx + bw, by - 8);
}
function drawHud(ctx, me) {
  const w = R.w, h = R.h, b = W.boss;
  ctx.textBaseline = 'middle';
  if (Fx.hurtFlash > 0) { const g = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.8); g.addColorStop(0, 'rgba(255,0,40,0)'); g.addColorStop(1, `rgba(255,0,40,${Fx.hurtFlash})`); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); }
  // 上方中間：王戰是王的血條、精英房是精英的血條，其他是房間牌（這間是什麼・還剩什麼）
  if (iFight() && b && b.hp > 0 || W.result && W.result.win) {
    const BB = BOSSES[b ? b.kind : 'mother'] || BOSSES.mother;
    hpBar(ctx, w, BB.name + (b && b.under ? '・地下' : ''), b ? Math.max(0, b.hp) : 0, b ? b.maxhp : 1, Math.min(680, w * 0.55), 'boss', UI_C.blood, BB.phase2);
    if (b) drawStatusIcons(ctx, b, (w - Math.min(680, w * 0.55)) / 2, 64, 16, 8);   // 王身上的狀態：血條左下
  } else {
    const wv = myRoom(), T = wv && ROOM_KINDS[wv.kind], left = W.enemies.length + (W.pending ? W.pending.length : 0);
    const el = wv && W.room === wv.id && W.enemies.find(e => ENEMIES[e.type].elite && e.spawnT <= 0);
    if (el) hpBar(ctx, w, ENEMIES[el.type].name, el.hp, el.maxhp, Math.min(520, w * 0.42), 'e' + el.id, el.open > 0 ? '#ff8a3d' : UI_C.blood);   // 殼打開時變火光＝現在打最痛
    if (el) drawStatusIcons(ctx, el, (w - Math.min(520, w * 0.42)) / 2, 64, 16, 8);
    else if (T) {
      const go = me && me.go, other = W.room != null && W.room !== wv.id && Run.rooms[W.room];
      const sub = go ? `${go.to === 'down' ? '往下一層' : '移動中'}… ${Math.max(0, go.t).toFixed(1)}` : !roomCalm(wv) ? (T.boss ? (W.boss ? '' : '王要來了…') : left ? `剩 ${left} 隻` : '') : wv.stairs ? '跳進中間的洞去下一層' : other ? `隊友在${ROOM_KINDS[other.kind].name}房打架` : '走進門去下一間';
      ctx.font = `900 20px ${SERIF_FONT}`; const tw = ctx.measureText(T.name).width; ctx.font = '700 15px ' + GAME_FONT; const sw = sub ? ctx.measureText('・' + sub).width : 0;
      const pw = tw + sw + 44, px = (w - pw) / 2;
      plate(ctx, px, 14, pw, 40, null, 10);
      ctx.textAlign = 'left'; ctx.font = `900 20px ${SERIF_FONT}`; ctx.fillStyle = '#f3e6cc'; ctx.fillText(T.name, px + 22, 35);
      if (sub) { ctx.font = '700 15px ' + GAME_FONT; ctx.fillStyle = '#ece0d6'; ctx.fillText('・' + sub, px + 22 + tw, 35); }
    }
  }
  // 右上：小地圖，下面一行第幾層・王・時間
  const mh = drawMinimap(ctx, w - 22, 22);
  ctx.font = '700 13px ' + GAME_FONT; ctx.textAlign = 'right'; ctx.fillStyle = '#9e9287';
  ctx.fillText(`第 ${Run.floor + 1}／${CFG.FLOORS.length} 層・王：${BOSSES[CFG.FLOORS[Run.floor].boss].name}・${fmtTime(W.t)}`, w - 22, 22 + mh + 22);
  // 左上：自己的面板＋狀態列；隊友在下面一人一行（顏色點、職業名、細血條、小狀態圖示）
  let ty = 16 + MY_PANEL_H + 8 + STATUS_S + 12;
  for (const p of W.players) {
    if (p === me) continue;
    const pr = roomOf(p), where = me && pr && p.room !== me.room ? `・在${ROOM_KINDS[pr.kind].name}` : '';
    const name = CHARS[p.char].name + (p.gone ? '・斷線' : p.down ? '・倒地' : '') + where;
    ctx.font = '700 13px ' + GAME_FONT; const bx = 40 + ctx.measureText(name).width + 12, bw = 96, n = Math.min(statusList(p).length, 4);
    plate(ctx, 16, ty, bx + bw + (n ? n * 20 + 6 : 0) + 12 - 16, 30, null, 6);
    ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(29, ty + 15, 5, 0, 7); ctx.fill();
    ctx.textAlign = 'left'; ctx.fillStyle = p.gone || p.down ? '#9e9287' : '#ece0d6'; ctx.fillText(name, 40, ty + 15);
    ctx.fillStyle = '#16100c'; ctx.fillRect(bx, ty + 12, bw, 6);
    ctx.fillStyle = p.gone ? '#555' : '#3fbf5f'; ctx.fillRect(bx, ty + 12, bw * (p.gone ? 1 : clamp(p.hp / p.maxhp, 0, 1)), 6);
    drawStatusIcons(ctx, p, bx + bw + 8, ty + 7, 16, 4);
    ty += 36;
  }
  if (!me) return;
  drawMyPanel(ctx, me);
  drawStatusIcons(ctx, me, 16, 16 + MY_PANEL_H + 8, STATUS_S, 8);
  // 黃層用掉那一下：圖示閃白 0.15 秒再消失
  if (Fx.lapYWas > 0 && !(me.lapY > 0)) Fx.yUsed = W.t;
  Fx.lapYWas = me.lapY || 0;
  if (Fx.yUsed != null && W.t - Fx.yUsed < 0.15) { const x0 = 16 + (me.lapR > 0 ? STATUS_S + 4 : 0), y0 = 16 + MY_PANEL_H + 8, S = STATUS_S, rows = STATUS_HUD.lapY.px, q = S * 2 / 3 / rows.length;
    plate(ctx, x0, y0, S, S, null, 3); ctx.fillStyle = '#ffffff'; rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === 'X') ctx.fillRect(x0 + S / 6 + i * q, y0 + S / 6 + j * q, q, q); })); }
  drawActionBar(ctx, me, w, h);
  drawHint(ctx, me, w);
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
  if (me.down && W.mode === 'fight') { ctx.font = '900 22px ' + GAME_FONT; ctx.textAlign = 'center'; ctx.fillStyle = '#ff8098'; ctx.fillText(W.players.length > 1 ? '你倒地了：隊友靠近就能救你起來' : '你倒地了', w / 2, h * 0.62); }
}

// 第一次碰到才教：一次一條，做到了（或看夠久了）就收掉，這台電腦之後不再出現
//   when：什麼時候該教；done：做到了就收（沒有就是看 dur 秒）；keys：[按鍵, 說明]，按鍵空白就只有字
const ST_HINT = (k, n, txt) => ({ id: 'st_' + k, when: () => W.enemies.some(e => e[k] > 0) || (W.boss && W.boss[k] > 0), dur: 5, keys: () => [['', `${n}：${txt()}・全隊共用`]] });
const HINTS = [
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
  ST_HINT('vuln', '易傷', () => `受傷 ×${CFG.STATUS.vuln.mul}`),
  ST_HINT('weak', '虛弱', () => `傷害 ×${CFG.STATUS.weak.mul}`),
  ST_HINT('poison', '中毒', () => '每秒扣層數的血'),
  ST_HINT('shock', '帶電', () => `受傷分 ${Math.round(CFG.STATUS.shock.share * 100)}% 給 ${CFG.STATUS.shock.r} 內帶電的怪`),
  ST_HINT('chill', '冰冷', () => { const C = CFG.STATUS.chill; return `每層慢 ${Math.round(C.slow * 100)}%，${C.max} 層凍住 ${C.freeze} 秒・王只變慢`; }),
];
const Hint = {
  seen: (() => { try { return new Set(JSON.parse(localStorage.getItem('deckstrike.hints') || '[]')); } catch (e) { return new Set(); } })(),
  cur: null, s: null, last: 0,
  finish(id) { this.seen.add(id); if (this.cur && this.cur.id === id) this.cur = null; try { localStorage.setItem('deckstrike.hints', JSON.stringify([...this.seen])); } catch (e) { } },
};
function drawHint(ctx, me, w) {
  const now = performance.now() / 1000, dt = Math.min(0.1, now - (Hint.last || now)); Hint.last = now;
  if (RoomUI.on || W.mode !== 'fight' || me.down) return;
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
  const total = parts.reduce((t, [k, x]) => t + (k ? kw(k) + 8 : 0) + ctx.measureText(x).width + 24, 0) + 16;
  let x = (w - total) / 2; const y = 84;
  ctx.globalAlpha = a;
  plate(ctx, x, y - 20, total, 40, null, 9);
  x += 20;
  for (const [k, t] of parts) {
    if (k) { const kk = kw(k); ctx.fillStyle = '#2b231c'; ctx.fillRect(x, y - 13, kk, 26); ctx.strokeStyle = '#9f7f63'; ctx.lineWidth = 1.5; ctx.strokeRect(x + 0.75, y - 12.25, kk - 1.5, 24.5);
      ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(k, x + kk / 2, y + 1); x += kk + 8; }
    ctx.textAlign = 'left'; ctx.fillStyle = '#ece0d6'; ctx.fillText(t, x, y + 1); x += ctx.measureText(t).width + 24;
  }
  ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic';
}
// HUD 的高度：鏡頭在房間下緣時多讓出這麼多，南邊的門和怪不會被擋住
const HUD_H = 148;
// 左上：自己（上緣玩家顏色；頭像、職業名＋Lv、血條每 10% 一格、經驗細條、金幣、一行操作提示）；加成、弱化在下面的狀態列
const XP_C = '#f3e6cc', MY_PANEL_H = 96;
function drawMyPanel(ctx, me) {
  const x = 16, y = 16, C = CHARS[me.char];
  plate(ctx, x, y, 320, MY_PANEL_H, me.color, 14);
  ctx.fillStyle = '#211b16'; ctx.fillRect(x + 10, y + 10, 76, 76);
  drawBust(ctx, { color: me.color, char: me.char, r: 16 }, x + 10, y + 10, 76);
  ctx.lineWidth = 2; ctx.strokeStyle = '#16100c'; ctx.beginPath(); ctx.moveTo(x + 11, y + 86); ctx.lineTo(x + 11, y + 11); ctx.lineTo(x + 86, y + 11); ctx.stroke();   // 凹槽：上左暗、下右亮
  ctx.strokeStyle = '#4a3e32'; ctx.beginPath(); ctx.moveTo(x + 85, y + 11); ctx.lineTo(x + 85, y + 85); ctx.lineTo(x + 11, y + 85); ctx.stroke();
  const bx = x + 100, bw = 206;
  ctx.textAlign = 'left'; ctx.font = `900 17px ${SERIF_FONT}`; ctx.fillStyle = '#f3e6cc'; ctx.fillText(C.name, bx, y + 22);
  { const nw = ctx.measureText(C.name).width; ctx.font = '700 13px ' + GAME_FONT; ctx.fillStyle = '#9e9287'; ctx.fillText(`Lv ${Run.lv + 1}`, bx + nw + 8, y + 22); }
  ctx.textAlign = 'right'; ctx.font = '700 14px ' + GAME_FONT; ctx.fillStyle = '#ece0d6'; ctx.fillText(`${Math.ceil(me.hp)} / ${me.maxhp}`, bx + bw, y + 22);
  const hy = y + 34, hh = 14, k = clamp(me.hp / me.maxhp, 0, 1);
  ctx.fillStyle = '#16100c'; ctx.fillRect(bx, hy, bw, hh);
  ctx.fillStyle = '#3fbf5f'; ctx.fillRect(bx, hy, bw * k, hh); ctx.fillStyle = '#8ff0a0'; ctx.fillRect(bx, hy, bw * k, 2);
  ctx.fillStyle = '#16100c'; for (let i = 1; i < 10; i++) ctx.fillRect(bx + bw * i / 10 - 1, hy, 2, hh);
  ctx.fillStyle = '#16100c'; ctx.fillRect(bx, hy + hh + 4, bw, 3);   // 經驗（全隊一條）：滿了升級
  ctx.fillStyle = XP_C; ctx.fillRect(bx, hy + hh + 4, bw * clamp(Run.xp / xpNeed(Run.lv), 0, 1), 3);
  ctx.textAlign = 'left'; ctx.font = '700 13px ' + GAME_FONT;
  ctx.fillStyle = '#ffd84d'; ctx.fillText(`◆ ${Run.gold[me.slot] || 0}`, bx, y + 68);
  const off = (Run.offers[me.slot] || []).length, calm = roomCalm(myRoom());
  if (off) { ctx.fillStyle = calm ? '#ffd84d' : '#9e9287'; ctx.fillText(calm ? `有 ${off} 個獎勵：按 Tab 選` : `有 ${off} 個獎勵：打完再選`, bx, y + 86); }
  else if (calm && !RoomUI.on) { ctx.fillStyle = '#9e9287'; ctx.fillText('Tab 牌組　M 地圖', bx, y + 86); }
}
// 狀態列：每種加成、弱化一個像素圖示（圖示照狀態的顏色，底一律石板），右下角疊幾層、有時間的底下一條倒數；新狀態加一列就好
//   n：層數（沒有就只看時間）；t：剩幾秒（沒有就不畫倒數）；px：8×8 圖示
const STATUS_S = 24;
const STATUS_HUD = {   // n 層數、t 剩幾秒、T 倒數條的總長（沒寫＝這次上狀態時的秒數）
  // 打完一輪的層數（排最前面、沒有倒數條）：紅層＝雙箭頭（這間房喘變短），黃層＝爆開的星（存給下一次黃的一組）
  lapR: { n: p => p.lapR, px: ['X...X...', 'XX..XX..', '.XX..XX.', '..XX..XX', '..XX..XX', '.XX..XX.', 'XX..XX..', 'X...X...'] },
  lapY: { n: p => p.lapY, px: ['...X....', 'X..X..X.', '.X.X.X..', '..XXX...', 'XXXXXXX.', '..XXX...', '.X.X.X..', 'X..X..X.'] },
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
    plate(ctx, x0, y, s, s, null, 3);
    const pop = p.slot === Net.mySlot && Fx.lapFx && 'lap' + Fx.lapFx.col === k ? W.t - Fx.lapFx.at : 1, z = pop < 0.07 ? 1.25 : pop < 0.14 ? 1.12 : 1, is = s * 2 / 3 * z;   // 剛加一層：放大一下（一階一階）
    ctx.imageSmoothingEnabled = false; ctx.drawImage(statusIcon(k), x0 + (s - is) / 2, y + (s - is) / 2, is, is); ctx.imageSmoothingEnabled = true;
    if (n > 0) { ctx.font = `900 ${s > 20 ? 11 : 9}px ${GAME_FONT}`; ctx.textAlign = 'right'; ctx.lineWidth = 3; ctx.strokeStyle = '#0d0a07'; ctx.strokeText(n, x0 + s + 1, y + s - 3); ctx.fillStyle = '#f3e6cc'; ctx.fillText(n, x0 + s + 1, y + s - 3); }
    if (t > 0) {
      if (S.T) STATUS_TMAX[key] = S.T(); else if (!(STATUS_TMAX[key] >= t)) STATUS_TMAX[key] = t;   // 力量每次各自計時：t＝最早掉的那一次，掉了就接下一次
      ctx.fillStyle = '#16100c'; ctx.fillRect(x0, y + s + 1, s, 2); ctx.fillStyle = STATUS_C[k]; ctx.fillRect(x0, y + s + 1, s * t / STATUS_TMAX[key], 2);
    } else delete STATUS_TMAX[key];
  });
  if (cut < L.length) { const x0 = x + cut * (s + 4); plate(ctx, x0, y, s, s, null, 3); ctx.font = `900 ${s > 20 ? 11 : 9}px ${GAME_FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = '#f3e6cc'; ctx.fillText(`+${L.length - cut}`, x0 + s / 2, y + s / 2 + 1); }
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
  const cx = w / 2, kh = 124, y = h - 150, ky = y + kh + 13;
  const nx = peekCards(me, 1)[0], top = (me.pile || [])[0];
  const px = cx - 170, py = y + 24;
  for (let i = 2; i >= 0; i--) plate(ctx, px + i * 3, py - i * 3, 58, 86, null, 7);   // 牌背疊起來
  ctx.strokeStyle = '#4a3e32'; ctx.lineWidth = 1; chamferRect(ctx, px + 8, py + 8, 42, 70, 5); ctx.stroke();
  const N = top ? top.n : deckOf(me.slot).length, at = top ? top.i + 1 : 0;   // 這一輪的第幾招（照自己排的順序）
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '900 22px ' + GAME_FONT; ctx.fillStyle = '#f3e6cc'; ctx.fillText(at ? `${at}/${N}` : '—', px + 29, py + 36);
  ctx.font = '700 11px ' + GAME_FONT; ctx.fillStyle = '#9e9287'; ctx.fillText('第幾招', px + 29, py + 62);
  // 打完一輪：牌堆的石板框閃一下最後一張右頭的顏色（3px、0.3 秒、兩階淡出）
  const lap = Fx.lapFx, lapK = lap ? (W.t - lap.at) / 0.3 : 1;
  if (lapK < 1) { ctx.globalAlpha = lapK < 0.5 ? 1 : 0.5; ctx.strokeStyle = END_HEX[lap.col]; ctx.lineWidth = 3; chamferRect(ctx, px + 1.5, py + 1.5, 55, 83, 6); ctx.stroke(); ctx.globalAlpha = 1; }
  const kx = cx - 98, kw = 116;
  plate(ctx, kx, y, kw, kh, null, 9);
  if (nx && nx.card) {
    const c = nx.card;
    if (nx.big) { ctx.strokeStyle = '#ffd84d'; ctx.lineWidth = 3; chamferRect(ctx, kx + 1.5, y + 1.5, kw - 3, kh - 3, 8); ctx.stroke(); }
    const dm = String(realDmg(c, nx.hv, me, true)); ctx.font = '900 13px ' + GAME_FONT; const dw = ctx.measureText(dm).width + 10;
    ctx.fillStyle = '#f3e6cc'; ctx.fillRect(kx + 8, y + 6, dw, 17); ctx.fillStyle = '#0d0a07'; ctx.textAlign = 'left'; ctx.fillText(dm, kx + 13, y + 15);
    const im = cardArtImage(c), aw = kw - 20, ah = aw * ART_H / ART_W, ay = y + 27;
    ctx.fillStyle = '#16100c'; ctx.fillRect(kx + 8, ay - 2, aw + 4, ah + 4);
    if (im.complete) { ctx.imageSmoothingEnabled = false; ctx.drawImage(im, kx + 10, ay, aw, ah); ctx.imageSmoothingEnabled = true; }
    ctx.textAlign = 'center'; ctx.font = `900 ${nx.via || nx.links.length ? 12 : 15}px ${SERIF_FONT}`; ctx.fillStyle = nx.big ? '#ffd84d' : '#f3e6cc';
    ctx.fillText((nx.via ? cardName(nx.via) + '・' : '') + chainName(c, nx.links) + (nx.big ? '！' : ''), kx + kw / 2, ay + ah + 13);
    ctx.font = '900 10px ' + GAME_FONT; let tx = kx + kw / 2 - (Math.min(3, c.tr.length) - 1) * 19;
    for (const t of c.tr.slice(0, 3)) { ctx.fillStyle = TRAITS[t].col; ctx.fillText(TRAITS[t].name.slice(0, 2), tx, ay + ah + 28); tx += 38; }
    if (me.guardNext) { ctx.font = '900 13px ' + GAME_FONT; ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.strokeText('＋格擋', kx + kw / 2, y - 10); ctx.fillStyle = TRAITS.parry.col; ctx.fillText('＋格擋', kx + kw / 2, y - 10); }   // 反擊架式
  }
  if (me.lcd > 0) {
    const k = clamp(me.lcd / (me.lcdMax || 1), 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.62)'; ctx.fillRect(kx + 3, y + 3 + (kh - 6) * (1 - k), kw - 6, (kh - 6) * k);
    ctx.textAlign = 'center'; ctx.font = '900 20px ' + GAME_FONT; ctx.fillStyle = '#f3e6cc'; ctx.fillText(me.lcd.toFixed(1), kx + kw / 2, y + kh / 2);
  }
  keyCap(ctx, kx + kw / 2, ky, '左鍵');
  if (me.rollT > 0 && nx && nx.card && cardDef(nx.card).shot) { ctx.textAlign = 'center'; ctx.font = '900 13px ' + GAME_FONT; ctx.fillStyle = UP_COL; ctx.fillText(`滾完的箭：變粗、推開 ${me.rollT.toFixed(1)}`, kx + kw / 2, y - 12); }
  // 石板圓鈕：冷卻蓋一塊暗的扇形＋秒數（不同時寫名字）
  const r = 34, by = y + 56;
  const disc = x => {
    ctx.fillStyle = '#2b231c'; ctx.beginPath(); ctx.arc(x, by, r, 0, 7); ctx.fill(); ctx.lineWidth = 3;
    ctx.strokeStyle = '#4a3e32'; ctx.beginPath(); ctx.arc(x, by, r - 1.5, Math.PI * 0.75, Math.PI * 1.75); ctx.stroke();
    ctx.strokeStyle = '#16100c'; ctx.beginPath(); ctx.arc(x, by, r - 1.5, -Math.PI * 0.25, Math.PI * 0.75); ctx.stroke();
  };
  // 藍框＝現在按不會斷招（藍的喘；有衝刺接招時衝刺在紅黃的喘也算）
  const safe = x => { ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, by, r + 3, 0, 7); ctx.stroke(); ctx.strokeStyle = END_HEX.B; ctx.lineWidth = 3; ctx.stroke(); };
  const seam = breathing(me) && comboCol(me), blue = seam && comboBlue(me);
  const ab = (x, name, key, cd, max) => {
    disc(x); ctx.textAlign = 'center';
    if (cd > 0) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.beginPath(); ctx.moveTo(x, by); ctx.arc(x, by, r - 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(cd / max, 0, 1)); ctx.closePath(); ctx.fill();
      ctx.font = '900 16px ' + GAME_FONT; ctx.fillStyle = '#f3e6cc'; ctx.fillText(cd.toFixed(1), x, by + 1);
    } else { ctx.font = `900 14px ${SERIF_FONT}`; ctx.fillStyle = '#f3e6cc'; ctx.fillText(name, x, by + 1); }
    keyCap(ctx, x, ky, key);
  };
  const rd = rmbDef(me), rc = me.recast;
  if (rc) {   // 再按一次：金框，外圈是剩下的時間
    ab(cx + 70, rc.scoop ? (rc.boss ? '撬' : '拋出') : rc.x != null ? '衝回去' : '再滾', '右鍵', 0, 1);
    ctx.strokeStyle = '#ffd84d'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx + 70, by, r + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(rc.t / (rc.x != null ? rd.back : rd.again), 0, 1)); ctx.stroke();
  } else ab(cx + 70, rd.name, '右鍵', me.cd, rd.cd);
  if (blue) safe(cx + 70);
  ab(cx + 160, '衝刺', 'Space', me.dashCd, CFG.PLAYER.dash.cd);
  if (blue || (seam && hasRelic(me.slot, 'dashcut'))) safe(cx + 160);
  if (lap && lap.col === 'B' && W.t - lap.at < 0.25) { const k = (W.t - lap.at) / 0.25; ctx.globalAlpha = 1 - k; ctx.strokeStyle = END_HEX.B; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx + 160, by, r + 3 + 6 * k, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }   // 打完一輪藍：往外一圈
  drawStacks(ctx, me, { card: { x: kx + kw / 2, y }, rmb: { x: cx + 70, y: by - 38 } });
  // 紅水瓶：跟右鍵、衝刺同一種石板圓鈕；右下角骨白小數字牌是剩幾瓶；用完瓶子變空、整顆壓暗
  const pn = (Run.potions && Run.potions[me.slot]) || 0, qx = cx + 250;
  disc(qx); drawFlask(ctx, qx, by, 2, pn > 0);
  if (!pn) { ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.beginPath(); ctx.arc(qx, by, r, 0, 7); ctx.fill(); }
  ctx.fillStyle = INK; ctx.fillRect(qx + r - 24, by + r - 20, 20, 16); ctx.fillStyle = '#f3e6cc'; ctx.fillRect(qx + r - 22, by + r - 18, 16, 12);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '900 12px ' + GAME_FONT; ctx.fillStyle = INK; ctx.fillText(pn, qx + r - 14, by + r - 11);
  if (!pn) { ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(qx + r - 24, by + r - 20, 20, 16); }   // 用完：數字牌也壓暗（不然是整顆最亮的）
  keyCap(ctx, qx, ky, 'Q');
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
}
function keyCap(ctx, x, y, key) {
  ctx.font = '700 11px ' + GAME_FONT; const kw = Math.max(24, ctx.measureText(key).width + 12);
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

// ---------- 融合台的出招動畫：自己的角色在一片木樁中間出一次融好的牌（循環播） ----------
//   只是照著規則畫（一招的節奏、打中範圍 SHAPE_SIM.inside），不跑模擬；面板重畫時換新的 canvas，舊的那個離開畫面就停
const FusePrev = { cv: null, key: '', sc: null, t0: 0, raf: 0 };
function fusePreview(cv, slot, card) {
  const key = JSON.stringify([card.id, card.tr, card.fu]);
  if (key !== FusePrev.key) { FusePrev.key = key; FusePrev.sc = fuseScene(slot, card); FusePrev.t0 = performance.now() / 1000; }
  FusePrev.cv = cv;
  if (!FusePrev.raf) FusePrev.raf = requestAnimationFrame(fusePrevLoop);
}
function fusePrevLoop() {
  const cv = FusePrev.cv;
  if (!cv || !cv.isConnected) { FusePrev.raf = 0; FusePrev.cv = null; FusePrev.key = ''; return; }
  const sc = FusePrev.sc, t = (performance.now() / 1000 - FusePrev.t0) % sc.len;
  drawFuseScene(cv.getContext('2d'), cv.width, cv.height, sc, t);
  FusePrev.raf = requestAnimationFrame(fusePrevLoop);
}
// 排好每一段什麼時候出（跟 sim.js 的一招同一套：都從人身上朝前出；黃同一下、紅喘完準備動作變短、藍喘完照常）
function fuseScene(slot, card) {
  const K = CFG.VIEW.fusePrev, me = playerBySlot(slot);
  const hero = Object.assign({}, me || { r: CFG.PLAYER.r, char: 'blade', color: '#ffffff' }, { x: 0, y: 0, aim: 0, aimX: K.toss, aimY: 0, vx: 0, vy: 0, slot: -1, act: null });
  const casts = [];
  let prev = null;
  for (const seg of [card, ...(card.fu || [])]) {
    const def = cardDef(seg), thrown = !!SHAPE_SIM[def.shape].thrown, col = prev ? seg.col : null;
    const c = { def, o: { x: 0, y: 0 }, a: 0, col, first: !prev };
    if (thrown) c.land = tip(c.o, 0, Math.min(def.range, K.toss));
    const t0 = !prev ? K.lead : col === 'Y' ? prev.t0 : prev.hit + Math.max(0, prev.def.cancel - prev.def.hitAt);
    c.t0 = t0; c.hit = t0 + (thrown ? def.fly : (def.hitAt || 0) * (col === 'R' ? CFG.LINK.redWind : 1));
    casts.push(c);
    prev = c;
  }
  // 畫面範圍：每一段的出手點加上它的距離，全部框進去
  let x0 = -hero.r * 2, x1 = hero.r * 2, y0 = -hero.r * 3, y1 = hero.r;
  for (const c of casts) {
    const m = c.land || (c.def.reach ? shapeCenter(c.o, c.def, c.a) : c.o), R0 = c.land ? (c.def.r || 40) : c.def.reach ? c.def.range : c.def.range;
    const far = c.land || c.def.reach ? m : tip(c.o, c.a, c.def.range);
    for (const q of [{ x: m.x - R0, y: m.y - R0 }, { x: m.x + R0, y: m.y + R0 }, far]) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
  }
  // 木樁：擺在每一段打得到的地方（盡頭、中間）；太近的不重複（距離照畫面上看到的算，畫面縮越小隔越開）
  const gap = Math.max(K.gap, Math.max(x1 - x0, (y1 - y0) * CFG.VIEW.tilt) / 5), apart = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * CFG.VIEW.tilt) > gap;
  const spots = [];
  for (const c of casts) {
    const S = SHAPE_SIM[c.def.shape];
    if (c.land) spots.push(c.land);
    else {
      if (S.land) spots.push(...S.land(c.o, c.def, c.a, c.o));
      spots.push(tip(c.def.reach ? shapeCenter(c.o, c.def, c.a) : c.o, c.a, c.def.reach ? 0 : c.def.range * 0.55));
    }
  }
  const dum = [];
  for (const s of spots) if (dum.length < K.dummies && apart(hero, s) && dum.every(d => apart(d, s))) dum.push({ x: s.x, y: s.y, r: 14, hits: [] });
  for (const c of casts) for (const d of dum) {
    const got = c.land ? Math.hypot(d.x - c.land.x, d.y - c.land.y) < (c.def.r || 40) + d.r : SHAPE_SIM[c.def.shape].inside(Object.assign({ r: hero.r }, c.o), c.def, c.a, d, d.r);
    if (got) d.hits.push({ t: c.hit, dmg: c.def.dmg });
  }
  const last = Math.max(...casts.map(c => c.hit));
  return { hero, casts, dum, box: { x0, x1, y0, y1 }, len: last + CFG.VIEW.fusePrev.tail };
}
function drawFuseDummy(ctx, d, t, big) {
  const hit = d.hits.filter(h => h.t <= t), lastT = hit.length ? Math.max(...hit.map(h => h.t)) : -9, k = t - lastT, fl = k < 0.1;
  const sx = k < 0.25 ? Math.sin(k * 80) * 4 * (1 - k / 0.25) * Math.min(3, hit.filter(h => h.t > lastT - CFG.VIEW.numMerge).length) : 0;
  ctx.save(); upright(ctx, d.x, d.y); ctx.translate(d.x + sx * big, d.y); ctx.scale(big, big);
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(0, 0, 13, 5, 0, 0, 7); ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = INK;
  ctx.fillStyle = fl ? '#fff' : '#8a6238'; ctx.fillRect(-4, -40, 8, 40); ctx.strokeRect(-4, -40, 8, 40);
  ctx.fillStyle = fl ? '#fff' : '#b98a52'; ctx.fillRect(-15, -32, 30, 7); ctx.strokeRect(-15, -32, 30, 7);
  ctx.beginPath(); ctx.arc(0, -46, 9, 0, 7); ctx.fillStyle = fl ? '#fff' : '#d8b47c'; ctx.fill(); ctx.stroke();
  ctx.restore();
}
function drawFuseScene(ctx, cw, ch, sc, t) {
  // 上面留木樁和數字的高度；距離很長的牌整個縮小時，人和木樁放大回看得清楚的大小（big）
  const T = CFG.VIEW.tilt, b = sc.box, u = cw / 620, top = 70 * u, hh = ch - top - 14 * u;
  const s = Math.min(cw * 0.92 / (b.x1 - b.x0), hh / ((b.y1 - b.y0) * T), 1.6), big = Math.max(1, 1.1 / s);
  const ox = cw / 2 - (b.x0 + b.x1) / 2 * s, oy = top + (hh - (b.y1 - b.y0) * s * T) / 2 - b.y0 * s * T, scr = q => ({ x: ox + q.x * s, y: oy + q.y * s * T });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#1b140e'; ctx.fillRect(0, 0, cw, ch);
  ctx.save(); ctx.translate(ox, oy); ctx.scale(s, s * T);
  ctx.strokeStyle = 'rgba(255,240,220,0.05)'; ctx.lineWidth = 1 / s;
  for (let x = Math.floor(b.x0 / 60) * 60; x < b.x1 + 60; x += 60) { ctx.beginPath(); ctx.moveTo(x, b.y0 - 200); ctx.lineTo(x, b.y1 + 200); ctx.stroke(); }
  for (let y = Math.floor(b.y0 / 60) * 60; y < b.y1 + 60; y += 60) { ctx.beginPath(); ctx.moveTo(b.x0 - 200, y); ctx.lineTo(b.x1 + 200, y); ctx.stroke(); }
  // 刀光、瓶子（地上那一層）
  for (const c of sc.casts) {
    const at = t - c.t0;
    if (at < 0 || at > c.def.dur + 0.6) continue;
    const col = slashCol(sc.hero, c.def, c.col || null);
    if (c.land) {
      if (c.first && t < c.hit) { const k = at / c.def.fly, x = lerp(c.o.x, c.land.x, k), y = lerp(c.o.y, c.land.y, k), h = Math.sin(Math.PI * k) * 50 / T;
        ctx.fillStyle = '#3c5a3c'; ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y - h, 6, 0, 7); ctx.fill(); ctx.stroke(); }
      const f = clamp(1 - (t - c.hit) / 0.4, 0, 1);
      if (t >= c.hit && f > 0) { ctx.fillStyle = `rgba(${col},${0.45 * f})`; ctx.beginPath(); ctx.arc(c.land.x, c.land.y, c.def.r || 40, 0, 7); ctx.fill();
        ctx.strokeStyle = `rgba(255,255,255,${f})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(c.land.x, c.land.y, (c.def.r || 40) * (1 + 0.2 * (1 - f)), 0, 7); ctx.stroke(); }
      continue;
    }
    const D = SHAPE_DRAW[c.def.shape];
    if (!D || !D.slash) continue;
    ctx.globalCompositeOperation = 'lighter';
    D.slash(ctx, { x: c.o.x, y: c.o.y - SLASH_LIFT / T }, c.o, { t: at, a: c.a, dir: 1 }, c.def, col);
    ctx.globalCompositeOperation = 'source-over';
  }
  // 站著的東西照前後排
  const main = sc.casts[0], stand = [...sc.dum.map(d => ({ y: d.y, f: () => drawFuseDummy(ctx, d, t, big) })),
    { y: 0, f: () => { ctx.save(); upright(ctx, 0, 0); ctx.scale(big, big); drawHero(ctx, sc.hero, 0, 0, false, t >= main.t0 ? { t: t - main.t0, def: main.def, dir: 1 } : null); ctx.restore(); } }];
  stand.sort((a, c) => a.y - c.y).forEach(x => x.f());
  ctx.restore();
  // 字（不跟著斜）：接上的那一下跳接法的名字；木樁頭上的數字是這一刀打在牠身上的加起來
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 4 * u; ctx.strokeStyle = INK;
  const seen = new Set();
  for (const c of sc.casts) {
    if (!c.col || seen.has(c.t0 + c.col) || t < c.t0 || t > c.t0 + 0.6) continue;
    seen.add(c.t0 + c.col);
    const q = scr(c.o), k = (t - c.t0) / 0.6;
    ctx.globalAlpha = 1 - k; ctx.font = `900 ${18 * u}px ${GAME_FONT}`; ctx.fillStyle = LINKS[c.col].fx;
    ctx.strokeText(linkName(c.col), q.x, q.y + (26 + k * 10) * u); ctx.fillText(linkName(c.col), q.x, q.y + (26 + k * 10) * u);   // 寫在腳下：頭上是傷害數字
  }
  for (const d of sc.dum) {
    const hit = d.hits.filter(h => h.t <= t);
    if (!hit.length) continue;
    const lastT = Math.max(...hit.map(h => h.t)), k = t - lastT, sum = hit.reduce((n, h) => n + h.dmg, 0), many = hit.length > 1;
    if (k > 0.9) continue;
    const q = scr(d), pop = k < NUM_ANIM.pop ? 1 + (NUM_ANIM.over - 1) * Math.sin(Math.PI * k / NUM_ANIM.pop) : 1;
    ctx.globalAlpha = k < NUM_ANIM.fadeAt ? 1 : clamp(1 - (k - NUM_ANIM.fadeAt) / 0.35, 0, 1);
    ctx.font = `900 ${Math.round((many ? 22 : 16) * pop * u)}px ${GAME_FONT}`; ctx.fillStyle = many ? '#ffd84d' : '#fff';
    const y = q.y - 64 * s * big - (10 + k * 20) * u;
    ctx.strokeText(sum, q.x, y); ctx.fillText(sum, q.x, y);
  }
  ctx.globalAlpha = 1;
}
