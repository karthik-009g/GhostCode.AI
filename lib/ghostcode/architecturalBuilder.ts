import * as THREE from "three";

import type { BuildingConfig } from "@/config/ghostcode.config";
import type { ProceduralTexturePack } from "./proceduralTextures";
import {
  createBoardFormedConcreteTextures,
  createDistantMetropolisMaterial,
  createPhotorealWaterMaterial,
  createVolumetricSkyDomeMaterial,
  createWetPlazaMaterial,
} from "./realisticShaders";

export interface TowerRuntimeHandle {
  config: BuildingConfig;
  root: THREE.Group;
  shellMeshes: THREE.Mesh[];
  glassMaterials: THREE.ShaderMaterial[];
  accentMeshes: THREE.Mesh[];
  coreMesh: THREE.Mesh;
  beaconMesh: THREE.Mesh;
  proxyMesh: THREE.Mesh;
  baseEmissive: number;
  currentScaleY: number;
  spinVelocity: number;
}

export interface SharedArchitectMaterials {
  basalt: THREE.MeshStandardMaterial;
  travertine: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  brushedTitanium: THREE.MeshStandardMaterial;
  bronze: THREE.MeshStandardMaterial;
  frostedGlass: THREE.MeshPhysicalMaterial;
  tungstenSlit: THREE.MeshStandardMaterial;
  ghostSlit: THREE.MeshStandardMaterial;
  ghostBasalt: THREE.MeshStandardMaterial;
  foliage: THREE.MeshStandardMaterial;
  xrayShell: THREE.ShaderMaterial;
  skyDomeMaterial: THREE.ShaderMaterial;
  waterMaterial: THREE.ShaderMaterial;
  wetPlazaMaterial: THREE.ShaderMaterial;
  distantSkylineMaterial: THREE.ShaderMaterial;
  conduitMaterials: THREE.ShaderMaterial[];
  portalMaterial: THREE.ShaderMaterial;
  billboardMaterials: THREE.ShaderMaterial[];
  dispose: () => void;
}

/** Creates a subtly chamfered architectural footprint Shape for crisp concrete edges. */
function createChamferedRectShape(w: number, d: number, chamfer: number): THREE.Shape {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const c = Math.min(chamfer, hw * 0.42, hd * 0.42);
  const s = new THREE.Shape();
  s.moveTo(-hw + c, -hd);
  s.lineTo(hw - c, -hd);
  s.lineTo(hw, -hd + c);
  s.lineTo(hw, hd - c);
  s.lineTo(hw - c, hd);
  s.lineTo(-hw + c, hd);
  s.lineTo(-hw, hd - c);
  s.lineTo(-hw, -hd + c);
  s.closePath();
  return s;
}

/** Extrudes a 2D plan shape vertically along +Y, rooted cleanly at y = 0. */
function extrudeVertical(
  shape: THREE.Shape,
  height: number,
  bevelSize = 0.08,
  curveSegments = 6,
): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.2, height - bevelSize * 2),
    bevelEnabled: bevelSize > 0.01,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
    curveSegments,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevelSize, 0);
  geo.computeVertexNormals();
  return geo;
}

