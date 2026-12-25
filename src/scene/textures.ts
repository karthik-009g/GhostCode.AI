import * as THREE from "three";

export interface ProceduralTextureSet {
  aluminumBump: THREE.CanvasTexture;
  aluminumRoughness: THREE.CanvasTexture;
  glassTraceMap: THREE.CanvasTexture;
  glassTraceBump: THREE.CanvasTexture;
  glassRoughness: THREE.CanvasTexture;
  ceramicRoughness: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  floorGrain: THREE.CanvasTexture;
  travertineMap: THREE.CanvasTexture;
  travertineBump: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to allocate 2D canvas context for procedural textures.");
  }
  return [canvas, ctx];
}

function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Generates crisp, zero-404 procedural PBR maps tuned for Swiss industrial hardware:
 * bead-blasted/brushed anodized aluminum, frosted borosilicate glass with etched optical traces,
 * matte ceramic micro-grain, cyclorama floor grain, and soft radial grounding shadow.
 */
export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.max(1, Math.min(8, maxAnisotropy));

  // 1. Brushed anodized aluminum bump & roughness
  const [alumCanvas, alumCtx] = makeCanvas(512);
  alumCtx.fillStyle = "#808080";
  alumCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 1) {
    const shade = 114 + Math.floor(hash1(y * 1.7) * 28);
    alumCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    alumCtx.fillRect(0, y, 512, 1);
  }
  for (let i = 0; i < 650; i += 1) {
    const y = Math.floor(hash1(i * 3.1) * 512);
    const x = Math.floor(hash1(i * 7.3) * 512);
    const len = 40 + Math.floor(hash1(i * 11.7) * 180);
    const v = 98 + Math.floor(hash1(i * 13.9) * 62);
    alumCtx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    alumCtx.fillRect(x, y, len, 1);
  }
  const aluminumBump = new THREE.CanvasTexture(alumCanvas);
  aluminumBump.wrapS = THREE.RepeatWrapping;
  aluminumBump.wrapT = THREE.RepeatWrapping;
  aluminumBump.repeat.set(2, 2);
  aluminumBump.anisotropy = aniso;

  const [alumRCanvas, alumRCtx] = makeCanvas(512);
  alumRCtx.fillStyle = "#484848"; // ~0.28 baseline roughness
  alumRCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 1) {
    const v = 64 + Math.floor(hash1(y * 2.3 + 41) * 26);
    alumRCtx.fillStyle = `rgb(${v},${v},${v})`;
    alumRCtx.fillRect(0, y, 512, 1);
  }
  const aluminumRoughness = new THREE.CanvasTexture(alumRCanvas);
  aluminumRoughness.wrapS = THREE.RepeatWrapping;
  aluminumRoughness.wrapT = THREE.RepeatWrapping;
  aluminumRoughness.repeat.set(2, 2);
  aluminumRoughness.anisotropy = aniso;

  // 2. Frosted borosilicate glass with fine etched Swiss circuit / optical traces
  const [traceColorCanvas, traceColorCtx] = makeCanvas(1024);
  traceColorCtx.clearRect(0, 0, 1024, 1024);
  traceColorCtx.fillStyle = "#E7ECF2";
  traceColorCtx.fillRect(0, 0, 1024, 1024);

  const [traceBumpCanvas, traceBumpCtx] = makeCanvas(1024);
  traceBumpCtx.fillStyle = "#888888";
  traceBumpCtx.fillRect(0, 0, 1024, 1024);

  const [glassRCanvas, glassRCtx] = makeCanvas(1024);
  // Subtle micro-frosted baseline (~0.12 -> grayscale ~31)
  glassRCtx.fillStyle = "rgb(34,34,34)";
  glassRCtx.fillRect(0, 0, 1024, 1024);

  // Subtle frost grain
  for (let i = 0; i < 4200; i += 1) {
    const x = hash1(i * 19.1) * 1024;
    const y = hash1(i * 23.7) * 1024;
    const r = 1 + hash1(i * 29.3) * 3.5;
    glassRCtx.fillStyle = "rgba(58,58,58,0.18)";
    glassRCtx.fillRect(x, y, r, r);
  }

  // Outer optical registration frame & fine datum ticks
  const drawTrace = (fn: (ctx: CanvasRenderingContext2D) => void, color: string, bump: string, rough: string) => {
    traceColorCtx.save();
    traceColorCtx.strokeStyle = color;
    traceColorCtx.fillStyle = color;
    fn(traceColorCtx);
    traceColorCtx.restore();

    traceBumpCtx.save();
    traceBumpCtx.strokeStyle = bump;
    traceBumpCtx.fillStyle = bump;
    fn(traceBumpCtx);
    traceBumpCtx.restore();

    glassRCtx.save();
    glassRCtx.strokeStyle = rough;
    glassRCtx.fillStyle = rough;
    fn(glassRCtx);
    glassRCtx.restore();
  };

  drawTrace(
    (ctx) => {
      ctx.lineWidth = 3.5;
      ctx.strokeRect(52, 52, 920, 920);
      ctx.lineWidth = 1.8;
      ctx.strokeRect(84, 84, 856, 856);
    },
    "rgba(66,76,92,0.72)",
    "rgb(34,34,34)",
    "rgb(138,138,138)",
  );

  // Swiss precision circuit routing lines (orthographic + 45° chamfers, zero clutter)
  const paths: readonly (readonly [number, number][])[] = [
    [[140, 220], [320, 220], [370, 270], [640, 270]],
    [[140, 250], [305, 250], [355, 300], [520, 300], [560, 340], [870, 340]],
    [[140, 512], [280, 512], [320, 472], [700, 472], [740, 512], [884, 512]],
    [[140, 540], [295, 540], [335, 580], [685, 580], [725, 540], [884, 540]],
    [[180, 740], [420, 740], [470, 690], [840, 690]],
    [[180, 772], [440, 772], [490, 722], [760, 722], [800, 762], [884, 762]],
    [[240, 120], [240, 340], [280, 380], [280, 680]],
    [[780, 120], [780, 300], [740, 340], [740, 660], [700, 700], [700, 890]],
    [[512, 120], [512, 230]],
    [[512, 790], [512, 904]],
  ];

  drawTrace(
    (ctx) => {
      ctx.lineWidth = 3.0;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const poly of paths) {
        ctx.beginPath();
        poly.forEach(([x, y], idx) => {
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
        const first = poly[0];
        const last = poly[poly.length - 1];
        if (first) {
          ctx.beginPath();
          ctx.arc(first[0], first[1], 7, 0, Math.PI * 2);
          ctx.fill();
        }
        if (last) {
          ctx.beginPath();
          ctx.arc(last[0], last[1], 6, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    },
    "rgba(54,64,78,0.78)",
    "rgb(22,22,22)",
    "rgb(174,174,174)",
  );

  // Corner optical crosshair fiducials
  const fiducials: readonly [number, number][] = [
    [118, 118],
    [906, 118],
    [118, 906],
    [906, 906],
  ];
  drawTrace(
    (ctx) => {
      ctx.lineWidth = 2.4;
      for (const [fx, fy] of fiducials) {
        ctx.beginPath();
        ctx.moveTo(fx - 16, fy);
        ctx.lineTo(fx + 16, fy);
        ctx.moveTo(fx, fy - 16);
        ctx.lineTo(fx, fy + 16);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(fx, fy, 9, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Subtle top-left datum bars
      for (let i = 0; i < 6; i += 1) {
        ctx.fillRect(156 + i * 18, 108, 7, 16);
      }
    },
    "rgba(42,50,62,0.84)",
    "rgb(18,18,18)",
    "rgb(184,184,184)",
  );

  // Subtle bus parallel grid ticks inside center band
  drawTrace(
    (ctx) => {
      ctx.lineWidth = 1.6;
      for (let x = 220; x <= 804; x += 24) {
        ctx.beginPath();
        ctx.moveTo(x, 418);
        ctx.lineTo(x, 438);
        ctx.stroke();
      }
      for (let x = 220; x <= 804; x += 24) {
        ctx.beginPath();
        ctx.moveTo(x, 606);
        ctx.lineTo(x, 626);
        ctx.stroke();
      }
    },
    "rgba(72,82,96,0.56)",
    "rgb(48,48,48)",
    "rgb(126,126,126)",
  );

  const glassTraceMap = new THREE.CanvasTexture(traceColorCanvas);
  glassTraceMap.colorSpace = THREE.SRGBColorSpace;
  glassTraceMap.anisotropy = aniso;

  const glassTraceBump = new THREE.CanvasTexture(traceBumpCanvas);
  glassTraceBump.anisotropy = aniso;

  const glassRoughness = new THREE.CanvasTexture(glassRCanvas);
  glassRoughness.anisotropy = aniso;

  // 3. Matte ceramic white micro-grain roughness
  const [cerCanvas, cerCtx] = makeCanvas(256);
  cerCtx.fillStyle = "rgb(148,148,148)"; // ~0.58 ceramic satin-matte
  cerCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i += 1) {
    const x = Math.floor(hash1(i * 5.7) * 256);
    const y = Math.floor(hash1(i * 9.3) * 256);
    const v = 132 + Math.floor(hash1(i * 17.1) * 34);
    cerCtx.fillStyle = `rgb(${v},${v},${v})`;
    cerCtx.fillRect(x, y, 2, 2);
  }
  const ceramicRoughness = new THREE.CanvasTexture(cerCanvas);
  ceramicRoughness.wrapS = THREE.RepeatWrapping;
  ceramicRoughness.wrapT = THREE.RepeatWrapping;
  ceramicRoughness.repeat.set(3, 3);

  // 4. Soft studio contact shadow disc
  const [shCanvas, shCtx] = makeCanvas(512);
  const grad = shCtx.createRadialGradient(256, 256, 18, 256, 256, 246);
  grad.addColorStop(0.0, "rgba(20, 22, 26, 0.34)");
  grad.addColorStop(0.45, "rgba(20, 22, 26, 0.16)");
  grad.addColorStop(0.75, "rgba(20, 22, 26, 0.05)");
  grad.addColorStop(1.0, "rgba(20, 22, 26, 0.0)");
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 512, 512);
  const contactShadow = new THREE.CanvasTexture(shCanvas);

  // 5. Subtle seamless daylight studio cyclorama floor texture
  const [flCanvas, flCtx] = makeCanvas(512);
  flCtx.fillStyle = "#ECECE8";
  flCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6000; i += 1) {
    const x = Math.floor(hash1(i * 3.7) * 512);
    const y = Math.floor(hash1(i * 8.1) * 512);
    const d = Math.floor(hash1(i * 14.3) * 8) - 4;
    flCtx.fillStyle = `rgb(${236 + d},${236 + d},${232 + d})`;
    flCtx.fillRect(x, y, 2, 2);
  }
  const floorGrain = new THREE.CanvasTexture(flCanvas);
  floorGrain.colorSpace = THREE.SRGBColorSpace;
  floorGrain.wrapS = THREE.RepeatWrapping;
  floorGrain.wrapT = THREE.RepeatWrapping;
  floorGrain.repeat.set(16, 16);

  // 6. Finely tiled matte travertine / plaster architectural floor (2.4m expansion joints + mineral grain)
  const [travCanvas, travCtx] = makeCanvas(512);
  travCtx.fillStyle = "#F5F3EE"; // White-calibrated base multiplied by dynamic floor albedo color
  travCtx.fillRect(0, 0, 512, 512);
  // Subtle mineral bands & warm travertine veining
  for (let y = 0; y < 512; y += 2) {
    const band = Math.sin(y * 0.045) * 4 + (hash1(y * 3.3) - 0.5) * 6;
    const v = Math.min(255, Math.max(222, Math.round(244 + band)));
    travCtx.fillStyle = `rgb(${v},${v - 1},${v - 4})`;
    travCtx.fillRect(0, y, 512, 2);
  }
  for (let i = 0; i < 4800; i += 1) {
    const x = Math.floor(hash1(i * 6.7) * 512);
    const y = Math.floor(hash1(i * 11.3) * 512);
    const d = Math.floor(hash1(i * 15.9) * 14) - 7;
    const v = Math.min(252, Math.max(216, 241 + d));
    travCtx.fillStyle = `rgba(${v},${v - 1},${v - 4},0.55)`;
    travCtx.fillRect(x, y, 3, 1);
  }
  // Crisp hairline expansion joints (2x2 tiles per repeat = 2.4m slabs over 4.8m repeat)
  travCtx.strokeStyle = "rgba(70, 66, 58, 0.24)";
  travCtx.lineWidth = 2;
  travCtx.strokeRect(1, 1, 254, 254);
  travCtx.strokeRect(256, 1, 255, 254);
  travCtx.strokeRect(1, 256, 254, 255);
  travCtx.strokeRect(256, 256, 255, 255);

  const [travBCanvas, travBCtx] = makeCanvas(512);
  travBCtx.fillStyle = "#909090";
  travBCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 3600; i += 1) {
    const x = Math.floor(hash1(i * 8.9) * 512);
    const y = Math.floor(hash1(i * 14.1) * 512);
    const v = 132 + Math.floor(hash1(i * 19.7) * 24);
    travBCtx.fillStyle = `rgb(${v},${v},${v})`;
    travBCtx.fillRect(x, y, 2, 1);
  }
  travBCtx.strokeStyle = "#343434";
  travBCtx.lineWidth = 3;
  travBCtx.strokeRect(1, 1, 254, 254);
  travBCtx.strokeRect(256, 1, 255, 254);
  travBCtx.strokeRect(1, 256, 254, 255);
  travBCtx.strokeRect(256, 256, 255, 255);

  const travertineMap = new THREE.CanvasTexture(travCanvas);
  travertineMap.colorSpace = THREE.SRGBColorSpace;
  travertineMap.wrapS = THREE.RepeatWrapping;
  travertineMap.wrapT = THREE.RepeatWrapping;
  travertineMap.repeat.set(18, 18); // ~2.4m grid over 86m chamber floor
  travertineMap.anisotropy = aniso;

  const travertineBump = new THREE.CanvasTexture(travBCanvas);
  travertineBump.wrapS = THREE.RepeatWrapping;
  travertineBump.wrapT = THREE.RepeatWrapping;
  travertineBump.repeat.set(18, 18);
  travertineBump.anisotropy = aniso;

  return {
    aluminumBump,
    aluminumRoughness,
    glassTraceMap,
    glassTraceBump,
    glassRoughness,
    ceramicRoughness,
    contactShadow,
    floorGrain,
    travertineMap,
    travertineBump,
    dispose: () => {
      aluminumBump.dispose();
      aluminumRoughness.dispose();
      glassTraceMap.dispose();
      glassTraceBump.dispose();
      glassRoughness.dispose();
      ceramicRoughness.dispose();
      contactShadow.dispose();
      floorGrain.dispose();
      travertineMap.dispose();
      travertineBump.dispose();
    },
  };
}
