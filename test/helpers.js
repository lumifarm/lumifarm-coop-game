const fs = require("fs");
const path = require("path");
const Engine = require("../js/engine.js");

const DATA_DIR = path.join(__dirname, "..", "data");

function readJSON(file) {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, file), "utf8"));
}

// 和瀏覽器端 js/data.js 讀一樣的檔案，回傳原始 JSON（測試可以先修改再 indexData）
function loadRaw() {
  const raw = {};
  ["config", "strategies", "stakeholders", "missions", "events", "endings", "texts"].forEach(
    (name) => (raw[name] = readJSON(`${name}.json`))
  );
  raw.dialogues = {};
  raw.missions
    .filter((m) => m.playable)
    .forEach((m) => m.levels.forEach((l) => (raw.dialogues[l.id] = readJSON(`dialogues/${l.id}.json`))));
  return raw;
}

function loadData() {
  return Engine.indexData(loadRaw());
}

// 依序選擇選項，回傳每一步的結果與最後的 state
function play(data, choices, { missionId = "m1", rng = () => 0 } = {}) {
  let state = Engine.createGame(data, missionId);
  const results = [];
  for (const optionId of choices) {
    const out = Engine.choose(data, state, optionId, rng);
    state = out.state;
    results.push(out.result);
  }
  return { state, results };
}

module.exports = { Engine, loadRaw, loadData, play, DATA_DIR };
