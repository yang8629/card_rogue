// 地圖上的東西、一般招式的特效截圖（tests/out/room_*.png、fxn_*.png）和多人一起打的效能（畫面規範「房間裡其他的東西」「特效」）
//   node room_shot.mjs [room,fx,perf]；GAME=資料夾 可以拍、量別的版本（跟舊版比）
//   perf：4 個人連打、20 隻怪、圈和電和碎片一直出，量畫一幀花幾毫秒（只算 JS）
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const want = (process.argv[2] || 'room,fx,perf').split(','), wait = ms => new Promise(r => setTimeout(r, ms)), errors = [], tag = process.env.GAME ? '舊_' : '';
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'], defaultViewport: { width: 1440, height: 900, deviceScaleFactor: 1 } });
const open = async ch => {
  const p = await browser.newPage(); p.on('pageerror', e => errors.push(String(e.stack || e))); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await p.goto(pathToFileURL(path.join(process.env.GAME || path.join(here, '..'), 'index.html')).href); await wait(700);
  for (const s of ['#title', '#solo', `[data-char="${ch}"]`, '#go']) { await p.evaluate(s => document.querySelector(s).click(), s); await wait(300); }
  await wait(800);
  await p.evaluate(() => {
    window.frame = () => {}; let T = App.last; window.realNow = performance.now.bind(performance); performance.now = () => T;
    window.step = (n = 1) => { for (let i = 0; i < n; i++) { T += 1000 / 60; pump(T, true); } }; window.tick = () => { T += 1000 / 60; };
    window.me = playerBySlot(1); me.hp = me.maxhp = 1e6; me.inv = 1e9;
    window.go = (r, x, y) => { enterRoom(me, r.id, null); const o = roomOrg(r); me.x = o.x + x; me.y = o.y + y; me.vx = me.vy = 0; r.seen = r.known = true; R.cam = null; };
    // 以人為中心切一塊
    window.cut = (w, h, ox = 0, oy = 0) => { const c = document.getElementById('cv'), k = c.width / R.w, s = R.toScreen(me.x + ox, me.y + oy), q = document.createElement('canvas'); q.width = w; q.height = h; q.getContext('2d').drawImage(c, (s.x - w / 2) * k, (s.y - h / 2) * k, w * k, h * k, 0, 0, w, h); return q; };
    window.sheet = (L, cols) => { const w = L[0].width, h = L[0].height, q = document.createElement('canvas'); q.width = w * cols; q.height = h * Math.ceil(L.length / cols); L.forEach((c, i) => q.getContext('2d').drawImage(c, i % cols * w, Math.floor(i / cols) * h)); return q.toDataURL('image/png'); };
    window.foe = (type, x, y, o) => Object.assign(spawnEnemy(type, me.x + x, me.y + y), { x: me.x + x, y: me.y + y, hp: 1e6, maxhp: 1e6, spawnT: 0, stun: 99 }, o);
  });
  return p;
};
const save = (name, url) => fs.writeFileSync(path.join(OUT, tag + name + '.png'), Buffer.from(url.split(',')[1], 'base64'));

