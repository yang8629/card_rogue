// DECKSTRIKE · finish.js：同色連成一串，打完放收尾（規則：docs/開發規劃.md「同色連成一串」；數字：CFG.FINISH）
//   左鍵排裡同色連著、有 min 種以上不同的招＝一串（同一招重複放：不斷串、傷害照算進去，但不多算一種），最後一張打完自動出收尾：紅砸（前面一隻）、藍衝（一路砍過去、無敵）、黃掃（身邊一圈）
'use strict';

// 顏色表：加一種顏色＝這裡多一行（規則、畫面、統計都照這張表跑）
//   cn 顏色名、name 收尾名、col 框和線、body 牌身；form 收尾的形狀（rush＝自己衝過去，其他打在這串最後一下打中的地方）、act 畫哪種動作（finish_ui.js FIN_DRAW）、icon 9×9 圖示；pct 收尾是這串傷害的幾成（min 種、多 1 種、再多…；只寫一個＝都一樣）；ids 哪些招式
const FIN_COLS = {
  R: { cn: '紅', name: '砸', col: '#E5484D', body: '#542B27', act: 'smash', pct: [0.35, 0.6, 0.8, 1], form: F => ({ shape: 'ring', arc: RING, range: F.redR, one: 1 }),
    icon: ['.WWWWWWW.', '.WWWWWWW.', '...WWW...', '....W....', '....W....', 'W...W...W', '.W..W..W.', '..WWWWW..', 'WWWWWWWWW'],
    ids: 'groundcut holyray tridart shieldslam zap flurry storm arcslash upper heavy bigcharge allin primer signal thickvial dart wall crush wrath nockcard volley aimshot quickdraw twinshot bigwrench smite judge spade dspade swing smash' },
  B: { cn: '藍', name: '衝', col: '#4FA3FF', body: '#333F4E', act: 'rush', pct: [0.35, 0.6, 0.8, 1], form: F => ({ shape: 'line', range: F.dash, dist: F.dash, width: F.dashW, rush: 1 }),
    icon: ['WW...WW..', '.WW...WW.', '..WW...WW', '...WW...W', '..WW...WW', '.WW...WW.', 'WW...WW..'],
    ids: 'hookcut pounce parry swat chasecut loadcut gload gchase gleap knife chaseknife pullvial toxmine shove charge chasebash loadbash backshot bowcharge pinshot chaseshot loadshot ward holybolt clamp callwr loadstaff dirt trench lspade cspade' },
  Y: { cn: '黃', name: '掃', col: '#FFC93D', body: '#5A4723', act: 'spin', pct: [0.35, 0.6, 0.8, 1], form: F => ({ shape: 'ring', arc: RING, range: F.spinR }),
    icon: ['..WWWWW..', '.WW...WW.', 'WW.....W.', 'W.......W', 'W.......W', 'WW.....WW', '.WW...WW.', '..WWW.WWW', '.....WWW.'],
    ids: 'windcut halo pushvial hookspade toss whirl thrust double stepcut relay quake tricut gspin bigvial fog plague shieldup spinshield maul call rift frost icicle icebloom frostring icebreak scatter relayshot bind scan sanct pitdig pitline stomp' },
};
// 每個角色三色的收尾各帶那個流派的招牌（docs/開發規劃.md「各角色的流派＝顏色」；數字 CFG.FINISH.kit）。傷害照舊＝這串 × 比例
//   mod(d 收尾的招式, S 這串記到的 { sum 傷害, pois 毒幾層, arm 護甲幾點 }, K 數字)：改形狀、狀態、掛效果（FIN_FX、CARD_FX 的名字）
//   say：開局選第一張招式時那一行（11 個字以內）
//   name：收尾的名字（一個字；沒寫＝顏色表的砸／衝／掃），一律用 finName 拿；icon 自己的 9×9 圖示（沒寫＝顏色表的）
//   tox：沒有傷害、只給毒（畫面不寫 %）
//   d 的欄位：self 從自己身上打出去（朝要打的那隻）、leap 跳過去落地打一圈、flip 往後翻再打、spot 起跳前記住這串最後一下打中的地方（留一瓶），落地那一下打那裡、ret 打完跳回原位、push 一路頂著怪
const FIN_KIT = {
  blade: {
    R: { say: '電一次炸開', text: '這串的電一次炸在那隻身上，旁邊帶電的分到 40%', mod(d, S, K) { d.shock = Math.max(d.shock || 0, K.shock); } },   // 牠一定帶電，分給旁邊照帶電的規則
    B: { say: '衝過去砍完跳回來', text: '衝過去砍完跳回原位', mod(d) { d.ret = 1; } },
    Y: { say: '一圈刀光往外飛', text: '一圈刀光往外飛', mod(d, S, K) { d.range = K.wave; } },
  },
  great: {
    R: { say: '按住集氣，重砸一下', text: '按住集氣，越久越痛；被打就沒了', mod(d, S, K) { Object.assign(d, { hold: K.hold }); d.fx.push('hold'); } },
    B: { say: '跳過去劈，震暈一圈', name: '劈', icon: ['.WWWW....', 'WW..WW...', 'W....W...', 'W..WWWWW.', 'W...WWW..', 'W....W...', '..W.....W', '...W...W.', 'WWWWWWWWW'], text: '小一號的跳劈，落地震暈一圈', mod(d, S, K) { Object.assign(d, { leap: 1, shape: 'ring', arc: RING, range: K.leapR, stun: K.leapStun }); } },
    Y: { say: '大劍轉一圈，上易傷', text: '大劍轉一圈，打中的上易傷（' + VULN_SAY + '）', mod(d, S, K) { d.vuln = Math.max(d.vuln || 0, K.vuln); } },
  },
  alch: {
    R: { say: '這串的毒再上一次', name: '疊', icon: ['....W....', '...WWW...', '..WWWWW..', '..WWWWW..', 'W..WWW..W', '.WW...WW.', 'W..WWW..W', '.WW...WW.', '...WWW...'], tox: 1, text: '這串上的毒再加一次在那隻身上，沒有傷害', mod(d, S) { d.dmg = 0; d.poison = Math.round(S.pois || 0); } },
    B: { say: '往後跳，把怪拉近', name: '拉', icon: ['WW.....WW', '.WW...WW.', '..WW.WW..', '...W.W...', '..WW.WW..', '.WW...WW.', 'WW.....WW'], text: '最後打中的地方留一瓶，自己往後跳；瓶子炸一圈，把怪拉近，這串上的毒再上一次', mod(d, S, K) { Object.assign(d, { flip: 1, spot: 1, dist: K.hop, shape: 'ring', arc: RING, range: K.vortR, kb: 0, poison: Math.round(S.pois || 0) }); d.fx.push('fvort'); } },
    Y: { say: '毒分給旁邊的怪', name: '散', icon: ['.........', '.........', '..W...W..', '.WW...WW.', 'WWW.W.WWW', '.WW...WW.', '..W...W..', '.........', '.........'], text: '那隻身上的毒分一半給旁邊的怪', mod(d) { d.fx.push('fspread'); } },
  },
  guard: {
    R: { say: '用掉護甲砸更痛', text: `用掉這串存的護甲 ${CFG.FINISH.kit.armOut * 100}%，加進這一砸`, mod(d, S, K) { d.armOut = Math.round((S.arm || 0) * K.armOut); d.fx.push('farm'); } },
    B: { say: '頂著怪去撞牆', text: '頂著怪衝，撞到牆就暈', mod(d, S, K) { Object.assign(d, { push: 1, kb: K.pushKb, wallStun: K.wallStun }); } },
    Y: { say: '擋一下，再掃一圈', text: `擋一下再掃一圈，擋到的話傷害 ×${CFG.FINISH.kit.parryMul}`, mod(d, S, K) { Object.assign(d, { stance: K.parry }); d.fx.push('stance'); } },
  },
  gunner: {
    R: { say: '一支很重的箭', name: '射', icon: ['.....W...', '.....WW..', 'W.W..WWW.', 'WWWWWWWWW', 'W.W..WWW.', '.....WW..', '.....W...'], text: '一支重箭，「搭箭」存的箭一起射', mod(d, S, K) { Object.assign(d, { self: 1, one: 0, shape: 'line', shot: 1, range: K.arrow, width: K.arrowW }); d.fx.push('volley'); } },
    B: { say: '往後翻，回頭射', name: '翻', icon: ['...WWWW..', '..WW..WW.', '..W....WW', '..W.....W', 'WWWWW...W', '.WWW....W', '..W.....W', '.........', 'WWWWWWWWW'], text: '往後翻一段，回頭射一箭', mod(d, S, K) { Object.assign(d, { flip: 1, shot: 1, dist: K.flip, range: K.arrow, width: K.arrowW }); } },
    Y: { say: '落點炸一圈冰', name: '凍', icon: ['W...W...W', '.W.WWW.W.', '..W.W.W..', '.W.WWW.W.', 'WWWW.WWWW', '.W.WWW.W.', '..W.W.W..', '.W.WWW.W.', 'W...W...W'], text: '落點一圈冰', mod(d, S, K) { d.chill = (d.chill || 0) + K.chill; } },
  },
  medic: {
    R: { say: '遠遠砸下聖錘', text: '隔一段距離砸一個聖錘', mod(d, S, K) { Object.assign(d, { one: 0, range: K.hammerR }); d.fx.push('forbs'); } },
    B: { say: '衝過去，沿路都打到', text: '衝過去，沿路的怪都打到', mod(d) { d.fx.push('forbs'); } },
    Y: { say: '一圈聖光，上虛弱', text: '一圈聖光，上虛弱', mod(d, S, K) { d.weak = Math.max(d.weak || 0, K.weak); d.fx.push('forbs'); } },
  },
  digger: {
    R: { say: '把怪掄起來砸', text: '鏟上有怪就砸下去，沒有就重鏟一下', mod(d, S, K) { Object.assign(d, { self: 1, one: 0, shape: 'circle', reach: K.spade, range: K.spadeR }); d.fx.push('fdrop'); } },
    B: { say: '衝過去鏟起一隻', text: '衝過去鏟起一隻', mod(d) { d.fx.push('fscoop'); } },
    Y: { say: '把身邊的怪推開', text: '身邊的怪往外推，推進坑就埋住', mod(d, S, K) { d.self = 1; d.kb = K.outKb; } },
  },
};
// 收尾的打擊感（畫面規範「收尾的打擊感」）：stop 打中停頓幾秒（一個數字，或照串 2／3／4 種以上）、kb 擊退（招牌自己有寫的照招牌）；
//   pass 衝的路上每砍到一隻停幾秒、each 每多打中一隻多停幾秒、full 集氣按滿再打中停幾秒、wall 頂著怪撞到牆停幾秒、parry 擋到那一下停幾秒
//   下面三個只有畫面用（finish_fx.js）：shake 震幾格、to 往哪震（d 往下、u 往上、a 順著打的方向；沒寫四面亂震）、lean 被打的怎麼歪（2 重擊、1 一般、0 不歪）
const FIN_FEEL = {
  R: { stop: [0.12, 0.14, 0.16], shake: [8, 10, 12], to: 'd', lean: 2 },
  B: { stop: [0.09, 0.11, 0.13], pass: 0.035, kb: 40, shake: 6, to: 'a', lean: 1 },   // 最後一隻 lean 2
  Y: { stop: [0.09, 0.11, 0.13], kb: 60, shake: [7, 8, 9], lean: 2 },
  blade: { R: { stop: [0.14, 0.16, 0.18] }, Y: { each: 0.02, kb: 30 } },
  great: { R: { full: 0.19, fullShake: 13 }, B: { stop: 0.12, kb: 0, shake: 9, to: 'd' }, Y: { shake: [9, 10, 11], kb: 80 } },
  alch: { R: { stop: 0.05, shake: 0, lean: 0 }, B: { stop: [0.09, 0.11, 0.13], shake: 6, kb: 0, lean: 2 }, Y: { stop: 0.04, shake: 0, kb: 0, lean: 1 } },
  guard: { R: { shake: [10, 12, 14], kb: 30 }, B: { stop: 0, pass: 0, shake: 0, wall: 0.16, wallShake: 13 }, Y: { parry: 0.1, parryShake: 6 } },
  gunner: { R: { stop: 0.13, shake: 9 }, B: { stop: 0.09, kb: 30, lean: 2 }, Y: { stop: 0.09, shake: 6, kb: 0 } },
  medic: { R: { stop: 0.15, shake: 11 }, Y: { stop: 0.09, shake: 6 } },
  digger: { R: { stop: 0.15, shake: 11 }, B: { stop: 0.11, shake: 5, to: 'u' }, Y: { kb: 70 } },
};
const finFeel = (ch, c) => Object.assign({}, FIN_FEEL[c], (FIN_FEEL[ch] || {})[c]);
const byLen = (v, n) => (Array.isArray(v) ? v[clamp(n - CFG.FINISH.min, 0, v.length - 1)] : v || 0);   // n＝串幾種招
// 收尾自己的效果（時間點跟 CARD_FX 一樣）
const FIN_FX = {
  fspread: { host(ev) { const e = ev.got.filter(x => !x.dead && x.hp > 0).sort((a, b) => dist(a, ev.at) - dist(b, ev.at))[0], P = RELEASE.poison; if (e && P.has(e)) P.go(e, 0, ev.p.slot); } },
  farm: { bonus(ev) { const p = ev.p, n = Math.round(Math.min(p.armor, ev.def.armOut)); if (!(n > 0)) return; p.armor -= n; ev.bonus += n * dmgUp(p.slot) * (ev.def.cand || 1); emitFx({ k: 'finarm', s: p.slot, n, x: Math.round(p.x), y: Math.round(p.y) }); } },
  // 瓶子炸開打中的怪往圓心拉 vortD（跟強化「吸引」同一套 pullStep）；王、被抓著的、鑽在地下的不動
  fvort: { host(ev) { const K = CFG.FINISH.kit; for (const e of ev.got) if (!e.dead && e.hp > 0 && !isBoss(e) && !e.held && !(e.buried > 0)) { const d = dist(e, ev.at), u = d > 0 ? Math.min(1, K.vortD / d) : 0; e.pull = { x: lerp(e.x, ev.at.x, u), y: lerp(e.y, ev.at.y, u), t: K.vortT }; } } },
  // 驅魔神官的收尾最多掉 orbFin 顆（一般的牌一刀最多 orbMax 顆）
  forbs: { host: ev => dropOrbs(ev.p, ev.got, CFG.CARD.orbFin) },
  fdrop: { hit(ev) { const p = ev.p; if (!ev.held || p.recast.boss) return; const c = shapeCenter(ev.o, ev.def, ev.a); report(p, { k: 'drop', key: ev.key, x: Math.round(c.x), y: Math.round(c.y) }); p.recast = null; } },
  // 路上打中的裡面最近那隻：直接鏟起來（鏟子上已經有怪就不鏟）
  fscoop: { hit(ev) {
    const p = ev.p, R0 = rmbDef(p); if (p.recast) return;
    const e = ev.ids.map(enemyById).filter(x => x && !x.dead && x.hp > 0 && !x.held && dist(W.viewPos(x), p) < R0.reach + x.r + p.r + 40).sort((a, b) => dist(W.viewPos(a), p) - dist(W.viewPos(b), p))[0];
    if (e) grabFoe(p, R0, e, 'rmb');
  } },
};
Object.assign(CARD_FX, FIN_FX);
// 這張是不是這串的最後一張（自己一張、沒有顏色的也算）：重箭用
const runEnd = (L, c, R) => { const r = CARD_COL[c.id] && finChains(L, R).find(q => q.us.includes(c.u)); return !r || r.us[r.us.length - 1] === c.u; };
const CARD_COL = {};   // 招式 → 顏色；基本牌沒有（不算張數、也不切斷串）
for (const c in FIN_COLS) for (const id of FIN_COLS[c].ids.split(' ')) CARD_COL[id] = c;
const finName = (c, ch) => ((FIN_KIT[ch] || {})[c] || {}).name || FIN_COLS[c].name;   // 這個角色這色的收尾叫什麼
const finPct = (n, c) => { const P = FIN_COLS[c].pct; return n < CFG.FINISH.min ? 0 : P[Math.min(n - CFG.FINISH.min, P.length - 1)]; };

