// 機關盡出 · input.js：鍵盤、滑鼠
'use strict';

const Input = {
  keys: {}, mx: 0, my: 0, lmb: false, lmbQ: false, ovQ: null, rmbQ: false, dashQ: false,
  init(canvas) {
    addEventListener('keydown', e => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      const k = e.key.toLowerCase();
      this.keys[k] = true;
      if (k === ' ' || k === 'shift') { this.dashQ = true; e.preventDefault(); }
      const ov = { q: 'lmb', e: 'rmb', r: 'dash' }[k];   // 超載：Q 左鍵線、E 右鍵線、R 衝刺線
      if (ov && !e.repeat) this.ovQ = ov;
    });
    addEventListener('keyup', e => { this.keys[e.key.toLowerCase()] = false; });
    addEventListener('blur', () => { this.keys = {}; this.lmb = false; });
    canvas.addEventListener('mousemove', e => { this.mx = e.clientX; this.my = e.clientY; });
    canvas.addEventListener('mousedown', e => {
      this.mx = e.clientX; this.my = e.clientY;
      if (e.button === 0) { this.lmb = true; this.lmbQ = true; }
      if (e.button === 2) this.rmbQ = true;
    });
    addEventListener('mouseup', e => { if (e.button === 0) this.lmb = false; });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
  },
  move() {
    const k = this.keys;
    return { mx: (k.d || k.arrowright ? 1 : 0) - (k.a || k.arrowleft ? 1 : 0), my: (k.s || k.arrowdown ? 1 : 0) - (k.w || k.arrowup ? 1 : 0) };
  },
  take(name) { const v = this[name]; this[name] = false; return v; },
  clear() { this.dashQ = false; this.rmbQ = false; this.lmbQ = false; this.ovQ = null; },
};
