import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import Lenis from "lenis";
import {
  EXPLODE_JUMP_PROGRESS,
  LAYER_SPECS,
  STUDIO_TOKENS,
  type WorldMode,
} from "../config";
import {
  clamp,
  computeActiveAct,
  computeActiveWorld,
  computeAutoplayProgress,
  computeCinemaFx,
  computeEnvironmentMorph,
  computeExposureLift,
  computeHandheldDrift,
  computeHudOpacity,
  computeLockRecoilZ,
  computeLoopSeamOpacity,
  dampScalar,
  sampleCameraPose,
} from "./math";
import { buildOpticalStack, type StackAssembly } from "./stack";
import { buildStudioRig, type StudioRig } from "./studio";
import { createProceduralTextures, type ProceduralTextureSet } from "./textures";

export interface EngineCallbacks {
  onReady: () => void;
  onHudUpdate: (snapshot: {
    progress: number;
    actIndex: number;
    hudOpacity: number;
    loopSeamOpacity: number;
    transitionPulse: number;
    exposureFlood: number;
    world: WorldMode;
    theme: "light" | "dark";
    isScanning: boolean;
  }) => void;
  onLayerSelect: (layerIndex: number | null) => void;
  onContextLost: (lost: boolean) => void;
}

export interface EngineOptions {
  hudHidden: boolean;
  isPortrait: boolean;
  autoplay: boolean;
  prefersReducedMotion: boolean;
}

export interface GhostCodeDebugHandle {
  setProgress: (p: number) => void;
  explode: () => void;
  scan: () => void;
  selectLayer: (index: number | null) => void;
  restartLoop: () => void;
  getState: () => {
    progress: number;
    targetProgress: number;
    actId: string;
    world: WorldMode;
    theme: "light" | "dark";
    darkMix: number;
    transitionPulse: number;
    exposure: number;
    rollDeg: number;
    isPortrait: boolean;
    autoplay: boolean;
    selectedLayer: number | null;
    isSoftwareGl: boolean;
    isScanning: boolean;
    cameraFov: number;
    cameraPosition: [number, number, number];
  };
}

declare global {
  interface Window {
    __ghostcodeStack?: GhostCodeDebugHandle;
  }
}

/**
 * Unified CinemaPass post-processing shader:
 * - Subtle radial blur + chromatic dispersion strictly during Shot 03 Portal Dive (0.38–0.44)
 *   and Shot 05 Whip-Glide (0.68–0.73). Zero blur at rest.
 * - Restrained 35mm fine grain (0.012) and subtle cinema vignette (0.18 vault / 0.06 daylight).
 */
const CinemaPassShader = {
  uniforms: {
    tDiffuse: { value: null },
    uChromaticAberration: { value: 0.0 },
    uRadialBlur: { value: 0.0 },
    uGrain: { value: 0.012 },
    uVignette: { value: 0.06 },
    uTime: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uChromaticAberration;
    uniform float uRadialBlur;
    uniform float uGrain;
    uniform float uVignette;
    uniform float uTime;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);
      vec3 col;

      if (uRadialBlur > 0.0005 || uChromaticAberration > 0.0005) {
        vec2 dir = centered * uRadialBlur;
        vec2 ca = centered * uChromaticAberration;
        vec3 acc = vec3(0.0);
        for (int i = 0; i < 5; i++) {
          float fi = float(i) / 4.0;
          vec2 uvSample = clamp(vUv - dir * fi, 0.0, 1.0);
          float r = texture2D(tDiffuse, clamp(uvSample + ca, 0.0, 1.0)).r;
          float g = texture2D(tDiffuse, uvSample).g;
          float b = texture2D(tDiffuse, clamp(uvSample - ca, 0.0, 1.0)).b;
          acc += vec3(r, g, b);
        }
        col = acc / 5.0;
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      // Gentle optical vignette
      float vig = 1.0 - smoothstep(0.32, 0.88, dist) * uVignette * 2.2;
      col *= vig;

      // Restrained 35mm fine grain
      float n = (rand(vUv * 512.0 + vec2(uTime * 1.7, uTime * 2.3)) - 0.5) * uGrain;
      col += n;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2") ?? probe.getContext("webgl");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const rendererStr = String(
      gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
    );
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return true;
  }
}

