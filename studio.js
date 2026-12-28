import * as THREE from "./vendor/three.module.min.js";

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const answerLetters = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ז׳", "ח׳"];
let typingToken = 0;
let currentQuestion = "";
let audioContext;
let voiceMuted = false;

const topicLabels = {
  mesopotamia: "מסופוטמיה",
  aegean: "העולם האגאי",
  annales: "אסכולת האנאל",
  cinema: "קולנוע",
  west: "המערב",
  general: "תרבות המערב"
};

function sleep(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function getAudioContext() {
  if (voiceMuted) return null;
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return null;
  if (!audioContext) audioContext = new Context();
  if (audioContext.state === "suspended") audioContext.resume().catch(() => {});
  return audioContext;
}

function blip(letter, speaker) {
  const context = getAudioContext();
  if (!context || !/[\u0590-\u05ff]/u.test(letter)) return;
  const marker = speaker === "marker";
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const base = marker ? 390 : 235;
  const freq = base + (letter.charCodeAt(0) % 17) * (marker ? 17 : 12);
  const now = context.currentTime;
  oscillator.type = marker ? "triangle" : "sine";
  oscillator.frequency.setValueAtTime(freq, now);
  oscillator.frequency.exponentialRampToValueAtTime(freq * 1.08, now + .055);
  gain.gain.setValueAtTime(.0001, now);
  gain.gain.exponentialRampToValueAtTime(marker ? .018 : .022, now + .012);
  gain.gain.exponentialRampToValueAtTime(.0001, now + .075);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now + .08);
}

async function typeSpeech(text, speaker) {
  const output = document.getElementById("questionText");
  if (!output) return;
  const token = ++typingToken;
  currentQuestion = text;
  output.textContent = "";
  const pieces = text.match(/\s+|[^\s]+/gu) || [];
  for (const piece of pieces) {
    if (token !== typingToken) return;
    output.textContent += piece;
    if (!/^\s+$/u.test(piece) && /[\u0590-\u05ff]/u.test(piece)) {
      Array.from(piece).filter((letter) => /[\u0590-\u05ff]/u.test(letter)).forEach((letter, i) => {
        window.setTimeout(() => blip(letter, speaker), i * 42);
      });
      await sleep(Math.min(230, 42 + Array.from(piece).length * 14));
      if (/[.!?׃؟]$/u.test(piece)) await sleep(180);
    } else {
      await sleep(16);
    }
  }
}

function pickTopic(text) {
  if (/חמורבי|מסופוטמ|אכד|סרגון|שומר/u.test(text)) return "mesopotamia";
  if (/אגאי|מיקנה|טרויה|הומר|איליאד|קיקלאד/u.test(text)) return "aegean";
  if (/אנאל|ברודל/u.test(text)) return "annales";
  if (/זנד|קולנוע|סרט/u.test(text)) return "cinema";
  if (/המערב|הררי|לנדס|פוקויאמה|דיימונד/u.test(text)) return "west";
  return "general";
}

