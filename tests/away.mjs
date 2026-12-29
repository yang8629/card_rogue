// 房主的視窗直接關掉（PeerJS 公用伺服器，要有網路）：小屋、打架、開著選牌面板各一次 → 隊友先看到「沒有回應」，10 秒左右跳「房主離開了」，按「回選單」回得去
//   node away.mjs（out/away_*.png）
import puppeteer from 'puppeteer-core';
import { be } from './first.mjs';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const GAME = pathToFileURL(path.join(here, '..', 'index.html')).href;
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms));
const fails = [];
const check = (ok, what) => { console.log((ok ? '✓ ' : '✗ ') + what); if (!ok) fails.push(what); };

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const errors = [];
async function open(name) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.on('pageerror', e => errors.push(name + ': ' + (e.stack || e)));
  await page.goto(GAME); await wait(500); await page.click('#title'); await wait(100);
  await page.evaluate(n => { const el = document.getElementById('name'); el.value = n; el.dispatchEvent(new Event('input')); }, name);
  return page;
}
async function pair(tag) {
  const host = await open('守墓騎士'), mate = await open('竊影者'); await host.click('#hostBtn'); await be(host, 'guard');
  let code = ''; for (let i = 0; i < 40 && !code; i++) { await wait(250); code = await host.evaluate(() => Net.peer && Net.peer.open ? Net.code : ''); }
  await mate.type('#code', code); await mate.click('#joinBtn'); let n = 0; for (let i = 0; i < 60 && n < 2; i++) { await wait(250); n = await host.evaluate(() => Lobby.list.length); }
  await wait(600); check(n === 2 && await mate.evaluate(() => !!Run.hut && Net.away() === 0 && !HostGone.on), `${tag}：兩人在小屋，沒有斷線的字`); return [host, mate];
}
const see = pg => pg.evaluate(() => { const w = document.getElementById('hostWait'), g = document.getElementById('hostGone'), b = g.querySelector('button'), r = b && b.getBoundingClientRect(); return { wait: w.style.display === 'none' ? '' : w.textContent, gone: g.classList.contains('on') ? g.innerText.replace(/\s+/g, ' ') : '', top: !!r && !!r.width && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === b, t: W.t, screen: App.screen }; });
async function lost(tag, host, mate) {
  await host.browserContext().close(); const t0 = Date.now(); let w = 0, g = 0, S;
  while (Date.now() - t0 < 16000 && !g) { await wait(150); S = await see(mate); const t = (Date.now() - t0) / 1000; if (S.wait && !w) { w = t; await mate.screenshot({ path: path.join(OUT, `away_${tag}_等.png`) }); } if (S.gone) g = t; }
  check((w > 2.5 && w < 5) || (g > 0 && g < 5), `${tag}：3 秒左右寫「房主沒有回應」（${w.toFixed(1)} 秒）`); check(g > 0 && g < 12.5 && /房主離開了.*回選單/.test(S.gone) && S.top, `${tag}：${g.toFixed(1)} 秒跳「房主離開了」，按鈕按得到 ${JSON.stringify(S)}`);
  await wait(200); await mate.screenshot({ path: path.join(OUT, `away_${tag}_離開.png`) }); const a = await see(mate); await wait(700); const b = await see(mate); check(a.t === b.t, `${tag}：框開著，世界停在那一格`);
  await mate.click('#hostGone button'); await wait(400); const m = await mate.evaluate(() => [App.screen, Net.role, HostGone.on, RoomUI.on].join()); check(m === 'menu,,false,false', `${tag}：按回選單回得去 ${m}`);
  await mate.click('#solo'); await wait(500); check(await mate.evaluate(() => !!Run.hut && App.screen === 'fight' && Net.away() === 0), `${tag}：回去以後可以自己開一局`);
}
{ const [host, mate] = await pair('小屋'); await lost('小屋', host, mate); }
{ const [host, mate] = await pair('打架'); await host.evaluate(() => App.startHost()); await wait(1200); await host.keyboard.press('1'); await mate.keyboard.press('1'); await wait(400);
  await host.evaluate(() => { const r = Run.rooms.find(x => x.kind === 'fight'); for (const q of W.players) { q.inv = 99; enterRoom(q, r.id, null); } }); await wait(1500); check(await mate.evaluate(() => W.enemies.length > 0), '打架：隊友看得到怪'); await lost('打架', host, mate); }
{ const [host, mate] = await pair('面板'); await host.evaluate(() => App.startHost()); await wait(1500); check(await mate.evaluate(() => RoomUI.on), '面板：隊友開著開局三選一'); await lost('面板', host, mate); }
console.log(errors.length ? '頁面錯誤：\n' + errors.join('\n') : '沒有頁面錯誤');
console.log(fails.length ? `沒過 ${fails.length} 項` : '全部通過');
await browser.close();
process.exit(fails.length || errors.length ? 1 : 0);
