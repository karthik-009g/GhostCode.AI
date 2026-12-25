export type TowerArchetype =
  | "monolith"
  | "spire"
  | "cantilever"
  | "vault"
  | "citadel"
  | "ghost";

export type BuildingStatus = "active" | "degraded" | "dead";

export interface BuildingBeforeAfter {
  beforeLabel: string;
  afterLabel: string;
  beforeSummary: string;
  afterSummary: string;
  beforeLatencyMs: number;
  afterLatencyMs: number;
  beforeCoupling: number;
  afterCoupling: number;
}

export interface BuildingConfig {
  id: string;
  name: string;
  code: string;
  districtId: string;
  districtName: string;
  archetype: TowerArchetype;
  position: readonly [number, number];
  width: number;
  depth: number;
  height: number;
  commitYear: number;
  healthScore: number;
  status: BuildingStatus;
  accentColor: string;
  dependencies: readonly string[];
  metrics: {
    requestsPerSec: number;
    linesOfCode: number;
    latencyMs: number;
    coveragePct: number;
  };
  summary: string;
  architectureNotes: readonly string[];
  beforeAfter: BuildingBeforeAfter;
  /** Optional custom .glb URL buyers can drop in to replace the procedural composite assembly. */
  glbUrl?: string;
}

export interface ChapterMood {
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

export interface ChapterConfig {
  id: string;
  roman: string;
  label: string;
  title: string;
  subtitle: string;
  manifesto: string;
  start: number;
  end: number;
  nightMood: ChapterMood;
  dayMood: ChapterMood;
  featuredBuildingId: string;
}

export interface InterstitialConfig {
  id: string;
  text: string;
  start: number;
  end: number;
}

export interface CameraWaypoint {
  t: number;
  position: readonly [number, number, number];
  target: readonly [number, number, number];
  fov: number;
  bank: number;
  warp: number;
}

export interface BrandPreset {
  id: string;
  label: string;
  industry: string;
  name: string;
  edition: string;
  tagline: string;
  accentHex: string;
  dayMode: boolean;
  rainEnabled: boolean;
}

export interface BrandOverrides {
  presetId: string;
  name: string;
  edition: string;
  tagline: string;
  accentHex: string;
}

export interface GhostCodeConfig {
  brand: {
    name: string;
    edition: string;
    tagline: string;
    preloaderHint: string;
    preloaderPhases: readonly [string, string, string];
    scrollHintStart: string;
    scrollHintEnd: string;
    watchAgainLabel: string;
    noWebGlMessage: string;
    defaultAccentHex: string;
  };
  presets: readonly BrandPreset[];
  scrollLengthVh: number;
  timelineRange: {
    minYear: number;
    maxYear: number;
  };
  worldBounds: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  };
  portalPosition: readonly [number, number, number];
  portalRotationY: number;
  portalZ: number;
  chapters: readonly ChapterConfig[];
  interstitials: readonly InterstitialConfig[];
  waypoints: readonly CameraWaypoint[];
  buildings: readonly BuildingConfig[];
  demoScanSteps: readonly {
    id: string;
    label: string;
    detail: string;
    chip: string;
  }[];
  demoStreamTranscript: string;
}

