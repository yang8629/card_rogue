// DECKSTRIKE · train_ui.js：訓練場的畫面和按鍵（樣子：docs/畫面規範.md「訓練場」；規則在 train.js）
//   面板左邊（換角色、拿牌）TrainUI.stage、右上的傷害表和假人開關 drawTrainPanel、假人手上的棍子和弩 drawDummyArms、反擊的預兆 drawDummyTele
'use strict';

const TRAIN_KEYS = {   // 沒開面板時按的鍵 → 做什麼
  r: { v: 'zero' }, 1: { v: 'set', set: 'one' }, 2: { v: 'set', set: 'three' }, 3: { v: 'set', set: 'five' }, 4: { v: 'walk' }, 5: { v: 'melee' }, 6: { v: 'shot' },
};
const TrainUI = {
  lv: 1,   // 要拿幾級的強化
  // 招式照顏色排：基本、紅、藍、黃（同色放一起才好湊串）
  stage(me) {
    const p = playerBySlot(me), ch = p.char, ord = id => Object.keys(FIN_COLS).indexOf(CARD_COL[id]), ids = trainCards(ch).sort((a, b) => ord(a) - ord(b)), has = upsOf(me);
    const chars = CHAR_IDS.map(id => `<button class="${id === ch ? 'on' : ''}" data-tr="char,${id}"><canvas data-portrait="${id}" data-bust="1"></canvas><b>${CHARS[id].name}</b></button>`).join('');
    const moves = ids.map(id => moveHTML(makeCard(id), { p, ch, attr: `data-tr="card,${id}" data-info="${esc(infoHTML(CARDS[id].name, '招式', `<li>${esc(CARDS[id].feel || '')}</li>`))}"` })).join('');
    const boosts = Object.keys(BOOSTS).map(id => { const c = makeBoost(id, this.lv); return boostHTML(c, { attr: `data-tr="boost,${id}" data-info="${esc(boostInfo(c))}"` }); }).join('');
    const ups = trainUps(ch).map(id => `<button class="${has.includes(id) ? 'on' : ''}" data-tr="up,${id}" data-info="${esc(infoHTML(RMB_UPS[id].name, '右鍵升級', `<li>${esc(RMB_UPS[id].text(rmbDef(p)))}</li>`))}">${RMB_UPS[id].name}</button>`).join('');
    return ['訓練場', '', '', `<div class="tr-stage"><div class="tr-chars">${chars}</div>
      <div class="tr-sec"><b>招式</b>點一下接到左鍵排最後面</div><div class="tr-moves">${moves}</div>
      <div class="tr-sec"><b>強化</b><span class="tr-seg">${[1, 2, 3].map(n => `<button class="${n === this.lv ? 'on' : ''}" data-tr="lv,${n}">${n}</button>`).join('')}</span>級　點一下插到最後一張有空格的招式</div><div class="tr-row">${boosts}</div>
      <div class="tr-sec"><b>右鍵升級</b><span class="tr-ups">${ups}</span></div></div>`];
  },
  acts: () => '<div class="tr-acts"><button class="btn" data-tr="reset">回開局牌組</button><button class="btn" data-tr="clear">清空</button></div>',   // 右邊牌組、「備用」那一行最右邊
  click(s) {
    const [v, x] = s.split(','); if (v === 'lv') { this.lv = +x; return true; }
    if (v === 'char') { Lobby.myChar = x; store.set('char', x); Fx.reset(); R.ease.clear(); Input.clear(); }   // 下次進來也是這個角色
    runDo({ k: 'train', v, id: x, ch: x, lv: this.lv }); return true;
  },
  key(e) {
    const op = TRAIN_KEYS[e.key.toLowerCase()]; if (!op || e.repeat || !Run.train || App.screen !== 'fight' || RoomUI.on || GameMenu.on) return;
    runDo(Object.assign({ k: 'train' }, op)); Sfx.play('ui');
  },
};
addEventListener('keydown', e => TrainUI.key(e));

