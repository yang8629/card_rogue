// DECKSTRIKE · priest_fx.js：熄燈祭司的燈、天黑、黑火、十字火、殘火、天黑時往哪跑、王房佈置。只吃位置、時間、範圍，規則在別的檔
'use strict';
const PriestFx = {
  // 地上刻的圈：半徑＝點亮會照到的範圍。熄＝暗溝；亮＝溝裡是金的、圈裡一片暖光。tk 1＝天黑中（邊更亮，看得出裡面安全）
  ring(ctx, x, y, lit, tk = 0, key = '', part = 1) {   // part＜1：正在被吹熄，金邊一格一格滅掉＝還剩幾成
    if (lit && part < 1) this.ring(ctx, x, y, 0, 0, key + 'o'); const cut = (dx, dy) => part < 1 && mod(Math.atan2(dy, dx) / TAU + 0.25, 1) > part;
    const R = LANT.r, G = 1 / CFG.VIEW.worldPx, N = 24;
    if (lit) { pxFx(ctx, x, y, R, R, 'lampl', (dx, dy) => { const r = rad(dx, dy) / R; return r > 1 ? 0 : ((0.16 + 0.3 * tk) * (1 - r * r * 0.72) + (r < 0.3 ? 0.1 : 0)) * (0.3 + 0.7 * part); }, { k: 'pl' + key, r1: R }); glow(ctx, x, y - 14, WARM, 120, (0.2 + 0.16 * tk) * (0.25 + 0.75 * part)); }
    pxFx(ctx, x, y, R + 3, R + 3, lit ? 'lampl' : 'slab', (dx, dy) => { const r = rad(dx, dy), b = R - r, q = mod((Math.atan2(dy, dx) / TAU + 1) * N, 1); if (b < 0 || cut(dx, dy)) return 0;
      if (b < (lit ? 2.2 : 1.6) * G) return lit ? 0.84 + 0.16 * tk : 0.5; if (b > 7 * G && b < 8.2 * G) return lit ? 0.62 + 0.2 * tk : 0.34; if (b > 2.2 * G && b < 7 * G) return q < 0.12 ? (lit ? 0.62 : 0.34) : 0; return 0; }, { k: 'pr' + key + lit, r0: R - 9 * G, r1: R });
  },
  // 吊燈：白邊＝可以打（只有熄掉的有）；剛打到會晃
  lamp(ctx, L) {
    const P = CFG.VIEW.worldPx, n = mod(Math.floor(W.t * 7 + L.i * 3), 8), sw = L.sway || 0; pxShadow(ctx, L.x, L.y, 15, 8, 0.4);
    ctx.save(); upright(ctx, L.x, L.y); ctx.translate(L.x, L.y); blit(ctx, lantSprite(L.lit, 0, 'chain'), sw * 0.5, 0); ctx.restore();
    ctx.save(); upright(ctx, L.x, L.y); drawOutlined(ctx, 'lan' + L.i, { x: L.x, y: L.y }, [34, 34, 76, 14], g => { g.save(); g.translate(L.x + sw, L.y); blit(g, lantSprite(L.lit ? (L.part < 1 ? (L.part > 0.6 ? 0.8 : L.part > 0.3 ? 0.55 : 0.35) : 1) : 0, n, 'body'), 0, 0); g.restore(); }, L.lit ? 0 : 1); ctx.restore();
    if (L.lit) glow(ctx, L.x, L.y - (LANT.h + 16) / P / CFG.VIEW.tilt, WARM, 62, 0.5 * (L.part < 1 ? 0.3 + 0.7 * L.part : 1));
    else { ctx.save(); upright(ctx, L.x, L.y); for (let i = 0; i < 7; i++) { const h = mod(W.t * 0.5 + i / 7, 1), x = L.x + Math.sin(h * 7 + i) * (2 + h * 7), y = L.y - (LANT.h + 40 + h * 44) / P, s = (h < 0.5 ? 4 : 3) / P; ctx.globalAlpha = 0.55 * (1 - h); ctx.fillStyle = '#9a9eaa'; ctx.fillRect(x, y, s, s); } ctx.restore(); ctx.globalAlpha = 1; }   // 熄了：一縷灰煙
  },
  // 天黑：整間（含牆）變暗、地板全紅，只有亮著的光圈沒有紅。紅越來越深
  floor(room) { if (this.fl && this.fl.room === room) return this.fl.p; const o = roomOrg(room), p = new Path2D(); for (let y = 0; y < A.h; y += MT) { let x0 = null; for (let x = 0; x <= A.w; x += MT) { const on = x < A.w && tileOpen(Math.floor((o.x + x + 1) / MT), Math.floor((o.y + y + 1) / MT)); if (on && x0 == null) x0 = x; if (!on && x0 != null) { p.rect(o.x + x0, o.y + y, x - x0, MT); x0 = null; } } } this.fl = { room, p }; return p; },
  dark(ctx, room, lamps, t, dur) {
    const k = clamp(t / dur, 0, 1), on = Math.min(1, t / 0.4), o = roomOrg(room), L = lamps.filter(l => l.lit), out = (p, R) => { p.rect(o.x - 1500, o.y - 1500, A.w + 3000, A.h + 3000); return p; }, holes = R => { const c = new Path2D(); for (const l of L) { c.moveTo(l.x + R, l.y); c.arc(l.x, l.y, R, 0, 7); } return c; };
    const not = (R, f) => { ctx.save(); for (const l of L) { const c = out(new Path2D()); c.moveTo(l.x + R, l.y); c.arc(l.x, l.y, R, 0, 7); ctx.clip(c, 'evenodd'); } f(); ctx.restore(); };
    not(LANT.r, () => { ctx.fillStyle = `rgba(3,2,8,${0.5 * on})`; ctx.fillRect(o.x - 1500, o.y - 1500, A.w + 3000, A.h + 3000); });
    ctx.save(); ctx.clip(this.floor(room)); not(LANT.r, () => { ctx.fillStyle = `rgba(${TELE_RGB},${(0.22 + 0.16 * k) * on})`; ctx.fillRect(o.x, o.y, A.w, A.h); });
    // 倒數：每秒一圈點點從外面收到光圈上（兩邊一樣紅，不會以為大圈裡面安全）；最後 0.15 秒光圈邊閃白
    const u = t % 1, R2 = lerp(430, LANT.r, 1 - (1 - u) * (1 - u)); for (const l of L) not(LANT.r, () => { pxDots(ctx, l.x, l.y, R2, 'danger', 0.55 + 0.4 * u, 7, 4, { k: 'dk' + l.i }); pxDots(ctx, l.x, l.y, R2 + 9, 'danger', 0.4 * u + 0.2, 7, 2, { k: 'dK' + l.i }); });
    ctx.restore(); for (const l of L) this.ring(ctx, l.x, l.y, 1, 1, 'd' + l.i);
    for (const l of lamps) if (!l.lit) pxDots(ctx, l.x, l.y, LANT.r, 'lampl', 0.72 + 0.14 * Math.sin(W.t * 7), 9, 4, { k: 'dl' + l.i });   // 熄掉的：一圈金色虛線＝打亮它，這裡也會安全
  },
  // 黑火（打出去的）：黑的火團＋亮的危險紅邊，地上一個紅點影子，後面拖一條紅尾巴
  shot(ctx, e) {
    const a = Math.atan2(e.vy, e.vx), n = mod(Math.floor(W.t * 10 + e.id * 3), 12), P = CFG.VIEW.worldPx; pxStreak(ctx, e.x, e.y, a, -58, -2, 9, 'danger', 0.9, { k: 'bs' + e.id }); pxRing(ctx, e.x, e.y, e.r, 1, 'danger', 2, 3, { k: 'bf' + e.id });
    ctx.save(); upright(ctx, e.x, e.y); ctx.translate(e.x, e.y - 3 / P); blit(ctx, spriteOf(`BFH|${n}`, 40 / P, g => { const q = new Pix(20, 36, 14); blackFlame(q, 0, 8, 12, 25, n, 'hurt', 1); q.to(g); }, { raw: true }), 0, 0); ctx.restore();
  },
  // 杖掃：前方半圈。k 蓄了多少；打下去：黑的刀光＋紅的外緣（跟黑火同一種）
  sweep(ctx, x, y, a, k, left) { tele(ctx, k, left, s => { ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, 150 * s, a - Math.PI / 2, a + Math.PI / 2); ctx.closePath(); }); },
  swept(ctx, x, y, a, k, dir) { const t = Math.min(1, k / 0.42), e = 1 - (1 - t) ** 2, s = a - dir * Math.PI / 2, sw = { start: s, cur: s + dir * Math.PI * e, fade: clamp((1 - k) / 0.5, 0, 1) }; pxSwing(ctx, x, y, 143, sw, 60, 'bfire', { k: 'psu' }); pxSwing(ctx, x, y, 150, sw, 13, 'danger', { k: 'psd' }); },
  // 殘火：熄掉的燈裡黑火從罩子裡鼓出來、越來越大，地上一條線指著最近的人（最後 0.15 秒線閃白）
  swell(ctx, L, k) { const P = CFG.VIEW.worldPx, n = mod(Math.floor(W.t * 12), 12), h = Math.round(12 + 30 * k); ctx.save(); upright(ctx, L.x, L.y); ctx.translate(L.x + (k > 0.6 ? (Math.floor(W.t * 30) % 2 ? 1 : -1) / P : 0), L.y - (LANT.h + 7) / P); blit(ctx, spriteOf(`BFS|${n}|${h}`, 60 / P, g => { const q = new Pix(30, 60, 14); blackFlame(q, 0, 4, 8 + 9 * k, h, n, 'hurt', 4); q.to(g); }, { raw: true }), 0, 0); ctx.restore(); },
  // 天黑打下來：光圈外面的地板整片竄黑火（0.35 秒），光圈邊閃白
  slam(stand, ctx, room, lamps, f) { const o = roomOrg(room), L = lamps.filter(l => l.lit); for (let j = 0; j * 58 < A.h; j++) for (let i = 0; i * 84 < A.w; i++) { const X = o.x + i * 84 + (j % 2 ? 42 : 0) + 44 * (hash2(i, j, 1) - 0.5), Y = o.y + j * 58 + 30 * (hash2(i, j, 2) - 0.5) + 20; if (X > o.x + A.w - 14 || Y > o.y + A.h - 4 || !tileOpen(Math.floor(X / MT), Math.floor(Y / MT)) || L.some(l => Math.hypot(X - l.x, Y - l.y) < LANT.r + 12)) continue; const n = mod(Math.floor(W.t * 12) + i * 5 + j * 3, 12), h = Math.round(54 * (0.5 + 0.75 * hash2(i, j, 3) ** 1.5) * (f < 0.25 ? f / 0.25 : 1 - 0.7 * (f - 0.25) / 0.75) / 4) * 4; if (h < 6) continue;
    stand.push([Y, () => { ctx.save(); upright(ctx, X, Y); blit(ctx, spriteOf(`BFC|${n}|${h}|1`, 70 / CFG.VIEW.worldPx, g => { const q = new Pix(24, 86, 10); blackFlame(q, 0, 0, clamp(h * 0.34, 3.5, 15), h, n, 'hurt', 2); q.to(g); }, { raw: true }), X, Y); ctx.restore(); }]); } },
  // 天黑被取消：每盞亮著的燈一道光打到祭司身上
  beams(ctx, lamps, x, y, f) { for (const l of lamps) if (l.lit) tombBeam(ctx, l.x, l.y, Math.atan2(y - l.y, x - l.x), Math.hypot(x - l.x, y - l.y), 17, 'lampl', f, { k: 'bm' + l.i }); },
  // ---------- 天黑時往哪跑（只有自己看得到；站進光圈就沒了）----------
  //   平常指最近的亮燈；用走的來不及，改指最近的熄燈（打亮它）。v＝自己一秒走多遠
  goal(me, lamps, left, v = 228) { const d = l => Math.hypot(l.x - me.x, l.y - me.y), by = a => a.sort((p, q) => d(p) - d(q))[0], lit = by(lamps.filter(l => l.lit)), off = by(lamps.filter(l => !l.lit)); if (lit && d(lit) < LANT.r) return null; return lit && (!off || d(lit) - LANT.r < v * left) ? lit : off || lit; },
  // 地上：腳邊一串金色箭頭往那盞跑，走到光圈邊為止
  path(ctx, me, l) { const a = Math.atan2(l.y - me.y, l.x - me.x), D = Math.hypot(l.x - me.x, l.y - me.y) - LANT.r, L = Math.min(D - 6, 260), c = Math.cos(a), s = Math.sin(a), G = 1 / CFG.VIEW.worldPx, d0 = 34; if (L < d0 + 20) return; const M = (d0 + L) / 2;
    pxFx(ctx, me.x + c * M, me.y + s * M, Math.abs(c) * (L - d0) / 2 + 18, Math.abs(s) * (L - d0) / 2 + 18, 'lampl', (dx, dy) => { const u = dx * c + dy * s + M, v = Math.abs(-dx * s + dy * c); if (u < d0 || u > L || v > 13) return 0; const q = mod(u + v * 0.9 - W.t * 190, 40); return q > 9 * G ? 0 : (q > 6.5 * G ? 1 : 0.78) * clamp((u - d0) / 20 + 0.4, 0, 1) * clamp((L - u) / 50 + 0.25, 0, 1); }, { k: 'pgo' }); },
  // 畫面邊：看不到的亮燈，那個方向的邊上一盞小燈＋尖角（避開上面血條、小地圖、左邊隊友列、下面的牌）
  edge(ctx, lamps, hot) { for (const l of lamps) { if (!l.lit) continue; const s = R.toScreen(l.x, l.y), Z = R.Z, rx = LANT.r * Z, ry = rx * CFG.VIEW.tilt, x0 = 66, x1 = R.w - 66, y0 = safeY() + 92, y1 = R.h - HUD_H() - 26; if (s.x + rx * 0.5 > 0 && s.x - rx * 0.5 < R.w && s.y + ry * 0.5 > 0 && s.y - ry * 0.5 < R.h - HUD_H() + 40) continue;
    const cx = R.w / 2, cy = (y0 + y1) / 2, dx = s.x - cx, dy = s.y - cy, k = Math.min(Math.abs(dx) > 1 ? ((dx > 0 ? x1 : x0) - cx) / dx : 9, Math.abs(dy) > 1 ? ((dy > 0 ? y1 : y0) - cy) / dy : 9), x = Math.round(cx + dx * k), y = Math.round(Math.max(cy + dy * k, x < safeX() + 240 ? HudL.y + 42 : 0)), a = Math.atan2(dy, dx), b = 1 + 0.06 * Math.sin(W.t * 9), r = 30;
    ctx.save(); const g = ctx.createRadialGradient(x, y, 0, x, y, 90); g.addColorStop(0, 'rgba(255,190,90,.5)'); g.addColorStop(1, 'rgba(255,190,90,0)'); ctx.fillStyle = g; ctx.fillRect(x - 90, y - 90, 180, 180); ctx.fillStyle = '#ffcf70'; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineJoin = 'miter'; ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.beginPath(); ctx.moveTo((r + 19) * b, 0); ctx.lineTo(r - 2, -14); ctx.lineTo(r - 2, 14); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#2b1d10'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#ffcf70'; ctx.stroke(); ctx.imageSmoothingEnabled = false; ctx.drawImage(lampIcon(), x - 16, y - 18, 32, 36); ctx.restore(); } },
  aim(ctx, x, y, p, k, left) { teleLine(ctx, k, left, x, y, Math.atan2(p.y - y, p.x - x), 620); },
  // 十字火：四條寬 60 的紅帶（Ls 每條多長：柱子擋得住；t 過了幾秒）；打出來＝沿線一排黑火竄上來，不痛了紅邊就沒了、火變矮
  cross(ctx, room, x, y, a0, t, dur, Ls = []) { ctx.save(); ctx.clip(this.floor(room)); for (let i = 0; i < 4; i++) { ctx.save(); ctx.translate(x, y); ctx.rotate(a0 + i * Math.PI / 2); tele(ctx, clamp(t / dur, 0, 1), dur - t, teleRect(ctx, Ls[i] || 1100, 30)); ctx.restore(); } ctx.restore(); },
  burn(stand, ctx, room, x, y, a0, f, Ls = []) { const o = roomOrg(room); for (let i = 0; i < 4; i++) { const a = a0 + i * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); for (let d = 54, m = 0; d < (Ls[i] || 1000); d += 17, m++) { const j = [0, -19, 19][m % 3] * (c * s < -0.1 ? -1 : 1) + 7 * (hash2(m, i, 5) - 0.5), e = d + 9 * (hash2(m, i, 6) - 0.5), X = x + c * e - s * j, Y = y + s * e + c * j; if (X < o.x || Y < o.y || X > o.x + A.w - 14 || Y > o.y + A.h - 4 || !tileOpen(Math.floor(X / MT), Math.floor(Y / MT))) break; const hot = f < 0.35, h = Math.round((hot ? 30 : 22 * (1 - f)) * (0.75 + 0.4 * hash2(m, i, 3))); if (h < 5) continue; const n = mod(Math.floor(W.t * 9) + m * 5, 12);
    stand.push([Y, () => { ctx.save(); upright(ctx, X, Y); blit(ctx, spriteOf(`BFC|${n}|${h}|${hot ? 1 : 0}`, 50 / CFG.VIEW.worldPx, g => { const q = new Pix(18, 46, 8); blackFlame(q, 0, 0, clamp(h * 0.4, 3.5, 9), h, n, hot ? 'hurt' : 'cold', 2); q.to(g); }, { raw: true }), X, Y); ctx.restore(); }]); } } },
};
FX_RAMP.lampl = ['#4a2c10', '#8a5620', '#d8923c', '#ffcf70', '#fff0c0']; FX_RAMP.bfire = ['#050308', '#09070d', '#0f0b15', '#191222', '#2c2236']; FX_RAMP.slab = ['#15161b', '#0e0f13', '#0e0f13', '#4b505d', '#5f646f'];
// 16×18 的小燈（畫面邊用）
const LAMP_PX = [{ d: '#16100c', i: '#6a5a44', b: '#c0924a', o: '#e08a2c', y: '#ffc054', w: '#fff4c8' }, ['.......bb.......', '......b..b......', '.......bb.......', '......iiii......', '.....iiiiii.....', '....iiiiiiii....', '...bbbbbbbbbb...', '....oiywyyio....', '....oiywwyio....', '....oiwwwyio....', '....oiwwwwio....', '....oywwwwyo....', '....oiwwwwio....', '....oiywwyio....', '....bbbbbbbb....', '.....bbbbbb.....', '.......bb.......', '................']];
const lampIcon = () => { if (lampIcon.c) return lampIcon.c; const [pal, L] = LAMP_PX, cv = newCv(16, 18), g = cv.getContext('2d'); L.forEach((r, y) => [...r].forEach((c, x) => { if (pal[c]) { g.fillStyle = pal[c]; g.fillRect(x, y, 1, 1); } })); return (lampIcon.c = cv); };
// ================= 王房：燒完的白蠟燭。走道幾支燭頭和滴下來的蠟，越裡面堆越高，北牆整面疊成蠟山，中間一個大滅燭罩 =================
//   全部暗一階、沒有一支是亮的：整間會亮的只有能打的那四盞
const PDEN = { a: '#8f8670', b: '#736b59', c: '#585144', wax: ['#4d473c', '#5f584a', '#716957'] };
const waxStick = (q, x, y, h, w, C) => { q.poly([[x - w, y - h], [x + w, y - h], [x + w + 0.7, y], [x - w - 0.7, y]], C, { n: 0.1 }); q.px(x - w, y - h, Math.max(1, Math.round(w)), 2, C[3]); q.px(x - 0.5, y - h - 3, 1, 3, '#120e0c'); };
DEN.priest = {
  // 靠牆的一堆：v 0 兩三支燭頭、1 小堆、2 中堆、3 高堆
  heap: v => denSpr('prh' + v, 44, 84, q => { const A0 = tone(PDEN.a), B0 = tone(PDEN.b), [n, w, h] = [[3, 9, 8], [6, 16, 17], [11, 23, 34], [17, 29, 58]][v]; for (let r = 2; r >= 0; r--) for (let i = 0; i < n; i++) { if (i % 3 !== r) continue; const u = (i + 0.5) / n * 2 - 1, x = u * w, H = h * (1 - 0.6 * u * u) * (0.55 + 0.5 * hash2(i, v, 3)) * (1 - r * -0.14) - (2 - r) * 2; waxStick(q, x, -r * 3, Math.max(4, H), v > 1 && hash2(i, v, 5) > 0.6 ? 3.4 : 2.4, r ? B0 : A0); } q.ell(0, -1, w + 5, 3.4, A0, { n: 0.24 }); if (v > 1) for (let i = 0; i < 4; i++) q.ell((i - 1.5) * w * 0.55, -3 - 2 * hash2(i, v, 8), 6, 4, A0, { n: 0.2 }); }),
  // 牆上的鐵燭架：一排釘子插著燒完的蠟燭，蠟往下垂
  rack: v => denSpr('prr' + v, 26, 40, q => { const I = tone('#4a4e58'), A0 = tone(PDEN.a); q.px(-20, -12, 40, 3, I[2]).px(-20, -12, 40, 1, I[3]); for (const x of [-17, 15]) q.px(x, -10, 2, 7, I[1]); for (let i = 0; i < 5; i++) { const x = -16 + i * 8, h = 5 + 11 * hash2(i, v, 2); waxStick(q, x, -12, h, 2.3, A0); q.px(x - 2, -12, 3, 3 + Math.round(7 * hash2(i, v, 4)), A0[2]); } }),
  // 最裡面：蠟山＋大滅燭罩（罩口全黑，蠟從罩子上流下來）
  altar: () => denSpr('pra', 130, 140, q => { const A0 = tone(PDEN.a), B0 = tone(PDEN.b), C0 = tone(PDEN.c); const row = (n, w, y, hh, C, s, wd) => { for (let i = 0; i < n; i++) { const u = (i + 0.5) / n * 2 - 1, x = u * w, k = Math.abs(u); if (k < 0.2 && s < 3) continue; waxStick(q, x, y, hh * (1 - 0.62 * k * k) * (0.66 + 0.4 * hash2(i, s, 3)), wd * (0.8 + 0.5 * hash2(i, s, 4)), C); } };
    row(30, 112, -12, 82, C0, 1, 3.2); row(26, 108, -7, 64, B0, 2, 3.4); q.shape(-31, -40, 31, 0, (X, Y) => (Math.abs(X) < 30 ? cHex(hash2(Math.floor(X / 2), Math.floor(Y / 2), 3) > 0.8 ? '#0e0c12' : '#060508') : 0)); snuffer(q, 0, -32, 32, 60, 0); for (const [x, l, w] of [[-26, 20, 4], [-15, 30, 3], [-4, 16, 3.4], [9, 26, 3], [22, 18, 4]]) { q.ell(x, -72 + Math.abs(x) * 0.8, 8, 5, A0, { n: 0.16 }); q.limb([[x, -72 + Math.abs(x) * 0.8, w], [x * 1.12, -72 + Math.abs(x) * 0.8 + l * 0.9, w * 0.55]], A0); }
    row(28, 116, 0, 40, A0, 4, 2.9); q.ell(0, 1, 122, 6, A0, { n: 0.26 }); for (let i = 0; i < 15; i++) q.ell((i - 7) * 16, -3 - 5 * hash2(i, 1, 9), 11, 6, i % 2 ? A0 : B0, { n: 0.2 }); }),
  pool: (p, x, y, r, s, ry) => denBlob(p, Math.round(x), Math.round(y), Math.round(r), Math.max(2, Math.round(ry || r * 0.42)), s, d => PDEN.wax[d > 0.86 ? 0 : 1], 1),
  paint(p, P) {
    const X = P.cx, F = P.foot, put = (v, x, y, fl) => { const w = [11, 20, 27, 33][v]; p.R(x - w, y - 1, w * 2, 4, 'rgba(0,0,0,.3)'); p.put(this.heap(v), x, y, fl); };
    DenArt.litter(p, P, (x, y, st, h) => { if (h(4) < 0.5) return this.pool(p, x, y, 4 + h(5) * (4 + st * 2), h(6) * 90); const k = 4 + Math.round(h(5) * (2 + st)); if (h(7) < 0.5) { p.R(x - 2, y - k - 1, 5, k + 2, '#120e0c'); p.R(x - 1, y - k, 3, k, PDEN.b); p.R(x - 1, y - k, 1, k, PDEN.a); p.R(x, y - k - 2, 1, 2, '#120e0c'); } else { p.R(x - k - 1, y - 2, k * 2 + 2, 5, '#120e0c'); p.R(x - k, y - 1, k * 2, 3, PDEN.b); p.R(x - k, y - 1, k * 2, 1, PDEN.a); } });
    DenArt.rest(P, 46, k => 0.4 + k * 1.3, (q, dx, dy) => { const x = q.x + dx * 13, y = q.y + (dy ? -4 : 6); this.pool(p, x, y, 13, q.h(7) * 90); put(q.k > 0.15 && q.h(4) < 0.45 ? 1 : 0, x, y, q.h(6) < 0.5); });
    DenArt.sides(P, [72, 54, 44, 42], 3, (q, st, s) => { const x = q.x - s * [12, 19, 26, 32][st], y = q.y + 8; if (!denOpen(x, y)) return; this.pool(p, x - s * 8, y + 1, 15 + st * 7, q.h(7) * 90); put(st, x, y, s > 0); });
    DenArt.each(P.N.filter(q => Math.abs(q.x - X) > 120 && Math.abs(q.x - X) < 430 && !q.cor), 62, () => 1, q => p.put(this.rack(q.i % 4), q.x, q.y - 16));
    DenArt.each(P.N.filter(q => q.cor || Math.abs(q.x - X) > 112), 40, k => 0.4 + k, q => put(q.k > 0.78 ? 3 : q.k > 0.5 ? 2 : q.k > 0.25 ? 1 : 0, q.x, q.y + 4));
    this.pool(p, X, F + 10, 124, 5, 17); p.put(this.altar(), X, F + 8);
  }, live() {} };
