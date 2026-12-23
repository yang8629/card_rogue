// 整個介面對一遍：16 個畫面各一張 1280×720（檔名＝畫面名），改前、改後用同一支、同一副牌、同一張地圖（亂數固定）來比
//   node ui_all.mjs [放到哪個資料夾]　沒寫放 tests/out/介面總覽
import puppeteer from 'puppeteer-core';
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.resolve(process.argv[2] || path.join(here, 'out', '介面總覽')); fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), errors = [], bad = [];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'], defaultViewport: { width: 1280, height: 720, deviceScaleFactor: 1 } });
const p = await browser.newPage(); p.on('pageerror', e => errors.push(String(e.stack || e)));
await p.evaluateOnNewDocument(() => { let s = 20251; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
// need：畫面上一定要有的字，沒有就是開錯畫面
const shot = async (n, need) => { await p.mouse.move(2, 718); await wait(450); const t = await p.evaluate(() => document.body.innerText); const ok = !need || t.includes(need); if (!ok) bad.push(n); await p.screenshot({ path: path.join(OUT, n + '.png') }); console.log(`${ok ? '✓' : '✗'} ${n}`); };
const click = s => p.evaluate(s => document.querySelector(s).click(), s);
await p.goto(pathToFileURL(path.join(here, '..', 'index.html')).href); await wait(900); await click('#title'); await wait(500); await shot('主選單', '圖鑑');
await click('#codexBtn'); await wait(300); await p.evaluate(() => { const b = document.querySelector('#codex [data-tab="great"], #codex [data-ch="great"]'); if (b) b.click(); }); await shot('圖鑑', '圖鑑'); await p.keyboard.press('Escape'); await wait(200);
await click('#solo'); await wait(400); await click('[data-char="great"]'); await shot('選角', '葬劍士'); await click('#go'); await wait(1500);
// 打到一半：7 招兩串、3 張強化、金幣、3 個遺物
await p.evaluate(() => { const rw = Run.rows[1]; rw.cap = 6; rw.left = [makeCard('slash'), makeCard('heavy'), makeCard('bigcharge'), makeCard('allin'), makeBoost('big', 1), makeCard('gchase'), makeCard('gleap'), makeBoost('fast', 2), makeCard('quake')].filter(c => c && (CARDS[c.id] || BOOSTS[c.id])); if (rw.left.filter(c => !isBoost(c)).length < 7) rw.left.unshift(makeCard(CHARS.great.basic)); rw.right.push(makeBoost('quake', 1)); rw.bag = [makeCard('gspin'), makeBoost('again', 1)];
  Run.gold[1] = 86; Run.relics[1] = ['finale', 'coffin', 'boots']; Run.potions[1] = 2; const me = playerBySlot(1); me.hp = Math.round(me.maxhp * 0.7); syncDeck(1); resetPile(me); Run.changed(); for (const r of Run.rooms) if (r.kind !== 'secret') { r.known = 1; if (!ROOM_KINDS[r.kind].boss) { r.seen = 1; r.cleared = 1; } } for (const h of HINTS || []) Hint.seen.add(h.id); Hint.cur = null; }).catch(async e => { errors.push('擺牌：' + e.message.slice(0, 200)); });
const enter = kind => p.evaluate(k => { RoomUI.close(); const me = playerBySlot(1), r = Run.rooms.find(x => x.kind === k); r.seen = 1; me.inv = 999; enterRoom(me, r.id, null); }, kind), open = o => p.evaluate(o => RoomUI.open(o), o), offer = f => p.evaluate(f => { Run.offers[1] = []; new Function(f)(); Run.changed(); RoomUI.open(null); }, f), clear = () => p.evaluate(() => { Run.offers[1] = []; RoomUI.close(); });
await open(null); await shot('牌組', '左鍵');
await offer("Run.offers[1].push({ k: 'card', list: ['gload', 'tricut', 'allin'].map(x => makeCard(x)) })"); await shot('三選一', '選一張招式');
await offer("Run.offers[1].push({ k: 'boost', list: [makeBoost('fly', 1), makeBoost('guard', 1), makeBoost('big', 1)] })"); await shot('強化三選一', '選一張強化');
await offer("Run.offers[1].push({ k: 'relic', list: ['sidestep', 'twin', 'gale'] })"); await shot('遺物', '選一個遺物'); await clear();
await open('map'); await shot('地圖', '地圖'); await clear();
for (const [n, k] of [['商店', 'shop'], ['休息', 'rest'], ['加格台', 'cell']]) { const has = await p.evaluate(k => Run.rooms.some(r => r.kind === k), k); if (!has) await p.evaluate(k => { const r = Run.rooms.find(r => r.kind === 'chest') || Run.rooms.filter(r => r.kind === 'fight').pop(); r.kind = k; }, k); await enter(k); await wait(700); await open(k); await shot(n, n); await clear(); }
await enter('fight'); await wait(2600); await p.mouse.move(800, 330); await p.evaluate(() => { const me = playerBySlot(1); W.pending = []; W.enemies.length = 0; for (const [t, x, y] of [['mite', 95, -10], ['bones', 150, 40], ['charger', 210, -60], ['shield', 190, 10]]) Object.assign(spawnEnemy(t, me.x + x, me.y + y), { spawnT: 0 }); }); await wait(100);
await p.mouse.down({ button: 'right' }); await wait(60); await p.mouse.up({ button: 'right' }); await wait(900); await p.mouse.down(); await wait(700); await p.mouse.up(); await p.screenshot({ path: path.join(OUT, '戰鬥HUD.png') }); const cd = await p.evaluate(() => [playerBySlot(1).rcd || playerBySlot(1).cd, W.enemies.length]); console.log(`${cd[1] ? '✓' : '✗'} 戰鬥HUD　右鍵冷卻 ${cd[0]}　怪 ${cd[1]}`); if (!cd[1]) bad.push('戰鬥HUD');
await p.evaluate(() => GameMenu.open()); await shot('暫停', '暫停'); await click('#pause [data-go="settings"]'); await shot('設定', '設定'); await p.keyboard.press('Escape'); await wait(150); await p.evaluate(() => GameMenu.close());
await p.evaluate(() => { Run.floor = CFG.FLOORS.length - 1; W.t = 1124; W.enemies.length = 0; const me = playerBySlot(1); spawnBoss('worm'); Object.assign(W.boss, { x: me.x + 200, y: me.y }); Object.assign(W.stats[1], { dmg: 13480, taken: 212 }); W.boss.hp = 0; endFight(true); }).catch(e => errors.push('結算：' + e.message.slice(0, 200))); await wait(5000); await shot('結算', '通關');
await p.goto(pathToFileURL(path.join(here, '..', 'index.html')).href); await wait(900); await click('#title'); await wait(400); await click('#train'); await wait(1500); await p.evaluate(() => runOp(1, { k: 'train', v: 'char', ch: 'great', id: 'great', x: 'great' })).catch(() => 0); await shot('訓練場');
console.log(errors.length ? '錯誤：\n' + errors.slice(0, 5).join('\n').slice(0, 1200) : '沒有錯誤', bad.length ? `沒過：${bad}` : ''); process.exit(errors.length || bad.length ? 1 : 0);
