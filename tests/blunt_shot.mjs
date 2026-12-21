// 鈍器特效截圖（tests/out/blunt_*.png，每組拼成一張）：真的 Chrome 開單人、走進戰鬥房，用真的按滑鼠出招；
//   畫面改成自己一幀一幀推（pump，每幀 1/60 秒），走到要的那一刻才截，每次都截在同一刻
//   blunt_揮擊（盾、杖、鏟的扇形、一圈、圓圈、直線，短刀對照）　blunt_打中（一般、重擊、爆擊、被盾擋、隊友打的）　blunt_裂地（強化每種形狀、非鈍器角色、跳劈、衝撞撞牆）
//   blunt_掄擊（鏟上有怪）　blunt_王蓄力（真的蟲母朝左朝右）　blunt_中毒（屍蟲、精英）　blunt_光邊（爆擊、裂地、碎冰、死亡的光有沒有被切成直線）
//   印每格當下畫了什麼、有沒有沒截到的、頁面錯誤
//   node blunt_shot.mjs [組名,…]
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const GAME = pathToFileURL(path.join(here, '..', 'index.html')).href;
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms));
const only = process.argv[2] ? process.argv[2].split(',') : null;
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'], defaultViewport: { width: 1200, height: 800, deviceScaleFactor: 2 } });
const cells = {}, bad = [], errors = [];

