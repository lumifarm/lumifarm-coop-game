const test = require("node:test");
const assert = require("node:assert/strict");
const { Engine, loadRaw, loadData, play } = require("./helpers");

const burden = (state, role) => Engine.burden(state.ledger, role);
const trustPath = (results) => [results[0].trustBefore, ...results.map((r) => r.trustAfter)];

test.describe("規格「測試路徑」：關卡一", () => {
  const data = loadData();

  test("路徑 1：C → n2b A → n3 B 說服成功，帳本平衡", () => {
    const { state, results } = play(data, ["C", "A", "B"]);
    assert.deepEqual(trustPath(results), [40, 65, 85, 100]);
    assert.equal(results[2].levelPassed, true);
    assert.equal(burden(state, "farmer"), -10);
    assert.equal(burden(state, "consumer"), 15);
    assert.equal(burden(state, "organizer"), -10);
    assert.deepEqual(results[2].events, []);
  });

  test("路徑 2：C → n2b B → n3 C 談成了，但成本壓在農友身上，觸發農友事件卡", () => {
    const { state, results } = play(data, ["C", "B", "C"]);
    assert.deepEqual(trustPath(results), [40, 65, 70, 70]);
    assert.equal(results[2].levelPassed, true);
    assert.deepEqual(state.ledger.farmer, { cost: 30, benefit: 10 });
    assert.equal(burden(state, "farmer"), 20);
    assert.deepEqual(results[2].events.map((e) => e.id), ["ev_farmer_exit"]);
    // 事件卡讓下一關開局信任度 −10
    assert.equal(state.levelIndex, 1);
    assert.equal(state.trust, 30);
  });

  test("路徑 3：A → n2a C 信任度掉到 10，立即失敗", () => {
    const { state, results } = play(data, ["A", "C"]);
    assert.deepEqual(trustPath(results), [40, 25, 10]);
    assert.equal(results[1].levelEnded, true);
    assert.equal(results[1].levelPassed, false);
    assert.equal(results[1].endReason, "collapse");
    assert.equal(state.ledger.farmer.cost, 10);
    assert.equal(state.finished, true);
    assert.equal(state.ending.id, "fail");
  });

  test("路徑 4：D → n2a A → n3 A 走到結束節點但未達 70，組織者負擔 20", () => {
    const { state, results } = play(data, ["D", "A", "A"]);
    assert.deepEqual(trustPath(results), [40, 50, 75, 60]);
    assert.equal(results[2].levelPassed, false);
    assert.equal(results[2].endReason, "end");
    assert.equal(state.ledger.organizer.cost, 20);
    assert.equal(burden(state, "organizer"), 20);
    assert.equal(state.ending.id, "fail");
    // 最後一關（因失敗而結束）後才觸發的事件，放到結局尾聲
    assert.deepEqual(state.epilogueEvents.map((e) => e.id), ["ev_organizer_burnout"]);
  });
});

test.describe("信任度計算", () => {
  const data = loadData();

  test("每個選項的變化 = 基礎值 + 對象好感值", () => {
    for (const levelId of Object.keys(data.nodes)) {
      const mission = data.missions.find((m) => m.levels.some((l) => l.id === levelId));
      const npc = mission.levels.find((l) => l.id === levelId).npc;
      for (const node of Object.values(data.nodes[levelId])) {
        for (const option of node.options || []) {
          const d = Engine.trustDelta(data, npc, option);
          assert.equal(d.delta, option.base + data.stakeholdersById[npc].affinity[option.strategy]);
        }
      }
    }
  });

  test("結果限制在 0–100", () => {
    const raw = loadRaw();
    raw.config.trustStart = 95;
    const { results } = play(Engine.indexData(raw), ["C"]);
    assert.equal(results[0].delta, 25);
    assert.equal(results[0].trustAfter, 100);

    const raw2 = loadRaw();
    raw2.config.trustStart = 12;
    raw2.config.failThreshold = -1; // 讓它不會立即失敗，才看得到下限
    const out = play(Engine.indexData(raw2), ["A"]);
    assert.equal(out.results[0].trustAfter, 0);
  });

  test("信任度剛好等於失敗門檻（含）就立即失敗", () => {
    const raw = loadRaw();
    raw.config.trustStart = 25; // A：−15 → 10
    const { results, state } = play(Engine.indexData(raw), ["A"]);
    assert.equal(results[0].trustAfter, 10);
    assert.equal(results[0].endReason, "collapse");
    assert.equal(state.levelResults.length, 1);
  });

  test("超過回合上限視為走到結束節點", () => {
    const raw = loadRaw();
    raw.config.maxTurns = 2;
    const { results } = play(Engine.indexData(raw), ["C", "A"]);
    assert.equal(results[1].levelEnded, true);
    assert.equal(results[1].endReason, "max_turns");
    assert.equal(results[1].levelPassed, true); // 85 ≥ 70
  });

  test("「待補」節點直接導向關卡結束，並套用關卡自己的門檻", () => {
    const data = loadData();
    const { results, state } = play(data, ["C", "A", "B", "B"]); // 關卡二選 B：40 + 15 = 55
    const r = results[3];
    assert.equal(r.levelId, "m1_l2");
    assert.equal(r.levelEnded, true);
    assert.equal(r.levelPassed, true);
    assert.equal(state.levelResults[1].threshold, 50);
  });
});

