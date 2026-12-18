import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createTextures } from './textures.js';
import { createMaterials } from './materials.js';
import { buildEnvironment, placeCelestial } from './environment.js';
import { buildCabin } from './cabin.js';
import { buildNature } from './nature.js';
import { gradeShader } from './shaders.js';
import { clamp, easeInOutCubic, easeOutCubic, lerp } from './utils.js';

const COLOR_KEYS = [
  'skyTop', 'skyMid', 'skyHorizon', 'skyGlow', 'skyAurora', 'fogColor',
  'hemiSky', 'hemiGround', 'keyColor', 'fillColor', 'smokeColor', 'mistColor', 'waterDeep',
];
const VECTOR_KEYS = ['keyPos', 'fillPos', 'glowDir'];

const MOOD_DEFS = {
  dusk: {
    label: '暮色',
    skyTop: '#041821', skyMid: '#153f4b', skyHorizon: '#456b70', skyGlow: '#d59062', skyAurora: '#20c7ad',
    glowDir: [0.32, 0, -0.88],
    fogColor: '#173a3c', fogDensity: 0.0145,
    hemiSky: '#7fa5b0', hemiGround: '#201b15', hemiIntensity: 1.25,
    keyColor: '#9bc9e5', keyIntensity: 2.7, keyPos: [11, 16, -8],
    fillColor: '#819ca8', fillIntensity: 0.85, fillPos: [-9, 8, 12],
    exposure: 1.14,
    stars: 0.5, fireflies: 0.95,
    windowMul: 1.0, lanternMul: 1.0, warmMul: 1.0, glowSprites: 1.0, glowLights: 1.0,
    moonMul: 0.92, haloOpacity: 0.2, cloudMul: 0.95,
    smokeOpacity: 0.22, smokeColor: '#b9c4c9', mistMul: 0.9, mistColor: '#9fc5bf',
    gradeWarmth: 0.05, waterDeep: '#08262a', waterReflectivity: 1.0,
  },
  night: {
    label: '月夜',
    skyTop: '#010711', skyMid: '#081b2c', skyHorizon: '#193746', skyGlow: '#5e7790', skyAurora: '#2edfbe',
    glowDir: [0.35, 0, -0.86],
    fogColor: '#0a202b', fogDensity: 0.016,
    hemiSky: '#577c9e', hemiGround: '#101514', hemiIntensity: 0.8,
    keyColor: '#8db8e2', keyIntensity: 2.25, keyPos: [11, 16, -9],
    fillColor: '#6d8fa8', fillIntensity: 0.55, fillPos: [-9, 8, 12],
    exposure: 1.1,
    stars: 1.0, fireflies: 1.15,
    windowMul: 1.13, lanternMul: 1.07, warmMul: 1.15, glowSprites: 1.18, glowLights: 1.1,
    moonMul: 1.02, haloOpacity: 0.27, cloudMul: 0.8,
    smokeOpacity: 0.19, smokeColor: '#a7b6c2', mistMul: 0.8, mistColor: '#7fa6b3',
    gradeWarmth: -0.03, waterDeep: '#041a23', waterReflectivity: 1.0,
  },
  dawn: {
    label: '晨雾',
    skyTop: '#1c3f53', skyMid: '#607f8c', skyHorizon: '#b7a08e', skyGlow: '#f2b17b', skyAurora: '#86cec0',
    glowDir: [-0.4, 0, -0.86],
    fogColor: '#7c9894', fogDensity: 0.019,
    hemiSky: '#b6c7bf', hemiGround: '#3a3127', hemiIntensity: 1.35,
    keyColor: '#ffe2bc', keyIntensity: 2.1, keyPos: [-8, 12, 9],
    fillColor: '#8da5b2', fillIntensity: 0.65, fillPos: [8, 10, -5],
    exposure: 1.05,
    stars: 0.03, fireflies: 0.25,
    windowMul: 0.72, lanternMul: 0.52, warmMul: 0.58, glowSprites: 0.55, glowLights: 0.5,
    moonMul: 0.58, haloOpacity: 0.11, cloudMul: 0.45,
    smokeOpacity: 0.23, smokeColor: '#d0c6b8', mistMul: 0.95, mistColor: '#c6c8b8',
    gradeWarmth: 0.45, waterDeep: '#143336', waterReflectivity: 0.95,
  },
};

