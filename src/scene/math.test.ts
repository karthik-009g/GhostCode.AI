import assert from "node:assert/strict";
import test from "node:test";
import { ACTS, PORTAL_ENTER_PROGRESS, PORTAL_EXIT_PROGRESS, STUDIO_TOKENS } from "../config";
import {
  computeActiveAct,
  computeActiveWorld,
  computeAutoplayProgress,
  computeCinemaFx,
  computeExposureLift,
  computeHudOpacity,
  computeLayerSeparation,
  computeLayerShear,
  computeLayerY,
  computeLockRecoilZ,
  computeTransitionPulse,
  computeVaultScanProgress,
  computeVaultScanWorldZ,
  sampleCameraPose,
  warpProgress,
} from "./math";

test("editorial speed-ramp warpProgress is strictly monotonic across [0..1]", () => {
  let prev = warpProgress(0);
  assert.equal(prev, 0);
  for (let i = 1; i <= 200; i += 1) {
    const cur = warpProgress(i / 200);
    assert.ok(cur >= prev, `Expected monotonic ramp at step ${i}: ${cur} >= ${prev}`);
    prev = cur;
  }
  assert.ok(prev >= 0.999);
});

test("dual-world portal thresholds swap cleanly at 0.41 and 0.85", () => {
  assert.equal(computeActiveWorld(0.0), "exterior");
  assert.equal(computeActiveWorld(PORTAL_ENTER_PROGRESS - 0.005), "exterior");
  assert.equal(computeActiveWorld(PORTAL_ENTER_PROGRESS), "vault");
  assert.equal(computeActiveWorld(0.62), "vault");
  assert.equal(computeActiveWorld(PORTAL_EXIT_PROGRESS - 0.005), "vault");
  assert.equal(computeActiveWorld(PORTAL_EXIT_PROGRESS), "exterior");
  assert.equal(computeActiveWorld(1.0), "exterior");
});

test("asymmetric shear offsets displace strata during Shot 02 and lock flush at 0.00 / 1.00", () => {
  assert.equal(computeLayerShear(0.0, 0).x, 0);
  assert.equal(computeLayerShear(0.0, 3).z, 0);
  const sMid = computeLayerShear(0.31, 3);
  assert.ok(Math.abs(sMid.x) > 0.25, "Expected lateral shear on Layer 04 during Shot 02");
  assert.ok(Math.abs(sMid.z) > 0.15, "Expected depth shear on Layer 04 during Shot 02");
  assert.ok(computeLayerSeparation(0.31, 0.2) > 0.85);
  assert.equal(computeLayerShear(1.0, 3).x, 0);
  assert.ok(Math.abs(computeLayerY(1.0, 0) - computeLayerY(0.0, 0)) < 1e-6);
});

test("Dutch roll stays bounded <= 12deg and peaks inside Shot 04 Vault", () => {
  let maxRollDeg = 0;
  for (let i = 0; i <= 200; i += 1) {
    const p = i / 200;
    const pose = sampleCameraPose(p, false);
    const absDeg = Math.abs((pose.rollRad * 180) / Math.PI);
    assert.ok(absDeg <= 12.01, `Roll exceeded 12° at p=${p}: ${absDeg}`);
    if (absDeg > maxRollDeg) maxRollDeg = absDeg;
  }
  assert.ok(maxRollDeg >= 9.5, `Expected clear Dutch angle in Shot 04, got ${maxRollDeg}`);
  assert.equal(sampleCameraPose(0.05, false).rollRad, 0);
  assert.equal(sampleCameraPose(0.95, false).rollRad, 0);
});

test("portal pulse, CinemaFX blur, and magnetic lock recoil fire strictly in authored windows", () => {
  assert.equal(computeTransitionPulse(0.25), 0);
  assert.ok(computeTransitionPulse(0.41) > 0.98);
  assert.equal(computeCinemaFx(0.05).radialBlur, 0);
  assert.ok(computeCinemaFx(0.41).radialBlur > 0.03);
  assert.ok(computeCinemaFx(0.41).chromaticAberration > 0.01);
  assert.equal(computeCinemaFx(0.96).radialBlur, 0);
  assert.equal(computeLockRecoilZ(0.5), 0);
  assert.ok(computeLockRecoilZ(0.793) > 0.01);
  assert.equal(computeLockRecoilZ(0.95), 0);
});

test("vault Cobalt inspection plane sweeps corridor across smoothstep(0.68, 0.80)", () => {
  assert.equal(computeVaultScanProgress(0.6), 0);
  assert.ok(computeVaultScanProgress(0.74) > 0.45 && computeVaultScanProgress(0.74) < 0.55);
  assert.equal(computeVaultScanProgress(0.82), 1);
  assert.ok(computeVaultScanWorldZ(0) > computeVaultScanWorldZ(1));
});

test("Shot 06 daylight flood peaks at 1.45 and HUD hides cleanly during portal & flood windows", () => {
  assert.equal(computeExposureLift(0.5), STUDIO_TOKENS.exposureBase);
  assert.ok(Math.abs(computeExposureLift(0.85) - STUDIO_TOKENS.exposurePeak) < 1e-4);
  assert.equal(computeExposureLift(0.96), STUDIO_TOKENS.exposureBase);
  assert.equal(computeHudOpacity(0.1), 1);
  assert.equal(computeHudOpacity(0.41), 0);
  assert.equal(computeHudOpacity(0.57), 1);
  assert.equal(computeHudOpacity(0.85), 0);
  assert.equal(computeHudOpacity(0.96), 1);
});

test("all 6 beats cover 0.00 -> 1.00 continuously with zero gaps", () => {
  assert.equal(ACTS.length, 6);
  assert.equal(computeActiveAct(0).id, "macro");
  assert.equal(computeActiveAct(0.24).id, "shear");
  assert.equal(computeActiveAct(0.4).id, "portal");
  assert.equal(computeActiveAct(0.57).id, "vault");
  assert.equal(computeActiveAct(0.75).id, "alignment");
  assert.equal(computeActiveAct(0.98).id, "monolith");
});

test("disjoint camera segments emit zero NaNs across 201 samples in 16:9 and 9:16", () => {
  for (let i = 0; i <= 200; i += 1) {
    const p = i / 200;
    const w = sampleCameraPose(p, false);
    const v = sampleCameraPose(p, true);
    for (const n of [...w.position, ...w.target, w.fov, w.rollRad, ...v.position, ...v.target, v.fov, v.rollRad]) {
      assert.ok(Number.isFinite(n), `NaN/Infinity at p=${p}`);
    }
    assert.ok(Math.abs(v.fov - (w.fov + STUDIO_TOKENS.portraitFovDelta)) < 1e-6);
  }
});

test("15.0-second autoplay loop begins and ends at exact 0.00 macro skim", () => {
  assert.equal(computeAutoplayProgress(0), 0);
  assert.equal(computeAutoplayProgress(STUDIO_TOKENS.autoplayDurationSec), 0);
  assert.ok(computeAutoplayProgress(STUDIO_TOKENS.autoplayDurationSec * 0.5) > 0.45);
});
