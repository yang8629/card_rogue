// DECKSTRIKE · finish.js：同色連成一串，打完放收尾（規則：docs/開發規劃.md「同色連成一串」；數字：CFG.FINISH）。開關 CFG.FINISH.on，關著時這個檔什麼都不改
//   左鍵排裡連著 min 張以上同色的招式＝一串，最後一張打完自動出收尾：紅砸（前面一隻）、藍衝（一路砍過去、無敵）、黃掃（身邊一圈）
//   開著時：強化插在招式上＝左鍵排裡緊跟在那張招式後面的強化（每張最多 CFG.BOOST.eat 張），牌左右的顏色 e 不看
'use strict';

// 顏色表：加一種顏色＝這裡多一行（規則、畫面、統計都照這張表跑）
//   cn 顏色名、name 收尾名、col 框和線、body 牌身；form 收尾的形狀（rush＝自己衝過去，其他打在這串最後一下打中的地方）、act 畫哪種動作（finish_ui.js FIN_DRAW）、icon 9×9 圖示；pct 收尾是這串傷害的幾成（min 張、多 1 張、再多）；ids 哪些招式
const FIN_COLS = {
  R: { cn: '紅', name: '砸', col: '#E5484D', body: '#542B27', act: 'smash', pct: [0.25, 0.4, 0.55], form: F => ({ shape: 'ring', arc: RING, range: F.redR, one: 1 }),
    icon: ['.WWWWWWW.', '.WWWWWWW.', '...WWW...', '....W....', '....W....', 'W...W...W', '.W..W..W.', '..WWWWW..', 'WWWWWWWWW'],
    ids: 'zap flurry storm arcslash upper heavy bigcharge allin primer signal wall crush wrath nockcard volley aimshot quickdraw twinshot bigwrench smite judge spade dspade swing smash' },
  B: { cn: '藍', name: '衝', col: '#4FA3FF', body: '#333F4E', act: 'rush', pct: [0.25, 0.4, 0.55], form: F => ({ shape: 'line', range: F.dash, dist: F.dash, width: F.dashW, rush: 1 }),
    icon: ['WW...WW..', '.WW...WW.', '..WW...WW', '...WW...W', '..WW...WW', '.WW...WW.', 'WW...WW..'],
    ids: 'pounce parry swat chasecut loadcut gload gchase gleap knife chaseknife pullvial toxmine shove charge chasebash loadbash backshot bowcharge pinshot chaseshot loadshot ward clamp callwr loadstaff dirt trench lspade cspade' },
  Y: { cn: '黃', name: '掃', col: '#FFC93D', body: '#5A4723', act: 'spin', pct: [0.25, 0.4, 0.55], form: F => ({ shape: 'ring', arc: RING, range: F.spinR }),
    icon: ['..WWWWW..', '.WW...WW.', 'WW.....W.', 'W.......W', 'W.......W', 'WW.....WW', '.WW...WW.', '..WWW.WWW', '.....WWW.'],
    ids: 'toss whirl thrust double stepcut relay quake tricut gspin bigvial fog plague shieldup spinshield maul call rift frost icicle icebloom frostring icebreak scatter relayshot bind scan sanct pitdig pitline stomp' },
};
// 每個角色三色的收尾各帶那個流派的招牌（docs/開發規劃.md「各角色的流派＝顏色」；數字 CFG.FINISH.kit）。傷害照舊＝這串 × 比例
//   mod(d 收尾的招式, S 這串記到的 { sum 傷害, pois 毒幾層, arm 護甲幾點 }, K 數字)：改形狀、狀態、掛效果（FIN_FX、CARD_FX 的名字）
//   d 的欄位：self 從自己身上打出去（朝要打的那隻）、leap 跳過去落地打一圈、flip 往後翻再打、ret 打完跳回原位、push 一路頂著怪
const FIN_KIT = {
  blade: {
    R: { text: '這串的電一次炸在那隻身上，旁邊帶電的分到 40%', mod(d, S, K) { d.shock = Math.max(d.shock || 0, K.shock); } },   // 牠一定帶電，分給旁邊照帶電的規則
    B: { text: '衝過去砍完跳回原位', mod(d) { d.ret = 1; } },
    Y: { text: '一圈刀光往外飛', mod(d, S, K) { d.range = K.wave; } },
  },
  great: {
    R: { text: '按住集氣，越久越痛；被打就沒了', mod(d, S, K) { Object.assign(d, { hold: K.hold }); d.fx.push('hold'); } },
    B: { text: '小一號的跳劈，落地震暈一圈', mod(d, S, K) { Object.assign(d, { leap: 1, shape: 'ring', arc: RING, range: K.leapR, stun: K.leapStun }); } },
    Y: { text: '大劍轉一圈，打中的上易傷', mod(d, S, K) { d.vuln = Math.max(d.vuln || 0, K.vuln); } },
  },
  alch: {
    R: { text: '這串上的毒再加一次在那隻身上，沒有傷害', mod(d, S) { d.dmg = 0; d.poison = Math.round(S.pois || 0); } },
    B: { text: '衝過去劃一刀上毒，路上的怪推開', mod(d, S, K) { d.kb = K.aside; } },
    Y: { text: '那隻身上的毒分一半給旁邊的怪', mod(d) { d.fx.push('fspread'); } },
  },
  guard: {
    R: { text: `這串存的護甲 ${CFG.FINISH.kit.armOut * 100}% 砸出去`, mod(d, S, K) { d.armOut = Math.round((S.arm || 0) * K.armOut); d.fx.push('farm'); } },
    B: { text: '頂著怪衝，撞到牆就暈', mod(d, S, K) { Object.assign(d, { push: 1, kb: K.pushKb, wallStun: K.wallStun }); } },
    Y: { text: `擋一下再掃一圈，擋到的話傷害 ×${CFG.FINISH.kit.parryMul}`, mod(d, S, K) { Object.assign(d, { stance: K.parry }); d.fx.push('stance'); } },
  },
  gunner: {
    R: { text: '一支重箭，搭著的箭一起射', mod(d, S, K) { Object.assign(d, { self: 1, one: 0, shape: 'line', shot: 1, range: K.arrow, width: K.arrowW }); d.fx.push('volley'); } },
    B: { text: '往後翻一段，回頭射一箭', mod(d, S, K) { Object.assign(d, { flip: 1, shot: 1, dist: K.flip, range: K.arrow, width: K.arrowW }); } },
    Y: { text: '落點一圈冰', mod(d, S, K) { d.chill = (d.chill || 0) + K.chill; } },
  },
  medic: {
    R: { text: '隔一段距離砸一個聖錘', mod(d, S, K) { Object.assign(d, { one: 0, range: K.hammerR }); } },
    B: { text: '衝過去，打中的怪都掉光球', mod(d) { d.fx.push('forbs'); } },
    Y: { text: '一圈聖光，上虛弱', mod(d, S, K) { d.weak = Math.max(d.weak || 0, K.weak); } },
  },
  digger: {
    R: { text: '鏟上有怪就砸下去，沒有就重鏟一下', mod(d, S, K) { Object.assign(d, { self: 1, one: 0, shape: 'circle', reach: K.spade, range: K.spadeR }); d.fx.push('fdrop'); } },
    B: { text: '衝過去鏟起一隻', mod(d) { d.fx.push('fscoop'); } },
    Y: { text: '身邊的怪往外推，推進坑就埋住', mod(d, S, K) { d.self = 1; d.kb = K.outKb; } },
  },
};
// 收尾的打擊感（畫面規範「收尾的打擊感」）：stop 打中停頓幾秒（一個數字，或照串 2／3／4 張以上）、kb 擊退（招牌自己有寫的照招牌）；
//   pass 衝的路上每砍到一隻停幾秒、each 每多打中一隻多停幾秒、full 集氣按滿再打中停幾秒、wall 頂著怪撞到牆停幾秒、parry 擋到那一下停幾秒
//   下面三個只有畫面用（finish_fx.js）：shake 震幾格、to 往哪震（d 往下、u 往上、a 順著打的方向；沒寫四面亂震）、lean 被打的怎麼歪（2 重擊、1 一般、0 不歪）
const FIN_FEEL = {
  R: { stop: [0.09, 0.11, 0.13], shake: [6, 8, 10], to: 'd', lean: 2 },
  B: { stop: 0.06, pass: 0.035, kb: 40, shake: 3, to: 'a', lean: 1 },
  Y: { stop: [0.06, 0.07, 0.08], kb: 60, shake: [4, 5, 6], lean: 1 },
  blade: { R: { stop: [0.13, 0.15, 0.17] }, Y: { each: 0.02, kb: 30 } },
  great: { R: { full: 0.16, fullShake: 12 }, B: { stop: 0.08, kb: 0, shake: 7, to: 'd' }, Y: { shake: [6, 7, 8], kb: 80 } },
  alch: { R: { stop: 0.05, shake: 0, lean: 0 }, B: { kb: 50 }, Y: { stop: 0.04, shake: 0, kb: 0 } },
  guard: { R: { shake: [8, 10, 12], kb: 30 }, B: { stop: 0, pass: 0, shake: 0, wall: 0.14, wallShake: 12 }, Y: { parry: 0.1, parryShake: 6 } },
  gunner: { R: { stop: 0.1, shake: 6 }, B: { stop: 0.04, kb: 30 }, Y: { stop: 0.06, shake: 4, kb: 0 } },
  medic: { R: { stop: 0.12, shake: 10 }, Y: { stop: 0.05, shake: 3 } },
  digger: { R: { stop: 0.12, shake: 10 }, B: { stop: 0.08, shake: 4, to: 'u' }, Y: { kb: 70 } },
};
const finFeel = (ch, c) => Object.assign({}, FIN_FEEL[c], (FIN_FEEL[ch] || {})[c]);
const byLen = (v, n) => (Array.isArray(v) ? v[clamp(n - CFG.FINISH.min, 0, v.length - 1)] : v || 0);   // n＝串幾張
// 收尾自己的效果（時間點跟 CARD_FX 一樣）
const FIN_FX = {
  fspread: { host(ev) { const e = ev.got.filter(x => !x.dead && x.hp > 0).sort((a, b) => dist(a, ev.at) - dist(b, ev.at))[0], P = RELEASE.poison; if (e && P.has(e)) P.go(e, 0, ev.p.slot); } },
  farm: { bonus(ev) { const p = ev.p, n = Math.round(Math.min(p.armor, ev.def.armOut)); if (!(n > 0)) return; p.armor -= n; ev.bonus += n; emitFx({ k: 'finarm', s: p.slot, n, x: Math.round(p.x), y: Math.round(p.y) }); } },
  forbs: { host: ev => dropOrbs(ev.p, ev.got, ev.got.length) },
  fdrop: { hit(ev) { const p = ev.p; if (!ev.held || p.recast.boss) return; const c = shapeCenter(ev.o, ev.def, ev.a); report(p, { k: 'drop', key: ev.key, x: Math.round(c.x), y: Math.round(c.y) }); p.recast = null; } },
  // 路上打中的裡面最近那隻：直接鏟起來（鏟子上已經有怪就不鏟）
  fscoop: { hit(ev) {
    const p = ev.p, R0 = rmbDef(p); if (p.recast) return;
    const e = ev.ids.map(enemyById).filter(x => x && !x.dead && x.hp > 0 && !x.held && dist(W.viewPos(x), p) < R0.reach + x.r + p.r + 40).sort((a, b) => dist(W.viewPos(a), p) - dist(W.viewPos(b), p))[0];
    if (e) grabFoe(p, R0, e, 'rmb');
  } },
};
Object.assign(CARD_FX, FIN_FX);
const CARD_COL = {};   // 招式 → 顏色；基本牌沒有（不算張數、也不切斷串）
for (const c in FIN_COLS) for (const id of FIN_COLS[c].ids.split(' ')) CARD_COL[id] = c;
const finOn = () => !!CFG.FINISH.on;
const finPct = (n, c) => { const P = FIN_COLS[c].pct; return n < CFG.FINISH.min ? 0 : P[Math.min(n - CFG.FINISH.min, P.length - 1)]; };

