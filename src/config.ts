export type ActId =
  | "macro"
  | "shear"
  | "portal"
  | "vault"
  | "alignment"
  | "monolith";

export type WorldMode = "exterior" | "vault";

export interface ActDefinition {
  id: ActId;
  index: string;
  eyebrow: string;
  headline: string;
  body: string;
  start: number;
  end: number;
  anchorProgress: number;
}

export interface LayerSpec {
  id: string;
  index: number;
  code: string;
  name: string;
  shortLabel: string;
  role: string;
  responsibility: string;
  couplingBefore: string;
  couplingAfter: string;
  latencyBefore: string;
  latencyAfter: string;
  statusNote: string;
  restY: number;
  explodeOffsetY: number;
  shearOffsetX: number;
  shearOffsetZ: number;
  lagWeight: number;
  width: number;
  depth: number;
  thickness: number;
  focusOffset: readonly [number, number, number];
}

export interface CameraKeyframe {
  t: number;
  position: readonly [number, number, number];
  target: readonly [number, number, number];
  fov: number;
  rollDeg: number;
}

export const STUDIO_TOKENS = {
  // Exterior Warm Architectural Daylight (0.00 -> 0.41)
  dayWarmHex: "#E8E4DC",
  dayWarmFogHex: "#E4DFD6",
  dayWarmKeyHex: "#FFF9F0",
  dayWarmKeyIntensity: 2.4,
  // Cavernous Interior Fault Vault (0.41 -> 0.85)
  darkSlateHex: "#10141D",
  darkSlateFogHex: "#10141D",
  darkFillHex: "#2B3A52",
  // Crisp Exterior Studio Daylight (0.85 -> 1.00)
  dayCrispHex: "#EAECEB",
  dayCrispFogHex: "#E7EAE9",
  dayCrispKeyHex: "#FFFFFF",
  dayCrispKeyIntensity: 2.5,

  cycloramaHex: "#E8E4DC",
  fogHex: "#E4DFD6",
  fogDensity: 0.02,
  vaultFogDensity: 0.032,

  faultHex: "#E03E2D",
  verifiedHex: "#1F5EFF",
  aluminumHex: "#C7CDD6",
  aluminumDarkHex: "#87909E",
  ceramicHex: "#F2F1EC",
  glassHex: "#E7ECF2",

  hemiSkyHex: "#E6EEF8",
  hemiGroundHex: "#D4CEC2",
  hemiIntensity: 1.02,
  rimLightHex: "#FFFFFF",
  rimLightIntensity: 1.15,
  envIntensity: 0.85,

  exposureBase: 1.04,
  exposurePeak: 1.45,
  bloomThreshold: 0.88,
  bloomStrength: 0.16,
  bloomRadius: 0.38,

  lenisLerp: 0.085,
  progressDampLambda: 5.5,
  autoplayDurationSec: 15.0,
  portraitFovDelta: 8.0,
  portraitDistanceScale: 1.24,
  scrollHeightVh: 1200,
} as const;

export const ACTS: readonly ActDefinition[] = [
  {
    id: "macro",
    index: "01",
    eyebrow: "01 / 06 · Macro Surface",
    headline: "Glass hides the fault",
    body: "Machined stillness across the outer optical plane.",
    start: 0.0,
    end: 0.16,
    anchorProgress: 0.06,
  },
  {
    id: "shear",
    index: "02",
    eyebrow: "02 / 06 · Asymmetric Shear",
    headline: "Tension tears strata apart",
    body: "Hidden coupling skews Layer 04 off plumb.",
    start: 0.16,
    end: 0.32,
    anchorProgress: 0.25,
  },
  {
    id: "portal",
    index: "03",
    eyebrow: "03 / 06 · Portal Dive",
    headline: "Breaching the fault plane",
    body: "Dropping inside the fractured architectural vault.",
    start: 0.32,
    end: 0.46,
    anchorProgress: 0.41,
  },
  {
    id: "vault",
    index: "04",
    eyebrow: "04 / 06 · Fault Vault",
    headline: "Chaos inside Layer 04",
    body: "Canted glass baffles and pulsing legacy conduits.",
    start: 0.46,
    end: 0.68,
    anchorProgress: 0.57,
  },
  {
    id: "alignment",
    index: "05",
    eyebrow: "05 / 06 · Alignment Lock",
    headline: "Plumb repair sweep",
    body: "Cobalt plane locks structure and clears dead branches.",
    start: 0.68,
    end: 0.82,
    anchorProgress: 0.75,
  },
  {
    id: "monolith",
    index: "06",
    eyebrow: "06 / 06 · Verified Monolith",
    headline: "Unified in daylight",
    body: "Ascent returns to one aligned, silent system.",
    start: 0.82,
    end: 1.0,
    anchorProgress: 0.96,
  },
] as const;

