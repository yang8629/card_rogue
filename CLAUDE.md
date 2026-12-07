# 機關盡出（打王原型）

新的多人動作 Rogue（取代 `桌面\space_rogue`）。方向、定義、還沒決定的事、不採用的想法都在 `設計方向.md`（表格和定義只有使用者能改）；改玩法前先讀。

現在的程式：Sephiria 式戰鬥（劍士、守衛近身；毒師遠程佈毒、引爆要靠近；部分小怪專找後排）＋共用狀態＋工廠（升級系統，多米諾王國式：每人 5×5 拼兩格的彩色板塊；同色最大區塊「格數 × 自己工廠的星星」＝分數，換成打中時的狀態；區塊滿 5／9 格解鎖角色的招式變化 `UNLOCKS`；多人時邊界相連的同色區塊格數兩邊都算）＋航線（每次從 2 間選 1 間：戰鬥、精英、整修；6 間後打蟲母）。超載先拿掉（之後再說）。還沒做：商店、事件房。

## 檔案

`index.html` 依序載入 `js/*.js`（共用全域範圍）：
| 檔案 | 內容 |
|---|---|
| `config.js` | 所有數值 `CFG`（含共用狀態 `CFG.STATUS`）、小工具 |
| `chars.js` | 角色表 `CHARS`（左鍵、右鍵的數值和說明） |
| `sim.js` | 戰鬥模擬 `W`：傷害、狀態、自己的角色（`stepPlayer`，在自己電腦算）、套用招式（`applyAct`，房主算）。不碰畫面和網路 |
| `enemies.js` | 小怪表 `ENEMIES`、行動 `ENEMY_AI`、房間種類 `ROOM_TYPES`、做房間（`makeRoom`／`makeChoices`）、分批放蟲 |
| `factory.js` | 工廠規則：顏色表 `COLORS`、工廠狀態 `Fac`（每人的格子、手上的板塊、獎勵、走過的房間 `rooms`、下一間的選項 `next`）、找同色區塊算分（`recalc`）、放的規則 `canPlace`、招式變化表 `UNLOCKS`、`applyFac`（打中時套用，房主算）、操作表 `FAC_OPS`（隊友送 `fop` 給房主）、進出工廠和房間（`enterFactory`／`leaveFactory`） |
| `boss.js` | 蟲母招式表 `BOSS_MOVES`、`updateBoss` |
| `net.js` | PeerJS 連線、快照（房主跑世界；隊友自己算移動和出招打中誰，送 `act` 給房主套用） |
| `input.js` / `render.js` / `ui.js` / `factory_ui.js` / `main.js` | 操作、戰鬥畫面＋特效＋HUD、選單／選角色／結算、工廠畫面和面板、每幀流程 |

## 規則

- 一律繁體中文；問問題時每個名稱都說明，只列推薦的選項。直接做、做完回報。
- 同類東西的差別寫在表裡（`CHARS`、`ENEMIES`／`ENEMY_AI`、`BOSS_MOVES`、`ACT_APPLY`），流程只查表；數字放 `CFG` 或表，說明文字從數字產生。
- 工廠改了一律走 `facOp`（房主）／`facDo`（畫面），改完 `Fac.changed()` 廣播整個工廠；招式打中後呼叫 `applyFac(p, 打中的敵人, 招式代號)`。
- 新的招式變化加在 `UNLOCKS[角色][顏色]`（`keys` 哪招觸發、`vals` 兩級數值、`text` 說明、`run` 房主算），`node unlocks.js` 會自動測到。
- 新招式要能多人同步：出招判定在自己電腦（`stepPlayer` → `W.report`），效果在房主（`applyAct`）；隊友那邊的畫面只讀快照欄位（`packSnap`／`applySnap`）。
- 平常只在本機提交，不主動上傳；提交訊息不加 Claude 署名。

## 測試（在 `tests/`，第一次先 `npm install`）

- `node smoke.js --n=5 --team=blade,alch,guard`：電腦玩家打一整局（工廠挑分數最高的板塊放、房間隨機選），抓程式錯誤、看大概打多久、走過的路、解鎖了什麼、「幫隊友多打」多少。電腦不太會躲，真人應該比較強。
- `node shot.mjs [blade|alch|guard]`：真的 Chrome 用那個角色跑一段單人（工廠選板塊、用滑鼠旋轉和放下、第一間房、回工廠看航線、跳到王戰、第 2 階段）並截圖到 `tests/out/`。
- `node unlocks.js`：每個招式變化在「解鎖」和「沒解鎖」各打一次，結果要不一樣。
- `node coop.mjs`：兩個分頁真的連線（要網路，用 PeerJS 公用伺服器）：選角色、工廠同步（隊友選板塊、丟掉、放下）、跨邊界的同色區塊兩人都算、隊友出招打中、工廠效果生效、易傷／力量跨玩家加成、結算。
- 改了畫面要用 `shot.mjs` 截圖看過再回報。
