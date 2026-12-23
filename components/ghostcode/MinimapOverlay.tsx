"use client";

import { GHOSTCODE_CONFIG } from "@/config/ghostcode.config";
import { worldToMinimap } from "@/lib/ghostcode/engineMath";

interface MinimapOverlayProps {
  open: boolean;
  dayMode: boolean;
  cameraPos: { x: number; z: number; heading: number };
  selectedBuildingId: string | null;
  timelineYear: number;
  onSelectBuilding: (buildingId: string) => void;
  onClose: () => void;
}

const MAP_W = 196;
const MAP_H = 264;

export function MinimapOverlay({
  open,
  dayMode,
  cameraPos,
  selectedBuildingId,
  timelineYear,
  onSelectBuilding,
  onClose,
}: MinimapOverlayProps) {
  if (!open) return null;

  const camPt = worldToMinimap(
    cameraPos.x,
    cameraPos.z,
    GHOSTCODE_CONFIG.worldBounds,
    MAP_W,
    MAP_H,
  );
  const portalPt = worldToMinimap(
    0,
    GHOSTCODE_CONFIG.portalZ,
    GHOSTCODE_CONFIG.worldBounds,
    MAP_W,
    MAP_H,
  );
  const headingDeg = (cameraPos.heading * 180) / Math.PI;

  const panelClass = dayMode
    ? "border-[#14171f]/20 bg-[#f4efe6]/94 text-[#14171f]"
    : "border-[#f4efe6]/18 bg-[#0a0d14]/92 text-[#f4efe6]";

  return (
    <aside
      className={`pointer-events-auto fixed bottom-20 right-4 z-30 w-[224px] border p-3.5 shadow-xl sm:bottom-20 sm:right-8 ${panelClass}`}
      aria-label="Interactive city minimap"
    >
      <div className="flex items-center justify-between">
        <p className="font-mono-tabular text-[10px] uppercase tracking-[0.2em] opacity-70">
          City Radar · Jump
        </p>
        <button
          type="button"
          onClick={onClose}
          className="font-mono-tabular text-[10px] uppercase tracking-[0.16em] opacity-55 hover:opacity-100"
          aria-label="Close minimap"
        >
          Close
        </button>
      </div>

      <div className="mt-2.5 border border-current/12 bg-[#070a10] p-1">
        <svg
          viewBox={`0 0 ${MAP_W} ${MAP_H}`}
          className="block h-[240px] w-full"
          role="img"
          aria-label="Top-down architectural map of GhostCode districts"
        >
          {/* Central Avenue Corridor */}
          <line
            x1={MAP_W / 2}
            y1={8}
            x2={MAP_W / 2}
            y2={MAP_H - 8}
            stroke="rgba(244,239,230,0.16)"
            strokeDasharray="3 4"
            strokeWidth="1"
          />

          {/* District Portal Gate Line */}
          <line
            x1={26}
            y1={portalPt.my}
            x2={MAP_W - 26}
            y2={portalPt.my}
            stroke="rgba(56,217,245,0.45)"
            strokeWidth="1.2"
          />
          <text
            x={MAP_W - 28}
            y={portalPt.my - 4}
            textAnchor="end"
            fill="rgba(56,217,245,0.72)"
            fontSize="7"
            fontFamily="monospace"
          >
            PORTAL
          </text>

          {/* Dependency Links */}
          {GHOSTCODE_CONFIG.buildings.map((from) =>
            from.dependencies.map((depId) => {
              const to = GHOSTCODE_CONFIG.buildings.find((b) => b.id === depId);
              if (!to) return null;
              const p1 = worldToMinimap(
                from.position[0],
                from.position[1],
                GHOSTCODE_CONFIG.worldBounds,
                MAP_W,
                MAP_H,
              );
              const p2 = worldToMinimap(
                to.position[0],
                to.position[1],
                GHOSTCODE_CONFIG.worldBounds,
                MAP_W,
                MAP_H,
              );
              return (
                <line
                  key={`${from.id}-${to.id}`}
                  x1={p1.mx}
                  y1={p1.my}
                  x2={p2.mx}
                  y2={p2.my}
                  stroke={
                    from.status !== "active" || to.status !== "active"
                      ? "rgba(225,75,99,0.35)"
                      : "rgba(90,169,255,0.28)"
                  }
                  strokeWidth="0.9"
                />
              );
            }),
          )}

          {/* Clickable Tower Nodes */}
          {GHOSTCODE_CONFIG.buildings.map((b) => {
            const pt = worldToMinimap(
              b.position[0],
              b.position[1],
              GHOSTCODE_CONFIG.worldBounds,
              MAP_W,
              MAP_H,
            );
            const isBuilt = b.commitYear <= timelineYear;
            const isSelected = selectedBuildingId === b.id;
            return (
              <g
                key={b.id}
                onClick={() => onSelectBuilding(b.id)}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label={`Fly to ${b.name}`}
                onKeyDown={(ev) => {
                  if (ev.key === "Enter" || ev.key === " ") {
                    ev.preventDefault();
                    onSelectBuilding(b.id);
                  }
                }}
              >
                <title>{`${b.name} (${b.districtName} · ${b.commitYear})`}</title>
                <circle
                  cx={pt.mx}
                  cy={pt.my}
                  r={isSelected ? 6.5 : 4.2}
                  fill={isBuilt ? b.accentColor : "rgba(244,239,230,0.16)"}
                  stroke={isSelected ? "#f4efe6" : "rgba(8,10,15,0.9)"}
                  strokeWidth={isSelected ? 1.8 : 1}
                />
              </g>
            );
          })}

          {/* Live Camera Position Chevron */}
          <g transform={`translate(${camPt.mx}, ${camPt.my}) rotate(${-headingDeg + 180})`}>
            <polygon points="0,-6 4.5,5 0,2.5 -4.5,5" fill="#f4efe6" />
          </g>
        </svg>
      </div>

      <p className="mt-2 font-mono-tabular text-[9px] uppercase tracking-[0.16em] opacity-55">
        Click any tower node to fly there
      </p>
    </aside>
  );
}