/** Helper to enable crisp architectural shadow casting and receiving on structural meshes. */
function markShadow(mesh: THREE.Mesh, cast = true, receive = true): THREE.Mesh {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

export function createSharedMaterials(
  textures: ProceduralTexturePack,
): SharedArchitectMaterials {
  // Tie procedural concrete canvas maps directly into unified PBR lighting & tone-mapping
  void textures;
  const concreteTex = createBoardFormedConcreteTextures();

  const basalt = new THREE.MeshStandardMaterial({
    color: 0x30333a,
    roughness: 0.84,
    metalness: 0.06,
  });

  const travertine = new THREE.MeshStandardMaterial({
    color: 0x6a655e,
    map: concreteTex.map,
    bumpMap: concreteTex.bumpMap,
    bumpScale: 0.05,
    roughness: 0.82,
    metalness: 0.02,
  });

  const darkSteel = new THREE.MeshStandardMaterial({
    color: 0x1e2025,
    roughness: 0.42,
    metalness: 0.72,
  });

  const brushedTitanium = new THREE.MeshStandardMaterial({
    color: 0x524f4b,
    map: concreteTex.map,
    bumpMap: concreteTex.bumpMap,
    bumpScale: 0.04,
    roughness: 0.85,
    metalness: 0.04,
  });

  const bronze = new THREE.MeshStandardMaterial({
    color: 0x9b7e5c,
    roughness: 0.34,
    metalness: 0.84,
  });

  const frostedGlass = new THREE.MeshPhysicalMaterial({
    color: 0x586675,
    roughness: 0.24,
    metalness: 0.14,
    transparent: true,
    opacity: 0.62,
  });

  const tungstenSlit = new THREE.MeshStandardMaterial({
    color: 0xf4cfa2,
    emissive: 0xe8b882,
    emissiveIntensity: 0.95,
    roughness: 0.5,
    metalness: 0.0,
  });

  const ghostSlit = new THREE.MeshStandardMaterial({
    color: 0xc28a7e,
    emissive: 0xb36a5e,
    emissiveIntensity: 0.62,
    roughness: 0.55,
    metalness: 0.0,
  });

  const ghostBasalt = new THREE.MeshStandardMaterial({
    color: 0x3a3435,
    map: concreteTex.map,
    bumpMap: concreteTex.bumpMap,
    bumpScale: 0.06,
    roughness: 0.88,
    metalness: 0.04,
  });

  const foliage = new THREE.MeshStandardMaterial({
    color: 0x1b241d,
    roughness: 0.92,
    metalness: 0.0,
  });

  const waterMaterial = createPhotorealWaterMaterial();
  const wetPlazaMaterial = createWetPlazaMaterial();
  const distantSkylineMaterial = createDistantMetropolisMaterial();
  const skyDomeMaterial = createVolumetricSkyDomeMaterial();

  // Calm translucent warm stone-silver X-Ray section-cut shader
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
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uTime;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      void main() {
        float fresnel = pow(1.0 - abs(dot(normalize(vNormalW), normalize(vViewDir))), 2.6);
        float floorLine = smoothstep(0.95, 1.0, abs(sin(vWorldPos.y * 0.95)));
        float alpha = clamp(0.06 + fresnel * 0.44 + floorLine * 0.16, 0.04, 0.62);
        vec3 col = mix(uColor * 0.4, uColor * 1.05, fresnel + floorLine * 0.35);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Serene Turrell/Barragán oculus inner light veil (replaces swirling neon vortex)
  const portalMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color("#2a2623") },
      uColorB: { value: new THREE.Color("#e8b882") },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float edgeGlow = exp(-pow((r - 0.94) / 0.08, 2.0));
        float softFill = (1.0 - smoothstep(0.0, 0.96, r)) * 0.04;
        float breathe = 0.88 + 0.12 * sin(uTime * 0.8);
        vec3 col = mix(uColorA, uColorB, edgeGlow * 0.85);
        float alpha = clamp(edgeGlow * 0.32 * breathe + softFill, 0.0, 0.42);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const conduitMaterials: THREE.ShaderMaterial[] = [];
  const billboardMaterials: THREE.ShaderMaterial[] = [];

  return {
    basalt,
    travertine,
    darkSteel,
    brushedTitanium,
    bronze,
    frostedGlass,
    tungstenSlit,
    ghostSlit,
    ghostBasalt,
    foliage,
    xrayShell,
    skyDomeMaterial,
    waterMaterial,
    wetPlazaMaterial,
    distantSkylineMaterial,
    conduitMaterials,
    portalMaterial,
    billboardMaterials,
    dispose: () => {
      basalt.dispose();
      travertine.dispose();
      darkSteel.dispose();
      brushedTitanium.dispose();
      bronze.dispose();
      frostedGlass.dispose();
      tungstenSlit.dispose();
      ghostSlit.dispose();
      ghostBasalt.dispose();
      foliage.dispose();
      concreteTex.map.dispose();
      concreteTex.bumpMap.dispose();
      xrayShell.dispose();
      skyDomeMaterial.dispose();
      waterMaterial.dispose();
      wetPlazaMaterial.dispose();
      distantSkylineMaterial.dispose();
      portalMaterial.dispose();
      for (const m of billboardMaterials) m.dispose();
      for (const m of conduitMaterials) m.dispose();
    },
  };
}

/**
 * Serene Tadao Ando-inspired Waterfront Reflecting Court (`z = 46` to `z = 12`).
 * Monolithic concrete flank walls, crisp travertine colonnade, recessed tungsten soffit slits,
 * and a single brushed-bronze kinetic balance ring on a stepped basalt plinth.
 */
export function buildGatewayVault(
  _textures: ProceduralTexturePack,
  materials: SharedArchitectMaterials,
): { group: THREE.Group; lightCones: THREE.Mesh[]; heroArtifact: THREE.Group } {
  const group = new THREE.Group();
  const lightCones: THREE.Mesh[] = [];

  const colX = 14.5;
  const colZs = [40, 32, 24, 16];
  const colGeo = new THREE.BoxGeometry(1.15, 11.8, 1.15);
  const plinthGeo = new THREE.BoxGeometry(1.85, 0.72, 1.85);

  for (const side of [-1, 1]) {
    // Low honed basalt terrace edge hugging the calm obsidian lagoon
    const terrace = markShadow(
      new THREE.Mesh(
        extrudeVertical(createChamferedRectShape(8.4, 34, 0.25), 0.72, 0.06),
        materials.basalt,
      ),
      false,
      true,
    );
    terrace.position.set(side * (colX + 0.8), 0, 28);
    group.add(terrace);

    // Subtle hairline recessed tungsten edge slot kissing the water plane
    const waterSeam = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 32.8), materials.tungstenSlit);
    waterSeam.position.set(side * (colX - 3.35), 0.34, 28);
    group.add(waterSeam);

    // Outer architectural wing wall anchoring the court
    const flankWall = markShadow(
      new THREE.Mesh(new THREE.BoxGeometry(1.1, 12.2, 32.0), materials.travertine),
    );
    flankWall.position.set(side * (colX + 4.4), 6.1, 28);
    group.add(flankWall);

    // Minimal square concrete colonnade piers (clean rhythmic light & shadow)
    for (const z of colZs) {
      const p = markShadow(new THREE.Mesh(plinthGeo, materials.darkSteel));
      p.position.set(side * colX, 1.08, z);
      group.add(p);

      const pier = markShadow(new THREE.Mesh(colGeo, materials.travertine));
      pier.position.set(side * colX, 7.34, z);
      group.add(pier);
    }

    // Cantilevered concrete canopy slab spanning the colonnade piers
    const canopy = markShadow(
      new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.05, 33.4), materials.basalt),
    );
    canopy.position.set(side * (colX + 1.4), 13.72, 28);
    group.add(canopy);

    // Hairline recessed tungsten ceiling reveal slot
    const soffitSlit = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 31.8), materials.tungstenSlit);
    soffitSlit.position.set(side * (colX - 1.1), 13.18, 28);
    group.add(soffitSlit);
  }

  // Stepped entry threshold bridge framing the opening view
  const stepA = markShadow(
    new THREE.Mesh(
      extrudeVertical(createChamferedRectShape(26.8, 5.2, 0.25), 0.44, 0.05),
      materials.basalt,
    ),
    false,
    true,
  );
  stepA.position.set(0, 0, 44.2);
  group.add(stepA);

  const entrySeam = new THREE.Mesh(new THREE.BoxGeometry(22.4, 0.05, 0.08), materials.tungstenSlit);
  entrySeam.position.set(0, 0.44, 41.6);
  group.add(entrySeam);

  // Serene stepped plinth supporting a single brushed-bronze kinetic balance ring
  const sculptureBase = markShadow(
    new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.75, 2.6), materials.basalt),
  );
  sculptureBase.position.set(-7.6, 0.375, 28.0);
  group.add(sculptureBase);

  const sculpturePedestal = markShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.96, 1.45, 28), materials.travertine),
  );
  sculpturePedestal.position.set(-7.6, 1.48, 28.0);
  group.add(sculpturePedestal);

  const heroArtifact = new THREE.Group();
  heroArtifact.position.set(-7.6, 3.6, 28.0);
  const outerRing = markShadow(
    new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.045, 16, 64), materials.bronze),
  );
  const innerRing = markShadow(
    new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.028, 12, 56), materials.darkSteel),
  );
  innerRing.rotation.x = Math.PI / 3;
  const pivotSphere = markShadow(
    new THREE.Mesh(new THREE.SphereGeometry(0.18, 24, 18), materials.bronze),
  );
  heroArtifact.add(outerRing, innerRing, pivotSphere);
  group.add(heroArtifact);

  return { group, lightCones, heroArtifact };
}

