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

推到 `main` 由 GitHub Pages 自動上線，自訂網域寫在 `CNAME`。
