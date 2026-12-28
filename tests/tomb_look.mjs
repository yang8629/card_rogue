// 墓王、斷頭將軍每招一張預兆、一張打出來（真的規則、真的連線不用，單機）→ out/tomb_look/*.png 和一張總表；給遊戲視覺驗收
//   node tomb_look.mjs [只拍名字有這個字的]
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { pickFirst } from './first.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'out', 'tomb_look'), ONLY = process.argv[2] || ''; fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms)), errors = [], fails = [];
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'], defaultViewport: { width: 1280, height: 800 } });
const p = await b.newPage(); p.on('pageerror', e => errors.push(String(e))); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await p.goto(pathToFileURL(path.join(here, '..', 'index.html')).href); await wait(400); await p.click('#title'); await wait(100); await p.click('#solo'); await p.click('[data-char="guard"]'); await wait(150); await p.click('#go'); await wait(1500); await pickFirst(p);
await p.evaluate(() => { startFloor(2); const r = Run.rooms.find(x => x.kind === 'boss'); for (const q of W.players) enterRoom(q, r.id, null); }); await wait(7000);
await p.evaluate(() => {
  const me = W.players[0]; RIM.measure = 1; me.maxhp = me.hp = 9999; setInterval(() => { me.hp = 9999; me.inv = 9; }, 100);
  window.__put = (o, x, y) => { const c = roomMid(fightRoom()); o.x = c.x + x; o.y = c.y + y; };
  // 等到那一刻，把那一幀 [x, y 中心（離房間中間）, 寬, 高] 剪下來
  window.__grab = (cond, box, ms = 4000) => new Promise(ok => { const t0 = performance.now(), F = new Function('b', 'g', 'return ' + cond), f = () => { const g = W.enemies.find(e => e.type === 'general'); if (F(W.boss, g) || performance.now() - t0 > ms) { const late = performance.now() - t0 > ms, cv = document.getElementById('cv'), c = roomMid(fightRoom()), q = R.toScreen(c.x + box[0], c.y + box[1]), k = cv.width / innerWidth, o = document.createElement('canvas'); o.width = box[2]; o.height = box[3]; o.getContext('2d').drawImage(cv, q.x * k - box[2] / 2, q.y * k - box[3] / 2, box[2], box[3], 0, 0, box[2], box[3]); ok([late, o.toDataURL('image/png')]); } else requestAnimationFrame(f); }; requestAnimationFrame(f); });
  window.__king = (id, ph, n) => { const b = W.boss; Object.assign(b, { phase: ph, hp: b.maxhp * [1, 0.45, 0.25][ph - 1], cd: 1e9, dz: 0, stun: 0, m: null }); W.echo = null; W.moons = []; W.tele = []; W.stones = []; TombView.reset(); TombFx.reset(); __put(b, -120, 0); __put(me, 60, 20); b.m = Object.assign({ id }, BOSSES.king.moves[id].start(b, me)); };
  window.__gen = (st, o) => { W.enemies = []; W.tele = []; TombView.reset(); TombFx.reset(); __put(W.boss, 0, -900); Object.assign(W.boss, { cd: 1e9, m: null, hp: W.boss.maxhp, phase: 1 }); W.echo = null; const c = roomMid(fightRoom()), g = Object.assign(spawnEnemy('general', c.x - 100, c.y), { spawnT: 0, nx: 99, tc: 99 }); __put(me, 40, 10); g.a = 0; if (st) goSt(g, st, o || {}); return g; };
});
const BOX = [0, -40, 700, 460], list = [];
const shot = async (name, set, cond, box = BOX) => { if (ONLY && !name.includes(ONLY)) return; await p.evaluate(set); const [late, d] = await p.evaluate((c, b) => __grab(c, b), cond, box); if (late) fails.push(name + '：沒等到'); fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(d.split(',')[1], 'base64')); list.push([name, d]); };
const K = (id, ph = 1) => `__king('${id}', ${ph})`;
await shot('墓王_1站著', K('graves') + '; W.boss.m = null; W.tele = []', 'b.t !== -1 && !b.m');
await shot('墓王_2三段斬一_預兆', K('slash'), 'b.m.n === 0 && b.m.t > 0.4'); await shot('墓王_2三段斬一_打', K('slash'), 'b.m.n === 1 && b.m.t > 0.07');
await shot('墓王_2三段斬二_打', K('slash'), 'b.m.n === 2 && b.m.t > 0.07'); await shot('墓王_2三段斬三_預兆', K('slash'), 'b.m.n === 2 && b.m.t > 0.6'); await shot('墓王_2三段斬三_打', K('slash'), 'b.m.st === "rec" && b.m.t > 0.1');
await shot('墓王_3直衝_預兆', K('dash'), 'b.m.t > 0.6'); await shot('墓王_3直衝_打', K('dash'), 'b.m && b.m.st === "dash" && b.m.t > 0.1', [60, -40, 900, 460]);
await shot('墓王_4落碑_預兆', K('graves'), 'W.tele.length && W.tele[0].t > 0.72'); await shot('墓王_4落碑_打', K('graves'), 'W.stones.length && W.stones[0].t > 0.1');
await shot('墓王_4撞碑', K('dash') + `; W.stones.push({ id: 5, slot: 0, rm: W.room, r: 28, t: 1, life: 8, x: W.boss.x + 230, y: W.boss.y })`, 'b.m && b.m.st === "rec" && b.m.t > 0.12');
await shot('墓王_5劍氣_預兆', K('wave'), 'b.m.t > 0.6'); await shot('墓王_5劍氣_打', K('wave'), 'W.moons.length && W.moons[0].go < 390');
await shot('墓王_6處刑_預兆', K('doom', 2), 'b.m.t > 0.7'); await shot('墓王_6處刑_停住', K('doom', 2), 'b.m.t > 1.05'); await shot('墓王_6處刑_跳', K('doom', 2), 'b.m.st === "air" && b.m.t > 0.15'); await shot('墓王_6處刑_打', K('doom', 2), 'b.m.st === "rec" && b.m.t > 0.1');
await shot('影子_三段斬_預兆', K('slash', 2), 'W.echo && W.echo.L[0].left < 0.2'); await shot('影子_三段斬_打', K('slash', 2), 'TombView.shot && W.t - TombView.shot.t > 0.06');
await shot('影子_直衝_預兆', K('dash', 2), 'W.echo && W.echo.L[0].left < 0.25', [60, -40, 900, 460]); await shot('影子_直衝_中', K('dash', 2), 'TombView.shot && W.t - TombView.shot.t > 0.1', [60, -40, 900, 460]); await shot('影子_直衝_打', K('dash', 2), 'TombView.shot && W.t - TombView.shot.t > 0.24', [60, -40, 900, 460]);
await shot('影子_處刑_打', K('doom', 2), 'TombView.shot && W.t - TombView.shot.t > 0.08'); await shot('影子_劍氣_預兆', K('wave', 2), 'W.echo && W.echo.L[0].left < 0.25');
await shot('墓王_7第三段走路', K('graves', 3) + '; W.boss.m = null; W.tele = []; W.echo = null; __put(W.players[0], 330, 60)', 'b.x > roomMid(fightRoom()).x - 70'); await shot('墓王_8倒下', K('graves', 2) + '; bossDaze(W.boss, 1e9, 1, "c")', 'b.stun > 0 && BossDaze.fallT(b) > 0.7');
await shot('墓王_9裂縫', K('graves', 2) + `; bossDaze(W.boss, 1e9, 1, 'c'); setTimeout(() => UniteFx.add({ k: 'mark', id: W.boss.id, slot: 1, t: 2 }), 200)`, 'b.stun > 0 && BossDaze.fallT(b) > 0.7');
await shot('墓王_10破洞', K('graves', 2) + `; bossDaze(W.boss, 1e9, 1, 'c'); W.boss.stun = 3; window.__u = 0; setTimeout(() => { UniteFx.add({ k: 'unite', id: W.boss.id, x: W.boss.x, y: W.boss.y, a: 1, b: 1, ca: 'R', cb: 'B', v: 900 }); window.__u = W.t; }, 500)`, 'window.__u && W.t - window.__u > 1.1');
const G = (st, o = '{}') => `__gen('${st}', ${o})`, NEAR = [-20, -30, 520, 360];
await shot('將軍_1站著', G(''), 'g', NEAR);
await shot('將軍_2三連斬_預兆', G('cut', '{ n: 0 }'), 'g.t > 0.4', NEAR); await shot('將軍_2三連斬_打', G('cut', '{ n: 0 }'), 'g.n === 1 && g.t > 0.07', NEAR); await shot('將軍_2第三下_預兆', G('cut', '{ n: 2 }'), 'g.t > 0.6', NEAR); await shot('將軍_2第三下_打', G('cut', '{ n: 2 }'), 'g.st === "pant" && g.t > 0.08', NEAR);
const TOSS = `{ const g = __gen(''), c = roomMid(fightRoom()), T = ENEMIES.general; dropTele(g, c.x + 60, c.y + 10, T.tossR, T.tossT, T.toss, 'head'); goSt(g, 'toss', { tx: c.x + 60, ty: c.y + 10, a: 0 }); }`;
await shot('將軍_3擲頭_預兆', TOSS, 'g.st === "toss" && g.t > 0.5', NEAR); await shot('將軍_3擲頭_舉頭', TOSS, 'g.st === "toss" && g.t > 0.12', NEAR); await shot('將軍_3擲頭_落地', TOSS, 'g.st === "blind" && g.t > 0.08', NEAR);
await shot('將軍_4頭瞪人_預兆', TOSS, 'W.enemies.some(e => e.type === "skull" && e.st === "gaze" && e.t > 0.6)', NEAR); await shot('將軍_4頭瞪人_打', TOSS, 'W.enemies.some(e => e.type === "skull" && e.gz === 1 && e.st === "move" && e.t > 1.26)', NEAR);
await shot('將軍_4打破頭', TOSS + `setTimeout(() => { const s = W.enemies.find(e => e.type === 'skull'); s.hp = 0; checkDeath(s, 1); }, 1100);`, 'TombView.broke > W.t - 1 && W.t - TombView.broke > 0.1', NEAR);
await shot('將軍_5亂揮_預兆', TOSS, 'g.st === "flail" && g.t > 0.5', NEAR); await shot('將軍_5亂揮_打', TOSS, 'TombView.pose(g.id) === "flail" && g.t > 0.08', NEAR);
await shot('將軍_6突刺_預兆', G('thrust', '{ tgt: 1, a: 0 }'), 'g.t > 0.5', [60, -40, 700, 380]); await shot('將軍_6突刺_打', G('thrust', '{ tgt: 1, a: 0 }'), 'g.st === "lunge" && g.t > 0.1', [60, -40, 700, 380]);
await shot('將軍_7換兇', G('') + '; { const g = W.enemies[0]; g.hp = g.maxhp * 0.45; }', 'g.st === "roar" && g.t > 0.3', NEAR); await shot('將軍_7飄著的頭瞪', G('') + '; { const g = W.enemies[0]; Object.assign(g, { rage: 1, hp: g.maxhp * 0.4 }); }', 'g.gt > 0.55', NEAR);
await shot('將軍_8暈', G('') + '; W.enemies[0].hp *= 0.8; setStun(W.enemies[0], 2)', 'g.stun > 0 && g.stun < 1.7', NEAR);
const cut = await p.evaluate(() => [...RIM.clip].map(k => k + ' ' + JSON.stringify(RIM.ext[k]))); if (cut.length) fails.push('小圖被切到：' + cut.join('、'));
// 總表
for (const who of ['墓王', '影子', '將軍']) { const L = list.filter(x => x[0].startsWith(who)); if (!L.length || ONLY) continue; const d = await p.evaluate(async L => { const C = 3, w = 440, h = 270, o = document.createElement('canvas'); o.width = C * w; o.height = Math.ceil(L.length / C) * h; const g = o.getContext('2d'); g.fillStyle = '#111'; g.fillRect(0, 0, o.width, o.height); for (let i = 0; i < L.length; i++) { const m = new Image(); m.src = L[i][1]; await m.decode(); const s = Math.min(w / m.width, (h - 20) / m.height), x = i % C * w, y = Math.floor(i / C) * h; g.drawImage(m, x, y + 20, m.width * s, m.height * s); g.fillStyle = '#fff'; g.font = '14px sans-serif'; g.fillText(L[i][0], x + 4, y + 15); } return o.toDataURL('image/png'); }, L); fs.writeFileSync(path.join(OUT, `總表_${who}.png`), Buffer.from(d.split(',')[1], 'base64')); }
if (errors.length) fails.push('頁面錯誤：' + [...new Set(errors)].slice(0, 4).join('｜')); await b.close(); console.log(fails.length ? fails.join('\n') + `\n沒過 ${fails.length} 項` : '全部通過'); process.exit(fails.length ? 1 : 0);