class MillionaireStudio {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x090b22, .018);
    this.camera = new THREE.PerspectiveCamera(45, 1, .1, 100);
    this.camera.position.set(0, 4.1, 10.2);
    this.camera.lookAt(0, 2.15, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    this.renderer.setClearColor(0x080a20);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.setAttribute("aria-hidden", "true");
    container.appendChild(this.renderer.domElement);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);

    this.clock = new THREE.Clock();
    this.state = "idle";
    this.topic = "general";
    this.isBoss = false;
    this.markerTime = 0;
    this.cameraKick = 0;
    this.createStudio();
    this.resize();
    this.animate();
  }

  mat(color, roughness = .5, metalness = .05, emissive = 0x000000) {
    return new THREE.MeshPhysicalMaterial({
      color, roughness, metalness, emissive,
      emissiveIntensity: emissive ? .16 : 0,
      clearcoat: .35,
      clearcoatRoughness: .32
    });
  }

  mesh(geometry, material, position, rotation) {
    const object = new THREE.Mesh(geometry, material);
    if (position) object.position.set(...position);
    if (rotation) object.rotation.set(...rotation);
    object.castShadow = true;
    object.receiveShadow = true;
    this.scene.add(object);
    return object;
  }

  createStudio() {
    const navy = this.mat(0x111844, .38, .22);
    const purple = this.mat(0x38318a, .35, .18);
    const gold = this.mat(0xffc85a, .24, .72);
    const deepGold = this.mat(0x9a6320, .28, .68);
    const white = this.mat(0xf7f4eb, .16, .12);
    const coral = this.mat(0xff806b, .42, .08);
    const emerald = this.mat(0x54c7a0, .42, .08);

    this.mesh(new THREE.CircleGeometry(6.8, 64), new THREE.MeshPhysicalMaterial({
      color: 0x262d73, roughness: .12, metalness: .48, clearcoat: 1, clearcoatRoughness: .08
    }), [0, -.03, 0], [-Math.PI / 2, 0, 0]);
    this.mesh(new THREE.CylinderGeometry(6.9, 7.05, .22, 64), navy, [0, -.12, 0]);
    this.mesh(new THREE.TorusGeometry(5.72, .035, 8, 96), gold, [0, .12, 0], [Math.PI / 2, 0, 0]);
    this.mesh(new THREE.TorusGeometry(6.28, .025, 8, 96), this.mat(0xb99cff, .22, .35, 0x3d2b85), [0, .08, 0], [Math.PI / 2, 0, 0]);

    for (const x of [-6.3, 6.3]) {
      this.mesh(new THREE.CylinderGeometry(.28, .34, 5.8, 20), navy, [x, 2.9, -.6]);
      for (let y = .55; y < 5.5; y += .42) {
        this.mesh(new THREE.SphereGeometry(.055, 8, 6), gold, [x + (x < 0 ? .25 : -.25), y, -.32]);
      }
      this.mesh(new THREE.SphereGeometry(.48, 20, 12), new THREE.MeshBasicMaterial({ color: 0xffd978 }), [x, 5.95, -.5]);
    }

    this.backScreen = new THREE.Group();
    this.backScreen.position.set(0, 3.45, -3.15);
    this.scene.add(this.backScreen);
    const screenFrame = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.45, .12), gold);
    screenFrame.castShadow = true;
    this.backScreen.add(screenFrame);
    this.screenSurface = new THREE.Mesh(
      new THREE.PlaneGeometry(5.42, 2.07),
      new THREE.MeshPhysicalMaterial({ color: 0x252d78, roughness: .28, metalness: .18, emissive: 0x11194d, emissiveIntensity: .55 })
    );
    this.screenSurface.position.z = .071;
    this.backScreen.add(this.screenSurface);

    for (let i = 0; i < 2; i += 1) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.12 + i * .07, .018, 8, 64), this.mat(0xffdf78, .2, .7, 0xffb82b));
      ring.position.set((i ? 1.85 : -1.85), .25, .12);
      ring.rotation.y = 0;
      this.backScreen.add(ring);
    }

    this.ambient = new THREE.HemisphereLight(0xaebcff, 0x15102e, 1.15);
    this.scene.add(this.ambient);
    const key = new THREE.DirectionalLight(0xffe1a3, 2.5);
    key.position.set(-4, 8, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -8;
    key.shadow.camera.right = 8;
    key.shadow.camera.top = 8;
    key.shadow.camera.bottom = -8;
    this.scene.add(key);
    const fill = new THREE.PointLight(0x6c82ff, 22, 18);
    fill.position.set(4.5, 4, 4);
    this.scene.add(fill);
    const rim = new THREE.SpotLight(0xffd873, 28, 18, .42, .55);
    rim.position.set(-5, 7, 1);
    rim.target.position.set(-2.2, 1.7, 0);
    this.scene.add(rim, rim.target);

    this.marker = this.createMarker(white, coral, gold);
    this.marker.position.set(-2.05, 0, 1.15);
    this.marker.rotation.y = .22;
    this.carr = this.createCarr(purple, white, deepGold, coral);
    this.carr.position.set(2.05, 0, 1.15);
    this.carr.rotation.y = -.22;

    this.createDesk(-2.05, purple, gold);
    this.createDesk(2.05, purple, gold);
    this.createAudience();
    this.createHaze();
  }

  createMarker(bodyMat, coralMat, goldMat) {
    const group = new THREE.Group();
    const add = (geometry, material, position, rotation) => {
      const item = new THREE.Mesh(geometry, material);
      if (position) item.position.set(...position);
      if (rotation) item.rotation.set(...rotation);
      item.castShadow = item.receiveShadow = true;
      group.add(item);
      return item;
    };
    add(new THREE.CylinderGeometry(.38, .46, 1.9, 32), bodyMat, [0, 1.15, 0]);
    add(new THREE.SphereGeometry(.48, 24, 16), bodyMat, [0, 2.42, 0]);
    add(new THREE.CylinderGeometry(.38, .38, .16, 24), goldMat, [0, 2.64, .01]);
    add(new THREE.SphereGeometry(.065, 12, 8), this.mat(0x20334d, .3), [-.16, 2.45, .43]);
    add(new THREE.SphereGeometry(.065, 12, 8), this.mat(0x20334d, .3), [.16, 2.45, .43]);
    add(new THREE.SphereGeometry(.045, 8, 6), coralMat, [0, 2.27, .47]);
    for (const x of [-.55, .55]) {
      add(new THREE.CapsuleGeometry(.09, .72, 6, 10), bodyMat, [x, 1.45, .1], [0, 0, x > 0 ? -.18 : .18]);
      add(new THREE.SphereGeometry(.12, 12, 8), this.mat(0xf1c3a4, .45), [x * 1.12, .96, .14]);
    }
    for (const x of [-.24, .24]) {
      add(new THREE.CapsuleGeometry(.11, .72, 6, 10), bodyMat, [x, .28, .03]);
      add(new THREE.BoxGeometry(.28, .12, .42), this.mat(0x24384d, .38), [x, -.1, .12]);
    }
    const neck = new THREE.CapsuleGeometry(.08, .22, 6, 10);
    add(neck, coralMat, [0, 1.98, .43], [Math.PI / 2, 0, 0]);
    this.scene.add(group);
    return group;
  }

  createCarr(tweed, white, gold, coral) {
    const group = new THREE.Group();
    const add = (geometry, material, position, rotation) => {
      const item = new THREE.Mesh(geometry, material);
      if (position) item.position.set(...position);
      if (rotation) item.rotation.set(...rotation);
      item.castShadow = item.receiveShadow = true;
      group.add(item);
      return item;
    };
    add(new THREE.CapsuleGeometry(.58, 1.15, 8, 16), tweed, [0, 1.25, 0]);
    add(new THREE.SphereGeometry(.48, 24, 16), this.mat(0xe6bd9a, .48), [0, 2.38, 0]);
    add(new THREE.SphereGeometry(.52, 24, 12, 0, Math.PI * 2, 0, Math.PI * .55), this.mat(0xded8cb, .5), [0, 2.62, -.05]);
    for (const x of [-.18, .18]) add(new THREE.SphereGeometry(.065, 12, 8), this.mat(0x20334d, .3), [x, 2.39, .43]);
    for (const x of [-.35, .35]) {
      add(new THREE.TorusGeometry(.16, .025, 8, 24), this.mat(0x202b3a, .25, .45), [x, 2.39, .44]);
    }
    add(new THREE.SphereGeometry(.05, 8, 6), coral, [0, 2.15, .48]);
    add(new THREE.CapsuleGeometry(.11, .85, 6, 10), tweed, [-.67, 1.3, .1], [0, 0, -.18]);
    add(new THREE.CapsuleGeometry(.11, .85, 6, 10), tweed, [.67, 1.3, .1], [0, 0, .18]);
    add(new THREE.BoxGeometry(.7, .38, .08), gold, [0, 1.72, .54]);
    add(new THREE.BoxGeometry(.72, .1, .12), white, [0, 1.42, .58]);
    this.scene.add(group);
    return group;
  }

  createDesk(x, purple, gold) {
    const desk = new THREE.Group();
    desk.position.set(x, .42, 2.02);
    desk.rotation.y = x < 0 ? -.12 : .12;
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.25, .16, 1.05), gold);
    base.castShadow = base.receiveShadow = true;
    desk.add(base);
    for (const dx of [-.86, .86]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(.16, .8, .16), purple);
      leg.position.set(dx, -.4, 0);
      leg.castShadow = true;
      desk.add(leg);
    }
    this.scene.add(desk);
  }

  createAudience() {
    const count = reduceMotion ? 40 : 90;
    const head = new THREE.InstancedMesh(new THREE.SphereGeometry(.12, 8, 6), this.mat(0x6d78b1, .72, .08), count);
    const body = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.1, .28, 4, 8), this.mat(0x25346c, .65, .12), count);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2;
      const radius = 5.1 + (i % 3) * .38;
      const y = .55 + (i % 4) * .16;
      dummy.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius - 1.1);
      dummy.scale.setScalar(.85 + (i % 5) * .05);
      dummy.updateMatrix();
      body.setMatrixAt(i, dummy.matrix);
      dummy.position.y += .46;
      dummy.updateMatrix();
      head.setMatrixAt(i, dummy.matrix);
    }
    body.castShadow = head.castShadow = true;
    this.scene.add(body, head);
  }

  createHaze() {
    const count = reduceMotion ? 30 : 100;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - .5) * 12;
      positions[i * 3 + 1] = Math.random() * 5.5;
      positions[i * 3 + 2] = (Math.random() - .5) * 7 - .5;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this.haze = new THREE.Points(geometry, new THREE.PointsMaterial({
      color: 0xffe7b0, size: .025, transparent: true, opacity: .38, depthWrite: false
    }));
    this.scene.add(this.haze);
  }

  setTopic(topic) {
    this.topic = topic;
    const colors = {
      mesopotamia: 0xb88a3d, aegean: 0x3bb5c7, annales: 0x59ad89,
      cinema: 0xc75d72, west: 0x8d72b8, general: 0x252d78
    };
    this.screenSurface.material.emissive.setHex(colors[topic] || 0x252d78);
    this.screenSurface.material.color.setHex(colors[topic] || 0x252d78);
  }

  setState(state) {
    this.state = state;
    if (state === "wrong") this.cameraKick = .18;
  }

  confetti() {
    if (reduceMotion) return;
    if (this.confettiPoints) this.scene.remove(this.confettiPoints);
    const count = 110;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const palette = [new THREE.Color(0xffd166), new THREE.Color(0xff806b), new THREE.Color(0x9ee9cf), new THREE.Color(0xb99be8)];
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - .5) * 7;
      positions[i * 3 + 1] = 3.5 + Math.random() * 3.5;
      positions[i * 3 + 2] = (Math.random() - .5) * 4;
      const color = palette[i % palette.length];
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    this.confettiPoints = new THREE.Points(geometry, new THREE.PointsMaterial({
      size: .09, vertexColors: true, transparent: true, opacity: .95
    }));
    this.scene.add(this.confettiPoints);
  }

  resize() {
    const rect = this.container.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    const lowPower = window.innerWidth < 700 || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.25 : 1.75));
    this.renderer.setSize(width, height, false);
  }

  animate = () => {
    const dt = Math.min(.033, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;
    if (!reduceMotion) {
      this.marker.position.y = .75 * Math.sin(elapsed * 1.7) * .035;
      this.carr.position.y = .4 * Math.sin(elapsed * 1.25) * .035;
      this.backScreen.rotation.y = Math.sin(elapsed * .24) * .018;
      if (this.haze) this.haze.rotation.y += dt * .025;
      if (this.cameraKick > 0) this.cameraKick -= dt;
    }

    if (this.state === "wrong") {
      const t = (elapsed % 1.4) / 1.4;
      this.marker.rotation.z = -Math.sin(Math.min(1, t * 2.2) * Math.PI) * .9;
      this.marker.position.y = t < .55 ? -t * .42 : -.23 + Math.sin((t - .55) / .45 * Math.PI / 2) * .23;
    } else if (this.state === "correct") {
      this.marker.position.y = Math.abs(Math.sin(elapsed * 5)) * .42;
      this.marker.rotation.z = -Math.sin(elapsed * 5) * .08;
    } else {
      this.marker.rotation.z *= .86;
      this.marker.position.y *= .86;
    }

    if (this.confettiPoints) {
      const positions = this.confettiPoints.geometry.attributes.position;
      for (let i = 0; i < positions.count; i += 1) {
        positions.setY(i, positions.getY(i) - dt * (1.1 + i % 7 * .08));
        positions.setX(i, positions.getX(i) + Math.sin(elapsed + i) * dt * .08);
      }
      positions.needsUpdate = true;
      if (positions.getY(0) < .15) {
        this.scene.remove(this.confettiPoints);
        this.confettiPoints = null;
      }
    }

    const kick = this.cameraKick ? Math.sin(elapsed * 18) * this.cameraKick : 0;
    this.camera.position.x += (kick - this.camera.position.x) * .12;
    this.camera.lookAt(0, 2.15, 0);
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(this.animate);
  };
}

