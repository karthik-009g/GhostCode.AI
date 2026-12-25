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
  clamp,
  computeBuildingFocusCamera,
  computeLoopSeamFade,
  computePortraitFraming,
  computeVelocityRoll,
  lerp,
  sampleAtmosphere,
  warpProgress,
} from "@/lib/ghostcode/engineMath";
import { createArchitecturalEnvMap } from "@/lib/ghostcode/realisticShaders";
import { buildContinuousSpineWorld } from "@/lib/ghostcode/spineBuilder";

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
  autoplayMode: boolean;
  portraitMode: boolean;
  customGlb: CustomGlbOverride | null;
}

interface GhostCityCanvasProps {
  stateRef: React.MutableRefObject<GhostCityVisualState>;
  onReady: () => void;
  onSelectBuilding: (buildingId: string | null) => void;
  onHoverBuilding: (building: BuildingConfig | null) => void;
  onCameraUpdate: (pos: { x: number; z: number; heading: number }) => void;
  onPoseRequest?: (progress: number) => void;
  onLoopFade?: (opacity: number) => void;
}

interface GhostCodeDebugApi {
  pose: (progress: number) => void;
  flyTo: (buildingId: string | null) => void;
  triggerScan: () => void;
  restartLoop: () => void;
  getState: () => {
    progress: number;
    warpedProgress: number;
    selectedBuildingId: string | null;
    cameraPosition: [number, number, number];
    cameraTarget: [number, number, number];
    cameraFov: number;
    cameraRollDeg: number;
    xrayEnabled: boolean;
    dayMode: boolean;
    autoplayMode: boolean;
    portraitMode: boolean;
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
    uVignette: { value: 0.24 },
    uSaturation: { value: 0.94 },
    uContrast: { value: 1.03 },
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
    uniform float uVignette;
    uniform float uSaturation;
    uniform float uContrast;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec3 col = max(vec3(0.0), texture2D(tDiffuse, vUv).rgb);
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);
      col = mix(col, pow(col, vec3(uContrast)), 0.30);

      float dist = length(vUv - 0.5);
      float vig = smoothstep(0.98, 0.30, dist);
      col *= mix(1.0 - uVignette, 1.0, vig);

      float grain = (rand(vUv * 512.0 + fract(uTime)) - 0.5) * 0.011;
      col += grain;

