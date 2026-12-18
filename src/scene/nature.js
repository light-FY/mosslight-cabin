import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  TAU,
  clamp,
  createTaperedTube,
  jitterGeometry,
  lerp,
  mulberry32,
} from './utils.js';
import { POND, pondDistance, terrainHeight } from './environment.js';
import { createGlowMushroom, createLantern, createFlowerBed } from './props.js';

const PATH_CONTROL = [
  [-0.82, 5.52],
  [-1.03, 5.95],
  [-0.9, 6.48],
  [-0.26, 6.96],
  [0.42, 7.4],
  [0.52, 7.94],
  [0.08, 8.44],
  [-0.68, 8.84],
  [-1.1, 9.36],
  [-0.86, 9.96],
  [-0.15, 10.43],
  [0.52, 11.0],
  [0.67, 11.63],
  [0.12, 12.25],
  [0.52, 12.95],
  [1.45, 13.72],
];

function makePathCurve() {
  return new THREE.CatmullRomCurve3(
    PATH_CONTROL.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'catmullrom',
    0.35,
  );
}

function distanceToPathSamples(x, z, samples) {
  let best = Infinity;
  for (let i = 0; i < samples.length; i += 1) {
    const dx = x - samples[i].x;
    const dz = z - samples[i].z;
    const d = dx * dx + dz * dz;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

function pathSamples(curve, count = 42) {
  return Array.from({ length: count }, (_, i) => curve.getPointAt(i / (count - 1)));
}

function buildPath(ctx, root) {
  const m = ctx.materials;
  const curve = makePathCurve();
  const random = mulberry32(4402);
  const stoneCount = 36;
  const geo = new THREE.DodecahedronGeometry(1, 1);
  const stones = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 1,
    flatShading: true,
  }), stoneCount);
  const dummy = new THREE.Object3D();
  const palette = [0x858b80, 0x999687, 0x777e78, 0x8e8778, 0x6d7b78, 0xa09a89];
  const length = curve.getLength();
  let prevSide = 1;

  for (let i = 0; i < stoneCount; i += 1) {
    const t = (i + 0.45) / stoneCount;
    const p = curve.getPointAt(Math.min(t, 1));
    const tangent = curve.getTangentAt(Math.min(t, 0.999));
    const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    const side = i % 3 === 0 ? -prevSide : prevSide;
    prevSide = side;
    const offset = side * (0.09 + random() * 0.1);
    const x = p.x + normal.x * offset;
    const z = p.z + normal.z * offset;
    const w = 0.44 + random() * 0.17;
    const d = 0.36 + random() * 0.15;
    dummy.position.set(x, terrainHeight(x, z) + 0.055 + random() * 0.02, z);
    dummy.rotation.set((random() - 0.5) * 0.08, random() * TAU, (random() - 0.5) * 0.06);
    dummy.scale.set(w, 0.075 + random() * 0.02, d);
    dummy.updateMatrix();
    stones.setMatrixAt(i, dummy.matrix);
    stones.setColorAt(i, new THREE.Color(palette[Math.floor(random() * palette.length)]).multiplyScalar(0.86 + random() * 0.28));
  }
  stones.instanceColor.needsUpdate = true;
  stones.castShadow = true;
  stones.receiveShadow = true;
  stones.name = 'winding-stone-path';
  root.add(stones);

  // Small moss tufts tucked beside the stones.
  const mossGeo = new THREE.IcosahedronGeometry(1, 1);
  for (let i = 0; i < 18; i += 1) {
    const t = random();
    const p = curve.getPointAt(t);
    const side = random() > 0.5 ? 1 : -1;
    const x = p.x + side * (0.45 + random() * 0.22);
    const z = p.z + (random() - 0.5) * 0.25;
    if (pondDistance(x, z) < 1.04) continue;
    const moss = new THREE.Mesh(mossGeo, i % 2 ? m.mossLight : m.moss);
    moss.position.set(x, terrainHeight(x, z) + 0.03, z);
    moss.scale.set(0.16 + random() * 0.17, 0.035 + random() * 0.035, 0.13 + random() * 0.15);
    moss.rotation.y = random() * TAU;
    root.add(moss);
  }
  ctx.pathCurve = curve;
  ctx.pathLength = length;
}

