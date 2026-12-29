// DECKSTRIKE · input.js：鍵盤、滑鼠
'use strict';

const Input = {
  keys: {}, mx: 0, my: 0, lmb: false, lmbQ: false, rmbQ: false, dashQ: false, useQ: false, tabQ: false, escQ: false, mapQ: false, potQ: false, ultQ: false, powQ: false,
  init(canvas) {
    addEventListener('keydown', e => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      const k = e.key.toLowerCase();
      this.keys[k] = true;
      if (k === ' ' || k === 'shift') { this.dashQ = true; e.preventDefault(); }
      // E：用房間中間的東西；Tab：牌組面板（不要讓瀏覽器切換焦點）；Esc：關面板
      if (k === 'e' && !e.repeat) this.useQ = true;
      if (k === 'm' && !e.repeat) this.mapQ = true;
      if (k === 'q' && !e.repeat) this.potQ = true;
      if (k === 'r' && !e.repeat) this.ultQ = true;   // 專屬大招（三選一開著時 R 是重抽，localControl 會吃掉）
      if (k === 'f' && !e.repeat) this.powQ = true;   // 王的力量
      if (k === 'tab') { if (!e.repeat) this.tabQ = true; e.preventDefault(); }
      if (k === 'escape') this.escQ = true;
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
  clear() { this.dashQ = false; this.rmbQ = false; this.lmbQ = false; this.useQ = false; this.tabQ = false; this.escQ = false; this.mapQ = false; this.potQ = false; this.ultQ = false; this.powQ = false; },
};
