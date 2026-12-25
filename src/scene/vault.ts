import * as THREE from "three";
import { STUDIO_TOKENS, VAULT_HEIGHT, VAULT_LENGTH, VAULT_WIDTH } from "../config";
import {
  clamp,
  computeVaultScanProgress,
  computeVaultScanWorldZ,
  lerp,
  smoothstep,
} from "./math";

interface VaultBaffle {
  pivot: THREE.Group;
  edgeMat: THREE.MeshBasicMaterial;
  restZ: number;
  chaosRotZ: number;
  chaosRotX: number;
}

interface VaultGirder {
  mesh: THREE.Mesh;
  restZ: number;
  chaosRotZ: number;
  chaosYOffset: number;
}

interface VaultConduit {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  centerZ: number;
}

interface VaultShard {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  restPos: THREE.Vector3;
  restRot: THREE.Euler;
  driftX: number;
  driftZ: number;
  spin: THREE.Vector3;
}

export interface InteriorVaultRig {
  group: THREE.Group;
  update: (progress: number, manualScanPhase: number | null, timeSec: number) => void;
  dispose: () => void;
}

const _vermilion = new THREE.Color(STUDIO_TOKENS.faultHex);
const _slate = new THREE.Color("#56637A");
const _cobalt = new THREE.Color(STUDIO_TOKENS.verifiedHex);
const _tmpCol = new THREE.Color();

/**
 * World 2: The cavernous dark Interior Fault Vault (48 x 18 x 16 units) inside Layer 04.
 * Aligned cleanly along the Z axis (z = +24 entrance -> z = -24 deep monolith end).
 * Features 14 towering canted frosted-glass architectural baffles, 10 suspended aluminum girders,
 * 14 taut curved overhead dependency conduits, 18 dissolving crimson shards, a bright overhead
 * skylight aperture for the Shot 06 vertical pedestal ascent, and the sweeping Cobalt Inspection Plane.
 */
