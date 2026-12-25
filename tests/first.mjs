// 瀏覽器測試用：開局那次選牌直接選好（跟 load.js 的 pickFirst 同一張），畫面收起來
import { createRequire } from 'module';
const { FIRST } = createRequire(import.meta.url)('./load.js');
export const pickFirst = pg => pg.evaluate(F => {
  for (const s of Run.order) { if (!(Run.offers[s] || []).some(o => o.first)) continue; Run.offers[s] = []; Run.rows[s].left.push(makeCard(F[Run.chars[s]])); syncDeck(s); }
  RoomUI.auto = false; RoomUI.offerN = 0; RoomUI.close(); Run.changed();
}, FIRST);
