// 畫面不能停住、不能變空白（要開 Chrome，不用網路）：
//   1. 真的弄當繪圖程序（畫布被清空、contextrestored）→ 角色、怪、地板、頭像、小地圖、特效都回來（跟當掉前比顏色）
//   2. 一幀出錯、單一特效畫錯：下一幀照樣來、別的特效照畫、同一個錯只印一次
//   3. 隊友超過 3 秒收不到房主的東西 → 畫面寫「房主沒有回應」，收到就消失
//   截圖 tests/out/stuck_*.png　　node stuck.mjs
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
const fails = [], errors = [];
const check = (ok, what) => { console.log((ok ? '✓ ' : '✗ ') + what); if (!ok) fails.push(what); };

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--disable-domain-blocking-for-3d-apis'], defaultViewport: { width: 1440, height: 900 } });
const p = await browser.newPage(), ev = (f, ...a) => p.evaluate(f, ...a);
p.on('pageerror', e => errors.push(String(e)));
const shot = n => p.screenshot({ path: path.join(OUT, `stuck_${n}.png`) });
await p.goto(GAME); await wait(600); await p.click('#title'); await wait(100);

// 單人進戰鬥房，自己擺怪（不會動、不會死），身上掛著帶電
await ev(() => { Net.leave(); Net.mySlot = 1; Lobby.myChar = 'blade'; App.toHut(); App.startHost(); });
await wait(400); await pickFirst(page);
await ev(() => {
  window.__n = { lost: 0, back: 0 };
  addEventListener('contextlost', () => __n.lost++, true); addEventListener('contextrestored', () => __n.back++, true);
  const me = playerBySlot(1), r = Run.rooms.find(x => x.kind === 'fight'); enterRoom(me, r.id, null); r.seen = true;
  window.__stage = () => {
    const o = roomOrg(r); Object.assign(W, { room: r.id, pending: [], stepOn: true, stepT: -1e9, enemies: [], eb: [] }); Object.assign(me, { x: o.x + A.w / 2, y: o.y + A.h / 2, hp: me.maxhp, inv: 99 });
    ['mite', 'mite', 'butcher'].forEach((t, i) => { const e = spawnEnemy(t, me.x + 90 + i * 60, me.y - 40 + i * 30); Object.assign(e, { spawnT: 0, hp: 5000, maxhp: 9999, stun: 99, shock: 99, vuln: 99 }); });
  };
  r.step = ROOM_FLOW.fight.indexOf('intro'); __stage();
});
await wait(1500);
// 幾塊地方的亮度和有幾種顏色：空白的話顏色只剩幾種
const look = () => ev(() => {
  const box = (x, y, w, h) => { const d = R.ctx.getImageData(x * R.dpr, y * R.dpr, w * R.dpr, h * R.dpr).data, C = new Set(); let s = 0; for (let i = 0; i < d.length; i += 4) { C.add(d[i] << 16 | d[i + 1] << 8 | d[i + 2]); s += d[i] + d[i + 1] + d[i + 2]; } return { n: C.size, l: Math.round(s / (d.length / 4) / 3) }; };
  const me = playerBySlot(1), at = q => { const s = R.toScreen(q.x, q.y); return box(s.x - 30, s.y - 60, 60, 60); };
  const art = q => { const c = q.cv || q, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n / (d.length / 4); };
  const S = [...SPR.values()].map(s => art(s.cv));
  return { 角色: at(me), 怪: at(W.enemies[2]), 地板: box(500, 640, 300, 60), 頭像: box(safeX() + 12, safeY() + 12, 70, 70), 小地圖: box(R.w - safeX() - 150, safeY() + 6, 144, 90),
    空的圖: S.filter(v => !v).length, 地板圖: Object.values(GROUND.cv).map(art).every(v => v > 0.9), 電的外形: [...PFX.actors.values()].every(A => A.mask.data.some(v => v)), 掛著: PFX.list.filter(q => q.K.keep && !q.bad).length };
});
const a = await look(); await shot('1當掉前');
const cdp = await browser.target().createCDPSession();
await cdp.send('Browser.crashGpuProcess').catch(e => console.log('crashGpuProcess：' + e.message));
let n = {}; for (let i = 0; i < 40; i++) { await wait(250); n = await ev(() => window.__n); if (n.back) break; }
await wait(1500); await shot('2當掉後');
const b = await look();
check(n.lost > 0 && n.back > 0, `繪圖程序真的當掉、畫布被清空過：${JSON.stringify(n)}`);
for (const k of ['角色', '怪', '地板', '頭像', '小地圖']) check(b[k].n >= Math.max(2, a[k].n * 0.5) && Math.abs(b[k].l - a[k].l) < 12, `${k}回來了：前 ${JSON.stringify(a[k])}　後 ${JSON.stringify(b[k])}`);
check(!b.空的圖 && b.地板圖 && b.電的外形 && b.掛著 > 0, `存著的圖沒有空白的：${JSON.stringify([b.空的圖, b.地板圖, b.電的外形, b.掛著])}`);
const t0 = await ev(() => W.t); await wait(500);
check(await ev(t => W.t > t + 0.3, t0) && !errors.length, `遊戲繼續跑、沒有錯誤：${errors[0] || ''}`);