async function open(ch) {
  const p = await (await browser.createBrowserContext()).newPage(); p.on('pageerror', e => errors.push(`${ch}：${e}`));
  await p.goto(GAME); await wait(700);
  const click = s => p.evaluate(s => document.querySelector(s).click(), s);
  await click('#title'); await wait(200); await click('#solo'); await wait(200); await click(`[data-char="${ch}"]`); await wait(200); await click('#go'); await wait(800);
  await p.evaluate(() => {
    window.frame = () => {}; let T = App.last;   // 停掉自動跑，改用 step 推
    window.step = (n = 1) => { for (let i = 0; i < n; i++) { T += 1000 / 60; Fx.shake = 0; pump(T, true); } };
    const spy = window.__pfx = {}, add = PFX.add; PFX.add = function (k, x, y, o = {}) { const n = k + (o.mate ? '(隊友)' : ''); spy[n] = (spy[n] || 0) + 1; return add.call(this, k, x, y, o); };
    window.drawNextCards = window.fenceItems = window.drawObstacle = window.drawHud = () => {};
    const go = kind => { const r = Run.rooms.find(x => x.kind === kind); enterRoom(playerBySlot(1), r.id, null); playerBySlot(1).inv = 999; step(200); return r; };
    // 戰鬥房中間、一隻定住的骷髏盾兵（背對自己＝打得到），其他怪藏遠
    window.setup = () => {
      const r = go('fight'), me = playerBySlot(1), c = roomMid(r); terrain().obs[r.id] = []; me.x = c.x; me.y = c.y; R.cam = null; W.pending = []; W.stepOn = true;
      window.spot = { x: c.x, y: c.y }; return !!W.enemies.length;
    };
    window.setupBoss = () => { const r = go('boss'), me = playerBySlot(1), c = roomMid(r); terrain().obs[r.id] = []; W.enemies = []; W.tele = []; me.x = c.x; me.y = c.y; R.cam = null; };
    // 擺好：排 rows、怪放在右邊 d 遠、面向自己＝擋得住（block）
    window.put = o => {
      const me = playerBySlot(1); PFX.reset(); Fx.reset(); W.enemies = []; W.lobs = []; W.stones = []; W.zones = []; W.orbs = []; W.tele = []; W.eb = []; me.armor = 0; me.recast = null; me.act = null; me.later = []; me.cd = 0; me.hold = null; me.held = null; me.x = spot.x; me.y = spot.y; me.vx = me.vy = 0; me.hitStop = 0; me.inv = 0; me.p0 = 0;
      Run.rows[1].left = o.left.map(([id, e, lv]) => (lv ? makeBoost(id, lv, [...e]) : Object.assign(makeCard(id), { e: [...e] }))); syncDeck(1); if (o.right) Run.rows[1].right = o.right.map(([id, e, lv]) => makeBoost(id, lv, [...e]));
      const e = window.__e = spawnEnemy(o.type || 'shield', me.x + (o.d || 62), me.y + (o.dy || 0)); Object.assign(e, { hp: 1e5, maxhp: 1e5, spawnT: 0, stun: o.block || o.gap === 0 ? 0 : 99, a: o.block ? Math.PI : 0 });
      ENEMIES[e.type].speed = 0; ENEMIES[e.type].dmg = 0; e.st = 'move'; R.cam = null; e.critUsed = null; step(2); return true;
    };
    window.aim = (x, y) => { const s = R.toScreen(x, y); Input.mx = s.x; Input.my = s.y; };
    // 按住左鍵推到 until() 成立（最多 n 幀）；回傳過了幾幀，-1＝沒等到
    window.until = (f, n = 240, hold = true) => { for (let i = 0; i < n; i++) { if (f()) return i; Input.lmb = hold; if (hold) Input.lmbQ = true; const m = window.__e; if (window.__freeze && m && !m.held) { m.x = window.__freeze.x; m.y = window.__freeze.y; m.kx = m.ky = 0; m.a = window.__freeze.a; } step(1); } return -1; };
    window.mainAnim = () => Fx.anims.filter(a => a.s === 1 && !a.part).pop();
  });
  return p;
}
// 截以 (x, y) 為中心、寬 w（世界單位）的那塊，收進 group
let seq = 0;
async function cell(p, group, label, w, opt = {}) {
  const r = await p.evaluate((w, o) => { const c = o.boss ? W.boss : o.at || playerBySlot(1), s = R.toScreen(c.x + (o.dx || 0), c.y), k = R.Z, h = w * 0.76; return { clip: { x: s.x - w / 2 * k, y: s.y - (o.up || 0.6) * h * k, width: w * k, height: h * k }, has: PFX.list.map(q => q.kind).join('、') + (Fx.waves.length ? `＋波 ${Fx.waves.length}` : '') + (Fx.anims.length ? `＋招 ${Fx.anims.length}` : '') }; }, w, opt);
  (cells[group] = cells[group] || []).push([label, await p.screenshot({ clip: r.clip, encoding: 'base64', captureBeyondViewport: false }), Object.keys(JOBS).indexOf(p.ch) * 1000 + seq++]);
  console.log(`${group}｜${label}：${r.has || '沒有特效'}`);
}
// 一張牌出一次，截揮到一半、打中、收尾
async function swing(p, group, label, o, w, times) {
  await p.evaluate(o => { put(o); window.__freeze = { x: __e.x, y: __e.y, a: o.block ? Math.PI : 0 }; aim(__e.x, __e.y); }, o);
  for (const [name, f] of times) {
    const n = await p.evaluate(f => until(new Function(`const a = mainAnim(), d = a && moveDef(playerBySlot(1), a.key); return ${f};`)), f);
    if (n < 0) bad.push(`${group}｜${label} ${name}`);
    if (group === '揮擊' || o.clean) await p.evaluate(() => { Fx.nums = []; App.clock.acc = 0; renderFight(0); });   // 數字擋住要看的東西
    await cell(p, group, `${label} ${name}`, w, { dx: o.dx || 0 });
  }
  await p.evaluate(() => { Input.lmb = false; });
}
const HIT = [['揮到一半', 'a && a.t >= (d.hitAt + 0.03) * 0.3'], ['打中', 'a && a.t >= d.hitAt + 0.03'], ['收尾', 'a && a.t >= d.hitAt + 0.12']];
const QK = [['等炸', "Fx.anims.some(q => /\\.q/.test(q.key) && q.t > 0.25)"], ['炸 0.03', "Fx.anims.some(q => /\\.q/.test(q.key) && q.t >= CFG.BOOST.quakeT + 0.03)"], ['炸 0.12', "Fx.anims.some(q => /\\.q/.test(q.key) && q.t >= CFG.BOOST.quakeT + 0.12)"]];
const want = g => !only || only.includes(g);

