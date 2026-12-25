// 牌組畫面截圖（tests/out/b5_*.png）：掘墓人，左鍵排 9 張（換行）；牌組（第一次拿到強化的提示）、滑過、拖牌預覽（變多、變少）、合成、強化三選一、右鍵升級三選一、商店（賣強化、染一邊）、休息、加格台、單張放大
//   node boost_shot.mjs　印放下、合成後的排法、字放不下的牌、頁面錯誤
import puppeteer from 'puppeteer-core';
import path from 'path'; import fs from 'fs'; import { fileURLToPath, pathToFileURL } from 'url';
import { pickFirst } from './first.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'out');
const GAME = pathToFileURL(path.join(here, '..', 'index.html')).href;
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'], defaultViewport: { width: 1440, height: 900 } });
const page = await browser.newPage(); const errors = [];
page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
const shot = (n, clip) => page.screenshot({ path: path.join(OUT, 'b5_' + n + '.png'), clip });
await page.goto(GAME); await wait(500);
await page.click('#title'); await wait(150); await page.click('#solo'); await page.click('[data-char="digger"]'); await wait(200); await page.click('#go'); await wait(1200); await pickFirst(page);
await page.evaluate(() => {
  const rw = Run.rows[1]; rw.cap = 6;
  rw.left.push(makeCard('stomp'), makeBoost('fast', 1), makeBoost('again', 1), makeCard('smash'), makeCard('cspade'), makeBoost('quake', 2));
  rw.bag.push(makeBoost('again', 1), makeBoost('big', 1), makeBoost('quake', 2), makeCard('stomp'), makeCard('trench'), makeCard('dspade'));
  rw.right.push(makeBoost('fly', 1), makeBoost('guard', 1)); Run.changed(); RoomUI.open(null);
});
await wait(300);
const bagBox = () => page.evaluate(() => { const r = document.querySelector('.ov-bag').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
let bag = await bagBox();
await shot('deck', bag);
// 字放不下：每一張招式、每一種強化的名字和數字
const over = await page.evaluate(() => {
  const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;top:0;display:flex;flex-wrap:wrap;width:2000px;visibility:hidden'; document.body.appendChild(box);
  box.innerHTML = Object.keys(CARDS).map(id => moveHTML(makeCard(id), { ch: 'digger' })).join('') + Object.keys(BOOSTS).flatMap(id => [1, 2, 3].map(lv => boostHTML(makeBoost(id, lv)) + boostHTML(makeBoost(id, lv), { right: 1 }) + boostTile(makeBoost(id, lv), ''))).join('');
  const bad = [...box.querySelectorAll('.nm, .val, .ln b, .top')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim());
  box.remove(); return bad;
});
console.log('text overflow', JSON.stringify(over));
// 排版：左鍵排換行、右鍵排和備用區同一行、備用區捲
console.log('layout', JSON.stringify(await page.evaluate(() => {
  const tops = [...document.querySelectorAll('.brow[data-zone="left"] .bc')].map(e => Math.round(e.getBoundingClientRect().top)), rb = document.querySelector('.rb-line').getBoundingClientRect(), panel = document.querySelector('.ov-bag').getBoundingClientRect(), b = document.querySelector('.bbag .bcards');
  return { leftRows: [...new Set(tops)].length, rbRight: Math.round(rb.right), panelRight: Math.round(panel.right), bagScroll: b.scrollWidth > b.clientWidth };
})));
// 右鍵排：備用區的變大拖過去；備用區的裂地 2 級疊到招式上插著的那格＝合成 3 級
const at = f => page.evaluate(s => { const e = new Function('return ' + s)(), r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, f);
const drag = async (a, b) => { const s = await at(a), t = await at(b); await page.mouse.move(s.x, s.y); await page.mouse.down(); await page.mouse.move(s.x + 20, s.y - 20, { steps: 3 }); await page.mouse.move(t.x, t.y, { steps: 8 }); await wait(150); };
const inBag = n => `[...document.querySelectorAll('.brow.bbag .bc.b')].find(e => e.textContent.includes('${n}'))`;
await drag(inBag('變大'), `[...document.querySelectorAll('.brow[data-zone="right"] .bc')].pop()`); await shot('right_drag', bag); await page.mouse.up(); await wait(250);
await drag(inBag('裂地'), `document.querySelector('[data-zone="left"] .bchip.own[data-bu="' + Run.rows[1].left.find(c => c.id === 'quake').u + '"]')`); await shot('merge_drag', bag); await page.mouse.up(); await wait(250);
const st = await page.evaluate(() => ({ right: Run.rows[1].right.map(c => c.id).join(), quake: Run.rows[1].left.find(c => c.id === 'quake').lv, bag: Run.rows[1].bag.length }));
console.log(st.right.includes('big') && st.quake === 3 && st.bag === 4 ? '✓' : '✗', '拖到右鍵排、拖到同名同級上合成', JSON.stringify(st));
await shot('placed', bag);
// 強化三選一
await page.evaluate(() => { addBoostOffer(1); Run.changed(); RoomUI.refresh(); }); await wait(200);
await shot('offer');
await page.evaluate(() => { Run.offers[1] = []; Run.offers[1].push({ k: 'up', list: upsLeft(1).map(up => ({ up })) }); RoomUI.refresh(); }); await wait(200);
await shot('offer_up');
await page.evaluate(() => { Run.offers[1] = []; RoomUI.refresh(); });
const room = async (kind, name, setup) => { await page.evaluate((k, st) => { const r = Run.rooms.find(x => x.kind === k); r.seen = 1; enterRoom(playerBySlot(1), r.id, null); Run.gold[1] = 200; RoomUI.close(); }, kind); await wait(400); await page.evaluate(o => RoomUI.open(o), name); await wait(300); if (setup) { await page.evaluate(setup); await wait(250); } await shot(kind); };
await room('shop', 'shop');
await page.evaluate(() => document.querySelector('[data-bmode="sell"]').click()); await wait(150);
await page.evaluate(() => document.querySelector('.brow[data-zone="left"] .bchip.own').click()); await wait(150); await shot('shop_sell');
await page.keyboard.press('Escape'); await wait(150);
await room('rest', 'rest');
await room('cell', 'cell');
console.log('errors', JSON.stringify(errors));
await browser.close();
