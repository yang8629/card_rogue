// DECKSTRIKE · hut_ui.js：小屋的畫面和按鍵（規則 hut.js、存檔 save.js）
//   走近東西：下面一塊寫名字、說明、按什麼（info 表）；E 用（變強：按一下買、按住 1 秒退）；銅鏡打開選角畫面（ui.js 的 #lobby）
//   東西的樣子先用方塊代替（draw），等設計稿
'use strict';

// 每一難度多了什麼（門口寫的）
const GRADE_TEXT = [
  '', '精英房多帶一組小怪', `墓王一開場就有影子；蟲母、巨蟲血剩 ${pctT(META.grade.phase2)} 就進第二段`, `怪和王打人、血都 +${pctT(META.grade.foe - 1)}`,
  '往下一層、休息的回血減半', `精英房一次兩隻，血各 ${pctT(META.grade.twin)}（不帶小怪）`,
];
// 沒解鎖的怎麼解鎖
const unlockHow = id => (id === 'joint' ? '打完一局多人（輸贏都算）' : id === 'light' ? '通關一次' : `${CHARS[CHAR_IDS.find(c => CHAR_META[c].relic === id)].name}練到 ${META.at.unlock} 級`);
const UP_TEXT = { hp: ['火爐', '血量', () => `每級血 +${pctT(META.up.hp.per)}`], dmg: ['磨刀石', '傷害', () => `每級傷害 +${pctT(META.up.dmg.per)}`], pot: ['水瓶架', '紅水瓶', () => `開局 ${CFG.RUN.potion.start} → ${CFG.RUN.potion.start + 1} 瓶，最多帶 ${CFG.RUN.potion.max + 1} 瓶`] };
const HOLD = { tap: 0.4, sell: 1 };   // 按 E 多快放開算「按一下」、按住幾秒退一級

