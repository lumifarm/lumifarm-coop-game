#!/usr/bin/env node
// 把工作坊整理的 CSV（一列一個選項）轉成 data/dialogues/<level_id>.json，並列出檢查報告。
//
// 用法：
//   npm run import-dialogues                   匯入 content/*.csv
//   npm run import-dialogues -- 檔案.csv       匯入指定檔案
//   npm run import-dialogues -- --dry-run      只檢查、不寫檔
//
// CSV 中出現的節點會整個取代 JSON 裡同 id 的節點（包含「待補」節點），其他節點保持不變。
// line 與 reaction 欄位可以用「||」分隔多個版本，遊戲會隨機挑一個出現。
// 有任何錯誤時不會寫入任何檔案。
const fs = require("fs");
const path = require("path");

const COLUMNS = [
  "level_id",
  "node_id",
  "speaker",
  "line",
  "option_id",
  "strategy",
  "option_text",
  "base",
  "ledger",
  "reaction",
  "next",
  "source",
  "realism",
];
const REQUIRED = ["level_id", "node_id", "speaker", "line", "option_id", "strategy", "option_text", "base", "next"];
const LEDGER_FIELDS = ["cost", "benefit"];
const VARIANT_SEP = "||";

// 「版本一||版本二」→ ["版本一", "版本二"]；只有一個版本時維持字串
function parseVariants(text) {
  const parts = String(text || "")
    .split(VARIANT_SEP)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 1 ? parts : parts[0] || "";
}

