// DECKSTRIKE · save.js：場外成長的存檔（自己電腦的瀏覽器）；規則在 meta.js
//   存的東西 { v 版本, souls 總共拿過多少魂（花掉的照變強幾級算，退掉重買不扣）, up: { hp, dmg, pot }, xp: { 角色: 經驗 }, multi 打完過多人的一局, win 通關過, slain 打倒過前幾隻王（蟲母 1、巨蟲 2、墓王 3；小屋牆上的戰利品）, top 開到第幾級數, grade 這次選第幾級數, pick: { 角色: { s2, relic, alt: { dash, trait, fin } } }, tb 第幾版的等級表, old: { 角色: 換等級表的時候幾級 }（那時候有的好處照舊有，meta.js gotAt） }
//   沒有、壞掉、認不得的都當全新的（不能讓遊戲開不了）；壞掉的那份另外留著
'use strict';

const SAVE_V = 1, SAVE_KEY = 'deckstrike.save';
const Save = {
  d: null, run: null,   // run：這局已經存了多少魂、有沒有結算過
  blank: () => ({ v: SAVE_V, souls: 0, up: { hp: 0, dmg: 0, pot: 0 }, xp: {}, multi: 0, win: 0, slain: 0, top: 0, grade: 0, pick: {}, tb: 2, old: {} }),
  // 一格一格撿認得的、夾在範圍內；整份看不懂回傳 null
  clean(o) {
    if (!o || typeof o !== 'object' || o.v !== SAVE_V) return null;
    const d = this.blank(), big = 1e7, sub = k => (o[k] && typeof o[k] === 'object' ? o[k] : {});
    d.souls = int(o.souls, 0, big); d.multi = o.multi ? 1 : 0; d.win = o.win ? 1 : 0; d.slain = int(o.slain, 0, CFG.FLOORS.length); d.top = int(o.top, 0, META.grades); d.grade = int(o.grade, 0, d.top);
    for (const k in d.up) d.up[k] = int(sub('up')[k], 0, META.up[k].max);
    if (this.spent(d) > d.souls) for (const k in d.up) d.up[k] = 0;   // 花的比拿的多：全退
    for (const c of CHAR_IDS) { const x = int(sub('xp')[c], 0, big), q = sub('pick')[c]; if (x) d.xp[c] = x; if (q && typeof q === 'object') d.pick[c] = { s2: q.s2 ? 1 : 0, relic: RELIC_IDS.includes(q.relic) ? q.relic : '', alt: Object.fromEntries(ALT_KINDS.map(k => [k, q.alt && q.alt[k] ? 1 : 0])) }; const w = o.tb === 2 ? int(sub('old')[c], 0, 9) : x ? Math.min(9, lvOf(x)) : 0; if (w > 1) d.old[c] = w; }
    return d;
  },
  parse(s) { try { return this.clean(JSON.parse(s)); } catch (e) { return null; } },
  load() {
    let s = null; try { s = localStorage.getItem(SAVE_KEY); } catch (e) { }
    this.d = s ? this.parse(s) : null;
    if (!this.d) { if (s) try { localStorage.setItem(SAVE_KEY + '.bad', s); } catch (e) { } this.d = this.blank(); }
  },
  put() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.d)); } catch (e) { } },
  // ---------- 變強 ----------
  spent: d => META.cost * Object.values(d.up).reduce((a, b) => a + b, 0),
  left() { return this.d.souls - this.spent(this.d); },
  buy(k) { const U = this.d.up; if (!META.up[k] || U[k] >= META.up[k].max || this.left() < META.cost) return false; U[k]++; this.put(); return true; },
  sell(k) { const U = this.d.up; if (!U[k]) return false; U[k]--; this.put(); return true; },   // 退一級、還魂
  refund() { for (const k in this.d.up) this.d.up[k] = 0; this.put(); },
  // ---------- 解鎖、開局 ----------
  lv(ch) { return lvOf(this.d.xp[ch]); },
  relics() { return lockedRelics().filter(id => (id === 'joint' ? this.d.multi : id === 'light' ? this.d.win : CHAR_IDS.some(c => CHAR_META[c].relic === id && this.lv(c) >= META.at.unlock))); },
  meta(ch) { const d = this.d; return cleanMeta(Object.assign({}, d.up, d.pick[ch], { lv: this.lv(ch), old: d.old[ch], relics: this.relics(), top: d.top })); },
  start2(ch, on) { const q = this.d.pick[ch] = Object.assign({ s2: 0, relic: '' }, this.d.pick[ch]); if (this.lv(ch) < META.at.start2) return false; q.s2 = on ? 1 : 0; this.put(); return true; },   // 用第幾種開局
  alt(ch, k, on) { const q = this.d.pick[ch] = Object.assign({ s2: 0, relic: '' }, this.d.pick[ch]); if (!ALT_KINDS.includes(k) || this.lv(ch) < META.at[k]) return false; q.alt = Object.assign({}, q.alt, { [k]: on ? 1 : 0 }); this.put(); return true; },   // 換新打法／換回原本的
  carry(ch, id) {   // 帶一個遺物／放回去
    const q = Object.assign({ s2: 0, relic: '' }, this.d.pick[ch]); if (q.relic === id) q.relic = ''; else if (this.canCarry(ch, id)) q.relic = id; else return false;
    this.d.pick[ch] = q; this.put(); return true;
  },
  has(id) { return !RELICS[id].lock || this.relics().includes(id); },
  canCarry(ch, id) { return this.lv(ch) >= META.at.relic && !RELICS[id].king && this.has(id); },
  setGrade(n) { this.d.grade = int(n, 0, META.grades); this.put(); },
  look() { return { up: this.d.up, relics: this.relics(), slain: this.d.slain, lv: Object.values(this.d.xp).reduce((a, x) => a + lvOf(x) - 1, 0) }; },   // 房主的小屋長怎樣（畫面用）
  // ---------- 一局裡 ----------
  begin() { this.run = { got: 0, end: 0 }; },
  // Run 有改就來對：多出來的魂馬上存；結束了記多人、通關、開下一級數。回傳這次多了什麼（結算畫面用）
  sync(me, over) {
    const R0 = this.run, ch = Run.chars[me]; if (!R0 || !ch || Run.train || Run.hut) return;
    const v = Run.souls - R0.got, d = this.d;
    if (v > 0) { R0.lv0 = R0.lv0 || this.lv(ch); R0.rel0 = R0.rel0 || this.relics(); R0.got = Run.souls; d.souls += v; d.xp[ch] = (d.xp[ch] || 0) + v; d.slain = Math.max(d.slain, Run.slain || 0); this.put(); }
    if (over && !R0.end) {
      R0.lv0 = R0.lv0 || this.lv(ch); R0.rel0 = R0.rel0 || this.relics(); R0.end = 1; if (Run.order.length > 1) d.multi = 1; if (over.win) { d.win = 1; R0.top = d.top; d.top = Math.max(d.top, Math.min(META.grades, (Run.grade || 0) + 1)); }
      this.put();
    }
  },
  // 結算：{ ch, got 這局幾魂, xp0／xp1 這局前後的經驗, from／to 角色從幾級到幾級, relics 新解鎖的遺物, top 新開的級數（沒有＝0） }
  summary(me) { const R0 = this.run, ch = Run.chars[me]; if (!R0 || !ch) return null; const xp1 = this.d.xp[ch] || 0; return { ch, got: R0.got, xp0: xp1 - R0.got, xp1, from: R0.lv0 || this.lv(ch), to: this.lv(ch), relics: this.relics().filter(id => !(R0.rel0 || []).includes(id)), top: R0.top != null && this.d.top > R0.top ? this.d.top : 0 }; },
  // ---------- 備份碼：DS1-內容-檢查碼 ----------
  sum: s => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h.toString(36); },
  code() { const s = btoa(JSON.stringify(this.d)); return `DS${SAVE_V}-${s}-${this.sum(s)}`; },
  read(code) { const m = /^DS\d+-([A-Za-z0-9+/=]+)-([a-z0-9]+)$/.exec(String(code).replace(/\s/g, '')); if (!m || this.sum(m[1]) !== m[2]) return null; try { return this.parse(atob(m[1])); } catch (e) { return null; } },   // 看懂了回傳那份，看不懂 null
  restore(code) { const d = this.read(code); if (!d) return false; this.d = d; this.put(); return true; },
};
