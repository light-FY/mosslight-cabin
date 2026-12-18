/** Hand-written GLSL used by the sky, water, particles and grading pass. */

export const skyVertex = /* glsl */ `
  varying vec3 vDirection;
  void main() {
    vDirection = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const skyFragment = /* glsl */ `
  precision highp float;
  uniform vec3 uTopColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGlowColor;
  uniform vec3 uAuroraColor;
  uniform vec3 uGlowDir;
  uniform float uTime;
  varying vec3 vDirection;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  void main() {
    vec3 d = normalize(vDirection);
    float h = d.y;
    float t = clamp(h * 1.04 + 0.015, 0.0, 1.0);

    vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.21, t));
    col = mix(col, uTopColor, smoothstep(0.16, 0.74, t));

    // A soft band of last light (or first light) sitting low on the horizon.
    vec2 az = normalize(vec2(d.x, d.z) + 1e-5);
    vec2 glowAz = normalize(uGlowDir.xz + 1e-5);
    float azimuth = pow(max(dot(az, glowAz), 0.0), 2.8);
    float lowGlow = azimuth * exp(-max(h, 0.0) * 5.8);
    col = mix(col, uGlowColor, lowGlow * 0.72);

    // Whisper-faint aurora ribbons; they are almost invisible at dusk and
    // slowly come alive after the moon has risen.
    float fold = sin(d.x * 3.1 + sin(d.z * 4.4 + uTime * 0.022) * 1.25);
    float ribbon = exp(-pow((h - (0.30 + 0.055 * fold + 0.035 * sin(d.z * 6.1 + uTime * 0.03))) * 9.5, 2.0));
    float curtain = 0.58 + 0.42 * sin(d.x * 7.2 + d.z * 3.4 + uTime * 0.03);
    col += uAuroraColor * ribbon * curtain * 0.20 * smoothstep(0.02, 0.28, h);

    // Invisible dithering — stops long gradients from banding.
    col += (hash21(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(col, 1.0);
  }
`;

export const starsVertex = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uOpacity;
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float twinkle = 0.68 + 0.32 * sin(uTime * (0.7 + aPhase * 1.8) + aPhase * 37.0);
    gl_PointSize = aSize * uPixelRatio * twinkle * (120.0 / max(-mv.z, 35.0));
    vColor = aColor;
    vAlpha = twinkle * uOpacity;
  }
`;

export const starsFragment = /* glsl */ `
  precision highp float;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p);
    float core = smoothstep(0.22, 0.02, d);
    float halo = smoothstep(0.5, 0.05, d) * 0.32;
    float alpha = (core + halo) * vAlpha;
    if (alpha < 0.005) discard;
    gl_FragColor = vec4(vColor * (0.85 + core * 0.5), alpha);
  }
`;

export const reflectorWaterVertex = /* glsl */ `
  uniform float uTime;
  uniform mat4 textureMatrix;
  varying vec4 vUvReflect;
  varying vec3 vWorldPos;
  varying vec2 vLocalPos;

  void main() {
    vec3 p = position;
    float wave = sin(p.x * 8.0 + uTime * 0.8) * 0.018
               + sin(p.z * 11.0 - uTime * 0.62) * 0.012;
    // The circle geometry lies in local XY; the mesh is rotated flat.
    p.z += wave;
    vec4 worldPosition = modelMatrix * vec4(p, 1.0);
    vWorldPos = worldPosition.xyz;
    vLocalPos = position.xy;
    vUvReflect = textureMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

export const reflectorWaterFragment = /* glsl */ `
  precision highp float;
  uniform sampler2D tDiffuse;
  uniform float uTime;
  uniform vec3 uDeepColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uReflectivity;
  varying vec4 vUvReflect;
  varying vec3 vWorldPos;
  varying vec2 vLocalPos;

  void main() {
    vec2 p = vWorldPos.xz;
    vec2 wave = vec2(
      sin(p.y * 8.5 + uTime * 1.25) + 0.6 * sin(p.y * 3.6 - uTime * 0.62),
      cos(p.x * 9.1 - uTime * 1.05) + 0.6 * cos(p.x * 4.2 + uTime * 0.58)
    );
    vec2 uv = vUvReflect.xy / max(vUvReflect.w, 0.0001);
    uv += wave * 0.0052;
    vec3 reflection = texture2D(tDiffuse, uv).rgb;
    vec3 softReflection = texture2D(tDiffuse, uv + wave * 0.0021).rgb;
    reflection = mix(reflection, softReflection, 0.36);

    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    vec3 normal = normalize(cross(dFdx(vWorldPos), dFdy(vWorldPos)));
    float facing = clamp(abs(dot(normal, viewDir)), 0.0, 1.0);
    float fresnel = pow(1.0 - facing, 2.2);
    vec3 color = mix(uDeepColor, reflection, clamp(0.50 + fresnel * 0.42, 0.0, 1.0) * uReflectivity);

    // A handful of travelling glints caught on the crest of the ripples.
    float glint = sin(p.x * 22.0 + p.y * 13.0 + uTime * 1.35);
    glint = pow(max(glint, 0.0), 22.0) * (0.3 + 0.7 * fresnel);
    color += vec3(1.0, 0.72, 0.38) * glint * 0.36;

    // Darken the shoreline so the pond sits into the moss instead of floating.
    float edge = smoothstep(0.66, 1.02, length(vLocalPos));
    color = mix(color, uDeepColor * 0.55, edge * 0.45);

    float distanceToCamera = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * distanceToCamera * distanceToCamera);
    color = mix(color, uFogColor, fogFactor * 0.82);

    gl_FragColor = vec4(color, 1.0);
  }
