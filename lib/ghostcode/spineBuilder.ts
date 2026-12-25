import * as THREE from "three";

import { GHOSTCODE_CONFIG, type BuildingConfig } from "@/config/ghostcode.config";
import { computeAlignmentFactor, lerp } from "./engineMath";
import {
  createBoardFormedConcreteTextures,
  createPhotorealWaterMaterial,
  createVolumetricSkyDomeMaterial,
  createWetPlazaMaterial,
} from "./realisticShaders";

export interface AligningSlabHandle {
  group: THREE.Group;
  slabIndex: number;
  slabCount: number;
  fracturedPos: THREE.Vector3;
  alignedPos: THREE.Vector3;
  fracturedRot: THREE.Euler;
  alignedRot: THREE.Euler;
}

export interface SpineMaterials {
  concrete: THREE.MeshStandardMaterial;
  concreteSecondary: THREE.MeshStandardMaterial;
  basalt: THREE.MeshStandardMaterial;
  bronze: THREE.MeshStandardMaterial;
  amberSeam: THREE.MeshStandardMaterial;
  daylightSlit: THREE.MeshStandardMaterial;
  frostedGlass: THREE.MeshPhysicalMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  xrayShell: THREE.ShaderMaterial;
  waterMaterial: THREE.ShaderMaterial;
  terraceMaterial: THREE.ShaderMaterial;
  skyDomeMaterial: THREE.ShaderMaterial;
  slitLightShaftMaterial: THREE.ShaderMaterial;
  dispose: () => void;
}

export interface SpineWorldHandle {
  root: THREE.Group;
  skyDome: THREE.Mesh;
  materials: SpineMaterials;
  aligningSlabs: AligningSlabHandle[];
  hitProxies: THREE.Mesh[];
  shellMeshes: THREE.Mesh[];
  originalMaterials: Map<THREE.Mesh, THREE.Material>;
  updateAlignment: (progress: number) => void;
  dispose: () => void;
}

function shadow(mesh: THREE.Mesh, cast = true, receive = true): THREE.Mesh {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

/**
 * Creates a clean architectural concrete beam/slab with subtle chamfered edges
 * using ExtrudeGeometry for realistic light grazing on every corner.
 */
function createBeveledBlock(
  w: number,
  h: number,
  d: number,
  bevel = 0.08,
): THREE.BufferGeometry {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const c = Math.min(bevel * 1.4, hw * 0.15, hd * 0.15);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + c, -hd);
  shape.lineTo(hw - c, -hd);
  shape.lineTo(hw, -hd + c);
  shape.lineTo(hw, hd - c);
  shape.lineTo(hw - c, hd);
  shape.lineTo(-hw + c, hd);
  shape.lineTo(-hw, hd - c);
  shape.lineTo(-hw, -hd + c);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.1, h - bevel * 2),
    bevelEnabled: bevel > 0.01,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel, 0);
  geo.computeVertexNormals();
  return geo;
}

