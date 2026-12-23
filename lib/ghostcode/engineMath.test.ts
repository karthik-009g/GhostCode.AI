import test from "node:test";
import assert from "node:assert/strict";

import { GHOSTCODE_CONFIG } from "../../config/ghostcode.config";
import {
  computeBuildingFocusCamera,
  computeTowerGrowth,
  filterCommandItems,
  getActiveChapter,
  getActiveInterstitial,
  getChapterProgress,
  lerpHexColor,
  sampleAmbientMix,
  sampleAtmosphere,
  sampleCameraSpline,
  worldToMinimap,
  type CommandItem,
} from "./engineMath";

test("sampleCameraSpline clamps endpoints and interpolates smoothly along Catmull-Rom curve", () => {
  const start = sampleCameraSpline(-0.5, GHOSTCODE_CONFIG.waypoints);
  const first = GHOSTCODE_CONFIG.waypoints[0]!;
  assert.equal(start.position.z, first.position[2]);
  assert.equal(start.fov, first.fov);

  const end = sampleCameraSpline(1.5, GHOSTCODE_CONFIG.waypoints);
  const last = GHOSTCODE_CONFIG.waypoints[GHOSTCODE_CONFIG.waypoints.length - 1]!;
  assert.equal(end.position.z, last.position[2]);

  const mid = sampleCameraSpline(0.5, GHOSTCODE_CONFIG.waypoints);
  assert.ok(mid.position.z < first.position[2], "Mid-journey Z moves deep into negative Z");
  assert.ok(mid.position.z > last.position[2], "Mid-journey Z has not passed the end");
  assert.ok(mid.fov >= 38 && mid.fov <= 60, "FOV remains within cinematic lens range");

  // Verify non-linear 3D choreography (real lateral turns & vertical crane climbs)
  const xs = GHOSTCODE_CONFIG.waypoints.map((w) => w.position[0]);
  const ys = GHOSTCODE_CONFIG.waypoints.map((w) => w.position[1]);
  assert.ok(Math.max(...xs) - Math.min(...xs) >= 50, "Camera spans wide lateral orbit");
  assert.ok(Math.max(...ys) - Math.min(...ys) >= 25, "Camera performs dramatic crane climbs & dives");
});

test("getActiveChapter and getChapterProgress cover the full 0..1 journey without gaps", () => {
  const c0 = getActiveChapter(0, GHOSTCODE_CONFIG.chapters);
  assert.equal(c0.chapter.id, "gateway");
  assert.equal(c0.index, 0);

  const c2 = getActiveChapter(0.5, GHOSTCODE_CONFIG.chapters);
  assert.equal(c2.chapter.id, "arteries");
  const localProgress = getChapterProgress(0.5, c2.chapter);
  assert.ok(localProgress > 0 && localProgress < 1);

  const cLast = getActiveChapter(0.99, GHOSTCODE_CONFIG.chapters);
  assert.equal(cLast.chapter.id, "breach");
});

test("getActiveInterstitial returns story beats strictly inside their windows", () => {
  assert.equal(getActiveInterstitial(0.05, GHOSTCODE_CONFIG.interstitials), null);
  const firstBeat = GHOSTCODE_CONFIG.interstitials[0]!;
  const midBeat = (firstBeat.start + firstBeat.end) * 0.5;
  const beat1 = getActiveInterstitial(midBeat, GHOSTCODE_CONFIG.interstitials);
  assert.ok(beat1 !== null);
  assert.equal(beat1.id, firstBeat.id);
});

test("sampleAtmosphere smoothly blends chapters and night/day lighting", () => {
  const nightStart = sampleAtmosphere(0.05, GHOSTCODE_CONFIG.chapters, 0);
  const dayStart = sampleAtmosphere(0.05, GHOSTCODE_CONFIG.chapters, 1);
  assert.notEqual(nightStart.skyHex, dayStart.skyHex);
  assert.ok(dayStart.keyIntensity > nightStart.keyIntensity);

  const breachNight = sampleAtmosphere(0.92, GHOSTCODE_CONFIG.chapters, 0);
  assert.equal(breachNight.accentHex, GHOSTCODE_CONFIG.chapters[4]!.nightMood.accentHex);

  const midpointHex = lerpHexColor("#000000", "#ffffff", 0.5);
  assert.equal(midpointHex, "#808080");
});

test("computeTowerGrowth hides future commits and scales arrived towers cleanly", () => {
  assert.equal(computeTowerGrowth(2025, 2023, 0, -40), 0);
  const grown = computeTowerGrowth(2022, 2026, -20, -40);
  assert.equal(grown, 1);
  const farAhead = computeTowerGrowth(2022, 2026, 34, -220);
  assert.ok(farAhead >= 0.25 && farAhead <= 1);
});

test("worldToMinimap projects world bounds into SVG viewport coordinates", () => {
  const center = worldToMinimap(0, -104, GHOSTCODE_CONFIG.worldBounds, 200, 300);
  assert.equal(center.mx, 100);
  assert.ok(center.my > 0 && center.my < 300);

  const deepNorth = worldToMinimap(0, -250, GHOSTCODE_CONFIG.worldBounds, 200, 300);
  assert.equal(deepNorth.my, 0);
});

test("computeBuildingFocusCamera frames buildings with clear offset from tower center", () => {
  const auth = GHOSTCODE_CONFIG.buildings.find((b) => b.id === "auth-citadel")!;
  const focus = computeBuildingFocusCamera(auth);
  assert.equal(focus.target.x, auth.position[0]);
  assert.equal(focus.target.z, auth.position[1]);
  assert.ok(focus.position.z > auth.position[1], "Camera frames building from the avenue side");
});

test("filterCommandItems ranks prefix matches first and handles multi-term queries", () => {
  const items: CommandItem[] = [
    { id: "1", title: "Legacy Billing Monolith", subtitle: "Ghost Breach", category: "Building", keywords: "dead code" },
    { id: "2", title: "Auth Citadel", subtitle: "Neon Corridor", category: "Building", keywords: "oauth jwt" },
    { id: "3", title: "Toggle X-Ray Walls", subtitle: "Effect", category: "Effect", keywords: "fresnel inspect" },
  ];
  const authResults = filterCommandItems("auth", items);
  assert.equal(authResults.length, 1);
  assert.equal(authResults[0]?.id, "2");

  const deadResults = filterCommandItems("dead ghost", items);
  assert.equal(deadResults.length, 1);
  assert.equal(deadResults[0]?.id, "1");
});

test("sampleAmbientMix crossfades smoothly across vault, city, and breach zones", () => {
  const atStart = sampleAmbientMix(0);
  assert.equal(atStart.vault, 1);
  assert.equal(atStart.city, 0);

  const atCity = sampleAmbientMix(0.5);
  assert.equal(atCity.city, 1);
  assert.equal(atCity.vault, 0);

  const atBreach = sampleAmbientMix(0.9);
  assert.ok(atBreach.breach > 0.8);
});
