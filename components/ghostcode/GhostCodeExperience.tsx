"use client";

import Lenis from "lenis";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  GHOSTCODE_CONFIG,
  type BrandOverrides,
  type BrandPreset,
  type BuildingConfig,
} from "@/config/ghostcode.config";
import { GhostAmbientAudio } from "@/lib/ghostcode/ambientAudio";
import {
  clamp,
  getActiveChapter,
  getActiveInterstitial,
} from "@/lib/ghostcode/engineMath";

import { ArchitectureDossier } from "./ArchitectureDossier";
import { BrandStudioDrawer } from "./BrandStudioDrawer";
import { CommandPalette } from "./CommandPalette";
import { ControlDock } from "./ControlDock";
import { CustomCursor } from "./CustomCursor";
import { EditorialHUD } from "./EditorialHUD";
import { GhostCityCanvas, type GhostCityVisualState } from "./GhostCityCanvas";
import { MinimapOverlay } from "./MinimapOverlay";
import { Preloader } from "./Preloader";

const BRAND_STORAGE_KEY = "ghostcode_brand_studio_v1";

const DEFAULT_BRAND: BrandOverrides = {
  presetId: "ghostcode",
  name: GHOSTCODE_CONFIG.brand.name,
  edition: GHOSTCODE_CONFIG.brand.edition,
  tagline: GHOSTCODE_CONFIG.brand.tagline,
  accentHex: GHOSTCODE_CONFIG.brand.defaultAccentHex,
};

