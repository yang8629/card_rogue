// DECKSTRIKE · main.js：啟動、每幀流程、把模擬接到畫面和網路
'use strict';

const App = {
  screen: 'menu', last: 0, endT: 0, clock: { acc: 0 },
  startHost() {
    Lobby.sendMine();   // 上一局剛升級的帶進來
    const roster = Lobby.roster();
    if (!roster.length) return;
    Net.startFight(roster);
    this.startFight(roster);
  },
  // 小屋：單人、房主自己進去，隊友收到名單跟著進去（onHut）。late：全隊已經在裡面、我是後來加入的
  toHut() {
    if (!Net.active()) Lobby.list = [];
    Run.hut = null; Lobby.sendMine(); const r = Lobby.roster(), look = Save.look();
    Net.sendHut(r, look); this.enter(() => hutStart(r, look)); HutUI.bar(); HutUI.home(); Run.changed();
  },
  onHut(roster, look, late) {
    if (this.screen === 'fight' && Run.hut) return hutSync(roster, look);
    this.enter(() => { hutStart(roster, look); const i = W.players.findIndex(p => p.slot === Net.mySlot); if (late && i >= 0) hutPlace(W.players[i], i, 1); }); HutUI.bar(); HutUI.home();
  },
  // 名單變了（房主、單人）：人在小屋就照新的名單改
  onLobby() { HutUI.bar(); if (!Net.isClient() && this.screen === 'fight' && Run.hut) { const r = Lobby.roster(), look = Save.look(); Net.sendHut(r, look, 1); hutSync(r, look); } },
  startFight(roster) { this.enter(() => worldStart(roster)); Save.begin(); },
  // 斷線、重整後接回那一局：照房主那份整個換上（快照、Run、站在哪）
  onBack(m) {
    Save.run = null; this.enter(() => { worldStart(m.roster); Run.unpack(m.f); Fx.reset(); applySnap(m.s); applyOwnFx(playerBySlot(Net.mySlot), m.at); });
    Save.resume(); Save.sync(Net.mySlot); RoomUI.refresh();
  },
  // 訓練場：小屋的木樁進去（只有單人），離開回小屋；角色用現在的，在裡面換
  startTrain() { Net.leave(); Net.status(''); Net.mySlot = 1; this.enter(() => trainStart(Lobby.myChar)); },
  enter(start) {
    Fx.reset(); R.ease.clear(); Input.clear(); App.clock.acc = 0; Lerp.prev.clear();
    start();
    App.screen = 'fight'; App.endT = 0; RoomUI.offerN = 0; UI.show('none');
  },
};

// 自己的角色：讀鍵盤滑鼠交給 stepPlayer（移動、衝刺、出招都在自己電腦算）
function localControl(p, dt) {
  const wq = R.toWorld(Input.mx, Input.my), wp = { x: wq.x - R.pan.x, y: wq.y - R.pan.y }, mv = Input.move();
  // 牌組畫面開著：角色站著不動（按鍵照樣吃掉，關掉之後不會突然衝出去）
  const ui = RoomUI.on || GameMenu.on || HutUI.on || Codex.on || CryptUI.on, dash = Input.take('dashQ'), lmbP = Input.take('lmbQ'), rmb = Input.take('rmbQ'), potion = Input.take('potQ'), ult = Input.take('ultQ'), pow = Input.take('powQ');
  stepPlayer(p, ui ? { mx: 0, my: 0, aim: p.aim, ax: p.x, ay: p.y } : { mx: mv.mx, my: mv.my, dash, lmb: Input.lmb, lmbP, rmb, potion, ult, pow, aim: Math.atan2(wp.y - p.y, wp.x - p.x), ax: wp.x, ay: wp.y }, dt);
}

