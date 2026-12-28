// DECKSTRIKE · worm_art.js：鑽地巨蟲立起來的樣子（畫面規範「鑽地巨蟲」）——尾段埋在土裡，前半身拱起來、頭抬高
//   單位是「格」。身體是一條 3D 的線：f 往牠面向的方向、h 離地多高，照面向轉再壓成畫面；打得到的範圍（中心、r 44）不看這裡
'use strict';

const WORM_V = (() => { const T = CFG.VIEW.tilt, n = Math.hypot(1, T); return { V: [0, 1 / n, T / n], E: [0, T / n, -1 / n] }; })();   // 看過去的方向、畫面往下的方向
const wDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], wNorm = a => { const n = Math.hypot(...a) || 1; return a.map(v => v / n); };
const WORM_BODY = {
  rest: [[-6, -16, 35], [-15, 8, 35], [-21, 31, 34], [-20, 54, 33], [-11, 75, 31], [4, 90, 30]], head: [24, 95, 31, -0.12],   // 從土裡到脖子每一點 [f, h, 半徑]；頭多一個抬頭的角度
  hump: [[-55, -20, 20], [-66, -3, 21], [-78, 1, 21], [-90, -4, 20], [-101, -22, 18]],   // 後面露出地面的一小段背
  n: 9, light: wNorm([-0.32, -0.78, 0.54]),   // 身體切成幾節；光從上面偏左（畫面座標，往上是負的）
};
const WORM_C = { back: ['#7a6248', '#8a7154'], belly: ['#ad9670', '#b8a27c'], p3: ['#5a3228', '#6a3c2e'], p3b: ['#8a5038', '#965a40'], bone: '#d8c6a0' };
// 一節：ang 身體在畫面上往哪（24 份）、bel 肚子朝哪（16 份，0＝畫面上身體的右手邊、轉四分之一＝朝我們）、st 跟下一節隔半徑的幾成
const wormRing = (ang, bel, R, i, p3, fl, lo, rev) => spriteOf(`Wr|${ang}|${bel}|${R}|${i}|${lo}|${p3 ? 1 : 0}${fl ? 1 : 0}${rev ? 'r' : ''}`, (R * 0.86 + 3) / CFG.VIEW.worldPx, (q => g => {
  if (!q) {
    const a = ang / 24 * TAU, c = Math.cos(a), s = Math.sin(a), b0 = bel / 16 * TAU, n0 = Math.ceil(R * 1.6) + 3, odd = i % 2; q = new Pix(n0, n0, n0);
    const C = tone((p3 ? WORM_C.p3 : WORM_C.back)[odd], fl), B = tone((p3 ? WORM_C.p3b : WORM_C.belly)[odd], fl), S = tone(WORM_C.bone, fl), L = WORM_BODY.light;
    const spine = front => { for (const da of [1.75, -1.75, 2.75, -2.75]) { const t = b0 + da, v = Math.cos(t), w = Math.sin(t); if ((w > 0) !== front) continue; const l = p3 ? 0.62 : 0.38, bx = -s * v * R * 0.86 - c * R * 0.35, by = c * v * R * 0.86 - s * R * 0.35; q.limb([[bx, by, 3.2], [bx - s * v * R * l - c * R * 0.3, by + c * v * R * l - s * R * 0.3, 0.7]], S); } };
    spine(false);
    q.shape(-R, -R, R, R, (X, Y) => {
      const x = X / R, y = Y / R, d = Math.hypot(x, y); if (d > 1) return 0; const u = x * c + y * s, v = -x * s + y * c, w = Math.sqrt(Math.max(0, 1 - v * v)), th = Math.atan2(w, v), k = Math.cos(th - b0), belly = k > 0.72;
      let l = 0.4 - lo * 0.075 + 0.74 * (-s * v * L[0] + c * v * L[1] + w * L[2]) + rough(X * 0.8, Y * 0.8, i * 13) * 0.34;
      const lip = 1 - d, uu = rev ? -u : u; if (uu < 0.1) l += lip < 0.09 ? 0.26 : lip < 0.2 ? 0.04 : 0;                       // 這節的後緣翹起來：亮邊
      const sh = Math.hypot(uu - 0.52, v); if (lo >= 0 && sh < 1.12) l -= 0.42 * clamp((1.12 - sh) / 0.14, 0, 1);       // 上一節壓著的影子（lo -1：上面沒有東西）
      if (belly && Math.abs(k - 0.72) < 0.05) l -= 0.3; if (!belly && Math.abs(k + 0.45) < 0.05) l -= 0.16; if (k < -0.985) l += 0.14;
      if (p3 && !fl && !belly) { const z = Math.abs(mod(th * 1.6 + 0.12 * Math.sin(u * 9 + i), 1) - 0.5); if (z < 0.07 && u < 0.1 && lip > 0.08) return cHex(z < 0.03 ? '#ffb05a' : '#d8502a'); }
      return (belly ? B : C)[cIdx(l)];
    });
    spine(true);
  }
  q.to(g);
})(null));
// 頭：面向照 16 份、抬頭的角度；為了看得到嘴，整顆往我們這邊轉一點
const wormFace = (a16, pit, turn = 0.62) => { const a = a16 / 16 * TAU, cp = Math.cos(pit), D = [Math.cos(a) * cp, Math.sin(a) * cp, Math.sin(pit)]; return wNorm(D.map((v, i) => v + WORM_V.V[i] * turn)); };
const wormMaw = (a16, pit, R, open, ph, fl, out) => spriteOf(`Wm|${a16}|${pit}|${R}|${open}|${ph}${fl ? 1 : 0}${out ? 'x' : ''}`, (R * 0.95 + 3) / CFG.VIEW.worldPx, (q => g => {
  if (!q) {
    const D = wormFace(a16, pit), p3 = ph > 2, C = tone(p3 ? '#74422f' : '#8f7758', fl), B = tone(p3 ? WORM_C.p3b[1] : WORM_C.belly[1], fl), S = tone(WORM_C.bone, fl), G = tone(p3 ? '#d8502a' : '#6a2622', fl), M = tone(p3 ? '#d8502a' : '#5a201c', fl), L = WORM_BODY.light, n0 = Math.ceil(R * 1.8) + 3; q = new Pix(n0, n0, n0);
    const { V, E } = WORM_V, sx = p => p[0], sy = p => wDot(p, E), up = wNorm([0, 0, 1].map((v, i) => v - D[i] * D[2])), rt = [up[1] * D[2] - up[2] * D[1], up[2] * D[0] - up[0] * D[2], up[0] * D[1] - up[1] * D[0]];
    const at = (al, t, r = 1) => D.map((v, i) => (v * Math.cos(al) + (up[i] * Math.cos(t) + rt[i] * Math.sin(t)) * Math.sin(al)) * R * r);   // 球面上：離嘴中心 al、繞著嘴轉 t
    const mo = 0.62 + open * 0.3, dv = wDot(D, V), hook = front => { for (let i = 0; i < 8; i++) { const t = (i + 0.5) / 8 * TAU, p = at(mo + 0.42, t), e = at(mo + 0.2, t, 1.42 + (p3 ? 0.14 : 0)); if ((wDot(p, V) > 0) !== front) continue; q.limb([[sx(p), sy(p), 4], [sx(e), sy(e), 0.9]], S); } };
    hook(false);
    q.shape(-R, -R, R, R, (X, Y) => {
      const x = X / R, y = Y / R, d = x * x + y * y; if (d > 1) return 0; const z = Math.sqrt(1 - d), n = [x, y * E[1] + z * V[1], y * E[2] + z * V[2]], al = Math.acos(clamp(wDot(n, D), -1, 1)), low = wDot(n, up);
      let l = 0.4 + 0.7 * (x * L[0] + y * L[1] + z * L[2]) + rough(X * 0.75, Y * 0.75, 90) * 0.36; const pl = Math.abs(mod(al * 1.7 + 0.2, 1) - 0.5); if (al > mo + 0.3 && pl < 0.07) l -= 0.36; if (Math.abs(al - mo - 0.24) < 0.07) l -= 0.22; else if (al < mo + 0.18) l += 0.12;
      return (low < -0.5 && al > mo + 0.24 ? B : C)[cIdx(l)];
    });
    // 嘴：頭前面一個圓洞，三圈牙往裡縮
    if (dv > 0.06) { const rm = Math.sin(mo) * R, o = D.map(v => v * Math.cos(mo) * R), cx = sx(o), cy = sy(o), ux = sx(up) , uy = wDot(up, E), rx = sx(rt), ry = wDot(rt, E), det = ux * ry - uy * rx;
      q.shape(cx - rm, cy - rm, cx + rm, cy + rm, (X, Y) => { const px = (X - cx) / rm, py = (Y - cy) / rm, a = (px * ry - py * rx) / det, b = (ux * py - uy * px) / det, d = Math.hypot(a, b), w = Math.atan2(b, a); if (d > 1) return 0; if (d > 0.88) return G[a > 0 ? 3 : 2];
        const ring = d > 0.58 ? 0 : d > 0.3 ? 1 : 2, n = [15, 11, 0][ring], lo = [0.58, 0.3, 0][ring], hi = [0.88, 0.58, 0.3][ring]; if (n) { const q1 = Math.abs(mod(w / TAU * n + ring * 0.5, 1) - 0.5) * 2, k = (hi - d) / (hi - lo); if (q1 < 0.85 * (1 - k)) return S[ring ? (k < 0.4 ? 2 : 1) : k < 0.35 ? 2 : a > 0 ? 4 : 3]; } return M[ring === 2 ? 0 : ring ? 1 : 2]; }); }
    for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) { const p = at(mo + 0.52 + i * 0.3, sd * (0.62 + i * 0.12), 0.98); if (wDot(p, V) > R * 0.12) q.eye(Math.round(sx(p)) - 1, Math.round(sy(p)) - 1, p3 ? '#fff0c8' : ph > 1 ? '#ff5a4a' : '#ffae4a', i ? 2 : 3, out); }
    hook(true);
  }
  q.to(g);
})(null));
// 翻起來的土：front 0 整圈、1 只有前面（蓋住身體插進地裡的地方）
const wormMound = (R, front) => spriteOf(`Wd|${R}|${front}`, (R * 0.85 + 4) / CFG.VIEW.worldPx, g => { const T = CFG.VIEW.tilt, n0 = Math.ceil(R * 1.6) + 4, q = new Pix(n0, n0, n0), C = tone('#6b5236');
  q.shape(-R * 1.5, -R * 1.2, R * 1.5, R * 1.35, (X, Y) => { const lump = 5 + 4 * noise2(X / 5 + 20, 3, 7), d = Math.hypot(X / R, (Y + (Y < 0 ? 0 : 0)) / (R * T)), n = noise2(X / 4 + 50, Y / 4 + 50, 3) - 0.5, top = Math.hypot(X / R, (Y + lump) / (R * T)); if (d > 1.24 + n * 0.3) return 0; if (front ? (Y < R * 0.1 || top < 0.98 + n * 0.2) : d < 0.8) return 0; return C[cIdx(0.62 - 0.55 * (d - 0.9) + n * 1.1 - (front ? 0 : 0.2))]; }, 0); q.to(g); });
