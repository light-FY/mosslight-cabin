import * as THREE from 'three';
import { TAU, mulberry32, createTaperedTube } from './utils.js';

function shared(ctx, key, create) {
  if (!ctx.shared) ctx.shared = {};
  if (!ctx.shared[key]) ctx.shared[key] = create();
  return ctx.shared[key];
}

function hdrColor(color, multiplier = 1.6) {
  return new THREE.Color(color).multiplyScalar(multiplier);
}

/**
 * A small six-sided iron lantern. Its origin is the point from which it hangs,
 * so rotating the returned group gives a natural pendulum sway.
 */
export function createLantern(ctx, options = {}) {
  const {
    scale = 1,
    phase = 0,
    glow = 1,
    withLight = false,
    lightIntensity = 22,
    lightDistance = 8,
  } = options;
  const m = ctx.materials;
  const geo = shared(ctx, 'lanternGeo', () => ({
    chain: new THREE.CylinderGeometry(0.011, 0.011, 0.18, 6),
    ring: new THREE.TorusGeometry(0.045, 0.009, 6, 18),
    cap: new THREE.ConeGeometry(0.165, 0.105, 6),
    glass: new THREE.CylinderGeometry(0.102, 0.13, 0.265, 6, 1, true),
    base: new THREE.CylinderGeometry(0.155, 0.11, 0.06, 6),
    rib: new THREE.BoxGeometry(0.016, 0.272, 0.016),
    finial: new THREE.SphereGeometry(0.027, 6, 5),
  }));

  const mount = new THREE.Group();
  mount.name = 'lantern';
  const swing = new THREE.Group();
  swing.scale.setScalar(scale);
  mount.add(swing);

  const add = (geometry, material, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    swing.add(mesh);
    return mesh;
  };

  add(geo.chain, m.iron, 0, -0.09, 0);
  add(geo.ring, m.iron, 0, -0.012, 0);
  add(geo.cap, m.iron, 0, -0.205, 0);
  add(geo.base, m.iron, 0, -0.577, 0);
  add(geo.finial, m.brass, 0, -0.63, 0);
  const glass = add(geo.glass, m.lanternGlass, 0, -0.39, 0);
  glass.renderOrder = 1;

  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * TAU;
    const rib = add(geo.rib, m.iron, Math.cos(a) * 0.116, -0.39, Math.sin(a) * 0.116);
    rib.rotation.y = -a;
  }

  // A white-hot wick inside the amber glass makes the lantern feel lit from within.
  add(new THREE.CylinderGeometry(0.022, 0.028, 0.11, 6), m.lanternCore, 0, -0.408, 0);

  const glowMaterial = new THREE.SpriteMaterial({
    map: ctx.tex.glow,
    color: new THREE.Color().setRGB(1.25, 0.62, 0.25),
    transparent: true,
    opacity: 0.43 * glow,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const sprite = new THREE.Sprite(glowMaterial);
  sprite.position.set(0, -0.4, 0);
  sprite.scale.set(1.55, 1.55, 1);
  sprite.renderOrder = 5;
  swing.add(sprite);
  mount.userData.glowMaterial = glowMaterial;

  if (withLight) {
    const light = new THREE.PointLight(0xffa95d, lightIntensity, lightDistance, 2);
    light.position.set(0, -0.36, 0.06);
    light.userData.baseIntensity = lightIntensity;
    light.userData.isWarm = true;
    swing.add(light);
    mount.userData.light = light;
    ctx.warmLights.push(light);
  }

  swing.rotation.z = Math.sin(phase) * 0.03;
  const speed = 0.72 + (phase % 1) * 0.2;
  ctx.updaters.push((time, dt) => {
    swing.rotation.z = Math.sin(time * speed + phase) * 0.034;
    swing.rotation.x = Math.sin(time * speed * 0.73 + phase * 1.9) * 0.02;
    if (mount.userData.glowMaterial) {
      mount.userData.glowMaterial.opacity = (0.39 + 0.055 * Math.sin(time * 2.1 + phase * 3.0)) * glow;
    }
  });
  return mount;
}

/**
 * A small luminous woodland mushroom, with a gently glowing rim and a few
 * pearly spots on its cap.
 */
export function createGlowMushroom(ctx, options = {}) {
  const {
    height = 0.75,
    capRadius = 0.3,
    glowColor = 0x5ce9d3,
    phase = 0,
    withLight = false,
    lightIntensity = 5.5,
    lightDistance = 5.5,
  } = options;
  const group = new THREE.Group();
  const random = mulberry32(Math.floor((phase + 1) * 13007) + 19);
  const leanX = (random() - 0.5) * 0.22;
  const leanZ = (random() - 0.5) * 0.2;

  // Stem: a slightly wandering cream-coloured tube.
  const stemCurve = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(leanX * 0.25, height * 0.32, leanZ * 0.25),
    new THREE.Vector3(-leanX * 0.3, height * 0.65, -leanZ * 0.25),
    new THREE.Vector3(leanX, height * 0.9, leanZ),
  ];
  const stem = new THREE.Mesh(
    createTaperedTube(stemCurve, capRadius * 0.27, capRadius * 0.15, { tubular: 14, radial: 8 }).geometry,
    new THREE.MeshStandardMaterial({
      color: 0xc0cbb0,
      roughness: 0.84,
      emissive: new THREE.Color(glowColor),
      emissiveIntensity: 0.12,
    }),
  );
  stem.castShadow = true;
  group.add(stem);

  const capGroup = new THREE.Group();
  capGroup.position.set(leanX, height, leanZ);
  capGroup.rotation.set(leanZ * 0.8, random() * TAU, -leanX * 0.8);
  group.add(capGroup);

  const capMaterial = new THREE.MeshStandardMaterial({
    color: 0x165a5a,
    roughness: 0.55,
    metalness: 0.05,
    emissive: new THREE.Color(glowColor),
    emissiveIntensity: 1.05,
    flatShading: false,
  });
  const capGeo = shared(ctx, 'mushroomCap', () => new THREE.SphereGeometry(1, 22, 11, 0, TAU, 0, Math.PI * 0.56));
  const cap = new THREE.Mesh(capGeo, capMaterial);
  cap.scale.set(capRadius * 0.98, capRadius * 0.56, capRadius * 0.93);
  cap.castShadow = true;
  capGroup.add(cap);

  const underMat = new THREE.MeshBasicMaterial({
    color: hdrColor(glowColor, 1.55),
    side: THREE.DoubleSide,
    toneMapped: false,
    transparent: true,
    opacity: 0.95,
  });
  const underGeo = shared(ctx, 'mushroomUnder', () => new THREE.CircleGeometry(1, 28));
  const underside = new THREE.Mesh(underGeo, underMat);
  underside.rotation.x = Math.PI / 2;
  underside.position.y = -0.022 * capRadius;
  underside.scale.set(capRadius * 0.89, capRadius * 0.82, 1);
  capGroup.add(underside);

  const rim = new THREE.Mesh(
    shared(ctx, 'mushroomRim', () => new THREE.TorusGeometry(1, 0.065, 6, 26)),
    new THREE.MeshBasicMaterial({ color: hdrColor(glowColor, 1.3), toneMapped: false }),
  );
  rim.rotation.x = Math.PI / 2;
  rim.scale.setScalar(capRadius * 0.88);
  rim.position.y = -0.012;
  capGroup.add(rim);

  const spotGeo = shared(ctx, 'mushroomSpot', () => new THREE.SphereGeometry(1, 7, 5));
  const spotMat = new THREE.MeshBasicMaterial({ color: hdrColor(0xd9fff7, 1.65), toneMapped: false });
  const spotCount = Math.max(4, Math.round(capRadius * 22));
  for (let i = 0; i < spotCount; i += 1) {
    const phi = 0.22 + random() * 0.76;
    const theta = random() * TAU;
    const size = capRadius * (0.045 + random() * 0.06);
    const spot = new THREE.Mesh(spotGeo, spotMat);
    spot.position.set(
      Math.sin(phi) * Math.cos(theta) * capRadius * 0.96,
      Math.cos(phi) * capRadius * 0.545 + 0.004,
      Math.sin(phi) * Math.sin(theta) * capRadius * 0.91,
    );
    spot.scale.set(size, size * 0.55, size);
    capGroup.add(spot);
  }

  const glowMat = new THREE.SpriteMaterial({
    map: ctx.tex.glow,
    color: new THREE.Color(glowColor).multiplyScalar(0.95),
    transparent: true,
    opacity: 0.27,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const glowSprite = new THREE.Sprite(glowMat);
  glowSprite.position.set(leanX, height + capRadius * 0.2, leanZ);
  glowSprite.scale.setScalar(capRadius * 5.0);
  capGroup.add(glowSprite);
  // capGroup sits at the cap, so offset the sprite back to local zero.
  glowSprite.position.set(0, capRadius * 0.15, 0);

  if (withLight) {
    const light = new THREE.PointLight(glowColor, lightIntensity, lightDistance, 2);
    light.position.set(leanX, height - capRadius * 0.25, leanZ + 0.08);
    light.userData.baseIntensity = lightIntensity;
    light.userData.isMushroom = true;
    light.userData.phase = phase;
    group.add(light);
    ctx.glowLights.push(light);
  }

  ctx.updaters.push((time) => {
    const pulse = 0.5 + 0.5 * Math.sin(time * 0.85 + phase * 5.2);
    glowMat.opacity = 0.21 + pulse * 0.1;
    capMaterial.emissiveIntensity = 0.86 + pulse * 0.34;
    underMat.opacity = 0.82 + pulse * 0.15;
  });

  return group;
}

/**
 * Instanced flowers: many tiny blossoms sharing a handful of draw calls.
 * The group's origin is the soil line; (x,z) jitter is contained inside width/depth.
 */
export function createFlowerBed(ctx, options = {}) {
  const {
    width = 1.2,
    depth = 0.3,
    count = 20,
    stemHeight = 0.25,
    spreadY = 0.12,
    palette = [0xf4e5ba, 0xf4c46a, 0xe9a6a1, 0xb9d4d2],
    seed = 1,
    leafCount = 0,
    leafColors = [0x3c5e35, 0x4f6c3d],
    petalScale = 1,
  } = options;
  const random = mulberry32(seed * 1009 + 17);
  const group = new THREE.Group();
  const stemMat = ctx.materials.reed;
  const petalMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.72,
    side: THREE.DoubleSide,
    metalness: 0,
  });
  const centerMat = new THREE.MeshStandardMaterial({ color: 0xffd07b, roughness: 0.6 });

  const stemMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 5), stemMat, count);
  const petalMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), petalMat, count * 5);
  const centerMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), centerMat, count);
  stemMesh.receiveShadow = true;
  petalMesh.castShadow = true;
  const dummy = new THREE.Object3D();
  const flowerData = [];

  for (let i = 0; i < count; i += 1) {
    const x = (random() - 0.5) * width;
    const z = (random() - 0.5) * depth;
    const h = stemHeight + random() * spreadY;
    const size = (0.74 + random() * 0.58) * petalScale;
    const color = new THREE.Color(palette[Math.floor(random() * palette.length) % palette.length]);
    flowerData.push({ x, z, h, size, color });
    dummy.position.set(x, h / 2, z);
    dummy.rotation.set((random() - 0.5) * 0.25, 0, (random() - 0.5) * 0.25);
    dummy.scale.set(0.0085, h, 0.0085);
    dummy.updateMatrix();
    stemMesh.setMatrixAt(i, dummy.matrix);
  }

  let petalIndex = 0;
  flowerData.forEach((flower, i) => {
    const { x, z, h, size, color } = flower;
    const baseAngle = random() * TAU;
    for (let p = 0; p < 5; p += 1) {
      const angle = baseAngle + (p / 5) * TAU;
      const radius = 0.052 * size;
      dummy.position.set(
        x + Math.sin(angle) * radius,
        h + 0.008,
        z + Math.cos(angle) * radius,
      );
      dummy.rotation.set(0.25 + (random() - 0.5) * 0.16, angle, (random() - 0.5) * 0.15);
      dummy.scale.set(0.043 * size, 0.013 * size, 0.071 * size);
      dummy.updateMatrix();
      petalMesh.setMatrixAt(petalIndex, dummy.matrix);
      // Blend each petal slightly so blossoms look petal-painted, not plastic.
      const petalColor = color.clone().lerp(new THREE.Color(0xffffff), 0.08 + random() * 0.1);
      petalMesh.setColorAt(petalIndex, petalColor);
      petalIndex += 1;
    }
    dummy.position.set(x, h + 0.021, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(0.026 * size, 0.022 * size, 0.026 * size);
    dummy.updateMatrix();
    centerMesh.setMatrixAt(i, dummy.matrix);
    centerMesh.setColorAt(i, new THREE.Color(0xffcc66).lerp(new THREE.Color(0xfff1b8), random() * 0.5));
  });
  petalMesh.instanceColor.needsUpdate = true;
  centerMesh.instanceColor.needsUpdate = true;
  group.add(stemMesh, petalMesh, centerMesh);

  if (leafCount > 0) {
    const leafMat = ctx.materials.leafInst;
    const leafMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), leafMat, leafCount);
    leafMesh.castShadow = true;
    for (let i = 0; i < leafCount; i += 1) {
      const x = (random() - 0.5) * width * 1.06;
      const z = (random() - 0.5) * depth * 1.15;
      const s = 0.075 + random() * 0.075;
      dummy.position.set(x, s * 0.42, z);
      dummy.rotation.set(random() * 0.4, random() * TAU, random() * 0.4);
      dummy.scale.set(s * 1.45, s * 0.5, s * 1.1);
      dummy.updateMatrix();
      leafMesh.setMatrixAt(i, dummy.matrix);
      leafMesh.setColorAt(i, new THREE.Color(leafColors[Math.floor(random() * leafColors.length) % leafColors.length]));
    }
    leafMesh.instanceColor.needsUpdate = true;
    group.add(leafMesh);
  }

  return group;
}

