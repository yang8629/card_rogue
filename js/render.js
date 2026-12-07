// 機關盡出 · render.js：畫面（Canvas 2D）、特效、HUD
//   只讀 W 的欄位，不改遊戲狀態（隊友那邊的 W 是快照來的）
'use strict';

const R = {
  cv: null, ctx: null, w: 0, h: 0, dpr: 1, Z: 1, camX: 800, camY: 500,
  ease: new Map(),     // 別人的角色、敵人：畫面位置往真正的位置收（快照之間不跳）
  stars: [],
  init(cv) {
    this.cv = cv; this.ctx = cv.getContext('2d');
    const rs = () => {
      this.dpr = Math.min(2, devicePixelRatio || 1); this.w = innerWidth; this.h = innerHeight;
      cv.width = this.w * this.dpr; cv.height = this.h * this.dpr; cv.style.width = this.w + 'px'; cv.style.height = this.h + 'px';
    };
    addEventListener('resize', rs); rs();
    for (let i = 0; i < 220; i++) this.stars.push({ x: rand(-400, A.w + 400), y: rand(-400, A.h + 400), s: rand(0.5, 2), d: rand(0.2, 0.7) });
  },
  toWorld(sx, sy) { return { x: (sx - this.w / 2) / this.Z + this.camX, y: (sy - this.h / 2) / this.Z + this.camY }; },
  eased(key, x, y, dt) {
    let e = this.ease.get(key);
    if (!e || Math.hypot(e.x - x, e.y - y) > 220) { e = { x, y }; this.ease.set(key, e); }
    const k = 1 - Math.exp(-18 * dt); e.x += (x - e.x) * k; e.y += (y - e.y) * k;
    return e;
  },
};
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

const STATUS_C = { vuln: '#ffb14a', weak: '#7aa8ff', poison: '#8cff5a', str: '#ff5a5a', armor: '#cfd8f5' };

