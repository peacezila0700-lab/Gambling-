import React, { useState } from 'react';
import { CITY_ZONES } from '../data/worldZones';
import { ZoneId } from '../types/game';
import { CITY_LANDMARKS, CityLandmarkAction, VICTORY_ROUNDABOUT } from '../engine/cityCollisions';
import {
  BTS_CORRIDOR,
  CANAL_Z,
  DIAGONAL_BOULEVARDS,
  EXPRESSWAY_EW,
  EXPRESSWAY_NS_WEST,
  MAJOR_ZONES,
  TOUGE_WAYPOINTS,
  URBAN_EW_ROADS,
  URBAN_NS_ROADS,
  URBAN_ROAD_BOUNDS,
} from '../engine/worldLayout';
import { StreetGigState, StreetGigType } from '../systems/streetMission';

interface VectorGPSProps {
  zone: ZoneId;
  playerX: number;
  playerZ: number;
  carX?: number;
  carZ?: number;
  headingRad?: number;
  inVehicle: boolean;
  isIndoors: boolean;
  hasHelicopter?: boolean;
  activeGig?: StreetGigState | null;
  onBookTransit: (zone: ZoneId, mode?: 'taxi' | 'helicopter') => void;
  onToggleHome?: () => void;
  onStartStreetGig?: (type: StreetGigType) => void;
  onCancelStreetGig?: () => void;
  onTeleportLandmark?: (x: number, z: number, labelTh: string, action: CityLandmarkAction) => void;
}

const MAP_MIN_X = -530;
const MAP_MAX_X = 210;
const MAP_MIN_Z = -420;
const MAP_MAX_Z = 440;

const toSvgX = (x: number, size: number) =>
  Math.max(4, Math.min(size - 4, ((x - MAP_MIN_X) / (MAP_MAX_X - MAP_MIN_X)) * size));
const toSvgY = (z: number, size: number) =>
  Math.max(4, Math.min(size - 4, ((z - MAP_MIN_Z) / (MAP_MAX_Z - MAP_MIN_Z)) * size));

