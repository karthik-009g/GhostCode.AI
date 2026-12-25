import type {
  BuildingConfig,
  CameraWaypoint,
  ChapterConfig,
  ChapterMood,
  InterstitialConfig,
} from "@/config/ghostcode.config";

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface CameraSample {
  position: Vec3Tuple;
  target: Vec3Tuple;
  fov: number;
  bank: number;
  warp: number;
}

export interface AtmosphereSample {
  skyHex: string;
  horizonHex: string;
  fogHex: string;
  fogDensity: number;
  keyColorHex: string;
  keyIntensity: number;
  fillColorHex: string;
  fillIntensity: number;
  accentHex: string;
}

export interface CommandItem {
  id: string;
  title: string;
  subtitle: string;
  category: "Building" | "Chapter" | "Effect";
  keywords: string;
}

export function clamp(value: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Catmull-Rom 1D interpolation between p1 and p2 using neighbors p0 and p3. */
export function catmullRom1D(
  p0: number,
  p1: number,
  p2: number,
  p3: number,
  t: number,
): number {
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

export function sampleCameraSpline(
  progress: number,
  waypoints: readonly CameraWaypoint[],
): CameraSample {
  if (waypoints.length === 0) {
    return {
      position: { x: 0, y: 5, z: 30 },
      target: { x: 0, y: 5, z: -20 },
      fov: 45,
      bank: 0,
      warp: 0,
    };
  }
  const first = waypoints[0]!;
  const last = waypoints[waypoints.length - 1]!;
  const p = clamp(progress, 0, 1);

  if (waypoints.length === 1 || p <= first.t) {
    return {
      position: { x: first.position[0], y: first.position[1], z: first.position[2] },
      target: { x: first.target[0], y: first.target[1], z: first.target[2] },
      fov: first.fov,
      bank: first.bank,
      warp: first.warp,
    };
  }
  if (p >= last.t) {
    return {
      position: { x: last.position[0], y: last.position[1], z: last.position[2] },
      target: { x: last.target[0], y: last.target[1], z: last.target[2] },
      fov: last.fov,
      bank: last.bank,
      warp: last.warp,
    };
  }

  let segIndex = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const next = waypoints[i + 1]!;
    if (p <= next.t) {
      segIndex = i;
      break;
    }
  }

  const w0 = waypoints[Math.max(0, segIndex - 1)]!;
  const w1 = waypoints[segIndex]!;
  const w2 = waypoints[Math.min(waypoints.length - 1, segIndex + 1)]!;
  const w3 = waypoints[Math.min(waypoints.length - 1, segIndex + 2)]!;

  const span = Math.max(w2.t - w1.t, 1e-5);
  const localT = clamp((p - w1.t) / span, 0, 1);
  const smoothT = localT * localT * (3 - 2 * localT);

  return {
    position: {
      x: catmullRom1D(w0.position[0], w1.position[0], w2.position[0], w3.position[0], localT),
      y: catmullRom1D(w0.position[1], w1.position[1], w2.position[1], w3.position[1], localT),
      z: catmullRom1D(w0.position[2], w1.position[2], w2.position[2], w3.position[2], localT),
    },
    target: {
      x: catmullRom1D(w0.target[0], w1.target[0], w2.target[0], w3.target[0], localT),
      y: catmullRom1D(w0.target[1], w1.target[1], w2.target[1], w3.target[1], localT),
      z: catmullRom1D(w0.target[2], w1.target[2], w2.target[2], w3.target[2], localT),
    },
    fov: lerp(w1.fov, w2.fov, smoothT),
    bank: lerp(w1.bank, w2.bank, smoothT),
    warp: lerp(w1.warp, w2.warp, smoothT),
  };
}

export function getActiveChapter(
  progress: number,
  chapters: readonly ChapterConfig[],
): { chapter: ChapterConfig; index: number } {
  const p = clamp(progress, 0, 1);
  for (let i = chapters.length - 1; i >= 0; i--) {
    const candidate = chapters[i]!;
    if (p >= candidate.start) {
      return { chapter: candidate, index: i };
    }
  }
  return { chapter: chapters[0]!, index: 0 };
}

export function getChapterProgress(progress: number, chapter: ChapterConfig): number {
  const span = Math.max(chapter.end - chapter.start, 1e-5);
  return clamp((progress - chapter.start) / span, 0, 1);
}

export function getActiveInterstitial(
  progress: number,
  interstitials: readonly InterstitialConfig[],
): InterstitialConfig | null {
  for (const item of interstitials) {
    if (progress >= item.start && progress <= item.end) {
      return item;
    }
  }
  return null;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return [10, 12, 18];
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toByte = (v: number) =>
    Math.round(clamp(v, 0, 255))
      .toString(16)
      .padStart(2, "0");
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

export function lerpHexColor(hexA: string, hexB: string, t: number): string {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const k = clamp(t, 0, 1);
  return rgbToHex(lerp(r1, r2, k), lerp(g1, g2, k), lerp(b1, b2, k));
}

function blendMoods(a: ChapterMood, b: ChapterMood, t: number): AtmosphereSample {
  const k = clamp(t, 0, 1);
  return {
    skyHex: lerpHexColor(a.skyHex, b.skyHex, k),
    horizonHex: lerpHexColor(a.horizonHex, b.horizonHex, k),
    fogHex: lerpHexColor(a.fogHex, b.fogHex, k),
    fogDensity: lerp(a.fogDensity, b.fogDensity, k),
    keyColorHex: lerpHexColor(a.keyColorHex, b.keyColorHex, k),
    keyIntensity: lerp(a.keyIntensity, b.keyIntensity, k),
    fillColorHex: lerpHexColor(a.fillColorHex, b.fillColorHex, k),
    fillIntensity: lerp(a.fillIntensity, b.fillIntensity, k),
    accentHex: lerpHexColor(a.accentHex, b.accentHex, k),
  };
}

export function sampleAtmosphere(
  progress: number,
  chapters: readonly ChapterConfig[],
  dayMix: number,
): AtmosphereSample {
  const p = clamp(progress, 0, 1);
  const { index } = getActiveChapter(p, chapters);
  const current = chapters[index]!;
  const next = chapters[Math.min(chapters.length - 1, index + 1)]!;

  // Smoothly crossfade across the final 30% of each chapter into the next
  const local = getChapterProgress(p, current);
  const chapterBlend = index < chapters.length - 1 ? smoothstep(0.7, 1.0, local) : 0;

  const night = blendMoods(current.nightMood, next.nightMood, chapterBlend);
  const day = blendMoods(current.dayMood, next.dayMood, chapterBlend);
  return blendMoods(night, day, clamp(dayMix, 0, 1));
}

/**
 * Computes anchored vertical growth [0..1] combining Commit Time-Lapse filtering
 * and gentle arrival rise as the camera enters view.
 */
export function computeTowerGrowth(
  commitYear: number,
  sliderYear: number,
  cameraZ: number,
  towerZ: number,
): number {
  if (commitYear > sliderYear) {
    return 0;
  }
  const yearEase =
    commitYear === Math.floor(sliderYear)
      ? clamp((sliderYear - commitYear + 0.35) / 0.35, 0.25, 1)
      : 1;
  // Towers ahead rise gracefully into full silhouette as they enter 180m visual range
  const distanceAhead = cameraZ - towerZ;
  const arrivalEase = smoothstep(220, 95, distanceAhead);
  return clamp(yearEase * Math.max(0.28, arrivalEase), 0, 1);
}

/**
 * Maps world (x, z) coordinates onto a 2D SVG minimap viewport.
 */
export function worldToMinimap(
  x: number,
  z: number,
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
  mapWidth: number,
  mapHeight: number,
): { mx: number; my: number } {
  const nx = clamp((x - bounds.minX) / Math.max(bounds.maxX - bounds.minX, 1), 0, 1);
  // North (deep into city, negative Z) sits at top of the minimap (my -> 0)
  const nz = clamp((z - bounds.minZ) / Math.max(bounds.maxZ - bounds.minZ, 1), 0, 1);
  return {
    mx: nx * mapWidth,
    my: nz * mapHeight,
  };
}

/**
 * Computes a hero inspection camera position & look target for a clicked or searched building.
 */
export function computeBuildingFocusCamera(building: BuildingConfig): {
  position: Vec3Tuple;
  target: Vec3Tuple;
} {
  const [bx, bz] = building.position;
  const sideSign = bx === 0 ? 1 : bx < 0 ? 1 : -1;
  const focusY = Math.min(building.height * 0.52, 22);
  const offsetDist = Math.max(building.width, building.depth) * 1.9 + 14;
  return {
    position: {
      x: bx + sideSign * (offsetDist * 0.62),
      y: focusY + 5.5,
      z: bz + offsetDist * 0.92,
    },
    target: {
      x: bx,
      y: focusY,
      z: bz,
    },
  };
}

export function filterCommandItems(
  query: string,
  items: readonly CommandItem[],
): CommandItem[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [...items];

  const terms = trimmed.split(/\s+/);
  return items
    .map((item) => {
      const haystack = `${item.title} ${item.subtitle} ${item.category} ${item.keywords}`.toLowerCase();
      const titleLower = item.title.toLowerCase();
      const matchesAll = terms.every((term) => haystack.includes(term));
      if (!matchesAll) return null;
      let score = 0;
      if (titleLower.startsWith(trimmed)) score += 3;
      else if (titleLower.includes(trimmed)) score += 2;
      else score += 1;
      return { item, score };
    })
    .filter((entry): entry is { item: CommandItem; score: number } => entry !== null)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.item);
}

/**
 * Returns normalized 3-bed ambient synth gains [vault, city, breach] for scroll progress [0..1].
 */
export function sampleAmbientMix(progress: number): {
  vault: number;
  city: number;
  breach: number;
} {
  const p = clamp(progress, 0, 1);
  const vault = 1 - smoothstep(0.14, 0.28, p) + smoothstep(0.94, 1.0, p) * 0.5;
  const city = smoothstep(0.14, 0.28, p) * (1 - smoothstep(0.76, 0.88, p));
  const breach = smoothstep(0.75, 0.87, p) * (1 - smoothstep(0.95, 1.0, p) * 0.45);
  return {
    vault: clamp(vault, 0, 1),
    city: clamp(city, 0, 1),
    breach: clamp(breach, 0, 1),
  };
}

/**
 * Strictly monotonic editorial speed-ramp curve [0..1] -> [0..1].
 * Slows gently inside hero story beats (Acts 1, 2, 3, 5) and glides faster
 * across transition thresholds (monolith wipe near 0.22 and bridge pass-through near 0.74).
 */
export function warpProgress(p: number): number {
  const x = clamp(p, 0, 1);
  if (x === 0 || x === 1) return x;

  // Integrate a strictly positive speed profile using deterministic fixed Simpson/midpoint table
  const steps = 128;
  const speedAt = (u: number): number => {
    const wipe1 = Math.exp(-Math.pow((u - 0.22) / 0.055, 2));
    const wipe2 = Math.exp(-Math.pow((u - 0.74) / 0.06, 2));
    const beatSlow =
      0.26 * Math.exp(-Math.pow((u - 0.08) / 0.075, 2)) +
      0.24 * Math.exp(-Math.pow((u - 0.32) / 0.07, 2)) +
      0.28 * Math.exp(-Math.pow((u - 0.53) / 0.085, 2)) +
      0.32 * Math.exp(-Math.pow((u - 0.91) / 0.08, 2));
    return Math.max(0.35, 1.0 + 0.85 * wipe1 + 0.95 * wipe2 - beatSlow);
  };

  let total = 0;
  let partial = 0;
  const dx = 1 / steps;
  for (let i = 0; i < steps; i++) {
    const uMid = (i + 0.5) * dx;
    const val = speedAt(uMid) * dx;
    total += val;
    const segEnd = (i + 1) * dx;
    if (segEnd <= x) {
      partial += val;
    } else if (i * dx < x) {
      const frac = (x - i * dx) / dx;
      partial += val * frac;
    }
  }
  return clamp(partial / Math.max(total, 1e-6), 0, 1);
}

/**
 * Alignment interpolation factor [0..1] driving Act 3 slab rotation & slide
 * smoothly from fractured offset into plumb architectural alignment.
 */
export function computeAlignmentFactor(
  progress: number,
  slabIndex = 0,
  slabCount = 1,
): number {
  const count = Math.max(1, slabCount);
  const staggerSpan = count > 1 ? 0.08 : 0;
  const frac = count > 1 ? clamp(slabIndex / (count - 1), 0, 1) : 0;
  const start = 0.4 + frac * staggerSpan;
  const end = 0.64 - (1 - frac) * staggerSpan * 0.5;
  return smoothstep(start, Math.max(start + 0.04, end), progress);
}

/**
 * Smoothly fades the EditorialHUD chapter block out during foreground transition wipes
 * (0.20–0.26 monolith wipe and 0.70–0.76 bridge pass-through) so text never collides.
 */
export function computeHudTransitionOpacity(progress: number): number {
  const p = clamp(progress, 0, 1);
  // Wipe 1 window: fade out 0.18->0.205, hold 0, fade in 0.255->0.28
  const w1Out = 1 - smoothstep(0.18, 0.205, p);
  const w1In = smoothstep(0.255, 0.28, p);
  const w1 = p < 0.23 ? w1Out : w1In;

  // Wipe 2 window: fade out 0.68->0.705, hold 0, fade in 0.755->0.78
  const w2Out = 1 - smoothstep(0.68, 0.705, p);
  const w2In = smoothstep(0.755, 0.78, p);
  const w2 = p < 0.73 ? w2Out : w2In;

  return clamp(Math.min(w1, w2), 0, 1);
}

/**
 * Gentle velocity-linked camera banking roll in radians, clamped strictly to ±maxDeg
 * and settling cleanly to 0 when idle.
 */
export function computeVelocityRoll(velocity: number, maxDeg = 2.5): number {
  if (!Number.isFinite(velocity) || Math.abs(velocity) < 1e-4) return 0;
  const maxRad = (Math.abs(maxDeg) * Math.PI) / 180;
  return clamp(Math.tanh(velocity * 1.8) * maxRad, -maxRad, maxRad);
}

/**
 * Portrait 9:16 framing adjustment widening vertical FOV by +8° and pulling camera Z back
 * so monolith edges never clip during portrait capture or mobile viewing.
 */
export function computePortraitFraming(
  baseFov: number,
  isPortrait: boolean,
): { fov: number; zPullback: number } {
  if (!isPortrait) return { fov: baseFov, zPullback: 0 };
  return {
    fov: baseFov + 8,
    zPullback: 4.5,
  };
}

/**
 * Subtle charcoal mist wipe opacity [0..1] across the seamless 12-second autoplay loop seam.
 */
export function computeLoopSeamFade(loopPhase: number): number {
  const t = ((loopPhase % 1) + 1) % 1;
  const fadeOut = smoothstep(0.945, 0.995, t);
  const fadeIn = 1 - smoothstep(0.005, 0.055, t);
  return clamp(Math.max(fadeOut, fadeIn), 0, 1);
}

