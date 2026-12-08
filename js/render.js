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
  return W.room != null && W.room === me.room;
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

// 介面的顏色（墓穴：暗金強調、血紅危險、骨白字）；玩家顏色只用在名字、圍巾、小色條（分辨隊友），不拿來畫大框
const UI_C = { accent: '#e6b450', blood: '#c8303a', bone: '#e8dcc4' };
const STATUS_C = { vuln: '#ffb14a', weak: '#7aa8ff', poison: '#8cff5a', str: '#ff5a5a', armor: '#ece1d8' };

// ---------- 特效 ----------
const Fx = {
  parts: [], rings: [], nums: [], banners: [], arcs: [], slashes: [], bolts: [], shake: 0, hurtFlash: 0,
  anims: [], flip: {},
  prep: {},   // 蓄力、架勢中的人：{ slot: { m 哪一種, t 過了幾秒 } }（出手的 act 事件收掉）
  // 房間收尾的動畫還要演多久（怪死掉的爆開、王倒下、「清完了」的大字）：演完才算這間結束，選牌畫面才跳出來
  endT: 0,
  settled() { return this.endT <= 0; },   // 出招的動畫：[{ s 誰, key 招式代號, a 方向, x, y 出手的位置, t, dir 這一刀往哪邊揮 }]（一個人可以同時有好幾個：主刀＋飛出去的刀光）
  reset() { this.parts = []; this.rings = []; this.nums = []; this.banners = []; this.arcs = []; this.slashes = []; this.bolts = []; this.anims = []; this.flip = {}; this.prep = {}; this.shake = 0; this.hurtFlash = 0; this.endT = 0; },
  burst(x, y, n, color, sp, life, size) { for (let i = 0; i < n; i++) { const a = rand(0, 7), v = rand(sp * 0.3, sp); this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, size: rand(size * 0.5, size), color }); } },
  ring(x, y, r0, r1, life, color, wd = 4) { this.rings.push({ x, y, r0, r1, life, max: life, color, wd }); },
  // 刀打中：沿著揮的方向噴白色刀屑＋一道斜的閃光
  hitSpark(v, a, heavy, blocked) {
    const c = blocked ? '#c5b7aa' : heavy ? '#ffd2a0' : '#ffffff';
    for (let i = 0; i < (heavy ? 14 : 7); i++) { const q = a + rand(-0.7, 0.7), sp = rand(150, heavy ? 520 : 360); this.parts.push({ x: v.x, y: v.y, vx: Math.cos(q) * sp, vy: Math.sin(q) * sp, life: 0.22, max: 0.22, size: rand(2, heavy ? 5 : 3.5), color: c }); }
    this.slashes.push({ x: v.x, y: v.y, a: a + Math.PI / 2 + rand(-0.4, 0.4), len: heavy ? 70 : 44, life: 0.12, max: 0.12, c });
  },
  // room：只跟這間房有關的標題（清完了、走進門…），換房間就收掉，不會跟下一間的疊在一起
  banner(text, sub, color, life = 2, room = false) { this.banners.push({ text, sub, color, life, max: life, room }); if (this.banners.length > 3) this.banners.shift(); },
  add(ev) {
    if (!fxHere(ev)) return;
    if (typeof Sfx !== 'undefined') Sfx.event(ev);
    const me = Net.mySlot, pl = s => playerBySlot(s);
    switch (ev.k) {
      case 'num': { const near = this.nums.filter(n => Math.abs(n.x - ev.x) < 30 && Math.abs(n.y0 - ev.y) < 30 && n.life > 0.35).length;   // 同一個地方剛跳過數字：往上疊開
        this.nums.push({ x: ev.x + (near % 2 ? 14 : 0), y: ev.y - near * 16, y0: ev.y, v: ev.v, c: ev.c, life: ev.big ? 1 : 0.7, vy: -70, big: ev.big }); if (ev.big) this.shake = Math.max(this.shake, 5); } break;
      case 'act': if (ev.s !== me || ev.local) {
        // 每一刀換邊揮（第二刀反手），後面那幾段（.p）跟著主刀的方向
        const part = /\.p/.test(ev.key);
        if (!part) { this.flip[ev.s] = -(this.flip[ev.s] || -1); delete this.prep[ev.s]; }
        this.anims.push({ s: ev.s, key: ev.key, a: ev.a, x: ev.x, y: ev.y, t: 0, dir: this.flip[ev.s] || 1, part });
        if (this.anims.length > 80) this.anims.shift();
      } break;
      case 'prep': this.prep[ev.s] = { m: ev.m, t: 0 }; break;
      // 架勢接住了、破綻、清空：角色頭上跳字
      case 'counter': this.ring(ev.x, ev.y, 10, 70, 0.3, '#cfe4ff', 5); this.nums.push({ x: ev.x, y: ev.y - 56, y0: ev.y - 56, v: '反擊！', c: MODES.stance.col, life: 0.8, vy: -50, big: 1 }); this.shake = Math.max(this.shake, 5); break;
      case 'expose': if (ev.s === me) this.nums.push({ x: ev.x, y: ev.y - 56, y0: ev.y - 56, v: '破綻', c: TRAITS.expose.col, life: 0.7, vy: -40 }); break;
      case 'purge': if (ev.s === me) this.nums.push({ x: ev.x, y: ev.y - 56, y0: ev.y - 56, v: '連擊清空', c: TRAITS.purge.col, life: 0.7, vy: -40 }); break;
      case 'die': this.burst(ev.x, ev.y, ev.big ? 26 : 12, '#b6ff5c', ev.big ? 300 : 200, 0.5, ev.big ? 6 : 4); this.endT = Math.max(this.endT, 0.5); if (ev.big) this.shake = Math.max(this.shake, 4); break;
      case 'block': this.burst(ev.x, ev.y, 6, '#f8f3ef', 180, 0.22, 3); this.ring(ev.x, ev.y, 4, 22, 0.2, '#f8f3ef', 3); break;
      case 'stone': this.burst(ev.x, ev.y, 14, '#b8a890', 200, 0.45, 4); this.ring(ev.x, ev.y, 10, 50, 0.3, '#cdbb9c', 4); this.shake = Math.max(this.shake, 3); break;
      case 'quake': this.ring(ev.x, ev.y, 16, ev.r, 0.45, '#ffb14a', 8); this.burst(ev.x, ev.y, 20, '#d8c8b0', 300, 0.5, 5); this.shake = Math.max(this.shake, 12); break;
      case 'wallslam': this.ring(ev.x, ev.y, 10, 80, 0.4, '#ffd84d', 7); this.burst(ev.x, ev.y, 14, '#d8c8b0', 260, 0.4, 4); this.nums.push({ x: ev.x, y: ev.y - 62, y0: ev.y - 62, v: '撞牆！', c: '#ffd84d', life: 0.9, vy: -45, big: 1 }); this.shake = Math.max(this.shake, 9); break;
      case 'reap': if (ev.s === me) this.nums.push({ x: ev.x, y: ev.y - 56, y0: ev.y - 56, v: '突進斬好了', c: UP_COL, life: 0.8, vy: -40 }); break;
      case 'guardbreak': this.ring(ev.x, ev.y, 10, 60, 0.4, '#ffd84d', 6); this.nums.push({ x: ev.x, y: ev.y - 30, v: '破盾！', c: '#ffd84d', life: 1, vy: -40, big: 1 }); this.shake = Math.max(this.shake, 6); break;
      case 'hurt': this.burst(ev.x, ev.y, 10, ev.arm ? '#ece1d8' : '#ff5470', 200, 0.35, 4); if (ev.s === me) { this.hurtFlash = ev.arm && !ev.v ? 0.12 : 0.35; this.shake = Math.max(this.shake, 7); } break;
      case 'down': this.ring(ev.x, ev.y, 10, 90, 0.6, '#ff5470', 5); { const p = pl(ev.s); this.banner((p ? p.name : '') + ' 倒地', '靠近他就能救起來', '#ff5470', 1.8); } break;
      case 'revive': this.ring(ev.x, ev.y, 10, 90, 0.6, '#6bff8f', 5); this.burst(ev.x, ev.y, 20, '#6bff8f', 200, 0.5, 4); break;
      case 'splash': this.ring(ev.x, ev.y, 8, ev.r, 0.3, '#8cff5a', 5); this.burst(ev.x, ev.y, 14, '#8cff5a', ev.r * 3, 0.45, 4); break;
      case 'repair': this.ring(ev.x, ev.y, 16, ev.r, 0.6, '#ffe8a0', 6); this.burst(ev.x, ev.y, 10 + ev.n * 4, '#ffe8a0', 160, 0.6, 4); this.nums.push({ x: ev.x, y: ev.y - 70, v: `祈禱！光球 ${ev.n} 顆`, c: '#ffe8a0', life: 1.1, vy: -30, big: 1 });
        for (const [x, y] of ev.from || []) this.burst(x, y, 6, '#fff0a0', 120, 0.4, 3);
        break;
      case 'orb': this.burst(ev.x, ev.y - 10, 8, '#fff0a0', 110, 0.4, 3); break;
      case 'heal': this.nums.push({ x: ev.x + 16, y: ev.y - 40, v: '+' + ev.v, c: '#6bff8f', life: 0.9, vy: -50 }); this.burst(ev.x, ev.y - 20, 8, '#6bff8f', 90, 0.5, 3); break;
      case 'noorb': if (ev.s === me) this.nums.push({ x: ev.x, y: ev.y - 70, v: '附近沒有光球', c: '#b1a8a1', life: 0.7, vy: -30 }); break;
      case 'detonate': this.ring(ev.x, ev.y, 20, ev.r, 0.5, '#8cff5a', 6); this.shake = Math.max(this.shake, 6); break;
      case 'pop': this.burst(ev.x, ev.y, 18 + ev.n * 2, '#b8ff5a', 260, 0.6, 6); this.ring(ev.x, ev.y, 10, 40 + ev.n * 4, 0.45, '#8cff5a', 7); this.shake = Math.max(this.shake, 8); break;
      case 'roar': { const p = pl(ev.s); this.ring(ev.x, ev.y, 20, ev.r, 0.55, p ? p.color : '#fff', 8); this.ring(ev.x, ev.y, 10, ev.r * 0.7, 0.45, '#ff5a5a', 5); this.nums.push({ x: ev.x, y: ev.y - 40, v: '戰吼！力量＋護甲', c: '#ff8a8a', life: 1.2, vy: -30, big: 1 }); this.shake = Math.max(this.shake, 6); } break;
      case 'eswing': this.arcs.push({ x: ev.x, y: ev.y, a: ev.a, r: ev.r, arc: ev.arc, life: 0.22, max: 0.22, c: '#ff4060' }); break;
      case 'eboom': this.ring(ev.x, ev.y, 10, ev.r, 0.35, '#ff3b5c', 6); this.burst(ev.x, ev.y, 18, '#ff6a3d', ev.r * 2.5, 0.5, 5); this.shake = Math.max(this.shake, 5); break;
      case 'thud': this.shake = Math.max(this.shake, 10); this.burst(ev.x, ev.y, 16, '#b7aca3', 260, 0.5, 5); break;
      case 'brood': this.ring(ev.x, ev.y, 40, 130, 0.5, '#b6ff5c', 5); break;
      case 'bossin': { const B = BOSSES[ev.kind] || BOSSES.mother; this.banner(B.name + '出現', B.intro, B.col, 3); this.shake = 14; } break;
      case 'phase': { const B = W.boss && BOSSES[W.boss.kind] || BOSSES.mother; this.banner(B.name + '發狂了', B.p2, B.col, 2.4); } break;
      case 'dig': this.burst(ev.x, ev.y, 30, '#a07a4a', 260, 0.6, 6); this.shake = Math.max(this.shake, 6); break;
      case 'floor': { const B = BOSSES[CFG.FLOORS[ev.n].boss]; this.banner(`第 ${ev.n + 1} 層`, `這層的王：${B.name}${ev.heal ? `　每人回 ${ev.heal}% 血` : ''}`, '#ffd84d', 3); } break;
      case 'wave': { const w = Run.rooms[ev.id]; if (w && w.list) this.banner(ROOM_KINDS[w.kind].name, roomList(w), ROOM_KINDS[w.kind].col, 1.8, true); } break;
      case 'enter': { this.banners = this.banners.filter(b => !b.room); const w = Run.rooms[ev.id], T = w && ROOM_KINDS[w.kind]; if (T && !T.fight && w.kind !== 'start') this.banner(T.name, T.desc, T.col, 2, true); } break;
      // 王房清完不出「門開了」：要走的是中間的洞（打倒王的標題已經講了），兩個一起出會互相矛盾
      case 'clear': { const w = Run.rooms[ev.id], here = w && w.id === (myRoom() || {}).id;
        if (!here || w.kind !== 'boss') { this.banner('清完了！', (ev.gold ? `每人 +${ev.gold} 金幣` : '') + (here ? '　門開了' : ''), '#6bff8f', 1.6, true); this.endT = Math.max(this.endT, 1.6); } } break;
      // 自己走門不用說；被拉進精英／王房、全隊往下一層才講
      case 'travel': if (ev.t > CFG.RUN.soloWait) { const T = Run.rooms[ev.to] && ROOM_KINDS[Run.rooms[ev.to].kind]; this.banner(ev.down ? '往下一層' : `隊友進了${T ? T.name : ''}房`, ev.down ? `${ev.t} 秒後全隊一起往下` : `${ev.t} 秒後把你拉過去`, ev.down ? '#ffd84d' : (T ? T.col : '#9fb4ff'), ev.t, true); } break;
      case 'busy': { const q = pl(ev.s); if (q) this.nums.push({ x: q.x, y: q.y - 44, y0: q.y - 44, v: '隊友在打架，打完才能進', c: '#ff8a8a', life: 1.2, vy: -20, big: 1 }); } break;
      case 'crack': this.burst(ev.x, ev.y, 40, '#ff8ad8', 320, 0.7, 6); this.ring(ev.x, ev.y, 10, 120, 0.6, '#ff8ad8', 6); this.shake = Math.max(this.shake, 8); this.banner('牆裂開了！', '後面有密室', '#ff8ad8', 1.8, true); break;
      // 連擊：存一層、一次打出去（只有自己看得到自己的連擊）
      case 'chain': if (ev.s === me) { const q = pl(me); if (q) this.nums.push({ x: q.x, y: q.y - 46, y0: q.y - 46, v: `連擊 ${ev.n}`, c: TRAITS.chain.col, life: 0.6, vy: -50 }); } break;
      case 'chainGo': if (ev.s === me) { this.nums.push({ x: ev.x, y: ev.y - 50, y0: ev.y - 50, v: `連擊 ×${ev.n} 打出去！`, c: TRAITS.chain.col, life: 0.9, vy: -40, big: 1 }); this.shake = Math.max(this.shake, 3 + ev.n); } break;
      // 隊友給的（接力、鼓舞、掩護）：收到的人頭上寫給了什麼；甲擊：護甲變成傷害
      case 'gift': { const q = pl(ev.s), by = pl(ev.by); if (q) this.nums.push({ x: q.x, y: q.y - 46, y0: q.y - 46, v: `${ev.txt}${ev.s === me && by ? `（${by.name}）` : ''}`, c: TRAITS[{ chain: 'rally', cd: 'charge' }[ev.g]].col, life: 0.9, vy: -40 }); } break;
      case 'slam': this.nums.push({ x: ev.x, y: ev.y - 50, y0: ev.y - 50, v: `護甲 ${ev.n} 砸出去！`, c: TRAITS.slam.col, life: 0.9, vy: -40, big: 1 }); this.shake = Math.max(this.shake, 6); break;
      // 還有獎勵沒選就走到門口：不出去，選牌畫面直接跳出來
      case 'lvup': this.banner(`升級！Lv ${ev.lv + 1}`, '打完這間選一張新牌', XP_C, 1.6, true); break;
      case 'pickFirst': if (ev.s === me) RoomUI.want = true; break;
      case 'skip':this.nums.push({ x: ev.x, y: ev.y - 40, v: '跳過一張！', c: '#6bff8f', life: 0.9, vy: -40, big: 1 }); break;
      case 'uring': this.ring(ev.x, ev.y, 10, ev.r, 0.4, ev.c, 4); break;
      case 'bossdie': this.burst(ev.x, ev.y, 120, '#ff5ad1', 600, 1.4, 9); this.ring(ev.x, ev.y, 20, 400, 1, '#ffd84d', 12); this.shake = 20; this.endT = Math.max(this.endT, 1.4); if (ev.mid) { this.banner(`打倒${BOSSES[ev.kind].name}！`, '中間的洞通往下一層', '#ffd84d', 2.4, true); this.endT = Math.max(this.endT, 2.4); } break;
      case 'buff': { const p = pl(ev.s); this.ring(ev.x, ev.y, 10, ev.r, 0.4, '#ff8a8a', 4); } break;
      case 'left': { const p = pl(ev.s); this.banner((p ? p.name : '') + ' 斷線了', '', '#b7aca3', 2); } break;
    }
  },
  update(dt) {
    this.endT -= dt;
    for (const s in this.prep) if ((this.prep[s].t += dt) > 3) delete this.prep[s];   // 沒收到出手（掉封包）也不會一直畫
    for (const p of this.parts) { p.x += p.vx * dt; p.y += p.vy * dt; const k = decay(0.05, dt); p.vx *= k; p.vy *= k; p.life -= dt; }
    this.parts = this.parts.filter(p => p.life > 0); if (this.parts.length > 1500) this.parts.splice(0, this.parts.length - 1500);
    for (const r of this.rings) r.life -= dt; this.rings = this.rings.filter(r => r.life > 0);
    for (const a of this.arcs) a.life -= dt; this.arcs = this.arcs.filter(a => a.life > 0);
    for (const s of this.slashes) s.life -= dt; this.slashes = this.slashes.filter(s => s.life > 0);
    for (const b of this.bolts) b.life -= dt; this.bolts = this.bolts.filter(b => b.life > 0);
    for (const n of this.nums) { n.life -= dt; n.y += n.vy * dt; } this.nums = this.nums.filter(n => n.life > 0); if (this.nums.length > 150) this.nums.splice(0, this.nums.length - 150);
    for (const b of this.banners) b.life -= dt; this.banners = this.banners.filter(b => b.life > 0);
    const me = playerBySlot(Net.mySlot), frozen = me && me.hitStop > 0;   // 自己打中停頓時，自己的揮刀動畫也停
    for (const an of this.anims) if (!(frozen && an.s === me.slot && !an.part)) an.t += dt;
    this.anims = this.anims.filter(an => an.t < 0.8);
    this.shake = Math.max(0, this.shake - dt * 40); this.hurtFlash = Math.max(0, this.hurtFlash - dt);
  },
};

