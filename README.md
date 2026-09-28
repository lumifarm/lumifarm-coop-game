# 食農新日常 2.0｜轉型之路

「食農新日常」的第二條遊戲路線。玩家透過分支對話，說服農食產業鏈上的利害關係人；每一關看「信任度」決定勝負，整局由「帳本」判定這場轉型是否公平。

> 農食轉型不能只要求農民改變：三關都說服成功，而且每個角色都有調整、也都有得到，才算公正轉型。

完整規格見 [docs/SPEC.md](docs/SPEC.md)。路線一在 [game.lumifarm.org](https://game.lumifarm.org/)（另一個 repo：`lumifarm/lumifarm-coop-game`）。

## 怎麼玩

- **一般模式**：直接開網址，手機單手可玩。
- **主持模式**：網址加上 `?mode=host`，投影到電視給現場舉牌投票用。
  - 字體放大、選項前有大字母 A–D
  - 選擇後的回饋會停住，按「下一步」才繼續
  - 鍵盤：`A`–`D` 選擇選項，空白鍵進入下一步

進度會暫存在瀏覽器（localStorage），重新整理後可以從首頁「繼續上次的進度」。不收集任何個人資料，也不串接任何外部服務。

## 本機開發

需要 Node.js 22 以上，沒有任何相依套件，不用 `npm install`。

```bash
npm start                 # 本機預覽 http://localhost:8080/
npm test                  # 單元測試（信任度、事件卡、結局判定、CSV 匯入）
npm run import-dialogues  # 把 content/*.csv 匯入成 data/dialogues/*.json
```

遊戲會從 `data/` 讀 JSON，所以要透過網頁伺服器開啟（GitHub Pages 或 `npm start`），直接雙擊 index.html 會讀不到資料。

## 專案結構

```
index.html                 進入點
css/style.css              樣式（配色與字型沿用路線一）
js/engine.js               遊戲引擎：信任度、帳本、事件卡、結局判定（瀏覽器與 Node 共用）
js/data.js                 從 data/ 讀取內容
js/ui.js                   畫面渲染
js/main.js                 流程控制、主持模式、鍵盤快捷鍵、進度暫存
data/                      所有遊戲內容（改這裡不需要改程式）
  config.json              全域數值：開局信任度、門檻、事件觸發值…
  strategies.json          6 種說服策略
  stakeholders.json        7 個角色與在意卡（含策略好感值）
  missions.json            任務卡與路線；關卡可用 passThreshold 覆寫門檻
  events.json              事件卡
  endings.json             三種結局文案
  texts.json               首頁說明、反思問題等介面文字
  dialogues/<關卡>.json    一個關卡一個檔案
content/                   工作坊的 CSV 放這裡
  examples/example.csv     CSV 範例（不會被自動匯入）
tools/import-dialogues.js  CSV 匯入腳本
tools/serve.js             本機預覽伺服器
test/                      單元測試
```

## 內容怎麼改

- **數值**（門檻、開局信任度、事件觸發值）：改 `data/config.json`。
- **好感值**：改 `data/stakeholders.json` 的 `affinity`。信任度變化不存在對話資料裡，而是由引擎即時計算「選項基礎值 ＋ 對象好感值」，所以改好感值不用動每個選項。
- **對話**：用下面的 CSV 流程，或直接改 `data/dialogues/*.json`。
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

- 任務一「每兩週共購分裝」可完整遊玩；任務二、三已建立任務卡與路線，顯示「即將推出」。
- 關卡二、三目前只有開場節點（骨架）。**骨架期門檻設為 50（規格原為 55）**：規格的 55 會讓觸發事件卡（開局 −10）後的關卡變成必敗，改為 50 後選最好的選項剛好過關、次好的選項會失敗。補齊工作坊內容後，把 `data/missions.json` 裡這兩關的 `passThreshold` 刪掉即回到全域的 70。
- 部署為獨立 repo，尚未接到 game.lumifarm.org 首頁。
