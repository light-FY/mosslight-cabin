import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TAU, mulberry32, clamp, lerp, createTaperedTube } from './utils.js';
import { createLantern, createFlowerBed } from './props.js';

function addBox(parent, material, size, position, options = {}) {
  const [w, h, d] = size;
  const radius = options.radius ?? Math.min(w, h, d) * 0.08;
  const maxRadius = Math.min(w, h, d) * 0.48;
  const geometry = radius > 0.001
    ? new RoundedBoxGeometry(w, h, d, options.segments ?? 1, Math.min(radius, maxRadius))
    : new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(position[0], position[1], position[2]);
  if (options.rotation) mesh.rotation.set(...options.rotation);
  mesh.castShadow = options.castShadow ?? true;
  mesh.receiveShadow = options.receiveShadow ?? true;
  if (options.name) mesh.name = options.name;
  parent.add(mesh);
  return mesh;
}

function addBeamXY(parent, material, from, to, z, thickness = 0.15, depth = 0.12) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const length = Math.hypot(dx, dy);
  return addBox(
    parent,
    material,
    [length, thickness, depth],
    [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, z],
    { radius: thickness * 0.24, rotation: [0, 0, Math.atan2(dy, dx)] },
  );
}

function addRoundWindow(ctx, parent, options) {
  const {
    x, y, z,
    glassRadius,
    frameRadius,
    frameTube,
    outerRadius = 0,
    glassMaterial,
    rotationY = 0,
    bars = true,
    bolts = 8,
    glow = true,
    glowScale = 2.3,
    glowOpacity = 0.27,
    frameMaterial,
    outerMaterial,
  } = options;
  const m = ctx.materials;
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rotationY;
  parent.add(group);

  const glass = new THREE.Mesh(new THREE.CircleGeometry(glassRadius, 48), glassMaterial);
  glass.position.z = 0.026;
  group.add(glass);

  const frame = new THREE.Mesh(
    new THREE.TorusGeometry(frameRadius, frameTube, 10, 44),
    frameMaterial ?? m.woodDoor,
  );
  frame.position.z = 0.075;
  frame.castShadow = true;
  frame.receiveShadow = true;
  group.add(frame);

  if (outerRadius > 0) {
    const outer = new THREE.Mesh(
      new THREE.TorusGeometry(outerRadius, frameTube * 0.38, 8, 48),
      outerMaterial ?? m.woodPale,
    );
    outer.position.z = 0.085;
    outer.castShadow = true;
    group.add(outer);
  }

  if (bars) {
    const span = glassRadius * 1.78;
    const thickness = Math.max(0.045, glassRadius * 0.105);
    addBox(group, m.woodDark, [span, thickness, thickness * 1.1], [0, 0, 0.105], {
      radius: thickness * 0.28,
      castShadow: false,
    });
    addBox(group, m.woodDark, [thickness, span, thickness * 1.1], [0, 0, 0.108], {
      radius: thickness * 0.28,
      castShadow: false,
    });
  }

  if (bolts > 0 && outerRadius > 0) {
    const boltGeo = new THREE.SphereGeometry(frameTube * 0.38, 8, 6);
    for (let i = 0; i < bolts; i += 1) {
      const a = (i / bolts) * TAU + Math.PI / bolts;
      const bolt = new THREE.Mesh(boltGeo, m.brass);
      bolt.position.set(Math.cos(a) * outerRadius, Math.sin(a) * outerRadius, 0.11);
      group.add(bolt);
    }
  }

  if (glow) {
    const glowMat = new THREE.SpriteMaterial({
      map: ctx.tex.glow,
      color: new THREE.Color().setRGB(1.0, 0.56, 0.24),
      transparent: true,
      opacity: glowOpacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    const sprite = new THREE.Sprite(glowMat);
    sprite.position.set(0, 0, 0.3);
    sprite.scale.setScalar(glowScale);
    sprite.renderOrder = 4;
    group.add(sprite);
    ctx.windowGlowMaterials.push(glowMat);
    ctx.windowGlowBase.push(glowOpacity);
  }
  return group;
}

function buildWallsAndFoundation(ctx, root) {
  const m = ctx.materials;
  const random = mulberry32(4321);

  // The core below the plaster is almost entirely hidden; it stops any gaps
  // between stones from showing daylight through the floor.
  addBox(root, m.stoneDark, [6.04, 0.98, 4.66], [0, 0.47, 0], { radius: 0.08 });

  // Plaster walls: front, back and the two returns.
  addBox(root, m.plaster, [6.2, 2.95, 0.22], [0, 2.475, 2.29], { radius: 0.06, name: 'front-wall' });
  addBox(root, m.plaster, [6.2, 2.95, 0.22], [0, 2.475, -2.29], { radius: 0.06 });
  addBox(root, m.plaster, [0.22, 2.95, 4.58], [-2.99, 2.475, 0], { radius: 0.06 });
  addBox(root, m.plaster, [0.22, 2.95, 4.58], [2.99, 2.475, 0], { radius: 0.06 });

  // Gables, built as real triangular extrusions.
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-3.1, 0);
  gableShape.lineTo(3.1, 0);
  gableShape.lineTo(0, 2.1);
  gableShape.closePath();
  [1, -1].forEach((side) => {
    const geo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.22, bevelEnabled: false, curveSegments: 1 });
    geo.translate(0, 0, -0.11);
    const mesh = new THREE.Mesh(geo, m.plaster);
    mesh.position.set(0, 3.95, side * 2.29);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  });

  // Warm timber frame — a little crooked, as every storybook house should be.
  const timber = [
    // Front sill, belt and wall plate.
    [[6.26, 0.17, 0.18], [0, 1.04, 2.44]],
    [[6.26, 0.16, 0.16], [0, 3.8, 2.435]],
    [[6.28, 0.18, 0.17], [0, 4.03, 2.455]],
    // Back.
    [[6.26, 0.17, 0.18], [0, 1.04, -2.44]],
    [[6.26, 0.16, 0.16], [0, 3.8, -2.435]],
    // Sides.
    [[0.18, 0.17, 4.96], [-3.13, 1.04, 0]],
    [[0.18, 0.17, 4.96], [3.13, 1.04, 0]],
    [[0.16, 0.16, 4.96], [-3.13, 3.8, 0]],
    [[0.16, 0.16, 4.96], [3.13, 3.8, 0]],
    // Corner posts.
    [[0.26, 2.86, 0.26], [-3.05, 2.47, 2.37]],
    [[0.26, 2.86, 0.26], [3.05, 2.47, 2.37]],
    [[0.26, 2.86, 0.26], [-3.05, 2.47, -2.37]],
    [[0.26, 2.86, 0.26], [3.05, 2.47, -2.37]],
    // The slim post between door and round window.
    [[0.15, 2.76, 0.13], [0.43, 2.45, 2.455]],
    // Side studs, placed so the little side window has room to breathe.
    [[0.14, 2.76, 0.17], [-3.135, 2.45, -1.38]],
    [[0.14, 2.76, 0.17], [-3.135, 2.45, 1.45]],
    [[0.14, 2.76, 0.17], [3.135, 2.45, -1.45]],
    // Gable verticals and top plate.
    [[0.16, 0.97, 0.13], [-1.38, 4.59, 2.44]],
    [[0.16, 0.97, 0.13], [1.38, 4.59, 2.44]],
    [[0.15, 0.15, 0.12], [0, 5.98, 2.425]],
  ];
  timber.forEach(([size, pos], index) => {
    const mesh = addBox(root, index % 5 === 0 ? m.wood : m.woodDark, size, pos, { radius: 0.035 });
    mesh.rotation.z = (random() - 0.5) * 0.008;
  });

  // Diagonal braces in the gables and along the front-left panel.
  addBeamXY(root, m.woodDark, [-2.72, 4.13], [-1.42, 4.85], 2.45, 0.15, 0.13);
  addBeamXY(root, m.woodDark, [2.72, 4.13], [1.42, 4.85], 2.45, 0.15, 0.13);
  addBeamXY(root, m.wood, [-2.92, 1.23], [-1.73, 2.56], 2.455, 0.16, 0.11);

  // Foundation stones, instanced all around the base.
  const stoneGeo = new RoundedBoxGeometry(1, 1, 1, 1, 0.1);
  const transforms = [];
  const rows = [0.18, 0.49, 0.79];
  rows.forEach((cy, row) => {
    // Front and back.
    [2.48, -2.48].forEach((z) => {
      let x = -3.13 - (row % 2) * 0.12;
      while (x < 3.1) {
        const w = 0.34 + random() * 0.26;
        transforms.push({
          x: x + w / 2,
          y: cy + (random() - 0.5) * 0.035,
          z: z + (random() - 0.5) * 0.035,
          sx: w - 0.025,
          sy: 0.27 + random() * 0.035,
          sz: 0.31 + random() * 0.05,
          ry: (random() - 0.5) * 0.055,
          color: [0x6c746c, 0x76776d, 0x878477, 0x5d6863, 0x8b806e][Math.floor(random() * 5)],
        });
        x += w;
      }
    });
    // Sides.
    [-3.18, 3.18].forEach((x) => {
      let z = -2.35 - (row % 2) * 0.1;
      while (z < 2.35) {
        const d = 0.36 + random() * 0.26;
        transforms.push({
          x: x + (random() - 0.5) * 0.04,
          y: cy + (random() - 0.5) * 0.04,
          z: z + d / 2,
          sx: 0.31 + random() * 0.045,
          sy: 0.27 + random() * 0.04,
          sz: d - 0.025,
          ry: (random() - 0.5) * 0.055,
          color: [0x6c746c, 0x76776d, 0x878477, 0x5d6863][Math.floor(random() * 4)],
        });
        z += d;
      }
    });
  });
  const stones = new THREE.InstancedMesh(stoneGeo, m.stoneInst, transforms.length);
  const dummy = new THREE.Object3D();
  transforms.forEach((t, i) => {
    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.set(0, t.ry, 0);
    dummy.scale.set(t.sx, t.sy, t.sz);
    dummy.updateMatrix();
    stones.setMatrixAt(i, dummy.matrix);
    stones.setColorAt(i, new THREE.Color(t.color));
  });
  stones.instanceColor.needsUpdate = true;
  stones.castShadow = true;
  stones.receiveShadow = true;
  root.add(stones);

  // Rosettes on the four gable-end bargeboards add a hand-carved rhythm.
  const rosetteGeo = new THREE.TorusGeometry(0.105, 0.028, 6, 16);
  [-2.9, -2.25, 2.25, 2.9].forEach((x, i) => {
    const rosette = new THREE.Mesh(rosetteGeo, m.woodPale);
    rosette.position.set(x, 4.1, 2.55 + i * 0.0005);
    root.add(rosette);
  });
}

