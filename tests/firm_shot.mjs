// 站穩記號截圖（tests/out/firm_記號.png，四格拼一張）：真的 Chrome 開單人守墓騎士，畫面自己一幀一幀推，時鐘跟著推（每次截在同一刻）
//   屍巫剛醒、縫屍屠夫剩一半＋兩個字條、巨角甲蟲在喘、真的按滑鼠出盾擊打到站穩的縫屍屠夫那一下；印每格的狀態和頁面錯誤
//   node firm_shot.mjs
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { pickFirst } from './first.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), errors = [], cells = [], bad = [];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'], defaultViewport: { width: 1200, height: 800, deviceScaleFactor: 2 } });
const p = await browser.newPage(); p.on('pageerror', e => errors.push(String(e)));
await p.goto(pathToFileURL(path.join(here, '..', 'index.html')).href); await wait(700);
for (const s of ['#title', '#solo', '[data-char="guard"]', '#go']) { await p.evaluate(s => document.querySelector(s).click(), s); await wait(300); } await pickFirst(p);
await wait(600);
await p.evaluate(() => {
  window.frame = () => {}; let T = App.last; performance.now = () => T;   // 記號的跳出、閃白看真實時間：時鐘跟著推
  window.drawNextCards = window.fenceItems = window.drawObstacle = window.drawHud = () => {};
  window.step = n => { for (let i = 0; i < n; i++) { T += 1000 / 60; Fx.shake = 0; if (window.__e) Object.assign(__e, __at, { kx: 0, ky: 0 }); pump(T, true); } };
  const r = Run.rooms.find(x => x.kind === 'fight'), me = playerBySlot(1); enterRoom(me, r.id, null); me.inv = 999; step(200);
  const c = roomMid(r); terrain().obs[r.id] = []; W.pending = []; W.stepOn = true; W.stepT = -1e9;
  // 一隻精英站在右邊不動（位置每幀拉回來，行動照跑）
  window.put = (type, d) => { PFX.reset(); Fx.reset(); W.enemies = []; W.eb = []; W.tele = []; me.x = c.x; me.y = c.y; me.act = null; R.cam = null; window.__at = { x: me.x + d, y: me.y };
    const e = window.__e = spawnEnemy(type, __at.x, __at.y); Object.assign(e, { maxhp: 1e5, hp: 6e4, spawnT: 0 }); step(2); return e; };
  // 打暈，推到醒來
  window.daze = e => { hitEnemy(e, 0, 1, { stun: 0.5, ignoreShield: 1 }); for (let i = 0; i < 60 && e.stun > 0; i++) step(1); };
  window.look = () => ({ st: __e.st, stun: +__e.stun.toFixed(2), firm: +__e.firm.toFixed(2), gap: !!gapOf(__e), hit: steadyHit.has(__e.id) ? +((performance.now() / 1000 - steadyHit.get(__e.id)).toFixed(3)) : null });
});
async function cell(label, good, up = 0) {
  const o = await p.evaluate(() => { const s = R.toScreen((playerBySlot(1).x + __e.x) / 2 + 20, __e.y), k = R.Z, w = 220, h = 170; return { clip: { x: s.x - w / 2 * k, y: s.y - h * 0.62 * k, width: w * k, height: h * k }, look: look() }; });
  cells.push([label, await p.screenshot({ clip: o.clip, encoding: 'base64', captureBeyondViewport: false })]);
  if (!good(o.look)) bad.push(label); console.log(label, JSON.stringify(o.look));
}
await p.evaluate(() => { daze(put('lich', 90)); step(9); });
await cell('屍巫剛醒', o => o.firm > 2.7 && !(o.stun > 0) && !o.gap);
await p.evaluate(() => { const e = put('butcher', 90); daze(e); step(60); hitEnemy(e, 0, 1, { vuln: 3, chill: 3 }); step(30); });
await cell('縫屍屠夫剩一半＋兩個字條', o => Math.abs(o.firm - 1.5) < 0.1);
await p.evaluate(() => { const e = put('horn', 90); daze(e); e.cd = 99; step(90); Object.assign(e, { st: 'rec', t: 0 }); step(6); });
await cell('巨角甲蟲在喘', o => o.st === 'rec' && o.firm > 0 && !(o.stun > 0));
const n = await p.evaluate(() => { Run.rows[1].left = [makeCard('bash')]; syncDeck(1); daze(put('butcher', 62)); step(60); const s = R.toScreen(__e.x, __e.y); Input.mx = s.x; Input.my = s.y;
  for (let i = 0; i < 60; i++) { Input.lmb = i < 3; if (i < 3) Input.lmbQ = true; step(1); if (steadyHit.has(__e.id)) { step(2); Input.lmb = false; return i; } } return -1; });
if (n < 0) bad.push('盾擊沒打到'); await cell('盾擊到那一下', o => o.hit != null && o.hit < 0.1 && !(o.stun > 0));
await p.setViewport({ width: 4 * 466, height: 400 });
await p.setContent('<body style="margin:0;background:#15100c;color:#ECE0D6;font:15px sans-serif;display:grid;grid-template-columns:repeat(4,460px);gap:6px">' + cells.map(([l, i]) => `<div>${l}<br><img width=460 style="image-rendering:pixelated" src="data:image/png;base64,${i}"></div>`).join(''));
await wait(300); await p.screenshot({ path: path.join(OUT, 'firm_記號.png') });
console.log(bad.length ? '✗ 不對：' + bad.join('、') : '✓ 四格都對', errors.length ? '頁面錯誤：' + errors.join('\n') : '沒有頁面錯誤');
await browser.close();
