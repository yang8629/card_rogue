// 王的力量（tests/out/power_*.png）：真的按鍵。小屋選（帶著、沒打倒）、四種開著、這層用過了的圓鈕
//   node power_shot.mjs
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { pickFirst } from './first.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), errs = [], fails = [];
const check = (ok, what) => { console.log((ok ? '✓ ' : '✗ ') + what); if (!ok) fails.push(what); };
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'] }), p = await b.newPage();
p.on('pageerror', e => errs.push(e.stack || String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.setViewport({ width: 1440, height: 900 }); await p.goto(pathToFileURL(path.join(here, '..', 'index.html')).href); await wait(500);
const shot = n => p.screenshot({ path: path.join(OUT, `power_${n}.png`) }), ev = (f, ...a) => p.evaluate(f, ...a), tip = () => ev(() => document.getElementById('hutTip').innerText.replace(/\s+/g, ' '));
const stand = id => ev(id => { const t = hutThings().find(t => t.k === 'power' && t.id === id), q = inRoom(Run.rooms[0], t.x, t.y + 15), me = playerBySlot(1); me.x = q.x; me.y = q.y; }, id).then(() => wait(200)), key = async k => { await p.keyboard.down(k); await wait(60); await p.keyboard.up(k); await wait(200); };
await p.click('#title'); await wait(100);
await ev(() => { Save.d = Save.clean({ v: 1, xp: { blade: 600 }, souls: 100, beat: { mother: 5, queen: 1, worm: 12, golem: 4 } }); Save.put(); for (const h of HINTS) Hint.seen.add(h.id); }); await p.click('#solo'); await wait(400);
await stand('mother'); check(/蟲母的力量/.test(await tip()) && /6 秒/.test(await tip()), '牌子下面：' + await tip()); await key('e'); check(await ev(() => Save.d.power === 'mother' && metaOf(1).pow === 'mother' && metaOf(1).powLv === 2 && !!Run.hut), '按 E 帶著（馬上報給房主），站在牌子下面不會出發'); await shot('小屋_帶著');
await stand('king'); check(/打倒墓王一次就能帶/.test(await tip()), '沒打倒：' + await tip()); await key('e'); check(await ev(() => Save.d.power === 'mother'), '沒打倒的按 E 沒反應'); await shot('小屋_沒打倒');
for (const id of ['queen', 'worm', 'golem', 'king', 'priest']) { await stand(id); await wait(1200); check(await ev(() => !!Run.hut && !(W.hutT > 0)), `站在${id}牌子下面 1.2 秒，沒有開始倒數`); }
await stand('worm'); await key('e'); await key('e'); check(await ev(() => Save.d.power === ''), '再按一次掛回去'); await stand('mother'); await key('e');
await ev(() => App.startHost()); await wait(1200); await pickFirst(p); await wait(300); check(await ev(() => powOf(playerBySlot(1)) === 'mother'), '出門：帶著蟲母的力量'); await key('f'); check(await ev(() => !W.pow && !W.powUsed), '起點房間按 F 沒用、不會浪費');
await ev(() => {
  const r = Run.rooms.find(x => x.kind === 'boss'), me = playerBySlot(1); Run.boss = 'mother'; enterRoom(me, r.id, null); r.step = ROOM_FLOW.boss.indexOf('boss'); W.stepOn = true; spawnBoss('mother'); W.pending = []; const c = roomMid(r);
  window.scene = (k, lv) => { const B = W.boss; W.pow = null; W.powUsed = 0; Object.assign(metaOf(1), { pow: k, powLv: lv }); Object.assign(B, { x: c.x + 60, y: c.y - 90, hp: B.maxhp * 0.45, cd: 99, m: null, stun: 0 }); Object.assign(me, { x: c.x - 90, y: c.y + 20, hp: me.maxhp, inv: 99, dashCd: 0 }); W.enemies = []; for (const [x, y] of [[-260, 60], [-180, 150], [120, 130]]) Object.assign(spawnEnemy('mite', c.x + x, c.y + y), { spawnT: 0, hp: 900, maxhp: 900, dmg: 0 }); R.cam = null; };
});
for (const [k, n] of [['mother', '蟲母'], ['queen', '蛛后'], ['worm', '巨蟲'], ['king', '墓王'], ['golem', '巨像'], ['priest', '祭司']]) {
  await ev((k) => scene(k, 1), k); await wait(150); await p.keyboard.press('f'); await wait(250); check(await ev(k => W.pow && W.pow.k === k && W.powUsed === 1 && PowerFx.casts.length === 1, k), `按 F：${n}開了`); await shot(`${n}_按下去`);
  await wait(900); if (k === 'golem') { await p.keyboard.down('d'); await p.mouse.down(); await wait(250); } if (k === 'worm') { await p.keyboard.down('a'); await p.keyboard.press(' '); await wait(180); } if (k === 'mother') await ev(() => { const q = playerBySlot(1); q.inv = q.dInv = 0; hurtPlayer(q, 10, W.boss); }); await wait(60); await shot(`${n}_開著`); await p.keyboard.up('a');
}
await wait(300); await ev(() => { W.pow.t = 0.2; }); await wait(600); check(await ev(() => !W.pow && W.powUsed === 1), '時間到'); await shot('這層用過了'); await p.keyboard.press('f'); await wait(150); check(await ev(() => !W.pow), '用過了按 F 沒反應');
await b.close(); if (errs.length) console.log([...new Set(errs)].slice(0, 4).join('\n').slice(0, 1200)); console.log(fails.length || errs.length ? '沒過' : '全部通過'); process.exit(fails.length || errs.length ? 1 : 0);
