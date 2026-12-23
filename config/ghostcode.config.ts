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
    edition: "Spatial Architecture Showcase · 2026",
    tagline: "One platform. Five districts. Every system revealed in a single flight.",
    preloaderHint: "Scroll slowly or launch Guided Tour. Fully customizable in Brand Studio.",
    preloaderPhases: ["Surveying", "Sculpting", "Illuminating"],
    scrollHintStart: "Scroll to begin ascent",
    scrollHintEnd: "Replay flight",
    watchAgainLabel: "Replay architectural tour",
    noWebGlMessage: "This 3D spatial showcase requires WebGL 2 in a modern browser.",
    defaultAccentHex: "#d9a45b",
  },
  presets: [
    {
      id: "ghostcode",
      label: "GhostCode Cloud",
      industry: "Software & Cloud Architecture",
      name: "GhostCode",
      edition: "Spatial Architecture Showcase · 2026",
      tagline: "One platform. Five districts. Every system revealed in a single flight.",
      accentHex: "#d9a45b",
      dayMode: false,
      rainEnabled: false,
    },
    {
      id: "aurelia",
      label: "Aurelia Capital",
      industry: "Global Finance & Private Wealth",
      name: "Aurelia Capital",
      edition: "Global Portfolio Monograph · 2026",
      tagline: "Precision capital infrastructure engineered across five sovereign markets.",
      accentHex: "#e3b868",
      dayMode: false,
      rainEnabled: false,
    },
    {
      id: "vanguard",
      label: "Vanguard AI",
      industry: "AI Infrastructure & Robotics",
      name: "Vanguard AI",
      edition: "Autonomous Compute Grid · 2026",
      tagline: "Hyperscale neural clusters choreographed with zero-latency clarity.",
      accentHex: "#4cc9f0",
      dayMode: false,
      rainEnabled: true,
    },
    {
      id: "solis",
      label: "Studio Solis",
      industry: "Luxury Real Estate & Masterplan",
      name: "Studio Solis",
      edition: "Waterfront Masterplan · 2026",
      tagline: "Sculpted travertine, glass terraces, and luminous skyline living.",
      accentHex: "#c98b3c",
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
    minX: -68,
    maxX: 68,
    minZ: -245,
    maxZ: 55,
  },
  portalPosition: [14, 0, -148],
  portalRotationY: -0.34,
  portalZ: -148,
  chapters: [
    {
      id: "gateway",
      roman: "I/V",
      label: "Waterfront Pavilion · Threshold",
      title: "The Waterfront\nPavilion",
      subtitle: "Colonnade overlooking the reflecting basin",
      manifesto:
        "Before a single user touches your product, architecture sets the standard. Fluted travertine, mirror water, and warm light frame the skyline ahead.",
      start: 0,
      end: 0.2,
      featuredBuildingId: "edge-gateway",
      nightMood: {
        skyHex: "#060b16",
        horizonHex: "#1d2a3d",
        fogHex: "#0b1220",
        fogDensity: 0.0044,
        keyColorHex: "#edd4ae",
        keyIntensity: 1.95,
        fillColorHex: "#446082",
        fillIntensity: 0.58,
        accentHex: "#c99652",
      },
      dayMood: {
        skyHex: "#5d84ab",
        horizonHex: "#c8d0d8",
        fogHex: "#a8b6c4",
        fogDensity: 0.0024,
        keyColorHex: "#fff4e4",
        keyIntensity: 2.35,
        fillColorHex: "#7c9ab8",
        fillIntensity: 0.82,
        accentHex: "#a87434",
      },
    },
    {
      id: "corridor",
      roman: "II/V",
      label: "Aerial Orbit · Ingress Skyline",
      title: "Skyline in\nFull Orbit",
      subtitle: "Sweeping aerial crane across the eastern bay",
      manifesto:
        "Lift above street level and the true choreography emerges: tiered glass towers, luminous skybridges, and zero-trust gateways aligned along the water.",
      start: 0.2,
      end: 0.42,
      featuredBuildingId: "auth-citadel",
      nightMood: {
        skyHex: "#050c19",
        horizonHex: "#182a40",
        fogHex: "#091324",
        fogDensity: 0.0042,
        keyColorHex: "#c9dcf0",
        keyIntensity: 1.85,
        fillColorHex: "#3a5a7e",
        fillIntensity: 0.62,
        accentHex: "#58a6c4",
      },
      dayMood: {
        skyHex: "#547ca3",
        horizonHex: "#c2cfdc",
        fogHex: "#9fb2c4",
        fogDensity: 0.0023,
        keyColorHex: "#f7f2e8",
        keyIntensity: 2.4,
        fillColorHex: "#7695b5",
        fillIntensity: 0.85,
        accentHex: "#1c7a99",
      },
    },
    {
      id: "arteries",
      roman: "III/V",
      label: "Canyon Dive · Service Arteries",
      title: "The Canyon\nof Arteries",
      subtitle: "Low-altitude bank through glass towers and light arcs",
      manifesto:
        "Dive into the urban canyon where live telemetry arcs bridge billing, search, and ledger spires. Every beam represents a contract honored at scale.",
      start: 0.42,
      end: 0.64,
      featuredBuildingId: "ledger-spire",
      nightMood: {
        skyHex: "#070c1a",
        horizonHex: "#1b273d",
        fogHex: "#0c1324",
        fogDensity: 0.0044,
        keyColorHex: "#d4e0f0",
        keyIntensity: 1.9,
        fillColorHex: "#42597c",
        fillIntensity: 0.58,
        accentHex: "#6289c2",
      },
      dayMood: {
        skyHex: "#5c80a6",
        horizonHex: "#c8ced4",
        fogHex: "#a5b2c0",
        fogDensity: 0.0024,
        keyColorHex: "#fcf2e4",
        keyIntensity: 2.38,
        fillColorHex: "#7a95b4",
        fillIntensity: 0.82,
        accentHex: "#2b62b8",
      },
    },
    {
      id: "cathedral",
      roman: "IV/V",
      label: "Core Cathedral · Execution Spire",
      title: "The Execution\nCathedral",
      subtitle: "Hero low-angle ascent past the central diagrid monolith",
      manifesto:
        "At the architectural summit stands the Core Cathedral—symmetrical, bronze-ribbed, and engineered for 99.99% continuity before the horizon portal.",
      start: 0.64,
      end: 0.82,
      featuredBuildingId: "kernel-cathedral",
      nightMood: {
        skyHex: "#090a16",
        horizonHex: "#29212c",
        fogHex: "#10101e",
        fogDensity: 0.0042,
        keyColorHex: "#f0d6b2",
        keyIntensity: 2.05,
        fillColorHex: "#514a6c",
        fillIntensity: 0.6,
        accentHex: "#d69b56",
      },
      dayMood: {
        skyHex: "#6882a0",
        horizonHex: "#d0c8bf",
        fogHex: "#b0b4ba",
        fogDensity: 0.0025,
        keyColorHex: "#fff0da",
        keyIntensity: 2.35,
        fillColorHex: "#8688a6",
        fillIntensity: 0.8,
        accentHex: "#b57a30",
      },
    },
    {
      id: "breach",
      roman: "V/V",
      label: "Ghost Basin · Audit & Renewal",
      title: "From Legacy\nto Renewal",
      subtitle: "Panoramic pull-back across the dark monoliths and golden beacon",
      manifesto:
        "Dormant monoliths linger in crimson haze until illuminated by a unified audit. From above, the entire city resolves into clarity ready for what comes next.",
      start: 0.82,
      end: 1.0,
      featuredBuildingId: "recovery-beacon",
      nightMood: {
        skyHex: "#0d0810",
        horizonHex: "#2e1922",
        fogHex: "#160c14",
        fogDensity: 0.0048,
        keyColorHex: "#ecc6b0",
        keyIntensity: 1.92,
        fillColorHex: "#643446",
        fillIntensity: 0.55,
        accentHex: "#b83c52",
      },
      dayMood: {
        skyHex: "#728296",
        horizonHex: "#cec2be",
        fogHex: "#b2aeb0",
        fogDensity: 0.0028,
        keyColorHex: "#faece0",
        keyIntensity: 2.28,
        fillColorHex: "#968088",
        fillIntensity: 0.78,
        accentHex: "#a83248",
      },
    },
  ],
  interstitials: [
    {
      id: "shift-1",
      text: "Ascend beyond the street. See the architecture whole.",
      start: 0.18,
      end: 0.225,
    },
    {
      id: "shift-2",
      text: "Through the portal, legacy complexity gives way to clarity.",
      start: 0.77,
      end: 0.815,
    },
  ],
  /**
   * 13 Non-Linear Choreographed Cinema Camera Waypoints:
   * Diagonal establishing shot -> Sweeping aerial crane orbit -> Banking S-curve canyon dive
   * -> Low-angle cathedral look-up -> Helix climb -> Portal sweep -> Panoramic twilight pull-back.
   */
  waypoints: [
    // 0.00: Asymmetric low-angle hero framing inside the waterfront travertine colonnade looking diagonally across the mirror pool
    { t: 0.0, position: [-11.5, 4.2, 42.0], target: [6.0, 14.5, -24.0], fov: 40, bank: 0.012, warp: 0.0 },
    // 0.09: Glide gracefully across the reflecting lagoon edge, sweeping past the bronze threshold
    { t: 0.09, position: [5.5, 5.4, 24.0], target: [-6.0, 16.0, -34.0], fov: 42, bank: -0.022, warp: 0.05 },
    // 0.18: Dramatic crane ascent out over the eastern bay — breaking out of the corridor!
    { t: 0.18, position: [34.0, 26.5, 6.0], target: [-8.0, 15.0, -52.0], fov: 44, bank: -0.042, warp: 0.25 },
    // 0.28: High-altitude helicopter orbit framing the entire glowing waterfront skyline & curved viaduct
    { t: 0.28, position: [58.0, 46.0, -24.0], target: [-6.0, 14.0, -86.0], fov: 42, bank: -0.032, warp: 0.08 },
    // 0.38: Sweeping diagonal bank inward over the glass skybridges
    { t: 0.38, position: [14.0, 22.0, -60.0], target: [-18.0, 15.0, -96.0], fov: 45, bank: 0.036, warp: 0.22 },
    // 0.47: Low canyon S-curve dive carving left between Ledger Spire and Semantic Search
    { t: 0.47, position: [-24.0, 9.5, -72.0], target: [16.0, 18.0, -106.0], fov: 46, bank: 0.048, warp: 0.18 },
    // 0.56: Dramatic whip-pan banking right through the luminous dependency light arcs
    { t: 0.56, position: [12.0, 13.5, -96.0], target: [-14.0, 22.0, -134.0], fov: 44, bank: -0.04, warp: 0.15 },
    // 0.65: Hero low-angle architectural look-UP at the 62m Core Execution Cathedral spire
    { t: 0.65, position: [-26.0, 7.2, -118.0], target: [4.0, 36.0, -136.0], fov: 48, bank: 0.025, warp: 0.06 },
    // 0.73: Graceful ascending helix curving around the Cathedral toward the angled District Portal
    { t: 0.73, position: [-6.0, 21.0, -124.0], target: [16.0, 13.0, -158.0], fov: 44, bank: -0.03, warp: 0.32 },
    // 0.80: Accelerating plunge cleanly through the angled swirling Portal into Ghost Basin
    { t: 0.80, position: [14.0, 12.2, -148.0], target: [-8.0, 14.0, -196.0], fov: 54, bank: 0.015, warp: 0.88 },
    // 0.88: Sweeping low diagonal past the dark crimson-lit Ghost Monoliths
    { t: 0.88, position: [-30.0, 11.5, -178.0], target: [12.0, 17.0, -214.0], fov: 43, bank: 0.032, warp: 0.05 },
    // 0.94: Soaring crane rise sweeping around the golden Recovery Synthesis Spire
    { t: 0.94, position: [28.0, 26.0, -194.0], target: [-4.0, 22.0, -220.0], fov: 42, bank: -0.026, warp: 0.0 },
    // 1.00: Grand panoramic establishing finale looking back across the entire sculpted metropolis
    { t: 1.0, position: [38.0, 34.0, -238.0], target: [-4.0, 16.0, -138.0], fov: 44, bank: 0.0, warp: 0.0 },
  ],
  /**
   * 14 Landmark Composite Architectural Towers arranged in a sweeping S-curve bay & multi-plaza layout
   */
  buildings: [
    {
      id: "edge-gateway",
      name: "Edge Ingress Tower",
      code: "SVC-01",
      districtId: "gateway",
      districtName: "Waterfront Pavilion",
      archetype: "vault",
      position: [-22, -10],
      width: 11.2,
      depth: 10.6,
      height: 36,
      commitYear: 2021,
      healthScore: 96,
      status: "active",
      accentColor: "#d9a45b",
      dependencies: ["auth-citadel", "cdn-prism"],
      metrics: { requestsPerSec: 48200, linesOfCode: 18420, latencyMs: 11, coveragePct: 94 },
      summary: "Primary TLS termination, rate governance, and zero-trust ingress routing for every regional edge node.",
      architectureNotes: [
        "Deterministic circuit breakers isolate regional spikes before reaching downstream clusters.",
        "Stateless edge workers keep p99 handshake overhead under 11 milliseconds.",
      ],
      beforeAfter: {
        beforeLabel: "2022 Reverse Proxy",
        afterLabel: "2026 Edge Mesh",
        beforeSummary: "Single-region NGINX fleet with manual failover rules and 94ms cold spikes.",
        afterSummary: "Anycast edge mesh with adaptive load shedding and 11ms global p99 latency.",
        beforeLatencyMs: 94,
        afterLatencyMs: 11,
        beforeCoupling: 78,
        afterCoupling: 18,
      },
    },
    {
      id: "cdn-prism",
      name: "Asset Prism Exchange",
      code: "SVC-02",
      districtId: "gateway",
      districtName: "Waterfront Pavilion",
      archetype: "cantilever",
      position: [20, -18],
      width: 10.4,
      depth: 10.2,
      height: 32,
      commitYear: 2021,
      healthScore: 93,
      status: "active",
      accentColor: "#4cc9f0",
      dependencies: ["storefront-deck"],
      metrics: { requestsPerSec: 63900, linesOfCode: 12180, latencyMs: 8, coveragePct: 91 },
      summary: "Immutable static bundle distribution, signed media caching, and compressed WebGL asset streaming.",
      architectureNotes: [
        "Content-hashed manifests eliminate stale cache invalidation races across deployments.",
        "Adaptive quality tiers match client hardware budgets automatically.",
      ],
      beforeAfter: {
        beforeLabel: "2021 Origin Pull",
        afterLabel: "2026 Tiered Prism",
        beforeSummary: "Origin-bound media serving with 310ms cache misses during launch traffic.",
        afterSummary: "Pre-warmed regional tiers sustaining 99.4% cache hit ratio at 8ms.",
        beforeLatencyMs: 310,
        afterLatencyMs: 8,
        beforeCoupling: 64,
        afterCoupling: 14,
      },
    },
    {
      id: "auth-citadel",
      name: "Auth Citadel",
      code: "SEC-04",
      districtId: "corridor",
      districtName: "Ingress Skyline",
      archetype: "citadel",
      position: [-14, -42],
      width: 12.0,
      depth: 12.0,
      height: 48,
      commitYear: 2022,
      healthScore: 98,
      status: "active",
      accentColor: "#4cc9f0",
      dependencies: ["session-vault", "ledger-spire"],
      metrics: { requestsPerSec: 31400, linesOfCode: 24910, latencyMs: 14, coveragePct: 97 },
      summary: "Hardware-backed token minting, OAuth federation, and cryptographic policy evaluation.",
      architectureNotes: [
        "Short-lived rotating keys prevent lateral replay even during downstream compromise.",
        "Zero-allocation JWT verification pipeline keeps CPU overhead flat under load.",
      ],
      beforeAfter: {
        beforeLabel: "2022 Stateful Sessions",
        afterLabel: "2026 Zero-Trust Citadel",
        beforeSummary: "Shared database session lookups creating lock contention on every API request.",
        afterSummary: "Signed asymmetric tokens verified locally at the edge in 14ms.",
        beforeLatencyMs: 118,
        afterLatencyMs: 14,
        beforeCoupling: 86,
        afterCoupling: 21,
      },
    },
    {
      id: "storefront-deck",
      name: "Storefront Deck",
      code: "APP-07",
      districtId: "corridor",
      districtName: "Ingress Skyline",
      archetype: "monolith",
      position: [18, -48],
      width: 11.4,
      depth: 12.2,
      height: 40,
      commitYear: 2022,
      healthScore: 91,
      status: "active",
      accentColor: "#6ea8fe",
      dependencies: ["search-index", "billing-tower"],
      metrics: { requestsPerSec: 27850, linesOfCode: 46200, latencyMs: 24, coveragePct: 88 },
      summary: "Server-rendered experience shell orchestrating personalized catalogs and streaming UI fragments.",
      architectureNotes: [
        "Streaming Suspense boundaries deliver first paint before secondary recommendations resolve.",
        "Strict bundle budgets guard against client hydration regressions.",
      ],
      beforeAfter: {
        beforeLabel: "2022 SPA Bundle",
        afterLabel: "2026 Streaming Shell",
        beforeSummary: "1.8 MB monolithic client bundle with 2.4s time-to-interactive on mobile.",
        afterSummary: "Incremental server streaming cutting interactive latency by 76%.",
        beforeLatencyMs: 185,
        afterLatencyMs: 24,
        beforeCoupling: 72,
        afterCoupling: 28,
      },
    },
    {
      id: "session-vault",
      name: "Session Vault",
      code: "DAT-09",
      districtId: "corridor",
      districtName: "Ingress Skyline",
      archetype: "vault",
      position: [-34, -66],
      width: 10.6,
      depth: 10.8,
      height: 37,
      commitYear: 2022,
      healthScore: 89,
      status: "active",
      accentColor: "#4cc9f0",
      dependencies: ["event-bus"],
      metrics: { requestsPerSec: 52100, linesOfCode: 15800, latencyMs: 6, coveragePct: 92 },
      summary: "In-memory ephemeral keyspace preserving revocation lists, rate counters, and presence state.",
      architectureNotes: [
        "Ring-sharded memory partitions absorb burst writes without global locks.",
        "Automated TTL eviction guarantees bounded memory footprints.",
      ],
      beforeAfter: {
        beforeLabel: "2022 Single Redis",
        afterLabel: "2026 Sharded Vault",
        beforeSummary: "Unsharded primary node saturating single-core throughput during peak launches.",
        afterSummary: "16-shard ring topology holding sub-6ms p99 reads continuously.",
        beforeLatencyMs: 68,
        afterLatencyMs: 6,
        beforeCoupling: 61,
        afterCoupling: 19,
      },
    },
    {
      id: "search-index",
      name: "Semantic Search Spire",
      code: "IDX-11",
      districtId: "arteries",
      districtName: "Service Arteries",
      archetype: "spire",
      position: [-4, -76],
      width: 10.8,
      depth: 10.8,
      height: 50,
      commitYear: 2023,
      healthScore: 94,
      status: "active",
      accentColor: "#6ea8fe",
      dependencies: ["event-bus", "kernel-cathedral"],
      metrics: { requestsPerSec: 19600, linesOfCode: 31400, latencyMs: 19, coveragePct: 90 },
      summary: "Hybrid lexical and vector retrieval cluster indexing live architecture graphs and user queries.",
      architectureNotes: [
        "Incremental segment merges keep index freshness within 400 milliseconds of writes.",
        "Quantized HNSW graphs reduce memory pressure by 62% with zero recall loss.",
      ],
      beforeAfter: {
        beforeLabel: "2023 SQL LIKE Scans",
        afterLabel: "2026 Hybrid Vector Spire",
        beforeSummary: "Full-table relational scans locking transactional replicas at 420ms.",
        afterSummary: "Dedicated hybrid retrieval shards returning ranked hits in 19ms.",
        beforeLatencyMs: 420,
        afterLatencyMs: 19,
        beforeCoupling: 84,
        afterCoupling: 22,
      },
    },
    {
      id: "ledger-spire",
      name: "Immutable Ledger Spire",
      code: "FIN-14",
      districtId: "arteries",
      districtName: "Service Arteries",
      archetype: "spire",
      position: [-36, -98],
      width: 12.2,
      depth: 12.2,
      height: 54,
      commitYear: 2023,
      healthScore: 97,
      status: "active",
      accentColor: "#d9a45b",
      dependencies: ["billing-tower", "kernel-cathedral"],
      metrics: { requestsPerSec: 14200, linesOfCode: 38900, latencyMs: 22, coveragePct: 99 },
      summary: "Double-entry transactional ledger guaranteeing cryptographic auditability across global settlements.",
      architectureNotes: [
        "Append-only journal entries make historical balances provably reproducible.",
        "Idempotency keys neutralize duplicate network retries across payment gateways.",
      ],
      beforeAfter: {
        beforeLabel: "2023 Mutable Balances",
        afterLabel: "2026 Append-Only Ledger",
        beforeSummary: "In-place row updates vulnerable to race conditions and reconciliation drift.",
        afterSummary: "Serializable double-entry journal with 99% test coverage and zero drift.",
        beforeLatencyMs: 145,
        afterLatencyMs: 22,
        beforeCoupling: 91,
        afterCoupling: 24,
      },
    },
    {
      id: "billing-tower",
      name: "Billing & Metering Engine",
      code: "FIN-16",
      districtId: "arteries",
      districtName: "Service Arteries",
      archetype: "cantilever",
      position: [26, -86],
      width: 11.4,
      depth: 11.2,
      height: 43,
      commitYear: 2024,
      healthScore: 86,
      status: "active",
      accentColor: "#6ea8fe",
      dependencies: ["event-bus", "telemetry-observatory"],
      metrics: { requestsPerSec: 11800, linesOfCode: 29300, latencyMs: 31, coveragePct: 87 },
      summary: "Usage-based aggregation pipeline converting raw telemetry streams into auditable invoices.",
      architectureNotes: [
        "Windowed stream aggregation collapses millions of metering ticks per minute.",
        "Dead-letter replay guarantees zero lost billable events during upstream outages.",
      ],
      beforeAfter: {
        beforeLabel: "2024 Nightly Cron",
        afterLabel: "2026 Stream Metering",
        beforeSummary: "Brittle midnight batch scripts taking 4 hours and stalling invoicing.",
        afterSummary: "Continuous windowed metering delivering real-time spend visibility.",
        beforeLatencyMs: 380,
        afterLatencyMs: 31,
        beforeCoupling: 77,
        afterCoupling: 31,
      },
    },
    {
      id: "event-bus",
      name: "Event Spine Relay",
      code: "BUS-19",
      districtId: "arteries",
      districtName: "Service Arteries",
      archetype: "monolith",
      position: [32, -118],
      width: 11.2,
      depth: 12.4,
      height: 44,
      commitYear: 2024,
      healthScore: 95,
      status: "active",
      accentColor: "#4cc9f0",
      dependencies: ["kernel-cathedral", "telemetry-observatory"],
      metrics: { requestsPerSec: 94500, linesOfCode: 21700, latencyMs: 9, coveragePct: 93 },
      summary: "Partitioned log broker decoupling synchronous product surfaces from asynchronous compute workers.",
      architectureNotes: [
        "Schema registry enforces backward-compatible contracts on every topic publish.",
        "Backpressure policies protect consumer groups during replay storms.",
      ],
      beforeAfter: {
        beforeLabel: "2023 Webhook Chains",
        afterLabel: "2026 Partitioned Spine",
        beforeSummary: "Cascading HTTP webhooks dropping events whenever a single service restarted.",
        afterSummary: "Durable partitioned log sustaining 94k events/sec with 9ms dispatch.",
        beforeLatencyMs: 260,
        afterLatencyMs: 9,
        beforeCoupling: 89,
        afterCoupling: 17,
      },
    },
    {
      id: "kernel-cathedral",
      name: "Core Execution Cathedral",
      code: "SYS-00",
      districtId: "cathedral",
      districtName: "Core Cathedral",
      archetype: "citadel",
      position: [-6, -136],
      width: 14.5,
      depth: 14.5,
      height: 64,
      commitYear: 2024,
      healthScore: 99,
      status: "active",
      accentColor: "#f0b464",
      dependencies: ["telemetry-observatory", "legacy-monolith"],
      metrics: { requestsPerSec: 78300, linesOfCode: 52400, latencyMs: 12, coveragePct: 98 },
      summary: "The load-bearing orchestration kernel coordinating scheduling, consensus, and deterministic rollouts.",
      architectureNotes: [
        "Canary state machines halt faulty rollouts automatically within 15 seconds.",
        "Zero-downtime blue/green plane shifting keeps global SLA above 99.99%.",
      ],
      beforeAfter: {
        beforeLabel: "2023 Manual Deploys",
        afterLabel: "2026 Autonomous Kernel",
        beforeSummary: "Weekend maintenance windows with brittle bash orchestration scripts.",
        afterSummary: "Self-healing declarative runtime executing 60+ safe deploys per week.",
        beforeLatencyMs: 150,
        afterLatencyMs: 12,
        beforeCoupling: 74,
        afterCoupling: 16,
      },
    },
    {
      id: "telemetry-observatory",
      name: "Telemetry Observatory",
      code: "OBS-21",
      districtId: "cathedral",
      districtName: "Core Cathedral",
      archetype: "spire",
      position: [-38, -142],
      width: 11.8,
      depth: 11.8,
      height: 52,
      commitYear: 2025,
      healthScore: 94,
      status: "active",
      accentColor: "#f0b464",
      dependencies: ["orphan-worker"],
      metrics: { requestsPerSec: 112000, linesOfCode: 27600, latencyMs: 15, coveragePct: 91 },
      summary: "Distributed tracing, flamegraph ingestion, and anomaly detection spanning every city district.",
      architectureNotes: [
        "Tail-based sampling captures 100% of error traces without inflating storage costs.",
        "Correlates deployment SHAs directly to latency regressions in real time.",
      ],
      beforeAfter: {
        beforeLabel: "2024 Siloed Logs",
        afterLabel: "2026 Unified Observatory",
        beforeSummary: "Disconnected log files requiring 45 minutes of grep to triage incidents.",
        afterSummary: "End-to-end distributed traces isolating root causes in under 90 seconds.",
        beforeLatencyMs: 210,
        afterLatencyMs: 15,
        beforeCoupling: 69,
        afterCoupling: 20,
      },
    },
    {
      id: "legacy-monolith",
      name: "Legacy Billing Monolith",
      code: "GHT-91",
      districtId: "breach",
      districtName: "Ghost Basin",
      archetype: "ghost",
      position: [-14, -196],
      width: 13.0,
      depth: 13.0,
      height: 42,
      commitYear: 2021,
      healthScore: 28,
      status: "dead",
      accentColor: "#e14b63",
      dependencies: ["orphan-worker"],
      metrics: { requestsPerSec: 12, linesOfCode: 142800, latencyMs: 890, coveragePct: 19 },
      summary: "Deprecated 2021 billing monolith still mounted on three forgotten endpoints, leaking memory under crimson haze.",
      architectureNotes: [
        "84% of exported modules show zero production invocations over the last 180 days.",
        "Scheduled for strangler-fig extraction into Billing & Metering Engine.",
      ],
      beforeAfter: {
        beforeLabel: "Current Ghost State",
        afterLabel: "Projected Cleanup",
        beforeSummary: "142k LOC tangled monolith consuming 38% of cluster memory for 12 req/s.",
        afterSummary: "Decommissioned shadow routes reclaiming $14.2k/mo in dormant compute.",
        beforeLatencyMs: 890,
        afterLatencyMs: 28,
        beforeCoupling: 96,
        afterCoupling: 15,
      },
    },
    {
      id: "orphan-worker",
      name: "Orphaned Sync Daemon",
      code: "GHT-94",
      districtId: "breach",
      districtName: "Ghost Basin",
      archetype: "ghost",
      position: [26, -184],
      width: 11.0,
      depth: 10.8,
      height: 36,
      commitYear: 2022,
      healthScore: 34,
      status: "degraded",
      accentColor: "#e14b63",
      dependencies: ["recovery-beacon"],
      metrics: { requestsPerSec: 84, linesOfCode: 64300, latencyMs: 640, coveragePct: 27 },
      summary: "Legacy background daemon polling deprecated queues with cascading retry storms.",
      architectureNotes: [
        "Unbounded retry loops generate crimson error spikes every 12 minutes.",
        "Static dependency scan flags 19 unreachable worker handlers ready for archival.",
      ],
      beforeAfter: {
        beforeLabel: "Current Polling Daemon",
        afterLabel: "Event-Driven Worker",
        beforeSummary: "Tight polling loops burning CPU and throwing 640ms timeout faults.",
        afterSummary: "Stateless Event Spine subscriber with zero idle polling and 18ms latency.",
        beforeLatencyMs: 640,
        afterLatencyMs: 18,
        beforeCoupling: 88,
        afterCoupling: 19,
      },
    },
    {
      id: "recovery-beacon",
      name: "Recovery Synthesis Spire",
      code: "REC-99",
      districtId: "breach",
      districtName: "Ghost Basin",
      archetype: "spire",
      position: [4, -220],
      width: 13.4,
      depth: 13.4,
      height: 62,
      commitYear: 2026,
      healthScore: 98,
      status: "active",
      accentColor: "#d9a45b",
      dependencies: [],
      metrics: { requestsPerSec: 41000, linesOfCode: 19200, latencyMs: 10, coveragePct: 96 },
      summary: "Automated architecture repair beacon charting dead-code pruning and zero-regression refactoring plans.",
      architectureNotes: [
        "Continuous graph audits prevent new circular dependencies before merge.",
        "Illuminates the horizon of the restored codebase for the next generation of teams.",
      ],
      beforeAfter: {
        beforeLabel: "Manual Architecture Audits",
        afterLabel: "Continuous Synthesis",
        beforeSummary: "Annual spreadsheet reviews missing 70% of transitive dead code.",
        afterSummary: "Live spatial graph auditing every pull request in under 10ms.",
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
