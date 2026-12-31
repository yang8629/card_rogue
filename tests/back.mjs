// 斷線重連（PeerJS 公用伺服器，要有網路）：三台一起玩，隊友重整、斷線、自己離開之後輸入同一個房號，接回原本的角色
//   node back.mjs（out/back_*.png）
import puppeteer from 'puppeteer-core';
import { be, pickFirst } from './first.mjs';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const GAME = pathToFileURL(path.join(here, '..', 'index.html')).href;
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms));
const fails = [], errors = [];
const check = (ok, what) => { console.log((ok ? '✓ ' : '✗ ') + what); if (!ok) fails.push(what); };
const till = async (f, sec = 20) => { for (let i = 0; i < sec * 10; i++) { try { if (await f()) return true; } catch (e) {} await wait(100); } return false; };

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
async function load(page) { await page.goto(GAME); await wait(400); await page.click('#title'); await wait(100); }
async function tab(ctx, name) { const page = await ctx.newPage(); await page.setViewport({ width: 1280, height: 800 }); page.on('pageerror', e => errors.push(name + ': ' + (e.stack || e))); await load(page); return page; }
async function open(name) { const page = await tab(await browser.createBrowserContext(), name); await page.evaluate(n => { const el = document.getElementById('name'); el.value = n; el.dispatchEvent(new Event('input')); }, name); return page; }
const inGame = pg => pg.evaluate(() => App.screen === 'fight' && !Run.hut && Net.isClient() && Net.away() === 0);
const msg = pg => pg.evaluate(() => document.getElementById('menuMsg').textContent);
const gone = slot => host.evaluate(s => playerBySlot(s).gone, slot);
// 每台看到的：每個人的角色、血、倒地、離開、在哪間，牌、金幣、遺物、右鍵升級、藥水、還沒選的獎勵
const see = pg => pg.evaluate(() => JSON.stringify([W.players.map(p => [p.slot, p.name, p.char, Math.ceil(p.hp), p.maxhp, p.down ? 1 : 0, p.gone ? 1 : 0, p.room, p.ult || 0]), Run.rows, Run.gold, Run.relics, Run.ups, Run.potions, Run.offers, Run.floor, Run.lv]));
async function same(tag) { let L = []; const ok = await till(async () => { L = await Promise.all([host, A, C].map(see)); return L.every(x => x === L[0]); }, 4); check(ok, `${tag}：三台的血、牌、金幣、遺物一樣` + (ok ? '' : '\n' + L.map(x => x.slice(0, 300)).join('\n'))); check(await host.evaluate(() => W.players.length === 3 && Net.peers.length === 2 && W.players.every(p => !p.gone) && Lobby.list.length === 3), `${tag}：還是三個人，不多不少`); }
const by = (slot, tag) => host.evaluate(s => { const p = playerBySlot(s), m = W.players.filter(q => q !== p && !q.gone && !q.down).map(q => [q.room === p.room, Math.hypot(q.x - p.x, q.y - p.y)]).sort((a, b) => a[1] - b[1])[0]; return [m[0], Math.round(m[1]), +p.inv.toFixed(1), !tileHit(p.x, p.y, p.r)]; }, slot).then(v => check(v[0] && v[1] <= 60 && v[2] > 0 && v[2] <= 1.5 && v[3], `${tag}：站在隊友旁邊，有無敵 ${v.join()}`));
async function rejoin(pg) { await pg.click('#joinBtn'); return till(() => inGame(pg)); }

const host = await open('阿守'); let A = await open('阿影'), C = await open('阿劍');
await host.click('#hostBtn'); await be(host, 'guard'); let code = ''; await till(async () => (code = await host.evaluate(() => (Net.peer && Net.peer.open ? Net.code : ''))));
for (const [pg, ch, n] of [[A, 'blade', 2], [C, 'great', 3]]) { await pg.type('#code', code); await pg.click('#joinBtn'); await till(() => host.evaluate(n => Lobby.list.length === n, n)); await till(() => pg.evaluate(() => !!Run.hut)); await be(pg, ch); await wait(300); }
await host.evaluate(() => App.startHost()); await wait(900); await pickFirst(host); await wait(400);
const toFight = () => host.evaluate(() => { const r = Run.rooms.find(x => x.kind === 'fight' && !x.cleared); for (const q of W.players) if (!q.gone) enterRoom(q, r.id, null); W.stepOn = true; W.stepT = -1e9; W.enemies = []; W.pending = []; r.step = 0; });
await toFight(); await host.evaluate(() => { Run.gold[2] = 77; Run.potions[2] = 1; gainRelic(2, 'plate' in RELICS ? 'plate' : RELIC_IDS.find(r => !RELICS[r].lock)); Run.souls += 9; Object.assign(playerBySlot(2), { hp: 37, ult: 2 }); Run.changed(); }); await wait(500);

