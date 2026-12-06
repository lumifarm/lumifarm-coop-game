# 食農新日常（game.lumifarm.org）

光農合作社群製作的合作社教育遊戲，分成兩關，放在同一個網站：

| 關卡 | 網址 | 資料夾 | 說明 |
|---|---|---|---|
| 首頁 | https://game.lumifarm.org/ | `index.html` | 兩關的入口、結局收集、主持模式說明 |
| 初階：從產地到餐桌 | https://game.lumifarm.org/basic/ | [basic/](basic/) | 扮演合作社發起人，走過四個階段。說明見 [basic/README.md](basic/README.md) |
| 進階：轉型之路 | https://game.lumifarm.org/advanced/ | [advanced/](advanced/) | 說服產業鏈上的各方，用轉型帳本判定公不公平。說明見 [advanced/README.md](advanced/README.md) |

進階不上鎖，首頁和初階只「建議」先玩初階。

## 共用的部分（[shared/](shared/)）

- `suite.js`／`suite.css`：每一頁最上方的關卡切換列（首頁、初階、進階），主持模式切換，初階的主持模式（字放大、選項標 A–D、鍵盤 A–D 選擇、空白鍵下一步；進階的主持模式寫在自己的程式裡）。每一頁在 `<html data-level="hub|basic|advanced">` 標明自己是哪一頁。
- `glossary.js`：合作社小百科。初階依遊戲進度解鎖；進階從上方的「📖 小百科」看全部條目。
- `feedback.js`：意見回饋。經光農的寄信中繼站（Cloudflare Worker，程式在 `lumifarm/lumifarm-event-checkin` 的 `worker/mailer.js`，類型 `game-feedback`）寄到 info@lumifarm.org，要先通過 Cloudflare Turnstile 防機器人驗證。網頁裡沒有任何寄信金鑰。

## 分享資訊與圖示

- 三頁的 `<head>` 都有分享用的標題、說明、預覽圖（Open Graph），分享到 LINE、Facebook 會顯示預覽卡片。預覽圖在 `shared/og/`（1200×630）。
- 網站圖示：`shared/icon.svg`（瀏覽器分頁）、根目錄的 `favicon.ico` 與 `apple-touch-icon.png`（iPhone 加到主畫面）、`shared/icon-192.png`／`icon-512.png`（Android）、`shared/site.webmanifest`。
- 首頁有 schema.org 的 VideoGame 結構化資料；`robots.txt` 與官網政策相同（放行搜尋與 AI 即時引用，不放行訓練爬蟲），`sitemap.xml` 列出三頁。
- 改了遊戲內容（結局數、路線數）時，預覽圖上的文字也要重做。

## 資料與隱私

不用登入。意見回饋的暱稱與 Email 是選填，送出後直接寄到光農信箱，不存進資料庫。遊戲進度與結局收集只存在玩家瀏覽器的 localStorage：

- 初階：`lumifarm_coop_game_achievements`（結局）、`lumifarm_coop_game_skip_tutorial`
- 進階：`lumifarm_transition_game_progress`（進度）、`lumifarm_transition_game_endings`（結局）

首頁的結局收集直接讀這幾個值。兩關在同一個網址底下，所以讀得到彼此的紀錄。

## 本機預覽與測試

```
cd advanced
npm start      # http://localhost:8080/ （服務整個網站）
npm test       # 進階的規則測試
```

## 部署

推到 `main` 由 Cloudflare Pages（專案 `lumifarm-coop-game`，不需建置）自動上線，約 1 分鐘，網域 `game.lumifarm.org` 在 Cloudflare 後台設定。

- `_headers`：回應標頭（HSTS、只允許自己和官網嵌入等）。同一個標頭不要在兩條規則重複設定，Cloudflare 會用逗號合併成無效值。
- `404.html`：網址打錯時顯示，沒有這個檔 Cloudflare 會把所有網址都回傳首頁。
- 流量統計：Cloudflare 對整個 lumifarm.org 網域自動加入 Web Analytics；`shared/suite.js` 的 `loadAnalytics()` 只在沒被自動加入時才補上。
