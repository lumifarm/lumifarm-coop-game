// 從 data/ 讀取所有內容。改 JSON 不需要改程式。
(function () {
  const FILES = ["config", "strategies", "stakeholders", "missions", "prologue", "events", "incidents", "endings", "texts"];

  async function fetchJSON(path) {
    const res = await fetch(path, { cache: "no-cache" });
    if (!res.ok) throw new Error(`讀取 ${path} 失敗（${res.status}）`);
    return res.json();
  }

  async function loadAll() {
    const raw = {};
    const parts = await Promise.all(FILES.map((name) => fetchJSON(`data/${name}.json`)));
    FILES.forEach((name, i) => (raw[name] = parts[i]));

    // 載入序章與可玩任務的關卡對話，一個關卡一個檔案
    raw.dialogues = {};
    const levelIds = raw.prologue.levels
      .map((l) => l.id)
      .concat(raw.missions.filter((m) => m.playable).flatMap((m) => m.levels.map((l) => l.id)));
    const dialogues = await Promise.all(levelIds.map((id) => fetchJSON(`data/dialogues/${id}.json`)));
    levelIds.forEach((id, i) => (raw.dialogues[id] = dialogues[i]));

    return window.TransitionEngine.indexData(raw);
  }

  window.GameData = { loadAll };
})();
