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
  check((w > 2.5 && w < 5) || (g > 0 && g < 5), `${tag}：3 秒左右寫「房主沒有回應」（${w.toFixed(1)} 秒）`); check(g > 0 && g < 12.5 && /連線斷了.*回選單.*重新連線/.test(S.gone) && S.top, `${tag}：${g.toFixed(1)} 秒跳「連線斷了」，按鈕按得到 ${JSON.stringify(S)}`);
  await wait(200); await mate.screenshot({ path: path.join(OUT, `away_${tag}_離開.png`) }); const a = await see(mate); await wait(700); const b = await see(mate); check(a.t === b.t, `${tag}：框開著，世界停在那一格`);
  if (tag === '打架') {   // 房主真的不在：按「重新連線」寫連不上，框留著、還能再按
    const x0 = await mate.evaluate(() => Net.mySlot); await mate.click('#hostGone button.main'); await wait(150); const c1 = await see(mate); let c2; for (let i = 0; i < 100; i++) { await wait(250); c2 = await see(mate); if (/連不上/.test(c2.gone)) break; } await mate.screenshot({ path: path.join(OUT, 'away_連不上.png') });
    check(/正在找房主… 1\d.*連線中/.test(c1.gone) && /連不上，再試一次/.test(c2.gone) && !/[a-z]{4}/.test(c2.gone) && await mate.evaluate(x => Net.mySlot === x && !document.querySelector('#hostGone button.main').disabled && App.screen === 'fight', x0), `${tag}：房主不在，重新連線寫連不上、框留著 ${c2.gone}`);
  }
  if (tag === '面板') { await mate.click('#hostGone button.main'); await wait(300); }   // 正在連的時候按「回選單」：那次取消，不會過一下又跳出字
  await mate.click('#hostGone .ghost'); await wait(400); const m = await mate.evaluate(() => [App.screen, Net.role, HostGone.on, RoomUI.on].join()); check(m === 'menu,,false,false', `${tag}：按回選單回得去 ${m}`);
  if (tag === '面板') { await wait(10000); check(await mate.evaluate(() => Net.role === null && !document.getElementById('menuMsg').textContent), `${tag}：正在連的那次取消了`); } await mate.click('#solo'); await wait(500); check(await mate.evaluate(() => !!Run.hut && App.screen === 'fight' && Net.away() === 0), `${tag}：回去以後可以自己開一局`);
}
// 隊友按「離開這局」：只有他離開，其他人照玩；清完、換間、回小屋都不會卡住
{ const [host, mate] = await pair('離開'); await host.evaluate(() => App.startHost()); await wait(1200); await host.keyboard.press('1'); await mate.keyboard.press('1'); await wait(400);
  await host.evaluate(() => { const r = Run.rooms.find(x => x.kind === 'fight'); for (const q of W.players) { q.inv = 99; enterRoom(q, r.id, null); } }); await wait(1500);
  await mate.evaluate(() => GameMenu.open()); await wait(150); const tx = await mate.evaluate(() => document.getElementById('pause').innerText.replace(/\s+/g, ' ')); check(/離開這局 只有你離開，其他人繼續打/.test(tx), '離開：隊友的 Esc 選單 ' + tx); await mate.screenshot({ path: path.join(OUT, 'away_離開_選單.png') });
  const late = await open('遲到'); await late.type('#code', await host.evaluate(() => Net.code)); await late.click('#joinBtn'); let why = ''; for (let i = 0; i < 40 && !/開始/.test(why); i++) { await wait(250); why = await late.evaluate(() => document.getElementById('menuMsg').textContent); } check(why === '這局已經開始，等他們回小屋再加入', '打到一半想加入：' + why);
  await mate.click('#pause [data-go="menu"]'); const t0 = Date.now(); let g = false; while (Date.now() - t0 < 4000 && !g) { await wait(50); g = await host.evaluate(() => !!playerBySlot(2).gone); } check(g && Date.now() - t0 < 2000, `離開：房主馬上知道（${Date.now() - t0} 毫秒）`); check(await mate.evaluate(() => App.screen === 'menu' && Net.role === null), '離開：自己回到選模式');
  await wait(300); check(await host.evaluate(() => App.screen === 'fight' && W.mode === 'fight' && MateLine.list.some(q => q.slot === 2 && q.k === 'bye')), '離開：房主繼續打，寫「離開了」'); await host.screenshot({ path: path.join(OUT, 'away_離開_房主.png') });
  await host.evaluate(() => { W.pending = []; for (const e of W.enemies) { e.hp = 0; checkDeath(e); } }); for (let i = 0; i < 40 && !(await host.evaluate(() => { W.pending = []; for (const e of W.enemies) if (!e.dead) { e.hp = 0; checkDeath(e); } return !!myRoom().cleared; })); i++) await wait(200); check(await host.evaluate(() => !!myRoom().cleared), '離開：房主一個人清得完這間');
  await host.evaluate(() => { RoomUI.close(); report(playerBySlot(1), { k: 'quit' }); }); await wait(2500); await host.click('#again'); await wait(600); check(await host.evaluate(() => !!Run.hut && W.players.length === 1), '離開：房主回小屋，名單只剩自己');
  await late.click('#joinBtn'); let n = 0; for (let i = 0; i < 40 && n < 2; i++) { await wait(250); n = await host.evaluate(() => W.players.filter(p => !p.gone).length); } check(n === 2 && await late.evaluate(() => !!Run.hut), '回小屋以後，剛才進不來的人進得來');
  await late.evaluate(() => { Net.leave(); UI.menu(); }); const c0 = await late.evaluate(() => { document.getElementById('code').value = 'ZZZZ'; window.__m = []; const o = Net.onStatus; Net.onStatus = s => { window.__m.push(s); o(s); }; document.getElementById('joinBtn').click(); }); let M = []; for (let i = 0; i < 100; i++) { await wait(250); M = await late.evaluate(() => window.__m); if (/找不到|^連不上，再試一次$/.test(M[M.length - 1])) break; } check(M.join('｜') === '連線中…｜連不上，再試一次…｜連不上，再試一次…｜找不到房間 ZZZZ，請朋友看一下房號' && !/[a-z]{4}/.test(M.join()), '打錯房號：自動再試一次，還是不行寫中文 ' + M.join('｜')); check(await late.evaluate(() => Net.role === null && document.getElementById('menuMsg').textContent.includes('找不到')), '打錯房號：字留在畫面上');
  await host.browserContext().close(); await mate.browserContext().close(); await late.browserContext().close(); }
