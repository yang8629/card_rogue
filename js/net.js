// DECKSTRIKE · net.js：多人連線（PeerJS 點對點）
//   房主：跑整個世界（敵人、王、子彈、狀態、傷害），每秒 30 次把快照傳給隊友
//   隊友：自己的角色在自己電腦上動、翻牌、出招判定也自己算（看到什麼就打到什麼），把「打中誰」送給房主套用
//   一局的狀態（地圖、每人的牌組、遺物、金幣、獎勵）在房主的 Run，有改就整包廣播（'run'）；隊友的操作送 'rop' 給房主
'use strict';

const Net = {
  role: null,        // null = 單人；'host'；'client'
  peer: null, conn: null, peers: [],   // 房主：peers = [{ conn, slot }]
  seats: {},   // 房主：這局每個隊友的位子碼（開局時發，隊友存著；斷線、重整後帶著它才接得回原本的角色）
  code: '', mySlot: 1, acc: 0, fxBuf: [], quiet: 0, gone: false, bye: false, joined: 0,   // quiet：隊友多久沒收到房主的東西（秒）；bye：房主自己關的；joined：照一般加入、等房主帶進小屋（什麼時候加入的）
  onLobby: null, onRun: null, onStart: null, onHut: null, onBack: null, onClose: null, onFail: null, onStatus: null,

  active() { return !!this.role; },
  isClient() { return this.role === 'client'; },
  // 隊友：房主多久沒聲音 → 0 正常、1 沒有回應、2 離開了（連線斷了，或等太久）；小屋、打架、開著面板都一樣（mate_fx.js HostGone）
  away() { return !this.isClient() || W.mode === 'idle' ? 0 : this.gone || this.quiet > CFG.NET.gone ? 2 : this.quiet > CFG.NET.silent ? 1 : 0; },
  newCode() { const C = CFG.NET.codeChars; let s = ''; for (let i = 0; i < CFG.NET.codeLen; i++) s += C[Math.floor(Math.random() * C.length)]; return s; },

  host() {
    this.leave();
    this.role = 'host'; this.mySlot = 1; this.code = this.newCode();
    this.status('開房中…');
    const peer = this.peer = new Peer(CFG.NET.prefix + this.code);
    peer.on('open', () => this.status('把房號給朋友'));
    peer.on('error', err => { if (err.type === 'unavailable-id') return this.host(); this.status('連不上網路，朋友可能加不進來'); });
    peer.on('connection', conn => {
      conn.on('open', () => {
        const going = App.screen === 'fight' && !Run.hut, used = [1, ...this.peers.map(q => q.slot)];
        const back = going && W.mode === 'fight' && this.seatOf(conn.metadata); if (back) return this.takeBack(conn, back);
        let slot = 2; while (used.includes(slot)) slot++;
        if (slot > CFG.MAX_PLAYERS || going) { conn.send({ t: 'full', why: going ? '這局已經開始，等他們回小屋再加入' : '房間滿了' }); setTimeout(() => conn.close(), 300); return; }
        this.seat(conn, slot);
        conn.send({ t: 'welcome', slot });
      });
    });
  },
  seat(conn, slot) {
    const q = { conn, slot }; this.peers.push(q);
    conn.on('data', m => { if (this.peers.includes(q)) this.onHostMsg(q, m); });
    conn.on('close', () => this.dropPeer(q));
    conn.on('error', () => this.dropPeer(q));
  },
  // 帶來的位子碼是這局的哪一個人（0＝不是）
  seatOf(meta) { const k = meta && meta.key; return typeof k === 'string' && k ? +Object.keys(this.seats).find(s => this.seats[s] === k && playerBySlot(+s)) || 0 : 0; },
  // 接回原本的角色：舊連線還沒斷乾淨就直接換掉（先從名單拿掉再關，不會又被標成斷線）；整局的狀態一次給他
  takeBack(conn, slot) {
    const old = this.peers.filter(q => q.slot === slot); this.peers = this.peers.filter(q => q.slot !== slot); for (const q of old) try { q.conn.close(); } catch (e) {}
    const at = comeBack(playerBySlot(slot)), roster = W.players.map(p => ({ slot: p.slot, name: p.name, char: p.char, meta: Run.meta[p.slot], grade: Run.grade }));
    conn.send({ t: 'back', slot, roster, f: Run.pack(), s: packSnap([]), at }); this.seat(conn, slot);
  },

  // 加入失敗：自動再試一次（again），還是不行才寫；跟房號有沒有關只有「伺服器說沒這個號碼」才知道
  join(code, again = 0) {
    this.leave();
    this.role = 'client'; this.code = code.toUpperCase().trim();
    this.status(again ? '連不上，再試一次…' : '連線中…');
    const peer = this.peer = new Peer(), c0 = this.code; let t = 0;
    const fail = none => {
      if (this.peer !== peer || (this.conn && this.conn.open)) return;   // 已經離開、換一間，或早就連上了
      clearTimeout(t); this.leave();
      if (!again) { this.status('連不上，再試一次…'); this.role = 'client'; const mark = this.peer = {}; setTimeout(() => { if (this.peer === mark) this.join(c0, 1); }, CFG.NET.retry * 1000); }
      else this.status(none ? `找不到房間 ${c0}，請朋友看一下房號` : '連不上，再試一次'), this.onFail && this.onFail();
    };
    t = setTimeout(fail, CFG.NET.joinWait * 1000);
    peer.on('error', err => fail(err.type === 'peer-unavailable'));
    peer.on('open', () => {
      if (this.peer !== peer) return;
      const conn = this.conn = peer.connect(CFG.NET.prefix + this.code, { reliable: true, metadata: { key: Seat.key(this.code) } });
      conn.on('open', () => { if (this.conn !== conn) return; clearTimeout(t); this.status('已加入房間 ' + this.code); });
      conn.on('data', m => { if (this.conn === conn) this.onClientMsg(m); });
      conn.on('close', () => {
        if (this.conn !== conn) return;   // 自己離開的
        if (W.mode !== 'idle') { this.gone = true; return; }   // 玩到一半：留在原地寫「房主離開了」，自己按回選單
        this.leave(); if (this.onClose) this.onClose('房主離開了');
      });
    });
  },

  // 離開、關掉房間：先跟對方說一聲（bye），等它送出去再關線——直接關的話對方要等很久才知道
  leave() {
    const { conn, peers, peer } = this, all = [conn, ...peers.map(q => q.conn)].filter(c => c && c.open);
    for (const c of all) try { c.send({ t: 'bye' }); } catch (e) {}
    const shut = () => { for (const c of [conn, ...peers.map(q => q.conn)]) try { if (c) c.close(); } catch (e) {} try { if (peer && peer.destroy) peer.destroy(); } catch (e) {} };
    if (all.length) setTimeout(shut, 300); else shut();
    Object.assign(this, { role: null, peer: null, conn: null, peers: [], code: '', mySlot: 1, seats: {}, fxBuf: [], quiet: 0, gone: false, bye: false, joined: 0 }); this.status('');   // 「把房號給朋友」這種字也收掉
  },

  status(s) { if (this.onStatus) this.onStatus(s); },
  send(m) { try { if (this.conn && this.conn.open) this.conn.send(m); } catch (e) {} },
  broadcast(m) { for (const q of this.peers) try { if (q.conn.open) q.conn.send(m); } catch (e) {} },

  dropPeer(q, bye) {
    if (!this.peers.includes(q)) return;
    this.peers = this.peers.filter(x => x !== q);
    Lobby.remove(q.slot);
    const p = playerBySlot(q.slot);
    if (p && W.mode === 'fight') { p.gone = true; emitFx({ k: 'left', s: q.slot, bye: bye ? 1 : 0 }); }
    this.broadcastLobby();
  },

  // ---------- 房主收到 ----------
  onHostMsg(q, m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'bye') return this.dropPeer(q, 1);   // 隊友自己離開
    if (m.t === 'load') { Lobby.set(q.slot, m.name, m.char, m.meta); this.broadcastLobby(); return; }
    if (m.t === 'rop') { runOp(q.slot, m.op); return; }   // 隊友整理牌組、用房間的東西
    const p = playerBySlot(q.slot);
    if (!p || W.mode !== 'fight') return;
    if (m.t === 'in') {
      if (!p.down && (m.rm == null || m.rm === p.room)) Object.assign(p, clampTo(roomOf(p), +m.x || 0, +m.y || 0, -(CFG.RUN.hall + 80)));
      if (Array.isArray(m.ax)) { p.aimX = +m.ax[0] || 0; p.aimY = +m.ax[1] || 0; }   // 箭雨跟著滑鼠走的時候才送
      p.aim = +m.a || 0; p.dInv = +m.di || 0; p.stance = m.st ? 1 : 0; p.charging = m.ch ? 1 : 0; p.dashing = m.ds ? 1 : 0; p.brew = +m.bw || 0; p.mv = Array.isArray(m.mv) ? [+m.mv[0] || 0, +m.mv[1] || 0] : null;
    } else if (m.t === 'act') applyAct(p, m.m);           // 隊友的招打中誰
    else if (m.t === 'prep') emitFx({ k: 'prep', s: p.slot, m: m.m === 'stance' ? 'stance' : 'hold', x: +m.x || p.x, y: +m.y || p.y });   // 隊友開始蓄力／擺架勢：轉給其他人畫
    else if (m.t === 'duo' && m.ev && FIN_COLS[m.ev.c]) { const q = { k: 'finduo', s: p.slot, c: m.ev.c }; for (const k of ['x', 'y', 'x1', 'y1', 'r', 't', 'hop', 'e', 'pois']) if (Number.isFinite(m.ev[k])) q[k] = m.ev[k]; if (Array.isArray(m.ev.ids)) q.ids = m.ev.ids.slice(0, 30).map(Number); emitFx(q); }   // 隊友雙色收尾的動作：轉給其他人畫
    else if (m.t === 'tri' && /^(?!.*(.).*\1)[RBY]{3}$/.test(m.cs) && Number.isFinite(m.x) && Number.isFinite(m.y)) emitFx({ k: 'fintri', s: p.slot, cs: m.cs, x: m.x, y: m.y });   // 三色大招要放了
    else if (m.t === 'anim') emitFx(Object.assign({ k: 'act', s: p.slot, key: String(m.key), a: +m.a || 0, x: +m.x || p.x, y: +m.y || p.y, at: m.at ? 1 : 0 }, m.sx != null ? { sx: +m.sx || p.x, sy: +m.sy || p.y } : null));   // 隊友出招的動作：轉給其他人畫（at：接在串裡的，畫在它出手的地方；sx、sy：祕術師藍收尾的瓶子）
  },
  broadcastLobby() { if (this.role === 'host') this.broadcast({ t: 'lobby', list: Lobby.list }); if (this.onLobby) this.onLobby(); },
  startFight(roster) {
    this.seats = {}; for (const q of this.peers) { const key = this.seats[q.slot] = Array.from(crypto.getRandomValues(new Uint32Array(3)), n => n.toString(36)).join(''); try { if (q.conn.open) q.conn.send({ t: 'start', roster, key }); } catch (e) {} }
  },
  sendHut(roster, look, late) { this.seats = {}; this.broadcast({ t: 'hut', roster, look, late: late ? 1 : 0 }); },   // 小屋：進去、名單變了都送整份

  // ---------- 隊友收到 ----------
  onClientMsg(m) {
    if (!m || typeof m !== 'object') return;
    this.quiet = 0;
    if (m.t === 'bye') { if (W.mode !== 'idle') this.gone = this.bye = true; else { this.leave(); if (this.onClose) this.onClose('房主離開了'); } return; }
    if (m.t === 'welcome') { this.mySlot = m.slot; this.joined = performance.now(); Lobby.sendMine(); this.status('已加入，等房主回小屋'); }
    else if (m.t === 'full') { this.leave(); if (this.onClose) this.onClose(m.why); }
    else if (m.t === 'lobby') { Lobby.list = m.list; if (this.onLobby) this.onLobby(); }
    else if (m.t === 'back') { this.mySlot = m.slot; Lobby.sendMine(); this.status(''); if (this.onBack) this.onBack(m); }   // 接回原本的角色
    else if (m.t === 'start') { Seat.take(this.code, m.key); if (this.onStart) this.onStart(m.roster); }
    else if (m.t === 'hut') { this.status(''); if (this.onHut) this.onHut(m.roster, m.look, m.late); }
    else if (m.t === 's') { if (App.screen !== 'menu') applySnap(m); }   // 在選單等房主回小屋：上一局的不套
    else if (m.t === 'run') { Run.unpack(m.f); if (this.onRun) this.onRun(); }
  },

  // 每幀：房主送快照，隊友送自己的位置
  tick(dt) {
    if (!this.role || W.mode === 'idle') return;
    this.acc += dt; this.quiet += Math.min(dt, 0.5);   // 自己電腦卡一下不算房主的
    if (this.acc < CFG.NET.rate) return;
    // 只扣一次的份量、留著零頭（直接歸零的話，叫的間隔剛好跟 rate 差不多時會常常多等一輪，實際只送一半）；落後太多不補送
    this.acc = Math.min(this.acc - CFG.NET.rate, CFG.NET.rate);
    if (this.role === 'host') { const s = packSnap(this.fxBuf); this.fxBuf = []; this.broadcast(s); }
    else {
      const p = playerBySlot(this.mySlot);
      if (p) this.send({ t: 'in', rm: p.room, x: Math.round(p.x), y: Math.round(p.y), a: +p.aim.toFixed(3), di: +(p.dInv || 0).toFixed(2), st: p.stance ? 1 : 0, ch: p.charging ? 1 : 0, ds: p.dashing ? 1 : 0, bw: p.brew || 0, mv: (p.mv || [0, 0]).map(Math.round), ax: p.rain ? [Math.round(p.aimX), Math.round(p.aimY)] : undefined });
    }
  },
  queueFx(ev) { if (this.role === 'host' && this.peers.length && this.fxBuf.length < 300) this.fxBuf.push(ev); },
};