function makeMoodState(def) {
  const state = {};
  Object.keys(def).forEach((key) => {
    if (COLOR_KEYS.includes(key)) state[key] = new THREE.Color(def[key]);
    else if (VECTOR_KEYS.includes(key)) state[key] = new THREE.Vector3(...def[key]);
    else if (typeof def[key] === 'number') state[key] = def[key];
  });
  return state;
}

function cloneMoodState(state) {
  const copy = {};
  Object.keys(state).forEach((key) => {
    const value = state[key];
    if (value && value.isColor) copy[key] = value.clone();
    else if (value && value.isVector3) copy[key] = value.clone();
    else copy[key] = value;
  });
  return copy;
}

function lerpMoodState(out, from, to, t) {
  Object.keys(to).forEach((key) => {
    const a = from[key];
    const b = to[key];
    if (b && b.isColor) out[key].copy(a).lerp(b, t);
    else if (b && b.isVector3) out[key].copy(a).lerp(b, t);
    else out[key] = lerp(a, b, t);
  });
}

export class MosslightWorld {
  constructor(canvas) {
    this.canvas = canvas;
    this.width = Math.max(1, window.innerWidth);
    this.height = Math.max(1, window.innerHeight);
    this.quality = {
      mobile: window.matchMedia('(max-width: 820px), (pointer: coarse)').matches,
      reflectionSize: 1024,
      shadowSize: 2048,
    };
    if (this.quality.mobile) {
      this.quality.reflectionSize = 512;
      this.quality.shadowSize = 1024;
    }
    this.pixelRatio = Math.min(
      window.devicePixelRatio || 1,
      this.quality.mobile ? 1.25 : 1.6,
    );
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.elapsed = 0;
    this.lastFrame = 0;
    this.mode = 'home';
    this.hasInteracted = false;
    this.lastUserInteraction = 0;
    this.autoWander = false;
    this.autoWanderBase = null;
    this.onAutoWanderChange = null;
    this.tween = null;
    this.focusBase = null;
    this.focusStart = 0;
    this.frameCallback = null;
    this.debug = {};
    this._resizeDebounce = 0;

    this.moodStates = {};
    Object.entries(MOOD_DEFS).forEach(([name, def]) => {
      this.moodStates[name] = makeMoodState(def);
    });
    this.moodName = 'dusk';
    this.moodCurrent = cloneMoodState(this.moodStates.dusk);
    this.moodTween = null;

    this._initRenderer();
    this._initCameraAndControls();
    this._initPost();
    this._bindEvents();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      alpha: false,
      stencil: false,
      depth: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.setClearColor(0x061519, 1);
  }

