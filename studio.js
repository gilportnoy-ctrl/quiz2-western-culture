import * as THREE from "./vendor/three.module.min.js";
import { RGBELoader } from "./vendor/three/examples/jsm/loaders/RGBELoader.js";
import { Reflector } from "./vendor/three/examples/jsm/objects/Reflector.js";
import { EffectComposer } from "./vendor/three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "./vendor/three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "./vendor/three/examples/jsm/postprocessing/UnrealBloomPass.js";

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const answerLetters = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ז׳", "ח׳"];
let typingToken = 0;
let currentQuestion = "";
let audioContext;
let voiceMuted = false;
const pbrTextureCache = new Map();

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

function easeInCubic(value) {
  return value * value * value;
}

function easeOutCubic(value) {
  return 1 - (1 - value) ** 3;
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

function addAoUv(geometry) {
  const uv = geometry.getAttribute("uv");
  if (uv && !geometry.getAttribute("uv2")) geometry.setAttribute("uv2", uv.clone());
  return geometry;
}

function makePbrMaps(roughness) {
  const key = String(Math.round(roughness * 100));
  if (pbrTextureCache.has(key)) return pbrTextureCache.get(key);

  const size = 192;
  const height = new Float32Array(size * size);
  const colorData = new Uint8ClampedArray(size * size * 4);
  const roughData = new Uint8ClampedArray(size * size * 4);
  const aoData = new Uint8ClampedArray(size * size * 4);
  let seed = 0x9e3779b9 ^ Math.round(roughness * 1000);
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  const scratches = Array.from({ length: 42 }, () => ({
    x: Math.floor(random() * size),
    y: Math.floor(random() * size),
    length: 5 + Math.floor(random() * 29),
    slope: Math.floor(random() * 5) - 2,
    shade: random() > .5 ? 1 : -1
  }));
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = y * size + x;
      const grain = random() - .5;
      let scratch = 0;
      for (const mark of scratches) {
        const along = x - mark.x;
        if (along >= 0 && along < mark.length && Math.abs(y - mark.y - along * mark.slope * .05) < 1) {
          scratch = mark.shade * .16;
        }
      }
      const value = Math.max(0, Math.min(1, .84 + grain * .12 + scratch));
      height[i] = .5 + grain * .2 + scratch;
      const rgba = i * 4;
      const channel = Math.round(value * 255);
      colorData[rgba] = channel;
      colorData[rgba + 1] = channel;
      colorData[rgba + 2] = channel;
      colorData[rgba + 3] = 255;
      const roughChannel = Math.round(Math.max(.12, Math.min(.95, roughness + grain * .26 + Math.abs(scratch) * 1.4)) * 255);
      roughData[rgba] = roughData[rgba + 1] = roughData[rgba + 2] = roughChannel;
      roughData[rgba + 3] = 255;
      const edge = Math.min(x, y, size - 1 - x, size - 1 - y) / (size * .14);
      const ao = Math.round(Math.max(.68, Math.min(1, .96 - Math.max(0, 1 - edge) * .17 + grain * .04)) * 255);
      aoData[rgba] = aoData[rgba + 1] = aoData[rgba + 2] = ao;
      aoData[rgba + 3] = 255;
    }
  }

  const makeTexture = (data, colorSpace = THREE.NoColorSpace) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    canvas.getContext("2d").putImageData(new ImageData(data, size, size), 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(2, 2);
    texture.colorSpace = colorSpace;
    texture.anisotropy = 4;
    return texture;
  };

  const normalData = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = y * size + x;
      const left = height[y * size + (x + size - 1) % size];
      const right = height[y * size + (x + 1) % size];
      const up = height[((y + size - 1) % size) * size + x];
      const down = height[((y + 1) % size) * size + x];
      const nx = (left - right) * 2.2;
      const ny = (up - down) * 2.2;
      const length = Math.hypot(nx, ny, 1);
      const rgba = i * 4;
      normalData[rgba] = Math.round((nx / length * .5 + .5) * 255);
      normalData[rgba + 1] = Math.round((ny / length * .5 + .5) * 255);
      normalData[rgba + 2] = Math.round((1 / length * .5 + .5) * 255);
      normalData[rgba + 3] = 255;
    }
  }
  const maps = {
    map: makeTexture(colorData, THREE.SRGBColorSpace),
    normalMap: makeTexture(normalData),
    roughnessMap: makeTexture(roughData),
    aoMap: makeTexture(aoData)
  };
  pbrTextureCache.set(key, maps);
  return maps;
}

function addGoldFresnel(material, strength = .18) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <output_fragment>",
      "#include <output_fragment>\n" +
      "float studioFresnel = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 3.0);\n" +
      `gl_FragColor.rgb += vec3(1.0, 0.72, 0.28) * studioFresnel * ${strength.toFixed(3)};`
    );
  };
  material.customProgramCacheKey = () => `studio-gold-fresnel-${strength}`;
  return material;
}

