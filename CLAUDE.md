# 機關盡出（打王原型）

新的多人動作 Rogue（取代 `桌面\space_rogue`）。方向、定義、還沒決定的事、不採用的想法都在 `設計方向.md`（表格和定義只有使用者能改）；改玩法前先讀。

現在的程式：Sephiria 式戰鬥＋3 個角色（劍士、毒師、守衛）＋共用狀態，兩波小怪接蟲母。下一步：工廠＝升級系統（含超載、保險絲、連動機），見 `設計方向.md`。

## 檔案

`index.html` 依序載入 `js/*.js`（共用全域範圍）：
| 檔案 | 內容 |
|---|---|
| `config.js` | 所有數值 `CFG`（含共用狀態 `CFG.STATUS`）、小工具 |
| `chars.js` | 角色表 `CHARS`（左鍵、右鍵的數值和說明） |
| `sim.js` | 戰鬥模擬 `W`：傷害、狀態、自己的角色（`stepPlayer`，在自己電腦算）、套用招式（`applyAct`，房主算）。不碰畫面和網路 |
| `enemies.js` | 小怪表 `ENEMIES`、行動 `ENEMY_AI`、波次 `WAVES` |
| `boss.js` | 蟲母招式表 `BOSS_MOVES`、`updateBoss` |
| `net.js` | PeerJS 連線、快照（房主跑世界；隊友自己算移動和出招打中誰，送 `act` 給房主套用） |
| `input.js` / `render.js` / `ui.js` / `main.js` | 操作、畫面＋特效＋HUD、選單／選角色／結算、每幀流程 |

## 規則

- 一律繁體中文；問問題時每個名稱都說明，只列推薦的選項。直接做、做完回報。
- 同類東西的差別寫在表裡（`CHARS`、`ENEMIES`／`ENEMY_AI`、`BOSS_MOVES`、`ACT_APPLY`），流程只查表；數字放 `CFG` 或表，說明文字從數字產生。
- 新招式要能多人同步：出招判定在自己電腦（`stepPlayer` → `W.report`），效果在房主（`applyAct`）；隊友那邊的畫面只讀快照欄位（`packSnap`／`applySnap`）。
- 平常只在本機提交，不主動上傳；提交訊息不加 Claude 署名。

## 測試（在 `tests/`，第一次先 `npm install`）

- `node smoke.js --n=5 --team=blade,alch,guard`：電腦玩家打一整局，抓程式錯誤、看大概打多久、「幫隊友多打」多少。電腦不太會躲，真人應該比較強。
- `node shot.mjs [blade|alch|guard]`：真的 Chrome 用那個角色跑一段單人戰鬥（小怪、王、第 2 階段）並截圖到 `tests/out/`。
- `node coop.mjs`：兩個分頁真的連線（要網路，用 PeerJS 公用伺服器）：選角色、隊友出招打中、易傷／力量跨玩家加成、結算。
- 改了畫面要用 `shot.mjs` 截圖看過再回報。
