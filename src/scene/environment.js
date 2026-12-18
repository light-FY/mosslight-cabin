import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import {
  TAU,
  clamp,
  fbm,
  lerp,
  mulberry32,
  smoothstep,
} from './utils.js';
import {
  skyVertex,
  skyFragment,
  starsVertex,
  starsFragment,
  reflectorWaterVertex,
  reflectorWaterFragment,
  fireflyVertex,
  fireflyFragment,
  smokeVertex,
  smokeFragment,
} from './shaders.js';
import { createFloatingLotus } from './props.js';

export const POND = Object.freeze({
  x: 5.2,
  z: 6.6,
  rx: 2.9,
  rz: 1.82,
  y: 0.11,
});

export function pondDistance(x, z) {
  return Math.hypot((x - POND.x) / POND.rx, (z - POND.z) / POND.rz);
}

/**
 * Shared height field. The clearing around the house is level; beyond it the
 * forest floor rolls gently, and the pond sits in a shallow bowl.
 */
export function terrainHeight(x, z) {
  const d = Math.hypot(x * 0.92, z * 0.97);
  const roll = smoothstep(5.35, 12.8, d);
  let h = roll * (
    (fbm(x * 0.16 + 1.2, z * 0.16 + 7.8, 12, 3) - 0.44) * 1.85
    + (fbm(x * 0.45 + 2.0, z * 0.45 + 3.1, 4, 2) - 0.5) * 0.42
  );
  h += smoothstep(10, 28, d) * 1.45;
  h += smoothstep(27, 47, d) * 3.2;
  h += smoothstep(-6, -27, z) * 2.25 * (1 - smoothstep(16, 30, Math.abs(x)) * 0.78);

  const pm = pondDistance(x, z);
  const rim = 1 - smoothstep(1.04, 1.38, pm);
  h = lerp(h, 0.22, rim);
  const bowl = 1 - smoothstep(0.78, 1.02, pm);
  h -= bowl * 0.88;
  return h;
}

function buildTerrain(ctx) {
  const size = 104;
  const seg = 168;
  const geometry = new THREE.PlaneGeometry(size, size, seg, seg);
  geometry.rotateX(-Math.PI / 2);
  const pos = geometry.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cForestA = new THREE.Color(0x263b30);
  const cForestB = new THREE.Color(0x3b4f3a);
  const cLight = new THREE.Color(0x5a6646);
  const cPond = new THREE.Color(0x1a2c29);
  const cFar = new THREE.Color(0x162d2c);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = terrainHeight(x, z);
    pos.setY(i, y);

    const d = Math.hypot(x, z);
    const n1 = fbm(x * 0.29 + 9.2, z * 0.29 + 2.7, 52, 3);
    const n2 = fbm(x * 0.11 + 3.4, z * 0.11 + 7.1, 19, 2);
    const n3 = fbm(x * 0.87 + 5.0, z * 0.87 + 1.4, 28, 2);
    tmp.copy(cForestA).lerp(cForestB, clamp(n1 * 1.35 - 0.15, 0, 1));
    tmp.lerp(cLight, smoothstep(0.53, 0.82, n2) * (0.22 + n3 * 0.3));
    tmp.lerp(cFar, smoothstep(20, 46, d) * 0.62);
    const pm = pondDistance(x, z);
    tmp.lerp(cPond, (1 - smoothstep(0.8, 1.16, pm)) * 0.72);
    const brightness = 0.9 + n3 * 0.2 - smoothstep(0.1, 0.75, y) * 0.08;
    colors[i * 3] = tmp.r * brightness;
    colors[i * 3 + 1] = tmp.g * brightness;
    colors[i * 3 + 2] = tmp.b * brightness;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    metalness: 0,
  });
  const terrain = new THREE.Mesh(geometry, material);
  terrain.receiveShadow = true;
  terrain.name = 'forest-floor';
  ctx.scene.add(terrain);
  ctx.terrain = terrain;
}

