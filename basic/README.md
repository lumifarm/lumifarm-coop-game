# 食農新日常・初階：從產地到餐桌的農業經濟民主之路

一個給完全不了解合作社的人玩的線上小遊戲。透過扮演生產者＋消費者合作社的發起人，在「結識夥伴 → 共同採購 → 共同銷售 → 共同信貸整合」四個階段中做抉擇，體會合作社如何經營、民主治理怎麼落實、又通常怎麼失敗。

內容改編自兩份文獻：簡報《從產地到餐桌：如何經濟民主》與論文《合作的艱難：勞動合作社的比較利益－以勞動者觀點出發》（皆為洪敬舒），所有情境與案例皆為改寫詮釋，非逐字引用。詳見 [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md)。

這是「初階」，網址 https://game.lumifarm.org/basic/ 。**進階「轉型之路」**在同一個 repo 的 [advanced/](../advanced/)。開局第一個畫面的關卡選擇與結局畫面都有連到進階，網址寫在 `js/ui.js` 的 `ADVANCED_URL`；上方的關卡切換列與合作社小百科放在 [shared/](../shared/)。

## 怎麼玩

不需要安裝任何工具，是純前端的靜態網頁：

- 在 repo 根目錄執行 `cd advanced && npm start`，開啟 http://localhost:8080/basic/ （直接雙擊 index.html 也能玩，但上方切換列的連結要透過伺服器才正常）。
- 或用任何靜態伺服器（例如 GitHub Pages）部署後開啟。

## 專案結構

```
index.html         進入點
css/style.css       樣式
js/content.js       四階段的事件與抉擇內容
../shared/glossary.js 合作社小百科條目（初階、進階共用）
js/state.js         指標運算、失敗與結局判定
js/ui.js            畫面渲染
js/main.js          遊戲流程控制
docs/GAME_DESIGN.md 完整設計文件
```

沒有建置流程、沒有相依套件，`js/` 內的檔案以一般 `<script>` 標籤依序載入。