// 招式照順序排好 → 串：[{ c 顏色, us: [招式編號…], ids 有哪些招, n 幾種 }]，只列夠長的（看 n，不看幾張）。排尾不接回排頭
//   R：這個人的遺物改了哪裡算一串（relics.js rowRule，沒有＝''）：c 染血布、b 雙生骨、o 頭尾相連、t 厚葬、q 急收
//   頭尾相連：排尾那串和排頭那串同色就併成一筆（us 先排尾再排頭，head＝排頭從第幾張開始），放在最前面
const finMin = R => (R && R.includes('t') ? CFG.FINISH.thick.min : CFG.FINISH.min);   // 幾種招以上才收尾
const finRuns = (moves, R) => finChains(moves, R).filter(x => x.n >= finMin(R));
function finChains(moves, R = '') {   // 只有 1 種的也算
  const out = [], cloth = R.includes('c'); let r = null;
  for (const m of moves) {
    const c = CARD_COL[m.id] || (cloth && r ? r.c : null); if (!c) continue;
    if (!r || c !== r.c) out.push(r = { c, us: [], ms: [], n: 0, R });
    r.us.push(m.u); r.ms.push(m.id);
  }
  if (R.includes('o') && out.length > 1 && out[0].c === r.c) { out.pop(); out[0] = { c: r.c, us: r.us.concat(out[0].us), ms: r.ms.concat(out[0].ms), n: 0, R, head: r.us.length }; }
  for (const q of out) q.n = runKinds(q);
  return out;
}
// 這串第 a 張到第 b 張（不含）算幾種招
const runKinds = (r, a = 0, b = r.ms.length) => (r.R.includes('b') ? Math.max(0, b - a) : new Set(r.ms.slice(a, b)).size);
// 哪些招式打完不停（{ 編號: true }）：下一張換色才停；基本牌不算換色
function finLinks(moves) {
  const out = {}; let c = null;
  moves.forEach((m, i) => { c = CARD_COL[m.id] || c; const nx = moves[i + 1], k = nx && CARD_COL[nx.id]; if (nx) out[m.u] = !k || !c || k === c; });
  return out;
}
// 同一招連放（AA，數字 CFG.FINISH.aa）：同名牌連著放，這張是第幾張（從 0 算，滿 max 張重新算）；有沒有顏色都算
function aaSpot(slot, u) {
  const L = deckOf(slot), i = L.findIndex(c => c.u === u); return i < 0 ? 0 : aaCount(L)[i];
}
const aaCount = moves => { let n = 0; return moves.map((c, i) => { n = i && moves[i - 1].id === c.id ? n + 1 : 0; return n % CFG.FINISH.aa.max; }); };   // 一排招式每張是連放的第幾張（畫面用）
const AA_NAME = [null, '多一下', '大招'];
// 第 2 張：接著再打一下（跟強化「再一次」一樣放在後面那幾段）；第 3 張：出手前多蓄一下（wind 秒）、範圍變大、打中暈
const AA_FX = [null,
  (d, K) => Object.assign({}, d, { aa: 1, parts: [...d.parts, Object.assign({}, d, { twin: 1, heavy: 0, hitStop: K.stop[0], dmg: Math.round(d.dmg * K.part), dz: (d.dz || 0) * CFG.DAZE.again, at: CFG.CARD.twiceAt * (hasFx(d, 'twice') ? 2 : 1), hitAt: 0, parts: [], step: 0, parry: 0, tr: undefined })] }),
  (d, K) => { const big = x => { const o = Object.assign({}, x, { stun: Math.max(x.stun || 0, K.stun) }); for (const f of ['range', 'width', 'r']) if (x[f]) o[f] = Math.round(x[f] * (1 + K.big)); return o; }; return Object.assign(big(d), { aa: 2, wind: K.wind, hitStop: Math.max(d.hitStop || 0, K.stop[1]), hitAt: d.hitAt + K.wind, dur: d.dur + K.wind, cancel: d.cancel + K.wind, parts: d.parts.map(big) }); },
];
const aaDef = (d, slot, u) => { const F = AA_FX[aaSpot(slot, u)]; return F ? F(d, CFG.FINISH.aa) : d; };
// 這張招式在哪一串的第幾張（i 從 0 算，n 這串幾種招、len 幾張）；不在串裡回傳 null
function finSpot(slot, u) {
  for (const r of finRuns(deckOf(slot), rowRule(slot))) { const i = r.us.indexOf(u); if (i >= 0) return { run: r, i, n: r.n, len: r.us.length, last: i === r.us.length - 1 }; }
  return null;
}
const longestRun = slot => finChains(deckOf(slot), rowRule(slot)).filter(r => r.n >= CFG.FINISH.min).reduce((a, b) => (b.n > (a ? a.n : 0) ? b : a), null);