/**
 * A floating lotus lamp for the pond surface. Its reflection is picked up by
 * the planar water reflector for free, which is rather delightful.
 */
export function createFloatingLotus(ctx, options = {}) {
  const { phase = 0, scale = 1, color = 0xffcf8d } = options;
  const group = new THREE.Group();
  const padMat = new THREE.MeshStandardMaterial({ color: 0x345d3d, roughness: 0.8, side: THREE.DoubleSide });
  const petalMat = new THREE.MeshStandardMaterial({
    color: 0xffd1b4,
    roughness: 0.58,
    emissive: new THREE.Color(0xc26938),
    emissiveIntensity: 0.25,
    side: THREE.DoubleSide,
  });
  const pad = new THREE.Mesh(new THREE.CircleGeometry(0.4, 22, 0.24, TAU - 0.48), padMat);
  pad.rotation.x = -Math.PI / 2;
  pad.scale.set(1, 0.82, 1);
  pad.position.y = 0.012;
  group.add(pad);

  const petalGeo = new THREE.SphereGeometry(1, 8, 5);
  for (let layer = 0; layer < 2; layer += 1) {
    const petals = 8 - layer * 2;
    for (let i = 0; i < petals; i += 1) {
      const a = (i / petals) * TAU + layer * 0.33;
      const petal = new THREE.Mesh(petalGeo, petalMat);
      const r = 0.13 - layer * 0.045;
      petal.position.set(Math.sin(a) * r, 0.06 + layer * 0.02, Math.cos(a) * r);
      petal.rotation.set(0.52 + layer * 0.3, a, 0.1);
      petal.scale.set(0.075, 0.03, 0.17);
      group.add(petal);
    }
  }
  const coreMat = new THREE.MeshBasicMaterial({ color: hdrColor(color, 2.2), toneMapped: false });
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), coreMat);
  core.position.y = 0.115;
  group.add(core);
  const glowMat = new THREE.SpriteMaterial({
    map: ctx.tex.glow,
    color: new THREE.Color().setRGB(1.25, 0.75, 0.3),
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const glow = new THREE.Sprite(glowMat);
  glow.position.y = 0.13;
  glow.scale.set(1.15, 1.15, 1);
  glow.renderOrder = 4;
  group.add(glow);
  group.scale.setScalar(scale);

  ctx.updaters.push((time) => {
    group.rotation.y = Math.sin(time * 0.19 + phase * 4) * 0.08;
    group.position.y = group.userData.baseY + Math.sin(time * 0.74 + phase * 6) * 0.012;
    glowMat.opacity = 0.43 + 0.09 * Math.sin(time * 1.7 + phase * 8);
  });
  return group;
}
