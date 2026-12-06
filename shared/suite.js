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

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeGlossary();
  });

  buildBar();
  if (hostMode && level === "basic") bindBasicHostKeys();
})();
