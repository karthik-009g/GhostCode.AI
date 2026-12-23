"use client";

import { useEffect, useState } from "react";

import {
  GHOSTCODE_CONFIG,
  type BrandOverrides,
  type BrandPreset,
} from "@/config/ghostcode.config";

interface BrandStudioDrawerProps {
  open: boolean;
  brand: BrandOverrides;
  dayMode: boolean;
  rainEnabled: boolean;
  autoTour: boolean;
  pitchMode: boolean;
  customGlbNames: Record<string, string>;
  onClose: () => void;
  onUpdateBrand: (next: BrandOverrides) => void;
  onApplyPreset: (preset: BrandPreset) => void;
  onToggleDayMode: () => void;
  onToggleRain: () => void;
  onToggleAutoTour: () => void;
  onTogglePitchMode: () => void;
  onUploadGlb: (buildingId: string, file: File) => void;
  onResetGlb: (buildingId: string) => void;
  onFlyToBuilding: (buildingId: string) => void;
}

const LUXURY_SWATCHES = [
  { label: "Champagne Bronze", hex: "#d9a45b" },
  { label: "Imperial Gold", hex: "#e3b868" },
  { label: "Electric Cyan", hex: "#4cc9f0" },
  { label: "Sovereign Cobalt", hex: "#6ea8fe" },
  { label: "Emerald Reserve", hex: "#3ec995" },
  { label: "Crimson Atelier", hex: "#e14b63" },
];

