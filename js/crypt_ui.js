// DECKSTRIKE · crypt_ui.js：小屋底下的地窖（樣子 docs/畫面規範.md「地窖」；任務 cellar.js、存檔 save.js）
//   CryptUI 整個畫面（蓋著的布、點一格看是什麼、花魂掀開、蓋回去）；UnlockNote 打到一半掀開一格，畫面上方跳一行；地上的木門在 hut_art.js
//   格子單位是格：37×32 的小畫布放大 4 倍
'use strict';
const CR_KIND = { relic: ['遺物', '#a8977c', '#7f705a', '#574b3b', '#cbbb9f'], boost: ['強化牌', '#8f3d32', '#6a2b26', '#431b19', '#b65a48'], room: ['房間', '#5c6f80', '#3f4e5c', '#28323c', '#8399aa'] };   // 名字、布的四色：面、暗、最暗、亮
const crText = id => { const k = TASKS[id].kind; return k === 'relic' ? RELICS[id].text() : k === 'boost' ? BOOSTS[id].l(BOOSTS[id].v[0]) : ROOM_KINDS[id].desc || ''; };
const CR_ICO = {};   // 14×14 的實物（遺物跟小屋架上同一張，房間、強化用自己的圖示）
function crIcon(id) {
  if (CR_ICO[id]) return CR_ICO[id]; const k = TASKS[id].kind; if (k === 'boost') return (CR_ICO[id] = pxCanvas(PX_BOOST[id])); const cv = newCv(14, 14), g = cv.getContext('2d'), rows = Array.from({ length: 14 }, () => Array(14).fill(null)), at = v => Math.round(v / 6.25 - 1);
  if (k === 'room') RELIC_ART['_' + id]({ fillStyle: '', getTransform: () => ({ a: 100 }), fillRect(x, y) { rows[at(y)][at(x)] = this.fillStyle; } }, '#fff');
  (k === 'room' ? rows : hutRelic(id)).forEach((r, y) => [...r].forEach((q, x) => { const f = q && (q[0] === '#' ? q : RELIC_PAL[q]); if (f) { g.fillStyle = f; g.fillRect(x, y, 1, 1); } })); return (CR_ICO[id] = cv);
}
// 石牆上的一格：拱形的洞、下面一塊石板
function crNiche(R, seed, hot) {
  R(0, 0, 37, 32, '#3b332c'); for (let r = 0; r < 4; r++) { R(0, r * 8, 37, 1, '#2b2520'); for (let x = (r & 1) * 7 + 3 - 7; x < 37; x += 14) R(x, r * 8, 1, 8, '#2b2520'); for (let x = (r & 1) * 7 + 4 - 7; x < 37; x += 14) if (hash2(x, r, seed) < 0.4) R(x, r * 8 + 1, 5, 1, '#4b4138'); }
  for (let y = 2; y < 28; y++) { const q = y < 9 ? Math.round(6 + 7 * Math.sqrt(1 - ((9 - y) / 7.5) ** 2)) : 13; R(18 - q - 1, y, 2 * q + 3, 1, '#17110d'); R(18 - q, y, 2 * q + 1, 1, hot ? (y > 20 ? '#4a3418' : y > 12 ? '#33240f' : '#22180c') : y > 22 ? '#1f1812' : '#120e0b'); }
  R(3, 27, 31, 4, '#5a4d41'); R(3, 27, 31, 1, '#7a6a58'); R(3, 30, 31, 1, '#2b2520');
}
// 蓋布：u 0 蓋好 → 1 整塊掀掉（往上提、往右甩、掉下去）；back＝蓋回去，只蓋上半
function crCloth(R, C, seed, u = 0, gold = 0, half = 0) {
  if (u >= 1) return; const [, c, d, l, h] = C, up = u < 0.45 ? u / 0.45 : 1, fall = u < 0.45 ? 0 : (u - 0.45) / 0.55, ox = Math.round(fall * 17 + up * 2), oy = Math.round(-up * 7 + fall * fall * 26), sq = 1 - 0.45 * fall, H = half ? 11 : Math.round(20 * (1 - 0.3 * up)), top = 8, n = 5 + seed % 2, K = '#0a0705';
  const wide = v => (7.5 + 5.5 * v ** 0.7) * sq, bot = q => top + H - 1.6 + 1.6 * Math.cos(q * Math.PI * 2) + (half ? -2 : 0), P = new Map(), put = (x, y, q) => P.set(x + ',' + y, q);   // 上窄下寬；下襬跟著皺摺一高一低
  for (let y = 0; y <= H + 1; y++) { const v = clamp(y / (H - 1), 0, 1), w = y === 0 ? 3 : y === 1 ? 5.5 : y === 2 ? 6.8 : wide(v); for (let x = -Math.round(w); x <= Math.round(w); x++) { const s = (x / wide(v) + 1) / 2 * n + seed * 0.37, q = s - Math.floor(s), Y = top + y; if (Y > bot(q) + up * -3 * (x / 13 + 1) * 0.5) continue; put(x, Y, y < 2 || (y < 6 && x < -1 && q > 0.2) ? h : v < 0.22 ? c : q < 0.14 + 0.1 * v ? l : q < 0.42 ? d : q > 0.78 ? h : c); } }
  if (!half && seed % 3 === 0) for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) if (P.has(a + 2 + ',' + (b + top + 9))) put(a + 2, b + top + 9, a % 4 && b % 4 ? d : (a + b) % 2 ? h : d);   // 補丁
  for (const [k, q] of P) { const [x, y] = k.split(',').map(Number); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!P.has(x + a + ',' + (y + b))) R(18 + x + a + ox, y + b + oy, 1, 1, gold ? '#ffc764' : K); }
  for (const [k, q] of P) { const [x, y] = k.split(',').map(Number); R(18 + x + ox, y + oy, 1, 1, q); }
}
// 畫一格：st '' 蓋著｜open 掀開｜back 蓋回去；u 正在掀（0～1）
function crDraw(cv, id, st, u) {
  const g = cv.getContext('2d'), R = (x, y, w, h, q) => { g.fillStyle = q; g.fillRect(x, y, w, h); }, seed = TASK_IDS.indexOf(id) + 3, C = CR_KIND[TASKS[id].kind], back = st === 'back', a = u != null ? u : st === 'open' ? 1 : 0;
  g.clearRect(0, 0, 37, 32); crNiche(R, seed, a > 0.35 ? 1 : 0);
  if (a > 0.1 || back) { const im = crIcon(id); if (back) g.globalAlpha = 0.45; g.drawImage(im, 18 - (im.width >> 1), 26 - im.height); g.globalAlpha = 1; }
  crCloth(R, C, seed, back ? 0 : a, 0, back ? 1 : 0);
  if (u != null && u > 0.3 && u < 1) for (let i = 0; i < 9; i++) { const q = (u - 0.3) / 0.7, b = hash2(i, seed, 5) * TAU; R(18 + Math.cos(b) * 16 * q, 18 + Math.sin(b) * 11 * q - 5 * q, 1, 1, i % 2 ? '#ffdca0' : '#9c8d76'); }
}
const CryptUI = {
  on: false, sel: null, fresh: [], play: {}, T: 0.6, gap: 0.25,   // fresh 這次打開才看到的（寫「新」）；play 哪一格什麼時候開始掀；T 掀一塊幾秒、gap 一塊接一塊
  init() {
    const d = $('crypt'); d.addEventListener('click', e => {
      const b = e.target.closest('[data-cr],[data-close],.cr-c'); if (!b) return; if (b.dataset.close != null) return this.close();
      if (b.dataset.cr) { const id = this.sel; if (b.dataset.cr === 'dig' ? !Save.dig(id) : !Save.cover(id)) return; if (b.dataset.cr === 'dig') { Save.sawAll(); this.play[id] = performance.now(); this.loop(); } Sfx.play('ui'); Lobby.sendMine(); } else { this.sel = b.dataset.id; Sfx.play('ui'); }
      this.draw();
    });
    addEventListener('keydown', e => { if (!this.on) return; e.stopImmediatePropagation(); if (e.key === 'Escape' || (e.key.toLowerCase() === 'e' && !e.repeat)) this.close(); }, true);
    addEventListener('resize', () => { if (this.on) this.fit(); });
  },
  open() {
    this.on = true; Input.clear(); Input.keys = {}; Input.lmb = false; this.fresh = Save.unseen(); this.sel = this.fresh[0] || this.sel || TASK_IDS[0]; const t = performance.now() + 250; this.play = {}; this.fresh.forEach((id, i) => { this.play[id] = t + i * this.gap * 1000; });
    Save.sawAll(); $('crypt').classList.add('on'); this.draw(); this.loop();
  },
  close() { this.on = false; $('crypt').classList.remove('on'); $('crypt').innerHTML = ''; Input.clear(); },
  st: id => (!Save.done(id) ? '' : Save.on(id) ? 'open' : 'back'),
  // 正在掀的那幾格一直重畫，掀完就停
  loop() { if (this.looping) return; const f = () => { this.looping = this.on && Object.keys(this.play).length > 0; if (!this.looping) return; this.paint(); requestAnimationFrame(f); }; this.looping = true; f(); },
  u(id) { const t = this.play[id]; if (t == null) return null; const u = (performance.now() - t) / 1000 / this.T; if (u >= 1) { delete this.play[id]; return null; } return Math.max(0, u); },
  paint() { for (const e of document.querySelectorAll('#crypt .cr-c')) { const id = e.dataset.id, u = this.u(id); e.classList.toggle('wait', u != null && u < 0.45); crDraw(e.querySelector('canvas'), id, this.st(id), u); } },
  cell(id) {
    const T = TASKS[id], st = this.st(id), n = Save.taskN(id), bar = !st && T.need > 1;
    return `<div class="cr-c ${st}${id === this.sel ? ' sel' : ''}" data-id="${id}"><canvas width="37" height="32"></canvas>${this.fresh.includes(id) ? '<i class="nw">新</i>' : ''}${st === 'back' ? '<em>蓋著</em>' : ''}${st ? `<b>${taskName(id)}</b>` : `${bar ? `<div class="pg"><i style="width:${n / T.need * 100}%"></i><span>${n}／${T.need}</span></div>` : ''}<p>${T.text}</p>`}</div>`;
  },
  say(id) {
    const T = TASKS[id], st = this.st(id), need = CFG.CELLAR.cost - Save.left(), n = Save.taskN(id), bought = Save.d.buy.includes(id) && n < T.need;
    const bt = !st ? `<button class="${need > 0 ? 'off' : ''}"${need > 0 ? '' : ' data-cr="dig"'}>${PIX_SOUL}${CFG.CELLAR.cost} 魂掀開</button><small>${need > 0 ? `還差 ${need} 魂` : '不用做到也能拿'}</small>` : T.kind === 'room' ? '' : st === 'open' ? '<button data-cr="cover">蓋回去</button><small>以後的局不會出現</small>' : '<button data-cr="cover">掀開</button><small>以後的局會再出現</small>';
    return `<div class="cr-say"><canvas width="14" height="14"></canvas><div><h3>${taskName(id)}<small>${CR_KIND[T.kind][0]}</small></h3><p>${esc(crText(id))}</p><p class="d">${bought ? '花魂掀開的' : `${st ? '做到了' : '還沒做到'}：${T.text}${!st && T.need > 1 ? `（${n}／${T.need}）` : ''}`}</p></div>${bt ? `<div class="bt">${bt}</div>` : ''}</div>`;
  },
  fit() { const b = document.querySelector('#crypt .cr-box'); if (b) b.style.zoom = Math.min(1, innerHeight / 850, innerWidth / 1140); },   // 視窗矮、窄就整個縮小
  draw() {
    const d = $('crypt'), of = k => taskIds(k).map(id => this.cell(id)).join(''), hd = (k, s = '') => `<div class="hd"${s && ` style="grid-column:${s}"`}>${CR_KIND[k][0]}</div>`;
    d.innerHTML = `<canvas class="wall" width="360" height="225"></canvas><div class="cr-box"><div class="top"><h2>地窖</h2><span class="ct">${TASK_IDS.filter(id => Save.done(id)).length}／${TASK_IDS.length}</span><small>做到布上寫的就會掀開，之後的局裡就會出現</small><span class="sl">${PIX_SOUL}${Save.left()}<small>魂</small></span></div>
      <div class="grid">${hd('relic')}${of('relic')}${hd('boost', '1/5')}${hd('room', '6/8')}${of('boost')}<div></div>${of('room')}</div>${this.say(this.sel)}<div class="ft">點一格看是什麼・<button data-close><span class="key">Esc</span> 關上</button></div></div>`;
    const w = d.querySelector('.wall').getContext('2d'); w.fillStyle = '#1a1511'; w.fillRect(0, 0, 360, 225); for (let r = 0; r < 29; r++) { w.fillStyle = '#120e0b'; w.fillRect(0, r * 8, 360, 1); for (let x = (r & 1) * 7; x < 360; x += 14) { w.fillStyle = '#120e0b'; w.fillRect(x, r * 8, 1, 8); if (hash2(x, r, 9) < 0.2) { w.fillStyle = '#231c17'; w.fillRect(x + 1, r * 8 + 1, 13, 1); } } }
    const g = d.querySelector('.cr-say canvas').getContext('2d'); if (this.st(this.sel)) g.drawImage(crIcon(this.sel), 0, 0, 14, 14); else { g.fillStyle = '#6b5d4f'; for (const [x, y, w, h] of [[4, 2, 6, 2], [3, 3, 2, 3], [9, 3, 2, 4], [7, 6, 3, 2], [6, 7, 2, 3], [6, 11, 2, 2]]) g.fillRect(x, y, w, h); }
    this.fit(); this.paint();
  },
};
// 打到一半掀開一格：一塊布往右滑開，露出圖和字，3 秒。一次一行，好幾個就排隊；面板開著先等
const UnlockNote = {
  T: 3, in: 0.25, out: 0.3, w: 300, h: 40, list: [], t: 0, last: 0,
  reset() { this.list = []; this.t = 0; },
  push(id) { this.list.push(id); },
  draw(ctx, w) {
    const now = performance.now() / 1000, dt = Math.min(0.1, now - this.last); this.last = now; const id = this.list[0]; if (!id || RoomUI.on || W.mode !== 'fight') return; const t = this.t += dt; if (t >= this.T) { this.list.shift(); this.t = 0; return; }
    ctx.save(); ctx.font = `900 20px ${SERIF_FONT}`; const nm = `解鎖：${taskName(id)}`, q = ctx.measureText(nm).width; ctx.font = '500 13px ' + GAME_FONT; const S = this, wd = Math.max(S.w, Math.ceil(46 + q + 12 + ctx.measureText(TASKS[id].text).width + 14)), a = clamp(t / 0.12, 0, 1) * clamp((S.T - t) / S.out, 0, 1), k = clamp((t - 0.15) / S.in, 0, 1), x = Math.round(w / 2 - wd / 2), y = safeY() + (Hint.cur ? 98 : 51) - Math.round((1 - clamp(t / 0.12, 0, 1)) * 10);
    ctx.globalAlpha = a; ctx.fillStyle = '#0a0705'; ctx.fillRect(x - 2, y - 2, wd + 4, S.h + 4); ctx.fillStyle = '#1c150f'; ctx.fillRect(x, y, wd, S.h); ctx.fillStyle = '#94702f'; ctx.fillRect(x, y + S.h - 2, wd, 2);
    ctx.imageSmoothingEnabled = false; const im = crIcon(id); ctx.drawImage(im, x + 8, y + 6, im.width * 2, im.height * 2);
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.fillStyle = '#9e9287'; ctx.fillText(TASKS[id].text, x + 46 + q + 12, y + 26); ctx.font = `900 20px ${SERIF_FONT}`; ctx.fillStyle = '#ffd84d'; ctx.fillText(nm, x + 46, y + 27);
    if (k < 1) { const C = CR_KIND[TASKS[id].kind], u = 1 - (1 - k) ** 2, x0 = Math.round(wd * u / 4) * 4; ctx.beginPath(); ctx.rect(x, y, wd, S.h); ctx.clip(); for (let i = x0; i < wd; i += 4) { const f = Math.sin(i * 0.09) + 0.5 * Math.sin(i * 0.21); ctx.fillStyle = i - x0 < 8 ? C[4] : f > 0.6 ? C[1] : f < -0.7 ? C[3] : C[2]; ctx.fillRect(x + i, y, 4, S.h); } }
    ctx.restore();
  },
};
