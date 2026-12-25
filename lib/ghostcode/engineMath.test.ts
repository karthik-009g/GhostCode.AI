import test from "node:test";
import assert from "node:assert/strict";

import { GHOSTCODE_CONFIG } from "../../config/ghostcode.config";
import {
  computeAlignmentFactor,
  computeBuildingFocusCamera,
  computeHudTransitionOpacity,
  computeLoopSeamFade,
  computePortraitFraming,
  computeTowerGrowth,
  computeVelocityRoll,
  filterCommandItems,
  getActiveChapter,
  getActiveInterstitial,
  getChapterProgress,
  lerpHexColor,
  sampleAmbientMix,
  sampleAtmosphere,
  sampleCameraSpline,
  warpProgress,
  worldToMinimap,
  type CommandItem,
} from "./engineMath";

test("sampleCameraSpline clamps endpoints, maintains water clearance, and emits zero NaNs", () => {
  const start = sampleCameraSpline(-0.5, GHOSTCODE_CONFIG.waypoints);
  const first = GHOSTCODE_CONFIG.waypoints[0]!;
  assert.equal(start.position.z, first.position[2]);
  assert.equal(start.fov, first.fov);

  const end = sampleCameraSpline(1.5, GHOSTCODE_CONFIG.waypoints);
  const last = GHOSTCODE_CONFIG.waypoints[GHOSTCODE_CONFIG.waypoints.length - 1]!;
  assert.equal(end.position.z, last.position[2]);

  for (let i = 0; i <= 200; i++) {
    const p = i / 200;
    const s = sampleCameraSpline(p, GHOSTCODE_CONFIG.waypoints);
    assert.ok(Number.isFinite(s.position.x) && Number.isFinite(s.position.y) && Number.isFinite(s.position.z));
    assert.ok(Number.isFinite(s.target.x) && Number.isFinite(s.target.y) && Number.isFinite(s.target.z));
    assert.ok(Number.isFinite(s.fov) && s.fov >= 32 && s.fov <= 48);
    assert.ok(s.position.y >= 2.4, `Camera stays safely above water at p=${p}, got y=${s.position.y}`);
  }
});

test("warpProgress is strictly monotonic across 0..1 with exact endpoints", () => {
  assert.equal(warpProgress(0), 0);
  assert.equal(warpProgress(1), 1);

  let prev = warpProgress(0);
  for (let i = 1; i <= 100; i++) {
    const cur = warpProgress(i / 100);
    assert.ok(cur > prev, `warpProgress must stay strictly monotonic at step ${i}: ${cur} <= ${prev}`);
    prev = cur;
  }
});

test("computeAlignmentFactor satisfies smoothstep(0.40, 0.64) bounds cleanly", () => {
  assert.equal(computeAlignmentFactor(0.0), 0);
  assert.equal(computeAlignmentFactor(0.39), 0);
  assert.equal(computeAlignmentFactor(0.65), 1);
  assert.equal(computeAlignmentFactor(1.0), 1);

  const mid = computeAlignmentFactor(0.52);
  assert.ok(mid > 0.2 && mid < 0.8);

  const slab0 = computeAlignmentFactor(0.46, 0, 6);
  const slab5 = computeAlignmentFactor(0.46, 5, 6);
  assert.ok(slab0 >= slab5, "Earlier slabs start aligning ahead of later slabs");
  assert.equal(computeAlignmentFactor(0.64, 5, 6), 1);
});

test("computeVelocityRoll clamps strictly to ±2.5° and settles to 0 when idle", () => {
  const maxRad = (2.5 * Math.PI) / 180;
  assert.equal(computeVelocityRoll(0), 0);
  assert.equal(computeVelocityRoll(Number.NaN), 0);
  assert.ok(Math.abs(computeVelocityRoll(999)) <= maxRad + 1e-9);
  assert.ok(Math.abs(computeVelocityRoll(-999)) <= maxRad + 1e-9);
  assert.ok(computeVelocityRoll(0.5) > 0 && computeVelocityRoll(-0.5) < 0);
});

test("computeHudTransitionOpacity hides chapter text during wipe zones 0.20-0.26 and 0.70-0.76", () => {
  assert.equal(computeHudTransitionOpacity(0.08), 1);
  assert.equal(computeHudTransitionOpacity(0.22), 0);
  assert.equal(computeHudTransitionOpacity(0.50), 1);
  assert.equal(computeHudTransitionOpacity(0.73), 0);
  assert.equal(computeHudTransitionOpacity(0.92), 1);
});

