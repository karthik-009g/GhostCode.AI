import * as THREE from "three";

export interface ProceduralTexturePack {
  facadeAlbedo: THREE.CanvasTexture;
  facadeEmissive: THREE.CanvasTexture;
  facadeRoughness: THREE.CanvasTexture;
  facadeBump: THREE.CanvasTexture;
  ghostEmissive: THREE.CanvasTexture;
  stoneAlbedo: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  stoneNormal: THREE.CanvasTexture;
  brushedMetalNormal: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  asphaltAlbedo: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  fogSprite: THREE.CanvasTexture;
  lightBeam: THREE.CanvasTexture;
  billboards: THREE.CanvasTexture[];
  updateBrandBillboards: (brandName: string, accentHex: string) => void;
  dispose: () => void;
}

function seededRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function configureTexture(
  tex: THREE.CanvasTexture,
  isColor: boolean,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
) {
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Converts a grayscale heightfield canvas into a true tangent-space PBR Normal Map
 * via a 3x3 Sobel filter so architectural stone reveals and brushed metals catch crisp specular light.
 */
function heightCanvasToNormalTexture(
  srcCanvas: HTMLCanvasElement,
  strength: number,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const srcCtx = srcCanvas.getContext("2d")!;
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement("canvas");
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext("2d")!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return srcData[(wy * w + wx) * 4]! / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round(((dz * invLen) * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);
  return configureTexture(new THREE.CanvasTexture(outCanvas), false, maxAniso, repeatX, repeatY);
}

/**
 * Generates an anisotropic brushed-metal normal map for machined bronze, titanium, and dark steel.
 */
function createBrushedMetalNormal(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const rng = seededRng(77123);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const y = rng() * size;
    const x = rng() * size;
    const len = 18 + rng() * 90;
    const shade = Math.floor(96 + rng() * 64);
    ctx.fillStyle = `rgba(${shade}, ${shade}, ${shade}, 0.25)`;
    ctx.fillRect(x, y, len, 1);
  }

  return heightCanvasToNormalTexture(canvas, 1.4, maxAniso, 3, 3);
}

/**
 * Generates high-craft 1024x1024 architectural curtain-wall PBR maps with
 * interior room depth gradients, cove ceiling lights, mullions, and mechanical louvers.
 */
function createFacadeTextures(maxAniso: number) {
  const size = 1024;
  const rng = seededRng(202699);

  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext("2d")!;

  const emissiveCanvas = document.createElement("canvas");
  emissiveCanvas.width = size;
  emissiveCanvas.height = size;
  const eCtx = emissiveCanvas.getContext("2d")!;

  const ghostCanvas = document.createElement("canvas");
  ghostCanvas.width = size;
  ghostCanvas.height = size;
  const gCtx = ghostCanvas.getContext("2d")!;

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext("2d")!;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d")!;

  // Base dark titanium architectural cladding
  aCtx.fillStyle = "#141a24";
  aCtx.fillRect(0, 0, size, size);

  eCtx.fillStyle = "#000000";
  eCtx.fillRect(0, 0, size, size);

  gCtx.fillStyle = "#000000";
  gCtx.fillRect(0, 0, size, size);

  // Metal spandrels moderate roughness (0.52), glass ultra-glossy (0.09)
  rCtx.fillStyle = "#8a8a8a";
  rCtx.fillRect(0, 0, size, size);

  // Mullions raised, glass panes recessed
  bCtx.fillStyle = "#d8d8d8";
  bCtx.fillRect(0, 0, size, size);

  const cols = 12;
  const rows = 24;
  const cellW = size / cols;
  const cellH = size / rows;

  for (let r = 0; r < rows; r++) {
    const isMechanical = r === 7 || r === 17;
    const isExecutiveSuite = r === 2 || r === 12 || r === 21;
    const floorLitBias = isExecutiveSuite ? 0.78 : rng() > 0.28 ? 0.54 : 0.16;

    // Horizontal architectural spandrel band between floors
    aCtx.fillStyle = "#1c2430";
    aCtx.fillRect(0, r * cellH, size, 8);
    aCtx.fillStyle = "#2b3545";
    aCtx.fillRect(0, r * cellH + 8, size, 2);

    for (let c = 0; c < cols; c++) {
      const x = c * cellW;
      const y = r * cellH;
      const padX = 5;
      const padTop = 10;
      const padBot = 4;
      const w = cellW - padX * 2;
      const h = cellH - padTop - padBot;

      if (isMechanical) {
        aCtx.fillStyle = "#0d1219";
        aCtx.fillRect(x + 3, y + 6, cellW - 6, cellH - 10);
        aCtx.fillStyle = "#202938";
        for (let lv = 0; lv < 5; lv++) {
          aCtx.fillRect(x + 5, y + 8 + lv * 6, cellW - 10, 2);
        }
        rCtx.fillStyle = "#c0c0c0";
        rCtx.fillRect(x + 3, y + 6, cellW - 6, cellH - 10);
        bCtx.fillStyle = "#555555";
        bCtx.fillRect(x + 3, y + 6, cellW - 6, cellH - 10);
        continue;
      }

      // Deep reflective architectural glass pane
      const glassGrad = aCtx.createLinearGradient(x, y + padTop, x, y + padTop + h);
      glassGrad.addColorStop(0, "#1c2d40");
      glassGrad.addColorStop(0.45, "#0f1c2b");
      glassGrad.addColorStop(1, "#0a121c");
      aCtx.fillStyle = glassGrad;
      aCtx.fillRect(x + padX, y + padTop, w, h);

      // Glossy glass roughness & recessed bump
      rCtx.fillStyle = "#161616";
      rCtx.fillRect(x + padX, y + padTop, w, h);
      bCtx.fillStyle = "#484848";
      bCtx.fillRect(x + padX, y + padTop, w, h);

      // Lit architectural interior room with realistic ceiling cove strip & perspective fade
      if (rng() < floorLitBias) {
        const tone = rng();
        // Curated luxury architectural interior kelvin temperatures (2700K amber, 3500K warm ivory, 5200K crisp studio)
        let topCol = "#ffdfae";
        let midCol = "#c9965b";
        let botCol = "#2e241b";
        if (tone > 0.76) {
          topCol = "#d4f1ff";
          midCol = "#5b9dc2";
          botCol = "#132636";
        } else if (tone > 0.45) {
          topCol = "#fff3df";
          midCol = "#b8a892";
          botCol = "#262321";
        }

        const intensity = 0.5 + rng() * 0.5;
        const roomGrad = eCtx.createLinearGradient(x, y + padTop, x, y + padTop + h);
        roomGrad.addColorStop(0, topCol);
        roomGrad.addColorStop(0.28, midCol);
        roomGrad.addColorStop(1, botCol);

        eCtx.globalAlpha = intensity;
        eCtx.fillStyle = roomGrad;
        eCtx.fillRect(x + padX + 1, y + padTop + 1, w - 2, h - 2);

        // Bright architectural ceiling light fixture bar
        eCtx.fillStyle = "#fffaf0";
        eCtx.globalAlpha = intensity * 0.92;
        eCtx.fillRect(x + padX + 4, y + padTop + 2, w - 8, 3);

        // Subtle interior architectural column / mullion silhouette inside the room
        if (rng() > 0.42) {
          eCtx.fillStyle = "#080b10";
          eCtx.globalAlpha = 0.45;
          const colPos = x + padX + w * (0.28 + rng() * 0.44);
          eCtx.fillRect(colPos, y + padTop + 1, 4, h - 2);
        }

        // Occasional lowered architectural Venetian shade
        if (rng() > 0.65) {
          eCtx.fillStyle = "#090c12";
          eCtx.globalAlpha = 0.52;
          eCtx.fillRect(x + padX + 1, y + padTop + 1, w - 2, h * 0.36);
        }
        eCtx.globalAlpha = 1;
      }

      // Ghost / dead-code tower sparse crimson-amber emergency lighting
      if (rng() < 0.09) {
        const gGrad = gCtx.createLinearGradient(x, y + padTop, x, y + padTop + h);
        gGrad.addColorStop(0, rng() > 0.35 ? "#ff5b73" : "#e39552");
        gGrad.addColorStop(1, "#26080f");
        gCtx.fillStyle = gGrad;
        gCtx.globalAlpha = 0.55 + rng() * 0.45;
        gCtx.fillRect(x + padX + 1, y + padTop + 1, w - 2, h - 2);
        gCtx.globalAlpha = 1;
      }
    }
  }

  return {
    facadeAlbedo: configureTexture(new THREE.CanvasTexture(albedoCanvas), true, maxAniso, 1, 2),
    facadeEmissive: configureTexture(new THREE.CanvasTexture(emissiveCanvas), true, maxAniso, 1, 2),
    facadeRoughness: configureTexture(new THREE.CanvasTexture(roughCanvas), false, maxAniso, 1, 2),
    facadeBump: configureTexture(new THREE.CanvasTexture(bumpCanvas), false, maxAniso, 1, 2),
    ghostEmissive: configureTexture(new THREE.CanvasTexture(ghostCanvas), true, maxAniso, 1, 2),
  };
}

function createStoneTextures(maxAniso: number) {
  const size = 512;
  const rng = seededRng(8842);

  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext("2d")!;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d")!;

  // Warm honed charcoal-travertine architectural stone
  aCtx.fillStyle = "#363940";
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#848484";
  bCtx.fillRect(0, 0, size, size);

  // Fine mineral striations
  for (let i = 0; i < 4200; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rw = 2 + rng() * 14;
    const rh = 1 + rng() * 2.5;
    const shade = Math.floor(42 + rng() * 34);
    aCtx.fillStyle = `rgba(${shade + 4}, ${shade + 2}, ${shade}, 0.24)`;
    aCtx.fillRect(x, y, rw, rh);

    const bShade = Math.floor(110 + rng() * 38);
    bCtx.fillStyle = `rgba(${bShade}, ${bShade}, ${bShade}, 0.26)`;
    bCtx.fillRect(x, y, rw, rh);
  }

  // Precision architectural panel reveals & tie-holes
  aCtx.strokeStyle = "rgba(12, 14, 18, 0.58)";
  aCtx.lineWidth = 2;
  bCtx.strokeStyle = "rgba(32, 32, 32, 0.85)";
  bCtx.lineWidth = 2;

  for (let y = 0; y < size; y += 64) {
    aCtx.beginPath();
    aCtx.moveTo(0, y);
    aCtx.lineTo(size, y);
    aCtx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(size, y);
    bCtx.stroke();

    const offset = (y / 64) % 2 === 0 ? 0 : 64;
    for (let x = offset; x < size; x += 128) {
      aCtx.beginPath();
      aCtx.moveTo(x, y);
      aCtx.lineTo(x, y + 64);
      aCtx.stroke();

      bCtx.beginPath();
      bCtx.moveTo(x, y);
      bCtx.lineTo(x, y + 64);
      bCtx.stroke();
    }
  }

  return {
    stoneAlbedo: configureTexture(new THREE.CanvasTexture(albedoCanvas), true, maxAniso, 2, 2),
    stoneBump: configureTexture(new THREE.CanvasTexture(bumpCanvas), false, maxAniso, 2, 2),
    stoneNormal: heightCanvasToNormalTexture(bumpCanvas, 2.2, maxAniso, 2, 2),
  };
}

function createAsphaltTextures(maxAniso: number) {
  const size = 512;
  const rng = seededRng(55901);

  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext("2d")!;

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext("2d")!;

  aCtx.fillStyle = "#0c1018";
  aCtx.fillRect(0, 0, size, size);

  // Damp architectural stone/asphalt with glossy mirror puddles
  rCtx.fillStyle = "#484848";
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 65; i++) {
    const px = rng() * size;
    const py = rng() * size;
    const rx = 26 + rng() * 72;
    const ry = 36 + rng() * 115;
    const grad = rCtx.createRadialGradient(px, py, 2, px, py, Math.max(rx, ry));
    grad.addColorStop(0, "rgba(10, 10, 10, 0.92)");
    grad.addColorStop(0.65, "rgba(28, 28, 28, 0.48)");
    grad.addColorStop(1, "rgba(75, 75, 75, 0)");
    rCtx.fillStyle = grad;
    rCtx.beginPath();
    rCtx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    rCtx.fill();
  }

  for (let i = 0; i < 2200; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const v = Math.floor(14 + rng() * 20);
    aCtx.fillStyle = `rgba(${v}, ${v + 4}, ${v + 8}, 0.35)`;
    aCtx.fillRect(x, y, 2, 2);
  }

  aCtx.strokeStyle = "rgba(56, 68, 86, 0.22)";
  aCtx.lineWidth = 1.5;
  for (let x = 0; x < size; x += 128) {
    aCtx.beginPath();
    aCtx.moveTo(x, 0);
    aCtx.lineTo(x, size);
    aCtx.stroke();
  }
  for (let y = 0; y < size; y += 128) {
    aCtx.beginPath();
    aCtx.moveTo(0, y);
    aCtx.lineTo(size, y);
    aCtx.stroke();
  }

  return {
    asphaltAlbedo: configureTexture(new THREE.CanvasTexture(albedoCanvas), true, maxAniso, 6, 18),
    asphaltRoughness: configureTexture(new THREE.CanvasTexture(roughCanvas), false, maxAniso, 6, 18),
  };
}

