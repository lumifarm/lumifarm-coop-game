# 食農新日常・進階｜轉型之路

「食農新日常」的第二條遊戲路線。玩家透過分支對話，說服農食產業鏈上的利害關係人；每一關看「信任度」決定勝負，整局由「帳本」判定這場轉型是否公平。

> 農食轉型不能只要求農民改變：三關都說服成功，而且每個角色都有調整、也都有得到，才算公正轉型。

完整規格見 [docs/SPEC.md](docs/SPEC.md)。網址 https://game.lumifarm.org/advanced/ 。初階「從產地到餐桌」在同一個 repo 的 [basic/](../basic/)；上方的關卡切換列與合作社小百科放在 [shared/](../shared/)。

## 遊戲內容

你是**小光**，光農合作社群的創始人：沒有自有土地、在附近承租小塊地耕種，認識一些消費者與生產者，也同時接觸農務與通路第一線。你看過太多人合作又因利益衝突而分開，於是開始記一本「轉型帳本」，讓大家一起看清楚實際的困境。

1. **序章：建立在地社群**：依序拜訪農場、據點、通路、地方社群。序章不會輸，但結束時的信任度決定關係：≥ 60「夥伴」、≤ 30「疏遠」，之後在路線上相遇時開局信任度 ±10。可以跳過。
2. **選一條路線**：
   - 🥬 定期共同購買（3 關）：農友 → 據點 → 消費者
   - 🍱 定期辦理食農教育（3 關）：學校 → 通路與團膳 → 公部門
   - 📑 與公部門申請計畫（四方共同對話平台，4 關）：地方社群 → 農友 → 據點 → 公部門。和地方社群共同提案、讓農友與據點成為夥伴，最後通過公部門的計畫審查，並說清楚補助結束後平台怎麼自己走下去
3. **五種結局**（依序判定）：

| 結局 | 條件 |
| --- | --- |
| 🥀 各自散去 | 任一關沒談成 |
| 🏢 被收編 | 通路或公部門拿到的比付出多 15 以上 |
| 🔥 一個人的合作社 | 小光自己的負擔 ≥ 20 |
| 🎭 表面成功 | 有人負擔 ≥ 20，或路線上有人付出不到 5 |
| 🌾 公正轉型 | 以上皆否：每個人都有調整、也都有得到 |

**隨機元素**（讓每一局都不一樣）：

- 每個對話節點有 5–6 句選項，每次隨機抽 4 句，至少保留一句好選項。
- 對方的台詞與反應有多個版本。
- 每次選擇的信任度多一個 ±5 的「臨場反應」。
- 每關最多一次「突發狀況」（颱風、里長轉發、臨時少人手……），會影響信任度或帳本。

## 怎麼開

- **一般模式**：直接開網址，手機單手可玩。
- **主持模式**：網址加上 `?mode=host`，投影到電視給現場舉牌投票用。
  - 字體放大、選項前有大字母 A–D
  - 選擇後的回饋會停住，按「下一步」才繼續
  - 鍵盤：`A`–`D` 選擇選項，空白鍵進入下一步

進度與結局收集會暫存在瀏覽器（localStorage），重新整理後可以從首頁「繼續上次的進度」。不收集任何個人資料，也不串接任何外部服務。

## 本機開發

需要 Node.js 22 以上，沒有任何相依套件，不用 `npm install`。

```bash
npm start                 # 本機預覽整個網站 http://localhost:8080/advanced/
npm test                  # 單元測試（信任度、事件卡、結局判定、CSV 匯入）
npm run import-dialogues  # 把 content/*.csv 匯入成 data/dialogues/*.json
```

遊戲會從 `data/` 讀 JSON，所以要透過網頁伺服器開啟（GitHub Pages 或 `npm start`），直接雙擊 index.html 會讀不到資料。

## 專案結構

```
index.html                 進入點
css/style.css              樣式（配色與字型沿用初階）
js/engine.js               遊戲引擎：信任度、帳本、事件卡、結局判定（瀏覽器與 Node 共用）
js/data.js                 從 data/ 讀取內容
js/ui.js                   畫面渲染
js/main.js                 流程控制、主持模式、鍵盤快捷鍵、進度暫存
data/                      所有遊戲內容（改這裡不需要改程式）
  config.json              全域數值：門檻、隨機幅度、突發機率、關係加成、收編條件…
  strategies.json          6 種說服策略
  stakeholders.json        8 個角色與在意卡（含策略好感值）
  prologue.json            序章的四次拜訪
  missions.json            三條路線；關卡可用 passThreshold 覆寫門檻
  events.json              事件卡（負擔過重時觸發）
  incidents.json           突發狀況（對話中隨機發生）
  endings.json             五種結局文案
  texts.json               小光的故事、怎麼玩、反思問題等介面文字
  dialogues/<關卡>.json    一個關卡一個檔案（由 CSV 匯入產生）
content/
  01_小光劇本初稿.csv      所有對話的來源檔，可以直接用試算表編輯
  examples/example.csv     CSV 範例（不會被自動匯入）
tools/import-dialogues.js  CSV 匯入腳本
tools/serve.js             本機預覽伺服器
test/                      單元測試
```