test.describe("事件卡", () => {
  test("burden ≥ 20 觸發對應角色的事件卡，同一張卡一局只出現一次", () => {
    const data = loadData();
    // 路徑 2 過關卡一（農友 burden 20）→ 關卡二選 A（信任 30+20=50 過關）
    const { state, results } = play(data, ["C", "B", "C", "A"]);
    assert.deepEqual(results[2].events.map((e) => e.id), ["ev_farmer_exit"]);
    // 關卡二結束時農友 burden 仍是 20，但事件卡已經用過，不會再抽
    assert.equal(burden(state, "farmer"), 20);
    assert.deepEqual(results[3].events, []);
    assert.deepEqual(state.firedEvents, ["ev_farmer_exit"]);
  });

  test("burden 未達 20 不會觸發", () => {
    const data = loadData();
    const { results } = play(data, ["C", "A", "B"]); // consumer burden 15
    assert.deepEqual(results[2].events, []);
  });

  test("事件卡效果可以在資料裡改，不需改程式", () => {
    const raw = loadRaw();
    raw.events.find((e) => e.id === "ev_farmer_exit").effect = { nextLevelTrust: -25, ledger: [{ role: "farmer", field: "benefit", delta: 5 }] };
    const { state } = play(Engine.indexData(raw), ["C", "B", "C"]);
    assert.equal(state.trust, 15);
    assert.equal(state.ledger.farmer.benefit, 15);
  });
});

test.describe("結局判定", () => {
  const data = loadData();

  test("公正轉型：三關都成功、出場角色都付出 ≥ 5、沒有人負擔 ≥ 20", () => {
    // D → n2a B → n3 B，關卡二 A，關卡三 B
    const { state } = play(data, ["D", "B", "B", "A", "B"]);
    assert.equal(state.finished, true);
    assert.deepEqual(state.levelResults.map((r) => r.passed), [true, true, true]);
    assert.equal(state.ending.id, "just");
    for (const role of ["farmer", "venue", "consumer", "organizer"]) {
      assert.ok(state.ledger[role].cost >= 5, `${role} cost`);
      assert.ok(burden(state, role) < 20, `${role} burden`);
    }
  });

  test("表面成功：三關都成功，但有角色從頭到尾沒改變", () => {
    const { state } = play(data, ["C", "A", "B", "B", "B"]);
    assert.equal(state.ending.id, "surface");
    assert.deepEqual(state.ending.unchanged, ["venue", "organizer"]);
    assert.deepEqual(state.ending.overburdened, []);
  });

  test("表面成功：三關都成功，但有角色負擔 ≥ 20", () => {
    // 路徑 2 → 關卡二 A（剛好 50 過關）→ 關卡三 B
    const { state } = play(data, ["C", "B", "C", "A", "B"]);
    assert.deepEqual(state.levelResults.map((r) => r.passed), [true, true, true]);
    assert.equal(state.ending.id, "surface");
    assert.deepEqual(state.ending.overburdened, ["farmer"]);
  });

  test("轉型失敗：任一關未說服成功", () => {
    // 關卡二選 C（只講理念）：40 − 15 = 25 < 50
    const { state, results } = play(data, ["C", "A", "B", "C"]);
    assert.equal(results[3].levelPassed, false);
    assert.equal(state.finished, true);
    assert.equal(state.ending.id, "fail");
    assert.equal(state.levelResults.length, 2);
  });

  test("觸發事件卡後選次好的選項會失敗（骨架門檻 50）", () => {
    const { state } = play(data, ["C", "B", "C", "B"]); // 30 + 15 = 45
    assert.equal(state.ending.id, "fail");
  });

  test("修改 data 裡的門檻即可改變結果，不需改程式", () => {
    const raw = loadRaw();
    raw.missions[0].levels[0].passThreshold = 90;
    const { state } = play(Engine.indexData(raw), ["C", "B", "C"]);
    assert.equal(state.ending.id, "fail");
  });
});

test("choose 不修改傳入的 state", () => {
  const data = loadData();
  const s0 = Engine.createGame(data, "m1");
  const snapshot = JSON.stringify(s0);
  Engine.choose(data, s0, "C");
  assert.equal(JSON.stringify(s0), snapshot);
});