function buildSky(ctx) {
  const uniforms = {
    uTopColor: { value: new THREE.Color(0x061823) },
    uMidColor: { value: new THREE.Color(0x17414d) },
    uHorizonColor: { value: new THREE.Color(0x446b72) },
    uGlowColor: { value: new THREE.Color(0xd58d61) },
    uAuroraColor: { value: new THREE.Color(0x2ed6b2) },
    uGlowDir: { value: new THREE.Vector3(0.32, 0, -0.88).normalize() },
    uTime: { value: 0 },
  };
  const skyMaterial = new THREE.ShaderMaterial({
    name: 'MosslightSky',
    uniforms,
    vertexShader: skyVertex,
    fragmentShader: skyFragment,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 48, 28), skyMaterial);
  sky.renderOrder = -100;
  sky.frustumCulled = false;
  ctx.scene.add(sky);
  ctx.sky = sky;
  ctx.skyUniforms = uniforms;

  // Stars scattered over the upper dome.
  const random = mulberry32(84120);
  const starCount = 520;
  const starPositions = new Float32Array(starCount * 3);
  const starColors = new Float32Array(starCount * 3);
  const starSizes = new Float32Array(starCount);
  const starPhases = new Float32Array(starCount);
  const starPalette = [new THREE.Color(0xdde8ff), new THREE.Color(0xfff1cf), new THREE.Color(0xb8d7f0), new THREE.Color(0xffd8aa)];
  for (let i = 0; i < starCount; i += 1) {
    const az = random() * TAU;
    const y = 0.06 + Math.pow(random(), 0.72) * 0.92;
    const rad = Math.sqrt(Math.max(0, 1 - y * y));
    const rr = 132 + random() * 8;
    starPositions[i * 3] = Math.cos(az) * rad * rr;
    starPositions[i * 3 + 1] = y * rr;
    starPositions[i * 3 + 2] = Math.sin(az) * rad * rr;
    const c = starPalette[Math.floor(random() * starPalette.length) % starPalette.length];
    const brightness = 0.55 + Math.pow(random(), 2.0) * 0.85;
    starColors[i * 3] = c.r * brightness;
    starColors[i * 3 + 1] = c.g * brightness;
    starColors[i * 3 + 2] = c.b * brightness;
    starSizes[i] = 1.1 + Math.pow(random(), 2.0) * 3.1;
    starPhases[i] = random();
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  starGeo.setAttribute('aColor', new THREE.BufferAttribute(starColors, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1));
  const starMaterial = new THREE.ShaderMaterial({
    name: 'MosslightStars',
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.5 },
      uPixelRatio: { value: ctx.pixelRatio },
    },
    vertexShader: starsVertex,
    fragmentShader: starsFragment,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const stars = new THREE.Points(starGeo, starMaterial);
  stars.frustumCulled = false;
  stars.renderOrder = -80;
  ctx.scene.add(stars);
  ctx.starMaterial = starMaterial;
  ctx.stars = stars;

  // A generous, pale storybook moon hanging low over the pines.
  const moonDir = new THREE.Vector3(0.31, 0.37, -0.875).normalize();
  const moonPos = moonDir.clone().multiplyScalar(108);
  const moonMaterial = new THREE.MeshBasicMaterial({
    map: ctx.tex.moon,
    color: new THREE.Color().setRGB(1.02, 0.94, 0.78),
    fog: false,
    toneMapped: false,
    depthWrite: true,
  });
  const moon = new THREE.Mesh(new THREE.SphereGeometry(3.25, 40, 28), moonMaterial);
  moon.position.copy(moonPos);
  moon.lookAt(ctx.camera.position);
  moon.renderOrder = -90;
  ctx.scene.add(moon);
  ctx.moon = moon;
  ctx.moonMaterial = moonMaterial;
  ctx.moonBasePosition = moonPos.clone();

  const haloMaterial = new THREE.SpriteMaterial({
    map: ctx.tex.glow,
    color: new THREE.Color().setRGB(0.96, 0.86, 0.68),
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const halo = new THREE.Sprite(haloMaterial);
  halo.position.copy(moonPos).multiplyScalar(0.985);
  halo.scale.set(27, 27, 1);
  halo.renderOrder = -70;
  ctx.scene.add(halo);
  ctx.moonHaloMaterial = haloMaterial;
  ctx.moonHalo = halo;

  // Soft drifting scraps of cloud, catching a little moonlight near the disc.
  const cloudMaterialBase = new THREE.SpriteMaterial({
    map: ctx.tex.mist,
    color: new THREE.Color(0x9cb9c5),
    transparent: true,
    opacity: 0.11,
    depthWrite: false,
    depthTest: true,
    fog: false,
  });
  const cloudData = [
    { ndc: [0.47, 0.66], dist: 103, scale: [26, 7.2], opacity: 0.13, drift: 0.5 },
    { ndc: [0.69, 0.53], dist: 106, scale: [29, 5.8], opacity: 0.10, drift: 0.35 },
    { ndc: [0.10, 0.69], dist: 108, scale: [24, 6.0], opacity: 0.085, drift: 0.28 },
    { ndc: [0.46, 0.44], dist: 99, scale: [19, 3.8], opacity: 0.07, drift: 0.4 },
  ];
  ctx.cloudSprites = cloudData.map((data, i) => {
    const mat = cloudMaterialBase.clone();
    mat.opacity = data.opacity;
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(data.scale[0], data.scale[1], 1);
    sprite.userData.ndc = data.ndc;
    sprite.userData.dist = data.dist;
    sprite.userData.baseX = 0;
    sprite.userData.drift = data.drift;
    sprite.userData.baseOpacity = data.opacity;
    sprite.userData.phase = i * 1.7;
    sprite.renderOrder = -60;
    ctx.scene.add(sprite);
    return sprite;
  });

  ctx.updaters.push((time) => {
    uniforms.uTime.value = time;
    starMaterial.uniforms.uTime.value = time;
    starMaterial.uniforms.uPixelRatio.value = ctx.pixelRatio;
    ctx.cloudSprites.forEach((sprite) => {
      sprite.position.x = sprite.userData.baseX + Math.sin(time * 0.022 * sprite.userData.drift + sprite.userData.phase) * 5.5;
    });
  });
}

/**
 * Put the moon (and its wisps of cloud) at a chosen spot in the home framing.
 * The sky is much wider than any one camera view, so this keeps the moon in
 * frame for desktop, tablet and phone proportions without moving the forest.
 */
export function placeCelestial(ctx, view, aspect) {
  const cam = view.pos.clone();
  const forward = view.target.clone().sub(cam).normalize();
  const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
  const upCam = new THREE.Vector3().crossVectors(right, forward).normalize();
  const tanV = Math.tan(THREE.MathUtils.degToRad(view.fov * 0.5));
  const pointAt = (nx, ny, dist) => {
    const dir = forward.clone()
      .addScaledVector(right, nx * tanV * aspect)
      .addScaledVector(upCam, ny * tanV)
      .normalize();
    return cam.clone().addScaledVector(dir, dist);
  };
  const moonNdc = aspect < 0.82
    ? { x: 0.31, y: 0.56 }
    : aspect < 1.25
      ? { x: 0.29, y: 0.56 }
      : { x: 0.34, y: 0.60 };
  const moonPos = pointAt(moonNdc.x, moonNdc.y, 108);
  ctx.moon.position.copy(moonPos);
  ctx.moon.lookAt(cam);
  ctx.moonHalo.position.copy(moonPos).lerp(cam, 0.004);
  const haloSize = aspect < 0.82 ? 17 : 20;
  ctx.moonHalo.scale.set(haloSize, haloSize, 1);
  const azimuth = moonPos.clone().sub(cam);
  azimuth.y = 0;
  azimuth.normalize();
  ctx.celestialAzimuth = azimuth;
  ctx.cloudSprites.forEach((sprite) => {
    const u = sprite.userData;
    const p = pointAt(u.ndc[0], u.ndc[1], u.dist);
    sprite.position.copy(p);
    u.baseX = p.x;
  });
}

function buildMist(ctx) {
  const random = mulberry32(3312);
  const spots = [
    [-10.5, 1.5, -3.0, 15, 4.2, 0.11],
    [9.4, 1.3, -3.8, 16, 4.6, 0.105],
    [-2.5, 1.35, -8.5, 19, 4.4, 0.13],
    [6.5, 1.8, -12.0, 21, 5.2, 0.12],
    [-12.5, 2.2, -11.5, 22, 5.6, 0.11],
    [13.5, 2.0, -8.5, 18, 4.6, 0.09],
    [-18.5, 2.8, -18.0, 25, 6.5, 0.10],
    [2.0, 2.6, -21.0, 26, 6.0, 0.12],
    [18.0, 3.1, -20.0, 24, 6.5, 0.1],
    [-6.0, 0.85, 8.8, 13, 3.1, 0.055],
  ];
  ctx.mistSprites = spots.map(([x, y, z, sx, sy, opacity], i) => {
    const material = new THREE.SpriteMaterial({
      map: ctx.tex.mist,
      color: new THREE.Color(0x9fc4bf),
      transparent: true,
      opacity,
      depthWrite: false,
      depthTest: true,
      fog: false,
    });
    const sprite = new THREE.Sprite(material);
    sprite.position.set(x, y, z);
    sprite.scale.set(sx, sy, 1);
    sprite.userData.baseX = x;
    sprite.userData.baseOpacity = opacity;
    sprite.userData.phase = i * 1.37 + random() * 2;
    sprite.userData.speed = 0.045 + random() * 0.035;
    sprite.userData.swing = 1.0 + random() * 1.4;
    sprite.renderOrder = 2;
    ctx.scene.add(sprite);
    return sprite;
  });
  ctx.updaters.push((time) => {
    ctx.mistSprites.forEach((sprite) => {
      sprite.position.x = sprite.userData.baseX
        + Math.sin(time * sprite.userData.speed + sprite.userData.phase) * sprite.userData.swing;
    });
  });
}

function buildPond(ctx) {
  const random = mulberry32(99517);
  const m = ctx.materials;
  const group = new THREE.Group();
  group.name = 'reflecting-pond';
  ctx.scene.add(group);

  // A true planar reflection, with hand-written ripples over the top.
  const waterShader = {
    name: 'MosslightPondShader',
    uniforms: {
      color: { value: null },
      tDiffuse: { value: null },
      textureMatrix: { value: null },
      uTime: { value: 0 },
      uDeepColor: { value: new THREE.Color(0x072326) },
      uFogColor: { value: new THREE.Color(0x183a3c) },
      uFogDensity: { value: 0.016 },
      uReflectivity: { value: 1.0 },
    },
    vertexShader: reflectorWaterVertex,
    fragmentShader: reflectorWaterFragment,
  };
  const waterGeo = new THREE.CircleGeometry(1, 72);
  const water = new Reflector(waterGeo, {
    clipBias: 0.004,
    textureWidth: ctx.quality.reflectionSize,
    textureHeight: ctx.quality.reflectionSize,
    color: 0xffffff,
    shader: waterShader,
    multisample: 0,
  });
  water.rotation.x = -Math.PI / 2;
  water.scale.set(POND.rx, POND.rz, 1);
  water.position.set(POND.x, POND.y, POND.z);
  water.name = 'pond-water';
  group.add(water);
  ctx.water = water;
  ctx.waterUniforms = water.material.uniforms;

  ctx.updaters.push((time) => {
    ctx.waterUniforms.uTime.value = time;
  });

  // Mossy stones around the rim.
  const rimGeo = new THREE.DodecahedronGeometry(1, 1);
  const rimStones = new THREE.InstancedMesh(rimGeo, m.stoneInst, 34);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 34; i += 1) {
    const a = (i / 34) * TAU + (random() - 0.5) * 0.12;
    const rr = 1.01 + random() * 0.09;
    const x = POND.x + Math.cos(a) * POND.rx * rr;
    const z = POND.z + Math.sin(a) * POND.rz * rr;
    const s = 0.17 + random() * 0.26;
    dummy.position.set(x, terrainHeight(x, z) + s * 0.15, z);
    dummy.rotation.set(random() * 0.5, random() * TAU, random() * 0.4);
    dummy.scale.set(s * (0.9 + random() * 0.5), s * (0.55 + random() * 0.3), s * (0.85 + random() * 0.5));
    dummy.updateMatrix();
    rimStones.setMatrixAt(i, dummy.matrix);
    rimStones.setColorAt(i, new THREE.Color([0x6a746e, 0x77786e, 0x596a65, 0x817f72][Math.floor(random() * 4)]));
  }
  rimStones.instanceColor.needsUpdate = true;
  rimStones.castShadow = true;
  rimStones.receiveShadow = true;
  group.add(rimStones);

  // Lily pads.
  const padGeo = new THREE.CircleGeometry(1, 20, 0.28, TAU - 0.52);
  const padMats = [
    new THREE.MeshStandardMaterial({ color: 0x345d3f, roughness: 0.82, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0x456b45, roughness: 0.8, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0x2d5340, roughness: 0.84, side: THREE.DoubleSide }),
  ];
  const padPositions = [
    [3.95, 5.75, 0.39, 0.2], [4.55, 6.15, 0.3, 1.4], [6.45, 5.95, 0.44, 2.2],
    [6.15, 7.25, 0.35, 0.9], [5.15, 7.55, 0.32, 2.8], [4.25, 7.15, 0.36, 1.7],
    [7.05, 6.65, 0.28, 0.4],
  ];
  padPositions.forEach(([x, z, s, rot], i) => {
    const pad = new THREE.Mesh(padGeo, padMats[i % padMats.length]);
    pad.rotation.x = -Math.PI / 2;
    pad.rotation.z = rot;
    pad.position.set(x, POND.y + 0.028, z);
    pad.scale.set(s, s * 0.85, 1);
    group.add(pad);
  });

  // Two little water-lily flowers.
  const petalGeo = new THREE.SphereGeometry(1, 8, 5);
  const lilyPetal = new THREE.MeshStandardMaterial({
    color: 0xf0cdd0,
    roughness: 0.62,
    emissive: new THREE.Color(0x4b2e29),
    emissiveIntensity: 0.25,
    side: THREE.DoubleSide,
  });
  const lilyHeart = new THREE.MeshStandardMaterial({ color: 0xe9bd63, roughness: 0.6 });
  [[4.5, 6.22, 0.92, 0.4], [6.25, 6.85, 0.8, 2.1]].forEach(([x, z, s, rot]) => {
    const lily = new THREE.Group();
    lily.position.set(x, POND.y + 0.055, z);
    lily.scale.setScalar(s);
    for (let layer = 0; layer < 2; layer += 1) {
      const count = 8 - layer * 2;
      for (let i = 0; i < count; i += 1) {
        const a = (i / count) * TAU + layer * 0.4 + rot;
        const petal = new THREE.Mesh(petalGeo, lilyPetal);
        petal.position.set(Math.sin(a) * 0.12, 0.08 + layer * 0.035, Math.cos(a) * 0.12);
        petal.rotation.set(0.55 + layer * 0.25, a, 0);
        petal.scale.set(0.07, 0.025, 0.16);
        lily.add(petal);
      }
    }
    const heart = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), lilyHeart);
    heart.position.y = 0.14;
    lily.add(heart);
    group.add(lily);
  });

  // Three floating lotus lights — tiny lanterns someone left for the moon.
  [
    [3.85, 6.9, 0.74, 0.35],
    [5.95, 7.48, 0.62, 1.6],
    [6.8, 5.75, 0.56, 2.7],
  ].forEach(([x, z, s, phase]) => {
    const lotus = createFloatingLotus(ctx, { scale: s, phase, color: 0xffd28b });
    const baseY = POND.y + 0.065;
    lotus.position.set(x, baseY, z);
    lotus.userData.baseY = baseY;
    group.add(lotus);
  });

  // Cattails at the far bank.
  const stemGeo = new THREE.CylinderGeometry(0.012, 0.017, 1, 5);
  const headGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.25, 7);
  const reeds = 26;
  const stemMesh = new THREE.InstancedMesh(stemGeo, m.reed, reeds);
  const headMesh = new THREE.InstancedMesh(headGeo, m.reedsTop, 14);
  let stemIndex = 0;
  let headIndex = 0;
  const clusters = [
    [3.1, 5.05, 7], [7.25, 5.45, 7], [2.55, 7.3, 5], [7.7, 7.55, 4], [5.15, 4.82, 3],
  ];
  clusters.forEach(([cx, cz, count]) => {
    for (let i = 0; i < count; i += 1) {
      const x = cx + (random() - 0.5) * 0.55;
      const z = cz + (random() - 0.5) * 0.38;
      const h = 0.7 + random() * 0.85;
      const lean = (random() - 0.5) * 0.24;
      dummy.position.set(x, terrainHeight(x, z) + h / 2 - 0.03, z);
      dummy.rotation.set((random() - 0.5) * 0.14, 0, lean);
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      stemMesh.setMatrixAt(stemIndex, dummy.matrix);
      stemIndex += 1;
      if (i < 4 && headIndex < 14) {
        dummy.position.set(x - Math.sin(lean) * h * 0.44, terrainHeight(x, z) + h - 0.12, z);
        dummy.rotation.set((random() - 0.5) * 0.16, 0, lean);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        headMesh.setMatrixAt(headIndex, dummy.matrix);
        headIndex += 1;
      }
    }
  });
  stemMesh.count = stemIndex;
  headMesh.count = headIndex;
  stemMesh.castShadow = true;
  group.add(stemMesh, headMesh);
}