`;

export const fireflyVertex = /* glsl */ `
  attribute vec3 aBase;
  attribute vec3 aColor;
  attribute vec3 aParams; // size, phase, orbit radius
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uIntensity;
  varying vec3 vColor;
  varying float vBlink;

  void main() {
    float phase = aParams.y;
    float radius = aParams.z;
    vec3 p = aBase;
    p.x += sin(uTime * (0.21 + phase * 0.07) + phase * 11.0) * radius
         + sin(uTime * 0.61 + phase * 27.0) * radius * 0.22;
    p.y += sin(uTime * (0.34 + phase * 0.09) + phase * 23.0) * 0.45
         + sin(uTime * 0.83 + phase * 5.0) * 0.12;
    p.z += cos(uTime * (0.18 + phase * 0.06) + phase * 17.0) * radius
         + cos(uTime * 0.57 + phase * 31.0) * radius * 0.22;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float blink = pow(max(0.0, sin(uTime * (0.9 + phase * 0.8) + phase * 61.0) * 0.5 + 0.5), 4.0);
    blink = 0.12 + blink * 0.88;
    gl_PointSize = aParams.x * uPixelRatio * (7.5 + blink * 8.0) * (12.0 / max(-mv.z, 6.0));
    vColor = aColor;
    vBlink = blink * uIntensity;
  }
`;

export const fireflyFragment = /* glsl */ `
  precision highp float;
  varying vec3 vColor;
  varying float vBlink;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p);
    float core = smoothstep(0.11, 0.0, d);
    float halo = smoothstep(0.5, 0.03, d);
    halo = halo * halo * 0.65;
    float alpha = (core + halo) * vBlink;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(vColor * (1.0 + core * 1.8), alpha);
  }
`;

export const smokeVertex = /* glsl */ `
  attribute vec3 aOrigin;
  attribute float aSeed;
  attribute float aSize;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform vec3 uWind;
  varying float vAlpha;
  varying float vSeed;
  varying float vLife;
  void main() {
    float life = fract(uTime / 13.5 + aSeed);
    vLife = life;
    vSeed = aSeed;
    vec3 p = aOrigin;
    p.x += sin(life * 7.0 + aSeed * 23.0) * (0.12 + life * 0.9) + uWind.x * life * life;
    p.y += life * 4.4;
    p.z += cos(life * 5.0 + aSeed * 17.0) * (0.10 + life * 0.55) + uWind.z * life * life;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float size = mix(aSize * 0.42, aSize * 3.1, pow(life, 0.72));
    gl_PointSize = size * uPixelRatio * (115.0 / max(-mv.z, 6.0));
    vAlpha = smoothstep(0.0, 0.10, life) * pow(1.0 - life, 1.45);
  }
`;

export const smokeFragment = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap;
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAlpha;
  varying float vSeed;
  varying float vLife;
  void main() {
    vec2 uv = gl_PointCoord;
    float angle = vSeed * 6.283 + vLife * 1.8;
    vec2 p = uv - 0.5;
    p = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * p + 0.5;
    vec4 tex = texture2D(uMap, p);
    float alpha = tex.a * vAlpha * uOpacity;
    if (alpha < 0.003) discard;
    gl_FragColor = vec4(uColor * tex.rgb, alpha);
  }
`;

export const gradeShader = {
  name: 'MosslightGradeShader',
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.52 },
    uGrain: { value: 0.018 },
    uWarmth: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uWarmth;
    varying vec2 vUv;
    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));

      // Gentle teal shadows and a breath of amber in the highlights.
      col += vec3(-0.003, 0.007, 0.012) * (1.0 - smoothstep(0.0, 0.32, lum));
      col += vec3(0.015, 0.007, -0.008) * smoothstep(0.28, 1.1, lum) * (0.6 + uWarmth * 0.7);

      // Soft elliptical vignette.
      vec2 q = vUv - 0.5;
      float vignette = smoothstep(0.30, 0.83, length(q * vec2(0.87, 1.0)));
      col *= 1.0 - vignette * uVignette;

      // Very fine, animated film grain.
      float grain = hash(gl_FragCoord.xy * 0.72 + vec2(uTime * 37.0, uTime * 17.0)) - 0.5;
      col += grain * uGrain * (0.35 + smoothstep(0.0, 0.5, lum) * 0.7);
      gl_FragColor = vec4(max(col, 0.0), tex.a);
    }
  `,
};