// 畫面補間：模擬一步固定 1/60 秒，畫面的一幀不會剛好落在步上（60Hz 也有幀跑 0 步、有幀跑 2 步；120Hz 以上一半的幀 0 步）→ 人一頓一頓。
//   每一步前記下位置，畫的時候取「上一步 → 這一步」之間的比例（acc／步長），畫完放回去；模擬本身不變。跳太遠（換房間、傳送）不補。
//   隊友電腦只補自己的角色（別人、怪照快照補位 viewPos）
const Lerp = {
  prev: new Map(),
  list() { const me = playerBySlot(Net.mySlot); return Net.isClient() ? (me ? [me] : []) : new Set([...W.players, ...W.enemies, ...W.dummies, ...(W.boss ? [W.boss] : []), ...W.eb]); },
  save() { this.prev.clear(); for (const o of this.list()) this.prev.set(o, [o.x, o.y]); },
  draw(k, fn) {
    const back = [];
    for (const [o, [x, y]] of this.prev) if (Math.hypot(o.x - x, o.y - y) < 200) { back.push([o, o.x, o.y]); o.x = x + (o.x - x) * k; o.y = y + (o.y - y) * k; }
    try { fn(); } finally { for (const [o, x, y] of back) { o.x = x; o.y = y; } }
  },
};

// 模擬照固定步長跑（runSteps），畫面照實際時間畫；draw = false 是分頁在背景時只推模擬、不畫
function pump(now, draw) {
  const real = Math.max(0, (now - App.last) / 1000 || 0);
  App.last = now;
  if (App.screen === 'fight' || App.screen === 'result') {
    if (App.screen === 'fight' && !RoomUI.on && Input.take('escQ')) GameMenu.open();
    HostGone.sync(); HutUI.sync(); if (App.screen === 'fight' && !HostGone.on) Save.sync(Net.mySlot);   // 地窖的任務：做到馬上存
    RoomUI.sync();
    CellarRooms.sync();
    const paused = GameMenu.paused() || (RoomUI.on && !!Run.train);   // 訓練場開著面板也停
    if (!paused) runSteps(App.clock, real, draw ? CFG.SIM.maxLag : CFG.SIM.bgLag, dt => {
      if (draw) Lerp.save();
      const me = playerBySlot(Net.mySlot);
      if (!Net.active() && me && me.halt > 0) { me.halt -= dt; return; }   // 單人：大招打中，整個世界停一下（這時候按的鍵留著，停完才算）
      if (App.screen === 'fight' && me && W.mode === 'fight') localControl(me, dt);
      // 單人時打中的停頓連整個世界一起停（多人只停自己的招，不影響別人）
      const wdt = !Net.active() && me && me.hitStop > 0 ? dt * 0.08 : dt;
      if (Net.isClient()) clientExtrapolate(wdt); else worldUpdate(wdt);
      if (App.screen === 'fight' && W.mode === 'end') { Save.sync(Net.mySlot, W.result); App.endT += dt; if (App.endT > CFG.RUN.endWait) UI.result(); }
    });
    Net.tick(real);   // 送快照照實際時間（每秒 30 次）
    if (draw) Lerp.draw(paused ? 1 : Math.min(1, App.clock.acc / CFG.SIM.step), () => renderFight(paused ? 0 : Math.min(real, 0.1)));
  } else if (draw) {
    CellarRooms.sync();
    HostGone.sync(); HutUI.sync();   // 離開小屋：說明、房號收掉
    const { ctx } = R;
    ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
    ctx.fillStyle = '#05070f'; ctx.fillRect(0, 0, R.w, R.h);
    drawMenuBg(ctx, now / 1000);
  }
}
// 先排下一幀再跑：這一幀出錯，下一幀照樣來（只跳過這一幀，不會整個停住）
function frame(now) {
  requestAnimationFrame(frame);
  try { pump(now, true); } catch (e) { for (const c of [R.ctx, R.lo && R.lo.getContext('2d')]) if (c) unwind(c); errOnce(e); }
}

