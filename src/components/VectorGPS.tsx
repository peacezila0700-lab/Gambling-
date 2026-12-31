import React, { useEffect, useMemo, useState } from 'react';
import { ZoneId } from '../types/game';
import { CityLandmarkAction } from '../engine/cityCollisions';
import { StreetGigState, StreetGigType } from '../systems/streetMission';
import {
  ARCHIPELAGO_ISLANDS_5,
  ARCHIPELAGO_RING_RADIUS_M,
  CBD_BLOCK_SPACING_M,
  CBD_HALF_EXTENT_M,
  COASTAL_LOOP_RADIUS_M,
  LATERITE_TRACK_SEGMENTS,
  getChaoPhrayaRiverCenterX,
  getChaoPhrayaRiverHalfWidth,
  MAIN_ISLAND_BASE_RADIUS_M,
  MEGA_HOME_PLOTS,
  MEGA_LANDMARKS,
  MEGA_WORLD_STATS,
  MOTORWAY_REST_STOPS,
  mapMegaLandmarkToCityAction,
  OUTER_ARCHIPELAGO_ISLANDS,
  OUTER_RING_MOTORWAY_RADIUS_M,
  SUBURB_HALF_EXTENT_M,
  SUSPENSION_BRIDGES,
  TOLL_PLAZAS,
  TOLLWAY_EW,
  TOLLWAY_NS,
  TOLLWAY_SIDE_RAMPS,
  TOLLWAY_SIDE_RAMP_CENTER_OFFSET_M,
  buildRoadSnappedGpsPath,
  estimateDriveMinutes,
} from '../engine/megaWorldCore';
import { computeSmartRoadRoute } from '../engine/gpsRouting';
import { HANDCRAFTED_SPLINE_ROADS, isCbdGridSuppressedAt } from '../engine/handcraftedRoads';
import { MAP_DISTRICT_LABELS } from '../engine/cityZoning';

interface VectorGPSProps {
  zone: ZoneId;
  playerX: number;
  playerZ: number;
  carX?: number;
  carZ?: number;
  headingRad?: number;
  inVehicle: boolean;
  isIndoors: boolean;
  activeVenueInterior?: string | null;
  isJailed?: boolean;
  wantedLevel?: number;
  hasHelicopter?: boolean;
  activeGig?: StreetGigState | null;
  onBookTransit: (zone: ZoneId, mode?: 'taxi' | 'helicopter') => void;
  onToggleHome?: () => void;
  onStartStreetGig?: (type: StreetGigType) => void;
  onCancelStreetGig?: () => void;
  onTeleportLandmark?: (x: number, z: number, labelTh: string, action: CityLandmarkAction, yaw?: number) => void;
  onSetGpsRoute?: (waypoints: ReadonlyArray<{ x: number; z: number }>, labelTh?: string | null) => void;
  externalRouteTarget?: { x: number; z: number; labelTh: string; seq: number } | null;
}

type MapZoomPreset = {
  id: 'cbd' | 'motorway' | 'island' | 'archipelago';
  labelTh: string;
  halfSpanM: number;
};

const ZOOM_PRESETS: readonly MapZoomPreset[] = [
  { id: 'cbd', labelTh: 'ในเมือง & แม่น้ำ', halfSpanM: 2_800 },
  { id: 'motorway', labelTh: '5 เกาะ & สะพานแขวน', halfSpanM: 10_500 },
  { id: 'island', labelTh: 'ทั้งหมู่เกาะหลัก (30 กม.)', halfSpanM: 16_800 },
  { id: 'archipelago', labelTh: 'มหาสมุทร 100 กม.', halfSpanM: 48_000 },
];

function mapMegaAction(action: string): CityLandmarkAction {
  return mapMegaLandmarkToCityAction(action as (typeof MEGA_LANDMARKS)[number]['action']);
}

function buildChaoPhrayaRiverSvgPath(
  toX: (wx: number) => number,
  toY: (wz: number) => number,
  minZ: number,
  maxZ: number,
  steps: number
): string {
  const leftPts: string[] = [];
  const rightPts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const z = minZ + ((maxZ - minZ) * i) / steps;
    const cx = getChaoPhrayaRiverCenterX(z);
    const hw = getChaoPhrayaRiverHalfWidth(z);
    leftPts.push(`${toX(cx - hw).toFixed(1)},${toY(z).toFixed(1)}`);
    rightPts.push(`${toX(cx + hw).toFixed(1)},${toY(z).toFixed(1)}`);
  }
  rightPts.reverse();
  return `M ${leftPts.join(' L ')} L ${rightPts.join(' L ')} Z`;
}

