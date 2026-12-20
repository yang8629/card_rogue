// 牌組畫面截圖（tests/out/b5_*.png）：掘墓人，左鍵排 9 張（換行）；牌組（第一次拿到強化的提示）、滑過、拖牌預覽（變多、變少）、合成、強化三選一、右鍵升級三選一、商店（賣強化、染一邊）、休息、加格台、單張放大
//   node boost_shot.mjs　印放下、合成後的排法、字放不下的牌、頁面錯誤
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
await page.evaluate(() => { localStorage.removeItem('ds_boostTip'); });
await page.click('#title'); await wait(150); await page.click('#solo'); await page.click('[data-char="digger"]'); await wait(200); await page.click('#go'); await wait(1200);
await page.evaluate(() => {
  const rw = Run.rows[1], mv = (id, e) => Object.assign(makeCard(id), { e: e.split('') });
  rw.cap = 5; rw.rmb = 'R';
  rw.left.push(mv('stomp', 'RB'), makeBoost('fast', 1, ['B', 'Y']), mv('smash', 'YY'), mv('cspade', 'YR'));
  rw.bag.push(makeBoost('again', 1, ['R', 'B']), makeBoost('again', 1, ['B', 'B']), makeBoost('quake', 2, ['Y', 'R']), mv('stomp', 'BY'), mv('trench', 'RR'), mv('dspade', 'BB'));
  rw.right.push(makeBoost('fly', 1, ['R', 'Y'])); Run.changed(); RoomUI.open(null);
});
await wait(300);
const bagBox = () => page.evaluate(() => { const r = document.querySelector('.ov-bag').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
let bag = await bagBox();
await shot('deck', bag);
// 字放不下：每一張招式、每一種強化的名字和數字
const over = await page.evaluate(() => {
  const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;top:0;display:flex;flex-wrap:wrap;width:2000px;visibility:hidden'; document.body.appendChild(box);
  box.innerHTML = Object.keys(CARDS).map(id => moveHTML(Object.assign(makeCard(id), { e: ['R', 'B'] }), { ch: 'digger' })).join('') + Object.keys(BOOSTS).flatMap(id => [1, 2, 3].map(lv => boostHTML(makeBoost(id, lv, ['R', 'B'])) + boostHTML(makeBoost(id, lv, ['R', 'B']), { right: 1 }) + boostTile(makeBoost(id, lv, ['R', 'B']), ''))).join('');
  const bad = [...box.querySelectorAll('.nm, .val, .ln b, .top')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim());
  box.remove(); return bad;
});
console.log('text overflow', JSON.stringify(over));
// 排版：左鍵排換行、右鍵排和備用區同一行、備用區捲
console.log('layout', JSON.stringify(await page.evaluate(() => {
  const tops = [...document.querySelectorAll('.brow[data-zone="left"] .bc')].map(e => Math.round(e.getBoundingClientRect().top)), rb = document.querySelector('.rb-line').getBoundingClientRect(), panel = document.querySelector('.ov-bag').getBoundingClientRect(), b = document.querySelector('.bbag .bcards');
  return { spots: document.querySelectorAll('.bj.spot').length, leftRows: [...new Set(tops)].length, rbRight: Math.round(rb.right), panelRight: Math.round(panel.right), bagScroll: b.scrollWidth > b.clientWidth };
})));
// 滑鼠停在第 3 張（重鏟）：吃到的亮
const at = sel => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
let p = await at('.brow[data-zone="left"] .bslot:nth-child(3) .bc'); await page.mouse.move(p.x, p.y); await wait(150); await shot('hover', bag);
// 會變少：把左鍵排的變大拖到備用區（不放，拖到面板外放開＝取消）
const big = await at('.brow[data-zone="left"] .bc.b'), bagAt = await at('.brow.bbag');
await page.mouse.move(big.x, big.y); await page.mouse.down(); await page.mouse.move(big.x + 20, big.y + 20, { steps: 3 }); await page.mouse.move(bagAt.x, bagAt.y, { steps: 8 }); await wait(150);
await shot('lose', bag);
await page.mouse.move(5, 5, { steps: 4 }); await page.mouse.up(); await wait(250);
// 拖備用區的再一次到左鍵排第 1 張（鏟擊）後面
const src = await at('.brow.bbag .bc.b'), dst = await page.evaluate(() => { const L = [...document.querySelectorAll('.brow[data-zone="left"] .bc')]; const r = L[0].getBoundingClientRect(); return { x: r.right + 4, y: r.y + r.height / 2 }; });
await page.mouse.move(src.x, src.y); await page.mouse.down(); await page.mouse.move(src.x + 20, src.y - 20, { steps: 3 }); await page.mouse.move(dst.x, dst.y, { steps: 8 }); await wait(150);
await shot('drag', bag);
await page.mouse.up(); await wait(250);
await shot('placed', bag);
const st = await page.evaluate(() => ({ left: Run.rows[1].left.map(c => (c.k === 'b' ? c.id + c.lv : c.id) + ':' + c.e.join('')), bag: Run.rows[1].bag.length }));
console.log('after place', JSON.stringify(st));
// 合成：備用區那張再一次拖到左鍵排的再一次上
const s2 = await at('.brow.bbag .bc.b'), t2 = await page.evaluate(() => { const e = [...document.querySelectorAll('.brow[data-zone="left"] .bc.b')].find(x => x.textContent.includes('再一次')); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
await page.mouse.move(s2.x, s2.y); await page.mouse.down(); await page.mouse.move(s2.x + 20, s2.y - 20, { steps: 3 }); await page.mouse.move(t2.x, t2.y, { steps: 8 }); await wait(100);
await shot('merge_drag', bag);
await page.mouse.up(); await wait(250);
await page.evaluate(() => document.querySelector('[data-mcol="1,R"]').click()); await wait(150);
await shot('merge');
await page.evaluate(() => document.querySelector('[data-mok="1"]').click()); await wait(200);
console.log('after merge', JSON.stringify(await page.evaluate(() => Run.rows[1].left.map(c => (c.k === 'b' ? c.id + c.lv + ':' + c.e.join('') : c.id)))));
// 單張放大 ×2（左鍵排前三張）
const z = await page.evaluate(() => { const L = [...document.querySelectorAll('.brow[data-zone="left"] .bslot')].slice(0, 3).map(e => e.getBoundingClientRect()); return { x: L[0].x - 4, y: L[0].y - 4, width: L[2].right - L[0].x + 8, height: L[0].height + 8 }; });
await shot('zoom', Object.assign(z, { scale: 2 }));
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
await page.keyboard.press('Escape'); await wait(150);
await room('rest', 'rest');
await room('cell', 'cell');
console.log('errors', JSON.stringify(errors));
await browser.close();
