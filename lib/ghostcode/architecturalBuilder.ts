import * as THREE from "three";

import type { BuildingConfig } from "@/config/ghostcode.config";
import type { ProceduralTexturePack } from "./proceduralTextures";
import {
  createDistantMetropolisMaterial,
  createInteriorParallaxGlassMaterial,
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
  basalt: THREE.MeshPhysicalMaterial;
  travertine: THREE.MeshPhysicalMaterial;
  darkSteel: THREE.MeshPhysicalMaterial;
  brushedTitanium: THREE.MeshPhysicalMaterial;
  bronze: THREE.MeshPhysicalMaterial;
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

/** Creates a chamfered architectural footprint Shape (eliminates sharp 90° box look). */
function createChamferedRectShape(w: number, d: number, chamfer: number): THREE.Shape {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const c = Math.min(chamfer, hw * 0.45, hd * 0.45);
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

/** Creates a softly rounded-corner elliptical/squircle architectural floorplate Shape. */
function createRoundedRectShape(w: number, d: number, r: number): THREE.Shape {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const cr = Math.min(r, hw * 0.48, hd * 0.48);
  const s = new THREE.Shape();
  s.moveTo(-hw + cr, -hd);
  s.lineTo(hw - cr, -hd);
  s.quadraticCurveTo(hw, -hd, hw, -hd + cr);
  s.lineTo(hw, hd - cr);
  s.quadraticCurveTo(hw, hd, hw - cr, hd);
  s.lineTo(-hw + cr, hd);
  s.quadraticCurveTo(-hw, hd, -hw, hd - cr);
  s.lineTo(-hw, -hd + cr);
  s.quadraticCurveTo(-hw, -hd, -hw + cr, -hd);
  return s;
}

/** Creates a sculpted 3-wing aerodynamic Burj-style Y-plan Shape. */
function createTriWingShape(radius: number): THREE.Shape {
  const s = new THREE.Shape();
  const wings = 3;
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i < wings; i++) {
    const baseAngle = (i / wings) * Math.PI * 2 - Math.PI / 2;
    const tipR = radius;
    const shoulderR = radius * 0.52;
    const aLeft = baseAngle - 0.34;
    const aRight = baseAngle + 0.34;
    const aValley = baseAngle + Math.PI / 3;
    pts.push(
      new THREE.Vector2(Math.cos(aLeft) * shoulderR, Math.sin(aLeft) * shoulderR),
      new THREE.Vector2(Math.cos(baseAngle) * tipR, Math.sin(baseAngle) * tipR),
      new THREE.Vector2(Math.cos(aRight) * shoulderR, Math.sin(aRight) * shoulderR),
      new THREE.Vector2(Math.cos(aValley) * (radius * 0.46), Math.sin(aValley) * (radius * 0.46)),
    );
  }
  s.moveTo(pts[0]!.x, pts[0]!.y);
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1]!;
    const curr = pts[i]!;
    const midX = (prev.x + curr.x) * 0.5;
    const midY = (prev.y + curr.y) * 0.5;
    s.quadraticCurveTo(prev.x, prev.y, midX, midY);
  }
  s.closePath();
  return s;
}

/** Extrudes a 2D plan shape vertically along +Y (rooted cleanly at y = 0). */
function extrudeVertical(
  shape: THREE.Shape,
  height: number,
  bevelSize = 0.14,
  curveSegments = 10,
): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.2, height - bevelSize * 2),
    bevelEnabled: bevelSize > 0.01,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
    curveSegments,
  });
  // ExtrudeGeometry extrudes along +Z; rotate -90 deg around X so it rises along +Y
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevelSize, 0);
  geo.computeVertexNormals();
  return geo;
}

export function createSharedMaterials(
  textures: ProceduralTexturePack,
): SharedArchitectMaterials {
  const basalt = new THREE.MeshPhysicalMaterial({
    color: 0x4d5561,
    map: textures.stoneAlbedo,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.62,
    metalness: 0.22,
    clearcoat: 0.12,
    clearcoatRoughness: 0.48,
  });

  const travertine = new THREE.MeshPhysicalMaterial({
    color: 0x8c8276,
    map: textures.stoneAlbedo,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.64,
    metalness: 0.06,
    clearcoat: 0.06,
    clearcoatRoughness: 0.54,
  });

  const darkSteel = new THREE.MeshPhysicalMaterial({
    color: 0x11151d,
    normalMap: textures.brushedMetalNormal,
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughness: 0.28,
    metalness: 0.9,
    clearcoat: 0.32,
    clearcoatRoughness: 0.24,
  });

  const brushedTitanium = new THREE.MeshPhysicalMaterial({
    color: 0x495360,
    normalMap: textures.brushedMetalNormal,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughness: 0.26,
    metalness: 0.92,
    clearcoat: 0.38,
    clearcoatRoughness: 0.22,
  });

  const bronze = new THREE.MeshPhysicalMaterial({
    color: 0x9e7642,
    normalMap: textures.brushedMetalNormal,
    normalScale: new THREE.Vector2(0.38, 0.38),
    roughness: 0.24,
    metalness: 0.95,
    clearcoat: 0.45,
    clearcoatRoughness: 0.2,
  });

  const ghostBasalt = new THREE.MeshStandardMaterial({
    color: 0x1c1216,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.88,
    metalness: 0.14,
  });

  const foliage = new THREE.MeshStandardMaterial({
    color: 0x132018,
    roughness: 0.88,
    metalness: 0.04,
  });

  const waterMaterial = createPhotorealWaterMaterial();
  const wetPlazaMaterial = createWetPlazaMaterial();
  const distantSkylineMaterial = createDistantMetropolisMaterial();
  const skyDomeMaterial = createVolumetricSkyDomeMaterial();

  // Fresnel X-Ray translucent architectural glass shell
  const xrayShell = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color("#4cc9f0") },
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
        float fresnel = pow(1.0 - abs(dot(normalize(vNormalW), normalize(vViewDir))), 2.2);
        float floorLine = smoothstep(0.93, 1.0, abs(sin(vWorldPos.y * 1.35)));
        float scan = 0.07 * sin(vWorldPos.y * 0.4 - uTime * 2.2);
        float alpha = clamp(0.1 + fresnel * 0.62 + floorLine * 0.24 + scan, 0.06, 0.82);
        vec3 col = mix(uColor * 0.45, uColor * 1.4, fresnel + floorLine * 0.45);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Swirling District Portal shader
  const portalMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color("#4cc9f0") },
      uColorB: { value: new THREE.Color("#d9a45b") },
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
        float angle = atan(p.y, p.x);
        float swirl = sin(angle * 6.0 - uTime * 2.4 + r * 7.5) * 0.5 + 0.5;
        float ring = exp(-pow((r - 0.86) / 0.11, 2.0));
        float innerVeil = (1.0 - smoothstep(0.0, 0.92, r)) * 0.16 * (0.5 + 0.5 * swirl);
        vec3 col = mix(uColorA, uColorB, swirl * 0.65 + 0.2);
        float alpha = clamp(ring * (0.58 + 0.28 * swirl) + innerVeil, 0.0, 0.78);
        if (r > 1.0) discard;
        gl_FragColor = vec4(col * (0.72 + ring * 0.65), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const billboardMaterials = textures.billboards.map(
    (tex, idx) =>
      new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: tex },
          uTime: { value: 0 },
          uSeed: { value: idx * 1.7 + 0.4 },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform sampler2D uMap;
          uniform float uTime;
          uniform float uSeed;
          varying vec2 vUv;
          void main() {
            vec4 tex = texture2D(uMap, vUv);
            float scanline = 0.88 + 0.12 * sin(vUv.y * 120.0 + uTime * 4.0);
            float flicker = 0.95 + 0.05 * sin(uTime * 9.0 + uSeed * 7.0);
            gl_FragColor = vec4(tex.rgb * scanline * flicker * 0.78, tex.a * 0.72);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
  );

  const conduitMaterials: THREE.ShaderMaterial[] = [];

  return {
    basalt,
    travertine,
    darkSteel,
    brushedTitanium,
    bronze,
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
      ghostBasalt.dispose();
      foliage.dispose();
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
 * Helper: adds a realistic architectural rooftop mechanical plant (HVAC louvers, cooling fans,
 * cylindrical chiller tanks, and helipad perimeter beacon ring) so no tower has a bare block top.
 */
function addRooftopMechanicalPlant(
  root: THREE.Group,
  y: number,
  radius: number,
  materials: SharedArchitectMaterials,
  accentMat: THREE.Material,
  shellMeshes: THREE.Mesh[],
) {
  // Architectural parapet louver screen enclosing rooftop chillers
  const hvacBox = new THREE.Mesh(
    extrudeVertical(createChamferedRectShape(radius * 0.95, radius * 0.72, 0.35), 1.65, 0.08),
    materials.darkSteel,
  );
  hvacBox.position.set(-radius * 0.18, y, 0);
  root.add(hvacBox);
  shellMeshes.push(hvacBox);

  // Twin circular rooftop chiller fan housings
  const fanGeo = new THREE.CylinderGeometry(radius * 0.16, radius * 0.18, 0.65, 16);
  for (const dz of [-radius * 0.18, radius * 0.18]) {
    const fan = new THREE.Mesh(fanGeo, materials.brushedTitanium);
    fan.position.set(radius * 0.32, y + 0.32, dz);
    root.add(fan);
    shellMeshes.push(fan);
  }

  // Helipad perimeter bronze halo ring
  const heliRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.42, 0.07, 10, 32),
    accentMat,
  );
  heliRing.rotation.x = Math.PI / 2;
  heliRing.position.set(-radius * 0.18, y + 1.72, 0);
  root.add(heliRing);
}