function buildLanternPosts(ctx, root) {
  const m = ctx.materials;
  const mossGeo = new THREE.IcosahedronGeometry(1, 1);
  const posts = [
    { x: -2.12, z: 6.55, armDir: 1, phase: 0.9, intensity: 4.6 },
    { x: 2.06, z: 8.72, armDir: -1, phase: 2.4, intensity: 4.2 },
  ];
  ctx.lanternPosts = [];

  posts.forEach((p, index) => {
    const groundY = terrainHeight(p.x, p.z);
    const group = new THREE.Group();
    group.position.set(p.x, groundY, p.z);
    group.rotation.z = (index === 0 ? -1 : 1) * 0.018;
    root.add(group);

    const post = new THREE.Mesh(new RoundedBoxGeometry(0.145, 1.62, 0.145, 2, 0.035), m.wood);
    post.position.y = 0.81;
    post.castShadow = true;
    group.add(post);
    const base = new THREE.Mesh(new RoundedBoxGeometry(0.31, 0.16, 0.31, 2, 0.055), m.stoneWarm);
    base.position.y = 0.08;
    base.castShadow = true;
    group.add(base);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.135, 0.14, 8), m.copper);
    cap.position.y = 1.68;
    cap.rotation.y = 0.3;
    group.add(cap);

    const arm = new THREE.Mesh(new RoundedBoxGeometry(0.72, 0.085, 0.085, 2, 0.025), m.woodDark);
    arm.position.set(p.armDir * 0.26, 1.51, 0);
    arm.castShadow = true;
    group.add(arm);
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.075, 0.075), m.woodDark);
    brace.position.set(p.armDir * 0.215, 1.27, 0);
    brace.rotation.z = p.armDir * 0.86;
    group.add(brace);
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.01, 6, 12), m.iron);
    hook.position.set(p.armDir * 0.5, 1.45, 0);
    group.add(hook);

    const lantern = createLantern(ctx, {
      scale: 0.84,
      phase: p.phase,
      glow: 1.0,
      withLight: true,
      lightIntensity: p.intensity,
      lightDistance: 8.5,
    });
    lantern.position.set(p.armDir * 0.5, 1.46, 0);
    group.add(lantern);

    const moss = new THREE.Mesh(mossGeo, index ? m.moss : m.mossLight);
    moss.position.set(index ? -0.19 : 0.2, 0.18, 0.12);
    moss.scale.set(0.24, 0.06, 0.2);
    group.add(moss);
    ctx.lanternPosts.push(new THREE.Vector3(p.x + p.armDir * 0.5, groundY + 1.55, p.z));
  });
}