/**
 * Builds 6 distinct sculpted brutalist architectural monolith archetypes:
 * zero repeating window grids, zero neon rings, pure shadow-carved concrete massing,
 * frosted glass gallery slots, and hairline recessed warm tungsten seams.
 */
export function buildCompositeTower(
  config: BuildingConfig,
  textures: ProceduralTexturePack,
  materials: SharedArchitectMaterials,
): TowerRuntimeHandle {
  const root = new THREE.Group();
  root.position.set(config.position[0], 0, config.position[1]);
  root.name = `tower-${config.id}`;

  const isGhost = config.status !== "active";
  const shellMeshes: THREE.Mesh[] = [];
  const accentMeshes: THREE.Mesh[] = [];
  const glassMaterials: THREE.ShaderMaterial[] = [];

  const primaryStone = isGhost ? materials.ghostBasalt : materials.travertine;
  const secondaryStone = isGhost ? materials.ghostBasalt : materials.brushedTitanium;
  const plinthMat = materials.basalt;
  const slitMat = isGhost ? materials.ghostSlit : materials.tungstenSlit;
  const glassMat = materials.frostedGlass;

  const { width: w, depth: d, height: h } = config;

  // Soft contact AO grounding the monolith flush on its basalt terrace
  const contactAO = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 2.0, d * 2.0),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  contactAO.rotation.x = -Math.PI / 2;
  contactAO.position.y = 0.05;
  root.add(contactAO);

  // Universal stepped architectural basalt plinth (grounds every monolith deliberately)
  const plinth = markShadow(
    new THREE.Mesh(
      extrudeVertical(createChamferedRectShape(w * 1.24, d * 1.24, 0.35), 1.05, 0.07),
      plinthMat,
    ),
  );
  root.add(plinth);
  shellMeshes.push(plinth);

  // Hairline recessed perimeter tungsten strips tucked beneath the monolith foot (zero solid glowing slab!)
  const rimThick = 0.06;
  const rimH = 0.07;
  const rimW = w * 1.02;
  const rimD = d * 1.02;
  for (const sz of [-1, 1]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(rimW, rimH, rimThick), slitMat);
    strip.position.set(0, 1.08, sz * (rimD * 0.5));
    root.add(strip);
    accentMeshes.push(strip);
  }
  for (const sx of [-1, 1]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(rimThick, rimH, rimD), slitMat);
    strip.position.set(sx * (rimW * 0.5), 1.08, 0);
    root.add(strip);
    accentMeshes.push(strip);
  }

  const baseY = 1.05;
  const bodyH = h - baseY;

  if (config.archetype === "vault") {
    // 1. PAIRED MONUMENTAL COLONNADE WALLS framing a carved rectangular courtyard
    const wallW = w * 0.28;
    const courtGap = w * 0.42;
    for (const sx of [-1, 1]) {
      const slab = markShadow(
        new THREE.Mesh(
          extrudeVertical(createChamferedRectShape(wallW, d * 0.96, 0.22), bodyH * 0.92, 0.08),
          sx === -1 ? primaryStone : secondaryStone,
        ),
      );
      slab.position.set(sx * (courtGap * 0.5 + wallW * 0.5), baseY, 0);
      root.add(slab);
      shellMeshes.push(slab);
    }

    // Recessed inner frosted glass courtyard volume
    const courtCore = markShadow(
      new THREE.Mesh(new THREE.BoxGeometry(courtGap + 0.1, bodyH * 0.72, d * 0.56), glassMat),
      false,
      true,
    );
    courtCore.position.set(0, baseY + bodyH * 0.36, -d * 0.08);
    root.add(courtCore);
    shellMeshes.push(courtCore);

    // Overhead bridging concrete soffit lintel with recessed warm tungsten slit
    const lintel = markShadow(
      new THREE.Mesh(new THREE.BoxGeometry(w * 1.04, bodyH * 0.14, d * 0.96), plinthMat),
    );
    lintel.position.set(0, baseY + bodyH * 0.92, 0);
    root.add(lintel);
    shellMeshes.push(lintel);

    const soffitSlit = new THREE.Mesh(
      new THREE.BoxGeometry(courtGap * 0.92, 0.14, d * 0.14),
      slitMat,
    );
    soffitSlit.position.set(0, baseY + bodyH * 0.848, d * 0.24);
    root.add(soffitSlit);
    accentMeshes.push(soffitSlit);
  } else if (config.archetype === "cantilever") {
    // 2. SLENDER SHEAR CORE + OFFSET CANTILEVERED GALLERY VOLUMES overhanging the water
    const dir = config.position[0] < 0 ? 1 : -1;

    const core = markShadow(
      new THREE.Mesh(
        extrudeVertical(createChamferedRectShape(w * 0.52, d * 0.62, 0.2), bodyH * 0.94, 0.08),
        primaryStone,
      ),
    );
    core.position.set(-dir * w * 0.16, baseY, -d * 0.08);
    root.add(core);
    shellMeshes.push(core);

    // Lower cantilevered reading gallery beam
    const gallery1 = markShadow(
      new THREE.Mesh(new THREE.BoxGeometry(w * 1.24, bodyH * 0.22, d * 0.82), secondaryStone),
    );
    gallery1.position.set(dir * w * 0.22, baseY + bodyH * 0.36, 0.06 * d);
    root.add(gallery1);
    shellMeshes.push(gallery1);

    const slotGlass1 = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.92, bodyH * 0.09, d * 0.06),
      glassMat,
    );
    slotGlass1.position.set(dir * w * 0.22, baseY + bodyH * 0.36, d * 0.45);
    root.add(slotGlass1);
    shellMeshes.push(slotGlass1);

    // Hairline tungsten seam under lower cantilever soffit
    const seam1 = new THREE.Mesh(new THREE.BoxGeometry(w * 1.12, 0.11, 0.16), slitMat);
    seam1.position.set(dir * w * 0.22, baseY + bodyH * 0.246, d * 0.36);
    root.add(seam1);
    accentMeshes.push(seam1);

    // Upper stepped concrete deck extending perpendicular
    const gallery2 = markShadow(
      new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, bodyH * 0.24, d * 1.18), primaryStone),
    );
    gallery2.position.set(dir * w * 0.04, baseY + bodyH * 0.72, -d * 0.12);
    root.add(gallery2);
    shellMeshes.push(gallery2);

    const seam2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, d * 0.96), slitMat);
    seam2.position.set(dir * w * 0.46, baseY + bodyH * 0.598, -d * 0.12);
    root.add(seam2);
    accentMeshes.push(seam2);
  } else if (config.archetype === "citadel") {
    // 3. SYMMETRICAL STEPPED SANCTUM with fluted travertine buttress blades & warm courtyard atrium
    const tiers = [
      { scale: 1.0, hFrac: 0.42 },
      { scale: 0.78, hFrac: 0.32 },
      { scale: 0.54, hFrac: 0.26 },
    ];
    let curY = baseY;
    for (let i = 0; i < tiers.length; i++) {
      const t = tiers[i]!;
      const segH = bodyH * t.hFrac;
      const tierMesh = markShadow(
        new THREE.Mesh(
          extrudeVertical(createChamferedRectShape(w * t.scale, d * t.scale, 0.28), segH, 0.09),
          i === 1 ? secondaryStone : primaryStone,
        ),
      );
      tierMesh.position.y = curY;
      root.add(tierMesh);
      shellMeshes.push(tierMesh);

      // Subtle recessed warm courtyard perimeter strips wrapping each setback terrace
      const sW = w * t.scale * 0.96;
      const sD = d * t.scale * 0.96;
      for (const sz of [-1, 1]) {
        const edge = new THREE.Mesh(new THREE.BoxGeometry(sW, 0.08, 0.08), slitMat);
        edge.position.set(0, curY + segH - 0.06, sz * sD * 0.5);
        root.add(edge);
        accentMeshes.push(edge);
      }
      for (const sx of [-1, 1]) {
        const edge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, sD), slitMat);
        edge.position.set(sx * sW * 0.5, curY + segH - 0.06, 0);
        root.add(edge);
        accentMeshes.push(edge);
      }

      curY += segH;
    }

    // Four monumental travertine vertical buttress blades framing the lower sanctum
    const finGeo = new THREE.BoxGeometry(0.72, bodyH * 0.68, 1.35);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const blade = markShadow(new THREE.Mesh(finGeo, secondaryStone));
        blade.position.set(sx * w * 0.36, baseY + bodyH * 0.34, sz * d * 0.46);
        root.add(blade);
        shellMeshes.push(blade);
      }
    }

    // Narrow recessed vertical shadow light slit strictly along the lower face (never protruding!)
    const verticalSlotFront = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, bodyH * 0.40, 0.10),
      slitMat,
    );
    verticalSlotFront.position.set(0, baseY + bodyH * 0.21, d * 0.502);
    root.add(verticalSlotFront);
    accentMeshes.push(verticalSlotFront);

    const verticalSlotBack = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, bodyH * 0.40, 0.10),
      slitMat,
    );
    verticalSlotBack.position.set(0, baseY + bodyH * 0.21, -d * 0.502);
    root.add(verticalSlotBack);
    accentMeshes.push(verticalSlotBack);

    // Subtle crowning brushed-bronze architectural oculus rim
    const oculusRim = markShadow(
      new THREE.Mesh(new THREE.TorusGeometry(w * 0.22, 0.14, 14, 48), materials.bronze),
    );
    oculusRim.rotation.x = Math.PI / 2;
    oculusRim.position.y = curY + 0.18;
    root.add(oculusRim);
    shellMeshes.push(oculusRim);
  } else if (config.archetype === "spire") {
    // 4. TAPERED BRUTALIST WEDGE MONOLITH with angled crown slice & vertical shadow reveal slot
    const lowerW = w * 0.86;
    const upperW = w * 0.46;
    const sliceOffset = d * 0.18;

    const mainBlade = markShadow(
      new THREE.Mesh(new THREE.BoxGeometry(lowerW * 0.46, bodyH * 0.96, d * 0.92), primaryStone),
    );
    mainBlade.position.set(-lowerW * 0.26, baseY + bodyH * 0.48, 0);
    root.add(mainBlade);
    shellMeshes.push(mainBlade);

    const mateBlade = markShadow(
      new THREE.Mesh(new THREE.BoxGeometry(lowerW * 0.42, bodyH * 0.86, d * 0.82), secondaryStone),
    );
    mateBlade.position.set(lowerW * 0.27, baseY + bodyH * 0.43, sliceOffset * 0.35);
    root.add(mateBlade);
    shellMeshes.push(mateBlade);

    // Deep vertical shadow reveal slit dividing the paired monolith blades
    const revealSlot = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, bodyH * 0.88, d * 0.18),
      slitMat,
    );
    revealSlot.position.set(0.0, baseY + bodyH * 0.44, d * 0.36);
    root.add(revealSlot);
    accentMeshes.push(revealSlot);

    // Razor-clean angled concrete parapet cap
    const crownCap = markShadow(
      new THREE.Mesh(new THREE.BoxGeometry(upperW * 1.15, bodyH * 0.12, d * 0.65), plinthMat),
    );
    crownCap.position.set(-lowerW * 0.14, baseY + bodyH * 0.96, -d * 0.08);
    crownCap.rotation.z = -0.14;
    root.add(crownCap);
    shellMeshes.push(crownCap);

    // Single slender bronze finial blade
    const finial = markShadow(
      new THREE.Mesh(new THREE.BoxGeometry(0.14, 7.2, 0.42), materials.bronze),
    );
    finial.position.set(-lowerW * 0.26, baseY + bodyH + 3.6, -d * 0.1);
    root.add(finial);
    shellMeshes.push(finial);
  } else if (config.archetype === "ghost") {
    // 5. RAW FRACTURED BRUTALIST MONOLITH with carved notch & muted slate-terracotta seam
    const lowerBlock = markShadow(
      new THREE.Mesh(new THREE.BoxGeometry(w * 0.98, bodyH * 0.56, d * 0.94), materials.ghostBasalt),
    );
    lowerBlock.position.set(0, baseY + bodyH * 0.28, 0);
    root.add(lowerBlock);
    shellMeshes.push(lowerBlock);

    // Shifted upper concrete block leaving an empty stepped shelf
    const upperBlock = markShadow(
      new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, bodyH * 0.42, d * 0.78), primaryStone),
    );
    upperBlock.position.set(-w * 0.18, baseY + bodyH * 0.76, -d * 0.06);
    root.add(upperBlock);
    shellMeshes.push(upperBlock);

    // Heavy horizontal cantilevered roof beam
    const roofBeam = markShadow(
      new THREE.Mesh(new THREE.BoxGeometry(w * 1.16, 1.35, d * 0.42), materials.darkSteel),
    );
    roofBeam.position.set(w * 0.08, baseY + bodyH * 0.96, d * 0.16);
    root.add(roofBeam);
    shellMeshes.push(roofBeam);

    // Structural vertical steel pier anchoring the overhang
    const cornerPier = markShadow(
      new THREE.Mesh(new THREE.BoxGeometry(0.95, bodyH * 0.95, 0.95), materials.darkSteel),
    );
    cornerPier.position.set(w * 0.52, baseY + bodyH * 0.48, d * 0.16);
    root.add(cornerPier);
    shellMeshes.push(cornerPier);

    // Subtle muted terracotta recess slit along the carved shadow notch
    const ghostSeam = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 0.14, 0.18), slitMat);
    ghostSeam.position.set(0, baseY + bodyH * 0.565, d * 0.44);
    root.add(ghostSeam);
    accentMeshes.push(ghostSeam);
  } else {
    // 6. ASYMMETRICAL STACKED TRAVERTINE SLABS (`monolith`) around an L-shaped terrace court
    const tierA = markShadow(
      new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, bodyH * 0.46, d * 0.92), primaryStone),
    );
    tierA.position.set(0, baseY + bodyH * 0.23, 0);
    root.add(tierA);
    shellMeshes.push(tierA);

    const tierB = markShadow(
      new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, bodyH * 0.34, d * 0.82), secondaryStone),
    );
    tierB.position.set(w * 0.12, baseY + bodyH * 0.63, -d * 0.06);
    root.add(tierB);
    shellMeshes.push(tierB);

    const tierC = markShadow(
      new THREE.Mesh(new THREE.BoxGeometry(w * 0.48, bodyH * 0.22, d * 0.58), plinthMat),
    );
    tierC.position.set(-w * 0.16, baseY + bodyH * 0.9, d * 0.08);
    root.add(tierC);
    shellMeshes.push(tierC);

    // Frosted glass reading bay tucked into the L-terrace recess
    const readingBay = markShadow(
      new THREE.Mesh(new THREE.BoxGeometry(w * 0.44, bodyH * 0.24, d * 0.36), glassMat),
      false,
      true,
    );
    readingBay.position.set(-w * 0.24, baseY + bodyH * 0.58, d * 0.24);
    root.add(readingBay);
    shellMeshes.push(readingBay);

    // Hairline tungsten step reveal
    const stepSeam = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.1, 0.14), slitMat);
    stepSeam.position.set(w * 0.12, baseY + bodyH * 0.465, d * 0.36);
    root.add(stepSeam);
    accentMeshes.push(stepSeam);
  }

  // Quiet internal structural mass shown only in X-Ray mode
  const coreMesh = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.34, h * 0.72, d * 0.34),
    new THREE.MeshStandardMaterial({
      color: isGhost ? 0xb36a5e : 0xe8b882,
      emissive: isGhost ? 0xb36a5e : 0xe8b882,
      emissiveIntensity: 0.45,
      roughness: 0.65,
      metalness: 0.2,
    }),
  );
  coreMesh.position.y = h * 0.42;
  coreMesh.visible = false;
  root.add(coreMesh);

  // Invisible small crown marker (satisfies handle contract without adding glowing spheres)
  const beaconMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.01, 0.01, 0.01),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  beaconMesh.position.y = h;
  root.add(beaconMesh);

  // Invisible raycast proxy box
  const proxyMesh = new THREE.Mesh(
    new THREE.BoxGeometry(w * 1.24, h * 1.06, d * 1.24),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  proxyMesh.position.y = h * 0.52;
  proxyMesh.userData = { buildingId: config.id };
  root.add(proxyMesh);

  return {
    config,
    root,
    shellMeshes,
    glassMaterials,
    accentMeshes,
    coreMesh,
    beaconMesh,
    proxyMesh,
    baseEmissive: isGhost ? 0.35 : 0.78,
    currentScaleY: 1,
    spinVelocity: 0,
  };
}

