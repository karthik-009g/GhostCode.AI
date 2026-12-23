import * as THREE from "three";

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
 * ArchViz-grade 3D Interior Mapping Architectural Curtain-Wall Glass Shader (V2).
 * Features:
 * - True supertall skyscraper glazing scale (12–18 bays across, 35–65 stories)
 * - Per-pane glass pillowing / bowing normal perturbation for photographic reflections
 * - True world-space ray-box 3D interior rooms (ceiling LED coves, partitions, columns, AO)
 * - Architectural Venetian roller shades, double-height mechanical louver refuge floors,
 *   and vertical height-based AO + warm twilight crown wash.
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
    uSkyTop: { value: new THREE.Color("#03060c") },
    uSkyHorizon: { value: new THREE.Color("#121824") },
    uFogColor: { value: new THREE.Color("#070b14") },
    uFogDensity: { value: 0.0048 },
    uAccentColor: { value: new THREE.Color(opts.accentHex) },
    uSunDir: { value: new THREE.Vector3(0.32, 0.24, -0.91).normalize() },
    uEmissiveScale: { value: opts.isGhost ? 0.55 : 0.92 },
    uGhostMode: { value: opts.isGhost ? 1.0 : 0.0 },
    uRoomScale: { value: new THREE.Vector3(opts.bayWidth ?? 1.08, opts.floorHeight ?? 1.02, 2.6) },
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

      float hash31(vec3 p) {
        p = fract(p * vec3(443.8975, 397.2973, 491.1871));
        p += dot(p, p.yxz + 19.19);
        return fract((p.x + p.y) * p.z);
      }

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float dist = length(cameraPosition - vWorldPos);
        float heightFrac = clamp(vWorldPos.y / max(uTowerHeight, 10.0), 0.0, 1.0);

        // Horizontal tangent frame stable across curved, twisted, and chamfered facades
        vec3 upRef = abs(N.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
        vec3 T = normalize(cross(upRef, N));
        vec3 B = normalize(cross(N, T));

        // Roof / horizontal parapet surfaces: dark architectural gravel/metal membrane + Fresnel sky
        if (abs(N.y) > 0.72) {
          vec3 Rroof = reflect(-V, N);
          float hRef = clamp(Rroof.y, 0.0, 1.0);
          vec3 roofEnv = mix(uSkyHorizon, uSkyTop, pow(hRef, 0.7));
          float fresRoof = 0.05 + 0.95 * pow(1.0 - max(dot(N, V), 0.0), 4.0);
          float roofGrid = smoothstep(0.94, 0.99, max(abs(sin(vWorldPos.x * 2.2)), abs(sin(vWorldPos.z * 2.2))));
          vec3 roofBase = mix(vec3(0.018, 0.022, 0.030), vec3(0.068, 0.078, 0.095), roofGrid * 0.4 + uDayMix * 0.38);
          vec3 roofCol = mix(roofBase, roofEnv * 0.52, fresRoof * 0.48);
          float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
          gl_FragColor = vec4(mix(roofCol, uFogColor, clamp(fogFactor, 0.0, 1.0)), 1.0);
          return;
        }

        // World-space architectural curtain-wall bay & story coordinates
        float horizCoord = dot(vWorldPos, T) / uRoomScale.x;
        float vertCoord = vWorldPos.y / uRoomScale.y;

        vec2 cellId = floor(vec2(horizCoord, vertCoord));
        vec2 cellUv = fract(vec2(horizCoord, vertCoord));

        // Mechanical refuge louver floor every 14th story (authentic supertall realism)
        float isMechFloor = step(0.5, 1.0 - step(0.9, mod(abs(cellId.y) + floor(uSeed * 5.0), 14.0)));
        // Double-height executive sky-lobby every 22nd story
        float isSkyLobby = step(0.5, 1.0 - step(0.9, mod(abs(cellId.y) + 6.0, 22.0)));

        // Smooth anti-aliased mullions & architectural spandrel slab bands
        float spandrelH = mix(0.20, 0.11, isSkyLobby);
        float spandrelMask = 1.0 - smoothstep(spandrelH - 0.025, spandrelH + 0.015, cellUv.y);
        float topTransom = smoothstep(0.93, 0.97, cellUv.y);
        float vertMullion = (1.0 - smoothstep(0.045, 0.075, cellUv.x)) + smoothstep(0.925, 0.955, cellUv.x);
        float centerSub = 1.0 - smoothstep(0.012, 0.024, abs(cellUv.x - 0.5));
        float frameMask = clamp(spandrelMask + topTransom + vertMullion + centerSub * 0.65, 0.0, 1.0);

        // Per-pane deterministic noise & subtle architectural glass bowing/pillowing
        float paneRndA = hash31(vec3(cellId, uSeed + floor(vWorldPos.z * 0.35)));
        float paneRndB = hash21(cellId + vec2(uSeed * 13.7, 7.1));
        vec2 paneCenter = cellUv - 0.5;
        vec3 Npane = normalize(
          N +
          T * ((paneRndA - 0.5) * 0.055 + paneCenter.x * 0.032) +
          B * ((paneRndB - 0.5) * 0.042 + paneCenter.y * 0.028)
        );

        // View ray in tangent space for true 3D Interior Mapping parallax
        vec3 rayDirTS = vec3(dot(-V, T), dot(-V, B), dot(-V, N));
        rayDirTS.z = min(rayDirTS.z, -0.06);

        float winY = clamp((cellUv.y - spandrelH) / (0.94 - spandrelH), 0.0, 1.0);
        vec3 ro = vec3(cellUv.x, winY, 0.0);
        float roomDepth = 0.92;

        vec3 invDir = 1.0 / (rayDirTS + vec3(1e-4));
        vec3 tPlane = (step(0.0, rayDirTS) - ro) * invDir;
        float tBack = (-roomDepth - ro.z) * invDir.z;
        float tMin = min(min(tPlane.x, tPlane.y), tBack);
        vec3 hit = ro + rayDirTS * max(tMin, 0.0);

        // Realistic clustered office occupancy (floors tend to be lit in coherent suites)
        float suiteId = floor(cellId.x / 3.0);
        float suiteAct = hash31(vec3(suiteId, cellId.y, uSeed));
        float floorAct = hash21(vec2(cellId.y, uSeed * 3.1));
        float occProb = uGhostMode > 0.5
          ? 0.045
          : mix(0.06, 0.34, floorAct * 0.58 + suiteAct * 0.42) + isSkyLobby * 0.16;
        float isLit = step(paneRndA, clamp(occProb, 0.0, 0.64));

        // Occasional blackout flicker on ghost towers
        if (uGhostMode > 0.5 && isLit > 0.5) {
          float flick = sin(uTime * 11.0 + paneRndA * 45.0) * sin(uTime * 3.1 + cellId.y);
          isLit *= flick > 0.45 ? 0.14 : 1.0;
        }

        // Photographic architectural interior kelvin temperatures (restrained tungsten & soft neutral)
        vec3 warm2700 = vec3(0.95, 0.66, 0.34);
        vec3 warm3400 = vec3(0.92, 0.78, 0.58);
        vec3 office4800 = vec3(0.58, 0.72, 0.88);
        vec3 ghostCol = mix(vec3(0.76, 0.16, 0.24), vec3(0.74, 0.36, 0.16), paneRndB);

        vec3 roomTint = uGhostMode > 0.5
          ? ghostCol
          : (suiteAct > 0.80 ? office4800 : (suiteAct > 0.42 ? warm3400 : warm2700));
        if (isSkyLobby > 0.5 && uGhostMode < 0.5) {
          roomTint = mix(warm2700, uAccentColor * 0.85, 0.28);
        }

        // Shade 3D interior room surfaces (ceiling cove strips, back walls, floor bounce, desks, blinds)
        float hitBack = step(tBack - 0.005, tMin);
        float hitCeiling = step(0.95, hit.y);
        float hitFloor = step(hit.y, 0.05);

        float ceilingGrid = smoothstep(0.16, 0.32, abs(fract(hit.x * 2.0) - 0.5)) *
                            smoothstep(0.06, 0.2, -hit.z) * smoothstep(0.86, 0.68, -hit.z);
        float cornerAO = smoothstep(0.0, 0.22, hit.x) * smoothstep(1.0, 0.78, hit.x) *
                         smoothstep(0.0, 0.2, hit.y) * smoothstep(1.0, 0.8, hit.y);
        float depthFade = exp(hit.z * 1.35);

        // Subtle drawn architectural roller shade on ~42% of windows
        float blindDrop = step(0.58, paneRndB) * (0.24 + 0.48 * fract(paneRndA * 9.7));
        float inBlind = step(1.0 - blindDrop, winY) * (1.0 - isSkyLobby);

        vec3 interiorCol = vec3(0.006, 0.009, 0.014);
        if (isLit > 0.05) {
          float surfBright = mix(0.36, 0.66, hitBack);
          surfBright = mix(surfBright, 0.22, hitFloor);
          surfBright = mix(surfBright, 0.95 + ceilingGrid * 0.45, hitCeiling);
          // Interior workstation / partition band silhouettes
          float deskSil = hitBack * step(hit.y, 0.3) * 0.42;
          float colSil = hitBack * step(abs(hit.x - 0.5), 0.065) * step(0.52, paneRndB) * 0.46;
          interiorCol = roomTint * max(0.05, surfBright - deskSil - colSil) * (0.38 + 0.62 * cornerAO) * depthFade;
          interiorCol *= (0.48 + 0.44 * fract(paneRndA * 17.3)) * uEmissiveScale;
          // Drawn roller blinds diffuse and dim the upper portion softly
          interiorCol = mix(interiorCol, interiorCol * 0.22 + roomTint * 0.04, inBlind * 0.88);
        } else {
          // Deep smoked dark interior depth for realistic high-contrast curtain walls
          interiorCol = mix(vec3(0.004, 0.007, 0.012), vec3(0.025, 0.036, 0.048), uDayMix) * (0.4 + 0.6 * cornerAO);
        }

        // Physical Fresnel Sky, Twilight Horizon & Crisp Sun Glint on pillowed glass panes
        vec3 R = reflect(-V, Npane);
        float refH = clamp(R.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 skyRef = mix(uSkyHorizon * 0.92, uSkyTop * 1.02, pow(refH, 0.6));
        // Restrained secondary city bounce reflected in lower panes
        float cityBounce = smoothstep(0.48, 0.22, refH) * (0.55 + 0.45 * sin(R.x * 16.0 + uSeed));
        skyRef += mix(uAccentColor, vec3(0.36, 0.56, 0.74), 0.3) * cityBounce * mix(0.18, 0.05, uDayMix);
        // Tight photographic solar/key specular glint
        float sunSpec = pow(max(dot(R, uSunDir), 0.0), 112.0);
        skyRef += vec3(0.98, 0.90, 0.78) * sunSpec * mix(0.95, 1.65, uDayMix);

        vec3 glassTint = mix(vec3(0.010, 0.017, 0.028), vec3(0.058, 0.088, 0.125), uDayMix);
        float ndotv = max(dot(Npane, V), 0.0);
        float fresnel = 0.06 + 0.94 * pow(1.0 - ndotv, 4.0);

        float interiorVis = mix(1.08, 0.22, uDayMix);
        vec3 basePane = interiorCol * interiorVis + glassTint * (1.0 - isLit * 0.62);
        vec3 glassCol = mix(basePane, skyRef, clamp(fresnel * mix(0.72, 0.9, uDayMix), 0.1, 0.92));

        // Mechanical louver refuge floor overrides glass with crisp dark metallic horizontal vents
        if (isMechFloor > 0.5) {
          float louverBlade = 0.5 + 0.5 * sin(cellUv.y * 44.0);
          vec3 mechBase = mix(vec3(0.016, 0.022, 0.030), vec3(0.068, 0.082, 0.10), uDayMix);
          glassCol = mechBase * (0.48 + 0.52 * louverBlade) + skyRef * 0.14;
          // Whisper-subtle architectural cove wash along underside of mechanical deck
          glassCol += uAccentColor * smoothstep(0.22, 0.0, cellUv.y) * mix(0.10, 0.02, uDayMix);
        }

        // Dark anodized bronze-charcoal mullions & spandrel PBR lighting
        float sunDiff = max(dot(N, uSunDir), 0.0);
        float rimN = pow(1.0 - max(dot(N, V), 0.0), 3.4);
        vec3 metalBase = mix(vec3(0.026, 0.032, 0.044), vec3(0.12, 0.14, 0.18), uDayMix);
        vec3 metalLit = metalBase * (0.4 + 0.9 * sunDiff) + skyRef * 0.22 + uAccentColor * rimN * 0.10;

        vec3 finalCol = mix(glassCol, metalLit, frameMask);

        // Deep architectural canyon height ambient occlusion (rich grounded shadows without black crush)
        float groundAO = smoothstep(0.0, 12.5, vWorldPos.y);
        finalCol *= mix(0.36, 1.0, groundAO);
        // Subtle warm architectural base uplight & crown silhouette rim
        finalCol += uAccentColor * (1.0 - groundAO) * 0.075 * mix(1.0, 0.18, uDayMix);
        finalCol += uSkyHorizon * pow(heightFrac, 2.2) * 0.09;

        // Match scene exponential atmospheric fog seamlessly
        float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        finalCol = mix(finalCol, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
    side: THREE.FrontSide,
  });
}

