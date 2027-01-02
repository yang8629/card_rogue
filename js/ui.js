// DECKSTRIKE · ui.js：選單、選角色（大廳）、結算畫面（HTML 疊在畫布上）
'use strict';

const store = {
  get(k, d) { try { const v = localStorage.getItem('bossdump.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('bossdump.' + k, JSON.stringify(v)); } catch (e) {} },
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const okChar = c => (CHARS[c] ? c : 'blade');

// 名單：每個人的名字、角色、場外成長（房主是正本，廣播給大家）
const Lobby = {
  list: [],
  myName: (n => (n === '玩家' ? '' : n))(store.get('name', '')),   // 沒取＝空的；以前沒取會存成「玩家」
  myChar: okChar(store.get('char', 'blade')),
  set(slot, name, char, meta) {   // meta：場外成長帶進來的（meta.js cleanMeta 夾過）
    const e = { slot, name: String(name || '').slice(0, 10), char: okChar(char), meta: cleanMeta(meta) };
    const i = this.list.findIndex(x => x.slot === slot);
    if (i >= 0) this.list[i] = e; else this.list.push(e);
    this.list.sort((a, b) => a.slot - b.slot);
  },
  remove(slot) { this.list = this.list.filter(x => x.slot !== slot); },
  sendMine() {
    store.set('name', this.myName); store.set('char', this.myChar);
    if (Net.isClient()) Net.send({ t: 'load', name: this.myName, char: this.myChar, meta: Save.meta(this.myChar) });
    else { this.set(Net.mySlot, this.myName, this.myChar, Save.meta(this.myChar)); Net.broadcastLobby(); }
  },
  // 顯示的名字：沒取就用角色名；跟別人撞名（同角色）加 1P、2P（第幾位，跟玩家顏色同一個順序）
  nameOf(e) {
    const base = x => x.name || CHARS[x.char].name;
    return e.name || base(e) + (this.list.some(x => x.slot !== e.slot && base(x) === base(e)) ? ` ${e.slot}P` : '');
  },
  roster() { return this.list.map(e => ({ slot: e.slot, name: this.nameOf(e), char: e.char, meta: e.meta, grade: Save.d.grade })); },   // grade 房主選的級數（worldStart 只看第一個人的、再夾一次）
};

const $ = id => document.getElementById(id);
// 設定畫面的每一項：選項（顯示的字、值）、現在是哪個、選了做什麼
const SETTINGS = [
  { name: '音效', opts: [['開', 0], ['關', 1]], get: () => (Sfx.mute ? 1 : 0), set: v => Sfx.setMute(v) },
];
// 角色像素圖：畫布照螢幕點開、每格整數點（不縮放，像素才不糊）；畫布比寬高，高帽子、往上舉的武器才不會頂到上緣
//   data-foot：腳在畫布下緣往下多少；data-zoom：再放大幾倍；data-bust：小頭像（照 BUST 對齊眼睛裁、不畫武器）
// 整隻放進格子（圖鑑）：先畫一次量出實際大小（帽子、武器都算），放大到放得下的整數倍（data-max 是上限：同一格換人時身體一樣大），大的縮小，不裁；左右置中、腳踩在底
function fitPortrait(cv, draw) {
  const d = devicePixelRatio || 1, n = Math.round(cv.clientWidth * d), m = Math.round(cv.clientHeight * d), pad = 2 * d, u = CFG.VIEW.worldPx, big = newCv(320, 320), g = big.getContext('2d');
  g.setTransform(u, 0, 0, u, 0, 0); draw(g, 160 / u, 200 / u);
  const q = g.getImageData(0, 0, 320, 320).data; let x0 = 320, y0 = 320, x1 = 0, y1 = 0;
  for (let i = 0; i < 320 * 320; i++) if (q[i * 4 + 3] > 200) { const x = i % 320, y = i / 320 | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, z = Math.min((n - pad * 2) / w, (m - pad * 2) / h), k = z >= 1 ? Math.min(+(cv.dataset.max || 9), Math.floor(z)) : z;
  cv.width = n; cv.height = m; const ctx = cv.getContext('2d'); ctx.setTransform(u * k, 0, 0, u * k, Math.round((n - w * k) / 2 - x0 * k), Math.round(m - pad - (y1 + 1) * k)); draw(ctx, 160 / u, 200 / u);
}
function repaintPortraits() { for (const cv of document.querySelectorAll('[data-portrait][data-col]')) if (cv.clientWidth) paintPortraits([cv], () => cv.dataset.col); }   // 畫布被清空過：看得到的重畫（藏著的打開時會自己畫）
function paintPortraits(root, colOf) {
  for (const cv of root.querySelectorAll ? root.querySelectorAll('[data-portrait]') : root) {
    const id = cv.dataset.portrait; cv.dataset.col = colOf(id); const d = devicePixelRatio || 1, n = Math.round(cv.clientWidth * d) || 192, m = Math.round(cv.clientHeight * d) || 256, bust = !!cv.dataset.bust;
    if (cv.dataset.fit) { fitPortrait(cv, (g, x, y) => drawHero(g, { aim: 0.5, color: colOf(id), char: id, r: 16, bare: cv.dataset.fit === 'bare' ? 1 : 0 }, x, y, true, null)); continue; }
    const k = bust ? Math.max(1, Math.round(n / (CFG.VIEW.worldPx * BUST.span * 16))) : Math.max(1, Math.floor(n / 64 * +(cv.dataset.zoom || 1))), s = CFG.VIEW.worldPx * k, L = n / s;
    cv.width = n; cv.height = m; const ctx = cv.getContext('2d'); ctx.setTransform(s, 0, 0, s, 0, 0);
    const p = { aim: 0.5, color: colOf(id), char: id, r: 16, bare: bust ? 1 : 0, look: cv.dataset.look ? JSON.parse(cv.dataset.look) : null };
    if (bust) drawHero(ctx, p, L / 2, m / s * BUST.eye + heroEyeUp(16), true, null);
    else drawHero(ctx, p, L * 0.4, m / s + L * +(cv.dataset.foot || -0.125), true, null);
  }
}
// 標題畫面站在門口的角色：腳底的位置（照設計稿 1600×900）
const TITLE_HEROES = [[456, 718], [636, 734], [820, 734], [1000, 718]];
// 備份碼（save.js）：複製出來、貼到別台電腦；貼上先給看是什麼再換（會蓋掉現在的進度）
const Settings = {
  on: false, bak: null, msg: '',   // bak：貼上來、還沒確定要換的那份
  init() {
    $('setBtn').onclick = e => { e.currentTarget.blur(); this.open(); };   // 戰鬥中藏起來（左上放血量），從 Esc 選單進
    $('settings').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (e.target.id === 'settings' || (b && b.dataset.close != null)) return this.close();
      if (b && b.dataset.bk) return this.backup(b.dataset.bk);
      if (b && b.dataset.set != null) { SETTINGS[+b.dataset.set].set(+b.dataset.v); this.draw(); }
    });
    // 開著時按鍵不給遊戲（不會邊看設定邊走路）；Esc 關掉
    addEventListener('keydown', e => { if (!this.on) return; e.stopImmediatePropagation(); if (e.key === 'Escape') this.close(); }, true);   // Immediate：不然 Esc 會連後面的選單一起關
  },
  backup(k) {
    const say = d => `${d.souls} 魂、角色最高 ${Math.max(...CHAR_IDS.map(c => lvOf(d.xp[c])))} 級`;
    if (k === 'copy') return copyText(Save.code(), () => { this.msg = '已複製，貼到別台電腦的這裡'; this.draw(); });
    if (k === 'read') { this.code = $('bakCode').value; const d = Save.read(this.code); this.bak = d; this.msg = d ? `這份：${say(d)}。會蓋掉現在的（${say(Save.d)}）` : '這串看不懂，沒有複製完整？'; }
    if (k === 'use') { Save.restore(this.code); this.bak = null; this.msg = '換好了'; if (Run.hut && App.screen === 'fight') Lobby.sendMine(); }
    this.draw();
  },
  open() { this.on = true; this.bak = null; this.msg = ''; $('settings').classList.add('on'); this.draw(); },
  close() { this.on = false; $('settings').classList.remove('on'); },
  draw() {
    const rows = SETTINGS.map((S, i) => `<div class="set-row"><span>${S.name}</span><div class="set-opts">${S.opts.map(([t, v]) => `<button class="${S.get() === v ? 'on' : ''}" data-set="${i}" data-v="${v}">${t}</button>`).join('')}</div></div>`).join('');
    $('settings').innerHTML = `<div class="set-box"><h2>設定</h2>${rows}<div class="set-row"><span>進度備份</span><div class="set-opts"><button data-bk="copy">複製備份碼</button></div></div>
      <div class="set-row"><input id="bakCode" placeholder="貼上備份碼"><div class="set-opts">${this.bak ? '<button data-bk="use">換成這份</button>' : '<button data-bk="read">讀取</button>'}</div></div>${this.msg ? `<p class="dim">${esc(this.msg)}</p>` : ''}<button class="ghost" data-close><span class="key">Esc</span> 關閉</button></div>`;
  },
};
// 圖鑑（Esc 選單裡）：每個角色一頁（右鍵、右鍵升級、被動、全部的牌），最後一頁遺物；開著時 Esc 回到選單
const chip = (col, art, name, text) => `<div class="relic chip" style="--rc:${col}"><img class="r-art" src="${art}" alt=""><div><b>${name}</b><span>${esc(text)}</span></div></div>`;
const codexChar = ch => {
  const c = CHARS[ch], ids = [...new Set([c.basic].concat(c.pool))];
  const ups = Object.values(RMB_UPS).filter(u => u.ch === ch);
  // 左：角色像素圖、右鍵、被動、右鍵升級、滑鼠停著那張的說明；右：招式用牌組小牌排開（張數不限，往下捲）
  return `<div class="cx-char"><div class="cx-side"><div class="cx-scroll"><canvas class="cx-hero" data-portrait="${ch}" data-fit="1" data-max="2"></canvas>
    <div class="sec">右鍵、被動</div><div class="relics">${chip(UP_COL, relicArtURL('_up'), '右鍵 ' + c.rmb.name, c.rmbText(rmbDef({ char: ch, slot: 0 })))}${chip('#cfe4ff', relicArtURL('_pas'), '被動', c.passive.text())}</div>
    ${ups.length ? `<div class="sec">右鍵升級</div><div class="relics">${ups.map(u => chip(UP_COL, relicArtURL('_up'), u.name, u.text(c.rmb))).join('')}</div>` : ''}
    <div class="sec">強化<small>1 級的數字</small></div><div class="relics">${Object.keys(BOOSTS).map(id => chip('#e6b450', boostIconURL(id), BOOSTS[id].name, `左鍵：${BOOSTS[id].l(BOOSTS[id].v[0])}；右鍵：${boostRText(id, boostRV(id, ch)[0], ch)}`)).join('')}</div>
    </div></div>
    <div class="cx-cards"><div class="sec">${ids.length} 招</div><div class="hand-row">${ids.map(id => cardHTML(baseCard(id), 'h', '', '', '', { ch })).join('')}</div></div><div class="hand-info">${INFO_EMPTY}</div></div>`;
};
const CODEX_TABS = Object.assign(
  Object.fromEntries(CHAR_IDS.map(ch => [ch, { html: () => codexChar(ch) }])),
  { relics: { html: () => `<div class="relics">${RELIC_IDS.map(id => chip(RELICS[id].col, relicArtURL(id), RELICS[id].name, RELICS[id].text() + (RELICS[id].cost ? `。代價：${RELICS[id].cost()}` : ''))).join('')}</div>` } },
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
    const av = CHAR_IDS.map(ch => `<button class="cx-av${ch === this.tab ? ' on' : ''}" data-tab="${ch}"><canvas data-portrait="${ch}" data-fit="bare"></canvas><span>${CHARS[ch].name}</span></button>`).join('');
    $('codex').innerHTML = `<div class="codex-box"><div class="codex-top"><h2>圖鑑</h2><div class="codex-tabs">${av}</div><button class="cx-tab${this.tab === 'relics' ? ' on' : ''}" data-tab="relics">遺物</button><button class="ghost" data-close><span class="key">Esc</span> 關閉</button></div><div class="codex-body">${CODEX_TABS[this.tab].html()}</div></div>`;
    paintPortraits($('codex'), () => '#c8b898');
    for (const e of $('codex').querySelectorAll('.cx-scroll, .cx-cards')) { const f = () => e.classList.toggle('more', e.scrollTop + e.clientHeight < e.scrollHeight - 4); e.onscroll = f; f(); }   // 下面還有：下緣淡出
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
      else if (b.dataset.go === 'menu') { this.close(); Net.leave(); UI.menu(); }
      else if (b.dataset.go === 'hut') { this.close(); App.toHut(); }
      else if (b.dataset.go === 'quit') { const me = playerBySlot(Net.mySlot); this.close(); if (me) report(me, { k: 'quit' }); }
    });
    addEventListener('keydown', e => { if (!this.on) return; e.stopPropagation(); if (e.key === 'Escape') this.close(); }, true);
  },
  open() {
    this.on = true; Input.clear(); Input.keys = {}; Input.lmb = false;
    $('pause').innerHTML = `<div class="set-box"><h2>${Net.active() ? '選單' : '暫停'}</h2>${Net.active() ? '<p class="dim">多人時遊戲不會停</p>' : ''}
      <button class="btn main" data-go="resume"><span class="key">Esc</span> 繼續</button><button class="btn" data-go="codex">圖鑑</button><button class="btn" data-go="settings">設定</button>
      <hr class="sep">${Run.hut ? `<button class="btn quit" data-go="menu">${Net.role === 'host' ? '關掉房間' : '回選模式'}</button>` : Run.train ? '<button class="btn quit" data-go="hut">回小屋</button>' : Net.isClient() ? '<button class="btn quit" data-go="menu">離開這局</button><p class="dim">只有你離開，其他人繼續打</p>' : `<button class="btn quit" data-go="quit">結束這局${Net.active() ? '（全隊）' : ''}</button>`}</div>`;
    $('pause').classList.add('on');
  },
  close() { this.on = false; $('pause').classList.remove('on'); },
  paused() { return HostGone.on || this.on && !Net.active(); },   // 房主離開的框開著：停在那一格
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
    $('titleHeroes').innerHTML = TITLE_HEROES.map(([x, y], i) => `<i class="t-shadow" style="left:${x - 2}px;top:${y - 14}px"></i><canvas data-portrait="${CHAR_IDS[i]}" data-zoom="1.32" data-foot="-0.075" style="left:${x - 39}px;top:${y - 202}px"></canvas>`).join('');
    paintPortraits($('titleHeroes'), () => '#c8b898');
  },

  menu(msg) {
    App.screen = 'menu'; W.mode = 'idle';
    this.show('menu'); paintPortraits($('menu'), () => '#c8b898');
    $('name').value = Lobby.myName;
    $('menuMsg').textContent = msg || '';
  },

  // 換角色（小屋的銅鏡）：左邊名單（近戰、遠程各一欄，從 CHARS 長出來）、中間站台（等級、帶著的遺物）、右邊帶進戰鬥的東西（三種打法在這裡換）、下面一排每一級給什麼（滑鼠停著看那一級，HutUI.lvSee）。HutUI.pick＝正在看哪個，按「換成…」才換
  renderChars() {
    const ch = HutUI.pick || Lobby.myChar, c = CHARS[ch], maxHp = Math.max(...CHAR_IDS.map(charHp)), maxSp = Math.max(...CHAR_IDS.map(id => CHARS[id].speed));
    const list = Object.keys(CHAR_GROUPS).map(g => `<div class="cs-grp"><span>${CHAR_GROUPS[g]}</span><div class="cs-rows">${CHAR_IDS.filter(id => CHARS[id].group === g).map(id =>
      `<div class="crow${id === ch ? ' on' : ''}" data-char="${id}"><canvas data-portrait="${id}" data-bust="1"></canvas><b>${CHARS[id].name}</b><span>${esc(CHARS[id].brief)}</span><i class="clv">${Save.lv(id)} 級</i>${id === Lobby.myChar ? '<em class="cnow">現在</em>' : ''}</div>`).join('')}</div></div>`).join('');
    const stat = (n, v, max, col) => `<div class="stat"><span>${n}</span><i style="--v:${Math.round(v / max * 100)}%;--c:${col}"></i><b>${v}</b></div>`;
    // 一張一張排（第幾張＝左鍵翻的順序），照開局的左鍵排（startRows）
    const lv = Save.lv(ch), xp = Save.d.xp[ch] || 0, pick = Save.d.pick[ch] || {}, two = lv >= META.at.start2, s2 = two && pick.s2 ? 1 : 0, S = CHAR_META[ch].start, T = lvTrack(ch), see = T[(HutUI.lvSee || Math.min(META.maxLv, lv + 1)) - 1], alt = k => (lv >= META.at[k] && pick.alt && pick.alt[k] ? 1 : 0);
    const D = [...startRows(ch).left, ...(s2 ? S.map(id => makeCard(id)) : [])].map((x, i) => Object.assign(x, { u: i + 1 }));
    const deck = D.map((x, i) => `<div class="slotw" data-slot="${x.u}"><span class="ord">${i ? i + 1 : '第 1 招'}</span>${cardHTML(x, 'h', '', '', '', { row: D, where: `第 ${i + 1} 招`, ch })}</div>`).join('');
    const lines = s => s.replace('・冷卻', '；冷卻').split(/[；。]/).filter(Boolean).map(x => `<span>${esc(x)}</span>`).join('');   // 一句一行
    // 打法三排：原本的／新的，選中的金框；還沒到的鎖著，寫幾級
    const way = k => { const N = ALT[ch][k], l = META.at[k], open = lv >= l, on = alt(k), t = N.text(N); return `<div class="way${open ? '' : ' lock'}"><span class="tg o">${{ dash: '衝刺', trait: '特色', fin: '收尾' }[k]}</span><div class="s2t"><button class="${on ? '' : 'on'}" data-way="${k},0">原本的</button><button class="${on ? 'on' : ''}" data-way="${k},1">${open ? `${ALT_ICO[ch][k]}${N.name}` : `${l} 級解鎖`}</button></div><p>${on ? t : open ? altOld(ch, k) : `${N.name}：${t}`}</p></div>`; };
    $('chars').innerHTML = `<div class="cs-list">${list}</div>
      <div class="cs-stage" style="--sig:${c.sig}"><div class="nm">${c.name}</div><div class="br">${CHAR_GROUPS[c.group]}・${esc(c.brief)}</div>
        <div class="slv"><b>${lv} 級</b><i class="gbar"><i style="width:${xpBar(xp).k}%"></i></i><span>${lv < META.maxLv ? `還差 ${xpBar(xp).left}` : '練滿了'}</span></div>
        <div class="light"></div><div class="plat"></div><canvas class="hero" data-portrait="${ch}" data-zoom="1.05" data-foot="-0.145" data-look='${JSON.stringify({ t: lvLook(lv), nd: alt('dash'), nt: alt('trait') })}'></canvas>
        ${pick.relic ? `<div class="srl"><span class="gi"><img src="${relicArtURL(pick.relic, 48)}" alt=""></span><b>${RELICS[pick.relic].name}</b><small>在遺物架換</small></div>` : ''}</div>
      <div class="cs-info"><div class="role">${esc(c.role)}</div>${stat('血量', charHp(ch), maxHp, '#3fbf5f')}${stat('速度', c.speed, maxSp, '#9e9287')}
        <div class="skill"><span class="tg">右鍵</span><b>${c.rmb.name}</b><p class="two">${lines(c.rmbText(rmbDef({ char: ch, slot: 0 })))}</p></div>
        <div class="ways">${ALT_KINDS.map(way).join('')}<div class="way${lv >= META.at.ult ? '' : ' lock'}"><span class="tg o">大招</span><span class="ub">${PIX_ULT[ch]}${c.ult.name}</span><p>${lv < META.at.ult ? `${META.at.ult} 級解鎖：` : ''}${lv >= META.at.ultUp ? ULT_UP_TXT[ch] : ULT_TXT[ch]}</p></div></div>
        <div class="cs-sec"><b>起始牌組</b>${two ? `<div class="s2t"><button class="${s2 ? '' : 'on'}" data-s2="0">原本的</button><button class="${s2 ? 'on' : ''}" data-s2="1">一開始就有${FIN_COLS[CARD_COL[S[0]]].cn}串</button></div>` : ''}<span>${s2 ? '進去不能再選牌' : two ? '進去後再選一張' : `進去後從紅、藍、黃${lv >= META.at.pick4 ? '（多一張可選）' : ''}再選一張`}</span></div><div class="cs-start${D.length > 2 ? ' three' : ''}"><div class="hand-row cs-hand">${deck}</div><div class="hand-info">${INFO_EMPTY}</div></div></div>
      <div class="lvs"><div class="say"><b>${see.l} 級</b>${see.l > lv ? '<em>還沒到</em>' : ''}<span>${see.t}</span></div><div class="row">${T.map(q => `<div class="lc${q.l <= lv ? ' got' : ''}${q.l === lv + 1 ? ' nx' : ''}${q === see ? ' see' : ''}${q.k === 1 ? ' sw' : ''}" data-lc="${q.l}"><i>${q.l}</i><span class="gi">${q.ic}</span>${q.k === 1 ? '<u></u>' : ''}<b>${q.n}</b></div>`).join('')}</div></div>`;
    for (const e of $('chars').querySelectorAll('.cs-start.three .c-shape')) e.textContent = e.textContent.split('・')[0];   // 三張並排比較窄：只寫形狀
    $('go').textContent = ch === Lobby.myChar ? '就用這個' : `換成${c.name}`;
    paintPortraits($('chars'), id => id === ch ? '#ffd84d' : '#c8b898');   // 選中的是金色版
  },
  result() {
    App.screen = 'result';
    this.show('result');
    const r = W.result || { win: false, t: W.t, bossLeft: 1, wave: 0 };
    $('resTitle').textContent = r.win ? '通關' : W.players.length > 1 ? '全滅' : '倒下了';
    const rm = Run.rooms[r.room], where = r.win ? '' : rm && ROOM_KINDS[rm.kind].boss ? `王還剩 ${Math.round(r.bossLeft * 100)}% 血` : `倒在${rm ? ROOM_KINDS[rm.kind].name + '房' : '起點'}`;
    $('resSub').textContent = `${r.win ? `打倒${BOSSES[r.boss].name}` : where}・第 ${(r.floor || 0) + 1}／${CFG.FLOORS.length} 層・${fmtTime(r.t)}`;
    // 每個人一塊：傷害、幫隊友多打、被打、倒地、上的狀態、最後的牌組（牌圖）
    $('resTable').innerHTML = W.players.map(p => {
      const s = W.stats[p.slot] || { dmg: 0, assist: 0, poison: 0, taken: 0, downs: 0, status: {} }, t = s.status || {};
      const tags = [['易傷', t.vuln, STATUS_C.vuln], ['虛弱', t.weak, STATUS_C.weak], ['毒', t.poison, STATUS_C.poison], ['冰', t.chill, STATUS_C.chill], ['電', t.shock, STATUS_C.shock], ['暈', t.stun, TRAITS.stun.col]].filter(x => x[1]).map(([n, v, c]) => `<span style="color:${c}">${n}×${v}</span>`).join(' ');
      const D = deckOf(p.slot);
      return `<div class="rp" style="--mc:${p.color}"><div class="nm">${esc(p.name)}${p.name.startsWith(CHARS[p.char].name) ? '' : `<small>${CHARS[p.char].name}</small>`}</div>
        <div class="big">${Math.round(s.dmg)}<small>傷害</small></div>
        ${W.players.length > 1 ? `<div class="ln as"><span>幫隊友多打</span><b>${Math.round(s.assist)}</b></div>` : ''}
        <div class="ln"><span>毒的傷害</span><b>${Math.round(s.poison)}</b></div>
        <div class="ln"><span>被打／倒地</span><b>${Math.round(s.taken)}／${s.downs}</b></div>
        ${s.downBy ? `<div class="ln"><span>打倒你的</span><b>${foeName(s.downBy)}</b></div>` : ''}
        <div class="ln"><span>${W.players.length > 3 ? '上給怪' : '給怪上的狀態'}</span><b>${tags || '—'}</b></div>
        ${t.str ? `<div class="ln"><span>加的力量</span><b style="color:${STATUS_C.str}">${t.str}</b></div>` : ''}
        ${s.best ? `<div class="ln"><span>最強的收尾</span><b>${s.best.tri ? triWord(s.best.c, p.char) : finName(s.best.c, p.char)} ${s.best.pois ? '毒 +' : ''}${Math.round(s.best.v)}</b></div>` : ''}
        <div class="ln dk"><span>牌組</span><b>${D.length} 招</b></div>
        <div class="arts">${D.map(c => { const f = finColOf(c); return `<img src="${cardArtURL(c)}"${f ? ` style="--fc:${f.col}"` : ''} title="${esc(cardName(c))}">`; }).join('')}</div></div>`;
    }).join('');
    MetaUI.result();
    $('resNote').style.display = W.players.length > 1 ? '' : 'none';   // 一個人沒有那一行數字
    $('again').style.display = Net.isClient() ? 'none' : '';
    $('resWait').style.display = Net.isClient() ? '' : 'none';
  },

  init() {
    $('name').addEventListener('input', e => { Lobby.myName = e.target.value.trim().slice(0, 10); store.set('name', Lobby.myName); });
    $('menuSet').onclick = () => Settings.open();
    $('toTitle').onclick = () => this.title();
    $('title').onclick = () => this.menu();
    addEventListener('keydown', e => { if (App.screen === 'title' && !e.repeat) this.menu(); });
    $('mCols').textContent = `最多 ${CFG.MAX_PLAYERS} 人一起打`; $('tMax').textContent = CFG.MAX_PLAYERS;
    const fit = () => document.documentElement.style.setProperty('--ts', Math.min(innerWidth / 1600, innerHeight / 900));   // 標題、選模式、選角照 1600×900 排，整塊縮放
    fit(); addEventListener('resize', fit);
    $('solo').onclick = () => { Net.leave(); Net.status(''); Net.mySlot = 1; App.toHut(); };
    $('hostBtn').onclick = () => { Net.host(); App.toHut(); };
    $('joinBtn').onclick = () => { const c = $('code').value.trim(); if (c.length < 4) { $('menuMsg').textContent = '請輸入 4 碼房號'; return; } Net.join(c); };
    $('code').value = Seat.get().code || ''; $('code').onfocus = () => $('code').select();   // 重整後填好上次的房號；點進去整格選起來，直接打就換掉
    $('code').addEventListener('keydown', e => { if (e.key === 'Enter') $('joinBtn').click(); });
    $('chars').onmouseover = e => { const box = $('chars').querySelector('.hand-info'); if (box) { const c = e.target.closest('[data-info]'); box.innerHTML = c ? c.dataset.info : INFO_EMPTY; } const l = e.target.closest('[data-lc]'); if (l && HutUI.lvSee !== +l.dataset.lc) { HutUI.lvSee = +l.dataset.lc; this.renderChars(); } };   // 起始牌組：滑鼠停著寫那張的說明
    $('chars').onclick = e => {
      const s = e.target.closest('[data-s2]'); if (s) return HutUI.start2(+s.dataset.s2);
      const w = e.target.closest('[data-way]'); if (w) { const [k, on] = w.dataset.way.split(','); return HutUI.alt(k, +on); }
      const c = e.target.closest('[data-char]'); if (c) HutUI.look(c.dataset.char);
    };
    $('again').onclick = () => App.toHut();
    $('resMenu').onclick = () => { Net.leave(); this.menu(); };
    Net.onStatus = s => { $('netStatus').textContent = s; if (App.screen === 'menu') $('menuMsg').textContent = s; HutUI.bar(); };
    Net.onLobby = () => App.onLobby();
    Net.onStart = roster => App.startFight(roster);
    Net.onBack = m => { HostGone.hide(); RoomUI.close(); App.onBack(m); };
    Net.onHut = (roster, look, late) => { HostGone.hide(); App.onHut(roster, look, late); };
    Net.onClose = why => { if (HostGone.on) { HostGone.hide(); RoomUI.close(); } this.menu(why); };
    Net.onFail = () => HostGone.fail();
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
// 複製文字；瀏覽器不給用剪貼簿時退回舊的方法
function copyText(t, done) {
  const old = () => { const q = document.createElement('textarea'); q.value = t; document.body.appendChild(q); q.select(); try { document.execCommand('copy'); } catch (err) {} q.remove(); done(); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, old); else old();
}