function createSoftSprite(innerRgba: string, midRgba: string) {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, innerRgba);
  grad.addColorStop(0.45, midRgba);
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createLightBeamTexture() {
  const w = 128;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(w, h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const v = j / (h - 1);
      const u = (i / (w - 1) - 0.5) * 2;
      const spread = 0.22 + 0.65 * v;
      const alpha =
        Math.pow(1 - v, 1.9) *
        Math.exp(-Math.pow(u / spread, 2) * 1.7) *
        Math.min(1, v * 8);
      const idx = (j * w + i) * 4;
      img.data[idx] = 255;
      img.data[idx + 1] = 236;
      img.data[idx + 2] = 205;
      img.data[idx + 3] = Math.round(255 * alpha);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function paintBillboard(
  canvas: HTMLCanvasElement,
  heading: string,
  sub: string,
  accent: string,
  bars: readonly number[],
) {
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, 512, 256);

  ctx.fillStyle = "rgba(8, 12, 20, 0.9)";
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(10, 10, 492, 236);

  ctx.strokeStyle = "rgba(255,255,255,0.05)";
  ctx.lineWidth = 1;
  for (let x = 32; x < 490; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 12);
    ctx.lineTo(x, 244);
    ctx.stroke();
  }

  ctx.fillStyle = accent;
  ctx.font = "600 17px monospace";
  ctx.fillText(sub.toUpperCase(), 34, 58);

  ctx.fillStyle = "#f4efe6";
  ctx.font = "500 40px Georgia, serif";
  ctx.fillText(heading.slice(0, 18), 34, 120);

  bars.forEach((value, idx) => {
    const bx = 34 + idx * 88;
    const bh = 66 * value;
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillRect(bx, 152, 66, 66);
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.82;
    ctx.fillRect(bx, 152 + (66 - bh), 66, bh);
    ctx.globalAlpha = 1;
  });
}