const wormSpline = (P, n) => { const o = [], N = P.length - 1; for (let i = 0; i < n; i++) { const t = i / (n - 1) * N, k = Math.min(N - 1, Math.floor(t)), u = t - k, q = j => P[clamp(j, 0, N)], a = q(k - 1), b = q(k), c = q(k + 1), d = q(k + 2); o.push(b.map((_, m) => 0.5 * (2 * b[m] + (c[m] - a[m]) * u + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * u * u + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * u * u * u))); } return o; };
// ---------- 姿勢：body 從土裡到脖子 6 點 [f, h, 半徑]、head [f, h, 半徑, 抬頭, 張嘴]、hump 後面那段背升高幾格、sink 整條往下沉幾格、dive 頭鑽進地裡幾成（那裡也翻一圈土）、tail 尾巴（只有甩尾用） ----------
const WORM_POSE = (() => {
  const P = (body, head, o) => Object.assign({ body: body.map(([f, h], i) => [f, h, [35, 35, 34, 33, 31, 30][i]]), head: [head[0], head[1], 31, head[2], head[3]], hump: 0, sink: 0, dive: 0 }, o);
  return {
    rest:   P([[-6, -16], [-15, 8], [-21, 31], [-20, 54], [-11, 75], [4, 90]], [24, 95, -0.12, 0.4]),
    walk:   P([[-10, -16], [-16, 8], [-17, 30], [-10, 52], [4, 70], [20, 80]], [40, 80, -0.25, 0.4], { hump: 3 }),
    back:   P([[-6, -16], [-18, 8], [-30, 30], [-38, 54], [-36, 77], [-24, 94]], [-5, 102, 0.3, 0.2]),               // 往後仰、蓄力
    up:     P([[-4, -14], [-8, 14], [-10, 42], [-9, 70], [-5, 94], [0, 114]], [4, 134, 1.15, 1]),                    // 整條往上竄：鑽出來那一下
    spit:   P([[-6, -16], [-12, 9], [-15, 34], [-14, 59], [-8, 82], [0, 100]], [9, 113, 0.85, 1]),                    // 頭朝天吐一圈
    gulp:   P([[-6, -16], [-17, 6], [-26, 26], [-27, 46], [-19, 64], [-4, 74]], [15, 74, -0.35, 0]),                  // 縮脖子、閉嘴
    arch:   P([[-20, -14], [-26, 14], [-20, 40], [-2, 52], [20, 38], [33, 10]], [37, -25, -1.3, 0.6], { dive: 1 }),   // 頭整顆鑽進地裡，身體拱成一座橋
    archUp: P([[-20, -14], [-27, 16], [-22, 45], [-3, 60], [21, 45], [34, 13]], [38, -28, -1.3, 0.6], { dive: 1, hump: 4 }),
    duck:   P([[-4, -16], [-10, 4], [-14, 22], [-11, 38], [1, 50], [16, 54]], [34, 50, -0.35, 0.8], { hump: -30 }),   // 甩尾：身體壓低，讓尾巴掃過去
    pant:   P([[-6, -16], [-16, 6], [-22, 27], [-18, 47], [-4, 61], [14, 62]], [31, 50, -0.75, 1]),                   // 喘：頭垂低
    gasp:   P([[-6, -16], [-16, 7], [-23, 30], [-20, 52], [-7, 68], [11, 72]], [29, 62, -0.6, 0.2], { hump: 3 }),
    swell:  P([[-6, -16], [-14, 7], [-19, 29], [-18, 51], [-10, 71], [3, 86]], [21, 94, 0.15, 0.2], { hump: 7 }),
    reel:   P([[-10, -14], [-20, 12], [-32, 38], [-41, 64], [-42, 88], [-32, 107]], [-14, 120, 0.7, 1]),
    flop:   P([[-30, -14], [-37, 10], [-31, 31], [-11, 38], [10, 30], [27, 22]], [46, 17, -0.3, 0.8], { hump: -6 }),
    flop2:  P([[-30, -14], [-37, 12], [-31, 36], [-11, 44], [10, 35], [27, 26]], [46, 21, -0.2, 0.6], { hump: -6 }),
    heave:  P([[-18, -15], [-27, 9], [-29, 31], [-20, 48], [-4, 55], [14, 52]], [32, 44, -0.6, 0.6]),                 // 撐起來一半
  };
})();
// 每招什麼時候擺哪個姿勢 [秒, 姿勢]；時間照 boss.js：甩尾 1.0 打中、鑽出來 1.15 打中、吐酸 0.45 起每 0.55 一圈
const WORM_ACT = {
  slam: { wind: [[0, 'rest'], [0.35, 'back'], [0.72, 'back'], [0.82, 'duck'], [1.1, 'duck'], [1.4, 'rest']], rec: [[0, 'rest'], [0.14, 'pant'], [0.34, 'pant'], [0.52, 'gasp'], [0.68, 'pant'], [0.8, 'rest']] },
  spikes: { cast: [[0, 'rest'], [0.16, 'back'], [0.2, 'back'], [0.32, 'arch'], [1.3, 'arch'], [1.48, 'back'], [1.7, 'rest']] },
  brood: { wind: [[0, 'rest'], [0.15, 'gulp'], [0.35, 'swell'], [0.5, 'gulp'], [0.68, 'swell'], [0.9, 'rest']] },
  burrow: { rec: [[0, 'up'], [0.1, 'up'], [0.28, 'pant'], [0.44, 'pant'], [0.6, 'gasp'], [0.76, 'pant'], [0.9, 'rest']] },
  ring: { shot: [[-0.3, 'gulp'], [-0.1, 'gulp'], [0, 'spit'], [0.12, 'spit'], [0.25, 'gulp']], first: 0.45, gap: 0.55 },
  down: [[0, 'rest'], [0.1, 'reel'], [0.18, 'reel'], [0.32, 'flop'], [0.4, 'flop2'], [0.48, 'flop'], [0.9, 'flop'], [1.2, 'flop2'], [1.6, 'flop'], [1.95, 'flop'], [2.2, 'heave'], [2.32, 'heave'], [2.5, 'rest']],
};
const WORM_DIG = { down: BOSSES.worm.moves.burrow.sink, deep: 165, bulge: 0.4, out: 0.09, hole: 0.5 };   // 鑽下去幾秒沉完、沉幾格；鑽出來前幾秒土開始鼓、幾秒前頭頂先冒出來；舊的洞幾秒塌掉
const wLerp = (a, b, k) => (Array.isArray(a) ? a.map((v, i) => wLerp(v, b[i], k)) : a + (b - a) * k), wEase = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const wormMix = (A, B, k) => { const o = {}; for (const q in A) o[q] = wLerp(A[q], B[q], k); return o; };
const wormAt = (L, t) => { let i = 0; while (i + 1 < L.length && L[i + 1][0] <= t) i++; const A = WORM_POSE[L[i][1]], N = L[i + 1]; return N && t > L[i][0] ? wormMix(A, WORM_POSE[N[1]], wEase((t - L[i][0]) / (N[0] - L[i][0]))) : wormMix(A, A, 0); };
// 牠現在的樣子：只看快照裡有的（位置、面向、b.m、stun），隊友那邊算得一樣；轉身、換招之間補順
const Worm = {
  id: null, t: 0, a: 0, ah: 0, key: '', from: null, pose: null, t0: 0, dig: null, x: 0, y: 0, go: 0, top: 157, spots: [], land: false,
  turn(a, to, k) { const d = mod(to - a + Math.PI, TAU) - Math.PI; return a + clamp(d, -k, k); },
  step(b, v) {
    const dt = W.t - this.t, m = b.m; if (this.id !== b.id || dt < 0 || dt > 1) Object.assign(this, { id: b.id, a: b.a, ah: b.a, key: '', from: null, pose: null, dig: null, x: v.x, y: v.y, go: 0, sp: 0 }); if (dt === 0 && this.pose) return; this.t = W.t;
    const far = Math.hypot(v.x - this.x, v.y - this.y), d = clamp(dt, 0, 0.1); if (far < 60 && d > 0) { this.go += far; this.sp = lerp(this.sp || 0, far / d, 0.2); }
    const under = m && m.id === 'burrow' && m.st === 'under', key = b.stun > 0 ? 'down' : m ? m.id + m.st : 'free'; if (under && !(this.dig && this.dig.on)) this.dig = { x: this.x, y: this.y, a: this.a, t: W.t - m.t, on: 1 }; if (!under && this.dig) this.dig.on = 0;
    this.x = v.x; this.y = v.y; if (b.stun > 0) { const c = Math.cos(b.a) < 0 ? Math.PI - 0.35 : 0.35; this.a = this.turn(this.a, c, d * 9); }   // 倒下一律往左前或右前摔，才看得到頭
    else { this.a = this.turn(this.a, b.a, d * 9); this.ah = this.turn(this.ah, this.a, d * (this.sp > 40 ? 3.5 : 1.5)); }
    if (key !== this.key) { this.from = this.pose && !under && key !== 'burrowrec' ? this.pose : null; this.key = key; this.t0 = W.t; }
    const P = this.target(b, v), k = this.from ? wEase((W.t - this.t0) / 0.14) : 1; this.pose = k < 1 ? Object.assign(wormMix(Object.assign({}, P, { tail: 0 }), Object.assign({}, this.from, { tail: 0 }), 1 - k), { tail: P.tail }) : P;
  },
  target(b, v) {
    const m = b.m, t = m ? m.t : 0, fall = BossDaze.fallT(b), wave = (P, k, w) => { P.body.forEach((q, i) => { q[2] += k * Math.max(0, Math.sin(w - i * 1.1)); }); return P; }; let P;
    if (fall >= 0) { P = wormAt(WORM_ACT.down, fall); P.spin = fall > 2.15 && fall < 2.4 ? Math.sin(fall * 42) * 0.35 : 0; return P; }
    if (m && m.id === 'burrow') { if (m.st === 'under') return Object.assign(wormAt([[0, 'up']], 0), { sink: t > 1.15 - WORM_DIG.out ? lerp(125, 45, (t - 1.15 + WORM_DIG.out) / WORM_DIG.out) : 400 }); P = wormAt(WORM_ACT.burrow.rec, t); P.sink = t < 0.05 ? lerp(45, 0, t / 0.05) : 0; return P; }
    if (m && m.id === 'ring') { this.ringT = W.t; const R = WORM_ACT.ring, n = b.phase >= 2 ? 3 : 2, i = clamp(Math.round((t - R.first) / R.gap), 0, n - 1), q = t - R.first - i * R.gap; P = wormAt(R.shot, q); return q < -0.3 ? wormMix(WORM_POSE.rest, WORM_POSE.gulp, wEase(t / 0.15)) : q > 0.25 && i === n - 1 ? wormMix(WORM_POSE.gulp, WORM_POSE.rest, wEase((q - 0.25) / 0.2)) : P; }
    const L = m && WORM_ACT[m.id] && WORM_ACT[m.id][m.st];
    if (L) { P = wormAt(L, t); if (m.id === 'spikes' && P.dive > 0.9) { P = wormMix(P, WORM_POSE.archUp, 0.5 + 0.5 * Math.sin(t * 22)); wave(P, 5, t * 16); } if (m.id === 'brood') wave(P, 11, 20 - t * 18); if (m.id === 'slam' && m.st !== 'rec') { const go = clamp((t - 0.8) / 0.24, 0, 1); P.tail = t; P.spin = -0.5 * wEase(t / 0.6) * (1 - go) + go * TAU; if (t > 1.05) P.spin = 0; } return P; }
    // 平常：呼吸、慢慢左右擺；走的時候身體往前探、一路犁土。第三段：嘴一直張著、擺得快
    const mv = clamp((this.sp - 30) / 60, 0, 1), f = b.phase > 2 ? 1.7 : 1; P = wormMix(WORM_POSE.rest, WORM_POSE.walk, mv); const br = Math.sin(W.t * 2.4 * f), sn = Math.sin(this.go / 26);
    P.body.forEach((q, i) => { q[1] += br * i * 0.5 + mv * sn * i * 0.9; q[0] += mv * Math.cos(this.go / 26) * i * 0.8; }); P.head[1] += br * 3 + mv * sn * 5; P.head[0] += mv * Math.cos(this.go / 26) * 4; P.head[4] = b.phase > 2 ? 0.8 + 0.2 * Math.sin(W.t * 9) : 0.4 + 0.25 * Math.sin(W.t * 3.1); P.hump += mv * 6 * Math.sin(this.go / 26 + 2); P.spin = 0.16 * Math.sin(W.t * 1.3 * f) * (1 - mv); return P;
  },
};
// 尾巴：從身體後面的土裡竄出來、舉高（0～0.72 秒），0.8 拍到地上甩一整圈（紅圈 1.0 炸），1.1 起縮回土裡。回傳 [離中心 x, y（地面）, 高, 半徑]，單位格
function wormTail(b, t, a) {
  const c = W.tele.find(c => c.r > 150); if (c) Worm.reach = c.r * 0.86 * CFG.VIEW.worldPx; const reach = Worm.reach || 138, out = wEase(t / 0.45), hit = wEase((t - 0.74) / 0.08), go = clamp((t - 0.8) / 0.24, 0, 1), rel = wEase((t - 1.12) / 0.34), th = a + Math.PI - 0.9 * wEase(t / 0.6) + go * TAU * 1.05, L = [];
  for (let i = 0; i < 14; i++) { const u = 1 - Math.pow(1 - i / 13, 1.45), up = Math.sin(u * 1.9) * 78 * out + 8 * Math.sin(t * 20) * u * (1 - hit), d0 = 34 + 46 * Math.sin(u * 2.6), d1 = lerp(34, reach, u), d = lerp(d0, d1, hit) * (1 - rel * 0.75 * u), q = th - u * u * 0.9 * hit * (1 - go * 0.55), h = lerp(up - (1 - out) * 50, 9 + 5 * Math.sin(u * 3), hit) - rel * 46 - (i ? 0 : 14); L.push([Math.cos(q) * d, Math.sin(q) * d, h, lerp(23, 5, u)]); }
  return L;
}
const wormHumpFirst = () => Math.sin(Worm.ah) >= 0;   // 後面那段背在身體後面（先畫）還是前面
// 一節怎麼畫：畫面上的角度、肚子朝哪（肚子朝 be）
function wormNode(p, t, be, R, i, h) {
  const T = CFG.VIEW.tilt, ang = Math.atan2(t[1] * T - t[2], t[0]), pr = [-Math.sin(ang), Math.cos(ang)], bp = be[0] * pr[0] + wDot(be, WORM_V.E) * pr[1], bv = wDot(be, WORM_V.V);
  return { p, h, R: Math.max(4, Math.round(R / 2) * 2), ang: mod(Math.round(ang / TAU * 24), 24), bel: mod(Math.round(Math.atan2(bv, bp) / TAU * 8) * 2, 16), i: i % 2, lo: clamp(Math.round((40 - h) / 22), 0, 2) };
}
const wormTailNode = (p, t, R, i) => { const n = wormNode(p, t, [0, 0, -1], R, i, 30); n.R = Math.max(5, Math.round(R / 4) * 4); n.bel = Math.round(n.bel / 4) * 4 % 16; return n; };
// 畫一層（已經 upright 過）。back：影子、洞後半圈的土；hump：後面露出來的背；body：身體、頭、尾巴；front：洞前半圈的土；over：彎到土前面的那幾節再蓋回來
function drawWorm(ctx, b, layer) {
  const v = viewPos(b), G = 1 / CFG.VIEW.worldPx, T = CFG.VIEW.tilt; Worm.step(b, v);
  const S = Worm.pose, dig = Worm.dig, dg = dig ? W.t - dig.t : 9, fl = (b.flash > 0 || UltFx.white(b)), p3 = b.phase > 2, sway = BossDaze.sway(b)[0] * 1.8, a = Worm.a + (S.spin || 0), ca = Math.cos(a), sa = Math.sin(a), sunk = S.sink > 60;
  const O = { x: v.x, y: v.y, ca, sa, S }, at = (o, f, h, l = 0) => [o.x + (f * o.ca - l * o.sa + sway * Math.max(0, h) / 95) * G, o.y + ((f * o.sa + l * o.ca) * T - h) * G];
  if (layer === 'hump' || layer === 'humpFront' || layer === 'humpBack') {
    const H = -6 + S.hump - (b.under ? 60 : 0) - (S.tail != null && S.tail ? 60 : 0) - S.sink * 0.3; if (H < -26) return; const o = Object.assign({}, O, { ca: Math.cos(Worm.ah), sa: Math.sin(Worm.ah) }), c = [-78, 0];
    if (layer !== 'hump') return void blit(ctx, wormMound(26, layer === 'humpFront' ? 1 : 0), ...at(o, c[0], layer === 'humpFront' ? -1 : 0));
    const L = wormSpline(WORM_BODY.hump.map(([f, h, R]) => [f, h + H + 6, R]), 6); return void wormBuried(ctx, wormChain(L, o), n => at(o, n.f, n.h), o, p3, fl, 0, at(o, c[0], 0)[1] + 4 * G);
  }
  // 鑽下去：身體留在原地沉下去（規則上牠已經在地下了），土再慢慢塌
  if (b.under && dig && dg < WORM_DIG.hole + 0.3) {
    const o = Object.assign({}, O, { x: dig.x, y: dig.y, ca: Math.cos(dig.a), sa: Math.sin(dig.a) }), k = dg / WORM_DIG.down, R = Math.round(38 * (1 - clamp((dg - WORM_DIG.down) / (WORM_DIG.hole + 0.3 - WORM_DIG.down), 0, 1) * 0.6) / 4) * 4;
    if (layer === 'back' || layer === 'front') blit(ctx, wormMound(R, layer === 'front' ? 1 : 0), ...at(o, -6, layer === 'front' ? -1 : 0));
    if (layer === 'body' && k < 1) wormBody(ctx, Object.assign(wormMix(WORM_POSE.rest, WORM_POSE.gulp, wEase(k * 3)), { sink: WORM_DIG.deep * k * k }), o, at, b, p3, fl);
    if (layer === 'front' && k < 1 && Math.random() < 0.5) Feel.puff(o.x, o.y, 3, 40);
  }
  if (b.under) {   // 快鑽出來：土先鼓起來
    const left = 1.15 - (b.m ? b.m.t : 0); if (left > WORM_DIG.bulge) return; const R = Math.round(lerp(38, 16, left / WORM_DIG.bulge) / 4) * 4; if (layer === 'back' || layer === 'front') blit(ctx, wormMound(R, layer === 'front' ? 1 : 0), ...at(O, -4, layer === 'front' ? -1 : 0)); if (layer === 'front' && Math.random() < 0.6) Feel.puff(v.x, v.y, 3, R * 1.2);
    if (layer !== 'body' || sunk && left > WORM_DIG.out) return;
  }
  const f0 = S.body[0][0], [hf, hh, HR] = S.head, digAt = S.dive > 0.4 ? [hf - 2, Math.round((14 + 14 * S.dive) / 4) * 4] : null, deep = digAt && sa < -0.2;
  if (layer === 'back') {
    const shade = (f, h, R) => { const [x, y] = at(O, f, 0), k = clamp(1.1 - h / 260, 0.6, 1); pxShadow(ctx, x, y + R * 0.2, R * 1.05 * G * k, R * 0.62 * G * k); }; if (!sunk) { shade(hf, hh, HR); shade(S.body[3][0], S.body[3][1], S.body[3][2]); }
    for (const [x, y, h, R] of S.tail ? wormTail(b, S.tail, Worm.a) : []) if (h > -R * 0.5) pxShadow(ctx, v.x + x * G, v.y + (y * T + 4) * G, R * 1.1 * G, R * 0.7 * G);
    blit(ctx, wormMound(38, 0), ...at(O, f0, 0)); if (digAt) { blit(ctx, wormMound(digAt[1], 0), ...at(O, digAt[0], 0)); if (deep) blit(ctx, wormMound(digAt[1], 1), ...at(O, digAt[0], -1)); } return;
  }
  if (layer === 'front') { blit(ctx, wormMound(38, 1), ...at(O, f0, -1)); return; }
  if (layer === 'over') { if (sa > 0.15 && hh < 60) wormBody(ctx, S, O, at, b, p3, fl, n => (n.f - f0) * sa * T > 14); if (digAt && !deep) blit(ctx, wormMound(digAt[1], 1), ...at(O, digAt[0], -1)); return; }
  // 尾巴在身體後面的先畫、前面的後畫
  const Q = S.tail ? wormTail(b, S.tail, Worm.a) : [], tail = Q.map((q, i) => { const A = Q[Math.max(0, i - 1)], B = Q[Math.min(Q.length - 1, i + 1)], t = wNorm([B[0] - A[0], B[1] - A[1], B[2] - A[2]]); return Object.assign(wormTailNode([v.x + q[0] * G, v.y + (q[1] * T - q[2]) * G], t, q[3], i), { gy: q[1], h: q[2] }); }), put = L => { for (const n of L) wormPut(ctx, n, n.p, v.y + n.gy * T * G, p3, fl); };
  put(tail.filter(n => n.gy < 0).sort((p, q) => p.gy - q.gy)); wormBody(ctx, S, O, at, b, p3, fl); put(tail.filter(n => n.gy >= 0).sort((p, q) => p.gy - q.gy));
}
// 一節，插在地裡的部分切掉（gy：牠正下方地面在畫面上多高）
function wormPut(ctx, n, p, gy, p3, fl, rev) {
  if (n.h < -n.R) return; const s = wormRing(n.ang, n.bel, n.R, n.i, p3, fl, n.lo, rev), G = 1 / CFG.VIEW.worldPx; if (n.h > n.R * 0.75) return void blit(ctx, s, ...p);
  const w = n.R * 1.2 * G; ctx.save(); ctx.beginPath(); ctx.rect(p[0] - 90, gy - 400, 180, 400); ctx.ellipse(p[0], gy, w, w * CFG.VIEW.tilt * 0.8, 0, 0, 7); ctx.clip(); blit(ctx, s, ...p); ctx.restore();
}
// 選哪張圖只看 16 個方向（位置照真的角度），圖才做得完
const wormChain = (P, o) => { const q = Math.round(Math.atan2(o.sa, o.ca) / TAU * 16) / 16 * TAU, ca = Math.cos(q), sa = Math.sin(q); return P.map(([f, h, R], i) => { const A = P[Math.max(0, i - 1)], B = P[Math.min(P.length - 1, i + 1)], tf = B[0] - A[0], th = B[1] - A[1], n = Math.hypot(tf, th) || 1; return Object.assign(wormNode(null, [ca * tf / n, sa * tf / n, th / n], [ca * th / n, sa * th / n, -tf / n], R, i, h), { f }); }); };
const wormBuried = (ctx, L, pos, o, p3, fl, rev, low = 1e9) => { for (const n of L) wormPut(ctx, n, pos(n), Math.min(low, o.y + n.f * o.sa * CFG.VIEW.tilt / CFG.VIEW.worldPx), p3, fl, rev); };
function wormBody(ctx, S, o, at, b, p3, fl, only) {
  const G = 1 / CFG.VIEW.worldPx, T = CFG.VIEW.tilt, L = wormChain(wormSpline(S.body, WORM_BODY.n).map(([f, h, R]) => [f, h - S.sink, R]), o), [hf, hh0, HR, pit, open] = S.head, hh = hh0 - S.sink, away = o.sa < -0.5, rev = o.sa < -0.3 && hh0 < 45, out = b.stun > 0, H = at(o, hf, hh), a16 = mod(Math.round(Math.atan2(o.sa, o.ca) / TAU * 16), 16);
  const pan = panting(b), P = Math.round(pit / 0.15) * 0.15, op = Math.round(open * 5) / 5, head = () => { if (hh < -HR * 0.8 || (only && !only({ f: hf }))) return; const s = wormMaw(a16, +P.toFixed(2), HR, op, b.phase, fl, out), gy = o.y + hf * o.sa * T * G; if (hh > HR * 0.75) blit(ctx, s, ...H); else { ctx.save(); ctx.beginPath(); ctx.rect(H[0] - 100, gy - 400, 200, 400); ctx.ellipse(H[0], gy, HR * 1.15 * G, HR * T * 0.85 * G, 0, 0, 7); ctx.clip(); blit(ctx, s, ...H); ctx.restore(); }
    if (pan >= 0 && !only) { const D = wormFace(a16, pit); GapFx.puff(ctx, pan, H[0] + D[0] * HR * 0.9 * G, H[1] + wDot(D, WORM_V.E) * HR * 0.9 * G, 1.6, o.ca < 0 ? -1 : 1); } };
  if (!only) { GapFx.head.set(b.id, [H[0], H[1] - (HR + 6) * G]); Worm.top = Math.max(60, (Math.max(hh, 20) + HR) * G); Worm.mouth = [(H[0] - o.x), (H[1] - o.y)]; Worm.spots = L.filter(n => n.h > 0).map(n => [at(o, n.f, 0), n.h]); }
  const M = only ? L.filter(only) : L, pos = n => at(o, n.f, n.h); if (rev) { head(); wormBuried(ctx, M.slice().reverse(), pos, o, p3, fl, 1); return; }
  if (away) { head(); if (M.length) M[M.length - 1].lo = -1; } wormBuried(ctx, M, pos, o, p3, fl); if (!away) head();
}
// 牠在地下拱過去的土（平貼在地上，還沒 upright）
function drawWormTrail(ctx, b) {
  const v = viewPos(b), r = b.r, last = wormTrail[0], at = i => wormTrail[Math.min(wormTrail.length - 1, i)] || v; if (!last || Math.hypot(last.x - v.x, last.y - v.y) > 6) { wormTrail.unshift({ x: v.x, y: v.y }); if (wormTrail.length > 60) wormTrail.pop(); }
  if (!b.under) { if (Worm.sp > 60 && Math.random() < 0.35) Feel.puff(v.x - Math.cos(Worm.a) * 40, v.y - Math.sin(Worm.a) * 40, 3, 26); return; }
  for (let i = 4; i >= 0; i--) { const q = at(i * 3), R1 = r * (0.95 - i * 0.12); pxFx(ctx, q.x, q.y, R1 + 4, R1 + 4, 'soil', (dx, dy) => { const d = rad(dx, dy) / R1, n = noise2(dx / 6 + 50, dy / 6 + 50 + i * 9, 3); return d > 0.75 + n * 0.3 ? 0 : (0.6 - 0.35 * d - 0.3 * dy / R1 + (n - 0.5) * 0.9) * (1 - i * 0.14); }, { k: 'wu' + i }); }
  for (let i = 0; i < 7; i++) { const u = mod(W.t * 1.8 + i * 0.37, 1), a = i * 2.4; bluntBit(ctx, v.x + Math.cos(a) * r * (0.4 + 0.45 * u), v.y + Math.sin(a) * r * (0.4 + 0.45 * u), Math.sin(Math.PI * u) * 16, u > 0.7 ? 1 : i % 3 ? 2 : 3, i % 2 ? '#8a6a46' : '#5a432c', 1, 1); } ctx.globalAlpha = 1; pxDots(ctx, v.x, v.y, r * 0.95 + Math.round(Math.sin(W.t * 12) * 2) * 2, 'heavy', 0.6, 6, 3, { k: 'wring' });
}
// 整隻：依序畫每一層；被牠擋到的玩家那塊變半透明、地上的紅圈疊回牠身上
function drawWormAll(ctx, b, v) {
  drawWormTrail(ctx, b); const M0 = ctx.getTransform(), m = b.m; ctx.save(); upright(ctx, v.x, v.y);
  if (b.phase > 2 && !b.under && !(b.stun > 0)) HardFx.rage(b, v, 1);
  const T = CFG.VIEW.tilt, G = 1 / CFG.VIEW.worldPx, rim = Notice.rim(b), hump = () => { drawWorm(ctx, b, 'humpBack'); const x = v.x - 78 * G * Math.cos(Worm.ah), y = v.y - 78 * G * T * Math.sin(Worm.ah); drawOutlined(ctx, 'boss2', { x, y }, WORM_BOX2, g => drawWorm(g, b, 'hump'), 1, rim); drawWorm(ctx, b, 'humpFront'); };
  const see = g => { g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; for (const p of W.players) if (!p.gone && !p.down && p.y < v.y && v.y - p.y < 260 && Math.abs(p.x - v.x) < 200) { const x = p.x, y = v.y + (p.y - v.y) * T - 22 * G; for (const k of [1, 0.78]) { g.globalAlpha = 0.45; g.beginPath(); g.ellipse(x, y, 30 * G * k, 36 * G * k, 0, 0, 7); g.fill(); } } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; };
  Worm.step(b, v); drawWorm(ctx, b, 'back'); const first = wormHumpFirst(); if (first) hump(); drawOutlined(ctx, 'boss', v, WORM_BOX, g => { drawWorm(g, b, 'body'); UniteFx.shell(g, b); }, 1, rim, see); drawWorm(ctx, b, 'front'); drawWorm(ctx, b, 'over'); if (!first) hump();
  ctx.restore(); for (const k of ['boss2', 'boss']) wormTele(ctx, M0, RIM.k[k], v);
  if (m && m.id === 'slam' && m.st !== 'rec') { const Q = wormTail(b, m.t, Worm.a); if (m.t < 0.4 && Math.random() < 0.5) Feel.puff(v.x + Q[0][0] * G, v.y + Q[0][1] * G, 3, 20); if (m.t > 0.76 && m.t < 1.1) { const q = Q[13]; for (let k = 0; k < 3; k++) Feel.puff(v.x + q[0] * G, v.y + q[1] * G, 5, 8 + k * 8); } if (m.t >= 0.98 && m.t < 1.03) for (const k of [0.6, 0.85, 1]) Feel.puff(v.x, v.y, 26, (Worm.reach || 138) * G * k); }
  if (m && m.id === 'spikes') { if (m.t > 0.28 && m.t < 0.36) Feel.puff(v.x + Math.cos(b.a) * 44, v.y + Math.sin(b.a) * 44, 10, 30); if (m.t > 0.2) for (const c of W.tele) if (c.r < 60 && c.dur - c.t < 0.22 && Math.random() < 0.5) Feel.puff(c.x, c.y, 3, 14); }
}
// 紅圈、預兆被牠擋到的地方：照牠的外形切一塊疊在上面，任何時候都看得到
function wormTele(ctx, M, S, v) {
  if (!S || S.on !== W.t || !(W.tele.length || W.enemies.some(e => e.st === 'wind'))) return; const k = RIM.mask || (RIM.mask = newCv(1, 1)), g = k.getContext('2d'), w = S.L.width, h = S.L.height; if (k.width !== w || k.height !== h) { k.width = w; k.height = h; }
  // 牠自己站在正中間的那圈（甩尾、鑽出來）疊淡一點，不然整隻變紅的
  const mine = c => Math.hypot(c.x - v.x, c.y - v.y) < 30, lay = (al, f) => { g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.setTransform(M.a, M.b, M.c, M.d, M.e - S.bx, M.f - S.by); f(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; g.drawImage(S.wh, 0, 0); g.globalCompositeOperation = 'source-over'; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = al; ctx.drawImage(k, S.bx, S.by); ctx.restore(); };
  const A = W.tele.filter(mine), B = W.tele.filter(c => !mine(c)), E = W.enemies.filter(e => e.st === 'wind'); if (A.length) lay(0.25, () => A.forEach(c => drawTele(g, c))); if (B.length || E.length) lay(0.8, () => { B.forEach(c => drawTele(g, c)); E.forEach(e => drawEnemyTelegraph(g, e, 0)); });
}
// 先做好的圖：十六個方向，每招從頭到尾會用到的節和頭（還沒開打時一幀做一張）
function wormWarm() {
  const L = [], seen = new Set(), add = (k, f) => { if (!seen.has(k)) { seen.add(k); L.push(f); } }, M = Object.values(WORM_ACT).flatMap(A => (Array.isArray(A) ? [A] : Object.values(A).filter(Array.isArray))).concat([[[0, 'rest'], [0.2, 'walk']]]);
  for (const ph of [1, 3, 2]) for (const Q of M) for (let i = 0; i + 1 < Q.length; i++) for (const u of [0, 0.35, 0.65]) { const S = wormAt(Q, lerp(Q[i][0], Q[i + 1][0], u)), [, h, R, pit, op] = S.head, P = +(Math.round(pit / 0.15) * 0.15).toFixed(2), O = Math.round(op * 5) / 5;
    for (let a = 0; a < 16; a++) { const o = { ca: Math.cos(a / 16 * TAU), sa: Math.sin(a / 16 * TAU) }, rev = o.sa < -0.3 && h < 45; add(['m', a, P, O, ph].join(), () => wormMaw(a, P, R, O, ph, false, Q === WORM_ACT.down)); if (ph !== 2) for (const n of wormChain(wormSpline(S.body, WORM_BODY.n), o)) add([n.ang, n.bel, n.R, n.i, ph, n.lo, rev].join(), () => wormRing(n.ang, n.bel, n.R, n.i, ph > 2, false, n.lo, rev)); } }
  for (const p3 of [false, true]) for (const z of [0, 0.7, -0.7]) for (let a = 0; a < 24; a++) for (const R of [22, 18, 14, 10, 6]) for (const i of [0, 1]) { const n = wormTailNode(null, wNorm([Math.cos(a / 24 * TAU), Math.sin(a / 24 * TAU), z]), R, i); add([n.ang, n.bel, n.R, n.i, p3 ? 3 : 1, n.lo, false].join(), () => wormRing(n.ang, n.bel, n.R, n.i, p3, false, n.lo, false)); }
  return L;
}
