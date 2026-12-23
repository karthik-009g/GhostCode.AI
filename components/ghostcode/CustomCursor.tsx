"use client";

import { useEffect, useRef } from "react";

interface CustomCursorProps {
  enabled: boolean;
  label: string | null;
}

export function CustomCursor({ enabled, label }: CustomCursorProps) {
  const ringRef = useRef<HTMLDivElement | null>(null);
  const dotRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    const isFine = window.matchMedia("(pointer: fine)").matches;
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!isFine || prefersReduced) return;

    document.documentElement.classList.add("gc-has-cursor");

    let mx = window.innerWidth * 0.5;
    let my = window.innerHeight * 0.5;
    let rx = mx;
    let ry = my;
    let raf = 0;

    const onMove = (ev: PointerEvent) => {
      mx = ev.clientX;
      my = ev.clientY;
    };

    const tick = () => {
      rx += (mx - rx) * 0.22;
      ry += (my - ry) * 0.22;
      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${rx}px, ${ry}px, 0) translate(-50%, -50%)`;
      }
      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${mx}px, ${my}px, 0) translate(-50%, -50%)`;
      }
      raf = requestAnimationFrame(tick);
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    raf = requestAnimationFrame(tick);

    return () => {
      document.documentElement.classList.remove("gc-has-cursor");
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-50 hidden md:block" aria-hidden="true">
      <div
        ref={ringRef}
        className={`fixed left-0 top-0 flex items-center justify-center rounded-full border transition-[width,height,background-color,border-color] duration-200 ${
          label
            ? "h-12 w-auto min-w-[96px] border-[#d9a45b] bg-[#0a0d14]/88 px-3"
            : "h-6 w-6 border-[#f4efe6]/70 bg-transparent"
        }`}
      >
        {label ? (
          <span className="whitespace-nowrap font-mono-tabular text-[10px] uppercase tracking-[0.18em] text-[#d9a45b]">
            {label}
          </span>
        ) : null}
      </div>
      <div
        ref={dotRef}
        className={`fixed left-0 top-0 h-1.5 w-1.5 rounded-full bg-[#d9a45b] transition-opacity duration-150 ${
          label ? "opacity-0" : "opacity-100"
        }`}
      />
    </div>
  );
}
