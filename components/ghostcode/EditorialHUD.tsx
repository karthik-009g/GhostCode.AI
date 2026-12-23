"use client";

import {
  GHOSTCODE_CONFIG,
  type BrandOverrides,
  type BuildingConfig,
  type ChapterConfig,
  type InterstitialConfig,
} from "@/config/ghostcode.config";

interface EditorialHUDProps {
  entered: boolean;
  progress: number;
  brand: BrandOverrides;
  activeChapter: ChapterConfig;
  activeChapterIndex: number;
  interstitial: InterstitialConfig | null;
  selectedBuilding: BuildingConfig | null;
  dayMode: boolean;
  soundEnabled: boolean;
  minimapOpen: boolean;
  autoTour: boolean;
  pitchMode: boolean;
  onOpenSearch: () => void;
  onOpenBrandStudio: () => void;
  onToggleAutoTour: () => void;
  onToggleDayMode: () => void;
  onToggleSound: () => void;
  onJumpToChapter: (progress: number) => void;
  onClearBuilding: () => void;
  onOpenDossier: (building: BuildingConfig) => void;
  onWatchAgain: () => void;
}

export function EditorialHUD({
  entered,
  progress,
  brand,
  activeChapter,
  activeChapterIndex,
  interstitial,
  selectedBuilding,
  dayMode,
  soundEnabled,
  minimapOpen,
  autoTour,
  pitchMode,
  onOpenSearch,
  onOpenBrandStudio,
  onToggleAutoTour,
  onToggleDayMode,
  onToggleSound,
  onJumpToChapter,
  onClearBuilding,
  onOpenDossier,
  onWatchAgain,
}: EditorialHUDProps) {
  if (!entered) return null;

  const isFinale = progress >= 0.94 && !selectedBuilding;
  const isNearStart = progress < 0.08;
  const featuredBuilding =
    selectedBuilding ??
    GHOSTCODE_CONFIG.buildings.find((b) => b.id === activeChapter.featuredBuildingId) ??
    GHOSTCODE_CONFIG.buildings[0]!;

  const accent = brand.accentHex || GHOSTCODE_CONFIG.brand.defaultAccentHex;
  const textPrimary = dayMode ? "text-[#10141c]" : "text-[#f4efe6]";
  const textMuted = dayMode ? "text-[#10141c]/80" : "text-[#f4efe6]/75";
  const textSubtle = dayMode ? "text-[#10141c]/60" : "text-[#f4efe6]/50";
  const cardBg = dayMode
    ? "border-[#10141c]/20 bg-[#f7f4ee]/95 text-[#10141c]"
    : "border-[#f4efe6]/15 bg-[#090d16]/90 text-[#f4efe6]";

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none">
      {/* Subtle top & bottom gradient scrims for crisp legibility over WebGL */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-28"
        style={{
          background: dayMode
            ? "linear-gradient(to bottom, rgba(244,240,234,0.82), transparent)"
            : "linear-gradient(to bottom, rgba(6,10,18,0.78), transparent)",
        }}
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-48"
        style={{
          background: dayMode
            ? "linear-gradient(to top, rgba(244,240,234,0.86), transparent)"
            : "linear-gradient(to top, rgba(6,10,18,0.86), transparent)",
        }}
      />

      {/* Refined Executive Top Bar */}
      <header className="pointer-events-auto relative z-30 flex items-center justify-between px-4 py-4 sm:px-8 sm:py-6">
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onOpenSearch}
            className={`flex items-center gap-2 border px-3 py-1.5 font-mono-tabular text-[10px] uppercase tracking-[0.18em] transition-colors ${
              dayMode
                ? "border-[#10141c]/22 bg-[#f7f4ee]/90 text-[#10141c] hover:bg-[#ffffff]"
                : "border-[#f4efe6]/18 bg-[#090d16]/88 text-[#f4efe6]/85 hover:border-[#f4efe6]/45 hover:text-[#f4efe6]"
            }`}
            aria-label="Open command search"
          >
            <span>Search</span>
            <span className="hidden text-[9px] opacity-55 sm:inline">⌘K</span>
          </button>

          <button
            type="button"
            onClick={onToggleAutoTour}
            aria-pressed={autoTour}
            className={`hidden border px-3 py-1.5 font-mono-tabular text-[10px] uppercase tracking-[0.18em] transition-colors md:inline-flex ${
              autoTour
                ? "border-[#d9a45b] bg-[#d9a45b]/20 text-[#d9a45b]"
                : dayMode
                  ? "border-[#10141c]/20 bg-[#f7f4ee]/85 text-[#10141c]/80 hover:text-[#10141c]"
                  : "border-[#f4efe6]/16 bg-[#090d16]/80 text-[#f4efe6]/75 hover:border-[#f4efe6]/40 hover:text-[#f4efe6]"
            }`}
          >
            {autoTour ? "Pause Tour" : "Play Tour"}
          </button>
        </div>

        <button
          type="button"
          onClick={() => onJumpToChapter(0)}
          className={`font-display text-lg tracking-[0.16em] uppercase transition-opacity hover:opacity-80 sm:text-xl ${textPrimary}`}
        >
          {brand.name}
        </button>

        <div className="flex items-center gap-2.5 sm:gap-4">
          <button
            type="button"
            onClick={onOpenBrandStudio}
            style={{ borderColor: accent }}
            className={`border px-3 py-1.5 font-mono-tabular text-[10px] uppercase tracking-[0.18em] transition-colors ${
              dayMode
                ? "bg-[#f7f4ee]/92 text-[#10141c] hover:bg-[#ffffff]"
                : "bg-[#090d16]/88 text-[#f4efe6] hover:bg-[#141b2b]"
            }`}
          >
            Customize
          </button>

          <button
            type="button"
            onClick={onToggleDayMode}
            className={`hidden font-mono-tabular text-[10px] uppercase tracking-[0.18em] transition-opacity hover:opacity-100 sm:inline ${textMuted}`}
            aria-label="Toggle day and night atmosphere"
          >
            {dayMode ? "Night" : "Day"}
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            className={`flex items-center gap-2 font-mono-tabular text-[10px] uppercase tracking-[0.18em] transition-opacity hover:opacity-100 ${textMuted}`}
            aria-pressed={soundEnabled}
            aria-label="Toggle ambient audio"
          >
            <span className="inline-flex h-3 items-center gap-[2px]" aria-hidden="true">
              {[0, 1, 2].map((idx) => (
                <span
                  key={idx}
                  style={{ animationDelay: `${idx * 130}ms`, backgroundColor: accent }}
                  className={`block w-[2px] ${
                    soundEnabled ? "gc-sound-bar h-3" : "h-[3px] opacity-40"
                  }`}
                />
              ))}
            </span>
          </button>
        </div>
      </header>

      {/* Top-Right Context Card: Featured District Tower or Clicked Tower (hidden in clean Pitch Mode unless clicked) */}
      {!pitchMode || selectedBuilding ? (
        <aside
          className={`pointer-events-auto absolute right-4 top-16 z-20 hidden w-72 border p-4 transition-all duration-300 md:block sm:right-8 sm:top-20 ${cardBg}`}
          aria-label="Tower inspection summary"
        >
          <div className="flex items-center justify-between font-mono-tabular text-[10px] uppercase tracking-[0.2em] opacity-65">
            <span>
              {featuredBuilding.code} · {featuredBuilding.districtName}
            </span>
            <span>{featuredBuilding.commitYear}</span>
          </div>

          <h2 className="mt-2 font-display text-2xl font-medium leading-tight">
            {featuredBuilding.name}
          </h2>

          <p className="mt-2 line-clamp-2 text-xs leading-relaxed opacity-78">
            {featuredBuilding.summary}
          </p>

          <div className="mt-3 flex items-center justify-between border-t border-current/10 pt-3 font-mono-tabular text-[11px]">
            <span>Health {featuredBuilding.healthScore}/100</span>
            <span>{featuredBuilding.metrics.latencyMs}ms p99</span>
          </div>

          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenDossier(featuredBuilding)}
              style={{ borderColor: accent, color: dayMode ? "#10141c" : accent }}
              className="flex-1 border px-3 py-1.5 font-mono-tabular text-[10px] uppercase tracking-[0.2em] transition-opacity hover:opacity-80"
            >
              Inspect Dossier
            </button>

            {selectedBuilding ? (
              <button
                type="button"
                onClick={onClearBuilding}
                className="border border-current/25 px-2.5 py-1.5 font-mono-tabular text-[10px] uppercase tracking-[0.16em] opacity-80 transition-opacity hover:opacity-100"
                title="Return to flight path (Esc)"
              >
                Esc
              </button>
            ) : null}
          </div>
        </aside>
      ) : null}

      {/* Mobile compact inspect button when a tower is selected */}
      {selectedBuilding ? (
        <div className="pointer-events-auto absolute right-4 top-16 z-20 flex items-center gap-2 md:hidden">
          <button
            type="button"
            onClick={() => onOpenDossier(selectedBuilding)}
            style={{ borderColor: accent }}
            className="border bg-[#0a0d14]/92 px-3 py-1.5 font-mono-tabular text-[10px] uppercase tracking-[0.18em] text-[#f4efe6]"
          >
            {selectedBuilding.name} · Dossier
          </button>
          <button
            type="button"
            onClick={onClearBuilding}
            className="border border-[#f4efe6]/20 bg-[#0a0d14]/92 px-2.5 py-1.5 font-mono-tabular text-[10px] uppercase tracking-[0.16em] text-[#f4efe6]"
          >
            Back
          </button>
        </div>
      ) : null}

      {/* Centered Interstitial Narrative Beat */}
      {interstitial && !selectedBuilding ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-8 text-center">
          <p
            className={`max-w-2xl font-display text-3xl font-normal italic tracking-[0.02em] sm:text-5xl ${textPrimary}`}
            style={{
              textShadow: dayMode
                ? "0 2px 24px rgba(244,240,234,0.9)"
                : "0 4px 32px rgba(0,0,0,0.8)",
            }}
          >
            {interstitial.text}
          </p>
        </div>
      ) : null}

      {/* Mid-Right Editorial Manifesto Copy (clean legible pill-free surface in Day mode, soft feather scrim in Night) */}
      {!interstitial && !selectedBuilding && !isFinale && !minimapOpen ? (
        <div
          className={`pointer-events-none absolute right-8 top-1/2 hidden max-w-xs -translate-y-1/2 text-right lg:block ${
            dayMode
              ? "border-r-2 border-[#10141c]/35 bg-[#f7f4ee]/80 px-4 py-3"
              : "border-r border-[#f4efe6]/25 py-3 pl-6 pr-4"
          }`}
          style={
            dayMode
              ? undefined
              : {
                  background:
                    "linear-gradient(to left, rgba(5,9,18,0.68) 0%, rgba(5,9,18,0.34) 68%, transparent 100%)",
                }
          }
        >
          <p
            className={`text-sm leading-relaxed ${textMuted}`}
            style={dayMode ? undefined : { textShadow: "0 2px 16px rgba(3,6,12,0.95)" }}
          >
            {activeChapter.manifesto}
          </p>
        </div>
      ) : null}

      {/* Finale Replay CTA */}
      {isFinale ? (
        <div className="pointer-events-auto absolute inset-x-0 bottom-24 flex flex-col items-center px-6 text-center sm:bottom-28">
          <p
            className={`max-w-lg font-display text-2xl sm:text-3xl ${textPrimary}`}
            style={{
              textShadow: dayMode
                ? "0 2px 20px rgba(244,240,234,0.95)"
                : "0 4px 28px rgba(0,0,0,0.8)",
            }}
          >
            {brand.tagline}
          </p>
          <div className="mt-6 flex items-center gap-3">
            <button
              type="button"
              onClick={onWatchAgain}
              style={{ borderColor: accent }}
              className="border bg-[#090d16]/92 px-7 py-3 font-mono-tabular text-xs uppercase tracking-[0.24em] text-[#f4efe6] transition-opacity hover:opacity-85"
            >
              {GHOSTCODE_CONFIG.brand.watchAgainLabel}
            </button>
            <button
              type="button"
              onClick={onOpenBrandStudio}
              className="border border-[#f4efe6]/30 bg-[#090d16]/88 px-6 py-3 font-mono-tabular text-xs uppercase tracking-[0.22em] text-[#f4efe6]/85 transition-opacity hover:opacity-100"
            >
              Customize for Client
            </button>
          </div>
        </div>
      ) : null}

      {/* Bottom-Left Editorial Chapter Title + Interactive 5-Chapter Rail */}
      <div className="pointer-events-auto absolute bottom-16 left-4 max-w-md sm:bottom-8 sm:left-8">
        <p className={`font-mono-tabular text-[10px] uppercase tracking-[0.24em] ${textMuted}`}>
          {activeChapter.roman} · {activeChapter.label}
        </p>

        <h1
          className={`mt-1.5 whitespace-pre-line font-display text-3xl font-normal leading-[1.02] tracking-[0.01em] sm:text-5xl ${textPrimary}`}
          style={{
            textShadow: dayMode
              ? "0 2px 18px rgba(244,240,234,0.88)"
              : "0 4px 28px rgba(0,0,0,0.75)",
          }}
        >
          {activeChapter.title}
        </h1>

        <nav className="mt-4 flex items-center gap-2" aria-label="Architecture chapters">
          {GHOSTCODE_CONFIG.chapters.map((chapter, idx) => {
            const active = idx === activeChapterIndex;
            const passed = idx < activeChapterIndex;
            return (
              <button
                key={chapter.id}
                type="button"
                onClick={() => onJumpToChapter(chapter.start + 0.01)}
                title={`${chapter.roman} ${chapter.label}`}
                aria-label={`Jump to ${chapter.label}`}
                className="group flex h-5 items-center py-1"
              >
                <span
                  style={active ? { backgroundColor: accent } : undefined}
                  className={`block h-[2px] transition-all duration-300 ${
                    active
                      ? "w-10"
                      : passed
                        ? dayMode
                          ? "w-5 bg-[#10141c]/55 group-hover:bg-[#10141c]"
                          : "w-5 bg-[#f4efe6]/55 group-hover:bg-[#f4efe6]"
                        : dayMode
                          ? "w-5 bg-[#10141c]/22 group-hover:bg-[#10141c]/50"
                          : "w-5 bg-[#f4efe6]/22 group-hover:bg-[#f4efe6]/50"
                  }`}
                />
              </button>
            );
          })}
          <span className={`ml-2 font-mono-tabular text-[10px] ${textSubtle}`}>
            {String(Math.round(progress * 100)).padStart(2, "0")}%
          </span>
        </nav>
      </div>

      {/* Bottom-Right Subtle Scroll Cue */}
      {!isFinale ? (
        <div className="pointer-events-none absolute bottom-16 right-4 hidden text-right sm:bottom-8 sm:right-8 sm:block">
          <p className={`font-mono-tabular text-[10px] uppercase tracking-[0.22em] ${textSubtle}`}>
            {autoTour
              ? "Guided tour active · Scroll to take control"
              : isNearStart
                ? GHOSTCODE_CONFIG.brand.scrollHintStart
                : "Scroll to orbit · Click any tower"}
          </p>
        </div>
      ) : null}
    </div>
  );
}