function buildPines(ctx, root) {
  const m = ctx.materials;
  const random = mulberry32(8091);
  const pines = [
    // Near framing pines.
    [-11.9, 10.8, 12.8, 11], [-15.3, 4.2, 13.8, 22], [-12.2, -3.4, 12.8, 33],
    [15.6, -1.5, 13.4, 44], [14.2, 6.4, 13.2, 55], [14.9, 12.4, 13.2, 66],
    [-18.2, 13.5, 12.8, 77], [-17.7, -7.8, 14.8, 88],
    // Mid-ground and back rows.
    [-14.4, -11.4, 15.2, 99], [-8.8, -12.6, 14.5, 110], [-3.8, -11.2, 12.8, 121],
    [1.1, -12.4, 14.6, 132], [5.8, -10.6, 13.2, 143], [10.2, -9.0, 14.4, 154],
    [14.4, -6.8, 14.0, 165], [18.6, -3.8, 14.2, 176],
    [-18.8, -1.0, 15.2, 187], [-20.0, -14.0, 16.4, 198], [-14.5, -18.0, 17.4, 209],
    [-8.0, -19.2, 16.2, 220], [-1.4, -20.2, 17.0, 231], [5.0, -19.4, 17.6, 242],
    [11.5, -17.2, 16.6, 253], [17.4, -14.0, 15.8, 264], [22.2, -9.0, 15.0, 275],
    [22.8, 1.8, 15.0, 286], [21.4, 9.5, 15.6, 297],
    // Smaller trees just behind the roofline.
    [-5.8, -4.8, 7.6, 308], [7.3, -5.0, 8.0, 319], [-9.6, -0.4, 8.2, 330], [10.4, 1.0, 9.0, 341],
    [-22.6, 13.0, 14.0, 352], [20.6, 18.0, 14.4, 363],
  ];

  const tierGeos = [
    jitterGeometry(new THREE.ConeGeometry(1, 1, 8, 1), 0.34, 711, 0.08),
    jitterGeometry(new THREE.ConeGeometry(1, 1, 8, 1), 0.3, 712, 0.07),
  ];
  const matByKey = { deep: m.pineDeep, mid: m.pineMid, light: m.pineLight };
  const groups = {};
  const trunkMatrices = [];
  const dummy = new THREE.Object3D();

  pines.forEach(([x, z, height, seed]) => {
    const baseY = terrainHeight(x, z) - 0.08;
    const trunkH = height * 0.66;
    dummy.position.set(x, baseY + trunkH / 2, z);
    dummy.rotation.set((random() - 0.5) * 0.035, random() * TAU, (random() - 0.5) * 0.035);
    dummy.scale.set(height * 0.023 + 0.06, trunkH, height * 0.023 + 0.06);
    dummy.updateMatrix();
    trunkMatrices.push(dummy.matrix.clone());

    for (let tier = 0; tier < 6; tier += 1) {
      const frac = tier / 5;
      const matKey = tier < 2 ? 'deep' : tier < 4 ? 'mid' : 'light';
      const geoKey = (seed + tier) % 2;
      const key = `${geoKey}-${matKey}`;
      if (!groups[key]) groups[key] = { geoKey, matKey, matrices: [] };
      const radius = height * (0.222 * (1 - frac * 0.82)) * (0.94 + random() * 0.13);
      const tierH = height * 0.31 * (1 - frac * 0.26);
      const y = baseY + height * (0.24 + frac * 0.128);
      dummy.position.set(
        x + (random() - 0.5) * 0.16,
        y,
        z + (random() - 0.5) * 0.16,
      );
      dummy.rotation.set((random() - 0.5) * 0.08, random() * TAU, (random() - 0.5) * 0.08);
      dummy.scale.set(radius * (1.04 + random() * 0.08), tierH, radius * 0.92);
      dummy.updateMatrix();
      groups[key].matrices.push(dummy.matrix.clone());
    }
  });

  // Trunks.
  const trunkGeo = new THREE.CylinderGeometry(0.58, 1.0, 1, 6);
  const trunks = new THREE.InstancedMesh(trunkGeo, m.barkDark, trunkMatrices.length);
  trunkMatrices.forEach((matrix, i) => trunks.setMatrixAt(i, matrix));
  trunks.castShadow = true;
  trunks.receiveShadow = true;
  root.add(trunks);

  // Tiered foliage, grouped by geometry and shade so the forest costs only a
  // handful of draw calls even with forty pines.
  Object.values(groups).forEach((group) => {
    const mesh = new THREE.InstancedMesh(tierGeos[group.geoKey], matByKey[group.matKey], group.matrices.length);
    group.matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  });
  ctx.pineCount = pines.length;
}

