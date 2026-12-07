// 機關盡出 · ui.js：選單、選角色（大廳）、結算畫面（HTML 疊在畫布上）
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
const UI = {
  show(id) { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id === id); },

  menu(msg) {
    App.screen = 'menu'; W.mode = 'idle';
    this.show('menu');
    $('name').value = Lobby.myName;
    $('menuMsg').textContent = msg || '';
  },

  lobby() {
    App.screen = 'lobby'; W.mode = 'idle';
    Lobby.myReady = false;
    this.show('lobby');
    if (!Net.active()) Lobby.list = [];
    if (Net.role === 'host') for (const e of Lobby.list) if (e.slot !== 1) e.ready = false;  // 回大廳要重新按準備
    Lobby.sendMine();
    this.renderChars(); this.renderLobby();
  },
  renderChars() {
    $('chars').innerHTML = CHAR_IDS.map(id => {
      const c = CHARS[id];
      return `<div class="char${id === Lobby.myChar ? ' on' : ''}" data-char="${id}"><div class="cn">${c.name}</div><div class="cr">${esc(c.role)}　血 ${c.hp}</div>${c.desc(c).map(t => `<div class="cd">${esc(t)}</div>`).join('')}</div>`;
    }).join('');
    const S = CFG.STATUS;
    $('statusInfo').innerHTML = '<b>共用狀態</b>（誰上的都對大家有效：我上易傷，你打也痛）' + [
      ['力量', STATUS_C.str, `每層每一下 +${S.str.per} 傷害，${S.str.dur} 秒`],
      ['護甲', STATUS_C.armor, `先扣護甲再扣血（最多 ${S.armor.max}）`],
      ['易傷', STATUS_C.vuln, `受到任何人的傷害 ×${S.vuln.mul}`],
      ['虛弱', STATUS_C.weak, `打人的傷害 ×${S.weak.mul}`],
      ['中毒', STATUS_C.poison, '每秒扣「層數」的血，然後少一層'],
    ].map(([n, c, d]) => `<div><span style="color:${c}">■ ${n}</span>：${d}</div>`).join('');
  },
  renderLobby() {
    if (App.screen !== 'lobby') return;
    const me = Net.mySlot;
    $('roomCode').innerHTML = Net.role === 'host' ? `房號 <b>${Net.code || '…'}</b>` : Net.role === 'client' ? `房間 <b>${Net.code}</b>` : '單人練習';
    $('team').innerHTML = Lobby.list.map(e => `<div class="mate"><span style="color:${CFG.COLORS[(e.slot - 1) % 4]}">${esc(e.name)}${e.slot === me ? '（你）' : ''}</span>　${CHARS[e.char].name} ${e.slot === 1 && Net.active() ? '<i>房主</i>' : e.ready ? '<i class="ok">準備好了</i>' : Net.active() ? '<i>選角色中</i>' : ''}</div>`).join('');
    const btn = $('go');
    if (Net.isClient()) { btn.textContent = Lobby.myReady ? '取消準備' : '準備好了'; btn.disabled = false; }
    else { const wait = Lobby.list.filter(e => e.slot !== 1 && !e.ready).length; btn.textContent = wait ? `等 ${wait} 人準備` : '出發！'; btn.disabled = !!wait; }
  },

  result() {
    App.screen = 'result';
    this.show('result');
    const r = W.result || { win: false, t: W.t, bossLeft: 1, wave: 0 };
    const lastBoss = BOSSES[CFG.CHAPTERS[CFG.CHAPTERS.length - 1].boss].name;
    $('resTitle').textContent = r.win ? `打倒${lastBoss}，通關！` : '全滅了…';
    $('resTitle').className = r.win ? 'win' : 'lose';
    const rm = Fac.rooms[Math.max(0, r.wave)], where = r.win ? '' : rm && rm.boss ? `王還剩 ${Math.round(r.bossLeft * 100)}% 血` : `倒在${rm ? rm.name : '第 1 間'}`;
    $('resSub').textContent = `${fmtTime(r.t)}　第 ${Fac.ch + 1}／${CFG.CHAPTERS.length} 章　${where}`;
    $('resTable').innerHTML = `<tr><th></th><th>角色</th><th>傷害</th><th>其中毒</th><th>幫隊友多打</th><th>上的狀態</th><th>被打</th><th>倒地</th></tr>` + W.players.map(p => {
      const s = W.stats[p.slot] || { dmg: 0, assist: 0, poison: 0, taken: 0, downs: 0, status: {} }, t = s.status || {};
      const tags = [['易傷', t.vuln, STATUS_C.vuln], ['虛弱', t.weak, STATUS_C.weak], ['毒', t.poison, STATUS_C.poison], ['力量', t.str, STATUS_C.str]].filter(x => x[1]).map(([n, v, c]) => `<span style="color:${c}">${n}×${v}</span>`).join(' ');
      return `<tr><td style="color:${p.color}">${esc(p.name)}</td><td>${CHARS[p.char].name}</td><td>${Math.round(s.dmg)}</td><td>${Math.round(s.poison)}</td><td><b>${Math.round(s.assist)}</b></td><td>${tags || '—'}</td><td>${Math.round(s.taken)}</td><td>${s.downs}</td></tr>`;
    }).join('');
    $('again').style.display = Net.isClient() ? 'none' : '';
    $('resWait').style.display = Net.isClient() ? '' : 'none';
  },

  init() {
    $('name').addEventListener('input', e => { Lobby.myName = e.target.value.trim().slice(0, 10) || '玩家'; store.set('name', Lobby.myName); });
    $('solo').onclick = () => { Net.leave(); Net.mySlot = 1; this.lobby(); };
    $('hostBtn').onclick = () => { Net.host(); this.lobby(); };
    $('joinBtn').onclick = () => { const c = $('code').value.trim(); if (c.length < 4) { $('menuMsg').textContent = '請輸入 4 碼房號'; return; } Net.join(c); this.lobby(); };
    $('code').addEventListener('keydown', e => { if (e.key === 'Enter') $('joinBtn').click(); });
    $('back').onclick = () => { Net.leave(); this.menu(); };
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
    Net.onStatus = s => { $('netStatus').textContent = s; this.renderLobby(); };
    Net.onLobby = () => this.renderLobby();
    Net.onStart = roster => App.startFight(roster);
    Net.onToLobby = () => this.lobby();
    Net.onClose = why => this.menu(why);
  },
};
