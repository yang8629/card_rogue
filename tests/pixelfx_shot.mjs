// pixelfx 特效截圖（tests/out/pixelfx_*.png，每個效果一張、只截那塊）：真的 Chrome 開單人、走進第一間戰鬥房，
//   對一隻定住的怪觸發事件（走跟遊戲一樣的 Fx.add／hitSpark，狀態改快照欄位），效果走到某個時間點停住（PFX.pause）再截
//   印每張有沒有畫出來（效果數量）、黑底（緩衝有不透明的黑）、頁面錯誤。DPR=2 照高解析螢幕截
//   node pixelfx_shot.mjs
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { pickFirst } from './first.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const GAME = pathToFileURL(path.join(here, '..', 'index.html')).href;
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'], defaultViewport: { width: 1440, height: 900, deviceScaleFactor: +(process.env.DPR || 2) } });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(GAME); await wait(600);
await page.click('#title'); await wait(200);
await page.click('#solo'); await page.click('[data-char="blade"]'); await wait(300);
await page.click('#go'); await wait(1200); await pickFirst(page);
await page.evaluate(() => { const d = openDoors(myRoom()).find(d => Run.rooms[myRoom().doors[d]].kind === 'fight'), me = playerBySlot(1), dp = doorEnd(myRoom(), d); me.x = dp.x; me.y = dp.y; });
await wait(900);
await page.evaluate(() => { playerBySlot(1).inv = 999; });
await wait(2500);
// 一隻怪擺在自己右邊、定住；其他怪移遠
const ok = await page.evaluate(() => {
  const me = playerBySlot(1), e = W.enemies.find(x => !x.dead && x.spawnT <= 0 && !ENEMIES[x.type].elite) || W.enemies[0];
  if (!e) return false;
  window.__e = e;
  for (const o of W.enemies) if (o !== e) { o.x = me.x - 2000; o.y = me.y - 2000; o.stun = 99; }
  e.x = me.x + 90; e.y = me.y; e.stun = 99; e.vuln = 0; e.shock = 0; e.poison = 0; e.hp = e.maxhp = 1e6;
  return e.type;
});
if (!ok) { console.log('錯誤：戰鬥房沒有怪'); await browser.close(); process.exit(1); }
console.log('怪：', ok);
await wait(300);

// 觸發 → 每個效果走到 t 秒 → 停住 → 截以 (x, y) 為中心、寬 w 高 h（世界單位）的那塊
async function snap(name, fire, t, w = 160, h = 130, up = 30) {
  const info = await page.evaluate(async (fire, t) => {
    PFX.pause = false; PFX.reset(); Fx.parts = []; Fx.rings = []; Fx.nums = []; Fx.bolts = []; Fx.slashes = [];
    const e = window.__e, me = playerBySlot(1);
    const at = (await new Function('e', 'me', fire)(e, me)) || e;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    for (const q of PFX.list) { const dt = 1 / 60, n = Math.round(Math.max(0, t - q.fx.t) / dt); for (let i = 0; i < n; i++) q.fx.update(dt); }
    PFX.pause = true;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    // 黑底：緩衝裡不透明又接近黑的像素（效果自己的暗色描邊會有一些，整片才算）
    const dark = PFX.list.map(q => { const d = q.img.data; let n = 0, on = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { on++; if (d[i + 3] === 255 && d[i] + d[i + 1] + d[i + 2] < 30) n++; } return [q.kind, on, n]; });
    return { at: { x: at.x, y: at.y }, list: dark };
  }, fire, t);
  const r = await page.evaluate((x, y, w, h, up) => { const s = R.toScreen(x, y), k = R.Z; return { x: s.x - w / 2 * k, y: s.y - (h - up) * k * CFG.VIEW.tilt - up * k * 0.3, width: w * k, height: h * k * CFG.VIEW.tilt }; }, info.at.x, info.at.y, w, h, up);
  await page.screenshot({ path: path.join(OUT, `pixelfx_${name}.png`), clip: r });
  const bad = !info.list.length ? '沒有效果' : info.list.filter(([, on, n]) => !on || n > on * 0.5).map(([k, on, n]) => `${k} ${on ? '黑底' : '空的'}（${n}/${on}）`).join('、');
  console.log(`pixelfx_${name}.png：${info.list.map(([k, on]) => `${k} ${on} 格`).join('、')}${bad ? '  ✗ ' + bad : ''}`);
}