## 內容怎麼改

- **數值**（門檻、開局信任度、事件觸發值）：改 `data/config.json`。
- **好感值**：改 `data/stakeholders.json` 的 `affinity`。信任度變化不存在對話資料裡，而是由引擎即時計算「選項基礎值 ＋ 對象好感值」，所以改好感值不用動每個選項。
- **對話**：改 `content/01_小光劇本初稿.csv` 後執行 `npm run import-dialogues`。不要直接改 `data/dialogues/*.json`，下次匯入會被 CSV 蓋掉（有測試會檢查兩邊是否同步）。
- **場景插圖**：放在 `images/`，路徑寫在資料檔裡：對象的通用場景圖是 `stakeholders.json` 的 `scene`（同一個對象的每一關都自動帶入）；想幫某一關換專屬插圖，就在 `missions.json` 或 `prologue.json` 的那一關加上 `scene`。路線封面是 `missions.json` 的 `scene`，結局圖是 `endings.json` 的 `image`，首頁圖是 `texts.json` 的 `homeScene`。圖片統一用 16:9 橫幅 webp；讀不到的圖會自動隱藏，不影響遊戲。其中 `self`、`producer`、`consumer`、`internal`、`both` 五張沿用自初階。
- **台詞多版本**：`line` 和 `reaction` 欄位用 `||` 分隔，例如 `你找我有什麼事？||又是來談合作的？`，遊戲會隨機挑一個。
- **隨機幅度**：`config.json` 的 `trustJitter`（臨場反應 ±）、`optionsShown`（每次顯示幾句）、`goodOptionMin`（好選項的門檻）、`incidentChance`（每回合突發狀況機率）。
- **待補節點**：`{ "id": "m1_l2_n2", "todo": true }` 代表還沒有內容，引擎走到這裡會直接結束關卡。CSV 匯入同 id 的節點後就會取代它。

### 工作坊對話匯入流程

1. 記錄員把對話寫進 Google 試算表，一列一個選項，欄位同 [content/examples/example.csv](content/examples/example.csv)：
   `level_id,node_id,speaker,line,option_id,strategy,option_text,base,ledger,reaction,next,source,realism`
2. `ledger` 用分號分隔多筆，格式 `角色.欄位±數值`，例如 `consumer.cost+5;venue.benefit+5`。
3. 下載成 CSV 放到 `content/`，執行 `npm run import-dialogues`（先加 `-- --dry-run` 可以只檢查不寫檔）。
4. 報告會列出每個關卡新增、修改幾個節點；有錯誤時會標出 CSV 列號，而且不會寫入任何檔案。
5. 本機試玩新節點，確認數值合理後 commit、push，GitHub Pages 會自動更新。

匯入腳本會檢查：策略與帳本角色都存在、`next` 都指向存在的節點、每個關卡都有從開場走得到的結束節點、同一節點的台詞是否一致。

## 目前進度與和規格的差異

- 三條路線與序章都可以完整遊玩。除了共購路線關卡一（改編自與青農的真實對話），其他對話都是劇本初稿（`realism: 想像`），等工作坊的對話紀錄進來後用 CSV 替換或補充。
- 規格原本的三種結局擴充為五種；玩家固定扮演小光（原規格任務三由消費者說服組織者，改為小光自己也要公開營運費）。
- 新增角色 `community`（地方社群／社區發展協會）。
- 共購路線關卡二、三已補齊節點，門檻回到 70。

### 平衡（模擬 5,000 局的結果）

| 玩法 | 常見結局 |
| --- | --- |
| 亂選 | 九成以上「各自散去」 |
| 只挑信任度最高的選項 | 多半是「一個人的合作社」：最好說服的話，往往是小光自己把成本扛下來 |
| 同時注意帳本、讓每個人都有付出也有得到 | 約五到八成能達到「公正轉型」 |

這正是遊戲想傳達的：談成和公平是兩件事。
- 已併入 game.lumifarm.org（`lumifarm/lumifarm-coop-game` 的 advanced/），舊網址 lumifarm.github.io/lumifarm-transition-game 會自動轉到這裡。