/**
 * Photoreal 6-Octave Rippled Harbor Water Shader (V2).
 * Deep midnight teal-obsidian absorption, multi-scale wind capillary ripples,
 * crisp Fresnel sky reflection, animated skyscraper reflection columns, and golden glitter path.
 */
export function createPhotorealWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDayMix: { value: 0 },
      uSkyTop: { value: new THREE.Color("#03060c") },
      uSkyHorizon: { value: new THREE.Color("#121824") },
      uFogColor: { value: new THREE.Color("#070b14") },
      uFogDensity: { value: 0.0048 },
      uAccentColor: { value: new THREE.Color("#c99652") },
      uSunDir: { value: new THREE.Vector3(0.28, 0.14, -0.95).normalize() },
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
        // Swell + medium harbor chop + fine capillary wind ripples
        w += sin(p.x * 0.28 + t * 0.85 + cos(p.y * 0.19)) * 0.42;
        w += sin(p.y * 0.46 - t * 1.15 + p.x * 0.17) * 0.28;
        w += sin((p.x * 0.85 - p.y * 0.72) + t * 1.65) * 0.15;
        w += cos((p.x * 1.65 + p.y * 1.35) - t * 2.15) * 0.085;
        w += sin((p.x * 3.1 - p.y * 2.6) + t * 2.9) * 0.042;
        w += cos((p.x * 5.4 + p.y * 4.8) - t * 3.6) * 0.022;
        return w;
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float eps = 0.08;
        float h0 = waveHeight(p, uTime);
        float hx = waveHeight(p + vec2(eps, 0.0), uTime);
        float hz = waveHeight(p + vec2(0.0, eps), uTime);

        vec3 N = normalize(vec3((h0 - hx) * 0.22, 1.0, (h0 - hz) * 0.22));
        vec3 V = normalize(cameraPosition - vWorldPos);
        float dist = length(cameraPosition - vWorldPos);

        // Deep ink-obsidian harbor water with luminous slate twilight reflections
        vec3 deepWater = mix(vec3(0.005, 0.010, 0.020), vec3(0.028, 0.068, 0.11), uDayMix);

        // Fresnel sky & horizon reflection
        vec3 R = reflect(-V, N);
        float rY = clamp(R.y, 0.0, 1.0);
        vec3 skyRef = mix(uSkyHorizon * 0.98, uSkyTop * 1.1, pow(rY, 0.54));

        // Crisp restrained sun/horizon glitter along ripple crests
        float glitter = pow(max(dot(R, uSunDir), 0.0), 190.0);
        float softGlint = pow(max(dot(R, uSunDir), 0.0), 38.0) * 0.10;
        vec3 glitterCol = mix(uAccentColor * 1.25, vec3(0.98, 0.94, 0.86) * 1.5, uDayMix) * (glitter + softGlint);

        // Subtle waterfront tower reflection columns broken by capillary ripples (p.y == world Z)
        float colWave = pow(0.5 + 0.5 * sin(p.x * 0.34 + h0 * 3.4), 5.0) +
                        0.55 * pow(0.5 + 0.5 * cos(p.x * 0.58 - h0 * 2.8), 6.0);
        float bayMask = exp(-abs(p.x) * 0.016) * smoothstep(65.0, -30.0, p.y) * smoothstep(-255.0, -165.0, p.y);
        vec3 refHue = mix(uAccentColor, vec3(0.38, 0.62, 0.84), 0.36 + 0.3 * sin(p.x * 0.22));
        vec3 cityReflection = refHue * colWave * bayMask * mix(0.28, 0.05, uDayMix);

        float fresnel = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 4.0);
        vec3 col = mix(deepWater, skyRef, clamp(fresnel, 0.08, 0.92)) + glitterCol + cityReflection;

        float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Wet Architectural Granite & Puddle Specular Plaza Shader.
 * Renders precision-jointed honed granite slabs with realistic rain-damp mirror puddles,
 * crisp mortar reveals, and warm architectural uplight falloff—eliminating flat brown boxes.
 */
