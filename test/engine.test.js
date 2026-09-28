const test = require("node:test");
const assert = require("node:assert/strict");
const { Engine, loadRaw, loadData, play, fixedRng } = require("./helpers");

const burden = (state, role) => Engine.burden(state.ledger, role);
const trustPath = (results) => [results[0].trustBefore, ...results.map((r) => r.trustAfter)];
// 依序回傳指定值的 rng，用完後固定回傳 0.5
const seq = (...values) => () => (values.length ? values.shift() : 0.5);

test.describe("規格「測試路徑」：任務一關卡一", () => {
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
    assert.deepEqual(results[2].events.map((e) => e.id), ["ev_farmer_exit"]);
    assert.equal(state.levelIndex, 1);
    assert.equal(state.trust, 30); // 事件卡：下一關開局 −10
  });

  test("路徑 3：A → n2a C 信任度掉到 10，立即失敗", () => {
    const { state, results } = play(data, ["A", "C"]);
    assert.deepEqual(trustPath(results), [40, 25, 10]);
    assert.equal(results[1].endReason, "collapse");
    assert.equal(state.ledger.farmer.cost, 10);
    assert.equal(state.ending.id, "fail");
  });

  test("路徑 4：D → n2a A → n3 A 走到結束節點但未達 70，組織者負擔 20", () => {
    const { state, results } = play(data, ["D", "A", "A"]);
    assert.deepEqual(trustPath(results), [40, 50, 75, 60]);
    assert.equal(results[2].levelPassed, false);
    assert.equal(results[2].endReason, "end");
    assert.equal(burden(state, "organizer"), 20);
    assert.equal(state.ending.id, "fail");
    assert.deepEqual(state.epilogueEvents.map((e) => e.id), ["ev_organizer_burnout"]);
  });
});

test.describe("信任度計算", () => {
  const data = loadData();

  test("每個選項的變化 = 基礎值 + 對象好感值（所有關卡、包含序章）", () => {
    for (const levelId of Object.keys(data.nodes)) {
      const npc = Engine.findLevel(data, levelId).npc;
      for (const node of Object.values(data.nodes[levelId])) {
        for (const option of node.options || []) {
          const d = Engine.trustDelta(data, npc, option);
          assert.equal(d.delta, option.base + data.stakeholdersById[npc].affinity[option.strategy], `${node.id} ${option.id}`);
        }
      }
    }
  });

  test("臨場反應在 ±trustJitter 之間，並加進信任度變化", () => {
    const J = data.config.trustJitter;
    let state = Engine.createGame(data, "m1", fixedRng);
    const low = Engine.choose(data, state, "C", seq(0)).result; // 25 − 5
    assert.equal(low.jitter, -J);
    assert.equal(low.delta, 25 - J);
    const high = Engine.choose(data, state, "C", seq(0.9999)).result;
    assert.equal(high.jitter, J);
    assert.equal(high.trustAfter, 40 + 25 + J);
    for (let i = 0; i < 200; i++) {
      const r = Engine.choose(data, state, "C").result;
      assert.ok(r.jitter >= -J && r.jitter <= J);
      assert.equal(r.delta, r.base + r.affinity + r.jitter);
    }
  });

  test("結果限制在 0–100", () => {
    const raw = loadRaw();
    raw.config.trustStart = 95;
    const { results } = play(Engine.indexData(raw), ["C"]);
    assert.equal(results[0].trustAfter, 100);

    const raw2 = loadRaw();
    raw2.config.trustStart = 12;
    raw2.config.failThreshold = -1;
    assert.equal(play(Engine.indexData(raw2), ["A"]).results[0].trustAfter, 0);
  });

  test("信任度剛好等於失敗門檻（含）就立即失敗", () => {
    const raw = loadRaw();
    raw.config.trustStart = 25; // A：−15 → 10
    const { results } = play(Engine.indexData(raw), ["A"]);
    assert.equal(results[0].trustAfter, 10);
    assert.equal(results[0].endReason, "collapse");
  });

  test("超過回合上限視為走到結束節點", () => {
    const raw = loadRaw();
    raw.config.maxTurns = 2;
    const { results } = play(Engine.indexData(raw), ["C", "A"]);
    assert.equal(results[1].endReason, "max_turns");
    assert.equal(results[1].levelPassed, true);
  });

  test("「待補」節點直接導向關卡結束", () => {
    const raw = loadRaw();
    const l2 = raw.dialogues.m1_l2.nodes;
    l2.splice(l2.findIndex((n) => n.id === "m1_l2_n2"), 1, { id: "m1_l2_n2", todo: true });
    const { results } = play(Engine.indexData(raw), ["C", "A", "B", "A"]);
    assert.equal(results[3].levelId, "m1_l2");
    assert.equal(results[3].levelEnded, true);
    assert.equal(results[3].endReason, "end");
  });
});

