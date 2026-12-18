'use strict';
// ---------- 寶石（步驟 3）----------
//   孔：牌每一頭有顏色就有一個孔（空白頭沒有；染色後就有）。寶石存在牌上 c.g = [左頭, 右頭]（照牌沒翻面時的兩頭存，翻面時寶石跟著那一頭換邊）
//   亮：戰鬥外排好的牌組裡，相鄰兩張顏色對上（不管一招幾張、不管誰能接在後面；最後一張不接第一張），那條接縫兩邊孔裡的寶石亮
//       融好的牌裡面的接縫：融的時候主牌右頭、副牌左頭的寶石鎖進那一段（fu[].g），永遠亮、拿不下來；兩顆就合成（步驟 4：gemPair）
//   寶石欄 Run.gems[slot]：沒嵌的放這裡，不限數量、不亮；不能送隊友。寶石不屬於任何角色
//   數字在 CFG.GEM（每顆約等於角色強 8%，docs/平衡.md；同種疊加）。gemStats(slot) 照牌組算：牌組在 Run 裡同步，每台電腦算得一樣
const GEM_CATS = {   // 五類（照這個順序排：寶石欄、說明）
  atk: { name: '傷害', col: '#D457C8' },
  def: { name: '防禦', col: '#C8D0D8' },
  move: { name: '移動', col: '#2FC7A6' },
  rmb: { name: '右鍵', col: '#8F6CFF' },
  ally: { name: '幫隊友', col: '#6CCB4F' },
};
const GEM_V = () => CFG.GEM.per;
const GEMS = {
  str: { cat: 'atk', name: '力量', text: () => `每一下 +${GEM_V().str}（加在所有倍率後面）`, px: [
    '..........XX', '.........XXX', '........XXX.', '.......XXX..', '..X...XXX...', '..XX.XXX....',
    '...XXXX.....', '....XXX.....', '...XXXXX....', '..XXX..XX...', '.XXX........', '.XX.........'] },
  hp: { cat: 'def', name: '血量上限', text: () => `血量上限 +${GEM_V().hp}`, px: [
    '............', '..XX....XX..', '.XXXX..XXXX.', 'XXXXXXXXXXXX', 'XXXXXXXXXXXX', 'XXXXXXXXXXXX',
    '.XXXXXXXXXX.', '..XXXXXXXX..', '...XXXXXX...', '....XXXX....', '.....XX.....', '............'] },
  def: { cat: 'def', name: '防禦', text: () => `防禦 +${GEM_V().def}（受傷 ×100/(100+防禦)）`, px: [
    '............', 'XX..XXXX..XX', 'XX..XXXX..XX', 'XXXXXXXXXXXX', 'XXXXXXXXXXXX', 'XXXX....XXXX',
    'XXX......XXX', 'XXX......XXX', 'XXX......XXX', 'XXX......XXX', 'XXX......XXX', '............'] },
  armor: { cat: 'def', name: '開打護甲', text: () => `每間房開打時護甲 +${GEM_V().armor}`, px: [
    '.XXXXXXXXXX.', '.XXXXXXXXXX.', '.XXXX..XXXX.', '.XXXX..XXXX.', '.XX......XX.', '.XX......XX.',
    '.XXXX..XXXX.', '..XXX..XXX..', '..XXXXXXXX..', '...XXXXXX...', '....XXXX....', '.....XX.....'] },
  speed: { cat: 'move', name: '移動速度', text: () => `移動速度 +${Math.round(GEM_V().speed * 100)}%（全部加起來最多 +${Math.round(CFG.GEM.speedMax * 100)}%）`, px: [
    '............', '....XXXX....', '....XXXX....', '....XXXX....', '....XXXX....', 'XX..XXXX....',
    '....XXXXX...', 'XX..XXXXXXX.', '...XXXXXXXXX', '...XXXXXXXXX', '...XXXXXXXXX', '............'] },
  dash: { cat: 'move', name: '衝刺急速', text: () => `衝刺急速 +${GEM_V().dash}（衝刺冷卻 ×100/(100+急速)）`, px: [
    '............', '.......X....', '.......XX...', 'XXX....XXX..', '....XXXXXXX.', 'XXXXXXXXXXXX',
    '....XXXXXXX.', 'XXX....XXX..', '.......XX...', '.......X....', '............', '............'] },
  rmbcd: { cat: 'rmb', name: '右鍵急速', text: () => `右鍵急速 +${GEM_V().rmbcd}（右鍵冷卻 ×100/(100+急速)）`, px: [
    '...XXXXXX...', '..X...XXXX..', '..X...XXXX..', '..X...XXXX..', '..X...XXXX..', '..XXXXXXXX..',
    '..X......X..', '..X......X..', '..X......X..', '..X......X..', '...X....X...', '....XXXX....'] },
  regen: { cat: 'rmb', name: '回氣', text: () => `打中時自己右鍵冷卻 -${GEM_V().regen} 秒`, px: [
    '....XXXX.X..', '..XXXXXXXXX.', '.XXX....XXX.', '.XX....XXXX.', 'XX..........', 'XX..........',
    'XX..........', 'XX........XX', '.XX......XX.', '.XXX....XXX.', '..XXXXXXXX..', '....XXXX....'] },
  revive: { cat: 'ally', name: '救人', text: () => `救隊友快 ${Math.round(GEM_V().revive * 100)}%`, px: [
    '............', '....XXXX....', '....XXXX....', '....XXXX....', '.XXXXXXXXXX.', '.XXXXXXXXXX.',
    '.XXXXXXXXXX.', '.XXXXXXXXXX.', '....XXXX....', '....XXXX....', '....XXXX....', '............'] },
  guard: { cat: 'ally', name: '隊友防禦', text: () => `${CFG.CARD.giftR} 內的隊友防禦 +${GEM_V().guard}`, px: [
    '.XXX....XXX.', '.XXX....XXX.', '.XXX....XXX.', '............', 'XXXXX..XXXXX', 'XXXXX..XXXXX',
    'XXXXX..XXXXX', 'XXXXX..XXXXX', '.XXX....XXX.', '.XXX....XXX.', '.X.X....X.X.', '............'] },
  charge: { cat: 'ally', name: '充能', text: () => `打中時 ${CFG.CARD.giftR} 內隊友右鍵冷卻 -${GEM_V().charge} 秒`, px: [
    '.......XXX..', '......XXX...', '.....XXX....', '....XXX.....', '...XXXXXXX..', '.....XXXX...',
    '....XXXX....', '...XXX......', '..XXX.......', '.XXX........', '.XX.........', '............'] },
};
const GEM_IDS = Object.keys(GEMS);
// 合成的新效果（不同類的兩顆）：照兩類排好的名字查（gemPair）；數字在 CFG.GEM.combo，接在 sim.js（找 fx.名字）
const GK = () => CFG.GEM.combo;
const GEM_COMBO = {
  'def+move': { k: 'dashInv', text: () => `衝刺無敵 ${CFG.PLAYER.dash.inv} → ${GK().dashInv} 秒` },
  'atk+move': { k: 'dashSnap', text: () => '衝刺停下後的第一下沒有準備動作' },
  'move+rmb': { k: 'rmbDash', text: () => `按右鍵時衝刺冷卻立刻 −${GK().rmbDash} 秒` },
  'move+ally': { k: 'pass', text: () => `衝刺穿過隊友，兩人各 +${GK().passArmor} 護甲（同一個隊友 ${GK().passCd} 秒一次）` },
  'atk+def': { k: 'armorStr', text: () => '護甲被打光的那一下，力量 +1 層' },
  'def+rmb': { k: 'hurtCd', text: () => `被打到時右鍵冷卻 −${GK().rmbHurtCd} 秒（每 ${GK().rmbHurtEvery} 秒最多一次）` },
  'def+ally': { k: 'downArmor', text: () => `自己倒地時，${CFG.CARD.giftR} 內隊友 +${GK().downArmor} 護甲` },
  'atk+rmb': { k: 'rmbStr', text: () => `右鍵打中的每隻怪，力量 +1 層（一次最多 ${GK().rmbStrMax} 層）` },
  'atk+ally': { k: 'mateStr', text: () => `${CFG.CARD.giftR} 內隊友倒地時，自己力量 +${GK().mateDownStr} 層` },
  'rmb+ally': { k: 'reviveCd', text: () => '救起隊友時，兩人右鍵冷卻清掉' },
};
const CAT_ORDER = Object.keys(GEM_CATS);
// 兩顆寶石合成：{ same 同一類 | combo 新效果的表項 }
function gemPair(a, b) {
  const A = GEMS[a].cat, B = GEMS[b].cat;
  if (A === B) return { same: true };
  return { combo: GEM_COMBO[[A, B].sort((x, y) => CAT_ORDER.indexOf(x) - CAT_ORDER.indexOf(y)).join('+')] };
}
// 合成的說明（牌腳、融合預覽）
function pairText(a, b) {
  const P = gemPair(a, b);
  return P.same ? `${GEMS[a].name}＋${GEMS[b].name} → 同一類：兩顆的數字都 ×${CFG.GEM.same}` : `${GEMS[a].name}＋${GEMS[b].name} → 兩個都留，再加：${P.combo.text()}`;
}
const gemSort = (a, b) => Object.keys(GEM_CATS).indexOf(GEMS[a].cat) - Object.keys(GEM_CATS).indexOf(GEMS[b].cat) || GEM_IDS.indexOf(a) - GEM_IDS.indexOf(b);
const bagOf = slot => (Run.gems && Run.gems[slot]) || [];