// 1. 打架中重整
const soul0 = await A.evaluate(() => Save.d.souls), was = JSON.parse(await see(host)); check(soul0 >= 9, '重整前魂已經存了 ' + soul0);
await A.reload(); await wait(400); await A.click('#title'); await wait(150); check(await A.evaluate(() => document.getElementById('code').value) === code, '重整後房號先填好'); await A.screenshot({ path: path.join(OUT, 'back_房號.png') });
check(await rejoin(A), '打架中重整：接回那一局'); await by(2, '打架中重整'); check(await host.evaluate(() => MateLine.list.some(q => q.slot === 2 && q.k === 'back')), '隊友看到「回來了」'); await host.screenshot({ path: path.join(OUT, 'back_回來了.png') }); await A.screenshot({ path: path.join(OUT, 'back_自己.png') });
await same('打架中重整'); const now = JSON.parse(await see(A)), me = L => L[0].find(p => p[0] === 2).slice(1, 6).join(); check(me(now) === me(was) && now[2][2] === 77 && now[5][2] === 1 && now[3][2].length === was[3][2].length && now[0][1][8] === 2, `角色、血、金幣、藥水、遺物、大招照斷線那時候 ${me(now)}`);
check(await A.evaluate(() => Save.d.souls) === soul0, '魂沒有再領一次'); await host.evaluate(() => { Run.souls += 3; Run.changed(); }); await wait(300); check(await A.evaluate(() => Save.d.souls) === soul0 + 3, '回來以後新打到的魂照領');

// 2. 回來後能出招
await host.evaluate(() => { W.enemies = []; const c = roomMid(fightRoom()), e = spawnEnemy('mite', c.x + 30, c.y); Object.assign(e, { hp: 3000, maxhp: 3000, spawnT: 0, id: 702 }); ENEMIES.mite.speed = 0; ENEMIES.mite.dmg = 0; });
await A.evaluate(() => { RoomUI.close(); const c = roomMid(myRoom()); Object.assign(playerBySlot(2), { x: c.x - 30, y: c.y }); }); await wait(500);
const sc = await A.evaluate(() => { const c = roomMid(myRoom()); return R.toScreen(c.x + 30, c.y); }); await A.mouse.move(sc.x, sc.y); await A.mouse.down(); await wait(1500); await A.mouse.up(); await wait(400);
const hp = await host.evaluate(() => (enemyById(702) || {}).hp); check(hp > 0 && hp < 3000, '回來後打得到怪，剩 ' + Math.round(hp));

// 3. 不到 1 秒就回來：舊的那頁還開著、還連著，同一台電腦再開一頁加入 → 換掉舊的
{ const old = A; A = await tab(old.browserContext(), '阿影'); check(!(await gone(2)), '舊連線還在'); check(await rejoin(A), '舊連線還沒斷就回來：接得回'); await old.close(); await wait(1500); check(!(await gone(2)), '舊的之後才關，沒有又被標成斷線'); await same('舊連線還沒斷就回來'); }

// 4. 倒地時重整：回來還是倒地，要人救
await host.evaluate(() => { W.enemies = []; for (const q of W.players) q.inv = 0; const p = playerBySlot(2); p.down = true; p.hp = 0; for (const q of W.players) if (q !== p) q.x = roomMid(myRoom()).x + 300; }); await C.evaluate(() => { playerBySlot(3).x = roomMid(myRoom()).x + 300; });
await A.reload(); await wait(400); await A.click('#title'); await wait(150); check(await rejoin(A) && await host.evaluate(() => { const p = playerBySlot(2); return p.down && !p.gone; }) && await A.evaluate(() => playerBySlot(2).down), '倒地時重整：回來還是倒地'); check(await till(() => host.evaluate(() => !playerBySlot(2).down), 8), '隊友在旁邊救得起來'); await wait(300); await same('倒地時重整');

