// 角色 3／7／9 級的新打法（js/alt.js）和 10 級變強的大招：七個角色各自做到什麼、沒選就跟原本一樣、存檔換等級表
//   node alt.js
'use strict';
const { loadGame } = require('./load'), { arena, DT, X } = require('./arena');
let bad = 0;
const ok = (name, cond, info = '') => { if (!cond) bad++; console.log(`${cond ? '✓' : '✗'} ${name}${info !== '' ? '　' + info : ''}`); };
const near = (a, b, e = 1) => Math.abs(a - b) <= e, ON = { dash: 1, trait: 1, fin: 1 };
const alt = (ch, k, more) => arena(Array.isArray(ch) ? ch : [ch], 10, Object.assign({ alt: { [k]: 1 } }, more));
const base = S => S.G.vm('baseHit')(S.p), A = (S, k) => S.G.vm('ALT')[S.p.char][k], ev = (S, k) => S.evs.filter(e => e.k === k), marks = (S, k) => S.W.marks.filter(m => m.k === k);
// 往右衝一次，跑 sec 秒；回傳衝了多遠、無敵幾秒
const dash = (S, sec = 0.6, mx = 1) => { const x = S.p.x; let inv = 0; S.run(sec, i => { if (S.p.dInv > 0) inv += DT; return { dash: i === 0, mx: i < 25 && S.p.dashT > 0 || i === 0 ? mx : 0 }; }); return { d: Math.abs(S.p.x - x), inv }; };
// 左鍵排放兩張同色、站著一直打，放出 n 個收尾（怪釘在原地）；回傳收尾本體打了幾次、多少
const fins = (S, cards, n = 1, keep = []) => {
  const { G, p, Run } = S; Run.rows[1].left = cards.map(G.makeCard); G.vm('syncDeck')(1); p.pile = []; const pos = keep.map(e => [e, e.x, e.y]), keys = []; S.W.onLocalFx = q => { if (q.k === 'act' && /^f/.test(q.key) && !keys.includes(q.key)) keys.push(q.key); };
  for (let i = 0; i < 2400 && keys.length < n; i++) { for (const [e, x, y] of pos) if (!e.pull) Object.assign(e, { x, y, kx: 0, ky: 0 }); p.inv = 9; p.act || (p.kx = p.ky = 0); S.run(DT, () => ({ lmb: true, lmbP: true })); }
  S.run(1); return keys;
};
const PAIR = { blade: { R: ['zap', 'arcslash'], B: ['swat', 'chasecut'], Y: ['whirl', 'thrust'] }, great: { R: ['groundcut', 'heavy'], B: ['gleap', 'gchase'] }, alch: { R: ['primer', 'thickvial'] }, guard: { R: ['wall', 'crush'], Y: ['bash'] }, gunner: { R: ['nockcard', 'volley'] }, medic: { B: ['loadstaff', 'ward'] }, digger: { Y: ['pitdig', 'stomp'] } };

// ---------- 沒選：跟原本一樣 ----------
{ const G = loadGame(); ok('七個角色三種都有名字、說明', G.CHAR_IDS.every(c => G.vm('ALT_KINDS').every(k => { const q = G.vm('ALT')[c][k], t = q.text(q); return q.name && t && !/undefined|NaN/.test(t); })));
  const S = arena(['blade'], 10), e = S.foe(1100, 500), r = dash(S); ok('沒選：衝刺距離、無敵照舊，什麼都沒留', near(r.d, 154, 5) && near(r.inv, 0.26, 0.03) && !S.W.marks.length && !S.lost(e) && !ev(S, 'altecho').length, `${Math.round(r.d)}、${r.inv.toFixed(2)} 秒`);
  const L = arena(['blade'], 2, { alt: ON }); ok('等級不夠：選了也沒有', !L.G.vm('altOf')(L.p, 'dash') && !L.G.vm('altOf')(L.p, 'fin')); }

