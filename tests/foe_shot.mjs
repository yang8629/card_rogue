// 怪和巨蟲出招的動作（tests/out/foe_*.png）：甲蟲衝、蜘蛛跳、巨蟲甩尾和地刺，每段都是對的動作、白邊小圖不切掉身體、隊友那邊（快照過一次）動作一樣
//   node foe_shot.mjs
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
// 進王房（空的、夠大），放一隻怪或巨蟲，真的照規則演到第 t 秒停下來
await p.evaluate(() => {
  const f = Run.rooms.find(r => ROOM_KINDS[r.kind].boss), me = playerBySlot(1), D0 = drawOutlined; enterRoom(me, f.id, null); f.step = ROOM_FLOW.boss.indexOf('boss'); W.stepOn = true; Hint.cur = null; drawHint = () => {}; Fx.banners = [];
  window.at = null;
  drawOutlined = function (c, k, ...a) { D0(c, k, ...a); if (k !== window.who) return; window.at = c.getTransform().transformPoint({ x: a[0].x, y: a[0].y }); const L = RIM.k[k === 'boss' ? 'boss' : k]; if (!L || !L.L) return; const w = L.L.width, h = L.L.height, d = L.L.getContext('2d').getImageData(0, 0, w, h).data; let n = 0; for (let i = 0; i < w; i++) for (const j of [0, h - 1]) if (d[(j * w + i) * 4 + 3] > 200) n++; for (let j = 0; j < h; j++) for (const i of [0, w - 1]) if (d[(j * w + i) * 4 + 3] > 200) n++; window.cutN = Math.max(window.cutN || 0, n); window.seen = 1; };
  window.act = (type, id, sec, dx, client) => {
    const o = roomOrg(f), X = o.x + A.w / 2, Y = o.y + A.h / 2, worm = type === 'worm'; Fx.reset(); W.tele = []; W.eb = []; W.enemies = []; W.boss = null; W.dummies = [];
    Object.assign(me, { x: X + dx, y: Y + 40, inv: 99, hp: 100, act: null }); let e;
    if (worm) { spawnBoss('worm'); e = W.boss; Object.assign(e, { x: X, y: Y, cd: 99, a: 0 }); } else { spawnBoss('mother'); Object.assign(W.boss, { x: X - 900, y: Y - 900, cd: 1e9, m: null }); e = spawnEnemy(type, X, Y); Object.assign(e, { spawnT: 0, cd: 0, a: dx < 0 ? Math.PI : 0, hp: 1e5, maxhp: 1e5 }); }
    window.who = worm ? 'boss' : 'e' + e.id; R.ease.clear(); R.cam = null; for (let i = 0; i < 3; i++) renderFight(1 / 60);
    if (id === 'daze') bossDaze(e, e.dzMax, 1, 'c'); else if (worm) e.m = Object.assign({ id, t: 0 }, BOSSES.worm.moves[id].start(e, me)); else { e.st = 'move'; e.t = 0; for (let i = 0; i < 240 && e.st !== 'wind'; i++) { if (!worm) { W.boss.x = X - 900; } e.x = X; e.y = Y; worldUpdate(1 / 60); } }
    window.cutN = 0; for (let i = 0, N = Math.round(sec * 60); i < N; i++) { worldUpdate(1 / 60); me.hp = 100; PFX.update(1 / 60); Feel.update(1 / 60); if (client && i === N - 1) { const s = JSON.parse(JSON.stringify(packSnap(0))); s.t = W.t; applySnap(s); } Fx.banners = []; if (i === N - 1) PXC.map.clear(); renderFight(1 / 60); }
    const q = worm ? W.boss : W.enemies.find(x => 'e' + x.id === window.who); return worm ? (q.m ? q.m.id : 'none') : q ? MOB_ACT[q.type](q, ENEMIES[q.type]) || '站' : '沒了';
  };
});
const grab = async n => { const u = await p.evaluate(() => { const k = R.ctx.canvas, c = newCv(800, 500), g = c.getContext('2d'), q = window.at; g.drawImage(k, q.x - 400, q.y - 290, 800, 500, 0, 0, 800, 500); return c.toDataURL(); }); fs.writeFileSync(path.join(OUT, `foe_${n}.png`), Buffer.from(u.split(',')[1], 'base64')); };
await p.evaluate(() => { ENEMIES.horn.fake = 0; });   // 不假衝
const T = await p.evaluate(() => ({ c: ENEMIES.charger.wind, h: ENEMIES.horn.aimT, l: ENEMIES.leaper.wind, air: ENEMIES.leaper.air }));
for (const [n, type, id, t, dx, want, client] of [['屍甲蟲蓄力', 'charger', '', T.c * 0.7, 220, 'brace'], ['屍甲蟲衝', 'charger', '', T.c + 0.14, 220, 'dash'], ['屍甲蟲衝_隊友', 'charger', '', T.c + 0.14, -220, 'dash', 1], ['巨角蓄力', 'horn', '', T.h * 0.7, 280, 'brace'], ['巨角衝', 'horn', '', T.h + 0.14, 280, 'dash'],
  ['蜘蛛壓低', 'leaper', '', T.l * 0.7, 200, 'coil'], ['蜘蛛空中', 'leaper', '', T.l + T.air * 0.45, 200, 'air'], ['蜘蛛落下', 'leaper', '', T.l + T.air * 0.8, 200, 'dive'], ['蜘蛛砸地', 'leaper', '', T.l + T.air + 0.12, 200, 'land'],
  ['巨蟲收尾', 'worm', 'slam', 0.7, 300, 'slam'], ['巨蟲甩尾', 'worm', 'slam', 0.92, 300, 'slam'], ['巨蟲地刺', 'worm', 'spikes', 0.9, 300, 'spikes'], ['巨蟲地刺_隊友', 'worm', 'spikes', 0.9, -300, 'spikes', 1], ['巨蟲鑽下去', 'worm', 'burrow', 0.2, 300, 'burrow'], ['巨蟲鑽出來喘', 'worm', 'burrow', 1.7, 300, 'burrow'], ['巨蟲甩完喘', 'worm', 'slam', 2, 300, 'slam'], ['巨蟲倒下', 'worm', 'daze', 1, 300, 'none'], ['巨蟲倒下_隊友', 'worm', 'daze', 1, -300, 'none', 1]]) {
  const got = await p.evaluate((...a) => { window.seen = 0; return act(...a); }, type, id, t, dx, client); await grab(n); const c = await p.evaluate(() => [window.cutN, window.seen]); ok(`${n}：動作對、沒有被框切掉`, got === want && c[0] === 0 && c[1] === 1, `${got}　碰到框 ${c[0]} 格${c[1] ? '' : '（沒畫到）'}`);
}
ok('巨蟲甩尾不放集氣球', await p.evaluate(() => { act('worm', 'slam', 0.5, 300); return W.boss.m.st === 'wind' ? !PFX_KEEP.charge(W.boss) : 'st=' + W.boss.m.st; }));
{ const o = await p.evaluate(() => [...SPR_OVER.entries()].slice(0, 5).join(' ')); ok('圖沒有超出框', o === '', o); }
ok('沒有錯誤', !errors.length, errors.slice(0, 2).join('\n').slice(0, 600));
await browser.close(); console.log(bad.length ? `沒過 ${bad.length} 項` : '全部通過'); process.exit(bad.length ? 1 : 0);
