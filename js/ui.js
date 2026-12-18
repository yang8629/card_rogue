// DECKSTRIKE · ui.js：選單、選角色（大廳）、結算畫面（HTML 疊在畫布上）
'use strict';

const store = {
  get(k, d) { try { const v = localStorage.getItem('bossdump.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('bossdump.' + k, JSON.stringify(v)); } catch (e) {} },
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const okChar = c => (CHARS[c] ? c : 'blade');

// 大廳：每個人的名字、角色、準備好了沒（房主是正本，廣播給大家）
const Lobby = {
  list: [],
  myName: store.get('name', '玩家'),
  myChar: okChar(store.get('char', 'blade')),
  myReady: false,
  set(slot, name, char, ready) {
    const e = { slot, name: String(name || slot + 'P').slice(0, 10), char: okChar(char), ready: !!ready };
    const i = this.list.findIndex(x => x.slot === slot);
    if (i >= 0) this.list[i] = e; else this.list.push(e);
    this.list.sort((a, b) => a.slot - b.slot);
  },
  remove(slot) { this.list = this.list.filter(x => x.slot !== slot); },
  sendMine() {
    store.set('name', this.myName); store.set('char', this.myChar);
    if (Net.isClient()) Net.send({ t: 'load', name: this.myName, char: this.myChar, ready: this.myReady });
    else { this.set(Net.mySlot, this.myName, this.myChar, true); Net.broadcastLobby(); }
  },
  roster() { return this.list.map(e => ({ slot: e.slot, name: e.name, char: e.char })); },
};

const $ = id => document.getElementById(id);
// 設定畫面的每一項：選項（顯示的字、值）、現在是哪個、選了做什麼
const SETTINGS = [
  { name: '音效', opts: [['開', 0], ['關', 1]], get: () => (Sfx.mute ? 1 : 0), set: v => Sfx.setMute(v) },
];
// 角色像素圖：畫布照螢幕點開、每格整數點（不縮放，像素才不糊）；畫布比寬高，高帽子、往上舉的武器才不會頂到上緣
//   data-foot：腳在畫布下緣往下多少；data-zoom：再放大幾倍；data-bust：小頭像（照 BUST 對齊眼睛裁、不畫武器）
function paintPortraits(root, colOf) {
  for (const cv of root.querySelectorAll('[data-portrait]')) {
    const id = cv.dataset.portrait, d = devicePixelRatio || 1, n = Math.round(cv.clientWidth * d) || 192, m = Math.round(cv.clientHeight * d) || 256, bust = !!cv.dataset.bust;
    const k = bust ? Math.max(1, Math.round(n / (CFG.VIEW.worldPx * BUST.span * 16))) : Math.max(1, Math.floor(n / 64 * +(cv.dataset.zoom || 1))), s = CFG.VIEW.worldPx * k, L = n / s;
    cv.width = n; cv.height = m; const ctx = cv.getContext('2d'); ctx.setTransform(s, 0, 0, s, 0, 0);
    const p = { aim: 0.5, color: colOf(id), char: id, r: 16, bare: bust ? 1 : 0 };
    if (bust) drawHero(ctx, p, L / 2, m / s * BUST.eye + heroEyeUp(16), true, null);
    else drawHero(ctx, p, L * 0.4, m / s + L * +(cv.dataset.foot || -0.125), true, null);
  }
}
// 標題畫面站在門口的角色：腳底的位置（照設計稿 1600×900）
const TITLE_HEROES = [[456, 718], [636, 734], [820, 734], [1000, 718]];
const Settings = {
  on: false,
  init() {
    $('setBtn').onclick = e => { e.currentTarget.blur(); this.open(); };   // 戰鬥中藏起來（左上放血量），從 Esc 選單進
    $('settings').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (e.target.id === 'settings' || (b && b.dataset.close != null)) return this.close();
      if (b && b.dataset.set != null) { SETTINGS[+b.dataset.set].set(+b.dataset.v); this.draw(); }
    });
    // 開著時按鍵不給遊戲（不會邊看設定邊走路）；Esc 關掉
    addEventListener('keydown', e => { if (!this.on) return; e.stopImmediatePropagation(); if (e.key === 'Escape') this.close(); }, true);   // Immediate：不然 Esc 會連後面的選單一起關
  },
  open() { this.on = true; $('settings').classList.add('on'); this.draw(); },
  close() { this.on = false; $('settings').classList.remove('on'); },
  draw() {
    const rows = SETTINGS.map((S, i) => `<div class="set-row"><span>${S.name}</span><div class="set-opts">${S.opts.map(([t, v]) => `<button class="${S.get() === v ? 'on' : ''}" data-set="${i}" data-v="${v}">${t}</button>`).join('')}</div></div>`).join('');
    $('settings').innerHTML = `<div class="set-box"><h2>設定</h2>${rows}<button class="ghost" data-close>關閉</button></div>`;
  },
};
// 圖鑑（Esc 選單裡）：每個角色一頁（右鍵、右鍵升級、被動、全部的牌），最後一頁遺物；開著時 Esc 回到選單
const chip = (col, art, name, text) => `<div class="relic chip" style="--rc:${col}"><img class="r-art" src="${art}" alt=""><div><b>${name}</b><span>${esc(text)}</span></div></div>`;
const codexChar = ch => {
  const c = CHARS[ch], ids = [...new Set(c.start.map(x => x[0]).concat(c.pool))];
  const nu = CFG.BOOST.chars.includes(ch), ups = Object.values(RMB_UPS).filter(u => u.ch === ch && (!u.rule || (u.rule === 'boost') === nu));   // 招式牌＋強化牌名單裡的角色：新的右鍵升級、多一節強化
  // 左：角色像素圖、右鍵、被動、右鍵升級、滑鼠停著那張的說明；右：招式用牌組小牌排開（張數不限，往下捲）
  return `<div class="cx-char"><div class="cx-side"><div class="cx-scroll"><canvas class="cx-hero" data-portrait="${ch}"></canvas>
    <div class="sec">右鍵、被動</div><div class="relics">${chip(UP_COL, relicArtURL('_up'), '右鍵 ' + c.rmb.name, c.rmbText(c.rmb))}${chip('#cfe4ff', relicArtURL('_up'), '被動', c.passive.text())}</div>
    ${ups.length ? `<div class="sec">右鍵升級</div><div class="relics">${ups.map(u => chip(UP_COL, relicArtURL('_up'), u.name, u.text(c.rmb))).join('')}</div>` : ''}
    ${nu ? `<div class="sec">強化（1 級的數字）</div><div class="relics">${Object.keys(BOOSTS).map(id => chip('#e6b450', relicArtURL('_up'), BOOSTS[id].name, `左鍵：${BOOSTS[id].l(BOOSTS[id].v[0])}；右鍵：${BOOSTS[id].r((BOOSTS[id].rv || BOOSTS[id].v)[0])}（掘墓人）、${BOOSTS[id].rb((BOOSTS[id].rv || BOOSTS[id].v)[0])}（其他）`)).join('')}</div>` : ''}
    </div><div class="hand-info">${INFO_EMPTY}</div></div>
    <div class="cx-cards"><div class="sec">招式 ${ids.length} 張</div><div class="hand-row">${ids.map(id => cardHTML(baseCard(id), 'h', '', '', '', { pool: 1 })).join('')}</div></div></div>`;
};
const CODEX_TABS = Object.assign(
  Object.fromEntries(CHAR_IDS.map(ch => [ch, { html: () => codexChar(ch) }])),
  { relics: { html: () => `<div class="relics">${RELIC_IDS.map(id => chip(RELICS[id].col, relicArtURL(id), RELICS[id].name, RELICS[id].text())).join('')}</div>` } },
);
const Codex = {
  on: false, tab: null,
  init() {
    $('codex').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (e.target.id === 'codex' || (b && b.dataset.close != null)) return this.close();
      if (b && b.dataset.tab) { this.tab = b.dataset.tab; this.draw(); }
    });
    $('codex').addEventListener('mouseover', e => { const box = $('codex').querySelector('.hand-info'); if (!box) return; const c = e.target.closest('[data-info]'); box.innerHTML = c ? c.dataset.info : INFO_EMPTY; });
    addEventListener('keydown', e => { if (!this.on) return; e.stopImmediatePropagation(); if (e.key === 'Escape') this.close(); }, true);
  },
  open() { const me = playerBySlot(Net.mySlot); this.tab = this.tab || (me && me.char) || Lobby.myChar || CHAR_IDS[0]; this.on = true; $('codex').classList.add('on'); this.draw(); },   // 先開自己的角色
  close() { this.on = false; $('codex').classList.remove('on'); },
  draw() {
    // 角色分頁＝一排 40×40 頭像（多了左右捲），「遺物」固定最右
    const av = CHAR_IDS.map(ch => `<button class="cx-av${ch === this.tab ? ' on' : ''}" data-tab="${ch}"><canvas data-portrait="${ch}" data-bust="1"></canvas><span>${CHARS[ch].name}</span></button>`).join('');
    $('codex').innerHTML = `<div class="codex-box"><div class="codex-top"><h2>圖鑑</h2><div class="codex-tabs">${av}</div><button class="cx-tab${this.tab === 'relics' ? ' on' : ''}" data-tab="relics">遺物</button><button class="ghost" data-close>關閉（Esc）</button></div><div class="codex-body">${CODEX_TABS[this.tab].html()}</div></div>`;
    paintPortraits($('codex'), () => '#c8b898');
  },
};
// Esc 選單（戰鬥中、沒開牌組畫面時）：單人時整個遊戲停住（main.js 的 pump 不推模擬）；多人照跑、自己的角色站著
const GameMenu = {
  on: false,
  init() {
    $('pause').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (e.target.id === 'pause') return this.close();
      if (!b) return;
      if (b.dataset.go === 'resume') this.close();
      else if (b.dataset.go === 'settings') Settings.open();
      else if (b.dataset.go === 'codex') Codex.open();
      else if (b.dataset.go === 'quit') { const me = playerBySlot(Net.mySlot); this.close(); if (me) report(me, { k: 'quit' }); }
    });
    addEventListener('keydown', e => { if (!this.on) return; e.stopPropagation(); if (e.key === 'Escape') this.close(); }, true);
  },
  open() {
    this.on = true; Input.clear(); Input.keys = {}; Input.lmb = false;
    $('pause').innerHTML = `<div class="set-box"><h2>${Net.active() ? '選單' : '暫停'}</h2>${Net.active() ? '<p class="dim">多人時遊戲不會停</p>' : ''}
      <button class="btn main" data-go="resume">繼續（Esc）</button><button class="btn" data-go="codex">圖鑑</button><button class="btn" data-go="settings">設定</button>
      <hr class="sep">${Net.isClient() ? '<p class="dim">只有房主能結束這局</p>' : `<button class="btn quit" data-go="quit">結束這局${Net.active() ? '（全隊）' : ''}</button>`}</div>`;
    $('pause').classList.add('on');
  },
  close() { this.on = false; $('pause').classList.remove('on'); },
  paused() { return this.on && !Net.active(); },
};
const UI = {
  show(id) {
    for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id === id);
    $('tip').style.display = 'none';   // 換畫面：滑鼠下的卡片不見了，提示也收掉
    $('setBtn').style.display = ['none', 'title', 'menu', 'lobby'].includes(id) ? 'none' : '';   // 標題、選模式的設定在畫面裡；選角照設計稿不放
    if (id !== 'none') GameMenu.close();
  },   // 換畫面：滑鼠下的卡片不見了，提示也收掉

  // 標題：前面四個角色站在門口，按一下（滑鼠或任何鍵）進選模式
  title() {
    App.screen = 'title'; W.mode = 'idle';
    this.show('title');
    $('titleCard').innerHTML = cardHTML(baseCard(CHARS[CHAR_IDS[0]].basic), 'h');
    $('titleHeroes').innerHTML = TITLE_HEROES.map(([x, y], i) => `<i class="t-shadow" style="left:${x - 2}px;top:${y - 14}px"></i><canvas data-portrait="${CHAR_IDS[i]}" data-zoom="2.2" style="left:${x}px;top:${y - 202}px"></canvas>`).join('');
    paintPortraits($('titleHeroes'), () => '#c8b898');
  },

  menu(msg) {
    App.screen = 'menu'; W.mode = 'idle';
    this.show('menu');
    $('name').value = Lobby.myName;
    $('menuMsg').textContent = msg || '';
  },

  lobby() {
    App.screen = 'lobby'; W.mode = 'idle';
    $('bossInfo').innerHTML = `第 1 層的王：<b>${BOSSES[CFG.FLOORS[0].boss].name}</b>`;
    Lobby.myReady = false;
    this.show('lobby');
    if (!Net.active()) Lobby.list = [];
    if (Net.role === 'host') for (const e of Lobby.list) if (e.slot !== 1) e.ready = false;  // 回大廳要重新按準備
    Lobby.sendMine();
    this.renderChars(); this.renderLobby();
  },
  // 選角色：左邊名單（近戰、遠程各一欄，從 CHARS 長出來）、中間站台、右邊只放帶進戰鬥的東西
  renderChars() {
    const c = CHARS[Lobby.myChar], maxHp = Math.max(...CHAR_IDS.map(id => CHARS[id].hp)), maxSp = Math.max(...CHAR_IDS.map(id => CHARS[id].speed));
    const list = Object.keys(CHAR_GROUPS).map(g => `<div class="cs-grp"><span>${CHAR_GROUPS[g]}</span><div class="cs-rows">${CHAR_IDS.filter(id => CHARS[id].group === g).map(id =>
      `<div class="crow${id === Lobby.myChar ? ' on' : ''}" data-char="${id}"><canvas data-portrait="${id}" data-bust="1"></canvas><b>${CHARS[id].name}</b><span>${esc(CHARS[id].brief)}</span></div>`).join('')}</div></div>`).join('');
    const stat = (n, v, max, col) => `<div class="stat"><span>${n}</span><i style="--v:${Math.round(v / max * 100)}%;--c:${col}"></i><b>${v}</b></div>`;
    // 一張一張排（第幾張＝左鍵翻的順序），最後一張的重箭數字才對
    //   跟牌組面板同一排（接縫、一招的底線照 deckLinks），不能拖、不能翻面
    const D = c.start.flatMap(([k, n]) => Array(n).fill(k)).map((k, i) => Object.assign(baseCard(k), { u: i + 1 })), lk = deckLinks(D);
    const deck = D.map((x, i) => `<div class="slotw" data-slot="${x.u}"><span class="ord">${i ? i + 1 : '第 1 張'}</span>${cardHTML(x, 'h', '', '', '', { last: i === D.length - 1, lk: [!!lk[i - 1], !!lk[i]], where: `第 ${i + 1} 張` })}${i === D.length - 1 ? lapIcon(x) : ''}</div>`).join('');
    $('chars').innerHTML = `<div class="cs-list">${list}</div>
      <div class="cs-stage" style="--sig:${c.sig}"><div class="nm">${c.name}</div><div class="br">${CHAR_GROUPS[c.group]}・${esc(c.brief)}</div><div class="light"></div><div class="plat"></div><canvas class="hero" data-portrait="${Lobby.myChar}" data-zoom="1.4" data-foot="-0.06"></canvas></div>
      <div class="cs-info"><div class="role">${esc(c.role)}</div>${stat('血量', c.hp, maxHp, '#3fbf5f')}${stat('速度', c.speed, maxSp, '#9e9287')}
        <div class="skill"><span class="tg">右鍵</span><b>${c.rmb.name}</b><p>${esc(c.rmbText(c.rmb))}</p></div>
        <div class="skill"><span class="tg o">被動</span><p>${esc(c.passive.text())}</p></div>
        <div class="cs-sec"><b>起始牌組</b><span>左鍵照這個順序翻，翻完回到第一張</span></div><div class="hand-row cs-hand">${deck}</div><div class="hand-info">${INFO_EMPTY}</div>
        <div class="cs-pool">牌池 <b>${c.pool.length}</b> 張：升級、寶箱、商店從這裡拿（全部在圖鑑）</div></div>`;
    markChains($('chars').querySelector('.cs-hand'), lk);
    paintPortraits($('chars'), id => id === Lobby.myChar ? '#ffd84d' : '#c8b898');   // 選中的是金色版
  },
  renderLobby() {
    if (App.screen !== 'lobby') return;
    const me = Net.mySlot;
    const copy = Net.code && Net.active() ? `<button class="copy" data-copy>${performance.now() < (this.copiedT || 0) ? '已複製' : '複製'}</button>` : '';
    $('roomCode').innerHTML = Net.role === 'host' ? `房號 <b>${Net.code || '…'}</b>` + copy : Net.role === 'client' ? `房間 <b>${Net.code}</b>` + copy : '';   // 單人不顯示房號
    $('team').innerHTML = Lobby.list.map(e => `<div class="mate" style="--mc:${CFG.COLORS[(e.slot - 1) % 4]}"><b>${esc(e.name)}${e.slot === me ? '（你）' : ''}</b><span>${CHARS[e.char].name}</span>${e.slot === 1 && Net.active() ? '<i>房主</i>' : e.ready ? '<i class="ok">準備好了</i>' : Net.active() ? '<i>選角色中</i>' : '<i class="ok">準備好了</i>'}</div>`).join('')
      + (Net.active() ? '<div class="mate wait">等待隊友</div>'.repeat(Math.max(0, CFG.MAX_PLAYERS - Lobby.list.length)) : '');
    const btn = $('go');
    if (Net.isClient()) { btn.textContent = Lobby.myReady ? '取消準備' : '準備好了'; btn.disabled = false; }
    else { const wait = Lobby.list.filter(e => e.slot !== 1 && !e.ready).length; btn.textContent = wait ? `等 ${wait} 人準備` : '出發'; btn.disabled = !!wait; }
  },

  result() {
    App.screen = 'result';
    this.show('result');
    const r = W.result || { win: false, t: W.t, bossLeft: 1, wave: 0 };
    const lastBoss = BOSSES[CFG.FLOORS[CFG.FLOORS.length - 1].boss].name;
    $('resTitle').textContent = r.win ? '通關' : '全滅';
    const rm = Run.rooms[r.room], where = r.win ? '' : rm && ROOM_KINDS[rm.kind].boss ? `王還剩 ${Math.round(r.bossLeft * 100)}% 血` : `倒在${rm ? ROOM_KINDS[rm.kind].name + '房' : '起點'}`;
    $('resSub').textContent = `${r.win ? `打倒${lastBoss}` : where}・第 ${(r.floor || 0) + 1}／${CFG.FLOORS.length} 層・${fmtTime(r.t)}`;
    // 每個人一塊：傷害、幫隊友多打、被打、倒地、上的狀態、最後的牌組（牌圖）
    $('resTable').innerHTML = W.players.map(p => {
      const s = W.stats[p.slot] || { dmg: 0, assist: 0, poison: 0, taken: 0, downs: 0, status: {} }, t = s.status || {};
      const tags = [['易傷', t.vuln, STATUS_C.vuln], ['虛弱', t.weak, STATUS_C.weak], ['毒', t.poison, STATUS_C.poison], ['冰', t.chill, STATUS_C.chill], ['電', t.shock, STATUS_C.shock], ['力量', t.str, STATUS_C.str]].filter(x => x[1]).map(([n, v, c]) => `<span style="color:${c}">${n}×${v}</span>`).join(' ');
      const D = deckOf(p.slot);
      return `<div class="rp" style="--mc:${p.color}"><div class="nm">${esc(p.name)}<small>${CHARS[p.char].name}</small></div>
        <div class="big">${Math.round(s.dmg)}<small>傷害</small></div>
        ${W.players.length > 1 ? `<div class="ln as"><span>幫隊友多打</span><b>${Math.round(s.assist)}</b></div>` : ''}
        <div class="ln"><span>其中毒</span><b>${Math.round(s.poison)}</b></div>
        <div class="ln"><span>被打／倒地</span><b>${Math.round(s.taken)}／${s.downs}</b></div>
        <div class="ln"><span>上的狀態</span><b>${tags || '—'}</b></div>
        <div class="ln"><span>牌組</span><b>${D.length} 張</b></div>
        <div class="arts">${D.map(c => `<img src="${cardArtURL(c)}" title="${esc(cardName(c))}">`).join('')}</div></div>`;
    }).join('');
    $('again').style.display = Net.isClient() ? 'none' : '';
    $('resWait').style.display = Net.isClient() ? '' : 'none';
  },

  init() {
    $('name').addEventListener('input', e => { Lobby.myName = e.target.value.trim().slice(0, 10) || '玩家'; store.set('name', Lobby.myName); });
    $('codexBtn').onclick = () => Codex.open();
    $('menuSet').onclick = () => Settings.open();
    $('toTitle').onclick = () => this.title();
    $('title').onclick = () => this.menu();
    addEventListener('keydown', e => { if (App.screen === 'title' && !e.repeat) this.menu(); });
    for (const e of document.querySelectorAll('[data-end]')) e.style.setProperty('--st', endFill(e.dataset.end));   // 標題、選模式的牌：接口照骨牌的顏色
    $('mCols').innerHTML = CFG.COLORS.slice(0, CFG.MAX_PLAYERS).map(c => `<i style="--c:${c}"></i>`).join('') + `最多 ${CFG.MAX_PLAYERS} 人`; $('tMax').textContent = CFG.MAX_PLAYERS;
    const fit = () => document.documentElement.style.setProperty('--ts', Math.min(innerWidth / 1600, innerHeight / 900));   // 標題、選模式、選角照 1600×900 排，整塊縮放
    fit(); addEventListener('resize', fit);
    $('solo').onclick = () => { Net.leave(); Net.mySlot = 1; this.lobby(); };
    $('hostBtn').onclick = () => { Net.host(); this.lobby(); };
    $('joinBtn').onclick = () => { const c = $('code').value.trim(); if (c.length < 4) { $('menuMsg').textContent = '請輸入 4 碼房號'; return; } Net.join(c); this.lobby(); };
    $('code').addEventListener('keydown', e => { if (e.key === 'Enter') $('joinBtn').click(); });
    $('back').onclick = () => { Net.leave(); this.menu(); };
    $('chars').onmouseover = e => { const box = $('chars').querySelector('.hand-info'); if (box) { const c = e.target.closest('[data-info]'); box.innerHTML = c ? c.dataset.info : INFO_EMPTY; } };   // 起始牌組：滑鼠停著寫那張的說明
    $('chars').onclick = e => {
      const c = e.target.closest('[data-char]'); if (!c) return;
      Lobby.myChar = c.dataset.char; Lobby.sendMine(); this.renderChars(); this.renderLobby();
    };
    $('go').onclick = () => {
      if (Net.isClient()) { Lobby.myReady = !Lobby.myReady; Lobby.sendMine(); this.renderLobby(); return; }
      App.startHost();
    };
    $('again').onclick = () => { Net.toLobby(); this.lobby(); };
    $('resMenu').onclick = () => { Net.leave(); this.menu(); };
    // 房號旁的「複製」：複製 4 碼，按鈕寫「已複製」1.2 秒
    $('roomCode').addEventListener('click', e => {
      if (!e.target.closest('[data-copy]') || !Net.code) return;
      const done = () => { this.copiedT = performance.now() + 1200; this.renderLobby(); setTimeout(() => this.renderLobby(), 1250); };
      const old = () => { const t = document.createElement('textarea'); t.value = Net.code; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (err) {} t.remove(); done(); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(Net.code).then(done, old); else old();
    });
    Net.onStatus = s => { $('netStatus').textContent = s; this.renderLobby(); };
    Net.onLobby = () => this.renderLobby();
    Net.onStart = roster => App.startFight(roster);
    Net.onToLobby = () => this.lobby();
    Net.onClose = why => this.menu(why);
    // 卡片的完整說明：滑鼠移上去才出現（大卡、面板下面的牌組本來就寫在卡上）；固定在那張牌正上方，不蓋住旁邊的牌（上面放不下就放下面）
    const tip = $('tip');
    addEventListener('mouseover', e => {
      const c = e.target.closest && e.target.closest('.card');
      if (!c || c.classList.contains('l') || c.classList.contains('h') || document.body.classList.contains('dragging')) { tip.style.display = 'none'; return; }
      const d = c.querySelector('.c-desc'), n = c.querySelector('.c-name');
      tip.innerHTML = `<b>${n ? n.textContent : ''}</b><br>${d ? d.textContent : ''}`; tip.style.display = 'block';
      const r = c.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
      tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
      tip.style.top = (r.top - h - 10 >= 8 ? r.top - h - 10 : r.bottom + 10) + 'px';
    });
  },
};
