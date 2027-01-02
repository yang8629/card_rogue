// 場外成長的檢查（js/meta.js 規則、js/save.js 存檔）
//   1. 什麼都沒有、級數 0：數字跟沒有場外成長一模一樣　2. 變強、多人補一半、上限　3. 角色等級給的　4. 級數　5. 魂　6. 存檔：沒有、壞掉、舊版、備份碼
//   node meta.js
'use strict';
const fs = require('fs'), path = require('path');
const { loadGame } = require('./load');
let bad = 0;
const ok = (name, cond, info = '') => { if (!cond) bad++; console.log(`${cond ? '✓' : '✗'} ${name}${info !== '' ? '　' + info : ''}`); };
const J = JSON.stringify, near = (a, b) => Math.abs(a - b) < 1e-6;
const FULL = { hp: 3, dmg: 3, pot: 1, lv: 9, top: 5, open: ['quick', 'cloth', 'loop', 'both', 'bones', 'joint', 'seal', 'thick', 'light'] };
const mk = (metas = [null], grade = 0, ch = ['blade', 'great', 'alch', 'guard']) => { const G = loadGame(); G.worldStart(metas.map((m, i) => Object.assign({ slot: i + 1, name: 'p' + i, char: ch[i], grade }, m ? { meta: m } : null))); return Object.assign(G, { p: G.W.players[0] }); };
// 進某一種房間，流程停在出怪前
const into = (G, kind) => { const r = G.Run.rooms.find(x => x.kind === kind); r.seen = 1; for (const p of G.W.players) G.enterRoom(p, r.id, null); r.step = G.ROOM_FLOW[kind].indexOf('intro'); Object.assign(G.W, { stepOn: true, stepT: -1e9, pending: [] }); return r; };
const foe = (G, type = 'mite') => { const o = G.vm('roomOrg')(G.fightRoom()); return Object.assign(G.vm('spawnEnemy')(type, o.x + 760, o.y + 520), { spawnT: 0 }); };