function buildDoorAndArch(ctx, root) {
  const m = ctx.materials;
  const random = mulberry32(551);
  const doorX = -0.82;
  const doorY = 1.08;
  const doorW = 1.1;
  const doorH = 1.95;
  const radius = doorW / 2;
  const rectH = doorH - radius;
  const doorZ = 2.4;

  const door = new THREE.Group();
  door.position.set(doorX, doorY, doorZ);
  root.add(door);

  // Door silhouette: a rectangle with a semicircular head.
  const shape = new THREE.Shape();
  shape.moveTo(-radius, 0);
  shape.lineTo(radius, 0);
  shape.lineTo(radius, rectH);
  shape.absarc(0, rectH, radius, 0, Math.PI, false);
  shape.lineTo(-radius, 0);
  const panelGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.11,
    bevelEnabled: false,
    curveSegments: 28,
  });
  panelGeo.translate(0, 0, 0.02);
  const panel = new THREE.Mesh(panelGeo, m.woodDoor);
  panel.castShadow = true;
  panel.receiveShadow = true;
  door.add(panel);

  // Vertical boards across the square part of the door.
  const boardW = doorW / 5;
  for (let i = 0; i < 5; i += 1) {
    addBox(
      door,
      i % 2 === 0 ? m.woodWarm : m.woodDoor,
      [boardW - 0.018, rectH - 0.01, 0.055],
      [-radius + boardW * (i + 0.5), rectH / 2, 0.14],
      { radius: 0.022 },
    );
  }
  // Radiating seams in the arched fan.
  for (let i = 0; i < 7; i += 1) {
    const a = lerp(0.18, Math.PI - 0.18, i / 6);
    const seam = addBox(
      door,
      m.woodDark,
      [0.022, radius * 0.88, 0.026],
      [Math.cos(a) * radius * 0.44, rectH + Math.sin(a) * radius * 0.44, 0.145],
      { radius: 0.005, castShadow: false },
    );
    seam.rotation.z = a - Math.PI / 2;
  }

  // Little porthole window in the door.
  const port = addRoundWindow(ctx, door, {
    x: 0.01,
    y: 0.97,
    z: 0.145,
    glassRadius: 0.165,
    frameRadius: 0.195,
    frameTube: 0.038,
    outerRadius: 0.232,
    glassMaterial: m.windowSmall,
    bars: false,
    bolts: 6,
    glow: false,
  });
  port.position.z = 0.145;

  // Wrought-iron strap hinges.
  [-0.5, 0.46].forEach((hy, idx) => {
    addBox(door, m.iron, [0.69, 0.075, 0.034], [-radius + 0.4, rectH + hy, 0.175], {
      radius: 0.025,
      castShadow: false,
    });
    const knuckle = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.1, 8), m.iron);
    knuckle.position.set(-radius + 0.055, rectH + hy, 0.18);
    door.add(knuckle);
    for (let s = 0; s < 4; s += 1) {
      const stud = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), m.iron);
      stud.position.set(-radius + 0.14 + s * 0.145, rectH + hy, 0.197);
      door.add(stud);
    }
    // A slightly pointed, hand-forged end.
    const tip = addBox(door, m.iron, [0.11, 0.075, 0.03], [-radius + 0.796, rectH + hy, 0.175], {
      radius: 0.014,
      castShadow: false,
      rotation: [0, 0, Math.PI / 4],
    });
    tip.name = `hinge-tip-${idx}`;
  });

  // Ring handle on a small iron backplate.
  addBox(door, m.iron, [0.095, 0.175, 0.022], [0.28, 0.72, 0.172], { radius: 0.035, castShadow: false });
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.022, 8, 24), m.iron);
  handle.position.set(0.28, 0.675, 0.21);
  handle.rotation.z = 0.16;
  door.add(handle);
  const handleKnob = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 6), m.iron);
  handleKnob.position.set(0.28, 0.765, 0.19);
  door.add(handleKnob);

  // Stone voussoirs and jambs framing the opening.
  const archGroup = new THREE.Group();
  archGroup.position.set(doorX, doorY, 2.56);
  root.add(archGroup);
  const archCenterY = rectH;
  const stoneRadius = radius + 0.145;
  const archCount = 11;
  for (let i = 0; i < archCount; i += 1) {
    const a = lerp(0.075, Math.PI - 0.075, i / (archCount - 1));
    const keystone = i === Math.floor(archCount / 2);
    const stone = addBox(
      archGroup,
      [m.stoneWarm, m.stone, m.stoneLight, m.stone, m.stoneWarm][i % 5],
      [keystone ? 0.27 : 0.205 + (random() - 0.5) * 0.035, keystone ? 0.36 : 0.3 + (random() - 0.5) * 0.04, 0.36],
      [Math.cos(a) * stoneRadius, archCenterY + Math.sin(a) * stoneRadius, 0],
      { radius: 0.055, rotation: [0, 0, a - Math.PI / 2] },
    );
    stone.rotation.y = (random() - 0.5) * 0.05;
  }
  [-1, 1].forEach((side) => {
    for (let row = 0; row < 4; row += 1) {
      const hy = 0.25 + row * 0.32 + (row % 2) * 0.015;
      addBox(
        archGroup,
        [m.stone, m.stoneWarm, m.stoneLight, m.stoneWarm][(row + (side > 0 ? 1 : 0)) % 4],
        [0.3 + (random() - 0.5) * 0.045, 0.285, 0.36],
        [side * (stoneRadius + (random() - 0.5) * 0.012), hy, (random() - 0.5) * 0.03],
        { radius: 0.055, rotation: [0, (random() - 0.5) * 0.04, (random() - 0.5) * 0.025] },
      );
    }
  });

  // Worn stone threshold bridging door and porch.
  addBox(root, m.stoneLight, [1.72, 0.14, 0.52], [doorX, 1.0, 2.56], { radius: 0.065 });

  // The door has its own small glow in the winter evenings.
  ctx.anchors.door = new THREE.Vector3(doorX, doorY + 2.04, 2.62);
}