export function GhostCodeExperience() {
  const [sceneReady, setSceneReady] = useState(false);
  const [entered, setEntered] = useState(false);
  const [progress, setProgress] = useState(0);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);
  const [hoveredBuilding, setHoveredBuilding] = useState<BuildingConfig | null>(null);
  const [dossierState, setDossierState] = useState<{
    building: BuildingConfig;
    tab: "overview" | "demo-scan";
  } | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [brandStudioOpen, setBrandStudioOpen] = useState(false);
  const [minimapOpen, setMinimapOpen] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(true);

  // Business-customizable brand, custom .glb models & presentation state
  const [brand, setBrand] = useState<BrandOverrides>(DEFAULT_BRAND);
  const [customGlbNames, setCustomGlbNames] = useState<Record<string, string>>({});
  const [autoTour, setAutoTour] = useState(false);
  const [pitchMode, setPitchMode] = useState(false);

  // Interactive visual controls (clean clear skyline by default for luxury presentation)
  const [dayMode, setDayMode] = useState(false);
  const [xrayEnabled, setXrayEnabled] = useState(false);
  const [rainEnabled, setRainEnabled] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [timelineYear, setTimelineYear] = useState(GHOSTCODE_CONFIG.timelineRange.maxYear);
  const [cameraTelemetry, setCameraTelemetry] = useState({ x: -11.5, z: 42, heading: 0 });
  const [reducedMotion, setReducedMotion] = useState(false);

  const audioRef = useRef<GhostAmbientAudio | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const glbObjectUrlsRef = useRef<Map<string, string>>(new Map());
  const glbVersionRef = useRef(0);

  const visualStateRef = useRef<GhostCityVisualState>({
    progress: 0,
    selectedBuildingId: null,
    xrayEnabled: false,
    rainEnabled: false,
    dayMode: false,
    timelineYear: GHOSTCODE_CONFIG.timelineRange.maxYear,
    scanPulseCount: 0,
    reducedMotion: false,
    entered: false,
    brandName: DEFAULT_BRAND.name,
    accentHex: DEFAULT_BRAND.accentHex,
    customGlb: null,
  });

  // Sync React controls to mutable 3D render ref
  useEffect(() => {
    visualStateRef.current.selectedBuildingId = selectedBuildingId;
    visualStateRef.current.xrayEnabled = xrayEnabled;
    visualStateRef.current.rainEnabled = rainEnabled;
    visualStateRef.current.dayMode = dayMode;
    visualStateRef.current.timelineYear = timelineYear;
    visualStateRef.current.reducedMotion = reducedMotion;
    visualStateRef.current.entered = entered;
    visualStateRef.current.brandName = brand.name;
    visualStateRef.current.accentHex = brand.accentHex;
  }, [
    selectedBuildingId,
    xrayEnabled,
    rainEnabled,
    dayMode,
    timelineYear,
    reducedMotion,
    entered,
    brand.name,
    brand.accentHex,
  ]);

  // Hydrate saved brand studio config, prefers-reduced-motion & ?autostart=1
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(BRAND_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<BrandOverrides>;
        if (parsed.name && parsed.accentHex) {
          setBrand({
            presetId: parsed.presetId ?? "custom",
            name: parsed.name,
            edition: parsed.edition ?? DEFAULT_BRAND.edition,
            tagline: parsed.tagline ?? DEFAULT_BRAND.tagline,
            accentHex: parsed.accentHex,
          });
        }
      }
    } catch {
      // Ignore storage read errors
    }

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onMqChange = (ev: MediaQueryListEvent) => setReducedMotion(ev.matches);
    mq.addEventListener("change", onMqChange);

    const params = new URLSearchParams(window.location.search);
    if (params.get("autostart") === "1") {
      setEntered(true);
      visualStateRef.current.entered = true;
    }

    audioRef.current = new GhostAmbientAudio();

    const glbUrls = glbObjectUrlsRef.current;
    return () => {
      mq.removeEventListener("change", onMqChange);
      audioRef.current?.dispose();
      for (const url of glbUrls.values()) {
        URL.revokeObjectURL(url);
      }
      glbUrls.clear();
    };
  }, []);

  const handleUploadGlb = useCallback((buildingId: string, file: File) => {
    const prevUrl = glbObjectUrlsRef.current.get(buildingId);
    if (prevUrl) URL.revokeObjectURL(prevUrl);
    const nextUrl = URL.createObjectURL(file);
    glbObjectUrlsRef.current.set(buildingId, nextUrl);
    glbVersionRef.current += 1;
    visualStateRef.current.customGlb = {
      buildingId,
      url: nextUrl,
      version: glbVersionRef.current,
    };
    setCustomGlbNames((prev) => ({ ...prev, [buildingId]: file.name }));
  }, []);

  const handleResetGlb = useCallback((buildingId: string) => {
    const prevUrl = glbObjectUrlsRef.current.get(buildingId);
    if (prevUrl) {
      URL.revokeObjectURL(prevUrl);
      glbObjectUrlsRef.current.delete(buildingId);
    }
    glbVersionRef.current += 1;
    visualStateRef.current.customGlb = {
      buildingId,
      url: null,
      version: glbVersionRef.current,
    };
    setCustomGlbNames((prev) => {
      const next = { ...prev };
      delete next[buildingId];
      return next;
    });
  }, []);

  const handleUpdateBrand = useCallback((next: BrandOverrides) => {
    setBrand(next);
    try {
      window.localStorage.setItem(BRAND_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleApplyPreset = useCallback(
    (preset: BrandPreset) => {
      handleUpdateBrand({
        presetId: preset.id,
        name: preset.name,
        edition: preset.edition,
        tagline: preset.tagline,
        accentHex: preset.accentHex,
      });
      setDayMode(preset.dayMode);
      setRainEnabled(preset.rainEnabled);
    },
    [handleUpdateBrand],
  );

  // Lock body scroll while preloader or modal is active
  useEffect(() => {
    if (typeof document === "undefined") return;
    const locked = !entered || Boolean(dossierState) || paletteOpen || brandStudioOpen;
    document.body.classList.toggle("gc-locked", locked);
    return () => {
      document.body.classList.remove("gc-locked");
    };
  }, [entered, dossierState, paletteOpen, brandStudioOpen]);

  // Lenis smooth scroll + native scroll fallback
  useEffect(() => {
    if (!entered || typeof window === "undefined") return;

    const updateProgressFromScroll = () => {
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      const p = clamp(window.scrollY / maxScroll, 0, 1);
      visualStateRef.current.progress = p;
      setProgress(p);
      audioRef.current?.updateProgress(p);
    };

    const stopAutoTourOnManualInput = () => {
      setAutoTour(false);
    };

    updateProgressFromScroll();
    window.addEventListener("wheel", stopAutoTourOnManualInput, { passive: true });
    window.addEventListener("touchstart", stopAutoTourOnManualInput, { passive: true });

    if (reducedMotion) {
      window.addEventListener("scroll", updateProgressFromScroll, { passive: true });
      return () => {
        window.removeEventListener("scroll", updateProgressFromScroll);
        window.removeEventListener("wheel", stopAutoTourOnManualInput);
        window.removeEventListener("touchstart", stopAutoTourOnManualInput);
      };
    }

    const lenis = new Lenis({
      duration: 1.25,
      smoothWheel: true,
      wheelMultiplier: 0.85,
      touchMultiplier: 1.05,
    });
    lenisRef.current = lenis;

    lenis.on("scroll", () => {
      updateProgressFromScroll();
    });

    let raf = 0;
    const rafLoop = (time: number) => {
      lenis.raf(time);
      raf = requestAnimationFrame(rafLoop);
    };
    raf = requestAnimationFrame(rafLoop);

    return () => {
      cancelAnimationFrame(raf);
      lenis.destroy();
      lenisRef.current = null;
      window.removeEventListener("wheel", stopAutoTourOnManualInput);
      window.removeEventListener("touchstart", stopAutoTourOnManualInput);
    };
  }, [entered, reducedMotion]);

  // Guided Hands-Free Cinematic Auto-Tour for Client Pitches
  useEffect(() => {
    if (!autoTour || !entered || reducedMotion || typeof window === "undefined") return;

    let raf = 0;
    let lastTime = performance.now();
    const speedPerSec = 0.024; // ~41 seconds for full majestic 5-chapter choreographed flight

    const step = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const nextP = visualStateRef.current.progress + dt * speedPerSec;

      if (nextP >= 1) {
        visualStateRef.current.progress = 1;
        setProgress(1);
        setAutoTour(false);
        return;
      }

      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      window.scrollTo({ top: nextP * maxScroll, behavior: "auto" });
      visualStateRef.current.progress = nextP;
      setProgress(nextP);
      audioRef.current?.updateProgress(nextP);

      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [autoTour, entered, reducedMotion]);

  const scrollToProgress = useCallback(
    (targetProgress: number) => {
      const p = clamp(targetProgress, 0, 1);
      setAutoTour(false);
      setSelectedBuildingId(null);
      visualStateRef.current.progress = p;
      setProgress(p);

      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      const targetY = p * maxScroll;

      if (lenisRef.current && !reducedMotion) {
        lenisRef.current.scrollTo(targetY, { duration: 1.4 });
      } else {
        window.scrollTo({ top: targetY, behavior: reducedMotion ? "auto" : "smooth" });
      }
    },
    [reducedMotion],
  );

  const handleTriggerScanPulse = useCallback(() => {
    visualStateRef.current.scanPulseCount += 1;
    audioRef.current?.triggerPulseChime();
  }, []);

  const handleEnter = useCallback(() => {
    setEntered(true);
    visualStateRef.current.entered = true;
    if (soundEnabled) {
      audioRef.current?.start();
      audioRef.current?.setEnabled(true);
    }
  }, [soundEnabled]);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      audioRef.current?.setEnabled(next);
      return next;
    });
  }, []);

  const handleSelectBuilding = useCallback((buildingId: string | null) => {
    setAutoTour(false);
    setSelectedBuildingId(buildingId);
  }, []);

  const handleOpenDemoScan = useCallback(() => {
    const target =
      GHOSTCODE_CONFIG.buildings.find((b) => b.id === selectedBuildingId) ??
      GHOSTCODE_CONFIG.buildings[0]!;
    setDossierState({ building: target, tab: "demo-scan" });
  }, [selectedBuildingId]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      const targetTag = (ev.target as HTMLElement | null)?.tagName;
      const isTyping = targetTag === "INPUT" || targetTag === "TEXTAREA";

      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "k") {
        ev.preventDefault();
        if (entered) setPaletteOpen((prev) => !prev);
        return;
      }

      if (ev.key === "Escape") {
        if (paletteOpen) setPaletteOpen(false);
        else if (brandStudioOpen) setBrandStudioOpen(false);
        else if (dossierState) setDossierState(null);
        else if (selectedBuildingId) setSelectedBuildingId(null);
        return;
      }

      if (!isTyping && entered && ev.key.toLowerCase() === "h") {
        setDockCollapsed((prev) => !prev);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [entered, paletteOpen, brandStudioOpen, dossierState, selectedBuildingId]);

  const { chapter: activeChapter, index: activeChapterIndex } = useMemo(
    () => getActiveChapter(progress, GHOSTCODE_CONFIG.chapters),
    [progress],
  );

  const interstitial = useMemo(
    () => getActiveInterstitial(progress, GHOSTCODE_CONFIG.interstitials),
    [progress],
  );

  const selectedBuilding = useMemo(
    () =>
      selectedBuildingId
        ? GHOSTCODE_CONFIG.buildings.find((b) => b.id === selectedBuildingId) ?? null
        : null,
    [selectedBuildingId],
  );

  const handleExecuteEffect = useCallback(
    (effectId: string) => {
      if (effectId === "xray") setXrayEnabled((v) => !v);
      else if (effectId === "day") setDayMode((v) => !v);
      else if (effectId === "rain") setRainEnabled((v) => !v);
      else if (effectId === "pulse") handleTriggerScanPulse();
      else if (effectId === "demo-scan") handleOpenDemoScan();
    },
    [handleOpenDemoScan, handleTriggerScanPulse],
  );

  const modalActive = Boolean(dossierState) || brandStudioOpen;

  return (
    <main className="relative w-full bg-[#060b16]">
      {/* Full-Viewport Hyper-Realistic 3D Architectural Metropolis */}
      <GhostCityCanvas
        stateRef={visualStateRef}
        onReady={() => setSceneReady(true)}
        onSelectBuilding={handleSelectBuilding}
        onHoverBuilding={setHoveredBuilding}
        onCameraUpdate={setCameraTelemetry}
        onPoseRequest={(p) => setProgress(p)}
      />

      {/* Scroll Runway driving the choreographed non-linear cinema flight */}
      <div
        style={{ height: `${GHOSTCODE_CONFIG.scrollLengthVh}vh` }}
        className="pointer-events-none relative z-10 w-full"
        aria-hidden="true"
      />

      {/* Preloader Curtain */}
      {!entered ? (
        <Preloader
          ready={sceneReady}
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
          onEnter={handleEnter}
        />
      ) : null}

      {/* Executive Editorial Story HUD */}
      <EditorialHUD
        entered={entered && !modalActive}
        progress={progress}
        brand={brand}
        activeChapter={activeChapter}
        activeChapterIndex={activeChapterIndex}
        interstitial={interstitial}
        selectedBuilding={selectedBuilding}
        dayMode={dayMode}
        soundEnabled={soundEnabled}
        minimapOpen={minimapOpen}
        autoTour={autoTour}
        pitchMode={pitchMode}
        onOpenSearch={() => setPaletteOpen(true)}
        onOpenBrandStudio={() => setBrandStudioOpen(true)}
        onToggleAutoTour={() => {
          if (progress >= 0.98) scrollToProgress(0);
          setAutoTour((v) => !v);
        }}
        onToggleDayMode={() => setDayMode((v) => !v)}
        onToggleSound={handleToggleSound}
        onJumpToChapter={scrollToProgress}
        onClearBuilding={() => setSelectedBuildingId(null)}
        onOpenDossier={(b) => setDossierState({ building: b, tab: "overview" })}
        onWatchAgain={() => scrollToProgress(0)}
      />

      {/* Collapsible Architectural Control Dock (quiet by default for client showcase) */}
      <ControlDock
        entered={entered && !modalActive && !pitchMode}
        collapsed={dockCollapsed}
        dayMode={dayMode}
        xrayEnabled={xrayEnabled}
        rainEnabled={rainEnabled}
        minimapOpen={minimapOpen}
        timelineYear={timelineYear}
        onToggleCollapse={() => setDockCollapsed((v) => !v)}
        onToggleXray={() => setXrayEnabled((v) => !v)}
        onToggleRain={() => setRainEnabled((v) => !v)}
        onTriggerScanPulse={handleTriggerScanPulse}
        onToggleMinimap={() => setMinimapOpen((v) => !v)}
        onOpenDemoScan={handleOpenDemoScan}
        onChangeTimelineYear={setTimelineYear}
      />

      {/* Interactive SVG Minimap Jump Radar */}
      <MinimapOverlay
        open={entered && minimapOpen && !modalActive}
        dayMode={dayMode}
        cameraPos={cameraTelemetry}
        selectedBuildingId={selectedBuildingId}
        timelineYear={timelineYear}
        onSelectBuilding={(id) => setSelectedBuildingId(id)}
        onClose={() => setMinimapOpen(false)}
      />

      {/* Command Palette (Ctrl+K / Cmd+K) */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onFlyToBuilding={(id) => setSelectedBuildingId(id)}
        onJumpToChapter={scrollToProgress}
        onExecuteEffect={handleExecuteEffect}
      />

      {/* Live Business Brand Studio Drawer */}
      <BrandStudioDrawer
        open={brandStudioOpen}
        brand={brand}
        dayMode={dayMode}
        rainEnabled={rainEnabled}
        autoTour={autoTour}
        pitchMode={pitchMode}
        customGlbNames={customGlbNames}
        onClose={() => setBrandStudioOpen(false)}
        onUpdateBrand={handleUpdateBrand}
        onApplyPreset={handleApplyPreset}
        onToggleDayMode={() => setDayMode((v) => !v)}
        onToggleRain={() => setRainEnabled((v) => !v)}
        onToggleAutoTour={() => setAutoTour((v) => !v)}
        onTogglePitchMode={() => setPitchMode((v) => !v)}
        onUploadGlb={handleUploadGlb}
        onResetGlb={handleResetGlb}
        onFlyToBuilding={(id) => setSelectedBuildingId(id)}
      />

      {/* Full-Screen Museum Architecture Dossier */}
      <ArchitectureDossier
        building={dossierState?.building ?? null}
        initialTab={dossierState?.tab ?? "overview"}
        onClose={() => setDossierState(null)}
        onFlyToBuilding={(id) => setSelectedBuildingId(id)}
        onTriggerScanPulse={handleTriggerScanPulse}
      />

      {/* Fine-Pointer Contextual Cursor */}
      <CustomCursor
        enabled={entered && !paletteOpen && !modalActive}
        label={hoveredBuilding ? `Inspect ${hoveredBuilding.code}` : null}
      />
    </main>
  );
}