export function BrandStudioDrawer({
  open,
  brand,
  dayMode,
  rainEnabled,
  autoTour,
  pitchMode,
  customGlbNames,
  onClose,
  onUpdateBrand,
  onApplyPreset,
  onToggleDayMode,
  onToggleRain,
  onToggleAutoTour,
  onTogglePitchMode,
  onUploadGlb,
  onResetGlb,
  onFlyToBuilding,
}: BrandStudioDrawerProps) {
  const [copied, setCopied] = useState(false);
  const [targetBuildingId, setTargetBuildingId] = useState<string>(
    GHOSTCODE_CONFIG.buildings[6]?.id ?? GHOSTCODE_CONFIG.buildings[0]!.id,
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleCopyConfig = async () => {
    const snippet = JSON.stringify(
      {
        brand: {
          name: brand.name,
          edition: brand.edition,
          tagline: brand.tagline,
          defaultAccentHex: brand.accentHex,
        },
        atmosphere: {
          dayMode,
          rainEnabled,
        },
      },
      null,
      2,
    );
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#05080f]/70"
      role="dialog"
      aria-modal="true"
      aria-label="Live Brand Studio Customizer"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
    >
      <aside className="flex h-full w-full max-w-md flex-col border-l border-[#f4efe6]/16 bg-[#0a0e17] text-[#f4efe6] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#f4efe6]/12 px-6 py-5">
          <div>
            <p className="font-mono-tabular text-[10px] uppercase tracking-[0.24em] text-[#d9a45b]">
              Business Template Studio
            </p>
            <h2 className="mt-1 font-display text-3xl font-normal">
              Live Brand Customizer
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="border border-[#f4efe6]/20 px-3 py-1.5 font-mono-tabular text-[10px] uppercase tracking-[0.18em] text-[#f4efe6]/75 hover:border-[#f4efe6]/50 hover:text-[#f4efe6]"
          >
            Done
          </button>
        </div>

        {/* Scrollable Controls */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* 1-Click Industry Client Presets */}
          <section>
            <p className="font-mono-tabular text-[10px] uppercase tracking-[0.22em] text-[#f4efe6]/55">
              1-Click Client Presets
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              {GHOSTCODE_CONFIG.presets.map((preset) => {
                const active = brand.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onApplyPreset(preset)}
                    className={`flex flex-col border p-3 text-left transition-colors ${
                      active
                        ? "border-[#d9a45b] bg-[#d9a45b]/14"
                        : "border-[#f4efe6]/14 bg-[#101624] hover:border-[#f4efe6]/35"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[#f4efe6]">
                        {preset.label}
                      </span>
                      <span
                        className="h-2.5 w-2.5 shrink-0"
                        style={{ backgroundColor: preset.accentHex }}
                        aria-hidden="true"
                      />
                    </div>
                    <span className="mt-1 font-mono-tabular text-[9px] uppercase tracking-[0.12em] text-[#f4efe6]/55">
                      {preset.industry}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Live Brand Identity Fields */}
          <section className="space-y-3.5 border-t border-[#f4efe6]/10 pt-5">
            <p className="font-mono-tabular text-[10px] uppercase tracking-[0.22em] text-[#f4efe6]/55">
              Brand Identity (Updates 3D World Live)
            </p>

            <label className="block">
              <span className="font-mono-tabular text-[10px] uppercase tracking-[0.16em] text-[#f4efe6]/65">
                Company / Brand Name
              </span>
              <input
                type="text"
                value={brand.name}
                maxLength={28}
                onChange={(ev) =>
                  onUpdateBrand({ ...brand, presetId: "custom", name: ev.target.value })
                }
                className="mt-1.5 w-full border border-[#f4efe6]/18 bg-[#101624] px-3 py-2 text-sm text-[#f4efe6] focus:border-[#d9a45b] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="font-mono-tabular text-[10px] uppercase tracking-[0.16em] text-[#f4efe6]/65">
                Edition / Subtitle
              </span>
              <input
                type="text"
                value={brand.edition}
                maxLength={48}
                onChange={(ev) =>
                  onUpdateBrand({ ...brand, presetId: "custom", edition: ev.target.value })
                }
                className="mt-1.5 w-full border border-[#f4efe6]/18 bg-[#101624] px-3 py-2 text-xs text-[#f4efe6] focus:border-[#d9a45b] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="font-mono-tabular text-[10px] uppercase tracking-[0.16em] text-[#f4efe6]/65">
                Executive Tagline
              </span>
              <textarea
                rows={2}
                value={brand.tagline}
                maxLength={120}
                onChange={(ev) =>
                  onUpdateBrand({ ...brand, presetId: "custom", tagline: ev.target.value })
                }
                className="mt-1.5 w-full resize-none border border-[#f4efe6]/18 bg-[#101624] px-3 py-2 text-xs leading-relaxed text-[#f4efe6] focus:border-[#d9a45b] focus:outline-none"
              />
            </label>
          </section>

          {/* Accent Color Palette */}
          <section className="border-t border-[#f4efe6]/10 pt-5">
            <div className="flex items-center justify-between">
              <p className="font-mono-tabular text-[10px] uppercase tracking-[0.22em] text-[#f4efe6]/55">
                Architectural Accent
              </p>
              <span className="font-mono-tabular text-[11px] uppercase text-[#f4efe6]/75">
                {brand.accentHex}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {LUXURY_SWATCHES.map((swatch) => {
                const selected = brand.accentHex.toLowerCase() === swatch.hex.toLowerCase();
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    title={swatch.label}
                    aria-label={`Set accent to ${swatch.label}`}
                    onClick={() =>
                      onUpdateBrand({ ...brand, presetId: "custom", accentHex: swatch.hex })
                    }
                    className={`h-8 w-8 border transition-transform ${
                      selected
                        ? "scale-110 border-[#f4efe6]"
                        : "border-[#f4efe6]/20 hover:scale-105"
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                  />
                );
              })}

              <label className="ml-auto flex cursor-pointer items-center gap-2 border border-[#f4efe6]/18 bg-[#101624] px-2.5 py-1.5 font-mono-tabular text-[10px] uppercase tracking-[0.16em] text-[#f4efe6]/75">
                <span>Custom</span>
                <input
                  type="color"
                  value={brand.accentHex}
                  onChange={(ev) =>
                    onUpdateBrand({ ...brand, presetId: "custom", accentHex: ev.target.value })
                  }
                  className="h-4 w-5 cursor-pointer border-0 bg-transparent p-0"
                />
              </label>
            </div>
          </section>

          {/* Presentation & Scene Controls */}
          <section className="space-y-2.5 border-t border-[#f4efe6]/10 pt-5">
            <p className="font-mono-tabular text-[10px] uppercase tracking-[0.22em] text-[#f4efe6]/55">
              Client Presentation Mode
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onToggleAutoTour}
                aria-pressed={autoTour}
                className={`border px-3 py-2.5 font-mono-tabular text-[10px] uppercase tracking-[0.18em] transition-colors ${
                  autoTour
                    ? "border-[#d9a45b] bg-[#d9a45b]/18 text-[#d9a45b]"
                    : "border-[#f4efe6]/16 bg-[#101624] text-[#f4efe6]/80 hover:border-[#f4efe6]/40"
                }`}
              >
                {autoTour ? "Pause Guided Tour" : "Play Guided Tour"}
              </button>

              <button
                type="button"
                onClick={onTogglePitchMode}
                aria-pressed={pitchMode}
                className={`border px-3 py-2.5 font-mono-tabular text-[10px] uppercase tracking-[0.18em] transition-colors ${
                  pitchMode
                    ? "border-[#d9a45b] bg-[#d9a45b]/18 text-[#d9a45b]"
                    : "border-[#f4efe6]/16 bg-[#101624] text-[#f4efe6]/80 hover:border-[#f4efe6]/40"
                }`}
              >
                {pitchMode ? "Pitch Mode: On" : "Clean Pitch Mode"}
              </button>

              <button
                type="button"
                onClick={onToggleDayMode}
                className="border border-[#f4efe6]/16 bg-[#101624] px-3 py-2.5 font-mono-tabular text-[10px] uppercase tracking-[0.18em] text-[#f4efe6]/80 hover:border-[#f4efe6]/40"
              >
                Lighting: {dayMode ? "Daylight" : "Twilight"}
              </button>

              <button
                type="button"
                onClick={onToggleRain}
                className="border border-[#f4efe6]/16 bg-[#101624] px-3 py-2.5 font-mono-tabular text-[10px] uppercase tracking-[0.18em] text-[#f4efe6]/80 hover:border-[#f4efe6]/40"
              >
                Atmosphere: {rainEnabled ? "Rain" : "Clear"}
              </button>
            </div>
          </section>

          {/* Live Custom 3D Asset (.glb) Swap-In */}
          <section className="space-y-3 border-t border-[#f4efe6]/10 pt-5">
            <div className="flex items-center justify-between">
              <p className="font-mono-tabular text-[10px] uppercase tracking-[0.22em] text-[#f4efe6]/55">
                Custom 3D Model (.glb) Swap-In
              </p>
              <button
                type="button"
                onClick={() => {
                  onFlyToBuilding(targetBuildingId);
                  onClose();
                }}
                className="font-mono-tabular text-[9px] uppercase tracking-[0.16em] text-[#d9a45b] hover:underline"
              >
                Fly To Tower
              </button>
            </div>

            <label className="block">
              <span className="font-mono-tabular text-[10px] uppercase tracking-[0.16em] text-[#f4efe6]/65">
                Target Landmark
              </span>
              <select
                value={targetBuildingId}
                onChange={(ev) => setTargetBuildingId(ev.target.value)}
                className="mt-1.5 w-full border border-[#f4efe6]/18 bg-[#101624] px-3 py-2 text-xs text-[#f4efe6] focus:border-[#d9a45b] focus:outline-none"
              >
                {GHOSTCODE_CONFIG.buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code}){customGlbNames[b.id] ? " — Custom GLB" : ""}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex items-center gap-2">
              <label className="flex flex-1 cursor-pointer items-center justify-center border border-dashed border-[#d9a45b]/55 bg-[#101624] px-3 py-2.5 text-center font-mono-tabular text-[10px] uppercase tracking-[0.18em] text-[#f4efe6]/85 transition-colors hover:border-[#d9a45b] hover:text-[#f4efe6]">
                <span>
                  {customGlbNames[targetBuildingId]
                    ? `Replace: ${customGlbNames[targetBuildingId]}`
                    : "Upload .GLB Architectural Model"}
                </span>
                <input
                  type="file"
                  accept=".glb,.gltf"
                  className="sr-only"
                  onChange={(ev) => {
                    const file = ev.target.files?.[0];
                    if (file) {
                      onUploadGlb(targetBuildingId, file);
                      ev.target.value = "";
                    }
                  }}
                />
              </label>

              {customGlbNames[targetBuildingId] ? (
                <button
                  type="button"
                  onClick={() => onResetGlb(targetBuildingId)}
                  className="border border-[#f4efe6]/20 bg-[#101624] px-3 py-2.5 font-mono-tabular text-[10px] uppercase tracking-[0.16em] text-[#f4efe6]/75 hover:border-[#e14b63] hover:text-[#e14b63]"
                >
                  Reset
                </button>
              ) : null}
            </div>
            <p className="text-[11px] leading-relaxed text-[#f4efe6]/50">
              Drop any PBR .glb skyscraper or product sculpture to replace this tower live—auto-scaled and grounded to the plaza footprint.
            </p>
          </section>
        </div>

        {/* Footer Export Action */}
        <div className="border-t border-[#f4efe6]/12 bg-[#080b12] px-6 py-4">
          <button
            type="button"
            onClick={() => void handleCopyConfig()}
            className="w-full border border-[#d9a45b] bg-[#d9a45b]/18 py-2.5 font-mono-tabular text-xs uppercase tracking-[0.22em] text-[#f4efe6] transition-colors hover:bg-[#d9a45b]/28"
          >
            {copied ? "Copied Rebrand Config JSON" : "Copy Rebrand Config JSON"}
          </button>
          <p className="mt-2 text-center font-mono-tabular text-[9px] uppercase tracking-[0.16em] text-[#f4efe6]/45">
            All copy, districts & camera angles live in config/ghostcode.config.ts
          </p>
        </div>
      </aside>
    </div>
  );
}
