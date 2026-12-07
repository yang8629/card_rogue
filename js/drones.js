// 機關盡出 · drones.js：子機（工廠做出來、跟著自己的小機器人）
//   一台子機＝機體（怎麼動、怎麼放出）＋感應器（什麼時候出手，只看玩家自己做的動作）＋酬載（放出什麼，同樣的酬載裝越多越強）
//   模組的差別寫在 BODIES／SENSORS／PAYLOADS，流程只查表；說明文字從數字產生
//   戰鬥中子機由房主算（updateDrones、droneTrigger），隊友只畫快照裡的位置
'use strict';

const DR = CFG.DRONE;

// 機體：home(d, p, i) 平常待的位置；r 放出的範圍；dmg 放出時的基本傷害
const BODIES = {
  orbit: { name: '環繞機', r: 110, dmg: 9, text: B => `繞著你轉，觸發時對身邊 ${B.r} 內放出` },
  dart: { name: '飛彈機', r: 75, dmg: 20, range: 420, speed: 1100, text: B => `躲在你身後，觸發時衝向 ${B.range} 內最近的敵人，撞到時對周圍 ${B.r} 放出` },
  wall: { name: '盾牆機', r: 160, arc: 1.8, dmg: 11, kb: 300, block: 30, text: B => `擋在你面前、擋下敵人的子彈，觸發時往前推出一道 ${B.r} 的衝擊波` },
};
// 感應器：cd＝同一台子機這個感應器最少隔幾秒
const SENSORS = {
  hit: { name: '左鍵打中時', cd: 0.6 },
  rmb: { name: '用右鍵時', cd: 0 },
  dash: { name: '衝刺時', cd: 0.4 },
  hurt: { name: '被打時', cd: 0.8 },
  ally: { name: '隊友用右鍵時', cd: 0, solo: '單人時自己用右鍵也算' },
};
// 酬載：per＝每裝一個的數值；debuff 給敵人、buff 給 DR.buffR 內的隊友（每台 DR.buffCd 秒一次）
const PAYLOADS = {
  poison: { name: '毒液', st: '中毒', col: '#8cff5a', per: 4, debuff: 1, text: v => `中毒 +${v} 層` },
  vuln: { name: '蝕刻劑', st: '易傷', col: '#ffb14a', per: 2, debuff: 1, text: v => `易傷 ${v} 秒` },
  weak: { name: '干擾器', st: '虛弱', col: '#7aa8ff', per: 2, debuff: 1, text: v => `虛弱 ${v} 秒` },
  str: { name: '興奮劑', st: '力量', col: '#ff5a5a', per: 1, buff: 1, text: v => `附近隊友力量 +${v}` },
  armor: { name: '裝甲片', st: '護甲', col: '#e8eeff', per: 6, buff: 1, text: v => `附近隊友護甲 +${v}` },
  boom: { name: '炸藥', st: '爆炸', col: '#ff7a3d', per: 16, text: v => `多 ${v} 傷害` },
};
const PART_TABLE = { body: BODIES, sens: SENSORS, pay: PAYLOADS };
const PART_KIND = { body: '機體', sens: '感應器', pay: '酬載' };
const modName = m => PART_TABLE[m.k][m.id].name;
const modCol = m => (m.k === 'pay' ? PAYLOADS[m.id].col : m.k === 'body' ? '#9fd8ff' : '#ffd84d');

// ---------- 說明（畫面用） ----------
// 一台子機的酬載：{ id: 個數 }
function payCount(dr) { const c = {}; for (const m of dr.pay) c[m.id] = (c[m.id] || 0) + 1; return c; }
const payVal = (id, n) => +(PAYLOADS[id].per * n).toFixed(1);
function payText(dr, mul = 1) {
  const c = payCount(dr);
  return Object.keys(c).map(id => PAYLOADS[id].text(+(payVal(id, c[id]) * mul).toFixed(1))).join('、');
}
function droneText(dr) {
  if (!dr || !dr.body) return '';
  const B = BODIES[dr.body.id];
  const when = dr.sens.length ? dr.sens.map(m => SENSORS[m.id].name).join('或') : '（還沒有感應器：不會出手）';
  const what = dr.pay.length ? payText(dr) : '（還沒有酬載）';
  return `${when} → ${B.text(B)}：傷害 ${B.dmg}、${what}`;
}
const droneReady = dr => !!(dr && dr.body && dr.sens.length && dr.pay.length);

