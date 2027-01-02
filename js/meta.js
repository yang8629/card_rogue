// DECKSTRIKE · meta.js：場外成長的規則（規則：docs/設計方向.md；數字：CFG.META）。不碰存檔、畫面、網路
//   每個人帶進來的一份 meta：{ hp, dmg, pot 變強幾級, lv 這個角色幾級, open 地窖掀開（沒蓋回去）的遺物、強化、房間, task { 還沒掀開的: 做到幾次 }（cellar.js）, top 開到第幾級數, s2 用第二種開局, relic 開局帶哪個遺物, alt 用哪幾種新打法 { dash, trait, fin }（alt.js）, old 等級表重排的時候已經幾級 }
//     自己電腦的由 save.js 算出來，跟著開局名單送給房主；沒給＝什麼都沒有（數字跟沒有場外成長一模一樣）
//   一局裡：Run.meta[slot]（Run.init 用 teamMeta 整理過的，多一個 rr 還能重抽幾次）、Run.grade 第幾級數、Run.souls 這局到現在拿了多少魂（每個人都一樣多）、Run.beat 打倒了哪幾隻王
'use strict';

const META = CFG.META;
// 第二種開局的兩張牌（接在基本牌後面）
const CHAR_META = {
  blade: { start: ['zap', 'arcslash'] },
  great: { start: ['gleap', 'gchase'] },
  alch: { start: ['primer', 'thickvial'] },
  guard: { start: ['wall', 'crush'] },
  gunner: { start: ['nockcard', 'volley'] },
  medic: { start: ['loadstaff', 'ward'] },
  digger: { start: ['pitdig', 'stomp'] },
};
const lvOf = xp => 1 + META.xp.filter(v => (xp || 0) >= v).length;
const int = (v, a, b) => (Number.isFinite(+v) ? clamp(Math.floor(+v), a, b) : a);
const gotAt = (m, k) => m.lv >= META.at[k] || (META.was[k] > 0 && m.old >= META.was[k]);   // 這一級的好處有沒有（重排以前就練到的照舊有）
// 別台電腦送來的、存檔算出來的都過這裡：超過上限的夾回來、不認得的丟掉、等級不夠的拿掉
function cleanMeta(m) {
  m = m && typeof m === 'object' ? m : {};
  const o = { hp: int(m.hp, 0, META.up.hp.max), dmg: int(m.dmg, 0, META.up.dmg.max), pot: int(m.pot, 0, META.up.pot.max), lv: int(m.lv, 1, META.maxLv), top: int(m.top, 0, META.grades), s2: 0, relic: '', beat: Object.keys(BOSSES).filter(k => Array.isArray(m.beat) && m.beat.includes(k)) };   // beat：打倒過哪幾隻王
  o.pow = POWER_IDS.includes(m.pow) && o.beat.includes(m.pow) ? m.pow : ''; o.powLv = o.pow ? int(m.powLv, 1, POWER_NEED.length) : 0;   // 帶哪隻王的力量、幾級（power.js）
  o.old = int(m.old, 0, o.lv); const L = m.alt && typeof m.alt === 'object' ? m.alt : {}; o.alt = {}; for (const k of ALT_KINDS) o.alt[k] = L[k] && o.lv >= META.at[k] ? 1 : 0;
  const T = m.task && typeof m.task === 'object' ? m.task : {}; o.open = TASK_IDS.filter(id => Array.isArray(m.open) && m.open.includes(id)); o.task = {};
  for (const id of TASK_IDS) if (T[id] != null && !o.open.includes(id)) o.task[id] = int(T[id], 0, TASKS[id].need - 1);
  if (o.lv >= META.at.start2 && m.s2) o.s2 = 1;
  if (o.lv >= META.at.relic && typeof m.relic === 'string' && RELIC_IDS.includes(m.relic) && !RELICS[m.relic].king && (!RELICS[m.relic].lock || o.open.includes(m.relic))) o.relic = m.relic;
  o.rr = (gotAt(o, 'reroll') ? 1 : 0) + (gotAt(o, 'reroll2') ? 1 : 0);
  return o;
}
// 全隊的：血量、傷害補到隊裡最高那個人的一半（無條件進位），只在這一局
function teamMeta(roster) {
  const out = {}; for (const r of roster) out[r.slot] = cleanMeta(r.meta);
  for (const k of ['hp', 'dmg']) { const half = Math.ceil(Math.max(...Object.values(out).map(m => m[k])) / 2); for (const s in out) out[s][k] = Math.max(out[s][k], half); }
  return out;
}
// 級數：最高選到隊裡任何人開過的
const teamGrade = (roster, meta) => int(roster[0] && roster[0].grade, 0, Math.max(0, ...Object.values(meta).map(m => m.top)));
const metaOf = slot => (Run.meta && Run.meta[slot]) || cleanMeta();
const dmgUp = slot => { const m = Run.meta && Run.meta[slot]; return (m && m.dmg ? 1 + META.up.dmg.per * m.dmg : 1) * relicMul(slot, 'dmg'); };   // 打人的傷害乘多少（變強、獻祭刀）
const baseHp = p => { const m = metaOf(p.slot); return m.hp ? Math.round(charHp(p.char) * (1 + META.up.hp.per * m.hp)) : charHp(p.char); };   // 角色原本的血＋變強（不含遺物）
const potMax = slot => CFG.RUN.potion.max + metaOf(slot).pot;
// 級數：n 級以上才有的
const gradeAt = n => (Run.grade || 0) >= n;
const foeUp = (g = Run.grade || 0) => byCount(META.grade.foe, W.players.length)[g] || 1;   // 怪和王的血、打人：grade.foe 照人數各一排，每排是級數 0～5
const healUp = () => (gradeAt(4) ? META.grade.heal : 1);   // 休息、往下一層的回血
// 開局多給的：第二種開局的牌（第一間前不能選招）、右鍵升級、一張強化、帶一個遺物
function metaStart(slot) {
  const m = metaOf(slot), L = Run.offers[slot];
  if (m.s2) { Run.rows[slot].left.push(...CHAR_META[Run.chars[slot]].start.map(makeCard)); syncDeck(slot); } else addFirstOffer(slot, gotAt(m, 'pick4') ? 1 : 0);
  if (m.relic) gainRelic(slot, m.relic);
  if (m.lv >= META.at.up) { const up = shuffle(upsLeft(slot)).slice(0, pickN(slot, RN.offer)); if (up.length) L.push({ k: 'up', list: up.map(id => ({ up: id })) }); }
  if (m.lv >= META.at.boost) addBoostOffer(slot);
}
// 重抽這次的三選一（招式、強化、遺物；開局選第一張也行）；右鍵升級不行。盡量不出剛剛那幾個
const REROLL = {
  card(slot, o) { const was = new Set(o.list.map(c => c.id)), N = Array.from({ length: 8 }, () => (o.first ? firstCards(slot, o.list.length > 3) : cardChoices(slot, o.list.length, true))), same = L => L.filter(c => was.has(c.id)).length; return N.reduce((a, b) => (same(b) < same(a) ? b : a)); },
  boost: (slot, o) => boostChoices(slot, o.list.filter(c => !BOOSTS[c.id].lock).length, o.list.map(c => c.id)),
  relic(slot, o) { const L = relicChoices(slot, o.boss), N = [...L.filter(id => !o.list.includes(id)), ...L.filter(id => o.list.includes(id))]; return kingMix(N, o.list.length); },
};
const canReroll = (slot, o) => !!o && !o.altar && !o.dice && !!REROLL[o.k] && metaOf(slot).rr > 0;
// 打完一間拿多少魂（每人一份，魂和那個角色的經驗都加這麼多）
const soulsFor = room => { const v = ROOM_KINDS[room.kind].boss ? META.soul.boss[Run.floor] : META.soul[room.kind]; return v ? Math.round(v * (1 + META.soulGrade * (Run.grade || 0))) : 0; };
const bossSouls = () => { if (!Run.train) { Run.souls += META.soul.in; emitFx({ k: 'souls', v: META.soul.in }); } };   // 走進王房
const gainSouls = room => { const v = Run.train ? 0 : soulsFor(room); if (v) { Run.souls += v; if (ROOM_KINDS[room.kind].boss) { Run.beat.push(Run.boss); taskBoss(); } emitFx({ k: 'souls', v }); } };
