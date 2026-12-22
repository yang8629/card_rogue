// 怪被打、被暈的動畫截圖（tests/out/feel_*.png，每組拼一張）：真的 Chrome 開單人葬劍士，畫面自己一幀一幀推，真的按滑鼠出招
//   feel_斬（骷髏兵 0、0.06、0.12 秒）　feel_重斬（屍蟲的碎屑、盾兵擊退的殘影）　feel_暈（晃的兩個極端、醒來甩頭、變暈那一下）　feel_蟲母（翻倒、起來）
//   印每格的狀態（歪幾格、碎屑、殘影、灰塵幾個），跟該有的不一樣就列出來；最後量畫面推 1 格、凍住不歪、隊友電腦（沒有 kx）也有殘影
//   node feel_shot.mjs
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), errors = [], cells = {}, bad = [];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'], defaultViewport: { width: 1200, height: 800, deviceScaleFactor: 2 } });
let p;
// 王房另開一局：打到一半的戰鬥房沒清完，進不了王房
async function open(kind) {
p = await browser.newPage(); p.on('pageerror', e => errors.push(String(e)));
await p.goto(pathToFileURL(path.join(here, '..', 'index.html')).href); await wait(700);
for (const s of ['#title', '#solo', '[data-char="great"]', '#go']) { await p.evaluate(s => document.querySelector(s).click(), s); await wait(300); }
await wait(600);
await p.evaluate(() => {
  window.frame = () => {}; let T = App.last; performance.now = () => T;
  window.drawNextCards = window.fenceItems = window.drawObstacle = window.drawHud = window.drawNums = () => {};
  window.step = (n = 1) => { for (let i = 0; i < n; i++) { T += 1000 / 60; Fx.shake = 0; pump(T, true); } };
  const me = playerBySlot(1), go = kind => { const r = Run.rooms.find(x => x.kind === kind); enterRoom(me, r.id, null); me.inv = 999; step(200); terrain().obs[r.id] = []; W.pending = []; W.stepOn = true; W.stepT = -1e9; return roomMid(r); };
  window.room = kind => { window.c = go(kind); };
  window.clear = () => { PFX.reset(); Fx.reset(); W.enemies = []; W.eb = []; W.tele = []; W.lobs = []; Object.assign(me, { x: c.x, y: c.y, act: null, later: [], cd: 0, hitStop: 0, inv: 999, vx: 0, vy: 0 }); R.cam = null; };
  window.put = (type, d, a = 0) => { clear(); const e = window.__e = spawnEnemy(type, me.x + d, me.y); Object.assign(e, { maxhp: 1e5, hp: 1e5, spawnT: 0, a }); ENEMIES[type].speed = 0; ENEMIES[type].dmg = 0; if (ENEMIES[type].turn) ENEMIES[type].turn = ENEMIES[type].atkTurn = 0; step(3); return e; };
  // 真的出這張牌，推到打中那一幀
  window.swing = id => { Run.rows[1].left = [Object.assign(makeCard(id), { e: ['R', 'R'] })]; syncDeck(1); const s = R.toScreen(__e.x, __e.y); Input.mx = s.x; Input.my = s.y;
    for (let i = 0; i < 90; i++) { if (!me.act) Input.lmbQ = Input.lmb = true; else Input.lmb = false; step(1); if (Feel.of(__e).hitAt === Feel.t || Feel.t - Feel.of(__e).hitAt < 0.02) { Input.lmb = false; return i; } } return -1; };
  window.until = (f, n = 200) => { for (let i = 0; i < n; i++) { if (f()) return i; step(1); } return -1; };
  window.look = () => { const e = window.__e, P = e.type === 'boss' ? Feel.bossPose(e) : Feel.pose(e), s = Feel.of(e); return { ago: +(Feel.t - s.hitAt).toFixed(3), up: P.up, mid: P.mid, sink: P.sink, eye: +P.eye.toFixed(2), stun: +(e.stun || 0).toFixed(2), bits: Feel.bits.length, dust: Feel.dust.length, ghosts: s.ghosts.filter(g => Feel.t - g.t >= FEEL.ghost.gap).length }; };
});
await p.evaluate(k => room(k), kind);
}
async function cell(group, label, good, w = 150, up = 0.68) {
  const o = await p.evaluate((w, up) => { const v = viewPos(__e), s = R.toScreen(v.x, v.y), k = R.Z, h = w * 0.76; return { clip: { x: s.x - w / 2 * k, y: s.y - h * up * k, width: w * k, height: h * k }, look: look() }; }, w, up);
  (cells[group] = cells[group] || []).push([label, await p.screenshot({ clip: o.clip, encoding: 'base64', captureBeyondViewport: false })]);
  if (!good(o.look)) bad.push(`${group}｜${label}`); console.log(`${group}｜${label}`, JSON.stringify(o.look));
}
const ev = f => p.evaluate(f);
await open('fight');

