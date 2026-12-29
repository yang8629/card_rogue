// DECKSTRIKE · hut_ui.js：小屋的畫面和按鍵（規則 hut.js、存檔 save.js）
//   走近東西：下面一塊寫名字、說明、按什麼（info 表）；E 用（變強：按一下買、按住 1 秒退）；銅鏡打開選角畫面（ui.js 的 #lobby）
//   東西的樣子在 hut_art.js；說明框：靠北牆的放在自己腳下（不擋東西），其他的放在東西和自己的頭上面
'use strict';

// 每一難度多了什麼（門口、拉桿寫的）；第 3 級只有怪變強一大截
const GRADE_TEXT = [
  '', '精英房多帶一組小怪', `墓王一開場就有影子；其他的王血剩 ${pctT(META.grade.phase2)} 就進第二段`, '',
  '往下一層、休息的回血減半', `精英房一次兩隻，血各 ${pctT(META.grade.twin)}（不帶小怪）`,
];
const gradeLines = g => [GRADE_TEXT[g], `怪和王的血、打人 +${pctT(META.grade.foe[g] - 1)}`].filter(Boolean);
// 沒解鎖的怎麼解鎖
const unlockHow = id => (Save.done(id) ? '蓋回去了' : TASKS[id].text);
const UP_TEXT = { hp: ['火爐', n => `最大血 +${pctT(META.up.hp.per * n)}`, n => `+${pctT(META.up.hp.per * n)}`], dmg: ['磨刀石', n => `傷害 +${pctT(META.up.dmg.per * n)}`, n => `+${pctT(META.up.dmg.per * n)}`], pot: ['水瓶架', n => `開局 ${CFG.RUN.potion.start + n} 瓶${n ? `，最多帶 ${CFG.RUN.potion.max + n} 瓶` : ''}`, n => `${CFG.RUN.potion.start + n} 瓶`] };   // 名字、現在、下一級
const HUT_TIP = { wall: ['gate', 'hp', 'book', 'relic', 'power'], up: { lever: 44, dmg: 62, pot: 76, dummy: 62, mirror: 80, crypt: 34 }, head: 58 };   // 靠牆的；東西、人頭上幾格
const HOLD = { tap: 0.4, sell: 1 };   // 按 E 多快放開算「按一下」、按住幾秒退一級

