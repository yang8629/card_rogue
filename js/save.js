// DECKSTRIKE · save.js：場外成長的存檔（自己電腦的瀏覽器）；規則在 meta.js
//   存的東西 { v 版本, souls 總共拿過多少魂（花掉的照變強幾級算，退掉重買不扣）, up: { hp, dmg, pot }, xp: { 角色: 經驗 }, multi 打完過多人的一局, win 通關過, beat 打倒過哪幾隻王各幾次（小屋牆上的戰利品、第 1 層會遇到誰）, power 帶哪隻王的力量（沒帶＝空的）, top 開到第幾級數, grade 這次選第幾級數, pick: { 角色: { s2, relic, alt: { dash, trait, fin } } }, task 地窖的任務做到幾次 { id: 幾次 }、buy 花魂直接掀的 [id]、off 蓋回去的 [id]、saw 掀開以後進地窖看過的 [id]、qn 哪些角色打倒過蟲母、lose 輸給每隻王幾次、ck 有地窖以後的存檔（cellar.js）, tb 第幾版的等級表, old: { 角色: 換等級表的時候幾級 }（那時候有的好處照舊有，meta.js gotAt） }
//   ck 沒有＝有地窖以前的存檔：以前解鎖的遺物（角色 3 級、合葬、輕裝）留著，打倒過的王直接給牠那格
//   沒有、壞掉、認不得的都當全新的（不能讓遊戲開不了）；壞掉的那份另外留著
'use strict';

