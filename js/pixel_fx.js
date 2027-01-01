// DECKSTRIKE · pixel_fx.js：pixelfx（js/vendor/pixelfx.js）的像素特效：打中、爆擊、死亡、裂地、吸引、破甲、帶電、中毒、碎冰、王蓄力
//   樣子、顏色、數量照 docs/畫面規範.md「pixelfx」；只是畫面：從 Fx 的事件和快照的欄位觸發、用畫面時間，不改模擬狀態，每台電腦自己畫
'use strict';

// 傳給 palette 的暗→亮漸層（第 5 階＝STATUS_C 那個顏色）
const PFX_PAL = {
  dirt: ['#1c150f', '#31261d', '#4a3a2c', '#6e6052', '#8a7a66', '#9a8c78'],   // 塵土：不發光
  hit: ['#3a1206', '#8a2a10', '#d8562a', '#FF8A3D', '#FFD84D', '#fff4c8', '#FFFFFF'],
  crit: ['#1c0f08', '#5a1a0c', '#C8303A', '#FF8A3D', '#FFD84D', '#fff4c8', '#FFFFFF', '#FFFFFF'],
  blunt: ['#1c150f', '#3a2e24', '#6e6052', '#b8a890', '#e0d4bc', '#F3E6CC', '#FFFFFF'],
  ash: ['#1c150f', '#3a2e24', '#6e6052', '#b8a890', '#e0d4bc', '#F3E6CC'],
  quake: ['#1c0f08', '#4a2410', '#9a4a1c', '#ff9a4d', '#ffc764', '#fff0b4', '#FFFFFF'],
  pull: ['#0d0a07', '#1e1438', '#3c2878', '#6a52c8', '#9a7aff', '#c9a6ff', '#FFFFFF'],
  vuln: ['#2a1206', '#5a2a0c', '#a0521a', '#e08a30', '#ffb14a', '#ffdca0', '#FFFFFF'],
  shock: ['#140a26', '#2e1a5a', '#5a3aa8', '#9070e0', '#b48ae0', '#c8a6ff', '#e8dcff'],
  poison: ['#0a1408', '#16300f', '#2a5a1a', '#4a9a2a', '#8cff5a', '#c8ff9a', '#efffd8', '#FFFFFF'],
  chill: ['#0a1622', '#14304a', '#2a6688', '#5aaed0', '#9ee6ff', '#d4f6ff', '#FFFFFF'],
  light: ['#2a1e08', '#7a5a1e', '#d0a650', '#ffe08a', '#fff0a0', '#fff8e0', '#FFFFFF'],   // 聖光：跟地上的光球同一組金色
  danger: ['#1a0408', '#4a0a16', '#8a1426', '#C8203A', '#FF3C5A', '#ff9aac', '#FFFFFF'],
};
// 每種用哪個效果、哪層：act＝夾著那隻角色（back 在身體前一步、front 在頭後一步）；slash＝刀光那層；ground＝back 在地上的預兆那層、front 在刀光那層
//   lift：效果的中心抬離地面幾格（中心在半空的效果）；hand：效果裡施法的手在哪，對到那隻的胸口（朝左時效果翻面，左右偏移也跟著翻）；skip：從第幾秒開始（碎冰：冰塊遊戲裡已經有，直接從碎開演）；
//   ring：reach 是範圍圈的半徑時，碎石、火花只飛到它的幾倍，緩衝左右也只開到圈（不出圈，不然看起來打得更遠）；wave: 0＝不要它的衝擊波（側面看的、太扁），自己畫（render.js drawWave）；actor：要外形；keep：一直掛著的狀態（照快照開關，只畫最近 PFX.near 隻）；stop：幾秒後收掉；
//   pad：緩衝四邊多開幾格（光、煙才不會被切成直線）；padDown：只有下面多開（左右不能超出圈的）；light：光的強度（隊友的再乘 PFX.mateLight）
const PFX_KIND = {
  hit: { fx: 'impacts/hit-spark', pal: 'hit', layer: 'slash' },
  blunt: { fx: 'impacts/blunt-hit', pal: 'blunt', layer: 'slash', pad: 24, light: 0.5, opt: { warm: '#FFDCA0', dust: '#9A8C78', clod: '#5A4A3C' } },
  crit: { fx: 'impacts/crit-hit', pal: 'crit', layer: 'slash', pad: 48 },
  die: { fx: 'spawn/poof', pal: 'ash', layer: 'slash', pad: 24 },
  quake: { fx: 'impacts/ground-slam', pal: 'quake', layer: 'ground', stop: 1.2, ring: 0.8, padDown: 40, opt: { stone: '#31261D', wave: 0 } },
  pull: { fx: 'explosions/implosion', pal: 'pull', layer: 'slash', lift: 10 },
  vuln: { fx: 'impacts/hit-flash', pal: 'vuln', layer: 'act', actor: 1 },
  zap: { fx: 'lightning/zap-hit', pal: 'shock', layer: 'slash', lift: 16 },
  shatter: { fx: 'ice/ice-shatter', pal: 'chill', layer: 'ground', skip: 0.6, pad: 48 },
  shock: { fx: 'lightning/electrified', pal: 'shock', layer: 'act', actor: 1, keep: 1, opt: { sparks: ['#e8dcff', '#c8a6ff', '#b48ae0', '#9070e0'] } },
  poison: { fx: 'status/cursed', pal: 'poison', layer: 'act', actor: 1, keep: 1, pad: 24 },
  grip: { fx: 'arcane/spell-charge', pal: 'hit', layer: 'slash', lift: 22, light: 0.4 },   // 葬劍士收尾集氣：手上（finish_fx.js 跟著人移、收掉）
  kick: { fx: 'impacts/ground-slam', pal: 'dirt', layer: 'ground', stop: 0.8, skip: 0.16, light: 0, pad: 48, opt: { stone: '#4a3a2c', wave: 0, reach: 46 } },   // 蹬地、衝出去：只有土，不發光
  charge: { fx: 'arcane/spell-charge', pal: 'danger', layer: 'act', actor: 1, keep: 1, hand: [18, -22] },
};
// 一直掛著的狀態：哪個欄位有值就掛（怪、王都看快照有的欄位）
const PFX_KEEP = { shock: e => e.shock > 0, poison: e => e.poison > 0, charge: e => e === W.boss && e.kind !== 'king' && !isQueen(e) && !isGolem(e) && !isPriest(e) && !!e.m && (e.kind === 'mother' ? motherCharge(e.m) : e.m.st === 'wind' && e.m.id !== 'slam') };   // 巨蟲甩尾用身體、墓王看刀的姿勢，不集氣
// 蟲母的集氣球只給用嘴巴的招：吐酸（三波吐完為止）、長噴、酸雨。前腳打的看舉手，身體撞的看壓低刨土，生蟲看抬頭
const motherCharge = m => (m.id === 'spit' && m.st === 'fire' && m.t < 1.14) || (m.id === 'jet' && m.st === 'wind') || (m.id === 'rain' && m.t < 0.35);