function createBillboards(maxAniso: number) {
  const specs = [
    { heading: "GHOSTCODE", sub: "GLOBAL EDGE MESH · 11MS", accent: "#d9a45b", bars: [0.85, 0.92, 0.8, 0.97, 0.89] },
    { heading: "AUTH CITADEL", sub: "ZERO-TRUST SIGNING", accent: "#4cc9f0", bars: [0.95, 0.98, 0.91, 0.99, 0.94] },
    { heading: "LEDGER SPIRE", sub: "APPEND-ONLY JOURNAL", accent: "#6ea8fe", bars: [0.74, 0.88, 0.94, 0.86, 0.97] },
    { heading: "GHOST BASIN", sub: "142K UNREFERENCED LOC", accent: "#e14b63", bars: [0.22, 0.14, 0.65, 0.18, 0.31] },
  ];

  const canvases: HTMLCanvasElement[] = [];
  const textures = specs.map((spec) => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 256;
    paintBillboard(canvas, spec.heading, spec.sub, spec.accent, spec.bars);
    canvases.push(canvas);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, maxAniso);
    tex.needsUpdate = true;
    return tex;
  });

  const updateBrandBillboards = (brandName: string, accentHex: string) => {
    const c0 = canvases[0];
    const t0 = textures[0];
    if (c0 && t0) {
      paintBillboard(c0, brandName.toUpperCase(), "LIVE SPATIAL ARCHITECTURE", accentHex, specs[0]!.bars);
      t0.needsUpdate = true;
    }
    const c2 = canvases[2];
    const t2 = textures[2];
    if (c2 && t2) {
      paintBillboard(c2, `${brandName.toUpperCase()} CORE`, "99.99% CONTINUITY", accentHex, specs[2]!.bars);
      t2.needsUpdate = true;
    }
  };

  return { billboards: textures, updateBrandBillboards };
}

