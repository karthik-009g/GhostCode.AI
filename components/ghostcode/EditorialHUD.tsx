"use client";

import {
  GHOSTCODE_CONFIG,
  type BrandOverrides,
  type BuildingConfig,
  type ChapterConfig,
} from "@/config/ghostcode.config";
import { computeHudTransitionOpacity } from "@/lib/ghostcode/engineMath";

interface EditorialHUDProps {
  entered: boolean;
  progress: number;
  brand: BrandOverrides;
  activeChapter: ChapterConfig;
  activeChapterIndex: number;
  selectedBuilding: BuildingConfig | null;
  dayMode: boolean;
  autoTour: boolean;
  onOpenIndex: () => void;
  onToggleAutoTour: () => void;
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
  selectedBuilding,
  dayMode,
  autoTour,
  onOpenIndex,
  onToggleAutoTour,
  onJumpToChapter,
  onClearBuilding,
  onOpenDossier,
  onWatchAgain,
}: EditorialHUDProps) {
  if (!entered) return null;

  const isFinale = progress >= 0.94 && !selectedBuilding;
  const targetBuilding =
    selectedBuilding ??
    GHOSTCODE_CONFIG.buildings.find((b) => b.id === activeChapter.featuredBuildingId) ??
    GHOSTCODE_CONFIG.buildings[0]!;

  const accent = brand.accentHex || GHOSTCODE_CONFIG.brand.defaultAccentHex;

  // Fade story block out smoothly during foreground monolith & bridge wipes (0.20-0.26, 0.70-0.76)
  const storyOpacity = selectedBuilding ? 1 : computeHudTransitionOpacity(progress);

  const inkPrimary = dayMode ? "text-[#161513]" : "text-[#f2eee7]";
  const inkMuted = dayMode ? "text-[#161513]/75" : "text-[#f2eee7]/75";
  const inkSubtle = dayMode ? "text-[#161513]/60" : "text-[#f2eee7]/60";
  const btnQuiet = dayMode
    ? "text-[#161513]/80 hover:text-[#161513]"
    : "text-[#f2eee7]/80 hover:text-[#f2eee7]";
  const btnOutline = dayMode
    ? "border-[#161513]/35 text-[#161513] hover:border-[#161513]"
    : "border-[#f2eee7]/30 text-[#f2eee7] hover:border-[#f2eee7]";

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none">
      {/* Soft top edge scrim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-28"
        style={{
          background: dayMode
            ? "linear-gradient(to bottom, rgba(226,221,213,0.82), transparent)"
            : "linear-gradient(to bottom, rgba(11,13,16,0.72), transparent)",
        }}
      />

      {/* Soft bottom-left radial scrim backing the single chapter block */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 transition-opacity duration-300"
        style={{
          opacity: storyOpacity,
          background: dayMode
            ? "radial-gradient(ellipse 68% 58% at 0% 100%, rgba(224,219,211,0.86) 0%, rgba(224,219,211,0.44) 52%, transparent 100%)"
            : "radial-gradient(ellipse 66% 56% at 0% 100%, rgba(11,13,16,0.84) 0%, rgba(11,13,16,0.40) 54%, transparent 100%)",
        }}
      />

      {/* Compact 64px Top Bar — Left: GHOSTCODE wordmark; Right: 3 controls max (Tour, Index, Inspect) */}
      <header className="pointer-events-auto relative z-30 flex h-16 items-center justify-between px-5 sm:px-10">
        <button
          type="button"
          onClick={() => onJumpToChapter(0)}
          className={`whitespace-nowrap font-display text-base uppercase tracking-[0.22em] transition-opacity hover:opacity-75 sm:text-lg ${inkPrimary}`}
        >
          {brand.name}
        </button>

        <nav
          className="flex items-center gap-5 sm:gap-7"
          aria-label="Primary viewport controls"
        >
          <button
            type="button"
            onClick={onToggleAutoTour}
            aria-pressed={autoTour}
            style={autoTour ? { color: accent } : undefined}
            className={`whitespace-nowrap font-mono-tabular text-[11px] uppercase tracking-[0.2em] transition-colors ${
              autoTour ? "" : btnQuiet
            }`}
          >
            {autoTour ? "Pause" : "Tour"}
          </button>

          <button
            type="button"
            onClick={onOpenIndex}
            aria-label="Open index and search"
            className={`whitespace-nowrap font-mono-tabular text-[11px] uppercase tracking-[0.2em] transition-colors ${btnQuiet}`}
          >
            Index
          </button>

          <button
            type="button"
            onClick={() => onOpenDossier(targetBuilding)}
            aria-label="Inspect current chapter monograph"
            className={`whitespace-nowrap border px-3 py-1.5 font-mono-tabular text-[11px] uppercase tracking-[0.2em] transition-colors ${btnOutline}`}
          >
            Inspect
          </button>
        </nav>
      </header>

      {/* Single Focal Bottom-Left Chapter Block — strict flex stack (gap-3), zero overlaps */}
      <section
        aria-label="Active story chapter"
        className="pointer-events-none fixed bottom-7 left-5 right-5 z-20 flex max-w-md flex-col gap-3 transition-opacity duration-200 sm:bottom-10 sm:left-10 sm:right-auto"
        style={{
          opacity: storyOpacity,
          transform: `translateY(${(1 - storyOpacity) * 8}px)`,
        }}
      >
        <p className={`font-mono-tabular text-[11px] uppercase tracking-[0.22em] ${inkSubtle}`}>
          {selectedBuilding
            ? `Plate ${selectedBuilding.code} · ${selectedBuilding.districtName}`
            : `${activeChapter.roman} · ${activeChapter.label}`}
        </p>

        <h1
          className={`font-display font-normal leading-[1.04] tracking-[0.01em] ${inkPrimary}`}
          style={{
            fontSize: "clamp(2.15rem, 4.4vw, 3.6rem)",
            textWrap: "balance",
          }}
        >
          {selectedBuilding ? selectedBuilding.name : activeChapter.title}
        </h1>

        <p className={`max-w-sm text-sm leading-relaxed sm:text-[15px] ${inkMuted}`}>
          {selectedBuilding ? selectedBuilding.summary : activeChapter.manifesto}
        </p>

        <div className="pointer-events-auto flex flex-wrap items-center gap-x-5 gap-y-2 pt-1">
          <nav className="flex items-center gap-2" aria-label="Chapter progress">
            {GHOSTCODE_CONFIG.chapters.map((chapter, idx) => {
              const active = idx === activeChapterIndex;
              const passed = idx < activeChapterIndex;
              return (
                <button
                  key={chapter.id}
                  type="button"
                  onClick={() => onJumpToChapter(chapter.start + 0.02)}
                  aria-label={`Jump to ${chapter.label}`}
                  className="group flex h-6 items-center"
                >
                  <span
                    style={active ? { backgroundColor: dayMode ? "#161513" : accent } : undefined}
                    className={`block h-[2px] transition-all duration-300 ${
                      active
                        ? "w-8"
                        : passed
                          ? dayMode
                            ? "w-4 bg-[#161513]/50 group-hover:bg-[#161513]"
                            : "w-4 bg-[#f2eee7]/50 group-hover:bg-[#f2eee7]"
                          : dayMode
                            ? "w-4 bg-[#161513]/20 group-hover:bg-[#161513]/45"
                            : "w-4 bg-[#f2eee7]/20 group-hover:bg-[#f2eee7]/50"
                    }`}
                  />
                </button>
              );
            })}
          </nav>

          {selectedBuilding ? (
            <button
              type="button"
              onClick={onClearBuilding}
              className={`whitespace-nowrap font-mono-tabular text-[11px] uppercase tracking-[0.18em] transition-colors ${btnQuiet}`}
            >
              Return
            </button>
          ) : isFinale ? (
            <button
              type="button"
              onClick={onWatchAgain}
              className={`whitespace-nowrap font-mono-tabular text-[11px] uppercase tracking-[0.18em] transition-colors ${btnQuiet}`}
            >
              Replay Flight
            </button>
          ) : null}
        </div>
      </section>
    </div>
  );
}
