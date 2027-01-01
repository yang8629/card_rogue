// 王房照王佈置（tests/out/den_*.png）：真的抽一張地圖，四隻王的王房各一張整間；換王會重畫、不畫到別的房間、走道兩頭接得起來、一張畫多久
//   node den_shot.mjs [種子]
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { pickFirst, quickStart } from './first.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), errors = [], bad = [], seed = +(process.argv[2] || 7);
const ok = (n, c, info = '') => { console.log(`${c ? '✓' : '✗'} ${n}${info !== '' ? '　' + info : ''}`); if (!c) bad.push(n); };
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'], defaultViewport: { width: 1700, height: 1000, deviceScaleFactor: 1 } });
const p = await browser.newPage(); p.on('pageerror', e => errors.push(String(e.stack || e))); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await p.goto(pathToFileURL(path.join(here, '..', 'index.html')).href); await wait(700);
await quickStart(p, 'blade'); await pickFirst(p); await wait(400);
await p.evaluate(() => { window.requestAnimationFrame = () => 0; for (const h of HINTS) Hint.seen.add(h.id); Hint.cur = null; drawHint = drawHud = drawNextCards = () => {}; R.pxs = () => 1; });
for (const [kind, fl] of [['mother', 0], ['queen', 0], ['worm', 1], ['golem', 1], ['king', 2], ['priest', 2]]) {
  const r = await p.evaluate((kind, fl, seed) => {
    const R0 = Math.random; let k = seed * 131 + fl; Math.random = () => { k = (k + 0x6D2B79F5) >>> 0; let t = Math.imul(k ^ (k >>> 15), k | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    startFloor(fl); Math.random = R0; const me = playerBySlot(1), b = Run.rooms.find(x => x.kind === 'boss'), c = roomMid(b), sum = r => { const g = groundOf(r), d = g.cv.getContext('2d').getImageData(0, 0, g.cv.width, g.cv.height).data; let h = 0; for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i] * 3 + d[i + 1] * 5 + d[i + 2]) | 0; return h; };
    const other = Run.rooms.find(x => x.id !== b.id && !Object.values(x.doors).includes(b.id) && !Object.values(b.doors).includes(x.id));
    Run.boss = 'none'; const far0 = sum(other), bare = sum(b); Run.boss = kind; const t0 = performance.now(); groundOf(b); const ms = performance.now() - t0, far1 = sum(other), full = sum(b);
    b.seen = b.known = 1; enterRoom(me, b.id, null); W.boss = null; W.enemies = []; W.pending = []; const o = roomOrg(b); Object.assign(me, { x: o.x + A.w / 2, y: o.y + A.h / 2, room: b.id }); Fx.reset(); Fx.banners = []; Object.defineProperty(R, 'cam', { get: () => ({ x: o.x + A.w / 2, y: o.y + A.h / 2 - 60 }), set() {}, configurable: true }); renderFight(1 / 60); renderFight(1 / 60);
    return { door: Object.keys(b.doors).join(), shape: b.shape, ms: Math.round(ms), far: far0 === far1, changed: bare !== full };
  }, kind, fl, seed); await p.screenshot({ path: path.join(OUT, `den_${kind}.png`) }); ok(`${kind}：門不在北邊、王房有佈置、別的房間沒變`, r.door !== 'n' && r.changed && r.far, JSON.stringify(r));
}
ok('沒有錯誤', !errors.length, [...new Set(errors)].slice(0, 3).join('\n').slice(0, 900));
await browser.close(); console.log(bad.length ? `沒過 ${bad.length} 項` : '全部通過'); process.exit(bad.length ? 1 : 0);