// 招式照順序排好 → 串：[{ c 顏色, us: [招式編號…] }]，只列夠長的。排尾不接回排頭
const finRuns = moves => finChains(moves).filter(x => x.us.length >= CFG.FINISH.min);
function finChains(moves) {   // 只有 1 張的也算
  const out = []; let r = null;
  for (const m of moves) {
    const c = CARD_COL[m.id]; if (!c) continue;
    if (r && c === r.c) r.us.push(m.u); else out.push(r = { c, us: [m.u] });
  }
  return out;
}
// 哪些招式打完不停（{ 編號: true }）：下一張換色才停；基本牌不算換色
function finLinks(moves) {
  const out = {}; let c = null;
  moves.forEach((m, i) => { c = CARD_COL[m.id] || c; const nx = moves[i + 1], k = nx && CARD_COL[nx.id]; if (nx) out[m.u] = !k || !c || k === c; });
  return out;
}
// 同一招連放（AA，數字 CFG.FINISH.aa）：同名牌連著放，這張是第幾張（從 0 算，滿 max 張重新算）；有沒有顏色都算
function aaSpot(slot, u) {
  if (!finOn()) return 0;
  const L = deckOf(slot), i = L.findIndex(c => c.u === u); return i < 0 ? 0 : aaCount(L)[i];
}
const aaCount = moves => { let n = 0; return moves.map((c, i) => { n = i && moves[i - 1].id === c.id ? n + 1 : 0; return n % CFG.FINISH.aa.max; }); };   // 一排招式每張是連放的第幾張（畫面用）
const AA_NAME = [null, '多一下', '大招'];
// 第 2 張：接著再打一下（跟強化「再一次」一樣放在後面那幾段）；第 3 張：出手前多蓄一下（wind 秒）、範圍變大、打中暈
const AA_FX = [null,
  (d, K) => Object.assign({}, d, { aa: 1, parts: [...d.parts, Object.assign({}, d, { twin: 1, heavy: 0, hitStop: K.stop[0], dmg: Math.round(d.dmg * K.part), at: CFG.CARD.twiceAt * (hasFx(d, 'twice') ? 2 : 1), hitAt: 0, parts: [], step: 0, parry: 0, tr: undefined })] }),
  (d, K) => { const big = x => { const o = Object.assign({}, x, { stun: Math.max(x.stun || 0, K.stun) }); for (const f of ['range', 'width', 'r']) if (x[f]) o[f] = Math.round(x[f] * (1 + K.big)); return o; }; return Object.assign(big(d), { aa: 2, wind: K.wind, hitStop: Math.max(d.hitStop || 0, K.stop[1]), hitAt: d.hitAt + K.wind, dur: d.dur + K.wind, cancel: d.cancel + K.wind, parts: d.parts.map(big) }); },
];
const aaDef = (d, slot, u) => { const F = AA_FX[aaSpot(slot, u)]; return F ? F(d, CFG.FINISH.aa) : d; };
// 這張招式在哪一串的第幾張（i 從 0 算）；不在串裡回傳 null
function finSpot(slot, u) {
  if (!finOn()) return null;
  for (const r of finRuns(deckOf(slot))) { const i = r.us.indexOf(u); if (i >= 0) return { run: r, i, n: r.us.length, last: i === r.us.length - 1 }; }
  return null;
}
const longestRun = slot => finRuns(deckOf(slot)).reduce((a, b) => (b.us.length > (a ? a.us.length : 0) ? b : a), null);

