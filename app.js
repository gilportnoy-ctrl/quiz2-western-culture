// מנוע המשחק וחוויית הלמידה — בוחן 2 · תרבות המערב (בוחן 2 בתרבות המערב)
// עיצוב וזרימה אנושיים: מוקד אחד בכל מסך, פסקה רציפה במושגים, סעיף אחד בכל פעם בדיון.

(function () {
  "use strict";

  const DATA = window.QUIZ2_DATA;
  const SFX = window.SoundFX;
  const MARATHON_SECONDS = 16;

  const HEART_SVG_PATH = "M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z";

  const topicById = {};
  const questionsByTopic = {};
  const questionById = {};

  DATA.topics.forEach(function (t) {
    topicById[t.id] = t;
    questionsByTopic[t.id] = [];
  });

  DATA.questions.forEach(function (q) {
    questionById[q.id] = q;
    if (questionsByTopic[q.topicId]) {
      questionsByTopic[q.topicId].push(q);
    }
  });

  const appState = {
    screen: "lobby",
    theme: "dark",
    reducedMotion: Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches),
    masteredIds: new Set(),
    mistakeIds: new Set(),
    completedConceptIds: new Set(),
    completedLabIds: new Set(),

    run: null,
    lastRunConfig: { mode: "smart", topicId: null },
    activeCheatTopicId: DATA.topics[0].id,

    match: {
      topicFilter: "all",
      boardPairs: [],
      selectedRightId: null,
      selectedLeftId: null,
      matchedIds: new Set()
    },

    cards: {
      topicFilter: "all",
      deck: [],
      index: 0,
      revealed: false
    },

    conceptForge: {
      index: 0,
      stepIndex: 0,
      sentences: []
    },

    lab: {
      index: 0,
      stage: "A" // "A" | "B"
    }
  };

  const el = {};
  function cacheDom() {
    const ids = [
      "btnBackLobby", "lobbyWordmark", "modeTopLabel",
      "btnTheme", "iconSun", "iconMoon", "btnSound", "iconSoundOn", "iconSoundOff",
      "lobbyCanvas", "lobbyBadgeProgress", "btnPlaySmart",
      "btnOpenTopics", "btnOpenConcepts", "btnOpenCheat", "btnOpenMoreSheet",
      "topicsContainer",
      "flightBar", "flightBarFill", "hudStreak", "hudHearts",
      "timerWrap", "timerFill", "gameCanvas",
      "qTopicTag", "qRepeatTag", "questionText", "answersContainer",
      "feedbackBox", "explainText", "btnNextGate",
      "btnPickConcept", "conceptPickerLabel", "conceptSegments",
      "conceptTitle", "conceptParagraph", "conceptStepArea",
      "conceptPrompt", "conceptChoices", "conceptHint", "btnNextConcept",
      "btnPickLab", "labPickerLabel", "labSegments", "labExcerpt",
      "labStepKicker", "labPrompt", "labChoices", "labFeedback", "labExplain", "btnLabContinue",
      "cheatTabs", "cheatBody",
      "matchFilterPills", "matchRightCol", "matchLeftCol", "matchStatus", "btnNewMatchRound",
      "cardsFilterPills", "cardMeta", "cardQuestion", "cardAnswerArea", "cardAnswer", "cardExplain",
      "btnRevealCard", "cardJudgeBtns", "btnCardKnew", "btnCardAgain",
      "summaryTitle", "summarySubtitle", "statPassed", "statAccuracy", "statBestStreak",
      "summaryReviewWrap", "reviewHeading", "summaryReviewList",
      "btnRetryRunMistakes", "btnOpenWeakCheat", "btnPlayAgainSame", "btnSummaryLobby",
      "sheetBackdrop", "sheetTitle", "btnCloseSheet", "sheetList"
    ];
    ids.forEach(function (id) {
      el[id] = document.getElementById(id);
    });
  }

  function shuffle(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  // ============ ניווט מסכים נקי וללא כותרות כפולות ============
  const MODE_LABELS = {
    topics: "9 נושאי הבוחן",
    game: "בוחן 2 · תרבות המערב",
    concepts: "בונה מושגים · 25 נק׳",
    lab: "מעבדת דיון · 45 נק׳",
    cheat: "שליף מהיר",
    match: "התאמת זוגות",
    cards: "כרטיסיות זיכרון",
    summary: "סיכום גיחה"
  };

  function showScreen(name, customLabel) {
    closeSheet();
    stopMarathonTimer();
    appState.screen = name;

    const screens = ["lobby", "topics", "game", "concepts", "lab", "cheat", "match", "cards", "summary"];
    screens.forEach(function (s) {
      const node = document.getElementById("screen-" + s);
      if (node) node.classList.toggle("is-active", s === name);
    });

    const inLobby = name === "lobby";
    el.btnBackLobby.hidden = inLobby;
    el.lobbyWordmark.hidden = !inLobby;
    el.modeTopLabel.hidden = inLobby;
    if (!inLobby) {
      el.modeTopLabel.textContent = customLabel || MODE_LABELS[name] || "";
    }

    if (inLobby) {
      updateLobbyUI();
      resizeCanvas(el.lobbyCanvas, lobbyScene);
    } else if (name === "topics") {
      renderTopicsScreen();
    } else if (name === "game") {
      resizeCanvas(el.gameCanvas, gameScene);
    } else if (name === "cheat") {
      renderCheatTabs();
      renderCheatBody();
    } else if (name === "concepts") {
      renderConceptScreen();
    } else if (name === "lab") {
      renderLabScreen();
    } else if (name === "match") {
      renderMatchFilterPills();
    } else if (name === "cards") {
      renderCardsFilterPills();
    }
    window.scrollTo(0, 0);
  }

  function updateLobbyUI() {
    el.lobbyBadgeProgress.textContent = appState.masteredIds.size + " / " + DATA.questions.length + " שערים";
  }

  // ============ מגירה תחתונה (Bottom Sheet) ============
  function openSheet(title, rows) {
    el.sheetTitle.textContent = title;
    el.sheetList.innerHTML = "";

    rows.forEach(function (r) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sheet-row-btn" + (r.active ? " is-active" : "");

      const badgeHtml = r.badge != null
        ? '<span class="quiet-count">' + r.badge + "</span>"
        : '<span aria-hidden="true" style="color:var(--text-muted);font-weight:700;">←</span>';

      btn.innerHTML =
        '<div class="sheet-row-main">' +
          '<span class="sheet-row-title">' + r.title + "</span>" +
          (r.sub ? '<span class="sheet-row-sub">' + r.sub + "</span>" : "") +
        "</div>" +
        badgeHtml;

      btn.addEventListener("click", function () {
        closeSheet();
        r.onSelect();
      });
      el.sheetList.appendChild(btn);
    });

    el.sheetBackdrop.hidden = false;
  }

  function closeSheet() {
    if (el.sheetBackdrop) el.sheetBackdrop.hidden = true;
  }

  function openMoreModesSheet() {
    const mistakesCount = appState.mistakeIds.size;
    openSheet("עוד מצבי תרגול", [
      {
        title: "דיון ושאלת מחקר (45 נק׳)",
        sub: "ניתוח קטע מקור, שאלת מחקר ומבנה 3 פרקים",
        onSelect: function () {
          startLabAt(appState.lab.index);
          showScreen("lab");
        }
      },
      {
        title: "מרתון על זמן",
        sub: "12 שאלות קצובות לפי סדר העדיפות לבוחן",
        onSelect: function () {
          startRun({ mode: "marathon" });
        }
      },
      {
        title: "התאמת זוגות",
        sub: "חבר מושג, חוק מצוטט או חוקר למשמעות שלו",
        onSelect: function () {
          initMatchBoard();
          showScreen("match");
        }
      },
      {
        title: "כרטיסיות זיכרון",
        sub: "ניסיון שליפה בראש לפני הצגת הפתרון",
        onSelect: function () {
          initFlashcards();
          showScreen("cards");
        }
      },
      {
        title: "הטעויות שלי",
        sub: mistakesCount > 0 ? "חזרה ממוקדת על שאלות שהתפספסו" : "תרגול מוקדי סיכון חדשים בחומר",
        badge: mistakesCount > 0 ? String(mistakesCount) : null,
        onSelect: function () {
          startRun({ mode: "mistakes" });
        }
      }
    ]);
  }

  // ============ מסך 2: 9 הנושאים (לחיצה על כל השורה מתחילה מיד) ============
  function renderTopicsScreen() {
    el.topicsContainer.innerHTML = "";
    DATA.topics.forEach(function (topic) {
      const qs = questionsByTopic[topic.id] || [];
      let mastered = 0;
      qs.forEach(function (q) {
        if (appState.masteredIds.has(q.id)) mastered++;
      });
      const pct = qs.length ? Math.round((mastered / qs.length) * 100) : 0;
      const numStr = topic.num < 10 ? "0" + topic.num : String(topic.num);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "topic-clean-btn";
      btn.innerHTML =
        '<span class="topic-num-circle">' + numStr + "</span>" +
        '<div class="topic-clean-body">' +
          '<span class="topic-clean-title">' + topic.title + "</span>" +
          '<div class="mini-bar-wrap">' +
            '<div class="mini-bar-track"><div class="mini-bar-fill" style="width:' + pct + '%"></div></div>' +
            '<span class="topic-clean-count">' + mastered + "/" + qs.length + "</span>" +
          "</div>" +
        "</div>" +
        '<span aria-hidden="true" style="color:var(--text-muted);font-weight:700;">←</span>';

      btn.addEventListener("click", function () {
        startRun({ mode: "topic", topicId: topic.id });
      });
      el.topicsContainer.appendChild(btn);
    });
  }

  // ============ מסך 3: בוחן 2 · תרבות המערב ============
  function buildDeckForRun(config) {
    let pool = [];
    if (config.mode === "topic" && config.topicId) {
      pool = shuffle(questionsByTopic[config.topicId] || []);
      return pool.map(function (q) { return { q: q, isRepeat: false }; });
    }

    if (config.mode === "mistakes" && config.customIds && config.customIds.length > 0) {
      pool = shuffle(config.customIds.map(function (id) { return questionById[id]; }).filter(Boolean));
      return pool.map(function (q) { return { q: q, isRepeat: true }; });
    }

    if (config.mode === "mistakes") {
      if (appState.mistakeIds.size > 0) {
        pool = shuffle(Array.from(appState.mistakeIds).map(function (id) { return questionById[id]; }).filter(Boolean));
        return pool.map(function (q) { return { q: q, isRepeat: true }; });
      }
      const priorityTopics = DATA.recommendedTopicOrder.slice(0, 5);
      priorityTopics.forEach(function (tid) {
        pool.push.apply(pool, shuffle(questionsByTopic[tid] || []).slice(0, 2));
      });
      return shuffle(pool).map(function (q) { return { q: q, isRepeat: false }; });
    }

    const targetLen = config.mode === "marathon" ? 12 : 10;
    const pickedIds = new Set();
    const chosen = [];

    shuffle(Array.from(appState.mistakeIds)).forEach(function (id) {
      if (chosen.length < 3 && questionById[id]) {
        pickedIds.add(id);
        chosen.push({ q: questionById[id], isRepeat: true });
      }
    });

    (DATA.recommendedTopicOrder || []).forEach(function (tid) {
      if (chosen.length >= targetLen) return;
      const candidates = shuffle(questionsByTopic[tid] || []).filter(function (q) {
        return !pickedIds.has(q.id) && !appState.masteredIds.has(q.id);
      });
      if (candidates.length > 0) {
        pickedIds.add(candidates[0].id);
        chosen.push({ q: candidates[0], isRepeat: false });
      }
    });

    const remaining = shuffle(DATA.questions).filter(function (q) {
      return !pickedIds.has(q.id);
    });
    for (let i = 0; i < remaining.length && chosen.length < targetLen; i++) {
      chosen.push({ q: remaining[i], isRepeat: false });
    }

    return shuffle(chosen);
  }

  function startRun(config) {
    SFX.unlock();
    appState.lastRunConfig = { mode: config.mode, topicId: config.topicId || null };
    const queue = buildDeckForRun(config);
    const maxHearts = config.mode === "marathon" ? 3 : 4;

    let label = "בוחן 2 · תרבות המערב";
    if (config.mode === "topic" && topicById[config.topicId]) {
      label = topicById[config.topicId].shortTitle;
    } else if (config.mode === "marathon") {
      label = "מרתון על זמן";
    } else if (config.mode === "mistakes") {
      label = "תיקון טעויות";
    }

    appState.run = {
      mode: config.mode,
      topicId: config.topicId || null,
      queue: queue,
      index: 0,
      hearts: maxHearts,
      maxHearts: maxHearts,
      streak: 0,
      bestStreak: 0,
      passed: 0,
      answered: 0,
      answeredCurrent: false,
      currentShuffled: null,
      missedInRunMap: {},
      repeatCountById: {}
    };

    showScreen("game", label);
    resetGameSceneForRun();
    presentCurrentQuestion();
  }

  let marathonInterval = null;

  function stopMarathonTimer() {
    if (marathonInterval) {
      clearInterval(marathonInterval);
      marathonInterval = null;
    }
  }

  function startMarathonTimer() {
    stopMarathonTimer();
    if (!appState.run || appState.run.mode !== "marathon") {
      el.timerWrap.hidden = true;
      return;
    }
    el.timerWrap.hidden = false;
    el.timerFill.style.width = "100%";
    el.timerFill.classList.remove("is-low");

    const startedAt = performance.now();
    marathonInterval = setInterval(function () {
      const elapsed = (performance.now() - startedAt) / 1000;
      const rem = Math.max(0, MARATHON_SECONDS - elapsed);
      el.timerFill.style.width = ((rem / MARATHON_SECONDS) * 100).toFixed(1) + "%";
      el.timerFill.classList.toggle("is-low", rem < 4.5);

      if (rem <= 0) {
        stopMarathonTimer();
        if (appState.run && !appState.run.answeredCurrent) {
          handleAnswerSelection(-1);
        }
      }
    }, 80);
  }

  function renderHud() {
    const run = appState.run;
    if (!run) return;

    const total = run.queue.length;
    const current = Math.min(total, run.index + 1);
    const pct = total ? Math.round(((run.index + (run.answeredCurrent ? 1 : 0)) / total) * 100) : 0;

    el.flightBar.setAttribute("aria-valuemax", String(total));
    el.flightBar.setAttribute("aria-valuenow", String(current));
    el.flightBarFill.style.width = Math.max(8, pct) + "%";

    if (run.streak >= 2) {
      el.hudStreak.hidden = false;
      el.hudStreak.textContent = "רצף " + run.streak;
    } else {
      el.hudStreak.hidden = true;
    }

    let heartsHtml = "";
    for (let i = 0; i < run.maxHearts; i++) {
      const lostClass = i >= run.hearts ? " is-lost" : "";
      heartsHtml +=
        '<svg class="heart-svg' + lostClass + '" viewBox="0 0 24 24" aria-hidden="true">' +
          '<path d="' + HEART_SVG_PATH + '"></path>' +
        "</svg>";
    }
    el.hudHearts.innerHTML = heartsHtml;
    el.hudHearts.setAttribute("aria-label", run.hearts + " מתוך " + run.maxHearts + " לבבות נותרו");
  }

  function presentCurrentQuestion() {
    const run = appState.run;
    if (!run || run.index >= run.queue.length) {
      finishRun();
      return;
    }

    run.answeredCurrent = false;
    const entry = run.queue[run.index];
    const q = entry.q;
    const topic = topicById[q.topicId];

    renderHud();
    prepareGateOnCanvas();

    el.qTopicTag.textContent = (topic ? topic.shortTitle : "בוחן 2") + " · " + (run.index + 1) + "/" + run.queue.length;
    el.qRepeatTag.hidden = !entry.isRepeat;
    el.questionText.textContent = q.q;
    el.feedbackBox.hidden = true;

    const shuffled = shuffle(q.options.map(function (text, idx) {
      return { text: text, isCorrect: idx === q.correct };
    }));
    run.currentShuffled = shuffled;

    el.answersContainer.innerHTML = "";
    shuffled.forEach(function (opt, i) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice-card";
      btn.textContent = opt.text;
      btn.addEventListener("click", function () {
        handleAnswerSelection(i);
      });
      el.answersContainer.appendChild(btn);
    });

    startMarathonTimer();
  }

  function handleAnswerSelection(chosenIndex) {
    const run = appState.run;
    if (!run || run.answeredCurrent) return;
    run.answeredCurrent = true;
    stopMarathonTimer();

    const entry = run.queue[run.index];
    const q = entry.q;
    const shuffled = run.currentShuffled;
    const correctIdx = shuffled.findIndex(function (o) { return o.isCorrect; });
    const isCorrect = chosenIndex === correctIdx;

    run.answered++;

    const buttons = el.answersContainer.querySelectorAll(".choice-card");
    buttons.forEach(function (btn, idx) {
      btn.disabled = true;
      if (idx === correctIdx) {
        btn.classList.add("is-correct");
      } else if (idx === chosenIndex) {
        btn.classList.add("is-wrong");
      } else {
        btn.classList.add("is-hidden");
      }
    });

    el.feedbackBox.hidden = false;
    el.explainText.textContent = q.explain;

    if (isCorrect) {
      run.passed++;
      run.streak++;
      if (run.streak > run.bestStreak) run.bestStreak = run.streak;

      appState.masteredIds.add(q.id);
      appState.mistakeIds.delete(q.id);

      const isMilestone = run.streak > 0 && run.streak % 5 === 0;
      if (isMilestone) SFX.milestone();
      else SFX.correct(run.streak);

      triggerGatePassAnimation(run.streak, isMilestone);
      el.feedbackBox.className = "calm-feedback is-ok";
    } else {
      run.streak = 0;
      run.hearts = Math.max(0, run.hearts - 1);

      appState.mistakeIds.add(q.id);
      run.missedInRunMap[q.id] = q;

      SFX.wrong();
      triggerGateBumpAnimation();
      el.feedbackBox.className = "calm-feedback is-warn";

      const prevRepeats = run.repeatCountById[q.id] || 0;
      if (run.hearts > 0 && prevRepeats < 2) {
        run.repeatCountById[q.id] = prevRepeats + 1;
        const insertAt = Math.min(run.queue.length, run.index + 4);
        run.queue.splice(insertAt, 0, { q: q, isRepeat: true });
      }
    }

    renderHud();

    if (run.hearts <= 0 || run.index >= run.queue.length - 1) {
      el.btnNextGate.textContent = "לסיכום הגיחה ←";
    } else {
      el.btnNextGate.textContent = "לשער הבא ←";
    }
  }

  function advanceToNextGate() {
    const run = appState.run;
    if (!run || !run.answeredCurrent) return;

    if (run.hearts <= 0 || run.index >= run.queue.length - 1) {
      finishRun();
    } else {
      run.index++;
      presentCurrentQuestion();
    }
  }

  // ============ סיכום גיחה ============
  function finishRun() {
    stopMarathonTimer();
    const run = appState.run;
    if (!run) {
      showScreen("lobby");
      return;
    }

    const missedList = Object.keys(run.missedInRunMap).map(function (id) {
      return run.missedInRunMap[id];
    });
    const accuracy = run.answered > 0 ? Math.round((run.passed / run.answered) * 100) : 0;

    if (run.hearts > 0 && missedList.length === 0) SFX.milestone();

    el.statPassed.textContent = String(run.passed);
    el.statAccuracy.textContent = accuracy + "%";
    el.statBestStreak.textContent = String(run.bestStreak);

    if (run.hearts <= 0) {
      el.summaryTitle.textContent = "המעוף נעצר — זמן לסגור פערים";
      el.summarySubtitle.textContent = "הנה הנקודות שעצרו אותך בגיחה הזו, עם ההסבר המדויק שלהן:";
    } else if (missedList.length === 0) {
      el.summaryTitle.textContent = "מעוף חלק בלי אף טעות";
      el.summarySubtitle.textContent = "כל השערים בגיחה הזו נפתחו בניסיון הראשון.";
    } else {
      el.summaryTitle.textContent = "הגיחה הושלמה";
      el.summarySubtitle.textContent = "כדאי לעבור על הנקודות הבאות לפני הבוחן:";
    }

    el.summaryReviewList.innerHTML = "";

    if (missedList.length > 0) {
      el.summaryReviewWrap.hidden = false;
      el.reviewHeading.textContent = "מה כדאי לחזק (" + missedList.length + ")";

      const topicCounts = {};
      let weakestTopicId = missedList[0].topicId;
      missedList.forEach(function (q) {
        topicCounts[q.topicId] = (topicCounts[q.topicId] || 0) + 1;
        if (topicCounts[q.topicId] > (topicCounts[weakestTopicId] || 0)) {
          weakestTopicId = q.topicId;
        }

        const item = document.createElement("div");
        item.className = "missed-item";
        item.innerHTML =
          '<p class="missed-q">' + q.q + "</p>" +
          '<p class="missed-a">' + q.options[q.correct] + "</p>" +
          '<p class="missed-exp">' + q.explain + "</p>";
        el.summaryReviewList.appendChild(item);
      });

      el.btnRetryRunMistakes.hidden = false;
      el.btnRetryRunMistakes.onclick = function () {
        startRun({
          mode: "mistakes",
          customIds: missedList.map(function (q) { return q.id; })
        });
      };

      const weakTopic = topicById[weakestTopicId];
      if (weakTopic) {
        el.btnOpenWeakCheat.hidden = false;
        el.btnOpenWeakCheat.textContent = "קרא בשליף על " + weakTopic.shortTitle;
        el.btnOpenWeakCheat.onclick = function () {
          appState.activeCheatTopicId = weakTopic.id;
          showScreen("cheat");
        };
      } else {
        el.btnOpenWeakCheat.hidden = true;
      }
    } else {
      el.summaryReviewWrap.hidden = true;
      el.btnRetryRunMistakes.hidden = true;

      const nextTopicId = (DATA.recommendedTopicOrder || []).find(function (tid) {
        return (questionsByTopic[tid] || []).some(function (q) {
          return !appState.masteredIds.has(q.id);
        });
      });
      const nextTopic = nextTopicId ? topicById[nextTopicId] : null;
      if (nextTopic) {
        el.btnOpenWeakCheat.hidden = false;
        el.btnOpenWeakCheat.textContent = "המשך לנושא הבא: " + nextTopic.shortTitle;
        el.btnOpenWeakCheat.onclick = function () {
          startRun({ mode: "topic", topicId: nextTopic.id });
        };
      } else {
        el.btnOpenWeakCheat.hidden = true;
      }
    }

    showScreen("summary");
  }

  // ============ מסך 4: בונה מושגים (25 נק׳) — פסקה רציפה אחת! ============
  function startConceptAt(index) {
    const total = DATA.concepts.length;
    const safeIdx = ((index % total) + total) % total;
    appState.conceptForge.index = safeIdx;
    appState.conceptForge.stepIndex = 0;
    appState.conceptForge.sentences = [];
    if (appState.screen === "concepts") renderConceptScreen();
  }

  function openConceptPickerSheet() {
    const rows = DATA.concepts.map(function (con, idx) {
      const topic = topicById[con.topicId];
      const done = appState.completedConceptIds.has(con.id);
      return {
        title: (idx + 1) + ". " + con.term,
        sub: topic ? topic.shortTitle : "",
        badge: done ? "הושלם" : null,
        active: idx === appState.conceptForge.index,
        onSelect: function () {
          startConceptAt(idx);
        }
      };
    });
    openSheet("בחר מושג לתרגול (25 נק׳)", rows);
  }

  function renderConceptScreen() {
    const cf = appState.conceptForge;
    const con = DATA.concepts[cf.index];

    el.conceptPickerLabel.textContent = "מושג " + (cf.index + 1) + " מתוך " + DATA.concepts.length;
    el.conceptTitle.textContent = con.term;

    // 4 קווי התקדמות שקטים
    el.conceptSegments.innerHTML = "";
    for (let i = 0; i < con.steps.length; i++) {
      const seg = document.createElement("span");
      seg.className = "step-seg";
      if (i < cf.stepIndex) seg.classList.add("is-done");
      else if (i === cf.stepIndex) seg.classList.add("is-active");
      el.conceptSegments.appendChild(seg);
    }

    // פסקה אנושית רציפה על הדף
    if (cf.sentences.length === 0) {
      el.conceptParagraph.innerHTML = '<span class="notebook-empty">בחר את המשפט הנכון למטה — כל בחירה תתחבר כאן לפסקת תשובה מלאה לבוחן.</span>';
    } else {
      const htmlParts = cf.sentences.map(function (sent, idx) {
        const isLast = idx === cf.sentences.length - 1 && cf.stepIndex < con.steps.length;
        return isLast ? ('<span class="sentence-fresh">' + sent + "</span>") : sent;
      });
      el.conceptParagraph.innerHTML = htmlParts.join(" ");
    }

    if (cf.stepIndex >= con.steps.length) {
      el.conceptStepArea.hidden = true;
      el.btnNextConcept.hidden = false;
      return;
    }

    el.conceptStepArea.hidden = false;
    el.btnNextConcept.hidden = true;
    el.conceptHint.textContent = "";

    const step = con.steps[cf.stepIndex];
    el.conceptPrompt.textContent = step.prompt;

    const shuffled = shuffle(step.options.map(function (txt, idx) {
      return { text: txt, isCorrect: idx === step.correct };
    }));

    el.conceptChoices.innerHTML = "";
    shuffled.forEach(function (opt) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice-card";
      btn.textContent = opt.text;
      btn.addEventListener("click", function () {
        SFX.unlock();
        if (opt.isCorrect) {
          cf.sentences.push(opt.text);
          cf.stepIndex++;
          if (cf.stepIndex >= con.steps.length) {
            appState.completedConceptIds.add(con.id);
            SFX.milestone();
          } else {
            SFX.correct(cf.stepIndex + 1);
          }
          renderConceptScreen();
        } else {
          SFX.mismatch();
          btn.classList.add("is-wrong");
          btn.disabled = true;
          el.conceptHint.textContent = "לא מדויק למושג הזה — נסה אפשרות אחרת.";
        }
      });
      el.conceptChoices.appendChild(btn);
    });
  }

  // ============ מסך 5: מעבדת דיון (45 נק׳) — סעיף אחד בכל פעם! ============
  function startLabAt(index) {
    const total = DATA.discussionLabs.length;
    const safeIdx = ((index % total) + total) % total;
    appState.lab.index = safeIdx;
    appState.lab.stage = "A";
    if (appState.screen === "lab") renderLabScreen();
  }

  function openLabPickerSheet() {
    const rows = DATA.discussionLabs.map(function (item, idx) {
      const done = appState.completedLabIds.has(item.id);
      return {
        title: item.title,
        sub: "סעיף א׳ + סעיף ב׳",
        badge: done ? "הושלם" : null,
        active: idx === appState.lab.index,
        onSelect: function () {
          startLabAt(idx);
        }
      };
    });
    openSheet("בחר תרחיש דיון (45 נק׳)", rows);
  }

  function renderLabScreen() {
    const lb = appState.lab;
    const item = DATA.discussionLabs[lb.index];
    const isA = lb.stage === "A";
    const part = isA ? item.partA : item.partB;

    el.labPickerLabel.textContent = "תרחיש " + (lb.index + 1) + " מתוך " + DATA.discussionLabs.length;

    el.labSegments.innerHTML =
      '<span class="step-seg ' + (isA ? "is-active" : "is-done") + '"></span>' +
      '<span class="step-seg ' + (!isA ? "is-active" : "") + '"></span>';

    el.labExcerpt.textContent = item.sourceExcerpt;
    el.labStepKicker.textContent = part.stepTitle;
    el.labPrompt.textContent = part.prompt;
    el.labFeedback.hidden = true;

    const shuffled = shuffle(part.options.map(function (txt, idx) {
      return { text: txt, isCorrect: idx === part.correct };
    }));

    el.labChoices.innerHTML = "";
    let solved = false;

    shuffled.forEach(function (opt) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice-card";
      btn.textContent = opt.text;
      btn.addEventListener("click", function () {
        SFX.unlock();
        if (solved) return;
        if (opt.isCorrect) {
          solved = true;
          btn.classList.add("is-correct");
          el.labChoices.querySelectorAll(".choice-card").forEach(function (b) {
            b.disabled = true;
            if (b !== btn && !b.classList.contains("is-wrong")) {
              b.classList.add("is-hidden");
            }
          });
          el.labExplain.textContent = part.explain;
          el.labFeedback.hidden = false;

          if (isA) {
            SFX.correct(2);
            el.btnLabContinue.textContent = "המשך לסעיף ב׳ ←";
            el.btnLabContinue.onclick = function () {
              lb.stage = "B";
              renderLabScreen();
            };
          } else {
            appState.completedLabIds.add(item.id);
            SFX.milestone();
            el.btnLabContinue.textContent = "לתרחיש הבא ←";
            el.btnLabContinue.onclick = function () {
              startLabAt(lb.index + 1);
            };
          }
        } else {
          SFX.mismatch();
          btn.classList.add("is-wrong");
          btn.disabled = true;
        }
      });
      el.labChoices.appendChild(btn);
    });
  }

  // ============ מסך 6: שליף ב-9 לשוניות (בולטים קצרים וסריקים) ============
  function renderCheatTabs() {
    el.cheatTabs.innerHTML = "";
    DATA.topics.forEach(function (t) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pill-tab";
      btn.setAttribute("role", "tab");
      const active = t.id === appState.activeCheatTopicId;
      btn.setAttribute("aria-selected", active ? "true" : "false");
      btn.textContent = t.num + ". " + t.shortTitle;
      btn.addEventListener("click", function () {
        appState.activeCheatTopicId = t.id;
        renderCheatTabs();
        renderCheatBody();
      });
      el.cheatTabs.appendChild(btn);
      if (active) {
        setTimeout(function () {
          btn.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
        }, 20);
      }
    });
  }

  function renderCheatBody() {
    const topic = topicById[appState.activeCheatTopicId] || DATA.topics[0];
    const c = topic.cheat;

    let blocksHtml = "";
    (c.sections || []).forEach(function (sec) {
      const lis = sec.bullets.map(function (b) {
        return "<li>" + b + "</li>";
      }).join("");
      blocksHtml +=
        '<div class="cheat-block">' +
          '<h3 class="cheat-block-title">' + sec.heading + "</h3>" +
          '<ul class="cheat-bullets">' + lis + "</ul>" +
        "</div>";
    });

    el.cheatBody.innerHTML =
      '<p class="cheat-lead">' + c.coreIdea + "</p>" +
      '<div class="cheat-cards-stack">' + blocksHtml + "</div>" +
      '<div class="cheat-trap-note"><strong>שים לב בבוחן:</strong> ' + c.trap + "</div>" +
      '<button type="button" id="btnFlyFromCheat" class="btn-continue">תרגל את ' + topic.shortTitle + " ←</button>";

    const flyBtn = document.getElementById("btnFlyFromCheat");
    if (flyBtn) {
      flyBtn.addEventListener("click", function () {
        startRun({ mode: "topic", topicId: topic.id });
      });
    }
  }

  // ============ מסך 7: התאמת זוגות (4 זוגות אווריריים) ============
  function renderFilterPillsInto(container, activeValue, onPick) {
    container.innerHTML = "";
    const items = [{ id: "all", label: "הכול" }].concat(
      DATA.topics.map(function (t) { return { id: t.id, label: t.shortTitle }; })
    );

    items.forEach(function (item) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pill-tab" + (item.id === activeValue ? " is-selected" : "");
      btn.textContent = item.label;
      btn.addEventListener("click", function () {
        onPick(item.id);
      });
      container.appendChild(btn);
    });
  }

  function renderMatchFilterPills() {
    renderFilterPillsInto(el.matchFilterPills, appState.match.topicFilter, function (val) {
      appState.match.topicFilter = val;
      renderMatchFilterPills();
      initMatchBoard();
    });
  }

  function initMatchBoard() {
    const filter = appState.match.topicFilter;
    let pool = DATA.pairs;
    if (filter !== "all") {
      pool = DATA.pairs.filter(function (p) { return p.topicId === filter; });
    }
    const chosen = shuffle(pool).slice(0, Math.min(4, pool.length));
    appState.match.boardPairs = chosen;
    appState.match.selectedRightId = null;
    appState.match.selectedLeftId = null;
    appState.match.matchedIds = new Set();

    const rightOrder = shuffle(chosen);
    const leftOrder = shuffle(chosen);

    el.matchRightCol.innerHTML = "";
    el.matchLeftCol.innerHTML = "";

    rightOrder.forEach(function (p) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "match-card";
      btn.setAttribute("data-right-id", p.id);
      btn.textContent = p.right;
      btn.addEventListener("click", function () {
        onSelectMatchTile("right", p.id);
      });
      el.matchRightCol.appendChild(btn);
    });

    leftOrder.forEach(function (p) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "match-card";
      btn.setAttribute("data-left-id", p.id);
      btn.textContent = p.left;
      btn.addEventListener("click", function () {
        onSelectMatchTile("left", p.id);
      });
      el.matchLeftCol.appendChild(btn);
    });

    el.matchStatus.textContent = "בחר מושג מימין ואת המשמעות שלו משמאל.";
  }

  function onSelectMatchTile(side, pairId) {
    SFX.unlock();
    const m = appState.match;
    if (m.matchedIds.has(pairId)) return;

    if (side === "right") {
      m.selectedRightId = m.selectedRightId === pairId ? null : pairId;
    } else {
      m.selectedLeftId = m.selectedLeftId === pairId ? null : pairId;
    }

    refreshMatchSelectionUI();

    if (m.selectedRightId && m.selectedLeftId) {
      const rId = m.selectedRightId;
      const lId = m.selectedLeftId;
      m.selectedRightId = null;
      m.selectedLeftId = null;

      if (rId === lId) {
        m.matchedIds.add(rId);
        const pair = m.boardPairs.find(function (p) { return p.id === rId; });
        if (m.matchedIds.size === m.boardPairs.length) {
          SFX.milestone();
          el.matchStatus.textContent = "הלוח הושלם! " + (pair ? pair.note : "");
        } else {
          SFX.match();
          el.matchStatus.textContent = pair ? pair.note : "חיבור מדויק.";
        }
        refreshMatchSelectionUI();
      } else {
        SFX.mismatch();
        const rNode = el.matchRightCol.querySelector('[data-right-id="' + rId + '"]');
        const lNode = el.matchLeftCol.querySelector('[data-left-id="' + lId + '"]');
        if (rNode) rNode.classList.add("is-mismatch");
        if (lNode) lNode.classList.add("is-mismatch");
        el.matchStatus.textContent = "לא הזוג הנכון — נסה שילוב אחר.";
        setTimeout(function () {
          if (rNode) rNode.classList.remove("is-mismatch");
          if (lNode) lNode.classList.remove("is-mismatch");
          refreshMatchSelectionUI();
        }, 420);
      }
    }
  }

  function refreshMatchSelectionUI() {
    const m = appState.match;
    el.matchRightCol.querySelectorAll(".match-card").forEach(function (btn) {
      const id = btn.getAttribute("data-right-id");
      const matched = m.matchedIds.has(id);
      btn.classList.toggle("is-selected", m.selectedRightId === id);
      btn.classList.toggle("is-matched", matched);
      btn.disabled = matched;
    });
    el.matchLeftCol.querySelectorAll(".match-card").forEach(function (btn) {
      const id = btn.getAttribute("data-left-id");
      const matched = m.matchedIds.has(id);
      btn.classList.toggle("is-selected", m.selectedLeftId === id);
      btn.classList.toggle("is-matched", matched);
      btn.disabled = matched;
    });
  }

  // ============ מסך 8: כרטיסיות זיכרון ============
  function renderCardsFilterPills() {
    renderFilterPillsInto(el.cardsFilterPills, appState.cards.topicFilter, function (val) {
      appState.cards.topicFilter = val;
      renderCardsFilterPills();
      initFlashcards();
    });
  }

  function initFlashcards() {
    const filter = appState.cards.topicFilter;
    let pool = DATA.questions;
    if (filter !== "all") {
      pool = questionsByTopic[filter] || [];
    }
    appState.cards.deck = shuffle(pool);
    appState.cards.index = 0;
    renderCurrentFlashcard();
  }

  function renderCurrentFlashcard() {
    const c = appState.cards;
    if (!c.deck.length) return;
    if (c.index >= c.deck.length) {
      c.deck = shuffle(c.deck);
      c.index = 0;
    }
    const q = c.deck[c.index];
    const t = topicById[q.topicId];
    c.revealed = false;

    el.cardMeta.textContent = (t ? t.shortTitle : "בוחן 2") + " · " + (c.index + 1) + " מתוך " + c.deck.length;
    el.cardQuestion.textContent = q.q;
    el.cardAnswer.textContent = q.options[q.correct];
    el.cardExplain.textContent = q.explain;

    el.cardAnswerArea.hidden = true;
    el.btnRevealCard.hidden = false;
    el.cardJudgeBtns.hidden = true;
  }

  // ============ מנוע קנבס חם ולכיד: ינשוף אתנה ושערי המקדש ============
  function createSceneState(isLobby) {
    return {
      isLobby: isLobby,
      w: 360,
      h: 148,
      t: 0,
      scrollX: 0,
      owlY: 0.46,
      owlVy: 0,
      wingPhase: 0,
      gateX: 0.25,
      gateState: "waiting",
      speedLines: [],
      sparkles: [],
      feathers: [],
      dizzyTimer: 0,
      confetti: [],
      popup: null
    };
  }

  const lobbyScene = createSceneState(true);
  const gameScene = createSceneState(false);

  function resizeCanvas(canvas, scene) {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    scene.w = rect.width;
    scene.h = rect.height;
    scene.dpr = dpr;
  }

  function resetGameSceneForRun() {
    gameScene.owlY = 0.45;
    gameScene.owlVy = 0;
    gameScene.speedLines = [];
    gameScene.sparkles = [];
    gameScene.feathers = [];
    gameScene.confetti = [];
    gameScene.dizzyTimer = 0;
    gameScene.popup = null;
  }

  function prepareGateOnCanvas() {
    gameScene.gateState = "waiting";
    gameScene.gateX = appState.reducedMotion ? 0.28 : 0.08;
    gameScene.dizzyTimer = 0;
  }

  function triggerGatePassAnimation(streak, isMilestone) {
    const s = gameScene;
    s.gateState = "pass";
    s.dizzyTimer = 0;

    const bonus = streak >= 3 ? 15 : 10;
    s.popup = {
      text: streak >= 2 ? ("+" + bonus + " · רצף " + streak) : ("+" + bonus),
      x: s.w * 0.66,
      y: s.h * 0.34,
      alpha: 1
    };

    if (!appState.reducedMotion) {
      s.owlVy = -2.1;
      for (let i = 0; i < 8; i++) {
        s.speedLines.push({
          x: s.w * (0.16 + Math.random() * 0.52),
          y: s.h * (0.18 + Math.random() * 0.6),
          len: 24 + Math.random() * 30,
          speed: 6.5 + Math.random() * 4.5,
          alpha: 0.78
        });
      }
      const gx = s.w * s.gateX;
      const gy = s.h * 0.46;
      for (let j = 0; j < 12; j++) {
        const ang = (Math.PI * 2 * j) / 12;
        const spd = 1.3 + Math.random() * 2.1;
        s.sparkles.push({
          x: gx,
          y: gy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: 2.8 + Math.random() * 2.6,
          life: 1
        });
      }
      if (isMilestone) {
        const colors = ["#e4a838", "#52a378", "#f3dfb2", "#dc6e53"];
        for (let k = 0; k < 24; k++) {
          s.confetti.push({
            x: s.w * (0.15 + Math.random() * 0.7),
            y: -8 - Math.random() * 22,
            vx: (Math.random() - 0.5) * 2,
            vy: 1.5 + Math.random() * 2,
            rot: Math.random() * Math.PI,
            vrot: (Math.random() - 0.5) * 0.15,
            color: colors[k % colors.length],
            life: 1
          });
        }
      }
    }
  }

  function triggerGateBumpAnimation() {
    const s = gameScene;
    s.gateState = "bump";
    s.dizzyTimer = 105;
    s.popup = null;

    if (!appState.reducedMotion) {
      s.owlVy = -1.2;
      const ox = s.w * 0.70;
      const oy = s.h * s.owlY;
      for (let i = 0; i < 4; i++) {
        s.feathers.push({
          x: ox - 8 + i * 7,
          y: oy + 4,
          vx: 0.4 + Math.random() * 0.8,
          vy: 0.55 + Math.random() * 0.65,
          sway: Math.random() * Math.PI * 2,
          life: 1
        });
      }
    }
  }

  function flapOwlManually(scene) {
    SFX.unlock();
    SFX.flap();
    if (appState.reducedMotion) return;
    scene.owlVy = -2.4;
  }

  function drawTempleScene(canvas, s) {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = s.dpr || 1;
    const w = s.w;
    const h = s.h;
    const isLight = appState.theme === "light";
    const reduced = appState.reducedMotion;

    ctx.save();
    ctx.scale(dpr, dpr);

    // שמיים חמים והרמוניים לפלטת האפליקציה
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    if (isLight) {
      skyGrad.addColorStop(0, "#d6e7ee");
      skyGrad.addColorStop(0.66, "#f3e9d3");
      skyGrad.addColorStop(1, "#eadab8");
    } else {
      skyGrad.addColorStop(0, "#14161f");
      skyGrad.addColorStop(0.65, "#1d2232");
      skyGrad.addColorStop(1, "#262d42");
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    if (isLight) {
      ctx.fillStyle = "rgba(228, 168, 56, 0.42)";
      ctx.beginPath();
      ctx.arc(w * 0.16, h * 0.24, 17, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "rgba(243, 239, 230, 0.55)";
      const stars = [[0.14, 0.18], [0.31, 0.12], [0.48, 0.21], [0.64, 0.14], [0.85, 0.18]];
      stars.forEach(function (st, idx) {
        const tw = reduced ? 1.3 : (1.0 + 0.45 * Math.sin(s.t * 0.035 + idx));
        ctx.beginPath();
        ctx.arc(w * st[0], h * st[1], tw, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = "#f0d9a8";
      ctx.beginPath();
      ctx.arc(w * 0.14, h * 0.23, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#161925";
      ctx.beginPath();
      ctx.arc(w * 0.14 + 3.8, h * 0.23 - 1.8, 8.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // צללית זיקורט ומקדש מעל הים
    const seaTop = h * 0.73;
    ctx.fillStyle = isLight ? "rgba(140, 130, 115, 0.26)" : "rgba(48, 54, 74, 0.7)";
    const zx = ((w * 0.46 + s.scrollX * 0.1) % (w + 120)) - 60;
    ctx.fillRect(zx - 26, seaTop - 13, 52, 13);
    ctx.fillRect(zx - 18, seaTop - 23, 36, 10);
    ctx.fillRect(zx - 10, seaTop - 31, 20, 8);

    const ax = ((w * 0.86 + s.scrollX * 0.1) % (w + 120)) - 60;
    ctx.fillRect(ax - 22, seaTop - 16, 44, 3.5);
    for (let c = -16; c <= 16; c += 8) {
      ctx.fillRect(ax + c - 1.8, seaTop - 12.5, 3.6, 12.5);
    }
    ctx.beginPath();
    ctx.moveTo(ax - 24, seaTop - 16);
    ctx.lineTo(ax, seaTop - 25);
    ctx.lineTo(ax + 24, seaTop - 16);
    ctx.closePath();
    ctx.fill();

    // רצועת הים וטיילת האבן
    ctx.fillStyle = isLight ? "#9ec7d6" : "#182338";
    ctx.fillRect(0, seaTop, w, h - seaTop);

    const floorY = h - 17;
    ctx.fillStyle = isLight ? "#d8d0c1" : "#25262e";
    ctx.fillRect(0, floorY, w, 17);
    ctx.strokeStyle = isLight ? "#bfb6a5" : "#363844";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, floorY);
    ctx.lineTo(w, floorY);
    const step = 36;
    for (let x = s.scrollX % step; x < w; x += step) {
      ctx.moveTo(x, floorY);
      ctx.lineTo(x, h);
    }
    ctx.stroke();

    const gx = s.isLobby ? w * 0.28 : w * s.gateX;
    drawTempleGate(ctx, gx, floorY, s.isLobby ? "waiting" : s.gateState, isLight);

    if (s.speedLines.length > 0) {
      ctx.strokeStyle = isLight ? "rgba(217, 138, 27, 0.55)" : "rgba(228, 168, 56, 0.68)";
      ctx.lineWidth = 1.8;
      s.speedLines.forEach(function (ln) {
        ctx.globalAlpha = ln.alpha;
        ctx.beginPath();
        ctx.moveTo(ln.x, ln.y);
        ctx.lineTo(ln.x + ln.len, ln.y);
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
    }

    drawAthenaOwl(ctx, w * 0.72, h * s.owlY, s);

    s.feathers.forEach(function (f) {
      ctx.save();
      ctx.globalAlpha = f.life;
      ctx.translate(f.x, f.y);
      ctx.rotate(Math.sin(f.sway) * 0.4);
      ctx.fillStyle = "#e4a838";
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.5, 2.2, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    s.sparkles.forEach(function (sp) {
      ctx.save();
      ctx.globalAlpha = sp.life;
      ctx.fillStyle = "#f3dfb2";
      ctx.translate(sp.x, sp.y);
      ctx.beginPath();
      ctx.moveTo(0, -sp.size);
      ctx.lineTo(sp.size * 0.35, -sp.size * 0.35);
      ctx.lineTo(sp.size, 0);
      ctx.lineTo(sp.size * 0.35, sp.size * 0.35);
      ctx.lineTo(0, sp.size);
      ctx.lineTo(-sp.size * 0.35, sp.size * 0.35);
      ctx.lineTo(-sp.size, 0);
      ctx.lineTo(-sp.size * 0.35, -sp.size * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });

    s.confetti.forEach(function (cf) {
      ctx.save();
      ctx.globalAlpha = cf.life;
      ctx.translate(cf.x, cf.y);
      ctx.rotate(cf.rot);
      ctx.fillStyle = cf.color;
      ctx.fillRect(-3.8, -2.2, 7.6, 4.4);
      ctx.restore();
    });

    if (s.popup && s.popup.alpha > 0.02) {
      ctx.save();
      ctx.globalAlpha = s.popup.alpha;
      ctx.font = "800 13.5px Rubik, Heebo, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = isLight ? "#1f5e3d" : "#f3dfb2";
      ctx.fillText(s.popup.text, s.popup.x, s.popup.y);
      ctx.restore();
    }

    ctx.restore();
  }

  function drawTempleGate(ctx, gx, floorY, gateState, isLight) {
    const colW = 24;
    const lintelH = 21;
    const baseH = 19;
    const portalTop = lintelH + 5;
    const portalBottom = floorY - baseH;

    const stoneMain = isLight ? "#e5ddd0" : "#383a45";
    const stoneEdge = isLight ? "#c6bcab" : "#4d505e";
    const goldTrim = "#e4a838";

    ctx.fillStyle = stoneMain;
    ctx.strokeStyle = stoneEdge;
    ctx.lineWidth = 1.4;

    ctx.fillRect(gx - 19, 0, 38, lintelH);
    ctx.strokeRect(gx - 19, 0, 38, lintelH);
    ctx.fillStyle = goldTrim;
    ctx.fillRect(gx - 17, lintelH - 3.5, 34, 2.5);

    ctx.fillStyle = stoneEdge;
    ctx.fillRect(gx - 14, lintelH, 28, 5);

    ctx.fillStyle = stoneMain;
    ctx.fillRect(gx - 17, portalBottom, 34, baseH);
    ctx.strokeRect(gx - 17, portalBottom, 34, baseH);
    ctx.fillStyle = goldTrim;
    ctx.fillRect(gx - 15, portalBottom + 2, 30, 2.5);

    if (gateState === "pass") {
      const glow = ctx.createLinearGradient(gx - 14, 0, gx + 14, 0);
      glow.addColorStop(0, "rgba(82, 163, 120, 0)");
      glow.addColorStop(0.5, "rgba(82, 163, 120, 0.36)");
      glow.addColorStop(1, "rgba(82, 163, 120, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(gx - 14, portalTop, 28, portalBottom - portalTop);
    } else if (gateState === "bump") {
      ctx.fillStyle = isLight ? "#d4cdc0" : "#262830";
      ctx.fillRect(gx - colW / 2, portalTop, colW, portalBottom - portalTop);
      ctx.strokeStyle = "#dc6e53";
      ctx.strokeRect(gx - colW / 2, portalTop, colW, portalBottom - portalTop);
    } else {
      const warm = ctx.createLinearGradient(gx - 12, 0, gx + 12, 0);
      warm.addColorStop(0, "rgba(228, 168, 56, 0)");
      warm.addColorStop(0.5, "rgba(228, 168, 56, 0.2)");
      warm.addColorStop(1, "rgba(228, 168, 56, 0)");
      ctx.fillStyle = warm;
      ctx.fillRect(gx - 12, portalTop, 24, portalBottom - portalTop);
    }
  }

  function drawAthenaOwl(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);

    const tilt = appState.reducedMotion ? 0 : Math.max(-0.2, Math.min(0.2, -s.owlVy * 0.055));
    ctx.rotate(tilt);

    ctx.fillStyle = "#c98527";
    ctx.beginPath();
    ctx.ellipse(0, 2, 15.5, 12.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f5e7c6";
    ctx.beginPath();
    ctx.ellipse(-3, 4.8, 9.5, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#9e6416";
    ctx.beginPath();
    ctx.moveTo(-10, -7);
    ctx.lineTo(-13.5, -14.5);
    ctx.lineTo(-5, -9.5);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(4, -7.5);
    ctx.lineTo(7.5, -14.5);
    ctx.lineTo(8.5, -7);
    ctx.closePath();
    ctx.fill();

    const flapY = appState.reducedMotion ? 0 : Math.sin(s.wingPhase) * 5.5;
    ctx.fillStyle = "#9e6416";
    ctx.beginPath();
    ctx.ellipse(4, 1 + flapY * 0.35, 9.5, 6.2, -0.2 + flapY * 0.04, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f6dc8b";
    ctx.beginPath();
    ctx.arc(-8, -2, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#6b420b";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    if (s.dizzyTimer > 0) {
      ctx.strokeStyle = "#1c1917";
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(-10, -3.8);
      ctx.lineTo(-6.2, -2);
      ctx.lineTo(-10, -0.2);
      ctx.stroke();
    } else {
      ctx.fillStyle = "#1c1917";
      ctx.beginPath();
      ctx.arc(-8.8, -2, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(-9.6, -2.9, 0.85, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = "#e4a838";
    ctx.beginPath();
    ctx.moveTo(-13.5, -1);
    ctx.lineTo(-18.5, 1.4);
    ctx.lineTo(-13.5, 3.3);
    ctx.closePath();
    ctx.fill();

    if (s.dizzyTimer > 0) {
      for (let i = 0; i < 3; i++) {
        const ang = (appState.reducedMotion ? 0 : s.t * 0.09) + (i * Math.PI * 2) / 3;
        ctx.fillStyle = "#f6dc8b";
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * 12.5, -17.5 + Math.sin(ang) * 3.2, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function stepScene(s) {
    s.t++;
    const reduced = appState.reducedMotion;

    if (!reduced) {
      const scrollSpeed = s.gateState === "pass" ? 5.0 : 1.0;
      s.scrollX = (s.scrollX + scrollSpeed) % 3600;
      s.wingPhase += s.gateState === "pass" ? 0.34 : 0.16;

      const targetY = 0.46 + Math.sin(s.t * 0.042) * 0.032;
      s.owlVy += (targetY - s.owlY) * 0.08;
      s.owlVy *= 0.84;
      s.owlY = Math.max(0.2, Math.min(0.68, s.owlY + s.owlVy * 0.012));
    } else {
      s.owlY = 0.46;
    }

    if (!s.isLobby) {
      if (s.gateState === "waiting") {
        s.gateX += (0.28 - s.gateX) * (reduced ? 1 : 0.09);
      } else if (s.gateState === "pass") {
        s.gateX += reduced ? 0.9 : 0.032;
      }
    }

    if (s.dizzyTimer > 0) s.dizzyTimer--;

    s.speedLines = s.speedLines.filter(function (ln) {
      ln.x += ln.speed;
      ln.alpha -= 0.045;
      return ln.alpha > 0 && ln.x < s.w + 40;
    });

    s.sparkles = s.sparkles.filter(function (sp) {
      sp.x += sp.vx;
      sp.y += sp.vy;
      sp.life -= 0.035;
      return sp.life > 0;
    });

    s.feathers = s.feathers.filter(function (f) {
      f.x += f.vx;
      f.y += f.vy;
      f.sway += 0.11;
      f.life -= 0.018;
      return f.life > 0;
    });

    s.confetti = s.confetti.filter(function (cf) {
      cf.x += cf.vx;
      cf.y += cf.vy;
      cf.rot += cf.vrot;
      if (cf.y > s.h) cf.life = 0;
      return cf.life > 0;
    });

    if (s.popup) {
      if (!reduced) s.popup.y -= 0.42;
      s.popup.alpha -= 0.016;
      if (s.popup.alpha <= 0) s.popup = null;
    }
  }

  function animationLoop() {
    if (appState.screen === "lobby") {
      stepScene(lobbyScene);
      drawTempleScene(el.lobbyCanvas, lobbyScene);
    } else if (appState.screen === "game") {
      stepScene(gameScene);
      drawTempleScene(el.gameCanvas, gameScene);
    }
    requestAnimationFrame(animationLoop);
  }

  // ============ אירועים ונגישות ============
  function applyTheme(theme) {
    appState.theme = theme;
    document.documentElement.setAttribute("data-theme", theme);
    const isDark = theme === "dark";
    el.iconSun.hidden = !isDark;
    el.iconMoon.hidden = isDark;
    el.btnTheme.setAttribute("aria-label", isDark ? "החלפה למצב בהיר" : "החלפה למצב כהה");
  }

  function bindEvents() {
    el.btnBackLobby.addEventListener("click", function () {
      showScreen("lobby");
    });

    el.btnTheme.addEventListener("click", function () {
      applyTheme(appState.theme === "dark" ? "light" : "dark");
    });

    el.btnSound.addEventListener("click", function () {
      const muted = SFX.toggleMute();
      el.iconSoundOn.hidden = muted;
      el.iconSoundOff.hidden = !muted;
      el.btnSound.setAttribute("aria-pressed", muted ? "true" : "false");
      el.btnSound.setAttribute("aria-label", muted ? "הפעלת צלילים" : "כיבוי צלילים");
    });

    // לובי
    el.btnPlaySmart.addEventListener("click", function () {
      startRun({ mode: "smart" });
    });

    el.btnOpenTopics.addEventListener("click", function () {
      showScreen("topics");
    });

    el.btnOpenConcepts.addEventListener("click", function () {
      startConceptAt(appState.conceptForge.index);
      showScreen("concepts");
    });

    el.btnOpenCheat.addEventListener("click", function () {
      showScreen("cheat");
    });

    el.btnOpenMoreSheet.addEventListener("click", function () {
      openMoreModesSheet();
    });

    // מגירה תחתונה
    el.btnCloseSheet.addEventListener("click", closeSheet);
    el.sheetBackdrop.addEventListener("click", function (ev) {
      if (ev.target === el.sheetBackdrop) closeSheet();
    });

    // משחק מעוף
    el.gameCanvas.addEventListener("pointerdown", function () {
      flapOwlManually(gameScene);
    });
    el.lobbyCanvas.addEventListener("pointerdown", function () {
      flapOwlManually(lobbyScene);
    });
    el.btnNextGate.addEventListener("click", advanceToNextGate);

    // בונה מושגים
    el.btnPickConcept.addEventListener("click", openConceptPickerSheet);
    el.btnNextConcept.addEventListener("click", function () {
      startConceptAt(appState.conceptForge.index + 1);
    });

    // מעבדת דיון
    el.btnPickLab.addEventListener("click", openLabPickerSheet);

    // התאמות
    el.btnNewMatchRound.addEventListener("click", initMatchBoard);

    // כרטיסיות זיכרון
    el.btnRevealCard.addEventListener("click", function () {
      SFX.unlock();
      SFX.flip();
      appState.cards.revealed = true;
      el.cardAnswerArea.hidden = false;
      el.btnRevealCard.hidden = true;
      el.cardJudgeBtns.hidden = false;
    });

    el.btnCardKnew.addEventListener("click", function () {
      const q = appState.cards.deck[appState.cards.index];
      if (q) {
        appState.masteredIds.add(q.id);
        appState.mistakeIds.delete(q.id);
      }
      SFX.correct(2);
      appState.cards.index++;
      renderCurrentFlashcard();
    });

    el.btnCardAgain.addEventListener("click", function () {
      const q = appState.cards.deck[appState.cards.index];
      if (q) appState.mistakeIds.add(q.id);
      SFX.mismatch();
      appState.cards.index++;
      renderCurrentFlashcard();
    });

    // סיכום גיחה
    el.btnPlayAgainSame.addEventListener("click", function () {
      startRun(appState.lastRunConfig || { mode: "smart" });
    });
    el.btnSummaryLobby.addEventListener("click", function () {
      showScreen("lobby");
    });

    // קיצורי מקלדת
    window.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") {
        if (!el.sheetBackdrop.hidden) {
          closeSheet();
        } else if (appState.screen !== "lobby") {
          showScreen("lobby");
        }
        return;
      }

      if (appState.screen === "game" && appState.run && el.sheetBackdrop.hidden) {
        const keyMap = { "1": 0, "2": 1, "3": 2, "4": 3, "א": 0, "ב": 1, "ג": 2, "ד": 3 };
        if (!appState.run.answeredCurrent && Object.prototype.hasOwnProperty.call(keyMap, ev.key)) {
          ev.preventDefault();
          handleAnswerSelection(keyMap[ev.key]);
        } else if (appState.run.answeredCurrent && (ev.key === "Enter" || ev.key === " ")) {
          if (document.activeElement !== el.btnNextGate) {
            ev.preventDefault();
            advanceToNextGate();
          }
        }
      } else if (appState.screen === "cards" && el.sheetBackdrop.hidden) {
        if (!appState.cards.revealed && (ev.key === " " || ev.key === "Enter")) {
          if (document.activeElement !== el.btnRevealCard) {
            ev.preventDefault();
            el.btnRevealCard.click();
          }
        }
      }
    });

    window.addEventListener("resize", function () {
      if (appState.screen === "lobby") resizeCanvas(el.lobbyCanvas, lobbyScene);
      if (appState.screen === "game") resizeCanvas(el.gameCanvas, gameScene);
    });
  }

  function init() {
    cacheDom();
    applyTheme("dark");
    bindEvents();
    updateLobbyUI();
    resizeCanvas(el.lobbyCanvas, lobbyScene);
    requestAnimationFrame(animationLoop);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
