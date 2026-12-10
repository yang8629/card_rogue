// 圖的大小標準（render.js 的 FRAME）：每個角色朝 16 個方向揮、按住、右鍵，所有怪出招一段時間
//   檢查兩件事：每張圖有沒有超出自己那一級的框（SPR_OVER）、白邊用的暫時小圖有沒有切到人（RIM.clip）
//   node frames.mjs [角色代號,…]
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const GAME = pathToFileURL(path.join(here, '..', 'index.html')).href;
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const CHARS = (process.argv[2] || 'blade,great,alch,guard,gunner,medic,digger').split(',').filter(c => c !== 'mon');   // mon：只跑怪
const DIR = ['右', '右下右', '右下', '下右下', '下', '下左下', '左下', '左下左', '左', '左上左', '左上', '上左上', '上', '上右上', '右上', '右上右'];
const wait = ms => new Promise(r => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'], defaultViewport: { width: 1440, height: 900, deviceScaleFactor: 2 } });
const bad = [];
const open = async ch => {
  const page = await browser.newPage(), errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto(GAME); await wait(400); await page.click('#title'); await wait(100);
  await page.click('#solo'); await page.click(`[data-char="${ch}"]`); await wait(150); await page.click('#go'); await wait(1500);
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
{
  const { page, errs } = await open('guard');
  await page.evaluate(() => {
    const r = Run.rooms.find(x => x.kind === 'fight'), me = playerBySlot(1); enterRoom(me, r.id, null);
    r.step = ROOM_FLOW.fight.indexOf('intro'); Object.assign(W, { stepOn: true, stepT: -1e9, pending: [] });
    const c = roomMid(r); me.x = c.x; me.y = c.y + 160; R.cam = null; W.enemies = [];
    Object.keys(MON_ART).forEach((t, k) => { const e = spawnEnemy(t, c.x - 330 + (k % 6) * 130, c.y - 120 + Math.floor(k / 6) * 140); Object.assign(e, { spawnT: 0, hp: 1e6, maxhp: 1e6 }); });
  });
  await wait(9000); await check(page, '怪出招');
  for (const e of errs) bad.push(`怪：程式錯誤 ${e}`);
  await page.close();
}
await browser.close();
const uniq = [...new Set(bad)];
console.log(uniq.length ? uniq.join('\n') + `\n${uniq.length} 項沒通過` : '全部通過');
process.exit(uniq.length ? 1 : 0);