test.describe("隨機選項與台詞", () => {
  const data = loadData();

  test("每個節點顯示 optionsShown 個選項，而且至少有一個好選項", () => {
    const n = data.config.optionsShown;
    for (const levelId of Object.keys(data.nodes)) {
      const npc = Engine.findLevel(data, levelId).npc;
      for (const node of Object.values(data.nodes[levelId])) {
        if (!node.options) continue;
        const hasGood = node.options.some((o) => Engine.trustDelta(data, npc, o).delta >= data.config.goodOptionMin);
        for (let i = 0; i < 100; i++) {
          const shown = Engine.drawOptions(data, npc, node, Math.random);
          assert.equal(shown.length, Math.min(n, node.options.length));
          assert.equal(new Set(shown).size, shown.length, "不重複");
          if (hasGood) {
            const good = shown.some(
              (id) => Engine.trustDelta(data, npc, node.options.find((o) => o.id === id)).delta >= data.config.goodOptionMin
            );
            assert.ok(good, `${node.id} 抽出的選項沒有好選項`);
          }
        }
      }
    }
  });

  test("選項池會隨機變化", () => {
    const node = data.nodes.m1_l1.m1_l1_n1; // 6 個選項
    const seen = new Set();
    for (let i = 0; i < 100; i++) seen.add(Engine.drawOptions(data, "farmer", node, Math.random).slice().sort().join());
    assert.ok(seen.size > 3);
  });

  test("多版本台詞會隨機出現其中一個", () => {
    const lines = data.nodes.m1_l2.m1_l2_n1.line;
    assert.ok(Array.isArray(lines) && lines.length === 2);
    const seen = new Set();
    for (let i = 0; i < 50; i++) {
      // 關卡一走 C → A → B 一定過關，接著進入關卡二的開場節點
      const { state } = play(data, ["C", "A", "B"], { rng: Math.random });
      assert.equal(state.nodeId, "m1_l2_n1");
      assert.ok(lines.includes(state.line));
      seen.add(state.line);
    }
    assert.equal(seen.size, 2);
  });
});

test.describe("突發狀況", () => {
  test("觸發時改變信任度與帳本，每關最多一次，同一張一局一次", () => {
    const raw = loadRaw();
    raw.config.incidentChance = 1;
    raw.config.trustJitter = 0;
    raw.incidents = [
      { id: "x1", title: "t", text: "t", effect: { trust: -5, ledger: [{ role: "farmer", field: "cost", delta: 5 }] } },
      { id: "x2", title: "t", text: "t", roles: ["consumer"], effect: { trust: 5 } },
    ];
    const data = Engine.indexData(raw);
    let state = Engine.createGame(data, "m1", fixedRng);
    let r = Engine.choose(data, state, "C", fixedRng);
    assert.equal(r.result.incident.id, "x1");
    assert.equal(r.result.trustAfterChoice, 65);
    assert.equal(r.result.trustAfter, 60);
    assert.equal(r.state.ledger.farmer.cost, 5);
    // 同一關第二回合不會再觸發
    r = Engine.choose(data, r.state, "A", fixedRng);
    assert.equal(r.result.incident, null);
    // 關卡二（據點）：x1 已用過，x2 只限消費者 → 沒有可用的突發狀況
    r = Engine.choose(data, r.state, "B", fixedRng);
    r = Engine.choose(data, r.state, "A", fixedRng);
    assert.equal(r.result.levelId, "m1_l2");
    assert.equal(r.result.incident, null);
  });

  test("機率為 0 時不會觸發", () => {
    const raw = loadRaw();
    raw.config.incidentChance = 0;
    const data = Engine.indexData(raw);
    for (let i = 0; i < 50; i++) {
      let s = Engine.createGame(data, "m1");
      while (!s.finished) {
        const r = Engine.choose(data, s, s.shownOptions[0]);
        assert.equal(r.result.incident, null);
        s = r.state;
      }
    }
  });
});

