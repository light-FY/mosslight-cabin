import * as THREE from 'three';
import { fbm, hash2, makeCanvasTexture, mulberry32 } from './utils.js';

function radialTexture(size, stops, inner = 0.02, outer = 0.5) {
  return makeCanvasTexture(size, size, (ctx) => {
    const g = ctx.createRadialGradient(size / 2, size / 2, size * inner, size / 2, size / 2, size * outer);
    stops.forEach(([offset, color]) => g.addColorStop(offset, color));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  });
}

function createGlowTexture() {
  return radialTexture(256, [
    [0, 'rgba(255,255,255,1)'],
    [0.18, 'rgba(255,255,255,0.72)'],
    [0.42, 'rgba(255,255,255,0.24)'],
    [0.72, 'rgba(255,255,255,0.055)'],
    [1, 'rgba(255,255,255,0)'],
  ]);
}

function createMistTexture() {
  return makeCanvasTexture(512, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const random = mulberry32(4821);
    for (let i = 0; i < 26; i += 1) {
      const x = w * (0.14 + random() * 0.72);
      const y = h * (0.35 + random() * 0.3);
      const rx = w * (0.1 + random() * 0.19);
      const ry = h * (0.11 + random() * 0.18);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(rx, ry);
      const g = ctx.createRadialGradient(0, 0, 0.05, 0, 0, 1);
      g.addColorStop(0, 'rgba(255,255,255,0.19)');
      g.addColorStop(0.45, 'rgba(255,255,255,0.085)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  });
}

function createSmokeTexture() {
  return makeCanvasTexture(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const random = mulberry32(281);
    for (let i = 0; i < 11; i += 1) {
      const x = w * (0.32 + random() * 0.36);
      const y = h * (0.32 + random() * 0.36);
      const r = w * (0.13 + random() * 0.16);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const shade = 150 + Math.floor(random() * 55);
      g.addColorStop(0, `rgba(${shade},${shade + 3},${shade + 8},0.28)`);
      g.addColorStop(0.55, `rgba(${shade},${shade + 3},${shade + 8},0.12)`);
      g.addColorStop(1, 'rgba(190,198,205,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
}

function createPlasterTexture() {
  const size = 512;
  const base = { r: 221, g: 202, b: 166 };
  const texture = makeCanvasTexture(size, size, (ctx) => {
    const image = ctx.createImageData(size, size);
    const random = mulberry32(8173);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const i = (y * size + x) * 4;
        const cloud = fbm(x / 73, y / 73, 3.1, 3) - 0.5;
        const fine = fbm(x / 19, y / 19, 8.3, 2) - 0.5;
        const grain = (random() - 0.5) * 14;
        const delta = cloud * 26 + fine * 10 + grain;
        image.data[i] = base.r + delta;
        image.data[i + 1] = base.g + delta * 0.96 - 1;
        image.data[i + 2] = base.b + delta * 0.82 - 3;
        image.data[i + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
    const random2 = mulberry32(999);
    for (let i = 0; i < 22; i += 1) {
      const x = random2() * size;
      const y = random2() * size;
      const r = 22 + random2() * 70;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const warm = random2() > 0.45;
      g.addColorStop(0, warm ? 'rgba(136,101,64,0.08)' : 'rgba(255,246,220,0.09)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // A few hairline plaster cracks.
    ctx.strokeStyle = 'rgba(82,65,46,0.16)';
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 5; i += 1) {
      let x = random2() * size;
      let y = random2() * size;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let s = 0; s < 5; s += 1) {
        x += (random2() - 0.5) * 30;
        y += 10 + random2() * 22;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }, { repeat: [2, 1], wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 });
  return texture;
}

function createRoofTexture() {
  return makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#102f2e';
    ctx.fillRect(0, 0, w, h);
    const rowH = 58;
    const tileW = 86;
    const random = mulberry32(6103);
    for (let row = -1; row < 11; row += 1) {
      const offset = row % 2 === 0 ? 0 : tileW / 2;
      for (let col = -1; col < 8; col += 1) {
        const x = col * tileW + offset + (random() - 0.5) * 5;
        const y = row * rowH + (random() - 0.5) * 3;
        const lightness = 17 + random() * 11;
        const hue = 168 + random() * 16;
        const grad = ctx.createLinearGradient(x, y, x, y + rowH + 16);
        grad.addColorStop(0, `hsl(${hue}, 33%, ${lightness + 9}%)`);
        grad.addColorStop(0.5, `hsl(${hue}, 36%, ${lightness}%)`);
        grad.addColorStop(1, `hsl(${hue}, 32%, ${lightness - 6}%)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(x + 2, y);
        ctx.lineTo(x + tileW - 2, y);
        ctx.lineTo(x + tileW - 3, y + rowH + 6);
        ctx.quadraticCurveTo(x + tileW / 2, y + rowH + 24, x + 3, y + rowH + 6);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(4,17,18,0.5)';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(143,187,167,0.17)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x + 8, y + 5);
        ctx.lineTo(x + tileW - 9, y + 5);
        ctx.stroke();
      }
    }
    // A veil of moss scattered over the old shingles.
    for (let i = 0; i < 18; i += 1) {
      const x = random() * w;
      const y = random() * h;
      const r = 15 + random() * 35;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(88,118,62,0.42)');
      g.addColorStop(1, 'rgba(80,110,60,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }, { repeat: [3, 2], wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 });
}

function createBarkTexture() {
  return makeCanvasTexture(256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#33271e';
    ctx.fillRect(0, 0, w, h);
    const random = mulberry32(741);
    for (let i = 0; i < 95; i += 1) {
      const x = random() * w;
      const y0 = random() * h;
      const len = 35 + random() * 150;
      ctx.strokeStyle = random() > 0.5
        ? `rgba(15,20,18,${0.16 + random() * 0.28})`
        : `rgba(117,105,75,${0.07 + random() * 0.16})`;
      ctx.lineWidth = 1 + random() * 4;
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.bezierCurveTo(x + (random() - 0.5) * 13, y0 + len * 0.3, x + (random() - 0.5) * 15, y0 + len * 0.7, x + (random() - 0.5) * 10, y0 + len);
      ctx.stroke();
    }
    // Mossy patches leaning against the damp side of the trunk.
    for (let i = 0; i < 22; i += 1) {
      const x = random() * w;
      const y = random() * h;
      const r = 12 + random() * 26;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(71,104,66,0.3)');
      g.addColorStop(1, 'rgba(60,90,60,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }, { repeat: [2, 3], wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 });
}

function drawCurtain(ctx, w, h, side) {
  ctx.save();
  ctx.translate(side === 'left' ? 0 : w, 0);
  ctx.scale(side === 'left' ? 1 : -1, 1);
  const g = ctx.createLinearGradient(0, 0, w * 0.36, 0);
  g.addColorStop(0, 'rgba(97,35,24,0.9)');
  g.addColorStop(0.28, 'rgba(133,53,33,0.72)');
  g.addColorStop(0.68, 'rgba(173,80,42,0.3)');
  g.addColorStop(1, 'rgba(183,94,47,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w * 0.34, 0);
  ctx.bezierCurveTo(w * 0.29, h * 0.22, w * 0.2, h * 0.31, w * 0.21, h * 0.48);
  ctx.bezierCurveTo(w * 0.24, h * 0.65, w * 0.14, h * 0.87, w * 0.08, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(63,22,16,0.36)';
  ctx.lineWidth = w * 0.012;
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.moveTo(w * (0.06 + i * 0.075), h * 0.03);
    ctx.bezierCurveTo(w * (0.13 + i * 0.045), h * 0.3, w * (0.05 + i * 0.05), h * 0.62, w * (0.03 + i * 0.03), h * 0.95);
    ctx.stroke();
  }
  // A little gathered tie-back.
  ctx.strokeStyle = 'rgba(242,196,112,0.72)';
  ctx.lineWidth = w * 0.015;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.53);
  ctx.quadraticCurveTo(w * 0.11, h * 0.55, w * 0.205, h * 0.5);
  ctx.stroke();
  ctx.restore();
}

function drawCat(ctx, w, h) {
  ctx.save();
  ctx.translate(w * 0.43, h * 0.82);
  ctx.scale(w / 512, w / 512);
  ctx.fillStyle = 'rgba(38,24,17,0.93)';
  ctx.beginPath();
  ctx.ellipse(0, -48, 38, 57, 0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(4, -112, 29, 0, Math.PI * 2);
  ctx.fill();
  // Ears
  ctx.beginPath();
  ctx.moveTo(-19, -130);
  ctx.lineTo(-22, -168);
  ctx.lineTo(1, -140);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(12, -139);
  ctx.lineTo(35, -167);
  ctx.lineTo(34, -128);
  ctx.closePath();
  ctx.fill();
  // Curled tail
  ctx.strokeStyle = 'rgba(38,24,17,0.93)';
  ctx.lineWidth = 15;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-30, -9);
  ctx.bezierCurveTo(-84, -10, -91, 12, -68, 15);
  ctx.bezierCurveTo(-52, 16, -47, 2, -59, -3);
  ctx.stroke();
  // A hint of warm light catching one cheek and the chest.
  ctx.strokeStyle = 'rgba(255,184,89,0.34)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(4, -112, 27, Math.PI * 1.08, Math.PI * 1.54);
  ctx.stroke();
  // Tinier companion sitting on the sill.
  ctx.scale(0.48, 0.48);
  ctx.translate(155, 43);
  ctx.fillStyle = 'rgba(44,28,19,0.9)';
  ctx.beginPath();
  ctx.ellipse(0, -28, 26, 38, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -72, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-17, -83); ctx.lineTo(-18, -110); ctx.lineTo(-1, -90); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(7, -89); ctx.lineTo(23, -111); ctx.lineTo(23, -82); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawPlant(ctx, w, h) {
  ctx.save();
  ctx.translate(w * 0.77, h * 0.82);
  ctx.scale(w / 512, w / 512);
  ctx.fillStyle = 'rgba(74,45,27,0.92)';
  ctx.beginPath();
  ctx.moveTo(-26, -28);
  ctx.lineTo(26, -28);
  ctx.lineTo(19, 4);
  ctx.lineTo(-18, 4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(46,51,28,0.9)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  const leaves = [
    [-8, -28, -28, -88], [4, -28, 22, -108], [0, -28, -4, -124], [-14, -28, -48, -64], [15, -28, 52, -74],
  ];
  leaves.forEach(([x0, y0, x1, y1]) => {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) / 2 + 12, (y0 + y1) / 2 - 8, x1, y1);
    ctx.stroke();
    ctx.fillStyle = 'rgba(68,80,38,0.8)';
    ctx.beginPath();
    ctx.ellipse((x0 + x1) / 2, (y0 + y1) / 2, 11, 22, -0.55, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

function createWindowTexture(variant = 'main') {
  return makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    // Warm paper-lantern light inside the room.
    const light = ctx.createRadialGradient(w * 0.5, h * 0.44, w * 0.04, w * 0.5, h * 0.5, w * 0.72);
    light.addColorStop(0, '#fff5d2');
    light.addColorStop(0.25, '#ffe09a');
    light.addColorStop(0.56, '#f7b358');
    light.addColorStop(0.82, '#d98236');
    light.addColorStop(1, '#9e542c');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, w, h);

    if (variant === 'main') {
      // A softly suggested wall shelf and its jars.
      ctx.fillStyle = 'rgba(110,63,29,0.3)';
      ctx.fillRect(w * 0.16, h * 0.68, w * 0.68, h * 0.026);
      ctx.fillStyle = 'rgba(91,50,26,0.42)';
      [0.22, 0.285, 0.69].forEach((fx, i) => {
        const bh = 34 + i * 10;
        ctx.beginPath();
        ctx.roundRect(w * fx, h * 0.68 - bh, 27, bh, 8);
        ctx.fill();
      });
      // Open book and a steaming mug on the table.
      ctx.fillStyle = 'rgba(89,48,25,0.56)';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.8, 96, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,241,205,0.68)';
      ctx.beginPath();
      ctx.moveTo(w * 0.36, h * 0.755);
      ctx.quadraticCurveTo(w * 0.43, h * 0.735, w * 0.5, h * 0.762);
      ctx.quadraticCurveTo(w * 0.57, h * 0.735, w * 0.64, h * 0.755);
      ctx.lineTo(w * 0.63, h * 0.8);
      ctx.quadraticCurveTo(w * 0.56, h * 0.78, w * 0.5, h * 0.806);
      ctx.quadraticCurveTo(w * 0.44, h * 0.78, w * 0.37, h * 0.8);
      ctx.closePath();
      ctx.fill();
      drawCurtain(ctx, w, h, 'left');
      drawCurtain(ctx, w, h, 'right');
      drawCat(ctx, w, h);
      drawPlant(ctx, w, h);
    } else if (variant === 'tower') {
      drawCurtain(ctx, w, h, 'left');
      drawCurtain(ctx, w, h, 'right');
      // A hanging lantern in the upper pane.
      ctx.strokeStyle = 'rgba(67,34,21,0.72)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, 0);
      ctx.lineTo(w * 0.5, h * 0.23);
      ctx.stroke();
      ctx.fillStyle = 'rgba(70,35,20,0.76)';
      ctx.beginPath();
      ctx.moveTo(w * 0.4, h * 0.26);
      ctx.lineTo(w * 0.6, h * 0.26);
      ctx.lineTo(w * 0.56, h * 0.46);
      ctx.lineTo(w * 0.44, h * 0.46);
      ctx.closePath();
      ctx.fill();
      const inner = ctx.createRadialGradient(w * 0.5, h * 0.36, 2, w * 0.5, h * 0.36, w * 0.09);
      inner.addColorStop(0, 'rgba(255,252,222,0.98)');
      inner.addColorStop(0.5, 'rgba(255,213,126,0.9)');
      inner.addColorStop(1, 'rgba(224,132,51,0.2)');
      ctx.fillStyle = inner;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.36, w * 0.07, h * 0.085, 0, 0, Math.PI * 2);
      ctx.fill();
      // A bookcase silhouette below.
      ctx.fillStyle = 'rgba(87,46,25,0.46)';
      ctx.fillRect(w * 0.17, h * 0.66, w * 0.66, h * 0.34);
      for (let i = 0; i < 4; i += 1) {
        ctx.fillStyle = 'rgba(245,200,124,0.16)';
        ctx.fillRect(w * 0.2, h * (0.7 + i * 0.07), w * 0.6, 4);
      }
    } else {
      drawCurtain(ctx, w, h, 'left');
      drawCurtain(ctx, w, h, 'right');
      ctx.fillStyle = 'rgba(81,43,23,0.4)';
      ctx.beginPath();
      ctx.roundRect(w * 0.36, h * 0.64, w * 0.28, h * 0.26, 20);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,244,210,0.75)';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.4, w * 0.055, h * 0.11, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Warm interior vignette and a little window grime.
    const shade = ctx.createRadialGradient(w * 0.5, h * 0.46, w * 0.25, w * 0.5, h * 0.5, w * 0.7);
    shade.addColorStop(0, 'rgba(45,22,10,0)');
    shade.addColorStop(0.72, 'rgba(45,22,10,0.12)');
    shade.addColorStop(1, 'rgba(30,14,7,0.56)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
  });
}

function createGlassTexture() {
  return makeCanvasTexture(128, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#c36b27');
    g.addColorStop(0.2, '#ffc25f');
    g.addColorStop(0.5, '#fff5c6');
    g.addColorStop(0.8, '#ffbb55');
    g.addColorStop(1, '#bd6225');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const v = ctx.createLinearGradient(0, 0, 0, h);
    v.addColorStop(0, 'rgba(91,36,14,0.38)');
    v.addColorStop(0.22, 'rgba(91,36,14,0)');
    v.addColorStop(0.75, 'rgba(91,36,14,0)');
    v.addColorStop(1, 'rgba(91,36,14,0.4)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
  });
}

function createMoonTexture() {
  return makeCanvasTexture(512, 512, (ctx, w, h) => {
    const base = ctx.createRadialGradient(w * 0.42, h * 0.38, 10, w * 0.5, h * 0.5, w * 0.72);
    base.addColorStop(0, '#fff9df');
    base.addColorStop(0.45, '#f0e6c4');
    base.addColorStop(0.78, '#d9d1ae');
    base.addColorStop(1, '#b9b59a');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    const random = mulberry32(880);
    // Soft lunar seas.
    for (let i = 0; i < 16; i += 1) {
      const x = w * (0.22 + random() * 0.56);
      const y = h * (0.22 + random() * 0.56);
      const rx = w * (0.05 + random() * 0.14);
      const ry = h * (0.04 + random() * 0.12);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(random() * Math.PI);
      ctx.scale(rx, ry);
      const g = ctx.createRadialGradient(0, 0, 0.05, 0, 0, 1);
      g.addColorStop(0, 'rgba(122,133,129,0.32)');
      g.addColorStop(0.62, 'rgba(134,143,136,0.19)');
      g.addColorStop(1, 'rgba(145,150,140,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Tiny craters.
    for (let i = 0; i < 34; i += 1) {
      const x = w * (0.14 + random() * 0.72);
      const y = h * (0.14 + random() * 0.72);
      const r = 2 + random() * 10;
      ctx.strokeStyle = 'rgba(115,118,103,0.18)';
      ctx.lineWidth = 1.5 + random() * 2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,252,233,0.1)';
      ctx.beginPath();
      ctx.arc(x - r * 0.18, y - r * 0.16, r * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function createSignTexture() {
  return makeCanvasTexture(768, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const shape = () => {
      ctx.beginPath();
      ctx.roundRect(10, 12, w - 20, h - 24, 34);
    };
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#65432a');
    g.addColorStop(0.45, '#55341f');
    g.addColorStop(1, '#3d2618');
    shape();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    shape();
    ctx.clip();
    const random = mulberry32(908);
    for (let i = 0; i < 36; i += 1) {
      const y = 14 + random() * (h - 28);
      ctx.strokeStyle = random() > 0.5 ? 'rgba(24,12,7,0.2)' : 'rgba(199,151,89,0.12)';
      ctx.lineWidth = 1 + random() * 3;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.3, y + (random() - 0.5) * 16, w * 0.65, y + (random() - 0.5) * 16, w, y + (random() - 0.5) * 9);
      ctx.stroke();
    }
    ctx.restore();
    shape();
    ctx.strokeStyle = '#2a1910';
    ctx.lineWidth = 11;
    ctx.stroke();
    shape();
    ctx.strokeStyle = 'rgba(219,179,111,0.45)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f2ddb3';
    ctx.shadowColor = 'rgba(20,10,5,0.55)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 3;
    ctx.font = '400 112px "ZCOOL XiaoWei", "Noto Serif SC", serif';
    ctx.fillText('苔灯小屋', w / 2, h * 0.43);
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = 'rgba(224,188,125,0.86)';
    ctx.font = '600 25px "Cormorant Garamond", Georgia, serif';
    ctx.letterSpacing = '6px';
    ctx.fillText('M O S S  &  E M B E R', w / 2, h * 0.79);
    // Two little brass studs at the corners.
    [42, w - 42].forEach((x) => {
      [42, h - 42].forEach((y) => {
        const stud = ctx.createRadialGradient(x - 3, y - 3, 1, x, y, 10);
        stud.addColorStop(0, '#f1d38d');
        stud.addColorStop(1, '#6e4b26');
        ctx.fillStyle = stud;
        ctx.beginPath();
        ctx.arc(x, y, 8, 0, Math.PI * 2);
        ctx.fill();
      });
    });
  });
}

export function createTextures() {
  const glow = createGlowTexture();
  const mist = createMistTexture();
  const smoke = createSmokeTexture();
  const plaster = createPlasterTexture();
  const roof = createRoofTexture();
  const bark = createBarkTexture();
  const moon = createMoonTexture();
  const glass = createGlassTexture();
  const sign = createSignTexture();
  return {
    glow,
    mist,
    smoke,
    plaster,
    roof,
    bark,
    moon,
    glass,
    sign,
    windowMain: createWindowTexture('main'),
    windowTower: createWindowTexture('tower'),
    windowSmall: createWindowTexture('small'),
  };
}