function buildMainWindows(ctx, root) {
  const m = ctx.materials;
  const mainX = 1.56;
  const mainY = 2.56;

  addRoundWindow(ctx, root, {
    x: mainX,
    y: mainY,
    z: 2.435,
    glassRadius: 0.57,
    frameRadius: 0.615,
    frameTube: 0.082,
    outerRadius: 0.71,
    glassMaterial: m.windowMain,
    glowScale: 2.75,
    glowOpacity: 0.25,
  });

  // Window sill.
  addBox(root, m.woodWarm, [1.9, 0.14, 0.5], [mainX, 1.885, 2.63], { radius: 0.045 });

  // Attic eye.
  addRoundWindow(ctx, root, {
    x: 0,
    y: 4.84,
    z: 2.415,
    glassRadius: 0.35,
    frameRadius: 0.39,
    frameTube: 0.06,
    outerRadius: 0.45,
    glassMaterial: m.windowTower,
    glowScale: 1.7,
    glowOpacity: 0.2,
    bolts: 8,
  });

  // A quiet round window on the west wall, for anyone who wanders around.
  addRoundWindow(ctx, root, {
    x: -3.115,
    y: 2.55,
    z: 0.25,
    glassRadius: 0.36,
    frameRadius: 0.4,
    frameTube: 0.068,
    outerRadius: 0.475,
    glassMaterial: m.windowSmall,
    rotationY: -Math.PI / 2,
    glowScale: 2.0,
    glowOpacity: 0.18,
  });

  // Window flower box.
  addBox(root, m.woodWarm, [1.65, 0.34, 0.36], [mainX, 1.64, 2.66], { radius: 0.055 });
  addBox(root, m.woodDark, [1.74, 0.085, 0.42], [mainX, 1.83, 2.66], { radius: 0.035 });
  addBox(root, m.soil, [1.43, 0.055, 0.25], [mainX, 1.865, 2.66], { radius: 0.02 });
  // Two wrought brackets under the box.
  [-0.55, 0.55].forEach((dx) => {
    const bracket = addBox(root, m.iron, [0.07, 0.27, 0.08], [mainX + dx, 1.42, 2.68], { radius: 0.015 });
    bracket.rotation.x = 0.16;
  });
  const bed = createFlowerBed(ctx, {
    width: 1.42,
    depth: 0.22,
    count: 25,
    stemHeight: 0.12,
    spreadY: 0.17,
    seed: 11,
    leafCount: 26,
    leafColors: [0x3a5c33, 0x4f6d3f, 0x617a49],
    palette: [0xf7e9c2, 0xf3c265, 0xeca7a5, 0xd7c6dc, 0xffd890, 0xf6ede0],
  });
  bed.position.set(mainX, 1.86, 2.69);
  root.add(bed);
  // A few trailing sprigs spill over the front edge.
  const sprigGeo = new THREE.IcosahedronGeometry(1, 1);
  const sprigMat = ctx.materials.leafMid;
  for (let i = 0; i < 8; i += 1) {
    const sprig = new THREE.Mesh(sprigGeo, sprigMat);
    sprig.position.set(mainX - 0.68 + i * 0.195, 1.76 - (i % 3) * 0.075, 2.885);
    sprig.scale.set(0.11, 0.055, 0.08);
    sprig.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.45;
    root.add(sprig);
  }

  // Point lights spilling from the main and attic windows.
  const windowLight = new THREE.PointLight(0xffad60, 5.2, 9, 2);
  windowLight.position.set(mainX, 2.48, 3.15);
  windowLight.userData.baseIntensity = 5.2;
  windowLight.userData.isWarm = true;
  root.add(windowLight);
  ctx.warmLights.push(windowLight);

  ctx.anchors.window = new THREE.Vector3(mainX, mainY + 0.95, 2.68);
  ctx.anchors.attic = new THREE.Vector3(0, 5.12, 2.7);
}