// ---------- 戰鬥中（房主算） ----------
// 開打時照工廠做出子機：W.drones = [{ id, slot, n（第幾台）, body, sens, pay, x, y, st, t, cd, scd, bcd }]
function spawnDrones() {
  W.drones = [];
  for (const slot of Fac.order) {
    const p = playerBySlot(slot);
    if (!p || p.gone) continue;
    (Fac.drones[slot] || []).forEach((dr, n) => {
      if (!droneReady(dr)) return;
      W.drones.push({ id: nid(), slot, n, body: dr.body.id, sens: dr.sens.map(m => m.id), pay: payCount(dr), x: p.x, y: p.y, st: 'idle', t: 0, cd: 0, scd: {}, bcd: 0, a: 0, fl: 0 });
    });
  }
}
const mainPay = d => Object.keys(d.pay).sort((a, b) => d.pay[b] - d.pay[a])[0];
// 平常待的位置
function droneHome(d, p) {
  const k = W.drones.filter(o => o.slot === d.slot && o.body === d.body).indexOf(d);
  if (d.body === 'orbit') { const a = W.t * 2.4 + k * 2.1; return { x: p.x + Math.cos(a) * 58, y: p.y + Math.sin(a) * 58 }; }
  if (d.body === 'wall') { const a = p.aim + [0, -0.75, 0.75][k % 3]; return { x: p.x + Math.cos(a) * 56, y: p.y + Math.sin(a) * 56, a }; }
  const a = p.aim + Math.PI + [-0.6, 0.6, 0][k % 3]; return { x: p.x + Math.cos(a) * 42, y: p.y + Math.sin(a) * 42 };
}
function updateDrones(dt) {
  for (const d of W.drones) {
    const p = playerBySlot(d.slot);
    if (!p || p.gone) continue;
    d.cd -= dt; d.bcd -= dt; d.fl = Math.max(0, d.fl - dt);
    for (const k in d.scd) d.scd[k] -= dt;
    const off = W.spent[d.slot];
    if (d.st === 'go') {   // 飛彈機：衝向目標，撞到就放出
      const e = enemyById(d.tgt), B = BODIES.dart;
      d.t += dt;
      if (!e || e.dead || e.hp <= 0 || d.t > 0.7) { d.st = 'back'; continue; }
      const a = angTo(d, e), s = B.speed * dt; d.a = a;
      if (dist(d, e) <= e.r + 12 + s) { d.x = e.x - Math.cos(a) * (e.r + 8); d.y = e.y - Math.sin(a) * (e.r + 8); droneBurst(d, d.mul, d.rmul); d.st = 'back'; }
      else { d.x += Math.cos(a) * s; d.y += Math.sin(a) * s; }
      continue;
    }
    const h = droneHome(d, p), k = Math.min(1, dt * (d.st === 'back' ? 8 : 14));
    d.x += (h.x - d.x) * k; d.y += (h.y - d.y) * k;
    d.a = h.a != null ? h.a : angTo(p, d);
    if (d.st === 'back' && Math.hypot(h.x - d.x, h.y - d.y) < 12) d.st = 'idle';
    // 盾牆機：擋子彈
    if (d.body === 'wall' && !off && !p.down) for (const b of W.eb) if (!b.dead && Math.hypot(b.x - d.x, b.y - d.y) < BODIES.wall.block + b.r) { b.dead = true; d.fl = 0.15; emitFx({ k: 'block', x: Math.round(b.x), y: Math.round(b.y) }); }
  }
}
// 玩家做了某個動作：看哪些子機的感應器對得上就出手
//   got：這招打中的敵人；key：'lmb…'（左鍵打中）／'rmb'／'dash'／'hurt'
function droneTrigger(p, got, key) {
  if (!p || W.mode !== 'fight' || !W.drones) return;
  got = (got || []).filter(e => e && !e.dead && e.hp > 0);
  const own = key.startsWith('lmb') ? (got.length ? 'hit' : null) : key;
  const solo = W.players.filter(q => !q.gone).length <= 1;
  for (const d of W.drones) {
    if (W.spent[d.slot]) continue;
    const mine = d.slot === p.slot;
    let sid = null;
    if (mine && own && d.sens.includes(own)) sid = own;
    else if (key === 'rmb' && d.sens.includes('ally') && (!mine || solo)) sid = 'ally';
    if (!sid || d.cd > 0 || d.scd[sid] > 0) continue;
    d.cd = DR.gap; d.scd[sid] = SENSORS[sid].cd;
    fireDrone(d, mine ? got : [], 1, 1);
  }
}
// 子機出手：飛彈機先飛過去，其他的當場放出
function fireDrone(d, got, mul, rmul) {
  const p = playerBySlot(d.slot);
  if (!p || p.down || p.gone) return;
  d.fl = 0.25;
  if (d.body === 'dart') {
    const B = BODIES.dart, R = B.range * rmul;
    let e = got.find(x => dist(x, d) <= R + 80);
    if (!e) { let bd = R; for (const x of allEnemies()) { const q = dist(x, d); if (q < bd) { bd = q; e = x; } } }
    droneBuffs(d, mul);
    if (!e) return;
    Object.assign(d, { st: 'go', t: 0, tgt: e.id, mul, rmul });
    emitFx({ k: 'dlaunch', x: Math.round(d.x), y: Math.round(d.y), c: PAYLOADS[mainPay(d)].col });
    return;
  }
  droneBuffs(d, mul);
  droneBurst(d, mul, rmul);
}
// 對敵人放出（傷害＋減益），範圍照機體
function droneBurst(d, mul, rmul) {
  const B = BODIES[d.body], p = playerBySlot(d.slot), r = B.r * rmul;
  const mods = { ignoreShield: 1 };
  for (const id of ['poison', 'vuln', 'weak']) if (d.pay[id]) mods[id] = id === 'poison' ? Math.round(payVal(id, d.pay[id]) * mul) : payVal(id, d.pay[id]) * mul;
  const dmg = (B.dmg + (d.pay.boom ? payVal('boom', d.pay.boom) : 0)) * mul;
  let es;
  if (d.body === 'wall') {
    const a = p ? p.aim : d.a;
    es = allEnemies().filter(e => dist(e, d) <= r + e.r && Math.abs(angDiff(a, angTo(d, e))) < B.arc / 2);
    mods.kb = B.kb; mods.from = p || d;
  } else es = allEnemies().filter(e => dist(e, d) <= r + e.r);
  const st = W.stats[d.slot];
  for (const e of es) { const hp0 = e.hp; hitEnemy(e, dmg, d.slot, mods); if (st) st.drone = (st.drone || 0) + Math.max(0, hp0 - Math.max(0, e.hp)); }
  emitFx({ k: 'drone', s: d.slot, b: d.body, x: Math.round(d.x), y: Math.round(d.y), r: Math.round(r), a: +(p ? p.aim : d.a).toFixed(2), arc: d.body === 'wall' ? B.arc : 0, c: PAYLOADS[mainPay(d)].col });
}
// 力量、護甲：給子機附近的隊友（每台幾秒一次）
function droneBuffs(d, mul) {
  if (!(d.pay.str || d.pay.armor) || (d.bcd > 0 && mul <= 1)) return;
  d.bcd = DR.buffCd;
  for (const q of alivePlayers()) {
    if (dist(q, d) > DR.buffR * (mul > 1 ? DR.allR : 1)) continue;
    if (d.pay.str) giveStr(q, Math.round(payVal('str', d.pay.str) * mul), d.slot);
    if (d.pay.armor) q.armor = Math.min(S.armor.max, q.armor + payVal('armor', d.pay.armor) * mul);
  }
  emitFx({ k: 'buff', s: d.slot, x: Math.round(d.x), y: Math.round(d.y), r: DR.buffR });
}

// ---------- 機關盡出（王戰按 Q：每人一次，自己所有子機全力發動；之後這場王戰自己的子機停機） ----------
function canAllOut(p) { return !!(p && W.mode === 'fight' && W.boss && W.boss.hp > 0 && !W.spent[p.slot] && !p.down && W.drones && W.drones.some(d => d.slot === p.slot)); }
function allOut(p) {
  if (!canAllOut(p)) return;
  const mine = W.drones.filter(d => d.slot === p.slot);
  for (const d of mine) { d.cd = 0; d.bcd = 0; fireDrone(d, W.boss && !W.boss.under ? [W.boss] : [], DR.allMul, DR.allR); }
  W.spent[p.slot] = 1;
  emitFx({ k: 'allout', s: p.slot, x: Math.round(p.x), y: Math.round(p.y), r: Math.round(BODIES.orbit.r * DR.allR * 2), cols: [...new Set(mine.map(mainPay))] });
}
