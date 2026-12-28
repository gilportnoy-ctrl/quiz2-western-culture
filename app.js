import * as THREE from "./vendor/three.module.min.js";

(() => {
  "use strict";

  const QUIZ_A = window.QUIZ1_DATA;
  const QUIZ_B = window.QUIZ2_DATA;
  const SFX = window.SoundFX;
  const ROUND_SIZE = 20;
  const BOSS_SIZE = 5;
  const BOSS_PASS = 3;

  if (!QUIZ_A || !QUIZ_B || !SFX) {
    throw new Error("Game data or sound module did not load.");
  }

  const $ = (id) => document.getElementById(id);
  const ui = {
    stage: $("stage-canvas"),
    stageFallback: $("stage-fallback"),
    fallbackMarker: $("fallback-marker"),
    stageCaption: $("stage-caption"),
    voiceToggle: $("voice-toggle"),
    soundToggle: $("sound-toggle"),
    lobby: $("lobby-screen"),
    play: $("play-screen"),
    bossResult: $("boss-result-screen"),
    summary: $("summary-screen"),
    start: $("start-round"),
    roundLabel: $("round-label"),
    questionCount: $("question-count"),
    score: $("score-value"),
    streak: $("streak-value"),
    progress: document.querySelector(".progress-track"),
    progressFill: $("progress-fill"),
    questionIntro: $("question-intro"),
    questionContext: $("question-context"),
    question: $("question-text"),
    choiceArea: $("choice-area"),
    mapArea: $("map-area"),
    mapBoard: $("map-board"),
    matchingArea: $("matching-area"),
    matchLeft: $("match-left"),
    matchRight: $("match-right"),
    matchProgress: $("match-progress"),
    matchSubmit: $("submit-matching"),
    flashcardArea: $("flashcard-area"),
    revealCard: $("reveal-card"),
    flashcardAnswer: $("flashcard-answer"),
    flashcardRating: $("flashcard-rating"),
    recallCorrect: $("recall-correct"),
    recallMissed: $("recall-missed"),
    feedback: $("feedback-panel"),
    feedbackTitle: $("feedback-title"),
    explanation: $("explanation-text"),
    next: $("next-question"),
    bossResultBadge: $("boss-result-badge"),
    bossResultTitle: $("boss-result-title"),
    bossResultCopy: $("boss-result-copy"),
    bossScore: $("boss-score"),
    continueRound: $("continue-round"),
    finishSession: $("finish-session"),
    summaryCopy: $("summary-copy"),
    summaryScore: $("summary-score"),
    summaryCorrect: $("summary-correct"),
    summaryStreak: $("summary-streak"),
    restart: $("restart-game"),
    confetti: $("confetti-canvas")
  };

  const state = {
    screen: "lobby",
    phase: "round",
    roundNumber: 1,
    roundQueue: [],
    roundIndex: 0,
    bossQueue: [],
    bossIndex: 0,
    score: 0,
    totalCorrect: 0,
    totalAnswered: 0,
    streak: 0,
    bestStreak: 0,
    roundCorrect: 0,
    bossCorrect: 0,
    answered: false,
    currentQuestion: null,
    currentOptions: [],
    sourceSeen: { A: new Set(), B: new Set() },
    bossSeen: { A: new Set(), B: new Set() },
    matchAssignments: {},
    selectedLeft: null,
    speechEnabled: false,
    reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    diagnostics: { lastRound: null, lastBoss: null }
  };

  const shuffle = (items) => {
    const result = items.slice();
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  };

  function makeChoice({ id, sourceQuiz, exerciseType, prompt, options, correctAnswer, explanation, context = "" }) {
    if (!Array.isArray(options) || !options.includes(correctAnswer)) {
      throw new Error(`Invalid answer options for ${id}.`);
    }
    return {
      id,
      sourceQuiz,
      exerciseType,
      format: "choice",
      prompt,
      options: options.slice(),
      correctAnswer,
      explanation: explanation || `התשובה הנכונה: ${correctAnswer}`,
      context
    };
  }

  function buildQuizAQuestions() {
    const bank = [];
    const addBank = (items, type, prefix) => {
      items.forEach((item, index) => {
        bank.push(makeChoice({
          id: `a-${prefix}-${index + 1}`,
          sourceQuiz: "A",
          exerciseType: type,
          prompt: item.q,
          options: [item.correct].concat(item.wrong),
          correctAnswer: item.correct,
          explanation: item.exp,
          context: item.badge || ""
        }));
      });
    };

    addBank(QUIZ_A.histQuestions, "historian-lab", "history");
    addBank(QUIZ_A.cultureQuestions, "culture", "culture");
    addBank(QUIZ_A.scholarsBioQuestions, "scholar-id", "scholars");

    QUIZ_A.westThinkers.forEach((thinker) => {
      bank.push(makeChoice({
        id: `a-west-${thinker.id}`,
        sourceQuiz: "A",
        exerciseType: "big-claims",
        prompt: "מי מבין החוקרים ניסח את הטענה הבאה?",
        options: [thinker.name].concat(shuffle(QUIZ_A.westThinkers.filter((item) => item.id !== thinker.id)).slice(0, 3).map((item) => item.name)),
        correctAnswer: thinker.name,
        explanation: `${thinker.name}: ${thinker.shortClaim}`,
        context: thinker.fullClaim
      }));
    });

    QUIZ_A.periods.forEach((period) => {
      let year = period.minYear + Math.floor(Math.random() * (period.maxYear - period.minYear + 1));
      if (year === 0) year = 1;
      const yearText = year < 0 ? `${Math.abs(year)} לפנה״ס` : `${year} לספירה`;
      bank.push(makeChoice({
        id: `a-period-${period.id}`,
        sourceQuiz: "A",
        exerciseType: "historical-period",
        prompt: `השנה ${yearText} שייכת לאיזו תקופה?`,
        options: QUIZ_A.periods.map((item) => item.name),
        correctAnswer: period.name,
        explanation: `${period.name} (${period.rangeText}).`
      }));
    });

    for (let i = 0; i < 20; i++) {
      const isBce = Math.random() < 0.45;
      const century = Math.floor(Math.random() * (isBce ? 14 : 19)) + 2;
      const half = Math.random() < 0.5 ? 0 : 1;
      const year = isBce
        ? (half === 0
          ? century * 100 - Math.floor(Math.random() * 50)
          : century * 100 - 50 - Math.floor(Math.random() * 49))
        : (half === 0
          ? (century - 1) * 100 + 1 + Math.floor(Math.random() * 50)
          : (century - 1) * 100 + 51 + Math.floor(Math.random() * 50));
      const suffix = isBce ? " לפנה״ס" : "";
      const rightAnswer = `${half === 0 ? "הראשון" : "השני"} של המאה ה-${century}${suffix}`;
      const options = [
        `הראשון של המאה ה-${century}${suffix}`,
        `השני של המאה ה-${century}${suffix}`,
        `הראשון של המאה ה-${century - 1}${suffix}`,
        `השני של המאה ה-${century - 1}${suffix}`
      ];
      bank.push(makeChoice({
        id: `a-century-${i + 1}`,
        sourceQuiz: "A",
        exerciseType: "century-and-year",
        prompt: `באיזה חלק של המאה נמצאת שנת ${year}${isBce ? " לפנה״ס" : ""}?`,
        options,
        correctAnswer: rightAnswer,
        explanation: isBce
          ? `בשנים לפנה״ס המספרים יורדים: ${year} לפנה״ס נמצאת בחציה ${rightAnswer}.`
          : `שנת ${year} נמצאת בחציה ${rightAnswer}.`
      }));
    }

    QUIZ_A.mapItems.forEach((item) => {
      bank.push({
        id: `a-map-${item.id}`,
        sourceQuiz: "A",
        exerciseType: "map-location",
        format: "map",
        prompt: `סמנו במפה את המיקום של ${item.name}.`,
        correctMapId: item.id,
        mapItems: QUIZ_A.mapItems.map(({ id, x, y }) => ({ id, x, y })),
        explanation: `${item.name} נמצאים באזור המסומן במפה.`
      });
    });

    return bank;
  }

  function buildQuizBQuestions() {
    const bank = [];

    QUIZ_B.questions.forEach((item, index) => {
      const isFlashcard = index % 8 === 7;
      bank.push({
        id: `b-question-${item.id}`,
        sourceQuiz: "B",
        exerciseType: isFlashcard ? "flashcard" : "multiple-choice",
        format: isFlashcard ? "flashcard" : "choice",
        prompt: item.q,
        options: item.options.slice(),
        correctAnswer: item.options[item.correct],
        explanation: item.explain,
        topicId: item.topicId
      });
    });

    QUIZ_B.concepts.forEach((concept) => {
      concept.steps.forEach((step, index) => {
        bank.push(makeChoice({
          id: `b-concept-${concept.id}-${index + 1}`,
          sourceQuiz: "B",
          exerciseType: "concept-builder",
          prompt: `${concept.term} · ${step.prompt}`,
          options: step.options,
          correctAnswer: step.options[step.correct],
          explanation: step.explain || `התשובה הנכונה: ${step.options[step.correct]}`
        }));
      });
    });

    QUIZ_B.discussionLabs.forEach((lab) => {
      ["partA", "partB"].forEach((partName) => {
        const part = lab[partName];
        bank.push(makeChoice({
          id: `b-lab-${lab.id}-${partName}`,
          sourceQuiz: "B",
          exerciseType: "discussion-lab",
          prompt: part.prompt,
          options: part.options,
          correctAnswer: part.options[part.correct],
          explanation: part.explain,
          context: `${lab.title} — ${lab.sourceExcerpt}`
        }));
      });
    });

    const pairs = QUIZ_B.pairs;
    for (let i = 0; i < pairs.length; i += 3) {
      const group = pairs.slice(i, i + 3);
      if (group.length !== 3) continue;
      bank.push({
        id: `b-matching-${i / 3 + 1}`,
        sourceQuiz: "B",
        exerciseType: "matching",
        format: "matching",
        prompt: "חברו בין שלושת המושגים וההגדרות.",
        matchPairs: group.map((pair) => ({
          id: pair.id,
          left: pair.left,
          right: pair.right,
          note: pair.note || ""
        })),
        explanation: group.map((pair) => `${pair.left} — ${pair.right}.${pair.note ? ` ${pair.note}` : ""}`).join(" ")
      });
    }

    return bank;
  }

  const allQuestions = buildQuizAQuestions().concat(buildQuizBQuestions());
  const roundBanks = {
    A: allQuestions.filter((question) => question.sourceQuiz === "A"),
    B: allQuestions.filter((question) => question.sourceQuiz === "B")
  };
  const bossBanks = {
    A: QUIZ_A.westThinkers.map((thinker) => makeChoice({
      id: `boss-a-${thinker.id}`,
      sourceQuiz: "A",
      exerciseType: "historical-claim",
      prompt: "איזו בדיקה היסטורית נדרשת לפני שמקבלים את הטענה הרחבה הזאת?",
      options: [
        "לבחון אותה מול מקורות והקשר, ולהשוות בין חברות ותקופות שונות.",
        "לקבל אותה כעובדה כי חוקר מודרני ניסח אותה.",
        "להחיל את אותם ערכים על כל חברה בלי לבדוק את התקופה.",
        "להתעלם ממקורות ראשוניים ולהישען רק על תחושת בטן."
      ],
      correctAnswer: "לבחון אותה מול מקורות והקשר, ולהשוות בין חברות ותקופות שונות.",
      explanation: `הטענה של ${thinker.name} היא פרשנות שצריך לבדוק מול מקורות, הקשר והשוואה; אין להניח שטענה אחת מסבירה כל חברה. ${thinker.shortClaim}`,
      context: thinker.fullClaim
    })),
    B: QUIZ_B.discussionLabs.flatMap((lab) => ["partA", "partB"].map((partName) => {
      const part = lab[partName];
      return makeChoice({
        id: `boss-b-${lab.id}-${partName}`,
        sourceQuiz: "B",
        exerciseType: "boss-analysis",
        prompt: part.prompt,
        options: part.options,
        correctAnswer: part.options[part.correct],
        explanation: part.explain,
        context: `${lab.title} — ${lab.sourceExcerpt}`
      });
    }))
  };

  const game = {
    sources: allQuestions.length,
    seenQuestionIds: { A: new Set(), B: new Set() },
    seenBossIds: { A: new Set(), B: new Set() }
  };

  function takeUnseen(source, count, bank, seen) {
    let available = bank.filter((question) => !seen[source].has(question.id));
    if (available.length < count) {
      seen[source].clear();
      available = bank.slice();
    }
    const selected = shuffle(available).slice(0, count);
    selected.forEach((question) => seen[source].add(question.id));
    return selected;
  }

  function buildRound() {
    const selected = [
      ...takeUnseen("A", ROUND_SIZE / 2, roundBanks.A, game.seenQuestionIds),
      ...takeUnseen("B", ROUND_SIZE / 2, roundBanks.B, game.seenQuestionIds)
    ];
    const queue = shuffle(selected);
    state.diagnostics.lastRound = queue.reduce((result, question) => {
      result.sources[question.sourceQuiz] += 1;
      result.formats[question.format] = (result.formats[question.format] || 0) + 1;
      return result;
    }, { sources: { A: 0, B: 0 }, formats: {} });
    return queue;
  }

  function buildBossRound() {
    const selected = [
      ...takeUnseen("A", 2, bossBanks.A, game.seenBossIds),
      ...takeUnseen("B", 3, bossBanks.B, game.seenBossIds)
    ];
    state.diagnostics.lastBoss = selected.reduce((result, question) => {
      result[question.sourceQuiz] += 1;
      return result;
    }, { A: 0, B: 0 });
    return shuffle(selected);
  }

  function setScreen(screen) {
    state.screen = screen;
    ui.lobby.hidden = screen !== "lobby";
    ui.play.hidden = screen !== "play";
    ui.bossResult.hidden = screen !== "boss-result";
    ui.summary.hidden = screen !== "summary";
  }

  function setCaption(text) {
    ui.stageCaption.textContent = text;
  }

  function startGame() {
    state.roundNumber = 1;
    state.score = 0;
    state.totalCorrect = 0;
    state.totalAnswered = 0;
    state.streak = 0;
    state.bestStreak = 0;
    game.seenQuestionIds.A.clear();
    game.seenQuestionIds.B.clear();
    game.seenBossIds.A.clear();
    game.seenBossIds.B.clear();
    startRound();
  }

  function startRound() {
    state.phase = "round";
    state.roundQueue = buildRound();
    state.roundIndex = 0;
    state.roundCorrect = 0;
    setCaption("סבב " + state.roundNumber + " · שאלות מעורבבות");
    setScreen("play");
    presentQuestion();
  }

  function presentQuestion() {
    const isBoss = state.phase === "boss";
    const queue = isBoss ? state.bossQueue : state.roundQueue;
    const index = isBoss ? state.bossIndex : state.roundIndex;
    const question = queue[index];
    if (!question) throw new Error("No question is available for the current game phase.");

    state.currentQuestion = question;
    state.currentOptions = [];
    state.answered = false;
    state.matchAssignments = {};
    state.selectedLeft = null;
    ui.feedback.hidden = true;
    ui.next.hidden = true;
    ui.choiceArea.hidden = true;
    ui.mapArea.hidden = true;
    ui.matchingArea.hidden = true;
    ui.flashcardArea.hidden = true;
    ui.questionContext.hidden = !question.context;
    ui.questionContext.textContent = question.context || "";
    ui.question.textContent = question.prompt;
    ui.questionIntro.textContent = isBoss ? `פרופ׳ גורף: ${question.prompt}` : question.prompt;

    ui.roundLabel.textContent = isBoss ? "קרב הבוס" : `סבב ${state.roundNumber}`;
    ui.questionCount.textContent = isBoss
      ? `אתגר ${index + 1} מתוך ${BOSS_SIZE}`
      : `שאלה ${index + 1} מתוך ${ROUND_SIZE}`;
    ui.progress.setAttribute("aria-valuemax", String(isBoss ? BOSS_SIZE : ROUND_SIZE));
    ui.progress.setAttribute("aria-valuenow", String(index));
    ui.progressFill.style.width = `${(index / (isBoss ? BOSS_SIZE : ROUND_SIZE)) * 100}%`;
    ui.score.textContent = String(state.score);
    ui.streak.textContent = String(state.streak);

    if (question.format === "map") {
      renderMapQuestion(question);
    } else if (question.format === "matching") {
      renderMatchingQuestion(question);
    } else if (question.format === "flashcard") {
      renderFlashcardQuestion(question);
    } else {
      renderChoiceQuestion(question);
    }
    speak(question.prompt);
    renderStage();
  }

  function renderChoiceQuestion(question) {
    ui.choiceArea.hidden = false;
    const options = shuffle(question.options);
    state.currentOptions = options;
    ui.choiceArea.replaceChildren();
    options.forEach((option, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "choice-button";
      button.textContent = option;
      button.addEventListener("click", () => {
        ui.choiceArea.querySelectorAll("button").forEach((item) => { item.disabled = true; });
        const isCorrect = option === question.correctAnswer;
        button.classList.add(isCorrect ? "is-correct" : "is-wrong");
        const correctButton = Array.from(ui.choiceArea.querySelectorAll("button"))
          .find((item) => item.textContent === question.correctAnswer);
        if (correctButton) correctButton.classList.add("is-correct");
        recordAnswer(isCorrect);
      });
      button.dataset.optionIndex = String(index);
      ui.choiceArea.appendChild(button);
    });
  }

  function renderMapQuestion(question) {
    ui.mapArea.hidden = false;
    ui.mapBoard.querySelectorAll(".map-hotspot").forEach((button) => button.remove());
    question.mapItems.forEach((item, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "map-hotspot";
      button.style.left = `${item.x}%`;
      button.style.top = `${item.y}%`;
      button.textContent = String(index + 1);
      button.setAttribute("aria-label", `נקודת מפה ${index + 1}`);
      button.addEventListener("click", () => {
        if (state.answered) return;
        ui.mapBoard.querySelectorAll("button").forEach((node) => { node.disabled = true; });
        const isCorrect = item.id === question.correctMapId;
        button.classList.add(isCorrect ? "is-correct" : "is-wrong");
        const correctButton = Array.from(ui.mapBoard.querySelectorAll("button"))
          .find((node) => node.dataset.mapId === question.correctMapId);
        if (correctButton) correctButton.classList.add("is-correct");
        recordAnswer(isCorrect);
      });
      button.dataset.mapId = item.id;
      ui.mapBoard.appendChild(button);
    });
  }

  function renderMatchingQuestion(question) {
    ui.matchingArea.hidden = false;
    ui.matchLeft.replaceChildren();
    ui.matchRight.replaceChildren();
    const leftItems = shuffle(question.matchPairs);
    const rightItems = shuffle(question.matchPairs);
    leftItems.forEach((pair) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "choice-button";
      button.textContent = pair.left;
      button.dataset.pairId = pair.id;
      button.addEventListener("click", () => {
        if (state.answered) return;
        state.selectedLeft = pair.id;
        updateMatchButtons();
      });
      ui.matchLeft.appendChild(button);
    });
    rightItems.forEach((pair) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "choice-button";
      button.textContent = pair.right;
      button.dataset.pairId = pair.id;
      button.addEventListener("click", () => {
        if (state.answered || !state.selectedLeft) return;
        Object.keys(state.matchAssignments).forEach((leftId) => {
          if (state.matchAssignments[leftId] === pair.id) delete state.matchAssignments[leftId];
        });
        state.matchAssignments[state.selectedLeft] = pair.id;
        state.selectedLeft = null;
        updateMatchButtons();
      });
      ui.matchRight.appendChild(button);
    });
    ui.matchSubmit.disabled = true;
    ui.matchSubmit.onclick = () => {
      const isCorrect = question.matchPairs.every((pair) => state.matchAssignments[pair.id] === pair.id);
      recordAnswer(isCorrect);
    };
    updateMatchButtons();
  }

  function updateMatchButtons() {
    const matchNumberByLeft = new Map(
      Object.keys(state.matchAssignments).map((leftId, index) => [leftId, String(index + 1)])
    );
    ui.matchLeft.querySelectorAll("button").forEach((button) => {
      const id = button.dataset.pairId;
      button.classList.toggle("is-selected", id === state.selectedLeft || Object.hasOwn(state.matchAssignments, id));
      button.dataset.matchNumber = matchNumberByLeft.get(id) || "";
    });
    ui.matchRight.querySelectorAll("button").forEach((button) => {
      const matchedLeft = Object.keys(state.matchAssignments)
        .find((leftId) => state.matchAssignments[leftId] === button.dataset.pairId);
      button.classList.toggle("is-selected", Boolean(matchedLeft));
      button.dataset.matchNumber = matchedLeft ? matchNumberByLeft.get(matchedLeft) : "";
    });
    const count = Object.keys(state.matchAssignments).length;
    ui.matchProgress.textContent = `${count} מתוך ${state.currentQuestion.matchPairs.length} התאמות`;
    ui.matchSubmit.disabled = count !== state.currentQuestion.matchPairs.length;
  }

  function renderFlashcardQuestion(question) {
    ui.flashcardArea.hidden = false;
    ui.revealCard.hidden = false;
    ui.revealCard.disabled = false;
    ui.flashcardAnswer.hidden = true;
    ui.flashcardRating.hidden = true;
    ui.flashcardAnswer.replaceChildren();
    ui.revealCard.onclick = () => {
      ui.revealCard.hidden = true;
      ui.flashcardAnswer.hidden = false;
      const answerLabel = document.createElement("strong");
      answerLabel.textContent = "התשובה";
      const answerText = document.createElement("span");
      answerText.textContent = question.correctAnswer;
      ui.flashcardAnswer.append(answerLabel, answerText);
      ui.flashcardRating.hidden = false;
    };
    ui.recallCorrect.onclick = () => recordAnswer(true);
    ui.recallMissed.onclick = () => recordAnswer(false);
  }

  function recordAnswer(isCorrect) {
    if (state.answered) return;
    state.answered = true;
    if (state.currentQuestion.format === "matching" || state.currentQuestion.format === "flashcard") {
      ui.matchingArea.querySelectorAll("button").forEach((button) => { button.disabled = true; });
      ui.flashcardArea.querySelectorAll("button").forEach((button) => { button.disabled = true; });
    }
    state.totalAnswered += 1;
    if (state.phase === "round" && isCorrect) state.roundCorrect += 1;
    if (state.phase === "boss" && isCorrect) state.bossCorrect += 1;

    if (isCorrect) {
      state.totalCorrect += 1;
      state.streak += 1;
      state.bestStreak = Math.max(state.bestStreak, state.streak);
      state.score += 100 + Math.min(state.streak * 10, 50);
      if (state.streak > 0 && state.streak % 5 === 0) SFX.milestone();
      else SFX.correct(state.streak);
      setMarkerMood("happy");
      ui.feedback.classList.remove("is-wrong");
      ui.feedbackTitle.textContent = state.streak > 1 ? `נכון! רצף של ${state.streak}` : "נכון!";
      ui.questionIntro.textContent = state.streak > 1 ? "יפה, הרצף ממשיך!" : "בדיוק. ממשיכים.";
    } else {
      state.streak = 0;
      SFX.wrong();
      setMarkerMood("fallen");
      ui.feedback.classList.add("is-wrong");
      ui.feedbackTitle.textContent = "לא הפעם — הטוש נפל, אבל המשחק ממשיך";
      ui.questionIntro.textContent = "אופס. הטוש מתאושש, וההסבר נשאר.";
    }

    const question = state.currentQuestion;
    const correction = !isCorrect && question.correctAnswer
      ? `התשובה הנכונה: ${question.correctAnswer}. `
      : "";
    ui.explanation.textContent = correction + question.explanation;
    ui.feedback.hidden = false;
    ui.score.textContent = String(state.score);
    ui.streak.textContent = String(state.streak);
    ui.next.textContent = nextButtonLabel();
    ui.next.hidden = false;
    renderStage();
  }

  function nextButtonLabel() {
    if (state.phase === "round" && state.roundIndex === ROUND_SIZE - 1) return "לקרב הבוס ←";
    if (state.phase === "boss" && state.bossIndex === BOSS_SIZE - 1) return "לסיכום הקרב ←";
    return "לשאלה הבאה ←";
  }

  function advanceQuestion() {
    if (!state.answered) return;
    if (state.phase === "round") {
      if (state.roundIndex < ROUND_SIZE - 1) {
        state.roundIndex += 1;
        presentQuestion();
      } else {
        startBoss();
      }
      return;
    }
    if (state.bossIndex < BOSS_SIZE - 1) {
      state.bossIndex += 1;
      presentQuestion();
    } else {
      showBossResult();
    }
  }

  function startBoss() {
    state.phase = "boss";
    state.bossQueue = buildBossRound();
    state.bossIndex = 0;
    state.bossCorrect = 0;
    setCaption("אתגר הבוס · טענות גדולות, בדיקה היסטורית");
    presentQuestion();
  }

  function showBossResult() {
    const won = state.bossCorrect >= BOSS_PASS;
    setScreen("boss-result");
    ui.bossResultBadge.textContent = won ? "ניצחון · קונפטי באולפן" : "העט נפל על הרצפה";
    ui.bossResultTitle.textContent = won
      ? "פרופ׳ גורף נאלץ לבדוק את המקורות"
      : "הטענה ניצחה בסיבוב הזה";
    ui.bossResultCopy.textContent = won
      ? "חיברתם בין הטענות לחומר הקורס. אפשר להמשיך לסבב הבא או לעצור כאן."
      : "לא נורא: עוברים על ההסברים, הטוש קם, ואפשר להמשיך לסבב נוסף.";
    ui.bossScore.textContent = `${state.bossCorrect}/${BOSS_SIZE}`;
    setCaption(won ? "הבוס הובס · ממשיכים ללמוד" : "הטוש קם · ממשיכים ללמוד");
    if (won) {
      SFX.milestone();
      burstConfetti();
    } else {
      SFX.wrong();
      setMarkerMood("fallen");
      renderStage();
    }
  }

  function finishSession() {
    setScreen("summary");
    ui.summaryScore.textContent = String(state.score);
    ui.summaryCorrect.textContent = String(state.totalCorrect);
    ui.summaryStreak.textContent = String(state.bestStreak);
    ui.summaryCopy.textContent = `השלמתם ${state.roundNumber} סבב${state.roundNumber > 1 ? "ים" : ""} ועניתם על ${state.totalAnswered} שאלות ואתגרי בוס. אין ציון נכשל — יש עוד מקום לתרגל.`;
    setCaption("תודה ששיחקתם · הטוש מחכה לסיבוב הבא");
  }

  function speak(text) {
    if (!state.speechEnabled || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "he-IL";
    utterance.rate = 0.92;
    const hebrewVoice = window.speechSynthesis.getVoices().find((voice) => voice.lang.toLowerCase().startsWith("he"));
    if (hebrewVoice) utterance.voice = hebrewVoice;
    window.speechSynthesis.speak(utterance);
  }

  function setSpeechEnabled(enabled) {
    state.speechEnabled = enabled;
    ui.voiceToggle.setAttribute("aria-pressed", String(enabled));
    ui.voiceToggle.textContent = enabled ? "🔊 הקראה פועלת" : "🔊 הקראה כבויה";
    if (enabled && state.currentQuestion) speak(state.currentQuestion.prompt);
    if (!enabled && "speechSynthesis" in window) window.speechSynthesis.cancel();
  }

  function setMarkerMood(mood) {
    stageMood = mood;
    if (mood === "fallen") markerRecoverAt = performance.now() + 780;
    if (ui.fallbackMarker) {
      ui.fallbackMarker.classList.toggle("is-fallen", mood === "fallen");
    }
    if (mood === "happy") markerJump = 1;
    if (state.reducedMotion && marker) {
      marker.rotation.z = mood === "fallen" ? 1.32 : 0;
      marker.position.y = mood === "fallen" ? .19 : .02;
    }
  }

  let renderer = null;
  let scene = null;
  let camera = null;
  let marker = null;
  let bossProp = null;
  let stageMood = "idle";
  let markerJump = 0;
  let markerRecoverAt = 0;
  let lastFrameTime = 0;
  let stageFrame = 0;
  let dustPoints = null;
  let cameraTargetZ = 10.4;
  let confettiFrame = 0;

  function createGlowTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D context is unavailable for light halos.");
    const gradient = context.createRadialGradient(32, 32, 2, 32, 32, 32);
    gradient.addColorStop(0, "rgba(255,244,204,.9)");
    gradient.addColorStop(.24, "rgba(255,222,158,.45)");
    gradient.addColorStop(1, "rgba(255,222,158,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(canvas);
  }

  function addBulb(targetScene, x, color) {
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(.12, 16, 12),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2.2, roughness: .2 })
    );
    bulb.position.set(x, 4.05, -.6);
    targetScene.add(bulb);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: createGlowTexture(),
      color,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: .46
    }));
    halo.position.copy(bulb.position);
    halo.scale.set(1.35, 1.35, 1);
    targetScene.add(halo);
  }

  function createMarker() {
    const group = new THREE.Group();
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(.19, .23, 1.72, 28, 1),
      new THREE.MeshStandardMaterial({ color: 0xe9a184, roughness: .18, metalness: .12 })
    );
    barrel.position.y = 1.16;
    barrel.castShadow = true;
    group.add(barrel);

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(.205, .205, .31, 28),
      new THREE.MeshStandardMaterial({ color: 0x73917d, roughness: .22, metalness: .2 })
    );
    cap.position.y = 2.15;
    cap.castShadow = true;
    group.add(cap);

    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(.19, .42, 28),
      new THREE.MeshStandardMaterial({ color: 0x454947, roughness: .52, metalness: .32 })
    );
    tip.rotation.x = Math.PI;
    tip.position.y = .09;
    tip.castShadow = true;
    group.add(tip);

    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(.235, .235, .1, 28),
      new THREE.MeshStandardMaterial({ color: 0xb9c2b9, roughness: .26, metalness: .72 })
    );
    band.position.y = .43;
    group.add(band);

    const faceMaterial = new THREE.MeshStandardMaterial({ color: 0x383c38, roughness: .34 });
    [-.07, .07].forEach((x) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(.027, 10, 8), faceMaterial);
      eye.position.set(x, 1.2, .19);
      group.add(eye);
    });
    const smileCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-.055, 1.08, .196),
      new THREE.Vector3(0, 1.045, .211),
      new THREE.Vector3(.055, 1.08, .196)
    ]);
    const smile = new THREE.Mesh(
      new THREE.TubeGeometry(smileCurve, 8, .009, 5, false),
      faceMaterial
    );
    group.add(smile);
    return group;
  }

  function createBossProp() {
    const group = new THREE.Group();
    const coverMaterial = new THREE.MeshStandardMaterial({ color: 0x748c7b, roughness: .34, metalness: .08 });
    const pageMaterial = new THREE.MeshStandardMaterial({ color: 0xf2e5c7, roughness: .74 });
    const cover = new THREE.Mesh(new THREE.BoxGeometry(.92, 1.24, .24), coverMaterial);
    cover.position.y = .77;
    cover.castShadow = true;
    group.add(cover);
    const pages = new THREE.Mesh(new THREE.BoxGeometry(.82, 1.1, .12), pageMaterial);
    pages.position.set(0, .77, .135);
    group.add(pages);
    const spine = new THREE.Mesh(
      new THREE.BoxGeometry(.11, 1.22, .26),
      new THREE.MeshStandardMaterial({ color: 0xc07b63, roughness: .3, metalness: .12 })
    );
    spine.position.set(-.42, .77, .02);
    group.add(spine);

    const faceMaterial = new THREE.MeshStandardMaterial({ color: 0x3e4942, roughness: .42, metalness: .12 });
    [-.14, .14].forEach((x) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(.035, 10, 8), faceMaterial);
      eye.position.set(x, .92, .21);
      group.add(eye);
      const lens = new THREE.Mesh(
        new THREE.TorusGeometry(.085, .012, 6, 18),
        new THREE.MeshStandardMaterial({ color: 0xb9a36f, roughness: .23, metalness: .78 })
      );
      lens.position.set(x, .92, .2);
      group.add(lens);
    });
    const mouthCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-.06, .62, .207),
      new THREE.Vector3(0, .6, .218),
      new THREE.Vector3(.06, .62, .207)
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(mouthCurve, 8, .009, 5, false), faceMaterial));
    group.position.set(2.25, 0, .1);
    group.visible = false;
    return group;
  }

  function initThreeScene() {
    try {
      const width = ui.stage.clientWidth;
      const height = ui.stage.clientHeight;
      renderer = new THREE.WebGLRenderer({
        canvas: ui.stage,
        alpha: true,
        antialias: window.innerWidth > 680,
        powerPreference: "low-power"
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 680 ? 1.35 : 1.75));
      renderer.setSize(width, height, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.13;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      scene = new THREE.Scene();
      scene.fog = new THREE.Fog(0xdce9e3, 10, 24);
      camera = new THREE.PerspectiveCamera(45, width / height, .1, 80);
      camera.position.set(0, 3.3, cameraTargetZ);
      camera.lookAt(0, 1.45, -.3);

      scene.add(new THREE.HemisphereLight(0xe9f3ea, 0x877e6d, 1.5));
      const key = new THREE.DirectionalLight(0xffe5bd, 3.1);
      key.position.set(-4, 7, 5);
      key.castShadow = true;
      key.shadow.mapSize.set(768, 768);
      key.shadow.camera.left = -6;
      key.shadow.camera.right = 6;
      key.shadow.camera.top = 7;
      key.shadow.camera.bottom = -2;
      key.shadow.bias = -.0004;
      scene.add(key);
      const fill = new THREE.DirectionalLight(0xc5e2e7, 1.45);
      fill.position.set(5, 3, 2);
      scene.add(fill);
      const rim = new THREE.PointLight(0xffdab0, 32, 14, 2);
      rim.position.set(0, 4.3, -3);
      scene.add(rim);

      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(30, 30),
        new THREE.MeshStandardMaterial({ color: 0xd7cdbb, roughness: .5, metalness: .08 })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -.025;
      floor.receiveShadow = true;
      scene.add(floor);

      const board = new THREE.Mesh(
        new THREE.PlaneGeometry(10, 3.4),
        new THREE.MeshStandardMaterial({ color: 0xf9f8ef, roughness: .14, metalness: .035 })
      );
      board.position.set(0, 2.38, -1.65);
      board.receiveShadow = true;
      scene.add(board);

      const boardFrame = new THREE.Mesh(
        new THREE.BoxGeometry(10.2, 3.58, .12),
        new THREE.MeshStandardMaterial({ color: 0xaab5a8, roughness: .33, metalness: .42 })
      );
      boardFrame.position.set(0, 2.38, -1.73);
      boardFrame.receiveShadow = true;
      scene.add(boardFrame);
      board.position.z = -1.655;

      const buttonMaterial = new THREE.MeshStandardMaterial({ color: 0xf0c66f, roughness: .24, metalness: .38 });
      [-4.25, 4.25].forEach((x) => {
        const button = new THREE.Mesh(new THREE.SphereGeometry(.13, 16, 12), buttonMaterial);
        button.position.set(x, 2.35, -.99);
        button.castShadow = true;
        scene.add(button);
      });

      const shadowCanvas = document.createElement("canvas");
      shadowCanvas.width = 128;
      shadowCanvas.height = 64;
      const shadowContext = shadowCanvas.getContext("2d");
      if (!shadowContext) throw new Error("Canvas 2D context is unavailable for the contact shadow.");
      const shadowGradient = shadowContext.createRadialGradient(64, 32, 4, 64, 32, 62);
      shadowGradient.addColorStop(0, "rgba(36,43,38,.32)");
      shadowGradient.addColorStop(1, "rgba(36,43,38,0)");
      shadowContext.fillStyle = shadowGradient;
      shadowContext.fillRect(0, 0, 128, 64);
      const contactShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(1.55, .72),
        new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false })
      );
      contactShadow.rotation.x = -Math.PI / 2;
      contactShadow.position.set(0, .012, .1);
      scene.add(contactShadow);

      marker = createMarker();
      scene.add(marker);
      bossProp = createBossProp();
      scene.add(bossProp);

      const audienceGeometry = new THREE.SphereGeometry(.07, 8, 6);
      const audienceMaterial = new THREE.MeshStandardMaterial({ color: 0xb5c6b5, roughness: .42, metalness: .08 });
      const audience = new THREE.InstancedMesh(audienceGeometry, audienceMaterial, 18);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < 18; i++) {
        const x = -4.7 + (i % 9) * 1.18;
        const row = Math.floor(i / 9);
        dummy.position.set(x, .12 + (i % 3) * .035, -2.35 - row * .42);
        dummy.scale.setScalar(.78 + (i % 4) * .08);
        dummy.updateMatrix();
        audience.setMatrixAt(i, dummy.matrix);
      }
      audience.instanceMatrix.needsUpdate = true;
      scene.add(audience);

      const dustGeometry = new THREE.BufferGeometry();
      const dustPositions = new Float32Array(24 * 3);
      for (let i = 0; i < 24; i++) {
        dustPositions[i * 3] = (Math.random() - .5) * 8;
        dustPositions[i * 3 + 1] = Math.random() * 3.2;
        dustPositions[i * 3 + 2] = .2 + Math.random() * 2.8;
      }
      dustGeometry.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
      dustPoints = new THREE.Points(
        dustGeometry,
        new THREE.PointsMaterial({ color: 0xfff1d0, size: .035, transparent: true, opacity: .45, sizeAttenuation: true })
      );
      scene.add(dustPoints);

      addBulb(scene, -3.4, 0xffd88f);
      addBulb(scene, 3.4, 0xc6e8ed);
      ui.stageFallback.hidden = true;
      if (!state.reducedMotion) {
        stageFrame = requestAnimationFrame(animateStage);
      } else {
        renderStage();
      }
    } catch (error) {
      ui.stage.hidden = true;
      ui.stageFallback.hidden = false;
      const message = document.createElement("span");
      message.className = "stage-error";
      message.setAttribute("role", "note");
      message.textContent = "התלת־ממד לא זמין במכשיר הזה; המשחק ממשיך במצב קל.";
      $("stage-shell").appendChild(message);
      console.error("Three.js stage could not initialize:", error);
    }
  }

  function animateStage(timestamp) {
    if (!renderer || !scene || !camera) return;
    stageFrame = requestAnimationFrame(animateStage);
    if (document.hidden) {
      lastFrameTime = timestamp;
      return;
    }
    const delta = Math.min((timestamp - (lastFrameTime || timestamp)) / 1000, .05);
    lastFrameTime = timestamp;
    if (marker) {
      if (stageMood === "fallen" && timestamp >= markerRecoverAt) stageMood = "idle";
      const fallTarget = stageMood === "fallen" ? 1.32 : 0;
      marker.rotation.z = THREE.MathUtils.damp(marker.rotation.z, fallTarget, stageMood === "fallen" ? 10 : 4.5, delta);
      const yTarget = stageMood === "fallen" ? .19 : .02 + (stageMood === "happy" ? markerJump * .24 : 0);
      marker.position.y = THREE.MathUtils.damp(marker.position.y, yTarget, stageMood === "fallen" ? 11 : 4, delta);
      marker.rotation.y = Math.sin(timestamp * .0008) * .035;
      if (stageMood === "happy" && marker.position.y > .18) markerJump *= .9;
    }
    if (bossProp) {
      bossProp.visible = state.phase === "boss";
      if (bossProp.visible) bossProp.position.y = .06 + Math.sin(timestamp * .0012) * .045;
    }
    cameraTargetZ = state.phase === "boss" ? 9.2 : 10.4;
    camera.position.z = THREE.MathUtils.damp(camera.position.z, cameraTargetZ, 1.8, delta);
    camera.lookAt(0, 1.45, -.3);
    if (dustPoints) dustPoints.rotation.y += delta * .018;
    renderer.render(scene, camera);
  }

  function renderStage() {
    if (bossProp) bossProp.visible = state.phase === "boss";
    if (renderer && scene && camera) renderer.render(scene, camera);
  }

  function resizeStage() {
    if (!renderer || !camera) return;
    const width = ui.stage.clientWidth;
    const height = ui.stage.clientHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 680 ? 1.35 : 1.75));
    renderer.setSize(width, height, false);
    renderStage();
  }

  function burstConfetti() {
    const canvas = ui.confetti;
    const context = canvas.getContext("2d");
    if (!context) return;
    if (confettiFrame) cancelAnimationFrame(confettiFrame);
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.floor(window.innerWidth * ratio);
    canvas.height = Math.floor(window.innerHeight * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const colors = ["#e6a180", "#f0c66f", "#91b29d", "#b8d7dc", "#fff4d8"];
    const bits = Array.from({ length: 92 }, () => ({
      x: window.innerWidth * (.2 + Math.random() * .6),
      y: -20 - Math.random() * window.innerHeight * .35,
      vx: (Math.random() - .5) * 3,
      vy: 2 + Math.random() * 3,
      size: 4 + Math.random() * 6,
      spin: Math.random() * 6,
      color: colors[Math.floor(Math.random() * colors.length)]
    }));
    let frames = 150;
    const draw = () => {
      context.clearRect(0, 0, window.innerWidth, window.innerHeight);
      bits.forEach((bit) => {
        bit.x += bit.vx;
        bit.y += bit.vy;
        bit.spin += .08;
        context.save();
        context.translate(bit.x, bit.y);
        context.rotate(bit.spin);
        context.fillStyle = bit.color;
        context.fillRect(-bit.size / 2, -bit.size / 2, bit.size, bit.size * .62);
        context.restore();
      });
      frames -= 1;
      if (frames > 0) confettiFrame = requestAnimationFrame(draw);
      else {
        context.clearRect(0, 0, window.innerWidth, window.innerHeight);
        confettiFrame = 0;
      }
    };
    draw();
  }

  function wireEvents() {
    ui.start.addEventListener("click", () => {
      SFX.unlock();
      startGame();
    });
    ui.next.addEventListener("click", advanceQuestion);
    ui.continueRound.addEventListener("click", () => {
      state.roundNumber += 1;
      startRound();
    });
    ui.finishSession.addEventListener("click", finishSession);
    ui.restart.addEventListener("click", startGame);
    ui.voiceToggle.addEventListener("click", () => setSpeechEnabled(!state.speechEnabled));
    ui.soundToggle.addEventListener("click", () => {
      const muted = SFX.toggleMute();
      ui.soundToggle.setAttribute("aria-pressed", String(muted));
      ui.soundToggle.setAttribute("aria-label", muted ? "הפעלת צלילים" : "השתקת צלילים");
      ui.soundToggle.textContent = muted ? "♫̸" : "♫";
    });
    window.addEventListener("resize", resizeStage, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && !state.reducedMotion && !stageFrame) {
        lastFrameTime = 0;
        stageFrame = requestAnimationFrame(animateStage);
      }
    });
  }

  window.quizDiagnostics = () => ({
    bankSizes: {
      A: roundBanks.A.length,
      B: roundBanks.B.length,
      bossA: bossBanks.A.length,
      bossB: bossBanks.B.length
    },
    lastRound: state.diagnostics.lastRound,
    lastBoss: state.diagnostics.lastBoss
  });

  wireEvents();
  if (!("speechSynthesis" in window)) {
    ui.voiceToggle.disabled = true;
    ui.voiceToggle.textContent = "הקראה לא זמינה";
  }
  initThreeScene();
})();