export const LAYER_SPECS: readonly LayerSpec[] = [
  {
    id: "layer-01-surface",
    index: 0,
    code: "L01",
    name: "Optical Surface",
    shortLabel: "Surface",
    role: "Presentation & Interaction",
    responsibility:
      "Renders semantic DOM views, input state, and deterministic frame pacing above the service substrate.",
    couplingBefore: "Direct state reads",
    couplingAfter: "Typed snapshot port",
    latencyBefore: "14.2 ms p95",
    latencyAfter: "2.8 ms p95",
    statusNote: "Clean boundary preserved across all transitions.",
    restY: 1.38,
    explodeOffsetY: 2.38,
    shearOffsetX: -0.34,
    shearOffsetZ: 0.22,
    lagWeight: 0.0,
    width: 4.5,
    depth: 3.15,
    thickness: 0.22,
    focusOffset: [4.8, 1.45, 6.2],
  },
  {
    id: "layer-02-contract",
    index: 1,
    code: "L02",
    name: "Contract Plane",
    shortLabel: "Contracts",
    role: "API & Schema Boundary",
    responsibility:
      "Validates request payloads, enforces strict type invariants, and isolates UI transport from core domain logic.",
    couplingBefore: "Shared mutable DTOs",
    couplingAfter: "Immutable versioned schema",
    latencyBefore: "22.6 ms p95",
    latencyAfter: "4.1 ms p95",
    statusNote: "All incoming frames pass strict structural validation.",
    restY: 1.11,
    explodeOffsetY: 1.42,
    shearOffsetX: 0.26,
    shearOffsetZ: -0.18,
    lagWeight: 0.22,
    width: 4.46,
    depth: 3.1,
    thickness: 0.23,
    focusOffset: [4.9, 1.25, 6.4],
  },
  {
    id: "layer-03-domain",
    index: 2,
    code: "L03",
    name: "Domain Core",
    shortLabel: "Domain",
    role: "Workflow Orchestration",
    responsibility:
      "Coordinates business rules, deterministic transitions, and event dispatch without binding to storage internals.",
    couplingBefore: "Pulled down by L04 hooks",
    couplingAfter: "Acyclic command bus",
    latencyBefore: "48.0 ms p95",
    latencyAfter: "6.4 ms p95",
    statusNote: "Bottom frosted glass edge frames the Shot 03 portal dive.",
    restY: 0.84,
    explodeOffsetY: 0.44,
    shearOffsetX: -0.18,
    shearOffsetZ: 0.28,
    lagWeight: 0.45,
    width: 4.42,
    depth: 3.06,
    thickness: 0.24,
    focusOffset: [4.6, 1.0, 6.0],
  },
  {
    id: "layer-04-legacy",
    index: 3,
    code: "L04",
    name: "Legacy State",
    shortLabel: "Legacy",
    role: "Interior Fault Vault",
    responsibility:
      "Houses the cavernous dark fault corridor where canted glass baffles and dead vermilion conduits align behind the Cobalt plane.",
    couplingBefore: "6 cross-layer cycles",
    couplingAfter: "0 cycles · plumb store",
    latencyBefore: "138.4 ms p95",
    latencyAfter: "8.9 ms p95",
    statusNote: "Enter at 0.41 via the Dolly-Zoom portal between L03 and L04.",
    restY: 0.56,
    explodeOffsetY: -0.62,
    shearOffsetX: 0.42,
    shearOffsetZ: -0.26,
    lagWeight: 0.72,
    width: 4.34,
    depth: 2.98,
    thickness: 0.26,
    focusOffset: [4.35, 0.75, 5.75],
  },
  {
    id: "layer-05-substrate",
    index: 4,
    code: "L05",
    name: "Data Substrate",
    shortLabel: "Substrate",
    role: "Persistence & Optical Bus",
    responsibility:
      "Provides durable indexed storage, connection pooling, and ordered commit logs grounded on the travertine floor.",
    couplingBefore: "Implicit triggers from L04",
    couplingAfter: "Isolated repository adapter",
    latencyBefore: "64.5 ms p95",
    latencyAfter: "7.2 ms p95",
    statusNote: "Machined base deck anchors skylight louver shadows.",
    restY: 0.28,
    explodeOffsetY: -1.52,
    shearOffsetX: -0.14,
    shearOffsetZ: 0.16,
    lagWeight: 0.95,
    width: 4.56,
    depth: 3.2,
    thickness: 0.26,
    focusOffset: [5.0, 1.05, 6.6],
  },
] as const;

/**
 * 3 Disjoint Spatial Camera Segments (Zero wild flying between Exterior ↔ Interior Vault):
 * Segment A (Exterior Entry): 0.00 -> 0.41
 *   - Shot 01 (0.00–0.16): Extreme Macro Skim 0.35 units above L01 (FOV 24°, zero wobble)
 *   - Shot 02 (0.16–0.32): Low-Angle Pull-Back (y = 0.82, +18° up) & Asymmetric Shear (FOV 24° -> 38°)
 *   - Shot 03a (0.32–0.41): Dolly-Zoom Portal Dive accelerating into L03–L04 gap (FOV 38° -> 56°)
 * Segment B (Interior Fault Vault): 0.41 -> 0.85
 *   - Shot 03b (0.41–0.46): Emerge inside dark corridor (FOV 56° -> 44°)
 *   - Shot 04 (0.46–0.68): Dutch-Angle Low Tracking (roll 0° -> 11°, FOV 44°)
 *   - Shot 05 (0.68–0.82): Whip-Glide & Magnetic Alignment Lock (roll 11° -> 0°, FOV 44° -> 32°)
 *   - Shot 06a (0.82–0.85): Vertical Pedestal Ascent straight up into overhead skylight aperture
 * Segment C (Exterior Symmetrical Reveal): 0.85 -> 1.00
 *   - Shot 06b (0.85–1.00): Serene daylight pull-back into symmetrical wide hero frame (FOV 34°)
 */
