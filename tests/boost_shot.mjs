// 招式牌＋強化牌的牌組畫面截圖（tests/out/b5_*.png）：掘墓人放進名單，牌組（滑過、拖牌預覽、放下）、合成、強化和右鍵升級三選一、商店（賣強化、染一邊）、休息、加格台
//   node boost_shot.mjs　印放下、合成後的排法和頁面錯誤
import puppeteer from 'puppeteer-core';
import path from 'path'; import fs from 'fs'; import { fileURLToPath, pathToFileURL } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'out');
const GAME = pathToFileURL(path.join(here, '..', 'index.html')).href;
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'], defaultViewport: { width: 1440, height: 900 } });
const page = await browser.newPage(); const errors = [];
page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
const shot = (n, clip) => page.screenshot({ path: path.join(OUT, 'b5_' + n + '.png'), clip });
await page.goto(GAME); await wait(500);
await page.evaluate(() => { CFG.BOOST.chars = ['digger']; localStorage.removeItem('ds_boostTip'); });
await page.click('#title'); await wait(150); await page.click('#solo'); await page.click('[data-char="digger"]'); await wait(200); await page.click('#go'); await wait(1200);
await page.evaluate(() => { const rw = Run.rows[1]; rw.bag.push(makeBoost('again', 1, ['R', 'B']), makeBoost('again', 1, ['B', 'B']), makeBoost('quake', 2, ['Y', 'R']), Object.assign(makeCard('stomp'), { e: ['B', 'Y'] })); rw.right.push(makeBoost('fly', 1, ['R', 'Y'])); Run.changed(); RoomUI.open(null); });
await wait(300);
const bag = await page.evaluate(() => { const r = document.querySelector('.ov-bag').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
await shot('deck', bag);
// 滑鼠停在第一張招式：吃到的亮
const at = sel => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
let p = await at('.brow[data-zone="left"] .bc.m'); await page.mouse.move(p.x, p.y); await wait(150); await shot('hover', bag);
// 拖備用區的再一次到左鍵排第 2 張後面
const src = await at('.brow.bbag .bc.b'), dst = await page.evaluate(() => { const L = [...document.querySelectorAll('.brow[data-zone="left"] .bc')]; const r = L[2].getBoundingClientRect(); return { x: r.right + 8, y: r.y + r.height / 2 }; });
await page.mouse.move(src.x, src.y); await page.mouse.down(); await page.mouse.move(src.x + 20, src.y - 20, { steps: 3 }); await page.mouse.move(dst.x, dst.y, { steps: 8 }); await wait(150);
await shot('drag', bag);
await page.mouse.up(); await wait(250);
await shot('placed', bag);
const st = await page.evaluate(() => ({ left: Run.rows[1].left.map(c => (c.k === 'b' ? c.id + c.lv : c.id) + ':' + c.e.join('')), bag: Run.rows[1].bag.length }));
console.log('after place', JSON.stringify(st));
// 合成：備用區那張再一次拖到左鍵排的再一次上
const s2 = await at('.brow.bbag .bc.b'), t2 = await page.evaluate(() => { const e = [...document.querySelectorAll('.brow[data-zone="left"] .bc.b')].find(x => x.textContent.includes('再一次')); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
await page.mouse.move(s2.x, s2.y); await page.mouse.down(); await page.mouse.move(s2.x + 20, s2.y - 20, { steps: 3 }); await page.mouse.move(t2.x, t2.y, { steps: 8 }); await wait(100); await page.mouse.up(); await wait(250);
await shot('merge');
await page.evaluate(() => document.querySelector('[data-mok="1"]').click()); await wait(200);
console.log('after merge', JSON.stringify(await page.evaluate(() => Run.rows[1].left.map(c => (c.k === 'b' ? c.id + c.lv : c.id)))));
// 強化三選一
await page.evaluate(() => { addBoostOffer(1); Run.changed(); RoomUI.refresh(); }); await wait(200);
await shot('offer');
await page.evaluate(() => { Run.offers[1] = []; Run.offers[1].push({ k: 'up', list: upsLeft(1).map(up => ({ up })) }); RoomUI.refresh(); }); await wait(200);
await shot('offer_up');
await page.evaluate(() => { Run.offers[1] = []; RoomUI.refresh(); });
const room = async (kind, name, setup) => { await page.evaluate((k, st) => { const r = Run.rooms.find(x => x.kind === k); r.seen = 1; enterRoom(playerBySlot(1), r.id, null); Run.gold[1] = 200; RoomUI.close(); }, kind); await wait(400); await page.evaluate(o => RoomUI.open(o), name); await wait(300); if (setup) { await page.evaluate(setup); await wait(250); } await shot(kind); };
await room('shop', 'shop');
await page.evaluate(() => document.querySelector('[data-bmode="sell"]').click()); await wait(150);
await page.evaluate(() => document.querySelector('.brow[data-zone="left"] .bc.b').click()); await wait(150); await shot('shop_sell');
await page.evaluate(() => { const g = [...document.querySelectorAll('[data-good]')].find(e => e.textContent.includes('染一邊')); g.click(); }); await wait(150);
await page.evaluate(() => document.querySelector('[data-bend]').click()); await wait(150); await shot('shop_dye');
await room('rest', 'rest');
await room('fusion', 'fusion');
console.log('errors', JSON.stringify(errors));
await browser.close();