const studios = new Map();

function initStudio(container) {
  if (!container || studios.has(container)) return;
  try {
    studios.set(container, new MillionaireStudio(container));
    container.dataset.threeReady = "true";
  } catch (error) {
    container.classList.add("three-fallback");
    container.dataset.threeError = error && error.message ? error.message : String(error);
    window.__threeStudioError = error && error.message ? error.message : String(error);
  }
}

["battleLobby", "battle"].forEach((id) => {
  const container = document.getElementById(id);
  if (container) initStudio(container);
});

window.addEventListener("resize", () => studios.forEach((studio) => studio.resize()));
window.addEventListener("quiz-question", (event) => {
  const detail = event.detail || {};
  const source = document.getElementById("qSourceTag");
  if (source) source.hidden = true;
  const topic = pickTopic(detail.text || "");
  studios.forEach((studio) => {
    studio.setTopic(topic);
    studio.setState("idle");
  });
  const name = document.querySelector(".speaker-name");
  if (name) name.textContent = "א.ה. קאר";
  typeSpeech(detail.text || "", "carr");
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
  studios.forEach((studio) => studio.setState(detail.correct ? "correct" : "wrong"));
  if (detail.correct) studios.forEach((studio) => studio.confetti());
});

window.addEventListener("battle-answer", (event) => {
  const correct = Boolean(event.detail?.correct);
  studios.forEach((studio) => studio.setState(correct ? "correct" : "wrong"));
  if (correct) studios.forEach((studio) => studio.confetti());
});

document.addEventListener("click", (event) => {
  if (event.target.closest("#btnSkipSpeech")) {
    typingToken += 1;
    const output = document.getElementById("questionText");
    if (output) output.textContent = currentQuestion;
  }
  if (event.target.closest("#btnVoice")) {
    voiceMuted = !voiceMuted;
    const button = document.getElementById("btnVoice");
    button.setAttribute("aria-pressed", String(voiceMuted));
    button.setAttribute("aria-label", voiceMuted ? "הפעלת קול הדמויות" : "כיבוי קול הדמויות");
    button.textContent = voiceMuted ? "🔇" : "🗣️";
  }
});

function bindAnswerLabels() {
  document.querySelectorAll("#answersContainer .choice-card").forEach((button, index) => {
    button.dataset.answerLabel = answerLetters[index] || String(index + 1);
  });
}

bindAnswerLabels();
new MutationObserver(bindAnswerLabels).observe(document.getElementById("answersContainer"), {
  childList: true
});
