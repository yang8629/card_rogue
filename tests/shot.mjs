// 用真的 Chrome 開遊戲、跑一段單人：工廠選板塊、放板塊 → 打小怪 → 王戰，截圖（存到 tests/out/）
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
// 工廠：選完獎勵，用真的滑鼠放到分數最高的位置（右鍵旋轉到對的方向）
while (await page.evaluate(() => !!Fac.offers[1])) { await page.click('[data-pick="0"]'); await wait(150); }
const cellXY = i => page.evaluate(i => { const g = FacUI.geo; return { x: g.xs[0] + (i % FN + 0.5) * g.cs, y: g.top + (Math.floor(i / FN) + 0.5) * g.cs }; }, i);
for (let n = 0; n < 3; n++) {
  const spot = await page.evaluate(() => {
    const t = FacUI.held(), b = Fac.boards[1]; let best = null, bv = -1;
    for (let i = 0; i < FN * FN; i++) for (let d = 0; d < 4; d++) if (canPlace(1, t, i, d)) {
      const j = tileSecond(i, d); b[i] = { c: t.c[0], s: t.s[0] }; b[j] = { c: t.c[1], s: t.s[1] }; Fac.recalc();
      const v = COLOR_KEYS.reduce((a, k) => a + Fac.fx[1][k].score, 0) + Math.random() * 0.01; b[i] = b[j] = null;
      if (v > bv) { bv = v; best = { i, d }; }
    }
    Fac.recalc(); return best;
  });
  if (!spot) break;
  const c = await cellXY(spot.i);
  await page.mouse.move(c.x, c.y);
  while (await page.evaluate(() => FacUI.dir) !== spot.d) { await page.mouse.click(c.x, c.y, { button: 'right' }); await wait(50); }
  if (n === 2) { await wait(150); await page.screenshot({ path: path.join(OUT, '3b_工廠_拿著板塊.png') }); }
  await page.mouse.click(c.x, c.y); await wait(150);
}
{ const c = await cellXY(await page.evaluate(() => Fac.boards[1].findIndex(x => x && x.c))); await page.mouse.move(c.x + 3, c.y + 3); await wait(200); }
const lineInfo = await page.evaluate(() => facDesc(1).map(o => COLORS[o.k].st + ' ' + o.f.score + '分→' + o.f.v).join('、') + '；放了 ' + Fac.boards[1].filter(x => x && x.c).length + ' 格');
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
      const far = t.d > (CH === 'alch' ? 330 : 90), near = t.d < (CH === 'alch' ? 220 : 40);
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
// 打完第一間 → 回工廠（看航線和招式變化）→ 直接跳到王
await page.evaluate(() => { for (const e of W.enemies) e.hp = 0, e.dead = true; W.pending = []; W.waveT = 0.05; });
await wait(800);
await page.evaluate(() => { const b = Fac.boards[1]; for (const i of [CORE - FN - 1, CORE - FN, CORE - FN + 1, CORE - 1, CORE + 1]) if (!b[i]) b[i] = { c: CHARS[Fac.chars[1]].colors[0], s: i === CORE - FN ? 1 : 0, t: 99, v: 0 }; Fac.changed(); });
await page.mouse.up(); await page.mouse.move(200, 700); await wait(300);
await page.screenshot({ path: path.join(OUT, '5b_工廠_航線.png') });
const room2 = await page.evaluate(() => ({ mode: W.mode, next: (Fac.next || []).map(r => r.name).join('／'), ul: unlockList(1).filter(o => o.tier).map(o => o.U.name).join('、') }));
await page.click('#facGo'); await wait(1800); await page.mouse.down();
// 直接跳到王
await page.evaluate(() => { for (const e of W.enemies) e.hp = 0, e.dead = true; jumpToBoss(); const me = playerBySlot(1); me.hp = me.maxhp; me.inv = 3; });
await wait(1500);
await page.screenshot({ path: path.join(OUT, '6_王出現.png') });
await fight(2500);
await page.screenshot({ path: path.join(OUT, '7_王戰.png') });
await page.evaluate(() => { W.boss.hp = W.boss.maxhp * 0.4; playerBySlot(1).hp = 100; playerBySlot(1).inv = 2; });
await fight(3500);
await page.screenshot({ path: path.join(OUT, '9_王第二階段.png') });
const info = await page.evaluate(() => ({ wave: W.wave, boss: W.boss && Math.round(W.boss.hp), stats: W.stats[1], mode: W.mode }));
// 機關盡出（Q）
await page.mouse.up();
await page.evaluate(() => { const me = playerBySlot(1); W.boss.x = me.x; W.boss.y = me.y - 150; me.inv = 3; });
await page.keyboard.press('q'); await wait(450);
await page.screenshot({ path: path.join(OUT, '9b_機關盡出.png') });
const allout = await page.evaluate(() => !!W.spent[1]);
// 打倒蟲母 → 第 2 章：工廠開大、商店、事件
await page.evaluate(() => { W.boss.hp = 0; });
await wait(3200);
await page.evaluate(() => { Fac.parts = 20; Fac.shop = makeShop(); Fac.event = { id: 'medic', done: -1 }; Fac.changed(); });
await wait(300);
await page.screenshot({ path: path.join(OUT, '11_第2章工廠_商店事件.png') });
await page.click('[data-buy="0"]'); await wait(200);
await page.click('[data-ev="1"]'); await wait(200);
const ch2 = await page.evaluate(() => ({ ch: Fac.ch, open: Fac.open, parts: Fac.parts, hand: Fac.hands[1].length, ev: Fac.event.done }));
// 第 2 章的王：鑽地巨蟲
await page.evaluate(() => { for (const p of W.players) p.hp = p.maxhp; jumpToBoss(); playerBySlot(1).inv = 4; });
await wait(1300);
await page.evaluate(() => { W.boss.cd = 99; W.boss.x = playerBySlot(1).x + 60; W.boss.y = playerBySlot(1).y - 260; });
await wait(1200);
await page.screenshot({ path: path.join(OUT, '12_鑽地巨蟲.png') });
await page.evaluate(() => { const b = W.boss; b.m = Object.assign({ id: 'burrow' }, BOSSES.worm.moves.burrow.start(b, playerBySlot(1))); playerBySlot(1).inv = 3; });
await wait(500);
await page.screenshot({ path: path.join(OUT, '12b_鑽地巨蟲_鑽地.png') });
await page.evaluate(() => { W.boss.hp = 0; });
await wait(2600);
await page.screenshot({ path: path.join(OUT, '10_結算.png') });
console.log('機關盡出：' + allout + '；第 2 章：' + JSON.stringify(ch2));
// (滑鼠在機關盡出前已放開)
console.log('工廠：' + lineInfo);
console.log('第一間打完：' + JSON.stringify(room2));
console.log(JSON.stringify(info));
console.log(errors.length ? '錯誤：\n' + errors.join('\n') : '沒有錯誤');
await browser.close();