const VectorGPSInner: React.FC<VectorGPSProps> = ({
  playerX,
  playerZ,
  headingRad = 0,
  inVehicle,
  isIndoors,
  activeVenueInterior = null,
  isJailed = false,
  wantedLevel = 0,
  activeGig,
  onToggleHome,
  onSetGpsRoute,
  externalRouteTarget,
}) => {
  const isPublicVenueIndoors = Boolean(
    isIndoors && !isJailed && activeVenueInterior && activeVenueInterior !== 'prison_cell'
  );
  const [fullMapOpen, setFullMapOpen] = useState(false);
  const [zoomPreset, setZoomPreset] = useState<MapZoomPreset['id']>('motorway');
  const [venueFilter, setVenueFilter] = useState<'all' | 'gas_station' | 'food' | 'bank' | 'garage' | 'hospital'>('all');
  const [selectedPin, setSelectedPin] = useState<{
    id: string;
    nameTh: string;
    subtitleTh: string;
    x: number;
    z: number;
    yaw?: number;
    action: CityLandmarkAction;
  } | null>(null);

  useEffect(() => {
    if (!fullMapOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setFullMapOpen(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [fullMapOpen]);

  useEffect(() => {
    if (!externalRouteTarget) return;
    setSelectedPin({
      id: `ext_${externalRouteTarget.seq}`,
      nameTh: externalRouteTarget.labelTh,
      subtitleTh: 'ปักหมุดนำทางจากระบบอัตโนมัติ',
      x: externalRouteTarget.x,
      z: externalRouteTarget.z,
      action: 'gas_station',
    });
  }, [externalRouteTarget]);

  const safeX = Number.isFinite(playerX) ? playerX : 0;
  const safeZ = Number.isFinite(playerZ) ? playerZ : 0;
  const safeHeading = Number.isFinite(headingRad) ? headingRad : 0;
  const headingDeg = (-safeHeading * 180) / Math.PI + 180;

  // Dynamic GTA-style minimap span: zooms out smoothly while driving fast!
  const miniSpan = inVehicle ? 760 : 380;
  const miniX = (wx: number) => 50 + ((wx - safeX) / miniSpan) * 48;
  const miniY = (wz: number) => 50 + ((wz - safeZ) / miniSpan) * 48;
  const miniScale = (m: number) => (m / miniSpan) * 48;

  // Nearby CBD grid lines for minimap
  const startGridX = Math.max(-CBD_HALF_EXTENT_M, Math.floor((safeX - miniSpan) / CBD_BLOCK_SPACING_M) * CBD_BLOCK_SPACING_M);
  const endGridX = Math.min(CBD_HALF_EXTENT_M, Math.ceil((safeX + miniSpan) / CBD_BLOCK_SPACING_M) * CBD_BLOCK_SPACING_M);
  const startGridZ = Math.max(-CBD_HALF_EXTENT_M, Math.floor((safeZ - miniSpan) / CBD_BLOCK_SPACING_M) * CBD_BLOCK_SPACING_M);
  const endGridZ = Math.min(CBD_HALF_EXTENT_M, Math.ceil((safeZ + miniSpan) / CBD_BLOCK_SPACING_M) * CBD_BLOCK_SPACING_M);

  const miniGridXs: number[] = [];
  for (let gx = startGridX; gx <= endGridX; gx += CBD_BLOCK_SPACING_M) miniGridXs.push(gx);
  const miniGridZs: number[] = [];
  for (let gz = startGridZ; gz <= endGridZ; gz += CBD_BLOCK_SPACING_M) miniGridZs.push(gz);

  // Full Map SVG projection centered on (0, 0) with zoom span
  const activeZoom = ZOOM_PRESETS.find((z) => z.id === zoomPreset) ?? ZOOM_PRESETS[1];
  const fullSpan = activeZoom.halfSpanM;
  const fx = (wx: number) => 500 + (wx / fullSpan) * 460;
  const fy = (wz: number) => 500 + (wz / fullSpan) * 460;
  const fr = (radM: number) => (radM / fullSpan) * 460;

  // Quantize minimap river SVG path to 4m grid and skip full-map river trig completely while full map is closed!
  const qMiniX = Math.round(safeX / 4) * 4;
  const qMiniZ = Math.round(safeZ / 4) * 4;
  const miniRiverPath = useMemo(() => {
    const zMin = Math.max(-6_850, qMiniZ - miniSpan * 1.4);
    const zMax = Math.min(6_850, qMiniZ + miniSpan * 1.4);
    if (zMin >= zMax) return '';
    const toMX = (wx: number) => 50 + ((wx - qMiniX) / miniSpan) * 48;
    const toMY = (wz: number) => 50 + ((wz - qMiniZ) / miniSpan) * 48;
    return buildChaoPhrayaRiverSvgPath(toMX, toMY, zMin, zMax, 18);
  }, [qMiniX, qMiniZ, miniSpan]);

  const fullRiverPath = useMemo(() => {
    if (!fullMapOpen) return '';
    const toFX = (wx: number) => 500 + (wx / fullSpan) * 460;
    const toFY = (wz: number) => 500 + (wz / fullSpan) * 460;
    return buildChaoPhrayaRiverSvgPath(toFX, toFY, -6_850, 6_850, 40);
  }, [fullMapOpen, fullSpan]);

  // Bridge-aware road-snapped GPS route plan (follows Bangkok CBD/Suburb avenues & suspension bridges!)
  const navTarget = activeGig
    ? { x: activeGig.targetX, z: activeGig.targetZ, labelTh: 'ภารกิจส่งด่วน' }
    : selectedPin
    ? { x: selectedPin.x, z: selectedPin.z, labelTh: selectedPin.nameTh }
    : null;
  const gpsRoutePlan = useMemo(() => {
    if (!navTarget) return null;
    return computeSmartRoadRoute(qMiniX, qMiniZ, navTarget.x, navTarget.z, safeHeading);
  }, [qMiniX, qMiniZ, navTarget, safeHeading]);
  const gpsRouteWaypoints = gpsRoutePlan ? gpsRoutePlan.waypoints : [];

  // Push live road-snapped route to 3D scene for glowing road chevron arrows & destination beacon!
  useEffect(() => {
    if (!onSetGpsRoute) return;
    if (gpsRoutePlan && gpsRoutePlan.waypoints.length >= 2) {
      onSetGpsRoute(gpsRoutePlan.waypoints, navTarget?.labelTh ?? null);
    } else {
      onSetGpsRoute([], null);
    }
  }, [onSetGpsRoute, gpsRoutePlan, navTarget?.labelTh]);

  const pinRouteAndClose = (pin: {
    id: string;
    nameTh: string;
    subtitleTh: string;
    x: number;
    z: number;
    yaw?: number;
    action: CityLandmarkAction;
  }) => {
    setSelectedPin(pin);
    const plan = computeSmartRoadRoute(safeX, safeZ, pin.x, pin.z, safeHeading);
    onSetGpsRoute?.(plan.waypoints, pin.nameTh);
    setFullMapOpen(false);
  };

  const filteredLandmarks = useMemo(() => {
    if (venueFilter === 'all') return MEGA_LANDMARKS;
    if (venueFilter === 'food') {
      return MEGA_LANDMARKS.filter((lm) => lm.action === 'food' || lm.action === 'restaurant' || lm.action === 'cafe');
    }
    return MEGA_LANDMARKS.filter((lm) => lm.action === venueFilter);
  }, [venueFilter]);

  const miniRoutePointsAttr = useMemo(() => {
    if (gpsRouteWaypoints.length < 2) return '';
    return gpsRouteWaypoints
      .map((pt) => `${(50 + ((pt.x - qMiniX) / miniSpan) * 48).toFixed(1)},${(50 + ((pt.z - qMiniZ) / miniSpan) * 48).toFixed(1)}`)
      .join(' ');
  }, [gpsRouteWaypoints, qMiniX, qMiniZ, miniSpan]);
  const fullRoutePointsAttr = useMemo(() => {
    if (!fullMapOpen || gpsRouteWaypoints.length < 2) return '';
    return gpsRouteWaypoints
      .map((pt) => `${(500 + (pt.x / fullSpan) * 460).toFixed(1)},${(500 + (pt.z / fullSpan) * 460).toFixed(1)}`)
      .join(' ');
  }, [fullMapOpen, gpsRouteWaypoints, fullSpan]);

  return (
    <>
      <div
        data-testid="vector-gps"
        className="fixed top-2.5 right-2.5 sm:top-3.5 sm:right-3.5 z-20 flex flex-col items-end gap-1.5 select-none pointer-events-auto"
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* Crisp GTA-Style Radar Minimap */}
        <button
          type="button"
          data-testid="btn-expand-gps"
          onClick={() => setFullMapOpen(true)}
          title="เปิดแผนที่โลกเปิด 100×100 กม."
          aria-label="เปิดแผนที่โลกเปิด 100 กิโลเมตร"
          className="relative w-28 h-28 sm:w-40 sm:h-40 rounded-xl bg-slate-950/90 border border-white/25 shadow-xl overflow-hidden cursor-pointer hover:border-amber-300 transition-colors"
        >
          <svg viewBox="0 0 100 100" className="w-full h-full">
            {isIndoors ? (
              isPublicVenueIndoors ? (
                <>
                  <rect x="0" y="0" width="100" height="100" fill="#0f172a" />
                  <rect x="12" y="18" width="76" height="64" rx="4" fill="#1e293b" stroke="#38bdf8" strokeWidth="1.8" />
                  <text x="50" y="38" textAnchor="middle" fontSize="5.4" fill="#38bdf8" fontWeight="800">
                    {activeVenueInterior === 'garage_workshop'
                      ? 'BKK DYNO PRO 3D'
                      : activeVenueInterior === 'car_showroom'
                      ? 'SUPERCAR SHOWROOM'
                      : '3D VENUE INTERIOR'}
                  </text>
                  <line x1="50" y1="45" x2="50" y2="74" stroke="#475569" strokeWidth="1" strokeDasharray="2,2" />
                  <text x="50" y="56" textAnchor="middle" fontSize="4.6" fill="#e2e8f0" fontWeight="700">
                    {activeVenueInterior === 'garage_workshop' ? 'LIFT BAY   |   DYNO BAY' : 'COUNTER   |   MAIN HALL'}
                  </text>
                  <rect x="42" y="80" width="16" height="3" fill="#22c55e" />
                  <g
                    transform={`translate(${Math.max(18, Math.min(82, 50 + safeX * 3.0))}, ${Math.max(
                      22,
                      Math.min(78, 50 + safeZ * 3.2)
                    )}) rotate(${headingDeg})`}
                  >
                    <polygon points="0,-5 3.4,4 0,2 -3.4,4" fill="#38bdf8" stroke="#fff" strokeWidth="0.9" />
                  </g>
                </>
              ) : (
                <>
                  <rect x="0" y="0" width="100" height="100" fill="#0f172a" />
                  {/* Multi-Wing 2-Story House Architectural Plan */}
                  <path
                    d="M14,20 H84 V50 H64 V82 H14 Z"
                    fill="#1e293b"
                    stroke="#f59e0b"
                    strokeWidth="1.8"
                  />
                  <line x1="50" y1="20" x2="50" y2="54" stroke="#64748b" strokeWidth="1.2" />
                  <line x1="14" y1="54" x2="50" y2="54" stroke="#64748b" strokeWidth="1.2" />
                  <text x="32" y="38" textAnchor="middle" fontSize="5.2" fill="#e2e8f0" fontWeight="700">ห้องนั่งเล่น</text>
                  <text x="67" y="36" textAnchor="middle" fontSize="5.2" fill="#e2e8f0" fontWeight="700">ครัว</text>
                  <text x="32" y="68" textAnchor="middle" fontSize="5.0" fill="#cbd5e1" fontWeight="700">โถง/ลิฟต์</text>
                  <text x="56" y="70" textAnchor="middle" fontSize="4.8" fill="#38bdf8" fontWeight="700">ห้องน้ำ</text>
                  <rect x="34" y="80" width="12" height="3" fill="#22c55e" />
                  <g
                    transform={`translate(${Math.max(18, Math.min(82, 50 + safeX * 3.2))}, ${Math.max(
                      22,
                      Math.min(78, 50 + safeZ * 3.4)
                    )}) rotate(${headingDeg})`}
                  >
                    <polygon points="0,-5 3.4,4 0,2 -3.4,4" fill="#f59e0b" stroke="#fff" strokeWidth="0.9" />
                  </g>
                </>
              )
            ) : (
              <>
                <rect x="0" y="0" width="100" height="100" fill="#0d131d" />
                {/* Main Island Landmass */}
                <circle
                  cx={miniX(0)}
                  cy={miniY(0)}
                  r={(MAIN_ISLAND_BASE_RADIUS_M / miniSpan) * 48}
                  fill="#17201c"
                />
                {/* Suburban & CBD Footprint */}
                <rect
                  x={miniX(-SUBURB_HALF_EXTENT_M)}
                  y={miniY(-SUBURB_HALF_EXTENT_M)}
                  width={((SUBURB_HALF_EXTENT_M * 2) / miniSpan) * 48}
                  height={((SUBURB_HALF_EXTENT_M * 2) / miniSpan) * 48}
                  fill="#19212e"
                />
                <rect
                  x={miniX(-CBD_HALF_EXTENT_M)}
                  y={miniY(-CBD_HALF_EXTENT_M)}
                  width={((CBD_HALF_EXTENT_M * 2) / miniSpan) * 48}
                  height={((CBD_HALF_EXTENT_M * 2) / miniSpan) * 48}
                  fill="#121720"
                />
                {/* Subtle Tactical Urban Block Footprints inside CBD Cells */}
                {miniGridXs.slice(0, -1).map((gx) =>
                  miniGridZs.slice(0, -1).map((gz) => {
                    if (Math.abs(gx + CBD_BLOCK_SPACING_M * 0.5) < 40 && Math.abs(gz + CBD_BLOCK_SPACING_M * 0.5) < 40) {
                      return null;
                    }
                    const bx = miniX(gx + 14);
                    const by = miniY(gz + 14);
                    const bw = miniScale(CBD_BLOCK_SPACING_M - 28);
                    if (bw < 1.2 || bx > 102 || by > 102 || bx + bw < -2 || by + bw < -2) return null;
                    return (
                      <rect
                        key={`blk-${gx}-${gz}`}
                        x={bx}
                        y={by}
                        width={bw}
                        height={bw}
                        rx="0.6"
                        fill="#1e2736"
                        stroke="#293548"
                        strokeWidth="0.35"
                      />
                    );
                  })
                )}
                {/* Winding Chao Phraya River + Sea Straits (drawn BEFORE roads & bridges!) */}
                <path
                  d={miniRiverPath}
                  fill="#0e7490"
                  stroke="#38bdf8"
                  strokeWidth="0.9"
                />
                <circle
                  cx={miniX(1_900)}
                  cy={miniY(1_200)}
                  r={miniScale(685)}
                  fill="none"
                  stroke="#0e7490"
                  strokeWidth={Math.max(2, miniScale(175))}
                />
                <rect
                  x={miniX(-6_750)}
                  y={miniY(-15_500)}
                  width={Math.max(2, miniScale(360))}
                  height={miniScale(31_000)}
                  fill="#0e7490"
                />
                <rect
                  x={miniX(-15_500)}
                  y={miniY(-7_060)}
                  width={miniScale(31_000)}
                  height={Math.max(2, miniScale(320))}
                  fill="#0e7490"
                />
                <rect
                  x={miniX(-15_500)}
                  y={miniY(6_750)}
                  width={miniScale(31_000)}
                  height={Math.max(2, miniScale(300))}
                  fill="#0e7490"
                />
                {/* Outer Ring Motorway & Coastal Loop */}
                <circle
                  cx={miniX(0)}
                  cy={miniY(0)}
                  r={(OUTER_RING_MOTORWAY_RADIUS_M / miniSpan) * 48}
                  fill="none"
                  stroke="#fbbf24"
                  strokeWidth="2.4"
                />
                <circle
                  cx={miniX(0)}
                  cy={miniY(0)}
                  r={(COASTAL_LOOP_RADIUS_M / miniSpan) * 48}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="2.2"
                />
                {/* Cardinal East-West & North-South Arterial Boulevards */}
                <line x1={miniX(-14_200)} y1={miniY(0)} x2={miniX(14_200)} y2={miniY(0)} stroke="#64748b" strokeWidth="2.1" />
                <line x1={miniX(0)} y1={miniY(-14_200)} x2={miniX(0)} y2={miniY(14_200)} stroke="#64748b" strokeWidth="2.1" />
                {/* Laterite Dirt & Mountain Trails */}
                {LATERITE_TRACK_SEGMENTS.map((seg) => (
                  <line
                    key={`mini-lat-${seg.id}`}
                    x1={miniX(seg.x1)}
                    y1={miniY(seg.z1)}
                    x2={miniX(seg.x2)}
                    y2={miniY(seg.z2)}
                    stroke="#b45309"
                    strokeWidth="1.5"
                    strokeDasharray="2 1"
                  />
                ))}
                {/* Island 4 Highland Township Grid */}
                {safeX < -6_000 && [-9200, -9000, -8800, -8600, -8400, -8200, -8000, -7800, -7600, -7400, -7200].map((ix) => (
                  <line key={`i4x-${ix}`} x1={miniX(ix)} y1={miniY(-1200)} x2={miniX(ix)} y2={miniY(800)} stroke="#64748b" strokeWidth="1.3" />
                ))}
                {safeX < -6_000 && [-1200, -1000, -800, -600, -400, -200, 0, 200, 400, 600, 800].map((iz) => (
                  <line key={`i4z-${iz}`} x1={miniX(-9200)} y1={miniY(iz)} x2={miniX(-7200)} y2={miniY(iz)} stroke="#64748b" strokeWidth="1.3" />
                ))}
                {/* Island 5 North/South Airport & Circuit Grid */}
                {Math.abs(safeZ) > 6_200 && [-1400, -1200, -1000, -800, -600, -400, -200, 0, 200, 400, 600].map((ix) => (
                  <line
                    key={`i5x-${ix}`}
                    x1={miniX(ix)}
                    y1={miniY(safeZ < 0 ? -10200 : 7400)}
                    x2={miniX(ix)}
                    y2={miniY(safeZ < 0 ? -7400 : 10200)}
                    stroke="#64748b"
                    strokeWidth="1.4"
                  />
                ))}
                {/* CBD Grid Roads (suppressed segments yield cleanly to curved spline corridors & Touge Park!) */}
                {miniGridXs.map((gx) => {
                  const segs: React.ReactNode[] = [];
                  for (let gz = -CBD_HALF_EXTENT_M; gz < CBD_HALF_EXTENT_M; gz += CBD_BLOCK_SPACING_M) {
                    const midZ = gz + CBD_BLOCK_SPACING_M * 0.5;
                    if (isCbdGridSuppressedAt('ns', gx, midZ)) continue;
                    const y1 = miniY(gz);
                    const y2 = miniY(gz + CBD_BLOCK_SPACING_M);
                    if (y2 < -2 || y1 > 102) continue;
                    segs.push(
                      <line
                        key={`gx-${gx}-${gz}`}
                        x1={miniX(gx)}
                        y1={y1}
                        x2={miniX(gx)}
                        y2={y2}
                        stroke="#64748b"
                        strokeWidth={gx === 0 ? '2.2' : '1.3'}
                      />
                    );
                  }
                  return segs;
                })}
                {miniGridZs.map((gz) => {
                  const segs: React.ReactNode[] = [];
                  for (let gx = -CBD_HALF_EXTENT_M; gx < CBD_HALF_EXTENT_M; gx += CBD_BLOCK_SPACING_M) {
                    const midX = gx + CBD_BLOCK_SPACING_M * 0.5;
                    if (isCbdGridSuppressedAt('ew', gz, midX)) continue;
                    const x1 = miniX(gx);
                    const x2 = miniX(gx + CBD_BLOCK_SPACING_M);
                    if (x2 < -2 || x1 > 102) continue;
                    segs.push(
                      <line
                        key={`gz-${gz}-${gx}`}
                        x1={x1}
                        y1={miniY(gz)}
                        x2={x2}
                        y2={miniY(gz)}
                        stroke="#64748b"
                        strokeWidth={gz === 0 ? '2.2' : '1.3'}
                      />
                    );
                  }
                  return segs;
                })}
                {/* Subtle District Name Watermarks on Minimap */}
                {MAP_DISTRICT_LABELS.map((dl) => {
                  const lx = miniX(dl.x);
                  const ly = miniY(dl.z);
                  if (lx < 4 || lx > 96 || ly < 6 || ly > 94) return null;
                  return (
                    <text
                      key={`mini-dist-${dl.id}`}
                      x={lx}
                      y={ly}
                      textAnchor="middle"
                      fontSize="3.8"
                      fontWeight="800"
                      fill={dl.accentHex}
                      opacity="0.72"
                    >
                      {dl.labelTh}
                    </text>
                  );
                })}
                {/* Elevated Tollways (Amber-Gold) */}
                <line
                  x1={miniX(TOLLWAY_EW.minX)}
                  y1={miniY(TOLLWAY_EW.z)}
                  x2={miniX(TOLLWAY_EW.maxX)}
                  y2={miniY(TOLLWAY_EW.z)}
                  stroke="#f59e0b"
                  strokeWidth="2.4"
                />
                <line
                  x1={miniX(TOLLWAY_NS.x)}
                  y1={miniY(TOLLWAY_NS.minZ)}
                  x2={miniX(TOLLWAY_NS.x)}
                  y2={miniY(TOLLWAY_NS.maxZ)}
                  stroke="#f59e0b"
                  strokeWidth="2.4"
                />
                {/* 11 Cable-Stayed Suspension Bridges over River & Straits */}
                {SUSPENSION_BRIDGES.map((br) => {
                  const x1 = br.axis === 'ew' ? miniX(br.spanStart - br.rampLen * 0.5) : miniX(br.fixedCoord);
                  const y1 = br.axis === 'ew' ? miniY(br.fixedCoord) : miniY(br.spanStart - br.rampLen * 0.5);
                  const x2 = br.axis === 'ew' ? miniX(br.spanEnd + br.rampLen * 0.5) : miniX(br.fixedCoord);
                  const y2 = br.axis === 'ew' ? miniY(br.fixedCoord) : miniY(br.spanEnd + br.rampLen * 0.5);
                  return (
                    <line
                      key={`mini-br-${br.id}`}
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="#fde047"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                    />
                  );
                })}
                {/* Handcrafted Curved Spline Roads (Chao Phraya S-Curve & BKK Touge Pass) */}
                {HANDCRAFTED_SPLINE_ROADS.map((road) => {
                  const pts = road.samples
                    .filter((_, idx) => idx % 2 === 0 || idx === road.samples.length - 1)
                    .map((s) => `${miniX(s.x).toFixed(1)},${miniY(s.z).toFixed(1)}`)
                    .join(' ');
                  return (
                    <polyline
                      key={`mini-sp-${road.id}`}
                      points={pts}
                      fill="none"
                      stroke={road.isMountainTouge ? '#f97316' : '#38bdf8'}
                      strokeWidth={road.isMountainTouge ? '1.8' : '2.0'}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      opacity="0.92"
                    />
                  );
                })}
                {/* Victory Monument Center */}
                <circle cx={miniX(0)} cy={miniY(0)} r="3.4" fill="#0f172a" stroke="#cbd5e1" strokeWidth="1.2" />
                {/* Nearby Landmark Tactical Dots */}
                {MEGA_LANDMARKS.map((lm) => {
                  const px = miniX(lm.x);
                  const py = miniY(lm.z);
                  if (px < 2 || px > 98 || py < 2 || py > 98) return null;
                  const fill =
                    lm.action === 'garage'
                      ? '#38bdf8'
                      : lm.action === 'gas_station'
                      ? '#facc15'
                      : lm.action === 'hospital'
                      ? '#fb7185'
                      : lm.action === 'casino'
                      ? '#a855f7'
                      : '#94a3b8';
                  return (
                    <circle
                      key={`mini-lm-${lm.id}`}
                      cx={px}
                      cy={py}
                      r="1.45"
                      fill={fill}
                      stroke="#090d16"
                      strokeWidth="0.45"
                    />
                  );
                })}
                {/* Toll Plazas */}
                {TOLL_PLAZAS.map((tp) => {
                  const px = miniX(tp.x);
                  const py = miniY(tp.z);
                  if (px < -5 || px > 105 || py < -5 || py > 105) return null;
                  return <rect key={tp.id} x={px - 2} y={py - 2} width="4" height="4" fill="#10b981" stroke="#fff" strokeWidth="0.6" />;
                })}
                {/* Road-Snapped GPS Route Line */}
                {miniRoutePointsAttr && (
                  <polyline
                    data-testid="gps-minimap-route"
                    points={miniRoutePointsAttr}
                    fill="none"
                    stroke="#f43f5e"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray="3.5 2"
                  />
                )}
                {/* Active Gig Waypoint */}
                {activeGig && (
                  <circle
                    cx={Math.max(6, Math.min(94, miniX(activeGig.targetX)))}
                    cy={Math.max(6, Math.min(94, miniY(activeGig.targetZ)))}
                    r="3.2"
                    fill="#f43f5e"
                    stroke="#fff"
                    strokeWidth="0.9"
                  />
                )}
                {/* Police Pursuit Search Radius & Vision Cone when Wanted */}
                {wantedLevel > 0 && (
                  <g data-testid="gps-police-radar">
                    <circle
                      cx="50"
                      cy="50"
                      r={Math.min(44, 18 + wantedLevel * 5)}
                      fill="rgba(239, 68, 68, 0.14)"
                      stroke="#ef4444"
                      strokeWidth="1.2"
                      strokeDasharray="4 2.5"
                    />
                    <path
                      d="M 50 50 L 34 20 A 34 34 0 0 1 66 20 Z"
                      fill="rgba(59, 130, 246, 0.22)"
                      transform={`rotate(${(headingDeg + 180) % 360} 50 50)`}
                    />
                  </g>
                )}
                {/* Player Arrow (Fixed Center) */}
                <g transform={`translate(50, 50) rotate(${headingDeg})`}>
                  <polygon points="0,-5.5 3.6,4.2 0,2.2 -3.6,4.2" fill="#f8fafc" stroke="#0f172a" strokeWidth="0.8" />
                </g>
              </>
            )}
          </svg>
          <span className="absolute bottom-1 left-1.5 right-1.5 flex items-center justify-between text-[9px] font-mono-num text-white/90 bg-slate-950/75 px-1.5 py-0.5 rounded">
            <span>
              {isJailed
                ? 'ห้องขังเรือนจำ 3D'
                : isPublicVenueIndoors
                ? 'ภายในสถานที่ 3D'
                : isIndoors
                ? 'แปลนที่พัก 3D'
                : '100 กม. GPS'}
            </span>
            <span className="text-amber-300">ขยาย</span>
          </span>
        </button>

        {/* Live Turn-by-Turn Driving Guidance Bar (when GPS waypoint is pinned) */}
        {gpsRoutePlan && !isIndoors && (
          <div
            data-testid="gps-turn-banner"
            className="w-40 sm:w-48 rounded-lg bg-slate-950/92 border border-rose-400/60 px-2.5 py-1.5 text-left shadow-xl"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-black text-rose-300 truncate">{gpsRoutePlan.instructionTh}</span>
              {selectedPin && !activeGig && (
                <button
                  type="button"
                  data-testid="btn-clear-gps-route"
                  onClick={() => {
                    setSelectedPin(null);
                    onSetGpsRoute?.([], null);
                  }}
                  className="text-[9px] text-slate-300 hover:text-white px-1 cursor-pointer"
                >
                  ล้าง
                </button>
              )}
            </div>
            <div className="text-[10px] font-mono-num text-slate-300 truncate">
              {(gpsRoutePlan.totalDistanceM / 1000).toFixed(2)} กม. · ~{gpsRoutePlan.etaMinutes.toFixed(1)} นาที
            </div>
          </div>
        )}

        {/* Quick Home Entry/Exit Button (hidden while serving prison sentence) */}
        {onToggleHome && !isJailed && (
          <button
            type="button"
            data-testid="btn-toggle-home"
            onClick={onToggleHome}
            className="bg-slate-950/85 hover:bg-slate-900 border border-white/20 px-3 py-1.5 rounded-lg text-[11px] font-bold text-white shadow-lg cursor-pointer"
          >
            {isPublicVenueIndoors ? 'ออกจากสถานที่ 3D' : isIndoors ? 'ออกจากที่พัก 3D' : 'เข้าที่พัก 3D'}
          </button>
        )}
      </div>

      {/* Full-Screen Interactive 100 km × 100 km Mega-World GPS Map */}
      {fullMapOpen && (
        <div
          data-testid="full-world-map-modal"
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed inset-0 z-[90] bg-[#060a14] flex flex-col p-3 sm:p-5 select-none"
        >
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-white">
                แผนที่หมู่เกาะ 5 เกาะ & โลกเปิด 100 × 100 กม. (Grand Archipelago GPS)
              </h2>
              <p className="text-[11px] text-slate-400 font-mono-num">
                5 เกาะหลัก · แม่น้ำเจ้าพระยาผ่าเมือง · สะพานแขวน {SUSPENSION_BRIDGES.length} แห่ง · วงแหวนมอเตอร์เวย์ {MEGA_WORLD_STATS.motorwayLoopKm} กม. · รอบเกาะ {MEGA_WORLD_STATS.coastalLoopKm} กม.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {ZOOM_PRESETS.map((z) => (
                <button
                  key={z.id}
                  type="button"
                  data-testid={`map-zoom-${z.id}`}
                  onClick={() => setZoomPreset(z.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                    zoomPreset === z.id
                      ? 'bg-amber-400 text-slate-950 border-amber-300'
                      : 'bg-white/5 text-slate-200 border-white/15 hover:bg-white/10'
                  }`}
                >
                  {z.labelTh}
                </button>
              ))}
              <button
                type="button"
                data-testid="btn-close-full-map"
                onClick={() => setFullMapOpen(false)}
                className="ml-2 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
              >
                ปิดแผนที่
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 mt-3 grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* Interactive Vector Map Canvas */}
            <div className="lg:col-span-8 relative rounded-xl bg-[#0e243d] border border-white/15 overflow-hidden flex items-center justify-center">
              <svg viewBox="0 0 1000 1000" className="w-full h-full max-h-[75vh]">
                {/* Ocean Backdrop */}
                <rect x="0" y="0" width="1000" height="1000" fill="#0d253f" />

                {/* Outer Archipelago 264 km Ocean Causeway Ring */}
                <circle
                  cx={fx(0)}
                  cy={fy(0)}
                  r={fr(ARCHIPELAGO_RING_RADIUS_M)}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="4"
                  strokeDasharray="10 6"
                  opacity="0.7"
                />
                {/* 4 Cardinal Ocean Causeway Bridges */}
                <line x1={fx(-ARCHIPELAGO_RING_RADIUS_M)} y1={fy(0)} x2={fx(ARCHIPELAGO_RING_RADIUS_M)} y2={fy(0)} stroke="#38bdf8" strokeWidth="3.5" opacity="0.6" />
                <line x1={fx(0)} y1={fy(-ARCHIPELAGO_RING_RADIUS_M)} x2={fx(0)} y2={fy(ARCHIPELAGO_RING_RADIUS_M)} stroke="#38bdf8" strokeWidth="3.5" opacity="0.6" />

                {/* 4 Outer Archipelago Islands */}
                {OUTER_ARCHIPELAGO_ISLANDS.map((isl) => (
                  <g key={isl.id}>
                    <circle cx={fx(isl.cx)} cy={fy(isl.cz)} r={Math.max(12, fr(isl.radius))} fill="#2f523a" stroke="#e2d2a2" strokeWidth="3" />
                    <text x={fx(isl.cx)} y={fy(isl.cz) + 4} textAnchor="middle" fontSize="16" fill="#f8fafc" fontWeight="700">
                      {isl.nameTh}
                    </text>
                  </g>
                ))}

                {/* Main Tropical Island Landmass */}
                <circle cx={fx(0)} cy={fy(0)} r={fr(MAIN_ISLAND_BASE_RADIUS_M)} fill="#2e4d37" stroke="#d4c08b" strokeWidth="8" />

                {/* Suburban Belt & CBD Core */}
                <rect
                  x={fx(-SUBURB_HALF_EXTENT_M)}
                  y={fy(-SUBURB_HALF_EXTENT_M)}
                  width={fr(SUBURB_HALF_EXTENT_M * 2)}
                  height={fr(SUBURB_HALF_EXTENT_M * 2)}
                  rx="18"
                  fill="#334155"
                  opacity="0.82"
                />
                <rect
                  x={fx(-CBD_HALF_EXTENT_M)}
                  y={fy(-CBD_HALF_EXTENT_M)}
                  width={fr(CBD_HALF_EXTENT_M * 2)}
                  height={fr(CBD_HALF_EXTENT_M * 2)}
                  rx="10"
                  fill="#1e293b"
                />

                {/* Winding Chao Phraya River cutting through Bangkok (East CBD vs West Thonburi) */}
                <path
                  d={fullRiverPath}
                  fill="#0e7490"
                  stroke="#38bdf8"
                  strokeWidth="4"
                />

                {/* Island 3: Marina & Grand Casino Key Lagoon Strait Ring */}
                <circle
                  cx={fx(1_900)}
                  cy={fy(1_200)}
                  r={fr(685)}
                  fill="none"
                  stroke="#0e7490"
                  strokeWidth={Math.max(8, fr(175))}
                />
                <circle
                  cx={fx(1_900)}
                  cy={fy(1_200)}
                  r={fr(595)}
                  fill="none"
                  stroke="#e2d2a2"
                  strokeWidth="3"
                />

                {/* Island 4 (Western Highland Mountain) & Island 5 (Northern Airport) Sea Straits */}
                <rect
                  x={fx(-6_750)}
                  y={fy(-15_500)}
                  width={Math.max(8, fr(360))}
                  height={fr(31_000)}
                  fill="#0e7490"
                  opacity="0.95"
                />
                <rect
                  x={fx(-15_500)}
                  y={fy(-7_060)}
                  width={fr(31_000)}
                  height={Math.max(8, fr(320))}
                  fill="#0e7490"
                  opacity="0.95"
                />
                <rect
                  x={fx(-15_500)}
                  y={fy(6_750)}
                  width={fr(31_000)}
                  height={Math.max(7, fr(300))}
                  fill="#0e7490"
                  opacity="0.95"
                />

                {/* Grand Coastal Island Loop (85.4 km) */}
                <circle cx={fx(0)} cy={fy(0)} r={fr(COASTAL_LOOP_RADIUS_M)} fill="none" stroke="#7dd3fc" strokeWidth="6" />

                {/* Outer Ring Motorway (37.7 km) */}
                <circle cx={fx(0)} cy={fy(0)} r={fr(OUTER_RING_MOTORWAY_RADIUS_M)} fill="none" stroke="#fbbf24" strokeWidth="8" />

                {/* Cross-Island Elevated Tollways (24 km E-W & N-S) */}
                <line x1={fx(TOLLWAY_EW.minX)} y1={fy(TOLLWAY_EW.z)} x2={fx(TOLLWAY_EW.maxX)} y2={fy(TOLLWAY_EW.z)} stroke="#f59e0b" strokeWidth="7" />
                <line x1={fx(TOLLWAY_NS.x)} y1={fy(TOLLWAY_NS.minZ)} x2={fx(TOLLWAY_NS.x)} y2={fy(TOLLWAY_NS.maxZ)} stroke="#f59e0b" strokeWidth="7" />

                {/* 10 Express Slip On-Ramps / Off-Ramps onto Elevated Tollways */}
                {TOLLWAY_SIDE_RAMPS.map((rp) => {
                  const rampCross = rp.tollFixedCoord + rp.side * TOLLWAY_SIDE_RAMP_CENTER_OFFSET_M;
                  const rx1 = rp.axis === 'ew' ? fx(rp.groundCoord) : fx(rampCross);
                  const ry1 = rp.axis === 'ew' ? fy(rampCross) : fy(rp.groundCoord);
                  const rx2 = rp.axis === 'ew' ? fx(rp.topCoord) : fx(rampCross);
                  const ry2 = rp.axis === 'ew' ? fy(rampCross) : fy(rp.topCoord);
                  const climbDir = rp.topCoord > rp.groundCoord ? 1 : -1;
                  const wx = rp.axis === 'ew' ? rp.groundCoord - climbDir * 12 : rampCross;
                  const wz = rp.axis === 'ew' ? rampCross : rp.groundCoord - climbDir * 12;
                  const wyaw = rp.axis === 'ew' ? (climbDir > 0 ? Math.PI / 2 : -Math.PI / 2) : climbDir > 0 ? 0 : Math.PI;
                  return (
                    <g
                      key={`svg-ramp-${rp.id}`}
                      className="cursor-pointer"
                      onClick={() =>
                        setSelectedPin({
                          id: rp.id,
                          nameTh: rp.nameTh,
                          subtitleTh: 'ทางขึ้นทางด่วนยกระดับ (ชิดซ้ายวิ่งเร็ว · ชิดขวาวิ่งช้า)',
                          x: wx,
                          z: wz,
                          yaw: wyaw,
                          action: 'gas_station',
                        })
                      }
                    >
                      <line x1={rx1} y1={ry1} x2={rx2} y2={ry2} stroke="#10b981" strokeWidth="6" strokeLinecap="round" />
                      <circle cx={rx1} cy={ry1} r="5.5" fill="#10b981" stroke="#ffffff" strokeWidth="1.8" />
                    </g>
                  );
                })}

                {/* Rural & Highland Laterite Dirt Roads */}
                {LATERITE_TRACK_SEGMENTS.map((seg) => (
                  <line
                    key={`full-lat-${seg.id}`}
                    x1={fx(seg.x1)}
                    y1={fy(seg.z1)}
                    x2={fx(seg.x2)}
                    y2={fy(seg.z2)}
                    stroke="#b45309"
                    strokeWidth="4.5"
                    strokeDasharray="10 5"
                  />
                ))}

                {/* 11 Cable-Stayed Golden & White Suspension Bridges */}
                {SUSPENSION_BRIDGES.map((br) => {
                  const mid = (br.spanStart + br.spanEnd) * 0.5;
                  const bx1 = br.axis === 'ew' ? fx(br.spanStart - br.rampLen * 0.6) : fx(br.fixedCoord);
                  const by1 = br.axis === 'ew' ? fy(br.fixedCoord) : fy(br.spanStart - br.rampLen * 0.6);
                  const bx2 = br.axis === 'ew' ? fx(br.spanEnd + br.rampLen * 0.6) : fx(br.fixedCoord);
                  const by2 = br.axis === 'ew' ? fy(br.fixedCoord) : fy(br.spanEnd + br.rampLen * 0.6);
                  const warpX = br.axis === 'ew' ? br.spanEnd + br.rampLen + 20 : br.fixedCoord;
                  const warpZ = br.axis === 'ew' ? br.fixedCoord : br.spanEnd + br.rampLen + 20;
                  const warpYaw = br.axis === 'ew' ? -Math.PI / 2 : 0;
                  return (
                    <g
                      key={br.id}
                      className="cursor-pointer"
                      onClick={() =>
                        setSelectedPin({
                          id: br.id,
                          nameTh: br.nameTh,
                          subtitleTh: `สะพานแขวนข้ามน้ำ · สูง ${br.deckY.toFixed(1)} ม. · เสายอด ${br.pylonHeight} ม.`,
                          x: br.axis === 'ew' ? mid : warpX,
                          z: br.axis === 'ew' ? br.fixedCoord : mid,
                          yaw: warpYaw,
                          action: 'gas_station',
                        })
                      }
                    >
                      <line x1={bx1} y1={by1} x2={bx2} y2={by2} stroke="#0f172a" strokeWidth="14" strokeLinecap="round" />
                      <line
                        x1={bx1}
                        y1={by1}
                        x2={bx2}
                        y2={by2}
                        stroke={br.style === 'rama8_gold' ? '#fde047' : br.style === 'marina_arch' ? '#f472b6' : '#e2e8f0'}
                        strokeWidth="9"
                        strokeLinecap="round"
                      />
                    </g>
                  );
                })}

                {/* 5 Handcrafted Curved Spline Roads (synced 1:1 with 3D world!) */}
                {HANDCRAFTED_SPLINE_ROADS.map((road) => {
                  const pts = road.samples
                    .filter((_, idx) => idx % 2 === 0 || idx === road.samples.length - 1)
                    .map((s) => `${fx(s.x).toFixed(1)},${fy(s.z).toFixed(1)}`)
                    .join(' ');
                  return (
                    <polyline
                      key={`full-sp-${road.id}`}
                      points={pts}
                      fill="none"
                      stroke={road.isMountainTouge ? '#f97316' : '#38bdf8'}
                      strokeWidth={zoomPreset === 'cbd' ? '7' : '4.5'}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      opacity="0.95"
                    />
                  );
                })}

                {/* Iconic GTA-Style District Watermark Labels (visible in city / island zoom) */}
                {(zoomPreset === 'cbd' || zoomPreset === 'motorway') &&
                  MAP_DISTRICT_LABELS.map((dl) => (
                    <g key={`full-dist-${dl.id}`} pointerEvents="none">
                      <text
                        x={fx(dl.x)}
                        y={fy(dl.z)}
                        textAnchor="middle"
                        fontSize={zoomPreset === 'cbd' ? '15' : '11'}
                        fontWeight="900"
                        fill="#0f172a"
                        stroke="#0f172a"
                        strokeWidth="4"
                        opacity="0.82"
                      >
                        {dl.labelEn}
                      </text>
                      <text
                        x={fx(dl.x)}
                        y={fy(dl.z)}
                        textAnchor="middle"
                        fontSize={zoomPreset === 'cbd' ? '15' : '11'}
                        fontWeight="900"
                        fill={dl.accentHex}
                        opacity="0.95"
                      >
                        {dl.labelEn}
                      </text>
                    </g>
                  ))}

                {/* 5 Island Badges (non-overlapping anchor positions) */}
                {ARCHIPELAGO_ISLANDS_5.map((isl, idx) => {
                  const badgePos: Record<string, { x: number; z: number; shortTh: string }> = {
                    siam_cbd: { x: 1_900, z: -1_950, shortTh: 'เกาะ 1: สยาม CBD' },
                    thonburi_west: { x: -3_200, z: 1_950, shortTh: 'เกาะ 2: ฝั่งธนบุรี' },
                    marina_casino: { x: 3_550, z: 2_350, shortTh: 'เกาะ 3: เกาะมารีน่า' },
                    highland_mountain: { x: -8_800, z: -2_100, shortTh: 'เกาะ 4: ดอยสุเทพ' },
                    airport_circuit: { x: 2_300, z: -9_100, shortTh: 'เกาะ 5: สนามบิน' },
                  };
                  const meta = badgePos[isl.id] ?? { x: isl.cx, z: isl.cz, shortTh: `เกาะ ${idx + 1}` };
                  const bx = fx(meta.x);
                  const by = fy(meta.z);
                  return (
                    <g
                      key={`badge-${isl.id}`}
                      className="cursor-pointer"
                      onClick={() =>
                        setSelectedPin({
                          id: isl.id,
                          nameTh: isl.nameTh,
                          subtitleTh: isl.subtitleTh,
                          x: isl.warpX,
                          z: isl.warpZ,
                          yaw: isl.warpYaw,
                          action: 'gas_station',
                        })
                      }
                    >
                      <line
                        x1={bx}
                        y1={by}
                        x2={fx(isl.cx)}
                        y2={fy(isl.cz)}
                        stroke={isl.accentHex}
                        strokeWidth="2"
                        strokeDasharray="4 3"
                        opacity="0.7"
                      />
                      <rect
                        x={bx - 64}
                        y={by - 13}
                        width="128"
                        height="24"
                        rx="6"
                        fill="#090d16"
                        fillOpacity="0.92"
                        stroke={isl.accentHex}
                        strokeWidth="2"
                      />
                      <text
                        x={bx}
                        y={by + 3}
                        textAnchor="middle"
                        fontSize="12.5"
                        fill="#f8fafc"
                        fontWeight="800"
                      >
                        {meta.shortTh}
                      </text>
                    </g>
                  );
                })}

                {/* 4 Motorway Rest Stops */}
                {MOTORWAY_REST_STOPS.map((rs) => (
                  <circle key={rs.id} cx={fx(rs.x)} cy={fy(rs.z)} r="7" fill="#38bdf8" stroke="#fff" strokeWidth="2" />
                ))}

                {/* 8 Real Toll Plazas */}
                {TOLL_PLAZAS.map((tp) => (
                  <g
                    key={tp.id}
                    className="cursor-pointer"
                    onClick={() =>
                      setSelectedPin({
                        id: tp.id,
                        nameTh: tp.nameTh,
                        subtitleTh: `ค่าผ่านทางอัตโนมัติ ฿${tp.feeThb} · ${tp.elevated ? 'ทางด่วนยกระดับ' : 'มอเตอร์เวย์ระดับพื้น'}`,
                        x: tp.axis === 'ew' ? tp.x - 45 : tp.x,
                        z: tp.axis === 'ns' ? tp.z - 45 : tp.z,
                        action: 'gas_station',
                      })
                    }
                  >
                    <rect x={fx(tp.x) - 8} y={fy(tp.z) - 8} width="16" height="16" rx="3" fill="#10b981" stroke="#fff" strokeWidth="2" />
                  </g>
                ))}

                {/* 15 Key Landmarks */}
                {MEGA_LANDMARKS.map((lm) => (
                  <g
                    key={lm.id}
                    className="cursor-pointer"
                    onClick={() =>
                      setSelectedPin({
                        id: lm.id,
                        nameTh: lm.nameTh,
                        subtitleTh: `${lm.districtTh} · ${lm.subtitleTh}`,
                        x: lm.x,
                        z: lm.z,
                        action: mapMegaAction(lm.action),
                      })
                    }
                  >
                    <circle cx={fx(lm.x)} cy={fy(lm.z)} r="10" fill={lm.accentHex} stroke="#0f172a" strokeWidth="2.5" />
                  </g>
                ))}

                {/* 4 Real Home Plots */}
                {MEGA_HOME_PLOTS.map((hp) => (
                  <g
                    key={hp.propertyId}
                    className="cursor-pointer"
                    onClick={() =>
                      setSelectedPin({
                        id: hp.propertyId,
                        nameTh: `บ้าน 2 ชั้น: ${hp.nameTh}`,
                        subtitleTh: hp.districtTh,
                        x: hp.x,
                        z: hp.z + 24,
                        action: 'estate',
                      })
                    }
                  >
                    <polygon
                      points={`${fx(hp.x)},${fy(hp.z) - 12} ${fx(hp.x) + 11},${fy(hp.z) + 8} ${fx(hp.x) - 11},${fy(hp.z) + 8}`}
                      fill="#f43f5e"
                      stroke="#fff"
                      strokeWidth="2"
                    />
                  </g>
                ))}

                {/* Road-Snapped Full-Map GPS Route */}
                {fullRoutePointsAttr && (
                  <polyline
                    points={fullRoutePointsAttr}
                    fill="none"
                    stroke="#f43f5e"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray="14 8"
                  />
                )}

                {/* Player Live Marker */}
                <g transform={`translate(${fx(safeX)}, ${fy(safeZ)}) rotate(${headingDeg})`}>
                  <circle r="15" fill="#f59e0b" opacity="0.25" />
                  <polygon points="0,-13 9,10 0,5 -9,10" fill="#ffffff" stroke="#0f172a" strokeWidth="2" />
                </g>
              </svg>
            </div>

            {/* Right Sidebar: Quick Destinations, Tollways & Selected Pin */}
            <div className="lg:col-span-4 flex flex-col gap-3 overflow-y-auto pr-1">
              {selectedPin && (
                <div className="rounded-xl bg-rose-500/15 border border-rose-400/50 p-3.5 space-y-2">
                  <div className="text-sm font-extrabold text-white">{selectedPin.nameTh}</div>
                  <div className="text-xs text-slate-300">{selectedPin.subtitleTh}</div>
                  <div className="text-[11px] font-mono-num text-rose-200">
                    ระยะทางขับตามถนน {((gpsRoutePlan?.totalDistanceM ?? Math.hypot(selectedPin.x - safeX, selectedPin.z - safeZ)) / 1000).toFixed(2)} กม.
                    (ขับรถ ~{(gpsRoutePlan?.etaMinutes ?? estimateDriveMinutes(Math.hypot(selectedPin.x - safeX, selectedPin.z - safeZ), 85)).toFixed(1)} นาที)
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      data-testid="btn-map-route-selected"
                      onClick={() => pinRouteAndClose(selectedPin)}
                      className="flex-1 py-2 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-extrabold text-xs cursor-pointer"
                    >
                      ปักหมุดนำทางตามถนน
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPin(null);
                        onSetGpsRoute?.([], null);
                      }}
                      className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 font-bold text-xs cursor-pointer"
                    >
                      ล้างหมุด
                    </button>
                  </div>
                </div>
              )}

              {/* 5-Island Archipelago & Rama VIII Suspension Bridge (Route Pin Only — No Teleport) */}
              <div className="rounded-xl bg-slate-900/95 border border-cyan-400/35 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-cyan-300">หมู่เกาะทั้ง 5 เกาะ & สะพานแขวน</span>
                  <span className="text-[10px] text-slate-400">ปักหมุดขับข้ามสะพาน</span>
                </div>
                <div className="space-y-1.5">
                  {ARCHIPELAGO_ISLANDS_5.map((isl) => (
                    <button
                      key={isl.id}
                      type="button"
                      data-testid={`map-island-${isl.id}`}
                      onClick={() =>
                        pinRouteAndClose({
                          id: isl.id,
                          nameTh: isl.nameTh,
                          subtitleTh: isl.subtitleTh,
                          x: isl.warpX,
                          z: isl.warpZ,
                          yaw: isl.warpYaw,
                          action: 'gas_station',
                        })
                      }
                      className="w-full text-left px-2.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: isl.accentHex }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs text-white font-bold truncate">{isl.nameTh}</div>
                          <div className="text-[10px] text-slate-400 truncate">{isl.subtitleTh}</div>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono-num text-cyan-300 shrink-0">
                        {(Math.hypot(isl.warpX - safeX, isl.warpZ - safeZ) / 1000).toFixed(1)} กม.
                      </span>
                    </button>
                  ))}
                  <button
                    type="button"
                    data-testid="map-bridge-rama8"
                    onClick={() =>
                      pinRouteAndClose({
                        id: 'bridge_rama8_main',
                        nameTh: 'สะพานแขวนพระราม 8 (ข้ามแม่น้ำเจ้าพระยา)',
                        subtitleTh: 'ขับข้ามสะพานสายเคเบิลทองเชื่อมฝั่งธนบุรี',
                        x: -254,
                        z: 4.2,
                        yaw: -Math.PI / 2,
                        action: 'gas_station',
                      })
                    }
                    className="w-full text-left px-2.5 py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs text-amber-200 font-extrabold truncate">
                        สะพานแขวนพระราม 8 (ข้ามแม่น้ำเจ้าพระยา)
                      </div>
                      <div className="text-[10px] text-amber-300/80 truncate">
                        ปักหมุดนำทางขึ้นสะพานสายเคเบิลทอง
                      </div>
                    </div>
                    <span className="text-[10px] font-mono-num text-amber-300 shrink-0">นำทาง →</span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl bg-slate-900/90 border border-white/10 p-3 space-y-2">
                <div className="text-xs font-extrabold text-emerald-300">
                  ทางขึ้น–ลงทางด่วนยกระดับ ({TOLLWAY_SIDE_RAMPS.length} ทางขึ้น)
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {TOLLWAY_SIDE_RAMPS.map((rp) => {
                    const dir = rp.topCoord >= rp.groundCoord ? 1 : -1;
                    const rampFixed = rp.tollFixedCoord + rp.side * TOLLWAY_SIDE_RAMP_CENTER_OFFSET_M;
                    const entryAlong = rp.groundCoord - dir * 8;
                    const spawnX = rp.axis === 'ew' ? entryAlong : rampFixed;
                    const spawnZ = rp.axis === 'ew' ? rampFixed : entryAlong;
                    return (
                      <button
                        key={rp.id}
                        type="button"
                        data-testid={`map-ramp-${rp.id}`}
                        onClick={() =>
                          pinRouteAndClose({
                            id: rp.id,
                            nameTh: rp.nameTh,
                            subtitleTh: 'ทางขึ้นทางด่วนยกระดับความสูง 10.8 ม.',
                            x: spawnX,
                            z: spawnZ,
                            action: 'gas_station',
                          })
                        }
                        className="w-full text-left px-2.5 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-400/25 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="text-[11px] text-emerald-100 font-semibold truncate">↗ {rp.nameTh}</span>
                        <span className="text-[10px] font-mono-num text-emerald-300 shrink-0">ปักหมุด</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl bg-slate-900/90 border border-white/10 p-3 space-y-2">
                <div className="text-xs font-extrabold text-amber-300">ด่านโทลล์เวย์ & ทางด่วน ({TOLL_PLAZAS.length} ด่าน)</div>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {TOLL_PLAZAS.map((tp) => (
                    <button
                      key={tp.id}
                      type="button"
                      data-testid={`map-toll-${tp.id}`}
                      onClick={() =>
                        pinRouteAndClose({
                          id: tp.id,
                          nameTh: tp.nameTh,
                          subtitleTh: `ค่าผ่านทางอัตโนมัติ ฿${tp.feeThb}`,
                          x: tp.axis === 'ew' ? tp.x - 55 : tp.x,
                          z: tp.axis === 'ns' ? tp.z - 55 : tp.z,
                          action: 'gas_station',
                        })
                      }
                      className="w-full text-left px-2.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="text-xs text-white font-semibold truncate">{tp.nameTh}</span>
                      <span className="text-[10px] font-mono-num text-emerald-300 shrink-0">฿{tp.feeThb}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-slate-900/90 border border-white/10 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-sky-300">
                    สถานที่สำคัญทั่วเมือง ({filteredLandmarks.length}/{MEGA_LANDMARKS.length})
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {([
                    ['all', 'ทั้งหมด'],
                    ['gas_station', 'ปั๊มน้ำมัน'],
                    ['food', 'ร้านข้าว/คาเฟ่'],
                    ['bank', 'ธนาคาร'],
                    ['garage', 'อู่ซ่อมรถ'],
                    ['hospital', 'โรงพยาบาล'],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      data-testid={`map-filter-${key}`}
                      onClick={() => setVenueFilter(key)}
                      className={`px-2 py-1 rounded-md text-[10px] font-bold border cursor-pointer ${
                        venueFilter === key
                          ? 'bg-sky-400 text-slate-950 border-sky-300'
                          : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="space-y-1.5 max-h-60 overflow-y-auto">
                  {filteredLandmarks.map((lm) => (
                    <button
                      key={lm.id}
                      type="button"
                      data-testid={`map-landmark-${lm.id}`}
                      onClick={() =>
                        pinRouteAndClose({
                          id: lm.id,
                          nameTh: lm.nameTh,
                          subtitleTh: `${lm.districtTh} · ${lm.subtitleTh}`,
                          x: lm.x,
                          z: lm.z,
                          action: mapMegaAction(lm.action),
                        })
                      }
                      className="w-full text-left px-2.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs text-white font-semibold truncate">{lm.nameTh}</div>
                        <div className="text-[10px] text-slate-400 truncate">{lm.districtTh}</div>
                      </div>
                      <span className="text-[10px] font-mono-num text-rose-300 shrink-0">
                        {(Math.hypot(lm.x - safeX, lm.z - safeZ) / 1000).toFixed(1)} กม.
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const VectorGPS = React.memo(VectorGPSInner);