function createSpineMaterials(accentHex: string): SpineMaterials {
  const concreteTex = createBoardFormedConcreteTextures();
  concreteTex.map.repeat.set(1.5, 2.2);
  concreteTex.bumpMap.repeat.set(1.5, 2.2);

  const concrete = new THREE.MeshStandardMaterial({
    color: 0x5c6068,
    map: concreteTex.map,
    bumpMap: concreteTex.bumpMap,
    bumpScale: 0.055,
    roughness: 0.82,
    metalness: 0.02,
  });

  const concreteSecondary = new THREE.MeshStandardMaterial({
    color: 0x474b53,
    map: concreteTex.map,
    bumpMap: concreteTex.bumpMap,
    bumpScale: 0.045,
    roughness: 0.85,
    metalness: 0.03,
  });

  const basalt = new THREE.MeshStandardMaterial({
    color: 0x252930,
    bumpMap: concreteTex.bumpMap,
    bumpScale: 0.03,
    roughness: 0.84,
    metalness: 0.06,
  });

  const bronze = new THREE.MeshStandardMaterial({
    color: 0xa6855c,
    roughness: 0.32,
    metalness: 0.86,
  });

  const darkSteel = new THREE.MeshStandardMaterial({
    color: 0x1a1d22,
    roughness: 0.42,
    metalness: 0.72,
  });

  const amberSeam = new THREE.MeshStandardMaterial({
    color: 0xf4cfa2,
    emissive: new THREE.Color(accentHex || "#e8b882"),
    emissiveIntensity: 0.92,
    roughness: 0.48,
    metalness: 0.0,
  });

  const daylightSlit = new THREE.MeshStandardMaterial({
    color: 0xfff3de,
    emissive: new THREE.Color("#ffe5c4"),
    emissiveIntensity: 0.95,
    roughness: 0.2,
    metalness: 0.0,
  });

  const frostedGlass = new THREE.MeshPhysicalMaterial({
    color: 0x8ea0b2,
    roughness: 0.22,
    metalness: 0.08,
    transparent: true,
    opacity: 0.56,
  });

  const xrayShell = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color("#d9cfc2") },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      void main() {
        float fresnel = pow(1.0 - abs(dot(normalize(vNormalW), normalize(vViewDir))), 2.6);
        float line = smoothstep(0.95, 1.0, abs(sin(vWorldPos.y * 0.95)));
        float alpha = clamp(0.06 + fresnel * 0.42 + line * 0.14, 0.04, 0.58);
        vec3 col = mix(uColor * 0.45, uColor * 1.05, fresnel + line * 0.3);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const slitLightShaftMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color("#ffe7c8") },
      uOpacity: { value: 0.16 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float horiz = exp(-pow((vUv.x - 0.5) / 0.28, 2.0));
        float vert = smoothstep(0.0, 0.28, vUv.y) * (1.0 - smoothstep(0.68, 1.0, vUv.y));
        float alpha = horiz * vert * uOpacity;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

  const waterMaterial = createPhotorealWaterMaterial();
  const terraceMaterial = createWetPlazaMaterial();
  const skyDomeMaterial = createVolumetricSkyDomeMaterial();

  return {
    concrete,
    concreteSecondary,
    basalt,
    bronze,
    amberSeam,
    daylightSlit,
    frostedGlass,
    darkSteel,
    xrayShell,
    waterMaterial,
    terraceMaterial,
    skyDomeMaterial,
    slitLightShaftMaterial,
    dispose: () => {
      concreteTex.map.dispose();
      concreteTex.bumpMap.dispose();
      concrete.dispose();
      concreteSecondary.dispose();
      basalt.dispose();
      bronze.dispose();
      amberSeam.dispose();
      daylightSlit.dispose();
      frostedGlass.dispose();
      darkSteel.dispose();
      xrayShell.dispose();
      waterMaterial.dispose();
      terraceMaterial.dispose();
      skyDomeMaterial.dispose();
      slitLightShaftMaterial.dispose();
    },
  };
}

/**
 * Registers an invisible raycast hit proxy tied to a real BuildingConfig record
 * so clicking any act monolith or pressing Inspect flies cleanly to that section.
 */
function addHitProxy(
  parent: THREE.Group,
  building: BuildingConfig,
  hitProxies: THREE.Mesh[],
  x: number,
  yCenter: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  const mat = new THREE.MeshBasicMaterial({ visible: false });
  const proxy = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  proxy.position.set(x, yCenter, z);
  proxy.userData.buildingId = building.id;
  parent.add(proxy);
  hitProxies.push(proxy);
}

