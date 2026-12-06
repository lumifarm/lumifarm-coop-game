const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { parseCSV, parseLedger, parseVariants, importFiles } = require("../tools/import-dialogues.js");
const { Engine, DATA_DIR } = require("./helpers");

const CONTENT = path.join(__dirname, "..", "content");
const EXAMPLE = path.join(CONTENT, "examples", "example.csv");
const HEADER = "level_id,node_id,speaker,line,option_id,strategy,option_text,base,ledger,reaction,next,source,realism";

// 複製 data/ 到暫存資料夾，避免測試動到真正的內容
function tempData() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "transition-"));
  fs.cpSync(DATA_DIR, dir, { recursive: true });
  return dir;
}

function writeCSV(dir, lines) {
  const file = path.join(dir, "test.csv");
  fs.writeFileSync(file, [HEADER, ...lines].join("\n"));
  return file;
}

test("parseCSV 支援引號、逗號、換行與 BOM", () => {
  const rows = parseCSV('﻿a,b\r\n"有,逗號","有""引號""\n換行"\n');
  assert.deepEqual(rows, [["a", "b"], ["有,逗號", '有"引號"\n換行']]);
});

test("parseLedger 解析多筆、全形符號與錯誤格式", () => {
  assert.deepEqual(parseLedger("farmer.cost+5; consumer.benefit－3").entries, [
    { role: "farmer", field: "cost", delta: 5 },
    { role: "consumer", field: "benefit", delta: -3 },
  ]);
  assert.equal(parseLedger("farmer+5").errors.length, 1);
  assert.deepEqual(parseLedger("").entries, []);
});

test("parseVariants 用 || 分隔多個版本", () => {
  assert.deepEqual(parseVariants("一||二 || 三"), ["一", "二", "三"]);
  assert.equal(parseVariants("只有一個"), "只有一個");
  assert.equal(parseVariants(""), "");
});

test("content/ 的劇本 CSV 和 data/dialogues 的 JSON 保持同步", () => {
  const files = fs.readdirSync(CONTENT).filter((f) => f.endsWith(".csv")).map((f) => path.join(CONTENT, f));
  assert.ok(files.length > 0);
  const { levels, report } = importFiles(files, { dataDir: tempData(), write: false });
  assert.deepEqual(report.errors, []);
  for (const [levelId, level] of Object.entries(levels)) {
    const committed = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "dialogues", `${levelId}.json`), "utf8"));
    assert.deepEqual(level, committed, `${levelId} 和 CSV 不一致，請執行 npm run import-dialogues`);
  }
});

test("範例 CSV 匯入成正確的 JSON，取代同 id 的節點", () => {
  const dir = tempData();
  const { report } = importFiles([EXAMPLE], { dataDir: dir, write: true });
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.summary.map(({ levelId, added, modified }) => ({ levelId, added, modified })), [
    { levelId: "m1_l2", added: 0, modified: 1 },
  ]);

  const json = JSON.parse(fs.readFileSync(path.join(dir, "dialogues", "m1_l2.json"), "utf8"));
  assert.deepEqual(json.nodes.map((n) => n.id), ["m1_l2_n1", "m1_l2_n2", "m1_l2_n3", "m1_l2_end"]);
  const n2 = json.nodes[1];
  assert.equal(n2.todo, undefined);
  assert.equal(n2.speaker, "venue");
  assert.equal(n2.line, "那分完的菜渣和清潔誰負責？");
  assert.deepEqual(n2.options[0], {
    id: "A",
    strategy: "share_risk",
    text: "每次由當天的社員輪值清潔，寫進約定裡。",
    base: 5,
    ledger: [
      { role: "consumer", field: "cost", delta: 5 },
      { role: "venue", field: "benefit", delta: 5 },
    ],
    reaction: "有人輪值的話，我們可以接受。",
    next: "m1_l2_end",
    source: { from: "2026-10 線上工作坊第 2 組", realism: "聽說" },
  });
  assert.equal(n2.options[1].base, -5);

  // 匯入後的資料引擎可以直接玩：關卡二變成兩回合
  const raw = {};
  ["config", "strategies", "stakeholders", "missions", "prologue", "events", "incidents", "endings"].forEach(
    (n) => (raw[n] = JSON.parse(fs.readFileSync(path.join(dir, `${n}.json`), "utf8")))
  );
  raw.dialogues = {};
  ["m1_l1", "m1_l2", "m1_l3"].forEach(
    (id) => (raw.dialogues[id] = JSON.parse(fs.readFileSync(path.join(dir, "dialogues", `${id}.json`), "utf8")))
  );
  const data = Engine.indexData(raw);
  const rng = () => 0.5;
  let state = Engine.createGame(data, "m1", rng);
  for (const id of ["C", "A", "B", "A"]) state = Engine.choose(data, state, id, rng).state;
  assert.equal(state.levelIndex, 1);
  assert.equal(state.nodeId, "m1_l2_n2");
});