// ---------- 收尾的招式資料 ----------
//   代號 f<這串最後一張的編號>@<第幾次打這串>，只打了一段（急收、頭尾相連第一輪的排頭）再加 :<打了幾種>，厚葬的第二次再加 x，接在別色的串後面的（雙色）再加 -<前一串第幾次>（後面照舊接 .p、~集氣幾格、% 擋到、#搭著幾支、.q）；傷害＝房主記的「這串每一下打中最痛那隻」加總（p.finS）× 比例
const FIN_KEY = /^f(\d+)@(\d+)(?::\d+)?x?(?:\.p(\d+))?(?:~([0-4]))?(%)?(?:#(\d))?(\.q)?$/, FIN_JOIN = /^(f\d+@\d+(?::\d+)?x?)-(\d+)(?:-(\d+))?/, FIN_PART = /^f\d+@\d+(?::(\d+))?(x)?/;
const FIN_STATUS = ['vuln', 'weak', 'poison', 'chill', 'shock'];
// 收尾傷害最少＝自己基本牌打一下（打出來的加起來太少、整串打空也有；厚葬第二次照 thick.part）；疊毒的那色沒有傷害，不補
const finLow = (slot, ch) => baseHit({ char: ch }) * dmgUp(slot) * CFG.FINISH.low;
const finShape = c => Object.assign(FIN_COLS[c].form(CFG.FINISH), CFG.FINISH.time[c]);
// 這串最後一張 u 的收尾；S＝這串記到的 { sum, pois, arm }（只給數字＝sum）；n 集氣幾格；J 雙色：前一串記到的（兩串的傷害、毒、護甲、招數加起來，也吃前一串最後一張的強化）；kind 只打了一段時算幾種招、half 厚葬的第二次
function finDef(slot, ch, u, S, n, J, J2, kind, half) {
  const s = finSpot(slot, u); if (!s || !(kind ? partOk(s, kind) : s.last)) return null;
  const N = kind || s.n; if (!finPct(N, s.run.c)) return null;   // 比例 0＝不出收尾（量「沒有收尾」用）
  if (!S || typeof S !== 'object') S = { sum: S || 0 };
  const R = s.run.R, A = J && duoOf(u, deckOf(slot), R), T = A && J2 && triOf(u, deckOf(slot), R), len = N + (A ? A.n : 0) + (T ? T[0].n : 0), pct = T ? CFG.FINISH.duo.tri : A ? CFG.FINISH.duo.pct : finPct(N, s.run.c);
  for (const X of [A && J, T && J2]) if (X) S = { sum: (S.sum || 0) + (X.sum || 0), pois: (S.pois || 0) + (X.pois || 0), arm: (S.arm || 0) + (X.arm || 0) };
  if (half) { const k = CFG.FINISH.thick.part; S = { sum: (S.sum || 0) * k, pois: (S.pois || 0) * k, arm: (S.arm || 0) * k }; }
  const low = Math.round(finLow(slot, ch) * (half ? CFG.FINISH.thick.part : 1)), hold = 1 + (CFG.FINISH.kit.holdMul - 1) * (n || 0) / 4;
  const last = cardDef(findCard(slot, u), ch), d = Object.assign(finShape(s.run.c), { fin: s.run.c, dmg: Math.round(Math.max(low, (S.sum || 0) * pct * (CFG.FINISH.finChar[ch] || 1)) * hold), heavy: 1, noStr: 1, tr: [], fx: [], parts: [] });
  for (const f of FIN_STATUS) if (last[f]) d[f] = last[f];
  const feel = finFeel(ch, s.run.c); Object.assign(d, { hitStop: byLen(feel.stop, len), kb: feel.kb || 0, len, each: feel.each || 0 });
  if (feel.full) d.hitStop = lerp(d.hitStop, feel.full, (n || 0) / 4);
  const kit = FIN_KIT[ch] && FIN_KIT[ch][s.run.c]; if (kit) kit.mod(d, S, CFG.FINISH.kit);
  const A2 = altOf({ slot, char: ch }, 'fin'); d.full = d.dmg; if (A2) { d.dmg = Math.round(d.dmg * A2.body); if (kit && kit.tox) d.poison = Math.round((d.poison || 0) * A2.body); }   // 9 級的新收尾（alt.js）：本體輕一點；full 沒變輕的，影子照它算
  if (!(kit && kit.tox)) d.dmg = Math.max(low, d.dmg);
  if (T) d.three = 1;
  d.dz = byLen(CFG.DAZE.fin, N);   // 照自己這串幾招（雙色不加前一串的）
  return boostDef(d, boostsOf(slot, u, A ? A.us[A.us.length - 1] : null));
}
// 雙色燭（遺物）：收尾跟自己上一個放出來的不同色、同色各乘多少（第一個照平常）；祕術師紅只有毒，改乘毒
const candleK = (was, c) => (!was ? 1 : was === c ? CFG.RELIC.candle.same : CFG.RELIC.candle.diff);
function candleMul(B, k, ch) {
  const tox = ((FIN_KIT[ch] || {})[B.fin] || {}).tox; B.cand = k; if (B.full) B.full *= k;
  for (const x of [B, ...B.parts]) { if (x.dmg) x.dmg = Math.round(x.dmg * k); if (tox && x.poison) x.poison = Math.round(x.poison * k); }
}
// 房主：收尾放出來的那一刻定下這一次乘多少（同一次的再一次、厚葬第二次、影子都一樣）；p.candC 上一個的顏色，換房間照記
function candleNote(p, key, d) {
  const x = FIN_PART.test(key) && /@(\d+)/.exec(key); if (!x || d.alt || !hasRelic(p.slot, 'candle')) return;
  const H = finNote(p, x[1]); if (H.cand) return; H.cand = candleK(p.candC, d.fin); p.candC = d.fin;
}
// 只打了一段也能收：急收的、頭尾相連第一輪的排頭
const partOk = (s, n) => n >= finMin(s.run.R) && n <= s.n && (s.run.R.includes('q') || (s.last && s.run.head > 0));
function finMoveDef(p, key) {
  const j = FIN_JOIN.exec(key), m = FIN_KEY.exec(j ? key.replace(FIN_JOIN, '$1') : key), c = m && FIN_PART.exec(key); if (!m || (c[2] && !hasRelic(p.slot, 'thick'))) return null;
  const H = p.finH, was = (id, now) => (id != null && +id < +now && (!H || (H[id] && H[id].on)) ? (p.finS && p.finS[id]) || {} : null);   // 房主：前面的收尾真的放過才算（finH）
  const J = j && was(j[2], m[2]), B = finDef(p.slot, cardOwner(p), +m[1], p.finS && p.finS[m[2]], +m[4] || 0, J, J && was(j[3], j[2]), +c[1] || 0, !!c[2]);
  if (!B || (m[4] != null && !hasFx(B, 'hold'))) return null;
  const C = H && H[m[2]] && H[m[2]].cand; if (C && C !== 1) candleMul(B, C, cardOwner(p));
  if (m[6] != null && !(hasFx(B, 'volley') && +m[6] >= 1 && +m[6] <= CFG.CARD.nockMax)) return null;
  if (m[5] && hasFx(B, 'stance')) B.dmg = Math.round(B.dmg * CFG.FINISH.kit.parryMul);   // 架勢擋到（代號有 %）：掃得更痛
  const d = m[6] != null ? volleyDef(B, +m[6]) : B;
  const x = m[3] != null ? d.parts[+m[3]] : d;
  return !m[7] ? x || null : x && x.bst && x.bst.quake ? quakeDef(x) : null;
}

// ---------- 出招（自己電腦） ----------
//   p.strk：正在打的那一串 { id 第幾次, u0 哪一串, from 從第幾張開始算（急收剩下的、頭尾相連第一輪的排頭不是 0）, next 下一張該是第幾張, u 剛打的那張, at 它打中哪裡 }
//   p.seal：封棺存著的收尾（跟 finQ 同一種資料，out＝正在放）；p.finCut：急收之後剩下的從哪張開始 { u0, i }；p.mateC：隊友剛放完的收尾 { c, t }（合葬）
//   p.rmbC：下一次右鍵帶的顏色 { c, id 哪一次收尾 }（收尾放完就換上，用掉、清完房間、換房間、倒地才清）
//   p.finQ：打完了、等著出的收尾 [{ u, id, rm, t 還要等幾秒（最後一張打出去才有）, x, y, e 打中的怪, lap 第幾輪、kind 只打了一段時幾種、again 厚葬的第二次 }]；等瓶子落地的時候照樣能出下一招，所以可能同時有兩個
//   衝刺、右鍵、停手不會斷；從第一張重新開始（resetPile：換房間、清完、倒地、歸位）、沒照順序就作廢
function finCard(p, u, lap) {   // 翻到這張：回傳這張算在第幾次的串裡（0＝不算）；lap 第幾輪
  const c = findCard(p.slot, u), s = finSpot(p.slot, u); if (!s) { if (!c || CARD_COL[c.id]) p.strk = null; return 0; }   // 基本牌：不算、也不斷
  const u0 = s.run.us[0], K = p.strk && p.strk.u0 === u0 ? p.strk : null;
  if (K && !K.tw && K.next === s.i + 1 && hasRelic(p.slot, 'twin') && deckOf(p.slot)[0].u === u) { K.tw = 1; return K.id; }   // 雙起手（遺物）：每輪第一張出兩次，第二次不重算
  if (K && s.i === K.next) K.next++;
  else {
    const from = !s.i ? 0 : s.i === s.run.head || (p.finCut && p.finCut.u0 === u0 && p.finCut.i === s.i) ? s.i : -1;   // 不是從頭開始的：頭尾相連第一輪的排頭、急收剩下的
    if (from < 0) { finDrop(p, '順序亂了'); return 0; }
    p.finCut = null;
    if (from && runKinds(s.run, from) < finMin(s.run.R)) { p.strk = null; return 0; }
    p.finN = (p.finN || 0) + 1; p.strk = { id: p.finN, u0, from, next: s.i + 1 };
  }
  const S = p.strk, id = S.id; S.u = u; S.at = null; S.idle = 0;
  if (s.last) { (p.finQ = p.finQ || []).push({ u, id, lap, kind: S.from ? runKinds(s.run, S.from) : 0, rm: p.room, t: null }); p.strk = null; }
  return id;
}
// 急收（遺物）：衝刺時這串打了夠多種就馬上收，剩下的算新的一串
function finQuick(p) {
  const K = p.strk, s = K && K.u && finSpot(p.slot, K.u); if (!s) return;
  const kind = runKinds(s.run, K.from, K.next); if (kind < finMin(s.run.R)) return;
  (p.finQ = p.finQ || []).push(Object.assign({ u: K.u, id: K.id, lap: p.finLap, kind, rm: p.room, t: null }, K.at)); p.finCut = { u0: K.u0, i: K.next }; p.strk = null;
}
const finSkip = p => { const x = p.pile[0], s = x && finSpot(p.slot, x.u); if (s && p.strk && p.strk.next === s.i) p.strk.next++; };   // 閃身（遺物）跳過一張不算斷
function finDrop(p, why) { if (p.strk && why) emitLocal({ k: 'finbreak', s: p.slot, u: p.strk.u0, n: p.strk.next, why }); p.strk = null; p.finCut = null; }
// 最後一張打出去的那一刻：記住打中哪裡（打中的怪會動，記是哪一隻）、多久後才真的打中（瓶子要落地、多段的要打完）
function finMark(p, act, def, a, ids) {
  const x = KEY_RE.exec(act.key), K = p.strk, D = act.f && x && ((p.finQ || []).find(q => q.id === act.f && q.t == null && q.u === +x[1]) || (K && K.id === act.f && K.u === +x[1] && (K.at = {}))); if (!D) return;   // 還沒打完的先記著（急收用）
  const SH = SHAPE_SIM[def.shape], lob = SH.thrown, at = id => W.viewPos(enemyById(id)), near = ids.filter(enemyById).sort((m, n) => dist(at(m), p) - dist(at(n), p))[0];
  D.t = (lob ? def.fly + (def.fuse || 0) + 1 / 30 : 0) + Math.max(0, ...def.parts.map(q => q.at || 0));
  const L = def.arc ? CFG.FINISH.front : lenOf(p, def, a);   // 沒打中：近戰打在身前，直線打在盡頭
  Object.assign(D, near != null ? { e: near, x: at(near).x, y: at(near).y } : lob ? SH.land(p, def, a, p)[0] : { x: p.x + Math.cos(a) * L, y: p.y + Math.sin(a) * L });
}
// 每一步：該出的收尾（沒有回傳 undefined）。最後一張還沒打出去就被衝刺、右鍵取消：不用等，打在身前
function finReady(p, dt) {
  const K = p.strk, M = p.mateC; if (K && K.at) K.at.t -= dt; if (M && (M.t -= dt) <= 0) p.mateC = null;
  if (K && K.next === (finSpot(p.slot, K.u) || { run: {} }).run.head && !p.act && !(p.lcd > 0) && (K.idle += dt) > CFG.FINISH.idle) finDrop(p, '停手了');   // 頭尾相連：等著接下一輪的時候停手就斷
  for (const D of p.finQ || []) {
    if (D.t != null) D.t -= dt;
    else if (p.later.some(L => L.card && L.card.f === D.id)) continue;   // 左右開弓打出去的還沒打中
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
  if (D.again) { const d = D.rm === p.room && moveDef(p, D.key); return !!d && finGo(p, D, D.key, d); }
  if (hasRelic(p.slot, 'seal') && !D.out) { finSeal(p, D); return false; }
  if (D.out && !D.aimed) finAimMouse(p, D);
  const P = duoPrev(p, D.u, D.lap), T = triPrev(p, D.u, P), key = `f${D.u}@${D.id}${D.kind ? ':' + D.kind : ''}${P ? '-' + P.id : ''}${T ? '-' + T.id : ''}`, def = D.rm === p.room && moveDef(p, key); if (!def) return false;
  if (def.three && !D.told) { const S = triRow(deckOf(p.slot), rowRule(p.slot)), v = finAim(p, D); D.told = 1; p.finTri = 0; emitLocal({ k: 'fintri', s: p.slot, cs: S.P.map(r => r.c).join('') + S.r.c, x: Math.round(v.x), y: Math.round(v.y) }); }
  return duoStart(p, D, key, def) || finGo(p, D, key, def);
}
// 封棺（遺物）：收尾先存著，按右鍵一次全放（stepPlayer），朝滑鼠、最遠到存的時候那一下打中的距離；滿了再存，最舊的當場放出來
function finSeal(p, D) {
  const s = finSpot(p.slot, D.u); if (!s) return;   // 等著放的時候牌組改了、那張不在串裡了：這個收尾不算（跟沒有封棺一樣）
  D.reach = Math.max(CFG.FINISH.front, dist(p, finAim(p, D))); p.seal = [...(p.seal || []), D]; if (p.seal.length > CFG.FINISH.seal.max) p.finQ = [...p.finQ, Object.assign(p.seal.shift(), { out: 1, t: 0 })];
  emitLocal({ k: 'finseal', s: p.slot, c: s.run.c, n: p.seal.length, x: Math.round(p.x), y: Math.round(p.y) });
}
function finRelease(p) {
  p.finQ = [...(p.finQ || []), ...p.seal.map((D, i) => Object.assign(D, { out: 1, t: i * CFG.FINISH.seal.gap }))]; p.seal = [];
}
function finAimMouse(p, D) {
  const d = clamp(Math.hypot(p.aimX - p.x, p.aimY - p.y), CFG.FINISH.front, D.reach), v = { x: p.x + Math.cos(p.aim) * d, y: p.y + Math.sin(p.aim) * d };
  const L = foesOf(p).filter(e => !e.dead && e.hp > 0).map(e => [dist(W.viewPos(e), v) - e.r, e.id]).filter(q => q[0] < CFG.FINISH.front).sort((a, b) => a[0] - b[0]);
  Object.assign(D, v, { aimed: 1, e: L.length ? L[0][1] : null });
}
function finGo(p, D, key, def) {
  D.key = key;
  if (!def.rush) {
    if (prepFx(def) && !D.again) { startBeat(p, key); p.act.due = D; } else finStrike(p, D, key);   // 集氣、架勢：準備完才打（releaseCard）
    return true;
  }
  const a = def.flip ? p.aim + Math.PI : p.aim, far = def.leap ? clamp(Math.hypot(p.aimX - p.x, p.aimY - p.y), 40, def.dist) : def.dist;
  const spot = def.spot ? finAt(p, finAim(p, D)) : null;
  rushAct(p, 'finrush', def, a, far, def.dur, Object.assign({ origin: finAt(p), spot, due: D }, def.push ? { got: [] } : def.leap || def.flip ? null : { cut: [] }), key); if (!D.again) altPull(p, key, { x: p.x + Math.cos(a) * far, y: p.y + Math.sin(a) * far });
  report(p, { k: 'play', key }); runBoost(def, 'play', { p, def, key, a, o: spot || undefined });
  emitLocal(Object.assign({ k: 'act', s: p.slot, key, a: +a.toFixed(2), x: Math.round(p.x), y: Math.round(p.y) }, spot ? { sx: Math.round(spot.x), sy: Math.round(spot.y) } : null));
  return true;
}
const finAt = (p, v = p) => ({ x: v.x, y: v.y, r: p.r, room: p.room, slot: p.slot });
function finStrike(p, D, key) {
  D.key = key;
  const v = finAim(p, D), def = moveDef(p, key);
  const F = def && finFeel(cardOwner(p), def.fin);
  if (F && F.parry && key.includes('%')) { p.hitStop = Math.max(p.hitStop || 0, F.parry); emitLocal({ k: 'finparry', s: p.slot, x: Math.round(p.x), y: Math.round(p.y) }); }
  if (F && F.full && key.includes('~4')) { p.hitStop = Math.max(p.hitStop || 0, 0.05); emitLocal({ k: 'finfull', s: p.slot, x: Math.round(p.x), y: Math.round(p.y) }); }
  if (def && !D.again) altPull(p, key, v);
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
  const def = act.def, o = act.origin, here = def.leap || def.flip, at = act.spot || (here ? finAt(p) : o), a = def.spot ? angTo(p, at) : def.flip ? Math.atan2(p.aimY - p.y, p.aimX - p.x) : act.a;
  const ids = act.got || (here ? shapeHits(at, def, a) : segmentHits(foesOf(p), o.x, o.y, p.x, p.y, def.width));
  if (!act.got && ids.length > 1) { const far = id => { const v = W.viewPos(enemyById(id)); return Math.hypot(v.x - o.x, v.y - o.y); }; ids.sort((x, y) => far(x) - far(y)); }   // 衝最遠的那隻排最後：最後一隻打得最重（大數字、重擊的歪）
  if (ids.length && !act.got) { reportHit(p, act.key, ids, a, 0, hitMore(def, 0, def.spot ? at : null)); p.hitStop = Math.max(p.hitStop || 0, def.hitStop || 0); if (W.onLocalHit) W.onLocalHit(p, ids, { a, def, cut: act.cut }, false); }
  const F = finFeel(cardOwner(p), def.fin); if (F.wall && act.got && act.got.length && Math.hypot(p.x - o.x, p.y - o.y) < def.dist * 0.9) { p.hitStop = Math.max(p.hitStop || 0, F.wall); if (W.onLocalHit) W.onLocalHit(p, act.got, { a, def, wall: 1 }, false); }   // 頂到牆
  runFx(def, 'hit', { p, def, key: act.key, a, ids, o: at });
  fireRest(p, act.key, def, a, ids, 0, at);
  if (def.flip) arrowCrack(p, act.key, def, a, at);
  lampTry(p, q => (here && !act.got ? inShape(at, def, a, q) : segDist(q, o, p) < def.width + q.r));
  const again = finDone(p, act.due, def, ids, at, a);
  if (def.ret && again) { const t = CFG.FINISH.duo.at + 2 * CFG.SIM.step; p.act = { kind: 'finwait', key: act.key, def, t: 0, dur: t, a: act.a, root: 1, lockAim: 1, origin: o }; p.dInv = Math.max(p.dInv, t); }   // 前紅：在砍到的地方砸完再跳回去
  else finBack(p, act.key, def, o);
}
function finBack(p, key, def, o) { const d = Math.hypot(o.x - p.x, o.y - p.y); if (def.ret && d > 10) rushAct(p, 'finback', def, angTo(p, o), d, CFG.FINISH.kit.ret, null, key); }

// ---------- 雙色收尾：同一輪裡前一串的收尾放完了，下一串（別色）的收尾多帶前一色的動作（數字 CFG.FINISH.duo） ----------
//   p.finP：上一個放完的收尾 { c 顏色, lap 第幾輪, id 第幾次, u 那串最後一張, hit 有沒有打中, was 它接在哪個後面（沒有＝null） }；p.finPrev：這一輪放完的顏色（畫面用，沒有＝''）；p.finTri：三色大招那一組這一輪真的放完幾個（0、1、2；畫面用，算傷害看 was）。從第一張重新開始就清掉，換一輪不算
//   前紅：打中後再砸一記（代號 d<這串最後一張>@<這次>-<前一次>）；前藍：先衝過去（遠程往後跳）再放；前黃：先把旁邊的怪拉過去再放
//   動作的事件 finduo 每台電腦都收得到（隊友的由 net.js 轉）；finduohit 只有出手的人用
const DUO_KEY = /^d(\d+)@(\d+)-(\d+)$/;
const duoClear = p => { p.finP = null; p.finPrev = ''; p.finTri = 0; };
// 看牌排：這一串（us 招式編號，或一張）前面接的是哪一串（finRuns 那一筆，c＝帶哪一色），沒有＝null。前一個湊成的串同色（中間那串湊不成）也算沒有
function duoOf(us, L, rule) {
  const R = finRuns(L.filter(c => !isBoost(c)), rule), u = Array.isArray(us) ? us[0] : us, i = R.findIndex(r => r.us.includes(u));   // 頭尾相連的那串排在最前面：沒有前一串，後面那串照樣接在它後面
  return i > 0 && R[i - 1].c !== R[i].c ? R[i - 1] : null;
}
// 三色大招：一排裡第一次連著三串都不同色，第三串的收尾把三串一起算（× CFG.FINISH.duo.tri，一輪只有一次）；us 是那第三串就回傳前兩串（照順序），不是＝null
function triOf(us, L, rule) {
  const R = finRuns(L.filter(c => !isBoost(c)), rule), u = Array.isArray(us) ? us[0] : us, i = R.findIndex((r, i) => i > 1 && new Set([r.c, R[i - 1].c, R[i - 2].c]).size === 3);
  return i > 1 && R[i].us.includes(u) ? [R[i - 2], R[i - 1]] : null;
}
const triRow = (L, rule) => { for (const r of finRuns(L.filter(c => !isBoost(c)), rule)) { const P = triOf(r.us, L, rule); if (P) return { r, P }; } return null; };   // 這副牌排的那一組：r 第三串、P 前兩串
const triPrev = (p, u, P) => { const T = P && P.was && triOf(u, deckOf(p.slot), rowRule(p.slot)); return T && T[0].us.includes(P.was.u) ? P.was : null; };
// 剛放完的收尾就是 u 這串前面緊鄰的那一串（同一輪、別色）才算接到
const duoPrev = (p, u, lap) => { const P = p.finP, A = P && P.lap === lap && duoOf(u, deckOf(p.slot), rowRule(p.slot)); return A && A.us.includes(P.u) ? P : null; };
const duoRow = (L, R) => finRuns(L, R).some((r, i, R) => i > 0 && R[i - 1].c !== r.c);   // 這副牌排有沒有接得起來的兩色
// 拉得動的：不是要打的那隻、不是王、沒有甲、沒被抓著、不在地下；回傳 [{ e, x, y 拉到哪 }]
function duoPull(p, at, id, pos) {
  const K = CFG.FINISH.duo, T = enemyById(id), out = [];
  for (const e of foesOf(p)) {
    if (e.id === id || isBoss(e) || e.held || e.buried > 0 || braced(e)) continue;
    const v = pos(e), d = dist(v, at), go = Math.min(K.pull, d - e.r - (T ? T.r : 0)); if (d >= K.pullR + e.r || go < 4) continue;
    out.push({ e, x: lerp(v.x, at.x, go / d), y: lerp(v.y, at.y, go / d) });
  }
  return out;
}
// 前藍要衝向哪隻：掘墓人鏟上有怪＝carry 內最近的另一隻；沒有別隻、鏟子插著王或精英＝null（不衝）；鏟上沒怪＝原本要打的（undefined）
function duoOther(p) {
  const rc = p.recast, h = rc && rc.scoop && enemyById(rc.scoop); if (!h) return undefined;
  if (rc.boss || isElite(h)) return null;
  const L = foesOf(p).filter(e => e !== h && !e.held && !(e.buried > 0) && !deep(e) && dist(W.viewPos(e), p) <= CFG.FINISH.duo.carry);
  return L.length ? L.reduce((a, b) => (dist(W.viewPos(b), p) < dist(W.viewPos(a), p) ? b : a)) : null;
}
// 戰鬥中那行字：下一串的收尾會不會帶前一色的動作（下一張已經是下一輪的、前藍不會衝的不寫）
const duoNext = p => { const x = p.pile[0], P = x && duoPrev(p, x.u, x.lap); return P && !(P.c === 'B' && duoOther(p) === null) ? P.c : ''; };
// 收尾要放了：前一色要先做的動作。回傳 true＝先做動作，做完再放（stepAct 叫 finGo）
function duoStart(p, D, key, def) {
  if (D.duo !== undefined) return false;   // 動作做過了（拉到一半衝刺，衝完直接放）
  const M = p.mateC && p.mateC.c !== def.fin ? { c: p.mateC.c, id: 0, hit: true } : null, K = CFG.FINISH.duo; D.own = duoPrev(p, D.u, D.lap); if (M) p.mateC = null;   // 合葬（遺物）：隊友的顏色蓋掉自己前一串的（代號最後是 -0），傷害照自己的算
  const P = D.duo = M || D.own; if (!P) return false;
  const other = P.c === 'B' ? duoOther(p) : undefined; if (other) Object.assign(D, { e: other.id });   // 收尾也改朝那隻打
  const v = finAim(p, D), at = { x: Math.round(v.x), y: Math.round(v.y) }, go = { k: 'duo', key: `d${D.u}@${D.id}-${P.id}`, x: at.x, y: at.y, e: D.e };
  if (P.c === 'B') {
    const hop = CHARS[cardOwner(p)].group === 'ranged', T = D.e != null && enemyById(D.e), a = angTo(p, v), d = dist(p, v), far = hop ? K.hop : other === null ? 0 : clamp(d - Math.max(K.stop, T ? T.r + p.r : 0), 0, K.rush);
    if (far < 4) { report(p, go); return false; }
    const b = hop ? a + Math.PI : a, end = clampTo(roomOf(p), p.x + Math.cos(b) * far, p.y + Math.sin(b) * far, p.r); report(p, Object.assign(go, { go: 1 })); rushAct(p, 'finduo', def, b, far, K.t, { due: D }, key);
    emitLocal(Object.assign({ k: 'finduo', s: p.slot, c: 'B', x: Math.round(p.x), y: Math.round(p.y), x1: Math.round(end.x), y1: Math.round(end.y), t: K.t }, hop ? { hop: 1 } : null));
    return true;
  }
  if (P.c === 'Y') {
    const L = duoPull(p, v, D.e, W.viewPos); if (!L.length) { report(p, go); return false; }
    report(p, Object.assign(go, { go: 1 })); p.act = { kind: 'finduo', key, def, t: 0, dur: K.t, a: p.aim, due: D };
    emitLocal(Object.assign({ k: 'finduo', s: p.slot, c: 'Y', r: K.pullR, t: K.t, ids: L.map(q => q.e.id) }, at));
    return true;
  }
  report(p, P.hit ? Object.assign(go, { go: 1 }) : go);
  return false;
}
// 收尾打出去了：記下來給下一串；前紅打中就排再砸的那一記。回傳有沒有要再砸
function finDone(p, D, def, ids, at, a) {
  if (!D || D.again) return false;
  altFin(p, D.key, def, ids, at || finAt(p), a);   // 9 級的新收尾
  if (hasRelic(p.slot, 'thick')) p.finQ = [...(p.finQ || []), Object.assign({}, D, { again: 1, t: CFG.FINISH.thick.at, key: D.key.replace(FIN_PART, m => m + 'x') })];   // 厚葬（遺物）：再放一次
  p.finP = { c: def.fin, lap: D.lap, id: D.id, u: D.u, hit: ids.length > 0, was: D.own ? { id: D.own.id, u: D.own.u } : null }; p.rmbC = { c: def.fin, id: D.id }; if (D.lap === p.finLap) p.finPrev = def.fin;
  const S = D.lap === p.finLap && triRow(deckOf(p.slot), rowRule(p.slot)), n = S ? S.P.findIndex(r => r.us.includes(D.u)) : -1; p.finTri = n === 0 ? 1 : n === 1 && D.own ? 2 : 0;
  if (!ids.length || !D.duo || D.duo.c !== 'R' || !D.duo.hit) return false;
  // 砸在哪：圓心打在怪身上的、跳過去的＝那裡；衝過去、射的、從自己身上打的＝打中的那隻。頂著、鏟起來、往外推的會動，砸的時候再看牠在哪（on）
  const far = id => { const e = enemyById(id); return e ? dist(W.viewPos(e), p) : 1e9; }, scoop = hasFx(def, 'fscoop'), dash = def.rush && !def.leap && !def.flip;
  const id = scoop && p.recast && p.recast.scoop ? p.recast.scoop : dash ? ids[ids.length - 1] : def.self || (def.flip && !def.spot) ? (ids.includes(D.e) ? D.e : ids.reduce((a, b) => (far(b) < far(a) ? b : a))) : null;
  const e = id != null && enemyById(id), c = e ? W.viewPos(e) : at, x = Math.round(c.x), y = Math.round(c.y), on = e && (def.push || scoop || (def.self && def.kb)) ? id : null;
  p.later.push({ t: CFG.FINISH.duo.at, key: `d${D.u}@${D.id}-${D.duo.id}`, a: p.aim, o: finAt(p, { x, y }), on, q: 1 });
  emitLocal(Object.assign({ k: 'finduo', s: p.slot, c: 'R', x, y, t: CFG.FINISH.duo.at, r: CFG.FINISH.duo.r }, on != null ? { e: on } : null, FIN_KIT[cardOwner(p)].R.tox ? { pois: 1 } : null));
  return true;
}
// 再砸的那一記：不帶強化、不帶狀態；祕術師的紅沒有傷害，改成再上毒。數字看房主記的前一個收尾（p.finH），自己電腦這邊是 0（只用形狀）
// 帶的是哪個收尾：自己前面那次的；合葬（-0）＝隊友的顏色、傷害看自己這次收尾打多痛
const duoFrom = (p, m) => { const H = p.finH || {}; return m[3] !== '0' ? H[m[3]] : hasRelic(p.slot, 'joint') && p.mate && p.finH ? Object.assign({}, H[m[2]], { c: p.mate.c, on: 1 }) : undefined; };
function duoDef(p, key) {
  const m = DUO_KEY.exec(key), s = m && finSpot(p.slot, +m[1]), K = CFG.FINISH.duo, H = m && duoFrom(p, m); if (!s || !(s.last || s.run.R.includes('q')) || (H && H.c !== 'R')) return null;
  const ch = cardOwner(p), tox = FIN_KIT[ch] && FIN_KIT[ch].R.tox, v = H ? (tox ? H.pois : H.most) * K.part : 0;
  return { duo: 'R', dz: CFG.DAZE.duo, shape: 'ring', arc: RING, range: K.r, dmg: tox ? 0 : Math.round(v), poison: tox ? Math.round(v) : 0, heavy: 1, noStr: 1, hitAt: 0, dur: 0, cancel: 0, kb: 0, hitStop: byLen(finFeel(ch, 'R').stop, s.n) * K.feel, len: s.n, tr: [], fx: [], parts: [] };
}
// 房主：這一次收尾是哪色、打最痛那隻多少（只留最近幾次）；all／tox 全部打了多少、幾層毒（連多的那一記，結算用），on 真的放出來了
function finNote(p, id) {
  const L = p.finH = p.finH || {}, H = L[id] = L[id] || { c: '', most: 0, pois: 0, all: 0, tox: 0, on: 0 };
  for (const i of Object.keys(L)) if (+i < +id - 12) delete L[i];
  return H;
}
function duoNote(p, key, def, v = 0, k = 0) {
  const m = FIN_KEY.exec(key.replace(FIN_JOIN, '$1')) || DUO_KEY.exec(key); if (!m) return;
  const H = finNote(p, m[2]); H.all += v; H.tox += k; if (def.three) H.tri = 1;
  if (def.fin) { H.c = def.fin; H.on = 1; H.most = Math.max(H.most, v); H.pois = Math.max(H.pois, k); }
  if (v || k) finBest(p, H);
}
// 房主：這局最強的收尾 W.stats[座位].best = { c 顏色, v 這一次總共打了多少（連多的那一下）, tri 1＝三色大招, pois 1＝v 是毒幾層 }，結束時跟著 stats 送給隊友；有打出傷害的比傷害，整局都沒有才比毒幾層
function finBest(p, H) {
  const st = Run.train ? null : W.stats[p.slot]; if (!st) return;
  const pois = H.all > 0 ? 0 : 1, v = pois ? H.tox : H.all, B = st.best; if (B && (B.pois === pois ? v <= B.v : pois)) return;
  st.best = { c: H.c, v, tri: H.tri || 0, pois };
}
// 房主：有人放了收尾，帶合葬的隊友記下這個顏色（他自己的電腦靠 mate 事件）
function finMates(p, c) { for (const q of W.players) if (q !== p && !q.gone && !q.down && q.room === p.room && hasRelic(q.slot, 'joint')) { q.mate = { c }; q.mateC = { c, t: CFG.FINISH.mate }; emitFx({ k: 'mate', s: q.slot, c, by: p.slot }); } }
// 房主：前一個收尾真的放過、顏色不同才算；前黃在這裡拉
function duoApply(p, m) {
  const x = DUO_KEY.exec(String(m.key)), s = x && finSpot(p.slot, +x[1]), H = x && +x[3] < +x[2] && duoFrom(p, x); if (!s || !(s.last || s.run.R.includes('q')) || !H || !H.on || H.c === s.run.c) return;
  const st = W.stats[p.slot], F = st && (st.fin = st.fin || { n: 0 }); if (F) { const D = F.duos = F.duos || {}, q = D[H.c + s.run.c] = D[H.c + s.run.c] || [0, 0]; q[0]++; if (m.go) q[1]++; }   // [帶前一色的收尾幾次, 其中真的有動作的]
  const at = { x: +m.x || 0, y: +m.y || 0 }; if (H.c !== 'Y' || !m.go || dist(at, p) > 900) return;
  for (const q of duoPull(p, at, m.e, e => e)) q.e.pull = { x: q.x, y: q.y, t: CFG.FINISH.duo.t };
}

// ---------- 房主：記每一串打了多少 ----------
//   一下＝打中最痛那隻的傷害；上的毒＝上了幾層 × 右鍵的 per。裂地晚炸的不算
const finPoison = p => { const D = moveDef(p, 'rmb'); return D && D.kind === 'detonate' ? D.per : 0; };   // 一層毒算多少（右鍵的 per）
function finHurt(p, e, hit) { const n = e.poison || 0, v = hit(); const k = Math.max(0, (e.poison || 0) - n); return { v, k, all: v + k * finPoison(p) * dmgUp(p.slot) }; }
//   v 傷害、k 毒幾層（最痛那隻）、arm 這一下多了幾點護甲
function finGain(p, id, v, k, arm) {
  if (!id) return;
  const S = p.finS = p.finS || {}; const X = S[id] = S[id] || { sum: 0, pois: 0, arm: 0 }; X.sum += v; X.pois += k || 0; X.arm += Math.max(0, arm || 0);
  for (const k of Object.keys(S)) if (+k < id - 12) delete S[k];   // 只留最近幾次（三色要往前兩串；收尾的再一次會晚一點到）
}
function finStat(slot, c, v) { const st = W.stats[slot]; if (st) { const F = st.fin = st.fin || { n: 0 }; if (v) F[c] = (F[c] || 0) + v; else F.n++; } }
