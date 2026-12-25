import * as THREE from "three";
import { STUDIO_TOKENS } from "../config";
import { computeEnvironmentMorph, computeLouverRotationRad, lerp } from "./math";
import type { ProceduralTextureSet } from "./textures";

export interface StudioRig {
  group: THREE.Group;
  keyLight: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  envMap: THREE.Texture;
  contactShadowMesh: THREE.Mesh;
  update: (progress: number, timeSec: number, stackBaseY: number) => void;
  dispose: () => void;
}

function buildSoftboxEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color("#E5E7E3");

  const panelGeo = new THREE.PlaneGeometry(1, 1);

  const addPanel = (
    color: string,
    intensity: number,
    position: [number, number, number],
    lookAt: [number, number, number],
    scale: [number, number],
  ) => {
    const col = new THREE.Color(color).multiplyScalar(intensity);
    const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(panelGeo, mat);
    mesh.position.set(position[0], position[1], position[2]);
    mesh.scale.set(scale[0], scale[1], 1);
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    envScene.add(mesh);
  };

  addPanel("#FFFDF8", 2.4, [2.0, 9.5, 2.5], [0, 0, 0], [14, 10]);
  addPanel("#FFFFFF", 2.8, [-8.0, 4.2, 7.0], [0, 0, 0], [3.5, 9]);
  addPanel("#DDE7F4", 1.35, [9.5, 3.8, -1.5], [0, 0, 0], [10, 7]);
  addPanel("#FFFFFF", 2.6, [-7.0, 6.0, -7.5], [0, 0, 0], [12, 3.2]);
  addPanel("#2C323B", 1.0, [-10.0, 1.5, 0.5], [0, 0, 0], [3.0, 6.0]);
  addPanel("#363B44", 1.0, [10.0, 1.2, 6.0], [0, 0, 0], [3.2, 5.5]);
  addPanel("#D4CFC4", 1.0, [0, -6, 0], [0, 0, 0], [28, 28]);

  const rt = pmrem.fromScene(envScene, 0.035);
  panelGeo.dispose();
  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.material instanceof THREE.Material) {
      obj.material.dispose();
    }
  });
  pmrem.dispose();

  return rt.texture;
}

// Pre-allocated color helpers (zero GC inside tick)
const _warmBg = new THREE.Color(STUDIO_TOKENS.dayWarmHex);
const _warmFog = new THREE.Color(STUDIO_TOKENS.dayWarmFogHex);
const _warmKey = new THREE.Color(STUDIO_TOKENS.dayWarmKeyHex);
const _darkBg = new THREE.Color(STUDIO_TOKENS.darkSlateHex);
const _darkFog = new THREE.Color(STUDIO_TOKENS.darkSlateFogHex);
const _darkFill = new THREE.Color(STUDIO_TOKENS.darkFillHex);
const _crispBg = new THREE.Color(STUDIO_TOKENS.dayCrispHex);
const _crispFog = new THREE.Color(STUDIO_TOKENS.dayCrispFogHex);
const _crispKey = new THREE.Color(STUDIO_TOKENS.dayCrispKeyHex);
const _hemiDaySky = new THREE.Color(STUDIO_TOKENS.hemiSkyHex);
const _hemiDayGround = new THREE.Color(STUDIO_TOKENS.hemiGroundHex);
const _hemiDarkSky = new THREE.Color("#2D3D56");
const _hemiDarkGround = new THREE.Color("#0D1018");
const _finWarm = new THREE.Color("#DCD7CE");
const _finDark = new THREE.Color("#222A3A");
const _finCrisp = new THREE.Color("#DCE0DF");
const _ringLight = new THREE.Color("#B8BFC9");
const _ringDark = new THREE.Color("#4B5B74");
const _tmpBg = new THREE.Color();
const _tmpFog = new THREE.Color();
const _tmpKey = new THREE.Color();
const _tmpSky = new THREE.Color();
const _tmpGround = new THREE.Color();
const _tmpFin = new THREE.Color();

/**
 * Architectural Daylight Chamber with:
 * - Finely tiled matte travertine/plaster floor (2.4m expansion joints)
 * - Recessed circular brushed-aluminum datum ring (radius: 3.4)
 * - 7 angled overhead skylight louver blades casting real diagonal shadow bands (sweeps 22°)
 * - 3 distant matte plaster gallery fins (z = -12, x = ±10, plus rear offset fin)
 * - Floating dark-chamber diagnostic motes emerging when uDarkMix > 0
 * - Continuous Warm Daylight -> Deep Diagnostic Slate -> Crisp Studio Daylight morph
 */
