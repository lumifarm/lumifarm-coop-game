// 遊戲流程控制與事件綁定
(function () {
  const SAVE_KEY = "lumifarm_transition_game_progress";
  const E = window.TransitionEngine;
  const stage = document.getElementById("stage");
  const hostMode = new URLSearchParams(location.search).get("mode") === "host";

  // 加在 <html> 上，讓 rem 單位跟著放大
  if (hostMode) document.documentElement.classList.add("host");

  let data = null;
  // screen: home | missions | map | dialogue | feedback | result | event | ending
  let app = { screen: "home", game: null, result: null, eventIndex: 0 };

  // 進度只存遊戲狀態，不含任何個人資料；瀏覽器不允許存取時直接略過
  function save() {
    try {
      if (app.game && !app.game.finished) localStorage.setItem(SAVE_KEY, JSON.stringify(app));
      else localStorage.removeItem(SAVE_KEY);
    } catch (e) {}
  }

  function loadSave() {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (saved && saved.game && data.missionsById[saved.game.missionId]) return saved;
    } catch (e) {}
    return null;
  }

  function go(screen) {
    app.screen = screen;
    render();
    save();
    window.scrollTo(0, 0);
  }

  function render() {
    const { game, result } = app;
    switch (app.screen) {
      case "home":
        stage.innerHTML = window.UI.homeHTML(data, { hasSave: !!loadSave(), hostMode });
        break;
      case "missions":
        stage.innerHTML = window.UI.missionsHTML(data);
        break;
      case "map":
        stage.innerHTML = window.UI.routeMapHTML(data, game);
        break;
      case "dialogue":
        stage.innerHTML = window.UI.dialogueHTML(data, game);
        break;
      case "feedback":
        stage.innerHTML = window.UI.feedbackHTML(data, game, result);
        break;
      case "result":
        stage.innerHTML = window.UI.levelResultHTML(data, game, result);
        break;
      case "event":
        stage.innerHTML = window.UI.eventCardHTML(data, result.events[app.eventIndex], app.eventIndex, result.events.length);
        break;
      case "ending":
        stage.innerHTML = window.UI.endingHTML(data, game);
        break;
    }
  }

  function startMission(missionId) {
    app = { screen: "map", game: E.createGame(data, missionId), result: null, eventIndex: 0 };
    go("map");
  }

  function choose(optionId) {
    const { state, result } = E.choose(data, app.game, optionId);
    app.game = state;
    app.result = result;
    go("feedback");
  }

  // 「下一步」：依目前畫面決定往哪走
  function next() {
    const { result } = app;
    switch (app.screen) {
      case "map":
        return go("dialogue");
      case "feedback":
        return go(result.levelEnded ? "result" : "dialogue");
      case "result":
        if (result.finished) return go("ending");
        if (result.events.length) {
          app.eventIndex = 0;
          return go("event");
        }
        return go("map");
      case "event":
        if (app.eventIndex < result.events.length - 1) {
          app.eventIndex += 1;
          return go("event");
        }
        return go("map");
    }
  }

  stage.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const { action, id } = btn.dataset;
    if (action === "go-home") go("home");
    else if (action === "go-missions") go("missions");
    else if (action === "pick-mission") startMission(id);
    else if (action === "choose") choose(id);
    else if (action === "next") next();
    else if (action === "replay") startMission(app.game.missionId);
    else if (action === "resume") {
      app = loadSave();
      go(app.screen);
    }
  });

  // 鍵盤快捷鍵（主持模式用）：A–D 選擇選項，空白鍵進入下一步
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target.closest ? e.target : document.body;
    if (target.closest("input, textarea, select")) return;
    if (e.key === " ") {
      // 焦點在按鈕上時空白鍵交給瀏覽器原生處理，避免同一次按鍵觸發兩次
      if (target.closest("button, a, summary")) return;
      const btn = stage.querySelector('[data-action="next"]');
      if (btn) {
        e.preventDefault();
        btn.click();
      }
      return;
    }
    const idx = "abcdef".indexOf(e.key.toLowerCase());
    if (idx >= 0 && app.screen === "dialogue") {
      const btn = stage.querySelectorAll('[data-action="choose"]')[idx];
      if (btn) btn.click();
    }
  });

  window.GameData.loadAll()
    .then((loaded) => {
      data = loaded;
      render();
    })
    .catch((err) => {
      stage.innerHTML = window.UI.errorHTML(err.message);
    });
})();
