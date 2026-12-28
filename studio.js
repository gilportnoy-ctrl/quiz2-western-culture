(() => {
  "use strict";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const answerLetters = ["א׳", "ב׳", "ג׳", "ד׳"];
  const topicLabels = {
    mesopotamia: "מסופוטמיה · חוקים וממלכות",
    aegean: "העולם האגאי · הומרוס וטרויה",
    annales: "האנאל וברודל · מבני עומק",
    cinema: "קולנוע · שלמה זנד",
    west: "המערב · טענות גדולות",
    general: "תרבות המערב · שאלה חדשה"
  };
  const topicIcons = {
    mesopotamia: "𒀭",
    aegean: "🏺",
    annales: "🌊",
    cinema: "🎞️",
    west: "🌍",
    general: "✦"
  };
  let audioContext;
  let voiceMuted = false;
  let typingToken = 0;
  let currentQuestion = "";

  function setSvg(container, suffix) {
    const ledId = `led-${suffix}`;
    container.classList.add("studio-set");
    container.innerHTML = `
      <svg class="studio-svg" viewBox="0 0 1000 560" preserveAspectRatio="xMidYMid meet" role="img" aria-label="אולפן שעשועון צבעוני, עם איש-טוש ופרופסור חביב">
        <defs>
          <linearGradient id="wall-${suffix}" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stop-color="#111747"/><stop offset=".5" stop-color="#20215f"/><stop offset="1" stop-color="#102b68"/>
          </linearGradient>
          <linearGradient id="floor-${suffix}" x1="0" x2="0" y1="0" y2="1">
            <stop stop-color="#393b91"/><stop offset="1" stop-color="#10183f"/>
          </linearGradient>
          <linearGradient id="screen-${suffix}" x1="0" x2="1">
            <stop stop-color="#282f91"/><stop offset=".5" stop-color="#343585"/><stop offset="1" stop-color="#20276c"/>
          </linearGradient>
          <linearGradient id="gold-${suffix}" x1="0" x2="1" y1="0" y2="1">
            <stop stop-color="#fff1a7"/><stop offset=".52" stop-color="#f8c64b"/><stop offset="1" stop-color="#d98e34"/>
          </linearGradient>
          <linearGradient id="marker-${suffix}" x1="0" x2="1">
            <stop stop-color="#e4e9e9"/><stop offset=".28" stop-color="#fff"/><stop offset=".72" stop-color="#fffdf4"/><stop offset="1" stop-color="#c5d5d8"/>
          </linearGradient>
          <linearGradient id="tweed-${suffix}" x1="0" x2="1" y1="0" y2="1">
            <stop stop-color="#9a7151"/><stop offset="1" stop-color="#654b3f"/>
          </linearGradient>
          <radialGradient id="glow-${suffix}">
            <stop stop-color="#d8d1ff" stop-opacity=".78"/><stop offset="1" stop-color="#948cff" stop-opacity="0"/>
          </radialGradient>
          <filter id="soft-${suffix}" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="10"/>
          </filter>
          <pattern id="${ledId}" width="14" height="22" patternUnits="userSpaceOnUse">
            <rect x="3" y="2" width="8" height="14" rx="4" fill="#d9fff2" opacity=".92"/>
          </pattern>
        </defs>
        <rect width="1000" height="560" fill="url(#wall-${suffix})"/>
        <ellipse cx="500" cy="90" rx="420" ry="180" fill="url(#glow-${suffix})" opacity=".32"/>
        <g class="stage-lights" opacity=".55">
          <path d="M92 0h110L430 370H250z" fill="#9388ff" opacity=".23"/>
          <path d="M908 0H798L570 370h180z" fill="#ffd978" opacity=".23"/>
          <circle cx="142" cy="16" r="95" fill="#7978ff" filter="url(#soft-${suffix})"/>
          <circle cx="858" cy="16" r="95" fill="#ffc65b" filter="url(#soft-${suffix})"/>
        </g>
        <g aria-hidden="true">
          <rect x="24" y="48" width="26" height="270" rx="13" fill="#075a83" opacity=".6"/>
          <rect x="30" y="60" width="14" height="242" rx="7" fill="url(#${ledId})"/>
          <rect x="950" y="48" width="26" height="270" rx="13" fill="#075a83" opacity=".6"/>
          <rect x="956" y="60" width="14" height="242" rx="7" fill="url(#${ledId})"/>
          <circle cx="500" cy="34" r="8" fill="#fff3ba"/>
          <circle cx="468" cy="38" r="4" fill="#ff927d"/>
          <circle cx="532" cy="38" r="4" fill="#a7f0d7"/>
        </g>
        <g class="studio-back-screen">
          <rect x="230" y="54" width="540" height="246" rx="34" fill="#075d82" opacity=".45"/>
          <rect class="stage-screen" x="244" y="66" width="512" height="222" rx="28" fill="url(#screen-${suffix})" stroke="#fff9db" stroke-width="8"/>
          <rect x="258" y="80" width="484" height="194" rx="22" fill="none" stroke="#f4c754" stroke-width="3" opacity=".8"/>
          <circle class="stage-screen-glow" cx="500" cy="176" r="106" fill="url(#glow-${suffix})"/>
          <g class="screen-icon" transform="translate(500 156)">
            <path d="M-39-22h78v57h-78z" rx="9" fill="#1682a4" stroke="#f3bd4d" stroke-width="5"/>
            <path d="M-18-22v-12h36v12M-12 35v15M12 35v15M-24 50h48" fill="none" stroke="#d39a3c" stroke-width="6" stroke-linecap="round"/>
            <circle cx="-16" cy="0" r="5" fill="#fff4c4"/><circle cx="0" cy="-7" r="5" fill="#ff8875"/><circle cx="16" cy="0" r="5" fill="#9ce7c7"/>
            <text class="topic-symbol" x="0" y="13" text-anchor="middle" font-size="24">✦</text>
          </g>
          <text class="screen-title" x="500" y="250" text-anchor="middle" direction="rtl">העט שנפל</text>
        </g>
        <g class="audience" opacity=".92">
          <path d="M80 352q34-70 92-10t94 0 95 4 97-5 96 4 95-5 96 3 95-5 84 8v101H80z" fill="#075a81" opacity=".55"/>
          <g fill="#174c69">
            <circle cx="130" cy="380" r="19"/><circle cx="190" cy="366" r="20"/><circle cx="254" cy="382" r="18"/><circle cx="316" cy="370" r="21"/>
            <circle cx="380" cy="384" r="19"/><circle cx="442" cy="369" r="19"/><circle cx="506" cy="382" r="20"/><circle cx="570" cy="368" r="19"/>
            <circle cx="635" cy="383" r="21"/><circle cx="700" cy="369" r="19"/><circle cx="764" cy="382" r="20"/><circle cx="830" cy="368" r="19"/><circle cx="892" cy="384" r="20"/>
          </g>
          <g class="audience-arm" fill="none" stroke="#ffe1a0" stroke-width="8" stroke-linecap="round">
            <path d="M160 406l-10-28M350 400l12-30M540 409l-5-32M735 400l13-30M870 405l-7-28"/>
          </g>
          <g fill="#fff0bd" opacity=".92">
            <path d="M106 335l5 13 14 1-11 9 4 13-12-8-12 8 4-13-11-9 14-1z"/>
            <path d="M875 325l4 10 11 1-9 7 3 11-9-6-9 6 3-11-9-7 11-1z"/>
          </g>
        </g>
        <path d="M0 400Q500 340 1000 400v160H0z" fill="url(#floor-${suffix})"/>
        <ellipse cx="350" cy="466" rx="145" ry="26" fill="#eaffd9" opacity=".21"/>
        <ellipse cx="680" cy="466" rx="145" ry="26" fill="#fff5bf" opacity=".22"/>
        <path d="M0 422Q500 366 1000 422" fill="none" stroke="#a8fff0" stroke-width="4" opacity=".42"/>
        <path d="M0 484Q500 430 1000 484" fill="none" stroke="#d1fff0" stroke-width="2" opacity=".2"/>
        <g id="carr-character-${suffix}" class="carr-body" transform="translate(690 150)">
          <ellipse cx="0" cy="292" rx="66" ry="16" fill="#064e73" opacity=".25"/>
          <path d="M-31 225l-26 55q-5 14 9 18l15 3 29-59zM24 229l15 58q4 14 18 10l15-3-18-68z" fill="#4a5260" stroke="#273d55" stroke-width="4"/>
          <path d="M-60 292q7-15 26-11l19 8-2 12h-42q-10-2-1-9M34 290l21-10q18-4 22 12l-2 8H38z" fill="#22364d"/>
          <path d="M-63 95q-5-14 8-22l35-17h43l37 18q10 6 7 20l-7 124q-34 34-118 1z" fill="url(#tweed-${suffix})" stroke="#533e35" stroke-width="5"/>
          <path d="M-21 59l21 24 20-24 14 14-18 83H-18L-35 74z" fill="#fff5df" stroke="#e4d8c0" stroke-width="3"/>
          <path d="M0 82l11 26-11 47-11-47z" fill="#cf6255"/>
          <path d="M-51 108q-22 4-35 24l-12 42q-3 14 11 17t19-11l20-42M53 106q21 6 34 26l9 42q2 15-12 17t-18-12l-19-40" fill="none" stroke="#8d694f" stroke-width="17" stroke-linecap="round"/>
          <circle cx="-86" cy="186" r="13" fill="#f3c9a8"/><circle cx="84" cy="186" r="13" fill="#f3c9a8"/>
          <path d="M-48 54q-9-28 4-49 14-22 44-21 38 1 50 31 8 20-1 48l-8 9H-38z" fill="#e4c09a" stroke="#5b4b42" stroke-width="4"/>
          <path d="M-47 23q-8-38 25-53 40-15 67 11l10 24q-20-10-32-26-12 18-68 25z" fill="#d9d6cb" stroke="#626b70" stroke-width="4"/>
          <path d="M-31 24q-16-5-23 6v15h26M31 24q16-5 23 6v15H32" fill="#fff8e9" stroke="#485f6c" stroke-width="5"/>
          <circle cx="-17" cy="36" r="4.5" fill="#203d50" class="character-blink"/><circle cx="17" cy="36" r="4.5" fill="#203d50" class="character-blink"/>
          <path d="M-8 62q8 7 16 0" fill="none" stroke="#9e5149" stroke-width="4" stroke-linecap="round" class="character-mouth"/>
          <circle cx="-38" cy="51" r="7" fill="#e89d85" opacity=".6"/><circle cx="38" cy="51" r="7" fill="#e89d85" opacity=".6"/>
          <g transform="translate(42 201) rotate(-8)">
            <path d="M-26 4q0-9 9-9h35q9 0 9 9v49h-53z" fill="#4d806a" stroke="#f4d276" stroke-width="4"/>
            <path d="M-20 8h40v39h-40z" fill="#fff4d4"/>
            <path d="M0 8v39" stroke="#d6b870" stroke-width="2"/>
          </g>
        </g>
        <g id="marker-character-${suffix}" class="marker-body" transform="translate(320 167)">
          <ellipse cx="0" cy="278" rx="59" ry="14" fill="#064e73" opacity=".28"/>
          <path d="M-23 217l-18 55q-5 16 9 20l13 3 23-63zM22 219l13 57q3 15 18 12l13-3-15-69z" fill="#f1faf7" stroke="#1b6172" stroke-width="4"/>
          <path d="M-37 287q8-11 24-7l19 8-3 11h-39q-10-2-1-12M32 289l20-11q17-4 21 11l-2 9H34z" fill="#183c52"/>
          <path d="M-51 96q-4-10 5-18l23-16h47l24 17q8 6 5 17l-8 119q-39 24-88 0z" fill="url(#marker-${suffix})" stroke="#7ea2ab" stroke-width="4"/>
          <path d="M-50 197q50 21 100 0v16q-50 23-100 0z" fill="#f2bc4c" stroke="#c68e34" stroke-width="3"/>
          <path d="M-48 85q-2-26 7-44h82q11 18 7 44z" fill="#f3faf6" stroke="#8faeb3" stroke-width="4"/>
          <path d="M-41 38q0-24 17-28h49q17 4 17 28z" fill="#24a89e" stroke="#087e84" stroke-width="4"/>
          <path d="M43 40q20-10 20 9v46h-11V57h-9" fill="#e8b94f" stroke="#9b722d" stroke-width="3"/>
          <path d="M-19 107q-5-17-20-14M19 107q5-17 20-14" fill="none" stroke="#30455b" stroke-width="7" stroke-linecap="round"/>
          <ellipse cx="-18" cy="126" rx="7" ry="9" fill="#174054" class="character-blink"/><ellipse cx="18" cy="126" rx="7" ry="9" fill="#174054" class="character-blink"/>
          <path d="M-9 149q9 12 18 0" fill="none" stroke="#c95f50" stroke-width="4" stroke-linecap="round" class="character-mouth"/>
          <ellipse cx="-33" cy="145" rx="9" ry="5" fill="#f3a292" opacity=".75"/><ellipse cx="33" cy="145" rx="9" ry="5" fill="#f3a292" opacity=".75"/>
          <path d="M-56 105q-24 5-34 29l-7 34q-3 13 9 17t17-9l16-34M55 105q24 5 34 28l7 34q3 13-9 17t-17-9l-16-34" fill="none" stroke="#f5fbf7" stroke-width="16" stroke-linecap="round"/>
          <circle cx="-94" cy="184" r="12" fill="#f3c9a8"/><circle cx="94" cy="184" r="12" fill="#f3c9a8"/>
          <path d="M-16 165l16 21 16-21-6 44H-10z" fill="#ff806b" stroke="#b94f52" stroke-width="3"/>
          <circle cx="0" cy="193" r="7" fill="#ffe08a" stroke="#bc8136" stroke-width="2"/>
        </g>
        <g class="studio-desks">
          <path d="M94 394l265-33 42 21-244 48-63-14z" fill="url(#gold-${suffix})" stroke="#fff0a7" stroke-width="5"/>
          <path d="M104 417l50 6-7 64-43-4zM335 382l44-8 4 83-42 9z" fill="#166e8d" stroke="#f5cb64" stroke-width="5"/>
          <path d="M607 382l46-22 250 35-5 19-249 35z" fill="url(#gold-${suffix})" stroke="#fff0a7" stroke-width="5"/>
          <path d="M625 393l44 5-5 68-43-7zM843 407l43-8 3 78-42-5z" fill="#166e8d" stroke="#f5cb64" stroke-width="5"/>
          <rect x="200" y="392" width="92" height="9" rx="4" fill="#d8f6e8" opacity=".8"/>
          <rect x="725" y="391" width="82" height="9" rx="4" fill="#d8f6e8" opacity=".8"/>
          <circle cx="322" cy="395" r="6" fill="#ff806b"/><circle cx="678" cy="397" r="6" fill="#ff806b"/>
          <path d="M224 432l76-15M730 419l66 10" stroke="#fff5c5" stroke-width="3" opacity=".65"/>
        </g>
        <g class="stage-sparkles" fill="#fff4bd">
          <path d="M116 132l5 12 12 5-12 4-5 12-4-12-12-4 12-5z"/>
          <path d="M891 119l4 10 10 4-10 4-4 10-4-10-10-4 10-4z"/>
          <circle cx="120" cy="256" r="4"/><circle cx="882" cy="247" r="4"/>
        </g>
      </svg>`;
  }

  function getAudioContext() {
    if (voiceMuted) return null;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    if (!audioContext) audioContext = new AudioContext();
    if (audioContext.state === "suspended") audioContext.resume().catch(() => {});
    return audioContext;
  }

  function soundLetter(letter, speaker, at) {
    const context = getAudioContext();
    if (!context || !/[\u0590-\u05ff]/u.test(letter)) return;
    const settings = speaker === "marker"
      ? { base: 390, span: 300, type: "triangle", gain: 0.018 }
      : { base: 235, span: 210, type: "sine", gain: 0.022 };
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    const frequency = settings.base + (letter.charCodeAt(0) % 17) * (settings.span / 17);
    oscillator.type = settings.type;
    oscillator.frequency.setValueAtTime(frequency, at);
    oscillator.frequency.exponentialRampToValueAtTime(frequency * 1.08, at + .055);
    envelope.gain.setValueAtTime(.0001, at);
    envelope.gain.exponentialRampToValueAtTime(settings.gain, at + .012);
    envelope.gain.exponentialRampToValueAtTime(.0001, at + .072);
    oscillator.connect(envelope);
    envelope.connect(context.destination);
    oscillator.start(at);
    oscillator.stop(at + .08);
  }

  function speakWord(word, speaker) {
    if (voiceMuted) return;
    const context = getAudioContext();
    if (!context) return;
    const letters = Array.from(word).filter((letter) => /[\u0590-\u05ff]/u.test(letter));
    letters.forEach((letter, index) => soundLetter(letter, speaker, context.currentTime + index * .068));
  }

  function sleep(ms) {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  async function typeSpeech(text, speaker = "carr") {
    const output = document.getElementById("questionText");
    if (!output) return;
    const token = ++typingToken;
    currentQuestion = text;
    output.textContent = "";
    const words = text.match(/\s+|[^\s]+/gu) || [];
    for (const piece of words) {
      if (token !== typingToken) return;
      output.textContent += piece;
      if (!/^\s+$/u.test(piece) && /[\u0590-\u05ff]/u.test(piece)) {
        speakWord(piece, speaker);
        await sleep(Math.min(240, 40 + Array.from(piece).length * 16));
        if (/[.!?׃؟]$/u.test(piece)) await sleep(220);
      } else if (/[.!?׃؟]$/u.test(piece)) {
        await sleep(260);
      } else {
        await sleep(18);
      }
    }
  }

  function pickTopic(text) {
    if (/חמורבי|מסופוטמ|אכד|סרגון|שומר/u.test(text)) return "mesopotamia";
    if (/אגאי|מיקנה|טרויה|הומר|איליאד|קיקלאד/u.test(text)) return "aegean";
    if (/אנאל|ברודל|בריידל|Braudel/u.test(text)) return "annales";
    if (/זנד|קולנוע|סרט/u.test(text)) return "cinema";
    if (/המערב|הררי|לנדס|פוקויאמה|דיימונד/u.test(text)) return "west";
    return "general";
  }

  function setStageTopic(topic, message) {
    document.querySelectorAll(".studio-svg").forEach((svg) => {
      svg.dataset.topic = topic;
      const title = svg.querySelector(".screen-title");
      if (title) title.textContent = topicLabels[topic] || topicLabels.general;
      const icon = svg.querySelector(".screen-icon");
      if (icon) icon.setAttribute("data-topic", topic);
      const symbol = svg.querySelector(".topic-symbol");
      if (symbol) symbol.textContent = topicIcons[topic] || topicIcons.general;
      if (message) svg.dataset.message = message;
    });
  }

  function setTalking(speaker, talking) {
    document.querySelectorAll(".studio-svg").forEach((svg) => {
      const figure = svg.querySelector(speaker === "marker" ? ".marker-body" : ".carr-body");
      if (figure) figure.classList.toggle("talking", talking);
    });
  }

  function setStageState(state, boss = false) {
    document.querySelectorAll(".studio-set").forEach((stage) => {
      stage.dataset.state = state;
      stage.classList.toggle("is-boss", boss);
      const svg = stage.querySelector(".studio-svg");
      if (svg) {
        svg.dataset.state = state;
        svg.classList.toggle("is-boss", boss);
      }
      const character = stage.querySelector(".marker-body");
      if (character) {
        character.classList.remove("falling", "jumping");
        if (state === "wrong") character.classList.add("falling");
        if (state === "correct") character.classList.add("jumping");
      }
    });
  }

  function addConfetti() {
    if (reduceMotion) return;
    document.querySelectorAll(".studio-svg").forEach((svg) => {
      const ns = "http://www.w3.org/2000/svg";
      for (let i = 0; i < 22; i += 1) {
        const piece = document.createElementNS(ns, "rect");
        piece.setAttribute("class", "confetti-piece");
        piece.setAttribute("x", String(210 + Math.random() * 580));
        piece.setAttribute("y", String(130 + Math.random() * 85));
        piece.setAttribute("width", "9");
        piece.setAttribute("height", "13");
        piece.setAttribute("rx", "2");
        piece.setAttribute("fill", ["#ffd166", "#ff806b", "#9ee9cf", "#fff4bf", "#b99be8"][i % 5]);
        piece.style.animationDelay = `${Math.random() * .28}s`;
        svg.appendChild(piece);
        window.setTimeout(() => piece.remove(), 2100);
      }
    });
  }

  function bindAnswerLabels() {
    document.querySelectorAll("#answersContainer .choice-card").forEach((button, index) => {
      button.dataset.answerLabel = answerLetters[index] || "";
    });
  }

  document.querySelectorAll("#battleLobby, #battle").forEach((container, index) => {
    setSvg(container, index ? "game" : "lobby");
  });

  window.addEventListener("quiz-question", (event) => {
    const detail = event.detail || {};
    const source = document.getElementById("qSourceTag");
    if (source) source.hidden = true;
    const name = document.querySelector(".speaker-name");
    if (name) name.textContent = "א.ה. קאר";
    setStageTopic(pickTopic(detail.text || ""), detail.text || "");
    setStageState("idle", Boolean(detail.isBoss));
    setTalking("carr", true);
    typeSpeech(detail.text || "", "carr").finally(() => setTalking("carr", false));
    if (window.innerWidth <= 700) {
      const gameScreen = document.getElementById("screen-game");
      if (gameScreen) gameScreen.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    }
  });

  window.addEventListener("quiz-answer", (event) => {
    const detail = event.detail || {};
    typingToken += 1;
    const output = document.getElementById("questionText");
    if (output) output.textContent = currentQuestion;
    const source = document.getElementById("qSourceTag");
    if (source && detail.source) {
      source.textContent = detail.source === "A" ? "בוחן א׳" : "בוחן ב׳";
      source.hidden = false;
    }
    const name = document.querySelector(".speaker-name");
    if (name) name.textContent = "הטוש";
    setTalking("marker", true);
    window.setTimeout(() => setTalking("marker", false), 600);
  });

  document.addEventListener("click", (event) => {
    const button = event.target.closest("#btnSkipSpeech");
    const bubble = event.target.closest(".open-question-block");
    if (button || (bubble && !event.target.closest("button"))) {
      typingToken += 1;
      const output = document.getElementById("questionText");
      if (output) output.textContent = currentQuestion;
      setTalking("carr", false);
    }
  });

  document.addEventListener("pointerover", (event) => {
    const button = event.target.closest(".choice-card:not(:disabled)");
    if (button && (!event.relatedTarget || !button.contains(event.relatedTarget))) playCue("select");
  });

  function playCue(kind) {
    if (window.SoundFX?.isMuted()) return;
    const context = window.AudioContext || window.webkitAudioContext;
    if (!context) return;
    const audio = getAudioContextForSfx(context);
    if (!audio) return;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    const start = audio.currentTime;
    oscillator.type = "sine";
    const startFrequency = kind === "lock" ? 740 : kind === "tick" ? 920 : 530;
    const endFrequency = kind === "lock" ? 980 : kind === "tick" ? 1080 : 650;
    oscillator.frequency.setValueAtTime(startFrequency, start);
    oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + .07);
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.exponentialRampToValueAtTime(kind === "tick" ? .012 : .035, start + .01);
    gain.gain.exponentialRampToValueAtTime(.0001, start + .095);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + .1);
  }

  function getAudioContextForSfx(AudioContext) {
    if (!audioContext) audioContext = new AudioContext();
    if (audioContext.state === "suspended") audioContext.resume().catch(() => {});
    return audioContext;
  }

  document.addEventListener("click", (event) => {
    if (event.target.closest("#btnVoice")) {
      voiceMuted = !voiceMuted;
      const button = document.getElementById("btnVoice");
      button.setAttribute("aria-pressed", String(voiceMuted));
      button.setAttribute("aria-label", voiceMuted ? "הפעלת קול הדמויות" : "כיבוי קול הדמויות");
      button.textContent = voiceMuted ? "🔇" : "🗣️";
    }
    if (event.target.closest("#btnTimerMode")) {
      const button = document.getElementById("btnTimerMode");
      const enabled = button.getAttribute("aria-pressed") !== "true";
      button.setAttribute("aria-pressed", String(enabled));
      button.textContent = enabled ? "טיימר · 16 שניות" : "רגוע · בלי טיימר";
      document.dispatchEvent(new CustomEvent("quiz-timer-mode", { detail: { enabled } }));
    }
  });

  document.addEventListener("click", (event) => {
    const sourceButton = event.target.closest("[data-quiz-source]");
    if (!sourceButton) return;
    document.querySelectorAll("[data-quiz-source]").forEach((button) => {
      const selected = button === sourceButton;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    document.dispatchEvent(new CustomEvent("quiz-source-change", {
      detail: { source: sourceButton.dataset.quizSource }
    }));
  });

  window.addEventListener("battle-load", (event) => {
    setStageState("idle", Boolean(event.detail?.final));
  });
  window.addEventListener("battle-answer", (event) => {
    const correct = Boolean(event.detail?.correct);
    setStageState(correct ? "correct" : "wrong", Boolean(event.detail?.final));
    if (correct) addConfetti();
  });

  document.addEventListener("quiz-answer-lock", () => playCue("lock"));
  document.addEventListener("quiz-timer-tick", () => playCue("tick"));
  window.addEventListener("DOMContentLoaded", bindAnswerLabels);
  new MutationObserver(bindAnswerLabels).observe(document.getElementById("answersContainer"), {
    childList: true
  });

  function removeEmptyArticleButtons() {
    document.querySelectorAll("article button").forEach((button) => {
      if (!button.textContent.trim() && button.children.length === 0) button.remove();
    });
  }
  removeEmptyArticleButtons();
  new MutationObserver(removeEmptyArticleButtons).observe(document.body, {
    childList: true,
    subtree: true
  });
})();
