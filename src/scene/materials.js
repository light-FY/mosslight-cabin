import * as THREE from 'three';

function standard(color, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.86,
    metalness: 0.0,
    ...extra,
  });
}

function hdr(r, g, b) {
  return new THREE.Color().setRGB(r, g, b);
}

export function createMaterials(tex) {
  const plaster = standard(0xffffff, {
    map: tex.plaster,
    bumpMap: tex.plaster,
    bumpScale: 0.045,
    roughness: 0.97,
  });

  const roofTile = standard(0xffffff, { roughness: 0.83 });

  const woodDark = standard(0x2f2018, { roughness: 0.9 });
  const wood = standard(0x4c3121, { roughness: 0.88 });
  const woodWarm = standard(0x6e482d, { roughness: 0.84 });
  const woodDoor = standard(0x5b3722, { roughness: 0.8 });
  const woodCut = standard(0xb88b58, { roughness: 0.92 });
  const woodPale = standard(0x8c6c49, { roughness: 0.9 });

  const stone = standard(0x777a70, { roughness: 0.99 });
  const stoneInst = standard(0xffffff, { roughness: 0.99 });
  const stoneLight = standard(0x9a998c, { roughness: 0.98 });
  const stoneDark = standard(0x4d5753, { roughness: 0.99 });
  const stoneWarm = standard(0x8c8472, { roughness: 0.99 });

  const iron = standard(0x181e1e, { roughness: 0.46, metalness: 0.62 });
  const brass = standard(0xd0a250, {
    roughness: 0.32,
    metalness: 0.78,
    emissive: new THREE.Color(0x4e3312),
    emissiveIntensity: 0.45,
  });
  const copper = standard(0x9a663a, { roughness: 0.52, metalness: 0.55 });

  const bark = standard(0xffffff, { map: tex.bark, roughness: 0.94 });
  const barkDark = standard(0x251d17, { roughness: 0.96 });

  const moss = standard(0x40572d, { roughness: 1 });
  const mossLight = standard(0x63733a, { roughness: 1 });
  const mossInst = standard(0xffffff, { roughness: 1 });
  const leafDeep = standard(0x1b483e, { roughness: 0.95, flatShading: true });
  const leafMid = standard(0x285b4d, { roughness: 0.94, flatShading: true });
  const leafLight = standard(0x3b6e55, { roughness: 0.94, flatShading: true });
  const leafOlive = standard(0x647a4c, { roughness: 0.95, flatShading: true });
  const leafInst = standard(0xffffff, { roughness: 0.92 });
  const pineDeep = standard(0x123734, { roughness: 0.97, flatShading: true });
  const pineMid = standard(0x1a443f, { roughness: 0.96, flatShading: true });
  const pineLight = standard(0x27534a, { roughness: 0.96, flatShading: true });

  const roofBase = standard(0xffffff, { roughness: 0.95, map: tex.roof });
  const waterDeep = standard(0x0c292c, { roughness: 0.3 });
  const soil = standard(0x35271c, { roughness: 1 });
  const reed = standard(0x53613f, { roughness: 0.93 });
  const reedsTop = standard(0x6c5137, { roughness: 0.95 });

  const windowMain = new THREE.MeshBasicMaterial({
    map: tex.windowMain,
    color: hdr(1.28, 0.98, 0.64),
    toneMapped: false,
  });
  const windowTower = new THREE.MeshBasicMaterial({
    map: tex.windowTower,
    color: hdr(1.2, 0.92, 0.6),
    toneMapped: false,
  });
  const windowSmall = new THREE.MeshBasicMaterial({
    map: tex.windowSmall,
    color: hdr(1.12, 0.86, 0.56),
    toneMapped: false,
  });
  const lanternGlass = new THREE.MeshBasicMaterial({
    map: tex.glass,
    color: hdr(1.95, 1.15, 0.5),
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const lanternCore = new THREE.MeshBasicMaterial({
    color: hdr(2.25, 1.42, 0.68),
    toneMapped: false,
  });

  const wingGold = standard(0xd6a556, {
    roughness: 0.33,
    metalness: 0.7,
    emissive: new THREE.Color(0x3a260d),
    emissiveIntensity: 0.5,
  });

  return {
    plaster,
    roofTile,
    roofBase,
    woodDark,
    wood,
    woodWarm,
    woodDoor,
    woodCut,
    woodPale,
    stone,
    stoneInst,
    stoneLight,
    stoneDark,
    stoneWarm,
    iron,
    brass,
    copper,
    bark,
    barkDark,
    moss,
    mossLight,
    mossInst,
    leafDeep,
    leafMid,
    leafLight,
    leafOlive,
    leafInst,
    pineDeep,
    pineMid,
    pineLight,
    waterDeep,
    soil,
    reed,
    reedsTop,
    windowMain,
    windowTower,
    windowSmall,
    lanternGlass,
    lanternCore,
    wingGold,
  };
}