/**
 * Builds the entire continuous 5-act architectural world along the single -Z obsidian canal spine:
 * - Unifying Anchor: Obsidian water canal + brushed-bronze floor rails (z = +26 to -210)
 * - 01 Fracture (z = +4..-34): Canted concrete monolith canyon (4°-8° inward tilt) + amber seams
 * - 02 Aperture (z = -34..-70): Tall monolithic gate framing a vertical daylight slit
 * - 03 Alignment (z = -70..-112): Stepped basalt & concrete volumes whose slabs slide into plumb
 * - 04 Bridge (z = -112..-144): Low cantilevered concrete arch bridge frame-within-a-frame wipe
 * - 05 Renewal (z = -144..-200): Wide obsidian reflecting basin + cantilevered frosted-glass pavilion
 */
export function buildContinuousSpineWorld(accentHex: string): SpineWorldHandle {
  const root = new THREE.Group();
  const materials = createSpineMaterials(accentHex);
  const aligningSlabs: AligningSlabHandle[] = [];
  const hitProxies: THREE.Mesh[] = [];
  const shellMeshes: THREE.Mesh[] = [];
  const originalMaterials = new Map<THREE.Mesh, THREE.Material>();

  const trackShell = (mesh: THREE.Mesh): THREE.Mesh => {
    shellMeshes.push(mesh);
    originalMaterials.set(mesh, mesh.material as THREE.Material);
    return mesh;
  };

  // Sky Dome synced tightly with scene.fog
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(320, 40, 24), materials.skyDomeMaterial);
  skyDome.frustumCulled = false;

  // =========================================================================
  // UNIFYING ANCHOR — Continuous Obsidian Water Canal + Brushed-Bronze Rail
  // =========================================================================
  const waterGeo = new THREE.PlaneGeometry(180, 280, 1, 1);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMesh = new THREE.Mesh(waterGeo, materials.waterMaterial);
  waterMesh.position.set(0, 0, -96);
  waterMesh.receiveShadow = true;
  root.add(waterMesh);

  // Low basalt canal banks running from z=+24 to z=-138 (opening into the wide basin at -138)
  for (const side of [-1, 1]) {
    const bank = shadow(
      new THREE.Mesh(createBeveledBlock(22, 0.55, 168, 0.05), materials.terraceMaterial),
      false,
      true,
    );
    bank.position.set(side * 16.4, -0.1, -56);
    root.add(bank);

    // Inner basalt coping curb flanking the water channel
    const curb = shadow(
      new THREE.Mesh(createBeveledBlock(0.9, 0.42, 168, 0.04), materials.basalt),
      true,
      true,
    );
    curb.position.set(side * 5.25, -0.04, -56);
    root.add(curb);

    // Continuous brushed-bronze floor datum rail visible in EVERY act
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 168), materials.bronze);
    rail.position.set(side * 4.82, 0.24, -56);
    root.add(rail);

    // Subtle flared bronze rail extensions leading gracefully into the Renewal basin
    const flareCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 4.82, 0.24, -140),
      new THREE.Vector3(side * 7.8, 0.22, -148),
      new THREE.Vector3(side * 13.8, 0.2, -158),
      new THREE.Vector3(side * 15.6, 0.2, -178),
    ]);
    const flareGeo = new THREE.TubeGeometry(flareCurve, 32, 0.075, 6, false);
    const flareRail = new THREE.Mesh(flareGeo, materials.bronze);
    root.add(flareRail);

    // Subtle warm perimeter strip hugging the canal water edge at regular architectural datum intervals
    for (let z = 12; z >= -132; z -= 18) {
      const marker = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 2.8), materials.amberSeam);
      marker.position.set(side * 4.8, 0.14, z);
      root.add(marker);
    }
  }

  // Far basin perimeter basalt plinths framing the calm horizon (no skyscrapers)
  const backWall = shadow(
    new THREE.Mesh(createBeveledBlock(120, 1.4, 3.0, 0.06), materials.basalt),
    false,
    true,
  );
  backWall.position.set(0, -0.3, -214);
  root.add(backWall);

  // =========================================================================
  // ACT 01 · FRACTURE (z = +4 to -34) — Heavy canted brutalist monoliths
  // =========================================================================
  const fractureMonoliths: {
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    tiltZDeg: number;
    yawDeg: number;
    mat: THREE.MeshStandardMaterial;
    seamSide: number;
  }[] = [
    { x: -11.2, z: 4, w: 8.6, h: 32, d: 9.2, tiltZDeg: -5.4, yawDeg: 4, mat: materials.concrete, seamSide: 1 },
    { x: 11.4, z: 2, w: 8.2, h: 29, d: 8.6, tiltZDeg: 6.2, yawDeg: -5, mat: materials.concreteSecondary, seamSide: -1 },
    { x: -10.8, z: -8, w: 8.8, h: 38, d: 9.8, tiltZDeg: -7.1, yawDeg: -3, mat: materials.concreteSecondary, seamSide: 1 },
    { x: 10.6, z: -10, w: 8.4, h: 35, d: 9.4, tiltZDeg: 5.8, yawDeg: 6, mat: materials.concrete, seamSide: -1 },
    { x: -10.4, z: -19, w: 8.4, h: 42, d: 8.8, tiltZDeg: -6.4, yawDeg: 5, mat: materials.concrete, seamSide: 1 },
    { x: 10.5, z: -21, w: 8.6, h: 39, d: 8.6, tiltZDeg: 7.4, yawDeg: -4, mat: materials.concreteSecondary, seamSide: -1 },
    // Foreground monolith wipe framing pair at z = -28 (camera glides cleanly between x = ±7.2)
    { x: -9.8, z: -28.5, w: 6.4, h: 46, d: 4.8, tiltZDeg: -4.2, yawDeg: 2, mat: materials.basalt, seamSide: 1 },
    { x: 9.8, z: -28.5, w: 6.4, h: 46, d: 4.8, tiltZDeg: 4.2, yawDeg: -2, mat: materials.basalt, seamSide: -1 },
  ];

  for (const m of fractureMonoliths) {
    const g = new THREE.Group();
    g.position.set(m.x, -0.5, m.z);
    g.rotation.set(0, THREE.MathUtils.degToRad(m.yawDeg), THREE.MathUtils.degToRad(m.tiltZDeg));

    const body = trackShell(shadow(new THREE.Mesh(createBeveledBlock(m.w, m.h, m.d, 0.1), m.mat)));
    g.add(body);

    // Subtle recessed vertical amber light seam along the inner canyon face
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.11, m.h * 0.72, 0.18), materials.amberSeam);
    seam.position.set(m.seamSide * (m.w * 0.5 + 0.01), m.h * 0.42, 0.4);
    g.add(seam);

    // Stepped cantilevered cap offset to heighten visual fracture
    const cap = trackShell(
      shadow(
        new THREE.Mesh(
          createBeveledBlock(m.w * 0.92, 2.2, m.d * 0.78, 0.07),
          materials.basalt,
        ),
      ),
    );
    cap.position.set(-m.seamSide * 0.9, m.h - 0.15, 0.3);
    g.add(cap);

    root.add(g);
  }

  // Register interactive proxies for Act 1 buildings
  const edgeBldg = GHOSTCODE_CONFIG.buildings.find((b) => b.id === "edge-gateway");
  const cdnBldg = GHOSTCODE_CONFIG.buildings.find((b) => b.id === "cdn-prism");
  if (edgeBldg) addHitProxy(root, edgeBldg, hitProxies, -11, 18, -10, 10, 36, 12);
  if (cdnBldg) addHitProxy(root, cdnBldg, hitProxies, 11, 17, -20, 10, 34, 12);

  // =========================================================================
  // ACT 02 · APERTURE (z = -34 to -70) — Tall Concrete Gate + Daylight Slit
  // =========================================================================
  const apertureGroup = new THREE.Group();
  apertureGroup.position.set(0, 0, -50);

  // Massive monolithic piers leaving a crisp 7.6m vertical daylight slit right across x=0
  for (const side of [-1, 1]) {
    const pier = trackShell(
      shadow(new THREE.Mesh(createBeveledBlock(15.5, 46, 6.2, 0.14), materials.concrete)),
    );
    pier.position.set(side * 11.55, -0.4, 0);
    apertureGroup.add(pier);

    // Crisp recessed basalt reveal framing the vertical slit interior
    const reveal = shadow(
      new THREE.Mesh(createBeveledBlock(0.7, 46, 6.75, 0.04), materials.basalt),
    );
    reveal.position.set(side * 4.08, -0.4, 0);
    apertureGroup.add(reveal);

    // Razor-thin vertical daylight rim inside the threshold reveal
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.12, 42, 0.22), materials.daylightSlit);
    rim.position.set(side * 3.64, 21.5, 0.0);
    apertureGroup.add(rim);

    // Flanking low courtyard buttress walls framing approach to Act 3
    const wing = trackShell(
      shadow(new THREE.Mesh(createBeveledBlock(6.5, 20, 14, 0.08), materials.concreteSecondary)),
    );
    wing.position.set(side * 15.2, -0.2, -13);
    apertureGroup.add(wing);
  }

  // Heavy cantilevered lintel spanning above the vertical daylight slit
  const lintel = trackShell(
    shadow(new THREE.Mesh(createBeveledBlock(38.6, 8.5, 7.2, 0.12), materials.concrete)),
  );
  lintel.position.set(0, 38.2, 0);
  apertureGroup.add(lintel);

  // Soft translucent daylight shaft cutting down through the slit onto the dark water (no edge-on cross plane)
  const shaft = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 44), materials.slitLightShaftMaterial);
  shaft.position.set(0, 20.5, 0.55);
  apertureGroup.add(shaft);

  root.add(apertureGroup);

  const authBldg = GHOSTCODE_CONFIG.buildings.find((b) => b.id === "auth-citadel");
  const storefrontBldg = GHOSTCODE_CONFIG.buildings.find((b) => b.id === "storefront-deck");
  const sessionBldg = GHOSTCODE_CONFIG.buildings.find((b) => b.id === "session-vault");
  if (authBldg) addHitProxy(root, authBldg, hitProxies, -11.5, 22, -50, 15, 44, 8);
  if (storefrontBldg) addHitProxy(root, storefrontBldg, hitProxies, 11.5, 22, -50, 15, 44, 8);
  if (sessionBldg) addHitProxy(root, sessionBldg, hitProxies, -15, 10, -63, 8, 20, 14);

  // =========================================================================
  // ACT 03 · ALIGNMENT (z = -70 to -112) — Slabs Slide & Rotate to Plumb
  // =========================================================================
  const alignmentStacks = [
    { side: -1, z: -76, slabs: 5, baseX: -12.2 },
    { side: 1, z: -84, slabs: 6, baseX: 12.2 },
    { side: -1, z: -92, slabs: 6, baseX: -12.2 },
    { side: 1, z: -100, slabs: 5, baseX: 12.2 },
    { side: -1, z: -108, slabs: 5, baseX: -12.2 },
  ];

  alignmentStacks.forEach((stack, stackIdx) => {
    const slabH = 4.6;
    const stackGap = 0.28;
    for (let s = 0; s < stack.slabs; s++) {
      const y = s * (slabH + stackGap);
      const isBasalt = (s + stackIdx) % 2 === 1;
      const w = 9.0 - s * 0.25;
      const d = 8.4 - s * 0.18;

      const slabGroup = new THREE.Group();
      const body = trackShell(
        shadow(
          new THREE.Mesh(
            createBeveledBlock(w, slabH, d, 0.08),
            isBasalt ? materials.basalt : materials.concrete,
          ),
        ),
      );
      slabGroup.add(body);

      // Clean brushed-bronze alignment datum strip facing the canal
      const datum = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, d * 0.88), materials.bronze);
      datum.position.set(-stack.side * (w * 0.5 + 0.02), 0.36, 0);
      slabGroup.add(datum);

      // Thin recessed amber horizontal seam under upper slabs
      if (s > 0 && s < stack.slabs - 1) {
        const light = new THREE.Mesh(
          new THREE.BoxGeometry(0.08, 0.07, d * 0.65),
          materials.amberSeam,
        );
        light.position.set(-stack.side * (w * 0.5 + 0.01), slabH - 0.18, 0);
        slabGroup.add(light);
      }

      const dir = (s % 2 === 0 ? 1 : -1) * stack.side;
      const fracAmp = 0.8 + (s / Math.max(1, stack.slabs - 1)) * 1.1;
      const fracturedPos = new THREE.Vector3(
        stack.baseX + dir * (1.85 * fracAmp),
        y + (s % 2 === 0 ? 0.25 : -0.1),
        stack.z + (s % 2 === 0 ? -1.15 : 1.05),
      );
      const alignedPos = new THREE.Vector3(stack.baseX, y, stack.z);

      const fracturedRot = new THREE.Euler(
        dir * 0.025,
        dir * (0.14 + s * 0.022),
        -dir * (0.045 + s * 0.008),
      );
      const alignedRot = new THREE.Euler(0, 0, 0);

      slabGroup.position.copy(fracturedPos);
      slabGroup.rotation.copy(fracturedRot);
      root.add(slabGroup);

      aligningSlabs.push({
        group: slabGroup,
        slabIndex: s,
        slabCount: stack.slabs,
        fracturedPos,
        alignedPos,
        fracturedRot,
        alignedRot,
      });
    }
  });

  const searchBldg = GHOSTCODE_CONFIG.buildings.find((b) => b.id === "search-index");
  const ledgerBldg = GHOSTCODE_CONFIG.buildings.find((b) => b.id === "ledger-spire");
  const billingBldg = GHOSTCODE_CONFIG.buildings.find((b) => b.id === "billing-tower");
  const eventBldg = GHOSTCODE_CONFIG.buildings.find((b) => b.id === "event-bus");
  if (searchBldg) addHitProxy(root, searchBldg, hitProxies, -12.2, 12, -76, 10, 24, 10);
  if (billingBldg) addHitProxy(root, billingBldg, hitProxies, 12.2, 14, -84, 10, 28, 10);
  if (ledgerBldg) addHitProxy(root, ledgerBldg, hitProxies, -12.2, 14, -92, 10, 28, 10);
  if (eventBldg) addHitProxy(root, eventBldg, hitProxies, 12.2, 12, -100, 10, 24, 10);

  // =========================================================================
  // ACT 04 · BRIDGE (z = -126) — Low Cantilevered Concrete Arch Over Canal
  // =========================================================================
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(0, 0, -126);

  // Heavy cantilevered deck spanning across the water (camera glides under at y=3.0m)
  const bridgeDeck = trackShell(
    shadow(new THREE.Mesh(createBeveledBlock(44, 4.6, 11.4, 0.14), materials.concrete)),
  );
  bridgeDeck.position.set(0, 7.6, 0);
  bridgeGroup.add(bridgeDeck);

  // Sculptural recessed soffit arch profile flanking the opening for frame-within-a-frame depth
  const archShape = new THREE.Shape();
  archShape.moveTo(-22, 0);
  archShape.lineTo(-22, 8.2);
  archShape.lineTo(22, 8.2);
  archShape.lineTo(22, 0);
  archShape.lineTo(11.6, 0);
  archShape.quadraticCurveTo(10.8, 7.4, 0, 7.4);
  archShape.quadraticCurveTo(-10.8, 7.4, -11.6, 0);
  archShape.closePath();

  const archGeo = new THREE.ExtrudeGeometry(archShape, {
    depth: 9.8,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 2,
    curveSegments: 28,
  });
  archGeo.translate(0, 0, -4.9);
  archGeo.computeVertexNormals();
  const bridgeArch = trackShell(shadow(new THREE.Mesh(archGeo, materials.basalt)));
  bridgeGroup.add(bridgeArch);

  // Subtle bronze parapet edges on front & back faces of the bridge deck
  for (const zFace of [-5.72, 5.72]) {
    const trim = new THREE.Mesh(new THREE.BoxGeometry(44.2, 0.16, 0.16), materials.bronze);
    trim.position.set(0, 7.75, zFace);
    bridgeGroup.add(trim);
  }

  // Underside warm linear wash line cleared cleanly in front of arch bevel (zero z-fighting)
  const underTrim = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.08, 0.14), materials.amberSeam);
  underTrim.position.set(0, 7.42, 5.2);
  bridgeGroup.add(underTrim);

  root.add(bridgeGroup);

  const cathedralBldg = GHOSTCODE_CONFIG.buildings.find((b) => b.id === "kernel-cathedral");
  const obsBldg = GHOSTCODE_CONFIG.buildings.find((b) => b.id === "telemetry-observatory");
  if (cathedralBldg) addHitProxy(root, cathedralBldg, hitProxies, 0, 9.5, -126, 26, 6, 12);
  if (obsBldg) addHitProxy(root, obsBldg, hitProxies, -17, 6, -126, 8, 12, 10);

  // =========================================================================
  // ACT 05 · RENEWAL (z = -144..-200) — Open Obsidian Basin + Hero Pavilion
  // =========================================================================
  const pavilionGroup = new THREE.Group();
  pavilionGroup.position.set(0, 0, -168);

  // Stepped honed basalt plinth floating cleanly above the mirror basin
  const plinthBase = shadow(
    new THREE.Mesh(createBeveledBlock(25, 0.9, 17, 0.08), materials.basalt),
    true,
    true,
  );
  plinthBase.position.set(0, -0.15, 0);
  pavilionGroup.add(plinthBase);

  const plinthDeck = shadow(
    new THREE.Mesh(createBeveledBlock(22.4, 0.45, 14.4, 0.06), materials.terraceMaterial),
    true,
    true,
  );
  plinthDeck.position.set(0, 0.72, 0);
  pavilionGroup.add(plinthDeck);

  // Perimeter recessed bronze soffit strip on plinth edge
  const deckBronze = new THREE.Mesh(new THREE.BoxGeometry(22.5, 0.07, 14.5), materials.bronze);
  deckBronze.position.set(0, 0.74, 0);
  pavilionGroup.add(deckBronze);

  // Asymmetric cast-concrete structural back & side fins (Mies / Ando inspired)
  const backCoreWall = trackShell(
    shadow(new THREE.Mesh(createBeveledBlock(12.8, 6.2, 0.85, 0.07), materials.concrete)),
  );
  backCoreWall.position.set(-2.4, 1.15, -4.6);
  pavilionGroup.add(backCoreWall);

  const sideWingWall = trackShell(
    shadow(new THREE.Mesh(createBeveledBlock(0.85, 6.2, 8.8, 0.07), materials.concreteSecondary)),
  );
  sideWingWall.position.set(-8.4, 1.15, -0.4);
  pavilionGroup.add(sideWingWall);

  const rightBladeWall = trackShell(
    shadow(new THREE.Mesh(createBeveledBlock(0.75, 6.2, 5.4, 0.06), materials.concrete)),
  );
  rightBladeWall.position.set(8.2, 1.15, -2.0);
  pavilionGroup.add(rightBladeWall);

  // Full-height frosted architectural glass pavilion envelope
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(15.4, 5.6, 0.16), materials.frostedGlass);
  frontGlass.position.set(0.2, 3.98, 3.6);
  pavilionGroup.add(frontGlass);

  const eastGlass = new THREE.Mesh(new THREE.BoxGeometry(0.16, 5.6, 8.2), materials.frostedGlass);
  eastGlass.position.set(7.9, 3.98, -0.5);
  pavilionGroup.add(eastGlass);

  // Slender dark-steel window mullions
  for (const mx of [-6.0, -2.0, 2.0, 6.0]) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.12, 5.65, 0.24), materials.darkSteel);
    mullion.position.set(mx, 3.98, 3.62);
    pavilionGroup.add(mullion);
  }

  // Calm interior warm architectural glow wall (no spheres, no neon)
  const innerWarmWall = new THREE.Mesh(
    new THREE.BoxGeometry(8.6, 5.2, 0.2),
    materials.amberSeam,
  );
  innerWarmWall.position.set(-2.2, 3.85, -3.95);
  pavilionGroup.add(innerWarmWall);

  // Iconic ultra-slender cantilevered cast-concrete roof slab
  const roofSlab = trackShell(
    shadow(new THREE.Mesh(createBeveledBlock(24.6, 0.72, 15.8, 0.09), materials.concrete)),
  );
  roofSlab.position.set(1.2, 7.22, 0.6);
  pavilionGroup.add(roofSlab);

  const roofBronzeEdge = new THREE.Mesh(new THREE.BoxGeometry(24.7, 0.09, 0.14), materials.bronze);
  roofBronzeEdge.position.set(1.2, 7.26, 8.5);
  pavilionGroup.add(roofBronzeEdge);

  root.add(pavilionGroup);

  // Quiet distant architectural plinths marking the far basin edge (low, receding cleanly into fog)
  const distantPlinths: [number, number, number, number, number][] = [
    [-32, -184, 7.5, 16, 8.0],
    [32, -188, 7.0, 14, 7.5],
    [-44, -172, 6.0, 9.5, 10.0],
    [44, -174, 6.0, 8.5, 9.5],
  ];
  for (const [dx, dz, dw, dh, dd] of distantPlinths) {
    const plinth = shadow(
      new THREE.Mesh(createBeveledBlock(dw, dh, dd, 0.08), materials.concreteSecondary),
      false,
      true,
    );
    plinth.position.set(dx, -0.3, dz);
    root.add(plinth);
  }

  const recoveryBldg = GHOSTCODE_CONFIG.buildings.find((b) => b.id === "recovery-beacon");
  const legacyBldg = GHOSTCODE_CONFIG.buildings.find((b) => b.id === "legacy-monolith");
  const orphanBldg = GHOSTCODE_CONFIG.buildings.find((b) => b.id === "orphan-worker");
  if (recoveryBldg) addHitProxy(root, recoveryBldg, hitProxies, 0, 4.5, -168, 22, 9, 14);
  if (legacyBldg) addHitProxy(root, legacyBldg, hitProxies, -32, 8, -184, 8, 16, 8);
  if (orphanBldg) addHitProxy(root, orphanBldg, hitProxies, 32, 7, -188, 8, 14, 8);

  const updateAlignment = (progress: number) => {
    for (let i = 0; i < aligningSlabs.length; i++) {
      const h = aligningSlabs[i]!;
      const t = computeAlignmentFactor(progress, h.slabIndex, h.slabCount);
      h.group.position.set(
        lerp(h.fracturedPos.x, h.alignedPos.x, t),
        lerp(h.fracturedPos.y, h.alignedPos.y, t),
        lerp(h.fracturedPos.z, h.alignedPos.z, t),
      );
      h.group.rotation.set(
        lerp(h.fracturedRot.x, h.alignedRot.x, t),
        lerp(h.fracturedRot.y, h.alignedRot.y, t),
        lerp(h.fracturedRot.z, h.alignedRot.z, t),
      );
    }
  };

  // Initialize slabs cleanly at t = 0 fractured state
  updateAlignment(0);

  return {
    root,
    skyDome,
    materials,
    aligningSlabs,
    hitProxies,
    shellMeshes,
    originalMaterials,
    updateAlignment,
    dispose: () => {
      skyDome.geometry.dispose();
      materials.dispose();
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          const mat = obj.material;
          if (mat instanceof THREE.MeshBasicMaterial && !mat.visible) {
            mat.dispose();
          }
        }
      });
    },
  };
}