// 分頁在背景：requestAnimationFrame 停了，房主的世界不能跟著停（隊友還在打）。
//   一般的 setInterval 在背景會被瀏覽器降到每秒 1 次（隊友看到的怪一頓一頓），Worker 裡的計時器不會 → 用 Worker 叫醒；開不了 Worker 才退回 setInterval
function startBgTimer() {
  const ms = Math.round(CFG.SIM.bgEvery * 1000), tick = () => { if (document.hidden) safe(null, () => pump(performance.now(), false)); };
  let fallback = false;
  const useInterval = () => { if (!fallback) { fallback = true; setInterval(tick, ms); } };
  try {
    const w = new Worker(URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${ms});`], { type: 'text/javascript' })));
    w.onmessage = tick; w.onerror = useInterval;
  } catch (e) { useInterval(); }
}

addEventListener('load', () => {
  const cv = document.getElementById('cv');
  Save.load(); R.init(cv); Input.init(cv); Sfx.init(); UI.init(); Settings.init(); Codex.init(); GameMenu.init(); RoomUI.init(); HutUI.init(); CryptUI.init(); Save.onOpen = id => UnlockNote.push(id);
  W.onDepart = () => App.startHost();   // 小屋：全隊到門口了
  // 一局的狀態（地圖、牌組、遺物、金幣、獎勵）改了：房主廣播給隊友；面板重畫
  Run.onChange = () => { if (Net.role === 'host') Net.broadcast({ t: 'run', f: Run.pack() }); Save.sync(Net.mySlot); RoomUI.refresh(); };
  Net.onRun = () => { Save.sync(Net.mySlot); RoomUI.refresh(); if (App.screen === 'result') MetaUI.result(); };
  // 世界的事件 → 畫面＋（房主）送給隊友
  W.onFx = ev => { Fx.add(ev); Net.queueFx(ev); };
  // 自己出招的動作 → 自己馬上畫；房主轉給隊友、隊友送給房主轉發
  W.onLocalFx = ev => {
    Fx.add(Object.assign({ local: true }, ev));
    if (Net.isClient()) { if (ev.k === 'act') Net.send({ t: 'anim', key: ev.key, a: ev.a, x: ev.x, y: ev.y, at: ev.at ? 1 : 0, sx: ev.sx, sy: ev.sy }); else if (ev.k === 'prep') Net.send({ t: 'prep', m: ev.m, x: ev.x, y: ev.y }); else if (ev.k === 'finduo') Net.send({ t: 'duo', ev }); else if (ev.k === 'fintri') Net.send({ t: 'tri', cs: ev.cs, x: ev.x, y: ev.y }); } else Net.queueFx(ev);
  };
  // 自己的招打中誰：隊友送給房主，單人／房主直接套用
  W.report = (p, m) => { if (Net.isClient()) Net.send({ t: 'act', m }); else applyAct(p, m); };
  // 出招判定照畫面上的敵人位置（隊友那邊快照之間會補位，看到什麼就打到什麼）
  W.viewPos = e => (Net.isClient() ? easePos(e) : e);
  // 自己的刀打中：馬上畫火花、震一下（傷害數字等房主算完才出現）
  W.onLocalHit = (p, ids, act, blocked) => {
    if (act.def.duo) return;   // 雙色再砸的那一記：看 finduohit（duo_fx.js）
    if (FinFx.hit(p, ids, act, blocked)) return;   // 收尾、連放、躍斬和迴身斬有自己的打擊感（finish_fx.js）
    for (const id of ids) { const e = enemyById(id); if (!e) continue; const v = viewPos(e), stop = !act.def.ignoreShield && shieldBlocks(e, p); Fx.hitSpark(v, act.a, !!act.def.heavy, stop, e, bluntOf(p, act.def), PIC_PAL[act.def.pic], { k: WPN.key(p, act.def), def: act.def }); if (!stop) Feel.hit(e, angTo(p, v), !!act.def.heavy); }
    if (!blocked) Feel.nudge(act.a, act.def);
    if (act.def.heavy && !blocked) Fx.shake = Math.max(Fx.shake, 3);   // 只有重擊震一點點，輕刀不震（會像畫面在抖）
  };
  addEventListener('contextrestored', artLost, true);   // 畫布被清空過：存著的圖重畫（render.js）
  UI.title();
  requestAnimationFrame(t => { App.last = t; frame(t); });
  startBgTimer();
});