function buildPorch(ctx, root) {
  const m = ctx.materials;
  const random = mulberry32(7741);
  const cx = -0.82;

  // Broad stone landing.
  addBox(root, m.stone, [2.86, 0.36, 1.84], [cx, 0.78, 3.28], { radius: 0.09 });
  addBox(root, m.stoneLight, [1.28, 0.06, 0.71], [cx - 0.68, 0.955, 2.84], { radius: 0.04 });
  addBox(root, m.stoneWarm, [1.3, 0.06, 0.71], [cx + 0.66, 0.955, 2.84], { radius: 0.04 });
  addBox(root, m.stone, [1.26, 0.055, 0.54], [cx - 0.66, 0.955, 3.6], { radius: 0.04 });
  addBox(root, m.stoneLight, [1.28, 0.055, 0.54], [cx + 0.68, 0.955, 3.6], { radius: 0.04 });

  // Two wide, well-worn steps.
  addBox(root, m.stoneWarm, [2.58, 0.34, 0.72], [cx, 0.49, 4.45], { radius: 0.09, rotation: [0, 0.012, 0] });
  addBox(root, m.stone, [2.96, 0.34, 0.66], [cx, 0.17, 5.08], { radius: 0.1, rotation: [0, -0.015, 0] });
  // Moss gathering in the corners of the steps.
  const mossGeo = new THREE.IcosahedronGeometry(1, 1);
  [
    [cx - 1.12, 0.665, 4.26, 0.32, 0.06, 0.22, 0.2],
    [cx + 1.08, 0.665, 4.64, 0.26, 0.05, 0.25, -0.3],
    [cx - 1.3, 0.345, 5.24, 0.23, 0.055, 0.2, 0.1],
    [cx + 0.92, 0.96, 2.45, 0.2, 0.045, 0.12, 0.4],
  ].forEach(([x, y, z, sx, sy, sz, rz], i) => {
    const moss = new THREE.Mesh(mossGeo, i % 2 ? m.mossLight : m.moss);
    moss.position.set(x, y, z);
    moss.scale.set(sx, sy, sz);
    moss.rotation.z = rz;
    root.add(moss);
  });

  // Porch posts and their braces.
  const posts = [
    { x: cx - 1.22, z: 4.05, brace: 1 },
    { x: cx + 1.23, z: 4.05, brace: -1 },
  ];
  posts.forEach((post) => {
    addBox(root, m.wood, [0.165, 2.12, 0.165], [post.x, 2.02, post.z], { radius: 0.04, rotation: [0.012, 0, 0.01] });
    addBox(root, m.stoneWarm, [0.32, 0.17, 0.32], [post.x, 1.02, post.z], { radius: 0.05 });
    addBeamXY(
      root,
      m.wood,
      [post.x + post.brace * 0.05, 2.62],
      [post.x + post.brace * 0.55, 3.0],
      4.05,
      0.105,
      0.105,
    );
  });
  addBox(root, m.woodDark, [2.92, 0.18, 0.18], [cx, 3.075, 4.05], { radius: 0.04 });
  addBox(root, m.woodDark, [2.92, 0.14, 0.14], [cx, 3.57, 2.55], { radius: 0.035 });

  // Little sloping, moss-shaggy porch roof.
  const canopy = new THREE.Group();
  canopy.position.set(cx, 3.39, 3.38);
  canopy.rotation.x = 0.275;
  root.add(canopy);
  addBox(canopy, m.roofBase, [3.0, 0.115, 1.9], [0, 0, 0], { radius: 0.035, name: 'porch-roof' });
  addBox(canopy, m.woodDark, [3.06, 0.15, 0.13], [0, -0.05, 0.975], { radius: 0.035 });
  addBox(canopy, m.woodDark, [3.06, 0.15, 0.13], [0, -0.05, -0.975], { radius: 0.035 });
  const canopyTileGeo = new RoundedBoxGeometry(0.32, 0.052, 0.3, 1, 0.027);
  const cols = 8;
  const rows = 6;
  const tileMesh = new THREE.InstancedMesh(canopyTileGeo, m.roofTile, cols * rows);
  const dummy = new THREE.Object3D();
  const tileColors = [0x24524c, 0x2c5e53, 0x1e4845, 0x3a6251, 0x6e5340, 0x486447];
  let ti = 0;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      dummy.position.set(
        -1.26 + c * 0.36 + (r % 2) * 0.18 + (random() - 0.5) * 0.025,
        0.08 + (random() - 0.5) * 0.012,
        -0.8 + r * 0.318,
      );
      dummy.rotation.set((random() - 0.5) * 0.05, (random() - 0.5) * 0.035, (random() - 0.5) * 0.035);
      dummy.scale.setScalar(0.98 + random() * 0.06);
      dummy.updateMatrix();
      tileMesh.setMatrixAt(ti, dummy.matrix);
      tileMesh.setColorAt(ti, new THREE.Color(tileColors[Math.floor(random() * tileColors.length)]));
      ti += 1;
    }
  }
  tileMesh.instanceColor.needsUpdate = true;
  tileMesh.castShadow = true;
  tileMesh.receiveShadow = true;
  canopy.add(tileMesh);

  // A hanging lantern at the porch beam (visual glow only, keeps light count low).
  const porchLantern = createLantern(ctx, { scale: 0.9, phase: 1.7, glow: 0.95, withLight: false });
  porchLantern.position.set(cx + 0.88, 2.98, 4.03);
  root.add(porchLantern);

  // Bracket lantern beside the door, with the main warm point light.
  const bracket = new THREE.Group();
  bracket.position.set(0.28, 3.1, 2.44);
  root.add(bracket);
  const bracketCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.13, 0.1),
    new THREE.Vector3(0, 0.19, 0.3),
    new THREE.Vector3(0, 0.07, 0.45),
    new THREE.Vector3(0, -0.1, 0.5),
  ]);
  const bracketMesh = new THREE.Mesh(
    new THREE.TubeGeometry(bracketCurve, 22, 0.028, 6, false),
    m.iron,
  );
  bracketMesh.castShadow = true;
  bracket.add(bracketMesh);
  // A small scroll supporting the arm.
  const scrollCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.02, 0.02),
    new THREE.Vector3(0, -0.16, 0.12),
    new THREE.Vector3(0, -0.11, 0.28),
    new THREE.Vector3(0, 0.04, 0.29),
  ]);
  const scroll = new THREE.Mesh(new THREE.TubeGeometry(scrollCurve, 14, 0.02, 5, false), m.iron);
  bracket.add(scroll);
  const bracketCap = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), m.iron);
  bracketCap.position.set(0, 0, 0.015);
  bracket.add(bracketCap);

  const doorLantern = createLantern(ctx, {
    scale: 0.8,
    phase: 0.3,
    glow: 1.02,
    withLight: true,
    lightIntensity: 5.2,
    lightDistance: 9.5,
  });
  doorLantern.position.set(0, -0.1, 0.5);
  bracket.add(doorLantern);

  // Stepside woodpile, partly hidden under the eaves.
  const logSideMat = m.bark;
  const logGeo = new THREE.CylinderGeometry(0.135, 0.145, 0.64, 11);
  const logPositions = [
    [-2.94, 0.135, 4.42, 0.03],
    [-2.65, 0.135, 4.44, -0.02],
    [-2.36, 0.135, 4.4, 0.05],
    [-2.8, 0.39, 4.43, -0.03],
    [-2.51, 0.39, 4.42, 0.02],
    [-2.66, 0.64, 4.4, 0.06],
  ];
  logPositions.forEach(([x, y, z, tilt]) => {
    const log = new THREE.Mesh(logGeo, [logSideMat, m.woodCut, m.woodCut]);
    log.position.set(x, y, z);
    log.rotation.set(Math.PI / 2, tilt, 0);
    log.castShadow = true;
    log.receiveShadow = true;
    root.add(log);
    const cut = new THREE.Mesh(new THREE.CircleGeometry(0.118, 11), m.woodCut);
    cut.position.set(x, y, z + 0.323);
    cut.rotation.z = tilt;
    root.add(cut);
  });

  // Terracotta pots on the porch.
  const potProfile = [
    new THREE.Vector2(0.11, 0),
    new THREE.Vector2(0.16, 0.04),
    new THREE.Vector2(0.175, 0.2),
    new THREE.Vector2(0.19, 0.24),
    new THREE.Vector2(0.175, 0.245),
    new THREE.Vector2(0.16, 0.22),
    new THREE.Vector2(0.14, 0.07),
  ];
  const clayMat = new THREE.MeshStandardMaterial({ color: 0x915b3f, roughness: 0.93 });
  const potGeo = new THREE.LatheGeometry(potProfile, 16);
  [[-1.72, 0.99, 3.72, 0.92], [-1.38, 0.99, 3.88, 0.68]].forEach(([x, y, z, s], idx) => {
    const pot = new THREE.Mesh(potGeo, clayMat);
    pot.position.set(x, y, z);
    pot.scale.setScalar(s);
    pot.castShadow = true;
    root.add(pot);
    for (let i = 0; i < 6; i += 1) {
      const leaf = new THREE.Mesh(mossGeo, i % 2 ? m.leafMid : m.leafLight);
      const a = (i / 6) * TAU + idx;
      leaf.position.set(x + Math.cos(a) * 0.11 * s, y + 0.27 * s + (i % 2) * 0.07, z + Math.sin(a) * 0.1 * s);
      leaf.scale.set(0.075 * s, 0.095 * s, 0.06 * s);
      leaf.rotation.z = Math.cos(a) * 0.45;
      root.add(leaf);
    }
  });
}

