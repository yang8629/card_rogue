// 場外成長的畫面：開局 4 選 1、重抽、改牌組規則的遺物（左鍵排、串框、封棺三格）、有代價的遺物、結算那一條 → tests/out/meta_*.png
//   node meta_shot.mjs
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), errs = [], fails = [];
const check = (ok, what) => { console.log((ok ? '✓ ' : '✗ ') + what); if (!ok) fails.push(what); };
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'] }), p = await b.newPage();
p.on('pageerror', e => errs.push(e.stack || String(e)));
const size = (w, h) => p.setViewport({ width: w, height: h }), shot = (n, clip) => p.screenshot({ path: path.join(OUT, `meta_${n}.png`), ...(clip ? { clip } : {}) });
const box = q => p.evaluate(q => { const r = document.querySelector(q).getBoundingClientRect(); return { x: Math.max(0, r.x - 6), y: Math.max(0, r.y - 6), width: r.width + 12, height: r.height + 12 }; }, q);
await size(1440, 900); await p.goto(pathToFileURL(path.join(here, '..', 'index.html')).href); await wait(500);
const REL = await p.evaluate(() => RELIC_IDS.filter(id => RELICS[id].lock));
const start = (o, team = 1) => p.evaluate((o, REL, team) => { Net.leave(); Net.mySlot = 1; Save.d = Save.clean(o.save || { v: 1 }); const meta = Object.assign({ lv: 10, open: REL, top: 5 }, o.meta); App.startFight(['blade', 'alch', 'gunner', 'digger'].slice(0, team).map((char, i) => ({ slot: i + 1, name: '', char, meta }))); }, o, REL, team);

// 開局 4 選 1＋重抽
await start({}); await wait(1200);
for (const [w, h] of [[1440, 900], [1280, 720]]) {
  await size(w, h); await p.evaluate(() => RoomUI.refresh()); await wait(300); await shot(`四選一_${h}`);
  check(await p.evaluate(() => { const s = document.querySelector('#panel .ov-stage').getBoundingClientRect(); return document.querySelectorAll('#panel .picks.four .pick').length === 4 && [...document.querySelectorAll('#panel .pick, #panel .rr')].every(e => { const r = e.getBoundingClientRect(); return r.left >= s.left - 1 && r.right <= s.right + 1 && r.bottom <= innerHeight; }); }), `開局 4 選 1 和重抽都放得下（${w}×${h}）`);
}
await size(1440, 900);
const ids = () => p.evaluate(() => (Run.offers[1][0] || { list: [] }).list.map(c => c.id || c).join()), a0 = await ids(); await p.keyboard.press('r'); await wait(200); const a1 = await ids();
check(a0 !== a1 && await p.evaluate(() => document.querySelector('.rr').innerText.includes('剩 1 次')), `按 R 重抽：${a0} → ${a1}`);
await p.keyboard.press('4'); await wait(200); check(await p.evaluate(() => deckOf(1).length === 2 && Run.offers[1][0].k === 'up' && !document.querySelector('.rr')), '按 4 選第四張；右鍵升級那次沒有重抽');
await p.evaluate(() => { Run.offers[1] = []; addRelicOffer(1, 3, 1); Run.offers[1][0].list = ['seal', 'quick', 'joint']; Run.changed(); RoomUI.open(null); }); await wait(300); await shot('遺物');
await p.click('.rr'); await wait(200); check(await p.evaluate(() => !document.querySelector('.rr') && !!document.querySelector('[data-pick="0,-1"]')), '重抽用完那顆就不見');

// 改牌組規則的遺物：左鍵排＋串框
const ROWS = { cloth: 'zap dagger storm upper', bones: 'zap zap storm', loop: 'zap storm pounce chasecut upper', seal: 'zap storm pounce chasecut', thick: 'zap storm upper arcslash pounce chasecut', light: 'zap storm upper', both: 'zap storm' };
for (const [id, row] of Object.entries(ROWS)) {
  await p.evaluate((id, row) => { Run.offers[1] = []; Run.relics[1] = [id]; const rw = Run.rows[1]; delete rw.max; rw.bag = []; rw.left = row.split(' ').map(makeCard); syncDeck(1); if (!RoomUI.on) RoomUI.open(null); RoomUI.refresh(); }, id, row); await wait(250);
  await shot(`牌組_${id}`, await box('#panel .ov-bag'));
}
// 封棺：戰鬥中右鍵上面三格
await p.evaluate(() => { RoomUI.close(); Run.relics[1] = ['seal']; Run.rows[1].left = 'zap storm pounce chasecut'.split(' ').map(makeCard); syncDeck(1); const me = playerBySlot(1); me.pile = []; me.seal = finRuns(deckOf(1), '').map(r => ({ u: r.us[r.us.length - 1] })); }); await wait(200); await shot('封棺三格', { x: 420, y: 640, width: 600, height: 260 });

