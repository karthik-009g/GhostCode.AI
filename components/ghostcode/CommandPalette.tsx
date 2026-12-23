"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { GHOSTCODE_CONFIG } from "@/config/ghostcode.config";
import { filterCommandItems, type CommandItem } from "@/lib/ghostcode/engineMath";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onFlyToBuilding: (buildingId: string) => void;
  onJumpToChapter: (progress: number) => void;
  onExecuteEffect: (effectId: string) => void;
}

export function CommandPalette({
  open,
  onClose,
  onFlyToBuilding,
  onJumpToChapter,
  onExecuteEffect,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const allItems = useMemo<CommandItem[]>(() => {
    const buildings: CommandItem[] = GHOSTCODE_CONFIG.buildings.map((b) => ({
      id: `building:${b.id}`,
      title: b.name,
      subtitle: `${b.code} · ${b.districtName} · Health ${b.healthScore}`,
      category: "Building",
      keywords: `${b.id} ${b.code} ${b.districtName} ${b.archetype} ${b.status}`,
    }));

    const chapters: CommandItem[] = GHOSTCODE_CONFIG.chapters.map((c) => ({
      id: `chapter:${c.start + 0.015}`,
      title: c.title.replace("\n", " "),
      subtitle: `${c.roman} · ${c.label}`,
      category: "Chapter",
      keywords: `${c.id} ${c.label} ${c.subtitle}`,
    }));

    const effects: CommandItem[] = [
      {
        id: "effect:xray",
        title: "Toggle X-Ray Walls",
        subtitle: "Reveal internal glowing compute cores through Fresnel glass",
        category: "Effect",
        keywords: "xray wireframe interior core fresnel",
      },
      {
        id: "effect:day",
        title: "Switch Day / Night Atmosphere",
        subtitle: "Transition sky, fog density, and PBR architectural lighting",
        category: "Effect",
        keywords: "day night light atmosphere mood",
      },
      {
        id: "effect:pulse",
        title: "Trigger City Scan Pulse",
        subtitle: "Emit a diagnostic radar shockwave across every district",
        category: "Effect",
        keywords: "scan pulse radar wave sweep",
      },
      {
        id: "effect:rain",
        title: "Toggle Urban Rain",
        subtitle: "Enable or pause falling rain streaks over the wet boulevard",
        category: "Effect",
        keywords: "rain weather wet reflections",
      },
      {
        id: "effect:demo-scan",
        title: "Open Demo Repo Scan",
        subtitle: "Launch simulated static graph & dead-code diagnostic trace",
        category: "Effect",
        keywords: "upload scan demo trace dead code audit",
      },
    ];

    return [...buildings, ...chapters, ...effects];
  }, []);

  const filtered = useMemo(() => filterCommandItems(query, allItems), [query, allItems]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveIndex(0);
    const id = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const triggerItem = (item: CommandItem) => {
    const [kind, payload] = item.id.split(":");
    if (kind === "building" && payload) {
      onFlyToBuilding(payload);
    } else if (kind === "chapter" && payload) {
      onJumpToChapter(Number(payload));
    } else if (kind === "effect" && payload) {
      onExecuteEffect(payload);
    }
    onClose();
  };

  const handleKeyDown = (ev: React.KeyboardEvent) => {
    if (ev.key === "Escape") {
      ev.preventDefault();
      onClose();
    } else if (ev.key === "ArrowDown") {
      ev.preventDefault();
      setActiveIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      setActiveIndex((prev) =>
        filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0,
      );
    } else if (ev.key === "Enter") {
      ev.preventDefault();
      const target = filtered[activeIndex];
      if (target) triggerItem(target);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#06080d]/84 px-4 pt-20 sm:pt-28"
      role="dialog"
      aria-modal="true"
      aria-label="Search towers, chapters, and effects"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
      onKeyDown={handleKeyDown}
    >
      <div className="w-full max-w-xl overflow-hidden border border-[#f4efe6]/20 bg-[#0b0f17] text-[#f4efe6] shadow-2xl">
        <div className="flex items-center border-b border-[#f4efe6]/12 px-4 py-3.5">
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(ev) => setQuery(ev.target.value)}
            placeholder="Fly to tower, chapter, or effect (e.g. Auth, Ghost, X-Ray)..."
            className="w-full bg-transparent text-sm text-[#f4efe6] placeholder-[#f4efe6]/40 focus:outline-none"
            aria-label="Search command palette"
          />
          <button
            type="button"
            onClick={onClose}
            className="ml-3 border border-[#f4efe6]/18 px-2 py-1 font-mono-tabular text-[10px] uppercase tracking-[0.16em] text-[#f4efe6]/60 hover:text-[#f4efe6]"
          >
            Esc
          </button>
        </div>

        <ul className="max-h-[360px] overflow-y-auto py-2" role="listbox">
          {filtered.length === 0 ? (
            <li className="px-4 py-8 text-center font-mono-tabular text-xs text-[#f4efe6]/45">
              No matching tower, chapter, or command.
            </li>
          ) : (
            filtered.map((item, idx) => {
              const selected = idx === activeIndex;
              return (
                <li key={item.id} role="option" aria-selected={selected}>
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => triggerItem(item)}
                    className={`flex w-full items-center justify-between px-4 py-2.5 text-left transition-colors ${
                      selected ? "bg-[#d9a45b]/16 text-[#f4efe6]" : "text-[#f4efe6]/80"
                    }`}
                  >
                    <div>
                      <p className="text-sm font-medium">{item.title}</p>
                      <p className="mt-0.5 font-mono-tabular text-[11px] text-[#f4efe6]/52">
                        {item.subtitle}
                      </p>
                    </div>
                    <span className="ml-4 font-mono-tabular text-[10px] uppercase tracking-[0.18em] text-[#d9a45b]">
                      {item.category}
                    </span>
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
}