export function buildStudioRig(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): StudioRig {
  const group = new THREE.Group();
  group.name = "architectural-daylight-chamber";

  const bgColor = new THREE.Color(STUDIO_TOKENS.dayWarmHex);
  const fog = new THREE.FogExp2(STUDIO_TOKENS.dayWarmFogHex, STUDIO_TOKENS.fogDensity);
  scene.background = bgColor;
  scene.fog = fog;

  const envMap = buildSoftboxEnvironment(renderer);
  scene.environment = envMap;
  if ("environmentIntensity" in scene) {
    (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity =
      STUDIO_TOKENS.envIntensity;
  }

  // 1. Finely tiled matte travertine/plaster architectural floor (2.4m expansion joints)
  const floorGeo = new THREE.PlaneGeometry(86, 86);
  const floorMat = new THREE.MeshStandardMaterial({
    color: STUDIO_TOKENS.dayWarmHex,
    map: textures.travertineMap,
    bumpMap: textures.travertineBump,
    bumpScale: 0.012,
    roughness: 0.9,
    metalness: 0.0,
    fog: true,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0;
  floor.receiveShadow = true;
  group.add(floor);

  // Seamless chamber dome matching dynamic bg/fog
  const sweepGeo = new THREE.SphereGeometry(56, 32, 24);
  const sweepMat = new THREE.MeshBasicMaterial({
    color: STUDIO_TOKENS.dayWarmHex,
    side: THREE.BackSide,
    depthWrite: false,
    fog: true,
  });
  const sweep = new THREE.Mesh(sweepGeo, sweepMat);
  group.add(sweep);

  // 2. Recessed circular brushed-aluminum datum ring (radius: 3.4) directly beneath the stack
  const datumRingGeo = new THREE.RingGeometry(3.26, 3.4, 128);
  const datumRingMat = new THREE.MeshStandardMaterial({
    color: "#B8BFC9",
    metalness: 0.78,
    roughness: 0.3,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const datumRing = new THREE.Mesh(datumRingGeo, datumRingMat);
  datumRing.rotation.x = -Math.PI / 2;
  datumRing.position.y = 0.012;
  datumRing.receiveShadow = true;
  group.add(datumRing);

  const innerHairlineGeo = new THREE.RingGeometry(2.68, 2.705, 96);
  const innerHairlineMat = new THREE.MeshBasicMaterial({
    color: "#141619",
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  const innerHairline = new THREE.Mesh(innerHairlineGeo, innerHairlineMat);
  innerHairline.rotation.x = -Math.PI / 2;
  innerHairline.position.y = 0.014;
  group.add(innerHairline);

  // Cardinal architectural registration ticks on the datum ring
  const tickMat = new THREE.LineBasicMaterial({
    color: "#141619",
    transparent: true,
    opacity: 0.22,
  });
  const tickGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-4.15, 0.016, 0),
    new THREE.Vector3(-3.45, 0.016, 0),
    new THREE.Vector3(3.45, 0.016, 0),
    new THREE.Vector3(4.15, 0.016, 0),
    new THREE.Vector3(0, 0.016, -4.15),
    new THREE.Vector3(0, 0.016, -3.45),
    new THREE.Vector3(0, 0.016, 3.45),
    new THREE.Vector3(0, 0.016, 4.15),
  ]);
  const crossTicks = new THREE.LineSegments(tickGeo, tickMat);
  group.add(crossTicks);

  // Soft radial contact shadow beneath the suspended stack
  const shadowGeo = new THREE.PlaneGeometry(7.8, 6.2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const contactShadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadowMesh.rotation.x = -Math.PI / 2;
  contactShadowMesh.position.y = 0.018;
  group.add(contactShadowMesh);

  // 3. 3 Distant matte plaster gallery fins (z = -12, x = ±10 + offset rear monolith)
  const finMat = new THREE.MeshStandardMaterial({
    color: _finWarm.clone(),
    roughness: 0.88,
    metalness: 0.0,
    fog: true,
  });
  const finConfigs: readonly {
    pos: [number, number, number];
    size: [number, number, number];
    rotY: number;
  }[] = [
    { pos: [-10.0, 5.2, -12.0], size: [1.1, 10.4, 5.2], rotY: 0.16 },
    { pos: [10.0, 5.6, -12.0], size: [1.1, 11.2, 5.6], rotY: -0.18 },
    { pos: [-1.4, 6.4, -17.5], size: [11.5, 12.8, 0.9], rotY: 0.06 },
  ];
  const finGeos: THREE.BufferGeometry[] = [];
  for (const fc of finConfigs) {
    const fGeo = new THREE.BoxGeometry(fc.size[0], fc.size[1], fc.size[2]);
    finGeos.push(fGeo);
    const fin = new THREE.Mesh(fGeo, finMat);
    fin.position.set(fc.pos[0], fc.pos[1], fc.pos[2]);
    fin.rotation.y = fc.rotY;
    fin.castShadow = true;
    fin.receiveShadow = true;
    group.add(fin);
  }

  // 4. 7 Angled overhead skylight louver blades positioned between the directional key light & floor
  // Out of hero camera view — casts real, crisp diagonal sun-shadow bands sweeping across floor & stack
  const louverRig = new THREE.Group();
  louverRig.name = "skylight-louvers";
  louverRig.position.set(1.8, 10.6, 2.4);
  louverRig.rotation.y = 0.58; // Diagonal angle across the travertine chamber
  group.add(louverRig);

  const louverBladeGeo = new THREE.BoxGeometry(22.0, 0.2, 1.5);
  const louverBladeMat = new THREE.MeshStandardMaterial({
    color: "#CFCBC2",
    roughness: 0.85,
    metalness: 0.05,
  });
  const louverBlades: THREE.Mesh[] = [];
  for (let i = -3; i <= 3; i += 1) {
    const blade = new THREE.Mesh(louverBladeGeo, louverBladeMat);
    blade.position.set(0, 0, i * 2.42);
    blade.castShadow = true;
    blade.receiveShadow = false;
    louverRig.add(blade);
    louverBlades.push(blade);
  }

  // 5. Floating diagnostic motes drifting in the dark chamber (Beats 04–06, visible when uDarkMix > 0)
  const moteCount = 110;
  const motePositions = new Float32Array(moteCount * 3);
  const moteSeeds = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i += 1) {
    const a = (i * 2.39996) % (Math.PI * 2);
    const r = 1.6 + ((i * 7.13) % 6.2);
    motePositions[i * 3] = Math.cos(a) * r;
    motePositions[i * 3 + 1] = 0.6 + ((i * 3.71) % 4.6);
    motePositions[i * 3 + 2] = Math.sin(a) * r;
    moteSeeds[i] = i * 1.37;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motePositions, 3));
  const moteMat = new THREE.PointsMaterial({
    color: "#8DB0F8",
    size: 0.055,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.name = "diagnostic-motes";
  group.add(motes);

  // Lights: Overhead key DirectionalLight (casts real moving louver shadows even on software WebGL via 1024 map)
  const keyLight = new THREE.DirectionalLight(
    STUDIO_TOKENS.dayWarmKeyHex,
    STUDIO_TOKENS.dayWarmKeyIntensity,
  );
  keyLight.position.set(6.8, 16.5, 7.6);
  keyLight.target.position.set(0, 1.0, 0);
  keyLight.castShadow = true;
  const shadowSize = isSoftwareGl ? 1024 : 2048;
  keyLight.shadow.mapSize.set(shadowSize, shadowSize);
  keyLight.shadow.camera.left = -12.5;
  keyLight.shadow.camera.right = 12.5;
  keyLight.shadow.camera.top = 12.5;
  keyLight.shadow.camera.bottom = -12.5;
  keyLight.shadow.camera.near = 2.0;
  keyLight.shadow.camera.far = 36.0;
  keyLight.shadow.bias = -0.00045;
  keyLight.shadow.normalBias = 0.025;
  keyLight.shadow.radius = 3.2;
  scene.add(keyLight);
  scene.add(keyLight.target);

  const hemiLight = new THREE.HemisphereLight(
    STUDIO_TOKENS.hemiSkyHex,
    STUDIO_TOKENS.hemiGroundHex,
    STUDIO_TOKENS.hemiIntensity,
  );
  hemiLight.position.set(0, 20, 0);
  scene.add(hemiLight);

  const rimLight = new THREE.DirectionalLight(
    STUDIO_TOKENS.rimLightHex,
    STUDIO_TOKENS.rimLightIntensity,
  );
  rimLight.position.set(-8.2, 6.8, -8.4);
  scene.add(rimLight);

  scene.add(group);

  const update = (progress: number, timeSec: number, stackBaseY: number) => {
    const morph = computeEnvironmentMorph(progress);
    const { darkMix, crispMix, world } = morph;
    const isVault = world === "vault";

    // Toggle exterior architectural room cleanly so zero exterior floor/rings clip inside the vault
    group.visible = !isVault;

    // 1. Rotate overhead skylight louvers smoothly (sweeps 24° across Shots 01–02)
    const louverRot = computeLouverRotationRad(progress);
    for (let i = 0; i < louverBlades.length; i += 1) {
      const blade = louverBlades[i];
      if (blade) blade.rotation.x = louverRot;
    }

    // 2. Dynamic Exterior Daylight ↔ Cavernous Interior Fault Vault
    _tmpBg.copy(_warmBg).lerp(_crispBg, crispMix).lerp(_darkBg, darkMix);
    _tmpFog.copy(_warmFog).lerp(_crispFog, crispMix).lerp(_darkFog, darkMix);
    _tmpKey.copy(_warmKey).lerp(_crispKey, crispMix).lerp(_darkFill, darkMix);
    _tmpSky.copy(_hemiDaySky).lerp(_hemiDarkSky, darkMix);
    _tmpGround.copy(_hemiDayGround).lerp(_hemiDarkGround, darkMix);
    _tmpFin.copy(_finWarm).lerp(_finCrisp, crispMix).lerp(_finDark, darkMix);

    bgColor.copy(_tmpBg);
    fog.color.copy(_tmpFog);
    fog.density = isVault ? STUDIO_TOKENS.vaultFogDensity : STUDIO_TOKENS.fogDensity;
    sweepMat.color.copy(_tmpBg);
    floorMat.color.copy(_tmpBg);
    finMat.color.copy(_tmpFin);
    datumRingMat.color.copy(_ringLight).lerp(_ringDark, darkMix);
    innerHairlineMat.color.set(darkMix > 0.5 ? "#9EB4D8" : "#141619");
    innerHairlineMat.opacity = lerp(0.16, 0.24, darkMix);
    tickMat.color.set(darkMix > 0.5 ? "#9EB4D8" : "#141619");
    tickMat.opacity = lerp(0.22, 0.3, darkMix);

    const dayKeyInt = lerp(
      STUDIO_TOKENS.dayWarmKeyIntensity * 1.32,
      STUDIO_TOKENS.dayCrispKeyIntensity * 1.24,
      crispMix,
    );
    keyLight.color.copy(_tmpKey);
    keyLight.castShadow = !isVault;
    keyLight.intensity = isVault ? 0.45 : dayKeyInt;
    hemiLight.color.copy(_tmpSky);
    hemiLight.groundColor.copy(_tmpGround);
    hemiLight.intensity = isVault ? 0.52 : STUDIO_TOKENS.hemiIntensity * 0.56;
    rimLight.intensity = isVault ? 1.5 : STUDIO_TOKENS.rimLightIntensity * 0.85;
    rimLight.color.set(isVault ? "#7EA7FF" : "#FFFFFF");

    if ("environmentIntensity" in scene) {
      (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = isVault
        ? 0.28
        : STUDIO_TOKENS.envIntensity * 0.78;
    }

    // Contact shadow softens in dark chamber & adapts to vertical lift
    const shadowScale = 1 + Math.max(0, Math.min(1.5, stackBaseY - 0.35)) * 0.14;
    contactShadowMesh.scale.set(shadowScale, shadowScale, 1);
    shadowMat.opacity = lerp(
      Math.max(0.24, 0.5 - (stackBaseY - 0.35) * 0.14),
      0.16,
      darkMix,
    );

    // Floating diagnostic motes drift gently in the dark interior chamber
    moteMat.opacity = darkMix * 0.52;
    motes.visible = darkMix > 0.02;
    if (motes.visible) {
      motes.rotation.y = timeSec * 0.035;
      const posAttr = moteGeo.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < moteCount; i += 1) {
        const seed = moteSeeds[i] ?? 0;
        const baseY = 0.6 + ((i * 3.71) % 4.6);
        posAttr.setY(i, baseY + Math.sin(timeSec * 0.45 + seed) * 0.18);
      }
      posAttr.needsUpdate = true;
    }
  };

  return {
    group,
    keyLight,
    rimLight,
    hemiLight,
    envMap,
    contactShadowMesh,
    update,
    dispose: () => {
      floorGeo.dispose();
      floorMat.dispose();
      sweepGeo.dispose();
      sweepMat.dispose();
      datumRingGeo.dispose();
      datumRingMat.dispose();
      innerHairlineGeo.dispose();
      innerHairlineMat.dispose();
      tickGeo.dispose();
      tickMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      finGeos.forEach((g) => g.dispose());
      finMat.dispose();
      louverBladeGeo.dispose();
      louverBladeMat.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      envMap.dispose();
      scene.remove(group);
      scene.remove(keyLight);
      scene.remove(keyLight.target);
      scene.remove(hemiLight);
      scene.remove(rimLight);
    },
  };
}
