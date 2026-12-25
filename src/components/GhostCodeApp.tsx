"use client";

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { ACTS, LAYER_SPECS, STUDIO_TOKENS } from "../config";
import { GhostCodeEngine } from "../scene/GhostCodeEngine";

interface CaptureFlags {
  hudHidden: boolean;
  isPortrait: boolean;
  autoplay: boolean;
}

function readCaptureFlags(): CaptureFlags {
  if (typeof window === "undefined") {
    return { hudHidden: false, isPortrait: false, autoplay: false };
  }
  const params = new URLSearchParams(window.location.search);
  return {
    hudHidden: params.get("hud") === "0",
    isPortrait: params.get("aspect") === "9:16",
    autoplay: params.get("autoplay") === "1",
  };
}

export function GhostCodeApp() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GhostCodeEngine | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [flags, setFlags] = useState<CaptureFlags>({
    hudHidden: false,
    isPortrait: false,
    autoplay: false,
  });
  const [ready, setReady] = useState(false);
  const [progress, setProgress] = useState(0);
  const [actIndex, setActIndex] = useState(0);
  const [hudOpacity, setHudOpacity] = useState(1);
  const [loopSeamOpacity, setLoopSeamOpacity] = useState(0);
  const [transitionPulse, setTransitionPulse] = useState(0);
  const [exposureFlood, setExposureFlood] = useState(0);
  const [world, setWorld] = useState<"exterior" | "vault">("exterior");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [isScanning, setIsScanning] = useState(false);
  const [selectedLayerIdx, setSelectedLayerIdx] = useState<number | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [isDraggingGlb, setIsDraggingGlb] = useState(false);
  const [customGlbName, setCustomGlbName] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    return () => {
      delete document.documentElement.dataset.theme;
    };
  }, [theme]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 3200);
  };

  useEffect(() => {
    const mountEl = mountRef.current;
    if (!mountEl) return;

    const currentFlags = readCaptureFlags();
    setFlags(currentFlags);

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const engine = new GhostCodeEngine(
      mountEl,
      {
        hudHidden: currentFlags.hudHidden,
        isPortrait: currentFlags.isPortrait,
        autoplay: currentFlags.autoplay,
        prefersReducedMotion,
      },
      {
        onReady: () => setReady(true),
        onHudUpdate: (snap) => {
          setProgress(snap.progress);
          setActIndex(snap.actIndex);
          setHudOpacity(snap.hudOpacity);
          setLoopSeamOpacity(snap.loopSeamOpacity);
          setTransitionPulse(snap.transitionPulse);
          setExposureFlood(snap.exposureFlood);
          setWorld(snap.world);
          setTheme(snap.theme);
          setIsScanning(snap.isScanning);
        },
        onLayerSelect: (idx) => setSelectedLayerIdx(idx),
        onContextLost: (lost) => setContextLost(lost),
      },
    );
    engineRef.current = engine;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "e") {
        engine.jumpToExplode();
      } else if (key === "s") {
        engine.triggerScan();
      } else if (key === "r") {
        engine.restartLoop();
      } else if (e.key === "Escape") {
        engine.selectLayer(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleGlbFile = async (file: File) => {
    const engine = engineRef.current;
    if (!engine) return;
    const ext = file.name.toLowerCase();
    if (!ext.endsWith(".glb") && !ext.endsWith(".gltf")) {
      showToast("Please select a .glb or .gltf asset");
      return;
    }
    try {
      const result = await engine.loadCustomGlb(file);
      setCustomGlbName(result.name);
      showToast(`Loaded ${result.name} (${result.meshCount} meshes)`);
    } catch {
      showToast("Could not parse .glb file");
    }
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleGlbFile(file);
    }
    e.target.value = "";
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDraggingGlb) setIsDraggingGlb(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDraggingGlb(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingGlb(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleGlbFile(file);
    }
  };

  const handleClearGlb = () => {
    engineRef.current?.clearCustomGlb();
    setCustomGlbName(null);
    showToast("Restored 5-layer optical stack");
  };

  const activeAct = ACTS[actIndex] ?? ACTS[0]!;
  const selectedSpec =
    selectedLayerIdx !== null ? (LAYER_SPECS[selectedLayerIdx] ?? null) : null;
  const isPostScan = progress >= 0.68;
  const isFinalBeat = progress >= 0.89;

  return (
    <div
      className="gc-root"
      data-theme={theme}
      data-act={activeAct.id}
      data-progress={progress.toFixed(2)}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Hidden native file input for Load .GLB */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".glb,.gltf"
        className="gc-hidden-input"
        aria-label="Upload GLB 3D model file"
        onChange={handleFileInput}
      />

      {/* Scrollable runway driving Lenis smooth inertia (disabled in ?autoplay=1) */}
      {!flags.autoplay && (
        <div
          className="gc-scroll-track"
          style={{ height: `${STUDIO_TOKENS.scrollHeightVh}vh` }}
          aria-hidden="true"
        />
      )}

      {/* Fixed Studio Cyclorama Viewport (locked 9:16 frame when ?aspect=9:16) */}
      <div className="gc-viewport-backdrop">
        <div className={`gc-stage${flags.isPortrait ? " gc-stage--portrait" : ""}`}>
          <div
            ref={mountRef}
            className="gc-canvas-mount"
            data-testid="ghostcode-canvas"
          />
        </div>
      </div>

      {/* Subtle refractive breach sheen during Shot 03 Portal Dive / Shot 05 Whip-Glide */}
      {transitionPulse > 0.01 && (
        <div
          className="gc-breach-veil"
          style={{ opacity: Math.min(1, transitionPulse * 0.72) }}
          aria-hidden="true"
        />
      )}

      {/* Shot 06 Daylight Exposure Flood masking vault skylight exit back to studio */}
      {exposureFlood > 0.01 && (
        <div
          className="gc-flood-veil"
          style={{ opacity: Math.min(0.88, exposureFlood * 0.88) }}
          aria-hidden="true"
        />
      )}

      {/* Subtle studio seam veil at loop reset in ?autoplay=1 */}
      {flags.autoplay && loopSeamOpacity > 0.005 && (
        <div
          className="gc-loop-veil"
          style={{ opacity: loopSeamOpacity }}
          aria-hidden="true"
        />
      )}

      {/* Drag-and-Drop .GLB indicator */}
      {isDraggingGlb && (
        <div className="gc-drop-overlay" role="status">
          <span className="gc-drop-label">Drop .GLB model to replace stack</span>
        </div>
      )}

      {/* All UI chrome suppressed cleanly when ?hud=0 */}
      {!flags.hudHidden && (
        <>
          {/* Minimal Studio Preloader */}
          <div
            className={`gc-preloader${ready ? " gc-preloader--hidden" : ""}`}
            aria-hidden={ready}
          >
            <div className="gc-preloader-mark">
              <span className="gc-preloader-title">GhostCode</span>
              <span className="gc-preloader-rule" />
            </div>
          </div>

          {/* 60px Top Bar: Wordmark left, 3 controls right (fades cleanly during portal & flood transitions) */}
          <header className="gc-topbar" style={{ opacity: hudOpacity }}>
            <button
              type="button"
              className="gc-wordmark"
              onClick={() => {
                engineRef.current?.selectLayer(null);
                engineRef.current?.jumpToProgress(0, false);
              }}
              aria-label="GhostCode return to top"
            >
              GhostCode
            </button>

            <nav className="gc-topbar-actions" aria-label="Stack controls">
              <button
                type="button"
                className={`gc-text-btn${
                  progress >= 0.18 && progress <= 0.34 ? " gc-text-btn--active" : ""
                }`}
                onClick={() => engineRef.current?.jumpToExplode()}
                aria-label="Explode 5-layer optical stack"
              >
                <span>Explode</span>
                <span className="gc-key-hint">E</span>
              </button>

              <button
                type="button"
                className={`gc-text-btn${isScanning ? " gc-text-btn--active" : ""}`}
                onClick={() => engineRef.current?.triggerScan()}
                aria-label="Replay surgical inspection scan"
              >
                <span>Scan</span>
                <span className="gc-key-hint">S</span>
              </button>

              <button
                type="button"
                className={`gc-text-btn${customGlbName ? " gc-text-btn--active" : ""}`}
                onClick={() => {
                  if (customGlbName) {
                    handleClearGlb();
                  } else {
                    fileInputRef.current?.click();
                  }
                }}
                aria-label={
                  customGlbName ? "Restore 5-layer stack" : "Load custom GLB file"
                }
              >
                <span>{customGlbName ? "Reset" : "Load .GLB"}</span>
              </button>
            </nav>
          </header>

          {/* Left Vertical 8-Beat Chapter Rail with live continuous hairline (Desktop only) */}
          <nav className="gc-chapter-rail" aria-label="Story chapters">
            <div className="gc-rail-progress-track" aria-hidden="true">
              <div
                className="gc-rail-progress-fill"
                style={{ transform: `scaleY(${Math.max(0.02, progress)})` }}
              />
            </div>
            <div className="gc-rail-ticks">
              {ACTS.map((act, idx) => (
                <button
                  key={act.id}
                  type="button"
                  className={`gc-rail-item${
                    idx === actIndex ? " gc-rail-item--active" : ""
                  }`}
                  onClick={() => {
                    engineRef.current?.selectLayer(null);
                    engineRef.current?.jumpToProgress(act.anchorProgress, false);
                  }}
                  aria-label={`Jump to chapter ${act.index}: ${act.headline}`}
                  aria-current={idx === actIndex ? "step" : undefined}
                >
                  <span className="gc-rail-num">{act.index}</span>
                  <span className="gc-rail-bar" aria-hidden="true" />
                </button>
              ))}
            </div>
          </nav>

          {/* Bottom-Left Single-Stack Story Block (fades out during 0.37–0.43 glass breach) */}
          <section
            className="gc-story"
            style={{ opacity: hudOpacity }}
            aria-live="polite"
          >
            <p className="gc-story-eyebrow">{activeAct.eyebrow}</p>
            <h1 className="gc-story-headline">{activeAct.headline}</h1>
            <p className="gc-story-body">{activeAct.body}</p>
          </section>

          {/* Quiet Bottom-Right Layer Quick-Select (Exterior) & Progress Readout */}
          {!customGlbName && (
            <div className="gc-bottom-right" style={{ opacity: hudOpacity }}>
              {world === "exterior" && (
                <div className="gc-layer-strip" role="group" aria-label="Inspect layer">
                  {LAYER_SPECS.map((layer) => (
                    <button
                      key={layer.id}
                      type="button"
                      className={`gc-layer-chip${
                        selectedLayerIdx === layer.index ? " gc-layer-chip--active" : ""
                      }${
                        layer.index === 3 && !isPostScan && progress > 0.18
                          ? " gc-layer-chip--fault"
                          : ""
                      }`}
                      onClick={() => engineRef.current?.selectLayer(layer.index)}
                      aria-label={`Inspect ${layer.name}`}
                    >
                      {layer.code}
                    </button>
                  ))}
                </div>
              )}
              <div className="gc-readout-row">
                {isFinalBeat && (
                  <button
                    type="button"
                    className="gc-replay-btn"
                    onClick={() => {
                      engineRef.current?.selectLayer(null);
                      engineRef.current?.restartLoop();
                    }}
                    aria-label="Replay architectural journey"
                  >
                    Replay
                  </button>
                )}
                <span className="gc-progress-label">
                  {Math.round(progress * 100).toString().padStart(2, "0")}% · Scroll
                </span>
              </div>
            </div>
          )}

          {/* On-Demand Right Technical Spec Drawer (only opens when clicking a stratum) */}
          {selectedSpec && (
            <aside
              className="gc-drawer"
              aria-label={`${selectedSpec.name} technical specification`}
            >
              <div className="gc-drawer-head">
                <div>
                  <p
                    className={`gc-drawer-code${
                      selectedSpec.index === 3 && !isPostScan
                        ? " gc-drawer-code--fault"
                        : ""
                    }`}
                  >
                    {selectedSpec.code} ·{" "}
                    {selectedSpec.index === 3 && !isPostScan
                      ? "Fault Exposed"
                      : "Verified"}
                  </p>
                  <h2 className="gc-drawer-title">{selectedSpec.name}</h2>
                  <p className="gc-drawer-role">{selectedSpec.role}</p>
                </div>
                <button
                  type="button"
                  className="gc-drawer-close"
                  onClick={() => engineRef.current?.selectLayer(null)}
                  aria-label="Close specification drawer"
                >
                  ×
                </button>
              </div>

              <div className="gc-drawer-body">
                <p className="gc-drawer-desc">{selectedSpec.responsibility}</p>

                <div className="gc-spec-table">
                  <div className="gc-spec-row">
                    <span className="gc-spec-key">Coupling</span>
                    <div className="gc-spec-compare">
                      <span className="gc-spec-before">
                        {selectedSpec.couplingBefore}
                      </span>
                      <span className="gc-spec-arrow" aria-hidden="true">
                        →
                      </span>
                      <span className="gc-spec-after">
                        {selectedSpec.couplingAfter}
                      </span>
                    </div>
                  </div>

                  <div className="gc-spec-row">
                    <span className="gc-spec-key">Latency</span>
                    <div className="gc-spec-compare">
                      <span className="gc-spec-before">
                        {selectedSpec.latencyBefore}
                      </span>
                      <span className="gc-spec-arrow" aria-hidden="true">
                        →
                      </span>
                      <span className="gc-spec-after">
                        {selectedSpec.latencyAfter}
                      </span>
                    </div>
                  </div>
                </div>

                <p className="gc-drawer-note">{selectedSpec.statusNote}</p>
              </div>

              <div className="gc-drawer-nav">
                <button
                  type="button"
                  className="gc-text-btn"
                  onClick={() => {
                    const prev =
                      (selectedSpec.index + LAYER_SPECS.length - 1) % LAYER_SPECS.length;
                    engineRef.current?.selectLayer(prev);
                  }}
                >
                  ← Prev Layer
                </button>
                <button
                  type="button"
                  className="gc-text-btn"
                  onClick={() => {
                    const next = (selectedSpec.index + 1) % LAYER_SPECS.length;
                    engineRef.current?.selectLayer(next);
                  }}
                >
                  Next Layer →
                </button>
              </div>
            </aside>
          )}

          {/* Transient feedback toast for GLB uploads */}
          {toastMsg && (
            <div className="gc-toast" role="status">
              {toastMsg}
            </div>
          )}

          {/* WebGL context recovery notice */}
          {contextLost && (
            <div className="gc-fallback-banner" role="alert">
              WebGL context paused — waiting for graphics recovery
            </div>
          )}
        </>
      )}
    </div>
  );
}
