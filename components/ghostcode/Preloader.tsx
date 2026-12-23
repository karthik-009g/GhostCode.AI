"use client";

import { useEffect, useState } from "react";

import { GHOSTCODE_CONFIG } from "@/config/ghostcode.config";

interface PreloaderProps {
  ready: boolean;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onEnter: () => void;
}

export function Preloader({
  ready,
  soundEnabled,
  onToggleSound,
  onEnter,
}: PreloaderProps) {
  const [percent, setPercent] = useState(0);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const minDuration = 1200;

    const step = (now: number) => {
      const elapsed = now - start;
      const cap = ready ? 100 : 88;
      const target = Math.min(cap, Math.round((elapsed / minDuration) * 100));
      setPercent((prev) => (target > prev ? target : prev));

      if (target < 100 || !ready) {
        raf = requestAnimationFrame(step);
      } else {
        setPercent(100);
      }
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [ready]);

  const isLoaded = ready && percent >= 100;
  const phases = GHOSTCODE_CONFIG.brand.preloaderPhases;
  const phaseLabel =
    percent < 36 ? phases[0] : percent < 82 ? phases[1] : phases[2];

  const handleEnter = () => {
    if (!isLoaded || leaving) return;
    setLeaving(true);
    window.setTimeout(() => {
      onEnter();
    }, 950);
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#080a0f] px-6 text-[#f4efe6] ${
        leaving ? "gc-preloader-dissolve pointer-events-none" : ""
      }`}
      role="region"
      aria-label="GhostCode experience entrance"
    >
      <div className="flex max-w-xl flex-col items-center text-center">
        <p className="font-mono-tabular text-[11px] uppercase tracking-[0.28em] text-[#f4efe6]/55">
          {GHOSTCODE_CONFIG.brand.edition}
        </p>

        <h1 className="mt-5 font-display text-5xl font-normal tracking-[0.04em] text-[#f4efe6] sm:text-7xl">
          {GHOSTCODE_CONFIG.brand.name}
        </h1>

        <p className="mt-4 max-w-md text-sm leading-relaxed text-[#f4efe6]/70">
          {GHOSTCODE_CONFIG.brand.tagline}
        </p>

        {/* Corner-reveal frame that seamlessly becomes the Enter button */}
        <div className="mt-10 flex flex-col items-center">
          <button
            type="button"
            disabled={!isLoaded}
            onClick={handleEnter}
            data-full={isLoaded ? "true" : "false"}
            style={{ "--gc-load": percent } as React.CSSProperties}
            className={`gc-preloader-frame relative flex h-12 min-w-[176px] items-center justify-center px-8 transition-colors duration-300 ${
              isLoaded
                ? "cursor-pointer text-[#f4efe6] hover:bg-[#f4efe6]/10"
                : "cursor-default text-[#f4efe6]/75"
            }`}
          >
            {isLoaded ? (
              <span className="font-mono-tabular text-xs uppercase tracking-[0.26em]">
                Enter
              </span>
            ) : (
              <span className="flex items-center gap-3 font-mono-tabular text-xs uppercase tracking-[0.2em]">
                <span>{String(percent).padStart(3, "0")}</span>
                <span className="text-[#f4efe6]/35">·</span>
                <span className="text-[#f4efe6]/60">{phaseLabel}</span>
              </span>
            )}
          </button>

          {/* Subtle audio toggle right underneath, matching editorial minimal rhythm */}
          <button
            type="button"
            onClick={onToggleSound}
            className="mt-6 flex items-center gap-2.5 px-2 py-1 font-mono-tabular text-[11px] uppercase tracking-[0.22em] text-[#f4efe6]/60 transition-colors hover:text-[#f4efe6]"
            aria-pressed={soundEnabled}
          >
            <span>Sound</span>
            <span className="inline-flex h-3 items-center gap-[2px]" aria-hidden="true">
              {[0, 1, 2, 3].map((idx) => (
                <span
                  key={idx}
                  style={{ animationDelay: `${idx * 140}ms` }}
                  className={`block w-[2px] bg-[#d9a45b] ${
                    soundEnabled ? "gc-sound-bar h-3" : "h-[3px] opacity-40"
                  }`}
                />
              ))}
            </span>
            <span className="text-[#f4efe6]/85">[{soundEnabled ? "on" : "off"}]</span>
          </button>
        </div>
      </div>

      <p className="pointer-events-none absolute bottom-7 px-6 text-center font-mono-tabular text-[10px] uppercase tracking-[0.22em] text-[#f4efe6]/40">
        {GHOSTCODE_CONFIG.brand.preloaderHint}
      </p>
    </div>
  );
}