/**
 * Minimal architectural waterfront bollards and calm matte-dark moored flatboats.
 */
export function buildWaterfrontStreetscape(
  materials: SharedArchitectMaterials,
): THREE.Group {
  const group = new THREE.Group();
  const bollardGeo = new THREE.BoxGeometry(0.22, 0.92, 0.22);
  const slitGeo = new THREE.BoxGeometry(0.24, 0.04, 0.24);

  const placements: Array<[number, number]> = [
    [-11, -8],
    [-11, -24],
    [10, -14],
    [10, -34],
    [-6, -54],
    [8, -68],
    [-22, -88],
    [14, -98],
    [-16, -124],
    [12, -130],
  ];

  for (const [x, z] of placements) {
    const bollard = markShadow(new THREE.Mesh(bollardGeo, materials.basalt));
    bollard.position.set(x, 0.46, z);
    group.add(bollard);

    const lightSlot = new THREE.Mesh(slitGeo, materials.tungstenSlit);
    lightSlot.position.set(x, 0.74, z);
    group.add(lightSlot);
  }

  // Minimal matte-dark architectural flatboats resting calmly on the obsidian water
  const boatSpecs: Array<{ x: number; z: number; rotY: number }> = [
    { x: -6.2, z: -15, rotY: 0.14 },
    { x: 5.8, z: -38, rotY: -0.22 },
    { x: -2.4, z: -76, rotY: 0.35 },
  ];
  const hullGeo = new THREE.BoxGeometry(1.75, 0.34, 5.2);
  const cabinGeo = new THREE.BoxGeometry(1.18, 0.42, 2.4);

  for (const bs of boatSpecs) {
    const boat = new THREE.Group();
    boat.position.set(bs.x, -0.02, bs.z);
    boat.rotation.y = bs.rotY;

    const hull = markShadow(new THREE.Mesh(hullGeo, materials.basalt));
    hull.position.y = 0.08;
    boat.add(hull);

    const cabin = markShadow(new THREE.Mesh(cabinGeo, materials.darkSteel));
    cabin.position.set(0, 0.44, 0.25);
    boat.add(cabin);

    group.add(boat);
  }

  return group;
}