export const EXTERIOR_ENTRY_KEYFRAMES: readonly CameraKeyframe[] = [
  // Shot 01: Extreme Macro Skim (0.35 units above L01 top ~1.63, FOV 24°)
  { t: 0.0, position: [-1.45, 2.02, 4.15], target: [0.15, 1.56, -0.15], fov: 24, rollDeg: 0 },
  { t: 0.14, position: [1.55, 2.06, 4.2], target: [0.05, 1.52, -0.1], fov: 24.5, rollDeg: 0 },

  // Shot 02: Low-Angle Pull-Back & Asymmetric Shear (y = 0.82, looking +18° up, FOV 24° -> 38°)
  { t: 0.21, position: [3.85, 0.86, 6.25], target: [0.05, 2.55, 0.0], fov: 32, rollDeg: 0 },
  { t: 0.31, position: [5.45, 0.92, 8.85], target: [0.0, 2.85, 0.0], fov: 38, rollDeg: 0 },

  // Shot 03a: Dolly-Zoom Portal Dive into L03–L04 gap (FOV widens 38° -> 56°)
  { t: 0.37, position: [2.35, 1.58, 4.1], target: [0.0, 1.88, -0.25], fov: 46, rollDeg: 0 },
  { t: 0.41, position: [0.35, 1.68, 1.05], target: [0.0, 1.78, -2.2], fov: 56, rollDeg: 0 },
] as const;

export const VAULT_INTERIOR_KEYFRAMES: readonly CameraKeyframe[] = [
  // Shot 03b: Vault portal emergence (FOV 56° -> 44°)
  { t: 0.41, position: [0.0, 2.05, 21.6], target: [0.0, 3.15, -6.0], fov: 56, rollDeg: 0 },
  { t: 0.46, position: [0.2, 1.85, 18.2], target: [0.0, 2.9, -8.0], fov: 44, rollDeg: 1.5 },

  // Shot 04: Dutch-Angle Low Tracking down cavernous fault corridor (roll 0° -> 11°)
  { t: 0.56, position: [-0.85, 1.58, 11.4], target: [0.25, 3.0, -10.5], fov: 44, rollDeg: 7.5 },
  { t: 0.67, position: [0.65, 1.52, 4.2], target: [-0.15, 2.8, -14.0], fov: 44, rollDeg: 11.0 },

  // Shot 05: Whip-Glide & Magnetic Alignment Lock — unobstructed cathedral view behind the Cobalt plane
  { t: 0.72, position: [1.65, 3.05, 13.8], target: [0.0, 3.1, -9.5], fov: 40, rollDeg: 4.8 },
  { t: 0.785, position: [-1.1, 2.75, 6.2], target: [0.0, 3.15, -12.0], fov: 35, rollDeg: 0.4 },
  { t: 0.815, position: [0.0, 2.85, 2.2], target: [0.0, 3.45, -10.5], fov: 33, rollDeg: 0 },

  // Shot 06a: Vertical Pedestal Ascent straight up into bright skylight aperture
  { t: 0.85, position: [0.0, 12.6, -4.5], target: [0.0, 15.8, -4.55], fov: 42, rollDeg: 0 },
] as const;

export const EXTERIOR_EXIT_KEYFRAMES: readonly CameraKeyframe[] = [
  // Shot 06b: Symmetrical Daylight Reveal — emerges above unified monolith & pulls to calm hero frame
  { t: 0.85, position: [0.0, 8.2, 4.2], target: [0.0, 1.0, 0.0], fov: 38, rollDeg: 0 },
  { t: 0.92, position: [0.0, 4.55, 8.65], target: [0.0, 0.98, 0.0], fov: 35, rollDeg: 0 },
  { t: 1.0, position: [0.0, 4.15, 9.4], target: [0.0, 0.95, 0.0], fov: 34, rollDeg: 0 },
] as const;

export const PORTAL_ENTER_PROGRESS = 0.41;
export const PORTAL_EXIT_PROGRESS = 0.85;
export const STACK_BASE_ELEVATION = 1.62;
export const LEGACY_FAULT_TILT_DEG = 7.0;
export const EXPLODE_JUMP_PROGRESS = 0.29;
export const LOUVER_SWEEP_DEG = 24.0;
export const SCAN_Z_MIN = -2.25;
export const SCAN_Z_MAX = 2.25;
export const VAULT_LENGTH = 48.0;
export const VAULT_WIDTH = 18.0;
export const VAULT_HEIGHT = 16.0;
export const VAULT_SCAN_Z_START = 19.5;
export const VAULT_SCAN_Z_END = -20.5;
export const ALIGNMENT_LOCK_PROGRESS = 0.79;