// ---------- 3 級 新衝刺 ----------
{ const S = alt('blade', 'dash'), e = S.foe(670, 500), r = dash(S, 0.3); ok('留影：距離 110、影子還沒砍', near(r.d, 110, 6) && !S.lost(e), Math.round(r.d)); S.run(0.3); ok('留影：0.35 秒後在原地砍上一張的五成', near(S.lost(e), base(S) * 0.5, 1.5) && ev(S, 'altecho').length === 1 && !S.p.finS, S.lost(e)); }
{ const S = alt('great', 'dash'), m = S.foe(690, 500), b = S.boss(); Object.assign(b, { x: 760, y: 540, stun: 99 }); const r = dash(S, 0.6), k = m.x - 690; ok('衝撞：小怪飛 180、受基本牌五成，王推不動也會痛，無敵短一點', near(k, 180, 25) && near(S.lost(m), base(S) * 0.5) && b.x === 760 && near(S.lost(b), base(S) * 0.5) && near(r.inv, 0.17, 0.03), `飛 ${Math.round(k)}、傷 ${S.lost(m)}、王 ${S.lost(b)} ${b.x}、無敵 ${r.inv.toFixed(2)}`);
  const T = alt('great', 'dash'), o = T.G.vm('roomOrg')(T.G.fightRoom()), w = o.x + 1500; T.p.x = w - 100; T.at.x = w + 50; const f = T.foe(w - 40, 500, 'mite', { stun: 0 }); let st = 0; T.run(0.6, i => { st = Math.max(st, f.stun); return { dash: i === 0, mx: i < 12 ? 1 : 0 }; }); ok('衝撞：撞牆暈 0.8 秒', near(st, 0.8, 0.05), st.toFixed(2)); }
{ const S = alt('alch', 'dash'), e = S.foe(680, 500), f = S.foe(680, 640), r = dash(S, 0.3); ok('毒路：距離 110，留一路', near(r.d, 110, 6) && marks(S, 'tox').length === 1); S.run(3); const n = S.W.stats[1].status.poison; ok('毒路：踩著每 0.5 秒毒 +1、2.5 秒後沒了，沒踩到的沒事', n === 5 && !f.poison && !S.W.marks.length, `${n} 次`); }
{ const S = alt('guard', 'dash'), r = dash(S, 0.3), m = marks(S, 'shield')[0]; ok('立盾：停下的地方立一面，寬 70', near(r.d, 110, 6) && m && near(Math.abs(m.y1 - m.y), 70) && m.x > S.p.x);
  const eb = (x, y, vx) => { const b = { x, y, vx, vy: 0, r: 6, life: 3, dmg: 10, by: 'lich', from: 0 }; S.W.eb.push(b); return b; }, a = eb(900, 500, -500), c = eb(900, 580, -500); S.p.inv = 9; S.run(0.45); ok('立盾：擋掉子彈，旁邊飛過的不擋', a.dead && !c.dead && !S.W.eb.includes(a)); S.run(2); ok('立盾：2 秒後不見', !S.W.marks.length); }
{ const S = alt('gunner', 'dash'), e = S.foe(560, 500), f = S.foe(900, 500), r = dash(S, 0.5); ok('回射：往出發的地方射冰箭，後面的沒事，無敵 0.2 秒', S.lost(e) > 0 && S.lost(e) <= Math.ceil(base(S) * 0.4 * 5) + 1 && e.chill > 0 && !S.lost(f) && near(r.inv, 0.2, 0.03), `傷 ${S.lost(e).toFixed(1)}、冰 ${e.chill}`); }
{ const S = alt('medic', 'dash', {}), e = S.foe(680, 500); S.p.hp = 50; S.p.maxhp = 112; dash(S, 0.3, 0.6); S.p.x = 660; S.run(3); ok('光路：站在上面回血、一次衝刺最多 4，怪每 0.5 秒受基本牌兩成', S.p.hp === 54 && near(S.lost(e), base(S) * 0.2 * 5, 0.5), `血 ${S.p.hp}、傷 ${S.lost(e).toFixed(1)}`); }
{ const S = alt('digger', 'dash'), e = S.foe(790, 500, 'mite', { stun: 0 }), f = S.foe(1000, 500, 'mite', { stun: 0 }); S.run(0.4, i => ({ dash: i === 0, mx: 1 * (i < 18) })); ok('鑽地：衝 0.3 秒、距離一樣，冒出來旁邊的小怪暈 0.6 秒', e.stun > 0.35 && e.stun <= 0.6 && !(f.stun > 0) && near(S.p.x, 770, 8), `x ${Math.round(S.p.x)}、暈 ${e.stun.toFixed(2)}`); }