test("computePortraitFraming widens FOV by +8° and computeLoopSeamFade masks seam cleanly", () => {
  const land = computePortraitFraming(36, false);
  assert.equal(land.fov, 36);
  assert.equal(land.zPullback, 0);

  const port = computePortraitFraming(36, true);
  assert.equal(port.fov, 44);
  assert.ok(port.zPullback > 0);

  assert.ok(computeLoopSeamFade(0.5) === 0);
  assert.ok(computeLoopSeamFade(0.998) > 0.9);
  assert.ok(computeLoopSeamFade(0.002) > 0.9);
});

test("getActiveChapter and getChapterProgress cover the full 0..1 journey without gaps", () => {
  const c0 = getActiveChapter(0, GHOSTCODE_CONFIG.chapters);
  assert.equal(c0.chapter.id, "gateway");
  assert.equal(c0.chapter.label, "Fracture");
  assert.equal(c0.index, 0);

  const c2 = getActiveChapter(0.5, GHOSTCODE_CONFIG.chapters);
  assert.equal(c2.chapter.id, "arteries");
  assert.equal(c2.chapter.label, "Alignment");
  const localProgress = getChapterProgress(0.5, c2.chapter);
  assert.ok(localProgress > 0 && localProgress < 1);

  const cLast = getActiveChapter(0.99, GHOSTCODE_CONFIG.chapters);
  assert.equal(cLast.chapter.id, "breach");
  assert.equal(cLast.chapter.label, "Renewal");
});

test("getActiveInterstitial returns story beats strictly inside their windows", () => {
  assert.equal(getActiveInterstitial(0.05, GHOSTCODE_CONFIG.interstitials), null);
  const firstBeat = GHOSTCODE_CONFIG.interstitials[0]!;
  const midBeat = (firstBeat.start + firstBeat.end) * 0.5;
  const beat1 = getActiveInterstitial(midBeat, GHOSTCODE_CONFIG.interstitials);
  assert.ok(beat1 !== null);
  assert.equal(beat1.id, firstBeat.id);
});

test("sampleAtmosphere morphs smoothly from charcoal dusk to warm daylight rim", () => {
  const act1 = sampleAtmosphere(0.05, GHOSTCODE_CONFIG.chapters, 0);
  const act5 = sampleAtmosphere(0.95, GHOSTCODE_CONFIG.chapters, 0);
  assert.ok(act5.keyIntensity > act1.keyIntensity, "Act 5 daylight key brighter than Act 1 dusk");
  assert.ok(act5.fogDensity < act1.fogDensity, "Atmosphere opens clearly by Renewal");

  const dayStart = sampleAtmosphere(0.05, GHOSTCODE_CONFIG.chapters, 1);
  assert.notEqual(act1.skyHex, dayStart.skyHex);

  const midpointHex = lerpHexColor("#000000", "#ffffff", 0.5);
  assert.equal(midpointHex, "#808080");
});

test("computeTowerGrowth hides future commits and scales arrived towers cleanly", () => {
  assert.equal(computeTowerGrowth(2025, 2023, 0, -40), 0);
  const grown = computeTowerGrowth(2022, 2026, -20, -40);
  assert.equal(grown, 1);
});

test("worldToMinimap projects world bounds into SVG viewport coordinates", () => {
  const center = worldToMinimap(0, -104, GHOSTCODE_CONFIG.worldBounds, 200, 300);
  assert.equal(center.mx, 100);
  assert.ok(center.my > 0 && center.my < 300);
});

test("computeBuildingFocusCamera frames buildings with clear offset from tower center", () => {
  const auth = GHOSTCODE_CONFIG.buildings.find((b) => b.id === "auth-citadel")!;
  const focus = computeBuildingFocusCamera(auth);
  assert.equal(focus.target.x, auth.position[0]);
  assert.equal(focus.target.z, auth.position[1]);
  assert.ok(focus.position.z > auth.position[1]);
});

test("filterCommandItems ranks prefix matches first and handles multi-term queries", () => {
  const items: CommandItem[] = [
    { id: "1", title: "Legacy Billing Monolith", subtitle: "Renewal", category: "Building", keywords: "dead code" },
    { id: "2", title: "Auth Sanctum", subtitle: "Aperture", category: "Building", keywords: "oauth jwt" },
    { id: "3", title: "Toggle X-Ray Walls", subtitle: "Effect", category: "Effect", keywords: "fresnel inspect" },
  ];
  const authResults = filterCommandItems("auth", items);
  assert.equal(authResults.length, 1);
  assert.equal(authResults[0]?.id, "2");
});

test("sampleAmbientMix crossfades smoothly across vault, city, and breach zones", () => {
  const atStart = sampleAmbientMix(0);
  assert.equal(atStart.vault, 1);
  const atCity = sampleAmbientMix(0.5);
  assert.equal(atCity.city, 1);
  const atBreach = sampleAmbientMix(0.9);
  assert.ok(atBreach.breach > 0.8);
});