// RFC 4180 CSV：支援引號、引號內的逗號與換行、"" 跳脫。回傳二維陣列。
function parseCSV(text) {
  text = text.replace(/^﻿/, "");
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') inQuotes = false;
      else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

// 「farmer.cost+5;consumer.benefit-3」→ [{ role, field, delta }]
// 容許全形加減號（＋、−、－），方便在試算表裡直接打字。
function parseLedger(text) {
  const entries = [];
  const errors = [];
  String(text || "")
    .split(/[;；]/)
    .map((s) => s.trim().replace(/[＋]/g, "+").replace(/[−－]/g, "-").replace(/\s+/g, ""))
    .filter(Boolean)
    .forEach((part) => {
      const m = part.match(/^([a-z_]+)\.([a-z_]+)([+-]\d+)$/);
      if (!m) errors.push(`帳本格式錯誤「${part}」，應為 角色.欄位±數值，例如 farmer.cost+5`);
      else entries.push({ role: m[1], field: m[2], delta: Number(m[3]) });
    });
  return { entries, errors };
}

// rows：parseCSV 的結果（含標題列）。existing：{ levelId: { levelId, nodes } }。
// 回傳 { levels, report }，report = { errors, warnings, summary }；每則訊息都盡量附上 CSV 列號（標題列為第 1 列）。
function buildFromCSV(rows, { strategies, stakeholders, missions, prologue, existing }) {
  const errors = [];
  const warnings = [];
  const strategyIds = new Set(strategies.map((s) => s.id));
  const roleIds = new Set(stakeholders.map((s) => s.id));
  const startNodes = {};
  missions.concat(prologue ? [prologue] : []).forEach((m) => m.levels.forEach((l) => (startNodes[l.id] = l.startNode)));

  if (!rows.length) return { levels: {}, report: { errors: ["CSV 是空的"], warnings, summary: [] } };
  const header = rows[0].map((h) => h.trim());
  const missing = COLUMNS.filter((c) => !header.includes(c));
  if (missing.length) {
    errors.push(`第 1 列：缺少欄位 ${missing.join("、")}`);
    return { levels: {}, report: { errors, warnings, summary: [] } };
  }

  // 依關卡、節點分組；保留每個節點第一次出現的列號
  const csvNodes = {}; // levelId -> Map(nodeId -> { node, row, lineRow, optionRows })
  rows.slice(1).forEach((cells, i) => {
    const rowNo = i + 2;
    const r = {};
    header.forEach((h, idx) => (r[h] = (cells[idx] || "").trim()));
    const rowErrors = [];
    REQUIRED.forEach((col) => {
      if (!r[col]) rowErrors.push(`「${col}」不能空白`);
    });
    if (r.strategy && !strategyIds.has(r.strategy)) rowErrors.push(`策略「${r.strategy}」不在 strategies.json 裡`);
    if (r.speaker && !roleIds.has(r.speaker)) rowErrors.push(`說話者「${r.speaker}」不在 stakeholders.json 裡`);
    if (r.base && !/^[+-]?\d+$/.test(r.base.replace(/[−－]/g, "-").replace(/[＋]/g, "+")))
      rowErrors.push(`基礎值「${r.base}」必須是整數`);
    const ledger = parseLedger(r.ledger);
    ledger.errors.forEach((e) => rowErrors.push(e));
    ledger.entries.forEach((e) => {
      if (!roleIds.has(e.role)) rowErrors.push(`帳本角色「${e.role}」不在 stakeholders.json 裡`);
      if (!LEDGER_FIELDS.includes(e.field)) rowErrors.push(`帳本欄位「${e.field}」只能是 cost 或 benefit`);
    });
    if (rowErrors.length) {
      rowErrors.forEach((e) => errors.push(`第 ${rowNo} 列：${e}`));
      return;
    }

    const levelNodes = (csvNodes[r.level_id] = csvNodes[r.level_id] || new Map());
    let entry = levelNodes.get(r.node_id);
    if (!entry) {
      entry = { row: rowNo, rawLine: r.line, node: { id: r.node_id, speaker: r.speaker, line: parseVariants(r.line), options: [] }, optionRows: {} };
      levelNodes.set(r.node_id, entry);
    } else if (entry.rawLine !== r.line) {
      warnings.push(`第 ${rowNo} 列：節點 ${r.node_id} 的台詞和第 ${entry.row} 列不一致，採用第 ${entry.row} 列的版本`);
    }
    if (entry.optionRows[r.option_id]) {
      errors.push(`第 ${rowNo} 列：節點 ${r.node_id} 的選項 ${r.option_id} 和第 ${entry.optionRows[r.option_id]} 列重複`);
      return;
    }
    entry.optionRows[r.option_id] = rowNo;
    const option = {
      id: r.option_id,
      strategy: r.strategy,
      text: r.option_text,
      base: Number(r.base.replace(/[−－]/g, "-").replace(/[＋]/g, "+")),
      ledger: ledger.entries,
      reaction: parseVariants(r.reaction),
      next: r.next,
    };
    if (r.source || r.realism) option.source = { from: r.source, realism: r.realism };
    entry.node.options.push(option);
    entry.nextRows = entry.nextRows || [];
    entry.nextRows.push({ next: r.next, row: rowNo });
  });

  // 合併到現有 JSON，並做整體檢查
  const levels = {};
  const summary = [];
  Object.keys(csvNodes).forEach((levelId) => {
    const before = existing[levelId] ? existing[levelId].nodes : [];
    const nodes = before.map((n) => JSON.parse(JSON.stringify(n)));
    const endId = `${levelId}_end`;
    let added = 0;
    let modified = 0;
    let unchanged = 0;
    const csvEntries = csvNodes[levelId];

    // 有選項指向 <level>_end 但檔案還沒有結束節點時，自動建立
    const wantsEnd = [...csvEntries.values()].some((e) => e.nextRows.some((n) => n.next === endId));
    if (wantsEnd && !nodes.some((n) => n.id === endId)) nodes.push({ id: endId, end: true });

    csvEntries.forEach((entry, nodeId) => {
      const idx = nodes.findIndex((n) => n.id === nodeId);
      if (idx === -1) {
        const endIdx = nodes.findIndex((n) => n.end);
        nodes.splice(endIdx === -1 ? nodes.length : endIdx, 0, entry.node);
        added++;
      } else if (JSON.stringify(nodes[idx]) !== JSON.stringify(entry.node)) {
        nodes[idx] = entry.node;
        modified++;
      } else unchanged++;
    });

    const ids = new Set(nodes.map((n) => n.id));
    csvEntries.forEach((entry) =>
      entry.nextRows.forEach(({ next, row }) => {
        if (!ids.has(next)) errors.push(`第 ${row} 列：next「${next}」指向不存在的節點`);
      })
    );

    const byId = {};
    nodes.forEach((n) => (byId[n.id] = n));
    if (!nodes.some((n) => n.end)) errors.push(`關卡 ${levelId}：沒有結束節點（請讓選項的 next 指向 ${endId}）`);

    let start = startNodes[levelId];
    if (!start) {
      start = [...csvEntries.keys()][0];
      warnings.push(`關卡 ${levelId}：missions.json 裡找不到這個關卡，以 ${start} 當作開場節點檢查`);
    } else if (!byId[start]) {
      errors.push(`關卡 ${levelId}：開場節點 ${start} 不存在`);
    }

    // 從開場節點走得到哪些節點
    const reached = new Set();
    const queue = byId[start] ? [start] : [];
    while (queue.length) {
      const id = queue.shift();
      if (reached.has(id) || !byId[id]) continue;
      reached.add(id);
      (byId[id].options || []).forEach((o) => queue.push(o.next));
    }
    if (byId[start] && !nodes.some((n) => n.end && reached.has(n.id)))
      errors.push(`關卡 ${levelId}：從開場節點 ${start} 走不到結束節點`);
    nodes
      .filter((n) => !reached.has(n.id) && !n.end)
      .forEach((n) => warnings.push(`關卡 ${levelId}：節點 ${n.id} 從開場節點走不到`));
    nodes
      .filter((n) => n.todo && reached.has(n.id))
      .forEach((n) => warnings.push(`關卡 ${levelId}：節點 ${n.id} 仍是「待補」，遊戲會直接導向關卡結束`));

    levels[levelId] = { levelId, nodes };
    summary.push({ levelId, added, modified, unchanged });
  });

  return { levels, report: { errors, warnings, summary } };
}

function readJSON(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

// 從 dataDir 讀設定、匯入 csvFiles，回傳 { levels, report }；write 為 true 且沒有錯誤時寫入 JSON。
function importFiles(csvFiles, { dataDir, write }) {
  const context = {
    strategies: readJSON(path.join(dataDir, "strategies.json")),
    stakeholders: readJSON(path.join(dataDir, "stakeholders.json")),
    missions: readJSON(path.join(dataDir, "missions.json")),
    prologue: fs.existsSync(path.join(dataDir, "prologue.json")) ? readJSON(path.join(dataDir, "prologue.json")) : null,
    existing: {},
  };
  const dialoguesDir = path.join(dataDir, "dialogues");
  if (fs.existsSync(dialoguesDir)) {
    fs.readdirSync(dialoguesDir)
      .filter((f) => f.endsWith(".json"))
      .forEach((f) => {
        const json = readJSON(path.join(dialoguesDir, f));
        context.existing[json.levelId] = json;
      });
  }

  const merged = { levels: {}, report: { errors: [], warnings: [], summary: [] } };
  csvFiles.forEach((file) => {
    const name = path.basename(file);
    const { levels, report } = buildFromCSV(parseCSV(fs.readFileSync(file, "utf8")), context);
    report.errors.forEach((e) => merged.report.errors.push(`${name} ${e}`));
    report.warnings.forEach((w) => merged.report.warnings.push(`${name} ${w}`));
    report.summary.forEach((s) => merged.report.summary.push({ file: name, ...s }));
    Object.assign(merged.levels, levels);
    // 下一個檔案以這次的結果為基礎繼續合併
    Object.assign(context.existing, levels);
  });

  if (write && !merged.report.errors.length) {
    fs.mkdirSync(dialoguesDir, { recursive: true });
    Object.values(merged.levels).forEach((level) => {
      fs.writeFileSync(path.join(dialoguesDir, `${level.levelId}.json`), JSON.stringify(level, null, 2) + "\n");
    });
  }
  return merged;
}

function main(argv) {
  const root = path.resolve(__dirname, "..");
  const dryRun = argv.includes("--dry-run");
  let files = argv.filter((a) => !a.startsWith("--"));
  if (!files.length) {
    const contentDir = path.join(root, "content");
    files = fs.existsSync(contentDir)
      ? fs.readdirSync(contentDir).filter((f) => f.toLowerCase().endsWith(".csv")).map((f) => path.join(contentDir, f))
      : [];
  }
  if (!files.length) {
    console.log("content/ 裡沒有 CSV 檔。把工作坊的試算表下載成 CSV 放進 content/ 再執行一次。");
    return 0;
  }

  const { report } = importFiles(files, { dataDir: path.join(root, "data"), write: !dryRun });
  console.log("＝＝ 對話匯入報告 ＝＝");
  report.summary.forEach((s) =>
    console.log(`${s.file}｜${s.levelId}：新增 ${s.added} 個節點、修改 ${s.modified} 個、未變動 ${s.unchanged} 個`)
  );
  if (report.warnings.length) {
    console.log(`\n⚠️ 警告 ${report.warnings.length} 則`);
    report.warnings.forEach((w) => console.log(`  - ${w}`));
  }
  if (report.errors.length) {
    console.log(`\n❌ 錯誤 ${report.errors.length} 則（沒有寫入任何檔案）`);
    report.errors.forEach((e) => console.log(`  - ${e}`));
    return 1;
  }
  console.log(dryRun ? "\n✅ 檢查通過（--dry-run，沒有寫檔）" : "\n✅ 已寫入 data/dialogues/");
  return 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { parseCSV, parseLedger, parseVariants, buildFromCSV, importFiles };
