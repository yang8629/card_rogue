// 機關盡出 · sfx.js：音效（WebAudio 現場合成，不用音檔）；M 靜音
//   SFX_TABLE：特效事件 → 怎麼發聲（type 波形、f 起始頻率、f2 結束頻率、d 長度、v 音量、noise 雜音）
'use strict';

const SFX_TABLE = {
  hit: { type: 'square', f: 320, f2: 140, d: 0.06, v: 0.05 },
  heavy: { type: 'sawtooth', f: 180, f2: 60, d: 0.16, v: 0.09, noise: 0.08 },
  hurt: { type: 'sawtooth', f: 260, f2: 90, d: 0.2, v: 0.1 },
  die: { type: 'triangle', f: 500, f2: 120, d: 0.12, v: 0.05 },
  boom: { noise: 0.16, d: 0.35, f: 120, f2: 40, type: 'sine', v: 0.12 },
  guardbreak: { type: 'square', f: 900, f2: 1400, d: 0.15, v: 0.06 },
  roar: { type: 'sawtooth', f: 110, f2: 70, d: 0.45, v: 0.1, noise: 0.05 },
  bossin: { type: 'sawtooth', f: 70, f2: 45, d: 1.2, v: 0.14, noise: 0.06 },
  phase: { type: 'sawtooth', f: 140, f2: 60, d: 0.8, v: 0.12 },
  allout: { type: 'square', f: 200, f2: 1200, d: 0.6, v: 0.1, noise: 0.1 },
  down: { type: 'triangle', f: 400, f2: 100, d: 0.5, v: 0.1 },
  revive: { type: 'triangle', f: 300, f2: 900, d: 0.35, v: 0.08 },
  win: { type: 'triangle', f: 520, f2: 1040, d: 0.8, v: 0.1 },
  ui: { type: 'triangle', f: 700, f2: 900, d: 0.05, v: 0.04 },
  drone: { type: 'square', f: 900, f2: 500, d: 0.07, v: 0.035 },
};
// Fx 事件代號 → 用哪個聲音
const SFX_EVENT = {
  num: ev => (ev.big ? 'heavy' : 'hit'), hurt: 'hurt', die: 'die', eboom: 'boom', pop: 'boom', detonate: 'boom', thud: 'boom', dig: 'boom',
  guardbreak: 'guardbreak', roar: 'roar', bossin: 'bossin', phase: 'phase', allout: 'allout', down: 'down', revive: 'revive',
  bossdie: 'win', factory: 'ui', leaveFactory: 'ui', drone: 'drone', dlaunch: 'drone',
};

const Sfx = {
  ctx: null, mute: false, last: {},
  init() {
    const wake = () => { if (!this.ctx) try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); };
    addEventListener('pointerdown', wake); addEventListener('keydown', wake);
    addEventListener('keydown', e => { if (e.key.toLowerCase() === 'm' && !(e.target && e.target.tagName === 'INPUT')) this.mute = !this.mute; });
  },
  event(ev) {
    const k = SFX_EVENT[ev.k];
    if (k) this.play(typeof k === 'function' ? k(ev) : k);
  },
  play(name) {
    const S = SFX_TABLE[name], c = this.ctx;
    if (!S || !c || this.mute || c.state !== 'running') return;
    const now = c.currentTime;
    if (this.last[name] && now - this.last[name] < 0.045) return;   // 同一個聲音太密就跳過
    this.last[name] = now;
    const g = c.createGain(); g.connect(c.destination);
    g.gain.setValueAtTime(S.v, now); g.gain.exponentialRampToValueAtTime(0.0001, now + S.d);
    if (S.type) {
      const o = c.createOscillator(); o.type = S.type;
      o.frequency.setValueAtTime(S.f, now); o.frequency.exponentialRampToValueAtTime(Math.max(20, S.f2), now + S.d);
      o.connect(g); o.start(now); o.stop(now + S.d + 0.02);
    }
    if (S.noise) {
      const n = Math.floor(c.sampleRate * S.d), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const src = c.createBufferSource(), ng = c.createGain(); src.buffer = buf; ng.gain.value = S.noise / S.v; src.connect(ng); ng.connect(g); src.start(now);
    }
  },
};
