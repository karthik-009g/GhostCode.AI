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
} from "@/lib/ghostcode/engineMath";

import { ArchitectureDossier } from "./ArchitectureDossier";
import { BrandStudioDrawer } from "./BrandStudioDrawer";
import { CommandPalette } from "./CommandPalette";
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
  const [dossierBuilding, setDossierBuilding] = useState<BuildingConfig | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [brandStudioOpen, setBrandStudioOpen] = useState(false);
  const [minimapOpen, setMinimapOpen] = useState(false);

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
  const timelineYear = GHOSTCODE_CONFIG.timelineRange.maxYear;
  const [cameraTelemetry, setCameraTelemetry] = useState({ x: -11.5, z: 42, heading: 0 });
  const [reducedMotion, setReducedMotion] = useState(false);
  const [hudHidden, setHudHidden] = useState(false);
  const [portraitMode, setPortraitMode] = useState(false);
  const [autoplayMode, setAutoplayMode] = useState(false);
  const [loopFadeOpacity, setLoopFadeOpacity] = useState(0);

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
    autoplayMode: false,
    portraitMode: false,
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
    visualStateRef.current.autoplayMode = autoplayMode;
    visualStateRef.current.portraitMode = portraitMode;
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
    autoplayMode,
    portraitMode,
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
    const hideHud = params.get("hud") === "0";
    const wantPortrait = params.get("aspect") === "9:16";
    const wantAutoplay = params.get("autoplay") === "1";

    if (hideHud) setHudHidden(true);
    if (wantPortrait) {
      setPortraitMode(true);
      visualStateRef.current.portraitMode = true;
    }
    if (wantAutoplay) {
      setAutoplayMode(true);
      visualStateRef.current.autoplayMode = true;
    }
    if (params.get("autostart") === "1" || wantAutoplay || hideHud) {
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
    const locked = !entered || Boolean(dossierBuilding) || paletteOpen || brandStudioOpen;
    document.body.classList.toggle("gc-locked", locked);
    return () => {
      document.body.classList.remove("gc-locked");
    };
  }, [entered, dossierBuilding, paletteOpen, brandStudioOpen]);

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

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "k") {
        ev.preventDefault();
        if (entered) setPaletteOpen((prev) => !prev);
        return;
      }

      if (ev.key === "Escape") {
        if (paletteOpen) setPaletteOpen(false);
        else if (brandStudioOpen) setBrandStudioOpen(false);
        else if (dossierBuilding) setDossierBuilding(null);
        else if (selectedBuildingId) setSelectedBuildingId(null);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [entered, paletteOpen, brandStudioOpen, dossierBuilding, selectedBuildingId]);

  const { chapter: activeChapter, index: activeChapterIndex } = useMemo(
    () => getActiveChapter(progress, GHOSTCODE_CONFIG.chapters),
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
      else if (effectId === "brand-studio") setBrandStudioOpen(true);
    },
    [handleTriggerScanPulse],
  );

  const modalActive = Boolean(dossierBuilding) || brandStudioOpen;

  return (
    <main className="relative w-full bg-[#0B0D10]">
      {/* Portrait 9:16 capture wrapper centers stage nicely on wide monitors */}
      <div
        className={
          portraitMode
            ? "fixed inset-0 z-0 flex items-center justify-center bg-[#060709]"
            : "fixed inset-0 z-0"
        }
      >
        <div
          className={
            portraitMode
              ? "relative h-full w-auto aspect-[9/16] max-w-full overflow-hidden bg-[#0B0D10]"
              : "relative h-full w-full overflow-hidden bg-[#0B0D10]"
          }
        >
          {/* Full-Viewport Continuous 5-Act Architectural Spine */}
          <GhostCityCanvas
            stateRef={visualStateRef}
            onReady={() => setSceneReady(true)}
            onSelectBuilding={handleSelectBuilding}
            onHoverBuilding={setHoveredBuilding}
            onCameraUpdate={setCameraTelemetry}
            onPoseRequest={(p) => setProgress(p)}
            onLoopFade={(op) => setLoopFadeOpacity(op)}
          />
        </div>
      </div>

      {/* Seamless 12s Autoplay Loop Mist Wipe */}
      {loopFadeOpacity > 0.005 ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-40 bg-[#0B0D10]"
          style={{ opacity: loopFadeOpacity }}
        />
      ) : null}

      {/* Scroll Runway driving the continuous damped camera flight */}
      <div
        style={{ height: autoplayMode ? "100vh" : `${GHOSTCODE_CONFIG.scrollLengthVh}vh` }}
        className="pointer-events-none relative z-10 w-full"
        aria-hidden="true"
      />

      {/* Preloader Curtain */}
      {!entered && !hudHidden ? (
        <Preloader
          ready={sceneReady}
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
          onEnter={handleEnter}
        />
      ) : null}

      {/* Editorial Monograph Story HUD (hidden when ?hud=0) */}
      {!hudHidden ? (
        <EditorialHUD
          entered={entered && !modalActive}
          progress={progress}
          brand={brand}
          activeChapter={activeChapter}
          activeChapterIndex={activeChapterIndex}
          selectedBuilding={selectedBuilding}
          dayMode={dayMode}
          autoTour={autoTour || autoplayMode}
          onOpenIndex={() => setPaletteOpen(true)}
          onToggleAutoTour={() => {
            if (autoplayMode) {
              setAutoplayMode(false);
              return;
            }
            if (progress >= 0.98) scrollToProgress(0);
            setAutoTour((v) => !v);
          }}
          onJumpToChapter={scrollToProgress}
          onClearBuilding={() => setSelectedBuildingId(null)}
          onOpenDossier={(b) => setDossierBuilding(b)}
          onWatchAgain={() => scrollToProgress(0)}
        />
      ) : null}

      {/* Interactive SVG Minimap Jump Radar (when toggled) */}
      <MinimapOverlay
        open={entered && minimapOpen && !modalActive}
        dayMode={dayMode}
        cameraPos={cameraTelemetry}
        selectedBuildingId={selectedBuildingId}
        timelineYear={timelineYear}
        onSelectBuilding={(id) => setSelectedBuildingId(id)}
        onClose={() => setMinimapOpen(false)}
      />

      {/* Index & Command Palette (Ctrl+K / Cmd+K) */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onFlyToBuilding={(id) => setSelectedBuildingId(id)}
        onJumpToChapter={scrollToProgress}
        onExecuteEffect={handleExecuteEffect}
      />

      {/* Live Brand Studio Drawer (accessible from Index) */}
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

      {/* On-Demand Right Slide-Over Monograph Dossier */}
      <ArchitectureDossier
        building={dossierBuilding}
        onClose={() => setDossierBuilding(null)}
        onFlyToBuilding={(id) => setSelectedBuildingId(id)}
      />

      {/* Fine-Pointer Contextual Cursor (hidden during ?hud=0 capture) */}
      <CustomCursor
        enabled={entered && !hudHidden && !autoplayMode && !paletteOpen && !modalActive}
        label={hoveredBuilding ? `Plate ${hoveredBuilding.code}` : null}
      />
    </main>
  );
}