class QuizShowStudio {
  constructor(container) {
    this.container = container;
    this.lowPower = window.innerWidth < 700 ||
      (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4) ||
      (navigator.deviceMemory > 0 && navigator.deviceMemory <= 4);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x11112f);
    this.scene.fog = new THREE.FogExp2(0x17153a, .008);
    this.camera = new THREE.PerspectiveCamera(47, 1, .1, 100);
    this.camera.position.set(0, 4.1, 9);
    this.camera.lookAt(0, 2.35, 0);
    this.cameraBaseX = 0;
    this.cameraBaseZ = 9;
    this.cameraTargetY = 2.35;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.lowPower,
      alpha: false,
      powerPreference: "high-performance"
    });
    const gl = this.renderer.getContext();
    const rendererInfo = gl.getExtension("WEBGL_debug_renderer_info");
    const rendererName = rendererInfo
      ? gl.getParameter(rendererInfo.UNMASKED_RENDERER_WEBGL)
      : gl.getParameter(gl.RENDERER);
    this.lowPower ||= /swiftshader|llvmpipe|software/i.test(rendererName);
    this.renderer.setClearColor(0x080a20);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = .96;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.setAttribute("aria-hidden", "true");
    container.appendChild(this.renderer.domElement);
    this.composer = null;
    if (!this.lowPower) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), .28, .38, 1.08);
      this.composer.addPass(this.bloomPass);
    }
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.isVisible = false;
    this.visibilityObserver = typeof IntersectionObserver === "undefined"
      ? null
      : new IntersectionObserver(([entry]) => {
        this.isVisible = entry.isIntersecting;
        if (this.isVisible && this.renderFrame == null) this.renderFrame = requestAnimationFrame(this.animate);
        if (!this.isVisible && this.renderFrame != null) {
          cancelAnimationFrame(this.renderFrame);
          this.renderFrame = null;
        }
      });
    if (this.visibilityObserver) this.visibilityObserver.observe(container);
    else this.isVisible = true;

    this.clock = new THREE.Clock();
    this.state = "idle";
    this.topic = "general";
    this.isBoss = false;
    this.markerTime = 0;
    this.cameraKick = 0;
    this.hitStopFrames = 0;
    this.impactParticles = null;
    this.fallTrail = null;
    this.introTime = 0;
    this.boss = false;
    this.answerScreen = "מוכנים לשחק?";
    this.createStudio();
    this.loadStudioHdr();
    this.resize();
    if (this.isVisible) this.renderFrame = requestAnimationFrame(this.animate);
  }

  mat(color, roughness = .5, metalness = .05, emissive = 0x000000) {
    return new THREE.MeshPhysicalMaterial({
      color, ...makePbrMaps(roughness), roughness, metalness, emissive,
      emissiveIntensity: emissive ? .16 : 0,
      clearcoat: .12,
      clearcoatRoughness: .42,
      aoMapIntensity: .52,
      normalScale: new THREE.Vector2(.45, .45)
    });
  }

  mesh(geometry, material, position, rotation) {
    addAoUv(geometry);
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
    const gold = addGoldFresnel(this.mat(0xffc85a, .24, .72), .22);
    const deepGold = this.mat(0x9a6320, .28, .68);
    const white = this.mat(0xf3ecdc, .28, .08);
    const coral = this.mat(0xff806b, .42, .08);

    this.createEnvironment();
    this.mesh(new THREE.CircleGeometry(7.5, 96), new THREE.MeshPhysicalMaterial({
      color: 0x1b2147, ...makePbrMaps(.27), roughness: .27, metalness: .38,
      clearcoat: .72, clearcoatRoughness: .16, envMapIntensity: .85, aoMapIntensity: .5
    }), [0, -.03, 0], [-Math.PI / 2, 0, 0]);
    if (!this.lowPower) {
      this.floorReflector = new Reflector(new THREE.CircleGeometry(6.75, 96), {
        clipBias: .003,
        textureWidth: 768,
        textureHeight: 768,
        color: 0x727693
      });
      const renderReflection = this.floorReflector.onBeforeRender;
      let lastReflectionAt = -Infinity;
      this.floorReflector.onBeforeRender = (...args) => {
        const now = this.clock.elapsedTime;
        if (now - lastReflectionAt < .066) return;
        lastReflectionAt = now;
        renderReflection.apply(this.floorReflector, args);
      };
      this.floorReflector.rotation.x = -Math.PI / 2;
      this.floorReflector.position.y = .008;
      this.floorReflector.material.polygonOffset = true;
      this.floorReflector.material.polygonOffsetFactor = -1;
      this.floorReflector.material.polygonOffsetUnits = -1;
      this.scene.add(this.floorReflector);
    }
    this.mesh(new THREE.CylinderGeometry(6.9, 7.05, .22, 64), navy, [0, -.12, 0]);
    this.mesh(new THREE.TorusGeometry(4.05, .065, 12, 144), new THREE.MeshBasicMaterial({ color: 0xffd66d }), [0, .1, 0], [Math.PI / 2, 0, 0]);
    this.mesh(new THREE.TorusGeometry(4.28, .038, 10, 144), new THREE.MeshBasicMaterial({ color: 0xfff0b5 }), [0, .075, 0], [Math.PI / 2, 0, 0]);
    this.mesh(new THREE.TorusGeometry(4.58, .035, 10, 144), new THREE.MeshBasicMaterial({ color: 0xb9a2ff }), [0, .05, 0], [Math.PI / 2, 0, 0]);
    this.ringGlow = this.makeGlowTexture();
    this.causticsTexture = this.makeCausticsTexture();
    this.addGroundGlow(0, 0, 12.5, 0xffd166, .18);
    this.addGroundGlow(-2.2, -1.5, 4.2, 0x8575ff, .16);
    this.addGroundGlow(2.2, -1.5, 4.2, 0x8bc4ff, .14);
    this.caustics = new THREE.Mesh(
      new THREE.CircleGeometry(6.55, 96),
      new THREE.MeshBasicMaterial({
        map: this.causticsTexture, color: 0x8bbfff, transparent: true,
        opacity: .14, depthWrite: false, blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide, toneMapped: false
      })
    );
    this.caustics.rotation.x = -Math.PI / 2;
    this.caustics.position.y = .021;
    this.scene.add(this.caustics);
    this.addGlow(-4.05, .18, 0, 1.7, .35, 0xffd367);
    this.addGlow(4.05, .18, 0, 1.7, .35, 0xffd367);

    for (const x of [-4.85, 4.85]) {
      this.mesh(new THREE.CylinderGeometry(.34, .48, 6.35, 32), navy, [x, 3.18, -1.65]);
      this.mesh(new THREE.CylinderGeometry(.46, .5, .15, 32), gold, [x, .12, -1.65]);
      this.mesh(new THREE.TorusGeometry(.38, .055, 10, 40), gold, [x, 6.13, -1.65], [Math.PI / 2, 0, 0]);
      for (let y = .55; y < 5.85; y += .38) {
        const lamp = this.mesh(new THREE.BoxGeometry(.12, .29, .08), new THREE.MeshBasicMaterial({ color: 0xffd978 }), [x + (x < 0 ? .28 : -.28), y, -1.28]);
        if (Math.round(y * 10) % 3 === 0) this.addGlow(lamp.position.x, y, -1.25, .6, .48, 0xffc954);
      }
      this.mesh(
        new THREE.BoxGeometry(.045, 4.95, .075),
        new THREE.MeshBasicMaterial({ color: 0x62dfe8, toneMapped: false }),
        [x + (x < 0 ? -.22 : .22), 3.15, -1.25]
      );
      this.mesh(new THREE.TorusGeometry(.46, .035, 10, 48), new THREE.MeshBasicMaterial({ color: 0xffe6a1 }), [x, 3.2, -1.62], [Math.PI / 2, 0, 0]);
      this.mesh(new THREE.SphereGeometry(.52, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffd978 }), [x, 6.42, -1.65]);
      this.addGlow(x, 6.34, -1.55, 2.1, 1.4, 0xffb94f);
    }

    this.backScreen = new THREE.Group();
    this.backScreen.position.set(0, 4.3, -3.35);
    this.scene.add(this.backScreen);
    const screenFrame = new THREE.Mesh(new THREE.BoxGeometry(6.55, 2.95, .25), gold);
    screenFrame.castShadow = true;
    this.backScreen.add(screenFrame);
    this.screenSurface = new THREE.Mesh(
      new THREE.PlaneGeometry(6.14, 2.55),
      new THREE.MeshBasicMaterial({ map: this.makeScreenTexture(), color: 0xffffff, toneMapped: false })
    );
    this.screenSurface.position.z = .14;
    this.backScreen.add(this.screenSurface);
    this.screenCaustics = new THREE.Mesh(
      new THREE.PlaneGeometry(6.14, 2.55),
      new THREE.MeshBasicMaterial({
        map: this.causticsTexture, color: 0xbbe8ff, transparent: true,
        opacity: .1, depthWrite: false, blending: THREE.AdditiveBlending,
        toneMapped: false
      })
    );
    this.screenCaustics.position.set(0, 0, .151);
    this.backScreen.add(this.screenCaustics);
    this.addGlow(0, 4.3, -3.15, 8.2, 4.2, 0x7774ff);
    this.spotBeams = [];
    for (const [x, color, angle] of [[-3.55, 0x8c7dff, -.22], [0, 0xffdc89, 0], [3.55, 0x6ba7ff, .22]]) {
      const beam = new THREE.Mesh(
        new THREE.ConeGeometry(1.95, 7.4, 32, 1, true),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .075, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
      );
      beam.position.set(x, 3.72, -1.2);
      beam.rotation.z = angle;
      this.scene.add(beam);
      this.spotBeams.push({ mesh: beam, startX: x, angle, material: beam.material });
    }

    this.ambient = new THREE.HemisphereLight(0xc5c5ff, 0x30214a, .82);
    this.scene.add(this.ambient);
    const key = new THREE.DirectionalLight(0xffe1a3, 2.2);
    key.position.set(-4, 8, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -8;
    key.shadow.camera.right = 8;
    key.shadow.camera.top = 8;
    key.shadow.camera.bottom = -8;
    key.shadow.mapSize.set(this.lowPower ? 512 : 1024, this.lowPower ? 512 : 1024);
    key.shadow.radius = 4;
    key.shadow.bias = -.00018;
    this.keyLight = key;
    this.scene.add(key);
    const fill = new THREE.PointLight(0x7888ff, 14, 22);
    fill.position.set(4.5, 4, 3);
    this.scene.add(fill);
    const rim = new THREE.SpotLight(0xffd873, 26, 20, .5, .5);
    rim.position.set(-4, 8, 2);
    rim.target.position.set(-2.2, 1.7, 0);
    this.scene.add(rim, rim.target);
    const keySpot = new THREE.SpotLight(0xffdf9a, 24, 18, .52, .45);
    keySpot.position.set(0, 8, 4);
    keySpot.target.position.set(0, 1.5, 1);
    this.scene.add(keySpot, keySpot.target);
    const purpleSpot = new THREE.SpotLight(0x9d79ff, 16, 20, .55, .55);
    purpleSpot.position.set(4, 7, -1.6);
    purpleSpot.target.position.set(1, 1, 1);
    this.spotLights = [rim, keySpot, purpleSpot];
    this.scene.add(purpleSpot, purpleSpot.target);

    const markerMaterial = addGoldFresnel(this.mat(0xf7f4eb, .2, .1, 0x163248), .16);
    markerMaterial.emissiveIntensity = .045;
    markerMaterial.clearcoat = .58;
    markerMaterial.clearcoatRoughness = .16;
    if (!this.lowPower) {
      markerMaterial.transmission = .035;
      markerMaterial.thickness = .28;
      markerMaterial.attenuationColor = new THREE.Color(0x9bdcff);
      markerMaterial.attenuationDistance = 1.2;
    }
    this.marker = this.createMarker(markerMaterial, coral, gold);
    this.marker.scale.setScalar(1.32);
    this.marker.position.set(-1.7, 0, 1.05);
    this.marker.rotation.y = .22;
    this.addGlow(-1.7, 1.9, 1.1, 1.55, 2.25, 0x8fcaff, .12);
    this.markerShadow = this.createContactShadow(-1.7, 1.05, 1.8, 1.35);
    this.carr = this.createCarr(purple, white, deepGold, coral);
    this.carr.scale.setScalar(1.28);
    this.carr.position.set(1.7, 0, 1.05);
    this.carr.rotation.y = -.22;
    this.addGlow(1.7, 1.85, 1.08, 1.65, 2.3, 0xffd27a, .12);
    this.carrShadow = this.createContactShadow(1.7, 1.05, 1.9, 1.4);

    this.createDesk(-1.7, purple, gold, deepGold);
    this.createDesk(1.7, purple, gold, deepGold);
    this.createAudience();
    this.createHaze();
  }

  createEnvironment() {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
    gradient.addColorStop(0, "#37316f");
    gradient.addColorStop(.42, "#1c2258");
    gradient.addColorStop(1, "#080d28");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (const [x, color] of [[70, "#8c70ff"], [256, "#f7d58d"], [442, "#657dff"]]) {
      const glow = ctx.createRadialGradient(x, 80, 2, x, 80, 72);
      glow.addColorStop(0, color);
      glow.addColorStop(1, "transparent");
      ctx.fillStyle = glow;
      ctx.fillRect(x - 80, 8, 160, 150);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.mapping = THREE.EquirectangularReflectionMapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    this.scene.environment = texture;
    this.scene.environmentIntensity = .58;
    this.scene.background = new THREE.Color(0x101338);
  }

  loadStudioHdr() {
    const generator = new THREE.PMREMGenerator(this.renderer);
    generator.compileEquirectangularShader();
    new RGBELoader().setDataType(THREE.HalfFloatType).load(
      "./assets/pav_studio_03_1k.hdr",
      (texture) => {
        const environment = generator.fromEquirectangular(texture).texture;
        this.scene.environment = environment;
        this.scene.environmentIntensity = .68;
        texture.dispose();
        generator.dispose();
      },
      undefined,
      (error) => {
        generator.dispose();
        console.error("Unable to load the local studio HDRI.", error);
      }
    );
  }

  makeDeskScreen() {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    const gradient = ctx.createLinearGradient(0, 0, 512, 256);
    gradient.addColorStop(0, "#07152f");
    gradient.addColorStop(.52, "#164574");
    gradient.addColorStop(1, "#10224d");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 512, 256);
    const glow = ctx.createRadialGradient(400, 64, 1, 400, 64, 180);
    glow.addColorStop(0, "rgba(91,207,255,.35)");
    glow.addColorStop(1, "rgba(91,207,255,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(220, 0, 292, 256);
    ctx.strokeStyle = "rgba(255,215,128,.78)";
    ctx.lineWidth = 3;
    ctx.strokeRect(12, 12, 488, 232);
    ctx.direction = "rtl";
    ctx.textAlign = "right";
    ctx.fillStyle = "#ffe29a";
    ctx.font = "800 25px Arial";
    ctx.fillText("אולפן חי", 472, 48);
    ctx.fillStyle = "#eff7ff";
    ctx.font = "700 36px Arial";
    ctx.fillText("המשחק מתחיל", 472, 112);
    ctx.fillStyle = "#9cbce5";
    ctx.font = "600 19px Arial";
    ctx.fillText("בחרו תשובה · התקדמו בסיבוב", 472, 151);
    ctx.direction = "ltr";
    ctx.textAlign = "left";
    for (let row = 0; row < 3; row += 1) {
      ctx.globalAlpha = .75 - row * .12;
      ctx.fillStyle = row === 0 ? "#66e0cc" : "#b8d7ff";
      ctx.fillRect(30, 66 + row * 34, 102 + row * 18, 7);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#ffd166";
    ctx.beginPath();
    ctx.arc(76, 194, 27, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#10224d";
    ctx.font = "900 24px Arial";
    ctx.textAlign = "center";
    ctx.fillText("LIVE", 76, 202);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  makeCurvedPanel(width, height, depth, material, columns = 32, rows = 8) {
    const positions = [];
    const uvs = [];
    const indices = [];
    for (let row = 0; row <= rows; row += 1) {
      const v = row / rows;
      for (let column = 0; column <= columns; column += 1) {
        const u = column / columns;
        const x = (u - .5) * width;
        positions.push(x, (v - .5) * height, depth * (1 - (2 * u - 1) ** 2));
        uvs.push(u, v);
      }
    }
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const a = row * (columns + 1) + column;
        const b = a + columns + 1;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    addAoUv(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  makeShadowTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d");
    const gradient = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
    gradient.addColorStop(0, "rgba(2,5,20,.48)");
    gradient.addColorStop(.42, "rgba(2,5,20,.28)");
    gradient.addColorStop(1, "rgba(2,5,20,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(canvas);
  }

  createContactShadow(x, z, width, depth) {
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(width, depth),
      new THREE.MeshBasicMaterial({
        map: this.makeShadowTexture(),
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        opacity: .8
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(x, .016, z);
    shadow.renderOrder = 1;
    this.scene.add(shadow);
    return shadow;
  }

  makeGlowTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const context = canvas.getContext("2d");
    const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, "rgba(255,244,198,.56)");
    gradient.addColorStop(.16, "rgba(255,210,106,.27)");
    gradient.addColorStop(1, "rgba(255,198,75,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(canvas);
  }

  makeCausticsTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, 256, 256);
    ctx.strokeStyle = "rgba(201,226,255,.55)";
    ctx.lineWidth = 2;
    for (let row = 0; row < 14; row += 1) {
      ctx.beginPath();
      for (let x = 0; x <= 256; x += 4) {
        const y = row * 19 + Math.sin(x * .045 + row * .72) * 5 + Math.sin(x * .018 - row) * 3;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.globalAlpha = .24 + (row % 3) * .09;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(2, 1);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  addGlow(x, y, z, width, height, color, opacity = .34) {
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.ringGlow, color, transparent: true, opacity,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
    }));
    glow.position.set(x, y, z);
    glow.scale.set(width, height, 1);
    this.scene.add(glow);
    return glow;
  }

  addGroundGlow(x, z, size, color, opacity) {
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({
      map: this.ringGlow, color, transparent: true, opacity, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false
    }));
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(x, .014, z);
    this.scene.add(glow);
    return glow;
  }

  makeScreenTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 420;
    this.screenContext = canvas.getContext("2d");
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.screenTexture = texture;
    this.drawScreen();
    return texture;
  }

  drawScreen(message = "התחילו לשחק") {
    if (!this.screenContext) return;
    const { screenContext: ctx, screenTexture: texture } = this;
    const w = 1024;
    const h = 420;
    const palette = this.screenState === "correct"
      ? ["#145b55", "#187354", "#12384a"]
      : this.screenState === "wrong"
        ? ["#682d52", "#79364f", "#3b2648"]
        : this.boss
          ? ["#382d76", "#51358b", "#251e57"]
          : ["#19286f", "#1d326f", "#121943"];
    const gradient = ctx.createLinearGradient(0, 0, w, h);
    gradient.addColorStop(0, palette[0]);
    gradient.addColorStop(.5, palette[1]);
    gradient.addColorStop(1, palette[2]);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    const halo = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, 320);
    halo.addColorStop(0, "rgba(255,220,139,.3)");
    halo.addColorStop(1, "rgba(255,220,139,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#ffd166";
    ctx.lineWidth = 12;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.textAlign = "center";
    ctx.direction = "rtl";
    ctx.shadowColor = "rgba(255,207,100,.7)";
    ctx.shadowBlur = 10;
    ctx.fillStyle = "#fff3c9";
    ctx.font = "900 48px Arial";
    ctx.fillText(this.boss ? "אתגר הבוס" : "אל תפיל את הטוש", w / 2, 155);
    ctx.shadowBlur = 7;
    ctx.fillStyle = this.screenState === "correct" ? "#aaffd6" : this.screenState === "wrong" ? "#ffc3aa" : "#ffdc83";
    ctx.font = "800 62px Arial";
    ctx.fillText(message, w / 2, 262);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#d5d9ff";
    ctx.font = "700 30px Arial";
    ctx.fillText(this.topic === "general" ? "שעשועון תרבות המערב" : topicLabels[this.topic], w / 2, 332);
    ctx.save();
    ctx.translate(130, 216);
    ctx.fillStyle = this.screenState === "correct" ? "#aaffd6" : this.screenState === "wrong" ? "#ffb8a6" : "#ffd982";
    ctx.strokeStyle = "rgba(255,244,208,.88)";
    ctx.lineWidth = 9;
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 11;
    ctx.beginPath();
    ctx.arc(0, 0, 60, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#172044";
    ctx.strokeStyle = "#172044";
    ctx.lineWidth = 8;
    if (this.topic === "mesopotamia") {
      ctx.fillRect(-34, 8, 68, 28);
      ctx.fillRect(-25, -5, 50, 15);
      ctx.fillRect(-15, -20, 30, 15);
      ctx.beginPath(); ctx.moveTo(-34, 8); ctx.lineTo(-22, -5); ctx.lineTo(22, -5); ctx.lineTo(34, 8); ctx.closePath(); ctx.fill();
    } else if (this.topic === "aegean") {
      ctx.strokeRect(-27, -34, 54, 68);
      [-17, 0, 17].forEach((x) => {
        ctx.beginPath(); ctx.moveTo(x, -25); ctx.lineTo(x, 25); ctx.stroke();
      });
      ctx.beginPath(); ctx.moveTo(-33, -24); ctx.lineTo(0, -40); ctx.lineTo(33, -24); ctx.stroke();
    } else if (this.topic === "annales") {
      [-24, -4, 16].forEach((y, index) => {
        ctx.fillRect(-30 + index * 6, y, 55 - index * 10, 9);
      });
      ctx.beginPath(); ctx.moveTo(-28, 31); ctx.lineTo(-4, 7); ctx.lineTo(11, 18); ctx.lineTo(32, -19); ctx.stroke();
    } else if (this.topic === "cinema") {
      ctx.strokeRect(-31, -25, 62, 50);
      ctx.beginPath(); ctx.moveTo(-31, -12); ctx.lineTo(31, -12); ctx.stroke();
      for (let x = -24; x <= 24; x += 16) ctx.fillRect(x, -33, 8, 14);
      ctx.beginPath(); ctx.moveTo(-7, -3); ctx.lineTo(15, 0); ctx.lineTo(-7, 11); ctx.closePath(); ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, 14, 32, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-30, 0); ctx.lineTo(30, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-25, -17); ctx.lineTo(25, -17); ctx.moveTo(-25, 17); ctx.lineTo(25, 17); ctx.stroke();
    }
    ctx.restore();
    texture.needsUpdate = true;
  }

  createMarker(bodyMat, coralMat, goldMat) {
    const group = new THREE.Group();
    const figure = new THREE.Group();
    figure.position.y = .12;
    group.add(figure);
    const add = (geometry, material, position, rotation) => {
      addAoUv(geometry);
      const item = new THREE.Mesh(geometry, material);
      if (position) item.position.set(...position);
      if (rotation) item.rotation.set(...rotation);
      item.castShadow = item.receiveShadow = true;
      figure.add(item);
      return item;
    };
    const body = add(new THREE.CapsuleGeometry(.39, .92, 12, 28), bodyMat, [0, 1.16, 0]);
    const neck = add(new THREE.CylinderGeometry(.16, .19, .23, 24), this.mat(0xdcae91, .48), [0, 2.04, .015]);
    const head = add(new THREE.SphereGeometry(.43, 40, 28), bodyMat, [0, 2.43, 0]);
    head.scale.set(.91, 1.16, .87);
    const cap = new THREE.Group();
    cap.position.set(0, 2.82, .01);
    figure.add(cap);
    const capBand = new THREE.Mesh(new THREE.CylinderGeometry(.41, .41, .18, 40), coralMat);
    capBand.castShadow = capBand.receiveShadow = true;
    cap.add(capBand);
    const capCrown = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, .16, 40), this.mat(0x11182b, .22, .52));
    capCrown.position.y = .17;
    capCrown.castShadow = capCrown.receiveShadow = true;
    cap.add(capCrown);
    add(new THREE.BoxGeometry(.1, .62, .055), goldMat, [.39, 1.67, -.11], [0, 0, -.12]);
    add(new THREE.CapsuleGeometry(.055, .38, 6, 8), goldMat, [.34, 1.91, -.08], [0, 0, -.08]);
    add(new THREE.ConeGeometry(.34, .25, 36), this.mat(0x20243a, .24, .45), [0, .08, 0], [0, 0, Math.PI]);
    add(new THREE.TorusGeometry(.36, .035, 10, 48), goldMat, [0, .21, 0]);
    const eyeWhite = this.mat(0xffffff, .2);
    for (const x of [-.17, .17]) {
      add(new THREE.SphereGeometry(.105, 20, 14), eyeWhite, [x, 2.48, .367]);
      add(new THREE.SphereGeometry(.053, 16, 12), this.mat(0x182744, .25), [x, 2.475, .456]);
      add(new THREE.CapsuleGeometry(.045, .12, 5, 8), this.mat(0x302b3e, .35), [x, 2.64, .36], [0, 0, x < 0 ? -.15 : .15]);
    }
    for (const side of [-1, 1]) {
      const ear = add(new THREE.SphereGeometry(.105, 18, 12), this.mat(0xe4b69a, .48), [side * .39, 2.4, -.015]);
      ear.scale.set(.58, .92, .68);
    }
    const nose = add(new THREE.SphereGeometry(.105, 20, 14), this.mat(0xf0c1a0, .42), [0, 2.36, .44]);
    nose.scale.set(.72, .68, 1.05);
    add(new THREE.TorusGeometry(.09, .018, 8, 20, Math.PI), coralMat, [0, 2.23, .392], [0, 0, Math.PI]);
    const skin = this.mat(0xf1c3a4, .45);
    const arms = [-1, 1].map((side) => {
      const arm = new THREE.Group();
      arm.position.set(side * .39, 1.68, .06);
      const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(.13, .65, 8, 12), bodyMat);
      sleeve.position.set(side * .09, -.25, .04);
      sleeve.rotation.z = side * -.2;
      sleeve.castShadow = sleeve.receiveShadow = true;
      arm.add(sleeve);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(.15, 16, 12), skin);
      hand.position.set(side * .19, -.65, .1);
      hand.castShadow = hand.receiveShadow = true;
      arm.add(hand);
      figure.add(arm);
      return arm;
    });
    for (const x of [-.24, .24]) {
      add(new THREE.CapsuleGeometry(.105, .68, 8, 12), this.mat(0x24384d, .38), [x, .32, .03]);
      add(new THREE.BoxGeometry(.32, .15, .46), this.mat(0x17223a, .42), [x, -.08, .14]);
    }
    add(new THREE.BoxGeometry(.54, .12, .045), goldMat, [0, 1.48, .42]);
    add(new THREE.BoxGeometry(.08, .48, .035), this.mat(0x202b6f, .34, .12), [0, 1.16, .43]);
    add(new THREE.SphereGeometry(.065, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffe6a1 }), [.13, 1.65, .43]);
    add(new THREE.BoxGeometry(.34, .62, .045), this.mat(0xe4e0d1, .32), [-.2, 1.55, .395], [0, 0, -.26]);
    add(new THREE.BoxGeometry(.34, .62, .045), this.mat(0xe4e0d1, .32), [.2, 1.55, .395], [0, 0, .26]);
    for (const y of [1.32, 1.13, .94]) {
      add(new THREE.SphereGeometry(.035, 12, 8), goldMat, [0, y, .43]);
    }
    arms.forEach((arm) => {
      for (let finger = 0; finger < 3; finger += 1) {
        const side = arm.position.x < 0 ? -1 : 1;
        const digit = new THREE.Mesh(
          new THREE.CapsuleGeometry(.035, .12, 4, 6),
          skin
        );
        digit.position.set(side * (.18 + finger * .045), -.77, .14);
        digit.rotation.z = side * -.12;
        digit.castShadow = digit.receiveShadow = true;
        arm.add(digit);
      }
    });
    group.userData.figure = figure;
    group.userData.body = body;
    group.userData.cap = cap;
    group.userData.arms = arms;
    this.scene.add(group);
    return group;
  }

  createCarr(tweed, white, gold, coral) {
    const group = new THREE.Group();
    const figure = new THREE.Group();
    figure.position.y = .12;
    group.add(figure);
    const add = (geometry, material, position, rotation) => {
      addAoUv(geometry);
      const item = new THREE.Mesh(geometry, material);
      if (position) item.position.set(...position);
      if (rotation) item.rotation.set(...rotation);
      item.castShadow = item.receiveShadow = true;
      figure.add(item);
      return item;
    };
    const skin = this.mat(0xe6bd9a, .48);
    if (!this.lowPower) {
      skin.transmission = .018;
      skin.thickness = .16;
      skin.attenuationColor = new THREE.Color(0xffc7a2);
      skin.attenuationDistance = .7;
    }
    const darkHair = this.mat(0x51483f, .66);
    const neck = add(new THREE.CylinderGeometry(.17, .2, .24, 24), skin, [0, 2.02, .015]);
    const coat = add(new THREE.CapsuleGeometry(.53, 1.02, 12, 28), tweed, [0, 1.25, 0]);
    const trousers = this.mat(0x292a3c, .58, .08);
    for (const x of [-.23, .23]) {
      add(new THREE.CapsuleGeometry(.12, .48, 6, 8), trousers, [x, .12, .02]);
      add(new THREE.BoxGeometry(.3, .15, .44), this.mat(0x242332, .54), [x, -.12, .1]);
    }
    add(new THREE.BoxGeometry(.34, .72, .05), white, [0, 1.34, .49]);
    add(new THREE.BoxGeometry(.15, .62, .045), this.mat(0x9b6545, .42, .06), [0, 1.3, .525]);
    add(new THREE.BoxGeometry(.28, .52, .055), white, [-.19, 1.48, .51], [0, 0, -.32]);
    add(new THREE.BoxGeometry(.28, .52, .055), white, [.19, 1.48, .51], [0, 0, .32]);
    add(new THREE.BoxGeometry(.34, .12, .065), gold, [-.37, 1.67, .5], [0, 0, -.45]);
    add(new THREE.BoxGeometry(.34, .12, .065), gold, [.37, 1.67, .5], [0, 0, .45]);
    const hostHead = add(new THREE.SphereGeometry(.43, 40, 28), skin, [0, 2.39, 0]);
    hostHead.scale.set(.9, 1.17, .86);
    add(new THREE.SphereGeometry(.48, 36, 20, 0, Math.PI * 2, 0, Math.PI * .55), darkHair, [0, 2.64, -.04]);
    for (const side of [-1, 1]) {
      const ear = add(new THREE.SphereGeometry(.105, 18, 12), skin, [side * .39, 2.35, -.01]);
      ear.scale.set(.58, .9, .7);
    }
    for (const x of [-.17, .17]) {
      add(new THREE.SphereGeometry(.105, 20, 14), this.mat(0xfffaf0, .24), [x, 2.42, .36]);
      add(new THREE.SphereGeometry(.053, 16, 12), this.mat(0x28324b, .26), [x, 2.42, .45]);
      add(new THREE.CapsuleGeometry(.04, .14, 5, 8), darkHair, [x, 2.57, .35], [0, 0, x < 0 ? -.12 : .12]);
    }
    const hostNose = add(new THREE.SphereGeometry(.105, 20, 14), skin, [0, 2.32, .43]);
    hostNose.scale.set(.72, .72, 1.08);
    for (const x of [-.17, .17]) {
      add(new THREE.TorusGeometry(.15, .026, 10, 28), this.mat(0x252b39, .22, .72), [x, 2.42, .42]);
    }
    add(new THREE.BoxGeometry(.12, .035, .035), this.mat(0x252b39, .22, .72), [0, 2.42, .42]);
    add(new THREE.SphereGeometry(.055, 10, 8), coral, [0, 2.11, .45]);
    add(new THREE.TorusGeometry(.09, .018, 8, 20, Math.PI), this.mat(0x784c4a, .5), [0, 2.06, .42], [0, 0, Math.PI]);
    const arms = [-1, 1].map((side) => {
      const arm = new THREE.Group();
      arm.position.set(side * .57, 1.73, .04);
      const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(.14, .78, 8, 12), tweed);
      sleeve.position.set(side * .1, -.37, .04);
      sleeve.rotation.z = side * -.14;
      sleeve.castShadow = sleeve.receiveShadow = true;
      arm.add(sleeve);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(.14, 16, 12), skin);
      hand.position.set(side * .2, -.82, .11);
      hand.castShadow = hand.receiveShadow = true;
      arm.add(hand);
      figure.add(arm);
      return arm;
    });
    arms.forEach((arm) => {
      const side = arm.position.x < 0 ? -1 : 1;
      for (let finger = 0; finger < 3; finger += 1) {
        const digit = new THREE.Mesh(
          new THREE.CapsuleGeometry(.032, .1, 4, 6),
          skin
        );
        digit.position.set(side * (.18 + finger * .04), -1.02, .13);
        digit.rotation.z = side * -.1;
        digit.castShadow = digit.receiveShadow = true;
        arm.add(digit);
      }
    });
    add(new THREE.BoxGeometry(.7, .38, .08), gold, [0, 1.72, .49]);
    add(new THREE.BoxGeometry(.72, .1, .12), white, [0, 1.42, .53]);
    add(new THREE.BoxGeometry(.19, .62, .035), this.mat(0xffdc83, .3, .45), [-.16, 1.34, .55], [0, 0, -.18]);
    add(new THREE.BoxGeometry(.19, .62, .035), this.mat(0xffdc83, .3, .45), [.16, 1.34, .55], [0, 0, .18]);
    add(new THREE.BoxGeometry(.34, .18, .07), this.mat(0x745a42, .68), [.3, 1.05, .51]);
    group.userData.figure = figure;
    group.userData.coat = coat;
    group.userData.arms = arms;
    this.scene.add(group);
    return group;
  }

  createDesk(x, purple, gold, deepGold) {
    const desk = new THREE.Group();
    desk.position.set(x, .42, 2.02);
    desk.rotation.y = x < 0 ? -.12 : .12;
    const blueGloss = new THREE.MeshPhysicalMaterial({
      color: 0x102856,
      ...makePbrMaps(.2),
      roughness: .2,
      metalness: .48,
      clearcoat: .92,
      clearcoatRoughness: .12,
      envMapIntensity: 1.3,
      aoMapIntensity: .65
    });
    const darkBody = this.mat(0x101a3c, .3, .46);
    const fascia = this.makeCurvedPanel(2.85, .68, .47, blueGloss, 40, 8);
    fascia.position.y = .03;
    desk.add(fascia);
    const inset = this.makeCurvedPanel(2.57, .46, .49, purple, 40, 6);
    inset.position.y = .055;
    desk.add(inset);

    for (const side of [-1, 1]) {
      const support = new THREE.Mesh(
        new THREE.CapsuleGeometry(.085, .57, 6, 12),
        deepGold
      );
      support.position.set(side * 1.13, -.08, -.04);
      support.castShadow = support.receiveShadow = true;
      desk.add(support);
    }

    const topPositions = [];
    const topUvs = [];
    const topIndices = [];
    const columns = 36;
    const depthRows = 10;
    for (let row = 0; row <= depthRows; row += 1) {
      const v = row / depthRows;
      for (let column = 0; column <= columns; column += 1) {
        const u = column / columns;
        const normalizedX = 2 * u - 1;
        const frontZ = .48 - .28 * normalizedX * normalizedX;
        topPositions.push((u - .5) * 2.92, .4, -.52 + v * (frontZ + .52));
        topUvs.push(u, v);
      }
    }
    for (let row = 0; row < depthRows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const a = row * (columns + 1) + column;
        const b = a + columns + 1;
        topIndices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    const topGeometry = new THREE.BufferGeometry();
    topGeometry.setAttribute("position", new THREE.Float32BufferAttribute(topPositions, 3));
    topGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(topUvs, 2));
    topGeometry.setIndex(topIndices);
    topGeometry.computeVertexNormals();
    addAoUv(topGeometry);
    const counter = new THREE.Mesh(topGeometry, blueGloss);
    counter.castShadow = counter.receiveShadow = true;
    desk.add(counter);

    const goldEdge = addGoldFresnel(this.mat(0xffcc66, .2, .78), .3);
    const trimPoints = [];
    for (let i = 0; i <= 36; i += 1) {
      const u = i / 36;
      const normalizedX = 2 * u - 1;
      trimPoints.push(new THREE.Vector3(
        (u - .5) * 2.7,
        -.22,
        .49 - .34 * normalizedX * normalizedX
      ));
    }
    const goldSweep = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(trimPoints), 48, .023, 8, false),
      goldEdge
    );
    desk.add(goldSweep);
    const lowerSweep = goldSweep.clone();
    lowerSweep.position.y = -.31;
    desk.add(lowerSweep);
    const frontScreenFrame = this.makeCurvedPanel(1.72, .57, .56, darkBody, 32, 6);
    frontScreenFrame.position.set(0, .84, .04);
    desk.add(frontScreenFrame);
    const display = this.makeCurvedPanel(
      1.56,
      .43,
      .585,
      new THREE.MeshBasicMaterial({ map: this.makeDeskScreen(), toneMapped: false }),
      32,
      6
    );
    display.position.set(0, .84, .04);
    desk.add(display);
    const screenBorderPoints = [];
    const screenW = 1.61;
    const screenH = .49;
    for (const [px, py] of [
      [-screenW / 2, -screenH / 2],
      [-screenW / 2, screenH / 2],
      [screenW / 2, screenH / 2],
      [screenW / 2, -screenH / 2],
      [-screenW / 2, -screenH / 2]
    ]) {
      const u = px / screenW + .5;
      screenBorderPoints.push(new THREE.Vector3(
        px,
        .84 + py,
        .04 + .57 * (1 - (2 * u - 1) ** 2)
      ));
    }
    desk.add(new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(screenBorderPoints), 64, .018, 8, false),
      goldEdge
    ));

    const led = new THREE.Mesh(
      new THREE.BoxGeometry(1.32, .025, .02),
      new THREE.MeshBasicMaterial({ color: 0x61e8da, toneMapped: false })
    );
    led.position.set(0, .18, .5);
    desk.add(led);
    for (const dx of [-.58, -.38, .38, .58]) {
      const button = new THREE.Mesh(
        new THREE.CylinderGeometry(.043, .043, .025, 20),
        new THREE.MeshBasicMaterial({ color: dx < 0 ? 0x68e4d1 : 0xffd778, toneMapped: false })
      );
      button.position.set(dx, .414, -.36);
      desk.add(button);
    }
    this.scene.add(desk);
  }

  createAudience() {
    const rows = this.lowPower ? 10 : 24;
    const perRow = this.lowPower ? 34 : 64;
    const count = rows * perRow;
    const people = {
      seats: new THREE.InstancedMesh(
        addAoUv(new THREE.BoxGeometry(.24, .18, .3)),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .72, metalness: .16, vertexColors: true }),
        count
      ),
      bodies: new THREE.InstancedMesh(
        addAoUv(new THREE.CapsuleGeometry(.13, .32, 5, 8)),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .86, vertexColors: true }),
        count
      ),
      heads: new THREE.InstancedMesh(
        addAoUv(new THREE.SphereGeometry(.105, 12, 8)),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .75, vertexColors: true }),
        count
      ),
      armsLeft: new THREE.InstancedMesh(
        addAoUv(new THREE.CapsuleGeometry(.045, .18, 4, 6)),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .86, vertexColors: true }),
        count
      ),
      armsRight: new THREE.InstancedMesh(
        addAoUv(new THREE.CapsuleGeometry(.045, .18, 4, 6)),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .86, vertexColors: true }),
        count
      )
    };
    const dummy = new THREE.Object3D();
    const audiencePalette = [0x33417e, 0x4c376d, 0x275f72, 0x725044, 0x526644, 0x7b456b, 0x344c61];
    const tierMaterial = this.mat(0x24294e, .46, .28);
    let lightSeed = 17;
    const random = () => {
      lightSeed = (lightSeed * 48271) % 2147483647;
      return lightSeed / 2147483647;
    };

    for (let row = 0; row < rows; row += 1) {
      const z = -4.25 - row * (this.lowPower ? .52 : .4);
      const y = .5 + row * (this.lowPower ? .19 : .115);
      const tier = new THREE.Mesh(new THREE.BoxGeometry(18, .24, .48), tierMaterial);
      tier.position.set(0, y - .34, z - .16);
      tier.receiveShadow = true;
      this.scene.add(tier);
      for (let seat = 0; seat < perRow; seat += 1) {
        const i = row * perRow + seat;
        const x = (seat - (perRow - 1) / 2) * (this.lowPower ? .38 : .25);
        const color = new THREE.Color(audiencePalette[Math.floor(random() * audiencePalette.length)]);
        const skin = new THREE.Color(random() > .5 ? 0xd7ae8c : 0x9d715b);
        const raised = random() > .82;
        const sway = (seat % 2) * .035;
        const parts = [
          ["seats", [x, y - .18, z], [1, 1, 1], color],
          ["bodies", [x, y + .17 + sway, z], [1, 1, 1], color],
          ["heads", [x, y + .59 + sway, z], [1, 1, 1], skin],
          ["armsLeft", [x - .16, y + .25 + (raised ? .08 : 0), z + .025], [1, 1, 1], color],
          ["armsRight", [x + .16, y + .25 + (raised ? .08 : 0), z + .025], [1, 1, 1], color]
        ];
        parts.forEach(([key, position, scale, tint]) => {
          dummy.position.set(...position);
          dummy.scale.set(...scale);
          dummy.rotation.set(raised ? -.24 : .13, 0, key === "armsLeft" ? .62 : key === "armsRight" ? -.62 : 0);
          dummy.updateMatrix();
          people[key].setMatrixAt(i, dummy.matrix);
          people[key].setColorAt(i, tint);
        });
      }
    }
    Object.values(people).forEach((mesh) => {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    });

    const lightCount = this.lowPower ? 360 : 2200;
    this.audienceLights = new THREE.InstancedMesh(
      new THREE.SphereGeometry(.03, 6, 4),
      new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, toneMapped: false }),
      lightCount
    );
    const lightColors = [0xffd166, 0x9be8dd, 0x9ab3ff, 0xff9a82, 0xe7d9ff];
    for (let i = 0; i < lightCount; i += 1) {
      const row = Math.floor(random() * rows);
      const seat = Math.floor(random() * perRow);
      const x = (seat - (perRow - 1) / 2) * (this.lowPower ? .38 : .25) + (random() - .5) * .12;
      const y = .75 + row * (this.lowPower ? .19 : .115) + random() * .28;
      const z = -4.3 - row * (this.lowPower ? .52 : .4);
      dummy.position.set(x, y, z);
      dummy.scale.setScalar(.58 + random() * .65);
      dummy.updateMatrix();
      this.audienceLights.setMatrixAt(i, dummy.matrix);
      this.audienceLights.setColorAt(i, new THREE.Color(lightColors[Math.floor(random() * lightColors.length)]));
    }
    this.audienceLights.instanceMatrix.needsUpdate = true;
    if (this.audienceLights.instanceColor) this.audienceLights.instanceColor.needsUpdate = true;
    this.scene.add(this.audienceLights);
  }

  createHaze() {
    const count = this.lowPower ? 48 : 240;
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
    this.drawScreen(this.answerScreen);
  }

  setBoss(isBoss) {
    this.boss = Boolean(isBoss);
    this.answerScreen = this.boss ? "חמש שאלות · שלוש לניצחון" : "השאלה הבאה";
    this.drawScreen(this.answerScreen);
  }

  setState(state) {
    this.state = state;
    this.markerTime = this.clock.elapsedTime;
    this.impactPlayed = false;
    this.marker.position.set(-1.7, 0, 1.05);
    this.marker.userData.figure.rotation.set(0, 0, 0);
    this.marker.userData.figure.scale.set(1, 1, 1);
    this.marker.userData.cap.rotation.set(0, 0, 0);
    this.carr.position.set(1.7, 0, 1.05);
    this.carr.userData.figure.rotation.set(0, 0, 0);
    this.hitStopFrames = state === "correct" && !reduceMotion ? 3 : 0;
    this.cameraOrbitTime = this.clock.elapsedTime;
    if (state === "wrong") {
      this.cameraKick = 0;
      this.screenState = "wrong";
      this.answerScreen = "נופלים וקמים";
      this.keyLight.color.set(0xff9982);
      this.spotBeams.forEach(({ material }) => material.color.set(0xff9a86));
      if (this.caustics) this.caustics.material.color.set(0xff907f);
    } else if (state === "correct") {
      this.screenState = "correct";
      this.answerScreen = "תשובה נכונה!";
      this.keyLight.color.set(0xffedb5);
      this.spotBeams.forEach(({ material }) => material.color.set(0xffe79a));
      if (this.caustics) this.caustics.material.color.set(0xb6ffd8);
    } else {
      this.screenState = "idle";
      this.answerScreen = this.boss ? "אתגר הבוס" : "השאלה הבאה";
      this.keyLight.color.set(0xffe1a3);
      this.spotBeams.forEach(({ material, startX }) => {
        material.color.set(startX < -1 ? 0x8c7dff : startX > 1 ? 0x6ba7ff : 0xffdc89);
      });
      if (this.caustics) this.caustics.material.color.set(0x8bbfff);
    }
    this.drawScreen(this.answerScreen);
  }

  createImpactEffect() {
    if (this.impactParticles) this.scene.remove(this.impactParticles.object);
    if (this.fallTrail) this.scene.remove(this.fallTrail.object);
    const originX = this.marker.position.x - .14;
    const originZ = this.marker.position.z + .08;
    const count = this.lowPower ? 20 : 54;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = originX + (Math.random() - .5) * .32;
      positions[i * 3 + 1] = .07 + Math.random() * .1;
      positions[i * 3 + 2] = originZ + (Math.random() - .5) * .34;
      velocities[i * 3] = (Math.random() - .5) * 1.7;
      velocities[i * 3 + 1] = .55 + Math.random() * 1.65;
      velocities[i * 3 + 2] = (Math.random() - .5) * 1.2;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color: 0xffe6b0,
      size: this.lowPower ? .065 : .085,
      transparent: true,
      opacity: .96,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false
    });
    const object = new THREE.Points(geometry, material);
    this.scene.add(object);
    this.impactParticles = { object, velocities, started: this.clock.elapsedTime, duration: .78 };
    const trailPoints = [
      new THREE.Vector3(this.marker.position.x, 3.55, originZ),
      new THREE.Vector3(this.marker.position.x - .18, 2.85, originZ + .03),
      new THREE.Vector3(this.marker.position.x - .43, 2.04, originZ + .08),
      new THREE.Vector3(this.marker.position.x - .69, 1.05, originZ + .13),
      new THREE.Vector3(this.marker.position.x - .77, .12, originZ + .16)
    ];
    const trailGeometry = new THREE.BufferGeometry().setFromPoints(
      new THREE.CatmullRomCurve3(trailPoints).getPoints(18)
    );
    const trailMaterial = new THREE.LineBasicMaterial({
      color: 0xffd77d, transparent: true, opacity: .72, depthWrite: false,
      blending: THREE.AdditiveBlending, toneMapped: false
    });
    const trail = new THREE.Line(trailGeometry, trailMaterial);
    this.scene.add(trail);
    this.fallTrail = { object: trail, started: this.clock.elapsedTime, duration: .52 };
    this.impactGlow = this.addGlow(originX, .14, originZ, 1.45, .8, 0xffc971);
    this.impactGlow.userData.started = this.clock.elapsedTime;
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
    const aspect = width / height;
    const portrait = aspect < .65;
    this.camera.aspect = aspect;
    this.camera.fov = portrait ? 60 : 47;
    this.cameraBaseZ = portrait ? 17 : aspect < 1 ? 10.1 : 8.8;
    this.cameraTargetY = portrait ? 2.45 : 2.35;
    this.camera.position.z = this.cameraBaseZ;
    this.camera.position.y = this.cameraTargetY + (portrait ? 3.4 : 1.7);
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.lowPower ? 1.15 : 1.6));
    this.renderer.setSize(width, height, false);
    if (this.composer) this.composer.setSize(width, height);
  }

  animate = () => {
    if (!this.isVisible) {
      this.renderFrame = null;
      return;
    }
    const dt = Math.min(.033, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;
    if (this.hitStopFrames > 0) {
      this.hitStopFrames -= 1;
      this.renderScene(dt);
      this.renderFrame = requestAnimationFrame(this.animate);
      return;
    }

    if (!reduceMotion) {
      this.marker.userData.body.scale.y = 1 + Math.sin(elapsed * 2.2) * .009;
      this.marker.userData.arms[0].rotation.z = Math.sin(elapsed * 1.4) * .035;
      this.marker.userData.arms[1].rotation.z = Math.sin(elapsed * 1.4 + .8) * -.035;
      this.carr.userData.figure.rotation.z = Math.sin(elapsed * 1.05) * .006;
      this.carr.userData.coat.rotation.z = Math.sin(elapsed * 1.45) * .012;
      this.carr.userData.arms[0].rotation.z = Math.sin(elapsed * 1.25) * .025;
      this.carr.userData.arms[1].rotation.z = Math.sin(elapsed * 1.25 + .8) * -.025;
      this.backScreen.rotation.y = Math.sin(elapsed * .24) * .012;
      if (this.haze) this.haze.rotation.y += dt * .025;
      if (this.causticsTexture) this.causticsTexture.offset.x = (elapsed * .012) % 1;
      if (this.cameraKick > 0) this.cameraKick = Math.max(0, this.cameraKick - dt);
      this.spotBeams.forEach(({ mesh, startX, angle }, index) => {
        mesh.position.x = startX + Math.sin(elapsed * .26 + index * 1.5) * .58;
        mesh.rotation.z = angle + Math.sin(elapsed * .2 + index) * .08;
      });
    }

    if (reduceMotion && (this.state === "wrong" || this.state === "correct")) {
      this.marker.rotation.z = 0;
      this.marker.position.y = 0;
      this.state = "idle";
    } else if (this.state === "wrong") {
      const t = elapsed - this.markerTime;
      const figure = this.marker.userData.figure;
      const [leftArm, rightArm] = this.marker.userData.arms;
      if (t < .23) {
        const anticipate = easeOutCubic(t / .23);
        figure.scale.y = 1 - anticipate * .055;
        figure.rotation.z = -.025 * anticipate;
        leftArm.rotation.z = -.28 * anticipate;
        rightArm.rotation.z = .3 * anticipate;
        this.marker.userData.cap.rotation.z = -.06 * anticipate;
      } else if (t < .51) {
        const fall = easeInCubic((t - .23) / .28);
        figure.scale.y = .945 + fall * .03;
        figure.rotation.z = 1.28 * fall;
        leftArm.rotation.z = -.28 + fall * .72;
        rightArm.rotation.z = .3 - fall * .9;
        this.marker.userData.cap.rotation.z = -.06 + fall * .2;
      } else if (t < .86) {
        const recoil = easeOutCubic((t - .51) / .35);
        figure.rotation.z = 1.28 - recoil * .13;
        figure.scale.x = 1 - Math.sin(recoil * Math.PI) * .05;
        figure.scale.y = .975 + Math.sin(recoil * Math.PI) * .035;
        leftArm.rotation.z = .44 - recoil * .2;
        rightArm.rotation.z = -.6 + recoil * .18;
        this.marker.userData.cap.rotation.z = .14 * Math.sin(recoil * Math.PI);
      } else if (t < 1.55) {
        const rise = easeOutCubic((t - .86) / .69);
        figure.rotation.z = 1.15 * (1 - rise) - .07 * Math.sin(rise * Math.PI);
        figure.scale.set(1, .98 + rise * .02, 1);
        leftArm.rotation.z = .24 * (1 - rise) - .38 * rise;
        rightArm.rotation.z = -.42 * (1 - rise) + .36 * rise;
        this.marker.userData.cap.rotation.z = -.09 * (1 - rise);
      } else {
        figure.rotation.z = 0;
        figure.scale.set(1, 1, 1);
        this.marker.userData.cap.rotation.set(0, 0, 0);
        leftArm.rotation.z = Math.sin(elapsed * 1.4) * .035;
        rightArm.rotation.z = Math.sin(elapsed * 1.4 + .8) * -.035;
        this.state = "idle";
      }
      if (t >= .49 && !this.impactPlayed) {
        this.impactPlayed = true;
        this.cameraKick = reduceMotion ? 0 : .16;
        if (!reduceMotion) {
          this.hitStopFrames = 3;
          this.createImpactEffect();
        }
      }
    } else if (this.state === "correct") {
      const t = elapsed - this.markerTime;
      const figure = this.marker.userData.figure;
      const [leftArm, rightArm] = this.marker.userData.arms;
      this.carr.userData.arms[0].rotation.z = -.48 * Math.min(1, t * 5);
      this.carr.userData.arms[1].rotation.z = .38 * Math.min(1, t * 5);
      if (t < .2) {
        figure.scale.y = 1 - easeOutCubic(t / .2) * .08;
        leftArm.rotation.z = -.4;
        rightArm.rotation.z = .42;
      } else if (t < .72) {
        const jump = Math.sin(((t - .2) / .52) * Math.PI);
        this.marker.position.y = jump * .38;
        figure.rotation.z = -.09 * jump;
        figure.scale.y = 1 + jump * .045;
        leftArm.rotation.z = -.9;
        rightArm.rotation.z = .92;
        this.marker.userData.cap.rotation.z = Math.sin(t * 14) * .08;
      } else if (t < 1.08) {
        const land = easeOutCubic((t - .72) / .36);
        this.marker.position.y = (1 - land) * .06;
        figure.scale.set(1, 1 - Math.sin(land * Math.PI) * .07, 1);
        figure.rotation.z = .025 * (1 - land);
        leftArm.rotation.z = -.65 * (1 - land);
        rightArm.rotation.z = .72 * (1 - land);
      } else {
        this.marker.position.y = 0;
        figure.rotation.z = 0;
        figure.scale.set(1, 1, 1);
        this.marker.userData.cap.rotation.set(0, 0, 0);
        leftArm.rotation.z = Math.sin(elapsed * 1.4) * .035;
        rightArm.rotation.z = Math.sin(elapsed * 1.4 + .8) * -.035;
        this.carr.userData.arms[0].rotation.z = Math.sin(elapsed * 1.25) * .025;
        this.carr.userData.arms[1].rotation.z = Math.sin(elapsed * 1.25 + .8) * -.025;
        this.state = "idle";
      }
    }

    if (this.impactParticles) {
      const particleAge = (elapsed - this.impactParticles.started) / this.impactParticles.duration;
      const positions = this.impactParticles.object.geometry.attributes.position;
      const { velocities } = this.impactParticles;
      for (let i = 0; i < positions.count; i += 1) {
        const offset = i * 3;
        positions.setX(i, positions.getX(i) + velocities[offset] * dt);
        positions.setY(i, positions.getY(i) + velocities[offset + 1] * dt);
        positions.setZ(i, positions.getZ(i) + velocities[offset + 2] * dt);
        velocities[offset + 1] -= dt * 2.2;
      }
      positions.needsUpdate = true;
      this.impactParticles.object.material.opacity = Math.max(0, 1 - particleAge);
      if (particleAge >= 1) {
        this.scene.remove(this.impactParticles.object);
        this.impactParticles.object.geometry.dispose();
        this.impactParticles.object.material.dispose();
        this.impactParticles = null;
      }
    }
    if (this.fallTrail) {
      const trailAge = (elapsed - this.fallTrail.started) / this.fallTrail.duration;
      this.fallTrail.object.material.opacity = Math.max(0, .72 * (1 - trailAge));
      if (trailAge >= 1) {
        this.scene.remove(this.fallTrail.object);
        this.fallTrail.object.geometry.dispose();
        this.fallTrail.object.material.dispose();
        this.fallTrail = null;
      }
    }
    if (this.impactGlow) {
      const glowAge = elapsed - this.impactGlow.userData.started;
      this.impactGlow.material.opacity = Math.max(0, .8 * (1 - glowAge / .55));
      if (glowAge >= .55) {
        this.scene.remove(this.impactGlow);
        this.impactGlow.material.dispose();
        this.impactGlow = null;
      }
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

    if (this.markerShadow) {
      const lift = Math.max(0, this.marker.position.y);
      this.markerShadow.material.opacity = .8 * (1 - Math.min(.72, lift * 1.1));
      this.markerShadow.scale.set(1 + lift * .3, 1 + lift * .2, 1);
    }

    const kick = this.cameraKick ? Math.sin(elapsed * 18) * this.cameraKick : 0;
    const intro = reduceMotion ? 0 : Math.max(0, 1 - elapsed / 2.6);
    const orbit = reduceMotion ? 0 : Math.sin(elapsed * .42) * .1;
    const transition = Math.max(0, 1 - (elapsed - (this.cameraOrbitTime || 0)) / .8);
    const targetX = this.cameraBaseX + orbit + Math.sin(elapsed * 1.6) * .22 * transition + kick;
    const targetZ = this.cameraBaseZ - intro * .42 - (this.boss ? .3 : this.state === "correct" ? .16 : 0);
    this.camera.position.x += (targetX - this.camera.position.x) * .1;
    this.camera.position.z += (targetZ - this.camera.position.z) * .045;
    this.camera.lookAt(0, this.cameraTargetY, 0);
    this.renderScene(dt);
    this.renderFrame = requestAnimationFrame(this.animate);
  };

  renderScene(dt) {
    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }
}

const studios = new Map();

function initStudio(container) {
  if (!container || studios.has(container)) return;
  try {
    studios.set(container, new QuizShowStudio(container));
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
  const topic = pickTopic(detail.text || "");
  studios.forEach((studio) => {
    studio.setBoss(Boolean(detail.isBoss));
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
  const name = document.querySelector(".speaker-name");
  if (name) name.textContent = "א.ה. קאר";
  studios.forEach((studio) => studio.setState(detail.correct ? "correct" : "wrong"));
  if (detail.correct) studios.forEach((studio) => studio.confetti());
});

window.addEventListener("battle-answer", (event) => {
  const correct = Boolean(event.detail?.correct);
  studios.forEach((studio) => studio.setState(correct ? "correct" : "wrong"));
  if (correct) studios.forEach((studio) => studio.confetti());
});

window.addEventListener("battle-load", (event) => {
  const isBoss = Boolean(event.detail?.final);
  studios.forEach((studio) => studio.setBoss(isBoss));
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