test("錯誤會列出 CSV 列號，而且不寫入任何檔案", () => {
  const dir = tempData();
  const before = fs.readFileSync(path.join(dir, "dialogues", "m1_l2.json"), "utf8");
  const file = writeCSV(dir, [
    "m1_l2,m1_l2_n2,venue,台詞,A,bribe,選項,5,,反應,m1_l2_end,,",
    "m1_l2,m1_l2_n2,venue,台詞,B,calc,選項,abc,alien.cost+5,反應,m1_l2_end,,",
    "m1_l2,m1_l2_n2,venue,台詞,C,calc,選項,5,farmer.money+5,反應,m1_l2_nowhere,,",
  ]);
  const { report } = importFiles([file], { dataDir: dir, write: true });
  const text = report.errors.join("\n");
  assert.match(text, /第 2 列：策略「bribe」不在 strategies\.json 裡/);
  assert.match(text, /第 3 列：基礎值「abc」必須是整數/);
  assert.match(text, /第 3 列：帳本角色「alien」/);
  assert.match(text, /第 4 列：帳本欄位「money」/);
  assert.equal(fs.readFileSync(path.join(dir, "dialogues", "m1_l2.json"), "utf8"), before);
});

test("next 指向不存在的節點會報錯並附列號", () => {
  const dir = tempData();
  const file = writeCSV(dir, ["m1_l2,m1_l2_n2,venue,台詞,A,calc,選項,5,,反應,m1_l2_n9,,"]);
  const { report } = importFiles([file], { dataDir: dir, write: false });
  assert.match(report.errors.join("\n"), /第 2 列：next「m1_l2_n9」指向不存在的節點/);
});

test("同一節點台詞不一致時列出警告", () => {
  const dir = tempData();
  const file = writeCSV(dir, [
    "m1_l2,m1_l2_n2,venue,台詞一,A,calc,選項,5,,反應,m1_l2_end,,",
    "m1_l2,m1_l2_n2,venue,台詞二,B,calc,選項,5,,反應,m1_l2_end,,",
  ]);
  const { report } = importFiles([file], { dataDir: dir, write: false });
  assert.deepEqual(report.errors, []);
  assert.match(report.warnings.join("\n"), /第 3 列：節點 m1_l2_n2 的台詞和第 2 列不一致/);
});

test("新關卡：自動建立結束節點；走不到結束節點會報錯", () => {
  const dir = tempData();
  const ok = writeCSV(dir, ["x_l1,x_l1_n1,school,台詞,A,common_value,選項,5,school.benefit+5,反應,x_l1_end,,"]);
  const good = importFiles([ok], { dataDir: dir, write: true });
  assert.deepEqual(good.report.errors, []);
  assert.equal(good.report.summary[0].added, 1);
  assert.match(good.report.warnings.join("\n"), /missions\.json 裡找不到這個關卡/);
  const json = JSON.parse(fs.readFileSync(path.join(dir, "dialogues", "x_l1.json"), "utf8"));
  assert.deepEqual(json.nodes.map((n) => n.id), ["x_l1_n1", "x_l1_end"]);

  const loop = writeCSV(dir, [
    "x_l2,x_l2_n1,distributor,台詞,A,calc,選項,5,,反應,x_l2_n2,,",
    "x_l2,x_l2_n2,distributor,台詞,A,calc,選項,5,,反應,x_l2_n1,,",
  ]);
  const bad = importFiles([loop], { dataDir: dir, write: false });
  assert.match(bad.report.errors.join("\n"), /關卡 x_l2：沒有結束節點/);
});