function buildRoof(ctx, root) {
  const m = ctx.materials;
  const random = mulberry32(31907);
  const eaveX = 3.82;
  const eaveY = 3.62;
  const ridgeY = 6.06;
  const halfSpan = eaveX;
  const rise = ridgeY - eaveY;
  const slopeLength = Math.hypot(halfSpan, rise);
  const theta = Math.atan2(rise, halfSpan);
  const depth = 6.06;
  const halfDepth = depth / 2;

  const tileGeo = new RoundedBoxGeometry(0.44, 0.066, 0.475, 1, 0.032);
  const mossGeo = new THREE.IcosahedronGeometry(1, 1);
  const palette = [0x1b4340, 0x20504a, 0x27584d, 0x1e4b46, 0x2c5949, 0x3e6047, 0x76523f];

  [-1, 1].forEach((side) => {
    const slope = new THREE.Group();
    slope.position.set(side * eaveX, eaveY, 0);
    if (side < 0) {
      slope.rotation.set(0, 0, theta);
    } else {
      slope.rotation.set(0, Math.PI, theta);
    }
    root.add(slope);

    // Thick backing slab + softened fascia beneath the lower edge.
    addBox(slope, m.roofBase, [slopeLength + 0.08, 0.16, depth], [slopeLength / 2 - 0.02, -0.115, 0], {
      radius: 0.04,
    });
    addBox(slope, m.woodDark, [0.19, 0.24, depth + 0.12], [-0.01, -0.085, 0], { radius: 0.05 });
    // Bargeboards at both gable ends.
    [-1, 1].forEach((end) => {
      addBox(slope, m.woodDark, [slopeLength + 0.16, 0.19, 0.15], [slopeLength / 2 - 0.03, -0.03, end * (halfDepth + 0.05)], {
        radius: 0.045,
      });
      addBox(slope, m.woodPale, [slopeLength * 0.93, 0.055, 0.16], [slopeLength / 2 - 0.025, -0.148, end * (halfDepth + 0.055)], {
        radius: 0.025,
      });
    });

    // Scalloped slate tiles, overlapping like dragon scales.
    const stepX = 0.325;
    const stepZ = 0.435;
    const rowCount = Math.floor((slopeLength - 0.12) / stepX);
    const cols = Math.floor((depth - 0.28) / stepZ);
    const tileMesh = new THREE.InstancedMesh(tileGeo, m.roofTile, rowCount * cols);
    const dummy = new THREE.Object3D();
    let count = 0;
    for (let r = 0; r < rowCount; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const x = 0.23 + r * stepX + (random() - 0.5) * 0.022;
        const z = -halfDepth + 0.26 + stepZ * (c + 0.5) + (r % 2) * stepZ * 0.5 - 0.11
          + (random() - 0.5) * 0.025;
        dummy.position.set(x, 0.052 + (random() - 0.5) * 0.015, z);
        dummy.rotation.set((random() - 0.5) * 0.04, (random() - 0.5) * 0.045, (random() - 0.5) * 0.035);
        dummy.scale.set(1, 1, 0.985 + random() * 0.035);
        dummy.updateMatrix();
        tileMesh.setMatrixAt(count, dummy.matrix);
        const base = new THREE.Color(palette[Math.floor(random() * palette.length)]);
        base.multiplyScalar(0.82 + random() * 0.36);
        tileMesh.setColorAt(count, base);
        count += 1;
      }
    }
    tileMesh.count = count;
    tileMesh.instanceColor.needsUpdate = true;
    tileMesh.castShadow = true;
    tileMesh.receiveShadow = true;
    slope.add(tileMesh);

    // Thick cushions of moss on the old shingles.
    const mossCount = 26;
    const mossMesh = new THREE.InstancedMesh(mossGeo, m.mossInst, mossCount);
    for (let i = 0; i < mossCount; i += 1) {
      const x = 0.22 + random() * 2.6;
      const z = (random() - 0.5) * (depth - 0.65);
      dummy.position.set(x, 0.115, z);
      dummy.rotation.set(0, random() * TAU, 0);
      dummy.scale.set(0.24 + random() * 0.32, 0.045 + random() * 0.055, 0.24 + random() * 0.28);
      dummy.updateMatrix();
      mossMesh.setMatrixAt(i, dummy.matrix);
      mossMesh.setColorAt(i, new THREE.Color(i % 3 === 0 ? 0x65743e : 0x3d582c).multiplyScalar(0.84 + random() * 0.3));
    }
    mossMesh.instanceColor.needsUpdate = true;
    mossMesh.receiveShadow = true;
    slope.add(mossMesh);
  });

  // Ridge pole wrapped in aged copper, with two curled, hand-forged ends.
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, depth + 0.24, 10), m.copper);
  ridge.position.set(0, ridgeY + 0.035, 0);
  ridge.rotation.x = Math.PI / 2;
  ridge.castShadow = true;
  root.add(ridge);

  [1, -1].forEach((end) => {
    const curlCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, ridgeY + 0.04, end * (halfDepth + 0.08)),
      new THREE.Vector3(0, ridgeY + 0.12, end * (halfDepth + 0.28)),
      new THREE.Vector3(0, ridgeY + 0.32, end * (halfDepth + 0.4)),
      new THREE.Vector3(0, ridgeY + 0.48, end * (halfDepth + 0.34)),
      new THREE.Vector3(0, ridgeY + 0.5, end * (halfDepth + 0.19)),
      new THREE.Vector3(0, ridgeY + 0.4, end * (halfDepth + 0.13)),
    ]);
    const curl = new THREE.Mesh(new THREE.TubeGeometry(curlCurve, 26, 0.058, 7, false), m.brass);
    curl.castShadow = true;
    root.add(curl);
  });

  // Crescent-moon finial at the front gable: the house's little emblem.
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.035, 0.48, 7), m.brass);
  rod.position.set(0, ridgeY + 0.3, 3.02);
  root.add(rod);
  const crescentShape = new THREE.Shape();
  crescentShape.absarc(0, 0, 0.205, 0, Math.PI * 2, false);
  const cutout = new THREE.Path();
  cutout.absarc(0.078, 0.048, 0.174, 0, Math.PI * 2, true);
  crescentShape.holes.push(cutout);
  const crescent = new THREE.Mesh(
    new THREE.ExtrudeGeometry(crescentShape, {
      depth: 0.035,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.012,
      bevelThickness: 0.012,
      curveSegments: 28,
    }),
    m.wingGold,
  );
  crescent.position.set(0, ridgeY + 0.68, 3.04);
  crescent.castShadow = true;
  root.add(crescent);
  // Three tiny star studs around the crescent.
  [
    [0.25, ridgeY + 0.9, 3.06, 0.035],
    [-0.2, ridgeY + 0.95, 3.06, 0.028],
    [0.36, ridgeY + 0.58, 3.06, 0.024],
  ].forEach(([x, y, z, s]) => {
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(s, 0), m.brass);
    star.position.set(x, y, z);
    star.rotation.z = Math.PI / 4;
    root.add(star);
  });
}

