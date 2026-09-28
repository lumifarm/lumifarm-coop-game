// 畫面渲染：把 state / data 轉成 HTML 字串
(function () {
  const LETTERS = ["A", "B", "C", "D", "E", "F"];

  function escapeHtml(str) {
    return String(str == null ? "" : str).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[c]);
  }

  function signed(n) {
    return n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "±0";
  }

  function roleName(data, id) {
    const s = data.stakeholdersById[id];
    return s ? s.short : id;
  }

  function roleLabel(data, id) {
    const s = data.stakeholdersById[id];
    return s ? `${s.icon} ${s.short}` : id;
  }

  function nextButton(label) {
    return `<button class="btn btn--primary btn--next" data-action="next">${escapeHtml(label || "下一步")}<span class="host-only key-hint">空白鍵</span></button>`;
  }

  // ---------- 首頁與任務選擇 ----------

  function homeHTML(data, { hasSave, hostMode }) {
    const t = data.texts;
    const steps = (t.howToPlay || []).map((s) => `<li>${escapeHtml(s)}</li>`).join("");
    return `
      <section class="card card--home">
        <div class="route-badge">路線二</div>
        <h2>${escapeHtml(t.title)}</h2>
        <p class="tagline">${escapeHtml(t.tagline)}</p>
        <p>${escapeHtml(t.intro)}</p>
        <h3>怎麼玩</h3>
        <ol class="how-to">${steps}</ol>
        <div class="stack">
          ${hasSave ? `<button class="btn btn--primary" data-action="resume">繼續上次的進度</button>` : ""}
          <button class="btn ${hasSave ? "" : "btn--primary"}" data-action="go-missions">${hasSave ? "重新開始" : "開始"}</button>
          <a class="btn btn--ghost" href="${hostMode ? "./" : "?mode=host"}">${hostMode ? "📱 回到一般模式" : "📺 主持模式（投影用）"}</a>
        </div>
      </section>
      <p class="route-link"><a href="${escapeHtml(t.route1Url)}">← ${escapeHtml(t.route1Label)}</a></p>`;
  }

  function missionsHTML(data) {
    const cards = data.missions
      .map((m) => {
        const route = m.levels.map((l) => roleLabel(data, l.npc)).join(" → ");
        const body = `
          <div class="mission-head">
            <span class="mission-icon">${m.icon || ""}</span>
            <h3>${escapeHtml(m.title)}</h3>
            ${m.playable ? "" : `<span class="soon-badge">即將推出</span>`}
          </div>
          <p class="mission-goal">${escapeHtml(m.goal)}</p>
          <p class="mission-meta">你扮演：${roleLabel(data, m.playerRole)}</p>
          <p class="mission-meta">路線：${route}</p>`;
        return m.playable
          ? `<button class="mission-card" data-action="pick-mission" data-id="${m.id}">${body}</button>`
          : `<div class="mission-card mission-card--locked" aria-disabled="true">${body}</div>`;
      })
      .join("");
    return `
      <section>
        <h2 class="section-title">選一張任務卡</h2>
        <div class="mission-list">${cards}</div>
        <button class="btn btn--ghost" data-action="go-home">← 回首頁</button>
      </section>`;
  }

  // ---------- 路線地圖 ----------

  function routeMapHTML(data, state) {
    const E = window.TransitionEngine;
    const mission = E.currentMission(data, state);
    const steps = mission.levels
      .map((level, i) => {
        const npc = data.stakeholdersById[level.npc];
        const res = state.levelResults[i];
        let cls = "";
        let status = `門檻 ${E.levelThreshold(data, level)}`;
        if (res) {
          cls = res.passed ? "done" : "failed";
          status = res.passed ? `✅ 說服成功・信任 ${res.trust}` : `❌ 沒談成・信任 ${res.trust}`;
        } else if (i === state.levelIndex && !state.finished) {
          cls = "current";
          status = `▶ 目前位置・${status}`;
        }
        return `
          <li class="route-step ${cls}">
            <span class="route-num">${i + 1}</span>
            <span class="route-icon">${npc.icon}</span>
            <div>
              <div class="route-name">${escapeHtml(npc.short)}｜${escapeHtml(npc.name)}</div>
              <div class="route-status">${escapeHtml(status)}</div>
            </div>
          </li>`;
      })
      .join("");
    const level = E.currentLevel(data, state);
    const npc = data.stakeholdersById[level.npc];
    const startNote =
      state.levelStartTrust !== data.config.trustStart
        ? `<p class="warn-note">受到事件卡影響，這一關開局信任度只有 ${state.levelStartTrust}。</p>`
        : "";
    return `
      <section class="card">
        <p class="eyebrow">${mission.icon || ""} 任務：${escapeHtml(mission.title)}</p>
        <h2>路線地圖</h2>
        <p class="mission-goal">${escapeHtml(mission.goal)}</p>
        <ol class="route-map">${steps}</ol>
        ${startNote}
        ${nextButton(`去找${npc.short}談`)}
      </section>
      ${ledgerPanelHTML(data, state)}`;
  }

  // ---------- 對話 ----------

  function trustBarHTML(data, state, level, value) {
    const E = window.TransitionEngine;
    const threshold = E.levelThreshold(data, level);
    const fail = data.config.failThreshold;
    const tone = value >= threshold ? "ok" : value <= fail + 10 ? "danger" : "warn";
    return `
      <div class="trust trust--${tone}">
        <div class="trust-label"><span>信任度</span><strong>${value}</strong></div>
        <div class="trust-track">
          <div class="trust-fill" style="width:${value}%"></div>
          <span class="trust-mark trust-mark--fail" style="left:${fail}%" title="跌到這裡對方就走人"></span>
          <span class="trust-mark trust-mark--pass" style="left:${threshold}%" title="說服成功門檻"></span>
        </div>
        <div class="trust-legend"><span>走人線 ${fail}</span><span>成功門檻 ${threshold}</span></div>
      </div>`;
  }

  function npcHeaderHTML(data, state, level) {
    const npc = data.stakeholdersById[level.npc];
    const mission = window.TransitionEngine.currentMission(data, state);
    return `
      <div class="npc-head">
        <span class="npc-icon">${npc.icon}</span>
        <div>
          <div class="npc-name">${escapeHtml(npc.short)}<span class="npc-role">｜${escapeHtml(npc.name)}</span></div>
          <div class="npc-meta">第 ${state.levelIndex + 1} / ${mission.levels.length} 關</div>
        </div>
      </div>
      <p class="hook">💭 經驗談：「${escapeHtml(npc.hook)}」</p>`;
  }

  function dialogueHTML(data, state) {
    const E = window.TransitionEngine;
    const level = E.currentLevel(data, state);
    const node = E.currentNode(data, state);
    const npc = data.stakeholdersById[level.npc];
    const options = node.options
      .map(
        (opt, i) =>
          `<button class="btn btn--option" data-action="choose" data-id="${escapeHtml(opt.id)}">
            <span class="opt-letter">${LETTERS[i]}</span><span class="opt-text">${escapeHtml(opt.text)}</span>
          </button>`
      )
      .join("");
    return `
      <section class="card card--dialogue">
        ${npcHeaderHTML(data, state, level)}
        ${trustBarHTML(data, state, level, state.trust)}
        <div class="turn-count">第 ${state.turns + 1} 回合（最多 ${data.config.maxTurns} 回合）</div>
        <div class="bubble bubble--npc"><span class="bubble-who">${escapeHtml(npc.short)}</span>${escapeHtml(node.line)}</div>
        <p class="options-hint">你要怎麼回？</p>
        <div class="options">${options}</div>
      </section>
      ${ledgerPanelHTML(data, state)}`;
  }

  function ledgerChangesHTML(data, changes) {
    if (!changes || !changes.length) return `<p class="muted">帳本沒有變化。</p>`;
    return `<div class="chips">${changes
      .map((c) => {
        const kind = c.field === "cost" ? "cost" : "benefit";
        const label = c.field === "cost" ? "付出" : "得到";
        return `<span class="chip chip--${kind}">${roleLabel(data, c.role)} ${label} ${signed(c.delta)}</span>`;
      })
      .join("")}</div>`;
  }

  // 選擇後揭曉：策略標籤、信任度拆解、帳本變化、對方反應
  function feedbackHTML(data, state, result) {
    const strategy = data.strategiesById[result.option.strategy];
    const npc = data.stakeholdersById[result.npc];
    const mission = window.TransitionEngine.currentMission(data, state);
    const level = mission.levels.find((l) => l.id === result.levelId);
    const src = result.option.source;
    const clampNote =
      result.trustAfter - result.trustBefore !== result.delta ? `（信任度範圍 0–100）` : "";
    return `
      <section class="card card--feedback">
        <div class="bubble bubble--me"><span class="bubble-who">你</span>${escapeHtml(result.option.text)}</div>
        <div class="reveal">
          <div class="strategy-tag strategy-tag--${escapeHtml(strategy.id)}">${strategy.icon || ""} ${escapeHtml(strategy.name)}</div>
          <p class="muted">${escapeHtml(strategy.desc)}</p>
        </div>
        <div class="calc">
          <div class="calc-row"><span>選項基礎值</span><strong>${signed(result.base)}</strong></div>
          <div class="calc-row"><span>${escapeHtml(npc.short)}對「${escapeHtml(strategy.name)}」的好感</span><strong>${signed(result.affinity)}</strong></div>
          <div class="calc-row calc-row--total"><span>信任度變化</span><strong class="${result.delta >= 0 ? "up" : "down"}">${signed(result.delta)}</strong></div>
          <div class="calc-row"><span>信任度</span><strong>${result.trustBefore} → ${result.trustAfter}${clampNote}</strong></div>
        </div>
        ${trustBarHTML(data, state, level, result.trustAfter)}
        <h4 class="mini-title">帳本變化</h4>
        ${ledgerChangesHTML(data, result.option.ledger)}
        <div class="bubble bubble--npc"><span class="bubble-who">${escapeHtml(npc.short)}</span>${escapeHtml(result.option.reaction)}</div>
        ${src ? `<p class="source">來源：${escapeHtml(src.from || "")}${src.realism ? `・${escapeHtml(src.realism)}` : ""}</p>` : ""}
        ${nextButton()}
      </section>`;
  }

  function levelResultHTML(data, state, result) {
    const npc = data.stakeholdersById[result.npc];
    const r = state.levelResults.find((x) => x.levelId === result.levelId);
    let detail;
    if (r.reason === "collapse") {
      detail = `${npc.short}的信任度跌到 ${r.trust}，對話直接結束。`;
    } else if (r.passed) {
      detail = `${npc.short}的信任度 ${r.trust}，達到門檻 ${r.threshold}。`;
    } else {
      detail = `${npc.short}的信任度 ${r.trust}，沒有達到門檻 ${r.threshold}。`;
    }
    const after = result.finished
      ? "看看結局"
      : result.events.length
      ? "等等，帳本出事了……"
      : "前往下一關";
    return `
      <section class="card card--result ${r.passed ? "is-pass" : "is-fail"}">
        <div class="card-icon">${r.passed ? "🤝" : "🚪"}</div>
        <h2>${r.passed ? "說服成功" : "沒有談成"}</h2>
        <p>${escapeHtml(detail)}</p>
        ${nextButton(after)}
      </section>
      ${ledgerPanelHTML(data, state, true)}`;
  }

  // 全螢幕事件卡
  function eventCardHTML(data, drawn, index, total) {
    const event = data.events.find((e) => e.id === drawn.id);
    const effect = event.effect || {};
    const effects = [];
    if (effect.nextLevelTrust) effects.push(`下一關開局信任度 ${signed(effect.nextLevelTrust)}`);
    (effect.ledger || []).forEach((c) =>
      effects.push(`${roleName(data, c.role)}${c.field === "cost" ? "付出" : "得到"} ${signed(c.delta)}`)
    );
    return `
      <div class="event-screen" role="dialog" aria-modal="true">
        <section class="event-card">
          <div class="event-kicker">⚠️ 事件卡${total > 1 ? `（${index + 1}/${total}）` : ""}</div>
          <div class="card-icon">${data.stakeholdersById[drawn.role].icon}</div>
          <h2>${escapeHtml(event.title)}</h2>
          <p class="event-text">${escapeHtml(event.text)}</p>
          <p class="event-cause">因為<strong>${escapeHtml(roleName(data, drawn.role))}</strong>負擔過重：付出 ${drawn.cost} − 得到 ${drawn.benefit} ＝ ${drawn.burden}（≥ ${data.config.eventBurden}）</p>
          ${effects.length ? `<p class="event-effect">影響：${escapeHtml(effects.join("、"))}</p>` : ""}
          ${nextButton()}
        </section>
      </div>`;
  }

  // ---------- 帳本 ----------

  function ledgerRoles(data, state) {
    const cast = window.TransitionEngine.castOf(window.TransitionEngine.currentMission(data, state));
    const extra = Object.keys(state.ledger).filter(
      (r) => !cast.includes(r) && (state.ledger[r].cost || state.ledger[r].benefit)
    );
    return cast.concat(extra);
  }

  function ledgerPanelHTML(data, state, open) {
    const E = window.TransitionEngine;
    const rows = ledgerRoles(data, state)
      .map((role) => {
        const { cost, benefit } = state.ledger[role];
        const b = E.burden(state.ledger, role);
        const tone = b >= data.config.eventBurden ? "danger" : b >= data.config.eventBurden / 2 ? "warn" : "";
        return `<tr class="${tone ? `row--${tone}` : ""}"><td>${roleLabel(data, role)}</td><td>${cost}</td><td>${benefit}</td><td>${b}</td></tr>`;
      })
      .join("");
    return `
      <details class="ledger-panel" ${open ? "open" : ""}>
        <summary>📒 帳本</summary>
        <table class="ledger-table">
          <thead><tr><th>角色</th><th>付出</th><th>得到</th><th>負擔</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <p class="muted small">負擔 ＝ 付出 − 得到。關卡結束時負擔 ≥ ${data.config.eventBurden} 會觸發事件卡。</p>
      </details>`;
  }

  function ledgerBarsHTML(data, state) {
    const E = window.TransitionEngine;
    const roles = ledgerRoles(data, state);
    const max = Math.max(40, ...roles.map((r) => Math.max(state.ledger[r].cost, state.ledger[r].benefit)));
    return `<div class="ledger-bars">${roles
      .map((role) => {
        const { cost, benefit } = state.ledger[role];
        const b = E.burden(state.ledger, role);
        const heavy = b >= data.config.justMaxBurden;
        return `
          <div class="lb-row ${heavy ? "lb-row--heavy" : ""}">
            <div class="lb-name">${roleLabel(data, role)}<span class="lb-burden">負擔 ${b}${heavy ? " ⚠️" : ""}</span></div>
            <div class="lb-bar"><span class="lb-key">付出</span><div class="lb-track"><div class="lb-fill lb-fill--cost" style="width:${(cost / max) * 100}%"></div></div><span class="lb-num">${cost}</span></div>
            <div class="lb-bar"><span class="lb-key">得到</span><div class="lb-track"><div class="lb-fill lb-fill--benefit" style="width:${(benefit / max) * 100}%"></div></div><span class="lb-num">${benefit}</span></div>
          </div>`;
      })
      .join("")}</div>`;
  }

  // ---------- 結局 ----------

  function careCardsHTML(data, state) {
    const mission = window.TransitionEngine.currentMission(data, state);
    const usedByLevel = {};
    state.log.forEach((l) => (usedByLevel[l.levelId] = (usedByLevel[l.levelId] || []).concat(l.strategy)));
    return mission.levels
      .map((level) => {
        const npc = data.stakeholdersById[level.npc];
        const used = usedByLevel[level.id] || [];
        const met = state.levelResults.some((r) => r.levelId === level.id);
        const aff = data.strategies
          .map((s) => {
            const v = npc.affinity[s.id] || 0;
            const tone = v > 0 ? "up" : v < 0 ? "down" : "";
            return `<li class="${used.includes(s.id) ? "used" : ""}"><span>${s.icon || ""} ${escapeHtml(s.name)}</span><strong class="${tone}">${signed(v)}</strong></li>`;
          })
          .join("");
        return `
          <div class="care-card ${met ? "" : "care-card--unmet"}">
            <div class="care-head">${npc.icon} <strong>${escapeHtml(npc.short)}｜${escapeHtml(npc.name)}</strong>${met ? "" : `<span class="muted small">（這局沒遇到）</span>`}</div>
            <p><span class="care-key">真正在意</span>${escapeHtml(npc.concern)}</p>
            <p><span class="care-key">底線</span>${escapeHtml(npc.redLine)}</p>
            <ul class="aff-list">${aff}</ul>
            <p class="muted small">框起來的是你這局對他用過的策略。</p>
          </div>`;
      })
      .join("");
  }

  function logHTML(data, state) {
    const mission = window.TransitionEngine.currentMission(data, state);
    return mission.levels
      .filter((level) => state.log.some((l) => l.levelId === level.id))
      .map((level) => {
        const nodes = data.nodes[level.id];
        const items = state.log
          .filter((l) => l.levelId === level.id)
          .map((l) => {
            const node = nodes[l.nodeId];
            const opt = node.options.find((o) => o.id === l.optionId);
            const s = data.strategiesById[l.strategy];
            return `<li>
              <div class="log-npc">${escapeHtml(node.line)}</div>
              <div class="log-me">你：${escapeHtml(opt.text)}</div>
              <div class="log-meta">${s.icon || ""} ${escapeHtml(s.name)}・信任 ${signed(l.trustDelta)} → ${l.trustAfter}</div>
            </li>`;
          })
          .join("");
        return `<h4 class="mini-title">${roleLabel(data, level.npc)}</h4><ol class="log-list">${items}</ol>`;
      })
      .join("");
  }

  function eventListHTML(data, events) {
    return `<ul class="event-list">${events
      .map((e) => `<li><strong>${escapeHtml(e.title)}</strong>：${escapeHtml(e.text)}</li>`)
      .join("")}</ul>`;
  }

  function endingHTML(data, state) {
    const info = state.ending;
    const ending = data.endingsById[info.id];
    const { config } = data;
    let extra = "";
    let shownEventIds = [];
    if (info.id === "surface") {
      // 表面成功：列出所有 burden ≥ 門檻角色的事件敘述
      const overEvents = info.overburdened
        .map((role) => data.events.find((e) => e.role === role))
        .filter(Boolean);
      shownEventIds = overEvents.map((e) => e.id);
      const unchanged = info.unchanged.length
        ? `<p>${escapeHtml(
            (ending.unchangedText || "")
              .replace("{roles}", info.unchanged.map((r) => roleName(data, r)).join("、"))
              .replace("{min}", config.justMinCost)
          )}</p>`
        : "";
      extra = `${overEvents.length ? eventListHTML(data, overEvents) : ""}${unchanged}<p class="closing">${escapeHtml(ending.closing || "")}</p>`;
    }
    const epilogue = state.epilogueEvents
      .map((d) => data.events.find((e) => e.id === d.id))
      .filter((e) => e && !shownEventIds.includes(e.id));
    const epilogueHTML = epilogue.length
      ? `<div class="epilogue"><h4 class="mini-title">尾聲</h4>${eventListHTML(data, epilogue)}</div>`
      : "";
    const questions = (data.texts.reflections || []).map((q) => `<li>${escapeHtml(q)}</li>`).join("");

    return `
      <section class="card card--ending ending--${info.id}">
        <div class="card-icon">${ending.icon || ""}</div>
        <p class="eyebrow">結局</p>
        <h2>${escapeHtml(ending.title)}</h2>
        <p class="ending-text">${escapeHtml(ending.text)}</p>
        ${extra}
        ${epilogueHTML}
      </section>

      <section class="card">
        <h3>📒 帳本總覽</h3>
        ${ledgerBarsHTML(data, state)}
        <p class="muted small">公正轉型的條件：每個出場角色都付出 ≥ ${config.justMinCost}（每個人都有調整），而且沒有人負擔 ≥ ${config.justMaxBurden}（沒有人被壓垮）。</p>
      </section>

      <section class="card">
        <h3>🃏 在意卡公開</h3>
        <p class="muted">你猜對他們真正在意什麼了嗎？</p>
        <div class="care-cards">${careCardsHTML(data, state)}</div>
      </section>

      <section class="card">
        <h3>🗒️ 你的選擇紀錄</h3>
        ${logHTML(data, state)}
      </section>

      <section class="card card--reflect">
        <h3>💬 想一想</h3>
        <ol class="reflect-list">${questions}</ol>
        <div class="ending-actions">
          <button class="btn btn--primary" data-action="replay">再玩一次</button>
          <button class="btn" data-action="go-missions">回任務列表</button>
        </div>
      </section>`;
  }

  function errorHTML(message) {
    return `
      <section class="card">
        <h2>讀取失敗</h2>
        <p>${escapeHtml(message)}</p>
        <p class="muted">這個遊戲需要透過網頁伺服器開啟（例如 GitHub Pages，或在專案資料夾執行 <code>npm start</code>），直接雙擊 index.html 無法讀取 data/ 內的資料。</p>
      </section>`;
  }

  window.UI = {
    homeHTML,
    missionsHTML,
    routeMapHTML,
    dialogueHTML,
    feedbackHTML,
    levelResultHTML,
    eventCardHTML,
    endingHTML,
    errorHTML,
  };
})();