const HutUI = {
  on: false,      // 選角畫面開著
  hold: null,     // 按著 E：{ k 哪一種變強, t 什麼時候按下, done 退過了 }
  say: null,      // 剛做了什麼：{ s, t }
  // ---------- 走近看到什麼：{ name, lines: [說明…], key: [[鍵, 做什麼]…] } ----------
  info: {
    gate() {
      const H = Run.hut, n = W.players.filter(p => !p.gone).length, L = []; for (let i = 1; i <= H.grade; i++) if (!(i === 1 && H.grade >= 5)) L.push(GRADE_TEXT[i]);
      return { name: H.grade ? `大門・難度 ${H.grade}` : '大門', lines: [n > 1 ? `站在門口的 ${hutReady().length}／${n} 人，到齊就往下走` : '站著就往下走', ...L] };
    },
    lever() {
      const H = Run.hut; if (!H.top) return { name: '拉桿', lines: ['通關一次，就可以選更難的'] };
      return { name: `拉桿・難度 ${H.grade}`, lines: [H.grade ? GRADE_TEXT[H.grade] : '普通', `魂 ×${1 + META.soulGrade * H.grade}`], key: Net.isClient() ? [['', '房主才能拉']] : [['E', `換難度（最高 ${H.top}）`]] };
    },
    mirror: () => ({ name: '銅鏡', lines: [`現在是${CHARS[Lobby.myChar].name}，${Save.lv(Lobby.myChar)} 級`], key: [['E', '換角色']] }),
    dummy: () => ({ name: '木樁', lines: ['直接打就好，打不壞'], key: Net.active() ? [['', '訓練場只有單人能進']] : [['E', '進訓練場：換角色、隨便換牌']] }),
    book: () => ({ name: '書架', lines: ['每個角色的招式、所有遺物'], key: [['E', '打開圖鑑']] }),
    relic({ id }) {
      const T = RELICS[id], own = Save.has(id), ch = Lobby.myChar, mine = (Save.d.pick[ch] || {}).relic === id; if (!own) return { name: '還沒解鎖', lines: [unlockHow(id)] };
      const key = mine ? [['E', '放回架上']] : T.king ? [['', '有代價的不能帶進去，打倒王才拿得到']] : Save.canCarry(ch, id) ? [['E', '帶著開始']] : [['', `${CHARS[ch].name} ${META.at.relic} 級以後可以帶一個開始`]];
      return { name: T.name, lines: [T.text(), ...(T.cost ? [`代價：${T.cost()}`] : [])], key };
    },
  },
  up(k) {
    const U = UP_TEXT[k], n = Save.d.up[k], max = META.up[k].max, left = Save.left();
    return { name: `${U[0]}・${U[1]} ${n}／${max} 級`, lines: [U[2](), `你有 ${left} 魂`], key: [...(n >= max ? [['', '升到頂了']] : left < META.cost ? [['', `還差 ${META.cost - left} 魂`]] : [['E', `花 ${META.cost} 魂升一級`]]), ...(n ? [['按住 E', '退一級，還你魂']] : [])] };
  },
  about(t) { return UP_TEXT[t.k] ? this.up(t.k) : this.info[t.k](t); },
  // ---------- 按 E ----------
  use(t) {
    if (UP_TEXT[t.k]) { this.hold = { k: t.k, t: performance.now() }; return; }
    if (t.k === 'mirror') this.open();
    else if (t.k === 'book') Codex.open();
    else if (t.k === 'dummy') { if (!Net.active()) App.startTrain(); }
    else if (t.k === 'lever') { if (Net.isClient() || !Run.hut.top) return; Save.setGrade((Run.hut.grade + 1) % (Run.hut.top + 1)); this.changed(); }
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
    const t = me && !this.on && !GameMenu.on && !Codex.on ? hutNear(me) : null, use = on && Input.take('useQ');
    if (t && use) this.use(t); if (me) this.holding(t);
    const h = t ? this.html(this.about(t)) : ''; if (h !== this.last) { this.last = h; $('hutTip').innerHTML = h; $('hutTip').style.display = h ? '' : 'none'; }
  },
  html: q => `<b>${esc(q.name)}</b>${q.lines.map(x => `<p>${esc(x)}</p>`).join('')}${(q.key || []).map(([k, s]) => `<div class="hk${k ? '' : ' no'}">${k ? `<span class="key">${k}</span>` : ''}${esc(s)}</div>`).join('')}`,
  // ---------- 銅鏡：選角畫面 ----------
  open() { this.on = true; Input.clear(); Input.keys = {}; Input.lmb = false; UI.show('lobby'); UI.renderChars(); },
  close() { this.on = false; UI.show('none'); Input.clear(); },
  be(ch) { Lobby.myChar = ch; Lobby.sendMine(); if (this.on) UI.renderChars(); },   // 當場換人
  start2(on) { if (Save.start2(Lobby.myChar, on)) { Lobby.sendMine(); UI.renderChars(); } },
  // 上面一行：房號（可以複製）、連線狀態、幾魂
  bar() {
    const copy = Net.code && Net.active() ? `<button class="copy" data-copy>${performance.now() < (this.copiedT || 0) ? '已複製' : '複製'}</button>` : '';
    $('roomCode').innerHTML = Net.role === 'host' ? `房號 <b>${Net.code || '…'}</b>` + copy : Net.role === 'client' ? `房間 <b>${Net.code}</b>` + copy : '';   // 單人不顯示房號
  },
  init() {
    addEventListener('keydown', e => { if (!this.on) return; e.stopImmediatePropagation(); if (e.key === 'Escape' || e.key.toLowerCase() === 'e' && !e.repeat) this.close(); }, true);
    $('go').onclick = () => this.close();
    // 房號旁的「複製」：複製 4 碼，按鈕寫「已複製」1.2 秒
    $('roomCode').addEventListener('click', e => { if (!e.target.closest('[data-copy]') || !Net.code) return; copyText(Net.code, () => { this.copiedT = performance.now() + 1200; this.bar(); setTimeout(() => this.bar(), 1250); }); });
  },
  // ---------- 畫（方塊代替） ----------
  draw(ctx) {
    const H = Run.hut, up = (H.look.up || {}), own = H.look.relics || [], G = 1 / CFG.VIEW.worldPx, me = playerBySlot(Net.mySlot), near = hutNear(me);
    const at = (x, y) => inRoom(Run.rooms[0], x, y), block = (t, w, h, col, name) => {
      const q = at(t.x, t.y); ctx.save(); upright(ctx, q.x, q.y); ctx.fillStyle = INK; ctx.fillRect(q.x - w / 2 - G * 2, q.y - h - G * 2, w + G * 4, h + G * 4); ctx.fillStyle = near && near.k === t.k && near.id === t.id ? '#d8a040' : col; ctx.fillRect(q.x - w / 2, q.y - h, w, h);
      if (name) { ctx.font = `900 ${12 * G}px ${GAME_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#f3e6cc'; ctx.fillText(name, q.x, q.y - h / 2); } ctx.restore();
    };
    for (const t of hutThings()) {
      if (t.k === 'gate') { const q = at(t.x, t.y), k = clamp((W.hutT || 0) / hutWait(), 0, 1); ctx.save(); ctx.strokeStyle = '#d8a040'; ctx.lineWidth = 3 * G; ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.arc(q.x, q.y, t.r, 0, 7); ctx.stroke(); if (k) { ctx.globalAlpha = 1; ctx.lineWidth = 6 * G; ctx.beginPath(); ctx.arc(q.x, q.y, t.r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.stroke(); } ctx.restore(); block({ ...t, y: t.y - 40 }, 120, 60, '#5a4430', `大門 ${H.grade || ''}`); }
      else if (t.k === 'relic') block(t, 26, 26, own.includes(t.id) || !RELICS[t.id].lock ? RELICS[t.id].col : '#16100c');
      else if (UP_TEXT[t.k]) block(t, 70, 40 + 14 * (up[t.k] || 0), '#4a3e32', `${UP_TEXT[t.k][0]} ${up[t.k] || 0}`);
      else if (t.k !== 'dummy') block(t, t.k === 'lever' ? 26 : 60, 50, '#4a3e32', { mirror: '銅鏡', book: '書架' }[t.k]);
    }
  },
};