export function createWetPlazaMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uDayMix: { value: 0 },
      uSkyTop: { value: new THREE.Color("#03060c") },
      uSkyHorizon: { value: new THREE.Color("#121824") },
      uFogColor: { value: new THREE.Color("#070b14") },
      uFogDensity: { value: 0.0048 },
      uAccentColor: { value: new THREE.Color("#c99652") },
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

        // Large architectural granite paving slabs (1.8m x 1.8m) with dark chamfered joints
        vec2 tileUv = fract(vWorldPos.xz / 1.8);
        vec2 tileId = floor(vWorldPos.xz / 1.8);
        float tileVar = hash21(tileId) * 0.16;

        float joint = (1.0 - smoothstep(0.015, 0.032, tileUv.x)) +
                      smoothstep(0.968, 0.985, tileUv.x) +
                      (1.0 - smoothstep(0.015, 0.032, tileUv.y)) +
                      smoothstep(0.968, 0.985, tileUv.y);
        joint = clamp(joint, 0.0, 1.0);

        // Organic damp rain-puddle mask across stone plaza
        float n1 = noise2(vWorldPos.xz * 0.14);
        float n2 = noise2(vWorldPos.xz * 0.42 + vec2(7.3, 4.1));
        float puddle = smoothstep(0.46, 0.72, n1 * 0.65 + n2 * 0.35);

        vec3 stoneBase = mix(vec3(0.018, 0.022, 0.028), vec3(0.11, 0.12, 0.14), uDayMix);
        stoneBase *= (0.86 + tileVar);
        stoneBase = mix(stoneBase, stoneBase * 0.30, joint);

        // Restrained specular sky & warm horizon reflected in damp stone puddles
        vec3 R = reflect(-V, N);
        float rY = clamp(R.y, 0.0, 1.0);
        vec3 envRef = mix(uSkyHorizon * 0.72, uSkyTop, pow(rY, 0.58));
        envRef += uAccentColor * smoothstep(0.32, 0.0, rY) * mix(0.09, 0.02, uDayMix);

        float fresnel = 0.03 + 0.97 * pow(1.0 - max(dot(N, V), 0.0), 4.2);
        float reflStrength = mix(0.14, 0.78, puddle) * fresnel;

        // Vertical quay side-wall granite cladding
        float isTop = smoothstep(0.5, 0.85, N.y);
        vec3 sideCol = mix(vec3(0.024, 0.026, 0.032), vec3(0.12, 0.115, 0.11), uDayMix) * (0.72 + 0.28 * sin(vWorldPos.x * 1.2));
        vec3 col = mix(sideCol, mix(stoneBase, envRef, clamp(reflStrength, 0.03, 0.82)), isTop);

        float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Volumetric Rayleigh + Procedural FBM Twilight Cloud Strata + Pinpoint Star Sky Dome.
 */
