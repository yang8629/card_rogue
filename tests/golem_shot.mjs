// 拼骨巨像每招一張（tests/out/golem_*.png）：手的影子、掃、合掌、連拍、槌地、手卡住、碎一隻、垮掉
//   node golem_shot.mjs
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { pickFirst } from './first.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), errs = [], fails = [], check = (ok, what) => { console.log((ok ? '✓ ' : '✗ ') + what); if (!ok) fails.push(what); };
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'] }), p = await b.newPage();
p.on('pageerror', e => errs.push(e.stack || String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.setViewport({ width: 1440, height: 900 }); await p.goto(pathToFileURL(path.join(here, '..', 'index.html')).href); await wait(500);
const ev = (f, ...a) => p.evaluate(f, ...a), shot = n => p.screenshot({ path: path.join(OUT, `golem_${n}.png`) });
await p.click('#title'); await wait(100); await ev(() => { for (const h of HINTS) Hint.seen.add(h.id); App.startHost(); }); await wait(1000); await pickFirst(p); await wait(300);
await ev(() => { Run.floor = 1; Run.boss = 'golem'; const r = Run.rooms.find(x => x.kind === 'boss'), me = playerBySlot(1); enterRoom(me, r.id, null); r.step = ROOM_FLOW.boss.indexOf('boss'); W.stepOn = true; spawnBoss('golem'); W.pending = []; });
await wait(3600);
const go = (id, ph = 1) => ev((id, ph) => { const B = W.boss, me = playerBySlot(1), c = roomMid(fightRoom()); Object.assign(B, { x: c.x, y: c.y - 130, hp: B.maxhp * (ph > 1 ? 0.45 : 1), phase: ph, cd: 999, m: null, stun: 0 }); B.hands = handsNew(B); W.tele = []; W.eb = []; Object.assign(me, { x: c.x - 40, y: c.y + 110, inv: 99, hp: me.maxhp }); B.m = id ? Object.assign({ id }, BOSSES.golem.moves[id].start(B, me)) : null; R.cam = null; }, id, ph);
for (const [id, ph, ts] of [['slap', 1, [600, 550, 500]], ['sweep', 1, [700, 700]], ['clap', 1, [600, 700]], ['bones', 1, [900]], ['flurry', 2, [1000]], ['hammer', 2, [500, 800]]]) { await go(id, ph); let i = 0; for (const t of ts) { await wait(t); await shot(`${id}_${++i}`); } }
await ev(() => { W.boss.m = null; W.boss.cd = 999; for (const h of W.boss.hands) { h.st = 'stuck'; h.t = 0; } const h = W.boss.hands[0], me = playerBySlot(1); Object.assign(me, { x: h.x - 90, y: h.y + 10 }); hitEnemy(enemyById(h.id), W.boss.maxhp * 0.03, 1, { ignoreShield: 1 }); }); await wait(200); await shot('手的血條');
await ev(() => { const h = W.boss.hands[0]; hitEnemy(enemyById(h.id), W.boss.maxhp * 0.04, 1, { ignoreShield: 1 }); }); await wait(200); check(await ev(() => W.boss.hands[0].st === 'gone' && !(W.boss.stun > 0)), '碎一隻'); await shot('碎一隻');
await ev(() => { const h = W.boss.hands[1]; hitEnemy(enemyById(h.id), W.boss.maxhp * 0.08, 1, { ignoreShield: 1 }); }); await wait(500); check(await ev(() => W.boss.stun > 0), '兩隻都碎：垮掉'); await shot('垮掉');
await b.close(); check(!errs.length, '沒有頁面錯誤 ' + [...new Set(errs)].slice(0, 3).join('｜').slice(0, 900)); console.log(fails.length ? '沒過' : '全部通過'); process.exit(fails.length ? 1 : 0);