// ---------- 快照 ----------
const r1 = v => Math.round(v), r2 = v => Math.round(v * 100) / 100;
const packEnemy = e => [e.id, e.type, r1(e.x), r1(e.y), r2(e.a), r1(e.hp), e.maxhp, e.st, r2(e.t), r2(e.stun), r2(e.vuln), r2(e.weak), e.poison, r2(e.spawnT), r2(e.taunt), e.tauntBy || 0, e.held ? [e.held.by, e.held.pin || 0] : 0, r2(e.buried || 0), e.chill || 0, r2(e.frozen || 0), r2(e.shock || 0), r1(e.tx || 0), r1(e.ty || 0), r2(e.open || 0), r2(e.firm || 0), Math.ceil(e.armor || 0), r2(e.ward || 0), e.sham || 0, r2(Math.max(0, e.hopT || 0)), r2(e.stun0 || 0), e.rage || 0, foeExtra(e), r2(e.tripT || 0)];   // held：鏟子上（王是插著）
const unpackEnemy = a => { const e = unpackBase(a); if (a[31] && EXTRA[e.type]) EXTRA[e.type][1](e, a[31]); return e; };
const unpackBase = a => ({ id: a[0], type: a[1], x: a[2], y: a[3], a: a[4], hp: a[5], maxhp: a[6], st: a[7], t: a[8], stun: a[9], vuln: a[10], weak: a[11], poison: a[12], spawnT: a[13], taunt: a[14], tauntBy: a[15], held: a[16] ? { by: a[16][0], pin: a[16][1] } : null, buried: a[17] || 0, chill: a[18] || 0, frozen: a[19] || 0, shock: a[20] || 0, tx: a[21] || 0, ty: a[22] || 0, open: a[23] || 0, firm: a[24] || 0, armor: a[25] || 0, ward: a[26] || 0, sham: a[27] || 0, hopT: a[28] || 0, stun0: a[29] || 0, rage: a[30] || 0, tripT: a[32] || 0, r: a[1] === 'boss' ? 40 : (ENEMIES[a[1]] || CFG.DUMMY).r });
const EB_BY = ['', 'spike', 'golem', 'priest'];   // 子彈長得不一樣的：誰射的
function packSnap(fx) {
  const b = W.boss;
  return {
    t: 's', tm: r2(W.t), mode: W.mode, res: W.result, rm: W.room, pd: W.pending.length,
    // 每個人：…、在哪間、正在往哪走（[去哪, 哪個門, 剩幾秒]）、蓄爆幾層、正在衝
    p: W.players.map(p => [p.slot, r1(p.x), r1(p.y), r2(p.aim), Math.ceil(p.hp), p.down ? 1 : 0, r2(p.rev), p.gone ? 1 : 0, r2(p.inv), p.str, r2(p.strT), Math.round(p.armor), p.room, p.go ? [p.go.to, p.go.d || '', r2(p.go.t)] : 0, p.prime || 0, p.dashing ? 1 : 0, p.maxhp, p.ult || 0, p.wall ? r2(p.wall.t) : 0, Math.round(p.grudge || 0), p.rain ? [r1(p.rain.x), r1(p.rain.y), r2(p.rain.t)] : 0]),
    e: W.enemies.map(packEnemy),
    dm: W.dummies.map(d => packEnemy(d).concat([d.room, r2(d.hitT), d.hitDir, d.dps, d.hx, d.hy])),   // 練習木樁：在哪間、上次被打（晃）、每人的每秒傷害
    b: b ? packEnemy(b).concat([b.phase, b.m ? b.m.id : '', b.m ? b.m.st : '', b.m ? r2(b.m.t) : 0, b.m && b.m.a != null ? r2(b.m.a) : null, b.kind, b.under ? 1 : 0, r2(b.cd || 0), b.m && b.m.as ? b.m.as.map(r2) : 0, Math.round(b.dz), b.dzMax]) : null,
    eb: W.eb.map(e => (EB_BY.indexOf(e.by) > 0 ? [r1(e.x), r1(e.y), r1(e.vx), r1(e.vy), e.r, EB_BY.indexOf(e.by)] : [r1(e.x), r1(e.y), r1(e.vx), r1(e.vy), e.r])),
    ob: W.orbs.map(o => [o.id, r1(o.x), r1(o.y), o.rm, r2(o.t)]),   // 隊友要畫、要判斷能不能祈禱
    sn: W.stones.map(s => [s.id, r1(s.x), r1(s.y), s.rm, s.r, r2(s.t), s.life]),   // 隊友自己電腦算走路要被擋
    zn: W.zones.map(z => [z.id, r1(z.x), r1(z.y), z.r, r2(z.t), z.life]),   // 聖域：隊友要畫
    pt: W.pits.map(q => [q.id, r1(q.x), r1(q.y), q.r, r2(q.t), q.life]),   // 坑
    mk: W.marks.length ? W.marks.map(m => [m.id, m.k, m.slot, m.rm, r1(m.x), r1(m.y), r1(m.x1), r1(m.y1), m.r, r2(m.t), m.life]) : undefined,   // 新打法留在地上的（alt.js）
    gb: W.grubs.length ? W.grubs.map(g => [g.id, g.s, r1(g.x), r1(g.y), r2(g.a), r2(g.t), r2(g.bt), r2(g.life)]) : undefined,   // 蟲卵孵的小蟲
    ac: W.acids.map(c => [c.id, r1(c.x), r1(c.y), c.r, r2(c.t), c.life]),   // 地上的酸
    mo: W.moons.map(o => [o.id, r1(o.x), r1(o.y), r2(o.a), o.half, o.sp, r1(o.go), o.w]),   // 墓王的月牙
    pw: W.pow ? [W.pow.k, r2(W.pow.t), W.pow.dur, W.pow.by] : W.powUsed ? 1 : undefined,   // 王的力量：開著、這層用過了
    hd: packHands(b),   // 拼骨巨像的手
    lp: packLamps(b),   // 熄燈祭司的燈
    wb: W.webs.length ? W.webs.map(w => [w.id, r1(w.x), r1(w.y), r2(w.t), r2(w.life), r2(w.sac)]) : undefined,   // 墓穴蛛后的網
    ec: W.echo ? W.echo.L.map(q => [q.mv, r1(q.x), r1(q.y), r2(q.a), r2(q.left), q.dur, q.S.map(packShape), q.n]) : 0,   // 墓王的影子
    so: W.souls.map(s => [s.id, r1(s.x), r1(s.y), r2(s.t), s.life, s.type, r2(s.step)]),   // 魂火
    lo: W.lobs.map(o => [o.id, r1(o.x0), r1(o.y0), r1(o.x1), r1(o.y1), r2(o.t), r2(o.dur), o.slot, o.key, r2(o.fz || 0)]),
    tg: W.tele.map(c => [c.id, r1(c.x), r1(c.y), c.r, r2(c.t), c.dur, c.look || 0, c.mob || 0]),
    st: W.mode === 'end' ? W.stats : undefined,
    hu: Run.hut ? r2(W.hutT) : undefined,   // 小屋：全隊站在門口幾秒了
    xp: [r2(Run.xp), Run.lv],   // 經驗條每殺一隻就變，不為它整包廣播 Run
    fx,
  };
}