/**
 * Helper: adds stylized architectural cypress trees inside stone planters.
 */
function addArchitecturalTree(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  materials: SharedArchitectMaterials,
) {
  // Sculpted bronze planter rim collar
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.04, 8, 24),
    materials.bronze,
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.set(x, y + 0.04, z);
  parent.add(collar);

  // Slender architectural multi-stem trunk
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.11, 1.35, 10),
    materials.ghostBasalt,
  );
  trunk.position.set(x, y + 0.68, z);
  parent.add(trunk);

  // Refined organic clustered botanical canopy (replaces toy-like cone silhouettes)
  const clusters: Array<[number, number, number, number]> = [
    [0.0, 1.75, 0.0, 0.68],
    [-0.42, 1.58, 0.24, 0.46],
    [0.44, 1.62, -0.22, 0.48],
    [0.18, 2.15, 0.26, 0.42],
    [-0.22, 2.08, -0.28, 0.44],
  ];
  for (const [ox, oy, oz, r] of clusters) {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 2), materials.foliage);
    puff.scale.set(1.15, 0.72, 1.15);
    puff.position.set(x + ox, y + oy, z + oz);
    parent.add(puff);
  }
}

/**
 * Builds the open-air luxury Waterfront Architectural Pavilion (z = 46 down to z = 12)
 * with fluted travertine columns, rippled Fresnel reflecting lagoon, architectural cypress trees,
 * warm stone benches, curved bronze streetlights, and off-axis sculptural astrolabe.
 */