// ---------- 7 級 新特色 ----------
{ const S = alt('blade', 'trait'), L = [700, 800, 900, 1000, 1100, 1200, 1300, 1400].map(x => S.foe(x, 500, 'mite', { hp: 5 })); L[7].hp = 5000; L[0].shock = 3; L[0].shockBy = 1; S.G.vm('hitEnemy')(L[0], 9, 1, { ignoreShield: 1, shared: 1 }); S.run(1.5);
  ok('連鎖：帶電的死掉，電一路跳，一次最多 6 隻', ev(S, 'altjump').length === 6 && L.slice(0, 7).every(e => e.dead) && !S.lost(L[7]), `${ev(S, 'altjump').length} 跳`);
  const T = alt('blade', 'trait'), a = T.foe(700, 500, 'mite', { hp: 5, shock: 3, shockBy: 1 }), b = T.foe(800, 500); T.G.vm('hitEnemy')(a, 9, 1, { ignoreShield: 1, shared: 1 }); T.run(0.2); ok('連鎖：剩的電過去、受一張短刀', b.shock > 2 && near(T.lost(b), base(T)), T.lost(b)); T.run(0.1, i => ({ dash: i === 0 })); ok('連鎖：沒有原本「衝刺後出招快」', !(T.p.rushT > 0)); }
{ const S = alt('great', 'trait'), e = S.foe(700, 500); S.Run.rows[1].left = ['heavy'].map(S.G.makeCard); S.G.vm('syncDeck')(1); S.p.pile = []; S.run(0.35, i => ({ lmb: i === 0, lmbP: i === 0 })); const v = S.lost(e), d = S.G.moveDef(S.p, 'c' + S.Run.rows[1].left[0].u).dmg; e.x = 700; e.kx = 0; ok('裂縫：重擊留一道 160', marks(S, 'crack').length === 1 && near(Math.hypot(marks(S, 'crack')[0].x1 - marks(S, 'crack')[0].x, 0), 160, 1)); e.vuln = 0; S.run(3.2, () => { e.x = 700; e.y = 500; return {}; }); ok('裂縫：踩著每 0.5 秒受一成，3 秒後不見', near(S.lost(e) - v, d * 0.1 * 6, 1) && !S.W.marks.length, (S.lost(e) - v).toFixed(1));
  const T = alt('great', 'trait'); T.foe(700, 500); T.run(0.35, i => ({ lmb: i === 0, lmbP: i === 0 })); ok('裂縫：輕的一刀沒有', !T.W.marks.length); }
{ const S = alt('alch', 'trait'), e = S.foe(800, 500, 'mite', { hp: 1, poison: 1, poisonBy: 1 }), f = S.foe(840, 500); S.run(1); ok('遺毒：中毒的死掉（毒自己毒死也算）留一灘', e.dead && marks(S, 'tox0').length === 1); S.run(3.2); ok('遺毒：踩著上毒、3 秒後不見', S.W.stats[1].status.poison === 6 && !S.W.marks.length, S.W.stats[1].status.poison);
  for (let i = 0; i < 9; i++) { const q = S.foe(700 + i * 90, 300, 'mite', { hp: 1, poison: 2, poisonBy: 1 }); S.G.vm('hitEnemy')(q, 9, 1, {}); } ok('遺毒：同時最多 6 灘', marks(S, 'tox0').length === 6); }
{ const S = alt('guard', 'trait'), e = S.foe(690, 500), H = S.G.vm('hurtPlayer'); S.p.armor = 10; S.p.inv = 0; H(S.p, 10, e); const g = S.p.grudge; ok('記恨：被打的（護甲擋的也算）存起來、沒有原本的受傷 −10%', g > 0 && near(S.p.grudge, 10 * S.G.vm('hurtMulOf')('mite'), 0.01), g.toFixed(1)); for (let i = 0; i < 20; i++) { S.p.inv = 0; S.p.hp = 99; H(S.p, 30, e); } ok('記恨：最多 60', S.p.grudge === 60);
  fins(S, PAIR.guard.R, 1, [e]); ok('記恨：下一個收尾全部還回去', !S.p.grudge && S.W.stats[1].alt.trait === 60);
  const T = alt('guard', 'trait'), b = { x: 700, y: 500, vx: -400, vy: 0, r: 6, life: 3, dmg: 10, by: 'lich', from: 0 }; T.W.eb.push(b); T.run(0.4); ok('記恨：盾照樣擋正面子彈', b.dead && T.p.hp === T.p.maxhp); }
{ const S = alt('gunner', 'trait'), e = S.foe(760, 500, 'mite', { stun: 0, st: 'x' }), _ = (S.Run.rows[1].left = ['shot'].map(S.G.makeCard), S.G.vm('syncDeck')(1), S.p.pile = []), hit = () => { const v = S.lost(e); S.run(0.3, i => ({ lmb: i === 0, lmbP: i === 0 })); const d = S.lost(e) - v; S.run(0.5); S.run(0.1, () => ({ mx: 0.01 })); Object.assign(e, { x: 760, y: 500 }); return d; }; S.run(0.2, () => ({ mx: 0.01 })); const a = hit(); S.run(1.1); const b = hit(), c = hit(); ok('站定：不動 0.6 秒，下一箭 ×1.5，再下一箭照舊', near(a, base(S), 0.6) && near(b, base(S) * 1.5, 0.6) && near(c, base(S), 0.6), `${a}、${b}、${c}`);
  const own = []; S.W.onLocalFx = q => { if (q.k === 'altshot') own.push(q); }; S.evs.length = 0; hit(); const none = own.length + ev(S, 'altshot').length; S.run(0.7); hit(); const z = ev(S, 'altshot');
  ok('站定：滿了那一箭自己電腦先演一次、房主轉給大家一次，沒滿的不演', !none && own.length === 1 && z.length === 1 && z[0].s === 1 && z[0].key === own[0].key && z[0].key[0] === 's', `${none}、${own.length}、${z.length}`); S.W.onLocalFx = null;
  const x = S.p.x; S.run(0.25, i => ({ lmb: true, lmbP: i === 0, mx: -1 })); const T = arena(['gunner'], 10); T.foe(760, 500); const y = T.p.x; T.run(0.25, i => ({ lmb: true, lmbP: i === 0, mx: -1 })); ok('站定：出招會減速', x - S.p.x < (y - T.p.x) * 0.85 && x - S.p.x > (y - T.p.x) * 0.6, `${Math.round(x - S.p.x)} 對 ${Math.round(y - T.p.x)}`); }
{ const S = alt(['medic', 'great'], 'trait'), q = S.W.players[1], e = S.foe(q.x + 80, 500), f = S.foe(q.x + 300, 500); q.hp = 50; S.G.vm('healBy')(q, 10, 1); ok('聖火：補誰就燒誰旁邊的怪，補多少 ×3', S.lost(e) === 30 && !S.lost(f)); S.G.vm('healBy')(q, 999, 2); ok('聖火：別人補的不算', S.lost(e) === 30); }
{ const S = alt('digger', 'trait'), a = S.foe(690, 500, 'mite'), b = S.foe(840, 500, 'mite', { stun: 0 }); let t = 0; S.run(1.2, i => { t = Math.max(t, b.buried || 0); if (!(b.buried > 0) && !t) Object.assign(b, { x: 840, y: 500 }); return { rmb: i === 0 || i === 25 }; }); ok('連埋：拋出去的怪撞到的小怪埋 1.5 秒', near(t, 1.5, 0.05) && ev(S, 'altbonk').length === 1, t.toFixed(2)); }