function buildFireflies(ctx) {
  const random = mulberry32(9123);
  const count = ctx.quality.mobile ? 95 : 150;
  const base = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const params = new Float32Array(count * 3);
  const palette = [
    new THREE.Color(0xffd37a),
    new THREE.Color(0xffd37a),
    new THREE.Color(0xf6e28a),
    new THREE.Color(0xbfe983),
    new THREE.Color(0x8cead9),
  ];

  for (let i = 0; i < count; i += 1) {
    let x;
    let z;
    let guard = 0;
    do {
      x = (random() - 0.5) * 25;
      z = -4 + random() * 18.5;
      guard += 1;
    } while (
      guard < 30
      && x > -4.7 && x < 6.1 && z > -3.4 && z < 4.6
    );
    const y = 0.45 + Math.pow(random(), 0.8) * 3.3 + Math.max(0, terrainHeight(x, z), 0);
    base[i * 3] = x;
    base[i * 3 + 1] = y;
    base[i * 3 + 2] = z;
    const c = palette[Math.floor(random() * palette.length) % palette.length];
    const brightness = 0.65 + random() * 0.55;
    colors[i * 3] = c.r * brightness;
    colors[i * 3 + 1] = c.g * brightness;
    colors[i * 3 + 2] = c.b * brightness;
    params[i * 3] = 0.58 + random() * 0.65;
    params[i * 3 + 1] = random();
    params[i * 3 + 2] = 0.35 + random() * 1.15;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(base, 3));
  geo.setAttribute('aBase', new THREE.BufferAttribute(base, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aParams', new THREE.BufferAttribute(params, 3));
  const material = new THREE.ShaderMaterial({
    name: 'MosslightFireflies',
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: ctx.pixelRatio },
      uIntensity: { value: 1.0 },
    },
    vertexShader: fireflyVertex,
    fragmentShader: fireflyFragment,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;
  points.renderOrder = 6;
  ctx.scene.add(points);
  ctx.fireflyMaterial = material;
  ctx.fireflies = points;
  ctx.updaters.push((time) => {
    material.uniforms.uTime.value = time;
    material.uniforms.uPixelRatio.value = ctx.pixelRatio;
  });
}

function buildSmoke(ctx) {
  const random = mulberry32(781);
  const count = 64;
  const origins = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const sizes = new Float32Array(count);
  const positions = new Float32Array(count * 3);
  const origin = ctx.smokeOrigin ?? new THREE.Vector3(-2, 7.3, -0.5);
  for (let i = 0; i < count; i += 1) {
    origins[i * 3] = origin.x;
    origins[i * 3 + 1] = origin.y;
    origins[i * 3 + 2] = origin.z;
    positions[i * 3] = origin.x;
    positions[i * 3 + 1] = origin.y;
    positions[i * 3 + 2] = origin.z;
    seeds[i] = random();
    sizes[i] = 0.95 + random() * 0.95;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aOrigin', new THREE.BufferAttribute(origins, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  const uniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: ctx.pixelRatio },
    uWind: { value: new THREE.Vector3(0.55, 0, 0.18) },
    uMap: { value: ctx.tex.smoke },
    uColor: { value: new THREE.Color(0xb6c1c7) },
    uOpacity: { value: 0.23 },
  };
  const material = new THREE.ShaderMaterial({
    name: 'MosslightChimneySmoke',
    uniforms,
    vertexShader: smokeVertex,
    fragmentShader: smokeFragment,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.NormalBlending,
    fog: false,
  });
  const smoke = new THREE.Points(geo, material);
  smoke.frustumCulled = false;
  smoke.renderOrder = 5;
  ctx.scene.add(smoke);
  ctx.smoke = smoke;
  ctx.smokeUniforms = uniforms;
  ctx.updaters.push((time) => {
    uniforms.uTime.value = time;
    uniforms.uPixelRatio.value = ctx.pixelRatio;
  });
}

export function buildEnvironment(ctx) {
  buildTerrain(ctx);
  buildSky(ctx);
  buildMist(ctx);
  buildPond(ctx);
  buildFireflies(ctx);
  buildSmoke(ctx);
  ctx.anchors.pond = new THREE.Vector3(POND.x - 0.2, POND.y + 0.28, POND.z + 0.2);
}