export function buildGatewayVault(
  textures: ProceduralTexturePack,
  materials: SharedArchitectMaterials,
): { group: THREE.Group; lightCones: THREE.Mesh[]; heroArtifact: THREE.Group } {
  const group = new THREE.Group();
  const lightCones: THREE.Mesh[] = [];

  // Fluted Doric/modernist travertine column shaft
  const shaftGeo = (() => {
    const segs = 40;
    const flutes = 16;
    const height = 11.4;
    const baseR = 0.66;
    const pos: number[] = [];
    const idx: number[] = [];
    const rows = 5;
    for (let j = 0; j <= rows; j++) {
      const v = j / rows;
      const y = v * height;
      const taper = 1 - 0.14 * v;
      for (let i = 0; i < segs; i++) {
        const th = (i / segs) * Math.PI * 2;
        const r = baseR * taper * (1 - 0.075 * Math.pow(0.5 - 0.5 * Math.cos(th * flutes), 0.8));
        pos.push(Math.cos(th) * r, y, Math.sin(th) * r);
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < segs; i++) {
        const a = j * segs + i;
        const b = j * segs + ((i + 1) % segs);
        const c = a + segs;
        const d = b + segs;
        idx.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  })();

  const plinthGeo = extrudeVertical(createChamferedRectShape(2.3, 2.3, 0.25), 1.3, 0.08);
  const capitalGeo = new THREE.CylinderGeometry(1.14, 0.58, 0.95, 20);
  const abacusGeo = extrudeVertical(createChamferedRectShape(2.4, 2.4, 0.2), 0.3, 0.05);

  const colZs = [40, 32, 24, 16];
  const colX = 14.8;

  const coneMat = new THREE.MeshBasicMaterial({
    map: textures.lightBeam,
    color: 0xd9b07a,
    transparent: true,
    opacity: 0.048,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const coneGeo = new THREE.PlaneGeometry(5.2, 12.2);
  const stripGlowMat = new THREE.MeshBasicMaterial({ color: 0xa6855a });

  for (const side of [-1, 1]) {
    // Beveled travertine promenade terrace flanking the reflecting basin
    const terrace = new THREE.Mesh(
      extrudeVertical(createChamferedRectShape(7.8, 35, 0.6), 0.72, 0.08),
      materials.travertine,
    );
    terrace.position.set(side * (colX + 0.6), 0, 28);
    terrace.receiveShadow = true;
    group.add(terrace);

    // Submerged warm LED edge light kissing the water
    const waterEdgeLight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 34), stripGlowMat);
    waterEdgeLight.position.set(side * (colX - 3.35), 0.22, 28);
    group.add(waterEdgeLight);

    for (const z of colZs) {
      const col = new THREE.Group();
      col.position.set(side * colX, 0.72, z);

      const plinth = new THREE.Mesh(plinthGeo, materials.basalt);
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      col.add(plinth);

      const shaft = new THREE.Mesh(shaftGeo, materials.travertine);
      shaft.position.y = 1.3;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      col.add(shaft);

      const cap = new THREE.Mesh(capitalGeo, materials.bronze);
      cap.position.y = 13.15;
      col.add(cap);

      const abacus = new THREE.Mesh(abacusGeo, materials.darkSteel);
      abacus.position.y = 13.64;
      col.add(abacus);

      group.add(col);

      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(side * (colX - 2.3), 7.5, z);
      group.add(cone);
      lightCones.push(cone);
    }

    // Luxury architectural bronze & frosted-glass lantern plinths along the colonnade bays
    const lanternGlassMat = new THREE.MeshBasicMaterial({ color: 0xc49c66 });
    const balustradeGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x8eb8d8,
      roughness: 0.08,
      metalness: 0.15,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    for (const tz of [36, 20]) {
      const pedestal = new THREE.Mesh(
        extrudeVertical(createChamferedRectShape(1.45, 1.45, 0.2), 1.15, 0.06),
        materials.basalt,
      );
      pedestal.position.set(side * (colX - 2.15), 0.72, tz);
      group.add(pedestal);

      // Sleek architectural bronze lantern housing with warm recessed diffuser core
      const lanternCore = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.75, 16),
        lanternGlassMat,
      );
      lanternCore.position.set(side * (colX - 2.15), 2.25, tz);
      group.add(lanternCore);

      const lanternCap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.42, 0.12, 16),
        materials.bronze,
      );
      lanternCap.position.set(side * (colX - 2.15), 2.68, tz);
      group.add(lanternCap);

      for (let st = 0; st < 4; st++) {
        const ang = (st / 4) * Math.PI * 2 + Math.PI / 4;
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.85, 0.045), materials.bronze);
        strut.position.set(
          side * (colX - 2.15) + Math.cos(ang) * 0.34,
          2.26,
          tz + Math.sin(ang) * 0.34,
        );
        group.add(strut);
      }
    }

    // Architectural glass waterfront balustrade & bronze handrail along pavilion edge
    const glassRail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.05, 31.5), balustradeGlassMat);
    glassRail.position.set(side * (colX - 3.35), 1.25, 28);
    group.add(glassRail);
    const bronzeRail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 31.6), materials.bronze);
    bronzeRail.position.set(side * (colX - 3.35), 1.8, 28);
    group.add(bronzeRail);

    // Cantilevered coffered canopy entablature
    const entablature = new THREE.Mesh(
      extrudeVertical(createChamferedRectShape(4.6, 33, 0.4), 1.35, 0.1),
      materials.basalt,
    );
    entablature.position.set(side * colX, 14.62, 28);
    group.add(entablature);

    const bronzeReveal = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 32), materials.bronze);
    bronzeReveal.position.set(side * (colX - 2.32), 14.72, 28);
    group.add(bronzeReveal);
  }

  // Stepped travertine observation deck & recessed warm stair-riser strip overlooking the lagoon
  const bridge = new THREE.Mesh(
    extrudeVertical(createChamferedRectShape(27, 4.8, 0.5), 0.55, 0.08),
    materials.travertine,
  );
  bridge.position.set(0, 0, 44.0);
  bridge.receiveShadow = true;
  group.add(bridge);

  const deckStepLight = new THREE.Mesh(
    new THREE.BoxGeometry(24, 0.06, 0.1),
    new THREE.MeshBasicMaterial({ color: 0xa68356 }),
  );
  deckStepLight.position.set(0, 0.52, 41.58);
  group.add(deckStepLight);

  // Off-axis sculptural bronze kinetic astrolabe perched on a fluted basalt plinth
  const plinthStand = new THREE.Mesh(
    new THREE.CylinderGeometry(1.35, 1.68, 1.65, 24),
    materials.basalt,
  );
  plinthStand.position.set(-7.6, 0.82, 28.0);
  group.add(plinthStand);

  const plinthRing = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.04, 12, 36), materials.bronze);
  plinthRing.rotation.x = Math.PI / 2;
  plinthRing.position.set(-7.6, 1.66, 28.0);
  group.add(plinthRing);

  const heroArtifact = new THREE.Group();
  heroArtifact.position.set(-7.6, 3.65, 28.0);
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.036, 16, 56), materials.bronze);
  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.028, 14, 48), materials.darkSteel);
  innerRing.rotation.x = Math.PI / 3;
  const meridianRing = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.022, 12, 48), materials.bronze);
  meridianRing.rotation.y = Math.PI / 2;
  const coreDiamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.24, 0),
    new THREE.MeshStandardMaterial({
      color: 0xdcc296,
      emissive: 0xc99652,
      emissiveIntensity: 0.95,
      roughness: 0.18,
      metalness: 0.9,
    }),
  );
  heroArtifact.add(outerRing, innerRing, meridianRing, coreDiamond);
  group.add(heroArtifact);

  return { group, lightCones, heroArtifact };
}

/**
 * Builds 6 genuinely distinct, sculpted non-box hyper-realistic architectural landmarks
 * using beveled ExtrudeGeometry, twisted parametric diagrids, 3D helical tubes,
 * physical brise-soleil floor ledges, real rooftop chillers, and 3D Interior Parallax Glass.
 */