// ---------- 畫一幀 ----------
function renderFight(dt) {
  const main = R.ctx, me = playerBySlot(Net.mySlot);
  Fx.update(dt);
  R.Z = Math.min(R.w / 1100, R.h / 700);   // 鏡頭：大約看到 1100×700 的範圍
  const T = CFG.VIEW.tilt, vw = R.w / R.Z, vh = R.h / (R.Z * T), fx = me ? me.x : A.w / 2, fy = me ? me.y : A.h / 2;
  // 在房間裡：鏡頭不超出房間太多；走到走道上就跟著人。鏡頭用整張地圖的座標慢慢跟（換房間、進出走道不會跳）
  const tx = vw >= A.w + 100 && fx >= 0 && fx <= A.w ? A.w / 2 : fx < 0 || fx > A.w ? fx : clamp(fx, vw / 2 - 60, A.w - vw / 2 + 60);
  const ty = vh >= A.h + 100 && fy >= 0 && fy <= A.h ? A.h / 2 : fy < 0 || fy > A.h ? fy : clamp(fy, vh / 2 - 60, A.h - vh / 2 + 60 + HUD_H / (R.Z * T));   // 下緣多讓出 HUD 的高度
  const mine = myRoom(), O = mine ? roomOrg(mine) : { x: 0, y: 0 }, goal = { x: O.x + tx, y: O.y + ty };
  if (!R.cam || Math.hypot(R.cam.x - goal.x, R.cam.y - goal.y) > 1500) R.cam = goal;   // 傳送、換層：直接過去
  else { const k = 1 - Math.exp(-9 * dt); R.cam = { x: R.cam.x + (goal.x - R.cam.x) * k, y: R.cam.y + (goal.y - R.cam.y) * k }; }
  R.camX = R.cam.x - O.x; R.camY = R.cam.y - O.y;
  const sh = Fx.shake, sx = rand(-sh, sh), sy = rand(-sh, sh), px = CFG.VIEW.pixel;
  const toWorld = c => { c.translate(R.w / 2 + sx, R.h / 2 + sy); c.scale(R.Z, R.Z * T); c.translate(-R.camX, -R.camY); };
  // 像素感：世界畫在小一號的畫布（R.lo），最後不平滑地放大；字、血條、按鍵提示收進 R.over，放大之後用原本的解析度畫
  R.over = [];
  // 怪、王、子彈、預兆只屬於打架那間：我不在那間就不畫；隊友只畫跟我同一間的
  // 看得到的房間（密室打開前不畫）照南北排，每間畫在地圖上的位置
  const near = mine ? Run.rooms.filter(r => !secretHidden(r) && roomVisible(r, O, vw, vh)).sort((a, b) => a.gy - b.gy) : [];

  if (!R.lo) R.lo = document.createElement('canvas');
  R.lo.width = Math.ceil(R.w / px); R.lo.height = Math.ceil(R.h / px);
  const lo = R.lo.getContext('2d');
  { const ctx = lo;
  ctx.setTransform(1 / px, 0, 0, 1 / px, 0, 0);
  ctx.fillStyle = '#0a0706'; ctx.fillRect(0, 0, R.w, R.h);
  ctx.save(); toWorld(ctx);
  for (const r of near) { const o = roomOrg(r); R.ofs = { x: o.x - O.x, y: o.y - O.y }; ctx.save(); ctx.translate(R.ofs.x, R.ofs.y); drawWholeRoom(ctx, r, me, dt); ctx.restore(); }
  R.ofs = { x: 0, y: 0 };
  drawFx(ctx);
  ctx.restore();
  }
  // 放大貼上，再畫字
  const ctx = main;
  ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
  ctx.imageSmoothingEnabled = false; ctx.drawImage(R.lo, 0, 0, R.lo.width * px, R.lo.height * px); ctx.imageSmoothingEnabled = true;
  ctx.save(); toWorld(ctx);
  for (const f of R.over) f(ctx);
  if (me && !me.down) { ctx.save(); upright(ctx, me.x, me.y); drawChain(ctx, me); drawNextCards(ctx, me); ctx.restore(); }
  const fr = fightRoom();
  if (fr && near.includes(fr)) {
    const o = roomOrg(fr), bossOn = W.boss && W.boss.hp > 0;
    ctx.save(); ctx.translate(o.x - O.x, o.y - O.y);
    for (const e of W.enemies.concat(bossOn ? [W.boss] : [])) { const v = viewPos(e); ctx.save(); upright(ctx, v.x, v.y); drawEnemyStatus(ctx, e); ctx.restore(); }
    ctx.restore();
  }
  drawNums(ctx);
  ctx.restore();
  drawHud(ctx, me);
}