export function createVolumetricSkyDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTopColor: { value: new THREE.Color("#03060c") },
      uHorizonColor: { value: new THREE.Color("#121824") },
      uAccentColor: { value: new THREE.Color("#c99652") },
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
      uniform vec3 uAccentColor;
      uniform float uDayMix;
      uniform float uTime;
      varying vec3 vLocalDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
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

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.52;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * noise2(p);
          p = rot * p * 2.06 + vec2(1.7, 3.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vLocalDir);
        float h = clamp(dir.y, 0.0, 1.0);

        // Rayleigh atmospheric scattering dome
        vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.52));

        // Restrained directional twilight glow along horizon (zero muddy tan blowout)
        vec3 sunDir = normalize(vec3(0.28, mix(0.06, 0.26, uDayMix), -0.95));
        float sunDot = max(dot(dir, sunDir), 0.0);
        float sunGlow = pow(sunDot, 22.0) * 0.18 + pow(sunDot, 220.0) * 0.36;
        col += mix(uAccentColor, vec3(0.95, 0.90, 0.82), uDayMix) * sunGlow * (1.0 - smoothstep(0.22, 0.58, h));

        // Procedural moody volumetric twilight cloud strata projected onto high-altitude sky plane
        if (dir.y > 0.015) {
          vec2 cloudUv = dir.xz / (dir.y + 0.16) * 0.85 + vec2(uTime * 0.004, -uTime * 0.002);
          float c1 = fbm(cloudUv * 1.4);
          float c2 = fbm(cloudUv * 3.1 + vec2(4.2, -1.9));
          float cloudDensity = smoothstep(0.46, 0.82, c1 * 0.72 + c2 * 0.28);
          cloudDensity *= smoothstep(0.015, 0.12, dir.y) * smoothstep(0.88, 0.22, dir.y);

          // Restrained twilight edge underlighting on cloud bellies
          float cloudLit = smoothstep(0.35, 0.78, c2) * pow(sunDot, 2.8);
          vec3 darkCloud = mix(uTopColor * 0.72 + vec3(0.010, 0.014, 0.022), vec3(0.46, 0.54, 0.64), uDayMix);
          vec3 litCloud = mix(uHorizonColor * 1.15 + uAccentColor * 0.16, vec3(0.76, 0.78, 0.82), uDayMix);
          vec3 cloudCol = mix(darkCloud, litCloud, clamp(cloudLit * 1.1 + uDayMix * 0.38, 0.0, 1.0));
          col = mix(col, cloudCol, cloudDensity * mix(0.62, 0.50, uDayMix));

          // Crisp faint celestial stars only above clear night patches
          if (uDayMix < 0.7 && h > 0.16) {
            vec2 starCell = floor(dir.xz / max(0.22, dir.y) * 90.0);
            vec2 starUv = fract(dir.xz / max(0.22, dir.y) * 90.0) - 0.5;
            float rnd = hash21(starCell);
            if (rnd > 0.982) {
              float d = length(starUv);
              float star = smoothstep(0.10, 0.0, d) * (0.45 + 0.35 * sin(uTime * 1.6 + rnd * 90.0));
              col += vec3(0.76, 0.84, 0.94) * star * 0.62 * (1.0 - uDayMix) * (1.0 - cloudDensity * 0.88) * smoothstep(0.16, 0.42, h);
            }
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
}

/**
 * Illuminated Distant Horizon Metropolis Shader for 180 background high-rises.
 * Gives the distant skyline realistic warm/cool micro-window clusters and atmospheric depth.
 */
export function createDistantMetropolisMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uDayMix: { value: 0 },
      uFogColor: { value: new THREE.Color("#070b14") },
      uFogDensity: { value: 0.0048 },
      uSkyHorizon: { value: new THREE.Color("#121824") },
      uAccentColor: { value: new THREE.Color("#c99652") },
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

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 N = normalize(vWorldNormal);
        float dist = length(cameraPosition - vWorldPos);

        // Deep silhouetted atmospheric monoliths receding into dark horizon fog
        vec3 baseCol = mix(vec3(0.012, 0.016, 0.026), vec3(0.13, 0.17, 0.22), uDayMix);
        float rim = max(dot(N, normalize(vec3(0.3, 0.25, -0.9))), 0.0);
        baseCol += uSkyHorizon * rim * 0.12;

        // Sparse pinpoint distant micro-windows
        if (abs(N.y) < 0.5) {
          float horiz = abs(N.x) > 0.5 ? vWorldPos.z : vWorldPos.x;
          vec2 cell = floor(vec2(horiz * 1.15, vWorldPos.y * 1.2));
          vec2 uv = fract(vec2(horiz * 1.15, vWorldPos.y * 1.2));
          float mask = step(0.26, uv.x) * step(uv.x, 0.74) * step(0.32, uv.y) * step(uv.y, 0.72);
          float rnd = hash21(cell);
          float floorLit = hash21(vec2(0.0, cell.y + floor(vWorldPos.x * 0.05)));
          float lit = step(rnd, mix(0.04, 0.24, floorLit)) * mask;
          vec3 winCol = rnd > 0.20 ? vec3(0.95, 0.72, 0.42) : vec3(0.46, 0.66, 0.85);
          baseCol += winCol * lit * mix(0.26, 0.02, uDayMix) * smoothstep(2.0, 14.0, vWorldPos.y);
        }

        // Exponential aerial fog (smooth atmospheric recession into twilight horizon)
        float fogFactor = 1.0 - exp(-pow(dist * uFogDensity * 0.92, 2.0));
        vec3 finalCol = mix(baseCol, uFogColor, clamp(fogFactor, 0.0, 0.96));

        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });
}