export function buildCompositeTower(
  config: BuildingConfig,
  _textures: ProceduralTexturePack,
  materials: SharedArchitectMaterials,
): TowerRuntimeHandle {
  const root = new THREE.Group();
  root.position.set(config.position[0], 0, config.position[1]);
  root.name = `tower-${config.id}`;

  const isGhost = config.status !== "active";
  const accentColor = new THREE.Color(config.accentColor);
  const shellMeshes: THREE.Mesh[] = [];
  const accentMeshes: THREE.Mesh[] = [];
  const glassMaterials: THREE.ShaderMaterial[] = [];

  // Deterministic seed per building
  let seed = 0;
  for (let i = 0; i < config.id.length; i++) seed += config.id.charCodeAt(i) * (i + 7);

  const glassMat = createInteriorParallaxGlassMaterial({
    accentHex: config.accentColor,
    isGhost,
    seed: (seed % 997) * 0.137,
    // True supertall skyscraper bay scale (12–18 gleaming bays across, 35–65 tight stories!)
    floorHeight: config.archetype === "citadel" ? 1.06 : 0.98,
    bayWidth: 1.04,
    towerHeight: config.height,
  });
  glassMaterials.push(glassMat);

  const structuralMat = isGhost ? materials.ghostBasalt : materials.basalt;
  const trimMat =
    config.archetype === "citadel" || config.archetype === "vault" || config.archetype === "spire"
      ? materials.bronze
      : materials.brushedTitanium;
  const accentGlowMat = new THREE.MeshBasicMaterial({
    color: accentColor.clone().multiplyScalar(0.56),
  });
  const warmLobbyMat = new THREE.MeshBasicMaterial({
    color: isGhost ? 0x42151d : 0xa8865a,
  });

  const { width: w, depth: d, height: h } = config;

  // Soft radial Contact AO Shadow grounding every tower base flush on the wet granite plaza
  const contactAO = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 2.15, d * 2.15),
    new THREE.MeshBasicMaterial({
      map: _textures.contactShadow,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  contactAO.rotation.x = -Math.PI / 2;
  contactAO.position.y = 0.06;
  root.add(contactAO);

  // Shared sculpted stepped travertine plinth & recessed double-height illuminated lobby
  const podiumH = Math.min(5.0, h * 0.12);
  const plinthShape = createChamferedRectShape(w * 1.24, d * 1.24, 1.3);
  const plinth = new THREE.Mesh(extrudeVertical(plinthShape, 0.85, 0.09), structuralMat);
  plinth.receiveShadow = true;
  root.add(plinth);
  shellMeshes.push(plinth);

  const lobbyShape = createChamferedRectShape(w * 0.98, d * 0.98, 1.0);
  const lobby = new THREE.Mesh(extrudeVertical(lobbyShape, podiumH, 0.08), glassMat);
  lobby.position.y = 0.85;
  root.add(lobby);
  shellMeshes.push(lobby);

  // Warm recessed architectural lobby cove light strip under the marquee canopy
  const lobbyGlowBand = new THREE.Mesh(
    extrudeVertical(createChamferedRectShape(w * 1.04, d * 1.04, 1.05), 0.14, 0.02),
    warmLobbyMat,
  );
  lobbyGlowBand.position.y = 0.85 + podiumH - 0.18;
  root.add(lobbyGlowBand);
  accentMeshes.push(lobbyGlowBand);

  // Cantilevered steel-and-glass entrance marquee canopy facing the bay
  const marqueeDir = config.position[0] < 0 ? 1 : -1;
  const marquee = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.16, d * 0.42),
    trimMat,
  );
  marquee.position.set(marqueeDir * (w * 0.56 + 0.9), 0.85 + podiumH * 0.66, 0);
  root.add(marquee);
  shellMeshes.push(marquee);

  // Sculpted podium colonnade columns around perimeter
  const podColGeo = new THREE.CylinderGeometry(0.2, 0.25, podiumH, 12);
  for (const sx of [-1, 0, 1]) {
    for (const sz of [-1, 1]) {
      const pc = new THREE.Mesh(podColGeo, materials.travertine);
      pc.position.set(sx * w * 0.5, 0.85 + podiumH * 0.5, sz * d * 0.5);
      root.add(pc);
      shellMeshes.push(pc);
    }
  }

  // Projecting beveled podium cornice canopy
  const canopy = new THREE.Mesh(
    extrudeVertical(createChamferedRectShape(w * 1.15, d * 1.15, 1.2), 0.52, 0.09),
    trimMat,
  );
  canopy.position.y = 0.85 + podiumH;
  root.add(canopy);
  shellMeshes.push(canopy);

  const shaftStartY = 0.85 + podiumH + 0.52;
  const mainBodyH = h - shaftStartY;
  let crownTopY = h;

  if (config.archetype === "citadel") {
    // 1. TWISTED PARAMETRIC DIAGRID TOWER (Shanghai Tower / 30 St Mary Axe inspired)
    const tiers = 14;
    const tierH = (mainBodyH * 0.86) / tiers;
    const twistTotal = Math.PI * 0.34;
    const baseR = w * 0.52;

    for (let i = 0; i < tiers; i++) {
      const frac = i / (tiers - 1);
      const scale = 1.0 - frac * 0.32;
      const shape = createRoundedRectShape(w * 0.96 * scale, d * 0.96 * scale, w * 0.24 * scale);
      const tierMesh = new THREE.Mesh(extrudeVertical(shape, tierH * 0.94, 0.08, 12), glassMat);
      tierMesh.position.y = shaftStartY + i * tierH;
      tierMesh.rotation.y = frac * twistTotal;
      tierMesh.castShadow = true;
      root.add(tierMesh);
      shellMeshes.push(tierMesh);

      // Physical protruding metallic floorplate slab cornice every tier
      const slabShape = createRoundedRectShape(w * 1.03 * scale, d * 1.03 * scale, w * 0.26 * scale);
      const slab = new THREE.Mesh(extrudeVertical(slabShape, 0.24, 0.05, 10), trimMat);
      slab.position.y = shaftStartY + (i + 1) * tierH - 0.14;
      slab.rotation.y = frac * twistTotal;
      root.add(slab);
      shellMeshes.push(slab);
    }

    // True 3D Helical Structural Diagrid Exoskeleton Tubes spiraling both ways!
    const diagridStrands = 6;
    const helixH = mainBodyH * 0.86;
    for (let s = 0; s < diagridStrands; s++) {
      const dir = s % 2 === 0 ? 1 : -1;
      const startAng = (s / diagridStrands) * Math.PI * 2;
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 12; k++) {
        const f = k / 12;
        const r = baseR * (1.06 - f * 0.32);
        const ang = startAng + dir * f * Math.PI * 0.82;
        pts.push(new THREE.Vector3(Math.cos(ang) * r, shaftStartY + f * helixH, Math.sin(ang) * r));
      }
      const tubeGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 28, 0.18, 6, false);
      const rib = new THREE.Mesh(tubeGeo, trimMat);
      root.add(rib);
      shellMeshes.push(rib);
    }

    // Crown lantern + glowing perimeter halo + rooftop mechanical plant
    const lanternY = shaftStartY + helixH;
    const lanternH = mainBodyH * 0.14;
    const crownLantern = new THREE.Mesh(
      new THREE.CylinderGeometry(w * 0.22, w * 0.36, lanternH, 12),
      glassMat,
    );
    crownLantern.position.y = lanternY + lanternH * 0.5;
    root.add(crownLantern);
    shellMeshes.push(crownLantern);

    const halo = new THREE.Mesh(new THREE.TorusGeometry(w * 0.37, 0.1, 12, 36), accentGlowMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.y = lanternY + 0.3;
    root.add(halo);
    accentMeshes.push(halo);
    crownTopY = lanternY + lanternH;
  } else if (config.archetype === "spire") {
    // 2. AERODYNAMIC 3-WING CRYSTALLINE SHARD (Burj Khalifa / One Vanderbilt style)
    const setbacks: Array<{ scale: number; hFrac: number }> = [
      { scale: 1.0, hFrac: 0.32 },
      { scale: 0.82, hFrac: 0.26 },
      { scale: 0.64, hFrac: 0.22 },
      { scale: 0.44, hFrac: 0.18 },
    ];
    let curY = shaftStartY;
    for (let idx = 0; idx < setbacks.length; idx++) {
      const sb = setbacks[idx]!;
      const segH = mainBodyH * sb.hFrac;
      const wingShape = createTriWingShape(w * 0.64 * sb.scale);
      const wingMesh = new THREE.Mesh(extrudeVertical(wingShape, segH, 0.12, 10), glassMat);
      wingMesh.position.y = curY;
      wingMesh.castShadow = true;
      root.add(wingMesh);
      shellMeshes.push(wingMesh);

      // Physical 3D vertical knife-edge bronze architectural fins along each wing spine
      for (let wing = 0; wing < 3; wing++) {
        const ang = (wing / 3) * Math.PI * 2 - Math.PI / 2;
        const r = w * 0.63 * sb.scale;
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.28, segH + 1.4, 0.72), trimMat);
        fin.position.set(Math.cos(ang) * r, curY + segH * 0.5 + 0.4, Math.sin(ang) * r);
        fin.rotation.y = -ang + Math.PI / 2;
        root.add(fin);
        shellMeshes.push(fin);
      }

      // Luminous terrace accent ring at setback transition
      const stepRing = new THREE.Mesh(
        new THREE.TorusGeometry(w * 0.42 * sb.scale, 0.08, 10, 24),
        accentGlowMat,
      );
      stepRing.rotation.x = Math.PI / 2;
      stepRing.position.y = curY + segH;
      root.add(stepRing);
      accentMeshes.push(stepRing);

      curY += segH;
    }

    // Tapered crystalline glass peak
    const peak = new THREE.Mesh(new THREE.ConeGeometry(w * 0.26, mainBodyH * 0.16, 6), trimMat);
    peak.position.y = curY + mainBodyH * 0.08;
    root.add(peak);
    shellMeshes.push(peak);
    crownTopY = curY + mainBodyH * 0.16;
  } else if (config.archetype === "cantilever") {
    // 3. ZAHA HADID / MARINA BAY SCULPTED TWIN-PYLON & BRISE-SOLEIL CANTILEVER
    const lowerH = mainBodyH * 0.56;
    const upperH = mainBodyH * 0.34;
    const shiftX = config.position[0] < 0 ? w * 0.24 : -w * 0.24;

    // Twin chamfered sculptural pylons framing an open mid-tower breezeway
    const pylonShape = createChamferedRectShape(w * 0.44, d * 0.88, 0.65);
    const pylonGeo = extrudeVertical(pylonShape, lowerH, 0.1);
    for (const sx of [-1, 1]) {
      const pylon = new THREE.Mesh(pylonGeo, glassMat);
      pylon.position.set(sx * w * 0.28, shaftStartY, 0);
      pylon.castShadow = true;
      root.add(pylon);
      shellMeshes.push(pylon);
    }

    // Dramatic cantilevered beveled upper sky-deck spanning and overhanging the pylons
    const cantShape = createRoundedRectShape(w * 1.32, d * 0.94, 1.35);
    const cantDeck = new THREE.Mesh(extrudeVertical(cantShape, upperH, 0.14, 12), glassMat);
    cantDeck.position.set(shiftX, shaftStartY + lowerH, 0);
    cantDeck.castShadow = true;
    root.add(cantDeck);
    shellMeshes.push(cantDeck);

    // 9 Physical 3D horizontal aluminum brise-soleil louver fins wrapping the cantilevered deck!
    const louverShape = createRoundedRectShape(w * 1.38, d * 1.0, 1.4);
    const louverGeo = extrudeVertical(louverShape, 0.22, 0.04, 10);
    for (let lv = 0; lv < 7; lv++) {
      const fin = new THREE.Mesh(louverGeo, materials.brushedTitanium);
      fin.position.set(shiftX, shaftStartY + lowerH + (lv / 6) * upperH, 0);
      root.add(fin);
      shellMeshes.push(fin);
    }

    // Illuminated underside cantilever soffit line
    const soffitRim = new THREE.Mesh(
      new THREE.BoxGeometry(w * 1.24, 0.14, 0.16),
      accentGlowMat,
    );
    soffitRim.position.set(shiftX, shaftStartY + lowerH - 0.12, d * 0.46);
    root.add(soffitRim);
    accentMeshes.push(soffitRim);

    const roofY = shaftStartY + lowerH + upperH;
    addRooftopMechanicalPlant(root, roofY, w * 0.42, materials, accentGlowMat, shellMeshes);
    // Sky-garden trees on the cantilevered roof terrace
    addArchitecturalTree(root, shiftX + w * 0.35, roofY, d * 0.18, materials);
    addArchitecturalTree(root, shiftX + w * 0.35, roofY, -d * 0.18, materials);
    crownTopY = roofY + 1.8;
  } else if (config.archetype === "vault") {
    // 4. FOSTER + PARTNERS ARCHED COLONNADE & VERTICAL PILASTER MONOLITH
    const bodyH = mainBodyH * 0.86;
    const bodyShape = createChamferedRectShape(w * 0.98, d * 0.98, 1.3);
    const bodyMesh = new THREE.Mesh(extrudeVertical(bodyShape, bodyH, 0.12), glassMat);
    bodyMesh.position.y = shaftStartY;
    bodyMesh.castShadow = true;
    root.add(bodyMesh);
    shellMeshes.push(bodyMesh);

    // Physical 3D vertical bronze pilaster ribs protruding around all 4 facades (real shadow relief!)
    const pilasterGeo = new THREE.BoxGeometry(0.28, bodyH + 0.8, 0.48);
    const countPerSide = 4;
    for (let i = 0; i < countPerSide; i++) {
      const offset = ((i / (countPerSide - 1)) - 0.5) * (w * 0.72);
      for (const sz of [-1, 1]) {
        const pf = new THREE.Mesh(pilasterGeo, trimMat);
        pf.position.set(offset, shaftStartY + bodyH * 0.5, sz * d * 0.49);
        root.add(pf);
        shellMeshes.push(pf);
      }
      for (const sx of [-1, 1]) {
        const ps = new THREE.Mesh(pilasterGeo, trimMat);
        ps.position.set(sx * w * 0.49, shaftStartY + bodyH * 0.5, offset);
        ps.rotation.y = Math.PI / 2;
        root.add(ps);
        shellMeshes.push(ps);
      }
    }

    // Stepped travertine entablature crown & coffered skylight lantern
    const entab = new THREE.Mesh(
      extrudeVertical(createChamferedRectShape(w * 1.06, d * 1.06, 1.35), 1.4, 0.12),
      materials.travertine,
    );
    entab.position.y = shaftStartY + bodyH;
    root.add(entab);
    shellMeshes.push(entab);

    const roofY = shaftStartY + bodyH + 1.4;
    addRooftopMechanicalPlant(root, roofY, w * 0.44, materials, accentGlowMat, shellMeshes);
    crownTopY = roofY + 1.8;
  } else if (config.archetype === "ghost") {
    // 5. BRUTALIST DECONSTRUCTED SKELETAL MONOLITH (Blade Runner 2049 Arcology)
    const lowerH = mainBodyH * 0.54;
    const upperH = mainBodyH * 0.38;

    const baseCore = new THREE.Mesh(
      extrudeVertical(createChamferedRectShape(w * 0.96, d * 0.96, 1.1), lowerH, 0.14),
      glassMat,
    );
    baseCore.position.y = shaftStartY;
    root.add(baseCore);
    shellMeshes.push(baseCore);

    // Fractured offset upper monolith leaving exposed concrete terrace
    const upperCore = new THREE.Mesh(
      extrudeVertical(createChamferedRectShape(w * 0.72, d * 0.84, 0.9), upperH, 0.12),
      glassMat,
    );
    upperCore.position.set(-w * 0.1, shaftStartY + lowerH, 0);
    root.add(upperCore);
    shellMeshes.push(upperCore);

    // Heavy exposed 3D dark-steel structural exoskeleton I-beam frame
    const beamGeo = new THREE.BoxGeometry(0.42, mainBodyH * 0.92, 0.42);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const girder = new THREE.Mesh(beamGeo, materials.darkSteel);
        girder.position.set(sx * w * 0.48, shaftStartY + mainBodyH * 0.46, sz * d * 0.48);
        root.add(girder);
        shellMeshes.push(girder);
      }
    }

    // Horizontal cross-bracing steel trusses
    for (const frac of [0.3, 0.56, 0.82]) {
      const collar = new THREE.Mesh(
        extrudeVertical(createChamferedRectShape(w * 1.04, d * 1.04, 1.0), 0.45, 0.06),
        materials.ghostBasalt,
      );
      collar.position.y = shaftStartY + mainBodyH * frac;
      root.add(collar);
      shellMeshes.push(collar);
    }

    // Cantilevered rooftop steel industrial crane arm silhouetted against the crimson sky
    const roofY = shaftStartY + lowerH + upperH;
    const craneBoom = new THREE.Mesh(new THREE.BoxGeometry(w * 0.95, 0.35, 0.35), materials.darkSteel);
    craneBoom.position.set(w * 0.28, roofY + 2.8, 0);
    craneBoom.rotation.z = 0.22;
    root.add(craneBoom);
    shellMeshes.push(craneBoom);

    crownTopY = roofY + 2.2;
  } else {
    // 6. STEPPED ART-DECO / HUDSON YARDS CHAMFERED SETBACK TOWER (`monolith`)
    const lowerH = mainBodyH * 0.48;
    const midH = mainBodyH * 0.28;
    const topH = mainBodyH * 0.16;

    const s1 = new THREE.Mesh(
      extrudeVertical(createChamferedRectShape(w * 0.98, d * 0.98, 1.25), lowerH, 0.12),
      glassMat,
    );
    s1.position.y = shaftStartY;
    s1.castShadow = true;
    root.add(s1);
    shellMeshes.push(s1);

    // Physical 3D horizontal floor-slab spandrel ledges wrapping the lower tier
    const ledgeGeo = extrudeVertical(createChamferedRectShape(w * 1.04, d * 1.04, 1.3), 0.26, 0.05);
    for (let f = 1; f <= 4; f++) {
      const ledge = new THREE.Mesh(ledgeGeo, materials.darkSteel);
      ledge.position.y = shaftStartY + (f / 4) * lowerH;
      root.add(ledge);
      shellMeshes.push(ledge);
    }

    const s2 = new THREE.Mesh(
      extrudeVertical(createChamferedRectShape(w * 0.82, d * 0.82, 1.15), midH, 0.1),
      glassMat,
    );
    s2.position.y = shaftStartY + lowerH;
    root.add(s2);
    shellMeshes.push(s2);

    const s3 = new THREE.Mesh(
      extrudeVertical(createChamferedRectShape(w * 0.64, d * 0.64, 0.95), topH, 0.1),
      glassMat,
    );
    s3.position.y = shaftStartY + lowerH + midH;
    root.add(s3);
    shellMeshes.push(s3);

    // Sleek setback accent perimeter halo
    const midHalo = new THREE.Mesh(
      new THREE.TorusGeometry(w * 0.46, 0.08, 10, 32),
      accentGlowMat,
    );
    midHalo.rotation.x = Math.PI / 2;
    midHalo.position.y = shaftStartY + lowerH + 0.18;
    root.add(midHalo);
    accentMeshes.push(midHalo);

    const roofY = shaftStartY + lowerH + midH + topH;
    addRooftopMechanicalPlant(root, roofY, w * 0.36, materials, accentGlowMat, shellMeshes);
    crownTopY = roofY + 1.8;
  }

  // Aviation Spire Mast + Beacon on top of crown
  const mastH = config.archetype === "spire" || config.archetype === "citadel" ? 11.5 : 5.4;
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.15, mastH, 8),
    materials.brushedTitanium,
  );
  mast.position.y = crownTopY + mastH * 0.5;
  root.add(mast);

  const beaconMesh = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8), accentGlowMat);
  beaconMesh.position.y = crownTopY + mastH + 0.16;
  root.add(beaconMesh);
  accentMeshes.push(beaconMesh);

  // Internal Glowing Compute Core (for X-Ray Walls mode)
  const coreMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(w * 0.24, w * 0.28, h * 0.68, 8),
    new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: isGhost ? 1.1 : 1.9,
      roughness: 0.2,
      metalness: 0.65,
    }),
  );
  coreMesh.position.y = h * 0.44;
  coreMesh.visible = false;
  root.add(coreMesh);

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
    baseEmissive: isGhost ? 0.55 : 0.92,
    currentScaleY: 1,
    spinVelocity: 0,
  };
}

