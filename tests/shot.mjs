// 用真的 Chrome 開遊戲、跑一段單人：工廠選起始的型 → 打小怪（預告、跳型、連段倍率）→ 王戰 → 第 2 章，截圖（存到 tests/out/）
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
// 工廠：開局選起始的型（點第一張），再選一張
while (await page.evaluate(() => !!Fac.offers[1])) { await page.evaluate(() => document.querySelector('[data-pick="0"]').click()); await wait(150); }
// 截圖要看得到「掃」「追」：直接把劍士練成掃＋追、加工旋轉，看工廠畫面
await page.evaluate(() => { const B = Fac.build[1], can = CHARS[Fac.chars[1]].types; for (const t of ['sweep', 'chase', 'counter']) if (can.includes(t)) B.lv[t] = (B.lv[t] || 0) + 1; B.bonus.push('dual'); if (Fac.chars[1] === 'blade') { B.mods.lmb = { rotate: 1 }; B.mods.rmb = { cut: 1 }; } Fac.changed(); });
await wait(200);
const buildInfo = await page.evaluate(() => TYPE_IDS.filter(t => Fac.build[1].lv[t]).map(t => typeLine(Fac.build[1], t)).join('、') + '｜' + ['lmb', 'rmb'].map(k => moveText(Fac.chars[1], k, Fac.build[1].mods)).join('；'));
await page.screenshot({ path: path.join(OUT, '4_工廠_我的打法.png') });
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
// 預告和跳型：放三隻在準星前面、讓「追」數到 2，衝刺後截圖
await page.mouse.up();
await page.evaluate(() => { const me = playerBySlot(1); me.inv = 5; for (const e of W.enemies) { e.hp = 0; e.dead = true; } W.pending = []; W.waveT = 99; for (let i = 0; i < 3; i++) { const e = spawnEnemy('shield', me.x + 90, me.y - 40 + i * 40); e.spawnT = 0; e.stun = 3; e.hp = e.maxhp = 900; } });
await page.mouse.move(720 + 160, 450); await wait(300);
await page.keyboard.press('Space'); await wait(120);
await page.screenshot({ path: path.join(OUT, '5a_預告.png') });
await page.mouse.down(); await wait(450); await page.mouse.up(); await wait(100);
await page.screenshot({ path: path.join(OUT, '5c_跳型_連段.png') });
const typed = await page.evaluate(() => ({ types: W.stats[1].types, combo: playerBySlot(1).combo }));
await page.mouse.down();
// 打完第一間 → 回工廠（看航線和招式變化）→ 直接跳到王
await page.evaluate(() => { for (const e of W.enemies) e.hp = 0, e.dead = true; W.pending = []; W.waveT = 0.05; });
await wait(800);
await page.evaluate(() => { W.pending = []; });
await page.mouse.up(); await page.mouse.move(200, 700); await wait(300);
await page.screenshot({ path: path.join(OUT, '5b_工廠_選卡.png') });
const room2 = await page.evaluate(() => ({ mode: W.mode, next: (Fac.next || []).map(r => r.name).join('／'), offers: (Fac.offers[1] || []).map(c => cardName(c, Fac.chars[1])).join('／') }));
while (await page.evaluate(() => !!Fac.offers[1])) { await page.evaluate(() => document.querySelector('[data-pick="0"]').click()); await wait(150); }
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
await page.mouse.up();
// 打倒蟲母 → 第 2 章：商店、事件
await page.evaluate(() => { W.boss.hp = 0; });
await wait(3200);
await page.evaluate(() => { Fac.parts = 20; Fac.shop = makeShop(); Fac.event = { id: 'medic', done: -1 }; Fac.changed(); });
await wait(300);
await page.screenshot({ path: path.join(OUT, '11_第2章工廠_商店事件.png') });
await page.click('[data-buy="0"]'); await wait(200);
await page.click('[data-ev="1"]'); await wait(200);
const ch2 = await page.evaluate(() => ({ ch: Fac.ch, parts: Fac.parts, bonus: Fac.build[1].bonus.length, ev: Fac.event.done }));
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
console.log('第 2 章：' + JSON.stringify(ch2));
console.log('打法：' + buildInfo);
console.log('打出的型：' + JSON.stringify(typed));
console.log('第一間打完：' + JSON.stringify(room2));
console.log(JSON.stringify(info));
console.log(errors.length ? '錯誤：\n' + errors.join('\n') : '沒有錯誤');
await browser.close();
