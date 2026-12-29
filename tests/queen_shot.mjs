// 墓穴蛛后和網（tests/out/queen_*.png）：真的規則演每一招；每張圖不超出框、白邊小圖不切掉、隊友那邊（快照過一次）看到的網和線一樣
//   node queen_shot.mjs
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { pickFirst, quickStart } from './first.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'out'); fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), errors = [], bad = [];
const ok = (n, c, info = '') => { console.log(`${c ? '✓' : '✗'} ${n}${info !== '' ? '　' + info : ''}`); if (!c) bad.push(n); };
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'], defaultViewport: { width: 1280, height: 720, deviceScaleFactor: 1 } });
const p = await browser.newPage(); p.on('pageerror', e => errors.push(String(e.stack || e))); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await p.goto(pathToFileURL(path.join(here, '..', 'index.html')).href); await wait(700);
await quickStart(p, 'blade'); await pickFirst(p);
await wait(400); await p.evaluate(() => { window.requestAnimationFrame = () => 0; }); await wait(200);
const made = await p.evaluate(() => { const r = BOSSES.queen.r; SPR.clear(); SPR_OVER.clear(); const T = []; for (const ph of [1, 2, 3]) for (const a of QUEEN_ACTS) { const t = performance.now(); queenSprite(r, ph, false, a, a.startsWith('d')); T.push(performance.now() - t); } T.sort((a, b) => a - b); return { n: T.length, mid: +T[T.length >> 1].toFixed(1), max: +T[T.length - 1].toFixed(1), over: [...SPR_OVER.entries()].slice(0, 5) }; });
ok('每招每段都畫得出來、不超出框', made.n > 300 && !made.over.length, JSON.stringify(made));
await p.evaluate(() => {
  Run.boss = 'queen'; const f = Run.rooms.find(r => ROOM_KINDS[r.kind].boss), me = playerBySlot(1), D0 = drawOutlined; enterRoom(me, f.id, null); f.step = ROOM_FLOW.boss.indexOf('boss'); W.stepOn = true; for (const h of HINTS) Hint.seen.add(h.id); Hint.cur = null; drawHint = drawHud = () => {}; Fx.banners = []; const c = roomMid(f);
  const mates = [['great', 2], ['alch', 3], ['gunner', 4]].map(([ch, s]) => Object.assign({}, me, { slot: s, name: '隊友' + s, char: ch, color: CFG.COLORS[s - 1], act: null }));
  for (const q of mates) { W.stats[q.slot] = JSON.parse(JSON.stringify(W.stats[1])); Run.chars[q.slot] = q.char; for (const k of ['relics', 'ups', 'offers']) Run[k][q.slot] = []; Run.rows[q.slot] = { left: [], right: [], bag: [], cap: 3 }; }
  drawOutlined = function (g, k, ...a) { D0(g, k, ...a); if (k !== 'boss') return; const L = RIM.k.boss.L, w = L.width, h = L.height, d = L.getContext('2d').getImageData(0, 0, w, h).data; let n = 0; for (let i = 0; i < w; i++) for (const j of [0, h - 1]) if (d[(j * w + i) * 4 + 3] > 200) n++; for (let j = 0; j < h; j++) for (const i of [0, w - 1]) if (d[(j * w + i) * 4 + 3] > 200) n++; window.cutN = Math.max(window.cutN || 0, n); };
  const net = (x, y) => { addWeb(c.x + x, c.y + y); return W.webs[W.webs.length - 1]; };
  const one = (dt, inp) => { worldUpdate(dt); if (inp) stepPlayer(me, Object.assign({ mx: 0, my: 0, aim: 0, ax: 0, ay: 0 }, inp), dt); };
  // id 哪招、sec 演幾秒、o：at 人站哪、left 朝左、ph 第幾段血、webs 先放的網、n 幾個人、dash [第幾秒, 方向]、client 最後過一次快照
  window.act = (id, sec, o = {}) => {
    W.players = [me, ...mates.slice(0, (o.n || 1) - 1)]; spawnBoss('queen'); const B = W.boss, S = o.left ? -1 : 1; Fx.reset(); Fx.banners = []; W.tele = []; W.eb = []; W.enemies = []; W.webs = [];
    Object.assign(B, { x: c.x, y: c.y + 60, cd: 99, a: o.left ? Math.PI : 0, phase: o.ph || 1, hp: B.maxhp * [0.95, 0.55, 0.25][(o.ph || 1) - 1] }); const at = o.at || [[190, 90], [-200, 120], [60, 190], [-60, 200]];
    W.players.forEach((q, i) => Object.assign(q, { x: c.x + S * at[i][0], y: c.y + 100 + at[i][1], inv: 99, hp: q.maxhp, act: null, vx: 0, vy: 0, kx: 0, ky: 0, dashT: 0, dashCd: 0, aim: i ? 0 : Math.PI })); for (const w of o.webs || []) Object.assign(net(S * w[0], w[1] + 100), { t: 1 }); R.ease.clear(); R.cam = null; for (let i = 0; i < 3; i++) renderFight(1 / 60);
    if (o.daze) bossDaze(B, 9999, 1, 'c'); else if (id) B.m = Object.assign({ id }, BOSSES.queen.moves[id].start(B, me));
    const N = Math.round(sec * 60); for (let i = 0; i < N; i++) {
      if (o.daze) bossDaze(B, 0, 1, 'c'); if (!B.m) B.cd = 9; const D = o.dash && i >= o.dash[0] * 60 && i < o.dash[0] * 60 + 14; one(1 / 60, D ? { mx: Math.cos(o.dash[1]), my: Math.sin(o.dash[1]), dash: i === Math.round(o.dash[0] * 60) } : null);
      if (o.client && i === N - 1) { const s = JSON.parse(JSON.stringify(packSnap(0))); s.t = W.t; W.webs = []; applySnap(s); } Fx.banners = []; PFX.update(1 / 60); if (i === N - 1) PXC.map.clear(); window.cutN = 0; renderFight(1 / 60); for (const q of [Fx, Feel, QueenView]) q.update && q.update(0);
    }
    const b = W.boss; return (b.stun > 0 ? 'down' : b.m ? b.m.id + '/' + b.m.st : 'none') + '|' + W.webs.length;
  };
  window.clip = (w, h, dy) => { const m = newCv(w, h), g = m.getContext('2d'), k = R.ctx.canvas.width / R.w, q = R.toScreen(c.x, c.y), x = clamp(q.x - w / 2, 0, R.w - w), y = clamp(q.y - h / 2 + dy, 0, R.h - h); g.drawImage(R.ctx.canvas, x * k, y * k, w * k, h * k, 0, 0, w, h); return m.toDataURL(); };
});
const grab = async (n, w = 760, h = 500, dy = 40) => { const u = await p.evaluate((w, h, dy) => clip(w, h, dy), w, h, dy); fs.writeFileSync(path.join(OUT, `queen_${n}.png`), Buffer.from(u.split(',')[1], 'base64')); };
// 吊著的那條絲往上出框是對的（3 格寬）
const TRI = [[-190, 40], [160, 130], [330, -20]];
for (const [n, id, t, o, want] of [
  ['站著', '', 0.5, {}, 'none|0'], ['吐網', 'spit', 0.66, {}, 'spit/wind|0'], ['踩著網', '', 0.6, { webs: [[190, 90]] }, 'none|1'], ['衝破網', '', 0.42, { webs: [[60, 130]], at: [[190, 130]], dash: [0.1, Math.PI] }, 'none|0'],
  ['繃線_拉絲', 'line', 0.3, { webs: TRI }, 'line/wind|3'], ['繃線_變紅', 'line', 1.2, { webs: TRI }, 'line/wind|3'], ['繃線_割', 'line', 1.6, { webs: TRI }, 'line/rec|0'], ['繃線_衝斷', 'line', 1.15, { webs: TRI, at: [[270, 130]], dash: [0.75, Math.PI] }, 'drop/rec|2'],
  ['連刺_預兆', 'stab', 0.3, {}, 'stab/wind|0'], ['連刺_刺', 'stab', 1.42, {}, 'stab/rec|0'], ['連刺_朝左', 'stab', 0.5, { left: 1 }, 'stab/s0|0'],
  ['吊上去', 'hang', 0.42, {}, 'hang/wind|0'], ['影子', 'hang', 1.2, {}, 'hang/up|0'], ['砸下來', 'hang', 2.05, {}, 'hang/fall|0'], ['落地', 'hang', 2.2, {}, 'hang/rec|1'],
  ['孵小蜘蛛', 'hatch', 1.3, { ph: 2, webs: TRI }, '|3'], ['滿地網', 'rain', 0.75, { ph: 3 }, 'rain/wind|0'], ['倒下', '', 1.2, { daze: 1 }, 'down|0'],
]) { const got = await p.evaluate((id, t, o) => act(id, t, o), id, t, o); await grab(n); const c = await p.evaluate(() => window.cutN), silk = /繃線_拉絲|繃線_變紅|吊上去|砸下來/.test(n) ? 3 : 0; ok(`${n}：在對的那段、沒有被框切掉`, (want[0] === '|' ? got.endsWith(want) : got === want) && c <= silk, `${got}　碰到框 ${c} 格`); }
{ const L = []; for (let i = 0; i < 10; i++) L.push([Math.cos(i * 2.4) * (110 + i * 26), Math.sin(i * 2.4) * (80 + i * 14)]); const g = await p.evaluate(L => act('', 0.5, { n: 4, webs: L }), L); await grab('四人_網最多', 1200, 640, 0); ok('四個人 10 張網', g === 'none|10', g); }
// 隊友那邊：過一次快照，跟房主畫的一樣（網、線）；同一刻各畫一次比像素
{ const d = await p.evaluate(T => { const one = client => { act('line', 1.2, { webs: T, client }); const u = clip(760, 500, 40), v = W.webs.map(w => [w.id - W.webs[0].id, Math.round(w.x), Math.round(w.y), +(w.t).toFixed(1)]); return [u, JSON.stringify([v, W.boss.m.line.map(i => i - W.webs[0].id), WARN.boss(W.boss).length])]; }; const a = one(false), b = one(true); return [a[1] === b[1], b[1]]; }, TRI); ok('隊友那邊：網和線跟房主一樣', d[0], d[1]); await grab('隊友_繃線'); }
ok('沒有錯誤', !errors.length, [...new Set(errors)].slice(0, 3).join('\n').slice(0, 900));
await browser.close(); console.log(bad.length ? `沒過 ${bad.length} 項` : '全部通過'); process.exit(bad.length ? 1 : 0);
