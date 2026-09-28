// 轉型之路遊戲引擎：只負責計算（信任度、帳本、事件卡、結局判定），不碰畫面。
// 瀏覽器（window.TransitionEngine）與 Node（單元測試、匯入腳本）共用同一份程式。
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.TransitionEngine = api;
})(typeof self !== "undefined" ? self : this, function () {
  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function byId(list) {
    const map = {};
    (list || []).forEach((item) => (map[item.id] = item));
    return map;
  }

  // 把 data/ 讀進來的原始 JSON 整理成查表用的結構。
  // raw = { config, strategies, stakeholders, missions, events, endings, texts, dialogues: { levelId: { nodes } } }
  function indexData(raw) {
    const nodes = {};
    Object.keys(raw.dialogues || {}).forEach((levelId) => {
      nodes[levelId] = byId(raw.dialogues[levelId].nodes);
    });
    return {
      config: raw.config,
      texts: raw.texts || {},
      strategies: raw.strategies,
      strategiesById: byId(raw.strategies),
      stakeholders: raw.stakeholders,
      stakeholdersById: byId(raw.stakeholders),
      missions: raw.missions,
      missionsById: byId(raw.missions),
      events: raw.events,
      endingsById: byId(raw.endings),
      nodes,
    };
  }

  function currentMission(data, state) {
    return data.missionsById[state.missionId];
  }

  function currentLevel(data, state) {
    return currentMission(data, state).levels[state.levelIndex];
  }

  function currentNode(data, state) {
    const level = currentLevel(data, state);
    return data.nodes[level.id][state.nodeId];
  }

  function levelThreshold(data, level) {
    return level.passThreshold != null ? level.passThreshold : data.config.passThreshold;
  }

  function burden(ledger, role) {
    const entry = ledger[role] || { cost: 0, benefit: 0 };
    return entry.cost - entry.benefit;
  }

  // 本局出場的角色：所有對話對象＋玩家角色
  function castOf(mission) {
    const cast = mission.levels.map((l) => l.npc);
    if (!cast.includes(mission.playerRole)) cast.push(mission.playerRole);
    return cast;
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function enterLevel(data, state) {
    const level = currentLevel(data, state);
    state.nodeId = level.startNode;
    state.turns = 0;
    state.trust = clamp(data.config.trustStart + state.nextLevelTrust, 0, 100);
    state.levelStartTrust = state.trust;
    state.nextLevelTrust = 0;
  }

  function createGame(data, missionId) {
    const ledger = {};
    data.stakeholders.forEach((s) => (ledger[s.id] = { cost: 0, benefit: 0 }));
    const state = {
      missionId,
      levelIndex: 0,
      nodeId: null,
      trust: data.config.trustStart,
      levelStartTrust: data.config.trustStart,
      turns: 0,
      ledger,
      firedEvents: [],
      nextLevelTrust: 0,
      levelResults: [],
      epilogueEvents: [],
      log: [],
      finished: false,
      ending: null,
    };
    enterLevel(data, state);
    return state;
  }

  // 信任度變化 = 選項基礎值 ＋ 對話對象對該策略的好感值
  function trustDelta(data, npcId, option) {
    const npc = data.stakeholdersById[npcId];
    const affinity = (npc.affinity && npc.affinity[option.strategy]) || 0;
    return { base: option.base, affinity, delta: option.base + affinity };
  }

  function applyLedger(ledger, changes) {
    (changes || []).forEach((c) => {
      if (!ledger[c.role]) ledger[c.role] = { cost: 0, benefit: 0 };
      ledger[c.role][c.field] += c.delta;
    });
  }

  // 關卡結束後檢查帳本：burden 達門檻的角色，從他的事件卡中抽一張（同一張卡一局只出現一次）
  function drawEvents(data, state, rng) {
    const drawn = [];
    data.stakeholders.forEach((s) => {
      if (burden(state.ledger, s.id) < data.config.eventBurden) return;
      const pool = data.events.filter((e) => e.role === s.id && !state.firedEvents.includes(e.id));
      if (!pool.length) return;
      const event = pool[Math.floor(rng() * pool.length) % pool.length];
      state.firedEvents.push(event.id);
      drawn.push({ id: event.id, role: s.id, burden: burden(state.ledger, s.id), ...clone(state.ledger[s.id]) });
    });
    return drawn;
  }

  function applyEventEffects(data, state, drawn) {
    const eventsById = byId(data.events);
    drawn.forEach((d) => {
      const effect = eventsById[d.id].effect || {};
      if (effect.nextLevelTrust) state.nextLevelTrust += effect.nextLevelTrust;
      if (effect.ledger) applyLedger(state.ledger, effect.ledger);
    });
  }

  function computeEnding(data, state) {
    const mission = currentMission(data, state);
    const { config } = data;
    const allPassed =
      state.levelResults.length === mission.levels.length && state.levelResults.every((r) => r.passed);
    const cast = castOf(mission);
    const unchanged = cast.filter((role) => (state.ledger[role] ? state.ledger[role].cost : 0) < config.justMinCost);
    const overburdened = Object.keys(state.ledger).filter((role) => burden(state.ledger, role) >= config.justMaxBurden);
    let id;
    if (!allPassed) id = "fail";
    else if (!unchanged.length && !overburdened.length) id = "just";
    else id = "surface";
    return { id, cast, unchanged, overburdened };
  }

  // 玩家選擇一個選項。回傳新的 state（不修改傳入的 state）與這一步的結果，供畫面顯示回饋。
  function choose(data, prevState, optionId, rng) {
    rng = rng || Math.random;
    if (prevState.finished) throw new Error("遊戲已經結束");
    const state = clone(prevState);
    const mission = currentMission(data, state);
    const level = currentLevel(data, state);
    const node = currentNode(data, state);
    const option = (node.options || []).find((o) => o.id === optionId);
    if (!option) throw new Error(`節點 ${node.id} 沒有選項 ${optionId}`);

    const { base, affinity, delta } = trustDelta(data, level.npc, option);
    const trustBefore = state.trust;
    state.trust = clamp(state.trust + delta, 0, 100);
    applyLedger(state.ledger, option.ledger);
    state.turns += 1;
    state.log.push({
      levelId: level.id,
      nodeId: node.id,
      optionId: option.id,
      strategy: option.strategy,
      trustDelta: delta,
      trustAfter: state.trust,
    });

    const result = {
      levelId: level.id,
      npc: level.npc,
      nodeId: node.id,
      option: clone(option),
      base,
      affinity,
      delta,
      trustBefore,
      trustAfter: state.trust,
      levelEnded: false,
      levelPassed: null,
      endReason: null,
      events: [],
      finished: false,
    };

    const nextNode = data.nodes[level.id][option.next];
    // 「待補」節點直接導向關卡結束
    const reachedEnd = !nextNode || nextNode.end || nextNode.todo;
    const threshold = levelThreshold(data, level);
    if (state.trust <= data.config.failThreshold) {
      result.levelEnded = true;
      result.levelPassed = false;
      result.endReason = "collapse";
    } else if (reachedEnd || state.turns >= data.config.maxTurns) {
      result.levelEnded = true;
      result.levelPassed = state.trust >= threshold;
      result.endReason = reachedEnd ? "end" : "max_turns";
    } else {
      state.nodeId = nextNode.id;
    }

    if (!result.levelEnded) return { state, result };

    state.levelResults.push({
      levelId: level.id,
      npc: level.npc,
      passed: result.levelPassed,
      trust: state.trust,
      threshold,
      reason: result.endReason,
    });

    const drawn = drawEvents(data, state, rng);
    result.events = drawn;
    const isLast = state.levelIndex === mission.levels.length - 1;
    if (!result.levelPassed || isLast) {
      // 沒有下一關了：事件改放在結局的尾聲段落
      state.epilogueEvents = state.epilogueEvents.concat(drawn);
      state.finished = true;
      state.ending = computeEnding(data, state);
      result.finished = true;
    } else {
      applyEventEffects(data, state, drawn);
      state.levelIndex += 1;
      enterLevel(data, state);
    }
    return { state, result };
  }

  return {
    clamp,
    indexData,
    createGame,
    choose,
    trustDelta,
    burden,
    castOf,
    computeEnding,
    currentMission,
    currentLevel,
    currentNode,
    levelThreshold,
  };
});