function applySnap(s) {
  if (!W.players.length) return;
  W.hutT = s.hu || 0;
  if (s.xp) { Run.xp = s.xp[0]; Run.lv = s.xp[1]; }
  W.t = s.tm; W.mode = s.mode; W.result = s.res; W.room = s.rm; W.pending = new Array(s.pd || 0).fill(0);
  for (const a of s.p) {
    const p = playerBySlot(a[0]);
    if (!p) continue;
    const mine = a[0] === Net.mySlot;
    if (!mine || a[5]) { p.x = a[1]; p.y = a[2]; }   // 自己的位置自己算；倒地時照房主的
    if (!mine) { p.aim = a[3]; p.dashing = a[15] || 0; }
    Object.assign(p, { hp: a[4], maxhp: a[16] || p.maxhp, down: !!a[5], rev: a[6], gone: !!a[7], inv: a[8], str: a[9], strT: a[10], armor: a[11], room: a[12], go: a[13] ? { to: a[13][0], d: a[13][1], t: a[13][2] } : null, prime: a[14] || 0, ult: a[17] || 0, wall: a[18] ? { t: a[18] } : null, grudge: a[19] || 0, rain: a[20] ? { x: a[20][0], y: a[20][1], t: a[20][2] } : null });
  }
  W.enemies = s.e.map(unpackEnemy);
  W.dummies = (s.dm || []).map(a => { const o = a.length - 6; return Object.assign(unpackEnemy(a), { dummy: 1, room: a[o], hitT: a[o + 1], hitDir: a[o + 2], dps: a[o + 3] || {}, hx: a[o + 4], hy: a[o + 5] }); });
  if (s.b) {
    const b = unpackEnemy(s.b);
    const o = s.b.length - 11;   // 王多的 11 欄接在 packEnemy 後面（最後兩欄暈條；cd：休息還剩幾秒，畫破綻記號；as：長噴每一道的方向）
    b.phase = s.b[o]; b.m = s.b[o + 1] ? { id: s.b[o + 1], st: s.b[o + 2], t: s.b[o + 3], a: s.b[o + 4], as: s.b[o + 8] || null } : null; if (b.m && b.mx) Object.assign(b.m, b.mx);
    b.kind = s.b[o + 5]; b.under = !!s.b[o + 6]; b.cd = s.b[o + 7]; b.dz = s.b[o + 9]; b.dzMax = s.b[o + 10]; b.r = BOSSES[b.kind].r;
    b.hands = unpackHands(s.hd); b.lamps = unpackLamps(s.lp); W.boss = b;
  } else W.boss = null;
  W.eb = s.eb.map(a => ({ x: a[0], y: a[1], vx: a[2], vy: a[3], r: a[4], by: EB_BY[a[5] || 0] }));
  W.orbs = (s.ob || []).map(a => ({ id: a[0], x: a[1], y: a[2], rm: a[3], t: a[4] }));
  W.stones = (s.sn || []).map(a => ({ id: a[0], x: a[1], y: a[2], rm: a[3], r: a[4], t: a[5], life: a[6] }));
  W.zones = (s.zn || []).map(a => ({ id: a[0], x: a[1], y: a[2], r: a[3], t: a[4], life: a[5] }));
  W.pits = (s.pt || []).map(a => ({ id: a[0], x: a[1], y: a[2], r: a[3], t: a[4], life: a[5] }));
  W.marks = (s.mk || []).map(a => ({ id: a[0], k: a[1], slot: a[2], rm: a[3], x: a[4], y: a[5], x1: a[6], y1: a[7], r: a[8], t: a[9], life: a[10] }));
  W.grubs = (s.gb || []).map(a => ({ id: a[0], s: a[1], x: a[2], y: a[3], a: a[4], t: a[5], bt: a[6], life: a[7] }));
  W.acids = (s.ac || []).map(a => ({ id: a[0], x: a[1], y: a[2], r: a[3], t: a[4], life: a[5] }));
  W.moons = (s.mo || []).map(a => ({ id: a[0], x: a[1], y: a[2], a: a[3], half: a[4], sp: a[5], go: a[6], w: a[7] }));
  W.powUsed = s.pw ? 1 : 0; W.pow = Array.isArray(s.pw) ? { k: s.pw[0], t: s.pw[1], dur: s.pw[2], by: s.pw[3] } : null;
  W.webs = (s.wb || []).map(a => ({ id: a[0], x: a[1], y: a[2], t: a[3], life: a[4], sac: a[5] }));
  W.echo = s.ec ? { L: s.ec.map(a => ({ mv: a[0], x: a[1], y: a[2], a: a[3], left: a[4], dur: a[5], S: a[6], n: a[7] })) } : null;
  W.souls = (s.so || []).map(a => ({ id: a[0], x: a[1], y: a[2], t: a[3], life: a[4], type: a[5], step: a[6] }));
  W.lobs = (s.lo || []).map(a => ({ id: a[0], x0: a[1], y0: a[2], x1: a[3], y1: a[4], t: a[5], dur: a[6], slot: a[7], key: a[8], fz: +a[9] || 0 }));
  W.tele = s.tg.map(a => ({ id: a[0], x: a[1], y: a[2], r: a[3], t: a[4], dur: a[5], look: a[6] || '', mob: a[7] || 0 }));
  if (s.st) W.stats = s.st;
  const me = playerBySlot(Net.mySlot);
  for (const ev of s.fx || []) {
    applyOwnFx(me, ev);   // 房主改到我的角色（推開、換房間、被打）：我的角色在我這裡算，照事件改
    Fx.add(ev);
  }
}