// 房間在不在鏡頭裡（多留一段，走道和牆也算）
function roomVisible(r, O, vw, vh) {
  const o = roomOrg(r), x = o.x - O.x, y = o.y - O.y, m = 320;
  return x - m < R.camX + vw / 2 && x + A.w + m > R.camX - vw / 2 && y - m < R.camY + vh / 2 && y + A.h + m > R.camY - vh / 2;
}
const secretHidden = r => r.kind === 'secret' && !Run.rooms.some(x => x.hidden && x.doors[x.hidden] === r.id && x.revealed);
function drawWholeRoom(ctx, room, me, dt) {
  const fight = W.room === room.id, boss = fight && W.boss && W.boss.hp > 0;
  drawFloor(ctx, room);
  drawHalls(ctx, room);
  drawNorthWall(ctx, room);
  drawRoom(ctx, room, me);
  if (fight) {
    for (const c of W.tele) drawTele(ctx, c);
    for (const e of W.enemies) drawEnemyTelegraph(ctx, e, dt);
    if (boss) drawBossTelegraph(ctx, W.boss);
    for (const o of W.lobs) drawLobShadow(ctx, o);
  }
  // 站著的東西照前後排（下面的蓋住上面的）；鑽地巨蟲是趴在地上的長條，不拉高
  const stand = [];
  if (fight) for (const e of W.enemies) stand.push([viewPos(e).y, () => { const v = viewPos(e); ctx.save(); upright(ctx, v.x, v.y); drawEnemy(ctx, e, dt); ctx.restore(); }]);
  if (boss) stand.push([W.boss.y, () => { const flat = W.boss.kind === 'worm'; ctx.save(); if (!flat) upright(ctx, viewPos(W.boss).x, viewPos(W.boss).y); drawBoss(ctx, W.boss, dt); ctx.restore(); }]);
  for (const p of W.players) if (p.room === room.id && !p.gone) stand.push([p.y, () => drawPlayer(ctx, p, p === me, dt)]);
  for (const [x, y, r] of CFG.PILLARS) stand.push([y, () => drawPillar(ctx, x, y, r)]);
  for (const s of W.stones || []) if (s.rm === room.id && s.t >= 0) stand.push([s.y, () => drawStone(ctx, s)]);
  stand.sort((a, b) => a[0] - b[0]);
  for (const [, f] of stand) f();
  for (const o of W.orbs || []) if (o.rm === room.id) drawOrb(ctx, o);
  if (fight) { drawBullets(ctx); for (const o of W.lobs) drawLob(ctx, o); }
}
// 門外的走道（每間畫靠自己這邊的一半，兩間都在鏡頭裡就接成一條）
function drawHalls(ctx, room) {
  const H = CFG.RUN.hall / 2 + 2, D = CFG.RUN.door;
  for (const d of openDoors(room)) {
    const dp = doorPos(d), [dx, dy] = DIRS[d], horiz = dx !== 0;
    const x0 = horiz ? (dx > 0 ? A.w : -H) : dp.x - D / 2, y0 = horiz ? dp.y - D / 2 : (dy > 0 ? A.h : -H), w = horiz ? H : D, h = horiz ? D : H;
    ctx.fillStyle = WALL.top; ctx.fillRect(x0 - (horiz ? 0 : 40), y0 - (horiz ? 40 : 0), w + (horiz ? 0 : 80), h + (horiz ? 80 : 0));
    ctx.fillStyle = '#2e2620'; ctx.fillRect(x0, y0, w, h);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; for (let i = 0; i < (horiz ? w : h); i += 36) horiz ? ctx.fillRect(x0 + i, y0, 2, h) : ctx.fillRect(x0, y0 + i, w, 2);
    ctx.strokeStyle = WALL.line; ctx.lineWidth = 4; ctx.beginPath();
    if (horiz) { ctx.moveTo(x0, y0); ctx.lineTo(x0 + w, y0); ctx.moveTo(x0, y0 + h); ctx.lineTo(x0 + w, y0 + h); } else { ctx.moveTo(x0, y0); ctx.lineTo(x0, y0 + h); ctx.moveTo(x0 + w, y0); ctx.lineTo(x0 + w, y0 + h); }
    ctx.stroke();
  }
}
let floorTex = null;
// 地板：墓穴的石磚（一次畫好存起來），磚的大小、亮度每塊差一點；有幾塊裂開、長青苔；四周暗下去
function makeFloorTex() {
  const cv = document.createElement('canvas'), T = 72;   // 方的石板（斜看會變扁，長磚會像牆）
  cv.width = A.w; cv.height = A.h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#1a1512'; ctx.fillRect(0, 0, A.w, A.h);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < A.h; y += T) for (let x = 0; x < A.w; x += T) {
    const g = 46 + rnd() * 10;
    ctx.fillStyle = `rgb(${g},${g - 5},${g - 10})`; ctx.fillRect(x + 2, y + 2, T - 4, T - 4);
    ctx.fillStyle = 'rgba(255,240,210,0.05)'; ctx.fillRect(x + 2, y + 2, T - 4, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(x + 2, y + T - 5, T - 4, 3);
    if (rnd() < 0.1) { ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 8 + rnd() * 20, y + 6); ctx.lineTo(x + 30 + rnd() * 10, y + 30 + rnd() * 10); ctx.lineTo(x + 40 + rnd() * 25, y + T - 6); ctx.stroke(); }
    if (rnd() < 0.07) { ctx.fillStyle = 'rgba(90,120,60,0.3)'; ctx.fillRect(x + 3, y + T - 12, 14 + rnd() * 26, 7); }
  }
  const v = ctx.createRadialGradient(A.w / 2, A.h / 2, A.h * 0.25, A.w / 2, A.h / 2, A.w * 0.62);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, A.w, A.h);
  return cv;
}
const WALL = { h: 90, top: '#3a322b', face: '#2a231e', line: '#14100d', lit: '#4a4036' };   // 牆：h 北牆正面多高（站著的高度），顏色
function drawFloor(ctx, room) {
  if (!floorTex) floorTex = makeFloorTex();
  ctx.drawImage(floorTex, 0, 0);
  const T = room && ROOM_KINDS[room.kind];
  if (T) { const g = ctx.createRadialGradient(A.w / 2, A.h / 2, 0, A.w / 2, A.h / 2, A.w * 0.6); g.addColorStop(0, T.col + '12'); g.addColorStop(1, T.col + '00'); ctx.fillStyle = g; ctx.fillRect(0, 0, A.w, A.h); }
  // 左右、下面的牆：從上面看到牆頂
  ctx.fillStyle = WALL.top; ctx.fillRect(-40, A.h, A.w + 80, 40); ctx.fillRect(-40, -40, 40, A.h + 80); ctx.fillRect(A.w, -40, 40, A.h + 80);
  ctx.strokeStyle = WALL.line; ctx.lineWidth = 4; ctx.strokeRect(-2, -2, A.w + 4, A.h + 4);
}
// 北牆的正面（站著畫，看得到磚）：門的地方挖一個拱門
function drawNorthWall(ctx, room) {
  const H = WALL.h, doors = room ? Object.keys(room.doors).concat(room.hidden && room.revealed ? [room.hidden] : []) : [], D = CFG.RUN.door;
  ctx.save(); upright(ctx, A.w / 2, 0);
  ctx.fillStyle = WALL.top; ctx.fillRect(-40, -H - 40, A.w + 80, 40);
  ctx.fillStyle = WALL.face; ctx.fillRect(-40, -H, A.w + 80, H);
  ctx.strokeStyle = WALL.line; ctx.lineWidth = 2;
  for (let y = -H, row = 0; y < 0; y += 22, row++) { ctx.beginPath(); ctx.moveTo(-40, y); ctx.lineTo(A.w + 40, y); ctx.stroke(); for (let x = row % 2 ? -20 : 0; x < A.w + 40; x += 56) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 22); ctx.stroke(); } }
  ctx.fillStyle = WALL.lit; ctx.fillRect(-40, -H, A.w + 80, 4);
  if (doors.includes('n')) {
    const x = doorPos('n').x;
    ctx.fillStyle = '#060404'; ctx.beginPath(); ctx.moveTo(x - D / 2, 0); ctx.lineTo(x - D / 2, -H * 0.55); ctx.arc(x, -H * 0.55, D / 2, Math.PI, 0); ctx.lineTo(x + D / 2, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = WALL.lit; ctx.lineWidth = 4; ctx.stroke();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-40, 0, A.w + 80, 10);   // 牆腳的影子
  ctx.restore();
}
// 石柱（站著畫，有高度）：跟人一起照前後排
const PILLAR_H = 90;
function drawPillar(ctx, x, y, r) {
  const T = CFG.VIEW.tilt;
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(x + 10, y + 6, r * 1.1, r * 0.9, 0, 0, 7); ctx.fill();
  ctx.save(); upright(ctx, x, y);
  const H = PILLAR_H, ry = r * T;
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  const g = ctx.createLinearGradient(x - r, 0, x + r, 0); g.addColorStop(0, '#2c2520'); g.addColorStop(0.35, '#5a4e44'); g.addColorStop(1, '#231d19');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - r, y - H); ctx.lineTo(x - r, y); ctx.ellipse(x, y, r, ry, 0, Math.PI, 0, true); ctx.lineTo(x + r, y - H); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2;
  for (const k of [0.33, 0.66]) { ctx.beginPath(); ctx.ellipse(x, y - H * k, r, ry, 0, 0, Math.PI); ctx.stroke(); }
  ctx.fillStyle = '#6a5c50'; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, y - H, r * 1.08, ry * 1.08, 0, 0, 7); ctx.fill(); ctx.stroke();
  ctx.restore();
}
// 墓碑：冒出來、快消失時晃一晃變淡
function drawStone(ctx, s) {
  const up = clamp(s.t / 0.15, 0, 1), left = s.life - s.t, a = left < 1 ? 0.35 + 0.65 * left : 1, w = s.r * 1.2, H = 58 * up;
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(s.x + 6, s.y + 4, s.r * 1.1, s.r * 0.6, 0, 0, 7); ctx.fill();
  ctx.save(); upright(ctx, s.x + (left < 1 ? Math.sin(W.t * 40) * 1.5 : 0), s.y); ctx.globalAlpha = a;
  ctx.fillStyle = '#8a7c6c'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(s.x - w, s.y); ctx.lineTo(s.x - w, s.y - H + w); ctx.arc(s.x, s.y - H + w, w, Math.PI, 0); ctx.lineTo(s.x + w, s.y); ctx.closePath(); ctx.fill(); ctx.stroke();
  if (up >= 1) { ctx.strokeStyle = 'rgba(40,30,24,0.8)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(s.x, s.y - H + 12); ctx.lineTo(s.x, s.y - H + 34); ctx.moveTo(s.x - 9, s.y - H + 20); ctx.lineTo(s.x + 9, s.y - H + 20); ctx.stroke(); }
  ctx.restore();
}
function drawTele(ctx, c) {
  const k = clamp(c.t / c.dur, 0, 1);
  ctx.fillStyle = `rgba(255,40,70,${0.1 + 0.2 * k})`; ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,60,90,0.9)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = 'rgba(255,60,90,0.35)'; ctx.beginPath(); ctx.arc(c.x, c.y, c.r * k, 0, 7); ctx.fill();
}
function wedge(ctx, x, y, a, r, arc) { ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r, a - arc / 2, a + arc / 2); ctx.closePath(); }