export const GHOSTCODE_CONFIG: GhostCodeConfig = {
  brand: {
    name: "GhostCode",
    edition: "From Fracture to Clarity · 2026",
    tagline: "Five architectural acts along one obsidian canal, from canted monoliths to daylight.",
    preloaderHint: "Scroll gently or select Tour to glide from Fracture to Clarity.",
    preloaderPhases: ["Surveying", "Casting", "Aligning"],
    scrollHintStart: "Scroll to begin",
    scrollHintEnd: "Replay flight",
    watchAgainLabel: "Replay Flight",
    noWebGlMessage: "This 3D architectural showcase requires WebGL 2 in a modern browser.",
    defaultAccentHex: "#e8b882",
  },
  presets: [
    {
      id: "ghostcode",
      label: "GhostCode Studio",
      industry: "Software & Systems Architecture",
      name: "GhostCode",
      edition: "From Fracture to Clarity · 2026",
      tagline: "Five architectural acts along one obsidian canal, from canted monoliths to daylight.",
      accentHex: "#e8b882",
      dayMode: false,
      rainEnabled: false,
    },
    {
      id: "aurelia",
      label: "Aurelia Capital",
      industry: "Global Finance & Private Wealth",
      name: "Aurelia Capital",
      edition: "Global Portfolio Monograph · 2026",
      tagline: "Measured capital infrastructure modeled across five sovereign courts.",
      accentHex: "#d8b888",
      dayMode: false,
      rainEnabled: false,
    },
    {
      id: "vanguard",
      label: "Vanguard Systems",
      industry: "Compute Infrastructure & Robotics",
      name: "Vanguard",
      edition: "Systems Architecture Study · 2026",
      tagline: "Distributed compute clusters arranged with quiet structural clarity.",
      accentHex: "#9cb4c9",
      dayMode: false,
      rainEnabled: false,
    },
    {
      id: "solis",
      label: "Studio Solis",
      industry: "Architecture & Waterfront Masterplan",
      name: "Studio Solis",
      edition: "Waterfront Masterplan · 2026",
      tagline: "Sculpted travertine, calm reflecting water, and warm daylight courts.",
      accentHex: "#c9a072",
      dayMode: true,
      rainEnabled: false,
    },
  ],
  scrollLengthVh: 1800,
  timelineRange: {
    minYear: 2021,
    maxYear: 2026,
  },
  worldBounds: {
    minX: -52,
    maxX: 52,
    minZ: -200,
    maxZ: 28,
  },
  portalPosition: [0, 0, -50],
  portalRotationY: 0,
  portalZ: -50,
  chapters: [
    {
      id: "gateway",
      roman: "01 / 05",
      label: "Fracture",
      title: "Fracture",
      subtitle: "Heavy canted concrete monoliths compressing the canal",
      manifesto: "Tilted brutalist monoliths crowd dark water, fractured by warm amber seams.",
      start: 0.0,
      end: 0.22,
      featuredBuildingId: "edge-gateway",
      nightMood: {
        skyHex: "#0B0D10",
        horizonHex: "#151920",
        fogHex: "#0D1015",
        fogDensity: 0.0112,
        keyColorHex: "#E8B882",
        keyIntensity: 1.65,
        fillColorHex: "#4B5B70",
        fillIntensity: 0.78,
        accentHex: "#E8B882",
      },
      dayMood: {
        skyHex: "#9AA8B7",
        horizonHex: "#D2CBC1",
        fogHex: "#C7C0B6",
        fogDensity: 0.0056,
        keyColorHex: "#FFF1DC",
        keyIntensity: 2.35,
        fillColorHex: "#8EA2B6",
        fillIntensity: 1.05,
        accentHex: "#A67C52",
      },
    },
    {
      id: "corridor",
      roman: "02 / 05",
      label: "Aperture",
      title: "Aperture",
      subtitle: "A single daylight slit slicing across dark obsidian water",
      manifesto: "A monolithic threshold parts to let one crisp shaft of daylight through.",
      start: 0.22,
      end: 0.42,
      featuredBuildingId: "auth-citadel",
      nightMood: {
        skyHex: "#0F141B",
        horizonHex: "#242C37",
        fogHex: "#161B23",
        fogDensity: 0.0094,
        keyColorHex: "#F4D6B2",
        keyIntensity: 2.05,
        fillColorHex: "#5E738C",
        fillIntensity: 0.9,
        accentHex: "#E8B882",
      },
      dayMood: {
        skyHex: "#A2B1C0",
        horizonHex: "#D7D1C7",
        fogHex: "#CCC5BC",
        fogDensity: 0.0048,
        keyColorHex: "#FFF4E3",
        keyIntensity: 2.6,
        fillColorHex: "#93A6BA",
        fillIntensity: 1.12,
        accentHex: "#9E7850",
      },
    },
    {
      id: "arteries",
      roman: "03 / 05",
      label: "Alignment",
      title: "Alignment",
      subtitle: "Stepped basalt slabs resolving from offset to plumb",
      manifesto: "Displaced concrete and basalt slabs slide smoothly into disciplined architectural order.",
      start: 0.42,
      end: 0.64,
      featuredBuildingId: "ledger-spire",
      nightMood: {
        skyHex: "#131820",
        horizonHex: "#2E3643",
        fogHex: "#1E242E",
        fogDensity: 0.0079,
        keyColorHex: "#FADDC0",
        keyIntensity: 2.38,
        fillColorHex: "#7186A0",
        fillIntensity: 1.0,
        accentHex: "#E8B882",
      },
      dayMood: {
        skyHex: "#AAB8C6",
        horizonHex: "#DDD6CC",
        fogHex: "#D1CBC2",
        fogDensity: 0.0042,
        keyColorHex: "#FFF6E8",
        keyIntensity: 2.75,
        fillColorHex: "#98ABBE",
        fillIntensity: 1.18,
        accentHex: "#A0764C",
      },
    },
    {
      id: "cathedral",
      roman: "04 / 05",
      label: "Bridge",
      title: "Bridge",
      subtitle: "Cantilevered concrete span framing the passage ahead",
      manifesto: "A low cantilevered arch frames the horizon as shadow gives way to light.",
      start: 0.64,
      end: 0.82,
      featuredBuildingId: "kernel-cathedral",
      nightMood: {
        skyHex: "#171D26",
        horizonHex: "#37404D",
        fogHex: "#242B36",
        fogDensity: 0.0071,
        keyColorHex: "#FFE1BF",
        keyIntensity: 2.6,
        fillColorHex: "#8096AF",
        fillIntensity: 1.08,
        accentHex: "#E8B882",
      },
      dayMood: {
        skyHex: "#B0BECB",
        horizonHex: "#E0D9CF",
        fogHex: "#D5CFC6",
        fogDensity: 0.0038,
        keyColorHex: "#FFF8EC",
        keyIntensity: 2.85,
        fillColorHex: "#9DB0C2",
        fillIntensity: 1.22,
        accentHex: "#A47A50",
      },
    },
    {
      id: "breach",
      roman: "05 / 05",
      label: "Renewal",
      title: "Renewal",
      subtitle: "Open reflecting basin anchored by one frosted-glass pavilion",
      manifesto: "The walls recede into calm water, leaving one pavilion catching clear daylight.",
      start: 0.82,
      end: 1.0,
      featuredBuildingId: "recovery-beacon",
      nightMood: {
        skyHex: "#1B2028",
        horizonHex: "#464F5B",
        fogHex: "#2D343F",
        fogDensity: 0.0054,
        keyColorHex: "#FFE3C2",
        keyIntensity: 2.95,
        fillColorHex: "#94ACC6",
        fillIntensity: 1.22,
        accentHex: "#E8B882",
      },
      dayMood: {
        skyHex: "#B9C5D1",
        horizonHex: "#E5DFD6",
        fogHex: "#DCD6CD",
        fogDensity: 0.0032,
        keyColorHex: "#FFFAF0",
        keyIntensity: 3.15,
        fillColorHex: "#A6B8CA",
        fillIntensity: 1.28,
        accentHex: "#A67C52",
      },
    },
  ],
  interstitials: [
    {
      id: "shift-1",
      text: "Through the monoliths, one vertical seam breaks open.",
      start: 0.2,
      end: 0.25,
    },
    {
      id: "shift-2",
      text: "Beneath the arch, the walls fall away to calm water.",
      start: 0.71,
      end: 0.76,
    },
  ],
  /**
   * 13 Choreographed Cinema Camera Waypoints along the single -Z obsidian canal spine:
   * Act 1 Fracture canyon -> 0.22 monolith wipe -> Act 2 Aperture slit ->
   * Act 3 Alignment reveal -> 0.74 low under-bridge frame wipe -> Act 5 Renewal pavilion.
   */
  waypoints: [
    { t: 0.0, position: [0.0, 3.8, 14.0], target: [0.0, 9.2, -26.0], fov: 35, bank: 0.0, warp: 0.0 },
    { t: 0.09, position: [-1.1, 3.6, 2.0], target: [0.4, 8.8, -36.0], fov: 34, bank: 0.014, warp: 0.0 },
    { t: 0.16, position: [0.8, 3.7, -12.0], target: [-0.2, 9.8, -50.0], fov: 36, bank: -0.016, warp: 0.08 },
    // 0.22: Foreground monolith wipe sliding crisply between the canted gate piers
    { t: 0.22, position: [0.0, 4.1, -26.0], target: [0.0, 10.6, -54.0], fov: 42, bank: 0.0, warp: 0.26 },
    // 0.30: Tall monolithic Aperture gate with vertical daylight slit over dark water
    { t: 0.3, position: [-0.6, 4.5, -36.0], target: [0.0, 12.0, -68.0], fov: 36, bank: 0.01, warp: 0.04 },
    { t: 0.39, position: [0.5, 4.8, -52.0], target: [0.0, 9.5, -88.0], fov: 38, bank: -0.012, warp: 0.05 },
    // 0.48–0.62: Alignment gallery watching individual slabs slide and rotate to plumb
    { t: 0.48, position: [1.6, 5.4, -69.0], target: [-0.6, 8.6, -104.0], fov: 36, bank: -0.02, warp: 0.0 },
    { t: 0.56, position: [-1.5, 5.2, -85.0], target: [0.5, 8.2, -118.0], fov: 35, bank: 0.02, warp: 0.0 },
    { t: 0.64, position: [0.0, 4.2, -101.0], target: [0.0, 6.2, -134.0], fov: 38, bank: 0.0, warp: 0.08 },
    // 0.74: Low cantilevered concrete bridge arch — camera flies directly underneath
    { t: 0.74, position: [0.0, 3.0, -124.0], target: [0.0, 4.4, -168.0], fov: 42, bank: 0.0, warp: 0.28 },
    // 0.82: Walls fall away into the wide calm obsidian reflecting basin
    { t: 0.82, position: [1.8, 3.8, -138.0], target: [0.0, 4.4, -168.0], fov: 39, bank: -0.012, warp: 0.06 },
    { t: 0.91, position: [10.5, 5.8, -141.0], target: [0.0, 4.1, -168.0], fov: 38, bank: -0.014, warp: 0.0 },
    { t: 1.0, position: [14.5, 6.8, -139.0], target: [0.0, 3.8, -168.0], fov: 39, bank: 0.0, warp: 0.0 },
  ],
  /**
   * 14 Landmark Composite Architectural Towers arranged in a sweeping S-curve bay & multi-plaza layout
   */
  buildings: [
    {
      id: "edge-gateway",
      name: "Edge Ingress Court",
      code: "01",
      districtId: "gateway",
      districtName: "Fracture",
      archetype: "vault",
      position: [-12, -10],
      width: 9.0,
      depth: 10.0,
      height: 36,
      commitYear: 2021,
      healthScore: 96,
      status: "active",
      accentColor: "#e8b882",
      dependencies: ["auth-citadel", "cdn-prism"],
      metrics: { requestsPerSec: 48200, linesOfCode: 18420, latencyMs: 11, coveragePct: 94 },
      summary: "Primary ingress colonnade tilted along the opening canyon, framing the obsidian canal threshold.",
      architectureNotes: [
        "Isolated circuit boundaries contain regional traffic surges before reaching inner district structures.",
        "Stateless routing layers keep edge handshake overhead predictable across global regions.",
      ],
      beforeAfter: {
        beforeLabel: "2022 Reverse Proxy",
        afterLabel: "2026 Edge Mesh",
        beforeSummary: "Single-region proxy tier with manual failover procedures and uneven cold response.",
        afterSummary: "Distributed edge layer with adaptive load governance and calm operational margins.",
        beforeLatencyMs: 94,
        afterLatencyMs: 11,
        beforeCoupling: 78,
        afterCoupling: 18,
      },
    },
    {
      id: "cdn-prism",
      name: "Asset Prism Gallery",
      code: "02",
      districtId: "gateway",
      districtName: "Fracture",
      archetype: "cantilever",
      position: [12, -20],
      width: 8.8,
      depth: 9.8,
      height: 34,
      commitYear: 2021,
      healthScore: 93,
      status: "active",
      accentColor: "#e8b882",
      dependencies: ["storefront-deck"],
      metrics: { requestsPerSec: 63900, linesOfCode: 12180, latencyMs: 8, coveragePct: 91 },
      summary: "Canted east wall volume dedicated to immutable static bundles, signed media delivery, and regional asset caching.",
      architectureNotes: [
        "Content-hashed manifests eliminate stale invalidation cycles across scheduled releases.",
        "Tiered delivery profiles align media payloads automatically to client display constraints.",
      ],
      beforeAfter: {
        beforeLabel: "2021 Origin Pull",
        afterLabel: "2026 Tiered Cache",
        beforeSummary: "Origin-bound media serving creating bottlenecks during peak release windows.",
        afterSummary: "Pre-warmed regional tiers sustaining consistent delivery with minimal origin load.",
        beforeLatencyMs: 310,
        afterLatencyMs: 8,
        beforeCoupling: 64,
        afterCoupling: 14,
      },
    },
    {
      id: "auth-citadel",
      name: "Auth Sanctum",
      code: "03",
      districtId: "corridor",
      districtName: "Aperture",
      archetype: "citadel",
      position: [-11, -50],
      width: 12.0,
      depth: 7.0,
      height: 44,
      commitYear: 2022,
      healthScore: 98,
      status: "active",
      accentColor: "#e8b882",
      dependencies: ["session-vault", "ledger-spire"],
      metrics: { requestsPerSec: 31400, linesOfCode: 24910, latencyMs: 14, coveragePct: 97 },
      summary: "Monolithic threshold gate framing the vertical daylight slit directly over the obsidian canal.",
      architectureNotes: [
        "Short-lived rotating credentials limit blast radius without adding friction to active sessions.",
        "Local asymmetric verification removes shared database contention from request paths.",
      ],
      beforeAfter: {
        beforeLabel: "2022 Stateful Sessions",
        afterLabel: "2026 Federated Identity",
        beforeSummary: "Centralized session lookups creating contention across concurrent API boundaries.",
        afterSummary: "Signed asymmetric tokens verified locally at the edge with minimal overhead.",
        beforeLatencyMs: 118,
        afterLatencyMs: 14,
        beforeCoupling: 86,
        afterCoupling: 21,
      },
    },
    {
      id: "storefront-deck",
      name: "Storefront Terrace",
      code: "04",
      districtId: "corridor",
      districtName: "Aperture",
      archetype: "monolith",
      position: [11, -50],
      width: 12.0,
      depth: 7.0,
      height: 44,
      commitYear: 2022,
      healthScore: 91,
      status: "active",
      accentColor: "#e8b882",
      dependencies: ["search-index", "billing-tower"],
      metrics: { requestsPerSec: 27850, linesOfCode: 46200, latencyMs: 24, coveragePct: 88 },
      summary: "East pier of the Aperture threshold framing server-rendered catalogs and progressive interface delivery.",
      architectureNotes: [
        "Streaming boundaries present primary editorial content ahead of secondary queries.",
        "Measured bundle budgets prevent gradual hydration regressions over successive releases.",
      ],
      beforeAfter: {
        beforeLabel: "2022 Client Bundle",
        afterLabel: "2026 Streaming Shell",
        beforeSummary: "Monolithic client payload delaying first interaction on mobile hardware.",
        afterSummary: "Incremental server rendering reducing perceived load time substantially.",
        beforeLatencyMs: 185,
        afterLatencyMs: 24,
        beforeCoupling: 72,
        afterCoupling: 28,
      },
    },
    {
      id: "session-vault",
      name: "Session Vault",
      code: "05",
      districtId: "corridor",
      districtName: "Aperture",
      archetype: "vault",
      position: [-16, -62],
      width: 9.0,
      depth: 9.0,
      height: 30,
      commitYear: 2022,
      healthScore: 89,
      status: "active",
      accentColor: "#e8b882",
      dependencies: ["event-bus"],
      metrics: { requestsPerSec: 52100, linesOfCode: 15800, latencyMs: 6, coveragePct: 92 },
      summary: "Paired concrete archive preserving ephemeral revocation lists, rate windows, and active presence state.",
      architectureNotes: [
        "Ring-sharded memory partitions absorb burst writes without global lock coordination.",
        "Automated expiry keeps resident footprints predictable across long operating cycles.",
      ],
      beforeAfter: {
        beforeLabel: "2022 Single Node",
        afterLabel: "2026 Sharded Ring",
        beforeSummary: "Unsharded primary store saturating single-core throughput under peak traffic.",
        afterSummary: "Partitioned ring topology delivering calm, predictable read performance.",
        beforeLatencyMs: 68,
        afterLatencyMs: 6,
        beforeCoupling: 61,
        afterCoupling: 19,
      },
    },
    {
      id: "search-index",
      name: "Retrieval Monolith",
      code: "06",
      districtId: "arteries",
      districtName: "Alignment",
      archetype: "spire",
      position: [-14, -76],
      width: 9.0,
      depth: 9.0,
      height: 28,
      commitYear: 2023,
      healthScore: 94,
      status: "active",
      accentColor: "#e8b882",
      dependencies: ["event-bus", "kernel-cathedral"],
      metrics: { requestsPerSec: 19600, linesOfCode: 31400, latencyMs: 19, coveragePct: 90 },
      summary: "Tapered retrieval structure uniting lexical and vector indexing across live architectural graphs.",
      architectureNotes: [
        "Incremental segment merges maintain index freshness shortly after upstream writes.",
        "Compact vector representations reduce memory requirements without losing recall quality.",
      ],
      beforeAfter: {
        beforeLabel: "2023 Table Scans",
        afterLabel: "2026 Hybrid Index",
        beforeSummary: "Direct relational scans competing with transactional replica bandwidth.",
        afterSummary: "Dedicated retrieval partitions isolating discovery workloads cleanly.",
        beforeLatencyMs: 420,
        afterLatencyMs: 19,
        beforeCoupling: 84,
        afterCoupling: 22,
      },
    },
    {
      id: "ledger-spire",
      name: "Immutable Ledger",
      code: "07",
      districtId: "arteries",
      districtName: "Alignment",
      archetype: "spire",
      position: [-14, -90],
      width: 9.2,
      depth: 9.2,
      height: 30,
      commitYear: 2023,
      healthScore: 97,
      status: "active",
      accentColor: "#e8b882",
      dependencies: ["billing-tower", "kernel-cathedral"],
      metrics: { requestsPerSec: 14200, linesOfCode: 38900, latencyMs: 22, coveragePct: 99 },
      summary: "Stepped basalt volume resolving from lateral offset into exact vertical alignment along the canal.",
      architectureNotes: [
        "Append-only journal entries allow historical states to be reconstructed faithfully.",
        "Idempotency keys absorb duplicate delivery attempts across external payment rails.",
      ],
      beforeAfter: {
        beforeLabel: "2023 Mutable Rows",
        afterLabel: "2026 Append-Only Journal",
        beforeSummary: "In-place balance mutations vulnerable to race conditions and drift.",
        afterSummary: "Serializable double-entry ledger with reproducible reconciliation trails.",
        beforeLatencyMs: 145,
        afterLatencyMs: 22,
        beforeCoupling: 91,
        afterCoupling: 24,
      },
    },
    {
      id: "billing-tower",
      name: "Metering House",
      code: "08",
      districtId: "arteries",
      districtName: "Alignment",
      archetype: "cantilever",
      position: [14, -84],
      width: 9.0,
      depth: 9.0,
      height: 29,
      commitYear: 2024,
      healthScore: 86,
      status: "active",
      accentColor: "#e8b882",
      dependencies: ["event-bus", "telemetry-observatory"],
      metrics: { requestsPerSec: 11800, linesOfCode: 29300, latencyMs: 31, coveragePct: 87 },
      summary: "Stacked east-bank volume whose concrete tiers lock into plumb symmetry as progress crosses Act 3.",
      architectureNotes: [
        "Windowed aggregation compacts high-frequency metering intervals reliably.",
        "Replayable dead-letter queues preserve every billable record during upstream pauses.",
      ],
      beforeAfter: {
        beforeLabel: "2024 Nightly Batch",
        afterLabel: "2026 Stream Metering",
        beforeSummary: "Overnight batch scripts delaying reconciliation and invoicing visibility.",
        afterSummary: "Continuous windowed aggregation surfacing spend clarity in near real time.",
        beforeLatencyMs: 380,
        afterLatencyMs: 31,
        beforeCoupling: 77,
        afterCoupling: 31,
      },
    },
    {
      id: "event-bus",
      name: "Event Relay Court",
      code: "09",
      districtId: "arteries",
      districtName: "Alignment",
      archetype: "monolith",
      position: [14, -100],
      width: 9.2,
      depth: 9.2,
      height: 28,
      commitYear: 2024,
      healthScore: 95,
      status: "active",
      accentColor: "#e8b882",
      dependencies: ["kernel-cathedral", "telemetry-observatory"],
      metrics: { requestsPerSec: 94500, linesOfCode: 21700, latencyMs: 9, coveragePct: 93 },
      summary: "Partitioned log broker separating synchronous product surfaces from background compute workers.",
      architectureNotes: [
        "Schema contracts maintain backward compatibility across evolving topic publishers.",
        "Measured backpressure keeps downstream consumers stable during replay windows.",
      ],
      beforeAfter: {
        beforeLabel: "2023 Webhook Chains",
        afterLabel: "2026 Partitioned Spine",
        beforeSummary: "Chained synchronous calls propagating failures whenever a single service restarted.",
        afterSummary: "Durable log partitions decoupling producers and workers cleanly.",
        beforeLatencyMs: 260,
        afterLatencyMs: 9,
        beforeCoupling: 89,
        afterCoupling: 17,
      },
    },
    {
      id: "kernel-cathedral",
      name: "Cantilever Bridge Span",
      code: "10",
      districtId: "cathedral",
      districtName: "Bridge",
      archetype: "citadel",
      position: [0, -126],
      width: 28.0,
      depth: 10.0,
      height: 12,
      commitYear: 2024,
      healthScore: 99,
      status: "active",
      accentColor: "#e8b882",
      dependencies: ["telemetry-observatory", "legacy-monolith"],
      metrics: { requestsPerSec: 78300, linesOfCode: 52400, latencyMs: 12, coveragePct: 98 },
      summary: "The central stepped monolith coordinating scheduling, consensus, and progressive release planes across all five districts.",
      architectureNotes: [
        "Progressive canary verification pauses faulty releases automatically before broad rollout.",
        "Dual-plane switching preserves continuity during structural upgrades.",
      ],
      beforeAfter: {
        beforeLabel: "2023 Manual Releases",
        afterLabel: "2026 Declarative Kernel",
        beforeSummary: "Scheduled weekend cutovers relying on fragile manual orchestration steps.",
        afterSummary: "Self-verifying release planes enabling calm, continuous deployments.",
        beforeLatencyMs: 150,
        afterLatencyMs: 12,
        beforeCoupling: 74,
        afterCoupling: 16,
      },
    },
    {
      id: "telemetry-observatory",
      name: "Observation Tower",
      code: "11",
      districtId: "cathedral",
      districtName: "Bridge",
      archetype: "spire",
      position: [-20, -126],
      width: 7.0,
      depth: 8.0,
      height: 18,
      commitYear: 2025,
      healthScore: 94,
      status: "active",
      accentColor: "#e8b882",
      dependencies: ["orphan-worker"],
      metrics: { requestsPerSec: 112000, linesOfCode: 27600, latencyMs: 15, coveragePct: 91 },
      summary: "West abutment pier anchoring the low cantilevered arch spanning the obsidian canal.",
      architectureNotes: [
        "Tail-based sampling preserves full diagnostic traces while controlling storage growth.",
        "Release identifiers map directly onto service performance histories.",
      ],
      beforeAfter: {
        beforeLabel: "2024 Fragmented Logs",
        afterLabel: "2026 Unified Observation",
        beforeSummary: "Disconnected text archives requiring lengthy manual triage during incidents.",
        afterSummary: "Correlated traces pinpointing structural regressions quickly and calmly.",
        beforeLatencyMs: 210,
        afterLatencyMs: 15,
        beforeCoupling: 69,
        afterCoupling: 20,
      },
    },
    {
      id: "legacy-monolith",
      name: "Legacy Archive Block",
      code: "12",
      districtId: "breach",
      districtName: "Renewal",
      archetype: "ghost",
      position: [-30, -182],
      width: 10.0,
      depth: 10.0,
      height: 22,
      commitYear: 2021,
      healthScore: 28,
      status: "dead",
      accentColor: "#b36a5e",
      dependencies: ["orphan-worker"],
      metrics: { requestsPerSec: 12, linesOfCode: 142800, latencyMs: 890, coveragePct: 19 },
      summary: "Distant low plinth receding into basin mist, marking the quiet boundary of legacy retirement.",
      architectureNotes: [
        "A large majority of exported modules show zero live invocations over recent quarters.",
        "Planned incremental extraction moves remaining responsibilities into Metering House.",
      ],
      beforeAfter: {
        beforeLabel: "Dormant Archive State",
        afterLabel: "Planned Extraction",
        beforeSummary: "Tangled legacy monolith holding significant cluster memory for minimal traffic.",
        afterSummary: "Retired legacy boundaries returning operational headroom and clarity.",
        beforeLatencyMs: 890,
        afterLatencyMs: 28,
        beforeCoupling: 96,
        afterCoupling: 15,
      },
    },
    {
      id: "orphan-worker",
      name: "Dormant Sync Annex",
      code: "13",
      districtId: "breach",
      districtName: "Renewal",
      archetype: "ghost",
      position: [30, -186],
      width: 9.0,
      depth: 9.0,
      height: 18,
      commitYear: 2022,
      healthScore: 34,
      status: "degraded",
      accentColor: "#b36a5e",
      dependencies: ["recovery-beacon"],
      metrics: { requestsPerSec: 84, linesOfCode: 64300, latencyMs: 640, coveragePct: 27 },
      summary: "Peripheral marker receding into atmospheric haze across the wide reflecting basin.",
      architectureNotes: [
        "Periodic retry loops produce unnecessary load across shared queue resources.",
        "Static graph analysis isolates unreachable worker handlers ready for archival.",
      ],
      beforeAfter: {
        beforeLabel: "Polling Annex",
        afterLabel: "Event Subscriber",
        beforeSummary: "Continuous polling cycles creating idle overhead and occasional timeouts.",
        afterSummary: "Event-driven relay subscriber operating quietly on demand.",
        beforeLatencyMs: 640,
        afterLatencyMs: 18,
        beforeCoupling: 88,
        afterCoupling: 19,
      },
    },
    {
      id: "recovery-beacon",
      name: "Renewal Pavilion",
      code: "14",
      districtId: "breach",
      districtName: "Renewal",
      archetype: "spire",
      position: [0, -168],
      width: 18.0,
      depth: 12.0,
      height: 9,
      commitYear: 2026,
      healthScore: 98,
      status: "active",
      accentColor: "#e8b882",
      dependencies: [],
      metrics: { requestsPerSec: 41000, linesOfCode: 19200, latencyMs: 10, coveragePct: 96 },
      summary: "Terminal monolith charting gradual consolidation of legacy blocks into a quiet, maintainable whole.",
      architectureNotes: [
        "Continuous graph reviews catch new circular dependencies prior to merge.",
        "Anchors the far horizon of the district as the culmination of the architectural study.",
      ],
      beforeAfter: {
        beforeLabel: "Annual Reviews",
        afterLabel: "Continuous Synthesis",
        beforeSummary: "Periodic manual audits overlooking transitive dead modules across teams.",
        afterSummary: "Steady structural visibility embedded into everyday engineering review.",
        beforeLatencyMs: 520,
        afterLatencyMs: 10,
        beforeCoupling: 81,
        afterCoupling: 12,
      },
    },
  ],
  demoScanSteps: [
    {
      id: "ast",
      label: "Parse AST & Module Graph",
      detail: "Indexed 1,482 TypeScript modules across 5 architectural districts.",
      chip: "1,482 modules",
    },
    {
      id: "deps",
      label: "Trace Runtime Dependencies",
      detail: "Mapped 412 active call conduits and 18 circular import edges.",
      chip: "412 links",
    },
    {
      id: "dead",
      label: "Isolate Dead-Code Blackouts",
      detail: "Flagged 142k LOC in Legacy Billing Monolith with <1% live traffic.",
      chip: "2 ghost zones",
    },
    {
      id: "plan",
      label: "Synthesize Recovery Blueprint",
      detail: "Generated zero-downtime strangler plan reclaiming 38% cluster footprint.",
      chip: "+34 pts health",
    },
  ],
  demoStreamTranscript:
    "Diagnostic sweep complete across 5 districts. Edge Ingress and Core Execution Cathedral hold 98/100 architectural clarity. Two legacy monoliths in Ghost Basin account for 79% of p99 latency spikes and 142,800 unreferenced lines. Recommended action: route remaining shadow traffic to Billing & Metering Engine and decommission GHT-91.",
};
