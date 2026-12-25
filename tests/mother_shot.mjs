// 蟲母的圖和動作（tests/out/mother_*.png）：每招每段都畫得出來、不超出框、白邊小圖不切掉身體、隊友那邊（快照過一次）畫的一樣、一張圖做多久
//   node mother_shot.mjs
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { pickFirst } from './first.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), errors = [], bad = [];
const ok = (n, c, info = '') => { console.log(`${c ? '✓' : '✗'} ${n}${info !== '' ? '　' + info : ''}`); if (!c) bad.push(n); };
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'], defaultViewport: { width: 1280, height: 720, deviceScaleFactor: 1 } });
const p = await browser.newPage(); p.on('pageerror', e => errors.push(String(e.stack || e)));
await p.goto(pathToFileURL(path.join(here, '..', 'index.html')).href); await wait(700);
for (const s of ['#title', '#solo', '[data-char="great"]', '#go']) { await p.evaluate(s => document.querySelector(s).click(), s); await wait(300); } await pickFirst(p);
await wait(400); await p.evaluate(() => { window.requestAnimationFrame = () => 0; }); await wait(200);
// 每張都做一次：超出框、時間
const made = await p.evaluate(() => { const r = BOSSES.mother.r; SPR.clear(); SPR_OVER.clear(); const T = []; for (const ph of [1, 2]) for (const a of BROOD_ACTS) { const t = performance.now(); bossSprite(r, ph, false, a, false); T.push(performance.now() - t); } T.sort((a, b) => a - b); return { n: T.length, mid: +T[T.length >> 1].toFixed(1), max: +T[T.length - 1].toFixed(1), over: [...SPR_OVER.entries()].slice(0, 5) }; });
ok('每招每段都畫得出來、不超出框', made.n > 300 && !made.over.length, JSON.stringify(made));
// 進王房，真的照規則演一招：到第 t 秒停下來
await p.evaluate(() => {
  const f = Run.rooms.find(r => ROOM_KINDS[r.kind].boss), me = playerBySlot(1), D0 = drawOutlined; enterRoom(me, f.id, null); f.step = ROOM_FLOW.boss.indexOf('boss'); W.stepOn = true; Hint.cur = null; drawHint = () => {}; Fx.banners = [];
  drawOutlined = function (c, k, ...a) { D0(c, k, ...a); if (k !== 'boss') return; { const I = c.getTransform(), v = a[0]; window.camM = I; } const L = RIM.k.boss.L, w = L.width, h = L.height, d = L.getContext('2d').getImageData(0, 0, w, h).data; let n = 0; for (let i = 0; i < w; i++) for (const j of [0, h - 1]) if (d[(j * w + i) * 4 + 3] > 200) n++; for (let j = 0; j < h; j++) for (const i of [0, w - 1]) if (d[(j * w + i) * 4 + 3] > 200) n++; window.cutN = Math.max(window.cutN || 0, n); };
  window.act = (id, sec, dx = 190, client) => {
    spawnBoss('mother'); const B = W.boss, o = roomOrg(f); Fx.reset(); Fx.banners = []; W.tele = []; W.eb = []; W.enemies = []; LEAP.trail = []; LEAP.st = '';
    Object.assign(B, { x: o.x + A.w / 2, y: o.y + A.h / 2, cd: 99, a: dx < 0 ? Math.PI : 0, phase: id === 'charge' || id === 'rain' ? 2 : 1 }); Object.assign(me, { x: B.x + dx, y: B.y + 60, inv: 99, hp: 100, act: null }); R.ease.clear(); R.cam = null; for (let i = 0; i < 3; i++) renderFight(1 / 60);
    if (id) B.m = Object.assign({ id }, BOSSES.mother.moves[id].start(B, me));
    for (let i = 0; i < Math.round(sec * 60); i++) { me.x = Math.min(Math.max(me.x, o.x + 80), o.x + A.w - 80); worldUpdate(1 / 60); if (client && i === Math.round(sec * 60) - 1) { const s = JSON.parse(JSON.stringify(packSnap(0))); s.t = W.t; applySnap(s); LEAP.st = ''; } PFX.update(1 / 60); Feel.tick && Feel.tick(1 / 60); if (i === Math.round(sec * 60) - 1) PXC.map.clear(); renderFight(1 / 60); }
    const b = W.boss; return b.m ? b.m.id + '/' + b.m.st : 'none';
  };
});
const grab = async n => { const u = await p.evaluate(() => { const k = R.ctx.canvas, c = newCv(1000, 560), g = c.getContext('2d'), v = viewPos(W.boss), m = new DOMMatrix(window.camM), q = m.transformPoint({ x: v.x + Math.cos(W.boss.a) * 120, y: v.y }); g.drawImage(k, q.x - 500, q.y - 330, 1000, 560, 0, 0, 1000, 560); return c.toDataURL(); }); fs.writeFileSync(path.join(OUT, `mother_${n}.png`), Buffer.from(u.split(',')[1], 'base64')); };
for (const [n, id, t, dx, want] of [['站著', '', 0.5, 190, 'none'], ['橫掃舉手', 'sweep', 0.68, 190, 'sweep/wind'], ['橫掃揮', 'sweep', 0.86, 190, 'sweep/rec'], ['撲擊蹲', 'pounce', 0.34, 330, 'pounce/wind'], ['撲擊空中', 'pounce', 0.68, 330, 'pounce/air'], ['撲擊落地', 'pounce', 1.0, 330, 'pounce/rec'], ['衝撞', 'charge', 0.8, 420, 'charge/dash'], ['吐酸', 'spit', 0.42, 330, 'spit/fire'], ['長噴集氣', 'jet', 0.9, 330, 'jet/wind'], ['長噴噴出', 'jet', 1.14, 330, 'jet/rec'], ['長噴朝左', 'jet', 1.14, -330, 'jet/rec'], ['生屍蟲', 'brood', 0.5, 190, 'brood/wind'], ['酸雨', 'rain', 0.6, 190, 'rain/cast']]) {
  const got = await p.evaluate((id, t, dx) => { window.cutN = 0; return act(id, t, dx); }, id, t, dx); await grab(n); const c = await p.evaluate(() => window.cutN); ok(`${n}：在對的那段、沒有被框切掉`, got === want && c === 0, `${got}　碰到框 ${c} 格`);
}
{ const q = await p.evaluate(() => [1024, 1280, 1366, 1440, 1920].map(w => { const b = topBarW(w, 680, 0.55); return [w, Math.round((w - b) / 2 - 16 - 336), Math.round(b)]; })); ok('王血條不碰到左上角色面板（1280 以上）', q.every(([w, gap]) => w < 1280 || gap >= 8), JSON.stringify(q)); await p.evaluate(() => act('', 0.5, 190)); const u = await p.evaluate(() => { const c = newCv(1280, 140); c.getContext('2d').drawImage(R.ctx.canvas, 0, 0); return c.toDataURL(); }); fs.writeFileSync(path.join(OUT, 'mother_血條.png'), Buffer.from(u.split(',')[1], 'base64')); }
// 隊友那邊：每步過一次快照，朝左的招面向左、長噴每一道都有
const cl = await p.evaluate(() => { const out = {}; for (const [id, t] of [['pounce', 0.6], ['spit', 0.42], ['jet', 0.8], ['jet', 1.1]]) { act(id, t, -330, true); const b = W.boss; out[id + t] = { a: b.m.a, as: b.m.as && b.m.as.length, left: Math.cos(b.m.a != null ? b.m.a : b.a) < 0, charge: PFX_KEEP.charge(b) }; } return out; });
ok('隊友那邊：朝左、長噴方向有送、集氣球對', Object.values(cl).every(x => x.left) && cl['jet0.8'].as === 1 && cl['spit0.42'].charge && cl['jet0.8'].charge && !cl['jet1.1'].charge && !cl['pounce0.6'].charge, JSON.stringify(cl)); await grab('隊友_長噴');
ok('沒有錯誤', !errors.length, errors.slice(0, 2).join('\n').slice(0, 600));
await browser.close(); console.log(bad.length ? `沒過 ${bad.length} 項` : '全部通過'); process.exit(bad.length ? 1 : 0);