function buildChimney(ctx, root) {
  const m = ctx.materials;
  const random = mulberry32(626);
  const chimney = new THREE.Group();
  chimney.position.set(-2.02, 4.9, -0.48);
  chimney.rotation.set(-0.026, 0, 0.045);
  root.add(chimney);

  addBox(chimney, m.stoneDark, [0.72, 1.78, 0.74], [0, 0.89, 0], { radius: 0.065 });

  // Brick skin built from an instanced rounded block; front and east faces only,
  // which are the two the visiting camera can ever see.
  const brickGeo = new RoundedBoxGeometry(1, 1, 1, 1, 0.075);
  const bricks = [];
  for (let course = 0; course < 10; course += 1) {
    const y = 0.1 + course * 0.17;
    const off = (course % 2) * 0.13;
    for (let i = 0; i < 3; i += 1) {
      const w = 0.23 + random() * 0.08;
      const x = -0.35 + off + i * 0.245;
      if (x + w > 0.36) continue;
      bricks.push({
        p: [x + w / 2, y, 0.377],
        s: [w, 0.155, 0.105],
        c: [0x8a8576, 0x797c72, 0x8f816d, 0x696f67][Math.floor(random() * 4)],
      });
    }
    for (let i = 0; i < 3; i += 1) {
      const w = 0.22 + random() * 0.09;
      const z = -0.36 + ((course + 1) % 2) * 0.11 + i * 0.245;
      if (z + w > 0.37) continue;
      bricks.push({
        p: [0.374, y, z + w / 2],
        s: [0.105, 0.155, w],
        c: [0x807c70, 0x8f8472, 0x74786f][Math.floor(random() * 3)],
      });
    }
  }
  const brickMesh = new THREE.InstancedMesh(brickGeo, m.stoneInst, bricks.length);
  const dummy = new THREE.Object3D();
  bricks.forEach((b, i) => {
    dummy.position.set(...b.p);
    dummy.scale.set(...b.s);
    dummy.rotation.set(0, 0, (random() - 0.5) * 0.025);
    dummy.updateMatrix();
    brickMesh.setMatrixAt(i, dummy.matrix);
    brickMesh.setColorAt(i, new THREE.Color(b.c));
  });
  brickMesh.instanceColor.needsUpdate = true;
  brickMesh.castShadow = true;
  brickMesh.receiveShadow = true;
  chimney.add(brickMesh);

  // Cap, rim and old flowerpot chimney.
  addBox(chimney, m.stoneDark, [1.03, 0.14, 1.05], [0, 1.85, 0], { radius: 0.055 });
  addBox(chimney, m.stoneWarm, [0.88, 0.095, 0.9], [0, 1.955, 0], { radius: 0.035 });
  const clayMat = new THREE.MeshStandardMaterial({ color: 0x7e503a, roughness: 0.9 });
  const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.255, 0.44, 14), clayMat);
  flue.position.set(0.03, 2.16, -0.02);
  flue.castShadow = true;
  chimney.add(flue);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.04, 8, 22), clayMat);
  lip.rotation.x = Math.PI / 2;
  lip.position.set(0.03, 2.375, -0.02);
  chimney.add(lip);

  // Moss on the windward edge.
  const mossGeo = new THREE.IcosahedronGeometry(1, 1);
  [[-0.4, 1.36, 0.4, 0.19], [0.36, 0.86, 0.4, 0.14], [-0.38, 0.48, 0.39, 0.12]].forEach(([x, y, z, s], i) => {
    const moss = new THREE.Mesh(mossGeo, i % 2 ? m.mossLight : m.moss);
    moss.position.set(x, y, z);
    moss.scale.set(s * 1.3, s * 0.42, s * 0.65);
    chimney.add(moss);
  });

  root.updateMatrixWorld(true);
  ctx.smokeOrigin = new THREE.Vector3(0.03, 2.44, -0.02).applyMatrix4(chimney.matrixWorld);
}

