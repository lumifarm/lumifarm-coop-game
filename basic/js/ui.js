// 畫面渲染：把 state / content 轉成 HTML 字串
(function () {
  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[c]);
  }

  function metricsBarHTML(state, deltas) {
    const keys = window.GameEngine.METRIC_KEYS;
    const labels = window.GameEngine.METRIC_LABELS;
    return keys
      .map((key) => {
        const value = state.metrics[key];
        const level = value <= 20 ? "danger" : value <= 40 ? "warn" : "ok";
        const delta = deltas ? deltas[key] : null;
        const deltaHTML =
          delta
            ? `<span class="delta-badge ${delta > 0 ? "delta-badge--up" : "delta-badge--down"}">${
                delta > 0 ? "+" : ""
              }${delta}</span>`
            : "";
        const pulseClass = delta ? (delta > 0 ? " metric--pulse-up" : " metric--pulse-down") : "";
        const evalText = window.GameEngine.evaluateMetric(key, value);
        return `
          <div class="metric metric--${level}${pulseClass}">
            <div class="metric-label"><span>${labels[key]}</span>${deltaHTML}</div>
            <div class="metric-track"><div class="metric-fill" style="width:${value}%"></div></div>
            <div class="metric-value">${value}</div>
            <div class="metric-eval">${escapeHtml(evalText)}</div>
          </div>`;
      })
      .join("");
  }

  function progressHTML(state) {
    const acts = window.GAME_CONTENT.acts;
    return `<div class="progress">${acts
      .map((act, i) => {
        const cls = i < state.actIndex ? "done" : i === state.actIndex ? "current" : "";
        const icon = act.icon ? `${act.icon} ` : "";
        return `<span class="progress-step ${cls}">${icon}${escapeHtml(act.title)}</span>`;
      })
      .join('<span class="progress-sep">→</span>')}</div>`;
  }

  // 進階「轉型之路」放在同一個網站的 advanced/ 資料夾；主持模式時一起帶過去
  const ADVANCED_URL = "../advanced/" + (location.search.includes("mode=host") ? "?mode=host" : "");

  // 開局第一個畫面上方的關卡選擇：初階（目前這個遊戲）與進階並列。進階不上鎖，只建議先玩初階
  function routeSwitchHTML() {
    return `
      <nav class="route-switch" aria-label="選擇關卡">
        <div class="route-tile route-tile--current">
          <span class="route-tile-badge">初階・你在這裡</span>
          <strong>🌾 從產地到餐桌</strong>
          <span class="route-tile-desc">扮演合作社發起人，走過結識夥伴到共同信貸的四個階段。</span>
        </div>
        <a class="route-tile route-tile--link" href="${ADVANCED_URL}">
          <span class="route-tile-badge">進階・玩過初階再挑戰</span>
          <strong>🤝 轉型之路 →</strong>
          <span class="route-tile-desc">說服農友、據點、學校與公部門，用轉型帳本看看談成了是不是就公平。</span>
        </a>
      </nav>`;
  }

  function introHTML(act) {
    return `
      <section class="card card--intro">
        <div class="card-icon">${act.icon || ""}</div>
        <h2>${escapeHtml(act.title)}</h2>
        <p>${escapeHtml(act.intro)}</p>
        <button class="btn btn--primary" data-action="continue">開始這個階段</button>
      </section>`;
  }

  function outroHTML(act, route) {
    const text = (route && act.outroByRoute && act.outroByRoute[route]) || act.outro;
    return `
      <section class="card card--outro">
        <div class="card-icon">${act.icon || ""}</div>
        <h2>${escapeHtml(act.title)}・階段小結</h2>
        <p>${escapeHtml(text)}</p>
        <button class="btn btn--primary" data-action="continue">繼續</button>
      </section>`;
  }

  // 選項按鈕故意不顯示指標增減——結果只在按下之後才揭曉，避免玩家為了衝數值而選擇，
  // 而是真的憑情境判斷做決定。
  function optionsHTML(options) {
    return options
      .map(
        (opt, i) =>
          `<button class="btn btn--option" data-action="choose" data-index="${i}">${escapeHtml(opt.label)}</button>`
      )
      .join("");
  }

  const SPEAKER_META = {
    producer: { icon: "👨‍🌾", label: "小光 × 生產者" },
    consumer: { icon: "🛒", label: "小光 × 消費者" },
    internal: { icon: "🧑‍🤝‍🧑", label: "小光 × 社員／理監事" },
    both: { icon: "👨‍🌾🛒", label: "小光 × 生產者與消費者" },
    self: { icon: "💭", label: "小光的內心抉擇" },
  };

  // 每種對話類型的通用場景插圖，事件若沒有自己的 sceneImage 就會用這張。
  const SPEAKER_SCENE_IMAGE = {
    producer: "public/scenes/producer.webp",
    consumer: "public/scenes/consumer.webp",
    internal: "public/scenes/internal.webp",
    both: "public/scenes/both.webp",
    self: "public/scenes/self.webp",
  };

  function sceneTagHTML(speaker) {
    const meta = SPEAKER_META[speaker];
    if (!meta) return "";
    return `<div class="scene-tag"><span class="scene-tag-icon">${meta.icon}</span><span>${escapeHtml(
      meta.label
    )}</span></div>`;
  }

  // 場景插圖：優先用事件自己的 sceneImage（未來可以補特定事件的專屬插圖），
  // 沒有的話退回該對話類型的通用場景圖。圖片載入失敗時直接移除，避免出現破圖示。
  function sceneImageHTML(item) {
    const src = item.sceneImage || SPEAKER_SCENE_IMAGE[item.speaker];
    if (!src) return "";
    return `<img class="scene-image" src="${escapeHtml(src)}" alt="" onerror="this.remove()" />`;
  }

  function eventHTML(event) {
    return `
      <section class="card card--event">
        ${sceneImageHTML(event)}
        ${sceneTagHTML(event.speaker)}
        <h3>${escapeHtml(event.title)}</h3>
        <p class="situation">${escapeHtml(event.situation)}</p>
        <div class="options">${optionsHTML(event.options)}</div>
      </section>`;
  }

  function quizHTML(quiz) {
    return `
      <section class="card card--quiz">
        ${sceneImageHTML(quiz)}
        <div class="quiz-tag">民主健檢</div>
        ${sceneTagHTML(quiz.speaker)}
        <h3>${escapeHtml(quiz.title)}</h3>
        <p class="situation">${escapeHtml(quiz.situation)}</p>
        <div class="options">${optionsHTML(quiz.options)}</div>
      </section>`;
  }

  function feedbackHTML(feedback, unlockedEntries) {
    const unlockHTML = unlockedEntries.length
      ? `<div class="unlock-note">📖 解鎖百科：${unlockedEntries
          .map(
            (e) =>
              `<button type="button" class="unlock-link" data-action="open-glossary-entry" data-id="${e.id}">${escapeHtml(
                e.title
              )}</button>`
          )
          .join("、")}</div>`
      : "";
    return `
      <section class="card card--feedback">
        <p class="feedback-text">${escapeHtml(feedback)}</p>
        ${unlockHTML}
        <button class="btn btn--primary" data-action="continue">繼續</button>
      </section>`;
  }

  function endingHTML(ending, state, unlockedCount, routeLabel) {
    return `
      <section class="card card--ending card--ending-${ending.type}">
        <div class="card-icon">${ending.icon || ""}</div>
        <h2>${escapeHtml(ending.title)}</h2>
        ${routeLabel ? `<p class="ending-route">本局路線：${escapeHtml(routeLabel)}</p>` : ""}
        <p>${escapeHtml(ending.text)}</p>
        ${
          ending.advice
            ? `<div class="ending-advice">🔄 <strong>如何走向更好的結局：</strong>${escapeHtml(ending.advice)}</div>`
            : ""
        }
        ${
          ending.realWorld
            ? `<div class="ending-realworld">🌍 <strong>現實案例對照：</strong>${escapeHtml(ending.realWorld)}</div>`
            : ""
        }
        <div class="ending-metrics">${metricsBarHTML(state)}</div>
        <p class="ending-note">本局共解鎖 ${unlockedCount} 則合作社小百科條目。</p>
        <div class="ending-actions">
          <button class="btn btn--primary" data-action="restart">重新開始</button>
          <button class="btn btn--ghost" data-action="open-achievements">🏆 查看所有結局</button>
          <button class="btn btn--ghost" data-action="open-feedback">💬 留下你的回饋</button>
        </div>
        <a class="ending-route2" href="${ADVANCED_URL}">🤝 挑戰進階「轉型之路」：談成了，就公平了嗎？ →</a>
        <a class="lf-events-cta" href="https://checkin.lumifarm.org/#/events" target="_blank" rel="noopener">🌱 想實際體驗？看看光農近期活動 →</a>
      </section>`;
  }

  function achievementsHTML(achievedSet) {
    const endings = window.GameEngine.getAllEndings();
    return endings
      .map((e) => {
        const achieved = achievedSet.has(e.type);
        return `
          <div class="achievement-entry ${achieved ? "achievement-entry--done" : ""}">
            <div class="achievement-head">
              <span class="achievement-icon">${e.icon}</span>
              <h4>${escapeHtml(e.title)}</h4>
              <span class="achievement-status">${achieved ? "✓ 已達成" : "尚未達成"}</span>
            </div>
            <p>${escapeHtml(e.text)}</p>
            <p class="achievement-realworld">🌍 ${escapeHtml(e.realWorld)}</p>
          </div>`;
      })
      .join("");
  }

  function tutorialHTML(tutorial) {
    const paragraphs = tutorial.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("");
    return `
      ${paragraphs}
      <label class="tutorial-skip">
        <input type="checkbox" id="tutorial-skip-checkbox" />
        下次不要自動顯示這個教學
      </label>
      <button class="btn btn--primary" data-action="tutorial-start">${escapeHtml(tutorial.cta)}</button>`;
  }

  const FEEDBACK_CONFUSED_OPTIONS = [
    "數值/統計數字（例如消費者滿意度、出資額）",
    "合作社的專有名詞",
    "選項的後果/結局怎麼決定的",
    "遊戲玩法/操作",
    "都看得懂",
  ];

  function feedbackFormHTML() {
    const ratingButtons = [1, 2, 3, 4, 5]
      .map((n) => `<button type="button" class="rating-btn" data-action="rate" data-value="${n}">${n}</button>`)
      .join("");
    const confusedCheckboxes = FEEDBACK_CONFUSED_OPTIONS.map(
      (label) =>
        `<label class="feedback-checkbox"><input type="checkbox" value="${escapeHtml(label)}" />${escapeHtml(label)}</label>`
    ).join("");
    return `
      <p class="feedback-intro">這個遊戲有沒有讓你更了解合作社？你的想法能幫助我們把它做得更有趣、更貼近實際經營合作社的樣子。</p>
      <div class="feedback-field">
        <div class="feedback-label">這個遊戲好玩嗎？（1 分不好玩，5 分很好玩）</div>
        <div class="rating-group" id="rating-group">${ratingButtons}</div>
      </div>
      <div class="feedback-field">
        <label class="feedback-label" for="feedback-favorite">哪個部分最有趣，或最讓你想多了解合作社？</label>
        <textarea id="feedback-favorite" rows="2" placeholder="（選填）"></textarea>
      </div>
      <div class="feedback-field">
        <div class="feedback-label">遊戲中有沒有哪個地方看不懂？（可複選）</div>
        <div class="feedback-checkbox-group" id="feedback-confused-group">${confusedCheckboxes}</div>
      </div>
      <div class="feedback-field">
        <label class="feedback-label" for="feedback-confused-detail">能具體說是哪一項嗎？</label>
        <textarea id="feedback-confused-detail" rows="2" placeholder="（選填）"></textarea>
      </div>
      <div class="feedback-field">
        <label class="feedback-label" for="feedback-onechange">如果只能改一件事，你會改哪裡？</label>
        <textarea id="feedback-onechange" rows="2" placeholder="（選填）"></textarea>
      </div>
      <div class="feedback-field">
        <label class="feedback-label" for="feedback-nickname">暱稱</label>
        <input type="text" id="feedback-nickname" placeholder="（選填）" />
      </div>
      <div class="feedback-field">
        <label class="feedback-label" for="feedback-email">如果您想收到回覆說明，請留 Email</label>
        <input type="email" id="feedback-email" placeholder="（選填）" />
      </div>
      <div id="feedback-turnstile" class="feedback-turnstile"></div>
      <div class="feedback-actions">
        <button class="btn btn--primary" data-action="feedback-submit">送出回饋</button>
      </div>
      <p id="feedback-status" class="feedback-status" role="status"></p>
      <p class="feedback-note">送出後會直接寄到光農的信箱，只用來改進遊戲和回覆你，不會存進資料庫，也不會公開顯示。詳見<a href="https://www.lumifarm.org/privacy/" target="_blank" rel="noopener">隱私權與個資保護</a>。</p>`;
  }

  function feedbackSuccessHTML() {
    return `
      <div class="feedback-success">
        <p class="feedback-success-icon">🎉</p>
        <p>謝謝你的回饋！已經直接送到我們的信箱了。</p>
        <button class="btn btn--primary" data-action="close-feedback">關閉</button>
      </div>`;
  }

  function glossaryHTML(unlockedSet) {
    const entries = window.GLOSSARY;
    const ids = Object.keys(entries);
    if (unlockedSet.size === 0) {
      return `<p class="glossary-empty">還沒有解鎖任何條目，繼續遊玩來解鎖吧！</p>`;
    }
    return ids
      .filter((id) => unlockedSet.has(id))
      .map((id) => {
        const e = entries[id];
        return `<div class="glossary-entry" id="glossary-entry-${id}"><h4>${escapeHtml(e.title)}</h4><p>${escapeHtml(
          e.text
        )}</p><p class="glossary-source">資料來源：${escapeHtml(e.source)}</p></div>`;
      })
      .join("");
  }

  window.UI = {
    metricsBarHTML,
    progressHTML,
    introHTML,
    routeSwitchHTML,
    outroHTML,
    eventHTML,
    quizHTML,
    feedbackHTML,
    endingHTML,
    achievementsHTML,
    glossaryHTML,
    tutorialHTML,
    feedbackFormHTML,
    feedbackSuccessHTML,
  };
})();