// 小怪蓄力的預兆
function drawEnemyTelegraph(ctx, e) {
  // 骷髏盾兵：正面擋得住的範圍畫在地上（看得出要繞到哪邊打）
  if (e.type === 'shield' && e.spawnT <= 0 && e.stun <= 0) { const v = R.ease.get('e' + e.id) || e, A0 = ENEMIES.shield.arc / 2; ctx.strokeStyle = 'rgba(232,219,208,0.55)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(v.x, v.y, e.r * 1.6, e.a - A0, e.a + A0); ctx.stroke(); }
  if (e.spawnT > 0 || e.stun > 0 || e.st !== 'wind') return;
  const T = ENEMIES[e.type], v = R.ease.get('e' + e.id) || e, k = clamp(e.t / T.wind, 0, 1);
  if (e.type === 'charger') {
    const L = T.dashSpeed * T.dashTime;
    ctx.save(); ctx.translate(v.x, v.y); ctx.rotate(e.a);
    ctx.fillStyle = `rgba(255,40,70,${0.12 + 0.2 * k})`; ctx.fillRect(0, -e.r, L, e.r * 2);
    ctx.fillStyle = 'rgba(255,60,90,0.45)'; ctx.fillRect(0, -e.r, L * k, e.r * 2);
    ctx.restore();
  } else if (e.type === 'shield') {
    ctx.fillStyle = `rgba(255,40,70,${0.15 + 0.3 * k})`; wedge(ctx, v.x, v.y, e.a, T.reach + 16, T.swing); ctx.fill();
  } else if (e.type === 'spitter') {
    ctx.strokeStyle = `rgba(255,60,90,${0.25 + 0.6 * k})`; ctx.lineWidth = 1 + 3 * k;
    ctx.beginPath(); ctx.moveTo(v.x, v.y); ctx.lineTo(v.x + Math.cos(e.a) * 700, v.y + Math.sin(e.a) * 700); ctx.stroke();
  }
}

function drawBossTelegraph(ctx, b) {
  const m = b.m, v = R.ease.get('b' + b.id) || b;
  if (!m) return;
  if (m.id === 'sweep' && m.st === 'wind') {
    const k = clamp(m.t / 0.8, 0, 1);
    ctx.fillStyle = `rgba(255,40,70,${0.12 + 0.25 * k})`; wedge(ctx, v.x, v.y, m.a, 175, 3.4); ctx.fill();
    ctx.fillStyle = 'rgba(255,60,90,0.35)'; wedge(ctx, v.x, v.y, m.a, 175 * k, 3.4); ctx.fill();
  }
  if (m.id === 'charge' && m.st === 'wind') {
    const k = clamp(m.t / 0.6, 0, 1);
    ctx.save(); ctx.translate(v.x, v.y); ctx.rotate(m.a);
    ctx.fillStyle = `rgba(255,40,70,${0.12 + 0.22 * k})`; ctx.fillRect(0, -b.r, 720, b.r * 2);
    ctx.fillStyle = 'rgba(255,60,90,0.45)'; ctx.fillRect(0, -b.r, 720 * k, b.r * 2);
    ctx.restore();
  }
}

// ---------- 角色（墓穴的冒險者，照搬 Cubeborn 的職業）：2.5D 站著畫，腳底在 (x, y)，不跟著滑鼠轉，只有武器轉 ----------
// 外觀表：body 衣服、trim 鞋子和邊、skin 臉、head 頭飾（HEAD_ART）、hat 頭飾顏色、weapon 武器（WEAPON_ART）
const HERO_LOOK = {
  blade: { body: '#4b423b', trim: '#2c2621', skin: '#e0c4a4', head: 'hood', hat: '#3b342d', weapon: 'sword' },
  guard: { body: '#7e7772', trim: '#48433f', skin: '#d9b896', head: 'helm', hat: '#b2aca7', weapon: 'shield' },
  alch: { body: '#2f4f4a', trim: '#1b2e2a', skin: '#e4cdb0', head: 'hat', hat: '#24423c', weapon: 'flask' },
  gunner: { body: '#6a4c32', trim: '#3e2c1c', skin: '#d8b48e', head: 'brim', hat: '#5a3e26', weapon: 'bow' },
  medic: { body: '#d8d0bc', trim: '#9a8c66', skin: '#e8cfb2', head: 'mitre', hat: '#efe6cf', weapon: 'scepter' },
};
const INK = '#120c0a';   // 粗黑邊（像素畫的描邊）
// 頭飾：在頭的位置畫（已經照面向翻過；back：背對鏡頭，看不到臉）
const HEAD_ART = {
  hood(ctx, y, r, L, back) { ctx.fillStyle = L.hat; ctx.beginPath(); ctx.moveTo(-r * 0.62, y + r * 0.35); ctx.quadraticCurveTo(-r * 0.7, y - r * 0.75, r * 0.05, y - r * 0.78); ctx.quadraticCurveTo(r * 0.75, y - r * 0.6, r * 0.62, y + r * 0.35); ctx.closePath(); ctx.fill(); ctx.stroke();
    // 兜帽裡露出的臉（暗的，只看到眼睛）
    if (!back) { ctx.fillStyle = '#211c18'; ctx.beginPath(); ctx.ellipse(r * 0.18, y + r * 0.02, r * 0.36, r * 0.3, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#f2ebe5'; ctx.fillRect(r * 0.04, y - r * 0.04, r * 0.12, r * 0.1); ctx.fillRect(r * 0.28, y - r * 0.04, r * 0.12, r * 0.1); } },
  helm(ctx, y, r, L, back) { ctx.fillStyle = L.hat; ctx.beginPath(); ctx.arc(0, y, r * 0.6, Math.PI, 0); ctx.lineTo(r * 0.6, y + r * 0.35); ctx.lineTo(-r * 0.6, y + r * 0.35); ctx.closePath(); ctx.fill(); ctx.stroke(); if (!back) { ctx.fillStyle = INK; ctx.fillRect(-r * 0.1, y - r * 0.05, r * 0.6, r * 0.14); } ctx.strokeStyle = INK; ctx.beginPath(); ctx.moveTo(0, y - r * 0.6); ctx.lineTo(0, y - r * 0.85); ctx.stroke(); },
  hat(ctx, y, r, L) { ctx.fillStyle = L.hat; ctx.beginPath(); ctx.ellipse(0, y - r * 0.25, r * 0.85, r * 0.2, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-r * 0.45, y - r * 0.3); ctx.lineTo(r * 0.35, y - r * 1.5); ctx.lineTo(r * 0.45, y - r * 0.3); ctx.closePath(); ctx.fill(); ctx.stroke(); },
  brim(ctx, y, r, L) { ctx.fillStyle = L.hat; ctx.beginPath(); ctx.ellipse(0, y - r * 0.3, r * 0.95, r * 0.22, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.roundRect(-r * 0.45, y - r * 0.85, r * 0.9, r * 0.55, 3); ctx.fill(); ctx.stroke(); },
  mitre(ctx, y, r, L) { ctx.fillStyle = L.hat; ctx.beginPath(); ctx.moveTo(-r * 0.6, y + r * 0.3); ctx.lineTo(-r * 0.55, y - r * 0.5); ctx.lineTo(0, y - r * 1.2); ctx.lineTo(r * 0.55, y - r * 0.5); ctx.lineTo(r * 0.6, y + r * 0.3); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#e0b64a'; ctx.fillRect(-r * 0.08, y - r * 0.95, r * 0.16, r * 0.6); ctx.fillRect(-r * 0.28, y - r * 0.75, r * 0.56, r * 0.14); },
};
// 武器：原點在手上，往 +x 是武器指的方向；idle 待機時往下垂多少（弧度，朝右時）；push 出招往前推
const WEAPON_ART = {
  sword: { idle: 0.9, draw(ctx, r, c, push) { ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(r * 0.1, 0); ctx.lineTo(r * 2.5 + push, 0); ctx.stroke(); ctx.strokeStyle = '#f5f0eb'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(r * 0.55, 0); ctx.lineTo(r * 2.4 + push, 0); ctx.stroke(); ctx.fillStyle = '#c9a24a'; ctx.fillRect(r * 0.35, -r * 0.3, r * 0.16, r * 0.6); } },
  // 盾：不跟著轉（正面朝鏡頭），往武器指的方向推出去；upright：draw 收到的是方向，自己算位置
  shield: { idle: 0.3, upright: 1, draw(ctx, r, c, push, a) { const d = r * 0.5 + push, x = Math.cos(a) * d, y = Math.sin(a) * d * 0.7 + r * 0.2;
    ctx.fillStyle = '#9e9892'; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - r * 0.6, y - r * 0.75); ctx.lineTo(x + r * 0.6, y - r * 0.75); ctx.lineTo(x + r * 0.6, y + r * 0.1); ctx.quadraticCurveTo(x + r * 0.5, y + r * 0.7, x, y + r * 0.95); ctx.quadraticCurveTo(x - r * 0.5, y + r * 0.7, x - r * 0.6, y + r * 0.1); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = c; ctx.fillRect(x - r * 0.1, y - r * 0.55, r * 0.2, r * 1.1); ctx.fillRect(x - r * 0.38, y - r * 0.25, r * 0.76, r * 0.2); } },
  flask: { idle: 0.6, draw(ctx, r, c, push) { const x = r * 0.75 + push; ctx.fillStyle = '#3c5a3c'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, 0, r * 0.34, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillRect(x - r * 0.1, -r * 0.55, r * 0.2, r * 0.25); glow(ctx, x, 0, '#8cff5a', 6); } },
  bow: { idle: 0.25, draw(ctx, r, c, push) { const x = r * 0.4 - push * 0.4; ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(x - r * 0.3, 0, r * 1.15, -1.05, 1.05); ctx.stroke(); ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 3; ctx.stroke(); ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 1; const ex = x - r * 0.3 + Math.cos(1.05) * r * 1.15, ey = Math.sin(1.05) * r * 1.15; ctx.beginPath(); ctx.moveTo(ex, -ey); ctx.lineTo(x - r * 0.2 - push, 0); ctx.lineTo(ex, ey); ctx.stroke(); if (push < 3) { ctx.strokeStyle = '#d8c8a0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - r * 0.2, 0); ctx.lineTo(x + r * 1.1, 0); ctx.stroke(); } } },
  scepter: { idle: 0.7, draw(ctx, r, c, push) { ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-r * 0.3, 0); ctx.lineTo(r * 1.9 + push, 0); ctx.stroke(); ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 3; ctx.stroke(); ctx.fillStyle = '#e0b64a'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(r * 2.0 + push, 0, r * 0.32, 0, 7); ctx.fill(); ctx.stroke(); glow(ctx, r * 2.0 + push, 0, '#ffe8a0', 6, 0.6); } },
};
// 武器現在指哪：揮砍時照刀光掃到哪（打中那一刻剛好掃完）；其他招往前推一下；待機時往下垂
function weaponPose(p, a, anim, W0) {
  const def = anim && moveDef(p, anim.key);
  if (def && def.arc && def.shape !== 'line' && anim.t < def.dur + 0.05) return { a: viewAng(swingInfo(anim, def).cur), push: 0 };
  if (def && anim.t < 0.22) return { a, push: Math.sin(clamp(anim.t / 0.22, 0, 1) * Math.PI) * 10 };
  return { a: a + (Math.cos(a) < 0 ? -1 : 1) * W0.idle, push: 0 };
}
function drawHero(ctx, p, x, y, mine, anim) {
  const L = HERO_LOOK[p.char] || HERO_LOOK.blade, r = p.r, c = p.color, a = viewAng(p.aim), WA = WEAPON_ART[L.weapon];
  const H = r * 2.4, moving = Math.hypot(p.vx || 0, p.vy || 0) > 30, step = moving ? Math.sin(W.t * 16 + (p.slot || 0)) : 0;
  const face = Math.cos(a) < 0 ? -1 : 1, back = Math.sin(a) < -0.45;   // 朝左翻面；往上走背對鏡頭（看不到臉）
  const by = -r * 0.5 - Math.abs(step) * 1.5, hy = by - H * 0.5 - r * 0.42, hand = { x: face * r * 0.6, y: by - H * 0.22 };
  const w = weaponPose(p, a, anim, WA), behind = Math.sin(w.a) < -0.2;
  const weapon = () => { ctx.save(); ctx.translate(hand.x, hand.y); if (!WA.upright) ctx.rotate(w.a); ctx.lineCap = 'round'; WA.draw(ctx, r, c, w.push, w.a); ctx.restore(); };
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.95, r * 0.4, 0, 0, 7); ctx.fill();
  if (behind) weapon();
  ctx.save(); ctx.scale(face, 1);
  ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.lineJoin = 'round';
  for (const s of [-1, 1]) { ctx.fillStyle = L.trim; ctx.beginPath(); ctx.roundRect(s * r * 0.3 - r * 0.17, -r * 0.6 - (s * step > 0 ? 3 : 0), r * 0.34, r * 0.6, 2); ctx.fill(); ctx.stroke(); }
  ctx.fillStyle = L.body; ctx.beginPath(); ctx.moveTo(-r * 0.5, by - H * 0.5); ctx.lineTo(r * 0.5, by - H * 0.5); ctx.lineTo(r * 0.72, by); ctx.lineTo(-r * 0.72, by); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = L.trim; ctx.fillRect(-r * 0.7, by - r * 0.16, r * 1.4, r * 0.16);
  ctx.fillStyle = c; ctx.fillRect(-r * 0.6, by - H * 0.5 + r * 0.05, r * 1.2, r * 0.26);   // 玩家顏色：圍巾
  ctx.fillStyle = L.skin; ctx.beginPath(); ctx.arc(0, hy, r * 0.5, 0, 7); ctx.fill(); ctx.stroke();
  if (!back) { ctx.fillStyle = INK; ctx.fillRect(r * 0.08, hy - r * 0.08, r * 0.12, r * 0.18); ctx.fillRect(r * 0.32, hy - r * 0.08, r * 0.12, r * 0.18); }
  HEAD_ART[L.head](ctx, hy, r, L, back);
  ctx.restore();
  if (!behind) weapon();
  ctx.restore();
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
    onTop(c => { c.save(); upright(c, e.x, e.y); c.font = 'bold 13px sans-serif'; c.textAlign = 'center'; c.fillStyle = '#ff8098'; c.fillText('倒地', e.x, e.y - 40); c.restore(); });
    return;
  }
  // 祕術師：引爆好了就畫出引爆範圍（要走進去才炸得到）
  if (mine && CHARS[p.char].rmb.kind === 'detonate' && p.cd <= 0) { ctx.strokeStyle = 'rgba(140,255,90,0.35)'; ctx.lineWidth = 2; ctx.setLineDash([8, 8]); ctx.beginPath(); ctx.arc(e.x, e.y, rmbDef(p).r, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  // 揮砍的刀光（畫在角色底下）：主刀跟著角色，後面那幾段畫在出手的地方
  for (const an of mineA) drawSlash(ctx, p, an.part ? an : e, an);
  drawPrep(ctx, p, e, mine);
  if (p.armor > 0) { ctx.strokeStyle = 'rgba(236,225,216,0.7)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(e.x, e.y, p.r + 8, 0, 7); ctx.stroke(); }
  ctx.save(); upright(ctx, e.x, e.y);
  if (p.str > 0) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, e.x, e.y, '#ff5a5a', 20, 0.35 + 0.1 * Math.sin(W.t * 8)); ctx.globalCompositeOperation = 'source-over'; }
  if (mine && (p.dashT > 0 || (p.act && p.act.lockAim))) { ctx.globalAlpha = 0.3; drawHero(ctx, p, e.x - p.vx * 0.03, e.y - p.vy * 0.03, mine, null); ctx.globalAlpha = 1; }
  ctx.globalAlpha = p.inv > 0 && Math.sin(W.t * 60) > 0 ? 0.45 : 1;
  drawHero(ctx, p, e.x, e.y, mine, anim);
  ctx.globalAlpha = 1;
  ctx.restore();
  const ex = e.x, ey = e.y;
  onTop(c => {
    c.save(); upright(c, ex, ey);
    c.font = 'bold 12px sans-serif'; c.textAlign = 'center'; c.lineWidth = 3; c.strokeStyle = '#0a0705'; c.strokeText(p.name, ex, ey - 62); c.fillStyle = p.color; c.fillText(p.name, ex, ey - 62);
    if (!mine) { c.fillStyle = '#300'; c.fillRect(ex - 18, ey + 8, 36, 4); c.fillStyle = '#6bff8f'; c.fillRect(ex - 18, ey + 8, 36 * p.hp / p.maxhp, 4); }
    c.restore();
  });
}

// 蓄力：腳下的圈越蓄越亮、四格（蓄滿閃）；架勢：面前一道亮的弧（被打到就反擊）
//   自己看 p.act（準）；隊友看 Fx.prep（prep 事件到出手的 act 事件之間）
function drawPrep(ctx, p, e, mine) {
  const a = mine ? p.act : null, pr = mine ? (a && (a.kind === 'hold' || a.kind === 'stance') ? { m: a.kind, t: a.t } : null) : Fx.prep[p.slot];
  if (!pr) return;
  if (pr.m === 'hold') {
    const n = Math.min(4, Math.floor(pr.t / CFG.CARD.holdT * 4 + 1e-6)), full = n >= 4, col = MODES.hold.col;
    ctx.strokeStyle = col; ctx.lineWidth = 5;
    if (n) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, e.x, e.y, col, 18 + n * 6, full ? 0.5 + 0.4 * Math.sin(W.t * 30) : 0.25); ctx.globalCompositeOperation = 'source-over'; }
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
// 刀光的顏色：重擊偏橘；有狀態的牌照狀態的顏色
function slashCol(p, def) {
  if (def.vuln) return '255,177,74';
  if (def.poison) return '140,255,90';
  if (def.weak) return '122,168,255';
  return p.char === 'guard' ? '255,230,140' : def.heavy ? '255,190,120' : '237,227,218';
}
// 照形狀畫：扇形、一圈＝掃過去的弧；直線＝往前刺的光；刀光＝飛出去的月牙（迴旋鏢的回程從遠處飛回來）
// 刀光畫在身體的高度（手拿武器的地方），不是腳底：只是畫的位置，打中的範圍照樣從腳底算
const SLASH_LIFT = 17;
function drawSlash(ctx, p, e0, anim) {
  const def = moveDef(p, anim.key);
  if (!def || def.shape === 'lob' || def.dist) return;
  const e = { x: e0.x, y: e0.y - SLASH_LIFT / CFG.VIEW.tilt };
  const col = slashCol(p, def);
  ctx.globalCompositeOperation = 'lighter';
  if (def.shape === 'fan' || def.shape === 'ring') {
    const sw = swingInfo(anim, def);
    if (sw.fade > 0) swingArc(ctx, e.x, e.y, sw, def, col);
  } else if (def.shape === 'line') {
    const end = (def.hitAt || 0) + 0.03, k = clamp(anim.t / end, 0, 1), fade = anim.t < end ? 1 : clamp(1 - (anim.t - end) / 0.18, 0, 1);
    if (fade > 0) {
      for (const off of def.dirs || [0]) {
        ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(anim.a + off);
        if (def.shot) {
          // 箭：一道細的亮線往前飛，頭最亮
          const head = 10 + def.range * k, tail = Math.max(10, head - 120);
          ctx.strokeStyle = `rgba(${col},${0.5 * fade})`; ctx.lineWidth = def.heavy ? 5 : 3; ctx.beginPath(); ctx.moveTo(tail, 0); ctx.lineTo(head, 0); ctx.stroke();
          ctx.strokeStyle = `rgba(255,255,255,${fade})`; ctx.lineWidth = def.heavy ? 3 : 2; ctx.beginPath(); ctx.moveTo(head - 26, 0); ctx.lineTo(head, 0); ctx.stroke();
        } else {
          ctx.fillStyle = `rgba(${col},${0.35 * fade})`; ctx.fillRect(10, -def.width, def.range * k, def.width * 2);
          ctx.strokeStyle = `rgba(${col},${fade})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(10 + def.range * k, 0); ctx.stroke();
        }
        ctx.restore();
      }
    }
  } else if (def.shape === 'fly') {
    const life = def.dur + 0.08, k = clamp(anim.t / def.dur, 0, 1), fade = clamp(1 - (anim.t - def.dur) / 0.08, 0, 1);
    if (anim.t < life) for (const off of def.dirs || [0]) {
      const q = anim.a + off, d = (def.back ? 1 - k : k) * def.range, x = e.x + Math.cos(q) * d, y = e.y + Math.sin(q) * d;
      ctx.save(); ctx.translate(x, y); ctx.rotate(q);
      ctx.strokeStyle = `rgba(${col},${fade})`; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(-8, 0, def.width, -1.1, 1.1); ctx.stroke();
      ctx.fillStyle = `rgba(${col},${0.3 * fade})`; ctx.beginPath(); ctx.arc(-8, 0, def.width, -1.1, 1.1); ctx.arc(-14, 0, def.width * 0.8, 1.1, -1.1, true); ctx.fill();
      ctx.restore();
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}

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
const MON_LOOK = {
  mite: { size: 1.8, body: '#e6dac0', dark: '#8f7f66', eye: '#ff4a3d' },                      // 屍蟲：白白的大蛆
  charger: { size: 1.4, body: '#4e3c32', dark: '#1e1712', shell: '#8a5e3a', eye: '#ff8a3d' }, // 屍甲蟲：有角的黑甲蟲
  shield: { size: 1.35, body: '#e3d9c6', dark: '#8f8470', shell: '#6a4a2a', rim: '#a89880', eye: '#7affd8' },   // 骷髏盾兵
  spitter: { size: 1.6, body: '#8c9c56', dark: '#4a5a2a', sac: '#b6ff3d', eye: '#ffd84d' },   // 吐酸蟲：立起來的幼蟲，背上一包酸
  bomber: { size: 1.6, body: '#8f9a7a', dark: '#4a553c', sac: '#9cff5a', eye: '#ff4a3d' },    // 爆屍：脹起來的屍體
  leaper: { size: 1.6, body: '#5e4a5c', dark: '#3a2c38', mark: '#e0304a', eye: '#ff3d5c' },   // 墓穴蜘蛛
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
function drawEnemy(ctx, e, dt) {
  const v = R.eased('e' + e.id, e.x, e.y, dt), L = MON_LOOK[e.type], r = e.r;
  if (e.spawnT > 0) {
    const k = 1 - e.spawnT / 0.8;
    ctx.strokeStyle = `rgba(182,255,92,${0.4 + 0.4 * Math.sin(W.t * 20)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(v.x, v.y, r + 14 * (1 - k), (r + 14 * (1 - k)) * CFG.VIEW.tilt, 0, 0, 7); ctx.stroke();
    ctx.globalAlpha = k * 0.6;
  }
  const shake = e.st === 'wind' && (e.type === 'charger' || e.type === 'bomber') ? rand(-2, 2) : 0;
  const lift = e.type === 'leaper' && e.st === 'act' ? Math.sin(clamp(e.t / ENEMIES.leaper.air, 0, 1) * Math.PI) * 40 : 0;
  const face = Math.cos(e.a) < 0 ? -1 : 1, still = e.stun > 0 || e.spawnT > 0;
  const st = { t: W.t + e.id, fl: e.flash > 0, wind: e.st === 'wind', stun: e.stun > 0, walk: still ? 0 : Math.sin(W.t * 14 + e.id) };
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(v.x, v.y, r * 1.1 * L.size, r * 0.45 * L.size, 0, 0, 7); ctx.fill();
  ctx.save(); ctx.translate(v.x + shake, v.y - lift); ctx.scale(face * L.size, L.size);
  ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const eye = MON_ART[e.type](ctx, r, L, st);
  // 眼睛發光：看得出牠面向哪邊、還醒著（暈了就暗掉）
  if (!still) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, eye[0], eye[1], L.eye, 3 + r * 0.12); ctx.globalCompositeOperation = 'source-over'; }
  ctx.fillStyle = still ? '#5a4a40' : L.eye; ctx.fillRect(eye[0] - 1.5, eye[1] - 1.5, 3, 3);
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawEnemyStatus(ctx, e) {
  if (e.spawnT > 0) return;
  const v = R.ease.get((e.type === 'boss' ? 'b' : 'e') + e.id) || e, top = v.y - e.r - 14;
  if (e.hp < e.maxhp && e.type !== 'boss') {
    ctx.fillStyle = '#2a0a12'; ctx.fillRect(v.x - e.r, top + 4, e.r * 2, 4);
    ctx.fillStyle = '#ff5470'; ctx.fillRect(v.x - e.r, top + 4, e.r * 2 * clamp(e.hp / e.maxhp, 0, 1), 4);
  }
  const tags = [];
  if (e.poison > 0) tags.push(['毒' + e.poison, STATUS_C.poison]);
  if (e.vuln > 0) tags.push(['易傷', STATUS_C.vuln]);
  if (e.weak > 0) tags.push(['虛弱', STATUS_C.weak]);
  if (e.stun > 0.25) tags.push(['暈', '#ffd84d']);
  ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
  let x = v.x - (tags.length - 1) * 17;
  for (const [t, c] of tags) {
    const w = ctx.measureText(t).width + 8;
    ctx.fillStyle = 'rgba(13,10,7,0.8)'; ctx.fillRect(x - w / 2, top - 12, w, 14);
    ctx.fillStyle = c; ctx.fillText(t, x, top - 4);
    x += 34;
  }
}

// 蟲母：屍蟲的母親——後面拖著一大袋卵，前面立起來的上身、大顎；第 2 階段卵袋發紅光
function drawBoss(ctx, b, dt) {
  if (b.kind === 'worm') return drawWorm(ctx, b, dt);
  const v = R.eased('b' + b.id, b.x, b.y, dt), r = b.r;
  const air = b.m && b.m.id === 'pounce' && b.m.st === 'air', lift = air ? Math.sin(clamp(b.m.t / 0.55, 0, 1) * Math.PI) * 50 : 0;
  const face = Math.cos(b.a) < 0 ? -1 : 1, fl = b.flash > 0, wind = b.m && b.m.st === 'wind', walk = Math.sin(W.t * 6);
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(v.x, v.y, r * 1.6, r * 0.55, 0, 0, 7); ctx.fill();
  ctx.save(); ctx.translate(v.x, v.y - lift); ctx.scale(face, 1);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // 腳：三對，後面那邊暗
  for (const [col, w, off] of [['#1e1712', 7, -6], [INK, 8, 0]]) for (let i = 0; i < 3; i++) {
    const x0 = -r * 0.1 + i * r * 0.32 + off, sw = walk * (i % 2 ? 5 : -5);
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, -r * 0.7); ctx.lineTo(x0 + (i - 1) * r * 0.35, -r * 1.05); ctx.lineTo(x0 + (i - 1) * r * 0.55 + sw, 0); ctx.stroke();
    if (col === INK) { ctx.strokeStyle = '#5e4a3c'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x0, -r * 0.7); ctx.lineTo(x0 + (i - 1) * r * 0.35, -r * 1.05); ctx.lineTo(x0 + (i - 1) * r * 0.55 + sw, 0); ctx.stroke(); }
  }
  ctx.strokeStyle = INK; ctx.lineWidth = 4;
  // 卵袋
  const sac = b.phase === 2 ? '#c98a8a' : '#d8c8b4';
  blob(ctx, -r * 0.8, -r * 0.72, r * 1.05, r * 0.7, fl ? '#fff' : sac);
  ctx.strokeStyle = '#9a8470'; ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(-r * 0.4 - i * r * 0.38, -r * 0.72, r * 0.16, r * 0.62 - i * 6, 0, -1.4, 1.4); ctx.stroke(); }
  ctx.globalCompositeOperation = 'lighter';
  for (const [x, y] of [[-1.15, -0.85], [-0.75, -0.5], [-0.55, -1.0], [-1.35, -0.55]]) glow(ctx, x * r, y * r, b.phase === 2 ? '#ff2a4a' : '#b6ff5c', 7 + Math.sin(W.t * (b.phase === 2 ? 12 : 4) + x * 3) * 2, 0.8);
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = INK; ctx.lineWidth = 4;
  // 上身、頭
  blob(ctx, r * 0.25, -r * 1.05, r * 0.55, r * 0.62, fl ? '#fff' : '#4a2a3e');
  ctx.strokeStyle = '#6e3d5a'; ctx.lineWidth = 3; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(r * 0.0, -r * (1.35 - i * 0.25)); ctx.lineTo(r * 0.55, -r * (1.3 - i * 0.25)); ctx.stroke(); }
  ctx.strokeStyle = INK; ctx.lineWidth = 4;
  blob(ctx, r * 0.78, -r * 1.55, r * 0.42, r * 0.38, fl ? '#fff' : '#2e1a28');
  // 大顎：蓄力時張開
  const jaw = 0.25 + Math.sin(W.t * 8) * 0.08 + (wind ? 0.3 : 0);
  for (const [col, w] of [[INK, 9], ['#e0c8b0', 4]]) { ctx.strokeStyle = col; ctx.lineWidth = w; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(r * 1.1, -r * 1.5 + s * r * 0.1); ctx.quadraticCurveTo(r * 1.5, -r * 1.5 + s * r * (0.1 + jaw), r * 1.55, -r * 1.5 + s * r * 0.02); ctx.stroke(); } }
  // 眼睛（一排）
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) glow(ctx, r * (0.82 + i * 0.1), -r * (1.68 - i * 0.05), '#ffe14d', 4);
  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();
}

function drawBullets(ctx) {
  ctx.globalCompositeOperation = 'lighter';
  for (const e of W.eb) glow(ctx, e.x, e.y, '#ff5a3d', e.r + 3);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#ffe8d0';
  for (const e of W.eb) { ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 0.55, 0, 7); ctx.fill(); }
}


const lobPos = o => { const k = clamp(o.t / o.dur, 0, 1); return { x: lerp(o.x0, o.x1, k), y: lerp(o.y0, o.y1, k), h: Math.sin(Math.PI * k) * 50 }; };
function drawOrb(ctx, o) {
  const left = CFG.CARD.orbLife - o.t, a = left < 2 && Math.floor(left * 6) % 2 ? 0.35 : 1, h = 10 + Math.sin(performance.now() / 220 + o.id) * 3;
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(o.x, o.y, 6, 3, 0, 0, 7); ctx.fill();
  glow(ctx, o.x, o.y - h, '#fff0a0', 16, 0.6 * a);
  ctx.globalAlpha = a; ctx.fillStyle = '#fffbe0'; ctx.beginPath(); ctx.arc(o.x, o.y - h, 4.5, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
}
function drawLobShadow(ctx, o) {
  const p = lobPos(o);
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(p.x, p.y, 7, 4, 0, 0, 7); ctx.fill();
  const L = moveDef(playerBySlot(o.slot), o.key);
  if (L) { ctx.strokeStyle = 'rgba(140,255,90,0.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(o.x1, o.y1, L.r, 0, 7); ctx.stroke(); }
}
function drawLob(ctx, o) {
  const p = lobPos(o);
  ctx.fillStyle = '#3c5a3c'; ctx.strokeStyle = '#0a0705'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y - p.h, 6, 0, 7); ctx.fill(); ctx.stroke();
  glow(ctx, p.x, p.y - p.h, '#8cff5a', 7);
  // 埋設：落地後閃，越快炸閃越快
  if (o.fz && o.t >= o.dur) { const left = o.dur + o.fz - o.t; glow(ctx, p.x, p.y, MODES.mine.col, 14, 0.5 + 0.5 * Math.sin(W.t * (12 + 30 * (1 - left / o.fz)))); }
}

function drawFx(ctx) {
  ctx.globalCompositeOperation = 'lighter';
  for (const p of Fx.parts) { ctx.globalAlpha = clamp(p.life / p.max, 0, 1); ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * p.life / p.max), 0, 7); ctx.fill(); }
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
function drawNums(ctx) {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const n of Fx.nums) {
    ctx.globalAlpha = clamp(n.life * 2.5, 0, 1);
    ctx.save(); upright(ctx, n.x, n.y);
    ctx.font = n.big ? 'bold 24px sans-serif' : 'bold 15px sans-serif';
    ctx.lineWidth = 4; ctx.strokeStyle = '#0a0705'; ctx.strokeText(n.v, n.x, n.y); ctx.fillStyle = n.c; ctx.fillText(n.v, n.x, n.y);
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
  if (b.under) {
    for (let i = 0; i < 5; i++) { const q = wormTrail[i * 3] || v; ctx.fillStyle = `rgba(120,90,50,${0.7 - i * 0.12})`; ctx.beginPath(); ctx.ellipse(q.x, q.y, r * (0.9 - i * 0.1), r * (0.6 - i * 0.07), 0, 0, 7); ctx.fill(); }
    ctx.strokeStyle = 'rgba(255,177,74,0.6)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(v.x, v.y, r * 0.9 + Math.sin(W.t * 12) * 4, 0, 7); ctx.stroke();
    return;
  }
  for (let i = 7; i >= 1; i--) {
    const q = wormTrail[Math.min(wormTrail.length - 1, i * 5)] || v, rr = r * (1 - i * 0.08);
    ctx.fillStyle = fl ? '#fff' : i % 2 ? '#a89478' : '#c4b294'; ctx.strokeStyle = '#0a0705'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(q.x, q.y, rr, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#6e5a44'; ctx.beginPath(); ctx.arc(q.x, q.y, rr * 0.35, 0, 7); ctx.fill();
  }
  ctx.save(); ctx.translate(v.x, v.y); ctx.rotate(b.a);
  ctx.fillStyle = fl ? '#fff' : '#d4c4a4'; ctx.strokeStyle = '#0a0705'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.stroke();
  const open = 0.3 + Math.sin(W.t * 7) * 0.1 + (b.m ? 0.25 : 0);
  ctx.fillStyle = '#2a1410'; ctx.beginPath(); ctx.moveTo(r * 0.2, 0); ctx.arc(0, 0, r * 0.95, -open, open); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe0a0'; for (let i = -2; i <= 2; i++) { const a = i * open / 2.5; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95); ctx.lineTo(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6 + 3); ctx.lineTo(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6 - 3); ctx.fill(); }
  ctx.restore();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, v.x - Math.cos(b.a) * r * 0.4, v.y - Math.sin(b.a) * r * 0.4, b.phase === 2 ? '#ff2a4a' : '#ffb14a', 12 * (1 + Math.sin(W.t * (b.phase === 2 ? 14 : 5)) * 0.2));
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
// 自己站在哪個東西旁邊（RoomUI 也用：按 E 打開）
function nearObj(p) {
  const room = myRoom(), obj = room && ROOM_KINDS[room.kind].obj;
  return obj && p && !p.down && roomCalm(room) && Math.hypot(p.x - A.w / 2, p.y - A.h / 2) < CFG.RUN.objR ? obj : null;
}
function drawRoom(ctx, room, me) {
  if (!room) return;
  const mineHere = me && me.room === room.id;
  const calm = roomCalm(room), D = CFG.RUN.door;
  // 門：開著＝亮的缺口＋往外的箭頭和隔壁的種類；關著（打仗中）＝紅色的柵欄
  for (const d of openDoors(room)) {
    const dp = doorPos(d), horiz = d === 'n' || d === 's', nb = Run.rooms[room.doors[d]], T = ROOM_KINDS[nb.kind];
    ctx.save(); ctx.translate(dp.x, dp.y); if (!horiz) ctx.rotate(Math.PI / 2);
    const out = (d === 'n' || d === 'e') ? -1 : 1;   // 往場外的方向（轉完之後的 y）
    ctx.fillStyle = calm ? '#1e1812' : '#2a0d16'; ctx.fillRect(-D / 2, -14, D, 28);
    ctx.strokeStyle = calm ? (nb.seen ? '#b8a890' : '#ffd84d') : '#ff3d5c';   // 走過的門暗一點，沒去過的亮金 ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-D / 2, 0); ctx.lineTo(-D / 2, out * 30); ctx.moveTo(D / 2, 0); ctx.lineTo(D / 2, out * 30); ctx.stroke();
    if (!calm) { ctx.lineWidth = 3; ctx.beginPath(); for (let x = -D / 2 + 12; x < D / 2; x += 16) { ctx.moveTo(x, -10); ctx.lineTo(x, 10); } ctx.stroke(); }
    ctx.restore();
    if (calm) {
      const lx = dp.x + (d === 'w' ? 40 : d === 'e' ? -40 : 0), ly = dp.y + (d === 'n' ? 34 : d === 's' ? -30 : 0);
      const t = nb.seen || nb.kind === 'boss' ? T.name : '？', col = nb.seen || nb.kind === 'boss' ? T.col : '#ffd84d';
      onTop(c => { c.save(); upright(c, lx, ly); c.font = 'bold 14px sans-serif'; c.textAlign = 'center'; c.lineWidth = 4; c.strokeStyle = '#0a0705'; c.strokeText(t, lx, ly); c.fillStyle = col; c.fillText(t, lx, ly); c.restore(); });
    }
  }
  // 裂牆：密室藏在後面（牆上有裂縫，對著它揮刀打開）
  if (room.hidden && !room.revealed) {
    const dp = doorPos(room.hidden), horiz = room.hidden === 'n' || room.hidden === 's';
    ctx.save(); ctx.translate(dp.x, dp.y); if (!horiz) ctx.rotate(Math.PI / 2);
    glow(ctx, 0, 0, '#ff8ad8', 30, 0.25 + 0.15 * Math.sin(W.t * 3));
    ctx.strokeStyle = 'rgba(255,138,216,0.8)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-60, -6); ctx.lineTo(-34, 8); ctx.lineTo(-12, -8); ctx.lineTo(6, 9); ctx.lineTo(28, -6); ctx.lineTo(60, 4);
    ctx.moveTo(-12, -8); ctx.lineTo(-6, -24); ctx.moveTo(28, -6); ctx.lineTo(36, 20); ctx.stroke();
    ctx.restore();
  }
  // 房間中間的東西：地上一個發光的徽記（用過的變暗）；字寫在徽記下面，角色站上去不會蓋住
  const obj = ROOM_KINDS[room.kind].obj;
  if (obj && calm) {
    const L = OBJ_LOOK[obj], used = room.used[Net.mySlot] && obj !== 'shop', cx = A.w / 2, cy = A.h / 2, k = 0.5 + 0.5 * Math.sin(W.t * 2.5);
    ctx.globalAlpha = used ? 0.35 : 1;
    glow(ctx, cx, cy, L.col, 70, 0.35 + 0.15 * k);
    ctx.strokeStyle = L.col; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, 62, 0, 7); ctx.stroke();
    ctx.globalAlpha *= 0.5; ctx.setLineDash([10, 8]); ctx.lineDashOffset = -W.t * 20; ctx.beginPath(); ctx.arc(cx, cy, 74, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    ctx.globalAlpha = used ? 0.35 : 1;
    ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + Math.PI / 6; ctx.lineTo(cx + Math.cos(a) * 40, cy + Math.sin(a) * 40); } ctx.closePath();
    ctx.fillStyle = 'rgba(26,20,15,0.85)'; ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
    ctx.save(); upright(ctx, cx, cy); ctx.font = '900 30px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = L.col; ctx.fillText(ROOM_KINDS[room.kind].mark, cx, cy + 1); ctx.restore();
    // 字在徽記上面；走近了換成按鍵提示（玩家多半從下面的門走進來，不會蓋住）
    const near = mineHere && nearObj(me) && !RoomUI.on;
    if (!near) { const a = ctx.globalAlpha; onTop(c => { c.save(); upright(c, cx, cy - 92); c.globalAlpha = a; c.font = 'bold 15px sans-serif'; c.textAlign = 'center'; c.lineWidth = 4; c.strokeStyle = '#0a0705'; c.strokeText(L.text, cx, cy - 92); c.fillStyle = L.col; c.fillText(L.text, cx, cy - 92); c.restore(); }); }
    ctx.textBaseline = 'alphabetic'; ctx.globalAlpha = 1;
    if (near) keyPrompt(cx, cy - 96, 'E', used ? '用過了（看牌組）' : L.act.replace('按 E ', ''));
  }
  // 王房打完：中間的洞
  if (room.stairs) {
    const cx = A.w / 2, cy = A.h / 2, k = 0.5 + 0.5 * Math.sin(W.t * 4);
    ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(cx, cy, 44, 0, 7); ctx.fill();
    ctx.strokeStyle = `rgba(255,216,77,${0.5 + 0.5 * k})`; ctx.lineWidth = 5; ctx.stroke();
    onTop(c => { c.save(); upright(c, cx, cy - 58); c.font = 'bold 15px sans-serif'; c.textAlign = 'center'; c.fillStyle = '#ffd84d'; c.fillText('走進洞裡：下一層', cx, cy - 58); c.restore(); });
  }
}

// 鍵帽＋一句說明，例：[E] 打開寶箱
function keyPrompt(x, y, key, text) { onTop(ctx => keyPromptNow(ctx, x, y, key, text)); }
function keyPromptNow(ctx, x, y, key, text) {
  ctx.save(); upright(ctx, x, y);
  ctx.font = 'bold 15px sans-serif'; ctx.textBaseline = 'middle';
  const tw = ctx.measureText(text).width, kw = Math.max(26, ctx.measureText(key).width + 14), w = kw + 8 + tw + 18, x0 = x - w / 2;
  ctx.fillStyle = 'rgba(17,12,9,0.85)'; chamferRect(ctx, x0, y - 17, w, 34, 8); ctx.fill();
  ctx.fillStyle = '#564637'; ctx.beginPath(); ctx.roundRect(x0 + 6, y - 12, kw, 24, 4); ctx.fill();
  ctx.strokeStyle = '#8fa4e8'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(key, x0 + 6 + kw / 2, y + 1);
  ctx.textAlign = 'left'; ctx.fillText(text, x0 + kw + 14, y + 1);
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center';
  ctx.restore();
}
// 斜角的框（跟 HTML 的 .plate 一樣的形狀）
function chamferRect(ctx, x, y, w, h, c) {
  ctx.beginPath(); ctx.moveTo(x + c, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h - c); ctx.lineTo(x + w - c, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + c); ctx.closePath();
}
function plate(ctx, x, y, w, h, edge = '#5a4939', c = 12) {
  const g = ctx.createLinearGradient(x, y, x + w * 0.3, y + h);
  g.addColorStop(0, 'rgba(54,42,32,0.92)'); g.addColorStop(1, 'rgba(24,18,13,0.92)');
  ctx.fillStyle = g; chamferRect(ctx, x, y, w, h, c); ctx.fill();
  ctx.strokeStyle = edge; ctx.lineWidth = 2; ctx.stroke();
}

// 下一刀預覽（世界座標，只畫自己的）：角色旁邊的小圖示畫出下一刀的形狀，不用讀字
function shapeIcon(ctx, x, y, d, size, col) {
  ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2.5;
  const r = size;
  if (d.shape === 'fan') { ctx.beginPath(); ctx.moveTo(x - r * 0.6, y + r * 0.5); ctx.arc(x - r * 0.6, y + r * 0.5, r * 1.3, -Math.PI / 2 + 0.2, -0.2); ctx.closePath(); ctx.globalAlpha = 0.45; ctx.fill(); ctx.globalAlpha = 1; ctx.stroke(); }
  else if (d.shape === 'line') { ctx.beginPath(); ctx.moveTo(x - r, y + r * 0.7); ctx.lineTo(x + r, y - r * 0.7); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x + r, y - r * 0.7); ctx.lineTo(x + r * 0.35, y - r * 0.6); ctx.lineTo(x + r * 0.75, y - r * 0.05); ctx.closePath(); ctx.fill(); }
  else if (d.shape === 'ring') { ctx.beginPath(); ctx.arc(x, y, r * 0.85, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y, r * 0.3, 0, 7); ctx.fill(); }
  else if (d.shape === 'lob') { ctx.beginPath(); ctx.arc(x + r * 0.4, y - r * 0.1, r * 0.55, 0, 7); ctx.globalAlpha = 0.45; ctx.fill(); ctx.globalAlpha = 1; ctx.stroke(); ctx.beginPath(); ctx.moveTo(x - r, y + r * 0.7); ctx.quadraticCurveTo(x - r * 0.4, y - r, x + r * 0.2, y - r * 0.2); ctx.stroke(); }
  // 有「之後再出手」的特性：右下角小點（飛出去、轉一圈、多打一次）
  if (d.parts && d.parts.length) { ctx.beginPath(); ctx.arc(x + r * 0.9, y + r * 0.9, 3.5, 0, 7); ctx.fill(); }
}
// 腳下的連擊層數：存滿是一排實心的格子（一眼看得出還能存幾層）
function drawChain(ctx, me) {
  const n = me.chain || 0, max = CFG.CARD.chainMax;
  if (!n) return;
  const w = 9, g = 3, x0 = me.x - (max * (w + g) - g) / 2, y = me.y + me.r + 8;
  for (let i = 0; i < max; i++) { ctx.fillStyle = i < n ? TRAITS.chain.col : 'rgba(255,122,61,0.18)'; chamferRect(ctx, x0 + i * (w + g), y, w, 6, 2); ctx.fill(); }
}
function drawNextCards(ctx, me) {
  const nx = peekCards(me, previewN(me));
  let x = me.x + 26;
  nx.forEach((n, i) => {
    if (!n.card) return;
    const c = n.card, col = n.big ? '#ffd84d' : c.tr.length ? TRAITS[c.tr[0]].col : SHAPES[CARDS[c.id].shape].col, sc = i ? 0.75 : 1;
    const im = cardArtImage(c, 140, 96), y = me.y + 20, aw = 34 * sc, ah = 24 * sc;
    ctx.font = `bold ${Math.round(13 * sc)}px sans-serif`;
    // 下一張會用掉連擊：牌名後面寫多打幾點
    // 甲擊：寫護甲會變成多少
    const plus = !i ? realDmg(c, n.hv, me, true) - realDmg(c, n.hv, me, false) : 0;
    const md = CARDS[c.id].mode, name = (md ? MODES[md].name + '・' : '') + cardName(c) + (plus ? ` +${plus}` : '') + (n.ld ? ' 快' : n.hv ? ' 重' : ''), w = aw + ctx.measureText(name).width + 12;
    ctx.globalAlpha = i ? 0.6 : 1;
    ctx.fillStyle = 'rgba(17,12,9,0.88)'; chamferRect(ctx, x, y, w, ah + 6, 5); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = n.big ? 2.5 : 1.5; ctx.stroke();
    if (im.complete) ctx.drawImage(im, x + 3, y + 3, aw, ah);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = col; ctx.fillText(name, x + aw + 7, y + ah / 2 + 3);
    ctx.textBaseline = 'alphabetic'; ctx.globalAlpha = 1;
    x += w + 4;
  });
}

// 小地圖（右上）：去過的房間有顏色和字、知道但沒去過的只有框、現在這間外框亮；密室沒打開前是空缺
function drawMinimap(ctx, x0, y0) {
  const cur = (myRoom() || {}).id, rooms = Run.rooms.filter(r => r.known || r.kind === 'boss');
  if (!rooms.length) return 0;
  const minX = Math.min(...rooms.map(r => r.gx)), maxX = Math.max(...rooms.map(r => r.gx)), minY = Math.min(...rooms.map(r => r.gy)), maxY = Math.max(...rooms.map(r => r.gy));
  const C = 26, G = 8, w = (maxX - minX + 1) * (C + G) + G, h = (maxY - minY + 1) * (C + G) + G, ox = x0 - w;
  plate(ctx, ox - 6, y0 - 6, w + 12, h + 12, '#77604d', 10);
  const pos = r => ({ x: ox + G + (r.gx - minX) * (C + G), y: y0 + G + (r.gy - minY) * (C + G) });
  // 走道
  ctx.strokeStyle = '#605041'; ctx.lineWidth = 3;
  for (const r of rooms) for (const d of openDoors(r)) { const o = Run.rooms[r.doors[d]]; if (!o.known && o.kind !== 'boss') continue; const a = pos(r), b = pos(o); ctx.beginPath(); ctx.moveTo(a.x + C / 2, a.y + C / 2); ctx.lineTo(b.x + C / 2, b.y + C / 2); ctx.stroke(); }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold 13px sans-serif';
  for (const r of rooms) {
    const { x, y } = pos(r), T = ROOM_KINDS[r.kind], show = r.seen || r.kind === 'boss';
    ctx.fillStyle = r.seen ? '#3f3226' : '#1e1812'; ctx.fillRect(x, y, C, C);
    const mine = r.id === cur, fightHere = r.id === W.room && !mine;
    ctx.strokeStyle = mine ? '#fff' : fightHere ? '#ff3d5c' : show ? T.col : '#706256'; ctx.lineWidth = mine || fightHere ? 3 : 1.5; ctx.strokeRect(x, y, C, C);
    if (show) { ctx.fillStyle = T.col; ctx.globalAlpha = r.seen && roomCalm(r) && !mine ? 0.6 : 1; ctx.fillText(T.mark, x + C / 2, y + C / 2 + 1); ctx.globalAlpha = 1; }
    // 隊友在這間：右下角一個他的顏色的點
    W.players.filter(q => q.slot !== Net.mySlot && !q.gone && q.room === r.id).forEach((q, i) => { ctx.fillStyle = q.color; ctx.beginPath(); ctx.arc(x + C - 4 - i * 6, y + C - 4, 3, 0, 7); ctx.fill(); });
  }
  ctx.textBaseline = 'middle';
  return h;
}

// ---------- HUD ----------
function drawHud(ctx, me) {
  const w = R.w, h = R.h, b = W.boss;
  ctx.textBaseline = 'middle';
  if (Fx.hurtFlash > 0) { const g = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.8); g.addColorStop(0, 'rgba(255,0,40,0)'); g.addColorStop(1, `rgba(255,0,40,${Fx.hurtFlash})`); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); }
  // 上方：王的血條，或這間房的名字＋現在要做什麼
  if (iFight() && b && b.hp > 0 || W.result && W.result.win) {
    const bw = Math.min(680, w * 0.55), bx = (w - bw) / 2, by = 30, hp = b ? Math.max(0, b.hp) : 0, max = b ? b.maxhp : 1;
    const BB = BOSSES[b ? b.kind : 'mother'] || BOSSES.mother;
    plate(ctx, bx - 14, by - 22, bw + 28, 52, UI_C.blood, 12);
    ctx.fillStyle = '#2a0a16'; ctx.fillRect(bx, by + 4, bw, 16);
    const hg = ctx.createLinearGradient(0, by, 0, by + 20); hg.addColorStop(0, b && b.phase === 2 ? '#ff6a4a' : '#e0584a'); hg.addColorStop(1, b && b.phase === 2 ? '#a0100a' : '#7a1418');
    ctx.fillStyle = hg; ctx.fillRect(bx, by + 4, bw * clamp(hp / max, 0, 1), 16);
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(bx + bw * BB.phase2 - 1, by + 2, 2, 20);
    ctx.font = '900 15px sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = BB.col; ctx.fillText(BB.name + (b && b.under ? '（在地下）' : ''), bx, by - 8);
    ctx.textAlign = 'right'; ctx.fillStyle = '#fff'; ctx.fillText(`${Math.ceil(hp)} / ${max}`, bx + bw, by - 8);
    if (b) drawStatusRow(ctx, b, w / 2, by + 44);
  } else {
    const wv = myRoom(), T = wv && ROOM_KINDS[wv.kind], left = W.enemies.length + (W.pending ? W.pending.length : 0);
    if (T) {
      const go = me && me.go, other = W.room != null && W.room !== wv.id && Run.rooms[W.room];
      const sub = go ? `${go.to === 'down' ? '往下一層' : '移動中'}… ${Math.max(0, go.t).toFixed(1)}` : !roomCalm(wv) ? (T.boss ? (W.boss ? '' : '王要來了…') : left ? `剩 ${left} 隻` : '') : wv.stairs ? '跳進中間的洞去下一層' : other ? `隊友在${ROOM_KINDS[other.kind].name}房打架` : '走進門去下一間';
      ctx.font = '900 20px sans-serif'; const tw = ctx.measureText(T.name).width; ctx.font = 'bold 14px sans-serif'; const sw = sub ? ctx.measureText(sub).width + 22 : 0;
      const pw = tw + sw + 44, px = (w - pw) / 2;
      plate(ctx, px, 14, pw, 38, T.col, 10);
      ctx.textAlign = 'left'; ctx.font = '900 20px sans-serif'; ctx.fillStyle = T.col; ctx.fillText(T.name, px + 20, 34);
      if (sub) { ctx.font = 'bold 14px sans-serif'; ctx.fillStyle = go ? '#ffd84d' : other ? '#ff8a8a' : '#ece0d6'; ctx.fillText(sub, px + 20 + tw + 20, 34); }
    }
  }
  // 右上：小地圖、第幾層、這層的王、時間
  const mh = drawMinimap(ctx, w - 22, 22);
  ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = '#b7aca3';
  ctx.fillText(`第 ${Run.floor + 1}／${CFG.FLOORS.length} 層　王：${BOSSES[CFG.FLOORS[Run.floor].boss].name}　${fmtTime(W.t)}`, w - 22, 22 + mh + 22);
  // 左上：隊友（自己在左下）
  let ty = 22;
  for (const p of W.players) {
    if (p === me) continue;
    plate(ctx, 16, ty, 210, 44, '#473b30', 8);
    ctx.fillStyle = p.color; ctx.fillRect(16, ty + 8, 3, 28);
    ctx.textAlign = 'left'; ctx.fillStyle = p.color; ctx.font = 'bold 13px sans-serif'; ctx.fillText(p.name, 28, ty + 14);
    const pr = roomOf(p), where = me && pr && p.room !== me.room ? `・在${ROOM_KINDS[pr.kind].name}` : '';
    ctx.fillStyle = '#9e9287'; ctx.font = '11px sans-serif'; ctx.fillText(CHARS[p.char].name + (p.gone ? '・斷線' : p.down ? '・倒地' : '') + where, 28 + ctx.measureText(p.name).width + 22, ty + 14);
    ctx.fillStyle = '#2a0a16'; ctx.fillRect(28, ty + 26, 184, 8);
    ctx.fillStyle = p.gone ? '#555' : p.down ? '#ff5470' : '#6bff8f'; ctx.fillRect(28, ty + 26, 184 * (p.gone ? 1 : clamp(p.hp / p.maxhp, 0, 1)), 8);
    if (p.armor > 0) { ctx.fillStyle = STATUS_C.armor; ctx.fillRect(28, ty + 35, 184 * p.armor / CFG.STATUS.armor.max, 2); }
    if (p.str > 0) { ctx.fillStyle = STATUS_C.str; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'right'; ctx.fillText('力量 ' + p.str, 212, ty + 14); }
    ty += 52;
  }
  if (!me) return;
  drawMyPanel(ctx, me, h);
  drawActionBar(ctx, me, w, h);
  drawHint(ctx, me, w);
  // 準星
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(Input.mx, Input.my, 9, 0, 7);
  ctx.moveTo(Input.mx - 15, Input.my); ctx.lineTo(Input.mx - 5, Input.my); ctx.moveTo(Input.mx + 5, Input.my); ctx.lineTo(Input.mx + 15, Input.my); ctx.stroke();
  // 大字：後面一條橫的光帶
  let by2 = h * 0.24;
  for (const bn of Fx.banners) {
    const a = clamp(bn.life * 2, 0, 1), sc = 1 + Math.max(0, bn.life - bn.max + 0.15) * 3;
    ctx.globalAlpha = a; ctx.textAlign = 'center';
    const band = ctx.createLinearGradient(0, 0, w, 0); band.addColorStop(0, 'rgba(17,12,9,0)'); band.addColorStop(0.5, 'rgba(17,12,9,0.75)'); band.addColorStop(1, 'rgba(17,12,9,0)');
    ctx.fillStyle = band; ctx.fillRect(0, by2 - 34, w, bn.sub ? 82 : 62);
    ctx.fillStyle = bn.color; ctx.globalAlpha = a * 0.6; ctx.fillRect(w / 2 - 160, by2 - 34, 320, 2); ctx.globalAlpha = a;
    ctx.font = `italic 900 ${Math.round(44 * sc)}px sans-serif`; ctx.lineWidth = 7; ctx.strokeStyle = '#0a0705'; ctx.strokeText(bn.text, w / 2, by2); ctx.fillStyle = bn.color; ctx.fillText(bn.text, w / 2, by2);
    if (bn.sub) { ctx.font = 'bold 17px sans-serif'; ctx.lineWidth = 4; ctx.strokeText(bn.sub, w / 2, by2 + 34); ctx.fillStyle = '#fff'; ctx.fillText(bn.sub, w / 2, by2 + 34); }
    by2 += 90;
  }
  ctx.globalAlpha = 1;
  if (me.down && W.mode === 'fight') { ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ff8098'; ctx.fillText(W.players.length > 1 ? '你倒地了：隊友靠近就能救你起來' : '你倒地了', w / 2, h * 0.62); }
}
// 第一次碰到才教：一次一條，做到了（或看夠久了）就收掉，這台電腦之後不再出現
//   when：什麼時候該教；done：做到了就收（沒有就是看 dur 秒）；keys：[按鍵, 說明]，按鍵空白就只有字
const ST_HINT = (k, n, txt) => ({ id: 'st_' + k, when: () => W.enemies.some(e => e[k] > 0) || (W.boss && W.boss[k] > 0), dur: 5, col: STATUS_C[k], keys: () => [['', `${n}：${txt()}（誰上的，大家打都算）`]] });
const HINTS = [
  { id: 'move', when: () => Run.floor === 0, done: s => s.moved > 0.6, max: 25, keys: () => [['WASD', '移動']] },
  { id: 'attack', when: () => Run.floor === 0, done: s => s.lmb, max: 25, keys: () => [['左鍵', '照牌組的順序出招，按住一直出'], ['Tab', '排順序']] },
  { id: 'skill', when: me => !roomCalm(myRoom()), done: s => s.rmb && s.dash, max: 12, keys: me => [['右鍵', CHARS[me.char].rmb.name], ['Space', '衝刺（衝的時候不會受傷）']] },
  { id: 'chain', when: me => me.chain > 0, dur: 6, col: '#ff7a3d', keys: () => [['', `連擊：有連擊的牌打中會存一層，下一張沒有連擊的牌一次打出去（打空就斷）`]] },
  { id: 'orb', when: me => (W.orbs || []).some(o => o.rm === me.room), dur: 6, col: '#fff0a0', keys: () => [['', `光球：受傷的人走過去撿，回 ${CFG.CARD.orbHeal} 血；驅魔神官按右鍵祈禱一次吸過來`]] },
  { id: 'tele', when: () => W.tele.length > 0, dur: 5, col: '#ff5470', keys: () => [['', '地上變紅＝要打過來了，看到就閃']] },
  { id: 'map', when: () => roomCalm(myRoom()) && Run.rooms.filter(r => r.seen).length >= 3, max: 10,   // 打開地圖就算學會（RoomUI.open 收掉）
    keys: () => [['M', '地圖：點走過的房間直接過去']] },
  // 力量：一段時間內的 buff（誰給的不寫在這：給隊友是技能的效果）
  { id: 'st_str', when: me => me.str > 0, dur: 5, col: STATUS_C.str, keys: () => [['', `力量：${CFG.STATUS.str.dur} 秒內每一下 +${CFG.STATUS.str.per} 傷害（每層）`]] },
  ST_HINT('vuln', '易傷', () => `受到的傷害 ×${CFG.STATUS.vuln.mul}`),
  ST_HINT('weak', '虛弱', () => `打人的傷害 ×${CFG.STATUS.weak.mul}`),
  ST_HINT('poison', '中毒', () => '每秒扣「層數」的血'),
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
  ctx.font = 'bold 15px sans-serif'; ctx.textBaseline = 'middle';
  const kw = k => k ? Math.max(28, ctx.measureText(k).width + 14) : 0;
  const total = parts.reduce((t, [k, x]) => t + (k ? kw(k) + 8 : 0) + ctx.measureText(x).width + 24, 0) + 16;
  let x = (w - total) / 2; const y = 84;
  ctx.globalAlpha = a;
  plate(ctx, x, y - 20, total, 40, H.col || UI_C.accent, 9);
  x += 20;
  for (const [k, t] of parts) {
    if (k) { const kk = kw(k); ctx.fillStyle = '#564637'; ctx.beginPath(); ctx.roundRect(x, y - 13, kk, 26, 4); ctx.fill(); ctx.strokeStyle = '#8fa4e8'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(k, x + kk / 2, y + 1); x += kk + 8; }
    ctx.textAlign = 'left'; ctx.fillStyle = H.col || '#f5efe9'; ctx.fillText(t, x, y + 1); x += ctx.measureText(t).width + 24;
  }
  ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic';
}
// HUD 的高度：鏡頭在房間下緣時多讓出這麼多，南邊的門和怪不會被擋住
const HUD_H = 132;
// 左下：自己（頭像、分段血條、經驗條、護甲、力量、金幣、還沒選的獎勵）
const XP_C = '#8fb4ff';
function drawMyPanel(ctx, me, h) {
  const x = 16, y = h - 112, C = CHARS[me.char];
  plate(ctx, x, y, 320, 96, UI_C.accent + '99', 14);
  ctx.fillStyle = me.color; ctx.fillRect(x + 2, y + 14, 3, 68);   // 玩家顏色（跟頭上名字同色）
  ctx.save(); ctx.beginPath(); ctx.rect(x + 8, y + 8, 80, 80); ctx.clip();
  const g = ctx.createRadialGradient(x + 48, y + 48, 4, x + 48, y + 48, 50); g.addColorStop(0, '#654f3c'); g.addColorStop(1, '#1d1610'); ctx.fillStyle = g; ctx.fillRect(x + 8, y + 8, 80, 80);
  ctx.translate(x + 46, y + 84); ctx.scale(1.35, 1.35);
  drawHero(ctx, { aim: 0.5, color: me.color, char: me.char, r: 16 }, 0, 0, true, null);
  ctx.restore();
  ctx.strokeStyle = UI_C.accent; ctx.lineWidth = 2; ctx.strokeRect(x + 8, y + 8, 80, 80);
  const bx = x + 100, bw = 206;
  ctx.textAlign = 'left'; ctx.font = '900 16px sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(C.name, bx, y + 20);
  { const nw = ctx.measureText(C.name).width; ctx.font = 'bold 13px sans-serif'; ctx.fillStyle = XP_C; ctx.fillText(`Lv ${Run.lv + 1}`, bx + nw + 8, y + 20); }
  ctx.textAlign = 'right'; ctx.font = 'bold 14px sans-serif'; ctx.fillStyle = me.hp / me.maxhp < 0.3 ? '#ff5470' : '#f5efe9'; ctx.fillText(`${Math.ceil(me.hp)} / ${me.maxhp}`, bx + bw, y + 20);
  // 血條：每 10 血一格
  const hy = y + 32, hh = 16, k = clamp(me.hp / me.maxhp, 0, 1);
  ctx.fillStyle = '#2a0a16'; ctx.fillRect(bx, hy, bw, hh);
  const hg = ctx.createLinearGradient(0, hy, 0, hy + hh); const lo = k < 0.3; hg.addColorStop(0, lo ? '#ff8a9a' : '#9dffb5'); hg.addColorStop(1, lo ? '#d0203a' : '#28c058');
  ctx.fillStyle = hg; ctx.fillRect(bx, hy, bw * k, hh);
  ctx.fillStyle = 'rgba(17,12,9,0.7)'; for (let v = 10; v < me.maxhp; v += 10) ctx.fillRect(bx + bw * v / me.maxhp - 1, hy, 2, hh);
  if (me.armor > 0) { ctx.fillStyle = 'rgba(236,225,216,0.9)'; ctx.fillRect(bx, hy - 4, bw * me.armor / CFG.STATUS.armor.max, 3); }
  // 經驗條（全隊一條）：滿了升級，打完這間選一張牌
  ctx.fillStyle = '#1d1a2a'; ctx.fillRect(bx, hy + hh + 3, bw, 4);
  ctx.fillStyle = XP_C; ctx.fillRect(bx, hy + hh + 3, bw * clamp(Run.xp / xpNeed(Run.lv), 0, 1), 4);
  ctx.textAlign = 'left'; ctx.font = 'bold 13px sans-serif';
  let sx = bx;
  ctx.fillStyle = '#ffd84d'; ctx.fillText(`◆ ${Run.gold[me.slot] || 0}`, sx, y + 66); sx += 64;
  if (me.str > 0) { const t = `力量 ${me.str}・${Math.ceil(me.strT)} 秒`; ctx.fillStyle = STATUS_C.str; ctx.fillText(t, sx, y + 66); sx += ctx.measureText(t).width + 12; }   // 一段時間內的 buff：後面是剩幾秒
  if (me.armor > 0) { const t = `護甲 ${Math.ceil(me.armor)}`; ctx.fillStyle = STATUS_C.armor; ctx.fillText(t, sx, y + 66); sx += ctx.measureText(t).width + 12; }
  if (me.prime > 0) { ctx.fillStyle = TRAITS.prime.col; ctx.fillText(`蓄爆 ${me.prime}`, sx, y + 66); }   // 下一次右鍵引爆會更痛
  const off = (Run.offers[me.slot] || []).length, calm = roomCalm(myRoom());
  if (off) { ctx.fillStyle = calm ? '#ffd84d' : '#9e9287'; ctx.fillText(calm ? `有 ${off} 個獎勵：按 Tab 選` : `有 ${off} 個獎勵：打完再選`, bx, y + 84); }
  else if (calm && !RoomUI.on) { ctx.fillStyle = '#9e9287'; ctx.fillText('Tab 牌組　M 地圖', bx, y + 84); }
}
// 中下：左鍵＝下一張牌（小卡）、牌堆（這是第幾招）、右鍵和衝刺（圓的，冷卻用扇形蓋住）
function drawActionBar(ctx, me, w, h) {
  const C = CHARS[me.char], cx = w / 2, y = h - 136;
  const nx = peekCards(me, 1)[0], untilShuffle = (me.pile || []).findIndex(x => x.last) + 1;
  // 牌堆（牌背疊起來）
  const px = cx - 170;
  for (let i = 2; i >= 0; i--) {
    ctx.fillStyle = '#2f241b'; chamferRect(ctx, px + i * 3, y + 22 - i * 3, 58, 82, 7); ctx.fill();
    ctx.strokeStyle = '#836e5c'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(230,180,80,0.35)'; ctx.lineWidth = 1; chamferRect(ctx, px + 8, y + 22 + 8, 42, 66, 5); ctx.stroke();
  // 這一張是這一輪的第幾招（照自己排的順序）
  const N = deckOf(me.slot).length, at = untilShuffle ? N - untilShuffle + 1 : 0;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '900 22px sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(at ? `${at}/${N}` : '—', px + 29, y + 56);
  ctx.font = 'bold 11px sans-serif'; ctx.fillStyle = '#b7aca3'; ctx.fillText('第幾招', px + 29, y + 80);
  // 左鍵：下一張牌（小卡）
  const kx = cx - 98, kw = 116, kh = 112;
  if (nx && nx.card) {
    const c = nx.card, S = SHAPES[CARDS[c.id].shape], edge = nx.big ? '#ffd84d' : S.col;
    plate(ctx, kx, y, kw, kh, edge, 10);
    const im = cardArtImage(c, 140, 96); if (im.complete) ctx.drawImage(im, kx + 7, y + 7, kw - 14, (kw - 14) * 96 / 140);
    ctx.font = '900 15px sans-serif'; ctx.fillStyle = nx.big ? '#ffd84d' : '#fff'; ctx.fillText(cardName(c) + (nx.big ? '！' : ''), kx + kw / 2, y + 83);
    // 特性：彩色小點＋名字
    ctx.font = 'bold 10px sans-serif'; let tx = kx + kw / 2 - (c.tr.length - 1) * 19;
    for (const t of c.tr.slice(0, 3)) { ctx.fillStyle = TRAITS[t].col; ctx.fillText(TRAITS[t].name.slice(0, 2), tx, y + 100); tx += 38; }
    ctx.fillStyle = S.col; ctx.font = '900 12px sans-serif'; ctx.textAlign = 'left'; ctx.fillText(realDmg(c, nx.hv, me, true), kx + 10, y + 14);
  } else plate(ctx, kx, y, kw, kh, '#473b30', 10);
  keyCap(ctx, kx + kw / 2, y + kh + 12, '左鍵');
  if (me.rollT > 0 && nx && nx.card && cardDef(nx.card).shot) { ctx.font = '900 13px sans-serif'; ctx.fillStyle = UP_COL; ctx.fillText(`滾完的箭：變粗、推開 ${me.rollT.toFixed(1)}`, kx + kw / 2, y - 12); }
  // 右鍵、衝刺
  const ab = (x, name, key, cd, max, col) => {
    const r = 34, yy = y + 52;
    ctx.fillStyle = 'rgba(24,18,13,0.92)'; ctx.beginPath(); ctx.arc(x, yy, r, 0, 7); ctx.fill();
    ctx.strokeStyle = cd > 0 ? '#493e34' : col; ctx.lineWidth = 3; ctx.stroke();
    if (cd > 0) { ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.beginPath(); ctx.moveTo(x, yy); ctx.arc(x, yy, r - 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(cd / max, 0, 1)); ctx.closePath(); ctx.fill(); }
    else glow(ctx, x, yy, col, 26, 0.25);
    ctx.textAlign = 'center'; ctx.font = '900 14px sans-serif'; ctx.fillStyle = cd > 0 ? '#9e9287' : '#fff'; ctx.fillText(name, x, yy - (cd > 0 ? 7 : 0));
    if (cd > 0) { ctx.font = 'bold 13px sans-serif'; ctx.fillStyle = '#ffd84d'; ctx.fillText(cd.toFixed(1), x, yy + 10); }
    keyCap(ctx, x, y + kh + 12, key);
  };
  const rd = rmbDef(me), rc = me.recast;
  if (rc) {
    // 再按一次：亮著，外圈是剩下的時間
    ab(cx + 70, rc.x != null ? '衝回去' : '再滾', '右鍵', 0, 1, UP_COL);
    ctx.strokeStyle = UP_COL; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx + 70, y + 52, 39, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(rc.t / (rc.x != null ? rd.back : rd.again), 0, 1)); ctx.stroke();
  } else ab(cx + 70, rd.name, '右鍵', me.cd, rd.cd, UI_C.accent);
  ab(cx + 160, '衝刺', 'Space', me.dashCd, CFG.PLAYER.dash.cd, UI_C.bone);
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
}
function keyCap(ctx, x, y, key) {
  ctx.font = 'bold 11px sans-serif'; const kw = Math.max(24, ctx.measureText(key).width + 12);
  ctx.fillStyle = '#564637'; ctx.beginPath(); ctx.roundRect(x - kw / 2, y - 9, kw, 18, 4); ctx.fill();
  ctx.strokeStyle = '#ad937d'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(key, x, y + 1);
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
function drawStatusRow(ctx, e, cx, y) {
  const tags = [];
  if (e.poison > 0) tags.push([`中毒 ${e.poison}`, STATUS_C.poison]);
  if (e.vuln > 0) tags.push([`易傷 ${e.vuln.toFixed(1)}s`, STATUS_C.vuln]);
  if (e.weak > 0) tags.push([`虛弱 ${e.weak.toFixed(1)}s`, STATUS_C.weak]);
  ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
  let x = cx - (tags.length - 1) * 50;
  for (const [t, c] of tags) { ctx.fillStyle = 'rgba(13,10,7,0.8)'; ctx.fillRect(x - 46, y - 9, 92, 18); ctx.fillStyle = c; ctx.fillText(t, x, y); x += 100; }
}
const fmtTime = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