// ---------- 特效 ----------
const Fx = {
  parts: [], rings: [], nums: [], banners: [], arcs: [], slashes: [], bolts: [], anims: {}, shake: 0, hurtFlash: 0,
  reset() { this.parts = []; this.rings = []; this.nums = []; this.banners = []; this.arcs = []; this.slashes = []; this.bolts = []; this.anims = {}; this.shake = 0; this.hurtFlash = 0; },
  burst(x, y, n, color, sp, life, size) { for (let i = 0; i < n; i++) { const a = rand(0, 7), v = rand(sp * 0.3, sp); this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, size: rand(size * 0.5, size), color }); } },
  ring(x, y, r0, r1, life, color, wd = 4) { this.rings.push({ x, y, r0, r1, life, max: life, color, wd }); },
  // 刀打中：沿著揮的方向噴白色刀屑＋一道斜的閃光
  hitSpark(v, a, heavy, blocked) {
    const c = blocked ? '#9fb0d0' : heavy ? '#ffd2a0' : '#ffffff';
    for (let i = 0; i < (heavy ? 14 : 7); i++) { const q = a + rand(-0.7, 0.7), sp = rand(150, heavy ? 520 : 360); this.parts.push({ x: v.x, y: v.y, vx: Math.cos(q) * sp, vy: Math.sin(q) * sp, life: 0.22, max: 0.22, size: rand(2, heavy ? 5 : 3.5), color: c }); }
    this.slashes.push({ x: v.x, y: v.y, a: a + Math.PI / 2 + rand(-0.4, 0.4), len: heavy ? 70 : 44, life: 0.12, max: 0.12, c });
  },
  banner(text, sub, color, life = 2) { this.banners.push({ text, sub, color, life, max: life }); if (this.banners.length > 3) this.banners.shift(); },
  add(ev) {
    if (typeof Sfx !== 'undefined') Sfx.event(ev);
    const me = Net.mySlot, pl = s => playerBySlot(s);
    switch (ev.k) {
      case 'num': this.nums.push({ x: ev.x, y: ev.y, v: ev.v, c: ev.c, life: ev.big ? 1 : 0.7, vy: -70, big: ev.big }); if (ev.big) this.shake = Math.max(this.shake, 5); break;
      case 'act': if (ev.s !== me || ev.local) { const p = pl(ev.s); this.anims[ev.s] = { key: ev.key, a: ev.a, t: 0, ch: p ? p.char : 'blade' }; } break;
      case 'die': this.burst(ev.x, ev.y, ev.big ? 26 : 12, '#b6ff5c', ev.big ? 300 : 200, 0.5, ev.big ? 6 : 4); if (ev.big) this.shake = Math.max(this.shake, 4); break;
      case 'block': this.burst(ev.x, ev.y, 6, '#e8f0ff', 180, 0.22, 3); this.ring(ev.x, ev.y, 4, 22, 0.2, '#e8f0ff', 3); break;
      case 'guardbreak': this.ring(ev.x, ev.y, 10, 60, 0.4, '#ffd84d', 6); this.nums.push({ x: ev.x, y: ev.y - 30, v: '破盾！', c: '#ffd84d', life: 1, vy: -40, big: 1 }); this.shake = Math.max(this.shake, 6); break;
      case 'hurt': this.burst(ev.x, ev.y, 10, ev.arm ? '#cfd8f5' : '#ff5470', 200, 0.35, 4); if (ev.s === me) { this.hurtFlash = ev.arm && !ev.v ? 0.12 : 0.35; this.shake = Math.max(this.shake, 7); } break;
      case 'down': this.ring(ev.x, ev.y, 10, 90, 0.6, '#ff5470', 5); { const p = pl(ev.s); this.banner((p ? p.name : '') + ' 倒地', '靠近他就能救起來', '#ff5470', 1.8); } break;
      case 'revive': this.ring(ev.x, ev.y, 10, 90, 0.6, '#6bff8f', 5); this.burst(ev.x, ev.y, 20, '#6bff8f', 200, 0.5, 4); break;
      case 'splash': this.ring(ev.x, ev.y, 8, ev.r, 0.3, '#8cff5a', 5); this.burst(ev.x, ev.y, 14, '#8cff5a', ev.r * 3, 0.45, 4); break;
      case 'detonate': this.ring(ev.x, ev.y, 20, ev.r, 0.5, '#8cff5a', 6); this.shake = Math.max(this.shake, 6); break;
      case 'pop': this.burst(ev.x, ev.y, 18 + ev.n * 2, '#b8ff5a', 260, 0.6, 6); this.ring(ev.x, ev.y, 10, 40 + ev.n * 4, 0.45, '#8cff5a', 7); this.shake = Math.max(this.shake, 8); break;
      case 'roar': { const p = pl(ev.s); this.ring(ev.x, ev.y, 20, ev.r, 0.55, p ? p.color : '#fff', 8); this.ring(ev.x, ev.y, 10, ev.r * 0.7, 0.45, '#ff5a5a', 5); this.nums.push({ x: ev.x, y: ev.y - 40, v: '戰吼！力量＋護甲', c: '#ff8a8a', life: 1.2, vy: -30, big: 1 }); this.shake = Math.max(this.shake, 6); } break;
      case 'eswing': this.arcs.push({ x: ev.x, y: ev.y, a: ev.a, r: ev.r, arc: ev.arc, life: 0.22, max: 0.22, c: '#ff4060' }); break;
      case 'eboom': this.ring(ev.x, ev.y, 10, ev.r, 0.35, '#ff3b5c', 6); this.burst(ev.x, ev.y, 18, '#ff6a3d', ev.r * 2.5, 0.5, 5); this.shake = Math.max(this.shake, 5); break;
      case 'thud': this.shake = Math.max(this.shake, 10); this.burst(ev.x, ev.y, 16, '#9aa4c0', 260, 0.5, 5); break;
      case 'brood': this.ring(ev.x, ev.y, 40, 130, 0.5, '#b6ff5c', 5); break;
      case 'bossin': { const B = BOSSES[ev.kind] || BOSSES.mother; this.banner(B.name + '出現', B.intro + '｜按 Q 機關盡出', B.col, 3); this.shake = 14; } break;
      case 'phase': { const B = W.boss && BOSSES[W.boss.kind] || BOSSES.mother; this.banner(B.name + '發狂了', B.p2, B.col, 2.4); } break;
      case 'dig': this.burst(ev.x, ev.y, 30, '#a07a4a', 260, 0.6, 6); this.shake = Math.max(this.shake, 6); break;
      case 'allout': { const p = pl(ev.s); ev.cols.forEach((c, i) => this.ring(ev.x, ev.y, 20 + i * 15, ev.r - i * 30, 0.8 + i * 0.1, PAYLOADS[c].col, 10)); this.burst(ev.x, ev.y, 80, '#ffd84d', 700, 0.9, 7); this.banner(`${p ? p.name : ''} 機關盡出！`, '所有子機全力發動：' + ev.cols.map(c => PAYLOADS[c].st).join('、') + '（這場王戰子機停機）', '#ffd84d', 2.2); this.shake = 18; } break;
      case 'drone': if (ev.arc) this.arcs.push({ x: ev.x, y: ev.y, a: ev.a, r: ev.r, arc: ev.arc, life: 0.25, max: 0.25, c: ev.c }); else this.ring(ev.x, ev.y, 8, ev.r, 0.3, ev.c, 4); this.burst(ev.x, ev.y, 8, ev.c, 160, 0.3, 3); break;
      case 'dlaunch': this.burst(ev.x, ev.y, 5, ev.c, 120, 0.2, 3); break;
      case 'chapter': this.banner(`第 ${ev.n + 1} 章`, `每人的子機上限 ${CFG.CHAPTERS[ev.n].drones} 台；章末的王：${BOSSES[CFG.CHAPTERS[ev.n].boss].name}`, '#ffd84d', 3); break;
      case 'wave': { const w = Fac.rooms[ev.n]; if (w && !w.boss) this.banner(w.name, roomList(w), ROOM_TYPES[w.type].col, 1.8); } break;
      case 'uring': this.ring(ev.x, ev.y, 10, ev.r, 0.4, ev.c, 4); break;
      case 'rest': { const T = ROOM_TYPES[ev.type] || ROOM_TYPES.rest; this.banner(T.name, T.desc, T.col, 1.6); } break;
      case 'bossdie': this.burst(ev.x, ev.y, 120, '#ff5ad1', 600, 1.4, 9); this.ring(ev.x, ev.y, 20, 400, 1, '#ffd84d', 12); this.shake = 20; if (ev.mid) this.banner(`打倒${BOSSES[ev.kind].name}！`, '回工廠，準備下一章', '#ffd84d', 2.4); break;
      case 'buff': { const p = pl(ev.s); this.ring(ev.x, ev.y, 10, ev.r, 0.4, '#ff8a8a', 4); } break;
      case 'left': { const p = pl(ev.s); this.banner((p ? p.name : '') + ' 斷線了', '', '#9aa4c0', 2); } break;
    }
  },
  update(dt) {
    for (const p of this.parts) { p.x += p.vx * dt; p.y += p.vy * dt; const k = decay(0.05, dt); p.vx *= k; p.vy *= k; p.life -= dt; }
    this.parts = this.parts.filter(p => p.life > 0); if (this.parts.length > 1500) this.parts.splice(0, this.parts.length - 1500);
    for (const r of this.rings) r.life -= dt; this.rings = this.rings.filter(r => r.life > 0);
    for (const a of this.arcs) a.life -= dt; this.arcs = this.arcs.filter(a => a.life > 0);
    for (const s of this.slashes) s.life -= dt; this.slashes = this.slashes.filter(s => s.life > 0);
    for (const b of this.bolts) b.life -= dt; this.bolts = this.bolts.filter(b => b.life > 0);
    for (const n of this.nums) { n.life -= dt; n.y += n.vy * dt; } this.nums = this.nums.filter(n => n.life > 0); if (this.nums.length > 150) this.nums.splice(0, this.nums.length - 150);
    for (const b of this.banners) b.life -= dt; this.banners = this.banners.filter(b => b.life > 0);
    const me = playerBySlot(Net.mySlot), frozen = me && me.hitStop > 0;   // 自己打中停頓時，自己的揮刀動畫也停
    for (const k in this.anims) { if (frozen && +k === me.slot) continue; this.anims[k].t += dt; if (this.anims[k].t > 0.6) delete this.anims[k]; }
    this.shake = Math.max(0, this.shake - dt * 40); this.hurtFlash = Math.max(0, this.hurtFlash - dt);
  },
};