  _initCameraAndControls() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x173a3c, 0.0145);
    this.camera = new THREE.PerspectiveCamera(32, this.width / this.height, 0.1, 300);
    this.camera.position.set(10.4, 5.25, 19.8);
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.enablePan = false;
    this.controls.rotateSpeed = 0.46;
    this.controls.zoomSpeed = 0.68;
    this.controls.minDistance = 8;
    this.controls.maxDistance = 30;
    this.controls.minPolarAngle = 0.74;
    this.controls.maxPolarAngle = 1.49;
    this.controls.enabled = false;
    this.controls.addEventListener('start', () => {
      this.hasInteracted = true;
      this.lastUserInteraction = performance.now();
      if (this.autoWander) {
        this.autoWander = false;
        this.autoWanderBase = null;
        if (this.onAutoWanderChange) this.onAutoWanderChange(false);
      }
    });
    this.controls.addEventListener('end', () => {
      this.lastUserInteraction = performance.now();
    });
  }

  _initPost() {
    const target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      depthBuffer: true,
      samples: this.quality.mobile ? 2 : 4,
    });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(this.width, this.height);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(this.width, this.height),
      0.46,
      0.72,
      0.84,
    );
    this.gradePass = new ShaderPass(gradeShader);
    this.outputPass = new OutputPass();
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.gradePass);
    this.composer.addPass(this.outputPass);
  }

  _bindEvents() {
    this._onVisibility = () => {
      this.lastFrame = performance.now();
    };
    document.addEventListener('visibilitychange', this._onVisibility);
  }

  async init(onProgress = () => {}) {
    const ctx = this.ctx = {
      scene: this.scene,
      camera: this.camera,
      renderer: this.renderer,
      quality: this.quality,
      pixelRatio: this.pixelRatio,
      textures: null,
      materials: null,
      updaters: [],
      warmLights: [],
      glowLights: [],
      windowGlowMaterials: [],
      windowGlowBase: [],
      anchors: {},
      shared: {},
    };
    onProgress(0.08);
    ctx.textures = createTextures();
    ctx.tex = ctx.textures;
    ctx.materials = createMaterials(ctx.textures);
    ctx.pixelRatio = this.renderer.getPixelRatio();
    onProgress(0.24);

    this.lights = this._buildLights(ctx);
    onProgress(0.34);
    buildEnvironment(ctx);
    onProgress(0.56);
    const root = new THREE.Group();
    root.name = 'mosslight-clearings';
    this.scene.add(root);
    this.root = root;
    buildCabin(ctx, root);
    onProgress(0.76);
    buildNature(ctx, root);
    onProgress(0.94);

    this.baseColors = {
      windowMain: ctx.materials.windowMain.color.clone(),
      windowTower: ctx.materials.windowTower.color.clone(),
      windowSmall: ctx.materials.windowSmall.color.clone(),
      lanternGlass: ctx.materials.lanternGlass.color.clone(),
      lanternCore: ctx.materials.lanternCore.color.clone(),
      moon: ctx.moonMaterial.color.clone(),
    };
    this.anchors = ctx.anchors;
    this.homeView = this.getHomeView();
    placeCelestial(ctx, this.homeView, this.width / this.height);
    this._applyMood(this.moodCurrent, true);
    this._setCameraImmediate(this.homeView);
    this.mode = 'home';
    this.controls.enabled = false;

    // Build everything once, then freeze shadows except on mood changes.
    this.scene.updateMatrixWorld(true);
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.compile(this.scene, this.camera);
    this.composer.render(0.016);
    onProgress(1);

    this.lastFrame = performance.now();
    this.renderer.setAnimationLoop(() => this._tick());
    return this;
  }

  _buildLights(ctx) {
    const hemi = new THREE.HemisphereLight(0x7fa5b0, 0x201b15, 1.25);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0x9bc9e5, 2.7);
    key.position.set(11, 16, -8);
    key.target.position.set(0, 2, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(this.quality.shadowSize, this.quality.shadowSize);
    key.shadow.camera.left = -18;
    key.shadow.camera.right = 18;
    key.shadow.camera.top = 19;
    key.shadow.camera.bottom = -13;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 70;
    key.shadow.bias = -0.00035;
    key.shadow.normalBias = 0.035;
    key.shadow.radius = 3;
    this.scene.add(key, key.target);

    const fill = new THREE.DirectionalLight(0x819ca8, 0.85);
    fill.position.set(-9, 8, 12);
    fill.target.position.set(0, 2.2, 0);
    this.scene.add(fill, fill.target);
    this.keyLight = key;
    this.fillLight = fill;
    this.hemiLight = hemi;
    return { hemi, key, fill };
  }

  _applyMood(state, immediate = false) {
    const ctx = this.ctx;
    const u = ctx.skyUniforms;
    u.uTopColor.value.copy(state.skyTop);
    u.uMidColor.value.copy(state.skyMid);
    u.uHorizonColor.value.copy(state.skyHorizon);
    u.uGlowColor.value.copy(state.skyGlow);
    u.uAuroraColor.value.copy(state.skyAurora);
    u.uGlowDir.value.copy(ctx.celestialAzimuth ?? state.glowDir).normalize();

    this.scene.fog.color.copy(state.fogColor);
    this.scene.fog.density = state.fogDensity;
    this.renderer.setClearColor(state.fogColor, 1);
    this.renderer.toneMappingExposure = state.exposure;

    this.hemiLight.color.copy(state.hemiSky);
    this.hemiLight.groundColor.copy(state.hemiGround);
    this.hemiLight.intensity = state.hemiIntensity;
    this.keyLight.color.copy(state.keyColor);
    this.keyLight.intensity = state.keyIntensity;
    this.keyLight.position.copy(state.keyPos);
    this.fillLight.color.copy(state.fillColor);
    this.fillLight.intensity = state.fillIntensity;
    this.fillLight.position.copy(state.fillPos);

    const mats = ctx.materials;
    mats.windowMain.color.copy(this.baseColors.windowMain).multiplyScalar(state.windowMul);
    mats.windowTower.color.copy(this.baseColors.windowTower).multiplyScalar(state.windowMul);
    mats.windowSmall.color.copy(this.baseColors.windowSmall).multiplyScalar(state.windowMul);
    mats.lanternGlass.color.copy(this.baseColors.lanternGlass).multiplyScalar(state.lanternMul);
    mats.lanternCore.color.copy(this.baseColors.lanternCore).multiplyScalar(state.lanternMul);

    ctx.windowGlowMaterials.forEach((material, i) => {
      material.opacity = ctx.windowGlowBase[i] * state.glowSprites;
    });
    ctx.warmLights.forEach((light) => {
      light.intensity = light.userData.baseIntensity * state.warmMul;
    });
    ctx.glowLights.forEach((light) => {
      light.intensity = light.userData.baseIntensity * state.glowLights;
    });

    ctx.starMaterial.uniforms.uOpacity.value = state.stars;
    ctx.fireflyMaterial.uniforms.uIntensity.value = state.fireflies;
    ctx.moonMaterial.color.copy(this.baseColors.moon).multiplyScalar(state.moonMul);
    ctx.moonHaloMaterial.opacity = state.haloOpacity;

    ctx.mistSprites.forEach((sprite) => {
      sprite.material.opacity = sprite.userData.baseOpacity * state.mistMul;
      sprite.material.color.copy(state.mistColor);
    });
    ctx.cloudSprites.forEach((sprite) => {
      sprite.material.opacity = sprite.userData.baseOpacity * state.cloudMul;
    });
    ctx.smokeUniforms.uOpacity.value = state.smokeOpacity;
    ctx.smokeUniforms.uColor.value.copy(state.smokeColor);
    ctx.smokeUniforms.uWind.value.set(0.52 + state.glowDir.x * 0.15, 0, 0.2);
    ctx.waterUniforms.uDeepColor.value.copy(state.waterDeep);
    ctx.waterUniforms.uFogColor.value.copy(state.fogColor);
    ctx.waterUniforms.uFogDensity.value = state.fogDensity;
    ctx.waterUniforms.uReflectivity.value = state.waterReflectivity;
    this.gradePass.uniforms.uWarmth.value = state.gradeWarmth;

    if (!immediate) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  setMood(name, { immediate = false, duration = 1.9 } = {}) {
    if (!this.moodStates[name]) return;
    if (immediate || name === this.moodName) {
      this.moodCurrent = cloneMoodState(this.moodStates[name]);
      this.moodName = name;
      this.moodTween = null;
      this._applyMood(this.moodCurrent, true);
      this.renderer.shadowMap.needsUpdate = true;
      return;
    }
    this.moodTween = {
      from: cloneMoodState(this.moodCurrent),
      to: this.moodStates[name],
      elapsed: 0,
      duration,
    };
    this.moodName = name;
  }

  getHomeView() {
    const aspect = this.width / this.height;
    if (aspect < 0.82) {
      return {
        pos: new THREE.Vector3(10.0, 8.6, 30.5),
        target: new THREE.Vector3(0.85, 2.4, 0.1),
        fov: 42,
      };
    }
    if (aspect < 1.25) {
      return {
        pos: new THREE.Vector3(11.5, 6.2, 22.5),
        target: new THREE.Vector3(-0.3, 3.3, 0.1),
        fov: 35,
      };
    }
    return {
      pos: new THREE.Vector3(11.95, 5.62, 22.55),
      target: new THREE.Vector3(-0.65, 3.12, 0.15),
      fov: 32,
    };
  }

  _setCameraImmediate(view) {
    this.camera.position.copy(view.pos);
    this.camera.fov = view.fov;
    this.camera.updateProjectionMatrix();
    this.controls.target.copy(view.target);
    this.camera.lookAt(view.target);
    this.camera.updateMatrixWorld();
  }

  _applyHomeConstraints() {
    const target = this.controls.target;
    const az = Math.atan2(this.camera.position.x - target.x, this.camera.position.z - target.z);
    const polar = Math.atan2(
      Math.hypot(this.camera.position.x - target.x, this.camera.position.z - target.z),
      this.camera.position.y - target.y,
    );
    this.controls.minAzimuthAngle = az - 0.82;
    this.controls.maxAzimuthAngle = az + 0.82;
    this.controls.minPolarAngle = Math.max(0.72, polar - 0.29);
    this.controls.maxPolarAngle = Math.min(1.49, polar + 0.25);
  }

  startIntro(duration = 3600) {
    const home = this.homeView;
    const travel = duration <= 0 || this.reducedMotion;
    this.mode = 'home';
    if (travel) {
      this._setCameraImmediate(home);
      this.controls.enabled = true;
      this._applyHomeConstraints();
      this.controls.update();
      return;
    }
    const offset = home.pos.clone().sub(home.target);
    const fromPos = home.target.clone().add(offset.clone().multiplyScalar(1.1)).add(new THREE.Vector3(0.6, 1.25, 0.8));
    this._setCameraImmediate({ pos: fromPos, target: home.target.clone(), fov: home.fov + 1.2 });
    this.controls.enabled = false;
    this.flyTo({ pos: home.pos.clone(), target: home.target.clone(), fov: home.fov }, {
      duration,
      mode: 'intro',
      easing: easeOutCubic,
    });
  }

  flyTo(view, options = {}) {
    const { duration = 1800, mode = 'focus', easing = easeInOutCubic } = options;
    if (this.autoWander) {
      this.autoWander = false;
      this.autoWanderBase = null;
      if (this.onAutoWanderChange) this.onAutoWanderChange(false);
    }
    this.tween = {
      fromPos: this.camera.position.clone(),
      toPos: view.pos.clone(),
      fromTarget: this.controls.target.clone(),
      toTarget: view.target.clone(),
      fromFov: this.camera.fov,
      toFov: view.fov ?? this.camera.fov,
      elapsed: 0,
      duration: Math.max(0.0001, duration / 1000),
      mode,
      easing,
    };
    this.controls.enabled = false;
    if (mode === 'focus') {
      this.mode = 'focus';
      this.focusBase = {
        pos: view.pos.clone(),
        target: view.target.clone(),
        fov: view.fov ?? this.camera.fov,
      };
    } else {
      this.mode = 'home';
    }
  }

  resetHome(duration = 1800) {
    this.hasInteracted = false;
    const view = this.getHomeView();
    this.homeView = view;
    this.flyTo(view, { duration, mode: 'home', easing: easeInOutCubic });
  }

  focusView(view, duration = 1900) {
    this.flyTo(view, { duration, mode: 'focus', easing: easeInOutCubic });
  }

  setAutoWander(enabled) {
    const canWander = enabled
      && this.mode === 'home'
      && this.controls.enabled
      && !this.tween
      && !this.reducedMotion;
    this.autoWander = Boolean(canWander);
    if (this.autoWander) {
      this.autoWanderBase = {
        offset: this.camera.position.clone().sub(this.controls.target),
        target: this.controls.target.clone(),
        start: performance.now(),
      };
    } else {
      this.autoWanderBase = null;
    }
    if (this.onAutoWanderChange) this.onAutoWanderChange(this.autoWander);
    return this.autoWander;
  }

  _tick() {
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) / 1000));
    this.lastFrame = now;
    this.elapsed = now / 1000;
    const ctx = this.ctx;

    // Time-based tween for the camera.
    if (this.tween) {
      this.tween.elapsed += dt;
      const p = clamp(this.tween.elapsed / this.tween.duration, 0, 1);
      const e = this.tween.easing(p);
      this.camera.position.lerpVectors(this.tween.fromPos, this.tween.toPos, e);
      this.controls.target.lerpVectors(this.tween.fromTarget, this.tween.toTarget, e);
      this.camera.fov = lerp(this.tween.fromFov, this.tween.toFov, e);
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.controls.target);
      if (p >= 1) {
        const finished = this.tween;
        this.tween = null;
        if (finished.mode === 'home' || finished.mode === 'intro') {
          this.mode = 'home';
          this.controls.enabled = true;
          this._applyHomeConstraints();
          this.controls.update();
        } else {
          this.mode = 'focus';
          this.focusStart = now;
          this.controls.enabled = false;
        }
      }
    } else if (this.mode === 'home' && this.controls.enabled) {
      if (this.autoWander && this.autoWanderBase) {
        const base = this.autoWanderBase;
        const secs = (now - base.start) / 1000;
        const yaw = Math.sin(secs * 0.28) * 0.17;
        const offset = base.offset.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
        this.camera.position.copy(base.target).add(offset);
      }
      // Barely perceptible breathing drift once the guest has stopped
      // exploring. It stops the moment they touch the scene again.
      const idle = (now - this.lastUserInteraction) / 1000;
      if (!this.autoWander && !this.hasInteracted && idle > 2.8 && !this.reducedMotion) {
        const drift = 0.0000105 * Math.cos(now * 0.00017);
        const tgt = this.controls.target;
        this.camera.position.sub(tgt).applyAxisAngle(new THREE.Vector3(0, 1, 0), drift).add(tgt);
      }
      this.controls.update();
    } else if (this.mode === 'focus' && this.focusBase) {
      const base = this.focusBase;
      const secs = Math.max(0, (now - this.focusStart) / 1000);
      if (this.reducedMotion) {
        this.camera.position.copy(base.pos);
      } else {
        const yaw = Math.sin(secs * 0.28) * 0.022;
        this.camera.position.copy(base.pos).sub(base.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).add(base.target);
        this.camera.position.y += Math.sin(secs * 0.42 + 0.7) * 0.045;
      }
      this.camera.lookAt(base.target);
    }

    // Smooth mood cross-fade.
    if (this.moodTween) {
      this.moodTween.elapsed += dt;
      const p = clamp(this.moodTween.elapsed / this.moodTween.duration, 0, 1);
      const e = easeInOutCubic(p);
      lerpMoodState(this.moodCurrent, this.moodTween.from, this.moodTween.to, e);
      this._applyMood(this.moodCurrent);
      if (p >= 1) {
        this.moodTween = null;
        this.renderer.shadowMap.needsUpdate = true;
      }
    }

    // Animate water, smoke, lanterns, fireflies, mist and all the other
    // tiny lives of the clearing.
    for (let i = 0; i < ctx.updaters.length; i += 1) {
      ctx.updaters[i](this.elapsed, dt);
    }
    this.gradePass.uniforms.uTime.value = this.elapsed;
    ctx.skyUniforms.uTime.value = this.elapsed;

    this.composer.render(dt);
    if (this.frameCallback) this.frameCallback(this);
  }

  resize(width, height) {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    const newHome = this.getHomeView();
    this.homeView = newHome;
    placeCelestial(this.ctx, newHome, w / h);
    if (this.mode === 'home' && !this.tween && !this.hasInteracted) {
      this._setCameraImmediate(newHome);
      this._applyHomeConstraints();
      this.controls.update();
    }
  }

  projectPoint(point) {
    const v = point.clone().project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * this.width,
      y: (-v.y * 0.5 + 0.5) * this.height,
      visible: v.z > -1 && v.z < 1,
    };
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    document.removeEventListener('visibilitychange', this._onVisibility);
    this.controls.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