test.describe("序章與關係", () => {
  const data = loadData();

  function playPrologue(choices) {
    let state = Engine.createGame(data, null, fixedRng);
    const results = [];
    for (const id of choices) {
      const out = Engine.choose(data, state, id, fixedRng);
      state = out.state;
      results.push(out.result);
    }
    return { state, results };
  }

  test("序章依序拜訪四位，不會輸，結束後進入選路線", () => {
    const { state, results } = playPrologue(["C", "C", "B", "A", "A", "A", "B", "F"]);
    assert.deepEqual(state.prologueResults.map((r) => r.npc), ["farmer", "venue", "distributor", "community"]);
    assert.equal(state.stage, "choose");
    assert.equal(results[7].prologueDone, true);
    assert.equal(state.finished, false);
  });

  test("信任度決定關係：夥伴、認識、疏遠", () => {
    // 農友：C(+20) C(+20) → 80 夥伴；據點：E(−15) D(−15) → 10 疏遠；通路：E(+5) C(+10) → 55 認識；社群：B F → 80 夥伴
    const { state } = playPrologue(["C", "C", "E", "D", "E", "C", "B", "F"]);
    assert.deepEqual(
      state.prologueResults.map((r) => [r.npc, r.relation]),
      [["farmer", "ally"], ["venue", "rift"], ["distributor", "acquainted"], ["community", "ally"]]
    );
  });

  test("序章中途信任度掉到 10 以下只會結束那次拜訪", () => {
    // 據點 E：40 − 15 = 25，D：25 − 15 = 10 → 走人，但遊戲繼續
    const { state, results } = playPrologue(["C", "C", "E", "D"]);
    assert.equal(results[3].endReason, "collapse");
    assert.equal(state.stage, "prologue");
    assert.equal(Engine.currentLevel(data, state).npc, "distributor");
  });

  test("路線上遇到夥伴開局 +10、疏遠 −10，帳本延續序章", () => {
    const { state } = playPrologue(["C", "C", "E", "D", "E", "C", "B", "F"]);
    const m1 = Engine.startRoute(data, state, "m1", fixedRng); // 第一關農友是夥伴
    assert.equal(m1.trust, 50);
    assert.deepEqual(m1.levelStart, { base: 40, event: 0, relation: 10 });
    assert.deepEqual(m1.ledger, state.ledger);
    const m3 = Engine.startRoute(data, state, "m3", fixedRng); // 第一關地方社群是夥伴
    assert.equal(m3.trust, 50);
    // 走 m1 到據點（疏遠）
    let s = m1;
    for (const id of ["C", "A", "B"]) s = Engine.choose(data, s, id, fixedRng).state;
    assert.equal(Engine.currentLevel(data, s).npc, "venue");
    assert.equal(s.levelStart.relation, -10);
  });

  test("跳過序章：沒有關係加成", () => {
    const s = Engine.createGame(data, "m2", fixedRng);
    assert.equal(s.stage, "route");
    assert.equal(s.trust, 40);
    assert.deepEqual(s.relations, {});
  });
});

test.describe("事件卡", () => {
  const data = loadData();

  test("burden ≥ 20 觸發對應角色的事件卡，同一張卡一局只出現一次", () => {
    const { state, results } = play(data, ["C", "B", "C", "A", "A", "A"]);
    assert.deepEqual(results[2].events.map((e) => e.id), ["ev_farmer_exit"]);
    assert.ok(burden(state, "farmer") >= 20);
    assert.deepEqual(results[5].events, []);
    assert.deepEqual(state.firedEvents, ["ev_farmer_exit"]);
  });

  test("事件卡效果可以在資料裡改，不需改程式", () => {
    const raw = loadRaw();
    raw.events.find((e) => e.id === "ev_farmer_exit").effect = { nextLevelTrust: -25, ledger: [{ role: "farmer", field: "benefit", delta: 5 }] };
    const { state } = play(Engine.indexData(raw), ["C", "B", "C"]);
    assert.equal(state.trust, 15);
    assert.equal(state.ledger.farmer.benefit, 15);
  });
});