// ---------- 9 級 新收尾 ----------
for (const c of ['R', 'B', 'Y']) { const S = alt('blade', 'fin'), O = arena(['blade'], 10), e = S.foe(690, 500), f = O.foe(690, 500); const k = fins(S, PAIR.blade[c], 1, [e]); fins(O, PAIR.blade[c], 1, [f]); const main = S.W.stats[1].fin[c] - (S.W.stats[1].alt || {}).fin, sh = (S.W.stats[1].alt || {}).fin, o = O.W.stats[1].fin[c]; ok(`雙影（${c}）：本體 ×0.8、影子 ×0.35`, near(main / o, 0.8, 0.08) && near(sh / o, 0.35, 0.05) && ev(S, 'altecho').length === 1, `${main}＋${sh}，原本 ${o}`); }
{ const S = alt('great', 'fin'), e = S.foe(720, 500), m = S.foe(840, 500), far = S.foe(1100, 500); fins(S, PAIR.great.R, 1, [e, far]); const q = ev(S, 'altpull')[0]; ok('聚怪：砸之前把 150 內的小怪拉近', q && q.ids.includes(m.id) && !q.ids.includes(far.id) && m.x < 800, q ? Math.round(m.x) : '沒拉'); }
{ const S = alt('alch', 'fin'), e = S.foe(760, 500, 'mite', { poison: 20, poisonBy: 1 }), f = S.foe(850, 500), g = S.foe(1100, 500); fins(S, PAIR.alch.R, 1, [e, f, g]); ok('傳染：打中的怪把毒傳給 110 內的', ev(S, 'altspread').length === 1 && ev(S, 'altspread')[0].ids.includes(f.id) && !g.poison); }
{ const S = alt(['guard', 'great'], 'fin'), q = S.W.players[1], e = S.foe(690, 500); const a = q.armor; fins(S, PAIR.guard.R, 1, [e]); ok('鼓舞：收尾打中，附近的人護甲 +8（一個收尾一次）', q.armor === a + 8, q.armor); }
{ const S = alt('gunner', 'fin'), e = S.foe(720, 500), f = S.foe(760, 640); fins(S, PAIR.gunner.R, 1, [e, f]); const b = ev(S, 'altbounce'); ok('彈射：打完彈向旁邊那隻一次、五成', b.length === 1 && b[0].id === f.id && S.W.stats[1].alt.fin > 0, b.length); }
{ const S = alt('medic', 'fin'), e = S.foe(690, 500); fins(S, PAIR.medic.B, 1, [e]); const m = marks(S, 'halo')[0]; ok('聖環：留半徑 80 的光，怪在裡面虛弱', m && m.r === 80 && (Object.assign(e, { x: m.x, y: m.y, weak: 0 }), S.run(0.05), e.weak > 0)); S.run(3); ok('聖環：3 秒後不見', !S.W.marks.length); }
{ const S = alt('digger', 'fin'), O = arena(['digger'], 10), e = S.foe(690, 500), f = O.foe(690, 500); fins(S, ['stomp', 'swing'].slice(0, 1).concat('trench', 'dirt'), 1, [e]); ok('留坑：收尾的地方多一個坑', S.W.pits.length === 1 && ev(S, 'altdent').length === 1, S.W.pits.length); for (let i = 0; i < 5; i++) S.G.vm('digPit')(S.p, 700 + i * 60, 500); ok('留坑：連同挖的最多 3 個', S.W.pits.length === 3); }

