// 小屋：真的按鍵走一遍（標題 → 開始 → 小屋 → 升級、退掉、換角色、帶遺物、訓練場來回、走進大門）→ tests/out/hut_*.png
//   node hut_shot.mjs
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), errs = [], fails = [];
const check = (ok, what) => { console.log((ok ? '✓ ' : '✗ ') + what); if (!ok) fails.push(what); };
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'] }), p = await b.newPage();
p.on('pageerror', e => errs.push(e.stack || String(e)));
await p.setViewport({ width: 1440, height: 900 }); await p.goto(pathToFileURL(path.join(here, '..', 'index.html')).href); await wait(500);
const shot = n => p.screenshot({ path: path.join(OUT, `hut_${n}.png`) }), ev = (f, ...a) => p.evaluate(f, ...a), tip = () => ev(() => document.getElementById('hutTip').innerText.replace(/\s+/g, ' '));
const stand = (k, id) => ev((k, id) => { const t = hutThings().find(t => t.k === k && (!id || t.id === id)), q = inRoom(Run.rooms[0], t.x, t.y + (k === 'relic' ? 0 : 30)), me = playerBySlot(1); me.x = q.x; me.y = q.y; }, k, id).then(() => wait(120));
await p.click('#title'); await wait(100); const t0 = Date.now(); await p.click('#solo'); await wait(400);
check(await ev(() => App.screen === 'fight' && !!Run.hut && W.players.length === 1 && !RoomUI.on), '按「開始」直接站在小屋'); await shot('一出來');
// 第一次玩：直接往上走進大門，多久開始打
await p.keyboard.down('w'); for (let i = 0; i < 100 && await ev(() => !!Run.hut); i++) await wait(50); await p.keyboard.up('w'); const took = (Date.now() - t0) / 1000;
check(await ev(() => !Run.hut && myRoom().kind === 'start') && took < 5, `按住 W 走進大門就開始，從按下到進起點 ${took.toFixed(1)} 秒`);
await wait(1200); check(await ev(() => RoomUI.on && Run.offers[1][0].first === 1), '進去照常跳出第一張招式');
// 有存檔的：各樣東西
await ev(() => { Save.d = Save.clean({ v: 1, souls: 350, xp: { blade: 600, great: 250 }, top: 2, beat: { mother: 1, queen: 1, worm: 1 } }); App.toHut(); }); await wait(300);
await stand('hp'); const e = async (ms = 60) => { await p.keyboard.down('e'); await wait(ms); await p.keyboard.up('e'); await wait(150); };
await e(); check(await ev(() => Save.d.up.hp === 1 && playerBySlot(1).maxhp === Math.round(CHARS.blade.hp * 1.1)), '火爐按一下：升一級、血馬上變多'); await shot('火爐');
await e(1200); check(await ev(() => Save.d.up.hp === 0 && Save.left() === 350), '按住 1 秒：退一級、還魂');
await e(600); check(await ev(() => Save.d.up.hp === 0), '按了 0.6 秒放開：不買也不退');
await stand('lever'); await e(); check((await tip()).includes('難度 1'), '拉桿：' + await tip()); await shot('拉桿'); await e(); await e(); check(await ev(() => Run.hut.grade === 0), '拉到最高再拉回普通');
await stand('relic', 'thick'); { const w = await p.evaluate(() => TASKS.thick.text); check((await tip()).includes(w) || /厚葬/.test(await tip()), '遺物架：' + await tip()); } await stand('relic', 'seal'); check((await tip()).includes(await p.evaluate(() => TASKS.seal.text)), '沒解鎖的寫怎麼解鎖：' + await tip()); await shot('遺物架');
await stand('relic', 'coffin'); await e(); check(await ev(() => Run.relics[1][0] === 'coffin' && playerBySlot(1).maxhp === CHARS.blade.hp + 25), '帶著厚棺'); await e(); check(await ev(() => !Run.relics[1].length), '再按放回去');
await stand('mirror'); await e(); check(await ev(() => HutUI.on && document.getElementById('lobby').classList.contains('on')), '銅鏡打開選角畫面'); await shot('選角');
await p.click('[data-s2="1"]'); await wait(150); check(await ev(() => Run.decks[1].length === 3), '切第二種開局：馬上有那兩張'); await shot('選角_第二種'); await p.click('[data-char="guard"]'); await wait(100); await p.keyboard.press('Escape'); await wait(200); check(await ev(() => !HutUI.on && !GameMenu.on && playerBySlot(1).char === 'blade'), '看了守墓騎士、Esc 關掉：沒有換');
await stand('mirror'); await e(); await p.click('[data-char="great"]'); await wait(150); await shot('換成葬劍士'); await p.click('#go'); await wait(200);
check(await ev(() => !HutUI.on && !GameMenu.on && App.screen === 'fight' && playerBySlot(1).char === 'great'), '按「換成葬劍士」：當場變成葬劍士');
await stand('book'); await e(); check(await ev(() => Codex.on), '書架打開圖鑑'); await p.keyboard.press('Escape'); await wait(150);
await stand('dummy'); await shot('木樁'); await e(); await wait(300); check(await ev(() => !!Run.train && playerBySlot(1).char === 'great'), '木樁進訓練場，還是葬劍士'); await p.keyboard.press('Escape'); await wait(150); await p.click('[data-go="hut"]'); await wait(300); check(await ev(() => !!Run.hut && !Run.train), '訓練場離開回小屋');
await p.keyboard.press('Tab'); await p.keyboard.press('m'); await wait(150); check(await ev(() => !RoomUI.on), '小屋裡 Tab、M 不會打開牌組和地圖');
await stand('gate'); await wait(900); check(await ev(() => !Run.hut && playerBySlot(1).char === 'great'), '進大門開始');
await p.keyboard.press('Escape'); await wait(150); await ev(() => { RoomUI.close(); GameMenu.open(); }); await p.click('[data-go="quit"]'); await wait(1800); check(await ev(() => App.screen === 'result'), '結束這局看到結算'); await p.click('#again'); await wait(300); check(await ev(() => !!Run.hut && App.screen === 'fight'), '結算按「回小屋」');
await p.keyboard.press('Escape'); await wait(200); await p.click('[data-go="menu"]'); await wait(200); check(await ev(() => App.screen === 'menu' && document.getElementById('hutBar').style.display !== ''), 'Esc 選單回選模式'); await shot('選模式');
const code = await ev(() => Save.code()); await ev(() => { Save.d = Save.blank(); Save.put(); }); await p.click('#menuSet'); await wait(150); await p.click('#bakCode'); await ev(c => { document.getElementById('bakCode').value = c; }, code); await p.click('[data-bk="read"]'); await wait(100); await shot('備份碼');
const sure = await ev(() => Save.d.souls); await p.click('[data-bk="use"]'); check(sure === 0 && await ev(() => Save.d.souls === 350 && Save.lv('blade') === 9), '設定：貼備份碼先給看，按「換成這份」才換');
await p.reload(); await wait(500); check(await ev(() => Save.d.souls === 350), '重開遊戲：進度還在');
await b.close(); if (errs.length) console.log([...new Set(errs)].join('\n')); console.log(fails.length || errs.length ? '沒過' : '全部通過'); process.exit(fails.length || errs.length ? 1 : 0);