/**
 * Generates a rich Architectural Twilight/Horizon HDRI-style Environment Map
 * via PMREMGenerator so brushed bronze, titanium, travertine, and anodized steel
 * reflect luminous golden horizon bands and crisp cool sky fills.
 */
export function createArchitecturalEnvMap(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color("#03050a");

  // Subtle muted twilight 360° horizon band
  const horizonRing = new THREE.Mesh(
    new THREE.CylinderGeometry(42, 42, 12, 40, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x2a1d16, side: THREE.BackSide }),
  );
  horizonRing.position.y = 4;
  envScene.add(horizonRing);

  // Restrained warm key strip for razor-clean rim specular highlights on bronze & steel
  const sunPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 14),
    new THREE.MeshBasicMaterial({ color: 0xc8a474, side: THREE.DoubleSide }),
  );
  sunPanel.position.set(18, 14, -36);
  sunPanel.lookAt(0, 0, 0);
  envScene.add(sunPanel);

  // Moody slate-blue zenith sky fill panel
  const skyPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 22),
    new THREE.MeshBasicMaterial({ color: 0x3b6088, side: THREE.DoubleSide }),
  );
  skyPanel.position.set(-24, 28, 22);
  skyPanel.lookAt(0, 0, 0);
  envScene.add(skyPanel);

  // Thin cool architectural edge bounce strip
  const accentStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 3.5),
    new THREE.MeshBasicMaterial({ color: 0x2d6884, side: THREE.DoubleSide }),
  );
  accentStrip.position.set(30, 8, 12);
  accentStrip.lookAt(0, 0, 0);
  envScene.add(accentStrip);

  // Deep obsidian ground-bounce fill so undersides remain sculpted without washing out
  const groundBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(46, 46),
    new THREE.MeshBasicMaterial({ color: 0x0c0a0a, side: THREE.DoubleSide }),
  );
  groundBounce.rotation.x = -Math.PI / 2;
  groundBounce.position.y = -18;
  envScene.add(groundBounce);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(envScene, 0.025);
  pmrem.dispose();

  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      (obj.material as THREE.Material).dispose();
    }
  });

  return target;
}