// 牌現在左、右頭的寶石（照翻面）；side：0 左、1 右（看得到的那一頭）
const gemsOf = c => { const g = (c && c.g) || [null, null]; return c && c.fl ? [g[1] || null, g[0] || null] : [g[0] || null, g[1] || null]; };
const gemIdx = (c, side) => (c.fl ? 1 - side : side);   // 看得到的那一頭存在 c.g 的第幾格
function setGem(c, side, id) { c.g = c.g ? c.g.slice() : [null, null]; c.g[gemIdx(c, side)] = id || null; if (!c.g[0] && !c.g[1]) delete c.g; }
const hasSocket = (c, side) => cardEnds(c)[side] !== '-';
// 牌組裡亮著的寶石：[{ id, u 哪張牌, side 哪一頭（-1：鎖在牌裡面）}]
const litGems = slot => litGemsOf(deckOf(slot));
function litGemsOf(D) {
  const out = [];
  for (let i = 0; i + 1 < D.length; i++) {
    const a = D[i], b = D[i + 1];
    if (!endMatch(cardEnds(a)[1], cardEnds(b)[0])) continue;
    const ga = gemsOf(a)[1], gb = gemsOf(b)[0];
    if (ga) out.push({ id: ga, u: a.u, side: 1 });
    if (gb) out.push({ id: gb, u: b.u, side: 0 });
  }
  // 鎖在牌裡的（融合接縫）：兩顆＝合成（同一類 ×1.2；不同類照留、新效果記在 pair）
  for (const c of D) for (const f of c.fu || []) {
    const g = (f.g || []).filter(Boolean), P = g.length === 2 ? gemPair(g[0], g[1]) : null;
    for (const id of g) out.push({ id, u: c.u, side: -1, mul: P && P.same ? CFG.GEM.same : 1, fx: P && P.combo ? P.combo.k : null });
  }
  return out;
}
const gemLit = (slot, u, side) => litGems(slot).some(x => x.u === u && x.side === side);
// 會亮的空孔（照牌組順序）：接縫兩邊顏色對上、那一頭有孔、孔是空的
function litHoles(D) {
  const out = [];
  for (let i = 0; i + 1 < D.length; i++) {
    const a = D[i], b = D[i + 1];
    if (!endMatch(cardEnds(a)[1], cardEnds(b)[0])) continue;
    if (hasSocket(a, 1) && !gemsOf(a)[1]) out.push({ u: a.u, side: 1 });
    if (hasSocket(b, 0) && !gemsOf(b)[0]) out.push({ u: b.u, side: 0 });
  }
  return out;
}
// 拿到寶石（升級、密室、精英、商店）每顆去哪：依序嵌進會亮的空孔，孔用完的進寶石欄（{ id } 沒有 u）。畫面先照這個算好飛去哪
const gemPlan = (slot, ids) => { const H = litHoles(deckOf(slot)); return ids.map((id, i) => Object.assign({ id }, H[i] || {})); };
function giveGems(slot, ids) {
  for (const g of gemPlan(slot, ids)) { const c = g.u != null && findCard(slot, g.u); if (c) setGem(c, g.side, g.id); else Run.gems[slot] = bagOf(slot).concat(g.id); }
}
// 加起來的數字（同種疊加）：{ str, hp, def, armor, speed（已封頂）, dash, rmbcd, regen, revive, guard, charge, n 亮幾顆, fx 合成的新效果 { dashInv: 1, … } }
const GEM_CACHE = {};
function gemStats(slot) {
  const D = deckOf(slot), R = relicsOf(slot).filter(id => RELICS[id].stat), sig = D.map(c => `${c.u}${c.fl ? '~' : ''}${c.e ? c.e.join('') : ''}:${(c.g || []).join('.')}/${(c.fu || []).map(f => (f.g || []).join('.')).join('|')}`).join(',') + '|' + R.join(',');
  const C = GEM_CACHE[slot];
  if (C && C.sig === sig && C.deck === D) return C.S;
  const S = gemStatsOf(D);
  for (const id of R) for (const k in RELICS[id].stat) S[k] += RELICS[id].stat[k];   // 遺物的數字（厚棺、骨甲…）
  GEM_CACHE[slot] = { sig, deck: D, S };
  return S;
}
// 照一副牌算（牌組畫面嵌之前先看到：拿假設嵌好的牌組算）
function gemStatsOf(D) {
  const S = { n: 0, fx: {} };
  for (const id of GEM_IDS) S[id] = 0;
  for (const x of litGemsOf(D)) { S[x.id] += GEM_V()[x.id] * (x.mul || 1); S.n++; if (x.fx) S.fx[x.fx] = 1; }   // 新效果同名只算一次
  S.speed = Math.min(CFG.GEM.speedMax, S.speed);
  return S;
}
const haste = h => 100 / (100 + (h || 0));   // 急速、防禦：×100/(100+數字)（疊多少都不會到 0）
// 房主：300 內隊友給的防禦（隊友防禦寶石）
const guardNear = p => alivePlayers().filter(q => q !== p && q.room === p.room && dist(q, p) <= CFG.CARD.giftR).reduce((v, q) => v + gemStats(q.slot).guard, 0);
// 牌組改了：血量上限照寶石改（多了血也跟著多，少了不超過上限）；房主每一步跑
function syncGemHp(p) {
  if (!Run.decks || !Run.decks[p.slot]) return;
  const want = CHARS[p.char].hp + gemStats(p.slot).hp;
  if (p.maxhp === want) return;
  if (want > p.maxhp && !p.down) p.hp += want - p.maxhp;
  p.maxhp = want; p.hp = Math.min(p.hp, want);
}
// 隨機一顆（精英、三選一、商店）：單人不出「幫隊友」那類（合成的 *+ally 也就不會出現）
const randomGem = () => pick(soloRun() ? GEM_IDS.filter(id => GEMS[id].cat !== 'ally') : GEM_IDS);
// 拿掉一張牌（刪牌）：兩頭沒鎖住的寶石回寶石欄；鎖在牌裡的跟著牌一起沒了（企劃步驟 3 規格）
function gemsBack(slot, c) {
  if (!c) return;
  const B = Run.gems[slot] = bagOf(slot).slice();
  for (const id of c.g || []) if (id) B.push(id);
}
// 寶石數量（smoke 用）：拿到幾顆（寶石欄＋孔裡）、嵌上幾顆、亮幾顆
function gemCount(slot) {
  const D = deckOf(slot), on = D.reduce((n, c) => n + (c.g || []).filter(Boolean).length + (c.fu || []).reduce((m, f) => m + (f.g || []).filter(Boolean).length, 0), 0);
  return { bag: bagOf(slot).length, on, lit: litGems(slot).length };
}
