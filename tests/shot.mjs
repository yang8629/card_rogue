// 用真的 Chrome 開遊戲、跑一段單人：工廠裝機器 → 打小怪 → 王戰超載，截圖（存到 tests/out/）
//   node shot.mjs [角色 blade|alch|guard]
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const GAME = pathToFileURL(path.join(here, '..', 'index.html')).href;
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const CH = process.argv[2] || 'blade';
const wait = ms => new Promise(r => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'], defaultViewport: { width: 1440, height: 900 } });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(GAME); await wait(600);
await page.screenshot({ path: path.join(OUT, '1_選單.png') });
await page.click('#solo');
await page.click(`[data-char="${CH}"]`); await wait(200);
await page.screenshot({ path: path.join(OUT, '2_選角色.png') });
await page.click('#go'); await wait(500);
await page.screenshot({ path: path.join(OUT, '3_工廠.png') });
// 工廠：拿第一個獎勵，放在左鍵線的第 2 格；保險絲放第 4 格；右鍵在右鍵線第 3 格放一個轉向帶
await page.click('[data-pick="0"]'); await wait(150);
const cellXY = (key, k) => page.evaluate((key, k) => { const g = FacUI.geo, L = Fac.lines[lineId(1, key)], i = L.cells[Math.min(k, L.cells.length - 1)]; return { x: g.x + (i % g.G + 0.5) * g.cs, y: g.y + (Math.floor(i / g.G) + 0.5) * g.cs }; }, key, k);
for (const [n, k] of [[1, 1], [0, 3]]) {
  await page.click(`[data-inv="${n === 1 ? (await page.evaluate(() => Fac.inv.length - 1)) : 0}"]`); await wait(100);
  const c = await cellXY('lmb', k); await page.mouse.click(c.x, c.y); await wait(150);
}
{ const c = await cellXY('rmb', 2); await page.mouse.click(c.x, c.y, { button: 'right' }); await page.mouse.click(c.x, c.y, { button: 'right' }); await page.mouse.click(c.x, c.y, { button: 'right' }); await page.mouse.move(c.x + 5, c.y + 5); await wait(200); }
const lineInfo = await page.evaluate(() => LINE_KEYS.map(k => k + '：' + lineDesc(1, k)).join('／'));
await page.screenshot({ path: path.join(OUT, '4_工廠_放好.png') });
await page.click('#facGo'); await wait(2200);
// 朝最近的敵人打：每 0.25 秒對準一次，按住左鍵；偶爾右鍵
const nearest = () => page.evaluate(() => { const me = playerBySlot(1); let b = null, bd = 1e9; for (const e of allEnemies()) { const d = dist(e, me); if (d < bd) { bd = d; b = e; } } if (!b) return null; return { x: (b.x - R.camX) * R.Z + R.w / 2, y: (b.y - R.camY) * R.Z + R.h / 2, d: bd }; });
async function fight(ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const t = await nearest();
    if (t) {
      await page.mouse.move(t.x, t.y);
      const far = t.d > (CH === 'alch' ? 380 : 90), near = t.d < (CH === 'alch' ? 250 : 40);
      const sx = t.x - 720, sy = t.y - 450, k = far ? 1 : near ? -1 : 0;
      for (const [key, on] of [['d', sx * k > 20], ['a', sx * k < -20], ['s', sy * k > 20], ['w', sy * k < -20]]) await (on ? page.keyboard.down(key) : page.keyboard.up(key));
      if (Math.random() < 0.08) { await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' }); }
    }
    await wait(120);
  }
  for (const k of 'wasd') await page.keyboard.up(k);
}
await page.mouse.down();
await fight(2500);
await page.screenshot({ path: path.join(OUT, '5_第一波.png') });
// 直接跳到王
await page.evaluate(() => { for (const e of W.enemies) e.hp = 0, e.dead = true; W.enemies = []; W.wave = 1; W.facAfter = 1; W.waveT = 0.1; const me = playerBySlot(1); me.hp = me.maxhp; me.inv = 3; });
await wait(1500);
await page.screenshot({ path: path.join(OUT, '6_王出現.png') });
await page.keyboard.press('q'); await wait(300);
await fight(2500);
await page.screenshot({ path: path.join(OUT, '7_超載.png') });
const ovOk = await page.evaluate(() => W.ov[lineId(1, 'lmb')] > 0);
await page.evaluate(() => { W.ov[lineId(1, 'lmb')] = 0.05; playerBySlot(1).inv = 3; });
await wait(400);
await page.screenshot({ path: path.join(OUT, '8_燒壞.png') });
const burnt = await page.evaluate(() => lineDesc(1, 'lmb'));
await page.evaluate(() => { W.boss.hp = W.boss.maxhp * 0.4; playerBySlot(1).hp = 100; playerBySlot(1).inv = 2; });
await fight(3500);
await page.screenshot({ path: path.join(OUT, '9_王第二階段.png') });
const info = await page.evaluate(() => ({ wave: W.wave, boss: W.boss && Math.round(W.boss.hp), stats: W.stats[1], mode: W.mode }));
await page.evaluate(() => { W.boss.hp = 0; });
await wait(2600);
await page.screenshot({ path: path.join(OUT, '10_結算.png') });
await page.mouse.up();
console.log('工廠裝好的線：' + lineInfo);
console.log('Q 超載有沒有開：' + ovOk + '；超載結束後左鍵線：' + burnt);
console.log(JSON.stringify(info));
console.log(errors.length ? '錯誤：\n' + errors.join('\n') : '沒有錯誤');
await browser.close();