// ---------- 畫一幀 ----------
function renderFight(dt) {
  const { ctx } = R, me = playerBySlot(Net.mySlot);
  Fx.update(dt);
  R.Z = Math.min(R.w / 1100, R.h / 700);   // 鏡頭：大約看到 1100×700 的範圍
  const vw = R.w / R.Z, vh = R.h / R.Z, fx = me ? me.x : A.w / 2, fy = me ? me.y : A.h / 2;
  R.camX = vw >= A.w + 100 ? A.w / 2 : clamp(fx, vw / 2 - 60, A.w - vw / 2 + 60);
  R.camY = vh >= A.h + 100 ? A.h / 2 : clamp(fy, vh / 2 - 60, A.h - vh / 2 + 60);
  const sh = Fx.shake;
  ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
  ctx.fillStyle = '#05070f'; ctx.fillRect(0, 0, R.w, R.h);
  ctx.save();
  ctx.translate(R.w / 2 + rand(-sh, sh), R.h / 2 + rand(-sh, sh)); ctx.scale(R.Z, R.Z); ctx.translate(-R.camX, -R.camY);
  drawFloor(ctx);
  for (const c of W.tele) drawTele(ctx, c);
  for (const e of W.enemies) drawEnemyTelegraph(ctx, e, dt);
  if (W.boss && W.boss.hp > 0) drawBossTelegraph(ctx, W.boss);
  for (const o of W.lobs) drawLobShadow(ctx, o);
  for (const [x, y, r] of CFG.PILLARS) drawPillar(ctx, x, y, r);
  for (const e of W.enemies) drawEnemy(ctx, e, dt);
  if (W.boss && W.boss.hp > 0) drawBoss(ctx, W.boss, dt);
  for (const d of W.drones || []) drawDrone(ctx, d, dt);
  for (const p of W.players) drawPlayer(ctx, p, p === me, dt);
  drawBullets(ctx);
  for (const o of W.lobs) drawLob(ctx, o);
  drawFx(ctx);
  for (const e of W.enemies) drawEnemyStatus(ctx, e);
  if (W.boss && W.boss.hp > 0) drawEnemyStatus(ctx, W.boss);
  drawNums(ctx);
  ctx.restore();
  drawHud(ctx, me);
}