// 強化多第 4 格（掀開過新強化）、獨眼骷髏第 5 格；遺物、招式四張：都放得下、不蓋到右邊的牌組，數字鍵 5 選得到
for (const [w, h] of [[1920, 1080], [1440, 900], [1280, 720], [1024, 640]]) {
  await size(w, h);
  for (const [k, eye] of [['boost', 0], ['boost', 1], ['relic', 1], ['card', 1]]) {
    await start({ save: { v: 1, ck: 1 }, meta: { open: ['exec', 'drain', 'trip', 'flow'] } }); const n = await p.evaluate((k, eye) => { if (eye) gainRelic(1, 'eye'); Run.offers[1] = []; ({ boost: addBoostOffer, card: addCardOffer, relic: s => addRelicOffer(s, 3) })[k](1); Run.changed(); RoomUI.open(null); return Run.offers[1][0].list.length; }, k, eye); await wait(350);
    const v = await p.evaluate(() => { const s = document.querySelector('#panel .ov-stage').getBoundingClientRect(), L = [...document.querySelectorAll('#panel .picks .pick')], r = L.map(e => e.getBoundingClientRect()), T = [...document.querySelectorAll('#panel .picks .pick .nm, #panel .picks .pick .ln b, #panel .picks .pick .otag, #panel .picks .pick .relic span')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').length + L.filter(e => { const c = e.querySelector('.bc.big'); if (!c) return false; const q = c.getBoundingClientRect(), n = c.querySelector('.nm').getBoundingClientRect(), m = c.querySelector('.med img').getBoundingClientRect(); return n.height < 18 || [...c.querySelectorAll('.nm, .ln, .med img')].some(k => { const z = k.getBoundingClientRect(); return z.bottom > q.bottom || z.left < q.left || z.right > q.right; }) || n.top < m.bottom - 1; }).length; return { n: L.length, out: r.filter(q => q.left < s.left - 1 || q.right > s.right + 1 || q.bottom > innerHeight).length, over: r.slice(1).filter((q, i) => q.left < r[i].right - 1).length, T }; });
    check(v.n === n && !v.out && !v.over && !v.T, `${k} ${n} 張放得下（${w}×${h}）${JSON.stringify(v)}`); await shot(`${k}${n}張_${w}`);
    if (k === 'boost' && eye && w === 1440) { const id = await p.evaluate(() => Run.offers[1][0].list[4].u); await p.keyboard.press('5'); await wait(200); check(await p.evaluate(id => Run.rows[1].bag.some(c => c.u === id), id), '按 5 選得到第五張'); }
  }
}
// 結算（通關四人：最強的收尾有一般、毒、三色、沒放過）
const res = async (n, w, h, team, win, got, xp0) => {
  await size(w, h); await start({ save: { v: 1, ck: 1, souls: xp0, xp: { blade: xp0 } }, meta: { open: [], task: { quick: 0, altar: 0 } } }, team); await p.evaluate(() => Save.begin()); await wait(200);
  await p.evaluate((win, got) => { for (const q of W.players) { W.stats[q.slot].dmg = 2837; W.stats[q.slot].status.vuln = 12; if (win) W.stats[q.slot].best = [{ c: 'R', v: 312, tri: 0, pois: 0 }, { c: 'B', v: 14, tri: 0, pois: 1 }, { c: 'Y', v: 1204, tri: 1, pois: 0 }, undefined][q.slot - 1]; } Run.souls = got; if (got > 50) taskAdd('quick', TASKS.quick.need); if (win) taskAdd('altar', 9); Run.slain = win ? 3 : 1; Run.changed(); Object.assign(W, { mode: 'end', result: { win, t: 1254, floor: win ? 2 : 1, room: 0, bossLeft: 1, boss: 'king' } }); }, win, got);
  await wait(1900); await shot(`結算_${n}`);
  return p.evaluate(() => { const r = document.querySelector('#result'), m = document.querySelector('#resMeta'); return { t: m ? m.innerText.replace(/\s+/g, ' ') : '沒有', fit: r.scrollHeight <= r.clientHeight + 1, souls: Save.d.souls, best: [...r.querySelectorAll('.ln')].filter(e => e.innerText.includes('最強的收尾')).length }; });
};
const r1 = await res('倒下', 1440, 900, 1, false, 47, 120); check(/\+47/.test(r1.t) && /4 級/.test(r1.t) && /還差 23/.test(r1.t) && r1.souls === 167, `結算：${r1.t}`);
const r2 = await res('升級', 1440, 900, 1, false, 60, 50); check(/2 ?3 級/.test(r2.t) && /急收 遺物解鎖/.test(r2.t), `結算：${r2.t}`);
const r3 = await res('通關四人', 1280, 720, 4, true, 140, 130); check(/急收/.test(r3.t) && /祭壇/.test(r3.t) && /難度 1/.test(r3.t) && r3.fit && r3.best === 3, `結算（四人 1280×720 不用捲：${r3.fit}）：${r3.t}`);
await b.close();
if (errs.length) console.log([...new Set(errs)].join('\n'));
console.log(fails.length || errs.length ? '沒過' : '全部通過');
process.exit(fails.length || errs.length ? 1 : 0);