// 2. 一幀出錯
{
  const r = await ev(async () => {
    const nx = () => new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f))), old = renderFight, d0 = [saves(R.ctx), saves(R.lo.getContext('2d'))]; let hit = 0;
    renderFight = dt => { hit++; R.ctx.save(); R.ctx.globalAlpha = 0.1; throw new Error('測試：一幀出錯'); };
    for (let i = 0; i < 5; i++) await nx(); renderFight = old; const t = W.t; for (let i = 0; i < 5; i++) await nx();
    return { hit, go: W.t > t, same: saves(R.ctx) === d0[0] && saves(R.lo.getContext('2d')) === d0[1] };
  }).catch(e => ({ e: String(e) }));
  check(r.hit >= 5 && r.go && r.same, `每一幀都出錯，下一幀照樣來、修好就繼續：${JSON.stringify(r)}`);
}
{
  const r = await ev(async () => {
    const nx = () => new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f))), me = playerBySlot(1), old = drawFlare, cut = pxCut, nums = drawHud; let cuts = 0, huds = 0, t = 0;
    drawFlare = c => { c.save(); c.translate(500, 500); t++; throw new Error('測試：一個特效畫錯'); };
    pxCut = (...q) => { cuts++; return cut(...q); }; drawHud = (...q) => { huds++; return nums(...q); };
    Fx.flares.push({ x: me.x, y: me.y, h: 20, t: 0 }); Fx.slashes.push({ x: me.x, y: me.y, a: 0, len: 40, life: 0.5, max: 0.5, c: '#fff' });
    const z = PFX.add('zap', me.x, me.y); z.fx.draw = () => { throw new Error('測試：pixelfx 畫錯'); }; const ok = PFX.add('hit', me.x, me.y, { aim: 0 });
    for (let i = 0; i < 4; i++) await nx(); const d = [saves(R.ctx), saves(R.lo.getContext('2d'))];
    drawFlare = old; pxCut = cut; drawHud = nums; return { t, cuts, huds, gone: !PFX.list.includes(z), okBad: !!ok.bad, d };
  });
  check(r.t > 2 && r.cuts > 2 && r.huds > 2 && r.gone && !r.okBad && !r.d[0] && !r.d[1], `一個特效畫錯只跳過它：${JSON.stringify(r)}`);
  const c = s => errors.filter(e => e.includes(s)).length;
  check(c('一幀出錯') === 1 && c('一個特效畫錯') === 1 && c('pixelfx 畫錯') === 1, `同一個錯只印一次：${errors.length} 個`);
}
// 3. 房主沒有回應：假裝是隊友（收到的東西直接塞給 onClientMsg）
{
  const word = () => ev(() => { const s = []; const f = R.ctx.fillText; return new Promise(ok => { R.ctx.fillText = function (t, ...q) { s.push(t); return f.call(this, t, ...q); }; requestAnimationFrame(() => requestAnimationFrame(() => { delete R.ctx.fillText; ok(s.includes('房主沒有回應')); })); }); });
  await ev(() => { Net.role = 'client'; Net.quiet = 0; }); await wait(2000);
  const w1 = await word(); await wait(1500); const w2 = await word(); await shot('3房主沒有回應');
  await ev(() => { const s = packSnap([]); Net.onClientMsg(JSON.parse(JSON.stringify(s))); }); const w3 = await word();
  check(!w1 && w2 && !w3, `2 秒還沒寫、3 秒多寫了、收到就消失：${[w1, w2, w3]}`);
  await ev(() => { Net.role = null; });
}
await browser.close();
const other = errors.filter(e => !e.includes('測試：')); if (other.length) check(false, '其他錯誤：' + other.slice(0, 3).join('｜'));
console.log(fails.length ? `沒過 ${fails.length} 項` : '全部通過'); process.exit(fails.length ? 1 : 0);
