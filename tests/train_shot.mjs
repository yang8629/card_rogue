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
await p.evaluate(() => document.getElementById('title').click()); await wait(400); await shot('menu'); await p.evaluate(() => { App.toHut(); App.startTrain(); }); await wait(900);
ok('主選單直接進，用上次玩的角色', await p.evaluate(() => App.screen === 'fight' && !!Run.train && W.players[0].char === 'great'));
await op({ v: 'set', set: 'five' }); for (const id of ['bigcharge', 'heavy', 'allin']) await op({ v: 'card', id });
await p.evaluate(() => { const q = W.players[0], d = W.dummies[0]; q.x = d.x - 70; q.y = d.y + 40; }); await p.mouse.move(700, 330); await p.mouse.down(); await wait(3500); await shot('hit'); await p.mouse.up();
ok('打得到假人、有統計', await p.evaluate(() => W.train.dmg > 0), String(await p.evaluate(() => Math.round(W.train.dmg))));
for (const ch of ['blade', 'alch', 'guard', 'gunner', 'medic', 'digger']) { await op({ v: 'char', ch }); await wait(200); }
ok('換角色：擺法照舊', await p.evaluate(() => W.players[0].char === 'digger' && W.dummies.length === 5));
// 面板：E 開、按鈕都有用、開著時遊戲停住
await op({ v: 'char', ch: 'great' }); await p.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1 }); await p.keyboard.press('KeyE'); await wait(400); ok('訓練場按 E：打開換角色、拿牌', await p.evaluate(() => RoomUI.on && !!document.querySelector('#panel [data-tr]')));
const row = () => p.evaluate(() => Run.rows[1].left.map(c => c.id + (c.lv || '')).join()), hit = async s => { await p.evaluate(s => document.querySelector(`#panel [data-tr="${s}"]`).click(), s); await wait(60); };
for (const s of ['card,heavy', 'card,bigcharge', 'card,gload', 'card,gleap', 'card,quake', 'card,gspin', 'lv,3', 'boost,big', 'lv,2', 'boost,again', 'boost,fast']) await hit(s);
const t0 = await p.evaluate(() => W.t); await wait(400); ok('面板開著遊戲停住', await p.evaluate(t => W.t === t, t0)); const L = await row();
ok('面板：點招式接到左鍵排、選等級插強化', L.endsWith('gspin,big3,again2,fast2') && L.includes('heavy,bigcharge,gload,gleap,quake'), L);
const up = await p.evaluate(() => document.querySelector('#panel .tr-ups button').dataset.tr); await hit(up); ok('面板：右鍵升級點了開', await p.evaluate(() => Run.ups[1].length === 1 && document.querySelectorAll('#panel .tr-ups .on').length === 1));
ok('面板：不寫上限、金幣', await p.evaluate(() => !document.querySelector('#panel .hand-title').textContent.includes('／') && !document.querySelector('#panel .gold')));
ok('面板：裝得下，最下面的右鍵升級沒被切掉', await p.evaluate(() => { const a = document.querySelector('#panel .tr-ups').getBoundingClientRect(), b = document.querySelector('#panel .tr-acts').getBoundingClientRect(); return a.bottom <= innerHeight && b.bottom <= innerHeight; }), await p.evaluate(() => ['.tr-ups', '.tr-acts', '.ov-body', '.ov-bag', '.rb-line'].map(q => q + Math.round(document.querySelector('#panel ' + q).getBoundingClientRect().bottom)).join(' ') + '/' + innerHeight));
await p.mouse.move(5, 5); await shot('pick'); await hit('char,gunner'); ok('面板：換角色', await p.evaluate(() => W.players[0].char === 'gunner' && RoomUI.on)); await wait(200); await shot('pick2'); await p.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 }); await wait(200); await shot('small');
ok('1280×720、牌最多的角色也放得下', await p.evaluate(() => ['.tr-ups', '.tr-acts'].every(q => document.querySelector('#panel ' + q).getBoundingClientRect().bottom <= innerHeight) && document.querySelector('#panel .tr-row').lastElementChild.getBoundingClientRect().right <= document.querySelector('#panel .ov-stage').getBoundingClientRect().right && document.querySelector('#panel .tr-moves').clientHeight > 100)); await p.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1 }); await hit('char,great'); await hit('clear'); ok('面板：清空', await row() === ''); await hit('reset'); await p.keyboard.press('KeyE'); await wait(300);
// 按鍵：擺法、會走動、反擊、歸零；地圖鍵沒作用
await p.keyboard.press('KeyM'); await wait(150); ok('M 不會開地圖', await p.evaluate(() => !RoomUI.on));
for (const k of ['Digit2', 'Digit5', 'Digit6']) await p.keyboard.press(k); await wait(100); ok('按鍵：三隻、近戰、遠程反擊', await p.evaluate(() => W.dummies.length === 3 && Run.train.melee && Run.train.shot && !Run.train.walk));
const until = async (f, n) => { for (let i = 0; i < 400; i++) { if (await p.evaluate(f)) { await p.evaluate(() => { window.STOP = 1; window.RAF0 = window.RAF0 || requestAnimationFrame; window.requestAnimationFrame = f => { window.NEXT = f; return 0; }; }); await wait(60); await shot(n); await p.evaluate(() => { window.requestAnimationFrame = RAF0; requestAnimationFrame(NEXT); }); return true; } await wait(12); } return false; };
await p.evaluate(() => { const q = W.players[0], m = roomMid(Run.rooms[0]); q.x = m.x - 60; q.y = m.y + 70; q.inv = 99; });
ok('截到近戰蓄力', await until(() => W.dummies.some(d => d.atk && d.atk.k === 'melee' && d.atk.st === 'wind' && d.atk.t > 0.4), 'atk')); ok('截到揮下去', await until(() => W.dummies.some(d => d.atk && d.atk.k === 'melee' && d.atk.st === 'hit'), 'swing')); ok('截到弩拉開', await until(() => W.dummies.some(d => d.atk && d.atk.k === 'shot' && d.atk.st === 'wind' && d.atk.t > 0.3), 'aim'));
await p.evaluate(() => { const q = W.players[0]; q.x -= 170; q.y += 60; }); await wait(600); ok('截到子彈飛在空中', await until(() => W.eb.some(b => b.life < 3.6), 'bullet'));
for (const k of ['Digit3', 'Digit4', 'KeyR']) await p.keyboard.press(k); await wait(500); ok('按鍵：五隻、會走動、歸零', await p.evaluate(() => W.dummies.length === 5 && Run.train.walk && W.train.dmg === 0)); await shot('walk');
ok('沒有錯誤', !errors.length, errors.slice(0, 2).join('\n').slice(0, 500));
await browser.close(); console.log(bad.length ? `沒過 ${bad.length} 項` : '全部通過'); process.exit(bad.length ? 1 : 0);
