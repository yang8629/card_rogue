// 訓練場的畫面檢查和截圖（tests/out/train_*.png）：主選單直接進、換擺法、換角色、打假人、開牌組和地圖都不出錯
//   node train_shot.mjs
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), errors = [], bad = [];
const ok = (n, c, info = '') => { console.log(`${c ? '✓' : '✗'} ${n}${info !== '' ? '　' + info : ''}`); if (!c) bad.push(n); };
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'], defaultViewport: { width: 1280, height: 720, deviceScaleFactor: 1 } });
const p = await browser.newPage(); p.on('pageerror', e => errors.push(String(e.stack || e)));
await p.evaluateOnNewDocument(() => { try { localStorage.setItem('bossdump.char', '"great"'); } catch (e) { } });
await p.goto(pathToFileURL(path.join(here, '..', 'index.html')).href); await wait(700);
const shot = n => p.screenshot({ path: path.join(OUT, `train_${n}.png`) }), op = o => p.evaluate(o => runOp(1, Object.assign({ k: 'train' }, o)), o);
await p.evaluate(() => { document.getElementById('title').click(); App.startTrain(); }); await wait(900);
ok('主選單直接進，用上次玩的角色', await p.evaluate(() => App.screen === 'fight' && !!Run.train && W.players[0].char === 'great'));
await op({ v: 'set', set: 'five' }); for (const id of ['bigcharge', 'heavy', 'allin']) await op({ v: 'card', id });
await p.evaluate(() => { const q = W.players[0], d = W.dummies[0]; q.x = d.x - 70; q.y = d.y + 40; }); await p.mouse.move(700, 330); await p.mouse.down(); await wait(3500); await shot('hit'); await p.mouse.up();
ok('打得到假人、有統計', await p.evaluate(() => W.train.dmg > 0), String(await p.evaluate(() => Math.round(W.train.dmg))));
for (const ch of ['blade', 'alch', 'guard', 'gunner', 'medic', 'digger']) { await op({ v: 'char', ch }); await wait(200); }
ok('換角色：擺法照舊', await p.evaluate(() => W.players[0].char === 'digger' && W.dummies.length === 5));
await p.keyboard.press('Tab'); await wait(500); await shot('deck'); await p.keyboard.press('Tab'); await wait(300);
await p.keyboard.press('KeyM'); await wait(500); await shot('map'); await p.keyboard.press('KeyM'); await wait(300);
ok('沒有錯誤', !errors.length, errors.slice(0, 2).join('\n').slice(0, 500));
await browser.close(); console.log(bad.length ? `沒過 ${bad.length} 項` : '全部通過'); process.exit(bad.length ? 1 : 0);