await snap('打中', 'Fx.hitSpark(viewPos(e), 0.3, false, false, e);', 0.04);
await snap('爆擊', "Fx.add({ k: 'num', id: e.id, x: e.x, y: e.y - e.r, v: 99, c: '#ffffff', cr: 1 });", 0.12, 220, 170);
await snap('死亡', "Fx.add({ k: 'die', x: me.x + 30, y: me.y + 60, big: 0 }); return { x: me.x + 30, y: me.y + 60 };", 0.35);
await snap('裂地', "Fx.add({ k: 'quake', x: me.x, y: me.y + 40, r: 110, rm: me.room }); return { x: me.x, y: me.y + 40 };", 0.25, 300, 220, 60);
await snap('吸引', "Fx.add({ k: 'pull', s: 1, x: e.x, y: e.y, r: 190, t: 0.15 });", 0.5, 220, 200, 70);
await snap('破甲', "e.vuln = 0; return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => { e.vuln = 5; requestAnimationFrame(() => r(e)); })));", 0.12);
await snap('帶電', "e.shock = 10;", 0.5);
await snap('電連鎖', "Fx.add({ k: 'zap', x0: me.x, y0: me.y, x1: e.x, y1: e.y });", 0.1);
await snap('中毒', "e.shock = 0; e.poison = 10;", 1.3);
await snap('碎冰', "e.poison = 0; Fx.add({ k: 'shatter', x: e.x, y: e.y, r: 60 });", 0.75, 240, 150);
await snap('王蓄力', "const q = PFX.add('charge', e.x, e.y, { on: 'e' + e.id, actor: PFX.actorOf(e) }); q.K = Object.assign({}, q.K, { keep: 0 });", 0.8);
// 數量：同時 30 個打中只留 24 個；隊友的先丟
const cap = await page.evaluate(() => { PFX.pause = false; PFX.reset(); const e = window.__e; for (let i = 0; i < 30; i++) PFX.add('hit', e.x, e.y, { mate: i < 10, aim: 0 }); return { n: PFX.list.length, mate: PFX.list.filter(q => q.mate).length }; });
console.log('數量上限：', cap, cap.n === 24 && cap.mate === 4 ? '' : '✗ 應該 24 個、隊友剩 4 個');
// 一幀的花費：同時 24 個（各種輪流），PFX.update 平均幾毫秒
console.log('24 個效果一幀 PFX.update：', await page.evaluate(() => { PFX.reset(); const e = window.__e, ks = ['hit', 'crit', 'die', 'quake', 'pull', 'zap', 'shatter']; for (let i = 0; i < 24; i++) PFX.add(ks[i % ks.length], e.x, e.y, { reach: 90 }); const t0 = performance.now(); for (let i = 0; i < 60; i++) PFX.update(1 / 60); return ((performance.now() - t0) / 60).toFixed(2) + ' ms（60Hz 平均）'; }));
// 真的打一段：放開怪、按住左鍵朝怪打 3 秒，記實際觸發了哪些效果
const real = await page.evaluate(async () => {
  PFX.pause = false; PFX.reset(); const seen = {}, add = PFX.add; let most = 0;
  PFX.add = function (k, ...r) { seen[k] = (seen[k] || 0) + 1; if (r[2] && r[2].mate) seen[k + '(隊友)'] = (seen[k + '(隊友)'] || 0) + 1; const q = add.call(this, k, ...r); most = Math.max(most, this.list.length); return q; };
  const wa = WpnHits.add; WpnHits.add = function (...a) { const n = '武器打中' + (a[6] ? '(隊友)' : ''); seen[n] = (seen[n] || 0) + 1; return wa.apply(this, a); };
  const me = playerBySlot(1);
  for (const o of W.enemies) { o.stun = 0; o.hp = o.maxhp = 30; o.x = me.x + 60 + Math.random() * 40; o.y = me.y + Math.random() * 30 - 15; }
  window.__seen = seen; window.__most = () => most;
  return true;
});
{ const s = await page.evaluate(() => R.toScreen(window.__e.x, window.__e.y)); await page.mouse.move(s.x, s.y); await page.mouse.down(); await wait(3000); await page.mouse.up(); }
{ const r = await page.evaluate(() => ({ seen: window.__seen, most: window.__most(), now: PFX.list.length })); console.log('實際打：', r, r.seen.武器打中 && !r.seen['武器打中(隊友)'] ? '' : '✗ 單人打中應該有火花、沒有隊友的（重複）'); }
console.log(errors.length ? '頁面錯誤：\n' + errors.join('\n') : '沒有頁面錯誤');
await browser.close();