export class GhostCodeEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  private readonly options: EngineOptions;
  private readonly isSoftwareGl: boolean;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly textures: ProceduralTextureSet;
  private readonly studio: StudioRig;
  private readonly stack: StackAssembly;

  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private cinemaPass: ShaderPass | null = null;
  private lenis: Lenis | null = null;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2(99, 99);
  private readonly pointerTarget = new THREE.Vector2(0, 0);
  private readonly pointerCurrent = new THREE.Vector2(0, 0);

  private readonly desiredCamPos = new THREE.Vector3();
  private readonly desiredCamTarget = new THREE.Vector3();
  private readonly smoothCamPos = new THREE.Vector3();
  private readonly smoothCamTarget = new THREE.Vector3();
  private readonly forwardVec = new THREE.Vector3();

  private targetProgress = 0;
  private currentProgress = 0;
  private lastWorld: WorldMode = "exterior";
  private smoothFov = 24;
  private smoothRollRad = 0;
  private selectedLayerIdx: number | null = null;
  private hoveredLayerIdx: number | null = null;

  private manualScanActive = false;
  private manualScanStartSec = 0;
  private readonly manualScanDurationSec = 2.6;

  private loopStartSec = 0;
  private elapsedSec = 0;
  private lastTickMs = 0;
  private lastHudEmitMs = 0;
  private lastProgressBucket = -1;

  private frameId = 0;
  private isDisposed = false;
  private resizeObserver: ResizeObserver | null = null;
  private pointerDownPos = { x: 0, y: 0 };

  constructor(
    container: HTMLElement,
    options: EngineOptions,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.options = options;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: "high-performance",
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = STUDIO_TOKENS.exposureBase;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.setAttribute("aria-hidden", "true");
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();

    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    const initialPose = sampleCameraPose(0, this.options.isPortrait);
    this.smoothFov = initialPose.fov;
    this.smoothRollRad = initialPose.rollRad;
    this.lastWorld = initialPose.world;

    this.camera = new THREE.PerspectiveCamera(initialPose.fov, width / height, 0.1, 160);
    this.camera.position.set(...initialPose.position);
    this.camera.lookAt(...initialPose.target);
    this.smoothCamPos.copy(this.camera.position);
    this.smoothCamTarget.set(...initialPose.target);

    this.textures = createProceduralTextures(
      this.renderer.capabilities.getMaxAnisotropy(),
    );
    this.studio = buildStudioRig(
      this.renderer,
      this.scene,
      this.textures,
      this.isSoftwareGl,
    );
    this.stack = buildOpticalStack(this.textures, this.isSoftwareGl);
    this.scene.add(this.stack.root);

    this.renderer.setSize(width, height, false);

    // Unified GPU post-processing: restrained optical bloom + CinemaPass
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.setSize(width, height);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        STUDIO_TOKENS.bloomStrength,
        STUDIO_TOKENS.bloomRadius,
        STUDIO_TOKENS.bloomThreshold,
      );
      this.composer.addPass(this.bloomPass);
      this.cinemaPass = new ShaderPass(CinemaPassShader);
      this.composer.addPass(this.cinemaPass);
      this.composer.addPass(new OutputPass());
    }

    // Precompile BOTH exteriorGroup and interiorVaultGroup at startup for zero-hitch world swaps
    this.stack.exteriorGroup.visible = true;
    this.stack.interiorVaultGroup.visible = true;
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Restore exact Frame 0 state
    this.studio.update(0, 0, this.stack.getLayerWorldY(4));
    this.stack.update(0, null, null, null, 0);

    this.initScroll();
    this.bindEvents();
    this.registerDebugHandle();

    this.renderOnce();
    this.callbacks.onReady();

    this.lastTickMs = performance.now();
    this.loopStartSec = this.lastTickMs / 1000;
    this.scheduleNextFrame();
  }

  private initScroll(): void {
    if (this.options.autoplay) return;
    this.lenis = new Lenis({
      lerp: STUDIO_TOKENS.lenisLerp,
      smoothWheel: true,
      syncTouch: true,
    });
    this.lenis.on("scroll", () => this.syncScrollProgress());
    this.syncScrollProgress();
  }

  private syncScrollProgress(): void {
    const maxScroll = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight,
    );
    this.targetProgress = clamp(window.scrollY / maxScroll, 0, 1);
  }

  private bindEvents(): void {
    const canvas = this.renderer.domElement;
    canvas.addEventListener("pointermove", this.handlePointerMove);
    canvas.addEventListener("pointerdown", this.handlePointerDown);
    canvas.addEventListener("pointerup", this.handlePointerUp);
    canvas.addEventListener("webglcontextlost", this.handleContextLost, false);
    canvas.addEventListener("webglcontextrestored", this.handleContextRestored, false);
    window.addEventListener("resize", this.handleResize);
    window.addEventListener("scroll", this.handleNativeScroll, { passive: true });

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
  }

  private handleNativeScroll = (): void => {
    if (this.options.autoplay) return;
    this.syncScrollProgress();
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.pointerNdc.set(nx, ny);

    if (!this.options.autoplay && !this.options.prefersReducedMotion) {
      this.pointerTarget.set(clamp(nx, -1, 1), clamp(ny, -1, 1));
    }

    if (
      !this.stack.hasCustomGlb() &&
      computeActiveWorld(this.currentProgress) === "exterior"
    ) {
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      const hits = this.raycaster.intersectObjects(this.stack.hitMeshes, false);
      const first = hits[0];
      const nextHover =
        first && typeof first.object.userData.layerIndex === "number"
          ? (first.object.userData.layerIndex as number)
          : null;
      this.hoveredLayerIdx = nextHover;
      this.renderer.domElement.style.cursor = nextHover !== null ? "pointer" : "default";
    } else {
      this.hoveredLayerIdx = null;
      this.renderer.domElement.style.cursor = "default";
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (
      this.stack.hasCustomGlb() ||
      computeActiveWorld(this.currentProgress) === "vault"
    ) {
      return;
    }
    const moveDist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y,
    );
    if (moveDist > 6) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.pointerNdc.set(nx, ny);

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.stack.hitMeshes, false);
    const first = hits[0];
    if (first && typeof first.object.userData.layerIndex === "number") {
      this.selectLayer(first.object.userData.layerIndex as number);
    } else if (this.selectedLayerIdx !== null) {
      this.selectLayer(null);
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private handleContextRestored = (): void => {
    this.callbacks.onContextLost(false);
    this.renderOnce();
  };

  private handleResize = (): void => {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    if (this.composer) this.composer.setSize(width, height);
    if (this.bloomPass) this.bloomPass.resolution.set(width, height);
  };

  private registerDebugHandle(): void {
    window.__ghostcodeStack = {
      setProgress: (p: number) => this.jumpToProgress(p, true),
      explode: () => this.jumpToExplode(),
      scan: () => this.triggerScan(),
      selectLayer: (index: number | null) => this.selectLayer(index),
      restartLoop: () => this.restartLoop(),
      getState: () => {
        const morph = computeEnvironmentMorph(this.currentProgress);
        const fx = computeCinemaFx(this.currentProgress);
        return {
          progress: this.currentProgress,
          targetProgress: this.targetProgress,
          actId: computeActiveAct(this.currentProgress).id,
          world: morph.world,
          theme: morph.theme,
          darkMix: morph.darkMix,
          transitionPulse: fx.portalPulse + fx.whipPulse,
          exposure: this.renderer.toneMappingExposure,
          rollDeg: (this.smoothRollRad * 180) / Math.PI,
          isPortrait: this.options.isPortrait,
          autoplay: this.options.autoplay,
          selectedLayer: this.selectedLayerIdx,
          isSoftwareGl: this.isSoftwareGl,
          isScanning: this.manualScanActive,
          cameraFov: this.camera.fov,
          cameraPosition: [
            this.camera.position.x,
            this.camera.position.y,
            this.camera.position.z,
          ],
        };
      },
    };
  }

  public jumpToProgress(progress: number, immediate = false): void {
    const p = clamp(progress, 0, 1);
    this.targetProgress = p;
    if (immediate) {
      this.currentProgress = p;
      const effectivePortrait = this.options.isPortrait || this.camera.aspect < 0.72;
      const pose = sampleCameraPose(p, effectivePortrait);
      this.lastWorld = pose.world;
      this.smoothCamPos.set(...pose.position);
      this.smoothCamTarget.set(...pose.target);
      this.smoothFov = pose.fov;
      this.smoothRollRad = pose.rollRad;
      this.applyCameraPose();
    }

    const maxScroll = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight,
    );
    const targetScrollY = p * maxScroll;

    if (this.lenis) {
      this.lenis.scrollTo(targetScrollY, {
        immediate: immediate || this.options.prefersReducedMotion,
        duration: immediate ? 0 : 1.05,
      });
    } else {
      window.scrollTo({
        top: targetScrollY,
        behavior: immediate ? "auto" : "smooth",
      });
    }
  }

  public jumpToExplode(): void {
    this.selectLayer(null);
    this.jumpToProgress(EXPLODE_JUMP_PROGRESS, false);
  }

  public triggerScan(): void {
    if (this.targetProgress < 0.48 || this.targetProgress > 0.8) {
      this.jumpToProgress(0.7, false);
    }
    this.manualScanActive = true;
    this.manualScanStartSec = this.elapsedSec;
  }

  public restartLoop(): void {
    this.loopStartSec = performance.now() / 1000;
    this.targetProgress = 0;
    this.currentProgress = 0;
    this.manualScanActive = false;
    this.selectedLayerIdx = null;
    this.callbacks.onLayerSelect(null);
    if (!this.options.autoplay) {
      this.jumpToProgress(0, true);
    }
  }

  public selectLayer(index: number | null): void {
    if (index === this.selectedLayerIdx) return;
    this.selectedLayerIdx = index;
    this.callbacks.onLayerSelect(index);
  }

  public async loadCustomGlb(file: File): Promise<{ name: string; meshCount: number }> {
    const info = await this.stack.loadCustomGlb(file);
    this.selectLayer(null);
    return info;
  }

  public clearCustomGlb(): void {
    this.stack.clearCustomGlb();
  }

  private applyCameraPose(): void {
    this.camera.position.copy(this.smoothCamPos);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.smoothCamTarget);
    // Apply authored Dutch-angle camera roll cleanly around view axis (0° -> 11° -> 0°)
    if (Math.abs(this.smoothRollRad) > 0.0005) {
      this.forwardVec
        .subVectors(this.smoothCamTarget, this.smoothCamPos)
        .normalize();
      this.camera.rotateOnWorldAxis(this.forwardVec, this.smoothRollRad);
    }
    if (Math.abs(this.camera.fov - this.smoothFov) > 0.02) {
      this.camera.fov = this.smoothFov;
      this.camera.updateProjectionMatrix();
    }
  }

  private renderOnce(): void {
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === "function") {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.isDisposed) return;
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 90);
    }
  }

  private scheduleNextFrame(): void {
    if (this.isDisposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.isDisposed) return;

    const nowMs = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastTickMs) / 1000));
    this.lastTickMs = nowMs;
    this.elapsedSec += dt;

    if (this.lenis) {
      this.lenis.raf(nowMs);
    }

    let loopSeamOpacity = 0;
    if (this.options.autoplay) {
      const loopElapsed = nowMs / 1000 - this.loopStartSec;
      this.targetProgress = computeAutoplayProgress(
        loopElapsed,
        STUDIO_TOKENS.autoplayDurationSec,
      );
      this.currentProgress = this.targetProgress;
      loopSeamOpacity = computeLoopSeamOpacity(
        loopElapsed,
        STUDIO_TOKENS.autoplayDurationSec,
      );
    } else {
      this.currentProgress = dampScalar(
        this.currentProgress,
        this.targetProgress,
        STUDIO_TOKENS.progressDampLambda,
        dt,
      );
    }

    let manualScanPhase: number | null = null;
    if (this.manualScanActive) {
      const rawPhase = (this.elapsedSec - this.manualScanStartSec) / this.manualScanDurationSec;
      if (rawPhase >= 1.0) {
        this.manualScanActive = false;
        manualScanPhase = null;
      } else {
        manualScanPhase = clamp(rawPhase, 0, 1);
      }
    }

    const activeWorld = computeActiveWorld(this.currentProgress);
    const worldChanged = activeWorld !== this.lastWorld;
    if (worldChanged) {
      this.lastWorld = activeWorld;
      if (activeWorld === "vault" && this.selectedLayerIdx !== null) {
        this.selectedLayerIdx = null;
        this.callbacks.onLayerSelect(null);
      }
    }

    // Update both worlds & lighting rig
    this.stack.update(
      this.currentProgress,
      manualScanPhase,
      this.selectedLayerIdx,
      this.hoveredLayerIdx,
      this.elapsedSec,
    );
    this.studio.update(
      this.currentProgress,
      this.elapsedSec,
      this.stack.getLayerWorldY(4),
    );

    // Shot 06 Daylight Exposure Flood (1.04 -> 1.45 -> 1.04 across 0.83–0.87)
    const exposure = computeExposureLift(this.currentProgress);
    this.renderer.toneMappingExposure = exposure;
    const exposureFlood = clamp(
      (exposure - STUDIO_TOKENS.exposureBase) /
        (STUDIO_TOKENS.exposurePeak - STUDIO_TOKENS.exposureBase),
      0,
      1,
    );

    // Unified CinemaPass uniforms
    const fx = computeCinemaFx(this.currentProgress);
    if (this.cinemaPass) {
      if (this.cinemaPass.uniforms.uChromaticAberration) {
        this.cinemaPass.uniforms.uChromaticAberration.value = fx.chromaticAberration;
      }
      if (this.cinemaPass.uniforms.uRadialBlur) {
        this.cinemaPass.uniforms.uRadialBlur.value = fx.radialBlur;
      }
      if (this.cinemaPass.uniforms.uGrain) {
        this.cinemaPass.uniforms.uGrain.value = fx.grain;
      }
      if (this.cinemaPass.uniforms.uVignette) {
        this.cinemaPass.uniforms.uVignette.value = fx.vignette;
      }
      if (this.cinemaPass.uniforms.uTime) {
        this.cinemaPass.uniforms.uTime.value = this.elapsedSec;
      }
    }

    // Disjoint 3-segment camera sampling (zero cross-world flying!)
    const effectivePortrait = this.options.isPortrait || this.camera.aspect < 0.72;
    const sampled = sampleCameraPose(this.currentProgress, effectivePortrait);

    this.pointerCurrent.x = dampScalar(
      this.pointerCurrent.x,
      this.options.autoplay ? 0 : this.pointerTarget.x,
      4.0,
      dt,
    );
    this.pointerCurrent.y = dampScalar(
      this.pointerCurrent.y,
      this.options.autoplay ? 0 : this.pointerTarget.y,
      4.0,
      dt,
    );

    const drift = this.options.prefersReducedMotion
      ? { x: 0, y: 0 }
      : computeHandheldDrift(this.currentProgress, this.elapsedSec);
    const recoilZ = this.options.prefersReducedMotion
      ? 0
      : computeLockRecoilZ(this.currentProgress);

    if (this.selectedLayerIdx !== null && activeWorld === "exterior") {
      const spec = LAYER_SPECS[this.selectedLayerIdx];
      const ly = this.stack.getLayerWorldY(this.selectedLayerIdx);
      if (spec) {
        const scale = effectivePortrait ? STUDIO_TOKENS.portraitDistanceScale : 1;
        this.desiredCamTarget.set(0.0, ly, 0.0);
        this.desiredCamPos.set(
          spec.focusOffset[0] * scale,
          ly + spec.focusOffset[1] * scale,
          spec.focusOffset[2] * scale,
        );
      }
    } else {
      const pWeight = activeWorld === "vault" ? 0.14 : 0.24;
      const parallaxX = this.options.autoplay ? 0 : this.pointerCurrent.x * pWeight;
      const parallaxY = this.options.autoplay ? 0 : this.pointerCurrent.y * pWeight * 0.6;
      this.desiredCamPos.set(
        sampled.position[0] + parallaxX + drift.x,
        sampled.position[1] + parallaxY + drift.y,
        sampled.position[2] + recoilZ,
      );
      this.desiredCamTarget.set(
        sampled.target[0] + parallaxX * 0.2,
        sampled.target[1],
        sampled.target[2],
      );
    }

    // Snap cleanly on world-swap match-cuts (0.41 portal dive & 0.85 skylight flood)
    if (worldChanged) {
      this.smoothCamPos.copy(this.desiredCamPos);
      this.smoothCamTarget.copy(this.desiredCamTarget);
      this.smoothFov = sampled.fov;
      this.smoothRollRad = sampled.rollRad;
    } else {
      const camLambda = this.options.autoplay ? 18.0 : 6.8;
      this.smoothCamPos.x = dampScalar(this.smoothCamPos.x, this.desiredCamPos.x, camLambda, dt);
      this.smoothCamPos.y = dampScalar(this.smoothCamPos.y, this.desiredCamPos.y, camLambda, dt);
      this.smoothCamPos.z = dampScalar(this.smoothCamPos.z, this.desiredCamPos.z, camLambda, dt);
      this.smoothCamTarget.x = dampScalar(this.smoothCamTarget.x, this.desiredCamTarget.x, camLambda, dt);
      this.smoothCamTarget.y = dampScalar(this.smoothCamTarget.y, this.desiredCamTarget.y, camLambda, dt);
      this.smoothCamTarget.z = dampScalar(this.smoothCamTarget.z, this.desiredCamTarget.z, camLambda, dt);

      const targetFov =
        this.selectedLayerIdx !== null && activeWorld === "exterior"
          ? 34 + (effectivePortrait ? STUDIO_TOKENS.portraitFovDelta : 0)
          : sampled.fov;
      this.smoothFov = dampScalar(this.smoothFov, targetFov, 6.2, dt);
      this.smoothRollRad = dampScalar(this.smoothRollRad, sampled.rollRad, 6.2, dt);
    }

    this.applyCameraPose();
    this.renderOnce();

    // Sync HUD state cleanly (<= 12Hz throttle)
    const bucket = Math.round(this.currentProgress * 200);
    if (nowMs - this.lastHudEmitMs >= 80 || bucket !== this.lastProgressBucket) {
      this.lastHudEmitMs = nowMs;
      this.lastProgressBucket = bucket;
      const act = computeActiveAct(this.currentProgress);
      const actIdx = Math.max(0, Number(act.index) - 1);
      const morph = computeEnvironmentMorph(this.currentProgress);
      this.callbacks.onHudUpdate({
        progress: this.currentProgress,
        actIndex: actIdx,
        hudOpacity: computeHudOpacity(this.currentProgress),
        loopSeamOpacity,
        transitionPulse: fx.portalPulse + fx.whipPulse,
        exposureFlood,
        world: morph.world,
        theme: morph.theme,
        isScanning: this.manualScanActive,
      });
    }

    this.scheduleNextFrame();
  };

  public dispose(): void {
    this.isDisposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }

    const canvas = this.renderer.domElement;
    canvas.removeEventListener("pointermove", this.handlePointerMove);
    canvas.removeEventListener("pointerdown", this.handlePointerDown);
    canvas.removeEventListener("pointerup", this.handlePointerUp);
    canvas.removeEventListener("webglcontextlost", this.handleContextLost);
    canvas.removeEventListener("webglcontextrestored", this.handleContextRestored);
    window.removeEventListener("resize", this.handleResize);
    window.removeEventListener("scroll", this.handleNativeScroll);

    if (this.lenis) {
      this.lenis.destroy();
      this.lenis = null;
    }
    if (window.__ghostcodeStack) {
      delete window.__ghostcodeStack;
    }

    this.stack.dispose();
    this.studio.dispose();
    this.textures.dispose();
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