await ev(() => { put('bones', 60, Math.PI); step(2); }); await cell('斬', '打之前', o => !o.up);
await ev(() => { put('bones', 60, Math.PI); return swing('slash'); });
await cell('斬', '0 秒', o => o.up === 2 && o.mid === 1 && !o.sink && o.bits >= 3);
await ev(() => until(() => Feel.t - Feel.of(__e).hitAt >= 0.06)); await cell('斬', '0.06 秒', o => o.up === 1 && !o.mid);
await ev(() => until(() => Feel.t - Feel.of(__e).hitAt >= 0.12)); await cell('斬', '0.12 秒', o => !o.up);
if (await ev(() => { for (let i = 0; i < 30; i++) { step(1); const P = Feel.pose(__e); if (P.up || P.sink) return true; } return false; })) bad.push('斬｜短的暈不該晃、甩頭');

await ev(() => { put('mite', 60, Math.PI); swing('heavy'); }); await cell('重斬', '屍蟲 0 秒', o => o.up === 3 && o.mid === 2 && o.bits >= 6);
await ev(() => until(() => Feel.t - Feel.of(__e).hitAt >= 0.1)); await cell('重斬', '屍蟲 0.1 秒', o => o.bits >= 6);
await ev(() => until(() => Feel.t - Feel.of(__e).hitAt >= 0.2)); await cell('重斬', '屍蟲 0.2 秒', o => o.bits >= 6);
await ev(() => { put('shield', 60, 0); swing('heavy'); until(() => Feel.of(__e).ghosts.some(g => Feel.t - g.t >= FEEL.ghost.gap && viewPos(__e).x - g.x > 5)); }); await cell('重斬', '盾兵擊退', o => o.ghosts === 2, 190);
await ev(() => until(() => Feel.dust.some(q => q.t < 0.05))); await cell('重斬', '盾兵擊退的灰塵', o => o.dust >= 3 && o.ghosts === 2, 190);
await ev(() => step(40)); await cell('重斬', '盾兵停下', o => !o.ghosts, 190);

// 殘影、灰塵單獨看：字條、破綻記號、pixelfx、刀光、碎屑都關掉
await ev(() => { const keep = [drawEnemyStatus, PFX.add, drawSlash]; window.back = () => { [drawEnemyStatus, PFX.add, drawSlash] = keep; }; drawEnemyStatus = drawSlash = () => {}; PFX.add = () => null; put('shield', 60, 0); swing('heavy'); PFX.reset(); Feel.bits = []; window.x0 = viewPos(__e).x; until(() => viewPos(__e).x > x0 + 1.5); step(3); });
await cell('擊退', '推出去 0.05 秒', o => o.ghosts === 2, 110);
await ev(() => { until(() => Feel.dust.some(q => q.t < 0.03)); step(2); }); await cell('擊退', '留下第一團灰塵', o => o.dust >= 3, 110);
await ev(() => step(5)); await cell('擊退', '灰塵 +0.08 秒', o => o.dust >= 3, 110);
await ev(() => back());

await ev(() => { const e = put('shield', 70, Math.PI); hitEnemy(e, 0, 1, { stun: 3, ignoreShield: 1 }); step(2); }); await cell('暈', '變暈那一下', o => Math.abs(o.up) === 3 && o.sink === 1 && o.dust === 4);
await ev(() => until(() => Feel.pose(__e).up === -2)); await cell('暈', '晃到左', o => o.up === -2 && o.mid === -1);
await ev(() => until(() => Feel.pose(__e).up === 2)); await cell('暈', '晃到右', o => o.up === 2 && o.mid === 1);
await ev(() => until(() => !(__e.stun > 0), 300)); await cell('暈', '醒來 0 秒', o => o.up === -2 && !o.mid && !o.sink && o.eye > 1);
await ev(() => step(2)); await cell('暈', '醒來 0.03 秒', o => o.up === 2);
await ev(() => step(10)); await cell('暈', '醒來 0.2 秒', o => !o.up && o.eye === 1);

