// 瀏覽器測試用：開局那次選牌直接選好（跟 load.js 的 pickFirst 同一張），畫面收起來
import { createRequire } from 'module';
const { FIRST } = createRequire(import.meta.url)('./load.js');
export const pickFirst = pg => pg.evaluate(F => {
  for (const s of Run.order) { if (!(Run.offers[s] || []).some(o => o.first)) continue; Run.offers[s] = []; Run.rows[s].left.push(makeCard(F[Run.chars[s]])); syncDeck(s); }
  RoomUI.auto = false; RoomUI.offerN = 0; RoomUI.close(); Run.changed();
}, FIRST);
// 不用按按鈕、直接開一局單人（標題 → 小屋 → 往下走）；be 在小屋裡換角色；depart 房主帶全隊出發
export const quickStart = async (pg, ch) => { await pg.evaluate(c => { Net.leave(); Net.mySlot = 1; Lobby.myChar = c; App.toHut(); App.startHost(); }, ch); await new Promise(r => setTimeout(r, 600)); };
export const be = (pg, ch) => pg.evaluate(c => HutUI.be(c), ch);
export const depart = pg => pg.evaluate(() => App.startHost());