// ---------- 收尾的招式資料 ----------
//   代號 f<這串最後一張的編號>@<第幾次打這串>（後面照舊接 .p、~集氣幾格、% 擋到、#搭著幾支、.q）；傷害＝房主記的「這串每一下打中最痛那隻」加總（p.finS）× 比例
const FIN_KEY = /^f(\d+)@(\d+)(?:\.p(\d+))?(?:~([0-4]))?(%)?(?:#(\d))?(\.q)?$/;
const FIN_STATUS = ['vuln', 'weak', 'poison', 'chill', 'shock'];
const finShape = c => Object.assign(FIN_COLS[c].form(CFG.FINISH), CFG.FINISH.time[c]);
// 這串最後一張 u 的收尾；S＝這串記到的 { sum, pois, arm }（只給數字＝sum）；n 集氣幾格
function finDef(slot, ch, u, S, n) {
  const s = finSpot(slot, u); if (!s || !s.last) return null;
  if (!finPct(s.n, s.run.c)) return null;   // 比例 0＝不出收尾（量「沒有收尾」用）
  if (!S || typeof S !== 'object') S = { sum: S || 0 };
  const last = cardDef(findCard(slot, u), ch), d = Object.assign(finShape(s.run.c), { fin: s.run.c, dmg: Math.round((S.sum || 0) * finPct(s.n, s.run.c) * (CFG.FINISH.finChar[ch] || 1) * (1 + (CFG.FINISH.kit.holdMul - 1) * (n || 0) / 4)), heavy: 1, noStr: 1, tr: [], fx: [], parts: [] });
  for (const f of FIN_STATUS) if (last[f]) d[f] = last[f];
  const feel = finFeel(ch, s.run.c); Object.assign(d, { hitStop: byLen(feel.stop, s.n), kb: feel.kb || 0, len: s.n, each: feel.each || 0 });
  if (feel.full) d.hitStop = lerp(d.hitStop, feel.full, (n || 0) / 4);
  const kit = FIN_KIT[ch] && FIN_KIT[ch][s.run.c]; if (kit) kit.mod(d, S, CFG.FINISH.kit);
  return boostDef(d, boostsOf(slot, u));
}
function finMoveDef(p, key) {
  const m = FIN_KEY.exec(key); if (!m || !finOn()) return null;
  const S = p.finS && p.finS[m[2]], B = finDef(p.slot, cardOwner(p), +m[1], S, +m[4] || 0); if (!B || (m[4] != null && !hasFx(B, 'hold'))) return null;
  if (m[6] != null && !(hasFx(B, 'volley') && +m[6] >= 1 && +m[6] <= CFG.CARD.nockMax)) return null;
  if (m[5] && hasFx(B, 'stance')) B.dmg = Math.round(B.dmg * CFG.FINISH.kit.parryMul);   // 架勢擋到（代號有 %）：掃得更痛
  const d = m[6] != null ? volleyDef(B, +m[6]) : B;
  const x = m[3] != null ? d.parts[+m[3]] : d;
  return !m[7] ? x || null : x && x.bst && x.bst.quake ? quakeDef(x) : null;
}

// ---------- 出招（自己電腦） ----------
//   p.strk：正在打的那一串 { id 第幾次, u0 哪一串, next 下一張該是第幾張 }
//   p.finQ：打完了、等著出的收尾 [{ u, id, rm, t 還要等幾秒（最後一張打出去才有）, x, y, e 打中的怪 }]；等瓶子落地的時候照樣能出下一招，所以可能同時有兩個
//   衝刺、右鍵不會斷；停手（resetPile）、倒地、沒照順序就作廢
function finCard(p, u) {   // 翻到這張：回傳這張算在第幾次的串裡（0＝不算）
  const c = findCard(p.slot, u); if (c && !CARD_COL[c.id]) return 0;   // 基本牌：不算、也不斷
  const s = finSpot(p.slot, u); if (!s) { p.strk = null; return 0; }
  const u0 = s.run.us[0];
  if (s.i === 0 && !(p.strk && p.strk.u0 === u0 && p.strk.next === 1 && p.strk.twin)) { p.finN = (p.finN || 0) + 1; p.strk = { id: p.finN, u0, next: 1, twin: hasRelic(p.slot, 'twin') }; }   // 雙起手（遺物）：第一張出兩次，第二次不重算
  else if (p.strk && p.strk.u0 === u0 && s.i === p.strk.next) p.strk.next++;
  else if (s.i > 0) { finDrop(p, '順序亂了'); return 0; }
  else p.strk.twin = false;
  const id = p.strk.id;
  if (s.last) { (p.finQ = p.finQ || []).push({ u, id, rm: p.room, t: null }); p.strk = null; }
  return id;
}
const finSkip = p => { const x = p.pile[0], s = x && finSpot(p.slot, x.u); if (s && p.strk && p.strk.next === s.i) p.strk.next++; };   // 閃身（遺物）跳過一張不算斷
function finDrop(p, why) { if (p.strk && why) emitLocal({ k: 'finbreak', s: p.slot, u: p.strk.u0, n: p.strk.next, why }); p.strk = null; }
// 最後一張打出去的那一刻：記住打中哪裡（打中的怪會動，記是哪一隻）、多久後才真的打中（瓶子要落地、多段的要打完）
function finMark(p, act, def, a, ids) {
  const x = KEY_RE.exec(act.key), D = act.f && x && (p.finQ || []).find(q => q.id === act.f && q.t == null && q.u === +x[1]); if (!D) return;
  const SH = SHAPE_SIM[def.shape], lob = SH.thrown, at = id => W.viewPos(enemyById(id)), near = ids.filter(enemyById).sort((m, n) => dist(at(m), p) - dist(at(n), p))[0];
  D.t = (lob ? def.fly + (def.fuse || 0) + 1 / 30 : 0) + Math.max(0, ...def.parts.map(q => q.at || 0));
  const L = def.arc ? CFG.FINISH.front : lenOf(p, def, a);   // 沒打中：近戰打在身前，直線打在盡頭
  Object.assign(D, near != null ? { e: near, x: at(near).x, y: at(near).y } : lob ? SH.land(p, def, a, p)[0] : { x: p.x + Math.cos(a) * L, y: p.y + Math.sin(a) * L });
}
// 每一步：該出的收尾（沒有回傳 undefined）。最後一張還沒打出去就被衝刺、右鍵取消：不用等，打在身前
function finReady(p, dt) {
  for (const D of p.finQ || []) {
    if (D.t != null) D.t -= dt;
    else if (!p.act || (p.act.kind === 'card' && p.act.f !== D.id)) Object.assign(D, { t: 0, x: p.x + Math.cos(p.aim) * CFG.FINISH.front, y: p.y + Math.sin(p.aim) * CFG.FINISH.front });
  }
  return (p.finQ || []).find(D => D.t != null && D.t <= 0);
}
// 收尾打在哪：打中的那隻現在的位置；死了改打離那裡最近的一隻（near 內），沒有就打原地
function finAim(p, D) {
  if (D.e == null) return D;
  const e = enemyById(D.e); if (e && !e.dead && e.hp > 0) return W.viewPos(e);
  const L = foesOf(p).filter(f => !f.dead && f.hp > 0).map(f => W.viewPos(f)).map(v => ({ x: v.x, y: v.y, d: dist(v, D) })).filter(v => v.d <= CFG.FINISH.near);
  return L.length ? L.reduce((a, b) => (b.d < a.d ? b : a)) : D;
}
// 能出下一招了：放收尾。冷卻（欠著的出完等、一輪打完的停頓）從收尾之後才算
function finStart(p, D) {
  p.finQ = p.finQ.filter(q => q !== D);
  const key = `f${D.u}@${D.id}`, def = D.rm === p.room && moveDef(p, key); if (!def) return false;
  p.idle = 0;
  if (!def.rush) {
    if (prepFx(def)) { startBeat(p, key); p.act.due = D; } else finStrike(p, D, key);   // 集氣、架勢：準備完才打（releaseCard）
    return true;
  }
  const a = def.flip ? p.aim + Math.PI : p.aim, far = def.leap ? clamp(Math.hypot(p.aimX - p.x, p.aimY - p.y), 40, def.dist) : def.dist;
  rushAct(p, 'finrush', def, a, far, def.dur, Object.assign({ origin: finAt(p) }, def.push ? { got: [] } : def.leap || def.flip ? null : { cut: [] }), key);
  report(p, { k: 'play', key }); runBoost(def, 'play', { p, def, key, a });
  emitLocal({ k: 'act', s: p.slot, key, a: +a.toFixed(2), x: Math.round(p.x), y: Math.round(p.y) });
  return true;
}
const finAt = (p, v = p) => ({ x: v.x, y: v.y, r: p.r, room: p.room, slot: p.slot });
function finStrike(p, D, key) {
  const v = finAim(p, D), def = moveDef(p, key);
  const F = def && finFeel(cardOwner(p), def.fin);
  if (F && F.parry && key.includes('%')) { p.hitStop = Math.max(p.hitStop || 0, F.parry); emitLocal({ k: 'finparry', s: p.slot, x: Math.round(p.x), y: Math.round(p.y) }); }
  if (F && F.full && key.includes('~4')) { p.hitStop = Math.max(p.hitStop || 0, 0.05); emitLocal({ k: 'finfull', s: p.slot, x: Math.round(p.x), y: Math.round(p.y) }); }
  strikeBeat(p, key, def && def.self ? Object.assign(finAt(p), { a: angTo(p, v), self: 1 }) : finAt(p, v)); if (p.act) p.act.due = D;
}
// 集氣中被打：這次收尾沒了（relics.js onMyHurt）
function finHurtMe(p) { const A0 = p.act; if (!A0 || A0.kind !== 'hold' || !A0.due) return; p.act = null; const s = finSpot(p.slot, A0.due.u); emitLocal({ k: 'finbreak', s: p.slot, u: A0.due.u, n: s ? s.n : 0, why: '被打斷' }); }
// 衝的路上：每砍到一隻就冒火花、停一下（傷害等衝完一起算）；停頓的時間補進無敵
function finPass(p, act) {
  const o = act.origin, ids = segmentHits(foesOf(p), o.x, o.y, p.x, p.y, act.def.width).filter(id => !act.cut.includes(id)); if (!ids.length) return;
  const s = Math.min(finFeel(cardOwner(p), act.def.fin).pass || 0, CFG.FINISH.passMax - (act.slow || 0)); act.slow = (act.slow || 0) + s; act.cut.push(...ids);   // 整段加起來最多停 passMax 秒
  p.hitStop = Math.max(p.hitStop || 0, s); p.dInv += s;
  if (W.onLocalHit) W.onLocalHit(p, ids, { a: act.a, def: act.def, pass: 1 }, false);
}
// 衝完：一路上碰到的都打中（撞牆就到牆前）；跳過去的打落地一圈、往後翻的回頭射、頂著怪的路上已經打了（stepAct）
function finRushEnd(p, act) {
  const def = act.def, o = act.origin, here = def.leap || def.flip, at = here ? finAt(p) : o, a = def.flip ? Math.atan2(p.aimY - p.y, p.aimX - p.x) : act.a;
  const ids = act.got || (here ? shapeHits(at, def, a) : segmentHits(foesOf(p), o.x, o.y, p.x, p.y, def.width));
  if (ids.length && !act.got) { reportHit(p, act.key, ids, a, 0, def.bk ? { nk: 1 } : null); p.hitStop = Math.max(p.hitStop || 0, def.hitStop || 0); if (W.onLocalHit) W.onLocalHit(p, ids, { a, def, cut: act.cut }, false); }
  const F = finFeel(cardOwner(p), def.fin); if (F.wall && act.got && act.got.length && Math.hypot(p.x - o.x, p.y - o.y) < def.dist * 0.9) { p.hitStop = Math.max(p.hitStop || 0, F.wall); if (W.onLocalHit) W.onLocalHit(p, act.got, { a, def, wall: 1 }, false); }   // 頂到牆
  runFx(def, 'hit', { p, def, key: act.key, a, ids, o: at });
  fireRest(p, act.key, def, a, ids, 0, at);
  const d = Math.hypot(o.x - p.x, o.y - p.y); if (def.ret && d > 10) rushAct(p, 'finback', def, angTo(p, o), d, CFG.FINISH.kit.ret, null, act.key);
}

// ---------- 房主：記每一串打了多少 ----------
//   一下＝打中最痛那隻的傷害；上的毒＝上了幾層 × 右鍵引爆每層的傷害。裂地晚炸的不算
const finPoison = p => { const D = moveDef(p, 'rmb'); return D && D.kind === 'detonate' ? D.per : 0; };   // 一層毒算多少＝右鍵引爆每層的傷害
const finHp = () => (finOn() ? CFG.FINISH.hp : 1);   // 怪和王的血倍率（只有開著時）
function finHurt(p, e, hit) { const n = e.poison || 0, v = hit(); const k = Math.max(0, (e.poison || 0) - n); return { v, k, all: v + k * finPoison(p) }; }
//   v 傷害、k 毒幾層（最痛那隻）、arm 這一下多了幾點護甲
function finGain(p, id, v, k, arm) {
  if (!id || !finOn()) return;
  const S = p.finS = p.finS || {}; const X = S[id] = S[id] || { sum: 0, pois: 0, arm: 0 }; X.sum += v; X.pois += k || 0; X.arm += Math.max(0, arm || 0);
  for (const k of Object.keys(S)) if (+k < id - 3) delete S[k];   // 只留最近幾次（收尾的再一次會晚一點到）
}
function finStat(slot, c, v) { const st = W.stats[slot]; if (st) { const F = st.fin = st.fin || { n: 0 }; if (v) F[c] = (F[c] || 0) + v; else F.n++; } }

// ---------- 強化插在招式上、排牌 ----------
// 一排切成一組一組：[{ m 招式, b: [插在上面的強化] }]；最前面沒有招式的強化放 m: null
function finGroups(L) { const G = []; for (const c of L) { if (!isBoost(c)) G.push({ m: c, b: [] }); else { if (!G.length) G.push({ m: null, b: [] }); G[G.length - 1].b.push(c); } } return G; }
const finFlat = G => G.flatMap(g => (g.m ? [g.m] : []).concat(g.b));
function finEat(rw, ups) {
  const B = CFG.BOOST, eat = {}, via = {}, to = {}, why = {};
  for (const [u, L, max] of [...finGroups(rw.left).map(g => [g.m && g.m.u, g.b, B.eat]), ['rmb', rw.right, Math.min(B.eatRmb, B.eat + ups)]]) {
    if (u == null) { for (const c of L) why[c.u] = 'loose'; continue; }
    eat[u] = L.slice(0, max).map(c => c.u); via[u] = {};
    L.forEach((c, i) => { if (i < max) to[c.u] = [u]; else why[c.u] = 'full'; });
  }
  return { eat, via, to, why };
}
//   place：強化 { u, on 插在哪張招式 } 或 { u, z, i }（左鍵排插在第 i 張前面那張招式上）；招式帶著插在上面的強化一起走，拿回備用區時強化也回去
//   swap：兩張都在左鍵排＝連強化一起換；跟備用區換＝強化留在原位給新的那張；merge 不看顏色
const FIN_OPS = {
  place(N, a, op) {
    const z = op.on != null ? 'left' : op.z; if (!ROWS.includes(z)) return false;
    if (isBoost(a.c)) {
      let on = N.left.findIndex(c => c.u === op.on) + 1; while (on && N.left[on] && isBoost(N.left[on])) on++;   // 排在已經插著的後面
      const at = op.on != null ? on : Number.isInteger(op.i) ? clamp(op.i, 0, N[z].length) : N[z].length;
      if (z === 'left' && (!at || (op.on != null && !N.left.some(c => c.u === op.on && !isBoost(c))) || !N.left.slice(0, at).some(c => !isBoost(c)))) return false;
      N[a.z].splice(a.i, 1); N[z].splice(a.z === z && at > a.i ? at - 1 : at, 0, a.c); return true;
    }
    if (z === 'right') return false;
    const G = finGroups(N.left), k = a.z === 'left' ? G.findIndex(g => g.m === a.c) : -1, g = k >= 0 ? G[k] : { m: a.c, b: [] };
    let at = G.length; if (Number.isInteger(op.i)) { let n = 0; at = 0; while (at < G.length && n < op.i) { n += 1 + G[at].b.length; at++; } }
    if (k >= 0) { G.splice(k, 1); if (at > k) at--; } else N.bag.splice(a.i, 1);
    if (z === 'bag') N.bag.push(g.m, ...g.b); else G.splice(at, 0, g);
    N.left = finFlat(G); return G.length ? true : 'last';
  },
  swap(N, a, op) {
    const b = seatOf(N, op.v); if (!b || a.c === b.c || isBoost(a.c) || isBoost(b.c)) return false;
    if (a.z === 'left' && b.z === 'left') { const G = finGroups(N.left), i = G.findIndex(g => g.m === a.c), j = G.findIndex(g => g.m === b.c); [G[i], G[j]] = [G[j], G[i]]; N.left = finFlat(G); } else { N[a.z][a.i] = b.c; N[b.z][b.i] = a.c; }
    return true;
  },
  merge(N, a, op) {
    const b = seatOf(N, op.v); if (!b || a.c === b.c || !isBoost(a.c) || !isBoost(b.c) || a.c.id !== b.c.id || a.c.lv !== b.c.lv || b.c.lv >= BOOST_LV) return false;
    N[a.z].splice(a.i, 1); b.c.lv++; return true;
  },
};
const finFull = rw => finGroups(rw.left).some(g => g.b.length > CFG.BOOST.eat);