test.describe("五種結局", () => {
  const data = loadData();
  const cases = [
    ["m1", "just", "A,A,D,A,A,A,A,F,A"],
    ["m1", "surface", "A,A,D,A,A,A,A,A,A"],
    ["m1", "burnout", "A,A,D,A,A,A,A,A,C"],
    ["m1", "captured", "D,E,B,A,A,A,A,A,A"],
    ["m1", "fail", "A,A,A"],
    ["m2", "just", "A,A,A,A,A,A,A,B,A"],
    ["m2", "surface", "A,A,A,A,A,A,A,A,A"],
    ["m2", "burnout", "A,A,A,A,A,A,A,A,B"],
    ["m2", "captured", "A,A,A,A,A,A,A,D,D"],
    ["m2", "fail", "A,A,A,A,A,A,A,A,E"],
    ["m3", "just", "A,A,A,A,B,A,A,A,A,A,A,A"],
    ["m3", "surface", "A,A,A,A,A,A,A,A,A,A,A,A"],
    ["m3", "burnout", "A,A,A,A,A,A,A,A,A,B,A,B"],
    ["m3", "captured", "A,A,A,B,A,C,A,A,A,E,D,C"],
    ["m3", "fail", "A,A,A,A,A,A,A,A,A,A,A,E"],
  ];
  for (const [missionId, ending, path] of cases) {
    test(`${missionId}：${path} → ${ending}`, () => {
      const { state } = play(data, path.split(","), { missionId });
      assert.equal(state.finished, true);
      assert.equal(state.ending.id, ending);
    });
  }

  test("公正轉型：三關都成功、出場角色都付出 ≥ 5、沒有人負擔 ≥ 20、沒有被收編", () => {
    const { state } = play(data, "A,A,D,A,A,A,A,F,A".split(","));
    for (const role of Engine.castOf(data.missionsById.m1)) {
      assert.ok(state.ledger[role].cost >= 5, `${role} cost`);
      assert.ok(burden(state, role) < 20, `${role} burden`);
    }
  });

  test("一個人的合作社：小光負擔 ≥ 20", () => {
    const { state } = play(data, "A,A,D,A,A,A,A,A,C".split(","));
    assert.ok(burden(state, "organizer") >= 20);
  });

  test("被收編：通路拿到的比付出多 15 以上", () => {
    const { state } = play(data, "D,E,B,A,A,A,A,A,A".split(","));
    assert.deepEqual(state.ending.captured, ["distributor"]);
    assert.ok(-burden(state, "distributor") >= 15);
  });

  test("m3：讓公部門掛名成果、砍農友預算討好審查 → 公部門收編", () => {
    const { state } = play(data, "A,A,A,B,A,C,A,A,A,E,D,C".split(","), { missionId: "m3" });
    assert.deepEqual(state.ending.captured, ["government"]);
    assert.ok(state.levelResults.every((r) => r.passed), "審查通過了，但主導權被拿走");
  });

  test("序章讓通路主導定價，就算路線上沒遇到通路也會被收編", () => {
    let state = Engine.createGame(data, null, fixedRng);
    for (const id of ["C", "C", "A", "A", "F", "D", "B", "F"]) state = Engine.choose(data, state, id, fixedRng).state;
    assert.ok(-burden(state, "distributor") >= 15);
    state = Engine.startRoute(data, state, "m1", fixedRng);
    for (const id of "A,A,B,A,A,A,A,A,A".split(",")) state = Engine.choose(data, state, id, fixedRng).state;
    assert.equal(state.ending.id, "captured");
    assert.ok(state.ending.captured.includes("distributor"));
  });

  test("m3 是四方平台：地方社群 → 農友 → 據點 → 公部門，每關都有專屬經驗談", () => {
    const m3 = data.missionsById.m3;
    assert.deepEqual(m3.levels.map((l) => l.npc), ["community", "farmer", "venue", "government"]);
    for (const l of m3.levels) assert.ok(l.hook, `${l.id} 沒有經驗談`);
  });

  test("每種結局在 endings.json 都有對應文案", () => {
    for (const id of ["just", "surface", "burnout", "captured", "fail"]) assert.ok(data.endingsById[id], id);
  });
});

test("data/ 裡引用的插圖檔案都存在", () => {
  const fs = require("fs");
  const path = require("path");
  const raw = loadRaw();
  const refs = [
    raw.texts.homeScene,
    raw.prologue.scene,
    ...raw.stakeholders.map((s) => s.scene),
    ...raw.missions.map((m) => m.scene),
    ...raw.missions.flatMap((m) => m.levels.map((l) => l.scene)),
    ...raw.endings.map((e) => e.image),
  ].filter(Boolean);
  assert.ok(refs.length >= 15);
  for (const ref of refs) assert.ok(fs.existsSync(path.join(__dirname, "..", ref)), `找不到 ${ref}`);
  for (const e of raw.endings) assert.ok(e.image, `結局 ${e.id} 沒有插圖`);
});

test("choose 不修改傳入的 state", () => {
  const data = loadData();
  const s0 = Engine.createGame(data, null);
  const snapshot = JSON.stringify(s0);
  Engine.choose(data, s0, s0.shownOptions[0]);
  assert.equal(JSON.stringify(s0), snapshot);
});
