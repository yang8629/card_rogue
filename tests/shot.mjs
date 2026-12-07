// 用真的 Chrome 開遊戲、跑一段單人戰鬥、截圖（存到 tests/out/）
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
await page.click('#go'); await wait(2600);   // 等第 1 波生出來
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
await page.screenshot({ path: path.join(OUT, '3_第一波.png') });
await fight(2500);
await page.screenshot({ path: path.join(OUT, '4_第一波_2.png') });
// 直接跳到王
await page.evaluate(() => { for (const e of W.enemies) e.hp = 0, e.dead = true; W.enemies = []; W.wave = 1; W.waveT = 0.1; const me = playerBySlot(1); me.hp = me.maxhp; me.inv = 3; });
await wait(1500);
await page.screenshot({ path: path.join(OUT, '5_王出現.png') });
await fight(4000);
await page.screenshot({ path: path.join(OUT, '6_打王.png') });
await page.evaluate(() => { W.boss.hp = W.boss.maxhp * 0.4; playerBySlot(1).hp = 100; playerBySlot(1).inv = 2; });
await fight(3500);
await page.screenshot({ path: path.join(OUT, '7_王第二階段.png') });
const info = await page.evaluate(() => ({ wave: W.wave, boss: W.boss && Math.round(W.boss.hp), stats: W.stats[1], mode: W.mode }));
await page.evaluate(() => { W.boss.hp = 0; });
await wait(2600);
await page.screenshot({ path: path.join(OUT, '8_結算.png') });
await page.mouse.up();
console.log(JSON.stringify(info));
console.log(errors.length ? '錯誤：\n' + errors.join('\n') : '沒有錯誤');
await browser.close();