      gl_FragColor = vec4(max(vec3(0.0), col), 1.0);
    }
  `,
};

// Concrete material color morph from Act 1 dusk shadow to Act 5 open daylight slate
const ACT1_CONCRETE = new THREE.Color("#4a4f57");
const ACT5_CONCRETE = new THREE.Color("#7f858e");
const DAY_CONCRETE = new THREE.Color("#d9d3c9");

const ACT1_SECONDARY = new THREE.Color("#363b42");
const ACT5_SECONDARY = new THREE.Color("#5f6670");
const DAY_SECONDARY = new THREE.Color("#bfb8ac");

const ACT1_BASALT = new THREE.Color("#20242a");
const ACT5_BASALT = new THREE.Color("#343942");
const DAY_BASALT = new THREE.Color("#484c54");

const AUTOPLAY_DURATION_SEC = 12.0;

/**
 * Samples FOV smoothly across waypoint table using smoothstep segments.
 */
function sampleWaypointFov(u: number): number {
  const wps = GHOSTCODE_CONFIG.waypoints;
  if (wps.length === 0) return 36;
  const p = clamp(u, 0, 1);
  if (p <= wps[0]!.t) return wps[0]!.fov;
  if (p >= wps[wps.length - 1]!.t) return wps[wps.length - 1]!.fov;
  for (let i = 0; i < wps.length - 1; i++) {
    const a = wps[i]!;
    const b = wps[i + 1]!;
    if (p <= b.t) {
      const k = clamp((p - a.t) / Math.max(b.t - a.t, 1e-5), 0, 1);
      const s = k * k * (3 - 2 * k);
      return lerp(a.fov, b.fov, s);
    }
  }
  return wps[wps.length - 1]!.fov;
}

export function GhostCityCanvas({
  stateRef,
  onReady,
  onSelectBuilding,
  onHoverBuilding,
  onCameraUpdate,
  onPoseRequest,
  onLoopFade,
}: GhostCityCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const callbacksRef = useRef({
    onReady,
    onSelectBuilding,
    onHoverBuilding,
    onCameraUpdate,
    onPoseRequest,
    onLoopFade,
  });
  callbacksRef.current = {
    onReady,
    onSelectBuilding,
    onHoverBuilding,
    onCameraUpdate,
    onPoseRequest,
    onLoopFade,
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

    const getViewportSize = () => ({
      width: Math.max(1, mount.clientWidth || window.innerWidth),
      height: Math.max(1, mount.clientHeight || window.innerHeight),
    });

    const { width, height } = getViewportSize();

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const bgColor = new THREE.Color("#0B0D10");
    scene.background = bgColor;
    const fog = new THREE.FogExp2("#0D1015", 0.0112);
    scene.fog = fog;

    const envTarget = createArchitecturalEnvMap(renderer);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.62;

    // Dual centripetal Catmull-Rom splines for camera position & lookAt target
    const posCurve = new THREE.CatmullRomCurve3(
      GHOSTCODE_CONFIG.waypoints.map(
        (w) => new THREE.Vector3(w.position[0], w.position[1], w.position[2]),
      ),
      false,
      "centripetal",
      0.5,
    );
    const targetCurve = new THREE.CatmullRomCurve3(
      GHOSTCODE_CONFIG.waypoints.map(
        (w) => new THREE.Vector3(w.target[0], w.target[1], w.target[2]),
      ),
      false,
      "centripetal",
      0.5,
    );

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.25, 420);

    // Build the single continuous 5-act architectural spine world
    const world = buildContinuousSpineWorld(stateRef.current.accentHex);
    scene.add(world.skyDome);
    scene.add(world.root);

    // 3-Point Architectural Lighting Rig morphing continuously across acts
    const hemiLight = new THREE.HemisphereLight(0x4b5b70, 0x1d1c1b, 0.78);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xe8b882, 1.65);
    keyLight.position.set(28, 30, 26);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 6;
    keyLight.shadow.camera.far = 160;
    keyLight.shadow.camera.left = -48;
    keyLight.shadow.camera.right = 48;
    keyLight.shadow.camera.top = 48;
    keyLight.shadow.camera.bottom = -48;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.04;
    scene.add(keyLight);
    scene.add(keyLight.target);

    const rimLight = new THREE.DirectionalLight(0xd8cab8, 0.65);
    rimLight.position.set(-22, 18, -190);
    scene.add(rimLight);

    // Restrained Aperture shaft bounce right behind the z=-50 vertical slit
    const slitPointLight = new THREE.PointLight(0xffdfba, 28, 42, 1.6);
    slitPointLight.position.set(0, 12, -52);
    scene.add(slitPointLight);

    // Soft Renewal basin warm pavilion glow
    const pavilionLight = new THREE.PointLight(0xffe0bc, 18, 34, 1.6);
    pavilionLight.position.set(-1.5, 4.2, -168);
    scene.add(pavilionLight);

    // Optional subtle architectural rain (disabled by default)
    const rainCount = 420;
    const rainGeo = new THREE.CylinderGeometry(0.012, 0.012, 1.5, 3);
    const rainMat = new THREE.MeshBasicMaterial({
      color: 0xc2d2e4,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    const rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, rainCount);
    rainMesh.frustumCulled = false;
    rainMesh.visible = false;
    scene.add(rainMesh);

    const rainSeeds: { ox: number; oy: number; oz: number; speed: number }[] = [];
    for (let i = 0; i < rainCount; i++) {
      rainSeeds.push({
        ox: (Math.sin(i * 12.9898) * 0.5) * 44,
        oy: ((i * 7.13) % 36),
        oz: (Math.cos(i * 4.1414) * 0.5) * 52,
        speed: 18 + (i % 9) * 1.4,
      });
    }

    // Restrained optical post-processing
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.floor(width / 2), Math.floor(height / 2)),
      0.14,
      0.34,
      0.88,
    );
    composer.addPass(bloomPass);
    const gradePass = new ShaderPass(CinematicGradeShader);
    composer.addPass(gradePass);
    composer.addPass(new OutputPass());

    // Precompile all shaders/materials at init so ZERO hitches occur mid-transition
    renderer.compile(scene, camera);

    // Scratch vectors & state
    const dummy = new THREE.Object3D();
    const tmpPos = new THREE.Vector3();
    const tmpTarget = new THREE.Vector3();
    const camPos = new THREE.Vector3();
    const camTarget = new THREE.Vector3();
    const lookDir = new THREE.Vector3();
    const upVec = new THREE.Vector3(0, 1, 0);
    const rollQuat = new THREE.Quaternion();
    const sunDir = new THREE.Vector3(0.45, 0.38, -0.81).normalize();
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2(0, 0);
    const pointerSmooth = new THREE.Vector2(0, 0);
    const buildingById = new Map(GHOSTCODE_CONFIG.buildings.map((b) => [b.id, b]));
    const tmpConcrete = new THREE.Color();
    const tmpSecondary = new THREE.Color();
    const tmpBasalt = new THREE.Color();

    let currentProgress = clamp(stateRef.current.progress, 0, 1);
    let prevProgress = currentProgress;
    let smoothedRoll = 0;
    let dayMix = stateRef.current.dayMode ? 1 : 0;
    let lastXray = false;
    let lastAccentHex = stateRef.current.accentHex;
    let lastHoveredId: string | null = null;
    let lastPointerMoveMs = 0;
    let lastTelemetryTime = 0;
    let loopElapsedSec = 0;
    let lastLoopFadeEmitted = -1;

    const isTouchDevice =
      typeof window !== "undefined" &&
      ("ontouchstart" in window || navigator.maxTouchPoints > 0);

    const applyXrayState = (enabled: boolean) => {
      for (const m of world.shellMeshes) {
        if (enabled) {
          m.material = world.materials.xrayShell;
        } else {
          const orig = world.originalMaterials.get(m);
          if (orig) m.material = orig;
        }
      }
    };

    const applyBrandAccent = (accentHex: string) => {
      world.materials.amberSeam.emissive.set(accentHex || "#e8b882");
    };
    applyBrandAccent(stateRef.current.accentHex);

    const syncAtmosphereAndMaterials = (p: number, mixVal: number, seamMist: number) => {
      const atmo = sampleAtmosphere(p, GHOSTCODE_CONFIG.chapters, mixVal);
      bgColor.set(atmo.skyHex);
      fog.color.set(atmo.fogHex);
      fog.density = atmo.fogDensity + seamMist * 0.022;

      keyLight.color.set(atmo.keyColorHex);
      keyLight.intensity = atmo.keyIntensity;
      hemiLight.color.set(atmo.fillColorHex);
      hemiLight.intensity = atmo.fillIntensity;

      // Key light gently elevates and sweeps toward golden grazing rim by Act 5 Renewal
      const elev = lerp(24, 42, p);
      const xOff = lerp(26, 36, p);
      const zOff = lerp(22, -24, p);
      keyLight.target.position.set(camTarget.x, 0, camTarget.z - 8);
      keyLight.position.set(camTarget.x + xOff, elev, camTarget.z + zOff);
      keyLight.target.updateMatrixWorld();

      sunDir
        .copy(keyLight.position)
        .sub(keyLight.target.position)
        .normalize();

      rimLight.intensity = lerp(0.55, 1.05, p);
      slitPointLight.intensity = lerp(34, 8, mixVal);
      pavilionLight.intensity = lerp(22, 6, mixVal);

      scene.environmentIntensity = lerp(0.56, 0.92, mixVal * 0.7 + p * 0.3);
      renderer.toneMappingExposure = lerp(1.02, 0.98, mixVal);

      // Restrained optical bloom (threshold >= 0.86, strength <= 0.20)
      bloomPass.threshold = lerp(0.88, 0.94, mixVal);
      bloomPass.strength = lerp(0.16, 0.05, mixVal);

      // Continuous concrete/basalt tonal evolution from Act 1 dusk -> Act 5 silver daylight
      tmpConcrete.copy(ACT1_CONCRETE).lerp(ACT5_CONCRETE, p).lerp(DAY_CONCRETE, mixVal);
      tmpSecondary.copy(ACT1_SECONDARY).lerp(ACT5_SECONDARY, p).lerp(DAY_SECONDARY, mixVal);
      tmpBasalt.copy(ACT1_BASALT).lerp(ACT5_BASALT, p).lerp(DAY_BASALT, mixVal);
      world.materials.concrete.color.copy(tmpConcrete);
      world.materials.concreteSecondary.color.copy(tmpSecondary);
      world.materials.basalt.color.copy(tmpBasalt);
      world.materials.amberSeam.emissiveIntensity = lerp(0.95, 0.14, mixVal);
      world.materials.daylightSlit.emissiveIntensity = lerp(0.92, 0.18, mixVal);

      world.materials.skyDomeMaterial.uniforms.uTopColor!.value.set(atmo.skyHex);
      world.materials.skyDomeMaterial.uniforms.uHorizonColor!.value.set(atmo.horizonHex);
      world.materials.skyDomeMaterial.uniforms.uFogColor!.value.set(atmo.fogHex);
      world.materials.skyDomeMaterial.uniforms.uAccentColor!.value.set(
        stateRef.current.accentHex || atmo.accentHex,
      );
      world.materials.skyDomeMaterial.uniforms.uDayMix!.value = mixVal;

      world.materials.waterMaterial.uniforms.uDayMix!.value = mixVal;
      world.materials.waterMaterial.uniforms.uSkyTop!.value.set(atmo.skyHex);
      world.materials.waterMaterial.uniforms.uSkyHorizon!.value.set(atmo.horizonHex);
      world.materials.waterMaterial.uniforms.uFogColor!.value.set(atmo.fogHex);
      world.materials.waterMaterial.uniforms.uFogDensity!.value = fog.density;
      world.materials.waterMaterial.uniforms.uAccentColor!.value.set(
        stateRef.current.accentHex || atmo.accentHex,
      );
      world.materials.waterMaterial.uniforms.uSunDir!.value.copy(sunDir);

      world.materials.terraceMaterial.uniforms.uDayMix!.value = mixVal;
      world.materials.terraceMaterial.uniforms.uSkyTop!.value.set(atmo.skyHex);
      world.materials.terraceMaterial.uniforms.uSkyHorizon!.value.set(atmo.horizonHex);
      world.materials.terraceMaterial.uniforms.uFogColor!.value.set(atmo.fogHex);
      world.materials.terraceMaterial.uniforms.uFogDensity!.value = fog.density;

      world.materials.slitLightShaftMaterial.uniforms.uOpacity!.value = lerp(0.18, 0.06, mixVal);

      gradePass.uniforms.uVignette!.value = lerp(0.24, 0.12, mixVal);
      gradePass.uniforms.uSaturation!.value = 0.94;
      gradePass.uniforms.uContrast!.value = lerp(1.04, 1.02, mixVal);
    };

    const poseImmediate = (p: number) => {
      const clamped = clamp(p, 0, 1);
      currentProgress = clamped;
      prevProgress = clamped;
      smoothedRoll = 0;
      dayMix = stateRef.current.dayMode ? 1 : 0;
      const warped = warpProgress(clamped);

      const size = getViewportSize();
      const isPortrait = stateRef.current.portraitMode || size.height > size.width;
      const framing = computePortraitFraming(sampleWaypointFov(warped), isPortrait);

      posCurve.getPointAt(warped, camPos);
      targetCurve.getPointAt(warped, camTarget);
      camPos.z += framing.zPullback;

      camera.position.copy(camPos);
      camera.fov = framing.fov;
      camera.updateProjectionMatrix();
      camera.up.set(0, 1, 0);
      camera.lookAt(camTarget);
      world.skyDome.position.copy(camPos);

      world.updateAlignment(clamped);
      syncAtmosphereAndMaterials(clamped, dayMix, 0);
      callbacksRef.current.onPoseRequest?.(clamped);
      composer.render();
    };

    const updatePointer = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointerNdc.y = -(((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
      lastPointerMoveMs = performance.now();
    };

    const handlePointerMove = (ev: PointerEvent) => {
      updatePointer(ev);
      if (isTouchDevice || stateRef.current.autoplayMode || !stateRef.current.entered) return;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(world.hitProxies, false);
      const hitId = (hits[0]?.object.userData?.buildingId as string | undefined) ?? null;
      if (hitId !== lastHoveredId) {
        lastHoveredId = hitId;
        callbacksRef.current.onHoverBuilding(hitId ? buildingById.get(hitId) ?? null : null);
      }
    };

    let downX = 0;
    let downY = 0;
    const handlePointerDown = (ev: PointerEvent) => {
      downX = ev.clientX;
      downY = ev.clientY;
    };

    const handlePointerUp = (ev: PointerEvent) => {
      if (!stateRef.current.entered || stateRef.current.autoplayMode) return;
      if (Math.hypot(ev.clientX - downX, ev.clientY - downY) > 8) return;
      updatePointer(ev);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(world.hitProxies, false);
      const hitId = (hits[0]?.object.userData?.buildingId as string | undefined) ?? null;
      if (hitId) {
        callbacksRef.current.onSelectBuilding(hitId);
      }
    };

    const handleResize = () => {
      const sz = getViewportSize();
      camera.aspect = sz.width / sz.height;
      camera.updateProjectionMatrix();
      renderer.setSize(sz.width, sz.height);
      composer.setSize(sz.width, sz.height);
      bloomPass.resolution.set(Math.floor(sz.width / 2), Math.floor(sz.height / 2));
    };

    const handleContextLost = (ev: Event) => {
      ev.preventDefault();
    };

    const restartLoop = () => {
      loopElapsedSec = 0;
      stateRef.current.progress = 0;
      poseImmediate(0);
    };

    const handleRestartKey = (ev: KeyboardEvent) => {
      if (ev.key.toLowerCase() === "r" && !ev.metaKey && !ev.ctrlKey && !ev.altKey) {
        const tag = (ev.target as HTMLElement | null)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        restartLoop();
      }
    };

    renderer.domElement.addEventListener("pointermove", handlePointerMove, { passive: true });
    renderer.domElement.addEventListener("pointerdown", handlePointerDown, { passive: true });
    renderer.domElement.addEventListener("pointerup", handlePointerUp, { passive: true });
    renderer.domElement.addEventListener("webglcontextlost", handleContextLost);
    window.addEventListener("resize", handleResize);
    window.addEventListener("keydown", handleRestartKey);

    window.__ghostcode = {
      pose: (progress: number) => {
        poseImmediate(progress);
      },
      flyTo: (buildingId: string | null) => {
        callbacksRef.current.onSelectBuilding(buildingId);
      },
      triggerScan: () => {
        // Subtle architectural seam pulse
        world.materials.amberSeam.emissiveIntensity = 1.4;
      },
      restartLoop,
      getState: () => ({
        progress: currentProgress,
        warpedProgress: warpProgress(currentProgress),
        selectedBuildingId: stateRef.current.selectedBuildingId,
        cameraPosition: [camera.position.x, camera.position.y, camera.position.z],
        cameraTarget: [camTarget.x, camTarget.y, camTarget.z],
        cameraFov: camera.fov,
        cameraRollDeg: THREE.MathUtils.radToDeg(smoothedRoll),
        xrayEnabled: stateRef.current.xrayEnabled,
        dayMode: stateRef.current.dayMode,
        autoplayMode: stateRef.current.autoplayMode,
        portraitMode: stateRef.current.portraitMode,
      }),
    };

    // Pose initial frame cleanly
    poseImmediate(stateRef.current.progress);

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
            timerId = window.setTimeout(onReadyFrame, 80);
          } else {
            timerId = window.setTimeout(poll, 35);
          }
        };
        timerId = window.setTimeout(poll, 35);
      } else {
        timerId = window.setTimeout(onReadyFrame, 100);
      }
    };

    const clock = new THREE.Clock();
    let readySignaled = false;

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      const st = stateRef.current;

      if (st.accentHex !== lastAccentHex) {
        lastAccentHex = st.accentHex;
        applyBrandAccent(st.accentHex);
      }

      if (st.xrayEnabled !== lastXray) {
        lastXray = st.xrayEnabled;
        applyXrayState(st.xrayEnabled);
      }

      // Deterministic 12s autoplay loop (when ?autoplay=1) vs scroll-driven damped progress
      let seamMist = 0;
      if (st.autoplayMode && st.entered && !st.selectedBuildingId) {
        loopElapsedSec = (loopElapsedSec + dt) % AUTOPLAY_DURATION_SEC;
        const loopPhase = loopElapsedSec / AUTOPLAY_DURATION_SEC;
        seamMist = computeLoopSeamFade(loopPhase);
        st.progress = loopPhase;
        currentProgress = loopPhase;
      } else if (st.reducedMotion) {
        currentProgress = clamp(st.progress, 0, 1);
      } else {
        // Single authoritative frame-rate-independent exponential damping (lambda = 4.5)
        currentProgress = THREE.MathUtils.damp(currentProgress, clamp(st.progress, 0, 1), 4.5, dt);
      }

      if (Math.abs(seamMist - lastLoopFadeEmitted) > 0.01) {
        lastLoopFadeEmitted = seamMist;
        callbacksRef.current.onLoopFade?.(seamMist);
      }

      // Progress velocity for gentle clamped banking roll (±2.5° max, settles to 0 when idle)
      const velocity = dt > 1e-4 ? (currentProgress - prevProgress) / dt : 0;
      prevProgress = currentProgress;
      const targetRoll =
        st.reducedMotion || st.selectedBuildingId
          ? 0
          : computeVelocityRoll(velocity * 1.4, 2.5);
      smoothedRoll = THREE.MathUtils.damp(smoothedRoll, targetRoll, 5.2, dt);

      const targetDay = st.dayMode ? 1 : 0;
      dayMix = THREE.MathUtils.damp(dayMix, targetDay, 4.0, dt);

      const warped = warpProgress(currentProgress);
      const size = getViewportSize();
      const isPortrait = st.portraitMode || size.height > size.width;
      const framing = computePortraitFraming(sampleWaypointFov(warped), isPortrait);

      const focusedBuilding = st.selectedBuildingId ? buildingById.get(st.selectedBuildingId) : undefined;
      if (focusedBuilding) {
        const focus = computeBuildingFocusCamera(focusedBuilding);
        tmpPos.set(focus.position.x, focus.position.y, focus.position.z);
        tmpTarget.set(focus.target.x, focus.target.y, focus.target.z);
      } else {
        posCurve.getPointAt(warped, tmpPos);
        targetCurve.getPointAt(warped, tmpTarget);
        tmpPos.z += framing.zPullback;
      }

      // Subtle fine-pointer parallax (disabled automatically under ?autoplay=1 or touch)
      const pointerActive =
        !isTouchDevice &&
        !st.autoplayMode &&
        !st.reducedMotion &&
        st.entered &&
        performance.now() - lastPointerMoveMs < 150;
      const px = pointerActive ? clamp(pointerNdc.x, -1, 1) : 0;
      const py = pointerActive ? clamp(pointerNdc.y, -1, 1) : 0;
      pointerSmooth.x = THREE.MathUtils.damp(pointerSmooth.x, px, 4.5, dt);
      pointerSmooth.y = THREE.MathUtils.damp(pointerSmooth.y, py, 4.5, dt);
      if (Math.abs(pointerSmooth.x) > 0.001 || Math.abs(pointerSmooth.y) > 0.001) {
        tmpTarget.x += pointerSmooth.x * 1.1;
        tmpTarget.y += pointerSmooth.y * 0.7;
      }

      const camLambda = st.reducedMotion ? 100 : st.autoplayMode ? 12.0 : focusedBuilding ? 4.5 : 6.0;
      camPos.x = THREE.MathUtils.damp(camPos.x, tmpPos.x, camLambda, dt);
      camPos.y = THREE.MathUtils.damp(camPos.y, tmpPos.y, camLambda, dt);
      camPos.z = THREE.MathUtils.damp(camPos.z, tmpPos.z, camLambda, dt);
      camTarget.x = THREE.MathUtils.damp(camTarget.x, tmpTarget.x, camLambda, dt);
      camTarget.y = THREE.MathUtils.damp(camTarget.y, tmpTarget.y, camLambda, dt);
      camTarget.z = THREE.MathUtils.damp(camTarget.z, tmpTarget.z, camLambda, dt);

      camera.position.copy(camPos);
      world.skyDome.position.copy(camPos);

      const desiredFov = focusedBuilding ? (isPortrait ? 46 : 38) : framing.fov;
      if (Math.abs(camera.fov - desiredFov) > 0.02) {
        camera.fov = THREE.MathUtils.damp(camera.fov, desiredFov, 4.8, dt);
        camera.updateProjectionMatrix();
      }

      // Apply lookAt + gentle roll around camera forward axis
      camera.up.set(0, 1, 0);
      camera.lookAt(camTarget);
      if (Math.abs(smoothedRoll) > 0.0002) {
        lookDir.subVectors(camTarget, camPos).normalize();
        rollQuat.setFromAxisAngle(lookDir, smoothedRoll);
        camera.up.copy(upVec).applyQuaternion(rollQuat);
        camera.lookAt(camTarget);
      }

      // Live Act 3 physical slab alignment
      world.updateAlignment(currentProgress);

      // Continuous atmosphere, lighting, water & material morph
      syncAtmosphereAndMaterials(currentProgress, dayMix, seamMist);

      // Water & sky subtle motion (paused under reduced motion)
      const shaderTime = st.reducedMotion ? 0 : elapsed;
      world.materials.waterMaterial.uniforms.uTime!.value = shaderTime;
      world.materials.skyDomeMaterial.uniforms.uTime!.value = shaderTime;
      world.materials.xrayShell.uniforms.uTime!.value = shaderTime;
      gradePass.uniforms.uTime!.value = shaderTime;

      // Optional rain streaks
      rainMesh.visible = st.rainEnabled;
      if (st.rainEnabled) {
        const speedMult = st.reducedMotion ? 0 : 1;
        for (let i = 0; i < rainCount; i++) {
          const rs = rainSeeds[i]!;
          const y = 36 - ((rs.oy + elapsed * rs.speed * speedMult) % 36);
          dummy.position.set(
            camera.position.x + rs.ox,
            y,
            camera.position.z - 18 + rs.oz * 0.55,
          );
          dummy.rotation.set(0, 0, 0.02);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          rainMesh.setMatrixAt(i, dummy.matrix);
        }
        rainMesh.instanceMatrix.needsUpdate = true;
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
        if (st.autoplayMode) {
          callbacksRef.current.onPoseRequest?.(currentProgress);
        }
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
      window.removeEventListener("keydown", handleRestartKey);

      composer.dispose();
      envTarget.dispose();
      rainGeo.dispose();
      rainMat.dispose();
      world.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [stateRef]);

  if (webglError) {
    return (
      <div className="absolute inset-0 z-0 flex items-center justify-center bg-[#0B0D10] px-6 text-center">
        <div className="max-w-md border border-[#f2eee7]/20 bg-[#14171c] p-8">
          <p className="font-mono-tabular text-xs uppercase tracking-[0.22em] text-[#e8b882]">
            {GHOSTCODE_CONFIG.brand.name}
          </p>
          <p className="mt-4 font-display text-2xl text-[#f2eee7]">{webglError}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="absolute inset-0 z-0 h-full w-full overflow-hidden bg-[#0B0D10]"
      aria-label="GhostCode 3D architectural spine viewport"
    />
  );
}
