// DECKSTRIKE · result_ui.js：結算多的兩塊（畫面規範「結算」）：這局最強的一串（可以複製）、倒下時的一句提示
//   最強的一串讀 W.stats[座位].best = { c 顏色, v 收尾打了多少（連多的那一下）, n 幾種招, L: [[招式, [[強化, 幾級]…]]…], duo 前一色, pois 1＝v 是毒幾層 }；沒放過收尾就沒有
'use strict';

const ResUI = {
  copied: 0,
  best(p, s) {
    const B = s.best; if (!B) return '';
    const F = FIN_COLS[B.c], D = DUO[B.duo], chip = D ? `<em class="duochip" style="--pc:${FIN_COLS[B.duo].col}">${D.w(p.char)}</em>` : '';
    return `<div class="rb" style="--cc:${F.col}"><div class="ln"><span>最強的一串</span><button class="copy" data-best="${p.slot}">${this.copied === p.slot ? '已複製' : '複製'}</button></div>
      <div class="arts">${B.L.map(([id, b]) => `<img src="${cardArtURL(makeCard(id))}" style="--fc:${F.col}" title="${esc(this.name([id, b]))}">`).join('')}</div>
      <div class="fin">${D && !D.after ? chip : ''}${pxImg(((FIN_KIT[p.char] || {})[B.c] || {}).icon || F.icon, 2)}<b>${finName(B.c, p.char)}</b>${D && D.after ? chip : ''}<b class="v">${B.pois ? '毒 +' : ''}${Math.round(B.v)}</b></div></div>`;
  },
  name: ([id, b]) => CARDS[id].name + (b || []).map(([q, lv]) => `＋${BOOSTS[q].name}${lv}`).join(''),
  text(p, B) { const D = DUO[B.duo], w = D ? D.w(p.char) : '', f = finName(B.c, p.char); return `DECKSTRIKE ${CHARS[p.char].name}｜${FIN_COLS[B.c].cn}串：${B.L.map(this.name).join(' → ')}｜${D && !D.after ? w + ' ' : ''}${f}${D && D.after ? ' ' + w : ''} ${B.pois ? '毒 +' : ''}${Math.round(B.v)}`; },
  // 倒下時給自己的一句（贏了沒有）：由上往下看，中了哪條就寫哪條，都沒中就不寫
  tip(slot) {
    const rw = Run.rows[slot]; if (!rw) return '';
    const ms = rw.left.filter(c => !isBoost(c)), bag = rw.bag || [], ch = Run.chars[slot], kinds = L => new Set(L.map(c => c.id)).size, red = (k, t) => `<b style="color:${FIN_COLS[k].col}">${t}</b>`;
    const of = (L, k) => L.filter(c => !isBoost(c) && CARD_COL[c.id] === k), runs = finChains(ms), long = k => Math.max(0, ...runs.filter(r => r.c === k).map(r => r.n));
    const ks = Object.keys(FIN_COLS).sort((a, b) => of(ms, b).length - of(ms, a).length);
    let k = ks.find(k => kinds(of(ms, k)) >= CFG.FINISH.min && long(k) < kinds(of(ms, k))); if (k) return `有 ${of(ms, k).length} 張${red(k, FIN_COLS[k].cn + '牌')}沒排在一起，排成一串${long(k) >= CFG.FINISH.min ? `，「${finName(k, ch)}」會更痛` : `會多放一招「${finName(k, ch)}」`}`;
    k = ks.find(k => { const has = of(ms, k).map(c => c.id), L = of(bag, k).filter(c => !has.includes(c.id)); return L.length && kinds([...of(ms, k), ...L]) >= CFG.FINISH.min; }); if (k) return `備用區還有${red(k, FIN_COLS[k].cn + '牌')}，排到左鍵的${FIN_COLS[k].cn}牌旁邊，「${finName(k, ch)}」會更痛`;
    const n = bag.filter(isBoost).length; if (n && rw.left.filter(isBoost).length < rw.cap) return `備用區有 ${n} 張強化還沒插到招式上`;
    return '';
  },
  click(e) {
    const b = e.target.closest('[data-best]'), p = b && playerBySlot(+b.dataset.best), B = p && (W.stats[p.slot] || {}).best; if (!B) return;
    copyText(this.text(p, B), () => { this.copied = p.slot; b.textContent = '已複製'; setTimeout(() => { this.copied = 0; b.textContent = '複製'; }, 1200); });
  },
};
// 複製文字；瀏覽器不給用剪貼簿時退回舊的方法
function copyText(t, done) {
  const old = () => { const q = document.createElement('textarea'); q.value = t; document.body.appendChild(q); q.select(); try { document.execCommand('copy'); } catch (err) {} q.remove(); done(); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, old); else old();
}
