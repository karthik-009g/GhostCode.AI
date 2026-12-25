import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { LAYER_SPECS, SCAN_Z_MIN, STUDIO_TOKENS, type LayerSpec } from "../config";
import {
  clamp,
  computeActiveWorld,
  computeEnvironmentMorph,
  computeFaultState,
  computeLayerSeparation,
  computeLayerShear,
  computeLayerY,
  computeLockRipple,
  computeScanProgress,
  computeScanWorldZ,
  smoothstep,
} from "./math";
import type { ProceduralTextureSet } from "./textures";
import { buildInteriorFaultVault } from "./vault";

interface WipeUniforms {
  uScanZ: { value: number };
  uScanActive: { value: number };
  uFaultCol: { value: THREE.Color };
  uVerifiedCol: { value: THREE.Color };
  uEdgeCol: { value: THREE.Color };
}

interface FaultSubBlock {
  mesh: THREE.Mesh;
  material: THREE.MeshPhysicalMaterial;
  uniforms: WipeUniforms;
  restPos: THREE.Vector3;
  restRot: THREE.Euler;
  detachDir: THREE.Vector3;
  detachSpin: THREE.Vector3;
  isDead: boolean;
}

interface DependencyThread {
  mesh: THREE.Mesh;
  material: THREE.MeshPhysicalMaterial;
  fromLayerIdx: number;
  toLayerIdx: number;
  fromLocal: THREE.Vector3;
  toLocal: THREE.Vector3;
}

export interface StackAssembly {
  root: THREE.Group;
  exteriorGroup: THREE.Group;
  interiorVaultGroup: THREE.Group;
  layerGroups: THREE.Group[];
  hitMeshes: THREE.Mesh[];
  inspectionPlaneGroup: THREE.Group;
  update: (
    progress: number,
    manualScanPhase: number | null,
    selectedLayerIdx: number | null,
    hoveredLayerIdx: number | null,
    timeSec: number,
  ) => void;
  getLayerWorldY: (index: number) => number;
  loadCustomGlb: (file: File) => Promise<{ name: string; meshCount: number }>;
  clearCustomGlb: () => void;
  hasCustomGlb: () => boolean;
  dispose: () => void;
}

function createRoundedRectShape(width: number, depth: number, radius: number): THREE.Shape {
  const hw = width / 2;
  const hd = depth / 2;
  const r = Math.min(radius, hw * 0.4, hd * 0.4);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
  return shape;
}