const JOBS = {
  async guard(p) {
    if (want('揮擊')) { for (const [id, n, d, w] of [['bash', '盾擊', 60, 190], ['shove', '盾推・重擊', 50, 190], ['spinshield', '盾旋・一圈', 70, 260], ['rift', '裂碑・直線', 100, 300]]) await swing(p, '揮擊', n, { left: [[id, 'RR']], d, gap: 0, dx: id === 'rift' ? 90 : 25 }, w, HIT); }
    if (want('打中')) {
      await swing(p, '打中', '盾擊', { left: [['bash', 'RR']], d: 60, dx: 30, gap: 0, clean: 1 }, 170, [['0.03 秒', "PFX.list.some(q => q.kind === 'blunt' && q.fx.t > 0.02)"], ['0.1 秒', "PFX.list.some(q => q.kind === 'blunt' && q.fx.t > 0.1)"]]);
      await swing(p, '打中', '盾推重擊', { left: [['shove', 'RR']], d: 50, dx: 30, gap: 0, clean: 1 }, 170, [['0.03 秒', "PFX.list.some(q => q.kind === 'blunt' && q.fx.t > 0.02)"], ['0.1 秒', "PFX.list.some(q => q.kind === 'blunt' && q.fx.t > 0.1)"]]);
      await swing(p, '打中', '爆擊（怪暈著）', { left: [['bash', 'RR']], d: 60, dx: 30 }, 190, [['0.03 秒', "PFX.list.some(q => q.kind === 'crit' && q.fx.t > 0.03)"], ['0.12 秒', "PFX.list.some(q => q.kind === 'crit' && q.fx.t > 0.12)"]]);
      await swing(p, '打中', '被盾擋', { left: [['wall', 'RR']], d: 60, dx: 30, block: 1 }, 170, [['0.03 秒', 'Fx.parts.length > 0'], ['0.08 秒', 'a.t > d.hitAt + 0.08']]);
    }
    if (want('光邊')) {   // 光的下緣有沒有被緩衝切成直線
      await swing(p, '光邊', '爆擊', { left: [['bash', 'RR']], d: 60, dx: 60, clean: 1 }, 300, [['0.03 秒', "PFX.list.some(q => q.kind === 'crit' && q.fx.t > 0.03)"]]);
      await p.evaluate(() => { put({ left: [['bash', 'RR']], d: 60 }); __e.y -= 60; Fx.add({ k: 'quake', x: spot.x, y: spot.y, r: 140, rm: playerBySlot(1).room }); step(4); }); await cell(p, '光邊', '撞牆震一圈 0.07', 360, { up: 0.55 });
      await p.evaluate(() => { put({ left: [['bash', 'RR']], d: 60 }); Fx.add({ k: 'shatter', x: __e.x, y: __e.y, r: CFG.CARD.shatterR, rm: playerBySlot(1).room }); Fx.nums = []; step(2); }); await cell(p, '光邊', '碎冰剛碎', 300, { dx: 60 });
      await p.evaluate(() => step(4)); await cell(p, '光邊', '碎冰 0.1', 300, { dx: 60 });
      await p.evaluate(() => { put({ left: [['bash', 'RR']], d: 60 }); __e.y -= 90; Fx.add({ k: 'die', x: spot.x + 60, y: spot.y, rm: playerBySlot(1).room }); step(8); }); await cell(p, '光邊', '死亡 0.13', 220, { dx: 60 });
    }
    if (want('裂地')) {
      await p.evaluate(() => { put({ left: [['bash', 'RR']], d: 60 }); __e.y -= 60; Fx.add({ k: 'quake', x: spot.x, y: spot.y, r: 140, rm: playerBySlot(1).room }); step(4); }); await cell(p, '裂地', '撞牆震一圈 0.07', 330, { up: 0.55 });
      await p.evaluate(() => step(8)); await cell(p, '裂地', '撞牆震一圈 0.2', 330, { up: 0.55 });
      await p.evaluate(() => step(12)); await cell(p, '裂地', '撞牆震一圈 0.4', 330, { up: 0.55 });
    }
  },
  async medic(p) {
    if (want('揮擊')) for (const [id, n, d, w] of [['wrench', '杖擊', 60, 190], ['bigwrench', '重杖・重擊', 55, 190], ['scan', '聖光波・一圈', 70, 270], ['sanct', '聖域・圓圈', 80, 290]]) await swing(p, '揮擊', n, { left: [[id, 'RR']], d, gap: 0, dx: id === 'sanct' ? 60 : id === 'scan' ? 0 : 25 }, w, HIT);
    if (want('打中')) await swing(p, '打中', '重杖', { left: [['bigwrench', 'RR']], d: 55, dx: 30, gap: 0, clean: 1 }, 170, [['0.03 秒', "PFX.list.some(q => q.kind === 'blunt' && q.fx.t > 0.02)"]]);
    if (want('中毒')) for (const [type, n] of [['mite', '屍蟲'], ['butcher', '精英'], ['shield', '骷髏']]) { await p.evaluate(type => { put({ left: [['wrench', 'RR']], d: 80, type, gap: 0 }); __e.poison = 10; __e.poisonT = -99; step(80); }, type); await cell(p, '中毒', n, 190, { dx: 60, up: 0.75 }); }
  },
  async digger(p) {
    if (want('揮擊')) for (const [id, n, d, w] of [['dig', '鏟擊', 60, 190], ['spade', '重鏟・圓圈', 70, 220], ['trench', '掘溝・直線', 100, 300]]) await swing(p, '揮擊', n, { left: [[id, 'RR']], d, gap: 0, dx: id === 'trench' ? 90 : id === 'spade' ? 45 : 25 }, w, HIT);
    if (want('裂地')) { await swing(p, '裂地', '鏟擊＋裂地', { left: [['dig', 'RB'], ['quake', 'BR', 1]], d: 60, dx: 25 }, 210, QK); }
    if (want('掄擊')) {
      await p.evaluate(() => { put({ left: [['swing', 'RR']], d: 45, type: 'mite' }); window.__freeze = null; const o = spawnEnemy('charger', spot.x - 60, spot.y + 45); Object.assign(o, { hp: 1e5, maxhp: 1e5, spawnT: 0, stun: 99 }); aim(__e.x + 40, __e.y); Input.rmbQ = true; });
      const n = await p.evaluate(() => until(() => playerBySlot(1).hold, 90, false)); if (n < 0) bad.push('掄擊｜沒鏟到');
      await p.evaluate(() => step(20)); await cell(p, '掄擊', '鏟著怪', 270);
      for (const [name, f] of HIT) { const k = await p.evaluate(f => until(new Function(`const a = mainAnim(), d = a && moveDef(playerBySlot(1), a.key); return a && d.swung && ${f};`)), f); if (k < 0) { bad.push(`掄擊｜${name}`) } await cell(p, '掄擊', name, 270); }
      await p.evaluate(() => { Input.lmb = false; });
    }
  },
  async 'digger 王'(p) {
    if (want('王蓄力')) {
      if (!await p.evaluate(() => { setupBoss(); return W.boss && W.boss.kind === 'mother'; })) { bad.push('王蓄力｜王沒出來'); return; }
      for (const [dx, n] of [[-1, '朝左'], [1, '朝右']]) {
        const r = await p.evaluate(dx => {
          const me = playerBySlot(1), c = roomMid(myRoom()), b = W.boss; PFX.reset(); Fx.reset(); W.tele = []; W.enemies = []; b.m = null; b.x = c.x; b.y = c.y; me.x = c.x + dx * 150; me.y = c.y; me.hp = me.maxhp; me.inv = 999; R.cam = null; b.cd = 0;
          for (let i = 0; i < 900; i++) { step(1); if (b.m && b.m.st === 'wind' && Math.sign(Math.cos(b.a)) === dx) { const q = PFX.list.find(q => q.kind === 'charge'); if (q && q.fx.t > 0.3) return { kind: b.last, a: +b.a.toFixed(2), flip: q.fx.options.flip, t: +q.fx.t.toFixed(2), 光球離身體中線幾格: Math.round((q.fx.options.flip ? -1 : 1) * q.K.hand[0] - (q.fx.options.flip ? -q.hx : q.hx)) }; } if (!b.m && Math.hypot(b.x - me.x, b.y - me.y) < 100) b.x = me.x - dx * 150; }
          return null;
        }, dx);
        if (!r) bad.push(`王蓄力｜${n}`); console.log('王蓄力', n, r); await cell(p, '王蓄力', `蟲母${n}`, 300, { boss: 1, up: 0.75 });
      }
    }
  },
  async blade(p) {
    if (want('揮擊')) await swing(p, '揮擊', '短刀・對照', { left: [['dagger', 'RR']], d: 50, dx: 25, gap: 0 }, 190, HIT);
    if (want('打中')) { await swing(p, '打中', '短刀・對照', { left: [['dagger', 'RR']], d: 50, dx: 30, gap: 0, clean: 1 }, 170, [['0.03 秒', "PFX.list.some(q => q.kind === 'hit' && q.fx.t > 0.02)"]]); await swing(p, '打中', '短刀被盾擋・對照', { left: [['dagger', 'RR']], d: 50, dx: 30, block: 1 }, 170, [['0.03 秒', 'Fx.parts.length > 0']]); }
    if (want('裂地')) await swing(p, '裂地', '短刀＋裂地', { left: [['dagger', 'RB'], ['quake', 'BR', 1]], d: 50, dx: 25 }, 210, QK);
  },
  async great(p) {
    if (want('揮擊')) await swing(p, '揮擊', '大劍・對照', { left: [['slash', 'RR']], d: 60, dx: 25, gap: 0 }, 210, HIT);
    if (want('裂地')) {
      await swing(p, '裂地', '震地（一圈）＋裂地', { left: [['quake', 'RB'], ['quake', 'BR', 1]], d: 80 }, 400, QK);
      await p.evaluate(() => { put({ left: [['slash', 'RR']], d: 150 }); window.__freeze = null; aim(spot.x + 100, spot.y); Input.rmbQ = true; });
      const n = await p.evaluate(() => until(() => Fx.waves.some(q => !q.crack && q.t > 0.08), 90, false)); if (n < 0) bad.push('裂地｜跳劈'); await cell(p, '裂地', '跳劈落地 0.08', 290, { dx: 0 });
    }
  },
  async gunner(p) { if (want('裂地')) await swing(p, '裂地', '速射（箭）＋裂地', { left: [['shot', 'RB'], ['quake', 'BR', 1]], d: 120, dx: 140 }, 380, QK); },
};
const NEED = { guard: ['揮擊', '打中', '裂地', '光邊'], medic: ['揮擊', '打中', '中毒'], digger: ['揮擊', '裂地', '掄擊'], 'digger 王': ['王蓄力'], blade: ['揮擊', '打中', '裂地'], great: ['揮擊', '裂地'], gunner: ['裂地'] };
await Promise.all(Object.keys(JOBS).filter(c => NEED[c].some(want)).map(async ch => {
  const p = await open(ch.split(' ')[0]); p.ch = ch; if (!/王/.test(ch) && !await p.evaluate(() => setup())) bad.push(`${ch}：戰鬥房沒有怪`);
  await JOBS[ch](p); console.log(ch, '觸發次數', JSON.stringify(await p.evaluate(() => window.__pfx)));
}));
for (const [g, list] of Object.entries(cells)) {
  list.sort((a, b) => a[2] - b[2]);
  const m = await browser.newPage(), cols = g === '揮擊' ? 6 : 3, W0 = g === '揮擊' ? 300 : 420;
  await m.setViewport({ width: cols * (W0 + 6), height: Math.ceil(list.length / cols) * (W0 * 0.76 + 30) | 0 });
  await m.setContent(`<body style="margin:0;background:#15100c;color:#ECE0D6;font:15px sans-serif;display:grid;grid-template-columns:repeat(${cols},${W0}px);gap:6px">` + list.map(([l, i]) => `<div>${l}<br><img width=${W0} style="image-rendering:pixelated" src="data:image/png;base64,${i}"></div>`).join(''));
  await wait(200); await m.screenshot({ path: path.join(OUT, `blunt_${g}.png`) });
}
console.log(bad.length ? '✗ 沒截到：' + bad.join('、') : '✓ 每一格都截到');
console.log(errors.length ? '頁面錯誤：\n' + errors.join('\n') : '沒有頁面錯誤');
await browser.close();
