"use client";

import { useEffect } from "react";

import { GHOSTCODE_CONFIG, type BuildingConfig, type TowerArchetype } from "@/config/ghostcode.config";

interface ArchitectureDossierProps {
  building: BuildingConfig | null;
  onClose: () => void;
  onFlyToBuilding: (buildingId: string) => void;
}

const TYPOLOGY_LABELS: Record<TowerArchetype, string> = {
  vault: "Paired Colonnade Court",
  cantilever: "Cantilevered Gallery",
  citadel: "Stepped Sanctum",
  spire: "Tapered Wedge Monolith",
  monolith: "Stacked Terrace Volume",
  ghost: "Fractured Archive Block",
};

const STATE_LABELS: Record<BuildingConfig["status"], string> = {
  active: "Operational",
  degraded: "In Transition",
  dead: "Legacy Archive",
};

export function ArchitectureDossier({
  building,
  onClose,
  onFlyToBuilding,
}: ArchitectureDossierProps) {
  useEffect(() => {
    if (!building) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [building, onClose]);

  if (!building) return null;

  const connected = building.dependencies
    .map((id) => GHOSTCODE_CONFIG.buildings.find((b) => b.id === id))
    .filter((b): b is BuildingConfig => Boolean(b));

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0e1014]/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dossier-title"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
    >
      <aside className="flex h-full w-full max-w-xl flex-col border-l border-[#f2eee7]/15 bg-[#14171c] text-[#f2eee7]">
        {/* Header */}
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-[#f2eee7]/15 px-7 py-6 sm:px-9">
          <div>
            <p className="font-mono-tabular text-[11px] uppercase tracking-[0.22em] text-[#e8b882]">
              Plate {building.code} · {building.districtName}
            </p>
            <h2
              id="dossier-title"
              className="mt-2 font-display text-3xl font-normal leading-tight text-[#f2eee7] sm:text-4xl"
            >
              {building.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close monograph"
            className="mt-1 whitespace-nowrap border border-[#f2eee7]/25 px-3 py-1.5 font-mono-tabular text-[11px] uppercase tracking-[0.18em] text-[#f2eee7]/80 transition-colors hover:border-[#f2eee7] hover:text-[#f2eee7]"
          >
            Close
          </button>
        </header>

        {/* Scrollable Editorial Monograph Body */}
        <div className="flex-1 space-y-8 overflow-y-auto px-7 py-8 sm:px-9">
          <p className="text-base leading-relaxed text-[#f2eee7]/85">{building.summary}</p>

          {/* Architectural Specification Table */}
          <dl className="divide-y divide-[#f2eee7]/15 border-y border-[#f2eee7]/15">
            <div className="flex items-baseline justify-between gap-6 py-3.5">
              <dt className="font-mono-tabular text-[11px] uppercase tracking-[0.18em] text-[#f2eee7]/55">
                District
              </dt>
              <dd className="text-right text-sm text-[#f2eee7]">{building.districtName}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-6 py-3.5">
              <dt className="font-mono-tabular text-[11px] uppercase tracking-[0.18em] text-[#f2eee7]/55">
                Established
              </dt>
              <dd className="font-mono-tabular text-right text-sm text-[#f2eee7]">
                {building.commitYear}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-6 py-3.5">
              <dt className="font-mono-tabular text-[11px] uppercase tracking-[0.18em] text-[#f2eee7]/55">
                Typology
              </dt>
              <dd className="text-right text-sm text-[#f2eee7]">
                {TYPOLOGY_LABELS[building.archetype]}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-6 py-3.5">
              <dt className="font-mono-tabular text-[11px] uppercase tracking-[0.18em] text-[#f2eee7]/55">
                State
              </dt>
              <dd className="text-right text-sm text-[#f2eee7]">
                {STATE_LABELS[building.status]}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-6 py-3.5">
              <dt className="font-mono-tabular text-[11px] uppercase tracking-[0.18em] text-[#f2eee7]/55">
                Downstream Links
              </dt>
              <dd className="font-mono-tabular text-right text-sm text-[#f2eee7]">
                {building.dependencies.length}
              </dd>
            </div>
          </dl>

          {/* Numbered Architectural Notes */}
          <section className="space-y-4">
            <h3 className="font-mono-tabular text-[11px] uppercase tracking-[0.22em] text-[#f2eee7]/55">
              Architectural Notes
            </h3>
            <ol className="space-y-3">
              {building.architectureNotes.map((note, idx) => (
                <li
                  key={note}
                  className="flex gap-4 text-sm leading-relaxed text-[#f2eee7]/80"
                >
                  <span className="font-mono-tabular text-xs text-[#e8b882]">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <span>{note}</span>
                </li>
              ))}
            </ol>
          </section>

          {/* Structural Evolution (Before / After) */}
          <section className="space-y-4 border-t border-[#f2eee7]/15 pt-7">
            <h3 className="font-mono-tabular text-[11px] uppercase tracking-[0.22em] text-[#f2eee7]/55">
              Structural Evolution
            </h3>

            <div className="grid gap-6 sm:grid-cols-2">
              <div className="space-y-2">
                <p className="font-mono-tabular text-[10px] uppercase tracking-[0.18em] text-[#f2eee7]/50">
                  Prior · {building.beforeAfter.beforeLabel}
                </p>
                <p className="text-sm leading-relaxed text-[#f2eee7]/75">
                  {building.beforeAfter.beforeSummary}
                </p>
                <div className="pt-1">
                  <div className="h-[2px] w-full bg-[#f2eee7]/15">
                    <div
                      className="h-full bg-[#b36a5e]"
                      style={{ width: `${building.beforeAfter.beforeCoupling}%` }}
                    />
                  </div>
                  <p className="mt-1.5 font-mono-tabular text-[10px] text-[#f2eee7]/50">
                    Structural coupling {building.beforeAfter.beforeCoupling}%
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="font-mono-tabular text-[10px] uppercase tracking-[0.18em] text-[#e8b882]">
                  Current · {building.beforeAfter.afterLabel}
                </p>
                <p className="text-sm leading-relaxed text-[#f2eee7]/85">
                  {building.beforeAfter.afterSummary}
                </p>
                <div className="pt-1">
                  <div className="h-[2px] w-full bg-[#f2eee7]/15">
                    <div
                      className="h-full bg-[#e8b882]"
                      style={{ width: `${building.beforeAfter.afterCoupling}%` }}
                    />
                  </div>
                  <p className="mt-1.5 font-mono-tabular text-[10px] text-[#f2eee7]/50">
                    Structural coupling {building.beforeAfter.afterCoupling}%
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Connected Structures */}
          <section className="space-y-4 border-t border-[#f2eee7]/15 pt-7">
            <h3 className="font-mono-tabular text-[11px] uppercase tracking-[0.22em] text-[#f2eee7]/55">
              Connected Structures
            </h3>
            {connected.length > 0 ? (
              <div className="divide-y divide-[#f2eee7]/15 border-y border-[#f2eee7]/15">
                {connected.map((dep) => (
                  <button
                    key={dep.id}
                    type="button"
                    onClick={() => {
                      onFlyToBuilding(dep.id);
                      onClose();
                    }}
                    className="flex w-full items-center justify-between py-3.5 text-left transition-colors hover:text-[#e8b882]"
                  >
                    <span>
                      <span className="font-mono-tabular text-[11px] text-[#f2eee7]/50">
                        {dep.code}
                      </span>
                      <span className="ml-3 text-sm">{dep.name}</span>
                    </span>
                    <span className="font-mono-tabular text-[11px] uppercase tracking-[0.16em] text-[#f2eee7]/60">
                      Fly →
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[#f2eee7]/60">
                Terminal synthesis structure with no downstream links.
              </p>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
