import {
  ACTS,
  ALIGNMENT_LOCK_PROGRESS,
  EXTERIOR_ENTRY_KEYFRAMES,
  EXTERIOR_EXIT_KEYFRAMES,
  LAYER_SPECS,
  LEGACY_FAULT_TILT_DEG,
  LOUVER_SWEEP_DEG,
  PORTAL_ENTER_PROGRESS,
  PORTAL_EXIT_PROGRESS,
  SCAN_Z_MAX,
  SCAN_Z_MIN,
  STACK_BASE_ELEVATION,
  STUDIO_TOKENS,
  VAULT_INTERIOR_KEYFRAMES,
  VAULT_SCAN_Z_END,
  VAULT_SCAN_Z_START,
  type ActDefinition,
  type CameraKeyframe,
  type WorldMode,
} from "../config";

export interface SampledCameraPose {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  rollRad: number;
  world: WorldMode;
}

export interface FaultTransform {
  tiltRad: number;
  detachFactor: number;
  alignFactor: number;
  scanWorldZ: number;
  threadTension: number;
}

export interface EnvironmentMorph {
  darkMix: number;
  crispMix: number;
  world: WorldMode;
  theme: "light" | "dark";
}

export interface CinemaFxState {
  chromaticAberration: number;
  radialBlur: number;
  grain: number;
  vignette: number;
  portalPulse: number;
  whipPulse: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function dampScalar(
  current: number,
  target: number,
  lambda: number,
  dt: number,
): number {
  if (dt <= 0) return current;
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

/**
 * Editorial Speed-Ramp: strictly monotonic curve giving slow, breathing holds on hero frames
 * and decisive kinetic acceleration through transitions (Shot 03 portal dive & Shot 05 whip-glide).
 */
export function warpProgress(progress: number): number {
  const p = clamp(progress, 0, 1);
  // Sum of strictly bounded harmonic slope nudges (max derivative delta < 0.65 -> always strictly increasing)
  const holdHero = -0.0085 * Math.sin(p * Math.PI * 6);
  return clamp(p + holdHero, 0, 1);
}

/**
 * Resolves whether the camera occupies the Exterior Daylight Studio or the cavernous Interior Fault Vault.
 */
export function computeActiveWorld(progress: number): WorldMode {
  const p = clamp(progress, 0, 1);
  return p >= PORTAL_ENTER_PROGRESS && p < PORTAL_EXIT_PROGRESS ? "vault" : "exterior";
}

/**
 * V3 Asymmetric Shear envelope: opens fast during Shot 02 (0.16–0.31) and returns flush before Shot 06 reveal (0.85–0.92).
 */
export function computeExplosionFactor(progress: number): number {
  return smoothstep(0.16, 0.31, clamp(progress, 0, 1));
}

export function computeCompressionFactor(progress: number): number {
  return smoothstep(0.84, 0.92, clamp(progress, 0, 1));
}

export function computeLayerSeparation(
  progress: number,
  lagWeight: number,
): number {
  const p = clamp(progress, 0, 1);
  const lagShift = lagWeight * 0.025;
  const open = smoothstep(0.16 + lagShift * 0.45, 0.31 + lagShift * 0.25, p);
  const close = smoothstep(0.84 - lagShift * 0.15, 0.91 - lagShift * 0.1, p);
  return clamp(open * (1 - close), 0, 1);
}

export function computeLayerY(progress: number, layerIndex: number): number {
  const spec = LAYER_SPECS[layerIndex];
  if (!spec) return 0;
  const sep = computeLayerSeparation(progress, spec.lagWeight);
  const baseLift = computeLayerSeparation(progress, 0) * STACK_BASE_ELEVATION;
  const compressedY = spec.restY + 0.14;
  return compressedY + baseLift + spec.explodeOffsetY * sep;
}

/**
 * Asymmetric lateral X/Z shear offsets applied during Shot 02 & Shot 03 to break linear box stacking.
 */
export function computeLayerShear(
  progress: number,
  layerIndex: number,
): { x: number; z: number } {
  const spec = LAYER_SPECS[layerIndex];
  if (!spec) return { x: 0, z: 0 };
  const sep = computeLayerSeparation(progress, spec.lagWeight);
  return {
    x: spec.shearOffsetX * sep || 0,
    z: spec.shearOffsetZ * sep || 0,
  };
}

export function computeLouverRotationRad(progress: number): number {
  const sweep = smoothstep(0.02, 0.32, clamp(progress, 0, 1));
  const baseTilt = (22 * Math.PI) / 180;
  return baseTilt + (sweep * LOUVER_SWEEP_DEG * Math.PI) / 180;
}

/**
 * Clean dual-world environment morph:
 * - 0.00–0.41: Exterior Warm Architectural Daylight (darkMix = 0, theme = "light")
 * - 0.41–0.85: Interior Fault Vault (#10141D, darkMix = 1, theme = "dark")
 * - 0.85–1.00: Exterior Crisp Studio Daylight (#EAECEB, darkMix = 0, crispMix = 1, theme = "light")
 */
export function computeEnvironmentMorph(progress: number): EnvironmentMorph {
  const p = clamp(progress, 0, 1);
  const world = computeActiveWorld(p);
  if (world === "vault") {
    return {
      darkMix: 1,
      crispMix: 0,
      world: "vault",
      theme: "dark",
    };
  }
  const crispMix = p >= PORTAL_EXIT_PROGRESS ? 1 : 0;
  return {
    darkMix: 0,
    crispMix,
    world: "exterior",
    theme: "light",
  };
}

/**
 * Portal Dive Transition pulse peaking cleanly at 0.41 (Shot 03 portal wipe: 0.38 -> 0.44).
 */
export function computeTransitionPulse(progress: number): number {
  const p = clamp(progress, 0, 1);
  if (p <= 0.38 || p >= 0.44) return 0;
  const u = (p - 0.38) / 0.06;
  return Math.sin(u * Math.PI) * Math.sin(u * Math.PI);
}

/**
 * Shot 05 Whip-Glide subtle motion pulse (0.68 -> 0.73).
 */
export function computeWhipPulse(progress: number): number {
  const p = clamp(progress, 0, 1);
  if (p <= 0.68 || p >= 0.73) return 0;
  const u = (p - 0.68) / 0.05;
  return Math.sin(u * Math.PI) * Math.sin(u * Math.PI);
}

/**
 * Unified CinemaPass shader driver (zero blur at rest).
 */
export function computeCinemaFx(progress: number): CinemaFxState {
  const p = clamp(progress, 0, 1);
  const portalPulse = computeTransitionPulse(p);
  const whipPulse = computeWhipPulse(p);
  const isVault = computeActiveWorld(p) === "vault";
  return {
    chromaticAberration: portalPulse * 0.012 + whipPulse * 0.005,
    radialBlur: portalPulse * 0.035 + whipPulse * 0.014,
    grain: 0.012,
    vignette: isVault ? 0.18 : 0.06,
    portalPulse,
    whipPulse,
  };
}

/**
 * Vault Cobalt Inspection Plane sweep (smoothstep(0.68, 0.80, progress)).
 */
export function computeVaultScanProgress(
  progress: number,
  manualScanPhase: number | null = null,
): number {
  if (manualScanPhase !== null && manualScanPhase >= 0 && manualScanPhase <= 1) {
    return smoothstep(0.0, 1.0, manualScanPhase);
  }
  return smoothstep(0.68, 0.8, clamp(progress, 0, 1));
}

export function computeVaultScanWorldZ(scanProgress: number): number {
  return lerp(VAULT_SCAN_Z_START, VAULT_SCAN_Z_END, clamp(scanProgress, 0, 1));
}

/**
 * Legacy exterior scan helper kept consistent for exterior L04 blocks.
 */
export function computeScanProgress(
  progress: number,
  manualScanPhase: number | null = null,
): number {
  return computeVaultScanProgress(progress, manualScanPhase);
}

export function computeScanWorldZ(scanProgress: number): number {
  return lerp(SCAN_Z_MIN, SCAN_Z_MAX, clamp(scanProgress, 0, 1));
}

export function computeFaultState(
  progress: number,
  manualScanPhase: number | null = null,
): FaultTransform {
  const sep = computeLayerSeparation(progress, LAYER_SPECS[3]?.lagWeight ?? 0.72);
  const scan = computeVaultScanProgress(progress, manualScanPhase);
  const scanWorldZ = computeScanWorldZ(scan);
  const alignFactor = smoothstep(0.15, 0.92, scan);
  const detachFactor = smoothstep(0.1, 0.88, scan);

  const tiltDeg = LEGACY_FAULT_TILT_DEG * (1 - alignFactor) * clamp(sep * 1.15, 0, 1);
  const tiltRad = (tiltDeg * Math.PI) / 180;
  const threadTension = clamp(sep * (1 - smoothstep(0.25, 0.92, scan)), 0, 1);

  return {
    tiltRad,
    detachFactor,
    alignFactor,
    scanWorldZ,
    threadTension,
  };
}

/**
 * Shot 06 Daylight Exposure Flood (1.04 -> 1.45 -> 1.04 across 0.83 -> 0.87) masking vault skylight exit.
 */
export function computeExposureLift(progress: number): number {
  const p = clamp(progress, 0, 1);
  const base = STUDIO_TOKENS.exposureBase;
  if (p <= 0.83 || p >= 0.87) return base;
  const u = (p - 0.83) / 0.04;
  const pulse = Math.sin(u * Math.PI);
  return lerp(base, STUDIO_TOKENS.exposurePeak, pulse * pulse);
}

/**
 * Shot 05 Magnetic Alignment Lock camera micro-recoil (0.14 z-kick at 0.79 decaying exponentially).
 */
export function computeLockRecoilZ(progress: number): number {
  const p = clamp(progress, 0, 1);
  if (p < ALIGNMENT_LOCK_PROGRESS || p > ALIGNMENT_LOCK_PROGRESS + 0.04) {
    return 0;
  }
  const dt = (p - ALIGNMENT_LOCK_PROGRESS) / 0.0065;
  return 0.14 * Math.exp(-dt) * Math.sin(Math.min(dt, Math.PI * 0.5));
}

/**
 * Organic subtle handheld micro-drift inside Shot 04 Vault (±0.03 units multi-harmonic).
 */
export function computeHandheldDrift(
  progress: number,
  timeSec: number,
): { x: number; y: number } {
  const p = clamp(progress, 0, 1);
  const weight = smoothstep(0.45, 0.49, p) * (1 - smoothstep(0.66, 0.71, p));
  if (weight <= 0.001) return { x: 0, y: 0 };
  const x =
    (Math.sin(timeSec * 1.9) * 0.018 + Math.sin(timeSec * 4.3 + 1.2) * 0.01) * weight;
  const y =
    (Math.cos(timeSec * 2.4 + 0.7) * 0.016 + Math.sin(timeSec * 5.1) * 0.008) * weight;
  return { x, y };
}

export function computeLockRipple(progress: number): {
  active: boolean;
  sweep: number;
  intensity: number;
} {
  const p = clamp(progress, 0, 1);
  if (p < 0.87 || p > 0.96) {
    return { active: false, sweep: 0, intensity: 0 };
  }
  const sweep = smoothstep(0.88, 0.95, p);
  const intensity = Math.sin(clamp((p - 0.87) / 0.09, 0, 1) * Math.PI);
  return { active: intensity > 0.01, sweep, intensity };
}

/**
 * Hides HUD smoothly during Shot 03 Portal Dive (0.34–0.46) and Shot 06 Skylight Flood (0.81–0.88).
 */
export function computeHudOpacity(progress: number): number {
  const p = clamp(progress, 0, 1);
  // Shot 03 Portal Dive hide
  let portalMask = 1;
  if (p > 0.34 && p < 0.46) {
    if (p < 0.41) {
      portalMask = 1 - smoothstep(0.34, 0.375, p);
    } else {
      portalMask = smoothstep(0.425, 0.46, p);
    }
  }
  // Shot 06 Skylight Flood hide
  let floodMask = 1;
  if (p > 0.81 && p < 0.88) {
    if (p < 0.85) {
      floodMask = 1 - smoothstep(0.81, 0.835, p);
    } else {
      floodMask = smoothstep(0.855, 0.88, p);
    }
  }
  return Math.min(portalMask, floodMask);
}

export function computeActiveAct(progress: number): ActDefinition {
  const p = clamp(progress, 0, 1);
  for (let i = 0; i < ACTS.length; i += 1) {
    const act = ACTS[i];
    if (act && p >= act.start && (p < act.end || i === ACTS.length - 1)) {
      return act;
    }
  }
  return ACTS[0] as ActDefinition;
}

function catmullRom1D(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function interpolateKeyframe(
  frames: readonly CameraKeyframe[],
  progress: number,
  world: WorldMode,
): SampledCameraPose {
  const p = clamp(progress, 0, 1);
  let idx = 0;
  for (let i = 0; i < frames.length - 1; i += 1) {
    const next = frames[i + 1];
    if (next && p <= next.t) {
      idx = i;
      break;
    }
    idx = i;
  }

  const k1 = frames[idx] as CameraKeyframe;
  const k2 = frames[Math.min(idx + 1, frames.length - 1)] as CameraKeyframe;
  const k0 = frames[Math.max(idx - 1, 0)] as CameraKeyframe;
  const k3 = frames[Math.min(idx + 2, frames.length - 1)] as CameraKeyframe;

  const span = k2.t - k1.t;
  const localT = span > 1e-6 ? clamp((p - k1.t) / span, 0, 1) : 0;

  const rollDeg = clamp(
    catmullRom1D(k0.rollDeg, k1.rollDeg, k2.rollDeg, k3.rollDeg, localT),
    -12,
    12,
  );

  return {
    position: [
      catmullRom1D(k0.position[0], k1.position[0], k2.position[0], k3.position[0], localT),
      catmullRom1D(k0.position[1], k1.position[1], k2.position[1], k3.position[1], localT),
      catmullRom1D(k0.position[2], k1.position[2], k2.position[2], k3.position[2], localT),
    ],
    target: [
      catmullRom1D(k0.target[0], k1.target[0], k2.target[0], k3.target[0], localT),
      catmullRom1D(k0.target[1], k1.target[1], k2.target[1], k3.target[1], localT),
      catmullRom1D(k0.target[2], k1.target[2], k2.target[2], k3.target[2], localT),
    ],
    fov: catmullRom1D(k0.fov, k1.fov, k2.fov, k3.fov, localT),
    rollRad: (rollDeg * Math.PI) / 180,
    world,
  };
}

/**
 * Samples the exact disjoint spatial segment (Exterior Entry, Interior Vault, or Exterior Hero Reveal).
 * Guarantees zero erratic cross-world flights in forward OR reverse scroll!
 */
export function sampleCameraPose(
  progress: number,
  isPortrait: boolean,
): SampledCameraPose {
  const p = clamp(progress, 0, 1);
  const world = computeActiveWorld(p);
  const base =
    world === "vault"
      ? interpolateKeyframe(VAULT_INTERIOR_KEYFRAMES, p, "vault")
      : p < PORTAL_ENTER_PROGRESS
        ? interpolateKeyframe(EXTERIOR_ENTRY_KEYFRAMES, p, "exterior")
        : interpolateKeyframe(EXTERIOR_EXIT_KEYFRAMES, p, "exterior");

  if (!isPortrait) return base;

  // Inside the cavernous vault corridor, widen FOV (+8°) without pulling behind rear wall
  if (world === "vault") {
    return {
      position: base.position,
      target: base.target,
      fov: base.fov + STUDIO_TOKENS.portraitFovDelta,
      rollRad: base.rollRad,
      world,
    };
  }

  const dx = base.position[0] - base.target[0];
  const dy = base.position[1] - base.target[1];
  const dz = base.position[2] - base.target[2];
  const s = STUDIO_TOKENS.portraitDistanceScale;

  return {
    position: [
      base.target[0] + dx * s,
      base.target[1] + dy * s,
      base.target[2] + dz * s,
    ],
    target: base.target,
    fov: base.fov + STUDIO_TOKENS.portraitFovDelta,
    rollRad: base.rollRad,
    world,
  };
}

/**
 * Deterministic 15.0-second seamless loop across all 6 shots for `?autoplay=1`.
 */
export function computeAutoplayProgress(
  elapsedSec: number,
  durationSec: number = STUDIO_TOKENS.autoplayDurationSec,
): number {
  const wrapped = ((elapsedSec % durationSec) + durationSec) % durationSec;
  const u = wrapped / durationSec;
  const forwardEnd = 0.88;
  const holdEnd = 0.92;
  if (u <= forwardEnd) {
    return clamp(u / forwardEnd, 0, 1);
  }
  if (u <= holdEnd) {
    return 1.0;
  }
  const returnT = clamp((u - holdEnd) / (1 - holdEnd), 0, 1);
  return 1 - easeInOutCubic(returnT);
}

export function computeLoopSeamOpacity(
  elapsedSec: number,
  durationSec: number = STUDIO_TOKENS.autoplayDurationSec,
): number {
  const wrapped = ((elapsedSec % durationSec) + durationSec) % durationSec;
  const u = wrapped / durationSec;
  if (u > 0.945) {
    return smoothstep(0.945, 0.995, u) * 0.22;
  }
  if (u < 0.035) {
    return (1 - smoothstep(0.0, 0.035, u)) * 0.22;
  }
  return 0;
}