// ---------- 1. 什麼都沒有 ----------
{
  const G = mk(), { Run, p, CFG } = G, V = G.vm;
  ok('沒有場外成長：血、水瓶、傷害、獎勵都是原本的', p.maxhp === G.CHARS.blade.hp && p.hp === p.maxhp && Run.potions[1] === CFG.RUN.potion.start && V('potMax')(1) === CFG.RUN.potion.max && V('dmgUp')(1) === 1 && Run.offers[1].length === 1 && Run.offers[1][0].list.length === 3 && Run.rows[1].left.length === 1 && Run.relics[1].length === 0 && Run.grade === 0);
  ok('沒有場外成長：抽得到的遺物只有原本 9 個，王再多 6 個有代價的', G.RELIC_IDS.filter(id => !G.RELICS[id].lock).length === 15 && [0, 1].every(b => V('relicPool')(1, b).length === (b ? 15 : 9) && V('relicPool')(1, b).every(id => !G.RELICS[id].lock)), V('relicPool')(1, 1).join());
  into(G, 'fight'); const e = foe(G), T = G.ENEMIES.mite, r = G.fightRoom(); const hp = Math.round(T.hp * CFG.HP_MOB[0] * CFG.WAVES.hp * (1 + CFG.WAVES.hpPerDepth * r.depth));
  Object.assign(e, { hp: 1e4, maxhp: 1e4 }); const d = V('hitEnemy')(e, 37, 1, { ignoreShield: 1 });
  ok('沒有場外成長：怪的血、打牠的傷害、打人的倍率、回血不變', d === 37 && near(V('hurtMulOf')('mite'), CFG.HIT.mul.foe1) && V('healUp')() === 1 && mk() && (() => { const X = mk(); into(X, 'fight'); const q = foe(X); return q.maxhp === Math.round(T.hp * CFG.HP_MOB[0] * CFG.WAVES.hp * (1 + CFG.WAVES.hpPerDepth * X.fightRoom().depth)); })(), `${d} ${hp}`);
  ok('沒有場外成長：精英房只有一隻精英，王的血、第二段照舊', Run.rooms.filter(x => x.kind === 'elite').every(x => x.list.length === 1 && x.list[0][1] === 1 && !x.extra));
  const Z = mk([{}]); ok('空的、亂寫的 meta 當作沒有', [{}, 5, 'x', [], { hp: -3, dmg: 'NaN', lv: null, open: 'quick', task: 3 }].every(m => J(G.vm('cleanMeta')(m)) === J(G.vm('cleanMeta')())) && Z.p.maxhp === p.maxhp);
}
// ---------- 2. 變強 ----------
{
  const G = mk([FULL]), { p, Run, CFG } = G, V = G.vm, K = CFG.META, hp = Math.round(G.CHARS.blade.hp * 1.3);
  ok('變強：血 3 級 +30%、水瓶 3 瓶最多 4', p.maxhp === hp && p.hp === hp && Run.potions[1] === 3 && V('potMax')(1) === 4, `${p.maxhp}`);
  V('gainRelic')(1, 'coffin'); V('syncMaxHp')(p); ok('變強：血的 10% 不含遺物', p.maxhp === hp + 25);
  into(G, 'fight'); const e = foe(G), hit = (v, m) => { Object.assign(e, { hp: 1e5, maxhp: 1e5, poison: 0, dead: false }); return V('hitEnemy')(e, v, 1, Object.assign({ ignoreShield: 1 }, m)); };
  ok('變強：傷害 3 級 +24%；收尾、帶電分出去的不重複乘（已經照打出來的算）', near(hit(100), 124) && near(hit(100, { fin: 'R' }), 100) && near(hit(100, { shared: 1 }), 100) && near(hit(100, { duo: 'R' }), 100));
  Object.assign(e, { hp: 1000, maxhp: 1000, poison: 10, poisonBy: 1, poisonT: CFG.STATUS.poison.every, vuln: 0 }); V('updateStatuses')(1 / 60); ok('變強：毒每次扣的也 +24%', near(1000 - e.hp, 12.4), `${1000 - e.hp}`);
  const c = Run.decks[1][0]; ok('變強：牌上寫的數字也照變強', V('realDmg')(c, p) === Math.round(G.cardDef(c, 'blade').dmg * 1.24));
  const T = mk([{ hp: 3, dmg: 2 }, null, { hp: 1, dmg: 0 }]), m = T.Run.meta; ok('多人：血、傷害補到隊裡最高的一半（進位），水瓶不補', m[2].hp === 2 && m[2].dmg === 1 && m[3].hp === 2 && m[3].dmg === 1 && m[1].hp === 3 && m[2].pot === 0, J([m[2], m[3]]));
  const X = V('cleanMeta')({ hp: 99, dmg: 9, pot: 9, lv: 99, top: 99, open: ['quick', 'nope', 'coffin'], relic: 'thick', s2: 1 });
  ok('送來的數字夾在上限內、不認得的丟掉、有代價的不能開局帶', X.hp === K.up.hp.max && X.dmg === K.up.dmg.max && X.pot === 1 && X.lv === K.maxLv && X.top === K.grades && J(X.open) === '["quick"]' && X.relic === '');
  ok('等級不夠：第二種開局、開局帶遺物、重抽都沒有', (x => !x.s2 && !x.relic && !x.rr && !x.alt.dash)(V('cleanMeta')({ lv: 1, s2: 1, relic: 'twin', alt: { dash: 1 } })));
}
// ---------- 3. 角色等級 ----------
{
  const at = (lv, o) => mk([Object.assign({ lv }, o)]), n = G => G.Run.offers[1].map(o => o.k + (o.first ? '1' : '') + o.list.length).join();
  let dup = 0; for (let i = 0; i < 60; i++) { const L = at(4).Run.offers[1][0].list.map(c => c.id); if (L.length !== 4 || new Set(L).size !== 4) dup++; }
  ok('4 級：第一次選招 4 選 1，不同名', !dup && n(at(3)) === 'card13' && n(at(5)) === 'card14');
  ok('6 級：開局先選右鍵升級、一張 1 級強化', n(at(5)) === 'card14' && n(at(6)) === 'card14,up3,boost3' && at(6).Run.offers[1][2].list.every(b => b.lv === 1), n(at(6)));
  const R = at(8, { relic: 'boots', relics: [] }), C = at(8, { relic: 'coffin' }); ok('8 級：開局帶一個遺物，加血的馬上算', R.Run.relics[1].join() === 'boots' && C.p.maxhp === C.CHARS.blade.hp + 25 && C.p.hp === C.p.maxhp && !at(8, { relic: 'quick' }).Run.relics[1].length);
  const G0 = loadGame(), CM = G0.vm('CHAR_META'), COL = G0.vm('CARD_COL');
  ok('第二種開局：基本牌＋兩張同色、不同名、自己牌池的牌，第一間前不選招', G0.CHAR_IDS.every(ch => { const S = CM[ch].start, G = mk([{ lv: 2, s2: 1 }], 0, [ch]); return S.length === 2 && S[0] !== S[1] && COL[S[0]] && COL[S[0]] === COL[S[1]] && S.every(id => G0.CHARS[ch].pool.includes(id)) && G.Run.decks[1].map(c => c.id).join() === [G0.CHARS[ch].basic, ...S].join() && !G.Run.offers[1].length; }));
  // 重抽
  { const G = at(5), { Run } = G, op = k => G.runOp(1, { k: 'reroll', n: k }); { const F = Run.offers[1][0], a = F.list.map(c => c.id).join(), r = op(0), C = F.list.map(c => G.vm('CARD_COL')[c.id]); ok('重抽：開局選第一張也行，照樣紅藍黃各一張＋第四張', r && !op(0) && C.length === 4 && C.slice(0, 3).join() === 'R,B,Y' && F.list.map(c => c.id).join() !== a); Run.meta[1].rr = 1; }
    ok('4 級：重抽一次、10 級兩次', Run.meta[1].rr === 1 && at(9).Run.meta[1].rr === 1 && at(10).Run.meta[1].rr === 2 && at(3).Run.meta[1].rr === 0);
    const kinds = { card: () => G.vm('addCardOffer')(1), boost: () => G.vm('addBoostOffer')(1), relic: () => G.vm('addRelicOffer')(1, 3) }, out = {};
    for (const k in kinds) { Run.offers[1] = []; Run.meta[1].rr = 1; kinds[k](); const id = c => c.id || c, a = Run.offers[1][0].list.map(id), r = op(0), b = Run.offers[1][0].list.map(id); out[k] = r && !op(0) && b.length === a.length && new Set(b).size === b.length && b.filter(x => a.includes(x)).length < a.length; }
    ok('重抽：招式、強化、遺物都行，換成別的，用完就沒了', Object.values(out).every(Boolean), J(out));
    Run.offers[1] = []; Run.meta[1].rr = 1; Run.meta[1].open = FULL.open; G.vm('addRelicOffer')(1, 3, 1); let k2 = 0; for (let i = 0; i < 60; i++) { Run.meta[1].rr = 1; op(0); if (Run.offers[1][0].list.filter(x => G.RELICS[x].king).length !== 2) k2++; } ok('重抽王掉的遺物：照樣兩個有代價的', !k2); }
}
// ---------- 4. 級數 ----------
{
  const all = { top: 5 }, G1 = mk([all], 1), G0 = mk([all], 0), el = G => G.Run.rooms.filter(r => r.kind === 'elite');
  ok('級數：選不到沒開過的；多人照隊裡開最高的', mk([null], 3).Run.grade === 0 && mk([{ top: 2 }], 3).Run.grade === 2 && mk([null, { top: 3 }], 3).Run.grade === 3 && mk([all], 'x').Run.grade === 0);
  { into(G1, 'elite'); const q = G1.vm('roomQueue')(G1.fightRoom()); ok('級數 1：精英房先出精英，再多一組這層的小怪', el(G1).every(r => r.extra) && G1.ENEMIES[q[0].type].elite && q.length > 1 && q.slice(1).every(x => !G1.ENEMIES[x.type].elite && x.pack), q.map(x => x.type).join()); }
  const boss = (g, fl) => { const G = mk([all], g); G.vm('startFloor')(fl); into(G, 'boss'); G.vm('spawnBoss')(G.CFG.FLOORS[fl].boss[0]); return G; }, phase = (g, fl, k) => { const G = boss(g, fl), b = G.W.boss; b.hp = b.maxhp * k; G.p.inv = 99; for (let i = 0; i < 3; i++) G.worldUpdate(1 / 60); return b.phase; };
  ok('級數 2：蟲母、巨蟲剩 65% 進第二段，墓王照舊', phase(1, 0, 0.6) === 1 && phase(2, 0, 0.6) === 2 && phase(2, 1, 0.6) === 2 && phase(2, 0, 0.7) === 1 && phase(2, 2, 0.6) === 1 && phase(2, 2, 0.45) === 2);
  { const E = g => { const G = boss(g, 2); G.vm('echoAdd')(G.W.boss, 'wave', [{ k: 'c', x: 0, y: 0, r: 1 }], 1); return !!G.W.echo; }; ok('級數 2：墓王一開場就有影子', E(2) && !E(1)); }
  for (const g of [1, 2, 3, 4, 5]) { const a = boss(0, 0), b = boss(g, 0), up = G0.CFG.META.grade.foe[0][g]; into(G0, 'fight'); const G3 = mk([all], g); into(G3, 'fight'); const x = foe(G0), y = foe(G3); const per = (G, e) => e.maxhp / (1 + G.CFG.WAVES.hpPerDepth * G.fightRoom().depth);
    ok(`級數 ${g}：怪和王的血、打人 ×${up}`, up > G0.CFG.META.grade.foe[0][g - 1] && near(b.W.boss.maxhp, Math.round(a.W.boss.maxhp * up)) && Math.abs(per(G3, y) / per(G0, x) - up) < 0.03 && near(b.vm('hurtMulOf')('mother') / a.vm('hurtMulOf')('mother'), up) && near(G3.vm('hurtMulOf')('mite') / G0.vm('hurtMulOf')('mite'), up), `${(per(G3, y) / per(G0, x)).toFixed(3)}`); }
  // 四種人數、六個級數：小怪的血、打人、王的血都跟級數 0 比
  { const WANT = [[1, 1.1, 1.25, 1.4, 1.45, 1.5], [1, 1.15, 1.335, 1.52, 1.585, 1.65], [1, 1.28, 1.395, 1.51, 1.575, 1.64], [1, 1.33, 1.535, 1.74, 1.83, 1.92]];
    const at = (n, g) => { const G = mk(Array(n).fill(all), g); into(G, 'fight'); const e = foe(G), h = e.maxhp / (1 + G.CFG.WAVES.hpPerDepth * G.fightRoom().depth), hit = G.vm('hurtMulOf')('mite'); G.W.enemies = []; into(G, 'boss'); G.vm('spawnBoss')('mother'); return [h, hit, G.W.boss.maxhp, G.vm('foeUp')()]; };
    for (const n of [1, 2, 3, 4]) { const a = at(n, 0), R = [0, 1, 2, 3, 4, 5].map(g => { const b = at(n, g); return [b[0] / a[0], b[1] / a[1], b[2] / a[2], b[3]]; }); ok(`${n} 個人：級數 0～5 怪和王的血、打人 ×${WANT[n - 1].join('／')}`, R.every((r, g) => r.every((v, j) => Math.abs(v - WANT[n - 1][g]) < (j ? 0.001 : 0.03))), J(R.map(r => r.map(v => +v.toFixed(3))))); } }
  { const h = g => { const G = mk([all], g); G.p.hp = 10; G.vm('startFloor')(1); const a = G.p.hp - 10; const r = G.Run.rooms.find(x => x.kind === 'rest'); r.seen = 1; G.enterRoom(G.p, r.id, null); G.p.hp = 10; G.runOp(1, { k: 'rest', v: 'heal' }); return [a / G.p.maxhp, (G.p.hp - 10) / G.p.maxhp]; }, a = h(3), b = h(4); ok('級數 4：往下一層、休息的回血減半', near(a[0], 0.3) && near(a[1], 0.2) && near(b[0], 0.15) && near(b[1], 0.1), J([a, b])); }
  { const G = mk([all], 5); into(G, 'elite'); const r = G.fightRoom(), q = G.vm('roomQueue')(r), L = r.list.map(x => x[0]), one = mk([all], 4); into(one, 'elite'); const e = foe(G, 'lich'), f = foe(one, 'lich'), F = G.CFG.META.grade.foe[0], d = X => 1 + X.CFG.WAVES.hpPerDepth * X.fightRoom().depth; ok('級數 5：兩隻不同的精英、血各六成，沒有那組小怪', q.length === 2 && L[0] !== L[1] && !r.extra && Math.abs(e.maxhp / d(G) / (f.maxhp / d(one)) - 0.6 * F[5] / F[4]) < 0.01, q.map(x => x.type).join()); }
}
// ---------- 5. 魂 ----------
{
  const run = (G, kind) => { const r = G.Run.rooms.find(x => x.kind === kind), s0 = G.Run.souls; G.vm('ROOM_STEPS').open.start(r); return G.Run.souls - s0; };
  const G = mk([null, null]); ok('魂：戰鬥房 3、精英房 8、第一隻王 20，每打完一間就加', run(G, 'fight') === 3 && run(G, 'elite') === 8 && run(G, 'boss') === 20 && G.Run.pack().souls === 31, `${G.Run.souls}`);
  const H = mk([{ top: 4 }], 4); ok('魂：級數 4 是兩倍', run(H, 'fight') === 6 && run(H, 'elite') === 16);
  { const K = mk(); K.Run.beat = ['mother', 'worm']; K.vm('startFloor')(2); into(K, 'boss'); K.vm('spawnBoss')('king'); K.W.boss.hp = 0; K.vm('checkEnd')(); ok('魂：最後的王倒下也給（40）', K.W.mode === 'end' && K.W.result.win && K.Run.souls === 40 && K.Run.beat.join() === 'mother,worm,king', `${K.Run.souls} ${K.Run.beat}`); }
  { const K = mk(); K.Run.souls = 9; K.vm('endFight')(false); ok('魂：輸了不多給、拿到的留著', K.Run.souls === 9); }
  { const K = loadGame(); K.vm('trainStart')('blade'); ok('魂：訓練場沒有', (K.vm('gainSouls')({ kind: 'fight' }), K.Run.souls === 0)); }
}
// ---------- 6. 存檔 ----------
{
  const KEY = 'deckstrike.save', SRC = fs.readFileSync(path.join(__dirname, '..', 'js', 'save.js'), 'utf8');
  const page = (init = {}, broken) => { const G = loadGame(), box = G.box = Object.assign({}, init); G.vm('(b => { globalThis.localStorage = b; globalThis.btoa = s => __b(s); globalThis.atob = s => __a(s); })')({ getItem: k => { if (broken) throw new Error('不能用'); return k in box ? box[k] : null; }, setItem: (k, v) => { if (broken) throw new Error('不能用'); box[k] = String(v); } }); const g = G.vm('globalThis'); g.__b = s => Buffer.from(s, 'binary').toString('base64'); g.__a = s => Buffer.from(s, 'base64').toString('binary'); G.vm(SRC); G.S = G.vm('Save'); G.S.load(); return G; };
  const zero = G => { const m = G.S.meta('blade'), T = Object.values(m.task); m.task = {}; return T.length === 20 && T.every(n => n === 0) && J(m) === J(G.vm('cleanMeta')()); };
  const BAD = ['', 'null', '{', '[]', '5', '"x"', '{}', '{"v":0,"souls":999}', '{"v":99,"souls":999}', '{"v":1}', '{"v":1,"souls":"abc","up":null,"xp":7,"pick":[1],"top":-4}', '{"v":1,"souls":-50,"up":{"hp":3}}'];
  ok('存檔：沒有、壞掉、舊版本、欄位亂寫都開得了，當全新的', zero(page()) && BAD.every(s => zero(page({ [KEY]: s }))), BAD.filter(s => !zero(page({ [KEY]: s }))).join(' '));
  ok('存檔：瀏覽器不給存也能玩', (G => { G.worldStart([{ slot: 1, name: '', char: 'blade', meta: G.S.meta('blade') }]); G.S.begin(); G.Run.souls = 5; G.S.sync(1); return G.S.d.souls === 5; })(page({}, 1)));
  { const G = page({ [KEY]: '{壞的', 'bossdump.char': '"great"' }); G.S.put(); ok('存檔：壞掉的那份另外留著，別的設定不動', G.box[KEY + '.bad'] === '{壞的' && G.box['bossdump.char'] === '"great"' && JSON.parse(G.box[KEY]).v === 1); }
  { const G = page({ [KEY]: J({ v: 1, souls: 150, up: { hp: 3, dmg: 1 }, xp: { blade: 160, nope: 5 } }) }); ok('存檔：花的比拿的多就全退；不認得的角色丟掉', G.S.spent(G.S.d) === 0 && J(G.S.d.xp) === '{"blade":160}' && G.S.lv('blade') === 4); }
  { const G = page({ [KEY]: J({ v: 1, souls: 250 }) }), S = G.S, a = [S.buy('hp'), S.buy('pot'), S.buy('dmg'), S.buy('x')]; const l = S.left(), one = S.sell('hp') && !S.sell('hp') && S.left() === 150; S.refund(); ok('變強：一級 100 魂，不夠不能買；退一級、全退都不扣魂', one && J(a) === '[true,true,false,false]' && l === 50 && S.left() === 250 && JSON.parse(G.box[KEY]).souls === 250);
    S.d.souls = 9999; for (let i = 0; i < 9; i++) for (const k of ['hp', 'dmg', 'pot']) S.buy(k); ok('變強：最多 7 級', S.spent(S.d) === 700); }
  { const G = loadGame(), lv = G.vm('lvOf'), T = G.CFG.META.xp; ok('等級表：前面升得快，每一級都不比以前多（舊存檔不會掉級）', T.length === G.CFG.META.maxLv - 1 && T.every((v, i) => v <= (i + 1) * 80 && lv(v) === i + 2 && lv(v - 1) === i + 1) && lv(1e6) === G.CFG.META.maxLv && lv() === 1); }
  // 一局：每打完一間馬上存；多人每人一份；重複對不會多加
  { const G = page({ [KEY]: J({ v: 1, souls: 10, xp: { great: 60 } }) }), S = G.S; G.worldStart([{ slot: 1, name: 'a', char: 'blade' }, { slot: 2, name: 'b', char: 'great', meta: S.meta('great') }]); S.begin();
    G.Run.souls = 3; S.sync(2); S.sync(2); const a = JSON.parse(G.box[KEY]); G.Run.souls = 11; S.sync(2); G.vm('taskEnd')(false); S.sync(2, { win: false }); S.sync(2, { win: false }); const m = S.summary(2);
    ok('一局裡：打完一間馬上存，同一筆不會加兩次；魂和那個角色的經驗各一份', a.souls === 13 && a.xp.great === 63 && S.d.souls === 21 && S.d.xp.great === 71, J(S.d));
    ok('結算：升到 3 級（不再給遺物）；第一次多人解鎖合葬；輸了不開級數', m.got === 11 && m.from === 2 && m.to === 3 && m.open.join() === 'joint' && !S.has('thick') && m.top === 0 && S.d.top === 0, J(m)); }
  { const G = page({ [KEY]: J({ v: 1, top: 2, grade: 2 }) }), S = G.S; G.worldStart([{ slot: 1, name: 'a', char: 'blade', meta: S.meta('blade'), grade: S.d.grade }]); S.begin(); G.Run.souls = 40; G.Run.beat = ['mother', 'worm', 'king']; G.vm('taskEnd')(true); S.sync(1, { win: true }); const m = S.summary(1); ok('通關：解鎖輕裝、開下一級數', G.Run.grade === 2 && S.d.top === 3 && ['mother', 'worm', 'king'].every(k => S.d.beat[k] === 1) && m.top === 3 && m.open.join() === 'light', J(m)); }
  { const G = page({ [KEY]: J({ v: 1, souls: 777, up: { hp: 2 }, xp: { blade: 400 }, multi: 1, top: 1, pick: { blade: { s2: 1, relic: 'boots' } } }) }), code = G.S.code(), N = page(), keep = J(N.S.d);
    ok('備份碼：錯一個字、亂貼都不收，原本的不動', !N.S.restore(code.slice(0, 12) + (code[12] === 'A' ? 'B' : 'A') + code.slice(13)) && !N.S.restore('') && !N.S.restore('DS1-xx-1') && !N.S.restore(null) && J(N.S.d) === keep);
    ok('備份碼：貼到別台電腦一模一樣（中間有空白、換行也行）', N.S.restore(` ${code.slice(0, 20)}\n${code.slice(20)} `) && J(N.S.d) === J(G.S.d) && N.S.meta('blade').s2 === 1, `${code.length} 個字`); }
}
console.log(bad ? `沒過 ${bad} 項` : '全部通過');
process.exit(bad ? 1 : 0);
