"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

import { GHOSTCODE_CONFIG, type BuildingConfig } from "@/config/ghostcode.config";
import {
  buildCompositeTower,
  buildCurvedViaduct,
  buildDependencyConduit,
  buildDistantSkyline,
  buildDistrictPortal,
  buildGatewayVault,
  buildSkybridgeBetween,
  buildWaterfrontStreetscape,
  createSharedMaterials,
  type TowerRuntimeHandle,
} from "@/lib/ghostcode/architecturalBuilder";
import {
  clamp,
  computeBuildingFocusCamera,
  computeTowerGrowth,
  lerp,
  sampleAtmosphere,
  sampleCameraSpline,
} from "@/lib/ghostcode/engineMath";
import { createProceduralTexturePack } from "@/lib/ghostcode/proceduralTextures";
import { createArchitecturalEnvMap } from "@/lib/ghostcode/realisticShaders";

export interface CustomGlbOverride {
  buildingId: string;
  url: string | null;
  version: number;
}

export interface GhostCityVisualState {
  progress: number;
  selectedBuildingId: string | null;
  xrayEnabled: boolean;
  rainEnabled: boolean;
  dayMode: boolean;
  timelineYear: number;
  scanPulseCount: number;
  reducedMotion: boolean;
  entered: boolean;
  brandName: string;
  accentHex: string;
  customGlb: CustomGlbOverride | null;
}

interface GhostCityCanvasProps {
  stateRef: React.MutableRefObject<GhostCityVisualState>;
  onReady: () => void;
  onSelectBuilding: (buildingId: string | null) => void;
  onHoverBuilding: (building: BuildingConfig | null) => void;
  onCameraUpdate: (pos: { x: number; z: number; heading: number }) => void;
  onPoseRequest?: (progress: number) => void;
}

interface GhostCodeDebugApi {
  pose: (progress: number) => void;
  flyTo: (buildingId: string | null) => void;
  triggerScan: () => void;
  getState: () => {
    progress: number;
    selectedBuildingId: string | null;
    cameraPosition: [number, number, number];
    cameraTarget: [number, number, number];
    xrayEnabled: boolean;
    dayMode: boolean;
    timelineYear: number;
  };
}

declare global {
  interface Window {
    __ghostcode?: GhostCodeDebugApi;
  }
}

const CinematicGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uWarp: { value: 0 },
    uVignette: { value: 0.42 },
    uSaturation: { value: 0.84 },
    uContrast: { value: 1.09 },
    uDayMix: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uWarp;
    uniform float uVignette;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uDayMix;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);
      float ca = uWarp * 0.004 * dist;

      float r = texture2D(tDiffuse, vUv + centered * ca).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - centered * ca).b;
      vec3 col = max(vec3(0.0), vec3(r, g, b));

      // Filmic saturation control (removes neon/AI oversaturation)
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);

      // Gentle filmic S-curve contrast preserving deep shadow legibility
      vec3 toe = col * col / (col + 0.038);
      col = mix(col, pow(col, vec3(uContrast)) * 1.03, 0.35);
      col = max(col, toe * 0.3);

      // Subtle cinema split-toning: cool slate shadows, neutral-warm tungsten highlights
      float shadowMask = 1.0 - smoothstep(0.0, 0.36, luma);
      float highMask = smoothstep(0.28, 0.9, luma);
      vec3 shadowTint = mix(vec3(0.93, 0.98, 1.07), vec3(0.97, 0.99, 1.02), uDayMix);
      vec3 highTint = mix(vec3(1.05, 1.0, 0.93), vec3(1.02, 1.0, 0.97), uDayMix);
      col *= mix(vec3(1.0), shadowTint, shadowMask * 0.48);
      col *= mix(vec3(1.0), highTint, highMask * 0.38);

      // Refined optical radial vignette
      float vig = smoothstep(0.98, 0.24, dist);
      col *= mix(1.0 - uVignette, 1.0, vig);

      // Delicate 35mm film grain
      float grain = (rand(vUv * 640.0 + fract(uTime)) - 0.5) * 0.022;
      col += grain;

      gl_FragColor = vec4(max(vec3(0.0), col), 1.0);
    }
  `,
};

export function GhostCityCanvas({
  stateRef,
  onReady,
  onSelectBuilding,
  onHoverBuilding,
  onCameraUpdate,
  onPoseRequest,
}: GhostCityCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const callbacksRef = useRef({
    onReady,
    onSelectBuilding,
    onHoverBuilding,
    onCameraUpdate,
    onPoseRequest,
  });
  callbacksRef.current = {
    onReady,
    onSelectBuilding,
    onHoverBuilding,
    onCameraUpdate,
    onPoseRequest,
  };

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let disposed = false;
    let rafId = 0;
    let timerId = 0;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: "high-performance",
        alpha: false,
      });
    } catch {
      setWebglError(GHOSTCODE_CONFIG.brand.noWebGlMessage);
      callbacksRef.current.onReady();
      return;
    }

    const gl = renderer.getContext();
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    const glRendererName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : "";
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(
      glRendererName,
    );

    const width = mount.clientWidth || window.innerWidth;
    const height = Math.max(1, mount.clientHeight || window.innerHeight);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.84;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    mount.appendChild(renderer.domElement);

    // Scene, Fog & PBR IBL Environment
    const scene = new THREE.Scene();
    const bgColor = new THREE.Color("#03060c");
    scene.background = bgColor;
    const fog = new THREE.FogExp2("#070b14", 0.0048);
    scene.fog = fog;

    const envTarget = createArchitecturalEnvMap(renderer);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.45;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.25, 680);
    const initialPose = sampleCameraSpline(stateRef.current.progress, GHOSTCODE_CONFIG.waypoints);
    camera.position.set(initialPose.position.x, initialPose.position.y, initialPose.position.z);
    camera.lookAt(initialPose.target.x, initialPose.target.y, initialPose.target.z);

    // Studio-Grade Post-Processing Composer (Subtle Optical Bloom + Filmic Grade + ACES Output)
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.floor(width / 2), Math.floor(height / 2)),
      0.18,
      0.44,
      0.92,
    );
    composer.addPass(bloomPass);
    const gradePass = new ShaderPass(CinematicGradeShader);
    composer.addPass(gradePass);
    composer.addPass(new OutputPass());

    // Three-point moody architectural lighting rig
    const hemiLight = new THREE.HemisphereLight(0x354b68, 0x0b0d12, 0.38);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xe8cfa8, 1.48);
    keyLight.position.set(54, 88, 32);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 320;
    keyLight.shadow.camera.left = -95;
    keyLight.shadow.camera.right = 95;
    keyLight.shadow.camera.top = 95;
    keyLight.shadow.camera.bottom = -95;
    keyLight.shadow.bias = -0.0004;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xc99652, 0.52);
    rimLight.position.set(-55, 42, -210);
    scene.add(rimLight);

    // Restrained local practical pool lights (sculpted stone relief without hotspots)
    const pavilionLight = new THREE.PointLight(0xdfb47a, 11.5, 46, 1.55);
    pavilionLight.position.set(0, 12, 28);
    scene.add(pavilionLight);

    const cathedralLight = new THREE.PointLight(0xd49d56, 15, 72, 1.5);
    cathedralLight.position.set(-6, 36, -136);
    scene.add(cathedralLight);

    const breachHazardLight = new THREE.PointLight(0xb83c52, 14, 66, 1.55);
    breachHazardLight.position.set(-6, 16, -194);
    scene.add(breachHazardLight);

    const recoveryLight = new THREE.PointLight(0xe0b474, 15, 74, 1.5);
    recoveryLight.position.set(4, 24, -220);
    scene.add(recoveryLight);

    // Procedural 1024px PBR textures & shared materials
    const textures = createProceduralTexturePack(renderer.capabilities.getMaxAnisotropy());
    const materials = createSharedMaterials(textures);

    // 1. Rayleigh/Mie Atmospheric Sky Dome (wraps 360° horizon seamlessly)
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(480, 32, 20),
      materials.skyDomeMaterial,
    );
    scene.add(skyDome);

    // 2. Photoreal Rippling Fresnel Waterfront Bay + Raised Architectural Plaza Islands
    const groundGroup = new THREE.Group();
    const bayWater = new THREE.Mesh(
      new THREE.PlaneGeometry(540, 580, 1, 1),
      materials.waterMaterial,
    );
    bayWater.rotation.x = -Math.PI / 2;
    bayWater.position.set(0, -0.18, -110);
    groundGroup.add(bayWater);

    // Sculpted wet architectural granite district quays with stepped sea-walls & warm perimeter reveals
    const quayLightMat = new THREE.MeshBasicMaterial({ color: 0x8c6c45 });
    const plazaSpecs: Array<{ x: number; z: number; w: number; d: number }> = [
      { x: -24, z: -14, w: 30, d: 34 },
      { x: 22, z: -22, w: 28, d: 34 },
      { x: -22, z: -56, w: 46, d: 52 },
      { x: 24, z: -64, w: 36, d: 58 },
      { x: -16, z: -118, w: 58, d: 64 },
      { x: 28, z: -112, w: 34, d: 52 },
      { x: 4, z: -206, w: 72, d: 68 },
    ];
    for (const ps of plazaSpecs) {
      // Lower submerged stepped granite breakwater skirt
      const lowerSkirt = new THREE.Mesh(
        new THREE.BoxGeometry(ps.w + 1.2, 0.42, ps.d + 1.2),
        materials.basalt,
      );
      lowerSkirt.position.set(ps.x, -0.22, ps.z);
      groundGroup.add(lowerSkirt);

      // Main wet honed-granite plaza deck with rain puddles & paving slab joints
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(ps.w, 0.34, ps.d),
        materials.wetPlazaMaterial,
      );
      slab.position.set(ps.x, -0.02, ps.z);
      slab.receiveShadow = true;
      groundGroup.add(slab);

      // Brushed bronze quay coping rim + recessed warm water-level LED wash
      const rim = new THREE.Mesh(
        new THREE.BoxGeometry(ps.w + 0.24, 0.08, ps.d + 0.24),
        materials.bronze,
      );
      rim.position.set(ps.x, 0.16, ps.z);
      groundGroup.add(rim);

      const coveLight = new THREE.Mesh(
        new THREE.BoxGeometry(ps.w + 0.36, 0.04, ps.d + 0.36),
        quayLightMat,
      );
      coveLight.position.set(ps.x, 0.02, ps.z);
      groundGroup.add(coveLight);
    }
    scene.add(groundGroup);

    // 3. Open-Air Waterfront Pavilion & Reflecting Lagoon
    const vault = buildGatewayVault(textures, materials);
    scene.add(vault.group);

    // 4. Sweeping S-Curve Elevated Architectural Viaduct
    const viaduct = buildCurvedViaduct(materials);
    scene.add(viaduct.group);

    // 4b. Waterfront Promenade Streetscape Lamps
    scene.add(buildWaterfrontStreetscape(materials));

    // 5. 14 Landmark Multi-Part Parametric Skyscrapers (+ live GLB swap-in)
    const towers: TowerRuntimeHandle[] = [];
    const towerById = new Map<string, TowerRuntimeHandle>();
    const customGlbById = new Map<string, THREE.Object3D>();
    const originalMaterials = new WeakMap<THREE.Mesh, THREE.Material | THREE.Material[]>();
    const proxyMeshes: THREE.Object3D[] = [];

    const loadCustomGlbIntoTower = (handle: TowerRuntimeHandle, glbUrl: string | null) => {
      const existing = customGlbById.get(handle.config.id);
      if (existing) {
        handle.root.remove(existing);
        existing.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry?.dispose();
            if (Array.isArray(obj.material)) {
              for (const m of obj.material) m.dispose();
            } else if (obj.material) {
              obj.material.dispose();
            }
          }
        });
        customGlbById.delete(handle.config.id);
      }

      if (!glbUrl) {
        for (const m of handle.shellMeshes) m.visible = true;
        return;
      }

      void import("three/examples/jsm/loaders/GLTFLoader.js")
        .then(({ GLTFLoader }) => {
          if (disposed) return;
          const loader = new GLTFLoader();
          loader.load(
            glbUrl,
            (gltf) => {
              if (disposed) return;
              const model = gltf.scene;
              const box = new THREE.Box3().setFromObject(model);
              const size = new THREE.Vector3();
              const center = new THREE.Vector3();
              box.getSize(size);
              box.getCenter(center);

              const scaleFactor = handle.config.height / Math.max(size.y, 0.01);
              model.scale.setScalar(scaleFactor);
              model.position.set(
                -center.x * scaleFactor,
                -box.min.y * scaleFactor,
                -center.z * scaleFactor,
              );
              model.traverse((obj) => {
                if (obj instanceof THREE.Mesh) {
                  obj.castShadow = true;
                  obj.receiveShadow = true;
                }
              });

              for (const m of handle.shellMeshes) m.visible = false;
              handle.root.add(model);
              customGlbById.set(handle.config.id, model);
            },
            undefined,
            () => {
              for (const m of handle.shellMeshes) m.visible = true;
            },
          );
        })
        .catch(() => {
          for (const m of handle.shellMeshes) m.visible = true;
        });
    };

    for (const bConfig of GHOSTCODE_CONFIG.buildings) {
      const handle = buildCompositeTower(bConfig, textures, materials);
      for (const mesh of handle.shellMeshes) {
        originalMaterials.set(mesh, mesh.material);
      }
      towers.push(handle);
      towerById.set(bConfig.id, handle);
      proxyMeshes.push(handle.proxyMesh);
      scene.add(handle.root);

      if (bConfig.glbUrl) {
        loadCustomGlbIntoTower(handle, bConfig.glbUrl);
      }
    }

    // 6. Point-to-Point Architectural Glass Skybridges
    const bridgePairs: Array<[string, string, number, string]> = [
      ["edge-gateway", "cdn-prism", 18, "#d9a45b"],
      ["auth-citadel", "storefront-deck", 22, "#4cc9f0"],
      ["search-index", "billing-tower", 25, "#6ea8fe"],
      ["kernel-cathedral", "telemetry-observatory", 30, "#f0b464"],
    ];
    for (const [idA, idB, elev, col] of bridgePairs) {
      const a = towerById.get(idA)?.config;
      const b = towerById.get(idB)?.config;
      if (a && b) {
        scene.add(buildSkybridgeBetween(a, b, elev, col, materials));
      }
    }

    // 7. Curved Luminous Dependency Conduits
    for (const from of GHOSTCODE_CONFIG.buildings) {
      for (const targetId of from.dependencies) {
        const to = towerById.get(targetId)?.config;
        if (!to) continue;
        scene.add(buildDependencyConduit(from, to, materials));
      }
    }

    // 8. Angled Monumental District Portal
    const portal = buildDistrictPortal(
      GHOSTCODE_CONFIG.portalPosition,
      GHOSTCODE_CONFIG.portalRotationY,
      materials,
    );
    scene.add(portal);

    // 9. Rebrandable Holographic Architectural Sky-Billboards
    const billboardPlacements: Array<{
      pos: [number, number, number];
      rotY: number;
      matIdx: number;
    }> = [
      { pos: [-14, 18, -22], rotY: 0.42, matIdx: 0 },
      { pos: [12, 22, -52], rotY: -0.52, matIdx: 1 },
      { pos: [-18, 26, -112], rotY: 0.38, matIdx: 2 },
      { pos: [18, 17, -172], rotY: -0.45, matIdx: 3 },
    ];
    const billboardGeo = new THREE.PlaneGeometry(9.2, 4.6);
    for (const bp of billboardPlacements) {
      const mat = materials.billboardMaterials[bp.matIdx];
      if (!mat) continue;
      const board = new THREE.Mesh(billboardGeo, mat);
      board.position.set(bp.pos[0], bp.pos[1], bp.pos[2]);
      board.rotation.y = bp.rotY;
      scene.add(board);
    }

    // 10. 360-Degree Distant Horizon Skyline Ring
    const distantSkyline = buildDistantSkyline(materials);
    scene.add(distantSkyline);

    // 11. Crimson Health-Hazard Fog Sprites around Ghost Basin monoliths
    const hazardSprites: THREE.Sprite[] = [];
    const hazardSpriteMat = new THREE.SpriteMaterial({
      map: textures.fogSprite,
      color: 0xaa2e42,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ghostBuildings = GHOSTCODE_CONFIG.buildings.filter((b) => b.status !== "active");
    for (const gb of ghostBuildings) {
      for (let i = 0; i < 4; i++) {
        const sp = new THREE.Sprite(hazardSpriteMat);
        const angle = (i / 4) * Math.PI * 2;
        sp.position.set(
          gb.position[0] + Math.cos(angle) * 9,
          7 + i * 4.5,
          gb.position[1] + Math.sin(angle) * 9,
        );
        sp.scale.set(28, 18, 1);
        scene.add(sp);
        hazardSprites.push(sp);
      }
    }

    // 12. Gossamer-Fine Rain Streaks (toggleable via Controls or Preset)
    const rainCount = 340;
    const rainGeo = new THREE.BoxGeometry(0.01, 1.35, 0.01);
    const rainMat = new THREE.MeshBasicMaterial({
      color: 0xa8c2d8,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    const rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, rainCount);
    rainMesh.frustumCulled = false;
    const rainSeeds = Array.from({ length: rainCount }, (_, i) => {
      const s = Math.sin(i * 12.9898) * 43758.5453;
      const f1 = s - Math.floor(s);
      const s2 = Math.sin((i + 17) * 78.233) * 43758.5453;
      const f2 = s2 - Math.floor(s2);
      const s3 = Math.sin((i + 41) * 39.425) * 43758.5453;
      const f3 = s3 - Math.floor(s3);
      return {
        ox: (f1 - 0.5) * 56,
        oy: f2 * 40,
        oz: (f3 - 0.5) * 68,
        speed: 26 + f1 * 12,
      };
    });
    scene.add(rainMesh);

    // 13. Instanced Hyperspace Warp Streaks (portal plunge & high-speed dive)
    const warpCount = 120;
    const warpGeo = new THREE.BoxGeometry(0.03, 0.03, 1.0);
    const warpMat = new THREE.MeshBasicMaterial({
      color: 0xedf6ff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const warpMesh = new THREE.InstancedMesh(warpGeo, warpMat, warpCount);
    warpMesh.frustumCulled = false;
    const warpSeeds = Array.from({ length: warpCount }, (_, i) => {
      const angle = (i / warpCount) * Math.PI * 2 + (i % 7) * 0.19;
      const radius = 5.0 + (((i * 37) % 100) / 100) * 14.0;
      const zOff = (((i * 53) % 100) / 100) * 56;
      return { angle, radius, zOff };
    });
    scene.add(warpMesh);

    // 14. Spline-Following Curved Viaduct Traffic + High-Altitude Sky-Lane Craft
    const trafficCount = 44;
    const trafficGeo = new THREE.BoxGeometry(0.28, 0.12, 1.8);
    const trafficMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const trafficMesh = new THREE.InstancedMesh(trafficGeo, trafficMat, trafficCount);
    trafficMesh.frustumCulled = false;
    const trafficColor = new THREE.Color();
    for (let i = 0; i < trafficCount; i++) {
      trafficColor.set(i % 2 === 0 ? "#bfa074" : "#669eb8");
      trafficMesh.setColorAt(i, trafficColor);
    }
    if (trafficMesh.instanceColor) trafficMesh.instanceColor.needsUpdate = true;
    scene.add(trafficMesh);

    // 15. Expanding City-Wide Scan Pulse Shader Plane
    const scanPulseMat = new THREE.ShaderMaterial({
      uniforms: {
        uRadius: { value: -10 },
        uOrigin: { value: new THREE.Vector3(0, 0, -40) },
        uColor: { value: new THREE.Color("#4cc9f0") },
        uOpacity: { value: 0 },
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
        uniform float uRadius;
        uniform vec3 uOrigin;
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec3 vWorldPos;
        void main() {
          float dist = length(vWorldPos.xz - uOrigin.xz);
          float ring = exp(-pow((dist - uRadius) / 3.0, 2.0));
          float trail = smoothstep(uRadius - 22.0, uRadius, dist) * (1.0 - smoothstep(uRadius, uRadius + 1.5, dist)) * 0.22;
          float grid = smoothstep(0.95, 1.0, max(abs(sin(vWorldPos.x * 0.6)), abs(sin(vWorldPos.z * 0.6))));
          float alpha = (ring * 0.85 + trail + grid * ring * 0.45) * uOpacity;
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(uColor * (1.2 + ring * 0.9), alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const scanPlane = new THREE.Mesh(new THREE.PlaneGeometry(360, 420), scanPulseMat);
    scanPlane.rotation.x = -Math.PI / 2;
    scanPlane.position.set(0, 0.35, -110);
    scene.add(scanPlane);

    // Scratch objects (zero per-frame GC allocation)
    const dummy = new THREE.Object3D();
    const camPos = camera.position.clone();
    const camTarget = new THREE.Vector3(
      initialPose.target.x,
      initialPose.target.y,
      initialPose.target.z,
    );
    const desiredPos = new THREE.Vector3();
    const desiredTarget = new THREE.Vector3();
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2(99, 99);
    const pointerSmooth = new THREE.Vector2(0, 0);
    const tmpVecA = new THREE.Vector3();
    const tmpVecB = new THREE.Vector3();
    const tmpColorA = new THREE.Color();

    let dayMix = stateRef.current.dayMode ? 1 : 0;
    let smoothedProgress = stateRef.current.progress;
    let lastXray = false;
    let lastScanTrigger = stateRef.current.scanPulseCount;
    let lastBrandName = stateRef.current.brandName;
    let lastAccentHex = stateRef.current.accentHex;
    let lastCustomGlbVersion = stateRef.current.customGlb?.version ?? 0;
    let scanPulseAge = 99;
    let artifactSpinVelocity = 0.28;
    let lastHoveredId: string | null = null;
    let lastTelemetryTime = 0;

    const isTouchDevice =
      typeof window !== "undefined" &&
      ("ontouchstart" in window || navigator.maxTouchPoints > 0);

    const updatePointer = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointerNdc.y = -(((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
    };

    const handlePointerMove = (ev: PointerEvent) => {
      updatePointer(ev);
      if (isTouchDevice || !stateRef.current.entered) return;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(proxyMeshes, false);
      const hitId = (hits[0]?.object.userData?.buildingId as string | undefined) ?? null;
      if (hitId !== lastHoveredId) {
        lastHoveredId = hitId;
        const b = hitId ? towerById.get(hitId)?.config ?? null : null;
        callbacksRef.current.onHoverBuilding(b);
      }
    };

    let downX = 0;
    let downY = 0;
    const handlePointerDown = (ev: PointerEvent) => {
      downX = ev.clientX;
      downY = ev.clientY;
    };

    const handlePointerUp = (ev: PointerEvent) => {
      if (!stateRef.current.entered) return;
      if (Math.hypot(ev.clientX - downX, ev.clientY - downY) > 8) return;
      updatePointer(ev);
      raycaster.setFromCamera(pointerNdc, camera);

      const artifactHits = raycaster.intersectObject(vault.heroArtifact, true);
      if (artifactHits.length > 0) {
        artifactSpinVelocity = Math.min(artifactSpinVelocity + 5.2, 12.0);
        return;
      }

      const hits = raycaster.intersectObjects(proxyMeshes, false);
      const hitId = (hits[0]?.object.userData?.buildingId as string | undefined) ?? null;
      if (hitId) {
        const handle = towerById.get(hitId);
        if (handle) {
          handle.spinVelocity = 2.4;
          callbacksRef.current.onSelectBuilding(hitId);
        }
      }
    };

    const handleResize = () => {
      const w = mount.clientWidth || window.innerWidth;
      const h = Math.max(1, mount.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer.setSize(w, h);
      bloomPass.resolution.set(Math.floor(w / 2), Math.floor(h / 2));
    };

    const handleContextLost = (ev: Event) => {
      ev.preventDefault();
    };

    renderer.domElement.addEventListener("pointermove", handlePointerMove, { passive: true });
    renderer.domElement.addEventListener("pointerdown", handlePointerDown, { passive: true });
    renderer.domElement.addEventListener("pointerup", handlePointerUp, { passive: true });
    renderer.domElement.addEventListener("webglcontextlost", handleContextLost);
    window.addEventListener("resize", handleResize);

    window.__ghostcode = {
      pose: (progress: number) => {
        const p = clamp(progress, 0, 1);
        stateRef.current.progress = p;
        smoothedProgress = p;
        dayMix = stateRef.current.dayMode ? 1 : 0;
        callbacksRef.current.onPoseRequest?.(p);
        const s = sampleCameraSpline(p, GHOSTCODE_CONFIG.waypoints);
        camPos.set(s.position.x, s.position.y, s.position.z);
        camTarget.set(s.target.x, s.target.y, s.target.z);
        camera.position.copy(camPos);
        skyDome.position.copy(camPos);
        camera.fov = s.fov;
        camera.updateProjectionMatrix();
        camera.lookAt(camTarget);
        if (!stateRef.current.reducedMotion) {
          camera.rotation.z += s.bank;
        }
        const atmoNow = sampleAtmosphere(p, GHOSTCODE_CONFIG.chapters, dayMix);
        bgColor.set(atmoNow.skyHex);
        fog.color.set(atmoNow.fogHex);
        fog.density = atmoNow.fogDensity;
        keyLight.color.set(atmoNow.keyColorHex);
        keyLight.intensity = atmoNow.keyIntensity;
        hemiLight.color.set(atmoNow.fillColorHex);
        hemiLight.intensity = atmoNow.fillIntensity;
        scene.environmentIntensity = lerp(0.62, 1.05, dayMix);
        renderer.toneMappingExposure = lerp(0.96, 0.98, dayMix);
        bloomPass.strength = lerp(0.2, 0.08, dayMix);
        bloomPass.threshold = lerp(0.9, 0.95, dayMix);
        const acc = stateRef.current.accentHex || atmoNow.accentHex;
        materials.skyDomeMaterial.uniforms.uTopColor!.value.set(atmoNow.skyHex);
        materials.skyDomeMaterial.uniforms.uHorizonColor!.value.set(atmoNow.horizonHex);
        materials.skyDomeMaterial.uniforms.uAccentColor!.value.set(acc);
        materials.skyDomeMaterial.uniforms.uDayMix!.value = dayMix;
        materials.waterMaterial.uniforms.uDayMix!.value = dayMix;
        materials.waterMaterial.uniforms.uSkyTop!.value.set(atmoNow.skyHex);
        materials.waterMaterial.uniforms.uSkyHorizon!.value.set(atmoNow.horizonHex);
        materials.waterMaterial.uniforms.uFogColor!.value.set(atmoNow.fogHex);
        materials.waterMaterial.uniforms.uFogDensity!.value = atmoNow.fogDensity;
        materials.wetPlazaMaterial.uniforms.uDayMix!.value = dayMix;
        materials.wetPlazaMaterial.uniforms.uSkyTop!.value.set(atmoNow.skyHex);
        materials.wetPlazaMaterial.uniforms.uSkyHorizon!.value.set(atmoNow.horizonHex);
        materials.wetPlazaMaterial.uniforms.uFogColor!.value.set(atmoNow.fogHex);
        materials.distantSkylineMaterial.uniforms.uDayMix!.value = dayMix;
        materials.distantSkylineMaterial.uniforms.uFogColor!.value.set(atmoNow.fogHex);
        materials.distantSkylineMaterial.uniforms.uSkyHorizon!.value.set(atmoNow.horizonHex);
        for (const t of towers) {
          for (const gm of t.glassMaterials) {
            gm.uniforms.uDayMix!.value = dayMix;
            gm.uniforms.uSkyTop!.value.set(atmoNow.skyHex);
            gm.uniforms.uSkyHorizon!.value.set(atmoNow.horizonHex);
            gm.uniforms.uFogColor!.value.set(atmoNow.fogHex);
            gm.uniforms.uFogDensity!.value = atmoNow.fogDensity;
          }
        }
        gradePass.uniforms.uVignette!.value = lerp(0.34, 0.18, dayMix);
        gradePass.uniforms.uSaturation!.value = lerp(0.86, 0.92, dayMix);
        gradePass.uniforms.uContrast!.value = lerp(1.04, 1.02, dayMix);
        gradePass.uniforms.uDayMix!.value = dayMix;
        composer.render();
      },
      flyTo: (buildingId: string | null) => {
        callbacksRef.current.onSelectBuilding(buildingId);
      },
      triggerScan: () => {
        scanPulseAge = 0;
        scanPulseMat.uniforms.uOrigin!.value.set(camera.position.x, 0, camera.position.z - 14);
      },
      getState: () => ({
        progress: smoothedProgress,
        selectedBuildingId: stateRef.current.selectedBuildingId,
        cameraPosition: [camera.position.x, camera.position.y, camera.position.z],
        cameraTarget: [camTarget.x, camTarget.y, camTarget.z],
        xrayEnabled: stateRef.current.xrayEnabled,
        dayMode: stateRef.current.dayMode,
        timelineYear: stateRef.current.timelineYear,
      }),
    };

    const applyXrayState = (enabled: boolean) => {
      for (const t of towers) {
        t.coreMesh.visible = enabled;
        for (const m of t.shellMeshes) {
          if (enabled) {
            m.material = materials.xrayShell;
          } else {
            const orig = originalMaterials.get(m);
            if (orig) m.material = orig;
          }
        }
      }
    };

    const applyBrandAccentToScene = (brandName: string, accentHex: string) => {
      textures.updateBrandBillboards(brandName, accentHex);
      materials.portalMaterial.uniforms.uColorB!.value.set(accentHex);
      materials.bronze.color.set(accentHex).lerp(new THREE.Color("#a88b64"), 0.45);
    };

    // Initial billboard paint
    applyBrandAccentToScene(stateRef.current.brandName, stateRef.current.accentHex);

    const afterDraw = (onReadyFrame: () => void) => {
      if (!isSoftwareGl) {
        rafId = requestAnimationFrame(onReadyFrame);
        return;
      }
      if (gl instanceof WebGL2RenderingContext) {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          if (!sync || gl.clientWaitSync(sync, 0, 0) !== gl.TIMEOUT_EXPIRED) {
            if (sync) gl.deleteSync(sync);
            timerId = window.setTimeout(onReadyFrame, 90);
          } else {
            timerId = window.setTimeout(poll, 35);
          }
        };
        timerId = window.setTimeout(poll, 35);
      } else {
        timerId = window.setTimeout(onReadyFrame, 110);
      }
    };

    const clock = new THREE.Clock();
    let readySignaled = false;

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      const st = stateRef.current;

      // Live Brand Studio updates
      if (st.brandName !== lastBrandName || st.accentHex !== lastAccentHex) {
        lastBrandName = st.brandName;
        lastAccentHex = st.accentHex;
        applyBrandAccentToScene(st.brandName, st.accentHex);
      }

      // Live Custom .glb Asset Swap-In
      const glbVer = st.customGlb?.version ?? 0;
      if (st.customGlb && glbVer !== lastCustomGlbVersion) {
        lastCustomGlbVersion = glbVer;
        const targetTower = towerById.get(st.customGlb.buildingId);
        if (targetTower) {
          loadCustomGlbIntoTower(targetTower, st.customGlb.url);
        }
      }

      // Sync X-Ray mode
      if (st.xrayEnabled !== lastXray) {
        lastXray = st.xrayEnabled;
        applyXrayState(st.xrayEnabled);
      }

      // Sync Scan Pulse trigger
      if (st.scanPulseCount !== lastScanTrigger) {
        lastScanTrigger = st.scanPulseCount;
        scanPulseAge = 0;
        scanPulseMat.uniforms.uOrigin!.value.set(camera.position.x, 0, camera.position.z - 16);
      }

      // Smooth scroll progress & velocity
      const prevProgress = smoothedProgress;
      const progLerp = st.reducedMotion ? 0.35 : 1 - Math.exp(-dt * 5.8);
      smoothedProgress = lerp(smoothedProgress, st.progress, progLerp);
      const scrollVelocity = Math.abs(smoothedProgress - prevProgress) / Math.max(dt, 0.008);

      // Smooth Day/Night blend
      const targetDay = st.dayMode ? 1 : 0;
      dayMix = lerp(dayMix, targetDay, 1 - Math.exp(-dt * 3.8));

      // Atmosphere, Rayleigh Sky Dome, Water & Selective Bloom tuning
      const atmo = sampleAtmosphere(smoothedProgress, GHOSTCODE_CONFIG.chapters, dayMix);
      bgColor.set(atmo.skyHex);
      fog.color.set(atmo.fogHex);
      fog.density = atmo.fogDensity;
      keyLight.color.set(atmo.keyColorHex);
      keyLight.intensity = atmo.keyIntensity;
      hemiLight.color.set(atmo.fillColorHex);
      hemiLight.intensity = atmo.fillIntensity;
      rimLight.color.set(st.accentHex || atmo.accentHex);
      scene.environmentIntensity = lerp(0.62, 1.05, dayMix);
      renderer.toneMappingExposure = lerp(0.96, 0.98, dayMix);
      bloomPass.strength = lerp(0.2, 0.08, dayMix);
      bloomPass.threshold = lerp(0.9, 0.95, dayMix);

      const activeAccent = st.accentHex || atmo.accentHex;
      materials.skyDomeMaterial.uniforms.uTopColor!.value.set(atmo.skyHex);
      materials.skyDomeMaterial.uniforms.uHorizonColor!.value.set(atmo.horizonHex);
      materials.skyDomeMaterial.uniforms.uAccentColor!.value.set(activeAccent);
      materials.skyDomeMaterial.uniforms.uDayMix!.value = dayMix;
      materials.skyDomeMaterial.uniforms.uTime!.value = elapsed;

      // Update Photoreal Rippling Fresnel Bay Water Shader
      materials.waterMaterial.uniforms.uTime!.value = elapsed;
      materials.waterMaterial.uniforms.uDayMix!.value = dayMix;
      materials.waterMaterial.uniforms.uSkyTop!.value.set(atmo.skyHex);
      materials.waterMaterial.uniforms.uSkyHorizon!.value.set(atmo.horizonHex);
      materials.waterMaterial.uniforms.uFogColor!.value.set(atmo.fogHex);
      materials.waterMaterial.uniforms.uFogDensity!.value = atmo.fogDensity;
      materials.waterMaterial.uniforms.uAccentColor!.value.set(activeAccent);

      // Update Wet Granite Plaza & Illuminated Distant Metropolis Skyline Shaders
      materials.wetPlazaMaterial.uniforms.uDayMix!.value = dayMix;
      materials.wetPlazaMaterial.uniforms.uSkyTop!.value.set(atmo.skyHex);
      materials.wetPlazaMaterial.uniforms.uSkyHorizon!.value.set(atmo.horizonHex);
      materials.wetPlazaMaterial.uniforms.uFogColor!.value.set(atmo.fogHex);
      materials.wetPlazaMaterial.uniforms.uFogDensity!.value = atmo.fogDensity;
      materials.wetPlazaMaterial.uniforms.uAccentColor!.value.set(activeAccent);

      materials.distantSkylineMaterial.uniforms.uDayMix!.value = dayMix;
      materials.distantSkylineMaterial.uniforms.uFogColor!.value.set(atmo.fogHex);
      materials.distantSkylineMaterial.uniforms.uFogDensity!.value = atmo.fogDensity;
      materials.distantSkylineMaterial.uniforms.uSkyHorizon!.value.set(atmo.horizonHex);
      materials.distantSkylineMaterial.uniforms.uAccentColor!.value.set(activeAccent);

      // Non-linear choreographed camera flight vs Building Focus mode
      const splineSample = sampleCameraSpline(smoothedProgress, GHOSTCODE_CONFIG.waypoints);
      const focusedTower = st.selectedBuildingId ? towerById.get(st.selectedBuildingId) : undefined;

      if (focusedTower) {
        const focus = computeBuildingFocusCamera(focusedTower.config);
        desiredPos.set(focus.position.x, focus.position.y, focus.position.z);
        desiredTarget.set(focus.target.x, focus.target.y, focus.target.z);
      } else {
        desiredPos.set(
          splineSample.position.x,
          splineSample.position.y,
          splineSample.position.z,
        );
        desiredTarget.set(
          splineSample.target.x,
          splineSample.target.y,
          splineSample.target.z,
        );
      }

      // Damped pointer parallax tilt (off on touch or reduced motion)
      if (!isTouchDevice && !st.reducedMotion && st.entered) {
        const px = clamp(pointerNdc.x, -1, 1);
        const py = clamp(pointerNdc.y, -1, 1);
        pointerSmooth.x = lerp(pointerSmooth.x, px, 1 - Math.exp(-dt * 4.2));
        pointerSmooth.y = lerp(pointerSmooth.y, py, 1 - Math.exp(-dt * 4.2));
        desiredPos.x += pointerSmooth.x * 1.1;
        desiredPos.y += pointerSmooth.y * 0.55;
      }

      const camEase = st.reducedMotion ? 0.35 : 1 - Math.exp(-dt * (focusedTower ? 4.2 : 5.4));
      camPos.lerp(desiredPos, camEase);
      camTarget.lerp(desiredTarget, camEase);
      camera.position.copy(camPos);
      skyDome.position.copy(camPos);

      const targetFov = focusedTower ? 38 : splineSample.fov;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = lerp(camera.fov, targetFov, camEase);
        camera.updateProjectionMatrix();
      }
      camera.lookAt(camTarget);
      if (!focusedTower && !st.reducedMotion) {
        camera.rotation.z += splineSample.bank;
      }

      // Gateway Pavilion kinetic astrolabe with click-momentum damping
      vault.heroArtifact.rotation.y += dt * artifactSpinVelocity;
      vault.heroArtifact.rotation.x = Math.sin(elapsed * 0.65) * 0.22;
      artifactSpinVelocity = lerp(artifactSpinVelocity, 0.3, 1 - Math.exp(-dt * 1.4));

      for (const cone of vault.lightCones) {
        cone.rotation.y = Math.atan2(
          camera.position.x - cone.position.x,
          camera.position.z - cone.position.z,
        );
      }

      // Update GLSL shaders
      materials.xrayShell.uniforms.uTime!.value = elapsed;
      materials.portalMaterial.uniforms.uTime!.value = elapsed;
      for (const cm of materials.conduitMaterials) {
        cm.uniforms.uTime!.value = elapsed;
      }
      for (const bm of materials.billboardMaterials) {
        bm.uniforms.uTime!.value = elapsed;
      }

      // Update Towers: Commit Time-Lapse rise, dead-building flicker, focus highlight
      for (let i = 0; i < towers.length; i++) {
        const t = towers[i]!;
        const targetScale = computeTowerGrowth(
          t.config.commitYear,
          st.timelineYear,
          camera.position.z,
          t.config.position[1],
        );
        t.currentScaleY = lerp(t.currentScaleY, targetScale, 1 - Math.exp(-dt * 5.2));
        if (t.currentScaleY < 0.015) {
          t.root.visible = false;
        } else {
          t.root.visible = true;
          t.root.scale.set(1, t.currentScaleY, 1);
        }

        if (t.spinVelocity > 0.01) {
          t.coreMesh.rotation.y += dt * t.spinVelocity;
          t.spinVelocity *= Math.exp(-dt * 2.2);
        }
        const beaconScale = 0.88 + 0.24 * Math.sin(elapsed * 3.0 + i);
        t.beaconMesh.scale.setScalar(beaconScale);

        if (!st.xrayEnabled) {
          // Update 3D Interior Parallax Glass shaders (day/night balance, fog sync, dead-building flicker)
          let emissiveScale = t.baseEmissive;
          if (t.config.status !== "active") {
            const flicker =
              Math.sin(elapsed * 13.0 + i * 3.1) * Math.sin(elapsed * 3.4 + i) > 0.54
                ? 0.22
                : 1.0;
            emissiveScale = t.baseEmissive * flicker;
          } else if (st.selectedBuildingId === t.config.id) {
            emissiveScale = t.baseEmissive * 1.35;
          }

          for (const gm of t.glassMaterials) {
            gm.uniforms.uTime!.value = elapsed;
            gm.uniforms.uDayMix!.value = dayMix;
            gm.uniforms.uSkyTop!.value.set(atmo.skyHex);
            gm.uniforms.uSkyHorizon!.value.set(atmo.horizonHex);
            gm.uniforms.uFogColor!.value.set(atmo.fogHex);
            gm.uniforms.uFogDensity!.value = atmo.fogDensity;
            gm.uniforms.uAccentColor!.value.set(activeAccent);
            gm.uniforms.uEmissiveScale!.value = emissiveScale;
          }
        }
      }

      // Crimson hazard fog pulse
      breachHazardLight.intensity = (10 + 3.5 * Math.sin(elapsed * 2.2)) * lerp(1.0, 0.35, dayMix);
      for (let i = 0; i < hazardSprites.length; i++) {
        const sp = hazardSprites[i]!;
        sp.material.opacity = (0.13 + 0.05 * Math.sin(elapsed * 1.4 + i)) * lerp(1, 0.3, dayMix);
      }

      // Fine rain
      rainMesh.visible = st.rainEnabled;
      if (st.rainEnabled) {
        const rainSpeedScale = st.reducedMotion ? 0.25 : 1.0;
        for (let i = 0; i < rainCount; i++) {
          const rs = rainSeeds[i]!;
          const y = 38 - ((rs.oy + elapsed * rs.speed * rainSpeedScale) % 38);
          dummy.position.set(
            camera.position.x + rs.ox,
            y,
            camera.position.z - 22 + rs.oz * 0.65,
          );
          dummy.scale.set(1, 1, 1);
          dummy.rotation.set(0, 0, 0.03);
          dummy.updateMatrix();
          rainMesh.setMatrixAt(i, dummy.matrix);
        }
        rainMesh.instanceMatrix.needsUpdate = true;
      }

      // Hyperspace streaks & subtle chromatic aberration during portal / dive acceleration
      const warpFactor = st.reducedMotion
        ? 0
        : clamp(splineSample.warp * 0.85 + scrollVelocity * 1.5, 0, 1);
      gradePass.uniforms.uTime!.value = elapsed;
      gradePass.uniforms.uWarp!.value = warpFactor;
      gradePass.uniforms.uVignette!.value = lerp(0.34, 0.18, dayMix);
      gradePass.uniforms.uSaturation!.value = lerp(0.86, 0.92, dayMix);
      gradePass.uniforms.uContrast!.value = lerp(1.04, 1.02, dayMix);
      gradePass.uniforms.uDayMix!.value = dayMix;

      warpMat.opacity = warpFactor * 0.58;
      warpMesh.visible = warpFactor > 0.08;
      if (warpMesh.visible) {
        const streakLen = 1.8 + warpFactor * 11.5;
        for (let i = 0; i < warpCount; i++) {
          const ws = warpSeeds[i]!;
          const zTravel = ((ws.zOff + elapsed * (32 + warpFactor * 48)) % 56) - 46;
          dummy.position.set(
            camera.position.x + Math.cos(ws.angle) * ws.radius,
            camera.position.y + Math.sin(ws.angle) * ws.radius * 0.65,
            camera.position.z + zTravel,
          );
          dummy.scale.set(1, 1, streakLen);
          dummy.rotation.set(0, 0, 0);
          dummy.updateMatrix();
          warpMesh.setMatrixAt(i, dummy.matrix);
        }
        warpMesh.instanceMatrix.needsUpdate = true;
      }

      // Spline-following S-curve Viaduct traffic + elevated sky-lanes
      const trafficScale = st.reducedMotion ? 0.2 : 1.0;
      for (let i = 0; i < trafficCount; i++) {
        if (i < 24) {
          const dir = i % 2 === 0 ? 1 : -1;
          const u = (((i / 24 + elapsed * 0.028 * dir * trafficScale) % 1) + 1) % 1;
          viaduct.curve.getPointAt(u, tmpVecA);
          viaduct.curve.getTangentAt(u, tmpVecB);
          dummy.position.set(tmpVecA.x + dir * 1.15, tmpVecA.y + 0.55, tmpVecA.z);
          dummy.lookAt(tmpVecA.x + tmpVecB.x * dir, tmpVecA.y + 0.55 + tmpVecB.y * dir, tmpVecA.z + tmpVecB.z * dir);
          dummy.scale.set(1, 1, 1);
        } else {
          const laneIdx = i - 24;
          const dir = laneIdx % 2 === 0 ? -1 : 1;
          const x = dir * (16 + (laneIdx % 5) * 9);
          const y = 26 + (laneIdx % 4) * 7;
          let z = -220 + ((laneIdx * 23 + elapsed * 16 * dir * trafficScale) % 270);
          if (z < -230) z += 270;
          dummy.position.set(x, y, z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1.3);
        }
        dummy.updateMatrix();
        trafficMesh.setMatrixAt(i, dummy.matrix);
      }
      trafficMesh.instanceMatrix.needsUpdate = true;

      // Scan pulse shockwave
      if (scanPulseAge < 3.6) {
        scanPulseAge += dt;
        const tNorm = clamp(scanPulseAge / 3.6, 0, 1);
        scanPulseMat.uniforms.uRadius!.value = tNorm * 240;
        scanPulseMat.uniforms.uOpacity!.value = Math.sin(tNorm * Math.PI) * 0.85;
        tmpColorA.set(st.accentHex || atmo.accentHex);
        scanPulseMat.uniforms.uColor!.value.copy(tmpColorA);
        scanPlane.visible = true;
      } else {
        scanPlane.visible = false;
      }

      composer.render();

      if (!readySignaled) {
        readySignaled = true;
        callbacksRef.current.onReady();
      }

      if (elapsed - lastTelemetryTime > 0.08) {
        lastTelemetryTime = elapsed;
        const heading = Math.atan2(camTarget.x - camPos.x, camTarget.z - camPos.z);
        callbacksRef.current.onCameraUpdate({ x: camPos.x, z: camPos.z, heading });
      }

      afterDraw(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      delete window.__ghostcode;

      renderer.domElement.removeEventListener("pointermove", handlePointerMove);
      renderer.domElement.removeEventListener("pointerdown", handlePointerDown);
      renderer.domElement.removeEventListener("pointerup", handlePointerUp);
      renderer.domElement.removeEventListener("webglcontextlost", handleContextLost);
      window.removeEventListener("resize", handleResize);

      for (const t of towers) {
        for (const gm of t.glassMaterials) {
          gm.dispose();
        }
      }
      composer.dispose();
      envTarget.dispose();
      materials.dispose();
      textures.dispose();
      scanPulseMat.dispose();
      rainMat.dispose();
      warpMat.dispose();
      trafficMat.dispose();
      hazardSpriteMat.dispose();
      quayLightMat.dispose();

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            for (const m of obj.material) m.dispose();
          } else if (obj.material) {
            obj.material.dispose();
          }
        }
      });

      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [stateRef]);

  if (webglError) {
    return (
      <div className="fixed inset-0 z-0 flex items-center justify-center bg-[#060b16] px-6 text-center">
        <div className="max-w-md border border-[#f4efe6]/15 bg-[#0d1018] p-8">
          <p className="font-mono-tabular text-xs uppercase tracking-[0.22em] text-[#d9a45b]">
            {GHOSTCODE_CONFIG.brand.name}
          </p>
          <p className="mt-4 font-display text-2xl text-[#f4efe6]">{webglError}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="fixed inset-0 z-0 h-full w-full overflow-hidden bg-[#060b16]"
      aria-label="GhostCode 3D architectural city viewport"
    />
  );
}
