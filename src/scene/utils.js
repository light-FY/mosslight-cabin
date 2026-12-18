import * as THREE from 'three';

export const TAU = Math.PI * 2;

export function mulberry32(seed = 1) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function clamp(value, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

export function damp(current, target, lambda, dt) {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export function hash2(x, y, seed = 0) {
  const v = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return v - Math.floor(v);
}

export function valueNoise(x, y, seed = 0) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

export function fbm(x, y, seed = 0, octaves = 4) {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i += 1) {
    value += amp * valueNoise(x * freq, y * freq, seed + i * 17.17);
    freq *= 2.03;
    amp *= 0.5;
  }
  return value;
}

export function makeCanvasTexture(width, height, draw, options = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = options.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  texture.wrapS = options.wrapS ?? THREE.ClampToEdgeWrapping;
  texture.wrapT = options.wrapT ?? THREE.ClampToEdgeWrapping;
  if (options.repeat) texture.repeat.set(options.repeat[0], options.repeat[1]);
  texture.anisotropy = options.anisotropy ?? 4;
  texture.needsUpdate = true;
  return texture;
}

/**
 * A tube whose radius changes along a Catmull-Rom spline. Three's built-in
 * TubeGeometry keeps a constant radius, which makes trees look like pipes.
 */
export function createTaperedTube(points, radiusStart, radiusEnd, options = {}) {
  const curve = new THREE.CatmullRomCurve3(points);
  const tubular = options.tubular ?? 20;
  const radial = options.radial ?? 7;
  const power = options.power ?? 1;
  const frames = curve.computeFrenetFrames(tubular, false);
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= tubular; i += 1) {
    const t = i / tubular;
    const p = curve.getPointAt(t);
    const r = lerp(radiusStart, radiusEnd, Math.pow(t, power));
    const n = frames.normals[i];
    const b = frames.binormals[i];
    for (let j = 0; j <= radial; j += 1) {
      const a = (j / radial) * TAU;
      const sin = Math.sin(a);
      const cos = -Math.cos(a);
      positions.push(
        p.x + r * (cos * n.x + sin * b.x),
        p.y + r * (cos * n.y + sin * b.y),
        p.z + r * (cos * n.z + sin * b.z),
      );
      uvs.push(j / radial, t * (options.uvRepeat ?? 1));
    }
  }
  for (let i = 0; i < tubular; i += 1) {
    for (let j = 0; j < radial; j += 1) {
      const a = i * (radial + 1) + j;
      const b = (i + 1) * (radial + 1) + j;
      const c = (i + 1) * (radial + 1) + j + 1;
      const d = i * (radial + 1) + j + 1;
      indices.push(a, b, d, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return { geometry: geo, curve };
}

export function jitterGeometry(geometry, amount, seed = 1, yAmount = amount) {
  const pos = geometry.attributes.position;
  const cache = new Map();
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const key = `${Math.round(x * 2000)},${Math.round(y * 2000)},${Math.round(z * 2000)}`;
    let factors = cache.get(key);
    if (!factors) {
      factors = [
        1 + (hash2(x * 17.3 + z * 3.1, y * 23.1 + 4.2, seed) - 0.5) * amount,
        1 + (hash2(y * 11.7 + 7.3, x * 5.9 + z * 9.7, seed + 3.7) - 0.5) * yAmount,
      ];
      cache.set(key, factors);
    }
    pos.setXYZ(
      i,
      x * factors[0],
      y * factors[1],
      z * factors[0],
    );
  }
  pos.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

export function colorFromHex(hex) {
  return new THREE.Color(hex);
}

/** Mix two hex colours and return a THREE.Color. */
export function mixHex(a, b, t) {
  return new THREE.Color(a).lerp(new THREE.Color(b), t);
}

/** Deterministic shuffle helper for scene placement. */
export function pick(array, random) {
  return array[Math.floor(random() * array.length) % array.length];
}
