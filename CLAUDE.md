# 機關盡出（打王原型）

新的多人動作 Rogue（取代 `桌面\space_rogue`）。方向、定義、還沒決定的事、不採用的想法都在 `設計方向.md`（表格和定義只有使用者能改）；改玩法前先讀。

現在的程式：Sephiria 式戰鬥（劍士、守衛近身；毒師遠程佈毒、引爆要靠近；部分小怪專找後排）＋共用狀態＋工廠（升級系統，子機產線：每間打完拿模組，機體＝子機怎麼動、感應器＝自己做什麼動作時出手、酬載＝放出什麼狀態；組好的子機跟著玩家打，第 1 章最多 2 台、第 2 章 3 台）＋航線（2 章，每章 5 間後打王：蟲母、鑽地巨蟲；每次從 3 間選 1 間：戰鬥、精英、整修、商店、事件）＋全隊共用零件（商店、事件、拆模組）＋機關盡出（試做版：王戰按 Q，自己所有子機全力發動，之後這場王戰子機停機）＋音效。超載先拿掉（之後再說）。還沒做：局外成長（未定）。

## 檔案

`index.html` 依序載入 `js/*.js`（共用全域範圍）：
| 檔案 | 內容 |
|---|---|
| `config.js` | 所有數值 `CFG`（含共用狀態 `CFG.STATUS`）、小工具 |
| `chars.js` | 角色表 `CHARS`（左鍵、右鍵的數值和說明） |
| `sim.js` | 戰鬥模擬 `W`：傷害、狀態、自己的角色（`stepPlayer`，在自己電腦算）、套用招式（`applyAct`，房主算）。不碰畫面和網路 |
| `enemies.js` | 小怪表 `ENEMIES`（含自爆蟲、跳蟲）、行動 `ENEMY_AI`、房間種類 `ROOM_TYPES`（含商店、事件、王）、做房間（`makeRoom`／`makeChoices`／`bossRoom`）、分批放蟲 |
| `factory.js` | 工廠規則：工廠狀態 `Fac`（每人的子機 `drones`、手上的模組、獎勵、走過的房間 `rooms`、下一間的選項 `next`）、獎勵怎麼出 `makeOffer`、裝的規則 `canInstall`、操作表 `FAC_OPS`（隊友送 `fop` 給房主）、商店 `makeShop`、事件表 `EVENTS`、進出工廠和房間（`enterFactory`／`leaveFactory`；打完王進下一章）、電腦組子機 `facAuto` |
| `drones.js` | 子機：模組表 `BODIES`（機體）、`SENSORS`（感應器）、`PAYLOADS`（酬載）、說明文字 `droneText`、戰鬥中的子機（`spawnDrones`／`updateDrones`，房主算）、觸發 `droneTrigger`、機關盡出 `allOut` |
| `boss.js` | 王的表 `BOSSES`（每隻王的數值和招式 `moves`：蟲母、鑽地巨蟲），`updateBoss` 只查表；章跟王的對應在 `CFG.CHAPTERS` |
| `net.js` | PeerJS 連線、快照（房主跑世界；隊友自己算移動和出招打中誰，送 `act` 給房主套用） |
| `sfx.js` | 音效（WebAudio 合成）：`SFX_TABLE` 聲音、`SFX_EVENT` 特效事件對到哪個聲音；M 靜音 |
| `input.js` / `render.js` / `ui.js` / `factory_ui.js` / `main.js` | 操作、戰鬥畫面＋特效＋HUD、選單／選角色／結算、工廠畫面和面板、每幀流程 |

## 規則

- 一律繁體中文；問問題時每個名稱都說明，只列推薦的選項。直接做、做完回報。
- 同類東西的差別寫在表裡（`CHARS`、`ENEMIES`／`ENEMY_AI`、`BOSSES`、`BODIES`／`SENSORS`／`PAYLOADS`、`ROOM_TYPES`、`EVENTS`、`ACT_APPLY`、`SFX_TABLE`），流程只查表；數字放 `CFG` 或表，說明文字從數字產生。
- 工廠改了一律走 `facOp`（房主）／`facDo`（畫面），改完 `Fac.changed()` 廣播整個工廠；招式打中後呼叫 `droneTrigger(p, 打中的敵人, 招式代號)`（衝刺、被打也會呼叫）。
- 新的模組加在 `BODIES`／`SENSORS`／`PAYLOADS`（數值和 `text` 說明放表裡），`tests/drones.js` 要加一項測它真的有作用。
- 新招式要能多人同步：出招判定在自己電腦（`stepPlayer` → `W.report`），效果在房主（`applyAct`）；隊友那邊的畫面只讀快照欄位（`packSnap`／`applySnap`）。
- 平常只在本機提交，不主動上傳；提交訊息不加 Claude 署名。

## 測試（在 `tests/`，第一次先 `npm install`）

- `node smoke.js --n=5 --team=blade,alch,guard`：電腦玩家打一整局（工廠先湊齊能動的子機再多裝酬載、房間隨機選），抓程式錯誤、看大概打多久、走過的路、組了什麼子機、子機打了多少、「幫隊友多打」多少。電腦不太會躲，真人應該比較強。
- `node shot.mjs [blade|alch|guard]`：真的 Chrome 用那個角色跑一段單人（工廠選模組、用滑鼠點組裝台裝上去、第一間房、回工廠看航線、跳到王戰、第 2 階段、機關盡出、第 2 章工廠＋商店＋事件、鑽地巨蟲）並截圖到 `tests/out/`。
- `node drones.js`：每種機體、感應器、酬載都要真的有作用（跟沒有比結果不一樣、裝兩個更強）、盾牆擋子彈、不完整的子機不出動、機關盡出。
- `node systems.js`：開局組子機、零件、商店、拆模組、每個事件選項、換章（子機多一台、換王）、鑽地、自爆蟲、跳蟲。
- `NOQ=1 node smoke.js …`：電腦玩家不按機關盡出（比較有沒有差）。
- `node coop.mjs`：兩個分頁真的連線（要網路，用 PeerJS 公用伺服器）：選角色、工廠同步（隊友選模組、丟掉、用滑鼠組子機）、隊友出招打中、隊友的子機在房主那邊生效、易傷／力量跨玩家加成、隊友機關盡出、換章同步、隊友在商店買東西、結算。
- `node coop3.mjs`：三個分頁連線：子機三邊同步、隊友出右鍵觸發別人的子機、事件同步、三人都準備才出發、兩個隊友都打得到、王的血量照人數、兩章打完三邊都看到結算。
- 改了畫面要用 `shot.mjs` 截圖看過再回報。
