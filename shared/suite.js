// 食農新日常：初階、進階兩個遊戲共用的上方切換列、主持模式與合作社小百科。
// 每一頁在 <html data-level="hub|basic|advanced"> 標明自己是哪一頁，這支程式依此決定要顯示什麼。
// 不存任何個人資料；只讀 localStorage 裡兩個遊戲自己存的結局收集。
(function () {
  const root = document.documentElement;
  const level = root.dataset.level || "hub";
  const base = level === "hub" ? "./" : "../";
  const params = new URLSearchParams(location.search);
  const hostMode = params.get("mode") === "host";

  // 主持模式：放大字體、顯示 A–D 字母，方便投影帶活動（進階遊戲自己也會加，這裡重複加沒關係）
  if (hostMode) root.classList.add("host");

  const LEVELS = [
    { id: "basic", badge: "初階", name: "從產地到餐桌", href: base + "basic/" },
    { id: "advanced", badge: "進階", name: "轉型之路", href: base + "advanced/" },
  ];

  function withMode(href) {
    return hostMode ? href + "?mode=host" : href;
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  }

  // ---------- 上方切換列 ----------
  function buildBar() {
    const bar = document.createElement("nav");
    bar.className = "suite-bar";
    bar.setAttribute("aria-label", "食農新日常：切換關卡");
    const tabs = LEVELS.map((l) => {
      const current = l.id === level;
      return `<a class="suite-tab${current ? " is-current" : ""}" href="${withMode(l.href)}"${current ? ' aria-current="page"' : ""}><span class="suite-tab-badge">${l.badge}</span>${l.name}</a>`;
    }).join("");
    const hostToggle =
      level === "hub"
        ? ""
        : `<a class="suite-btn suite-btn--host" href="${hostMode ? "./" : "?mode=host"}" title="${hostMode ? "回到一般模式" : "投影帶活動用：字放大，鍵盤 A–D 選擇、空白鍵下一步"}">${hostMode ? "📱 一般模式" : "📺 主持模式"}</a>`;
    // 初階的頂部本來就有小百科按鈕（會依進度解鎖），這裡只在進階頁加
    const glossaryBtn = level === "advanced" && window.GLOSSARY ? `<button type="button" class="suite-btn" data-suite="glossary">📖 小百科</button>` : "";
    bar.innerHTML = `
      <div class="suite-inner">
        <a class="suite-home" href="${withMode(base)}">🌾 食農新日常</a>
        <div class="suite-tabs">${tabs}</div>
        <div class="suite-tools">${glossaryBtn}${hostToggle}</div>
      </div>`;
    document.body.insertBefore(bar, document.body.firstChild);
    bar.addEventListener("click", (e) => {
      if (e.target.closest('[data-suite="glossary"]')) openGlossary();
    });
  }

  // ---------- 合作社小百科（進階用，顯示全部條目） ----------
  let glossaryOverlay = null;

  function openGlossary() {
    if (!glossaryOverlay) {
      const entries = window.GLOSSARY || {};
      const items = Object.keys(entries)
        .map((id) => {
          const e = entries[id];
          return `<div class="suite-entry"><h4>${escapeHtml(e.title)}</h4><p>${escapeHtml(e.text)}</p>${
            e.source ? `<p class="suite-entry-source">資料來源：${escapeHtml(e.source)}</p>` : ""
          }</div>`;
        })
        .join("");
      glossaryOverlay = document.createElement("div");
      glossaryOverlay.className = "suite-overlay";
      glossaryOverlay.innerHTML = `
        <div class="suite-modal" role="dialog" aria-modal="true" aria-labelledby="suite-glossary-title">
          <div class="suite-modal-header">
            <h2 id="suite-glossary-title">📖 合作社小百科</h2>
            <button type="button" class="suite-close" aria-label="關閉">✕</button>
          </div>
          <div class="suite-modal-body">
            <p class="suite-note">初階遊戲裡一路解鎖的條目，全部收在這裡。</p>
            ${items}
          </div>
        </div>`;
      glossaryOverlay.addEventListener("click", (e) => {
        if (e.target === glossaryOverlay || e.target.closest(".suite-close")) closeGlossary();
      });
      document.body.appendChild(glossaryOverlay);
    }
    glossaryOverlay.hidden = false;
  }

  function closeGlossary() {
    if (glossaryOverlay) glossaryOverlay.hidden = true;
  }

  // ---------- 初階的主持模式鍵盤操作（進階遊戲自己有） ----------
  function bindBasicHostKeys() {
    const stage = document.getElementById("stage");
    if (!stage) return;
    document.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector(".modal-overlay:not([hidden])")) return; // 開著教學或小百科時不搶按鍵
      const target = e.target && e.target.closest ? e.target : document.body;
      if (target.closest("input, textarea, select")) return;
      if (e.key === " " || e.key === "Enter") {
        // 焦點在按鈕上時交給瀏覽器原生處理，避免同一次按鍵觸發兩次
        if (target.closest("button, a, summary")) return;
        const btn = stage.querySelector('[data-action="continue"]');
        if (btn) {
          e.preventDefault();
          btn.click();
        }
        return;
      }
      const idx = "abcd".indexOf(e.key.toLowerCase());
      if (idx >= 0) {
        const btn = stage.querySelectorAll('[data-action="choose"]')[idx];
        if (btn) btn.click();
      }
    });
  }

  // ---------- 光農網站列（頁尾最下方） ----------
  // 官網、活動報名、遊戲三個網站的頁尾都有同一排連結（順序、文字都一樣）。另外兩份在
  // lumifarm/lumifarm.org 的 layouts/partials/extend-footer.html 與 lumifarm/lumifarm-event-checkin
  // 的 index.html，改這裡要一起改。遊戲這份把「食農新日常遊戲」標成目前所在的網站。
  const NETWORK_LINKS = [
    ["官網", "https://www.lumifarm.org/"],
    ["活動報名", "https://checkin.lumifarm.org/"],
    ["食農新日常遊戲", "https://game.lumifarm.org/", true],
    ["光農電子報", "https://lumifarm.substack.com/"],
    ["隱私權與個資保護", "https://www.lumifarm.org/privacy/"],
    ["聯絡我們", "mailto:info@lumifarm.org"],
  ];

  function buildFooter() {
    const nav = document.createElement("nav");
    nav.className = "lf-network";
    nav.setAttribute("aria-label", "光農合作社群的網站");
    const items = NETWORK_LINKS.map(
      ([label, href, current]) => `<li><a href="${href}"${current ? ' aria-current="page"' : ""}>${label}</a></li>`
    ).join("");
    nav.innerHTML = `<p class="lf-network-title">🌱 光農合作社群的網站</p><ul>${items}</ul>`;
    document.body.appendChild(nav);
  }

  // ---------- Cloudflare Web Analytics（不用 Cookie 的總流量統計） ----------
  // 只算各頁瀏覽量和從哪個網站連過來（多少人從遊戲點到活動報名，要看報名系統那邊的「來源」），
  // 不記錄個別玩家，也不讀遊戲進度或回饋內容。TOKEN 是公開的網站代碼，不是密鑰；留空就不載入。
  // 和官網、報名系統共用 Cloudflare 後台的 lumifarm.org 統計。搬到 Cloudflare Pages 後，
  // Cloudflare 會自動在頁尾加入同一支統計程式，所以等頁面讀完、確定沒有才自己加，避免算兩次。
  const CF_ANALYTICS_TOKEN = "45f609750cf54e33b8e2a731fe363ca1";

  function loadAnalytics() {
    if (!CF_ANALYTICS_TOKEN || location.hostname !== "game.lumifarm.org") return;
    if (document.querySelector('script[src*="cloudflareinsights.com"]')) return;
    const s = document.createElement("script");
    s.defer = true;
    s.src = "https://static.cloudflareinsights.com/beacon.min.js";
    // 設定照抄 Cloudflare 自動加入時用的：有 version 才會回報到自己網站的 /cdn-cgi/rum，否則會被拒收
    s.dataset.cfBeacon = JSON.stringify({ version: "2024.11.0", token: CF_ANALYTICS_TOKEN, r: 1, spa: false });
    document.head.appendChild(s);
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeGlossary();
  });

  buildBar();
  buildFooter();
  if (hostMode && level === "basic") bindBasicHostKeys();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", loadAnalytics);
  else loadAnalytics();
})();