function buildGiantTree(ctx, root) {
  const m = ctx.materials;
  const tx = -6.7;
  const tz = -0.15;
  const baseY = terrainHeight(tx, tz) - 0.03;
  const tree = new THREE.Group();
  tree.name = 'old-storybook-tree';
  tree.position.set(tx, baseY, tz);
  root.add(tree);
  const random = mulberry32(17631);

  // Massive, gently twisting trunk.
  const trunkLocal = [
    new THREE.Vector3(0, -0.1, 0),
    new THREE.Vector3(-0.24, 1.65, 0.18),
    new THREE.Vector3(0.14, 3.45, 0.06),
    new THREE.Vector3(-0.25, 5.25, -0.24),
    new THREE.Vector3(-0.52, 7.05, -0.4),
  ];
  const trunk = new THREE.Mesh(
    createTaperedTube(trunkLocal, 1.2, 0.42, { tubular: 26, radial: 10, power: 0.82, uvRepeat: 2.5 }).geometry,
    m.bark,
  );
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  // Spreading roots gripping the moss.
  const rootCount = 7;
  for (let i = 0; i < rootCount; i += 1) {
    const a = (i / rootCount) * TAU + 0.35 + (random() - 0.5) * 0.25;
    const reach = 1.35 + random() * 0.9;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const endX = tx + dx * reach;
    const endZ = tz + dz * reach;
    const endY = terrainHeight(endX, endZ) - baseY + 0.025;
    const points = [
      new THREE.Vector3(dx * 0.42, 0.72, dz * 0.42),
      new THREE.Vector3(dx * 0.86, 0.34, dz * 0.86),
      new THREE.Vector3(dx * reach * 0.82, endY + 0.12, dz * reach * 0.82),
      new THREE.Vector3(dx * reach, endY, dz * reach),
    ];
    const rootMesh = new THREE.Mesh(
      createTaperedTube(points, 0.34, 0.06, { tubular: 9, radial: 7 }).geometry,
      m.bark,
    );
    rootMesh.castShadow = true;
    rootMesh.receiveShadow = true;
    tree.add(rootMesh);
  }

  // Heavy boughs reaching over the cottage roof and out toward the clearing.
  const branchSpecs = [
    [[-0.25, 5.5, -0.2], [-2.4, 6.5, 0.0], [-4.1, 6.9, 0.5], 0.38, 0.08],
    [[-0.1, 6.1, -0.25], [2.0, 6.8, -0.7], [4.0, 7.35, -1.45], 0.35, 0.07],
    [[-0.4, 6.6, -0.35], [-1.4, 8.3, -0.7], [-1.9, 9.8, -1.2], 0.3, 0.06],
    [[-0.4, 5.9, 0.0], [-1.5, 6.4, 2.2], [-2.9, 6.5, 3.6], 0.3, 0.065],
    [[-0.2, 6.3, -0.3], [0.8, 7.6, -1.8], [1.0, 9.4, -2.4], 0.25, 0.055],
    [[-0.3, 5.3, -0.1], [-2.2, 5.6, -1.8], [-3.7, 5.9, -2.7], 0.26, 0.06],
    [[-0.2, 6.9, -0.3], [-3.0, 7.8, -1.0], [-5.0, 7.7, -1.4], 0.2, 0.05],
    [[-0.2, 5.8, 0.1], [-0.7, 6.2, 1.5], [-1.3, 6.8, 2.9], 0.23, 0.05],
  ];
  branchSpecs.forEach((spec) => {
    const pts = [spec[0], spec[1], spec[2]].map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const branch = new THREE.Mesh(
      createTaperedTube(pts, spec[3], spec[4], { tubular: 16, radial: 7, uvRepeat: 1.5 }).geometry,
      m.bark,
    );
    branch.castShadow = true;
    branch.receiveShadow = true;
    tree.add(branch);
  });

  // Hand-jittered, flat-shaded foliage masses.
  const foliageGeos = [
    jitterGeometry(new THREE.IcosahedronGeometry(1, 2), 0.28, 811, 0.2),
    jitterGeometry(new THREE.IcosahedronGeometry(1, 2), 0.31, 812, 0.2),
    jitterGeometry(new THREE.IcosahedronGeometry(1, 2), 0.25, 813, 0.2),
  ];
  const foliageMats = [m.leafDeep, m.leafMid, m.leafLight, m.leafOlive];
  const clusters = [
    [-2.9, 7.5, 0.8, 2.8, 1.7, 2.5, 0],
    [-4.8, 7.9, 1.1, 3.0, 1.8, 2.9, 1],
    [-0.2, 8.3, -0.2, 3.2, 1.9, 2.8, 0],
    [1.7, 8.4, 0.0, 2.6, 1.7, 2.4, 1],
    [3.8, 8.3, -0.8, 2.8, 1.8, 2.6, 2],
    [1.4, 8.0, -2.4, 2.2, 1.5, 2.2, 0],
    [-2.7, 8.9, -1.8, 2.8, 2.0, 2.5, 1],
    [-5.3, 8.7, -0.8, 2.7, 1.8, 2.4, 2],
    [-7.0, 8.0, -0.2, 2.6, 1.6, 2.3, 0],
    [-4.2, 9.8, -1.9, 2.5, 1.7, 2.2, 1],
    [-1.5, 9.8, 0.8, 2.4, 1.6, 2.3, 2],
    [2.6, 9.7, -1.9, 2.4, 1.6, 2.1, 1],
    [-2.4, 6.9, 3.4, 2.5, 1.6, 2.3, 1],
    [-0.3, 7.5, 2.7, 2.4, 1.6, 2.2, 0],
    [-6.2, 6.8, -2.6, 2.6, 1.6, 2.3, 0],
    [-8.3, 7.1, -2.5, 2.4, 1.5, 2.2, 1],
    [-4.9, 6.5, -3.1, 2.2, 1.4, 2.0, 2],
    [0.3, 7.2, -3.6, 2.2, 1.5, 2.1, 0],
    [-2.2, 7.3, 1.6, 2.0, 1.4, 1.8, 2],
    [4.6, 8.9, -2.0, 2.0, 1.4, 1.9, 0],
    [-6.0, 9.9, 0.7, 2.2, 1.5, 2.0, 0],
    [-8.6, 8.7, 1.0, 2.0, 1.4, 1.9, 2],
    [-6.4, 7.7, 2.1, 2.0, 1.4, 1.8, 1],
    [2.9, 8.9, 1.3, 2.0, 1.4, 1.9, 3],
  ];
  clusters.forEach(([dx, dy, dz, sx, sy, sz, colorIndex], i) => {
    const mat = foliageMats[colorIndex].clone();
    mat.color.multiplyScalar(0.87 + random() * 0.27);
    const foliage = new THREE.Mesh(foliageGeos[i % foliageGeos.length], mat);
    foliage.position.set(dx, dy, dz);
    foliage.scale.set(sx, sy, sz);
    foliage.rotation.set((random() - 0.5) * 0.5, random() * TAU, (random() - 0.5) * 0.35);
    foliage.castShadow = true;
    foliage.receiveShadow = true;
    tree.add(foliage);
  });

  // Hanging curtains of moss and a few scattered leaves.
  const vineAnchors = [
    [-3.1, 6.5, 2.7], [-2.6, 7.0, 1.4], [0.6, 7.0, 2.0], [2.8, 7.2, 0.3],
    [-6.5, 6.8, 0.7], [-5.6, 6.9, -1.8], [-1.0, 7.0, -2.0], [0.7, 7.1, -2.4],
  ];
  vineAnchors.forEach(([dx, dy, dz], i) => {
    const drop = 1.25 + random() * 1.15;
    const pts = [
      new THREE.Vector3(dx, dy, dz),
      new THREE.Vector3(dx + (random() - 0.5) * 0.25, dy - drop * 0.35, dz + (random() - 0.5) * 0.25),
      new THREE.Vector3(dx + (random() - 0.5) * 0.35, dy - drop * 0.7, dz + (random() - 0.5) * 0.3),
      new THREE.Vector3(dx + (random() - 0.5) * 0.25, dy - drop, dz + (random() - 0.5) * 0.25),
    ];
    const vine = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.018, 4, false), m.leafDeep);
    tree.add(vine);
    for (let l = 0; l < 3; l += 1) {
      const t = 0.25 + l * 0.25;
      const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), l % 2 ? m.leafMid : m.leafOlive);
      leaf.position.set(dx + (random() - 0.5) * 0.25, dy - drop * t, dz + (random() - 0.5) * 0.25);
      leaf.scale.set(0.09, 0.035, 0.15);
      leaf.rotation.set(random(), random() * TAU, random() * 0.6);
      tree.add(leaf);
    }
  });

  ctx.anchors.greatTree = new THREE.Vector3(tx + 1.0, 0.8, tz + 1.0);
}