export function buildInteriorFaultVault(isSoftwareGl: boolean): InteriorVaultRig {
  const group = new THREE.Group();
  group.name = "interior-fault-vault";

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const floorY = -2.0;
  const ceilingY = floorY + VAULT_HEIGHT; // +14.0
  const halfW = VAULT_WIDTH / 2; // 9.0
  const halfL = VAULT_LENGTH / 2; // 24.0

  // 1. Dark architectural floor, subtle guide rail, walls & ceiling framing the skylight aperture
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#151A25",
      roughness: 0.72,
      metalness: 0.2,
    }),
  );
  const floorMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(VAULT_WIDTH + 6, VAULT_LENGTH + 8)),
    floorMat,
  );
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = floorY;
  group.add(floorMesh);

  // Brushed aluminum center datum rail running down the corridor
  const railMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#4F5C73",
      metalness: 0.82,
      roughness: 0.34,
    }),
  );
  const centerRailL = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.14, 0.04, VAULT_LENGTH)),
    railMat,
  );
  centerRailL.position.set(-1.35, floorY + 0.02, 0);
  group.add(centerRailL);
  const centerRailR = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.14, 0.04, VAULT_LENGTH)),
    railMat,
  );
  centerRailR.position.set(1.35, floorY + 0.02, 0);
  group.add(centerRailR);

  // Subtle floor expansion seams across Z
  const seamPts: THREE.Vector3[] = [];
  for (let z = -22; z <= 22; z += 4) {
    seamPts.push(new THREE.Vector3(-halfW, floorY + 0.015, z));
    seamPts.push(new THREE.Vector3(halfW, floorY + 0.015, z));
  }
  const seamMat = trackMat(
    new THREE.LineBasicMaterial({
      color: "#3A4964",
      transparent: true,
      opacity: 0.42,
    }),
  );
  group.add(new THREE.LineSegments(trackGeo(new THREE.BufferGeometry().setFromPoints(seamPts)), seamMat));

  // Side architectural enclosure walls
  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#121722",
      roughness: 0.86,
      metalness: 0.1,
    }),
  );
  const sideWallGeo = trackGeo(new THREE.BoxGeometry(0.6, VAULT_HEIGHT, VAULT_LENGTH + 4));
  const leftWall = new THREE.Mesh(sideWallGeo, wallMat);
  leftWall.position.set(-halfW - 0.3, floorY + VAULT_HEIGHT / 2, 0);
  group.add(leftWall);
  const rightWall = new THREE.Mesh(sideWallGeo, wallMat);
  rightWall.position.set(halfW + 0.3, floorY + VAULT_HEIGHT / 2, 0);
  group.add(rightWall);

  // Far monolith backstop wall with subtle vertical luminous seam
  const endWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(VAULT_WIDTH + 2, VAULT_HEIGHT + 2, 0.8)),
    wallMat,
  );
  endWall.position.set(0, floorY + VAULT_HEIGHT / 2, -halfL);
  group.add(endWall);

  const endSeam = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.18, 12.2)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: "#6A9BFF",
        transparent: true,
        opacity: 0.52,
        toneMapped: false,
      }),
    ),
  );
  endSeam.position.set(0, floorY + 6.8, -halfL + 0.45);
  group.add(endSeam);

  // Bright overhead Skylight Aperture positioned at (0, +14.0, -4.5) for Shot 06 vertical ascent
  const skyPanelMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color("#F4F7FC").multiplyScalar(1.35),
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );
  const skylight = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(8.6, 8.6)),
    skyPanelMat,
  );
  skylight.rotation.x = Math.PI / 2;
  skylight.position.set(0, ceilingY, -4.5);
  group.add(skylight);

  // Skylight frame halo strips so it reads unmistakably from down the corridor
  const skyFrameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#8D99AE",
      metalness: 0.8,
      roughness: 0.32,
    }),
  );
  const skyRimF = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.0, 0.32, 0.35)), skyFrameMat);
  skyRimF.position.set(0, ceilingY - 0.14, -0.2);
  group.add(skyRimF);
  const skyRimB = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.0, 0.32, 0.35)), skyFrameMat);
  skyRimB.position.set(0, ceilingY - 0.14, -8.8);
  group.add(skyRimB);
  const skyRimL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.35, 0.32, 8.8)), skyFrameMat);
  skyRimL.position.set(-4.35, ceilingY - 0.14, -4.5);
  group.add(skyRimL);
  const skyRimR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.35, 0.32, 8.8)), skyFrameMat);
  skyRimR.position.set(4.35, ceilingY - 0.14, -4.5);
  group.add(skyRimR);

  // 2. 14 Towering canted frosted-glass architectural baffles (7 left, 7 right)
  const baffleGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: "#CBD8EE",
      roughness: 0.24,
      metalness: 0.08,
      transparent: true,
      opacity: isSoftwareGl ? 0.36 : 0.42,
      clearcoat: 0.6,
      clearcoatRoughness: 0.2,
    }),
  );
  const mullionMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#77849B",
      metalness: 0.82,
      roughness: 0.34,
    }),
  );
  const baffleGeo = trackGeo(new THREE.BoxGeometry(5.1, 13.6, 0.26));
  const mullionGeo = trackGeo(new THREE.BoxGeometry(0.24, 13.8, 0.38));
  const edgeStripGeo = trackGeo(new THREE.BoxGeometry(0.08, 13.6, 0.3));

  const baffles: VaultBaffle[] = [];
  for (let i = 0; i < 7; i += 1) {
    const zPos = 17.0 - i * 5.6;
    for (const side of [-1, 1] as const) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 6.4, floorY + 6.8, zPos);

      const pane = new THREE.Mesh(baffleGeo, baffleGlassMat);
      pane.position.set(0, 0, 0);
      pivot.add(pane);

      const innerMullion = new THREE.Mesh(mullionGeo, mullionMat);
      innerMullion.position.set(-side * 2.55, 0, 0);
      pivot.add(innerMullion);

      const edgeMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: STUDIO_TOKENS.faultHex,
          transparent: true,
          opacity: 0.65,
        }),
      );
      const innerGlowEdge = new THREE.Mesh(edgeStripGeo, edgeMat);
      innerGlowEdge.position.set(-side * 2.66, 0, 0);
      pivot.add(innerGlowEdge);

      const sign = (i % 2 === 0 ? 1 : -1) * side;
      const chaosRotZ = sign * ((9.5 + (i % 3) * 1.1) * Math.PI) / 180; // ±11° canted chaos
      const chaosRotX = (i % 2 === 0 ? -1 : 1) * 0.06;
      pivot.rotation.set(chaosRotX, 0, chaosRotZ);

      group.add(pivot);
      baffles.push({ pivot, edgeMat, restZ: zPos, chaosRotZ, chaosRotX });
    }
  }

  // 3. 10 Suspended bead-blasted aluminum overhead girders
  const girderGeo = trackGeo(new THREE.BoxGeometry(17.8, 0.42, 0.56));
  const girderMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#8D97A8",
      metalness: 0.8,
      roughness: 0.36,
    }),
  );
  const girders: VaultGirder[] = [];
  for (let i = 0; i < 10; i += 1) {
    const zPos = 18.2 - i * 4.05;
    const mesh = new THREE.Mesh(girderGeo, girderMat);
    const chaosYOffset = (i % 2 === 0 ? 0.55 : -0.42);
    const baseY = 10.9 + (i % 3) * 0.48;
    mesh.position.set(0, baseY + chaosYOffset, zPos);
    const chaosRotZ = ((i % 2 === 0 ? 1 : -1) * (6.2 + (i % 3) * 1.4) * Math.PI) / 180;
    mesh.rotation.z = chaosRotZ;
    mesh.userData.baseY = baseY;
    group.add(mesh);
    girders.push({ mesh, restZ: zPos, chaosRotZ, chaosYOffset });
  }

  // 4. 14 Taut curved Vermilion dependency conduits arcing overhead
  const conduits: VaultConduit[] = [];
  for (let i = 0; i < 14; i += 1) {
    const zBase = 17.5 - i * 2.65;
    const archH = 5.4 + (i % 4) * 1.35;
    const sideDir = i % 2 === 0 ? 1 : -1;
    const xStart = -sideDir * 7.8;
    const xEnd = sideDir * 7.8;
    const zSweep = (i % 3 - 1) * 2.1;

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(xStart, floorY + 2.2 + (i % 3) * 0.8, zBase),
      new THREE.Vector3(xStart * 0.42, archH + 0.9, zBase + zSweep * 0.55),
      new THREE.Vector3(xEnd * 0.42, archH - 0.35, zBase - zSweep * 0.55),
      new THREE.Vector3(xEnd, floorY + 2.6 + ((i + 1) % 3) * 0.7, zBase + zSweep),
    ]);
    const tubeGeo = trackGeo(new THREE.TubeGeometry(curve, 26, 0.085, 8, false));
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: STUDIO_TOKENS.faultHex,
        emissive: STUDIO_TOKENS.faultHex,
        emissiveIntensity: 0.78,
        roughness: 0.32,
        metalness: 0.35,
      }),
    );
    const mesh = new THREE.Mesh(tubeGeo, mat);
    group.add(mesh);
    conduits.push({ mesh, material: mat, centerZ: zBase });
  }

  // 5. 18 Dead crimson shard clusters that detach, shrink, and drift upward behind the plane
  const shardGeo = trackGeo(new THREE.BoxGeometry(0.95, 0.34, 1.35));
  const shards: VaultShard[] = [];
  for (let i = 0; i < 18; i += 1) {
    const z = 15.0 - i * 1.85;
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (1.8 + ((i * 2.3) % 3.4));
    const y = 0.6 + ((i * 1.7) % 6.2);
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: STUDIO_TOKENS.faultHex,
        emissive: STUDIO_TOKENS.faultHex,
        emissiveIntensity: 0.52,
        roughness: 0.42,
        metalness: 0.12,
        transparent: true,
        opacity: 0.94,
      }),
    );
    const mesh = new THREE.Mesh(shardGeo, mat);
    const restPos = new THREE.Vector3(x, y, z);
    const restRot = new THREE.Euler(
      0.24 * Math.sin(i * 1.3),
      0.38 * Math.cos(i * 2.1),
      0.28 * Math.sin(i * 0.9),
    );
    mesh.position.copy(restPos);
    mesh.rotation.copy(restRot);
    mesh.scale.set(0.8 + (i % 3) * 0.25, 0.7 + (i % 2) * 0.4, 0.75 + (i % 4) * 0.2);
    group.add(mesh);
    shards.push({
      mesh,
      material: mat,
      restPos,
      restRot,
      driftX: side * (1.2 + (i % 3) * 0.5),
      driftZ: ((i % 2) - 0.5) * 1.6,
      spin: new THREE.Vector3(1.1 + (i % 3) * 0.4, 0.8 + (i % 2) * 0.5, 1.3),
    });
  }

  // 6. Floating atmospheric vault motes
  const moteCount = 160;
  const motePos = new Float32Array(moteCount * 3);
  const moteSeeds = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i += 1) {
    motePos[i * 3] = (((i * 7.31) % 15.0) - 7.5);
    motePos[i * 3 + 1] = floorY + 0.8 + ((i * 5.17) % 12.2);
    motePos[i * 3 + 2] = 22.0 - ((i * 9.43) % 44.0);
    moteSeeds[i] = i * 1.13;
  }
  const moteGeo = trackGeo(new THREE.BufferGeometry());
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
  const moteMat = trackMat(
    new THREE.PointsMaterial({
      color: "#8DB5FF",
      size: 0.085,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    }),
  );
  const motes = new THREE.Points(moteGeo, moteMat);
  group.add(motes);

  // 7. Razor-thin Cobalt Inspection Plane sweeping down the entire vault length
  const scanGroup = new THREE.Group();
  scanGroup.name = "vault-cobalt-inspection-plane";
  const scanSheetMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: STUDIO_TOKENS.verifiedHex,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const scanSheet = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(VAULT_WIDTH - 0.6, VAULT_HEIGHT - 0.4)),
    scanSheetMat,
  );
  scanSheet.position.y = floorY + VAULT_HEIGHT / 2;
  scanGroup.add(scanSheet);

  const scanCoreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.4, 1.9, 3.0),
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    }),
  );
  const scanBeamMid = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(VAULT_WIDTH - 0.5, 0.045, 0.045)),
    scanCoreMat,
  );
  scanBeamMid.position.y = 2.8;
  scanGroup.add(scanBeamMid);

  const scanEdgesGeo = trackGeo(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(VAULT_WIDTH - 0.6, VAULT_HEIGHT - 0.4, 0.04)),
  );
  const scanEdgeMat = trackMat(
    new THREE.LineBasicMaterial({
      color: new THREE.Color(1.2, 1.75, 2.8),
      transparent: true,
      opacity: 0.8,
      toneMapped: false,
    }),
  );
  const scanEdges = new THREE.LineSegments(scanEdgesGeo, scanEdgeMat);
  scanEdges.position.y = floorY + VAULT_HEIGHT / 2;
  scanGroup.add(scanEdges);

  // Dedicated vault lights riding inside the corridor so frosted baffles gleam dramatically
  const scanLight = new THREE.PointLight("#4D8BFF", 22.0, 26.0, 1.5);
  scanLight.position.set(0, 3.8, 0.6);
  scanGroup.add(scanLight);
  group.add(scanGroup);

  const faultWashLight = new THREE.PointLight("#E03E2D", 14.0, 28.0, 1.4);
  faultWashLight.position.set(-2.5, 4.2, 6.0);
  group.add(faultWashLight);

  const skyWashLight = new THREE.PointLight("#DCE8FF", 18.0, 26.0, 1.3);
  skyWashLight.position.set(0, 12.2, -4.5);
  group.add(skyWashLight);

  const update = (progress: number, manualScanPhase: number | null, timeSec: number) => {
    const isVaultActive = manualScanPhase !== null || progress >= 0.405;
    const scanProgress = computeVaultScanProgress(progress, manualScanPhase);
    const scanZ = computeVaultScanWorldZ(scanProgress);
    const isSweeping = isVaultActive && scanProgress > 0.01 && scanProgress < 0.99;

    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 3.8);

    // 1. Update towering canted frosted-glass baffles
    for (const b of baffles) {
      const aligned = smoothstep(b.restZ + 2.2, b.restZ - 1.8, scanZ);
      const inv = 1 - aligned;
      b.pivot.rotation.set(b.chaosRotX * inv, 0, b.chaosRotZ * inv);
      if (aligned < 0.5) {
        _tmpCol.copy(_vermilion).lerp(_slate, aligned * 2);
      } else {
        _tmpCol.copy(_slate).lerp(_cobalt, (aligned - 0.5) * 2);
      }
      b.edgeMat.color.copy(_tmpCol);
      b.edgeMat.opacity = lerp(0.55 + pulse * 0.25, 0.8, aligned);
    }

    // 2. Update suspended overhead girders
    for (const g of girders) {
      const aligned = smoothstep(g.restZ + 2.2, g.restZ - 1.8, scanZ);
      const inv = 1 - aligned;
      const baseY = (g.mesh.userData.baseY as number) ?? 11.2;
      g.mesh.position.y = baseY + g.chaosYOffset * inv;
      g.mesh.rotation.z = g.chaosRotZ * inv;
    }

    // 3. Update 14 taut curved dependency conduits (Vermilion -> Slate -> Cobalt)
    for (const c of conduits) {
      const aligned = smoothstep(c.centerZ + 2.0, c.centerZ - 2.0, scanZ);
      if (aligned < 0.5) {
        _tmpCol.copy(_vermilion).lerp(_slate, aligned * 2);
      } else {
        _tmpCol.copy(_slate).lerp(_cobalt, (aligned - 0.5) * 2);
      }
      c.material.color.copy(_tmpCol);
      c.material.emissive.copy(_tmpCol);
      c.material.emissiveIntensity =
        (1 - aligned) * (0.65 + pulse * 0.4) + aligned * 0.55;
    }

    // 4. Dead crimson shards detach, shrink & drift upward as dust
    for (const s of shards) {
      const d = smoothstep(s.restPos.z + 1.8, s.restPos.z - 2.8, scanZ);
      s.mesh.visible = d < 0.97;
      s.mesh.position.set(
        s.restPos.x + s.driftX * d,
        s.restPos.y + d * 4.2,
        s.restPos.z + s.driftZ * d,
      );
      s.mesh.rotation.set(
        s.restRot.x + s.spin.x * d,
        s.restRot.y + s.spin.y * d,
        s.restRot.z + s.spin.z * d,
      );
      const sc = Math.max(0.01, 1 - d * 0.96);
      s.mesh.scale.setScalar(sc);
      s.material.opacity = clamp(1 - d * 1.15, 0, 1);
    }

    // 5. Cobalt Inspection Plane sweeping Z
    scanGroup.visible = isSweeping || (progress >= 0.66 && progress <= 0.82);
    scanGroup.position.z = scanZ;
    const beamFade = Math.sin(clamp(scanProgress, 0, 1) * Math.PI);
    scanSheetMat.opacity = 0.08 + beamFade * 0.16;
    scanCoreMat.opacity = 0.55 + beamFade * 0.45;
    scanEdgeMat.opacity = 0.4 + beamFade * 0.5;
    scanLight.intensity = 14 + beamFade * 18;
    faultWashLight.intensity = 14 * (1 - scanProgress * 0.85);

    // 6. Gentle floating motes drift
    const attr = moteGeo.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < moteCount; i += 1) {
      const seed = moteSeeds[i] ?? 0;
      const baseY = floorY + 0.8 + ((i * 5.17) % 12.2);
      attr.setY(i, baseY + Math.sin(timeSec * 0.5 + seed) * 0.28);
    }
    attr.needsUpdate = true;
  };

  return {
    group,
    update,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