function createBeveledPlateGeometry(
  width: number,
  depth: number,
  thickness: number,
  cornerRadius: number,
  bevelSize: number,
  cutoutInset?: number,
): THREE.ExtrudeGeometry {
  const shape = createRoundedRectShape(width, depth, cornerRadius);
  if (cutoutInset && cutoutInset > 0) {
    const hole = createRoundedRectShape(
      width - cutoutInset * 2,
      depth - cutoutInset * 2,
      Math.max(0.06, cornerRadius - cutoutInset * 0.5),
    );
    shape.holes.push(hole);
  }
  const coreDepth = Math.max(0.02, thickness - bevelSize * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: coreDepth,
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 4,
    curveSegments: 16,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -coreDepth / 2, 0);
  // Normalize UVs [0..1] over plate footprint so etched circuit traces render crisp edge-to-edge
  const posAttr = geo.getAttribute("position");
  const uvAttr = geo.getAttribute("uv");
  if (posAttr && uvAttr) {
    const spanX = Math.max(0.001, width + bevelSize * 2);
    const spanZ = Math.max(0.001, depth + bevelSize * 2);
    for (let i = 0; i < posAttr.count; i += 1) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      uvAttr.setXY(i, x / spanX + 0.5, z / spanZ + 0.5);
    }
    uvAttr.needsUpdate = true;
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Attaches a world-space Z-axis laser wipe shader directly onto MeshPhysicalMaterial via onBeforeCompile.
 * Behind the beam (vWorldPos.z < uScanZ): Precision Cobalt (#1F5EFF).
 * Ahead of the beam (vWorldPos.z >= uScanZ): Signal Vermilion (#E03E2D).
 * On the exact laser line: razor-thin glowing optical seam.
 */
function applyWorldSpaceWipeShader(
  mat: THREE.MeshPhysicalMaterial,
  uniforms: WipeUniforms,
  cacheKey: string,
): void {
  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uScanZ = uniforms.uScanZ;
    shader.uniforms.uScanActive = uniforms.uScanActive;
    shader.uniforms.uFaultCol = uniforms.uFaultCol;
    shader.uniforms.uVerifiedCol = uniforms.uVerifiedCol;
    shader.uniforms.uEdgeCol = uniforms.uEdgeCol;

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vGhostWorldPos;`,
      )
      .replace(
        "#include <worldpos_vertex>",
        `#include <worldpos_vertex>
vec4 ghostWp = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  ghostWp = instanceMatrix * ghostWp;
#endif
ghostWp = modelMatrix * ghostWp;
vGhostWorldPos = ghostWp.xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform float uScanZ;
uniform float uScanActive;
uniform vec3 uFaultCol;
uniform vec3 uVerifiedCol;
uniform vec3 uEdgeCol;
varying vec3 vGhostWorldPos;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
if (uScanActive > 0.5) {
  float sideMask = smoothstep(uScanZ + 0.03, uScanZ - 0.03, vGhostWorldPos.z);
  diffuseColor.rgb = mix(uFaultCol, uVerifiedCol, sideMask);
}`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
if (uScanActive > 0.5) {
  float beamLine = 1.0 - smoothstep(0.0, 0.09, abs(vGhostWorldPos.z - uScanZ));
  totalEmissiveRadiance += uEdgeCol * beamLine * 1.65;
}`,
      );
  };
}

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _vermilionColor = new THREE.Color(STUDIO_TOKENS.faultHex);
const _slateMidColor = new THREE.Color("#5E6B80");
const _cobaltColor = new THREE.Color(STUDIO_TOKENS.verifiedHex);
const _edgeGlowColor = new THREE.Color("#69A4FF");
const _aluminumColor = new THREE.Color(STUDIO_TOKENS.aluminumHex);
const _tempColor = new THREE.Color();
const _emissiveZero = new THREE.Color(0x000000);

export function buildOpticalStack(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): StackAssembly {
  const root = new THREE.Group();
  root.name = "ghostcode-optical-stack";

  const proceduralGroup = new THREE.Group();
  proceduralGroup.name = "procedural-5-layer-stack";
  root.add(proceduralGroup);

  const vaultRig = buildInteriorFaultVault(isSoftwareGl);
  const interiorVaultGroup = vaultRig.group;
  interiorVaultGroup.visible = false;
  root.add(interiorVaultGroup);

  const customGlbWrapper = new THREE.Group();
  customGlbWrapper.name = "custom-glb-wrapper";
  customGlbWrapper.visible = false;
  root.add(customGlbWrapper);

  let activeCustomModel: THREE.Object3D | null = null;
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  // Shared precision materials (smooth satin anodized aluminum — avoids planar-UV bump stipple on vertical bevels)
  const aluminumMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: STUDIO_TOKENS.aluminumHex,
      metalness: 0.78,
      roughness: 0.36,
      clearcoat: 0.14,
      clearcoatRoughness: 0.4,
    }),
  );

  const darkMetalMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: STUDIO_TOKENS.aluminumDarkHex,
      metalness: 0.82,
      roughness: 0.36,
    }),
  );

  const ceramicMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: STUDIO_TOKENS.ceramicHex,
      metalness: 0.02,
      roughness: 0.62,
      roughnessMap: textures.ceramicRoughness,
      clearcoat: 0.08,
      clearcoatRoughness: 0.48,
    }),
  );

  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.glassTraceMap,
      bumpMap: textures.glassTraceBump,
      bumpScale: 0.008,
      roughnessMap: textures.glassRoughness,
      metalness: 0.0,
      roughness: isSoftwareGl ? 0.16 : 0.12,
      ior: 1.48,
      thickness: 0.45,
      transmission: isSoftwareGl ? 0.0 : 0.84,
      transparent: true,
      opacity: isSoftwareGl ? 0.78 : 0.96,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
      attenuationColor: new THREE.Color("#DEE5ED"),
      attenuationDistance: 2.2,
      depthWrite: !isSoftwareGl,
    }),
  );

  const edgeHighlightMats: THREE.MeshBasicMaterial[] = [];
  const lockEdgeStrips: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; normY: number }[] = [];

  const layerGroups: THREE.Group[] = [];
  const hitMeshes: THREE.Mesh[] = [];
  const faultBlocks: FaultSubBlock[] = [];
  const dependencyThreads: DependencyThread[] = [];
  let legacyTiltPivot: THREE.Group | null = null;

  // Shared uniform block for exact world-space Z laser wipe across all Layer 04 core blocks
  const sharedWipeUniforms: WipeUniforms = {
    uScanZ: { value: SCAN_Z_MIN },
    uScanActive: { value: 0.0 },
    uFaultCol: { value: _vermilionColor.clone() },
    uVerifiedCol: { value: _cobaltColor.clone() },
    uEdgeCol: { value: _edgeGlowColor.clone() },
  };

  const fastenerGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 16));
  const fastenerDummy = new THREE.Object3D();

  LAYER_SPECS.forEach((spec: LayerSpec, idx: number) => {
    const group = new THREE.Group();
    group.name = spec.id;
    group.userData.layerIndex = idx;
    group.position.y = computeLayerY(0, idx);
    proceduralGroup.add(group);
    layerGroups.push(group);

    // Simplified invisible hit proxy
    const hitGeo = trackGeo(
      new THREE.BoxGeometry(spec.width + 0.2, spec.thickness + 0.18, spec.depth + 0.2),
    );
    const hitMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.userData.layerIndex = idx;
    group.add(hitMesh);
    hitMeshes.push(hitMesh);

    const edgeMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: STUDIO_TOKENS.verifiedHex,
        transparent: true,
        opacity: 0.0,
        toneMapped: false,
      }),
    );
    edgeHighlightMats.push(edgeMat);

    const contentTarget = idx === 3 ? new THREE.Group() : group;
    if (idx === 3) {
      contentTarget.name = "layer-04-fault-pivot";
      group.add(contentTarget);
      legacyTiltPivot = contentTarget;
    }

    const bezelWidth = idx === 4 ? 0.34 : 0.28;
    const frameGeo = trackGeo(
      createBeveledPlateGeometry(
        spec.width,
        spec.depth,
        spec.thickness,
        0.18,
        0.032,
        bezelWidth,
      ),
    );
    const frameMesh = new THREE.Mesh(frameGeo, idx === 3 ? darkMetalMat : aluminumMat);
    frameMesh.castShadow = true;
    frameMesh.receiveShadow = true;
    contentTarget.add(frameMesh);

    const pinPositions: readonly [number, number][] = [
      [-spec.width / 2 + 0.16, -spec.depth / 2 + 0.16],
      [spec.width / 2 - 0.16, -spec.depth / 2 + 0.16],
      [-spec.width / 2 + 0.16, spec.depth / 2 - 0.16],
      [spec.width / 2 - 0.16, spec.depth / 2 - 0.16],
    ];
    const pins = new THREE.InstancedMesh(fastenerGeo, darkMetalMat, pinPositions.length);
    pinPositions.forEach(([px, pz], i) => {
      fastenerDummy.position.set(px, spec.thickness / 2 + 0.008, pz);
      fastenerDummy.rotation.set(0, 0, 0);
      fastenerDummy.scale.set(1, 1, 1);
      fastenerDummy.updateMatrix();
      pins.setMatrixAt(i, fastenerDummy.matrix);
    });
    pins.instanceMatrix.needsUpdate = true;
    pins.computeBoundingSphere();
    contentTarget.add(pins);

    const frontStripGeo = trackGeo(new THREE.BoxGeometry(spec.width * 0.88, 0.03, 0.02));
    const frontStripMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: STUDIO_TOKENS.verifiedHex,
        transparent: true,
        opacity: 0.0,
        toneMapped: false,
      }),
    );
    const frontStrip = new THREE.Mesh(frontStripGeo, frontStripMat);
    frontStrip.position.set(0, 0, spec.depth / 2 + 0.038);
    contentTarget.add(frontStrip);

    const rightStripGeo = trackGeo(new THREE.BoxGeometry(0.02, 0.03, spec.depth * 0.86));
    const rightStrip = new THREE.Mesh(rightStripGeo, frontStripMat);
    rightStrip.position.set(spec.width / 2 + 0.038, 0, 0);
    contentTarget.add(rightStrip);

    lockEdgeStrips.push({
      mesh: frontStrip,
      mat: frontStripMat,
      normY: idx / Math.max(1, LAYER_SPECS.length - 1),
    });

    const selGeo = trackGeo(
      createBeveledPlateGeometry(
        spec.width + 0.09,
        spec.depth + 0.09,
        0.024,
        0.2,
        0.005,
        0.05,
      ),
    );
    const selMesh = new THREE.Mesh(selGeo, edgeMat);
    selMesh.position.y = 0;
    contentTarget.add(selMesh);

    if (idx === 0) {
      const glassGeo = trackGeo(
        createBeveledPlateGeometry(spec.width - 0.34, spec.depth - 0.34, 0.09, 0.11, 0.014),
      );
      const glassPlate = new THREE.Mesh(glassGeo, glassMat);
      glassPlate.position.y = 0.056;
      glassPlate.receiveShadow = true;
      glassPlate.renderOrder = 3;
      contentTarget.add(glassPlate);

      const notchGeo = trackGeo(new THREE.BoxGeometry(0.92, 0.018, 0.045));
      const notchMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: STUDIO_TOKENS.verifiedHex,
          roughness: 0.32,
          metalness: 0.15,
        }),
      );
      const notch = new THREE.Mesh(notchGeo, notchMat);
      notch.position.set(-1.15, spec.thickness / 2 + 0.004, spec.depth / 2 - 0.12);
      contentTarget.add(notch);

      const subDeckGeo = trackGeo(
        createBeveledPlateGeometry(spec.width - 0.68, spec.depth - 0.68, 0.045, 0.08, 0.008),
      );
      const subDeck = new THREE.Mesh(subDeckGeo, ceramicMat);
      subDeck.position.y = -0.04;
      subDeck.receiveShadow = true;
      contentTarget.add(subDeck);
    } else if (idx === 1) {
      const railGeo = trackGeo(new THREE.BoxGeometry(spec.width - 0.6, 0.09, 0.42));
      const railF = new THREE.Mesh(railGeo, ceramicMat);
      railF.position.set(0, 0.01, spec.depth / 2 - 0.56);
      railF.castShadow = true;
      railF.receiveShadow = true;
      contentTarget.add(railF);

      const railB = new THREE.Mesh(railGeo, ceramicMat);
      railB.position.set(0, 0.01, -spec.depth / 2 + 0.56);
      railB.castShadow = true;
      railB.receiveShadow = true;
      contentTarget.add(railB);

      const apertureGlassGeo = trackGeo(
        createBeveledPlateGeometry(spec.width - 0.64, spec.depth - 1.38, 0.075, 0.07, 0.012),
      );
      const apertureGlass = new THREE.Mesh(apertureGlassGeo, glassMat);
      apertureGlass.position.y = 0.025;
      apertureGlass.renderOrder = 2;
      contentTarget.add(apertureGlass);

      const bridgeGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.06, spec.depth - 0.56));
      for (const bx of [-1.05, 0, 1.05]) {
        const bridge = new THREE.Mesh(bridgeGeo, aluminumMat);
        bridge.position.set(bx, -0.032, 0);
        bridge.castShadow = true;
        contentTarget.add(bridge);
      }
    } else if (idx === 2) {
      const slabGeo = trackGeo(
        createBeveledPlateGeometry(1.12, spec.depth - 0.72, 0.1, 0.06, 0.015),
      );
      for (const sx of [-1.24, 0, 1.24]) {
        const slab = new THREE.Mesh(slabGeo, ceramicMat);
        slab.position.set(sx, 0.03, 0);
        slab.castShadow = true;
        slab.receiveShadow = true;
        contentTarget.add(slab);
      }

      const wipeGlassGeo = trackGeo(
        createBeveledPlateGeometry(spec.width - 0.18, spec.depth + 0.08, 0.088, 0.12, 0.016),
      );
      const wipeGlass = new THREE.Mesh(wipeGlassGeo, glassMat);
      wipeGlass.position.set(0, -0.085, 0.04);
      wipeGlass.renderOrder = 4;
      contentTarget.add(wipeGlass);

      const finGeo = trackGeo(new THREE.BoxGeometry(spec.width + 0.06, 0.025, 0.18));
      for (const fz of [-0.9, -0.3, 0.3, 0.9]) {
        const fin = new THREE.Mesh(finGeo, darkMetalMat);
        fin.position.set(0, 0.02, fz);
        contentTarget.add(fin);
      }
    } else if (idx === 3) {
      // L04: Legacy State (Hero Narrative Stratum with World-Space Z Wipe Shader!)
      const blockSpecs: readonly {
        pos: [number, number, number];
        size: [number, number, number];
        rot: [number, number, number];
        detachDir: [number, number, number];
        detachSpin: [number, number, number];
        isDead: boolean;
      }[] = [
        // 5 Core blocks spanning -Z -> +Z so the laser wipe visibly splits blocks in real time!
        { pos: [-1.18, 0.04, -0.52], size: [1.18, 0.19, 1.02], rot: [0.06, 0.08, -0.09], detachDir: [0, 0, 0], detachSpin: [0, 0, 0], isDead: false },
        { pos: [0.06, -0.02, -0.32], size: [1.06, 0.22, 1.15], rot: [-0.05, -0.07, 0.07], detachDir: [0, 0, 0], detachSpin: [0, 0, 0], isDead: false },
        { pos: [1.22, 0.05, -0.45], size: [1.0, 0.18, 1.04], rot: [0.04, -0.06, -0.06], detachDir: [0, 0, 0], detachSpin: [0, 0, 0], isDead: false },
        { pos: [-0.62, 0.02, 0.58], size: [1.46, 0.2, 0.96], rot: [-0.06, 0.05, 0.08], detachDir: [0, 0, 0], detachSpin: [0, 0, 0], isDead: false },
        { pos: [0.92, -0.01, 0.6], size: [1.34, 0.2, 0.96], rot: [0.05, -0.08, -0.07], detachDir: [0, 0, 0], detachSpin: [0, 0, 0], isDead: false },
        // 6 Dead fragments that eject, spin, and dissolve directly when uScanZ passes their Z coordinate
        { pos: [-1.72, 0.22, -0.92], size: [0.48, 0.15, 0.42], rot: [0.22, 0.32, -0.18], detachDir: [-1.45, 0.35, -0.8], detachSpin: [0.8, 1.1, -0.6], isDead: true },
        { pos: [-0.14, 0.28, -1.16], size: [0.56, 0.13, 0.38], rot: [-0.18, -0.25, 0.24], detachDir: [-0.35, 0.45, -1.35], detachSpin: [-0.9, 0.7, 0.8], isDead: true },
        { pos: [1.68, 0.24, -0.2], size: [0.44, 0.16, 0.4], rot: [0.26, -0.35, 0.16], detachDir: [1.55, 0.28, -0.35], detachSpin: [1.0, -0.8, 0.9], isDead: true },
        { pos: [1.74, -0.22, 0.88], size: [0.42, 0.14, 0.36], rot: [-0.2, 0.28, -0.22], detachDir: [1.35, -0.45, 0.95], detachSpin: [-0.7, -1.1, 0.5], isDead: true },
        { pos: [-1.55, -0.24, 0.78], size: [0.52, 0.13, 0.34], rot: [0.16, -0.22, 0.2], detachDir: [-1.25, -0.4, 1.1], detachSpin: [0.6, -0.9, -0.8], isDead: true },
        { pos: [0.18, -0.25, 1.15], size: [0.58, 0.12, 0.3], rot: [-0.15, 0.18, -0.18], detachDir: [0.2, -0.5, 1.35], detachSpin: [0.9, 0.5, -0.7], isDead: true },
      ];

      blockSpecs.forEach((bs, bi) => {
        const bGeo = trackGeo(
          createBeveledPlateGeometry(bs.size[0], bs.size[2], bs.size[1], 0.045, 0.014),
        );
        const bMat = trackMat(
          new THREE.MeshPhysicalMaterial({
            color: STUDIO_TOKENS.faultHex,
            emissive: STUDIO_TOKENS.faultHex,
            emissiveIntensity: 0.04,
            metalness: 0.12,
            roughness: bs.isDead ? 0.46 : 0.34,
            clearcoat: 0.22,
            transparent: bs.isDead,
            opacity: 1.0,
          }),
        );
        if (!bs.isDead) {
          applyWorldSpaceWipeShader(bMat, sharedWipeUniforms, "gc-l04-wipe-v2");
        }
        const mesh = new THREE.Mesh(bGeo, bMat);
        mesh.name = `layer-04-${bs.isDead ? "dead" : "core"}-${bi}`;
        mesh.position.set(bs.pos[0], bs.pos[1], bs.pos[2]);
        mesh.rotation.set(bs.rot[0], bs.rot[1], bs.rot[2]);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        contentTarget.add(mesh);

        faultBlocks.push({
          mesh,
          material: bMat,
          uniforms: sharedWipeUniforms,
          restPos: new THREE.Vector3(bs.pos[0], bs.pos[1], bs.pos[2]),
          restRot: new THREE.Euler(bs.rot[0], bs.rot[1], bs.rot[2]),
          detachDir: new THREE.Vector3(bs.detachDir[0], bs.detachDir[1], bs.detachDir[2]),
          detachSpin: new THREE.Vector3(bs.detachSpin[0], bs.detachSpin[1], bs.detachSpin[2]),
          isDead: bs.isDead,
        });
      });

      const innerGlassGeo = trackGeo(
        createBeveledPlateGeometry(spec.width - 0.62, spec.depth - 0.62, 0.045, 0.08, 0.008),
      );
      const innerGlass = new THREE.Mesh(innerGlassGeo, glassMat);
      innerGlass.position.y = -0.095;
      contentTarget.add(innerGlass);
    } else {
      const deckGeo = trackGeo(
        createBeveledPlateGeometry(spec.width - 0.56, spec.depth - 0.56, 0.14, 0.1, 0.016),
      );
      const deck = new THREE.Mesh(deckGeo, ceramicMat);
      deck.position.y = -0.02;
      deck.castShadow = true;
      deck.receiveShadow = true;
      contentTarget.add(deck);

      const busGeo = trackGeo(
        createBeveledPlateGeometry(spec.width - 1.1, 0.68, 0.055, 0.06, 0.01),
      );
      const busPlate = new THREE.Mesh(busGeo, glassMat);
      busPlate.position.set(0, 0.075, 0.52);
      contentTarget.add(busPlate);

      const footGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 0.08, 24));
      for (const [fx, fz] of pinPositions) {
        const foot = new THREE.Mesh(footGeo, darkMetalMat);
        foot.position.set(fx * 0.86, -spec.thickness / 2 - 0.04, fz * 0.84);
        foot.castShadow = true;
        contentTarget.add(foot);
      }

      const bayGeo = trackGeo(new THREE.BoxGeometry(0.72, 0.05, 0.92));
      for (const bx of [-1.25, -0.42, 0.42, 1.25]) {
        const bay = new THREE.Mesh(bayGeo, aluminumMat);
        bay.position.set(bx, 0.068, -0.46);
        bay.castShadow = true;
        contentTarget.add(bay);
      }
    }
  });

  // Taut Signal Vermilion dependency beams spanning L03 <-> L04 <-> L05
  const threadGeo = trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 1, 10));
  const threadConfigs: readonly {
    fromIdx: number;
    toIdx: number;
    from: [number, number, number];
    to: [number, number, number];
  }[] = [
    { fromIdx: 2, toIdx: 3, from: [-1.18, -0.1, 0.58], to: [-1.32, 0.14, 0.65] },
    { fromIdx: 2, toIdx: 3, from: [0.08, -0.1, -0.42], to: [0.18, 0.12, -0.35] },
    { fromIdx: 2, toIdx: 3, from: [1.15, -0.1, 0.48], to: [1.3, 0.15, 0.6] },
    { fromIdx: 4, toIdx: 3, from: [-1.05, 0.12, -0.46], to: [-1.12, -0.14, -0.5] },
    { fromIdx: 4, toIdx: 3, from: [0.22, 0.12, 0.6], to: [0.06, -0.16, 0.52] },
    { fromIdx: 4, toIdx: 3, from: [1.2, 0.12, -0.32], to: [1.08, -0.13, -0.36] },
  ];

  for (const tc of threadConfigs) {
    const tMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: STUDIO_TOKENS.faultHex,
        emissive: STUDIO_TOKENS.faultHex,
        emissiveIntensity: 0.15,
        roughness: 0.32,
        metalness: 0.08,
        transparent: true,
        opacity: 0.0,
      }),
    );
    const mesh = new THREE.Mesh(threadGeo, tMat);
    mesh.visible = false;
    proceduralGroup.add(mesh);
    dependencyThreads.push({
      mesh,
      material: tMat,
      fromLayerIdx: tc.fromIdx,
      toLayerIdx: tc.toIdx,
      fromLocal: new THREE.Vector3(tc.from[0], tc.from[1], tc.from[2]),
      toLocal: new THREE.Vector3(tc.to[0], tc.to[1], tc.to[2]),
    });
  }

  // Razor-thin vertical Z-axis Laser Inspection Plane synchronized identically to `sharedWipeUniforms.uScanZ`
  const inspectionPlaneGroup = new THREE.Group();
  inspectionPlaneGroup.name = "world-space-scan-plane";
  inspectionPlaneGroup.visible = false;

  const laserSheetGeo = trackGeo(new THREE.PlaneGeometry(5.55, 1.32));
  const laserSheetMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#3F7CFF",
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  const laserSheet = new THREE.Mesh(laserSheetGeo, laserSheetMat);
  inspectionPlaneGroup.add(laserSheet);

  // Sharp glowing cobalt-white core hairline bar along the exact laser cut line
  const coreBeamGeo = trackGeo(new THREE.BoxGeometry(5.65, 0.028, 0.028));
  const coreBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.4, 1.85, 2.9),
      transparent: true,
      opacity: 0.96,
      toneMapped: false,
    }),
  );
  const coreBeam = new THREE.Mesh(coreBeamGeo, coreBeamMat);
  inspectionPlaneGroup.add(coreBeam);

  // Outer frame ticks on the vertical laser curtain
  const frameEdgeGeo = trackGeo(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(5.58, 1.32, 0.015)),
  );
  const frameEdgeMat = trackMat(
    new THREE.LineBasicMaterial({
      color: new THREE.Color(1.2, 1.65, 2.6),
      transparent: true,
      opacity: 0.72,
      toneMapped: false,
    }),
  );
  inspectionPlaneGroup.add(new THREE.LineSegments(frameEdgeGeo, frameEdgeMat));

  proceduralGroup.add(inspectionPlaneGroup);

  const gltfLoader = new GLTFLoader();

  const update = (
    progress: number,
    manualScanPhase: number | null,
    selectedLayerIdx: number | null,
    hoveredLayerIdx: number | null,
    timeSec: number,
  ) => {
    const fault = computeFaultState(progress, manualScanPhase);
    const scan = computeScanProgress(progress, manualScanPhase);
    const scanZ = computeScanWorldZ(scan);
    const morph = computeEnvironmentMorph(progress);
    const ripple = computeLockRipple(progress);
    const sepGlobal = computeLayerSeparation(progress, 0.2);

    const isManualScanning = manualScanPhase !== null && manualScanPhase >= 0 && manualScanPhase <= 1;
    const isScanWipeActive = isManualScanning || (progress >= 0.59 && progress <= 0.77);

    const activeWorld = computeActiveWorld(progress);
    const showVault = activeWorld === "vault" && !activeCustomModel;
    proceduralGroup.visible = !showVault && !activeCustomModel;
    interiorVaultGroup.visible = showVault;

    // Update World 2 (Interior Fault Vault)
    vaultRig.update(progress, manualScanPhase, timeSec);

    if (showVault) {
      return;
    }

    // Push identical world-space Z uniform to both the shader wipe and glowing plane mesh
    sharedWipeUniforms.uScanZ.value = scanZ;
    sharedWipeUniforms.uScanActive.value = isScanWipeActive ? 1.0 : 0.0;

    // 1. Update 5 strata vertical positions + asymmetric lateral X/Z shear (Shot 02)
    layerGroups.forEach((group, idx) => {
      const targetY = computeLayerY(progress, idx);
      const shear = computeLayerShear(progress, idx);
      const floatWave = Math.sin(timeSec * 0.9 + idx * 0.65) * 0.016 * sepGlobal;
      group.position.set(shear.x, targetY + floatWave, shear.z);

      const edgeMat = edgeHighlightMats[idx];
      if (edgeMat) {
        const isSelected = selectedLayerIdx === idx;
        const isHovered = hoveredLayerIdx === idx;
        edgeMat.opacity = isSelected ? 0.88 : isHovered ? 0.36 : 0.0;
      }
    });

    // 2. Layer 04 7° tilt & per-block synchronized Z-wipe alignment + dead fragment dissolve
    if (legacyTiltPivot) {
      legacyTiltPivot.rotation.set(fault.tiltRad * 0.38, fault.tiltRad * 0.22, fault.tiltRad);
    }

    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 3.4);
    const darkGlowBoost = 0.06 + morph.darkMix * 0.36;

    for (const block of faultBlocks) {
      // Local block transition triggers right as the laser curtain crosses its restPos.z!
      const localPass = smoothstep(
        block.restPos.z - 0.32,
        block.restPos.z + 0.28,
        scanZ,
      );

      if (block.isDead) {
        const d = isScanWipeActive || progress > 0.74 ? localPass : 0;
        block.mesh.visible = d < 0.98;
        block.mesh.position.set(
          block.restPos.x + block.detachDir.x * d * 1.1,
          block.restPos.y + block.detachDir.y * d * 0.85,
          block.restPos.z + block.detachDir.z * d * 1.1,
        );
        block.mesh.rotation.set(
          block.restRot.x + block.detachSpin.x * d,
          block.restRot.y + block.detachSpin.y * d,
          block.restRot.z + block.detachSpin.z * d,
        );
        const s = Math.max(0.01, 1 - d * 0.96);
        block.mesh.scale.setScalar(s);
        block.material.opacity = Math.max(0, 1 - d * 1.15);
        block.material.emissiveIntensity =
          (darkGlowBoost * 0.75 + pulse * 0.14 * morph.darkMix) * (1 - d);
      } else {
        // Core blocks smoothly settle from skewed offsets to 0° plumb right as laser sweeps over them
        const localAlign = isScanWipeActive || progress > 0.74 ? localPass : 0;
        const invA = 1 - localAlign;
        block.mesh.position.copy(block.restPos);
        block.mesh.rotation.set(
          block.restRot.x * invA,
          block.restRot.y * invA,
          block.restRot.z * invA,
        );

        // Fallback base color for pre-scan & post-scan outside the active shader wipe
        const postScan = progress > 0.74 ? 1 : isScanWipeActive ? localPass : 0;
        if (postScan < 0.5) {
          _tempColor.copy(_vermilionColor).lerp(_slateMidColor, postScan * 2);
        } else {
          _tempColor.copy(_slateMidColor).lerp(_cobaltColor, (postScan - 0.5) * 2);
        }
        if (progress > 0.86) {
          _tempColor.lerp(_aluminumColor, clamp((progress - 0.86) / 0.1, 0, 1) * 0.24);
        }
        block.material.color.copy(_tempColor);
        block.material.emissive.copy(
          postScan < 0.45 ? _vermilionColor : postScan > 0.55 ? _cobaltColor : _emissiveZero,
        );
        block.material.emissiveIntensity =
          (1 - postScan) * (darkGlowBoost + pulse * 0.16 * morph.darkMix) +
          postScan * (0.04 + morph.darkMix * 0.24 + ripple.intensity * 0.12);
      }
    }

    // Refresh world matrices before connecting taut dependency beams
    proceduralGroup.updateMatrixWorld(true);

    // 3. Taut vermilion dependency beams spanning L03 <-> L04 <-> L05
    for (const thread of dependencyThreads) {
      const fromGroup = layerGroups[thread.fromLayerIdx];
      const toGroup = layerGroups[thread.toLayerIdx];
      if (!fromGroup || !toGroup) continue;

      const tension = fault.threadTension;
      if (tension <= 0.015) {
        thread.mesh.visible = false;
        continue;
      }

      thread.mesh.visible = true;
      _vecA.copy(thread.fromLocal).applyMatrix4(fromGroup.matrixWorld);
      if (thread.toLayerIdx === 3 && legacyTiltPivot) {
        _vecB.copy(thread.toLocal).applyMatrix4(legacyTiltPivot.matrixWorld);
      } else {
        _vecB.copy(thread.toLocal).applyMatrix4(toGroup.matrixWorld);
      }

      proceduralGroup.worldToLocal(_vecA);
      proceduralGroup.worldToLocal(_vecB);

      _dir.subVectors(_vecB, _vecA);
      const len = _dir.length();
      if (len < 0.02) {
        thread.mesh.visible = false;
        continue;
      }
      thread.mesh.position.copy(_vecA).addScaledVector(_dir, 0.5);
      thread.mesh.scale.set(1, len, 1);
      _quat.setFromUnitVectors(_up, _dir.normalize());
      thread.mesh.quaternion.copy(_quat);

      const tPassed = smoothstep(thread.toLocal.z - 0.25, thread.toLocal.z + 0.25, scanZ);
      const colorMix = isScanWipeActive || progress > 0.74 ? tPassed : 0;
      if (colorMix < 0.5) {
        _tempColor.copy(_vermilionColor).lerp(_slateMidColor, colorMix * 2);
      } else {
        _tempColor.copy(_slateMidColor).lerp(_cobaltColor, (colorMix - 0.5) * 2);
      }
      thread.material.color.copy(_tempColor);
      thread.material.emissive.copy(_tempColor);
      thread.material.opacity = tension * (0.68 + morph.darkMix * 0.28);
      thread.material.emissiveIntensity =
        tension * (0.06 + morph.darkMix * 0.65 + pulse * 0.25 * morph.darkMix);
    }

    // 4. Visible vertical razor-thin Z-axis laser plane synced identically to uScanZ
    if (isScanWipeActive && layerGroups[3]) {
      inspectionPlaneGroup.visible = true;
      const baseL4Y = layerGroups[3].position.y;
      const fade = Math.sin(clamp(scan, 0, 1) * Math.PI);
      inspectionPlaneGroup.position.set(0, baseL4Y, scanZ);
      laserSheetMat.opacity = 0.06 + fade * 0.22;
      coreBeamMat.opacity = 0.4 + fade * 0.6;
      frameEdgeMat.opacity = 0.25 + fade * 0.65;
    } else {
      inspectionPlaneGroup.visible = false;
    }

    // 5. Cobalt edge-glint traveling down aligned aluminum chassis at compression lock (0.82–0.94)
    for (const strip of lockEdgeStrips) {
      if (!ripple.active) {
        strip.mat.opacity = 0;
        continue;
      }
      const dist = Math.abs(strip.normY - ripple.sweep);
      const wave = Math.max(0, 1 - dist / 0.28);
      strip.mat.opacity = wave * ripple.intensity * 0.95;
    }
  };

  const disposeObject = (obj: THREE.Object3D) => {
    obj.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => m.dispose());
      }
    });
  };

  const clearCustomGlb = () => {
    if (activeCustomModel) {
      customGlbWrapper.remove(activeCustomModel);
      disposeObject(activeCustomModel);
      activeCustomModel = null;
    }
    customGlbWrapper.visible = false;
    proceduralGroup.visible = true;
  };

  const loadCustomGlb = async (file: File): Promise<{ name: string; meshCount: number }> => {
    const buffer = await file.arrayBuffer();
    const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
      gltfLoader.parse(
        buffer,
        "",
        (parsed) => resolve(parsed),
        (err) => reject(err instanceof Error ? err : new Error("Failed to parse .glb file")),
      );
    });

    clearCustomGlb();

    const model = gltf.scene;
    let meshCount = 0;
    model.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        meshCount += 1;
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const targetScale = 4.2 / maxDim;

    model.scale.setScalar(targetScale);
    model.position.set(
      -center.x * targetScale,
      -box.min.y * targetScale + 0.35,
      -center.z * targetScale,
    );

    customGlbWrapper.add(model);
    activeCustomModel = model;
    proceduralGroup.visible = false;
    customGlbWrapper.visible = true;

    return { name: file.name, meshCount };
  };

  return {
    root,
    exteriorGroup: proceduralGroup,
    interiorVaultGroup,
    layerGroups,
    hitMeshes,
    inspectionPlaneGroup,
    update,
    getLayerWorldY: (index: number) => layerGroups[index]?.position.y ?? 1.0,
    loadCustomGlb,
    clearCustomGlb,
    hasCustomGlb: () => activeCustomModel !== null,
    dispose: () => {
      clearCustomGlb();
      vaultRig.dispose();
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
    },
  };
}
