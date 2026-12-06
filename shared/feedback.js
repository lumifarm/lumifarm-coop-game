// 遊戲意見回饋：經光農的寄信中繼站（Cloudflare Worker）寄到 info@lumifarm.org。
//
// 為什麼不直接用 EmailJS：寄信服務的金鑰不能放在公開的網頁裡，所以統一由中繼站寄信。
// 中繼站只接受從 game.lumifarm.org 送來、而且通過 Cloudflare Turnstile 防機器人驗證的回饋，
// 收件人和主旨開頭都由中繼站寫死，這裡改不了。
//
// 用法：
//   const bot = LumifarmFeedback.mountBotCheck(容器, { onLoadError })  // 打開回饋表單時
//   const result = await LumifarmFeedback.send({ subject, replyTo, lines, turnstileToken: bot.getToken() })
//   bot.reset()  // 驗證碼只能用一次，每次送出後重新驗證
(function () {
  const MAILER_URL = "https://lumifarm-mailer.fancy-sea-a155.workers.dev/send";
  // Cloudflare 後台 Turnstile 小工具的「網站金鑰」，本來就是公開的，不是秘密（和報名系統共用）
  const TURNSTILE_SITE_KEY = "0x4AAAAAAGhPPXta19kEXTtB";
  const TURNSTILE_ACTION = "game-feedback";
  const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__lumifarmTurnstileReady";
  const LOAD_TIMEOUT_MS = 15000;

  const ERROR_REASONS = {
    bot_check_failed: "防機器人驗證沒有通過，請重新驗證後再送一次",
    bad_kind: "寄信服務不接受這個網址送出的回饋",
    forbidden_origin: "寄信服務不接受這個網址送出的回饋",
    server_not_configured: "寄信服務還沒設定好",
    send_failed: "寄信服務暫時無法寄出",
  };

  let loadingPromise = null;

  // 只有打開回饋表單時才載入 Cloudflare 的程式
  function loadTurnstile() {
    if (window.turnstile) return Promise.resolve(window.turnstile);
    if (loadingPromise) return loadingPromise;
    loadingPromise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => fail(new Error("timeout")), LOAD_TIMEOUT_MS);
      function fail(err) {
        clearTimeout(timer);
        loadingPromise = null; // 下次打開表單可以再試一次
        reject(err);
      }
      window.__lumifarmTurnstileReady = () => {
        clearTimeout(timer);
        resolve(window.turnstile);
      };
      const s = document.createElement("script");
      s.src = SCRIPT_URL;
      s.async = true;
      s.onerror = () => {
        s.remove();
        fail(new Error("load_failed"));
      };
      document.head.appendChild(s);
    });
    return loadingPromise;
  }

  // 在 container 裡放驗證框，回傳 { getToken, reset, remove }
  function mountBotCheck(container, { onLoadError = () => {} } = {}) {
    let widgetId = null;
    let removed = false;

    loadTurnstile()
      .then((turnstile) => {
        if (removed || !container.isConnected) return;
        widgetId = turnstile.render(container, {
          sitekey: TURNSTILE_SITE_KEY,
          action: TURNSTILE_ACTION,
          language: "zh-tw",
          theme: "light",
        });
      })
      .catch(() => {
        if (!removed) onLoadError();
      });

    return {
      getToken() {
        if (widgetId === null || !window.turnstile) return "";
        return window.turnstile.getResponse(widgetId) || "";
      },
      reset() {
        if (widgetId !== null && window.turnstile) window.turnstile.reset(widgetId);
      },
      remove() {
        removed = true;
        if (widgetId !== null && window.turnstile) window.turnstile.remove(widgetId);
        widgetId = null;
      },
    };
  }

  // 回傳 { ok: true } 或 { ok: false, reason }，不會丟出錯誤
  async function send({ subject, replyTo, lines, turnstileToken }) {
    let res;
    try {
      res = await fetch(MAILER_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "game-feedback",
          subject: String(subject || ""),
          reply_to: String(replyTo || ""),
          lines: Array.isArray(lines) ? lines.map(String) : [],
          turnstile_token: String(turnstileToken || ""),
        }),
      });
    } catch (e) {
      return { ok: false, reason: "連不到寄信服務，請確認網路連線後再試" };
    }
    if (res.ok) return { ok: true };
    let data = {};
    try {
      data = await res.json();
    } catch (e) {}
    return { ok: false, reason: ERROR_REASONS[data.error] || `寄信服務回傳錯誤（${res.status}）` };
  }

  window.LumifarmFeedback = { mountBotCheck, send, CONTACT_EMAIL: "info@lumifarm.org" };
})();