// ---------- 右上角（小地圖的位置）：傷害表＋假人怎麼擺。全部用按鍵（滑鼠左鍵是打人） ----------
const TRAIN_ROWS = [['4', '會走動', 'walk'], ['5', '近戰反擊', 'melee'], ['6', '遠程反擊', 'shot']];
const TRAIN_FORM = { one: [[0, 0]], three: [[-14, 0], [0, 0], [14, 0]], five: [[0, -7], [-12, -3], [12, -3], [-7, 5], [7, 5]] };   // 擺法的小圖
function drawTrainPanel(ctx) {
  const T = W.train, D = Run.train, dps = trainDps(), w = 236, x = R.w - safeX() - w, y = safeY(), h = 352, L = x + 18, Rr = x + w - 18, line = yy => { ctx.fillStyle = '#3a2e24'; ctx.fillRect(L, yy, w - 36, 1); }, n = v => Math.round(v).toLocaleString('en-US');
  plate(ctx, x, y, w, h, null, 10); ctx.textBaseline = 'middle';
  const t = (s, X, Y, f, c, a = 'left') => { ctx.font = f + ' ' + GAME_FONT; ctx.fillStyle = c; ctx.textAlign = a; ctx.textBaseline = 'middle'; ctx.fillText(s, X, Y); };
  t('每秒傷害', L, y + 24, '700 14px', '#ece0d6'); t(`最近 ${CFG.DUMMY.win} 秒`, Rr, y + 24, '500 12px', '#9e9287', 'right');
  t(n(dps), Rr, y + 54, '900 34px', dps ? '#f3e6cc' : '#9e9287', 'right'); line(y + 78);
  [['總傷害', T.dmg, 0], ['其中收尾', T.fin, 1], ['其中毒', T.poison, 1]].forEach(([k, v, sub], i) => {
    const Y = y + 96 + i * 24; t(k, L + (sub ? 12 : 0), Y, '500 14px', sub ? '#cbbeb3' : '#ece0d6'); t(n(v), Rr - (sub ? 48 : 0), Y, '900 16px', v ? '#f3e6cc' : '#9e9287', 'right');
    if (sub) t(T.dmg ? Math.round(v / T.dmg * 100) + '%' : '—', Rr, Y, '500 13px', '#9e9287', 'right');
  });
  keyCap(ctx, L + 12, y + 170, 'R'); t('歸零', L + 32, y + 171, '700 13px', '#ece0d6'); line(y + 188);
  t('假人', L, y + 206, '700 14px', '#ece0d6');
  Object.keys(TRAIN_FORM).forEach((k, i) => {
    const bw = 58, bx = L + i * (bw + 13), by = y + 220, on = D.set === k, o = on ? 1.5 : 0.5; ctx.fillStyle = '#16100c'; ctx.fillRect(bx, by, bw, 38); ctx.strokeStyle = on ? '#ffd84d' : '#4a3e32'; ctx.lineWidth = o * 2; ctx.strokeRect(bx + o, by + o, bw - o * 2, 38 - o * 2);
    for (const [dx, dy] of TRAIN_FORM[k]) { const X = Math.round(bx + bw / 2 + dx * 0.95 + 9), Y = Math.round(by + 19 + dy); ctx.fillStyle = on ? '#d8c9ad' : '#7d7060'; ctx.fillRect(X - 2, Y - 8, 4, 4); ctx.fillRect(X - 5, Y - 3, 10, 2); ctx.fillRect(X - 1, Y - 4, 2, 11); }
    t(String(i + 1), bx + 8, by + 10, '900 12px', on ? '#ffd84d' : '#9e9287');
  });
  TRAIN_ROWS.forEach(([key, name, on], i) => { const Y = y + 280 + i * 25; keyCap(ctx, L + 12, Y, key); t(name, L + 34, Y + 1, '700 13px', '#ece0d6'); t(D[on] ? '開' : '關', Rr, Y + 1, '900 14px', D[on] ? '#ffd84d' : '#9e9287', 'right'); });
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
}

