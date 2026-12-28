// 圖的大小標準（render.js 的 FRAME）：每個角色朝 16 個方向揮、按住、右鍵，所有怪出招一段時間
//   檢查兩件事：每張圖有沒有超出自己那一級的框（SPR_OVER）、白邊用的暫時小圖有沒有切到人（RIM.clip）；另外擋人物的圖變大變小（SIZE 表）
//   node frames.mjs [角色代號,…]（size＝只看大小）
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { pickFirst } from './first.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const GAME = pathToFileURL(path.join(here, '..', 'index.html')).href;
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const CHARS = (process.argv[2] || 'blade,great,alch,guard,gunner,medic,digger').split(',').filter(c => c !== 'mon' && c !== 'size');   // mon：只跑怪
const DIR = ['右', '右下右', '右下', '下右下', '下', '下左下', '左下', '左下左', '左', '左上左', '左上', '上左上', '上', '上右上', '右上', '右上右'];
const wait = ms => new Promise(r => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'], defaultViewport: { width: 1440, height: 900, deviceScaleFactor: 2 } });
const bad = [];
const open = async ch => {
  const page = await browser.newPage(), errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto(GAME); await wait(400); await page.click('#title'); await wait(100);
  await page.click('#solo'); await page.click(`[data-char="${ch}"]`); await wait(150); await page.click('#go'); await wait(1500); await pickFirst(page);
  await page.evaluate(() => { const me = playerBySlot(1); me.hp = me.maxhp = 1e6; RIM.measure = 1; });
  return { page, errs };
};
// 做了這個動作之後，有沒有新的超出／被切
const check = async (page, what) => {
  const r = await page.evaluate(() => { const o = { over: [...SPR_OVER].map(([k, e]) => `${k.split('|').slice(0, 2).join('|')} ${e}`), clip: [...RIM.clip].map(k => { const e = k[0] === 'e' && W.enemies.find(x => 'e' + x.id === k); const E = RIM.ext[k]; return (e ? e.type : k) + (E ? ` 伸出 ${[E.l, E.r, E.u, E.d].map(Math.round)}／框 ${E.box}` : ''); }) }; SPR_OVER.clear(); RIM.clip.clear(); return o; });
  for (const k of r.over) bad.push(`${what}：圖超出框 ${k}（左右上下）`);
  for (const k of r.clip) bad.push(`${what}：${k} 被切到`);
};

for (const ch of CHARS) {
  const { page, errs } = await open(ch);
  const c = await page.evaluate(() => { const me = playerBySlot(1); return R.toScreen(me.x, me.y); });
  for (let k = 0; k < 16; k++) {
    const a = k * Math.PI / 8;
    await page.mouse.move(c.x + Math.cos(a) * 200, c.y + Math.sin(a) * 200); await wait(60);
    await page.mouse.down(); await wait(120); await page.mouse.up(); await wait(450); await check(page, `${ch} 朝${DIR[k]}揮`);
    await page.mouse.down(); await wait(1300); await page.mouse.up(); await wait(450); await check(page, `${ch} 朝${DIR[k]}按住`);
    await page.mouse.down({ button: 'right' }); await wait(80); await page.mouse.up({ button: 'right' }); await wait(900); await check(page, `${ch} 朝${DIR[k]}右鍵`);
  }
  for (const e of errs) bad.push(`${ch}：程式錯誤 ${e}`);
  await page.close();
}
// 所有怪：放在一起出招 9 秒
if (process.argv[2] !== 'size') {
  const { page, errs } = await open('guard');
  await page.evaluate(() => {
    const r = Run.rooms.find(x => x.kind === 'fight'), me = playerBySlot(1); enterRoom(me, r.id, null);
    r.step = ROOM_FLOW.fight.indexOf('intro'); Object.assign(W, { stepOn: true, stepT: -1e9, pending: [] });
    const c = roomMid(r); me.x = c.x; me.y = c.y + 160; R.cam = null; W.enemies = [];
    Object.keys(PIX_MON).forEach((t, k) => { const e = spawnEnemy(t, c.x - 330 + (k % 6) * 130, c.y - 120 + Math.floor(k / 6) * 140); Object.assign(e, { spawnT: 0, hp: 1e6, maxhp: 1e6 }); });
  });
  await wait(9000); await check(page, '怪出招');
  for (const e of errs) bad.push(`怪：程式錯誤 ${e}`);
  await page.close();
}
// 人物只換圖：怪、角色站著的圖（左右共寬、多高）跟這張表差不到 SLACK 格。要改大小先改這張表（畫面規範「人物怎麼畫」）
{
  const SIZE = { mite: [37, 12], charger: [39, 18], shield: [30, 44], spitter: [44, 32], bomber: [35, 35], leaper: [39, 20], lich: [39, 60], butcher: [73, 51], brood: [74, 33], horn: [61, 33], bones: [23, 31], egg: [24, 21], pike: [24, 21], chained: [23, 31], spear: [23, 31], lamp: [37, 46], casket: [61, 33], general: [93, 57], skull: [35, 36], bell: [37, 46], slug: [52, 28], spike: [74, 40], mother: [158, 92], blade: [22, 38], great: [24, 41], guard: [22, 39], alch: [24, 41], gunner: [28, 40], medic: [21, 43], digger: [21, 38] }, SLACK = 2;
  const { page } = await open('guard');
  const now = await page.evaluate(() => { const o = {}, s = (k, ...L) => { o[k] = [Math.max(...L.map(q => q.ax)) + Math.max(...L.map(q => q.cv.width - q.ax)), Math.max(...L.map(q => q.ay))]; };
    for (const t in ENEMIES) s(t, monSprite(t, ENEMIES[t].r, MON_STAND)); s('mother', bossSprite(BOSSES.mother.r, 1, false, 'idle/0', false));
    for (const c in HERO_LOOK) { const L = HERO_LOOK[c]; s(c, spriteOf('zb' + c, 60, g => heroBody(g, L, 16, '#4fd1ff', 0, false, 0)), spriteOf('zh' + c, 60, g => heroHead(g, L, 16, 0, false, 0))); } return o; });
  for (const k of new Set([...Object.keys(SIZE), ...Object.keys(now)])) if (!SIZE[k] || !now[k] || SIZE[k].some((v, i) => Math.abs(v - now[k][i]) > SLACK)) bad.push(`${k} 的圖大小變了：表上 ${SIZE[k]}、現在 ${now[k]}`);
  await page.close();
}
await browser.close();
const uniq = [...new Set(bad)];
console.log(uniq.length ? uniq.join('\n') + `\n${uniq.length} 項沒通過` : '全部通過');
process.exit(uniq.length ? 1 : 0);