// 隊友：兩次快照之間，子彈和計時照速度往前推
function clientExtrapolate(dt) {
  for (const e of W.eb) { e.x += e.vx * dt; e.y += e.vy * dt; }
  for (const o of W.lobs) o.t = Math.min(o.dur + (o.fz || 0), o.t + dt);
  for (const z of W.zones) z.t = Math.min(z.life, z.t + dt);
  for (const q of W.pits.concat(W.acids, W.marks)) q.t = Math.min(q.life, q.t + dt);
  powStep(dt); for (const c of W.tele) c.t += dt * powSlow(!c.mob);
  for (const w of W.webs) { w.t += dt; if (w.sac >= 0) w.sac += dt; }
  for (const g of W.grubs) { g.t += dt; g.bt += dt; }
  for (const o of W.moons) { const s = Math.min(o.go, o.sp * dt); o.x += Math.cos(o.a) * s; o.y += Math.sin(o.a) * s; o.go -= s; }
  if (W.echo) for (const q of W.echo.L) q.left -= dt * powSlow(1);
  for (const e of W.enemies) { e.t += dt * powSlow(); if (e.gt != null) e.gt += dt; if (e.hopT > 0) e.hopT -= dt; }
  if (W.boss && W.boss.m) W.boss.m.t += dt * powSlow(1);
  if (W.boss && W.boss.hands) handStep(W.boss, dt * powSlow(1));
  if (W.boss && W.boss.lamps) for (const q of W.boss.lamps) q.t += dt;
  W.t += dt;
}
