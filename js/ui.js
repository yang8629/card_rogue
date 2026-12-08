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
const UI = {
  show(id) { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id === id); $('tip').style.display = 'none'; },   // 換畫面：滑鼠下的卡片不見了，提示也收掉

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
  // 選角色：角色本人（畫布畫的，跟遊戲裡同一個 drawHero）、血量和速度條、起始牌組（卡片）、右鍵技能
  renderChars() {
    const maxHp = Math.max(...CHAR_IDS.map(id => CHARS[id].hp)), maxSp = Math.max(...CHAR_IDS.map(id => CHARS[id].speed));
    $('chars').innerHTML = CHAR_IDS.map(id => {
      const c = CHARS[id];
      const deck = c.start.map(([k, n]) => `${cardHTML(baseCard(k), 's')}<span class="n">×${n}</span>`).join('');
      const stat = (n, v, max, col) => `<div class="stat"><span>${n}</span><i style="--v:${Math.round(v / max * 100)}%;--c:${col}"></i><span>${v}</span></div>`;
      return `<div class="char${id === Lobby.myChar ? ' on' : ''}" data-char="${id}">
        <div class="portrait"><canvas data-portrait="${id}" width="300" height="300" style="width:130px;height:130px"></canvas></div>
        <div class="cn">${c.name}<small>牌池 ${c.pool.length} 種</small></div>
        <div class="cr">${esc(c.role)}</div>
        ${stat('血量', c.hp, maxHp, '#6bff8f')}${stat('速度', c.speed, maxSp, '#e6b450')}
        <div class="deck">${deck}</div>
        <div class="skill"><b>右鍵 ${c.rmb.name}</b>　${esc(c.rmbText(c.rmb))}</div>
        <div class="skill"><b>被動</b>　${esc(c.passive.text())}</div></div>`;
    }).join('');
    for (const cv of document.querySelectorAll('[data-portrait]')) {
      const ctx = cv.getContext('2d'), id = cv.dataset.portrait;
      ctx.setTransform(5, 0, 0, 5, 0, 0);
      drawHero(ctx, { aim: 0.5, color: id === Lobby.myChar ? '#ffd84d' : '#c8b898', char: id, r: 16 }, 30, 50, true, null);
    }
  },
  renderLobby() {
    if (App.screen !== 'lobby') return;
    const me = Net.mySlot;
    $('roomCode').innerHTML = Net.role === 'host' ? `房號 <b>${Net.code || '…'}</b>` : Net.role === 'client' ? `房間 <b>${Net.code}</b>` : '單人練習';
    $('team').innerHTML = Lobby.list.map(e => `<div class="mate" style="--mc:${CFG.COLORS[(e.slot - 1) % 4]}"><b>${esc(e.name)}${e.slot === me ? '（你）' : ''}</b>　${CHARS[e.char].name}${e.slot === 1 && Net.active() ? '<i>房主</i>' : e.ready ? '<i class="ok">準備好了</i>' : Net.active() ? '<i>選角色中</i>' : '<i class="ok">單人</i>'}</div>`).join('');
    const btn = $('go');
    if (Net.isClient()) { btn.textContent = Lobby.myReady ? '取消準備' : '準備好了'; btn.disabled = false; }
    else { const wait = Lobby.list.filter(e => e.slot !== 1 && !e.ready).length; btn.textContent = wait ? `等 ${wait} 人準備` : '出發！'; btn.disabled = !!wait; }
  },

  result() {
    App.screen = 'result';
    this.show('result');
    const r = W.result || { win: false, t: W.t, bossLeft: 1, wave: 0 };
    const lastBoss = BOSSES[CFG.FLOORS[CFG.FLOORS.length - 1].boss].name;
    $('resTitle').textContent = r.win ? `打倒${lastBoss}，通關！` : '全滅了…';
    $('resTitle').className = r.win ? 'win' : 'lose';
    const rm = Run.rooms[r.room], where = r.win ? '' : rm && ROOM_KINDS[rm.kind].boss ? `王還剩 ${Math.round(r.bossLeft * 100)}% 血` : `倒在${rm ? ROOM_KINDS[rm.kind].name + '房' : '起點'}`;
    $('resSub').textContent = `${fmtTime(r.t)}　第 ${(r.floor || 0) + 1}／${CFG.FLOORS.length} 層　${where}`;
    // 每個人一塊：傷害、幫隊友多打、被打、倒地、上的狀態、最後的牌組（牌圖）
    $('resTable').innerHTML = W.players.map(p => {
      const s = W.stats[p.slot] || { dmg: 0, assist: 0, poison: 0, taken: 0, downs: 0, status: {} }, t = s.status || {};
      const tags = [['易傷', t.vuln, STATUS_C.vuln], ['虛弱', t.weak, STATUS_C.weak], ['毒', t.poison, STATUS_C.poison], ['力量', t.str, STATUS_C.str]].filter(x => x[1]).map(([n, v, c]) => `<span style="color:${c}">${n}×${v}</span>`).join(' ');
      const D = deckOf(p.slot);
      return `<div class="rp" style="--mc:${p.color}"><div class="nm">${esc(p.name)}<small>${CHARS[p.char].name}</small></div>
        <div class="big">${Math.round(s.dmg)}<small>傷害</small></div>
        <div class="ln as"><span>幫隊友多打</span><b>${Math.round(s.assist)}</b></div>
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
    // 卡片的完整說明：滑鼠移上去才出現（大卡本來就寫在卡上）
    const tip = $('tip');
    addEventListener('mouseover', e => {
      const c = e.target.closest && e.target.closest('.card');
      if (!c || c.classList.contains('l')) { tip.style.display = 'none'; return; }
      const d = c.querySelector('.c-desc'), n = c.querySelector('.c-name');
      tip.innerHTML = `<b>${n ? n.textContent : ''}</b><br>${d ? d.textContent : ''}`; tip.style.display = 'block';
      tip.style.left = Math.min(innerWidth - 300, e.clientX + 16) + 'px'; tip.style.top = Math.min(innerHeight - 120, e.clientY + 16) + 'px';
    });
    addEventListener('mousemove', e => { if (tip.style.display === 'block') { tip.style.left = Math.min(innerWidth - 300, e.clientX + 16) + 'px'; tip.style.top = Math.min(innerHeight - 120, e.clientY + 16) + 'px'; } });
  },
};