export function createProceduralTexturePack(maxAniso: number): ProceduralTexturePack {
  const facade = createFacadeTextures(maxAniso);
  const stone = createStoneTextures(maxAniso);
  const brushedMetalNormal = createBrushedMetalNormal(maxAniso);
  const asphalt = createAsphaltTextures(maxAniso);
  const fogSprite = createSoftSprite("rgba(255, 255, 255, 0.68)", "rgba(255, 255, 255, 0.18)");
  const contactShadow = createSoftSprite("rgba(0, 0, 0, 0.82)", "rgba(0, 0, 0, 0.34)");
  const lightBeam = createLightBeamTexture();
  const { billboards, updateBrandBillboards } = createBillboards(maxAniso);

  const all: THREE.Texture[] = [
    facade.facadeAlbedo,
    facade.facadeEmissive,
    facade.facadeRoughness,
    facade.facadeBump,
    facade.ghostEmissive,
    stone.stoneAlbedo,
    stone.stoneBump,
    stone.stoneNormal,
    brushedMetalNormal,
    contactShadow,
    asphalt.asphaltAlbedo,
    asphalt.asphaltRoughness,
    fogSprite,
    lightBeam,
    ...billboards,
  ];

  return {
    ...facade,
    ...stone,
    brushedMetalNormal,
    contactShadow,
    ...asphalt,
    fogSprite,
    lightBeam,
    billboards,
    updateBrandBillboards,
    dispose: () => {
      for (const tex of all) tex.dispose();
    },
  };
}