// ---------- 假人 ----------
// 會走動：底座換成兩個輪子的木板車（接在 DUMMY_ART 第 40 列以下），輪子兩張輪流
const DUMMY_CART = (() => {
  const a = ['.....KKKKKKKKKKKKKKKKKKK.....', '....KWWWWWWWWWWWWWWWWWWWK....', '....KwwwwwwwwwwwwwwwwwwwK....', '....KKKKKKKKKKKKKKKKKKKKK....', '.....KWWWK.........KWWWK.....', '.....KWKwK.........KWKwK.....', '.....KwwwK.........KwwwK.....', '......KKK...........KKK......'], b = a.slice();
  b[4] = '.....KWKWK.........KWKWK.....'; b[5] = '.....KKWKK.........KKWKK.....'; b[6] = '.....KwKwK.........KwKwK.....'; return [a, b].map(L => DUMMY_ART.px.slice(0, 40).concat(L.map(r => '..' + r + '.')));
})();
const dummyCart = d => (Run.train && Run.train.walk && !(d.stun > 0) ? Math.floor(W.t * CFG.TRAIN.walkR * TAU / CFG.TRAIN.walkT / 9) % 2 : 0);
// 開近戰＝手臂綁一支木棍，開遠程＝胸口綁一把弩。蓄力：棍子往後仰、弩弦拉開，頂端亮危險紅；出手：棍子往前打平、弩往後頓 1 格。座標是格：(0,0) 腳底、往上負、面向右
function drawDummyArms(ctx, d, v, me) {
  const T = Run.train; if (!T || !(T.melee || T.shot) || d.buried > 0) return;
  const G = 1 / CFG.VIEW.worldPx, A = d.atk, face = (A ? Math.cos(A.a) : (me ? me.x : d.x) - d.x) < 0 ? -1 : 1, on = k => (A && A.k === k ? A.st : ''), px = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x * G, y * G, w * G, h * G); }, bar = (x, y, w, h, c) => { px(x - 1, y - 1, w + 2, h + 2, INK); px(x, y, w, h, c); };
  ctx.save(); upright(ctx, v.x, v.y); ctx.translate(v.x, v.y - (d.held && !d.held.pin ? d.r * 0.6 : 0)); ctx.scale(face, 1);
  if (T.melee) {
    if (on('melee') === 'hit') { bar(11, -33, 13, 3, '#8a6a3a'); px(12, -33, 12, 1, '#b89a6a'); }
    else { const k = on('melee') === 'wind' ? 1 : 0; for (let i = 0; i < 4; i++) bar(11 - i * 2 * k, -36 - i * 3, 3, 3, '#8a6a3a'); for (let i = 0; i < 4; i++) px(11 - i * 2 * k, -36 - i * 3, 1, 3, '#b89a6a'); if (k) px(5, -45, 3, 3, HURT_C); }
    px(10, -33, 4, 2, '#d8c9ad');
  }
  if (T.shot) {
    const s = on('shot'), b = s === 'hit' ? -1 : 0, st = s === 'wind' ? -1 : 5; bar(-3 + b, -26, 12, 2, '#7a5634'); bar(7 + b, -31, 2, 12, '#8a6a3a');
    for (let q = 0; q < 5; q++) { const X = Math.round(7 - (7 - st) * q / 5) + b; px(X, -31 + q, 1, 1, '#d8c9ad'); px(X, -20 - q, 1, 1, '#d8c9ad'); }
    if (s === 'wind') px(9, -26, 3, 2, HURT_C);
  }
  ctx.restore();
}
function drawDummyTele(ctx, d) {
  const A = d.atk; if (!A || A.st !== 'wind') return; const v = R.ease.get('e' + d.id) || d, K = CFG.TRAIN[A.k], k = clamp(A.t / K.wind, 0, 1);
  if (A.k === 'melee') tele(ctx, k, K.wind - A.t, q => wedge(ctx, v.x, v.y, A.a, K.r * q, K.arc)); else teleLine(ctx, k, K.wind - A.t, v.x, v.y, A.a, 700);
}