// ---------- 10 級 大招變強 ----------
{ const U = S => S.G.vm('ultOf')(S.p), at9 = arena(['blade'], 9), at10 = arena(['blade'], 10); ok('9 級還是原本的大招、10 級變強', U(at9).n === 8 && U(at10).n === 12 && U(at10).need === 9);
  const a = at10.foe(800, 500), b = at10.foe(1150, 500); at10.cast(2); ok('千刃：12 刀共 3.25 倍，最後的電跳到 400', near(at10.lost(a), X * 3.25) && b.shock > 0 && ev(at10, 'ultcut').length === 12, at10.lost(a)); }
{ const S = arena(['great'], 10), e = S.foe(800, 500); S.cast(1.2); const v = S.lost(e); S.run(1.2); ok('斷墓：1 秒後裂縫再炸 ×1', near(S.lost(e) - v, X) && ev(S, 'ultafter').length === 1); }
{ const S = arena(['alch'], 10), e = S.foe(700, 500); S.cast(1); const D = S.G.vm('rmbDef')(S.p); ok('瘟疫：疊滿後自己先引爆一次（五成），毒留著', near(S.lost(e), S.G.vm('popDmg')(D, 15) * 0.5, 16) && e.poison >= 14 && S.p.cd <= 0, S.lost(e)); }
{ const S = arena(['guard'], 10), e = S.foe(830, 500); S.cast(5); ok('不動：撐 5 秒、半徑 220', S.p.wall && !S.lost(e)); S.run(0.5); ok('不動：到時間炸到 210 遠的', !S.p.wall && S.lost(e) > 0); }
{ const S = arena(['gunner'], 10), a = S.foe(800, 500), b = S.foe(1250, 500); S.full(); S.run(0.4, i => ({ ult: i === 0 })); S.run(3, () => ({ ax: 1300, ay: 500 })); const m = ev(S, 'ultstop').length; ok('箭雨：跟著滑鼠走，每秒最多 220，下 5 波', S.lost(a) > 0 && S.lost(b) > 0 && S.lost(a) + S.lost(b) <= X * 4 + 1 && m === 1 && !S.p.rain, `${S.lost(a)}＋${S.lost(b)}`); }
{ const S = arena(['medic'], 10), e = S.foe(700, 500), H = S.G.vm('hurtPlayer'), hit = () => { S.p.inv = 0; S.p.dInv = 0; S.p.hp = 1; H(S.p, 50, e); }; S.full(); hit(); S.run(0.5); const d = S.p.down && S.W.mode === 'fight'; S.run(0.8); ok('復甦：集滿被打倒，自己站起來，一個人玩也不會直接結束', d && !S.p.down && S.p.hp > 0 && S.W.mode === 'fight' && !S.p.ult, `血 ${Math.round(S.p.hp)}`);
  S.full(); hit(); S.run(1.5); ok('復甦：每間最多一次', S.p.down && S.W.mode === 'end'); const T = arena(['medic'], 9), f = T.foe(700, 500); T.full(); T.p.inv = 0; T.p.hp = 1; T.G.vm('hurtPlayer')(T.p, 50, f); T.run(0.1); ok('復甦：9 級不會', T.W.mode === 'end'); }
{ const S = arena(['digger'], 10), a = S.foe(850, 500), b = S.foe(1060, 500); S.cast(2.5); const x = a.x; S.run(0.8, () => { Object.assign(b, { x: 1060, y: 500 }); return {}; }); ok('大墳：炸開時小怪飛出去，撞到別隻 ×0.5', a.x - x > 60 && near(S.lost(b), X * 0.5, 1), `飛 ${Math.round(a.x - x)}、撞 ${S.lost(b)}`); }