const SAVE_V = 1, SAVE_KEY = 'deckstrike.save';
const OLD_RELIC = { blade: 'quick', great: 'thick', alch: 'seal', guard: 'cloth', gunner: 'loop', medic: 'both', digger: 'bones' };   // 以前角色 3 級解鎖的
const LV_WAS = xp => 1 + Math.floor((xp || 0) / 80);   // 換舊存檔用：以前每 80 經驗一級
// 隊友：上次加入的房號、這局的位子碼，和這局已經存了多少魂（重整後接回來才不會再領一次）
const SEAT_KEY = 'deckstrike.seat';
const Seat = {
  get() { try { return JSON.parse(localStorage.getItem(SEAT_KEY)) || {}; } catch (e) { return {}; } },
  put(o) { try { localStorage.setItem(SEAT_KEY, JSON.stringify(o)); } catch (e) { } },
  take(code, key) { this.put({ code, key, run: null }); },
  key(code) { const q = this.get(); return q.code === code ? q.key || '' : ''; },
  keep(run) { if (run && typeof Net !== 'undefined' && Net.isClient()) { const q = this.get(); if (q.key) this.put(Object.assign(q, { run })); } },
};
const Save = {
  d: null, run: null,   // run：這局已經存了多少魂、任務數到哪（seen）、新掀開哪幾格（open）、有沒有結算過
  onOpen: null,   // 打到一半掀開一格（畫面跳一行）
  blank: () => ({ v: SAVE_V, souls: 0, up: { hp: 0, dmg: 0, pot: 0 }, xp: {}, multi: 0, win: 0, beat: {}, top: 0, grade: 0, power: '', pick: {}, tb: 2, old: {}, ck: 1, task: {}, buy: [], off: [], saw: [], qn: [], lose: {} }),
  // 一格一格撿認得的、夾在範圍內；整份看不懂回傳 null
  clean(o) {
    if (!o || typeof o !== 'object' || o.v !== SAVE_V) return null;
    const d = this.blank(), big = 1e7, sub = k => (o[k] && typeof o[k] === 'object' ? o[k] : {});
    d.souls = int(o.souls, 0, big); d.multi = o.multi ? 1 : 0; d.win = o.win ? 1 : 0; d.top = int(o.top, 0, META.grades); d.grade = int(o.grade, 0, d.top);
    const slain = d.win ? 3 : int(o.slain, 0, 3), was = ['mother', 'worm', 'king'].slice(0, slain);   // 舊存檔只記打倒過前幾隻
    for (const k in BOSSES) { const n = o.beat ? int(sub('beat')[k], 0, big) : was.includes(k) ? 1 : 0; if (n) d.beat[k] = n; }
    if (typeof o.power === 'string' && d.beat[o.power]) d.power = o.power;
    for (const k in d.up) d.up[k] = int(sub('up')[k], 0, META.up[k].max);
    const list = (k, of) => of.filter(x => Array.isArray(o[k]) && o[k].includes(x));
    for (const id of TASK_IDS) { const n = int(sub('task')[id], 0, TASKS[id].need); if (n) d.task[id] = n; }
    d.buy = list('buy', TASK_IDS); d.saw = list('saw', TASK_IDS); d.off = list('off', TASK_IDS.filter(id => TASKS[id].kind !== 'room')); d.qn = list('qn', CHAR_IDS); for (const b in BOSSES) { const n = int(sub('lose')[b], 0, TASKS.bell.need); if (n) d.lose[b] = n; }
    if (!o.ck) for (const id of [...CHAR_IDS.filter(c => LV_WAS(sub('xp')[c]) >= 3).map(c => OLD_RELIC[c]), ...(d.multi ? ['joint'] : []), ...(d.win ? ['light'] : []), ...BOSS_TASK.slice(0, slain)]) d.task[id] = TASKS[id].need;
    if (this.spent(d) > d.souls) for (const k in d.up) d.up[k] = 0;   // 花的比拿的多：全退；還是不夠，花魂掀的也蓋回去
    if (this.spent(d) > d.souls) d.buy = [];
    for (const c of CHAR_IDS) { const x = int(sub('xp')[c], 0, big), q = sub('pick')[c]; if (x) d.xp[c] = x; if (q && typeof q === 'object') d.pick[c] = { s2: q.s2 ? 1 : 0, relic: RELIC_IDS.includes(q.relic) ? q.relic : '', alt: Object.fromEntries(ALT_KINDS.map(k => [k, q.alt && q.alt[k] ? 1 : 0])) }; const w = o.tb === 2 ? int(sub('old')[c], 0, 9) : x ? Math.min(9, LV_WAS(x)) : 0; if (w > 1) d.old[c] = w; }
    return d;
  },
  parse(s) { try { return this.clean(JSON.parse(s)); } catch (e) { return null; } },
  load() {
    let s = null; try { s = localStorage.getItem(SAVE_KEY); } catch (e) { }
    this.d = s ? this.parse(s) : null;
    if (!this.d) { if (s) try { localStorage.setItem(SAVE_KEY + '.bad', s); } catch (e) { } this.d = this.blank(); }
  },
  put() { Seat.keep(this.run); try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.d)); } catch (e) { } },
  // ---------- 變強 ----------
  spent: d => META.cost * Object.values(d.up).reduce((a, b) => a + b, 0) + CL.cost * d.buy.length,
  left() { return this.d.souls - this.spent(this.d); },
  buy(k) { const U = this.d.up; if (!META.up[k] || U[k] >= META.up[k].max || this.left() < META.cost) return false; U[k]++; this.put(); return true; },
  sell(k) { const U = this.d.up; if (!U[k]) return false; U[k]--; this.put(); return true; },   // 退一級、還魂
  refund() { for (const k in this.d.up) this.d.up[k] = 0; this.put(); },
  // ---------- 解鎖、開局 ----------
  lv(ch) { return lvOf(this.d.xp[ch]); },
  // 地窖：做到幾次、掀開了沒（做到或花魂）、開著（掀開而且沒蓋回去）、花魂直接掀、蓋回去／再掀開（房間不能蓋）
  taskN(id) { const d = this.d, n = id === 'flow' ? d.qn.length : id === 'bell' ? Math.max(0, ...Object.values(d.lose)) : 0; return Math.min(TASKS[id].need, Math.max(n, d.task[id] || 0)); },
  done(id) { return this.d.buy.includes(id) || this.taskN(id) >= TASKS[id].need; },
  on(id) { return this.done(id) && !this.d.off.includes(id); },
  opens(kind) { return TASK_IDS.filter(id => (!kind || TASKS[id].kind === kind) && this.on(id)); },
  dig(id) { if (!TASKS[id] || this.done(id) || this.left() < CL.cost) return false; this.d.buy.push(id); this.put(); return true; },
  cover(id) { const d = this.d; if (!TASKS[id] || TASKS[id].kind === 'room' || !this.done(id)) return false; if (d.off.includes(id)) d.off = d.off.filter(x => x !== id); else d.off.push(id); this.put(); return true; },
  unseen() { return TASK_IDS.filter(id => this.done(id) && !this.d.saw.includes(id)); },   // 掀開了、還沒進地窖看過（木門透光、格子寫「新」）
  sawAll() { const L = this.unseen(); if (L.length) { this.d.saw.push(...L); this.put(); } },
  relics() { return this.opens('relic'); },
  meta(ch) { const d = this.d; return cleanMeta(Object.assign({}, d.up, d.pick[ch], { lv: this.lv(ch), old: d.old[ch], open: this.opens(), task: this.tasks(ch), top: d.top, beat: Object.keys(d.beat), pow: d.power, powLv: powerLv(d.beat[d.power] || 0) })); },
  tasks(ch) { const o = {}; for (const id of TASK_IDS) if (!this.done(id) && !(id === 'flow' && this.d.qn.includes(ch))) o[id] = this.taskN(id); return o; },   // 還沒掀開的帶進去接著數；這個角色打倒過第 1 層的王了，再打不算
  start2(ch, on) { const q = this.d.pick[ch] = Object.assign({ s2: 0, relic: '' }, this.d.pick[ch]); if (this.lv(ch) < META.at.start2) return false; q.s2 = on ? 1 : 0; this.put(); return true; },   // 用第幾種開局
  alt(ch, k, on) { const q = this.d.pick[ch] = Object.assign({ s2: 0, relic: '' }, this.d.pick[ch]); if (!ALT_KINDS.includes(k) || this.lv(ch) < META.at[k]) return false; q.alt = Object.assign({}, q.alt, { [k]: on ? 1 : 0 }); this.put(); return true; },   // 換新打法／換回原本的
  carry(ch, id) {   // 帶一個遺物／放回去
    const q = Object.assign({ s2: 0, relic: '' }, this.d.pick[ch]); if (q.relic === id) q.relic = ''; else if (this.canCarry(ch, id)) q.relic = id; else return false;
    this.d.pick[ch] = q; this.put(); return true;
  },
  power(k) { const d = this.d; if (!d.beat[k]) return false; d.power = d.power === k ? '' : k; this.put(); return true; },   // 帶這隻王的力量／掛回去
  has(id) { return !RELICS[id].lock || this.on(id); },
  canCarry(ch, id) { return this.lv(ch) >= META.at.relic && !RELICS[id].king && this.has(id); },
  setGrade(n) { this.d.grade = int(n, 0, META.grades); this.put(); },
  look() { return { up: this.d.up, relics: this.relics(), beat: Object.keys(this.d.beat), lv: Object.values(this.d.xp).reduce((a, x) => a + lvOf(x) - 1, 0) }; },   // 房主的小屋長怎樣（畫面用）
  // ---------- 一局裡 ----------
  begin() { this.run = { got: 0, beat: 0, end: 0, seen: {}, open: [] }; },
  resume() { this.begin(); Object.assign(this.run, Seat.get().run); },   // 接回那一局：從存到的地方繼續
  // 這局又做到的加進自己的進度，回傳新掀開的
  tally(ch) {
    const R0 = this.run, d = this.d, T = Run.tally || {}, out = [];
    for (const id of TASK_IDS) {
      const n = (T[id] || 0) - (R0.seen[id] || 0); if (!(n > 0) || (id === 'bell' && !Run.lost)) continue; const was = this.done(id); R0.seen[id] = T[id];
      if (id === 'flow') { if (!d.qn.includes(ch)) d.qn.push(ch); } else if (id === 'bell') d.lose[Run.lost] = Math.min(TASKS.bell.need, (d.lose[Run.lost] || 0) + 1); else if (!was) d.task[id] = Math.min(TASKS[id].need, (d.task[id] || 0) + n); else continue;
      this.dirty = 1; if (!was && this.done(id)) { out.push(id); R0.open.push(id); }
    }
    return out;
  },
  // Run 有改就來對：多出來的魂馬上存；結束了記多人、通關、開下一級數。回傳這次多了什麼（結算畫面用）
  sync(me, over) {
    const R0 = this.run, ch = Run.chars[me]; if (!R0 || !ch || Run.train || Run.hut) return;
    const v = Run.souls - R0.got, d = this.d, fresh = this.tally(ch); if (this.dirty) { this.dirty = 0; this.put(); } if (this.onOpen) for (const id of fresh) this.onOpen(id);
    if (v > 0) { R0.lv0 = R0.lv0 || this.lv(ch); R0.got = Run.souls; d.souls += v; d.xp[ch] = (d.xp[ch] || 0) + v; for (const k of Run.beat.slice(R0.beat)) d.beat[k] = (d.beat[k] || 0) + powerWin(Run.grade); R0.beat = Run.beat.length; this.put(); }
    if (over && !R0.end) {
      R0.lv0 = R0.lv0 || this.lv(ch); R0.end = 1; if (Run.order.length > 1) d.multi = 1; if (over.win) { d.win = 1; R0.top = d.top; d.top = Math.max(d.top, Math.min(META.grades, (Run.grade || 0) + 1)); }
      this.put();
    }
  },
  // 結算：{ ch, got 這局幾魂, xp0／xp1 這局前後的經驗, from／to 角色從幾級到幾級, open 這局新掀開的格子, top 新開的級數（沒有＝0） }
  summary(me) { const R0 = this.run, ch = Run.chars[me]; if (!R0 || !ch) return null; const xp1 = this.d.xp[ch] || 0; return { ch, got: R0.got, xp0: xp1 - R0.got, xp1, from: R0.lv0 || this.lv(ch), to: this.lv(ch), open: R0.open, top: R0.top != null && this.d.top > R0.top ? this.d.top : 0 }; },
  // ---------- 備份碼：DS1-內容-檢查碼 ----------
  sum: s => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h.toString(36); },
  code() { const s = btoa(JSON.stringify(this.d)); return `DS${SAVE_V}-${s}-${this.sum(s)}`; },
  read(code) { const m = /^DS\d+-([A-Za-z0-9+/=]+)-([a-z0-9]+)$/.exec(String(code).replace(/\s/g, '')); if (!m || this.sum(m[1]) !== m[2]) return null; try { return this.parse(atob(m[1])); } catch (e) { return null; } },   // 看懂了回傳那份，看不懂 null
  restore(code) { const d = this.read(code); if (!d) return false; this.d = d; this.put(); return true; },
};
