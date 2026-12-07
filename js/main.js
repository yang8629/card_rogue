// 機關盡出 · main.js：啟動、每幀流程、把模擬接到畫面和網路
'use strict';

const App = {
  screen: 'menu', last: 0, endT: 0,
  startHost() {
    const roster = Lobby.roster();
    if (!roster.length) return;
    Net.startFight(roster);
    this.startFight(roster);
  },
  startFight(roster) {
    Fx.reset(); R.ease.clear(); Input.clear();
    worldStart(roster);
    App.screen = 'fight'; App.endT = 0; UI.show('none');
  },
};

// 自己的角色：讀鍵盤滑鼠交給 stepPlayer（移動、衝刺、出招都在自己電腦算）
function localControl(p, dt) {
  const wp = R.toWorld(Input.mx, Input.my), mv = Input.move();
  const ov = Input.take('ovQ');   // 超載：Q／E／R
  if (ov && !p.down) report(p, { k: 'ov', key: ov });
  stepPlayer(p, { mx: mv.mx, my: mv.my, dash: Input.take('dashQ'), lmb: Input.lmb, lmbP: Input.take('lmbQ'), rmb: Input.take('rmbQ'), aim: Math.atan2(wp.y - p.y, wp.x - p.x), ax: wp.x, ay: wp.y }, dt);
}

function frame(now) {
  const dt = Math.min(0.05, (now - App.last) / 1000 || 0);
  App.last = now;
  if (App.screen === 'fight' || App.screen === 'result') {
    const me = playerBySlot(Net.mySlot);
    FacUI.sync();
    if (App.screen === 'fight' && me && W.mode === 'fight') localControl(me, dt);
    // 單人時打中的停頓連整個世界一起停（多人只停自己的招，不影響別人）
    const wdt = !Net.active() && me && me.hitStop > 0 ? dt * 0.08 : dt;
    if (Net.isClient()) clientExtrapolate(wdt); else worldUpdate(wdt);
    Net.tick(dt);
    if (W.mode === 'factory') renderFactory(dt); else renderFight(dt);
    if (App.screen === 'fight' && W.mode === 'end') { App.endT += dt; if (App.endT > 2) UI.result(); }
  } else {
    const { ctx } = R;
    ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
    ctx.fillStyle = '#05070f'; ctx.fillRect(0, 0, R.w, R.h);
    for (const s of R.stars) { ctx.fillStyle = `rgba(180,200,255,${s.d * 0.6})`; ctx.fillRect(s.x / A.w * R.w, s.y / A.h * R.h, s.s, s.s); }
  }
  requestAnimationFrame(frame);
}

addEventListener('load', () => {
  const cv = document.getElementById('cv');
  R.init(cv); Input.init(cv); UI.init(); FacUI.init();
  // 工廠改了：房主廣播給隊友；面板重畫
  Fac.onChange = () => { if (Net.role === 'host') Net.broadcast({ t: 'fac', f: Fac.pack() }); FacUI.refresh(); };
  Net.onFac = () => FacUI.refresh();
  // 世界的事件 → 畫面＋（房主）送給隊友
  W.onFx = ev => { Fx.add(ev); Net.queueFx(ev); };
  // 自己出招的動作 → 自己馬上畫；房主轉給隊友、隊友送給房主轉發
  W.onLocalFx = ev => {
    Fx.add(Object.assign({ local: true }, ev));
    if (Net.isClient()) Net.send({ t: 'anim', key: ev.key, a: ev.a }); else Net.queueFx(ev);
  };
  // 自己的招打中誰：隊友送給房主，單人／房主直接套用
  W.report = (p, m) => { if (Net.isClient()) Net.send({ t: 'act', m }); else applyAct(p, m); };
  // 出招判定照畫面上的敵人位置（隊友那邊快照之間會補位，看到什麼就打到什麼）
  W.viewPos = e => (Net.isClient() ? viewPos(e) : e);
  // 自己的刀打中：馬上畫火花、震一下（傷害數字等房主算完才出現）
  W.onLocalHit = (p, ids, act, blocked) => {
    for (const id of ids) { const e = enemyById(id); if (e) Fx.hitSpark(viewPos(e), act.a, !!act.def.heavy, shieldBlocks(e, p)); }
    if (act.def.heavy && !blocked) Fx.shake = Math.max(Fx.shake, 3);   // 只有重擊震一點點，輕刀不震（會像畫面在抖）
  };
  UI.menu();
  requestAnimationFrame(t => { App.last = t; frame(t); });
});
