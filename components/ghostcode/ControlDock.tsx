"use client";

import { GHOSTCODE_CONFIG } from "@/config/ghostcode.config";

interface ControlDockProps {
  entered: boolean;
  collapsed: boolean;
  dayMode: boolean;
  xrayEnabled: boolean;
  rainEnabled: boolean;
  minimapOpen: boolean;
  timelineYear: number;
  onToggleCollapse: () => void;
  onToggleXray: () => void;
  onToggleRain: () => void;
  onTriggerScanPulse: () => void;
  onToggleMinimap: () => void;
  onOpenDemoScan: () => void;
  onChangeTimelineYear: (year: number) => void;
}

export function ControlDock({
  entered,
  collapsed,
  dayMode,
  xrayEnabled,
  rainEnabled,
  minimapOpen,
  timelineYear,
  onToggleCollapse,
  onToggleXray,
  onToggleRain,
  onTriggerScanPulse,
  onToggleMinimap,
  onOpenDemoScan,
  onChangeTimelineYear,
}: ControlDockProps) {
  if (!entered) return null;

  const surface = dayMode
    ? "border-[#14171f]/18 bg-[#f4efe6]/92 text-[#14171f]"
    : "border-[#f4efe6]/16 bg-[#0a0d14]/90 text-[#f4efe6]";

  const btnBase =
    "px-2.5 py-1.5 font-mono-tabular text-[10px] uppercase tracking-[0.18em] transition-colors whitespace-nowrap";

  const activeCls = "bg-[#d9a45b]/20 text-[#d9a45b] border border-[#d9a45b]/55";
  const idleCls = dayMode
    ? "border border-transparent text-[#14171f]/75 hover:border-[#14171f]/20 hover:text-[#14171f]"
    : "border border-transparent text-[#f4efe6]/75 hover:border-[#f4efe6]/20 hover:text-[#f4efe6]";

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-3 z-30 flex flex-col items-center px-3 sm:bottom-5">
      {collapsed ? (
        <button
          type="button"
          onClick={onToggleCollapse}
          className={`pointer-events-auto border px-4 py-1.5 font-mono-tabular text-[10px] uppercase tracking-[0.22em] transition-colors ${surface}`}
          aria-expanded="false"
        >
          Show Controls · H
        </button>
      ) : (
        <div
          className={`pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 border px-2.5 py-2 sm:gap-2 sm:px-3.5 ${surface}`}
          role="toolbar"
          aria-label="City visualization controls"
        >
          <button
            type="button"
            onClick={onToggleXray}
            aria-pressed={xrayEnabled}
            className={`${btnBase} ${xrayEnabled ? activeCls : idleCls}`}
          >
            X-Ray
          </button>

          <button
            type="button"
            onClick={onToggleRain}
            aria-pressed={rainEnabled}
            className={`${btnBase} ${rainEnabled ? activeCls : idleCls}`}
          >
            Rain
          </button>

          <button
            type="button"
            onClick={onTriggerScanPulse}
            className={`${btnBase} ${idleCls}`}
          >
            Scan Pulse
          </button>

          <button
            type="button"
            onClick={onToggleMinimap}
            aria-pressed={minimapOpen}
            className={`${btnBase} ${minimapOpen ? activeCls : idleCls}`}
          >
            Map
          </button>

          <button
            type="button"
            onClick={onOpenDemoScan}
            className={`${btnBase} ${idleCls} hidden sm:inline-block`}
          >
            Demo Scan
          </button>

          {/* Commit Time-Lapse Year Slider */}
          <label className="ml-1 hidden items-center gap-2 border-l border-current/15 pl-3 sm:flex">
            <span className="font-mono-tabular text-[10px] uppercase tracking-[0.18em] opacity-65">
              Commit
            </span>
            <input
              type="range"
              min={GHOSTCODE_CONFIG.timelineRange.minYear}
              max={GHOSTCODE_CONFIG.timelineRange.maxYear}
              step={1}
              value={timelineYear}
              onChange={(ev) => onChangeTimelineYear(Number(ev.target.value))}
              aria-label="Commit time-lapse year"
              className="h-1 w-20 cursor-pointer accent-[#d9a45b]"
            />
            <span className="w-9 font-mono-tabular text-[11px] text-[#d9a45b]">
              {timelineYear}
            </span>
          </label>

          <button
            type="button"
            onClick={onToggleCollapse}
            className="ml-0.5 border-l border-current/15 pl-2.5 pr-1 font-mono-tabular text-[10px] uppercase tracking-[0.18em] opacity-55 hover:opacity-100"
            title="Hide controls (H)"
            aria-expanded="true"
          >
            Hide
          </button>
        </div>
      )}
    </div>
  );
}