function createFernGeometry(seed = 1, frondCount = 9) {
  const random = mulberry32(seed * 719 + 53);
  const positions = [];
  const colors = [];
  const indices = [];
  const palette = [new THREE.Color(0x2c563a), new THREE.Color(0x3c6844), new THREE.Color(0x4a7650), new THREE.Color(0x284c39)];
  let vertexOffset = 0;

  for (let f = 0; f < frondCount; f += 1) {
    const angle = (f / frondCount) * TAU + (random() - 0.5) * 0.45;
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    const sx = -dz;
    const sz = dx;
    const reach = 0.94 + random() * 0.22;
    const heightScale = 0.86 + random() * 0.3;
    const frondColor = palette[Math.floor(random() * palette.length)];
    const leaflets = 12;
    for (let l = 0; l < leaflets; l += 1) {
      const s = 0.17 + (l / (leaflets - 1)) * 0.8;
      const radial = 0.1 + reach * s;
      const cx = dx * radial;
      const cz = dz * radial;
      const cy = 0.045 + (0.64 * Math.sin(s * Math.PI * 0.91) - 0.2 * s) * heightScale;
      const leafLen = 0.35 * Math.pow(Math.sin(Math.PI * clamp(s * 1.02, 0, 1)), 0.62) * (1 - s * 0.24);
      if (leafLen < 0.035) continue;
      for (const side of [-1, 1]) {
        const c = frondColor.clone().multiplyScalar(0.86 + random() * 0.28);
        const light = c.clone().multiplyScalar(1.18);
        const dark = c.clone().multiplyScalar(0.82);
        const p0 = [cx + dx * leafLen * 0.2, cy, cz + dz * leafLen * 0.2];
        const p1 = [
          cx + sx * side * leafLen * 0.5 + dx * leafLen * 0.28,
          cy - leafLen * 0.06,
          cz + sz * side * leafLen * 0.5 + dz * leafLen * 0.28,
        ];
        const p2 = [
          cx + sx * side * leafLen * 0.98 + dx * leafLen * 0.65,
          cy - leafLen * 0.2,
          cz + sz * side * leafLen * 0.98 + dz * leafLen * 0.65,
        ];
        const p3 = [cx + dx * leafLen * 0.62, cy - leafLen * 0.06, cz + dz * leafLen * 0.62];
        positions.push(...p0, ...p1, ...p2, ...p3);
        colors.push(...light.toArray(), ...c.toArray(), ...dark.toArray(), ...c.toArray());
        indices.push(
          vertexOffset, vertexOffset + 1, vertexOffset + 2,
          vertexOffset, vertexOffset + 2, vertexOffset + 3,
        );
        vertexOffset += 4;
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildFerns(ctx, root) {
  const fernGeos = [createFernGeometry(21, 9), createFernGeometry(47, 10), createFernGeometry(63, 8)];
  const fernMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.93,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  const spots = [
    [-4.95, 3.65, 1.5, 0.2, 1], [-5.7, 6.15, 1.35, 1.2, 0], [-3.95, 7.05, 1.05, 2.2, 2],
    [-1.75, 8.7, 1.2, 0.6, 1], [1.2, 10.5, 1.35, 2.8, 0], [3.3, 10.3, 1.12, 1.4, 2],
    [2.75, 9.3, 0.88, 2.0, 1], [6.9, 3.25, 1.25, 0.8, 0], [-8.25, 5.85, 1.5, 2.4, 2],
    [8.8, 8.7, 1.3, 1.5, 1], [-0.55, 13.55, 1.25, 0.2, 0], [4.3, 12.8, 1.25, 2.1, 2],
    [-6.8, 8.6, 1.45, 1.1, 1], [9.4, 2.1, 1.2, 0.4, 0], [-4.1, 10.4, 1.1, 2.6, 2],
  ];
  spots.forEach(([x, z, s, rot, gi], i) => {
    const geo = fernGeos[gi % fernGeos.length];
    const fern = new THREE.Mesh(geo, fernMat);
    fern.position.set(x, terrainHeight(x, z) + 0.015, z);
    fern.scale.setScalar(s);
    fern.rotation.y = rot;
    fern.castShadow = i < 8;
    fern.receiveShadow = true;
    root.add(fern);
  });
}

function buildGrass(ctx, root, pathCurve) {
  const m = ctx.materials;
  const random = mulberry32(12007);
  const samples = pathSamples(pathCurve, 48);
  const count = ctx.quality.mobile ? 1050 : 1750;

  // A single bent grass blade, three triangles, instanced into a whole meadow.
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([
    -0.03, 0, 0, 0.03, 0, 0,
    -0.027, 0.2, 0.015, 0.027, 0.2, 0.015,
    0.035, 0.44, 0.085,
  ], 3));
  geo.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
  geo.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.98,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  const palette = [
    new THREE.Color(0x344c33), new THREE.Color(0x405b39), new THREE.Color(0x4e633e),
    new THREE.Color(0x596b42), new THREE.Color(0x3b573d), new THREE.Color(0x6a7246),
    new THREE.Color(0x2c4834),
  ];
  const grass = new THREE.InstancedMesh(geo, material, count);
  const dummy = new THREE.Object3D();
  let placed = 0;
  let guard = 0;
  while (placed < count && guard < count * 8) {
    guard += 1;
    const x = -14 + random() * 29;
    const z = -6 + random() * 20.8;
    // Keep the building, steps, pond and stepping stones clear.
    if (x > -3.35 && x < 5.9 && z > -2.8 && z < 4.25) continue;
    if (x > -2.55 && x < 0.85 && z >= 4.25 && z < 5.5) continue;
    if (pondDistance(x, z) < 1.07) continue;
    if (distanceToPathSamples(x, z, samples) < 0.6) continue;
    const h = 0.55 + random() * 1.2;
    dummy.position.set(x, terrainHeight(x, z) + 0.005, z);
    dummy.rotation.set((random() - 0.5) * 0.13, random() * TAU, (random() - 0.5) * 0.16);
    dummy.scale.set(0.8 + random() * 0.9, h, 0.8 + random() * 0.9);
    dummy.updateMatrix();
    grass.setMatrixAt(placed, dummy.matrix);
    const c = palette[Math.floor(random() * palette.length)].clone().multiplyScalar(0.82 + random() * 0.36);
    grass.setColorAt(placed, c);
    placed += 1;
  }
  grass.count = placed;
  grass.instanceColor.needsUpdate = true;
  grass.receiveShadow = true;
  root.add(grass);
}

function addGroundFlowerBed(ctx, root, x, z, width, depth, count, seed, palette, extra = {}) {
  const bed = createFlowerBed(ctx, {
    width,
    depth,
    count,
    stemHeight: extra.stemHeight ?? 0.2,
    spreadY: extra.spreadY ?? 0.15,
    palette,
    seed,
    leafCount: extra.leafCount ?? 12,
    leafColors: extra.leafColors,
    petalScale: extra.petalScale ?? 0.95,
  });
  bed.position.set(x, terrainHeight(x, z), z);
  root.add(bed);
}

function buildMeadowFlowers(ctx, root) {
  const whitePink = [0xf4e8cb, 0xf1c9bd, 0xf0d99a, 0xd8d5ea, 0xf8efdd];
  const blueGold = [0xf3dc90, 0xd6c4e1, 0xf2e8ca, 0xb7cfe0, 0xf0c36f];
  addGroundFlowerBed(ctx, root, -2.38, 7.62, 1.25, 0.52, 12, 31, whitePink, { leafCount: 10 });
  addGroundFlowerBed(ctx, root, 3.3, 9.45, 1.45, 0.58, 17, 32, blueGold, { leafCount: 14 });
  addGroundFlowerBed(ctx, root, 2.45, 5.42, 0.66, 0.38, 8, 33, whitePink, { leafCount: 7, stemHeight: 0.16 });
  addGroundFlowerBed(ctx, root, -5.1, 2.85, 1.25, 0.62, 12, 34, blueGold, { leafCount: 12, stemHeight: 0.17 });
  addGroundFlowerBed(ctx, root, 7.55, 9.55, 1.0, 0.5, 10, 35, whitePink, { leafCount: 8 });
  addGroundFlowerBed(ctx, root, -0.25, 11.7, 0.72, 0.42, 8, 36, blueGold, { leafCount: 6, stemHeight: 0.16 });
}

function buildMushroomRing(ctx, root) {
  const cx = 1.35;
  const cz = 6.15;
  const baseY = terrainHeight(cx, cz);
  const group = new THREE.Group();
  group.name = 'fairy-ring';
  group.position.set(cx, baseY, cz);
  root.add(group);
  const random = mulberry32(7511);
  const ring = [
    [0.32, 0.96, 0.86, 0.32, 0x61ead4, true],
    [1.22, 1.0, 0.42, 0.2, 0x89f2bf, false],
    [2.16, 1.04, 0.54, 0.24, 0x58dfd8, false],
    [3.25, 0.93, 0.29, 0.155, 0x78ebcf, false],
    [4.28, 1.0, 0.46, 0.2, 0x68e9c2, false],
    [5.3, 0.96, 0.63, 0.265, 0x4edbdb, false],
  ];
  ring.forEach(([angle, radius, height, capRadius, color, withLight], i) => {
    const x = Math.cos(angle) * radius + (random() - 0.5) * 0.08;
    const z = Math.sin(angle) * radius * 0.92 + (random() - 0.5) * 0.08;
    const m = createGlowMushroom(ctx, {
      height,
      capRadius,
      glowColor: color,
      phase: 0.4 + i * 0.73,
      withLight,
      lightIntensity: 2.2,
      lightDistance: 6.5,
    });
    m.position.set(x, terrainHeight(cx + x, cz + z) - baseY - 0.015, z);
    group.add(m);
  });
  // A mossy heart to the ring.
  const moss = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), ctx.materials.mossLight);
  moss.position.set(0.12, 0.01, -0.02);
  moss.scale.set(0.38, 0.07, 0.32);
  group.add(moss);

  // A few stray glow-caps at the roots of the old tree and the pond bank.
  [
    [-4.62, 3.95, 0.3, 0.135, 0x7be7c6, 0.4],
    [-5.62, 1.25, 0.24, 0.12, 0x5be7d4, 1.1],
    [3.0, 9.02, 0.25, 0.11, 0x8beea6, 2.3],
    [6.95, 4.6, 0.2, 0.1, 0x6ce6c7, 3.4],
    [1.12, 4.42, 0.21, 0.09, 0x70e7c9, 4.2],
  ].forEach(([x, z, height, capRadius, color, phase]) => {
    const m = createGlowMushroom(ctx, { height, capRadius, glowColor: color, phase, withLight: false });
    m.position.set(x, terrainHeight(x, z), z);
    root.add(m);
  });

  ctx.anchors.mushrooms = new THREE.Vector3(cx + 0.35, baseY + 1.28, cz + 0.35);
}

function buildRocks(ctx, root, pathCurve) {
  const random = mulberry32(15263);
  const samples = pathSamples(pathCurve, 36);
  const spots = [
    [-4.7, 6.1, 0.72, 0.46, 0.62], [-5.2, 4.7, 0.48, 0.32, 0.46],
    [3.1, 10.45, 0.78, 0.5, 0.66], [2.1, 11.8, 0.48, 0.3, 0.44],
    [-2.95, 11.3, 0.68, 0.44, 0.52], [7.9, 9.75, 0.86, 0.52, 0.68],
    [8.65, 7.5, 0.45, 0.3, 0.42], [-7.15, 8.05, 0.82, 0.53, 0.66],
    [-7.3, 3.8, 0.46, 0.3, 0.42], [4.6, 3.2, 0.56, 0.36, 0.48],
    [10.5, 2.2, 0.95, 0.65, 0.8], [-9.4, 1.2, 1.04, 0.7, 0.88],
    [-1.8, 12.8, 0.65, 0.4, 0.52], [5.8, 12.1, 0.8, 0.5, 0.7],
    [-10.5, 6.5, 0.78, 0.52, 0.64], [10.9, 11.0, 0.56, 0.38, 0.5],
    [-6.5, 12.6, 0.72, 0.46, 0.62], [0.5, 14.7, 0.55, 0.34, 0.5],
  ].filter(([x, z]) => pondDistance(x, z) > 1.05 && distanceToPathSamples(x, z, samples) > 0.6);

  const geo = jitterGeometry(new THREE.DodecahedronGeometry(1, 1), 0.26, 441, 0.2);
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.99, flatShading: true });
  const mesh = new THREE.InstancedMesh(geo, material, spots.length);
  const dummy = new THREE.Object3D();
  spots.forEach(([x, z, sx, sy, sz], i) => {
    dummy.position.set(x, terrainHeight(x, z) + sy * 0.36, z);
    dummy.rotation.set(random() * 0.3, random() * TAU, random() * 0.3);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, new THREE.Color([0x747e78, 0x878578, 0x65736f, 0x7d7d70][Math.floor(random() * 4)]));
  });
  mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  root.add(mesh);

  // Soft moss caps on a few of the boulders.
  const moss = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), ctx.materials.moss, Math.min(10, spots.length));
  for (let i = 0; i < Math.min(10, spots.length); i += 1) {
    const [x, z, sx, sy, sz] = spots[i];
    dummy.position.set(x - sx * 0.1, terrainHeight(x, z) + sy * 0.72, z + sz * 0.08);
    dummy.rotation.set(0, random() * TAU, 0);
    dummy.scale.set(sx * 0.58, sy * 0.2, sz * 0.56);
    dummy.updateMatrix();
    moss.setMatrixAt(i, dummy.matrix);
  }
  moss.receiveShadow = true;
  root.add(moss);
}