/**
 * Builds sculpted waterfront promenade lamps, luminous quayside bollards,
 * and sleek minimalist architectural water-taxis moored along the bay.
 */
export function buildWaterfrontStreetscape(
  materials: SharedArchitectMaterials,
): THREE.Group {
  const group = new THREE.Group();
  const lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xbf9b69 });
  const cabinGlowMat = new THREE.MeshBasicMaterial({ color: 0x9f7f54 });
  const poleGeo = new THREE.CylinderGeometry(0.055, 0.095, 4.8, 10);
  const armGeo = new THREE.BoxGeometry(0.95, 0.075, 0.075);
  const bulbGeo = new THREE.SphereGeometry(0.16, 10, 8);
  const bollardGeo = new THREE.CylinderGeometry(0.12, 0.14, 0.95, 12);

  const placements: Array<[number, number]> = [
    [-11, -6],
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
    const dir = x < 0 ? 1 : -1;
    const pole = new THREE.Mesh(poleGeo, materials.darkSteel);
    pole.position.set(x, 2.4, z);
    group.add(pole);

    const arm = new THREE.Mesh(armGeo, materials.bronze);
    arm.position.set(x + dir * 0.45, 4.78, z);
    group.add(arm);

    const bulb = new THREE.Mesh(bulbGeo, lampBulbMat);
    bulb.position.set(x + dir * 0.88, 4.68, z);
    group.add(bulb);

    // Low promenade architectural bollard beside each lamp bay
    const bollard = new THREE.Mesh(bollardGeo, materials.basalt);
    bollard.position.set(x, 0.48, z + 5.0);
    group.add(bollard);
    const bollardRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.13, 0.025, 8, 16),
      lampBulbMat,
    );
    bollardRing.rotation.x = Math.PI / 2;
    bollardRing.position.set(x, 0.82, z + 5.0);
    group.add(bollardRing);
  }

  // Sleek moored luxury electric water-taxis / yachts along the bay (real harbor scale!)
  const boatSpecs: Array<{ x: number; z: number; rotY: number }> = [
    { x: -6.2, z: -15, rotY: 0.14 },
    { x: 5.8, z: -38, rotY: -0.22 },
    { x: -2.4, z: -76, rotY: 0.35 },
    { x: 9.2, z: -118, rotY: -0.18 },
  ];
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, -3.2);
  hullShape.quadraticCurveTo(1.25, -1.0, 1.05, 2.6);
  hullShape.lineTo(-1.05, 2.6);
  hullShape.quadraticCurveTo(-1.25, -1.0, 0, -3.2);
  const hullGeo = extrudeVertical(hullShape, 0.62, 0.08, 10);

  for (const bs of boatSpecs) {
    const boat = new THREE.Group();
    boat.position.set(bs.x, -0.05, bs.z);
    boat.rotation.y = bs.rotY;

    const hull = new THREE.Mesh(hullGeo, materials.travertine);
    boat.add(hull);

    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.42, 3.1),
      materials.darkSteel,
    );
    deck.position.set(0, 0.82, 0.2);
    boat.add(deck);

    const cabinStrip = new THREE.Mesh(
      new THREE.BoxGeometry(1.56, 0.14, 2.4),
      cabinGlowMat,
    );
    cabinStrip.position.set(0, 0.84, 0.25);
    boat.add(cabinStrip);

    group.add(boat);
  }

  return group;
}