const VectorGPSInner: React.FC<VectorGPSProps> = ({
  zone,
  playerX,
  playerZ,
  headingRad = 0,
  inVehicle,
  isIndoors,
  hasHelicopter = false,
  activeGig,
  onBookTransit,
  onToggleHome,
  onTeleportLandmark,
}) => {
  const [taxiOpen, setTaxiOpen] = useState(false);
  const [fullMapOpen, setFullMapOpen] = useState(false);
  const [selectedLandmarkId, setSelectedLandmarkId] = useState<string | null>(null);
  const [hoveredLandmarkId, setHoveredLandmarkId] = useState<string | null>(null);
  const [mapZoom, setMapZoom] = useState<number>(1);
  const zoneInfo = CITY_ZONES.find((z) => z.zoneId === zone) ?? CITY_ZONES[0];

  const safeX = Number.isFinite(playerX) ? playerX : 0;
  const safeZ = Number.isFinite(playerZ) ? playerZ : 0;
  const safeHeading = Number.isFinite(headingRad) ? headingRad : 0;

  // Minimap radar follows player smoothly with expanded wider field of view (240m radius!)
  const miniSpan = 240;
  const miniX = (wx: number) => 50 + ((wx - safeX) / miniSpan) * 46;
  const miniY = (wz: number) => 50 + ((wz - safeZ) / miniSpan) * 46;
  const headingDeg = (-safeHeading * 180) / Math.PI + 180;
  const selectedLandmark = CITY_LANDMARKS.find((l) => l.id === selectedLandmarkId) ?? null;
  const missionTarget = activeGig ? { x: activeGig.targetX, z: activeGig.targetZ, labelTh: activeGig.titleTh } : null;

  const { AIRPORT_ZONE, STADIUM_ZONE, RACETRACK_ZONE, HIGHLAND_VILLAGE_ZONE } = MAJOR_ZONES;

  return (
    <>
      <div
        data-testid="vector-gps"
        className="fixed top-2 right-2 sm:top-3 sm:right-3 z-20 flex flex-col items-end gap-1.5 select-none pointer-events-auto"
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* Enlarged Crisp Vector GPS Radar */}
        <button
          type="button"
          data-testid="btn-expand-gps"
          onClick={() => setFullMapOpen(true)}
          title="คลิกเพื่อขยายแผนที่เมืองเต็มจอ"
          className="relative w-32 h-32 sm:w-44 sm:h-44 rounded-2xl bg-[#09111f]/95 border border-cyan-400/45 shadow-2xl overflow-hidden cursor-pointer group hover:border-cyan-300 transition-colors"
        >
          <svg viewBox="0 0 100 100" className="w-full h-full">
            {/* Tropical Mainland Meadow */}
            <rect x="0" y="0" width="100" height="100" fill="#091512" />
            <rect
              x={miniX(-225)}
              y={miniY(-275)}
              width={Math.max(0, miniX(117) - miniX(-225))}
              height={Math.max(0, miniY(275) - miniY(-275))}
              fill="#0d172a"
            />

            {/* West Mountain Touge & Highland Village biome */}
            <rect
              x={miniX(-560)}
              y={miniY(-275)}
              width={Math.max(0, miniX(-230) - miniX(-560))}
              height={Math.max(0, miniY(275) - miniY(-275))}
              fill="#14532d"
              opacity="0.42"
            />
            {/* Suburban Detached Houses & Villas District */}
            <rect
              x={miniX(-215)}
              y={miniY(-255)}
              width={Math.max(0, miniX(-72) - miniX(-215))}
              height={Math.max(0, miniY(230) - miniY(-255))}
              fill="#0f766e"
              opacity="0.2"
            />
            {/* Airport & Racetrack & Stadium pads */}
            <rect
              x={miniX(AIRPORT_ZONE.minX)}
              y={miniY(AIRPORT_ZONE.minZ)}
              width={Math.max(0, miniX(AIRPORT_ZONE.maxX) - miniX(AIRPORT_ZONE.minX))}
              height={Math.max(0, miniY(AIRPORT_ZONE.maxZ) - miniY(AIRPORT_ZONE.minZ))}
              fill="#1e293b"
              opacity="0.85"
            />
            <line
              x1={miniX(AIRPORT_ZONE.runway.x1)}
              y1={miniY(AIRPORT_ZONE.runway.z)}
              x2={miniX(AIRPORT_ZONE.runway.x2)}
              y2={miniY(AIRPORT_ZONE.runway.z)}
              stroke="#64748b"
              strokeWidth="3.2"
            />
            <ellipse
              cx={miniX(STADIUM_ZONE.cx)}
              cy={miniY(STADIUM_ZONE.cz)}
              rx={((STADIUM_ZONE.rx) / miniSpan) * 46}
              ry={((STADIUM_ZONE.rz) / miniSpan) * 46}
              fill="#065f46"
              stroke="#34d399"
              strokeWidth="1"
            />
            <polygon
              points={RACETRACK_ZONE.waypoints.map((p) => `${miniX(p.x)},${miniY(p.z)}`).join(' ')}
              fill="none"
              stroke="#f43f5e"
              strokeWidth="2.2"
            />
            {/* East Golden Beach + Turquoise Ocean */}
            <rect x={miniX(117)} y="0" width={Math.max(0, miniX(158) - miniX(117))} height="100" fill="#ca8a04" opacity="0.32" />
            <rect x={miniX(158)} y="0" width="120" height="100" fill="#0284c7" opacity="0.45" />

            {/* South Urban Canal */}
            <line
              x1={miniX(-200)}
              y1={miniY(CANAL_Z)}
              x2={miniX(105)}
              y2={miniY(CANAL_Z)}
              stroke="#0ea5e9"
              strokeWidth="2"
            />

            {/* Bounded Urban Road Network */}
            {URBAN_NS_ROADS.map((rx) => (
              <line
                key={`ns-${rx}`}
                x1={miniX(rx)}
                y1={miniY(URBAN_ROAD_BOUNDS.minZ)}
                x2={miniX(rx)}
                y2={miniY(URBAN_ROAD_BOUNDS.maxZ)}
                stroke={rx === 0 || rx === 102 ? '#64748b' : '#334155'}
                strokeWidth={rx === 0 || rx === 102 ? '2.4' : '1.4'}
              />
            ))}
            {URBAN_EW_ROADS.map((rz) => (
              <line
                key={`ew-${rz}`}
                x1={miniX(URBAN_ROAD_BOUNDS.minX)}
                y1={miniY(rz)}
                x2={miniX(URBAN_ROAD_BOUNDS.maxX)}
                y2={miniY(rz)}
                stroke={rz === 0 || rz === EXPRESSWAY_EW.z ? '#64748b' : '#334155'}
                strokeWidth={rz === 0 || rz === EXPRESSWAY_EW.z ? '2.4' : '1.4'}
              />
            ))}
            {DIAGONAL_BOULEVARDS.map((d) => (
              <line
                key={`m-diag-${d.id}`}
                x1={miniX(d.x1)}
                y1={miniY(d.z1)}
                x2={miniX(d.x2)}
                y2={miniY(d.z2)}
                stroke="#64748b"
                strokeWidth="2.0"
                strokeLinecap="round"
              />
            ))}
            <polyline
              points={TOUGE_WAYPOINTS.map((p) => `${miniX(p.x)},${miniY(p.z)}`).join(' ')}
              fill="none"
              stroke="#34d399"
              strokeWidth="2.0"
              strokeLinejoin="round"
            />
            <line
              x1={miniX(BTS_CORRIDOR.x)}
              y1={miniY(BTS_CORRIDOR.minZ)}
              x2={miniX(BTS_CORRIDOR.x)}
              y2={miniY(BTS_CORRIDOR.maxZ)}
              stroke="#f472b6"
              strokeWidth="1.2"
              strokeDasharray="2 1.5"
            />

            {/* Circular Victory Monument Roundabout */}
            <circle
              cx={miniX(VICTORY_ROUNDABOUT.x)}
              cy={miniY(VICTORY_ROUNDABOUT.z)}
              r={(VICTORY_ROUNDABOUT.outerRadius / miniSpan) * 46}
              fill="#1e293b"
              stroke="#94a3b8"
              strokeWidth="1.2"
            />
            <circle
              cx={miniX(VICTORY_ROUNDABOUT.x)}
              cy={miniY(VICTORY_ROUNDABOUT.z)}
              r={(VICTORY_ROUNDABOUT.innerRadius / miniSpan) * 46}
              fill="#15803d"
              stroke="#facc15"
              strokeWidth="0.9"
            />

            {/* Mission Waypoint Line */}
            {missionTarget && (
              <>
                <line
                  x1="50"
                  y1="50"
                  x2={miniX(missionTarget.x)}
                  y2={miniY(missionTarget.z)}
                  stroke="#fbbf24"
                  strokeWidth="1.4"
                  strokeDasharray="3 2"
                />
                <circle
                  cx={miniX(missionTarget.x)}
                  cy={miniY(missionTarget.z)}
                  r="3.2"
                  fill="#fbbf24"
                  stroke="#ffffff"
                  strokeWidth="0.8"
                />
              </>
            )}

            {/* Key Landmark Dots */}
            {CITY_LANDMARKS.map((lm) => {
              const lx = miniX(lm.markerX);
              const ly = miniY(lm.markerZ);
              if (lx < -5 || lx > 105 || ly < -5 || ly > 105) return null;
              return (
                <circle
                  key={lm.id}
                  cx={lx}
                  cy={ly}
                  r="2.4"
                  fill={lm.accentHex}
                  stroke="#090d16"
                  strokeWidth="0.7"
                />
              );
            })}

            {/* Player Directional Arrow centered */}
            <g transform={`translate(50, 50) rotate(${headingDeg})`}>
              <polygon
                points="0,-5.2 3.6,4.2 0,2.2 -3.6,4.2"
                fill={isIndoors ? '#a855f7' : inVehicle ? '#38bdf8' : '#34d399'}
                stroke="#ffffff"
                strokeWidth="0.9"
              />
            </g>
          </svg>

          {/* Top-left District Badge + Top-right Expand Hint */}
          <div className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-black/75 border border-white/10 text-[9px] font-bold text-cyan-200 max-w-[78%] truncate">
            {isIndoors ? '🏠 ในอาคาร 3D' : zoneInfo.shortTh}
          </div>
          <div className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-cyan-500/25 border border-cyan-300/40 text-[9px] font-extrabold text-cyan-200 group-hover:bg-cyan-500/40">
            ⤢ แผนที่
          </div>

          <div className="absolute bottom-1 left-1.5 right-1.5 flex items-center justify-between text-[8px] font-mono-num text-white/70 bg-black/60 rounded px-1.5 py-0.5">
            <span>
              X:{Math.round(playerX)} Z:{Math.round(playerZ)}
            </span>
            <span className="text-amber-300 font-bold">N ↑</span>
          </div>
        </button>

        {/* Compact Action Row: Full Map + Home 3D + GrabCar / Helicopter */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="btn-open-full-map"
            onClick={() => setFullMapOpen(true)}
            className="px-2.5 py-1.5 rounded-xl bg-[#0a1324]/92 border border-cyan-400/35 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/20 cursor-pointer active:scale-95"
          >
            🗺️ แผนที่ใหญ่
          </button>
          {onToggleHome && (
            <button
              type="button"
              data-testid="btn-home-3d"
              onClick={onToggleHome}
              className="px-2.5 py-1.5 rounded-xl bg-[#0a1324]/92 border border-emerald-400/40 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/20 cursor-pointer active:scale-95"
            >
              {isIndoors ? '🌆 ออกเมือง' : '🏠 บ้าน 3D'}
            </button>
          )}
          <button
            type="button"
            data-testid="btn-fast-travel-toggle"
            onClick={() => setTaxiOpen((v) => !v)}
            className="px-2.5 py-1.5 rounded-xl bg-[#0a1324]/92 border border-amber-400/40 text-[11px] font-bold text-amber-300 hover:bg-amber-500/20 cursor-pointer active:scale-95"
          >
            {hasHelicopter ? '🚁 ฮ. / Grab' : '🚕 GrabCar'}
          </button>
        </div>

        {/* Fast Travel Quick Dropdown */}
        {taxiOpen && (
          <div className="w-60 max-h-64 overflow-y-auto rounded-2xl bg-[#090f1d]/96 border border-white/15 p-2 shadow-2xl space-y-1">
            <div className="flex items-center justify-between px-1 pb-1 border-b border-white/10">
              <span className="text-[11px] font-extrabold text-amber-300">
                {hasHelicopter ? '🚁 เฮลิคอปเตอร์ / GrabCar' : '🚕 เรียก GrabCar (฿120)'}
              </span>
              <button
                type="button"
                onClick={() => setTaxiOpen(false)}
                className="text-xs text-white/60 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            {CITY_ZONES.map((z) => (
              <div key={z.zoneId} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onBookTransit(z.zoneId, 'taxi');
                    setTaxiOpen(false);
                  }}
                  className="flex-1 text-left px-2 py-1.5 rounded-lg bg-white/5 hover:bg-cyan-500/20 text-[11px] text-white/90 font-semibold flex items-center justify-between cursor-pointer"
                >
                  <span className="truncate">{z.shortTh}</span>
                  <span className="text-[10px] text-amber-300">฿120</span>
                </button>
                {hasHelicopter && (
                  <button
                    type="button"
                    onClick={() => {
                      onBookTransit(z.zoneId, 'helicopter');
                      setTaxiOpen(false);
                    }}
                    className="px-2 py-1.5 rounded-lg bg-sky-500/20 border border-sky-400/40 text-[10px] font-bold text-sky-200 hover:bg-sky-500/35 cursor-pointer"
                  >
                    🚁 ฟรี
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* EXPANDABLE FULL-SCREEN WIDE GPS CITY MAP */}
      {fullMapOpen && (
        <div
          data-testid="gps-full-map-modal"
          className="fixed inset-0 z-[65] bg-black/85 flex items-center justify-center p-2 sm:p-5 select-none"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="w-full max-w-5xl h-[90vh] rounded-3xl bg-[#08101e] border border-cyan-400/35 shadow-2xl flex flex-col overflow-hidden">
            {/* Map Header */}
            <header className="shrink-0 px-4 py-3 bg-[#0d1729] border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2">
                  🗺️ แผนที่เมืองกรุงเทพ–ไมอามี (Full Open-World GPS)
                </h2>
                <p className="text-[11px] text-cyan-200/80">
                  สนามบินนานาชาติ · CBD · รถไฟฟ้า BTS · วงเวียนอนุสาวรีย์ · สนามบอล · สนามแข่งรถ · เขาดริฟต์ Touge & หมู่บ้านหลังเขา
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center rounded-xl bg-white/5 border border-white/10 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setMapZoom((z) => Math.max(0.85, Number((z - 0.25).toFixed(2))))}
                    className="px-2.5 py-1 rounded-lg text-white/80 hover:bg-white/10 cursor-pointer font-bold"
                  >
                    −
                  </button>
                  <span className="px-2 font-mono-num text-[11px] text-cyan-300 font-bold">
                    {Math.round(mapZoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setMapZoom((z) => Math.min(2.0, Number((z + 0.25).toFixed(2))))}
                    className="px-2.5 py-1 rounded-lg text-white/80 hover:bg-white/10 cursor-pointer font-bold"
                  >
                    +
                  </button>
                </div>
                <button
                  type="button"
                  data-testid="btn-close-full-map"
                  onClick={() => setFullMapOpen(false)}
                  className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer"
                >
                  ✕ ปิดแผนที่
                </button>
              </div>
            </header>

            {/* Map Body: Wide Interactive Vector Canvas + Right Landmark Directory */}
            <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
              <div className="lg:col-span-8 relative bg-[#070f1c] overflow-auto flex items-center justify-center p-3">
                <svg
                  viewBox="0 0 600 600"
                  style={{ width: `${Math.round(mapZoom * 100)}%`, maxWidth: '820px' }}
                  className="aspect-square rounded-2xl border border-white/10 bg-[#081611] shadow-inner"
                >
                  {/* Fitted Mainland City Slab + West Mountain + Highland Village + Suburbs + Beach/Ocean */}
                  <rect
                    x={toSvgX(-225, 600)}
                    y={toSvgY(-275, 600)}
                    width={toSvgX(117, 600) - toSvgX(-225, 600)}
                    height={toSvgY(275, 600) - toSvgY(-275, 600)}
                    fill="#0d172a"
                  />
                  <rect
                    x={toSvgX(-560, 600)}
                    y={toSvgY(-275, 600)}
                    width={toSvgX(-230, 600) - toSvgX(-560, 600)}
                    height={toSvgY(275, 600) - toSvgY(-275, 600)}
                    fill="#14532d"
                    opacity="0.34"
                  />
                  <rect
                    x={toSvgX(-220, 600)}
                    y={toSvgY(-255, 600)}
                    width={toSvgX(-72, 600) - toSvgX(-220, 600)}
                    height={toSvgY(230, 600) - toSvgY(-255, 600)}
                    fill="#0f766e"
                    opacity="0.16"
                  />
                  <rect
                    x={toSvgX(117, 600)}
                    y="0"
                    width={toSvgX(158, 600) - toSvgX(117, 600)}
                    height="600"
                    fill="#ca8a04"
                    opacity="0.35"
                  />
                  <rect x={toSvgX(158, 600)} y="0" width={600 - toSvgX(158, 600)} height="600" fill="#0284c7" opacity="0.46" />

                  {/* Mega-Landmark Zones (Airport, Stadium, Racetrack, Highland Village) */}
                  <rect
                    x={toSvgX(AIRPORT_ZONE.minX, 600)}
                    y={toSvgY(AIRPORT_ZONE.minZ, 600)}
                    width={toSvgX(AIRPORT_ZONE.maxX, 600) - toSvgX(AIRPORT_ZONE.minX, 600)}
                    height={toSvgY(AIRPORT_ZONE.maxZ, 600) - toSvgY(AIRPORT_ZONE.minZ, 600)}
                    rx="6"
                    fill="#1e293b"
                    stroke="#38bdf8"
                    strokeWidth="1.2"
                  />
                  <line
                    x1={toSvgX(AIRPORT_ZONE.runway.x1, 600)}
                    y1={toSvgY(AIRPORT_ZONE.runway.z, 600)}
                    x2={toSvgX(AIRPORT_ZONE.runway.x2, 600)}
                    y2={toSvgY(AIRPORT_ZONE.runway.z, 600)}
                    stroke="#94a3b8"
                    strokeWidth="7"
                  />
                  <line
                    x1={toSvgX(AIRPORT_ZONE.runway.x1 + 8, 600)}
                    y1={toSvgY(AIRPORT_ZONE.runway.z, 600)}
                    x2={toSvgX(AIRPORT_ZONE.runway.x2 - 8, 600)}
                    y2={toSvgY(AIRPORT_ZONE.runway.z, 600)}
                    stroke="#f8fafc"
                    strokeWidth="1.2"
                    strokeDasharray="6 4"
                  />

                  <ellipse
                    cx={toSvgX(STADIUM_ZONE.cx, 600)}
                    cy={toSvgY(STADIUM_ZONE.cz, 600)}
                    rx={(STADIUM_ZONE.rx / (MAP_MAX_X - MAP_MIN_X)) * 600}
                    ry={(STADIUM_ZONE.rz / (MAP_MAX_Z - MAP_MIN_Z)) * 600}
                    fill="#065f46"
                    stroke="#34d399"
                    strokeWidth="2"
                  />

                  <polygon
                    points={RACETRACK_ZONE.waypoints.map((p) => `${toSvgX(p.x, 600)},${toSvgY(p.z, 600)}`).join(' ')}
                    fill="#0f172a"
                    stroke="#f43f5e"
                    strokeWidth="6"
                    strokeLinejoin="round"
                  />

                  <rect
                    x={toSvgX(HIGHLAND_VILLAGE_ZONE.minX, 600)}
                    y={toSvgY(HIGHLAND_VILLAGE_ZONE.minZ, 600)}
                    width={toSvgX(HIGHLAND_VILLAGE_ZONE.maxX, 600) - toSvgX(HIGHLAND_VILLAGE_ZONE.minX, 600)}
                    height={toSvgY(HIGHLAND_VILLAGE_ZONE.maxZ, 600) - toSvgY(HIGHLAND_VILLAGE_ZONE.minZ, 600)}
                    rx="6"
                    fill="#166534"
                    opacity="0.45"
                    stroke="#4ade80"
                    strokeWidth="1"
                  />

                  {/* South Canal */}
                  <line
                    x1={toSvgX(-200, 600)}
                    y1={toSvgY(CANAL_Z, 600)}
                    x2={toSvgX(105, 600)}
                    y2={toSvgY(CANAL_Z, 600)}
                    stroke="#0ea5e9"
                    strokeWidth="5"
                  />

                  {/* District Labels */}
                  <text x={toSvgX(-42, 600)} y={toSvgY(-382, 600)} fill="#7dd3fc" fontSize="10" fontWeight="700" textAnchor="middle">
                    ✈️ ท่าอากาศยานนานาชาติกรุงเทพ–ไมอามี
                  </text>
                  <text x={toSvgX(-486, 600)} y={toSvgY(-82, 600)} fill="#bbf7d0" fontSize="9.5" fontWeight="700" textAnchor="middle">
                    🍵 หมู่บ้านหลังเขา
                  </text>
                  <text x={toSvgX(-340, 600)} y={toSvgY(-75, 600)} fill="#86efac" fontSize="10" fontWeight="700" textAnchor="middle">
                    ⛰️ เขาดริฟต์ Touge S-Curve
                  </text>
                  <text x={toSvgX(30, 600)} y={toSvgY(405, 600)} fill="#6ee7b7" fontSize="9.5" fontWeight="700" textAnchor="middle">
                    🏟️ ราชมังคลานีออนสเตเดียม
                  </text>
                  <text x={toSvgX(-162, 600)} y={toSvgY(422, 600)} fill="#fda4af" fontSize="9.5" fontWeight="700" textAnchor="middle">
                    🏁 Bangkok Int'l Circuit
                  </text>
                  <text x={toSvgX(142, 600)} y={toSvgY(-195, 600)} fill="#fde68a" fontSize="9.5" fontWeight="700" textAnchor="middle">
                    🏖️ ชายหาด
                  </text>

                  {/* Bounded Road Network (Synced 1:1 with worldLayout.ts) */}
                  {URBAN_NS_ROADS.map((rx) => (
                    <line
                      key={`f-ns-${rx}`}
                      x1={toSvgX(rx, 600)}
                      y1={toSvgY(URBAN_ROAD_BOUNDS.minZ, 600)}
                      x2={toSvgX(rx, 600)}
                      y2={toSvgY(URBAN_ROAD_BOUNDS.maxZ, 600)}
                      stroke={rx === 0 || rx === 102 ? '#64748b' : '#334155'}
                      strokeWidth={rx === 0 || rx === 102 ? 5.5 : 3.2}
                    />
                  ))}
                  {URBAN_EW_ROADS.map((rz) => (
                    <line
                      key={`f-ew-${rz}`}
                      x1={toSvgX(URBAN_ROAD_BOUNDS.minX, 600)}
                      y1={toSvgY(rz, 600)}
                      x2={toSvgX(URBAN_ROAD_BOUNDS.maxX, 600)}
                      y2={toSvgY(rz, 600)}
                      stroke={rz === 0 || rz === EXPRESSWAY_EW.z ? '#64748b' : '#334155'}
                      strokeWidth={rz === 0 || rz === EXPRESSWAY_EW.z ? 5.5 : 3.2}
                    />
                  ))}

                  {/* Connector Approaches into Mega-Landmarks */}
                  <line x1={toSvgX(-40, 600)} y1={toSvgY(-260, 600)} x2={toSvgX(-40, 600)} y2={toSvgY(-298, 600)} stroke="#64748b" strokeWidth="4" />
                  <line x1={toSvgX(30, 600)} y1={toSvgY(260, 600)} x2={toSvgX(30, 600)} y2={toSvgY(292, 600)} stroke="#64748b" strokeWidth="4" />
                  <line x1={toSvgX(-140, 600)} y1={toSvgY(260, 600)} x2={toSvgX(-140, 600)} y2={toSvgY(298, 600)} stroke="#64748b" strokeWidth="4" />

                  {/* Elevated Expressways Highlight */}
                  <line
                    x1={toSvgX(EXPRESSWAY_EW.minX, 600)}
                    y1={toSvgY(EXPRESSWAY_EW.z, 600)}
                    x2={toSvgX(EXPRESSWAY_EW.maxX, 600)}
                    y2={toSvgY(EXPRESSWAY_EW.z, 600)}
                    stroke="#38bdf8"
                    strokeWidth="2.5"
                    strokeOpacity="0.7"
                  />
                  <line
                    x1={toSvgX(EXPRESSWAY_NS_WEST.x, 600)}
                    y1={toSvgY(EXPRESSWAY_NS_WEST.minZ, 600)}
                    x2={toSvgX(EXPRESSWAY_NS_WEST.x, 600)}
                    y2={toSvgY(EXPRESSWAY_NS_WEST.maxZ, 600)}
                    stroke="#38bdf8"
                    strokeWidth="2.5"
                    strokeOpacity="0.7"
                  />

                  {/* Organic Diagonal Connector Boulevards */}
                  {DIAGONAL_BOULEVARDS.map((d) => (
                    <line
                      key={`f-diag-${d.id}`}
                      x1={toSvgX(d.x1, 600)}
                      y1={toSvgY(d.z1, 600)}
                      x2={toSvgX(d.x2, 600)}
                      y2={toSvgY(d.z2, 600)}
                      stroke="#64748b"
                      strokeWidth="4.8"
                      strokeLinecap="round"
                    />
                  ))}

                  {/* Winding S-Curve Touge Pass */}
                  <polyline
                    points={TOUGE_WAYPOINTS.map((p) => `${toSvgX(p.x, 600)},${toSvgY(p.z, 600)}`).join(' ')}
                    fill="none"
                    stroke="#34d399"
                    strokeWidth="4.5"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />

                  {/* Relocated BTS Skytrain Corridor (X=70) + Stations */}
                  <line
                    x1={toSvgX(BTS_CORRIDOR.x, 600)}
                    y1={toSvgY(BTS_CORRIDOR.minZ, 600)}
                    x2={toSvgX(BTS_CORRIDOR.x, 600)}
                    y2={toSvgY(BTS_CORRIDOR.maxZ, 600)}
                    stroke="#f472b6"
                    strokeWidth="2.2"
                    strokeDasharray="4 3"
                  />
                  {BTS_CORRIDOR.stations.map((st) => (
                    <circle
                      key={st.id}
                      cx={toSvgX(BTS_CORRIDOR.x, 600)}
                      cy={toSvgY(st.z, 600)}
                      r="3.2"
                      fill="#f472b6"
                      stroke="#ffffff"
                      strokeWidth="1"
                    />
                  ))}

                  {/* True Circular Victory Monument Roundabout */}
                  <circle
                    cx={toSvgX(VICTORY_ROUNDABOUT.x, 600)}
                    cy={toSvgY(VICTORY_ROUNDABOUT.z, 600)}
                    r={14}
                    fill="#1e293b"
                    stroke="#cbd5e1"
                    strokeWidth="2"
                  />
                  <circle
                    cx={toSvgX(VICTORY_ROUNDABOUT.x, 600)}
                    cy={toSvgY(VICTORY_ROUNDABOUT.z, 600)}
                    r={6}
                    fill="#16a34a"
                    stroke="#facc15"
                    strokeWidth="1.5"
                  />

                  {/* Decluttered Clickable Landmarks: icons always clickable; label pill shown ONLY on hover/select */}
                  {CITY_LANDMARKS.map((lm) => {
                    const cx = toSvgX(lm.markerX, 600);
                    const cy = toSvgY(lm.markerZ, 600);
                    const isSel = selectedLandmarkId === lm.id;
                    const isHov = hoveredLandmarkId === lm.id;
                    const showLabel = isSel || isHov;
                    return (
                      <g
                        key={lm.id}
                        className="cursor-pointer"
                        onClick={() => setSelectedLandmarkId(lm.id)}
                        onMouseEnter={() => setHoveredLandmarkId(lm.id)}
                        onMouseLeave={() => setHoveredLandmarkId((prev) => (prev === lm.id ? null : prev))}
                      >
                        <circle
                          cx={cx}
                          cy={cy}
                          r={isSel || isHov ? 10.5 : 8}
                          fill={lm.accentHex}
                          fillOpacity={isSel || isHov ? 0.96 : 0.85}
                          stroke="#ffffff"
                          strokeWidth={isSel ? 2.4 : 1.1}
                        />
                        <text x={cx} y={cy + 3.2} fontSize="9.5" textAnchor="middle">
                          {lm.icon}
                        </text>
                        {showLabel && (
                          <g>
                            <rect
                              x={cx - 48}
                              y={cy - 26}
                              width="96"
                              height="15"
                              rx="4"
                              fill="#090d16"
                              fillOpacity="0.92"
                              stroke={lm.accentHex}
                              strokeWidth="0.9"
                            />
                            <text
                              x={cx}
                              y={cy - 15.5}
                              fill="#f8fafc"
                              fontSize="8.5"
                              fontWeight="700"
                              textAnchor="middle"
                            >
                              {lm.shortTh}
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })}

                  {/* Player Position */}
                  <g transform={`translate(${toSvgX(playerX, 600)}, ${toSvgY(playerZ, 600)}) rotate(${headingDeg})`}>
                    <circle r="11" fill="#38bdf8" opacity="0.26" />
                    <polygon points="0,-9 6,7 0,3.5 -6,7" fill="#38bdf8" stroke="#ffffff" strokeWidth="1.4" />
                  </g>
                </svg>
              </div>

              {/* Right Panel: Landmark Details & Instant Travel */}
              <aside className="lg:col-span-4 bg-[#0b1322] border-t lg:border-t-0 lg:border-l border-white/10 p-3 flex flex-col gap-2.5 overflow-y-auto">
                {selectedLandmark && (
                  <div className="rounded-2xl bg-cyan-950/50 border border-cyan-400/40 p-3 space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">{selectedLandmark.icon}</span>
                      <div>
                        <div className="text-xs font-extrabold text-white">{selectedLandmark.nameTh}</div>
                        <div className="text-[11px] text-cyan-200/80">{selectedLandmark.promptTh}</div>
                      </div>
                    </div>
                    {onTeleportLandmark && (
                      <button
                        type="button"
                        onClick={() => {
                          onTeleportLandmark(
                            selectedLandmark.markerX,
                            selectedLandmark.markerZ,
                            selectedLandmark.nameTh,
                            selectedLandmark.action
                          );
                          setFullMapOpen(false);
                        }}
                        className="w-full py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-[#07111e] font-extrabold text-xs cursor-pointer"
                      >
                        📍 เดินทางไปที่นี่ทันที
                      </button>
                    )}
                  </div>
                )}

                <div className="text-[11px] font-extrabold text-amber-300 uppercase tracking-wider px-1">
                  สถานที่สำคัญทั้ง {CITY_LANDMARKS.length} แห่ง (คลิกเพื่อเดินทาง)
                </div>
                <div className="space-y-1.5">
                  {CITY_LANDMARKS.map((lm) => (
                    <button
                      key={lm.id}
                      type="button"
                      data-testid={`fullmap-landmark-${lm.id}`}
                      onClick={() => {
                        setSelectedLandmarkId(lm.id);
                        if (onTeleportLandmark) {
                          onTeleportLandmark(lm.markerX, lm.markerZ, lm.nameTh, lm.action);
                          setFullMapOpen(false);
                        }
                      }}
                      className={`w-full text-left px-3 py-2 rounded-xl border transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                        selectedLandmarkId === lm.id
                          ? 'bg-cyan-500/20 border-cyan-400/60 text-white'
                          : 'bg-white/5 border-white/10 hover:bg-white/10 text-white/90'
                      }`}
                    >
                      <span className="text-xs font-bold truncate">
                        {lm.icon} {lm.nameTh}
                      </span>
                      <span className="text-[10px] text-cyan-300 shrink-0 font-bold">ไป →</span>
                    </button>
                  ))}
                </div>
              </aside>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const VectorGPS = React.memo(VectorGPSInner);

