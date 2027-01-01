// DECKSTRIKE · sfx.js：音效（WebAudio 現場合成，不用音檔）；開關在設定畫面（ui.js 的 SETTINGS），會記住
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
  down: { type: 'triangle', f: 400, f2: 100, d: 0.5, v: 0.1 },
  revive: { type: 'triangle', f: 300, f2: 900, d: 0.35, v: 0.08 },
  win: { type: 'triangle', f: 520, f2: 1040, d: 0.8, v: 0.1 },
  ui: { type: 'triangle', f: 700, f2: 900, d: 0.05, v: 0.04 },
  chain: { type: 'triangle', f: 620, f2: 820, d: 0.06, v: 0.04 },
  chargeTick: { type: 'triangle', f: 520, f2: 780, d: 0.08, v: 0.05 },
  chainGo: { type: 'sawtooth', f: 240, f2: 90, d: 0.25, v: 0.1, noise: 0.06 },
};
// Fx 事件代號 → 用哪個聲音
const SFX_EVENT = {
  num: ev => (ev.big ? 'heavy' : 'hit'), hurt: 'hurt', die: 'die', eboom: 'boom', pop: 'boom', detonate: 'boom', thud: 'boom', dig: 'boom',
  guardbreak: 'guardbreak', interrupt: 'guardbreak', wallslam: 'guardbreak', quake: 'boom', equake: 'boom', echain: 'heavy', espray: 'boom', scream: 'roar', bossdown: 'boom', roar: 'roar', bossin: 'bossin', phase: 'phase', down: 'down', revive: 'revive',
  lampon: 'chain', lampoff: 'ui', darkhit: 'boom', darkstop: 'guardbreak', crossfire: 'boom', webtear: 'hit', webcut: 'heavy', websnap: 'guardbreak', webpop: 'die', qstab: 'heavy', bossdie: 'win', enter: 'ui', clear: 'revive', travel: 'ui', crack: 'guardbreak', repair: 'revive', heal: '', counter: 'guardbreak', block: 'hit',
  // 連擊只有自己聽得到（房主的會轉給隊友）
  chain: ev => (ev.s === Net.mySlot ? 'chain' : ''), nock: ev => (ev.s === Net.mySlot ? 'chain' : ''), chainGo: ev => (ev.s === Net.mySlot ? 'chainGo' : ''),
};

const Sfx = {
  ctx: null, mute: false, last: {},
  init() {
    const wake = () => { if (!this.ctx) try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); };
    addEventListener('pointerdown', wake); addEventListener('keydown', wake);
    try { this.mute = localStorage.getItem('deckstrike.mute') === '1'; } catch (e) { }
  },
  setMute(v) {
    this.mute = !!v;
    try { localStorage.setItem('deckstrike.mute', v ? '1' : '0'); } catch (e) { }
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