// 5. 自己按離開，隊友換了房間再回來；沒有位子碼、亂寫位子碼的進不來；不在時的獎勵留著
await A.evaluate(() => { RoomUI.close(); GameMenu.open(); }); await A.click('#pause [data-go="menu"]'); check(await till(() => gone(2), 4), '自己離開'); const n0 = await host.evaluate(() => { addLevelOffer(2); Run.changed(); return Run.offers[2].length; });
const D = await open('路人'); for (const key of ['', 'abc123']) { await D.evaluate(([c, k]) => { if (k) Seat.take(c, k); document.getElementById('code').value = c; document.getElementById('joinBtn').click(); }, [code, key]); await till(async () => /開始/.test(await msg(D)), 10); check(await msg(D) === '這局已經開始，等他們回小屋再加入' && await gone(2) && await host.evaluate(() => Net.peers.length === 1), `陌生人${key ? '亂寫位子碼' : '沒有位子碼'}：進不來`); await D.evaluate(() => { document.getElementById('menuMsg').textContent = ''; }); }
await host.evaluate(() => { const r = Run.rooms.find(x => x.kind === 'chest') || Run.rooms.find(x => x.id !== W.room); W.room = null; for (const q of W.players) if (!q.gone) enterRoom(q, r.id, null); }); await wait(500);
check(await rejoin(A), '離開後再回來'); await by(2, '隊友換了房間'); await same('隊友換了房間'); check(await A.evaluate(() => Run.offers[2].length) === n0, '不在時的升級獎勵留著 ' + n0);
await A.evaluate(() => { Net.send({ t: 'rop', op: { k: 'pick', n: 0, c: 0 } }); }); await wait(400); const n1 = await host.evaluate(() => Run.offers[2].length); check(n1 === n0 - 1, `回來後選得了獎勵 ${n0}→${n1}`);

// 6. 斷線後隊友換了層再回來；買東西
await A.reload(); await till(() => gone(2), 15); await host.evaluate(() => startFloor(1)); await wait(500); await A.click('#title'); await wait(150); check(await rejoin(A) && await A.evaluate(() => Run.floor) === 1, '隊友換了層再回來：在第 2 層'); await by(2, '換了層'); await same('換了層');
await host.evaluate(() => { const r = Run.rooms.find(x => x.kind === 'shop') || Object.assign(Run.rooms.find(x => x.id && !ROOM_KINDS[x.kind].fight), { kind: 'shop' }); Run.offers[2] = []; Run.gold[2] = 60; Run.potions[2] = 0; for (const q of W.players) enterRoom(q, r.id, null); }); await wait(500);
await A.evaluate(() => { const S = Run.shops[playerBySlot(2).room], c = roomMid(myRoom()); Object.assign(playerBySlot(2), { x: c.x, y: c.y + 60 }); setTimeout(() => runOpMine(S), 300); function runOpMine(S) { RoomUI.open('shop'); const b = document.querySelector('#panel [data-ware]'); if (b) b.click(); } }); await wait(900);
check(await till(() => host.evaluate(() => Run.gold[2] === 40 && Run.potions[2] === 1), 3), '回來後買得了東西 ' + await host.evaluate(() => [Run.gold[2], Run.potions[2]].join())); await same('買完');

// 7. 自己的網路斷了（底下的連線直接斷，沒有說再見）：跳「連線斷了」，按「重新連線」接回原本的角色
{ const me0 = JSON.parse(await see(host))[0].find(p => p[0] === 2).join(); await A.evaluate(() => { RoomUI.close(); Net.conn.peerConnection.close(); }); const box = () => A.evaluate(() => (HostGone.on ? document.getElementById('hostGone').innerText.replace(/\s+/g, ' ') : '')); check(await till(async () => /連線斷了.*回選單.*重新連線/.test(await box()), 14), '自己斷網：' + await box()); await A.screenshot({ path: path.join(OUT, 'back_連線斷了.png') });
  await A.click('#hostGone button.main'); await wait(60); await A.screenshot({ path: path.join(OUT, 'back_連線中.png') }); check(await till(async () => (await inGame(A)) && !(await A.evaluate(() => HostGone.on))), '按「重新連線」：接回那一局，框收掉'); await same('重新連線'); const me1 = JSON.parse(await see(host))[0].find(p => p[0] === 2).join(); check(me0 === me1 && await A.evaluate(() => Net.mySlot === 2), '還是原本的角色 ' + me1); const t = await A.evaluate(() => W.t); await wait(500); check(await A.evaluate(t => W.t > t, t), '接回來以後世界繼續走'); }

// 8. 這局結束回小屋：位子碼作廢，照一般加入
await A.reload(); await till(() => gone(2), 15); await host.evaluate(() => { RoomUI.close(); report(playerBySlot(1), { k: 'quit' }); }); await wait(2500); await host.click('#again'); await wait(600); check(await host.evaluate(() => !!Run.hut && Object.keys(Net.seats).length === 0), '回小屋：位子碼作廢'); await A.click('#title'); await wait(150); await A.click('#joinBtn'); check(await till(() => A.evaluate(() => !!Run.hut)) && await till(() => host.evaluate(() => W.players.length === 3)), '回小屋以後照一般加入，三個人');

check(!errors.length, errors.length ? '頁面錯誤：' + errors.slice(0, 5).join('\n') : '沒有頁面錯誤');
console.log(fails.length ? `沒過 ${fails.length} 項` : '全部通過'); await browser.close(); process.exit(fails.length ? 1 : 0);
