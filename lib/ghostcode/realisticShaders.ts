import * as THREE from "three";

/**
 * Generates seamless tactile board-formed concrete diffuse & bump maps
 * so every monolith uses Three.js's exact PBR lighting, shadows, tone-mapping, and fog.
 */
export function createBoardFormedConcreteTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cctx = colorCanvas.getContext("2d")!;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext("2d")!;

  // Base neutral light gray (tinted accurately by material.color)
  cctx.fillStyle = "#e4e2df";
  cctx.fillRect(0, 0, size, size);
  bctx.fillStyle = "#909090";
  bctx.fillRect(0, 0, size, size);

  // Subtle horizontal board-formed mineral bands
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let y = 0; y < size; y += 32) {
    const shade = 222 + Math.floor((rand() - 0.5) * 14);
    cctx.fillStyle = `rgb(${shade}, ${shade - 1}, ${shade - 2})`;
    cctx.fillRect(0, y, size, 32);

    const bShade = 136 + Math.floor((rand() - 0.5) * 18);
    bctx.fillStyle = `rgb(${bShade}, ${bShade}, ${bShade})`;
    bctx.fillRect(0, y, size, 32);
  }

  // Whisper-subtle mineral speckles (low contrast, never noisy)
  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 3;
    const alpha = 0.02 + rand() * 0.03;
    cctx.fillStyle = rand() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(30,28,26,${alpha})`;
    cctx.fillRect(x, y, r, r);
  }

  // Architectural formwork panel seams (2x2 panels per tile)
  cctx.strokeStyle = "rgba(40, 36, 32, 0.24)";
  cctx.lineWidth = 2;
  bctx.strokeStyle = "#484848";
  bctx.lineWidth = 3;
  for (const pos of [0, 256]) {
    cctx.beginPath();
    cctx.moveTo(0, pos);
    cctx.lineTo(size, pos);
    cctx.moveTo(pos, 0);
    cctx.lineTo(pos, size);
    cctx.stroke();

    bctx.beginPath();
    bctx.moveTo(0, pos);
    bctx.lineTo(size, pos);
    bctx.moveTo(pos, 0);
    bctx.lineTo(pos, size);
    bctx.stroke();
  }

  // Subtle Tadao Ando form-tie cone recesses centered inside each panel quadrant
  const centers = [64, 192, 320, 448];
  for (const cy of [128, 384]) {
    for (const cx of centers) {
      cctx.fillStyle = "rgba(35, 32, 28, 0.22)";
      cctx.beginPath();
      cctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
      cctx.fill();

      bctx.fillStyle = "#3a3a3a";
      bctx.beginPath();
      bctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
      bctx.fill();
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1.2, 2.0);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1.2, 2.0);

  return { map, bumpMap };
}

export interface InteriorGlassUniforms {
  uTime: { value: number };
  uDayMix: { value: number };
  uSkyTop: { value: THREE.Color };
  uSkyHorizon: { value: THREE.Color };
  uFogColor: { value: THREE.Color };
  uFogDensity: { value: number };
  uAccentColor: { value: THREE.Color };
  uSunDir: { value: THREE.Vector3 };
  uEmissiveScale: { value: number };
  uGhostMode: { value: number };
  uRoomScale: { value: THREE.Vector3 };
  uSeed: { value: number };
  uTowerHeight: { value: number };
}

/**
 * Museum-Grade Architectural Cast Concrete & Travertine Monolith Shader.
 * Replaces tiled office-window grids with calm matte board-formed concrete:
 * - Whisper-subtle 3.6m formwork lift-joint seams and form-tie dimples
 * - Low-frequency mineral tonal variation (zero high-frequency noise)
 * - Soft directional sunlight + cool slate hemisphere fill + ground/courtyard AO
 * - Restrained warm tungsten seam bounce along shadow reveals
 * - Exact exponential atmospheric fog harmony with the sky dome
 */
export function createInteriorParallaxGlassMaterial(opts: {
  accentHex: string;
  isGhost: boolean;
  seed: number;
  floorHeight?: number;
  bayWidth?: number;
  towerHeight?: number;
}): THREE.ShaderMaterial {
  const uniforms: InteriorGlassUniforms = {
    uTime: { value: 0 },
    uDayMix: { value: 0 },
    uSkyTop: { value: new THREE.Color("#12151a") },
    uSkyHorizon: { value: new THREE.Color("#202328") },
    uFogColor: { value: new THREE.Color("#1a1e25") },
    uFogDensity: { value: 0.0036 },
    uAccentColor: { value: new THREE.Color(opts.accentHex) },
    uSunDir: { value: new THREE.Vector3(0.56, 0.34, 0.75).normalize() },
    uEmissiveScale: { value: opts.isGhost ? 0.35 : 0.78 },
    uGhostMode: { value: opts.isGhost ? 1.0 : 0.0 },
    uRoomScale: { value: new THREE.Vector3(opts.bayWidth ?? 3.6, opts.floorHeight ?? 3.6, 1.0) },
    uSeed: { value: opts.seed },
    uTowerHeight: { value: opts.towerHeight ?? 48.0 },
  };

  return new THREE.ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, THREE.IUniform>,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uDayMix;
      uniform vec3 uSkyTop;
      uniform vec3 uSkyHorizon;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uAccentColor;
      uniform vec3 uSunDir;
      uniform float uEmissiveScale;
      uniform float uGhostMode;
      uniform vec3 uRoomScale;
      uniform float uSeed;
      uniform float uTowerHeight;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float dist = length(cameraPosition - vWorldPos);
        float heightFrac = clamp(vWorldPos.y / max(uTowerHeight, 10.0), 0.0, 1.0);

        // Stable horizontal tangent frame
        vec3 upRef = abs(N.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
        vec3 T = normalize(cross(upRef, N));

        // Base architectural concrete & travertine palette (matte, honed, zero glare)
        vec3 duskConcrete = mix(vec3(0.145, 0.138, 0.128), vec3(0.185, 0.174, 0.160), uSeed - floor(uSeed));
        vec3 dayConcrete  = mix(vec3(0.76, 0.73, 0.69), vec3(0.84, 0.81, 0.77), uSeed - floor(uSeed));
        if (uGhostMode > 0.5) {
          duskConcrete = vec3(0.115, 0.102, 0.100);
          dayConcrete  = vec3(0.56, 0.53, 0.50);
        }
        vec3 albedo = mix(duskConcrete, dayConcrete, uDayMix);

        // Subtle broad mineral variation across cast slabs (no noisy grain)
        float horizU = dot(vWorldPos, T);
        vec2 castCoord = abs(N.y) > 0.7 ? vWorldPos.xz : vec2(horizU, vWorldPos.y);
        float mineral = noise2(castCoord * 0.16 + uSeed * 3.7) * 0.08 - 0.04;
        float board = noise2(vec2(castCoord.x * 0.05, castCoord.y * 0.65) + uSeed) * 0.04 - 0.02;
        albedo *= 1.0 + mineral + board;

        // Whisper-subtle 3.6m architectural formwork lift-joint seams on vertical faces
        float seamMask = 0.0;
        if (abs(N.y) < 0.72) {
          float liftY = fract(vWorldPos.y / 3.6);
          float panelX = fract(horizU / 3.6);
          float hJoint = 1.0 - smoothstep(0.0, 0.022, min(liftY, 1.0 - liftY));
          float vJoint = 1.0 - smoothstep(0.0, 0.015, min(panelX, 1.0 - panelX));
          seamMask = clamp(hJoint * 0.55 + vJoint * 0.30, 0.0, 0.7);
          albedo *= 1.0 - seamMask * 0.22;

          // Subtle Tadao Ando form-tie cone recess indicators at panel centers
          float tieDist = length(vec2(panelX - 0.5, liftY - 0.5));
          float tie = 1.0 - smoothstep(0.018, 0.032, tieDist);
          albedo *= 1.0 - tie * 0.14;
        }

        // Physical matte Lambertian key light + cool slate hemisphere fill + warm rim grazing
        vec3 L = normalize(uSunDir);
        float ndotl = max(dot(N, L), 0.0);
        float wrapDiff = max((dot(N, L) + 0.18) / 1.18, 0.0);
        float hemi = 0.5 + 0.5 * N.y;

        vec3 keyCol = mix(vec3(0.95, 0.81, 0.65), vec3(1.0, 0.96, 0.90), uDayMix);
        vec3 skyFill = mix(vec3(0.28, 0.36, 0.46), vec3(0.62, 0.70, 0.78), uDayMix);
        vec3 groundBounce = mix(vec3(0.09, 0.085, 0.08), vec3(0.32, 0.30, 0.28), uDayMix);

        vec3 diffuse = albedo * (
          keyCol * (ndotl * 0.95 + wrapDiff * 0.18) * mix(1.08, 0.86, uDayMix) +
          mix(groundBounce, skyFill, hemi) * mix(0.88, 0.68, uDayMix)
        );

        // Very soft broad matte sheen (roughness ~0.82 — never glossy plastic)
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 14.0) * 0.045 * ndotl;
        float fresnelRim = pow(1.0 - max(dot(N, V), 0.0), 3.2);
        vec3 rimCol = uSkyHorizon * fresnelRim * mix(0.22, 0.08, uDayMix);

        vec3 col = diffuse + keyCol * spec + rimCol;

        // Grounded courtyard & plinth ambient occlusion
        float groundAO = smoothstep(0.0, 9.5, vWorldPos.y);
        col *= mix(0.54, 1.0, groundAO);

        // Whisper-subtle warm tungsten wash near plinth shadow slot in dusk mode
        float plinthWarmth = (1.0 - smoothstep(0.0, 7.5, vWorldPos.y)) * (1.0 - uDayMix) * uEmissiveScale;
        vec3 warmBase = uGhostMode > 0.5 ? vec3(0.70, 0.42, 0.36) : vec3(0.91, 0.72, 0.51);
        col += warmBase * plinthWarmth * 0.08;

        // Gentle vertical crown atmospheric lift for crisp silhouettes
        col += uSkyHorizon * pow(heightFrac, 2.0) * mix(0.08, 0.04, uDayMix);

        // Match scene exponential fog precisely
        float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.FrontSide,
  });
}

/**
 * Calm Dark Obsidian Reflecting Water Shader.
 * Slow, understated multi-scale ripple with crisp sky-dome Fresnel reflection.
 * Zero harsh glitter blobs or striped neon reflection columns.
 */
export function createPhotorealWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDayMix: { value: 0 },
      uSkyTop: { value: new THREE.Color("#12151a") },
      uSkyHorizon: { value: new THREE.Color("#202328") },
      uFogColor: { value: new THREE.Color("#1a1e25") },
      uFogDensity: { value: 0.0036 },
      uAccentColor: { value: new THREE.Color("#e8b882") },
      uSunDir: { value: new THREE.Vector3(0.56, 0.24, 0.79).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uDayMix;
      uniform vec3 uSkyTop;
      uniform vec3 uSkyHorizon;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uAccentColor;
      uniform vec3 uSunDir;
      varying vec3 vWorldPos;

      float waveHeight(vec2 p, float t) {
        float w = 0.0;
        w += sin(p.x * 0.22 + t * 0.35 + cos(p.y * 0.16)) * 0.36;
        w += sin(p.y * 0.38 - t * 0.48 + p.x * 0.14) * 0.22;
        w += cos((p.x * 0.78 - p.y * 0.64) + t * 0.62) * 0.10;
        w += sin((p.x * 1.45 + p.y * 1.20) - t * 0.85) * 0.05;
        return w;
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float eps = 0.12;
        float h0 = waveHeight(p, uTime);
        float hx = waveHeight(p + vec2(eps, 0.0), uTime);
        float hz = waveHeight(p + vec2(0.0, eps), uTime);

        vec3 N = normalize(vec3((h0 - hx) * 0.09, 1.0, (h0 - hz) * 0.09));
        vec3 V = normalize(cameraPosition - vWorldPos);
        float dist = length(cameraPosition - vWorldPos);

        // Obsidian dusk mirror / muted slate gallery basin in daylight
        vec3 deepWater = mix(vec3(0.018, 0.022, 0.029), vec3(0.22, 0.26, 0.30), uDayMix);

        vec3 R = reflect(-V, N);
        float rY = clamp(R.y, 0.0, 1.0);
        vec3 skyRef = mix(uSkyHorizon * 0.98, uSkyTop * 0.92, pow(rY, 0.56));

        // Subtle Aperture vertical daylight slit reflection along the obsidian canal centerline
        float slitMask = exp(-pow(vWorldPos.x / 2.2, 2.0)) * smoothstep(-62.0, -48.0, vWorldPos.z) * (1.0 - smoothstep(-28.0, 6.0, vWorldPos.z));
        vec3 slitRef = mix(vec3(0.95, 0.80, 0.62), vec3(1.0, 0.96, 0.90), uDayMix) * slitMask * (0.28 + 0.14 * sin(p.y * 0.65 - uTime * 0.45));

        // Subtle Renewal basin warm horizon sheen around the cantilevered pavilion
        float basinGlow = exp(-pow(vWorldPos.x / 18.0, 2.0)) * smoothstep(-132.0, -162.0, vWorldPos.z);
        vec3 basinRef = mix(vec3(0.92, 0.78, 0.60), vec3(0.96, 0.93, 0.88), uDayMix) * basinGlow * 0.09;

        // Soft understated grazing sheen from low key light
        float softSpec = pow(max(dot(R, normalize(uSunDir)), 0.0), 72.0) * 0.22;
        vec3 specCol = mix(vec3(0.96, 0.81, 0.62), vec3(0.99, 0.96, 0.91), uDayMix) * softSpec;

        float fresnel = 0.08 + 0.92 * pow(1.0 - max(dot(N, V), 0.0), 3.8);
        vec3 col = mix(deepWater, skyRef, clamp(fresnel * 0.88, 0.14, 0.90)) + slitRef + basinRef + specCol;

        float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Matte Honed Basalt Architectural Terrace Shader.
 * Clean 3.2m stone slab format joints, calm low-contrast grain, zero noisy puddles.
 */
export function createWetPlazaMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uDayMix: { value: 0 },
      uSkyTop: { value: new THREE.Color("#12151a") },
      uSkyHorizon: { value: new THREE.Color("#202328") },
      uFogColor: { value: new THREE.Color("#1a1e25") },
      uFogDensity: { value: 0.0036 },
      uAccentColor: { value: new THREE.Color("#e8b882") },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uDayMix;
      uniform vec3 uSkyTop;
      uniform vec3 uSkyHorizon;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uAccentColor;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float dist = length(cameraPosition - vWorldPos);

        // Large honed basalt terrace slabs (3.2m x 3.2m)
        vec2 tileUv = fract(vWorldPos.xz / 3.2);
        vec2 tileId = floor(vWorldPos.xz / 3.2);
        float tileVar = (hash21(tileId) - 0.5) * 0.06;

        float jointX = 1.0 - smoothstep(0.0, 0.018, min(tileUv.x, 1.0 - tileUv.x));
        float jointZ = 1.0 - smoothstep(0.0, 0.018, min(tileUv.y, 1.0 - tileUv.y));
        float joint = clamp(jointX + jointZ, 0.0, 1.0);

        vec3 stoneBase = mix(vec3(0.098, 0.102, 0.112), vec3(0.62, 0.59, 0.55), uDayMix);
        stoneBase *= 1.0 + tileVar;
        stoneBase = mix(stoneBase, stoneBase * 0.62, joint * 0.65);

        // Subtle satin Fresnel sky bounce on horizontal stone plane
        vec3 R = reflect(-V, N);
        float rY = clamp(R.y, 0.0, 1.0);
        vec3 envRef = mix(uSkyHorizon * 0.85, uSkyTop * 0.85, pow(rY, 0.6));
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.5);

        float isTop = smoothstep(0.5, 0.85, N.y);
        vec3 sideCol = mix(vec3(0.082, 0.084, 0.092), vec3(0.50, 0.48, 0.45), uDayMix);
        vec3 col = mix(sideCol, mix(stoneBase, envRef, clamp(fresnel * 0.18, 0.0, 0.18)), isTop);

        float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Pure, Noise-Free Vertical Architectural Sky-Dome Gradient.
 * Exact horizon harmony with scene.fog; zero stars, zero chunky clouds, zero sun orb.
 */
export function createVolumetricSkyDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTopColor: { value: new THREE.Color("#12151a") },
      uHorizonColor: { value: new THREE.Color("#202328") },
      uFogColor: { value: new THREE.Color("#1a1e25") },
      uAccentColor: { value: new THREE.Color("#e8b882") },
      uDayMix: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocalDir;
      void main() {
        vLocalDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uFogColor;
      uniform vec3 uAccentColor;
      uniform float uDayMix;
      uniform float uTime;
      varying vec3 vLocalDir;

      void main() {
        vec3 dir = normalize(vLocalDir);
        float h = clamp(dir.y, 0.0, 1.0);

        // Seamless vertical gradient rooted at fog color along the horizon
        vec3 lowBand = mix(uFogColor, uHorizonColor, smoothstep(0.0, 0.18, h));
        vec3 col = mix(lowBand, uTopColor, pow(h, 0.58));

        // Ultra-subtle low atmospheric warmth band toward key light azimuth
        vec3 sunAz = normalize(vec3(0.56, 0.06, 0.82));
        float azDot = max(dot(dir, sunAz), 0.0);
        float glowBand = pow(azDot, 6.0) * (1.0 - smoothstep(0.0, 0.36, h));
        col += mix(vec3(0.92, 0.74, 0.54), vec3(0.98, 0.94, 0.88), uDayMix) * glowBand * mix(0.08, 0.07, uDayMix);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
}

/**
 * Clean Matte Distant Monolith Silhouette Shader.
 * Zero micro-window twinkle grids; fades gracefully into horizon fog.
 */
export function createDistantMetropolisMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uDayMix: { value: 0 },
      uFogColor: { value: new THREE.Color("#1a1e25") },
      uFogDensity: { value: 0.0036 },
      uSkyHorizon: { value: new THREE.Color("#202328") },
      uAccentColor: { value: new THREE.Color("#e8b882") },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        #ifdef USE_INSTANCING
          vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vWorldNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        #else
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
        #endif
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uDayMix;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uSkyHorizon;
      uniform vec3 uAccentColor;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vec3 N = normalize(vWorldNormal);
        float dist = length(cameraPosition - vWorldPos);

        vec3 baseCol = mix(vec3(0.095, 0.104, 0.120), vec3(0.64, 0.62, 0.59), uDayMix);
        float keyFace = max(dot(N, normalize(vec3(0.56, 0.32, 0.75))), 0.0);
        baseCol *= 0.80 + 0.34 * keyFace;

        float heightGrad = smoothstep(0.0, 56.0, vWorldPos.y);
        baseCol = mix(baseCol * 0.84, baseCol, heightGrad);

        float fogFactor = 1.0 - exp(-pow(dist * uFogDensity * 0.95, 2.0));
        vec3 finalCol = mix(baseCol, uFogColor, clamp(fogFactor, 0.0, 0.98));

        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });
}

/**
 * Generates a calm Architectural Gallery/Dusk PMREM Softbox Environment Map.
 * Broad warm tungsten key panel, cool slate fill panel, matte basalt floor bounce.
 * Zero cyan neon strips.
 */
export function createArchitecturalEnvMap(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color("#181b20");

  // Soft 360° horizon band
  const horizonRing = new THREE.Mesh(
    new THREE.CylinderGeometry(42, 42, 16, 40, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x3b3835, side: THREE.BackSide }),
  );
  horizonRing.position.y = 4;
  envScene.add(horizonRing);

  // Broad warm tungsten gallery softbox panel
  const warmPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 18),
    new THREE.MeshBasicMaterial({ color: 0xc8ad8c, side: THREE.DoubleSide }),
  );
  warmPanel.position.set(22, 16, 28);
  warmPanel.lookAt(0, 0, 0);
  envScene.add(warmPanel);

  // Cool slate sky fill panel
  const skyPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(46, 26),
    new THREE.MeshBasicMaterial({ color: 0x5a6c82, side: THREE.DoubleSide }),
  );
  skyPanel.position.set(-24, 30, -18);
  skyPanel.lookAt(0, 0, 0);
  envScene.add(skyPanel);

  // Matte dark basalt floor bounce
  const groundBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(48, 48),
    new THREE.MeshBasicMaterial({ color: 0x1a1b1e, side: THREE.DoubleSide }),
  );
  groundBounce.rotation.x = -Math.PI / 2;
  groundBounce.position.y = -18;
  envScene.add(groundBounce);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();

  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      (obj.material as THREE.Material).dispose();
    }
  });

  return target;
}
