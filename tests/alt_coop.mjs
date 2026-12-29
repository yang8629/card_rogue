// 角色 3／7／9 級的新打法、10 級大招，兩個 Chrome 分頁真的連線（要網路）：在小屋選好的送到房主、隊友出的招房主算得對、留在地上的兩邊都看得到
//   node alt_coop.mjs
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { pickFirst, be, depart } from './first.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), GAME = pathToFileURL(path.join(here, '..', 'index.html')).href;
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), fails = [], errors = [], check = (ok, what) => { console.log((ok ? '✓ ' : '✗ ') + what); if (!ok) fails.push(what); };
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
async function open(name) {
  const page = await (await browser.createBrowserContext()).newPage(); await page.setViewport({ width: 1280, height: 800 }); page.on('pageerror', e => errors.push(name + ': ' + (e.stack || e)));
  await page.goto(GAME); await wait(500); await page.click('#title'); await wait(100);
  await page.evaluate(n => { const el = document.getElementById('name'); el.value = n; el.dispatchEvent(new Event('input')); Save.d = Save.clean({ v: 1, tb: 2, xp: { guard: 720, gunner: 720, alch: 720 } }); Save.put(); }, name); return page;
}
const host = await open('騎'), mate = await open('俠'); await host.click('#hostBtn'); await be(host, 'guard');
let code = ''; for (let i = 0; i < 40 && !code; i++) { await wait(250); code = await host.evaluate(() => Net.peer && Net.peer.open ? Net.code : ''); }
await mate.type('#code', code); await mate.click('#joinBtn'); for (let i = 0; i < 60; i++) { await wait(250); if (await mate.evaluate(() => Net.mySlot > 1 && !!Run.hut)) break; }
await wait(500); await be(mate, 'gunner'); await wait(600);
// 進小屋之後才選：名單要跟著更新
for (const [pg, c] of [[host, 'guard'], [mate, 'gunner']]) await pg.evaluate(c => { HutUI.pick = c; for (const k of ALT_KINDS) HutUI.alt(k, 1); }, c); await wait(900);
await depart(host); await wait(1500); await pickFirst(host); await wait(300); await pickFirst(mate); await wait(800);
for (const [pg, n] of [[host, '房主'], [mate, '隊友']]) check(await pg.evaluate(() => [1, 2].every(s => metaOf(s).lv === 10 && ALT_KINDS.every(k => metaOf(s).alt[k]))), n + '那台：兩個人都是 10 級、三種新打法都選了');
const d = await host.evaluate(() => openDoors(myRoom()).find(d => Run.rooms[myRoom().doors[d]].kind === 'fight'));
for (const pg of [host, mate]) await pg.evaluate(d => { const p = playerBySlot(Net.mySlot), q = doorEnd(myRoom(), d); p.x = q.x; p.y = q.y; }, d); await wait(1500);
await host.evaluate(() => { const r = fightRoom(); r.step = ROOM_FLOW[r.kind].indexOf('intro'); W.stepOn = true; W.stepT = -1e9; W.enemies = []; W.pending = []; ENEMIES.mite.speed = 0; ENEMIES.mite.dmg = 0; const c = roomMid(r); window.F = Object.assign(spawnEnemy('mite', c.x + 90, c.y), { spawnT: 0, hp: 9000, maxhp: 9000, stun: 999, cd: 999 }); for (const p of W.players) p.inv = 0; });
for (const [pg, dx] of [[host, -70], [mate, -40]]) await pg.evaluate(dx => { const c = roomMid(myRoom()); Object.assign(playerBySlot(Net.mySlot), { x: c.x + dx, y: c.y }); }, dx);
// ---------- 隊友：盜墓遊俠 ----------
const F = () => host.evaluate(() => Math.round((F.maxhp - F.hp) * 10) / 10), put = (pg, dx, dy = 0) => pg.evaluate((dx, dy) => { const c = roomMid(myRoom()); Object.assign(playerBySlot(Net.mySlot), { x: c.x + dx, y: c.y + dy, act: null, dashCd: 0 }); }, dx, dy);
const foeAt = dx => host.evaluate(dx => { const c = roomMid(fightRoom()); Object.assign(F, { x: c.x + dx, y: c.y, hp: 9000, chill: 0, poison: 0, weak: 0, vuln: 0, kx: 0, ky: 0, stun: 999 }); }, dx);
const aimF = async (dx = 0) => { const q = await mate.evaluate(dx => { const e = W.enemies[0], c = R.toScreen(e.x + dx, e.y); return [c.x, c.y]; }, dx); await mate.mouse.move(q[0], q[1]); };
const dash = async (pg, key) => { await pg.keyboard.down(key); await wait(60); await pg.keyboard.press('Space'); await wait(220); await pg.keyboard.up(key); };
await put(host, -300, 200); await foeAt(-60); await put(mate, 0); await wait(300); await dash(mate, 'd'); await wait(700);
{ const l = await F(), st = await host.evaluate(() => W.stats[2].alt && W.stats[2].alt.dash); check(l > 0 && st > 0, `回射：隊友往右衝，後面的怪被射到（房主算 ${l}）`); }
// 站定：不動 0.6 秒再射 ×1.5（跟剛動過就射的比）
for (const pg of [host, mate]) await pg.evaluate(() => { Run.rows[2].left = [Object.assign(makeCard('shot'), { u: 900 })]; syncDeck(2); playerBySlot(2).pile = []; });
await foeAt(200); await put(mate, 0); await wait(400);
const shot = async still => { await foeAt(200); await mate.keyboard.down('w'); await wait(80); await mate.keyboard.up('w'); await wait(still ? 900 : 60); await aimF(); await wait(60); const v = await F(); await mate.mouse.down(); await wait(80); await mate.mouse.up(); await wait(700); return await F() - v; };
await host.evaluate(() => { window.SEEN = []; const o = W.onFx; W.onFx = e => { if (e.k === 'altshot') SEEN.push(e.s); return o && o(e); }; });
{ const a = await shot(0), n0 = await host.evaluate(() => SEEN.length), b = await shot(1); check(n0 === 0 && await host.evaluate(() => SEEN.length === 1 && SEEN[0] === 2), '站定：隊友滿了那一箭，房主那邊也演（只演一次）'); check(a > 0 && Math.abs(b / a - 1.5) < 0.08, `站定：剛走過 ${a}、站了 0.6 秒 ${b}`); }
// 箭雨 10 級：跟著隊友的滑鼠走
await foeAt(150); await wait(200); await host.evaluate(() => { Object.assign(playerBySlot(2), { ult: 99, ultX: 100 }); playerBySlot(2).ult = CHARS.gunner.ult.need; }); await wait(400); await aimF(); await wait(100); await mate.keyboard.press('r'); await wait(700);
{ const a = await host.evaluate(() => playerBySlot(2).rain && playerBySlot(2).rain.x), m = await mate.evaluate(() => !!playerBySlot(2).rain); await aimF(300); await wait(900); const b = await host.evaluate(() => playerBySlot(2).rain && playerBySlot(2).rain.x); check(a && b && b - a > 80 && b - a < 260, `箭雨：房主那邊跟著隊友的滑鼠走（${Math.round(b - a)}）`); check(m, '箭雨：隊友那台也看得到在哪'); await wait(2500); check(await host.evaluate(() => !playerBySlot(2).rain) && await mate.evaluate(() => !playerBySlot(2).rain), '箭雨：下完兩邊都收掉'); }
// ---------- 房主：守墓騎士 ----------
await foeAt(600); await put(host, 0); await wait(200); await dash(host, 'd'); await wait(300);
{ const q = await mate.evaluate(() => W.marks.map(m => [m.k, m.slot, Math.round(m.x), Math.round(m.y1 - m.y)]).join()), h = await host.evaluate(() => W.marks.map(m => [m.k, m.slot, Math.round(m.x), Math.round(m.y1 - m.y)]).join()); check(/^shield,1/.test(q) && q === h, '立盾：兩台看到的一樣 ' + q); await wait(2200); check(await mate.evaluate(() => !W.marks.length), '立盾：時間到兩邊都不見'); }
{ const q = await host.evaluate(() => { const p = playerBySlot(1); p.inv = p.dInv = 0; p.armor = 50; p.grudge = 0; hurtPlayer(p, 20, F); return p.grudge; }); await wait(300); const m = await mate.evaluate(() => playerBySlot(1).grudge); check(q > 0 && Math.abs(m - q) <= 1, `記恨：存了 ${q}，隊友那台看到 ${m}`); }
// ---------- 隊友換成祕術師：毒路 ----------
for (const pg of [host, mate]) await pg.evaluate(() => { playerBySlot(2).char = 'alch'; }); await put(host, -300, 200); await foeAt(60); await put(mate, 0); await wait(300); await dash(mate, 'd'); await wait(300);
{ const h = await host.evaluate(() => W.marks.filter(m => m.k === 'tox' && m.slot === 2).length), m = await mate.evaluate(() => W.marks.filter(m => m.k === 'tox').length); await wait(900); const p = await host.evaluate(() => F.poison); check(h === 1 && m === 1 && p >= 2, `毒路：兩邊都看得到隊友留的毒，怪中毒 ${p} 層`); }
check(!errors.length, '沒有頁面錯誤 ' + errors.slice(0, 3).join('｜')); await browser.close(); console.log(fails.length ? '沒過 ' + fails.length : '全部通過'); process.exit(fails.length ? 1 : 0);
