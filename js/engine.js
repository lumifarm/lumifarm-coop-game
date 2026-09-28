// 轉型之路遊戲引擎：只負責計算（信任度、帳本、事件卡、突發狀況、結局判定），不碰畫面。
// 瀏覽器（window.TransitionEngine）與 Node（單元測試、匯入腳本）共用同一份程式。
//
// 一局的流程：序章（stage = "prologue"，4 次拜訪，不會輸）→ 選路線（stage = "choose"）
// → 路線三關（stage = "route"）→ 結局。也可以跳過序章，直接從路線開始。
// 所有隨機都透過 rng 參數，測試時可以傳入固定值讓結果可重現。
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

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  // 台詞可以是字串或多個版本的陣列
  function variants(text) {
    return Array.isArray(text) ? text : [text];
  }

  function pick(list, rng) {
    return list[Math.floor(rng() * list.length) % list.length];
  }

  // 把 data/ 讀進來的原始 JSON 整理成查表用的結構。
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
      prologue: raw.prologue || null,
      events: raw.events,
      incidents: raw.incidents || [],
      endings: raw.endings,
      endingsById: byId(raw.endings),
      nodes,
    };
  }

  function currentMission(data, state) {
    return state.missionId ? data.missionsById[state.missionId] : null;
  }

  // 目前這個階段的關卡列表：序章或路線
  function stageLevels(data, state) {
    return state.stage === "route" ? currentMission(data, state).levels : data.prologue.levels;
  }

  function currentLevel(data, state) {
    return stageLevels(data, state)[state.levelIndex];
  }

  function findLevel(data, levelId) {
    const all = (data.prologue ? data.prologue.levels : []).concat(...data.missions.map((m) => m.levels));
    return all.find((l) => l.id === levelId);
  }

  function currentNode(data, state) {
    return data.nodes[currentLevel(data, state).id][state.nodeId];
  }

  // 序章關卡（soft）的門檻是「成為夥伴」的信任度
  function levelThreshold(data, level) {
    if (level.soft) return data.config.allyTrust;
    return level.passThreshold != null ? level.passThreshold : data.config.passThreshold;
  }

  function burden(ledger, role) {
    const entry = ledger[role] || { cost: 0, benefit: 0 };
    return entry.cost - entry.benefit;
  }

  // 本局出場的角色：路線上的對話對象＋玩家角色
  function castOf(mission) {
    const cast = mission.levels.map((l) => l.npc);
    if (!cast.includes(mission.playerRole)) cast.push(mission.playerRole);
    return cast;
  }

  // 序章結束時的信任度決定關係：夥伴／認識／疏遠
  function relationOf(data, trust) {
    if (trust == null) return null;
    if (trust >= data.config.allyTrust) return "ally";
    if (trust <= data.config.riftTrust) return "rift";
    return "acquainted";
  }

  function relationBonus(data, trust) {
    const rel = relationOf(data, trust);
    if (rel === "ally") return data.config.allyBonus || 0;
    if (rel === "rift") return data.config.riftPenalty || 0;
    return 0;
  }

  // 信任度變化 = 選項基礎值 ＋ 對話對象對該策略的好感值（＋ 臨場反應）
  function trustDelta(data, npcId, option) {
    const npc = data.stakeholdersById[npcId];
    const affinity = (npc.affinity && npc.affinity[option.strategy]) || 0;
    return { base: option.base, affinity, delta: option.base + affinity };
  }

  // 臨場反應：−J 到 +J 的整數，均勻分布
  function rollJitter(data, rng) {
    const j = data.config.trustJitter || 0;
    return j ? Math.floor(rng() * (2 * j + 1)) - j : 0;
  }

  function shuffle(list, rng) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // 從選項池隨機抽出要顯示的選項；至少保留一個「好選項」（信任變化 ≥ goodOptionMin）
  function drawOptions(data, npcId, node, rng) {
    const options = node.options || [];
    const n = data.config.optionsShown || options.length;
    const isGood = (o) => trustDelta(data, npcId, o).delta >= (data.config.goodOptionMin || 0);
    if (options.length <= n) return shuffle(options, rng).map((o) => o.id);
    const shown = shuffle(options, rng).slice(0, n);
    if (!shown.some(isGood)) {
      const goods = options.filter(isGood);
      if (goods.length) shown[Math.floor(rng() * n)] = pick(goods, rng);
    }
    return shown.map((o) => o.id);
  }

  function enterNode(data, state, nodeId, rng) {
    const level = currentLevel(data, state);
    const node = data.nodes[level.id][nodeId];
    state.nodeId = nodeId;
    state.line = pick(variants(node.line), rng);
    state.shownOptions = drawOptions(data, level.npc, node, rng);
  }

  function enterLevel(data, state, rng) {
    const level = currentLevel(data, state);
    const relation = state.stage === "route" ? relationBonus(data, state.relations[level.npc]) : 0;
    state.turns = 0;
    state.levelIncident = false;
    state.levelStart = { base: data.config.trustStart, event: state.nextLevelTrust, relation };
    state.trust = clamp(data.config.trustStart + state.nextLevelTrust + relation, 0, 100);
    state.nextLevelTrust = 0;
    enterNode(data, state, level.startNode, rng);
  }

  function emptyLedger(data) {
    const ledger = {};
    data.stakeholders.forEach((s) => (ledger[s.id] = { cost: 0, benefit: 0 }));
    return ledger;
  }

  // missionId 有值：跳過序章直接開始路線；沒有值：從序章開始
  function createGame(data, missionId, rng) {
    rng = rng || Math.random;
    const state = {
      stage: "prologue",
      missionId: null,
      levelIndex: 0,
      nodeId: null,
      line: null,
      shownOptions: [],
      trust: data.config.trustStart,
      levelStart: null,
      turns: 0,
      ledger: emptyLedger(data),
      relations: {},
      firedEvents: [],
      firedIncidents: [],
      levelIncident: false,
      nextLevelTrust: 0,
      prologueResults: [],
      levelResults: [],
      epilogueEvents: [],
      log: [],
      finished: false,
      ending: null,
    };
    if (missionId) return startRoute(data, state, missionId, rng);
    enterLevel(data, state, rng);
    return state;
  }

  function startRoute(data, prevState, missionId, rng) {
    rng = rng || Math.random;
    const state = clone(prevState);
    state.stage = "route";
    state.missionId = missionId;
    state.levelIndex = 0;
    enterLevel(data, state, rng);
    return state;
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
      const event = pick(pool, rng);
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

  // 突發狀況：每關最多一次，同一張一局只出現一次；roles 有指定時只會在那些對象身上發生
  function rollIncident(data, state, npcId, rng) {
    const chance = data.config.incidentChance || 0;
    if (state.levelIncident || !chance || rng() >= chance) return null;
    const pool = data.incidents.filter(
      (i) => !state.firedIncidents.includes(i.id) && (!i.roles || i.roles.includes(npcId))
    );
    if (!pool.length) return null;
    const incident = pick(pool, rng);
    state.levelIncident = true;
    state.firedIncidents.push(incident.id);
    return incident;
  }

  function computeEnding(data, state) {
    const mission = currentMission(data, state);
    const { config } = data;
    const allPassed =
      state.levelResults.length === mission.levels.length && state.levelResults.every((r) => r.passed);
    const cast = castOf(mission);
    const unchanged = cast.filter((role) => (state.ledger[role] ? state.ledger[role].cost : 0) < config.justMinCost);
    const overburdened = Object.keys(state.ledger).filter((role) => burden(state.ledger, role) >= config.justMaxBurden);
    // 通路或公部門拿到的遠多於付出 → 被收編
    const captured = (config.captureRoles || []).filter(
      (role) => state.ledger[role] && -burden(state.ledger, role) >= config.captureGain
    );
    const burnout = burden(state.ledger, mission.playerRole) >= config.justMaxBurden;
    let id;
    if (!allPassed) id = "fail";
    else if (captured.length) id = "captured";
    else if (burnout) id = "burnout";
    else if (unchanged.length || overburdened.length) id = "surface";
    else id = "just";
    return { id, cast, unchanged, overburdened, captured };
  }

  // 玩家選擇一個選項。回傳新的 state（不修改傳入的 state）與這一步的結果，供畫面顯示回饋。
  function choose(data, prevState, optionId, rng) {
    rng = rng || Math.random;
    if (prevState.finished) throw new Error("遊戲已經結束");
    if (prevState.stage === "choose") throw new Error("請先選擇路線");
    const state = clone(prevState);
    const stage = state.stage;
    const level = currentLevel(data, state);
    const node = currentNode(data, state);
    const option = (node.options || []).find((o) => o.id === optionId);
    if (!option) throw new Error(`節點 ${node.id} 沒有選項 ${optionId}`);

    const { base, affinity } = trustDelta(data, level.npc, option);
    const jitter = rollJitter(data, rng);
    const delta = base + affinity + jitter;
    const reaction = pick(variants(option.reaction), rng);
    const trustBefore = state.trust;
    state.trust = clamp(state.trust + delta, 0, 100);
    const trustAfterChoice = state.trust;
    applyLedger(state.ledger, option.ledger);

    const incident = rollIncident(data, state, level.npc, rng);
    if (incident) {
      state.trust = clamp(state.trust + (incident.effect.trust || 0), 0, 100);
      applyLedger(state.ledger, incident.effect.ledger);
    }

    state.turns += 1;
    state.log.push({
      stage,
      levelId: level.id,
      nodeId: node.id,
      line: state.line,
      optionId: option.id,
      strategy: option.strategy,
      trustDelta: delta,
      jitter,
      incident: incident ? incident.id : null,
      trustAfter: state.trust,
    });

    const result = {
      stage,
      levelId: level.id,
      npc: level.npc,
      nodeId: node.id,
      option: clone(option),
      reaction,
      base,
      affinity,
      jitter,
      delta,
      trustBefore,
      trustAfterChoice,
      incident: incident ? clone(incident) : null,
      trustAfter: state.trust,
      levelEnded: false,
      levelPassed: null,
      endReason: null,
      relation: null,
      events: [],
      prologueDone: false,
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
      enterNode(data, state, nextNode.id, rng);
    }

    if (!result.levelEnded) return { state, result };

    const levels = stageLevels(data, state);
    const isLast = state.levelIndex === levels.length - 1;
    const drawn = drawEvents(data, state, rng);
    result.events = drawn;

    if (stage === "prologue") {
      // 序章不會輸：記下關係，繼續拜訪下一位
      state.relations[level.npc] = state.trust;
      result.relation = relationOf(data, state.trust);
      state.prologueResults.push({
        levelId: level.id,
        npc: level.npc,
        trust: state.trust,
        relation: result.relation,
        reason: result.endReason,
      });
      applyEventEffects(data, state, drawn);
      if (isLast) {
        state.stage = "choose";
        state.nodeId = null;
        state.shownOptions = [];
        result.prologueDone = true;
      } else {
        state.levelIndex += 1;
        enterLevel(data, state, rng);
      }
      return { state, result };
    }

    state.levelResults.push({
      levelId: level.id,
      npc: level.npc,
      passed: result.levelPassed,
      trust: state.trust,
      threshold,
      reason: result.endReason,
    });
    if (!result.levelPassed || isLast) {
      // 沒有下一關了：事件改放在結局的尾聲段落
      state.epilogueEvents = state.epilogueEvents.concat(drawn);
      state.finished = true;
      state.ending = computeEnding(data, state);
      result.finished = true;
    } else {
      applyEventEffects(data, state, drawn);
      state.levelIndex += 1;
      enterLevel(data, state, rng);
    }
    return { state, result };
  }

  return {
    clamp,
    variants,
    indexData,
    createGame,
    startRoute,
    choose,
    drawOptions,
    trustDelta,
    burden,
    castOf,
    relationOf,
    relationBonus,
    computeEnding,
    currentMission,
    currentLevel,
    currentNode,
    stageLevels,
    findLevel,
    levelThreshold,
  };
});