/**
 * Builds a sweeping S-curve cable-stayed architectural viaduct winding through the bay
 * with inclined steel suspension pylons, tension cables, glass parapets, and roadway lighting.
 */
export function buildCurvedViaduct(
  materials: SharedArchitectMaterials,
): { group: THREE.Group; curve: THREE.CatmullRomCurve3 } {
  const group = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-42, 7.2, 6),
    new THREE.Vector3(-4, 7.6, -26),
    new THREE.Vector3(16, 8.2, -62),
    new THREE.Vector3(-12, 8.8, -104),
    new THREE.Vector3(12, 8.4, -148),
    new THREE.Vector3(-6, 7.8, -198),
    new THREE.Vector3(28, 7.2, -238),
  ]);

  const deckShape = new THREE.Shape();
  deckShape.moveTo(-2.7, -0.48);
  deckShape.lineTo(2.7, -0.48);
  deckShape.lineTo(3.25, 0.28);
  deckShape.lineTo(-3.25, 0.28);
  deckShape.closePath();

  const extrudeGeo = new THREE.ExtrudeGeometry(deckShape, {
    steps: 108,
    bevelEnabled: false,
    extrudePath: curve,
  });
  const deckMesh = new THREE.Mesh(extrudeGeo, materials.darkSteel);
  group.add(deckMesh);

  // Subtle architectural amber under-deck light line + center roadway lane strip
  const underLightTube = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 96, 0.09, 6, false),
    new THREE.MeshBasicMaterial({ color: 0x8f6e46 }),
  );
  underLightTube.position.y = -0.58;
  group.add(underLightTube);

  const centerLane = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 96, 0.038, 5, false),
    new THREE.MeshBasicMaterial({ color: 0x705c44 }),
  );
  centerLane.position.y = 0.31;
  group.add(centerLane);

  // Sculpted tapered travertine piers with bronze capitals
  const pierGeo = new THREE.CylinderGeometry(0.58, 1.02, 8.4, 16);
  const capRingGeo = new THREE.TorusGeometry(0.76, 0.08, 8, 20);
  for (let i = 1; i <= 11; i++) {
    const pt = curve.getPoint(i / 12);
    const pier = new THREE.Mesh(pierGeo, materials.travertine);
    pier.position.set(pt.x, pt.y * 0.5, pt.z);
    group.add(pier);

    const cap = new THREE.Mesh(capRingGeo, materials.bronze);
    cap.rotation.x = Math.PI / 2;
    cap.position.set(pt.x, pt.y - 0.65, pt.z);
    group.add(cap);
  }

  // Two Calatrava-inspired inclined cable-stayed steel bridge pylons with fanned stay cables!
  const pylonUs = [0.29, 0.61];
  const cableMat = materials.brushedTitanium;
  for (const u of pylonUs) {
    const basePt = curve.getPointAt(u);
    const tangent = curve.getTangentAt(u).normalize();
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), tangent).normalize();

    const pylonHeight = 28;
    const tipPt = basePt
      .clone()
      .addScaledVector(right, 2.2)
      .add(new THREE.Vector3(0, pylonHeight, 0));

    // Twin inclined A-frame steel pylon legs rising gracefully past the bridge deck
    for (const side of [-1, 1]) {
      const foot = basePt
        .clone()
        .addScaledVector(right, side * 3.8)
        .setY(0);
      const legCurve = new THREE.LineCurve3(foot, tipPt);
      const legMesh = new THREE.Mesh(
        new THREE.TubeGeometry(legCurve, 8, 0.42, 8, false),
        materials.travertine,
      );
      group.add(legMesh);
    }

    // Glowing bronze aviation cap on pylon summit
    const tipLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xc4975e }),
    );
    tipLight.position.copy(tipPt);
    group.add(tipLight);

    // 10 Fanning brushed-steel tension cables anchoring deck to pylon summit
    for (let c = -5; c <= 5; c++) {
      if (c === 0) continue;
      const cu = Math.min(0.98, Math.max(0.02, u + c * 0.017));
      const deckAnchor = curve.getPointAt(cu);
      const anchorH = tipPt.clone().lerp(basePt, Math.abs(c) * 0.075);
      const cableCurve = new THREE.LineCurve3(anchorH, deckAnchor);
      const cable = new THREE.Mesh(
        new THREE.TubeGeometry(cableCurve, 4, 0.045, 5, false),
        cableMat,
      );
      group.add(cable);
    }
  }

  return { group, curve };
}