const extra = await ev(() => {
  const o = {};
  put('bones', 60, Math.PI); const cam0 = R.camX; let max = 0; const px = 1 / CFG.VIEW.worldPx; Input.lmb = false; swing('slash'); const on = Feel.push && { ...Feel.push }; let n = 0; while (Feel.push) { n++; step(1); } o.推 = on && [on.x, on.y]; o.推幾幀 = n;
  put('bones', 60, Math.PI); swing('dagger'); o.短刀推 = !!Feel.push;
  const e = put('mite', 70); hitEnemy(e, 0, 1, { stun: 2 }); e.frozen = 2; Feel.hit(e, 0, true); step(1); o.凍住 = Feel.pose(e).up;
  // 隊友電腦：快照沒有 kx、ky，只看得到位置（每秒 30 次）在變
  const q = put('mite', 70), s = Feel.of(q); q.stun = 1; delete q.kx; delete q.ky; let g = 0; const X = q.x;
  const sim = worldUpdate; worldUpdate = () => {}; for (let i = 0; i < 20; i++) { if (i % 2) q.x = X + i * 4; step(1); g = Math.max(g, s.ghosts.length); } worldUpdate = sim; o.隊友殘影 = g; W.enemies = [];
  return o;
});
console.log(JSON.stringify(extra));
if (!(extra.推 && extra.推[0] === 1 && extra.推幾幀 <= 5)) bad.push('畫面推 1 格'); if (extra.短刀推) bad.push('短刀不該推'); if (extra.凍住) bad.push('凍住不該歪'); if (!extra.隊友殘影) bad.push('隊友電腦沒有殘影');

await open('boss');
await ev(() => { clear(); const b = window.__e = W.boss; Object.assign(b, { x: c.x + 130, y: c.y, m: null, cd: 99, a: Math.PI }); step(20); Object.assign(b, { x: c.x + 130, y: c.y }); step(20); });
await cell('蟲母', '站著', o => !o.sink, 260);
await ev(() => { __e.stopT = CFG.BOOST.flipT; emitFx({ k: 'stop', x: Math.round(__e.x), y: Math.round(__e.y) }); step(2); }); await cell('蟲母', '翻倒 0.03 秒', o => o.sink === 3 && o.dust === 8, 260);
await ev(() => step(10)); await cell('蟲母', '翻倒 0.2 秒', o => o.sink === 1 && !o.eye, 260);
await ev(() => until(() => Feel.bossPose(__e).sink === 2)); await cell('蟲母', '喘（沉下去）', o => o.sink === 2, 260);
await ev(() => until(() => !Feel.bossPose(__e).down)); await cell('蟲母', '起來', o => !o.sink && o.eye === 2, 260);
await ev(() => { Feel.hit(__e, 0, true); step(6); }); await cell('蟲母', '被重擊的碎屑', o => o.bits === 12, 260);

for (const [g, list] of Object.entries(cells)) {
  const cols = 3, m = await browser.newPage(); await m.setViewport({ width: cols * 466, height: Math.ceil(list.length / cols) * 376 });
  await m.setContent(`<body style="margin:0;background:#15100c;color:#ECE0D6;font:15px sans-serif;display:grid;grid-template-columns:repeat(${cols},460px);gap:6px">` + list.map(([l, i]) => `<div>${l}<br><img width=460 style="image-rendering:pixelated" src="data:image/png;base64,${i}"></div>`).join(''));
  await wait(200); await m.screenshot({ path: path.join(OUT, `feel_${g}.png`) });
}
console.log(bad.length ? '✗ 不對：' + bad.join('、') : '✓ 每格都對', errors.length ? '頁面錯誤：\n' + errors.join('\n') : '沒有頁面錯誤');
await browser.close();