/**
 * Slender cast-concrete curved observation bridge resting on tapered basalt piers
 * with a whisper-thin recessed warm tungsten underside seam.
 */
export function buildCurvedViaduct(
  materials: SharedArchitectMaterials,
): { group: THREE.Group; curve: THREE.CatmullRomCurve3 } {
  const group = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-42, 6.8, 6),
    new THREE.Vector3(-4, 7.2, -26),
    new THREE.Vector3(16, 7.8, -62),
    new THREE.Vector3(-12, 8.2, -104),
    new THREE.Vector3(12, 7.8, -148),
    new THREE.Vector3(-6, 7.2, -198),
    new THREE.Vector3(28, 6.8, -238),
  ]);

  const deckShape = new THREE.Shape();
  deckShape.moveTo(-2.1, -0.42);
  deckShape.lineTo(2.1, -0.42);
  deckShape.lineTo(2.35, 0.24);
  deckShape.lineTo(-2.35, 0.24);
  deckShape.closePath();

  const extrudeGeo = new THREE.ExtrudeGeometry(deckShape, {
    steps: 96,
    bevelEnabled: false,
    extrudePath: curve,
  });
  const deckMesh = markShadow(new THREE.Mesh(extrudeGeo, materials.travertine));
  group.add(deckMesh);

  // Thin recessed warm tungsten underside reveal seam
  const underSeam = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 84, 0.055, 6, false),
    materials.tungstenSlit,
  );
  underSeam.position.y = -0.48;
  group.add(underSeam);

  // Tapered honed basalt piers
  const pierGeo = new THREE.CylinderGeometry(0.46, 0.84, 8.2, 16);
  for (let i = 1; i <= 11; i++) {
    const pt = curve.getPoint(i / 12);
    const pier = markShadow(new THREE.Mesh(pierGeo, materials.basalt));
    pier.position.set(pt.x, pt.y * 0.5, pt.z);
    group.add(pier);
  }

  return { group, curve };
}