/**
 * Builds an engineered glass-and-steel skybridge spanning cleanly between two towers.
 */
export function buildSkybridgeBetween(
  from: BuildingConfig,
  to: BuildingConfig,
  elevation: number,
  accentHex: string,
  materials: SharedArchitectMaterials,
): THREE.Group {
  const p1 = new THREE.Vector3(from.position[0], elevation, from.position[1]);
  const p2 = new THREE.Vector3(to.position[0], elevation, to.position[1]);
  const mid = p1.clone().lerp(p2, 0.5);
  const span = p1.distanceTo(p2);

  const group = new THREE.Group();
  group.position.copy(mid);
  group.lookAt(p2);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.5, span), materials.darkSteel);
  group.add(deck);

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x3b607a,
    roughness: 0.08,
    metalness: 0.55,
    transparent: true,
    opacity: 0.38,
  });
  for (const sx of [-1.22, 1.22]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.45, span), glassMat);
    wall.position.set(sx, 0.95, 0);
    group.add(wall);
  }

  // Structural rib hoops along the skybridge
  const ribCount = Math.max(3, Math.floor(span / 8));
  const ribGeo = new THREE.BoxGeometry(2.75, 0.14, 0.18);
  for (let i = 1; i < ribCount; i++) {
    const rz = -span * 0.5 + (i / ribCount) * span;
    const topRib = new THREE.Mesh(ribGeo, materials.bronze);
    topRib.position.set(0, 1.72, rz);
    group.add(topRib);
  }

  const underLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.07, span - 2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(accentHex).multiplyScalar(0.58) }),
  );
  underLight.position.set(0, -0.32, 0);
  group.add(underLight);

  return group;
}