function profileRadius(points, y) {
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    if (y >= a[1] && y <= b[1]) {
      const t = (y - a[1]) / Math.max(b[1] - a[1], 0.0001);
      return lerp(a[0], b[0], t);
    }
  }
  return points[points.length - 1][0];
}

function buildTower(ctx, root) {
  const m = ctx.materials;
  const random = mulberry32(8802);
  const palette = [0x1b4340, 0x20504a, 0x27584d, 0x1e4b46, 0x2c5949, 0x3e6047, 0x76523f];
  const tx = 4.25;
  const tz = -0.1;
  const R = 1.24;
  const topY = 5.2;

  // Cylindrical plaster body rising from a stone drum.
  const base = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.04, R + 0.12, 2.14, 28, 1), m.stone);
  base.position.set(tx, 1.13, tz);
  base.castShadow = true;
  base.receiveShadow = true;
  root.add(base);
  const upper = new THREE.Mesh(new THREE.CylinderGeometry(R, R + 0.035, 2.98, 28, 1), m.plaster);
  upper.position.set(tx, 2.2 + 2.98 / 2, tz);
  upper.castShadow = true;
  upper.receiveShadow = true;
  root.add(upper);

  // Timber and copper belt courses.
  [2.2, 5.08].forEach((y, idx) => {
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(R + 0.055, idx ? 0.075 : 0.065, 8, 44),
      idx ? m.woodDark : m.woodWarm,
    );
    band.rotation.x = Math.PI / 2;
    band.position.set(tx, y, tz);
    band.castShadow = true;
    root.add(band);
  });

  // Stone skin blocks around the drum.
  const blockGeo = new RoundedBoxGeometry(1, 1, 1, 1, 0.075);
  const blockList = [];
  for (let row = 0; row < 5; row += 1) {
    const y = 0.31 + row * 0.36;
    const count = 12;
    for (let i = 0; i < count; i += 1) {
      const a = ((i + (row % 2) * 0.5) / count) * TAU;
      const rr = R + 0.11 - row * 0.009;
      blockList.push({ a, y, rr, width: (TAU * rr / count) * 0.92, height: 0.3 + random() * 0.03 });
    }
  }
  const blockMesh = new THREE.InstancedMesh(blockGeo, m.stoneInst, blockList.length);
  const dummy = new THREE.Object3D();
  blockList.forEach((b, i) => {
    dummy.position.set(tx + Math.cos(b.a) * b.rr, b.y + (random() - 0.5) * 0.025, tz + Math.sin(b.a) * b.rr);
    dummy.rotation.set(0, -b.a - Math.PI / 2, 0);
    dummy.scale.set(b.width, b.height, 0.24);
    dummy.updateMatrix();
    blockMesh.setMatrixAt(i, dummy.matrix);
    blockMesh.setColorAt(i, new THREE.Color([0x737a71, 0x858477, 0x666f68, 0x8c8374][Math.floor(random() * 4)]));
  });
  blockMesh.instanceColor.needsUpdate = true;
  blockMesh.castShadow = true;
  blockMesh.receiveShadow = true;
  root.add(blockMesh);

  // Two round tower windows, turned toward the visiting side.
  const towerA = 0.5;
  const towerWin = addRoundWindow(ctx, root, {
    x: tx + Math.sin(towerA) * (R + 0.06),
    y: 3.5,
    z: tz + Math.cos(towerA) * (R + 0.06),
    glassRadius: 0.355,
    frameRadius: 0.4,
    frameTube: 0.075,
    outerRadius: 0.49,
    glassMaterial: m.windowTower,
    rotationY: towerA,
    glowScale: 2.25,
    glowOpacity: 0.25,
  });
  const towerLight = new THREE.PointLight(0xffae62, 4.0, 8, 2);
  towerLight.position.set(
    tx + Math.sin(towerA) * (R + 0.75),
    3.45,
    tz + Math.cos(towerA) * (R + 0.75),
  );
  towerLight.userData.baseIntensity = 4.0;
  towerLight.userData.isWarm = true;
  root.add(towerLight);
  ctx.warmLights.push(towerLight);

  const smallA = -0.55;
  addRoundWindow(ctx, root, {
    x: tx + Math.sin(smallA) * (R + 0.055),
    y: 4.48,
    z: tz + Math.cos(smallA) * (R + 0.055),
    glassRadius: 0.17,
    frameRadius: 0.2,
    frameTube: 0.045,
    outerRadius: 0.25,
    glassMaterial: m.windowSmall,
    rotationY: smallA,
    bars: false,
    bolts: 6,
    glowScale: 1.1,
    glowOpacity: 0.2,
  });

  // The pointed, bell-cast, ever-so-slightly crooked tower roof.
  const roofBaseY = topY;
  const profile = [
    [1.67, 0.0],
    [1.61, 0.08],
    [1.49, 0.24],
    [1.3, 0.48],
    [1.08, 0.77],
    [0.83, 1.12],
    [0.6, 1.5],
    [0.4, 1.9],
    [0.23, 2.3],
    [0.11, 2.64],
    [0.04, 2.84],
    [0.006, 2.93],
  ];
  const lathePts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const roofGeo = new THREE.LatheGeometry(lathePts, 36);
  const bendX = (y) => Math.pow(clamp(y / 2.93, 0, 1), 3) * 0.43;
  const bendZ = (y) => Math.pow(clamp(y / 2.93, 0, 1), 3) * 0.15;
  const positionAttr = roofGeo.attributes.position;
  for (let i = 0; i < positionAttr.count; i += 1) {
    const y = positionAttr.getY(i);
    positionAttr.setX(i, positionAttr.getX(i) + bendX(y));
    positionAttr.setZ(i, positionAttr.getZ(i) + bendZ(y));
  }
  roofGeo.computeVertexNormals();
  const towerRoof = new THREE.Mesh(roofGeo, m.roofBase);
  towerRoof.position.set(tx, roofBaseY, tz);
  towerRoof.castShadow = true;
  towerRoof.receiveShadow = true;
  root.add(towerRoof);

  // Eave ring.
  const eaveRing = new THREE.Mesh(new THREE.TorusGeometry(1.64, 0.065, 8, 48), m.copper);
  eaveRing.rotation.x = Math.PI / 2;
  eaveRing.position.set(tx, roofBaseY + 0.035, tz);
  eaveRing.castShadow = true;
  root.add(eaveRing);

  // A spiral of individually placed shingles following the cone.
  const tileGeo = new RoundedBoxGeometry(0.42, 0.056, 0.43, 1, 0.025);
  const tileRows = [0.19, 0.43, 0.69, 0.98, 1.3, 1.65, 2.02, 2.39, 2.69];
  const trans = [];
  tileRows.forEach((ry, row) => {
    const r = Math.max(profileRadius(profile, ry), 0.085);
    const rNext = profileRadius(profile, Math.min(ry + 0.08, 2.9));
    const rPrev = profileRadius(profile, Math.max(ry - 0.08, 0.02));
    const k = (rNext - rPrev) / (Math.min(ry + 0.08, 2.9) - Math.max(ry - 0.08, 0.02));
    const count = Math.max(6, Math.round((TAU * r) / 0.43));
    for (let i = 0; i < count; i += 1) {
      const a = ((i + (row % 2) * 0.5) / count) * TAU;
      const radial = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const zAxis = new THREE.Vector3(radial.x, 1 / Math.min(k, -0.08), radial.z).normalize();
      const xAxis = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), zAxis).normalize();
      const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis).normalize();
      const basis = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
      const quat = new THREE.Quaternion().setFromRotationMatrix(basis);
      const c = new THREE.Vector3(tx + bendX(ry) + radial.x * r, roofBaseY + ry, tz + bendZ(ry) + radial.z * r);
      c.addScaledVector(yAxis, 0.04);
      const widthScale = clamp((TAU * r / count) / 0.42, 0.6, 1.06);
      trans.push({ pos: c, quat, widthScale, colorSeed: random() });
    }
  });
  const towerTiles = new THREE.InstancedMesh(tileGeo, m.roofTile, trans.length);
  trans.forEach((t, i) => {
    dummy.position.copy(t.pos);
    dummy.quaternion.copy(t.quat);
    dummy.scale.set(t.widthScale, 1, 1);
    dummy.updateMatrix();
    towerTiles.setMatrixAt(i, dummy.matrix);
    const color = new THREE.Color(palette[Math.floor(t.colorSeed * palette.length) % palette.length]).multiplyScalar(0.78 + random() * 0.38);
    towerTiles.setColorAt(i, color);
  });
  towerTiles.instanceColor.needsUpdate = true;
  towerTiles.castShadow = true;
  towerTiles.receiveShadow = true;
  root.add(towerTiles);

  // Moss settles on the lower rim of the hat.
  const mossGeo = new THREE.IcosahedronGeometry(1, 1);
  for (let i = 0; i < 9; i += 1) {
    const a = random() * TAU;
    const r0 = 1.3 + random() * 0.25;
    const moss = new THREE.Mesh(mossGeo, i % 2 ? m.mossLight : m.moss);
    moss.position.set(tx + Math.cos(a) * r0, roofBaseY + 0.26 + random() * 0.25, tz + Math.sin(a) * r0);
    moss.scale.set(0.24 + random() * 0.2, 0.055, 0.2 + random() * 0.17);
    moss.rotation.y = random() * TAU;
    root.add(moss);
  }

  // Curled, slender spire tip.
  const topTip = new THREE.Vector3(tx + bendX(2.93), roofBaseY + 2.93, tz + bendZ(2.93));
  const tipCurve = new THREE.CatmullRomCurve3([
    topTip.clone().add(new THREE.Vector3(0, -0.06, 0)),
    topTip.clone().add(new THREE.Vector3(0.03, 0.24, 0.01)),
    topTip.clone().add(new THREE.Vector3(0.17, 0.43, 0.08)),
    topTip.clone().add(new THREE.Vector3(0.32, 0.36, 0.13)),
    topTip.clone().add(new THREE.Vector3(0.33, 0.22, 0.13)),
  ]);
  const tipMesh = new THREE.Mesh(
    createTaperedTube(tipCurve.getPoints(14), 0.055, 0.012, { tubular: 20, radial: 6 }).geometry,
    m.brass,
  );
  tipMesh.castShadow = true;
  root.add(tipMesh);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), m.wingGold);
  orb.position.copy(topTip).add(new THREE.Vector3(0.01, 0.1, 0));
  orb.castShadow = true;
  root.add(orb);

  // Ivy climbing up the tower's sunny side.
  const ivyCurvePoints = [];
  for (let i = 0; i <= 16; i += 1) {
    const t = i / 16;
    const a = -1.2 + t * 2.2;
    const y = 0.42 + t * 3.9;
    const rr = R + 0.075 + Math.sin(t * 9.0) * 0.035;
    ivyCurvePoints.push(new THREE.Vector3(tx + Math.sin(a) * rr, y, tz + Math.cos(a) * rr));
  }
  const ivyCurve = new THREE.CatmullRomCurve3(ivyCurvePoints);
  const ivyStem = new THREE.Mesh(new THREE.TubeGeometry(ivyCurve, 50, 0.028, 5, false), m.leafDeep);
  root.add(ivyStem);
  const leafGeo = new THREE.SphereGeometry(1, 6, 4);
  const ivyLeaves = new THREE.InstancedMesh(leafGeo, m.leafInst, 72);
  for (let i = 0; i < 72; i += 1) {
    const t = 0.05 + random() * 0.92;
    const a = -1.2 + t * 2.2;
    const y = 0.42 + t * 3.9 + (random() - 0.5) * 0.35;
    const rr = R + 0.095 + random() * 0.07;
    dummy.position.set(tx + Math.sin(a) * rr, y, tz + Math.cos(a) * rr);
    dummy.rotation.set(random() * 0.9 - 0.45, a + random() * 1.2 - 0.6, random() * 0.7 - 0.35);
    dummy.scale.set(0.075 + random() * 0.045, 0.018 + random() * 0.01, 0.115 + random() * 0.065);
    dummy.updateMatrix();
    ivyLeaves.setMatrixAt(i, dummy.matrix);
    ivyLeaves.setColorAt(i, new THREE.Color([0x3e6338, 0x527444, 0x2d543b, 0x6b8050][Math.floor(random() * 4)]));
  }
  ivyLeaves.instanceColor.needsUpdate = true;
  ivyLeaves.castShadow = true;
  root.add(ivyLeaves);

  ctx.anchors.tower = new THREE.Vector3(tx, 5.58, tz + 0.6);
  ctx.anchors.towerLight = new THREE.Vector3(tx, 3.6, tz + R + 1.0);
}

export function buildCabin(ctx, root) {
  const m = ctx.materials;
  buildWallsAndFoundation(ctx, root);
  buildDoorAndArch(ctx, root);
  buildMainWindows(ctx, root);
  buildPorch(ctx, root);
  buildRoof(ctx, root);
  buildChimney(ctx, root);
  buildTower(ctx, root);
  return root;
}