function buildSignpost(ctx, root) {
  const m = ctx.materials;
  const x = -2.78;
  const z = 9.35;
  const group = new THREE.Group();
  group.position.set(x, terrainHeight(x, z), z);
  // Turn the board toward the main viewpoint so it can actually be read.
  group.rotation.y = Math.atan2(11.5 - x, 20.0 - z);
  group.rotation.z = -0.025;
  root.add(group);

  const post = new THREE.Mesh(new RoundedBoxGeometry(0.13, 1.62, 0.13, 2, 0.035), m.woodDark);
  post.position.y = 0.81;
  post.castShadow = true;
  group.add(post);
  const boardBack = new THREE.Mesh(new RoundedBoxGeometry(1.46, 0.56, 0.1, 2, 0.065), m.woodDark);
  boardBack.position.set(0, 1.13, 0.01);
  boardBack.castShadow = true;
  group.add(boardBack);
  const signMat = new THREE.MeshStandardMaterial({
    map: ctx.tex.sign,
    transparent: true,
    roughness: 0.84,
    metalness: 0,
    emissive: new THREE.Color(0x2c1c0f),
    emissiveMap: ctx.tex.sign,
    emissiveIntensity: 0.35,
    alphaTest: 0.05,
  });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.54), signMat);
  face.position.set(0, 1.13, 0.066);
  group.add(face);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.15, 8), m.copper);
  cap.position.y = 1.68;
  group.add(cap);
  const moss = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), m.moss);
  moss.position.set(0.12, 0.04, 0.06);
  moss.scale.set(0.24, 0.055, 0.2);
  group.add(moss);
}

export function buildNature(ctx, root) {
  buildPath(ctx, root);
  buildLanternPosts(ctx, root);
  buildPines(ctx, root);
  buildGiantTree(ctx, root);
  buildFerns(ctx, root);
  buildGrass(ctx, root, ctx.pathCurve);
  buildMeadowFlowers(ctx, root);
  buildMushroomRing(ctx, root);
  buildRocks(ctx, root, ctx.pathCurve);
  buildSignpost(ctx, root);
}