if (want.includes('room')) {
  const p = await open('guard');
  save('room_all', await p.evaluate(() => {
    const L = [], base = Run.rooms.find(r => r.kind === 'fight'), kind0 = base.kind; W.pending = []; W.enemies = [];
    for (const k of ['rest', 'chest', 'shop', 'cell']) { const r = Run.rooms.find(x => x.kind === k) || base; if (r === base) base.kind = k; go(r, A.w / 2 - 90, A.h / 2 + 60); Fx.banners = []; step(6); Fx.banners = []; step(1); L.push(cut(480, 380, 60, -60)); base.kind = kind0; }
    for (const k of ['rest', 'chest', 'cell']) { const r = Run.rooms.find(x => x.kind === k) || base; if (r === base) base.kind = k; go(r, A.w / 2 - 90, A.h / 2 + 60); r.used[1] = 1; Fx.banners = []; step(6); Fx.banners = []; step(1); L.push(cut(480, 380, 60, -60)); r.used[1] = 0; base.kind = kind0; }
    for (const z of ['relic', 'boost', 'card']) { const c = document.createElement('canvas'); c.width = 480; c.height = 380; const g = c.getContext('2d'); g.fillStyle = '#2b2520'; g.fillRect(0, 0, 480, 380); g.translate(240, 230); g.scale(2, 1.5); drawRoomObj(g, { prize: z, id: 0 }, 'relic', false, 0, 0); L.push(c); }
    const b = Run.rooms.find(r => r.kind === 'boss'); b.stairs = 1; go(b, A.w / 2 - 110, A.h / 2 + 60); Fx.banners = []; step(6); Fx.banners = []; step(1); L.push(cut(480, 380, 60, -60)); b.stairs = 0;
    const el = Run.rooms.find(r => r.kind === 'elite'), [fx, fy] = firesOf(el)[0]; go(el, fx + 60, fy + 50); W.enemies = []; W.pending = []; Fx.banners = []; step(20); L.push(cut(480, 380, 0, -30));
    return sheet(L, 4);
  })); await p.close();
  const p2 = await open('guard'); save('room_fight', await p2.evaluate(() => {   // 戰鬥房：坑、墓碑、凍住、埋住；升起來的柵欄（四個方向）
    const L = [];
    const r = Run.rooms.find(x => x.kind === 'fight'), o = roomOrg(r); go(r, A.w / 2, A.h / 2); step(120); W.enemies = []; W.pending = []; W.stepOn = true; W.stepT = -1e9; W.stones.push({ id: nid(), slot: 1, rm: r.id, r: 26, t: 0.5, life: 9, x: me.x + 70, y: me.y - 30 }); W.pits.push({ id: nid(), slot: 1, r: 44, t: 1, life: 9, x: me.x - 100, y: me.y + 20 });
    for (const [t, x, y, q] of [['mite', 90, 50, { frozen: 9 }], ['shield', 150, 10, { frozen: 9 }], ['mite', 0, 70, { buried: 9 }], ['shield', -60, -60, { buried: 9 }]]) foe(t, x, y, q); Fx.banners = []; step(3); L.push(cut(480, 380, 20, 0));
    for (const d of openDoors(r)) { const [dx, dy] = DIRS[d], dp = doorPos(r, d); me.x = dp.x - dx * 90; me.y = dp.y - dy * 90; R.cam = null; Fx.banners = []; step(30); L.push(cut(480, 380, dx * 70, dy * 70)); }
    return sheet(L, 3);
  })); await p2.close();
}
if (want.includes('fx')) {   // 每個角色基本牌、重擊、右鍵、怪打人：打中前後連續 6 格
  const L = {}; for (const ch of ['blade', 'great', 'alch', 'guard', 'gunner', 'medic', 'digger']) {
    const p = await open(ch); save(`fxn_${ch}`, await p.evaluate(async () => {
      const L = [], r = Run.rooms.find(x => x.kind === 'fight'); go(r, A.w / 2, A.h / 2); step(120); terrain().obs[r.id] = []; W.pending = []; const c = roomMid(r), C = CHARS[me.char];
      const ids = [C.basic, C.pool.find(i => (CARDS[i].tr || []).includes('heavy')), C.pool.find(i => CARDS[i].shape === 'circle'), C.pool.find(i => CARDS[i].shape === 'line' && i !== C.basic), C.pool.find(i => CARDS[i].shape === 'fly'), C.pool.find(i => CARDS[i].mode === 'hold')].filter((x, i, a) => x && a.indexOf(x) === i);
      for (const id of ids.concat('quake', 'rmb')) {
        Run.rows[1].left = [Object.assign(makeCard(id === 'quake' || id === 'rmb' ? C.basic : id), { e: [END_COLS[0], END_COLS[0]] })].concat(id === 'quake' ? [Object.assign(makeBoost('quake', 2), { e: [END_COLS[0], END_COLS[0]] })] : []); syncDeck(1); resetPile(me); W.enemies = []; W.lobs = []; W.zones = []; W.stones = []; Fx.reset();
        Object.assign(me, { x: c.x, y: c.y, act: null, later: [], lcd: 0, cd: 0, hitStop: 0, armor: 12, recast: null, vx: 0, vy: 0 }); R.cam = null; foe('mite', 70, 0); foe('mite', 100, 44); step(3);
        const n0 = L.length; let on = -1;
        for (let i = 0; i < 150 && L.length < n0 + 6; i++) { const s = R.toScreen(me.x + 100, me.y); Input.mx = s.x; Input.my = s.y; if (id === 'rmb') { if (!i) { me.aim = 0; me.aimX = me.x + 80; me.aimY = me.y; startRmb(me, me.x + 80, me.y); } } else Input.lmb = Input.down = i < 40 || !!(me.act && me.act.kind === 'hold'); if (id !== 'rmb' && !i) { me.aim = 0; me.aimX = me.x + 100; me.aimY = me.y; startCard(me); } step(); Fx.shake = 0; if (on < 0 && (Fx.anims.length || me.act)) on = 0; if (on >= 0 && on++ % (id === 'quake' ? 4 : (me.act && me.act.kind === 'hold') ? 9 : 4) === 0) L.push(cut(300, 230, 30, 0)); }
        while (L.length < n0 + 6) L.push(cut(300, 230, 30, 0)); Input.lmb = Input.down = false;
      }
      return sheet(L, 6);
    })); await p.close();
  }
}
if (want.includes('perf')) {
  const p = await open('blade'); const o = await p.evaluate(() => {
    const r = Run.rooms.find(x => x.kind === 'fight'); go(r, A.w / 2, A.h / 2); step(120); W.pending = []; W.stepOn = true; W.stepT = -1e9; const chs = ['blade', 'great', 'guard', 'gunner'];
    chs.forEach((ch, i) => { const s = i + 1; if (i) { const q = Object.assign({}, me, { slot: s, name: ch, char: ch, x: me.x + (i % 2 ? 90 : -60), y: me.y + (i > 1 ? 80 : -60) }); W.players.push(q); Run.chars[s] = ch; Run.rows[s] = JSON.parse(JSON.stringify(Run.rows[1])); } Run.rows[s].left = [0, 1].map(() => Object.assign(makeCard(CHARS[ch].basic), { e: [END_COLS[0], END_COLS[0]] })); syncDeck(s); });
    W.enemies = []; for (let i = 0; i < 20; i++) foe(i % 3 ? 'mite' : 'shield', Math.cos(i) * (60 + i * 8), Math.sin(i) * (60 + i * 8), i % 5 ? {} : { frozen: 9 }); W.zones.push({ id: nid(), slot: 1, r: 110, t: 0, life: 99, x: me.x, y: me.y });
    const T = []; let made = 0, used = 0;
    for (let i = 0; i < 420; i++) {
      if (i % 14 === 0) for (const q of W.players) { const c = Run.rows[q.slot].left[0]; Fx.anims.push({ s: q.slot, key: 'c' + c.u, a: i, x: q.x, y: q.y, t: 0, dir: i % 28 ? 1 : -1 }); }
      if (i % 10 === 0) { Fx.ring(me.x + i % 90, me.y, 8, 90, 0.35, STATUS_C.poison, 5); Fx.burst(me.x, me.y + i % 60, 14, '#ffffff', 260, 0.35, 4); Fx.bolts.push({ x0: me.x, y0: me.y, x1: me.x + 130, y1: me.y + 60, life: 0.2, max: 0.2, c: STATUS_C.shock }); Fx.arcs.push({ x: me.x + 100, y: me.y, a: 3, r: 90, arc: 2, life: 0.22, max: 0.22, c: '#ff4060' }); }
      tick(); W.t += 1 / 60; const t = realNow(); renderFight(1 / 60); R.ctx.getImageData(0, 0, 1, 1); if (i >= 60) T.push(realNow() - t); if (window.PXC || typeof PXC !== 'undefined') { made += PXC.made; used += PXC.used; }
    }
    const url = cut(900, 640).toDataURL('image/png'); T.sort((a, b) => a - b); return { avg: T.reduce((a, b) => a + b) / T.length, p95: T[Math.floor(T.length * 0.95)], max: T[T.length - 1], made: made / 420, used: used / 420, url };
  }); save('perf', o.url); console.log(`畫一幀：平均 ${o.avg.toFixed(1)} 毫秒、最慢的 5% ${o.p95.toFixed(1)}、最慢 ${o.max.toFixed(1)}；像素小圖一幀貼 ${o.used.toFixed(1)} 張、重算 ${o.made.toFixed(1)} 張`); await p.close();
}
await browser.close(); if (errors.length) console.log('✗ 頁面錯誤\n' + [...new Set(errors)].slice(0, 5).join('\n')); process.exit(errors.length ? 1 : 0);