// ---------- 存檔換等級表 ----------
{
  const fs = require('fs'), path = require('path'), vm = require('vm'), page = (raw) => { const G = loadGame(); G.vm('0'); const src = fs.readFileSync(path.join(__dirname, '../js/save.js'), 'utf8'); return G.vm(`(function(localStorage,btoa,atob){${src.replace("'use strict';", '')};return Save})`)({ s: raw, getItem() { return this.s; }, setItem(k, v) { this.s = v; } }, x => Buffer.from(x, 'binary').toString('base64'), x => Buffer.from(x, 'base64').toString('binary')); };
  const old = (lv, o) => { const S = page(JSON.stringify(Object.assign({ v: 1, souls: 900, up: {}, xp: { blade: (lv - 1) * 80 } }, o))); S.load(); return S; }, has = m => { const G = loadGame(); return { pick4: G.vm('gotAt')(m, 'pick4'), rr: m.rr, s2: m.s2, relic: m.relic }; };
  const L = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(lv => has(old(lv, { pick: { blade: { s2: 1, relic: 'boots' } } }).meta('blade')));
  ok('舊存檔：每一級原本有的都還在（4 選 1、重抽幾次、第二種開局、帶遺物）', L.every((q, i) => { const lv = i + 1; return (lv < 2 || q.pick4) && q.rr >= (lv >= 5 ? 1 : 0) + (lv >= 9 ? 1 : 0) && (lv < 4 || q.s2 === 1) && (lv < 8 || q.relic === 'boots'); }), L.map(q => q.rr).join(''));
  const S = old(3); S.put(); S.load(); ok('舊存檔：存過一次再開還是記得', S.meta('blade').old === 3 && S.d.tb === 2); const N = old(3, { tb: 2 }); ok('新存檔：照新的等級表', !has(N.meta('blade')).pick4);
  const Z = old(10, { tb: 2 }); ok('選新打法：等級到了才行、存得住、換得回來', Z.alt('blade', 'fin', 1) && !Z.alt('great', 'dash', 1) && (Z.load(), Z.meta('blade').alt.fin === 1) && Z.alt('blade', 'fin', 0) && Z.meta('blade').alt.fin === 0 && Z.lv('blade') === 10); Z.alt('blade', 'dash', 1); const c = Z.code(); ok('備份碼帶得走新打法', Z.read(c).pick.blade.alt.dash === 1);
}
console.log(bad ? `沒過 ${bad} 項` : '全部通過'); process.exit(bad ? 1 : 0);
