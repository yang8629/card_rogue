// DECKSTRIKE · ult_fx.js：專屬大招的畫面（規則 ult.js）。現在只有多人的定格：被打中的怪畫在原地 CFG.ULT.stop 秒、發白，再 back 秒補回真的位置
//   只改畫在哪（render.js 的 eased、viewPos 問 at）：位置、出招、紅色預兆、隊友、子彈照常走；出招判定用沒定住的位置（main.js 的 W.viewPos）。單人是整個世界停（main.js）
'use strict';

const UltFx = {
  held: new Map(),   // 怪的畫面代號（viewKey）→ { x, y, t 過了幾秒 }
  reset() { this.held.clear(); },
  // 已經定住的不加長（兩個人同時放）
  add(ev) { if (ev.k === 'ultstop' && Net.active()) for (const id of ev.ids || []) { const e = enemyById(id), k = e && viewKey(e); if (e && !this.held.has(k)) { const v = viewPos(e); this.held.set(k, { x: v.x, y: v.y, t: 0 }); } } },
  update(dt) { const K = CFG.ULT; for (const [k, h] of this.held) if ((h.t += dt) >= K.stop + K.back) this.held.delete(k); },
  at(key, v) {
    const h = this.held.get(key), K = CFG.ULT; if (!h) return v;
    const k = clamp((h.t - K.stop) / K.back, 0, 1); return { x: h.x + (v.x - h.x) * k, y: h.y + (v.y - h.y) * k, sp: v.sp };
  },
  white(e) { const h = this.held.get(viewKey(e)); return !!h && h.t < CFG.ULT.stop; },
};