function drawFloor(ctx) {
  for (const s of R.stars) { ctx.fillStyle = `rgba(180,200,255,${s.d * 0.6})`; ctx.fillRect(s.x + (R.camX - A.w / 2) * s.d * 0.3, s.y + (R.camY - A.h / 2) * s.d * 0.3, s.s, s.s); }
  ctx.fillStyle = '#0d1222'; ctx.fillRect(0, 0, A.w, A.h);
  // 金屬地板：大格＋小格
  ctx.strokeStyle = 'rgba(90,120,180,0.07)'; ctx.lineWidth = 1; ctx.beginPath();
  for (let x = 0; x <= A.w; x += 40) { ctx.moveTo(x, 0); ctx.lineTo(x, A.h); }
  for (let y = 0; y <= A.h; y += 40) { ctx.moveTo(0, y); ctx.lineTo(A.w, y); }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(90,120,180,0.16)'; ctx.lineWidth = 2; ctx.beginPath();
  for (let x = 0; x <= A.w; x += 200) { ctx.moveTo(x, 0); ctx.lineTo(x, A.h); }
  for (let y = 0; y <= A.h; y += 200) { ctx.moveTo(0, y); ctx.lineTo(A.w, y); }
  ctx.stroke();
  ctx.strokeStyle = '#2b3a66'; ctx.lineWidth = 10; ctx.strokeRect(-5, -5, A.w + 10, A.h + 10);
  ctx.strokeStyle = 'rgba(79,209,255,0.35)'; ctx.lineWidth = 2; ctx.strokeRect(-12, -12, A.w + 24, A.h + 24);
}
function drawPillar(ctx, x, y, r) {
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(x + 8, y + 10, r, r * 0.9, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#26304f'; ctx.strokeStyle = '#03050c'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#34416a'; ctx.beginPath(); ctx.arc(x - r * 0.15, y - r * 0.15, r * 0.7, 0, 7); ctx.fill();
  glow(ctx, x, y, '#4fd1ff', 7, 0.8);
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

// ---------- 角色（人形機兵，俯視） ----------
function drawMech(ctx, p, x, y, mine, anim) {
  const a = p.aim, c = p.color, ch = p.char, r = p.r;
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(3, 5, r * 1.1, r * 0.9, 0, 0, 7); ctx.fill();
  ctx.rotate(a);
  const k = anim ? clamp(anim.t / 0.3, 0, 1) : 1;
  // 背包
  ctx.strokeStyle = '#03050c'; ctx.lineWidth = 2.5;
  if (ch === 'alch') {
    for (const s of [-1, 1]) { ctx.fillStyle = '#2a4a2a'; ctx.beginPath(); ctx.ellipse(-r * 0.8, s * r * 0.45, r * 0.45, r * 0.32, 0, 0, 7); ctx.fill(); ctx.stroke(); }
    glow(ctx, -r * 0.8, -r * 0.45, '#8cff5a', 5); glow(ctx, -r * 0.8, r * 0.45, '#8cff5a', 5);
  } else { ctx.fillStyle = '#2a3150'; ctx.beginPath(); ctx.roundRect(-r * 1.15, -r * 0.6, r * 0.6, r * 1.2, 3); ctx.fill(); ctx.stroke(); }
  // 肩膀（身體）
  ctx.fillStyle = ch === 'guard' ? '#5a6488' : ch === 'alch' ? '#4a5a4a' : '#4a5378';
  ctx.beginPath(); ctx.ellipse(0, 0, r * 0.75, r * 1.05, 0, 0, 7); ctx.fill(); ctx.stroke();
  // 肩甲（玩家顏色）
  ctx.fillStyle = c;
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(-1, s * r * 0.82, r * 0.42, r * 0.32, 0, 0, 7); ctx.fill(); ctx.stroke(); }
  // 頭＋護目鏡
  ctx.fillStyle = '#8a94b8'; ctx.beginPath(); ctx.arc(r * 0.15, 0, r * 0.48, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = c; ctx.fillRect(r * 0.32, -r * 0.3, r * 0.25, r * 0.6);
  // 武器
  if (ch === 'blade') {
    // 揮砍時劍從一邊掃到另一邊（第二下反手）
    // 揮砍：劍在「打中的那一刻」剛好掃完（第二下反手），之後停在終點，收招時回到待機
    const def = anim && attackDef(ch, anim.key), swinging = def && def.arc && anim.t < def.dur + 0.05;
    let sa = 0.9;
    if (swinging) { const sw = swingInfo(anim, def); sa = angDiff(a, sw.cur); }
    ctx.save(); ctx.rotate(sa);
    ctx.strokeStyle = '#03050c'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(r * 0.5, r * 0.3); ctx.lineTo(r * 2.9, r * 0.3); ctx.stroke();
    ctx.strokeStyle = '#e8f4ff'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(r * 0.7, r * 0.3); ctx.lineTo(r * 2.8, r * 0.3); ctx.stroke();
    ctx.restore();
  } else if (ch === 'guard') {
    const push = anim && anim.key === 'lmb' && anim.t < 0.3 ? Math.sin(k * Math.PI) * 14 : 0;
    ctx.fillStyle = '#7f8db8'; ctx.strokeStyle = '#03050c'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(-r * 0.4 + push, 0, r * 1.75, -0.75, 0.75); ctx.arc(-r * 0.4 + push, 0, r * 1.3, 0.75, -0.75, true); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(-r * 0.4 + push, 0, r * 1.55, -0.6, 0.6); ctx.stroke();
  } else if (ch === 'alch') {
    const th = anim && anim.key === 'lmb' && anim.t < 0.2 ? 8 : 0;
    ctx.fillStyle = '#3c5a3c'; ctx.strokeStyle = '#03050c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(r * 0.9 + th, r * 0.7, r * 0.34, 0, 7); ctx.fill(); ctx.stroke();
    glow(ctx, r * 0.9 + th, r * 0.7, '#8cff5a', 6);
  }
  ctx.restore();
}

function drawPlayer(ctx, p, mine, dt) {
  if (p.gone) return;
  const e = mine ? p : R.eased('p' + p.slot, p.x, p.y, dt), anim = Fx.anims[p.slot];
  if (p.down) {
    ctx.globalAlpha = 0.45; drawMech(ctx, p, e.x, e.y, mine, null); ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,84,112,0.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(e.x, e.y, CFG.REVIVE.r, 0, 7); ctx.stroke();
    ctx.strokeStyle = '#6bff8f'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(e.x, e.y, 28, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.rev); ctx.stroke();
    ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ff8098'; ctx.fillText('倒地', e.x, e.y - 32);
    return;
  }
  // 毒師：引爆好了就畫出引爆範圍（要走進去才炸得到）
  if (mine && CHARS[p.char].rmb.kind === 'detonate' && p.cd <= 0) { ctx.strokeStyle = 'rgba(140,255,90,0.35)'; ctx.lineWidth = 2; ctx.setLineDash([8, 8]); ctx.beginPath(); ctx.arc(e.x, e.y, CHARS[p.char].rmb.r, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  // 揮砍的刀光（畫在角色底下）
  if (anim) drawSlash(ctx, p, e, anim);
  if (p.str > 0) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, e.x, e.y, '#ff5a5a', 20, 0.35 + 0.1 * Math.sin(W.t * 8)); ctx.globalCompositeOperation = 'source-over'; }
  if (mine && p.dashT > 0) { ctx.globalAlpha = 0.3; drawMech(ctx, p, e.x - p.vx * 0.03, e.y - p.vy * 0.03, mine, null); ctx.globalAlpha = 1; }
  ctx.globalAlpha = p.inv > 0 && Math.sin(W.t * 60) > 0 ? 0.45 : 1;
  drawMech(ctx, p, e.x, e.y, mine, anim);
  ctx.globalAlpha = 1;
  if (p.armor > 0) { ctx.strokeStyle = 'rgba(207,216,245,0.7)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(e.x, e.y, p.r + 8, 0, 7); ctx.stroke(); }
  ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = p.color; ctx.fillText(p.name, e.x, e.y - 30);
  if (!mine) { ctx.fillStyle = '#300'; ctx.fillRect(e.x - 18, e.y + 24, 36, 4); ctx.fillStyle = '#6bff8f'; ctx.fillRect(e.x - 18, e.y + 24, 36 * p.hp / p.maxhp, 4); }
}

// 揮的進度：起點 → 現在掃到哪（打中的時間點剛好掃完）、刀光還剩多亮
function swingInfo(anim, def) {
  const dir = anim.key === 'lmb1' ? -1 : 1, end = def.hitAt + 0.03;
  const x = clamp(anim.t / end, 0, 1), k = 1 - (1 - x) * (1 - x) * (1 - x);
  const start = anim.a - dir * def.arc / 2;
  return { dir, start, cur: start + dir * def.arc * k, fade: anim.t < end ? 1 : clamp(1 - (anim.t - end) / 0.16, 0, 1) };
}
function drawSlash(ctx, p, e, anim) {
  const def = attackDef(p.char, anim.key);
  if (!def || !def.arc) return;
  const sw = swingInfo(anim, def);
  if (sw.fade <= 0) return;
  const heavy = def.heavy, col = anim.key === 'dash' ? '160,255,220' : p.char === 'guard' ? '255,230,140' : p.char === 'alch' ? '140,255,90' : heavy ? '255,190,120' : '200,230,255';
  const big = 1, a0 = Math.min(sw.start, sw.cur), a1 = Math.max(sw.start, sw.cur), R1 = def.range * big, R0 = R1 * (heavy ? 0.35 : 0.5);
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = `rgba(${col},${0.4 * sw.fade})`;
  ctx.beginPath(); ctx.arc(e.x, e.y, R1, a0, a1); ctx.arc(e.x, e.y, R0, a1, a0, true); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = `rgba(${col},${sw.fade})`; ctx.lineWidth = heavy ? 6 : 3.5;
  ctx.beginPath(); ctx.arc(e.x, e.y, R1, a0, a1); ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
}

// ---------- 敵人 ----------
const ENEMY_LOOK = {
  mite: { body: '#9bdc3a', shell: '#c8ff6a', leg: '#5d7a2c' },
  charger: { body: '#c0603a', shell: '#ff9a5a', leg: '#6a3420' },
  shield: { body: '#4f6a8a', shell: '#8fb0d8', leg: '#2c3c52' },
  spitter: { body: '#8a4ab0', shell: '#d090ff', leg: '#4a2862' },
  bomber: { body: '#c03a3a', shell: '#ffb04a', leg: '#6a2020' },
  leaper: { body: '#2a8a7a', shell: '#6bffd8', leg: '#1a4a42' },
};
function drawEnemy(ctx, e, dt) {
  const v = R.eased('e' + e.id, e.x, e.y, dt), L = ENEMY_LOOK[e.type], r = e.r;
  if (e.spawnT > 0) {
    const k = 1 - e.spawnT / 0.8;
    ctx.strokeStyle = `rgba(182,255,92,${0.4 + 0.4 * Math.sin(W.t * 20)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(v.x, v.y, r + 14 * (1 - k), 0, 7); ctx.stroke();
    ctx.globalAlpha = k * 0.6;
  }
  const shake = e.st === 'wind' && (e.type === 'charger' || e.type === 'bomber') ? rand(-2, 2) : 0;
  const lift = e.type === 'leaper' && e.st === 'act' ? Math.sin(clamp(e.t / ENEMIES.leaper.air, 0, 1) * Math.PI) * 40 : 0;
  ctx.save(); ctx.translate(v.x + shake, v.y - lift); ctx.rotate(e.a);
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(3, 4, r * 1.1, r * 0.85, 0, 0, 7); ctx.fill();
  const wig = e.stun > 0 ? 0 : Math.sin(W.t * 18 + e.id) * r * 0.22;
  ctx.strokeStyle = L.leg; ctx.lineWidth = Math.max(2, r * 0.18); ctx.lineCap = 'round'; ctx.beginPath();
  for (const s of [-1, 1]) for (const off of [-0.45, 0.1, 0.6]) { ctx.moveTo(off * r, s * r * 0.5); ctx.lineTo(off * r + wig * s, s * r * 1.3); }
  ctx.stroke();
  const flash = e.flash > 0;
  ctx.fillStyle = flash ? '#ffffff' : L.body; ctx.strokeStyle = '#03050c'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(-r * 0.15, 0, r * 1.05, r * 0.8, 0, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = flash ? '#ffffff' : L.shell; ctx.beginPath(); ctx.ellipse(-r * 0.3, -r * 0.15, r * 0.55, r * 0.35, 0, 0, 7); ctx.fill();
  if (e.type === 'charger') { ctx.fillStyle = '#ffe0c0'; ctx.beginPath(); ctx.moveTo(r * 0.8, -r * 0.25); ctx.lineTo(r * 1.7, 0); ctx.lineTo(r * 0.8, r * 0.25); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  if (e.type === 'bomber') { const on = e.st === 'wind' && Math.sin(W.t * 40) > 0; ctx.fillStyle = on ? '#ffffff' : '#ff6a3d'; ctx.beginPath(); ctx.arc(-r * 0.2, 0, r * 0.45, 0, 7); ctx.fill(); }
  if (e.type === 'leaper') { ctx.strokeStyle = '#03050c'; ctx.lineWidth = 4; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(-r * 0.3, s * r * 0.6); ctx.lineTo(-r * 1.2, s * r * 1.4); ctx.lineTo(-r * 0.2, s * r * 1.6); ctx.stroke(); } }
  if (e.type === 'spitter') { ctx.fillStyle = '#5a2a78'; ctx.fillRect(r * 0.7, -r * 0.22, r * 0.7, r * 0.44); ctx.strokeRect(r * 0.7, -r * 0.22, r * 0.7, r * 0.44); }
  if (e.type === 'shield') {
    // 正面的大盾（被打暈時盾放下、變暗）
    const down = e.stun > 0;
    ctx.strokeStyle = '#03050c'; ctx.lineWidth = 11; ctx.beginPath(); ctx.arc(0, 0, r * 1.35, -ENEMIES.shield.arc / 2, ENEMIES.shield.arc / 2); ctx.stroke();
    ctx.strokeStyle = down ? '#4a5266' : '#c8d8f0'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(0, 0, r * 1.35, -ENEMIES.shield.arc / 2, ENEMIES.shield.arc / 2); ctx.stroke();
  }
  ctx.restore();
  if (e.stun <= 0 && e.spawnT <= 0) glow(ctx, v.x + Math.cos(e.a) * r * 0.7, v.y + Math.sin(e.a) * r * 0.7, '#ff3d7f', 3 + r * 0.15);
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
    ctx.fillStyle = 'rgba(5,7,15,0.8)'; ctx.fillRect(x - w / 2, top - 12, w, 14);
    ctx.fillStyle = c; ctx.fillText(t, x, top - 4);
    x += 34;
  }
}

function drawBoss(ctx, b, dt) {
  if (b.kind === 'worm') return drawWorm(ctx, b, dt);
  const v = R.eased('b' + b.id, b.x, b.y, dt), r = b.r;
  const air = b.m && b.m.id === 'pounce' && b.m.st === 'air', lift = air ? Math.sin(clamp(b.m.t / 0.55, 0, 1) * Math.PI) * 50 : 0;
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(v.x + 6, v.y + 10, r * 1.3, r, 0, 0, 7); ctx.fill();
  ctx.save(); ctx.translate(v.x, v.y - lift); ctx.rotate(b.a); ctx.scale(1 + lift / 300, 1 + lift / 300);
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const ph = Math.sin(W.t * 6 + i * 2 + (s > 0 ? 1 : 0)) * 0.25;
    const bx = -10 + i * 22, a1 = s * (Math.PI / 2 + (i - 1) * 0.45 + ph);
    const kx = bx + Math.cos(a1) * r * 0.95, ky = Math.sin(a1) * r * 0.95, fx2 = kx + Math.cos(a1 + s * 0.6) * r * 0.6, fy2 = ky + Math.sin(a1 + s * 0.6) * r * 0.6;
    ctx.strokeStyle = '#03050c'; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(bx, 0); ctx.lineTo(kx, ky); ctx.lineTo(fx2, fy2); ctx.stroke();
    ctx.strokeStyle = '#3a4366'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(bx, 0); ctx.lineTo(kx, ky); ctx.lineTo(fx2, fy2); ctx.stroke();
  }
  const fl = b.flash > 0;
  ctx.fillStyle = fl ? '#fff' : '#5b2a4a'; ctx.strokeStyle = '#03050c'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(-r * 0.75, 0, r * 0.85, r * 0.7, 0, 0, 7); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#8a3d6b'; ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(-r * 0.75 - r * 0.15 * i, 0, r * 0.18, r * 0.6 - i * 6, 0, -1.3, 1.3); ctx.stroke(); }
  ctx.fillStyle = fl ? '#fff' : '#2c3554'; ctx.strokeStyle = '#03050c'; ctx.lineWidth = 4; ctx.beginPath();
  for (let i = 0; i < 6; i++) { const q = i / 6 * Math.PI * 2; ctx.lineTo(Math.cos(q) * r * 0.72 + 6, Math.sin(q) * r * 0.62); }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#46527a'; ctx.beginPath(); ctx.moveTo(-r * 0.2, -r * 0.5); ctx.lineTo(r * 0.5, -r * 0.3); ctx.lineTo(r * 0.3, 0); ctx.lineTo(-r * 0.3, -r * 0.1); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3a2440'; ctx.beginPath(); ctx.ellipse(r * 0.8, 0, r * 0.35, r * 0.42, 0, 0, 7); ctx.fill(); ctx.stroke();
  const jaw = 0.35 + Math.sin(W.t * 8) * 0.12 + (b.m && b.m.st === 'wind' ? 0.2 : 0);
  for (const [col, w] of [['#03050c', 9], ['#c9a0b8', 4]]) { ctx.strokeStyle = col; ctx.lineWidth = w; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(r, s * r * 0.2); ctx.quadraticCurveTo(r * 1.45, s * r * (0.2 + jaw), r * 1.5, s * r * 0.05); ctx.stroke(); } }
  ctx.restore();
  const coreC = b.phase === 2 ? '#ff2a4a' : '#ff5ad1', ca = Math.cos(b.a), sa = Math.sin(b.a);
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, v.x + ca * 6, v.y - lift + sa * 6, coreC, 16 * (1 + Math.sin(W.t * (b.phase === 2 ? 14 : 5)) * 0.2));
  for (const s of [-1, 1]) glow(ctx, v.x + ca * r * 0.95 - sa * s * r * 0.17, v.y - lift + sa * r * 0.95 + ca * s * r * 0.17, '#ffe14d', 5);
  ctx.globalCompositeOperation = 'source-over';
}

function drawBullets(ctx) {
  ctx.globalCompositeOperation = 'lighter';
  for (const e of W.eb) glow(ctx, e.x, e.y, '#ff3d7f', e.r + 3);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#ffe0ec';
  for (const e of W.eb) { ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 0.55, 0, 7); ctx.fill(); }
}


const lobPos = o => { const k = clamp(o.t / o.dur, 0, 1); return { x: lerp(o.x0, o.x1, k), y: lerp(o.y0, o.y1, k), h: Math.sin(Math.PI * k) * 50 }; };
function drawLobShadow(ctx, o) {
  const p = lobPos(o);
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(p.x, p.y, 7, 4, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(140,255,90,0.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(o.x1, o.y1, CHARS.alch.lmb.r, 0, 7); ctx.stroke();
}
function drawLob(ctx, o) {
  const p = lobPos(o);
  ctx.fillStyle = '#3c5a3c'; ctx.strokeStyle = '#03050c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y - p.h, 6, 0, 7); ctx.fill(); ctx.stroke();
  glow(ctx, p.x, p.y - p.h, '#8cff5a', 7);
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
    ctx.font = n.big ? 'bold 24px sans-serif' : 'bold 15px sans-serif';
    ctx.lineWidth = 4; ctx.strokeStyle = '#03050c'; ctx.strokeText(n.v, n.x, n.y); ctx.fillStyle = n.c; ctx.fillText(n.v, n.x, n.y);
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
    ctx.fillStyle = fl ? '#fff' : i % 2 ? '#7a4a2a' : '#946038'; ctx.strokeStyle = '#03050c'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(q.x, q.y, rr, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c08a50'; ctx.beginPath(); ctx.arc(q.x, q.y, rr * 0.35, 0, 7); ctx.fill();
  }
  ctx.save(); ctx.translate(v.x, v.y); ctx.rotate(b.a);
  ctx.fillStyle = fl ? '#fff' : '#a8683a'; ctx.strokeStyle = '#03050c'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.stroke();
  const open = 0.3 + Math.sin(W.t * 7) * 0.1 + (b.m ? 0.25 : 0);
  ctx.fillStyle = '#2a1410'; ctx.beginPath(); ctx.moveTo(r * 0.2, 0); ctx.arc(0, 0, r * 0.95, -open, open); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe0a0'; for (let i = -2; i <= 2; i++) { const a = i * open / 2.5; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95); ctx.lineTo(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6 + 3); ctx.lineTo(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6 - 3); ctx.fill(); }
  ctx.restore();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, v.x - Math.cos(b.a) * r * 0.4, v.y - Math.sin(b.a) * r * 0.4, b.phase === 2 ? '#ff2a4a' : '#ffb14a', 12 * (1 + Math.sin(W.t * (b.phase === 2 ? 14 : 5)) * 0.2));
  ctx.globalCompositeOperation = 'source-over';
}

// 子機：機體不同形狀，顏色＝最多的酬載；停機時變暗
function drawDrone(ctx, d, dt) {
  const v = R.eased('d' + d.id, d.x, d.y, dt), col = PAYLOADS[d.main || mainPay(d)].col, off = W.spent[d.slot];
  ctx.save(); ctx.translate(v.x, v.y); ctx.rotate(d.a || 0); ctx.scale(1.35, 1.35);
  ctx.globalAlpha = off ? 0.35 : 1;
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(3, 5, 11, 8, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = '#03050c'; ctx.lineWidth = 2.5; ctx.fillStyle = d.fl > 0 ? '#fff' : '#c8d2ea';
  if (d.body === 'wall') { ctx.fillRect(-5, -16, 10, 32); ctx.strokeRect(-5, -16, 10, 32); ctx.fillStyle = col; ctx.fillRect(-2, -12, 4, 24); }
  else if (d.body === 'dart') { ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(-9, -8); ctx.lineTo(-5, 0); ctx.lineTo(-9, 8); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(-1, 0, 3, 0, 7); ctx.fill(); }
  else { ctx.beginPath(); ctx.arc(0, 0, 9, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, 7); ctx.fill(); }
  ctx.restore();
  if (!off) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, v.x, v.y, col, 6); ctx.globalCompositeOperation = 'source-over'; }
}

// ---------- HUD ----------
function drawHud(ctx, me) {
  const w = R.w, h = R.h, b = W.boss;
  ctx.textBaseline = 'middle';
  if (Fx.hurtFlash > 0) { const g = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.8); g.addColorStop(0, 'rgba(255,0,40,0)'); g.addColorStop(1, `rgba(255,0,40,${Fx.hurtFlash})`); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); }
  // 上方：王的血條，或現在第幾波
  if (b && b.hp > 0 || W.result && W.result.win) {
    const bw = Math.min(640, w * 0.55), bx = (w - bw) / 2, by = 24, hp = b ? Math.max(0, b.hp) : 0, max = b ? b.maxhp : 1;
    ctx.fillStyle = 'rgba(5,7,15,0.85)'; ctx.fillRect(bx - 4, by - 4, bw + 8, 26);
    ctx.fillStyle = '#3a0d1c'; ctx.fillRect(bx, by, bw, 18);
    ctx.fillStyle = b && b.phase === 2 ? '#ff2a4a' : '#ff3d7f'; ctx.fillRect(bx, by, bw * clamp(hp / max, 0, 1), 18);
    const BB = BOSSES[b ? b.kind : 'mother'] || BOSSES.mother;
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(bx + bw * BB.phase2 - 1, by, 2, 18);
    ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(`${BB.name}　${Math.ceil(hp)} / ${max}${b && b.under ? '（在地下）' : ''}`, w / 2, by + 9);
    if (b) drawStatusRow(ctx, b, w / 2, by + 34);
  } else {
    const wv = curRoom(), left = W.enemies.length + (W.pending ? W.pending.length : 0);
    ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = wv && ROOM_TYPES[wv.type] ? ROOM_TYPES[wv.type].col : '#9fb4ff';
    ctx.fillText(!wv ? '準備…' : wv.boss ? '王要來了…' : left ? `${wv.name}　剩 ${left} 隻` : `${wv.name}　清完了！`, w / 2, 32);
  }
  ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = '#9aa4c0'; ctx.fillText(fmtTime(W.t), w - 20, 34);
  // 隊伍
  let ty = 74; ctx.textAlign = 'left';
  for (const p of W.players) {
    ctx.fillStyle = 'rgba(5,7,15,0.75)'; ctx.fillRect(14, ty - 14, 220, 38);
    ctx.fillStyle = p.color; ctx.font = 'bold 13px sans-serif'; ctx.fillText(`${p.name}${p === me ? '（你）' : ''}`, 22, ty - 2);
    ctx.fillStyle = '#9aa4c0'; ctx.font = '11px sans-serif'; ctx.fillText(CHARS[p.char].name, 22, ty + 14);
    ctx.fillStyle = '#300'; ctx.fillRect(120, ty - 7, 106, 10);
    ctx.fillStyle = p.gone ? '#555' : p.down ? '#ff5470' : '#6bff8f'; ctx.fillRect(120, ty - 7, 106 * (p.gone ? 1 : clamp(p.hp / p.maxhp, 0, 1)), 10);
    if (p.armor > 0) { ctx.fillStyle = STATUS_C.armor; ctx.fillRect(120, ty + 5, 106 * p.armor / CFG.STATUS.armor.max, 3); }
    if (p.str > 0) { ctx.fillStyle = STATUS_C.str; ctx.font = 'bold 11px sans-serif'; ctx.fillText('力量 ' + p.str, 120, ty + 15); }
    if (p.down || p.gone) { ctx.fillStyle = '#fff'; ctx.font = '11px sans-serif'; ctx.fillText(p.gone ? '斷線' : '倒地', 160, ty - 2); }
    ty += 46;
  }
  if (!me) return;
  // 自己：血、護甲、力量
  const hx = 24, hy = h - 70, C = CHARS[me.char];
  ctx.fillStyle = 'rgba(5,7,15,0.85)'; ctx.fillRect(hx - 8, hy - 26, 280, 74);
  ctx.font = 'bold 15px sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(`${C.name}　HP ${Math.ceil(me.hp)} / ${me.maxhp}`, hx, hy - 10);
  ctx.fillStyle = '#300'; ctx.fillRect(hx, hy + 2, 264, 14);
  ctx.fillStyle = me.hp / me.maxhp < 0.3 ? '#ff5470' : '#6bff8f'; ctx.fillRect(hx, hy + 2, 264 * clamp(me.hp / me.maxhp, 0, 1), 14);
  if (me.armor > 0) { ctx.fillStyle = 'rgba(207,216,245,0.85)'; ctx.fillRect(hx, hy + 2, 264 * me.armor / CFG.STATUS.armor.max, 5); }
  let sx = hx;
  ctx.font = 'bold 13px sans-serif';
  if (me.str > 0) { ctx.fillStyle = STATUS_C.str; ctx.fillText(`力量 ${me.str}（${Math.ceil(me.strT)}s）`, sx, hy + 32); sx += 110; }
  if (me.armor > 0) { ctx.fillStyle = STATUS_C.armor; ctx.fillText(`護甲 ${Math.ceil(me.armor)}`, sx, hy + 32); }
  // 招式
  const slots = [['lmb', '左鍵', C.lmb.name, me.lmbCd > 0 && C.lmb.every ? me.lmbCd / C.lmb.every : 0, 0], ['rmb', '右鍵', C.rmb.name, me.cd / C.rmb.cd, me.cd], ['dash', 'Space', '衝刺', me.dashCd / CFG.PLAYER.dash.cd, 0]];
  const S = 96, gx = (w - S * slots.length) / 2, gy = h - 76 - 16;
  slots.forEach(([lk, key, name, cdk, cdv], i) => {
    const x = gx + i * S;
    ctx.fillStyle = 'rgba(18,26,48,0.92)'; ctx.fillRect(x + 3, gy, S - 6, 76);
    if (cdk > 0) { ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x + 3, gy, S - 6, 76 * cdk); }
    ctx.strokeStyle = cdk > 0 ? '#2a3350' : me.color; ctx.lineWidth = 2; ctx.strokeRect(x + 3, gy, S - 6, 76);
    ctx.textAlign = 'center'; ctx.fillStyle = '#9aa4c0'; ctx.font = 'bold 11px sans-serif'; ctx.fillText(key, x + S / 2, gy + 13);
    ctx.fillStyle = cdk > 0 ? '#5a6280' : '#fff'; ctx.font = 'bold 15px sans-serif'; ctx.fillText(name, x + S / 2, gy + 38);
    if (cdv > 0) { ctx.fillStyle = '#ffd84d'; ctx.font = 'bold 12px sans-serif'; ctx.fillText(cdv.toFixed(1), x + S / 2, gy + 58); }
  });
  // 機關盡出（王戰）
  if (W.boss && W.boss.hp > 0) {
    const x = gx + slots.length * S + 8, ok = canAllOut(me), used = W.spent[me.slot];
    ctx.fillStyle = ok ? `rgba(90,70,10,${0.75 + 0.2 * Math.sin(W.t * 8)})` : 'rgba(18,26,48,0.92)'; ctx.fillRect(x, gy, 140, 76);
    ctx.strokeStyle = ok ? '#ffd84d' : '#2a3350'; ctx.lineWidth = 2; ctx.strokeRect(x, gy, 140, 76);
    ctx.textAlign = 'center'; ctx.fillStyle = '#9aa4c0'; ctx.font = 'bold 11px sans-serif'; ctx.fillText('Q', x + 70, gy + 13);
    ctx.fillStyle = ok ? '#ffd84d' : '#5a6280'; ctx.font = 'bold 15px sans-serif'; ctx.fillText('機關盡出', x + 70, gy + 38);
    ctx.font = '11px sans-serif'; ctx.fillText(used ? '已經用掉了' : ok ? '所有子機全力發動' : '沒有子機', x + 70, gy + 58);
  }
  // 自己的子機：什麼時候出手
  const myD = (Fac.drones[me.slot] || []).filter(droneReady);
  if (myD.length) {
    ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
    const off = W.spent[me.slot];
    myD.forEach((dr, i) => {
      const c = payCount(dr), main = Object.keys(c).sort((x, y) => c[y] - c[x])[0];
      ctx.fillStyle = off ? '#5a6280' : PAYLOADS[main].col;
      ctx.fillText(`${BODIES[dr.body.id].name}：${dr.sens.map(m => SENSORS[m.id].name).join('或')} → ${payText(dr)}${off ? '（停機）' : ''}`, w / 2, gy - 12 - (myD.length - 1 - i) * 17);
    });
  }
  ctx.textAlign = 'left';
  // 準星
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(Input.mx, Input.my, 9, 0, 7);
  ctx.moveTo(Input.mx - 15, Input.my); ctx.lineTo(Input.mx - 5, Input.my); ctx.moveTo(Input.mx + 5, Input.my); ctx.lineTo(Input.mx + 15, Input.my); ctx.stroke();
  // 大字
  let by2 = h * 0.24;
  for (const bn of Fx.banners) {
    const a = clamp(bn.life * 2, 0, 1), sc = 1 + Math.max(0, bn.life - bn.max + 0.15) * 3;
    ctx.globalAlpha = a; ctx.textAlign = 'center';
    ctx.font = `900 ${Math.round(42 * sc)}px sans-serif`; ctx.lineWidth = 7; ctx.strokeStyle = '#03050c'; ctx.strokeText(bn.text, w / 2, by2); ctx.fillStyle = bn.color; ctx.fillText(bn.text, w / 2, by2);
    if (bn.sub) { ctx.font = 'bold 17px sans-serif'; ctx.lineWidth = 4; ctx.strokeText(bn.sub, w / 2, by2 + 34); ctx.fillStyle = '#fff'; ctx.fillText(bn.sub, w / 2, by2 + 34); }
    by2 += 80;
  }
  ctx.globalAlpha = 1;
  if (me.down && W.mode === 'fight') { ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ff8098'; ctx.fillText(W.players.length > 1 ? '你倒地了：隊友靠近就能救你起來' : '你倒地了', w / 2, h * 0.62); }
}
function drawStatusRow(ctx, e, cx, y) {
  const tags = [];
  if (e.poison > 0) tags.push([`中毒 ${e.poison}`, STATUS_C.poison]);
  if (e.vuln > 0) tags.push([`易傷 ${e.vuln.toFixed(1)}s`, STATUS_C.vuln]);
  if (e.weak > 0) tags.push([`虛弱 ${e.weak.toFixed(1)}s`, STATUS_C.weak]);
  ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
  let x = cx - (tags.length - 1) * 50;
  for (const [t, c] of tags) { ctx.fillStyle = 'rgba(5,7,15,0.8)'; ctx.fillRect(x - 46, y - 9, 92, 18); ctx.fillStyle = c; ctx.fillText(t, x, y); x += 100; }
}
const fmtTime = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
