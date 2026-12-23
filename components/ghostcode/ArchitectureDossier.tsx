"use client";

import { useEffect, useState } from "react";

import { GHOSTCODE_CONFIG, type BuildingConfig } from "@/config/ghostcode.config";

interface ArchitectureDossierProps {
  building: BuildingConfig | null;
  initialTab?: "overview" | "demo-scan";
  onClose: () => void;
  onFlyToBuilding: (buildingId: string) => void;
  onTriggerScanPulse: () => void;
}

function useCountUp(target: number, durationMs: number, active: boolean): number {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(target * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs, active]);

  return value;
}

export function ArchitectureDossier({
  building,
  initialTab = "overview",
  onClose,
  onFlyToBuilding,
  onTriggerScanPulse,
}: ArchitectureDossierProps) {
  const [tab, setTab] = useState<"overview" | "demo-scan">(initialTab);
  const [flipped, setFlipped] = useState(false);
  const [comparePct, setComparePct] = useState(54);

  // Demo upload scan state (explicitly labeled as demo simulation)
  const [scanRunning, setScanRunning] = useState(false);
  const [completedStepIdx, setCompletedStepIdx] = useState(-1);
  const [streamChars, setStreamChars] = useState(0);

  useEffect(() => {
    setTab(initialTab);
    setFlipped(false);
    setComparePct(54);
  }, [building?.id, initialTab]);

  useEffect(() => {
    if (!building) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [building, onClose]);

  useEffect(() => {
    if (!scanRunning) return;
    setCompletedStepIdx(0);
    setStreamChars(0);

    const timers: number[] = [];
    GHOSTCODE_CONFIG.demoScanSteps.forEach((_, idx) => {
      timers.push(
        window.setTimeout(() => {
          setCompletedStepIdx(idx);
        }, (idx + 1) * 520),
      );
    });

    const streamStart = window.setTimeout(() => {
      const total = GHOSTCODE_CONFIG.demoStreamTranscript.length;
      let cursor = 0;
      const interval = window.setInterval(() => {
        cursor += 6;
        if (cursor >= total) {
          setStreamChars(total);
          setScanRunning(false);
          window.clearInterval(interval);
        } else {
          setStreamChars(cursor);
        }
      }, 24);
      timers.push(interval as unknown as number);
    }, 1850);
    timers.push(streamStart);

    return () => {
      for (const id of timers) {
        window.clearTimeout(id);
        window.clearInterval(id);
      }
    };
  }, [scanRunning]);

  const active = Boolean(building);
  const animHealth = useCountUp(building?.healthScore ?? 0, 900, active);
  const animRps = useCountUp(building?.metrics.requestsPerSec ?? 0, 1050, active);
  const animLoc = useCountUp(building?.metrics.linesOfCode ?? 0, 1100, active);
  const animCoverage = useCountUp(building?.metrics.coveragePct ?? 0, 950, active);

  if (!building) return null;

  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference * (1 - animHealth / 100);
  const scoreColor =
    building.status === "active"
      ? "#d9a45b"
      : building.status === "degraded"
        ? "#e89248"
        : "#e14b63";

  const handleSpotlightMove = (ev: React.MouseEvent<HTMLDivElement>) => {
    const rect = ev.currentTarget.getBoundingClientRect();
    ev.currentTarget.style.setProperty("--spot-x", `${ev.clientX - rect.left}px`);
    ev.currentTarget.style.setProperty("--spot-y", `${ev.clientY - rect.top}px`);
  };

  const handleStartDemoScan = () => {
    onTriggerScanPulse();
    setScanRunning(true);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#07090e]/92 p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dossier-title"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden border border-[#f4efe6]/18 bg-[#0c1018] text-[#f4efe6] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#f4efe6]/12 px-6 py-4">
          <div>
            <p className="font-mono-tabular text-[10px] uppercase tracking-[0.24em] text-[#d9a45b]">
              {building.code} · {building.districtName} · Commit {building.commitYear}
            </p>
            <h2 id="dossier-title" className="mt-1 font-display text-3xl font-normal sm:text-4xl">
              {building.name}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab("overview")}
              className={`border px-3 py-1.5 font-mono-tabular text-[11px] uppercase tracking-[0.18em] transition-colors ${
                tab === "overview"
                  ? "border-[#d9a45b] bg-[#d9a45b]/15 text-[#d9a45b]"
                  : "border-[#f4efe6]/15 text-[#f4efe6]/65 hover:text-[#f4efe6]"
              }`}
            >
              Architecture
            </button>
            <button
              type="button"
              onClick={() => setTab("demo-scan")}
              className={`border px-3 py-1.5 font-mono-tabular text-[11px] uppercase tracking-[0.18em] transition-colors ${
                tab === "demo-scan"
                  ? "border-[#38d9f5] bg-[#38d9f5]/15 text-[#38d9f5]"
                  : "border-[#f4efe6]/15 text-[#f4efe6]/65 hover:text-[#f4efe6]"
              }`}
            >
              Repo Scan (Demo)
            </button>
            <button
              type="button"
              onClick={onClose}
              className="ml-2 border border-[#f4efe6]/20 px-3 py-1.5 font-mono-tabular text-[11px] uppercase tracking-[0.18em] text-[#f4efe6]/75 hover:border-[#f4efe6]/50 hover:text-[#f4efe6]"
              aria-label="Close dossier"
            >
              Close
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-6">
          {tab === "overview" ? (
            <div className="space-y-6">
              {/* Top Row: Score Ring + Count-Up Telemetry + 3D Product Flip Spec Card */}
              <div className="grid gap-5 md:grid-cols-12">
                {/* Health Score Ring + Count-Up Metrics */}
                <div
                  onMouseMove={handleSpotlightMove}
                  className="gc-spotlight-card flex flex-col justify-between border border-[#f4efe6]/12 bg-[#101521] p-5 md:col-span-7"
                >
                  <div className="flex items-center gap-5">
                    <div className="relative h-24 w-24 shrink-0">
                      <svg viewBox="0 0 96 96" className="h-full w-full -rotate-90">
                        <circle
                          cx="48"
                          cy="48"
                          r={radius}
                          fill="none"
                          stroke="rgba(244,239,230,0.12)"
                          strokeWidth="5"
                        />
                        <circle
                          cx="48"
                          cy="48"
                          r={radius}
                          fill="none"
                          stroke={scoreColor}
                          strokeWidth="5"
                          strokeDasharray={circumference}
                          strokeDashoffset={strokeOffset}
                          strokeLinecap="butt"
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="font-mono-tabular text-2xl font-medium">
                          {animHealth}
                        </span>
                        <span className="font-mono-tabular text-[9px] uppercase tracking-[0.18em] text-[#f4efe6]/55">
                          Health
                        </span>
                      </div>
                    </div>

                    <div>
                      <p className="text-sm leading-relaxed text-[#f4efe6]/82">
                        {building.summary}
                      </p>
                      <p className="mt-2 font-mono-tabular text-[10px] uppercase tracking-[0.2em] text-[#f4efe6]/50">
                        Status: {building.status} · Archetype: {building.archetype}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 grid grid-cols-3 gap-3 border-t border-[#f4efe6]/10 pt-4">
                    <div>
                      <p className="font-mono-tabular text-[10px] uppercase tracking-[0.18em] text-[#f4efe6]/50">
                        Throughput
                      </p>
                      <p className="mt-1 font-mono-tabular text-lg text-[#f4efe6]">
                        {animRps.toLocaleString()}/s
                      </p>
                    </div>
                    <div>
                      <p className="font-mono-tabular text-[10px] uppercase tracking-[0.18em] text-[#f4efe6]/50">
                        Codebase
                      </p>
                      <p className="mt-1 font-mono-tabular text-lg text-[#f4efe6]">
                        {animLoc.toLocaleString()} LOC
                      </p>
                    </div>
                    <div>
                      <p className="font-mono-tabular text-[10px] uppercase tracking-[0.18em] text-[#f4efe6]/50">
                        Coverage
                      </p>
                      <p className="mt-1 font-mono-tabular text-lg text-[#f4efe6]">
                        {animCoverage}%
                      </p>
                    </div>
                  </div>
                </div>

                {/* 3D Product Flip Architectural Card */}
                <div className="gc-flip-scene h-56 md:col-span-5">
                  <div className="gc-flip-inner" data-flipped={flipped ? "true" : "false"}>
                    {/* Front Face */}
                    <div
                      onMouseMove={handleSpotlightMove}
                      className="gc-flip-face gc-spotlight-card absolute inset-0 flex flex-col justify-between border border-[#d9a45b]/35 bg-[#121723] p-5"
                    >
                      <div>
                        <p className="font-mono-tabular text-[10px] uppercase tracking-[0.22em] text-[#d9a45b]">
                          Architectural Notes
                        </p>
                        <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#f4efe6]/80">
                          {building.architectureNotes.map((note) => (
                            <li key={note}>· {note}</li>
                          ))}
                        </ul>
                      </div>
                      <button
                        type="button"
                        onClick={() => setFlipped(true)}
                        className="self-start border border-[#f4efe6]/20 px-3 py-1.5 font-mono-tabular text-[10px] uppercase tracking-[0.2em] text-[#f4efe6]/80 hover:border-[#d9a45b] hover:text-[#d9a45b]"
                      >
                        Flip 3D Spec Sheet →
                      </button>
                    </div>

                    {/* Back Face */}
                    <div className="gc-flip-face gc-flip-back absolute inset-0 flex flex-col justify-between border border-[#38d9f5]/40 bg-[#0d1624] p-5">
                      <div>
                        <p className="font-mono-tabular text-[10px] uppercase tracking-[0.22em] text-[#38d9f5]">
                          Downstream Conduits
                        </p>
                        {building.dependencies.length > 0 ? (
                          <div className="mt-3 flex flex-col gap-2">
                            {building.dependencies.map((depId) => {
                              const dep = GHOSTCODE_CONFIG.buildings.find((b) => b.id === depId);
                              if (!dep) return null;
                              return (
                                <button
                                  key={depId}
                                  type="button"
                                  onClick={() => {
                                    onFlyToBuilding(depId);
                                    onClose();
                                  }}
                                  className="flex items-center justify-between border border-[#f4efe6]/15 px-3 py-1.5 text-left font-mono-tabular text-xs hover:border-[#38d9f5] hover:text-[#38d9f5]"
                                >
                                  <span>{dep.name}</span>
                                  <span className="opacity-60">Fly →</span>
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="mt-3 text-xs text-[#f4efe6]/65">
                            Terminal synthesis node with zero downstream coupling.
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setFlipped(false)}
                        className="self-start border border-[#f4efe6]/20 px-3 py-1.5 font-mono-tabular text-[10px] uppercase tracking-[0.2em] text-[#f4efe6]/80 hover:border-[#38d9f5] hover:text-[#38d9f5]"
                      >
                        ← Flip Front
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Before / After Clip-Path Architecture Comparison Slider */}
              <div className="border border-[#f4efe6]/12 bg-[#101521] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono-tabular text-[10px] uppercase tracking-[0.22em] text-[#f4efe6]/60">
                    Before / After Refactor Comparison
                  </p>
                  <span className="font-mono-tabular text-[11px] text-[#d9a45b]">
                    {comparePct}% Split · Drag Slider
                  </span>
                </div>

                {/* Visual Clip-Path Architecture State Stage */}
                <div className="relative mt-4 h-36 overflow-hidden border border-[#f4efe6]/12 bg-[#090d14]">
                  {/* After Visual Blueprint Layer (Full Base) */}
                  <div className="absolute inset-0 flex flex-col justify-between bg-[#0b1924] p-5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono-tabular text-[10px] uppercase tracking-[0.22em] text-[#38d9f5]">
                        AFTER · {building.beforeAfter.afterLabel}
                      </span>
                      <span className="font-mono-tabular text-xs text-[#38d9f5]">
                        {building.beforeAfter.afterLatencyMs}ms p99
                      </span>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center gap-3">
                        <span className="w-16 font-mono-tabular text-[10px] uppercase text-[#f4efe6]/55">
                          Latency
                        </span>
                        <div className="h-2 flex-1 bg-[#f4efe6]/10">
                          <div
                            className="h-full bg-[#38d9f5]"
                            style={{
                              width: `${Math.max(8, Math.min(100, (building.beforeAfter.afterLatencyMs / Math.max(building.beforeAfter.beforeLatencyMs, 1)) * 100))}%`,
                            }}
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="w-16 font-mono-tabular text-[10px] uppercase text-[#f4efe6]/55">
                          Coupling
                        </span>
                        <div className="h-2 flex-1 bg-[#f4efe6]/10">
                          <div
                            className="h-full bg-[#d9a45b]"
                            style={{ width: `${building.beforeAfter.afterCoupling}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <p className="font-mono-tabular text-[11px] text-[#38d9f5]/90">
                      Coupling reduced to {building.beforeAfter.afterCoupling}% · Clean isolated boundary
                    </p>
                  </div>

                  {/* Before Visual Blueprint Layer (Clipped by Slider) */}
                  <div
                    className="absolute inset-0 flex flex-col justify-between bg-[#1f0f17] p-5"
                    style={{ clipPath: `inset(0 ${100 - comparePct}% 0 0)` }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono-tabular text-[10px] uppercase tracking-[0.22em] text-[#e14b63]">
                        BEFORE · {building.beforeAfter.beforeLabel}
                      </span>
                      <span className="font-mono-tabular text-xs text-[#e14b63]">
                        {building.beforeAfter.beforeLatencyMs}ms p99
                      </span>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center gap-3">
                        <span className="w-16 font-mono-tabular text-[10px] uppercase text-[#f4efe6]/55">
                          Latency
                        </span>
                        <div className="h-2 flex-1 bg-[#f4efe6]/10">
                          <div className="h-full w-full bg-[#e14b63]" />
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="w-16 font-mono-tabular text-[10px] uppercase text-[#f4efe6]/55">
                          Coupling
                        </span>
                        <div className="h-2 flex-1 bg-[#f4efe6]/10">
                          <div
                            className="h-full bg-[#e14b63]/80"
                            style={{ width: `${building.beforeAfter.beforeCoupling}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <p className="font-mono-tabular text-[11px] text-[#e14b63]/90">
                      High coupling at {building.beforeAfter.beforeCoupling}% · Cascading bottleneck
                    </p>
                  </div>

                  {/* Divider Hairline & Handle */}
                  <div
                    className="pointer-events-none absolute inset-y-0 w-[2px] bg-[#f4efe6]"
                    style={{ left: `${comparePct}%` }}
                  />
                </div>

                <label className="mt-3 block">
                  <span className="sr-only">Before and after comparison position</span>
                  <input
                    type="range"
                    min={8}
                    max={92}
                    value={comparePct}
                    onChange={(ev) => setComparePct(Number(ev.target.value))}
                    className="h-1 w-full cursor-pointer accent-[#d9a45b]"
                  />
                </label>

                <div className="mt-3 grid gap-3 border-t border-[#f4efe6]/10 pt-3 text-xs leading-relaxed sm:grid-cols-2">
                  <div>
                    <p className="font-mono-tabular text-[10px] uppercase tracking-[0.18em] text-[#e14b63]">
                      {building.beforeAfter.beforeLabel}
                    </p>
                    <p className="mt-1 text-[#f4efe6]/75">{building.beforeAfter.beforeSummary}</p>
                  </div>
                  <div>
                    <p className="font-mono-tabular text-[10px] uppercase tracking-[0.18em] text-[#38d9f5]">
                      {building.beforeAfter.afterLabel}
                    </p>
                    <p className="mt-1 text-[#f4efe6]/75">{building.beforeAfter.afterSummary}</p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Demo Repo Scan Tab (clearly labeled as demo simulation) */
            <div className="space-y-5">
              <div className="relative overflow-hidden border border-[#38d9f5]/30 bg-[#0a111c] p-5">
                {scanRunning ? (
                  <div
                    className="gc-scan-beam pointer-events-none absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-transparent via-[#38d9f5]/25 to-transparent"
                    aria-hidden="true"
                  />
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-mono-tabular text-[10px] uppercase tracking-[0.22em] text-[#38d9f5]">
                      Demo Simulation · Sample Repository Telemetry
                    </p>
                    <h3 className="mt-1 font-display text-2xl">
                      Static Graph & Dead-Code Sweep
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={handleStartDemoScan}
                    disabled={scanRunning}
                    className="border border-[#38d9f5] bg-[#38d9f5]/15 px-4 py-2 font-mono-tabular text-xs uppercase tracking-[0.2em] text-[#38d9f5] transition-colors hover:bg-[#38d9f5]/25 disabled:opacity-50"
                  >
                    {scanRunning ? "Scanning City..." : "Run Demo Scan"}
                  </button>
                </div>

                {/* Staggered Step Trace & Chips */}
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {GHOSTCODE_CONFIG.demoScanSteps.map((step, idx) => {
                    const done = completedStepIdx >= idx;
                    const activeStep = scanRunning && completedStepIdx === idx;
                    return (
                      <div
                        key={step.id}
                        className={`border p-3.5 transition-colors duration-300 ${
                          done
                            ? "border-[#38d9f5]/45 bg-[#101d2e]"
                            : "border-[#f4efe6]/10 bg-[#0d121c] opacity-65"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-tabular text-xs uppercase tracking-[0.14em] text-[#f4efe6]">
                            0{idx + 1} · {step.label}
                          </span>
                          <span
                            className={`font-mono-tabular text-[10px] uppercase tracking-[0.14em] ${
                              done ? "text-[#38d9f5]" : "text-[#f4efe6]/45"
                            }`}
                          >
                            {activeStep ? "Tracing" : done ? step.chip : "Queued"}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#f4efe6]/70">
                          {step.detail}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {/* Streaming Text Readout */}
                <div className="mt-5 border-t border-[#f4efe6]/10 pt-4">
                  <p className="font-mono-tabular text-[10px] uppercase tracking-[0.2em] text-[#f4efe6]/50">
                    Diagnostic Readout (Sample Data)
                  </p>
                  <p className="mt-2 min-h-[4.5rem] font-mono-tabular text-xs leading-relaxed text-[#f4efe6]/85">
                    {streamChars > 0
                      ? GHOSTCODE_CONFIG.demoStreamTranscript.slice(0, streamChars)
                      : "Click Run Demo Scan to trigger a live 3D city scan pulse and trace sample module telemetry."}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