/**
 * Slender cast-concrete skybridge with frosted glass balustrades and bronze handrail.
 */
export function buildSkybridgeBetween(
  from: BuildingConfig,
  to: BuildingConfig,
  elevation: number,
  _accentHex: string,
  materials: SharedArchitectMaterials,
): THREE.Group {
  const p1 = new THREE.Vector3(from.position[0], elevation, from.position[1]);
  const p2 = new THREE.Vector3(to.position[0], elevation, to.position[1]);
  const mid = p1.clone().lerp(p2, 0.5);
  const span = p1.distanceTo(p2);

  const group = new THREE.Group();
  group.position.copy(mid);
  group.lookAt(p2);

  const deck = markShadow(new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, span), materials.travertine));
  group.add(deck);

  for (const sx of [-0.98, 0.98]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.12, span), materials.frostedGlass);
    wall.position.set(sx, 0.78, 0);
    group.add(wall);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, span), materials.bronze);
    rail.position.set(sx, 1.36, 0);
    group.add(rail);
  }

  const underSlit = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.04, span - 1.5),
    materials.tungstenSlit,
  );
  underSlit.position.set(0, -0.23, 0);
  group.add(underSlit);

  return group;
}

/**
 * Whisper-subtle matte bronze architectural tension curve linking related monoliths.
 */
