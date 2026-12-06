// 畫面渲染：把 state / data 轉成 HTML 字串
(function () {
  const LETTERS = ["A", "B", "C", "D", "E", "F"];
  const E = () => window.TransitionEngine;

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

  function relationTag(data, rel) {
    if (!rel) return "";
    const label = (data.texts.relations || {})[rel] || rel;
    return `<span class="rel-tag rel-tag--${rel}">${escapeHtml(label)}</span>`;
  }

  // 場景插圖：圖片路徑都寫在 data/ 裡；讀不到圖時直接移除，不影響遊戲
  function sceneImageHTML(src, cls) {
    if (!src) return "";
    return `<img class="scene-image ${cls || ""}" src="${escapeHtml(src)}" alt="" onerror="this.remove()" />`;
  }

  // 關卡可以用 scene 指定專屬插圖，否則用對象的通用場景圖
  function levelScene(data, level) {
    return level.scene || (data.stakeholdersById[level.npc] || {}).scene;
  }

  function nextButton(label) {
    return `<button class="btn btn--primary btn--next" data-action="next">${escapeHtml(label || "下一步")}<span class="host-only key-hint">空白鍵</span></button>`;
  }

  // ---------- 首頁與路線選擇 ----------

  function homeHTML(data, { hasSave, hostMode }) {
    const t = data.texts;
    const story = (t.story || []).map((p) => `<p>${escapeHtml(p)}</p>`).join("");
    const steps = (t.howToPlay || []).map((s) => `<li>${escapeHtml(s)}</li>`).join("");
    return `
      <section class="card card--home">
        ${sceneImageHTML(t.homeScene)}
        <div class="route-badge">進階</div>
        <h2>${escapeHtml(t.title)}</h2>
        <p class="tagline">${escapeHtml(t.tagline)}</p>
        <div class="story">${story}</div>
        <details class="how-to-wrap">
          <summary>怎麼玩</summary>
          <ol class="how-to">${steps}</ol>
        </details>
        <div class="stack">
          ${hasSave ? `<button class="btn btn--primary" data-action="resume">繼續上次的進度</button>` : ""}
          <button class="btn ${hasSave ? "" : "btn--primary"}" data-action="start-prologue">${hasSave ? "從序章重新開始" : "從序章開始"}</button>
          <button class="btn" data-action="skip-prologue">跳過序章，直接選路線</button>
          <a class="btn btn--ghost" href="${hostMode ? "./" : "?mode=host"}">${hostMode ? "📱 回到一般模式" : "📺 主持模式（投影用）"}</a>
        </div>
      </section>
      ${collectionHTML(data)}
      <p class="route-link"><a href="${escapeHtml(t.route1Url)}">← ${escapeHtml(t.route1Label)}</a></p>`;
  }

  function prologueIntroHTML(data) {
    const p = data.prologue;
    const visits = p.levels.map((l) => roleLabel(data, l.npc)).join(" → ");
    return `
      <section class="card">
        ${sceneImageHTML(p.scene)}
        <h2>${p.icon || ""} ${escapeHtml(p.title)}</h2>
        <p>${escapeHtml(data.texts.prologueIntro)}</p>
        <p class="mission-meta">拜訪順序：${visits}</p>
        <p class="muted small">序章結束時信任度 ≥ ${data.config.allyTrust} 會成為「夥伴」，之後在路線上相遇開局信任 ${signed(data.config.allyBonus)}；≤ ${data.config.riftTrust} 會「疏遠」，開局信任 ${signed(data.config.riftPenalty)}。</p>
        ${nextButton("出發")}
      </section>`;
  }

  function missionsHTML(data, state) {
    const relations = state ? state.relations : {};
    const fromPrologue = state && state.stage === "choose";
    const relSummary = fromPrologue
      ? `<section class="card">
          <h3>🤝 你在地方上的關係</h3>
          <ul class="rel-list">${state.prologueResults
            .map(
              (r) =>
                `<li>${roleLabel(data, r.npc)} ${relationTag(data, r.relation)}<span class="muted small">信任 ${r.trust}</span></li>`
            )
            .join("")}</ul>
          <p class="muted small">路線上遇到「夥伴」開局信任 ${signed(data.config.allyBonus)}，遇到「疏遠」開局信任 ${signed(data.config.riftPenalty)}。</p>
        </section>`
      : "";
    const cards = data.missions
      .map((m) => {
        const route = m.levels
          .map((l) => `${roleLabel(data, l.npc)}${relationTag(data, E().relationOf(data, relations[l.npc]))}`)
          .join(" → ");
        const body = `
          ${sceneImageHTML(m.scene, "scene-image--thumb")}
          <div class="mission-head">
            <span class="mission-icon">${m.icon || ""}</span>
            <h3>${escapeHtml(m.title)}<span class="mission-sub">${escapeHtml(m.subtitle || "")}</span></h3>
            ${m.playable ? "" : `<span class="soon-badge">即將推出</span>`}
          </div>
          <p class="mission-goal">${escapeHtml(m.goal)}</p>
          <p class="mission-meta">路線：${route}</p>`;
        return m.playable
          ? `<button class="mission-card" data-action="pick-mission" data-id="${m.id}">${body}</button>`
          : `<div class="mission-card mission-card--locked" aria-disabled="true">${body}</div>`;
      })
      .join("");
    return `
      ${relSummary}
      <section>
        <h2 class="section-title">${fromPrologue ? "接下來，你要走哪一條路？" : "選一條路線"}</h2>
        <div class="mission-list">${cards}</div>
        <button class="btn btn--ghost" data-action="go-home">← 回首頁</button>
      </section>`;
  }

  // ---------- 路線地圖 ----------

  function routeMapHTML(data, state) {
    const isPrologue = state.stage === "prologue";
    const levels = E().stageLevels(data, state);
    const results = isPrologue ? state.prologueResults : state.levelResults;
    const steps = levels
      .map((level, i) => {
        const npc = data.stakeholdersById[level.npc];
        const res = results[i];
        let cls = "";
        let status = isPrologue ? "" : `門檻 ${E().levelThreshold(data, level)}`;
        const rel = !isPrologue && state.relations[level.npc] != null ? relationTag(data, E().relationOf(data, state.relations[level.npc])) : "";
        if (res) {
          if (isPrologue) {
            cls = "done";
            status = `信任 ${res.trust}`;
          } else {
            cls = res.passed ? "done" : "failed";
            status = res.passed ? `✅ 說服成功・信任 ${res.trust}` : `❌ 沒談成・信任 ${res.trust}`;
          }
        } else if (i === state.levelIndex) {
          cls = "current";
          status = `▶ 目前位置${status ? `・${status}` : ""}`;
        }
        const resRel = isPrologue && res ? relationTag(data, res.relation) : "";
        return `
          <li class="route-step ${cls}">
            <span class="route-num">${i + 1}</span>
            <span class="route-icon">${npc.icon}</span>
            <div>
              <div class="route-name">${escapeHtml(npc.short)}｜${escapeHtml(npc.name)} ${rel}${resRel}</div>
              <div class="route-status">${escapeHtml(status)}</div>
            </div>
          </li>`;
      })
      .join("");
    const level = E().currentLevel(data, state);
    const npc = data.stakeholdersById[level.npc];
    const start = state.levelStart;
    const notes = [];
    if (start.relation > 0) notes.push(`<p class="good-note">你們在序章已經是夥伴，開局信任度 ${signed(start.relation)}。</p>`);
    if (start.relation < 0) notes.push(`<p class="warn-note">你們在序章有些疏遠，開局信任度 ${signed(start.relation)}。</p>`);
    if (start.event) notes.push(`<p class="warn-note">受到事件卡影響，開局信任度 ${signed(start.event)}。</p>`);
    const header = isPrologue
      ? `<p class="eyebrow">${data.prologue.icon || ""} ${escapeHtml(data.prologue.title)}</p><h2>拜訪地圖</h2><p class="mission-goal">${escapeHtml(data.prologue.goal)}</p>`
      : (() => {
          const m = E().currentMission(data, state);
          return `<p class="eyebrow">${m.icon || ""} ${escapeHtml(m.title)}｜${escapeHtml(m.subtitle || "")}</p><h2>路線地圖</h2><p class="mission-goal">${escapeHtml(m.goal)}</p>`;
        })();
    return `
      <section class="card">
        ${header}
        <ol class="route-map">${steps}</ol>
        ${sceneImageHTML(levelScene(data, level), "scene-image--next")}
        ${notes.join("")}
        ${nextButton(`去找${npc.short}談（開局信任 ${state.trust}）`)}
      </section>
      ${ledgerPanelHTML(data, state)}`;
  }

  // ---------- 對話 ----------

  function trustBarHTML(data, level, value) {
    const threshold = E().levelThreshold(data, level);
    const fail = data.config.failThreshold;
    const tone = value >= threshold ? "ok" : value <= fail + 10 ? "danger" : "warn";
    const passLabel = level.soft ? `夥伴線 ${threshold}` : `成功門檻 ${threshold}`;
    return `
      <div class="trust trust--${tone}">
        <div class="trust-label"><span>信任度</span><strong>${value}</strong></div>
        <div class="trust-track">
          <div class="trust-fill" style="width:${value}%"></div>
          <span class="trust-mark trust-mark--fail" style="left:${fail}%" title="跌到這裡對方就走人"></span>
          <span class="trust-mark trust-mark--pass" style="left:${threshold}%" title="${passLabel}"></span>
        </div>
        <div class="trust-legend"><span>走人線 ${fail}</span><span>${passLabel}</span></div>
      </div>`;
  }

  function npcHeaderHTML(data, state, level) {
    const npc = data.stakeholdersById[level.npc];
    const levels = E().stageLevels(data, state);
    const where = state.stage === "prologue" ? `序章・拜訪 ${state.levelIndex + 1} / ${levels.length}` : `第 ${state.levelIndex + 1} / ${levels.length} 關`;
    return `
      <div class="npc-head">
        <span class="npc-icon">${npc.icon}</span>
        <div>
          <div class="npc-name">${escapeHtml(npc.short)}<span class="npc-role">｜${escapeHtml(npc.name)}</span></div>
          <div class="npc-meta">${where}</div>
        </div>
      </div>
      <p class="hook">💭 經驗談：「${escapeHtml(level.hook || npc.hook)}」</p>`;
  }

  function dialogueHTML(data, state) {
    const level = E().currentLevel(data, state);
    const node = E().currentNode(data, state);
    const npc = data.stakeholdersById[level.npc];
    const options = state.shownOptions
      .map((id) => node.options.find((o) => o.id === id))
      .map(
        (opt, i) =>
          `<button class="btn btn--option" data-action="choose" data-id="${escapeHtml(opt.id)}">
            <span class="opt-letter">${LETTERS[i]}</span><span class="opt-text">${escapeHtml(opt.text)}</span>
          </button>`
      )
      .join("");
    return `
      <section class="card card--dialogue">
        ${sceneImageHTML(levelScene(data, level))}
        ${npcHeaderHTML(data, state, level)}
        ${trustBarHTML(data, level, state.trust)}
        <div class="turn-count">第 ${state.turns + 1} 回合（最多 ${data.config.maxTurns} 回合）</div>
        <div class="bubble bubble--npc"><span class="bubble-who">${escapeHtml(npc.short)}</span>${escapeHtml(state.line)}</div>
        <p class="options-hint">你要怎麼回？</p>
        <div class="options">${options}</div>
      </section>
      ${ledgerPanelHTML(data, state)}`;
  }

  function ledgerChangesHTML(data, changes) {
    if (!changes || !changes.length) return `<p class="muted">帳本沒有變化。</p>`;
    return `<div class="chips">${changes
      .map((c) => {
        const label = c.field === "cost" ? "付出" : "得到";
        return `<span class="chip chip--${c.field === "cost" ? "cost" : "benefit"}">${roleLabel(data, c.role)} ${label} ${signed(c.delta)}</span>`;
      })
      .join("")}</div>`;
  }

  function incidentHTML(data, incident) {
    if (!incident) return "";
    const eff = incident.effect || {};
    const parts = [];
    if (eff.trust) parts.push(`信任度 ${signed(eff.trust)}`);
    return `
      <div class="incident">
        <div class="incident-kicker">⚡ 突發狀況：${escapeHtml(incident.title)}</div>
        <p>${escapeHtml(incident.text)}</p>
        ${parts.length ? `<p class="incident-effect">${escapeHtml(parts.join("、"))}</p>` : ""}
        ${eff.ledger && eff.ledger.length ? ledgerChangesHTML(data, eff.ledger) : ""}
      </div>`;
  }

  // 選擇後揭曉：策略標籤、信任度拆解、帳本變化、對方反應、突發狀況
  function feedbackHTML(data, state, result) {
    const strategy = data.strategiesById[result.option.strategy];
    const npc = data.stakeholdersById[result.npc];
    const level = E().findLevel(data, result.levelId);
    const src = result.option.source;
    const clampNote = result.trustAfterChoice - result.trustBefore !== result.delta ? `（信任度範圍 0–100）` : "";
    return `
      <section class="card card--feedback">
        <div class="bubble bubble--me"><span class="bubble-who">${escapeHtml(roleName(data, "organizer"))}</span>${escapeHtml(result.option.text)}</div>
        <div class="reveal">
          <div class="strategy-tag strategy-tag--${escapeHtml(strategy.id)}">${strategy.icon || ""} ${escapeHtml(strategy.name)}</div>
          <p class="muted">${escapeHtml(strategy.desc)}</p>
        </div>
        <div class="calc">
          <div class="calc-row"><span>選項基礎值</span><strong>${signed(result.base)}</strong></div>
          <div class="calc-row"><span>${escapeHtml(npc.short)}對「${escapeHtml(strategy.name)}」的好感</span><strong>${signed(result.affinity)}</strong></div>
          <div class="calc-row"><span>臨場反應（隨機）</span><strong>${signed(result.jitter)}</strong></div>
          <div class="calc-row calc-row--total"><span>信任度變化</span><strong class="${result.delta >= 0 ? "up" : "down"}">${signed(result.delta)}</strong></div>
          <div class="calc-row"><span>信任度</span><strong>${result.trustBefore} → ${result.trustAfterChoice}${clampNote}</strong></div>
        </div>
        <h4 class="mini-title">帳本變化</h4>
        ${ledgerChangesHTML(data, result.option.ledger)}
        <div class="bubble bubble--npc"><span class="bubble-who">${escapeHtml(npc.short)}</span>${escapeHtml(result.reaction)}</div>
        ${incidentHTML(data, result.incident)}
        ${trustBarHTML(data, level, result.trustAfter)}
        ${src ? `<p class="source">來源：${escapeHtml(src.from || "")}${src.realism ? `・${escapeHtml(src.realism)}` : ""}</p>` : ""}
        ${nextButton()}
      </section>`;
  }

  function levelResultHTML(data, state, result) {
    const npc = data.stakeholdersById[result.npc];
    let after;
    if (result.finished) after = "看看結局";
    else if (result.events.length) after = "等等，帳本出事了……";
    else if (result.prologueDone) after = "選擇接下來的路";
    else after = result.stage === "prologue" ? "拜訪下一位" : "前往下一關";

    if (result.stage === "prologue") {
      const bonus = E().relationBonus(data, result.trustAfter);
      const collapse = result.endReason === "collapse" ? `${npc.short}聊到一半就起身離開了。` : "";
      return `
        <section class="card card--result">
          <div class="card-icon">${npc.icon}</div>
          <h2>你和${escapeHtml(npc.short)}的關係：${relationTag(data, result.relation)}</h2>
          <p>${escapeHtml(collapse)}信任度 ${result.trustAfter}。${
            bonus ? `之後在路線上遇到${escapeHtml(npc.short)}，開局信任度 ${signed(bonus)}。` : "之後在路線上相遇時，從一般的信任度開始。"
          }</p>
          ${nextButton(after)}
        </section>
        ${ledgerPanelHTML(data, state, true)}`;
    }

    const r = state.levelResults.find((x) => x.levelId === result.levelId);
    let detail;
    if (r.reason === "collapse") detail = `${npc.short}的信任度跌到 ${r.trust}，對話直接結束。`;
    else if (r.passed) detail = `${npc.short}的信任度 ${r.trust}，達到門檻 ${r.threshold}。`;
    else detail = `${npc.short}的信任度 ${r.trust}，沒有達到門檻 ${r.threshold}。`;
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
    const base =
      state.stage === "route"
        ? E().castOf(E().currentMission(data, state))
        : data.prologue.levels.map((l) => l.npc).concat(data.prologue.playerRole);
    const extra = Object.keys(state.ledger).filter(
      (r) => !base.includes(r) && (state.ledger[r].cost || state.ledger[r].benefit)
    );
    return base.concat(extra);
  }

  function ledgerPanelHTML(data, state, open) {
    const rows = ledgerRoles(data, state)
      .map((role) => {
        const { cost, benefit } = state.ledger[role];
        const b = E().burden(state.ledger, role);
        const tone = b >= data.config.eventBurden ? "danger" : b >= data.config.eventBurden / 2 ? "warn" : "";
        return `<tr class="${tone ? `row--${tone}` : ""}"><td>${roleLabel(data, role)}</td><td>${cost}</td><td>${benefit}</td><td>${b}</td></tr>`;
      })
      .join("");
    return `
      <details class="ledger-panel" ${open ? "open" : ""}>
        <summary>📒 轉型帳本</summary>
        <table class="ledger-table">
          <thead><tr><th>角色</th><th>付出</th><th>得到</th><th>負擔</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <p class="muted small">負擔 ＝ 付出 − 得到。關卡結束時負擔 ≥ ${data.config.eventBurden} 會觸發事件卡。</p>
      </details>`;
  }

  function ledgerBarsHTML(data, state) {
    const roles = ledgerRoles(data, state);
    const max = Math.max(40, ...roles.map((r) => Math.max(state.ledger[r].cost, state.ledger[r].benefit)));
    return `<div class="ledger-bars">${roles
      .map((role) => {
        const { cost, benefit } = state.ledger[role];
        const b = E().burden(state.ledger, role);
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

  // 這局遇到的所有對象（序章＋路線），不重複
  function metNpcs(data, state) {
    const ids = [];
    state.log.forEach((l) => {
      const npc = E().findLevel(data, l.levelId).npc;
      if (!ids.includes(npc)) ids.push(npc);
    });
    E()
      .currentMission(data, state)
      .levels.forEach((l) => !ids.includes(l.npc) && ids.push(l.npc));
    return ids;
  }

  function careCardsHTML(data, state) {
    const used = {};
    state.log.forEach((l) => {
      const npc = E().findLevel(data, l.levelId).npc;
      used[npc] = (used[npc] || []).concat(l.strategy);
    });
    return metNpcs(data, state)
      .map((id) => {
        const npc = data.stakeholdersById[id];
        const usedHere = used[id] || [];
        const aff = data.strategies
          .map((s) => {
            const v = npc.affinity[s.id] || 0;
            const tone = v > 0 ? "up" : v < 0 ? "down" : "";
            return `<li class="${usedHere.includes(s.id) ? "used" : ""}"><span>${s.icon || ""} ${escapeHtml(s.name)}</span><strong class="${tone}">${signed(v)}</strong></li>`;
          })
          .join("");
        return `
          <div class="care-card ${usedHere.length ? "" : "care-card--unmet"}">
            <div class="care-head">${npc.icon} <strong>${escapeHtml(npc.short)}｜${escapeHtml(npc.name)}</strong>${usedHere.length ? "" : `<span class="muted small">（這局沒遇到）</span>`}</div>
            <p><span class="care-key">真正在意</span>${escapeHtml(npc.concern)}</p>
            <p><span class="care-key">底線</span>${escapeHtml(npc.redLine)}</p>
            <ul class="aff-list">${aff}</ul>
          </div>`;
      })
      .join("");
  }

  function logHTML(data, state) {
    const groups = [];
    state.log.forEach((l) => {
      let g = groups[groups.length - 1];
      if (!g || g.levelId !== l.levelId) groups.push((g = { levelId: l.levelId, stage: l.stage, items: [] }));
      g.items.push(l);
    });
    return groups
      .map((g) => {
        const npc = E().findLevel(data, g.levelId).npc;
        const nodes = data.nodes[g.levelId];
        const items = g.items
          .map((l) => {
            const opt = nodes[l.nodeId].options.find((o) => o.id === l.optionId);
            const s = data.strategiesById[l.strategy];
            const inc = l.incident ? `・⚡${escapeHtml(data.incidents.find((i) => i.id === l.incident).title)}` : "";
            return `<li>
              <div class="log-npc">${escapeHtml(l.line)}</div>
              <div class="log-me">你：${escapeHtml(opt.text)}</div>
              <div class="log-meta">${s.icon || ""} ${escapeHtml(s.name)}・信任 ${signed(l.trustDelta)}${inc} → ${l.trustAfter}</div>
            </li>`;
          })
          .join("");
        return `<h4 class="mini-title">${g.stage === "prologue" ? "序章・" : ""}${roleLabel(data, npc)}</h4><ol class="log-list">${items}</ol>`;
      })
      .join("");
  }

  function eventListHTML(events) {
    return `<ul class="event-list">${events
      .map((e) => `<li><strong>${escapeHtml(e.title)}</strong>：${escapeHtml(e.text)}</li>`)
      .join("")}</ul>`;
  }

  function collectionHTML(data, reachedIds) {
    const reached = reachedIds || window.EndingCollection.load();
    if (!reached.length && !reachedIds) return "";
    const items = data.endings
      .map((e) => {
        const got = reached.includes(e.id);
        return `<li class="${got ? "got" : ""}"><span class="coll-icon">${got ? e.icon : "？"}</span><span>${got ? escapeHtml(e.title) : "尚未解鎖"}</span></li>`;
      })
      .join("");
    return `
      <section class="card card--collection">
        <h3>🏆 結局收集 ${reached.length} / ${data.endings.length}</h3>
        <ul class="coll-list">${items}</ul>
      </section>`;
  }

  function endingHTML(data, state) {
    const info = state.ending;
    const ending = data.endingsById[info.id];
    const mission = E().currentMission(data, state);
    const { config } = data;
    const fill = (text, roles) =>
      String(text || "")
        .replace("{mission}", mission.title)
        .replace("{roles}", (roles || []).map((r) => roleName(data, r)).join("、"))
        .replace("{min}", config.justMinCost);
    const mainText = fill((ending.textByMission && ending.textByMission[mission.id]) || ending.text, info.captured);

    let extra = "";
    let shownEventIds = [];
    if (info.id === "surface" || info.id === "burnout") {
      // 列出負擔過重角色的事件敘述
      const roles = info.id === "burnout" ? [mission.playerRole] : info.overburdened;
      const overEvents = roles.map((role) => data.events.find((e) => e.role === role)).filter(Boolean);
      shownEventIds = overEvents.map((e) => e.id);
      const unchanged =
        info.id === "surface" && info.unchanged.length ? `<p>${escapeHtml(fill(ending.unchangedText, info.unchanged))}</p>` : "";
      extra = `${overEvents.length ? eventListHTML(overEvents) : ""}${unchanged}`;
    }
    if (ending.closing) extra += `<p class="closing">${escapeHtml(ending.closing)}</p>`;
    const epilogue = state.epilogueEvents
      .map((d) => data.events.find((e) => e.id === d.id))
      .filter((e) => e && !shownEventIds.includes(e.id));
    const epilogueHTML = epilogue.length ? `<div class="epilogue"><h4 class="mini-title">尾聲</h4>${eventListHTML(epilogue)}</div>` : "";
    const questions = (data.texts.reflections || []).map((q) => `<li>${escapeHtml(q)}</li>`).join("");

    return `
      <section class="card card--ending ending--${info.id}">
        ${sceneImageHTML(ending.image)}
        <p class="eyebrow">${escapeHtml(mission.title)}・結局</p>
        <h2>${ending.icon || ""} ${escapeHtml(ending.title)}</h2>
        <p class="ending-text">${escapeHtml(mainText)}</p>
        ${extra}
        ${epilogueHTML}
      </section>

      ${collectionHTML(data)}

      <section class="card">
        <h3>📒 轉型帳本總覽</h3>
        ${ledgerBarsHTML(data, state)}
        <p class="muted small">公正轉型的條件：路線上每個角色都付出 ≥ ${config.justMinCost}（每個人都有調整）、沒有人負擔 ≥ ${config.justMaxBurden}（沒有人被壓垮，包括小光自己），也沒有通路或公部門拿到的比付出多 ${config.captureGain} 以上（沒有被收編）。</p>
      </section>

      <section class="card">
        <h3>🃏 在意卡公開</h3>
        <p class="muted">你猜對他們真正在意什麼了嗎？框起來的是你這局對他用過的策略。</p>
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
          <button class="btn btn--primary" data-action="replay">再走一次這條路線</button>
          <button class="btn" data-action="start-prologue">從序章重新開始</button>
          <button class="btn" data-action="go-home">回首頁</button>
        </div>
        <a class="lf-events-cta" href="https://checkin.lumifarm.org/#/events" target="_blank" rel="noopener">🌱 想實際體驗？看看光農近期活動 →</a>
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
    prologueIntroHTML,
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