// 房主自己關房間：照舊寫「房主離開了」，只有回選單
{ const [host, mate] = await pair('房主關'); await host.evaluate(() => { Net.leave(); UI.menu(); }); await wait(700); const S = await see(mate); check(/房主離開了 ?這局沒辦法繼續 ?回選單/.test(S.gone) && !/重新連線/.test(S.gone), '房主自己關：馬上寫「房主離開了」 ' + S.gone); await mate.screenshot({ path: path.join(OUT, 'away_房主關.png') }); await host.browserContext().close(); await mate.browserContext().close(); }
{ const [host, mate] = await pair('小屋'); await lost('小屋', host, mate); }
{ const [host, mate] = await pair('打架'); await host.evaluate(() => App.startHost()); await wait(1200); await host.keyboard.press('1'); await mate.keyboard.press('1'); await wait(400);
  await host.evaluate(() => { const r = Run.rooms.find(x => x.kind === 'fight'); for (const q of W.players) { q.inv = 99; enterRoom(q, r.id, null); } }); await wait(1500); check(await mate.evaluate(() => W.enemies.length > 0), '打架：隊友看得到怪'); await lost('打架', host, mate); }
{ const [host, mate] = await pair('面板'); await host.evaluate(() => App.startHost()); await wait(1500); check(await mate.evaluate(() => RoomUI.on), '面板：隊友開著開局三選一'); await lost('面板', host, mate); }
console.log(errors.length ? '頁面錯誤：\n' + errors.join('\n') : '沒有頁面錯誤');
console.log(fails.length ? `沒過 ${fails.length} 項` : '全部通過');
await browser.close();
process.exit(fails.length || errors.length ? 1 : 0);