const HutUI = {
  on: false,      // 選角畫面開著
  hold: null,     // 按著 E：{ k 哪一種變強, t 什麼時候按下, done 退過了 }
  say: null,      // 剛做了什麼：{ s, t }
  near: null,     // 現在站在哪樣東西旁邊（hut_art.js 也看：架上亮哪一格）
  // ---------- 走近看到什麼：{ name, lv 名字後面的小字, pips [幾級, 上限], dim 名字暗的, lines: [說明；{ s, sub 前面的小字, small }…], next 變強後, key: [[鍵, 做什麼]…]（鍵空的＝只有灰字） } ----------
  info: {
    gate() {
      const H = Run.hut, n = W.players.filter(p => !p.gone).length;
      return { name: '往下走', lines: [n > 1 ? `全隊站到門口就出發：${hutReady().length}／${n} 人` : H.grade ? '' : '站到門口就出發', ...(H.grade ? gradeLines(H.grade).map((t, i) => (i ? t : `難度 ${H.grade}：${t}`)) : [''])] };
    },
    lever() {
      const H = Run.hut; if (!H.top) return { name: '拉桿', lines: ['通關一次才拉得動'] };
      return { name: H.grade ? `難度 ${H.grade}` : '普通難度', lines: [...(H.grade ? gradeLines(H.grade) : ['照平常']), H.grade ? { small: `魂 +${pctT(META.soulGrade * H.grade)}` } : ''], key: Net.isClient() ? [['', '房主才拉得動']] : [['E', H.grade < H.top ? '再解開一條' : '全部鎖回去']] };
    },
    mirror() { const ch = Lobby.myChar, lv = Save.lv(ch), nx = nextUp(ch, lv), U = lv >= META.at.ult; return { name: CHARS[ch].name, lv: `${lv} 級`, lines: [nx ? { sub: '下一級', s: nx.t } : '', U ? { sub: '大招', s: CHARS[ch].ult.name } : '', U ? { small: `放 ${CHARS[ch].ult.need} 個收尾集滿，按 R` } : ''], key: [['E', '換角色']] }; },
    dummy: () => ({ name: '木樁', lines: ['直接打打看'], key: Net.active() ? [['', '訓練場只有單人能進']] : [['E', '進訓練場']] }),
    crypt: () => { const n = Save.unseen().length; return { name: '地窖', lv: `${TASK_IDS.filter(id => Save.done(id)).length}／${TASK_IDS.length}`, lines: [n ? `掀開了 ${n} 樣新東西` : '遺物、強化牌、房間，做到了就掀開'], key: [['E', '打開']] }; },
    book: () => ({ name: '書架', lines: [], key: [['E', '翻圖鑑']] }),
    power({ id }) {
      const T = POWERS[id], n = Save.d.beat[id] || 0, lv = powerLv(n), mine = Save.d.power === id, sec = i => `${POWER_SEC[i]} 秒`;
      if (!lv) return { name: T.name, dim: 1, pips: [0, 3], lines: [`${T.text}`, { small: `打倒${T.boss}一次就能帶` }] };
      return { name: T.name, pips: [lv, 3], lines: [`${T.text}，${sec(lv - 1)}`, lv < 3 ? { small: `再打倒 ${POWER_NEED[lv] - n} 次變 ${sec(lv)}` } : '', { small: '一層只能用一次，全隊共用' }], key: [['E', mine ? '掛回去' : '帶著出門']] };
    },
    relic({ id }) {
      const T = RELICS[id], ch = Lobby.myChar, mine = (Save.d.pick[ch] || {}).relic === id; if (!Save.has(id)) return { name: '還沒解鎖', dim: 1, lines: [unlockHow(id)] };
      return { name: T.name, lines: [T.text(), T.cost ? { small: `代價：${T.cost()}` } : ''], key: mine ? [['E', '放回去']] : T.king ? [['', '有代價的不能帶']] : Save.canCarry(ch, id) ? [['E', '帶著出門']] : [['', `${CHARS[ch].name} ${META.at.relic} 級才能帶一個`]] };
    },
  },
  up(k) {
    const [name, now, next] = UP_TEXT[k], n = Save.d.up[k], max = META.up[k].max, left = Save.left(), full = n >= max;
    return { name, pips: [n, max], lines: n || k === 'pot' ? [now(n)] : [], next: full ? '' : n || k === 'pot' ? next(n + 1) : now(n + 1), key: [full ? ['', '滿了'] : left < META.cost ? ['', `還差 ${META.cost - left} 魂`] : ['E', { soul: META.cost }], ...(n ? [['按住 E', '退掉一級']] : [])] };
  },
  about(t) { return UP_TEXT[t.k] ? this.up(t.k) : this.info[t.k](t); },
  // ---------- 按 E ----------
  use(t) {
    if (UP_TEXT[t.k]) { this.hold = { k: t.k, t: performance.now() }; return; }
    if (t.k === 'mirror') this.open();
    else if (t.k === 'book') Codex.open();
    else if (t.k === 'crypt') CryptUI.open();
    else if (t.k === 'dummy') { if (!Net.active()) App.startTrain(); }
    else if (t.k === 'lever') { if (Net.isClient() || !Run.hut.top) return; Save.setGrade((Run.hut.grade + 1) % (Run.hut.top + 1)); this.changed(); }
    else if (t.k === 'power') { if (Save.power(t.id)) this.changed(); }
    else if (t.k === 'relic' && Save.carry(Lobby.myChar, t.id)) this.changed();
  },
  changed() { Sfx.play('ui'); Lobby.sendMine(); },
  holding(t) {
    const H = this.hold; if (!H) return; const s = (performance.now() - H.t) / 1000, down = !!Input.keys.e;
    if (!t || t.k !== H.k) { this.hold = null; return; }
    if (down && s >= HOLD.sell && !H.done) { H.done = 1; if (Save.sell(H.k)) this.changed(); }
    if (!down) { this.hold = null; if (!H.done && s < HOLD.tap && Save.buy(H.k)) this.changed(); }
  },
  // 每幀（main.js）
  sync() {
    const on = !!Run.hut && App.screen === 'fight' && W.mode === 'fight', me = on && playerBySlot(Net.mySlot);
    $('hutBar').style.display = on ? '' : 'none'; if (!on && this.on) this.close();
    const t = this.near = me && !this.on && !GameMenu.on && !Codex.on && !CryptUI.on ? hutNear(me) : null, use = on && Input.take('useQ');
    if (t && use) this.use(t); if (me) this.holding(t);
    const d = $('hutTip'), h = t ? this.html(this.about(t)) : ''; if (h !== this.last) { this.last = h; d.innerHTML = h; d.style.display = h ? '' : 'none'; }
    if (h) this.place(d, t, me); d.style.setProperty('--go', t && t.k === 'gate' && W.hutT > 0 ? clamp(W.hutT / hutWait(), 0, 1) : 0);   // 到齊了：說明框底邊跑一條
    const n = on ? Save.left() : 0, sl = on && !this.on && Save.d.souls ? `${PIX_SOUL}${n}<small>魂</small>` : ''; if (sl !== this.lastSoul) { this.lastSoul = sl; $('hutSoul').innerHTML = sl; }
    const hint = on && !Save.d.souls && !t && !this.on ? '<span>走到上面的大門出發</span>' : ''; if (hint !== this.lastHint) { this.lastHint = hint; $('hutHint').innerHTML = hint; }
    if (hint) { const q = inRoom(Run.rooms[0], HUT.gate.x, HUT.gate.y + 100), s = R.toScreen(q.x, q.y); Object.assign($('hutHint').style, { bottom: 'auto', top: `${Math.round(s.y)}px`, left: `${Math.round(s.x)}px`, right: 'auto', transform: 'translateX(-50%)', whiteSpace: 'nowrap' }); }   // 寫在大門前面，不寫在地窖旁邊   // 第一次玩才有
  },
  place(d, t, me) {
    const wall = HUT_TIP.wall.includes(t.k), k = R.pxs(), q = wall ? me : inRoom(Run.rooms[0], t.x, t.y), s = R.toScreen(q.x, q.y), m = R.toScreen(me.x, me.y), w = d.offsetWidth;
    const top = wall ? s.y + 9 * k : Math.min(s.y - (HUT_TIP.up[t.k] || HUT_TIP.head) * k, Math.abs(m.x - s.x) < 90 * k ? m.y - HUT_TIP.head * k : 1e9) - d.offsetHeight;
    d.style.left = `${Math.round(clamp(s.x - w / 2, 16, innerWidth - w - 16))}px`; d.style.top = `${Math.round(Math.max(16, top))}px`;
  },
  html(q) {
    const L = q.lines.filter(Boolean).map(x => (typeof x === 'string' ? esc(x) : x.small ? `<small>${esc(x.small)}</small>` : `<small>${x.sub}</small> ${esc(x.s)}`)), up = q.next ? `${L.length ? '<u></u>' : ''}<em>${q.next}</em>` : '';
    return `<b${q.dim ? ' class="dk"' : ''}>${esc(q.name)}${q.lv ? `<span class="lvn">${q.lv}</span>` : ''}${q.pips ? `<span class="pips">${Array.from({ length: q.pips[1] }, (_, i) => `<i class="${i < q.pips[0] ? 'on' : ''}"></i>`).join('')}</span>` : ''}</b>${L.length || up ? `<p>${L.join('<br>')}${up}</p>` : ''}${q.key ? `<div>${q.key.map(([k, x]) => (k ? `<span class="nk"><kbd>${k}</kbd>${x.soul ? `${PIX_SOUL}${x.soul} 魂` : esc(x)}</span>` : `<span class="mx">${esc(x)}</span>`)).join('')}</div>` : ''}`;
  },
  // ---------- 銅鏡：選角畫面 ----------
  open() { this.on = true; this.lvSee = 0; this.pick = Lobby.myChar; Input.clear(); Input.keys = {}; Input.lmb = false; UI.show('lobby'); UI.renderChars(); },
  close() { this.on = false; UI.show('none'); Input.clear(); },
  look(ch) { this.pick = ch; this.lvSee = 0; UI.renderChars(); },   // 先看看，按「換成…」才換
  take() { const ch = this.pick; this.close(); this.be(ch); },
  be(ch) { if (ch !== Lobby.myChar) { Lobby.myChar = ch; Lobby.sendMine(); } },   // 當場換人（測試也用這個）
  alt(k, on) { if (Save.alt(this.pick, k, on)) { if (this.pick === Lobby.myChar) Lobby.sendMine(); UI.renderChars(); } },   // 銅鏡：第幾種新打法用哪一個（alt.js）
  start2(on) { if (Save.start2(this.pick, on)) { if (this.pick === Lobby.myChar) Lobby.sendMine(); UI.renderChars(); } },
  // 剛打完回來：這局的魂飄進火爐、新解鎖的遺物亮一下（一局只演一次）
  home() { const R0 = Save.run; if (!R0 || !R0.end || R0.shown || !R0.got) return; R0.shown = 1; HutArt.home(R0.got, R0.open.filter(id => RELICS[id])); },
  // 右上：房號（可以複製）、連線狀態
  bar() {
    const copy = Net.code && Net.active() ? `<button class="copy" data-copy>${performance.now() < (this.copiedT || 0) ? '已複製' : '複製'}</button>` : '';
    $('roomCode').innerHTML = Net.role === 'host' ? `房號 <b>${Net.code || '…'}</b>` + copy : Net.role === 'client' ? `房號 <b>${Net.code}</b>` + copy : '';   // 單人不顯示房號
  },
  init() {
    addEventListener('keydown', e => { if (!this.on) return; e.stopImmediatePropagation(); if (e.key === 'Escape' || e.key.toLowerCase() === 'e' && !e.repeat) this.close(); }, true);
    $('go').onclick = () => this.take(); $('back').onclick = () => this.close();
    // 房號旁的「複製」：複製 4 碼，按鈕寫「已複製」1.2 秒
    $('roomCode').addEventListener('click', e => { if (!e.target.closest('[data-copy]') || !Net.code) return; copyText(Net.code, () => { this.copiedT = performance.now() + 1200; this.bar(); setTimeout(() => this.bar(), 1250); }); });
  },
};