// 照離中間多近排（一次打中好幾隻：光留給最中間那隻）
const midFirst = (L, at) => { if (L.length < 2) return L; const P = L.map(at), mx = P.reduce((s, p) => s + p.x, 0) / P.length, my = P.reduce((s, p) => s + p.y, 0) / P.length; return L.map((v, i) => [Math.hypot(P[i].x - mx, P[i].y - my), v]).sort((a, b) => a[0] - b[0]).map(q => q[1]); };
// 牌的 pic 欄位 → 打中的火花換哪組顏色
const PIC_PAL = { dart: 'poison', thick: 'poison', bolt: 'light', ray: 'light', halo: 'light' };
const PFX = {
  list: [], max: 24, near: 8, mateLight: 0.6, keepLight: 0.5, again: 0.35, pause: false,   // again：自己打中後幾秒內房主送來的同一隻的數字不再噴（已經噴過）；pause：tests 截圖停住
  hitAt: new Map(), critAt: new Map(), bigAt: new Map(), critLit: [], vulnWas: new Map(), actors: new Map(), pend: [], t: 0,
  reset() { this.list = []; this.pend = []; this.hitAt.clear(); this.critAt.clear(); this.bigAt.clear(); this.critLit = []; this.vulnWas.clear(); },
  ok() { return typeof PIXELFX !== 'undefined'; },
  // o：{ on 跟著哪隻（'e'+id）, actor, flip, mate 隊友的, aim, height, reach }
  add(kind, x, y, o = {}) {
    if (!this.ok()) return null;
    if (kind === 'crit') { if (this.critLit.some(c => this.t - c.t < 0.06 && Math.hypot(c.x - x, c.y - y) < 120)) o = Object.assign({}, o, { light: 0 }); else this.critLit = this.critLit.filter(c => this.t - c.t < 0.06).concat({ t: this.t, x, y }); }   // 一次爆擊好幾隻：靠在一起的只留一團光
    const K = PFX_KIND[kind], mod = PIXELFX.fx[K.fx], M = mod.meta, D = M.options || {};
    let [w, h] = M.size, [ox, oy] = M.origin;
    // 比預設高的打中點、炸比較遠的裂地：緩衝撐大（不縮放效果）
    if (o.height > D.height) { const d = Math.ceil(o.height - D.height); h += d; oy += d; }
    const ring = K.ring && o.reach;
    if (ring) o = Object.assign({}, o, { reach: ring * K.ring });
    if (o.reach > D.reach) { const d = Math.ceil(o.reach - D.reach); w += 2 * d; ox += d; }
    if (ring) { ox = Math.ceil(ring); w = 2 * ox; }
    if (K.pad) { w += 2 * K.pad; h += 2 * K.pad; ox += K.pad; oy += K.pad; }
    if (K.padDown) h += K.padDown;
    // 整個身體會閃的（帶電、易傷）：緩衝比那隻小的話，身體會被切成一塊方形（蟲母）
    if (K.actor && o.actor) { const B = o.actor.box, L = Math.max(ox, -B.x + 2, B.x + B.w + 2), up = Math.max(oy, -B.y + 2), dn = Math.max(h - oy, B.y + B.h + 2); w = Math.max(w, 2 * L); ox = Math.max(ox, L); h = up + dn; oy = up; }
    const opts = Object.assign({ palette: PFX_PAL[o.pal || K.pal], seed: (Math.random() * 1e6) | 0 }, K.opt, { x: ox, y: oy, flip: !!o.flip });
    for (const k of ['aim', 'height', 'reach', 'actor']) if (o[k] != null) opts[k] = o[k];
    if (K.keep) opts.light = this.keepLight; else if (K.light || o.mate) opts.light = (K.light || 1) * (o.mate ? this.mateLight : 1);
    if (o.light != null) opts.light = o.light;
    if (this.list.length >= this.max) {   // 滿了：先丟隊友的、再丟最舊的（一直掛著的最後丟）
      const once = this.list.filter(q => !q.K.keep), v = once.find(q => q.mate) || once[0] || this.list[0];
      this.list.splice(this.list.indexOf(v), 1);
    }
    const cv = () => Object.assign(document.createElement('canvas'), { width: w, height: h });
    const H = K.hand && o.actor ? [K.hand[0] - o.actor.chest[0], K.hand[1] - o.actor.chest[1]] : [0, 0];
    const q = { kind, K, fx: PIXELFX.core.createFx(mod, opts), frame: PIXELFX.core.createFrame(w, h), img: new ImageData(w, h), back: cv(), front: cv(), ox, hx: H[0], oy: oy + H[1] + (K.lift || 0), x, y, on: o.on, mate: !!o.mate };
    if (o.stop) q.stop = o.stop;
    if (K.skip) q.fx.update(K.skip);
    this.list.push(q);
    return q;
  },
  // 自己的刀打中（馬上畫）：a＝打的方向（地上的角度）；K＝哪種鈍器（bluntOf），沒有＝有刃的
  hit(e, v, a, K, heavy, pal, w) {
    this.hitAt.set(e.id, this.t);
    this.spark(v, a, this.heightOf(e), K, heavy, false, pal, w);
  },
  spark(v, a, height, K, heavy, mate, pal, w) {   // w：{ k 武器, def }＝用那把武器自己的打中（weapon_fx.js）
    if (w && w.k && WPN_HIT[w.k]) { if (pal === 'light') { Fx.flares.push({ x: v.x, y: v.y, h: height, t: 0 }); return; } WpnHits.add(v, a, height, w.k, w.def, heavy, mate); if (K && heavy > 0) Fx.crackAt(v, K); return; }
     // pal：換色盤（毒鏢噴毒綠；聖光彈多一道十字閃光）
    if (pal === 'light') Fx.flares.push({ x: v.x, y: v.y, h: height, t: 0 });
    if (!K) { this.add('hit', v.x, v.y, { aim: viewAng(a), height, mate, pal }); return; }
    this.add('blunt', v.x, v.y, { height, mate });
    if (heavy > 0) Fx.crackAt(v, K);
  },
  // 房主算完的傷害數字：先排著，畫的時候才看是不是自己剛噴過的（房主那邊數字比自己的火花先到，同一步）
  num(ev) {
    if (ev.id == null) return;   // 中毒跳血沒有 id
    const e = enemyById(ev.id), v = e ? viewPos(e) : { x: ev.x, y: ev.y + 12 };
    this.pend.push({ ev, e, v: { x: v.x, y: v.y }, at: this.t }); if (this.pend.length > 60) this.pend.shift();   // 分頁在背景時沒在畫
  },
  // 不是自己打的才噴（隊友那下，方向和武器用離牠最近的人；招式看他正在演的那一招）；爆擊疊一個
  numFx({ ev, e, v, at }) {
    const mine = (this.hitAt.get(ev.id) ?? -9) >= at - this.again, vial = ev.fin === 'B' && Fx.anims.some(a => a.sx != null && a.t < 0.6);   // vial：祕術師藍的瓶子炸開，不疊爆擊（會蓋掉收攏的圈）
    if (!mine) {
      let by = null, bd = 1e9; for (const p of W.players) { const d = Math.hypot(p.x - v.x, p.y - v.y); if (!p.gone && d < bd) { bd = d; by = p; } }
      const an = by && Fx.anims.filter(q => q.s === by.slot).pop(), def = (an && moveDef(by, an.key)) || {};
      const hv = def.heavy || def.aa === 2;
      this.spark(v, by ? angTo(by, v) : 0, e ? this.heightOf(e) : 20, by && bluntOf(by, def), hv && !vial, true, PIC_PAL[def.pic], { k: WPN.key(by, def), def });
      if (!def.fin || finFeel(cardOwner(by), def.fin).lean) Feel.hit(e, by ? angTo(by, v) : 0, def.twin ? -1 : hv);
    }
    if (ev.cr && this.t - (this.critAt.get(ev.id) ?? -9) > CFG.VIEW.numMerge) {
      this.critAt.set(ev.id, this.t); Feel.crit(e);
      if (!vial && !(this.t - (this.bigAt.get(ev.id) ?? -9) < GAP_JOLT)) { this.bigAt.set(ev.id, this.t); this.add('crit', v.x, v.y, { height: e ? this.heightOf(e) : 26, mate: !mine }); }   // 破綻中每下都是爆擊：大的爆光隔一下才放一次
    }
  },
  // 打中點離地幾格：身體一半高
  heightOf(e) {
    if (e === W.boss) return Math.round(bossTop(e) * CFG.VIEW.worldPx * 0.5);
    const L = MON_LOOK[e.type];
    return Math.round(clamp(e.r * (L ? L.size : 1) * CFG.VIEW.worldPx * 1.1, 10, 40));
  },
  // 外形：那種怪站著那張圖（腳底在 0,0），每種做一次；蟲母倒下、爬起來時每一格各一張，不然身上會閃一隻站著的
  actorOf(e) {
    const boss = e === W.boss, dn = boss ? BossDaze.fallT(e) : -1, king = boss && e.kind === 'king', act = king ? (dn >= 0 ? 'daze' : 'idle') : boss && isPriest(e) ? PriestView.act(e) : boss && isGolem(e) ? (dn < 0 ? 'rest' : dn > 0.3 && e.stun > 0.42 ? 'heap' : 'reel') : dn >= 0 ? (isQueen(e) ? queenDown(dn) : broodDown(dn)) : 'idle/0', key = boss ? `B${e.kind}|${e.r}|${e.phase || 1}|${act}` : `${e.type}|${e.r}`;
    let A = this.actors.get(key); if (A) return boss && UniteFx.cracked(e) ? A.bare : A;
    const s = king ? kingSprite(act, e.phase || 1, false, 0)  : boss && isPriest(e) ? priestSprite(act, false, 0) : boss && isGolem(e) ? golemSprite(e.phase || 1, false, act) : boss ? (isQueen(e) ? queenSprite : bossSprite)(e.r, e.phase || 1, false, act, isQueen(e) && dn >= 0) : monSprite(e.type, e.r, MON_STAND), w = s.cv.width, h = s.cv.height;
    const px = new Uint32Array(s.cv.getContext('2d').getImageData(0, 0, w, h).data.buffer), data = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) if (px[i] >>> 24) { data[i] = 1; px[i] |= 0xff000000; } else px[i] = 0;
    if (!data.includes(1)) return null;   // 畫布剛好空掉（瀏覽器的 contextlost）：不留著，下一幀再讀一次
    A = { mask: { w, h, data }, pixels: px, x: -s.ax, y: -s.ay, w, h, k: 2, head: [0, -s.ay], chest: [0, Math.round(-s.ay * 0.6)] };
    if (boss) { const [l, , up, dn] = (boss && isPriest(e) ? PRIEST_BOX : frameBox(king ? FRAME.king : FRAME.boss)); A.box = { x: -l, y: -up, w: 2 * l, h: up + dn }; } else A.box = A;   // 蟲母的姿勢會換，照最大的框開
    A.bare = Object.assign({}, A, { pixels: new Uint32Array(w * h) });   // 身體不閃，只留電弧、外框：殼上有裂縫、破口的時候用，不然會蓋掉
    this.actors.set(key, A);
    return boss && UniteFx.cracked(e) ? A.bare : A;
  },
  // 每幀：一直掛著的狀態照快照開關、上易傷的那一下閃，效果往前走一步，畫進各自的小緩衝
  update(dt) {
    if (!this.ok()) return;
    for (const n of midFirst(this.pend, n => n.v)) safe(null, () => this.numFx(n));
    this.pend = [];
    if (!this.pause) this.t += dt;
    const foes = fightRoom() ? W.enemies.filter(e => !e.dead).concat(W.boss && W.boss.hp > 0 && W.boss.kind !== 'worm' ? [W.boss] : []) : [];
    const key = e => 'e' + e.id, face = e => Math.cos(e.a) < 0, was = this.vulnWas; this.vulnWas = new Map();
    for (const e of foes) {
      const on = e.vuln > 0;
      const A = on && was.get(key(e)) === false && this.actorOf(e); if (A) this.add('vuln', e.x, e.y, { on: key(e), actor: A, flip: face(e) });
      this.vulnWas.set(key(e), on);
    }
    const me = playerBySlot(Net.mySlot), want = new Set();
    const near = foes.filter(e => Object.values(PFX_KEEP).some(f => f(e))).sort((a, b) => (me ? dist(a, me) - dist(b, me) : 0)).slice(0, this.near);
    for (const e of near) for (const [k, f] of Object.entries(PFX_KEEP)) if (f(e)) {
      want.add(k + key(e));
      const A = !this.list.some(q => q.kind === k && q.on === key(e) && !q.off) && this.actorOf(e); if (A) this.add(k, e.x, e.y, { on: key(e), actor: A, flip: face(e) });
    }
    const alive = new Map(foes.map(e => [key(e), e]));
    for (const q of this.list) {
      if (q.on) { const e = alive.get(q.on); if (e) { q.fx.options.flip = face(e); if (e === W.boss && q.K.keep) q.fx.options.actor = this.actorOf(e) || q.fx.options.actor; } else if (!q.off) { q.off = 1; q.fx.stop(); } }
      if (q.K.keep && !q.off && !want.has(q.kind + q.on)) { q.off = 1; q.fx.stop(); }
      if (!this.pause && !q.bad) q.bad = !safe(null, () => q.fx.update(dt));   // bad：算錯、畫錯的，不再碰它
      if ((q.stop || q.K.stop) && !q.off && q.fx.t >= (q.stop || q.K.stop)) { q.off = 1; q.fx.stop(); }
    }
    this.list = this.list.filter(q => (q.bad ? q.K.keep && !q.off : !q.fx.done()));   // 一直掛著的壞了先留著（不畫）：拿掉的話下一幀又會補一個壞的
    const C = PIXELFX.core, paint = (q, cv, layer) => { C.clearFrame(q.frame); q.fx.draw(q.frame, layer); C.composite(q.frame, q.img.data, null); cv.getContext('2d').putImageData(q.img, 0, 0); };
    for (const q of this.list) {
      if (q.bad) continue;
      const f = Math.floor(q.fx.t * (q.fx.meta.fps || 30));   // 照效果自己的格數重畫（多半一秒 30 格），畫面 60／144Hz 也不多畫
      if (f === q.f) continue;
      q.f = f;
      q.bad = !safe(null, () => {
        if (q.K.layer === 'slash') paint(q, q.front);   // 前後一起畫在刀光那層
        else { paint(q, q.back, 'back'); paint(q, q.front, 'front'); }
      });
    }
  },
  // 一個像素＝1 格，跟站著的東西一樣拉回高度（upright）；不擦白邊（特效在白邊下面）
  blit(ctx, q, cv, x, y) {
    const P = CFG.VIEW.worldPx;
    ctx.save(); upright(ctx, x, y); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(cv, x - (q.ox + (q.fx.options.flip ? -q.hx : q.hx)) / P, y - q.oy / P, cv.width / P, cv.height / P);
    ctx.restore();
  },
  // 夾著角色畫：drawStanding 畫那隻之前 'back'、之後 'front'（v：那隻這幀的位置）
  drawOn(ctx, on, layer, v) { for (const q of this.list) if (q.on === on && q.K.layer === 'act') this.blit(ctx, q, layer === 'back' ? q.back : q.front, v.x, v.y); },
  // 'ground'：地上的預兆那層；'slash'：刀光那層
  draw(ctx, layer) {
    for (const q of this.list) {
      if (layer === 'ground' && q.K.layer === 'ground') this.blit(ctx, q, q.back, q.x, q.y);
      if (layer === 'slash' && (q.K.layer === 'slash' || q.K.layer === 'ground')) this.blit(ctx, q, q.front, q.x, q.y);
    }
  },
};