export function buildDependencyConduit(
  from: BuildingConfig,
  to: BuildingConfig,
  materials: SharedArchitectMaterials,
): THREE.Mesh {
  const start = new THREE.Vector3(from.position[0], Math.min(from.height * 0.62, 24), from.position[1]);
  const end = new THREE.Vector3(to.position[0], Math.min(to.height * 0.62, 24), to.position[1]);
  const mid = start.clone().lerp(end, 0.5);
  mid.y += 5.0 + start.distanceTo(end) * 0.08;

  const curve = new THREE.CatmullRomCurve3([start, mid, end]);
  const geo = new THREE.TubeGeometry(curve, 24, 0.032, 6, false);

  const isGhostLink = from.status !== "active" || to.status !== "active";
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(isGhostLink ? "#8f5d54" : "#8d7252") },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float pulse = 0.22 + 0.14 * sin(vUv.x * 18.0 - uTime * 0.9);
        gl_FragColor = vec4(uColor, pulse);
      }
    `,
    transparent: true,
    depthWrite: false,
  });

  materials.conduitMaterials.push(mat);
  return new THREE.Mesh(geo, mat);
}

/**
 * Serene architectural concrete oculus frame marking the threshold into Ghost Basin.
 */
export function buildDistrictPortal(
  position: readonly [number, number, number],
  rotationY: number,
  materials: SharedArchitectMaterials,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(position[0], position[1], position[2]);
  group.rotation.y = rotationY;

  const ring = markShadow(
    new THREE.Mesh(new THREE.TorusGeometry(11.4, 1.05, 18, 64), materials.travertine),
  );
  ring.position.y = 12.2;
  group.add(ring);

  const innerSeam = new THREE.Mesh(
    new THREE.TorusGeometry(10.35, 0.08, 10, 64),
    materials.tungstenSlit,
  );
  innerSeam.position.y = 12.2;
  group.add(innerSeam);

  for (const side of [-1, 1]) {
    const pylon = markShadow(
      new THREE.Mesh(
        extrudeVertical(createChamferedRectShape(2.4, 3.2, 0.25), 12.6, 0.08),
        materials.basalt,
      ),
    );
    pylon.position.set(side * 11.4, 0, 0);
    group.add(pylon);
  }

  const veil = new THREE.Mesh(new THREE.PlaneGeometry(20.4, 20.4), materials.portalMaterial);
  veil.position.y = 12.2;
  group.add(veil);

  return group;
}

/**
 * Clean matte background monolith slabs encircling the horizon, fading smoothly into fog.
 * Zero red aviation beacons, zero window dot grids.
 */
export function buildDistantSkyline(materials: SharedArchitectMaterials): THREE.Group {
  const group = new THREE.Group();
  const count = 96;
  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0);
  const mesh = new THREE.InstancedMesh(geo, materials.distantSkylineMaterial, count);

  const dummy = new THREE.Object3D();
  let seed = 918273;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.06;
    const ring = i % 2 === 0 ? 118 + rand() * 44 : 165 + rand() * 68;
    let x = Math.cos(angle) * ring;
    let z = -102 + Math.sin(angle) * (ring * 1.32);

    if (z > 8 && Math.abs(x) < 72) {
      x = x < 0 ? -78 - rand() * 45 : 78 + rand() * 45;
    }

    const w = 10 + rand() * 14;
    const d = 10 + rand() * 14;
    const h = 16 + rand() * 58;
    dummy.position.set(x, 0, z);
    dummy.scale.set(w, h, d);
    dummy.rotation.set(0, rand() * 0.4, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }

  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;

  group.add(mesh);
  return group;
}