/**
 * Builds a curved luminous dependency light arc with animated GLSL data pulses.
 */
export function buildDependencyConduit(
  from: BuildingConfig,
  to: BuildingConfig,
  materials: SharedArchitectMaterials,
): THREE.Mesh {
  const start = new THREE.Vector3(from.position[0], Math.min(from.height * 0.68, 28), from.position[1]);
  const end = new THREE.Vector3(to.position[0], Math.min(to.height * 0.68, 28), to.position[1]);
  const mid = start.clone().lerp(end, 0.5);
  mid.y += 7.5 + start.distanceTo(end) * 0.12;

  const curve = new THREE.CatmullRomCurve3([start, mid, end]);
  // Ultra-fine fiber-optic light arc so photorealistic architecture commands the frame
  const geo = new THREE.TubeGeometry(curve, 32, 0.042, 6, false);

  const isGhostLink = from.status !== "active" || to.status !== "active";
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(isGhostLink ? "#b83c52" : from.accentColor) },
      uSpeed: { value: isGhostLink ? 0.32 : 0.65 },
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
      uniform float uSpeed;
      varying vec2 vUv;
      void main() {
        float pulse = fract(vUv.x * 3.0 - uTime * uSpeed);
        float head = smoothstep(0.76, 0.98, pulse) * (1.0 - smoothstep(0.98, 1.0, pulse));
        float alpha = clamp(0.05 + head * 0.46, 0.0, 1.0);
        vec3 col = mix(uColor * 0.45, vec3(0.92, 0.88, 0.82), head * 0.42);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  materials.conduitMaterials.push(mat);
  return new THREE.Mesh(geo, mat);
}

/**
 * Builds the monumental angled District Portal spanning the bay approach to Ghost Basin.
 */
export function buildDistrictPortal(
  position: readonly [number, number, number],
  rotationY: number,
  materials: SharedArchitectMaterials,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(position[0], position[1], position[2]);
  group.rotation.y = rotationY;

  const ring = new THREE.Mesh(new THREE.TorusGeometry(11.2, 0.9, 18, 56), materials.basalt);
  ring.position.y = 12.0;
  group.add(ring);

  const innerTrim = new THREE.Mesh(new THREE.TorusGeometry(10.15, 0.18, 12, 56), materials.bronze);
  innerTrim.position.y = 12.0;
  group.add(innerTrim);

  for (const side of [-1, 1]) {
    const pylon = new THREE.Mesh(
      extrudeVertical(createChamferedRectShape(2.8, 3.6, 0.45), 12.8, 0.1),
      materials.darkSteel,
    );
    pylon.position.set(side * 11.4, 0, 0);
    group.add(pylon);
  }

  const swirlDisc = new THREE.Mesh(new THREE.PlaneGeometry(20.2, 20.2), materials.portalMaterial);
  swirlDisc.position.y = 12.0;
  group.add(swirlDisc);

  return group;
}

/**
 * Builds a 180-tower illuminated distant metropolitan skyline encircling the 360° horizon
 * with glowing micro-window grids and soft rooftop aviation obstruction beacons.
 */
export function buildDistantSkyline(materials: SharedArchitectMaterials): THREE.Group {
  const group = new THREE.Group();
  const count = 180;
  const geo = new THREE.CylinderGeometry(0.44, 0.58, 1, 8);
  geo.translate(0, 0.5, 0);
  const mesh = new THREE.InstancedMesh(geo, materials.distantSkylineMaterial, count);

  const beaconGeo = new THREE.SphereGeometry(0.24, 6, 6);
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xc43c4e });
  const beaconCount = 48;
  const beaconMesh = new THREE.InstancedMesh(beaconGeo, beaconMat, beaconCount);

  const dummy = new THREE.Object3D();
  let beaconIdx = 0;

  let seed = 918273;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.04;
    const ring = i % 2 === 0 ? 112 + rand() * 48 : 158 + rand() * 72;
    let x = Math.cos(angle) * ring;
    let z = -102 + Math.sin(angle) * (ring * 1.38);

    // Keep the Waterfront Pavilion entrance & approach corridor (z > 8, |x| < 68) completely clear
    if (z > 8 && Math.abs(x) < 68) {
      x = x < 0 ? -74 - rand() * 45 : 74 + rand() * 45;
    }

    const w = 8 + rand() * 13;
    const h = 22 + rand() * 76;
    dummy.position.set(x, 0, z);
    dummy.scale.set(w, h, w);
    dummy.rotation.set(0, rand() * Math.PI, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);

    if (h > 64 && beaconIdx < beaconCount) {
      dummy.position.set(x, h + 1.2, z);
      dummy.scale.setScalar(1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      beaconMesh.setMatrixAt(beaconIdx, dummy.matrix);
      beaconIdx++;
    }
  }

  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  beaconMesh.count = beaconIdx;
  beaconMesh.instanceMatrix.needsUpdate = true;
  beaconMesh.frustumCulled = false;

  group.add(mesh, beaconMesh);
  return group;
}
